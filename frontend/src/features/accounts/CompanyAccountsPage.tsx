import React, { useEffect, useState, useMemo } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  Building2,
  Search,
  RefreshCw,
  Phone,
  Mail,
  MapPin,
  Package,
  FileCheck2,
  Receipt,
  Eye,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ShieldAlert,
  ChevronRight,
  ArrowRight,
  TrendingUp,
  Download,
  Calendar,
  Plus,
  Upload,
} from 'lucide-react';
import { CustomerAccountModal } from '../customers/CustomerAccountModal';
import { ImportLegacyAccountModal } from './ImportLegacyAccountModal';
import { BulkImportLegacyModal, CSV_TEMPLATE_HEADERS, escapeCsvCell } from './BulkImportLegacyModal';

export const CompanyAccountsPage: React.FC = () => {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'OUTSTANDING' | 'KYC_PENDING'>('ALL');
  
  // Selected account for deep-dive drawer / modal
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [showLegacyImportModal, setShowLegacyImportModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const fetchAccounts = () => {
    setLoading(true);
    apiRequest('/customers')
      .then((res) => {
        setCustomers(res.customers || []);
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load company accounts');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  // Filter accounts
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        c.legalName?.toLowerCase().includes(q) ||
        c.customerCode?.toLowerCase().includes(q) ||
        c.contactPerson?.toLowerCase().includes(q) ||
        c.contactPhone?.toLowerCase().includes(q) ||
        c.billingAddress?.toLowerCase().includes(q) ||
        c.gstin?.toLowerCase().includes(q);

      if (!matchQuery) return false;

      if (statusFilter === 'OUTSTANDING') {
        const outstanding = c.invoices?.reduce((acc: number, inv: any) => acc + Number(inv.outstandingAmount || 0), 0) || 0;
        return outstanding > 0;
      }
      if (statusFilter === 'ACTIVE') {
        return (c.deals?.length || 0) > 0;
      }
      if (statusFilter === 'KYC_PENDING') {
        return !c.isVerified;
      }
      return true;
    });
  }, [customers, searchQuery, statusFilter]);

  const accountsPagination = useClientPagination(filteredCustomers, 10);

  const handleExportCompanyDataCsv = async () => {
    setExportingCsv(true);
    try {
      const [dcRes, inRes] = await Promise.all([
        apiRequest('/delivery-challans'),
        apiRequest('/returns'),
      ]);
      const dcs = dcRes.challans || [];
      const inwards = inRes.inwardChallans || [];
      const custById = new Map<string, any>(customers.map((c) => [c.id, c]));

      const csvRows: string[][] = [CSV_TEMPLATE_HEADERS];

      for (const dc of dcs) {
        const cust = dc.deal?.customer || custById.get(dc.deal?.customerId);
        const dcDate = dc.challanDate ? new Date(dc.challanDate).toISOString().split('T')[0] : '';
        for (const it of dc.items || []) {
          csvRows.push([
            cust?.legalName || '',
            cust?.customerType || 'PROPRIETORSHIP',
            cust?.gstin || '',
            cust?.contactPerson || '',
            cust?.contactPhone || '',
            cust?.billingAddress || '',
            dc.siteAddress || dc.deal?.siteAddress || cust?.shippingAddress || '',
            'DC',
            dc.challanNumber || '',
            dcDate,
            dc.vehicleNumber || '',
            dc.driverName || '',
            it.material?.code || it.material?.name || '',
            String(it.quantity ?? it.dispatchedQty ?? 0),
            '',
          ]);
        }
      }

      for (const ic of inwards) {
        const cust = ic.deal?.customer || custById.get(ic.deal?.customerId);
        const icDate = ic.returnDate ? new Date(ic.returnDate).toISOString().split('T')[0] : '';
        for (const it of ic.items || []) {
          csvRows.push([
            cust?.legalName || '',
            cust?.customerType || 'PROPRIETORSHIP',
            cust?.gstin || '',
            cust?.contactPerson || '',
            cust?.contactPhone || '',
            cust?.billingAddress || '',
            ic.deal?.siteAddress || cust?.shippingAddress || '',
            'INWARD',
            ic.challanNumber || '',
            icDate,
            ic.vehicleNumber || '',
            ic.driverName || '',
            it.material?.code || it.material?.name || '',
            String(it.receivedQty ?? 0),
            '',
          ]);
        }
      }

      if (csvRows.length === 1) {
        // Fallback: export company master rows if no challans exist yet
        for (const cust of customers) {
          csvRows.push([
            cust.legalName || '',
            cust.customerType || 'PROPRIETORSHIP',
            cust.gstin || '',
            cust.contactPerson || '',
            cust.contactPhone || '',
            cust.billingAddress || '',
            cust.shippingAddress || '',
            'DC',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
          ]);
        }
      }

      const csvContent = csvRows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Company_Accounts_Data_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Exported company accounts & challan data to CSV!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to export CSV');
    } finally {
      setExportingCsv(false);
    }
  };

  // Aggregate high-level stats across all company accounts
  const totalCompaniesCount = customers.length;
  const verifiedCompaniesCount = customers.filter((c) => c.isVerified).length;
  const activeRentalCompaniesCount = customers.filter((c) => (c.deals?.length || 0) > 0).length;

  return (
    <div className="space-y-5">
      {/* 1. Header (Quiet neutral chrome) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight">Company accounts</h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
              Master profiles
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Centralized company accounts directory containing active rentals, collected documents, and tax invoices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleExportCompanyDataCsv}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBulkImportModal(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLegacyImportModal(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Old Company / Legacy Data</span>
          </button>
          <button
            type="button"
            onClick={fetchAccounts}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            title="Refresh accounts"
            aria-label="Refresh accounts"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-slate-900' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500 block">Registered companies</span>
          <div className="flex items-baseline space-x-2 mt-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{totalCompaniesCount}</span>
            <span className="text-xs text-slate-500 font-mono">Client master records</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500 block">Active rental partners</span>
          <div className="flex items-baseline space-x-2 mt-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{activeRentalCompaniesCount}</span>
            <span className="text-xs text-slate-500 font-mono">With live deals</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500 block">Statutory KYC compliance</span>
          <div className="flex items-baseline space-x-2 mt-1">
            <span className="text-2xl font-bold text-emerald-700 tabular-nums">{verifiedCompaniesCount}</span>
            <span className="text-xs text-slate-500 font-mono">of {totalCompaniesCount} verified</span>
          </div>
        </div>
      </div>

      {/* 3. Search and Filter Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search company name, code, contact person, phone, GSTIN..."
            className="w-full bg-slate-50 border border-slate-200 rounded-md pl-9 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
            >
              &times;
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1.5 text-xs">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            All companies ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ACTIVE')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              statusFilter === 'ACTIVE'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            With active rentals
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('KYC_PENDING')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              statusFilter === 'KYC_PENDING'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            KYC pending
          </button>
        </div>
      </div>

      {/* 4. Company Accounts Directory Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-4">Account code</th>
                <th className="py-2.5 px-4">Company name</th>
                <th className="py-2.5 px-4">Key contact</th>
                <th className="py-2.5 px-4">Site & billing address</th>
                <th className="py-2.5 px-4 text-center">KYC documents</th>
                <th className="py-2.5 px-4 text-center">Active rentals</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    Loading company accounts directory...
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    No company accounts found matching your query.
                  </td>
                </tr>
              ) : (
                accountsPagination.paginatedItems.map((c) => {
                  const verifiedCount = c.verifiedDocs || c.documents?.filter((d: any) => d.verificationStatus === 'VERIFIED').length || 0;
                  const totalDocs = c.totalDocs || c.documents?.length || 0;
                  const isVerified = c.isVerified;
                  const dealsCount = c.deals?.length || 0;

                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomerId(c.id)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono font-medium text-slate-900">
                        {c.customerCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.legalName}</div>
                        <div className="text-[11px] text-slate-400">
                          {c.customerType?.replace(/_/g, ' ')}
                          {c.gstin && <> &bull; <span className="font-mono text-slate-600">{c.gstin}</span></>}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{c.contactPerson || '—'}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{c.contactPhone}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-500 truncate max-w-xs">
                        {c.billingAddress || 'Pune, Maharashtra'}
                      </td>
                      <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        {isVerified ? (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Pending ({verifiedCount}/{totalDocs || 1})</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {dealsCount} {dealsCount === 1 ? 'deal' : 'deals'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerId(c.id)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                          <span>View account</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={accountsPagination.page}
          limit={accountsPagination.limit}
          total={accountsPagination.total}
          totalPages={accountsPagination.totalPages}
          onPageChange={accountsPagination.setPage}
          onLimitChange={accountsPagination.setLimit}
        />
      </div>

      {/* 5. Centralized Customer Account Drawer / Modal */}
      {selectedCustomerId && (
        <CustomerAccountModal
          isOpen={Boolean(selectedCustomerId)}
          onClose={() => setSelectedCustomerId(null)}
          customerId={selectedCustomerId}
        />
      )}

      {/* 6. Legacy Account & Historical Challans Import Modal */}
      <ImportLegacyAccountModal
        isOpen={showLegacyImportModal}
        onClose={() => setShowLegacyImportModal(false)}
        onSuccess={() => {
          fetchAccounts();
        }}
      />

      {/* 7. Bulk CSV Import Modal */}
      <BulkImportLegacyModal
        isOpen={showBulkImportModal}
        onClose={() => setShowBulkImportModal(false)}
        onSuccess={() => {
          fetchAccounts();
        }}
      />
    </div>
  );
};
