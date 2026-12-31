import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_TEMPLATE_SETTINGS,
  PrintTemplateSettings,
  resolveTemplateSettings,
} from '../../lib/templateSettings';
import {
  DOCUMENT_TEMPLATE_PRESETS,
  DocumentTemplateKey,
  DocumentTemplatePreset,
} from '../../templates';
import { SlidersHorizontal, RotateCcw, Save, Printer, CheckCircle2, Layers } from 'lucide-react';

export const TemplateSettingsPage: React.FC = () => {
  const { toast } = useToast();
  const { activeCompany, refreshCompanies } = useAuth() as any;
  const [company, setCompany] = useState<any | null>(null);
  const [previewDocType, setPreviewDocType] = useState<DocumentTemplateKey>('DC');
  const [docSettingsMap, setDocSettingsMap] = useState<Record<DocumentTemplateKey, PrintTemplateSettings>>({
    DC: { ...DEFAULT_TEMPLATE_SETTINGS },
    INWARD: { ...DEFAULT_TEMPLATE_SETTINGS },
    INVOICE: { ...DEFAULT_TEMPLATE_SETTINGS },
    QUOTATION: { ...DEFAULT_TEMPLATE_SETTINGS },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const settings = docSettingsMap[previewDocType];

  useEffect(() => {
    setLoading(true);
    apiRequest('/companies/current')
      .then((res) => {
        const comp = res.company || res;
        setCompany(comp);
        setDocSettingsMap({
          DC: resolveTemplateSettings(comp?.templateSettings, 'DC'),
          INWARD: resolveTemplateSettings(comp?.templateSettings, 'INWARD'),
          INVOICE: resolveTemplateSettings(comp?.templateSettings, 'INVOICE'),
          QUOTATION: resolveTemplateSettings(comp?.templateSettings, 'QUOTATION'),
        });
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load template settings');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('/companies/current', {
        method: 'PUT',
        body: JSON.stringify({
          templateSettings: {
            ...docSettingsMap.DC,
            documents: docSettingsMap,
          },
        }),
      });
      if (typeof refreshCompanies === 'function') {
        await refreshCompanies();
      }
      toast.success('Template settings saved for all document types!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save template settings');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDocSettingsMap((prev) => ({
      ...prev,
      [previewDocType]: { ...DEFAULT_TEMPLATE_SETTINGS },
    }));
    toast.info(`Reset ${previewDocType} template to default. Click Save to apply.`);
  };

  const handleApplyPreset = (preset: DocumentTemplatePreset) => {
    setDocSettingsMap((prev) => ({
      ...prev,
      [previewDocType]: { ...preset.settings },
    }));
    toast.info(`Applied "${preset.name}" to ${previewDocType}. Click Save to persist.`);
  };

  const handleApplyToAllDocuments = () => {
    const current = { ...docSettingsMap[previewDocType] };
    setDocSettingsMap({
      DC: { ...current },
      INWARD: { ...current },
      INVOICE: { ...current },
      QUOTATION: { ...current },
    });
    toast.info(`Copied ${previewDocType} layout to all 4 document types. Click Save to persist.`);
  };

  const update = <K extends keyof PrintTemplateSettings>(key: K, value: PrintTemplateSettings[K]) => {
    setDocSettingsMap((prev) => ({
      ...prev,
      [previewDocType]: {
        ...prev[previewDocType],
        [key]: value,
      },
    }));
  };

  const sampleItems = [
    { name: 'Cuplock Horizontal (2.00 Mtr.)', size: '2.00m', qty: 50, uom: 'Nos', remarks: 'Bundled' },
    { name: 'Cuplock Vertical (3.00 Mtr.)', size: '3.00m', qty: 40, uom: 'Nos', remarks: '' },
    { name: 'Swivel Coupler', size: 'Standard', qty: 20, uom: 'Nos', remarks: 'Bag packed' },
  ];

  const compName = company?.legalName || activeCompany?.legalName || 'Buildrich Scaffolding';
  const compCode = company?.code?.substring(0, 2).toUpperCase() || 'BS';
  const compLogo = company?.logoUrl || company?.iconUrl;

  const companyHeaderBlock = (
    <div
      className={`p-2 leading-snug flex ${
        settings.logoPlacement === 'top'
          ? 'flex-col items-start space-y-1.5'
          : settings.logoPlacement === 'right'
          ? 'flex-row-reverse items-start justify-between gap-2.5'
          : 'items-start space-x-2.5'
      }`}
    >
      {settings.logoPlacement !== 'hidden' && (
        compLogo ? (
          <img
            src={compLogo}
            alt="Company Logo"
            style={{ height: `${settings.logoSizePx}px`, maxWidth: `${Math.round(settings.logoSizePx * 2.2)}px` }}
            className="object-contain border border-slate-300 p-0.5 bg-white shrink-0"
          />
        ) : (
          <div
            style={{ width: `${settings.logoSizePx}px`, height: `${settings.logoSizePx}px` }}
            className="border border-slate-800 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0"
          >
            {compCode}
          </div>
        )
      )}
      <div>
        <div className="font-bold" style={{ fontSize: `${settings.baseFontSizePx + 1}px` }}>
          {compName}
        </div>
        <div>{company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School,'}</div>
        <div>{company?.addressLine2 || 'Marunji Road, Marunji (Wakad),'}</div>
        <div>
          {company?.city ? `${company.city} - ${company.pincode || '411057'}` : 'Tal. Mulshi, Dist. Pune - 411057'}
        </div>
        <div>
          GSTIN/UIN: <span className="font-semibold">{company?.gstin || '27BXXPS0749B1Z0'}</span>
        </div>
        <div>
          State Name : {company?.state || 'Maharashtra'}, Code : {company?.stateCode || '27'}
        </div>
      </div>
    </div>
  );

  const leftPartyBlock = (
    <div className={`${settings.headerPlacement === 'company-left' ? 'border-r' : ''} border-slate-800 divide-y divide-slate-800`}>
      {companyHeaderBlock}
      <div className="p-2 leading-snug text-black">
        <div className="text-[10px] font-bold text-black">Consignee (Ship to)</div>
        <div className="font-bold">D S Enterprise</div>
        <div>Manipal Hospital Juhu, Mumbai</div>
        <div className="grid grid-cols-[90px_1fr]">
          <span>GSTIN/UIN</span>
          <span>: 27GEMPS4566H1ZQ</span>
        </div>
        <div className="grid grid-cols-[90px_1fr]">
          <span>State Name</span>
          <span>: Maharashtra, Code : 27</span>
        </div>
        <div className="grid grid-cols-[90px_1fr]">
          <span>Contact</span>
          <span>: Rajesh Patil • 9876543210</span>
        </div>
        <div className="grid grid-cols-[90px_1fr]">
          <span>Email ID</span>
          <span>: projects@dsenterprise.in</span>
        </div>
      </div>
      <div className="p-2 leading-snug text-black">
        <div className="text-[10px] font-bold text-black">Buyer (Bill to)</div>
        <div className="font-bold">D S Enterprise</div>
        <div>Raigad - 410218</div>
        <div className="grid grid-cols-[90px_1fr]">
          <span>GSTIN/UIN</span>
          <span>: 27GEMPS4566H1ZQ</span>
        </div>
      </div>
    </div>
  );

  const rightMetaBlock = (
    <div className={`${settings.headerPlacement === 'company-right' ? 'border-r border-black' : ''} flex flex-col text-black`}>
      <div className="grid grid-cols-2 border-b border-black">
        <div className="p-1.5 border-r border-black">
          <div className="text-[10px] font-bold text-black">Delivery Challan No.</div>
          <div className="font-normal text-black">DC/348/2026-27</div>
        </div>
        <div className="p-1.5">
          <div className="text-[10px] font-bold text-black">Dated</div>
          <div className="font-normal text-black">15-Dec-26</div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-b border-black">
        <div className="p-1.5 border-r border-black">
          <div className="text-[10px] font-bold text-black">Buyer&apos;s Order / Deal No.</div>
          <div className="font-normal text-black">PO-2026-105</div>
        </div>
        <div className="p-1.5">
          <div className="text-[10px] font-bold text-black">Dated</div>
          <div className="font-normal text-black">08-Oct-26</div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-b border-black">
        <div className="p-1.5 border-r border-black">
          <div className="text-[10px] font-bold text-black">Vehicle No.</div>
          <div className="font-normal text-black">MH03ES1438</div>
        </div>
        <div className="p-1.5">
          <div className="text-[10px] font-bold text-black">Driver Name &amp; Phone</div>
          <div className="font-normal text-black">Dinesh Gaikwad (8828221438)</div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-b border-black">
        <div className="p-1.5 border-r border-black">
          <div className="text-[10px] font-bold text-black">Dispatched through</div>
          <div className="font-normal text-black">Road Transport</div>
        </div>
        <div className="p-1.5">
          <div className="text-[10px] font-bold text-black">Destination</div>
          <div className="font-normal text-black">Manipal Hospital Juhu</div>
        </div>
      </div>
      <div className="p-1.5 flex-1 flex flex-col">
        <div className="text-[10px] font-bold text-black">Terms of Delivery</div>
        <div className="text-black mt-0.5">Returnable Scaffolding Material - Not For Sale</div>
        <div className="flex-1 flex items-center justify-center py-2">
          <span
            className="inline-block border-2 border-red-600 text-red-600 font-black uppercase tracking-widest text-[11px] px-3 py-1 rounded-xs -rotate-2 select-none"
            style={{ color: '#dc2626', borderColor: '#dc2626' }}
          >
            RETURNABLE MATERIAL
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <SlidersHorizontal className="w-5 h-5 text-slate-800" />
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight">Template Designer</h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
              Admin Only
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Customize logo size, placement, text size, table spacing, and A4 print layout for Delivery &amp; Inward Challans.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSave}
            className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Template'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-4 text-xs">
          {/* Template Presets Folder */}
          <div className="space-y-2 pb-3 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900 flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-slate-700" />
                <span>Templates ({previewDocType})</span>
              </span>
              <button
                type="button"
                onClick={handleApplyToAllDocuments}
                className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                title="Copy this document's template to DC, Inward, Invoice, and Quotation"
              >
                Apply to all docs
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DOCUMENT_TEMPLATE_PRESETS.map((preset) => {
                const isActive = settings.presetId === preset.id;
                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => handleApplyPreset(preset)}
                    title={preset.description}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-semibold text-[11px] truncate">{preset.name}</div>
                    <div className={`text-[10px] truncate mt-0.5 ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <h2 className="font-semibold text-slate-900 text-sm border-b border-slate-100 pb-2">
            Layout &amp; Typography Controls ({previewDocType})
          </h2>

          {/* Logo Size */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">Logo Size</label>
              <span className="font-mono text-slate-600">{settings.logoSizePx}px</span>
            </div>
            <input
              type="range"
              min={24}
              max={96}
              value={settings.logoSizePx}
              onChange={(e) => update('logoSizePx', Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          {/* Logo Placement */}
          <div>
            <label className="font-medium text-slate-700 block mb-1.5">Logo Placement</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['left', 'right', 'top', 'hidden'] as const).map((pos) => (
                <button
                  type="button"
                  key={pos}
                  onClick={() => update('logoPlacement', pos)}
                  className={`py-1.5 rounded border text-[11px] font-medium capitalize cursor-pointer ${
                    settings.logoPlacement === pos
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>

          {/* Header Placement */}
          <div>
            <label className="font-medium text-slate-700 block mb-1.5">Header Block Placement</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => update('headerPlacement', 'company-left')}
                className={`py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer ${
                  settings.headerPlacement === 'company-left'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Company Left / DC Right
              </button>
              <button
                type="button"
                onClick={() => update('headerPlacement', 'company-right')}
                className={`py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer ${
                  settings.headerPlacement === 'company-right'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                DC Left / Company Right
              </button>
            </div>
          </div>

          {/* Title Alignment */}
          <div>
            <label className="font-medium text-slate-700 block mb-1.5">Title Alignment</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['left', 'center', 'right'] as const).map((align) => (
                <button
                  type="button"
                  key={align}
                  onClick={() => update('titleAlignment', align)}
                  className={`py-1.5 rounded border text-[11px] font-medium capitalize cursor-pointer ${
                    settings.titleAlignment === align
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {align}
                </button>
              ))}
            </div>
          </div>

          {/* Title Text Size */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">Title Text Size</label>
              <span className="font-mono text-slate-600">{settings.titleFontSizePx}px</span>
            </div>
            <input
              type="range"
              min={11}
              max={22}
              value={settings.titleFontSizePx}
              onChange={(e) => update('titleFontSizePx', Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          {/* Body & Table Text Size */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">Body &amp; Table Text Size</label>
              <span className="font-mono text-slate-600">{settings.baseFontSizePx}px</span>
            </div>
            <input
              type="range"
              min={8}
              max={15}
              value={settings.baseFontSizePx}
              onChange={(e) => update('baseFontSizePx', Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          {/* Table Cell Spacing */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">Table Cell Spacing (Padding)</label>
              <span className="font-mono text-slate-600">{settings.tablePaddingPx}px</span>
            </div>
            <input
              type="range"
              min={2}
              max={14}
              value={settings.tablePaddingPx}
              onChange={(e) => update('tablePaddingPx', Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          {/* Table Bottom Spacer */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">Table Empty Spacer Height</label>
              <span className="font-mono text-slate-600">{settings.tableSpacerPx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={140}
              step={4}
              value={settings.tableSpacerPx}
              onChange={(e) => update('tableSpacerPx', Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          {/* Table Width & Column Sizes */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="text-[11px] font-semibold text-slate-800 uppercase tracking-wide">
              Table &amp; Column Sizes
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-medium text-slate-700">Table Width</label>
                <span className="font-mono text-slate-600">{settings.tableWidthPct}%</span>
              </div>
              <input
                type="range"
                min={75}
                max={100}
                value={settings.tableWidthPct}
                onChange={(e) => update('tableWidthPct', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-medium text-slate-700">Sl No. Column Width</label>
                <span className="font-mono text-slate-600">{settings.slColWidthPx}px</span>
              </div>
              <input
                type="range"
                min={28}
                max={75}
                value={settings.slColWidthPx}
                onChange={(e) => update('slColWidthPx', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-medium text-slate-700">Quantity Column Width</label>
                <span className="font-mono text-slate-600">{settings.qtyColWidthPx}px</span>
              </div>
              <input
                type="range"
                min={60}
                max={160}
                value={settings.qtyColWidthPx}
                onChange={(e) => update('qtyColWidthPx', Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            {settings.showRemarkColumn && (
              <div>
                <div className="flex justify-between mb-1">
                  <label className="font-medium text-slate-700">Remark Column Width</label>
                  <span className="font-mono text-slate-600">{settings.remarkColWidthPx}px</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={220}
                  value={settings.remarkColWidthPx}
                  onChange={(e) => update('remarkColWidthPx', Number(e.target.value))}
                  className="w-full accent-slate-900"
                />
              </div>
            )}
          </div>

          {/* Sheet Outer Padding */}
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">Sheet Outer Padding</label>
              <span className="font-mono text-slate-600">{settings.sheetPaddingPx}px</span>
            </div>
            <input
              type="range"
              min={4}
              max={32}
              value={settings.sheetPaddingPx}
              onChange={(e) => update('sheetPaddingPx', Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          {/* Visibility Toggles */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700 font-medium">Show Remark Column</span>
              <input
                type="checkbox"
                checked={settings.showRemarkColumn}
                onChange={(e) => update('showRemarkColumn', e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700 font-medium">Show Terms &amp; Conditions</span>
              <input
                type="checkbox"
                checked={settings.showTerms}
                onChange={(e) => update('showTerms', e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-700 font-medium">Show Computer Generated Footer</span>
              <input
                type="checkbox"
                checked={settings.showFooterNote}
                onChange={(e) => update('showFooterNote', e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
            </label>
          </div>
        </div>

        {/* Right Live A4 Preview */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-slate-100 p-4 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-slate-600">
            <div className="flex items-center space-x-1.5 bg-white p-1 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'DC', label: 'Delivery Challan' },
                  { id: 'INWARD', label: 'Inward Challan' },
                  { id: 'INVOICE', label: 'Tax Invoice' },
                  { id: 'QUOTATION', label: 'Rate Quotation' },
                ] as const
              ).map((tab) => (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => setPreviewDocType(tab.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    previewDocType === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center space-x-1 text-[11px] text-slate-500">
              <Printer className="w-3 h-3" />
              <span>Applies to all 4 document templates</span>
            </span>
          </div>

          <div
            className="bg-white text-slate-900 border border-slate-300 shadow-sm mx-auto max-w-3xl"
            style={{
              fontFamily: 'Arial, Helvetica, sans-serif',
              fontSize: `${settings.baseFontSizePx}px`,
              padding: `${settings.sheetPaddingPx}px`,
            }}
          >
            <div
              className="font-bold mb-1.5 tracking-wide"
              style={{ fontSize: `${settings.titleFontSizePx}px`, textAlign: settings.titleAlignment }}
            >
              {previewDocType === 'INWARD'
                ? 'Inward Return Challan'
                : previewDocType === 'INVOICE'
                ? 'Tax Invoice'
                : previewDocType === 'QUOTATION'
                ? 'Commercial Rental Rate Quotation'
                : 'Delivery Challan'}
            </div>

            <div className="border border-black flex-1 flex flex-col">
              <div className="grid grid-cols-2 border-b border-black shrink-0">
                {previewDocType === 'QUOTATION' ? (
                  settings.headerPlacement === 'company-left' ? (
                    <>
                      <div className="border-r border-black divide-y divide-black">
                        <div className={`p-2 leading-snug flex ${settings.logoPlacement === 'top' ? 'flex-col items-start space-y-1.5' : settings.logoPlacement === 'right' ? 'flex-row-reverse items-start justify-between gap-2.5' : 'items-start space-x-2.5'}`}>
                          {settings.logoPlacement !== 'hidden' && (
                            company?.logoUrl || company?.iconUrl ? (
                              <img src={company.logoUrl || company.iconUrl} alt="Logo" style={{ height: `${settings.logoSizePx}px`, maxWidth: `${Math.round(settings.logoSizePx * 2.2)}px` }} className="object-contain border border-slate-300 p-0.5 bg-white shrink-0" />
                            ) : (
                              <div style={{ width: `${settings.logoSizePx}px`, height: `${settings.logoSizePx}px` }} className="border border-black flex items-center justify-center font-bold text-sm shrink-0">BS</div>
                            )
                          )}
                          <div>
                            <div className="font-bold" style={{ fontSize: `${settings.baseFontSizePx + 1}px` }}>{compName}</div>
                            <div>Sr No. 31/5/1, Marunji (Wakad), Pune - 411057</div>
                            <div>GSTIN/UIN: <span className="font-semibold">27BXXPS0749B1Z0</span></div>
                          </div>
                        </div>
                        <div className="p-2 leading-snug">
                          <div className="text-[10px] text-slate-600">M/S. Client / Proponent</div>
                          <div className="font-bold">D S Enterprise</div>
                          <div>Manipal Hospital Juhu, Mumbai</div>
                          <div>Contact: 9876543210</div>
                        </div>
                      </div>
                      <div className="flex flex-col">
                        <div className="grid grid-cols-2 border-b border-black">
                          <div className="p-1.5 border-r border-black"><div className="text-[10px] text-slate-600">Quotation No.</div><div className="font-bold">QUO-26-27-0006</div></div>
                          <div className="p-1.5"><div className="text-[10px] text-slate-600">Dated</div><div className="font-bold">31/12/2026</div></div>
                        </div>
                        <div className="grid grid-cols-2 border-b border-black">
                          <div className="p-1.5 border-r border-black"><div className="text-[10px] text-slate-600">Valid Until</div><div className="font-bold text-rose-700">30/01/2027</div></div>
                          <div className="p-1.5"><div className="text-[10px] text-slate-600">Rental Tenure</div><div className="font-bold">30 Days</div></div>
                        </div>
                        <div className="grid grid-cols-2 border-b border-black">
                          <div className="p-1.5 border-r border-black"><div className="text-[10px] text-slate-600">Security Deposit</div><div className="font-bold">₹ 40,000</div></div>
                          <div className="p-1.5"><div className="text-[10px] text-slate-600">Revision</div><div className="font-bold">Rev 1</div></div>
                        </div>
                        <div className="p-1.5 flex-1"><div className="text-[10px] text-slate-600">Project Site / Delivery Address</div><div className="font-bold mt-0.5">Hinjewadi Phase 2, Pune</div></div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-col border-r border-black">
                        <div className="grid grid-cols-2 border-b border-black">
                          <div className="p-1.5 border-r border-black"><div className="text-[10px] text-slate-600">Quotation No.</div><div className="font-bold">QUO-26-27-0006</div></div>
                          <div className="p-1.5"><div className="text-[10px] text-slate-600">Dated</div><div className="font-bold">31/12/2026</div></div>
                        </div>
                        <div className="grid grid-cols-2 border-b border-black">
                          <div className="p-1.5 border-r border-black"><div className="text-[10px] text-slate-600">Valid Until</div><div className="font-bold text-rose-700">30/01/2027</div></div>
                          <div className="p-1.5"><div className="text-[10px] text-slate-600">Rental Tenure</div><div className="font-bold">30 Days</div></div>
                        </div>
                        <div className="grid grid-cols-2 border-b border-black">
                          <div className="p-1.5 border-r border-black"><div className="text-[10px] text-slate-600">Security Deposit</div><div className="font-bold">₹ 40,000</div></div>
                          <div className="p-1.5"><div className="text-[10px] text-slate-600">Revision</div><div className="font-bold">Rev 1</div></div>
                        </div>
                        <div className="p-1.5 flex-1"><div className="text-[10px] text-slate-600">Project Site / Delivery Address</div><div className="font-bold mt-0.5">Hinjewadi Phase 2, Pune</div></div>
                      </div>
                      <div className="divide-y divide-black">
                        <div className="p-2 leading-snug">
                          <div className="font-bold" style={{ fontSize: `${settings.baseFontSizePx + 1}px` }}>{compName}</div>
                          <div>Sr No. 31/5/1, Marunji (Wakad), Pune - 411057</div>
                          <div>GSTIN/UIN: <span className="font-semibold">27BXXPS0749B1Z0</span></div>
                        </div>
                        <div className="p-2 leading-snug">
                          <div className="text-[10px] text-slate-600">M/S. Client / Proponent</div>
                          <div className="font-bold">D S Enterprise</div>
                          <div>Contact: 9876543210</div>
                        </div>
                      </div>
                    </>
                  )
                ) : settings.headerPlacement === 'company-left' ? (
                  <>
                    {leftPartyBlock}
                    {rightMetaBlock}
                  </>
                ) : (
                  <>
                    {rightMetaBlock}
                    {leftPartyBlock}
                  </>
                )}
              </div>

              {previewDocType === 'QUOTATION' ? (
                <table
                  className="border-collapse mx-auto table-fixed"
                  style={{ fontSize: `${settings.baseFontSizePx}px`, width: `${settings.tableWidthPct}%` }}
                >
                  <colgroup>
                    <col style={{ width: `${settings.slColWidthPx}px` }} />
                    <col />
                    <col style={{ width: '62px' }} />
                    <col style={{ width: `${settings.qtyColWidthPx}px` }} />
                    <col style={{ width: '76px' }} />
                    <col style={{ width: '72px' }} />
                    <col style={{ width: '88px' }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-black text-center font-semibold">
                      <th className="border-r border-black" style={{ padding: `${settings.tablePaddingPx}px` }}>Sl<br />No.</th>
                      <th className="border-r border-black text-left" style={{ padding: `${settings.tablePaddingPx}px` }}>Description of<br />Goods / Materials</th>
                      <th className="border-r border-black" style={{ padding: `${settings.tablePaddingPx}px` }}>HSN/SAC</th>
                      <th className="border-r border-black" style={{ padding: `${settings.tablePaddingPx}px` }}>Qty</th>
                      <th className="border-r border-black text-right" style={{ padding: `${settings.tablePaddingPx}px` }}>Rate/Mo</th>
                      <th className="border-r border-black text-right" style={{ padding: `${settings.tablePaddingPx}px` }}>Rate/Day</th>
                      <th className="text-right" style={{ padding: `${settings.tablePaddingPx}px` }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="align-top">
                      <td className="border-r border-black text-center" style={{ padding: `${settings.tablePaddingPx}px` }}>1</td>
                      <td className="border-r border-black" style={{ padding: `${settings.tablePaddingPx}px` }}>
                        <div className="font-bold">Cuplock Vertical (2.00 Mtr.)</div>
                        <div className="italic text-[10px]">2.00m</div>
                      </td>
                      <td className="border-r border-black text-center" style={{ padding: `${settings.tablePaddingPx}px` }}>995457</td>
                      <td className="border-r border-black text-center font-bold" style={{ padding: `${settings.tablePaddingPx}px` }}>20 Nos</td>
                      <td className="border-r border-black text-right" style={{ padding: `${settings.tablePaddingPx}px` }}>100.00</td>
                      <td className="border-r border-black text-right" style={{ padding: `${settings.tablePaddingPx}px` }}>3.33</td>
                      <td className="text-right font-bold" style={{ padding: `${settings.tablePaddingPx}px` }}>2,000.00</td>
                    </tr>
                    <tr style={{ height: `${settings.tableSpacerPx}px` }}>
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td className="border-r border-black" />
                      <td />
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr style={{ backgroundColor: '#ffff00' }} className="border-t border-b border-black text-[10px] font-bold text-black italic">
                      <td colSpan={6} className="p-2 text-left leading-snug border-r border-black">
                        Total Security Amount <span className="font-black not-italic">Rs.40,000/-</span> Rent Type - Monthly (An updated Security Cheque ( <span style={{ color: '#dc2626' }}>Without Date</span> ) required as a Security deposit against material safety...)
                      </td>
                      <td className="p-2 text-right font-bold not-italic bg-white">2,000.00</td>
                    </tr>
                    <tr className="border-b border-black">
                      <td colSpan={6} className="border-r border-black text-right font-semibold" style={{ padding: `${settings.tablePaddingPx}px` }}>Estimated Total Payable (incl. GST 18%)</td>
                      <td className="text-right font-black" style={{ padding: `${settings.tablePaddingPx}px` }}>₹ 2,360.00</td>
                    </tr>
                  </tfoot>
                </table>
              ) : (
              <>
              <table
                className="border-collapse mx-auto shrink-0"
                style={{ fontSize: `${settings.baseFontSizePx}px`, width: `${settings.tableWidthPct}%` }}
              >
                <thead>
                  <tr className="border-b border-black text-center font-normal">
                    <th
                      className="border-r border-black"
                      style={{ padding: `${settings.tablePaddingPx}px`, width: `${settings.slColWidthPx}px` }}
                    >
                      Sl No.
                    </th>
                    <th className="border-r border-black text-left" style={{ padding: `${settings.tablePaddingPx}px` }}>
                      Description of Goods / Materials
                    </th>
                    <th
                      className={`${settings.showRemarkColumn ? 'border-r border-black' : ''} text-right`}
                      style={{ padding: `${settings.tablePaddingPx}px`, width: `${settings.qtyColWidthPx}px` }}
                    >
                      Quantity
                    </th>
                    {settings.showRemarkColumn && (
                      <th
                        className="text-left"
                        style={{ padding: `${settings.tablePaddingPx}px`, width: `${settings.remarkColWidthPx}px` }}
                      >
                        Remark
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sampleItems.map((it, idx) => (
                    <tr key={idx} className="align-top">
                      <td className="border-r border-black text-center" style={{ padding: `${settings.tablePaddingPx}px` }}>
                        {idx + 1}
                      </td>
                      <td className="border-r border-black" style={{ padding: `${settings.tablePaddingPx}px` }}>
                        <div className="font-bold">{it.name}</div>
                        <div className="italic text-[10px]">{it.size}</div>
                      </td>
                      <td
                        className={`${settings.showRemarkColumn ? 'border-r border-black' : ''} text-right font-bold`}
                        style={{ padding: `${settings.tablePaddingPx}px` }}
                      >
                        {it.qty} {it.uom}
                      </td>
                      {settings.showRemarkColumn && (
                        <td className="text-left text-[10px]" style={{ padding: `${settings.tablePaddingPx}px` }}>
                          {it.remarks}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div
                className="flex-1 flex mx-auto"
                style={{ width: `${settings.tableWidthPct}%`, minHeight: `${settings.tableSpacerPx}px` }}
              >
                <div className="border-r border-black shrink-0" style={{ width: `${settings.slColWidthPx}px` }} />
                <div className="border-r border-black flex-1" />
                <div
                  className={`${settings.showRemarkColumn ? 'border-r border-black' : ''} shrink-0`}
                  style={{ width: `${settings.qtyColWidthPx}px` }}
                />
                {settings.showRemarkColumn && (
                  <div className="shrink-0" style={{ width: `${settings.remarkColWidthPx}px` }} />
                )}
              </div>

              <table
                className="border-collapse mx-auto shrink-0"
                style={{ fontSize: `${settings.baseFontSizePx}px`, width: `${settings.tableWidthPct}%` }}
              >
                <tbody>
                  <tr className="border-t border-b border-black font-bold">
                    <td className="border-r border-black" style={{ padding: `${settings.tablePaddingPx}px`, width: `${settings.slColWidthPx}px` }} />
                    <td className="border-r border-black text-right font-normal" style={{ padding: `${settings.tablePaddingPx}px` }}>
                      Total
                    </td>
                    <td
                      className={`${settings.showRemarkColumn ? 'border-r border-black' : ''} text-right`}
                      style={{ padding: `${settings.tablePaddingPx}px`, width: `${settings.qtyColWidthPx}px` }}
                    >
                      110 Nos
                    </td>
                    {settings.showRemarkColumn && (
                      <td className="text-center text-[10px] font-bold" style={{ padding: `${settings.tablePaddingPx}px`, width: `${settings.remarkColWidthPx}px` }}>
                        RETURNABLE MATERIAL
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
              </>
              )}

              {settings.showTerms && (
                <div className="p-2 border-b border-black text-[10px] shrink-0">
                  <div className="underline mb-0.5 font-semibold">Terms &amp; Conditions</div>
                  <ol className="list-decimal pl-4 space-y-0.5">
                    <li>If any scaffolding material is found damaged/scrap/lost, client has to pay replacement value.</li>
                    <li>Material should not be shifted from one site to another without permission.</li>
                    <li>Transportation (both side), loading, unloading, and installation in client scope.</li>
                  </ol>
                </div>
              )}

              <div className="grid grid-cols-2">
                <div className="p-2 border-r border-slate-800 text-[10px] space-y-3">
                  <div>Name of Receiver: __________________________</div>
                  <div>Contact No: _______________________________</div>
                  <div>Receiver Sign &amp; Seal: _______________________</div>
                </div>
                <div className="p-2 flex flex-col justify-between min-h-[75px]">
                  <div className="font-bold text-[10px] text-right">for {compName}</div>
                  <div className="flex items-end justify-between text-[10px] mt-8 gap-2">
                    <div className="text-left">
                      <span className="font-semibold">Prepared By:</span> Somnath Storekeeper
                    </div>
                    <div className="text-right">
                      {previewDocType === 'QUOTATION' ? 'Authorized Rental Officer' : 'Authorised Signatory'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {settings.showFooterNote && (
              <div className="text-center text-[10px] text-slate-700 mt-1.5">
                {previewDocType === 'INWARD'
                  ? 'This is a Computer Generated Inward Return Challan'
                  : previewDocType === 'INVOICE'
                  ? 'This is a Computer Generated Invoice'
                  : previewDocType === 'QUOTATION'
                  ? 'This is a Computer Generated Rate Quotation'
                  : 'This is a Computer Generated Delivery Challan'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
