import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { X, Upload, Download, FileSpreadsheet, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface BulkImportLegacyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CSV_TEMPLATE_HEADERS = [
  'CompanyName',
  'ConstitutionType',
  'GSTIN',
  'ContactPerson',
  'ContactPhone',
  'BillingAddress',
  'SiteAddress',
  'ChallanType',
  'ChallanNumber',
  'ChallanDate',
  'VehicleNumber',
  'DriverName',
  'MaterialCodeOrName',
  'Quantity',
  'MonthlyRate',
];

export const CSV_BASE_HEADERS = [
  'Company Name',
  'Constitution Type',
  'GSTIN',
  'Contact Person',
  'Contact Phone',
  'Billing Address',
  'Challan Date',
  'Challan Number',
  'Site Address',
];

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function findMaterialMatch(materials: any[], rawKey: string) {
  const key = rawKey.trim().toLowerCase();
  if (!key) return undefined;
  const exact = materials.find(
    (m) => m.code?.trim().toLowerCase() === key || m.name?.trim().toLowerCase() === key
  );
  if (exact) return exact;
  const normKey = key.replace(/[^a-z0-9]/g, '');
  if (!normKey) return undefined;
  return materials.find(
    (m) =>
      m.name?.toLowerCase().replace(/[^a-z0-9]/g, '') === normKey ||
      m.code?.toLowerCase().replace(/[^a-z0-9]/g, '') === normKey
  );
}

export function escapeCsvCell(val: any): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

function normalizeDateString(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return new Date().toISOString().split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(s);
  if (dmy) {
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yr}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const dMonY = /^(\d{1,2})[-/\s]([A-Za-z]{3,})[-/\s](\d{2,4})$/.exec(s);
  if (dMonY) {
    const monIdx = MONTHS[dMonY[2].slice(0, 3).toLowerCase()];
    if (monIdx !== undefined) {
      const yrNum = dMonY[3].length === 2 ? 2000 + Number(dMonY[3]) : Number(dMonY[3]);
      const dt = new Date(Date.UTC(yrNum, monIdx, Number(dMonY[1])));
      if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
    }
  }
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? new Date().toISOString().split('T')[0] : parsed.toISOString().split('T')[0];
}

function normalizeConstitution(raw: string): string {
  const v = (raw || '').trim().toUpperCase().replace(/\s+/g, '_');
  const valid = ['REGISTERED', 'UNREGISTERED', 'PROPRIETORSHIP', 'PRIVATE_LIMITED', 'PARTNERSHIP', 'INDIVIDUAL', 'PUBLIC_LIMITED'];
  if (valid.includes(v)) return v;
  if (v === 'REG' || v === 'GST') return 'REGISTERED';
  if (v === 'UNREG') return 'UNREGISTERED';
  return 'PROPRIETORSHIP';
}

export const BulkImportLegacyModal: React.FC<BulkImportLegacyModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [materials, setMaterials] = useState<any[]>([]);
  const [syncMainStock, setSyncMainStock] = useState(true);
  const [fileName, setFileName] = useState('');
  const [parsedCompanies, setParsedCompanies] = useState<any[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFileName('');
      setParsedCompanies([]);
      setParseErrors([]);
      apiRequest('/materials?limit=1000')
        .then((res) => setMaterials(res.materials || []))
        .catch(() => {});
    }
  }, [isOpen]);

  const buildTemplateRows = () => {
    const materialCols = materials.map((m) => m.name);
    const dynamicHeaders = [...CSV_BASE_HEADERS, ...materialCols];
    const sampleDcRow = [
      'SURESH ENTERPRISES',
      'Registered',
      '27CDYPR8997L1ZT',
      'Mr. Govind',
      '9975707542',
      'Mohammadwadi, Pune',
      '29-Apr-26',
      'DC/30/2026-27',
      'Balewadi Site',
      ...materialCols.map((_, idx) => (idx === 0 ? '25' : idx === 1 ? '40' : '')),
    ];
    const sampleInRow = [
      'SURESH ENTERPRISES',
      'Registered',
      '27CDYPR8997L1ZT',
      'Mr. Govind',
      '9975707542',
      'Mohammadwadi, Pune',
      '22-May-26',
      'IN/69/2026-27',
      'Balewadi Site',
      ...materialCols.map((_, idx) => (idx === 0 ? '10' : '')),
    ];
    return [dynamicHeaders, sampleDcRow, sampleInRow];
  };

  const handleDownloadTemplate = () => {
    const lines = buildTemplateRows().map((r) => r.map(escapeCsvCell).join(','));
    const csvContent = '\uFEFF' + lines.join('\r\n') + '\r\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Old_Company_Bulk_Import_Format.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadExcelTemplate = () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(buildTemplateRows());
    XLSX.utils.book_append_sheet(wb, ws, 'BulkImport');
    XLSX.writeFile(wb, 'Old_Company_Bulk_Import_Format.xlsx');
  };

  const processParsedRows = (rows: string[][]) => {
      if (rows.length < 2) {
        setParseErrors(['File is empty or missing data rows.']);
        setParsedCompanies([]);
        return;
      }

      const rawHeaders = rows[0];
      const headers = rawHeaders.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
      const colIdx = (name: string) => headers.indexOf(name.toLowerCase().replace(/[^a-z0-9]/g, ''));

      const idxCompany = colIdx('CompanyName');
      const idxType = colIdx('ConstitutionType');
      const idxGstin = colIdx('GSTIN');
      const idxContact = colIdx('ContactPerson');
      const idxPhone = colIdx('ContactPhone');
      const idxBilling = colIdx('BillingAddress');
      const idxSite = colIdx('SiteAddress');
      const idxChallanType = colIdx('ChallanType');
      const idxChallanNo = colIdx('ChallanNumber');
      const idxChallanDate = colIdx('ChallanDate');
      const idxVehicle = colIdx('VehicleNumber');
      const idxDriver = colIdx('DriverName');
      const idxMat = colIdx('MaterialCodeOrName');
      const idxQty = colIdx('Quantity');
      const idxRate = colIdx('MonthlyRate');

      if (idxCompany === -1 || idxChallanNo === -1) {
        setParseErrors(['Invalid CSV format. Missing "Company Name" or "Challan Number" column.']);
        setParsedCompanies([]);
        return;
      }

      const isTallFormat = idxMat !== -1 && idxQty !== -1;
      const metadataIndices = new Set(
        [
          idxCompany, idxType, idxGstin, idxContact, idxPhone, idxBilling, idxSite,
          idxChallanType, idxChallanNo, idxChallanDate, idxVehicle, idxDriver,
          idxMat, idxQty, idxRate,
        ].filter((i) => i >= 0)
      );

      // Map all dynamic stock columns in Wide Matrix Format
      const materialColumns: Array<{ colIndex: number; headerName: string; material: any }> = [];
      if (!isTallFormat) {
        for (let c = 0; c < rawHeaders.length; c++) {
          if (metadataIndices.has(c)) continue;
          const headerName = (rawHeaders[c] || '').trim();
          if (!headerName) continue; // Ignore blank columns like ,, or trailing comma
          materialColumns.push({
            colIndex: c,
            headerName,
            material: findMaterialMatch(materials, headerName),
          });
        }
        if (materialColumns.length === 0) {
          setParseErrors(['No stock material columns found in CSV. Please download and use the Sample Format (.csv).']);
          setParsedCompanies([]);
          return;
        }
      }

      const errors: string[] = [];
      const companyMap = new Map<string, any>();

      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r];
        const rowNum = r + 1;
        const companyName = (cols[idxCompany] || '').trim();
        const challanNumber = (cols[idxChallanNo] || '').trim();
        const rawChallanType = idxChallanType >= 0 ? (cols[idxChallanType] || '').trim().toUpperCase() : '';
        const challanType =
          rawChallanType ||
          (/^(IN|INWARD)[/\-_]/i.test(challanNumber) || /^IN\s/i.test(challanNumber) ? 'INWARD' : 'DC');

        if (!companyName && !challanNumber) continue; // Skip trailing empty rows
        if (!companyName) {
          errors.push(`Row ${rowNum}: Missing Company Name.`);
          continue;
        }
        if (!challanNumber) {
          errors.push(`Row ${rowNum}: Missing Challan Number.`);
          continue;
        }

        const cType = normalizeConstitution(idxType >= 0 ? cols[idxType] || 'PROPRIETORSHIP' : 'PROPRIETORSHIP');
        const gstin = idxGstin >= 0 ? (cols[idxGstin] || '').trim().toUpperCase() : '';
        if (cType === 'REGISTERED' && !gstin) {
          errors.push(`Row ${rowNum}: GSTIN is compulsory for Registered company "${companyName}".`);
          continue;
        }

        // Resolve line items for this row (either Tall or Wide Matrix)
        const rowItems: Array<{ materialId: string; quantity: number; monthlyRate?: number }> = [];
        if (isTallFormat) {
          const matKey = (cols[idxMat] || '').trim();
          const qty = parseInt(cols[idxQty] || '0', 10);
          if (!qty || qty <= 0) {
            errors.push(`Row ${rowNum}: Invalid Quantity (${cols[idxQty] || 0}).`);
            continue;
          }
          const mat = findMaterialMatch(materials, matKey);
          if (!mat) {
            errors.push(`Row ${rowNum}: Material "${matKey}" not found in Stock catalog.`);
            continue;
          }
          const rateVal = idxRate >= 0 && cols[idxRate] ? parseFloat(cols[idxRate]) : undefined;
          rowItems.push({
            materialId: mat.id,
            quantity: qty,
            monthlyRate: rateVal && !isNaN(rateVal) ? rateVal : undefined,
          });
        } else {
          let rowHasError = false;
          for (const mc of materialColumns) {
            const rawVal = (cols[mc.colIndex] || '').trim();
            if (!rawVal) continue;
            const qty = parseInt(rawVal, 10);
            if (isNaN(qty) || qty < 0) {
              errors.push(`Row ${rowNum}: Invalid quantity "${rawVal}" under "${mc.headerName}".`);
              rowHasError = true;
              continue;
            }
            if (qty === 0) continue;
            if (!mc.material) {
              errors.push(`Row ${rowNum}: Stock column "${mc.headerName}" not found in Stock catalog.`);
              rowHasError = true;
              continue;
            }
            rowItems.push({
              materialId: mc.material.id,
              quantity: qty,
            });
          }
          if (rowHasError) continue;
          if (rowItems.length === 0) {
            errors.push(`Row ${rowNum}: No stock quantities found for challan "${challanNumber}".`);
            continue;
          }
        }

        const cKey = companyName.toLowerCase();
        if (!companyMap.has(cKey)) {
          companyMap.set(cKey, {
            legalName: companyName,
            customerType: cType,
            gstin: gstin || null,
            contactPerson: idxContact >= 0 ? (cols[idxContact] || '').trim() || undefined : undefined,
            contactPhone: idxPhone >= 0 ? (cols[idxPhone] || '').trim().replace(/\s+/g, '') || undefined : undefined,
            billingAddress: idxBilling >= 0 ? (cols[idxBilling] || '').trim() || undefined : undefined,
            siteAddress: idxSite >= 0 ? (cols[idxSite] || '').trim() || undefined : undefined,
            syncMainStock,
            dcMap: new Map<string, any>(),
            inMap: new Map<string, any>(),
          });
        }

        const comp = companyMap.get(cKey)!;
        const challanDate = normalizeDateString(idxChallanDate >= 0 ? cols[idxChallanDate] || '' : '');
        const rowSite = idxSite >= 0 ? (cols[idxSite] || '').trim() || undefined : undefined;
        const vehicleNumber = idxVehicle >= 0 ? (cols[idxVehicle] || '').trim() || undefined : undefined;
        const driverName = idxDriver >= 0 ? (cols[idxDriver] || '').trim() || undefined : undefined;

        if (challanType === 'INWARD' || challanType === 'IN') {
          if (!comp.inMap.has(challanNumber)) {
            comp.inMap.set(challanNumber, {
              challanNumber,
              returnDate: challanDate,
              vehicleNumber,
              driverName,
              items: [],
            });
          }
          for (const it of rowItems) {
            comp.inMap.get(challanNumber).items.push({
              materialId: it.materialId,
              quantity: it.quantity,
            });
          }
        } else {
          if (!comp.dcMap.has(challanNumber)) {
            comp.dcMap.set(challanNumber, {
              challanNumber,
              challanDate,
              siteAddress: rowSite || comp.siteAddress,
              vehicleNumber,
              driverName,
              items: [],
            });
          }
          for (const it of rowItems) {
            comp.dcMap.get(challanNumber).items.push(it);
          }
        }
      }

      const finalCompanies = Array.from(companyMap.values()).map((c) => ({
        legalName: c.legalName,
        customerType: c.customerType,
        gstin: c.gstin,
        contactPerson: c.contactPerson,
        contactPhone: c.contactPhone,
        billingAddress: c.billingAddress,
        siteAddress: c.siteAddress,
        syncMainStock,
        deliveryChallans: Array.from(c.dcMap.values()),
        inwardChallans: Array.from(c.inMap.values()),
      }));

      setParseErrors(errors);
      setParsedCompanies(finalCompanies);
  };

  const handleFileUpload = (file: File) => {
    setFileName(file.name);
    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (isExcel) {
          const data = new Uint8Array(reader.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          if (!firstSheetName) {
            setParseErrors(['Excel file has no sheets.']);
            setParsedCompanies([]);
            return;
          }
          const worksheet = workbook.Sheets[firstSheetName];
          const rawRows = XLSX.utils.sheet_to_json<any[]>(worksheet, {
            header: 1,
            defval: '',
            raw: false,
          });
          const rows = rawRows
            .map((r) => (Array.isArray(r) ? r.map((cell) => String(cell ?? '').trim()) : []))
            .filter((r) => r.some((c) => c !== ''));
          processParsedRows(rows);
        } else {
          const text = String(reader.result || '').replace(/^\uFEFF/, '');
          const rows = parseCsvRows(text);
          processParsedRows(rows);
        }
      } catch (err: any) {
        setParseErrors([`Failed to read file: ${err?.message || 'Invalid format'}`]);
        setParsedCompanies([]);
      }
    };

    if (isExcel) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
  };

  const handleImport = async () => {
    if (parsedCompanies.length === 0 || parseErrors.length > 0) return;
    setSubmitting(true);
    try {
      const payload = parsedCompanies.map((c) => ({ ...c, syncMainStock }));
      const res = await apiRequest('/customers/bulk-import-legacy', {
        method: 'POST',
        body: JSON.stringify({ companies: payload }),
      });
      toast.success(res.message || `Imported ${parsedCompanies.length} company accounts!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Bulk import failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const totalDcs = parsedCompanies.reduce((s, c) => s + c.deliveryChallans.length, 0);
  const totalIns = parsedCompanies.reduce((s, c) => s + c.inwardChallans.length, 0);

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full border border-slate-200 my-6 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 bg-white">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">Bulk Import Old Company Data (Excel / CSV)</h3>
              <p className="text-xs text-slate-500">
                Upload multiple old company accounts with historical Delivery &amp; Inward Challans at once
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

        <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Step 1: Download Format */}
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-900">1. Download Dynamic Stock CSV Format ({materials.length} Materials)</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Columns automatically include every material in your Stock catalog. Enter quantities under each material column (use <code>DC/...</code> or <code>IN/...</code> as Challan Number); company-specific monthly rates can be managed in Company Accounts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-medium shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Format (.csv)</span>
              </button>
            </div>
          </div>

          {/* Step 2: Upload Filled Excel / CSV */}
          <div className="p-4 rounded-lg border-2 border-dashed border-slate-300 bg-white text-center space-y-2">
            <Upload className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="font-medium text-slate-700">
              {fileName ? `Selected: ${fileName}` : '2. Select your filled Excel (.xlsx) or CSV file to preview & validate'}
            </div>
            <label className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose Excel / CSV File</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {/* Sync Stock Option */}
          <label className="flex items-start space-x-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={syncMainStock}
              onChange={(e) => setSyncMainStock(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-slate-900"
            />
            <div>
              <div className="font-semibold text-slate-900">Sync with Main Yard Stock</div>
              <div className="text-[11px] text-slate-500">
                Automatically deduct net on-site quantity (Outward − Inward) from Yard Available Stock and add to Rented Out On Site.
              </div>
            </div>
          </label>

          {/* Errors */}
          {parseErrors.length > 0 && (
            <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 space-y-1">
              <div className="font-semibold flex items-center space-x-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Please fix {parseErrors.length} error(s) in your CSV before importing:</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] max-h-32 overflow-y-auto space-y-0.5">
                {parseErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview Table */}
          {parsedCompanies.length > 0 && parseErrors.length === 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <span className="font-semibold flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    Ready to import: {parsedCompanies.length} Company(s), {totalDcs} Delivery Challan(s), {totalIns} Inward Challan(s)
                  </span>
                </span>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden max-h-52 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="p-2 px-3">Company</th>
                      <th className="p-2">Type / GSTIN</th>
                      <th className="p-2 text-center">DCs</th>
                      <th className="p-2 text-center">Inwards</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedCompanies.map((c, idx) => (
                      <tr key={idx}>
                        <td className="p-2 px-3 font-medium text-slate-900">{c.legalName}</td>
                        <td className="p-2 font-mono text-[11px] text-slate-600">
                          {c.customerType} {c.gstin ? `• ${c.gstin}` : ''}
                        </td>
                        <td className="p-2 text-center font-mono">{c.deliveryChallans.length}</td>
                        <td className="p-2 text-center font-mono">{c.inwardChallans.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 px-6 border-t border-slate-200 bg-white flex justify-end space-x-2">
          <button type="button" onClick={onClose} className="crm-btn-ghost text-xs">
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || parsedCompanies.length === 0 || parseErrors.length > 0}
            onClick={handleImport}
            className="crm-btn-primary text-xs disabled:opacity-50"
          >
            {submitting ? 'Importing...' : `Import ${parsedCompanies.length || ''} Company(s)`}
          </button>
        </div>
      </div>
    </div>
  );
};
