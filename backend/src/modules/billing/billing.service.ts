import { prisma } from '../../common/prisma.js';
import { calculateGst, numberToIndianWords } from '../../common/gst.js';
import { InvoiceStatus, Role, TransportBillingTreatment } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { DocumentNumbers } from '../../common/sequence.js';

export interface BillingRunOptions {
  companyId: string;
  year?: number;
  month?: number; // 1 = Jan, 10 = Oct, 12 = Dec
  dealId?: string; // Optional single deal execution
  userId?: string;
  startDate?: string | Date; // Optional custom/cycle start
  endDate?: string | Date;   // Optional custom/cycle end
  periodName?: string;
  mode?: 'CALENDAR_MONTH' | 'PROGRESSIVE_CYCLES'; // If PROGRESSIVE_CYCLES, runs dynamic progressive cycles for all active ongoing deals
}

export function computeNextBillingCycle(dealStartDate: Date | string, existingInvoices: Array<{ billingPeriodStart: Date | string; billingPeriodEnd: Date | string }> = []) {
  const sorted = [...existingInvoices].sort((a, b) => new Date(a.billingPeriodEnd).getTime() - new Date(b.billingPeriodEnd).getTime());
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const formatDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

  if (sorted.length === 0) {
    const d = new Date(dealStartDate);
    const startY = d.getUTCFullYear();
    const startM = d.getUTCMonth();
    const startD = d.getUTCDate();
    const startDate = new Date(Date.UTC(startY, startM, startD, 0, 0, 0));
    const daysInStartMonth = new Date(Date.UTC(startY, startM + 1, 0)).getUTCDate();

    // If deal starts exactly on 1st of month: 1st to last day of that month
    if (startD === 1) {
      const endDate = new Date(Date.UTC(startY, startM, daysInStartMonth, 23, 59, 59, 999));
      return {
        cycleIndex: 1,
        cycleType: 'REGULAR_CALENDAR_MONTH',
        startDate,
        endDate,
        startFormatted: formatDate(startDate),
        endFormatted: formatDate(endDate),
        daysInMonth: daysInStartMonth,
        rentalDays: daysInStartMonth,
        isFullMonthCharged: true,
        periodName: `${monthNames[startM]} ${startY}`,
        label: `Monthly Invoice: ${monthNames[startM]} ${startY} (1st to ${daysInStartMonth}th)`,
      };
    }

    // 1st invoice (e.g. 24th Dec to 23rd Jan): inclusive 1-month cycle ending the day before next month's start day (max 31 days)
    const endDate = new Date(Date.UTC(startY, startM + 1, startD - 1, 23, 59, 59, 999));
    const endDayStart = Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate());
    const startDayStart = Date.UTC(startY, startM, startD);
    const cycleDays = Math.max(1, Math.round((endDayStart - startDayStart) / (1000 * 60 * 60 * 24)) + 1);
    return {
      cycleIndex: 1,
      cycleType: 'FIRST_FULL_MONTH',
      startDate,
      endDate,
      startFormatted: formatDate(startDate),
      endFormatted: formatDate(endDate),
      daysInMonth: daysInStartMonth,
      rentalDays: cycleDays,
      isFullMonthCharged: true,
      periodName: `Initial 1-Month (${formatDate(startDate)} to ${formatDate(endDate)})`,
      label: `1st Invoice: 1 Full Month (${formatDate(startDate)} to ${formatDate(endDate)})`,
    };
  }

  const lastInv = sorted[sorted.length - 1];
  const lastEnd = new Date(lastInv.billingPeriodEnd);
  const lastEndDay = lastEnd.getUTCDate();
  const lastEndMonth = lastEnd.getUTCMonth();
  const lastEndYear = lastEnd.getUTCFullYear();
  const daysInMonth = new Date(Date.UTC(lastEndYear, lastEndMonth + 1, 0)).getUTCDate();

  // If last invoice ended before the end of that calendar month (e.g. 23rd Jan):
  if (lastEndDay < daysInMonth) {
    // 2nd invoice (first time): from next day (e.g. 24th Jan) to end of month (31st Jan) — no overlap
    const startDate = new Date(Date.UTC(lastEndYear, lastEndMonth, lastEndDay + 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(lastEndYear, lastEndMonth, daysInMonth, 23, 59, 59, 999));
    const activeDays = daysInMonth - lastEndDay;
    return {
      cycleIndex: 2,
      cycleType: 'MONTH_END_STUB',
      startDate,
      endDate,
      startFormatted: formatDate(startDate),
      endFormatted: formatDate(endDate),
      activeDays,
      daysInMonth,
      rentalDays: activeDays,
      isFullMonthCharged: false,
      periodName: `Month-End Stub (${formatDate(startDate)} to ${formatDate(endDate)})`,
      label: `2nd Invoice: Month-End Stub (${formatDate(startDate)} to ${formatDate(endDate)} - ${activeDays} days pro-rata)`,
    };
  } else {
    // 3rd invoice onwards: 1st to last day of next month (e.g. 1st Jan to 31st Jan)
    const nextMonth = lastEndMonth + 1;
    const year = nextMonth > 11 ? lastEndYear + 1 : lastEndYear;
    const actualMonth = nextMonth % 12;
    const daysInNextMonth = new Date(Date.UTC(year, actualMonth + 1, 0)).getUTCDate();
    const startDate = new Date(Date.UTC(year, actualMonth, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, actualMonth, daysInNextMonth, 23, 59, 59, 999));
    return {
      cycleIndex: sorted.length + 1,
      cycleType: 'REGULAR_CALENDAR_MONTH',
      startDate,
      endDate,
      startFormatted: formatDate(startDate),
      endFormatted: formatDate(endDate),
      daysInMonth: daysInNextMonth,
      rentalDays: daysInNextMonth,
      isFullMonthCharged: true,
      periodName: `${monthNames[actualMonth]} ${year}`,
      label: `Monthly Invoice: ${monthNames[actualMonth]} ${year} (1st to ${daysInNextMonth}th)`,
    };
  }
}

