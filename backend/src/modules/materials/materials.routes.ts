import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const materialsRouter = Router();

// GET /api/v1/materials
materialsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const where: any = { companyId: req.user!.companyId, isActive: true };

    if (category) where.category = String(category);
    if (search) {
      where.OR = [
        { name: { contains: String(search), mode: 'insensitive' } },
        { code: { contains: String(search), mode: 'insensitive' } },
        { size: { contains: String(search), mode: 'insensitive' } },
      ];
    }

    const materials = await prisma.material.findMany({
      where,
      include: {
        balances: {
          include: { supplier: true },
        },
      },
      orderBy: { code: 'asc' },
    });

    const results = materials.map((m) => {
      let ownedAvailable = 0;
      let ownedReserved = 0;
      let ownedRented = 0;
      let supplierTotal = 0;

      for (const b of m.balances) {
        if (b.ownership === MaterialOwnership.OWNED) {
          ownedAvailable += b.availableQty;
          ownedReserved += b.reservedQty;
          ownedRented += b.rentedOutQty;
        } else {
          supplierTotal += b.availableQty + b.rentedOutQty + b.reservedQty;
        }
      }

      return {
        id: m.id,
        code: m.code,
        name: m.name,
        category: m.category,
        size: m.size,
        specification: m.specification,
        uom: m.uom,
        hsnCode: m.hsnCode,
        defaultMonthlyRate: m.defaultMonthlyRate,
        defaultDailyRate: m.defaultDailyRate,
        replacementCost: m.replacementCost,
        ownedAvailable,
        ownedReserved,
        ownedRented,
        supplierTotal,
        totalPhysical: ownedAvailable + ownedReserved + supplierTotal,
        balances: m.balances,
      };
    });

    return res.json({ success: true, materials: results });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/materials (Admin & Stock/Store Department)
const createMaterialSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  category: z.string().min(2),
  size: z.string().optional(),
  specification: z.string().optional(),
  uom: z.string().default('Nos'),
  hsnCode: z.string().default('995457'),
  defaultMonthlyRate: z.number().nonnegative(),
  defaultDailyRate: z.number().nonnegative(),
  replacementCost: z.number().nonnegative().optional(),
  initialAvailableQty: z.number().int().nonnegative().optional(),
});

materialsRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const data = createMaterialSchema.parse(req.body);

    const exists = await prisma.material.findUnique({
      where: { companyId_code: { companyId: req.user!.companyId, code: data.code } },
    });
    if (exists) throw new AppError(`Material code '${data.code}' already exists`, 400);

    const initialQty = data.initialAvailableQty || 0;
    const { initialAvailableQty, ...materialData } = data;

    const material = await prisma.material.create({
      data: {
        ...materialData,
        companyId: req.user!.companyId,
        replacementCost: materialData.replacementCost || materialData.defaultMonthlyRate * 8,
      },
    });

    // If initial stock was entered, initialize stock balance and opening movement
    if (initialQty > 0) {
      let location = await prisma.inventoryLocation.findFirst({
        where: { companyId: req.user!.companyId },
      });

      if (!location) {
        location = await prisma.inventoryLocation.create({
          data: {
            companyId: req.user!.companyId,
            code: 'YARD-01',
            name: 'Central Scaffolding Yard (Pune)',
          },
        });
      }

      await prisma.stockBalance.create({
        data: {
          companyId: req.user!.companyId,
          locationId: location.id,
          materialId: material.id,
          ownership: MaterialOwnership.OWNED,
          availableQty: initialQty,
          reservedQty: 0,
          rentedOutQty: 0,
        },
      });

      await prisma.stockMovement.create({
        data: {
          companyId: req.user!.companyId,
          locationId: location.id,
          materialId: material.id,
          ownership: MaterialOwnership.OWNED,
          movementType: MovementType.OPENING_BALANCE,
          quantity: initialQty,
          toStatus: InventoryStatus.AVAILABLE,
          referenceType: 'INITIAL',
          notes: `Initial opening physical yard balance for ${material.name}`,
          performedByUserId: req.user!.id,
        },
      });
    }

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'MATERIAL',
      entityId: material.id,
      action: 'CREATE',
      afterState: material,
      reason: `New material ${material.code} (${material.name}) created in catalog`,
    });

    return res.status(201).json({ success: true, material });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/materials/:id (Admin & Stock/Store Department edit material details)
const updateMaterialSchema = z.object({
  name: z.string().min(2).optional(),
  category: z.string().min(2).optional(),
  size: z.string().optional(),
  specification: z.string().optional(),
  uom: z.string().optional(),
  hsnCode: z.string().optional(),
  defaultMonthlyRate: z.number().nonnegative().optional(),
  defaultDailyRate: z.number().nonnegative().optional(),
  replacementCost: z.number().nonnegative().optional(),
});

materialsRouter.patch('/:id', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateMaterialSchema.parse(req.body);

    const existing = await prisma.material.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!existing) throw new AppError('Material not found', 404);

    const updated = await prisma.material.update({
      where: { id },
      data,
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'MATERIAL',
      entityId: updated.id,
      action: 'UPDATE',
      beforeState: existing,
      afterState: updated,
      reason: `Updated material specifications for ${updated.code} (${updated.name})`,
    });

    return res.json({ success: true, material: updated });
  } catch (error) {
    next(error);
  }
});

