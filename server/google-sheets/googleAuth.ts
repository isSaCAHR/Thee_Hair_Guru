import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BACKEND_COLLECTIONS,
  getAdminFirestore,
  OAUTH_TOKEN_DOC_ID,
  recordStorageError,
  recordStorageReadSuccess,
  recordStorageWriteSuccess,
} from './firestoreAdmin';

export const MASTER_SPREADSHEET_ID =
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() ||
  '1aJsMMjtR57Q58l9BSkJOoK-xFOIwGcGSiV9YhhRFJk4';

export const EXPECTED_WORKSHEETS = {
  income: 'Income_Data',
  expense: 'Expesence_Data',
} as const;

export const GOOGLE_OAUTH_CALLBACK_PATH = '/api/data-sources/oauth/callback';

// Minimum read-only Google Sheets permission + OIDC email solely to identify the connected account
export const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'openid',
  'email',
] as const;

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v2/userinfo';

const LEGACY_TOKEN_STORE_FILE = path.resolve(
  process.cwd(),
  '.data',
  'google-oauth-tokens.enc.json'
);

const INSTANCE_ID = `${os.hostname()}-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
const CACHE_TTL_MS = 5_000;
const REFRESH_LOCK_TTL_MS = 25_000;

export type OAuthConnectionState =
  | 'oauth_not_configured'
  | 'disconnected'
  | 'connected'
  | 'token_expired';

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
  scopes: readonly string[];
  configurationError: string | null;
  tokenError: string | null;
}

interface GoogleOAuthClientConfig {
  clientId: string;
  clientSecret: string;
}

interface StoredOAuthTokenBundle {
  connectedEmail: string | null;
  connectedAt: string;
  connectedBy: string;
  lastRefreshedAt: string | null;
  scope: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAtMs: number;
  tokenError: string | null;
}

interface EncryptedTokenEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

interface FirestoreOAuthTokenDoc {
  v: 1;
  envelope: EncryptedTokenEnvelope | null;
  version: number;
  updatedAt: string;
  refreshLockOwner: string | null;
  refreshLockExpiresAtMs: number | null;
}

interface PendingOAuthState {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  initiatedByUid: string;
  initiatedByEmail: string | null;
  createdAtMs: number;
  expiresAtMs: number;
}

let cachedBundle: StoredOAuthTokenBundle | null | undefined = undefined;
let cachedBundleLoadedAtMs = 0;
let refreshInFlight: Promise<string> | null = null;

function getOAuthClientConfig(): { config: GoogleOAuthClientConfig | null; error: string | null } {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();

  if (clientId && clientSecret) {
    return {
      config: { clientId, clientSecret },
      error: null,
    };
  }

  if (clientId || clientSecret) {
    return {
      config: null,
      error:
        'Incomplete Google OAuth 2.0 configuration: both GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET must be set in backend secrets.',
    };
  }

  return {
    config: null,
    error:
      'Google OAuth 2.0 credentials (GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET) are not configured in backend secrets.',
  };
}

export function getOAuthRedirectUri(fallbackOrigin?: string): string {
  const explicit = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (explicit) {
    return explicit;
  }

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return `${appUrl.replace(/\/+$/, '')}${GOOGLE_OAUTH_CALLBACK_PATH}`;
  }

  if (fallbackOrigin && /^https?:\/\//i.test(fallbackOrigin)) {
    return `${fallbackOrigin.replace(/\/+$/, '')}${GOOGLE_OAUTH_CALLBACK_PATH}`;
  }

  return `http://localhost:3000${GOOGLE_OAUTH_CALLBACK_PATH}`;
}

function getEncryptionSecretMaterial(): string | null {
  const dedicated = process.env.GOOGLE_OAUTH_TOKEN_ENCRYPTION_KEY?.trim();
  if (dedicated) return dedicated;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (clientSecret) return clientSecret;
  return null;
}

