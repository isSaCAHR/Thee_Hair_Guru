export type OperationalKpiId =
  | 'total_transactions'
  | 'income_transactions'
  | 'expense_transactions'
  | 'new_customers'
  | 'returning_customers'
  | 'customer_transactions'
  | 'salon_activity'
  | 'school_activity'
  | 'hair_braiding_activity'
  | 'hair_washing_activity'
  | 'hair_treatment_activity'
  | 'hair_products_sales_activity'
  | 'hair_accessories_sales_activity'
  | 'other_salon_services'
  | 'home_services'
  | 'salon_services';

export type OperationalVisualisationId =
  | 'customer_activity_trend'
  | 'new_vs_returning_customers'
  | 'service_popularity'
  | 'salon_vs_home_service'
  | 'salon_vs_school_activity';

export type OperationalKpiCategory =
  | 'Transactions'
  | 'Customers'
  | 'Business Activity'
  | 'Services & Sales'
  | 'Service Location';

export interface OperationalKpiDefinition {
  id: OperationalKpiId;
  label: string;
  category: OperationalKpiCategory;
  unitLabel: string;
  description: string;
  sourceWorksheet: 'Income_Data' | 'Expesence_Data' | 'Income_Data + Expesence_Data';
  sourceColumn: string;
  containsConfidentialFinancials: false;
}

export interface OperationalKpiReading {
  id: OperationalKpiId;
  status: 'awaiting_data_source' | 'ready';
  value: number | null;
}

export interface OperationalVisualisationDefinition {
  id: OperationalVisualisationId;
  title: string;
  chartType: 'Line Trend' | 'Comparison Split' | 'Ranked Bar' | 'Distribution Split';
  subtitle: string;
  axisSummary: string;
}

export interface ActivityTrendPoint {
  key: string;
  label: string;
  total: number;
  salon: number;
  school: number;
}

export interface NamedCountPoint {
  name: string;
  count: number;
  sharePercent: number;
}

export interface HomeVisualisationsData {
  dailyTrend: ActivityTrendPoint[];
  monthlyTrend: ActivityTrendPoint[];
  newVsReturning: NamedCountPoint[];
  popularServices: NamedCountPoint[];
  salonVsHome: NamedCountPoint[];
  salonVsSchool: NamedCountPoint[];
}

export interface FinancialBreakdownItem {
  name: string;
  amountRwf: number;
  count: number;
  sharePercent: number;
}

export interface CashFlowTrendPoint {
  key: string;
  label: string;
  incomeRwf: number;
  expenseRwf: number;
  netCashMovementRwf: number;
  incomeCount: number;
  expenseCount: number;
}

export interface FinancialOverviewMetrics {
  totalIncomeRwf: number;
  totalExpensesRwf: number;
  /** Strictly Total Income Received minus Total Expenses Paid — NEVER labelled Net Profit */
  netCashMovementRwf: number;
  /** Total Income Received / valid income transactions with non-null Amount Received (RWF) */
  averageIncomeTransactionRwf: number | null;
  /** Total Expenses Paid / valid expense transactions with non-null Amount Paid (RWF) */
  averageExpenseTransactionRwf: number | null;
  incomeTransactionCount: number;
  incomeWithValidAmountCount: number;
  expenseTransactionCount: number;
  expenseWithValidAmountCount: number;
  /** null when Total Income Received is 0 (must display "N/A") */
  expenseToIncomeRatioPercent: number | null;
  previousPeriodIncomeRwf: number;
  previousPeriodLabel: string;
  incomeGrowthPercent: number | null;
  cashFlowTrend: CashFlowTrendPoint[];
  divisionSplit: FinancialBreakdownItem[];
}

