import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import {
  Building2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Truck,
  FileText,
  Lock,
  Sparkles,
  Send,
  Search,
  RefreshCw,
  X,
  CreditCard,
} from 'lucide-react';
import { CreateDeliveryChallanModal } from '../challans/CreateDeliveryChallanModal';
import { ShareChallanModal } from '../challans/ShareChallanModal';
import { ConfirmModal } from '../../components/ConfirmModal';

export const DealsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  // Role-Based Authorization
  const isStoreUser = user?.role === 'STORE' || user?.role === 'ADMIN';
  const isAccountsUser = user?.role === 'ACCOUNTS' || user?.role === 'ADMIN';
  const isRentalLead = user?.role === 'RENTAL_LEAD' || user?.role === 'ADMIN';

  const [deals, setDeals] = useState<any[]>([]);
  const [selectedDeal, setSelectedDeal] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [dispatchDealId, setDispatchDealId] = useState<string | null>(null);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [newChallanShare, setNewChallanShare] = useState<any | null>(null);

  // Send to Accounts Modal State
  const [sendAccountsDeal, setSendAccountsDeal] = useState<{ id: string; dealNumber: string } | null>(null);
  const [showSendAccountsModal, setShowSendAccountsModal] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    fetchDeals();
  }, []);

  const fetchDeals = () => {
    setLoading(true);
    apiRequest('/deals')
      .then((res) => setDeals(res.deals || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load rental deals');
      })
      .finally(() => setLoading(false));
  };

  const openDeal = (dealId: string) => {
    apiRequest(`/deals/${dealId}`)
      .then((res) => setSelectedDeal(res.deal))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load deal details');
      });
  };

  const handleApprove = async (dealId: string) => {
    try {
      await apiRequest(`/deals/${dealId}/approve`, { method: 'POST' });
      toast.success('Deal successfully approved! Ready for stock dispatch.');
      fetchDeals();
      openDeal(dealId);
    } catch (err: any) {
      toast.error(`Approval Blocked: ${err.message}`);
    }
  };

  const handleVerifyAdvance = async (dealId: string) => {
    try {
      await apiRequest(`/deals/${dealId}/verify-advance`, { method: 'POST' });
      toast.success('Advance payment verified successfully by Accounts!');
      fetchDeals();
      if (selectedDeal?.id === dealId) openDeal(dealId);
    } catch (err: any) {
      toast.error(`Verification failed: ${err.message}`);
    }
  };

  const handleSendDealToAccounts = (dealId: string, dealNumber: string) => {
    setSendAccountsDeal({ id: dealId, dealNumber });
    setShowSendAccountsModal(true);
  };

  const confirmSendDealToAccounts = async () => {
    if (!sendAccountsDeal) return;
    try {
      const res = await apiRequest(`/deals/${sendAccountsDeal.id}/send-to-accounts`, {
        method: 'POST',
      });
      toast.success(res.message || 'Deal successfully sent to Accounts Department!');
      setShowSendAccountsModal(false);
      setSendAccountsDeal(null);
      fetchDeals();
      if (selectedDeal?.id === sendAccountsDeal.id) openDeal(sendAccountsDeal.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to send deal to Accounts.');
    }
  };

  const statusBadge = (st: string) => {
    switch (st) {
      case 'DRAFT':
        return <span className="crm-tag crm-tag--muted">DRAFT</span>;
      case 'APPROVED':
        return <span className="crm-tag crm-tag--accent">APPROVED</span>;
      case 'ACTIVE_RENTAL':
        return <span className="crm-tag crm-tag--ok">ACTIVE RENTAL</span>;
      case 'PARTIALLY_DISPATCHED':
        return <span className="crm-tag crm-tag--accent">PARTIAL DISPATCH</span>;
      case 'SETTLED':
        return <span className="crm-tag crm-tag--muted">SETTLED</span>;
      case 'RETURNED_PENDING_SETTLEMENT':
        return <span className="crm-tag crm-tag--warn">RETURNED / SETTLING</span>;
      default:
        return <span className="crm-tag crm-tag--warn">{st}</span>;
    }
  };

  const filteredDeals = deals.filter((d) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      (d.dealNumber && d.dealNumber.toLowerCase().includes(q)) ||
      (d.customer?.legalName && d.customer.legalName.toLowerCase().includes(q)) ||
      (d.siteAddress && d.siteAddress.toLowerCase().includes(q)) ||
      (d.originatingLead?.leadNumber && d.originatingLead.leadNumber.toLowerCase().includes(q));

    const matchStatus = statusFilter === 'ALL' || d.status === statusFilter;
    return matchQuery && matchStatus;
  });

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Rental Deals & Commercial Agreements</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Lifecycle: Draft &rarr; KYC Verification &rarr; Approval &rarr; Dispatch Challan &rarr; Return &rarr; Settlement
          </p>
        </div>
        <div className="flex items-center space-x-2.5">
          <button
            onClick={fetchDeals}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center justify-center transition-all shadow-sm"
            title="Refresh Deals"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* CRM Toolbar matching reference CRM */}
      <div className="crm-card p-3 flex flex-wrap items-center gap-3">
        {/* Search input with icon and clear button */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search deal number, customer organization, site location..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ×
            </button>
          )}
        </div>

        {/* Status filter dropdown */}
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer focus:bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">All Deal Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="APPROVED">APPROVED</option>
            <option value="ACTIVE_RENTAL">ACTIVE RENTAL</option>
            <option value="PARTIALLY_DISPATCHED">PARTIALLY DISPATCHED</option>
            <option value="RETURNED_PENDING_SETTLEMENT">RETURNED / SETTLING</option>
            <option value="SETTLED">SETTLED</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-500 pl-1">
          Showing <strong>{filteredDeals.length}</strong> {filteredDeals.length === 1 ? 'deal' : 'deals'}
        </div>
      </div>

      {/* Deals Table */}
      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[800px] border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Deal Number</th>
                <th className="py-3 px-4">Originating Lead</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Site Location</th>
                <th className="py-3 px-4">Materials Requested</th>
                <th className="py-3 px-4">KYC Documents</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                    Loading deals...
                  </td>
                </tr>
              ) : filteredDeals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-400">
                    <Building2 className="w-9 h-9 mx-auto mb-2 text-slate-300" />
                    No rental deals found matching filters.
                  </td>
                </tr>
              ) : (
                filteredDeals.map((d) => (
                  <tr key={d.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-blue-700">{d.dealNumber}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(d.rentalStartDate).toLocaleDateString('en-GB')}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {d.originatingLead ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          <Sparkles className="w-3 h-3 mr-1 text-indigo-500" />
                          {d.originatingLead.leadNumber}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">Direct Deal</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{d.customer?.legalName}</td>
                    <td className="py-3.5 px-4 text-slate-500 truncate max-w-xs">{d.siteAddress}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-mono font-bold text-slate-800">{d.items?.length || 0} items</span>
                        {d.isStockAvailable ? (
                          <span className="crm-tag crm-tag--ok">
                            <CheckCircle2 className="w-3 h-3 mr-0.5" /> Ready
                          </span>
                        ) : (
                          <span className="crm-tag crm-tag--warn">
                            <AlertTriangle className="w-3 h-3 mr-0.5" /> Shortage
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate max-w-xs mt-0.5">
                        {d.items?.slice(0, 2).map((i: any) => `${i.material?.name || 'Item'} (${i.requestedQty})`).join(', ')}
                        {d.items?.length > 2 ? '...' : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {d.isDocsVerified ? (
                        <span className="crm-tag crm-tag--ok">
                          <CheckCircle2 className="w-3 h-3 mr-0.5" /> Verified
                        </span>
                      ) : (
                        <button
                          onClick={() => navigate('/customers')}
                          className="crm-tag crm-tag--warn hover:bg-amber-100 transition-colors"
                          title="Click to verify mandatory customer documents"
                        >
                          <AlertTriangle className="w-3 h-3 mr-0.5" /> Pending ({d.missingDocs?.length || 0})
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4">{statusBadge(d.status)}</td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => openDeal(d.id)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                      >
                        Inspect
                      </button>
                      {isAccountsUser && !d.isAdvanceVerified && Number(d.securityDeposit) > 0 && (
                        <button
                          onClick={() => handleVerifyAdvance(d.id)}
                          className="px-2 py-1 text-xs font-bold rounded-lg bg-amber-500 text-white hover:bg-amber-600 shadow-sm transition-colors"
                          title="SOP Step 8: Confirm 1-month advance deposit payment"
                        >
                          Verify Advance
                        </button>
                      )}
                      {d.status === 'DRAFT' && (
                        <button
                          onClick={() => handleApprove(d.id)}
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold rounded-lg text-white shadow-sm transition-all ${
                            d.isDocsVerified
                              ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                              : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                          }`}
                          title={
                            d.isDocsVerified
                              ? 'Documents verified! Ready for deal approval'
                              : `Approval Blocked: Missing ${(d.missingDocs || []).join(', ')}`
                          }
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {isStoreUser &&
                        (d.status === 'APPROVED' ||
                          d.status === 'STOCK_CONFIRMED' ||
                          d.status === 'PARTIALLY_DISPATCHED' ||
                          d.status === 'READY_FOR_DISPATCH' ||
                          d.status === 'ACTIVE_RENTAL') && (
                          <button
                            onClick={() => {
                              setDispatchDealId(d.id);
                              setShowDispatchModal(true);
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all"
                            title="Storekeeper: Open Delivery Challan dispatch form"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Process Dispatch</span>
                          </button>
                        )}
                      {d.isSentToAccounts ? (
                        <span
                          className="crm-tag crm-tag--accent"
                          title={
                            d.sentToAccountsAt
                              ? `Sent to Accounts on ${new Date(d.sentToAccountsAt).toLocaleString('en-GB')}`
                              : 'In Accounts Department for Invoicing'
                          }
                        >
                          <CheckCircle2 className="w-3 h-3 text-blue-600" />
                          <span>In Accounts</span>
                        </span>
                      ) : (
                        isStoreUser &&
                        (d.status === 'ACTIVE_RENTAL' ||
                          d.status === 'PARTIALLY_DISPATCHED' ||
                          (d._count?.deliveryChallans ?? 0) > 0) && (
                          <button
                            onClick={() => handleSendDealToAccounts(d.id, d.dealNumber)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all cursor-pointer"
                            title="Storekeeper: Handover deal & dispatches to Accounts Department for monthly billing"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send to Accounts</span>
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deal Details Modal */}
      {selectedDeal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div>
                <span className="font-mono text-xs font-bold text-blue-700">{selectedDeal.dealNumber}</span>
                <h3 className="font-extrabold text-base text-slate-900 mt-0.5">{selectedDeal.customer?.legalName}</h3>
                <p className="text-xs text-slate-500">Site Location: {selectedDeal.siteAddress}</p>
              </div>
              <button
                onClick={() => setSelectedDeal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">Rental Start Date:</span>
                  <div className="font-bold text-slate-800 text-xs mt-0.5">
                    {new Date(selectedDeal.rentalStartDate).toLocaleDateString('en-GB')}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">Transport Responsibility:</span>
                  <div className="font-bold text-slate-800 text-xs mt-0.5">
                    {selectedDeal.transportResponsibility} ({selectedDeal.transportMode || 'Vehicle'})
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">Billing Terms:</span>
                  <div className="font-bold text-slate-800 text-xs mt-0.5">
                    {selectedDeal.billingFrequency} ({selectedDeal.partialMonthPolicy})
                  </div>
                </div>
              </div>

              <div>
                <h4 className="crm-section-title">Requested Materials & Yard Stock Verification</h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="p-2.5 px-3">Material</th>
                        <th className="p-2.5 text-center">Approved Qty</th>
                        <th className="p-2.5 text-center">Yard Balance</th>
                        <th className="p-2.5 text-center">Dispatched</th>
                        <th className="p-2.5 text-center">Returned</th>
                        <th className="p-2.5 text-right px-3">Agreed Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedDeal.items?.map((item: any) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="p-2.5 px-3 font-semibold text-slate-800">
                            {item.material?.name} {item.material?.size ? `(${item.material?.size})` : ''}
                          </td>
                          <td className="p-2.5 text-center font-bold text-slate-900">{item.approvedQty} Nos</td>
                          <td className="p-2.5 text-center">
                            <span
                              className={`crm-tag ${
                                (item.availableQty ?? 999) >= item.approvedQty - item.dispatchedQty
                                  ? 'crm-tag--ok'
                                  : 'crm-tag--bad'
                              }`}
                            >
                              {item.availableQty ?? 'Check'} Nos
                            </span>
                          </td>
                          <td className="p-2.5 text-center font-mono text-blue-700 font-bold">{item.dispatchedQty}</td>
                          <td className="p-2.5 text-center font-mono text-emerald-700 font-bold">{item.returnedQty}</td>
                          <td className="p-2.5 text-right px-3 font-mono font-bold text-slate-900">
                            ₹ {Number(item.agreedMonthlyRate).toFixed(2)}/mo
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons in Deal Detail */}
              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <div className="flex items-center space-x-2">
                  <span className="font-semibold text-slate-600">KYC Status:</span>
                  {selectedDeal.isDocsVerified ? (
                    <span className="crm-tag crm-tag--ok">✓ Mandatory KYC Verified</span>
                  ) : (
                    <span className="crm-tag crm-tag--warn">⚠ KYC Documents Missing / Pending</span>
                  )}
                </div>

                <div className="flex space-x-2">
                  {selectedDeal.status === 'DRAFT' && (
                    <button
                      onClick={() => handleApprove(selectedDeal.id)}
                      disabled={!selectedDeal.isDocsVerified}
                      className="crm-btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve Deal</span>
                    </button>
                  )}

                  {isStoreUser &&
                    (selectedDeal.status === 'APPROVED' ||
                      selectedDeal.status === 'STOCK_CONFIRMED' ||
                      selectedDeal.status === 'PARTIALLY_DISPATCHED' ||
                      selectedDeal.status === 'READY_FOR_DISPATCH' ||
                      selectedDeal.status === 'ACTIVE_RENTAL') && (
                      <button
                        onClick={() => {
                          const dId = selectedDeal.id;
                          setSelectedDeal(null);
                          setDispatchDealId(dId);
                          setShowDispatchModal(true);
                        }}
                        className="crm-btn-primary"
                      >
                        <Truck className="w-4 h-4" />
                        <span>Process Dispatch Challan</span>
                      </button>
                    )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch & Delivery Challan Modal */}
      {showDispatchModal && (
        <CreateDeliveryChallanModal
          isOpen={showDispatchModal}
          onClose={() => {
            setShowDispatchModal(false);
            setDispatchDealId(null);
          }}
          preSelectedDealId={dispatchDealId || undefined}
          onSuccess={(newChallan) => {
            fetchDeals();
            if (newChallan) {
              setNewChallanShare(newChallan);
            }
          }}
        />
      )}

      {/* Immediate PDF Share Option after Dispatch */}
      {newChallanShare && (
        <ShareChallanModal
          isOpen={Boolean(newChallanShare)}
          onClose={() => setNewChallanShare(null)}
          challan={newChallanShare}
          onPrint={() => {
            navigate('/delivery-challans');
          }}
        />
      )}

      {/* Send to Accounts Confirmation Modal */}
      {showSendAccountsModal && (
        <ConfirmModal
          isOpen={showSendAccountsModal}
          title="Handover Deal to Accounts"
          message={`Are you sure you want to send Deal ${sendAccountsDeal?.dealNumber} and its verified dispatches to Accounts Department for monthly billing & invoicing?`}
          confirmLabel="Handover to Accounts"
          variant="primary"
          onConfirm={confirmSendDealToAccounts}
          onCancel={() => {
            setShowSendAccountsModal(false);
            setSendAccountsDeal(null);
          }}
        />
      )}
    </div>
  );
};
