import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { X, Upload, Download, FileSpreadsheet, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface BulkImportShortfallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const WIDE_BASE_HEADERS = [
  'Company Name',
  'GSTIN',
  'Contact Person',
  'Contact Phone',
  'Site Address',
  'Deal Number',
  'DC Challan Number',
  'Discount',
  'Notes',
];

const ROW_BASED_HEADERS = [
  'CompanyName',
  'GSTIN',
  'ContactPerson',
  'ContactPhone',
  'SiteAddress',
  'DealNumber',
  'ChallanNumber',
  'MaterialCodeOrName',
  'ShortfallQty',
  'Rate',
  'Discount',
  'Notes',
];

function escapeCsvCell(val: any): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function normKey(val?: string | null): string {
  return String(val || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findMaterialMatch(materials: any[], rawKey: string) {
  const key = rawKey.trim().toLowerCase();
  if (!key) return undefined;
  const exact = materials.find(
    (m) => m.code?.trim().toLowerCase() === key || m.name?.trim().toLowerCase() === key
  );
  if (exact) return exact;
  const n = normKey(rawKey);
  if (!n) return undefined;
  return materials.find((m) => normKey(m.name) === n || normKey(m.code) === n);
}

interface ParsedEntry {
  customerName: string;
  gstin?: string;
  contactPerson?: string;
  contactPhone?: string;
  siteAddress?: string;
  dealNumber?: string;
  challanNumber?: string;
  discountAmount: number;
  notes?: string;
  items: Array<{
    materialId?: string;
    materialKey: string;
    materialName: string;
    quantity: number;
    rate: number;
    matched: boolean;
  }>;
}

export const BulkImportShortfallModal: React.FC<BulkImportShortfallModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [materials, setMaterials] = useState<any[]>([]);
  const [createMissingRecords, setCreateMissingRecords] = useState(true);
  const [fileName, setFileName] = useState('');
  const [parsedEntries, setParsedEntries] = useState<ParsedEntry[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFileName('');
    setParsedEntries([]);
    setParseErrors([]);
    apiRequest('/materials?limit=1000')
      .then((res) => setMaterials(res.materials || []))
      .catch(() => {});
  }, [isOpen]);

  const buildWideTemplateRows = () => {
    const materialCols = materials.map((m) => m.name);
    const headers = [...WIDE_BASE_HEADERS, ...materialCols];
    const sample1 = [
      'SURESH ENTERPRISES',
      '27CDYPR8997L1ZT',
      'Mr. Govind',
      '9975707542',
      'Balewadi Site, Pune',
      'DEAL-0024',
      'DC/30/2026-27',
      '0',
      'Shortfall agreed after site count',
      ...materialCols.map((_, idx) => (idx === 0 ? '5' : idx === 1 ? '2' : '')),
    ];
    return [headers, sample1];
  };

  const handleDownloadCsv = () => {
    const lines = buildWideTemplateRows().map((r) => r.map(escapeCsvCell).join(','));
    const csvContent = '\uFEFF' + lines.join('\r\n') + '\r\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Shortfall_Bulk_Import_Format.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadExcel = () => {
    const wb = XLSX.utils.book_new();
    const wsWide = XLSX.utils.aoa_to_sheet(buildWideTemplateRows());
    XLSX.utils.book_append_sheet(wb, wsWide, 'ShortfallMatrix');

    const sampleMat = materials[0]?.name || 'Cross Bracing (2.50 Mtr.)';
    const sampleRate = Number(materials[0]?.replacementCost || materials[0]?.defaultMonthlyRate || 250);
    const wsRows = XLSX.utils.aoa_to_sheet([
      ROW_BASED_HEADERS,
      [
        'SURESH ENTERPRISES',
        '27CDYPR8997L1ZT',
        'Mr. Govind',
        '9975707542',
        'Balewadi Site, Pune',
        'DEAL-0024',
        'DC/30/2026-27',
        sampleMat,
        5,
        sampleRate,
        0,
        'Shortfall after site inward verification',
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, wsRows, 'ShortfallRows');
    XLSX.writeFile(wb, 'Shortfall_Bulk_Import_Format.xlsx');
  };

  const processRows = (rows: string[][]) => {
    if (rows.length < 2) {
      setParseErrors(['File is empty or missing data rows.']);
      setParsedEntries([]);
      return;
    }

    const rawHeaders = rows[0].map((h) => String(h ?? '').trim());
    const headersNorm = rawHeaders.map((h) => normKey(h));
    const colIdx = (...candidates: string[]) => {
      for (const c of candidates) {
        const i = headersNorm.indexOf(normKey(c));
        if (i !== -1) return i;
      }
      return -1;
    };

    const idxCompany = colIdx('CompanyName', 'Company Name', 'CustomerName', 'Customer');
    const idxGstin = colIdx('GSTIN', 'GST No', 'GST');
    const idxContact = colIdx('ContactPerson', 'Contact Person', 'Contact');
    const idxPhone = colIdx('ContactPhone', 'Contact Phone', 'Phone', 'Mobile');
    const idxSite = colIdx('SiteAddress', 'Site Address', 'Site');
    const idxDeal = colIdx('DealNumber', 'Deal Number', 'DealNo', 'Deal');
    const idxDc = colIdx('ChallanNumber', 'DCChallanNumber', 'DC Challan Number', 'DCNo', 'DC');
    const idxDiscount = colIdx('Discount', 'DiscountAmount');
    const idxNotes = colIdx('Notes', 'Remarks', 'Remark');

    // Detect row-based vs wide-matrix format
    const idxMatCol = colIdx('MaterialCodeOrName', 'MaterialName', 'Material', 'Item');
    const idxQtyCol = colIdx('ShortfallQty', 'BalanceQty', 'Quantity', 'Qty');
    const idxRateCol = colIdx('Rate', 'ReplacementRate', 'Price');
    const isRowBased = idxMatCol !== -1 && idxQtyCol !== -1;

    if (idxCompany === -1) {
      setParseErrors(['Missing required column: "Company Name" (or "CompanyName"). Download the sample format and try again.']);
      setParsedEntries([]);
      return;
    }

    const errors: string[] = [];
    const grouped = new Map<string, ParsedEntry>();

    const knownBaseCols = new Set(
      [idxCompany, idxGstin, idxContact, idxPhone, idxSite, idxDeal, idxDc, idxDiscount, idxNotes, idxMatCol, idxQtyCol, idxRateCol].filter(
        (i) => i !== -1
      )
    );

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.every((c) => String(c ?? '').trim() === '')) continue;

      const customerName = String(row[idxCompany] ?? '').trim();
      if (!customerName) {
        errors.push(`Row ${r + 1}: Missing Company Name — skipped.`);
        continue;
      }

      const dealNumber = idxDeal !== -1 ? String(row[idxDeal] ?? '').trim() : '';
      const challanNumber = idxDc !== -1 ? String(row[idxDc] ?? '').trim() : '';
      const groupKey = `${normKey(customerName)}__${normKey(dealNumber)}__${normKey(challanNumber)}`;

      const discountVal = idxDiscount !== -1 ? Math.max(0, Number(row[idxDiscount] || 0) || 0) : 0;

      if (!grouped.has(groupKey)) {
        grouped.set(groupKey, {
          customerName,
          gstin: idxGstin !== -1 ? String(row[idxGstin] ?? '').trim() || undefined : undefined,
          contactPerson: idxContact !== -1 ? String(row[idxContact] ?? '').trim() || undefined : undefined,
          contactPhone: idxPhone !== -1 ? String(row[idxPhone] ?? '').trim() || undefined : undefined,
          siteAddress: idxSite !== -1 ? String(row[idxSite] ?? '').trim() || undefined : undefined,
          dealNumber: dealNumber || undefined,
          challanNumber: challanNumber || undefined,
          discountAmount: discountVal,
          notes: idxNotes !== -1 ? String(row[idxNotes] ?? '').trim() || undefined : undefined,
          items: [],
        });
      }

      const entry = grouped.get(groupKey)!;

      if (isRowBased) {
        const rawMat = String(row[idxMatCol] ?? '').trim();
        const qty = Math.round(Number(row[idxQtyCol] || 0));
        if (!rawMat || qty <= 0) {
          errors.push(`Row ${r + 1} (${customerName}): Invalid material or shortfall quantity.`);
          continue;
        }
        const matchedMat = findMaterialMatch(materials, rawMat);
        const rateRaw = idxRateCol !== -1 ? row[idxRateCol] : '';
        const parsedRate =
          rateRaw !== '' && rateRaw !== undefined && rateRaw !== null && !Number.isNaN(Number(rateRaw))
            ? Number(rateRaw)
            : Number(matchedMat?.replacementCost || matchedMat?.defaultMonthlyRate || 0);

        if (!matchedMat) {
          errors.push(`Row ${r + 1}: Material "${rawMat}" not found in inventory master.`);
        }

        entry.items.push({
          materialId: matchedMat?.id,
          materialKey: rawMat,
          materialName: matchedMat?.name || rawMat,
          quantity: qty,
          rate: parsedRate,
          matched: Boolean(matchedMat),
        });
      } else {
        // Wide matrix: every non-base column is a material name whose cell value is shortfall qty
        for (let c = 0; c < rawHeaders.length; c++) {
          if (knownBaseCols.has(c)) continue;
          const headerName = rawHeaders[c];
          if (!headerName) continue;
          const cellVal = String(row[c] ?? '').trim();
          if (!cellVal) continue;
          const qty = Math.round(Number(cellVal));
          if (!qty || qty <= 0) continue;

          const matchedMat = findMaterialMatch(materials, headerName);
          if (!matchedMat) {
            errors.push(`Row ${r + 1}: Column "${headerName}" does not match any material in inventory.`);
          }
          entry.items.push({
            materialId: matchedMat?.id,
            materialKey: headerName,
            materialName: matchedMat?.name || headerName,
            quantity: qty,
            rate: Number(matchedMat?.replacementCost || matchedMat?.defaultMonthlyRate || 0),
            matched: Boolean(matchedMat),
          });
        }
      }
    }

    const entries = Array.from(grouped.values()).filter((e) => e.items.length > 0);
    if (entries.length === 0 && errors.length === 0) {
      errors.push('No shortfall rows with positive quantities found.');
    }

    setParseErrors(errors);
    setParsedEntries(entries);
  };

  const handleFileChange = (file?: File) => {
    if (!file) return;
    setFileName(file.name);
    setParseErrors([]);
    setParsedEntries([]);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data) {
          setParseErrors(['Could not read file contents.']);
          return;
        }
        const wb = XLSX.read(data, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        const ws = wb.Sheets[firstSheet];
        const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
        const strRows = aoa.map((row) => row.map((cell) => String(cell ?? '').trim()));
        processRows(strRows);
      } catch (err: any) {
        setParseErrors([err?.message || 'Failed to parse file. Please upload a valid .xlsx, .xls, or .csv file.']);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleImport = async () => {
    if (parsedEntries.length === 0) {
      toast.error('Please upload a valid shortfall sheet first.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        createMissingRecords,
        entries: parsedEntries.map((e) => ({
          customerName: e.customerName,
          gstin: e.gstin,
          contactPerson: e.contactPerson,
          contactPhone: e.contactPhone,
          siteAddress: e.siteAddress,
          dealNumber: e.dealNumber,
          challanNumber: e.challanNumber,
          discountAmount: e.discountAmount,
          notes: e.notes,
          items: e.items
            .filter((it) => it.matched)
            .map((it) => ({
              materialId: it.materialId,
              materialKey: it.materialKey,
              quantity: it.quantity,
              rate: it.rate,
            })),
        })).filter((e) => e.items.length > 0),
      };

      if (payload.entries.length === 0) {
        toast.error('No rows matched valid inventory materials.');
        setSubmitting(false);
        return;
      }

      const res = await apiRequest('/billing/shortfalls/bulk-import', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toast.success(res.message || 'Bulk shortfall import completed!');
      if (Array.isArray(res.errors) && res.errors.length > 0) {
        setParseErrors(res.errors);
      } else {
        onSuccess();
        onClose();
        return;
      }
      onSuccess();
    } catch (err: any) {
      toast.error(err?.message || 'Bulk shortfall import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const totalUnits = parsedEntries.reduce(
    (sum, e) => sum + e.items.filter((i) => i.matched).reduce((s, i) => s + i.quantity, 0),
    0
  );
  const totalEst = parsedEntries.reduce(
    (sum, e) =>
      sum +
      Math.max(
        0,
        e.items.filter((i) => i.matched).reduce((s, i) => s + i.quantity * i.rate, 0) - e.discountAmount
      ),
    0
  );

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center">
              <FileSpreadsheet className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Bulk Import Shortfall Data (.xlsx / .csv)</h2>
              <p className="text-[11px] text-slate-500">
                Upload balance / shortfall sheets to auto-create Draft Proforma Shortfall Invoices for review &amp; settlement
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Template Downloads */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-900">1. Download Sample Template</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Includes all <strong>{materials.length}</strong> live inventory material columns automatically (supports both matrix &amp; row-based sheets).
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample .xlsx</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample .csv</span>
              </button>
            </div>
          </div>

          {/* File Upload */}
          <div className="rounded-xl border-2 border-dashed border-slate-300 hover:border-slate-400 bg-white p-5 text-center transition-colors">
            <label className="cursor-pointer block">
              <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <div className="font-semibold text-slate-800">
                {fileName ? `Selected: ${fileName}` : '2. Choose Excel (.xlsx / .xls) or CSV file'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Click to browse from your computer
              </div>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  handleFileChange(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={createMissingRecords}
              onChange={(e) => setCreateMissingRecords(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>
              Automatically create missing <strong>Company / Deal</strong> records for legacy shortfall data
            </span>
          </label>

          {/* Errors */}
          {parseErrors.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Validation Warnings ({parseErrors.length})</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] text-amber-800 max-h-28 overflow-y-auto space-y-0.5">
                {parseErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview */}
          {parsedEntries.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    Preview: {parsedEntries.length} shortfall proforma(s) • {totalUnits} units • Est. ₹{' '}
                    {totalEst.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (before GST)
                  </span>
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] sticky top-0">
                    <tr>
                      <th className="p-2 px-3">Company</th>
                      <th className="p-2">Deal / DC</th>
                      <th className="p-2">Shortfall Items</th>
                      <th className="p-2 text-right">Discount</th>
                      <th className="p-2 text-right px-3">Est. Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedEntries.map((entry, idx) => {
                      const matched = entry.items.filter((i) => i.matched);
                      const sub = matched.reduce((s, i) => s + i.quantity * i.rate, 0);
                      const net = Math.max(0, sub - entry.discountAmount);
                      return (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="p-2 px-3">
                            <div className="font-semibold text-slate-900">{entry.customerName}</div>
                            {entry.gstin && <div className="text-[10px] font-mono text-slate-500">{entry.gstin}</div>}
                          </td>
                          <td className="p-2 font-mono text-[10px] text-slate-700">
                            <div>{entry.dealNumber || 'Auto'}</div>
                            {entry.challanNumber && <div className="text-slate-500">{entry.challanNumber}</div>}
                          </td>
                          <td className="p-2">
                            <div className="flex flex-wrap gap-1">
                              {entry.items.map((it, j) => (
                                <span
                                  key={j}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                                    it.matched
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200 line-through'
                                  }`}
                                >
                                  {it.materialName}: {it.quantity}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-2 text-right font-mono text-slate-600">
                            {entry.discountAmount > 0 ? `₹${entry.discountAmount.toFixed(0)}` : '—'}
                          </td>
                          <td className="p-2 text-right px-3 font-mono font-semibold text-slate-900">
                            ₹{net.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || parsedEntries.length === 0}
            onClick={handleImport}
            className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {submitting ? 'Importing...' : `Import ${parsedEntries.length || ''} Shortfall Proforma(s)`}
          </button>
        </div>
      </div>
    </div>
  );
};
