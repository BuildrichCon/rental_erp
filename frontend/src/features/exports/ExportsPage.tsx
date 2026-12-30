import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  Download,
  FileSpreadsheet,
  Calendar,
  Users,
  Layers,
  TrendingUp,
  BookOpen,
  Package,
  Truck,
  ArrowDownLeft,
  AlertTriangle,
  FileText,
  CreditCard,
  Building2,
  Loader2,
  Filter,
} from 'lucide-react';

interface ExportCardDef {
  id: string;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  category: 'Operations' | 'Logistics' | 'Financials' | 'Accounts';
  dateFilterable: boolean;
  requiresCustomer?: boolean;
}

const EXPORT_CARDS: ExportCardDef[] = [
  { id: 'leads', title: 'Leads & Inquiries', description: 'All captured leads, contact info, PO details, status, and requested items.', icon: Users, category: 'Operations', dateFilterable: true },
  { id: 'deals', title: 'Rental Deals', description: 'Deal lifecycle, sites, consignee, requested/dispatched/returned qty & rates.', icon: Layers, category: 'Operations', dateFilterable: true },
  { id: 'inventory', title: 'Stock & Inventory', description: 'Current available, reserved, rented, damaged, repair & missing stock with rates.', icon: Package, category: 'Logistics', dateFilterable: false },
  { id: 'suppliers', title: 'Suppliers Directory', description: 'Supplier contacts, GSTIN, terms, and available/rented supplier stock.', icon: Building2, category: 'Logistics', dateFilterable: true },
  { id: 'delivery-challans', title: 'Delivery Challans (DC)', description: 'Dispatched DCs, vehicles, drivers, PO refs, ack status & quantities.', icon: Truck, category: 'Logistics', dateFilterable: true },
  { id: 'inward-challans', title: 'Inward Challans', description: 'Return gate-in challans with received, accepted, damaged & missing qty.', icon: ArrowDownLeft, category: 'Logistics', dateFilterable: true },
  { id: 'shortfall', title: 'Shortfall Records', description: 'Unreturned / missing material balances from inward challans & estimated value.', icon: AlertTriangle, category: 'Logistics', dateFilterable: true },
  { id: 'monthly-revenue', title: 'Monthly Revenue', description: 'Month-wise invoice count, taxable value, CGST/SGST/IGST, collected & pending.', icon: TrendingUp, category: 'Financials', dateFilterable: true },
  { id: 'ca-ledger', title: 'CA Ledger Book', description: 'Chronological debit/credit voucher register with running balance for CA audit.', icon: BookOpen, category: 'Financials', dateFilterable: true },
  { id: 'invoices', title: 'Invoices Register', description: 'Tax invoices with periods, days, GST breakup, paid & outstanding balances.', icon: FileText, category: 'Financials', dateFilterable: true },
  { id: 'payments', title: 'Payment Records', description: 'Receipts, bank/UTR refs, proof upload status, verification status & allocations.', icon: CreditCard, category: 'Financials', dateFilterable: true },
  { id: 'customer-account', title: 'Per-Customer Account Details', description: 'Complete multi-sheet Excel workbook (Summary, Deals, DCs, Inwards, Invoices, Payments).', icon: Building2, category: 'Accounts', dateFilterable: true, requiresCustomer: true },
];

function toYmd(d: Date): string {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function downloadCsv(rows: any[], fileName: string) {
  const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Message: 'No records found for selected filters' }]);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadXlsx(res: any, fallbackName: string) {
  const wb = XLSX.utils.book_new();
  if (Array.isArray(res.sheets) && res.sheets.length > 0) {
    for (const s of res.sheets) {
      const sheetRows = Array.isArray(s.rows) && s.rows.length > 0 ? s.rows : [{ Message: 'No records found' }];
      const ws = XLSX.utils.json_to_sheet(sheetRows);
      XLSX.utils.book_append_sheet(wb, ws, String(s.name || 'Sheet').slice(0, 31));
    }
  } else {
    const sheetRows = Array.isArray(res.rows) && res.rows.length > 0 ? res.rows : [{ Message: 'No records found for selected filters' }];
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, String(res.title || 'Report').slice(0, 31));
  }
  XLSX.writeFile(wb, `${res.fileName || fallbackName}.xlsx`);
}

