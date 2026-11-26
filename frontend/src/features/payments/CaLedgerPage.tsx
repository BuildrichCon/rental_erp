import React, { useEffect, useState, useMemo } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  BookOpen,
  Download,
  Printer,
  Calendar,
  Filter,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  FileText,
  Search,
  RefreshCw,
  Share2,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

export const CaLedgerPage: React.FC = () => {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [ledgerData, setLedgerData] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [companyInfo, setCompanyInfo] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);

  // Filters
  const [selectedCustomer, setSelectedCustomer] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  useEffect(() => {
    apiRequest('/customers')
      .then((r) => setCustomers(r.customers || []))
      .catch(() => {});
    fetchLedger();
  }, []);

  const fetchLedger = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCustomer && selectedCustomer !== 'ALL') params.append('customerId', selectedCustomer);
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    apiRequest(`/payments/ca-ledger?${params.toString()}`)
      .then((res) => {
        setLedgerData(res.ledger || []);
        setSummary(res.summary || null);
        setCompanyInfo(res.company || null);
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load CA Ledger data.');
      })
      .finally(() => setLoading(false));
  };

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLedger();
  };

  const filteredEntries = useMemo(() => {
    return ledgerData.filter((entry) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        entry.voucherNo?.toLowerCase().includes(q) ||
        entry.customerName?.toLowerCase().includes(q) ||
        entry.particulars?.toLowerCase().includes(q) ||
        entry.refNo?.toLowerCase().includes(q) ||
        entry.customerGstin?.toLowerCase().includes(q);

      const matchType = typeFilter === 'ALL' || entry.type === typeFilter;

      return matchQuery && matchType;
    });
  }, [ledgerData, searchQuery, typeFilter]);

  // Export to standard CSV format suitable for Tally, Excel, and CA audit
  const handleExportCSV = () => {
    if (ledgerData.length === 0) {
      toast.warning('No ledger entries to export');
      return;
    }

    const headers = [
      'Date',
      'Voucher No',
      'Voucher Type',
      'Customer / Party Name',
      'GSTIN',
      'Particulars',
      'Debit (Invoiced/Receivable)',
      'Credit (Received/Paid)',
      'Taxable Value',
      'GST Amount',
      'Running Balance',
      'Dr/Cr',
    ];

    const rows = filteredEntries.map((e) => [
      `"${new Date(e.date).toLocaleDateString('en-GB')}"`,
      `"${e.voucherNo}"`,
      `"${e.type}"`,
      `"${e.customerName || ''}"`,
      `"${e.customerGstin || 'URP'}"`,
      `"${(e.particulars || '').replace(/"/g, '""')}"`,
      e.debit ? Number(e.debit).toFixed(2) : '0.00',
      e.credit ? Number(e.credit).toFixed(2) : '0.00',
      e.taxableAmount ? Number(e.taxableAmount).toFixed(2) : '0.00',
      e.gstAmount ? Number(e.gstAmount).toFixed(2) : '0.00',
      Math.abs(Number(e.runningBalance)).toFixed(2),
      `"${e.balanceType}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [`# CA GENERAL LEDGER & GST STATEMENT - ${companyInfo?.legalName || 'BUILDRICH'}`, headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `CA_Ledger_Statement_${selectedCustomer !== 'ALL' ? 'Customer' : 'All'}_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CA Ledger exported to Excel/CSV successfully!');
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">CA Statement & General Ledger</h1>
            <span className="bg-slate-100 text-slate-700 text-[10px] font-medium px-2 py-0.5 rounded-md border border-slate-200">
              CA & audit ready
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete Credit & Debit Statement of Accounts for Chartered Accountants, Income Tax Audits, & GST Reconciliation.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => window.print()}
            className="crm-btn-ghost flex items-center space-x-1.5 text-xs bg-white border border-slate-200"
            title="Print Official Ledger Statement"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Print Ledger</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="crm-btn-primary flex items-center space-x-1.5 text-xs"
            title="Download CSV for CA (Tally & Excel Compatible)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV / Excel</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="crm-card p-4 no-print space-y-3">
        <form onSubmit={handleApplyFilter} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="crm-label font-semibold text-slate-600 mb-1 block">Customer / Party</label>
            <select
              value={selectedCustomer}
              onChange={(e) => setSelectedCustomer(e.target.value)}
              className="crm-control text-xs bg-slate-50"
            >
              <option value="ALL">All Clients (Consolidated Ledger)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.legalName} {c.gstin ? `(${c.gstin})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="crm-label font-semibold text-slate-600 mb-1 block">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="crm-control text-xs bg-slate-50"
            />
          </div>

          <div>
            <label className="crm-label font-semibold text-slate-600 mb-1 block">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="crm-control text-xs bg-slate-50"
            />
          </div>

          <div className="flex items-end space-x-2">
            <button
              type="submit"
              className="crm-btn-primary text-xs w-full flex items-center justify-center space-x-1"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter Ledger</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCustomer('ALL');
                setStartDate('');
                setEndDate('');
                setSearchQuery('');
                setTypeFilter('ALL');
                setTimeout(() => fetchLedger(), 50);
              }}
              className="crm-btn-ghost text-xs p-2 border border-slate-200"
              title="Reset Filters"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>
        </form>

        {/* Secondary Search & Type Filter */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search voucher, customer name, UTR number..."
              style={{ paddingLeft: '2.25rem' }}
              className="crm-control text-xs !pl-9 bg-slate-50"
            />
          </div>

          <div className="flex items-center space-x-1.5">
            <span className="text-[11px] font-medium text-slate-500">Voucher type:</span>
            {['ALL', 'INVOICE', 'PAYMENT'].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                style={typeFilter === type ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                className={`text-[11px] px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                  typeFilter === type
                    ? 'text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {type === 'ALL' ? 'All entries' : type === 'INVOICE' ? 'Debits (invoices)' : 'Credits (payments)'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* CA Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
          <div className="crm-card p-3.5 border-l-4 border-l-rose-500">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Debits (Dr)</span>
              <ArrowDownRight className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-lg font-black text-slate-900 font-mono mt-1">
              ₹ {Number(summary.totalDebits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">Total Invoiced to Clients</span>
          </div>

          <div className="crm-card p-3.5 border-l-4 border-l-emerald-500">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Credits (Cr)</span>
              <ArrowUpRight className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-lg font-black text-slate-900 font-mono mt-1">
              ₹ {Number(summary.totalCredits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">Collections & Receipts</span>
          </div>

          <div className="crm-card p-3.5 border-l-4 border-l-blue-500">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Net Outstanding</span>
              <ShieldCheck className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-lg font-black text-blue-700 font-mono mt-1">
              ₹ {Math.abs(Number(summary.closingBalance || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
              <span className="text-xs font-bold text-slate-500">{summary.closingType}</span>
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">Current Balance Receivable</span>
          </div>

          <div className="crm-card p-3.5 border-l-4 border-l-indigo-500">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">GST Liability</span>
              <FileText className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="text-lg font-black text-slate-900 font-mono mt-1">
              ₹ {Number(summary.totalGstCollected || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">Taxable: ₹ {Number(summary.totalTaxableValue || 0).toLocaleString('en-IN')}</span>
          </div>
        </div>
      )}

      {/* Official Print Header & Summary for CA (Visible on Print) */}
      <div className="hidden print:block mb-4 border-b-2 border-slate-900 pb-3">
        <div className="flex justify-between items-start">
          <div className="flex items-center space-x-3">
            {companyInfo?.logoUrl || companyInfo?.iconUrl ? (
              <img
                src={companyInfo.logoUrl || companyInfo.iconUrl}
                alt="Company Logo"
                className="h-12 max-w-[140px] object-contain rounded border border-slate-300 p-1 bg-white"
              />
            ) : null}
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xl font-black uppercase text-slate-900 tracking-tight">
                  {companyInfo?.legalName || 'BUILDRICH SCAFFOLDING'}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 border border-slate-900 rounded">
                  ENTERPRISE ERP
                </span>
              </div>
              <p className="text-[10px] text-slate-700 max-w-lg mt-0.5">{companyInfo?.address}</p>
              <div className="text-[10px] font-mono mt-1 font-bold text-slate-800 space-x-3">
                <span>GSTIN: {companyInfo?.gstin}</span>
                {companyInfo?.phone && <span>Mob: {companyInfo.phone}</span>}
                {companyInfo?.email && <span>Email: {companyInfo.email}</span>}
              </div>
            </div>
          </div>

          <div className="text-right border border-slate-300 rounded p-2 bg-slate-50 text-[10px]">
            <div className="font-bold text-slate-900 uppercase">Bank Account Details (For Audits)</div>
            {companyInfo?.bankName && <div className="font-semibold text-slate-800">{companyInfo.bankName}</div>}
            {companyInfo?.bankAccountNumber && (
              <div className="font-mono">A/C No: {companyInfo.bankAccountNumber}</div>
            )}
            {companyInfo?.bankIfscCode && (
              <div className="font-mono">IFSC: {companyInfo.bankIfscCode}</div>
            )}
            {companyInfo?.bankBranch && <div>Branch: {companyInfo.bankBranch}</div>}
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-300 flex justify-between items-center text-[10px]">
          <div>
            <span className="font-black uppercase tracking-wider text-slate-900 text-xs">
              OFFICIAL GENERAL LEDGER & STATEMENT OF ACCOUNTS (CA & TAX AUDIT)
            </span>
            <div className="text-slate-600 mt-0.5">
              Party / Scope:{' '}
              <strong className="text-slate-900">
                {selectedCustomer !== 'ALL'
                  ? customers.find((c) => c.id === selectedCustomer)?.legalName || 'Selected Party'
                  : 'Consolidated General Ledger (All Parties)'}
              </strong>
            </div>
          </div>
          <div className="text-right text-slate-700 font-mono">
            <div>
              Period: {startDate ? new Date(startDate).toLocaleDateString('en-GB') : 'Inception'} to{' '}
              {endDate ? new Date(endDate).toLocaleDateString('en-GB') : 'Present'}
            </div>
            <div className="text-[9px] text-slate-500">
              Generated: {new Date().toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Print Summary Metrics Bar */}
        {summary && (
          <div className="mt-2.5 grid grid-cols-4 gap-2 text-center border border-slate-300 bg-slate-50 p-2 rounded text-[10px]">
            <div>
              <span className="text-slate-500 uppercase font-bold block text-[9px]">Total Debits (Invoiced)</span>
              <strong className="font-mono text-slate-900 text-xs">
                ₹ {Number(summary.totalDebits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-bold block text-[9px]">Total Credits (Received)</span>
              <strong className="font-mono text-slate-900 text-xs">
                ₹ {Number(summary.totalCredits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-bold block text-[9px]">Net Outstanding Balance</span>
              <strong className="font-mono text-slate-900 text-xs">
                ₹ {Math.abs(Number(summary.closingBalance || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
                {summary.closingType}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-bold block text-[9px]">Total GST Billed</span>
              <strong className="font-mono text-slate-900 text-xs">
                ₹ {Number(summary.totalGstCollected || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* General Ledger Table */}
      <div className="crm-card overflow-hidden print:overflow-visible print:border-none print:shadow-none print:p-0 shadow-xs">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left text-xs border-collapse print:text-[10px] print:w-full">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase text-[10px] tracking-wider print:bg-slate-100 print:text-[9px]">
                <th className="p-3 print:py-1.5 print:px-1.5 w-24 print:w-auto">Date</th>
                <th className="p-3 print:py-1.5 print:px-1.5 w-32 print:w-auto">Voucher No</th>
                <th className="p-3 print:py-1.5 print:px-1.5 w-28 print:w-auto">Type</th>
                <th className="p-3 print:py-1.5 print:px-1.5">Party Name / GSTIN</th>
                <th className="p-3 print:py-1.5 print:px-1.5">Particulars / Bank Reference</th>
                <th className="p-3 print:py-1.5 print:px-1.5 text-right w-28 print:w-auto text-rose-700">Debit (Dr) ₹</th>
                <th className="p-3 print:py-1.5 print:px-1.5 text-right w-28 print:w-auto text-emerald-700">Credit (Cr) ₹</th>
                <th className="p-3 print:py-1.5 print:px-1.5 text-right w-32 print:w-auto">Balance ₹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white print:divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                    Compiling CA Ledger & Statement...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    <BookOpen className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No financial ledger transactions found for the selected period.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70 transition-colors print:hover:bg-transparent">
                    {/* Date */}
                    <td className="p-3 print:py-1.5 print:px-1.5 font-mono text-[11px] print:text-[9.5px] text-slate-600 whitespace-nowrap">
                      {new Date(e.date).toLocaleDateString('en-GB')}
                    </td>

                    {/* Voucher No */}
                    <td className="p-3 print:py-1.5 print:px-1.5 font-mono font-bold text-slate-900 whitespace-nowrap print:text-[9.5px]">
                      {e.voucherNo}
                    </td>

                    {/* Type */}
                    <td className="p-3 print:py-1.5 print:px-1.5 whitespace-nowrap">
                      {e.type === 'INVOICE' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] print:text-[8.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          Sales Invoice
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] print:text-[8.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Receipt / Pmt
                        </span>
                      )}
                    </td>

                    {/* Party */}
                    <td className="p-3 print:py-1.5 print:px-1.5">
                      <div className="font-bold text-slate-900 text-xs print:text-[9.5px]">{e.customerName}</div>
                      <div className="text-[10px] print:text-[8.5px] text-slate-500 font-mono">
                        {e.customerGstin ? `GSTIN: ${e.customerGstin}` : 'Unregistered Party'}
                      </div>
                    </td>

                    {/* Particulars */}
                    <td className="p-3 print:py-1.5 print:px-1.5 text-slate-600 print:text-[9px]">
                      <div className="font-medium text-slate-800">{e.particulars}</div>
                      {e.paymentMode && (
                        <div className="text-[10px] print:text-[8.5px] text-slate-500 font-mono mt-0.5">
                          Mode: {e.paymentMode} {e.refNo ? `| UTR: ${e.refNo}` : ''}
                        </div>
                      )}
                    </td>

                    {/* Debit */}
                    <td className="p-3 print:py-1.5 print:px-1.5 text-right font-mono font-bold text-rose-700 whitespace-nowrap print:text-[9.5px]">
                      {e.debit > 0 ? `₹ ${Number(e.debit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                    </td>

                    {/* Credit */}
                    <td className="p-3 print:py-1.5 print:px-1.5 text-right font-mono font-bold text-emerald-700 whitespace-nowrap print:text-[9.5px]">
                      {e.credit > 0 ? `₹ ${Number(e.credit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                    </td>

                    {/* Running Balance */}
                    <td className="p-3 print:py-1.5 print:px-1.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap print:text-[9.5px]">
                      ₹ {Math.abs(Number(e.runningBalance)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
                      <span className={`text-[10px] print:text-[8.5px] ${e.balanceType === 'Dr' ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {e.balanceType}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {/* Table Footer Totals */}
            {summary && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-xs print:text-[9.5px]">
                <tr>
                  <td colSpan={5} className="p-3 print:py-1.5 print:px-1.5 text-right text-slate-800 uppercase tracking-wider font-extrabold">
                    Total Statement Summary:
                  </td>
                  <td className="p-3 print:py-1.5 print:px-1.5 text-right font-mono text-rose-800 font-black whitespace-nowrap">
                    ₹ {Number(summary.totalDebits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-3 print:py-1.5 print:px-1.5 text-right font-mono text-emerald-800 font-black whitespace-nowrap">
                    ₹ {Number(summary.totalCredits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-3 print:py-1.5 print:px-1.5 text-right font-mono text-blue-900 font-black whitespace-nowrap">
                    ₹ {Math.abs(Number(summary.closingBalance || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
                    <span>{summary.closingType}</span>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500 no-print">
          <div>
            Showing <strong className="text-slate-700">{filteredEntries.length}</strong> transactions
          </div>
          <div className="text-[11px] text-slate-400">
            Format complies with standard Indian Chart of Accounts (Dr: Invoice Receivables, Cr: Payment Receipts).
          </div>
        </div>

        {/* Official CA Certification Footer (Visible on Print/PDF) */}
        <div className="hidden print:block p-4 mt-6 border-t-2 border-slate-800 text-[10px]">
          <div className="grid grid-cols-2 gap-8 pt-4">
            <div>
              <div className="font-bold text-slate-900 uppercase">AUDIT DECLARATION:</div>
              <p className="text-slate-600 mt-0.5 leading-relaxed">
                We hereby certify that this General Ledger Statement reflects a true and fair record of all rental invoicing debits,
                credit payments, bank receipts, and GST liabilities as recorded in the company's books of account for the specified period.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-center">
              <div className="pt-8 border-t border-dashed border-slate-400">
                <span className="font-bold text-slate-800 block">Authorized Accounts Officer</span>
                <span className="text-[9px] text-slate-500">Prepared & Reconciled By</span>
              </div>
              <div className="pt-8 border-t border-dashed border-slate-400">
                <span className="font-bold text-slate-800 block">Chartered Accountant / Auditor</span>
                <span className="text-[9px] text-slate-500">Sign & Membership Stamp</span>
              </div>
            </div>
          </div>
          <div className="text-center text-[9px] text-slate-400 mt-4 border-t border-slate-200 pt-2 font-mono">
            {companyInfo?.legalName} • GSTIN: {companyInfo?.gstin} • Scaffolding Rental ERP System Generated Audit Report
          </div>
        </div>
      </div>
    </div>
  );
};
