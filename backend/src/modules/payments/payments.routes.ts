import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, PaymentMethod, InvoiceStatus, SettlementStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { parsePagination, buildPaginationMeta } from '../../common/pagination.js';
import { saveUploadIfDataUrl, deleteLocalUploadIfExists } from '../../common/upload-storage.js';

export const paymentsRouter = Router();

// GET /api/v1/payments
paymentsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { customerId } = req.query;
    const pagination = parsePagination(req.query, 20, 500);
    const where: any = { companyId: req.user!.companyId };
    if (customerId) where.customerId = String(customerId);

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          customer: true,
          allocations: { include: { invoice: true } },
        },
        orderBy: [
          { paymentDate: 'desc' },
          { createdAt: 'desc' },
        ],
        ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
      }),
      pagination.enabled ? prisma.payment.count({ where }) : Promise.resolve(0),
    ]);

    return res.json({
      success: true,
      payments,
      ...(pagination.enabled ? { pagination: buildPaginationMeta(total, pagination.page, pagination.limit) } : {}),
    });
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
  proofUrl: z.string().optional().nullable(),
  proofFileName: z.string().optional().nullable(),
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

    // Receipt number is allocated inside the transaction below (race-free, no gaps on rollback)
    let paymentNumber = '';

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

    const savedProofUrl = data.proofUrl
      ? saveUploadIfDataUrl(data.proofUrl, 'payments', data.proofFileName || 'payment-proof') || null
      : null;

    const payment = await prisma.$transaction(async (tx) => {
      paymentNumber = await DocumentNumbers.paymentNumber(req.user!.companyId, tx);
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
          proofUrl: savedProofUrl,
          proofFileName: data.proofFileName?.trim() || null,
          verificationStatus: 'PENDING',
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

          // If invoice is fully cleared or partially paid, update recovery commitment tracking
          if (newStatus === InvoiceStatus.PAID) {
            await tx.recoveryActivity.updateMany({
              where: {
                companyId: req.user!.companyId,
                invoiceId: inv.id,
                isCommitmentMet: false,
              },
              data: {
                isCommitmentMet: true,
              },
            });
          }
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

// PATCH /api/v1/payments/:id/proof (Upload or replace payment proof PDF/image)
const uploadProofSchema = z.object({
  proofUrl: z.string().min(1, 'Payment proof file is required'),
  proofFileName: z.string().optional().nullable(),
});

paymentsRouter.patch('/:id/proof', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = uploadProofSchema.parse(req.body);

    const existing = await prisma.payment.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!existing) throw new AppError('Payment receipt not found', 404);

    const savedUrl = saveUploadIfDataUrl(data.proofUrl, 'payments', data.proofFileName || 'payment-proof') || data.proofUrl;
    if (existing.proofUrl && existing.proofUrl !== savedUrl) {
      deleteLocalUploadIfExists(existing.proofUrl);
    }

    const updated = await prisma.payment.update({
      where: { id: existing.id },
      data: {
        proofUrl: savedUrl,
        proofFileName: data.proofFileName?.trim() || existing.proofFileName,
        verificationStatus: 'PENDING',
        verifiedByUserId: null,
        verifiedAt: null,
      },
      include: {
        customer: true,
        allocations: { include: { invoice: true } },
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'PAYMENT',
      entityId: updated.id,
      action: 'UPDATE',
      afterState: { proofUrl: updated.proofUrl, proofFileName: updated.proofFileName },
      reason: `Uploaded payment proof for receipt ${updated.paymentNumber}`,
    });

    return res.json({ success: true, payment: updated });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/payments/:id/verify (Verify or reject payment proof)
const verifyPaymentSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED', 'PENDING']),
  notes: z.string().optional().nullable(),
});

paymentsRouter.patch('/:id/verify', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = verifyPaymentSchema.parse(req.body);

    const existing = await prisma.payment.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!existing) throw new AppError('Payment receipt not found', 404);

    const updated = await prisma.payment.update({
      where: { id: existing.id },
      data: {
        verificationStatus: data.status,
        verifiedByUserId: data.status === 'PENDING' ? null : req.user!.id,
        verifiedAt: data.status === 'PENDING' ? null : new Date(),
        verificationNotes: data.notes?.trim() || null,
      },
      include: {
        customer: true,
        allocations: { include: { invoice: true } },
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'PAYMENT',
      entityId: updated.id,
      action: data.status === 'VERIFIED' ? 'APPROVE' : data.status === 'REJECTED' ? 'REJECT' : 'UPDATE',
      afterState: { verificationStatus: updated.verificationStatus, verificationNotes: updated.verificationNotes },
      reason: `Payment ${updated.paymentNumber} marked ${data.status}${data.notes ? `: ${data.notes}` : ''}`,
    });

    return res.json({ success: true, payment: updated });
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

// GET /api/v1/payments/ca-ledger
// General Ledger & Client Statement of Accounts for Chartered Accountants (CA Audit & Tax Filings)
paymentsRouter.get('/ca-ledger', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const { customerId, startDate, endDate } = req.query;
    const companyId = req.user!.companyId;

    const whereInvoice: any = { companyId };
    const wherePayment: any = { companyId };

    if (customerId && customerId !== 'ALL') {
      whereInvoice.customerId = String(customerId);
      wherePayment.customerId = String(customerId);
    }

    if (startDate) {
      whereInvoice.invoiceDate = { ...whereInvoice.invoiceDate, gte: new Date(String(startDate)) };
      wherePayment.paymentDate = { ...wherePayment.paymentDate, gte: new Date(String(startDate)) };
    }
    if (endDate) {
      const eDate = new Date(String(endDate));
      eDate.setHours(23, 59, 59, 999);
      whereInvoice.invoiceDate = { ...whereInvoice.invoiceDate, lte: eDate };
      wherePayment.paymentDate = { ...wherePayment.paymentDate, lte: eDate };
    }

    const customerRef = { select: { legalName: true, gstin: true } } as const;

    // Company, invoices (debits) and payments (credits) fetched in parallel,
    // selecting only the fields the ledger uses (allocations were loaded but unused).
    const [company, invoices, payments] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId } }),
      prisma.invoice.findMany({
        where: whereInvoice,
        select: {
          id: true,
          invoiceDate: true,
          customerId: true,
          invoiceNumber: true,
          rentalDays: true,
          totalAmount: true,
          taxableAmount: true,
          totalTaxAmount: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          customer: customerRef,
        },
        orderBy: { invoiceDate: 'asc' },
      }),
      prisma.payment.findMany({
        where: wherePayment,
        select: {
          id: true,
          paymentDate: true,
          customerId: true,
          paymentNumber: true,
          paymentMethod: true,
          referenceNumber: true,
          bankName: true,
          amount: true,
          customer: customerRef,
        },
        orderBy: { paymentDate: 'asc' },
      }),
    ]);

    // 3. Compile Ledger Entries in standard accounting format
    interface LedgerEntry {
      id: string;
      date: string;
      customerId: string;
      customerName: string;
      customerGstin?: string | null;
      type: 'INVOICE' | 'PAYMENT';
      voucherNo: string;
      particulars: string;
      refNo?: string | null;
      paymentMode?: string | null;
      debit: number;   // Invoiced to Client (Receivable Increase)
      credit: number;  // Paid by Client (Receivable Decrease)
      taxableAmount?: number;
      gstAmount?: number;
      cgst?: number;
      sgst?: number;
      igst?: number;
    }

    const entries: LedgerEntry[] = [];

    // Map Invoices as Debits
    for (const inv of invoices) {
      entries.push({
        id: inv.id,
        date: inv.invoiceDate.toISOString(),
        customerId: inv.customerId,
        customerName: inv.customer?.legalName || 'Customer',
        customerGstin: inv.customer?.gstin,
        type: 'INVOICE',
        voucherNo: inv.invoiceNumber,
        particulars: `Rental Scaffolding Billing (${inv.rentalDays} days rental period)`,
        debit: Number(inv.totalAmount),
        credit: 0,
        taxableAmount: Number(inv.taxableAmount),
        gstAmount: Number(inv.totalTaxAmount),
        cgst: Number(inv.cgstAmount),
        sgst: Number(inv.sgstAmount),
        igst: Number(inv.igstAmount),
      });
    }

    // Map Payments as Credits
    for (const p of payments) {
      const mode = p.paymentMethod || 'BANK_TRANSFER';
      const ref = p.referenceNumber ? `Ref/UTR: ${p.referenceNumber}` : '';
      const bank = p.bankName ? `(${p.bankName})` : '';
      entries.push({
        id: p.id,
        date: p.paymentDate.toISOString(),
        customerId: p.customerId,
        customerName: p.customer?.legalName || 'Customer',
        customerGstin: p.customer?.gstin,
        type: 'PAYMENT',
        voucherNo: p.paymentNumber,
        particulars: `Bank/Cash Receipt ${ref} ${bank}`.trim(),
        refNo: p.referenceNumber,
        paymentMode: mode,
        debit: 0,
        credit: Number(p.amount),
      });
    }

    // Sort chronologically by date
    entries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Calculate running balance: (Running Balance = Previous Balance + Debit - Credit)
    let runningBalance = 0;
    let totalDebit = 0;
    let totalCredit = 0;
    let totalTaxable = 0;
    let totalGst = 0;

    const ledgerWithBalance = entries.map((entry) => {
      totalDebit += entry.debit;
      totalCredit += entry.credit;
      if (entry.taxableAmount) totalTaxable += entry.taxableAmount;
      if (entry.gstAmount) totalGst += entry.gstAmount;

      runningBalance = runningBalance + entry.debit - entry.credit;
      return {
        ...entry,
        runningBalance,
        balanceType: runningBalance >= 0 ? 'Dr' : 'Cr',
      };
    });

    return res.json({
      success: true,
      company: {
        legalName: company?.legalName,
        tradeName: company?.tradeName,
        gstin: company?.gstin,
        address: [company?.addressLine1, company?.addressLine2, company?.city, company?.state, company?.pincode].filter(Boolean).join(', '),
        city: company?.city,
        state: company?.state,
        email: company?.email,
        phone: company?.phone,
        bankName: company?.bankName,
        bankAccountNumber: company?.bankAccountNumber,
        bankIfscCode: company?.bankIfscCode,
        bankBranch: company?.bankBranch,
      },
      summary: {
        totalDebits: totalDebit,       // Total Invoiced Value
        totalCredits: totalCredit,     // Total Collections
        closingBalance: runningBalance,
        closingType: runningBalance >= 0 ? 'Dr' : 'Cr',
        totalTaxableValue: totalTaxable,
        totalGstCollected: totalGst,
        totalVouchers: entries.length,
      },
      ledger: ledgerWithBalance,
    });
  } catch (error) {
    next(error);
  }
});
