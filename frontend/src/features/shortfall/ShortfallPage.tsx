import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PaginationBar } from '../../components/PaginationBar';
import { ExportDataButton } from '../../components/ExportDataButton';
import { TableSkeletonRows } from '../../components/Skeleton';
import { useClientPagination } from '../../hooks/useClientPagination';
import { ShortfallBillingModal } from '../customers/ShortfallBillingModal';
import { CustomerAccountModal } from '../customers/CustomerAccountModal';
import { BulkImportShortfallModal } from './BulkImportShortfallModal';
import {
  AlertTriangle,
  Search,
  RefreshCw,
  Download,
  Upload,
  FileText,
  CheckCircle2,
  Building2,
  Receipt,
  Printer,
  X,
} from 'lucide-react';

export const ShortfallPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const canManageBilling = user?.role === 'ADMIN' || user?.role === 'ACCOUNTS';
  const canBulkImport = user?.role === 'ADMIN' || user?.role === 'ACCOUNTS' || user?.role === 'STORE';

  const [shortfalls, setShortfalls] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalDeals: 0,
    totalBalanceUnits: 0,
    pendingCount: 0,
    proformaCount: 0,
    finalizedCount: 0,
    totalEstimatedValue: 0,
    totalUnbilledValue: 0,
    totalProformaValue: 0,
    totalBilledValue: 0,
    totalPaidValue: 0,
    totalOutstandingValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING_BALANCE' | 'PROFORMA' | 'FINALIZED'>('ALL');

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [shortfallModal, setShortfallModal] = useState<{
    customerId: string;
    deal: any;
    balanceItems: any[];
    existingProforma?: any | null;
  } | null>(null);

  const fetchShortfalls = () => {
    setLoading(true);
    apiRequest('/billing/shortfalls')
      .then((res) => {
        setShortfalls(res.shortfalls || []);
        if (res.summary) setSummary(res.summary);
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load shortfall records');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchShortfalls();
  }, []);

  const filteredShortfalls = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return shortfalls.filter((row) => {
      const matchStatus = statusFilter === 'ALL' || row.status === statusFilter;
      if (!matchStatus) return false;
      if (!q) return true;
      const itemsText = (row.items || []).map((i: any) => i.materialName).join(' ').toLowerCase();
      return (
        row.customer?.legalName?.toLowerCase().includes(q) ||
        row.customer?.customerCode?.toLowerCase().includes(q) ||
        row.deal?.dealNumber?.toLowerCase().includes(q) ||
        row.dcRef?.toLowerCase().includes(q) ||
        row.leadRef?.toLowerCase().includes(q) ||
        row.rentalInvRef?.toLowerCase().includes(q) ||
        row.existingProforma?.invoiceNumber?.toLowerCase().includes(q) ||
        row.existingFinal?.invoiceNumber?.toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [shortfalls, searchQuery, statusFilter]);

  const pagination = useClientPagination(filteredShortfalls, 10);

  const handleExportCsv = () => {
    if (filteredShortfalls.length === 0) {
      toast.warning('No shortfall records to export.');
      return;
    }
    const headers = [
      'Company Name',
      'Account Code',
      'Deal No',
      'Lead No',
      'DC Challan No',
      'Site Address',
      'Rental Invoices',
      'Status',
      'Billing Status',
      'Shortfall Items',
      'Total Units',
      'Estimated/Billed Value (INR)',
      'Final Billed (INR)',
      'Paid (INR)',
      'Outstanding (INR)',
      'Proforma Invoice',
      'Final Invoice',
    ];
    const escape = (v: any) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filteredShortfalls.map((r) => [
      r.customer?.legalName || '',
      r.customer?.customerCode || '',
      r.deal?.dealNumber || '',
      r.leadRef || '',
      r.dcRef || '',
      r.deal?.siteAddress || '',
      r.rentalInvRef || '',
      r.status,
      r.billingStatus || '',
      (r.items || []).map((it: any) => `${it.materialName} (${it.balanceQty} ${it.uom})`).join('; '),
      r.balanceUnits,
      r.estimatedValue,
      r.billedAmount || 0,
      r.paidAmount || 0,
      r.outstandingAmount || 0,
      r.existingProforma?.invoiceNumber || '',
      r.existingFinal?.invoiceNumber || '',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Shortfall_Report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderStatusBadge = (row: any) => {
    if (row.billingStatus === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
          <CheckCircle2 className="w-3 h-3" />
          <span>Paid</span>
        </span>
      );
    }
    if (row.billingStatus === 'PARTIALLY_PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
          <Receipt className="w-3 h-3" />
          <span>Part Paid</span>
        </span>
      );
    }
    if (row.status === 'FINALIZED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" />
          <span>Final Billed</span>
        </span>
      );
    }
    if (row.status === 'PROFORMA') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <FileText className="w-3 h-3" />
          <span>Proforma Draft</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <AlertTriangle className="w-3 h-3" />
        <span>{row.allDcsInwarded ? 'Ready to Bill' : 'Unbilled'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Shortfall &amp; Balance Stock</h1>
            <span className="text-xs font-mono font-medium text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200">
              F&amp;F Settlement
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Centralized view of all balance / missing stock, linked DCs &amp; invoices, shortfall proformas, and bulk Excel/CSV import
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchShortfalls}
            className="crm-btn-ghost text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <ExportDataButton dataset="shortfall" label="Export Excel/CSV" />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {canBulkImport && (
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="crm-btn-primary text-xs inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Bulk Import Shortfall</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="crm-card p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Shortfall Cases</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.totalDeals}</div>
          <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">{summary.totalBalanceUnits} total units</div>
        </div>
        <div className="crm-card p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Unbilled Shortfall</div>
          <div className="text-lg font-bold text-rose-700 mt-1 tabular-nums">
            ₹ {summary.totalUnbilledValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{summary.pendingCount} pending case(s)</div>
        </div>
        <div className="crm-card p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Proforma (Draft)</div>
          <div className="text-lg font-bold text-amber-700 mt-1 tabular-nums">
            ₹ {summary.totalProformaValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{summary.proformaCount} draft proforma(s)</div>
        </div>
        <div className="crm-card p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Final Billed</div>
          <div className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">
            ₹ {summary.totalBilledValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{summary.finalizedCount} tax invoice(s)</div>
        </div>
        <div className="crm-card p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Collected / Due</div>
          <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            ₹ {summary.totalPaidValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-rose-600 mt-0.5 tabular-nums">
            Due: ₹ {summary.totalOutstandingValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="crm-card p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search company, deal, DC no, lead, invoice, material..."
            style={{ paddingLeft: '2.25rem' }}
            className="crm-control !pl-9 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          {[
            { key: 'ALL', label: `All (${summary.totalDeals})` },
            { key: 'PENDING_BALANCE', label: `Pending (${summary.pendingCount})` },
            { key: 'PROFORMA', label: `Proforma (${summary.proformaCount})` },
            { key: 'FINALIZED', label: `Finalized (${summary.finalizedCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key as any)}
              style={statusFilter === tab.key ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                statusFilter === tab.key
                  ? 'text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Shortfall Ledger Table */}
      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[980px] border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">Company / Account</th>
                <th className="py-3 px-3">Deal / Lead</th>
                <th className="py-3 px-3">DC Challan &amp; Site</th>
                <th className="py-3 px-3">Rental Invoices</th>
                <th className="py-3 px-3">Shortfall / Balance Stock</th>
                <th className="py-3 px-3 text-right">Est. / Total (₹)</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <TableSkeletonRows rows={6} cols={8} />
              ) : filteredShortfalls.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-slate-400">
                    No shortfall or balance stock records match your filter.
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((row) => (
                  <tr key={row.dealId} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.customer?.legalName}</div>
                      <div className="text-[10px] font-mono text-slate-500">{row.customer?.customerCode}</div>
                      {row.customer?.contactPhone && (
                        <div className="text-[10px] text-slate-500">{row.customer.contactPhone}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">
                      <div className="font-bold text-slate-900">{row.deal?.dealNumber}</div>
                      <div className="text-[10px] text-slate-500">Lead: {row.leadRef}</div>
                    </td>
                    <td className="py-3 px-3 text-[11px]">
                      <div className="font-mono font-medium text-slate-800">{row.dcRef}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[180px]" title={row.deal?.siteAddress}>
                        {row.deal?.siteAddress || row.deal?.siteCity || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[10px] text-slate-700">
                      <div>{row.rentalInvRef}</div>
                      {row.existingProforma && (
                        <div className="text-amber-700 font-semibold mt-0.5">PI: {row.existingProforma.invoiceNumber}</div>
                      )}
                      {row.existingFinal && (
                        <div className="text-emerald-700 font-semibold mt-0.5">Final: {row.existingFinal.invoiceNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="space-y-1 max-w-[260px]">
                        {(row.existingFinal?.items || row.existingProforma?.items || row.items || []).map(
                          (it: any, idx: number) => (
                            <div
                              key={it.id || it.materialId || idx}
                              className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 px-2 py-0.5 rounded border border-slate-200/80"
                            >
                              <span className="truncate font-medium text-slate-800">
                                {it.materialName || it.description}
                              </span>
                              <span className="font-mono font-bold text-rose-700 shrink-0">
                                {it.balanceQty ?? it.quantity} {it.uom || 'Nos'}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                      <div className="font-bold text-slate-900">
                        ₹ {Number(row.estimatedValue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      {row.status === 'FINALIZED' && (
                        <div className="text-[10px] mt-0.5 space-y-0.5">
                          <div className="text-emerald-700">
                            Paid: ₹ {Number(row.paidAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </div>
                          {Number(row.outstandingAmount || 0) > 0.01 && (
                            <div className="text-rose-600">
                              Due: ₹ {Number(row.outstandingAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                          )}
                        </div>
                      )}
                      {row.status === 'PROFORMA' && (
                        <div className="text-[10px] text-amber-700 mt-0.5">Draft Proforma</div>
                      )}
                      {row.status === 'PENDING_BALANCE' && (
                        <div className="text-[10px] text-slate-500 mt-0.5">Est. (Unbilled)</div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">{renderStatusBadge(row)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex flex-col items-end gap-1.5">
                        {canManageBilling && row.status === 'PROFORMA' && (
                          <button
                            type="button"
                            onClick={() =>
                              setShortfallModal({
                                customerId: row.customer.id,
                                deal: row.deal,
                                balanceItems: row.items.map((it: any) => ({
                                  materialId: it.materialId,
                                  materialName: it.materialName,
                                  uom: it.uom,
                                  quantity: it.balanceQty,
                                  rate: it.replacementRate,
                                  rentalPeriodNotes: it.rentalPeriodNotes,
                                })),
                                existingProforma: row.existingProforma,
                              })
                            }
                            className="px-2.5 py-1 text-[11px] font-semibold rounded bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
                          >
                            Edit / Finalize
                          </button>
                        )}
                        {canManageBilling && row.status === 'PENDING_BALANCE' && (
                          <button
                            type="button"
                            onClick={() =>
                              setShortfallModal({
                                customerId: row.customer.id,
                                deal: row.deal,
                                balanceItems: row.items.map((it: any) => ({
                                  materialId: it.materialId,
                                  materialName: it.materialName,
                                  uom: it.uom,
                                  quantity: it.balanceQty,
                                  rate: it.replacementRate,
                                  rentalPeriodNotes: it.rentalPeriodNotes,
                                })),
                                existingProforma: null,
                              })
                            }
                            className="px-2.5 py-1 text-[11px] font-semibold rounded bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                          >
                            Bill Shortfall
                          </button>
                        )}
                        <div className="flex items-center gap-1">
                          {(row.existingFinal || row.existingProforma) && (
                            <a
                              href={`/invoice-view/${(row.existingFinal || row.existingProforma).id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-0.5 text-[10px] font-medium rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>{row.existingFinal ? 'Print Bill' : 'Print PI'}</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerId(row.customer.id)}
                            className="px-2 py-0.5 text-[10px] font-medium rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Building2 className="w-3 h-3" />
                            <span>Account</span>
                          </button>
                          {(row.existingProforma || row.existingFinal) && (
                            <button
                              type="button"
                              onClick={() => navigate('/invoices')}
                              className="px-2 py-0.5 text-[10px] font-medium rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>Invoices</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={pagination.page}
          limit={pagination.limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={pagination.setPage}
          onLimitChange={pagination.setLimit}
        />
      </div>

      {/* Bulk Shortfall Import Modal */}
      {showBulkModal && (
        <BulkImportShortfallModal
          isOpen={showBulkModal}
          onClose={() => setShowBulkModal(false)}
          onSuccess={fetchShortfalls}
        />
      )}

      {/* Shortfall Proforma / Finalize Billing Modal */}
      {shortfallModal && (
        <ShortfallBillingModal
          isOpen={Boolean(shortfallModal)}
          onClose={() => setShortfallModal(null)}
          onSuccess={() => {
            setShortfallModal(null);
            fetchShortfalls();
          }}
          customerId={shortfallModal.customerId}
          deal={shortfallModal.deal}
          balanceItems={shortfallModal.balanceItems}
          existingProforma={shortfallModal.existingProforma}
        />
      )}

      {/* Company Account Modal */}
      {selectedCustomerId && (
        <CustomerAccountModal
          isOpen={Boolean(selectedCustomerId)}
          onClose={() => setSelectedCustomerId(null)}
          customerId={selectedCustomerId}
        />
      )}
    </div>
  );
};
