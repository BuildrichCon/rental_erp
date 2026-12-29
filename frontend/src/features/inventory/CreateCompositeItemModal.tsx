import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { X, Plus, Trash2, Layers, Save } from 'lucide-react';

interface CreateCompositeItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingMaterial?: any | null;
}

interface ComponentRow {
  materialId: string;
  quantity: number;
}

const inputBase =
  'h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900/20 transition-colors';

export const CreateCompositeItemModal: React.FC<CreateCompositeItemModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  editingMaterial,
}) => {
  const { toast } = useToast();
  const [catalog, setCatalog] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState('Composite Set');
  const [size, setSize] = useState('');
  const [specification, setSpecification] = useState('');
  const [uom, setUom] = useState('Set');
  const [hsnCode, setHsnCode] = useState('995457');
  const [monthlyRate, setMonthlyRate] = useState('0');
  const [dailyRate, setDailyRate] = useState('0');
  const [replacementCost, setReplacementCost] = useState('0');
  const [components, setComponents] = useState<ComponentRow[]>([]);
  const [pickerMatId, setPickerMatId] = useState('');
  const [pickerQty, setPickerQty] = useState('1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingCatalog(true);
    apiRequest('/materials?limit=1000')
      .then((res) => {
        const singles = (res.materials || []).filter((m: any) => !m.isComposite);
        setCatalog(singles);
      })
      .catch(() => toast.error('Failed to load materials catalog'))
      .finally(() => setLoadingCatalog(false));

    if (editingMaterial) {
      setName(editingMaterial.name || '');
      setCode(editingMaterial.code || '');
      setCategory(editingMaterial.category || 'Composite Set');
      setSize(editingMaterial.size || '');
      setSpecification(editingMaterial.specification || '');
      setUom(editingMaterial.uom || 'Set');
      setHsnCode(editingMaterial.hsnCode || '995457');
      setMonthlyRate(String(Number(editingMaterial.defaultMonthlyRate || 0)));
      setDailyRate(String(Number(editingMaterial.defaultDailyRate || 0)));
      setReplacementCost(String(Number(editingMaterial.replacementCost || 0)));
      setComponents(
        (editingMaterial.components || []).map((c: any) => ({
          materialId: c.materialId,
          quantity: Number(c.quantity || 1),
        }))
      );
    } else {
      setName('');
      setCode('');
      setCategory('Composite Set');
      setSize('');
      setSpecification('');
      setUom('Set');
      setHsnCode('995457');
      setMonthlyRate('0');
      setDailyRate('0');
      setReplacementCost('0');
      setComponents([]);
    }
    setPickerMatId('');
    setPickerQty('1');
  }, [isOpen, editingMaterial]);

  const catalogMap = useMemo(() => {
    return new Map(catalog.map((m) => [m.id, m]));
  }, [catalog]);

  const totals = useMemo(() => {
    let sumMonthly = 0;
    let sumDaily = 0;
    let sumReplacement = 0;
    let buildable: number | null = null;

    for (const row of components) {
      const m = catalogMap.get(row.materialId);
      if (!m) continue;
      const qty = Math.max(1, Number(row.quantity || 1));
      sumMonthly += qty * Number(m.defaultMonthlyRate || 0);
      sumDaily += qty * Number(m.defaultDailyRate || 0);
      sumReplacement += qty * Number(m.replacementCost || 0);
      const canBuild = Math.floor(Number(m.ownedAvailable || 0) / qty);
      buildable = buildable === null ? canBuild : Math.min(buildable, canBuild);
    }

    return {
      sumMonthly: Math.round(sumMonthly * 100) / 100,
      sumDaily: Math.round(sumDaily * 100) / 100,
      sumReplacement: Math.round(sumReplacement * 100) / 100,
      buildable: buildable ?? 0,
    };
  }, [components, catalogMap]);

  if (!isOpen) return null;

  const handleAddComponent = () => {
    if (!pickerMatId) {
      toast.warning('Select a material to add');
      return;
    }
    const qty = Math.max(1, parseInt(pickerQty, 10) || 1);
    setComponents((prev) => {
      const existing = prev.find((r) => r.materialId === pickerMatId);
      if (existing) {
        return prev.map((r) =>
          r.materialId === pickerMatId ? { ...r, quantity: r.quantity + qty } : r
        );
      }
      return [...prev, { materialId: pickerMatId, quantity: qty }];
    });
    setPickerMatId('');
    setPickerQty('1');
  };

  const applySuggestedPrices = () => {
    setMonthlyRate(String(totals.sumMonthly));
    setDailyRate(String(totals.sumDaily));
    setReplacementCost(String(totals.sumReplacement));
    toast.success('Component sum applied to pricing');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Enter a composite item name');
      return;
    }
    if (components.length === 0) {
      toast.error('Add at least one component item');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        category: category.trim() || 'Composite Set',
        size: size.trim() || null,
        specification: specification.trim() || null,
        uom: uom.trim() || 'Set',
        hsnCode: hsnCode.trim() || '995457',
        defaultMonthlyRate: Math.max(0, Number(monthlyRate) || 0),
        defaultDailyRate: Math.max(0, Number(dailyRate) || 0),
        replacementCost: Math.max(0, Number(replacementCost) || 0),
        components: components.map((c) => ({
          materialId: c.materialId,
          quantity: Math.max(1, Number(c.quantity) || 1),
        })),
      };

      const res = editingMaterial
        ? await apiRequest(`/materials/${editingMaterial.id}/composite`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest('/materials/composite', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      toast.success(res.message || 'Composite item saved');
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save composite item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {editingMaterial ? `Edit composite item · ${editingMaterial.code}` : 'Create composite item'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bundle multiple yard materials into one reusable set with custom pricing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            {/* Item Details */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Composite item name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="H-Frame Complete Set (2m × 1m)"
                  className={inputBase}
                  required
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Item code <span className="text-slate-400 font-normal">(auto if blank)</span>
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="CMP-001"
                  className={`${inputBase} font-mono uppercase`}
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Unit (UOM)</label>
                <input
                  type="text"
                  value={uom}
                  onChange={(e) => setUom(e.target.value)}
                  placeholder="Set"
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">HSN / SAC</label>
                <input
                  type="text"
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  className={`${inputBase} font-mono tabular-nums`}
                />
              </div>
            </div>

            {/* Components */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Included component items <span className="text-rose-600">*</span>
                </span>
                {components.length > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    Buildable: {totals.buildable} {uom || 'Set'}
                  </span>
                )}
              </div>

              {/* Fixed grid so select never collapses and qty never stretches */}
              <div className="grid grid-cols-[1fr_84px_auto] gap-2 items-center">
                <select
                  value={pickerMatId}
                  onChange={(e) => setPickerMatId(e.target.value)}
                  disabled={loadingCatalog}
                  className={`${inputBase} min-w-0 pr-8`}
                >
                  <option value="">
                    {loadingCatalog ? 'Loading materials...' : 'Select material item to include'}
                  </option>
                  {catalog.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name} {m.size ? `(${m.size})` : ''} · Avail {m.ownedAvailable} · ₹{Number(m.defaultMonthlyRate).toFixed(2)}/mo
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  min={1}
                  value={pickerQty}
                  onChange={(e) => setPickerQty(e.target.value)}
                  aria-label="Quantity per set"
                  placeholder="Qty"
                  className={`${inputBase} text-center font-mono tabular-nums px-2`}
                />

                <button
                  type="button"
                  onClick={handleAddComponent}
                  className="h-9 px-3.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add item</span>
                </button>
              </div>

              {components.length > 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Component material</th>
                        <th className="py-2 px-2 text-center w-24">Qty / {uom || 'Set'}</th>
                        <th className="py-2 px-2 text-right w-20">Available</th>
                        <th className="py-2 px-2 text-right w-24">Monthly sum</th>
                        <th className="py-2 px-2 text-right w-24">Replace sum</th>
                        <th className="py-2 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {components.map((row, idx) => {
                        const m = catalogMap.get(row.materialId);
                        const moRate = Number(m?.defaultMonthlyRate || 0);
                        const repCost = Number(m?.replacementCost || 0);
                        return (
                          <tr key={row.materialId} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-900">{m?.name || 'Material'}</div>
                              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                {m?.code}
                                {m?.size ? ` · ${m.size}` : ''} · ₹{moRate.toFixed(2)}/mo
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <input
                                type="number"
                                min={1}
                                value={row.quantity}
                                onChange={(e) => {
                                  const nextQty = Math.max(1, parseInt(e.target.value, 10) || 1);
                                  setComponents((prev) =>
                                    prev.map((r, j) => (j === idx ? { ...r, quantity: nextQty } : r))
                                  );
                                }}
                                className="h-8 w-16 rounded-md border border-slate-300 px-2 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                              {m?.ownedAvailable ?? 0}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900">
                              ₹{(row.quantity * moRate).toFixed(2)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                              ₹{(row.quantity * repCost).toFixed(2)}
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setComponents((prev) => prev.filter((_, j) => j !== idx))
                                }
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                title="Remove component"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white py-5 text-center text-xs text-slate-400">
                  No components added yet. Select a material above to start building this set.
                </div>
              )}
            </div>

            {/* Pricing */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">Set pricing</div>
                  <div className="text-[11px] text-slate-500">
                    Use the summed component rate or enter a custom bundle price
                  </div>
                </div>
                <button
                  type="button"
                  disabled={components.length === 0}
                  onClick={applySuggestedPrices}
                  className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium font-mono tabular-nums transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Use sum · ₹{totals.sumMonthly.toFixed(2)}/mo
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Monthly rental rate (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={monthlyRate}
                    onChange={(e) => setMonthlyRate(e.target.value)}
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                    Sum: ₹{totals.sumMonthly.toFixed(2)}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Daily rental rate (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={dailyRate}
                    onChange={(e) => setDailyRate(e.target.value)}
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                    Sum: ₹{totals.sumDaily.toFixed(2)}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Replacement cost (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={replacementCost}
                    onChange={(e) => setReplacementCost(e.target.value)}
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                    Sum: ₹{totals.sumReplacement.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Size / label <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="2.0m × 1.0m complete"
                  className={inputBase}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Specification <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={specification}
                  onChange={(e) => setSpecification(e.target.value)}
                  placeholder="Standard tower kit"
                  className={inputBase}
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || components.length === 0}
              className="h-9 px-4 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : editingMaterial ? 'Update composite item' : 'Create composite item'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
