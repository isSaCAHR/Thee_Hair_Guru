import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, Server } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useBiData } from '../../bi-data/BiDataContext';
import { useSyncStatus } from '../../google-sheets/SyncStatusContext';
import {
  fetchDataSourcesStatus,
  triggerManualSync,
} from '../../google-sheets/googleSheetsService';
import type {
  DataSourcesStatusResponse,
  SheetSourceKey,
  SyncLogEntry,
} from '../../google-sheets/types';

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never synced';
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

function getLogStatusMeta(status: SyncLogEntry['status']): { label: string; colorClass: string } {
  switch (status) {
    case 'success':
      return { label: 'Success', colorClass: 'text-[#8A690E] dark:text-[#E5C158]' };
    case 'partial_error':
      return { label: 'Partial Error', colorClass: 'text-rose-600 dark:text-rose-400' };
    case 'failed':
    default:
      return { label: 'Failed', colorClass: 'text-rose-700 dark:text-rose-400' };
  }
}

export function SynchronisationSection() {
  const { authorizedFetch } = useAuth();
  const { refreshDataset } = useBiData();
  const { refreshSyncStatus } = useSyncStatus();
  const [statusData, setStatusData] = useState<DataSourcesStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncingTarget, setSyncingTarget] = useState<SheetSourceKey | 'all' | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDataSourcesStatus(authorizedFetch);
      setStatusData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load synchronisation status.');
    } finally {
      setLoading(false);
    }
  }, [authorizedFetch]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleTriggerSync = async (target: SheetSourceKey | 'all') => {
    setSyncingTarget(target);
    setNotice(null);
    try {
      const response = await triggerManualSync(authorizedFetch, target);
      setStatusData(response.status);
      await Promise.all([refreshDataset(), refreshSyncStatus()]);
      if (response.result.status === 'success') {
        setNotice({
          kind: 'success',
          message: `Synchronisation succeeded · ${response.result.incomeRecords} income · ${response.result.expenseRecords} expense · +${response.result.recordsAdded} new · ${response.result.recordsUpdated} updated.`,
        });
      } else {
        setNotice({
          kind: 'error',
          message:
            response.result.errorMessage ??
            'Synchronisation finished with errors. Inspect the history log below.',
        });
      }
    } catch (err) {
      await refreshSyncStatus();
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Manual synchronisation failed.',
      });
    } finally {
      setSyncingTarget(null);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-3">
        <div className="h-5 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="h-4 w-80 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
      </div>
    );
  }

  if (error && !statusData) {
    return (
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-3">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{error}</p>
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

  const isBusy = syncingTarget !== null || statusData.isSyncing;
  const lastLog = statusData.syncLogs[0] ?? null;
  const oauthReady = statusData.oauth.connected;

  return (
    <div className="space-y-6">
      {/* Synchronisation Control Surface */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
              Section D · Data Ingestion Pipeline
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Synchronisation
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
              Execute manual or 5-minute automatic synchronisation between the Master Google
              Spreadsheet and THEE HAIR GURU&apos;s central backend data store via Google OAuth 2.0.
            </p>
          </div>

          {statusData.canManage && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy || !oauthReady}
                onClick={() => void handleTriggerSync('income')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingTarget === 'income' ? 'animate-spin' : ''}`}
                />
                <span>Sync Income_Data</span>
              </button>
              <button
                type="button"
                disabled={isBusy || !oauthReady}
                onClick={() => void handleTriggerSync('expense')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingTarget === 'expense' ? 'animate-spin' : ''}`}
                />
                <span>Sync Expesence_Data</span>
              </button>
              <button
                type="button"
                disabled={isBusy || !oauthReady}
                onClick={() => void handleTriggerSync('all')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] disabled:bg-neutral-300 dark:disabled:bg-neutral-800 disabled:text-neutral-500 dark:disabled:text-neutral-500 disabled:cursor-not-allowed rounded-md cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A] ${syncingTarget === 'all' ? 'animate-spin' : ''}`}
                />
                <span>{syncingTarget === 'all' ? 'Synchronising…' : 'Synchronise All Now'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Google OAuth State</p>
            <p className="mt-1 font-mono text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {statusData.isSyncing
                ? 'Running'
                : statusData.oauth.connected
                  ? 'Connected'
                  : statusData.oauth.clientConfigured
                    ? 'Disconnected'
                    : 'Awaiting OAuth Setup'}
            </p>
            {statusData.oauth.connectedEmail && (
              <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono truncate">
                {statusData.oauth.connectedEmail}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Last Synchronisation</p>
            <p className="mt-1 font-mono tabular-nums text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {formatTimestamp(lastLog?.completedAt ?? statusData.updatedAt)}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
              Snapshot v{statusData.snapshotVersion}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Automatic Sync Interval
            </p>
            <p className="mt-1 text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {statusData.scheduler.schedulerRunning && statusData.scheduler.intervalMinutes >= 5
                ? `Every ${statusData.scheduler.intervalMinutes} minutes`
                : statusData.scheduler.externalSchedulerConfigured
                  ? 'Enabled — Google Cloud Scheduler'
                  : 'Disabled (manual only)'}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              Next:{' '}
              {statusData.scheduler.nextScheduledSyncAt
                ? formatTimestamp(statusData.scheduler.nextScheduledSyncAt)
                : statusData.scheduler.externalSchedulerConfigured
                  ? 'Every 5 minutes · Google OIDC'
                  : 'Awaiting OAuth'}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Google Cloud Scheduler
            </p>
            <p className="mt-1 text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {statusData.scheduler.externalSchedulerConfigured ? 'Enabled — Google OIDC' : 'Not configured'}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
              Every 5 minutes · Africa/Kigali
            </p>
          </div>
        </div>

        {notice && (
          <div
            className={`rounded-md border p-3.5 text-xs flex items-start gap-2.5 ${
              notice.kind === 'success'
                ? 'bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border-[#C9A227]/50 dark:border-[#D4AF37]/30 text-[#0A0A0A] dark:text-[#FAFAFA]'
                : 'bg-rose-50/60 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
            }`}
          >
            {notice.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{notice.message}</span>
          </div>
        )}

        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-300">
          <Server className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              Pipeline Architecture:
            </span>{' '}
            Master Google Spreadsheet → Backend Google OAuth 2.0 (Read-Only + Encrypted Refresh
            Token) → Normalisation &amp; Duplicate Detection → Central Firestore Durable Store
            (Chunked Atomic Snapshots) → Role-Filtered BI Data Layer &amp; Dashboards.
          </p>
        </div>
      </section>

      {/* Persisted Synchronisation History */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158]" />
            <h3 className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Synchronisation History
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] cursor-pointer"
          >
            Refresh log
          </button>
        </div>

        {statusData.syncLogs.length === 0 ? (
          <div className="bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md p-4 text-xs text-neutral-600 dark:text-neutral-300">
            No synchronisation runs have been recorded yet. Connect your Google account in Section C
            (Data Sources) to begin synchronising.
          </div>
        ) : (
          <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 font-medium">
                  <th className="py-2.5 px-3">Completed</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-3">Trigger</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Records (Inc / Exp)</th>
                  <th className="py-2.5 px-3 text-right">Delta</th>
                  <th className="py-2.5 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {statusData.syncLogs.map((log) => {
                  const statusMeta = getLogStatusMeta(log.status);
                  return (
                    <tr key={log.id} className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-700 dark:text-neutral-200 whitespace-nowrap">
                        {formatTimestamp(log.completedAt)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                        {log.target === 'all'
                          ? 'Income + Expense'
                          : log.target === 'income'
                            ? 'Income_Data'
                            : 'Expesence_Data'}
                      </td>
                      <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300 capitalize whitespace-nowrap">
                        {log.trigger}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-medium whitespace-nowrap ${statusMeta.colorClass}`}
                      >
                        {statusMeta.label}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                        {log.incomeRecords.toLocaleString()} / {log.expenseRecords.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-neutral-700 dark:text-neutral-200 whitespace-nowrap">
                        +{log.recordsAdded} · {log.recordsUpdated} upd
                      </td>
                      <td
                        className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300 max-w-xs truncate"
                        title={log.errorMessage ?? log.triggeredBy}
                      >
                        {log.errorMessage ? (
                          <span className="text-rose-700 dark:text-rose-400">
                            {log.errorMessage}
                          </span>
                        ) : (
                          <span>By {log.triggeredBy}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
