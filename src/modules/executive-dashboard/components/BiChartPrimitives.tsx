import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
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
import { formatRwf, formatRwfCompact } from '../../bi-data/dateFilterUtils';
import type { FinancialBreakdownItem } from '../../kpi-engine/types';
import { useTheme } from '../../theme/ThemeContext';

export const EXECUTIVE_PALETTE = [
  '#C9A227',
  '#0A0A0A',
  '#525252',
  '#9A7418',
  '#A3A3A3',
  '#262626',
  '#DFBE57',
  '#737373',
];

export function ExecutiveKpiCard({
  label,
  value,
  subtext,
  tone = 'neutral',
  onInspect,
  inspectHint = 'Inspect transactions',
}: {
  label: string;
  value: string;
  subtext: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
  onInspect?: () => void;
  inspectHint?: string;
}) {
  const valueToneClass =
    tone === 'positive'
      ? 'text-[#8A690E] dark:text-[#E5C158]'
      : tone === 'negative'
        ? 'text-rose-700 dark:text-rose-400'
        : tone === 'warning'
          ? 'text-[#8A690E] dark:text-[#E5C158]'
          : 'text-[#0A0A0A] dark:text-[#FAFAFA]';

  if (onInspect) {
    return (
      <button
        type="button"
        onClick={onInspect}
        className="group h-full text-left w-full bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] dark:hover:bg-[#1B1B1F] rounded-lg p-4 flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
      >
        <div className="flex items-start justify-between gap-2 w-full">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 leading-snug">
            {label}
          </p>
          <ArrowUpRight
            className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37] transition-colors shrink-0 mt-0.5"
            aria-hidden="true"
          />
        </div>
        <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 w-full">
          <p
            className={`font-mono tabular-nums text-xl sm:text-2xl font-semibold leading-tight break-words ${valueToneClass}`}
          >
            {value}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
            {subtext}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-[#8A690E] dark:text-[#E5C158] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
            {inspectHint}
          </p>
        </div>
      </button>
    );
  }

  return (
    <article className="h-full bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 flex flex-col justify-between">
      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 leading-snug">
        {label}
      </p>
      <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
        <p
          className={`font-mono tabular-nums text-xl sm:text-2xl font-semibold leading-tight break-words ${valueToneClass}`}
        >
          {value}
        </p>
        <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
          {subtext}
        </p>
      </div>
    </article>
  );
}

export function FinancialBreakdownBarCard({
  title,
  subtitle,
  measurement: _measurement,
  items,
  emptyLabel = 'No records in the selected period.',
  maxItems = 8,
  barColor = '#C9A227',
  onSelectCategory,
}: {
  title: string;
  subtitle: string;
  measurement?: string;
  items: FinancialBreakdownItem[];
  emptyLabel?: string;
  maxItems?: number;
  barColor?: string;
  onSelectCategory?: (item: FinancialBreakdownItem) => void;
}) {
  const { isDark, chartTheme } = useTheme();
  const visible = items.slice(0, maxItems);

  const resolvedBarColor =
    barColor === '#0A0A0A' || barColor === '#262626'
      ? chartTheme.secondarySeries
      : barColor === '#C9A227'
        ? chartTheme.primaryGold
        : isDark && barColor === '#525252'
          ? chartTheme.tertiarySeries
          : barColor;

  return (
    <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">{title}</h3>
        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>
      </div>

      {visible.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
          {emptyLabel}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visible}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v: number) => formatRwfCompact(v)}
                  tick={{ fontSize: 11, fill: chartTheme.tickFill }}
                  tickLine={false}
                  axisLine={{ stroke: chartTheme.axisStroke }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={136}
                  tick={{ fontSize: 11, fill: chartTheme.tickStrongFill }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatRwf(Number(value)), 'Amount']}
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
                  dataKey="amountRwf"
                  fill={resolvedBarColor}
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  className={onSelectCategory ? 'cursor-pointer' : undefined}
                  onClick={(barData) => {
                    if (!onSelectCategory) return;
                    const payload = (barData as { payload?: FinancialBreakdownItem })?.payload;
                    if (payload) onSelectCategory(payload);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="border-t border-neutral-100 dark:border-neutral-800 pt-3 divide-y divide-neutral-100 dark:divide-neutral-800/80">
            {visible.map((item) =>
              onSelectCategory ? (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => onSelectCategory(item)}
                  className="group w-full py-2 px-1.5 -mx-1.5 rounded hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 flex items-center justify-between gap-3 text-xs text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-neutral-800 dark:text-neutral-200 group-hover:text-[#8A690E] dark:group-hover:text-[#E5C158] truncate block">
                      {item.name}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                      {item.count.toLocaleString()} txn{item.count === 1 ? '' : 's'} ·{' '}
                      {item.sharePercent.toFixed(1)}%
                    </span>
                  </div>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                      {formatRwf(item.amountRwf)}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37]" />
                  </span>
                </button>
              ) : (
                <div
                  key={item.name}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate block">
                      {item.name}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                      {item.count.toLocaleString()} txn{item.count === 1 ? '' : 's'} ·{' '}
                      {item.sharePercent.toFixed(1)}%
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA] shrink-0">
                    {formatRwf(item.amountRwf)}
                  </span>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function FinancialDonutCard({
  title,
  subtitle,
  measurement: _measurement,
  items,
  emptyLabel = 'No records in the selected period.',
  onSelectCategory,
}: {
  title: string;
  subtitle: string;
  measurement?: string;
  items: FinancialBreakdownItem[];
  emptyLabel?: string;
  onSelectCategory?: (item: FinancialBreakdownItem) => void;
}) {
  const { chartTheme } = useTheme();
  const total = items.reduce((s, item) => s + item.amountRwf, 0);

  return (
    <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">{title}</h3>
        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>
      </div>

      {total <= 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
          {emptyLabel}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items}
                  dataKey="amountRwf"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={2}
                  strokeWidth={0}
                  className={onSelectCategory ? 'cursor-pointer' : undefined}
                  onClick={(pieData) => {
                    if (!onSelectCategory) return;
                    const payload = (pieData as { payload?: FinancialBreakdownItem })?.payload;
                    if (payload) onSelectCategory(payload);
                  }}
                >
                  {items.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={chartTheme.seriesPalette[idx % chartTheme.seriesPalette.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) => [formatRwf(Number(value)), 'Total']}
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

          <div className="sm:col-span-7 space-y-1.5">
            {items.map((item, idx) => {
              const color = chartTheme.seriesPalette[idx % chartTheme.seriesPalette.length];
              return onSelectCategory ? (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => onSelectCategory(item)}
                  className="group w-full text-left px-2 py-1.5 -mx-2 rounded hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 transition-colors cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200 group-hover:text-[#8A690E] dark:group-hover:text-[#E5C158] font-medium truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA] font-medium">
                        {formatRwf(item.amountRwf)}
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-neutral-300 dark:text-neutral-600 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37]" />
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums pl-4.5">
                    <span>{item.count.toLocaleString()} transactions</span>
                    <span>{item.sharePercent.toFixed(1)}%</span>
                  </div>
                </button>
              ) : (
                <div key={item.name} className="space-y-1 py-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200 font-medium truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA] font-medium shrink-0">
                      {formatRwf(item.amountRwf)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    <span>{item.count.toLocaleString()} transactions</span>
                    <span>{item.sharePercent.toFixed(1)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
