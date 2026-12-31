import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { publicCompanySelect, publicCustomerSelect, publicDealSelect, publicMaterialSelect } from '../../common/public-views.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { recordAuditLog } from '../../common/audit.js';
import { parsePagination, buildPaginationMeta } from '../../common/pagination.js';

const router = Router();

// ---------------------------------------------------------------------------
// GET /api/v1/quotations/public/:id - Public unauthenticated view for client
// ---------------------------------------------------------------------------
router.get('/public/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const quotation = await prisma.quotation.findUnique({
      where: { id },
      // Public share link: only the fields printed on the quotation
      include: {
        company: { select: publicCompanySelect },
        lead: { select: { id: true, customerName: true, contactPerson: true } },
        customer: { select: publicCustomerSelect },
        items: {
          include: { material: { select: publicMaterialSelect } },
        },
      },
    });

    if (!quotation) {
      res.status(404).json({ success: false, message: 'Quotation not found' });
      return;
    }

    res.json({ success: true, quotation });
  } catch (error) {
    next(error);
  }
});

router.use(authenticate);

// ---------------------------------------------------------------------------
// GET /api/v1/quotations - List quotations with filters
// ---------------------------------------------------------------------------
router.get('/', authorizeRoles('ADMIN', 'RENTAL_LEAD', 'ACCOUNTS'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, leadId, customerId } = req.query;
    const pagination = parsePagination(req.query, 20, 500);
    const where: any = {
      companyId: req.user!.companyId,
      ...(status ? { status: String(status) } : {}),
      ...(leadId ? { leadId: String(leadId) } : {}),
      ...(customerId ? { customerId: String(customerId) } : {}),
    };

    const [quotations, total] = await Promise.all([
      prisma.quotation.findMany({
        where,
        include: {
          company: true,
          lead: true,
          customer: true,
          items: {
            include: {
              material: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
      }),
      pagination.enabled ? prisma.quotation.count({ where }) : Promise.resolve(0),
    ]);

    res.json({
      success: true,
      data: quotations,
      ...(pagination.enabled ? { pagination: buildPaginationMeta(total, pagination.page, pagination.limit) } : {}),
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/quotations - Create a new quotation (Sales SOP Step 4-5)
// ---------------------------------------------------------------------------
const createQuotationSchema = z.object({
  leadId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  siteAddress: z.string().optional().nullable(),
  tenureDurationDays: z.number().int().positive().optional().nullable(),
  validUntilDays: z.number().int().default(15),
  estimatedTransport: z.number().min(0).default(0),
  advanceDepositRequired: z.number().min(0).default(0),
  notes: z.string().optional().nullable(),
  items: z.array(
    z.object({
      materialId: z.string(),
      quantity: z.number().int().positive(),
      proposedMonthlyRate: z.number().min(0),
      proposedDailyRate: z.number().min(0),
      remarks: z.string().optional().nullable(),
    })
  ).min(1, 'At least one material item is required'),
});

router.post('/', authorizeRoles('ADMIN', 'RENTAL_LEAD'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createQuotationSchema.parse(req.body);
    const companyId = req.user!.companyId;

    // Generate sequential Quotation Number: e.g. "QUO-26-27-001"
    const quotationNumber = await DocumentNumbers.quotationNumber(companyId);

    const validUntilDate = new Date();
    validUntilDate.setDate(validUntilDate.getDate() + (data.validUntilDays || 15));

    // Calculate subtotal
    let subtotal = 0;
    data.items.forEach((item) => {
      subtotal += item.quantity * item.proposedMonthlyRate;
    });

    const gstPercentage = 18;
    const taxableTotal = subtotal + data.estimatedTransport;
    const totalEstimatedAmount = taxableTotal + (taxableTotal * gstPercentage) / 100;

    const quotation = await prisma.quotation.create({
      data: {
        companyId,
        quotationNumber,
        revisionNumber: 1,
        validUntilDate,
        leadId: data.leadId && data.leadId.trim() !== '' ? data.leadId.trim() : null,
        customerId: data.customerId && data.customerId.trim() !== '' ? data.customerId.trim() : null,
        siteAddress: data.siteAddress && data.siteAddress.trim() !== '' ? data.siteAddress.trim() : null,
        tenureDurationDays: data.tenureDurationDays || 30,
        subtotal,
        estimatedTransport: data.estimatedTransport,
        advanceDepositRequired: data.advanceDepositRequired || subtotal,
        gstPercentage,
        totalEstimatedAmount,
        notes: data.notes || null,
        preparedByUserId: req.user!.id,
        items: {
          create: data.items.map((item) => ({
            materialId: item.materialId,
            quantity: item.quantity,
            proposedMonthlyRate: item.proposedMonthlyRate,
            proposedDailyRate: item.proposedDailyRate,
            remarks: item.remarks || null,
          })),
        },
      },
      include: {
        lead: true,
        customer: true,
        items: {
          include: { material: true },
        },
      },
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'QUOTATION',
      entityId: quotation.id,
      action: 'CREATE',
      afterState: quotation,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: `Quotation ${quotationNumber} generated successfully.`,
      data: quotation,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/quotations/:id/accept - Mark accepted and auto-create Rental Deal
// ---------------------------------------------------------------------------
router.post('/:id/accept', authorizeRoles('ADMIN', 'RENTAL_LEAD'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const quotation = await prisma.quotation.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        company: true,
        items: {
          include: { material: true },
        },
        lead: true,
        customer: true,
      },
    });

    if (!quotation) {
      res.status(404).json({ success: false, message: 'Quotation not found' });
      return;
    }

    // Execute acceptance and Deal creation in transaction
    const deal = await prisma.$transaction(async (tx) => {
      // 1. Resolve or auto-create Customer if quotation was created individually without customerId
      let resolvedCustomerId = quotation.customerId;
      let customer = quotation.customer;

      if (!resolvedCustomerId && quotation.lead) {
        if (quotation.lead.convertedCustomerId) {
          resolvedCustomerId = quotation.lead.convertedCustomerId;
          customer = await tx.customer.findUnique({ where: { id: resolvedCustomerId } });
        } else {
          // Auto-create/find customer from Lead
          customer = await tx.customer.findFirst({
            where: { companyId: req.user!.companyId, contactPhone: quotation.lead.contactPhone },
          });
          if (!customer) {
            const customerCode = await DocumentNumbers.customerCode(req.user!.companyId, tx);
            customer = await tx.customer.create({
              data: {
                companyId: req.user!.companyId,
                customerCode,
                customerType: 'PROPRIETORSHIP',
                legalName: quotation.lead.customerName,
                billingAddress: quotation.lead.siteAddress,
                billingCity: quotation.lead.siteCity,
                billingState: quotation.lead.siteState,
                billingStateCode: quotation.lead.siteStateCode,
                billingPincode: '411057',
                shippingAddress: quotation.lead.siteAddress,
                shippingCity: quotation.lead.siteCity,
                shippingState: quotation.lead.siteState,
                shippingStateCode: quotation.lead.siteStateCode,
                shippingPincode: '411057',
                contactPerson: quotation.lead.contactPerson,
                contactPhone: quotation.lead.contactPhone,
                contactEmail: quotation.lead.contactEmail,
              },
            });
          }
          resolvedCustomerId = customer.id;
          await tx.lead.update({
            where: { id: quotation.lead.id },
            data: { status: 'WON', convertedCustomerId: customer.id },
          });
        }
      }

      if (!resolvedCustomerId || !customer) {
        const customerCode = await DocumentNumbers.customerCode(req.user!.companyId, tx);
        customer = await tx.customer.create({
          data: {
            companyId: req.user!.companyId,
            customerCode,
            customerType: 'INDIVIDUAL',
            legalName: `Direct Client (${quotation.quotationNumber})`,
            billingAddress: quotation.siteAddress || 'Site Address',
            billingCity: 'Pune',
            billingState: 'Maharashtra',
            billingStateCode: '27',
            billingPincode: '411057',
            shippingAddress: quotation.siteAddress || 'Site Address',
            shippingCity: 'Pune',
            shippingState: 'Maharashtra',
            shippingStateCode: '27',
            shippingPincode: '411057',
            contactPerson: 'Client',
            contactPhone: '0000000000',
          },
        });
        resolvedCustomerId = customer.id;
      }

      // 2. Mark Quotation as ACCEPTED and link customerId
      await tx.quotation.update({
        where: { id: quotation.id },
        data: { status: 'ACCEPTED', customerId: resolvedCustomerId },
      });

      // 3. Generate unique Deal Number (e.g., DEAL/003/26-27)
      const dealNumber = await DocumentNumbers.dealNumber(
        req.user!.companyId,
        (n) => `DEAL/${String(n).padStart(3, '0')}/26-27`,
        tx
      );

      const siteAddress = quotation.siteAddress || customer.shippingAddress || customer.billingAddress || 'Site Address';
      const siteCity = customer.shippingCity || customer.billingCity || 'Pune';
      const siteState = customer.shippingState || customer.billingState || 'Maharashtra';
      const siteStateCode = customer.shippingStateCode || customer.billingStateCode || '27';

      // 4. Create Rental Deal
      const newDeal = await tx.rentalDeal.create({
        data: {
          companyId: req.user!.companyId,
          customerId: resolvedCustomerId,
          dealNumber,
          status: 'DRAFT',
          siteAddress,
          siteCity,
          siteState,
          siteStateCode,
          rentalStartDate: new Date(),
          securityDeposit: quotation.advanceDepositRequired || quotation.subtotal,
          transportResponsibility: 'CUSTOMER_ARRANGED',
          agreedTransportCharge: quotation.estimatedTransport,
          paymentTerms: quotation.notes || '1-Month Advance Deposit required prior to dispatch',
          items: {
            create: quotation.items.map((item) => ({
              materialId: item.materialId,
              requestedQty: item.quantity,
              approvedQty: item.quantity,
              agreedMonthlyRate: item.proposedMonthlyRate,
              agreedDailyRate: item.proposedDailyRate || Number(item.proposedMonthlyRate) / 30,
              hsnCode: item.material?.hsnCode || '995457',
            })),
          },
        },
      });

      // Link deal to quotation
      await tx.quotation.update({
        where: { id: quotation.id },
        data: { dealId: newDeal.id },
      });

      // If originated from a Lead, mark lead as WON
      if (quotation.leadId) {
        await tx.lead.update({
          where: { id: quotation.leadId },
          data: { status: 'WON' },
        });
      }

      return newDeal;
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'QUOTATION',
      entityId: quotation.id,
      action: 'ACCEPT',
      afterState: { quotationId: quotation.id, dealId: deal.id, dealNumber: deal.dealNumber },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Quotation ${quotation.quotationNumber} accepted and converted to Rental Deal ${deal.dealNumber}!`,
      deal,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/v1/quotations/:id/security-deposit - Update Security Deposit Amount
// ---------------------------------------------------------------------------
router.patch('/:id/security-deposit', authorizeRoles('ADMIN', 'RENTAL_LEAD'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const rawAmount = Number(req.body?.advanceDepositRequired);
    if (!Number.isFinite(rawAmount) || rawAmount < 0) {
      res.status(400).json({ success: false, message: 'Please enter a valid security deposit amount (>= 0).' });
      return;
    }

    const existing = await prisma.quotation.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Quotation not found' });
      return;
    }

    const updated = await prisma.quotation.update({
      where: { id: existing.id },
      data: { advanceDepositRequired: rawAmount },
      include: {
        company: true,
        lead: true,
        customer: true,
        items: { include: { material: true } },
      },
    });

    if (existing.dealId) {
      await prisma.rentalDeal.update({
        where: { id: existing.dealId },
        data: { securityDeposit: rawAmount },
      });
    }

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'QUOTATION',
      entityId: existing.id,
      action: 'UPDATE',
      afterState: { advanceDepositRequired: rawAmount },
      reason: `Security deposit amount updated to ₹${rawAmount} on ${existing.quotationNumber}`,
    });

    res.json({ success: true, quotation: updated });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/v1/quotations/:id/status - Update quotation status (e.g. SHARED, REJECTED)
// ---------------------------------------------------------------------------
router.patch('/:id/status', authorizeRoles('ADMIN', 'RENTAL_LEAD'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { status } = req.body;

    if (!['DRAFT', 'SHARED', 'ACCEPTED', 'REJECTED', 'EXPIRED'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid status' });
      return;
    }

    const quotation = await prisma.quotation.update({
      where: { id, companyId: req.user!.companyId },
      data: { status },
      include: { customer: true, lead: true, items: { include: { material: true } } },
    });

    res.json({
      success: true,
      message: `Quotation ${quotation.quotationNumber} status updated to ${status}.`,
      data: quotation,
    });
  } catch (error) {
    next(error);
  }
});

export { router as quotationsRouter };
