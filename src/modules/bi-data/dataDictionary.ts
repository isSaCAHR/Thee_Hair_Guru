/**
 * STRICT DATA DICTIONARY FOR MASTER GOOGLE SPREADSHEET
 * Spreadsheet ID: 1aJsMMjtR57Q58l9BSkJOoK-xFOIwGcGSiV9YhhRFJk4
 * Worksheets:
 *   1. Income_Data
 *   2. Expesence_Data
 *
 * Every column header below matches the official workbook verbatim.
 * Do NOT invent columns or substitute unrelated fields.
 */

export const MASTER_SPREADSHEET_ID = '1aJsMMjtR57Q58l9BSkJOoK-xFOIwGcGSiV9YhhRFJk4';
export const INCOME_WORKSHEET_NAME = 'Income_Data' as const;
export const EXPENSE_WORKSHEET_NAME = 'Expesence_Data' as const;

export const INCOME_COLUMNS = {
  // A. Record identification
  SUBMISSION_ID: 'Submission ID',
  RESPONDENT_ID: 'Respondent ID',
  SUBMITTED_AT: 'Submitted at',

  // B. Transaction date (NEVER substitute Submitted at)
  DATE_PAYMENT_RECEIVED: 'Date Payment Was Received',

  // C. Business classification
  BUSINESS_ACTIVITY: 'Business Activity',

  // D. Customer information
  CUSTOMER_NAME: 'Customer Name',
  CUSTOMER_PHONE: 'Customer Phone Number',
  CUSTOMER_TYPE: 'Customer Type',

  // E. Service and product classification
  SERVICES_PRIMARY: 'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION?',
  IND_HAIR_BRAIDING:
    'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION? (Hair Braiding)',
  IND_HAIR_WASHING:
    'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION? (Hair Washing Only)',
  IND_HAIR_TREATMENT:
    'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION? (Hair Treatment or Relaxing)',
  IND_HAIR_PRODUCTS:
    'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION? (Hair Products Sale)',
  IND_HAIR_ACCESSORIES:
    'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION? (Hair Accessories Sale)',
  IND_OTHER_SALON:
    'WHAT SERVICES OR PRODUCTS ARE INCLUDED IN THIS TRANSACTION? (Other Salon Service)',

  // Additional service details
  HAIRSTYLE_OR_BRAID_TYPE: 'Hairstyle or Braid Type',
  SERVICE_LOCATION: 'Service Location (Braiding/Washing/Treatment/Other)',
  TREATMENT_OR_SERVICE_DETAILS: 'Treatment or Service Details',
  PRODUCT_ACCESSORY_NAME: 'Product/Accessory Name',
  QUANTITY_SOLD: 'Quantity Sold',

  // F. Financial information
  AMOUNT_RECEIVED_RWF: 'Amount Received (RWF)',
  PAYMENT_METHOD: 'Payment Method',
  PAYMENT_TYPE: 'Payment Type',
  WHO_RECEIVED_PAYMENT: 'Who Received the Payment?',

  // G. Other
  ADDITIONAL_NOTES: 'Additional Notes',
  STUDENT_NAME: 'Student Name',
} as const;

export const EXPENSE_COLUMNS = {
  // A. Record identification
  SUBMISSION_ID: 'Submission ID',
  RESPONDENT_ID: 'Respondent ID',
  SUBMITTED_AT: 'Submitted at',

  // B. Transaction date (NEVER substitute Submitted at)
  DATE_OF_EXPENSE: 'Date of Expense',

  // C. Expense classification
  EXPENSE_TYPE: 'EXPENSE TYPE?',
  /** Verbatim header in workbook includes a leading space! */
  FIXED_EXPENSE_CATEGORY: ' Fixed Expense Category',
  WHAT_EXACTLY_PAID_FOR: 'What exactly was paid for?',
  OTHER_EXPENSE_CATEGORY: 'Select the Expense Category',
  WHAT_EXACTLY_PURCHASED: 'What exactly was purchased or paid for?',
  PRODUCTS_OR_ACCESSORIES_PURCHASED: 'What products or accessories were purchased?',
  QUANTITY_PURCHASED: 'Quantity purchased',

  // D. Staff allowances
  ALLOWANCE_PURPOSE: 'What is the allowance for?',
  ALLOWANCE_RECIPIENT: 'Who received the allowance?',

  // E. Business allocation
  BUSINESS_DEPARTMENT: 'Which part of the business does this expense relate to?',

  // F. Financial information
  AMOUNT_PAID_RWF: 'Amount Paid (RWF)',
  PAYMENT_METHOD: 'How was the payment made?',
  PAID_BY: 'Who made the payment?',
  RECIPIENT: 'Who received the money?',
  ADDITIONAL_NOTES: 'Additional Notes',
} as const;

