export interface GstCalculation {
  taxableAmount: number;
  isInterState: boolean;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTaxAmount: number;
  roundOff: number;
  totalAmount: number;
}

export function calculateGst(
  taxableAmount: number,
  supplierStateCode: string,
  buyerStateCode: string,
  gstRatePercent: number = 18
): GstCalculation {
  const isInterState = supplierStateCode !== buyerStateCode;
  const taxable = Math.round(taxableAmount * 100) / 100;

  let cgstRate = 0;
  let cgstAmount = 0;
  let sgstRate = 0;
  let sgstAmount = 0;
  let igstRate = 0;
  let igstAmount = 0;

  if (isInterState) {
    igstRate = gstRatePercent;
    igstAmount = Math.round(((taxable * igstRate) / 100) * 100) / 100;
  } else {
    cgstRate = gstRatePercent / 2;
    sgstRate = gstRatePercent / 2;
    cgstAmount = Math.round(((taxable * cgstRate) / 100) * 100) / 100;
    sgstAmount = Math.round(((taxable * sgstRate) / 100) * 100) / 100;
  }

  const totalTaxAmount = Math.round((cgstAmount + sgstAmount + igstAmount) * 100) / 100;
  const exactTotal = taxable + totalTaxAmount;
  const roundedTotal = Math.round(exactTotal);
  const roundOff = Math.round((roundedTotal - exactTotal) * 100) / 100;

  return {
    taxableAmount: taxable,
    isInterState,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    igstRate,
    igstAmount,
    totalTaxAmount,
    roundOff,
    totalAmount: roundedTotal,
  };
}

const singleDigits = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const teens = [
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function convertTwoDigits(num: number): string {
  if (num === 0) return '';
  if (num < 10) return singleDigits[num];
  if (num < 20) return teens[num - 10];
  const ten = Math.floor(num / 10);
  const unit = num % 10;
  return tens[ten] + (unit !== 0 ? ' ' + singleDigits[unit] : '');
}

function convertThreeDigits(num: number): string {
  const hundred = Math.floor(num / 100);
  const rest = num % 100;
  let str = '';
  if (hundred > 0) {
    str += singleDigits[hundred] + ' Hundred';
  }
  if (rest > 0) {
    if (str !== '') str += ' ';
    str += convertTwoDigits(rest);
  }
  return str;
}

export function numberToIndianWords(amount: number): string {
  if (amount === 0) return 'INR Zero Only';

  const isNegative = amount < 0;
  let absAmount = Math.abs(amount);

  const rupees = Math.floor(absAmount);
  const paise = Math.round((absAmount - rupees) * 100);

  let rupeesPart = '';

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const remaining = rupees % 1000;

  if (crore > 0) rupeesPart += convertTwoDigits(crore) + ' Crore ';
  if (lakh > 0) rupeesPart += convertTwoDigits(lakh) + ' Lakh ';
  if (thousand > 0) rupeesPart += convertTwoDigits(thousand) + ' Thousand ';
  if (remaining > 0) rupeesPart += convertThreeDigits(remaining);

  rupeesPart = rupeesPart.trim();
  if (!rupeesPart) rupeesPart = 'Zero';

  let result = `INR ${rupeesPart}`;
  if (paise > 0) {
    result += ` and ${convertTwoDigits(paise)} Paise`;
  }
  result += ' Only';

  return isNegative ? `Minus ${result}` : result;
}

