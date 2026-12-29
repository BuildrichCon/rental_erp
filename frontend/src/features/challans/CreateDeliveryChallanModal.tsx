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
  Truck,
  CheckCircle2,
  AlertTriangle,
  PackageCheck,
  Building2,
  ShieldAlert,
} from 'lucide-react';

interface CreateDeliveryChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  preSelectedDealId?: string;
  onSuccess: (newChallan: any) => void;
}

export const CreateDeliveryChallanModal: React.FC<CreateDeliveryChallanModalProps> = ({
  isOpen,
  onClose,
  preSelectedDealId,
  onSuccess,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const isStoreUser = user?.role === 'STORE' || user?.role === 'ADMIN';

  const [deals, setDeals] = useState<any[]>([]);
  const [selectedDealId, setSelectedDealId] = useState<string>(preSelectedDealId || '');
  const [selectedDeal, setSelectedDeal] = useState<any | null>(null);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Transport details state
  const [transportMode, setTransportMode] = useState('COMPANY_VEHICLE');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [transporter, setTransporter] = useState('Buildrich Logistics');
  const [transportResponsibility, setTransportResponsibility] = useState('CUSTOMER_ARRANGED');
  const [poNumber, setPoNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [sameAsCompanyAddress, setSameAsCompanyAddress] = useState(false);
  const [poDate, setPoDate] = useState('');
  const [challanDate, setChallanDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('Material dispatched in sound condition for rental.');

  // Form errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Items to dispatch state
  const [dispatchItems, setDispatchItems] = useState<
    {
      materialId: string;
      materialName: string;
      materialSize?: string;
      approvedQty: number;
      dispatchedQty: number;
      remainingQty: number;
      availableQty: number;
      dispatchQty: number;
      ownership: string;
      remarks: string;
    }[]
  >([]);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setErrors({});
      setTouched({});
      setChallanDate(new Date().toISOString().split('T')[0]);
      fetchEligibleDeals();
    }
  }, [isOpen]);

  useEffect(() => {
    if (preSelectedDealId) {
      setSelectedDealId(preSelectedDealId);
    }
  }, [preSelectedDealId]);

  useEffect(() => {
    if (selectedDealId) {
      loadDealDetails(selectedDealId);
    } else {
      setSelectedDeal(null);
      setDispatchItems([]);
    }
  }, [selectedDealId]);

  const fetchEligibleDeals = async () => {
    setLoadingDeals(true);
    try {
      const res = await apiRequest('/deals');
      // Only include deals that do NOT already have a Delivery Challan created
      const eligible = (res.deals || []).filter(
        (d: any) =>
          (d.status === 'APPROVED' ||
            d.status === 'STOCK_CONFIRMED' ||
            d.status === 'READY_FOR_DISPATCH') &&
          (!d.deliveryChallans || d.deliveryChallans.length === 0) &&
          (d._count?.deliveryChallans ?? 0) === 0
      );
      setDeals(eligible);

      if (preSelectedDealId) {
        setSelectedDealId(preSelectedDealId);
      } else if (eligible.length > 0 && !selectedDealId) {
        setSelectedDealId(eligible[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load eligible deals:', err);
      toast.error('Failed to load eligible deals');
    } finally {
      setLoadingDeals(false);
    }
  };

  const loadDealDetails = async (dealId: string) => {
    try {
      const res = await apiRequest(`/deals/${dealId}`);
      const deal = res.deal;
      setSelectedDeal(deal);

      setPoNumber(deal.poNumber || '');
      setPoDate(deal.poDate ? new Date(deal.poDate).toISOString().split('T')[0] : '');
      setSameAsCompanyAddress(false);
      setDeliveryAddress(deal.siteAddress || deal.customer?.shippingAddress || deal.customer?.billingAddress || '');

      if (deal.transportResponsibility) {
        setTransportResponsibility(deal.transportResponsibility);
      }
      if (deal.transportMode) {
        setTransportMode(deal.transportMode);
      }
      if (deal.transportResponsibility === 'COMPANY_ARRANGED' || deal.transportResponsibility === 'COMPANY_PROVIDED') {
        setTransporter('Buildrich Logistics Yard');
      } else {
        setTransporter('Customer Arranged Transport');
      }

      const items = (deal.items || []).map((item: any) => {
        const approved = item.approvedQty || item.requestedQty || 0;
        const dispatched = item.dispatchedQty || 0;
        const remaining = Math.max(0, approved - dispatched);
        const available = item.availableQty ?? 9999;
        return {
          materialId: item.materialId,
          materialName: item.material?.name || 'Item',
          materialSize: item.material?.size,
          approvedQty: approved,
          dispatchedQty: dispatched,
          remainingQty: remaining,
          availableQty: available,
          dispatchQty: remaining > 0 ? remaining : 0,
          ownership: item.ownership || 'OWNED',
          remarks: '',
        };
      });

      setDispatchItems(items);
    } catch (err: any) {
      console.error('Failed to load deal details:', err);
      toast.error('Failed to load deal details');
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!deliveryAddress.trim()) {
      errs.deliveryAddress = 'Delivery address is required';
    }
    if (!selectedDealId) {
      errs.selectedDealId = 'Please select an approved rental deal.';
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

    const totalQty = dispatchItems.reduce((sum, item) => sum + (Number(item.dispatchQty) || 0), 0);
    if (totalQty <= 0) {
      errs.items = 'Please specify dispatch quantity (> 0) for at least one item.';
    }

    // Enforce remaining deal allocation and yard stock validation
    for (const item of dispatchItems) {
      if (item.dispatchQty > 0) {
        if (item.dispatchQty > item.remainingQty) {
          errs[`qty_${item.materialId}`] = `Dispatch qty (${item.dispatchQty}) exceeds remaining approved (${item.remainingQty}) for ${item.materialName}.`;
        }
        if (item.dispatchQty > item.availableQty) {
          errs[`stock_${item.materialId}`] = `Dispatch qty (${item.dispatchQty}) exceeds yard available stock (${item.availableQty}) for ${item.materialName}.`;
        }
      }
    }

    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      setErrorMsg(Object.values(errs)[0]);
    }
    return Object.keys(errs).length === 0;
  };

  const handleQtyChange = (idx: number, val: number) => {
    setDispatchItems((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], dispatchQty: Math.max(0, val) };
      return updated;
    });
  };

  const handleSetMax = (idx: number) => {
    setDispatchItems((prev) => {
      const updated = [...prev];
      const maxAllowed = Math.min(updated[idx].remainingQty, updated[idx].availableQty);
      updated[idx] = { ...updated[idx], dispatchQty: Math.max(0, maxAllowed) };
      return updated;
    });
  };

  const handleRemarksChange = (idx: number, remarks: string) => {
    setDispatchItems((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], remarks };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setTouched({
      selectedDealId: true,
      vehicleNumber: true,
      driverName: true,
      driverPhone: true,
    });

    if (!validate()) {
      toast.error('Please check the form for missing or invalid transport details');
      return;
    }

    const validItems = dispatchItems
      .filter((i) => i.dispatchQty > 0)
      .map((i) => ({
        materialId: i.materialId,
        ownership: i.ownership,
        quantity: Number(i.dispatchQty),
        remarks: i.remarks,
      }));

    setIsSubmitting(true);
    try {
      const payload = {
        dealId: selectedDealId,
        challanDate: challanDate ? new Date(challanDate).toISOString() : undefined,
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        driverName: driverName.trim(),
        driverPhone: driverPhone.trim(),
        transporter: transporter.trim(),
        transportMode,
        transportResponsibility,
        poNumber: poNumber.trim() || undefined,
        poDate: poDate ? new Date(poDate).toISOString() : undefined,
        notes: notes.trim() || undefined,
        items: validItems,
      };

      const res = await apiRequest('/delivery-challans', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toast.success(`Delivery Challan ${res.deliveryChallan?.challanNumber || ''} created & yard stock posted!`);
      onSuccess(res.deliveryChallan);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create delivery challan.');
      toast.error(err.message || 'Failed to create delivery challan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  if (!isStoreUser) {
    return (
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 text-center space-y-4 border border-slate-200">
          <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h3 className="font-extrabold text-base text-slate-900">Store Department Authorization Required</h3>
          <p className="text-xs text-slate-500">
            Delivery Challan creation and inventory dispatch are restricted strictly to Store personnel (Role: <strong>STORE</strong> or <strong>ADMIN</strong>).
          </p>
          <button
            onClick={onClose}
            className="crm-btn-dark"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Header matching CRM modal head */}
        <div className="p-5 px-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900 tracking-tight">Create Delivery Challan (Outward Dispatch)</h3>
              <p className="text-xs text-slate-500">
                Store Department &bull; Vehicle details, transport mode & inventory deduction
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="p-6 space-y-5 text-xs">
          {/* Step 1: Select Deal */}
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
            <div className="flex justify-between items-center">
              <label className="crm-section-title mb-0 flex items-center space-x-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-600" />
                <span>1. Select Approved Rental Deal</span>
              </label>
              {selectedDeal && (
                <span className="crm-tag crm-tag--ok">{selectedDeal.status}</span>
              )}
            </div>

            <select
              value={selectedDealId}
              onChange={(e) => setSelectedDealId(e.target.value)}
              className="crm-control font-semibold bg-white"
              disabled={isSubmitting}
            >
              <option value="">-- Choose Approved Deal Awaiting Dispatch --</option>
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.dealNumber} - {d.customer?.legalName} (Site: {d.siteAddress || 'Pune'}) [{d.status}]
                </option>
              ))}
            </select>
            {errors.selectedDealId && <p className="crm-err">{errors.selectedDealId}</p>}

            {selectedDeal && (
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs border-t border-slate-200/80">
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">Customer Organization:</span>
                  <strong className="text-slate-900 text-xs">{selectedDeal.customer?.legalName}</strong>
                  <div className="text-slate-500 font-mono text-[11px]">{selectedDeal.customer?.contactPhone}</div>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block text-[11px]">Site Address:</span>
                  <div className="font-semibold text-slate-800 text-xs truncate">{selectedDeal.siteAddress}</div>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Transport & Vehicle Information */}
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3.5">
            <label className="crm-section-title mb-0 flex items-center space-x-1.5">
              <Truck className="w-3.5 h-3.5 text-blue-600" />
              <span>2. Transport & Vehicle Details</span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="crm-label">Way of Transport</label>
                <select
                  value={transportMode}
                  onChange={(e) => {
                    const mode = e.target.value;
                    setTransportMode(mode);
                    if (mode === 'COMPANY_VEHICLE') {
                      setTransportResponsibility('COMPANY_ARRANGED');
                      if (!transporter || transporter === 'Customer Arranged Transport') {
                        setTransporter('Buildrich Logistics Yard');
                      }
                    } else if (mode === 'CUSTOMER_VEHICLE') {
                      setTransportResponsibility('CUSTOMER_ARRANGED');
                      if (!transporter || transporter === 'Buildrich Logistics Yard') {
                        setTransporter('Customer Arranged Transport');
                      }
                    }
                    // For THIRD_PARTY_TRANSPORTER: responsibility is kept as selected/customizable
                  }}
                  className="crm-control bg-white font-semibold"
                >
                  <option value="COMPANY_VEHICLE">Company Vehicle (Tempo / Truck)</option>
                  <option value="CUSTOMER_VEHICLE">Customer Arranged Vehicle</option>
                  <option value="THIRD_PARTY_TRANSPORTER">Third-Party Logistics</option>
                </select>
              </div>

              <div>
                <label className="crm-label">
                  Vehicle No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. MH-12-RN-4589"
                  className={`crm-control bg-white font-mono uppercase font-bold ${
                    errors.vehicleNumber ? 'crm-control-error' : ''
                  }`}
                />
                {errors.vehicleNumber && <p className="crm-err">{errors.vehicleNumber}</p>}
              </div>

              <div>
                <label className="crm-label">
                  Driver Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="e.g. Ramesh Pawar"
                  className={`crm-control bg-white font-semibold ${errors.driverName ? 'crm-control-error' : ''}`}
                />
                {errors.driverName && <p className="crm-err">{errors.driverName}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="crm-label">
                  Driver Mobile No. <span className="text-rose-500">*</span>
                </label>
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
                  placeholder="e.g. 9876543210"
                  className={`crm-control bg-white font-mono ${errors.driverPhone ? 'crm-control-error' : ''}`}
                />
                {errors.driverPhone && <p className="crm-err">{errors.driverPhone}</p>}
              </div>

              <div>
                <label className="crm-label">Transporter Name</label>
                <input
                  type="text"
                  value={transporter}
                  onChange={(e) => setTransporter(e.target.value)}
                  placeholder="e.g. Buildrich Logistics"
                  className="crm-control bg-white"
                />
              </div>

              <div>
                <label className="crm-label">Transport Responsibility</label>
                <select
                  value={transportResponsibility}
                  onChange={(e) => setTransportResponsibility(e.target.value)}
                  className="crm-control bg-white"
                >
                  <option value="CUSTOMER_ARRANGED">Customer Scope (Client Arranged)</option>
                  <option value="COMPANY_ARRANGED">Company Scope (Buildrich Arranged)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="crm-label">Delivery Challan Date *</label>
                <input
                  type="date"
                  required
                  value={challanDate}
                  onChange={(e) => setChallanDate(e.target.value)}
                  className="crm-control bg-white"
                />
              </div>
              <div>
                <label className="crm-label">Client PO / Work Order No. (Optional)</label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  placeholder="e.g. PO/2026/894"
                  className="crm-control bg-white font-mono"
                />
              </div>
              <div>
                <label className="crm-label">Dispatch Notes / Remarks</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Returnable scaffolding material, bundled"
                  className="crm-control bg-white"
                />
              </div>
              <div className="md:col-span-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="crm-label !mb-0">
                    Delivery Address <span className="text-rose-500">*</span>
                  </label>
                  <label className="inline-flex items-center space-x-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sameAsCompanyAddress}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSameAsCompanyAddress(checked);
                        if (checked) {
                          const addr = selectedDeal?.customer?.billingAddress || selectedDeal?.siteAddress || '';
                          setDeliveryAddress(addr);
                          if (errors.deliveryAddress) setErrors((prev) => ({ ...prev, deliveryAddress: '' }));
                        } else {
                          setDeliveryAddress('');
                        }
                      }}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span>Use Company Address as Delivery Address</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={deliveryAddress}
                  disabled={sameAsCompanyAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    if (errors.deliveryAddress) setErrors((prev) => ({ ...prev, deliveryAddress: '' }));
                  }}
                  placeholder="Enter delivery / site address..."
                  className={`crm-control ${sameAsCompanyAddress ? 'bg-slate-100 text-slate-600' : 'bg-white'} ${errors.deliveryAddress ? 'crm-control-error' : ''}`}
                />
                {errors.deliveryAddress && <p className="crm-err">{errors.deliveryAddress}</p>}
              </div>
            </div>
          </div>

          {/* Step 3: Materials to Dispatch Table */}
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
            <div className="flex justify-between items-center">
              <label className="crm-section-title mb-0 flex items-center space-x-1.5">
                <PackageCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>3. Materials Verification & Dispatch Quantity</span>
              </label>
              <span className="text-[10px] text-slate-500 font-semibold">
                Yard stock will be automatically deducted upon submission.
              </span>
            </div>

            {errors.items && <p className="crm-err">{errors.items}</p>}

            {dispatchItems.length === 0 ? (
              <div className="p-6 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
                Please select a deal above to load materials.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-bold text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="p-2.5 px-3">Material</th>
                      <th className="p-2.5 text-center">Deal Qty</th>
                      <th className="p-2.5 text-center">Dispatched</th>
                      <th className="p-2.5 text-center">Remaining</th>
                      <th className="p-2.5 text-center">Yard Stock</th>
                      <th className="p-2.5 text-center w-28">Dispatch Now</th>
                      <th className="p-2.5 px-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dispatchItems.map((item, idx) => (
                      <tr key={item.materialId} className="hover:bg-slate-50">
                        <td className="p-2.5 px-3">
                          <strong className="text-slate-900">{item.materialName}</strong>
                          {item.materialSize && (
                            <span className="block text-[10px] text-slate-500">{item.materialSize}</span>
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono font-semibold">{item.approvedQty}</td>
                        <td className="p-2.5 text-center font-mono text-slate-500">{item.dispatchedQty}</td>
                        <td className="p-2.5 text-center font-mono font-bold text-blue-700">
                          {item.remainingQty}
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`crm-tag ${
                              item.availableQty >= item.remainingQty ? 'crm-tag--ok' : 'crm-tag--bad'
                            }`}
                          >
                            {item.availableQty} Nos
                          </span>
                        </td>
                        <td className="p-2.5 text-center">
                          <div className="flex flex-col items-center space-y-1">
                            <div className="flex items-center space-x-1.5">
                              <input
                                type="number"
                                min="0"
                                value={item.dispatchQty === 0 ? '' : item.dispatchQty}
                                placeholder="0"
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const parsed = raw === '' ? 0 : parseInt(raw, 10);
                                  handleQtyChange(idx, isNaN(parsed) ? 0 : parsed);
                                }}
                                className={`w-20 p-1.5 text-center font-bold font-mono border rounded-lg focus:outline-none transition-colors ${
                                  item.dispatchQty > item.remainingQty
                                    ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-2 focus:ring-rose-500'
                                    : item.dispatchQty > item.availableQty
                                    ? 'border-amber-400 bg-amber-50 text-amber-900 focus:ring-2 focus:ring-amber-500'
                                    : 'border-slate-300 bg-blue-50/50 text-blue-900 focus:bg-white focus:ring-2 focus:ring-blue-500'
                                }`}
                              />
                              {item.remainingQty > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleSetMax(idx)}
                                  className="text-[10px] font-bold px-1.5 py-1 rounded bg-slate-100 hover:bg-blue-100 text-blue-700 border border-slate-200 transition-colors cursor-pointer"
                                  title={`Click to fill maximum remaining deal allocation (${item.remainingQty} Nos)`}
                                >
                                  Max
                                </button>
                              )}
                            </div>
                            {item.dispatchQty > item.remainingQty && (
                              <span className="text-[10px] font-semibold text-rose-600 block leading-tight">
                                Max {item.remainingQty} allowed
                              </span>
                            )}
                            {item.dispatchQty > item.availableQty && item.dispatchQty <= item.remainingQty && (
                              <span className="text-[10px] font-semibold text-amber-600 block leading-tight">
                                Exceeds yard stock ({item.availableQty})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-2.5 px-3">
                          <input
                            type="text"
                            value={item.remarks}
                            onChange={(e) => handleRemarksChange(idx, e.target.value)}
                            placeholder="Optional remark"
                            className="w-full p-1.5 text-[11px] border border-slate-200 rounded-lg bg-white"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 font-bold border-t border-slate-200 text-slate-800">
                      <td colSpan={5} className="p-2.5 px-3 text-right">
                        Total Dispatch Quantity:
                      </td>
                      <td className="p-2.5 text-center font-mono text-sm text-blue-700">
                        {dispatchItems.reduce((s, i) => s + (i.dispatchQty || 0), 0)} Nos
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="crm-btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || dispatchItems.length === 0}
              className="crm-btn-primary"
            >
              <Truck className="w-4 h-4" />
              <span>{isSubmitting ? 'Posting Dispatch & Challan...' : 'Generate Delivery Challan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
