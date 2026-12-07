import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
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
} from 'lucide-react';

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
  const [activeTab, setActiveTab] = useState<'rentals' | 'documents' | 'invoices'>('rentals');
  
  // Inline Preview States (Preview documents and invoices on the same page without redirect)
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [previewChallanId, setPreviewChallanId] = useState<string | null>(null);

  const fetchCustomerAccount = async () => {
    if (!customerId) return;
    setLoading(true);
    try {
      const res = await apiRequest(`/customers/${customerId}`);
      setData(res);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load customer account profile');
    } finally {
      setLoading(false);
    }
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
      });
    });

    // Inward Challans
    (deal.inwardChallans || []).forEach((ic: any) => {
      inwardChallans.push({
        ...ic,
        dealNumber: deal.dealNumber,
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

          <button
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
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
                              <td className="p-2.5 px-3 font-mono font-medium text-slate-800">{inv.invoiceNumber}</td>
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
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
          {customer ? (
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-60 flex items-center justify-center p-4">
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
              {previewDoc.fileKey?.startsWith('data:image') ||
              previewDoc.originalName?.match(/\.(jpeg|jpg|png|webp)$/i) ? (
                <img
                  src={previewDoc.fileKey}
                  alt={previewDoc.originalName || 'Document'}
                  className="max-h-[75vh] max-w-full rounded-md object-contain shadow-sm border border-slate-200 bg-white"
                />
              ) : (
                <iframe
                  src={previewDoc.fileKey}
                  title={previewDoc.originalName || 'Document preview'}
                  className="w-full h-[75vh] rounded-md border border-slate-200 bg-white"
                />
              )}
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-60 flex items-center justify-center p-4">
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-60 flex items-center justify-center p-4">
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
    </div>
  );
};
