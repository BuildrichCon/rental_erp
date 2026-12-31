import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import { ExportDataButton } from '../../components/ExportDataButton';
import { PdfBlobViewer } from '../../components/PdfBlobViewer';
import { useToast } from '../../context/ToastContext';
import {
  X,
  Building2,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Layers,
  FileText,
  FileCheck2,
  Receipt,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Truck,
  ArrowRight,
  Package,
  ShieldCheck,
  ShieldAlert,
  Plus,
  Upload,
  Edit2,
  Save,
  IndianRupee,
} from 'lucide-react';
import { ImportLegacyAccountModal } from '../accounts/ImportLegacyAccountModal';
import { EditDeliveryChallanModal } from '../challans/EditDeliveryChallanModal';
import { ShortfallBillingModal } from './ShortfallBillingModal';

interface CustomerAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  onViewDoc?: (doc: any) => void;
}

export const CustomerAccountModal: React.FC<CustomerAccountModalProps> = ({
  isOpen,
  onClose,
  customerId,
  onViewDoc,
}) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'rentals' | 'documents' | 'invoices' | 'statement' | 'rates'>('rentals');
  const [rateDrafts, setRateDrafts] = useState<Record<string, { monthly: string; daily: string }>>({});
  const [savingRates, setSavingRates] = useState(false);
  
  // Inline Preview States (Preview documents and invoices on the same page without redirect)
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [previewChallanId, setPreviewChallanId] = useState<string | null>(null);
  const [editingChallan, setEditingChallan] = useState<any | null>(null);
  const [shortfallModal, setShortfallModal] = useState<{
    deal: any;
    balanceItems: any[];
    existingProforma?: any | null;
  } | null>(null);
  const [showLegacyModal, setShowLegacyModal] = useState(false);

  const fetchCustomerAccount = async () => {
    if (!customerId) return;
    setLoading(true);
    try {
      const res = await apiRequest(`/customers/${customerId}`);
      setData(res);
      const nextDrafts: Record<string, { monthly: string; daily: string }> = {};
      (res?.customer?.deals || []).forEach((d: any) => {
        (d.items || []).forEach((it: any) => {
          if (!it.materialId) return;
          if (!nextDrafts[it.materialId]) {
            nextDrafts[it.materialId] = {
              monthly: String(Number(it.agreedMonthlyRate ?? 0)),
              daily: String(Number(it.agreedDailyRate ?? 0)),
            };
          }
        });
      });
      setRateDrafts(nextDrafts);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load customer account profile');
    } finally {
      setLoading(false);
    }
  };

  const handleReuploadKyc = (documentType: string, file: File) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Only PDF documents and Images (.pdf, .jpg, .png, .webp) are allowed');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must not exceed 10MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiRequest('/documents/upload', {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            documentType,
            originalName: file.name,
            mimeType: file.type,
            fileSize: file.size,
            fileKey: reader.result as string,
          }),
        });
        toast.success(`${documentType.replace(/_/g, ' ')} re-uploaded successfully!`);
        fetchCustomerAccount();
      } catch (err: any) {
        toast.error(err.message || 'Failed to re-upload document');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReuploadDcStamped = (challan: any, file: File) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Only PDF documents and Images (.pdf, .jpg, .png, .webp) are allowed');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must not exceed 10MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiRequest(`/delivery-challans/${challan.id}/acknowledge`, {
          method: 'PATCH',
          body: JSON.stringify({
            ackStatus: 'STAMPED_COPY_RECEIVED',
            customerSignName: challan.customerSignName || 'Client Authorized Signatory',
            stampedCopyUrl: reader.result as string,
            dispatchEmailSent: challan.dispatchEmailSent ?? true,
          }),
        });
        toast.success(`Signed copy for ${challan.challanNumber} uploaded!`);
        fetchCustomerAccount();
      } catch (err: any) {
        toast.error(err.message || 'Failed to upload signed DC copy');
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (isOpen && customerId) {
      fetchCustomerAccount();
    } else {
      setData(null);
    }
  }, [isOpen, customerId]);

  if (!isOpen) return null;

  const customer = data?.customer;
  const deals = customer?.deals || [];
  const documents = customer?.documents || [];
  const invoices = customer?.invoices || [];

  // Calculate high-level aggregated summary
  const totalInvoiced = invoices.reduce((acc: number, inv: any) => acc + Number(inv.totalAmount || 0), 0);
  const totalPaid = invoices.reduce((acc: number, inv: any) => acc + Number(inv.paidAmount || 0), 0);
  const totalOutstanding = invoices.reduce((acc: number, inv: any) => acc + Number(inv.outstandingAmount || 0), 0);

  // Collect all delivery challans across deals
  const deliveryChallans: any[] = [];
  const inwardChallans: any[] = [];
  const dealCommercialDocs: any[] = [];

  deals.forEach((deal: any) => {
    // Deal agreements & work orders
    if (deal.rentAgreementKey) {
      dealCommercialDocs.push({
        id: `ra-${deal.id}`,
        title: 'Rent Agreement',
        category: 'DEAL_AGREEMENT',
        fileKey: deal.rentAgreementKey,
        originalName: `Rent_Agreement_${deal.dealNumber}.pdf`,
        dealNumber: deal.dealNumber,
        date: deal.createdAt,
      });
    }
    if (deal.workOrderKey) {
      dealCommercialDocs.push({
        id: `wo-${deal.id}`,
        title: 'Work Order / PO',
        category: 'WORK_ORDER',
        fileKey: deal.workOrderKey,
        originalName: `Work_Order_${deal.dealNumber}.pdf`,
        dealNumber: deal.dealNumber,
        date: deal.createdAt,
      });
    }
    if (deal.depositReceiptUrl) {
      dealCommercialDocs.push({
        id: `sd-${deal.id}`,
        title: `Security Deposit Receipt (${deal.depositPaymentMethod || 'Advance'}${deal.depositUtrNumber ? ` - UTR: ${deal.depositUtrNumber}` : ''})`,
        category: 'SECURITY_DEPOSIT_RECEIPT',
        fileKey: deal.depositReceiptUrl,
        originalName: `Deposit_Receipt_${deal.dealNumber}.png`,
        dealNumber: deal.dealNumber,
        date: deal.depositPaymentDate || deal.createdAt,
        utr: deal.depositUtrNumber,
        amount: deal.securityDeposit,
      });
    }

    // Delivery Challans
    (deal.deliveryChallans || []).forEach((dc: any) => {
      deliveryChallans.push({
        ...dc,
        dealNumber: deal.dealNumber,
        dealSite: deal.siteAddress,
      });
    });

    // Inward Challans
    (deal.inwardChallans || []).forEach((ic: any) => {
      inwardChallans.push({
        ...ic,
        dealNumber: deal.dealNumber,
        dealSite: deal.siteAddress,
      });
    });
  });

  // Total collected and generated documents count
  const allDocumentsCount = documents.length + dealCommercialDocs.length + deliveryChallans.length + inwardChallans.length + invoices.length;

  // Group rented scaffolding materials across all deals / challans
  const rentedItemsMap = new Map<string, { code: string; name: string; uom: string; activeQty: number; monthlyRate: number }>();
  deals.forEach((deal: any) => {
    (deal.items || []).forEach((item: any) => {
      const mat = item.material;
      const key = item.materialId || mat?.code;
      const onSiteQty = (item.dispatchedQty || item.approvedQty || item.requestedQty || 0) - (item.returnedQty || 0);
      if (rentedItemsMap.has(key)) {
        const existing = rentedItemsMap.get(key)!;
        existing.activeQty += onSiteQty;
      } else {
        rentedItemsMap.set(key, {
          code: mat?.code || 'MAT',
          name: mat?.name || 'Scaffolding Item',
          uom: mat?.uom || 'Nos',
          activeQty: onSiteQty,
          monthlyRate: Number(item.agreedMonthlyRate || mat?.defaultMonthlyRate || 0),
        });
      }
    });
  });
  const rentedItemsList = Array.from(rentedItemsMap.values());

  const isComplianceComplete = data?.isComplianceComplete;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full border border-slate-200 my-6 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header: Company & Account Overview */}
        <div className="p-5 px-6 border-b border-slate-200 bg-white flex items-start justify-between shrink-0">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
              <Building2 className="w-5 h-5 text-slate-600" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {customer?.customerCode || 'ACCOUNT'}
                </span>
                <h3 className="font-semibold text-base text-slate-900 tracking-tight">
                  {customer?.legalName || 'Loading company account...'}
                </h3>
                {isComplianceComplete ? (
                  <span className="inline-flex items-center space-x-1 text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>KYC Verified</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center space-x-1 text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                    <ShieldAlert className="w-3 h-3 text-amber-600" />
                    <span>KYC Pending</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-slate-500">
                <span className="flex items-center space-x-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{customer?.contactPhone || '—'} ({customer?.contactPerson || 'Contact'})</span>
                </span>
                {customer?.contactEmail && (
                  <span className="flex items-center space-x-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>{customer.contactEmail}</span>
                  </span>
                )}
                <span className="flex items-center space-x-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate max-w-xs">{customer?.billingAddress || 'Pune, Maharashtra'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ExportDataButton dataset="customer-account" customerId={customerId} label="Export Account" />
            <button
              onClick={onClose}
              className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 px-6 bg-slate-50/70 border-b border-slate-200 shrink-0">
          <div className="rounded-lg border border-slate-200/80 bg-white p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Rented items on site</span>
            <span className="text-base font-semibold text-slate-900 tabular-nums">
              {rentedItemsList.reduce((acc, i) => acc + i.activeQty, 0)} Nos
            </span>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-white p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Active deals</span>
            <span className="text-base font-semibold text-slate-900 tabular-nums">
              {deals.filter((d: any) => d.status === 'ACTIVE_RENTAL' || d.status === 'CONFIRMED').length} / {deals.length}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-white p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Total documents</span>
            <span className="text-base font-semibold text-slate-900 tabular-nums">
              {allDocumentsCount} files
            </span>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-white p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Outstanding balance</span>
            <span className={`text-base font-semibold tabular-nums ${totalOutstanding > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
              ₹{totalOutstanding.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 px-6 bg-white shrink-0">
          <button
            onClick={() => setActiveTab('rentals')}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'rentals'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Rented materials & deals ({rentedItemsList.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('documents')}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'documents'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>All Documents & Records ({allDocumentsCount})</span>
          </button>
          <button
            onClick={() => setActiveTab('invoices')}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'invoices'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Invoices & billing ({invoices.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('statement')}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'statement'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Stock Statement</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rates')}
            className={`py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === 'rates'
                ? 'border-slate-900 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <IndianRupee className="w-3.5 h-3.5" />
            <span>Material Rates</span>
          </button>
        </div>

        {/* Tab Content Panes */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {loading ? (
            <div className="text-center py-12 text-slate-400">Loading company records...</div>
          ) : (
            <>
              {/* TAB 1: Rented Materials & Active Deals */}
              {activeTab === 'rentals' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide mb-2">
                      Rented scaffolding materials inventory
                    </h4>
                    {rentedItemsList.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                        No rented materials recorded yet for this client account.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="p-2.5 px-3">Item code</th>
                              <th className="p-2.5">Scaffolding description</th>
                              <th className="p-2.5 text-right">Active on-site qty</th>
                              <th className="p-2.5 text-right">Agreed monthly rate</th>
                              <th className="p-2.5 text-right px-3">Est. monthly rental</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {rentedItemsList.map((item, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                <td className="p-2.5 px-3 font-mono font-medium text-slate-700">{item.code}</td>
                                <td className="p-2.5 font-medium text-slate-900">{item.name}</td>
                                <td className="p-2.5 text-right font-bold text-slate-900 tabular-nums">
                                  {item.activeQty} {item.uom}
                                </td>
                                <td className="p-2.5 text-right font-mono text-slate-600 tabular-nums">
                                  ₹{item.monthlyRate.toLocaleString('en-IN')}/{item.uom}
                                </td>
                                <td className="p-2.5 text-right px-3 font-bold text-slate-900 tabular-nums">
                                  ₹{(item.activeQty * item.monthlyRate).toLocaleString('en-IN')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Deals List */}
                  <div>
                    <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide mb-2">
                      Associated rental contracts & deals ({deals.length})
                    </h4>
                    {deals.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                        No deals initiated yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {deals.map((deal: any) => (
                          <div
                            key={deal.id}
                            className="p-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between"
                          >
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="font-mono font-semibold text-slate-900">{deal.dealNumber}</span>
                                <span className="text-[11px] font-medium px-2 py-0.2 rounded border bg-slate-50 text-slate-700 border-slate-200">
                                  {deal.status.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Site: {deal.siteAddress || 'Site'} • {deal.items?.length || 0} material line items
                              </p>
                            </div>
                            <div className="text-right">
                              <span className="text-xs font-semibold text-slate-900 block tabular-nums">
                                ₹{Number(deal.agreedMonthlyRental || 0).toLocaleString('en-IN')} /mo
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                Advance: ₹{Number(deal.advanceDepositAmount || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: All Collected & Generated Documents */}
              {activeTab === 'documents' && (
                <div className="space-y-6">
                  {/* Category 1: Collected KYC & Customer Compliance Documents */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                      <div className="flex items-center space-x-2">
                        <FileCheck2 className="w-4 h-4 text-emerald-600" />
                        <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide">
                          1. Collected KYC & Registration Documents ({documents.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Rule D KYC Compliance Files
                      </span>
                    </div>

                    {documents.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                        No customer KYC documents collected yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {documents.map((doc: any) => {
                          const isVerified = doc.verificationStatus === 'VERIFIED';
                          return (
                            <div
                              key={doc.id}
                              className="p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors space-y-2 flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-xs text-slate-900 truncate">
                                    {doc.documentType.replace(/_/g, ' ')}
                                  </span>
                                  <span
                                    className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                      isVerified
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-amber-50 text-amber-700 border-amber-200'
                                    }`}
                                  >
                                    {isVerified ? (
                                      <>
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                        <span>Verified</span>
                                      </>
                                    ) : (
                                      <>
                                        <Clock className="w-3 h-3 text-amber-600" />
                                        <span>Pending verification</span>
                                      </>
                                    )}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 truncate mt-1">
                                  File: <span className="font-mono text-slate-700">{doc.originalName || 'document'}</span>
                                </p>
                                {doc.verifiedAt && (
                                  <p className="text-[10px] text-slate-400 mt-0.5">
                                    Verified on {new Date(doc.verifiedAt).toLocaleDateString('en-IN')}
                                  </p>
                                )}
                              </div>

                              <div className="pt-2 border-t border-slate-100 flex items-center justify-end space-x-2">
                                {doc.fileKey && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(doc)}
                                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3 text-slate-500" />
                                    <span>View document</span>
                                  </button>
                                )}
                                <label className="inline-flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer">
                                  <Upload className="w-3 h-3 text-slate-600" />
                                  <span>{doc.fileKey ? 'Re-upload' : 'Upload'}</span>
                                  <input
                                    type="file"
                                    className="hidden"
                                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleReuploadKyc(doc.documentType, file);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Category 2: Signed Rental Agreements & Client Work Orders */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                      <div className="flex items-center space-x-2">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide">
                          2. Signed Rent Agreements & Work Orders ({dealCommercialDocs.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Executed Commercial Deal Contracts
                      </span>
                    </div>

                    {dealCommercialDocs.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                        No signed rent agreements or work orders uploaded for this client yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {dealCommercialDocs.map((cd: any) => (
                          <div
                            key={cd.id}
                            className="p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors space-y-2 flex flex-col justify-between"
                          >
                            <div>
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-xs text-slate-900 truncate">
                                  {cd.title}
                                </span>
                                <span className="font-mono text-[10px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                  {cd.dealNumber}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate mt-1">
                                File: <span className="font-mono text-slate-700">{cd.originalName}</span>
                              </p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                Uploaded on {new Date(cd.date).toLocaleDateString('en-IN')}
                              </p>
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-end space-x-2">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(cd)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-slate-500" />
                                <span>View document</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Category 3: Generated Delivery Challans (Outward Dispatch) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                      <div className="flex items-center space-x-2">
                        <Truck className="w-4 h-4 text-purple-600" />
                        <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide">
                          3. Generated Delivery Challans & Signed Copies ({deliveryChallans.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Material Dispatch Proofs & Stamped Receipts
                      </span>
                    </div>

                    {deliveryChallans.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                        No delivery challans generated for this client yet.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="p-2.5 px-3">Challan no</th>
                              <th className="p-2.5">Date</th>
                              <th className="p-2.5">Deal</th>
                              <th className="p-2.5">Vehicle & Driver</th>
                              <th className="p-2.5 text-center">Receipt Status</th>
                              <th className="p-2.5 text-right px-3">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {deliveryChallans.map((dc: any) => {
                              const isStamped = dc.ackStatus === 'STAMPED_COPY_RECEIVED';
                              return (
                                <tr key={dc.id} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="p-2.5 px-3 font-mono font-medium text-slate-900">
                                    {dc.challanNumber}
                                  </td>
                                  <td className="p-2.5 text-slate-600">
                                    {dc.challanDate ? new Date(dc.challanDate).toLocaleDateString('en-IN') : '—'}
                                  </td>
                                  <td className="p-2.5 font-mono text-slate-600 text-[11px]">
                                    {dc.dealNumber}
                                  </td>
                                  <td className="p-2.5 text-slate-600">
                                    <div>{dc.vehicleNumber || '—'}</div>
                                    <div className="text-[10px] text-slate-400">{dc.driverName}</div>
                                  </td>
                                  <td className="p-2.5 text-center">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                        isStamped
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-amber-50 text-amber-700 border-amber-200'
                                      }`}
                                    >
                                      {isStamped ? 'Signed & Stamped' : 'Pending Stamped Copy'}
                                    </span>
                                  </td>
                                  <td className="p-2.5 text-right px-3 space-x-1.5 whitespace-nowrap">
                                    {dc.stampedCopyUrl && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewDoc({
                                            title: `Signed DC ${dc.challanNumber}`,
                                            originalName: `stamped_${dc.challanNumber}.pdf`,
                                            fileKey: dc.stampedCopyUrl,
                                          })
                                        }
                                        className="inline-flex items-center space-x-1 px-2 py-1 rounded text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                                        title="View customer signed & stamped physical delivery copy"
                                      >
                                        <FileCheck2 className="w-3 h-3 text-emerald-700" />
                                        <span>Signed Copy</span>
                                      </button>
                                    )}
                                    <label
                                      className="inline-flex items-center space-x-1 px-2 py-1 rounded text-xs font-medium border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                                      title={dc.stampedCopyUrl ? 'Re-upload stamped copy' : 'Upload stamped copy'}
                                    >
                                      <Upload className="w-3 h-3 text-slate-600" />
                                      <span>{dc.stampedCopyUrl ? 'Re-upload' : 'Upload Signed'}</span>
                                      <input
                                        type="file"
                                        className="hidden"
                                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) handleReuploadDcStamped(dc, file);
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => setEditingChallan(dc)}
                                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                      title="Edit Delivery Challan and sync changes to Deal, Stock & Invoices"
                                    >
                                      <Edit2 className="w-3 h-3 text-slate-600" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewChallanId(dc.id)}
                                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3 text-slate-500" />
                                      <span>View Challan</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Category 4: Generated Monthly Tax Invoices */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                      <div className="flex items-center space-x-2">
                        <Receipt className="w-4 h-4 text-emerald-600" />
                        <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide">
                          4. Generated Monthly Tax Invoices ({invoices.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Total Billed: ₹{totalInvoiced.toLocaleString('en-IN')}
                      </span>
                    </div>

                    {invoices.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                        No monthly invoices generated for this client yet.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="p-2.5 px-3">Invoice no</th>
                              <th className="p-2.5">Date</th>
                              <th className="p-2.5 text-right">Invoice amount</th>
                              <th className="p-2.5 text-right">Paid</th>
                              <th className="p-2.5 text-right">Outstanding</th>
                              <th className="p-2.5 text-center">Status</th>
                              <th className="p-2.5 text-right px-3">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {invoices.map((inv: any) => (
                              <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                                <td className="p-2.5 px-3 font-mono font-medium text-slate-900">
                                  {inv.invoiceNumber}
                                </td>
                                <td className="p-2.5 text-slate-600">
                                  {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '—'}
                                </td>
                                <td className="p-2.5 text-right font-bold text-slate-900 tabular-nums">
                                  ₹{Number(inv.totalAmount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="p-2.5 text-right font-mono text-emerald-700 tabular-nums">
                                  ₹{Number(inv.paidAmount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="p-2.5 text-right font-mono font-bold text-rose-700 tabular-nums">
                                  ₹{Number(inv.outstandingAmount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="p-2.5 text-center">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                      inv.status === 'PAID'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-amber-50 text-amber-700 border-amber-200'
                                    }`}
                                  >
                                    {inv.status}
                                  </span>
                                </td>
                                <td className="p-2.5 text-right px-3">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewInvoiceId(inv.id)}
                                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3 text-slate-500" />
                                    <span>View Invoice</span>
                                  </button>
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

              {/* TAB 3: Invoices & Billing */}
              {activeTab === 'invoices' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide">
                      Issued rental invoices
                    </h4>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Total invoiced: ₹{totalInvoiced.toLocaleString('en-IN')}
                    </span>
                  </div>

                  {invoices.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                      No invoices issued yet for this company account.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                          <tr>
                            <th className="p-2.5 px-3">Invoice no</th>
                            <th className="p-2.5">Date</th>
                            <th className="p-2.5">Billing cycle</th>
                            <th className="p-2.5 text-right">Invoice amount</th>
                            <th className="p-2.5 text-right">Paid</th>
                            <th className="p-2.5 text-right">Outstanding</th>
                            <th className="p-2.5 text-center px-2">Payment status</th>
                            <th className="p-2.5 text-right px-3">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {invoices.map((inv: any) => (
                            <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="p-2.5 px-3 font-mono font-medium text-slate-800">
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
                              <td className="p-2.5 text-slate-600">
                                {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '—'}
                              </td>
                              <td className="p-2.5 text-slate-500 text-[11px]">
                                {inv.rentalDays ? `${inv.rentalDays} days` : 'Monthly'}
                              </td>
                              <td className="p-2.5 text-right font-bold text-slate-900 tabular-nums">
                                ₹{Number(inv.totalAmount || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="p-2.5 text-right font-mono text-emerald-700 tabular-nums">
                                ₹{Number(inv.paidAmount || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="p-2.5 text-right font-mono text-rose-600 tabular-nums">
                                ₹{Number(inv.outstandingAmount || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="p-2.5 text-center px-2">
                                <span
                                  className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-medium border ${
                                    inv.status === 'PAID'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : inv.status === 'PARTIALLY_PAID'
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {inv.status === 'PAID' ? (
                                    <>
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>Paid</span>
                                    </>
                                  ) : inv.status === 'PARTIALLY_PAID' ? (
                                    <>
                                      <Clock className="w-3 h-3 text-blue-600" />
                                      <span>Partially paid</span>
                                    </>
                                  ) : (
                                    <>
                                      <AlertCircle className="w-3 h-3 text-amber-600" />
                                      <span>Unpaid</span>
                                    </>
                                  )}
                                </span>
                              </td>
                              <td className="p-2.5 text-right px-3">
                                <button
                                  type="button"
                                  onClick={() => setPreviewInvoiceId(inv.id)}
                                  className="inline-flex items-center space-x-1 px-2 py-1 text-xs font-medium rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                  title="View Tax Invoice on this page"
                                >
                                  <Eye className="w-3 h-3 text-slate-500" />
                                  <span>View</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Client Stock Statement Report (Outward / Inward Matrix + Excel Export) */}
              {activeTab === 'statement' && (() => {
                const matMap = new Map<string, { id: string; name: string }>();
                deliveryChallans.forEach((dc: any) => {
                  (dc.items || []).forEach((it: any) => {
                    if (it.materialId && !matMap.has(it.materialId)) {
                      matMap.set(it.materialId, {
                        id: it.materialId,
                        name: it.material?.name || 'Material',
                      });
                    }
                  });
                });
                inwardChallans.forEach((ic: any) => {
                  (ic.items || []).forEach((it: any) => {
                    if (it.materialId && !matMap.has(it.materialId)) {
                      matMap.set(it.materialId, {
                        id: it.materialId,
                        name: it.material?.name || 'Material',
                      });
                    }
                  });
                });
                deals.forEach((d: any) => {
                  (d.items || []).forEach((it: any) => {
                    if (it.materialId && !matMap.has(it.materialId)) {
                      matMap.set(it.materialId, {
                        id: it.materialId,
                        name: it.material?.name || 'Material',
                      });
                    }
                  });
                });
                const matCols = Array.from(matMap.values());

                const outwardTotals: Record<string, number> = {};
                const inwardTotals: Record<string, number> = {};
                matCols.forEach((m) => {
                  outwardTotals[m.id] = 0;
                  inwardTotals[m.id] = 0;
                });

                const outwardRows: Array<{
                  id: string;
                  date: string;
                  srNo: string;
                  location: string;
                  qtyByMat: Record<string, number>;
                }> = [];

                deliveryChallans.forEach((dc: any) => {
                  const qtyByMat: Record<string, number> = {};
                  (dc.items || []).forEach((it: any) => {
                    if (it.materialId) {
                      const q = Number(it.dispatchedQty ?? it.quantity ?? 0);
                      qtyByMat[it.materialId] = (qtyByMat[it.materialId] || 0) + q;
                      outwardTotals[it.materialId] = (outwardTotals[it.materialId] || 0) + q;
                    }
                  });
                  outwardRows.push({
                    id: dc.id,
                    date: new Date(dc.challanDate || dc.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-'),
                    srNo: dc.challanNumber,
                    location: dc.dealSite || customer?.shippingAddress || '',
                    qtyByMat,
                  });
                });

                // Include Deals that have no Delivery Challans yet so Stock Statement always matches Rented Materials & Deals
                deals.forEach((d: any) => {
                  if ((d.deliveryChallans || []).length === 0 && (d.items || []).length > 0) {
                    const qtyByMat: Record<string, number> = {};
                    (d.items || []).forEach((it: any) => {
                      if (it.materialId) {
                        const q = Number(it.dispatchedQty || it.approvedQty || it.requestedQty || 0);
                        qtyByMat[it.materialId] = (qtyByMat[it.materialId] || 0) + q;
                        outwardTotals[it.materialId] = (outwardTotals[it.materialId] || 0) + q;
                      }
                    });
                    outwardRows.push({
                      id: `deal-${d.id}`,
                      date: new Date(d.rentalStartDate || d.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-'),
                      srNo: `${d.dealNumber} (${d.status})`,
                      location: d.siteAddress || customer?.shippingAddress || '',
                      qtyByMat,
                    });
                  }
                });

                inwardChallans.forEach((ic: any) => {
                  (ic.items || []).forEach((it: any) => {
                    if (it.materialId) {
                      inwardTotals[it.materialId] = (inwardTotals[it.materialId] || 0) + Number(it.receivedQty || it.acceptedQty || 0);
                    }
                  });
                });

                const reportDateStr = new Date().toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                });

                const handleExportExcel = () => {
                  const headerCells = matCols
                    .map((m) => `<th style="background:#e8eef5;border:1px solid #334155;padding:6px;font-weight:bold;">${m.name}</th>`)
                    .join('');
                  const dcRowsHtml = outwardRows
                    .map((row) => {
                      const cells = matCols
                        .map((m) => {
                          const qty = row.qtyByMat[m.id] || '';
                          return `<td style="border:1px solid #334155;text-align:center;padding:4px;">${qty}</td>`;
                        })
                        .join('');
                      return `<tr>
                        <td style="border:1px solid #334155;padding:4px;">${row.date}</td>
                        <td style="border:1px solid #334155;background:#d9ead3;padding:4px;font-weight:bold;">${row.srNo}</td>
                        <td style="border:1px solid #334155;padding:4px;">${customer?.legalName || ''}</td>
                        <td style="border:1px solid #334155;padding:4px;">${row.location}</td>
                        ${cells}
                      </tr>`;
                    })
                    .join('');
                  const outTotalCells = matCols
                    .map((m) => `<td style="border:1px solid #334155;background:#f4cccc;text-align:center;font-weight:bold;padding:4px;">${outwardTotals[m.id] || 0}</td>`)
                    .join('');
                  const inRowsHtml = inwardChallans
                    .map((ic: any) => {
                      const dStr = new Date(ic.challanDate || ic.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-');
                      const cells = matCols
                        .map((m) => {
                          const found = (ic.items || []).find((it: any) => it.materialId === m.id);
                          const qty = found ? (found.receivedQty || found.acceptedQty || 0) : '';
                          return `<td style="border:1px solid #334155;text-align:center;padding:4px;">${qty}</td>`;
                        })
                        .join('');
                      return `<tr>
                        <td style="border:1px solid #334155;padding:4px;">${dStr}</td>
                        <td style="border:1px solid #334155;background:#fce5cd;padding:4px;font-weight:bold;">${ic.challanNumber}</td>
                        <td style="border:1px solid #334155;padding:4px;">${customer?.legalName || ''}</td>
                        <td style="border:1px solid #334155;padding:4px;">${ic.dealSite || customer?.shippingAddress || ''}</td>
                        ${cells}
                      </tr>`;
                    })
                    .join('');
                  const inTotalCells = matCols
                    .map((m) => `<td style="border:1px solid #334155;background:#f4cccc;text-align:center;font-weight:bold;padding:4px;">${inwardTotals[m.id] || 0}</td>`)
                    .join('');
                  const netCells = matCols
                    .map((m) => `<td style="border:1px solid #334155;background:#ffff00;text-align:center;font-weight:bold;padding:4px;">${(outwardTotals[m.id] || 0) - (inwardTotals[m.id] || 0)}</td>`)
                    .join('');

                  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
                    <head><meta charset="utf-8" /></head>
                    <body style="font-family:Arial,sans-serif;font-size:11px;">
                      <table>
                        <tr><td colspan="${4 + matCols.length}" style="text-align:center;font-weight:bold;font-size:14px;">Buildrich Scaffolding</td></tr>
                        <tr><td colspan="${4 + matCols.length}" style="text-align:center;font-weight:bold;">Client Stock Statement Report Date:- ${reportDateStr}</td></tr>
                        <tr>
                          <th style="background:#e8eef5;border:1px solid #334155;padding:6px;">Date</th>
                          <th style="background:#e8eef5;border:1px solid #334155;padding:6px;">Sr. No.</th>
                          <th style="background:#e8eef5;border:1px solid #334155;padding:6px;">Client's Name</th>
                          <th style="background:#e8eef5;border:1px solid #334155;padding:6px;">Location</th>
                          ${headerCells}
                        </tr>
                        ${dcRowsHtml}
                        <tr>
                          <td colspan="4" style="border:1px solid #334155;background:#f4cccc;text-align:center;font-weight:bold;padding:4px;">Outward Total</td>
                          ${outTotalCells}
                        </tr>
                        ${inRowsHtml}
                        <tr>
                          <td colspan="4" style="border:1px solid #334155;background:#f4cccc;text-align:center;font-weight:bold;padding:4px;">Inward Total</td>
                          ${inTotalCells}
                        </tr>
                        <tr>
                          <td colspan="4" style="border:1px solid #334155;background:#ffff00;text-align:center;font-weight:bold;padding:4px;">Net Balance On Site</td>
                          ${netCells}
                        </tr>
                        <tr><td colspan="${4 + matCols.length}"></td></tr>
                        <tr><td colspan="${4 + matCols.length}" style="text-align:center;font-weight:bold;text-decoration:underline;">Stock Reconciliation Approval</td></tr>
                        <tr><td colspan="${4 + matCols.length}" style="text-align:center;">As per record material Inward &amp; Outward checked. We mutually done the Reconciliation. It's verified &amp; certified with above statement for further Process.</td></tr>
                        <tr><td colspan="2" style="font-weight:bold;">For : ${customer?.legalName || ''}</td><td colspan="2" style="font-weight:bold;">For :- Buildrich Scaffolding</td></tr>
                        <tr><td colspan="2">Name of the Authority:-</td><td colspan="2">Executive Name:-</td></tr>
                        <tr><td colspan="2">Designation:-</td><td colspan="2">Designation:- Rental Manager</td></tr>
                        <tr><td colspan="2">Contact No.:-</td><td colspan="2">Contact No:-</td></tr>
                        <tr><td colspan="2">Reconciliation Date:-</td><td colspan="2">Reconciliation Date:-</td></tr>
                        <tr><td colspan="2">Signature:-</td><td colspan="2">Signature:-</td></tr>
                        <tr><td colspan="2">Company Seal:-</td><td colspan="2">Company Seal:-</td></tr>
                      </table>
                    </body></html>`;

                  const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `Stock_Statement_${(customer?.legalName || 'Client').replace(/\s+/g, '_')}.xls`;
                  a.click();
                  URL.revokeObjectURL(url);
                };

                // Compute Balance Stock (from Inward balance/missingQty + unreturned remaining on-site balance) per Deal
                const leadsByDealId = new Map<string, string[]>();
                (customer?.leads || []).forEach((l: any) => {
                  if (l.convertedDealId) {
                    const arr = leadsByDealId.get(l.convertedDealId) || [];
                    arr.push(l.leadNumber);
                    leadsByDealId.set(l.convertedDealId, arr);
                  }
                });

                const dealBalanceGroups = deals
                  .map((d: any) => {
                    const dcs = d.deliveryChallans || [];
                    const ics = d.inwardChallans || [];
                    const dcRef = dcs.map((dc: any) => dc.challanNumber).join(', ') || '—';
                    const leadRef = (leadsByDealId.get(d.id) || []).join(', ') || '—';
                    const dealInvoices = invoices.filter((inv: any) => inv.dealId === d.id);
                    const rentalInvRef =
                      dealInvoices
                        .filter((inv: any) => !(inv.customerNotes || '').includes('[SHORTFALL_'))
                        .map((inv: any) => inv.invoiceNumber)
                        .join(', ') || '—';
                    const existingProforma = dealInvoices.find(
                      (inv: any) => inv.status === 'DRAFT' && (inv.customerNotes || '').includes('[SHORTFALL_PROFORMA]')
                    );
                    const existingFinal = dealInvoices.find((inv: any) =>
                      (inv.customerNotes || '').includes('[SHORTFALL_FINAL]')
                    );

                    const hasInwardChallan = ics.length > 0;
                    const inwardBalanceByMat = new Map<string, number>();
                    ics.forEach((ic: any) => {
                      (ic.items || []).forEach((it: any) => {
                        const bal = Number(it.missingQty || 0);
                        if (bal > 0) {
                          inwardBalanceByMat.set(it.materialId, (inwardBalanceByMat.get(it.materialId) || 0) + bal);
                        }
                      });
                    });

                    const items: Array<{
                      materialId: string;
                      materialName: string;
                      uom: string;
                      balanceQty: number;
                      inwardBalanceQty: number;
                      onSiteRemainingQty: number;
                      replacementRate: number;
                      rentalPeriodNotes: string;
                    }> = [];

                    // Strictly count balance stock as shortfall ONLY where an Inward Challan recorded balance (missingQty > 0).
                    // Unreturned stock without an inward balance (active rentals / partial returns still on site) is excluded.
                    if (hasInwardChallan) {
                      (d.items || []).forEach((di: any) => {
                        const inBal = inwardBalanceByMat.get(di.materialId) || 0;
                        if (inBal <= 0) return;
                        const onSiteRem = Math.max(0, Number(di.dispatchedQty || 0) - Number(di.returnedQty || 0));
                        items.push({
                          materialId: di.materialId,
                          materialName: di.material?.name || 'Material',
                          uom: di.material?.uom || 'Nos',
                          balanceQty: inBal,
                          inwardBalanceQty: inBal,
                          onSiteRemainingQty: onSiteRem,
                          replacementRate: Number(di.material?.replacementCost || di.agreedMonthlyRate || 0),
                          rentalPeriodNotes: `Deal: ${d.dealNumber} | DC: ${dcRef} | Lead: ${leadRef} | Inv: ${rentalInvRef}`,
                        });
                      });
                    }

                    const allDcsInwarded = dcs.length > 0 && ics.length > 0;
                    return {
                      deal: d,
                      dcRef,
                      leadRef,
                      rentalInvRef,
                      allDcsInwarded,
                      items,
                      existingProforma,
                      existingFinal,
                    };
                  })
                  .filter((g: any) => g.items.length > 0 || g.existingProforma || g.existingFinal);

                return (
                  <div className="space-y-4">
                    {/* Balance Stock & Full-and-Final Shortfall Settlement */}
                    {dealBalanceGroups.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/40 overflow-hidden">
                        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-semibold text-amber-950 text-xs uppercase tracking-wide">
                              Balance Stock &amp; Full-and-Final Shortfall Billing
                            </h4>
                            <p className="text-[11px] text-amber-800">
                              Generate a <strong>Proforma Shortfall Invoice</strong> first for client discussion, adjust rates/qty, then convert to <strong>Final Tax Invoice</strong>.
                            </p>
                          </div>
                        </div>
                        <div className="divide-y divide-amber-200/70">
                          {dealBalanceGroups.map((g: any) => (
                            <div key={g.deal.id} className="p-3.5 space-y-2.5 bg-white/80">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-0.5 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono font-bold text-slate-900">{g.deal.dealNumber}</span>
                                    <span className="text-slate-400">•</span>
                                    <span className="text-slate-700">
                                      <strong>DC:</strong> <span className="font-mono">{g.dcRef}</span>
                                    </span>
                                    <span className="text-slate-400">•</span>
                                    <span className="text-slate-700">
                                      <strong>Lead:</strong> <span className="font-mono">{g.leadRef}</span>
                                    </span>
                                    <span className="text-slate-400">•</span>
                                    <span className="text-slate-700">
                                      <strong>Invoice:</strong> <span className="font-mono">{g.rentalInvRef}</span>
                                    </span>
                                  </div>
                                  <div>
                                    {g.existingFinal ? (
                                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        Final Shortfall Invoice Issued: {g.existingFinal.invoiceNumber}
                                      </span>
                                    ) : g.existingProforma ? (
                                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                                        Proforma Draft Ready: {g.existingProforma.invoiceNumber} (₹{Number(g.existingProforma.totalAmount || 0).toLocaleString('en-IN')})
                                      </span>
                                    ) : g.allDcsInwarded ? (
                                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                        All DCs Inwarded — Ready for F&amp;F Shortfall Proforma
                                      </span>
                                    ) : (
                                      <span className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                        Balance Stock On Site / Inward Pending
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {g.existingProforma ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setPreviewInvoiceId(g.existingProforma.id)}
                                        className="px-2.5 py-1 rounded text-[11px] font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                                      >
                                        View Proforma
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setShortfallModal({
                                            deal: g.deal,
                                            balanceItems: g.items.map((it: any) => ({
                                              materialId: it.materialId,
                                              materialName: it.materialName,
                                              uom: it.uom,
                                              quantity: it.balanceQty,
                                              rate: it.replacementRate,
                                              rentalPeriodNotes: it.rentalPeriodNotes,
                                            })),
                                            existingProforma: g.existingProforma,
                                          })
                                        }
                                        className="px-2.5 py-1 rounded text-[11px] font-medium bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                                      >
                                        Edit / Finalize Invoice
                                      </button>
                                    </>
                                  ) : !g.existingFinal && g.items.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShortfallModal({
                                          deal: g.deal,
                                          balanceItems: g.items.map((it: any) => ({
                                            materialId: it.materialId,
                                            materialName: it.materialName,
                                            uom: it.uom,
                                            quantity: it.balanceQty,
                                            rate: it.replacementRate,
                                            rentalPeriodNotes: it.rentalPeriodNotes,
                                          })),
                                          existingProforma: null,
                                        })
                                      }
                                      className="px-2.5 py-1 rounded text-[11px] font-medium bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                                    >
                                      Generate Proforma Shortfall Bill
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                              {g.items.length > 0 && (
                                <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                                  <table className="w-full text-[11px] text-left">
                                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                                      <tr>
                                        <th className="p-1.5 px-2.5">Material</th>
                                        <th className="p-1.5 text-center">Inward Balance</th>
                                        <th className="p-1.5 text-center">Unreturned</th>
                                        <th className="p-1.5 text-center">Balance Qty</th>
                                        <th className="p-1.5 text-right px-2.5">Default Rate</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {g.items.map((it: any) => (
                                        <tr key={it.materialId}>
                                          <td className="p-1.5 px-2.5 font-medium text-slate-800">{it.materialName}</td>
                                          <td className="p-1.5 text-center font-mono text-rose-700">{it.inwardBalanceQty} {it.uom}</td>
                                          <td className="p-1.5 text-center font-mono text-amber-700">{it.onSiteRemainingQty} {it.uom}</td>
                                          <td className="p-1.5 text-center font-mono font-bold text-slate-900">{it.balanceQty} {it.uom}</td>
                                          <td className="p-1.5 text-right px-2.5 font-mono text-slate-600">₹{it.replacementRate.toLocaleString('en-IN')}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-slate-900 text-sm">
                          Client stock statement
                        </h4>
                        <p className="text-xs text-slate-500">
                          Outward vs. inward challan matrix &amp; site balance reconciliation
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleExportExcel}
                        className="crm-btn-primary text-xs inline-flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export Excel (.xls)</span>
                      </button>
                    </div>

                    {matCols.length === 0 ? (
                      <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl text-slate-400">
                        No outward or inward challans recorded for this account yet.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white text-xs shadow-2xs">
                        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">Buildrich Scaffolding</span>
                          <span className="text-[11px] text-slate-500">
                            Report Date: <strong className="text-slate-700">{reportDateStr}</strong>
                          </span>
                        </div>
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] font-semibold">
                              <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Date</th>
                              <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Sr. No.</th>
                              <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Client&apos;s Name</th>
                              <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Location</th>
                              {matCols.map((m) => (
                                <th key={m.id} className="py-2 px-3 border-r border-slate-200 last:border-r-0 text-center min-w-[90px]">
                                  {m.name}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {outwardRows.map((row) => (
                              <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                                <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap text-slate-600">
                                  {row.date}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 font-mono font-medium text-emerald-700 bg-emerald-50/40 whitespace-nowrap">
                                  {row.srNo}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap font-medium text-slate-900">{customer?.legalName}</td>
                                <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap text-slate-600">{row.location}</td>
                                {matCols.map((m) => {
                                  const qty = row.qtyByMat[m.id] || '';
                                  return (
                                    <td key={m.id} className="py-2 px-3 border-r border-slate-200 last:border-r-0 text-center font-mono tabular-nums text-slate-800">
                                      {qty}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                            <tr className="bg-slate-50/90 border-t border-slate-200 font-semibold text-slate-800">
                              <td colSpan={4} className="py-2 px-3 border-r border-slate-200 text-right">Outward Total</td>
                              {matCols.map((m) => (
                                <td key={m.id} className="py-2 px-3 border-r border-slate-200 last:border-r-0 text-center font-mono tabular-nums">
                                  {outwardTotals[m.id] || 0}
                                </td>
                              ))}
                            </tr>
                            {inwardChallans.map((ic: any) => (
                              <tr key={ic.id} className="hover:bg-slate-50/60 transition-colors">
                                <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap text-slate-600">
                                  {new Date(ic.challanDate || ic.createdAt).toLocaleDateString('en-GB')}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 font-mono font-medium text-amber-800 bg-amber-50/50 whitespace-nowrap">
                                  {ic.challanNumber}
                                </td>
                                <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap font-medium text-slate-900">{customer?.legalName}</td>
                                <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap text-slate-600">{ic.dealSite || customer?.shippingAddress}</td>
                                {matCols.map((m) => {
                                  const found = (ic.items || []).find((it: any) => it.materialId === m.id);
                                  const qty = found ? (found.receivedQty || found.acceptedQty || 0) : '';
                                  return (
                                    <td key={m.id} className="py-2 px-3 border-r border-slate-200 last:border-r-0 text-center font-mono tabular-nums text-slate-800">
                                      {qty}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                            <tr className="bg-slate-50/90 border-t border-slate-200 font-semibold text-slate-700">
                              <td colSpan={4} className="py-2 px-3 border-r border-slate-200 text-right">Inward Total</td>
                              {matCols.map((m) => (
                                <td key={m.id} className="py-2 px-3 border-r border-slate-200 last:border-r-0 text-center font-mono tabular-nums">
                                  {inwardTotals[m.id] || 0}
                                </td>
                              ))}
                            </tr>
                            <tr className="bg-amber-50/90 border-t-2 border-amber-300 font-bold text-slate-900">
                              <td colSpan={4} className="py-2.5 px-3 border-r border-amber-200 text-right">Net Balance On Site</td>
                              {matCols.map((m) => (
                                <td key={m.id} className="py-2.5 px-3 border-r border-amber-200 last:border-r-0 text-center font-mono tabular-nums">
                                  {(outwardTotals[m.id] || 0) - (inwardTotals[m.id] || 0)}
                                </td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB 5: Company-Specific Agreed Material Rates (for billing imported & ongoing deals) */}
              {activeTab === 'rates' && (() => {
                const matMap = new Map<
                  string,
                  {
                    materialId: string;
                    code: string;
                    name: string;
                    size?: string | null;
                    uom: string;
                    defaultMonthlyRate: number;
                    defaultDailyRate: number;
                    totalDispatched: number;
                    dealCount: number;
                  }
                >();

                (customer?.deals || []).forEach((d: any) => {
                  const seenInDeal = new Set<string>();
                  (d.items || []).forEach((it: any) => {
                    if (!it.materialId) return;
                    const existing = matMap.get(it.materialId) || {
                      materialId: it.materialId,
                      code: it.material?.code || '',
                      name: it.material?.name || 'Material',
                      size: it.material?.size || null,
                      uom: it.material?.uom || 'Nos',
                      defaultMonthlyRate: Number(it.material?.defaultMonthlyRate || 0),
                      defaultDailyRate: Number(it.material?.defaultDailyRate || 0),
                      totalDispatched: 0,
                      dealCount: 0,
                    };
                    existing.totalDispatched += Number(it.dispatchedQty || it.requestedQty || 0);
                    if (!seenInDeal.has(it.materialId)) {
                      existing.dealCount += 1;
                      seenInDeal.add(it.materialId);
                    }
                    matMap.set(it.materialId, existing);
                  });
                });

                const companyMaterials = Array.from(matMap.values()).sort((a, b) =>
                  a.code.localeCompare(b.code)
                );

                const handleFillDefaults = () => {
                  const next = { ...rateDrafts };
                  companyMaterials.forEach((m) => {
                    const curMonthly = Number(next[m.materialId]?.monthly || 0);
                    if (curMonthly <= 0 && m.defaultMonthlyRate > 0) {
                      next[m.materialId] = {
                        monthly: String(m.defaultMonthlyRate),
                        daily: String(
                          m.defaultDailyRate > 0
                            ? m.defaultDailyRate
                            : Number((m.defaultMonthlyRate / 30).toFixed(2))
                        ),
                      };
                    }
                  });
                  setRateDrafts(next);
                  toast.success('Filled missing zero rates from catalog defaults');
                };

                const handleSaveCompanyRates = async () => {
                  if (companyMaterials.length === 0) return;
                  setSavingRates(true);
                  try {
                    const payload = {
                      rates: companyMaterials.map((m) => {
                        const draft = rateDrafts[m.materialId];
                        const monthly = Math.max(0, Number(draft?.monthly ?? 0) || 0);
                        const daily =
                          draft?.daily !== undefined && draft.daily !== ''
                            ? Math.max(0, Number(draft.daily) || 0)
                            : Number((monthly / 30).toFixed(2));
                        return {
                          materialId: m.materialId,
                          agreedMonthlyRate: monthly,
                          agreedDailyRate: daily,
                        };
                      }),
                    };
                    const res = await apiRequest(`/customers/${customerId}/material-rates`, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    });
                    toast.success(res.message || 'Saved company material rates');
                    fetchCustomerAccount();
                  } catch (err: any) {
                    toast.error(err.message || 'Failed to save material rates');
                  } finally {
                    setSavingRates(false);
                  }
                };

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-xs text-slate-900">
                          Agreed material rates for {customer?.legalName}
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Set company-specific monthly and daily rates once — all new Monthly &amp; Combined Site Invoices for this company will calculate using these rates.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {companyMaterials.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={handleFillDefaults}
                              className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                            >
                              Fill missing defaults
                            </button>
                            <button
                              type="button"
                              disabled={savingRates}
                              onClick={handleSaveCompanyRates}
                              className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingRates ? 'Saving...' : 'Save rates'}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {companyMaterials.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-400">
                        No materials found across deals for this company yet.
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                            <tr>
                              <th className="py-2.5 px-3">Material</th>
                              <th className="py-2.5 px-3 text-right">Catalog default</th>
                              <th className="py-2.5 px-3 text-right">Dispatched qty</th>
                              <th className="py-2.5 px-3 text-right w-36">Monthly rate (₹)</th>
                              <th className="py-2.5 px-3 text-right w-32">Daily rate (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {companyMaterials.map((m) => {
                              const draft = rateDrafts[m.materialId] || { monthly: '0', daily: '0' };
                              const isZero = Number(draft.monthly || 0) <= 0;
                              return (
                                <tr key={m.materialId} className={`hover:bg-slate-50/70 ${isZero ? 'bg-amber-50/30' : ''}`}>
                                  <td className="py-2.5 px-3">
                                    <div className="font-medium text-slate-900">{m.name}</div>
                                    <div className="text-[11px] font-mono text-slate-500">
                                      {m.code}
                                      {m.size ? ` · ${m.size}` : ''} · {m.dealCount} deal{m.dealCount === 1 ? '' : 's'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                                    ₹{m.defaultMonthlyRate.toFixed(2)}/mo
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {m.totalDispatched} {m.uom}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      value={draft.monthly}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        const num = Number(val);
                                        setRateDrafts((prev) => ({
                                          ...prev,
                                          [m.materialId]: {
                                            monthly: val,
                                            daily:
                                              val !== '' && !Number.isNaN(num)
                                                ? String(Number((num / 30).toFixed(2)))
                                                : '',
                                          },
                                        }));
                                      }}
                                      className={`h-8 w-28 rounded-md border px-2 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none ${
                                        isZero ? 'border-amber-400 bg-white' : 'border-slate-300 bg-white'
                                      }`}
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      value={draft.daily}
                                      onChange={(e) =>
                                        setRateDrafts((prev) => ({
                                          ...prev,
                                          [m.materialId]: {
                                            ...prev[m.materialId],
                                            monthly: prev[m.materialId]?.monthly ?? '0',
                                            daily: e.target.value,
                                          },
                                        }))
                                      }
                                      className="h-8 w-24 rounded-md border border-slate-300 bg-white px-2 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
          {customer ? (
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/quotations?create=1&customerId=${customer.id}`);
                }}
                className="crm-btn-primary text-xs inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>+ New Quotation (Repeat Order)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLegacyModal(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Old DC / Inward</span>
              </button>
            </div>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={onClose}
            className="crm-btn-ghost text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* ---------------- INLINE DOCUMENT VIEWER (Same Page Modal) ---------------- */}
      {previewDoc && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 px-5 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-center space-x-2">
                <FileCheck2 className="w-4 h-4 text-slate-700" />
                <h4 className="font-semibold text-xs text-slate-900">
                  {(previewDoc.title || previewDoc.documentType || 'Document').replace(/_/g, ' ')} &bull;{' '}
                  <span className="font-mono text-slate-600 font-normal">{previewDoc.originalName || 'Document'}</span>
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-slate-100 min-h-[420px]">
              {(() => {
                const resolvedUrl = resolveFileUrl(previewDoc.fileKey);
                const isImg =
                  resolvedUrl.startsWith('data:image') ||
                  /\.(jpeg|jpg|png|webp|gif)(\?|$)/i.test(resolvedUrl) ||
                  (previewDoc.originalName?.match(/\.(jpeg|jpg|png|webp)$/i) && !resolvedUrl.endsWith('.pdf'));
                return isImg ? (
                  <img
                    src={resolvedUrl}
                    alt={previewDoc.originalName || 'Document'}
                    className="max-h-[75vh] max-w-full rounded-md object-contain shadow-sm border border-slate-200 bg-white"
                  />
                ) : (
                  <PdfBlobViewer
                    src={resolvedUrl}
                    title={previewDoc.originalName || 'Document preview'}
                    fileName={previewDoc.originalName || 'document.pdf'}
                    className="w-full h-[68vh] rounded-md border border-slate-200 bg-white"
                  />
                );
              })()}
            </div>
            <div className="p-3 px-5 border-t border-slate-200 bg-white flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="crm-btn-ghost text-xs cursor-pointer"
              >
                Back to account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- INLINE INVOICE VIEWER (Same Page Modal) ---------------- */}
      {previewInvoiceId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 px-5 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-center space-x-2">
                <Receipt className="w-4 h-4 text-slate-700" />
                <h4 className="font-semibold text-xs text-slate-900">
                  Tax Invoice Preview &bull; {customer?.legalName}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoiceId(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 bg-slate-100 min-h-[500px]">
              <iframe
                src={`/invoice-view/${previewInvoiceId}`}
                title="Tax invoice preview"
                className="w-full h-[80vh] border-0"
              />
            </div>
            <div className="p-3 px-5 border-t border-slate-200 bg-white flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewInvoiceId(null)}
                className="crm-btn-ghost text-xs cursor-pointer"
              >
                Back to account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- INLINE DELIVERY CHALLAN VIEWER (Same Page Modal) ---------------- */}
      {previewChallanId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 px-5 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-center space-x-2">
                <Truck className="w-4 h-4 text-slate-700" />
                <h4 className="font-semibold text-xs text-slate-900">
                  Delivery Challan &bull; {customer?.legalName}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewChallanId(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 bg-slate-100 min-h-[500px]">
              <iframe
                src={`/challan-view/${previewChallanId}`}
                title="Delivery challan preview"
                className="w-full h-[80vh] border-0"
              />
            </div>
            <div className="p-3 px-5 border-t border-slate-200 bg-white flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewChallanId(null)}
                className="crm-btn-ghost text-xs cursor-pointer"
              >
                Back to account
              </button>
            </div>
          </div>
        </div>
      )}

      {shortfallModal && (
        <ShortfallBillingModal
          isOpen={Boolean(shortfallModal)}
          onClose={() => setShortfallModal(null)}
          onSuccess={() => {
            fetchCustomerAccount();
          }}
          customerId={customerId}
          deal={shortfallModal.deal}
          balanceItems={shortfallModal.balanceItems}
          existingProforma={shortfallModal.existingProforma}
        />
      )}

      {editingChallan && (
        <EditDeliveryChallanModal
          isOpen={Boolean(editingChallan)}
          challan={editingChallan}
          onClose={() => setEditingChallan(null)}
          onSuccess={() => {
            fetchCustomerAccount();
          }}
        />
      )}

      {customer && (
        <ImportLegacyAccountModal
          isOpen={showLegacyModal}
          onClose={() => setShowLegacyModal(false)}
          onSuccess={() => {
            fetchCustomerAccount();
          }}
          preSelectedCustomer={customer}
        />
      )}
    </div>
  );
};
