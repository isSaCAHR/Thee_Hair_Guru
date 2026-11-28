import React, { useMemo, useState } from 'react';
import type {
  DateRangeFilter,
  OperationalExpenseRecord,
  OperationalIncomeRecord,
} from '../bi-data/types';
import { computeOperationalKpiReadings } from '../kpi-engine/kpiEngine';
import { OPERATIONAL_KPI_REGISTRY } from '../kpi-engine/operationalKpiRegistry';
import type { OperationalKpiCategory, OperationalKpiId } from '../kpi-engine/types';

interface OperationalKpiGridProps {
  enabledKpiIds: OperationalKpiId[];
  isLoadingConfig: boolean;
  operationalIncomeRecords: readonly OperationalIncomeRecord[];
  operationalExpenseRecords: readonly OperationalExpenseRecord[];
  dateRange: DateRangeFilter;
}

type CategoryFilter = 'All' | OperationalKpiCategory;

const FILTER_OPTIONS: readonly CategoryFilter[] = [
  'All',
  'Transactions',
  'Customers',
  'Business Activity',
  'Services & Sales',
  'Service Location',
];

export function OperationalKpiGrid({
  enabledKpiIds,
  isLoadingConfig,
  operationalIncomeRecords,
  operationalExpenseRecords,
  dateRange,
}: OperationalKpiGridProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [selectedKpiId, setSelectedKpiId] = useState<OperationalKpiId | null>(null);

  const readings = useMemo(
    () =>
      computeOperationalKpiReadings(
        operationalIncomeRecords,
        operationalExpenseRecords,
        dateRange
      ),
    [operationalIncomeRecords, operationalExpenseRecords, dateRange]
  );

  const enabledSet = useMemo(() => new Set(enabledKpiIds), [enabledKpiIds]);

  const visibleDefinitions = useMemo(() => {
    return OPERATIONAL_KPI_REGISTRY.filter((def) => {
      if (!enabledSet.has(def.id)) return false;
      if (categoryFilter === 'All') return true;
      return def.category === categoryFilter;
    });
  }, [enabledSet, categoryFilter]);

  const selectedDef = selectedKpiId
    ? OPERATIONAL_KPI_REGISTRY.find((d) => d.id === selectedKpiId) ?? null
    : null;

  return (
    <section aria-labelledby="operational-kpis-heading" className="space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2
            id="operational-kpis-heading"
            className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]"
          >
            Operational KPIs
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Operational activity for {dateRange.label}
          </p>
        </div>

        {/* Category filter segmented control */}
        <div
          className="inline-flex items-center gap-1 p-1 bg-neutral-100 dark:bg-[#141416] border border-transparent dark:border-neutral-800 rounded-md overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Filter KPIs by operational category"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = categoryFilter === option;
            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryFilter(option)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FAFAFA] shadow-xs border border-[#C9A227]/45 dark:border-[#D4AF37]/50'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white border border-transparent'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDef && (
        <div
          role="status"
          className="bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border border-[#C9A227]/45 dark:border-[#D4AF37]/30 rounded-lg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-700 dark:text-neutral-200"
        >
          <div>
            <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {selectedDef.label}:
            </span>{' '}
            <span>{selectedDef.description}</span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedKpiId(null)}
            className="text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-white font-medium whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoadingConfig ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 16 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 h-[116px] animate-pulse"
            >
              <div className="h-3 w-24 bg-neutral-100 dark:bg-neutral-800 rounded" />
              <div className="mt-5 h-6 w-16 bg-neutral-100 dark:bg-neutral-800 rounded" />
              <div className="mt-3 h-2.5 w-28 bg-neutral-100 dark:bg-neutral-800 rounded" />
            </div>
          ))}
        </div>
      ) : visibleDefinitions.length === 0 ? (
        <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 text-sm text-neutral-600 dark:text-neutral-300">
          No operational KPIs are currently visible for this filter. Management can configure active
          KPIs under Management → KPI Configuration.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
          {visibleDefinitions.map((kpi) => {
            const reading = readings[kpi.id];
            const isSelected = selectedKpiId === kpi.id;
            return (
              <button
                key={kpi.id}
                type="button"
                onClick={() => setSelectedKpiId(isSelected ? null : kpi.id)}
                className={`h-full min-h-[112px] text-left bg-white dark:bg-[#141416] border rounded-lg p-4 flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] ${
                  isSelected
                    ? 'border-[#C9A227] dark:border-[#D4AF37] bg-[#FBF8EE]/60 dark:bg-[#D4AF37]/10'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/50 dark:hover:bg-[#1B1B1F]'
                }`}
              >
                <div className="min-w-0 w-full">
                  <p className="text-[11px] font-medium text-[#8A690E] dark:text-[#D4AF37] truncate">
                    {kpi.category}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] leading-snug">
                    {kpi.label}
                  </h3>
                </div>

                <div className="mt-3.5 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 w-full">
                  <div className="font-mono tabular-nums text-2xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] leading-none">
                    {reading.value !== null ? reading.value.toLocaleString() : '—'}
                  </div>
                  <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                    {kpi.unitLabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
