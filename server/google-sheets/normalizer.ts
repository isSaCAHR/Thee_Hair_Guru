import crypto from 'node:crypto';
import type {
  DataQualityFlag,
  DetectedHeaderMapping,
  NormalizedSheetRecord,
  SheetSourceKey,
} from './types';

export interface ParsedDateResult {
  normalizedDate: string | null;
  normalizedTimestamp: string | null;
  originalValue: string | null;
  status: 'ok' | 'missing' | 'invalid';
}

export interface ParsedRwfResult {
  amount: number | null;
  originalValue: string | null;
  status: 'ok' | 'missing' | 'invalid';
}

export interface NormalizationResult {
  headers: string[];
  headerMapping: DetectedHeaderMapping;
  records: NormalizedSheetRecord[];
  emptyRowsSkipped: number;
}

/**
 * Detects key semantic headers from actual worksheet column names without assuming
 * fixed column positions or renaming source columns.
 */
export function detectHeaderMapping(
  headers: string[],
  source?: SheetSourceKey
): DetectedHeaderMapping {
  const nonEmpty = headers.filter((h) => h.trim().length > 0);

  const findExactOrTrimmed = (exactName: string): string | null => {
    const exact = nonEmpty.find((h) => h === exactName);
    if (exact) return exact;
    const trimmedTarget = exactName.trim().toLowerCase();
    return nonEmpty.find((h) => h.trim().toLowerCase() === trimmedTarget) ?? null;
  };

  const findMatch = (patterns: RegExp[], exclude?: RegExp): string | null => {
    for (const pattern of patterns) {
      const hit = nonEmpty.find(
        (header) => pattern.test(header) && (!exclude || !exclude.test(header))
      );
      if (hit) return hit;
    }
    return null;
  };

  const submissionIdHeader =
    findExactOrTrimmed('Submission ID') ??
    findMatch([/^submission[\s_-]*id$/i, /submission[\s_-]*id/i]);

  // Strictly match official transaction date columns; NEVER substitute "Submitted at"
  const dateHeader =
    source === 'income'
      ? findExactOrTrimmed('Date Payment Was Received')
      : source === 'expense'
        ? findExactOrTrimmed('Date of Expense')
        : findExactOrTrimmed('Date Payment Was Received') ??
          findExactOrTrimmed('Date of Expense') ??
          findMatch(
            [
              /^date payment was received$/i,
              /^date of expense$/i,
              /^transaction[\s_-]*date$/i,
              /^expense[\s_-]*date$/i,
              /^income[\s_-]*date$/i,
              /^date$/i,
            ],
            /submitted|updated|birth|dob/i
          );

  const amountHeader =
    source === 'income'
      ? findExactOrTrimmed('Amount Received (RWF)')
      : source === 'expense'
        ? findExactOrTrimmed('Amount Paid (RWF)')
        : findExactOrTrimmed('Amount Received (RWF)') ??
          findExactOrTrimmed('Amount Paid (RWF)') ??
          findMatch(
            [/^amount received \(rwf\)$/i, /^amount paid \(rwf\)$/i, /\brwf\b/i],
            /method|mode|type|status|count|qty|quantity|number|items|currency/i
          );

  return {
    submissionIdHeader,
    dateHeader,
    amountHeader,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildValidatedIsoDate(
  year: number,
  month: number,
  day: number,
  hours = 0,
  minutes = 0,
  seconds = 0
): { date: string; timestamp: string } | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return {
    date: `${year}-${pad2(month)}-${pad2(day)}`,
    timestamp: dt.toISOString(),
  };
}

/**
 * Parses common Tally, Google Sheets, ISO, and Rwanda (DD/MM/YYYY) date strings
 * while preserving the exact verbatim original string for traceability.
 */
export function parseDateValue(raw: string | undefined | null): ParsedDateResult {
  if (raw === undefined || raw === null) {
    return { normalizedDate: null, normalizedTimestamp: null, originalValue: null, status: 'missing' };
  }

  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return { normalizedDate: null, normalizedTimestamp: null, originalValue: null, status: 'missing' };
  }

  // 1. ISO / Tally format: YYYY-MM-DD or YYYY/MM/DD with optional HH:mm(:ss)
  const isoMatch = trimmed.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/
  );
  if (isoMatch) {
    const built = buildValidatedIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      isoMatch[4] ? Number(isoMatch[4]) : 0,
      isoMatch[5] ? Number(isoMatch[5]) : 0,
      isoMatch[6] ? Number(isoMatch[6]) : 0
    );
    if (built) {
      return {
        normalizedDate: built.date,
        normalizedTimestamp: built.timestamp,
        originalValue: trimmed,
        status: 'ok',
      };
    }
    return { normalizedDate: null, normalizedTimestamp: null, originalValue: trimmed, status: 'invalid' };
  }

  // 2. Slash/dash formats: DD/MM/YYYY (Rwanda standard) or MM/DD/YYYY when second part > 12
  const dmyMatch = trimmed.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const hours = dmyMatch[4] ? Number(dmyMatch[4]) : 0;
    const mins = dmyMatch[5] ? Number(dmyMatch[5]) : 0;
    const secs = dmyMatch[6] ? Number(dmyMatch[6]) : 0;

    // Default DD/MM/YYYY unless second segment clearly indicates day > 12 (MM/DD/YYYY)
    const day = second > 12 && first <= 12 ? second : first;
    const month = second > 12 && first <= 12 ? first : second;

    const built = buildValidatedIsoDate(year, month, day, hours, mins, secs);
    if (built) {
      return {
        normalizedDate: built.date,
        normalizedTimestamp: built.timestamp,
        originalValue: trimmed,
        status: 'ok',
      };
    }
    return { normalizedDate: null, normalizedTimestamp: null, originalValue: trimmed, status: 'invalid' };
  }

  // 3. Google Sheets numeric serial date (days since 1899-12-30)
  if (/^\d{5}(?:\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial >= 32874 && serial <= 73050) {
      const epochMs = Date.UTC(1899, 11, 30) + Math.round(serial * 86400 * 1000);
      const dt = new Date(epochMs);
      if (!Number.isNaN(dt.getTime())) {
        return {
          normalizedDate: dt.toISOString().slice(0, 10),
          normalizedTimestamp: dt.toISOString(),
          originalValue: trimmed,
          status: 'ok',
        };
      }
    }
  }

  // 4. Natural language date strings (e.g. "14 Mar 2026", "March 14, 2026")
  if (/[a-zA-Z]{3}/.test(trimmed)) {
    const parsedMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedMs)) {
      const dt = new Date(parsedMs);
      const year = dt.getUTCFullYear();
      if (year >= 1990 && year <= 2100) {
        return {
          normalizedDate: dt.toISOString().slice(0, 10),
          normalizedTimestamp: dt.toISOString(),
          originalValue: trimmed,
          status: 'ok',
        };
      }
    }
  }

  return { normalizedDate: null, normalizedTimestamp: null, originalValue: trimmed, status: 'invalid' };
}

