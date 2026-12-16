import React, { useEffect, useState } from 'react';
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

const SAMPLE_ROWS = [
  [
    'Jai Hind Builders Pvt Ltd',
    'REGISTERED',
    '27ABCDE1234F1Z5',
    'Mr. Patil',
    '9876543210',
    'Wagholi, Pune',
    'Wagholi Site, Pune',
    'DC',
    'DC/303/2026-27',
    '2026-10-15',
    'MH-12-AB-1234',
    'Ramesh',
    'MAT-001',
    '50',
    '80',
  ],
  [
    'Jai Hind Builders Pvt Ltd',
    'REGISTERED',
    '27ABCDE1234F1Z5',
    'Mr. Patil',
    '9876543210',
    'Wagholi, Pune',
    'Wagholi Site, Pune',
    'INWARD',
    'IN/110/2026-27',
    '2026-11-20',
    'MH-12-AB-1234',
    'Ramesh',
    'MAT-001',
    '20',
    '',
  ],
];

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
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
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
      apiRequest('/materials')
        .then((res) => setMaterials(res.materials || []))
        .catch(() => {});
    }
  }, [isOpen]);

  const handleDownloadTemplate = () => {
    const lines = [
      CSV_TEMPLATE_HEADERS.map(escapeCsvCell).join(','),
      ...SAMPLE_ROWS.map((r) => r.map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Old_Company_Bulk_Import_Format.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const rows = parseCsvRows(text);
      if (rows.length < 2) {
        setParseErrors(['CSV file is empty or missing data rows.']);
        setParsedCompanies([]);
        return;
      }

      const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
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

      if (idxCompany === -1 || idxChallanNo === -1 || idxMat === -1 || idxQty === -1) {
        setParseErrors(['Invalid CSV format. Please download and use the Sample Format (.csv).']);
        setParsedCompanies([]);
        return;
      }

      const errors: string[] = [];
      const companyMap = new Map<string, any>();

      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r];
        const rowNum = r + 1;
        const companyName = (cols[idxCompany] || '').trim();
        const challanType = (cols[idxChallanType] || 'DC').trim().toUpperCase();
        const challanNumber = (cols[idxChallanNo] || '').trim();
        const matKey = (cols[idxMat] || '').trim();
        const qty = parseInt(cols[idxQty] || '0', 10);

        if (!companyName) {
          errors.push(`Row ${rowNum}: Missing CompanyName.`);
          continue;
        }
        if (!challanNumber) {
          errors.push(`Row ${rowNum}: Missing ChallanNumber.`);
          continue;
        }
        if (!qty || qty <= 0) {
          errors.push(`Row ${rowNum}: Invalid Quantity (${cols[idxQty] || 0}).`);
          continue;
        }

        const mat = materials.find(
          (m) =>
            m.code?.toLowerCase() === matKey.toLowerCase() ||
            m.name?.toLowerCase() === matKey.toLowerCase()
        );
        if (!mat) {
          errors.push(`Row ${rowNum}: Material "${matKey}" not found in Stock catalog.`);
          continue;
        }

        const cType = normalizeConstitution(cols[idxType] || 'PROPRIETORSHIP');
        const gstin = (cols[idxGstin] || '').trim().toUpperCase();
        if (cType === 'REGISTERED' && !gstin) {
          errors.push(`Row ${rowNum}: GSTIN is compulsory for Registered company "${companyName}".`);
          continue;
        }

        const cKey = companyName.toLowerCase();
        if (!companyMap.has(cKey)) {
          companyMap.set(cKey, {
            legalName: companyName,
            customerType: cType,
            gstin: gstin || null,
            contactPerson: (cols[idxContact] || '').trim() || undefined,
            contactPhone: (cols[idxPhone] || '').trim() || undefined,
            billingAddress: (cols[idxBilling] || '').trim() || undefined,
            siteAddress: (cols[idxSite] || '').trim() || undefined,
            syncMainStock,
            dcMap: new Map<string, any>(),
            inMap: new Map<string, any>(),
          });
        }

        const comp = companyMap.get(cKey)!;
        const challanDate = normalizeDateString(cols[idxChallanDate] || '');
        const vehicleNumber = (cols[idxVehicle] || '').trim() || undefined;
        const driverName = (cols[idxDriver] || '').trim() || undefined;
        const rateVal = idxRate >= 0 && cols[idxRate] ? parseFloat(cols[idxRate]) : undefined;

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
          comp.inMap.get(challanNumber).items.push({
            materialId: mat.id,
            quantity: qty,
          });
        } else {
          if (!comp.dcMap.has(challanNumber)) {
            comp.dcMap.set(challanNumber, {
              challanNumber,
              challanDate,
              siteAddress: comp.siteAddress,
              vehicleNumber,
              driverName,
              items: [],
            });
          }
          comp.dcMap.get(challanNumber).items.push({
            materialId: mat.id,
            quantity: qty,
            monthlyRate: rateVal && !isNaN(rateVal) ? rateVal : undefined,
          });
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
    reader.readAsText(file);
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
              <h3 className="font-semibold text-sm text-slate-900">Bulk Import Old Company Data (CSV)</h3>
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
              <div className="font-semibold text-slate-900">1. Download Sample CSV Format</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Fill your old companies, DC/Inward challan numbers, dates, and Material Code (e.g. MAT-001) or Name in Excel.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-medium shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Format (.csv)</span>
            </button>
          </div>

          {/* Step 2: Upload Filled CSV */}
          <div className="p-4 rounded-lg border-2 border-dashed border-slate-300 bg-white text-center space-y-2">
            <Upload className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="font-medium text-slate-700">
              {fileName ? `Selected: ${fileName}` : '2. Select your filled CSV file to preview & validate'}
            </div>
            <label className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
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
