import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'thg-theme';

export interface ChartThemePalette {
  gridStroke: string;
  axisStroke: string;
  tickFill: string;
  tickStrongFill: string;
  primaryGold: string;
  deepGold: string;
  secondarySeries: string;
  secondarySeriesFillOpacity: number;
  tertiarySeries: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  seriesPalette: readonly string[];
}

interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  chartTheme: ChartThemePalette;
}

const LIGHT_CHART_THEME: ChartThemePalette = {
  gridStroke: '#EAEAEA',
  axisStroke: '#D4D4D4',
  tickFill: '#525252',
  tickStrongFill: '#171717',
  primaryGold: '#C9A227',
  deepGold: '#9A7418',
  secondarySeries: '#0A0A0A',
  secondarySeriesFillOpacity: 0.12,
  tertiarySeries: '#737373',
  tooltipBg: '#FFFFFF',
  tooltipBorder: '#E5E5E5',
  tooltipText: '#0A0A0A',
  seriesPalette: [
    '#C9A227',
    '#0A0A0A',
    '#525252',
    '#9A7418',
    '#A3A3A3',
    '#262626',
    '#DFBE57',
    '#737373',
  ],
};

const DARK_CHART_THEME: ChartThemePalette = {
  gridStroke: '#262629',
  axisStroke: '#3F3F46',
  tickFill: '#A1A1AA',
  tickStrongFill: '#E4E4E7',
  primaryGold: '#D4AF37',
  deepGold: '#B8921D',
  secondarySeries: '#E4E4E7',
  secondarySeriesFillOpacity: 0.14,
  tertiarySeries: '#71717A',
  tooltipBg: '#18181B',
  tooltipBorder: '#2E2E32',
  tooltipText: '#FAFAFA',
  seriesPalette: [
    '#D4AF37',
    '#E4E4E7',
    '#A1A1AA',
    '#B8921D',
    '#71717A',
    '#F3D97E',
    '#52525B',
    '#C9A227',
  ],
};

function readInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      return stored;
    }
  } catch {
    // Ignore storage read errors
  }
  if (document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

function applyThemeToDocument(theme: AppTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(readInitialTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
      chartTheme: theme === 'dark' ? DARK_CHART_THEME : LIGHT_CHART_THEME,
    }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
