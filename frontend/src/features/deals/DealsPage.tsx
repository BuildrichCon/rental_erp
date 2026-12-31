import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import { PdfBlobViewer } from '../../components/PdfBlobViewer';
import { resolveConsignee } from '../../lib/consignee';
import { PaginationBar } from '../../components/PaginationBar';
import { ExportDataButton } from '../../components/ExportDataButton';
import { TableSkeletonRows } from '../../components/Skeleton';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  ConsigneeFieldsForm,
  ConsigneeFormState,
  createEmptyConsigneeForm,
} from './ConsigneeFieldsForm';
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
  ShieldAlert,
  FileCheck,
  ShieldCheck,
  Eye,
  Upload,
} from 'lucide-react';
import { CreateDeliveryChallanModal } from '../challans/CreateDeliveryChallanModal';
import { ChallanPreviewAndShareModal } from '../challans/ChallanPreviewAndShareModal';
import { ConfirmModal } from '../../components/ConfirmModal';
import { UploadStampedChallanModal } from '../challans/UploadStampedChallanModal';
import { AccountsCommercialReviewModal } from './AccountsCommercialReviewModal';
import { ConfirmDealModal } from './ConfirmDealModal';
import { RecordSecurityDepositModal } from './RecordSecurityDepositModal';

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

  // Stamped Challan Modal State
  const [stampedChallanModalData, setStampedChallanModalData] = useState<any | null>(null);
  const [showStampedModal, setShowStampedModal] = useState(false);

  // Send to Accounts Modal State
  const [sendAccountsDeal, setSendAccountsDeal] = useState<{ id: string; dealNumber: string } | null>(null);
  const [showSendAccountsModal, setShowSendAccountsModal] = useState(false);

  // Accounts Commercial Review Modal State
  const [reviewCommercialsDeal, setReviewCommercialsDeal] = useState<any | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);

  // Deal Documents Preview & Re-upload State
  const [dealDocPreview, setDealDocPreview] = useState<{ title: string; fileName: string; url: string } | null>(null);
  const [uploadingDealDocField, setUploadingDealDocField] = useState<string | null>(null);

  const handleUploadDealDocument = async (
    deal: any,
    field: 'rentAgreementKey' | 'workOrderKey' | 'depositReceiptUrl',
    label: string,
    file: File
  ) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Only PDF, PNG, JPG, or WEBP files are allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be 10 MB or smaller.');
      return;
    }
    setUploadingDealDocField(field);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      await apiRequest(`/deals/${deal.id}/documents`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: dataUrl }),
      });
      toast.success(`${label} uploaded for ${deal.dealNumber}`);
      openDeal(deal.id);
      fetchDeals();
    } catch (err: any) {
      toast.error(err.message || `Failed to upload ${label}`);
    } finally {
      setUploadingDealDocField(null);
    }
  };

  // Confirm Deal Modal State (Compulsory Rent Agreement & Work Order)
  const [confirmingDeal, setConfirmingDeal] = useState<any | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Security Deposit / Advance Verification Modal State
  const [verifyAdvanceDeal, setVerifyAdvanceDeal] = useState<any | null>(null);

  // Consignee (Ship to) Edit State
  const [editingConsignee, setEditingConsignee] = useState(false);
  const [consigneeForm, setConsigneeForm] = useState<ConsigneeFormState>(() => createEmptyConsigneeForm());
  const [savingConsignee, setSavingConsignee] = useState(false);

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
    setEditingConsignee(false);
    const existing = deals.find((d) => d.id === dealId);
    apiRequest(`/deals/${dealId}`)
      .then((res) => {
        const d = res.deal;
        const isDocsVerified =
          d.isDocsVerified !== undefined
            ? Boolean(d.isDocsVerified)
            : Boolean(existing?.isDocsVerified ?? d.customer?.isVerified);
        setSelectedDeal({ ...d, isDocsVerified });
        setConsigneeForm(createEmptyConsigneeForm(d));
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load deal details');
      });
  };

  const handleSaveConsignee = async () => {
    if (!selectedDeal) return;
    setSavingConsignee(true);
    try {
      const res = await apiRequest(`/deals/${selectedDeal.id}/consignee`, {
        method: 'PATCH',
        body: JSON.stringify(consigneeForm),
      });
      toast.success(res.message || 'Consignee (Ship to) updated!');
      setEditingConsignee(false);
      fetchDeals();
      openDeal(selectedDeal.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save consignee details');
    } finally {
      setSavingConsignee(false);
    }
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

  const handleOpenCommercialReview = (dealId: string) => {
    apiRequest(`/deals/${dealId}`)
      .then((res) => {
        setReviewCommercialsDeal(res.deal);
        setShowReviewModal(true);
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load deal commercial details');
      });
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

  const statusBadge = (d: any) => {
    // If deal has been sent to accounts
    if (d.isSentToAccounts) {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
          <CreditCard className="w-3 h-3 text-slate-500 shrink-0" />
          <span>In Accounts</span>
        </span>
      );
    }

    // If deal is approved and forwarded to store for material dispatch
    if (
      d.status === 'APPROVED' ||
      d.status === 'STOCK_CONFIRMED' ||
      d.status === 'READY_FOR_DISPATCH'
    ) {
      const isAwaitingDeposit = Number(d.securityDeposit) > 0 && !d.isAdvanceVerified;
      if (isAwaitingDeposit) {
        return (
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap" title="Awaiting Accounts verification of security deposit">
            <Lock className="w-3 h-3 text-amber-600 shrink-0" />
            <span>Awaiting Deposit</span>
          </span>
        );
      }
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-slate-900 text-white whitespace-nowrap" title="Deal confirmed & forwarded to Store for material dispatch">
          <Truck className="w-3 h-3 text-slate-300 shrink-0" />
          <span>In Store</span>
        </span>
      );
    }

    switch (d.status) {
      case 'DRAFT':
        return <span className="crm-tag crm-tag--muted whitespace-nowrap">Draft</span>;
      case 'ACTIVE_RENTAL':
        return <span className="crm-tag crm-tag--ok whitespace-nowrap">Active</span>;
      case 'PARTIALLY_DISPATCHED':
        return <span className="crm-tag crm-tag--accent whitespace-nowrap">Partial</span>;
      case 'SETTLED':
        return <span className="crm-tag crm-tag--muted whitespace-nowrap">Settled</span>;
      case 'RETURNED_PENDING_SETTLEMENT':
        return <span className="crm-tag crm-tag--warn whitespace-nowrap">Settling</span>;
      default:
        return <span className="crm-tag crm-tag--warn whitespace-nowrap">{d.status}</span>;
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

  const dealsPagination = useClientPagination(filteredDeals, 10);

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
          <ExportDataButton dataset="deals" label="Export Deals" />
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
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider whitespace-nowrap">
                <th className="py-2.5 px-3">Deal &amp; Lead</th>
                <th className="py-2.5 px-3">Customer &amp; Site</th>
                <th className="py-2.5 px-3">Materials</th>
                <th className="py-2.5 px-2.5 text-center">KYC</th>
                <th className="py-2.5 px-2.5 text-center">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <TableSkeletonRows rows={6} cols={6} />
              ) : filteredDeals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    <Building2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No rental deals found matching filters.
                  </td>
                </tr>
              ) : (
                dealsPagination.paginatedItems.map((d) => {
                  const materialsFullText =
                    d.items?.map((i: any) => `${i.material?.name || 'Item'} (${i.requestedQty})`).join(', ') || '';
                  return (
                  <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900 text-[11px]">{d.dealNumber}</span>
                        {d.originatingLead ? (
                          <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            {d.originatingLead.leadNumber}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Direct</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {new Date(d.rentalStartDate).toLocaleDateString('en-GB')}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[230px]">
                      <div className="font-semibold text-slate-900 truncate" title={d.customer?.legalName}>
                        {d.customer?.legalName}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate mt-0.5" title={d.siteAddress}>
                        {d.siteAddress}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[190px]">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="font-mono font-semibold text-slate-900 text-[11px]">{d.items?.length || 0} items</span>
                        {d.isStockAvailable ? (
                          <span className="crm-tag crm-tag--ok whitespace-nowrap text-[10px] py-0 px-1.5">Ready</span>
                        ) : (
                          <span className="crm-tag crm-tag--warn whitespace-nowrap text-[10px] py-0 px-1.5">Shortage</span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate mt-0.5" title={materialsFullText}>
                        {materialsFullText}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                      {d.isDocsVerified ? (
                        <span className="crm-tag crm-tag--ok whitespace-nowrap text-[10.5px]">Verified</span>
                      ) : (
                        <button
                          onClick={() => navigate('/customers')}
                          className="crm-tag crm-tag--warn hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap text-[10.5px]"
                          title="Click to verify mandatory customer documents"
                        >
                          Pending ({d.missingDocs?.length || 0})
                        </button>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-center whitespace-nowrap">{statusBadge(d)}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => openDeal(d.id)}
                        className="px-2 py-1 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Inspect
                      </button>
                      {isAccountsUser && !d.isAdvanceVerified && Number(d.securityDeposit) > 0 && (
                        <button
                          onClick={() => setVerifyAdvanceDeal(d)}
                          className="px-2 py-1 text-[11px] font-semibold rounded-md bg-amber-500 text-white hover:bg-amber-600 transition-colors cursor-pointer whitespace-nowrap"
                          title="SOP Step 8: Record & verify security deposit payment"
                        >
                          Verify
                        </button>
                      )}
                      {d.status === 'DRAFT' && (
                        <button
                          onClick={() => {
                            setConfirmingDeal(d);
                            setShowConfirmModal(true);
                          }}
                          className={`inline-flex items-center space-x-1 px-2 py-1 text-[11px] font-semibold rounded-md text-white transition-all whitespace-nowrap ${
                            d.isDocsVerified
                              ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                              : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                          }`}
                          title={
                            d.isDocsVerified
                              ? 'KYC verified! Click to upload Rent Agreement & Work Order and confirm deal'
                              : `Approval Blocked: Missing ${(d.missingDocs || []).join(', ')}`
                          }
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Confirm</span>
                        </button>
                      )}
                      {/* Forwarded to Store Action: Process Dispatch */}
                      {(d.status === 'APPROVED' ||
                        d.status === 'STOCK_CONFIRMED' ||
                        d.status === 'READY_FOR_DISPATCH') &&
                        (!d.deliveryChallans || d.deliveryChallans.length === 0) &&
                        (d._count?.deliveryChallans ?? 0) === 0 && (
                          <button
                            onClick={() => {
                              setDispatchDealId(d.id);
                              setShowDispatchModal(true);
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer whitespace-nowrap"
                            title="Store Department: Open Delivery Challan dispatch form to release scaffolding material"
                          >
                            <Truck className="w-3 h-3" />
                            <span>Dispatch</span>
                          </button>
                        )}
                      {d.isSentToAccounts ? (
                        isAccountsUser ? (
                          !d.isCommercialsReviewed ? (
                            <button
                              onClick={() => handleOpenCommercialReview(d.id)}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer whitespace-nowrap"
                              title="Accounts Action: Review and confirm rental pricing, start date, and billing frequency before invoicing"
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>Review</span>
                            </button>
                          ) : (
                            <>
                              <span
                                className="crm-tag crm-tag--ok cursor-default whitespace-nowrap text-[10.5px]"
                                title={`Locked: Commercial terms confirmed on ${
                                  d.commercialsReviewedAt ? new Date(d.commercialsReviewedAt).toLocaleDateString('en-GB') : ''
                                } & forwarded to invoice generation.`}
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Locked</span>
                              </span>
                              <button
                                onClick={() => navigate('/invoices')}
                                className="inline-flex items-center space-x-0.5 px-2 py-1 text-[11px] font-semibold rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors cursor-pointer whitespace-nowrap"
                                title="Commercial terms confirmed. Open Billing & Invoices to view or generate monthly invoice"
                              >
                                <span>Invoices</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </>
                          )
                        ) : (
                          <span
                            className="crm-tag crm-tag--accent whitespace-nowrap text-[10.5px]"
                            title={
                              d.sentToAccountsAt
                                ? `Sent to Accounts on ${new Date(d.sentToAccountsAt).toLocaleString('en-GB')}`
                                : 'In Accounts Department for Invoicing'
                            }
                          >
                            <CheckCircle2 className="w-3 h-3 text-blue-600" />
                            <span>In Accounts</span>
                          </span>
                        )
                      ) : (
                        isStoreUser &&
                        (d.status === 'ACTIVE_RENTAL' ||
                          d.status === 'PARTIALLY_DISPATCHED' ||
                          (d._count?.deliveryChallans ?? 0) > 0) && (() => {
                          const hasDC = (d.deliveryChallans && d.deliveryChallans.length > 0) || (d._count?.deliveryChallans ?? 0) > 0;
                          const isAllStamped = Boolean(d.allChallansStamped || (d.deliveryChallans?.length > 0 && d.deliveryChallans.every((c: any) => c.ackStatus === 'STAMPED_COPY_RECEIVED')));
                          const targetChallan = d.deliveryChallans?.find((c: any) => c.ackStatus !== 'STAMPED_COPY_RECEIVED') || d.deliveryChallans?.[0];

                          return (
                            <>
                              {hasDC && !isAllStamped && (
                                <button
                                  onClick={() => {
                                    setStampedChallanModalData(
                                      targetChallan || {
                                        id: d.deliveryChallans?.[0]?.id,
                                        challanNumber: d.deliveryChallans?.[0]?.challanNumber || 'DC',
                                        dealId: d.id,
                                        deal: { dealNumber: d.dealNumber, customer: d.customer },
                                      }
                                    );
                                    setShowStampedModal(true);
                                  }}
                                  className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                                  title="Upload customer signed & stamped Delivery Challan copy (compulsory before sending to Accounts)"
                                >
                                  <FileCheck className="w-3 h-3 text-amber-600" />
                                  <span>Stamp DC</span>
                                </button>
                              )}

                              {isAllStamped ? (
                                <button
                                  onClick={() => handleSendDealToAccounts(d.id, d.dealNumber)}
                                  className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-indigo-600 hover:bg-indigo-700 text-white transition-all cursor-pointer whitespace-nowrap"
                                  title="Storekeeper: Handover deal & verified dispatches to Accounts Department for monthly billing"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>Send</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    toast.warning(
                                      'Customer signed & stamped Delivery Challan is COMPULSORY before sending to Accounts. Please upload the stamped DC copy first.'
                                    );
                                    if (targetChallan) {
                                      setStampedChallanModalData({
                                        ...targetChallan,
                                        deal: { dealNumber: d.dealNumber, customer: d.customer },
                                      });
                                      setShowStampedModal(true);
                                    }
                                  }}
                                  className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed whitespace-nowrap"
                                  title="Blocked: Must upload customer signed & stamped Delivery Challan copy before handover to Accounts"
                                >
                                  <Lock className="w-3 h-3" />
                                  <span>Send</span>
                                </button>
                              )}
                            </>
                          );
                        })()
                      )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={dealsPagination.page}
          limit={dealsPagination.limit}
          total={dealsPagination.total}
          totalPages={dealsPagination.totalPages}
          onPageChange={dealsPagination.setPage}
          onLimitChange={dealsPagination.setLimit}
        />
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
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
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">Security Deposit:</span>
                  <div className="font-bold font-mono text-amber-800 text-xs mt-0.5">
                    ₹ {Number(selectedDeal.securityDeposit || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Consignee (Ship to / Client's Client) Card */}
              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Consignee (Ship to)
                      </span>
                      {selectedDeal.consigneeName ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-100 text-blue-800 border border-blue-200">
                          Client&apos;s Client
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-200/70 text-slate-600">
                          Same as Lead / Client
                        </span>
                      )}
                    </div>
                    {!editingConsignee && (() => {
                      const c = resolveConsignee(selectedDeal, selectedDeal.customer);
                      return (
                        <div className="mt-1.5 text-xs text-slate-700 space-y-0.5">
                          <div className="font-bold text-slate-900">{c.name}</div>
                          <div>{[c.address, c.city].filter(Boolean).join(', ')}</div>
                          <div className="text-[11px] text-slate-600">
                            GSTIN: <span className="font-mono font-medium">{c.gstin}</span> • State: {c.state} ({c.stateCode})
                          </div>
                          {(c.contactPerson || c.contactPhone || c.email) && (
                            <div className="text-[11px] text-slate-600">
                              {[c.contactPerson, c.contactPhone, c.email].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  {(isRentalLead || isAccountsUser || isStoreUser) && !editingConsignee && (
                    <button
                      type="button"
                      onClick={() => {
                        setConsigneeForm(createEmptyConsigneeForm(selectedDeal));
                        setEditingConsignee(true);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
                    >
                      {selectedDeal.consigneeName ? 'Edit Ship To' : 'Set Ship To Party'}
                    </button>
                  )}
                </div>

                {editingConsignee && (
                  <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
                    <ConsigneeFieldsForm
                      value={consigneeForm}
                      onChange={setConsigneeForm}
                      customerName={selectedDeal.customer?.legalName}
                    />
                    <div className="flex items-center justify-end gap-2">
                      {selectedDeal.consigneeName && (
                        <button
                          type="button"
                          disabled={savingConsignee}
                          onClick={async () => {
                            const empty = createEmptyConsigneeForm();
                            setConsigneeForm(empty);
                            setSavingConsignee(true);
                            try {
                              const res = await apiRequest(`/deals/${selectedDeal.id}/consignee`, {
                                method: 'PATCH',
                                body: JSON.stringify(empty),
                              });
                              toast.success(res.message || 'Consignee cleared.');
                              setEditingConsignee(false);
                              fetchDeals();
                              openDeal(selectedDeal.id);
                            } catch (err: any) {
                              toast.error(err.message || 'Failed to clear consignee');
                            } finally {
                              setSavingConsignee(false);
                            }
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 rounded border border-rose-200 cursor-pointer mr-auto"
                        >
                          Reset to Lead / Client
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingConsignee(false)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingConsignee}
                        onClick={handleSaveConsignee}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {savingConsignee ? 'Saving...' : 'Save Ship To'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Deal Documents: View & Upload / Re-upload */}
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="crm-section-title mb-0">Deal Documents (View &amp; Re-upload)</h4>
                  <span className="text-[10px] text-slate-500">PDF, PNG, JPG &bull; Max 10 MB</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      field: 'rentAgreementKey' as const,
                      label: 'Rent Agreement',
                      value: selectedDeal.rentAgreementKey,
                      fileName: `Rent_Agreement_${selectedDeal.dealNumber}.pdf`,
                    },
                    {
                      field: 'workOrderKey' as const,
                      label: 'Work Order',
                      value: selectedDeal.workOrderKey,
                      fileName: `Work_Order_${selectedDeal.dealNumber}.pdf`,
                    },
                    {
                      field: 'depositReceiptUrl' as const,
                      label: 'Deposit Receipt',
                      value: selectedDeal.depositReceiptUrl,
                      fileName: `Deposit_Receipt_${selectedDeal.dealNumber}.pdf`,
                    },
                  ].map((docItem) => {
                    const isBusy = uploadingDealDocField === docItem.field;
                    return (
                      <div
                        key={docItem.field}
                        className="bg-white rounded-lg border border-slate-200 p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{docItem.label}</div>
                          <div className={`text-[10px] font-medium mt-0.5 ${docItem.value ? 'text-emerald-700' : 'text-slate-400'}`}>
                            {docItem.value ? 'Uploaded' : 'Not uploaded'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {docItem.value && (
                            <button
                              type="button"
                              onClick={() =>
                                setDealDocPreview({
                                  title: `${docItem.label} • ${selectedDeal.dealNumber}`,
                                  fileName: docItem.fileName,
                                  url: resolveFileUrl(docItem.value),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                          )}
                          {(isRentalLead || isAccountsUser) && (
                            <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 text-[11px] font-medium cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{isBusy ? 'Uploading...' : docItem.value ? 'Re-upload' : 'Upload'}</span>
                              <input
                                type="file"
                                accept="application/pdf,image/png,image/jpeg,image/webp"
                                disabled={isBusy}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadDealDocument(selectedDeal, docItem.field, docItem.label, f);
                                  e.target.value = '';
                                }}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    );
                  })}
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

              {/* Delivery Challans & Customer Stamped DC Section */}
              {selectedDeal.deliveryChallans && selectedDeal.deliveryChallans.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between items-center">
                    <h4 className="crm-section-title mb-0 flex items-center space-x-1.5">
                      <FileCheck className="w-4 h-4 text-indigo-600" />
                      <span>Delivery Challans & Customer Stamped Copies (Compulsory for Accounts)</span>
                    </h4>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {selectedDeal.deliveryChallans.filter((c: any) => c.ackStatus === 'STAMPED_COPY_RECEIVED').length} / {selectedDeal.deliveryChallans.length} Stamped
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                    {selectedDeal.deliveryChallans.map((dc: any) => (
                      <div key={dc.id} className="p-3 bg-white flex items-center justify-between hover:bg-slate-50/60">
                        <div className="space-y-0.5">
                          <div className="flex items-center space-x-2">
                            <span className="font-mono font-bold text-xs text-blue-700">{dc.challanNumber}</span>
                            <span className="text-slate-400">•</span>
                            <span className="text-[11px] text-slate-500">
                              {dc.challanDate ? new Date(dc.challanDate).toLocaleDateString('en-GB') : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {dc.ackStatus === 'STAMPED_COPY_RECEIVED' ? (
                              <span className="text-emerald-700 font-semibold flex items-center space-x-1">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Customer Stamped & Signed by: {dc.customerSignName || 'Site Authorized Signatory'}</span>
                              </span>
                            ) : (
                              <span className="text-amber-700 font-semibold flex items-center space-x-1">
                                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                                <span>Pending Customer Stamped & Signed Copy</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          {dc.ackStatus !== 'STAMPED_COPY_RECEIVED' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setStampedChallanModalData({
                                  ...dc,
                                  deal: { dealNumber: selectedDeal.dealNumber, customer: selectedDeal.customer },
                                });
                                setShowStampedModal(true);
                              }}
                              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-amber-500 hover:bg-amber-600 text-white shadow-xs flex items-center space-x-1 cursor-pointer"
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                              <span>Upload Stamped DC</span>
                            </button>
                          ) : (
                            <span className="crm-tag crm-tag--ok text-[11px]">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Stamped & Cleared</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons in Deal Detail */}
              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <div className="flex items-center space-x-2">
                  <span className="font-semibold text-slate-600 text-xs">KYC Status:</span>
                  {selectedDeal.isDocsVerified ? (
                    <span className="crm-tag crm-tag--ok flex items-center space-x-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Mandatory KYC Verified & Cleared</span>
                    </span>
                  ) : (
                    <span className="crm-tag crm-tag--warn flex items-center space-x-1">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        KYC Documents Missing / Pending
                        {selectedDeal.missingDocs?.length ? ` (${selectedDeal.missingDocs.join(', ')})` : ''}
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex space-x-2">
                  {selectedDeal.status === 'DRAFT' && (
                    <button
                      onClick={() => {
                        const dToConfirm = selectedDeal;
                        setSelectedDeal(null);
                        setConfirmingDeal(dToConfirm);
                        setShowConfirmModal(true);
                      }}
                      disabled={!selectedDeal.isDocsVerified}
                      className={`crm-btn-primary flex items-center space-x-1.5 transition-all ${
                        selectedDeal.isDocsVerified
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                      }`}
                      title={
                        selectedDeal.isDocsVerified
                          ? 'All KYC documents verified. Click to attach Rent Agreement & Work Order and confirm deal.'
                          : 'Approval blocked: Mandatory customer KYC documents must be verified first under Rule D.'
                      }
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm Deal & Documents</span>
                    </button>
                  )}

                  {isAccountsUser &&
                    selectedDeal.isSentToAccounts &&
                    !selectedDeal.isCommercialsReviewed &&
                    (selectedDeal._count?.invoices ?? 0) === 0 && (
                    <button
                      onClick={() => {
                        const dToReview = selectedDeal;
                        setSelectedDeal(null);
                        setReviewCommercialsDeal(dToReview);
                        setShowReviewModal(true);
                      }}
                      className="crm-btn-primary flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Review &amp; Confirm Commercials</span>
                    </button>
                  )}

                  {isStoreUser &&
                    (selectedDeal.status === 'APPROVED' ||
                      selectedDeal.status === 'STOCK_CONFIRMED' ||
                      selectedDeal.status === 'READY_FOR_DISPATCH') &&
                    (!selectedDeal.deliveryChallans || selectedDeal.deliveryChallans.length === 0) &&
                    (selectedDeal._count?.deliveryChallans ?? 0) === 0 && (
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

      {/* Immediate Challan Preview (1st time generation) & Sharing Option */}
      {newChallanShare && (
        <ChallanPreviewAndShareModal
          isOpen={Boolean(newChallanShare)}
          onClose={() => setNewChallanShare(null)}
          challan={newChallanShare}
          initialTab="preview"
          onPrint={() => {
            navigate('/delivery-challans');
          }}
        />
      )}

      {/* Upload Stamped Challan Modal */}
      {showStampedModal && stampedChallanModalData && (
        <UploadStampedChallanModal
          isOpen={showStampedModal}
          onClose={() => {
            setShowStampedModal(false);
            setStampedChallanModalData(null);
          }}
          challan={stampedChallanModalData}
          onSuccess={() => {
            fetchDeals();
            if (selectedDeal) openDeal(selectedDeal.id);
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

      {/* Accounts Commercial Review Modal */}
      {showReviewModal && reviewCommercialsDeal && (
        <AccountsCommercialReviewModal
          isOpen={showReviewModal}
          onClose={() => {
            setShowReviewModal(false);
            setReviewCommercialsDeal(null);
          }}
          deal={reviewCommercialsDeal}
          onSuccess={() => {
            fetchDeals();
            toast.success(
              `Deal ${reviewCommercialsDeal.dealNumber} commercial terms confirmed and forwarded to Billing & Invoices!`
            );
          }}
        />
      )}

      {/* Confirm Deal & Upload Compulsory Documents Modal */}
      {showConfirmModal && confirmingDeal && (
        <ConfirmDealModal
          isOpen={showConfirmModal}
          deal={confirmingDeal}
          onClose={() => {
            setShowConfirmModal(false);
            setConfirmingDeal(null);
          }}
          onConfirmed={() => {
            fetchDeals();
          }}
        />
      )}

      {/* Record & Verify Security Deposit Payment Modal */}
      {verifyAdvanceDeal && (
        <RecordSecurityDepositModal
          isOpen={Boolean(verifyAdvanceDeal)}
          deal={verifyAdvanceDeal}
          onClose={() => setVerifyAdvanceDeal(null)}
          onSuccess={() => {
            fetchDeals();
            if (selectedDeal?.id === verifyAdvanceDeal.id) {
              openDeal(verifyAdvanceDeal.id);
            }
          }}
        />
      )}
      {/* Deal Document Preview Modal */}
      {dealDocPreview && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between p-4 px-5 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-slate-700" />
                <h4 className="font-semibold text-xs text-slate-900">{dealDocPreview.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setDealDocPreview(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-slate-100 min-h-[420px]">
              {dealDocPreview.url.startsWith('data:image/') || /\.(jpeg|jpg|png|webp|gif)(\?|$)/i.test(dealDocPreview.url) ? (
                <img
                  src={dealDocPreview.url}
                  alt={dealDocPreview.title}
                  className="max-h-[75vh] max-w-full rounded-md object-contain shadow-sm border border-slate-200 bg-white"
                />
              ) : (
                <PdfBlobViewer
                  src={dealDocPreview.url}
                  title={dealDocPreview.title}
                  fileName={dealDocPreview.fileName}
                  className="w-full h-[68vh] rounded-md border border-slate-200 bg-white"
                />
              )}
            </div>
            <div className="p-3 px-5 border-t border-slate-200 bg-white flex justify-end">
              <button
                type="button"
                onClick={() => setDealDocPreview(null)}
                className="crm-btn-ghost text-xs cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
