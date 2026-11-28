import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

export const BACKEND_COLLECTIONS = {
  OAUTH: '_backend_google_oauth',
  OAUTH_STATES: '_backend_oauth_states',
  SYNC_STATE: '_backend_sync_state',
  SYNC_CHUNKS: '_backend_sync_chunks',
} as const;

export const OAUTH_TOKEN_DOC_ID = 'master_sheets';
export const SYNC_MASTER_DOC_ID = 'master_sheet';
export const SYNC_LOGS_DOC_ID = 'logs';

export interface StorageHealthStatus {
  backend: 'firestore';
  projectId: string;
  databaseId: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  lastVerifiedAt: string | null;
  lastWriteAt: string | null;
  lastError: string | null;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;

let cachedDb: Firestore | null = null;

const healthState: StorageHealthStatus = {
  backend: 'firestore',
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
  status: 'healthy',
  lastVerifiedAt: null,
  lastWriteAt: null,
  lastError: null,
};

export function getFirebaseProjectConfig(): { projectId: string; databaseId: string } {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
  };
}

export function getAdminApp(): App {
  return getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
}

export function getAdminFirestore(): Firestore {
  if (cachedDb) {
    return cachedDb;
  }

  const app = getAdminApp();
  const dbId = firebaseConfig.firestoreDatabaseId?.trim();
  const db = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);

  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Ignore if settings were already locked in a prior hot reload
  }

  cachedDb = db;
  return cachedDb;
}

export function recordStorageReadSuccess(): void {
  healthState.status = 'healthy';
  healthState.lastVerifiedAt = new Date().toISOString();
  healthState.lastError = null;
}

export function recordStorageWriteSuccess(): void {
  const now = new Date().toISOString();
  healthState.status = 'healthy';
  healthState.lastVerifiedAt = now;
  healthState.lastWriteAt = now;
  healthState.lastError = null;
}

export function recordStorageError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const isPermissionOrUnavailable =
    /PERMISSION_DENIED|UNAVAILABLE|DEADLINE_EXCEEDED/i.test(message);
  healthState.status = isPermissionOrUnavailable ? 'unavailable' : 'degraded';
  healthState.lastError = message;
}

export function getStorageHealthStatus(): StorageHealthStatus {
  return { ...healthState };
}

/**
 * Performs a lightweight non-destructive read check against the central sync metadata doc.
 */
export async function verifyFirestoreStorageHealth(): Promise<StorageHealthStatus> {
  try {
    const db = getAdminFirestore();
    await db.collection(BACKEND_COLLECTIONS.SYNC_STATE).doc(SYNC_MASTER_DOC_ID).get();
    recordStorageReadSuccess();
  } catch (error) {
    recordStorageError(error);
  }
  return getStorageHealthStatus();
}
