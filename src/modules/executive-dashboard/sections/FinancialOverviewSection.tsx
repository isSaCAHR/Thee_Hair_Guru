import React, { useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPercent, formatRwf, formatRwfCompact } from '../../bi-data/dateFilterUtils';
import type { ExpenseRecord, IncomeRecord } from '../../bi-data/types';
import type { CashFlowTrendPoint, FinancialOverviewMetrics } from '../../kpi-engine/types';
import {
  downloadExecutiveExcelReport,
  downloadExecutivePdfReport,
  type ReportExportContext,
} from '../../reporting/reportingService';
import { useTheme } from '../../theme/ThemeContext';
import { ExecutiveKpiCard, FinancialDonutCard } from '../components/BiChartPrimitives';
import {
  matchesDateBucketKey,
  matchesNormalizedBucket,
  type DrillDownHandler,
} from '../drillDownTypes';

interface FinancialOverviewSectionProps {
  metrics: FinancialOverviewMetrics;
  incomeRecords: IncomeRecord[];
  expenseRecords: ExpenseRecord[];
  exportContext: ReportExportContext;
  onDrillDown: DrillDownHandler;
}

export function FinancialOverviewSection({
  metrics,
  incomeRecords,
  expenseRecords,
  exportContext,
  onDrillDown,
}: FinancialOverviewSectionProps) {
  const { chartTheme } = useTheme();
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  const handleExcel = async () => {
    setExporting('excel');
    try {
      await downloadExecutiveExcelReport('executive_financial_summary', exportContext);
    } finally {
      setExporting(null);
    }
  };

  const handlePdf = () => {
    setExporting('pdf');
    try {
      downloadExecutivePdfReport('executive_financial_summary', exportContext);
    } finally {
      setExporting(null);
    }
  };

  const netTone =
    metrics.netCashMovementRwf > 0
      ? 'positive'
      : metrics.netCashMovementRwf < 0
        ? 'negative'
        : 'neutral';

  const growthTone =
    metrics.incomeGrowthPercent === null
      ? 'neutral'
      : metrics.incomeGrowthPercent >= 0
        ? 'positive'
        : 'negative';

  const ratioTone =
    metrics.expenseToIncomeRatioPercent === null
      ? 'neutral'
      : metrics.expenseToIncomeRatioPercent > 85
        ? 'negative'
        : metrics.expenseToIncomeRatioPercent > 65
          ? 'warning'
          : 'positive';

  const drillIntoTrendBucket = (point: CashFlowTrendPoint) => {
    const bucketIncome = incomeRecords.filter((r) =>
      matchesDateBucketKey(r.datePaymentReceived, point.key)
    );
    const bucketExpenses = expenseRecords.filter((r) =>
      matchesDateBucketKey(r.dateOfExpense, point.key)
    );
    onDrillDown({
      title: `Cash Movement: ${point.label}`,
      subtitle: `Income and expense transactions for ${point.key}`,
      formulaNote: 'Income and expenses within selected bucket',
      ledger: 'both',
      incomeRecords: bucketIncome,
      expenseRecords: bucketExpenses,
      sectionHLink: {
        tab: bucketIncome.length > 0 ? 'income' : 'expense',
        search: point.key,
        originLabel: `Cash Movement (${point.label})`,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Section Header + Quick Export Actions */}
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Financial Overview
          </h2>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300 max-w-2xl">
            Revenue, operating expenses, and net cash movement in RWF. Click any metric or chart to
            inspect the underlying transactions.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExcel()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] disabled:opacity-50 rounded-md cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
            <span>{exporting === 'excel' ? 'Exporting…' : 'Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={handlePdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] disabled:opacity-50 rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A]" />
            <span>{exporting === 'pdf' ? 'Building…' : 'PDF Report'}</span>
          </button>
        </div>
      </div>

      {/* Primary Financial Overview KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
        <ExecutiveKpiCard
          label="Total Income Received"
          value={formatRwf(metrics.totalIncomeRwf)}
          subtext={`${metrics.incomeWithValidAmountCount.toLocaleString()} of ${metrics.incomeTransactionCount.toLocaleString()} transactions with recorded amount`}
          onInspect={() =>
            onDrillDown({
              title: 'Total Income Received',
              subtitle: 'All income transactions in the active reporting period',
              formulaNote: 'Total Income Received',
              ledger: 'income',
              incomeRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Total Income Received',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Total Expenses Paid"
          value={formatRwf(metrics.totalExpensesRwf)}
          subtext={`${metrics.expenseWithValidAmountCount.toLocaleString()} of ${metrics.expenseTransactionCount.toLocaleString()} transactions with recorded amount`}
          onInspect={() =>
            onDrillDown({
              title: 'Total Expenses Paid',
              subtitle: 'All expense disbursements in the active reporting period',
              formulaNote: 'Total Expenses Paid',
              ledger: 'expense',
              expenseRecords,
              sectionHLink: {
                tab: 'expense',
                originLabel: 'Total Expenses Paid',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Net Cash Movement"
          value={formatRwf(metrics.netCashMovementRwf)}
          subtext="Total income received minus total expenses paid"
          tone={netTone}
          onInspect={() =>
            onDrillDown({
              title: 'Net Cash Movement',
              subtitle: 'Income receipts and expense disbursements in this period',
              formulaNote: 'Net Cash Movement',
              ledger: 'both',
              incomeRecords,
              expenseRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Net Cash Movement',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Average Income Transaction"
          value={
            metrics.averageIncomeTransactionRwf !== null
              ? formatRwf(metrics.averageIncomeTransactionRwf)
              : 'Data not available'
          }
          subtext="Average value across recorded income receipts"
          onInspect={() =>
            onDrillDown({
              title: 'Income Transactions with Recorded Amount',
              subtitle: 'Income transactions included in average calculation',
              formulaNote: 'Average Income Transaction',
              ledger: 'income',
              incomeRecords: incomeRecords.filter((r) => r.amountReceivedRwf !== null),
              sectionHLink: {
                tab: 'income',
                originLabel: 'Average Income Transaction',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Average Expense Transaction"
          value={
            metrics.averageExpenseTransactionRwf !== null
              ? formatRwf(metrics.averageExpenseTransactionRwf)
              : 'Data not available'
          }
          subtext="Average value across recorded expense payments"
          onInspect={() =>
            onDrillDown({
              title: 'Expense Transactions with Recorded Amount',
              subtitle: 'Expense transactions included in average calculation',
              formulaNote: 'Average Expense Transaction',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) => r.amountPaidRwf !== null),
              sectionHLink: {
                tab: 'expense',
                originLabel: 'Average Expense Transaction',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Expense-to-Income Ratio"
          value={
            metrics.expenseToIncomeRatioPercent !== null
              ? `${metrics.expenseToIncomeRatioPercent.toFixed(1)}%`
              : 'N/A'
          }
          subtext={
            metrics.expenseToIncomeRatioPercent === null
              ? 'Income is RWF 0 in selected period'
              : 'Share of income absorbed by operating expenses'
          }
          tone={ratioTone}
          onInspect={() =>
            onDrillDown({
              title: 'Expense-to-Income Cash Flows',
              subtitle: 'All period income and expense transactions',
              formulaNote: 'Expense-to-Income Ratio',
              ledger: 'both',
              incomeRecords,
              expenseRecords,
              sectionHLink: {
                tab: 'expense',
                originLabel: 'Expense-to-Income Ratio',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Income Transactions"
          value={metrics.incomeTransactionCount.toLocaleString()}
          subtext="Verified customer and school receipts"
          onInspect={() =>
            onDrillDown({
              title: 'Income Transactions',
              subtitle: 'All income transactions in the active period',
              formulaNote: 'Income Transactions',
              ledger: 'income',
              incomeRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Income Transactions',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Expense Transactions"
          value={metrics.expenseTransactionCount.toLocaleString()}
          subtext="Verified operating disbursements"
          onInspect={() =>
            onDrillDown({
              title: 'Expense Transactions',
              subtitle: 'All expense transactions in the active period',
              formulaNote: 'Expense Transactions',
              ledger: 'expense',
              expenseRecords,
              sectionHLink: {
                tab: 'expense',
                originLabel: 'Expense Transactions',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Income Growth vs Previous Period"
          value={
            metrics.incomeGrowthPercent !== null
              ? formatPercent(metrics.incomeGrowthPercent, true)
              : 'Data not available'
          }
          subtext={`Prior (${metrics.previousPeriodLabel}): ${formatRwf(metrics.previousPeriodIncomeRwf)}`}
          tone={growthTone}
          onInspect={() =>
            onDrillDown({
              title: 'Current Period Income Transactions',
              subtitle: `Comparing active period against ${metrics.previousPeriodLabel}`,
              formulaNote: 'Income Growth',
              ledger: 'income',
              incomeRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Income Growth (Current Period)',
              },
            })
          }
        />
      </div>

      {/* Cash Movement Trend + Income by Business Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Income, Expenses &amp; Net Cash Movement Trend
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Inflows, outflows, and net cash position over the reporting period
            </p>
          </div>

          {metrics.cashFlowTrend.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              No financial entries recorded in the selected date range.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={metrics.cashFlowTrend}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                    tickLine={false}
                    axisLine={{ stroke: chartTheme.axisStroke }}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatRwfCompact(v)}
                    tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatRwf(Number(value)),
                      String(name),
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '6px',
                      backgroundColor: chartTheme.tooltipBg,
                      border: `1px solid ${chartTheme.tooltipBorder}`,
                      color: chartTheme.tooltipText,
                    }}
                    itemStyle={{ color: chartTheme.tooltipText }}
                    labelStyle={{ color: chartTheme.tooltipText, fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: chartTheme.tickFill }} />
                  <Bar
                    dataKey="incomeRwf"
                    name="Income Received"
                    fill={chartTheme.primaryGold}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = (barData as { payload?: CashFlowTrendPoint })?.payload;
                      if (payload) drillIntoTrendBucket(payload);
                    }}
                  />
                  <Bar
                    dataKey="expenseRwf"
                    name="Expenses Paid"
                    fill={chartTheme.tertiarySeries}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = (barData as { payload?: CashFlowTrendPoint })?.payload;
                      if (payload) drillIntoTrendBucket(payload);
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="netCashMovementRwf"
                    name="Net Cash Movement"
                    stroke={chartTheme.secondarySeries}
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: chartTheme.secondarySeries }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <div className="xl:col-span-4">
          <FinancialDonutCard
            title="Income by Business Activity"
            subtitle="Salon Work vs School Work revenue share"
            items={metrics.divisionSplit}
            onSelectCategory={(item) =>
              onDrillDown({
                title: `Income: ${item.name}`,
                subtitle: `${item.name} transactions in the active period`,
                formulaNote: 'Income by Business Activity',
                ledger: 'income',
                incomeRecords: incomeRecords.filter((r) =>
                  matchesNormalizedBucket(r.businessActivity, item.name)
                ),
                sectionHLink: {
                  tab: 'income',
                  category: item.name,
                  originLabel: `Business Activity: ${item.name}`,
                },
              })
            }
          />
        </div>
      </div>
    </div>
  );
}
