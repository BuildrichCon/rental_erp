import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus, DealStatus, InvoiceStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const materialsRouter = Router();

// Parameterized query schema for Materials Listing
const getMaterialsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(1000).default(10),
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  sortBy: z.enum(['code', 'name', 'category', 'createdAt']).default('code'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

// GET /api/v1/materials - Parameterized Query with Paginated Results & Metadata
materialsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const query = getMaterialsQuerySchema.parse(req.query);
    const companyId = req.user!.companyId;

    const where: any = { companyId, isActive: true };

    if (query.category && query.category !== 'ALL') {
      where.category = query.category;
    }

    if (query.search && query.search.length > 0) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { size: { contains: query.search, mode: 'insensitive' } },
        { category: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const take = query.limit;

    // Execute parameterized count and data queries in parallel
    const [totalCount, materials] = await Promise.all([
      prisma.material.count({ where }),
      prisma.material.findMany({
        where,
        include: {
          balances: {
            include: { supplier: true },
          },
        },
        orderBy: { [query.sortBy]: query.sortOrder },
        skip,
        take,
      }),
    ]);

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

    const totalPages = Math.ceil(totalCount / query.limit);

    return res.json({
      success: true,
      materials: results,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems: totalCount,
        totalPages,
        hasPrevPage: query.page > 1,
        hasNextPage: query.page < totalPages,
      },
    });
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

// GET /api/v1/materials/:id/analytics - Full deep dive into material stock, active rentals, damages, losses, and rental revenue
materialsRouter.get('/:id/analytics', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const companyId = req.user!.companyId;

    const material = await prisma.material.findFirst({
      where: { id, companyId },
      include: {
        balances: {
          include: {
            supplier: true,
            location: true,
          },
        },
      },
    });

    if (!material) throw new AppError('Material not found', 404);

    // Compute balance aggregates
    let ownedAvailable = 0;
    let ownedReserved = 0;
    let ownedRented = 0;
    let ownedDamaged = 0;
    let ownedMissing = 0;
    let ownedUnderRepair = 0;

    let supplierAvailable = 0;
    let supplierRented = 0;
    let supplierReserved = 0;
    let supplierDamaged = 0;
    let supplierMissing = 0;

    for (const b of material.balances) {
      if (b.ownership === MaterialOwnership.OWNED) {
        ownedAvailable += b.availableQty;
        ownedReserved += b.reservedQty;
        ownedRented += b.rentedOutQty;
        ownedDamaged += b.damagedQty;
        ownedMissing += b.missingQty;
        ownedUnderRepair += b.underRepairQty;
      } else {
        supplierAvailable += b.availableQty;
        supplierRented += b.rentedOutQty;
        supplierReserved += b.reservedQty;
        supplierDamaged += b.damagedQty;
        supplierMissing += b.missingQty;
      }
    }

    const totalInHouseStock = ownedAvailable + ownedReserved + ownedDamaged + ownedUnderRepair + supplierAvailable + supplierReserved + supplierDamaged;
    const totalRentedOut = ownedRented + supplierRented;
    const totalFleetStock = totalInHouseStock + totalRentedOut + ownedMissing + supplierMissing;

    // Fetch active rental deals where this material is deployed/rented
    const dealItems = await prisma.rentalDealItem.findMany({
      where: {
        materialId: id,
        deal: {
          companyId,
          status: { in: [DealStatus.ACTIVE_RENTAL, DealStatus.DISPATCHED, DealStatus.PARTIALLY_RETURNED, DealStatus.APPROVED, DealStatus.PARTIALLY_DISPATCHED] },
        },
      },
      include: {
        deal: {
          include: {
            customer: true,
            deliveryChallans: {
              where: { isFinalized: true },
              select: {
                id: true,
                challanNumber: true,
                challanDate: true,
                siteAddress: true,
                items: { where: { materialId: id } },
              },
            },
            inwardChallans: {
              select: {
                id: true,
                challanNumber: true,
                returnDate: true,
                items: { where: { materialId: id } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const activeRenters = dealItems.map((item: any) => {
      const dispatched = item.dispatchedQty || 0;
      const returned = item.returnedQty || 0;
      const currentlyOnSite = Math.max(0, dispatched - returned);

      return {
        dealId: item.dealId,
        dealNumber: item.deal?.dealNumber,
        status: item.deal?.status,
        customerName: item.deal?.customer?.legalName || item.deal?.customer?.tradeName || 'Direct Client',
        contactPhone: item.deal?.customer?.phone || '',
        siteLocation: item.deal?.deliveryChallans?.[0]?.siteAddress || item.deal?.siteAddress || item.deal?.customer?.city || 'Project Site',
        agreedMonthlyRate: Number(item.agreedMonthlyRate),
        agreedDailyRate: Number(item.agreedDailyRate),
        approvedQty: item.approvedQty,
        dispatchedQty: dispatched,
        returnedQty: returned,
        currentlyOnSite,
        ownership: item.ownership,
        dealStartDate: item.deal?.rentalStartDate,
        dealEndDate: item.deal?.expectedEndDate,
      };
    }).filter((r: any) => r.dispatchedQty > 0 || r.approvedQty > 0);

    // Fetch damage and loss assessments for this material
    const damageRecords = await prisma.damageAssessment.findMany({
      where: {
        materialId: id,
        companyId,
      },
      include: {
        deal: {
          include: {
            customer: true,
          },
        },
        inwardChallan: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    let totalDamagedCount = 0;
    let totalMissingLossCount = 0;
    let totalDamageLossBilled = 0;

    const damageSummary = damageRecords.map((d: any) => {
      totalDamagedCount += d.quantityDamaged;
      totalMissingLossCount += d.quantityMissing;
      const charge = Number(d.totalChargeable || 0);
      totalDamageLossBilled += charge;

      return {
        id: d.id,
        date: d.createdAt,
        dealNumber: d.deal?.dealNumber,
        customerName: d.deal?.customer?.legalName || 'Client',
        inwardChallanNumber: d.inwardChallan?.challanNumber,
        quantityDamaged: d.quantityDamaged,
        quantityMissing: d.quantityMissing,
        repairChargePerUnit: Number(d.repairChargePerUnit),
        replaceChargePerUnit: Number(d.replaceChargePerUnit),
        totalChargeable: charge,
        status: d.status,
        remarks: d.remarks,
      };
    });

    // Invoiced revenue and earnings from this material
    const invoiceItems = await prisma.invoiceItem.findMany({
      where: {
        materialId: id,
        invoice: {
          companyId,
          status: { in: [InvoiceStatus.PAID, InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.APPROVED] },
        },
      },
      include: {
        invoice: {
          include: {
            customer: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let totalRentalEarnings = 0;
    const rentalInvoices = invoiceItems.map((invItem: any) => {
      const taxable = Number(invItem.taxableAmount || 0);
      totalRentalEarnings += taxable;
      return {
        invoiceId: invItem.invoiceId,
        invoiceNumber: invItem.invoice?.invoiceNumber,
        invoiceDate: invItem.invoice?.invoiceDate,
        customerName: invItem.invoice?.customer?.legalName || 'Client',
        quantity: invItem.quantity,
        rate: Number(invItem.rate),
        perUnit: invItem.perUnit,
        taxableAmount: taxable,
        totalAmount: Number(invItem.totalAmount),
        status: invItem.invoice?.status,
        rentalPeriodNotes: invItem.rentalPeriodNotes,
      };
    });

    // Recent stock movements (audit of ins/outs)
    const recentMovements = await prisma.stockMovement.findMany({
      where: {
        materialId: id,
        companyId,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return res.json({
      success: true,
      material: {
        id: material.id,
        code: material.code,
        name: material.name,
        category: material.category,
        size: material.size,
        specification: material.specification,
        uom: material.uom,
        hsnCode: material.hsnCode,
        defaultMonthlyRate: Number(material.defaultMonthlyRate),
        defaultDailyRate: Number(material.defaultDailyRate),
        replacementCost: Number(material.replacementCost),
      },
      stockSummary: {
        totalFleetStock,
        totalInHouseStock,
        totalRentedOut,
        ownedAvailable,
        ownedReserved,
        ownedRented,
        ownedDamaged,
        ownedMissing,
        ownedUnderRepair,
        supplierAvailable,
        supplierRented,
        supplierReserved,
        supplierDamaged,
        supplierMissing,
      },
      financials: {
        totalRentalEarnings,
        totalDamageLossBilled,
        estimatedTotalRevenue: totalRentalEarnings + totalDamageLossBilled,
        inventoryAssetValue: totalFleetStock * Number(material.replacementCost || 0),
      },
      activeRenters,
      damageSummary: {
        totalDamagedCount,
        totalMissingLossCount,
        totalDamageLossBilled,
        records: damageSummary,
      },
      rentalInvoices,
      recentMovements,
    });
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

// DELETE /api/v1/materials/:id (Admin only)
materialsRouter.delete('/:id', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const id = String(req.params.id);

    const existing = await prisma.material.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!existing) throw new AppError('Material not found', 404);

    // Prevent deleting materials referenced in quotations, deals, or challans
    const [dealCount, quoteCount, dcCount, inwardCount] = await Promise.all([
      prisma.rentalDealItem.count({ where: { materialId: id } }),
      prisma.quotationItem.count({ where: { materialId: id } }),
      prisma.deliveryChallanItem.count({ where: { materialId: id } }),
      prisma.inwardChallanItem.count({ where: { materialId: id } }),
    ]);

    if (dealCount > 0 || quoteCount > 0 || dcCount > 0 || inwardCount > 0) {
      throw new AppError(
        'Cannot delete material because it is referenced in existing quotations, deals, or challans.',
        400
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.stockMovement.deleteMany({ where: { materialId: id, companyId: req.user!.companyId } });
      await tx.stockBalance.deleteMany({ where: { materialId: id, companyId: req.user!.companyId } });
      await tx.material.delete({ where: { id } });
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'MATERIAL',
      entityId: id,
      action: 'DELETE',
      beforeState: existing,
      reason: `Deleted material ${existing.code} (${existing.name})`,
    });

    return res.json({ success: true, message: `Material ${existing.code} deleted successfully.` });
  } catch (error) {
    next(error);
  }
});