function encryptBundle(
  bundle: StoredOAuthTokenBundle,
  secretMaterial: string
): EncryptedTokenEnvelope {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secretMaterial, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  const plaintext = Buffer.from(JSON.stringify(bundle), 'utf-8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    alg: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptBundle(
  envelope: EncryptedTokenEnvelope,
  secretMaterial: string
): StoredOAuthTokenBundle {
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const key = crypto.scryptSync(secretMaterial, salt, 32);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf-8')) as StoredOAuthTokenBundle;
}

function tokenDocRef() {
  return getAdminFirestore().collection(BACKEND_COLLECTIONS.OAUTH).doc(OAUTH_TOKEN_DOC_ID);
}

function stateCollectionRef() {
  return getAdminFirestore().collection(BACKEND_COLLECTIONS.OAUTH_STATES);
}

async function loadStoredBundle(bypassCache = false): Promise<StoredOAuthTokenBundle | null> {
  const now = Date.now();
  if (!bypassCache && cachedBundle !== undefined && now - cachedBundleLoadedAtMs < CACHE_TTL_MS) {
    return cachedBundle;
  }

  const secretMaterial = getEncryptionSecretMaterial();
  if (!secretMaterial) {
    cachedBundle = null;
    cachedBundleLoadedAtMs = now;
    return null;
  }

  try {
    const snap = await tokenDocRef().get();
    recordStorageReadSuccess();
    if (!snap.exists) {
      cachedBundle = null;
      cachedBundleLoadedAtMs = now;
      return null;
    }

    const doc = snap.data() as Partial<FirestoreOAuthTokenDoc> | undefined;
    const envelope = doc?.envelope;
    if (envelope?.v === 1 && envelope?.alg === 'aes-256-gcm' && envelope.ciphertext) {
      cachedBundle = decryptBundle(envelope, secretMaterial);
      cachedBundleLoadedAtMs = now;
      return cachedBundle;
    }
  } catch (error) {
    recordStorageError(error);
    console.warn('Unable to load/decrypt Google OAuth token bundle from Firestore:', error);
    if (cachedBundle !== undefined) {
      return cachedBundle;
    }
  }

  cachedBundle = null;
  cachedBundleLoadedAtMs = now;
  return null;
}

async function saveStoredBundle(
  bundle: StoredOAuthTokenBundle,
  options: { releaseRefreshLock?: boolean } = {}
): Promise<void> {
  const secretMaterial = getEncryptionSecretMaterial();
  if (!secretMaterial) {
    throw new Error('Cannot encrypt OAuth tokens without backend OAuth secret material.');
  }

  const envelope = encryptBundle(bundle, secretMaterial);
  const db = getAdminFirestore();
  const ref = tokenDocRef();

  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? (snap.data() as Partial<FirestoreOAuthTokenDoc>) : undefined;
      const nextVersion = (typeof existing?.version === 'number' ? existing.version : 0) + 1;

      const payload: FirestoreOAuthTokenDoc = {
        v: 1,
        envelope,
        version: nextVersion,
        updatedAt: new Date().toISOString(),
        refreshLockOwner: options.releaseRefreshLock ? null : (existing?.refreshLockOwner ?? null),
        refreshLockExpiresAtMs: options.releaseRefreshLock
          ? null
          : (existing?.refreshLockExpiresAtMs ?? null),
      };

      tx.set(ref, payload);
    });
    recordStorageWriteSuccess();
    cachedBundle = bundle;
    cachedBundleLoadedAtMs = Date.now();
  } catch (error) {
    recordStorageError(error);
    throw error;
  }
}

async function releaseRefreshLockIfOwned(): Promise<void> {
  const db = getAdminFirestore();
  const ref = tokenDocRef();
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const doc = snap.data() as Partial<FirestoreOAuthTokenDoc>;
      if (doc.refreshLockOwner === INSTANCE_ID) {
        tx.update(ref, {
          refreshLockOwner: null,
          refreshLockExpiresAtMs: null,
        });
      }
    });
    recordStorageWriteSuccess();
  } catch (error) {
    recordStorageError(error);
  }
}

