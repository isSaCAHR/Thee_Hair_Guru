import { getGoogleSheetsAccessToken, MASTER_SPREADSHEET_ID } from './googleAuth';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  worksheets: string[];
}

export interface RawWorksheetValues {
  worksheetName: string;
  headers: string[];
  rows: string[][];
}

export interface SheetsRequestOptions {
  fetchImpl?: typeof fetch;
  getTokenImpl?: (forceRefresh?: boolean) => Promise<string>;
  sleepImpl?: (ms: number) => Promise<void>;
  nowImpl?: () => number;
  maxRetries?: number;
  requestTimeoutMs?: number;
  deadlineMs?: number;
}

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

function isTransientNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    error.name === 'TypeError' ||
    error.name === 'TimeoutError' ||
    error.name === 'AbortError' ||
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('eai_again') ||
    msg.includes('enotfound') ||
    msg.includes('socket') ||
    msg.includes('und_err')
  );
}

export function computeBackoffDelayMs(attempt: number, retryAfterHeader?: string | null): number {
  if (retryAfterHeader) {
    const parsedSeconds = Number(retryAfterHeader.trim());
    if (Number.isFinite(parsedSeconds) && parsedSeconds > 0) {
      return Math.min(Math.max(parsedSeconds * 1000, 250), 15_000);
    }
  }
  const baseMs = 600 * Math.pow(2, attempt);
  const jitterMs = Math.floor(Math.random() * 350);
  return Math.min(baseMs + jitterMs, 10_000);
}

function getBoundedDelayMs(
  desiredDelayMs: number,
  deadlineMs: number | undefined,
  nowFn: () => number
): number | null {
  if (deadlineMs === undefined) {
    return desiredDelayMs;
  }
  const remainingMs = deadlineMs - nowFn();
  if (remainingMs <= 1_500) {
    return null;
  }
  const maxSafeSleep = remainingMs - 1_200;
  if (desiredDelayMs > maxSafeSleep) {
    return maxSafeSleep >= 250 ? maxSafeSleep : null;
  }
  return desiredDelayMs;
}

export async function sheetsApiGetWithRetry<T>(
  url: string,
  options: SheetsRequestOptions = {}
): Promise<T> {
  const fetchFn = options.fetchImpl ?? fetch;
  const getTokenFn = options.getTokenImpl ?? getGoogleSheetsAccessToken;
  const sleepFn = options.sleepImpl ?? defaultSleep;
  const nowFn = options.nowImpl ?? Date.now;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;

  let refreshedAuthOnce = false;
  let transientAttempt = 0;

  while (true) {
    const accessToken = await getTokenFn(refreshedAuthOnce);

    const remainingMs =
      options.deadlineMs !== undefined ? Math.max(1_000, options.deadlineMs - nowFn()) : baseTimeoutMs;
    const effectiveTimeoutMs = Math.min(baseTimeoutMs, remainingMs);

    let response: Response;
    try {
      const init: RequestInit = {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      };
      if (!options.fetchImpl && typeof AbortSignal?.timeout === 'function') {
        init.signal = AbortSignal.timeout(effectiveTimeoutMs);
      }

      response = await fetchFn(url, init);
    } catch (networkErr) {
      if (isTransientNetworkError(networkErr) && transientAttempt < maxRetries) {
        const boundedDelay = getBoundedDelayMs(
          computeBackoffDelayMs(transientAttempt),
          options.deadlineMs,
          nowFn
        );
        if (boundedDelay !== null) {
          transientAttempt++;
          await sleepFn(boundedDelay);
          continue;
        }
      }
      throw new Error(
        `Network error communicating with Google Sheets API: ${
          networkErr instanceof Error ? networkErr.message : String(networkErr)
        }`
      );
    }

    // Transparently refresh and retry once if Google rejects a stale access token
    if (response.status === 401 && !refreshedAuthOnce) {
      refreshedAuthOnce = true;
      continue;
    }

    if (isRetryableHttpStatus(response.status) && transientAttempt < maxRetries) {
      const retryAfter = response.headers?.get?.('retry-after') ?? null;
      const boundedDelay = getBoundedDelayMs(
        computeBackoffDelayMs(transientAttempt, retryAfter),
        options.deadlineMs,
        nowFn
      );
      if (boundedDelay !== null) {
        transientAttempt++;
        await sleepFn(boundedDelay);
        continue;
      }
    }

    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as {
        error?: { message?: string; status?: string; code?: number };
      };
      const apiMessage = errBody.error?.message || `HTTP ${response.status}`;
      if (response.status === 401) {
        throw new Error(
          `Google OAuth authorization expired or was revoked (401). Please click Reconnect Google Account in Management → Data Sources. (${apiMessage})`
        );
      }
      if (response.status === 403) {
        throw new Error(
          `Google Sheets access denied (403): Ensure the connected Google account has access to the Master Spreadsheet and that the Google Sheets API is enabled in Google Cloud. (${apiMessage})`
        );
      }
      if (response.status === 404) {
        throw new Error(
          `Master Spreadsheet (${MASTER_SPREADSHEET_ID}) was not found (404). Verify the Spreadsheet ID and that the connected Google account has access to it. (${apiMessage})`
        );
      }
      throw new Error(`Google Sheets API error (${response.status}): ${apiMessage}`);
    }

    return (await response.json()) as T;
  }
}

