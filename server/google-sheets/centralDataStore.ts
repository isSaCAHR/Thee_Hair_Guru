import crypto from 'node:crypto';
import {
  BACKEND_COLLECTIONS,
  getAdminFirestore,
  recordStorageError,
  recordStorageReadSuccess,
  recordStorageWriteSuccess,
  SYNC_LOGS_DOC_ID,
  SYNC_MASTER_DOC_ID,
} from './firestoreAdmin';
import { EXPECTED_WORKSHEETS, MASTER_SPREADSHEET_ID } from './googleAuth';
import type {
  CentralSyncStoreSnapshot,
  DataHealthSummary,
  DataQualityFlag,
  DistributedSyncLockState,
  NormalizedSheetRecord,
  SheetSourceKey,
  SheetSourceState,
  SyncLogEntry,
} from './types';

const META_CACHE_TTL_MS = 10_000;
const CHUNK_MAX_RECORDS = 150;
const CHUNK_TARGET_BYTES = 450_000;

interface FirestoreSyncMasterDoc {
  schemaVersion: 1;
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  detectedWorksheets: string[];
  activeSnapshotVersion: number;
  incomeChunkVersion: number;
  expenseChunkVersion: number;
  incomeChunkCount: number;
  expenseChunkCount: number;
  incomeDataHash: string | null;
  expenseDataHash: string | null;
  sources: {
    income: SheetSourceState;
    expense: SheetSourceState;
  };
  totalSyncFailures: number;
  nextScheduledSyncAt: string | null;
  updatedAt: string | null;
  lock: DistributedSyncLockState;
}

interface FirestoreSyncLogsDoc {
  items: SyncLogEntry[];
  updatedAt: string | null;
}

interface FirestoreSyncChunkDoc {
  snapshotVersion: number;
  source: SheetSourceKey;
  chunkIndex: number;
  totalChunks: number;
  records: NormalizedSheetRecord[];
  createdAt: string;
}

interface CachedStoreState {
  snapshot: CentralSyncStoreSnapshot;
  incomeChunkVersion: number;
  expenseChunkVersion: number;
  incomeDataHash: string | null;
  expenseDataHash: string | null;
  metaFetchedAtMs: number;
  logsFetchedAtMs: number;
  lock: DistributedSyncLockState;
}

let memoryCache: CachedStoreState | null = null;

function createEmptyLock(): DistributedSyncLockState {
  return {
    owner: null,
    acquiredAt: null,
    expiresAtMs: null,
    trigger: null,
  };
}

function createInitialSourceState(sourceKey: SheetSourceKey): SheetSourceState {
  return {
    sourceKey,
    displayName: sourceKey === 'income' ? 'Income Data' : 'Expense Data',
    expectedWorksheetName: EXPECTED_WORKSHEETS[sourceKey],
    detectedWorksheetFound: false,
    connectionStatus: 'not_configured',
    headers: [],
    headerMapping: {
      submissionIdHeader: null,
      dateHeader: null,
      amountHeader: null,
    },
    recordCount: 0,
    emptyRowsSkipped: 0,
    validRecordCount: 0,
    lastSyncAt: null,
    lastSuccessfulSyncAt: null,
    lastSyncAdded: 0,
    lastSyncUpdated: 0,
    lastSyncUnchanged: 0,
    lastError: null,
  };
}

export function createInitialSnapshot(): CentralSyncStoreSnapshot {
  return {
    spreadsheetId: MASTER_SPREADSHEET_ID,
    spreadsheetTitle: null,
    detectedWorksheets: [],
    snapshotVersion: 0,
    sources: {
      income: createInitialSourceState('income'),
      expense: createInitialSourceState('expense'),
    },
    records: {
      income: [],
      expense: [],
    },
    syncLogs: [],
    totalSyncFailures: 0,
    nextScheduledSyncAt: null,
    updatedAt: null,
  };
}

function createInitialMasterDoc(): FirestoreSyncMasterDoc {
  return {
    schemaVersion: 1,
    spreadsheetId: MASTER_SPREADSHEET_ID,
    spreadsheetTitle: null,
    detectedWorksheets: [],
    activeSnapshotVersion: 0,
    incomeChunkVersion: 0,
    expenseChunkVersion: 0,
    incomeChunkCount: 0,
    expenseChunkCount: 0,
    incomeDataHash: null,
    expenseDataHash: null,
    sources: {
      income: createInitialSourceState('income'),
      expense: createInitialSourceState('expense'),
    },
    totalSyncFailures: 0,
    nextScheduledSyncAt: null,
    updatedAt: null,
    lock: createEmptyLock(),
  };
}

