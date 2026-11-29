import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Wallet,
  Users,
  Scissors,
  GraduationCap,
  MapPin,
  Layers3,
} from 'lucide-react';
import type {
  DateRangeFilter,
  OperationalExpenseRecord,
  OperationalIncomeRecord,
} from '../bi-data/types';
import { computeOperationalKpiReadings } from '../kpi-engine/kpiEngine';
import { OPERATIONAL_KPI_REGISTRY } from '../kpi-engine/operationalKpiRegistry';
import type { OperationalKpiId } from '../kpi-engine/types';

interface OperationalKpiGridProps {
  enabledKpiIds: OperationalKpiId[];
  isLoadingConfig: boolean;
  operationalIncomeRecords: readonly OperationalIncomeRecord[];
  operationalExpenseRecords: readonly OperationalExpenseRecord[];
  dateRange: DateRangeFilter;
}

const KPI_GROUPS = [
  {
    id: 'transactions',
    title: 'Business Transactions',
    headline: 'total_transactions',
    icon: Layers3,
    kpis: ['income_transactions', 'expense_transactions'],
  },
  {
    id: 'customers',
    title: 'Customer Intelligence',
    headline: 'customer_transactions',
    icon: Users,
    kpis: ['new_customers', 'returning_customers'],
  },
  {
    id: 'salon',
    title: 'Salon Performance',
    headline: 'salon_activity',
    icon: Scissors,
    kpis: [
      'hair_braiding_activity',
      'hair_washing_activity',
      'hair_treatment_activity',
      'hair_products_sales_activity',
      'hair_accessories_sales_activity',
      'other_salon_services',
    ],
  },
  {
    id: 'school',
    title: 'School Performance',
    headline: 'school_activity',
    icon: GraduationCap,
    kpis: [],
  },
  {
    id: 'locations',
    title: 'Service Locations',
    headline: 'salon_services',
    icon: MapPin,
    kpis: ['home_services'],
  },
] as const;

export function OperationalKpiGrid({
  enabledKpiIds,
  isLoadingConfig,
  operationalIncomeRecords,
  operationalExpenseRecords,
  dateRange,
}: OperationalKpiGridProps) {
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const readings = useMemo(
    () =>
      computeOperationalKpiReadings(
        operationalIncomeRecords,
        operationalExpenseRecords,
        dateRange,
      ),
    [operationalIncomeRecords, operationalExpenseRecords, dateRange],
  );

  const enabledSet = useMemo(
    () => new Set(enabledKpiIds),
    [enabledKpiIds],
  );

  const visibleGroups = KPI_GROUPS.map((group) => {
    const definitions = group.kpis
      .filter((id) => enabledSet.has(id as OperationalKpiId))
      .map((id) =>
        OPERATIONAL_KPI_REGISTRY.find((definition) => definition.id === id),
      )
      .filter((definition) => definition !== undefined);

    const headlineDefinition =
      group.headline === 'total_transactions'
        ? undefined
        : OPERATIONAL_KPI_REGISTRY.find(
            (definition) => definition.id === group.headline,
          );

    const headlineEnabled =
      group.headline === 'total_transactions' ||
      enabledSet.has(group.headline as OperationalKpiId);

    return {
      ...group,
      definitions,
      headlineDefinition,
      headlineEnabled,
    };
  }).filter(
    (group) =>
      group.headlineEnabled &&
      (group.id === 'transactions' ||
        enabledSet.has(group.headline as OperationalKpiId) ||
        group.definitions.length > 0),
  );

  const totalTransactions = readings.total_transactions;

  const formatValue = (value: number | null | undefined) =>
    value !== null && value !== undefined
      ? value.toLocaleString()
      : '—';

  return (
    <section aria-labelledby="operational-kpis-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2
            id="operational-kpis-heading"
            className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]"
          >
            Business Performance
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Key operational indicators for {dateRange.label}
          </p>
        </div>

        {!isLoadingConfig && (
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {visibleGroups.length} performance areas
          </span>
        )}
      </div>

      {isLoadingConfig ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="h-24 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141416] animate-pulse"
            />
          ))}
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141416] p-6 text-sm text-neutral-600 dark:text-neutral-300">
          No operational KPIs are currently visible. Management can configure active
          KPIs under Management → KPI Configuration.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleGroups.map((group) => {
            const isExpanded = expandedGroup === group.id;
            const Icon = group.icon;
            const hasDetails = group.definitions.length > 0;

            const headlineValue =
              group.id === 'transactions'
                ? totalTransactions?.value
                : readings[group.headline as OperationalKpiId]?.value;

            return (
              <article
                key={group.id}
                className={`overflow-hidden rounded-xl border bg-white dark:bg-[#141416] transition-colors duration-200 ${
                  isExpanded
                    ? 'border-[#C9A227] dark:border-[#D4AF37]/70 shadow-sm'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/40'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={hasDetails ? isExpanded : undefined}
                  aria-controls={`kpi-group-${group.id}`}
                  disabled={!hasDetails}
                  onClick={() =>
                    setExpandedGroup(isExpanded ? null : group.id)
                  }
                  className={`w-full min-h-[104px] px-4 sm:px-5 py-4 flex items-center gap-3 sm:gap-4 text-left ${
                    hasDetails
                      ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#D4AF37]'
                      : 'cursor-default'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-[#D4AF37]/10 flex items-center justify-center shrink-0">
                    <Icon className="w-6 h-6 text-[#A17B12] dark:text-[#D4AF37]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-base sm:text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                      {group.title}
                    </p>
                  </div>

                  <div className="text-right shrink-0 mr-1">
                    <p className="font-mono tabular-nums text-3xl sm:text-4xl font-bold text-[#0A0A0A] dark:text-[#FAFAFA]">
                      {formatValue(headlineValue)}
                    </p>
                  </div>

                  {hasDetails && (
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 text-[#A17B12] dark:text-[#D4AF37] transition-transform duration-300 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>

                {hasDetails && (
                  <div
                    id={`kpi-group-${group.id}`}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                      isExpanded
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                    aria-hidden={!isExpanded}
                  >
                    <div className="overflow-hidden min-h-0">
                      <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-neutral-100 dark:border-neutral-800">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4">
                          {group.definitions.map((kpi) => {
                            const reading = readings[kpi.id];

                            return (
                              <div
                                key={kpi.id}
                                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101012] p-4 sm:p-5 flex items-center justify-between gap-3"
                              >
                                <h3 className="text-sm sm:text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                                  {kpi.label}
                                </h3>
                                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0A0A0A] dark:text-[#FAFAFA] shrink-0">
                                  {formatValue(reading.value)}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
