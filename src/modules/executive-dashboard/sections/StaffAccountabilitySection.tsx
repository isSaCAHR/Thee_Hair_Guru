import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CANONICAL_VALUES, equalsCanonical } from '../../bi-data/dataDictionary';
import { formatRwf, formatRwfCompact, formatShortDate } from '../../bi-data/dateFilterUtils';
import type { ExpenseRecord, IncomeRecord } from '../../bi-data/types';
import type { StaffAccountabilityData } from '../../kpi-engine/types';
import { useTheme } from '../../theme/ThemeContext';
import { ExecutiveKpiCard } from '../components/BiChartPrimitives';
import { matchesNormalizedBucket, type DrillDownHandler } from '../drillDownTypes';

interface StaffAccountabilitySectionProps {
  data: StaffAccountabilityData;
  incomeRecords: IncomeRecord[];
  expenseRecords: ExpenseRecord[];
  onDrillDown: DrillDownHandler;
}

export function StaffAccountabilitySection({
  data,
  incomeRecords,
  expenseRecords,
  onDrillDown,
}: StaffAccountabilitySectionProps) {
  const { chartTheme } = useTheme();
  const allowanceExpenses = expenseRecords.filter((r) =>
    equalsCanonical(r.expenseType, CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE)
  );

  const drillIntoStaffIncome = (staffName: string) => {
    const matching = incomeRecords.filter(
      (r) =>
        r.whoReceivedPayment.length > 0 && matchesNormalizedBucket(r.whoReceivedPayment, staffName)
    );
    onDrillDown({
      title: `Income Collected by ${staffName}`,
      subtitle: `Payments received by ${staffName}`,
      formulaNote: 'Staff Income Collected',
      ledger: 'income',
      incomeRecords: matching,
      sectionHLink: {
        tab: 'income',
        staff: staffName,
        originLabel: `Income Collected: ${staffName}`,
      },
    });
  };

  const drillIntoStaffExpensesPaid = (staffName: string) => {
    const matching = expenseRecords.filter(
      (r) => r.paidBy.length > 0 && matchesNormalizedBucket(r.paidBy, staffName)
    );
    onDrillDown({
      title: `Expenses Paid By ${staffName}`,
      subtitle: `Operating disbursements paid by ${staffName}`,
      formulaNote: 'Staff Expenses Paid',
      ledger: 'expense',
      expenseRecords: matching,
      sectionHLink: {
        tab: 'expense',
        staff: staffName,
        originLabel: `Expenses Paid By: ${staffName}`,
      },
    });
  };

  const drillIntoStaffAllowancesReceived = (staffName: string) => {
    const matching = allowanceExpenses.filter(
      (r) =>
        r.allowanceRecipient.length > 0 &&
        matchesNormalizedBucket(r.allowanceRecipient, staffName)
    );
    onDrillDown({
      title: `Allowances Received by ${staffName}`,
      subtitle: `Staff allowances issued to ${staffName}`,
      formulaNote: 'Staff Allowances Received',
      ledger: 'expense',
      expenseRecords: matching,
      sectionHLink: {
        tab: 'expense',
        category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
        staff: staffName,
        originLabel: `Allowances Received: ${staffName}`,
      },
    });
  };

  const drillIntoStaffMemberCombined = (staffName: string) => {
    const memberIncome = incomeRecords.filter(
      (r) =>
        r.whoReceivedPayment.length > 0 && matchesNormalizedBucket(r.whoReceivedPayment, staffName)
    );
    const memberExpenses = expenseRecords.filter((r) => {
      const paidByMatch = r.paidBy.length > 0 && matchesNormalizedBucket(r.paidBy, staffName);
      const allowanceMatch =
        equalsCanonical(r.expenseType, CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE) &&
        r.allowanceRecipient.length > 0 &&
        matchesNormalizedBucket(r.allowanceRecipient, staffName);
      return paidByMatch || allowanceMatch;
    });

    onDrillDown({
      title: `Staff Activity: ${staffName}`,
      subtitle: 'Income collected, expenses paid, and allowances received',
      formulaNote: 'Full Staff Audit',
      ledger: 'both',
      incomeRecords: memberIncome,
      expenseRecords: memberExpenses,
      sectionHLink: {
        tab: memberIncome.length >= memberExpenses.length ? 'income' : 'expense',
        staff: staffName,
        originLabel: `Staff Member: ${staffName}`,
      },
    });
  };

  const hasAnyUnattributed =
    data.unattributedIncomeTransactions > 0 ||
    data.unattributedExpenseTransactions > 0 ||
    data.unattributedAllowanceTransactions > 0;

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <ExecutiveKpiCard
          label="Active Staff Recorded"
          value={data.activeStaffCount.toLocaleString()}
          subtext="Team members active in period"
          onInspect={() =>
            onDrillDown({
              title: 'Staff-Attributed Transactions',
              subtitle: 'All income and expense records linked to a staff member',
              formulaNote: 'Active Staff Transactions',
              ledger: 'both',
              incomeRecords: incomeRecords.filter((r) => r.whoReceivedPayment.length > 0),
              expenseRecords: expenseRecords.filter(
                (r) =>
                  r.paidBy.length > 0 ||
                  (equalsCanonical(r.expenseType, CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE) &&
                    r.allowanceRecipient.length > 0)
              ),
              sectionHLink: {
                tab: 'income',
                originLabel: 'Active Staff Transactions',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Income Collected by Staff"
          value={formatRwf(data.attributedIncomeReceivedRwf)}
          subtext={`${data.attributedIncomeTransactions.toLocaleString()} receipts`}
          tone="positive"
          onInspect={() =>
            onDrillDown({
              title: 'Income Collected by Staff',
              subtitle: 'All income receipts with an attributed collector',
              formulaNote: 'Staff Income Collected',
              ledger: 'income',
              incomeRecords: incomeRecords.filter((r) => r.whoReceivedPayment.length > 0),
              sectionHLink: {
                tab: 'income',
                originLabel: 'Staff Income Collected',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Expenses Paid by Staff"
          value={formatRwf(data.attributedExpensesPaidRwf)}
          subtext={`${data.attributedExpenseTransactions.toLocaleString()} disbursements`}
          onInspect={() =>
            onDrillDown({
              title: 'Expenses Paid by Staff',
              subtitle: 'All expense disbursements with an attributed payer',
              formulaNote: 'Staff Expenses Paid',
              ledger: 'expense',
              expenseRecords: expenseRecords.filter((r) => r.paidBy.length > 0),
              sectionHLink: {
                tab: 'expense',
                originLabel: 'Staff Expenses Paid',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Staff Allowances Received"
          value={formatRwf(data.attributedAllowancesReceivedRwf)}
          subtext={`${data.attributedAllowanceTransactions.toLocaleString()} allowance payments`}
          onInspect={() =>
            onDrillDown({
              title: 'Staff Allowances Received',
              subtitle: 'All allowance payments with an attributed staff recipient',
              formulaNote: 'Staff Allowances Received',
              ledger: 'expense',
              expenseRecords: allowanceExpenses.filter((r) => r.allowanceRecipient.length > 0),
              sectionHLink: {
                tab: 'expense',
                category: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
                originLabel: 'Staff Allowances Received',
              },
            })
          }
        />
      </div>

      {/* Role Attribution Notice / Unattributed Summary */}
      {hasAnyUnattributed && (
        <div className="bg-[#FBF8EE]/70 dark:bg-[#D4AF37]/10 border border-[#C9A227]/40 dark:border-[#D4AF37]/30 rounded-lg px-4 py-3 text-xs text-[#8A690E] dark:text-[#E5C158] font-medium">
          Unattributed period records (no staff name recorded):{' '}
          {data.unattributedIncomeTransactions > 0 &&
            `${data.unattributedIncomeTransactions} income (${formatRwf(
              data.unattributedIncomeRwf
            )})`}
          {data.unattributedIncomeTransactions > 0 &&
            (data.unattributedExpenseTransactions > 0 ||
              data.unattributedAllowanceTransactions > 0) &&
            ' · '}
          {data.unattributedExpenseTransactions > 0 &&
            `${data.unattributedExpenseTransactions} expenses (${formatRwf(
              data.unattributedExpensesRwf
            )})`}
          {data.unattributedExpenseTransactions > 0 &&
            data.unattributedAllowanceTransactions > 0 &&
            ' · '}
          {data.unattributedAllowanceTransactions > 0 &&
            `${data.unattributedAllowanceTransactions} allowances (${formatRwf(
              data.unattributedAllowancesRwf
            )})`}
        </div>
      )}

      {/* Grouped Bar Chart */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Staff Activity Comparison (RWF)
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Income collected, expenses paid, and allowances received per staff member · Click any
            bar to inspect records
          </p>
        </div>

        {data.staffRows.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
            Data not available — no staff transaction records in this date range.
          </div>
        ) : (
          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.staffRows}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} vertical={false} />
                <XAxis
                  dataKey="staffName"
                  tick={{ fontSize: 11, fill: chartTheme.tickStrongFill }}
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
                  formatter={(val: unknown, name: unknown) => [formatRwf(Number(val)), String(name)]}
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
                  dataKey="incomeReceivedRwf"
                  name="Income Collected (RWF)"
                  fill={chartTheme.primaryGold}
                  radius={[3, 3, 0, 0]}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const row = (barData as { payload?: { staffName: string } })?.payload;
                    if (row) drillIntoStaffIncome(row.staffName);
                  }}
                />
                <Bar
                  dataKey="expensesPaidByRwf"
                  name="Expenses Paid (RWF)"
                  fill={chartTheme.secondarySeries}
                  radius={[3, 3, 0, 0]}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const row = (barData as { payload?: { staffName: string } })?.payload;
                    if (row) drillIntoStaffExpensesPaid(row.staffName);
                  }}
                />
                <Bar
                  dataKey="allowancesReceivedRwf"
                  name="Allowances Received (RWF)"
                  fill={chartTheme.deepGold}
                  radius={[3, 3, 0, 0]}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const row = (barData as { payload?: { staffName: string } })?.payload;
                    if (row) drillIntoStaffAllowancesReceived(row.staffName);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Staff Accountability Ledger */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Staff Activity Ledger
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Click any role figure to inspect those transactions, or click a staff member&apos;s name
            for their full activity
          </p>
        </div>

        {data.staffRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Data not available — no employee transactions found in this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-5 align-bottom">Staff Member</th>
                  <th className="py-2.5 px-3 text-right align-bottom">Income Txns</th>
                  <th className="py-2.5 px-3 text-right align-bottom">Income Collected</th>
                  <th className="py-2.5 px-3 text-right align-bottom">Expense Txns</th>
                  <th className="py-2.5 px-3 text-right align-bottom">Expenses Paid</th>
                  <th className="py-2.5 px-3 text-right align-bottom">Allowance Txns</th>
                  <th className="py-2.5 px-3 text-right align-bottom">Allowances Received</th>
                  <th className="py-2.5 px-5 text-right align-bottom">Latest Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                {data.staffRows.map((row) => (
                  <tr
                    key={row.staffName}
                    onClick={() => drillIntoStaffMemberCombined(row.staffName)}
                    className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-5 font-medium text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <span>{row.staffName}</span>
                        <ArrowUpRight className="w-3 h-3 text-[#8A690E] dark:text-[#D4AF37]" />
                      </span>
                    </td>
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        drillIntoStaffIncome(row.staffName);
                      }}
                      className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300 hover:underline"
                    >
                      {row.incomeTransactions.toLocaleString()}
                    </td>
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        drillIntoStaffIncome(row.staffName);
                      }}
                      className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap hover:underline"
                    >
                      {formatRwf(row.incomeReceivedRwf)}
                    </td>
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        drillIntoStaffExpensesPaid(row.staffName);
                      }}
                      className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300 hover:underline"
                    >
                      {row.expenseTransactions.toLocaleString()}
                    </td>
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        drillIntoStaffExpensesPaid(row.staffName);
                      }}
                      className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap hover:underline"
                    >
                      {formatRwf(row.expensesPaidByRwf)}
                    </td>
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        drillIntoStaffAllowancesReceived(row.staffName);
                      }}
                      className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300 hover:underline"
                    >
                      {row.allowanceTransactions.toLocaleString()}
                    </td>
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        drillIntoStaffAllowancesReceived(row.staffName);
                      }}
                      className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-800 dark:text-neutral-200 whitespace-nowrap hover:underline"
                    >
                      {formatRwf(row.allowancesReceivedRwf)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                      {row.latestActivityDate
                        ? formatShortDate(row.latestActivityDate)
                        : 'Data not available'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