export const ExportsPage: React.FC = () => {
  const { toast } = useToast();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');

  useEffect(() => {
    apiRequest('/customers')
      .then((res) => setCustomers(res.customers || []))
      .catch(() => {});
  }, []);

  const applyPreset = (preset: 'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'FY' | 'LAST_90') => {
    const now = new Date();
    if (preset === 'ALL') {
      setFromDate('');
      setToDate('');
      return;
    }
    if (preset === 'THIS_MONTH') {
      setFromDate(toYmd(new Date(now.getFullYear(), now.getMonth(), 1)));
      setToDate(toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
      return;
    }
    if (preset === 'LAST_MONTH') {
      setFromDate(toYmd(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
      setToDate(toYmd(new Date(now.getFullYear(), now.getMonth(), 0)));
      return;
    }
    if (preset === 'FY') {
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setFromDate(`${fyStartYear}-04-01`);
      setToDate(`${fyStartYear + 1}-03-31`);
      return;
    }
    if (preset === 'LAST_90') {
      const past = new Date(now);
      past.setDate(now.getDate() - 89);
      setFromDate(toYmd(past));
      setToDate(toYmd(now));
    }
  };

  const handleExport = async (card: ExportCardDef, format: 'xlsx' | 'csv') => {
    if (card.requiresCustomer && !customerId) {
      toast.warning('Please select a Customer Account in the filter bar first.');
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      toast.error('From Date cannot be after To Date.');
      return;
    }

    const key = `${card.id}:${format}`;
    setLoadingKey(key);
    try {
      const params = new URLSearchParams();
      if (card.dateFilterable && fromDate) params.set('from', fromDate);
      if (card.dateFilterable && toDate) params.set('to', toDate);
      if (customerId) params.set('customerId', customerId);

      const query = params.toString();
      const res = await apiRequest(`/exports/${card.id}${query ? `?${query}` : ''}`);

      if (format === 'xlsx') {
        downloadXlsx(res, card.id);
      } else {
        downloadCsv(res.rows || [], res.fileName || card.id);
      }

      toast.success(`Exported ${res.title} (${res.rowCount ?? (res.rows?.length || 0)} records) as .${format.toUpperCase()}`);
    } catch (err: any) {
      toast.error(err.message || 'Export failed');
    } finally {
      setLoadingKey(null);
    }
  };

  const visibleCards = activeCategory === 'ALL'
    ? EXPORT_CARDS
    : EXPORT_CARDS.filter((c) => c.category === activeCategory);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Reports & Data Export Center</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Download Excel (.xlsx) and CSV reports across leads, deals, revenue, CA ledger, stock, challans, invoices, payments, and customer accounts.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-600">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
          <span>{EXPORT_CARDS.length} Live Reports Available</span>
        </div>
      </div>

      {/* Filters Card */}
      <div className="crm-card p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span>Export Filters (Custom Date Range & Customer Account)</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'ALL', label: 'All Time' },
              { key: 'THIS_MONTH', label: 'This Month' },
              { key: 'LAST_MONTH', label: 'Last Month' },
              { key: 'FY', label: 'This FY' },
              { key: 'LAST_90', label: 'Last 90 Days' },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyPreset(p.key as any)}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="crm-label flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" />
              <span>From Date</span>
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="crm-control"
            />
          </div>
          <div>
            <label className="crm-label flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" />
              <span>To Date</span>
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="crm-control"
            />
          </div>
          <div>
            <label className="crm-label flex items-center gap-1">
              <Building2 className="w-3 h-3 text-slate-400" />
              <span>Customer Account (optional / for Account Export)</span>
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="crm-control bg-white"
            >
              <option value="">All Customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.legalName} ({c.customerCode})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
        {['ALL', 'Operations', 'Logistics', 'Financials', 'Accounts'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeCategory === cat
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {cat === 'ALL' ? 'All Exports' : cat}
          </button>
        ))}
      </div>

      {/* Export Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {visibleCards.map((card) => {
          const Icon = card.icon;
          const xlsxLoading = loadingKey === `${card.id}:xlsx`;
          const csvLoading = loadingKey === `${card.id}:csv`;
          const disabled = Boolean(loadingKey);

          return (
            <div
              key={card.id}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 leading-tight">{card.title}</h3>
                      <span className="text-[10px] font-medium text-slate-400">{card.category}</span>
                    </div>
                  </div>
                  {card.requiresCustomer && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                      Select Client
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{card.description}</p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleExport(card, 'xlsx')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {xlsxLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleExport(card, 'csv')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {csvLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>CSV</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
