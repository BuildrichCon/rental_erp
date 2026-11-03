import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const suppliersRouter = Router();

// Helper to ensure default company yard location exists
async function getOrCreateYardLocation(companyId: string) {
  let location = await prisma.inventoryLocation.findFirst({
    where: { companyId },
  });
  if (!location) {
    location = await prisma.inventoryLocation.create({
      data: {
        companyId,
        code: 'YARD-01',
        name: 'Central Scaffolding Yard',
      },
    });
  }
  return location;
}

// ---------------------------------------------------------------------------
// GET /api/v1/suppliers - List all suppliers with stock balances and materials
// ---------------------------------------------------------------------------
suppliersRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: { companyId: req.user!.companyId, isActive: true },
      include: {
        balances: {
          include: { material: true },
        },
        allocations: {
          include: { material: true, deal: true },
        },
      },
      orderBy: { code: 'asc' },
    });

    const results = suppliers.map((s) => {
      let totalStockAtYard = 0;
      let totalStockAtCustomerSites = 0;

      const balancesFormatted = s.balances.map((b) => {
        const atYard = b.availableQty + b.reservedQty;
        const atSites = b.rentedOutQty;
        totalStockAtYard += atYard;
        totalStockAtCustomerSites += atSites;

        return {
          id: b.id,
          materialId: b.materialId,
          materialCode: b.material.code,
          materialName: b.material.name,
          materialCategory: b.material.category,
          size: b.material.size,
          specification: b.material.specification,
          uom: b.material.uom,
          availableQty: b.availableQty,
          reservedQty: b.reservedQty,
          rentedOutQty: b.rentedOutQty,
          stockAtYard: atYard,
          totalQty: atYard + atSites,
        };
      });

      return {
        id: s.id,
        code: s.code,
        name: s.name,
        gstin: s.gstin,
        phone: s.phone,
        email: s.email,
        address: s.address,
        paymentTerms: s.paymentTerms,
        totalStockAtYard,
        totalStockAtCustomerSites,
        totalOutstandingToSupplier: totalStockAtYard + totalStockAtCustomerSites,
        allocationsCount: s.allocations.length,
        balances: balancesFormatted,
      };
    });

    return res.json({ success: true, suppliers: results });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/suppliers/:id - Single supplier details and stock breakdown
