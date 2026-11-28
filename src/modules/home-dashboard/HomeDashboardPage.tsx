import React, { useEffect, useState } from 'react';
import { useBiData } from '../bi-data/BiDataContext';
import { GlobalDateFilterBar } from '../bi-data/GlobalDateFilterBar';
import { subscribeToKpiConfig } from '../kpi-engine/kpiConfigService';
import { ALL_OPERATIONAL_KPI_IDS } from '../kpi-engine/operationalKpiRegistry';
import type { OperationalKpiId } from '../kpi-engine/types';
import { DataEntryActions } from './DataEntryActions';
import { OperationalKpiGrid } from './OperationalKpiGrid';
import { OperationalVisualisations } from './OperationalVisualisations';

interface HomeDashboardPageProps {
  businessName: string;
  onNavigateToTallySettings: () => void;
}

export function HomeDashboardPage({
  businessName,
  onNavigateToTallySettings,
}: HomeDashboardPageProps) {
  const { dataset, isLoading: isLoadingData, dateRange } = useBiData();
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

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div>
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#D4AF37]">
          {businessName}
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-[26px] font-semibold tracking-tight text-[#0A0A0A] dark:text-[#FAFAFA]">
          Home Dashboard
        </h1>
      </div>

      {/* Daily Transaction Entry Actions */}
      <DataEntryActions onOpenTallySettings={onNavigateToTallySettings} />

      {/* Compact Reporting Period Selector + Data Mode Badge */}
      <GlobalDateFilterBar compact />

      {/* Operational KPI Cards */}
      <OperationalKpiGrid
        enabledKpiIds={enabledKpiIds}
        isLoadingConfig={isLoadingKpiConfig || isLoadingData}
        operationalIncomeRecords={operationalIncomeRecords}
        operationalExpenseRecords={operationalExpenseRecords}
        dateRange={dateRange}
      />

      {/* Operational Activity Visualisations */}
      <OperationalVisualisations
        operationalIncomeRecords={operationalIncomeRecords}
        dateRange={dateRange}
        isLoading={isLoadingData}
      />
    </div>
  );
}
