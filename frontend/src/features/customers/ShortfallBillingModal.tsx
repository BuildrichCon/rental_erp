import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { X, FileText, CheckCircle2, AlertTriangle, Save } from 'lucide-react';

interface ShortfallItemInput {
  materialId: string;
  materialName: string;
  uom: string;
  quantity: number;
  rate: number;
  rentalPeriodNotes?: string;
}

interface ShortfallBillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  customerId: string;
  deal: any;
  balanceItems: ShortfallItemInput[];
  existingProforma?: any | null;
}

export const ShortfallBillingModal: React.FC<ShortfallBillingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  customerId,
  deal,
  balanceItems,
  existingProforma,
}) => {
  const { toast } = useToast();
  const [items, setItems] = useState<ShortfallItemInput[]>([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [settleDeal, setSettleDeal] = useState(true);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const hydrateFromProforma = (inv: any) => {
      setItems(
        (inv.items || []).map((li: any) => ({
          materialId: li.materialId,
          materialName: li.description || 'Material',
          uom: li.uom || 'Nos',
          quantity: Number(li.quantity || 0),
          rate: Number(li.rate || 0),
          rentalPeriodNotes: li.rentalPeriodNotes || '',
        }))
      );
      setDiscountAmount(Number(inv.discountAmount || 0));
      const m = /Client Discussion Notes:\s*(.*)$/i.exec(inv.customerNotes || '');
      setNotes(m ? m[1].trim() : '');
    };

    if (existingProforma) {
      if (existingProforma.items && existingProforma.items.length > 0) {
        hydrateFromProforma(existingProforma);
      } else {
        hydrateFromProforma(existingProforma);
        apiRequest(`/invoices/${existingProforma.id}`)
          .then((res) => {
            if (res.invoice) hydrateFromProforma(res.invoice);
          })
          .catch(() => {
            // Fallback to balanceItems if invoice details could not be loaded
            if (balanceItems.length > 0) setItems(balanceItems.map((i) => ({ ...i })));
          });
      }
    } else {
      setItems(balanceItems.map((i) => ({ ...i })));
      setDiscountAmount(0);
      setNotes('');
    }
    setSettleDeal(true);
  }, [isOpen, existingProforma, balanceItems]);

  if (!isOpen) return null;

  const subtotal = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.rate || 0), 0);
  const taxable = Math.max(0, subtotal - Number(discountAmount || 0));
  const estGst = Math.round(taxable * 0.18 * 100) / 100;
  const estTotal = Math.round(taxable + estGst);

  const handleSaveProforma = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((it) => it.quantity > 0);
    if (validItems.length === 0) {
      toast.warning('Enter at least one balance item with quantity > 0.');
      return;
    }
    if (validItems.some((it) => isNaN(Number(it.rate)) || Number(it.rate) < 0)) {
      toast.warning('Replacement rate cannot be negative.');
      return;
    }
    if (Number(discountAmount) < 0 || Number(discountAmount) > subtotal) {
      toast.warning('Discount must be between ₹0 and the shortfall subtotal.');
      return;
    }

    setSaving(true);
    try {
      if (existingProforma) {
        const res = await apiRequest(`/billing/shortfall-proforma/${existingProforma.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            items: validItems.map((it) => ({
              materialId: it.materialId,
              quantity: Number(it.quantity),
              rate: Number(it.rate),
              description: it.materialName,
              uom: it.uom,
              rentalPeriodNotes: it.rentalPeriodNotes,
            })),
            discountAmount: Number(discountAmount) || 0,
            notes,
          }),
        });
        toast.success(res.message || 'Proforma Shortfall Invoice updated!');
      } else {
        const res = await apiRequest('/billing/shortfall-proforma', {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            dealId: deal.id,
            items: validItems.map((it) => ({
              materialId: it.materialId,
              quantity: Number(it.quantity),
              rate: Number(it.rate),
              description: it.materialName,
              uom: it.uom,
              rentalPeriodNotes: it.rentalPeriodNotes,
            })),
            discountAmount: Number(discountAmount) || 0,
            notes,
          }),
        });
        toast.success(res.message || 'Proforma Shortfall Invoice created for client discussion!');
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save Proforma Invoice');
    } finally {
      setSaving(false);
    }
  };

  const handleBillDirectly = async () => {
    const validItems = items.filter((it) => it.quantity > 0);
    if (validItems.length === 0) {
      toast.warning('Enter at least one shortfall item with quantity > 0.');
      return;
    }
    if (validItems.some((it) => isNaN(Number(it.rate)) || Number(it.rate) < 0)) {
      toast.warning('Replacement rate cannot be negative.');
      return;
    }
    if (Number(discountAmount) < 0 || Number(discountAmount) > subtotal) {
      toast.warning('Discount must be between ₹0 and the shortfall subtotal.');
      return;
    }

    setFinalizing(true);
    try {
      let proformaId = existingProforma?.id;
      const bodyPayload = {
        customerId,
        dealId: deal.id,
        items: validItems.map((it) => ({
          materialId: it.materialId,
          quantity: Number(it.quantity),
          rate: Number(it.rate),
          description: it.materialName,
          uom: it.uom,
          rentalPeriodNotes: it.rentalPeriodNotes,
        })),
        discountAmount: Number(discountAmount) || 0,
        notes,
      };

      if (proformaId) {
        await apiRequest(`/billing/shortfall-proforma/${proformaId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            items: bodyPayload.items,
            discountAmount: bodyPayload.discountAmount,
            notes: bodyPayload.notes,
          }),
        });
      } else {
        const createRes = await apiRequest('/billing/shortfall-proforma', {
          method: 'POST',
          body: JSON.stringify(bodyPayload),
        });
        proformaId = createRes?.proforma?.id || createRes?.invoice?.id;
      }

      if (!proformaId) {
        throw new Error('Could not determine proforma ID to finalize.');
      }

      const finRes = await apiRequest(`/billing/shortfall-proforma/${proformaId}/finalize`, {
        method: 'POST',
        body: JSON.stringify({ settleDeal }),
      });

      toast.success(finRes.message || 'Final Shortfall Tax Invoice issued!');
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate final shortfall bill');
    } finally {
      setFinalizing(false);
    }
  };

  const handleFinalize = async () => {
    if (!existingProforma) {
      await handleBillDirectly();
      return;
    }
    await handleBillDirectly();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[60] flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">
                {existingProforma
                  ? `Edit Proforma Shortfall Bill: ${existingProforma.invoiceNumber}`
                  : `Generate Proforma Shortfall Bill — ${deal?.dealNumber || ''}`}
              </h3>
              <p className="text-xs text-slate-500">
                Step 1: Share Proforma with client &bull; Step 2: Adjust rates/qty after discussion &bull; Step 3: Issue Final Invoice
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

        <form onSubmit={handleSaveProforma} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              This creates a <strong>DRAFT Proforma Invoice</strong> for balance/shortfall stock so you can discuss with the client before issuing the final GST Tax Invoice.
            </span>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-2.5 px-3">Balance Material</th>
                  <th className="p-2.5 w-24 text-center">Balance Qty</th>
                  <th className="p-2.5 w-28 text-right">Rate / Unit (₹)</th>
                  <th className="p-2.5 w-28 text-right px-3">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={it.materialId}>
                    <td className="p-2.5 px-3">
                      <div className="font-medium text-slate-900">{it.materialName}</div>
                      {it.rentalPeriodNotes && (
                        <div className="text-[10px] text-slate-500 mt-0.5">{it.rentalPeriodNotes}</div>
                      )}
                    </td>
                    <td className="p-2.5 text-center">
                      <input
                        type="number"
                        min={0}
                        value={it.quantity}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx] = { ...next[idx], quantity: Math.max(0, Number(e.target.value)) };
                          setItems(next);
                        }}
                        className="w-20 px-2 py-1 border border-slate-300 rounded font-mono text-center text-slate-900"
                      />
                    </td>
                    <td className="p-2.5 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={it.rate}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx] = { ...next[idx], rate: Math.max(0, Number(e.target.value)) };
                          setItems(next);
                        }}
                        className="w-24 px-2 py-1 border border-slate-300 rounded font-mono text-right text-slate-900"
                      />
                    </td>
                    <td className="p-2.5 text-right px-3 font-mono font-semibold text-slate-900">
                      ₹{(Number(it.quantity || 0) * Number(it.rate || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Client Discussion Notes (Optional)
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Agreed shortfall settlement details after discussion with client..."
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
              />
            </div>

            <div className="bg-slate-50 rounded-lg border border-slate-200 p-3 space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Shortfall Subtotal</span>
                <span className="font-mono">₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center text-slate-600">
                <span>Agreed Discount (₹)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                  className="w-24 px-2 py-0.5 border border-slate-300 rounded bg-white font-mono text-right text-slate-900"
                />
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Est. GST (18%)</span>
                <span className="font-mono">₹{estGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-200 text-sm">
                <span>Est. Total</span>
                <span className="font-mono">₹{estTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <label className="flex items-center space-x-2 p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 cursor-pointer">
            <input
              type="checkbox"
              checked={settleDeal}
              onChange={(e) => setSettleDeal(e.target.checked)}
              className="rounded border-emerald-400"
            />
            <span className="text-[11px] font-medium">
              Mark Deal <strong>{deal?.dealNumber}</strong> as <strong>SETTLED (Full &amp; Final)</strong> when issuing Final Tax Invoice
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Cancel
            </button>
            <div className="flex items-center space-x-2">
              <button
                type="submit"
                disabled={saving || finalizing}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : existingProforma ? 'Save Proforma Changes' : 'Generate Proforma Invoice'}</span>
              </button>
              <button
                type="button"
                disabled={saving || finalizing}
                onClick={handleFinalize}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {finalizing
                    ? 'Billing...'
                    : existingProforma
                    ? 'Convert to Final Tax Invoice'
                    : 'Generate Final Shortfall Bill'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
