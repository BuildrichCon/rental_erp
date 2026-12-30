import React, { useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  X,
  CreditCard,
  Building2,
  CheckCircle2,
  IndianRupee,
  Receipt,
  Banknote,
  Smartphone,
  FileCheck2,
  AlertCircle,
  Upload,
  FileText,
  Trash2,
} from 'lucide-react';

export interface RecordInvoicePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: any;
  onSuccess: () => void;
}

export const RecordInvoicePaymentModal: React.FC<RecordInvoicePaymentModalProps> = ({
  isOpen,
  onClose,
  invoice,
  onSuccess,
}) => {
  const { toast } = useToast();

  const totalAmount = Number(invoice?.totalAmount || 0);
  const previouslyPaid = Number(invoice?.paidAmount || 0);
  const outstandingAmount = Number(invoice?.outstandingAmount ?? (totalAmount - previouslyPaid));

  const [paymentAmount, setPaymentAmount] = useState<string>(
    outstandingAmount > 0 ? String(outstandingAmount) : ''
  );
  const [paymentMethod, setPaymentMethod] = useState<'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'CASH' | 'CHEQUE'>('NEFT');
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [referenceNumber, setReferenceNumber] = useState<string>(''); // UTR No, Txn ID, Cheque No, or Cash Voucher
  const [bankName, setBankName] = useState<string>('');
  const [cashReceivedBy, setCashReceivedBy] = useState<string>('Accounts Dept');
  const [notes, setNotes] = useState<string>('');
  const [proofDataUrl, setProofDataUrl] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState<string>('');
  const [proofFileType, setProofFileType] = useState<string>('');
  const [proofFileSize, setProofFileSize] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setErrorMsg('Only PDF, PNG, JPG, or WEBP files are allowed for payment proof.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Payment proof file size must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      setProofDataUrl(String(reader.result || ''));
      setProofFileName(file.name);
      setProofFileType(file.type);
      setProofFileSize(file.size);
    };
    reader.readAsDataURL(file);
  };

  const handleClearProof = () => {
    setProofDataUrl(null);
    setProofFileName('');
    setProofFileType('');
    setProofFileSize(0);
  };

  if (!isOpen || !invoice) return null;

  const enteredAmount = parseFloat(paymentAmount) || 0;
  const isFullPayment = Math.abs(enteredAmount - outstandingAmount) < 0.01;
  const isPartialPayment = enteredAmount > 0 && enteredAmount < outstandingAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (enteredAmount <= 0) {
      setErrorMsg('Please enter a valid payment amount greater than ₹0.');
      return;
    }

    if (enteredAmount > outstandingAmount + 0.01) {
      setErrorMsg(
        `Payment amount (₹${enteredAmount.toLocaleString('en-IN')}) cannot exceed current outstanding balance (₹${outstandingAmount.toLocaleString('en-IN')}).`
      );
      return;
    }

    // Validation based on payment method
    if ((paymentMethod === 'NEFT' || paymentMethod === 'RTGS' || paymentMethod === 'IMPS') && !referenceNumber.trim()) {
      setErrorMsg('UTR / Bank Transaction Reference Number is required for online bank transfers.');
      return;
    }

    if (paymentMethod === 'UPI' && !referenceNumber.trim()) {
      setErrorMsg('UPI Reference / UTR Number is required for UPI payments.');
      return;
    }

    if (paymentMethod === 'CHEQUE' && !referenceNumber.trim()) {
      setErrorMsg('Cheque number is required for Cheque payments.');
      return;
    }

    setSubmitting(true);
    try {
      // Build composite reference & notes
      let finalRef = referenceNumber.trim();
      let finalNotes = notes.trim();

      if (paymentMethod === 'CASH') {
        const cashNote = `Cash received by: ${cashReceivedBy || 'Accounts'}${finalRef ? ` (Receipt: ${finalRef})` : ''}`;
        finalNotes = finalNotes ? `${finalNotes} | ${cashNote}` : cashNote;
        if (!finalRef) finalRef = 'CASH-PAYMENT';
      }

      const payload = {
        customerId: invoice.customerId,
        amount: enteredAmount,
        paymentMethod,
        paymentDate: new Date(paymentDate).toISOString(),
        referenceNumber: finalRef,
        bankName: bankName.trim() || (paymentMethod === 'CASH' ? 'Cash in Hand' : undefined),
        notes: finalNotes || `Payment cleared for invoice ${invoice.invoiceNumber}`,
        ...(proofDataUrl ? { proofUrl: proofDataUrl, proofFileName } : {}),
        allocations: [
          {
            invoiceId: invoice.id,
            amount: enteredAmount,
          },
        ],
      };

      const res = await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const receiptNo = res.payment?.paymentNumber || 'Receipt';
      toast.success(
        `Payment ${receiptNo} of ₹${enteredAmount.toLocaleString('en-IN')} recorded! Invoice ${invoice.invoiceNumber} marked as ${
          isFullPayment ? 'PAID' : 'PARTIALLY PAID'
        }.`
      );

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record payment');
      toast.error(err.message || 'Payment recording failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-slate-200 text-slate-800 animate-in fade-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 px-6 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Mark Payment Done / Record Receipt
              </h3>
              <p className="text-xs text-slate-500">
                Invoice {invoice.invoiceNumber} &bull; {invoice.customer?.legalName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Invoice Summary Card */}
          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Customer:</span>
              <span className="font-bold text-slate-900">{invoice.customer?.legalName}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Site Address:</span>
              <span className="text-slate-700 truncate max-w-xs">{invoice.deal?.siteAddress || 'Site'}</span>
            </div>
            <div className="pt-2 border-t border-slate-200/80 grid grid-cols-3 gap-2 text-center">
              <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Invoice</div>
                <div className="font-mono font-bold text-xs text-slate-800">
                  ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Already Paid</div>
                <div className="font-mono font-bold text-xs text-emerald-600">
                  ₹ {previouslyPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="bg-white p-2 rounded-lg border border-amber-200 shadow-2xs">
                <div className="text-[10px] text-slate-500 uppercase font-bold">Outstanding Balance</div>
                <div className="font-mono font-extrabold text-xs text-rose-700">
                  ₹ {outstandingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>

          {/* Payment Amount & Clearance Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="crm-label mb-0">
                  Amount Received (₹) <span className="text-rose-500">*</span>
                </label>
                {outstandingAmount > 0 && enteredAmount !== outstandingAmount && (
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(String(outstandingAmount))}
                    className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                  >
                    Pay Full (₹{outstandingAmount})
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-semibold pointer-events-none">₹</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={outstandingAmount}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder="0.00"
                  required
                  style={{ paddingLeft: '2rem' }}
                  className="crm-input !pl-8 font-mono font-bold text-slate-900"
                />
              </div>
              {isFullPayment && (
                <div className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center space-x-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Full payment (Invoice will be marked PAID)</span>
                </div>
              )}
              {isPartialPayment && (
                <div className="text-[11px] text-amber-600 font-semibold mt-1">
                  Partial payment (Balance ₹{(outstandingAmount - enteredAmount).toLocaleString('en-IN')} will remain)
                </div>
              )}
            </div>

            <div>
              <label className="crm-label">
                Payment Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                required
                className="crm-input"
              />
            </div>
          </div>

          {/* Payment Method / Mode Selector */}
          <div>
            <label className="crm-label mb-1.5">
              Payment Mode <span className="text-rose-500">*</span>
            </label>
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
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center space-y-1 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-bold'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[11px]">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode-Specific Fields */}
          {(paymentMethod === 'NEFT' || paymentMethod === 'RTGS' || paymentMethod === 'IMPS') && (
            <div className="bg-blue-50/60 rounded-xl p-3.5 border border-blue-200/80 space-y-3">
              <div className="text-xs font-bold text-blue-900 flex items-center space-x-1.5">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>Bank Transfer Details (NEFT / RTGS / IMPS)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">
                    UTR / Bank Reference Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. CMS2948201948 or HDFC009823"
                    required
                    className="crm-input bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="crm-label">Client / Sender Bank Name</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC Bank / ICICI / SBI"
                    className="crm-input bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'UPI' && (
            <div className="bg-purple-50/60 rounded-xl p-3.5 border border-purple-200/80 space-y-3">
              <div className="text-xs font-bold text-purple-900 flex items-center space-x-1.5">
                <Smartphone className="w-4 h-4 text-purple-600" />
                <span>UPI Payment Details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">
                    UPI Reference / UTR Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. 412389104910 or UPI/Ref"
                    required
                    className="crm-input bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="crm-label">UPI App / Bank Handle</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. Google Pay / PhonePe / Paytm"
                    className="crm-input bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'CASH' && (
            <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-200/80 space-y-3">
              <div className="text-xs font-bold text-emerald-900 flex items-center space-x-1.5">
                <Banknote className="w-4 h-4 text-emerald-600" />
                <span>Cash Payment Details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">Cash Received By</label>
                  <input
                    type="text"
                    value={cashReceivedBy}
                    onChange={(e) => setCashReceivedBy(e.target.value)}
                    placeholder="e.g. Accounts Incharge / Pooja"
                    className="crm-input bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Cash Receipt / Voucher No (Optional)</label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. CR-0284"
                    className="crm-input bg-white font-mono"
                  />
                </div>
              </div>
              <div className="text-[11px] text-emerald-700 font-medium">
                ✓ Cash receipt will be credited to company cash register and allocated to this invoice under Rule E.
              </div>
            </div>
          )}

          {paymentMethod === 'CHEQUE' && (
            <div className="bg-amber-50/60 rounded-xl p-3.5 border border-amber-200/80 space-y-3">
              <div className="text-xs font-bold text-amber-900 flex items-center space-x-1.5">
                <FileCheck2 className="w-4 h-4 text-amber-600" />
                <span>Cheque / Demand Draft Details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">
                    Cheque Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. 000491"
                    required
                    className="crm-input bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="crm-label">Drawee Bank & Branch</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. Axis Bank Wakad"
                    className="crm-input bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Payment Proof Upload (PDF / PNG / JPG) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="crm-label mb-0">Payment Proof (PDF / PNG / JPG)</label>
              <span className="text-[10px] text-slate-400">Max 10 MB • Sent for verification</span>
            </div>
            {proofDataUrl ? (
              <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                <div className="flex items-center gap-2.5 min-w-0">
                  {proofFileType.startsWith('image/') ? (
                    <img
                      src={proofDataUrl}
                      alt="Payment proof preview"
                      className="w-11 h-11 rounded-lg object-cover border border-emerald-200 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-white border border-emerald-200 text-rose-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{proofFileName}</div>
                    <div className="text-[10px] text-emerald-700 font-medium">
                      {(proofFileSize / 1024).toFixed(0)} KB • Ready to upload & verify
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearProof}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white transition-colors cursor-pointer shrink-0"
                  title="Remove proof file"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 hover:border-slate-400 transition-colors cursor-pointer text-xs text-slate-600">
                <Upload className="w-4 h-4 text-slate-500" />
                <span className="font-medium">Click to attach receipt, screenshot, or bank PDF</span>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleProofFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Remarks / Notes */}
          <div>
            <label className="crm-label">Notes / Remarks</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Payment cleared against November scaffolding rental."
              className="crm-input"
            />
          </div>

          {/* Footer Submit Buttons */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="crm-btn-primary flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Recording Receipt...' : 'Confirm & Mark Payment Done'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
