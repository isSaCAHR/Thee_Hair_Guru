import React, { useMemo, useState } from 'react';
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
import { normalizeCustomerPhoneKey } from '../../bi-data/dataDictionary';
import { formatRwf, formatRwfCompact, formatShortDate } from '../../bi-data/dateFilterUtils';
import type { IncomeRecord } from '../../bi-data/types';
import type { IncomeInvestigationData } from '../../kpi-engine/types';
import { useTheme } from '../../theme/ThemeContext';
import {
  FinancialBreakdownBarCard,
  FinancialDonutCard,
} from '../components/BiChartPrimitives';
import {
  matchesDateBucketKey,
  matchesNormalizedBucket,
  type DrillDownHandler,
} from '../drillDownTypes';

interface IncomeInvestigationSectionProps {
  data: IncomeInvestigationData;
  incomeRecords: IncomeRecord[];
  onDrillDown: DrillDownHandler;
}

export function IncomeInvestigationSection({
  data,
  incomeRecords,
  onDrillDown,
}: IncomeInvestigationSectionProps) {
  const { chartTheme } = useTheme();
  const [customerSearch, setCustomerSearch] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return data.byCustomer.slice(0, 20);
    return data.byCustomer
      .filter(
        (c) =>
          c.customerPhone.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.customerType.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [data.byCustomer, customerSearch]);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Income Investigation
          </h2>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300 max-w-2xl">
            Revenue breakdown across business divisions, payment methods, staff collections,
            customers, and students. Click any category or row to inspect underlying records.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onDrillDown({
              title: 'All Income Transactions in Period',
              subtitle: 'All recorded income receipts in the active reporting period',
              formulaNote: 'Total Income Received',
              ledger: 'income',
              incomeRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Income Investigation Total',
              },
            })
          }
          className="group text-left sm:text-right px-3 py-2 -m-2 rounded-md hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
        >
          <p className="text-xs text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1">
            <span>Total Income Received</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37]" />
          </p>
          <p className="font-mono tabular-nums text-xl font-semibold text-[#8A690E] dark:text-[#E5C158]">
            {formatRwf(data.totalIncomeRwf)}
          </p>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
            {data.validAmountCount.toLocaleString()} of {data.transactionCount.toLocaleString()}{' '}
            transactions with amount
          </p>
        </button>
      </div>

      {/* Daily Income Trend */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Daily Income Trend
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Daily revenue received across the selected reporting period
          </p>
        </div>
        {data.byDate.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
            No income entries recorded for this date range.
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
                    title: `Income on ${formatShortDate(point.date)}`,
                    subtitle: `Income receipts recorded on ${formatShortDate(point.date)}`,
                    formulaNote: 'Daily Income',
                    ledger: 'income',
                    incomeRecords: incomeRecords.filter((r) =>
                      matchesDateBucketKey(r.datePaymentReceived, point.date)
                    ),
                    sectionHLink: {
                      tab: 'income',
                      search: point.date,
                      originLabel: `Income on ${formatShortDate(point.date)}`,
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
                  formatter={(value: unknown) => [formatRwf(Number(value)), 'Amount Received']}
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
                  stroke={chartTheme.primaryGold}
                  fill={chartTheme.primaryGold}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Business Activity + Payment Method */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <FinancialDonutCard
          title="Income by Business Activity"
          subtitle="Salon Work vs School Work revenue split"
          items={data.byActivity}
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Income: ${item.name}`,
              subtitle: `Receipts for ${item.name}`,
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
        <FinancialDonutCard
          title="Income by Payment Method"
          subtitle="Revenue collected across payment channels"
          items={data.byPaymentMethod}
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Payment Method: ${item.name}`,
              subtitle: `Receipts collected via ${item.name}`,
              formulaNote: 'Income by Payment Method',
              ledger: 'income',
              incomeRecords: incomeRecords.filter((r) =>
                matchesNormalizedBucket(r.paymentMethod, item.name)
              ),
              sectionHLink: {
                tab: 'income',
                paymentMethod: item.name,
                originLabel: `Payment Method: ${item.name}`,
              },
            })
          }
        />
      </div>

      {/* Payment Type + Staff Recipient */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <FinancialBreakdownBarCard
          title="Income by Payment Type"
          subtitle="Full payments, deposits, balances, and installments"
          items={data.byPaymentType}
          maxItems={8}
          barColor="#0A0A0A"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Payment Type: ${item.name}`,
              subtitle: `Receipts classified as ${item.name}`,
              formulaNote: 'Income by Payment Type',
              ledger: 'income',
              incomeRecords: incomeRecords.filter((r) =>
                matchesNormalizedBucket(r.paymentType, item.name)
              ),
              sectionHLink: {
                tab: 'income',
                search: item.name === 'Unspecified' ? '' : item.name,
                originLabel: `Payment Type: ${item.name}`,
              },
            })
          }
        />
        <FinancialBreakdownBarCard
          title="Income by Staff Collector"
          subtitle="Payments received per team member"
          items={data.byRecipient}
          maxItems={8}
          barColor="#C9A227"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `Income Received by ${item.name}`,
              subtitle: `Payments collected by ${item.name}`,
              formulaNote: 'Income by Staff Collector',
              ledger: 'income',
              incomeRecords: incomeRecords.filter((r) =>
                matchesNormalizedBucket(r.whoReceivedPayment, item.name)
              ),
              sectionHLink: {
                tab: 'income',
                staff: item.name,
                originLabel: `Payment Collector: ${item.name}`,
              },
            })
          }
        />
      </div>

      {/* Income by Customer Table */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Income by Customer
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {data.byCustomer.length.toLocaleString()} identified customers · Click any row to
              inspect receipts
            </p>
          </div>
          <input
            type="search"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="Filter Phone, Name, or Type…"
            className="text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md px-3 py-1.5 w-full sm:w-56 text-[#0A0A0A] dark:text-[#FAFAFA] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          />
        </div>

        {filteredCustomers.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4">
            Data not available for this filter.
          </p>
        ) : (
          <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 font-medium">
                  <th className="py-2.5 px-3">Phone Number</th>
                  <th className="py-2.5 px-3">Customer Name</th>
                  <th className="py-2.5 px-3">Customer Type</th>
                  <th className="py-2.5 px-3 text-right">Visits</th>
                  <th className="py-2.5 px-3">Latest Payment</th>
                  <th className="py-2.5 px-3 text-right">Amount Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {filteredCustomers.map((c) => (
                  <tr
                    key={c.customerPhoneKey}
                    onClick={() =>
                      onDrillDown({
                        title: `Customer Transactions: ${c.customerPhone}${
                          c.customerName ? ` (${c.customerName})` : ''
                        }`,
                        subtitle: 'All receipts matched to this customer',
                        formulaNote: 'Customer Receipts',
                        ledger: 'income',
                        incomeRecords: incomeRecords.filter(
                          (r) =>
                            normalizeCustomerPhoneKey(r.customerPhone) === c.customerPhoneKey
                        ),
                        sectionHLink: {
                          tab: 'income',
                          search: c.customerName || c.customerPhone,
                          originLabel: `Customer: ${c.customerPhone}`,
                        },
                      })
                    }
                    className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <span>{c.customerPhone}</span>
                        <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-200 whitespace-nowrap">
                      {c.customerName || 'Unnamed Customer'}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300">
                      {c.customerType}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-neutral-700 dark:text-neutral-200">
                      {c.transactions}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                      {c.lastPaymentDate ? formatShortDate(c.lastPaymentDate) : 'Data not available'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right font-medium text-[#8A690E] dark:text-[#E5C158]">
                      {formatRwf(c.amountRwf)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Income by Student Name */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Income by Student
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Tuition and school payments by student · Click any row to inspect receipts
          </p>
        </div>

        {data.byStudent.length === 0 ? (
          <div className="bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 rounded-md p-4 text-xs text-neutral-600 dark:text-neutral-300">
            Data not available — no student payments recorded in this period.
          </div>
        ) : (
          <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 font-medium">
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3 text-right">Payments</th>
                  <th className="py-2.5 px-3">Latest Payment</th>
                  <th className="py-2.5 px-3 text-right">Amount Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {data.byStudent.map((s) => (
                  <tr
                    key={s.studentName}
                    onClick={() =>
                      onDrillDown({
                        title: `Student Payments: ${s.studentName}`,
                        subtitle: `Tuition and fee receipts for ${s.studentName}`,
                        formulaNote: 'Student Payments',
                        ledger: 'income',
                        incomeRecords: incomeRecords.filter(
                          (r) =>
                            r.studentName.length > 0 &&
                            matchesNormalizedBucket(r.studentName, s.studentName)
                        ),
                        sectionHLink: {
                          tab: 'income',
                          search: s.studentName,
                          originLabel: `Student: ${s.studentName}`,
                        },
                      })
                    }
                    className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                      <span className="inline-flex items-center gap-1">
                        <span>{s.studentName}</span>
                        <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-neutral-700 dark:text-neutral-200">
                      {s.payments}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                      {s.lastPaymentDate ? formatShortDate(s.lastPaymentDate) : 'Data not available'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right font-medium text-[#8A690E] dark:text-[#E5C158]">
                      {formatRwf(s.amountRwf)}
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
