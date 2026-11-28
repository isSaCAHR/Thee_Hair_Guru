import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  computeDataHealthSummary,
  getCentralStoreSnapshot,
  queryFlaggedRecords,
  type HealthIssueFilter,
} from './server/google-sheets/centralDataStore';
import {
  getAdminApp,
  getStorageHealthStatus,
  verifyFirestoreStorageHealth,
} from './server/google-sheets/firestoreAdmin';
import {
  completeGoogleOAuthCallback,
  createGoogleOAuthAuthorizationUrl,
  disconnectGoogleOAuthAccount,
  getGoogleSheetsOAuthStatus,
  GOOGLE_OAUTH_CALLBACK_PATH,
  type OAuthConnectionState,
  refreshGoogleOAuthAccessToken,
} from './server/google-sheets/googleAuth';
import {
  getLatestSuccessfulSyncTimestamp,
  getScheduledSyncConfig,
  isSyncRunning,
  markSourcesDisconnected,
  runGoogleSheetsSync,
  runScheduledWebhookSync,
  startScheduledSyncLoop,
  testMasterSpreadsheetConnection,
} from './server/google-sheets/syncEngine';
import type { SheetSourceKey } from './server/google-sheets/types';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;

const adminApp = getAdminApp();
const adminAuth = getAuth(adminApp);

type ServerRole = 'staff' | 'executive' | 'administrator';
type AccountStatus = 'active' | 'disabled';

interface VerifiedSession {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
  role: ServerRole;
  status: AccountStatus;
  isInitialAdmin: boolean;
  hasProfileDocument: boolean;
  tokenExpiresAt: number;
}

interface AuthenticatedRequest extends Request {
  verifiedSession?: VerifiedSession;
}

const DEFAULT_INITIAL_ADMIN_EMAIL = 'theehairgurukgl@gmail.com';

function getConfiguredInitialAdminEmail(): string {
  const raw = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (raw && raw.includes('@')) {
    return raw;
  }
  return DEFAULT_INITIAL_ADMIN_EMAIL;
}

interface FirestoreRestDoc {
  fields?: Record<string, { stringValue?: string }>;
}

/**
 * Queries Firestore REST API using the caller's own verified Firebase ID token.
 * Enforces Firestore Security Rules directly on Google's backend with zero IAM requirements.
 */
async function fetchCallerDocument(
  collectionPath: string,
  docId: string,
  idToken: string
): Promise<FirestoreRestDoc | null> {
  const encodedDb = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const encodedProject = encodeURIComponent(firebaseConfig.projectId);
  const safeCollection = encodeURIComponent(collectionPath);
  const safeDocId = encodeURIComponent(docId);

  const url = `https://firestore.googleapis.com/v1/projects/${encodedProject}/databases/${encodedDb}/documents/${safeCollection}/${safeDocId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 404 || response.status === 403) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Firestore REST read failed with status ${response.status}`);
  }

  return (await response.json()) as FirestoreRestDoc;
}

