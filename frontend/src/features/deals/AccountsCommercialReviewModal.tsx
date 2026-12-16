import React, { useState } from 'react';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import {
  X,
  CheckCircle2,
  Calendar,
  CreditCard,
  Truck,
  IndianRupee,
  FileCheck2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';

export interface AccountsCommercialReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: any;
  onSuccess: () => void;
}

export const AccountsCommercialReviewModal: React.FC<AccountsCommercialReviewModalProps> = ({
  isOpen,
  onClose,
  deal,
  onSuccess,
}) => {
  const { toast } = useToast();

  const initialStartDate = deal?.rentalStartDate
    ? new Date(deal.rentalStartDate).toISOString().split('T')[0]
    : new Date().toISOString().split('T')[0];

  const initialEndDate = deal?.expectedEndDate
    ? new Date(deal.expectedEndDate).toISOString().split('T')[0]
    : '';

  const [rentalStartDate, setRentalStartDate] = useState(initialStartDate);
  const [expectedEndDate, setExpectedEndDate] = useState(initialEndDate);
  const [billingFrequency, setBillingFrequency] = useState(deal?.billingFrequency || 'MONTHLY');
  const [partialMonthPolicy, setPartialMonthPolicy] = useState(
    deal?.partialMonthPolicy || 'PRORATA_CALENDAR'
  );
  const [securityDeposit, setSecurityDeposit] = useState<number>(
    Number(deal?.securityDeposit) || 0
  );
  const [paymentTerms, setPaymentTerms] = useState(deal?.paymentTerms || 'Net 30 Days');
  const [transportResponsibility, setTransportResponsibility] = useState(
    deal?.transportResponsibility || 'CUSTOMER_ARRANGED'
  );
  const [agreedTransportCharge, setAgreedTransportCharge] = useState<number>(
    Number(deal?.agreedTransportCharge) || 0
  );
  const [transportBillingTreatment, setTransportBillingTreatment] = useState(
    deal?.transportBillingTreatment || 'SEPARATELY_BILLED'
  );
  const [remarks, setRemarks] = useState(deal?.remarks || '');

  // Material item rates
  const [items, setItems] = useState<
    {
      id: string;
      materialName: string;
      materialSize?: string;
      approvedQty: number;
      dispatchedQty: number;
      agreedMonthlyRate: number;
      agreedDailyRate: number;
    }[]
  >(
    (deal?.items || []).map((i: any) => ({
      id: i.id,
      materialName: i.material?.name || 'Material Item',
      materialSize: i.material?.size || '',
      approvedQty: Number(i.approvedQty) || Number(i.requestedQty) || 0,
      dispatchedQty: Number(i.dispatchedQty) || 0,
      agreedMonthlyRate: Number(i.agreedMonthlyRate) || 0,
      agreedDailyRate: Number(i.agreedDailyRate) || 0,
    }))
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !deal) return null;

  const handleMonthlyRateChange = (idx: number, monthlyRate: number) => {
    setItems((prev) => {
      const updated = [...prev];
      const validMonthly = Math.max(0, monthlyRate);
      const calculatedDaily = parseFloat((validMonthly / 30).toFixed(2));
      updated[idx] = {
        ...updated[idx],
        agreedMonthlyRate: validMonthly,
        agreedDailyRate: calculatedDaily,
      };
      return updated;
    });
  };

  const handleDailyRateChange = (idx: number, dailyRate: number) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        agreedDailyRate: Math.max(0, dailyRate),
      };
      return updated;
    });
  };

  const totalMonthlyBilling = items.reduce((sum, item) => {
    const qty = item.dispatchedQty > 0 ? item.dispatchedQty : item.approvedQty;
    return sum + qty * item.agreedMonthlyRate;
  }, 0);

  const isLocked = Boolean(deal?.isCommercialsReviewed || (deal?._count?.invoices ?? 0) > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      toast.error('Deal is locked and cannot be modified once forwarded to invoice generation.');
      return;
    }
    setErrorMsg('');

    if (!rentalStartDate) {
      setErrorMsg('Rental starting date is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        rentalStartDate: new Date(rentalStartDate).toISOString(),
        expectedEndDate: expectedEndDate ? new Date(expectedEndDate).toISOString() : undefined,
        billingFrequency,
        partialMonthPolicy,
        securityDeposit: Number(securityDeposit) || 0,
        transportResponsibility,
        agreedTransportCharge: Number(agreedTransportCharge) || 0,
        transportBillingTreatment,
        paymentTerms: paymentTerms.trim(),
        remarks: remarks.trim(),
        items: items.map((i) => ({
          id: i.id,
          agreedMonthlyRate: Number(i.agreedMonthlyRate) || 0,
          agreedDailyRate: Number(i.agreedDailyRate) || 0,
        })),
      };

      const res = await apiRequest(`/deals/${deal.id}/commercials`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      toast.success(
        res.message || `Deal ${deal.dealNumber} commercial terms confirmed and forwarded to Billing & Invoices!`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to confirm commercial terms.');
      toast.error(err.message || 'Commercial terms update failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex justify-between items-start p-5 border-b border-slate-100 bg-slate-50/70">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                {deal.dealNumber}
              </span>
              <h3 className="font-extrabold text-base text-slate-900">
                Accounts Commercial Terms Review & Billing Confirmation
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Customer: <strong className="text-slate-800">{deal.customer?.legalName}</strong> &bull; Site:{' '}
              <span className="text-slate-700">{deal.siteAddress}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs overflow-y-auto flex-1">
          {/* Informational Banner */}
          <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl text-indigo-950 text-xs flex items-start space-x-2.5">
            <FileCheck2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <strong className="block text-indigo-950 font-bold">Accounts Review Facility:</strong>
              <span>
                Please verify and adjust the rental start date, agreed monthly/daily rates, and billing cycle.
                Confirming these parameters locks the commercial terms and forwards the deal to the Billing &
                Invoices queue for scheduled GST tax invoicing.
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isLocked && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-medium">
              This deal has already been forwarded to Invoice Generation and is locked (read-only).
            </div>
          )}
          <fieldset disabled={isLocked} className="space-y-5">
          {/* Section 1: Dates & Billing Cycle */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900 uppercase text-[10px] tracking-wider flex items-center space-x-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>1. Rental Starting Date & Billing Cycle</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">
                  Rental Starting Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={rentalStartDate}
                  onChange={(e) => setRentalStartDate(e.target.value)}
                  className="crm-control bg-white font-mono"
                  required
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Billing Frequency</label>
                <select
                  value={billingFrequency}
                  onChange={(e) => setBillingFrequency(e.target.value)}
                  className="crm-control bg-white font-medium"
                >
                  <option value="MONTHLY">Monthly (1st of Month)</option>
                  <option value="BI_WEEKLY">Bi-Weekly (Every 15 Days)</option>
                  <option value="LUMP_SUM">Lump Sum Contract</option>
                </select>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Partial Month Policy</label>
                <select
                  value={partialMonthPolicy}
                  onChange={(e) => setPartialMonthPolicy(e.target.value)}
                  className="crm-control bg-white font-medium"
                >
                  <option value="PRORATA_CALENDAR">Pro-Rata Calendar Days (SOP)</option>
                  <option value="FULL_MONTH">Full Month Minimum</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Payment Terms / Credit Period</label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="e.g. Net 30 Days"
                  className="crm-control bg-white"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Security Deposit (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(parseFloat(e.target.value) || 0)}
                  className="crm-control bg-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Material Rental Rates */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900 uppercase text-[10px] tracking-wider flex items-center space-x-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                <span>2. Agreed Rental Rates Review</span>
              </h4>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                Estimated Monthly Total: ₹ {totalMonthlyBilling.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 px-3">Material & Specification</th>
                    <th className="p-2.5 text-center">Approved Qty</th>
                    <th className="p-2.5 text-center">Dispatched</th>
                    <th className="p-2.5 text-center">Monthly Rate (₹)</th>
                    <th className="p-2.5 text-center">Daily Rate (₹)</th>
                    <th className="p-2.5 text-right px-3">Est. Monthly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => {
                    const activeQty = item.dispatchedQty > 0 ? item.dispatchedQty : item.approvedQty;
                    const lineEst = activeQty * item.agreedMonthlyRate;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="p-2.5 px-3">
                          <strong className="text-slate-900 block">{item.materialName}</strong>
                          {item.materialSize && (
                            <span className="text-[10px] text-slate-500">{item.materialSize}</span>
                          )}
                        </td>
                        <td className="p-2.5 text-center font-bold text-slate-800">{item.approvedQty} Nos</td>
                        <td className="p-2.5 text-center font-mono font-bold text-blue-700">
                          {item.dispatchedQty} Nos
                        </td>
                        <td className="p-2.5 text-center">
                          <div className="inline-flex items-center space-x-1">
                            <span className="text-slate-400 font-mono">₹</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.agreedMonthlyRate}
                              onChange={(e) =>
                                handleMonthlyRateChange(idx, parseFloat(e.target.value) || 0)
                              }
                              className="w-20 p-1.5 text-center font-bold font-mono border border-slate-300 rounded-lg bg-emerald-50/40 text-emerald-900 focus:bg-white focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                        </td>
                        <td className="p-2.5 text-center">
                          <div className="inline-flex items-center space-x-1">
                            <span className="text-slate-400 font-mono">₹</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.agreedDailyRate}
                              onChange={(e) =>
                                handleDailyRateChange(idx, parseFloat(e.target.value) || 0)
                              }
                              className="w-16 p-1.5 text-center font-mono border border-slate-300 rounded-lg bg-slate-50 text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                        </td>
                        <td className="p-2.5 text-right px-3 font-mono font-bold text-slate-900">
                          ₹ {lineEst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Transport Charges */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900 uppercase text-[10px] tracking-wider flex items-center space-x-1.5">
              <Truck className="w-3.5 h-3.5 text-indigo-600" />
              <span>3. Transport & Cartage Commercials</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Transport Responsibility</label>
                <select
                  value={transportResponsibility}
                  onChange={(e) => setTransportResponsibility(e.target.value)}
                  className="crm-control bg-white font-medium"
                >
                  <option value="CUSTOMER_ARRANGED">Customer Scope (Client Arranged)</option>
                  <option value="COMPANY_ARRANGED">Company Scope (Buildrich Arranged)</option>
                </select>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Agreed Transport Charge (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={agreedTransportCharge}
                  onChange={(e) => setAgreedTransportCharge(parseFloat(e.target.value) || 0)}
                  className="crm-control bg-white font-mono"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Billing Treatment</label>
                <select
                  value={transportBillingTreatment}
                  onChange={(e) => setTransportBillingTreatment(e.target.value)}
                  className="crm-control bg-white font-medium"
                >
                  <option value="SEPARATELY_BILLED">Separately Billed on Invoice</option>
                  <option value="INCLUDED_IN_RENTAL">Included in Rental Rate</option>
                  <option value="TO_PAY">To Pay by Customer Directly</option>
                </select>
              </div>
            </div>
          </div>
          </fieldset>

          {/* Footer Buttons */}
          <div className="flex justify-between items-center pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="crm-btn-ghost px-4 py-1.5"
            >
              {isLocked ? 'Close' : 'Cancel'}
            </button>
            {!isLocked && (
              <button
                type="submit"
                disabled={isSubmitting}
                className="crm-btn-primary bg-indigo-600 hover:bg-indigo-700 flex items-center space-x-2 px-5 py-2 shadow-sm font-bold"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Confirming Commercials...' : 'Confirm & Forward to Billing & Invoices'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

