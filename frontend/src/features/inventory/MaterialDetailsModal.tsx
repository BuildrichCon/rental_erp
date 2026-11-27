import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  X,
  Package,
  Layers,
  TrendingUp,
  AlertTriangle,
  Building2,
  RefreshCw,
  Receipt,
  ShieldCheck,
  Wrench,
  HelpCircle,
  SlidersHorizontal,
} from 'lucide-react';

interface MaterialDetailsModalProps {
  materialId: string;
  onClose: () => void;
  onEditRequested?: (material: any) => void;
  onStockAdjustmentRequested?: (material: any) => void;
}

export const MaterialDetailsModal: React.FC<MaterialDetailsModalProps> = ({
  materialId,
  onClose,
  onEditRequested,
  onStockAdjustmentRequested,
}) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'RENTERS' | 'DAMAGES_LOSS' | 'FINANCIALS'>('OVERVIEW');

  useEffect(() => {
    fetchMaterialAnalytics();
  }, [materialId]);

  const fetchMaterialAnalytics = async () => {
    try {
      setLoading(true);
      const res = await apiRequest(`/materials/${materialId}/analytics`);
      setData(res);
    } catch (err: any) {
      toast({
        title: 'Error loading material insights',
        description: err.message || 'Could not retrieve full material analytics.',
        variant: 'destructive',
      });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  if (!materialId) return null;

  const mat = data?.material;
  const stock = data?.stockSummary;
  const fin = data?.financials;
  const renters = data?.activeRenters || [];
  const damages = data?.damageSummary?.records || [];
  const invoices = data?.rentalInvoices || [];

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header - Clean sentence case, aligned badge and actions */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60 shrink-0">
          <div className="flex items-center space-x-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-800 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-slate-700" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2.5">
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {mat?.code || '...'}
                </span>
                <h2 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                  {mat?.name || 'Material details'}
                </h2>
                {mat?.category && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                    {mat.category}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                {mat?.size ? `Size: ${mat.size}` : 'Standard size'} • UOM: {mat?.uom || 'Nos'} • HSN: {mat?.hsnCode || '995457'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0 ml-4">
            {mat && onStockAdjustmentRequested && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStockAdjustmentRequested(mat);
                }}
                className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 mr-1.5 text-slate-500" />
                <span>Adjust stock</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Navigation - Single neutral ramp, quiet lines */}
        <div className="flex items-center px-6 border-b border-slate-200 bg-white space-x-6 text-xs font-medium shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('OVERVIEW')}
            className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'OVERVIEW'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-slate-500" />
            <span>Stock & yard</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('RENTERS')}
            className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'RENTERS'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            <span>Who rented ({renters.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('DAMAGES_LOSS')}
            className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'DAMAGES_LOSS'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-slate-500" />
            <span>Damage & loss ({damages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('FINANCIALS')}
            className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center space-x-2 ${
              activeTab === 'FINANCIALS'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-slate-500" />
            <span>Revenue & earnings</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-white">
          {loading ? (
            <div className="text-center py-16 text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-700" />
              <p className="text-xs font-medium text-slate-500">Loading material details...</p>
            </div>
          ) : (
            <>
              {/* Quiet KPI Grid - Consistent card styling */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
                  <div className="text-xs font-medium text-slate-500">In-house yard stock</div>
                  <div className="mt-1 flex items-baseline space-x-1.5">
                    <span className="font-mono font-bold text-2xl text-slate-900 tabular-nums">
                      {stock?.totalInHouseStock || 0}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">{mat?.uom}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Available + reserved + damaged</div>
                </div>

                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
                  <div className="text-xs font-medium text-slate-500">Rented out (on site)</div>
                  <div className="mt-1 flex items-baseline space-x-1.5">
                    <span className="font-mono font-bold text-2xl text-slate-900 tabular-nums">
                      {stock?.totalRentedOut || 0}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">{mat?.uom}</span>
                  </div>
                  <div className="text-[11px] text-emerald-700 font-medium mt-1">Active on client sites</div>
                </div>

                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
                  <div className="text-xs font-medium text-slate-500">Bent / damaged</div>
                  <div className="mt-1 flex items-baseline space-x-1.5">
                    <span className="font-mono font-bold text-2xl text-amber-700 tabular-nums">
                      {(stock?.ownedDamaged || 0) + (stock?.supplierDamaged || 0) + (stock?.ownedUnderRepair || 0)}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">{mat?.uom}</span>
                  </div>
                  <div className="text-[11px] text-amber-700 font-medium mt-1">In yard quarantine</div>
                </div>

                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5">
                  <div className="text-xs font-medium text-slate-500">Total missing / lost</div>
                  <div className="mt-1 flex items-baseline space-x-1.5">
                    <span className="font-mono font-bold text-2xl text-rose-700 tabular-nums">
                      {(stock?.ownedMissing || 0) + (stock?.supplierMissing || 0)}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">{mat?.uom}</span>
                  </div>
                  <div className="text-[11px] text-rose-700 font-medium mt-1">Unrecovered site loss</div>
                </div>
              </div>

              {/* TAB 1: STOCK & IN-HOUSE BREAKDOWN */}
              {activeTab === 'OVERVIEW' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2.5">
                      Inventory composition
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Company Owned */}
                      <div className="border border-slate-200 rounded-xl p-4 bg-white">
                        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                          <span className="font-semibold text-xs text-slate-900 flex items-center">
                            <Package className="w-3.5 h-3.5 mr-1.5 text-slate-500" />
                            Company owned inventory
                          </span>
                          <span className="text-xs font-mono font-bold text-slate-900">
                            {(stock?.ownedAvailable || 0) + (stock?.ownedReserved || 0) + (stock?.ownedRented || 0) + (stock?.ownedDamaged || 0) + (stock?.ownedMissing || 0) + (stock?.ownedUnderRepair || 0)} {mat?.uom}
                          </span>
                        </div>
                        <div className="mt-3 space-y-2 text-xs">
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Ready available in yard</span>
                            <span className="font-mono font-semibold text-emerald-700">{stock?.ownedAvailable || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Reserved for dispatches</span>
                            <span className="font-mono font-medium text-slate-800">{stock?.ownedReserved || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Active at client sites (on rent)</span>
                            <span className="font-mono font-semibold text-blue-700">{stock?.ownedRented || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Quarantined (bent / damaged in yard)</span>
                            <span className="font-mono font-medium text-amber-700">{stock?.ownedDamaged || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Under repair / servicing</span>
                            <span className="font-mono font-medium text-purple-700">{stock?.ownedUnderRepair || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Missing / unrecovered site loss</span>
                            <span className="font-mono font-medium text-rose-700">{stock?.ownedMissing || 0}</span>
                          </div>
                        </div>
                      </div>

                      {/* Supplier Sub-let Stock */}
                      <div className="border border-slate-200 rounded-xl p-4 bg-white">
                        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                          <span className="font-semibold text-xs text-slate-900 flex items-center">
                            <Layers className="w-3.5 h-3.5 mr-1.5 text-slate-500" />
                            Supplier inward / sublet stock
                          </span>
                          <span className="text-xs font-mono font-bold text-slate-900">
                            {(stock?.supplierAvailable || 0) + (stock?.supplierReserved || 0) + (stock?.supplierRented || 0) + (stock?.supplierDamaged || 0) + (stock?.supplierMissing || 0)} {mat?.uom}
                          </span>
                        </div>
                        <div className="mt-3 space-y-2 text-xs">
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Available in yard</span>
                            <span className="font-mono font-semibold text-emerald-700">{stock?.supplierAvailable || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Reserved for dispatches</span>
                            <span className="font-mono font-medium text-slate-800">{stock?.supplierReserved || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Currently out at sites</span>
                            <span className="font-mono font-semibold text-blue-700">{stock?.supplierRented || 0}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600">
                            <span>Supplier damaged / lost</span>
                            <span className="font-mono font-medium text-rose-700">
                              {(stock?.supplierDamaged || 0) + (stock?.supplierMissing || 0)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Standard Rates and Specifications */}
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2.5">
                      Commercial rates & standard valuation
                    </h3>
                    <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                        <div>
                          <div className="text-slate-500">Monthly standard rate</div>
                          <div className="font-mono font-semibold text-slate-900 text-sm mt-0.5">
                            ₹{Number(mat?.defaultMonthlyRate || 0).toFixed(2)} / mo
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Daily pro-rata rate</div>
                          <div className="font-mono font-semibold text-slate-900 text-sm mt-0.5">
                            ₹{Number(mat?.defaultDailyRate || 0).toFixed(2)} / day
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Unit replacement value</div>
                          <div className="font-mono font-semibold text-slate-900 text-sm mt-0.5">
                            ₹{Number(mat?.replacementCost || 0).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Fleet asset valuation</div>
                          <div className="font-mono font-bold text-slate-900 text-sm mt-0.5">
                            ₹{(stock?.totalFleetStock * Number(mat?.replacementCost || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: WHO RENTED */}
              {activeTab === 'RENTERS' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Customer deployments
                    </h3>
                    <span className="text-xs text-slate-500">
                      Total on-site: <strong className="text-slate-900 font-semibold">{stock?.totalRentedOut || 0} {mat?.uom}</strong>
                    </span>
                  </div>

                  {renters.length === 0 ? (
                    <div className="text-center py-12 border border-slate-200 rounded-xl bg-slate-50/50">
                      <Building2 className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                      <p className="text-xs text-slate-500">No rental deals found for this material.</p>
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px]">
                            <th className="py-2.5 px-3">Deal / Customer</th>
                            <th className="py-2.5 px-3">Site location</th>
                            <th className="py-2.5 px-3 text-center">Dispatched</th>
                            <th className="py-2.5 px-3 text-center">Returned</th>
                            <th className="py-2.5 px-3 text-center bg-slate-100/70 text-slate-800">Current on site</th>
                            <th className="py-2.5 px-3 text-right">Agreed rate</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {renters.map((r: any, idx: number) => (
                            <tr key={idx} className="hover:bg-slate-50 transition-colors">
                              <td className="py-3 px-3">
                                <div className="font-semibold text-slate-900">{r.customerName}</div>
                                <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                  {r.dealNumber} {r.contactPhone && `• ${r.contactPhone}`}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-slate-600 max-w-[180px] truncate" title={r.siteLocation}>
                                {r.siteLocation}
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-slate-700">
                                {r.dispatchedQty}
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-slate-500">
                                {r.returnedQty}
                              </td>
                              <td className="py-3 px-3 text-center font-mono font-bold text-slate-900 bg-slate-50/50">
                                {r.currentlyOnSite} {mat?.uom}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-medium text-slate-800">
                                ₹{r.agreedMonthlyRate}/mo
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    r.currentlyOnSite > 0
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                                  }`}
                                >
                                  {r.currentlyOnSite > 0 ? 'On rent' : 'Returned'}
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

              {/* TAB 3: DAMAGE & LOSS ASSESSMENTS */}
              {activeTab === 'DAMAGES_LOSS' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Damage & loss log
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Recorded from inward gate-in inspections
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">Total penalties billed</div>
                      <div className="font-mono font-bold text-sm text-slate-900">
                        ₹{Number(data?.damageSummary?.totalDamageLossBilled || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>

                  {damages.length === 0 ? (
                    <div className="text-center py-12 border border-slate-200 rounded-xl bg-slate-50/50">
                      <ShieldCheck className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                      <p className="text-xs text-slate-600 font-medium">No inward damage or loss records for this material.</p>
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px]">
                            <th className="py-2.5 px-3">Date / Return challan</th>
                            <th className="py-2.5 px-3">Customer / Deal</th>
                            <th className="py-2.5 px-3 text-center">Damaged / Bent</th>
                            <th className="py-2.5 px-3 text-center">Missing / Lost</th>
                            <th className="py-2.5 px-3 text-right">Recovery charge</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {damages.map((d: any) => (
                            <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-3 px-3">
                                <div className="font-medium text-slate-900">
                                  {new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {d.inwardChallanNumber || 'Inspection'}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-semibold text-slate-900">{d.customerName}</div>
                                <div className="text-[11px] text-slate-500 font-mono">{d.dealNumber}</div>
                              </td>
                              <td className="py-3 px-3 text-center font-mono font-medium text-amber-700">
                                {d.quantityDamaged > 0 ? `${d.quantityDamaged} ${mat?.uom}` : '—'}
                              </td>
                              <td className="py-3 px-3 text-center font-mono font-medium text-rose-700">
                                {d.quantityMissing > 0 ? `${d.quantityMissing} ${mat?.uom}` : '—'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                                ₹{Number(d.totalChargeable).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                  {d.status}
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

              {/* TAB 4: REVENUE, EARNINGS & PROFIT */}
              {activeTab === 'FINANCIALS' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                      <div className="text-xs font-medium text-slate-500">
                        Rental billing income
                      </div>
                      <div className="mt-1 font-mono font-bold text-xl text-slate-900">
                        ₹{Number(fin?.totalRentalEarnings || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">Invoiced monthly rental charges</div>
                    </div>

                    <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                      <div className="text-xs font-medium text-slate-500">
                        Damage / loss recoveries
                      </div>
                      <div className="mt-1 font-mono font-bold text-xl text-slate-900">
                        ₹{Number(fin?.totalDamageLossBilled || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">Billed repair and replacement fees</div>
                    </div>

                    <div className="bg-slate-900 text-white rounded-xl p-4">
                      <div className="text-xs font-medium text-slate-300">
                        Total material revenue
                      </div>
                      <div className="mt-1 font-mono font-bold text-xl text-white">
                        ₹{Number(fin?.estimatedTotalRevenue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">Combined rental and damage billing</div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Tax invoices ({invoices.length})
                    </h3>

                    {invoices.length === 0 ? (
                      <div className="text-center py-10 border border-slate-200 rounded-xl bg-slate-50/50">
                        <Receipt className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                        <p className="text-xs text-slate-500">No monthly tax invoices for this material yet.</p>
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px]">
                              <th className="py-2.5 px-3">Invoice & date</th>
                              <th className="py-2.5 px-3">Customer</th>
                              <th className="py-2.5 px-3 text-center">Billed qty</th>
                              <th className="py-2.5 px-3 text-right">Monthly rate</th>
                              <th className="py-2.5 px-3 text-right">Taxable rent</th>
                              <th className="py-2.5 px-3 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {invoices.map((inv: any, idx: number) => (
                              <tr key={idx} className="hover:bg-slate-50 transition-colors">
                                <td className="py-3 px-3">
                                  <div className="font-mono font-semibold text-slate-900">{inv.invoiceNumber}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {new Date(inv.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                  </div>
                                </td>
                                <td className="py-3 px-3 font-medium text-slate-800">
                                  {inv.customerName}
                                </td>
                                <td className="py-3 px-3 text-center font-mono text-slate-700">
                                  {inv.quantity} {mat?.uom}
                                </td>
                                <td className="py-3 px-3 text-right font-mono text-slate-700">
                                  ₹{Number(inv.rate).toFixed(2)}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                                  ₹{Number(inv.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                    {inv.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            Real-time material lifecycle across yard, rental contracts, and damage quarantine.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