async function resolveVerifiedSession(
  decoded: DecodedIdToken,
  rawIdToken: string
): Promise<VerifiedSession> {
  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : null;
  const emailVerified = decoded.email_verified === true;
  const configuredAdminEmail = getConfiguredInitialAdminEmail();
  const isInitialAdmin = Boolean(emailVerified && email && email === configuredAdminEmail);

  let userDoc: FirestoreRestDoc | null = null;
  let adminDoc: FirestoreRestDoc | null = null;

  try {
    [userDoc, adminDoc] = await Promise.all([
      fetchCallerDocument('users', decoded.uid, rawIdToken),
      fetchCallerDocument('admins', decoded.uid, rawIdToken),
    ]);
  } catch (err) {
    console.error('Unable to inspect caller Firestore role document:', err);
  }

  const storedRoleRaw = userDoc?.fields?.role?.stringValue;
  const storedStatusRaw = userDoc?.fields?.status?.stringValue;
  const status: AccountStatus = storedStatusRaw === 'disabled' ? 'disabled' : 'active';

  // Administrator privileges require either exact match with backend INITIAL_ADMIN_EMAIL
  // or an explicit grant document in /admins/{uid}; revoked prior admins cannot retain access.
  let role: ServerRole = 'staff';
  if (isInitialAdmin || adminDoc !== null) {
    role = 'administrator';
  } else if (storedRoleRaw === 'executive') {
    role = 'executive';
  } else {
    role = 'staff';
  }

  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    emailVerified,
    name: typeof decoded.name === 'string' ? decoded.name : null,
    picture: typeof decoded.picture === 'string' ? decoded.picture : null,
    role: status === 'disabled' ? 'staff' : role,
    status,
    isInitialAdmin,
    hasProfileDocument: userDoc !== null,
    tokenExpiresAt: (decoded.exp ?? 0) * 1000,
  };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required.',
      code: 'auth/missing-token',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'Authentication token is empty.',
      code: 'auth/missing-token',
    });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        error: 'A verified Google account email is required.',
        code: 'auth/email-not-verified',
      });
      return;
    }

    const session = await resolveVerifiedSession(decoded, token);
    if (session.status === 'disabled') {
      res.status(403).json({
        error: 'This account has been disabled by an Administrator.',
        code: 'auth/account-disabled',
      });
      return;
    }

    req.verifiedSession = session;
    next();
  } catch (error) {
    const errCode = (error as { code?: string })?.code ?? 'auth/invalid-token';
    const isExpired =
      errCode === 'auth/id-token-expired' ||
      (error instanceof Error && error.message.toLowerCase().includes('expired'));

    res.status(401).json({
      error: isExpired
        ? 'Your authentication session has expired. Please sign in again.'
        : 'Invalid authentication token.',
      code: isExpired ? 'auth/id-token-expired' : 'auth/invalid-token',
    });
  }
}

