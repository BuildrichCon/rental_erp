import { Router } from 'express';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { AppError } from '../../common/errors.js';

export const exportsRouter = Router();

function fmtDate(val?: Date | string | null): string {
  if (!val) return '';
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function parseDateRange(from?: unknown, to?: unknown): { start?: Date; end?: Date } {
  let start: Date | undefined;
  let end: Date | undefined;
  if (typeof from === 'string' && from.trim()) {
    const d = new Date(`${from.trim()}T00:00:00.000Z`);
    if (!Number.isNaN(d.getTime())) start = d;
  }
  if (typeof to === 'string' && to.trim()) {
    const d = new Date(`${to.trim()}T23:59:59.999Z`);
    if (!Number.isNaN(d.getTime())) end = d;
  }
  return { start, end };
}

function buildDateFilter(start?: Date, end?: Date) {
  if (!start && !end) return undefined;
  return {
    ...(start ? { gte: start } : {}),
    ...(end ? { lte: end } : {}),
  };
}

function num(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

// GET /api/v1/exports/:dataset?from=YYYY-MM-DD&to=YYYY-MM-DD&customerId=...
exportsRouter.get('/:dataset', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const dataset = String(req.params.dataset).toLowerCase();
    const { start, end } = parseDateRange(req.query.from, req.query.to);
    const dateFilter = buildDateFilter(start, end);
    const customerId = typeof req.query.customerId === 'string' && req.query.customerId.trim() ? req.query.customerId.trim() : undefined;
    const dateTag = start || end ? `_${start ? start.toISOString().slice(0, 10) : 'start'}_to_${end ? end.toISOString().slice(0, 10) : 'today'}` : '';

    if (dataset === 'leads') {
      const leads = await prisma.lead.findMany({
        where: { companyId, ...(dateFilter ? { createdAt: dateFilter } : {}), ...(customerId ? { convertedCustomerId: customerId } : {}) },
        orderBy: { createdAt: 'desc' },
      });
      const rows = leads.map((l) => {
        let itemsSummary = '';
        try {
          const parsed = l.requestedMaterialsJson ? JSON.parse(l.requestedMaterialsJson) : [];
          if (Array.isArray(parsed)) {
            itemsSummary = parsed.map((i: any) => `${i.materialName || i.materialCode || 'Item'} x ${i.requestedQty || 0}`).join('; ');
          }
        } catch {
          itemsSummary = '';
        }
        return {
          'Lead No': l.leadNumber,
          'Date': fmtDate(l.createdAt),
          'Status': l.status,
          'Source': l.source,
          'Customer / Organization': l.customerName,
          'Type': l.customerType,
          'GSTIN': l.gstin || '',
          'PO No': l.poNumber || '',
          'PO Date': fmtDate(l.poDate),
          'Contact Person': l.contactPerson,
          'Phone': l.contactPhone,
          'Email': l.contactEmail || '',
          'Site Address': l.siteAddress,
          'City': l.siteCity,
          'State': l.siteState,
          'Expected Start': fmtDate(l.expectedStartDate),
          'Follow-Up Date': fmtDate(l.followUpDate),
          'Requested Materials': itemsSummary,
          'Notes': l.notes || '',
        };
      });
      return res.json({ success: true, dataset, title: 'Leads & Inquiries', fileName: `leads${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'deals') {
      const deals = await prisma.rentalDeal.findMany({
        where: { companyId, ...(dateFilter ? { rentalStartDate: dateFilter } : {}), ...(customerId ? { customerId } : {}) },
        include: { customer: true, items: { include: { material: true } } },
        orderBy: { createdAt: 'desc' },
      });
      const rows = deals.map((d) => ({
        'Deal No': d.dealNumber,
        'Start Date': fmtDate(d.rentalStartDate),
        'Status': d.status,
        'Customer': d.customer?.legalName || '',
        'Customer Code': d.customer?.customerCode || '',
        'GSTIN': d.customer?.gstin || '',
        'PO No': d.poNumber || '',
        'Site Address': d.siteAddress,
        'City': d.siteCity,
        'Consignee (Ship To)': d.consigneeName || '',
        'Total Items': d.items.length,
        'Requested Qty': d.items.reduce((s, i) => s + i.requestedQty, 0),
        'Dispatched Qty': d.items.reduce((s, i) => s + i.dispatchedQty, 0),
        'Returned Qty': d.items.reduce((s, i) => s + i.returnedQty, 0),
        'Transport Charge': num(d.agreedTransportCharge),
        'Sent To Accounts': d.isSentToAccounts ? 'Yes' : 'No',
        'Items Breakdown': d.items.map((i) => `${i.material?.name || 'Item'} (Req:${i.requestedQty}, Disp:${i.dispatchedQty}, Ret:${i.returnedQty}, Rate:${num(i.agreedMonthlyRate)})`).join('; '),
      }));
      return res.json({ success: true, dataset, title: 'Rental Deals', fileName: `rental_deals${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'monthly-revenue') {
      const invoices = await prisma.invoice.findMany({
        where: { companyId, ...(dateFilter ? { invoiceDate: dateFilter } : {}), ...(customerId ? { customerId } : {}) },
        orderBy: { invoiceDate: 'asc' },
      });
      const monthMap = new Map<string, {
        month: string;
        count: number;
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
        total: number;
        collected: number;
        pending: number;
      }>();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (const inv of invoices) {
        const d = new Date(inv.invoiceDate);
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        const label = `${monthNames[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
        const cur = monthMap.get(key) || { month: label, count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0, collected: 0, pending: 0 };
        cur.count += 1;
        cur.taxable += num(inv.taxableAmount);
        cur.cgst += num(inv.cgstAmount);
        cur.sgst += num(inv.sgstAmount);
        cur.igst += num(inv.igstAmount);
        cur.total += num(inv.totalAmount);
        cur.collected += num(inv.paidAmount);
        cur.pending += num(inv.outstandingAmount);
        monthMap.set(key, cur);
      }
      const rows = Array.from(monthMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, m]) => ({
          'Month': m.month,
          'Invoices Count': m.count,
          'Taxable Amount (INR)': num(m.taxable),
          'CGST (INR)': num(m.cgst),
          'SGST (INR)': num(m.sgst),
          'IGST (INR)': num(m.igst),
          'Total Billed (INR)': num(m.total),
          'Collected (INR)': num(m.collected),
          'Outstanding (INR)': num(m.pending),
        }));
      return res.json({ success: true, dataset, title: 'Monthly Revenue Summary', fileName: `monthly_revenue${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'ca-ledger') {
      const [invoices, payments] = await Promise.all([
        prisma.invoice.findMany({
          where: { companyId, ...(dateFilter ? { invoiceDate: dateFilter } : {}), ...(customerId ? { customerId } : {}) },
          include: { customer: true, deal: true },
          orderBy: { invoiceDate: 'asc' },
        }),
        prisma.payment.findMany({
          where: { companyId, ...(dateFilter ? { paymentDate: dateFilter } : {}), ...(customerId ? { customerId } : {}) },
          include: { customer: true },
          orderBy: { paymentDate: 'asc' },
        }),
      ]);
      const entries: Array<{ sortDate: number; row: Record<string, any>; debit: number; credit: number }> = [];
      for (const inv of invoices) {
        const debit = num(inv.totalAmount);
        entries.push({
          sortDate: new Date(inv.invoiceDate).getTime(),
          debit,
          credit: 0,
          row: {
            'Date': fmtDate(inv.invoiceDate),
            'Type': 'INVOICE',
            'Voucher No': inv.invoiceNumber,
            'Customer': inv.customer?.legalName || '',
            'GSTIN': inv.customer?.gstin || '',
            'Particulars': `Rental Invoice (${inv.deal?.dealNumber || ''}) | Taxable: ${num(inv.taxableAmount)} | Tax: ${num(inv.totalTaxAmount)}`,
            'Debit (INR)': debit,
            'Credit (INR)': 0,
            'Status': inv.status,
          },
        });
      }
      for (const p of payments) {
        const credit = num(p.amount);
        entries.push({
          sortDate: new Date(p.paymentDate).getTime(),
          debit: 0,
          credit,
          row: {
            'Date': fmtDate(p.paymentDate),
            'Type': 'PAYMENT',
            'Voucher No': p.paymentNumber,
            'Customer': p.customer?.legalName || '',
            'GSTIN': p.customer?.gstin || '',
            'Particulars': `${p.paymentMethod} ${p.referenceNumber || ''} ${p.bankName ? `(${p.bankName})` : ''}`.trim(),
            'Debit (INR)': 0,
            'Credit (INR)': credit,
            'Status': p.verificationStatus || p.status,
          },
        });
      }
      entries.sort((a, b) => a.sortDate - b.sortDate);
      let running = 0;
      const rows = entries.map((e) => {
        running = num(running + e.debit - e.credit);
        return { ...e.row, 'Running Balance (INR)': running };
      });
      return res.json({ success: true, dataset, title: 'CA Ledger Book', fileName: `ca_ledger${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'inventory') {
      const materials = await prisma.material.findMany({
        where: { companyId },
        include: { balances: true },
        orderBy: { code: 'asc' },
      });
      const rows = materials.map((m) => {
        const available = m.balances.reduce((s, b) => s + b.availableQty, 0);
        const reserved = m.balances.reduce((s, b) => s + b.reservedQty, 0);
        const rentedOut = m.balances.reduce((s, b) => s + b.rentedOutQty, 0);
        const damaged = m.balances.reduce((s, b) => s + b.damagedQty, 0);
        const missing = m.balances.reduce((s, b) => s + b.missingQty, 0);
        const underRepair = m.balances.reduce((s, b) => s + b.underRepairQty, 0);
        return {
          'Code': m.code,
          'Material Name': m.name,
          'Category': m.category || '',
          'Size': m.size || '',
          'UOM': m.uom,
          'HSN/SAC': m.hsnCode || '',
          'Available Qty': available,
          'Reserved Qty': reserved,
          'Rented Out Qty': rentedOut,
          'Damaged Qty': damaged,
          'Under Repair Qty': underRepair,
          'Missing / Loss Qty': missing,
          'Total Stock': available + reserved + rentedOut + damaged + underRepair + missing,
          'Monthly Rate (INR)': num(m.defaultMonthlyRate),
          'Daily Rate (INR)': num(m.defaultDailyRate),
          'Replacement Cost (INR)': num(m.replacementCost),
        };
      });
      return res.json({ success: true, dataset, title: 'Stock & Inventory', fileName: `stock_inventory${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'suppliers') {
      const suppliers = await prisma.supplier.findMany({
        where: { companyId, ...(dateFilter ? { createdAt: dateFilter } : {}) },
        include: { balances: true },
        orderBy: { name: 'asc' },
      });
      const rows = suppliers.map((s) => ({
        'Supplier Code': s.code,
        'Name': s.name,
        'GSTIN': s.gstin || '',
        'Phone': s.phone,
        'Email': s.email || '',
        'Address': s.address || '',
        'Payment Terms': s.paymentTerms || '',
        'Status': s.isActive ? 'Active' : 'Inactive',
        'Total Available Qty': s.balances.reduce((sum, b) => sum + b.availableQty, 0),
        'Total Rented Out Qty': s.balances.reduce((sum, b) => sum + b.rentedOutQty, 0),
        'Created Date': fmtDate(s.createdAt),
      }));
      return res.json({ success: true, dataset, title: 'Suppliers Directory', fileName: `suppliers${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'delivery-challans') {
      const dcs = await prisma.deliveryChallan.findMany({
        where: {
          companyId,
          ...(dateFilter ? { challanDate: dateFilter } : {}),
          ...(customerId ? { deal: { customerId } } : {}),
        },
        include: { deal: { include: { customer: true } }, items: { include: { material: true } } },
        orderBy: { challanDate: 'desc' },
      });
      const rows = dcs.map((dc) => ({
        'DC No': dc.challanNumber,
        'DC Date': fmtDate(dc.challanDate),
        'Deal No': dc.deal?.dealNumber || '',
        'Customer': dc.deal?.customer?.legalName || '',
        'Site Address': dc.siteAddress,
        'PO No': dc.poNumber || dc.deal?.poNumber || '',
        'Vehicle No': dc.vehicleNumber,
        'Driver': dc.driverName,
        'Driver Phone': dc.driverPhone,
        'Ack Status': dc.ackStatus,
        'Sent To Accounts': dc.isSentToAccounts ? 'Yes' : 'No',
        'Stock Deducted': dc.inventoryDeducted ? 'Yes' : 'No',
        'Total Qty': dc.items.reduce((s, i) => s + i.quantity, 0),
        'Materials': dc.items.map((i) => `${i.material?.name || 'Item'} x ${i.quantity}`).join('; '),
      }));
      return res.json({ success: true, dataset, title: 'Delivery Challans', fileName: `delivery_challans${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'inward-challans') {
      const inwards = await prisma.inwardChallan.findMany({
        where: {
          companyId,
          ...(dateFilter ? { returnDate: dateFilter } : {}),
          ...(customerId ? { deal: { customerId } } : {}),
        },
        include: { deal: { include: { customer: true } }, items: { include: { material: true } } },
        orderBy: { returnDate: 'desc' },
      });
      const rows = inwards.map((ic) => ({
        'Inward No': ic.challanNumber,
        'Return Date': fmtDate(ic.returnDate),
        'Deal No': ic.deal?.dealNumber || '',
        'Customer': ic.deal?.customer?.legalName || '',
        'Site Address': ic.deal?.siteAddress || '',
        'Vehicle No': ic.vehicleNumber,
        'Driver': ic.driverName,
        'Driver Phone': ic.driverPhone,
        'Received Qty': ic.items.reduce((s, i) => s + i.receivedQty, 0),
        'Accepted Qty': ic.items.reduce((s, i) => s + i.acceptedQty, 0),
        'Damaged Qty': ic.items.reduce((s, i) => s + i.damagedQty, 0),
        'Missing / Balance Qty': ic.items.reduce((s, i) => s + i.missingQty, 0),
        'Materials': ic.items.map((i) => `${i.material?.name || 'Item'} (Rec:${i.receivedQty}, Acc:${i.acceptedQty}, Dmg:${i.damagedQty}, Miss:${i.missingQty})`).join('; '),
        'Notes': ic.notes || '',
      }));
      return res.json({ success: true, dataset, title: 'Inward Challans', fileName: `inward_challans${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'shortfall') {
      const inwards = await prisma.inwardChallan.findMany({
        where: {
          companyId,
          ...(dateFilter ? { returnDate: dateFilter } : {}),
          ...(customerId ? { deal: { customerId } } : {}),
        },
        include: { deal: { include: { customer: true } }, items: { include: { material: true } } },
        orderBy: { returnDate: 'desc' },
      });
      const rows: any[] = [];
      for (const ic of inwards) {
        for (const it of ic.items) {
          if (it.missingQty > 0) {
            const rate = num(it.material?.replacementCost);
            rows.push({
              'Inward No': ic.challanNumber,
              'Date': fmtDate(ic.returnDate),
              'Deal No': ic.deal?.dealNumber || '',
              'Customer': ic.deal?.customer?.legalName || '',
              'Site Address': ic.deal?.siteAddress || '',
              'Material Code': it.material?.code || '',
              'Material Name': it.material?.name || '',
              'Received Qty': it.receivedQty,
              'Accepted Qty': it.acceptedQty,
              'Damaged Qty': it.damagedQty,
              'Shortfall / Missing Qty': it.missingQty,
              'Replacement Rate (INR)': rate,
              'Estimated Value (INR)': num(it.missingQty * rate),
            });
          }
        }
      }
      return res.json({ success: true, dataset, title: 'Shortfall Records', fileName: `shortfall_records${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'invoices') {
      const invoices = await prisma.invoice.findMany({
        where: { companyId, ...(dateFilter ? { invoiceDate: dateFilter } : {}), ...(customerId ? { customerId } : {}) },
        include: { customer: true, deal: true },
        orderBy: { invoiceDate: 'desc' },
      });
      const rows = invoices.map((inv) => ({
        'Invoice No': inv.invoiceNumber,
        'Invoice Date': fmtDate(inv.invoiceDate),
        'Due Date': fmtDate(inv.dueDate),
        'Period Start': fmtDate(inv.billingPeriodStart),
        'Period End': fmtDate(inv.billingPeriodEnd),
        'Days': inv.rentalDays,
        'Deal No': inv.deal?.dealNumber || '',
        'PO No': inv.deal?.poNumber || '',
        'Customer': inv.customer?.legalName || '',
        'GSTIN': inv.customer?.gstin || '',
        'Subtotal (INR)': num(inv.subtotal),
        'Taxable (INR)': num(inv.taxableAmount),
        'CGST (INR)': num(inv.cgstAmount),
        'SGST (INR)': num(inv.sgstAmount),
        'IGST (INR)': num(inv.igstAmount),
        'Total Tax (INR)': num(inv.totalTaxAmount),
        'Total Amount (INR)': num(inv.totalAmount),
        'Paid (INR)': num(inv.paidAmount),
        'Outstanding (INR)': num(inv.outstandingAmount),
        'Status': inv.status,
      }));
      return res.json({ success: true, dataset, title: 'Invoices Register', fileName: `invoices${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'payments') {
      const payments = await prisma.payment.findMany({
        where: { companyId, ...(dateFilter ? { paymentDate: dateFilter } : {}), ...(customerId ? { customerId } : {}) },
        include: { customer: true, allocations: { include: { invoice: true } } },
        orderBy: { paymentDate: 'desc' },
      });
      const rows = payments.map((p) => ({
        'Receipt No': p.paymentNumber,
        'Payment Date': fmtDate(p.paymentDate),
        'Customer': p.customer?.legalName || '',
        'Customer Code': p.customer?.customerCode || '',
        'Method': p.paymentMethod,
        'Bank Name': p.bankName || '',
        'Reference / UTR': p.referenceNumber || '',
        'Amount (INR)': num(p.amount),
        'Status': p.status,
        'Verification Status': p.verificationStatus || 'PENDING',
        'Proof Uploaded': p.proofUrl ? 'Yes' : 'No',
        'Proof File': p.proofFileName || '',
        'Verification Notes': p.verificationNotes || '',
        'Allocated Invoices': p.allocations.map((a) => `${a.invoice?.invoiceNumber || ''}: ${num(a.amountAllocated)}`).join('; '),
        'Notes': p.notes || '',
      }));
      return res.json({ success: true, dataset, title: 'Payment Records', fileName: `payments${dateTag}`, rowCount: rows.length, rows });
    }

    if (dataset === 'customer-account') {
      if (!customerId) {
        throw new AppError('Please select a customer account to export.', 400);
      }
      const customer = await prisma.customer.findFirst({ where: { id: customerId, companyId } });
      if (!customer) throw new AppError('Customer account not found', 404);

      const [deals, dcs, inwards, invoices, payments] = await Promise.all([
        prisma.rentalDeal.findMany({
          where: { companyId, customerId, ...(dateFilter ? { rentalStartDate: dateFilter } : {}) },
          include: { items: { include: { material: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.deliveryChallan.findMany({
          where: { companyId, deal: { customerId }, ...(dateFilter ? { challanDate: dateFilter } : {}) },
          include: { deal: true, items: { include: { material: true } } },
          orderBy: { challanDate: 'desc' },
        }),
        prisma.inwardChallan.findMany({
          where: { companyId, deal: { customerId }, ...(dateFilter ? { returnDate: dateFilter } : {}) },
          include: { deal: true, items: { include: { material: true } } },
          orderBy: { returnDate: 'desc' },
        }),
        prisma.invoice.findMany({
          where: { companyId, customerId, ...(dateFilter ? { invoiceDate: dateFilter } : {}) },
          include: { deal: true },
          orderBy: { invoiceDate: 'desc' },
        }),
        prisma.payment.findMany({
          where: { companyId, customerId, ...(dateFilter ? { paymentDate: dateFilter } : {}) },
          include: { allocations: { include: { invoice: true } } },
          orderBy: { paymentDate: 'desc' },
        }),
      ]);

      const totalBilled = invoices.reduce((s, i) => s + num(i.totalAmount), 0);
      const totalPaid = payments.reduce((s, p) => s + num(p.amount), 0);
      const totalOutstanding = invoices.reduce((s, i) => s + num(i.outstandingAmount), 0);

      const sheets = [
        {
          name: 'Summary',
          rows: [
            { Field: 'Customer Code', Value: customer.customerCode },
            { Field: 'Legal Name', Value: customer.legalName },
            { Field: 'Customer Type', Value: customer.customerType },
            { Field: 'GSTIN', Value: customer.gstin || 'Unregistered' },
            { Field: 'PAN', Value: customer.pan || '' },
            { Field: 'Contact Person', Value: customer.contactPerson },
            { Field: 'Phone', Value: customer.contactPhone },
            { Field: 'Email', Value: customer.contactEmail || '' },
            { Field: 'Billing Address', Value: `${customer.billingAddress}, ${customer.billingCity}, ${customer.billingState}` },
            { Field: 'Total Deals', Value: deals.length },
            { Field: 'Total DCs', Value: dcs.length },
            { Field: 'Total Inwards', Value: inwards.length },
            { Field: 'Total Invoices', Value: invoices.length },
            { Field: 'Total Billed (INR)', Value: num(totalBilled) },
            { Field: 'Total Paid (INR)', Value: num(totalPaid) },
            { Field: 'Total Outstanding (INR)', Value: num(totalOutstanding) },
          ],
        },
        {
          name: 'Deals',
          rows: deals.map((d) => ({
            'Deal No': d.dealNumber,
            'Start Date': fmtDate(d.rentalStartDate),
            'Status': d.status,
            'PO No': d.poNumber || '',
            'Site': d.siteAddress,
            'Requested Qty': d.items.reduce((s, i) => s + i.requestedQty, 0),
            'Dispatched Qty': d.items.reduce((s, i) => s + i.dispatchedQty, 0),
            'Returned Qty': d.items.reduce((s, i) => s + i.returnedQty, 0),
          })),
        },
        {
          name: 'Delivery Challans',
          rows: dcs.map((dc) => ({
            'DC No': dc.challanNumber,
            'Date': fmtDate(dc.challanDate),
            'Deal No': dc.deal?.dealNumber || '',
            'Site': dc.siteAddress,
            'Vehicle': dc.vehicleNumber,
            'Total Qty': dc.items.reduce((s, i) => s + i.quantity, 0),
            'Ack Status': dc.ackStatus,
          })),
        },
        {
          name: 'Inward Challans',
          rows: inwards.map((ic) => ({
            'Inward No': ic.challanNumber,
            'Date': fmtDate(ic.returnDate),
            'Deal No': ic.deal?.dealNumber || '',
            'Received': ic.items.reduce((s, i) => s + i.receivedQty, 0),
            'Accepted': ic.items.reduce((s, i) => s + i.acceptedQty, 0),
            'Damaged': ic.items.reduce((s, i) => s + i.damagedQty, 0),
            'Missing': ic.items.reduce((s, i) => s + i.missingQty, 0),
          })),
        },
        {
          name: 'Invoices',
          rows: invoices.map((inv) => ({
            'Invoice No': inv.invoiceNumber,
            'Date': fmtDate(inv.invoiceDate),
            'Period': `${fmtDate(inv.billingPeriodStart)} to ${fmtDate(inv.billingPeriodEnd)}`,
            'Days': inv.rentalDays,
            'Taxable (INR)': num(inv.taxableAmount),
            'Tax (INR)': num(inv.totalTaxAmount),
            'Total (INR)': num(inv.totalAmount),
            'Paid (INR)': num(inv.paidAmount),
            'Outstanding (INR)': num(inv.outstandingAmount),
            'Status': inv.status,
          })),
        },
        {
          name: 'Payments',
          rows: payments.map((p) => ({
            'Receipt No': p.paymentNumber,
            'Date': fmtDate(p.paymentDate),
            'Method': p.paymentMethod,
            'UTR / Ref': p.referenceNumber || '',
            'Amount (INR)': num(p.amount),
            'Verification': p.verificationStatus || 'PENDING',
            'Invoices': p.allocations.map((a) => a.invoice?.invoiceNumber || '').filter(Boolean).join(', '),
          })),
        },
      ];

      const safeName = customer.customerCode.replace(/[^a-zA-Z0-9_-]/g, '_');
      return res.json({
        success: true,
        dataset,
        title: `Account Details - ${customer.legalName}`,
        fileName: `account_${safeName}${dateTag}`,
        rowCount: deals.length + dcs.length + inwards.length + invoices.length + payments.length,
        rows: sheets[0].rows,
        sheets,
      });
    }

    throw new AppError(`Unknown export dataset: ${dataset}`, 400);
  } catch (error) {
    next(error);
  }
});
