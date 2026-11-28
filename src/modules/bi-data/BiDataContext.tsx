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
import { hasPermission, Permission } from '../permissions/permissions';
import { loadBiDataset } from './biDataService';
import { resolveDateRangePreset } from './dateFilterUtils';
import type { BiDataset, DateRangeFilter, GlobalDatePreset } from './types';

interface BiDataContextValue {
  dataset: BiDataset | null;
  isLoading: boolean;
  dateRange: DateRangeFilter;
  setDatePreset: (preset: GlobalDatePreset) => void;
  setCustomDateRange: (startDate: string, endDate: string) => void;
  refreshDataset: () => Promise<void>;
}

const PERIODIC_REFRESH_MS = 5 * 60 * 1000;
const VISIBILITY_MIN_INTERVAL_MS = 30 * 1000;

const BiDataContext = createContext<BiDataContextValue | null>(null);

function hasDatasetChanged(prev: BiDataset | null, next: BiDataset): boolean {
  if (!prev) return true;
  if (prev.mode !== next.mode) return true;
  if (prev.syncedAt !== next.syncedAt) return true;
  if (prev.operationalIncomeRecords.length !== next.operationalIncomeRecords.length) return true;
  if (prev.operationalExpenseRecords.length !== next.operationalExpenseRecords.length) return true;
  if (prev.incomeRecords.length !== next.incomeRecords.length) return true;
  if (prev.expenseRecords.length !== next.expenseRecords.length) return true;
  return false;
}

export function BiDataProvider({ children }: { children: React.ReactNode }) {
  const { authorizedFetch, effectiveRole, isAuthenticated } = useAuth();
  const includeFinancials = hasPermission(effectiveRole, Permission.VIEW_EXECUTIVE_DASHBOARD);

  const [dataset, setDataset] = useState<BiDataset | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRangeFilter>(() =>
    resolveDateRangePreset('this_month')
  );

  const lastCheckedAtMsRef = useRef<number>(0);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const fetchAndSyncDataset = useCallback(
    async (silent: boolean): Promise<void> => {
      if (!isAuthenticated) return;
      if (refreshInFlightRef.current) {
        return refreshInFlightRef.current;
      }

      const task = (async () => {
        if (!silent) {
          setIsLoading(true);
        }
        try {
          const loaded = await loadBiDataset({
            authorizedFetch,
            includeFinancials,
          });
          lastCheckedAtMsRef.current = Date.now();
          setDataset((prev) => (hasDatasetChanged(prev, loaded) ? loaded : prev));
        } finally {
          if (!silent) {
            setIsLoading(false);
          }
        }
      })();

      refreshInFlightRef.current = task;
      try {
        await task;
      } finally {
        refreshInFlightRef.current = null;
      }
    },
    [authorizedFetch, includeFinancials, isAuthenticated]
  );

  const refreshDataset = useCallback(async () => {
    await fetchAndSyncDataset(false);
  }, [fetchAndSyncDataset]);

  useEffect(() => {
    void fetchAndSyncDataset(false);
  }, [fetchAndSyncDataset]);

  // Refresh quietly when another device or background job updates data and user returns to tab
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCheckedAtMsRef.current < VISIBILITY_MIN_INTERVAL_MS) return;
      void fetchAndSyncDataset(true);
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetchAndSyncDataset(true);
    }, PERIODIC_REFRESH_MS);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [fetchAndSyncDataset, isAuthenticated]);

  const setDatePreset = useCallback((preset: GlobalDatePreset) => {
    setDateRange((prev) =>
      resolveDateRangePreset(preset, new Date(), prev.startDate, prev.endDate)
    );
  }, []);

  const setCustomDateRange = useCallback((startDate: string, endDate: string) => {
    setDateRange(resolveDateRangePreset('custom', new Date(), startDate, endDate));
  }, []);

  const value = useMemo<BiDataContextValue>(
    () => ({
      dataset,
      isLoading,
      dateRange,
      setDatePreset,
      setCustomDateRange,
      refreshDataset,
    }),
    [dataset, isLoading, dateRange, setDatePreset, setCustomDateRange, refreshDataset]
  );

  return <BiDataContext.Provider value={value}>{children}</BiDataContext.Provider>;
}

export function useBiData(): BiDataContextValue {
  const ctx = useContext(BiDataContext);
  if (!ctx) {
    throw new Error('useBiData must be used within BiDataProvider');
  }
  return ctx;
}
