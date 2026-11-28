import type {
  ConnectionTestResponse,
  DataHealthIssuesResponse,
  DataSourcesStatusResponse,
  HealthIssueFilter,
  ManualSyncResponse,
  OAuthDisconnectResponse,
  OAuthRefreshResponse,
  OAuthStartResponse,
  SheetSourceKey,
  SyncIndicatorSummaryResponse,
} from './types';

export type AuthorizedFetch = (url: string, init?: RequestInit) => Promise<Response>;

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body?.error) {
      return body.error;
    }
  } catch {
    // Ignore non-JSON error payloads
  }
  return `${fallback} (HTTP ${response.status})`;
}

/**
 * Retrieves Master Google Spreadsheet OAuth 2.0 connection status, detected worksheets/headers,
 * record counts, Data Health Monitor summary, and sync history from the secure backend.
 * Staff accounts receive HTTP 403 from the backend.
 */
export async function fetchDataSourcesStatus(
  authorizedFetch: AuthorizedFetch
): Promise<DataSourcesStatusResponse> {
  const response = await authorizedFetch('/api/data-sources/status', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to load Google Sheets data source status')
    );
  }

  return (await response.json()) as DataSourcesStatusResponse;
}

/**
 * Retrieves the role-safe minimal synchronization indicator summary for the top header bell.
 * Accessible to all authenticated users (Staff, Executive, Administrator) with zero financial or OAuth secrets.
 */
export async function fetchSyncIndicatorStatus(
  authorizedFetch: AuthorizedFetch
): Promise<SyncIndicatorSummaryResponse> {
  const response = await authorizedFetch('/api/sync/status', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to load synchronization status')
    );
  }

  return (await response.json()) as SyncIndicatorSummaryResponse;
}

/**
 * Initiates the backend Google OAuth 2.0 Authorization Code + PKCE flow.
 * Returns Google's authorization URL to open directly in a popup window.
 * Restricted to Administrator accounts on the backend.
 */
export async function startGoogleSheetsOAuth(
  authorizedFetch: AuthorizedFetch
): Promise<OAuthStartResponse> {
  const response = await authorizedFetch('/api/data-sources/oauth/start', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to start Google OAuth 2.0 authorization')
    );
  }

  return (await response.json()) as OAuthStartResponse;
}

/**
 * Disconnects and revokes the currently connected Google account on the backend.
 * Restricted to Administrator accounts on the backend.
 */
export async function disconnectGoogleSheetsOAuth(
  authorizedFetch: AuthorizedFetch
): Promise<OAuthDisconnectResponse> {
  const response = await authorizedFetch('/api/data-sources/oauth/disconnect', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to disconnect Google Sheets account')
    );
  }

  return (await response.json()) as OAuthDisconnectResponse;
}

/**
 * Tests backend OAuth 2.0 token refresh using the encrypted stored refresh token.
 * Restricted to Administrator accounts on the backend; never returns raw tokens.
 */
export async function refreshGoogleSheetsOAuthToken(
  authorizedFetch: AuthorizedFetch
): Promise<OAuthRefreshResponse> {
  const response = await authorizedFetch('/api/data-sources/oauth/refresh', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  const payload = (await response.json().catch(() => null)) as OAuthRefreshResponse | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Unable to refresh Google OAuth token (HTTP ${response.status})`);
  }

  return payload!;
}

/**
 * Triggers a live backend connection test against the Master Google Spreadsheet.
 * Restricted to Administrator accounts on the backend.
 */
export async function testSpreadsheetConnection(
  authorizedFetch: AuthorizedFetch
): Promise<ConnectionTestResponse> {
  const response = await authorizedFetch('/api/data-sources/test-connection', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to test Master Google Spreadsheet connection')
    );
  }

  return (await response.json()) as ConnectionTestResponse;
}

/**
 * Triggers a manual backend synchronisation for Income_Data, Expesence_Data, or both.
 * Restricted to Administrator accounts on the backend.
 */
export async function triggerManualSync(
  authorizedFetch: AuthorizedFetch,
  source: SheetSourceKey | 'all'
): Promise<ManualSyncResponse> {
  const response = await authorizedFetch('/api/data-sources/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ source }),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to synchronise Google Sheets data')
    );
  }

  return (await response.json()) as ManualSyncResponse;
}

/**
 * Retrieves flagged records for data-quality investigation in the Data Health Monitor.
 * Staff accounts receive HTTP 403 from the backend.
 */
export async function fetchDataHealthIssues(
  authorizedFetch: AuthorizedFetch,
  params: {
    filter?: HealthIssueFilter;
    source?: SheetSourceKey | 'all';
    limit?: number;
  } = {}
): Promise<DataHealthIssuesResponse> {
  const query = new URLSearchParams();
  if (params.filter) query.set('filter', params.filter);
  if (params.source) query.set('source', params.source);
  if (typeof params.limit === 'number') query.set('limit', String(params.limit));

  const response = await authorizedFetch(`/api/data-sources/health/issues?${query.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, 'Unable to retrieve flagged data-quality records')
    );
  }

  return (await response.json()) as DataHealthIssuesResponse;
}