async function clearStoredBundle(): Promise<void> {
  cachedBundle = null;
  cachedBundleLoadedAtMs = Date.now();

  try {
    await tokenDocRef().delete();
    recordStorageWriteSuccess();
  } catch (error) {
    recordStorageError(error);
    console.warn('Unable to delete encrypted OAuth token bundle from Firestore:', error);
  }

  try {
    if (fs.existsSync(LEGACY_TOKEN_STORE_FILE)) {
      fs.rmSync(LEGACY_TOKEN_STORE_FILE, { force: true });
    }
  } catch {
    // Ignore legacy cleanup error
  }
}

export function resetInMemoryOAuthCacheForTesting(): void {
  cachedBundle = undefined;
  cachedBundleLoadedAtMs = 0;
  refreshInFlight = null;
}

async function purgeExpiredStatesBestEffort(): Promise<void> {
  try {
    const now = Date.now();
    const expiredSnap = await stateCollectionRef()
      .where('expiresAtMs', '<=', now)
      .limit(10)
      .get();

    if (expiredSnap.empty) return;
    const batch = getAdminFirestore().batch();
    for (const doc of expiredSnap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  } catch {
    // Best-effort housekeeping only
  }
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function extractEmailFromIdToken(idToken?: string): string | null {
  if (!idToken) return null;
  const parts = idToken.split('.');
  if (parts.length < 2) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf-8');
    const payload = JSON.parse(payloadJson) as { email?: string };
    return typeof payload.email === 'string' && payload.email.includes('@')
      ? payload.email.trim().toLowerCase()
      : null;
  } catch {
    return null;
  }
}

async function fetchConnectedGoogleEmail(
  accessToken: string,
  idToken?: string
): Promise<string | null> {
  const fromIdToken = extractEmailFromIdToken(idToken);
  if (fromIdToken) {
    return fromIdToken;
  }

  try {
    const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    if (response.ok) {
      const data = (await response.json()) as { email?: string };
      if (typeof data.email === 'string' && data.email.includes('@')) {
        return data.email.trim().toLowerCase();
      }
    }
  } catch {
    // Non-fatal: email display is informational
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Returns safe, non-sensitive OAuth 2.0 connection status for the Management UI.
 * Never exposes client secrets, access tokens, or refresh tokens.
 */
export async function getGoogleSheetsOAuthStatus(
  fallbackOrigin?: string,
  bypassCache = false
): Promise<GoogleSheetsOAuthStatus> {
  const { config, error } = getOAuthClientConfig();
  const redirectUri = getOAuthRedirectUri(fallbackOrigin);

  if (!config) {
    return {
      clientConfigured: false,
      connected: false,
      connectionState: 'oauth_not_configured',
      connectedEmail: null,
      connectedAt: null,
      connectedBy: null,
      lastRefreshedAt: null,
      tokenExpiresAt: null,
      hasRefreshToken: false,
      redirectUri,
      scopes: GOOGLE_OAUTH_SCOPES,
      configurationError: error,
      tokenError: null,
    };
  }

  const bundle = await loadStoredBundle(bypassCache);
  if (!bundle) {
    return {
      clientConfigured: true,
      connected: false,
      connectionState: 'disconnected',
      connectedEmail: null,
      connectedAt: null,
      connectedBy: null,
      lastRefreshedAt: null,
      tokenExpiresAt: null,
      hasRefreshToken: false,
      redirectUri,
      scopes: GOOGLE_OAUTH_SCOPES,
      configurationError: null,
      tokenError: null,
    };
  }

  const isExpiredWithoutRefresh = !bundle.refreshToken && bundle.expiresAtMs <= Date.now();
  const isTokenExpired = Boolean(bundle.tokenError) || isExpiredWithoutRefresh;

  return {
    clientConfigured: true,
    connected: !isTokenExpired,
    connectionState: isTokenExpired ? 'token_expired' : 'connected',
    connectedEmail: bundle.connectedEmail,
    connectedAt: bundle.connectedAt,
    connectedBy: bundle.connectedBy,
    lastRefreshedAt: bundle.lastRefreshedAt,
    tokenExpiresAt: new Date(bundle.expiresAtMs).toISOString(),
    hasRefreshToken: Boolean(bundle.refreshToken),
    redirectUri,
    scopes: GOOGLE_OAUTH_SCOPES,
    configurationError: null,
    tokenError:
      bundle.tokenError ??
      (isExpiredWithoutRefresh
        ? 'Access token expired and no refresh token was stored. Click Reconnect Google Account.'
        : null),
  };
}

/**
 * Starts the Google OAuth 2.0 Authorization Code + PKCE (S256) flow.
 * Persists single-use PKCE state centrally in Firestore so callbacks succeed across any instance.
 */
export async function createGoogleOAuthAuthorizationUrl(params: {
  initiatedByUid: string;
  initiatedByEmail: string | null;
  fallbackOrigin?: string;
}): Promise<{ authUrl: string; redirectUri: string }> {
  const { config, error } = getOAuthClientConfig();
  if (!config) {
    throw new Error(error ?? 'Google OAuth 2.0 client credentials are not configured.');
  }

  void purgeExpiredStatesBestEffort();

  const state = base64UrlEncode(crypto.randomBytes(32));
  const codeVerifier = base64UrlEncode(crypto.randomBytes(32));
  const codeChallenge = base64UrlEncode(
    crypto.createHash('sha256').update(codeVerifier).digest()
  );
  const redirectUri = getOAuthRedirectUri(params.fallbackOrigin);
  const nowMs = Date.now();

  const pendingState: PendingOAuthState = {
    state,
    codeVerifier,
    redirectUri,
    initiatedByUid: params.initiatedByUid,
    initiatedByEmail: params.initiatedByEmail,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + 10 * 60 * 1000,
  };

  try {
    await stateCollectionRef().doc(state).set(pendingState);
    recordStorageWriteSuccess();
  } catch (writeErr) {
    recordStorageError(writeErr);
    throw new Error('Unable to persist OAuth authorization state in Firestore.');
  }

  const query = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_OAUTH_SCOPES.join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    // Always show account chooser + consent so admin can connect a DIFFERENT Google account
    // and Google reliably issues an offline refresh_token.
    prompt: 'consent select_account',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return {
    authUrl: `${GOOGLE_AUTH_ENDPOINT}?${query.toString()}`,
    redirectUri,
  };
}

/**
 * Completes the Google OAuth 2.0 callback server-side: atomically consumes single-use CSRF/PKCE state
 * in Firestore, exchanges the authorization code with PKCE verifier, and persists encrypted tokens centrally.
 */
export async function completeGoogleOAuthCallback(params: {
  code: string;
  state: string;
}): Promise<{
  connectedEmail: string | null;
  connectedAt: string;
  hasRefreshToken: boolean;
}> {
  const db = getAdminFirestore();
  const stateRef = stateCollectionRef().doc(params.state);

  let consumed: { status: 'ok'; data: PendingOAuthState } | { status: 'invalid' | 'expired' };
  try {
    consumed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(stateRef);
      if (!snap.exists) {
        return { status: 'invalid' as const };
      }
      const data = snap.data() as PendingOAuthState;
      tx.delete(stateRef);
      if (!data || typeof data.expiresAtMs !== 'number' || data.expiresAtMs <= Date.now()) {
        return { status: 'expired' as const };
      }
      return { status: 'ok' as const, data };
    });
    recordStorageWriteSuccess();
  } catch (txErr) {
    recordStorageError(txErr);
    throw new Error('Unable to verify OAuth authorization state in Firestore.');
  }

  if (consumed.status !== 'ok') {
    throw new Error(
      'Invalid or expired OAuth authorization state. Please initiate the connection again from Management → Data Sources.'
    );
  }

  const pending = consumed.data;

  const { config, error } = getOAuthClientConfig();
  if (!config) {
    throw new Error(error ?? 'Google OAuth 2.0 credentials are not configured on the backend.');
  }

  const body = new URLSearchParams({
    code: params.code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: pending.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: pending.codeVerifier,
  });

  const tokenResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  const tokenPayload = (await tokenResponse.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    id_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenResponse.ok || !tokenPayload.access_token) {
    const detail =
      tokenPayload.error_description || tokenPayload.error || `HTTP ${tokenResponse.status}`;
    throw new Error(`Google OAuth token exchange failed: ${detail}`);
  }

  const connectedEmail = await fetchConnectedGoogleEmail(
    tokenPayload.access_token,
    tokenPayload.id_token
  );

  const existingBundle = await loadStoredBundle(true);
  const sameAccount =
    existingBundle?.connectedEmail &&
    connectedEmail &&
    existingBundle.connectedEmail.toLowerCase() === connectedEmail.toLowerCase();

  const refreshToken =
    tokenPayload.refresh_token ?? (sameAccount ? existingBundle?.refreshToken ?? null : null);

  const nowIso = new Date().toISOString();
  const expiresInSec =
    typeof tokenPayload.expires_in === 'number' && tokenPayload.expires_in > 0
      ? tokenPayload.expires_in
      : 3600;

  const nextBundle: StoredOAuthTokenBundle = {
    connectedEmail,
    connectedAt: nowIso,
    connectedBy: pending.initiatedByEmail
      ? `${pending.initiatedByEmail} (${pending.initiatedByUid})`
      : pending.initiatedByUid,
    lastRefreshedAt: null,
    scope: tokenPayload.scope ?? GOOGLE_OAUTH_SCOPES.join(' '),
    accessToken: tokenPayload.access_token,
    refreshToken,
    expiresAtMs: Date.now() + expiresInSec * 1000,
    tokenError: null,
  };

  await saveStoredBundle(nextBundle, { releaseRefreshLock: true });

  return {
    connectedEmail,
    connectedAt: nowIso,
    hasRefreshToken: Boolean(refreshToken),
  };
}

/**
 * Refreshes the Google Sheets OAuth 2.0 access token using the centrally stored encrypted refresh token.
 * Coordinates across multiple backend instances using a Firestore transaction refresh lock.
 */
export async function refreshGoogleOAuthAccessToken(forceRefresh = false): Promise<string> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const { config, error } = getOAuthClientConfig();
    if (!config) {
      throw new Error(error ?? 'Google OAuth 2.0 credentials are not configured on the backend.');
    }

    const secretMaterial = getEncryptionSecretMaterial();
    if (!secretMaterial) {
      throw new Error('Cannot decrypt OAuth tokens without backend OAuth secret material.');
    }

    const db = getAdminFirestore();
    const ref = tokenDocRef();

    let lockedBundle: StoredOAuthTokenBundle | null = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const lockOutcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          return { action: 'missing' as const };
        }
        const doc = snap.data() as Partial<FirestoreOAuthTokenDoc>;
        if (!doc.envelope || doc.envelope.v !== 1) {
          return { action: 'missing' as const };
        }

        const bundle = decryptBundle(doc.envelope, secretMaterial);

        // If another instance refreshed the token just moments ago, reuse it cleanly
        if (!forceRefresh && !bundle.tokenError && bundle.expiresAtMs - 120_000 > Date.now()) {
          return { action: 'already_fresh' as const, bundle };
        }

        const nowMs = Date.now();
        if (
          doc.refreshLockOwner &&
          typeof doc.refreshLockExpiresAtMs === 'number' &&
          doc.refreshLockExpiresAtMs > nowMs &&
          doc.refreshLockOwner !== INSTANCE_ID
        ) {
          return { action: 'wait' as const };
        }

        tx.update(ref, {
          refreshLockOwner: INSTANCE_ID,
          refreshLockExpiresAtMs: nowMs + REFRESH_LOCK_TTL_MS,
        });
        return { action: 'acquired' as const, bundle };
      });

      recordStorageWriteSuccess();

      if (lockOutcome.action === 'missing') {
        cachedBundle = null;
        cachedBundleLoadedAtMs = Date.now();
        throw new Error(
          'No Google account is currently connected for Google Sheets synchronization.'
        );
      }

      if (lockOutcome.action === 'already_fresh') {
        cachedBundle = lockOutcome.bundle;
        cachedBundleLoadedAtMs = Date.now();
        return lockOutcome.bundle.accessToken;
      }

      if (lockOutcome.action === 'acquired') {
        lockedBundle = lockOutcome.bundle;
        break;
      }

      await sleep(450);
    }

    if (!lockedBundle) {
      // Fallback read in case the other instance finished right as we timed out waiting
      const latest = await loadStoredBundle(true);
      if (latest && !latest.tokenError && latest.expiresAtMs - 60_000 > Date.now()) {
        return latest.accessToken;
      }
      throw new Error(
        'Another backend instance is currently refreshing the Google OAuth access token. Please retry momentarily.'
      );
    }

    try {
      if (!lockedBundle.refreshToken) {
        lockedBundle.tokenError =
          'No offline refresh token is stored for this Google account. Click Reconnect Google Account to authorize offline access.';
        await saveStoredBundle(lockedBundle, { releaseRefreshLock: true });
        throw new Error(lockedBundle.tokenError);
      }

      const body = new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: lockedBundle.refreshToken,
        grant_type: 'refresh_token',
      });

      const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        error?: string;
        error_description?: string;
      };

      if (!response.ok || !payload.access_token) {
        const oauthErr = payload.error || '';
        const detail = payload.error_description || oauthErr || `HTTP ${response.status}`;
        const isRevoked =
          oauthErr === 'invalid_grant' || response.status === 400 || response.status === 401;

        if (isRevoked) {
          lockedBundle.tokenError = `Google OAuth authorization expired or was revoked (${detail}). Please click Reconnect Google Account.`;
          await saveStoredBundle(lockedBundle, { releaseRefreshLock: true });
        }
        throw new Error(`Google OAuth token refresh failed: ${detail}`);
      }

      const expiresInSec =
        typeof payload.expires_in === 'number' && payload.expires_in > 0 ? payload.expires_in : 3600;

      const updatedBundle: StoredOAuthTokenBundle = {
        ...lockedBundle,
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token ?? lockedBundle.refreshToken,
        scope: payload.scope ?? lockedBundle.scope,
        expiresAtMs: Date.now() + expiresInSec * 1000,
        lastRefreshedAt: new Date().toISOString(),
        tokenError: null,
      };

      await saveStoredBundle(updatedBundle, { releaseRefreshLock: true });
      return updatedBundle.accessToken;
    } finally {
      await releaseRefreshLockIfOwned();
    }
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

