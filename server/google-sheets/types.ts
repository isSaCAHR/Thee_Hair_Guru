export type SheetSourceKey = 'income' | 'expense';

export type SourceConnectionStatus =
  | 'not_configured'
  | 'disconnected'
  | 'connected'
  | 'token_expired'
  | 'missing_worksheet'
  | 'error';

export type DataQualityFlag =
  | 'missing_submission_id'
  | 'duplicate_submission_id'
  | 'missing_date'
  | 'invalid_date'
  | 'missing_amount'
  | 'invalid_amount'
  | 'negative_or_zero_amount'
  | 'incomplete_record';

export interface NormalizedSheetRecord {
  /** Deterministic internal tracking key (never modifies source Submission ID) */
  recordKey: string;
  source: SheetSourceKey;
  worksheetName: string;
  /** 1-based spreadsheet row number (row 2 is first data row after header) */
  sourceRowNumber: number;
  /** Original source Submission ID if present; null if missing (never fabricated) */
  submissionId: string | null;
  /** SHA-256 hash of rawFields for change detection across sync runs */
  contentHash: string;
  /** Normalized YYYY-MM-DD date string if parseable; null otherwise */
  normalizedDate: string | null;
  /** Normalized ISO timestamp string if parseable; null otherwise */
  normalizedTimestamp: string | null;
  /** Exact verbatim date value from source spreadsheet for traceability */
  originalDateValue: string | null;
  /** Parsed numeric RWF amount if valid; null if missing or invalid */
  normalizedAmountRwf: number | null;
  /** Exact verbatim monetary value from source spreadsheet for traceability */
  originalAmountValue: string | null;
  /** Exact original source columns and values preserved without renaming */
  rawFields: Record<string, string>;
  /** Detected data-quality flags on this record */
  flags: DataQualityFlag[];
  isValid: boolean;
  firstSyncedAt: string;
  lastSyncedAt: string;
}

export interface DetectedHeaderMapping {
  submissionIdHeader: string | null;
  dateHeader: string | null;
  amountHeader: string | null;
}

export interface SheetSourceState {
  sourceKey: SheetSourceKey;
  displayName: string;
  expectedWorksheetName: string;
  detectedWorksheetFound: boolean;
  connectionStatus: SourceConnectionStatus;
  headers: string[];
  headerMapping: DetectedHeaderMapping;
  recordCount: number;
  emptyRowsSkipped: number;
  validRecordCount: number;
  lastSyncAt: string | null;
  lastSuccessfulSyncAt: string | null;
  lastSyncAdded: number;
  lastSyncUpdated: number;
  lastSyncUnchanged: number;
  lastError: string | null;
}

export interface DataHealthSummary {
  totalIncomeRecords: number;
  totalExpenseRecords: number;
  validRecords: number;
  missingSubmissionIds: number;
  potentialDuplicates: number;
  missingDates: number;
  invalidDates: number;
  missingMonetaryValues: number;
  invalidMonetaryValues: number;
  suspiciousAmounts: number;
  synchronisationFailures: number;
}

export interface SyncLogEntry {
  id: string;
  startedAt: string;
  completedAt: string;
  trigger: 'manual' | 'scheduled';
  triggeredBy: string;
  target: SheetSourceKey | 'all';
  status: 'success' | 'partial_error' | 'failed';
  incomeRecords: number;
  expenseRecords: number;
  recordsAdded: number;
  recordsUpdated: number;
  errorMessage: string | null;
}

export interface DistributedSyncLockState {
  owner: string | null;
  acquiredAt: string | null;
  expiresAtMs: number | null;
  trigger: 'manual' | 'scheduled' | null;
}

export interface CentralSyncStoreSnapshot {
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  detectedWorksheets: string[];
  snapshotVersion: number;
  sources: {
    income: SheetSourceState;
    expense: SheetSourceState;
  };
  records: {
    income: NormalizedSheetRecord[];
    expense: NormalizedSheetRecord[];
  };
  syncLogs: SyncLogEntry[];
  totalSyncFailures: number;
  nextScheduledSyncAt: string | null;
  updatedAt: string | null;
}
