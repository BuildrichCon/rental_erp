import React, { useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  X,
  Building2,
  CheckCircle2,
  IndianRupee,
  Smartphone,
  Banknote,
  FileCheck2,
  Upload,
  AlertCircle,
  Eye,
  FileText,
  ShieldCheck,
} from 'lucide-react';

export interface RecordSecurityDepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: any;
  onSuccess: () => void;
}

export const RecordSecurityDepositModal: React.FC<RecordSecurityDepositModalProps> = ({
  isOpen,
  onClose,
  deal,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const depositAmount = Number(deal?.securityDeposit || 0);

  const [paymentMethod, setPaymentMethod] = useState<'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'CASH' | 'CHEQUE'>('NEFT');
  const [utrNumber, setUtrNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [screenshotFile, setScreenshotFile] = useState<{ name: string; key: string } | null>(null);
  const [previewScreenshot, setPreviewScreenshot] = useState(false);

  if (!isOpen || !deal) return null;

  const hasUtr = utrNumber.trim().length > 0;
  const hasScreenshot = Boolean(screenshotFile?.key);

  // If user adds UTR number, screenshot is optional.
  // If UTR is not provided, payment screenshot is mandatory!
  const isScreenshotMandatory = !hasUtr;
  const canSubmit = hasUtr || hasScreenshot;

  const handleFileUpload = (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds the 10 MB limit!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUri = e.target?.result as string;
      setScreenshotFile({ name: file.name, key: dataUri });
      toast.success('Payment screenshot attached successfully.');
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!hasUtr && !hasScreenshot) {
      setErrorMsg('Please enter a Bank UTR / Reference number OR upload a Payment Screenshot.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest(`/deals/${deal.id}/verify-advance`, {
        method: 'POST',
        body: JSON.stringify({
          depositPaymentMethod: paymentMethod,
          depositUtrNumber: utrNumber.trim() || undefined,
          depositBankName: bankName.trim() || undefined,
          depositPaymentDate: paymentDate,
          depositReceiptUrl: screenshotFile?.key || undefined,
        }),
      });

      toast.success(res.message || 'Security deposit verified successfully!');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record deposit payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center font-bold text-sm">
              <IndianRupee className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Record Security Deposit Payment
              </h3>
              <p className="text-xs text-slate-500">
                {deal.dealNumber} &bull; {deal.customer?.legalName || deal.customerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Amount Box */}
          <div className="bg-amber-50/70 rounded-xl p-3.5 border border-amber-200/80 flex justify-between items-center text-xs">
            <div>
              <span className="text-[11px] font-medium text-amber-800 uppercase tracking-wider block">
                Agreed Security Deposit
              </span>
              <span className="text-xs text-slate-600 mt-0.5 block">
                Accounts verification required before store material dispatch
              </span>
            </div>
            <div className="text-right">
              <div className="font-mono font-black text-xl text-amber-900">
                ₹{depositAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="crm-label mb-1.5">Payment mode</label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[
                { id: 'NEFT', label: 'NEFT', icon: Building2 },
                { id: 'RTGS', label: 'RTGS', icon: Building2 },
                { id: 'IMPS', label: 'IMPS', icon: Building2 },
                { id: 'UPI', label: 'UPI / QR', icon: Smartphone },
                { id: 'CASH', label: 'Cash', icon: Banknote },
                { id: 'CHEQUE', label: 'Cheque', icon: FileCheck2 },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as any)}
                    className={`py-2 px-1 rounded-xl border text-center transition-all flex flex-col items-center justify-center space-y-1 cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs font-semibold'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-medium'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[10px]">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* UTR & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="crm-label flex items-center justify-between">
                <span>Bank UTR / Ref No</span>
                {hasUtr ? (
                  <span className="text-[10px] text-emerald-600 font-medium">Screenshot optional</span>
                ) : (
                  <span className="text-[10px] text-amber-600 font-medium">Without UTR, screenshot required</span>
                )}
              </label>
              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g. CMS948201948 or UPI Ref"
                className="crm-control text-xs bg-white text-slate-800 font-mono"
              />
            </div>
            <div>
              <label className="crm-label">Payment Date</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                required
                className="crm-control text-xs bg-white text-slate-800"
              />
            </div>
          </div>

          {/* Bank / App Name */}
          <div>
            <label className="crm-label">Client Bank Name / Payment App (Optional)</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g. HDFC Bank / ICICI / Google Pay"
              className="crm-control text-xs bg-white text-slate-800"
            />
          </div>

          {/* Payment Screenshot Upload Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="crm-label mb-0 flex items-center space-x-1.5">
                <span>Payment Screenshot / Receipt</span>
                {isScreenshotMandatory ? (
                  <span className="text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded">
                    Mandatory (No UTR)
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                    Optional (UTR provided)
                  </span>
                )}
              </label>
              {screenshotFile && (
                <button
                  type="button"
                  onClick={() => setScreenshotFile(null)}
                  className="text-[11px] text-rose-600 hover:text-rose-800 font-medium"
                >
                  Remove
                </button>
              )}
            </div>

            <div
              className={`p-3.5 rounded-xl border transition-colors flex items-center justify-between ${
                screenshotFile
                  ? 'bg-slate-50/80 border-slate-300'
                  : isScreenshotMandatory
                  ? 'bg-amber-50/30 border-amber-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="space-y-1 flex-1 min-w-0 pr-3">
                {screenshotFile ? (
                  <div className="flex items-center space-x-2 text-xs">
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-medium text-slate-800 truncate max-w-[200px]">
                      {screenshotFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewScreenshot(true)}
                      className="text-blue-600 hover:text-blue-800 underline font-medium text-[11px] inline-flex items-center ml-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3 mr-0.5" /> View
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="text-xs text-slate-600 font-medium">
                      Upload deposit slip or UPI transaction screenshot
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Supports JPG, PNG, WebP or PDF (Max 10 MB)
                    </p>
                  </div>
                )}
              </div>

              <label className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs flex items-center space-x-1.5 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>{screenshotFile ? 'Replace' : 'Upload proof'}</span>
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                />
              </label>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex justify-end items-center space-x-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="crm-btn-primary flex items-center space-x-1.5 cursor-pointer text-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{submitting ? 'Verifying deposit...' : 'Confirm & verify deposit'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Screenshot lightbox preview */}
      {previewScreenshot && screenshotFile && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-xs font-bold text-slate-900">{screenshotFile.name}</span>
              <button
                type="button"
                onClick={() => setPreviewScreenshot(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-slate-100">
              <img
                src={screenshotFile.key}
                alt="Payment screenshot"
                className="max-h-[70vh] max-w-full rounded-md object-contain shadow-sm border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
