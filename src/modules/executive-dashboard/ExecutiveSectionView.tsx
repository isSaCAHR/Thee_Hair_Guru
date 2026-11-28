import React from 'react';
import type { ExpenseRecord, IncomeRecord } from '../bi-data/types';
import type { ExecutiveAnalyticsBundle } from '../kpi-engine/types';
import type { ReportExportContext } from '../reporting/reportingService';
import type { DrillDownHandler, SectionHPrefillFilter } from './drillDownTypes';
import type { ExecutiveSectionDefinition } from './executiveSections';
import { CustomerIntelligenceSection } from './sections/CustomerIntelligenceSection';
import { ExpenseInvestigationSection } from './sections/ExpenseInvestigationSection';
import { FinancialOverviewSection } from './sections/FinancialOverviewSection';
import { IncomeInvestigationSection } from './sections/IncomeInvestigationSection';
import { ReportsAndDownloadsSection } from './sections/ReportsAndDownloadsSection';
import { SalonPerformanceSection } from './sections/SalonPerformanceSection';
import { SchoolPerformanceSection } from './sections/SchoolPerformanceSection';
import { StaffAccountabilitySection } from './sections/StaffAccountabilitySection';
import { TransactionInvestigationSection } from './sections/TransactionInvestigationSection';

interface ExecutiveSectionViewProps {
  section: ExecutiveSectionDefinition;
  analytics: ExecutiveAnalyticsBundle;
  filteredIncome: IncomeRecord[];
  filteredExpenses: ExpenseRecord[];
  exportContext: ReportExportContext;
  onDrillDown: DrillDownHandler;
  sectionHPrefill: SectionHPrefillFilter | null;
  onClearSectionHPrefill: () => void;
}

export function ExecutiveSectionView({
  section,
  analytics,
  filteredIncome,
  filteredExpenses,
  exportContext,
  onDrillDown,
  sectionHPrefill,
  onClearSectionHPrefill,
}: ExecutiveSectionViewProps) {
  if (section.id === 'financial-overview') {
    return (
      <FinancialOverviewSection
        metrics={analytics.financialOverview}
        incomeRecords={filteredIncome}
        expenseRecords={filteredExpenses}
        exportContext={exportContext}
        onDrillDown={onDrillDown}
      />
    );
  }

  if (section.id === 'income-investigation') {
    return (
      <IncomeInvestigationSection
        data={analytics.incomeInvestigation}
        incomeRecords={filteredIncome}
        onDrillDown={onDrillDown}
      />
    );
  }

  if (section.id === 'expense-investigation') {
    return (
      <ExpenseInvestigationSection
        data={analytics.expenseInvestigation}
        expenseRecords={filteredExpenses}
        onDrillDown={onDrillDown}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg px-5 py-4">
        <h2 className="text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
          {section.label}
        </h2>
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300 max-w-3xl leading-relaxed">
          {section.summary}
        </p>
      </div>

      {section.id === 'customer-intelligence' && (
        <CustomerIntelligenceSection
          data={analytics.customerIntelligence}
          incomeRecords={filteredIncome}
          onDrillDown={onDrillDown}
        />
      )}

      {section.id === 'salon-performance' && (
        <SalonPerformanceSection
          data={analytics.salonPerformance}
          incomeRecords={filteredIncome}
          onDrillDown={onDrillDown}
        />
      )}

      {section.id === 'school-performance' && (
        <SchoolPerformanceSection
          data={analytics.schoolPerformance}
          incomeRecords={filteredIncome}
          onDrillDown={onDrillDown}
        />
      )}

      {section.id === 'staff-accountability' && (
        <StaffAccountabilitySection
          data={analytics.staffAccountability}
          incomeRecords={filteredIncome}
          expenseRecords={filteredExpenses}
          onDrillDown={onDrillDown}
        />
      )}

      {section.id === 'transaction-investigation' && (
        <TransactionInvestigationSection
          incomeRecords={filteredIncome}
          expenseRecords={filteredExpenses}
          exportContext={exportContext}
          prefillFilter={sectionHPrefill}
          onClearPrefill={onClearSectionHPrefill}
        />
      )}

      {section.id === 'reports-and-downloads' && (
        <ReportsAndDownloadsSection exportContext={exportContext} />
      )}
    </div>
  );
}
