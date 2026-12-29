/**
 * Form and Data Validators matching the CRM Design System
 * (Reference: D:\CRM_constuction\CodingEra-CRM\Frontend\src\app\shared\validators\crm-validators.ts & gstin.util.ts)
 */

/** Indian GSTIN format (15 characters: 2 state digits, 10 PAN chars, 1 entity num/char, 'Z', 1 check digit) */
export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const GSTIN_ERROR_MESSAGE = 'Please enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5)';
export const GSTIN_MAX_LENGTH = 15;

/** Indian PAN format (10 alphanumeric characters: 5 letters, 4 numbers, 1 letter) */
export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const PAN_ERROR_MESSAGE = 'Please enter a valid 10-character PAN (e.g. ABCDE1234F)';
export const PAN_MAX_LENGTH = 10;

/** Indian 6-digit Pincode */
export const PINCODE_PATTERN = /^[1-9][0-9]{5}$/;
export const PINCODE_ERROR_MESSAGE = 'Please enter a valid 6-digit postal pincode';

/** Indian 10-digit mobile phone pattern */
export const MOBILE_10_PATTERN = /^[6-9]\d{9}$/;
export const MOBILE_ERROR_MESSAGE = 'Please enter a valid 10-digit Indian mobile number';

/** Standard email pattern */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const EMAIL_ERROR_MESSAGE = 'Please enter a valid email address';

/** Indian vehicle registration pattern (e.g. MH-12-RN-4589 or MH12RN4589) */
export const VEHICLE_NO_PATTERN = /^[A-Z]{2}[-\s]?[0-9]{1,2}[-\s]?[A-Z]{1,3}[-\s]?[0-9]{4}$/i;
export const VEHICLE_ERROR_MESSAGE = 'Please enter a valid vehicle number (e.g. MH-12-RN-4589)';

export const ERROR_MESSAGES = {
  INVALID_GSTIN: GSTIN_ERROR_MESSAGE,
  INVALID_PAN: PAN_ERROR_MESSAGE,
  INVALID_PINCODE: PINCODE_ERROR_MESSAGE,
  INVALID_MOBILE: MOBILE_ERROR_MESSAGE,
  INVALID_EMAIL: EMAIL_ERROR_MESSAGE,
  INVALID_VEHICLE: VEHICLE_ERROR_MESSAGE,
};

/** Trim surrounding whitespace, strip internal spaces, uppercase */
export function normalizeGstin(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

/** Validate GSTIN format (empty is valid if optional, otherwise format must match) */
export function isValidGstin(value: string | null | undefined, required = false): boolean {
  const normalized = normalizeGstin(value);
  if (!normalized) return !required;
  return GSTIN_PATTERN.test(normalized);
}

/** Normalize PAN */
export function normalizePan(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

/** Validate PAN format */
export function isValidPan(value: string | null | undefined, required = false): boolean {
  const normalized = normalizePan(value);
  if (!normalized) return !required;
  return PAN_PATTERN.test(normalized);
}

/** Validate 6-digit Pincode */
export function isValidPincode(value: string | null | undefined, required = false): boolean {
  const clean = String(value ?? '').trim().replace(/\D/g, '');
  if (!clean) return !required;
  return PINCODE_PATTERN.test(clean);
}

/** Strip spaces/dashes/country code (+91 or leading 0) and keep up to 10 digits */
export function sanitizeMobileInput(value: string | null | undefined): string {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

/** Validate 10-digit Indian mobile number */
export function isValidMobile(value: string | null | undefined, required = false): boolean {
  const num = sanitizeMobileInput(value);
  if (!num) return !required;
  return MOBILE_10_PATTERN.test(num) || /^\d{10}$/.test(num);
}

/** Validate Email format */
export function isValidEmail(value: string | null | undefined, required = false): boolean {
  const clean = String(value ?? '').trim();
  if (!clean) return !required;
  return EMAIL_PATTERN.test(clean);
}

/** Validate Vehicle number */
export function isValidVehicleNo(value: string | null | undefined, required = false): boolean {
  const clean = String(value ?? '').trim().toUpperCase();
  if (!clean) return !required;
  return VEHICLE_NO_PATTERN.test(clean) || clean.length >= 6;
}

/** Validate positive number */
export function isPositiveNumber(value: number | string | null | undefined, allowZero = false): boolean {
  if (value === null || value === undefined || value === '') return false;
  const num = Number(value);
  if (isNaN(num)) return false;
  return allowZero ? num >= 0 : num > 0;
}

/** Local calendar date as YYYY-MM-DD */
export function todayIsoDateLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