function masterDocRef() {
  return getAdminFirestore().collection(BACKEND_COLLECTIONS.SYNC_STATE).doc(SYNC_MASTER_DOC_ID);
}

function logsDocRef() {
  return getAdminFirestore().collection(BACKEND_COLLECTIONS.SYNC_STATE).doc(SYNC_LOGS_DOC_ID);
}

function chunksCollectionRef() {
  return getAdminFirestore().collection(BACKEND_COLLECTIONS.SYNC_CHUNKS);
}

function buildChunkDocId(version: number, source: SheetSourceKey, chunkIndex: number): string {
  return `v${version}_${source}_${chunkIndex}`;
}

function computeRecordsHash(records: NormalizedSheetRecord[]): string {
  const hash = crypto.createHash('sha256');
  hash.update(String(records.length));
  for (const rec of records) {
    hash.update('|');
    hash.update(rec.recordKey);
    hash.update(':');
    hash.update(rec.contentHash);
    hash.update(':');
    hash.update(rec.flags.join(','));
  }
  return hash.digest('hex');
}

function chunkRecordsForFirestore(
  records: NormalizedSheetRecord[],
  source: SheetSourceKey,
  snapshotVersion: number,
  createdAt: string
): Array<{ id: string; doc: FirestoreSyncChunkDoc }> {
  if (records.length === 0) {
    return [];
  }

  const buckets: NormalizedSheetRecord[][] = [];
  let currentBucket: NormalizedSheetRecord[] = [];
  let currentBytes = 0;

  for (const rec of records) {
    const approxBytes = Buffer.byteLength(JSON.stringify(rec), 'utf-8');
    if (
      currentBucket.length > 0 &&
      (currentBucket.length >= CHUNK_MAX_RECORDS || currentBytes + approxBytes > CHUNK_TARGET_BYTES)
    ) {
      buckets.push(currentBucket);
      currentBucket = [];
      currentBytes = 0;
    }
    currentBucket.push(rec);
    currentBytes += approxBytes;
  }

  if (currentBucket.length > 0) {
    buckets.push(currentBucket);
  }

  const totalChunks = buckets.length;
  return buckets.map((bucket, chunkIndex) => ({
    id: buildChunkDocId(snapshotVersion, source, chunkIndex),
    doc: {
      snapshotVersion,
      source,
      chunkIndex,
      totalChunks,
      records: bucket,
      createdAt,
    },
  }));
}

async function fetchSourceChunks(
  source: SheetSourceKey,
  chunkVersion: number,
  chunkCount: number
): Promise<NormalizedSheetRecord[]> {
  if (chunkVersion <= 0 || chunkCount <= 0) {
    return [];
  }

  const db = getAdminFirestore();
  const refs = Array.from({ length: chunkCount }, (_, i) =>
    chunksCollectionRef().doc(buildChunkDocId(chunkVersion, source, i))
  );

  const snaps = await db.getAll(...refs);
  const combined: NormalizedSheetRecord[] = [];
  for (const snap of snaps) {
    if (!snap.exists) continue;
    const data = snap.data() as Partial<FirestoreSyncChunkDoc> | undefined;
    if (Array.isArray(data?.records)) {
      combined.push(...data.records);
    }
  }
  return combined;
}

async function cleanupSupersededChunks(
  source: SheetSourceKey,
  activeChunkVersion: number
): Promise<void> {
  try {
    const snap = await chunksCollectionRef()
      .where('source', '==', source)
      .where('snapshotVersion', '<', activeChunkVersion)
      .limit(200)
      .get();

    if (snap.empty) return;
    const batch = getAdminFirestore().batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  } catch {
    // Non-fatal background cleanup; old chunks are unreachable via active pointer
  }
}

export function resetInMemoryStoreCacheForTesting(): void {
  memoryCache = null;
}

/**
 * Retrieves the central synchronized dataset snapshot from Firestore with cross-instance
 * version checking so unchanged snapshots are served from process memory (minimizing read units).
 */
