import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, PaymentMethod, InvoiceStatus, SettlementStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export const paymentsRouter = Router();

// GET /api/v1/payments
paymentsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { customerId } = req.query;
    const where: any = { companyId: req.user!.companyId };
    if (customerId) where.customerId = String(customerId);

    const payments = await prisma.payment.findMany({
      where,
      include: {
        customer: true,
        allocations: { include: { invoice: true } },
      },
      orderBy: { paymentDate: 'desc' },
    });

    return res.json({ success: true, payments });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/payments (Record payment receipt & allocate to invoices)
const createPaymentSchema = z.object({
  customerId: z.string().uuid(),
  amount: z.number().positive(),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.NEFT),
  paymentDate: z.string().optional(),
  referenceNumber: z.string().optional(),
  bankName: z.string().optional(),
  notes: z.string().optional(),
  allocations: z.array(
    z.object({
      invoiceId: z.string().uuid(),
      amount: z.number().positive(),
    })
  ).optional(),
});

paymentsRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body);

    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, companyId: req.user!.companyId },
    });
    if (!customer) throw new AppError('Customer not found', 404);

    const count = await prisma.payment.count({ where: { companyId: req.user!.companyId } });
    const paymentNumber = `RCPT-${(count + 1).toString().padStart(4, '0')}`;

    // Enforce mathematical validation on allocations
    if (data.allocations && data.allocations.length > 0) {
      const totalAllocated = data.allocations.reduce((sum, a) => sum + a.amount, 0);
      if (totalAllocated > data.amount) {
        throw new AppError(
          `Total allocated amount (₹${totalAllocated.toLocaleString('en-IN')}) cannot exceed the total payment receipt amount (₹${data.amount.toLocaleString('en-IN')}).`,
          400
        );
      }
    }

    const payment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: {
          companyId: req.user!.companyId,
          customerId: data.customerId,
          paymentNumber,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
          referenceNumber: data.referenceNumber,
          bankName: data.bankName,
          notes: data.notes,
          receivedByUserId: req.user!.id,
        },
      });

      if (data.allocations && data.allocations.length > 0) {
        for (const alloc of data.allocations) {
          const inv = await tx.invoice.findFirst({
            where: { id: alloc.invoiceId, companyId: req.user!.companyId },
          });

          if (!inv) {
            throw new AppError(`Invoice with ID '${alloc.invoiceId}' not found.`, 404);
          }

          if (inv.customerId !== data.customerId) {
            throw new AppError(`Invoice ${inv.invoiceNumber} belongs to a different customer. Cross-customer allocation is forbidden.`, 400);
          }

          const currentOutstanding = Number(inv.outstandingAmount);
          if (alloc.amount > currentOutstanding) {
            throw new AppError(
              `Allocated amount (₹${alloc.amount.toLocaleString('en-IN')}) exceeds current outstanding balance (₹${currentOutstanding.toLocaleString('en-IN')}) for invoice ${inv.invoiceNumber}.`,
              400
            );
          }

          await tx.paymentAllocation.create({
            data: {
              paymentId: p.id,
              invoiceId: alloc.invoiceId,
              amountAllocated: alloc.amount,
            },
          });

          const newPaid = Number(inv.paidAmount) + alloc.amount;
          const newOutstanding = Math.max(0, Number(inv.totalAmount) - newPaid);
          const newStatus = newOutstanding === 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

          await tx.invoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: newPaid,
              outstandingAmount: newOutstanding,
              status: newStatus,
            },
          });
        }
      }

      return p;
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'PAYMENT',
      entityId: payment.id,
      action: 'CREATE',
      afterState: payment,
      reason: `Recorded receipt ${paymentNumber} of Rs. ${data.amount} for ${customer.legalName}`,
    });

    return res.status(201).json({ success: true, payment });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/payments/settlement/:dealId
paymentsRouter.get('/settlement/:dealId', authenticate, async (req, res, next) => {
  try {
    const dealId = String(req.params.dealId);
    const deal = await prisma.rentalDeal.findFirst({
      where: { id: dealId, companyId: req.user!.companyId },
      include: {
        customer: true,
        invoices: true,
        damageAssessments: true,
        settlement: true,
      },
    });

    if (!deal) throw new AppError('Deal not found', 404);

    const totalRentalBilled = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.subtotal), 0);
    const totalTransportBilled = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.transportCharges), 0);
    const totalDamageBilled = deal.damageAssessments
      .filter((da) => da.status === 'APPROVED' || da.status === 'BILLED')
      .reduce((sum: number, da) => sum + Number(da.totalChargeable), 0);

    const totalInvoiced = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.totalAmount), 0);
    const totalPaid = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.paidAmount), 0);
    const deposit = Number(deal.securityDeposit);

    const finalBalancePayable = Math.max(0, totalInvoiced + totalDamageBilled - totalPaid - deposit);

    return res.json({
      success: true,
      summary: {
        dealNumber: deal.dealNumber,
        customerName: deal.customer.legalName,
        totalRentalBilled,
        totalTransportBilled,
        totalDamageBilled,
        totalInvoiced,
        totalPaid,
        securityDeposit: deposit,
        finalBalancePayable,
        settlement: deal.settlement,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/payments/settlement/:dealId/confirm
paymentsRouter.post('/settlement/:dealId/confirm', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const dealId = String(req.params.dealId);
    const deal = await prisma.rentalDeal.findFirst({
      where: { id: dealId, companyId: req.user!.companyId },
      include: {
        invoices: true,
        damageAssessments: true,
      },
    });

    if (!deal) throw new AppError('Deal not found', 404);

    const totalRentalBilled = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.subtotal), 0);
    const totalTransportBilled = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.transportCharges), 0);
    const totalDamageBilled = deal.damageAssessments.reduce((sum: number, da) => sum + Number(da.totalChargeable), 0);
    const totalPaid = deal.invoices.reduce((sum: number, inv) => sum + Number(inv.paidAmount), 0);
    const deposit = Number(deal.securityDeposit);
    const finalBalance = Math.max(0, totalRentalBilled + totalTransportBilled + totalDamageBilled - totalPaid - deposit);

    const settlement = await prisma.customerSettlement.upsert({
      where: { dealId: deal.id },
      update: {
        totalRentalBilled,
        totalTransportBilled,
        totalDamageBilled,
        totalPaid,
        depositAdjusted: deposit,
        finalBalancePayable: finalBalance,
        status: SettlementStatus.CLOSED,
        approvedByUserId: req.user!.id,
      },
      create: {
        companyId: req.user!.companyId,
        dealId: deal.id,
        totalRentalBilled,
        totalTransportBilled,
        totalDamageBilled,
        totalPaid,
        depositAdjusted: deposit,
        finalBalancePayable: finalBalance,
        status: SettlementStatus.CLOSED,
        approvedByUserId: req.user!.id,
      },
    });

    await prisma.rentalDeal.update({
      where: { id: deal.id },
      data: { status: 'SETTLED' },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'SETTLEMENT',
      entityId: settlement.id,
      action: 'APPROVE',
      afterState: settlement,
      reason: `Final settlement completed for deal ${deal.dealNumber}`,
    });

    return res.json({ success: true, settlement });
  } catch (error) {
    next(error);
  }
});
