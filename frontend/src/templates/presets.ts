import type { PrintTemplateSettings } from '../lib/templateSettings';

export type DocumentTemplateKey = 'DC' | 'INWARD' | 'INVOICE' | 'QUOTATION';

export interface DocumentTemplatePreset {
  id: string;
  name: string;
  description: string;
  settings: PrintTemplateSettings;
}

export const DOCUMENT_TEMPLATE_PRESETS: DocumentTemplatePreset[] = [
  {
    id: 'tally-classic',
    name: 'Tally Classic A4',
    description: 'Traditional Tally ERP bordered grid with balanced spacing and left logo',
    settings: {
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
    },
  },
  {
    id: 'compact-a4',
    name: 'Compact Single-Page',
    description: 'Tight cell padding and smaller spacer to fit maximum items on one A4 sheet',
    settings: {
      presetId: 'compact-a4',
      logoSizePx: 38,
      logoPlacement: 'left',
      headerPlacement: 'company-left',
      titleAlignment: 'center',
      titleFontSizePx: 13,
      baseFontSizePx: 10,
      tablePaddingPx: 4,
      tableSpacerPx: 12,
      tableWidthPct: 100,
      slColWidthPx: 34,
      qtyColWidthPx: 84,
      remarkColWidthPx: 120,
      sheetPaddingPx: 10,
      showRemarkColumn: true,
      showTerms: true,
      showFooterNote: true,
    },
  },
  {
    id: 'modern-executive',
    name: 'Modern Executive',
    description: 'Prominent logo, larger headings, and generous table breathing room',
    settings: {
      presetId: 'modern-executive',
      logoSizePx: 64,
      logoPlacement: 'top',
      headerPlacement: 'company-left',
      titleAlignment: 'left',
      titleFontSizePx: 16,
      baseFontSizePx: 12,
      tablePaddingPx: 8,
      tableSpacerPx: 48,
      tableWidthPct: 100,
      slColWidthPx: 44,
      qtyColWidthPx: 110,
      remarkColWidthPx: 160,
      sheetPaddingPx: 22,
      showRemarkColumn: true,
      showTerms: true,
      showFooterNote: true,
    },
  },
  {
    id: 'minimalist-clean',
    name: 'Minimalist Letterhead',
    description: 'Clean text-only layout without logo or footer note for pre-printed stationery',
    settings: {
      presetId: 'minimalist-clean',
      logoSizePx: 40,
      logoPlacement: 'hidden',
      headerPlacement: 'company-left',
      titleAlignment: 'right',
      titleFontSizePx: 14,
      baseFontSizePx: 10,
      tablePaddingPx: 5,
      tableSpacerPx: 24,
      tableWidthPct: 100,
      slColWidthPx: 36,
      qtyColWidthPx: 90,
      remarkColWidthPx: 130,
      sheetPaddingPx: 18,
      showRemarkColumn: true,
      showTerms: false,
      showFooterNote: false,
    },
  },
];