function requireRole(allowedRoles: readonly ServerRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const session = req.verifiedSession;
    if (!session) {
      res.status(401).json({ error: 'Authentication required.', code: 'auth/missing-token' });
      return;
    }

    if (!allowedRoles.includes(session.role)) {
      res.status(403).json({
        error: 'Access denied. Your account role does not permit this resource.',
        code: 'auth/insufficient-role',
        requiredRoles: allowedRoles,
        currentRole: session.role,
      });
      return;
    }

    next();
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Public health probe (no secrets or PII)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Authoritative server-side session & role verification endpoint
  app.get('/api/auth/session', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const session = req.verifiedSession!;
    res.json({
      verified: true,
      uid: session.uid,
      email: session.email,
      emailVerified: session.emailVerified,
      role: session.role,
      status: session.status,
      isInitialAdmin: session.isInitialAdmin,
      hasProfileDocument: session.hasProfileDocument,
      tokenExpiresAt: session.tokenExpiresAt,
      initialAdminEnvConfigured: getConfiguredInitialAdminEmail() !== null,
    });
  });

  // Protected Executive backend boundary — blocks Staff & unauthenticated callers with 401/403
  app.get(
    '/api/executive/access-check',
    requireFirebaseAuth,
    requireRole(['executive', 'administrator']),
    async (req: AuthenticatedRequest, res) => {
      const snapshot = await getCentralStoreSnapshot();
      const hasSyncedLiveRecords =
        (snapshot.sources.income.lastSuccessfulSyncAt !== null ||
          snapshot.sources.expense.lastSuccessfulSyncAt !== null) &&
        (snapshot.records.income.length > 0 || snapshot.records.expense.length > 0);
      res.json({
        authorized: true,
        area: 'executive',
        role: req.verifiedSession!.role,
        confidentialFinancialAccess: true,
        analyticsPipelineStatus: hasSyncedLiveRecords
          ? 'live_master_sheet'
          : 'sample_development_ready_for_oauth',
      });
    }
  );

  // Protected Administrator Management backend boundary — blocks Staff & Executive with 403
  app.get(
    '/api/management/admin-access-check',
    requireFirebaseAuth,
    requireRole(['administrator']),
    (req: AuthenticatedRequest, res) => {
      res.json({
        authorized: true,
        area: 'management',
        role: req.verifiedSession!.role,
        adminConfigurationAccess: true,
      });
    }
  );

  // Tally Forms Management access boundary — blocks Staff (403); Executive read-only; Administrator read/write
  app.get(
    '/api/management/tally-forms/access',
    requireFirebaseAuth,
    requireRole(['executive', 'administrator']),
    (req: AuthenticatedRequest, res) => {
      const role = req.verifiedSession!.role;
      res.json({
        authorized: true,
        role,
        canView: true,
        canEdit: role === 'administrator',
      });
    }
  );

  function getRequestOrigin(req: Request): string {
    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto =
      typeof forwardedProto === 'string' && forwardedProto.length > 0
        ? forwardedProto.split(',')[0].trim()
        : req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    const hostStr = Array.isArray(host) ? host[0] : host;
    return `${proto}://${hostStr}`;
  }

  function escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function buildDataSourcesStatusPayload(
    role: ServerRole,
    fallbackOrigin?: string,
    verifyStorage = false
  ) {
    const [snapshot, oauth, syncing, storageHealth] = await Promise.all([
      getCentralStoreSnapshot({ includeLogs: true }),
      getGoogleSheetsOAuthStatus(fallbackOrigin, verifyStorage),
      isSyncRunning(),
      verifyStorage ? verifyFirestoreStorageHealth() : Promise.resolve(getStorageHealthStatus()),
    ]);
    const latestSyncLog = snapshot.syncLogs[0] ?? null;
    const latestError =
      oauth.tokenError ??
      snapshot.sources.income.lastError ??
      snapshot.sources.expense.lastError ??
      (latestSyncLog && latestSyncLog.status !== 'success' ? latestSyncLog.errorMessage : null);

    return {
      role,
      canManage: role === 'administrator',
      oauth,
      spreadsheetId: snapshot.spreadsheetId,
      spreadsheetTitle: snapshot.spreadsheetTitle,
      detectedWorksheets: snapshot.detectedWorksheets,
      snapshotVersion: snapshot.snapshotVersion,
      sources: snapshot.sources,
      health: computeDataHealthSummary(snapshot),
      syncLogs: snapshot.syncLogs,
      latestError,
      isSyncing: syncing,
      scheduler: getScheduledSyncConfig(snapshot, oauth),
      storageHealth,
      updatedAt: snapshot.updatedAt,
    };
  }

  // Master Google Spreadsheet status & Data Health Monitor — Staff strictly blocked (403); Executive read-only; Administrator full control
  app.get(
    '/api/data-sources/status',
    requireFirebaseAuth,
    requireRole(['executive', 'administrator']),
    async (req: AuthenticatedRequest, res) => {
      const role = req.verifiedSession!.role;
      res.json(await buildDataSourcesStatusPayload(role, getRequestOrigin(req), true));
    }
  );

  // Start Google OAuth 2.0 Authorization Code + PKCE flow — Administrator only
  app.post(
    '/api/data-sources/oauth/start',
    requireFirebaseAuth,
    requireRole(['administrator']),
    async (req: AuthenticatedRequest, res) => {
      const session = req.verifiedSession!;
      try {
        const result = await createGoogleOAuthAuthorizationUrl({
          initiatedByUid: session.uid,
          initiatedByEmail: session.email,
          fallbackOrigin: getRequestOrigin(req),
        });
        res.json(result);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to initiate Google OAuth 2.0 authorization.';
        res.status(400).json({ error: message });
      }
    }
  );

  // Google OAuth 2.0 Callback handler (handles trailing slash too; exchanges code server-side and closes popup)
  const oauthCallbackHandler = async (req: Request, res: Response): Promise<void> => {
    const oauthError = typeof req.query.error === 'string' ? req.query.error : null;
    const oauthErrorDescription =
      typeof req.query.error_description === 'string' ? req.query.error_description : null;
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    let success = false;
    let connectedEmail: string | null = null;
    let errorMessage: string | null = null;

    if (oauthError) {
      errorMessage =
        oauthError === 'access_denied'
          ? 'Google authorization was cancelled or denied.'
          : `Google OAuth error: ${oauthErrorDescription || oauthError}`;
    } else if (!code || !state) {
      errorMessage = 'Missing OAuth authorization code or state parameter.';
    } else {
      try {
        const result = await completeGoogleOAuthCallback({ code, state });
        connectedEmail = result.connectedEmail;
        // Immediately verify access to the Master Spreadsheet & discover worksheet names
        await testMasterSpreadsheetConnection();
        success = true;
      } catch (err) {
        errorMessage =
          err instanceof Error
            ? err.message
            : 'Failed to complete Google OAuth 2.0 token exchange.';
      }
    }

    const safePayload = JSON.stringify({
      type: 'THG_GOOGLE_SHEETS_OAUTH_RESULT',
      success,
      connectedEmail,
      error: errorMessage,
    }).replace(/</g, '\\u003c');

    const heading = success ? 'Google Sheets Connected' : 'Google Authorization Failed';
    const detail = success
      ? `Authorized ${connectedEmail ?? 'Google account'} with read-only Google Sheets access. This window will close automatically.`
      : errorMessage ?? 'Unable to connect Google account.';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(success ? 200 : 400).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(heading)} — THEE HAIR GURU</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; display: flex; align-items: center; justify-content: center; min-height: 100vh; box-sizing: border-box; }
      .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px; max-width: 440px; width: 100%; }
      h1 { font-size: 16px; margin: 0 0 8px; }
      p { font-size: 13px; color: #475569; line-height: 1.5; margin: 0; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${escapeHtml(heading)}</h1>
      <p>${escapeHtml(detail)}</p>
    </div>
    <script>
      (function () {
        var payload = ${safePayload};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, '*');
          setTimeout(function () { window.close(); }, 600);
        }
      })();
    </script>
  </body>
