import {
  CANONICAL_VALUES,
  cleanDisplayText,
  equalsCanonical,
  INCOME_COLUMNS,
  normalizeCustomerPhoneKey,
  normalizeGroupingKey,
} from '../bi-data/dataDictionary';
import {
  formatMonthLabel,
  formatShortDate,
  getPreviousEquivalentPeriod,
  isDateInRange,
} from '../bi-data/dateFilterUtils';
import type {
  DateRangeFilter,
  ExpenseRecord,
  IncomeRecord,
  OperationalExpenseRecord,
  OperationalIncomeRecord,
} from '../bi-data/types';
import { OPERATIONAL_KPI_REGISTRY } from './operationalKpiRegistry';
import type {
  ActivityTrendPoint,
  CashFlowTrendPoint,
  CustomerIntelligenceData,
  ExecutiveAnalyticsBundle,
  ExpenseInvestigationData,
  FinancialBreakdownItem,
  FinancialOverviewMetrics,
  HomeVisualisationsData,
  IncomeInvestigationData,
  NamedCountPoint,
  OperationalKpiId,
  OperationalKpiReading,
  SalonPerformanceData,
  SchoolPerformanceData,
  StaffAccountabilityData,
} from './types';

function toSharePercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

interface NormalizedFinancialBucket {
  displayLabel: string;
  amountRwf: number;
  count: number;
}

/**
 * Adds a record to a case-insensitive, whitespace-trimmed grouping bucket
 * while preserving clean display text and ignoring blank amounts in sums.
 */
function addNormalizedFinancialBucket(
  map: Map<string, NormalizedFinancialBucket>,
  rawLabel: string,
  amountRwf: number | null,
  skipIfEmptyLabel = false
): void {
  const cleaned = cleanDisplayText(rawLabel);
  if (!cleaned && skipIfEmptyLabel) return;
  const effectiveLabel = cleaned || 'Unspecified';
  const key = normalizeGroupingKey(effectiveLabel);
  const existing = map.get(key);
  const safeAmount = amountRwf ?? 0;

  if (existing) {
    existing.amountRwf += safeAmount;
    existing.count += 1;
  } else {
    map.set(key, {
      displayLabel: effectiveLabel,
      amountRwf: safeAmount,
      count: 1,
    });
  }
}

function finalizeFinancialBreakdown(
  map: Map<string, NormalizedFinancialBucket>,
  denominatorRwf: number
): FinancialBreakdownItem[] {
  return Array.from(map.values())
    .map((bucket) => ({
      name: bucket.displayLabel,
      amountRwf: Math.round(bucket.amountRwf * 100) / 100,
      count: bucket.count,
      sharePercent: toSharePercent(bucket.amountRwf, denominatorRwf),
    }))
    .sort((a, b) => b.amountRwf - a.amountRwf || b.count - a.count);
}

/**
 * Computes all 16 exact non-financial operational KPIs for the Home Dashboard (Section 3):
 * - Applies dateRange independently to `Date Payment Was Received` (Income_Data) and `Date of Expense` (Expesence_Data).
 * - Deduplicates by unique valid `Submission ID`.
 * - Counts all 6 service/product TRUE/FALSE checkboxes independently (never mutually exclusive, never summed for transaction totals).
 */
export function computeOperationalKpiReadings(
  allOperationalIncome: readonly OperationalIncomeRecord[] = [],
  allOperationalExpenses: readonly OperationalExpenseRecord[] = [],
  dateRange?: DateRangeFilter
): Record<OperationalKpiId, OperationalKpiReading> {
  if (!dateRange) {
    const empty = {} as Record<OperationalKpiId, OperationalKpiReading>;
    for (const def of OPERATIONAL_KPI_REGISTRY) {
      empty[def.id] = { id: def.id, status: 'awaiting_data_source', value: null };
    }
    return empty;
  }

  // Filter strictly by Date Payment Was Received (records with blank/null date excluded from date-filtered view)
  const incomeInRange = allOperationalIncome.filter(
    (rec) => rec.date !== null && isDateInRange(rec.date, dateRange.startDate, dateRange.endDate)
  );

  // Filter strictly by Date of Expense
  const expenseInRange = allOperationalExpenses.filter(
    (rec) => rec.date !== null && isDateInRange(rec.date, dateRange.startDate, dateRange.endDate)
  );

  // Unique valid Submission IDs in Income_Data, Expesence_Data, and combined across both worksheets
  const uniqueIncomeIds = new Set<string>();
  const uniqueExpenseIds = new Set<string>();
  const combinedUniqueIds = new Set<string>();

  for (const r of incomeInRange) {
    const k = normalizeGroupingKey(r.submissionId);
    if (k) {
      uniqueIncomeIds.add(k);
      combinedUniqueIds.add(k);
    }
  }
  for (const r of expenseInRange) {
    const k = normalizeGroupingKey(r.submissionId);
    if (k) {
      uniqueExpenseIds.add(k);
      combinedUniqueIds.add(k);
    }
  }

  const counts: Record<OperationalKpiId, number> = {
    // 1. Total Transactions: unique valid Submission IDs from both worksheets
    total_transactions: combinedUniqueIds.size,
    // 2. Income Transactions: unique valid Submission IDs in Income_Data
    income_transactions: uniqueIncomeIds.size,
    // 3. Expense Transactions: unique valid Submission IDs in Expesence_Data
    expense_transactions: uniqueExpenseIds.size,
    // 4. New Customers: Customer Type = New Customer
    new_customers: incomeInRange.filter((r) =>
      equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_NEW)
    ).length,
    // 5. Returning Customers: Customer Type = Repeat Customer
    returning_customers: incomeInRange.filter((r) =>
      equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT)
    ).length,
    // 6. Customer Transactions: non-empty Customer Name
    customer_transactions: incomeInRange.filter((r) => r.hasCustomerName).length,
    // 7. Salon Activity: Business Activity = Salon Work
    salon_activity: incomeInRange.filter((r) =>
      equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON)
    ).length,
    // 8. School Activity: Business Activity = School Work
    school_activity: incomeInRange.filter((r) =>
      equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL)
    ).length,
    // 9–14. Independent TRUE/FALSE service indicators (NOT mutually exclusive)
    hair_braiding_activity: incomeInRange.filter((r) => r.hasHairBraiding).length,
    hair_washing_activity: incomeInRange.filter((r) => r.hasHairWashingOnly).length,
    hair_treatment_activity: incomeInRange.filter((r) => r.hasHairTreatmentOrRelaxing).length,
    hair_products_sales_activity: incomeInRange.filter((r) => r.hasHairProductsSale).length,
    hair_accessories_sales_activity: incomeInRange.filter((r) => r.hasHairAccessoriesSale).length,
    other_salon_services: incomeInRange.filter((r) => r.hasOtherSalonService).length,
    // 15. Home Services: Service Location = At the Customer's Home
    home_services: incomeInRange.filter((r) =>
      equalsCanonical(r.serviceLocation, CANONICAL_VALUES.SERVICE_LOCATION_HOME)
    ).length,
    // 16. Salon Services: Service Location = At the Salon
    salon_services: incomeInRange.filter((r) =>
      equalsCanonical(r.serviceLocation, CANONICAL_VALUES.SERVICE_LOCATION_SALON)
    ).length,
  };

  const readings = {} as Record<OperationalKpiId, OperationalKpiReading>;
  for (const def of OPERATIONAL_KPI_REGISTRY) {
    readings[def.id] = {
      id: def.id,
      status: 'ready',
      value: counts[def.id],
    };
  }
  return readings;
}

