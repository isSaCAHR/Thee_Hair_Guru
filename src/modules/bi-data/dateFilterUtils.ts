import type { DateRangeFilter, GlobalDatePreset } from './types';

export const GLOBAL_DATE_PRESETS: ReadonlyArray<{ id: GlobalDatePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'this_quarter', label: 'This Quarter' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom Range' },
] as const;

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function startOfWeekMonday(base: Date): Date {
  const day = base.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(base, diff);
}

export function resolveDateRangePreset(
  preset: GlobalDatePreset,
  referenceDate: Date = new Date(),
  customStart?: string,
  customEnd?: string
): DateRangeFilter {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  switch (preset) {
    case 'today': {
      const iso = toIsoDate(today);
      return { preset, startDate: iso, endDate: iso, label: 'Today' };
    }
    case 'yesterday': {
      const yest = addDays(today, -1);
      const iso = toIsoDate(yest);
      return { preset, startDate: iso, endDate: iso, label: 'Yesterday' };
    }
    case 'this_week': {
      const start = startOfWeekMonday(today);
      return {
        preset,
        startDate: toIsoDate(start),
        endDate: toIsoDate(today),
        label: 'This Week',
      };
    }
    case 'last_week': {
      const thisMon = startOfWeekMonday(today);
      const lastMon = addDays(thisMon, -7);
      const lastSun = addDays(thisMon, -1);
      return {
        preset,
        startDate: toIsoDate(lastMon),
        endDate: toIsoDate(lastSun),
        label: 'Last Week',
      };
    }
    case 'this_month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        preset,
        startDate: toIsoDate(start),
        endDate: toIsoDate(today),
        label: 'This Month',
      };
    }
    case 'last_month': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        preset,
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        label: 'Last Month',
      };
    }
    case 'this_quarter': {
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
      const start = new Date(today.getFullYear(), quarterStartMonth, 1);
      return {
        preset,
        startDate: toIsoDate(start),
        endDate: toIsoDate(today),
        label: 'This Quarter',
      };
    }
    case 'this_year': {
      const start = new Date(today.getFullYear(), 0, 1);
      return {
        preset,
        startDate: toIsoDate(start),
        endDate: toIsoDate(today),
        label: 'This Year',
      };
    }
    case 'custom': {
      const fallbackStart = toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1));
      const fallbackEnd = toIsoDate(today);
      const start = customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : fallbackStart;
      const end = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : fallbackEnd;
      const orderedStart = start <= end ? start : end;
      const orderedEnd = start <= end ? end : start;
      return {
        preset: 'custom',
        startDate: orderedStart,
        endDate: orderedEnd,
        label: `${formatShortDate(orderedStart)} – ${formatShortDate(orderedEnd)}`,
      };
    }
  }
}

/**
 * Computes the immediately preceding equivalent-length period for period-over-period comparisons.
 */
export function getPreviousEquivalentPeriod(range: DateRangeFilter): {
  startDate: string;
  endDate: string;
  dayCount: number;
} {
  const start = parseIsoDateLocal(range.startDate);
  const end = parseIsoDateLocal(range.endDate);
  const msPerDay = 24 * 60 * 60 * 1000;
  const dayCount = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay) + 1);

  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(dayCount - 1));
  return {
    startDate: toIsoDate(prevStart),
    endDate: toIsoDate(prevEnd),
    dayCount,
  };
}

export function isDateInRange(isoDate: string, startDate: string, endDate: string): boolean {
  return isoDate >= startDate && isoDate <= endDate;
}

export function formatRwf(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}RWF ${Math.abs(rounded).toLocaleString('en-US')}`;
}

export function formatRwfCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function formatPercent(value: number | null, includeSign = false): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = includeSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

export function formatShortDate(isoDate: string): string {
  const dt = parseIsoDateLocal(isoDate);
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}
