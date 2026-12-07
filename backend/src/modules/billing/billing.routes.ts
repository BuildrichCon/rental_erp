import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { publicCompanySelect, publicCustomerSelect, publicDealSelect, publicMaterialSelect } from '../../common/public-views.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, InvoiceStatus } from '@prisma/client';
import { BillingService, computeNextBillingCycle } from './billing.service.js';
import { dispatchBillingJob } from '../../common/queue.js';
import { AppError } from '../../common/errors.js';
import { getCommercialsReviewMap } from '../../common/commercials.js';

export const billingRouter = Router();

// GET /api/v1/invoices/public/:id (Unauthenticated public view for clients via WhatsApp & Email links)
billingRouter.get('/public/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    // Public share link: only the fields printed on the invoice (no customer PAN,
    // payment history or internal deal data)
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        company: { select: publicCompanySelect },
        customer: { select: publicCustomerSelect },
        deal: { select: publicDealSelect },
        items: {
          include: { material: { select: publicMaterialSelect } },
        },
      },
    });

    if (!invoice) throw new AppError('Invoice not found', 404);

    return res.json({ success: true, invoice });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/invoices
billingRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { status, customerId, dealId, hasOutstanding } = req.query;
    const where: any = { companyId: req.user!.companyId };

    if (status === 'PENDING' || hasOutstanding === 'true') {
      where.OR = [
        { status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } },
        { outstandingAmount: { gt: 0 } },
      ];
    } else if (status && status !== 'ALL') {
      where.status = status as InvoiceStatus;
    }

    if (customerId) where.customerId = String(customerId);
    if (dealId) where.dealId = String(dealId);

    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        customer: true,
        deal: true,
        items: true,
        recoveryActivities: {
          orderBy: { activityDate: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ success: true, invoices });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/billing/handover-queue
// Accounts department queue: View dispatches & deals handed over by Store department awaiting invoicing
billingRouter.get('/handover-queue', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const deals = await prisma.rentalDeal.findMany({
      where: {
        companyId: req.user!.companyId,
        OR: [
          { isSentToAccounts: true },
          { deliveryChallans: { some: { isSentToAccounts: true } } },
          { status: { in: ['ACTIVE_RENTAL', 'PARTIALLY_DISPATCHED', 'DISPATCHED'] } },
        ],
      },
      include: {
        customer: true,
        items: { include: { material: true } },
        deliveryChallans: {
          include: {
            items: { include: { material: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        invoices: {
          include: { items: true },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Single batched audit lookup instead of one query per deal
    const commercialsMap = await getCommercialsReviewMap(
      req.user!.companyId,
      deals.map((d) => d.id)
    );

    const enrichedQueue = deals.map((deal) => {
      const commercialsReviewedAt = commercialsMap.get(deal.id) || null;
      const nextCycle = computeNextBillingCycle(deal.rentalStartDate, deal.invoices || []);

      return {
        ...deal,
        isCommercialsReviewed: Boolean(commercialsReviewedAt),
        commercialsReviewedAt,
        nextCycle,
      };
    });

    return res.json({ success: true, queue: enrichedQueue });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/invoices/:id (Full invoice data matching Aaraa Infras_Rental_BS_26-27_0458.pdf layout)
billingRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const invoice = await prisma.invoice.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        company: true,
        customer: true,
        deal: {
          include: { deliveryChallans: true },
        },
        items: {
          include: { material: true },
        },
        paymentAllocations: {
          include: { payment: true },
        },
      },
    });

    if (!invoice) throw new AppError('Invoice not found', 404);

    return res.json({ success: true, invoice });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/billing/run (Trigger Monthly Draft Billing - Rule A)
const runBillingSchema = z.object({
  year: z.number().int().min(2020).max(2040).optional(),
  month: z.number().int().min(1).max(12).optional(),
  dealId: z.string().uuid().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  periodName: z.string().optional(),
  mode: z.enum(['CALENDAR_MONTH', 'PROGRESSIVE_CYCLES']).optional(),
});

billingRouter.post('/run', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const data = runBillingSchema.parse(req.body);

    const dispatch = await dispatchBillingJob({
      companyId: req.user!.companyId,
      year: data.year,
      month: data.month,
      dealId: data.dealId,
      userId: req.user!.id,
      startDate: data.startDate,
      endDate: data.endDate,
      periodName: data.periodName,
      mode: data.mode,
    });

    return res.json({
      success: true,
      mode: dispatch.mode,
      jobId: dispatch.jobId,
      result: dispatch.result || {
        periodName: data.periodName || `${data.month}/${data.year}`,
        message: 'Monthly billing job enqueued to background queue.',
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/invoices/:id/approve (Accounts Approve - Rule E)
billingRouter.post('/:id/approve', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const invoice = await BillingService.approveInvoice(id, req.user!.companyId, req.user!.id);
    return res.json({ success: true, invoice });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/invoices/:id/issue (Accounts Issue - Rule E)
billingRouter.post('/:id/issue', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const invoice = await BillingService.issueInvoice(id, req.user!.companyId, req.user!.id);
    return res.json({ success: true, invoice });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/invoices/:id/sharing (Update independent sharing status)
const updateSharingSchema = z.object({
  sharingStatus: z.enum(['NOT_SHARED', 'SENT_BY_EMAIL', 'SENT_BY_WHATSAPP']),
});

billingRouter.patch('/:id/sharing', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { sharingStatus } = updateSharingSchema.parse(req.body);

    const invoice = await prisma.invoice.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!invoice) throw new AppError('Invoice not found', 404);

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: { sharingStatus },
    });

    return res.json({ success: true, invoice: updated });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/invoices/:id/distribution
// Rental Process SOP Steps 18-23: Segregation by Hard Copy Handover, PDF Email, and Courier tracking
const updateDistributionSchema = z.object({
  distributionMode: z.enum(['PDF_EMAIL', 'HARD_COPY_HANDOVER', 'COURIER']),
  courierName: z.string().optional(),
  docketNumber: z.string().optional(),
  courierDate: z.string().optional(),
  deliveryDate: z.string().optional(),
  handoverToName: z.string().optional(),
});

billingRouter.post('/:id/distribution', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateDistributionSchema.parse(req.body);

    const invoice = await prisma.invoice.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!invoice) throw new AppError('Invoice not found', 404);

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        distributionMode: data.distributionMode,
        courierName: data.courierName || invoice.courierName,
        docketNumber: data.docketNumber || invoice.docketNumber,
        courierDate: data.courierDate ? new Date(data.courierDate) : invoice.courierDate,
        deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : invoice.deliveryDate,
        handoverToName: data.handoverToName || invoice.handoverToName,
        sharingStatus: data.distributionMode === 'PDF_EMAIL' ? 'SENT_BY_EMAIL' : 'SENT_BY_COURIER',
      },
    });

    return res.json({ success: true, invoice: updated });
  } catch (error) {
    next(error);
  }
});
