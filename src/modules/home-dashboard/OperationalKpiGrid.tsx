import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Receipt,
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
    id: 'income',
    title: 'Income Transactions',
    description: 'Incoming business transactions',
    headline: 'income_transactions',
    icon: Wallet,
    accent: 'Income',
    kpis: ['income_transactions'],
  },
  {
    id: 'expenses',
    title: 'Expense Transactions',
    description: 'Business expenditure transactions',
    headline: 'expense_transactions',
    icon: Receipt,
    accent: 'Expenses',
    kpis: ['expense_transactions'],
  },
  {
    id: 'customers',
    title: 'Customer Intelligence',
    description: 'Customer activity and relationships',
    headline: 'customer_transactions',
    icon: Users,
    accent: 'Customers',
    kpis: ['customer_transactions', 'new_customers', 'returning_customers'],
  },
  {
    id: 'salon',
    title: 'Salon Performance',
    description: 'Salon operations, services and product sales',
    headline: 'salon_activity',
    icon: Scissors,
    accent: 'Salon',
    kpis: [
      'salon_activity',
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
    description: 'Hairdressing school business activity',
    headline: 'school_activity',
    icon: GraduationCap,
    accent: 'School',
    kpis: ['school_activity'],
  },
  {
    id: 'locations',
    title: 'Service Locations',
    description: 'Where customers receive services',
    headline: 'salon_services',
    icon: MapPin,
    accent: 'Locations',
    kpis: ['salon_services', 'home_services'],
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
        dateRange
      ),
    [operationalIncomeRecords, operationalExpenseRecords, dateRange]
  );

  const enabledSet = useMemo(
    () => new Set(enabledKpiIds),
    [enabledKpiIds]
  );

  const visibleGroups = KPI_GROUPS.map((group) => ({
    ...group,
    definitions: group.kpis
      .filter((id) => enabledSet.has(id as OperationalKpiId))
      .map((id) => OPERATIONAL_KPI_REGISTRY.find((definition) => definition.id === id))
      .filter((definition) => definition !== undefined),
  })).filter((group) => group.definitions.length > 0);

  const totalTransactions = readings.total_transactions;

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
        <>
          <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FBF8EE] dark:bg-[#141416] dark:border-[#D4AF37]/30 p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[#D4AF37]/15 flex items-center justify-center shrink-0">
                <Layers3 className="w-5 h-5 text-[#A17B12] dark:text-[#D4AF37]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Total Business Transactions
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-500">
                  Unique submission IDs across both sheets
                </p>
              </div>
            </div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0A0A0A] dark:text-[#FAFAFA] shrink-0">
              {totalTransactions?.value !== null && totalTransactions?.value !== undefined
                ? totalTransactions.value.toLocaleString()
                : '—'}
            </div>
          </div>

          <div className="space-y-3">
            {visibleGroups.map((group) => {
              const isExpanded = expandedGroup === group.id;
              const Icon = group.icon;
              const headlineDefinition =
                group.definitions.find((definition) => definition.id === group.headline) ??
                group.definitions[0];
              const headlineReading = readings[headlineDefinition.id];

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
                    aria-expanded={isExpanded}
                    aria-controls={`kpi-group-${group.id}`}
                    onClick={() =>
                      setExpandedGroup(isExpanded ? null : group.id)
                    }
                    className="w-full min-h-[94px] px-4 sm:px-5 py-4 flex items-center gap-3 sm:gap-4 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#D4AF37]"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/10 dark:bg-[#D4AF37]/10 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[#A17B12] dark:text-[#D4AF37]" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm sm:text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {group.title}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {group.description}
                      </p>
                    </div>

                    <div className="text-right shrink-0 mr-1">
                      <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {headlineReading.value !== null
                          ? headlineReading.value.toLocaleString()
                          : '—'}
                      </p>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        {headlineDefinition.label}
                      </p>
                    </div>

                    <ChevronDown
                      className={`w-5 h-5 shrink-0 text-[#A17B12] dark:text-[#D4AF37] transition-transform duration-300 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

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
                                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101012] p-4"
                              >
                                <p className="text-[11px] font-medium text-[#8A690E] dark:text-[#D4AF37]">
                                  {group.accent}
                                </p>
                                <h3 className="mt-1 text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                                  {kpi.label}
                                </h3>
                                <div className="mt-3 pt-2.5 border-t border-neutral-200 dark:border-neutral-800">
                                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                                    {reading.value !== null
                                      ? reading.value.toLocaleString()
                                      : '—'}
                                  </p>
                                  <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                                    {kpi.unitLabel}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <p className="text-[11px] text-neutral-500 dark:text-neutral-500 text-center">
            Select a performance area to explore its detailed indicators.
          </p>
        </>
      )}
    </section>
  );
}