export async function getCentralStoreSnapshot(options: {
  bypassCache?: boolean;
  includeLogs?: boolean;
} = {}): Promise<CentralSyncStoreSnapshot> {
  const nowMs = Date.now();
  const includeLogs = options.includeLogs ?? false;

  if (
    !options.bypassCache &&
    memoryCache &&
    nowMs - memoryCache.metaFetchedAtMs < META_CACHE_TTL_MS &&
    (!includeLogs || nowMs - memoryCache.logsFetchedAtMs < META_CACHE_TTL_MS)
  ) {
    return memoryCache.snapshot;
  }

  try {
    const masterSnap = await masterDocRef().get();
    recordStorageReadSuccess();

    if (!masterSnap.exists) {
      const initial = createInitialSnapshot();
      memoryCache = {
        snapshot: initial,
        incomeChunkVersion: 0,
        expenseChunkVersion: 0,
        incomeDataHash: null,
        expenseDataHash: null,
        metaFetchedAtMs: nowMs,
        logsFetchedAtMs: nowMs,
        lock: createEmptyLock(),
      };
      return initial;
    }

    const master = masterSnap.data() as Partial<FirestoreSyncMasterDoc>;
    const activeVersion =
      typeof master.activeSnapshotVersion === 'number' ? master.activeSnapshotVersion : 0;
    const incomeChunkVersion =
      typeof master.incomeChunkVersion === 'number' ? master.incomeChunkVersion : 0;
    const expenseChunkVersion =
      typeof master.expenseChunkVersion === 'number' ? master.expenseChunkVersion : 0;
    const incomeChunkCount =
      typeof master.incomeChunkCount === 'number' ? master.incomeChunkCount : 0;
    const expenseChunkCount =
      typeof master.expenseChunkCount === 'number' ? master.expenseChunkCount : 0;

    const canReuseIncomeRecords =
      memoryCache !== null && memoryCache.incomeChunkVersion === incomeChunkVersion;
    const canReuseExpenseRecords =
      memoryCache !== null && memoryCache.expenseChunkVersion === expenseChunkVersion;

    const [incomeRecords, expenseRecords] = await Promise.all([
      canReuseIncomeRecords
        ? Promise.resolve(memoryCache!.snapshot.records.income)
        : fetchSourceChunks('income', incomeChunkVersion, incomeChunkCount),
      canReuseExpenseRecords
        ? Promise.resolve(memoryCache!.snapshot.records.expense)
        : fetchSourceChunks('expense', expenseChunkVersion, expenseChunkCount),
    ]);

    let syncLogs = memoryCache?.snapshot.syncLogs ?? [];
    let logsFetchedAtMs = memoryCache?.logsFetchedAtMs ?? 0;

    const shouldFetchLogs =
      includeLogs ||
      !memoryCache ||
      memoryCache.snapshot.snapshotVersion !== activeVersion ||
      memoryCache.snapshot.updatedAt !== (master.updatedAt ?? null);

    if (shouldFetchLogs) {
      const logsSnap = await logsDocRef().get();
      if (logsSnap.exists) {
        const logsData = logsSnap.data() as Partial<FirestoreSyncLogsDoc> | undefined;
        syncLogs = Array.isArray(logsData?.items) ? logsData.items : [];
      } else {
        syncLogs = [];
      }
      logsFetchedAtMs = nowMs;
    }

    recordStorageReadSuccess();

    const snapshot: CentralSyncStoreSnapshot = {
      spreadsheetId: MASTER_SPREADSHEET_ID,
      spreadsheetTitle: master.spreadsheetTitle ?? null,
      detectedWorksheets: Array.isArray(master.detectedWorksheets) ? master.detectedWorksheets : [],
      snapshotVersion: activeVersion,
      sources: {
        income: master.sources?.income ?? createInitialSourceState('income'),
        expense: master.sources?.expense ?? createInitialSourceState('expense'),
      },
      records: {
        income: incomeRecords,
        expense: expenseRecords,
      },
      syncLogs,
      totalSyncFailures:
        typeof master.totalSyncFailures === 'number' ? master.totalSyncFailures : 0,
      nextScheduledSyncAt: master.nextScheduledSyncAt ?? null,
      updatedAt: master.updatedAt ?? null,
    };

    memoryCache = {
      snapshot,
      incomeChunkVersion,
      expenseChunkVersion,
      incomeDataHash: master.incomeDataHash ?? null,
      expenseDataHash: master.expenseDataHash ?? null,
      metaFetchedAtMs: nowMs,
      logsFetchedAtMs,
      lock: master.lock ?? createEmptyLock(),
    };

    return snapshot;
  } catch (error) {
    recordStorageError(error);
    console.error('Failed to read central snapshot from Firestore:', error);
    if (memoryCache) {
      return memoryCache.snapshot;
    }
    return createInitialSnapshot();
  }
}

