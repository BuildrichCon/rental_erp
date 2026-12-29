import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import {
  isValidVehicleNo,
  isValidMobile,
  VEHICLE_ERROR_MESSAGE,
  MOBILE_ERROR_MESSAGE,
  sanitizeMobileInput,
} from '../../lib/validators';
import {
  X,
  ArrowDownLeft,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Package,
} from 'lucide-react';

interface CreateInwardChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newInward: any) => void;
}

export const CreateInwardChallanModal: React.FC<CreateInwardChallanModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();

  const [challans, setChallans] = useState<any[]>([]);
  const [challanSearch, setChallanSearch] = useState<string>('');
  const [selectedChallanId, setSelectedChallanId] = useState<string>('');
  const [selectedDealId, setSelectedDealId] = useState<string>('');
  const [selectedDeal, setSelectedDeal] = useState<any | null>(null);
  const [loadingChallans, setLoadingChallans] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Transport details
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [transporter, setTransporter] = useState('Buildrich Logistics Yard');
  const [customerRepresentative, setCustomerRepresentative] = useState('');
  const [woNumber, setWoNumber] = useState('');
  const [notes, setNotes] = useState('Material return received in yard, inspection completed.');

  // Form errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Items to return state
  const [returnItems, setReturnItems] = useState<
    {
      materialId: string;
      materialName: string;
      materialSize?: string;
      dispatchedQty: number;
      returnedQty: number;
      outstandingQty: number;
      receivedQty: number;
      acceptedQty: number;
      damagedQty: number;
      missingQty: number;
      repairCostPerUnit: number;
      replaceCostPerUnit: number;
      inspectionRemarks: string;
      ownership: string;
      supplierId?: string;
    }[]
  >([]);

  useEffect(() => {
    if (isOpen) {
      setErrors({});
      fetchEligibleChallans();
    }
  }, [isOpen]);

  useEffect(() => {
    const dc = challans.find((c) => c.id === selectedChallanId);
    if (dc) {
      setSelectedDealId(dc.dealId);
      loadChallanDetails(dc);
    } else {
      setSelectedDealId('');
      setSelectedDeal(null);
      setReturnItems([]);
    }
  }, [selectedChallanId, challans]);

  const fetchEligibleChallans = async () => {
    setLoadingChallans(true);
    try {
      const [dcRes, dealsRes] = await Promise.all([
        apiRequest('/delivery-challans'),
        apiRequest('/deals'),
      ]);
      const dealMap = new Map<string, any>(
        (dealsRes.deals || []).map((d: any) => [d.id, d])
      );

      const eligible = (dcRes.challans || [])
        .map((dc: any) => ({
          ...dc,
          fullDeal: dealMap.get(dc.dealId) || dc.deal,
        }))
        .filter((dc: any) => {
          const dealItems = dc.fullDeal?.items || [];
          const hasDealOutstanding = dealItems.some(
            (it: any) => Number(it.dispatchedQty || 0) > Number(it.returnedQty || 0)
          );
          return (dc.items?.length || 0) > 0 && (dealItems.length === 0 || hasDealOutstanding);
        });

      setChallans(eligible);
      if (eligible.length > 0 && !selectedChallanId) {
        setSelectedChallanId(eligible[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load delivery challans:', err);
      toast.error('Failed to load delivery challans');
    } finally {
      setLoadingChallans(false);
    }
  };

  const loadChallanDetails = async (dc: any) => {
    try {
      const res = await apiRequest(`/deals/${dc.dealId}`);
      const deal = res.deal;
      setSelectedDeal(deal);

      const dealItemMap = new Map<string, any>(
        (deal.items || []).map((di: any) => [di.materialId, di])
      );

      const items = (dc.items || [])
        .map((dcItem: any) => {
          const dealItem = dealItemMap.get(dcItem.materialId);
          const dcDispatched = Number(dcItem.quantity ?? dcItem.dispatchedQty ?? 0);
          const dealOutstanding = dealItem
            ? Math.max(0, Number(dealItem.dispatchedQty || 0) - Number(dealItem.returnedQty || 0))
            : dcDispatched;
          const outstanding = Math.min(dcDispatched, dealOutstanding);

          return {
            materialId: dcItem.materialId,
            materialName: dcItem.material?.name || dealItem?.material?.name || 'Item',
            materialSize: dcItem.material?.size || dealItem?.material?.size,
            dispatchedQty: dcDispatched,
            returnedQty: Number(dealItem?.returnedQty || 0),
            outstandingQty: outstanding,
            receivedQty: outstanding > 0 ? outstanding : 0,
            acceptedQty: outstanding > 0 ? outstanding : 0,
            damagedQty: 0,
            missingQty: 0,
            repairCostPerUnit: 0,
            replaceCostPerUnit: Number(dcItem.material?.replacementCost || dealItem?.material?.replacementCost || 0),
            inspectionRemarks: 'Good condition',
            ownership: dcItem.ownership || dealItem?.ownership || 'OWNED',
            supplierId: dcItem.supplierId || dealItem?.supplierId,
          };
        })
        .filter((i: any) => i.outstandingQty > 0);

      setReturnItems(items);
    } catch (err: any) {
      console.error('Failed to load delivery challan items:', err);
      toast.error('Failed to load delivery challan items');
    }
  };

  const handleItemChange = (idx: number, field: string, val: any) => {
    setReturnItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[idx], [field]: val };

      // Auto adjust acceptedQty if user changes receivedQty
      if (field === 'receivedQty') {
        const num = Math.max(0, parseInt(val, 10) || 0);
        item.receivedQty = num;
        item.acceptedQty = Math.max(0, num - item.damagedQty - item.missingQty);
      } else if (field === 'damagedQty' || field === 'missingQty') {
        const d = field === 'damagedQty' ? Math.max(0, parseInt(val, 10) || 0) : item.damagedQty;
        const m = field === 'missingQty' ? Math.max(0, parseInt(val, 10) || 0) : item.missingQty;
        item.damagedQty = d;
        item.missingQty = m;
        item.acceptedQty = Math.max(0, item.receivedQty - d - m);
      }

      updated[idx] = item;
      return updated;
    });
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!selectedChallanId || !selectedDealId) {
      errs.selectedChallanId = 'Please select a delivery challan.';
    }
    if (!vehicleNumber.trim()) {
      errs.vehicleNumber = 'Vehicle number is required.';
    } else if (!isValidVehicleNo(vehicleNumber)) {
      errs.vehicleNumber = VEHICLE_ERROR_MESSAGE;
    }
    if (!driverName.trim()) {
      errs.driverName = 'Driver name is required.';
    }
    if (!driverPhone.trim()) {
      errs.driverPhone = 'Driver mobile number is required.';
    } else if (!isValidMobile(driverPhone)) {
      errs.driverPhone = MOBILE_ERROR_MESSAGE;
    }

    const totalReceived = returnItems.reduce((sum, item) => sum + (Number(item.receivedQty) || 0), 0);
    if (totalReceived <= 0) {
      errs.items = 'Please specify received return quantity (> 0) for at least one item.';
    }

    for (const item of returnItems) {
      if (item.receivedQty > 0) {
        if (item.receivedQty > item.outstandingQty) {
          errs[`qty_${item.materialId}`] = `Received qty (${item.receivedQty}) exceeds eligible outstanding quantity (${item.outstandingQty}) for ${item.materialName}.`;
        }
        if (item.acceptedQty + item.damagedQty + item.missingQty !== item.receivedQty) {
          errs[`math_${item.materialId}`] = `Accepted (${item.acceptedQty}) + Damaged (${item.damagedQty}) + Balance (${item.missingQty}) must equal Received (${item.receivedQty}) for ${item.materialName}.`;
        }
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error('Please check the form for validation errors');
      return;
    }

    const activeItems = returnItems
      .filter((i) => i.receivedQty > 0)
      .map((i) => ({
        materialId: i.materialId,
        ownership: i.ownership,
        supplierId: i.supplierId || undefined,
        qtyAsPerDc: i.dispatchedQty,
        receivedQty: Number(i.receivedQty),
        acceptedQty: Number(i.acceptedQty),
        damagedQty: Number(i.damagedQty),
        missingQty: Number(i.missingQty),
        inspectionRemarks: i.inspectionRemarks,
        repairCostPerUnit: Number(i.repairCostPerUnit || 0),
        replaceCostPerUnit: Number(i.replaceCostPerUnit || 0),
      }));

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/returns', {
        method: 'POST',
        body: JSON.stringify({
          dealId: selectedDealId,
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          driverName: driverName.trim(),
          driverPhone: driverPhone.trim(),
          transporter: transporter.trim(),
          customerRepresentative: customerRepresentative.trim() || undefined,
          woNumber: woNumber.trim() || undefined,
          notes: notes.trim(),
          items: activeItems,
        }),
      });

      toast.success(`Inward Challan ${res.inwardChallan.challanNumber} generated successfully!`);
      onSuccess(res.inwardChallan);
      onClose();
    } catch (err: any) {
      console.error('Failed to create inward challan:', err);
      toast.error(err.message || 'Failed to record inward return');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="crm-card max-w-4xl w-full p-6 shadow-2xl border border-slate-300 animate-in fade-in zoom-in duration-150 my-6">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">Record Inward Return Gate-In</h3>
              <p className="text-xs text-slate-500">Gate-in inspection, physical count, and damage assessment</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 font-bold p-1">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Delivery Challan Selector */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="crm-label font-bold !mb-0">Select Delivery Challan *</label>
              <input
                type="text"
                value={challanSearch}
                onChange={(e) => setChallanSearch(e.target.value)}
                placeholder="Search DC no, company name, or deal..."
                className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-slate-400 sm:w-64"
              />
            </div>
            <select
              value={selectedChallanId}
              onChange={(e) => setSelectedChallanId(e.target.value)}
              className="crm-control font-semibold bg-white"
              disabled={loadingChallans}
            >
              <option value="">-- Choose Delivery Challan (DC) --</option>
              {challans
                .filter((dc) => {
                  const q = challanSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    dc.challanNumber?.toLowerCase().includes(q) ||
                    dc.deal?.customer?.legalName?.toLowerCase().includes(q) ||
                    dc.deal?.dealNumber?.toLowerCase().includes(q) ||
                    dc.siteAddress?.toLowerCase().includes(q)
                  );
                })
                .map((dc) => {
                  const dcQty = (dc.items || []).reduce(
                    (sum: number, it: any) => sum + Number(it.quantity ?? it.dispatchedQty ?? 0),
                    0
                  );
                  const dateStr = dc.challanDate
                    ? new Date(dc.challanDate).toLocaleDateString('en-IN')
                    : '';
                  const isLegacy = dc.fullDeal?.paymentTerms === 'Legacy / Opening Balance Import';
                  return (
                    <option key={dc.id} value={dc.id}>
                      {dc.challanNumber} — {dc.deal?.customer?.legalName || 'Customer'} ({dateStr}) • {dcQty} Nos{' '}
                      {isLegacy ? '[Old Company]' : `[${dc.deal?.dealNumber || ''}]`}
                    </option>
                  );
                })}
            </select>
            {errors.selectedChallanId && <div className="crm-err">{errors.selectedChallanId}</div>}
          </div>

          {/* Vehicle & Transport Details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="crm-label">Return Vehicle No *</label>
              <input
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                placeholder="MH 12 AB 1234"
                className={`crm-control font-mono font-bold ${errors.vehicleNumber ? 'crm-control-error' : ''}`}
              />
              {errors.vehicleNumber && <div className="crm-err">{errors.vehicleNumber}</div>}
            </div>

            <div>
              <label className="crm-label">Driver Name *</label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Driver full name"
                className={`crm-control ${errors.driverName ? 'crm-control-error' : ''}`}
              />
              {errors.driverName && <div className="crm-err">{errors.driverName}</div>}
            </div>

            <div>
              <label className="crm-label">Driver Mobile No *</label>
              <input
                type="tel"
                inputMode="numeric"
                value={driverPhone}
                onChange={(e) => setDriverPhone(sanitizeMobileInput(e.target.value))}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted) {
                    e.preventDefault();
                    setDriverPhone(sanitizeMobileInput(pasted));
                  }
                }}
                placeholder="9876543210"
                className={`crm-control font-mono ${errors.driverPhone ? 'crm-control-error' : ''}`}
              />
              {errors.driverPhone && <div className="crm-err">{errors.driverPhone}</div>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="crm-label">Transporter</label>
              <input
                type="text"
                value={transporter}
                onChange={(e) => setTransporter(e.target.value)}
                className="crm-control"
              />
            </div>

            <div>
              <label className="crm-label">Customer Rep at Site</label>
              <input
                type="text"
                value={customerRepresentative}
                onChange={(e) => setCustomerRepresentative(e.target.value)}
                placeholder="Site supervisor name"
                className="crm-control"
              />
            </div>

            <div>
              <label className="crm-label">Customer WO / Gate Pass Ref</label>
              <input
                type="text"
                value={woNumber}
                onChange={(e) => setWoNumber(e.target.value)}
                placeholder="e.g. GP-2026-908"
                className="crm-control font-mono"
              />
            </div>
          </div>

          {/* Return Items Table */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="crm-label font-bold text-slate-800">
                Material Inspection Table (On-Site Outstanding Scaffolding)
              </label>
              <span className="text-[11px] text-slate-500 font-medium">
                Rule: Accepted + Damaged + Balance must equal Received
              </span>
            </div>

            {returnItems.length === 0 ? (
              <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                {selectedDealId
                  ? 'No outstanding material pending return for this deal.'
                  : 'Please select a rental deal to load returnable items.'}
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-64 overflow-y-auto">
                <table className="crm-table text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600">
                      <th className="p-2 text-left">Material & Spec</th>
                      <th className="p-2 text-center">Dispatched</th>
                      <th className="p-2 text-center">Outstanding</th>
                      <th className="p-2 text-center w-20">Received *</th>
                      <th className="p-2 text-center w-20">Accepted (Good)</th>
                      <th className="p-2 text-center w-20">Damaged</th>
                      <th className="p-2 text-center w-20">Balance</th>
                      <th className="p-2 text-left">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {returnItems.map((item, idx) => (
                      <tr key={item.materialId} className="border-t border-slate-100 hover:bg-slate-50/60">
                        <td className="p-2 font-medium text-slate-900">
                          <div>{item.materialName}</div>
                          {item.materialSize && (
                            <span className="text-[10px] text-slate-400 font-mono">{item.materialSize}</span>
                          )}
                          {item.ownership === 'SUPPLIER_OWNED' && (
                            <span className="text-[9px] bg-amber-50 text-amber-800 border border-amber-200 px-1 py-0.2 rounded ml-1 font-bold">
                              Supplier Stock
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-center font-mono text-slate-600">{item.dispatchedQty} Nos</td>
                        <td className="p-2 text-center font-mono font-bold text-blue-700">{item.outstandingQty} Nos</td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={item.outstandingQty}
                            value={item.receivedQty}
                            onChange={(e) => handleItemChange(idx, 'receivedQty', e.target.value)}
                            className="crm-control p-1 text-center font-mono font-bold w-full"
                          />
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-emerald-700">
                          {item.acceptedQty}
                        </td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            min={0}
                            value={item.damagedQty}
                            onChange={(e) => handleItemChange(idx, 'damagedQty', e.target.value)}
                            className="crm-control p-1 text-center font-mono text-amber-700 w-full"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            min={0}
                            value={item.missingQty}
                            onChange={(e) => handleItemChange(idx, 'missingQty', e.target.value)}
                            className="crm-control p-1 text-center font-mono text-rose-700 w-full"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.inspectionRemarks}
                            onChange={(e) => handleItemChange(idx, 'inspectionRemarks', e.target.value)}
                            className="crm-control p-1 text-xs w-full"
                            placeholder="Condition notes"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {errors.items && <div className="crm-err mt-1">{errors.items}</div>}
          </div>

          {/* Notes */}
          <div>
            <label className="crm-label">Gate-In Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="crm-control"
              placeholder="e.g. Scaffolding received back at yard in good condition"
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="crm-btn-ghost">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || returnItems.length === 0}
              className="crm-btn-primary"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Recording Gate-In...' : 'Confirm Inward Return & Update Stock'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