// ---------------------------------------------------------------------------
suppliersRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const supplier = await prisma.supplier.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        balances: {
          include: { material: true },
        },
        allocations: {
          include: { material: true, deal: true },
        },
      },
    });

    if (!supplier) throw new AppError('Supplier not found', 404);

    let totalStockAtYard = 0;
    let totalStockAtCustomerSites = 0;

    const balances = supplier.balances.map((b) => {
      const atYard = b.availableQty + b.reservedQty;
      const atSites = b.rentedOutQty;
      totalStockAtYard += atYard;
      totalStockAtCustomerSites += atSites;

      return {
        id: b.id,
        materialId: b.materialId,
        materialCode: b.material.code,
        materialName: b.material.name,
        materialCategory: b.material.category,
        size: b.material.size,
        specification: b.material.specification,
        uom: b.material.uom,
        availableQty: b.availableQty,
        reservedQty: b.reservedQty,
        rentedOutQty: b.rentedOutQty,
        stockAtYard: atYard,
        totalQty: atYard + atSites,
      };
    });

    return res.json({
      success: true,
      supplier: {
        ...supplier,
        totalStockAtYard,
        totalStockAtCustomerSites,
        totalOutstandingToSupplier: totalStockAtYard + totalStockAtCustomerSites,
        balances,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/suppliers - Register new supplier (with optional initial stock)
// ---------------------------------------------------------------------------
const createSupplierSchema = z.object({
  code: z.string().min(2, 'Supplier code must be at least 2 characters'),
  name: z.string().min(2, 'Supplier name is required'),
  gstin: z.string().optional().nullable(),
  phone: z.string().min(10, 'Valid phone number is required'),
  email: z.string().email('Invalid email').optional().or(z.literal('')).nullable(),
  address: z.string().optional().nullable(),
  paymentTerms: z.string().optional().nullable(),
  initialStock: z
    .array(
      z.object({
        materialId: z.string().uuid(),
        quantity: z.number().int().positive('Quantity must be greater than 0'),
      })
    )
    .optional(),
});

suppliersRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const data = createSupplierSchema.parse(req.body);
    const companyId = req.user!.companyId;

    const exists = await prisma.supplier.findUnique({
      where: { companyId_code: { companyId, code: data.code } },
    });
    if (exists) throw new AppError(`Supplier code ${data.code} already exists`, 400);

    const location = await getOrCreateYardLocation(companyId);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Supplier record
      const supplier = await tx.supplier.create({
        data: {
          companyId,
          code: data.code,
          name: data.name,
          gstin: data.gstin || null,
          phone: data.phone,
          email: data.email || null,
          address: data.address || null,
          paymentTerms: data.paymentTerms || null,
        },
      });

      // 2. If initial stock items are provided, inward them into supplier-owned stock
      if (data.initialStock && data.initialStock.length > 0) {
        for (const item of data.initialStock) {
          const balance = await tx.stockBalance.create({
            data: {
              companyId,
              locationId: location.id,
              materialId: item.materialId,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId: supplier.id,
              availableQty: item.quantity,
              reservedQty: 0,
              rentedOutQty: 0,
            },
          });

          await tx.stockMovement.create({
            data: {
              companyId,
              locationId: location.id,
              materialId: item.materialId,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId: supplier.id,
              movementType: MovementType.OPENING_BALANCE,
              quantity: item.quantity,
              toStatus: InventoryStatus.AVAILABLE,
              referenceType: 'SUPPLIER_INITIAL_STOCK',
              notes: `Initial opening stock recorded during registration of supplier ${supplier.name} (${item.quantity} Nos)`,
              performedByUserId: req.user!.id,
            },
          });
        }
      }

      return supplier;
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'SUPPLIER',
      entityId: result.id,
      action: 'CREATE',
      afterState: result,
      reason: `Registered new supplier ${result.name} with ${data.initialStock?.length || 0} initial stock line(s)`,
    });

    return res.status(201).json({
      success: true,
      message: `Supplier ${result.name} registered successfully.`,
      supplier: result,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/suppliers/:id/inward-stock - Inward Scaffolding Stock from Supplier
// ---------------------------------------------------------------------------
const inwardSupplierStockSchema = z.object({
  challanReference: z.string().optional().nullable(),
  deliveryDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        materialId: z.string().uuid('Invalid material selection'),
        quantity: z.number().int().positive('Quantity must be greater than 0'),
      })
    )
    .min(1, 'Please add at least one material to inward'),
});

