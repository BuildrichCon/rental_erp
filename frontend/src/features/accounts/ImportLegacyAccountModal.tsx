import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { X, Plus, Trash2, Building2, Truck, ArrowDownLeft, CheckCircle2 } from 'lucide-react';

interface ImportLegacyAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  preSelectedCustomer?: any | null;
}

interface ChallanItemRow {
  materialId: string;
  quantity: string;
  monthlyRate: string;
}

interface LegacyDcRow {
  challanNumber: string;
  challanDate: string;
  siteAddress: string;
  vehicleNumber: string;
  driverName: string;
  items: ChallanItemRow[];
}

interface LegacyInRow {
  challanNumber: string;
  returnDate: string;
  vehicleNumber: string;
  items: ChallanItemRow[];
}

export const ImportLegacyAccountModal: React.FC<ImportLegacyAccountModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preSelectedCustomer,
}) => {
  const { toast } = useToast();
  const [materials, setMaterials] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Company Fields
  const [legalName, setLegalName] = useState('');
  const [customerType, setCustomerType] = useState('PROPRIETORSHIP');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [syncMainStock, setSyncMainStock] = useState(true);

  // Historical DCs & Inwards
  const [deliveryChallans, setDeliveryChallans] = useState<LegacyDcRow[]>([
    {
      challanNumber: '',
      challanDate: new Date().toISOString().split('T')[0],
      siteAddress: '',
      vehicleNumber: '',
      driverName: '',
      items: [{ materialId: '', quantity: '', monthlyRate: '' }],
    },
  ]);

  const [inwardChallans, setInwardChallans] = useState<LegacyInRow[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    apiRequest('/materials?limit=100')
      .then((res) => setMaterials(res.materials || []))
      .catch(() => {});

    if (preSelectedCustomer) {
      setLegalName(preSelectedCustomer.legalName || '');
      setSiteAddress(preSelectedCustomer.shippingAddress || preSelectedCustomer.billingAddress || '');
    } else {
      setLegalName('');
      setContactPerson('');
      setContactPhone('');
      setContactEmail('');
      setGstin('');
      setBillingAddress('');
      setSiteAddress('');
    }
  }, [isOpen, preSelectedCustomer]);

  if (!isOpen) return null;

  const addDc = () => {
    setDeliveryChallans((prev) => [
      ...prev,
      {
        challanNumber: '',
        challanDate: new Date().toISOString().split('T')[0],
        siteAddress: siteAddress || '',
        vehicleNumber: '',
        driverName: '',
        items: [{ materialId: '', quantity: '', monthlyRate: '' }],
      },
    ]);
  };

  const removeDc = (idx: number) => {
    setDeliveryChallans((prev) => prev.filter((_, i) => i !== idx));
  };

  const addDcItem = (dcIdx: number) => {
    setDeliveryChallans((prev) =>
      prev.map((dc, i) =>
        i === dcIdx
          ? { ...dc, items: [...dc.items, { materialId: '', quantity: '', monthlyRate: '' }] }
          : dc
      )
    );
  };

  const updateDcItem = (dcIdx: number, itemIdx: number, field: keyof ChallanItemRow, val: string) => {
    setDeliveryChallans((prev) =>
      prev.map((dc, i) => {
        if (i !== dcIdx) return dc;
        const items = dc.items.map((it, j) => {
          if (j !== itemIdx) return it;
          const updated = { ...it, [field]: val };
          if (field === 'materialId') {
            const mat = materials.find((m) => m.id === val);
            if (mat && !updated.monthlyRate) {
              updated.monthlyRate = String(mat.defaultMonthlyRate || 0);
            }
          }
          return updated;
        });
        return { ...dc, items };
      })
    );
  };

  const addInward = () => {
    setInwardChallans((prev) => [
      ...prev,
      {
        challanNumber: '',
        returnDate: new Date().toISOString().split('T')[0],
        vehicleNumber: '',
        items: [{ materialId: '', quantity: '', monthlyRate: '' }],
      },
    ]);
  };

  const removeInward = (idx: number) => {
    setInwardChallans((prev) => prev.filter((_, i) => i !== idx));
  };

  const addInwardItem = (inIdx: number) => {
    setInwardChallans((prev) =>
      prev.map((ic, i) =>
        i === inIdx
          ? { ...ic, items: [...ic.items, { materialId: '', quantity: '', monthlyRate: '' }] }
          : ic
      )
    );
  };

  const updateInwardItem = (inIdx: number, itemIdx: number, field: keyof ChallanItemRow, val: string) => {
    setInwardChallans((prev) =>
      prev.map((ic, i) => {
        if (i !== inIdx) return ic;
        const items = ic.items.map((it, j) => (j === itemIdx ? { ...it, [field]: val } : it));
        return { ...ic, items };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preSelectedCustomer && !legalName.trim()) {
      toast.warning('Please enter Company / Client Name.');
      return;
    }
    if (!preSelectedCustomer && customerType === 'REGISTERED' && !gstin.trim()) {
      toast.warning('GSTIN is compulsory when Constitution Type is Registered.');
      return;
    }

    const formattedDcs = deliveryChallans
      .filter((dc) => dc.challanNumber.trim())
      .map((dc) => ({
        challanNumber: dc.challanNumber.trim(),
        challanDate: dc.challanDate,
        siteAddress: dc.siteAddress.trim() || undefined,
        vehicleNumber: dc.vehicleNumber.trim() || undefined,
        driverName: dc.driverName.trim() || undefined,
        items: dc.items
          .filter((it) => it.materialId && Number(it.quantity) > 0)
          .map((it) => ({
            materialId: it.materialId,
            quantity: parseInt(it.quantity, 10),
            monthlyRate: it.monthlyRate ? parseFloat(it.monthlyRate) : undefined,
          })),
      }))
      .filter((dc) => dc.items.length > 0);

    const formattedInwards = inwardChallans
      .filter((ic) => ic.challanNumber.trim())
      .map((ic) => ({
        challanNumber: ic.challanNumber.trim(),
        returnDate: ic.returnDate,
        vehicleNumber: ic.vehicleNumber.trim() || undefined,
        items: ic.items
          .filter((it) => it.materialId && Number(it.quantity) > 0)
          .map((it) => ({
            materialId: it.materialId,
            quantity: parseInt(it.quantity, 10),
          })),
      }))
      .filter((ic) => ic.items.length > 0);

    if (formattedDcs.length === 0 && formattedInwards.length === 0) {
      toast.warning('Please add at least one Delivery Challan or Inward Challan with material items.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        customerId: preSelectedCustomer?.id || null,
        legalName: preSelectedCustomer ? undefined : legalName.trim(),
        customerType,
        contactPerson: contactPerson.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
        gstin: gstin.trim() || undefined,
        billingAddress: billingAddress.trim() || undefined,
        siteAddress: siteAddress.trim() || undefined,
        syncMainStock,
        deliveryChallans: formattedDcs,
        inwardChallans: formattedInwards,
      };

      const res = await apiRequest('/customers/import-legacy', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toast.success(res.message || 'Old company account & historical challans saved!');
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to import legacy data');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {preSelectedCustomer
                ? `Add Old Data: ${preSelectedCustomer.legalName}`
                : 'Add Old Company Account & Historical Stock'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Record past Delivery Challans, dates, Inward returns, and automatically balance Main Yard Stock
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* Section 1: Company Info (only when creating new old company) */}
          {!preSelectedCustomer && (
            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
              <div className="font-semibold text-slate-800 flex items-center space-x-1.5">
                <Building2 className="w-4 h-4 text-slate-600" />
                <span>1. Old Company Account Details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="crm-label">Company / Client Name *</label>
                  <input
                    type="text"
                    required
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="e.g. Jai Hind Builders Pvt Ltd"
                    className="crm-control bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Constitution Type</label>
                  <select
                    value={customerType}
                    onChange={(e) => setCustomerType(e.target.value)}
                    className="crm-control bg-white"
                  >
                    <option value="REGISTERED">Registered</option>
                    <option value="UNREGISTERED">Unregistered</option>
                    <option value="PROPRIETORSHIP">Proprietorship</option>
                    <option value="PRIVATE_LIMITED">Private Limited</option>
                    <option value="PARTNERSHIP">Partnership</option>
                    <option value="INDIVIDUAL">Individual</option>
                  </select>
                </div>
                <div>
                  <label className="crm-label">Contact Person</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="e.g. Mr. Patil"
                    className="crm-control bg-white"
                  />
                </div>
                <div>
                  <label className="crm-label">Mobile Number</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="crm-control bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="crm-label">
                    {customerType === 'REGISTERED' ? (
                      <>
                        GSTIN <span className="text-rose-500">*</span>
                      </>
                    ) : (
                      'GSTIN (Optional)'
                    )}
                  </label>
                  <input
                    type="text"
                    required={!preSelectedCustomer && customerType === 'REGISTERED'}
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="e.g. 27ABCDE1234F1Z5"
                    className={`crm-control bg-white font-mono ${
                      customerType === 'REGISTERED' && !gstin.trim() ? 'border-amber-300' : ''
                    }`}
                  />
                </div>
                <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="crm-label">Company Billing Address</label>
                    <input
                      type="text"
                      value={billingAddress}
                      onChange={(e) => setBillingAddress(e.target.value)}
                      placeholder="e.g. Wagholi, Pune"
                      className="crm-control bg-white"
                    />
                  </div>
                  <div>
                    <label className="crm-label">Site Delivery Address</label>
                    <input
                      type="text"
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      placeholder="e.g. Wagholi Site"
                      className="crm-control bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Section 2: Historical Delivery Challans */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-slate-800 flex items-center space-x-1.5">
                <Truck className="w-4 h-4 text-emerald-600" />
                <span>2. Historical Delivery Challans (Outward Stock)</span>
              </div>
              <button
                type="button"
                onClick={addDc}
                className="crm-btn-ghost text-xs inline-flex items-center space-x-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Another DC</span>
              </button>
            </div>

            {deliveryChallans.map((dc, dcIdx) => (
              <div key={dcIdx} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-700">Delivery Challan #{dcIdx + 1}</span>
                  {deliveryChallans.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeDc(dcIdx)}
                      className="text-rose-600 hover:text-rose-700 text-[11px] inline-flex items-center space-x-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove DC</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="crm-label">DC Number *</label>
                    <input
                      type="text"
                      value={dc.challanNumber}
                      onChange={(e) =>
                        setDeliveryChallans((prev) =>
                          prev.map((d, i) => (i === dcIdx ? { ...d, challanNumber: e.target.value } : d))
                        )
                      }
                      placeholder="e.g. DC/303/2026-27"
                      className="crm-control font-mono"
                    />
                  </div>
                  <div>
                    <label className="crm-label">DC Date *</label>
                    <input
                      type="date"
                      value={dc.challanDate}
                      onChange={(e) =>
                        setDeliveryChallans((prev) =>
                          prev.map((d, i) => (i === dcIdx ? { ...d, challanDate: e.target.value } : d))
                        )
                      }
                      className="crm-control"
                    />
                  </div>
                  <div>
                    <label className="crm-label">Site / Location</label>
                    <input
                      type="text"
                      value={dc.siteAddress}
                      onChange={(e) =>
                        setDeliveryChallans((prev) =>
                          prev.map((d, i) => (i === dcIdx ? { ...d, siteAddress: e.target.value } : d))
                        )
                      }
                      placeholder="Site location"
                      className="crm-control"
                    />
                  </div>
                  <div>
                    <label className="crm-label">Vehicle No. (Optional)</label>
                    <input
                      type="text"
                      value={dc.vehicleNumber}
                      onChange={(e) =>
                        setDeliveryChallans((prev) =>
                          prev.map((d, i) => (i === dcIdx ? { ...d, vehicleNumber: e.target.value } : d))
                        )
                      }
                      placeholder="MH-12-..."
                      className="crm-control font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">Materials Sent on This DC</span>
                    <button
                      type="button"
                      onClick={() => addDcItem(dcIdx)}
                      className="text-[11px] font-semibold text-slate-800 hover:underline cursor-pointer"
                    >
                      + Add Material Row
                    </button>
                  </div>
                  {dc.items.map((item, itemIdx) => (
                    <div key={itemIdx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-6">
                        <select
                          value={item.materialId}
                          onChange={(e) => updateDcItem(dcIdx, itemIdx, 'materialId', e.target.value)}
                          className="crm-control"
                        >
                          <option value="">-- Select Material --</option>
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} {m.size ? `(${m.size})` : ''} [{m.code}] (Yard: {m.ownedAvailable ?? 0})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          min="1"
                          placeholder="Qty"
                          value={item.quantity}
                          onChange={(e) => updateDcItem(dcIdx, itemIdx, 'quantity', e.target.value)}
                          className="crm-control font-mono"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          min="0"
                          placeholder="Rate/Mo"
                          value={item.monthlyRate}
                          onChange={(e) => updateDcItem(dcIdx, itemIdx, 'monthlyRate', e.target.value)}
                          className="crm-control font-mono"
                        />
                      </div>
                      <div className="col-span-1 text-right">
                        {dc.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeliveryChallans((prev) =>
                                prev.map((d, i) =>
                                  i === dcIdx
                                    ? { ...d, items: d.items.filter((_, j) => j !== itemIdx) }
                                    : d
                                )
                              )
                            }
                            className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Section 3: Historical Inward Challans (Optional) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-slate-800 flex items-center space-x-1.5">
                <ArrowDownLeft className="w-4 h-4 text-amber-600" />
                <span>3. Historical Inward Challans (Returned Stock - Optional)</span>
              </div>
              <button
                type="button"
                onClick={addInward}
                className="crm-btn-ghost text-xs inline-flex items-center space-x-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Inward Challan</span>
              </button>
            </div>

            {inwardChallans.map((ic, inIdx) => (
              <div key={inIdx} className="p-4 rounded-xl border border-amber-200 bg-amber-50/30 space-y-3">
                <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
                  <span className="font-bold text-slate-700">Inward Challan #{inIdx + 1}</span>
                  <button
                    type="button"
                    onClick={() => removeInward(inIdx)}
                    className="text-rose-600 hover:text-rose-700 text-[11px] inline-flex items-center space-x-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="crm-label">Inward Challan No. *</label>
                    <input
                      type="text"
                      value={ic.challanNumber}
                      onChange={(e) =>
                        setInwardChallans((prev) =>
                          prev.map((row, i) => (i === inIdx ? { ...row, challanNumber: e.target.value } : row))
                        )
                      }
                      placeholder="e.g. IN/101/2026-27"
                      className="crm-control bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="crm-label">Return Date *</label>
                    <input
                      type="date"
                      value={ic.returnDate}
                      onChange={(e) =>
                        setInwardChallans((prev) =>
                          prev.map((row, i) => (i === inIdx ? { ...row, returnDate: e.target.value } : row))
                        )
                      }
                      className="crm-control bg-white"
                    />
                  </div>
                  <div>
                    <label className="crm-label">Vehicle No. (Optional)</label>
                    <input
                      type="text"
                      value={ic.vehicleNumber}
                      onChange={(e) =>
                        setInwardChallans((prev) =>
                          prev.map((row, i) => (i === inIdx ? { ...row, vehicleNumber: e.target.value } : row))
                        )
                      }
                      placeholder="MH-12-..."
                      className="crm-control bg-white font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">Returned Materials</span>
                    <button
                      type="button"
                      onClick={() => addInwardItem(inIdx)}
                      className="text-[11px] font-semibold text-slate-800 hover:underline cursor-pointer"
                    >
                      + Add Material Row
                    </button>
                  </div>
                  {ic.items.map((item, itemIdx) => (
                    <div key={itemIdx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-8">
                        <select
                          value={item.materialId}
                          onChange={(e) => updateInwardItem(inIdx, itemIdx, 'materialId', e.target.value)}
                          className="crm-control bg-white"
                        >
                          <option value="">-- Select Material --</option>
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} {m.size ? `(${m.size})` : ''} [{m.code}]
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          min="1"
                          placeholder="Returned Qty"
                          value={item.quantity}
                          onChange={(e) => updateInwardItem(inIdx, itemIdx, 'quantity', e.target.value)}
                          className="crm-control bg-white font-mono"
                        />
                      </div>
                      <div className="col-span-1 text-right">
                        {ic.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setInwardChallans((prev) =>
                                prev.map((row, i) =>
                                  i === inIdx
                                    ? { ...row, items: row.items.filter((_, j) => j !== itemIdx) }
                                    : row
                                )
                              )
                            }
                            className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Section 4: Main Stock Sync Toggle */}
          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-start space-x-2.5">
            <input
              id="sync-main-stock"
              type="checkbox"
              checked={syncMainStock}
              onChange={(e) => setSyncMainStock(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <label htmlFor="sync-main-stock" className="text-xs text-slate-700 cursor-pointer">
              <strong className="text-slate-900 block">Sync with Main Yard Stock (Recommended)</strong>
              Automatically deduct net on-site quantity (Outward − Inward) from Yard Available Stock and add it to Rented Out On Site.
            </label>
          </div>

          {/* Submit Bar */}
          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={onClose} className="crm-btn-ghost text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="crm-btn-primary text-xs inline-flex items-center space-x-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{submitting ? 'Saving Historical Data...' : 'Save Company & Stock Data'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
