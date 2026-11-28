import crypto from 'node:crypto';
import os from 'node:os';
import {
  acquireDistributedSyncLock,
  computeDataHealthSummary,
  getCentralStoreSnapshot,
  isDistributedSyncLockActive,
  persistCentralStoreSnapshot,
  releaseDistributedSyncLock,
} from './centralDataStore';
import {
  EXPECTED_WORKSHEETS,
  getGoogleSheetsAccessToken,
  getGoogleSheetsOAuthStatus,
  type GoogleSheetsOAuthStatus,
  MASTER_SPREADSHEET_ID,
} from './googleAuth';
import { normalizeWorksheetData } from './normalizer';
import {
  fetchMasterSpreadsheetMetadata,
  fetchWorksheetRecords,
  type SheetsRequestOptions,
} from './sheetsClient';
import type {
  CentralSyncStoreSnapshot,
  DataHealthSummary,
  NormalizedSheetRecord,
  SheetSourceKey,
  SourceConnectionStatus,
  SyncLogEntry,
} from './types';

const SYNC_INSTANCE_ID = `${os.hostname()}-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
export const SCHEDULED_SYNC_COOLDOWN_MS = 60_000;
const SCHEDULED_REQUEST_DEADLINE_MS = 21_000;
const SCHEDULED_FETCH_TIMEOUT_MS = 9_000;

let localSyncInFlight = false;
let scheduledTimer: NodeJS.Timeout | null = null;

export class SyncLockConflictError extends Error {
  readonly holder: string | null;

  constructor(message: string, holder: string | null = null) {
    super(message);
    this.name = 'SyncLockConflictError';
    this.holder = holder;
  }
}

export interface SyncRunResult {
  status: 'success' | 'partial_error' | 'failed';
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  detectedWorksheets: string[];
  incomeRecords: number;
  expenseRecords: number;
  recordsAdded: number;
  recordsUpdated: number;
  lastSuccessfulSyncAt: string | null;
  nextScheduledSyncAt: string | null;
  errorMessage: string | null;
  logEntry: SyncLogEntry;
  health: DataHealthSummary;
}

export interface ScheduledWebhookResponse {
  httpStatus: number;
  syncStatus:
    | 'success'
    | 'partial_error'
    | 'failed'
    | 'already_running'
    | 'skipped_cooldown'
    | 'unauthorized'
    | 'misconfigured';
  runId: string | null;
  lastSuccessfulSyncAt: string | null;
  nextScheduledSyncAt: string | null;
  alreadyRunning: boolean;
  incomeRecords: number;
  expenseRecords: number;
  error: string | null;
}

export interface ConnectionTestResult {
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

export type SchedulerHealthState = 'active' | 'awaiting_oauth' | 'disabled';

export interface ScheduledSyncConfig {
  intervalMinutes: number;
  schedulerRunning: boolean;
  externalSchedulerConfigured: boolean;
  nextScheduledSyncAt: string | null;
  schedulerHealth: SchedulerHealthState;
  scaleToZeroNote: string;
}

export async function isSyncRunning(): Promise<boolean> {
  if (localSyncInFlight) return true;
  return isDistributedSyncLockActive();
}

export function getSyncIntervalMinutes(): number {
  const rawEnv = process.env.SYNC_SCHEDULE_INTERVAL_MINUTES?.trim();
  let intervalMinutes = 5;
  if (rawEnv !== undefined && rawEnv !== '') {
    const parsed = Number(rawEnv);
    if (Number.isFinite(parsed)) {
      intervalMinutes = parsed <= 0 ? 0 : Math.max(5, Math.floor(parsed));
    }
  }
  return intervalMinutes;
}

export function computeNextScheduledSyncAt(
  intervalMinutes: number,
  fromMs: number = Date.now()
): string | null {
  if (intervalMinutes < 5) return null;
  return new Date(fromMs + intervalMinutes * 60_000).toISOString();
}

export function getLatestSuccessfulSyncTimestamp(
  snapshot: CentralSyncStoreSnapshot
): string | null {
  const candidates = [
    snapshot.sources.income.lastSuccessfulSyncAt,
    snapshot.sources.expense.lastSuccessfulSyncAt,
    snapshot.syncLogs.find((log) => log.status === 'success')?.completedAt ?? null,
  ].filter((ts): ts is string => typeof ts === 'string' && ts.length > 0);

  if (candidates.length === 0) return null;
  return candidates.sort().reverse()[0] ?? null;
}

/**
 * Automatic synchronization defaults to every 5 minutes when OAuth is connected
 * and a refresh token is stored. Set SYNC_SCHEDULE_INTERVAL_MINUTES="0" to disable.
 */
export function getScheduledSyncConfig(
  snapshot?: CentralSyncStoreSnapshot,
  oauthStatus?: GoogleSheetsOAuthStatus
): ScheduledSyncConfig {
  const intervalMinutes = Math.max(
    5,
    Number(process.env.EXTERNAL_SCHEDULER_INTERVAL_MINUTES || 5)
  );

  const externalSchedulerConfigured =
    process.env.EXTERNAL_SCHEDULER_ENABLED === 'true';

  const schedulerRunning =
    externalSchedulerConfigured ||
    (scheduledTimer !== null && getSyncIntervalMinutes() >= 5);

  const schedulerHealth: SchedulerHealthState =
    !schedulerRunning
      ? 'disabled'
      : oauthStatus?.connected && oauthStatus?.hasRefreshToken
        ? 'active'
        : 'awaiting_oauth';

  const intervalMs = intervalMinutes * 60_000;
  const nextTick = new Date(
    (Math.floor(Date.now() / intervalMs) + 1) * intervalMs
  ).toISOString();

  return {
    intervalMinutes,
    schedulerRunning,
    externalSchedulerConfigured,
    nextScheduledSyncAt: externalSchedulerConfigured
      ? nextTick
      : snapshot?.nextScheduledSyncAt ?? null,
    schedulerHealth,
    scaleToZeroNote: externalSchedulerConfigured
      ? 'Google Cloud Scheduler triggers POST /api/sync/scheduled every 5 minutes using Google OIDC authentication.'
      : 'External scheduler is not configured. The in-process scheduler only runs while the container is awake.',
  };
}

function mapOAuthStateToSourceStatus(
  oauthState: GoogleSheetsOAuthStatus['connectionState']
): SourceConnectionStatus {
  switch (oauthState) {
    case 'oauth_not_configured':
      return 'not_configured';
    case 'disconnected':
      return 'disconnected';
    case 'token_expired':
      return 'token_expired';
    case 'connected':
    default:
      return 'error';
  }
}

export async function markSourcesDisconnected(): Promise<void> {
  const oauthStatus = await getGoogleSheetsOAuthStatus(undefined, true);
  const nextStatus: SourceConnectionStatus = oauthStatus.clientConfigured
    ? 'disconnected'
    : 'not_configured';
  const snapshot = await getCentralStoreSnapshot({ bypassCache: true, includeLogs: true });
  snapshot.sources.income.connectionStatus = nextStatus;
  snapshot.sources.expense.connectionStatus = nextStatus;
  snapshot.sources.income.lastError = null;
  snapshot.sources.expense.lastError = null;
  snapshot.nextScheduledSyncAt = null;
  snapshot.updatedAt = new Date().toISOString();
  await persistCentralStoreSnapshot(snapshot);
}

/**
 * Tests live OAuth 2.0 read access to the Master Google Spreadsheet.
 * Never simulates a successful connection when OAuth is unconfigured or disconnected.
 */
export async function testMasterSpreadsheetConnection(): Promise<ConnectionTestResult> {
  const oauthStatus = await getGoogleSheetsOAuthStatus(undefined, true);
  const snapshot = await getCentralStoreSnapshot({ bypassCache: true, includeLogs: true });

  if (!oauthStatus.clientConfigured || !oauthStatus.connected) {
    const sourceStatus = mapOAuthStateToSourceStatus(oauthStatus.connectionState);
    const reason =
      oauthStatus.configurationError ??
      oauthStatus.tokenError ??
      'No Google account is currently connected. Click Connect Google Account to authorize read-only access to the Master Spreadsheet.';

    snapshot.sources.income.connectionStatus = sourceStatus;
    snapshot.sources.expense.connectionStatus = sourceStatus;
    snapshot.sources.income.lastError = reason;
    snapshot.sources.expense.lastError = reason;
    snapshot.updatedAt = new Date().toISOString();
    await persistCentralStoreSnapshot(snapshot);

    return {
      connected: false,
      oauthClientConfigured: oauthStatus.clientConfigured,
      connectedEmail: oauthStatus.connectedEmail,
      spreadsheetId: MASTER_SPREADSHEET_ID,
      spreadsheetTitle: snapshot.spreadsheetTitle,
      detectedWorksheets: snapshot.detectedWorksheets,
      incomeWorksheetFound: snapshot.sources.income.detectedWorksheetFound,
      expenseWorksheetFound: snapshot.sources.expense.detectedWorksheetFound,
      error: reason,
    };
  }

  try {
    const metadata = await fetchMasterSpreadsheetMetadata();
    const incomeFound = metadata.worksheets.includes(EXPECTED_WORKSHEETS.income);
    const expenseFound = metadata.worksheets.includes(EXPECTED_WORKSHEETS.expense);

    snapshot.spreadsheetTitle = metadata.title;
    snapshot.detectedWorksheets = metadata.worksheets;
    snapshot.sources.income.detectedWorksheetFound = incomeFound;
    snapshot.sources.expense.detectedWorksheetFound = expenseFound;
    snapshot.sources.income.connectionStatus = incomeFound ? 'connected' : 'missing_worksheet';
    snapshot.sources.expense.connectionStatus = expenseFound ? 'connected' : 'missing_worksheet';
    snapshot.sources.income.lastError = incomeFound
      ? null
      : `Worksheet "${EXPECTED_WORKSHEETS.income}" was not found in the Master Spreadsheet.`;
    snapshot.sources.expense.lastError = expenseFound
      ? null
      : `Worksheet "${EXPECTED_WORKSHEETS.expense}" was not found in the Master Spreadsheet.`;
    if (!snapshot.nextScheduledSyncAt && oauthStatus.hasRefreshToken) {
      snapshot.nextScheduledSyncAt = computeNextScheduledSyncAt(getSyncIntervalMinutes());
    }
    snapshot.updatedAt = new Date().toISOString();
    await persistCentralStoreSnapshot(snapshot);

    return {
      connected: true,
      oauthClientConfigured: true,
      connectedEmail: oauthStatus.connectedEmail,
      spreadsheetId: metadata.spreadsheetId,
      spreadsheetTitle: metadata.title,
      detectedWorksheets: metadata.worksheets,
      incomeWorksheetFound: incomeFound,
      expenseWorksheetFound: expenseFound,
      error: null,
    };
  } catch (error) {
    const refreshedOAuth = await getGoogleSheetsOAuthStatus(undefined, true);
    const message =
      error instanceof Error ? error.message : 'Unable to connect to Google Sheets API.';
    const nextStatus: SourceConnectionStatus =
      refreshedOAuth.connectionState === 'token_expired' ? 'token_expired' : 'error';

    snapshot.sources.income.connectionStatus = nextStatus;
    snapshot.sources.expense.connectionStatus = nextStatus;
    snapshot.sources.income.lastError = message;
    snapshot.sources.expense.lastError = message;
    snapshot.updatedAt = new Date().toISOString();
    await persistCentralStoreSnapshot(snapshot);

    return {
      connected: false,
      oauthClientConfigured: refreshedOAuth.clientConfigured,
      connectedEmail: refreshedOAuth.connectedEmail,
      spreadsheetId: MASTER_SPREADSHEET_ID,
      spreadsheetTitle: snapshot.spreadsheetTitle,
      detectedWorksheets: snapshot.detectedWorksheets,
      incomeWorksheetFound: false,
      expenseWorksheetFound: false,
      error: message,
    };
  }
}

function diffRecords(
  previousList: NormalizedSheetRecord[],
  nextList: NormalizedSheetRecord[]
): { added: number; updated: number; unchanged: number } {
  const prevByKey = new Map<string, NormalizedSheetRecord>();
  for (const rec of previousList) {
    prevByKey.set(rec.recordKey, rec);
  }

  let added = 0;
  let updated = 0;
  let unchanged = 0;

  for (const rec of nextList) {
    const prev = prevByKey.get(rec.recordKey);
    if (!prev) {
      added++;
    } else if (prev.contentHash !== rec.contentHash) {
      updated++;
    } else {
      unchanged++;
    }
  }

  return { added, updated, unchanged };
}

/**
 * Synchronises Income_Data, Expesence_Data, or both from the Master Google Spreadsheet
 * into Firestore using OAuth 2.0 read-only access, distributed locking, parallel sheet
 * fetching, bounded retry budgets, and atomic snapshots.
 */
export async function runGoogleSheetsSync(params: {
  target: SheetSourceKey | 'all';
  trigger: 'manual' | 'scheduled';
  triggeredBy: string;
  sheetsOptions?: SheetsRequestOptions;
  skipOAuthCheckForTest?: boolean;
}): Promise<SyncRunResult> {
  if (localSyncInFlight) {
    throw new SyncLockConflictError(
      'A synchronisation run is already in progress. Please wait a moment.'
    );
  }

  localSyncInFlight = true;
  let lockAcquired = false;

  try {
    const lockResult = await acquireDistributedSyncLock({
      owner: SYNC_INSTANCE_ID,
      trigger: params.trigger,
      ttlMs: 180_000,
    });

    if (!lockResult.acquired) {
      throw new SyncLockConflictError(
        `A synchronisation run is already active on backend worker (${lockResult.lock.owner ?? 'remote'}). Please wait a moment.`,
        lockResult.lock.owner
      );
    }
    lockAcquired = true;

    const startedAt = new Date().toISOString();
    const snapshot = await getCentralStoreSnapshot({ bypassCache: true, includeLogs: true });
    const targets: SheetSourceKey[] =
      params.target === 'all' ? ['income', 'expense'] : [params.target];

    const effectiveSheetsOptions: SheetsRequestOptions =
      params.sheetsOptions ??
      (params.trigger === 'scheduled'
        ? {
            deadlineMs: Date.now() + SCHEDULED_REQUEST_DEADLINE_MS,
            requestTimeoutMs: SCHEDULED_FETCH_TIMEOUT_MS,
            maxRetries: 2,
          }
        : {
            requestTimeoutMs: 12_000,
            maxRetries: 3,
          });

    let totalAdded = 0;
    let totalUpdated = 0;
    const errors: string[] = [];

    try {
      let hasRefreshToken = true;
      if (!params.skipOAuthCheckForTest) {
        const oauthStatus = await getGoogleSheetsOAuthStatus(undefined, true);
        if (!oauthStatus.clientConfigured) {
          throw new Error(
            oauthStatus.configurationError ??
              'Google OAuth 2.0 credentials are not configured on the backend.'
          );
        }
        if (!oauthStatus.connected) {
          throw new Error(
            oauthStatus.tokenError ??
              'No Google account is currently connected. Click Connect Google Account in Management → Data Sources.'
          );
        }
        hasRefreshToken = oauthStatus.hasRefreshToken;
        // Pre-warm/refresh access token once before parallel worksheet fetches
        if (!effectiveSheetsOptions.getTokenImpl) {
          await getGoogleSheetsAccessToken(false);
        }
      }

      const metadata = await fetchMasterSpreadsheetMetadata(effectiveSheetsOptions);
      snapshot.spreadsheetTitle = metadata.title;
      snapshot.detectedWorksheets = metadata.worksheets;

      // Fetch and normalize Income_Data & Expesence_Data safely in parallel
      const sourceOutcomes = await Promise.all(
        targets.map(async (sourceKey) => {
          const expectedSheet = EXPECTED_WORKSHEETS[sourceKey];
          const sourceState = snapshot.sources[sourceKey];
          const nowIso = new Date().toISOString();
          sourceState.lastSyncAt = nowIso;

          const sheetExists = metadata.worksheets.includes(expectedSheet);
          sourceState.detectedWorksheetFound = sheetExists;

          if (!sheetExists) {
            const msg = `Worksheet "${expectedSheet}" not found in Master Spreadsheet. Detected sheets: ${
              metadata.worksheets.join(', ') || 'none'
            }.`;
            sourceState.connectionStatus = 'missing_worksheet';
            sourceState.lastError = msg;
            return { added: 0, updated: 0, error: msg };
          }

          try {
            const rawWorksheet = await fetchWorksheetRecords(expectedSheet, effectiveSheetsOptions);
            const existingMap = new Map<string, NormalizedSheetRecord>();
            for (const rec of snapshot.records[sourceKey]) {
              existingMap.set(rec.recordKey, rec);
            }

            const normalized = normalizeWorksheetData({
              source: sourceKey,
              worksheetName: expectedSheet,
              headers: rawWorksheet.headers,
              rows: rawWorksheet.rows,
              existingRecordsByKey: existingMap,
              syncedAtIso: nowIso,
            });

            const diff = diffRecords(snapshot.records[sourceKey], normalized.records);

            snapshot.records[sourceKey] = normalized.records;
            sourceState.connectionStatus = 'connected';
            sourceState.headers = normalized.headers;
            sourceState.headerMapping = normalized.headerMapping;
            sourceState.recordCount = normalized.records.length;
            sourceState.emptyRowsSkipped = normalized.emptyRowsSkipped;
            sourceState.validRecordCount = normalized.records.filter((r) => r.isValid).length;
            sourceState.lastSuccessfulSyncAt = nowIso;
            sourceState.lastSyncAdded = diff.added;
            sourceState.lastSyncUpdated = diff.updated;
            sourceState.lastSyncUnchanged = diff.unchanged;
            sourceState.lastError = null;

            return { added: diff.added, updated: diff.updated, error: null };
          } catch (sheetErr) {
            const msg =
              sheetErr instanceof Error
                ? sheetErr.message
                : `Failed to retrieve worksheet ${expectedSheet}.`;
            if (!params.skipOAuthCheckForTest) {
              const currentOAuth = await getGoogleSheetsOAuthStatus(undefined, true);
              sourceState.connectionStatus =
                currentOAuth.connectionState === 'token_expired' ? 'token_expired' : 'error';
            } else {
              sourceState.connectionStatus = 'error';
            }
            sourceState.lastError = msg;
            return { added: 0, updated: 0, error: `${expectedSheet}: ${msg}` };
          }
        })
      );

      for (const outcome of sourceOutcomes) {
        totalAdded += outcome.added;
        totalUpdated += outcome.updated;
        if (outcome.error) {
          errors.push(outcome.error);
        }
      }

      const completedMs = Date.now();
      const completedAt = new Date(completedMs).toISOString();
      const status: SyncLogEntry['status'] =
        errors.length === 0
          ? 'success'
          : errors.length < targets.length
            ? 'partial_error'
            : 'failed';

      if (status !== 'success') {
        snapshot.totalSyncFailures += 1;
      }

      const logEntry: SyncLogEntry = {
        id: crypto.randomUUID(),
        startedAt,
        completedAt,
        trigger: params.trigger,
        triggeredBy: params.triggeredBy,
        target: params.target,
        status,
        incomeRecords: snapshot.records.income.length,
        expenseRecords: snapshot.records.expense.length,
        recordsAdded: totalAdded,
        recordsUpdated: totalUpdated,
        errorMessage: errors.length > 0 ? errors.join(' | ') : null,
      };

      snapshot.syncLogs = [logEntry, ...snapshot.syncLogs].slice(0, 25);
      snapshot.nextScheduledSyncAt = hasRefreshToken
        ? computeNextScheduledSyncAt(getSyncIntervalMinutes(), completedMs)
        : null;
      snapshot.updatedAt = completedAt;
      await persistCentralStoreSnapshot(snapshot);

      return {
        status,
        spreadsheetId: snapshot.spreadsheetId,
        spreadsheetTitle: snapshot.spreadsheetTitle,
        detectedWorksheets: snapshot.detectedWorksheets,
        incomeRecords: snapshot.records.income.length,
        expenseRecords: snapshot.records.expense.length,
        recordsAdded: totalAdded,
        recordsUpdated: totalUpdated,
        lastSuccessfulSyncAt: getLatestSuccessfulSyncTimestamp(snapshot),
        nextScheduledSyncAt: snapshot.nextScheduledSyncAt,
        errorMessage: logEntry.errorMessage,
        logEntry,
        health: computeDataHealthSummary(snapshot),
      };
    } catch (error) {
      const completedMs = Date.now();
      const completedAt = new Date(completedMs).toISOString();
      const message =
        error instanceof Error ? error.message : 'Google Sheets synchronisation failed.';

      let nextStatus: SourceConnectionStatus = 'error';
      let retainSchedule = false;
      if (!params.skipOAuthCheckForTest) {
        const currentOAuth = await getGoogleSheetsOAuthStatus(undefined, true);
        nextStatus = mapOAuthStateToSourceStatus(currentOAuth.connectionState);
        retainSchedule = currentOAuth.connected && currentOAuth.hasRefreshToken;
      }

      for (const sourceKey of targets) {
        snapshot.sources[sourceKey].lastSyncAt = completedAt;
        snapshot.sources[sourceKey].lastError = message;
        snapshot.sources[sourceKey].connectionStatus = nextStatus;
      }

      snapshot.totalSyncFailures += 1;

      const logEntry: SyncLogEntry = {
        id: crypto.randomUUID(),
        startedAt,
        completedAt,
        trigger: params.trigger,
        triggeredBy: params.triggeredBy,
        target: params.target,
        status: 'failed',
        incomeRecords: snapshot.records.income.length,
        expenseRecords: snapshot.records.expense.length,
        recordsAdded: 0,
        recordsUpdated: 0,
        errorMessage: message,
      };

      snapshot.syncLogs = [logEntry, ...snapshot.syncLogs].slice(0, 25);
      snapshot.nextScheduledSyncAt = retainSchedule
        ? computeNextScheduledSyncAt(getSyncIntervalMinutes(), completedMs)
        : snapshot.nextScheduledSyncAt;
      snapshot.updatedAt = completedAt;
      await persistCentralStoreSnapshot(snapshot);

      return {
        status: 'failed',
        spreadsheetId: snapshot.spreadsheetId,
        spreadsheetTitle: snapshot.spreadsheetTitle,
        detectedWorksheets: snapshot.detectedWorksheets,
        incomeRecords: snapshot.records.income.length,
        expenseRecords: snapshot.records.expense.length,
        recordsAdded: 0,
        recordsUpdated: 0,
        lastSuccessfulSyncAt: getLatestSuccessfulSyncTimestamp(snapshot),
        nextScheduledSyncAt: snapshot.nextScheduledSyncAt,
        errorMessage: message,
        logEntry,
        health: computeDataHealthSummary(snapshot),
      };
    }
  } finally {
    if (lockAcquired) {
      await releaseDistributedSyncLock(SYNC_INSTANCE_ID);
    }
    localSyncInFlight = false;
  }
}

/**
 * Executes a hardened scheduled webhook run for external schedulers (e.g., cron-job.org):
 * - Treats already-running distributed locks as a controlled skip (HTTP 200, alreadyRunning: true)
 * - Enforces a short cooldown after a recent successful sync
 * - Completes inline with bounded retry budget (< 30s) and zero fire-and-forget tasks
 * - Returns a concise health payload with explicit HTTP error status on genuine failures
 */
export async function runScheduledWebhookSync(options?: {
  cooldownMs?: number;
  sheetsOptions?: SheetsRequestOptions;
  skipOAuthCheckForTest?: boolean;
}): Promise<ScheduledWebhookResponse> {
  const cooldownMs = options?.cooldownMs ?? SCHEDULED_SYNC_COOLDOWN_MS;

  if (localSyncInFlight || (await isDistributedSyncLockActive(true))) {
    const snapshot = await getCentralStoreSnapshot({ bypassCache: true, includeLogs: true });
    return {
      httpStatus: 200,
      syncStatus: 'already_running',
      runId: null,
      lastSuccessfulSyncAt: getLatestSuccessfulSyncTimestamp(snapshot),
      nextScheduledSyncAt: snapshot.nextScheduledSyncAt,
      alreadyRunning: true,
      incomeRecords: snapshot.records.income.length,
      expenseRecords: snapshot.records.expense.length,
      error: null,
    };
  }

  const preSnapshot = await getCentralStoreSnapshot({ bypassCache: true, includeLogs: true });
  const latestSuccessAt = getLatestSuccessfulSyncTimestamp(preSnapshot);
  if (cooldownMs > 0 && latestSuccessAt) {
    const parsedMs = Date.parse(latestSuccessAt);
    if (Number.isFinite(parsedMs) && Date.now() - parsedMs < cooldownMs) {
      return {
        httpStatus: 200,
        syncStatus: 'skipped_cooldown',
        runId: preSnapshot.syncLogs.find((l) => l.status === 'success')?.id ?? null,
        lastSuccessfulSyncAt: latestSuccessAt,
        nextScheduledSyncAt: preSnapshot.nextScheduledSyncAt,
        alreadyRunning: false,
        incomeRecords: preSnapshot.records.income.length,
        expenseRecords: preSnapshot.records.expense.length,
        error: null,
      };
    }
  }

  try {
    const result = await runGoogleSheetsSync({
      target: 'all',
      trigger: 'scheduled',
      triggeredBy: 'scheduled-webhook',
      sheetsOptions: options?.sheetsOptions,
      skipOAuthCheckForTest: options?.skipOAuthCheckForTest,
    });

    const httpStatus = result.status === 'success' ? 200 : 502;
    return {
      httpStatus,
      syncStatus: result.status,
      runId: result.logEntry.id,
      lastSuccessfulSyncAt: result.lastSuccessfulSyncAt,
      nextScheduledSyncAt: result.nextScheduledSyncAt,
      alreadyRunning: false,
      incomeRecords: result.incomeRecords,
      expenseRecords: result.expenseRecords,
      error: result.errorMessage,
    };
  } catch (error) {
    if (error instanceof SyncLockConflictError) {
      const snapshot = await getCentralStoreSnapshot({ bypassCache: true, includeLogs: true });
      return {
        httpStatus: 200,
        syncStatus: 'already_running',
        runId: null,
        lastSuccessfulSyncAt: getLatestSuccessfulSyncTimestamp(snapshot),
        nextScheduledSyncAt: snapshot.nextScheduledSyncAt,
        alreadyRunning: true,
        incomeRecords: snapshot.records.income.length,
        expenseRecords: snapshot.records.expense.length,
        error: null,
      };
    }

    const message =
      error instanceof Error ? error.message : 'Unable to execute scheduled synchronisation.';
    const snapshot = await getCentralStoreSnapshot({ includeLogs: true }).catch(() => null);
    return {
      httpStatus: 500,
      syncStatus: 'failed',
      runId: null,
      lastSuccessfulSyncAt: snapshot ? getLatestSuccessfulSyncTimestamp(snapshot) : null,
      nextScheduledSyncAt: snapshot?.nextScheduledSyncAt ?? null,
      alreadyRunning: false,
      incomeRecords: snapshot?.records.income.length ?? 0,
      expenseRecords: snapshot?.records.expense.length ?? 0,
      error: message,
    };
  }
}

/**
 * Starts secure backend automatic synchronization (default every 5 minutes)
 * whenever Google OAuth is connected with an offline refresh token.
 * Coordinates across instances via Firestore distributed locks and nextScheduledSyncAt.
 */
export function startScheduledSyncLoop(): void {
  if (scheduledTimer) return;
  const intervalMinutes = getSyncIntervalMinutes();
  if (intervalMinutes < 5) return;

  scheduledTimer = setInterval(() => {
    void (async () => {
      try {
        if (localSyncInFlight) return;
        const oauthStatus = await getGoogleSheetsOAuthStatus();
        if (!oauthStatus.connected || !oauthStatus.hasRefreshToken) return;

        const snapshot = await getCentralStoreSnapshot({ bypassCache: true });
        if (snapshot.nextScheduledSyncAt) {
          const nextMs = Date.parse(snapshot.nextScheduledSyncAt);
          if (Number.isFinite(nextMs) && nextMs - Date.now() > 20_000) {
            return;
          }
        }

        if (await isDistributedSyncLockActive(true)) return;

        await runGoogleSheetsSync({
          target: 'all',
          trigger: 'scheduled',
          triggeredBy: 'backend-5min-scheduler',
        });
      } catch (err) {
        if (!(err instanceof SyncLockConflictError)) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn('Scheduled sync tick skipped:', msg);
        }
      }
    })();
  }, intervalMinutes * 60 * 1000);

  if (typeof scheduledTimer.unref === 'function') {
    scheduledTimer.unref();
  }
}