export interface IncomeInvestigationData {
  totalIncomeRwf: number;
  transactionCount: number;
  validAmountCount: number;
  byActivity: FinancialBreakdownItem[];
  byPaymentMethod: FinancialBreakdownItem[];
  byPaymentType: FinancialBreakdownItem[];
  byRecipient: FinancialBreakdownItem[];
  byCustomer: Array<{
    customerPhoneKey: string;
    customerPhone: string;
    customerName: string;
    customerType: string;
    transactions: number;
    amountRwf: number;
    lastPaymentDate: string;
  }>;
  byDate: Array<{ date: string; label: string; amountRwf: number; count: number }>;
  byStudent: Array<{
    studentName: string;
    payments: number;
    amountRwf: number;
    lastPaymentDate: string;
  }>;
}

export interface StaffAllowanceSummary {
  totalAmountRwf: number;
  transactionCount: number;
  validAmountCount: number;
  byPurpose: FinancialBreakdownItem[];
  byRecipient: FinancialBreakdownItem[];
}

export interface ExpenseInvestigationData {
  totalExpensesRwf: number;
  transactionCount: number;
  validAmountCount: number;
  byType: FinancialBreakdownItem[];
  byFixedCategory: FinancialBreakdownItem[];
  byOtherCategory: FinancialBreakdownItem[];
  byDepartment: FinancialBreakdownItem[];
  byPaymentMethod: FinancialBreakdownItem[];
  byPaidBy: FinancialBreakdownItem[];
  byRecipient: FinancialBreakdownItem[];
  staffAllowances: StaffAllowanceSummary;
  byDate: Array<{ date: string; label: string; amountRwf: number; count: number }>;
}

export interface CustomerIntelligenceData {
  /** Unique customers matched strictly by normalized Customer Phone Number (primary identifier) */
  totalUniqueCustomersByPhone: number;
  /** Distinct valid Submission IDs with a valid Customer Phone Number */
  identifiedCustomerTransactions: number;
  /** Non-school transactions lacking a valid Customer Phone Number (NEVER grouped into one customer) */
  unidentifiedCustomerTransactions: number;
  /** Subset of unidentified transactions that have neither phone nor Customer Name */
  anonymousTransactionsWithoutPhoneOrName: number;
  /** Subset of unidentified transactions that have Customer Name populated but no valid phone */
  nameOnlyTransactionsWithoutPhone: number;
  /** Recorded Customer Type = "New Customer" (form classification, NOT observed retention) */
  newCustomerTransactions: number;
  /** Recorded Customer Type = "Repeat Customer" (form classification, NOT observed retention) */
  repeatCustomerTransactions: number;
  /** Share of typed transactions marked "Repeat Customer" in Customer Type column */
  recordedRepeatClassificationSharePercent: number | null;
  /** Unique phone-identified customers with >= 2 distinct valid Submission IDs in the period */
  observedRepeatCustomersCount: number;
  /** Actual observed retention: (observedRepeatCustomersCount / totalUniqueCustomersByPhone) * 100 */
  observedRetentionRatePercent: number | null;
  /** Average distinct valid Submission IDs per phone-identified customer */
  averageVisitsPerIdentifiedCustomer: number | null;
  /** Recorded Customer Type split (Repeat Customer vs New Customer) */
  newVsReturningSeries: NamedCountPoint[];
  /** Unique phone-identified customers grouped by distinct valid Submission ID count */
  frequencyDistribution: NamedCountPoint[];
  /** Independent TRUE checkbox counts across phone-identified customer records */
  serviceIndicatorsAmongCustomers: NamedCountPoint[];
  activityTrend: Array<{ key: string; label: string; newVisits: number; returningVisits: number }>;
  topCustomers: Array<{
    customerPhoneKey: string;
    customerPhone: string;
    /** Secondary descriptive field from Customer Name (empty string if unnamed) */
    customerName: string;
    /** Count of distinct valid Submission IDs for this phone-identified customer */
    visits: number;
    latestCustomerType: string;
    totalSpendRwf: number;
    lastVisitDate: string;
  }>;
}

