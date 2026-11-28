import { cleanDisplayText, normalizeGroupingKey } from '../bi-data/dataDictionary';
import type { ExpenseRecord, IncomeRecord } from '../bi-data/types';

export interface SectionHPrefillFilter {
  tab: 'income' | 'expense';
  search?: string;
  category?: string;
  staff?: string;
  paymentMethod?: string;
  originLabel?: string;
  nonce: number;
}

export interface TransactionDrillDownRequest {
  title: string;
  subtitle: string;
  formulaNote: string;
  ledger: 'income' | 'expense' | 'both';
  incomeRecords?: IncomeRecord[];
  expenseRecords?: ExpenseRecord[];
  sectionHLink?: Omit<SectionHPrefillFilter, 'nonce'>;
}

export type DrillDownHandler = (request: TransactionDrillDownRequest) => void;

/**
 * Matches a record's raw text field against a KPI engine breakdown label
 * using the exact same whitespace-trimming, case-insensitive, and "Unspecified"
 * fallback semantics as `addNormalizedFinancialBucket` in `kpiEngine.ts`.
 */
export function matchesNormalizedBucket(rawFieldValue: string, targetBucketLabel: string): boolean {
  const effectiveRecordLabel = cleanDisplayText(rawFieldValue) || 'Unspecified';
  return normalizeGroupingKey(effectiveRecordLabel) === normalizeGroupingKey(targetBucketLabel);
}

/**
 * Matches an ISO YYYY-MM-DD transaction date against either a daily (`YYYY-MM-DD`)
 * or monthly (`YYYY-MM`) chart bucket key.
 */
export function matchesDateBucketKey(isoDate: string | null, bucketKey: string): boolean {
  if (!isoDate || !bucketKey) return false;
  if (bucketKey.length === 7) {
    return isoDate.slice(0, 7) === bucketKey;
  }
  return isoDate === bucketKey;
}