export class BillingService {
  /**
   * Generates draft invoices for eligible active rental deals for a calendar month.
   * Enforces strict database-level idempotency to prevent duplicate invoices.
   */
  static async runMonthlyBilling(options: BillingRunOptions) {
    const { companyId, year, month, dealId, userId } = options;

    const now = new Date();
    const effectiveYear = year ?? now.getFullYear();
    const effectiveMonth = month ?? now.getMonth() + 1;

    // Determine calendar month start and end dates (Asia/Kolkata timezone aligned)
    const startDate = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(effectiveYear, effectiveMonth, 0, 23, 59, 59, 999));
    const daysInMonth = new Date(effectiveYear, effectiveMonth, 0).getDate();

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const periodName = `${monthNames[effectiveMonth - 1]} ${effectiveYear}`;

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

    // Pre-fetch every existing invoice period for the eligible deals in ONE query.
    // Used both for progressive-cycle computation and the idempotency check,
    // replacing 2 queries per deal (N+1).
    const existingInvoices = eligibleDeals.length
      ? await prisma.invoice.findMany({
          where: { companyId, dealId: { in: eligibleDeals.map((d) => d.id) } },
          select: { dealId: true, invoiceNumber: true, status: true, billingPeriodStart: true, billingPeriodEnd: true },
          orderBy: { billingPeriodEnd: 'asc' },
        })
      : [];
    const invoicesByDeal = new Map<string, typeof existingInvoices>();
    for (const inv of existingInvoices) {
      const list = invoicesByDeal.get(inv.dealId) || [];
      list.push(inv);
      invoicesByDeal.set(inv.dealId, list);
    }