/**
 * Fetches Master Spreadsheet title and exact worksheet names (strictly read-only GET).
 */
export async function fetchMasterSpreadsheetMetadata(
  options?: SheetsRequestOptions
): Promise<SpreadsheetMetadata> {
  const encodedId = encodeURIComponent(MASTER_SPREADSHEET_ID);
  const url = `${SHEETS_API_BASE}/${encodedId}?fields=properties.title,sheets.properties.title`;

  const payload = await sheetsApiGetWithRetry<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(url, options);

  const worksheets = (payload.sheets ?? [])
    .map((sheet) => sheet.properties?.title)
    .filter((title): title is string => typeof title === 'string' && title.length > 0);

  return {
    spreadsheetId: MASTER_SPREADSHEET_ID,
    title: payload.properties?.title || 'Master Spreadsheet',
    worksheets,
  };
}

/**
 * Retrieves all rows from a specific worksheet using FORMATTED_VALUE so original
 * dates, RWF strings, and Submission IDs are preserved verbatim for traceability.
 * Uses row 1 strictly as column headers without renaming source columns.
 * Strictly read-only (never writes, modifies, or deletes source spreadsheet data).
 */
export async function fetchWorksheetRecords(
  worksheetName: string,
  options?: SheetsRequestOptions
): Promise<RawWorksheetValues> {
  const encodedId = encodeURIComponent(MASTER_SPREADSHEET_ID);
  // Quote worksheet name safely per A1 notation rules
  const escapedSheet = worksheetName.replace(/'/g, "''");
  const range = encodeURIComponent(`'${escapedSheet}'`);
  const url = `${SHEETS_API_BASE}/${encodedId}/values/${range}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

  const payload = await sheetsApiGetWithRetry<{
    values?: string[][];
  }>(url, options);

  const values = Array.isArray(payload.values) ? payload.values : [];
  if (values.length === 0) {
    return {
      worksheetName,
      headers: [],
      rows: [],
    };
  }

  // Preserve exact verbatim Row 1 header strings (including leading spaces such as " Fixed Expense Category")
  const rawHeaders = values[0].map((cell) => {
    const str = typeof cell === 'string' ? cell : String(cell ?? '');
    return str.trim().length === 0 ? '' : str;
  });
  const dataRows = values.slice(1).map((row) =>
    row.map((cell) => (typeof cell === 'string' ? cell : String(cell ?? '')))
  );

  return {
    worksheetName,
    headers: rawHeaders,
    rows: dataRows,
  };
}
