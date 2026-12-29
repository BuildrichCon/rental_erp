import React, { useState } from 'react';
import {
  X,
  Wrench,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Hammer,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

interface QuarantineStockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: any; // { id, name, code, size, availableQty, damagedQty, underRepairQty, missingQty, sources }
  onSuccess: () => void;
}

export const QuarantineStockAdjustmentModal: React.FC<QuarantineStockAdjustmentModalProps> = ({
  isOpen,
  onClose,
  material,
  onSuccess,
}) => {
  const { toast } = useToast();

  const availablePool = material?.availableQty || 0;
  const damagedPool = material?.damagedQty || 0;
  const underRepairPool = material?.underRepairQty || 0;
  const missingPool = material?.missingQty || 0;
  const sources: any[] = Array.isArray(material?.sources) ? material.sources : [];

  // Default to the safe restoration action instead of destructive scrap
  const [actionType, setActionType] = useState<'RESTORE_TO_AVAILABLE' | 'MOVE_TO_REPAIR' | 'SCRAP_TOTAL_LOSS'>(
    'RESTORE_TO_AVAILABLE'
  );

  // Auto-select pool that actually has items
  const [sourceType, setSourceType] = useState<'DAMAGED' | 'UNDER_REPAIR' | 'MISSING_LOSS'>(() => {
    if (damagedPool > 0) return 'DAMAGED';
    if (underRepairPool > 0) return 'UNDER_REPAIR';
    if (missingPool > 0) return 'MISSING_LOSS';
    return 'DAMAGED';
  });

  const maxAvailable =
    sourceType === 'DAMAGED'
      ? damagedPool
      : sourceType === 'UNDER_REPAIR'
      ? underRepairPool
      : missingPool;

  const getDefaultRemarks = (
    action: 'RESTORE_TO_AVAILABLE' | 'MOVE_TO_REPAIR' | 'SCRAP_TOTAL_LOSS',
    source: 'DAMAGED' | 'UNDER_REPAIR' | 'MISSING_LOSS'
  ) => {
    if (action === 'MOVE_TO_REPAIR') {
      return 'Sent bent/damaged scaffolding to workshop for straightening / repair.';
    }
    if (action === 'RESTORE_TO_AVAILABLE') {
      return source === 'MISSING_LOSS'
        ? 'Missing balance stock recovered / returned by client and restored to Available yard stock.'
        : 'Repaired / straightened bent scaffolding and restored to Available yard stock.';
    }
    return source === 'MISSING_LOSS'
      ? 'Confirmed permanent balance / missing loss write-off.'
      : 'Scrapped damaged material as total loss; unrepairable deformation.';
  };

  const [quantity, setQuantity] = useState<string>(() => (maxAvailable > 0 ? String(maxAvailable) : '0'));
  const [remarks, setRemarks] = useState<string>(() => getDefaultRemarks('RESTORE_TO_AVAILABLE', sourceType));
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !material) return null;

  const handleSelectAction = (nextAction: 'RESTORE_TO_AVAILABLE' | 'MOVE_TO_REPAIR' | 'SCRAP_TOTAL_LOSS') => {
    setActionType(nextAction);
    const nextSource = nextAction === 'MOVE_TO_REPAIR' ? 'DAMAGED' : sourceType;
    if (nextAction === 'MOVE_TO_REPAIR' && sourceType !== 'DAMAGED') {
      setSourceType('DAMAGED');
      setQuantity(damagedPool > 0 ? String(damagedPool) : '0');
    }
    setRemarks(getDefaultRemarks(nextAction, nextSource));
  };

  const handleSelectSourceType = (type: 'DAMAGED' | 'UNDER_REPAIR' | 'MISSING_LOSS') => {
    setSourceType(type);
    const pool = type === 'DAMAGED' ? damagedPool : type === 'UNDER_REPAIR' ? underRepairPool : missingPool;
    setQuantity(pool > 0 ? String(pool) : '0');
    if (actionType === 'MOVE_TO_REPAIR' && type !== 'DAMAGED') {
      setActionType('RESTORE_TO_AVAILABLE');
      setRemarks(getDefaultRemarks('RESTORE_TO_AVAILABLE', type));
    } else {
      setRemarks(getDefaultRemarks(actionType, type));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numQty = parseInt(quantity, 10);
    if (isNaN(numQty) || numQty <= 0) {
      toast.error('Please enter a valid quantity greater than 0');
      return;
    }
    if (numQty > maxAvailable) {
      toast.error(`Quantity cannot exceed available pool (${maxAvailable} Nos)`);
      return;
    }
    if (!remarks.trim()) {
      toast.error('Please enter remarks for this inventory adjustment');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/inventory/quarantine-action', {
        method: 'POST',
        body: JSON.stringify({
          materialId: material.id || material.materialId,
          actionType,
          sourceType,
          quantity: numQty,
          remarks: remarks.trim(),
        }),
      });

      toast.success(res.message || 'Inventory adjustment recorded successfully');
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to process inventory adjustment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-xl max-w-xl w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-4">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-white">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">
                Centralized Balance Stock Adjustment
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {material.code} &bull; {material.name} {material.size ? `(${material.size})` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Current Stock Metrics */}
          <div className="grid grid-cols-4 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200/80 text-xs">
            <div>
              <span className="text-[10px] uppercase font-semibold text-emerald-700 block">
                Available
              </span>
              <span className="text-base font-bold text-emerald-800 font-mono">
                {availablePool} <span className="text-[10px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                Bent / Damaged
              </span>
              <span className="text-base font-bold text-amber-800 font-mono">
                {damagedPool} <span className="text-[10px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                Under Repair
              </span>
              <span className="text-base font-bold text-blue-700 font-mono">
                {underRepairPool} <span className="text-[10px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                Missing / Balance
              </span>
              <span className="text-base font-bold text-rose-700 font-mono">
                {missingPool} <span className="text-[10px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
          </div>

          {/* Linked Client / Deal / DC / Inward Sources */}
          {sources.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-[11px]">
              <div className="font-semibold text-slate-700 mb-1.5">Linked Client / Inward Sources</div>
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {sources.map((src, i) => (
                  <div
                    key={`${src.inwardChallanId}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white px-2 py-1 rounded border border-slate-200/80"
                  >
                    <div className="text-slate-700">
                      <span className="font-semibold text-slate-900">{src.customerName}</span>
                      <span className="text-slate-400"> &bull; </span>
                      <span className="font-mono">{src.dealNumber}</span>
                      <span className="text-slate-400"> &bull; </span>
                      <span className="font-mono text-slate-600">{src.inwardChallanNumber}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      {src.damagedQty > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          {src.damagedQty} Dmg
                        </span>
                      )}
                      {src.missingQty > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                          {src.missingQty} Bal
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Mode Selection */}
          <div>
            <label className="crm-label font-medium text-slate-800 mb-1.5 block">
              Choose Resolution Action
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSelectAction('RESTORE_TO_AVAILABLE')}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  actionType === 'RESTORE_TO_AVAILABLE'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center space-x-1 text-emerald-800 font-semibold text-[11px] mb-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Restore to Stock</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  {sourceType === 'MISSING_LOSS'
                    ? 'Client returned / found missing stock; add back to Available.'
                    : 'Repaired / straightened; return to Available stock.'}
                </p>
              </button>

              <button
                type="button"
                disabled={damagedPool === 0}
                onClick={() => handleSelectAction('MOVE_TO_REPAIR')}
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  damagedPool === 0 ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  actionType === 'MOVE_TO_REPAIR'
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center space-x-1 text-blue-800 font-semibold text-[11px] mb-0.5">
                  <Hammer className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Move to Repair</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Move bent items into Under Repair pool while servicing.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectAction('SCRAP_TOTAL_LOSS')}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  actionType === 'SCRAP_TOTAL_LOSS'
                    ? 'border-rose-600 bg-rose-50/50 ring-1 ring-rose-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center space-x-1 text-rose-800 font-semibold text-[11px] mb-0.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Scrap / Write-off</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Permanent loss or unrepairable damage; deduct from pool.
                </p>
              </button>
            </div>
          </div>

          {/* Quantity & Pool selection */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="crm-label font-medium text-slate-800">
                Quantity to{' '}
                {actionType === 'RESTORE_TO_AVAILABLE'
                  ? 'Restore'
                  : actionType === 'MOVE_TO_REPAIR'
                  ? 'Move to Repair'
                  : 'Write-off'}
              </label>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={quantity}
                  placeholder="Enter qty"
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '');
                    setQuantity(val);
                  }}
                  className="crm-control font-mono font-bold text-slate-900 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setQuantity(String(maxAvailable))}
                  disabled={maxAvailable === 0}
                  className="px-2.5 py-2 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Max ({maxAvailable})
                </button>
              </div>
            </div>

            <div>
              <label className="crm-label font-medium text-slate-800">Deduct From Pool</label>
              <select
                value={sourceType}
                onChange={(e) => handleSelectSourceType(e.target.value as any)}
                className="crm-control bg-white font-medium"
              >
                <option value="DAMAGED">Bent / Damaged Pool ({damagedPool} Nos)</option>
                <option value="UNDER_REPAIR">Under Repair Pool ({underRepairPool} Nos)</option>
                <option value="MISSING_LOSS">Missing / Balance Pool ({missingPool} Nos)</option>
              </select>
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="crm-label font-medium text-slate-800">Inspection &amp; Adjustment Notes</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Reason for restoring, repairing, or writing off this stock..."
              className="crm-control bg-white text-xs"
              required
            />
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || maxAvailable === 0}
              className={`px-4 py-1.5 text-xs font-medium rounded-md text-white transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 ${
                actionType === 'RESTORE_TO_AVAILABLE'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : actionType === 'MOVE_TO_REPAIR'
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {actionType === 'RESTORE_TO_AVAILABLE' ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : actionType === 'MOVE_TO_REPAIR' ? (
                <Hammer className="w-3.5 h-3.5" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>
                {submitting
                  ? 'Saving...'
                  : actionType === 'RESTORE_TO_AVAILABLE'
                  ? 'Restore into Available Stock'
                  : actionType === 'MOVE_TO_REPAIR'
                  ? 'Move to Under Repair'
                  : 'Confirm Scrap Write-off'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