    for (const deal of eligibleDeals) {
      // Determine billing dates for this deal:
      // If dealId was provided with explicit dates or if this deal has specific cycle needs:
      let dealStartDate = startDate;
      let dealEndDate = endDate;
      let dealRentalDays = daysInMonth;
      let dealIsFullMonth = deal.partialMonthPolicy === 'FULL_MONTH';
      let dealPeriodName = periodName;

      // When generating invoice for a specific deal or when in PROGRESSIVE_CYCLES mode:
      // Cycle 1: 24th Dec -> 23rd Jan (Full month rental, max 31 days inclusive)
      // Cycle 2: 24th Jan -> 31st Jan (Month-end stub pro-rata, no overlap)
      // Cycle 3+: 1st Feb -> 28th Feb (Full regular calendar months)
      if (options.mode === 'PROGRESSIVE_CYCLES' || (dealId && !(options.year && options.month))) {
        if (options.startDate && options.endDate && dealId) {
          dealStartDate = new Date(options.startDate);
          dealEndDate = new Date(options.endDate);
          dealPeriodName = options.periodName || periodName;
          const diffMs = dealEndDate.getTime() - dealStartDate.getTime();
          dealRentalDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
        } else {
          // Existing invoices for this deal (pre-fetched) determine the progressive cycle
          const pastInvoices = invoicesByDeal.get(deal.id) || [];

          const cycle = computeNextBillingCycle(deal.rentalStartDate, pastInvoices);
          dealStartDate = cycle.startDate;
          dealEndDate = cycle.endDate;
          dealRentalDays = cycle.rentalDays;
          dealIsFullMonth = cycle.isFullMonthCharged;
          dealPeriodName = cycle.periodName;
        }
      }

      // Check if draft or issued invoice already exists for this deal & period (Idempotency enforcement)
      const existing = (invoicesByDeal.get(deal.id) || []).find(
        (inv) =>
          inv.billingPeriodStart.getTime() === dealStartDate.getTime() &&
          inv.billingPeriodEnd.getTime() === dealEndDate.getTime()
      );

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
        // Total dispatched quantity up to end of this billing period (sum all matching DC lines)
        const totalDispatched = deal.deliveryChallans.reduce((sum, dc) => {
          const itemSum = dc.items
            .filter((item) => item.materialId === dealItem.materialId)
            .reduce((s, item) => s + Number(item.quantity || 0), 0);
          return sum + itemSum;
        }, 0);

        if (totalDispatched === 0) continue;

        // Total returned quantity up to the END of this billing period (includes prior + in-month inward challans)
        const totalReturnedUpToEnd = deal.inwardChallans
          .filter((ic) => ic.returnDate <= dealEndDate)
          .reduce((sum, ic) => {
            const itemSum = ic.items
              .filter((i) => i.materialId === dealItem.materialId)
              .reduce((s, i) => s + Number(i.receivedQty || 0), 0);
            return sum + itemSum;
          }, 0);

        // Bill ONLY the remaining net balance on site (matches Client Stock Statement)
        const billableQty = Math.max(0, totalDispatched - totalReturnedUpToEnd);
        if (billableQty === 0) continue;

        // Calculate active days in the month for this deal
        const effectiveStart = deal.rentalStartDate > dealStartDate ? deal.rentalStartDate : dealStartDate;
        const effectiveEnd = deal.actualEndDate && deal.actualEndDate < dealEndDate ? deal.actualEndDate : dealEndDate;

        const activeDays = Math.min(
          dealRentalDays,
          Math.max(1, Math.ceil((effectiveEnd.getTime() - effectiveStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
        );

        let lineAmount = 0;
        let perUnit = 'Month';

        if (dealIsFullMonth || deal.partialMonthPolicy === 'FULL_MONTH' || activeDays >= dealRentalDays) {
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

        const periodStartStr = dealStartDate.toLocaleDateString('en-GB', { timeZone: 'UTC' });
        const periodEndStr = dealEndDate.toLocaleDateString('en-GB', { timeZone: 'UTC' });
        const tenureDescription =
          dealIsFullMonth || deal.partialMonthPolicy === 'FULL_MONTH' || activeDays >= dealRentalDays
            ? `Rental Period: ${periodStartStr} to ${periodEndStr} (Full Month Rental)`
            : `Rental Period: ${periodStartStr} to ${periodEndStr} (${activeDays} Days Pro-Rata)`;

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
      // Create Draft Invoice. The number is allocated in the same transaction, so concurrent
      // billing runs can't collide and a failed insert doesn't leave a gap in GST numbering.
      const invoice = await prisma.$transaction(async (tx) => {
        const invoiceNumber = await DocumentNumbers.invoiceNumber(companyId, company.invoicePrefix, tx);
        return tx.invoice.create({
          data: {
            companyId,
            customerId: deal.customerId,
            dealId: deal.id,
            billingPeriodId: billingPeriod.id,
            invoiceNumber,
            invoiceDate: new Date(),
            dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15-day due date
            billingPeriodStart: dealStartDate,
            billingPeriodEnd: dealEndDate,
            rentalDays: dealRentalDays,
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
            customerNotes: `Scaffolding rental charges for ${dealPeriodName} as per rental agreement ${deal.dealNumber}.${
              deal.deliveryChallans.length > 0
                ? ` Combined DCs: ${deal.deliveryChallans.map((d) => d.challanNumber).join(', ')}.`
                : ''
            }`,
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