/**
 * Parses RWF monetary values cleanly while preserving original text verbatim.
 * Handles formats like "25,000", "RWF 25,000", "25 000 FRw", "15000.00", "(5,000)".
 * Never invents 0 for missing or non-numeric values.
 */
export function parseRwfAmount(raw: string | undefined | null): ParsedRwfResult {
  if (raw === undefined || raw === null) {
    return { amount: null, originalValue: null, status: 'missing' };
  }

  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return { amount: null, originalValue: null, status: 'missing' };
  }

  let working = trimmed;
  let isNegative = false;

  // Accounting parentheses negative notation e.g. (25,000)
  if (/^\(.*\)$/.test(working)) {
    isNegative = true;
    working = working.slice(1, -1).trim();
  }

  // Strip RWF / FRw / RF currency prefixes or suffixes (case-insensitive)
  working = working.replace(/\b(RWF|FRW|RF)\b/gi, '').trim();

  if (working.startsWith('-')) {
    isNegative = true;
    working = working.slice(1).trim();
  } else if (working.startsWith('+')) {
    working = working.slice(1).trim();
  }

  // Remove spaces and narrow non-breaking spaces used as thousands separators
  working = working.replace(/[\s\u00A0\u202F]/g, '');

  if (working === '' || !/^[\d.,]+$/.test(working)) {
    return { amount: null, originalValue: trimmed, status: 'invalid' };
  }

  // Distinguish thousands separators from decimal separators cleanly
  if (working.includes(',') && working.includes('.')) {
    if (working.lastIndexOf(',') > working.lastIndexOf('.')) {
      // European style: 25.000,50
      working = working.replace(/\./g, '').replace(',', '.');
    } else {
      // Standard style: 25,000.50
      working = working.replace(/,/g, '');
    }
  } else if (working.includes(',')) {
    const parts = working.split(',');
    if (parts.length > 2 || parts[parts.length - 1].length === 3) {
      // Thousands separator: 25,000 or 1,250,000
      working = working.replace(/,/g, '');
    } else {
      // Decimal comma: 2500,50
      working = working.replace(',', '.');
    }
  } else if (working.includes('.')) {
    const parts = working.split('.');
    if (parts.length > 2) {
      // Multiple dots as thousands separators: 1.250.000
      working = working.replace(/\./g, '');
    }
  }

  const numeric = Number(working);
  if (!Number.isFinite(numeric)) {
    return { amount: null, originalValue: trimmed, status: 'invalid' };
  }

  const finalValue = isNegative ? -numeric : numeric;
  return {
    amount: Math.round(finalValue * 100) / 100,
    originalValue: trimmed,
    status: 'ok',
  };
}

