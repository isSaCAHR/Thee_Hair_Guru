import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Link2Off,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useBiData } from '../../bi-data/BiDataContext';
import { useSyncStatus } from '../../google-sheets/SyncStatusContext';
import {
  disconnectGoogleSheetsOAuth,
  fetchDataHealthIssues,
  fetchDataSourcesStatus,
  refreshGoogleSheetsOAuthToken,
  startGoogleSheetsOAuth,
  testSpreadsheetConnection,
  triggerManualSync,
} from '../../google-sheets/googleSheetsService';
import type {
  DataHealthIssuesResponse,
  DataQualityFlag,
  DataSourcesStatusResponse,
  HealthIssueFilter,
  OAuthConnectionState,
  SheetSourceKey,
  SheetSourceState,
  SourceConnectionStatus,
} from '../../google-sheets/types';

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never synchronised';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getSourceStatusMeta(status: SourceConnectionStatus): {
  label: string;
  colorClass: string;
  icon: 'connected' | 'warning' | 'error' | 'key' | 'disconnected';
} {
  switch (status) {
    case 'connected':
      return { label: 'Connected', colorClass: 'text-[#8A690E] dark:text-[#E5C158]', icon: 'connected' };
    case 'missing_worksheet':
      return { label: 'Worksheet Missing', colorClass: 'text-rose-700 dark:text-rose-400', icon: 'warning' };
    case 'token_expired':
      return { label: 'Reconnect Required', colorClass: 'text-rose-700 dark:text-rose-400', icon: 'warning' };
    case 'error':
      return { label: 'Connection Error', colorClass: 'text-rose-700 dark:text-rose-400', icon: 'error' };
    case 'disconnected':
      return { label: 'Disconnected', colorClass: 'text-neutral-600 dark:text-neutral-300', icon: 'disconnected' };
    case 'not_configured':
    default:
      return { label: 'OAuth Setup Required', colorClass: 'text-neutral-600 dark:text-neutral-300', icon: 'key' };
  }
}

function getOAuthStateMeta(state: OAuthConnectionState): {
  label: string;
  colorClass: string;
} {
  switch (state) {
    case 'connected':
      return { label: 'Connected via Google OAuth 2.0', colorClass: 'text-[#8A690E] dark:text-[#E5C158]' };
    case 'token_expired':
      return { label: 'Authorization Expired · Reconnect Required', colorClass: 'text-rose-700 dark:text-rose-400' };
    case 'disconnected':
      return { label: 'Disconnected · Ready to Connect', colorClass: 'text-neutral-700 dark:text-neutral-200' };
    case 'oauth_not_configured':
    default:
      return { label: 'OAuth Client Credentials Required', colorClass: 'text-[#8A690E] dark:text-[#E5C158]' };
  }
}

function StatusIcon({
  kind,
  className,
}: {
  kind: 'connected' | 'warning' | 'error' | 'key' | 'disconnected';
  className?: string;
}) {
  switch (kind) {
    case 'connected':
      return <CheckCircle2 className={className} />;
    case 'warning':
      return <AlertTriangle className={className} />;
    case 'error':
      return <AlertCircle className={className} />;
    case 'disconnected':
      return <Link2Off className={className} />;
    case 'key':
    default:
      return <KeyRound className={className} />;
  }
}

const FLAG_LABELS: Record<DataQualityFlag, string> = {
  missing_submission_id: 'Missing Submission ID',
  duplicate_submission_id: 'Duplicate Submission ID',
  missing_date: 'Missing Date',
  invalid_date: 'Unparseable Date',
  missing_amount: 'Missing Monetary Value',
  invalid_amount: 'Unparseable Monetary Value',
  negative_or_zero_amount: 'Zero / Negative Amount',
  incomplete_record: 'Incomplete Record',
};

const FILTER_OPTIONS: ReadonlyArray<{ value: HealthIssueFilter; label: string }> = [
  { value: 'all_issues', label: 'All flagged records' },
  { value: 'missing_submission_id', label: 'Missing Submission IDs' },
  { value: 'duplicate_submission_id', label: 'Potential duplicate Submission IDs' },
  { value: 'missing_date', label: 'Missing dates' },
  { value: 'invalid_date', label: 'Unparseable dates' },
  { value: 'missing_amount', label: 'Missing monetary values' },
  { value: 'invalid_amount', label: 'Unparseable monetary values' },
  { value: 'negative_or_zero_amount', label: 'Zero or negative amounts' },
  { value: 'incomplete_record', label: 'Incomplete records' },
];

