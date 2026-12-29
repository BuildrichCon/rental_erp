import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  isValidMobile,
  MOBILE_ERROR_MESSAGE,
  isValidVehicleNo,
  VEHICLE_ERROR_MESSAGE,
  sanitizeMobileInput,
} from '../../lib/validators';
import { X, Edit2, AlertCircle } from 'lucide-react';

interface EditDeliveryChallanModalProps {
  isOpen: boolean;
  challan: any | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const EditDeliveryChallanModal: React.FC<EditDeliveryChallanModalProps> = ({
  isOpen,
  challan,
  onClose,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<{
    challanNumber: string;
    challanDate: string;
    poNumber: string;
    poDate: string;
    vehicleNumber: string;
    driverName: string;
    driverPhone: string;
    transporter: string;
    siteAddress: string;
    notes: string;
    items: Array<{ id: string; materialId: string; name: string; quantity: number; remarks: string }>;
  }>({
    challanNumber: '',
    challanDate: '',
    poNumber: '',
    poDate: '',
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    transporter: '',
    siteAddress: '',
    notes: '',
    items: [],
  });

  useEffect(() => {
    if (!isOpen || !challan) return;

    const hydrate = (dc: any) => {
      setForm({
        challanNumber: dc.challanNumber || '',
        challanDate: dc.challanDate ? new Date(dc.challanDate).toISOString().split('T')[0] : '',
        poNumber: dc.poNumber || dc.deal?.poNumber || '',
        poDate:
          dc.poDate || dc.deal?.poDate
            ? new Date(dc.poDate || dc.deal?.poDate).toISOString().split('T')[0]
            : '',
        vehicleNumber: dc.vehicleNumber || '',
        driverName: dc.driverName || '',
        driverPhone: dc.driverPhone || '',
        transporter: dc.transporter || '',
        siteAddress: dc.siteAddress || dc.deal?.siteAddress || '',
        notes: dc.notes || '',
        items: (dc.items || []).map((it: any) => ({
          id: it.id,
          materialId: it.materialId,
          name: it.material?.name || it.materialName || 'Material',
          quantity: Number(it.quantity ?? 0),
          remarks: it.remarks || '',
        })),
      });
    };

    hydrate(challan);

    // Fetch full DC details if items/material names weren't populated in summary row
    if (!challan.items || challan.items.length === 0 || !challan.items[0]?.material?.name) {
      setLoadingDetail(true);
      apiRequest(`/delivery-challans/${challan.id}`)
        .then((res) => {
          if (res.challan) hydrate(res.challan);
        })
        .catch(() => {})
        .finally(() => setLoadingDetail(false));
    }
  }, [isOpen, challan]);

  if (!isOpen || !challan) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.challanNumber.trim()) errs.challanNumber = 'DC Number cannot be empty.';
    if (!form.siteAddress.trim()) errs.siteAddress = 'Site / Delivery Address cannot be empty.';
    if (form.driverPhone.trim() && !isValidMobile(form.driverPhone)) {
      errs.driverPhone = MOBILE_ERROR_MESSAGE;
    }
    if (form.vehicleNumber.trim() && form.vehicleNumber.trim().toUpperCase() !== 'LEGACY' && !isValidVehicleNo(form.vehicleNumber)) {
      errs.vehicleNumber = VEHICLE_ERROR_MESSAGE;
    }
    for (const it of form.items) {
      if (!it.quantity || Number(it.quantity) <= 0) {
        errs.items = `Quantity for "${it.name}" must be at least 1.`;
        break;
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.warning(Object.values(errs)[0]);
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest(`/delivery-challans/${challan.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          challanNumber: form.challanNumber.trim(),
          challanDate: form.challanDate || undefined,
          poNumber: form.poNumber.trim() || null,
          poDate: form.poDate || null,
          vehicleNumber: form.vehicleNumber.trim(),
          driverName: form.driverName.trim(),
          driverPhone: form.driverPhone.trim(),
          transporter: form.transporter.trim(),
          siteAddress: form.siteAddress.trim(),
          notes: form.notes.trim() || null,
          items: form.items.map((it) => ({
            id: it.id,
            materialId: it.materialId,
            quantity: Number(it.quantity) || 0,
            remarks: it.remarks,
          })),
        }),
      });
      const synced = res.synced;
      const syncMsg =
        synced && (synced.dealUpdated || synced.invoicesUpdated > 0)
          ? ` (Synced: Deal${synced.invoicesUpdated > 0 ? ` + ${synced.invoicesUpdated} invoice${synced.invoicesUpdated > 1 ? 's' : ''}` : ''})`
          : '';
      toast.success(`Delivery Challan ${form.challanNumber.trim()} updated${syncMsg}!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update Delivery Challan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[60] flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 flex items-center justify-center">
              <Edit2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">
                Edit Delivery Challan: {challan.challanNumber}
              </h3>
              <p className="text-xs text-slate-500">
                Updates automatically sync to the linked Deal, Yard Stock, and Invoices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Changing DC number, site address, PO details, or item quantities will automatically update the linked
              <strong> Rental Deal</strong>, <strong>Yard Stock Balance</strong>, and all linked <strong>Invoices</strong>.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">DC Number *</label>
              <input
                type="text"
                required
                value={form.challanNumber}
                onChange={(e) => setForm({ ...form, challanNumber: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">DC Date *</label>
              <input
                type="date"
                required
                value={form.challanDate}
                onChange={(e) => setForm({ ...form, challanDate: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Buyer&apos;s Order / PO No.</label>
              <input
                type="text"
                value={form.poNumber}
                onChange={(e) => setForm({ ...form, poNumber: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">PO Date</label>
              <input
                type="date"
                value={form.poDate}
                onChange={(e) => setForm({ ...form, poDate: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Vehicle No.</label>
              <input
                type="text"
                value={form.vehicleNumber}
                onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Driver Name</label>
              <input
                type="text"
                value={form.driverName}
                onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Driver Phone</label>
              <input
                type="tel"
                inputMode="numeric"
                value={form.driverPhone}
                onChange={(e) => {
                  const digits = sanitizeMobileInput(e.target.value);
                  setForm({ ...form, driverPhone: digits });
                  if (errors.driverPhone) setErrors((prev) => ({ ...prev, driverPhone: '' }));
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted) {
                    e.preventDefault();
                    setForm({ ...form, driverPhone: sanitizeMobileInput(pasted) });
                    if (errors.driverPhone) setErrors((prev) => ({ ...prev, driverPhone: '' }));
                  }
                }}
                placeholder="10-digit mobile"
                className={`w-full px-2.5 py-1.5 border rounded-md text-slate-900 font-mono ${
                  errors.driverPhone ? 'border-rose-500' : 'border-slate-300'
                }`}
              />
              {errors.driverPhone && <p className="text-[10px] text-rose-600 mt-0.5">{errors.driverPhone}</p>}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Transporter</label>
              <input
                type="text"
                value={form.transporter}
                onChange={(e) => setForm({ ...form, transporter: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Site / Delivery Address *</label>
              <input
                type="text"
                required
                value={form.siteAddress}
                onChange={(e) => setForm({ ...form, siteAddress: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Terms / Dispatch Notes</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-semibold text-slate-700 text-[11px]">
              Dispatched Materials &amp; Quantities {loadingDetail ? '(Loading...)' : ''}
            </div>
            <table className="w-full text-left">
              <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-2 px-3">Material</th>
                  <th className="p-2 w-28">Quantity</th>
                  <th className="p-2 px-3">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {form.items.map((it, idx) => (
                  <tr key={it.id || idx}>
                    <td className="p-2 px-3 font-medium text-slate-800">{it.name}</td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        required
                        value={it.quantity}
                        onChange={(e) => {
                          const next = [...form.items];
                          next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                          setForm({ ...form, items: next });
                        }}
                        className="w-24 px-2 py-1 border border-slate-300 rounded font-mono font-semibold text-slate-900"
                      />
                    </td>
                    <td className="p-2 px-3">
                      <input
                        type="text"
                        value={it.remarks}
                        onChange={(e) => {
                          const next = [...form.items];
                          next[idx] = { ...next[idx], remarks: e.target.value };
                          setForm({ ...form, items: next });
                        }}
                        placeholder="Optional remark"
                        className="w-full px-2 py-1 border border-slate-300 rounded text-slate-800"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving & Syncing...' : 'Save & Sync Everywhere'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
