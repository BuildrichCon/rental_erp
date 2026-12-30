import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import { ExportDataButton } from '../../components/ExportDataButton';
import { resolveTemplateSettings } from '../../lib/templateSettings';
import { resolveConsignee } from '../../lib/consignee';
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
  Edit2,
  FileSpreadsheet,
} from 'lucide-react';
import { ChallanPreviewAndShareModal } from './ChallanPreviewAndShareModal';
import { CreateDeliveryChallanModal } from './CreateDeliveryChallanModal';
import { BulkImportLegacyModal } from '../accounts/BulkImportLegacyModal';
import { ConfirmModal } from '../../components/ConfirmModal';
import { PaginationBar } from '../../components/PaginationBar';

export const DeliveryChallansPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStoreUser = user?.role === 'STORE' || user?.role === 'ADMIN';

  const [challans, setChallans] = useState<any[]>([]);
  const [selectedChallan, setSelectedChallan] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);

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

  // Edit Delivery Challan Modal State
  const [editingChallan, setEditingChallan] = useState<any | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState<{
    challanNumber: string;
    challanDate: string;
    poNumber: string;
    poDate: string;
    vehicleNumber: string;
    driverName: string;
    driverPhone: string;
    transporter: string;
    siteAddress: string;
    notes: string;
    items: { id: string; materialId: string; name: string; uom: string; quantity: number; remarks: string }[];
  }>({
    challanNumber: '',
    challanDate: '',
    poNumber: '',
    poDate: '',
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    transporter: '',
    siteAddress: '',
    notes: '',
    items: [],
  });

  const openEditModal = (c: any) => {
    setEditingChallan(c);
    setEditForm({
      challanNumber: c.challanNumber || '',
      challanDate: c.challanDate ? new Date(c.challanDate).toISOString().split('T')[0] : '',
      poNumber: c.poNumber || c.deal?.poNumber || '',
      poDate: c.poDate
        ? new Date(c.poDate).toISOString().split('T')[0]
        : c.deal?.poDate
        ? new Date(c.deal.poDate).toISOString().split('T')[0]
        : '',
      vehicleNumber: c.vehicleNumber || '',
      driverName: c.driverName || '',
      driverPhone: c.driverPhone || '',
      transporter: c.transporter || '',
      siteAddress: c.siteAddress || c.deal?.siteAddress || '',
      notes: c.notes || '',
      items: (c.items || []).map((it: any) => ({
        id: it.id,
        materialId: it.materialId,
        name: it.material?.name || 'Material',
        uom: it.material?.uom || it.uom || 'Nos',
        quantity: Number(it.quantity ?? it.dispatchedQty ?? 0),
        remarks: it.remarks && !/^good condition$/i.test(it.remarks.trim()) ? it.remarks : '',
      })),
    });
  };

  const handleSaveEditChallan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChallan) return;
    const trimmedNo = editForm.challanNumber.trim();
    const isDuplicateDc = challans.some(
      (c) => c.id !== editingChallan.id && c.challanNumber?.trim().toLowerCase() === trimmedNo.toLowerCase()
    );
    if (isDuplicateDc) {
      toast.error(`Duplicate DC number not allowed: ${trimmedNo} already exists.`);
      return;
    }
    setSavingEdit(true);
    try {
      const res = await apiRequest(`/delivery-challans/${editingChallan.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          challanNumber: editForm.challanNumber.trim(),
          challanDate: editForm.challanDate ? new Date(editForm.challanDate).toISOString() : undefined,
          poNumber: editForm.poNumber.trim() || null,
          poDate: editForm.poDate ? new Date(editForm.poDate).toISOString() : null,
          vehicleNumber: editForm.vehicleNumber.trim().toUpperCase(),
          driverName: editForm.driverName.trim(),
          driverPhone: editForm.driverPhone.trim(),
          transporter: editForm.transporter.trim(),
          siteAddress: editForm.siteAddress.trim(),
          notes: editForm.notes.trim() || null,
          items: editForm.items.map((it) => ({
            id: it.id,
            materialId: it.materialId,
            quantity: Number(it.quantity),
            remarks: it.remarks.trim() || null,
          })),
        }),
      });
      toast.success(`Delivery Challan ${res.deliveryChallan?.challanNumber || editForm.challanNumber} updated!`);
      setEditingChallan(null);
      fetchChallans();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update delivery challan');
    } finally {
      setSavingEdit(false);
    }
  };

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [ackFilter, setAckFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  const [ackFormData, setAckFormData] = useState({
    ackStatus: 'STAMPED_COPY_RECEIVED',
    customerSignName: '',
    stampedCopyUrl: '',
    dispatchEmailSent: true,
  });

  useEffect(() => {
    fetchChallans(page, limit);
  }, [page, limit]);

  const fetchChallans = (targetPage?: number, targetLimit?: number) => {
    const p = typeof targetPage === 'number' ? targetPage : page;
    const l = typeof targetLimit === 'number' ? targetLimit : limit;
    setLoading(true);
    apiRequest(`/delivery-challans?page=${p}&limit=${l}`)
      .then((res) => {
        setChallans(res.challans || []);
        if (res.pagination) setPagination(res.pagination);
      })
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
            onClick={() => fetchChallans()}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            title="Refresh Challans"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-slate-900' : ''}`} />
          </button>
          <ExportDataButton dataset="delivery-challans" label="Export DCs" />
          {isStoreUser && (
            <>
              <button
                onClick={() => setShowBulkImportModal(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                title="Bulk import delivery & inward challans from dynamic Stock CSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Bulk Import CSV</span>
              </button>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New delivery challan</span>
              </button>
            </>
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
                      {isStoreUser && (
                        <button
                          disabled={Boolean(c.isSentToAccounts || c.deal?.isSentToAccounts)}
                          onClick={() => !(c.isSentToAccounts || c.deal?.isSentToAccounts) && openEditModal(c)}
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                            c.isSentToAccounts || c.deal?.isSentToAccounts
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200 cursor-pointer'
                          }`}
                          title={
                            c.isSentToAccounts || c.deal?.isSentToAccounts
                              ? 'Locked: Forwarded to Accounts / Invoice'
                              : 'Edit Delivery Challan details, date, PO, address & remarks'
                          }
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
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
            {(() => {
              const tpl = resolveTemplateSettings(selectedChallan.company?.templateSettings, 'DC');
              const leftPartyCol = (
                <div className={`${tpl.headerPlacement === 'company-left' ? 'border-r' : ''} border-slate-800 divide-y divide-slate-800`}>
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
                      selectedChallan.company?.logoUrl || selectedChallan.company?.iconUrl ? (
                        <img
                          src={selectedChallan.company.logoUrl || selectedChallan.company.iconUrl}
                          alt="Company Logo"
                          style={{ height: `${tpl.logoSizePx}px`, maxWidth: `${Math.round(tpl.logoSizePx * 2.2)}px` }}
                          className="object-contain border border-slate-300 p-0.5 bg-white shrink-0"
                        />
                      ) : (
                        <div
                          style={{ width: `${tpl.logoSizePx}px`, height: `${tpl.logoSizePx}px` }}
                          className="border border-slate-800 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0"
                        >
                          {selectedChallan.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                        </div>
                      )
                    )}
                    <div>
                      <div className="font-bold" style={{ fontSize: `${tpl.baseFontSizePx + 1}px` }}>
                        {selectedChallan.company?.legalName || 'Buildrich Scaffolding'}
                      </div>
                      <div>{selectedChallan.company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School,'}</div>
                      <div>{selectedChallan.company?.addressLine2 || 'Marunji Road, Marunji (Wakad),'}</div>
                      <div>{selectedChallan.company?.city ? `${selectedChallan.company.city} - ${selectedChallan.company.pincode || '411057'}` : 'Tal. Mulshi, Dist. Pune - 411057'}</div>
                      <div>GSTIN/UIN: <span className="font-semibold">{selectedChallan.company?.gstin || '27BXXPS0749B1Z0'}</span></div>
                      <div>State Name : {selectedChallan.company?.state || 'Maharashtra'}, Code : {selectedChallan.company?.stateCode || '27'}</div>
                    </div>
                  </div>

                  <div className="p-2 leading-snug text-black">
                    <div className="text-[10px] font-bold text-black">Consignee (Ship to)</div>
                    {(() => {
                      const consignee = resolveConsignee(
                        selectedChallan.deal,
                        selectedChallan.deal?.customer,
                        selectedChallan.siteAddress
                      );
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

                  <div className="p-2 leading-snug text-black">
                    <div className="text-[10px] font-bold text-black">Buyer (Bill to)</div>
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
              );

              const rightMetaCol = (
                <div className={`${tpl.headerPlacement === 'company-right' ? 'border-r border-black' : ''} flex flex-col text-black`}>
                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Delivery Challan No.</div>
                      <div className="font-normal text-black">{selectedChallan.challanNumber}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Dated</div>
                      <div className="font-normal text-black">{new Date(selectedChallan.challanDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-')}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Buyer&apos;s Order / Deal No.</div>
                      <div className="font-normal text-black">{selectedChallan.poNumber || selectedChallan.deal?.poNumber || selectedChallan.deal?.dealNumber || ''}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Dated</div>
                      <div className="font-normal text-black">
                        {(selectedChallan.poDate || selectedChallan.deal?.poDate || selectedChallan.deal?.createdAt)
                          ? new Date(selectedChallan.poDate || selectedChallan.deal?.poDate || selectedChallan.deal?.createdAt)
                              .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })
                              .replace(/ /g, '-')
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Vehicle No.</div>
                      <div className="font-normal text-black">{selectedChallan.vehicleNumber || '-'}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Driver Name &amp; Phone</div>
                      <div className="font-normal text-black">{selectedChallan.driverName || '-'} {selectedChallan.driverPhone ? `(${selectedChallan.driverPhone})` : ''}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Dispatched through</div>
                      <div className="font-normal text-black">{selectedChallan.transporterName || 'Road Transport'}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Destination</div>
                      <div className="font-normal text-black">{selectedChallan.siteAddress || selectedChallan.deal?.siteAddress || selectedChallan.deal?.siteCity || ''}</div>
                    </div>
                  </div>

                  <div className="p-1.5 flex-1 flex flex-col">
                    <div className="text-[10px] font-bold text-black">Terms of Delivery</div>
                    <div className="text-[10px] text-black mt-0.5">Returnable Scaffolding Material - Not For Sale</div>
                    <div className="flex-1 flex items-center justify-center py-2">
                      <span
                        className="inline-block border-2 border-red-600 text-red-600 font-black uppercase tracking-widest text-[11px] px-3 py-1 rounded-xs -rotate-2 select-none"
                        style={{ color: '#dc2626', borderColor: '#dc2626' }}
                      >
                        RETURNABLE MATERIAL
                      </span>
                    </div>
                  </div>
                </div>
              );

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
                      Delivery Challan
                    </div>
                    <div className="border border-black flex-1 flex flex-col">
                      <div className="grid grid-cols-2 border-b border-black shrink-0">
                        {tpl.headerPlacement === 'company-left' ? (
                          <>
                            {leftPartyCol}
                            {rightMetaCol}
                          </>
                        ) : (
                          <>
                            {rightMetaCol}
                            {leftPartyCol}
                          </>
                        )}
                      </div>

                      {/* Items Table */}
                      <table
                        className="border-collapse mx-auto shrink-0"
                        style={{ fontSize: `${tpl.baseFontSizePx}px`, width: `${tpl.tableWidthPct}%` }}
                      >
                        <thead>
                          <tr className="border-b border-black text-center font-normal">
                            <th className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.slColWidthPx}px` }}>Sl<br />No.</th>
                            <th className="border-r border-black text-left" style={{ padding: `${tpl.tablePaddingPx}px` }}>Description of<br />Goods / Materials</th>
                            <th className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} text-right`} style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.qtyColWidthPx}px` }}>Quantity</th>
                            {tpl.showRemarkColumn && (
                              <th className="text-left" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.remarkColWidthPx}px` }}>Remark</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {selectedChallan.items?.map((item: any, idx: number) => (
                            <tr key={item.id} className="align-top">
                              <td className="border-r border-black text-center" style={{ padding: `${tpl.tablePaddingPx}px` }}>{idx + 1}</td>
                              <td className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                                <div className="font-bold">{item.material?.name}</div>
                                {item.material?.size && <div className="italic text-[10px]">{item.material.size}</div>}
                              </td>
                              <td className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} text-right font-bold`} style={{ padding: `${tpl.tablePaddingPx}px` }}>
                                {Number(item.quantity ?? item.dispatchedQty ?? 0)} {item.material?.uom || item.uom || 'Nos'}
                              </td>
                              {tpl.showRemarkColumn && (
                                <td className="text-left text-[10px] text-black" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                                  {item.remarks && !/^good condition$/i.test(item.remarks.trim()) ? item.remarks : ''}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Empty table space expanding to push Total & Terms to bottom of A4 page */}
                      <div
                        className="flex-1 flex mx-auto"
                        style={{ width: `${tpl.tableWidthPct}%`, minHeight: `${tpl.tableSpacerPx}px` }}
                      >
                        <div className="border-r border-black shrink-0" style={{ width: `${tpl.slColWidthPx}px` }} />
                        <div className="border-r border-black flex-1" />
                        <div
                          className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} shrink-0`}
                          style={{ width: `${tpl.qtyColWidthPx}px` }}
                        />
                        {tpl.showRemarkColumn && (
                          <div className="shrink-0" style={{ width: `${tpl.remarkColWidthPx}px` }} />
                        )}
                      </div>

                      {/* Total Row */}
                      <table
                        className="border-collapse mx-auto shrink-0"
                        style={{ fontSize: `${tpl.baseFontSizePx}px`, width: `${tpl.tableWidthPct}%` }}
                      >
                        <tbody>
                          <tr className="border-t border-b border-black font-bold">
                            <td className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.slColWidthPx}px` }}></td>
                            <td className="border-r border-black text-right font-normal" style={{ padding: `${tpl.tablePaddingPx}px` }}>Total</td>
                            <td className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} text-right`} style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.qtyColWidthPx}px` }}>
                              {selectedChallan.items?.reduce((sum: number, it: any) => sum + Number(it.quantity ?? it.dispatchedQty ?? 0), 0)} Nos
                            </td>
                            {tpl.showRemarkColumn && (
                              <td className="text-center text-[10px] font-bold" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.remarkColWidthPx}px` }}>RETURNABLE MATERIAL</td>
                            )}
                          </tr>
                        </tbody>
                      </table>

                      {/* Terms & Declaration */}
                      {tpl.showTerms && (
                        <div className="p-2 border-b border-black text-[10px] shrink-0">
                          <div className="underline mb-0.5 font-semibold">Terms &amp; Conditions</div>
                          <ol className="list-decimal pl-4 space-y-0.5">
                            <li>If any scaffolding material is found damaged/scrap/lost, client has to pay replacement value.</li>
                            <li>Material should not be shifted from one site to another without permission.</li>
                            <li>Transportation (both side), loading, unloading, and installation in client scope.</li>
                          </ol>
                        </div>
                      )}

                      {/* Signatures Footer */}
                      <div className="grid grid-cols-2 shrink-0">
                        <div className="p-2 border-r border-black text-[10px] space-y-3">
                          <div>Name of Receiver: __________________________</div>
                          <div>Contact No: _______________________________</div>
                          <div>Receiver Sign &amp; Seal: _______________________</div>
                        </div>
                        <div className="p-2 flex flex-col justify-between min-h-[75px]">
                          <div className="font-bold text-[10px] text-right">for {selectedChallan.company?.legalName || 'Buildrich Scaffolding'}</div>
                          <div className="flex items-end justify-between text-[10px] mt-8 gap-2">
                            <div className="text-left">
                              <span className="font-semibold">Prepared By:</span>
                            </div>
                            <div className="text-right">Authorised Signatory</div>
                          </div>
                        </div>
                      </div>
                    </div>
                    {tpl.showFooterNote && (
                      <div className="text-center text-[10px] text-slate-700 mt-1.5">
                        This is a Computer Generated Delivery Challan
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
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

      {/* Bulk Import CSV Modal */}
      {showBulkImportModal && (
        <BulkImportLegacyModal
          isOpen={showBulkImportModal}
          onClose={() => setShowBulkImportModal(false)}
          onSuccess={() => {
            fetchChallans();
          }}
        />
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

      {/* Edit Delivery Challan Modal */}
      {editingChallan && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 bg-white shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">
                    Edit Delivery Challan: {editingChallan.challanNumber}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Update DC number, date, PO details, transport, site address &amp; item remarks/quantities
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingChallan(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditChallan} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="crm-label">DC Number *</label>
                  <input
                    type="text"
                    required
                    value={editForm.challanNumber}
                    onChange={(e) => setEditForm((p) => ({ ...p, challanNumber: e.target.value }))}
                    className={`crm-control font-mono font-semibold bg-white ${
                      challans.some(
                        (c) =>
                          c.id !== editingChallan.id &&
                          c.challanNumber?.trim().toLowerCase() === editForm.challanNumber.trim().toLowerCase()
                      )
                        ? 'crm-control-error'
                        : ''
                    }`}
                  />
                  {challans.some(
                    (c) =>
                      c.id !== editingChallan.id &&
                      c.challanNumber?.trim().toLowerCase() === editForm.challanNumber.trim().toLowerCase()
                  ) && (
                    <p className="crm-err">Duplicate DC number not allowed — this DC number already exists.</p>
                  )}
                </div>
                <div>
                  <label className="crm-label">DC Date *</label>
                  <input
                    type="date"
                    required
                    value={editForm.challanDate}
                    onChange={(e) => setEditForm((p) => ({ ...p, challanDate: e.target.value }))}
                    className="crm-control bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Buyer&apos;s Order / PO No.</label>
                  <input
                    type="text"
                    value={editForm.poNumber}
                    onChange={(e) => setEditForm((p) => ({ ...p, poNumber: e.target.value }))}
                    className="crm-control font-mono bg-white"
                    placeholder="e.g. PO-2026-105"
                  />
                </div>
                <div>
                  <label className="crm-label">PO Date</label>
                  <input
                    type="date"
                    value={editForm.poDate}
                    onChange={(e) => setEditForm((p) => ({ ...p, poDate: e.target.value }))}
                    className="crm-control bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="crm-label">Vehicle No. *</label>
                  <input
                    type="text"
                    required
                    value={editForm.vehicleNumber}
                    onChange={(e) => setEditForm((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
                    className="crm-control font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Driver Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.driverName}
                    onChange={(e) => setEditForm((p) => ({ ...p, driverName: e.target.value }))}
                    className="crm-control bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Driver Phone</label>
                  <input
                    type="text"
                    value={editForm.driverPhone}
                    onChange={(e) => setEditForm((p) => ({ ...p, driverPhone: e.target.value }))}
                    className="crm-control font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Transporter</label>
                  <input
                    type="text"
                    value={editForm.transporter}
                    onChange={(e) => setEditForm((p) => ({ ...p, transporter: e.target.value }))}
                    className="crm-control bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">Site / Delivery Address *</label>
                  <input
                    type="text"
                    required
                    value={editForm.siteAddress}
                    onChange={(e) => setEditForm((p) => ({ ...p, siteAddress: e.target.value }))}
                    className="crm-control bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Terms / Dispatch Notes</label>
                  <input
                    type="text"
                    value={editForm.notes}
                    onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))}
                    className="crm-control bg-white"
                  />
                </div>
              </div>

              {editForm.items.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-semibold text-slate-700">
                    Dispatched Materials &amp; Remarks
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="p-2 px-3">Material</th>
                        <th className="p-2 text-right w-28">Quantity</th>
                        <th className="p-2 px-3">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editForm.items.map((it, idx) => (
                        <tr key={it.id || it.materialId}>
                          <td className="p-2 px-3 font-medium text-slate-800">{it.name}</td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              min={1}
                              required
                              value={it.quantity}
                              onChange={(e) => {
                                const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                                setEditForm((p) => ({
                                  ...p,
                                  items: p.items.map((row, j) => (j === idx ? { ...row, quantity: val } : row)),
                                }));
                              }}
                              className="w-20 px-2 py-1 text-right font-mono font-bold border border-slate-200 rounded bg-white"
                            />
                          </td>
                          <td className="p-2 px-3">
                            <input
                              type="text"
                              value={it.remarks}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditForm((p) => ({
                                  ...p,
                                  items: p.items.map((row, j) => (j === idx ? { ...row, remarks: val } : row)),
                                }));
                              }}
                              placeholder="Optional remark"
                              className="w-full px-2 py-1 border border-slate-200 rounded bg-white"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingChallan(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="crm-btn-primary text-xs"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
