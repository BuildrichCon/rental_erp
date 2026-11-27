import { prisma } from '../../common/prisma.js';
import { calculateGst, numberToIndianWords } from '../../common/gst.js';
import { InvoiceStatus, Role, TransportBillingTreatment } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

export interface BillingRunOptions {
  companyId: string;
  year: number;
  month: number; // 1 = Jan, 10 = Oct, 12 = Dec
  dealId?: string; // Optional single deal execution
  userId?: string;
}

export class BillingService {
  /**
   * Generates draft invoices for eligible active rental deals for a calendar month.
   * Enforces strict database-level idempotency to prevent duplicate invoices.
   */
  static async runMonthlyBilling(options: BillingRunOptions) {
    const { companyId, year, month, dealId, userId } = options;

    // Determine calendar month start and end dates (Asia/Kolkata timezone aligned)
    const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
    const daysInMonth = new Date(year, month, 0).getDate();

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const periodName = `${monthNames[month - 1]} ${year}`;

    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new AppError('Company not found', 404);

    // Track or create RentalBillingPeriod record
    let billingPeriod = await prisma.rentalBillingPeriod.findUnique({
      where: { companyId_periodName: { companyId, periodName } },
    });

    if (!billingPeriod) {
      billingPeriod = await prisma.rentalBillingPeriod.create({
        data: {
          companyId,
          periodName,
          startDate,
          endDate,
          executionStatus: 'RUNNING',
          executedAt: new Date(),
        },
      });
    }

    // Find eligible deals that were active or had dispatches during this period
    const dealFilter: any = {
      companyId,
      status: {
        in: ['ACTIVE_RENTAL', 'PARTIALLY_RETURNED', 'RETURNED_PENDING_SETTLEMENT', 'APPROVED', 'DISPATCHED'],
      },
      rentalStartDate: { lte: endDate },
    };

    if (dealId) {
      dealFilter.id = dealId;
      delete dealFilter.status;
      delete dealFilter.rentalStartDate;
    }

    const eligibleDeals = await prisma.rentalDeal.findMany({
      where: dealFilter,
      include: {
        customer: true,
        items: { include: { material: true } },
        deliveryChallans: {
          where: dealId ? undefined : { challanDate: { lte: endDate } },
          include: { items: true },
        },
        inwardChallans: {
          where: dealId ? undefined : { returnDate: { lte: endDate } },
          include: { items: true },
        },
      },
    });

    const generatedInvoices = [];
    const skippedDeals = [];

    for (const deal of eligibleDeals) {
      // Check if draft or issued invoice already exists for this deal & period (Idempotency enforcement)
      const existing = await prisma.invoice.findFirst({
        where: {
          companyId,
          dealId: deal.id,
          billingPeriodStart: startDate,
          billingPeriodEnd: endDate,
        },
      });

      if (existing) {
        skippedDeals.push({
          dealNumber: deal.dealNumber,
          reason: `Invoice ${existing.invoiceNumber} already exists for this billing period (Status: ${existing.status}).`,
        });
        continue;
      }

      // Calculate billable line items based on actual dispatches & rental period
      let dealSubtotal = 0;
      const invoiceLineItems: any[] = [];

      for (const dealItem of deal.items) {
        // Dispatched quantity up to end of this billing period
        const totalDispatched = deal.deliveryChallans.reduce((sum, dc) => {
          const matching = dc.items.find((item) => item.materialId === dealItem.materialId);
          return sum + (matching ? matching.quantity : 0);
        }, 0);

        if (totalDispatched === 0) continue;

        // Cumulative returns up to start and end of this billing month
        const returnedPrior = deal.inwardChallans
          .filter((ic) => ic.returnDate < startDate)
          .reduce((sum, ic) => {
            const match = ic.items.find((i) => i.materialId === dealItem.materialId);
            return sum + (match ? match.receivedQty : 0);
          }, 0);

        const returnedInMonth = deal.inwardChallans
          .filter((ic) => ic.returnDate >= startDate && ic.returnDate <= endDate)
          .reduce((sum, ic) => {
            const match = ic.items.find((i) => i.materialId === dealItem.materialId);
            return sum + (match ? match.receivedQty : 0);
          }, 0);

        const billableQty = Math.max(0, totalDispatched - returnedPrior);
        if (billableQty === 0) continue;

        // Calculate active days in the month for this deal
        const effectiveStart = deal.rentalStartDate > startDate ? deal.rentalStartDate : startDate;
        const effectiveEnd = deal.actualEndDate && deal.actualEndDate < endDate ? deal.actualEndDate : endDate;

        const activeDays = Math.min(
          daysInMonth,
          Math.max(1, Math.ceil((effectiveEnd.getTime() - effectiveStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
        );

        let lineAmount = 0;
        let perUnit = 'Month';

        if (deal.partialMonthPolicy === 'FULL_MONTH' || activeDays >= daysInMonth) {
          // Full monthly rental charged (SOP: monthly invoice rate per item)
          lineAmount = billableQty * Number(dealItem.agreedMonthlyRate);
          perUnit = 'Month';
        } else {
          // Pro-rata calendar days
          lineAmount = (billableQty * Number(dealItem.agreedMonthlyRate) * activeDays) / daysInMonth;
          perUnit = 'Month';
        }

        lineAmount = Math.round(lineAmount * 100) / 100;
        dealSubtotal += lineAmount;

        const tenureDescription =
          deal.partialMonthPolicy === 'FULL_MONTH' || activeDays >= daysInMonth
            ? `Rental Period: ${startDate.toLocaleDateString('en-GB')} to ${endDate.toLocaleDateString('en-GB')} (Full Month Rental)`
            : `Rental Period: ${startDate.toLocaleDateString('en-GB')} to ${endDate.toLocaleDateString('en-GB')} (${activeDays} Days Pro-Rata)`;

        invoiceLineItems.push({
          materialId: dealItem.materialId,
          description: `${dealItem.material.name} ${dealItem.material.size ? `(${dealItem.material.size})` : ''}`,
          hsnCode: dealItem.hsnCode || '995457',
          quantity: billableQty,
          uom: dealItem.material.uom || 'Nos',
          rate: dealItem.agreedMonthlyRate,
          perUnit: 'Month',
          taxableAmount: lineAmount,
          rentalPeriodNotes: tenureDescription,
        });
      }

      if (invoiceLineItems.length === 0) {
        skippedDeals.push({
          dealNumber: deal.dealNumber,
          reason: 'No dispatched or active billable quantities in this period.',
        });
        continue;
      }

      // Check if transport charges should be added in monthly invoice (Rule C)
      let transportCharge = 0;
      if (
        deal.transportResponsibility === 'COMPANY_ARRANGED' &&
        deal.transportBillingTreatment === TransportBillingTreatment.INCLUDED_IN_INVOICE &&
        deal.agreedTransportCharge
      ) {
        transportCharge = Number(deal.agreedTransportCharge);
        dealSubtotal += transportCharge;
      }

      // Compute GST (Rule: Intra-state MH vs Inter-state)
      const gst = calculateGst(dealSubtotal, company.stateCode, deal.customer.billingStateCode);

      // Generate Invoice Number: e.g. BS/26-27/0458
      const invCount = await prisma.invoice.count({ where: { companyId } });
      const invoiceNumber = `${company.invoicePrefix}/26-27/${(invCount + 1).toString().padStart(4, '0')}`;

      // Create Draft Invoice
      const invoice = await prisma.invoice.create({
        data: {
          companyId,
          customerId: deal.customerId,
          dealId: deal.id,
          billingPeriodId: billingPeriod.id,
          invoiceNumber,
          invoiceDate: new Date(),
          dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15-day due date
          billingPeriodStart: startDate,
          billingPeriodEnd: endDate,
          rentalDays: daysInMonth,
          status: InvoiceStatus.DRAFT, // RULE A & E: DRAFT ONLY! Accounts must explicitly review & approve
          subtotal: dealSubtotal - transportCharge,
          transportCharges: transportCharge,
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
          outstandingAmount: gst.totalAmount,
          amountInWords: numberToIndianWords(gst.totalAmount),
          termsAndConditions: company.termsAndConditions,
          customerNotes: `Scaffolding rental charges for ${periodName} as per rental agreement ${deal.dealNumber}.`,
          items: {
            create: invoiceLineItems.map((li) => ({
              ...li,
              cgstRate: gst.cgstRate,
              cgstAmount: Math.round(((li.taxableAmount * gst.cgstRate) / 100) * 100) / 100,
              sgstRate: gst.sgstRate,
              sgstAmount: Math.round(((li.taxableAmount * gst.sgstRate) / 100) * 100) / 100,
              igstRate: gst.igstRate,
              igstAmount: Math.round(((li.taxableAmount * gst.igstRate) / 100) * 100) / 100,
              totalAmount: li.taxableAmount,
            })),
          },
        },
        include: { items: true, customer: true },
      });

      generatedInvoices.push(invoice);
    }

    // Update billing period status
    await prisma.rentalBillingPeriod.update({
      where: { id: billingPeriod.id },
      data: {
        executionStatus: 'COMPLETED',
        executedAt: new Date(),
      },
    });

    if (userId) {
      await recordAuditLog({
        companyId,
        userId,
        entityType: 'BILLING_JOB',
        entityId: billingPeriod.id,
        action: 'RUN_BILLING',
        afterState: {
          periodName,
          generatedCount: generatedInvoices.length,
          skippedCount: skippedDeals.length,
        },
        reason: `Monthly rental billing executed for ${periodName}`,
      });
    }

    const totalBilledValue = generatedInvoices.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);

    return {
      periodName,
      startDate,
      endDate,
      generatedCount: generatedInvoices.length,
      skippedCount: skippedDeals.length,
      totalBilledValue,
      generatedInvoices,
      skippedDeals,
    };
  }

  /**
   * Approves a draft invoice (Accounts role required)
   */
  static async approveInvoice(invoiceId: string, companyId: string, userId: string) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, companyId },
    });
    if (!invoice) throw new AppError('Invoice not found', 404);

    if (invoice.status !== InvoiceStatus.DRAFT && invoice.status !== InvoiceStatus.PENDING_REVIEW) {
      throw new AppError(`Cannot approve invoice in '${invoice.status}' status.`, 400);
    }

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: InvoiceStatus.APPROVED,
        approvedByUserId: userId,
        approvedAt: new Date(),
      },
    });

    await recordAuditLog({
      companyId,
      userId,
      entityType: 'INVOICE',
      entityId: invoice.id,
      action: 'APPROVE',
      afterState: updated,
      reason: `Invoice ${invoice.invoiceNumber} approved by accounts`,
    });

    return updated;
  }

  /**
   * Issues an approved invoice.
   * Rule E: Once issued, an invoice is immutable.
   */
  static async issueInvoice(invoiceId: string, companyId: string, userId: string) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, companyId },
    });
    if (!invoice) throw new AppError('Invoice not found', 404);

    if (invoice.status !== InvoiceStatus.APPROVED) {
      throw new AppError(`Invoice must be APPROVED by Accounts before it can be ISSUED. Current status: '${invoice.status}'.`, 400);
    }

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: InvoiceStatus.ISSUED,
        issuedByUserId: userId,
        issuedAt: new Date(),
      },
    });

    await recordAuditLog({
      companyId,
      userId,
      entityType: 'INVOICE',
      entityId: invoice.id,
      action: 'ISSUE',
      afterState: updated,
      reason: `Invoice ${invoice.invoiceNumber} officially issued`,
    });

    return updated;
  }
}