export const CANONICAL_VALUES = {
  BUSINESS_ACTIVITY_SALON: 'Salon Work',
  BUSINESS_ACTIVITY_SCHOOL: 'School Work',
  CUSTOMER_TYPE_NEW: 'New Customer',
  CUSTOMER_TYPE_REPEAT: 'Repeat Customer',
  SERVICE_LOCATION_HOME: "At the Customer's Home",
  SERVICE_LOCATION_SALON: 'At the Salon',
  EXPENSE_TYPE_STAFF_ALLOWANCE: 'Staff Allowance',
} as const;

/**
 * Strictly reads a column from rawFields:
 * 1. Exact verbatim key match first (crucial for " Fixed Expense Category" with leading space).
 * 2. Case-insensitive trimmed exact match ONLY (never fuzzy substring matching).
 */
export function getExactField(
  rawFields: Record<string, unknown>,
  exactHeader: string
): string {
  if (Object.prototype.hasOwnProperty.call(rawFields, exactHeader)) {
    const val = rawFields[exactHeader];
    return val === null || val === undefined ? '' : String(val).trim();
  }

  const normalizedTarget = exactHeader.trim().toLowerCase();
  for (const [key, value] of Object.entries(rawFields)) {
    if (key.trim().toLowerCase() === normalizedTarget) {
      return value === null || value === undefined ? '' : String(value).trim();
    }
  }
  return '';
}

/**
 * Reads a raw cell value without converting booleans prematurely, supporting
 * both native boolean values and spreadsheet string representations ("TRUE", "FALSE").
 */
export function getExactBooleanIndicator(
  rawFields: Record<string, unknown>,
  exactHeader: string
): boolean {
  let raw: unknown;
  if (Object.prototype.hasOwnProperty.call(rawFields, exactHeader)) {
    raw = rawFields[exactHeader];
  } else {
    const normalizedTarget = exactHeader.trim().toLowerCase();
    for (const [key, value] of Object.entries(rawFields)) {
      if (key.trim().toLowerCase() === normalizedTarget) {
        raw = value;
        break;
      }
    }
  }

  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    return cleaned === 'true' || cleaned === 'yes' || cleaned === '1' || cleaned === 'checked';
  }
  return false;
}

/**
 * Parses an RWF monetary value strictly.
 * Blank or missing cells return `null` (NEVER silently substituted with 0).
 */
export function parseStrictRwfAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
  }

  const trimmed = String(raw).trim();
  if (trimmed === '') return null;

  let working = trimmed;
  let isNegative = false;

  if (/^\(.*\)$/.test(working)) {
    isNegative = true;
    working = working.slice(1, -1).trim();
  }

  working = working.replace(/\b(RWF|FRW|RF)\b/gi, '').trim();

  if (working.startsWith('-')) {
    isNegative = true;
    working = working.slice(1).trim();
  } else if (working.startsWith('+')) {
    working = working.slice(1).trim();
  }

  working = working.replace(/[\s\u00A0\u202F]/g, '');
  if (working === '' || !/^[\d.,]+$/.test(working)) return null;

  if (working.includes(',') && working.includes('.')) {
    if (working.lastIndexOf(',') > working.lastIndexOf('.')) {
      working = working.replace(/\./g, '').replace(',', '.');
    } else {
      working = working.replace(/,/g, '');
    }
  } else if (working.includes(',')) {
    const parts = working.split(',');
    if (parts.length > 2 || parts[parts.length - 1].length === 3) {
      working = working.replace(/,/g, '');
    } else {
      working = working.replace(',', '.');
    }
  } else if (working.includes('.')) {
    const parts = working.split('.');
    if (parts.length > 2) {
      working = working.replace(/\./g, '');
    }
  }

  const num = Number(working);
  if (!Number.isFinite(num)) return null;
  const finalValue = isNegative ? -num : num;
  return Math.round(finalValue * 100) / 100;
}

