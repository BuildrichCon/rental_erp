import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus, DealStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const returnsRouter = Router();

// GET /api/v1/returns
returnsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { dealId } = req.query;
    const where: any = { companyId: req.user!.companyId };
    if (dealId) where.dealId = String(dealId);

    const inwardChallans = await prisma.inwardChallan.findMany({
      where,
      include: {
        deal: { include: { customer: true } },
        items: { include: { material: true } },
        damageAssessments: { include: { material: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ success: true, inwardChallans });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/returns/:id
returnsRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const inward = await prisma.inwardChallan.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        company: true,
        deal: { include: { customer: true } },
        items: { include: { material: true } },
        damageAssessments: { include: { material: true } },
      },
    });

    if (!inward) throw new AppError('Inward challan not found', 404);

    return res.json({ success: true, inwardChallan: inward });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/returns (Create Inward Challan & Receive Material)
const createInwardSchema = z.object({
  dealId: z.string().uuid(),
  vehicleNumber: z.string().min(3),
  driverName: z.string().min(2),
  driverPhone: z.string().min(10),
  transporter: z.string().min(2),
  customerRepresentative: z.string().optional(),
  woNumber: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(
    z.object({
      materialId: z.string().uuid(),
      ownership: z.nativeEnum(MaterialOwnership).default(MaterialOwnership.OWNED),
      supplierId: z.string().uuid().optional(),
      qtyAsPerDc: z.number().int().nonnegative(),
      receivedQty: z.number().int().positive(),
      acceptedQty: z.number().int().nonnegative(),
      damagedQty: z.number().int().nonnegative().default(0),
      missingQty: z.number().int().nonnegative().default(0),
      inspectionRemarks: z.string().optional(),
      repairCostPerUnit: z.number().nonnegative().default(0),
      replaceCostPerUnit: z.number().nonnegative().default(0),
    })
  ),
});

returnsRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const data = createInwardSchema.parse(req.body);

    const deal = await prisma.rentalDeal.findFirst({
      where: { id: data.dealId, companyId: req.user!.companyId },
      include: { customer: true, items: true },
    });
    if (!deal) throw new AppError('Rental deal not found', 404);

    const company = await prisma.company.findUnique({ where: { id: req.user!.companyId } });
    let location = await prisma.inventoryLocation.findFirst({ where: { companyId: req.user!.companyId } });
    if (!location) {
      location = await prisma.inventoryLocation.create({
        data: {
          companyId: req.user!.companyId,
          name: 'Main Yard',
          code: 'MAIN_YARD',
        },
      });
    }

    // Validate cumulative return quantities
    for (const item of data.items) {
      const dealItem = deal.items.find((di) => di.materialId === item.materialId);
      const outstandingDispatched = dealItem ? dealItem.dispatchedQty - dealItem.returnedQty : 0;

      if (item.receivedQty > outstandingDispatched) {
        throw new AppError(
          `Received quantity (${item.receivedQty}) exceeds eligible outstanding dispatched quantity (${outstandingDispatched})`,
          400
        );
      }

      if (item.acceptedQty + item.damagedQty + item.missingQty !== item.receivedQty) {
        throw new AppError(
          `Discrepancy: Accepted (${item.acceptedQty}) + Damaged (${item.damagedQty}) + Missing (${item.missingQty}) must equal Received (${item.receivedQty})`,
          400
        );
      }
    }

    const inPrefix = company?.inPrefix || 'IN';
    let inSeq = (await prisma.inwardChallan.count({ where: { companyId: req.user!.companyId } })) + 1;
    let challanNumber = `${inPrefix}/${inSeq.toString().padStart(3, '0')}/2026-27`;
    while (await prisma.inwardChallan.findFirst({ where: { companyId: req.user!.companyId, challanNumber } })) {
      inSeq++;
      challanNumber = `${inPrefix}/${inSeq.toString().padStart(3, '0')}/2026-27`;
    }

    const inwardChallan = await prisma.$transaction(async (tx) => {
      const ic = await tx.inwardChallan.create({
        data: {
          companyId: req.user!.companyId,
          dealId: data.dealId,
          challanNumber,
          returnDate: new Date(),
          vehicleNumber: data.vehicleNumber,
          driverName: data.driverName,
          driverPhone: data.driverPhone,
          transporter: data.transporter,
          customerRepresentative: data.customerRepresentative,
          woNumber: data.woNumber,
          isInspected: true,
          notes: data.notes,
          receivedByUserId: req.user!.id,
          items: {
            create: data.items.map((i) => ({
              materialId: i.materialId,
              ownership: i.ownership,
              supplierId: i.supplierId,
              qtyAsPerDc: i.qtyAsPerDc,
              receivedQty: i.receivedQty,
              acceptedQty: i.acceptedQty,
              damagedQty: i.damagedQty,
              missingQty: i.missingQty,
              inspectionRemarks: i.inspectionRemarks,
            })),
          },
        },
        include: { items: true },
      });

      for (const item of data.items) {
        const balance = await tx.stockBalance.findFirst({
          where: {
            companyId: req.user!.companyId,
            materialId: item.materialId,
            ownership: item.ownership,
            supplierId: item.ownership === MaterialOwnership.SUPPLIER_OWNED ? item.supplierId : null,
          },
        });

        if (balance) {
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: {
              rentedOutQty: { decrement: item.receivedQty },
              availableQty: { increment: item.acceptedQty },
              damagedQty: { increment: item.damagedQty },
              missingQty: { increment: item.missingQty },
            },
          });
        } else {
          await tx.stockBalance.create({
            data: {
              companyId: req.user!.companyId,
              locationId: location!.id,
              materialId: item.materialId,
              ownership: item.ownership,
              supplierId: item.ownership === MaterialOwnership.SUPPLIER_OWNED ? item.supplierId : null,
              availableQty: item.acceptedQty,
              damagedQty: item.damagedQty,
              missingQty: item.missingQty,
              rentedOutQty: 0,
              reservedQty: 0,
            },
          });
        }

        await tx.stockMovement.create({
          data: {
            companyId: req.user!.companyId,
            locationId: location!.id,
            materialId: item.materialId,
            ownership: item.ownership,
            supplierId: item.supplierId,
            movementType: MovementType.RETURN_RECEIVED,
            quantity: item.receivedQty,
            fromStatus: InventoryStatus.RENTED_OUT,
            toStatus: InventoryStatus.AVAILABLE,
            referenceType: 'INWARD_CHALLAN',
            referenceId: ic.id,
            notes: `Returned via ${challanNumber}: Accepted ${item.acceptedQty}, Damaged ${item.damagedQty}, Missing ${item.missingQty}`,
            performedByUserId: req.user!.id,
          },
        });

        if (item.damagedQty > 0 || item.missingQty > 0) {
          const totalCharge =
            item.damagedQty * item.repairCostPerUnit + item.missingQty * item.replaceCostPerUnit;

          await tx.damageAssessment.create({
            data: {
              companyId: req.user!.companyId,
              dealId: data.dealId,
              inwardChallanId: ic.id,
              materialId: item.materialId,
              quantityDamaged: item.damagedQty,
              quantityMissing: item.missingQty,
              repairChargePerUnit: item.repairCostPerUnit,
              replaceChargePerUnit: item.replaceCostPerUnit,
              totalChargeable: totalCharge,
              status: 'PENDING_REVIEW',
              remarks: item.inspectionRemarks,
              assessedByUserId: req.user!.id,
            },
          });
        }

        const dealItem = await tx.rentalDealItem.findFirst({
          where: { dealId: data.dealId, materialId: item.materialId },
        });
        if (dealItem) {
          await tx.rentalDealItem.update({
            where: { id: dealItem.id },
            data: { returnedQty: { increment: item.receivedQty } },
          });
        }
      }

      const allDealItems = await tx.rentalDealItem.findMany({ where: { dealId: data.dealId } });
      const isFullyReturned = allDealItems.every((di) => di.returnedQty >= di.dispatchedQty && di.dispatchedQty > 0);

      await tx.rentalDeal.update({
        where: { id: data.dealId },
        data: {
          status: isFullyReturned ? DealStatus.RETURNED_PENDING_SETTLEMENT : DealStatus.PARTIALLY_RETURNED,
          actualEndDate: isFullyReturned ? new Date() : null,
        },
      });

      return ic;
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'INWARD_CHALLAN',
      entityId: inwardChallan.id,
      action: 'RECEIVE_RETURN',
      afterState: inwardChallan,
      reason: `Recorded return via inward challan ${inwardChallan.challanNumber}`,
    });

    return res.status(201).json({ success: true, inwardChallan });
  } catch (error) {
    next(error);
  }
});
