import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { PaginationBar } from '../../components/PaginationBar';
import { ExportDataButton } from '../../components/ExportDataButton';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  CreditCard,
  Plus,
  ShieldCheck,
  PhoneCall,
  Search,
  X,
  ArrowUpRight,
  Receipt,
  Building2,
  Wallet,
  CheckCircle2,
  Clock,
  FileText,
  Upload,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { ChequesPdcTrackerModal } from '../cheques/ChequesPdcTrackerModal';
import { RecoveryTrackerModal } from '../recovery/RecoveryTrackerModal';
import { useToast } from '../../context/ToastContext';
import { isPositiveNumber } from '../../lib/validators';

export const PaymentsPage: React.FC = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setShowModal(true);
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [showChequesModal, setShowChequesModal] = useState(false);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('ALL');

  // Modal Form State & Validation
  const [formData, setFormData] = useState({
    customerId: '',
    amount: '',
    paymentMethod: 'NEFT',
    referenceNumber: '',
    bankName: 'HDFC Bank',
    notes: '',
    invoiceId: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Payment Proof & Verification Modal State
  const [proofModalPayment, setProofModalPayment] = useState<any | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);

  const handleUploadProofForPayment = async (payment: any, file: File) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Only PDF, PNG, JPG, or WEBP files are allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be 10 MB or smaller.');
      return;
    }
    setUploadingProof(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest(`/payments/${payment.id}/proof`, {
        method: 'PATCH',
        body: JSON.stringify({ proofUrl: dataUrl, proofFileName: file.name }),
      });
      toast.success(`Payment proof uploaded for ${payment.paymentNumber}`);
      if (proofModalPayment?.id === payment.id) {
        setProofModalPayment(res.payment);
      }
      fetchPayments();
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload payment proof');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleVerifyPayment = async (payment: any, status: 'VERIFIED' | 'REJECTED' | 'PENDING') => {
    setVerifying(true);
    try {
      const res = await apiRequest(`/payments/${payment.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes: verifyNotes.trim() || undefined }),
      });
      toast.success(`Payment ${payment.paymentNumber} marked as ${status}`);
      setProofModalPayment(res.payment);
      setVerifyNotes('');
      fetchPayments();
    } catch (err: any) {
      toast.error(err.message || 'Verification update failed');
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    fetchPayments();
    apiRequest('/customers').then((r) => setCustomers(r.customers || [])).catch(() => {});
    apiRequest('/invoices?hasOutstanding=true').then((r) => setInvoices(r.invoices || [])).catch(() => {});
  }, []);

  const fetchPayments = () => {
    setLoading(true);
    apiRequest('/payments')
      .then((res) => setPayments(res.payments || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load payment receipts');
      })
      .finally(() => setLoading(false));
  };

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        p.paymentNumber?.toLowerCase().includes(q) ||
        p.customer?.legalName?.toLowerCase().includes(q) ||
        p.referenceNumber?.toLowerCase().includes(q) ||
        p.bankName?.toLowerCase().includes(q);

      const matchMethod = selectedMethod === 'ALL' || p.paymentMethod === selectedMethod;

      return matchQuery && matchMethod;
    });
  }, [payments, searchQuery, selectedMethod]);

  const paymentsPagination = useClientPagination(filteredPayments, 10);

  const totalCollected = useMemo(() => {
    return payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  }, [payments]);

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!formData.customerId) {
      errs.customerId = 'Please select a customer';
    }
    if (!formData.amount || !isPositiveNumber(formData.amount)) {
      errs.amount = 'Please enter a valid positive payment amount';
    }
    if (!formData.referenceNumber.trim()) {
      errs.referenceNumber = 'Transaction UTR / Reference number is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.warning('Please fix the validation errors before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        customerId: formData.customerId,
        amount: parseFloat(formData.amount),
        paymentMethod: formData.paymentMethod,
        referenceNumber: formData.referenceNumber.trim(),
        bankName: formData.bankName.trim(),
        notes: formData.notes.trim(),
      };

      if (formData.invoiceId) {
        payload.allocations = [
          { invoiceId: formData.invoiceId, amount: parseFloat(formData.amount) },
        ];
      }

      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toast.success('Payment receipt recorded & posted successfully!');
      setShowModal(false);
      setFormData({
        customerId: '',
        amount: '',
        paymentMethod: 'NEFT',
        referenceNumber: '',
        bankName: 'HDFC Bank',
        notes: '',
        invoiceId: '',
      });
      setErrors({});
      fetchPayments();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Payments & Financial Settlements</h2>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Live Bank Ledger
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Record customer payment receipts, invoice allocations, and deal final settlements
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportDataButton dataset="payments" label="Export Payments" />
          <button
            onClick={() => setShowChequesModal(true)}
            className="crm-btn-ghost inline-flex items-center space-x-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Security Cheques & PDCs</span>
          </button>
          <button
            onClick={() => setShowRecoveryModal(true)}
            className="crm-btn-ghost inline-flex items-center space-x-1.5"
          >
            <PhoneCall className="w-3.5 h-3.5 text-amber-600" />
            <span>Recovery & Follow-ups</span>
          </button>
          <button
            onClick={() => {
              setErrors({});
              setShowModal(true);
            }}
            className="crm-btn-primary inline-flex items-center space-x-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="crm-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500 tracking-wider">
              Total Realized Collections
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              ₹ {totalCollected.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-emerald-600 font-medium flex items-center space-x-1 mt-0.5">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Verified bank postings</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500 tracking-wider">
              Total Receipts Count
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              {payments.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {filteredPayments.length} matches in current view
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500 tracking-wider">
              Direct Invoice Allocations
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              {payments.filter((p) => p.allocations?.length > 0).length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Tied to active GST Tax Invoices
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="crm-card p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search receipt no, customer, UTR ref, bank..."
            style={{ paddingLeft: '2.25rem' }}
            className="crm-control !pl-9 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto text-xs pb-1 md:pb-0">
          {['ALL', 'NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'CASH'].map((m) => (
            <button
              key={m}
              onClick={() => setSelectedMethod(m)}
              style={selectedMethod === m ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
                selectedMethod === m
                  ? 'text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {m === 'ALL' ? 'All methods' : m}
            </button>
          ))}
        </div>
      </div>

      {/* Receipts Table */}
      <div className="crm-card overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
            <tr>
              <th className="p-3">Receipt No</th>
              <th className="p-3">Payment Date</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Method & Bank</th>
              <th className="p-3">Transaction Ref (UTR)</th>
              <th className="p-3 font-mono">Amount (₹)</th>
              <th className="p-3">Allocated Invoices</th>
              <th className="p-3">Proof & Verify</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {paymentsPagination.paginatedItems.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="p-3 font-mono font-bold text-blue-600">{p.paymentNumber}</td>
                <td className="p-3 text-slate-500">{new Date(p.paymentDate).toLocaleDateString('en-GB')}</td>
                <td className="p-3">
                  <div className="font-semibold text-slate-900">{p.customer?.legalName}</div>
                  <div className="text-[10px] font-mono text-slate-400">{p.customer?.customerCode}</div>
                </td>
                <td className="p-3">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    {p.paymentMethod}
                  </span>
                  <span className="text-slate-500 ml-1.5 font-medium">({p.bankName || 'Direct'})</span>
                </td>
                <td className="p-3 font-mono text-slate-600 font-medium">{p.referenceNumber || 'N/A'}</td>
                <td className="p-3 font-mono font-black text-slate-900 text-sm">
                  ₹ {Number(p.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
                <td className="p-3">
                  {p.allocations && p.allocations.length > 0 ? (
                    p.allocations.map((a: any) => (
                      <span
                        key={a.id}
                        className="inline-block bg-sky-50 text-sky-800 text-[10px] font-mono font-semibold px-2 py-0.5 rounded mr-1 border border-sky-200"
                      >
                        {a.invoice?.invoiceNumber}: ₹{Number(a.amountAllocated).toFixed(0)}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 text-[11px] italic">Unallocated Advance</span>
                  )}
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-1.5">
                    {p.verificationStatus === 'VERIFIED' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                    ) : p.verificationStatus === 'REJECTED' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        <X className="w-3 h-3" /> Rejected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        <Clock className="w-3 h-3" /> Pending
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProofModalPayment(p);
                        setVerifyNotes(p.verificationNotes || '');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {p.proofUrl ? <Eye className="w-3 h-3" /> : <Upload className="w-3 h-3" />}
                      <span>{p.proofUrl ? 'Proof' : 'Upload'}</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filteredPayments.length === 0 && !loading && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-400">
                  No payment receipts match your search filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <PaginationBar
          page={paymentsPagination.page}
          limit={paymentsPagination.limit}
          total={paymentsPagination.total}
          totalPages={paymentsPagination.totalPages}
          onPageChange={paymentsPagination.setPage}
          onLimitChange={paymentsPagination.setLimit}
        />
      </div>

      {/* Record Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="crm-card max-w-md w-full p-6 shadow-2xl border border-slate-300 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">Record Payment Receipt</h3>
                <p className="text-xs text-slate-500">Post client payment to bank register & invoices</p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3.5 text-xs">
              <div>
                <label className="crm-label">Select Customer *</label>
                <select
                  value={formData.customerId}
                  onChange={(e) => {
                    setFormData({ ...formData, customerId: e.target.value });
                    if (errors.customerId) setErrors({ ...errors, customerId: '' });
                  }}
                  className={`crm-control ${errors.customerId ? 'crm-control-error' : ''}`}
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.legalName} ({c.customerCode})
                    </option>
                  ))}
                </select>
                {errors.customerId && <div className="crm-err">{errors.customerId}</div>}
              </div>

              <div>
                <label className="crm-label">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => {
                    setFormData({ ...formData, amount: e.target.value });
                    if (errors.amount) setErrors({ ...errors, amount: '' });
                  }}
                  className={`crm-control font-mono font-bold text-sm ${
                    errors.amount ? 'crm-control-error' : ''
                  }`}
                  placeholder="e.g. 25000.00"
                />
                {errors.amount && <div className="crm-err">{errors.amount}</div>}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="crm-label">Payment Method *</label>
                  <select
                    value={formData.paymentMethod}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                    className="crm-control"
                  >
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="IMPS">IMPS</option>
                    <option value="UPI">UPI</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="crm-label">Bank Name</label>
                  <input
                    type="text"
                    value={formData.bankName}
                    onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                    className="crm-control"
                    placeholder="e.g. HDFC Bank"
                  />
                </div>
              </div>

              <div>
                <label className="crm-label">UTR / Cheque / Transaction Ref *</label>
                <input
                  type="text"
                  value={formData.referenceNumber}
                  onChange={(e) => {
                    setFormData({ ...formData, referenceNumber: e.target.value });
                    if (errors.referenceNumber) setErrors({ ...errors, referenceNumber: '' });
                  }}
                  className={`crm-control font-mono ${
                    errors.referenceNumber ? 'crm-control-error' : ''
                  }`}
                  placeholder="e.g. HDFC20261028001 / UPI Ref ID"
                />
                {errors.referenceNumber && <div className="crm-err">{errors.referenceNumber}</div>}
              </div>

              <div>
                <label className="crm-label">Allocate to Issued Invoice (Optional)</label>
                <select
                  value={formData.invoiceId}
                  onChange={(e) => setFormData({ ...formData, invoiceId: e.target.value })}
                  className="crm-control font-mono text-xs"
                >
                  <option value="">-- No direct invoice allocation --</option>
                  {invoices
                    .filter((inv) => !formData.customerId || inv.customerId === formData.customerId)
                    .map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} - ₹{Number(inv.outstandingAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })} due ({inv.customer?.legalName})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="crm-label">Internal Settlement Notes</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="crm-control"
                  placeholder="e.g. Received towards advance deposit against Deal 061"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary"
                >
                  {submitting ? 'Posting...' : 'Confirm & Post Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Security Cheques & PDCs Register Modal */}
      {showChequesModal && (
        <ChequesPdcTrackerModal
          isOpen={showChequesModal}
          onClose={() => setShowChequesModal(false)}
        />
      )}

      {/* Recovery Activities & Client Follow-up Tracker Modal */}
      {showRecoveryModal && (
        <RecoveryTrackerModal
          isOpen={showRecoveryModal}
          onClose={() => setShowRecoveryModal(false)}
        />
      )}

      {/* Payment Proof & Verification Modal */}
      {proofModalPayment && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 px-5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Payment Proof & Verification — {proofModalPayment.paymentNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {proofModalPayment.customer?.legalName} • ₹{Number(proofModalPayment.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })} • {proofModalPayment.paymentMethod}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModalPayment(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              {proofModalPayment.proofUrl ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      {proofModalPayment.proofFileName || 'Attached Payment Proof'}
                    </span>
                    <div className="flex items-center gap-2">
                      <a
                        href={proofModalPayment.proofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" /> Open Full
                      </a>
                      <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer text-[11px] font-medium">
                        <Upload className="w-3 h-3" />
                        <span>{uploadingProof ? 'Uploading...' : 'Replace'}</span>
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp"
                          disabled={uploadingProof}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadProofForPayment(proofModalPayment, f);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  {String(proofModalPayment.proofUrl).toLowerCase().endsWith('.pdf') ? (
                    <iframe
                      src={proofModalPayment.proofUrl}
                      title="Payment Proof PDF"
                      className="w-full h-80 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 flex items-center justify-center max-h-80 overflow-hidden">
                      <img
                        src={proofModalPayment.proofUrl}
                        alt="Payment Proof"
                        className="max-h-72 object-contain rounded-lg"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 p-8 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer text-slate-600">
                  <Upload className="w-6 h-6 text-slate-400" />
                  <div className="font-semibold text-xs">
                    {uploadingProof ? 'Uploading payment proof...' : 'Upload Payment Proof (PDF, PNG, JPG, WEBP)'}
                  </div>
                  <div className="text-[11px] text-slate-400">Max file size: 10 MB</div>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    disabled={uploadingProof}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadProofForPayment(proofModalPayment, f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="crm-label mb-0">Verification Notes (Optional)</label>
                  <span className="text-[11px] text-slate-500">
                    Current Status: <strong className="text-slate-900">{proofModalPayment.verificationStatus || 'PENDING'}</strong>
                  </span>
                </div>
                <input
                  type="text"
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="e.g. UTR verified against HDFC bank statement"
                  className="crm-control"
                />
              </div>
            </div>

            <div className="p-4 px-5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleVerifyPayment(proofModalPayment, 'REJECTED')}
                disabled={verifying}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
              >
                Reject
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProofModalPayment(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleVerifyPayment(proofModalPayment, 'VERIFIED')}
                  disabled={verifying}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{verifying ? 'Saving...' : 'Verify Payment'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
