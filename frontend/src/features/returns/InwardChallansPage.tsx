import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { ExportDataButton } from '../../components/ExportDataButton';
import {
  ArrowDownLeft,
  Printer,
  Eye,
  AlertOctagon,
  CheckCircle2,
  Search,
  X,
  Truck,
  RotateCcw,
  Plus,
  FileText,
  Clock,
  Layers,
  Wrench,
  AlertTriangle,
  Building2,
  Receipt,
  ArrowRight,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { resolveTemplateSettings } from '../../lib/templateSettings';
import { CreateInwardChallanModal } from './CreateInwardChallanModal';
import { QuarantineStockAdjustmentModal } from '../inventory/QuarantineStockAdjustmentModal';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';

export const InwardChallansPage: React.FC = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Active Main Tab: Returns History vs Ongoing Rentals & Inspection Hub
  const [activeTab, setActiveTab] = useState<'RETURNS' | 'ONGOING_RENTALS' | 'QUARANTINE_ADJUSTMENT'>('RETURNS');

  const [inwardChallans, setInwardChallans] = useState<any[]>([]);
  const [selectedInward, setSelectedInward] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [preSelectedDealId, setPreSelectedDealId] = useState<string | undefined>(undefined);

  // Quarantine & Ongoing Rentals Data
  const [ongoingDeals, setOngoingDeals] = useState<any[]>([]);
  const [quarantineBalances, setQuarantineBalances] = useState<any[]>([]);
  const [damageAssessments, setDamageAssessments] = useState<any[]>([]);
  const [quarantineModalMaterial, setQuarantineModalMaterial] = useState<any | null>(null);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setShowCreateModal(true);
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACCEPTED' | 'ISSUES'>('ALL');

  useEffect(() => {
    fetchInward();
    fetchQuarantineSummary();
  }, []);

  const fetchInward = () => {
    setLoading(true);
    apiRequest('/returns')
      .then((res) => setInwardChallans(res.inwardChallans || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load inward challans');
      })
      .finally(() => setLoading(false));
  };

  const fetchQuarantineSummary = () => {
    apiRequest('/inventory/quarantine-summary')
      .then((res) => {
        setOngoingDeals(res.activeDealsWithRentedMaterial || []);
        setQuarantineBalances(res.quarantineBalances || []);
        setDamageAssessments(res.damageAssessments || []);
      })
      .catch((err) => console.error('Failed to load quarantine summary:', err));
  };

  const openPreview = (inwardId: string) => {
    apiRequest(`/returns/${inwardId}`)
      .then((res) => setSelectedInward(res.inwardChallan))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load inward challan preview');
      });
  };

  const filteredInwards = useMemo(() => {
    return inwardChallans.filter((ic) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        ic.challanNumber?.toLowerCase().includes(q) ||
        ic.deal?.customer?.legalName?.toLowerCase().includes(q) ||
        ic.deal?.siteAddress?.toLowerCase().includes(q) ||
        ic.vehicleNumber?.toLowerCase().includes(q) ||
        ic.driverName?.toLowerCase().includes(q);

      const hasDamages = ic.items?.some((i: any) => (i.damagedQty || 0) > 0 || (i.missingQty || 0) > 0);
      const matchStatus =
        filterStatus === 'ALL' ||
        (filterStatus === 'ACCEPTED' && !hasDamages) ||
        (filterStatus === 'ISSUES' && hasDamages);

      return matchSearch && matchStatus;
    });
  }, [inwardChallans, searchQuery, filterStatus]);

  const inwardsPagination = useClientPagination(filteredInwards, 10);

  const stats = useMemo(() => {
    let totalItems = 0;
    let totalDamages = 0;
    let totalMissing = 0;
    for (const ic of inwardChallans) {
      for (const item of ic.items || []) {
        totalItems += item.receivedQty || 0;
        totalDamages += item.damagedQty || 0;
        totalMissing += item.missingQty || 0;
      }
    }
    return { totalItems, totalDamages, totalMissing };
  }, [inwardChallans]);

  // Total ongoing items rented out across all active deals
  const totalRentedOutItems = useMemo(() => {
    return ongoingDeals.reduce((sum, d) => {
      const dealRented = (d.items || []).reduce(
        (acc: number, item: any) => acc + Math.max(0, (item.dispatchedQty || 0) - (item.returnedQty || 0)),
        0
      );
      return sum + dealRented;
    }, 0);
  }, [ongoingDeals]);

  // Total centralized actionable balance stock (bent/damaged + under repair + missing/balance)
  const totalBentDamagedYard = useMemo(() => {
    return quarantineBalances.reduce(
      (sum, b) => sum + (b.damagedQty || 0) + (b.underRepairQty || 0) + (b.missingQty || 0),
      0
    );
  }, [quarantineBalances]);

  const quarantineTotals = useMemo(() => {
    return quarantineBalances.reduce(
      (acc, b) => {
        acc.damaged += b.damagedQty || 0;
        acc.underRepair += b.underRepairQty || 0;
        acc.missing += b.missingQty || 0;
        return acc;
      },
      { damaged: 0, underRepair: 0, missing: 0 }
    );
  }, [quarantineBalances]);

  const [balanceFilter, setBalanceFilter] = useState<'ALL' | 'DAMAGED' | 'REPAIR' | 'MISSING'>('ALL');
  const [balanceSearch, setBalanceSearch] = useState('');

  const filteredQuarantineBalances = useMemo(() => {
    const q = balanceSearch.toLowerCase().trim();
    return quarantineBalances.filter((b) => {
      if (balanceFilter === 'DAMAGED' && !(b.damagedQty > 0)) return false;
      if (balanceFilter === 'REPAIR' && !(b.underRepairQty > 0)) return false;
      if (balanceFilter === 'MISSING' && !(b.missingQty > 0)) return false;
      if (!q) return true;
      const sourcesText = (b.sources || [])
        .map((s: any) => `${s.customerName} ${s.dealNumber} ${s.inwardChallanNumber} ${s.dcRef}`)
        .join(' ')
        .toLowerCase();
      return (
        b.material?.code?.toLowerCase().includes(q) ||
        b.material?.name?.toLowerCase().includes(q) ||
        sourcesText.includes(q)
      );
    });
  }, [quarantineBalances, balanceFilter, balanceSearch]);

  const quarantinePagination = useClientPagination(filteredQuarantineBalances, 10);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Inward Challans & Material Returns</h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Gate-in inspection & returns
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Track active rentals on site, record physical returns, inspect for bend/damage/loss, and restore repaired stock.
          </p>
        </div>
        <div className="shrink-0 flex items-center space-x-2">
          <ExportDataButton dataset="inward-challans" label="Export Inwards" />
          <button
            type="button"
            onClick={() => {
              setPreSelectedDealId(undefined);
              setShowCreateModal(true);
            }}
            className="crm-btn-primary flex items-center space-x-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record inward return</span>
          </button>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="border-b border-slate-200 flex items-center space-x-1 text-xs no-print">
        <button
          type="button"
          onClick={() => setActiveTab('RETURNS')}
          className={`px-4 py-2 font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
            activeTab === 'RETURNS'
              ? 'border-slate-900 text-slate-900 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Inward returns history ({inwardChallans.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ONGOING_RENTALS')}
          className={`px-4 py-2 font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
            activeTab === 'ONGOING_RENTALS'
              ? 'border-slate-900 text-slate-900 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-blue-600" />
          <span>Ongoing rentals & billing ({ongoingDeals.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('QUARANTINE_ADJUSTMENT')}
          className={`px-4 py-2 font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
            activeTab === 'QUARANTINE_ADJUSTMENT'
              ? 'border-slate-900 text-slate-900 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
          }`}
        >
          <Wrench className="w-3.5 h-3.5 text-amber-600" />
          <span>Centralized balance stock ({totalBentDamagedYard} Nos)</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 no-print">
        <div className="crm-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Total inward returns
            </div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {inwardChallans.length}
            </div>
            <div className="text-[11px] text-slate-500">
              Completed inspections
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center border border-slate-200">
            <RotateCcw className="w-4 h-4" />
          </div>
        </div>

        <div className="crm-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Active on-site rentals
            </div>
            <div className="text-xl font-bold text-blue-700 tabular-nums mt-0.5">
              {totalRentedOutItems.toLocaleString()} <span className="text-xs font-normal text-slate-500">Nos</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Across {ongoingDeals.length} ongoing deals
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="crm-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Received into yard
            </div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {stats.totalItems.toLocaleString()} <span className="text-xs font-normal text-slate-500">Nos</span>
            </div>
            <div className="text-[11px] text-emerald-700 font-medium">
              Good stock restored
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="crm-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Bent, damaged & loss
            </div>
            <div className="text-xl font-bold text-amber-800 tabular-nums mt-0.5">
              {totalBentDamagedYard} <span className="text-xs font-normal text-slate-500">Nos</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {quarantineTotals.damaged} Dmg &bull; {quarantineTotals.underRepair} Repr &bull; {quarantineTotals.missing} Bal
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
            <Wrench className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* TAB 1: INWARD RETURNS HISTORY */}
      {activeTab === 'RETURNS' && (
        <div className="space-y-4 no-print">
          {/* Filter & Search Toolbar */}
          <div className="crm-card p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 no-print">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by challan no, customer, vehicle, or driver..."
                className="crm-control pl-9 text-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center space-x-1 text-xs">
              <button
                onClick={() => setFilterStatus('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  filterStatus === 'ALL'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All returns ({inwardChallans.length})
              </button>
              <button
                onClick={() => setFilterStatus('ACCEPTED')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  filterStatus === 'ACCEPTED'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All accepted
              </button>
              <button
                onClick={() => setFilterStatus('ISSUES')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  filterStatus === 'ISSUES'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Damaged / balance
              </button>
            </div>
          </div>

          {/* Inward Table */}
          <div className="crm-card overflow-hidden no-print">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Inward no</th>
                  <th className="py-3 px-4">Return date</th>
                  <th className="py-3 px-4">Customer & site</th>
                  <th className="py-3 px-4">Vehicle / driver</th>
                  <th className="py-3 px-4">Returned qty</th>
                  <th className="py-3 px-4">Inspection status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {inwardsPagination.paginatedItems.map((ic) => {
                  const totalReceived = ic.items?.reduce((s: number, i: any) => s + (i.receivedQty || 0), 0) || 0;
                  const totalDamaged = ic.items?.reduce((s: number, i: any) => s + (i.damagedQty || 0), 0) || 0;
                  const totalMissing = ic.items?.reduce((s: number, i: any) => s + (i.missingQty || 0), 0) || 0;

                  return (
                    <tr key={ic.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{ic.challanNumber}</td>
                      <td className="py-3 px-4 text-slate-500">{new Date(ic.returnDate).toLocaleDateString('en-GB')}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{ic.deal?.customer?.legalName}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-xs">{ic.deal?.siteAddress}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded text-[11px] font-medium border border-slate-200">
                          {ic.vehicleNumber}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-0.5">{ic.driverName}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 tabular-nums">{totalReceived} Nos</td>
                      <td className="py-3 px-4">
                        {totalDamaged > 0 || totalMissing > 0 ? (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            <AlertOctagon className="w-3 h-3 text-amber-600" />
                            <span>{totalDamaged} damaged / {totalMissing} balance</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>All accepted</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openPreview(ic.id)}
                          className="crm-btn-ghost text-xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View / print</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredInwards.length === 0 && !loading && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No inward return challans found matching your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={inwardsPagination.page}
            limit={inwardsPagination.limit}
            total={inwardsPagination.total}
            totalPages={inwardsPagination.totalPages}
            onPageChange={inwardsPagination.setPage}
            onLimitChange={inwardsPagination.setLimit}
          />
        </div>
      )}

      {/* TAB 2: ONGOING RENTALS & INVOICES */}
      {activeTab === 'ONGOING_RENTALS' && (
        <div className="space-y-4 no-print">
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-start space-x-2">
            <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Ongoing Rental Invoices & Active Site Deployments</span>
              <p className="text-[11px] text-blue-800 mt-0.5">
                Rental billing continues actively until physical material returns arrive in the yard. When material returns to the house, click <strong>"Receive Inward Return"</strong> to inspect for bend/damage/loss, calculate repair charges, and restore inventory.
              </p>
            </div>
          </div>

          <div className="crm-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Deal number</th>
                  <th className="py-3 px-4">Customer & site</th>
                  <th className="py-3 px-4">Material on site</th>
                  <th className="py-3 px-4">Rental invoices</th>
                  <th className="py-3 px-4">Return status</th>
                  <th className="py-3 px-4 text-right">Gate-in action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {ongoingDeals.map((deal) => {
                  const totalDispatched = (deal.items || []).reduce((s: number, i: any) => s + (i.dispatchedQty || 0), 0);
                  const totalReturned = (deal.items || []).reduce((s: number, i: any) => s + (i.returnedQty || 0), 0);
                  const activeOnSite = Math.max(0, totalDispatched - totalReturned);

                  return (
                    <tr key={deal.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-semibold text-slate-900">{deal.dealNumber}</span>
                        <div className="text-[11px] text-slate-400 font-mono">
                          Since {new Date(deal.startDate || deal.createdAt).toLocaleDateString('en-GB')}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{deal.customer?.legalName || deal.customerName}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-xs">{deal.siteAddress}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 font-mono tabular-nums">{activeOnSite} Nos on site</div>
                        <div className="text-[11px] text-slate-500">
                          {totalDispatched} dispatched &bull; {totalReturned} returned
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {deal.invoices && deal.invoices.length > 0 ? (
                          <div className="space-y-0.5">
                            <span className="font-mono font-medium text-slate-800 text-[11px]">
                              {deal.invoices[0].invoiceNumber}
                            </span>
                            <div className="text-[10px] text-slate-500">
                              ₹{Number(deal.invoices[0].grandTotal || 0).toLocaleString('en-IN')} &bull;{' '}
                              <span className={deal.invoices[0].status === 'PAID' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                {deal.invoices[0].status}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Monthly invoice pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                          activeOnSite === 0
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}>
                          {activeOnSite === 0 ? 'Fully Returned' : 'Actively On Rent'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setPreSelectedDealId(deal.id);
                            setShowCreateModal(true);
                          }}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer shadow-2xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Receive return</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {ongoingDeals.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No active ongoing rental deals with materials deployed at client sites.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BENT, DAMAGED & LOSS INVENTORY ADJUSTMENTS */}
      {activeTab === 'QUARANTINE_ADJUSTMENT' && (
        <div className="space-y-4 no-print">
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start space-x-2">
            <Wrench className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Yard Maintenance: Bent / Damaged Material Recovery</span>
              <p className="text-[11px] text-amber-800 mt-0.5">
                When returned scaffolding is bent or deformed, it sits in the damaged inventory pool. Once the yard staff straightens/repairs the bent pipes, use <strong>"Fix & Restore to Stock"</strong> to return items to main available stock. If an item is unrepairable or completely destroyed, use <strong>"Scrap / Total Loss"</strong>.
              </p>
            </div>
          </div>

          {/* Quarantine Items Table */}
          <div className="crm-card overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div>
                <span className="text-xs font-semibold text-slate-900">
                  Centralized Balance Stock &amp; Yard Adjustment
                </span>
                <span className="ml-2 text-[11px] text-slate-500">
                  ({filteredQuarantineBalances.length} materials &bull; {totalBentDamagedYard} Nos total)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={balanceSearch}
                  onChange={(e) => setBalanceSearch(e.target.value)}
                  placeholder="Search material, client, deal, IC..."
                  className="px-2.5 py-1 text-xs rounded-md border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
                <div className="flex items-center gap-1 text-[11px]">
                  {[
                    { key: 'ALL', label: `All (${quarantineBalances.length})` },
                    { key: 'DAMAGED', label: `Damaged (${quarantineTotals.damaged})` },
                    { key: 'REPAIR', label: `Repair (${quarantineTotals.underRepair})` },
                    { key: 'MISSING', label: `Missing/Bal (${quarantineTotals.missing})` },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setBalanceFilter(tab.key as any)}
                      className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
                        balanceFilter === tab.key
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[920px]">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Material</th>
                    <th className="py-3 px-3 text-right">Available</th>
                    <th className="py-3 px-3 text-right">Bent / Dmg</th>
                    <th className="py-3 px-3 text-right">Under Repair</th>
                    <th className="py-3 px-3 text-right">Missing / Bal</th>
                    <th className="py-3 px-3 text-right">Total Actionable</th>
                    <th className="py-3 px-3">Linked Client / Deal / IC</th>
                    <th className="py-3 px-4 text-right">Adjustment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {quarantinePagination.paginatedItems.map((bal) => {
                    const totalActionable = (bal.damagedQty || 0) + (bal.underRepairQty || 0) + (bal.missingQty || 0);
                    return (
                      <tr key={bal.id} className="hover:bg-slate-50/70 transition-colors align-top">
                        <td className="py-3 px-4">
                          <div className="font-mono text-[10px] font-bold text-slate-500">{bal.material?.code}</div>
                          <div className="font-medium text-slate-900">{bal.material?.name}</div>
                          {bal.material?.size && (
                            <div className="text-[10px] text-slate-400 font-mono">{bal.material.size}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700 tabular-nums">
                          {bal.availableQty || 0} Nos
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-amber-800 tabular-nums">
                          {bal.damagedQty || 0} Nos
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-blue-700 tabular-nums">
                          {bal.underRepairQty || 0} Nos
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-rose-700 tabular-nums">
                          {bal.missingQty || 0} Nos
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {totalActionable} Nos
                        </td>
                        <td className="py-3 px-3 max-w-[260px]">
                          {(bal.sources || []).length > 0 ? (
                            <div className="space-y-1">
                              {bal.sources.slice(0, 3).map((src: any, idx: number) => (
                                <div key={`${src.inwardChallanId}-${idx}`} className="text-[10px] leading-tight">
                                  <span className="font-semibold text-slate-800">{src.customerName}</span>
                                  <span className="text-slate-400"> • </span>
                                  <span className="font-mono text-slate-600">{src.dealNumber}</span>
                                  <span className="text-slate-400"> • </span>
                                  <span className="font-mono text-slate-500">{src.inwardChallanNumber}</span>
                                  <span className="ml-1 font-mono font-semibold text-rose-700">
                                    ({[
                                      src.damagedQty > 0 ? `${src.damagedQty}D` : '',
                                      src.missingQty > 0 ? `${src.missingQty}B` : '',
                                    ].filter(Boolean).join('/')})
                                  </span>
                                </div>
                              ))}
                              {bal.sources.length > 3 && (
                                <div className="text-[10px] text-slate-400">+{bal.sources.length - 3} more</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setQuarantineModalMaterial({
                                id: bal.materialId,
                                materialId: bal.materialId,
                                name: bal.material?.name,
                                code: bal.material?.code,
                                size: bal.material?.size,
                                availableQty: bal.availableQty || 0,
                                damagedQty: bal.damagedQty || 0,
                                underRepairQty: bal.underRepairQty || 0,
                                missingQty: bal.missingQty || 0,
                                sources: bal.sources || [],
                              })
                            }
                            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer shadow-2xs"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>Fix &amp; adjust stock</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredQuarantineBalances.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        Zero bent, damaged, or balance stock matching your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={quarantinePagination.page}
              limit={quarantinePagination.limit}
              total={quarantinePagination.total}
              totalPages={quarantinePagination.totalPages}
              onPageChange={quarantinePagination.setPage}
              onLimitChange={quarantinePagination.setLimit}
            />
          </div>

          {/* Recent Inward Damage Assessments */}
          {damageAssessments.length > 0 && (
            <div className="crm-card overflow-hidden mt-5">
              <div className="p-3.5 border-b border-slate-200 bg-white">
                <span className="text-xs font-semibold text-slate-900">
                  Recent Inward Damage Assessments & Customer Charges
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Customer & Deal</th>
                    <th className="py-3 px-4">Material</th>
                    <th className="py-3 px-4">Damaged / Balance</th>
                    <th className="py-3 px-4">Total Charge (₹)</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {damageAssessments.map((da) => (
                    <tr key={da.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-slate-500">
                        {new Date(da.createdAt).toLocaleDateString('en-GB')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{da.deal?.customer?.legalName}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{da.deal?.dealNumber}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{da.material?.name}</td>
                      <td className="py-3 px-4 font-mono">
                        {da.quantityDamaged > 0 && <span className="text-amber-800">{da.quantityDamaged} Damaged </span>}
                        {da.quantityMissing > 0 && <span className="text-rose-700">{da.quantityMissing} Balance</span>}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        ₹{Number(da.totalChargeable || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          {da.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Printable Sheet View for Inward Gate-In Challan */}
      {selectedInward && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 p-6 flex flex-col print:border-none print:shadow-none print:rounded-none print:p-0 print:max-w-none print:max-h-none print:overflow-visible print:bg-white">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 no-print">
              <span className="text-sm font-semibold text-slate-900">
                Inward Return Challan: {selectedInward.challanNumber}
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="crm-btn-primary"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Challan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedInward(null)}
                  className="crm-btn-ghost"
                >
                  Close
                </button>
              </div>
            </div>

            {(() => {
              const tpl = resolveTemplateSettings(selectedInward.company?.templateSettings, 'INWARD');
              return (
                <div className="printable-sheet-container mt-4 print:mt-0 print:p-0 print:bg-white">
                  <div
                    className="printable-sheet bg-white text-black font-sans border border-slate-300 shadow-xs min-h-[268mm] print:min-h-[268mm] flex flex-col print:border-none print:shadow-none print:p-0 print:m-0 print:bg-white"
                    style={{
                      fontFamily: 'Arial, Helvetica, sans-serif',
                      fontSize: `${tpl.baseFontSizePx}px`,
                      padding: `${tpl.sheetPaddingPx}px`,
                      color: '#000000',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <div
                      className="font-bold mb-1.5 tracking-wide shrink-0"
                      style={{ fontSize: `${tpl.titleFontSizePx}px`, textAlign: tpl.titleAlignment }}
                    >
                      Inward Return Challan
                    </div>
                    <div className="border border-black flex-1 flex flex-col">
                      <div className="grid grid-cols-2 border-b border-black shrink-0">
                        {/* Left Column: Company, Returned From (Site), Client Account */}
                        <div className="border-r border-slate-800 divide-y divide-slate-800">
                          <div
                            className={`p-2 leading-snug flex ${
                              tpl.logoPlacement === 'top'
                                ? 'flex-col items-start space-y-1.5'
                                : tpl.logoPlacement === 'right'
                                ? 'flex-row-reverse items-start justify-between gap-2.5'
                                : 'items-start space-x-2.5'
                            }`}
                          >
                            {tpl.logoPlacement !== 'hidden' && (
                              selectedInward.company?.logoUrl || selectedInward.company?.iconUrl ? (
                                <img
                                  src={selectedInward.company.logoUrl || selectedInward.company.iconUrl}
                                  alt="Company Logo"
                                  style={{ height: `${tpl.logoSizePx}px`, maxWidth: `${Math.round(tpl.logoSizePx * 2.2)}px` }}
                                  className="object-contain border border-slate-300 p-0.5 bg-white shrink-0"
                                />
                              ) : (
                                <div
                                  style={{ width: `${tpl.logoSizePx}px`, height: `${tpl.logoSizePx}px` }}
                                  className="border border-slate-800 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0"
                                >
                                  {selectedInward.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                                </div>
                              )
                            )}
                            <div>
                              <div className="font-bold" style={{ fontSize: `${tpl.baseFontSizePx + 1}px` }}>{selectedInward.company?.legalName || 'Buildrich Scaffolding'}</div>
                          <div>{selectedInward.company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School,'}</div>
                          <div>{selectedInward.company?.addressLine2 || 'Marunji Road, Marunji (Wakad),'}</div>
                          <div>{selectedInward.company?.city ? `${selectedInward.company.city} - ${selectedInward.company.pincode || '411057'}` : 'Tal. Mulshi, Dist. Pune - 411057'}</div>
                          <div>GSTIN/UIN: <span className="font-semibold">{selectedInward.company?.gstin || '27BXXPS0749B1Z0'}</span></div>
                          <div>State Name : {selectedInward.company?.state || 'Maharashtra'}, Code : {selectedInward.company?.stateCode || '27'}</div>
                        </div>
                      </div>

                      <div className="p-2 leading-snug">
                        <div className="text-[10px] text-slate-600">Returned From (Site)</div>
                        <div className="font-bold">{selectedInward.deal?.customer?.legalName}</div>
                        <div>{selectedInward.deal?.siteAddress || selectedInward.deal?.customer?.shippingAddress || selectedInward.deal?.customer?.billingAddress}</div>
                        <div>{selectedInward.deal?.siteCity || selectedInward.deal?.customer?.shippingCity || selectedInward.deal?.customer?.billingCity || 'Pune'}</div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>GSTIN/UIN</span>
                          <span>: {selectedInward.deal?.customer?.gstin || 'Unregistered / N/A'}</span>
                        </div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>State Name</span>
                          <span>: {selectedInward.deal?.customer?.shippingState || selectedInward.deal?.customer?.billingState || 'Maharashtra'}, Code : {selectedInward.deal?.customer?.shippingStateCode || selectedInward.deal?.customer?.billingStateCode || '27'}</span>
                        </div>
                      </div>

                      <div className="p-2 leading-snug">
                        <div className="text-[10px] text-slate-600">Client Account (Bill to)</div>
                        <div className="font-bold">{selectedInward.deal?.customer?.legalName}</div>
                        <div>{selectedInward.deal?.customer?.billingAddress || selectedInward.deal?.siteAddress}</div>
                        <div>{selectedInward.deal?.customer?.billingCity || selectedInward.deal?.siteCity || 'Pune'}</div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>GSTIN/UIN</span>
                          <span>: {selectedInward.deal?.customer?.gstin || 'Unregistered / N/A'}</span>
                        </div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>State Name</span>
                          <span>: {selectedInward.deal?.customer?.billingState || 'Maharashtra'}, Code : {selectedInward.deal?.customer?.billingStateCode || '27'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Challan Metadata Grid */}
                    <div className="flex flex-col">
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Inward Challan No.</div>
                          <div className="font-bold">{selectedInward.challanNumber}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Return Date</div>
                          <div className="font-bold">
                            {new Date(selectedInward.returnDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-')}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Originating Deal No.</div>
                          <div className="font-bold">{selectedInward.deal?.dealNumber || ''}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Deal Dated</div>
                          <div className="font-bold">
                            {selectedInward.deal?.createdAt
                              ? new Date(selectedInward.deal.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-')
                              : ''}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Vehicle No.</div>
                          <div className="font-bold">{selectedInward.vehicleNumber || '-'}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Driver Name &amp; Phone</div>
                          <div className="font-bold">
                            {selectedInward.driverName || '-'} {selectedInward.driverPhone ? `(${selectedInward.driverPhone})` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Received At</div>
                          <div className="font-bold">Central Yard / Store</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Return Origin</div>
                          <div className="font-bold">{selectedInward.deal?.siteAddress || selectedInward.deal?.siteCity || ''}</div>
                        </div>
                      </div>

                      <div className="p-1.5 flex-1">
                        <div className="text-[10px] text-slate-600">Terms of Return</div>
                        <div className="text-[10px] mt-0.5">
                          {selectedInward.notes || 'Material Gate-In & Physical Inspection Receipt'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Single Unified Items Table (Header + Rows + Spacer + Total) for exact border alignment */}
                  <div className="flex-1 flex flex-col">
                    <table
                      className="table-fixed border-collapse mx-auto w-full flex-1"
                      style={{ fontSize: `${tpl.baseFontSizePx}px`, width: `${tpl.tableWidthPct}%` }}
                    >
                      <colgroup>
                        <col style={{ width: `${tpl.slColWidthPx}px` }} />
                        <col />
                        <col style={{ width: '74px' }} />
                        <col style={{ width: '80px' }} />
                        <col style={{ width: '76px' }} />
                        <col style={{ width: '70px' }} />
                        <col style={{ width: '70px' }} />
                      </colgroup>
                      <thead>
                        <tr className="border-b border-black text-center font-semibold bg-white">
                          <th className="border-r border-black align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>Sl<br />No.</th>
                          <th className="border-r border-black text-left align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>Description of<br />Goods / Materials</th>
                          <th className="border-r border-black align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>HSN/SAC</th>
                          <th className="border-r border-black align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>Received</th>
                          <th className="border-r border-black align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>Accepted<br />(Good)</th>
                          <th className="border-r border-black align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>Damaged</th>
                          <th className="align-middle" style={{ padding: `${tpl.tablePaddingPx}px` }}>Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedInward.items?.map((item: any, idx: number) => (
                          <tr key={item.id || idx} className="align-top bg-white">
                            <td className="border-r border-black text-center" style={{ padding: `${tpl.tablePaddingPx}px` }}>{idx + 1}</td>
                            <td className="border-r border-black break-words" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                              <div className="font-bold">{item.material?.name}</div>
                              {item.material?.size && <div className="italic text-[10px]">{item.material.size}</div>}
                            </td>
                            <td className="border-r border-black text-center whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>{item.material?.hsnCode || '995457'}</td>
                            <td className="border-r border-black text-right font-bold whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>{item.receivedQty} {item.material?.uom || 'Nos'}</td>
                            <td className="border-r border-black text-right font-bold whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>{item.acceptedQty}</td>
                            <td className="border-r border-black text-right whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>{item.damagedQty || 0}</td>
                            <td className="text-right whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>{item.missingQty || 0}</td>
                          </tr>
                        ))}
                        {/* Expanding spacer row inside the same table so borders align pixel-perfectly on 1 A4 page */}
                        <tr className="bg-white" style={{ height: `${Math.min(Math.max(tpl.tableSpacerPx, 80), 220)}px` }}>
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          <td className="border-r border-black" />
                          <td />
                        </tr>
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-b border-black font-bold bg-white">
                          <td className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px` }} />
                          <td className="border-r border-black text-right font-semibold" style={{ padding: `${tpl.tablePaddingPx}px` }}>Total</td>
                          <td className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px` }} />
                          <td className="border-r border-black text-right whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                            {selectedInward.items?.reduce((sum: number, it: any) => sum + Number(it.receivedQty || 0), 0)} Nos
                          </td>
                          <td className="border-r border-black text-right whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                            {selectedInward.items?.reduce((sum: number, it: any) => sum + Number(it.acceptedQty || 0), 0)}
                          </td>
                          <td className="border-r border-black text-right whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                            {selectedInward.items?.reduce((sum: number, it: any) => sum + Number(it.damagedQty || 0), 0)}
                          </td>
                          <td className="text-right whitespace-nowrap" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                            {selectedInward.items?.reduce((sum: number, it: any) => sum + Number(it.missingQty || 0), 0)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Terms & Inspection Notes */}
                  {tpl.showTerms && (
                    <div className="p-2 border-b border-black text-[10px] shrink-0">
                      <div className="underline mb-0.5 font-semibold">Inspection &amp; Return Terms</div>
                      <ol className="list-decimal pl-4 space-y-0.5">
                        <li>Accepted (Good) quantity is credited back to site balance from the return date.</li>
                        <li>Damaged / bent or balance (unreturned) materials will be assessed and billed as per rental agreement.</li>
                        <li>This receipt is subject to final physical count &amp; quality inspection at yard.</li>
                      </ol>
                    </div>
                  )}

                  {/* Signatures Footer */}
                  <div className="grid grid-cols-2 shrink-0">
                    <div className="p-2 border-r border-black text-[10px] space-y-3">
                      <div>Returned By (Driver / Rep): ___________________</div>
                      <div>Contact No: _______________________________</div>
                      <div>Driver Sign: ______________________________</div>
                    </div>
                    <div className="p-2 flex flex-col justify-between text-right min-h-[75px]">
                      <div className="font-bold text-[10px]">for {selectedInward.company?.legalName || 'Buildrich Scaffolding'}</div>
                      <div className="text-[10px] mt-8">Store Keeper / Authorised Signatory</div>
                    </div>
                  </div>
                </div>
                {tpl.showFooterNote && (
                  <div className="text-center text-[10px] text-slate-700 mt-1.5">
                    This is a Computer Generated Inward Return Challan
                  </div>
                )}
              </div>
            </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Create Inward Challan Modal */}
      {showCreateModal && (
        <CreateInwardChallanModal
          isOpen={showCreateModal}
          onClose={() => {
            setShowCreateModal(false);
            setPreSelectedDealId(undefined);
          }}
          onSuccess={() => {
            fetchInward();
            fetchQuarantineSummary();
            setShowCreateModal(false);
          }}
        />
      )}

      {/* Bent & Damaged Material Quarantine Adjustment Modal */}
      {quarantineModalMaterial && (
        <QuarantineStockAdjustmentModal
          isOpen={Boolean(quarantineModalMaterial)}
          onClose={() => setQuarantineModalMaterial(null)}
          material={quarantineModalMaterial}
          onSuccess={() => {
            fetchQuarantineSummary();
            fetchInward();
          }}
        />
      )}
    </div>
  );
};