interface SourceCardProps {
  title: string;
  sourceState: SheetSourceState;
  canManage: boolean;
  oauthConnected: boolean;
  isBusy: boolean;
  onSyncSource: (source: SheetSourceKey) => void;
}

function DataSourceCard({
  title,
  sourceState,
  canManage,
  oauthConnected,
  isBusy,
  onSyncSource,
}: SourceCardProps) {
  const [showHeaders, setShowHeaders] = useState(false);
  const statusMeta = getSourceStatusMeta(sourceState.connectionStatus);

  return (
    <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 flex flex-col justify-between gap-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
              Master Spreadsheet Tab
            </p>
            <h3 className="mt-1 text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] tracking-tight">
              {title}
            </h3>
            <p className="mt-1 font-mono text-xs text-neutral-600 dark:text-neutral-300">
              Worksheet:{' '}
              <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {sourceState.expectedWorksheetName}
              </span>
            </p>
          </div>
          <div
            className={`flex items-center gap-1.5 text-xs font-medium shrink-0 ${statusMeta.colorClass}`}
          >
            <StatusIcon kind={statusMeta.icon} className="w-4 h-4" />
            <span>{statusMeta.label}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Retrieved Records</p>
            <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {sourceState.recordCount.toLocaleString()}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              {sourceState.validRecordCount.toLocaleString()} valid ·{' '}
              {sourceState.emptyRowsSkipped.toLocaleString()} empty skipped
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Last Successful Sync</p>
            <p className="mt-1 font-mono tabular-nums text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] leading-5">
              {formatTimestamp(sourceState.lastSuccessfulSyncAt)}
            </p>
            {sourceState.lastSuccessfulSyncAt && (
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                +{sourceState.lastSyncAdded} added · {sourceState.lastSyncUpdated} updated ·{' '}
                {sourceState.lastSyncUnchanged} unchanged
              </p>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Detected Headers ({sourceState.headers.length})
            </p>
            {sourceState.headers.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHeaders((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] cursor-pointer"
              >
                <span>{showHeaders ? 'Hide headers' : 'View headers'}</span>
                {showHeaders ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {sourceState.headers.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              No headers retrieved yet. Headers are detected dynamically from row 1 on live sync.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                Mapped by name: Submission ID{' '}
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                  {sourceState.headerMapping.submissionIdHeader ?? 'Not detected'}
                </span>{' '}
                · Date{' '}
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                  {sourceState.headerMapping.dateHeader ?? 'Not detected'}
                </span>{' '}
                · Amount{' '}
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                  {sourceState.headerMapping.amountHeader ?? 'Not detected'}
                </span>
              </p>
              {showHeaders && (
                <div className="bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md p-3">
                  <p className="font-mono text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed break-words">
                    {sourceState.headers.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {sourceState.lastError && (
          <div className="bg-rose-50/60 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-md p-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{sourceState.lastError}</span>
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          Read-only source · Original records preserved
        </span>
        {canManage ? (
          <button
            type="button"
            disabled={isBusy || !oauthConnected}
            onClick={() => onSyncSource(sourceState.sourceKey)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] disabled:bg-neutral-300 dark:disabled:bg-neutral-800 disabled:text-neutral-500 dark:disabled:text-neutral-500 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A] ${isBusy ? 'animate-spin' : ''}`}
            />
            <span>{isBusy ? 'Synchronising…' : 'Synchronise Now'}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            <Lock className="w-3.5 h-3.5" />
            <span>Admin sync only</span>
          </span>
        )}
      </div>
    </section>
  );
}

export function DataSourcesSection() {
  const { authorizedFetch } = useAuth();
  const { refreshDataset } = useBiData();
  const { refreshSyncStatus } = useSyncStatus();
  const [statusData, setStatusData] = useState<DataSourcesStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [connectingOAuth, setConnectingOAuth] = useState(false);
  const [popupBlockedUrl, setPopupBlockedUrl] = useState<string | null>(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [refreshingToken, setRefreshingToken] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [syncingTarget, setSyncingTarget] = useState<SheetSourceKey | 'all' | null>(null);

  const [actionNotice, setActionNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  // Data-quality issue investigator state
  const [investigatorOpen, setInvestigatorOpen] = useState(false);
  const [issueFilter, setIssueFilter] = useState<HealthIssueFilter>('all_issues');
  const [issueSource, setIssueSource] = useState<SheetSourceKey | 'all'>('all');
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [issuesData, setIssuesData] = useState<DataHealthIssuesResponse | null>(null);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchDataSourcesStatus(authorizedFetch);
      setStatusData(data);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'Unable to load Google Sheets data sources.'
      );
    } finally {
      setLoading(false);
    }
  }, [authorizedFetch]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  // Listen for OAuth popup completion postMessage (zero tokens sent over postMessage)
  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isAllowedOrigin) return;

      const data = event.data as {
        type?: string;
        success?: boolean;
        connectedEmail?: string | null;
        error?: string | null;
      };
      if (data?.type !== 'THG_GOOGLE_SHEETS_OAUTH_RESULT') return;

      setConnectingOAuth(false);
      setPopupBlockedUrl(null);
      void loadStatus();
      void refreshDataset();
      void refreshSyncStatus();

      if (data.success) {
        setActionNotice({
          kind: 'success',
          message: `Google account ${data.connectedEmail ?? ''} connected with read-only Google Sheets access. You can now synchronise Income_Data and Expesence_Data.`,
        });
      } else {
        setActionNotice({
          kind: 'error',
          message: data.error ?? 'Google OAuth authorization did not complete.',
        });
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [loadStatus, refreshDataset, refreshSyncStatus]);

  const loadIssues = useCallback(
    async (filter: HealthIssueFilter, source: SheetSourceKey | 'all') => {
      setIssuesLoading(true);
      setIssuesError(null);
      try {
        const result = await fetchDataHealthIssues(authorizedFetch, {
          filter,
          source,
          limit: 100,
        });
        setIssuesData(result);
      } catch (error) {
        setIssuesError(
          error instanceof Error ? error.message : 'Unable to query flagged data records.'
        );
      } finally {
        setIssuesLoading(false);
      }
    },
    [authorizedFetch]
  );

  useEffect(() => {
    if (investigatorOpen) {
      void loadIssues(issueFilter, issueSource);
    }
  }, [investigatorOpen, issueFilter, issueSource, loadIssues]);

  const handleOpenInvestigator = (filter: HealthIssueFilter) => {
    setIssueFilter(filter);
    setInvestigatorOpen(true);
    setExpandedRowKey(null);
  };

  const handleConnectGoogleAccount = async () => {
    setConnectingOAuth(true);
    setPopupBlockedUrl(null);
    setActionNotice(null);
    try {
      const { authUrl } = await startGoogleSheetsOAuth(authorizedFetch);
      const popup = window.open(
        authUrl,
        'thee_hair_guru_google_sheets_oauth',
        'width=580,height=680,noopener=no'
      );

      if (!popup || popup.closed) {
        setPopupBlockedUrl(authUrl);
        setConnectingOAuth(false);
        setActionNotice({
          kind: 'error',
          message:
            'Your browser blocked the Google authorization popup. Use the authorization link below or allow popups for this site.',
        });
        return;
      }

      // Reset spinner if user manually closes the popup without finishing
      const pollTimer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(pollTimer);
          setConnectingOAuth(false);
        }
      }, 600);
    } catch (error) {
      setConnectingOAuth(false);
      setActionNotice({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to start Google OAuth 2.0 connection.',
      });
    }
  };

  const handleDisconnectGoogleAccount = async () => {
    setDisconnecting(true);
    setActionNotice(null);
    try {
      const res = await disconnectGoogleSheetsOAuth(authorizedFetch);
      setStatusData(res.status);
      setConfirmingDisconnect(false);
      await Promise.all([refreshDataset(), refreshSyncStatus()]);
      setActionNotice({
        kind: 'success',
        message: res.revokedRemotely
          ? 'Google account disconnected and OAuth tokens revoked with Google.'
          : 'Google account disconnected and encrypted backend tokens removed.',
      });
    } catch (error) {
      setActionNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Failed to disconnect Google account.',
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleRefreshOAuthToken = async () => {
    setRefreshingToken(true);
    setActionNotice(null);
    try {
      const res = await refreshGoogleSheetsOAuthToken(authorizedFetch);
      setStatusData(res.status);
      await refreshSyncStatus();
      setActionNotice({
        kind: 'success',
        message: 'Backend Google OAuth access token refreshed successfully via stored refresh token.',
      });
    } catch (error) {
      await Promise.all([loadStatus(), refreshSyncStatus()]);
      setActionNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Token refresh failed.',
      });
    } finally {
      setRefreshingToken(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setActionNotice(null);
    try {
      const result = await testSpreadsheetConnection(authorizedFetch);
      await Promise.all([loadStatus(), refreshSyncStatus()]);
      if (result.connected) {
        setActionNotice({
          kind: 'success',
          message: `Connected to "${result.spreadsheetTitle ?? result.spreadsheetId}" as ${
            result.connectedEmail ?? 'authorized Google account'
          }. Detected ${result.detectedWorksheets.length} worksheet(s).`,
        });
      } else {
        setActionNotice({
          kind: 'error',
          message: result.error ?? 'Connection test did not succeed.',
        });
      }
    } catch (error) {
      setActionNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Connection test failed.',
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSync = async (target: SheetSourceKey | 'all') => {
    setSyncingTarget(target);
    setActionNotice(null);
    try {
      const response = await triggerManualSync(authorizedFetch, target);
      setStatusData(response.status);
      await Promise.all([refreshDataset(), refreshSyncStatus()]);
      if (response.result.status === 'success') {
        setActionNotice({
          kind: 'success',
          message: `Synchronisation completed (${response.result.incomeRecords} income · ${response.result.expenseRecords} expense · +${response.result.recordsAdded} added · ${response.result.recordsUpdated} updated).`,
        });
      } else {
        setActionNotice({
          kind: 'error',
          message:
            response.result.errorMessage ??
            'Synchronisation completed with errors. Review source diagnostics below.',
        });
      }
      if (investigatorOpen) {
        await loadIssues(issueFilter, issueSource);
      }
    } catch (error) {
      await refreshSyncStatus();
      setActionNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Manual synchronisation failed.',
      });
    } finally {
      setSyncingTarget(null);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-4">
        <div className="h-5 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="h-4 w-96 max-w-full bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="h-44 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-100 dark:border-neutral-800 rounded-lg animate-pulse" />
          <div className="h-44 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-100 dark:border-neutral-800 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError && !statusData) {
    return (
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-3">
        <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 text-sm font-medium">
          <AlertCircle className="w-4 h-4" />
          <span>Unable to load Master Google Spreadsheet status</span>
        </div>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadStatus()}
          className="px-3.5 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!statusData) {
    return null;
  }

  const { canManage, oauth, sources, health } = statusData;
  const oauthMeta = getOAuthStateMeta(oauth.connectionState);
  const isAnyBusy =
    syncingTarget !== null ||
    testingConnection ||
    connectingOAuth ||
    disconnecting ||
    refreshingToken ||
    statusData.isSyncing;

  const lastSuccessfulOverallSync =
    [sources.income.lastSuccessfulSyncAt, sources.expense.lastSuccessfulSyncAt]
      .filter((ts): ts is string => Boolean(ts))
      .sort()
      .reverse()[0] ?? null;

  const totalFlaggedCount =
    health.missingSubmissionIds +
    health.potentialDuplicates +
    health.missingDates +
    health.invalidDates +
    health.missingMonetaryValues +
    health.invalidMonetaryValues +
    health.suspiciousAmounts;

  return (
    <div className="space-y-6">
      {/* Google Sheets OAuth 2.0 Connection Panel */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
              Section C · Google Sheets Data Source (Google OAuth 2.0)
            </p>
            <h2 className="text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Google Sheets Data Source
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
              Connect the Google account that owns or accesses THEE HAIR GURU&apos;s Master
              Spreadsheet (
              <span className="font-mono text-xs text-[#0A0A0A] dark:text-[#FAFAFA]">
                Income_Data
              </span>{' '}
              and{' '}
              <span className="font-mono text-xs text-[#0A0A0A] dark:text-[#FAFAFA]">
                Expesence_Data
              </span>
              ). This authorization is independent of your Firebase application login and requests
              read-only spreadsheet access only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canManage ? (
              <>
                {!oauth.connected ? (
                  <button
                    type="button"
                    disabled={isAnyBusy || !oauth.clientConfigured}
                    onClick={() => void handleConnectGoogleAccount()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] disabled:bg-neutral-300 dark:disabled:bg-neutral-800 disabled:text-neutral-500 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A]" />
                    <span>
                      {connectingOAuth
                        ? 'Awaiting Google Sign-In…'
                        : oauth.connectionState === 'token_expired'
                          ? 'Reconnect Google Account'
                          : 'Connect Google Account'}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => void handleSync('all')}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] disabled:bg-neutral-200 dark:disabled:bg-neutral-800 disabled:text-neutral-500 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncingTarget === 'all' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {syncingTarget === 'all' ? 'Synchronising…' : 'Synchronise Now'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => void handleTestConnection()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#E5C158]" />
                      <span>{testingConnection ? 'Testing…' : 'Test Access'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => void handleConnectGoogleAccount()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                      <span>Reconnect</span>
                    </button>
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => setConfirmingDisconnect(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 bg-white dark:bg-[#1B1B1F] border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/60 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
                    >
                      <Link2Off className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                <Lock className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
                <span>Executive read-only oversight</span>
              </div>
            )}
          </div>
        </div>

        {/* Inline Disconnect Confirmation (no browser alert/confirm dialogs) */}
        {confirmingDisconnect && canManage && (
          <div className="rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-rose-900 dark:text-rose-200">
              <p className="font-semibold">Disconnect {oauth.connectedEmail ?? 'Google account'}?</p>
              <p className="mt-0.5 text-rose-800 dark:text-rose-300">
                This revokes the Google Sheets OAuth token and deletes stored refresh credentials on
                the backend. Previously synced records remain safely cached until reconnected.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={disconnecting}
                onClick={() => setConfirmingDisconnect(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={disconnecting}
                onClick={() => void handleDisconnectGoogleAccount()}
                className="px-3 py-1.5 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 disabled:bg-rose-300 dark:disabled:bg-rose-900 rounded-md cursor-pointer"
              >
                {disconnecting ? 'Disconnecting…' : 'Confirm Disconnect'}
              </button>
            </div>
          </div>
        )}

        {/* Key Metadata Grid */}
        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              OAuth Authorization Status
            </p>
            <p className={`mt-1 text-sm font-medium ${oauthMeta.colorClass}`}>{oauthMeta.label}</p>
            {oauth.connected && (
              <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                Scope: spreadsheets.readonly · Offline refresh{' '}
                {oauth.hasRefreshToken ? 'enabled' : 'unavailable'}
              </p>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Google Account Connected
            </p>
            <p className="mt-1 font-mono text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] break-all">
              {oauth.connectedEmail ?? 'Not connected'}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              {oauth.connectedAt
                ? `Connected ${formatTimestamp(oauth.connectedAt)}`
                : 'May differ from your Firebase app account'}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Last Successful Synchronisation
            </p>
            <p className="mt-1 font-mono tabular-nums text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {formatTimestamp(lastSuccessfulOverallSync)}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
              {statusData.scheduler.intervalMinutes >= 5
                ? `Interval: every ${statusData.scheduler.intervalMinutes} min`
                : 'Interval: manual mode'}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Next Scheduled Synchronisation
            </p>
            <p className="mt-1 font-mono tabular-nums text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {statusData.scheduler.nextScheduledSyncAt
                ? formatTimestamp(statusData.scheduler.nextScheduledSyncAt)
                : oauth.connected && statusData.scheduler.intervalMinutes >= 5
                  ? 'Pending first sync'
                  : statusData.scheduler.externalSchedulerConfigured
                    ? 'Next five-minute execution window'
                    : 'Not scheduled'}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              {statusData.scheduler.schedulerHealth === 'active'
                ? 'Scheduler health: Active (Google Cloud Scheduler · OIDC)'
                : statusData.scheduler.schedulerHealth === 'awaiting_oauth'
                  ? 'Scheduler health: Standby (awaiting OAuth)'
                  : 'Scheduler health: Disabled'}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Synchronised Records & Snapshot
            </p>
            <p className="mt-1 font-mono tabular-nums text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {sources.income.recordCount.toLocaleString()} Income ·{' '}
              {sources.expense.recordCount.toLocaleString()} Expense
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
              Current snapshot version: v{statusData.snapshotVersion}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Central Storage Health</p>
            <p
              className={`mt-1 text-xs font-medium ${
                statusData.storageHealth.status === 'healthy'
                  ? 'text-[#8A690E] dark:text-[#E5C158]'
                  : statusData.storageHealth.status === 'degraded'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              Firestore Durable Store ·{' '}
              {statusData.storageHealth.status === 'healthy'
                ? 'Healthy'
                : statusData.storageHealth.status === 'degraded'
                  ? 'Degraded'
                  : 'Unavailable'}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono truncate">
              DB: {statusData.storageHealth.databaseId}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Master Spreadsheet Name</p>
            <p className="mt-1 text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {statusData.spreadsheetTitle ?? 'Not yet verified'}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Master Spreadsheet ID</p>
            <p className="mt-1 font-mono text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] break-all">
              {statusData.spreadsheetId}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Available Worksheets</p>
            <p className="mt-1 font-mono text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] break-words">
              {statusData.detectedWorksheets.length > 0
                ? statusData.detectedWorksheets.join(' · ')
                : 'None detected yet'}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md p-3">
            <p className="font-medium text-neutral-700 dark:text-neutral-200">
              Scheduler & Scale-to-Zero Status
            </p>
            <p className="mt-1 text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {statusData.scheduler.scaleToZeroNote}
            </p>
          </div>
          <div className="bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md p-3">
            <p className="font-medium text-neutral-700 dark:text-neutral-200">
              Latest Synchronisation Error
            </p>
            <p
              className={`mt-1 leading-relaxed ${
                statusData.latestError
                  ? 'text-rose-700 dark:text-rose-400 font-medium'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {statusData.latestError ?? 'None recorded.'}
            </p>
          </div>
        </div>

        {/* Backend Token Refresh Verification Strip (when connected, Admin only) */}
        {canManage && oauth.connected && (
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-300">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0" />
              <span>
                OAuth tokens are encrypted at rest on the backend (AES-256-GCM) and never sent to
                the browser.
                {oauth.lastRefreshedAt && (
                  <>
                    {' '}
                    Last token refresh:{' '}
                    <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                      {formatTimestamp(oauth.lastRefreshedAt)}
                    </span>
                    .
                  </>
                )}
              </span>
            </div>
            {oauth.hasRefreshToken && (
              <button
                type="button"
                disabled={isAnyBusy}
                onClick={() => void handleRefreshOAuthToken()}
                className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] disabled:opacity-50 cursor-pointer shrink-0"
              >
                {refreshingToken ? 'Refreshing token…' : 'Test Token Refresh'}
              </button>
            )}
          </div>
        )}

        {oauth.tokenError && (
          <div className="rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/50 p-3.5 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{oauth.tokenError}</span>
          </div>
        )}

        {actionNotice && (
          <div
            className={`rounded-md border p-3.5 text-xs flex items-start gap-2.5 ${
              actionNotice.kind === 'success'
                ? 'bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border-[#C9A227]/50 dark:border-[#D4AF37]/30 text-[#0A0A0A] dark:text-[#FAFAFA]'
                : 'bg-rose-50/60 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
            }`}
          >
            {actionNotice.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{actionNotice.message}</span>
          </div>
        )}

        {popupBlockedUrl && (
          <div className="rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] p-3.5 text-xs text-neutral-700 dark:text-neutral-200 flex items-center justify-between gap-3">
            <span>Open Google authorization directly in a new tab if popups are blocked:</span>
            <a
              href={popupBlockedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] shrink-0"
            >
              <span>Authorize with Google</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Clear Backend Google OAuth 2.0 Setup Instructions when Client ID / Secret are not yet configured */}
        {!oauth.clientConfigured && (
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              <Wrench className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158]" />
              <span>Google Cloud OAuth 2.0 Setup Required</span>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              No service-account JSON keys are required. Configure a standard Google Cloud OAuth 2.0
              Web Application Client so an Administrator can authorize the Google account that owns
              or accesses the Master Spreadsheet:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
              <li>
                In Google Cloud Console, enable the{' '}
                <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                  Google Sheets API
                </span>{' '}
                and configure the{' '}
                <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                  OAuth Consent Screen
                </span>{' '}
                (add the spreadsheet owner&apos;s Google account under Test Users if the app is in
                Testing mode).
              </li>
              <li>
                Create an{' '}
                <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                  OAuth 2.0 Client ID
                </span>{' '}
                (Web application) and add this exact{' '}
                <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                  Authorized Redirect URI
                </span>
                :
                <div className="mt-1 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded px-2.5 py-1.5 font-mono text-[11px] text-[#0A0A0A] dark:text-[#FAFAFA] break-all">
                  {oauth.redirectUri}
                </div>
              </li>
              <li>
                Add these two backend secrets in AI Studio Secrets:
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                  {' '}
                  GOOGLE_OAUTH_CLIENT_ID
                </span>{' '}
                and{' '}
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                  GOOGLE_OAUTH_CLIENT_SECRET
                </span>
                .
              </li>
              <li>
                Restart the app, then click{' '}
                <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                  Connect Google Account
                </span>{' '}
                above and choose the Google account with access to Master Spreadsheet{' '}
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                  {statusData.spreadsheetId}
                </span>
                .
              </li>
            </ol>
          </div>
        )}
      </section>

      {/* Two Source Cards: INCOME DATA and EXPENSE DATA */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <DataSourceCard
          title="INCOME DATA"
          sourceState={sources.income}
          canManage={canManage}
          oauthConnected={oauth.connected}
          isBusy={syncingTarget === 'income' || syncingTarget === 'all' || statusData.isSyncing}
          onSyncSource={(src) => void handleSync(src)}
        />
        <DataSourceCard
          title="EXPENSE DATA"
          sourceState={sources.expense}
          canManage={canManage}
          oauthConnected={oauth.connected}
          isBusy={syncingTarget === 'expense' || syncingTarget === 'all' || statusData.isSyncing}
          onSyncSource={(src) => void handleSync(src)}
        />
      </div>

      {/* DATA HEALTH MONITOR */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
              Data Integrity & Reconciliation Diagnostics
            </p>
            <h3 className="mt-1 text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              DATA HEALTH MONITOR
            </h3>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
              Monitors completeness, duplicate Submission IDs, date and RWF monetary parsing, and
              synchronisation reliability without altering source records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (investigatorOpen) {
                setInvestigatorOpen(false);
              } else {
                handleOpenInvestigator('all_issues');
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#E5C158]" />
            <span>
              {investigatorOpen
                ? 'Hide Issue Investigator'
                : `Investigate Flagged Records (${totalFlaggedCount.toLocaleString()})`}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <div className="p-4 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Total income records</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {health.totalIncomeRecords.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
              Income_Data
            </p>
          </div>

          <div className="p-4 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Total expense records</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {health.totalExpenseRecords.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
              Expesence_Data
            </p>
          </div>

          <div className="p-4 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Valid records</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#8A690E] dark:text-[#E5C158]">
              {health.validRecords.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              Zero quality flags
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenInvestigator('missing_submission_id')}
            className="text-left p-4 bg-neutral-50 dark:bg-[#1B1B1F] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/10 border border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/50 rounded-md transition-colors cursor-pointer"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Records missing Submission IDs
            </p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
                health.missingSubmissionIds > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#0A0A0A] dark:text-[#FAFAFA]'
              }`}
            >
              {health.missingSubmissionIds.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] font-medium text-[#8A690E] dark:text-[#E5C158]">
              Investigate →
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleOpenInvestigator('duplicate_submission_id')}
            className="text-left p-4 bg-neutral-50 dark:bg-[#1B1B1F] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/10 border border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/50 rounded-md transition-colors cursor-pointer"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Potential duplicates</p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
                health.potentialDuplicates > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#0A0A0A] dark:text-[#FAFAFA]'
              }`}
            >
              {health.potentialDuplicates.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] font-medium text-[#8A690E] dark:text-[#E5C158]">
              Investigate →
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleOpenInvestigator('missing_date')}
            className="text-left p-4 bg-neutral-50 dark:bg-[#1B1B1F] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/10 border border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/50 rounded-md transition-colors cursor-pointer"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Records missing dates</p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
                health.missingDates + health.invalidDates > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#0A0A0A] dark:text-[#FAFAFA]'
              }`}
            >
              {health.missingDates.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#8A690E] dark:text-[#E5C158] tabular-nums">
              {health.invalidDates > 0
                ? `${health.invalidDates} unparseable · Investigate →`
                : 'Investigate →'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleOpenInvestigator('missing_amount')}
            className="text-left p-4 bg-neutral-50 dark:bg-[#1B1B1F] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/10 border border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/50 rounded-md transition-colors cursor-pointer"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Records missing monetary values
            </p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
                health.missingMonetaryValues + health.invalidMonetaryValues > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#0A0A0A] dark:text-[#FAFAFA]'
              }`}
            >
              {health.missingMonetaryValues.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#8A690E] dark:text-[#E5C158] tabular-nums">
              {health.invalidMonetaryValues + health.suspiciousAmounts > 0
                ? `${health.invalidMonetaryValues + health.suspiciousAmounts} invalid/suspicious · Investigate →`
                : 'Investigate →'}
            </p>
          </button>

          <div className="p-4 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Synchronisation failures
            </p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
                health.synchronisationFailures > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#0A0A0A] dark:text-[#FAFAFA]'
              }`}
            >
              {health.synchronisationFailures.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              {statusData.syncLogs.length > 0
                ? `Last run: ${statusData.syncLogs[0].status.replace('_', ' ')}`
                : 'No runs recorded yet'}
            </p>
          </div>
        </div>

        {/* Interactive Data-Quality Issue Investigator */}
        {investigatorOpen && (
          <div className="pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158]" />
                <h4 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                  Data-Quality Issue Investigator
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="health-issue-filter">
                  Filter by issue type
                </label>
                <select
                  id="health-issue-filter"
                  value={issueFilter}
                  onChange={(e) => setIssueFilter(e.target.value as HealthIssueFilter)}
                  className="text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md px-2.5 py-1.5 text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
                >
                  {FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <label className="sr-only" htmlFor="health-issue-source">
                  Filter by source worksheet
                </label>
                <select
                  id="health-issue-source"
                  value={issueSource}
                  onChange={(e) => setIssueSource(e.target.value as SheetSourceKey | 'all')}
                  className="text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md px-2.5 py-1.5 text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
                >
                  <option value="all">All worksheets</option>
                  <option value="income">Income_Data</option>
                  <option value="expense">Expesence_Data</option>
                </select>
              </div>
            </div>

            {issuesLoading ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4">
                Loading flagged records…
              </p>
            ) : issuesError ? (
              <p className="text-xs text-rose-700 dark:text-rose-400 py-3">{issuesError}</p>
            ) : !issuesData || issuesData.items.length === 0 ? (
              <div className="bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md p-4 text-xs text-neutral-600 dark:text-neutral-300">
                No flagged records match the selected filter.
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                  Showing {issuesData.items.length} of {issuesData.totalMatching} matching flagged
                  record(s). Original source fields are preserved verbatim.
                </p>
                <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 font-medium">
                        <th className="py-2.5 px-3">Row</th>
                        <th className="py-2.5 px-3">Worksheet</th>
                        <th className="py-2.5 px-3">Submission ID</th>
                        <th className="py-2.5 px-3">Date (Original)</th>
                        <th className="py-2.5 px-3">Amount (Original)</th>
                        <th className="py-2.5 px-3">Flags</th>
                        <th className="py-2.5 px-3 text-right">Raw Columns</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                      {issuesData.items.map((rec) => {
                        const isExpanded = expandedRowKey === rec.recordKey;
                        return (
                          <React.Fragment key={rec.recordKey}>
                            <tr className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10">
                              <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-700 dark:text-neutral-200">
                                #{rec.sourceRowNumber}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">
                                {rec.worksheetName}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-neutral-700 dark:text-neutral-200">
                                {rec.submissionId ?? (
                                  <span className="text-rose-700 dark:text-rose-400">Missing</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-neutral-700 dark:text-neutral-200">
                                {rec.originalDateValue ?? '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-700 dark:text-neutral-200">
                                {rec.originalAmountValue ?? '—'}
                              </td>
                              <td className="py-2.5 px-3 text-rose-700 dark:text-rose-400">
                                {rec.flags.map((f) => FLAG_LABELS[f]).join(' · ')}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedRowKey(isExpanded ? null : rec.recordKey)
                                  }
                                  className="text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] font-medium cursor-pointer"
                                >
                                  {isExpanded ? 'Hide' : 'Inspect'}
                                </button>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-neutral-50/90 dark:bg-[#18181B]">
                                <td colSpan={7} className="p-3">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {Object.entries(rec.rawFields).map(([header, value]) => (
                                      <div
                                        key={header}
                                        className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded px-2.5 py-1.5"
                                      >
                                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                                          {header}
                                        </p>
                                        <p className="font-mono text-xs text-[#0A0A0A] dark:text-[#FAFAFA] break-words">
                                          {value === '' ? '—' : value}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