/**
 * Persists metadata, sync logs, and changed record chunks into Firestore using
 * atomic active-snapshot pointers so concurrent readers never observe partial updates.
 */
export async function persistCentralStoreSnapshot(next: CentralSyncStoreSnapshot): Promise<void> {
  const db = getAdminFirestore();
  const nowIso = next.updatedAt ?? new Date().toISOString();
  const nextIncomeHash = computeRecordsHash(next.records.income);
  const nextExpenseHash = computeRecordsHash(next.records.expense);

  try {
    const existingSnap = await masterDocRef().get();
    const existing = existingSnap.exists
      ? (existingSnap.data() as Partial<FirestoreSyncMasterDoc>)
      : createInitialMasterDoc();

    const prevVersion =
      typeof existing.activeSnapshotVersion === 'number' ? existing.activeSnapshotVersion : 0;
    const prevIncomeChunkVersion =
      typeof existing.incomeChunkVersion === 'number' ? existing.incomeChunkVersion : 0;
    const prevExpenseChunkVersion =
      typeof existing.expenseChunkVersion === 'number' ? existing.expenseChunkVersion : 0;

    const incomeChanged =
      existing.incomeDataHash !== nextIncomeHash ||
      (prevIncomeChunkVersion === 0 && next.records.income.length > 0);
    const expenseChanged =
      existing.expenseDataHash !== nextExpenseHash ||
      (prevExpenseChunkVersion === 0 && next.records.expense.length > 0);

    const anyRecordsChanged = incomeChanged || expenseChanged;
    const targetVersion = anyRecordsChanged ? prevVersion + 1 : prevVersion;

    const nextIncomeChunkVersion =
      next.records.income.length === 0
        ? 0
        : incomeChanged
          ? targetVersion
          : prevIncomeChunkVersion;
    const nextExpenseChunkVersion =
      next.records.expense.length === 0
        ? 0
        : expenseChanged
          ? targetVersion
          : prevExpenseChunkVersion;

    const incomeChunks = incomeChanged
      ? chunkRecordsForFirestore(next.records.income, 'income', targetVersion, nowIso)
      : [];
    const expenseChunks = expenseChanged
      ? chunkRecordsForFirestore(next.records.expense, 'expense', targetVersion, nowIso)
      : [];

    const allChunksToWrite = [...incomeChunks, ...expenseChunks];
    for (let i = 0; i < allChunksToWrite.length; i += 200) {
      const batch = db.batch();
      const slice = allChunksToWrite.slice(i, i + 200);
      for (const item of slice) {
        batch.set(chunksCollectionRef().doc(item.id), item.doc);
      }
      await batch.commit();
    }

    const nextIncomeChunkCount =
      next.records.income.length === 0
        ? 0
        : incomeChanged
          ? incomeChunks.length
          : (existing.incomeChunkCount ?? 0);
    const nextExpenseChunkCount =
      next.records.expense.length === 0
        ? 0
        : expenseChanged
          ? expenseChunks.length
          : (existing.expenseChunkCount ?? 0);

    // Atomically flip the active-snapshot pointer while preserving any active distributed lock
    await db.runTransaction(async (tx) => {
      const latestSnap = await tx.get(masterDocRef());
      const latest = latestSnap.exists
        ? (latestSnap.data() as Partial<FirestoreSyncMasterDoc>)
        : createInitialMasterDoc();

      const updatedMaster: FirestoreSyncMasterDoc = {
        schemaVersion: 1,
        spreadsheetId: MASTER_SPREADSHEET_ID,
        spreadsheetTitle: next.spreadsheetTitle,
        detectedWorksheets: next.detectedWorksheets,
        activeSnapshotVersion: targetVersion,
        incomeChunkVersion: nextIncomeChunkVersion,
        expenseChunkVersion: nextExpenseChunkVersion,
        incomeChunkCount: nextIncomeChunkCount,
        expenseChunkCount: nextExpenseChunkCount,
        incomeDataHash: nextIncomeHash,
        expenseDataHash: nextExpenseHash,
        sources: next.sources,
        totalSyncFailures: next.totalSyncFailures,
        nextScheduledSyncAt: next.nextScheduledSyncAt,
        updatedAt: nowIso,
        lock: latest.lock ?? createEmptyLock(),
      };

      tx.set(masterDocRef(), updatedMaster);
    });

    const logsPayload: FirestoreSyncLogsDoc = {
      items: next.syncLogs.slice(0, 25),
      updatedAt: nowIso,
    };
    await logsDocRef().set(logsPayload);

    recordStorageWriteSuccess();

    const finalizedSnapshot: CentralSyncStoreSnapshot = {
      ...next,
      snapshotVersion: targetVersion,
      updatedAt: nowIso,
    };

    memoryCache = {
      snapshot: finalizedSnapshot,
      incomeChunkVersion: nextIncomeChunkVersion,
      expenseChunkVersion: nextExpenseChunkVersion,
      incomeDataHash: nextIncomeHash,
      expenseDataHash: nextExpenseHash,
      metaFetchedAtMs: Date.now(),
      logsFetchedAtMs: Date.now(),
      lock: memoryCache?.lock ?? createEmptyLock(),
    };

    if (incomeChanged && nextIncomeChunkVersion > 0) {
      void cleanupSupersededChunks('income', nextIncomeChunkVersion);
    }
    if (expenseChanged && nextExpenseChunkVersion > 0) {
      void cleanupSupersededChunks('expense', nextExpenseChunkVersion);
    }
  } catch (error) {
    recordStorageError(error);
    console.error('Failed to persist central snapshot to Firestore:', error);
    throw error;
  }
}

