import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { publicCompanySelect, publicCustomerSelect, publicDealSelect, publicMaterialSelect } from '../../common/public-views.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus, DealStatus, TransportResponsibility } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { saveUploadIfDataUrl, deleteLocalUploadIfExists } from '../../common/upload-storage.js';

export const deliveryChallansRouter = Router();

// GET /api/v1/delivery-challans/public/:id (Unauthenticated public link for customer to view/download DC)
deliveryChallansRouter.get('/public/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const challan = await prisma.deliveryChallan.findUnique({
      where: { id },
      // Public share link: only the fields printed on the challan
      include: {
        company: { select: publicCompanySelect },
        deal: { select: publicDealSelect },
        items: {
          include: {
            material: { select: publicMaterialSelect },
          },
        },
      },
    });

    if (!challan) throw new AppError('Delivery challan not found', 404);

    const creator = challan.createdByUserId
      ? await prisma.user.findUnique({ where: { id: challan.createdByUserId }, select: { name: true } })
      : null;

    return res.json({ success: true, challan: { ...challan, createdByName: creator?.name || null } });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/delivery-challans
deliveryChallansRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { dealId } = req.query;
    const where: any = { companyId: req.user!.companyId };
    if (dealId) where.dealId = String(dealId);

    const challans = await prisma.deliveryChallan.findMany({
      where,
      include: {
        deal: { include: { customer: true } },
        items: { include: { material: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const userIds = Array.from(new Set(challans.map((c) => c.createdByUserId).filter((uid): uid is string => Boolean(uid))));
    const users = userIds.length
      ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : [];
    const userNameById = new Map(users.map((u) => [u.id, u.name]));

    return res.json({
      success: true,
      challans: challans.map((c) => ({
        ...c,
        createdByName: c.createdByUserId ? userNameById.get(c.createdByUserId) || null : null,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/delivery-challans/:id
deliveryChallansRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const challan = await prisma.deliveryChallan.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        company: true,
        deal: { include: { customer: true } },
        items: { include: { material: true } },
      },
    });

    if (!challan) throw new AppError('Delivery challan not found', 404);

    const creator = challan.createdByUserId
      ? await prisma.user.findUnique({ where: { id: challan.createdByUserId }, select: { name: true } })
      : null;

    return res.json({ success: true, challan: { ...challan, createdByName: creator?.name || null } });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/delivery-challans (Create and post dispatch transactionally)
const createChallanSchema = z.object({
  dealId: z.string().uuid(),
  challanDate: z.string().optional(),
  vehicleNumber: z.string().min(3),
  driverName: z.string().min(2),
  driverPhone: z.string().min(5),
  transporter: z.string().min(2),
  transportMode: z.string().optional(),
  transportResponsibility: z.nativeEnum(TransportResponsibility).default(TransportResponsibility.CUSTOMER_ARRANGED),
  poNumber: z.string().optional(),
  poDate: z.string().optional(),
  customerSignName: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(
    z.object({
      materialId: z.string().uuid(),
      ownership: z.nativeEnum(MaterialOwnership).default(MaterialOwnership.OWNED),
      supplierId: z.string().uuid().optional(),
      quantity: z.number().int().positive(),
      remarks: z.string().optional(),
    })
  ),
});

deliveryChallansRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const data = createChallanSchema.parse(req.body);

    const deal = await prisma.rentalDeal.findFirst({
      where: { id: data.dealId, companyId: req.user!.companyId },
      include: { customer: true, items: true },
    });
    if (!deal) throw new AppError('Rental deal not found', 404);

    const allowedStatuses: DealStatus[] = [
      DealStatus.APPROVED,
      DealStatus.STOCK_CONFIRMED,
      DealStatus.READY_FOR_DISPATCH,
      DealStatus.PARTIALLY_DISPATCHED,
      DealStatus.DISPATCHED,
      DealStatus.ACTIVE_RENTAL,
    ];

    if (!allowedStatuses.includes(deal.status)) {
      throw new AppError(`Cannot dispatch for deal with status '${deal.status}'. Deal must be approved or in active rental.`, 400);
    }

    // SOP Step 8 & Gap G-03: Advance payment verification barrier
    if (Number(deal.securityDeposit) > 0 && !deal.isAdvanceVerified) {
      throw new AppError(
        `Material dispatch BLOCKED by SOP Step 8: 1-Month advance payment / deposit (₹${Number(deal.securityDeposit).toLocaleString('en-IN')}) must be confirmed and verified by Accounts before dispatch.`,
        400
      );
    }

    // Validate supplier requirement on items
    for (const item of data.items) {
      if (item.ownership === MaterialOwnership.SUPPLIER_OWNED && !item.supplierId) {
        throw new AppError('Supplier selection is required for supplier-owned material dispatch.', 400);
      }
    }

    // Check if a Delivery Challan already exists for this deal (Enforce single challan rule)
    const existingDealChallan = await prisma.deliveryChallan.findFirst({
      where: { dealId: data.dealId, companyId: req.user!.companyId },
    });
    if (existingDealChallan) {
      throw new AppError(
        `Delivery Challan (${existingDealChallan.challanNumber}) has already been created for this deal. You cannot create a new delivery challan for this deal. Please download or upload the stamped copy for ${existingDealChallan.challanNumber}.`,
        400
      );
    }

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

    // Generate Challan Number: e.g. DC/283/2026-27 (Collision-proof)
    const prefix = company?.dcPrefix || 'DC';
    // Execute in PostgreSQL transaction
    const deliveryChallan = await prisma.$transaction(async (tx) => {
      // Race-free challan number, allocated inside the transaction
      const challanNumber = await DocumentNumbers.deliveryChallanNumber(req.user!.companyId, prefix, tx);

      // 1. Create Delivery Challan
      const dc = await tx.deliveryChallan.create({
        data: {
          companyId: req.user!.companyId,
          dealId: data.dealId,
          challanNumber,
          challanDate: data.challanDate ? new Date(data.challanDate) : new Date(),
          vehicleNumber: data.vehicleNumber,
          driverName: data.driverName,
          driverPhone: data.driverPhone,
          transporter: data.transporter,
          transportMode: data.transportMode,
          transportResponsibility: data.transportResponsibility,
          siteAddress: deal.siteAddress,
          poNumber: data.poNumber,
          poDate: data.poDate ? new Date(data.poDate) : null,
          customerSignName: data.customerSignName,
          isFinalized: true,
          notes: data.notes,
          createdByUserId: req.user!.id,
          items: {
            create: data.items.map((i) => ({
              materialId: i.materialId,
              ownership: i.ownership,
              supplierId: i.supplierId,
              quantity: i.quantity,
              uom: 'Nos',
              remarks: i.remarks,
            })),
          },
        },
        include: { items: { include: { material: true } } },
      });

      // 2. Enforce deal remaining quantity and stock availability check without immediately deducting
      for (const item of data.items) {
        const dealItem = await tx.rentalDealItem.findFirst({
          where: { dealId: data.dealId, materialId: item.materialId },
        });
        if (dealItem) {
          const remainingEligible = dealItem.approvedQty - dealItem.dispatchedQty;
          if (item.quantity > remainingEligible) {
            const material = await tx.material.findUnique({ where: { id: item.materialId } });
            throw new AppError(
              `Dispatch quantity (${item.quantity} Nos) exceeds remaining approved quantity (${remainingEligible} Nos) for ${material?.name || 'material'}.`,
              400
            );
          }
        }

        const balance = await tx.stockBalance.findFirst({
          where: {
            companyId: req.user!.companyId,
            materialId: item.materialId,
            ownership: item.ownership,
            supplierId: item.ownership === MaterialOwnership.SUPPLIER_OWNED ? item.supplierId : null,
          },
        });

        // Enforce physical yard stock availability check (prevent negative inventory)
        const totalYardStock = (balance?.availableQty || 0) + (balance?.reservedQty || 0);
        if (totalYardStock < item.quantity) {
          const material = await tx.material.findUnique({ where: { id: item.materialId } });
          throw new AppError(
            `Insufficient stock for dispatch of ${material?.name || 'material'}. Requested: ${item.quantity} Nos, but only ${totalYardStock} Nos available in yard.`,
            400
          );
        }
      }

      await tx.rentalDeal.update({
        where: { id: data.dealId },
        data: {
          status: DealStatus.DISPATCHED,
        },
      });

      return dc;
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DELIVERY_CHALLAN',
      entityId: deliveryChallan.id,
      action: 'DISPATCH',
      afterState: deliveryChallan,
      reason: `Dispatched delivery challan ${deliveryChallan.challanNumber}`,
    });

    const fullChallan = await prisma.deliveryChallan.findUnique({
      where: { id: deliveryChallan.id },
      include: {
        company: true,
        deal: { include: { customer: true } },
        items: { include: { material: true } },
      },
    });

    return res.status(201).json({ success: true, deliveryChallan: fullChallan || deliveryChallan });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/delivery-challans/:id/acknowledge
// Step 11 & 12 of SOP: Driver sign-off / Customer stamped DC copy & dispatch confirmation
const acknowledgeDcSchema = z.object({
  ackStatus: z.enum(['SIGNED_BY_DRIVER', 'STAMPED_COPY_RECEIVED']),
  customerSignName: z.string().optional(),
  stampedCopyUrl: z.string().optional(),
  dispatchEmailSent: z.boolean().default(false),
});

deliveryChallansRouter.patch('/:id/acknowledge', authenticate, authorizeRoles(Role.ADMIN, Role.STORE, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = acknowledgeDcSchema.parse(req.body);

    const existing = await prisma.deliveryChallan.findFirst({
      where: { id, companyId: req.user!.companyId },
    });

    if (!existing) throw new AppError('Delivery challan not found', 404);

    const storedStampedUrl = data.stampedCopyUrl
      ? saveUploadIfDataUrl(
          data.stampedCopyUrl,
          'stamped-challans',
          `stamped_${existing.challanNumber}`
        ) || data.stampedCopyUrl
      : undefined;

    if (storedStampedUrl && existing.stampedCopyUrl && existing.stampedCopyUrl !== storedStampedUrl) {
      deleteLocalUploadIfExists(existing.stampedCopyUrl);
    }

    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        ackStatus: data.ackStatus,
        customerSignName: data.customerSignName || existing.customerSignName,
        stampedCopyUrl: storedStampedUrl || existing.stampedCopyUrl,
        dispatchEmailSent: data.dispatchEmailSent,
      },
    });

    // If client stamped & signed copy is received, activate the rental deal for billing
    if (data.ackStatus === 'STAMPED_COPY_RECEIVED') {
      await prisma.rentalDeal.update({
        where: { id: existing.dealId },
        data: {
          status: DealStatus.ACTIVE_RENTAL,
        },
      });
    }

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DELIVERY_CHALLAN',
      entityId: updated.id,
      action: 'ACKNOWLEDGE',
      beforeState: existing,
      afterState: updated,
      reason: `Updated DC acknowledgment status to ${data.ackStatus}`,
    });

    return res.json({ success: true, deliveryChallan: updated });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/delivery-challans/:id/send-to-accounts
// Storekeeper handoff: Sends verified dispatch & deal to Accounts department for invoicing
deliveryChallansRouter.post('/:id/send-to-accounts', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.deliveryChallan.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        deal: {
          include: { customer: true },
        },
        items: true,
      },
    });

    if (!existing) throw new AppError('Delivery challan not found', 404);

    if (existing.ackStatus !== 'STAMPED_COPY_RECEIVED') {
      throw new AppError(
        'Handover to Accounts BLOCKED: Customer signed & stamped Delivery Challan is COMPULSORY before sending to Accounts. Please upload the stamped copy first.',
        400
      );
    }

    const now = new Date();

    // Execute handoff and inventory deduction in transaction
    const { updatedChallan, updatedDeal } = await prisma.$transaction(async (tx) => {
      // 1. If inventory has not yet been deducted for this challan, deduct it now
      if (!existing.inventoryDeducted) {
        let location = await tx.inventoryLocation.findFirst({ where: { companyId: req.user!.companyId } });
        if (!location) {
          location = await tx.inventoryLocation.create({
            data: {
              companyId: req.user!.companyId,
              name: 'Main Yard',
              code: 'MAIN_YARD',
            },
          });
        }

        for (const item of existing.items) {
          const balance = await tx.stockBalance.findFirst({
            where: {
              companyId: req.user!.companyId,
              materialId: item.materialId,
              ownership: item.ownership,
              supplierId: item.ownership === MaterialOwnership.SUPPLIER_OWNED ? item.supplierId : null,
            },
          });

          const reservedDeduction = balance && balance.reservedQty >= item.quantity ? item.quantity : (balance?.reservedQty || 0);
          const availableDeduction = item.quantity - reservedDeduction;

          if (balance) {
            await tx.stockBalance.update({
              where: { id: balance.id },
              data: {
                reservedQty: { decrement: reservedDeduction },
                availableQty: { decrement: availableDeduction },
                rentedOutQty: { increment: item.quantity },
              },
            });
          } else {
            await tx.stockBalance.create({
              data: {
                companyId: req.user!.companyId,
                locationId: location.id,
                materialId: item.materialId,
                ownership: item.ownership,
                supplierId: item.ownership === MaterialOwnership.SUPPLIER_OWNED ? item.supplierId : null,
                availableQty: 0,
                reservedQty: 0,
                rentedOutQty: item.quantity,
              },
            });
          }

          await tx.stockMovement.create({
            data: {
              companyId: req.user!.companyId,
              locationId: location.id,
              materialId: item.materialId,
              ownership: item.ownership,
              supplierId: item.supplierId,
              movementType: MovementType.DISPATCH,
              quantity: item.quantity,
              fromStatus: InventoryStatus.RESERVED,
              toStatus: InventoryStatus.RENTED_OUT,
              referenceType: 'DELIVERY_CHALLAN',
              referenceId: existing.id,
              notes: `Stock dispatched to client upon handover to Accounts for DC ${existing.challanNumber}`,
              performedByUserId: req.user!.id,
            },
          });

          // Update dispatchedQty on RentalDealItem
          const dealItem = await tx.rentalDealItem.findFirst({
            where: { dealId: existing.dealId, materialId: item.materialId },
          });
          if (dealItem) {
            await tx.rentalDealItem.update({
              where: { id: dealItem.id },
              data: { dispatchedQty: { increment: item.quantity } },
            });
          }
        }
      }

      const uc = await tx.deliveryChallan.update({
        where: { id },
        data: {
          isSentToAccounts: true,
          sentToAccountsAt: now,
          sentToAccountsByUserId: req.user!.id,
          inventoryDeducted: true,
          inventoryDeductedAt: existing.inventoryDeducted ? existing.inventoryDeductedAt : now,
        },
      });

      const ud = await tx.rentalDeal.update({
        where: { id: existing.dealId },
        data: {
          status: DealStatus.ACTIVE_RENTAL,
          isSentToAccounts: true,
          sentToAccountsAt: now,
          sentToAccountsByUserId: req.user!.id,
        },
      });

      return { updatedChallan: uc, updatedDeal: ud };
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DELIVERY_CHALLAN',
      entityId: updatedChallan.id,
      action: 'SEND_TO_ACCOUNTS',
      beforeState: existing,
      afterState: updatedChallan,
      reason: `Storekeeper sent DC ${existing.challanNumber} and Deal ${existing.deal?.dealNumber} to Accounts Department for billing`,
    });

    return res.json({
      success: true,
      message: `Delivery Challan ${existing.challanNumber} sent to Accounts Department for invoicing.`,
      deliveryChallan: updatedChallan,
      deal: updatedDeal,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/delivery-challans/:id (Edit Delivery Challan details, dates, PO, address, remarks & quantities)
const updateChallanSchema = z.object({
  challanNumber: z.string().min(1).optional(),
  challanDate: z.string().optional(),
  vehicleNumber: z.string().min(1).optional(),
  driverName: z.string().min(1).optional(),
  driverPhone: z.string().optional(),
  transporter: z.string().optional(),
  transportMode: z.string().optional().nullable(),
  transportResponsibility: z.nativeEnum(TransportResponsibility).optional(),
  siteAddress: z.string().min(1).optional(),
  poNumber: z.string().optional().or(z.literal('')).nullable(),
  poDate: z.string().optional().or(z.literal('')).nullable(),
  notes: z.string().optional().or(z.literal('')).nullable(),
  items: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        materialId: z.string().uuid(),
        quantity: z.number().int().positive(),
        remarks: z.string().optional().nullable(),
      })
    )
    .optional(),
});

deliveryChallansRouter.put('/:id', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateChallanSchema.parse(req.body);
    const companyId = req.user!.companyId;

    const existing = await prisma.deliveryChallan.findFirst({
      where: { id, companyId },
      include: {
        items: true,
        deal: { include: { _count: { select: { invoices: true } } } },
      },
    });
    if (!existing) throw new AppError('Delivery challan not found', 404);

    if (existing.isSentToAccounts || existing.deal?.isSentToAccounts || (existing.deal?._count?.invoices ?? 0) > 0) {
      throw new AppError('Cannot edit Delivery Challan once it has been forwarded to Accounts / Invoice.', 400);
    }

    if (data.challanNumber && data.challanNumber.trim().toLowerCase() !== existing.challanNumber.toLowerCase()) {
      const dup = await prisma.deliveryChallan.findFirst({
        where: {
          companyId,
          challanNumber: { equals: data.challanNumber.trim(), mode: 'insensitive' },
          id: { not: id },
        },
      });
      if (dup) {
        throw new AppError(`Duplicate DC number not allowed: ${data.challanNumber.trim()} already exists.`, 400);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.items && data.items.length > 0) {
        for (const nextItem of data.items) {
          const prevItem = existing.items.find(
            (i) => (nextItem.id && i.id === nextItem.id) || i.materialId === nextItem.materialId
          );
          if (!prevItem) continue;

          const delta = nextItem.quantity - prevItem.quantity;

          await tx.deliveryChallanItem.update({
            where: { id: prevItem.id },
            data: {
              quantity: nextItem.quantity,
              remarks: nextItem.remarks !== undefined ? nextItem.remarks : prevItem.remarks,
            },
          });

          if (delta !== 0 && existing.inventoryDeducted) {
            const balance = await tx.stockBalance.findFirst({
              where: {
                companyId,
                materialId: prevItem.materialId,
                ownership: prevItem.ownership,
                supplierId: prevItem.ownership === MaterialOwnership.SUPPLIER_OWNED ? prevItem.supplierId : null,
              },
            });

            if (balance) {
              if (delta > 0 && balance.availableQty < delta) {
                throw new AppError(`Insufficient yard stock to increase quantity by ${delta} Nos.`, 400);
              }
              await tx.stockBalance.update({
                where: { id: balance.id },
                data: {
                  availableQty: delta > 0 ? { decrement: delta } : { increment: Math.abs(delta) },
                  rentedOutQty: delta > 0 ? { increment: delta } : { decrement: Math.abs(delta) },
                },
              });
            }

            const dealItem = await tx.rentalDealItem.findFirst({
              where: { dealId: existing.dealId, materialId: prevItem.materialId },
            });
            if (dealItem) {
              await tx.rentalDealItem.update({
                where: { id: dealItem.id },
                data: {
                  dispatchedQty: delta > 0 ? { increment: delta } : { decrement: Math.abs(delta) },
                },
              });
            }
          }
        }
      }

      return tx.deliveryChallan.update({
        where: { id },
        data: {
          challanNumber: data.challanNumber ? data.challanNumber.trim() : existing.challanNumber,
          challanDate: data.challanDate ? new Date(data.challanDate) : existing.challanDate,
          vehicleNumber: data.vehicleNumber !== undefined ? data.vehicleNumber.trim().toUpperCase() : existing.vehicleNumber,
          driverName: data.driverName !== undefined ? data.driverName.trim() : existing.driverName,
          driverPhone: data.driverPhone !== undefined ? data.driverPhone.trim() : existing.driverPhone,
          transporter: data.transporter !== undefined ? data.transporter.trim() : existing.transporter,
          transportMode: data.transportMode !== undefined ? data.transportMode : existing.transportMode,
          transportResponsibility: data.transportResponsibility ?? existing.transportResponsibility,
          siteAddress: data.siteAddress !== undefined ? data.siteAddress.trim() : existing.siteAddress,
          poNumber: data.poNumber !== undefined ? (data.poNumber?.trim() || null) : existing.poNumber,
          poDate: data.poDate !== undefined ? (data.poDate ? new Date(data.poDate) : null) : existing.poDate,
          notes: data.notes !== undefined ? (data.notes?.trim() || null) : existing.notes,
        },
        include: {
          deal: { include: { customer: true } },
          items: { include: { material: true } },
        },
      });
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'DELIVERY_CHALLAN',
      entityId: updated.id,
      action: 'UPDATE',
      beforeState: existing,
      afterState: updated,
      reason: `Delivery Challan ${updated.challanNumber} edited`,
    });

    return res.json({ success: true, deliveryChallan: updated });
  } catch (error) {
    next(error);
  }
});
