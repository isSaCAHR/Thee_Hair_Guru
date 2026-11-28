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
import { CANONICAL_VALUES, equalsCanonical } from '../../bi-data/dataDictionary';
import { formatRwf } from '../../bi-data/dateFilterUtils';
import type { IncomeRecord } from '../../bi-data/types';
import type { SalonPerformanceData } from '../../kpi-engine/types';
import { useTheme } from '../../theme/ThemeContext';
import { ExecutiveKpiCard } from '../components/BiChartPrimitives';
import { matchesNormalizedBucket, type DrillDownHandler } from '../drillDownTypes';

interface SalonPerformanceSectionProps {
  data: SalonPerformanceData;
  incomeRecords: IncomeRecord[];
  onDrillDown: DrillDownHandler;
}

export function SalonPerformanceSection({
  data,
  incomeRecords,
  onDrillDown,
}: SalonPerformanceSectionProps) {
  const { chartTheme } = useTheme();
  const salonWorkRecords = incomeRecords.filter((r) =>
    equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON)
  );

  const drillIntoIndicator = (indicatorLabel: string) => {
    const matching = incomeRecords.filter((r) => {
      if (indicatorLabel === 'Hair Braiding') return r.hasHairBraiding;
      if (indicatorLabel === 'Hair Washing Only') return r.hasHairWashingOnly;
      if (indicatorLabel === 'Hair Treatment or Relaxing') return r.hasHairTreatmentOrRelaxing;
      if (indicatorLabel === 'Hair Products Sale') return r.hasHairProductsSale;
      if (indicatorLabel === 'Hair Accessories Sale') return r.hasHairAccessoriesSale;
      return r.hasOtherSalonService;
    });
    onDrillDown({
      title: `Salon Activity: ${indicatorLabel}`,
      subtitle: `Transactions including ${indicatorLabel}`,
      formulaNote: 'Salon Service & Product Breakdown',
      ledger: 'income',
      incomeRecords: matching,
      sectionHLink: {
        tab: 'income',
        originLabel: `Service: ${indicatorLabel}`,
      },
    });
  };

  const drillIntoLocation = (location: string) => {
    const matching = incomeRecords.filter(
      (r) => r.serviceLocation.length > 0 && matchesNormalizedBucket(r.serviceLocation, location)
    );
    onDrillDown({
      title: `Service Location: ${location}`,
      subtitle: `Transactions performed ${location.toLowerCase()}`,
      formulaNote: 'Service Location Breakdown',
      ledger: 'income',
      incomeRecords: matching,
      sectionHLink: {
        tab: 'income',
        originLabel: `Service Location: ${location}`,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Salon Income + Service KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <ExecutiveKpiCard
          label="Salon Income"
          value={formatRwf(data.salonIncomeRwf)}
          subtext={`${data.salonWorkTransactionCount.toLocaleString()} salon transactions`}
          tone="positive"
          onInspect={() =>
            onDrillDown({
              title: 'Salon Work Transactions',
              subtitle: 'All salon service and retail transactions in this period',
              formulaNote: 'Salon Income',
              ledger: 'income',
              incomeRecords: salonWorkRecords,
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON,
                originLabel: 'Salon Work Income',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Hair Braiding"
          value={data.hairBraidingCount.toLocaleString()}
          subtext="Braiding services recorded"
          onInspect={() => drillIntoIndicator('Hair Braiding')}
        />
        <ExecutiveKpiCard
          label="Hair Washing Only"
          value={data.hairWashingCount.toLocaleString()}
          subtext="Wash-only services recorded"
          onInspect={() => drillIntoIndicator('Hair Washing Only')}
        />
        <ExecutiveKpiCard
          label="Hair Treatment / Relaxing"
          value={data.hairTreatmentCount.toLocaleString()}
          subtext="Treatment & relaxing services"
          onInspect={() => drillIntoIndicator('Hair Treatment or Relaxing')}
        />
        <ExecutiveKpiCard
          label="Hair Products Sale"
          value={data.hairProductsSaleCount.toLocaleString()}
          subtext="Retail product sales"
          onInspect={() => drillIntoIndicator('Hair Products Sale')}
        />
        <ExecutiveKpiCard
          label="Hair Accessories Sale"
          value={data.hairAccessoriesSaleCount.toLocaleString()}
          subtext="Retail accessory sales"
          onInspect={() => drillIntoIndicator('Hair Accessories Sale')}
        />
        <ExecutiveKpiCard
          label="Other Salon Service"
          value={data.otherSalonServiceCount.toLocaleString()}
          subtext="Additional salon services"
          onInspect={() => drillIntoIndicator('Other Salon Service')}
        />
        <ExecutiveKpiCard
          label="Braiding Styles"
          value={data.braidingStyles.length.toLocaleString()}
          subtext="Distinct styles performed"
          onInspect={() =>
            onDrillDown({
              title: 'Braiding Style Transactions',
              subtitle: 'Salon transactions with a specified braiding style',
              formulaNote: 'Braiding Styles',
              ledger: 'income',
              incomeRecords: incomeRecords.filter((r) => r.hairstyleOrBraidType.length > 0),
              sectionHLink: {
                tab: 'income',
                originLabel: 'Braiding Styles',
              },
            })
          }
        />
      </div>

      {/* Service Volume Chart + Service Location Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Service &amp; Product Volume
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Volume across individual salon services and product categories · Click any bar to
              inspect
            </p>
          </div>

          {data.serviceIndicatorCounts.every((x) => x.count === 0) ? (
            <div className="h-56 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              Data not available — no service indicators recorded in this period.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.serviceIndicatorCounts}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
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
                    dataKey="indicatorLabel"
                    width={150}
                    tick={{ fontSize: 11, fill: chartTheme.tickStrongFill }}
                    tickLine={false}
                    axisLine={false}
                  />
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
                  <Bar
                    dataKey="count"
                    fill={chartTheme.primaryGold}
                    radius={[0, 4, 4, 0]}
                    barSize={20}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const payload = (barData as { payload?: { indicatorLabel: string } })
                        ?.payload;
                      if (payload) drillIntoIndicator(payload.indicatorLabel);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Service Location Distribution
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              In-salon appointments vs home visits · Click to inspect
            </p>
          </div>

          {data.serviceLocationBreakdown.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-md px-4 text-center">
              Data not available — no service location records in this period.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.serviceLocationBreakdown}
                      dataKey="count"
                      nameKey="location"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                      strokeWidth={0}
                      className="cursor-pointer"
                      onClick={(pieData) => {
                        const payload = (pieData as { payload?: { location: string } })?.payload;
                        if (payload) drillIntoLocation(payload.location);
                      }}
                    >
                      {data.serviceLocationBreakdown.map((entry, idx) => (
                        <Cell
                          key={entry.location}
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

              <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2 divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {data.serviceLocationBreakdown.map((loc, idx) => (
                  <button
                    key={loc.location}
                    type="button"
                    onClick={() => drillIntoLocation(loc.location)}
                    className="group w-full py-2.5 px-1.5 -mx-1.5 rounded hover:bg-[#FBF8EE]/70 dark:hover:bg-[#D4AF37]/10 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors"
                  >
                    <div>
                      <span className="flex items-center gap-2 font-medium text-neutral-800 dark:text-neutral-200 group-hover:text-[#8A690E] dark:group-hover:text-[#E5C158]">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{
                            backgroundColor:
                              chartTheme.seriesPalette[idx % chartTheme.seriesPalette.length],
                          }}
                        />
                        {loc.location}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums pl-4.5">
                        {loc.count.toLocaleString()} records ({loc.shareCountPercent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="text-right flex items-center gap-1.5">
                      <div>
                        <span className="font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA] block">
                          {formatRwf(loc.amountRwf)}
                        </span>
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                          {loc.shareIncomePercent.toFixed(1)}% of income
                        </span>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-[#C9A227] dark:group-hover:text-[#D4AF37] shrink-0" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Braiding Styles + Product/Accessory Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Braiding Styles
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Volume and revenue by hairstyle · Click any style to inspect transactions
            </p>
          </div>
          {data.braidingStyles.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Data not available — no braiding style entries recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-5">Style</th>
                    <th className="py-2.5 px-4 text-right">Records</th>
                    <th className="py-2.5 px-5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                  {data.braidingStyles.map((row) => (
                    <tr
                      key={row.styleName}
                      onClick={() =>
                        onDrillDown({
                          title: `Braiding Style: ${row.styleName}`,
                          subtitle: `Transactions for ${row.styleName}`,
                          formulaNote: 'Braiding Style',
                          ledger: 'income',
                          incomeRecords: incomeRecords.filter(
                            (r) =>
                              r.hairstyleOrBraidType.length > 0 &&
                              matchesNormalizedBucket(r.hairstyleOrBraidType, row.styleName)
                          ),
                          sectionHLink: {
                            tab: 'income',
                            search: row.styleName,
                            originLabel: `Braiding Style: ${row.styleName}`,
                          },
                        })
                      }
                      className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-5 font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                        <span className="inline-flex items-center gap-1">
                          <span>{row.styleName}</span>
                          <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                        {row.count.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap">
                        {formatRwf(row.amountRwf)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Product &amp; Accessory Sales
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Retail items sold by quantity and revenue · Click any row to inspect sales
            </p>
          </div>
          {data.productSales.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Data not available — no product sales recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-5">Product / Accessory</th>
                    <th className="py-2.5 px-3 text-right">Records</th>
                    <th className="py-2.5 px-3 text-right">Qty Sold</th>
                    <th className="py-2.5 px-5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                  {data.productSales.map((row) => (
                    <tr
                      key={row.productName}
                      onClick={() =>
                        onDrillDown({
                          title: `Product Sales: ${row.productName}`,
                          subtitle: `Transactions for ${row.productName}`,
                          formulaNote: 'Product Sales',
                          ledger: 'income',
                          incomeRecords: incomeRecords.filter(
                            (r) =>
                              r.productAccessoryName.length > 0 &&
                              matchesNormalizedBucket(r.productAccessoryName, row.productName)
                          ),
                          sectionHLink: {
                            tab: 'income',
                            search: row.productName,
                            originLabel: `Product: ${row.productName}`,
                          },
                        })
                      }
                      className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-5 font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                        <span className="inline-flex items-center gap-1">
                          <span>{row.productName}</span>
                          <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-200">
                        {row.transactions.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {row.totalQuantitySold !== null
                          ? row.totalQuantitySold.toLocaleString()
                          : 'Data not available'}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap">
                        {formatRwf(row.amountRwf)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
