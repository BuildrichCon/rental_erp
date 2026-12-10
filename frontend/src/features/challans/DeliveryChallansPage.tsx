import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import {
  Printer,
  Eye,
  ShieldCheck,
  Share2,
  Plus,
  Truck,
  FileCheck,
  CheckCircle2,
  Download,
  UploadCloud,
  Trash2,
  X,
  Send,
  Search,
  RefreshCw,
} from 'lucide-react';
import { ChallanPreviewAndShareModal } from './ChallanPreviewAndShareModal';
import { CreateDeliveryChallanModal } from './CreateDeliveryChallanModal';
import { ConfirmModal } from '../../components/ConfirmModal';

export const DeliveryChallansPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStoreUser = user?.role === 'STORE' || user?.role === 'ADMIN';

  const [challans, setChallans] = useState<any[]>([]);
  const [selectedChallan, setSelectedChallan] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('create') === '1' && isStoreUser) {
      setShowCreateModal(true);
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, isStoreUser]);
  const [shareModalChallan, setShareModalChallan] = useState<any | null>(null);
  const [ackModalChallan, setAckModalChallan] = useState<any | null>(null);
  const [uploadedFile, setUploadedFile] = useState<{ name: string; size: number } | null>(null);
  const [viewingDocUrl, setViewingDocUrl] = useState<string | null>(null);
  const [sendingAccountsId, setSendingAccountsId] = useState<string | null>(null);
  const [sendToAccountsAfterAck, setSendToAccountsAfterAck] = useState(true);

  // Send to Accounts Confirmation Modal State
  const [accountsChallanConfirm, setAccountsChallanConfirm] = useState<{ id: string; challanNumber: string } | null>(null);
  const [showAccountsChallanModal, setShowAccountsChallanModal] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [ackFilter, setAckFilter] = useState('ALL');

  const [ackFormData, setAckFormData] = useState({
    ackStatus: 'STAMPED_COPY_RECEIVED',
    customerSignName: '',
    stampedCopyUrl: '',
    dispatchEmailSent: true,
  });

  useEffect(() => {
    fetchChallans();
  }, []);

  const fetchChallans = () => {
    setLoading(true);
    apiRequest('/delivery-challans')
      .then((res) => setChallans(res.challans || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load delivery challans');
      })
      .finally(() => setLoading(false));
  };

  const openPreview = (challanId: string) => {
    apiRequest(`/delivery-challans/${challanId}`)
      .then((res) => setSelectedChallan(res.challan))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load challan preview');
      });
  };

  const handleSendToAccounts = (challanId: string, challanNumber: string) => {
    setAccountsChallanConfirm({ id: challanId, challanNumber });
    setShowAccountsChallanModal(true);
  };

  const confirmSendChallanToAccounts = async () => {
    if (!accountsChallanConfirm) return;
    const challanId = accountsChallanConfirm.id;
    setSendingAccountsId(challanId);
    try {
      const res = await apiRequest(`/delivery-challans/${challanId}/send-to-accounts`, {
        method: 'POST',
      });
      toast.success(res.message || 'Challan and deal successfully sent to Accounts Department!');
      setShowAccountsChallanModal(false);
      setAccountsChallanConfirm(null);
      fetchChallans();
      if (selectedChallan && selectedChallan.id === challanId) {
        setSelectedChallan({ ...selectedChallan, isSentToAccounts: true });
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to send to Accounts Department.');
    } finally {
      setSendingAccountsId(null);
    }
  };

  const handleUpdateAck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackModalChallan) return;
    try {
      await apiRequest(`/delivery-challans/${ackModalChallan.id}/acknowledge`, {
        method: 'PATCH',
        body: JSON.stringify(ackFormData),
      });

      if (sendToAccountsAfterAck) {
        try {
          await apiRequest(`/delivery-challans/${ackModalChallan.id}/send-to-accounts`, {
            method: 'POST',
          });
        } catch (accErr) {
          console.warn('Auto send to accounts notice:', accErr);
        }
      }

      toast.success('Delivery acknowledgment status updated & processed successfully!');
      setAckModalChallan(null);
      fetchChallans();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update acknowledgment.');
    }
  };

  const filteredChallans = challans.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      (c.challanNumber && c.challanNumber.toLowerCase().includes(q)) ||
      (c.deal?.customer?.legalName && c.deal.customer.legalName.toLowerCase().includes(q)) ||
      (c.siteAddress && c.siteAddress.toLowerCase().includes(q)) ||
      (c.vehicleNumber && c.vehicleNumber.toLowerCase().includes(q)) ||
      (c.driverName && c.driverName.toLowerCase().includes(q));

    const matchAck =
      ackFilter === 'ALL' ||
      (ackFilter === 'PENDING' && !c.ackStatus) ||
      c.ackStatus === ackFilter;

    return matchQuery && matchAck;
  });

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 no-print">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Delivery Challans</h1>
            <span className="text-xs font-mono font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              Outward
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Official returnable material delivery challans and dispatch records for warehouse and transport
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={fetchChallans}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            title="Refresh Challans"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-slate-900' : ''}`} />
          </button>
          {isStoreUser && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New delivery challan</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-3 no-print">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search challan no, customer name, vehicle, driver, site..."
            style={{ paddingLeft: '2.25rem' }}
            className="w-full bg-slate-50 border border-slate-200 rounded-md !pl-9 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-medium"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={ackFilter}
            onChange={(e) => setAckFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer focus:outline-none focus:border-slate-400"
          >
            <option value="ALL">All acknowledgment statuses</option>
            <option value="STAMPED_COPY_RECEIVED">Stamped copy received</option>
            <option value="SIGNED_BY_DRIVER">Signed by driver</option>
            <option value="PENDING">Pending acknowledgment</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 font-mono pl-1">
          Showing <strong>{filteredChallans.length}</strong> {filteredChallans.length === 1 ? 'challan' : 'challans'}
        </div>
      </div>

      {/* Challans Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[850px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-4">Challan No</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Customer & Site</th>
                <th className="py-2.5 px-4">Vehicle / Driver</th>
                <th className="py-2.5 px-4">Transporter</th>
                <th className="py-2.5 px-4">Total Items</th>
                <th className="py-2.5 px-4">Acknowledgment</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-900" />
                    Loading delivery challans...
                  </td>
                </tr>
              ) : filteredChallans.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-400">
                    <Truck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No delivery challans found. {searchQuery ? 'Try clearing your search filters.' : 'Generate dispatch challans from approved rental deals.'}
                  </td>
                </tr>
              ) : (
                filteredChallans.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900">{c.challanNumber}</td>
                    <td className="py-3 px-4 text-slate-500 font-mono">{new Date(c.challanDate).toLocaleDateString('en-GB')}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{c.deal?.customer?.legalName}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">{c.siteAddress}</div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-medium text-slate-800">
                        {c.vehicleNumber}
                      </span>
                      <div className="text-[11px] text-slate-500 font-sans mt-0.5">
                        {c.driverName} ({c.driverPhone})
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{c.transporter}</td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-slate-900 tabular-nums">
                        {c.items.reduce((s: number, i: any) => s + i.quantity, 0)} units
                      </span>{' '}
                      <span className="text-slate-400 text-[11px]">({c.items.length} types)</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                            c.ackStatus === 'STAMPED_COPY_RECEIVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : c.ackStatus === 'SIGNED_BY_DRIVER'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {c.ackStatus === 'STAMPED_COPY_RECEIVED'
                            ? 'Stamped copy'
                            : c.ackStatus === 'SIGNED_BY_DRIVER'
                            ? 'Driver signed'
                            : 'Pending'}
                        </span>
                        {c.stampedCopyUrl && (
                          <button
                            onClick={() => setViewingDocUrl(resolveFileUrl(c.stampedCopyUrl))}
                            className="flex items-center space-x-1 text-[10px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 mt-1 transition-colors cursor-pointer"
                            title="View client stamped & signed delivery copy"
                          >
                            <FileCheck className="w-3 h-3 text-emerald-600" />
                            <span>View Signed Copy 📄</span>
                          </button>
                        )}
                        {isStoreUser && c.ackStatus === 'STAMPED_COPY_RECEIVED' && (
                          <button
                            onClick={() => {
                              setAckModalChallan(c);
                              setUploadedFile(null);
                              setAckFormData({
                                ackStatus: 'STAMPED_COPY_RECEIVED',
                                customerSignName: c.customerSignName || '',
                                stampedCopyUrl: c.stampedCopyUrl || '',
                                dispatchEmailSent: c.dispatchEmailSent ?? true,
                              });
                            }}
                            className="flex items-center space-x-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 mt-1 transition-colors cursor-pointer"
                            title="Re-upload signed & stamped DC copy"
                          >
                            <UploadCloud className="w-3 h-3 text-slate-500" />
                            <span>Re-upload Stamped</span>
                          </button>
                        )}
                        {c.dispatchEmailSent && (
                          <span className="block text-[10px] text-blue-700 font-semibold">
                            ✓ Confirmation Email Sent
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {c.isSentToAccounts ? (
                        <span
                          className="crm-tag crm-tag--accent"
                          title={
                            c.sentToAccountsAt
                              ? `Sent to Accounts on ${new Date(c.sentToAccountsAt).toLocaleString('en-GB')}`
                              : 'Sent to Accounts for Invoicing'
                          }
                        >
                          <CheckCircle2 className="w-3 h-3 text-blue-600" />
                          <span>Sent to Accounts</span>
                        </span>
                      ) : (
                        isStoreUser && (
                          c.ackStatus === 'STAMPED_COPY_RECEIVED' ? (
                            <button
                              onClick={() => handleSendToAccounts(c.id, c.challanNumber)}
                              disabled={sendingAccountsId === c.id}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all cursor-pointer"
                              title="Storekeeper: Send this delivery challan to Accounts Department for billing & update inventory"
                            >
                              <Send className="w-3 h-3" />
                              <span>{sendingAccountsId === c.id ? 'Sending...' : 'Send to Accounts'}</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                toast.warning(
                                  'Customer signed & stamped Delivery Challan is COMPULSORY before sending to Accounts. Please upload the stamped DC copy first.'
                                );
                                setAckModalChallan(c);
                                setUploadedFile(null);
                                setAckFormData({
                                  ackStatus: 'STAMPED_COPY_RECEIVED',
                                  customerSignName: c.customerSignName || '',
                                  stampedCopyUrl: c.stampedCopyUrl || '',
                                  dispatchEmailSent: c.dispatchEmailSent ?? true,
                                });
                              }}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-amber-50 text-slate-500 hover:text-amber-800 border border-slate-200 hover:border-amber-300 transition-colors cursor-pointer"
                              title="Upload Stamped DC copy first to enable Send to Accounts"
                            >
                              <UploadCloud className="w-3 h-3 text-amber-600" />
                              <span>Upload Stamped DC</span>
                            </button>
                          )
                        )
                      )}
                      {isStoreUser && !c.isSentToAccounts && c.ackStatus !== 'STAMPED_COPY_RECEIVED' && (
                        <button
                          onClick={() => {
                            setAckModalChallan(c);
                            setUploadedFile(null);
                            setAckFormData({
                              ackStatus: 'STAMPED_COPY_RECEIVED',
                              customerSignName: c.customerSignName || '',
                              stampedCopyUrl: c.stampedCopyUrl || '',
                              dispatchEmailSent: c.dispatchEmailSent ?? true,
                            });
                          }}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 transition-colors"
                          title="Upload client stamped DC copy and acknowledge"
                        >
                          <UploadCloud className="w-3.5 h-3.5 text-amber-600" />
                          <span>Upload Stamped DC</span>
                        </button>
                      )}
                      <button
                        onClick={() => setShareModalChallan(c)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                        title="Share PDF and dispatch notice via WhatsApp / Email"
                      >
                        <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Share / Download</span>
                      </button>
                      <button
                        onClick={() => openPreview(c.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View / Print</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Challan Document Modal / Print Layout */}
      {selectedChallan && (
        <div
          className={`fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:block print:bg-white print:p-0 ${
            shareModalChallan ? 'no-print' : ''
          }`}
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[95vh] overflow-y-auto p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-200 print:shadow-none print:border-none print:rounded-none print:max-w-none print:max-h-none print:overflow-visible print:p-0 print:bg-white">
            {/* Modal Controls */}
            <div className="flex justify-between items-center pb-4 mb-4 border-b border-slate-200 no-print">
              <span className="text-sm font-bold text-slate-800">Print Preview: {selectedChallan.challanNumber}</span>
              <div className="flex space-x-2">
                {selectedChallan.isSentToAccounts ? (
                  <span className="crm-tag crm-tag--accent">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Sent to Accounts</span>
                  </span>
                ) : (
                  isStoreUser && (
                    <button
                      onClick={() => handleSendToAccounts(selectedChallan.id, selectedChallan.challanNumber)}
                      disabled={sendingAccountsId === selectedChallan.id}
                      className="crm-btn-primary bg-indigo-600 hover:bg-indigo-700"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingAccountsId === selectedChallan.id ? 'Sending...' : 'Send to Accounts'}</span>
                    </button>
                  )
                )}
                <button
                  onClick={() => setShareModalChallan(selectedChallan)}
                  className="crm-btn-primary bg-emerald-600 hover:bg-emerald-700"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share PDF</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="crm-btn-primary"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Challan</span>
                </button>
                <button
                  onClick={() => setSelectedChallan(null)}
                  className="crm-btn-ghost"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Document Sheet (Exact Tally A4 Format) */}
            <div className="printable-sheet-container">
              <div
                className="printable-sheet bg-white text-slate-900 font-sans text-[11px] p-4 sm:p-6"
                style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
              >
                <div className="text-center font-bold text-sm mb-1.5 tracking-wide">Delivery Challan</div>
                <div className="border border-slate-800">
                  <div className="grid grid-cols-2 border-b border-slate-800">
                    {/* Left Column: Seller, Consignee (Ship to), Buyer (Bill to) */}
                    <div className="border-r border-slate-800 divide-y divide-slate-800">
                      <div className="p-2 leading-snug flex items-start space-x-2.5">
                        {selectedChallan.company?.logoUrl || selectedChallan.company?.iconUrl ? (
                          <img
                            src={selectedChallan.company.logoUrl || selectedChallan.company.iconUrl}
                            alt="Company Logo"
                            className="h-12 max-w-[110px] object-contain border border-slate-300 p-0.5 bg-white shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 border border-slate-800 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0">
                            {selectedChallan.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-xs">{selectedChallan.company?.legalName || 'Buildrich Scaffolding'}</div>
                          <div>{selectedChallan.company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School,'}</div>
                          <div>{selectedChallan.company?.addressLine2 || 'Marunji Road, Marunji (Wakad),'}</div>
                          <div>{selectedChallan.company?.city ? `${selectedChallan.company.city} - ${selectedChallan.company.pincode || '411057'}` : 'Tal. Mulshi, Dist. Pune - 411057'}</div>
                          <div>GSTIN/UIN: <span className="font-semibold">{selectedChallan.company?.gstin || '27BXXPS0749B1Z0'}</span></div>
                          <div>State Name : {selectedChallan.company?.state || 'Maharashtra'}, Code : {selectedChallan.company?.stateCode || '27'}</div>
                        </div>
                      </div>

                      <div className="p-2 leading-snug">
                        <div className="text-[10px] text-slate-600">Consignee (Ship to)</div>
                        <div className="font-bold">{selectedChallan.deal?.customer?.legalName}</div>
                        <div>{selectedChallan.siteAddress || selectedChallan.deal?.siteAddress || selectedChallan.deal?.customer?.shippingAddress || selectedChallan.deal?.customer?.billingAddress}</div>
                        <div>{selectedChallan.deal?.siteCity || selectedChallan.deal?.customer?.shippingCity || selectedChallan.deal?.customer?.billingCity || 'Pune'}</div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>GSTIN/UIN</span>
                          <span>: {selectedChallan.deal?.customer?.gstin || 'Unregistered / N/A'}</span>
                        </div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>State Name</span>
                          <span>: {selectedChallan.deal?.customer?.shippingState || selectedChallan.deal?.customer?.billingState || 'Maharashtra'}, Code : {selectedChallan.deal?.customer?.shippingStateCode || selectedChallan.deal?.customer?.billingStateCode || '27'}</span>
                        </div>
                      </div>

                      <div className="p-2 leading-snug">
                        <div className="text-[10px] text-slate-600">Buyer (Bill to)</div>
                        <div className="font-bold">{selectedChallan.deal?.customer?.legalName}</div>
                        <div>{selectedChallan.deal?.customer?.billingAddress || selectedChallan.deal?.siteAddress}</div>
                        <div>{selectedChallan.deal?.customer?.billingCity || selectedChallan.deal?.siteCity || 'Pune'}</div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>GSTIN/UIN</span>
                          <span>: {selectedChallan.deal?.customer?.gstin || 'Unregistered / N/A'}</span>
                        </div>
                        <div className="grid grid-cols-[90px_1fr]">
                          <span>State Name</span>
                          <span>: {selectedChallan.deal?.customer?.billingState || 'Maharashtra'}, Code : {selectedChallan.deal?.customer?.billingStateCode || '27'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Challan Metadata Grid */}
                    <div className="flex flex-col">
                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Delivery Challan No.</div>
                          <div className="font-bold">{selectedChallan.challanNumber}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Dated</div>
                          <div className="font-bold">{new Date(selectedChallan.challanDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-')}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Buyer&apos;s Order / Deal No.</div>
                          <div className="font-bold">{selectedChallan.poNumber || selectedChallan.deal?.poNumber || selectedChallan.deal?.dealNumber || ''}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Dated</div>
                          <div className="font-bold">
                            {(selectedChallan.poDate || selectedChallan.deal?.poDate || selectedChallan.deal?.createdAt)
                              ? new Date(selectedChallan.poDate || selectedChallan.deal?.poDate || selectedChallan.deal?.createdAt)
                                  .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })
                                  .replace(/ /g, '-')
                              : ''}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Vehicle No.</div>
                          <div className="font-bold">{selectedChallan.vehicleNumber || '-'}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Driver Name &amp; Phone</div>
                          <div className="font-bold">{selectedChallan.driverName || '-'} {selectedChallan.driverPhone ? `(${selectedChallan.driverPhone})` : ''}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-b border-slate-800">
                        <div className="p-1.5 border-r border-slate-800">
                          <div className="text-[10px] text-slate-600">Dispatched through</div>
                          <div className="font-bold">{selectedChallan.transporterName || 'Road Transport'}</div>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] text-slate-600">Destination</div>
                          <div className="font-bold">{selectedChallan.siteAddress || selectedChallan.deal?.siteAddress || selectedChallan.deal?.siteCity || ''}</div>
                        </div>
                      </div>

                      <div className="p-1.5 flex-1">
                        <div className="text-[10px] text-slate-600">Terms of Delivery</div>
                        <div className="text-[10px] mt-0.5">Returnable Scaffolding Material - Not For Sale</div>
                      </div>
                    </div>
                  </div>

                  {/* Items Table */}
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-800 text-center font-normal">
                        <th className="p-1.5 border-r border-slate-800 w-10">Sl<br />No.</th>
                        <th className="p-1.5 border-r border-slate-800 text-left">Description of<br />Goods / Materials</th>
                        <th className="p-1.5 border-r border-slate-800 w-24 text-right">Quantity</th>
                        <th className="p-1.5 w-36 text-left">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedChallan.items?.map((item: any, idx: number) => (
                        <tr key={item.id} className="align-top">
                          <td className="p-1.5 border-r border-slate-800 text-center">{idx + 1}</td>
                          <td className="p-1.5 border-r border-slate-800">
                            <div className="font-bold">{item.material?.name}</div>
                            {item.material?.size && <div className="italic text-[10px]">{item.material.size}</div>}
                          </td>
                          <td className="p-1.5 border-r border-slate-800 text-right font-bold">
                            {Number(item.quantity ?? item.dispatchedQty ?? 0)} {item.material?.uom || item.uom || 'Nos'}
                          </td>
                          <td className="p-1.5 text-left text-[10px] text-slate-700">
                            {item.remarks && !/^good condition$/i.test(item.remarks.trim()) ? item.remarks : ''}
                          </td>
                        </tr>
                      ))}
                      <tr className="h-10">
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td className="border-r border-slate-800"></td>
                        <td></td>
                      </tr>
                      <tr className="border-t border-b border-slate-800 font-bold">
                        <td className="p-1.5 border-r border-slate-800"></td>
                        <td className="p-1.5 border-r border-slate-800 text-right font-normal">Total</td>
                        <td className="p-1.5 border-r border-slate-800 text-right">
                          {selectedChallan.items?.reduce((sum: number, it: any) => sum + Number(it.quantity ?? it.dispatchedQty ?? 0), 0)} Nos
                        </td>
                        <td className="p-1.5 text-center text-[10px] font-bold">RETURNABLE MATERIAL</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Terms & Declaration */}
                  <div className="p-2 border-b border-slate-800 text-[10px]">
                    <div className="underline mb-0.5 font-semibold">Terms &amp; Conditions</div>
                    <ol className="list-decimal pl-4 space-y-0.5">
                      <li>If any scaffolding material is found damaged/scrap/lost, client has to pay replacement value.</li>
                      <li>Material should not be shifted from one site to another without permission.</li>
                      <li>Transportation (both side), loading, unloading, and installation in client scope.</li>
                    </ol>
                  </div>

                  {/* Signatures Footer */}
                  <div className="grid grid-cols-2">
                    <div className="p-2 border-r border-slate-800 text-[10px] space-y-3">
                      <div>Name of Receiver: __________________________</div>
                      <div>Contact No: _______________________________</div>
                      <div>Receiver Sign &amp; Seal: _______________________</div>
                    </div>
                    <div className="p-2 flex flex-col justify-between text-right min-h-[75px]">
                      <div className="font-bold text-[10px]">for {selectedChallan.company?.legalName || 'Buildrich Scaffolding'}</div>
                      <div className="text-[10px] mt-8">Authorised Signatory</div>
                    </div>
                  </div>
                </div>
                <div className="text-center text-[10px] text-slate-700 mt-1.5">
                  This is a Computer Generated Delivery Challan
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Acknowledgment Modal */}
      {ackModalChallan && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Delivery Challan Acknowledgment</h3>
                <p className="text-xs text-slate-500">
                  Receiver receipt sign-off, client stamped copy, and dispatch confirmation
                </p>
              </div>
              <button
                onClick={() => setAckModalChallan(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateAck} className="my-4 space-y-4 text-xs">
              <div>
                <label className="crm-label">
                  Acknowledgment Status <span className="text-rose-500">*</span>
                </label>
                <select
                  value={ackFormData.ackStatus}
                  onChange={(e) => setAckFormData({ ...ackFormData, ackStatus: e.target.value })}
                  className="crm-control font-semibold bg-white"
                  required
                >
                  <option value="STAMPED_COPY_RECEIVED">Stamped & Signed Copy Received (Customer Vehicle / Site)</option>
                  <option value="SIGNED_BY_DRIVER">Signed by Driver Only (In Transit)</option>
                  <option value="PENDING">Pending Acknowledgment</option>
                </select>
              </div>

              <div>
                <label className="crm-label">Receiver / Signatory Name</label>
                <input
                  type="text"
                  value={ackFormData.customerSignName}
                  onChange={(e) => setAckFormData({ ...ackFormData, customerSignName: e.target.value })}
                  placeholder="e.g. Ramesh Patil (Site Supervisor)"
                  className="crm-control bg-white"
                />
              </div>

              <div>
                <label className="crm-label">Upload Client Stamped & Signed Challan Copy (PDF / Image)</label>
                <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/60 text-center">
                  <input
                    type="file"
                    id="ack-file-upload"
                    accept=".pdf,image/png,image/jpeg,image/jpg"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setUploadedFile({ name: file.name, size: file.size });
                        const reader = new FileReader();
                        reader.onload = (loadEvt) => {
                          const base64 = loadEvt.target?.result as string;
                          setAckFormData((prev) => ({
                            ...prev,
                            stampedCopyUrl: base64,
                          }));
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    className="hidden"
                  />
                  {uploadedFile || ackFormData.stampedCopyUrl ? (
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-slate-200">
                      <div className="flex items-center space-x-2 truncate">
                        <FileCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">
                          {uploadedFile?.name || 'Uploaded_Signed_Challan.pdf'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedFile(null);
                          setAckFormData((prev) => ({ ...prev, stampedCopyUrl: '' }));
                        }}
                        className="text-rose-500 hover:text-rose-700 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label htmlFor="ack-file-upload" className="cursor-pointer block">
                      <UploadCloud className="w-8 h-8 text-slate-400 mx-auto mb-1" />
                      <span className="text-xs font-bold text-blue-600 hover:underline">Click to upload stamped challan copy</span>
                      <p className="text-[10px] text-slate-400 mt-1">Supports PDF, PNG, JPG (Max 10MB)</p>
                    </label>
                  )}
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ackFormData.dispatchEmailSent}
                    onChange={(e) => setAckFormData({ ...ackFormData, dispatchEmailSent: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Dispatch confirmation email copy sent to client (SOP 12)</span>
                </label>

                <label className="flex items-center space-x-2 text-indigo-700 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendToAccountsAfterAck}
                    onChange={(e) => setSendToAccountsAfterAck(e.target.checked)}
                    className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Send to Accounts Department for Invoicing after acknowledgment (SOP Step 13)</span>
                </label>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAckModalChallan(null)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crm-btn-primary"
                >
                  Save Acknowledgment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Delivery Challan Dispatch Modal */}
      {showCreateModal && (
        <CreateDeliveryChallanModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSuccess={(newChallan) => {
            fetchChallans();
            if (newChallan) {
              setSelectedChallan(newChallan);
              setShareModalChallan(newChallan);
            }
          }}
        />
      )}

      {/* Share / Preview Delivery Challan Modal */}
      {shareModalChallan && (
        <ChallanPreviewAndShareModal
          isOpen={Boolean(shareModalChallan)}
          onClose={() => setShareModalChallan(null)}
          challan={shareModalChallan}
          initialTab={selectedChallan?.id === shareModalChallan.id && !showCreateModal ? 'share' : 'preview'}
          onPrint={() => {
            setSelectedChallan(shareModalChallan);
            setTimeout(() => window.print(), 300);
          }}
        />
      )}

      {/* Viewer Modal for Stamped/Signed DC Copy */}
      {viewingDocUrl && (
        <div className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <FileCheck className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-sm">Client Stamped & Signed Delivery Challan Copy</h3>
              </div>
              <div className="flex items-center space-x-2">
                <a
                  href={viewingDocUrl}
                  download="Signed_Delivery_Challan"
                  style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
                  className="px-3 py-1 text-white rounded-lg text-xs font-medium flex items-center space-x-1 transition-opacity hover:opacity-90"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  onClick={() => setViewingDocUrl(null)}
                  className="text-white/70 hover:text-white p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 p-4 bg-slate-100 overflow-auto flex items-center justify-center min-h-[450px]">
              {(() => {
                const apiOrigin = (import.meta.env.VITE_API_URL || '').replace(/\/api\/v1\/?$/, '');
                const resolvedUrl =
                  viewingDocUrl.startsWith('data:') || viewingDocUrl.startsWith('http')
                    ? viewingDocUrl
                    : `${apiOrigin}${viewingDocUrl.startsWith('/') ? '' : '/'}${viewingDocUrl}`;

                if (resolvedUrl.startsWith('data:application/pdf') || resolvedUrl.toLowerCase().endsWith('.pdf')) {
                  return (
                    <iframe
                      src={resolvedUrl}
                      className="w-full h-[650px] rounded-lg border border-slate-300 bg-white"
                      title="Signed Delivery Challan PDF"
                    />
                  );
                }

                return (
                  <img
                    src={resolvedUrl}
                    alt="Signed Challan"
                    className="max-h-[650px] max-w-full rounded-lg shadow-md border border-slate-300 object-contain bg-white"
                    onError={(e) => {
                      const img = e.currentTarget;
                      img.style.display = 'none';
                      const fallback = img.nextElementSibling as HTMLElement | null;
                      if (fallback) fallback.style.display = 'block';
                    }}
                  />
                );
              })()}
              <div className="hidden text-center p-6 bg-white rounded-lg border border-slate-200 text-xs text-slate-600">
                <p className="font-semibold text-slate-800 mb-1">Preview not available for this file</p>
                <p>Click <strong>Download</strong> above to open the signed challan copy.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Send to Accounts Confirmation Modal */}
      {showAccountsChallanModal && (
        <ConfirmModal
          isOpen={showAccountsChallanModal}
          title="Handover Challan to Accounts"
          message={`Send Delivery Challan ${accountsChallanConfirm?.challanNumber} and its deal to Accounts Department for billing & invoicing?`}
          confirmLabel="Handover to Accounts"
          variant="primary"
          onConfirm={confirmSendChallanToAccounts}
          onCancel={() => {
            setShowAccountsChallanModal(false);
            setAccountsChallanConfirm(null);
          }}
        />
      )}
    </div>
  );
};