/**
 * Computes all 5 non-financial operational visualisations for the Home Dashboard
 * using strictly the exact columns of Income_Data (Date Payment Was Received, Business Activity,
 * Customer Type, Service Location, and the 6 independent TRUE/FALSE indicators).
 */
export function computeHomeVisualisations(
  allOperationalIncome: readonly OperationalIncomeRecord[],
  dateRange: DateRangeFilter
): HomeVisualisationsData {
  const filtered = allOperationalIncome.filter(
    (rec) => rec.date !== null && isDateInRange(rec.date, dateRange.startDate, dateRange.endDate)
  );

  // Daily trend inside active range (strictly by Date Payment Was Received)
  const dailyMap = new Map<string, ActivityTrendPoint>();
  for (const rec of filtered) {
    if (!rec.date) continue;
    const isSchool = equalsCanonical(rec.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL);
    const isSalon = equalsCanonical(rec.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON);
    const existing = dailyMap.get(rec.date);
    if (existing) {
      existing.total += 1;
      if (isSchool) existing.school += 1;
      if (isSalon) existing.salon += 1;
    } else {
      dailyMap.set(rec.date, {
        key: rec.date,
        label: rec.date.slice(5),
        total: 1,
        salon: isSalon ? 1 : 0,
        school: isSchool ? 1 : 0,
      });
    }
  }
  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  // Monthly trend: up to 12 months ending at dateRange.endDate
  const endMonthKey = dateRange.endDate.slice(0, 7);
  const monthlyMap = new Map<string, ActivityTrendPoint>();
  for (const rec of allOperationalIncome) {
    if (!rec.date) continue;
    const ym = rec.date.slice(0, 7);
    if (ym > endMonthKey) continue;
    const isSchool = equalsCanonical(rec.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL);
    const isSalon = equalsCanonical(rec.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON);
    const existing = monthlyMap.get(ym);
    if (existing) {
      existing.total += 1;
      if (isSchool) existing.school += 1;
      if (isSalon) existing.salon += 1;
    } else {
      monthlyMap.set(ym, {
        key: ym,
        label: formatMonthLabel(ym),
        total: 1,
        salon: isSalon ? 1 : 0,
        school: isSchool ? 1 : 0,
      });
    }
  }
  const monthlyTrend = Array.from(monthlyMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12);

  // New Customer vs Repeat Customer (strictly Customer Type column)
  const newCount = filtered.filter((r) =>
    equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_NEW)
  ).length;
  const repeatCount = filtered.filter((r) =>
    equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT)
  ).length;
  const typedTotal = newCount + repeatCount;
  const newVsReturning: NamedCountPoint[] = [
    {
      name: 'Repeat Customer',
      count: repeatCount,
      sharePercent: toSharePercent(repeatCount, typedTotal),
    },
    {
      name: 'New Customer',
      count: newCount,
      sharePercent: toSharePercent(newCount, typedTotal),
    },
  ];

  // Independent service & product indicator counts (NOT mutually exclusive)
  const rawIndicators = [
    { name: 'Hair Braiding', count: filtered.filter((r) => r.hasHairBraiding).length },
    { name: 'Hair Washing Only', count: filtered.filter((r) => r.hasHairWashingOnly).length },
    {
      name: 'Hair Treatment or Relaxing',
      count: filtered.filter((r) => r.hasHairTreatmentOrRelaxing).length,
    },
    { name: 'Hair Products Sale', count: filtered.filter((r) => r.hasHairProductsSale).length },
    {
      name: 'Hair Accessories Sale',
      count: filtered.filter((r) => r.hasHairAccessoriesSale).length,
    },
    { name: 'Other Salon Service', count: filtered.filter((r) => r.hasOtherSalonService).length },
  ];
  const indicatorTotalHits = rawIndicators.reduce((s, item) => s + item.count, 0);
  const popularServices: NamedCountPoint[] = rawIndicators
    .map((item) => ({
      name: item.name,
      count: item.count,
      sharePercent: toSharePercent(item.count, indicatorTotalHits),
    }))
    .sort((a, b) => b.count - a.count);

  // At the Salon vs At the Customer's Home (strictly Service Location column)
  const atSalonCount = filtered.filter((r) =>
    equalsCanonical(r.serviceLocation, CANONICAL_VALUES.SERVICE_LOCATION_SALON)
  ).length;
  const atHomeCount = filtered.filter((r) =>
    equalsCanonical(r.serviceLocation, CANONICAL_VALUES.SERVICE_LOCATION_HOME)
  ).length;
  const locTotal = atSalonCount + atHomeCount;
  const salonVsHome: NamedCountPoint[] = [
    {
      name: 'At the Salon',
      count: atSalonCount,
      sharePercent: toSharePercent(atSalonCount, locTotal),
    },
    {
      name: "At the Customer's Home",
      count: atHomeCount,
      sharePercent: toSharePercent(atHomeCount, locTotal),
    },
  ];

  // Salon Work vs School Work (strictly Business Activity column)
  const salonWorkCount = filtered.filter((r) =>
    equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON)
  ).length;
  const schoolWorkCount = filtered.filter((r) =>
    equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL)
  ).length;
  const actTotal = salonWorkCount + schoolWorkCount;
  const salonVsSchool: NamedCountPoint[] = [
    {
      name: 'Salon Work',
      count: salonWorkCount,
      sharePercent: toSharePercent(salonWorkCount, actTotal),
    },
    {
      name: 'School Work',
      count: schoolWorkCount,
      sharePercent: toSharePercent(schoolWorkCount, actTotal),
    },
  ];

  return {
    dailyTrend,
    monthlyTrend,
    newVsReturning,
    popularServices,
    salonVsHome,
    salonVsSchool,
  };
}

