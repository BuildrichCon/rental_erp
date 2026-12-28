import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { publicCompanySelect, publicCustomerSelect, publicDealSelect, publicMaterialSelect } from '../../common/public-views.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, MaterialOwnership, MovementType, InventoryStatus, DealStatus, TransportResponsibility, InvoiceStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { saveUploadIfDataUrl, deleteLocalUploadIfExists } from '../../common/upload-storage.js';
import { calculateGst, numberToIndianWords } from '../../common/gst.js';
import { parsePagination, buildPaginationMeta } from '../../common/pagination.js';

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
    const { dealId, search } = req.query;
    const where: any = { companyId: req.user!.companyId };
    if (dealId) where.dealId = String(dealId);
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { challanNumber: { contains: q, mode: 'insensitive' } },
        { siteAddress: { contains: q, mode: 'insensitive' } },
        { vehicleNumber: { contains: q, mode: 'insensitive' } },
        { driverName: { contains: q, mode: 'insensitive' } },
        { deal: { customer: { legalName: { contains: q, mode: 'insensitive' } } } },
      ];
    }

    const pg = parsePagination(req.query, 25);
    const [total, challans] = await Promise.all([
      prisma.deliveryChallan.count({ where }),
      prisma.deliveryChallan.findMany({
        where,
        include: {
          deal: { include: { customer: true } },
          items: { include: { material: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...(pg.enabled ? { skip: pg.skip, take: pg.take } : {}),
      }),
    ]);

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
      pagination: buildPaginationMeta(total, pg.page, pg.enabled ? pg.limit : Math.max(1, total)),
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
        items: { include: { material: true } },
        deal: {
          include: {
            customer: true,
            items: { include: { material: true } },
            deliveryChallans: { include: { items: true } },
            inwardChallans: { include: { items: true } },
            invoices: { include: { items: true } },
            _count: { select: { invoices: true } },
          },
        },
      },
    });
    if (!existing) throw new AppError('Delivery challan not found', 404);

    // Non-admin users cannot edit DCs already handed to Accounts / invoiced;
    // ADMIN can edit and changes cascade automatically to Deal, StockBalance, and linked Invoices.
    if (
      req.user!.role !== Role.ADMIN &&
      (existing.isSentToAccounts || existing.deal?.isSentToAccounts || (existing.deal?._count?.invoices ?? 0) > 0)
    ) {
      throw new AppError('Cannot edit Delivery Challan once it has been forwarded to Accounts / Invoice.', 400);
    }

    const oldChallanNumber = existing.challanNumber;
    const newChallanNumber = data.challanNumber ? data.challanNumber.trim() : existing.challanNumber;
    const dcNumberChanged = newChallanNumber.toLowerCase() !== oldChallanNumber.toLowerCase();

    if (dcNumberChanged) {
      const dup = await prisma.deliveryChallan.findFirst({
        where: {
          companyId,
          challanNumber: { equals: newChallanNumber, mode: 'insensitive' },
          id: { not: id },
        },
      });
      if (dup) {
        throw new AppError(`Duplicate DC number not allowed: ${newChallanNumber} already exists.`, 400);
      }
    }

    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new AppError('Company not found', 404);

    let qtyChanged = false;
    let siteAddressChanged = false;
    let invoicesUpdated = 0;
    let dealUpdated = false;

    const updated = await prisma.$transaction(async (tx) => {
      if (data.items && data.items.length > 0) {
        for (const nextItem of data.items) {
          const prevItem = existing.items.find(
            (i) => (nextItem.id && i.id === nextItem.id) || i.materialId === nextItem.materialId
          );
          if (!prevItem) continue;

          const delta = nextItem.quantity - prevItem.quantity;
          if (delta !== 0) qtyChanged = true;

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
          }

          if (delta !== 0) {
            const dealItem = await tx.rentalDealItem.findFirst({
              where: { dealId: existing.dealId, materialId: prevItem.materialId },
            });
            if (dealItem) {
              const nextDispatched = Math.max(0, dealItem.dispatchedQty + delta);
              await tx.rentalDealItem.update({
                where: { id: dealItem.id },
                data: {
                  dispatchedQty: nextDispatched,
                  ...(nextDispatched > dealItem.requestedQty ? { requestedQty: nextDispatched } : {}),
                  ...(nextDispatched > dealItem.approvedQty ? { approvedQty: nextDispatched } : {}),
                },
              });
              dealUpdated = true;
            }
          }
        }
      }

      const nextSite = data.siteAddress !== undefined ? data.siteAddress.trim() : existing.siteAddress;
      if (data.siteAddress !== undefined && nextSite && nextSite !== existing.siteAddress) {
        siteAddressChanged = true;
      }

      const updatedDc = await tx.deliveryChallan.update({
        where: { id },
        data: {
          challanNumber: newChallanNumber,
          challanDate: data.challanDate ? new Date(data.challanDate) : existing.challanDate,
          vehicleNumber: data.vehicleNumber !== undefined ? data.vehicleNumber.trim().toUpperCase() : existing.vehicleNumber,
          driverName: data.driverName !== undefined ? data.driverName.trim() : existing.driverName,
          driverPhone: data.driverPhone !== undefined ? data.driverPhone.trim() : existing.driverPhone,
          transporter: data.transporter !== undefined ? data.transporter.trim() : existing.transporter,
          transportMode: data.transportMode !== undefined ? data.transportMode : existing.transportMode,
          transportResponsibility: data.transportResponsibility ?? existing.transportResponsibility,
          siteAddress: nextSite,
          poNumber: data.poNumber !== undefined ? (data.poNumber?.trim() || null) : existing.poNumber,
          poDate: data.poDate !== undefined ? (data.poDate ? new Date(data.poDate) : null) : existing.poDate,
          notes: data.notes !== undefined ? (data.notes?.trim() || null) : existing.notes,
        },
        include: {
          deal: { include: { customer: true } },
          items: { include: { material: true } },
        },
      });

      // Cascade Site Address / PO to linked Deal if applicable
      if (existing.deal && (siteAddressChanged || data.poNumber !== undefined || data.poDate !== undefined)) {
        const otherDcs = existing.deal.deliveryChallans.filter((d) => d.id !== id);
        const shouldUpdateDealSite =
          siteAddressChanged &&
          (otherDcs.length === 0 || otherDcs.every((d) => d.siteAddress.trim().toLowerCase() === existing.siteAddress.trim().toLowerCase()));
        await tx.rentalDeal.update({
          where: { id: existing.dealId },
          data: {
            ...(shouldUpdateDealSite ? { siteAddress: nextSite } : {}),
            ...(data.poNumber !== undefined ? { poNumber: data.poNumber?.trim() || null } : {}),
            ...(data.poDate !== undefined ? { poDate: data.poDate ? new Date(data.poDate) : null } : {}),
          },
        });
        dealUpdated = true;
      }

      // Cascade DC Number / Item Quantities / Site Address to all linked non-cancelled Invoices on this Deal
      const linkedInvoices = (existing.deal?.invoices || []).filter(
        (inv) => inv.status !== InvoiceStatus.CANCELLED
      );

      if (linkedInvoices.length > 0 && (dcNumberChanged || qtyChanged || siteAddressChanged)) {
        const freshDealDcs = await tx.deliveryChallan.findMany({
          where: { dealId: existing.dealId, companyId },
          include: { items: { include: { material: true } } },
        });
        const freshDealItems = await tx.rentalDealItem.findMany({
          where: { dealId: existing.dealId },
          include: { material: true },
        });
        const inwardChallans = existing.deal?.inwardChallans || [];

        const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const oldDcRegex = new RegExp(escapeRegex(oldChallanNumber), 'gi');

        for (const inv of linkedInvoices) {
          let nextCustomerNotes = inv.customerNotes || '';
          if (dcNumberChanged) {
            nextCustomerNotes = nextCustomerNotes.replace(oldDcRegex, newChallanNumber);
          }

          if (qtyChanged) {
            const startDate = new Date(inv.billingPeriodStart);
            const endDate = new Date(inv.billingPeriodEnd);
            const rentalDays = inv.rentalDays || Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);
            const daysInMonth = new Date(endDate.getFullYear(), endDate.getMonth() + 1, 0).getDate();
            const isFullMonth = rentalDays >= daysInMonth;

            // Aggregate dispatched qty across all DCs of this deal
            const matAgg = new Map<string, { qty: number; dealItem: any }>();
            for (const d of freshDealDcs) {
              for (const di of d.items) {
                const dealItem = freshDealItems.find((x) => x.materialId === di.materialId);
                if (!dealItem) continue;
                const cur = matAgg.get(di.materialId) || { qty: 0, dealItem };
                cur.qty += Number(di.quantity || 0);
                matAgg.set(di.materialId, cur);
              }
            }

            // Subtract prior returns before billingPeriodStart
            const priorRetMap = new Map<string, number>();
            for (const ic of inwardChallans) {
              if (new Date(ic.returnDate) < startDate) {
                for (const it of ic.items) {
                  priorRetMap.set(it.materialId, (priorRetMap.get(it.materialId) || 0) + Number(it.receivedQty || 0));
                }
              }
            }

            const dcListStr = freshDealDcs.map((d) => d.challanNumber).join(', ');
            let subtotal = 0;
            const newLines: any[] = [];
            for (const [mId, agg] of matAgg.entries()) {
              const billableQty = Math.max(0, agg.qty - (priorRetMap.get(mId) || 0));
              if (billableQty <= 0) continue;
              const rate = Number(agg.dealItem.agreedMonthlyRate || 0);
              const taxable = isFullMonth
                ? Math.round(billableQty * rate * 100) / 100
                : Math.round(((billableQty * rate * rentalDays) / daysInMonth) * 100) / 100;
              subtotal += taxable;
              newLines.push({
                invoiceId: inv.id,
                materialId: mId,
                description: `${agg.dealItem.material.name}${agg.dealItem.material.size ? ` (${agg.dealItem.material.size})` : ''}`,
                hsnCode: agg.dealItem.hsnCode || agg.dealItem.material.hsnCode || '995457',
                quantity: billableQty,
                uom: agg.dealItem.material.uom || 'Nos',
                rate,
                perUnit: 'Month',
                taxableAmount: taxable,
                rentalPeriodNotes: `Combined DCs: ${dcListStr} | ${startDate.toLocaleDateString('en-GB', { timeZone: 'UTC' })} to ${endDate.toLocaleDateString('en-GB', { timeZone: 'UTC' })} (${rentalDays} Days)`,
              });
            }

            const extraCharges =
              Number(inv.transportCharges || 0) + Number(inv.damageCharges || 0) - Number(inv.discountAmount || 0);
            const gst = calculateGst(
              Math.max(0, subtotal + extraCharges),
              company.stateCode,
              existing.deal!.customer.billingStateCode
            );

            await tx.invoiceItem.deleteMany({ where: { invoiceId: inv.id } });
            if (newLines.length > 0) {
              await tx.invoiceItem.createMany({
                data: newLines.map((li) => ({
                  ...li,
                  cgstRate: gst.cgstRate,
                  cgstAmount: Math.round(((li.taxableAmount * gst.cgstRate) / 100) * 100) / 100,
                  sgstRate: gst.sgstRate,
                  sgstAmount: Math.round(((li.taxableAmount * gst.sgstRate) / 100) * 100) / 100,
                  igstRate: gst.igstRate,
                  igstAmount: Math.round(((li.taxableAmount * gst.igstRate) / 100) * 100) / 100,
                  totalAmount: li.taxableAmount,
                })),
              });
            }

            const paid = Number(inv.paidAmount || 0);
            await tx.invoice.update({
              where: { id: inv.id },
              data: {
                subtotal,
                taxableAmount: gst.taxableAmount,
                cgstRate: gst.cgstRate,
                cgstAmount: gst.cgstAmount,
                sgstRate: gst.sgstRate,
                sgstAmount: gst.sgstAmount,
                igstRate: gst.igstRate,
                igstAmount: gst.igstAmount,
                totalTaxAmount: gst.totalTaxAmount,
                roundOff: gst.roundOff,
                totalAmount: gst.totalAmount,
                outstandingAmount: Math.max(0, gst.totalAmount - paid),
                amountInWords: numberToIndianWords(gst.totalAmount),
                customerNotes: nextCustomerNotes || inv.customerNotes,
              },
            });
            invoicesUpdated++;
          } else if (dcNumberChanged || siteAddressChanged) {
            if (dcNumberChanged) {
              for (const item of inv.items) {
                if (item.rentalPeriodNotes) {
                  const nextNote = item.rentalPeriodNotes.replace(oldDcRegex, newChallanNumber);
                  if (nextNote !== item.rentalPeriodNotes) {
                    await tx.invoiceItem.update({
                      where: { id: item.id },
                      data: { rentalPeriodNotes: nextNote },
                    });
                  }
                }
              }
            }
            if (nextCustomerNotes !== (inv.customerNotes || '')) {
              await tx.invoice.update({
                where: { id: inv.id },
                data: { customerNotes: nextCustomerNotes },
              });
            }
            invoicesUpdated++;
          }
        }
      }

      return updatedDc;
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'DELIVERY_CHALLAN',
      entityId: updated.id,
      action: 'UPDATE',
      beforeState: { challanNumber: existing.challanNumber, siteAddress: existing.siteAddress },
      afterState: {
        challanNumber: updated.challanNumber,
        siteAddress: updated.siteAddress,
        dealUpdated,
        invoicesUpdated,
      },
      reason: `Delivery Challan ${updated.challanNumber} edited (synced: deal=${dealUpdated}, invoices=${invoicesUpdated})`,
    });

    return res.json({
      success: true,
      deliveryChallan: updated,
      synced: { dealUpdated, invoicesUpdated },
    });
  } catch (error) {
    next(error);
  }
});
