import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CANONICAL_VALUES,
  equalsCanonical,
  normalizeCustomerPhoneKey,
  normalizeGroupingKey,
} from '../../bi-data/dataDictionary';
import { formatPercent, formatRwf, formatShortDate } from '../../bi-data/dateFilterUtils';
import type { IncomeRecord } from '../../bi-data/types';
import type { CustomerIntelligenceData, NamedCountPoint } from '../../kpi-engine/types';
import { useTheme } from '../../theme/ThemeContext';
import { ExecutiveKpiCard } from '../components/BiChartPrimitives';
import { matchesDateBucketKey, type DrillDownHandler } from '../drillDownTypes';

interface CustomerIntelligenceSectionProps {
  data: CustomerIntelligenceData;
  incomeRecords: IncomeRecord[];
  onDrillDown: DrillDownHandler;
}

export function CustomerIntelligenceSection({
  data,
  incomeRecords,
  onDrillDown,
}: CustomerIntelligenceSectionProps) {
  const { chartTheme } = useTheme();
  const totalTypedVisits = data.newCustomerTransactions + data.repeatCustomerTransactions;

  const identifiedCustomerRecords = incomeRecords.filter(
    (r) => normalizeCustomerPhoneKey(r.customerPhone) !== null && r.submissionId.trim().length > 0
  );
  const unidentifiedCustomerRecords = incomeRecords.filter(
    (r) =>
      normalizeCustomerPhoneKey(r.customerPhone) === null &&
      !equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL) &&
      r.submissionId.trim().length > 0
  );
  const newCustomerRecords = incomeRecords.filter((r) =>
    equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_NEW)
  );
  const repeatCustomerRecords = incomeRecords.filter((r) =>
    equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT)
  );

  // Build distinct visit count per normalized customer phone key (matches kpiEngine)
  const submissionIdsByPhoneKey = new Map<string, Set<string>>();
  for (const r of identifiedCustomerRecords) {
    const phoneKey = normalizeCustomerPhoneKey(r.customerPhone);
    const subKey = normalizeGroupingKey(r.submissionId);
    if (!phoneKey || !subKey) continue;
    const set = submissionIdsByPhoneKey.get(phoneKey) ?? new Set<string>();
    set.add(subKey);
    submissionIdsByPhoneKey.set(phoneKey, set);
  }

  const observedRepeatRecords = identifiedCustomerRecords.filter((r) => {
    const phoneKey = normalizeCustomerPhoneKey(r.customerPhone);
    return phoneKey ? (submissionIdsByPhoneKey.get(phoneKey)?.size ?? 0) >= 2 : false;
  });

  const drillIntoFrequencyBucket = (bucketName: string) => {
    const matching = identifiedCustomerRecords.filter((r) => {
      const phoneKey = normalizeCustomerPhoneKey(r.customerPhone);
      const visits = phoneKey ? (submissionIdsByPhoneKey.get(phoneKey)?.size ?? 0) : 0;
      if (bucketName === '1 Visit') return visits === 1;
      if (bucketName === '2–3 Visits') return visits >= 2 && visits <= 3;
      return visits >= 4;
    });
    onDrillDown({
      title: `Customer Visit Cohort: ${bucketName}`,
      subtitle: `Transactions for customers with ${bucketName.toLowerCase()} in this period`,
      formulaNote: 'Visit Frequency Cohort',
      ledger: 'income',
      incomeRecords: matching,
      sectionHLink: {
        tab: 'income',
        originLabel: `Visit Cohort: ${bucketName}`,
      },
    });
  };

  const drillIntoCustomerType = (typeName: string) => {
    const isNew = equalsCanonical(typeName, CANONICAL_VALUES.CUSTOMER_TYPE_NEW);
    onDrillDown({
      title: `Customer Type: ${typeName}`,
      subtitle: `Visits recorded as ${typeName}`,
      formulaNote: 'Customer Type',
      ledger: 'income',
      incomeRecords: isNew ? newCustomerRecords : repeatCustomerRecords,
      sectionHLink: {
        tab: 'income',
        originLabel: `Customer Type: ${typeName}`,
      },
    });
  };

  const drillIntoServiceIndicator = (indicatorName: string) => {
    const matching = identifiedCustomerRecords.filter((r) => {
      if (indicatorName === 'Hair Braiding') return r.hasHairBraiding;
      if (indicatorName === 'Hair Washing Only') return r.hasHairWashingOnly;
      if (indicatorName === 'Hair Treatment or Relaxing') return r.hasHairTreatmentOrRelaxing;
      if (indicatorName === 'Hair Products Sale') return r.hasHairProductsSale;
      if (indicatorName === 'Hair Accessories Sale') return r.hasHairAccessoriesSale;
      return r.hasOtherSalonService;
    });
    onDrillDown({
      title: `Customer Service: ${indicatorName}`,
      subtitle: `Identified customer transactions including ${indicatorName}`,
      formulaNote: 'Customer Service Breakdown',
      ledger: 'income',
      incomeRecords: matching,
      sectionHLink: {
        tab: 'income',
        originLabel: `Customer Service: ${indicatorName}`,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <ExecutiveKpiCard
          label="Unique Customers"
          value={data.totalUniqueCustomersByPhone.toLocaleString()}
          subtext={`${data.identifiedCustomerTransactions.toLocaleString()} identified visits`}
          onInspect={() =>
            onDrillDown({
              title: 'Identified Customer Transactions',
              subtitle: 'Transactions matched to customer phone profiles',
              formulaNote: 'Unique Customers',
              ledger: 'income',
              incomeRecords: identifiedCustomerRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Unique Customers',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Observed Retention Rate"
          value={
            data.observedRetentionRatePercent !== null
              ? formatPercent(data.observedRetentionRatePercent)
              : 'Data not available'
          }
          subtext={
            data.totalUniqueCustomersByPhone > 0
              ? `${data.observedRepeatCustomersCount.toLocaleString()} of ${data.totalUniqueCustomersByPhone.toLocaleString()} returning (2+ visits)${
                  data.averageVisitsPerIdentifiedCustomer !== null
                    ? ` · Avg ${data.averageVisitsPerIdentifiedCustomer.toFixed(1)} visits`
                    : ''
                }`
              : 'No identified customers in period'
          }
          tone="positive"
          onInspect={() =>
            onDrillDown({
              title: 'Returning Customers (2+ Visits)',
              subtitle: 'Identified customers with two or more visits in the selected period',
              formulaNote: 'Observed Retention Rate',
              ledger: 'income',
              incomeRecords: observedRepeatRecords,
              sectionHLink: {
                tab: 'income',
                originLabel: 'Observed Repeat Customers',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Repeat Customer Visits"
          value={data.repeatCustomerTransactions.toLocaleString()}
          subtext={
            data.recordedRepeatClassificationSharePercent !== null
              ? `${formatPercent(data.recordedRepeatClassificationSharePercent)} of classified visits`
              : 'Recorded as Repeat Customer'
          }
          onInspect={() => drillIntoCustomerType(CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT)}
        />
        <ExecutiveKpiCard
          label="New Customer Visits"
          value={data.newCustomerTransactions.toLocaleString()}
          subtext="Recorded as New Customer"
          onInspect={() => drillIntoCustomerType(CANONICAL_VALUES.CUSTOMER_TYPE_NEW)}
        />
      </div>

      {/* Unidentified visits notice (only when applicable) */}
      {data.unidentifiedCustomerTransactions > 0 && (
        <div className="bg-neutral-50 dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-300">
          <p>
            Customer profiles are matched by phone number.{' '}
            <strong className="text-[#0A0A0A] dark:text-[#FAFAFA]">
              {data.unidentifiedCustomerTransactions.toLocaleString()}
            </strong>{' '}
            walk-in transactions without a phone number are kept separate from customer profiles.
          </p>
          <button
            type="button"
            onClick={() =>
              onDrillDown({
                title: 'Walk-in / Unidentified Transactions',
                subtitle: 'Salon transactions recorded without a customer phone number',
                formulaNote: 'Unidentified Transactions',
                ledger: 'income',
                incomeRecords: unidentifiedCustomerRecords,
                sectionHLink: {
                  tab: 'income',
                  originLabel: 'Unidentified Transactions',
                },
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-white shrink-0 cursor-pointer"
          >
            <span>Inspect transactions</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Customer Activity Trend + Customer Type Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              New vs Repeat Customer Trend
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Customer visit volume across the selected period
            </p>
          </div>

          {data.activityTrend.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              No customer records found in this date range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.activityTrend}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                    tickLine={false}
                    axisLine={{ stroke: chartTheme.axisStroke }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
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
                    dataKey="returningVisits"
                    name="Repeat Customers"
                    stackId="visits"
                    fill={chartTheme.primaryGold}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const point = (barData as { payload?: { key: string; label: string } })
                        ?.payload;
                      if (!point) return;
                      onDrillDown({
                        title: `Repeat Customer Visits — ${point.label}`,
                        subtitle: `Repeat customer visits in ${point.key}`,
                        formulaNote: 'Repeat Customer Visits',
                        ledger: 'income',
                        incomeRecords: repeatCustomerRecords.filter((r) =>
                          matchesDateBucketKey(r.datePaymentReceived, point.key)
                        ),
                        sectionHLink: {
                          tab: 'income',
                          search: point.key,
                          originLabel: `Repeat Customers (${point.label})`,
                        },
                      });
                    }}
                  />
                  <Bar
                    dataKey="newVisits"
                    name="New Customers"
                    stackId="visits"
                    fill={chartTheme.secondarySeries}
                    radius={[3, 3, 0, 0]}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const point = (barData as { payload?: { key: string; label: string } })
                        ?.payload;
                      if (!point) return;
                      onDrillDown({
                        title: `New Customer Visits — ${point.label}`,
                        subtitle: `New customer visits in ${point.key}`,
                        formulaNote: 'New Customer Visits',
                        ledger: 'income',
                        incomeRecords: newCustomerRecords.filter((r) =>
                          matchesDateBucketKey(r.datePaymentReceived, point.key)
                        ),
                        sectionHLink: {
                          tab: 'income',
                          search: point.key,
                          originLabel: `New Customers (${point.label})`,
                        },
                      });
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Customer Type Split
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Share of new vs repeat customer visits
            </p>
          </div>

          {totalTypedVisits === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              Data not available for this period.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.newVsReturningSeries}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                      strokeWidth={0}
                      className="cursor-pointer"
                      onClick={(pieData) => {
                        const payload = (pieData as { payload?: NamedCountPoint })?.payload;
                        if (payload) drillIntoCustomerType(payload.name);
                      }}
                    >
                      {data.newVsReturningSeries.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={chartTheme.seriesPalette[idx % chartTheme.seriesPalette.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => [
                        `${Number(val).toLocaleString()} records`,
                        'Count',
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
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2 space-y-1">
                {data.newVsReturningSeries.map((item, idx) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => drillIntoCustomerType(item.name)}
                    className="group w-full px-2 py-1.5 -mx-2 rounded hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 flex items-center justify-between text-xs cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200 group-hover:text-[#8A690E] dark:group-hover:text-[#E5C158] font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            chartTheme.seriesPalette[idx % chartTheme.seriesPalette.length],
                        }}
                      />
                      {item.name}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA]">
                      <span>
                        {item.count.toLocaleString()} ({item.sharePercent.toFixed(1)}%)
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-neutral-300 dark:text-neutral-600 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37]" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Observed Visit Frequency + Service Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Visit Frequency Distribution
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Identified customers grouped by visit count in this period
            </p>
          </div>

          {data.totalUniqueCustomersByPhone === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              Data not available for this period.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.frequencyDistribution}
                    margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: chartTheme.tickStrongFill }}
                      tickLine={false}
                      axisLine={{ stroke: chartTheme.axisStroke }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [
                        `${Number(val).toLocaleString()} customers`,
                        'Customers',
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
                    <Bar
                      dataKey="count"
                      fill={chartTheme.secondarySeries}
                      radius={[4, 4, 0, 0]}
                      barSize={36}
                      className="cursor-pointer"
                      onClick={(barData) => {
                        const payload = (barData as { payload?: NamedCountPoint })?.payload;
                        if (payload) drillIntoFrequencyBucket(payload.name);
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2 divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {data.frequencyDistribution.map((bucket) => (
                  <button
                    key={bucket.name}
                    type="button"
                    onClick={() => drillIntoFrequencyBucket(bucket.name)}
                    className="group w-full py-2 px-1.5 -mx-1.5 rounded hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 flex items-center justify-between text-xs cursor-pointer transition-colors"
                  >
                    <span className="font-medium text-neutral-700 dark:text-neutral-200 group-hover:text-[#8A690E] dark:group-hover:text-[#E5C158]">
                      {bucket.name}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA]">
                      <span>
                        {bucket.count.toLocaleString()} customers · {bucket.sharePercent.toFixed(1)}%
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-neutral-300 dark:text-neutral-600 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37]" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Services &amp; Products Purchased by Customers
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Service uptake across identified customer visits · Click any row to inspect records
            </p>
          </div>
          {data.serviceIndicatorsAmongCustomers.every((s) => s.count === 0) ? (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Data not available for this date range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-5">Service / Product</th>
                    <th className="py-2.5 px-5 text-right">Records</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                  {data.serviceIndicatorsAmongCustomers.map((row) => (
                    <tr
                      key={row.name}
                      onClick={() => drillIntoServiceIndicator(row.name)}
                      className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-5 font-medium text-neutral-800 dark:text-neutral-200">
                        <span className="inline-flex items-center gap-1">
                          <span>{row.name}</span>
                          <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                        </span>
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {row.count.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Customer Directory */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Top Customers Directory
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Top 20 customers by total spend and visit frequency · Click any row to inspect history
          </p>
        </div>

        {data.topCustomers.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Data not available — no customer transactions recorded in this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-5">Phone Number</th>
                  <th className="py-2.5 px-4">Customer Name</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Visits</th>
                  <th className="py-2.5 px-4 text-right">Total Spend</th>
                  <th className="py-2.5 px-5 text-right">Latest Visit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                {data.topCustomers.slice(0, 20).map((cust) => {
                  const displayName = cust.customerName || 'Unnamed Customer';
                  return (
                    <tr
                      key={cust.customerPhoneKey}
                      onClick={() =>
                        onDrillDown({
                          title: `Customer History: ${cust.customerPhone}${
                            cust.customerName ? ` (${cust.customerName})` : ''
                          }`,
                          subtitle: `${cust.visits} recorded visits in this period`,
                          formulaNote: 'Customer History',
                          ledger: 'income',
                          incomeRecords: identifiedCustomerRecords.filter(
                            (r) =>
                              normalizeCustomerPhoneKey(r.customerPhone) === cust.customerPhoneKey
                          ),
                          sectionHLink: {
                            tab: 'income',
                            search: cust.customerName || cust.customerPhone,
                            originLabel: `Customer: ${cust.customerPhone}`,
                          },
                        })
                      }
                      className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-5 font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <span>{cust.customerPhone}</span>
                          <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-neutral-700 dark:text-neutral-200 whitespace-nowrap">
                        {displayName}
                      </td>
                      <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                        {cust.latestCustomerType}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                        {cust.visits.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap">
                        {formatRwf(cust.totalSpendRwf)}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                        {cust.lastVisitDate
                          ? formatShortDate(cust.lastVisitDate)
                          : 'Data not available'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
