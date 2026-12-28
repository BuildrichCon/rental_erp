const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Formats a Date or ISO timestamp as DD/MM/YYYY in UTC to prevent +1 day drift in IST. */
export function formatInvoiceDateUtc(value?: string | Date | null): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function toUtcDayStartMs(value?: string | Date | null): number | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function parseDmyToUtcMs(dmy: string): number | null {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(dmy.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

function formatMsDmyUtc(ms: number): string {
  return formatInvoiceDateUtc(new Date(ms));
}

/** Inclusive calendar-day count between two UTC day timestamps. */
export function calculatePeriodDays(startMs: number | null, endMs: number | null): number | null {
  if (startMs === null || endMs === null) return null;
  if (endMs < startMs) return null;
  return Math.max(1, Math.round((endMs - startMs) / DAY_MS) + 1);
}

/** Extracts DC challan number(s) from item, item notes, invoice notes, or linked deal delivery challans. */
export function resolveInvoiceChallanNumbers(item: any, invoice: any): string[] {
  const splitList = (raw: string) =>
    Array.from(
      new Set(
        raw
          .split(/,\s*/)
          .map((s) => s.trim())
          .filter((s) => Boolean(s) && s !== '-' && s !== '—')
      )
    );

  if (item?.challanNumber) return splitList(String(item.challanNumber));
  if (item?.challanNo) return splitList(String(item.challanNo));

  const itemNotes = String(item?.rentalPeriodNotes || '');
  const itemMatch = /(?:Combined DCs|Included Delivery Challans|DC Ref|Challan No\.?|Challan|DCs?)\s*:\s*([^|.\n]+)/i.exec(itemNotes);
  if (itemMatch?.[1]?.trim()) {
    const list = splitList(itemMatch[1]);
    if (list.length > 0) return list;
  }

  const invNotes = String(invoice?.customerNotes || '');
  const invMatch = /(?:Combined DCs|Included Delivery Challans|DC Ref|Challan No\.?|Challan|DCs?)\s*:\s*([^|.\n]+)/i.exec(invNotes);
  if (invMatch?.[1]?.trim()) {
    const list = splitList(invMatch[1]);
    if (list.length > 0) return list;
  }

  const dealDcs: any[] = Array.isArray(invoice?.deal?.deliveryChallans) ? invoice.deal.deliveryChallans : [];

  // Match the specific DC(s) that dispatched this line item's material when items are available
  if (item?.materialId && dealDcs.some((dc) => Array.isArray(dc?.items))) {
    const matched = Array.from(
      new Set(
        dealDcs
          .filter((dc) => Array.isArray(dc?.items) && dc.items.some((di: any) => di?.materialId === item.materialId && Number(di?.quantity || 0) > 0))
          .map((dc) => String(dc?.challanNumber || '').trim())
          .filter(Boolean)
      )
    );
    if (matched.length > 0) return matched;
  }

  return Array.from(
    new Set(
      dealDcs
        .map((dc) => String(dc?.challanNumber || '').trim())
        .filter(Boolean)
    )
  );
}

export function resolveInvoiceChallanNo(item: any, invoice: any): string {
  const list = resolveInvoiceChallanNumbers(item, invoice);
  return list.length > 0 ? list.join(', ') : '-';
}

/**
 * Resolves a line item's billing period (fromDate -> toDate) and computes exact
 * inclusive rental days directly from that period.
 * Handles historical IST-shifted notes (e.g., 31/10/2026 23:59Z stored as "01/11/2026").
 */
export function resolveInvoiceItemPeriod(
  item: any,
  invoice: any
): { fromDate: string; toDate: string; days: number | null } {
  const itemNotes = String(item?.rentalPeriodNotes || '');
  const invNotes = String(invoice?.customerNotes || '');

  // Shortfall / damage replacement items do not have a rental period
  if (
    (/\[SHORTFALL_/i.test(invNotes) || /shortfall|missing\s+qty|damage\s+replacement/i.test(itemNotes)) &&
    !/rental period|rent from/i.test(itemNotes)
  ) {
    return { fromDate: '', toDate: '', days: null };
  }

  const invStartMs = toUtcDayStartMs(invoice?.billingPeriodStart ?? invoice?.billingStartDate);
  const invEndMs = toUtcDayStartMs(invoice?.billingPeriodEnd ?? invoice?.billingEndDate);

  let startMs: number | null = invStartMs;
  let endMs: number | null = invEndMs;

  const rangeMatch = /(\d{1,2}[/-]\d{1,2}[/-]\d{4})\s*(?:to|-|–)\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i.exec(itemNotes);
  if (rangeMatch) {
    const parsedStart = parseDmyToUtcMs(rangeMatch[1]);
    const parsedEnd = parseDmyToUtcMs(rangeMatch[2]);
    if (parsedStart !== null && parsedEnd !== null) {
      // Avoid IST +1 day shift baked into older rentalPeriodNotes when invoice UTC end is 1 day earlier
      const isIstShiftedEnd =
        invStartMs !== null &&
        invEndMs !== null &&
        parsedStart === invStartMs &&
        parsedEnd - invEndMs === DAY_MS;

      startMs = isIstShiftedEnd ? invStartMs : parsedStart;
      endMs = isIstShiftedEnd ? invEndMs : parsedEnd;
    }
  }

  if (startMs === null || endMs === null) {
    const fallbackDays =
      item?.daysBilled ??
      (itemNotes.match(/(\d+)\s*Days?/i)?.[1] ? Number(itemNotes.match(/(\d+)\s*Days?/i)?.[1]) : null) ??
      (invoice?.rentalDays ? Number(invoice.rentalDays) : null);
    return { fromDate: '', toDate: '', days: fallbackDays };
  }

  const days = calculatePeriodDays(startMs, endMs);
  return {
    fromDate: formatMsDmyUtc(startMs),
    toDate: formatMsDmyUtc(endMs),
    days,
  };
}
