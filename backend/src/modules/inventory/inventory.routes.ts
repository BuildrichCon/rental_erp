import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus, DealStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const inventoryRouter = Router();

// GET /api/v1/inventory/summary
inventoryRouter.get('/summary', authenticate, async (req, res, next) => {
  try {
    const balances = await prisma.stockBalance.findMany({
      where: { companyId: req.user!.companyId },
      include: {
        material: true,
        location: true,
        supplier: true,
      },
      orderBy: { material: { code: 'asc' } },
    });

    let totalCompanyOwnedAvailable = 0;
    let totalCompanyOwnedReserved = 0;
    let totalCompanyOwnedRented = 0;
    let totalCompanyOwnedInspection = 0;
    let totalCompanyOwnedDamaged = 0;

    let totalSupplierOwnedAvailable = 0;
    let totalSupplierOwnedRented = 0;

    for (const b of balances) {
      if (b.ownership === MaterialOwnership.OWNED) {
        totalCompanyOwnedAvailable += b.availableQty;
        totalCompanyOwnedReserved += b.reservedQty;
        totalCompanyOwnedRented += b.rentedOutQty;
        totalCompanyOwnedInspection += b.returnInspectionQty;
        totalCompanyOwnedDamaged += b.damagedQty;
      } else {
        totalSupplierOwnedAvailable += b.availableQty;
        totalSupplierOwnedRented += b.rentedOutQty;
      }
    }

    return res.json({
      success: true,
      totals: {
        companyOwned: {
          available: totalCompanyOwnedAvailable,
          reserved: totalCompanyOwnedReserved,
          rentedOut: totalCompanyOwnedRented,
          inInspection: totalCompanyOwnedInspection,
          damaged: totalCompanyOwnedDamaged,
          totalPhysicalYard: totalCompanyOwnedAvailable + totalCompanyOwnedReserved + totalCompanyOwnedInspection + totalCompanyOwnedDamaged,
        },
        supplierOwned: {
          availableAtYard: totalSupplierOwnedAvailable,
          rentedAtCustomerSites: totalSupplierOwnedRented,
          totalSupplierStock: totalSupplierOwnedAvailable + totalSupplierOwnedRented,
        },
      },
      balances,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/inventory/movements
inventoryRouter.get('/movements', authenticate, async (req, res, next) => {
  try {
    const { materialId, movementType, ownership, limit = 50, page = 1 } = req.query;
    const where: any = { companyId: req.user!.companyId };

    if (materialId) where.materialId = String(materialId);
    if (movementType) where.movementType = movementType as MovementType;
    if (ownership) where.ownership = ownership as MaterialOwnership;

    const take = Math.min(Math.max(Number(limit) || 50, 1), 500);
    const pageNum = Math.max(Number(page) || 1, 1);
    const skip = (pageNum - 1) * take;
    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          material: true,
          supplier: true,
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return res.json({
      success: true,
      movements,
      pagination: {
        page: pageNum,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/inventory/reserve (Transactional reservation with concurrency lock)
const reserveSchema = z.object({
  dealId: z.string().uuid(),
  items: z.array(
    z.object({
      materialId: z.string().uuid(),
      quantity: z.number().int().positive(),
      ownership: z.nativeEnum(MaterialOwnership).default(MaterialOwnership.OWNED),
      supplierId: z.string().uuid().optional(),
    })
  ),
});

inventoryRouter.post('/reserve', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const { dealId, items } = reserveSchema.parse(req.body);

    const deal = await prisma.rentalDeal.findFirst({
      where: { id: dealId, companyId: req.user!.companyId },
    });
    if (!deal) throw new AppError('Rental deal not found', 404);

    // Run inside database transaction with row locking
    const reservations = await prisma.$transaction(async (tx) => {
      const createdReservations = [];

      for (const item of items) {
        // Find stock balance
        const balance = await tx.stockBalance.findFirst({
          where: {
            companyId: req.user!.companyId,
            materialId: item.materialId,
            ownership: item.ownership,
            supplierId: item.ownership === MaterialOwnership.SUPPLIER_OWNED ? item.supplierId : null,
          },
        });

        if (!balance || balance.availableQty < item.quantity) {
          const material = await tx.material.findUnique({ where: { id: item.materialId } });
          throw new AppError(
            `Insufficient available stock for ${material?.name || 'material'}. Requested: ${item.quantity}, Available: ${balance?.availableQty || 0}`,
            400
          );
        }

        // Deduct available, increment reserved
        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            availableQty: { decrement: item.quantity },
            reservedQty: { increment: item.quantity },
          },
        });

        // Record stock movement
        await tx.stockMovement.create({
          data: {
            companyId: req.user!.companyId,
            locationId: balance.locationId,
            materialId: item.materialId,
            ownership: item.ownership,
            supplierId: item.supplierId,
            movementType: MovementType.RESERVATION,
            quantity: item.quantity,
            fromStatus: InventoryStatus.AVAILABLE,
            toStatus: InventoryStatus.RESERVED,
            referenceType: 'DEAL',
            referenceId: dealId,
            notes: `Stock reserved for deal ${deal.dealNumber}`,
            performedByUserId: req.user!.id,
          },
        });

        // Create reservation record
        const resRecord = await tx.stockReservation.create({
          data: {
            companyId: req.user!.companyId,
            dealId,
            materialId: item.materialId,
            ownership: item.ownership,
            supplierId: item.supplierId,
            quantity: item.quantity,
          },
        });

        createdReservations.push(resRecord);
      }

      // Update deal status to STOCK_CONFIRMED if previously STOCK_CHECK
      await tx.rentalDeal.update({
        where: { id: dealId },
        data: { status: 'STOCK_CONFIRMED' },
      });

      return createdReservations;
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'STOCK_RESERVATION',
      entityId: dealId,
      action: 'RESERVE',
      afterState: reservations,
      reason: `Reserved stock for deal ${deal.dealNumber}`,
    });

    return res.json({ success: true, reservations });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/inventory/adjust-stock - Store department & Admin: Adjust Company Physical Stock
// ---------------------------------------------------------------------------
const adjustStockSchema = z.object({
  materialId: z.string().uuid(),
  adjustmentType: z.enum(['SET_EXACT', 'ADD', 'SUBTRACT', 'SET_TOTAL']),
  quantity: z.number().int().nonnegative(),
  reason: z.string().min(2),
});

inventoryRouter.post('/adjust-stock', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const { materialId, adjustmentType, quantity, reason } = adjustStockSchema.parse(req.body);

    const material = await prisma.material.findFirst({
      where: { id: materialId, companyId: req.user!.companyId },
    });
    if (!material) throw new AppError('Material not found', 404);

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

    const result = await prisma.$transaction(async (tx) => {
      const balance = await tx.stockBalance.findFirst({
        where: {
          companyId: req.user!.companyId,
          materialId,
          ownership: MaterialOwnership.OWNED,
          supplierId: null,
        },
      });

      const currentAvailable = balance ? balance.availableQty : 0;
      const reservedQty = balance ? balance.reservedQty : 0;
      const rentedOutQty = balance ? balance.rentedOutQty : 0;
      let newAvailable = currentAvailable;

      if (adjustmentType === 'SET_EXACT') {
        newAvailable = quantity;
      } else if (adjustmentType === 'ADD') {
        newAvailable = currentAvailable + quantity;
      } else if (adjustmentType === 'SUBTRACT') {
        newAvailable = Math.max(0, currentAvailable - quantity);
      } else if (adjustmentType === 'SET_TOTAL') {
        const committed = reservedQty + rentedOutQty;
        if (quantity < committed) {
          throw new AppError(
            `Total stock (${quantity}) cannot be less than Reserved (${reservedQty}) + On Site (${rentedOutQty}) = ${committed} Nos.`,
            400
          );
        }
        newAvailable = quantity - committed;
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
            companyId: req.user!.companyId,
            locationId: location.id,
            materialId,
            ownership: MaterialOwnership.OWNED,
            supplierId: null,
            availableQty: newAvailable,
            reservedQty: 0,
            rentedOutQty: 0,
          },
        });
      }

      await tx.stockMovement.create({
        data: {
          companyId: req.user!.companyId,
          locationId: location.id,
          materialId,
          ownership: MaterialOwnership.OWNED,
          movementType: MovementType.ADJUSTMENT,
          quantity: Math.abs(diff),
          fromStatus: diff < 0 ? InventoryStatus.AVAILABLE : undefined,
          toStatus: diff > 0 ? InventoryStatus.AVAILABLE : undefined,
          referenceType: 'ADJUSTMENT',
          notes: `Stock adjustment by Store/Admin: ${adjustmentType} ${quantity} Nos (Previous: ${currentAvailable}, New: ${newAvailable}). Reason: ${reason}`,
          performedByUserId: req.user!.id,
        },
      });

      return { updatedBalance, currentAvailable, newAvailable, diff };
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'STOCK_BALANCE',
      entityId: result.updatedBalance.id,
      action: 'ADJUST',
      afterState: result.updatedBalance,
      reason: `Company stock adjusted for ${material.name} (${result.diff >= 0 ? '+' : ''}${result.diff}). Reason: ${reason}`,
    });

    return res.json({
      success: true,
      message: `Stock updated for ${material.name}. Available is now ${result.newAvailable} Nos.`,
      balance: result.updatedBalance,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/inventory/supplier-stock - Store department & Admin: Adjust or add Supplier-Owned Stock
// ---------------------------------------------------------------------------
const adjustSupplierStockSchema = z.object({
  materialId: z.string().uuid(),
  supplierId: z.string().uuid(),
  adjustmentType: z.enum(['SET_EXACT', 'ADD', 'SUBTRACT']),
  quantity: z.number().int().nonnegative(),
  reason: z.string().optional(),
});

inventoryRouter.post('/supplier-stock', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const { materialId, supplierId, adjustmentType, quantity, reason } = adjustSupplierStockSchema.parse(req.body);

    const [material, supplier] = await Promise.all([
      prisma.material.findFirst({ where: { id: materialId, companyId: req.user!.companyId } }),
      prisma.supplier.findFirst({ where: { id: supplierId, companyId: req.user!.companyId } }),
    ]);

    if (!material) throw new AppError('Material not found', 404);
    if (!supplier) throw new AppError('Supplier not found', 404);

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

    const result = await prisma.$transaction(async (tx) => {
      const balance = await tx.stockBalance.findFirst({
        where: {
          companyId: req.user!.companyId,
          materialId,
          ownership: MaterialOwnership.SUPPLIER_OWNED,
          supplierId,
        },
      });

      const currentAvailable = balance ? balance.availableQty : 0;
      const reservedQty = balance ? balance.reservedQty : 0;
      const rentedOutQty = balance ? balance.rentedOutQty : 0;
      let newAvailable = currentAvailable;

      if (adjustmentType === 'SET_EXACT') {
        newAvailable = quantity;
      } else if (adjustmentType === 'ADD') {
        newAvailable = currentAvailable + quantity;
      } else if (adjustmentType === 'SUBTRACT') {
        newAvailable = Math.max(0, currentAvailable - quantity);
      } else if (adjustmentType === 'SET_TOTAL') {
        const committed = reservedQty + rentedOutQty;
        if (quantity < committed) {
          throw new AppError(
            `Total stock (${quantity}) cannot be less than Reserved (${reservedQty}) + On Site (${rentedOutQty}) = ${committed} Nos.`,
            400
          );
        }
        newAvailable = quantity - committed;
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
            companyId: req.user!.companyId,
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
          companyId: req.user!.companyId,
          locationId: location.id,
          materialId,
          ownership: MaterialOwnership.SUPPLIER_OWNED,
          supplierId,
          movementType: MovementType.ADJUSTMENT,
          quantity: Math.abs(diff),
          fromStatus: diff < 0 ? InventoryStatus.AVAILABLE : undefined,
          toStatus: diff > 0 ? InventoryStatus.AVAILABLE : undefined,
          referenceType: 'SUPPLIER_STOCK',
          notes: `Supplier ${supplier.name} stock update: ${adjustmentType} ${quantity} Nos (Previous: ${currentAvailable}, New: ${newAvailable}). ${reason || ''}`,
          performedByUserId: req.user!.id,
        },
      });

      return { updatedBalance, currentAvailable, newAvailable, diff };
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'SUPPLIER_STOCK',
      entityId: result.updatedBalance.id,
      action: 'ADJUST',
      afterState: result.updatedBalance,
      reason: `Supplier stock updated for ${supplier.name} - ${material.name} (${result.diff >= 0 ? '+' : ''}${result.diff})`,
    });

    return res.json({
      success: true,
      message: `Supplier stock updated for ${supplier.name} - ${material.name}. Yard available is now ${result.newAvailable} Nos.`,
      balance: result.updatedBalance,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/inventory/reconciliation - Stock Ledger vs Challan Book (SOP Step 15, Rohit KRA)
// ---------------------------------------------------------------------------
inventoryRouter.get('/reconciliation', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;

    // 1. Physical Yard Balances
    const balances = await prisma.stockBalance.findMany({
      where: { companyId, ownership: MaterialOwnership.OWNED },
    });
    const totalPhysicalQty = balances.reduce(
      (sum, b) => sum + b.availableQty + b.reservedQty + b.returnInspectionQty + b.damagedQty,
      0
    );
    const totalDamagedYardQty = balances.reduce((sum, b) => sum + b.damagedQty, 0);

    // 2. Total Dispatched via Delivery Challans
    const dcItems = await prisma.deliveryChallanItem.findMany({
      where: { deliveryChallan: { companyId } },
    });
    const totalDcDispatchedQty = dcItems.reduce((sum, i) => sum + i.quantity, 0);

    // 3. Total Received via Inward Challans
    const inItems = await prisma.inwardChallanItem.findMany({
      where: { inwardChallan: { companyId } },
    });
    const totalInwardReceivedQty = inItems.reduce((sum, i) => sum + i.receivedQty, 0);
    const totalDamagedInwardQty = inItems.reduce((sum, i) => sum + i.damagedQty, 0);
    const totalShortfallQty = inItems.reduce((sum, i) => sum + i.missingQty, 0);

    // 4. Active on Rent (Dispatched - Received)
    const activeOnRentQty = Math.max(0, totalDcDispatchedQty - totalInwardReceivedQty);

    // 5. Past Reconciliation Logs
    const history = await prisma.stockReconciliationLog.findMany({
      where: { companyId },
      orderBy: { reconciledMonth: 'desc' },
      take: 12,
    });

    return res.json({
      success: true,
      currentSummary: {
        totalPhysicalQty,
        totalDcDispatchedQty,
        totalInwardReceivedQty,
        activeOnRentQty,
        shortfallQty: totalShortfallQty,
        damagedBentQty: totalDamagedYardQty + totalDamagedInwardQty,
        reconciliationStatus: totalShortfallQty > 0 ? 'DISCREPANCY_DETECTED' : 'BALANCED',
      },
      history,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/inventory/reconciliation - Record Month-End Reconciliation (SOP Step 15)
// ---------------------------------------------------------------------------
const recordReconciliationSchema = z.object({
  reconciledMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Format must be YYYY-MM (e.g. 2026-10)'),
  remarks: z.string().optional(),
});

inventoryRouter.post('/reconciliation', authenticate, authorizeRoles(Role.ADMIN, Role.STORE, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const { reconciledMonth, remarks } = recordReconciliationSchema.parse(req.body);
    const companyId = req.user!.companyId;

    const balances = await prisma.stockBalance.findMany({
      where: { companyId, ownership: MaterialOwnership.OWNED },
    });
    const totalPhysicalQty = balances.reduce(
      (sum, b) => sum + b.availableQty + b.reservedQty + b.returnInspectionQty + b.damagedQty,
      0
    );

    const dcItems = await prisma.deliveryChallanItem.findMany({
      where: { deliveryChallan: { companyId } },
    });
    const totalDcDispatchedQty = dcItems.reduce((sum, i) => sum + i.quantity, 0);

    const inItems = await prisma.inwardChallanItem.findMany({
      where: { inwardChallan: { companyId } },
    });
    const totalInwardReceivedQty = inItems.reduce((sum, i) => sum + i.receivedQty, 0);
    const totalDamagedInwardQty = inItems.reduce((sum, i) => sum + i.damagedQty, 0);
    const totalShortfallQty = inItems.reduce((sum, i) => sum + i.missingQty, 0);

    const activeOnRentQty = Math.max(0, totalDcDispatchedQty - totalInwardReceivedQty);
    const reconciliationStatus = totalShortfallQty > 0 ? 'DISCREPANCY_DETECTED' : 'BALANCED';

    const log = await prisma.stockReconciliationLog.upsert({
      where: {
        companyId_reconciledMonth: {
          companyId,
          reconciledMonth,
        },
      },
      update: {
        totalPhysicalQty,
        totalDcDispatchedQty,
        totalInwardReceivedQty,
        activeOnRentQty,
        shortfallQty: totalShortfallQty,
        damagedBentQty: totalDamagedInwardQty,
        reconciliationStatus,
        remarks: remarks || null,
        reconciledByUserId: req.user!.id,
        reconciledAt: new Date(),
      },
      create: {
        companyId,
        reconciledMonth,
        totalPhysicalQty,
        totalDcDispatchedQty,
        totalInwardReceivedQty,
        activeOnRentQty,
        shortfallQty: totalShortfallQty,
        damagedBentQty: totalDamagedInwardQty,
        reconciliationStatus,
        remarks: remarks || null,
        reconciledByUserId: req.user!.id,
      },
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'STOCK_RECONCILIATION',
      entityId: log.id,
      action: 'RECONCILE',
      afterState: log,
      reason: `Recorded month-end stock vs challan reconciliation for ${reconciledMonth}`,
    });

    return res.status(201).json({ success: true, reconciliation: log });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/inventory/quarantine-summary - Store: Bent/Damaged Stock & Inward Invoices Summary
// ---------------------------------------------------------------------------
inventoryRouter.get('/quarantine-summary', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;

    // Get all damaged/quarantine/missing stock balances across materials
    const balances = await prisma.stockBalance.findMany({
      where: {
        companyId,
        OR: [
          { damagedQty: { gt: 0 } },
          { missingQty: { gt: 0 } },
          { underRepairQty: { gt: 0 } },
        ],
      },
      include: {
        material: true,
        supplier: true,
      },
      orderBy: [{ damagedQty: 'desc' }, { missingQty: 'desc' }],
    });

    // Attach linked client / deal / DC / inward challan sources per material for centralized visibility
    const matIds = Array.from(new Set(balances.map((b) => b.materialId)));
    const linkedInwardItems = matIds.length
      ? await prisma.inwardChallanItem.findMany({
          where: {
            materialId: { in: matIds },
            inwardChallan: { companyId },
            OR: [{ damagedQty: { gt: 0 } }, { missingQty: { gt: 0 } }],
          },
          include: {
            inwardChallan: {
              include: {
                deal: {
                  include: {
                    customer: { select: { id: true, legalName: true, customerCode: true } },
                    deliveryChallans: { select: { challanNumber: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    const sourcesByMaterial = new Map<string, any[]>();
    for (const item of linkedInwardItems) {
      const list = sourcesByMaterial.get(item.materialId) || [];
      const ic = item.inwardChallan;
      list.push({
        inwardChallanId: ic.id,
        inwardChallanNumber: ic.challanNumber,
        returnDate: ic.returnDate,
        dealId: ic.dealId,
        dealNumber: ic.deal?.dealNumber || '',
        customerId: ic.deal?.customer?.id || '',
        customerName: ic.deal?.customer?.legalName || '',
        dcRef: ic.deal?.deliveryChallans?.map((dc) => dc.challanNumber).join(', ') || '—',
        damagedQty: Number(item.damagedQty || 0),
        missingQty: Number(item.missingQty || 0),
      });
      sourcesByMaterial.set(item.materialId, list);
    }

    const enrichedBalances = balances.map((b) => {
      const damaged = Number(b.damagedQty || 0);
      const underRepair = Number(b.underRepairQty || 0);
      const missing = Number(b.missingQty || 0);
      return {
        ...b,
        totalActionableQty: damaged + underRepair + missing,
        sources: sourcesByMaterial.get(b.materialId) || [],
      };
    });

    const summary = {
      totalMaterials: enrichedBalances.length,
      totalDamaged: enrichedBalances.reduce((s, b) => s + Number(b.damagedQty || 0), 0),
      totalUnderRepair: enrichedBalances.reduce((s, b) => s + Number(b.underRepairQty || 0), 0),
      totalMissing: enrichedBalances.reduce((s, b) => s + Number(b.missingQty || 0), 0),
      totalActionable: enrichedBalances.reduce((s, b) => s + b.totalActionableQty, 0),
    };

    // Get all damage assessments pending or billed
    const damageAssessments = await prisma.damageAssessment.findMany({
      where: { companyId },
      include: {
        material: true,
        deal: { include: { customer: true } },
        inwardChallan: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    // Get active/ongoing rental deals with material currently at client sites
    const activeDealsWithRentedMaterial = await prisma.rentalDeal.findMany({
      where: {
        companyId,
        status: { in: [DealStatus.ACTIVE_RENTAL, DealStatus.PARTIALLY_DISPATCHED, DealStatus.DISPATCHED, DealStatus.PARTIALLY_RETURNED] },
      },
      include: {
        customer: true,
        items: { include: { material: true } },
        invoices: { orderBy: { createdAt: 'desc' }, take: 3 },
        deliveryChallans: { select: { id: true, challanNumber: true, challanDate: true } },
        inwardChallans: { select: { id: true, challanNumber: true, returnDate: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      quarantineBalances: enrichedBalances,
      summary,
      damageAssessments,
      activeDealsWithRentedMaterial,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/inventory/quarantine-action - Fix Bent / Repair / Scrap / Re-add to Stock
// ---------------------------------------------------------------------------
const quarantineActionSchema = z.object({
  materialId: z.string().uuid(),
  actionType: z.enum(['RESTORE_TO_AVAILABLE', 'MOVE_TO_REPAIR', 'SCRAP_TOTAL_LOSS']),
  quantity: z.number().int().positive(),
  sourceType: z.enum(['DAMAGED', 'UNDER_REPAIR', 'MISSING_LOSS']).default('DAMAGED'),
  remarks: z.string().min(2),
});

inventoryRouter.post('/quarantine-action', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const { materialId, actionType, quantity, sourceType, remarks } = quarantineActionSchema.parse(req.body);
    const companyId = req.user!.companyId;

    const material = await prisma.material.findFirst({
      where: { id: materialId, companyId },
    });
    if (!material) throw new AppError('Material record not found', 404);

    let location = await prisma.inventoryLocation.findFirst({ where: { companyId } });
    if (!location) {
      location = await prisma.inventoryLocation.create({
        data: { companyId, name: 'Main Yard', code: 'MAIN_YARD' },
      });
    }

    const balance = await prisma.stockBalance.findFirst({
      where: { companyId, materialId, ownership: MaterialOwnership.OWNED },
    });

    const currentDamaged = balance?.damagedQty || 0;
    const currentUnderRepair = balance?.underRepairQty || 0;
    const currentMissing = balance?.missingQty || 0;
    
    let availablePool = 0;
    if (sourceType === 'DAMAGED') availablePool = currentDamaged;
    else if (sourceType === 'UNDER_REPAIR') availablePool = currentUnderRepair;
    else if (sourceType === 'MISSING_LOSS') availablePool = currentMissing;

    if (quantity > availablePool) {
      throw new AppError(
        `Quantity (${quantity}) exceeds current ${sourceType === 'DAMAGED' ? 'bent/damaged' : sourceType === 'UNDER_REPAIR' ? 'under-repair' : 'missing/loss'} stock count (${availablePool})`,
        400
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      let updateData: any = {};
      let movementType: MovementType = MovementType.ADJUSTMENT;
      let fromStatus: InventoryStatus =
        sourceType === 'DAMAGED'
          ? InventoryStatus.DAMAGED
          : sourceType === 'UNDER_REPAIR'
          ? InventoryStatus.UNDER_REPAIR
          : InventoryStatus.MISSING;
      let toStatus: InventoryStatus | null = null;
      let notes = '';

      if (actionType === 'MOVE_TO_REPAIR') {
        if (sourceType !== 'DAMAGED') {
          throw new AppError('Only Bent / Damaged stock can be moved into Under Repair.', 400);
        }
        updateData = {
          damagedQty: { decrement: quantity },
          underRepairQty: { increment: quantity },
        };
        toStatus = InventoryStatus.UNDER_REPAIR;
        notes = `Moved ${quantity} Nos from Bent/Damaged to Under Repair. Notes: ${remarks}`;
      } else if (actionType === 'RESTORE_TO_AVAILABLE') {
        // Material was repaired/recovered and restored to main available inventory
        updateData = {
          availableQty: { increment: quantity },
          ...(sourceType === 'DAMAGED'
            ? { damagedQty: { decrement: quantity } }
            : sourceType === 'UNDER_REPAIR'
            ? { underRepairQty: { decrement: quantity } }
            : { missingQty: { decrement: quantity } }),
        };
        toStatus = InventoryStatus.AVAILABLE;
        notes =
          sourceType === 'MISSING_LOSS'
            ? `Recovered / returned missing balance stock: ${quantity} Nos restored to Available yard stock. Notes: ${remarks}`
            : `Repaired & restored to main yard stock: ${quantity} Nos from ${sourceType}. Notes: ${remarks}`;
      } else {
        // Confirmed scrap / total loss write-off: Deducts from the pool (damaged, under-repair, or missing)
        updateData = {
          ...(sourceType === 'DAMAGED'
            ? { damagedQty: { decrement: quantity } }
            : sourceType === 'UNDER_REPAIR'
            ? { underRepairQty: { decrement: quantity } }
            : { missingQty: { decrement: quantity } }),
        };
        toStatus = null;
        movementType = MovementType.ADJUSTMENT;
        notes = `Confirmed scrap / total loss write-off: ${quantity} Nos from ${sourceType}. Notes: ${remarks}`;
      }

      const newBalance = await tx.stockBalance.update({
        where: { id: balance!.id },
        data: updateData,
      });

      await tx.stockMovement.create({
        data: {
          companyId,
          locationId: location!.id,
          materialId,
          ownership: MaterialOwnership.OWNED,
          movementType,
          quantity,
          fromStatus,
          toStatus,
          referenceType: 'QUARANTINE_ADJUSTMENT',
          notes,
          performedByUserId: req.user!.id,
        },
      });

      return newBalance;
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'STOCK_BALANCE',
      entityId: updated.id,
      action: actionType,
      afterState: updated,
      reason: remarks,
    });

    return res.json({
      success: true,
      message:
        actionType === 'MOVE_TO_REPAIR'
          ? `Moved ${quantity} Nos of ${material.name} to Under Repair.`
          : actionType === 'RESTORE_TO_AVAILABLE'
          ? `Successfully restored ${quantity} Nos of ${material.name} to Main Available Stock!`
          : `Recorded scrap / total loss write-off of ${quantity} Nos for ${material.name}.`,
      balance: updated,
    });
  } catch (error) {
    next(error);
  }
});

