import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Database,
  Link2,
  RefreshCw,
} from 'lucide-react';
import { useSyncStatus } from '../google-sheets/SyncStatusContext';
import type { OAuthConnectionState, SyncIndicatorStatus } from '../google-sheets/types';

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getConnectionLabel(state: OAuthConnectionState): string {
  switch (state) {
    case 'connected':
      return 'Connected';
    case 'token_expired':
      return 'Authorization expired';
    case 'oauth_not_configured':
      return 'Not configured';
    case 'disconnected':
    default:
      return 'Disconnected';
  }
}

function getIndicatorMeta(indicator: SyncIndicatorStatus): {
  tooltip: string;
  heading: string;
  dotClass: string;
  textClass: string;
} {
  switch (indicator) {
    case 'synchronized':
      return {
        tooltip: 'Synchronized',
        heading: 'Synchronized',
        dotClass: 'bg-emerald-600 dark:bg-emerald-500',
        textClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'syncing':
      return {
        tooltip: 'Synchronizing',
        heading: 'Synchronizing…',
        dotClass: 'bg-amber-500',
        textClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'attention_required':
    default:
      return {
        tooltip: 'Sync required',
        heading: 'Attention Required',
        dotClass: 'bg-rose-600 dark:bg-rose-500',
        textClass: 'text-rose-700 dark:text-rose-400',
      };
  }
}

export function SyncStatusBell() {
  const { syncStatus, isLoading, isTriggeringSync, actionError, clearActionError, triggerSyncNow } =
    useSyncStatus();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const indicator: SyncIndicatorStatus = syncStatus?.indicator ?? 'attention_required';
  const meta = getIndicatorMeta(indicator);
  const isSyncing = indicator === 'syncing';
  const isSampleData = syncStatus?.isSampleData ?? true;
  const oauthConnected = syncStatus?.oauthConnected ?? false;

  const latestResultLabel = (() => {
    if (isSyncing) return 'Synchronization in progress…';
    if (!syncStatus?.latestSyncResult) {
      return isSampleData ? 'No live sync recorded yet' : 'Not available';
    }
    if (syncStatus.latestSyncResult === 'success') {
      const added = syncStatus.latestSyncRecordsAdded;
      const updated = syncStatus.latestSyncRecordsUpdated;
      if (added > 0 || updated > 0) {
        return `Success (+${added} new, ${updated} updated)`;
      }
      return 'Success (Up to date)';
    }
    if (syncStatus.latestSyncResult === 'partial_error') {
      return 'Partial error';
    }
    return 'Failed';
  })();

  const displayedError = actionError ?? syncStatus?.errorSummary ?? null;
  const nextSyncText = syncStatus?.nextScheduledSyncAt
    ? formatDateTime(syncStatus.nextScheduledSyncAt)
    : oauthConnected
      ? 'Not scheduled'
      : 'Paused until connected';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          clearActionError();
          setOpen((prev) => !prev);
        }}
        title={meta.tooltip}
        aria-label={`Synchronization status: ${meta.tooltip}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181B] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-neutral-50 dark:hover:bg-neutral-800/80 hover:border-[#C9A227]/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
      >
        <Bell
          className={`w-4 h-4 text-[#0A0A0A] dark:text-[#FAFAFA] ${
            isSyncing ? 'animate-pulse motion-reduce:animate-none' : ''
          }`}
          aria-hidden="true"
        />

        {/* Compact Status Dot */}
        <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
          {isSyncing && (
            <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2.5 w-2.5 ring-2 ring-white dark:ring-[#18181B] ${meta.dotClass}`}
          />
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Synchronization status details"
          className="absolute right-0 mt-2 w-80 sm:w-[336px] bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg z-40 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#0A0A0A] dark:bg-[#0D0D10] text-white border-b border-transparent dark:border-neutral-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
              <span className="text-xs font-semibold tracking-wide truncate">
                {isLoading && !syncStatus ? 'Checking Status…' : meta.heading}
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#D4AF37] shrink-0">
              Google Sheets Sync
            </span>
          </div>

          {/* Distinct Sample Data Notice */}
          {isSampleData && (
            <div className="px-4 py-2.5 bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border-b border-[#C9A227]/40 dark:border-[#D4AF37]/25 flex items-start gap-2.5">
              <Database className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">Sample Data Active</p>
                <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-snug mt-0.5">
                  Simulated dataset active until live synchronization completes.
                </p>
              </div>
            </div>
          )}

          {/* Synchronization Details */}
          <div className="p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37] shrink-0" aria-hidden="true" />
                <span>Connection Status</span>
              </span>
              <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA] text-right">
                {syncStatus ? getConnectionLabel(syncStatus.connectionState) : 'Checking…'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37] shrink-0" aria-hidden="true" />
                <span>Last Successful Sync</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[#0A0A0A] dark:text-[#FAFAFA] text-right">
                {formatDateTime(syncStatus?.lastSuccessfulSyncAt ?? null)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37] shrink-0" aria-hidden="true" />
                <span>Next Scheduled Sync</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[#0A0A0A] dark:text-[#FAFAFA] text-right">
                {nextSyncText}
              </span>
            </div>

            <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-start justify-between gap-3">
              <span className="text-neutral-500 dark:text-neutral-400 shrink-0">Latest Result</span>
              <span className={`font-medium text-right ${meta.textClass}`}>
                {latestResultLabel}
              </span>
            </div>

            {displayedError && (
              <div
                role="alert"
                className="rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3 py-2 flex items-start gap-2 text-[11px] text-rose-800 dark:text-rose-200"
              >
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-snug">{displayedError}</span>
              </div>
            )}
          </div>

          {/* Sync Now Action — Rendered ONLY for Authorized Administrators */}
          {syncStatus?.canSyncNow && (
            <div className="px-4 py-3 bg-neutral-50 dark:bg-[#1B1B1F] border-t border-neutral-100 dark:border-neutral-800">
              <button
                type="button"
                disabled={isSyncing || isTriggeringSync || !oauthConnected}
                onClick={() => void triggerSyncNow()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#0A0A0A] hover:bg-neutral-800 dark:bg-[#D4AF37] dark:text-[#0A0A0A] dark:hover:bg-[#E5C158] disabled:bg-neutral-200 dark:disabled:bg-neutral-800 disabled:text-neutral-500 dark:disabled:text-neutral-500 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A] ${
                    isSyncing || isTriggeringSync ? 'animate-spin motion-reduce:animate-none' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isSyncing || isTriggeringSync ? 'Synchronizing…' : 'Sync Now'}
                </span>
              </button>
              {!oauthConnected && (
                <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 text-center">
                  Connect Google Sheets in Management to enable manual sync.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
