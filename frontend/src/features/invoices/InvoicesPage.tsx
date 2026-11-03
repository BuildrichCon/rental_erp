import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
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
} from 'lucide-react';

import { ConfirmModal } from '../../components/ConfirmModal';

export const InvoicesPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningJob, setRunningJob] = useState(false);
  const [showMonthlyBillingModal, setShowMonthlyBillingModal] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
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

  // Store Handover Queue State (Accounts Invoicing)
  const [handoverQueue, setHandoverQueue] = useState<any[]>([]);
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

  useEffect(() => {
    fetchInvoices();
    if (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') {
      fetchHandoverQueue();
    }
  }, [filterStatus]);

  const fetchInvoices = () => {
    const query = filterStatus !== 'ALL' ? `?status=${filterStatus}` : '';
    apiRequest(`/invoices${query}`)
      .then((res) => setInvoices(res.invoices || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load invoices');
      })
      .finally(() => setLoading(false));
  };

  const handleGenerateInvoiceForDeal = async (deal: any) => {
    setGeneratingDealId(deal.id);
    try {
      const res = await apiRequest('/billing/run', {
        method: 'POST',
        body: JSON.stringify({
          dealId: deal.id,
          year: billingPeriodData.year,
          month: billingPeriodData.month,
        }),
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
        body: JSON.stringify({ year: billingPeriodData.year, month: billingPeriodData.month }),
      });
      const billedVal = Number(res?.result?.totalBilledValue || 0);
      toast.success(
        `Draft Billing complete! Generated ${res.result.generatedCount} draft invoices. Total: ₹${billedVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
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
      await apiRequest(`/invoices/${distModalInvoice.id}/distribute`, {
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
        return <span className="crm-tag crm-tag--muted">DRAFT</span>;
      case 'APPROVED':
        return <span className="crm-tag crm-tag--accent">APPROVED</span>;
      case 'ISSUED':
        return <span className="crm-tag crm-tag--accent">ISSUED</span>;
      case 'PAID':
        return <span className="crm-tag crm-tag--ok">PAID</span>;
      case 'PARTIALLY_PAID':
        return <span className="crm-tag crm-tag--warn">PARTIALLY PAID</span>;
      case 'CANCELLED':
        return <span className="crm-tag crm-tag--bad">CANCELLED</span>;
      default:
        return <span className="crm-tag crm-tag--muted">{st}</span>;
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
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
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Rental Billing & GST Tax Invoices</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Rule A: Previous calendar month scheduled draft billing &bull; Rule E: Accounts review, approval & GST issuance.
          </p>
        </div>

        {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
          <button
            onClick={handleRunMonthlyBilling}
            disabled={runningJob}
            className="crm-btn-primary shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>{runningJob ? 'Processing Billing...' : 'Trigger Scheduled Billing (Oct 2026)'}</span>
          </button>
        )}
      </div>

      {/* Handover from Store Department Queue */}
      {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
        <div className="bg-slate-900 rounded-2xl p-5 text-white shadow-lg border border-slate-800 space-y-4 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-blue-600/20 rounded-xl border border-blue-500/30 text-blue-400">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-extrabold text-sm tracking-wide text-white">Store Dispatches Handed Over for Invoicing</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-600 text-white shadow-sm">
                    {handoverQueue.length} Active / Pending
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Store department dispatches, client stamped delivery challans, and monthly billing triggers
                </p>
              </div>
            </div>

            <button
              onClick={fetchHandoverQueue}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${queueLoading ? 'animate-spin text-blue-400' : ''}`} />
              <span>Refresh Queue</span>
            </button>
          </div>

          {handoverQueue.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800">
              No store dispatches pending invoicing at this moment. Once store dispatches or acknowledges materials, they will appear here.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {handoverQueue.map((deal) => {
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
                    className="bg-slate-800/90 rounded-xl p-4 border border-slate-700/80 hover:border-blue-500/50 transition-all space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-black text-blue-400">{deal.dealNumber}</span>
                        {deal.isSentToAccounts ? (
                          <span className="crm-tag crm-tag--accent">
                            ✓ Handed Over
                          </span>
                        ) : (
                          <span className="crm-tag crm-tag--ok">
                            Active Rental
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="font-bold text-sm text-white truncate">{deal.customer?.legalName}</div>
                        <div className="text-[11px] text-slate-400 truncate">Site: {deal.siteAddress}</div>
                      </div>

                      <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-700/80 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-slate-400">Latest DC:</span>
                          <span className="font-mono font-bold text-blue-300">{latestDc?.challanNumber || 'No DC generated'}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Total Material Qty:</span>
                          <span className="font-bold text-emerald-400">{totalDispatchedQty} Nos</span>
                        </div>
                        {latestDc?.stampedCopyUrl && (
                          <div className="pt-1 flex items-center justify-between border-t border-slate-800">
                            <span className="text-[10px] text-emerald-300 flex items-center">
                              <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-400" />
                              Signed & Stamped
                            </span>
                            <button
                              onClick={() => setViewingDocUrl(latestDc.stampedCopyUrl)}
                              className="text-[10px] text-blue-400 hover:text-blue-300 underline font-semibold cursor-pointer"
                            >
                              View Stamped DC
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-700/80">
                      {latestInvoice ? (
                        <button
                          onClick={() => openInvoicePreview(latestInvoice.id)}
                          className="w-full inline-flex items-center justify-center space-x-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-blue-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Invoice ({latestInvoice.invoiceNumber})</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setDealBillingModal(deal);
                            setBillingPeriodData({ year: 2026, month: 10 });
                          }}
                          disabled={generatingDealId === deal.id}
                          className="w-full crm-btn-primary"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>Generate Monthly Invoice</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CRM Toolbar matching reference CRM */}
      <div className="crm-card p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search invoice no, customer name, GSTIN..."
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

        <div className="flex items-center space-x-1 overflow-x-auto text-xs py-1">
          {['ALL', 'DRAFT', 'APPROVED', 'ISSUED', 'PAID'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filterStatus === st ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Invoices List Table */}
      <div className="crm-card overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[850px] border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Invoice No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Billing Period</th>
                <th className="py-3 px-4">Taxable Value</th>
                <th className="py-3 px-4">Total (Incl GST)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Distribution</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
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
                  <tr key={inv.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-700">{inv.invoiceNumber}</td>
                    <td className="py-3.5 px-4 text-slate-500">{new Date(inv.invoiceDate).toLocaleDateString('en-GB')}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{inv.customer?.legalName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">GST: {inv.customer?.gstin || 'Unregistered'}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {new Date(inv.billingPeriodStart).toLocaleDateString('en-GB')} to {new Date(inv.billingPeriodEnd).toLocaleDateString('en-GB')}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium">
                      ₹ {Number(inv.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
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
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors"
                      >
                        <span>View / Print</span>
                      </button>
                      {inv.status === 'DRAFT' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                        <button
                          onClick={() => handleApprove(inv.id)}
                          className="px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition-colors"
                        >
                          Approve
                        </button>
                      )}
                      {inv.status === 'APPROVED' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                        <button
                          onClick={() => handleIssue(inv.id)}
                          className="px-2.5 py-1 text-xs font-bold rounded-lg bg-purple-600 text-white hover:bg-purple-700 shadow-sm transition-colors"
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
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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

            {/* Printable Tax Invoice Sheet */}
            <div className="printable-sheet border-2 border-slate-900 p-6 text-slate-900 bg-white font-sans text-xs relative">
              {/* Header Box */}
              <div className="text-center border-b-2 border-slate-900 pb-2">
                <div className="inline-block border border-slate-900 px-3 py-0.5 font-bold uppercase text-[11px] tracking-widest mb-1">
                  TAX INVOICE
                </div>
                <h1 className="text-xl font-black uppercase tracking-wider">{selectedInvoice.company?.legalName || 'BUILDRICH SCAFFOLDING'}</h1>
                <p className="text-[10px] text-slate-600">
                  {selectedInvoice.company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School, Marunji Road, Marunji (Wakad), Tal - Mulshi, Pune - 411057'}
                </p>
                <p className="text-[10px] text-slate-600">
                  GSTIN: <strong>{selectedInvoice.company?.gstin || '27XXXXX0000X1Z5'}</strong> | State: Maharashtra (Code 27)
                </p>
              </div>

              {/* Invoice & Customer Info Grid */}
              <div className="grid grid-cols-2 border-b-2 border-slate-900 text-[11px]">
                {/* Left: Invoice Details */}
                <div className="p-2 border-r-2 border-slate-900 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold">Invoice No:</span>
                    <strong className="font-mono text-xs">{selectedInvoice.invoiceNumber}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-bold">Invoice Date:</span>
                    <span>{new Date(selectedInvoice.invoiceDate).toLocaleDateString('en-GB')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-bold">Billing Period:</span>
                    <span>
                      {new Date(selectedInvoice.billingPeriodStart).toLocaleDateString('en-GB')} to{' '}
                      {new Date(selectedInvoice.billingPeriodEnd).toLocaleDateString('en-GB')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-bold">Deal Reference:</span>
                    <span className="font-mono">{selectedInvoice.deal?.dealNumber || 'Direct'}</span>
                  </div>
                </div>

                {/* Right: Billed To Customer */}
                <div className="p-2 space-y-1">
                  <div>
                    <span className="font-bold">Billed To (Client):</span>
                    <strong className="block text-xs uppercase">{selectedInvoice.customer?.legalName}</strong>
                  </div>
                  <div className="text-slate-600 text-[10px]">{selectedInvoice.customer?.billingAddress}</div>
                  <div>
                    <span className="font-bold">GSTIN: </span>
                    <span className="font-mono">{selectedInvoice.customer?.gstin || 'Unregistered'}</span>
                  </div>
                  <div>
                    <span className="font-bold">State / Code: </span>
                    <span>{selectedInvoice.customer?.billingState || 'Maharashtra'} ({selectedInvoice.customer?.billingStateCode || '27'})</span>
                  </div>
                </div>
              </div>

              {/* Invoice Line Items Table */}
              <div className="min-h-[220px]">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-900 font-bold bg-slate-50">
                      <th className="p-2 border-r border-slate-400 w-10 text-center">Sr.</th>
                      <th className="p-2 border-r border-slate-400">Description of Scaffolding Service</th>
                      <th className="p-2 border-r border-slate-400 text-center w-16">HSN</th>
                      <th className="p-2 border-r border-slate-400 text-center w-14">Qty</th>
                      <th className="p-2 border-r border-slate-400 text-center w-14">Days</th>
                      <th className="p-2 border-r border-slate-400 text-right w-20">Rate</th>
                      <th className="p-2 text-right w-24">Taxable Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice.items?.map((item: any, idx: number) => (
                      <tr key={item.id} className="border-b border-slate-200">
                        <td className="p-2 border-r border-slate-400 text-center font-mono">{idx + 1}</td>
                        <td className="p-2 border-r border-slate-400">
                          <strong>{item.materialName}</strong>
                          <span className="block text-[9px] text-slate-500">Rental tenure: {item.billedDays} days</span>
                        </td>
                        <td className="p-2 border-r border-slate-400 text-center font-mono text-[10px]">{item.hsnCode}</td>
                        <td className="p-2 border-r border-slate-400 text-center font-mono">{item.quantity}</td>
                        <td className="p-2 border-r border-slate-400 text-center font-mono">{item.billedDays}</td>
                        <td className="p-2 border-r border-slate-400 text-right font-mono">₹{Number(item.dailyRate).toFixed(2)}/d</td>
                        <td className="p-2 text-right font-mono font-bold">₹{Number(item.taxableAmount).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Calculation & Tax Summary Footer */}
              <div className="border-t-2 border-slate-900 pt-2 grid grid-cols-2 text-[11px]">
                <div className="space-y-2 pr-4 border-r border-slate-400">
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[10px] space-y-1">
                    <div className="font-bold text-slate-800 uppercase">Bank Payment Details:</div>
                    <div>Bank: HDFC Bank Ltd | Branch: Wakad, Pune</div>
                    <div>A/C Name: BUILDRICH SCAFFOLDING</div>
                    <div>A/C No: 50200084920194 | IFSC: HDFC0001802</div>
                  </div>
                  <div className="text-[10px] text-slate-600 italic">
                    Note: Please quote Invoice No on payment advice. Payment due within 7 days.
                  </div>
                </div>

                <div className="pl-4 space-y-1.5 font-mono text-right">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Total Taxable Value:</span>
                    <strong>₹ {Number(selectedInvoice.taxableAmount).toFixed(2)}</strong>
                  </div>
                  {Number(selectedInvoice.cgstAmount) > 0 && (
                    <div className="flex justify-between text-slate-700">
                      <span className="font-sans">CGST (9.0%):</span>
                      <span>₹ {Number(selectedInvoice.cgstAmount).toFixed(2)}</span>
                    </div>
                  )}
                  {Number(selectedInvoice.sgstAmount) > 0 && (
                    <div className="flex justify-between text-slate-700">
                      <span className="font-sans">SGST (9.0%):</span>
                      <span>₹ {Number(selectedInvoice.sgstAmount).toFixed(2)}</span>
                    </div>
                  )}
                  {Number(selectedInvoice.igstAmount) > 0 && (
                    <div className="flex justify-between text-slate-700">
                      <span className="font-sans">IGST (18.0%):</span>
                      <span>₹ {Number(selectedInvoice.igstAmount).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-black border-t-2 border-slate-900 pt-1 text-slate-900">
                    <span className="font-sans uppercase">Total Invoice Value:</span>
                    <span>₹ {Number(selectedInvoice.totalAmount).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="border-t-2 border-slate-900 mt-6 pt-2 flex justify-between text-[10px]">
                <div>Receiver Signatory: _________________________</div>
                <div className="text-right">
                  <div className="font-bold uppercase">FOR BUILDRICH SCAFFOLDING</div>
                  <div className="mt-8">Authorised Signatory</div>
                </div>
              </div>
            </div>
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

            <div className="space-y-3">
              <label className="crm-section-title mb-0">Select Billing Month & Year</label>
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
                <span>{generatingDealId === dealBillingModal.id ? 'Generating...' : 'Confirm & Generate Draft Invoice'}</span>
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
          title="Run Scheduled Monthly Draft Billing"
          message="Run scheduled monthly draft billing for all active deals and dispatches for the previous calendar month (October 2026)?"
          confirmLabel="Execute Draft Billing"
          variant="primary"
          onConfirm={confirmRunMonthlyBilling}
          onCancel={() => setShowMonthlyBillingModal(false)}
        />
      )}
    </div>
  );
};
