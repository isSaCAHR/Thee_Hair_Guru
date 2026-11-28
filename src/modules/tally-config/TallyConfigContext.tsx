import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  saveTallyFormUrl,
  subscribeToTallyFormsConfig,
  updateTallyFormActiveStatus,
} from './tallyConfigService';
import {
  EMPTY_TALLY_CONFIG_STATE,
  type TallyConfigState,
  type TallyFormKey,
} from './types';

interface TallyConfigContextValue {
  forms: TallyConfigState;
  isLoading: boolean;
  error: string | null;
  saveFormUrl: (formKey: TallyFormKey, url: string, isActive?: boolean) => Promise<string>;
  toggleFormActive: (formKey: TallyFormKey, isActive: boolean) => Promise<void>;
}

const TallyConfigContext = createContext<TallyConfigContextValue | null>(null);

export function TallyConfigProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [forms, setForms] = useState<TallyConfigState>(EMPTY_TALLY_CONFIG_STATE);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setForms(EMPTY_TALLY_CONFIG_STATE);
      setLoaded(false);
      setError(null);
      return;
    }

    const unsubscribe = subscribeToTallyFormsConfig(
      (nextState) => {
        setForms(nextState);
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

  const saveFormUrl = useCallback(
    async (formKey: TallyFormKey, url: string, isActive = true) => {
      return saveTallyFormUrl({
        formKey,
        rawUrl: url,
        isActive,
      });
    },
    []
  );

  const toggleFormActive = useCallback(
    async (formKey: TallyFormKey, isActive: boolean) => {
      await updateTallyFormActiveStatus({
        formKey,
        isActive,
      });
    },
    []
  );

  const isLoading = isAuthenticated && !loaded;

  const value = useMemo<TallyConfigContextValue>(
    () => ({
      forms,
      isLoading,
      error,
      saveFormUrl,
      toggleFormActive,
    }),
    [forms, isLoading, error, saveFormUrl, toggleFormActive]
  );

  return <TallyConfigContext.Provider value={value}>{children}</TallyConfigContext.Provider>;
}

export function useTallyConfig(): TallyConfigContextValue {
  const ctx = useContext(TallyConfigContext);
  if (!ctx) {
    throw new Error('useTallyConfig must be used within a TallyConfigProvider');
  }
  return ctx;
}
