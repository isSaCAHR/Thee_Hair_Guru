export type SheetSourceKey = 'income' | 'expense';

export type SourceConnectionStatus =
  | 'not_configured'
  | 'disconnected'
  | 'connected'
  | 'token_expired'
  | 'missing_worksheet'
  | 'error';

export type OAuthConnectionState =
  | 'oauth_not_configured'
  | 'disconnected'
  | 'connected'
  | 'token_expired';

export type DataQualityFlag =
  | 'missing_submission_id'
  | 'duplicate_submission_id'
  | 'missing_date'
  | 'invalid_date'
  | 'missing_amount'
  | 'invalid_amount'
  | 'negative_or_zero_amount'
  | 'incomplete_record';

export type HealthIssueFilter =
  | 'all_issues'
  | 'missing_submission_id'
  | 'duplicate_submission_id'
  | 'missing_date'
  | 'invalid_date'
  | 'missing_amount'
  | 'invalid_amount'
  | 'negative_or_zero_amount'
  | 'incomplete_record';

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

export interface GoogleSheetsOAuthStatus {
  clientConfigured: boolean;
  connected: boolean;
  connectionState: OAuthConnectionState;
  connectedEmail: string | null;
  connectedAt: string | null;
  connectedBy: string | null;
  lastRefreshedAt: string | null;
  tokenExpiresAt: string | null;
  hasRefreshToken: boolean;
  redirectUri: string;
  scopes: string[];
  configurationError: string | null;
  tokenError: string | null;
}

export type SchedulerHealthState = 'active' | 'awaiting_oauth' | 'disabled';

export interface ScheduledSyncConfig {
  intervalMinutes: number;
  schedulerRunning: boolean;
  externalSchedulerConfigured: boolean;
  nextScheduledSyncAt: string | null;
  schedulerHealth: SchedulerHealthState;
  scaleToZeroNote: string;
}

export interface StorageHealthStatus {
  backend: 'firestore';
  projectId: string;
  databaseId: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  lastVerifiedAt: string | null;
  lastWriteAt: string | null;
  lastError: string | null;
}

export interface DataSourcesStatusResponse {
  role: 'staff' | 'executive' | 'administrator';
  canManage: boolean;
  oauth: GoogleSheetsOAuthStatus;
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  detectedWorksheets: string[];
  snapshotVersion: number;
  sources: {
    income: SheetSourceState;
    expense: SheetSourceState;
  };
  health: DataHealthSummary;
  syncLogs: SyncLogEntry[];
  latestError: string | null;
  isSyncing: boolean;
  scheduler: ScheduledSyncConfig;
  storageHealth: StorageHealthStatus;
  updatedAt: string | null;
}

export interface OAuthStartResponse {
  authUrl: string;
  redirectUri: string;
}

export interface OAuthDisconnectResponse {
  disconnected: boolean;
  revokedRemotely: boolean;
  status: DataSourcesStatusResponse;
}

export interface OAuthRefreshResponse {
  refreshed: boolean;
  error?: string;
  status: DataSourcesStatusResponse;
}

export interface ConnectionTestResponse {
  connected: boolean;
  oauthClientConfigured: boolean;
  connectedEmail: string | null;
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  detectedWorksheets: string[];
  incomeWorksheetFound: boolean;
  expenseWorksheetFound: boolean;
  error: string | null;
}

export interface SyncRunSummary {
  status: 'success' | 'partial_error' | 'failed';
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  detectedWorksheets: string[];
  incomeRecords: number;
  expenseRecords: number;
  recordsAdded: number;
  recordsUpdated: number;
  errorMessage: string | null;
  logEntry: SyncLogEntry;
  health: DataHealthSummary;
}

export interface ManualSyncResponse {
  result: SyncRunSummary;
  status: DataSourcesStatusResponse;
}

export interface FlaggedSheetRecord {
  recordKey: string;
  source: SheetSourceKey;
  worksheetName: string;
  sourceRowNumber: number;
  submissionId: string | null;
  contentHash: string;
  normalizedDate: string | null;
  normalizedTimestamp: string | null;
  originalDateValue: string | null;
  normalizedAmountRwf: number | null;
  originalAmountValue: string | null;
  rawFields: Record<string, string>;
  flags: DataQualityFlag[];
  isValid: boolean;
  firstSyncedAt: string;
  lastSyncedAt: string;
}

export interface DataHealthIssuesResponse {
  filter: HealthIssueFilter;
  source: SheetSourceKey | 'all';
  limit: number;
  totalMatching: number;
  items: FlaggedSheetRecord[];
}

export type SyncIndicatorStatus = 'synchronized' | 'syncing' | 'attention_required';

export interface SyncIndicatorSummaryResponse {
  indicator: SyncIndicatorStatus;
  isSampleData: boolean;
  isSyncing: boolean;
  connectionState: OAuthConnectionState;
  oauthConnected: boolean;
  hasVerifiedLiveData: boolean;
  lastSuccessfulSyncAt: string | null;
  nextScheduledSyncAt: string | null;
  latestSyncResult: SyncLogEntry['status'] | null;
  latestSyncCompletedAt: string | null;
  latestSyncRecordsAdded: number;
  latestSyncRecordsUpdated: number;
  errorSummary: string | null;
  canSyncNow: boolean;
  updatedAt: string | null;
}