function computeContentHash(rawFields: Record<string, string>): string {
  const sortedKeys = Object.keys(rawFields).sort();
  const canonical = sortedKeys.map((key) => `${key}=${rawFields[key]}`).join('\u001f');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Normalises complete worksheet rows mapped strictly by header names.
 * Preserves all original column names and values without renaming or fabricating data.
 */
export function normalizeWorksheetData(params: {
  source: SheetSourceKey;
  worksheetName: string;
  headers: string[];
  rows: string[][];
  existingRecordsByKey?: Map<string, NormalizedSheetRecord>;
  syncedAtIso: string;
}): NormalizationResult {
  const { source, worksheetName, headers, rows, existingRecordsByKey, syncedAtIso } = params;
  const headerMapping = detectHeaderMapping(headers, source);

  const normalizedRecords: NormalizedSheetRecord[] = [];
  let emptyRowsSkipped = 0;

  // Track Submission ID counts for duplicate detection
  const submissionIdOccurrences = new Map<string, number>();

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const hasAnyValue = row.some((cell) => String(cell ?? '').trim().length > 0);
    if (!hasAnyValue) {
      emptyRowsSkipped++;
      continue;
    }

    const sourceRowNumber = rowIndex + 2; // Row 1 is headers
    const rawFields: Record<string, string> = {};
    let nonEmptyFieldCount = 0;

    for (let colIdx = 0; colIdx < headers.length; colIdx++) {
      const baseHeader = headers[colIdx] || `Column_${colIdx + 1}`;
      // Preserve exact original header; only disambiguate if spreadsheet literally repeats an identical header name
      const fieldKey = Object.prototype.hasOwnProperty.call(rawFields, baseHeader)
        ? `${baseHeader} (${colIdx + 1})`
        : baseHeader;
      const value = row[colIdx] !== undefined && row[colIdx] !== null ? String(row[colIdx]).trim() : '';
      rawFields[fieldKey] = value;
      if (value.length > 0) {
        nonEmptyFieldCount++;
      }
    }

    // Preserve extra trailing cells if a row is wider than the header row
    for (let extraIdx = headers.length; extraIdx < row.length; extraIdx++) {
      const value = String(row[extraIdx] ?? '').trim();
      if (value.length > 0) {
        rawFields[`Column_${extraIdx + 1}`] = value;
        nonEmptyFieldCount++;
      }
    }

    const flags: DataQualityFlag[] = [];

    const rawSubmissionId = headerMapping.submissionIdHeader
      ? rawFields[headerMapping.submissionIdHeader]?.trim() ?? ''
      : '';
    const submissionId = rawSubmissionId.length > 0 ? rawSubmissionId : null;
    const canonicalSubmissionKey = submissionId
      ? submissionId.trim().replace(/\s+/g, ' ').toLowerCase()
      : null;

    if (!submissionId || !canonicalSubmissionKey) {
      flags.push('missing_submission_id');
    } else {
      submissionIdOccurrences.set(
        canonicalSubmissionKey,
        (submissionIdOccurrences.get(canonicalSubmissionKey) ?? 0) + 1
      );
    }

    const rawDate = headerMapping.dateHeader ? rawFields[headerMapping.dateHeader] : undefined;
    const dateParsed = parseDateValue(rawDate);
    if (dateParsed.status === 'missing') {
      flags.push('missing_date');
    } else if (dateParsed.status === 'invalid') {
      flags.push('invalid_date');
    }

    const rawAmount = headerMapping.amountHeader
      ? rawFields[headerMapping.amountHeader]
      : undefined;
    const amountParsed = parseRwfAmount(rawAmount);
    if (amountParsed.status === 'missing') {
      flags.push('missing_amount');
    } else if (amountParsed.status === 'invalid') {
      flags.push('invalid_amount');
    } else if (amountParsed.amount !== null && amountParsed.amount <= 0) {
      flags.push('negative_or_zero_amount');
    }

    if (nonEmptyFieldCount < 2) {
      flags.push('incomplete_record');
    }

    const occurrenceIndex = canonicalSubmissionKey
      ? submissionIdOccurrences.get(canonicalSubmissionKey) ?? 1
      : 1;
    const recordKey = canonicalSubmissionKey
      ? occurrenceIndex === 1
        ? `${source}:sub:${canonicalSubmissionKey}`
        : `${source}:sub:${canonicalSubmissionKey}:dup:${sourceRowNumber}`
      : `${source}:row:${sourceRowNumber}`;

    const contentHash = computeContentHash(rawFields);
    const previous = existingRecordsByKey?.get(recordKey);

    normalizedRecords.push({
      recordKey,
      source,
      worksheetName,
      sourceRowNumber,
      submissionId,
      contentHash,
      normalizedDate: dateParsed.normalizedDate,
      normalizedTimestamp: dateParsed.normalizedTimestamp,
      originalDateValue: dateParsed.originalValue,
      normalizedAmountRwf: amountParsed.amount,
      originalAmountValue: amountParsed.originalValue,
      rawFields,
      flags,
      isValid: flags.length === 0,
      firstSyncedAt: previous?.firstSyncedAt ?? syncedAtIso,
      lastSyncedAt: syncedAtIso,
    });
  }

  // Second pass: mark all records whose canonical Submission ID appears more than once as potential duplicates
  for (const record of normalizedRecords) {
    const canonicalKey = record.submissionId
      ? record.submissionId.trim().replace(/\s+/g, ' ').toLowerCase()
      : null;
    if (canonicalKey && (submissionIdOccurrences.get(canonicalKey) ?? 0) > 1) {
      if (!record.flags.includes('duplicate_submission_id')) {
        record.flags.push('duplicate_submission_id');
      }
    }
    record.isValid = record.flags.length === 0;
  }

  return {
    headers,
    headerMapping,
    records: normalizedRecords,
    emptyRowsSkipped,
  };
}
