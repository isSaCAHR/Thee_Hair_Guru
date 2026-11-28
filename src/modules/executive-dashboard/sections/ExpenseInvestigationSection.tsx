import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CANONICAL_VALUES, equalsCanonical } from '../../bi-data/dataDictionary';
import { formatRwf, formatRwfCompact, formatShortDate } from '../../bi-data/dateFilterUtils';
import type { ExpenseRecord } from '../../bi-data/types';
import type { ExpenseInvestigationData } from '../../kpi-engine/types';
import { useTheme } from '../../theme/ThemeContext';
import {
  ExecutiveKpiCard,
  FinancialBreakdownBarCard,
  FinancialDonutCard,
} from '../components/BiChartPrimitives';
import {
  matchesDateBucketKey,
  matchesNormalizedBucket,
  type DrillDownHandler,
} from '../drillDownTypes';

interface ExpenseInvestigationSectionProps {
  data: ExpenseInvestigationData;
  expenseRecords: ExpenseRecord[];
  onDrillDown: DrillDownHandler;
}

export function ExpenseInvestigationSection({
  data,
  expenseRecords,
  onDrillDown,
}: ExpenseInvestigationSectionProps) {
  const { chartTheme } = useTheme();
  const allowanceRecords = expenseRecords.filter((r) =>
    equalsCanonical(r.expenseType, CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE)
  );

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Expense Investigation
          </h2>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300 max-w-2xl">
            Operating expenditure across expense types, departments, fixed overheads, payment
            channels, and staff allowances. Click any chart or card to inspect records.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onDrillDown({
              title: 'All Expense Disbursements in Period',
              subtitle: 'All recorded expenses in the active reporting period',
              formulaNote: 'Total Expenses Paid',
              ledger: 'expense',
              expenseRecords,
              sectionHLink: {
                tab: 'expense',
                originLabel: 'Expense Investigation Total',
              },
            })
          }
          className="group text-left sm:text-right px-3 py-2 -m-2 rounded-md hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
        >
          <p className="text-xs text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1">
            <span>Total Expenses Paid</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37]" />
          </p>
          <p className="font-mono tabular-nums text-xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            {formatRwf(data.totalExpensesRwf)}
          </p>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
            {data.validAmountCount.toLocaleString()} of {data.transactionCount.toLocaleString()}{' '}
            transactions with amount
          </p>
        </button>
      </div>

      {/* Daily Expense Trend */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Daily Expense Trend
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Daily operating disbursements across the selected reporting period
          </p>
        </div>
        {data.byDate.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
            No expense entries recorded during this period.
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.byDate}
                margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                className="cursor-pointer"
                onClick={(state) => {
                  const idx =
                    typeof state?.activeTooltipIndex === 'number'
                      ? state.activeTooltipIndex
                      : -1;
                  const point = idx >= 0 ? data.byDate[idx] : undefined;
                  if (!point) return;
                  onDrillDown({
                    title: `Expenses on ${formatShortDate(point.date)}`,
                    subtitle: `Expense disbursements on ${formatShortDate(point.date)}`,
                    formulaNote: 'Daily Expenses',
                    ledger: 'expense',
                    expenseRecords: expenseRecords.filter((r) =>
                      matchesDateBucketKey(r.dateOfExpense, point.date)
                    ),
                    sectionHLink: {
                      tab: 'expense',
                      search: point.date,
                      originLabel: `Expenses on ${formatShortDate(point.date)}`,
                    },
                  });
                }}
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
                  formatter={(value: unknown) => [formatRwf(Number(value)), 'Amount Paid']}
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
                <Area
                  type="monotone"
                  dataKey="amountRwf"
                  stroke={chartTheme.secondarySeries}
                  fill={chartTheme.secondarySeries}
                  fillOpacity={chartTheme.secondarySeriesFillOpacity}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Expenses by Type + Department */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <FinancialDonutCard
          title="Expenses by Type"
          subtitle="Spending breakdown by expense classification"
          items={data.byType}
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Expenses: ${item.name}`,
              subtitle: `Disbursements classified as ${item.name}`,
              formulaNote: 'Expenses by Type',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) =>
                matchesNormalizedBucket(r.expenseType, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                category: item.name,
                originLabel: `Expense Type: ${item.name}`,
              },
            })
          }
        />
        <FinancialDonutCard
          title="Expenses by Business Department"
          subtitle="Spending attributed to Salon, School, or Shared operations"
          items={data.byDepartment}
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Department Expenses: ${item.name}`,
              subtitle: `Disbursements attributed to ${item.name}`,
              formulaNote: 'Expenses by Department',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) =>
                matchesNormalizedBucket(r.businessDepartment, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                search: item.name === 'Unspecified' ? '' : item.name,
                originLabel: `Department: ${item.name}`,
              },
            })
          }
        />
      </div>

      {/* Fixed Expense Category + Other Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <FinancialBreakdownBarCard
          title="Fixed Expenses by Category"
          subtitle="Recurring overheads such as rent, utilities, and salaries"
          items={data.byFixedCategory}
          emptyLabel="Data not available — no fixed expense entries in this period."
          barColor="#0A0A0A"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Fixed Expense: ${item.name}`,
              subtitle: `Disbursements for ${item.name}`,
              formulaNote: 'Fixed Expense Category',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter(
                (r) =>
                  r.fixedExpenseCategory.length > 0 &&
                  matchesNormalizedBucket(r.fixedExpenseCategory, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                search: item.name,
                originLabel: `Fixed Category: ${item.name}`,
              },
            })
          }
        />
        <FinancialBreakdownBarCard
          title="Other Expenses by Category"
          subtitle="Variable supplies, repairs, and operational costs"
          items={data.byOtherCategory}
          emptyLabel="Data not available — no variable expense entries in this period."
          barColor="#C9A227"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Other Expense: ${item.name}`,
              subtitle: `Disbursements for ${item.name}`,
              formulaNote: 'Other Expense Category',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter(
                (r) =>
                  r.otherExpenseCategory.length > 0 &&
                  matchesNormalizedBucket(r.otherExpenseCategory, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                search: item.name,
                originLabel: `Other Category: ${item.name}`,
              },
            })
          }
        />
      </div>

      {/* Payment Method + Staff Payer + Recipient */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <FinancialDonutCard
          title="Expenses by Payment Method"
          subtitle="Disbursements across payment channels"
          items={data.byPaymentMethod}
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Payment Method: ${item.name}`,
              subtitle: `Expenses paid via ${item.name}`,
              formulaNote: 'Expenses by Payment Method',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) =>
                matchesNormalizedBucket(r.paymentMethod, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                paymentMethod: item.name,
                originLabel: `Expense Payment Method: ${item.name}`,
              },
            })
          }
        />
        <FinancialBreakdownBarCard
          title="Expenses by Staff Payer"
          subtitle="Disbursements made by each team member"
          items={data.byPaidBy}
          barColor="#262626"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Expenses Paid By: ${item.name}`,
              subtitle: `Disbursements processed by ${item.name}`,
              formulaNote: 'Expenses by Staff Payer',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) =>
                matchesNormalizedBucket(r.paidBy, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                staff: item.name,
                originLabel: `Staff Payer: ${item.name}`,
              },
            })
          }
        />
        <FinancialBreakdownBarCard
          title="Expenses by Recipient"
          subtitle="Payments grouped by vendor or payee"
          items={data.byRecipient}
          maxItems={8}
          barColor="#C9A227"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Expenses to ${item.name}`,
              subtitle: `Disbursements received by ${item.name}`,
              formulaNote: 'Expenses by Recipient',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) =>
                matchesNormalizedBucket(r.recipient, item.name)
              ),
              sectionHLink: {
                tab: 'expense',
                search: item.name === 'Unspecified' ? '' : item.name,
                originLabel: `Expense Recipient: ${item.name}`,
              },
            })
          }
        />
      </div>

      {/* Staff Allowances Analysis */}
      <section className="space-y-4 pt-1">
        <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5">
          <h3 className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Staff Allowances Analysis
          </h3>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
            Staff allowance disbursements broken down by purpose and recipient.
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
            <ExecutiveKpiCard
              label="Total Staff Allowances Paid"
              value={formatRwf(data.staffAllowances.totalAmountRwf)}
              subtext="Total allowance disbursements in period"
              onInspect={() =>
                onDrillDown({
                  title: 'All Staff Allowance Disbursements',
                  subtitle: 'Staff allowance transactions in the active period',
                  formulaNote: 'Total Staff Allowances',
                  ledger: 'expense',
                  expenseRecords: allowanceRecords,
                  sectionHLink: {
                    tab: 'expense',
                    category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
                    originLabel: 'Staff Allowances',
                  },
                })
              }
            />
            <ExecutiveKpiCard
              label="Allowance Transactions"
              value={data.staffAllowances.transactionCount.toLocaleString()}
              subtext={`${data.staffAllowances.validAmountCount.toLocaleString()} with recorded amount`}
              onInspect={() =>
                onDrillDown({
                  title: 'Staff Allowance Transactions',
                  subtitle: 'All staff allowance entries in this period',
                  formulaNote: 'Allowance Transactions',
                  ledger: 'expense',
                  expenseRecords: allowanceRecords,
                  sectionHLink: {
                    tab: 'expense',
                    category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
                    originLabel: 'Staff Allowance Transactions',
                  },
                })
              }
            />
            <ExecutiveKpiCard
              label="Average Allowance Payment"
              value={
                data.staffAllowances.validAmountCount > 0
                  ? formatRwf(
                      Math.round(
                        data.staffAllowances.totalAmountRwf / data.staffAllowances.validAmountCount
                      )
                    )
                  : 'Data not available'
              }
              subtext="Average recorded allowance payment"
              onInspect={() =>
                onDrillDown({
                  title: 'Staff Allowance Payments with Valid Amount',
                  subtitle: 'Allowance disbursements included in average calculation',
                  formulaNote: 'Average Staff Allowance',
                  ledger: 'expense',
                  expenseRecords: allowanceRecords.filter((r) => r.amountPaidRwf !== null),
                  sectionHLink: {
                    tab: 'expense',
                    category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
                    originLabel: 'Average Staff Allowance',
                  },
                })
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <FinancialBreakdownBarCard
            title="Staff Allowances by Purpose"
            subtitle="Allowances grouped by stated purpose"
            items={data.staffAllowances.byPurpose}
            emptyLabel="No staff allowance records found in this date range."
            barColor="#C9A227"
            onSelectCategory={(item) =>
              onDrillDown({
                title: `Staff Allowances — ${item.name}`,
                subtitle: `Allowances issued for ${item.name}`,
                formulaNote: 'Allowances by Purpose',
                ledger: 'expense',
                expenseRecords: allowanceRecords.filter((r) =>
                  matchesNormalizedBucket(r.allowancePurpose, item.name)
                ),
                sectionHLink: {
                  tab: 'expense',
                  category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
                  search: item.name === 'Unspecified' ? '' : item.name,
                  originLabel: `Allowance Purpose: ${item.name}`,
                },
              })
            }
          />
          <FinancialBreakdownBarCard
            title="Staff Allowances by Recipient"
            subtitle="Allowances received per staff member"
            items={data.staffAllowances.byRecipient}
            emptyLabel="No staff allowance recipients recorded in this date range."
            barColor="#0A0A0A"
            onSelectCategory={(item) =>
              onDrillDown({
                title: `Staff Allowances — ${item.name}`,
                subtitle: `Allowances received by ${item.name}`,
                formulaNote: 'Allowances by Recipient',
                ledger: 'expense',
                expenseRecords: allowanceRecords.filter((r) =>
                  matchesNormalizedBucket(r.allowanceRecipient, item.name)
                ),
                sectionHLink: {
                  tab: 'expense',
                  category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
                  search: item.name === 'Unspecified' ? '' : item.name,
                  originLabel: `Allowance Recipient: ${item.name}`,
                },
              })
            }
          />
        </div>
      </section>
    </div>
  );
}