/**
 * Parses a numeric quantity strictly. Blank returns `null`.
 */
export function parseStrictQuantity(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  const trimmed = String(raw).trim().replace(/,/g, '');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Strictly parses a transaction date string into YYYY-MM-DD.
 * Blank or unparseable values return `null` (NEVER falls back to Submitted at).
 */
export function parseStrictTransactionDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (trimmed === '') return null;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const validate = (y: number, m: number, d: number): string | null => {
    if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      Number.isNaN(dt.getTime()) ||
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      return null;
    }
    return `${y}-${pad2(m)}-${pad2(d)}`;
  };

  // YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const iso = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    return validate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  // DD/MM/YYYY (Rwanda standard) or MM/DD/YYYY when second > 12
  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s].*)?$/);
  if (dmy) {
    const p1 = Number(dmy[1]);
    const p2 = Number(dmy[2]);
    const year = Number(dmy[3]);
    const day = p2 > 12 && p1 <= 12 ? p2 : p1;
    const month = p2 > 12 && p1 <= 12 ? p1 : p2;
    return validate(year, month, day);
  }

  // Google Sheets numeric serial date
  if (/^\d{5}(?:\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial >= 32874 && serial <= 73050) {
      const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 86400 * 1000));
      if (!Number.isNaN(dt.getTime())) {
        return dt.toISOString().slice(0, 10);
      }
    }
  }

  // Named month strings e.g. "14 Mar 2026"
  if (/[a-zA-Z]{3}/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (!Number.isNaN(ms)) {
      const dt = new Date(ms);
      const y = dt.getUTCFullYear();
      if (y >= 1990 && y <= 2100) {
        return dt.toISOString().slice(0, 10);
      }
    }
  }

  return null;
}

/**
 * Normalizes text for grouping: trims leading/trailing whitespace, collapses repeated
 * internal whitespace, and produces a case-insensitive key without merging distinct categories.
 */
export function normalizeGroupingKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function cleanDisplayText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function equalsCanonical(raw: string | null | undefined, canonical: string): boolean {
  if (!raw) return false;
  return normalizeGroupingKey(raw) === normalizeGroupingKey(canonical);
}

/**
 * Normalizes a Customer Phone Number into a canonical identity key for Customer Intelligence.
 * - Handles common Rwanda formats interchangeably: "+250 788 101 122", "250788101122",
 *   "00250 788 101 122", "0788-101-122", "0788 101 122", "788101122" -> "250788101122".
 * - Preserves valid international numbers (7–15 digits) as digits-only canonical keys.
 * - Returns `null` for blank, non-numeric placeholders ("N/A", "-", "None"), too-short values
 *   (< 7 digits), or all-zero dummy strings so anonymous/invalid rows are NEVER merged into one customer.
 */
export function normalizeCustomerPhoneKey(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  // Reject values containing alphabetic letters (e.g. "N/A", "Walk-in", "None")
  if (/[a-zA-Z]/.test(trimmed)) return null;

  let digits = trimmed.replace(/[^\d]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Reject too-short numbers, overly long garbage, or all-zero placeholders
  if (digits.length < 7 || digits.length > 15 || /^0+$/.test(digits)) {
    return null;
  }

  // Canonicalize Rwanda mobile / landline formats
  // 07XXXXXXXX (10 digits) -> 2507XXXXXXXX
  if (digits.length === 10 && digits.startsWith('07')) {
    return `250${digits.slice(1)}`;
  }
  // 25007XXXXXXXX (13 digits with redundant trunk zero) -> 2507XXXXXXXX
  if (digits.length === 13 && digits.startsWith('25007')) {
    return `250${digits.slice(4)}`;
  }
  // 7XXXXXXXX (9 digits missing leading 0 / country code) -> 2507XXXXXXXX
  if (digits.length === 9 && digits.startsWith('7')) {
    return `250${digits}`;
  }

  return digits;
}

/**
 * Checks whether a raw spreadsheet row object is completely empty across all columns.
 */
export function isCompletelyEmptyRow(rawFields: Record<string, unknown>): boolean {
  return !Object.values(rawFields).some(
    (v) => v !== null && v !== undefined && String(v).trim().length > 0
  );
}
