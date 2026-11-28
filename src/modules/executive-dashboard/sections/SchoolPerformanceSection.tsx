import React from 'react';
import { ArrowUpRight, Info } from 'lucide-react';
import { CANONICAL_VALUES, equalsCanonical } from '../../bi-data/dataDictionary';
import { formatRwf, formatShortDate } from '../../bi-data/dateFilterUtils';
import type { IncomeRecord } from '../../bi-data/types';
import type { SchoolPerformanceData } from '../../kpi-engine/types';
import {
  ExecutiveKpiCard,
  FinancialBreakdownBarCard,
  FinancialDonutCard,
} from '../components/BiChartPrimitives';
import { matchesNormalizedBucket, type DrillDownHandler } from '../drillDownTypes';

interface SchoolPerformanceSectionProps {
  data: SchoolPerformanceData;
  incomeRecords: IncomeRecord[];
  onDrillDown: DrillDownHandler;
}

export function SchoolPerformanceSection({
  data,
  incomeRecords,
  onDrillDown,
}: SchoolPerformanceSectionProps) {
  const schoolWorkRecords = incomeRecords.filter((r) =>
    equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL)
  );
  const namedSchoolRecords = schoolWorkRecords.filter((r) => r.studentName.length > 0);

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <ExecutiveKpiCard
          label="School Income"
          value={formatRwf(data.schoolIncomeRwf)}
          subtext="Total academy tuition & fee revenue"
          tone="positive"
          onInspect={() =>
            onDrillDown({
              title: 'School Work Transactions',
              subtitle: 'All academy tuition and fee transactions in this period',
              formulaNote: 'School Income',
              ledger: 'income',
              incomeRecords: schoolWorkRecords,
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                originLabel: 'School Work Income',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="School Transactions"
          value={data.totalSchoolTransactions.toLocaleString()}
          subtext={`${data.recordsWithStudentName.toLocaleString()} named · ${data.recordsWithoutStudentName.toLocaleString()} unnamed`}
          onInspect={() =>
            onDrillDown({
              title: 'School Work Transactions',
              subtitle: 'All academy payment records in this period',
              formulaNote: 'School Work Transactions',
              ledger: 'income',
              incomeRecords: schoolWorkRecords,
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                originLabel: 'School Work Transactions',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Active Named Students"
          value={data.distinctNamedStudents.toLocaleString()}
          subtext="Students with recorded payments in period"
          onInspect={() =>
            onDrillDown({
              title: 'Named Student Payment Records',
              subtitle: 'Academy transactions linked to a student name',
              formulaNote: 'Named Students',
              ledger: 'income',
              incomeRecords: namedSchoolRecords,
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                originLabel: 'Named Students',
              },
            })
          }
        />
        <ExecutiveKpiCard
          label="Average School Payment"
          value={
            data.averageSchoolPaymentRwf !== null
              ? formatRwf(data.averageSchoolPaymentRwf)
              : 'Data not available'
          }
          subtext="Average payment across academy receipts"
          onInspect={() =>
            onDrillDown({
              title: 'School Work Receipts with Recorded Amount',
              subtitle: 'School transactions included in average calculation',
              formulaNote: 'Average School Payment',
              ledger: 'income',
              incomeRecords: schoolWorkRecords.filter((r) => r.amountReceivedRwf !== null),
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                originLabel: 'Average School Payment',
              },
            })
          }
        />
      </div>

      {/* Scope Notice */}
      <div className="bg-neutral-50 dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg px-4 py-3 flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-300">
        <Info className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0 mt-0.5" />
        <div>
          <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">Academy Scope:</span>{' '}
          Student attendance, exam scores, and academic progression are not recorded in payment
          logs.
          {data.recordsWithoutStudentName > 0 &&
            ` ${data.recordsWithoutStudentName.toLocaleString()} transaction${
              data.recordsWithoutStudentName === 1 ? '' : 's'
            } without a student name are still included in total school revenue.`}
        </div>
      </div>

      {/* Payment Method & Payment Type for School Work */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <FinancialDonutCard
          title="School Income by Payment Method"
          subtitle="Tuition and fee collections by payment channel"
          items={data.byPaymentMethod}
          emptyLabel="No school payment records in this date range."
          onSelectCategory={(item) =>
            onDrillDown({
              title: `School Income — ${item.name}`,
              subtitle: `School payments collected via ${item.name}`,
              formulaNote: 'School Income by Payment Method',
              ledger: 'income',
              incomeRecords: schoolWorkRecords.filter((r) =>
                matchesNormalizedBucket(r.paymentMethod, item.name)
              ),
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                paymentMethod: item.name,
                originLabel: `School Payment Method: ${item.name}`,
              },
            })
          }
        />
        <FinancialBreakdownBarCard
          title="School Income by Payment Type"
          subtitle="Full tuition, deposits, installments, and balances"
          items={data.byPaymentType}
          emptyLabel="No school payment type records in this date range."
          barColor="#0A0A0A"
          onSelectCategory={(item) =>
            onDrillDown({
              title: `School Income — ${item.name}`,
              subtitle: `School payments classified as ${item.name}`,
              formulaNote: 'School Income by Payment Type',
              ledger: 'income',
              incomeRecords: schoolWorkRecords.filter((r) =>
                matchesNormalizedBucket(r.paymentType, item.name)
              ),
              sectionHLink: {
                tab: 'income',
                category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                search: item.name === 'Unspecified' ? '' : item.name,
                originLabel: `School Payment Type: ${item.name}`,
              },
            })
          }
        />
      </div>

      {/* Student Activity & Fee Ledger */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Student Payment Ledger
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Fee collections by student · Click any row to inspect payment receipts
          </p>
        </div>

        {data.studentRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Data not available — no named student payments recorded in this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-5">Student Name</th>
                  <th className="py-2.5 px-4 text-right">Payments</th>
                  <th className="py-2.5 px-4 text-right">Amount Received</th>
                  <th className="py-2.5 px-4">Latest Payment</th>
                  <th className="py-2.5 px-5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                {data.studentRecords.map((st) => (
                  <tr
                    key={st.studentName}
                    onClick={() =>
                      onDrillDown({
                        title: `Student Fee Receipts: ${st.studentName}`,
                        subtitle: `Academy payments recorded for ${st.studentName}`,
                        formulaNote: 'Student Fee Receipts',
                        ledger: 'income',
                        incomeRecords: namedSchoolRecords.filter((r) =>
                          matchesNormalizedBucket(r.studentName, st.studentName)
                        ),
                        sectionHLink: {
                          tab: 'income',
                          category: CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL,
                          search: st.studentName,
                          originLabel: `Student: ${st.studentName}`,
                        },
                      })
                    }
                    className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-5 font-medium text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <span>{st.studentName}</span>
                        <ArrowUpRight className="w-3 h-3 text-[#C9A227] dark:text-[#D4AF37]" />
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                      {st.recordedPayments.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap">
                      {formatRwf(st.totalPaidRwf)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                      {st.latestDate ? formatShortDate(st.latestDate) : 'Data not available'}
                    </td>
                    <td className="py-2.5 px-5 text-neutral-600 dark:text-neutral-300 max-w-xs truncate">
                      {st.latestNote || '—'}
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
