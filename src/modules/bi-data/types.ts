export type DataSourceMode = 'sample_development' | 'live_master_sheet';

/**
 * Strictly non-financial operational projection of an Income_Data row for the Home Dashboard.
 * Excludes all monetary amounts, payment methods, payment types, and payment recipients.
 */
export interface OperationalIncomeRecord {
  submissionId: string;
  /** Strictly from `Date Payment Was Received` (YYYY-MM-DD or null if blank/invalid) */
  date: string | null;
  /** Exact trimmed value from `Business Activity` (e.g. "Salon Work", "School Work") */
  businessActivity: string;
  /** True when `Customer Name` is non-empty */
  hasCustomerName: boolean;
  /** Exact trimmed value from `Customer Type` (e.g. "New Customer", "Repeat Customer") */
  customerType: string;
  /** Exact trimmed value from `Service Location (Braiding/Washing/Treatment/Other)` */
  serviceLocation: string;
  /** Independent TRUE/FALSE checkbox indicators (NOT mutually exclusive) */
  hasHairBraiding: boolean;
  hasHairWashingOnly: boolean;
  hasHairTreatmentOrRelaxing: boolean;
  hasHairProductsSale: boolean;
  hasHairAccessoriesSale: boolean;
  hasOtherSalonService: boolean;
}

/**
 * Strictly non-financial operational projection of an Expesence_Data row for Home Dashboard
 * transaction counts (KPI #1 Total Transactions & KPI #3 Expense Transactions).
 * Contains zero monetary amounts, categories, payees, or notes.
 */
export interface OperationalExpenseRecord {
  submissionId: string;
  /** Strictly from `Date of Expense` (YYYY-MM-DD or null if blank/invalid) */
  date: string | null;
}

/**
 * Exact mapped Income_Data record aligned 1:1 with Section 1 of the official data dictionary.
 */
export interface IncomeRecord {
  // A. Record identification
  submissionId: string;
  respondentId: string;
  submittedAt: string;

  // B. Transaction date (STRICT: Date Payment Was Received, NEVER Submitted at)
  datePaymentReceived: string | null;

  // C. Business classification
  businessActivity: string;

  // D. Customer information
  customerName: string;
  customerPhone: string;
  customerType: string;

  // E. Service & product classification
  servicesSummary: string;
  hasHairBraiding: boolean;
  hasHairWashingOnly: boolean;
  hasHairTreatmentOrRelaxing: boolean;
  hasHairProductsSale: boolean;
  hasHairAccessoriesSale: boolean;
  hasOtherSalonService: boolean;

  // Additional service details
  hairstyleOrBraidType: string;
  serviceLocation: string;
  treatmentOrServiceDetails: string;
  productAccessoryName: string;
  quantitySold: number | null;

  // F. Financial information (null when blank — NEVER treated as 0)
  amountReceivedRwf: number | null;
  paymentMethod: string;
  paymentType: string;
  whoReceivedPayment: string;

  // G. Other
  additionalNotes: string;
  studentName: string;

  /** Verbatim preserved original columns from worksheet */
  rawFields: Record<string, string>;
}

/**
 * Exact mapped Expesence_Data record aligned 1:1 with Section 2 of the official data dictionary.
 */
export interface ExpenseRecord {
  // A. Record identification
  submissionId: string;
  respondentId: string;
  submittedAt: string;

  // B. Transaction date (STRICT: Date of Expense, NEVER Submitted at)
  dateOfExpense: string | null;

  // C. Expense classification
  expenseType: string;
  /** Mapped strictly from " Fixed Expense Category" (with leading space) */
  fixedExpenseCategory: string;
  whatExactlyPaidFor: string;
  otherExpenseCategory: string;
  whatExactlyPurchased: string;
  productsOrAccessoriesPurchased: string;
  quantityPurchased: number | null;

  // D. Staff allowances
  allowancePurpose: string;
  allowanceRecipient: string;

  // E. Business allocation
  businessDepartment: string;

  // F. Financial information (null when blank — NEVER treated as 0)
  amountPaidRwf: number | null;
  paymentMethod: string;
  paidBy: string;
  recipient: string;
  additionalNotes: string;

  /** Verbatim preserved original columns from worksheet */
  rawFields: Record<string, string>;
}

export interface WorksheetQualityStats {
  totalRawRows: number;
  emptyRowsExcluded: number;
  missingSubmissionIdRows: number;
  duplicateSubmissionIdRowsExcluded: number;
  validUniqueRecords: number;
  blankOrInvalidDateRecords: number;
  blankOrInvalidAmountRecords: number;
}

export interface DatasetQualityAudit {
  income: WorksheetQualityStats;
  expense: WorksheetQualityStats;
}

export interface BiDataset {
  mode: DataSourceMode;
  sourceLabel: string;
  spreadsheetId: string;
  incomeWorksheet: 'Income_Data';
  expenseWorksheet: 'Expesence_Data';
  syncedAt: string | null;
  qualityAudit: DatasetQualityAudit;
  operationalIncomeRecords: OperationalIncomeRecord[];
  operationalExpenseRecords: OperationalExpenseRecord[];
  /** Empty for Staff accounts to enforce strict non-financial boundary */
  incomeRecords: IncomeRecord[];
  /** Empty for Staff accounts to enforce strict non-financial boundary */
  expenseRecords: ExpenseRecord[];
}

export type GlobalDatePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export interface DateRangeFilter {
  preset: GlobalDatePreset;
  startDate: string; // YYYY-MM-DD inclusive
  endDate: string; // YYYY-MM-DD inclusive
  label: string;
}