/**
 * Master Executive BI Calculation Engine (Sections 4, 5, 6, 7).
 * Every single metric traces strictly to its official worksheet and column header.
 * - Income_Data filtered strictly by `Date Payment Was Received`
 * - Expesence_Data filtered strictly by `Date of Expense`
 * - Blank monetary amounts treated as missing (null), excluded from valid-amount averages
 * - Expense-to-Income Ratio returns `null` when Total Income Received = 0 (displayed as "N/A")
 * - Net Cash Movement = Total Income Received - Total Expenses Paid (NEVER labelled Net Profit)
 */
export function computeExecutiveAnalytics(
  allIncomeRecords: readonly IncomeRecord[],
  allExpenseRecords: readonly ExpenseRecord[],
  dateRange: DateRangeFilter
): ExecutiveAnalyticsBundle {
  // Independent date filtering per Section 7
  const incomeInPeriod = allIncomeRecords.filter(
    (rec) =>
      rec.datePaymentReceived !== null &&
      isDateInRange(rec.datePaymentReceived, dateRange.startDate, dateRange.endDate)
  );

  const expenseInPeriod = allExpenseRecords.filter(
    (rec) =>
      rec.dateOfExpense !== null &&
      isDateInRange(rec.dateOfExpense, dateRange.startDate, dateRange.endDate)
  );

  // Previous equivalent period for Income Growth comparison (strictly Date Payment Was Received)
  const prevPeriod = getPreviousEquivalentPeriod(dateRange);
  const prevIncomeRecords = allIncomeRecords.filter(
    (rec) =>
      rec.datePaymentReceived !== null &&
      isDateInRange(rec.datePaymentReceived, prevPeriod.startDate, prevPeriod.endDate)
  );
  const previousPeriodIncomeRwf = prevIncomeRecords.reduce(
    (sum, r) => sum + (r.amountReceivedRwf ?? 0),
    0
  );

  // ── SECTION 4: FINANCIAL OVERVIEW ──
  const incomeWithAmount = incomeInPeriod.filter((r) => r.amountReceivedRwf !== null);
  const expenseWithAmount = expenseInPeriod.filter((r) => r.amountPaidRwf !== null);

  const totalIncomeRwf = Math.round(
    incomeWithAmount.reduce((sum, r) => sum + (r.amountReceivedRwf ?? 0), 0) * 100
  ) / 100;
  const totalExpensesRwf = Math.round(
    expenseWithAmount.reduce((sum, r) => sum + (r.amountPaidRwf ?? 0), 0) * 100
  ) / 100;
  const netCashMovementRwf = Math.round((totalIncomeRwf - totalExpensesRwf) * 100) / 100;

  const averageIncomeTransactionRwf =
    incomeWithAmount.length > 0 ? Math.round(totalIncomeRwf / incomeWithAmount.length) : null;
  const averageExpenseTransactionRwf =
    expenseWithAmount.length > 0 ? Math.round(totalExpensesRwf / expenseWithAmount.length) : null;

  // Section 4 Rule 6: If income is zero, return null (rendered as "N/A")
  const expenseToIncomeRatioPercent =
    totalIncomeRwf > 0 ? Math.round((totalExpensesRwf / totalIncomeRwf) * 1000) / 10 : null;

  const incomeGrowthPercent =
    previousPeriodIncomeRwf > 0
      ? Math.round(((totalIncomeRwf - previousPeriodIncomeRwf) / previousPeriodIncomeRwf) * 1000) /
        10
      : null;

  const useMonthlyBuckets = prevPeriod.dayCount > 45;
  const cashFlowMap = new Map<string, CashFlowTrendPoint>();

  for (const r of incomeInPeriod) {
    if (!r.datePaymentReceived) continue;
    const bucketKey = useMonthlyBuckets ? r.datePaymentReceived.slice(0, 7) : r.datePaymentReceived;
    const label = useMonthlyBuckets ? formatMonthLabel(bucketKey) : r.datePaymentReceived.slice(5);
    const amt = r.amountReceivedRwf ?? 0;
    const prev = cashFlowMap.get(bucketKey);
    if (prev) {
      prev.incomeRwf += amt;
      prev.incomeCount += 1;
      prev.netCashMovementRwf = prev.incomeRwf - prev.expenseRwf;
    } else {
      cashFlowMap.set(bucketKey, {
        key: bucketKey,
        label,
        incomeRwf: amt,
        expenseRwf: 0,
        netCashMovementRwf: amt,
        incomeCount: 1,
        expenseCount: 0,
      });
    }
  }

  for (const r of expenseInPeriod) {
    if (!r.dateOfExpense) continue;
    const bucketKey = useMonthlyBuckets ? r.dateOfExpense.slice(0, 7) : r.dateOfExpense;
    const label = useMonthlyBuckets ? formatMonthLabel(bucketKey) : r.dateOfExpense.slice(5);
    const amt = r.amountPaidRwf ?? 0;
    const prev = cashFlowMap.get(bucketKey);
    if (prev) {
      prev.expenseRwf += amt;
      prev.expenseCount += 1;
      prev.netCashMovementRwf = prev.incomeRwf - prev.expenseRwf;
    } else {
      cashFlowMap.set(bucketKey, {
        key: bucketKey,
        label,
        incomeRwf: 0,
        expenseRwf: amt,
        netCashMovementRwf: -amt,
        incomeCount: 0,
        expenseCount: 1,
      });
    }
  }

  const cashFlowTrend = Array.from(cashFlowMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  // Income by Business Activity (Salon Work vs School Work)
  const incByActivityMap = new Map<string, NormalizedFinancialBucket>();
  const incByMethodMap = new Map<string, NormalizedFinancialBucket>();
  const incByTypeMap = new Map<string, NormalizedFinancialBucket>();
  const incByRecipientMap = new Map<string, NormalizedFinancialBucket>();
  const incByDateMap = new Map<string, { amountRwf: number; count: number }>();
  const incByCustomerMap = new Map<
    string,
    {
      customerPhoneKey: string;
      customerPhone: string;
      customerName: string;
      customerType: string;
      submissionIds: Set<string>;
      amountRwf: number;
      lastPaymentDate: string;
    }
  >();
  const incByStudentMap = new Map<
    string,
    { studentName: string; payments: number; amountRwf: number; lastPaymentDate: string }
  >();

  for (const r of incomeInPeriod) {
    addNormalizedFinancialBucket(incByActivityMap, r.businessActivity, r.amountReceivedRwf);
    addNormalizedFinancialBucket(incByMethodMap, r.paymentMethod, r.amountReceivedRwf);
    addNormalizedFinancialBucket(incByTypeMap, r.paymentType, r.amountReceivedRwf);
    addNormalizedFinancialBucket(incByRecipientMap, r.whoReceivedPayment, r.amountReceivedRwf);

    if (r.datePaymentReceived) {
      const dt = incByDateMap.get(r.datePaymentReceived);
      const amt = r.amountReceivedRwf ?? 0;
      if (dt) {
        dt.amountRwf += amt;
        dt.count += 1;
      } else {
        incByDateMap.set(r.datePaymentReceived, { amountRwf: amt, count: 1 });
      }
    }

    const phoneKey = normalizeCustomerPhoneKey(r.customerPhone);
    const subKey = r.submissionId ? normalizeGroupingKey(r.submissionId) : '';
    if (phoneKey && subKey) {
      const prev = incByCustomerMap.get(phoneKey);
      const amt = r.amountReceivedRwf ?? 0;
      const dt = r.datePaymentReceived ?? '';
      if (prev) {
        if (!prev.submissionIds.has(subKey)) {
          prev.submissionIds.add(subKey);
          prev.amountRwf += amt;
        }
        if (dt >= prev.lastPaymentDate) {
          prev.lastPaymentDate = dt;
          if (r.customerType) prev.customerType = r.customerType;
          if (r.customerName) prev.customerName = r.customerName;
          if (r.customerPhone) prev.customerPhone = r.customerPhone;
        } else if (!prev.customerName && r.customerName) {
          prev.customerName = r.customerName;
        }
      } else {
        incByCustomerMap.set(phoneKey, {
          customerPhoneKey: phoneKey,
          customerPhone: r.customerPhone,
          customerName: r.customerName,
          customerType: r.customerType || 'Unspecified',
          submissionIds: new Set([subKey]),
          amountRwf: amt,
          lastPaymentDate: dt,
        });
      }
    }

    if (r.studentName) {
      const sKey = normalizeGroupingKey(r.studentName);
      const prev = incByStudentMap.get(sKey);
      const amt = r.amountReceivedRwf ?? 0;
      const dt = r.datePaymentReceived ?? '';
      if (prev) {
        prev.payments += 1;
        prev.amountRwf += amt;
        if (dt > prev.lastPaymentDate) prev.lastPaymentDate = dt;
      } else {
        incByStudentMap.set(sKey, {
          studentName: r.studentName,
          payments: 1,
          amountRwf: amt,
          lastPaymentDate: dt,
        });
      }
    }
  }

  const byActivityBreakdown = finalizeFinancialBreakdown(incByActivityMap, totalIncomeRwf);

  const financialOverview: FinancialOverviewMetrics = {
    totalIncomeRwf,
    totalExpensesRwf,
    netCashMovementRwf,
    averageIncomeTransactionRwf,
    averageExpenseTransactionRwf,
    incomeTransactionCount: incomeInPeriod.length,
    incomeWithValidAmountCount: incomeWithAmount.length,
    expenseTransactionCount: expenseInPeriod.length,
    expenseWithValidAmountCount: expenseWithAmount.length,
    expenseToIncomeRatioPercent,
    previousPeriodIncomeRwf,
    previousPeriodLabel: `${formatShortDate(prevPeriod.startDate)} – ${formatShortDate(prevPeriod.endDate)}`,
    incomeGrowthPercent,
    cashFlowTrend,
    divisionSplit: byActivityBreakdown,
  };

  const incomeInvestigation: IncomeInvestigationData = {
    totalIncomeRwf,
    transactionCount: incomeInPeriod.length,
    validAmountCount: incomeWithAmount.length,
    byActivity: byActivityBreakdown,
    byPaymentMethod: finalizeFinancialBreakdown(incByMethodMap, totalIncomeRwf),
    byPaymentType: finalizeFinancialBreakdown(incByTypeMap, totalIncomeRwf),
    byRecipient: finalizeFinancialBreakdown(incByRecipientMap, totalIncomeRwf),
    byCustomer: Array.from(incByCustomerMap.values())
      .map((c) => ({
        customerPhoneKey: c.customerPhoneKey,
        customerPhone: c.customerPhone,
        customerName: c.customerName,
        customerType: c.customerType,
        transactions: c.submissionIds.size,
        amountRwf: c.amountRwf,
        lastPaymentDate: c.lastPaymentDate,
      }))
      .sort((a, b) => b.amountRwf - a.amountRwf),
    byDate: Array.from(incByDateMap.entries())
      .map(([date, stats]) => ({
        date,
        label: date.slice(5),
        amountRwf: stats.amountRwf,
        count: stats.count,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    byStudent: Array.from(incByStudentMap.values()).sort((a, b) => b.amountRwf - a.amountRwf),
  };

  // ── SECTION 4 (11–18): EXPENSE INVESTIGATION & STAFF ALLOWANCES ──
  const expByTypeMap = new Map<string, NormalizedFinancialBucket>();
  const expByFixedCatMap = new Map<string, NormalizedFinancialBucket>();
  const expByOtherCatMap = new Map<string, NormalizedFinancialBucket>();
  const expByDeptMap = new Map<string, NormalizedFinancialBucket>();
  const expByMethodMap = new Map<string, NormalizedFinancialBucket>();
  const expByPaidByMap = new Map<string, NormalizedFinancialBucket>();
  const expByRecipientMap = new Map<string, NormalizedFinancialBucket>();
  const expByDateMap = new Map<string, { amountRwf: number; count: number }>();

  // Staff Allowances (EXPENSE TYPE? = Staff Allowance)
  const allowanceRecords = expenseInPeriod.filter((r) =>
    equalsCanonical(r.expenseType, CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE)
  );
  const allowanceValidAmount = allowanceRecords.filter((r) => r.amountPaidRwf !== null);
  const allowanceTotalRwf = allowanceValidAmount.reduce((s, r) => s + (r.amountPaidRwf ?? 0), 0);
  const allowanceByPurposeMap = new Map<string, NormalizedFinancialBucket>();
  const allowanceByRecipientMap = new Map<string, NormalizedFinancialBucket>();

  for (const r of allowanceRecords) {
    addNormalizedFinancialBucket(allowanceByPurposeMap, r.allowancePurpose, r.amountPaidRwf);
    addNormalizedFinancialBucket(allowanceByRecipientMap, r.allowanceRecipient, r.amountPaidRwf);
  }

  let fixedTotalRwf = 0;
  let otherCatTotalRwf = 0;

  for (const r of expenseInPeriod) {
    addNormalizedFinancialBucket(expByTypeMap, r.expenseType, r.amountPaidRwf);
    if (r.fixedExpenseCategory) {
      fixedTotalRwf += r.amountPaidRwf ?? 0;
      addNormalizedFinancialBucket(expByFixedCatMap, r.fixedExpenseCategory, r.amountPaidRwf, true);
    }
    if (r.otherExpenseCategory) {
      otherCatTotalRwf += r.amountPaidRwf ?? 0;
      addNormalizedFinancialBucket(expByOtherCatMap, r.otherExpenseCategory, r.amountPaidRwf, true);
    }
    addNormalizedFinancialBucket(expByDeptMap, r.businessDepartment, r.amountPaidRwf);
    addNormalizedFinancialBucket(expByMethodMap, r.paymentMethod, r.amountPaidRwf);
    addNormalizedFinancialBucket(expByPaidByMap, r.paidBy, r.amountPaidRwf);
    addNormalizedFinancialBucket(expByRecipientMap, r.recipient, r.amountPaidRwf);

    if (r.dateOfExpense) {
      const dt = expByDateMap.get(r.dateOfExpense);
      const amt = r.amountPaidRwf ?? 0;
      if (dt) {
        dt.amountRwf += amt;
        dt.count += 1;
      } else {
        expByDateMap.set(r.dateOfExpense, { amountRwf: amt, count: 1 });
      }
    }
  }

  const expenseInvestigation: ExpenseInvestigationData = {
    totalExpensesRwf,
    transactionCount: expenseInPeriod.length,
    validAmountCount: expenseWithAmount.length,
    byType: finalizeFinancialBreakdown(expByTypeMap, totalExpensesRwf),
    byFixedCategory: finalizeFinancialBreakdown(expByFixedCatMap, fixedTotalRwf),
    byOtherCategory: finalizeFinancialBreakdown(expByOtherCatMap, otherCatTotalRwf),
    byDepartment: finalizeFinancialBreakdown(expByDeptMap, totalExpensesRwf),
    byPaymentMethod: finalizeFinancialBreakdown(expByMethodMap, totalExpensesRwf),
    byPaidBy: finalizeFinancialBreakdown(expByPaidByMap, totalExpensesRwf),
    byRecipient: finalizeFinancialBreakdown(expByRecipientMap, totalExpensesRwf),
    staffAllowances: {
      totalAmountRwf: allowanceTotalRwf,
      transactionCount: allowanceRecords.length,
      validAmountCount: allowanceValidAmount.length,
      byPurpose: finalizeFinancialBreakdown(allowanceByPurposeMap, allowanceTotalRwf),
      byRecipient: finalizeFinancialBreakdown(allowanceByRecipientMap, allowanceTotalRwf),
    },
    byDate: Array.from(expByDateMap.entries())
      .map(([date, stats]) => ({
        date,
        label: date.slice(5),
        amountRwf: stats.amountRwf,
        count: stats.count,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };

  // ── CUSTOMER INTELLIGENCE ──
  // Primary identity: normalized Customer Phone Number.
  // Secondary descriptive field: Customer Name.
  // Visit frequency: distinct valid Submission IDs per identified customer.
  // Anonymous / phone-less transactions are NEVER grouped into one customer profile.
  // Customer Classification (Customer Type column) is reported strictly separately from
  // Actual Observed Retention (phone-identified customers with >= 2 distinct valid Submission IDs).
  const newCustomerTransactions = incomeInPeriod.filter((r) =>
    equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_NEW)
  ).length;
  const repeatCustomerTransactions = incomeInPeriod.filter((r) =>
    equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT)
  ).length;
  const typedCustTotal = newCustomerTransactions + repeatCustomerTransactions;

  const custProfileMap = new Map<
    string,
    {
      customerPhoneKey: string;
      customerPhone: string;
      customerName: string;
      visitSubmissionIds: Set<string>;
      latestCustomerType: string;
      totalSpendRwf: number;
      lastVisitDate: string;
    }
  >();

  const custTrendMap = new Map<
    string,
    { key: string; label: string; newVisits: number; returningVisits: number }
  >();

  const identifiedCustomerRecs: IncomeRecord[] = [];
  const identifiedSubmissionIds = new Set<string>();
  let unidentifiedCustomerTransactions = 0;
  let anonymousTransactionsWithoutPhoneOrName = 0;
  let nameOnlyTransactionsWithoutPhone = 0;

  for (const r of incomeInPeriod) {
    const isNew = equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_NEW);
    const isRepeat = equalsCanonical(r.customerType, CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT);
    if ((isNew || isRepeat) && r.datePaymentReceived) {
      const bucketKey = useMonthlyBuckets
        ? r.datePaymentReceived.slice(0, 7)
        : r.datePaymentReceived;
      const bucketLabel = useMonthlyBuckets
        ? formatMonthLabel(bucketKey)
        : r.datePaymentReceived.slice(5);
      const tRow = custTrendMap.get(bucketKey) ?? {
        key: bucketKey,
        label: bucketLabel,
        newVisits: 0,
        returningVisits: 0,
      };
      if (isNew) tRow.newVisits += 1;
      if (isRepeat) tRow.returningVisits += 1;
      custTrendMap.set(bucketKey, tRow);
    }

    const phoneKey = normalizeCustomerPhoneKey(r.customerPhone);
    const subKey = r.submissionId ? normalizeGroupingKey(r.submissionId) : '';
    const isSchoolRow = equalsCanonical(
      r.businessActivity,
      CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL
    );

    if (phoneKey && subKey) {
      identifiedCustomerRecs.push(r);
      identifiedSubmissionIds.add(subKey);

      const amt = r.amountReceivedRwf ?? 0;
      const dt = r.datePaymentReceived ?? '';
      const existing = custProfileMap.get(phoneKey);
      if (existing) {
        if (!existing.visitSubmissionIds.has(subKey)) {
          existing.visitSubmissionIds.add(subKey);
          existing.totalSpendRwf += amt;
        }
        if (dt >= existing.lastVisitDate) {
          existing.lastVisitDate = dt;
          if (r.customerType) existing.latestCustomerType = r.customerType;
          if (r.customerName) existing.customerName = r.customerName;
          if (r.customerPhone) existing.customerPhone = r.customerPhone;
        } else if (!existing.customerName && r.customerName) {
          existing.customerName = r.customerName;
        }
      } else {
        custProfileMap.set(phoneKey, {
          customerPhoneKey: phoneKey,
          customerPhone: r.customerPhone,
          customerName: r.customerName,
          visitSubmissionIds: new Set([subKey]),
          latestCustomerType: r.customerType || 'Unspecified',
          totalSpendRwf: amt,
          lastVisitDate: dt,
        });
      }
    } else if (!isSchoolRow && subKey) {
      // Non-school customer transaction without a valid phone number:
      // count separately and NEVER merge into a single "Anonymous" customer profile.
      unidentifiedCustomerTransactions += 1;
      if (r.customerName.length > 0) {
        nameOnlyTransactionsWithoutPhone += 1;
      } else {
        anonymousTransactionsWithoutPhoneOrName += 1;
      }
    }
  }

  const profiles = Array.from(custProfileMap.values()).map((p) => ({
    customerPhoneKey: p.customerPhoneKey,
    customerPhone: p.customerPhone,
    customerName: p.customerName,
    visits: p.visitSubmissionIds.size,
    latestCustomerType: p.latestCustomerType,
    totalSpendRwf: p.totalSpendRwf,
    lastVisitDate: p.lastVisitDate,
  }));

  const totalUniqueCustomersByPhone = profiles.length;
  const identifiedCustomerTransactions = identifiedSubmissionIds.size;

  let freq1 = 0;
  let freq2to3 = 0;
  let freq4Plus = 0;
  for (const p of profiles) {
    if (p.visits === 1) freq1++;
    else if (p.visits <= 3) freq2to3++;
    else freq4Plus++;
  }

  const observedRepeatCustomersCount = freq2to3 + freq4Plus;
  const observedRetentionRatePercent =
    totalUniqueCustomersByPhone > 0
      ? Math.round((observedRepeatCustomersCount / totalUniqueCustomersByPhone) * 1000) / 10
      : null;

  const custServiceHits = [
    { name: 'Hair Braiding', count: identifiedCustomerRecs.filter((r) => r.hasHairBraiding).length },
    {
      name: 'Hair Washing Only',
      count: identifiedCustomerRecs.filter((r) => r.hasHairWashingOnly).length,
    },
    {
      name: 'Hair Treatment or Relaxing',
      count: identifiedCustomerRecs.filter((r) => r.hasHairTreatmentOrRelaxing).length,
    },
    {
      name: 'Hair Products Sale',
      count: identifiedCustomerRecs.filter((r) => r.hasHairProductsSale).length,
    },
    {
      name: 'Hair Accessories Sale',
      count: identifiedCustomerRecs.filter((r) => r.hasHairAccessoriesSale).length,
    },
    {
      name: 'Other Salon Service',
      count: identifiedCustomerRecs.filter((r) => r.hasOtherSalonService).length,
    },
  ];
  const custHitsTotal = custServiceHits.reduce((s, x) => s + x.count, 0);

  const customerIntelligence: CustomerIntelligenceData = {
    totalUniqueCustomersByPhone,
    identifiedCustomerTransactions,
    unidentifiedCustomerTransactions,
    anonymousTransactionsWithoutPhoneOrName,
    nameOnlyTransactionsWithoutPhone,
    newCustomerTransactions,
    repeatCustomerTransactions,
    recordedRepeatClassificationSharePercent:
      typedCustTotal > 0 ? Math.round((repeatCustomerTransactions / typedCustTotal) * 1000) / 10 : null,
    observedRepeatCustomersCount,
    observedRetentionRatePercent,
    averageVisitsPerIdentifiedCustomer:
      totalUniqueCustomersByPhone > 0
        ? Math.round((identifiedCustomerTransactions / totalUniqueCustomersByPhone) * 10) / 10
        : null,
    newVsReturningSeries: [
      {
        name: 'Repeat Customer',
        count: repeatCustomerTransactions,
        sharePercent: toSharePercent(repeatCustomerTransactions, typedCustTotal),
      },
      {
        name: 'New Customer',
        count: newCustomerTransactions,
        sharePercent: toSharePercent(newCustomerTransactions, typedCustTotal),
      },
    ],
    frequencyDistribution: [
      {
        name: '1 Visit',
        count: freq1,
        sharePercent: toSharePercent(freq1, totalUniqueCustomersByPhone),
      },
      {
        name: '2–3 Visits',
        count: freq2to3,
        sharePercent: toSharePercent(freq2to3, totalUniqueCustomersByPhone),
      },
      {
        name: '4+ Visits',
        count: freq4Plus,
        sharePercent: toSharePercent(freq4Plus, totalUniqueCustomersByPhone),
      },
    ],
    serviceIndicatorsAmongCustomers: custServiceHits
      .map((item) => ({
        name: item.name,
        count: item.count,
        sharePercent: toSharePercent(item.count, custHitsTotal),
      }))
      .sort((a, b) => b.count - a.count),
    activityTrend: Array.from(custTrendMap.values()).sort((a, b) => a.key.localeCompare(b.key)),
    topCustomers: profiles.sort(
      (a, b) =>
        b.visits - a.visits ||
        b.totalSpendRwf - a.totalSpendRwf ||
        a.customerPhoneKey.localeCompare(b.customerPhoneKey)
    ),
  };

  // ── SECTION 5: SALON PERFORMANCE ──
  const salonWorkRecords = incomeInPeriod.filter((r) =>
    equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON)
  );
  const salonIncomeRwf = salonWorkRecords.reduce((s, r) => s + (r.amountReceivedRwf ?? 0), 0);

  // Independent TRUE/FALSE indicator counts across incomeInPeriod
  const hairBraidingCount = incomeInPeriod.filter((r) => r.hasHairBraiding).length;
  const hairWashingCount = incomeInPeriod.filter((r) => r.hasHairWashingOnly).length;
  const hairTreatmentCount = incomeInPeriod.filter((r) => r.hasHairTreatmentOrRelaxing).length;
  const hairProductsSaleCount = incomeInPeriod.filter((r) => r.hasHairProductsSale).length;
  const hairAccessoriesSaleCount = incomeInPeriod.filter((r) => r.hasHairAccessoriesSale).length;
  const otherSalonServiceCount = incomeInPeriod.filter((r) => r.hasOtherSalonService).length;

  // Service Location grouping (strictly Service Location column)
  const locMap = new Map<string, NormalizedFinancialBucket>();
  let locRecordsCount = 0;
  let locIncomeTotal = 0;
  for (const r of incomeInPeriod) {
    if (!r.serviceLocation) continue;
    locRecordsCount++;
    locIncomeTotal += r.amountReceivedRwf ?? 0;
    addNormalizedFinancialBucket(locMap, r.serviceLocation, r.amountReceivedRwf, true);
  }
  const serviceLocationBreakdown = Array.from(locMap.values())
    .map((b) => ({
      location: b.displayLabel,
      count: b.count,
      amountRwf: b.amountRwf,
      shareCountPercent: toSharePercent(b.count, locRecordsCount),
      shareIncomePercent: toSharePercent(b.amountRwf, locIncomeTotal),
    }))
    .sort((a, b) => b.count - a.count);

  // Braiding Styles (strictly Hairstyle or Braid Type column)
  const braidMap = new Map<string, NormalizedFinancialBucket>();
  for (const r of incomeInPeriod) {
    if (!r.hairstyleOrBraidType) continue;
    addNormalizedFinancialBucket(braidMap, r.hairstyleOrBraidType, r.amountReceivedRwf, true);
  }
  const braidingStyles = Array.from(braidMap.values())
    .map((b) => ({
      styleName: b.displayLabel,
      count: b.count,
      amountRwf: b.amountRwf,
    }))
    .sort((a, b) => b.count - a.count || b.amountRwf - a.amountRwf);

  // Product Sales (strictly Product/Accessory Name + Quantity Sold where available)
  const prodMap = new Map<
    string,
    {
      productName: string;
      transactions: number;
      quantitySum: number;
      recordsWithQuantity: number;
      amountRwf: number;
    }
  >();
  for (const r of incomeInPeriod) {
    if (!r.productAccessoryName) continue;
    const key = normalizeGroupingKey(r.productAccessoryName);
    const prev = prodMap.get(key);
    const amt = r.amountReceivedRwf ?? 0;
    if (prev) {
      prev.transactions += 1;
      prev.amountRwf += amt;
      if (r.quantitySold !== null) {
        prev.quantitySum += r.quantitySold;
        prev.recordsWithQuantity += 1;
      }
    } else {
      prodMap.set(key, {
        productName: r.productAccessoryName,
        transactions: 1,
        quantitySum: r.quantitySold ?? 0,
        recordsWithQuantity: r.quantitySold !== null ? 1 : 0,
        amountRwf: amt,
      });
    }
  }
  const productSales = Array.from(prodMap.values())
    .map((p) => ({
      productName: p.productName,
      transactions: p.transactions,
      totalQuantitySold: p.recordsWithQuantity > 0 ? p.quantitySum : null,
      recordsWithQuantity: p.recordsWithQuantity,
      amountRwf: p.amountRwf,
    }))
    .sort((a, b) => (b.totalQuantitySold ?? 0) - (a.totalQuantitySold ?? 0) || b.transactions - a.transactions);

  const salonPerformance: SalonPerformanceData = {
    salonWorkTransactionCount: salonWorkRecords.length,
    salonIncomeRwf,
    serviceIndicatorCounts: [
      {
        indicatorLabel: 'Hair Braiding',
        columnName: INCOME_COLUMNS.IND_HAIR_BRAIDING,
        count: hairBraidingCount,
      },
      {
        indicatorLabel: 'Hair Washing Only',
        columnName: INCOME_COLUMNS.IND_HAIR_WASHING,
        count: hairWashingCount,
      },
      {
        indicatorLabel: 'Hair Treatment or Relaxing',
        columnName: INCOME_COLUMNS.IND_HAIR_TREATMENT,
        count: hairTreatmentCount,
      },
      {
        indicatorLabel: 'Hair Products Sale',
        columnName: INCOME_COLUMNS.IND_HAIR_PRODUCTS,
        count: hairProductsSaleCount,
      },
      {
        indicatorLabel: 'Hair Accessories Sale',
        columnName: INCOME_COLUMNS.IND_HAIR_ACCESSORIES,
        count: hairAccessoriesSaleCount,
      },
      {
        indicatorLabel: 'Other Salon Service',
        columnName: INCOME_COLUMNS.IND_OTHER_SALON,
        count: otherSalonServiceCount,
      },
    ].sort((a, b) => b.count - a.count),
    hairBraidingCount,
    hairWashingCount,
    hairTreatmentCount,
    hairProductsSaleCount,
    hairAccessoriesSaleCount,
    otherSalonServiceCount,
    serviceLocationBreakdown,
    braidingStyles,
    productSales,
  };

  // ── SECTION 5: SCHOOL PERFORMANCE (strictly Business Activity = School Work + Student Name) ──
  const schoolWorkRecords = incomeInPeriod.filter((r) =>
    equalsCanonical(r.businessActivity, CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL)
  );
  const schoolWithAmount = schoolWorkRecords.filter((r) => r.amountReceivedRwf !== null);
  const schoolIncomeRwf = schoolWithAmount.reduce((s, r) => s + (r.amountReceivedRwf ?? 0), 0);

  const schoolMethodMap = new Map<string, NormalizedFinancialBucket>();
  const schoolTypeMap = new Map<string, NormalizedFinancialBucket>();
  const studentMap = new Map<
    string,
    {
      studentName: string;
      recordedPayments: number;
      totalPaidRwf: number;
      latestDate: string;
      latestNote: string;
    }
  >();

  let recordsWithStudentName = 0;
  let recordsWithoutStudentName = 0;

  for (const r of schoolWorkRecords) {
    addNormalizedFinancialBucket(schoolMethodMap, r.paymentMethod, r.amountReceivedRwf);
    addNormalizedFinancialBucket(schoolTypeMap, r.paymentType, r.amountReceivedRwf);

    if (r.studentName) {
      recordsWithStudentName++;
      const sKey = normalizeGroupingKey(r.studentName);
      const amt = r.amountReceivedRwf ?? 0;
      const dt = r.datePaymentReceived ?? '';
      const prev = studentMap.get(sKey);
      if (prev) {
        prev.recordedPayments += 1;
        prev.totalPaidRwf += amt;
        if (dt >= prev.latestDate) {
          prev.latestDate = dt;
          if (r.additionalNotes) prev.latestNote = r.additionalNotes;
        }
      } else {
        studentMap.set(sKey, {
          studentName: r.studentName,
          recordedPayments: 1,
          totalPaidRwf: amt,
          latestDate: dt,
          latestNote: r.additionalNotes || '',
        });
      }
    } else {
      recordsWithoutStudentName++;
    }
  }

  const schoolPerformance: SchoolPerformanceData = {
    totalSchoolTransactions: schoolWorkRecords.length,
    schoolIncomeRwf,
    averageSchoolPaymentRwf:
      schoolWithAmount.length > 0 ? Math.round(schoolIncomeRwf / schoolWithAmount.length) : null,
    distinctNamedStudents: studentMap.size,
    recordsWithStudentName,
    recordsWithoutStudentName,
    byPaymentMethod: finalizeFinancialBreakdown(schoolMethodMap, schoolIncomeRwf),
    byPaymentType: finalizeFinancialBreakdown(schoolTypeMap, schoolIncomeRwf),
    studentRecords: Array.from(studentMap.values()).sort(
      (a, b) => b.totalPaidRwf - a.totalPaidRwf
    ),
  };

  // ── STAFF ACCOUNTABILITY ──
  // Three strictly separate attribution columns (NEVER conflated):
  //   1. Income:     Who Received the Payment?       (Income_Data)
  //   2. Expenses:   Who made the payment?           (Expesence_Data)
  //   3. Allowances: Who received the allowance?     (Expesence_Data where EXPENSE TYPE? = Staff Allowance)
  const staffMap = new Map<
    string,
    {
      staffName: string;
      incomeTransactions: number;
      incomeReceivedRwf: number;
      expenseTransactions: number;
      expensesPaidByRwf: number;
      allowanceTransactions: number;
      allowancesReceivedRwf: number;
      latestActivityDate: string;
    }
  >();

  const ensureStaff = (rawName: string, date: string) => {
    const cleaned = cleanDisplayText(rawName);
    const key = normalizeGroupingKey(cleaned);
    const existing = staffMap.get(key);
    if (existing) {
      if (date > existing.latestActivityDate) existing.latestActivityDate = date;
      return existing;
    }
    const fresh = {
      staffName: cleaned,
      incomeTransactions: 0,
      incomeReceivedRwf: 0,
      expenseTransactions: 0,
      expensesPaidByRwf: 0,
      allowanceTransactions: 0,
      allowancesReceivedRwf: 0,
      latestActivityDate: date,
    };
    staffMap.set(key, fresh);
    return fresh;
  };

  let attributedIncomeReceivedRwf = 0;
  let attributedIncomeTransactions = 0;
  let unattributedIncomeTransactions = 0;
  let unattributedIncomeRwf = 0;

  for (const r of incomeInPeriod) {
    const amt = r.amountReceivedRwf ?? 0;
    const recipient = cleanDisplayText(r.whoReceivedPayment);
    if (!recipient) {
      unattributedIncomeTransactions += 1;
      unattributedIncomeRwf += amt;
      continue;
    }
    const row = ensureStaff(recipient, r.datePaymentReceived ?? '');
    row.incomeTransactions += 1;
    row.incomeReceivedRwf += amt;
    attributedIncomeTransactions += 1;
    attributedIncomeReceivedRwf += amt;
  }

  let attributedExpensesPaidRwf = 0;
  let attributedExpenseTransactions = 0;
  let unattributedExpenseTransactions = 0;
  let unattributedExpensesRwf = 0;

  let attributedAllowancesReceivedRwf = 0;
  let attributedAllowanceTransactions = 0;
  let unattributedAllowanceTransactions = 0;
  let unattributedAllowancesRwf = 0;

  for (const r of expenseInPeriod) {
    const amt = r.amountPaidRwf ?? 0;

    // Attribution 2: Expenses paid by staff (Who made the payment?)
    const payer = cleanDisplayText(r.paidBy);
    if (payer) {
      const row = ensureStaff(payer, r.dateOfExpense ?? '');
      row.expenseTransactions += 1;
      row.expensesPaidByRwf += amt;
      attributedExpenseTransactions += 1;
      attributedExpensesPaidRwf += amt;
    } else {
      unattributedExpenseTransactions += 1;
      unattributedExpensesRwf += amt;
    }

    // Attribution 3: Staff Allowances received (EXPENSE TYPE? = Staff Allowance -> Who received the allowance?)
    if (equalsCanonical(r.expenseType, CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE)) {
      const allowanceRecipient = cleanDisplayText(r.allowanceRecipient);
      if (allowanceRecipient) {
        const row = ensureStaff(allowanceRecipient, r.dateOfExpense ?? '');
        row.allowanceTransactions += 1;
        row.allowancesReceivedRwf += amt;
        attributedAllowanceTransactions += 1;
        attributedAllowancesReceivedRwf += amt;
      } else {
        unattributedAllowanceTransactions += 1;
        unattributedAllowancesRwf += amt;
      }
    }
  }

  const staffRows = Array.from(staffMap.values()).sort(
    (a, b) =>
      b.incomeReceivedRwf +
        b.expensesPaidByRwf +
        b.allowancesReceivedRwf -
        (a.incomeReceivedRwf + a.expensesPaidByRwf + a.allowancesReceivedRwf) ||
      a.staffName.localeCompare(b.staffName)
  );

  const staffAccountability: StaffAccountabilityData = {
    activeStaffCount: staffRows.length,
    totalIncomeReceivedRwf: totalIncomeRwf,
    attributedIncomeReceivedRwf,
    attributedIncomeTransactions,
    unattributedIncomeTransactions,
    unattributedIncomeRwf,
    totalExpensesPaidRwf: totalExpensesRwf,
    attributedExpensesPaidRwf,
    attributedExpenseTransactions,
    unattributedExpenseTransactions,
    unattributedExpensesRwf,
    totalStaffAllowancesReceivedRwf: allowanceTotalRwf,
    attributedAllowancesReceivedRwf,
    attributedAllowanceTransactions,
    unattributedAllowanceTransactions,
    unattributedAllowancesRwf,
    staffRows,
  };

  return {
    financialOverview,
    incomeInvestigation,
    expenseInvestigation,
    customerIntelligence,
    salonPerformance,
    schoolPerformance,
    staffAccountability,
  };
}
