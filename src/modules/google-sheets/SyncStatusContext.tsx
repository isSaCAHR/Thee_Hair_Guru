import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '../auth/AuthContext';
import { useBiData } from '../bi-data/BiDataContext';
import { hasPermission, Permission } from '../permissions/permissions';
import { fetchSyncIndicatorStatus, triggerManualSync } from './googleSheetsService';
import type { SyncIndicatorSummaryResponse } from './types';

interface SyncStatusContextValue {
  syncStatus: SyncIndicatorSummaryResponse | null;
  isLoading: boolean;
  isTriggeringSync: boolean;
  actionError: string | null;
  clearActionError: () => void;
  refreshSyncStatus: () => Promise<void>;
  triggerSyncNow: () => Promise<void>;
}

const IDLE_POLL_MS = 60_000;
const ACTIVE_SYNC_POLL_MS = 4_000;
const VISIBILITY_MIN_INTERVAL_MS = 10_000;

const SyncStatusContext = createContext<SyncStatusContextValue | null>(null);

export function SyncStatusProvider({ children }: { children: React.ReactNode }) {
  const { authorizedFetch, effectiveRole, isAuthenticated } = useAuth();
  const { dataset, refreshDataset } = useBiData();

  const canManageSync = hasPermission(effectiveRole, Permission.MANAGE_DATA_SOURCES);

  const [syncStatus, setSyncStatus] = useState<SyncIndicatorSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isTriggeringSync, setIsTriggeringSync] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const lastCheckedAtMsRef = useRef<number>(0);
  const inFlightFetchRef = useRef<Promise<void> | null>(null);
  const prevSyncKeyRef = useRef<string | null>(null);
  const prevWasSyncingRef = useRef<boolean>(false);

  const refreshSyncStatus = useCallback(async () => {
    if (!isAuthenticated) return;
    if (inFlightFetchRef.current) {
      return inFlightFetchRef.current;
    }

    const task = (async () => {
      try {
        const next = await fetchSyncIndicatorStatus(authorizedFetch);
        lastCheckedAtMsRef.current = Date.now();

        const nextKey = `${next.hasVerifiedLiveData}:${next.lastSuccessfulSyncAt ?? ''}:${next.updatedAt ?? ''}`;
        const wasSyncing = prevWasSyncingRef.current;
        const previousKey = prevSyncKeyRef.current;

        prevWasSyncingRef.current = next.isSyncing;
        prevSyncKeyRef.current = nextKey;

        setSyncStatus(next);

        if (
          (wasSyncing && !next.isSyncing) ||
          (previousKey !== null && previousKey !== nextKey)
        ) {
          void refreshDataset();
        }
      } catch {
        // Keep last known backend state; never fabricate a connected/synchronized status
      } finally {
        setIsLoading(false);
      }
    })();

    inFlightFetchRef.current = task;
    try {
      await task;
    } finally {
      inFlightFetchRef.current = null;
    }
  }, [authorizedFetch, isAuthenticated, refreshDataset]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshSyncStatus();
  }, [isAuthenticated, refreshSyncStatus]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const pollInterval =
      syncStatus?.isSyncing || isTriggeringSync ? ACTIVE_SYNC_POLL_MS : IDLE_POLL_MS;

    const timerId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void refreshSyncStatus();
    }, pollInterval);

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCheckedAtMsRef.current < VISIBILITY_MIN_INTERVAL_MS) return;
      void refreshSyncStatus();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, isTriggeringSync, refreshSyncStatus, syncStatus?.isSyncing]);

  const triggerSyncNow = useCallback(async () => {
    if (!canManageSync || isTriggeringSync || syncStatus?.isSyncing) {
      return;
    }

    setIsTriggeringSync(true);
    setActionError(null);
    try {
      const response = await triggerManualSync(authorizedFetch, 'all');
      if (response.result.status !== 'success') {
        setActionError(
          response.result.errorMessage ?? 'Synchronization finished with errors.'
        );
      }
      await Promise.all([refreshDataset(), refreshSyncStatus()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to complete synchronization.'
      );
      await refreshSyncStatus();
    } finally {
      setIsTriggeringSync(false);
    }
  }, [
    authorizedFetch,
    canManageSync,
    isTriggeringSync,
    refreshDataset,
    refreshSyncStatus,
    syncStatus?.isSyncing,
  ]);

  const effectiveStatus = useMemo<SyncIndicatorSummaryResponse | null>(() => {
    if (!syncStatus) {
      if (isTriggeringSync) {
        return {
          indicator: 'syncing',
          isSampleData: !dataset || dataset.mode === 'sample_development',
          isSyncing: true,
          connectionState: 'disconnected',
          oauthConnected: false,
          hasVerifiedLiveData: dataset?.mode === 'live_master_sheet',
          lastSuccessfulSyncAt: dataset?.syncedAt ?? null,
          nextScheduledSyncAt: null,
          latestSyncResult: null,
          latestSyncCompletedAt: null,
          latestSyncRecordsAdded: 0,
          latestSyncRecordsUpdated: 0,
          errorSummary: null,
          canSyncNow: canManageSync,
          updatedAt: null,
        };
      }
      return null;
    }

    const isSample = syncStatus.isSampleData || dataset?.mode === 'sample_development';
    const syncing = isTriggeringSync || syncStatus.isSyncing;

    // Never show green if sample data is active or sync is running
    const indicator = syncing
      ? 'syncing'
      : !isSample && syncStatus.indicator === 'synchronized'
        ? 'synchronized'
        : 'attention_required';

    return {
      ...syncStatus,
      indicator,
      isSampleData: isSample,
      isSyncing: syncing,
      canSyncNow: canManageSync && syncStatus.canSyncNow,
    };
  }, [canManageSync, dataset, isTriggeringSync, syncStatus]);

  const value = useMemo<SyncStatusContextValue>(
    () => ({
      syncStatus: effectiveStatus,
      isLoading,
      isTriggeringSync,
      actionError,
      clearActionError: () => setActionError(null),
      refreshSyncStatus,
      triggerSyncNow,
    }),
    [actionError, effectiveStatus, isLoading, isTriggeringSync, refreshSyncStatus, triggerSyncNow]
  );

  return <SyncStatusContext.Provider value={value}>{children}</SyncStatusContext.Provider>;
}

export function useSyncStatus(): SyncStatusContextValue {
  const ctx = useContext(SyncStatusContext);
  if (!ctx) {
    throw new Error('useSyncStatus must be used within SyncStatusProvider');
  }
  return ctx;
}
