import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  saveDailyScripture,
  subscribeToDailyScripture,
  updateDailyScriptureStatus,
} from './dailyScriptureService';
import { EMPTY_DAILY_SCRIPTURE, type DailyScriptureRecord } from './types';

interface DailyScriptureContextValue {
  scripture: DailyScriptureRecord;
  isLoading: boolean;
  error: string | null;
  saveScripture: (params: {
    title: string;
    verse: string;
    reference: string;
    isActive: boolean;
  }) => Promise<void>;
  setScriptureActive: (isActive: boolean) => Promise<void>;
}

const DailyScriptureContext = createContext<DailyScriptureContextValue | null>(null);

export function DailyScriptureProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [scripture, setScripture] = useState<DailyScriptureRecord>(EMPTY_DAILY_SCRIPTURE);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setScripture(EMPTY_DAILY_SCRIPTURE);
      setLoaded(false);
      setError(null);
      return;
    }

    const unsubscribe = subscribeToDailyScripture(
      (nextRecord) => {
        setScripture(nextRecord);
        setLoaded(true);
        setError(null);
      },
      (msg) => {
        setError(msg);
        setLoaded(true);
      }
    );

    return () => unsubscribe();
  }, [isAuthenticated]);

  const saveScripture = useCallback(
    async (params: { title: string; verse: string; reference: string; isActive: boolean }) => {
      await saveDailyScripture(params);
    },
    []
  );

  const setScriptureActive = useCallback(async (isActive: boolean) => {
    await updateDailyScriptureStatus(isActive);
  }, []);

  const isLoading = isAuthenticated && !loaded;

  const value = useMemo<DailyScriptureContextValue>(
    () => ({
      scripture,
      isLoading,
      error,
      saveScripture,
      setScriptureActive,
    }),
    [scripture, isLoading, error, saveScripture, setScriptureActive]
  );

  return (
    <DailyScriptureContext.Provider value={value}>{children}</DailyScriptureContext.Provider>
  );
}

export function useDailyScripture(): DailyScriptureContextValue {
  const ctx = useContext(DailyScriptureContext);
  if (!ctx) {
    throw new Error('useDailyScripture must be used within a DailyScriptureProvider');
  }
  return ctx;
}
