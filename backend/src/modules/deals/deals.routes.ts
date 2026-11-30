import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, DealStatus, TransportResponsibility, TransportBillingTreatment, MaterialOwnership, DocumentVerificationStatus, MovementType, InventoryStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { evaluateCustomerCompliance } from '../../common/compliance.js';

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
        // Document compliance using Rule D (GST verified or PAN+Aadhaar verified)
        const compliance = evaluateCustomerCompliance(
          deal.customer.customerType,
          deal.customer.documents || []
        );
        const isDocsVerified = deal.customer.isVerified || compliance.isComplianceComplete;
        const missingDocs = compliance.missingDocs;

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

    // Rule D Check: verify statutory documents for this deal's customer
    const compliance = evaluateCustomerCompliance(
      deal.customer.customerType,
      deal.customer.documents || []
    );
    const missingDocs = compliance.missingDocs;
    const isDocsVerified = deal.customer.isVerified || compliance.isComplianceComplete;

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
const approveDealSchema = z.object({
  rentAgreementKey: z.string().optional(),
  workOrderKey: z.string().optional(),
  depositPaymentMethod: z.string().optional(),
  depositUtrNumber: z.string().optional(),
  depositBankName: z.string().optional(),
  depositPaymentDate: z.string().optional(),
  depositReceiptUrl: z.string().optional(),
});

