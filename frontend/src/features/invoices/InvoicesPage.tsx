import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { ExportDataButton } from '../../components/ExportDataButton';
import { resolveTemplateSettings } from '../../lib/templateSettings';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  FileText,
  Play,
  Printer,
  CheckCircle2,
  Send,
  Truck,
  RefreshCw,
  Eye,
  X,
  Search,
  Building2,
  Bell,
  Phone,
  MessageSquare,
  Calendar,
  AlertCircle,
  Clock,
  Copy,
  ExternalLink,
  IndianRupee,
  CreditCard,
  ArrowRight,
  Share2,
  Check,
  ShieldAlert,
  Edit3,
} from 'lucide-react';

import { ConfirmModal } from '../../components/ConfirmModal';
import { RecordInvoicePaymentModal } from './RecordInvoicePaymentModal';
import { ShareInvoiceModal } from './ShareInvoiceModal';
import { CombinedSiteBillingModal } from './CombinedSiteBillingModal';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  resolveInvoiceChallanNo,
  resolveInvoiceChallanNumbers,
  resolveInvoiceItemPeriod,
} from '../../lib/invoiceFormat';
import { resolveConsignee } from '../../lib/consignee';
import { Layers } from 'lucide-react';

export const InvoicesPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningJob, setRunningJob] = useState(false);
  const [showCombinedSiteModal, setShowCombinedSiteModal] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [showMonthlyBillingModal, setShowMonthlyBillingModal] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [distModalInvoice, setDistModalInvoice] = useState<any | null>(null);
  const [distFormData, setDistFormData] = useState({
    distributionMode: 'PDF_EMAIL',
    courierName: '',
    docketNumber: '',
    courierDate: '',
    deliveryDate: '',
    handoverToName: '',
  });

  // Recovery / Follow-up State
  const [followUpInvoice, setFollowUpInvoice] = useState<any | null>(null);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpFormData, setFollowUpFormData] = useState({
    activityType: 'PHONE_CALL',
    contactPerson: '',
    phone: '',
    discussedSummary: '',
    commitmentDate: '',
    commitmentAmount: 0,
    nextFollowUpDate: '',
  });
  const [submittingFollowUp, setSubmittingFollowUp] = useState(false);

  // Payment Recording Modal State
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<any | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [shareInvoice, setShareInvoice] = useState<any | null>(null);

  const openPaymentModal = (inv: any) => {
    setPaymentModalInvoice(inv);
    setShowPaymentModal(true);
  };

  // Store Handover Queue State (Accounts Invoicing)
  const [handoverQueue, setHandoverQueue] = useState<any[]>([]);
  const handoverPagination = useClientPagination(handoverQueue, 10);
  const [queueLoading, setQueueLoading] = useState(false);
  const [generatingDealId, setGeneratingDealId] = useState<string | null>(null);
  const [dealBillingModal, setDealBillingModal] = useState<any | null>(null);
  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const [billingPeriodData, setBillingPeriodData] = useState({
    year: prevMonthDate.getFullYear(),
    month: prevMonthDate.getMonth() + 1,
  });
  const [viewingDocUrl, setViewingDocUrl] = useState<string | null>(null);

  const fetchHandoverQueue = () => {
    setQueueLoading(true);
    apiRequest('/billing/handover-queue')
      .then((res) => setHandoverQueue(res.queue || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load store handover queue');
      })
      .finally(() => setQueueLoading(false));
  };

  // Load handover queue only once on mount / role change (not on every status filter change!)
  useEffect(() => {
    if (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') {
      fetchHandoverQueue();
    }
  }, [user?.role]);

  useEffect(() => {
    fetchInvoices(page, limit);
  }, [filterStatus, page, limit]);

  const fetchInvoices = (targetPage?: number, targetLimit?: number) => {
    const p = typeof targetPage === 'number' ? targetPage : page;
    const l = typeof targetLimit === 'number' ? targetLimit : limit;
    const params = new URLSearchParams({ page: String(p), limit: String(l) });
    if (filterStatus !== 'ALL') params.set('status', filterStatus);
    apiRequest(`/invoices?${params.toString()}`)
      .then((res) => {
        setInvoices(res.invoices || []);
        if (res.pagination) setPagination(res.pagination);
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load invoices');
      })
      .finally(() => setLoading(false));
  };

  const handleGenerateInvoiceForDeal = async (deal: any, customCycle?: any) => {
    setGeneratingDealId(deal.id);
    try {
      const payload: any = {
        dealId: deal.id,
      };

      if (customCycle) {
        payload.startDate = customCycle.startDate;
        payload.endDate = customCycle.endDate;
        payload.periodName = customCycle.periodName;
      } else {
        payload.year = billingPeriodData.year;
        payload.month = billingPeriodData.month;
      }

      const res = await apiRequest('/billing/run', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.result.generatedInvoices && res.result.generatedInvoices.length > 0) {
        const createdInv = res.result.generatedInvoices[0];
        toast.success(`Invoice Draft ${createdInv.invoiceNumber} created for ${deal.customer?.legalName}!`);
        setDealBillingModal(null);
        fetchInvoices();
        fetchHandoverQueue();
        openInvoicePreview(createdInv.id);
      } else if (res.result.skippedDeals && res.result.skippedDeals.length > 0) {
        toast.warning(`Notice: ${res.result.skippedDeals[0].reason}`);
        setDealBillingModal(null);
        fetchInvoices();
        fetchHandoverQueue();
      } else {
        toast.info('Billing processing completed.');
        setDealBillingModal(null);
        fetchInvoices();
        fetchHandoverQueue();
      }
    } catch (err: any) {
      toast.error(`Invoicing failed: ${err.message}`);
    } finally {
      setGeneratingDealId(null);
    }
  };

  const handleRunMonthlyBilling = () => {
    setShowMonthlyBillingModal(true);
  };

  const confirmRunMonthlyBilling = async () => {
    setShowMonthlyBillingModal(false);
    setRunningJob(true);
    try {
      const res = await apiRequest('/billing/run', {
        method: 'POST',
        body: JSON.stringify({
          year: billingPeriodData.year,
          month: billingPeriodData.month,
          mode: 'CALENDAR_MONTH',
        }),
      });
      const billedVal = Number(res?.result?.totalBilledValue || 0);
      toast.success(
        `Monthly billing complete! Generated ${res.result.generatedCount} draft invoices for the selected month. Total: ₹${billedVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
      );
      fetchInvoices();
      fetchHandoverQueue();
    } catch (err: any) {
      toast.error(`Billing failed: ${err.message}`);
    } finally {
      setRunningJob(false);
    }
  };

  const handleApprove = async (invId: string) => {
    try {
      await apiRequest(`/invoices/${invId}/approve`, { method: 'POST' });
      toast.success('Invoice approved successfully!');
      fetchInvoices();
      if (selectedInvoice && selectedInvoice.id === invId) openInvoicePreview(invId);
    } catch (err: any) {
      toast.error(err.message || 'Approval failed');
    }
  };

  const handleIssue = async (invId: string) => {
    try {
      await apiRequest(`/invoices/${invId}/issue`, { method: 'POST' });
      toast.success('Invoice officially issued! Ready for distribution & payment.');
      fetchInvoices();
      if (selectedInvoice && selectedInvoice.id === invId) openInvoicePreview(invId);
    } catch (err: any) {
      toast.error(err.message || 'Issue failed');
    }
  };

  const handleDistribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!distModalInvoice) return;
    try {
      await apiRequest(`/invoices/${distModalInvoice.id}/distribution`, {
        method: 'POST',
        body: JSON.stringify(distFormData),
      });
      toast.success('Invoice distribution details recorded successfully!');
      setDistModalInvoice(null);
      fetchInvoices();
      if (selectedInvoice && selectedInvoice.id === distModalInvoice.id) openInvoicePreview(distModalInvoice.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update distribution');
    }
  };

  const handleUpdateSharing = async (invId: string, sharingStatus: string) => {
    try {
      await apiRequest(`/invoices/${invId}/sharing`, {
        method: 'PATCH',
        body: JSON.stringify({ sharingStatus }),
      });
      toast.success(`Sharing status updated to ${sharingStatus}`);
      fetchInvoices();
      if (selectedInvoice && selectedInvoice.id === invId) {
        setSelectedInvoice({ ...selectedInvoice, sharingStatus });
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update sharing');
    }
  };

  const openInvoicePreview = (invId: string) => {
    apiRequest(`/invoices/${invId}`)
      .then((res) => setSelectedInvoice(res.invoice))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load invoice preview');
      });
  };

  const statusBadge = (st: string) => {
    switch (st) {
      case 'DRAFT':
        return <span className="crm-tag crm-tag--muted">Draft</span>;
      case 'APPROVED':
        return <span className="crm-tag crm-tag--accent">Approved</span>;
      case 'ISSUED':
        return <span className="crm-tag crm-tag--accent">Issued</span>;
      case 'PAID':
        return <span className="crm-tag crm-tag--ok">Paid</span>;
      case 'PARTIALLY_PAID':
        return <span className="crm-tag crm-tag--warn">Partially paid</span>;
      case 'CANCELLED':
        return <span className="crm-tag crm-tag--bad">Cancelled</span>;
      default:
        return <span className="crm-tag crm-tag--muted">{st}</span>;
    }
  };

  const openFollowUpModal = (inv: any) => {
    setFollowUpInvoice(inv);
    setFollowUpFormData({
      activityType: 'PHONE_CALL',
      contactPerson: inv.customer?.contactPerson || '',
      phone: inv.customer?.phone || '',
      discussedSummary: '',
      commitmentDate: '',
      commitmentAmount: Number(inv.outstandingAmount) || Number(inv.totalAmount) || 0,
      nextFollowUpDate: '',
    });
    setShowFollowUpModal(true);
  };

  const handleSaveFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpInvoice) return;
    if (!followUpFormData.discussedSummary.trim()) {
      toast.error('Please enter discussion summary / follow-up notes');
      return;
    }

    setSubmittingFollowUp(true);
    try {
      await apiRequest('/recovery', {
        method: 'POST',
        body: JSON.stringify({
          customerId: followUpInvoice.customerId,
          invoiceId: followUpInvoice.id,
          dealId: followUpInvoice.dealId,
          activityType: followUpFormData.activityType,
          contactPerson: followUpFormData.contactPerson || followUpInvoice.customer?.contactPerson || null,
          phone: followUpFormData.phone || followUpInvoice.customer?.phone || null,
          discussedSummary: followUpFormData.discussedSummary.trim(),
          commitmentDate: followUpFormData.commitmentDate ? new Date(followUpFormData.commitmentDate).toISOString() : null,
          commitmentAmount: Number(followUpFormData.commitmentAmount) || null,
          nextFollowUpDate: followUpFormData.nextFollowUpDate ? new Date(followUpFormData.nextFollowUpDate).toISOString() : null,
        }),
      });

      toast.success('Follow-up record saved successfully!');
      setShowFollowUpModal(false);
      setFollowUpInvoice(null);
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record follow-up');
    } finally {
      setSubmittingFollowUp(false);
    }
  };

  const generateWhatsAppMessage = (inv: any) => {
    const custName = inv.customer?.legalName || 'Valued Client';
    const invNo = inv.invoiceNumber;
    const invAmt = Number(inv.outstandingAmount || inv.totalAmount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
    });
    const dueDateStr = inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-GB') : 'Immediate';
    const siteStr = inv.deal?.siteAddress || 'Site';

    const companyName = inv.company?.legalName || user?.currentCompany?.legalName || 'Buildrich Scaffolding';
    const bankName = inv.company?.bankName || user?.currentCompany?.bankName || 'HDFC Bank Ltd';
    const acName = inv.company?.bankAccountName || inv.company?.legalName || user?.currentCompany?.legalName || 'Buildrich Scaffolding';
    const acNo = inv.company?.bankAccountNumber || '50200084920194';
    const ifsc = inv.company?.bankIfscCode || 'HDFC0001802';
    const upi = inv.company?.bankUpiId || 'buildrich@hdfcbank';

    return `Dear ${custName},\n\nGreetings from ${companyName}.\n\nThis is a gentle payment reminder regarding Rental Tax Invoice *${invNo}* for site *${siteStr}*.\n\nOutstanding Amount: *₹ ${invAmt}*\nDue Date: *${dueDateStr}*\n\nPlease arrange for payment clearance via NEFT/RTGS or UPI to ensure uninterrupted scaffolding service at your site.\n\n*Bank Transfer Details:*\nBank: ${bankName}\nA/C Name: ${acName}\nA/C No: ${acNo}\nIFSC: ${ifsc}\nUPI ID: ${upi}\n\nKindly share the payment UTR once transferred. Thank you!`;
  };

  const handleSendWhatsApp = (inv: any) => {
    setShareInvoice(inv);
  };

  const pendingBills = invoices.filter(
    (inv) =>
      inv.status === 'ISSUED' ||
      inv.status === 'PARTIALLY_PAID' ||
      Number(inv.outstandingAmount) > 0
  );

  const totalOutstanding = pendingBills.reduce(
    (sum, inv) => sum + Number(inv.outstandingAmount || inv.totalAmount || 0),
    0
  );

  const overdueBills = pendingBills.filter((inv) => {
    if (!inv.dueDate) return false;
    return new Date(inv.dueDate) < new Date();
  });

  const filteredInvoices = invoices.filter((inv) => {
    if (filterStatus === 'PENDING') {
      const isPending =
        inv.status === 'ISSUED' ||
        inv.status === 'PARTIALLY_PAID' ||
        Number(inv.outstandingAmount) > 0;
      if (!isPending) return false;
    }
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (inv.invoiceNumber && inv.invoiceNumber.toLowerCase().includes(q)) ||
      (inv.customer?.legalName && inv.customer.legalName.toLowerCase().includes(q)) ||
      (inv.customer?.gstin && inv.customer.gstin.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Rental Billing & GST Tax Invoices</h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Tax invoices & GST
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Scheduled monthly billing drafts, commercial review, and accounts issuance
          </p>
        </div>

        {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ExportDataButton dataset="invoices" label="Export Invoices" />
            <ExportDataButton dataset="monthly-revenue" label="Export Revenue" />
            <button
              onClick={() => setShowCombinedSiteModal(true)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Combined site billing</span>
            </button>
            <button
              onClick={handleRunMonthlyBilling}
              disabled={runningJob}
              className="crm-btn-primary shrink-0 flex items-center space-x-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningJob ? 'Processing billing...' : 'Trigger monthly billing'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Payment Follow-up & Pending Receivables Overview */}
      {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
        <div className="crm-card p-4 space-y-4 no-print border-l-4 border-l-amber-500">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-amber-50 text-amber-700 rounded-lg border border-amber-200 shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                  <h2 className="text-sm font-semibold text-slate-900 tracking-tight">
                    Daily Payment Follow-up & Outstanding Collections
                  </h2>
                  <span className="text-[11px] font-medium px-2 py-0.2 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                    Accounts SOP
                  </span>
                  <span className="text-xs text-slate-400 font-normal">
                    {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Proactive payment reminders for customers with issued or pending rental invoices
                </p>
              </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-2 w-full md:w-auto shrink-0">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2 sm:px-3 sm:py-1.5 text-center md:text-right">
                <div className="text-[9px] sm:text-[10px] font-medium text-slate-500 uppercase tracking-wider">Pending dues</div>
                <div className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                  ₹ {totalOutstanding.toLocaleString('en-IN', { minimumFractionDigits: 0 })}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2 sm:px-3 sm:py-1.5 text-center">
                <div className="text-[9px] sm:text-[10px] font-medium text-slate-500 uppercase tracking-wider">Pending bills</div>
                <div className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                  {pendingBills.length}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2 sm:px-3 sm:py-1.5 text-center">
                <div className="text-[9px] sm:text-[10px] font-medium text-slate-500 uppercase tracking-wider">Overdue</div>
                <div className="text-xs sm:text-sm font-bold text-rose-700 tabular-nums">
                  {overdueBills.length}
                </div>
              </div>
            </div>
          </div>

          {/* Pending Bills Follow-up Cards */}
          {pendingBills.length === 0 ? (
            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200/60 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <div>
                  <div className="text-xs font-medium text-slate-900">
                    All customer receivables are fully cleared
                  </div>
                  <div className="text-[11px] text-slate-500">
                    No pending bills requiring collection follow-up today.
                  </div>
                </div>
              </div>
              <button
                onClick={() => setFilterStatus('ALL')}
                className="text-xs text-slate-600 hover:text-slate-900 font-medium underline cursor-pointer"
              >
                View all invoices
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                <span>Priority collection queue:</span>
                <span className="text-[11px] text-slate-400 font-normal">
                  Showing top {Math.min(pendingBills.length, 6)} priority accounts
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingBills.slice(0, 6).map((inv) => {
                  const dueDate = inv.dueDate ? new Date(inv.dueDate) : null;
                  const isOverdue = dueDate && dueDate < new Date();
                  const overdueDays = dueDate
                    ? Math.max(0, Math.floor((new Date().getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)))
                    : 0;
                  const latestRecovery = inv.recoveryActivities?.[0];

                  return (
                    <div
                      key={inv.id}
                      className="bg-white rounded-lg p-3 border border-slate-200 hover:border-slate-300 transition-colors flex flex-col justify-between space-y-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-slate-900">
                            {inv.invoiceNumber}
                          </span>
                          {isOverdue ? (
                            <span className="crm-tag crm-tag--bad flex items-center space-x-1 text-[10px]">
                              <AlertCircle className="w-3 h-3" />
                              <span>{overdueDays} days overdue</span>
                            </span>
                          ) : (
                            <span className="crm-tag crm-tag--warn text-[10px]">
                              Due: {dueDate ? dueDate.toLocaleDateString('en-GB') : 'Immediate'}
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="font-medium text-xs text-slate-900 truncate">
                            {inv.customer?.legalName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {inv.deal?.siteAddress || 'Site Location'}
                          </div>
                        </div>

                        <div className="bg-slate-50 rounded-md p-2 border border-slate-200/70 text-xs flex justify-between items-center">
                          <span className="text-[11px] text-slate-500">Pending:</span>
                          <span className="font-mono font-semibold text-slate-900 text-xs">
                            ₹ {Number(inv.outstandingAmount || inv.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>

                        {latestRecovery && (
                          <div className="text-[10px] bg-slate-50 border border-slate-200 rounded p-1.5 text-slate-600 truncate">
                            <span className="font-medium text-slate-800">Last note:</span> {latestRecovery.discussedSummary}
                          </div>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                        {inv.customer?.phone && (
                          <a
                            href={`tel:${inv.customer.phone}`}
                            className="crm-btn-ghost text-xs"
                            title={`Call ${inv.customer.contactPerson || inv.customer.legalName}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                        )}

                        <button
                          onClick={() => handleSendWhatsApp(inv)}
                          className="crm-btn-ghost text-xs text-emerald-700"
                          title="Open WhatsApp with pre-filled reminder"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>

                        <button
                          onClick={() => openFollowUpModal(inv)}
                          className="crm-btn-ghost text-xs"
                          title="Log phone call outcome"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Log note</span>
                        </button>

                        <button
                          onClick={() => openPaymentModal(inv)}
                          className="crm-btn-primary text-xs"
                          title="Record payment"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Pay</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Handover from Store Department Queue */}
      {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
        <div className="crm-card p-4 space-y-4 no-print border-l-4 border-l-slate-700">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-slate-100 rounded-lg border border-slate-200 text-slate-700">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-semibold text-sm text-slate-900">Store Dispatches Handed Over for Invoicing</h3>
                  <span className="px-2 py-0.2 rounded-md text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                    {handoverQueue.length} pending
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Store department dispatches, client stamped delivery challans, and monthly billing triggers
                </p>
              </div>
            </div>

            <button
              onClick={fetchHandoverQueue}
              className="crm-btn-ghost text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${queueLoading ? 'animate-spin' : ''}`} />
              <span>Refresh queue</span>
            </button>
          </div>

          {handoverQueue.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200/60">
              No store dispatches pending invoicing at this moment. Dispatches acknowledged by yard will appear here.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {handoverPagination.paginatedItems.map((deal) => {
                const latestDc = deal.deliveryChallans?.[0];
                const totalDispatchedQty = (deal.deliveryChallans || []).reduce(
                  (sum: number, dc: any) => sum + (dc.items || []).reduce((is: number, it: any) => is + it.quantity, 0),
                  0
                );
                const hasInvoice = deal.invoices && deal.invoices.length > 0;
                const latestInvoice = hasInvoice ? deal.invoices[0] : null;

                return (
                  <div
                    key={deal.id}
                    className="bg-white rounded-lg p-3.5 border border-slate-200 hover:border-slate-300 transition-colors space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-slate-900">{deal.dealNumber}</span>
                        <div className="flex items-center space-x-1">
                          {deal.isCommercialsReviewed ? (
                            <span className="crm-tag crm-tag--ok text-[10px]" title="Commercial terms confirmed">
                              <CheckCircle2 className="w-3 h-3 mr-0.5 text-emerald-600" /> Terms reviewed
                            </span>
                          ) : (
                            <span className="crm-tag crm-tag--warn text-[10px]">
                              Terms pending
                            </span>
                          )}
                          {deal.isSentToAccounts ? (
                            <span className="crm-tag crm-tag--accent text-[10px]">
                              Handed over
                            </span>
                          ) : (
                            <span className="crm-tag crm-tag--muted text-[10px]">
                              Active rental
                            </span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="font-medium text-xs text-slate-900 truncate">{deal.customer?.legalName}</div>
                        <div className="text-[11px] text-slate-500 truncate">Site: {deal.siteAddress}</div>
                      </div>

                      <div className="bg-slate-50 rounded-md p-2 border border-slate-200/70 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-slate-500">Latest DC:</span>
                          <span className="font-mono font-medium text-slate-800">{latestDc?.challanNumber || 'No DC generated'}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">Total Material Qty:</span>
                          <span className="font-medium text-slate-900 tabular-nums">{totalDispatchedQty} Nos</span>
                        </div>
                        {latestDc?.stampedCopyUrl && (
                          <div className="pt-1 flex items-center justify-between border-t border-slate-200/60">
                            <span className="text-[10px] text-emerald-700 flex items-center font-medium">
                              <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                              Signed & stamped
                            </span>
                            <button
                              onClick={() => setViewingDocUrl(latestDc.stampedCopyUrl)}
                              className="text-[10px] text-slate-600 hover:text-slate-900 underline font-medium cursor-pointer"
                            >
                              View DC
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      {deal.nextCycle && (
                        <div className="text-[10px] bg-blue-50/70 border border-blue-200/80 rounded px-2 py-1 text-blue-900 flex items-center justify-between">
                          <span className="font-semibold">{deal.nextCycle.label}</span>
                          <span className="font-mono text-[9px] text-blue-700 bg-white px-1 py-0.5 rounded border border-blue-200">
                            {deal.nextCycle.isFullMonthCharged ? 'Full Month' : `${deal.nextCycle.rentalDays}d Pro-Rata`}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center space-x-1.5">
                        {latestInvoice && (
                          <button
                            onClick={() => openInvoicePreview(latestInvoice.id)}
                            className="flex-1 crm-btn-ghost text-xs flex items-center justify-center space-x-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View ({latestInvoice.invoiceNumber})</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setDealBillingModal(deal);
                            const next = deal.nextCycle;
                            if (next) {
                              const d = new Date(next.startDate);
                              setBillingPeriodData({
                                year: d.getUTCFullYear(),
                                month: d.getUTCMonth() + 1,
                              });
                            }
                          }}
                          disabled={generatingDealId === deal.id}
                          className={`${latestInvoice ? 'flex-1' : 'w-full'} crm-btn-primary text-xs flex items-center justify-center space-x-1`}
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{latestInvoice ? 'Next invoice' : 'Generate invoice'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>
              <div className="pt-3 mt-3 border-t border-slate-100">
                <PaginationBar
                  page={handoverPagination.page}
                  limit={handoverPagination.limit}
                  total={handoverPagination.total}
                  totalPages={handoverPagination.totalPages}
                  onPageChange={handoverPagination.setPage}
                  onLimitChange={handoverPagination.setLimit}
                  pageSizeOptions={[10, 20, 50, 100]}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* CRM Toolbar matching reference CRM */}
      <div className="crm-card p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search invoice no, customer name, GSTIN..."
            style={{ paddingLeft: '2.25rem' }}
            className="crm-control !pl-9 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1 overflow-x-auto text-xs py-1">
          {['PENDING', 'ALL', 'DRAFT', 'APPROVED', 'ISSUED', 'PAID'].map((st) => (
            <button
              key={st}
              onClick={() => {
                setFilterStatus(st);
                setPage(1);
              }}
              style={filterStatus === st ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                filterStatus === st ? 'text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'PENDING' ? `Pending (${pendingBills.length})` : st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Invoices List Table */}
      <div className="crm-card overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[850px] border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Invoice no</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Billing period</th>
                <th className="py-3 px-4">Taxable value</th>
                <th className="py-3 px-4">Total (incl GST)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Distribution</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-600" />
                    Loading invoices...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400">
                    No invoices found. Run the scheduled billing job to generate drafts.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-900">
                      <div>{inv.invoiceNumber}</div>
                      {(inv.customerNotes || '').includes('[SHORTFALL_PROFORMA]') && (
                        <span className="inline-block mt-0.5 text-[9px] font-sans font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          PROFORMA SHORTFALL
                        </span>
                      )}
                      {(inv.customerNotes || '').includes('[SHORTFALL_FINAL]') && (
                        <span className="inline-block mt-0.5 text-[9px] font-sans font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          SHORTFALL FINAL
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">{new Date(inv.invoiceDate).toLocaleDateString('en-GB')}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{inv.customer?.legalName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">GST: {inv.customer?.gstin || 'Unregistered'}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {new Date(inv.billingPeriodStart).toLocaleDateString('en-GB')} to {new Date(inv.billingPeriodEnd).toLocaleDateString('en-GB')}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium text-slate-900 tabular-nums">
                      ₹ {Number(inv.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 tabular-nums">
                      ₹ {Number(inv.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">{statusBadge(inv.status)}</td>
                    <td className="py-3.5 px-4">
                      {inv.distributionMode ? (
                        <div className="space-y-0.5">
                          <span className="crm-tag crm-tag--ok">
                            {inv.distributionMode.replace(/_/g, ' ')}
                          </span>
                          {inv.docketNumber && (
                            <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                              AWB: {inv.docketNumber}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Not distributed yet</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => openInvoicePreview(inv.id)}
                        className="crm-btn-ghost text-xs"
                      >
                        <span>View / print</span>
                      </button>
                      <button
                        onClick={() => handleSendWhatsApp(inv)}
                        className="crm-btn-ghost text-xs text-emerald-700 font-medium inline-flex items-center space-x-1"
                        title="Share Invoice via WhatsApp or Email"
                      >
                        <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Share (WA/Email)</span>
                      </button>
                      {inv.status === 'DRAFT' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                        <button
                          onClick={() => handleApprove(inv.id)}
                          className="crm-btn-primary text-xs"
                        >
                          Approve
                        </button>
                      )}
                      {inv.status === 'APPROVED' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                        <button
                          onClick={() => handleIssue(inv.id)}
                          className="crm-btn-primary text-xs"
                        >
                          Issue
                        </button>
                      )}
                      {inv.status === 'ISSUED' && (
                        <button
                          onClick={() => {
                            setDistModalInvoice(inv);
                            setDistFormData({
                              distributionMode: inv.distributionMode || 'PDF_EMAIL',
                              courierName: inv.courierName || '',
                              docketNumber: inv.docketNumber || '',
                              courierDate: inv.courierDate ? inv.courierDate.substring(0, 10) : '',
                              deliveryDate: inv.deliveryDate ? inv.deliveryDate.substring(0, 10) : '',
                              handoverToName: inv.handoverToName || '',
                            });
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors"
                          title="Update Courier AWB or Delivery Mode"
                        >
                          Distribute
                        </button>
                      )}
                      {(inv.status === 'ISSUED' || inv.status === 'PARTIALLY_PAID' || Number(inv.outstandingAmount) > 0) && (
                        <>
                          <button
                            onClick={() => openFollowUpModal(inv)}
                            className="inline-flex items-center space-x-1 px-2 py-1 text-xs font-bold rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-300 transition-colors cursor-pointer"
                            title="Log daily recovery/payment follow-up note"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Follow-up</span>
                          </button>
                          <button
                            onClick={() => openPaymentModal(inv)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
                            title="Client cleared payment: Record bank UTR, Cash, UPI, or Cheque details"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Mark Payment Done</span>
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={pagination.page}
          limit={limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={(next) => setPage(next)}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      </div>

      {/* Tax Invoice Document Modal (EXACT MATCH of Official Layout) */}
      {selectedInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[95vh] overflow-y-auto p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Controls Bar */}
            <div className="flex flex-col sm:flex-row justify-between items-center pb-4 mb-4 border-b border-slate-200 no-print gap-3">
              <div className="flex items-center space-x-2">
                <span className="text-sm font-bold text-slate-900">{selectedInvoice.invoiceNumber}</span>
                {statusBadge(selectedInvoice.status)}
              </div>

              <div className="flex items-center space-x-2">
                {selectedInvoice.status === 'DRAFT' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                  <button
                    onClick={() => handleApprove(selectedInvoice.id)}
                    className="crm-btn-primary"
                  >
                    Approve Draft
                  </button>
                )}
                {selectedInvoice.status === 'APPROVED' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                  <button
                    onClick={() => handleIssue(selectedInvoice.id)}
                    className="crm-btn-primary bg-purple-600 hover:bg-purple-700"
                  >
                    Issue Final Invoice
                  </button>
                )}
                {(selectedInvoice.status === 'ISSUED' || selectedInvoice.status === 'PARTIALLY_PAID' || Number(selectedInvoice.outstandingAmount) > 0) && (
                  <button
                    onClick={() => {
                      const inv = selectedInvoice;
                      setSelectedInvoice(null);
                      openPaymentModal(inv);
                    }}
                    className="crm-btn-primary flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    title="Client cleared payment: Record UTR or Cash"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Mark Payment Done</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShareInvoice(selectedInvoice)}
                  className="crm-btn-primary flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs"
                  title="Share invoice with client via WhatsApp or Email"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share / WhatsApp</span>
                </button>
                <div className="border-l border-slate-300 pl-2 flex items-center space-x-1">
                  <span className="text-[11px] text-slate-500 font-semibold">Sharing:</span>
                  <select
                    value={selectedInvoice.sharingStatus || 'NOT_SHARED'}
                    onChange={(e) => handleUpdateSharing(selectedInvoice.id, e.target.value)}
                    className="crm-control w-auto py-1 text-xs font-semibold bg-white"
                  >
                    <option value="NOT_SHARED">Not Shared</option>
                    <option value="SHARED_WHATSAPP">Shared via WhatsApp</option>
                    <option value="SHARED_EMAIL">Shared via Email</option>
                  </select>
                </div>
                <button
                  onClick={() => window.print()}
                  className="crm-btn-primary"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="crm-btn-ghost"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Tax Invoice Sheet (Exact Tally A4 GST Format) */}
            {(() => {
              const tpl = resolveTemplateSettings(selectedInvoice.company?.templateSettings, 'INVOICE');
              return (
                <div className="printable-sheet-container">
                  <div
                    className="printable-sheet bg-white text-black font-sans min-h-[274mm] flex flex-col"
                    style={{
                      fontFamily: 'Arial, Helvetica, sans-serif',
                      fontSize: `${tpl.baseFontSizePx}px`,
                      padding: `${tpl.sheetPaddingPx}px`,
                      color: '#000000',
                    }}
                  >
                    <div
                      className="font-bold mb-1.5 tracking-wide shrink-0"
                      style={{ fontSize: `${tpl.titleFontSizePx}px`, textAlign: tpl.titleAlignment }}
                    >
                      {(selectedInvoice.customerNotes || '').includes('[SHORTFALL_PROFORMA]')
                        ? 'Proforma Invoice (Shortfall / Balance Stock)'
                        : (selectedInvoice.customerNotes || '').includes('[SHORTFALL_FINAL]')
                        ? 'Tax Invoice (Shortfall Settlement)'
                        : 'Tax Invoice'}
                    </div>
                    <div className="border border-black flex-1 flex flex-col">
                      <div className="grid grid-cols-2 border-b border-black shrink-0">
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
                              selectedInvoice.company?.logoUrl || selectedInvoice.company?.iconUrl ? (
                                <img
                                  src={selectedInvoice.company.logoUrl || selectedInvoice.company.iconUrl}
                                  alt="Company Logo"
                                  style={{ height: `${tpl.logoSizePx}px`, maxWidth: `${Math.round(tpl.logoSizePx * 2.2)}px` }}
                                  className="object-contain border border-slate-300 p-0.5 bg-white shrink-0"
                                />
                              ) : (
                                <div
                                  style={{ width: `${tpl.logoSizePx}px`, height: `${tpl.logoSizePx}px` }}
                                  className="border border-slate-800 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0"
                                >
                                  {selectedInvoice.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                                </div>
                              )
                            )}
                            <div>
                              <div className="font-bold" style={{ fontSize: `${tpl.baseFontSizePx + 1}px` }}>{selectedInvoice.company?.legalName || 'Buildrich Scaffolding'}</div>
                          <div>{selectedInvoice.company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School,'}</div>
                          <div>{selectedInvoice.company?.addressLine2 || 'Marunji Road, Marunji (Wakad),'}</div>
                          <div>{selectedInvoice.company?.city ? `${selectedInvoice.company.city} - ${selectedInvoice.company.pincode || '411057'}` : 'Tal. Mulshi, Dist. Pune - 411057'}</div>
                          <div>GSTIN/UIN: <span className="font-semibold">{selectedInvoice.company?.gstin || '27BXXPS0749B1Z0'}</span></div>
                          <div>State Name : {selectedInvoice.company?.state || 'Maharashtra'}, Code : {selectedInvoice.company?.stateCode || '27'}</div>
                        </div>
                      </div>
                      <div className="p-2 leading-snug">
                        <div className="text-[10px] text-slate-600">Consignee (Ship to)</div>
                        {(() => {
                          const consignee = resolveConsignee(selectedInvoice.deal, selectedInvoice.customer);
                          return (
                            <>
                              <div className="font-bold">{consignee.name}</div>
                              <div>{consignee.address}</div>
                              <div>{consignee.city}</div>
                              <div className="grid grid-cols-[90px_1fr]">
                                <span>GSTIN/UIN</span>
                                <span>: {consignee.gstin}</span>
                              </div>
                              <div className="grid grid-cols-[90px_1fr]">
                                <span>State Name</span>
                                <span>: {consignee.state}, Code : {consignee.stateCode}</span>
                              </div>
                              {(consignee.contactPerson || consignee.contactPhone) && (
                                <div className="grid grid-cols-[90px_1fr]">
                                  <span>Contact</span>
                                  <span>: {[consignee.contactPerson, consignee.contactPhone].filter(Boolean).join(' • ')}</span>
                                </div>
                              )}
                              {consignee.email && (
                                <div className="grid grid-cols-[90px_1fr]">
                                  <span>Email ID</span>
                                  <span className="break-all">: {consignee.email}</span>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      <div className="p-2 leading-snug">
                        <div className="text-[10px] text-slate-600">Buyer (Bill to)</div>
                        <div className="font-bold">{selectedInvoice.customer?.legalName}</div>
                        <div>{selectedInvoice.customer?.billingAddress}</div>
                        <div>{selectedInvoice.customer?.billingCity || 'Pune'}</div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>GSTIN/UIN</span>
                          <span>: {selectedInvoice.customer?.gstin || 'Unregistered / N/A'}</span>
                        </div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>State Name</span>
                          <span>: {selectedInvoice.customer?.billingState || 'Maharashtra'}, Code : {selectedInvoice.customer?.billingStateCode || '27'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Invoice No.</div>
                          <div className="font-bold">{selectedInvoice.invoiceNumber}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Dated</div>
                          <div className="font-bold">{new Date(selectedInvoice.invoiceDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-')}</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">PO No.</div>
                          <div className="min-h-[14px] font-medium break-words">
                            {selectedInvoice.poNumber || selectedInvoice.deal?.poNumber || ''}
                          </div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Mode/Terms of Payment</div>
                          <div className="min-h-[14px]"></div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Reference No. &amp; Date.</div>
                          <div className="min-h-[14px]"></div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Other References</div>
                          <div className="min-h-[14px]"></div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Buyer&apos;s Order No.</div>
                          <div className="font-bold">{selectedInvoice.deal?.dealNumber || ''}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Dated</div>
                          <div className="font-bold">{selectedInvoice.deal?.createdAt ? new Date(selectedInvoice.deal.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-') : ''}</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Dispatch Doc No.</div>
                          <div className="min-h-[14px]"></div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Delivery Note Date</div>
                          <div className="min-h-[14px]"></div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Dispatched through</div>
                          <div className="min-h-[14px]"></div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Destination</div>
                          <div className="font-bold">{resolveConsignee(selectedInvoice.deal, selectedInvoice.customer).address || selectedInvoice.deal?.siteCity || ''}</div>
                        </div>
                      </div>
                      <div className="p-1.5 flex-1">
                        <div className="text-[10px] text-slate-600">Terms of Delivery</div>
                      </div>
                    </div>
                  </div>
                  <table className="w-full table-fixed border-collapse text-[10px] shrink-0">
                    <thead>
                      <tr className="border-b border-black text-center font-semibold">
                        <th className="p-1 border-r border-black w-7">Sl<br />No.</th>
                        <th className="p-1 border-r border-black">Description of<br />Services</th>
                        <th className="p-1 border-r border-black w-12">HSN/SAC</th>
                        <th className="p-1 border-r border-black w-[132px]">DC Challan No.</th>
                        <th className="p-1 border-r border-black w-[72px]">Period</th>
                        <th className="p-1 border-r border-black w-9">Days</th>
                        <th className="p-1 border-r border-black w-14">Quantity</th>
                        <th className="p-1 border-r border-black w-14">Rate</th>
                        <th className="p-1 border-r border-black w-10">per</th>
                        <th className="p-1 w-[76px]">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedInvoice.items?.map((item: any, idx: number) => {
                        const challanNumbers = resolveInvoiceChallanNumbers(item, selectedInvoice);
                        const period = resolveInvoiceItemPeriod(item, selectedInvoice);
                        return (
                          <tr key={item.id} className="align-top">
                            <td className="p-1 border-r border-black text-center">{idx + 1}</td>
                            <td className="p-1 border-r border-black break-words">
                              <div className="font-bold">{item.material?.name || item.description}</div>
                              {item.material?.size && <div className="italic text-[9px]">{item.material.size}</div>}
                            </td>
                            <td className="p-1 border-r border-black text-center">{item.hsnCode || item.material?.hsnCode || '995457'}</td>
                            <td className="p-1 border-r border-black text-center font-medium leading-tight text-[9.5px]">
                              {challanNumbers.length > 0 ? (
                                challanNumbers.map((dcNo) => (
                                  <div key={dcNo} className="whitespace-nowrap">{dcNo}</div>
                                ))
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="p-1 border-r border-black text-center tabular-nums leading-tight">
                              {period.fromDate && period.toDate ? (
                                <>
                                  <div>{period.fromDate}</div>
                                  <div className="text-[9px] text-slate-600">to</div>
                                  <div>{period.toDate}</div>
                                </>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="p-1 border-r border-black text-center font-bold tabular-nums">
                              {period.days ?? '-'}
                            </td>
                            <td className="p-1 border-r border-black text-right font-bold tabular-nums">{item.quantity} {item.uom || item.material?.uom || 'Nos'}</td>
                            <td className="p-1 border-r border-black text-right tabular-nums">{Number(item.unitRate ?? item.monthlyRate ?? item.rate ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td className="p-1 border-r border-black text-center">{item.perUnit || item.material?.uom || 'Nos'}</td>
                            <td className="p-1 text-right font-bold tabular-nums">{Number(item.amount ?? item.totalAmount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </tr>
                        );
                      })}
                      {Number(selectedInvoice.cgstAmount) > 0 && (
                        <tr>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black text-right font-bold italic">Output CGST A/c</td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 text-right font-bold tabular-nums">{Number(selectedInvoice.cgstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        </tr>
                      )}
                      {Number(selectedInvoice.sgstAmount) > 0 && (
                        <tr>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black text-right font-bold italic">Output SGST A/c</td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 text-right font-bold tabular-nums">{Number(selectedInvoice.sgstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        </tr>
                      )}
                      {Number(selectedInvoice.igstAmount) > 0 && (
                        <tr>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black text-right font-bold italic">Output IGST A/c</td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 text-right font-bold tabular-nums">{Number(selectedInvoice.igstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {/* Empty table space expanding to push Total, Tax Summary & Terms to bottom of A4 page */}
                  <div className="flex-1 flex w-full min-h-24">
                    <div className="border-r border-black w-7 shrink-0" />
                    <div className="border-r border-black flex-1" />
                    <div className="border-r border-black w-12 shrink-0" />
                    <div className="border-r border-black w-[132px] shrink-0" />
                    <div className="border-r border-black w-[72px] shrink-0" />
                    <div className="border-r border-black w-9 shrink-0" />
                    <div className="border-r border-black w-14 shrink-0" />
                    <div className="border-r border-black w-14 shrink-0" />
                    <div className="border-r border-black w-10 shrink-0" />
                    <div className="w-[76px] shrink-0" />
                  </div>
                  <table className="w-full table-fixed border-collapse text-[10px] shrink-0">
                    <tbody>
                      <tr className="border-t border-b border-black font-bold">
                        <td className="p-1 border-r border-black w-7"></td>
                        <td className="p-1 border-r border-black text-right font-normal">Total</td>
                        <td className="p-1 border-r border-black w-12"></td>
                        <td className="p-1 border-r border-black w-[132px]"></td>
                        <td className="p-1 border-r border-black w-[72px]"></td>
                        <td className="p-1 border-r border-black w-9"></td>
                        <td className="p-1 border-r border-black w-14 text-right tabular-nums">
                          {selectedInvoice.items?.reduce((sum: number, it: any) => sum + Number(it.quantity || 0), 0)} Nos
                        </td>
                        <td className="p-1 border-r border-black w-14"></td>
                        <td className="p-1 border-r border-black w-10"></td>
                        <td className="p-1 w-[76px] text-right tabular-nums">₹ {Number(selectedInvoice.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="p-1.5 border-b border-slate-800 flex justify-between items-start">
                    <div>
                      <div className="text-[10px] text-slate-600">Amount Chargeable (in words)</div>
                      <div className="font-bold">{selectedInvoice.amountInWords || `INR ${Number(selectedInvoice.totalAmount).toFixed(2)} Only`}</div>
                    </div>
                    <div className="text-[10px] italic">E. &amp; O.E</div>
                  </div>
                  <table className="w-full border-collapse text-[11px] border-b border-slate-800">
                    <thead>
                      <tr className="border-b border-slate-800 text-center">
                        <th rowSpan={2} className="p-1 border-r border-slate-800 font-normal">HSN/SAC</th>
                        <th rowSpan={2} className="p-1 border-r border-slate-800 font-normal">Taxable<br />Value</th>
                        {Number(selectedInvoice.igstAmount) > 0 ? (
                          <th colSpan={2} className="p-1 border-r border-slate-800 border-b border-slate-800 font-normal">IGST</th>
                        ) : (
                          <>
                            <th colSpan={2} className="p-1 border-r border-slate-800 border-b border-slate-800 font-normal">CGST</th>
                            <th colSpan={2} className="p-1 border-r border-slate-800 border-b border-slate-800 font-normal">SGST/UTGST</th>
                          </>
                        )}
                        <th rowSpan={2} className="p-1 font-normal">Total<br />Tax Amount</th>
                      </tr>
                      <tr className="border-b border-slate-800 text-center">
                        {Number(selectedInvoice.igstAmount) > 0 ? (
                          <>
                            <th className="p-1 border-r border-slate-800 font-normal">Rate</th>
                            <th className="p-1 border-r border-slate-800 font-normal">Amount</th>
                          </>
                        ) : (
                          <>
                            <th className="p-1 border-r border-slate-800 font-normal">Rate</th>
                            <th className="p-1 border-r border-slate-800 font-normal">Amount</th>
                            <th className="p-1 border-r border-slate-800 font-normal">Rate</th>
                            <th className="p-1 border-r border-slate-800 font-normal">Amount</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-800">
                        <td className="p-1 border-r border-slate-800">995457</td>
                        <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        {Number(selectedInvoice.igstAmount) > 0 ? (
                          <>
                            <td className="p-1 border-r border-slate-800 text-right">18%</td>
                            <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.igstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </>
                        ) : (
                          <>
                            <td className="p-1 border-r border-slate-800 text-right">9%</td>
                            <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.cgstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td className="p-1 border-r border-slate-800 text-right">9%</td>
                            <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.sgstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </>
                        )}
                        <td className="p-1 text-right">{Number(selectedInvoice.totalTaxAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      </tr>
                      <tr className="font-bold">
                        <td className="p-1 border-r border-slate-800 text-right">Total</td>
                        <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        {Number(selectedInvoice.igstAmount) > 0 ? (
                          <>
                            <td className="p-1 border-r border-slate-800"></td>
                            <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.igstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </>
                        ) : (
                          <>
                            <td className="p-1 border-r border-slate-800"></td>
                            <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.cgstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td className="p-1 border-r border-slate-800"></td>
                            <td className="p-1 border-r border-slate-800 text-right">{Number(selectedInvoice.sgstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </>
                        )}
                        <td className="p-1 text-right">{Number(selectedInvoice.totalTaxAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="p-1.5 border-b border-slate-800">
                    <span className="text-[10px] text-slate-600">Tax Amount (in words) : </span>
                    <span className="font-bold">INR {Number(selectedInvoice.totalTaxAmount).toFixed(2)} Only</span>
                  </div>
                  <div className="grid grid-cols-2">
                    <div className="p-2 border-r border-slate-800 text-[10px]">
                      <div className="underline mb-0.5">Declaration</div>
                      <div>We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.</div>
                    </div>
                    <div className="p-2 flex flex-col justify-between text-right min-h-[70px]">
                      <div className="font-bold text-[10px]">for {selectedInvoice.company?.legalName || 'Buildrich Scaffolding'}</div>
                      <div className="text-[10px] mt-8">Authorised Signatory</div>
                    </div>
                  </div>
                </div>
                {tpl.showFooterNote && (
                  <div className="text-center text-[10px] text-slate-700 mt-1.5">
                    This is a Computer Generated Invoice
                  </div>
                )}
              </div>
            </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Distribution Modal */}
      {distModalInvoice && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <span className="font-mono text-xs font-bold text-blue-700">{distModalInvoice.invoiceNumber}</span>
                <h3 className="font-extrabold text-base text-slate-900">Invoice Distribution Record</h3>
              </div>
              <button
                onClick={() => setDistModalInvoice(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDistribute} className="my-4 space-y-4 text-xs">
              <div>
                <label className="crm-label">Distribution Mode</label>
                <select
                  value={distFormData.distributionMode}
                  onChange={(e) => setDistFormData({ ...distFormData, distributionMode: e.target.value })}
                  className="crm-control font-semibold bg-white"
                >
                  <option value="PDF_EMAIL">PDF via Email (SOP 19)</option>
                  <option value="COURIER">Physical Courier / Speed Post (SOP 20)</option>
                  <option value="HARD_COPY_HANDOVER">Hand Delivery to Client Site (SOP 21)</option>
                </select>
              </div>

              {distFormData.distributionMode === 'COURIER' && (
                <>
                  <div>
                    <label className="crm-label">Courier Service Name</label>
                    <input
                      type="text"
                      value={distFormData.courierName}
                      onChange={(e) => setDistFormData({ ...distFormData, courierName: e.target.value })}
                      placeholder="e.g. DTDC, Blue Dart, Trackon"
                      className="crm-control bg-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="crm-label">Docket / AWB Tracking Number</label>
                    <input
                      type="text"
                      value={distFormData.docketNumber}
                      onChange={(e) => setDistFormData({ ...distFormData, docketNumber: e.target.value })}
                      placeholder="e.g. D39841829"
                      className="crm-control bg-white font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="crm-label">Courier Booking Date</label>
                    <input
                      type="date"
                      value={distFormData.courierDate}
                      onChange={(e) => setDistFormData({ ...distFormData, courierDate: e.target.value })}
                      className="crm-control bg-white"
                    />
                  </div>
                </>
              )}

              {distFormData.distributionMode === 'HARD_COPY_HANDOVER' && (
                <div>
                  <label className="crm-label">Handed Over To (Name/Designation)</label>
                  <input
                    type="text"
                    value={distFormData.handoverToName}
                    onChange={(e) => setDistFormData({ ...distFormData, handoverToName: e.target.value })}
                    placeholder="e.g. Accounts Incharge, Mr. Jagtap"
                    className="crm-control bg-white"
                  />
                </div>
              )}

              <div>
                <label className="crm-label">Client Delivery Confirmation Date</label>
                <input
                  type="date"
                  value={distFormData.deliveryDate}
                  onChange={(e) => setDistFormData({ ...distFormData, deliveryDate: e.target.value })}
                  className="crm-control bg-white"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDistModalInvoice(null)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crm-btn-primary"
                >
                  Save Distribution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generate Monthly Invoice for Store Handover Deal Modal */}
      {dealBillingModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 text-slate-800 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-blue-700">{dealBillingModal.dealNumber}</span>
                <h3 className="font-extrabold text-base text-slate-900">Generate Monthly Rental Invoice</h3>
              </div>
              <button
                onClick={() => setDealBillingModal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-900 text-sm">{dealBillingModal.customer?.legalName}</div>
              <div className="text-slate-500">Site: {dealBillingModal.siteAddress}</div>
              <div className="text-slate-500 font-mono">GSTIN: {dealBillingModal.customer?.gstin || 'Unregistered'}</div>
              <div className="text-slate-500">
                Rental Start Date: {new Date(dealBillingModal.rentalStartDate).toLocaleDateString('en-GB')}
              </div>
            </div>

            {/* Selected Calendar Month Period Highlight Banner */}
            {(() => {
              const m = billingPeriodData.month;
              const y = billingPeriodData.year;
              const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
              const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
              const startStr = `01/${pad2(m)}/${y}`;
              const endStr = `${pad2(lastDay)}/${pad2(m)}/${y}`;
              return (
                <div className="bg-blue-50/80 p-3.5 rounded-xl border border-blue-200 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-900 text-sm">
                      Billing Period: {startStr} to {endStr}
                    </span>
                    <span className="font-semibold text-blue-700 bg-white border border-blue-300 px-2 py-0.5 rounded text-[11px]">
                      {lastDay} Days (Remaining Stock)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-blue-800 pt-1 border-t border-blue-200/60">
                    <div>
                      <span className="text-blue-600 block">Period Start:</span>
                      <span className="font-mono font-semibold">{startStr}</span>
                    </div>
                    <div>
                      <span className="text-blue-600 block">Period End:</span>
                      <span className="font-mono font-semibold">{endStr}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-blue-700 leading-normal">
                    Invoice will be generated for the selected month and will bill only remaining material balance after inward returns up to {endStr}.
                  </p>
                </div>
              );
            })()}

            <div className="space-y-3">
              <label className="crm-section-title mb-0">Billing Month & Year</label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">Month</label>
                  <select
                    value={billingPeriodData.month}
                    onChange={(e) => setBillingPeriodData({ ...billingPeriodData, month: Number(e.target.value) })}
                    className="crm-control font-semibold bg-white"
                  >
                    {[
                      { m: 1, n: 'January' },
                      { m: 2, n: 'February' },
                      { m: 3, n: 'March' },
                      { m: 4, n: 'April' },
                      { m: 5, n: 'May' },
                      { m: 6, n: 'June' },
                      { m: 7, n: 'July' },
                      { m: 8, n: 'August' },
                      { m: 9, n: 'September' },
                      { m: 10, n: 'October' },
                      { m: 11, n: 'November' },
                      { m: 12, n: 'December' },
                    ].map((item) => (
                      <option key={item.m} value={item.m}>
                        {item.n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="crm-label">Year</label>
                  <select
                    value={billingPeriodData.year}
                    onChange={(e) => setBillingPeriodData({ ...billingPeriodData, year: Number(e.target.value) })}
                    className="crm-control font-semibold bg-white"
                  >
                    <option value={2026}>2026</option>
                    <option value={2027}>2027</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDealBillingModal(null)}
                className="crm-btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleGenerateInvoiceForDeal(dealBillingModal)}
                disabled={generatingDealId === dealBillingModal.id}
                className="crm-btn-primary"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>
                  {generatingDealId === dealBillingModal.id
                    ? 'Generating...'
                    : 'Confirm & Generate Draft Invoice'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Viewer Modal for Signed/Stamped DC */}
      {viewingDocUrl && (
        <div className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-4 border-b border-slate-100 bg-white">
              <h3 className="font-extrabold text-sm text-slate-900">Client Stamped & Signed Delivery Challan Copy</h3>
              <button
                onClick={() => setViewingDocUrl(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-slate-100">
              {viewingDocUrl.startsWith('data:application/pdf') ? (
                <iframe src={viewingDocUrl} className="w-full h-[70vh] border rounded-lg bg-white" title="Stamped DC PDF" />
              ) : (
                <img src={viewingDocUrl} alt="Stamped Delivery Challan" className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-md" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Monthly Billing Confirmation Modal */}
      {showMonthlyBillingModal && (
        <ConfirmModal
          isOpen={showMonthlyBillingModal}
          title="Run Scheduled Monthly Rental Billing"
          message="Run scheduled monthly billing for all ongoing rental deals as per their contract dates (first 1-month full advance, month-end stub pro-rata, and standard calendar months)?"
          confirmLabel="Execute Monthly Billing"
          variant="primary"
          onConfirm={confirmRunMonthlyBilling}
          onCancel={() => setShowMonthlyBillingModal(false)}
        />
      )}

      {/* Log Payment Follow-up & Recovery Commitment Modal */}
      {showFollowUpModal && followUpInvoice && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Phone className="w-4 h-4 text-slate-600" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Log payment follow-up note
                  </h3>
                  <p className="text-xs text-slate-500">
                    Invoice {followUpInvoice.invoiceNumber} • {followUpInvoice.customer?.legalName || 'Customer'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowFollowUpModal(false);
                  setFollowUpInvoice(null);
                }}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFollowUp} className="p-6 space-y-4">
              {/* Context Summary Strip */}
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 flex justify-between items-center text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{followUpInvoice.customer?.legalName}</div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">Inv: {followUpInvoice.invoiceNumber}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-500 font-medium">Outstanding balance</div>
                  <div className="font-mono font-bold text-rose-700 text-sm mt-0.5">
                    ₹ {Number(followUpInvoice.outstandingAmount || followUpInvoice.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Activity Type & Contact Person */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="crm-label">Activity type</label>
                  <select
                    value={followUpFormData.activityType}
                    onChange={(e) => setFollowUpFormData({ ...followUpFormData, activityType: e.target.value })}
                    className="crm-control text-xs bg-white text-slate-800"
                  >
                    <option value="PHONE_CALL">Phone call</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="MAIL_SENT">Email</option>
                    <option value="SITE_VISIT">Site visit</option>
                    <option value="OFFICE_VISIT">Office visit</option>
                  </select>
                </div>
                <div>
                  <label className="crm-label">Contact person</label>
                  <input
                    type="text"
                    value={followUpFormData.contactPerson}
                    onChange={(e) => setFollowUpFormData({ ...followUpFormData, contactPerson: e.target.value })}
                    placeholder="e.g. Ramesh (Accountant)"
                    className="crm-control text-xs bg-white text-slate-800"
                  />
                </div>
              </div>

              {/* Discussion Summary */}
              <div>
                <label className="crm-label">
                  Discussion summary / outcome <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={followUpFormData.discussedSummary}
                  onChange={(e) => setFollowUpFormData({ ...followUpFormData, discussedSummary: e.target.value })}
                  placeholder="e.g. Spoke with accountant Ramesh. Promised payment transfer by Thursday 2 PM via RTGS."
                  rows={3}
                  required
                  className="crm-control text-xs resize-none bg-white text-slate-800 leading-relaxed"
                />
              </div>

              {/* Promised Date & Next Follow-up Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="crm-label">Promised commitment date</label>
                  <input
                    type="date"
                    value={followUpFormData.commitmentDate}
                    onChange={(e) => setFollowUpFormData({ ...followUpFormData, commitmentDate: e.target.value })}
                    className="crm-control text-xs bg-white text-slate-800"
                  />
                </div>
                <div>
                  <label className="crm-label">Next follow-up date &amp; time</label>
                  <input
                    type="datetime-local"
                    value={followUpFormData.nextFollowUpDate}
                    onChange={(e) => setFollowUpFormData({ ...followUpFormData, nextFollowUpDate: e.target.value })}
                    className="crm-control text-xs bg-white text-slate-800"
                  />
                </div>
              </div>

              {/* Actions Footer */}
              <div className="flex justify-end items-center space-x-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowFollowUpModal(false);
                    setFollowUpInvoice(null);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingFollowUp}
                  className="crm-btn-primary flex items-center space-x-1.5 cursor-pointer text-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{submittingFollowUp ? 'Saving...' : 'Save follow-up note'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment / Mark Payment Done Modal */}
      {showPaymentModal && paymentModalInvoice && (
        <RecordInvoicePaymentModal
          isOpen={showPaymentModal}
          onClose={() => {
            setShowPaymentModal(false);
            setPaymentModalInvoice(null);
          }}
          invoice={paymentModalInvoice}
          onSuccess={() => {
            fetchInvoices();
            if (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') {
              fetchHandoverQueue();
            }
          }}
        />
      )}

      {/* Share / WhatsApp Invoice Modal */}
      {showCombinedSiteModal && (
        <CombinedSiteBillingModal
          isOpen={showCombinedSiteModal}
          onClose={() => setShowCombinedSiteModal(false)}
          onSuccess={() => {
            fetchInvoices();
          }}
        />
      )}

      {shareInvoice && (
        <ShareInvoiceModal
          isOpen={Boolean(shareInvoice)}
          onClose={() => setShareInvoice(null)}
          invoice={shareInvoice}
          onPrint={() => {
            setSelectedInvoice(shareInvoice);
            setShareInvoice(null);
            setTimeout(() => window.print(), 350);
          }}
        />
      )}
    </div>
  );
};
