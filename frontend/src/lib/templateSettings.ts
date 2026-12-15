import type { DocumentTemplateKey } from '../templates';

export interface PrintTemplateSettings {
  presetId?: string;
  logoSizePx: number;
  logoPlacement: 'left' | 'right' | 'top' | 'hidden';
  headerPlacement: 'company-left' | 'company-right';
  titleAlignment: 'center' | 'left' | 'right';
  titleFontSizePx: number;
  baseFontSizePx: number;
  tablePaddingPx: number;
  tableSpacerPx: number;
  tableWidthPct: number;
  slColWidthPx: number;
  qtyColWidthPx: number;
  remarkColWidthPx: number;
  sheetPaddingPx: number;
  showRemarkColumn: boolean;
  showTerms: boolean;
  showFooterNote: boolean;
}

export interface CompanyTemplateConfig extends Partial<PrintTemplateSettings> {
  documents?: Partial<Record<DocumentTemplateKey, Partial<PrintTemplateSettings>>>;
}

export const DEFAULT_TEMPLATE_SETTINGS: PrintTemplateSettings = {
  presetId: 'tally-classic',
  logoSizePx: 48,
  logoPlacement: 'left',
  headerPlacement: 'company-left',
  titleAlignment: 'center',
  titleFontSizePx: 14,
  baseFontSizePx: 11,
  tablePaddingPx: 6,
  tableSpacerPx: 36,
  tableWidthPct: 100,
  slColWidthPx: 40,
  qtyColWidthPx: 96,
  remarkColWidthPx: 144,
  sheetPaddingPx: 16,
  showRemarkColumn: true,
  showTerms: true,
  showFooterNote: true,
};

export function resolveTemplateSettings(
  raw?: CompanyTemplateConfig | Partial<PrintTemplateSettings> | null,
  docType?: DocumentTemplateKey
): PrintTemplateSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TEMPLATE_SETTINGS };
  const { documents, ...baseFlat } = raw as CompanyTemplateConfig;
  const docOverride = docType && documents?.[docType] ? documents[docType] : undefined;
  return {
    ...DEFAULT_TEMPLATE_SETTINGS,
    ...baseFlat,
    ...(docOverride || {}),
  };
}
