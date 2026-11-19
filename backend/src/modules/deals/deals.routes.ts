import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, DealStatus, TransportResponsibility, TransportBillingTreatment, MaterialOwnership, DocumentVerificationStatus, MovementType, InventoryStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const dealsRouter = Router();

// GET /api/v1/deals
dealsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { status, customerId } = req.query;
    const where: any = { companyId: req.user!.companyId };

    if (status) where.status = status as DealStatus;
    if (customerId) where.customerId = String(customerId);

    const deals = await prisma.rentalDeal.findMany({
      where,
      include: {
        customer: {
          include: {
            documents: true,
          },
        },
        items: { include: { material: true } },
        deliveryChallans: {
          select: {
            id: true,
            challanNumber: true,
            ackStatus: true,
            stampedCopyUrl: true,
            customerSignName: true,
            isSentToAccounts: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        _count: { select: { deliveryChallans: true, inwardChallans: true, invoices: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Check mandatory KYC policies for each deal
    const policies = await prisma.customerDocumentPolicy.findMany({
      where: { companyId: req.user!.companyId, isMandatory: true },
    });

    const enrichedDeals = await Promise.all(
      deals.map(async (deal) => {
        // Document compliance
        const custPolicies = policies.filter((p) => p.customerType === deal.customer.customerType);
        const missingDocs = custPolicies
          .filter((p) => {
            const doc = deal.customer.documents.find((d) => d.documentType === p.documentType);
            return !doc || doc.verificationStatus !== 'VERIFIED';
          })
          .map((p) => p.documentType);
        const isDocsVerified = missingDocs.length === 0;

        // Stock compliance check and item enrichment
        let isStockAvailable = true;
        const enrichedItems = await Promise.all(
          deal.items.map(async (item) => {
            const balance = await prisma.stockBalance.findFirst({
              where: {
                companyId: req.user!.companyId,
                materialId: item.materialId,
                ownership: MaterialOwnership.OWNED,
              },
            });
            const availableQty = balance ? balance.availableQty : 0;
            const remainingQty = Math.max(0, item.requestedQty - item.dispatchedQty);
            const isAvailable = availableQty >= remainingQty;
            if (!isAvailable) {
              isStockAvailable = false;
            }
            return {
              ...item,
              availableQty,
              remainingQty,
              isAvailable,
            };
          })
        );

        // Find associated lead if any
        const originatingLead = await prisma.lead.findFirst({
          where: {
            companyId: req.user!.companyId,
            OR: [
              { convertedDealId: deal.id },
              { convertedCustomerId: deal.customerId },
            ],
          },
          select: { id: true, leadNumber: true, customerName: true, source: true },
        });

        const hasDeliveryChallans = deal.deliveryChallans.length > 0;
        const allChallansStamped =
          hasDeliveryChallans && deal.deliveryChallans.every((c) => c.ackStatus === 'STAMPED_COPY_RECEIVED');
        const pendingAckChallans = deal.deliveryChallans.filter((c) => c.ackStatus !== 'STAMPED_COPY_RECEIVED');

        const commercialAudit = await prisma.auditLog.findFirst({
          where: {
            companyId: req.user!.companyId,
            entityType: 'DEAL',
            entityId: deal.id,
            action: 'COMMERCIALS_CONFIRMED',
          },
          orderBy: { createdAt: 'desc' },
        });
        const isCommercialsReviewed = Boolean(commercialAudit);
        const commercialsReviewedAt = commercialAudit?.createdAt || null;

        return {
          ...deal,
          items: enrichedItems,
          isDocsVerified,
          missingDocs,
          isStockAvailable,
          originatingLead,
          hasDeliveryChallans,
          allChallansStamped,
          pendingAckChallans,
          isCommercialsReviewed,
          commercialsReviewedAt,
        };
      })
    );

    return res.json({ success: true, deals: enrichedDeals });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/deals/:id
dealsRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        customer: {
          include: { documents: true },
        },
        items: { include: { material: true } },
        reservations: { include: { material: true } },
        supplierAllocations: { include: { material: true, supplier: true } },
        deliveryChallans: { include: { items: { include: { material: true } } } },
        inwardChallans: { include: { items: { include: { material: true } } } },
        invoices: true,
        damageAssessments: { include: { material: true } },
      },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    // Rule D Check: verify mandatory documents for this deal's customer
    const mandatoryPolicies = await prisma.customerDocumentPolicy.findMany({
      where: {
        companyId: req.user!.companyId,
        customerType: deal.customer.customerType,
        isMandatory: true,
      },
    });

    const missingDocs = mandatoryPolicies
      .filter((p) => {
        const doc = deal.customer.documents.find((d) => d.documentType === p.documentType);
        return !doc || doc.verificationStatus !== DocumentVerificationStatus.VERIFIED;
      })
      .map((p) => p.documentType);

    const isDocsVerified = deal.customer.isVerified || (mandatoryPolicies.length > 0 && missingDocs.length === 0);

    let isStockAvailable = true;
    const enrichedItems = await Promise.all(
      deal.items.map(async (item) => {
        const balance = await prisma.stockBalance.findFirst({
          where: {
            companyId: req.user!.companyId,
            materialId: item.materialId,
            ownership: MaterialOwnership.OWNED,
          },
        });
        const availableQty = balance ? balance.availableQty : 0;
        const remainingQty = Math.max(0, item.requestedQty - item.dispatchedQty);
        const isAvailable = availableQty >= remainingQty;
        if (!isAvailable) {
          isStockAvailable = false;
        }
        return {
          ...item,
          availableQty,
          remainingQty,
          isAvailable,
        };
      })
    );

    const hasDeliveryChallans = deal.deliveryChallans.length > 0;
    const allChallansStamped =
      hasDeliveryChallans && deal.deliveryChallans.every((c) => c.ackStatus === 'STAMPED_COPY_RECEIVED');
    const pendingAckChallans = deal.deliveryChallans.filter((c) => c.ackStatus !== 'STAMPED_COPY_RECEIVED');

    const commercialAudit = await prisma.auditLog.findFirst({
      where: {
        companyId: req.user!.companyId,
        entityType: 'DEAL',
        entityId: deal.id,
        action: 'COMMERCIALS_CONFIRMED',
      },
      orderBy: { createdAt: 'desc' },
    });
    const isCommercialsReviewed = Boolean(commercialAudit);
    const commercialsReviewedAt = commercialAudit?.createdAt || null;

    return res.json({
      success: true,
      deal: {
        ...deal,
        items: enrichedItems,
        isDocsVerified,
        missingDocs,
        isStockAvailable,
        hasDeliveryChallans,
        allChallansStamped,
        pendingAckChallans,
        isCommercialsReviewed,
        commercialsReviewedAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/deals (Create Draft Deal)
const createDealSchema = z.object({
  customerId: z.string().uuid(),
  siteAddress: z.string().min(5),
  siteCity: z.string().min(2),
  siteState: z.string().min(2),
  siteStateCode: z.string().min(2),
  rentalStartDate: z.string().datetime(),
  expectedEndDate: z.string().datetime().optional(),
  billingFrequency: z.string().default('MONTHLY'),
  partialMonthPolicy: z.string().default('PRORATA_CALENDAR'),
  securityDeposit: z.number().nonnegative().default(0),
  transportResponsibility: z.nativeEnum(TransportResponsibility).default(TransportResponsibility.CUSTOMER_ARRANGED),
  transportMode: z.string().optional(),
  agreedTransportCharge: z.number().nonnegative().default(0),
  transportBillingTreatment: z.nativeEnum(TransportBillingTreatment).default(TransportBillingTreatment.SEPARATELY_BILLED),
  paymentTerms: z.string().optional(),
  remarks: z.string().optional(),
  items: z.array(
    z.object({
      materialId: z.string().uuid(),
      ownership: z.nativeEnum(MaterialOwnership).default(MaterialOwnership.OWNED),
      supplierId: z.string().uuid().optional(),
      requestedQty: z.number().int().positive(),
      agreedMonthlyRate: z.number().nonnegative(),
      agreedDailyRate: z.number().nonnegative(),
    })
  ),
});

dealsRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const data = createDealSchema.parse(req.body);

    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, companyId: req.user!.companyId },
    });
    if (!customer) throw new AppError('Customer not found', 404);

    const count = await prisma.rentalDeal.count({ where: { companyId: req.user!.companyId } });
    const dealNumber = `DEAL-${(count + 1).toString().padStart(4, '0')}`;

    const deal = await prisma.rentalDeal.create({
      data: {
        companyId: req.user!.companyId,
        customerId: data.customerId,
        dealNumber,
        status: DealStatus.DRAFT,
        siteAddress: data.siteAddress,
        siteCity: data.siteCity,
        siteState: data.siteState,
        siteStateCode: data.siteStateCode,
        rentalStartDate: new Date(data.rentalStartDate),
        expectedEndDate: data.expectedEndDate ? new Date(data.expectedEndDate) : null,
        billingFrequency: data.billingFrequency,
        partialMonthPolicy: data.partialMonthPolicy,
        securityDeposit: data.securityDeposit,
        transportResponsibility: data.transportResponsibility,
        transportMode: data.transportMode,
        agreedTransportCharge: data.agreedTransportCharge,
        transportBillingTreatment: data.transportBillingTreatment,
        paymentTerms: data.paymentTerms,
        remarks: data.remarks,
        items: {
          create: data.items.map((i) => ({
            materialId: i.materialId,
            ownership: i.ownership,
            supplierId: i.supplierId,
            requestedQty: i.requestedQty,
            approvedQty: i.requestedQty,
            agreedMonthlyRate: i.agreedMonthlyRate,
            agreedDailyRate: i.agreedDailyRate,
            hsnCode: '995457',
          })),
        },
      },
      include: { items: true },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'CREATE',
      afterState: deal,
      reason: `Deal ${dealNumber} created for ${customer.legalName}`,
    });

    return res.status(201).json({ success: true, deal });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/deals/:id/approve (Rule D: Blocked if mandatory documents missing/unverified)
dealsRouter.post('/:id/approve', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD, Role.STORE), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        customer: {
          include: { documents: true },
        },
      },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    // Rule D Check: verify mandatory documents
    const mandatoryPolicies = await prisma.customerDocumentPolicy.findMany({
      where: {
        companyId: req.user!.companyId,
        customerType: deal.customer.customerType,
        isMandatory: true,
      },
    });

    const missingOrUnverified = mandatoryPolicies.filter((policy) => {
      const match = deal.customer.documents.find((d) => d.documentType === policy.documentType);
      return !match || match.verificationStatus !== DocumentVerificationStatus.VERIFIED;
    });

    if (!deal.customer.isVerified && missingOrUnverified.length > 0) {
      throw new AppError(
        `Approval BLOCKED by Rule D (Mandatory Documents Policy). Missing/unverified documents: ${missingOrUnverified.map((p) => p.documentType).join(', ')}`,
        400,
        { missingDocuments: missingOrUnverified.map((p) => p.documentType) }
      );
    }

    const updated = await prisma.rentalDeal.update({
      where: { id: deal.id },
      data: {
        status: DealStatus.APPROVED,
        approvedByUserId: req.user!.id,
        approvedAt: new Date(),
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'APPROVE',
      afterState: updated,
      reason: `Deal ${deal.dealNumber} approved after mandatory document verification`,
    });

    return res.json({ success: true, deal: updated });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/deals/:id/verify-advance (SOP Step 8: Accounts confirms 1-month advance deposit)
dealsRouter.post('/:id/verify-advance', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    const updated = await prisma.rentalDeal.update({
      where: { id: deal.id },
      data: {
        isAdvanceVerified: true,
        advanceVerifiedByUserId: req.user!.id,
        advanceVerifiedAt: new Date(),
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'VERIFY_ADVANCE',
      afterState: updated,
      reason: `Advance payment verified for deal ${deal.dealNumber}`,
    });

    return res.json({ success: true, deal: updated, message: '1-Month advance payment confirmed.' });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/deals/:id/send-to-accounts
// Storekeeper handoff: Sends verified active deal to Accounts department for invoicing
dealsRouter.post('/:id/send-to-accounts', authenticate, authorizeRoles(Role.ADMIN, Role.STORE), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        deliveryChallans: {
          include: { items: true },
        },
      },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    if (deal.deliveryChallans.length === 0) {
      throw new AppError('Cannot send to Accounts: No delivery challan has been created yet. Material must be dispatched first.', 400);
    }

    const unacknowledged = deal.deliveryChallans.filter((c) => c.ackStatus !== 'STAMPED_COPY_RECEIVED');
    if (unacknowledged.length > 0) {
      const numbers = unacknowledged.map((c) => c.challanNumber).join(', ');
      throw new AppError(
        `Handover to Accounts BLOCKED: Customer signed & stamped Delivery Challan is COMPULSORY before sending to Accounts. Please upload the stamped DC copy for ${numbers} first.`,
        400
      );
    }

    const now = new Date();

    const updatedDeal = await prisma.$transaction(async (tx) => {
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

      // Deduct inventory for all challans under this deal that haven't been deducted yet
      for (const challan of deal.deliveryChallans) {
        if (!challan.inventoryDeducted) {
          for (const item of challan.items) {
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
                referenceId: challan.id,
                notes: `Stock dispatched to client upon handover of Deal ${deal.dealNumber} to Accounts`,
                performedByUserId: req.user!.id,
              },
            });

            const dealItem = await tx.rentalDealItem.findFirst({
              where: { dealId: deal.id, materialId: item.materialId },
            });
            if (dealItem) {
              await tx.rentalDealItem.update({
                where: { id: dealItem.id },
                data: { dispatchedQty: { increment: item.quantity } },
              });
            }
          }

          await tx.deliveryChallan.update({
            where: { id: challan.id },
            data: {
              isSentToAccounts: true,
              sentToAccountsAt: now,
              sentToAccountsByUserId: req.user!.id,
              inventoryDeducted: true,
              inventoryDeductedAt: now,
            },
          });
        } else {
          await tx.deliveryChallan.update({
            where: { id: challan.id },
            data: {
              isSentToAccounts: true,
              sentToAccountsAt: now,
              sentToAccountsByUserId: req.user!.id,
            },
          });
        }
      }

      return await tx.rentalDeal.update({
        where: { id },
        data: {
          status: DealStatus.ACTIVE_RENTAL,
          isSentToAccounts: true,
          sentToAccountsAt: now,
          sentToAccountsByUserId: req.user!.id,
        },
      });
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'SEND_TO_ACCOUNTS',
      beforeState: deal,
      afterState: updatedDeal,
      reason: `Storekeeper sent deal ${deal.dealNumber} to Accounts Department for billing & invoicing`,
    });

    return res.json({
      success: true,
      message: `Deal ${deal.dealNumber} sent to Accounts Department for billing.`,
      deal: updatedDeal,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/deals/:id/commercials
// Accounts Review: Verify and adjust commercial terms (rates, dates, billing cycle) before monthly invoice generation
const updateCommercialsSchema = z.object({
  rentalStartDate: z.string().optional(),
  billingFrequency: z.string().optional(),
  partialMonthPolicy: z.string().optional(),
  securityDeposit: z.number().nonnegative().optional(),
  transportResponsibility: z.nativeEnum(TransportResponsibility).optional(),
  agreedTransportCharge: z.number().nonnegative().optional(),
  transportBillingTreatment: z.nativeEnum(TransportBillingTreatment).optional(),
  paymentTerms: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      agreedMonthlyRate: z.number().nonnegative(),
      agreedDailyRate: z.number().nonnegative(),
    })
  ).optional(),
});

dealsRouter.patch('/:id/commercials', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateCommercialsSchema.parse(req.body);

    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: { items: true },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    const updateDealData: any = {};
    if (data.rentalStartDate) updateDealData.rentalStartDate = new Date(data.rentalStartDate);
    if (data.billingFrequency) updateDealData.billingFrequency = data.billingFrequency;
    if (data.partialMonthPolicy) updateDealData.partialMonthPolicy = data.partialMonthPolicy;
    if (data.securityDeposit !== undefined) updateDealData.securityDeposit = data.securityDeposit;
    if (data.transportResponsibility) updateDealData.transportResponsibility = data.transportResponsibility;
    if (data.agreedTransportCharge !== undefined) updateDealData.agreedTransportCharge = data.agreedTransportCharge;
    if (data.transportBillingTreatment) updateDealData.transportBillingTreatment = data.transportBillingTreatment;
    if (data.paymentTerms !== undefined) updateDealData.paymentTerms = data.paymentTerms;
    if (data.remarks !== undefined) updateDealData.remarks = data.remarks;

    updateDealData.isSentToAccounts = true;

    const updated = await prisma.$transaction(async (tx) => {
      const d = await tx.rentalDeal.update({
        where: { id },
        data: updateDealData,
      });

      if (data.items && data.items.length > 0) {
        for (const item of data.items) {
          await tx.rentalDealItem.update({
            where: { id: item.id },
            data: {
              agreedMonthlyRate: item.agreedMonthlyRate,
              agreedDailyRate: item.agreedDailyRate,
            },
          });
        }
      }
      return d;
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'COMMERCIALS_CONFIRMED',
      beforeState: deal,
      afterState: updated,
      reason: `Accounts user ${req.user!.name} confirmed commercial terms & rental rates for deal ${deal.dealNumber}`,
    });

    return res.json({
      success: true,
      message: `Commercial terms for Deal ${deal.dealNumber} confirmed and forwarded to Billing & Invoices!`,
      deal: updated,
    });
  } catch (error) {
    next(error);
  }
});
