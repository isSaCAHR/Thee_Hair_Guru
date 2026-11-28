import React, { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { useBiData } from '../bi-data/BiDataContext';
import { GlobalDateFilterBar } from '../bi-data/GlobalDateFilterBar';
import { useDailyScripture } from '../daily-scripture/DailyScriptureContext';
import { subscribeToKpiConfig } from '../kpi-engine/kpiConfigService';
import { ALL_OPERATIONAL_KPI_IDS } from '../kpi-engine/operationalKpiRegistry';
import type { OperationalKpiId } from '../kpi-engine/types';
import { OperationalKpiGrid } from './OperationalKpiGrid';
import { OperationalVisualisations } from './OperationalVisualisations';

interface HomeDashboardPageProps {
  businessName: string;
  onNavigateToTallySettings: () => void;
}

export function HomeDashboardPage({
  businessName,
}: HomeDashboardPageProps) {
  const { dataset, isLoading: isLoadingData, dateRange } = useBiData();
  const { scripture, isLoading: isLoadingScripture } = useDailyScripture();

  const [enabledKpiIds, setEnabledKpiIds] = useState<OperationalKpiId[]>([
    ...ALL_OPERATIONAL_KPI_IDS,
  ]);
  const [isLoadingKpiConfig, setIsLoadingKpiConfig] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeToKpiConfig(
      (config) => {
        setEnabledKpiIds(config.enabledKpiIds);
        setIsLoadingKpiConfig(false);
      },
      () => {
        setEnabledKpiIds([...ALL_OPERATIONAL_KPI_IDS]);
        setIsLoadingKpiConfig(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const operationalIncomeRecords = dataset?.operationalIncomeRecords ?? [];
  const operationalExpenseRecords = dataset?.operationalExpenseRecords ?? [];
  const hasActiveScripture = scripture.configured && scripture.isActive;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#D4AF37]">
          {businessName}
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-[26px] font-semibold tracking-tight text-[#0A0A0A] dark:text-[#FAFAFA]">
          Home Dashboard
        </h1>
      </div>

      <GlobalDateFilterBar compact />

      <section
        id="daily-scripture-card"
        className="rounded-xl border border-[#D4AF37]/30 bg-white dark:bg-[#141416] shadow-sm overflow-hidden"
        aria-label="Today's scripture"
      >
        <div className="flex items-center gap-2 px-4 py-3 bg-[#0A0A0A] dark:bg-[#09090B]">
          <BookOpen className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
          <h2 className="text-xs font-bold tracking-[0.08em] text-white">
            TODAY&apos;S SCRIPTURE
          </h2>
        </div>

        <div className="p-4 sm:p-5">
          {isLoadingScripture ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-5 w-2/5 rounded bg-neutral-200 dark:bg-neutral-800" />
              <div className="h-4 w-full rounded bg-neutral-100 dark:bg-neutral-800" />
              <div className="h-4 w-4/5 rounded bg-neutral-100 dark:bg-neutral-800" />
            </div>
          ) : hasActiveScripture ? (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {scripture.title}
              </h3>
              <blockquote className="text-sm sm:text-base leading-relaxed text-neutral-700 dark:text-neutral-200 whitespace-pre-line">
                &ldquo;{scripture.verse}&rdquo;
              </blockquote>
              <p className="pt-2 border-t border-neutral-100 dark:border-neutral-800 text-sm font-semibold text-[#8A690E] dark:text-[#E5C158]">
                {scripture.reference}
              </p>
            </div>
          ) : (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              No daily scripture is currently available.
            </p>
          )}
        </div>
      </section>

      <OperationalKpiGrid
        enabledKpiIds={enabledKpiIds}
        isLoadingConfig={isLoadingKpiConfig || isLoadingData}
        operationalIncomeRecords={operationalIncomeRecords}
        operationalExpenseRecords={operationalExpenseRecords}
        dateRange={dateRange}
      />

      <OperationalVisualisations
        operationalIncomeRecords={operationalIncomeRecords}
        dateRange={dateRange}
        isLoading={isLoadingData}
      />
    </div>
  );
}