export interface SalonPerformanceData {
  salonWorkTransactionCount: number;
  salonIncomeRwf: number;
  /** Independent TRUE/FALSE checkbox counts (NOT mutually exclusive) */
  serviceIndicatorCounts: Array<{
    indicatorLabel: string;
    columnName: string;
    count: number;
  }>;
  hairBraidingCount: number;
  hairWashingCount: number;
  hairTreatmentCount: number;
  hairProductsSaleCount: number;
  hairAccessoriesSaleCount: number;
  otherSalonServiceCount: number;
  /** Grouped strictly by `Service Location (Braiding/Washing/Treatment/Other)` */
  serviceLocationBreakdown: Array<{
    location: string;
    count: number;
    amountRwf: number;
    shareCountPercent: number;
    shareIncomePercent: number;
  }>;
  /** Grouped strictly by `Hairstyle or Braid Type` */
  braidingStyles: Array<{
    styleName: string;
    count: number;
    amountRwf: number;
  }>;
  /** Grouped strictly by `Product/Accessory Name` with `Quantity Sold` sum where available */
  productSales: Array<{
    productName: string;
    transactions: number;
    totalQuantitySold: number | null;
    recordsWithQuantity: number;
    amountRwf: number;
  }>;
}

export interface SchoolPerformanceData {
  /** Business Activity = School Work */
  totalSchoolTransactions: number;
  schoolIncomeRwf: number;
  averageSchoolPaymentRwf: number | null;
  distinctNamedStudents: number;
  recordsWithStudentName: number;
  recordsWithoutStudentName: number;
  byPaymentMethod: FinancialBreakdownItem[];
  byPaymentType: FinancialBreakdownItem[];
  /** Strictly Business Activity = School Work + Student Name (no fabricated cohorts/attendance/grades) */
  studentRecords: Array<{
    studentName: string;
    recordedPayments: number;
    totalPaidRwf: number;
    latestDate: string;
    latestNote: string;
  }>;
}

export interface StaffAccountabilityData {
  activeStaffCount: number;
  /** Full period Income_Data total (matches Financial Overview) */
  totalIncomeReceivedRwf: number;
  /** Strictly attributed via Who Received the Payment? (Income_Data) */
  attributedIncomeReceivedRwf: number;
  attributedIncomeTransactions: number;
  unattributedIncomeTransactions: number;
  unattributedIncomeRwf: number;
  /** Full period Expesence_Data total (matches Financial Overview) */
  totalExpensesPaidRwf: number;
  /** Strictly attributed via Who made the payment? (Expesence_Data) */
  attributedExpensesPaidRwf: number;
  attributedExpenseTransactions: number;
  unattributedExpenseTransactions: number;
  unattributedExpensesRwf: number;
  /** Full period Staff Allowance total (EXPENSE TYPE? = Staff Allowance) */
  totalStaffAllowancesReceivedRwf: number;
  /** Strictly attributed via Who received the allowance? (Expesence_Data) */
  attributedAllowancesReceivedRwf: number;
  attributedAllowanceTransactions: number;
  unattributedAllowanceTransactions: number;
  unattributedAllowancesRwf: number;
  staffRows: Array<{
    staffName: string;
    /** Strictly Who Received the Payment? (Income_Data) */
    incomeTransactions: number;
    incomeReceivedRwf: number;
    /** Strictly Who made the payment? (Expesence_Data) */
    expenseTransactions: number;
    expensesPaidByRwf: number;
    /** Strictly Who received the allowance? (Expesence_Data where EXPENSE TYPE? = Staff Allowance) */
    allowanceTransactions: number;
    allowancesReceivedRwf: number;
    latestActivityDate: string;
  }>;
}

export interface ExecutiveAnalyticsBundle {
  financialOverview: FinancialOverviewMetrics;
  incomeInvestigation: IncomeInvestigationData;
  expenseInvestigation: ExpenseInvestigationData;
  customerIntelligence: CustomerIntelligenceData;
  salonPerformance: SalonPerformanceData;
  schoolPerformance: SchoolPerformanceData;
  staffAccountability: StaffAccountabilityData;
}