suppliersRouter.post(
  '/:id/inward-stock',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.STORE),
  async (req, res, next) => {
    try {
      const supplierId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = inwardSupplierStockSchema.parse(req.body);
      const companyId = req.user!.companyId;

      const supplier = await prisma.supplier.findFirst({
        where: { id: supplierId, companyId },
      });
      if (!supplier) throw new AppError('Supplier not found', 404);

      const location = await getOrCreateYardLocation(companyId);

      const updatedBalances = await prisma.$transaction(async (tx) => {
        const balances = [];

        for (const item of data.items) {
          const material = await tx.material.findFirst({
            where: { id: item.materialId, companyId },
          });
          if (!material) throw new AppError(`Material not found for ID ${item.materialId}`, 404);

          // Find or create StockBalance
          const existingBalance = await tx.stockBalance.findFirst({
            where: {
              companyId,
              locationId: location.id,
              materialId: item.materialId,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId,
            },
          });

          let balanceRecord;
          if (existingBalance) {
            balanceRecord = await tx.stockBalance.update({
              where: { id: existingBalance.id },
              data: {
                availableQty: { increment: item.quantity },
              },
            });
          } else {
            balanceRecord = await tx.stockBalance.create({
              data: {
                companyId,
                locationId: location.id,
                materialId: item.materialId,
                ownership: MaterialOwnership.SUPPLIER_OWNED,
                supplierId,
                availableQty: item.quantity,
                reservedQty: 0,
                rentedOutQty: 0,
              },
            });
          }

          // Record StockMovement
          await tx.stockMovement.create({
            data: {
              companyId,
              locationId: location.id,
              materialId: item.materialId,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId,
              movementType: MovementType.RECEIPT,
              quantity: item.quantity,
              toStatus: InventoryStatus.AVAILABLE,
              referenceType: 'SUPPLIER_CHALLAN',
              notes: `Inwarded ${item.quantity} Nos of ${material.name} from ${supplier.name}. DC Ref: ${data.challanReference || 'N/A'}. ${data.notes || ''}`,
              performedByUserId: req.user!.id,
            },
          });

          balances.push({
            materialName: material.name,
            quantity: item.quantity,
            newAvailable: balanceRecord.availableQty,
          });
        }

        return balances;
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'SUPPLIER_STOCK',
        entityId: supplier.id,
        action: 'INWARD',
        afterState: updatedBalances,
        reason: `Inwarded ${data.items.length} materials from supplier ${supplier.name}. Ref: ${data.challanReference || 'N/A'}`,
      });

      return res.json({
        success: true,
        message: `Successfully inwarded stock from ${supplier.name}.`,
        inwarded: updatedBalances,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/suppliers/:id/stock - Adjust/Edit specific material stock for supplier
// ---------------------------------------------------------------------------
const adjustStockSchema = z.object({
  materialId: z.string().uuid(),
  adjustmentType: z.enum(['SET_EXACT', 'ADD', 'SUBTRACT']),
  quantity: z.number().int().nonnegative(),
  reason: z.string().optional(),
});

suppliersRouter.patch(
  '/:id/stock',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.STORE),
  async (req, res, next) => {
    try {
      const supplierId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { materialId, adjustmentType, quantity, reason } = adjustStockSchema.parse(req.body);
      const companyId = req.user!.companyId;

      const [material, supplier] = await Promise.all([
        prisma.material.findFirst({ where: { id: materialId, companyId } }),
        prisma.supplier.findFirst({ where: { id: supplierId, companyId } }),
      ]);

      if (!material) throw new AppError('Material not found', 404);
      if (!supplier) throw new AppError('Supplier not found', 404);

      const location = await getOrCreateYardLocation(companyId);

      const result = await prisma.$transaction(async (tx) => {
        const balance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            materialId,
            ownership: MaterialOwnership.SUPPLIER_OWNED,
            supplierId,
          },
        });

        const currentAvailable = balance ? balance.availableQty : 0;
        let newAvailable = currentAvailable;

        if (adjustmentType === 'SET_EXACT') {
          newAvailable = quantity;
        } else if (adjustmentType === 'ADD') {
          newAvailable = currentAvailable + quantity;
        } else if (adjustmentType === 'SUBTRACT') {
          newAvailable = Math.max(0, currentAvailable - quantity);
        }

        const diff = newAvailable - currentAvailable;

        let updatedBalance;
        if (balance) {
          updatedBalance = await tx.stockBalance.update({
            where: { id: balance.id },
            data: { availableQty: newAvailable },
          });
        } else {
          updatedBalance = await tx.stockBalance.create({
            data: {
              companyId,
              locationId: location.id,
              materialId,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId,
              availableQty: newAvailable,
              reservedQty: 0,
              rentedOutQty: 0,
            },
          });
        }

        await tx.stockMovement.create({
          data: {
            companyId,
            locationId: location.id,
            materialId,
            ownership: MaterialOwnership.SUPPLIER_OWNED,
            supplierId,
            movementType: MovementType.ADJUSTMENT,
            quantity: Math.abs(diff),
            fromStatus: diff < 0 ? InventoryStatus.AVAILABLE : undefined,
            toStatus: diff > 0 ? InventoryStatus.AVAILABLE : undefined,
            referenceType: 'SUPPLIER_STOCK_ADJUSTMENT',
            notes: `Adjusted stock for ${supplier.name} - ${material.name}: ${adjustmentType} ${quantity} Nos. Reason: ${reason || 'Audit reconciliation'}`,
            performedByUserId: req.user!.id,
          },
        });

        return { updatedBalance, currentAvailable, newAvailable, diff };
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'SUPPLIER_STOCK',
        entityId: result.updatedBalance.id,
        action: 'ADJUST',
        afterState: result.updatedBalance,
        reason: `Supplier stock adjusted for ${material.name} (${result.diff >= 0 ? '+' : ''}${result.diff}). Reason: ${reason || 'N/A'}`,
      });

      return res.json({
        success: true,
        message: `Supplier stock updated for ${material.name}. Yard available is now ${result.newAvailable} Nos.`,
        balance: result.updatedBalance,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/suppliers/:id - Update Supplier details
// ---------------------------------------------------------------------------
const updateSupplierSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().min(10).optional(),
  gstin: z.string().optional().nullable(),
  email: z.string().email().optional().or(z.literal('')).nullable(),
  address: z.string().optional().nullable(),
  paymentTerms: z.string().optional().nullable(),
});

suppliersRouter.patch('/:id', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const data = updateSupplierSchema.parse(req.body);
    const companyId = req.user!.companyId;

    const existing = await prisma.supplier.findFirst({
      where: { id, companyId },
    });
    if (!existing) throw new AppError('Supplier not found', 404);

    const updated = await prisma.supplier.update({
      where: { id: existing.id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.phone ? { phone: data.phone } : {}),
        ...(data.gstin !== undefined ? { gstin: data.gstin || null } : {}),
        ...(data.email !== undefined ? { email: data.email || null } : {}),
        ...(data.address !== undefined ? { address: data.address || null } : {}),
        ...(data.paymentTerms !== undefined ? { paymentTerms: data.paymentTerms || null } : {}),
      },
    });

    return res.json({
      success: true,
      message: `Supplier ${updated.name} updated successfully.`,
      supplier: updated,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/suppliers/direct-delivery - Direct supplier delivery to customer site (Rule B)
// ---------------------------------------------------------------------------
const directDeliverySchema = z.object({
  dealId: z.string().uuid(),
  supplierId: z.string().uuid(),
  materialId: z.string().uuid(),
  quantity: z.number().int().positive(),
  deliveryDate: z.string().optional(),
  challanReference: z.string().optional(),
});

suppliersRouter.post('/direct-delivery', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const data = directDeliverySchema.parse(req.body);
    const companyId = req.user!.companyId;

    const deal = await prisma.rentalDeal.findFirst({
      where: { id: data.dealId, companyId },
    });
    if (!deal) throw new AppError('Deal not found', 404);

    const supplier = await prisma.supplier.findFirst({
      where: { id: data.supplierId, companyId },
    });
    if (!supplier) throw new AppError('Supplier not found', 404);

    const location = await getOrCreateYardLocation(companyId);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Record / update supplier allocation for the deal
      const allocation = await tx.supplierAllocation.create({
        data: {
          companyId,
          dealId: data.dealId,
          supplierId: data.supplierId,
          materialId: data.materialId,
          allocatedQty: data.quantity,
          deliveredDirectQty: data.quantity,
        },
      });

      // 2. Update supplier-owned stock balance rented at customer site (NEVER in company stock!)
      const existingBalance = await tx.stockBalance.findFirst({
        where: {
          companyId,
          locationId: location.id,
          materialId: data.materialId,
          ownership: MaterialOwnership.SUPPLIER_OWNED,
          supplierId: data.supplierId,
        },
      });

      if (existingBalance) {
        await tx.stockBalance.update({
          where: { id: existingBalance.id },
          data: {
            rentedOutQty: { increment: data.quantity },
          },
        });
      } else {
        await tx.stockBalance.create({
          data: {
            companyId,
            locationId: location.id,
            materialId: data.materialId,
            ownership: MaterialOwnership.SUPPLIER_OWNED,
            supplierId: data.supplierId,
            rentedOutQty: data.quantity,
            availableQty: 0,
            reservedQty: 0,
          },
        });
      }

      // 3. Record audited stock movement
      await tx.stockMovement.create({
        data: {
          companyId,
          locationId: location.id,
          materialId: data.materialId,
          ownership: MaterialOwnership.SUPPLIER_OWNED,
          supplierId: data.supplierId,
          movementType: MovementType.SUPPLIER_DIRECT_DISPATCH,
          quantity: data.quantity,
          toStatus: InventoryStatus.RENTED_OUT,
          referenceType: 'DEAL',
          referenceId: data.dealId,
          notes: `Supplier ${supplier.name} delivered ${data.quantity} directly to customer site (${deal.siteAddress}). Ref: ${data.challanReference || 'N/A'}`,
          performedByUserId: req.user!.id,
        },
      });

      // 4. Update deal dispatched quantity for this item
      const dealItem = await tx.rentalDealItem.findFirst({
        where: { dealId: data.dealId, materialId: data.materialId },
      });
      if (dealItem) {
        await tx.rentalDealItem.update({
          where: { id: dealItem.id },
          data: { dispatchedQty: { increment: data.quantity } },
        });
      }

      return allocation;
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'SUPPLIER_DELIVERY',
      entityId: result.id,
      action: 'DIRECT_DISPATCH',
      afterState: result,
      reason: `Direct supplier delivery to site for deal ${deal.dealNumber}`,
    });

    return res.json({ success: true, allocation: result });
  } catch (error) {
    next(error);
  }
});
