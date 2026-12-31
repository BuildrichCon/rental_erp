import React, { useState } from 'react';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import { PdfBlobViewer } from '../../components/PdfBlobViewer';
import { useToast } from '../../context/ToastContext';
import {
  ConsigneeFieldsForm,
  ConsigneeFormState,
  createEmptyConsigneeForm,
} from './ConsigneeFieldsForm';
import {
  X,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  Eye,
  Download,
  Building,
  CreditCard,
  IndianRupee,
  FileCheck2,
  Calendar,
} from 'lucide-react';

interface ConfirmDealModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: any;
  onConfirmed: () => void;
}

export const ConfirmDealModal: React.FC<ConfirmDealModalProps> = ({
  isOpen,
  onClose,
  deal,
  onConfirmed,
}) => {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [rentAgreement, setRentAgreement] = useState<{ name: string; key: string } | null>(
    deal?.rentAgreementKey ? { name: 'Rent_Agreement.pdf', key: deal.rentAgreementKey } : null
  );
  const [workOrder, setWorkOrder] = useState<{ name: string; key: string } | null>(
    deal?.workOrderKey ? { name: 'Work_Order.pdf', key: deal.workOrderKey } : null
  );
  const [previewDoc, setPreviewDoc] = useState<{ title: string; key: string } | null>(null);
  const [followUpDocType, setFollowUpDocType] = useState<'RENT_AGREEMENT' | 'WORK_ORDER' | null>(null);
  const [followUpDate, setFollowUpDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  // Security Deposit payment recording state
  const [recordDepositNow, setRecordDepositNow] = useState(false);
  const [depositPaymentMethod, setDepositPaymentMethod] = useState<'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'CASH' | 'CHEQUE'>('NEFT');
  const [depositUtrNumber, setDepositUtrNumber] = useState('');
  const [depositBankName, setDepositBankName] = useState('');
  const [depositPaymentDate, setDepositPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [depositScreenshot, setDepositScreenshot] = useState<{ name: string; key: string } | null>(null);

  // Optional Consignee (Ship to / Client's Client) state
  const [showConsigneeSection, setShowConsigneeSection] = useState(
    Boolean(deal?.consigneeName || deal?.consigneeAddress || deal?.consigneeGstin)
  );
  const [consigneeForm, setConsigneeForm] = useState<ConsigneeFormState>(() =>
    createEmptyConsigneeForm(deal)
  );

  if (!isOpen || !deal) return null;

  const securityDeposit = Number(deal.securityDeposit) || 0;
  // If security deposit > 0, it means a security deposit is applied/added to this deal.
  // In that case, Rent Agreement and Work Order are OPTIONAL.
  // If security deposit is 0 (or not added/uploaded), then Rent Agreement and Work Order are COMPULSORY.
  const hasSecurityDeposit = securityDeposit > 0;
  const isZeroDeposit = securityDeposit === 0;

  const handleFileUpload = (type: 'RENT_AGREEMENT' | 'WORK_ORDER' | 'DEPOSIT_SCREENSHOT', file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds the 10 MB limit!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUri = e.target?.result as string;
      if (type === 'RENT_AGREEMENT') {
        setRentAgreement({ name: file.name, key: dataUri });
        toast.success('Rent Agreement file attached.');
      } else if (type === 'WORK_ORDER') {
        setWorkOrder({ name: file.name, key: dataUri });
        toast.success('Work Order file attached.');
      } else {
        setDepositScreenshot({ name: file.name, key: dataUri });
        toast.success('Deposit payment screenshot attached.');
      }
    };
    reader.readAsDataURL(file);
  };

  const hasUtr = depositUtrNumber.trim().length > 0;
  const hasDepositScreenshot = Boolean(depositScreenshot?.key);

  // If recording deposit now:
  // If UTR is provided, screenshot is optional.
  // If UTR is NOT provided, screenshot is mandatory.
  const isDepositValid = !recordDepositNow || (hasUtr || hasDepositScreenshot);

  // Rent Agreement is always optional. When security deposit is 0, Work Order is compulsory.
  const canConfirm = (hasSecurityDeposit || Boolean(workOrder?.key)) && isDepositValid;

  const handleConfirm = async () => {
    if (!hasSecurityDeposit && !workOrder?.key) {
      toast.error('Without a security deposit, Work Order / PO is compulsory to confirm this deal!');
      return;
    }

    if (recordDepositNow && !hasUtr && !hasDepositScreenshot) {
      toast.error('If Bank UTR / Reference number is not provided, Payment Screenshot is mandatory!');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest(`/deals/${deal.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          rentAgreementKey: rentAgreement?.key || undefined,
          workOrderKey: workOrder?.key || undefined,
          depositPaymentMethod: recordDepositNow ? depositPaymentMethod : undefined,
          depositUtrNumber: recordDepositNow && hasUtr ? depositUtrNumber.trim() : undefined,
          depositBankName: recordDepositNow && depositBankName.trim() ? depositBankName.trim() : undefined,
          depositPaymentDate: recordDepositNow ? depositPaymentDate : undefined,
          depositReceiptUrl: recordDepositNow ? depositScreenshot?.key : undefined,
          ...(showConsigneeSection ? consigneeForm : {}),
        }),
      });

      toast.success(res.message || 'Deal confirmed successfully!');
      onConfirmed();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm deal');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex justify-between items-start px-5 py-4 border-b border-slate-200 bg-white">
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-mono text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                {deal.dealNumber}
              </span>
              <h3 className="font-semibold text-sm text-slate-900">Confirm deal & agreement</h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Client: <span className="font-medium text-slate-700">{deal.customer?.legalName || deal.customerName}</span> &bull; Site: {deal.siteAddress}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Workflow forward indicator banner */}
          <div
            className={`p-3.5 rounded-lg border flex items-start space-x-3 ${
              isZeroDeposit
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-amber-50/70 border-amber-200 text-amber-900'
            }`}
          >
            <div className="w-7 h-7 rounded-md bg-white border border-current/20 flex items-center justify-center shrink-0 mt-0.5">
              {isZeroDeposit ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-600" />
              )}
            </div>
            <div className="flex-1 text-xs space-y-0.5">
              <div className="font-semibold text-xs">
                {isZeroDeposit
                  ? 'Zero security deposit • Direct dispatch to store'
                  : `Security deposit required • ₹${securityDeposit.toLocaleString('en-IN')}`}
              </div>
              <p className="text-[11px] text-slate-600 leading-normal">
                {isZeroDeposit
                  ? 'No security deposit required for this client. Confirming this agreement forwards the order directly to the Store team for dispatch.'
                  : `Requires ₹${securityDeposit.toLocaleString('en-IN')} security deposit verification by Accounts before material dispatch.`}
              </p>
            </div>
          </div>

          {/* Compulsory / Optional Documents Upload Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                {hasSecurityDeposit ? 'Commercial documents (Optional with deposit)' : 'Required commercial documents'}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {hasSecurityDeposit ? 'Optional (Deposit added)' : '1 compulsory'}
              </span>
            </div>

            {hasSecurityDeposit && (
              <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-md p-2 flex items-center space-x-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  Security deposit of ₹{securityDeposit.toLocaleString('en-IN')} is added. Rent agreement and Work order are optional.
                </span>
              </div>
            )}

            {/* Document 1: Rent Agreement */}
            <div className={`p-3.5 rounded-lg border transition-colors ${
              rentAgreement ? 'bg-slate-50/60 border-slate-300' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="font-medium text-xs text-slate-900">Rent agreement</span>
                    {rentAgreement ? (
                      <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200 inline-flex items-center">
                        <CheckCircle2 className="w-2.5 h-2.5 mr-1" /> Attached
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                        Optional
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Executed scaffolding rental contract defining tenure, rates, and terms.
                  </p>
                  {rentAgreement && (
                    <div className="flex items-center space-x-2 pt-1 text-xs">
                      <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span className="text-slate-800 font-medium truncate max-w-[200px]">{rentAgreement.name}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc({ title: 'Rent agreement', key: rentAgreement.key })}
                        className="text-slate-700 hover:text-slate-900 underline font-medium text-[11px] inline-flex items-center ml-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 mr-0.5" /> View
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <label className="shrink-0 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs flex items-center space-x-1.5 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>{rentAgreement ? 'Replace' : 'Upload agreement'}</span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload('RENT_AGREEMENT', file);
                      }}
                    />
                  </label>
                  {!rentAgreement && deal?.customerId && (
                    <button
                      type="button"
                      onClick={() => {
                        setFollowUpDocType(followUpDocType === 'RENT_AGREEMENT' ? null : 'RENT_AGREEMENT');
                        setFollowUpNotes(`Follow up for Rent Agreement (${deal.dealNumber})`);
                      }}
                      className="px-2 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center space-x-1 cursor-pointer"
                      title="Schedule follow-up reminder for optional Rent Agreement"
                    >
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>Follow-up</span>
                    </button>
                  )}
                </div>
              </div>
              {followUpDocType === 'RENT_AGREEMENT' && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 flex flex-col sm:flex-row gap-2 text-xs">
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="px-2 py-1 border border-slate-300 rounded bg-white"
                  />
                  <input
                    type="text"
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="Follow-up note..."
                    className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white"
                  />
                  <button
                    type="button"
                    disabled={savingFollowUp}
                    onClick={async () => {
                      setSavingFollowUp(true);
                      try {
                        await apiRequest('/documents/follow-ups', {
                          method: 'POST',
                          body: JSON.stringify({
                            customerId: deal.customerId,
                            dealId: deal.id,
                            documentType: 'RENT_AGREEMENT',
                            documentLabel: 'Rent Agreement (Optional)',
                            followUpDate,
                            notes: followUpNotes,
                          }),
                        });
                        toast.success('Follow-up alert scheduled for Rent Agreement!');
                        setFollowUpDocType(null);
                        window.dispatchEvent(new Event('buildrich_refresh_alerts'));
                      } catch (err: any) {
                        toast.error(err.message || 'Failed to schedule follow-up');
                      } finally {
                        setSavingFollowUp(false);
                      }
                    }}
                    className="px-3 py-1 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 cursor-pointer"
                  >
                    {savingFollowUp ? 'Saving...' : 'Save Alert'}
                  </button>
                </div>
              )}
            </div>

            {/* Document 2: Work Order */}
            <div className={`p-3.5 rounded-lg border transition-colors ${
              workOrder ? 'bg-slate-50/60 border-slate-300' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="font-medium text-xs text-slate-900">Work order / PO</span>
                    {workOrder ? (
                      <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200 inline-flex items-center">
                        <CheckCircle2 className="w-2.5 h-2.5 mr-1" /> Attached
                      </span>
                    ) : hasSecurityDeposit ? (
                      <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                        Optional
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                        Compulsory
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Purchase order (PO) or work order issued by client for site requirements.
                  </p>
                  {workOrder && (
                    <div className="flex items-center space-x-2 pt-1 text-xs">
                      <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span className="text-slate-800 font-medium truncate max-w-[200px]">{workOrder.name}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc({ title: 'Work order', key: workOrder.key })}
                        className="text-slate-700 hover:text-slate-900 underline font-medium text-[11px] inline-flex items-center ml-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 mr-0.5" /> View
                      </button>
                    </div>
                  )}
                </div>

                <label className="shrink-0 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs flex items-center space-x-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span>{workOrder ? 'Replace' : 'Upload work order'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload('WORK_ORDER', file);
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Optional Immediate Security Deposit Payment Section */}
            {hasSecurityDeposit && (
              <div className="pt-2 border-t border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <IndianRupee className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-semibold text-slate-900">Security deposit payment details</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecordDepositNow(!recordDepositNow)}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer underline"
                  >
                    {recordDepositNow ? 'Skip for now (Verify later)' : '+ Add payment details now'}
                  </button>
                </div>

                {recordDepositNow ? (
                  <div className="p-3.5 bg-slate-50/80 rounded-lg border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-600">
                        Total deposit amount:{' '}
                        <span className="font-bold text-slate-900 font-mono">
                          ₹{securityDeposit.toLocaleString('en-IN')}
                        </span>
                      </span>
                      {hasUtr ? (
                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          UTR provided • Screenshot optional
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          No UTR • Screenshot mandatory
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Payment Mode
                        </label>
                        <select
                          value={depositPaymentMethod}
                          onChange={(e: any) => setDepositPaymentMethod(e.target.value)}
                          className="w-full text-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-900"
                        >
                          <option value="NEFT">NEFT Transfer</option>
                          <option value="RTGS">RTGS Transfer</option>
                          <option value="IMPS">IMPS Immediate</option>
                          <option value="UPI">UPI / QR Code</option>
                          <option value="CHEQUE">Bank Cheque</option>
                          <option value="CASH">Cash Deposit</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          value={depositPaymentDate}
                          onChange={(e) => setDepositPaymentDate(e.target.value)}
                          className="w-full text-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Bank UTR / Ref No.
                          <span className="font-normal text-slate-500 ml-1">
                            {hasUtr ? '(Screenshot optional)' : '(Optional if receipt uploaded)'}
                          </span>
                        </label>
                        <input
                          type="text"
                          value={depositUtrNumber}
                          onChange={(e) => setDepositUtrNumber(e.target.value)}
                          placeholder="e.g. UTR0928374829"
                          className="w-full text-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Client Bank / App
                        </label>
                        <input
                          type="text"
                          value={depositBankName}
                          onChange={(e) => setDepositBankName(e.target.value)}
                          placeholder="e.g. HDFC Bank, GPay"
                          className="w-full text-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    {/* Screenshot Upload with Conditional Badge */}
                    <div className="pt-1">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-700">
                          Payment Screenshot / Receipt
                        </label>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            hasUtr
                              ? 'text-slate-600 bg-slate-100 border-slate-200'
                              : 'text-rose-700 bg-rose-50 border-rose-200'
                          }`}
                        >
                          {hasUtr ? 'Optional (UTR added)' : 'Compulsory (No UTR)'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-md">
                        {depositScreenshot ? (
                          <div className="flex items-center space-x-2 truncate flex-1 mr-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="text-xs text-slate-800 font-medium truncate">
                              {depositScreenshot.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: 'Security Deposit Receipt',
                                  key: depositScreenshot.key,
                                })
                              }
                              className="text-[11px] text-blue-600 underline font-medium cursor-pointer ml-1 inline-flex items-center shrink-0"
                            >
                              <Eye className="w-3 h-3 mr-0.5" /> View
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500">
                            {hasUtr
                              ? 'Optional proof attachment'
                              : 'Upload payment screenshot / receipt image'}
                          </div>
                        )}

                        <label className="shrink-0 px-2.5 py-1 text-xs font-medium rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors inline-flex items-center space-x-1">
                          <Upload className="w-3.5 h-3.5 text-slate-500" />
                          <span>{depositScreenshot ? 'Change' : 'Upload proof'}</span>
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,.pdf"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileUpload('DEPOSIT_SCREENSHOT', file);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded border border-slate-200 flex items-center justify-between">
                    <span>
                      You can confirm now and verify the deposit payment later, or attach UTR/screenshot now.
                    </span>
                    <button
                      type="button"
                      onClick={() => setRecordDepositNow(true)}
                      className="text-xs font-semibold text-slate-800 hover:text-black underline ml-2 shrink-0 cursor-pointer"
                    >
                      Enter details
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Consignee (Ship to / Client's Client) - Optional */}
            <div className="border border-slate-200 rounded-lg p-3 bg-white">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Consignee (Ship to) — Client&apos;s Client (Optional)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {showConsigneeSection
                      ? 'Shown as Ship To on Delivery Challans & Invoices'
                      : 'Currently using Lead / Client details automatically'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConsigneeSection((prev) => !prev)}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 underline shrink-0 cursor-pointer"
                >
                  {showConsigneeSection ? 'Hide' : 'Add Ship To Party'}
                </button>
              </div>
              {showConsigneeSection && (
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <ConsigneeFieldsForm
                    value={consigneeForm}
                    onChange={setConsigneeForm}
                    customerName={deal.customer?.legalName}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 px-5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm || submitting}
            style={canConfirm && !submitting ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : undefined}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-all flex items-center space-x-1.5 ${
              canConfirm && !submitting
                ? 'text-white hover:opacity-90 shadow-2xs cursor-pointer'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{submitting ? 'Confirming deal...' : isZeroDeposit ? 'Confirm & forward to store' : 'Confirm deal'}</span>
            <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
          </button>
        </div>
      </div>

      {/* Embedded Document Preview Lightbox */}
      {previewDoc && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700/20">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <h4 className="text-sm font-bold text-slate-900">{previewDoc.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-900/90 flex items-center justify-center min-h-[400px]">
              {(() => {
                const resolved = resolveFileUrl(previewDoc.key);
                const isPdf =
                  resolved.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(resolved);
                const isImg =
                  resolved.startsWith('data:image/') || /\.(jpeg|jpg|png|webp|gif)(\?|$)/i.test(resolved);
                if (isPdf) {
                  return (
                    <PdfBlobViewer
                      src={resolved}
                      title={previewDoc.title}
                      fileName={`${previewDoc.title.replace(/\s+/g, '_')}.pdf`}
                      className="w-full h-[65vh] rounded-lg border border-slate-700 bg-white"
                    />
                  );
                }
                if (isImg) {
                  return (
                    <img
                      src={resolved}
                      alt={previewDoc.title}
                      className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg shadow-lg"
                    />
                  );
                }
                return (
                  <div className="text-center p-8 text-white space-y-2">
                    <FileText className="w-12 h-12 text-blue-300 mx-auto" />
                    <div className="font-bold text-sm">{previewDoc.title}</div>
                    <div className="text-xs text-slate-400">Document ready on file storage.</div>
                  </div>
                );
              })()}
            </div>
            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-semibold text-xs cursor-pointer"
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
