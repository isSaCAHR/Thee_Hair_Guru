import React, { useEffect, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useBiData } from '../bi-data/BiDataContext';
import { isDateInRange } from '../bi-data/dateFilterUtils';
import { GlobalDateFilterBar } from '../bi-data/GlobalDateFilterBar';
import { computeExecutiveAnalytics } from '../kpi-engine/kpiEngine';
import { AccessBoundary } from '../permissions/AccessBoundary';
import { Permission } from '../permissions/permissions';
import type { ReportExportContext } from '../reporting/reportingService';
import { EXECUTIVE_SECTIONS, type ExecutiveSectionId } from './executiveSections';
import { ExecutiveSectionView } from './ExecutiveSectionView';
import { TransactionDrillDownDrawer } from './components/TransactionDrillDownDrawer';
import type { SectionHPrefillFilter, TransactionDrillDownRequest } from './drillDownTypes';

interface ExecutiveDashboardPageProps {
  businessName: string;
  activeSection: ExecutiveSectionId;
  onSelectSection: (section: ExecutiveSectionId) => void;
  onReturnHome: () => void;
}

function ExecutiveWorkspaceInner({
  businessName,
  activeSection,
  onSelectSection,
  onReturnHome,
}: ExecutiveDashboardPageProps) {
  const { authorizedFetch } = useAuth();
  const { dataset, isLoading: isBiLoading, dateRange } = useBiData();
  const [serverVerified, setServerVerified] = useState<'checking' | 'authorized' | 'denied'>(
    'checking'
  );
  const [denialReason, setDenialReason] = useState<string>('');
  const [activeDrillDown, setActiveDrillDown] = useState<TransactionDrillDownRequest | null>(null);
  const [sectionHPrefill, setSectionHPrefill] = useState<SectionHPrefillFilter | null>(null);

  useEffect(() => {
    let active = true;

    const verifyBackendAccess = async () => {
      setServerVerified('checking');
      try {
        const res = await authorizedFetch('/api/executive/access-check');
        if (!active) return;
        if (res.ok) {
          setServerVerified('authorized');
          return;
        }
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setDenialReason(
          body.error ?? 'Backend role verification denied access to the Executive Dashboard.'
        );
        setServerVerified('denied');
      } catch {
        if (!active) return;
        setDenialReason('Unable to verify Executive authorization with the backend server.');
        setServerVerified('denied');
      }
    };

    void verifyBackendAccess();
    return () => {
      active = false;
    };
  }, [authorizedFetch]);

  // Close stale drill-down drawer whenever the global date filter changes
  useEffect(() => {
    setActiveDrillDown(null);
  }, [dateRange.startDate, dateRange.endDate]);

  const allIncome = dataset?.incomeRecords ?? [];
  const allExpenses = dataset?.expenseRecords ?? [];

  const filteredIncome = useMemo(
    () =>
      allIncome.filter(
        (r) =>
          r.datePaymentReceived !== null &&
          isDateInRange(r.datePaymentReceived, dateRange.startDate, dateRange.endDate)
      ),
    [allIncome, dateRange.startDate, dateRange.endDate]
  );

  const filteredExpenses = useMemo(
    () =>
      allExpenses.filter(
        (r) =>
          r.dateOfExpense !== null &&
          isDateInRange(r.dateOfExpense, dateRange.startDate, dateRange.endDate)
      ),
    [allExpenses, dateRange.startDate, dateRange.endDate]
  );

  const analytics = useMemo(
    () => computeExecutiveAnalytics(allIncome, allExpenses, dateRange),
    [allIncome, allExpenses, dateRange]
  );

  const exportContext: ReportExportContext = useMemo(
    () => ({
      businessName,
      dataMode: dataset?.mode ?? 'sample_development',
      dateRange,
      analytics,
      filteredIncome,
      filteredExpenses,
    }),
    [businessName, dataset?.mode, dateRange, analytics, filteredIncome, filteredExpenses]
  );

  const handleOpenInTransactionInvestigation = (prefill: Omit<SectionHPrefillFilter, 'nonce'>) => {
    setActiveDrillDown(null);
    setSectionHPrefill({ ...prefill, nonce: Date.now() });
    onSelectSection('transaction-investigation');
  };

  if (serverVerified === 'checking') {
    return (
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-8 space-y-4">
        <div className="h-4 w-56 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="h-3 w-80 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
      </div>
    );
  }

  if (serverVerified === 'denied') {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 sm:p-8 flex items-start gap-4">
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 rounded-md shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Access Verification
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Executive access denied
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">{denialReason}</p>
            <button
              type="button"
              onClick={onReturnHome}
              className="mt-5 px-4 py-2 text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
            >
              Return to Home Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentSection =
    EXECUTIVE_SECTIONS.find((item) => item.id === activeSection) ?? EXECUTIVE_SECTIONS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#8A690E] dark:text-[#D4AF37]">
            {businessName} · Executive Oversight
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-[26px] font-semibold tracking-tight text-[#0A0A0A] dark:text-[#FAFAFA]">
            Executive Dashboard
          </h1>
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
          {filteredIncome.length.toLocaleString()} Income ·{' '}
          {filteredExpenses.length.toLocaleString()} Expense records
        </p>
      </div>

      {/* Compact Reporting Period Selector + Data Mode Badge */}
      <GlobalDateFilterBar />

      {/* Horizontal Internal Navigation Tabs */}
      <nav
        aria-label="Executive Dashboard Sections"
        className="w-full min-w-0 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-1.5"
      >
        <div className="flex w-max min-w-full flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {EXECUTIVE_SECTIONS.map((section) => {
            const Icon = section.icon;
            const isActive = section.id === currentSection.id;

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onSelectSection(section.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs sm:text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-[#0A0A0A] text-white font-semibold border-[#C9A227]/60 dark:bg-[#D4AF37] dark:text-[#0A0A0A] dark:border-[#D4AF37]'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1B1F] hover:text-[#0A0A0A] dark:hover:text-white border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-[#D4AF37] dark:text-[#0A0A0A]'
                      : 'text-neutral-400 dark:text-neutral-400'
                  }`}
                />
                <span>{section.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {isBiLoading ? (
        <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-8 space-y-4">
          <div className="h-4 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
            <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
            <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
            <div className="h-24 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          </div>
        </div>
      ) : (
        <div className="w-full min-w-0">
          <ExecutiveSectionView
            section={currentSection}
            analytics={analytics}
            filteredIncome={filteredIncome}
            filteredExpenses={filteredExpenses}
            exportContext={exportContext}
            onDrillDown={setActiveDrillDown}
            sectionHPrefill={sectionHPrefill}
            onClearSectionHPrefill={() => setSectionHPrefill(null)}
          />
        </div>
      )}

      {/* Slide-Over Transaction Breakdown Drawer */}
      <TransactionDrillDownDrawer
        request={activeDrillDown}
        exportContext={exportContext}
        onClose={() => setActiveDrillDown(null)}
        onOpenInTransactionInvestigation={handleOpenInTransactionInvestigation}
      />
    </div>
  );
}

export function ExecutiveDashboardPage(props: ExecutiveDashboardPageProps) {
  return (
    <AccessBoundary
      requiredPermission={Permission.VIEW_EXECUTIVE_DASHBOARD}
      areaTitle="Executive Dashboard"
      restrictedExplanation="The Executive Dashboard contains confidential financial oversight, revenue and expense investigations, staff accountability, and downloadable reports restricted to authorised Executive and Administrator accounts."
      onReturnHome={props.onReturnHome}
    >
      <ExecutiveWorkspaceInner {...props} />
    </AccessBoundary>
  );
}
