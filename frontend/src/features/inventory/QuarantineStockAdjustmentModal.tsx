import React, { useState } from 'react';
import {
  X,
  Wrench,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

interface QuarantineStockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: any; // Contains { id, name, code, size, damagedQty, underRepairQty }
  onSuccess: () => void;
}

export const QuarantineStockAdjustmentModal: React.FC<QuarantineStockAdjustmentModalProps> = ({
  isOpen,
  onClose,
  material,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [actionType, setActionType] = useState<'RESTORE_TO_AVAILABLE' | 'SCRAP_TOTAL_LOSS'>('SCRAP_TOTAL_LOSS');

  const damagedPool = material?.damagedQty || 0;
  const underRepairPool = material?.underRepairQty || 0;
  const missingPool = material?.missingQty || 0;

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

  const [quantity, setQuantity] = useState<string>(() => (maxAvailable > 0 ? String(maxAvailable) : '0'));
  const [remarks, setRemarks] = useState('Scrapped damaged material as total loss; unrepairable deformation.');
  const [submitting, setSubmitting] = useState(false);

  // Sync quantity and remarks when sourceType or actionType changes
  const handleSelectSourceType = (type: 'DAMAGED' | 'UNDER_REPAIR' | 'MISSING_LOSS') => {
    setSourceType(type);
    const pool = type === 'DAMAGED' ? damagedPool : type === 'UNDER_REPAIR' ? underRepairPool : missingPool;
    if (pool > 0) setQuantity(String(pool));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numQty = parseInt(quantity, 10);
    if (isNaN(numQty) || numQty <= 0) {
      toast.error('Please enter a valid quantity greater than 0');
      return;
    }
    if (maxAvailable > 0 && numQty > maxAvailable) {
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
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-white">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">
                Bent & Damaged Material Adjustment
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
          {/* Current Quarantine Metrics */}
          <div className="grid grid-cols-3 gap-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200/80 text-xs">
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                Bent / Damaged
              </span>
              <span className="text-base font-bold text-amber-800 font-mono">
                {damagedPool} <span className="text-[11px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                Under Repair
              </span>
              <span className="text-base font-bold text-slate-800 font-mono">
                {underRepairPool} <span className="text-[11px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                Missing / Loss
              </span>
              <span className="text-base font-bold text-rose-700 font-mono">
                {missingPool} <span className="text-[11px] font-normal text-slate-500">Nos</span>
              </span>
            </div>
          </div>

          {/* Action Mode Selection */}
          <div>
            <label className="crm-label font-medium text-slate-800 mb-1.5 block">
              Choose Resolution Action
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setActionType('RESTORE_TO_AVAILABLE');
                  setRemarks('Repaired / straightened bent scaffolding and added back to main stock.');
                }}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                  actionType === 'RESTORE_TO_AVAILABLE'
                    ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center space-x-1.5 text-emerald-800 font-semibold text-xs mb-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Fix & Restore to Stock</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Straighten bent pipe or replace bolt; returns items to Available inventory.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActionType('SCRAP_TOTAL_LOSS');
                  setRemarks('Scrapped damaged material as total loss; unrepairable deformation.');
                }}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                  actionType === 'SCRAP_TOTAL_LOSS'
                    ? 'border-rose-600 bg-rose-50/40 ring-1 ring-rose-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center space-x-1.5 text-rose-800 font-semibold text-xs mb-0.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Scrap / Total Loss</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Permanent loss or irrecoverable damage; deducts from damaged stock.
                </p>
              </button>
            </div>
          </div>

          {/* Quantity & Pool selection */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="crm-label font-medium text-slate-800">
                Quantity to {actionType === 'RESTORE_TO_AVAILABLE' ? 'Restore' : 'Scrap'}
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
                <option value="DAMAGED">Damaged / Bent Pool ({damagedPool} Nos)</option>
                <option value="UNDER_REPAIR">Under Repair Pool ({underRepairPool} Nos)</option>
                <option value="MISSING_LOSS">Missing / Total Loss Pool ({missingPool} Nos)</option>
              </select>
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="crm-label font-medium text-slate-800">Inspection & Repair Notes</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Straightened bend with hydraulic press, checked welding seam, sound."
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
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {actionType === 'RESTORE_TO_AVAILABLE' ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>
                {submitting
                  ? 'Saving...'
                  : actionType === 'RESTORE_TO_AVAILABLE'
                  ? 'Restore into Available Stock'
                  : 'Confirm Scrap Write-off'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
