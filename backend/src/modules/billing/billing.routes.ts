import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { publicCompanySelect, publicCustomerSelect, publicDealSelect, publicMaterialSelect } from '../../common/public-views.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, InvoiceStatus, DealStatus, MovementType, InventoryStatus, MaterialOwnership, CustomerType } from '@prisma/client';
import { BillingService, computeNextBillingCycle } from './billing.service.js';
import { dispatchBillingJob } from '../../common/queue.js';
import { AppError } from '../../common/errors.js';
import { getCommercialsReviewMap } from '../../common/commercials.js';
import { calculateGst, numberToIndianWords } from '../../common/gst.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { parsePagination, buildPaginationMeta } from '../../common/pagination.js';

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

    // Fallback to linked Lead's PO number if Deal.poNumber is blank
    let resolvedPoNumber = invoice.deal?.poNumber || null;
    if (!resolvedPoNumber && invoice.dealId) {
      const linkedLead = await prisma.lead.findFirst({
        where: { companyId: invoice.companyId, convertedDealId: invoice.dealId },
        select: { poNumber: true },
      });
      resolvedPoNumber = linkedLead?.poNumber || null;
    }

    const enrichedInvoice = {
      ...invoice,
      poNumber: resolvedPoNumber,
      deal: invoice.deal ? { ...invoice.deal, poNumber: resolvedPoNumber } : invoice.deal,
    };

    return res.json({ success: true, invoice: enrichedInvoice });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/invoices
billingRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { status, customerId, dealId, hasOutstanding, search } = req.query;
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
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { invoiceNumber: { contains: q, mode: 'insensitive' } },
            { customer: { legalName: { contains: q, mode: 'insensitive' } } },
            { customer: { gstin: { contains: q, mode: 'insensitive' } } },
          ],
        },
      ];
    }

    const pg = parsePagination(req.query, 25);
    const [total, invoices] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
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
        ...(pg.enabled ? { skip: pg.skip, take: pg.take } : {}),
      }),
    ]);

    return res.json({
      success: true,
      invoices,
      pagination: buildPaginationMeta(total, pg.page, pg.enabled ? pg.limit : Math.max(1, total)),
    });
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

