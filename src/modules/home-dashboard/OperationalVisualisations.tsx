import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DateRangeFilter, OperationalIncomeRecord } from '../bi-data/types';
import { computeHomeVisualisations } from '../kpi-engine/kpiEngine';
import type { NamedCountPoint } from '../kpi-engine/types';
import { useTheme } from '../theme/ThemeContext';

interface OperationalVisualisationsProps {
  operationalIncomeRecords: readonly OperationalIncomeRecord[];
  dateRange: DateRangeFilter;
  isLoading: boolean;
}

function SplitDonutCard({
  title,
  subtitle,
  data,
  emptyLabel,
}: {
  title: string;
  subtitle: string;
  data: NamedCountPoint[];
  emptyLabel: string;
}) {
  const { isDark, chartTheme } = useTheme();
  const palette = useMemo(
    () => [
      chartTheme.primaryGold,
      chartTheme.secondarySeries,
      chartTheme.tertiarySeries,
      chartTheme.deepGold,
    ],
    [chartTheme]
  );

  const total = data.reduce((sum, item) => sum + item.count, 0);

  return (
    <article className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 flex flex-col justify-between gap-4">
      <div>
        <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">{title}</h3>
        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>
      </div>

      {total === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
          {emptyLabel}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5 h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={68}
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  {data.map((entry, idx) => (
                    <Cell key={entry.name} fill={palette[idx % palette.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) => [
                    `${Number(value).toLocaleString()} records`,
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

          <div className="sm:col-span-7 space-y-3">
            {data.map((item, idx) => (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200 font-medium truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: palette[idx % palette.length] }}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA] font-medium shrink-0">
                    {item.count.toLocaleString()} · {item.sharePercent.toFixed(1)}%
                  </span>
                </div>
                <div
                  className={`h-1.5 rounded-full overflow-hidden ${
                    isDark ? 'bg-neutral-800' : 'bg-neutral-100'
                  }`}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, item.sharePercent)}%`,
                      backgroundColor: palette[idx % palette.length],
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

export function OperationalVisualisations({
  operationalIncomeRecords,
  dateRange,
  isLoading,
}: OperationalVisualisationsProps) {
  const { chartTheme } = useTheme();
  const [trendMode, setTrendMode] = useState<'daily' | 'monthly'>('daily');

  const vis = useMemo(
    () => computeHomeVisualisations(operationalIncomeRecords, dateRange),
    [operationalIncomeRecords, dateRange]
  );

  const activeTrendSeries = trendMode === 'daily' ? vis.dailyTrend : vis.monthlyTrend;

  if (isLoading) {
    return (
      <section className="space-y-3.5">
        <div className="h-5 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="lg:col-span-2 h-72 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg animate-pulse" />
          <div className="h-60 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg animate-pulse" />
          <div className="h-60 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg animate-pulse" />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="operational-visualisations-heading" className="space-y-3.5">
      <div>
        <h2
          id="operational-visualisations-heading"
          className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]"
        >
          Operational Activity
        </h2>
        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
          Trends and activity mix for {dateRange.label}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Daily & Monthly Activity Trends */}
        <article className="lg:col-span-2 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {trendMode === 'daily'
                  ? 'Daily Activity Trend'
                  : `Monthly Activity Trend (Up to 12 Months Ending ${dateRange.endDate})`}
              </h3>
              <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                Salon Work and School Work activity volume
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 dark:bg-[#1B1B1F] rounded-md self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setTrendMode('daily')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  trendMode === 'daily'
                    ? 'bg-white dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FAFAFA] shadow-xs border border-[#C9A227]/45 dark:border-[#D4AF37]/50'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white border border-transparent'
                }`}
              >
                Daily ({dateRange.label})
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('monthly')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  trendMode === 'monthly'
                    ? 'bg-white dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FAFAFA] shadow-xs border border-[#C9A227]/45 dark:border-[#D4AF37]/50'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white border border-transparent'
                }`}
              >
                Monthly Trend
              </button>
            </div>
          </div>

          {activeTrendSeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              No activity records found in this reporting period.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeTrendSeries}
                  margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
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
                  <Area
                    type="monotone"
                    dataKey="salon"
                    name="Salon Work"
                    stackId="1"
                    stroke={chartTheme.primaryGold}
                    fill={chartTheme.primaryGold}
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="school"
                    name="School Work"
                    stackId="1"
                    stroke={chartTheme.secondarySeries}
                    fill={chartTheme.secondarySeries}
                    fillOpacity={chartTheme.secondarySeriesFillOpacity}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* 2. Service & Product Mix */}
        <article className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Service &amp; Product Mix
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Volume across salon services and retail product categories
            </p>
          </div>

          {vis.popularServices.every((s) => s.count === 0) ? (
            <div className="h-44 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              No service or product activity recorded in this period.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={vis.popularServices}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                    tickLine={false}
                    axisLine={{ stroke: chartTheme.axisStroke }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={148}
                    tick={{ fontSize: 11, fill: chartTheme.tickStrongFill }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [
                      `${Number(value).toLocaleString()} records`,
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
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={18}>
                    {vis.popularServices.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={chartTheme.seriesPalette[idx % chartTheme.seriesPalette.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* 3. New vs Repeat Customers */}
        <SplitDonutCard
          title="New vs Repeat Customers"
          subtitle="Customer mix across recorded visits"
          data={vis.newVsReturning}
          emptyLabel="No customer records found in this period."
        />

        {/* 4. In-Salon vs Home Visits */}
        <SplitDonutCard
          title="In-Salon vs Home Visits"
          subtitle="Service delivery by location"
          data={vis.salonVsHome}
          emptyLabel="No service location entries recorded in this period."
        />

        {/* 5. Salon vs School Activity */}
        <SplitDonutCard
          title="Salon vs School Activity"
          subtitle="Operational volume across business divisions"
          data={vis.salonVsSchool}
          emptyLabel="No division activity records found in this period."
        />
      </div>
    </section>
  );
}