/**
 * Acquires a Firestore transaction-based distributed synchronization lock with owner and lease expiry.
 */
export async function acquireDistributedSyncLock(params: {
  owner: string;
  trigger: 'manual' | 'scheduled';
  ttlMs?: number;
}): Promise<{ acquired: boolean; lock: DistributedSyncLockState }> {
  const db = getAdminFirestore();
  const ttlMs = params.ttlMs ?? 180_000;

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(masterDocRef());
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      if (!snap.exists) {
        const initial = createInitialMasterDoc();
        initial.lock = {
          owner: params.owner,
          acquiredAt: nowIso,
          expiresAtMs: nowMs + ttlMs,
          trigger: params.trigger,
        };
        tx.set(masterDocRef(), initial);
        return { acquired: true, lock: initial.lock };
      }

      const data = snap.data() as Partial<FirestoreSyncMasterDoc>;
      const currentLock = data.lock ?? createEmptyLock();

      if (
        currentLock.owner &&
        typeof currentLock.expiresAtMs === 'number' &&
        currentLock.expiresAtMs > nowMs
      ) {
        return { acquired: false, lock: currentLock };
      }

      const nextLock: DistributedSyncLockState = {
        owner: params.owner,
        acquiredAt: nowIso,
        expiresAtMs: nowMs + ttlMs,
        trigger: params.trigger,
      };
      tx.update(masterDocRef(), { lock: nextLock });
      return { acquired: true, lock: nextLock };
    });

    recordStorageWriteSuccess();
    if (memoryCache) {
      memoryCache.lock = result.lock;
    }
    return result;
  } catch (error) {
    recordStorageError(error);
    throw error;
  }
}

/**
 * Releases the distributed synchronization lock only if still owned by the caller instance.
 */
export async function releaseDistributedSyncLock(owner: string): Promise<void> {
  const db = getAdminFirestore();
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(masterDocRef());
      if (!snap.exists) return;
      const data = snap.data() as Partial<FirestoreSyncMasterDoc>;
      if (data.lock?.owner === owner) {
        tx.update(masterDocRef(), { lock: createEmptyLock() });
      }
    });
    recordStorageWriteSuccess();
    if (memoryCache && memoryCache.lock.owner === owner) {
      memoryCache.lock = createEmptyLock();
    }
  } catch (error) {
    recordStorageError(error);
    console.warn('Unable to release distributed sync lock cleanly:', error);
  }
}