</html>`);
  };

  app.get([GOOGLE_OAUTH_CALLBACK_PATH, `${GOOGLE_OAUTH_CALLBACK_PATH}/`], oauthCallbackHandler);

  // Explicit backend token refresh test — Administrator only (never returns tokens)
  app.post(
    '/api/data-sources/oauth/refresh',
    requireFirebaseAuth,
    requireRole(['administrator']),
    async (req: AuthenticatedRequest, res) => {
      try {
        await refreshGoogleOAuthAccessToken(true);
        res.json({
          refreshed: true,
          status: await buildDataSourcesStatusPayload(req.verifiedSession!.role, getRequestOrigin(req)),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to refresh Google OAuth access token.';
        res.status(400).json({
          refreshed: false,
          error: message,
          status: await buildDataSourcesStatusPayload(req.verifiedSession!.role, getRequestOrigin(req)),
        });
      }
    }
  );

  // Disconnect & revoke connected Google Sheets OAuth account — Administrator only
  app.post(
    '/api/data-sources/oauth/disconnect',
    requireFirebaseAuth,
    requireRole(['administrator']),
    async (req: AuthenticatedRequest, res) => {
      const { revokedRemotely } = await disconnectGoogleOAuthAccount();
      await markSourcesDisconnected();
      res.json({
        disconnected: true,
        revokedRemotely,
        status: await buildDataSourcesStatusPayload(req.verifiedSession!.role, getRequestOrigin(req)),
      });
    }
  );

  // Data-quality issue investigation endpoint — Staff blocked (403); Executive & Administrator read-only diagnostics
  const ALLOWED_HEALTH_FILTERS = new Set<HealthIssueFilter>([
    'all_issues',
    'missing_submission_id',
    'duplicate_submission_id',
    'missing_date',
    'invalid_date',
    'missing_amount',
    'invalid_amount',
    'negative_or_zero_amount',
    'incomplete_record',
  ]);

  app.get(
    '/api/data-sources/health/issues',
    requireFirebaseAuth,
    requireRole(['executive', 'administrator']),
    async (req: AuthenticatedRequest, res) => {
      const rawFilter = typeof req.query.filter === 'string' ? req.query.filter.trim() : 'all_issues';
      const filter: HealthIssueFilter = ALLOWED_HEALTH_FILTERS.has(rawFilter as HealthIssueFilter)
        ? (rawFilter as HealthIssueFilter)
        : 'all_issues';

      const rawSource = typeof req.query.source === 'string' ? req.query.source.trim() : 'all';
      const source: SheetSourceKey | 'all' =
        rawSource === 'income' || rawSource === 'expense' ? rawSource : 'all';

      const parsedLimit =
        typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 100;
      const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 250) : 100;

      const result = await queryFlaggedRecords({ filter, source, limit });
      res.json({
        filter,
        source,
        limit,
        totalMatching: result.totalMatching,
        items: result.items,
      });
    }
  );

  // Live Google Sheets connection test — Administrator only
  app.post(
    '/api/data-sources/test-connection',
    requireFirebaseAuth,
    requireRole(['administrator']),
    async (_req: AuthenticatedRequest, res) => {
      const result = await testMasterSpreadsheetConnection();
      res.json(result);
    }
  );

  // Manual Google Sheets synchronisation trigger — Administrator only
  app.post(
    '/api/data-sources/sync',
    requireFirebaseAuth,
    requireRole(['administrator']),
    async (req: AuthenticatedRequest, res) => {
      const rawSource = req.body?.source;
      const target: SheetSourceKey | 'all' | null =
        rawSource === undefined || rawSource === 'all'
          ? 'all'
          : rawSource === 'income' || rawSource === 'expense'
            ? rawSource
            : null;

      if (!target) {
        res.status(400).json({
          error: 'Invalid source parameter. Expected "income", "expense", or "all".',
        });
        return;
      }

      if (await isSyncRunning()) {
        res.status(409).json({
          error: 'A synchronisation run is already in progress. Please wait for it to finish.',
        });
        return;
      }

      const session = req.verifiedSession!;
      const triggeredBy = session.email ? `${session.email} (${session.uid})` : session.uid;

      try {
        const result = await runGoogleSheetsSync({
          target,
          trigger: 'manual',
          triggeredBy,
        });
        res.json({
          result,
          status: await buildDataSourcesStatusPayload(session.role, getRequestOrigin(req)),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to execute synchronisation.';
        res.status(409).json({ error: message });
      }
    }
  );

  // Secure scheduled synchronisation webhook (cron-job.org / external cron)
  app.post('/api/sync/scheduled', async (req, res) => {
    const expectedSecret = process.env.SYNC_SCHEDULER_SECRET?.trim();
    if (!expectedSecret) {
      res.status(503).json({
        httpStatus: 503,
        syncStatus: 'misconfigured',
        runId: null,
        lastSuccessfulSyncAt: null,
        nextScheduledSyncAt: null,
        alreadyRunning: false,
        incomeRecords: 0,
        expenseRecords: 0,
        error: 'Scheduled synchronisation webhook is not configured (SYNC_SCHEDULER_SECRET is unset).',
      });
      return;
    }

    const providedHeader = req.headers['x-sync-secret'];
    const providedSecret = typeof providedHeader === 'string' ? providedHeader.trim() : '';
    if (!providedSecret) {
      res.status(401).json({
        httpStatus: 401,
        syncStatus: 'unauthorized',
        runId: null,
        lastSuccessfulSyncAt: null,
        nextScheduledSyncAt: null,
        alreadyRunning: false,
        incomeRecords: 0,
        expenseRecords: 0,
        error: 'Missing X-Sync-Secret header.',
      });
      return;
    }

    const expectedDigest = crypto.createHash('sha256').update(expectedSecret).digest();
    const providedDigest = crypto.createHash('sha256').update(providedSecret).digest();
    if (!crypto.timingSafeEqual(expectedDigest, providedDigest)) {
      res.status(401).json({
        httpStatus: 401,
        syncStatus: 'unauthorized',
        runId: null,
        lastSuccessfulSyncAt: null,
        nextScheduledSyncAt: null,
        alreadyRunning: false,
        incomeRecords: 0,
        expenseRecords: 0,
        error: 'Invalid scheduled synchronisation secret.',
      });
      return;
    }

    const payload = await runScheduledWebhookSync();
    res.status(payload.httpStatus).json(payload);
  });

  const summarizeSyncError = (
    rawError: string | null,
    oauthState: OAuthConnectionState
  ): string | null => {
    if (oauthState === 'oauth_not_configured') {
      return 'Google OAuth credentials are not configured.';
    }
    if (oauthState === 'token_expired') {
      return 'Google authorization expired. Reconnection required.';
    }
    if (!rawError) {
      return null;
    }
    const lower = rawError.toLowerCase();
    if (lower.includes('not found in master spreadsheet') || lower.includes('worksheet')) {
      return 'Expected worksheet tab was not found in Google Sheets.';
    }
    if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
      return 'Google Sheets request timed out during sync.';
    }
    if (
      lower.includes('invalid_grant') ||
      lower.includes('unauthorized') ||
      lower.includes('permission') ||
      lower.includes('403') ||
      lower.includes('401')
    ) {
      return 'Google Sheets authorization requires attention.';
    }
    if (oauthState === 'disconnected' && lower.includes('no google account')) {
      return null;
    }
    const compact = rawError.replace(/\s+/g, ' ').trim();
    return compact.length > 115 ? `${compact.slice(0, 112).trimEnd()}...` : compact;
  };

  // Role-safe minimal synchronization indicator endpoint for all authenticated users (zero financial or OAuth secrets)
  app.get('/api/sync/status', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const role = req.verifiedSession!.role;
    const [snapshot, oauth, syncing] = await Promise.all([
      getCentralStoreSnapshot({ includeLogs: true }),
      getGoogleSheetsOAuthStatus(getRequestOrigin(req)),
      isSyncRunning(),
    ]);

    const hasVerifiedLiveSync =
      snapshot.sources.income.lastSuccessfulSyncAt !== null ||
      snapshot.sources.expense.lastSuccessfulSyncAt !== null;
    const hasLiveData =
      hasVerifiedLiveSync &&
      (snapshot.records.income.length > 0 || snapshot.records.expense.length > 0);
    const isSampleData = !hasLiveData;

    const latestSyncLog = snapshot.syncLogs[0] ?? null;
    const lastSuccessfulSyncAt = getLatestSuccessfulSyncTimestamp(snapshot);
    const nextScheduledSyncAt =
      oauth.connected && oauth.hasRefreshToken ? snapshot.nextScheduledSyncAt : null;

    const rawError =
      oauth.tokenError ??
      oauth.configurationError ??
      snapshot.sources.income.lastError ??
      snapshot.sources.expense.lastError ??
      (latestSyncLog && latestSyncLog.status !== 'success' ? latestSyncLog.errorMessage : null);

    const errorSummary = summarizeSyncError(rawError, oauth.connectionState);
    const hasSourceErrors =
      Boolean(snapshot.sources.income.lastError) || Boolean(snapshot.sources.expense.lastError);

    const isFullySynchronized =
      !syncing &&
      oauth.connected &&
      hasLiveData &&
      lastSuccessfulSyncAt !== null &&
      latestSyncLog?.status === 'success' &&
      !hasSourceErrors &&
      !errorSummary;

    const indicator = syncing
      ? 'syncing'
      : isFullySynchronized
        ? 'synchronized'
        : 'attention_required';

    res.json({
      indicator,
      isSampleData,
      isSyncing: syncing,
      connectionState: oauth.connectionState,
      oauthConnected: oauth.connected,
      hasVerifiedLiveData: hasLiveData,
      lastSuccessfulSyncAt,
      nextScheduledSyncAt,
      latestSyncResult: latestSyncLog?.status ?? null,
      latestSyncCompletedAt: latestSyncLog?.completedAt ?? null,
      latestSyncRecordsAdded: latestSyncLog?.recordsAdded ?? 0,
      latestSyncRecordsUpdated: latestSyncLog?.recordsUpdated ?? 0,
      errorSummary,
      canSyncNow: role === 'administrator',
      updatedAt: snapshot.updatedAt,
    });
  });

  // Role-enforced analytics dataset endpoint bridging Central Firestore Store to BI Dashboards
  app.get('/api/analytics/dataset', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const role = req.verifiedSession!.role;
    const canViewFinancials = role === 'executive' || role === 'administrator';
    const [snapshot, oauth] = await Promise.all([
      getCentralStoreSnapshot(),
      getGoogleSheetsOAuthStatus(getRequestOrigin(req)),
    ]);
    const hasVerifiedLiveSync =
      snapshot.sources.income.lastSuccessfulSyncAt !== null ||
      snapshot.sources.expense.lastSuccessfulSyncAt !== null;
    const hasLiveData =
      hasVerifiedLiveSync &&
      (snapshot.records.income.length > 0 || snapshot.records.expense.length > 0);

    if (!hasLiveData) {
      res.json({
        hasLiveData: false,
        oauthConnected: oauth.connected,
        spreadsheetId: snapshot.spreadsheetId,
        snapshotVersion: snapshot.snapshotVersion,
        syncedAt: snapshot.updatedAt,
        canViewFinancials,
        incomeRecords: [],
        expenseRecords: [],
        expenseOperationalRecords: [],
      });
      return;
    }

    const sanitizeRawForStaff = (raw: Record<string, string>): Record<string, string> => {
      const cleaned: Record<string, string> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (
          /amount|rwf|total|price|cost|fee|paid|payment method|payment type|who received|salary|expense|cash|profit|allowance/i.test(
            key
          )
        ) {
          continue;
        }
        cleaned[key] = value;
      }
      return cleaned;
    };

    const incomeRecords = snapshot.records.income.map((rec) => ({
      recordKey: rec.recordKey,
      submissionId: rec.submissionId,
      normalizedDate: rec.normalizedDate,
      normalizedTimestamp: rec.normalizedTimestamp,
      normalizedAmountRwf: canViewFinancials ? rec.normalizedAmountRwf : null,
      rawFields: canViewFinancials ? rec.rawFields : sanitizeRawForStaff(rec.rawFields),
    }));

    // Strictly non-financial projection of Expesence_Data (Submission ID + Date of Expense only)
    // so Home Dashboard KPIs #1 (Total Transactions) and #3 (Expense Transactions) count unique valid Submission IDs without exposing any monetary data.
    const expenseOperationalRecords = snapshot.records.expense.map((rec) => ({
      submissionId: rec.submissionId,
      normalizedDate: rec.normalizedDate,
    }));

    const expenseRecords = canViewFinancials
      ? snapshot.records.expense.map((rec) => ({
          recordKey: rec.recordKey,
          submissionId: rec.submissionId,
          normalizedDate: rec.normalizedDate,
          normalizedTimestamp: rec.normalizedTimestamp,
          normalizedAmountRwf: rec.normalizedAmountRwf,
          rawFields: rec.rawFields,
        }))
      : [];

    res.json({
      hasLiveData: true,
      spreadsheetId: snapshot.spreadsheetId,
      snapshotVersion: snapshot.snapshotVersion,
      syncedAt: snapshot.updatedAt,
      canViewFinancials,
      incomeRecords,
      expenseRecords,
      expenseOperationalRecords,
    });
  });

  // Reject unknown /api/* routes cleanly as JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      path.basename(process.argv[1] || '') === 'server.js' &&
      fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  startScheduledSyncLoop();

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`THEE HAIR GURU server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
