import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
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
import { CreateInwardChallanModal } from './CreateInwardChallanModal';
import { QuarantineStockAdjustmentModal } from '../inventory/QuarantineStockAdjustmentModal';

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

  // Total damaged/bent in yard stock
  const totalBentDamagedYard = useMemo(() => {
    return quarantineBalances.reduce((sum, b) => sum + (b.damagedQty || 0) + (b.underRepairQty || 0), 0);
  }, [quarantineBalances]);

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
          <span>Bent, damaged & loss adjustment ({totalBentDamagedYard} Nos)</span>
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
              Ready for repair / scrap
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
            <Wrench className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* TAB 1: INWARD RETURNS HISTORY */}
      {activeTab === 'RETURNS' && (
        <div className="space-y-4">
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
                Damaged / missing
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
                {filteredInwards.map((ic) => {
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
                            <span>{totalDamaged} damaged / {totalMissing} missing</span>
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
        </div>
      )}

      {/* TAB 2: ONGOING RENTALS & INVOICES */}
      {activeTab === 'ONGOING_RENTALS' && (
        <div className="space-y-4">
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
        <div className="space-y-4">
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
            <div className="p-3.5 border-b border-slate-200 bg-white flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Bent & Damaged Yard Material Balances
              </span>
              <span className="text-[11px] text-slate-500">
                {quarantineBalances.length} materials requiring servicing
              </span>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Material code</th>
                  <th className="py-3 px-4">Material description</th>
                  <th className="py-3 px-4">Bent / damaged in yard</th>
                  <th className="py-3 px-4">Under repair</th>
                  <th className="py-3 px-4">Missing / loss count</th>
                  <th className="py-3 px-4 text-right">Adjustment action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {quarantineBalances.map((bal) => (
                  <tr key={bal.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {bal.material?.code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{bal.material?.name}</div>
                      {bal.material?.size && (
                        <div className="text-[11px] text-slate-400 font-mono">{bal.material.size}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-amber-800 tabular-nums">
                      {bal.damagedQty} Nos
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                      {bal.underRepairQty || 0} Nos
                    </td>
                    <td className="py-3 px-4 font-mono text-rose-700 tabular-nums">
                      {bal.missingQty || 0} Nos
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setQuarantineModalMaterial({
                            id: bal.materialId,
                            materialId: bal.materialId,
                            name: bal.material?.name,
                            code: bal.material?.code,
                            size: bal.material?.size,
                            damagedQty: bal.damagedQty,
                            underRepairQty: bal.underRepairQty || 0,
                            missingQty: bal.missingQty || 0,
                          })
                        }
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer shadow-2xs"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Fix & adjust stock</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {quarantineBalances.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      Zero bent or damaged stock in yard inventory. All returned material is in sound condition!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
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
                    <th className="py-3 px-4">Damaged / Missing</th>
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
                        {da.quantityMissing > 0 && <span className="text-rose-700">{da.quantityMissing} Missing</span>}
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
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 p-6 flex flex-col">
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

            <div className="printable-sheet-container mt-4">
              <div className="printable-sheet border-2 border-slate-900 p-4 sm:p-6 text-slate-900 bg-white font-sans text-xs">
              <div className="flex justify-between border-b-2 border-slate-900 pb-3">
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-slate-900 text-white flex items-center justify-center font-black text-xl rounded">
                    BS
                  </div>
                  <div>
                    <h1 className="text-xl font-black tracking-wider uppercase">
                      {selectedInward.company?.legalName || 'BUILDRICH SCAFFOLDING'}
                    </h1>
                    <p className="text-[10px] text-slate-600 font-medium">
                      Sr. No. 31/5/1, Besides Akemi Business School, Marunji Road, Wakad, Pune - 411057
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Contact: 9284 924 724 | Email: rental@buildrich.in | Web: www.buildrich.in
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-block bg-slate-900 text-white font-black text-xs px-3 py-1 uppercase rounded-sm tracking-widest">
                    Inward Return Challan
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 mt-1">Material Gate-In Receipt</div>
                </div>
              </div>

              <div className="grid grid-cols-2 border-b-2 border-slate-900 text-[11px] py-2">
                <div className="space-y-1 pr-3">
                  <div>
                    <span className="text-slate-500">Customer:</span>{' '}
                    <strong className="text-slate-900 uppercase font-semibold">
                      {selectedInward.deal?.customer?.legalName}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Site address:</span>{' '}
                    <span className="text-slate-800">{selectedInward.deal?.siteAddress}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Originating Deal:</span>{' '}
                    <span className="font-mono">{selectedInward.deal?.dealNumber}</span>
                  </div>
                </div>
                <div className="space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Inward No:</span>
                    <strong className="text-slate-900">{selectedInward.challanNumber}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Return Date:</span>
                    <span>{new Date(selectedInward.returnDate).toLocaleDateString('en-GB')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Vehicle / Driver:</span>
                    <span>{selectedInward.vehicleNumber} &bull; {selectedInward.driverName}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-900 font-semibold bg-slate-50">
                      <th className="py-2 px-3 text-center w-12">#</th>
                      <th className="py-2 px-3">Description of goods</th>
                      <th className="py-2 px-3 text-center w-24">Received</th>
                      <th className="py-2 px-3 text-center w-24">Accepted (Good)</th>
                      <th className="py-2 px-3 text-center w-24">Damaged</th>
                      <th className="py-2 px-3 text-center w-24">Missing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedInward.items?.map((item: any, idx: number) => (
                      <tr key={item.id}>
                        <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{item.material?.name}</td>
                        <td className="py-2 px-3 text-center font-bold font-mono">{item.receivedQty}</td>
                        <td className="py-2 px-3 text-center font-bold font-mono text-emerald-700">{item.acceptedQty}</td>
                        <td className="py-2 px-3 text-center font-bold font-mono text-amber-700">{item.damagedQty}</td>
                        <td className="py-2 px-3 text-center font-bold font-mono text-rose-700">{item.missingQty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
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