/**
 * Checks whether any instance currently holds a valid (non-expired) distributed sync lock.
 */
export async function isDistributedSyncLockActive(bypassCache = false): Promise<boolean> {
  if (
    !bypassCache &&
    memoryCache &&
    Date.now() - memoryCache.metaFetchedAtMs < 3_000
  ) {
    const lock = memoryCache.lock;
    return Boolean(lock.owner && lock.expiresAtMs && lock.expiresAtMs > Date.now());
  }

  try {
    const snap = await masterDocRef().get();
    recordStorageReadSuccess();
    if (!snap.exists) return false;
    const data = snap.data() as Partial<FirestoreSyncMasterDoc>;
    const lock = data.lock ?? createEmptyLock();
    if (memoryCache) {
      memoryCache.lock = lock;
      memoryCache.metaFetchedAtMs = Date.now();
    }
    return Boolean(lock.owner && lock.expiresAtMs && lock.expiresAtMs > Date.now());
  } catch (error) {
    recordStorageError(error);
    return false;
  }
}

/**
 * Persists nextScheduledSyncAt in Firestore without disturbing snapshot data or locks.
 */
export async function persistNextScheduledSyncAt(nextScheduledSyncAt: string | null): Promise<void> {
  const db = getAdminFirestore();
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(masterDocRef());
      if (!snap.exists) {
        const initial = createInitialMasterDoc();
        initial.nextScheduledSyncAt = nextScheduledSyncAt;
        tx.set(masterDocRef(), initial);
      } else {
        tx.update(masterDocRef(), { nextScheduledSyncAt });
      }
    });
    recordStorageWriteSuccess();
    if (memoryCache) {
      memoryCache.snapshot.nextScheduledSyncAt = nextScheduledSyncAt;
    }
  } catch (error) {
    recordStorageError(error);
  }
}

export function computeDataHealthSummary(snapshot: CentralSyncStoreSnapshot): DataHealthSummary {
  const allRecords: NormalizedSheetRecord[] = [
    ...snapshot.records.income,
    ...snapshot.records.expense,
  ];

  let validRecords = 0;
  let missingSubmissionIds = 0;
  let potentialDuplicates = 0;
  let missingDates = 0;
  let invalidDates = 0;
  let missingMonetaryValues = 0;
  let invalidMonetaryValues = 0;
  let suspiciousAmounts = 0;

  for (const record of allRecords) {
    if (record.isValid) validRecords++;
    if (record.flags.includes('missing_submission_id')) missingSubmissionIds++;
    if (record.flags.includes('duplicate_submission_id')) potentialDuplicates++;
    if (record.flags.includes('missing_date')) missingDates++;
    if (record.flags.includes('invalid_date')) invalidDates++;
    if (record.flags.includes('missing_amount')) missingMonetaryValues++;
    if (record.flags.includes('invalid_amount')) invalidMonetaryValues++;
    if (record.flags.includes('negative_or_zero_amount')) suspiciousAmounts++;
  }

  return {
    totalIncomeRecords: snapshot.records.income.length,
    totalExpenseRecords: snapshot.records.expense.length,
    validRecords,
    missingSubmissionIds,
    potentialDuplicates,
    missingDates,
    invalidDates,
    missingMonetaryValues,
    invalidMonetaryValues,
    suspiciousAmounts,
    synchronisationFailures: snapshot.totalSyncFailures,
  };
}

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

export async function queryFlaggedRecords(params: {
  filter?: HealthIssueFilter;
  source?: SheetSourceKey | 'all';
  limit?: number;
}): Promise<{ totalMatching: number; items: NormalizedSheetRecord[] }> {
  const snapshot = await getCentralStoreSnapshot();
  const source = params.source ?? 'all';
  const filter = params.filter ?? 'all_issues';
  const limit = Math.min(Math.max(params.limit ?? 100, 1), 250);

  const pool =
    source === 'income'
      ? snapshot.records.income
      : source === 'expense'
        ? snapshot.records.expense
        : [...snapshot.records.income, ...snapshot.records.expense];

  const matching = pool.filter((record) => {
    if (record.flags.length === 0) return false;
    if (filter === 'all_issues') return true;
    return record.flags.includes(filter as DataQualityFlag);
  });

  return {
    totalMatching: matching.length,
    items: matching.slice(0, limit),
  };
}