// GET /api/v1/billing/shortfalls
// Centralized Shortfall & Balance Stock view across all company accounts and deals
billingRouter.get(
  '/shortfalls',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.ACCOUNTS, Role.STORE, Role.RENTAL_LEAD),
  async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;

      const [deals, leads] = await Promise.all([
        prisma.rentalDeal.findMany({
          where: { companyId },
          include: {
            customer: {
              select: {
                id: true,
                customerCode: true,
                legalName: true,
                gstin: true,
                contactPerson: true,
                contactPhone: true,
                contactEmail: true,
                billingAddress: true,
                billingStateCode: true,
              },
            },
            items: { include: { material: true } },
            deliveryChallans: {
              select: { id: true, challanNumber: true, challanDate: true, siteAddress: true },
              orderBy: { challanDate: 'asc' },
            },
            inwardChallans: {
              include: { items: true },
              orderBy: { returnDate: 'asc' },
            },
            invoices: {
              include: { items: true },
              orderBy: { createdAt: 'desc' },
            },
          },
          orderBy: { updatedAt: 'desc' },
        }),
        prisma.lead.findMany({
          where: { companyId, convertedDealId: { not: null } },
          select: { convertedDealId: true, leadNumber: true },
        }),
      ]);

      const leadsByDealId = new Map<string, string[]>();
      for (const l of leads) {
        if (!l.convertedDealId) continue;
        const arr = leadsByDealId.get(l.convertedDealId) || [];
        arr.push(l.leadNumber);
        leadsByDealId.set(l.convertedDealId, arr);
      }

      const shortfalls: any[] = [];
      let totalBalanceUnits = 0;
      let pendingCount = 0;
      let proformaCount = 0;
      let finalizedCount = 0;
      let totalEstimatedValue = 0;
      let totalUnbilledValue = 0;
      let totalProformaValue = 0;
      let totalBilledValue = 0;
      let totalPaidValue = 0;
      let totalOutstandingValue = 0;

      for (const d of deals) {
        const dcs = d.deliveryChallans || [];
        const ics = d.inwardChallans || [];
        const dealInvoices = d.invoices || [];
        const dcRef = dcs.map((dc) => dc.challanNumber).join(', ') || '—';
        const leadRef = (leadsByDealId.get(d.id) || []).join(', ') || '—';
        const rentalInvRef =
          dealInvoices
            .filter((inv) => !(inv.customerNotes || '').includes('[SHORTFALL_'))
            .map((inv) => inv.invoiceNumber)
            .join(', ') || '—';

        const existingProforma = dealInvoices.find(
          (inv) => inv.status === InvoiceStatus.DRAFT && (inv.customerNotes || '').includes('[SHORTFALL_PROFORMA]')
        );
        const existingFinal = dealInvoices.find((inv) =>
          (inv.customerNotes || '').includes('[SHORTFALL_FINAL]')
        );

        const hasInwardChallan = ics.length > 0;

        // Only include shortfall when an Inward Challan has been created for the DC (active rentals excluded),
        // or when a shortfall proforma/final invoice already exists (e.g. from bulk import).
        if (!hasInwardChallan && !existingProforma && !existingFinal) {
          continue;
        }

        const inwardBalanceByMat = new Map<string, number>();
        for (const ic of ics) {
          for (const it of ic.items || []) {
            const bal = Number(it.missingQty || 0);
            if (bal > 0) {
              inwardBalanceByMat.set(it.materialId, (inwardBalanceByMat.get(it.materialId) || 0) + bal);
            }
          }
        }

        // Strictly include shortfall items ONLY where an Inward Challan recorded balance (missingQty > 0).
        // Stock not yet inwarded (active rentals or partial returns still on site) never appears in shortfall.
        const items: any[] = [];
        if (hasInwardChallan) {
          for (const di of d.items || []) {
            const inBal = inwardBalanceByMat.get(di.materialId) || 0;
            if (inBal <= 0) continue;
            const onSiteRem = Math.max(0, Number(di.dispatchedQty || 0) - Number(di.returnedQty || 0));
            items.push({
              materialId: di.materialId,
              materialCode: di.material?.code || '',
              materialName: di.material?.name || 'Material',
              uom: di.material?.uom || 'Nos',
              balanceQty: inBal,
              inwardBalanceQty: inBal,
              onSiteRemainingQty: onSiteRem,
              replacementRate: Number(di.material?.replacementCost || di.agreedMonthlyRate || 0),
              rentalPeriodNotes: `Deal: ${d.dealNumber} | DC: ${dcRef} | Lead: ${leadRef} | Inv: ${rentalInvRef}`,
            });
          }
        }

        if (items.length === 0 && !existingProforma && !existingFinal) continue;

        const allDcsInwarded = dcs.length > 0 && ics.length > 0;
        const balanceUnits = existingFinal
          ? (existingFinal.items || []).reduce((s, li) => s + Number(li.quantity || 0), 0)
          : existingProforma
          ? (existingProforma.items || []).reduce((s, li) => s + Number(li.quantity || 0), 0)
          : items.reduce((s, it) => s + Number(it.balanceQty || 0), 0);

        const estimatedValue = existingFinal
          ? Number(existingFinal.totalAmount || 0)
          : existingProforma
          ? Number(existingProforma.totalAmount || 0)
          : items.reduce((s, it) => s + Number(it.balanceQty || 0) * Number(it.replacementRate || 0), 0);

        const status: 'FINALIZED' | 'PROFORMA' | 'PENDING_BALANCE' = existingFinal
          ? 'FINALIZED'
          : existingProforma
          ? 'PROFORMA'
          : 'PENDING_BALANCE';

        if (status === 'FINALIZED') finalizedCount++;
        else if (status === 'PROFORMA') proformaCount++;
        else pendingCount++;

        const billedAmount = existingFinal ? Number(existingFinal.totalAmount || 0) : 0;
        const proformaAmount = existingProforma ? Number(existingProforma.totalAmount || 0) : 0;
        const outstandingAmount = existingFinal ? Number(existingFinal.outstandingAmount || 0) : 0;
        const paidAmount = existingFinal ? Math.max(0, Math.round((billedAmount - outstandingAmount) * 100) / 100) : 0;

        let billingStatus: 'PAID' | 'PARTIALLY_PAID' | 'FINAL_BILLED' | 'PROFORMA_DRAFT' | 'UNBILLED' = 'UNBILLED';
        if (existingFinal) {
          if (existingFinal.status === InvoiceStatus.PAID || (billedAmount > 0 && outstandingAmount <= 0.01)) {
            billingStatus = 'PAID';
          } else if (paidAmount > 0) {
            billingStatus = 'PARTIALLY_PAID';
          } else {
            billingStatus = 'FINAL_BILLED';
          }
          totalBilledValue += billedAmount;
          totalPaidValue += paidAmount;
          totalOutstandingValue += outstandingAmount;
        } else if (existingProforma) {
          billingStatus = 'PROFORMA_DRAFT';
          totalProformaValue += proformaAmount;
        } else {
          totalUnbilledValue += estimatedValue;
        }

        totalBalanceUnits += balanceUnits;
        totalEstimatedValue += estimatedValue;

        shortfalls.push({
          dealId: d.id,
          deal: {
            id: d.id,
            dealNumber: d.dealNumber,
            status: d.status,
            siteAddress: d.siteAddress,
            siteCity: d.siteCity,
            deliveryChallans: dcs,
            inwardChallansCount: ics.length,
          },
          customer: d.customer,
          dcRef,
          leadRef,
          rentalInvRef,
          allDcsInwarded,
          status,
          billingStatus,
          items,
          balanceUnits,
          estimatedValue: Math.round(estimatedValue * 100) / 100,
          proformaAmount: Math.round(proformaAmount * 100) / 100,
          billedAmount: Math.round(billedAmount * 100) / 100,
          paidAmount,
          outstandingAmount: Math.round(outstandingAmount * 100) / 100,
          existingProforma: existingProforma || null,
          existingFinal: existingFinal || null,
          updatedAt: d.updatedAt,
        });
      }

      return res.json({
        success: true,
        shortfalls,
        summary: {
          totalDeals: shortfalls.length,
          totalBalanceUnits,
          pendingCount,
          proformaCount,
          finalizedCount,
          totalEstimatedValue: Math.round(totalEstimatedValue * 100) / 100,
          totalUnbilledValue: Math.round(totalUnbilledValue * 100) / 100,
          totalProformaValue: Math.round(totalProformaValue * 100) / 100,
          totalBilledValue: Math.round(totalBilledValue * 100) / 100,
          totalPaidValue: Math.round(totalPaidValue * 100) / 100,
          totalOutstandingValue: Math.round(totalOutstandingValue * 100) / 100,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/billing/shortfalls/bulk-import
// Bulk upload shortfall / balance stock sheets (Excel/CSV) into Draft Proforma Shortfall Invoices
const bulkShortfallImportSchema = z.object({
  createMissingRecords: z.boolean().default(true),
  entries: z
    .array(
      z.object({
        customerName: z.string().min(1),
        gstin: z.string().optional().nullable(),
        contactPerson: z.string().optional().nullable(),
        contactPhone: z.string().optional().nullable(),
        billingAddress: z.string().optional().nullable(),
        siteAddress: z.string().optional().nullable(),
        dealNumber: z.string().optional().nullable(),
        challanNumber: z.string().optional().nullable(),
        discountAmount: z.coerce.number().min(0).default(0),
        notes: z.string().optional().nullable(),
        items: z
          .array(
            z.object({
              materialId: z.string().uuid().optional().nullable(),
              materialKey: z.string().optional().nullable(),
              quantity: z.coerce.number().int().positive(),
              rate: z.coerce.number().min(0).optional().nullable(),
            })
          )
          .min(1),
      })
    )
    .min(1),
});

billingRouter.post(
  '/shortfalls/bulk-import',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.ACCOUNTS, Role.STORE),
  async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const data = bulkShortfallImportSchema.parse(req.body);

      const company = await prisma.company.findUnique({ where: { id: companyId } });
      if (!company) throw new AppError('Company not found', 404);

      const [allCustomers, allMaterials] = await Promise.all([
        prisma.customer.findMany({ where: { companyId } }),
        prisma.material.findMany({ where: { companyId } }),
      ]);

      const norm = (s?: string | null) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

      const findMaterial = (item: { materialId?: string | null; materialKey?: string | null }) => {
        if (item.materialId) {
          const byId = allMaterials.find((m) => m.id === item.materialId);
          if (byId) return byId;
        }
        const raw = String(item.materialKey || '').trim().toLowerCase();
        if (!raw) return undefined;
        const exact = allMaterials.find(
          (m) => m.code?.trim().toLowerCase() === raw || m.name?.trim().toLowerCase() === raw
        );
        if (exact) return exact;
        const n = norm(raw);
        return allMaterials.find((m) => norm(m.name) === n || norm(m.code) === n);
      };

      const findCustomer = (name: string, gstin?: string | null) => {
        const g = (gstin || '').trim().toUpperCase();
        if (g) {
          const byGst = allCustomers.find((c) => (c.gstin || '').trim().toUpperCase() === g);
          if (byGst) return byGst;
        }
        const exactName = allCustomers.find(
          (c) =>
            c.legalName.trim().toLowerCase() === name.trim().toLowerCase() ||
            c.customerCode.trim().toLowerCase() === name.trim().toLowerCase()
        );
        if (exactName) return exactName;
        const n = norm(name);
        return allCustomers.find((c) => norm(c.legalName) === n);
      };

      let importedCount = 0;
      let createdCustomers = 0;
      let createdDeals = 0;
      const errors: string[] = [];
      const createdInvoices: any[] = [];
      let batchSeq = Date.now() % 10000;

      for (let idx = 0; idx < data.entries.length; idx++) {
        const entry = data.entries[idx];
        const rowLabel = `Row ${idx + 1} (${entry.customerName}${entry.dealNumber ? ` / ${entry.dealNumber}` : ''})`;

        try {
          const resolvedItems: Array<{
            materialId: string;
            description: string;
            hsnCode: string;
            quantity: number;
            uom: string;
            rate: number;
          }> = [];

          for (const it of entry.items) {
            const mat = findMaterial(it);
            if (!mat) {
              throw new Error(`Material "${it.materialKey || it.materialId}" not found in inventory master.`);
            }
            const rate =
              it.rate !== undefined && it.rate !== null && !Number.isNaN(Number(it.rate))
                ? Number(it.rate)
                : Number(mat.replacementCost || mat.defaultMonthlyRate || 0);
            resolvedItems.push({
              materialId: mat.id,
              description: `${mat.name}${mat.size ? ` (${mat.size})` : ''} — Shortfall / Balance`,
              hsnCode: mat.hsnCode || '995457',
              quantity: it.quantity,
              uom: mat.uom || 'Nos',
              rate,
            });
          }

          if (resolvedItems.length === 0) {
            errors.push(`${rowLabel}: No valid shortfall items found.`);
            continue;
          }

          let customer = findCustomer(entry.customerName, entry.gstin);
          if (!customer) {
            if (!data.createMissingRecords) {
              errors.push(`${rowLabel}: Customer "${entry.customerName}" not found.`);
              continue;
            }
            const gstinClean = entry.gstin?.trim().toUpperCase() || null;
            const stateCode = gstinClean && /^\d{2}/.test(gstinClean) ? gstinClean.slice(0, 2) : company.stateCode || '27';
            const customerCode = await DocumentNumbers.customerCode(companyId);
            customer = await prisma.customer.create({
              data: {
                companyId,
                customerCode,
                customerType: gstinClean ? CustomerType.REGISTERED : CustomerType.UNREGISTERED,
                legalName: entry.customerName.trim(),
                gstin: gstinClean,
                billingAddress: entry.billingAddress?.trim() || entry.siteAddress?.trim() || 'Legacy Import Address',
                billingCity: 'Pune',
                billingState: 'Maharashtra',
                billingStateCode: stateCode,
                billingPincode: '411001',
                shippingAddress: entry.siteAddress?.trim() || entry.billingAddress?.trim() || 'Legacy Import Site',
                shippingCity: 'Pune',
                shippingState: 'Maharashtra',
                shippingStateCode: stateCode,
                shippingPincode: '411001',
                contactPerson: entry.contactPerson?.trim() || entry.customerName.trim(),
                contactPhone: entry.contactPhone?.trim() || '0000000000',
                isVerified: true,
              },
            });
            allCustomers.push(customer);
            createdCustomers++;
          }

          let deal = entry.dealNumber?.trim()
            ? await prisma.rentalDeal.findFirst({
                where: {
                  companyId,
                  dealNumber: { equals: entry.dealNumber.trim(), mode: 'insensitive' },
                },
                include: { deliveryChallans: { select: { challanNumber: true } }, invoices: { select: { invoiceNumber: true, customerNotes: true } } },
              })
            : await prisma.rentalDeal.findFirst({
                where: { companyId, customerId: customer.id },
                orderBy: { createdAt: 'desc' },
                include: { deliveryChallans: { select: { challanNumber: true } }, invoices: { select: { invoiceNumber: true, customerNotes: true } } },
              });

          if (!deal) {
            if (!data.createMissingRecords) {
              errors.push(`${rowLabel}: Deal "${entry.dealNumber || 'N/A'}" not found.`);
              continue;
            }
            const generatedDealNo =
              entry.dealNumber?.trim() ||
              (await DocumentNumbers.dealNumber(companyId, (n) => `DEAL-${n.toString().padStart(4, '0')}`));
            deal = await prisma.rentalDeal.create({
              data: {
                companyId,
                customerId: customer.id,
                dealNumber: generatedDealNo,
                status: DealStatus.RETURNED_PENDING_SETTLEMENT,
                siteAddress: entry.siteAddress?.trim() || customer.shippingAddress || customer.billingAddress || 'Main Site',
                siteCity: customer.shippingCity || 'Pune',
                siteState: customer.shippingState || 'Maharashtra',
                siteStateCode: customer.shippingStateCode || '27',
                rentalStartDate: new Date(),
                remarks: `Created via Bulk Shortfall Import${entry.challanNumber ? ` | DC: ${entry.challanNumber}` : ''}`,
                items: {
                  create: resolvedItems.map((ri) => ({
                    materialId: ri.materialId,
                    ownership: MaterialOwnership.OWNED,
                    requestedQty: ri.quantity,
                    approvedQty: ri.quantity,
                    dispatchedQty: ri.quantity,
                    returnedQty: 0,
                    agreedMonthlyRate: ri.rate,
                    agreedDailyRate: Math.round((ri.rate / 30) * 100) / 100,
                    hsnCode: ri.hsnCode,
                  })),
                },
              },
              include: { deliveryChallans: { select: { challanNumber: true } }, invoices: { select: { invoiceNumber: true, customerNotes: true } } },
            });
            createdDeals++;
          }

          const dcRef =
            entry.challanNumber?.trim() ||
            deal.deliveryChallans.map((dc) => dc.challanNumber).join(', ') ||
            '-';
          const invRef =
            deal.invoices
              .filter((i) => !(i.customerNotes || '').includes('[SHORTFALL_'))
              .map((i) => i.invoiceNumber)
              .join(', ') || '-';

          let subtotal = 0;
          const lineItems = resolvedItems.map((ri) => {
            const taxable = Math.round(ri.quantity * ri.rate * 100) / 100;
            subtotal += taxable;
            return {
              ...ri,
              perUnit: 'Nos',
              taxableAmount: taxable,
              rentalPeriodNotes: `Shortfall / Balance Stock | Deal: ${deal!.dealNumber} | DC: ${dcRef} | Inv: ${invRef}`,
            };
          });

          const netTaxable = Math.max(0, subtotal - (entry.discountAmount || 0));
          const gst = calculateGst(netTaxable, company.stateCode, customer.billingStateCode);

          const now = new Date();
          batchSeq = (batchSeq + 1) % 10000;
          const stampStart = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()) +
              idx * 2000
          );
          const stampEnd = new Date(stampStart.getTime() + 1000);
          const proformaNumber = `PI/SF/${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(batchSeq).padStart(4, '0')}`;

          const noteBody = [
            '[SHORTFALL_PROFORMA]',
            `Bulk Imported Shortfall Proforma Invoice for Deal ${deal.dealNumber}.`,
            `DCs: ${dcRef} | Rental Invoices: ${invRef}.`,
            entry.notes?.trim() ? `Client Discussion Notes: ${entry.notes.trim()}` : '',
          ]
            .filter(Boolean)
            .join(' ');

          const inv = await prisma.invoice.create({
            data: {
              companyId,
              customerId: customer.id,
              dealId: deal.id,
              invoiceNumber: proformaNumber,
              invoiceDate: now,
              dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
              billingPeriodStart: stampStart,
              billingPeriodEnd: stampEnd,
              rentalDays: 0,
              status: InvoiceStatus.DRAFT,
              subtotal: 0,
              damageCharges: subtotal,
              discountAmount: entry.discountAmount || 0,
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
              customerNotes: noteBody,
              items: {
                create: lineItems.map((li) => ({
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
            include: { items: true, customer: true, deal: true },
          });

          createdInvoices.push(inv);
          importedCount++;
        } catch (err: any) {
          errors.push(`${rowLabel}: ${err?.message || 'Import error'}`);
        }
      }

      return res.status(importedCount > 0 ? 201 : 400).json({
        success: importedCount > 0,
        importedCount,
        createdCustomers,
        createdDeals,
        errors,
        invoices: createdInvoices,
        message:
          importedCount > 0
            ? `Imported ${importedCount} shortfall proforma invoice(s)${createdCustomers ? `, created ${createdCustomers} customer(s)` : ''}${createdDeals ? `, created ${createdDeals} deal(s)` : ''}.`
            : errors[0] || 'No shortfall entries were imported.',
      });
    } catch (error) {
      next(error);
    }
  }
);

function normalizeSiteKey(raw: string): string {
  return (
    (raw || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\bsite\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'main'
  );
}

// GET /api/v1/billing/site-summary
// Groups all Delivery Challans by Company + Normalized Site Address so Accounts can generate one combined invoice per site
billingRouter.get('/site-summary', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const deals = await prisma.rentalDeal.findMany({
      where: {
        companyId,
        deliveryChallans: { some: {} },
      },
      include: {
        customer: true,
        items: { include: { material: true } },
        deliveryChallans: {
          include: { items: { include: { material: true } } },
          orderBy: { challanDate: 'asc' },
        },
        inwardChallans: {
          include: { items: true },
          orderBy: { returnDate: 'asc' },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            billingPeriodStart: true,
            billingPeriodEnd: true,
            totalAmount: true,
            customerNotes: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const siteMap = new Map<string, any>();

    for (const deal of deals) {
      const distinctDealSites = new Set(
        deal.deliveryChallans.map((dc) => normalizeSiteKey(dc.siteAddress || deal.siteAddress || 'Main Site'))
      );
      const dealHasSingleSite = distinctDealSites.size === 1;

      for (const dc of deal.deliveryChallans) {
        const rawSite = (dc.siteAddress || deal.siteAddress || 'Main Site').trim();
        const normSite = normalizeSiteKey(rawSite);
        const key = `${deal.customerId}::${normSite}`;

        if (!siteMap.has(key)) {
          siteMap.set(key, {
            key,
            customerId: deal.customerId,
            customerName: deal.customer?.legalName || 'Unknown Client',
            customerCode: deal.customer?.customerCode || '',
            siteAddress: rawSite,
            dealIds: new Set<string>(),
            dealNumbers: new Set<string>(),
            primaryDealId: deal.id,
            challans: [],
            materialMap: new Map<string, any>(),
            invoices: [],
            invoiceIds: new Set<string>(),
          });
        }

        const group = siteMap.get(key)!;
        // Prefer the fuller display label (e.g. "Balewadi Site" over "Balewadi")
        if (rawSite.length > group.siteAddress.length) {
          group.siteAddress = rawSite;
        }
        group.dealIds.add(deal.id);
        group.dealNumbers.add(deal.dealNumber);
        group.challans.push({
          id: dc.id,
          challanNumber: dc.challanNumber,
          challanDate: dc.challanDate,
          rawSiteAddress: rawSite,
          dealId: deal.id,
          dealNumber: deal.dealNumber,
          itemCount: dc.items.reduce((s: number, it: any) => s + Number(it.quantity || 0), 0),
        });

        for (const it of dc.items) {
          const dealItem = deal.items.find((di) => di.materialId === it.materialId);
          const cur = group.materialMap.get(it.materialId) || {
            materialId: it.materialId,
            materialName: it.material?.name || 'Material',
            size: it.material?.size || '',
            uom: it.material?.uom || 'Nos',
            dispatchedQty: 0,
            monthlyRate: Number(dealItem?.agreedMonthlyRate ?? it.material?.defaultMonthlyRate ?? 0),
          };
          cur.dispatchedQty += Number(it.quantity || 0);
          group.materialMap.set(it.materialId, cur);
        }

        for (const inv of deal.invoices || []) {
          const belongsToSite =
            dealHasSingleSite ||
            normalizeSiteKey(deal.siteAddress) === normSite ||
            (inv.customerNotes && inv.customerNotes.toLowerCase().includes(dc.challanNumber.toLowerCase()));
          if (belongsToSite && !group.invoiceIds.has(inv.id)) {
            group.invoiceIds.add(inv.id);
            group.invoices.push(inv);
          }
        }
      }
    }

    const sites = Array.from(siteMap.values()).map((g) => ({
      key: g.key,
      customerId: g.customerId,
      customerName: g.customerName,
      customerCode: g.customerCode,
      siteAddress: g.siteAddress,
      primaryDealId: g.primaryDealId,
      dealIds: Array.from(g.dealIds),
      dealNumbers: Array.from(g.dealNumbers),
      challans: g.challans,
      materials: Array.from(g.materialMap.values()),
      totalUnits: Array.from(g.materialMap.values()).reduce((s: number, m: any) => s + m.dispatchedQty, 0),
      invoices: g.invoices,
    }));

    return res.json({ success: true, sites });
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
          include: {
            deliveryChallans: {
              include: { items: { select: { materialId: true, quantity: true } } },
              orderBy: { challanDate: 'asc' },
            },
          },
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

    // Fallback to linked Lead's PO number if Deal.poNumber is blank
    let resolvedPoNumber = invoice.deal?.poNumber || null;
    if (!resolvedPoNumber && invoice.dealId) {
      const linkedLead = await prisma.lead.findFirst({
        where: { companyId: invoice.companyId, convertedDealId: invoice.dealId },
        select: { poNumber: true },
      });
      resolvedPoNumber = linkedLead?.poNumber || null;
    }

    const enrichedInvoice = {
      ...invoice,
      poNumber: resolvedPoNumber,
      deal: invoice.deal ? { ...invoice.deal, poNumber: resolvedPoNumber } : invoice.deal,
    };

    return res.json({ success: true, invoice: enrichedInvoice });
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

// ============================================================================
// FULL & FINAL SHORTFALL BILLING FLOW:
// 1. POST /shortfall-proforma          -> Create DRAFT Proforma Shortfall Invoice
// 2. PATCH /shortfall-proforma/:id     -> Adjust qty/rate/discount after client discussion
// 3. POST /shortfall-proforma/:id/finalize -> Convert Proforma to Final Tax Invoice & optionally settle Deal
// ============================================================================

const shortfallItemSchema = z.object({
  materialId: z.string().uuid(),
  quantity: z.coerce.number().int().positive(),
  rate: z.coerce.number().min(0),
  description: z.string().optional(),
  hsnCode: z.string().optional(),
  uom: z.string().optional(),
  rentalPeriodNotes: z.string().optional(),
});

const createShortfallProformaSchema = z.object({
  customerId: z.string().uuid(),
  dealId: z.string().uuid(),
  items: z.array(shortfallItemSchema).min(1),
  discountAmount: z.coerce.number().min(0).default(0),
  notes: z.string().optional().nullable(),
});

billingRouter.post(
  '/shortfall-proforma',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.ACCOUNTS),
  async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const data = createShortfallProformaSchema.parse(req.body);

      const company = await prisma.company.findUnique({ where: { id: companyId } });
      if (!company) throw new AppError('Company not found', 404);

      const deal = await prisma.rentalDeal.findFirst({
        where: { id: data.dealId, companyId, customerId: data.customerId },
        include: {
          customer: true,
          deliveryChallans: { select: { challanNumber: true } },
          invoices: { select: { invoiceNumber: true, customerNotes: true } },
        },
      });
      if (!deal) throw new AppError('Rental deal not found for this company account', 404);

      const leads = await prisma.lead.findMany({
        where: { companyId, convertedDealId: deal.id },
        select: { leadNumber: true },
      });

      const materialIds = data.items.map((i) => i.materialId);
      const mats = await prisma.material.findMany({
        where: { id: { in: materialIds }, companyId },
      });
      const matById = new Map(mats.map((m) => [m.id, m]));

      const dcRef = deal.deliveryChallans.map((d) => d.challanNumber).join(', ') || '-';
      const leadRef = leads.map((l) => l.leadNumber).join(', ') || '-';
      const invRef = deal.invoices
        .filter((i) => !(i.customerNotes || '').includes('[SHORTFALL_'))
        .map((i) => i.invoiceNumber)
        .join(', ') || '-';

      let subtotal = 0;
      const lineItems = data.items.map((item) => {
        const mat = matById.get(item.materialId);
        const taxable = Math.round(item.quantity * item.rate * 100) / 100;
        subtotal += taxable;
        return {
          materialId: item.materialId,
          description: item.description || `${mat?.name || 'Material'}${mat?.size ? ` (${mat.size})` : ''} — Shortfall / Balance`,
          hsnCode: item.hsnCode || mat?.hsnCode || '995457',
          quantity: item.quantity,
          uom: item.uom || mat?.uom || 'Nos',
          rate: item.rate,
          perUnit: 'Nos',
          taxableAmount: taxable,
          rentalPeriodNotes:
            item.rentalPeriodNotes || `Shortfall / Balance Stock | Deal: ${deal.dealNumber} | DC: ${dcRef} | Lead: ${leadRef}`,
        };
      });

      const netTaxable = Math.max(0, subtotal - (data.discountAmount || 0));
      const gst = calculateGst(netTaxable, company.stateCode, deal.customer.billingStateCode);

      const now = new Date();
      // Unique timestamp window so shortfall proforma never collides with monthly rental invoices on @@unique([companyId, dealId, billingPeriodStart, billingPeriodEnd])
      const stampStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds())
      );
      const stampEnd = new Date(stampStart.getTime() + 1000);

      const noteBody = [
        '[SHORTFALL_PROFORMA]',
        `Full & Final Shortfall Proforma Invoice for Deal ${deal.dealNumber}.`,
        `DCs: ${dcRef} | Lead: ${leadRef} | Rental Invoices: ${invRef}.`,
        data.notes?.trim() ? `Client Discussion Notes: ${data.notes.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const proforma = await prisma.$transaction(async (tx) => {
        const seqPart = `${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getTime()).slice(-4)}`;
        const proformaNumber = `PI/SF/${seqPart}`;

        return tx.invoice.create({
          data: {
            companyId,
            customerId: data.customerId,
            dealId: deal.id,
            invoiceNumber: proformaNumber,
            invoiceDate: now,
            dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            billingPeriodStart: stampStart,
            billingPeriodEnd: stampEnd,
            rentalDays: 0,
            status: InvoiceStatus.DRAFT,
            subtotal: 0,
            damageCharges: subtotal,
            discountAmount: data.discountAmount || 0,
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
            customerNotes: noteBody,
            items: {
              create: lineItems.map((li) => ({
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
          include: { items: true, customer: true, deal: true },
        });
      });

      return res.status(201).json({
        success: true,
        message: `Proforma Shortfall Invoice ${proforma.invoiceNumber} created for client discussion.`,
        invoice: proforma,
      });
    } catch (error) {
      next(error);
    }
  }
);

const updateShortfallProformaSchema = z.object({
  items: z.array(shortfallItemSchema).min(1),
  discountAmount: z.coerce.number().min(0).default(0),
  notes: z.string().optional().nullable(),
});

billingRouter.patch(
  '/shortfall-proforma/:id',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.ACCOUNTS),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const companyId = req.user!.companyId;
      const data = updateShortfallProformaSchema.parse(req.body);

      const existing = await prisma.invoice.findFirst({
        where: { id, companyId },
        include: { customer: true, deal: true, items: true },
      });
      if (!existing) throw new AppError('Proforma invoice not found', 404);
      if (existing.status !== InvoiceStatus.DRAFT || !(existing.customerNotes || '').includes('[SHORTFALL_PROFORMA]')) {
        throw new AppError('Only DRAFT Shortfall Proforma Invoices can be edited.', 400);
      }

      const company = await prisma.company.findUnique({ where: { id: companyId } });
      if (!company) throw new AppError('Company not found', 404);

      const mats = await prisma.material.findMany({
        where: { id: { in: data.items.map((i) => i.materialId) }, companyId },
      });
      const matById = new Map(mats.map((m) => [m.id, m]));

      let subtotal = 0;
      const newLines = data.items.map((item) => {
        const mat = matById.get(item.materialId);
        const existingLine = existing.items.find((li) => li.materialId === item.materialId);
        const taxable = Math.round(item.quantity * item.rate * 100) / 100;
        subtotal += taxable;
        return {
          invoiceId: existing.id,
          materialId: item.materialId,
          description: item.description || existingLine?.description || `${mat?.name || 'Material'} — Shortfall / Balance`,
          hsnCode: item.hsnCode || existingLine?.hsnCode || mat?.hsnCode || '995457',
          quantity: item.quantity,
          uom: item.uom || existingLine?.uom || mat?.uom || 'Nos',
          rate: item.rate,
          perUnit: 'Nos',
          taxableAmount: taxable,
          rentalPeriodNotes: item.rentalPeriodNotes || existingLine?.rentalPeriodNotes || `Shortfall / Balance Stock`,
        };
      });

      const netTaxable = Math.max(0, subtotal - (data.discountAmount || 0));
      const gst = calculateGst(netTaxable, company.stateCode, existing.customer.billingStateCode);

      const updatedNotes = data.notes !== undefined
        ? `${(existing.customerNotes || '[SHORTFALL_PROFORMA]').replace(/Client Discussion Notes:.*$/i, '').trim()}${
            data.notes?.trim() ? ` Client Discussion Notes: ${data.notes.trim()}` : ''
          }`
        : existing.customerNotes;

      const updated = await prisma.$transaction(async (tx) => {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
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

        return tx.invoice.update({
          where: { id: existing.id },
          data: {
            damageCharges: subtotal,
            discountAmount: data.discountAmount || 0,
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
            customerNotes: updatedNotes,
          },
          include: { items: true, customer: true, deal: true },
        });
      });

      return res.json({
        success: true,
        message: `Proforma Shortfall Invoice ${updated.invoiceNumber} updated.`,
        invoice: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

billingRouter.post(
  '/shortfall-proforma/:id/finalize',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.ACCOUNTS),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const companyId = req.user!.companyId;
      const settleDeal = req.body?.settleDeal !== false;

      const existing = await prisma.invoice.findFirst({
        where: { id, companyId },
        include: { deal: true, items: true },
      });
      if (!existing) throw new AppError('Proforma invoice not found', 404);
      if (existing.status !== InvoiceStatus.DRAFT || !(existing.customerNotes || '').includes('[SHORTFALL_PROFORMA]')) {
        throw new AppError('Only DRAFT Shortfall Proforma Invoices can be finalized.', 400);
      }

      const company = await prisma.company.findUnique({ where: { id: companyId } });
      if (!company) throw new AppError('Company not found', 404);

      const finalized = await prisma.$transaction(async (tx) => {
        const finalInvoiceNumber = await DocumentNumbers.invoiceNumber(companyId, company.invoicePrefix, tx);
        const now = new Date();
        const nextNotes = (existing.customerNotes || '').replace('[SHORTFALL_PROFORMA]', '[SHORTFALL_FINAL]');

        const inv = await tx.invoice.update({
          where: { id: existing.id },
          data: {
            invoiceNumber: finalInvoiceNumber,
            invoiceDate: now,
            issuedAt: now,
            dueDate: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000),
            status: InvoiceStatus.ISSUED,
            customerNotes: nextNotes,
          },
          include: { items: true, customer: true, deal: true },
        });

        if (settleDeal && existing.dealId) {
          await tx.rentalDeal.update({
            where: { id: existing.dealId },
            data: { status: DealStatus.SETTLED },
          });
        }

        // Maintain Stock Balance, Deal Item balances, and StockMovement audit log for shortfall settlement
        let stockMovementsCreated = 0;
        for (const li of existing.items || []) {
          const qty = Number(li.quantity || 0);
          if (!li.materialId || qty <= 0) continue;

          // Update StockBalance: move settled shortfall qty from rentedOutQty -> missingQty
          const balance = await tx.stockBalance.findFirst({
            where: {
              companyId,
              materialId: li.materialId,
              ownership: MaterialOwnership.OWNED,
            },
          }) || await tx.stockBalance.findFirst({
            where: { companyId, materialId: li.materialId },
          });

          if (balance) {
            const decRented = Math.min(qty, Math.max(0, balance.rentedOutQty));
            await tx.stockBalance.update({
              where: { id: balance.id },
              data: {
                rentedOutQty: { decrement: decRented },
                missingQty: { increment: qty },
              },
            });

            await tx.stockMovement.create({
              data: {
                companyId,
                locationId: balance.locationId,
                materialId: li.materialId,
                ownership: balance.ownership,
                supplierId: balance.supplierId,
                movementType: MovementType.INSPECTION_MISSING,
                quantity: qty,
                fromStatus: InventoryStatus.RENTED_OUT,
                toStatus: InventoryStatus.MISSING,
                referenceType: 'INVOICE',
                referenceId: inv.id,
                notes: `Full & final shortfall settled via Final Tax Invoice ${finalInvoiceNumber}`,
                performedByUserId: req.user!.id,
              },
            });
            stockMovementsCreated++;
          }

          // Close out unreturned balance on linked RentalDealItem so balance drops to 0
          if (existing.dealId) {
            const dealItem = await tx.rentalDealItem.findFirst({
              where: { dealId: existing.dealId, materialId: li.materialId },
            });
            if (dealItem) {
              const remaining = Math.max(0, dealItem.dispatchedQty - dealItem.returnedQty);
              const closeQty = Math.min(qty, remaining);
              if (closeQty > 0) {
                await tx.rentalDealItem.update({
                  where: { id: dealItem.id },
                  data: { returnedQty: { increment: closeQty } },
                });
              }
            }
          }
        }

        return { inv, stockMovementsCreated };
      });

      return res.json({
        success: true,
        message: `Final Shortfall Tax Invoice ${finalized.inv.invoiceNumber} issued${settleDeal ? ' & deal marked SETTLED' : ''} (${finalized.stockMovementsCreated} stock ledger entries updated)!`,
        invoice: finalized.inv,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/billing/generate-site-invoice
// Generates ONE combined DRAFT invoice aggregating all Delivery Challans sent to a specific Company + Site
const generateSiteInvoiceSchema = z.object({
  customerId: z.string().uuid(),
  siteAddress: z.string().min(1),
  billingPeriodStart: z.string().min(1),
  billingPeriodEnd: z.string().min(1),
});

billingRouter.post('/generate-site-invoice', authenticate, authorizeRoles(Role.ADMIN, Role.ACCOUNTS), async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const data = generateSiteInvoiceSchema.parse(req.body);
    const normSite = normalizeSiteKey(data.siteAddress);
    const startDate = new Date(data.billingPeriodStart);
    const endDate = new Date(data.billingPeriodEnd);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate < startDate) {
      throw new AppError('Invalid billing period dates.', 400);
    }

    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new AppError('Company not found', 404);

    const deals = await prisma.rentalDeal.findMany({
      where: { companyId, customerId: data.customerId },
      include: {
        customer: true,
        items: { include: { material: true } },
        deliveryChallans: {
          include: { items: { include: { material: true } } },
          orderBy: { challanDate: 'asc' },
        },
        inwardChallans: { include: { items: true } },
        invoices: {
          select: { id: true, invoiceNumber: true, billingPeriodStart: true, billingPeriodEnd: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const matchingDcs: Array<{ dc: any; deal: any }> = [];
    const matchingDealIds = new Set<string>();
    for (const deal of deals) {
      for (const dc of deal.deliveryChallans) {
        const dcSite = normalizeSiteKey(dc.siteAddress || deal.siteAddress || 'Main Site');
        if (dcSite === normSite) {
          matchingDcs.push({ dc, deal });
          matchingDealIds.add(deal.id);
        }
      }
    }

    if (matchingDcs.length === 0) {
      throw new AppError(`No delivery challans found for site "${data.siteAddress}".`, 404);
    }

    const primaryDeal = matchingDcs[0].deal;
    const customer = primaryDeal.customer;
    const dcNumbers = Array.from(new Set(matchingDcs.map((m) => m.dc.challanNumber)));
    const matchingDcIds = matchingDcs.map((m) => m.dc.id);
    const rentalDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const daysInMonth = new Date(endDate.getFullYear(), endDate.getMonth() + 1, 0).getDate();

    // Check if primaryDeal contains DCs from another site (common after legacy bulk import)
    const primaryDealHasOtherSites = primaryDeal.deliveryChallans.some(
      (dc: any) => normalizeSiteKey(dc.siteAddress || primaryDeal.siteAddress || 'Main Site') !== normSite
    );

    // Aggregate dispatched quantities across all DCs for this site
    const matMap = new Map<
      string,
      { materialId: string; name: string; size?: string | null; uom: string; hsnCode: string; dispatchedQty: number; rate: number }
    >();

    for (const { dc, deal } of matchingDcs) {
      for (const it of dc.items) {
        const dealItem = deal.items.find((di: any) => di.materialId === it.materialId);
        const cur = matMap.get(it.materialId) || {
          materialId: it.materialId,
          name: it.material?.name || 'Material',
          size: it.material?.size || null,
          uom: it.material?.uom || 'Nos',
          hsnCode: dealItem?.hsnCode || it.material?.hsnCode || '995457',
          dispatchedQty: 0,
          rate: Number(dealItem?.agreedMonthlyRate ?? it.material?.defaultMonthlyRate ?? 0),
        };
        cur.dispatchedQty += Number(it.quantity || 0);
        matMap.set(it.materialId, cur);
      }
    }

    // Subtract all inward returns up to the end of this billing period ONLY from deals dedicated to this site (so shared multi-site legacy deals don't cross-deduct)
    const priorReturnedMap = new Map<string, number>();
    for (const deal of deals) {
      if (!matchingDealIds.has(deal.id)) continue;
      const dealHasOtherSites = deal.deliveryChallans.some(
        (dc: any) => normalizeSiteKey(dc.siteAddress || deal.siteAddress || 'Main Site') !== normSite
      );
      if (dealHasOtherSites) continue;
      for (const ic of deal.inwardChallans) {
        if (new Date(ic.returnDate) <= endDate) {
          for (const it of ic.items) {
            priorReturnedMap.set(it.materialId, (priorReturnedMap.get(it.materialId) || 0) + Number(it.receivedQty || 0));
          }
        }
      }
    }

    let subtotal = 0;
    const lineItems: any[] = [];
    for (const m of matMap.values()) {
      const priorRet = priorReturnedMap.get(m.materialId) || 0;
      const billableQty = Math.max(0, m.dispatchedQty - priorRet);
      if (billableQty <= 0) continue;

      const isFullMonth = rentalDays >= daysInMonth;
      const amount = isFullMonth
        ? Math.round(billableQty * m.rate * 100) / 100
        : Math.round(((billableQty * m.rate * rentalDays) / daysInMonth) * 100) / 100;
      subtotal += amount;

      lineItems.push({
        materialId: m.materialId,
        description: `${m.name}${m.size ? ` (${m.size})` : ''}`,
        hsnCode: m.hsnCode,
        quantity: billableQty,
        uom: m.uom,
        rate: m.rate,
        perUnit: 'Month',
        taxableAmount: amount,
        rentalPeriodNotes: `Site: ${data.siteAddress} | Combined DCs: ${dcNumbers.join(', ')} | ${startDate.toLocaleDateString('en-GB', { timeZone: 'UTC' })} to ${endDate.toLocaleDateString('en-GB', { timeZone: 'UTC' })} (${rentalDays} Days)`,
      });
    }

    if (lineItems.length === 0) {
      throw new AppError('No active billable quantities remaining for this site in the selected period.', 400);
    }

    const gst = calculateGst(subtotal, company.stateCode, customer.billingStateCode);

    const invoice = await prisma.$transaction(async (tx) => {
      // Ensure each site has its own RentalDeal before creating the invoice (prevents P2002 on multi-site companies)
      let targetDealId = primaryDeal.id;
      const periodCollisionOnPrimary = (primaryDeal.invoices || []).some(
        (inv: any) =>
          new Date(inv.billingPeriodStart).getTime() === startDate.getTime() &&
          new Date(inv.billingPeriodEnd).getTime() === endDate.getTime()
      );

      if (primaryDealHasOtherSites || (periodCollisionOnPrimary && normalizeSiteKey(primaryDeal.siteAddress) !== normSite)) {
        const siteDealNumber = await DocumentNumbers.dealNumber(
          companyId,
          (n) => `DEAL/${n.toString().padStart(3, '0')}/SITE`,
          tx
        );
        const siteDeal = await tx.rentalDeal.create({
          data: {
            companyId,
            customerId: data.customerId,
            dealNumber: siteDealNumber,
            status: primaryDeal.status,
            siteAddress: data.siteAddress.trim(),
            siteCity: primaryDeal.siteCity || customer.shippingCity || 'Pune',
            siteState: primaryDeal.siteState || customer.shippingState || 'Maharashtra',
            siteStateCode: primaryDeal.siteStateCode || customer.shippingStateCode || '27',
            rentalStartDate: new Date(
              Math.min(...matchingDcs.map((m) => new Date(m.dc.challanDate).getTime()))
            ),
            isAdvanceVerified: true,
            isSentToAccounts: true,
            paymentTerms: primaryDeal.paymentTerms || 'Combined Site Billing',
            items: {
              create: Array.from(matMap.values()).map((m) => ({
                materialId: m.materialId,
                requestedQty: m.dispatchedQty,
                approvedQty: m.dispatchedQty,
                dispatchedQty: m.dispatchedQty,
                returnedQty: priorReturnedMap.get(m.materialId) || 0,
                agreedMonthlyRate: m.rate,
                agreedDailyRate: Number((m.rate / 30).toFixed(2)),
                hsnCode: m.hsnCode,
              })),
            },
          },
        });
        await tx.deliveryChallan.updateMany({
          where: { id: { in: matchingDcIds }, companyId },
          data: { dealId: siteDeal.id },
        });
        targetDealId = siteDeal.id;
      } else if (matchingDcIds.length > 0 && matchingDealIds.size > 1) {
        // Also consolidate DCs from multiple deals of the same site onto primaryDeal for clean tracking
        await tx.deliveryChallan.updateMany({
          where: { id: { in: matchingDcIds }, companyId },
          data: { dealId: primaryDeal.id },
        });
      } else if (periodCollisionOnPrimary) {
        const existingInv = (primaryDeal.invoices || []).find(
          (inv: any) =>
            new Date(inv.billingPeriodStart).getTime() === startDate.getTime() &&
            new Date(inv.billingPeriodEnd).getTime() === endDate.getTime()
        );
        throw new AppError(
          `Invoice ${existingInv?.invoiceNumber || ''} already exists for site "${data.siteAddress}" in this billing period.`,
          400
        );
      }

      const invoiceNumber = await DocumentNumbers.invoiceNumber(companyId, company.invoicePrefix, tx);
      return tx.invoice.create({
        data: {
          companyId,
          customerId: data.customerId,
          dealId: targetDealId,
          invoiceNumber,
          invoiceDate: new Date(),
          dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
          billingPeriodStart: startDate,
          billingPeriodEnd: endDate,
          rentalDays,
          status: InvoiceStatus.DRAFT,
          subtotal,
          transportCharges: 0,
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
          customerNotes: `Combined site invoice for "${data.siteAddress}". Included Delivery Challans: ${dcNumbers.join(', ')}.`,
          items: {
            create: lineItems.map((li) => ({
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
        include: { items: true, customer: true, deal: true },
      });
    });

    return res.status(201).json({
      success: true,
      message: `Combined invoice ${invoice.invoiceNumber} created for site "${data.siteAddress}" (${dcNumbers.length} DCs combined).`,
      invoice,
    });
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