dealsRouter.post('/:id/approve', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD, Role.STORE), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = approveDealSchema.safeParse(req.body);
    const rentAgreementKey = body.success ? body.data.rentAgreementKey : undefined;
    const workOrderKey = body.success ? body.data.workOrderKey : undefined;
    const depositPaymentMethod = body.success ? body.data.depositPaymentMethod : undefined;
    const depositUtrNumber = body.success ? body.data.depositUtrNumber?.trim() : undefined;
    const depositBankName = body.success ? body.data.depositBankName?.trim() : undefined;
    const depositPaymentDate = body.success ? body.data.depositPaymentDate : undefined;
    const depositReceiptUrl = body.success ? body.data.depositReceiptUrl : undefined;

    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        customer: {
          include: { documents: true },
        },
      },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    // Rule D Check: verify mandatory documents (GST verified, or PAN+Aadhaar verified)
    const compliance = evaluateCustomerCompliance(
      deal.customer.customerType,
      deal.customer.documents || []
    );

    if (!deal.customer.isVerified && !compliance.isComplianceComplete) {
      throw new AppError(
        `Approval BLOCKED by Rule D (Mandatory Documents Policy). Missing/unverified documents: ${compliance.missingDocs.join(', ')}`,
        400,
        { missingDocuments: compliance.missingDocs }
      );
    }

    // Deal Documents Policy:
    // If security deposit > 0 is added, Rent Agreement & Work Order are OPTIONAL.
    // If security deposit is 0 / not provided, both Rent Agreement and Work Order are COMPULSORY.
    const hasZeroDeposit = Number(deal.securityDeposit) === 0;
    const finalRentAgreement = rentAgreementKey || deal.rentAgreementKey;
    const finalWorkOrder = workOrderKey || deal.workOrderKey;

    if (hasZeroDeposit && (!finalRentAgreement || !finalWorkOrder)) {
      const missingDealDocs: string[] = [];
      if (!finalRentAgreement) missingDealDocs.push('Rent Agreement');
      if (!finalWorkOrder) missingDealDocs.push('Work Order');

      throw new AppError(
        `Confirmation BLOCKED: No security deposit is added for this deal. Both signed Rent Agreement and Work Order are compulsory when security deposit is zero. Missing: ${missingDealDocs.join(', ')}`,
        400,
        { missingDealDocs }
      );
    }

    // Security deposit condition:
    // If security deposit payment details are submitted during confirmation:
    // Validate: if depositUtrNumber is provided, screenshot is optional; otherwise screenshot is mandatory.
    let depositVerified = hasZeroDeposit;
    let depositUpdateData: any = {};

    if (!hasZeroDeposit && (depositUtrNumber || depositReceiptUrl)) {
      depositVerified = true;
      depositUpdateData = {
        depositPaymentMethod: depositPaymentMethod || 'NEFT',
        depositUtrNumber: depositUtrNumber || null,
        depositBankName: depositBankName || null,
        depositPaymentDate: depositPaymentDate ? new Date(depositPaymentDate) : new Date(),
        depositReceiptUrl: depositReceiptUrl || null,
      };
    }

    const updated = await prisma.rentalDeal.update({
      where: { id: deal.id },
      data: {
        status: DealStatus.APPROVED,
        rentAgreementKey: finalRentAgreement || null,
        workOrderKey: finalWorkOrder || null,
        isAdvanceVerified: depositVerified ? true : deal.isAdvanceVerified,
        ...depositUpdateData,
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
      reason: `Deal ${deal.dealNumber} confirmed. Security deposit: ₹${deal.securityDeposit}. Agreements attached: ${Boolean(finalRentAgreement && finalWorkOrder)}. Deposit recorded: ${depositVerified}. Forwarded to Store: ${hasZeroDeposit || depositVerified}`,
    });

    return res.json({
      success: true,
      deal: updated,
      forwardedToStore: hasZeroDeposit || depositVerified || deal.isAdvanceVerified,
      message: hasZeroDeposit
        ? 'Deal confirmed with Rent Agreement & Work Order! Forwarded directly to Store for material dispatch.'
        : depositVerified
        ? 'Deal confirmed and Security Deposit verified! Forwarded to Store for material dispatch.'
        : 'Deal confirmed! Awaiting security deposit verification by Accounts before material dispatch.',
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/deals/:id/verify-advance (SOP Step 8: Accounts confirms advance security deposit)
const verifyAdvanceSchema = z.object({
  depositPaymentMethod: z.string().default('NEFT'),
  depositUtrNumber: z.string().optional(),
  depositBankName: z.string().optional(),
  depositPaymentDate: z.string().optional(),
  depositReceiptUrl: z.string().optional(),
});

dealsRouter.post('/:id/verify-advance', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = verifyAdvanceSchema.safeParse(req.body);
    const { depositPaymentMethod, depositUtrNumber, depositBankName, depositPaymentDate, depositReceiptUrl } = body.success
      ? body.data
      : { depositPaymentMethod: 'NEFT', depositUtrNumber: undefined, depositBankName: undefined, depositPaymentDate: undefined, depositReceiptUrl: undefined };

    const deal = await prisma.rentalDeal.findFirst({
      where: { id, companyId: req.user!.companyId },
    });

    if (!deal) throw new AppError('Rental deal not found', 404);

    // If UTR is not provided, screenshot/receipt is compulsory
    const hasUtr = Boolean(depositUtrNumber && depositUtrNumber.trim().length > 0);
    const hasScreenshot = Boolean(depositReceiptUrl && depositReceiptUrl.trim().length > 0);

    if (!hasUtr && !hasScreenshot) {
      throw new AppError(
        'Validation failed: If UTR / Transaction Reference is not provided, Payment Screenshot / Receipt is mandatory.',
        400
      );
    }

    const updated = await prisma.rentalDeal.update({
      where: { id: deal.id },
      data: {
        isAdvanceVerified: true,
        advanceVerifiedByUserId: req.user!.id,
        advanceVerifiedAt: new Date(),
        depositPaymentMethod: depositPaymentMethod || 'NEFT',
        depositUtrNumber: depositUtrNumber?.trim() || null,
        depositBankName: depositBankName?.trim() || null,
        depositPaymentDate: depositPaymentDate ? new Date(depositPaymentDate) : new Date(),
        depositReceiptUrl: depositReceiptUrl?.trim() || null,
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DEAL',
      entityId: deal.id,
      action: 'VERIFY_ADVANCE',
      afterState: updated,
      reason: `Advance security deposit of ₹${deal.securityDeposit} verified for deal ${deal.dealNumber}. UTR: ${depositUtrNumber || 'None (Screenshot Attached)'}`,
    });

    return res.json({
      success: true,
      deal: updated,
      message: `Security deposit of ₹${Number(deal.securityDeposit).toLocaleString('en-IN')} confirmed and verified! Deal is ready for store dispatch.`,
    });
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