/**
 * Returns a valid read-only Google Sheets OAuth 2.0 access token on the backend,
 * reading from Firestore and automatically refreshing via the encrypted refresh token when needed.
 */
export async function getGoogleSheetsAccessToken(forceRefresh = false): Promise<string> {
  const { config, error } = getOAuthClientConfig();
  if (!config) {
    throw new Error(error ?? 'Google OAuth 2.0 credentials are not configured on the backend.');
  }

  let bundle = await loadStoredBundle(forceRefresh);
  if (!bundle) {
    throw new Error(
      'Google Sheets is not connected. An Administrator must connect a Google account in Management → Data Sources.'
    );
  }

  const now = Date.now();
  if (!forceRefresh && !bundle.tokenError && bundle.expiresAtMs - 120_000 > now) {
    return bundle.accessToken;
  }

  // Re-check Firestore without cache before refreshing in case another instance just refreshed
  if (!forceRefresh) {
    bundle = await loadStoredBundle(true);
    if (bundle && !bundle.tokenError && bundle.expiresAtMs - 120_000 > Date.now()) {
      return bundle.accessToken;
    }
  }

  return refreshGoogleOAuthAccessToken(forceRefresh);
}

/**
 * Revokes the stored Google OAuth token with Google and removes the encrypted Firestore token store.
 */
export async function disconnectGoogleOAuthAccount(): Promise<{ revokedRemotely: boolean }> {
  const bundle = await loadStoredBundle(true);
  let revokedRemotely = false;

  if (bundle) {
    const tokenToRevoke = bundle.refreshToken || bundle.accessToken;
    if (tokenToRevoke) {
      try {
        const body = new URLSearchParams({ token: tokenToRevoke });
        const response = await fetch(GOOGLE_REVOKE_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });
        revokedRemotely = response.ok;
      } catch {
        // Proceed with Firestore deletion even if Google revocation endpoint is unreachable
      }
    }
  }

  await clearStoredBundle();
  return { revokedRemotely };
}
