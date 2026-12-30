import React, { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { apiRequest } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Download, FileSpreadsheet, Loader2, X, Calendar } from 'lucide-react';

export type ExportDataset =
  | 'leads'
  | 'deals'
  | 'monthly-revenue'
  | 'ca-ledger'
  | 'inventory'
  | 'suppliers'
  | 'delivery-challans'
  | 'inward-challans'
  | 'shortfall'
  | 'invoices'
  | 'payments'
  | 'customer-account';

interface ExportDataButtonProps {
  dataset: ExportDataset;
  label?: string;
  customerId?: string;
  hideDateFilter?: boolean;
  className?: string;
}

function toYmd(d: Date): string {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const ExportDataButton: React.FC<ExportDataButtonProps> = ({
  dataset,
  label = 'Export',
  customerId,
  hideDateFilter = false,
  className = '',
}) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loadingFmt, setLoadingFmt] = useState<'xlsx' | 'csv' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const applyPreset = (preset: 'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'FY') => {
    const now = new Date();
    if (preset === 'ALL') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'THIS_MONTH') {
      setFromDate(toYmd(new Date(now.getFullYear(), now.getMonth(), 1)));
      setToDate(toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    } else if (preset === 'LAST_MONTH') {
      setFromDate(toYmd(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
      setToDate(toYmd(new Date(now.getFullYear(), now.getMonth(), 0)));
    } else if (preset === 'FY') {
      const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setFromDate(`${fyStart}-04-01`);
      setToDate(`${fyStart + 1}-03-31`);
    }
  };

  const runExport = async (format: 'xlsx' | 'csv') => {
    if (!hideDateFilter && fromDate && toDate && fromDate > toDate) {
      toast.error('From Date cannot be after To Date.');
      return;
    }
    setLoadingFmt(format);
    try {
      const params = new URLSearchParams();
      if (!hideDateFilter && fromDate) params.set('from', fromDate);
      if (!hideDateFilter && toDate) params.set('to', toDate);
      if (customerId) params.set('customerId', customerId);
      const qs = params.toString();

      const res = await apiRequest(`/exports/${dataset}${qs ? `?${qs}` : ''}`);
      const rows = Array.isArray(res.rows) && res.rows.length > 0 ? res.rows : [{ Message: 'No records found' }];

      if (format === 'xlsx') {
        const wb = XLSX.utils.book_new();
        if (Array.isArray(res.sheets) && res.sheets.length > 0) {
          for (const s of res.sheets) {
            const sr = Array.isArray(s.rows) && s.rows.length > 0 ? s.rows : [{ Message: 'No records found' }];
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sr), String(s.name || 'Sheet').slice(0, 31));
          }
        } else {
          XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), String(res.title || 'Export').slice(0, 31));
        }
        XLSX.writeFile(wb, `${res.fileName || dataset}.xlsx`);
      } else {
        const ws = XLSX.utils.json_to_sheet(rows);
        const csv = XLSX.utils.sheet_to_csv(ws);
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${res.fileName || dataset}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      toast.success(`Exported ${res.title} (${res.rowCount ?? rows.length} records) as .${format.toUpperCase()}`);
      setOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Export failed');
    } finally {
      setLoadingFmt(null);
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 text-slate-600" />
        <span>{label}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-72 rounded-xl bg-white border border-slate-200 shadow-xl z-40 p-3.5 space-y-3 text-left">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export Data
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Close export menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {!hideDateFilter && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'ALL', text: 'All' },
                  { id: 'THIS_MONTH', text: 'This Mo' },
                  { id: 'LAST_MONTH', text: 'Last Mo' },
                  { id: 'FY', text: 'This FY' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id as any)}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {p.text}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[10px] font-medium text-slate-500 flex items-center gap-1 mb-0.5">
                    <Calendar className="w-2.5 h-2.5" /> From
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full px-2 py-1 text-[11px] rounded-md border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-medium text-slate-500 flex items-center gap-1 mb-0.5">
                    <Calendar className="w-2.5 h-2.5" /> To
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full px-2 py-1 text-[11px] rounded-md border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
            <button
              type="button"
              disabled={Boolean(loadingFmt)}
              onClick={() => runExport('xlsx')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              {loadingFmt === 'xlsx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              <span>Excel</span>
            </button>
            <button
              type="button"
              disabled={Boolean(loadingFmt)}
              onClick={() => runExport('csv')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              {loadingFmt === 'csv' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>CSV</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
