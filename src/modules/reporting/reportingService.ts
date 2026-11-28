import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import { EXPENSE_COLUMNS, INCOME_COLUMNS } from '../bi-data/dataDictionary';
import { formatPercent, formatRwf, formatShortDate } from '../bi-data/dateFilterUtils';
import type { DataSourceMode, DateRangeFilter, ExpenseRecord, IncomeRecord } from '../bi-data/types';
import type { ExecutiveAnalyticsBundle } from '../kpi-engine/types';
import type { ExecutiveReportDefinition, ExecutiveReportId } from './types';

export const EXECUTIVE_REPORT_CATALOG: readonly ExecutiveReportDefinition[] = [
  {
    id: 'executive_financial_summary',
    title: 'Executive Financial Summary',
    scope:
      'Total Income Received, Total Expenses Paid, Net Cash Movement, Average Income & Expense Transactions, Expense-to-Income Ratio (N/A if income is zero), exact category & Staff Allowance breakdowns, and Submission ID reconciliation.',
    formats: ['EXCEL', 'PDF'],
    requiresConfidentialAccess: true,
    status: 'ready',
  },
  {
    id: 'salon_school_performance',
    title: 'Salon & School Performance Pack',
    scope:
      'Salon Work vs School Work income, independent TRUE/FALSE service indicators, Hairstyle or Braid Type ranking, Product/Accessory Name with Quantity Sold, Service Location split, School Work Student Name records, and Submission ID reconciliation.',
    formats: ['EXCEL', 'PDF'],
    requiresConfidentialAccess: true,
    status: 'ready',
  },
  {
    id: 'staff_accountability_audit',
    title: 'Staff Accountability & Allowances Report',
    scope:
      'Reported separately across Who Received the Payment? (Income_Data), Who made the payment? (Expesence_Data), and Who received the allowance? (Staff Allowances), with Submission ID reconciliation.',
    formats: ['EXCEL', 'PDF'],
    requiresConfidentialAccess: true,
    status: 'ready',
  },
  {
    id: 'full_transaction_ledger',
    title: 'Income_Data & Expesence_Data Transaction Register',
    scope:
      'Complete deduplicated line-item register with Submission IDs and exact worksheet headers, filtered by Date Payment Was Received (Income_Data) and Date of Expense (Expesence_Data).',
    formats: ['EXCEL', 'PDF'],
    requiresConfidentialAccess: true,
    status: 'ready',
  },
] as const;

export interface ReportExportContext {
  businessName: string;
  dataMode: DataSourceMode;
  dateRange: DateRangeFilter;
  analytics: ExecutiveAnalyticsBundle;
  filteredIncome: IncomeRecord[];
  filteredExpenses: ExpenseRecord[];
}

export interface ExcelWorkbookSheet {
  sheet: string;
  data: Row[];
}

export const PDF_INCOME_REGISTER_ROW_LIMIT = 60;
export const PDF_EXPENSE_REGISTER_ROW_LIMIT = 40;

function headerRow(labels: string[]): Row {
  return labels.map((value) => ({ value, fontWeight: 'bold' as const }));
}

function makeFileSlug(reportId: string, range: DateRangeFilter, ext: 'xlsx' | 'pdf'): string {
  return `thee-hair-guru_${reportId}_${range.startDate}_to_${range.endDate}.${ext}`;
}

function formatRatioOrNa(val: number | null): string {
  return val === null ? 'N/A' : `${val.toFixed(1)}%`;
}

function formatRwfOrUnavailable(val: number | null): string {
  return val === null ? 'Data not available' : formatRwf(val);
}

function getDataModeDisclosure(dataMode: DataSourceMode): string {
  return dataMode === 'sample_development'
    ? 'SAMPLE DEVELOPMENT DATA — NOT ACTUAL BUSINESS PERFORMANCE'
    : 'LIVE MASTER GOOGLE SPREADSHEET DATA';
}

function buildSheetMetadataHeader(sheetTitle: string, ctx: ReportExportContext): Row[] {
  return [
    [{ value: `${ctx.businessName} — ${sheetTitle}`, fontWeight: 'bold' }],
    [
      {
        value: `Reporting Period: ${ctx.dateRange.startDate} to ${ctx.dateRange.endDate} | Currency: RWF`,
      },
    ],
    [{ value: getDataModeDisclosure(ctx.dataMode), fontWeight: 'bold' }],
    [],
  ];
}

function buildReconciliationSheet(
  sheetTitle: string,
  ctx: ReportExportContext,
  incomeSubset: IncomeRecord[],
  expenseSubset: ExpenseRecord[]
): ExcelWorkbookSheet {
  const rows: Row[] = [
    ...buildSheetMetadataHeader(sheetTitle, ctx),
    headerRow([
      'Worksheet',
      'Submission ID',
      'Transaction Date',
      'Classification / Category',
      'Staff Attribution / Counterparty',
      'Amount (RWF)',
    ]),
    ...incomeSubset.map((r) => [
      { value: 'Income_Data' },
      { value: r.submissionId },
      { value: r.datePaymentReceived ?? 'Data not available' },
      { value: r.businessActivity || 'Unspecified' },
      {
        value: [
          r.whoReceivedPayment ? `Received by: ${r.whoReceivedPayment}` : '',
          r.customerPhone || r.customerName || r.studentName || '',
        ]
          .filter(Boolean)
          .join(' | '),
      },
      r.amountReceivedRwf !== null
        ? { value: r.amountReceivedRwf, format: '#,##0' }
        : { value: 'Data not available' },
    ]),
    ...expenseSubset.map((r) => [
      { value: 'Expesence_Data' },
      { value: r.submissionId },
      { value: r.dateOfExpense ?? 'Data not available' },
      {
        value: [
          r.expenseType || 'Unspecified',
          r.fixedExpenseCategory || r.otherExpenseCategory || r.allowancePurpose || '',
        ]
          .filter(Boolean)
          .join(' — '),
      },
      {
        value: [
          r.paidBy ? `Paid by: ${r.paidBy}` : '',
          r.allowanceRecipient ? `Allowance to: ${r.allowanceRecipient}` : '',
          !r.allowanceRecipient && r.recipient ? `Recipient: ${r.recipient}` : '',
        ]
          .filter(Boolean)
          .join(' | '),
      },
      r.amountPaidRwf !== null
        ? { value: r.amountPaidRwf, format: '#,##0' }
        : { value: 'Data not available' },
    ]),
  ];

  return { sheet: 'Submission IDs', data: rows };
}

/**
 * Pure Excel workbook sheet builder (exported for audit & reconciliation verification).
 * Every worksheet explicitly discloses the Reporting Period, Currency (RWF), Data Mode
 * (Sample Development Data vs Live Master Google Spreadsheet), and Submission IDs.
 * Contains ALL filtered transaction records with zero row truncation.
 */
export function buildExcelWorkbookSheets(
  reportId: ExecutiveReportId,
  ctx: ReportExportContext
): ExcelWorkbookSheet[] {
  const { analytics, filteredIncome, filteredExpenses } = ctx;
  const sheets: ExcelWorkbookSheet[] = [];

  if (reportId === 'executive_financial_summary') {
    const fo = analytics.financialOverview;
    sheets.push({
      sheet: 'Financial Overview',
      data: [
        ...buildSheetMetadataHeader('Executive Financial Summary', ctx),
        headerRow(['Financial Indicator', 'Value (RWF / Metric)']),
        [{ value: 'Total Income Received (RWF)' }, { value: fo.totalIncomeRwf, format: '#,##0' }],
        [{ value: 'Total Expenses Paid (RWF)' }, { value: fo.totalExpensesRwf, format: '#,##0' }],
        [{ value: 'Net Cash Movement (RWF)' }, { value: fo.netCashMovementRwf, format: '#,##0' }],
        [
          { value: 'Average Income Transaction (RWF)' },
          fo.averageIncomeTransactionRwf !== null
            ? { value: fo.averageIncomeTransactionRwf, format: '#,##0' }
            : { value: 'Data not available' },
        ],
        [
          { value: 'Average Expense Transaction (RWF)' },
          fo.averageExpenseTransactionRwf !== null
            ? { value: fo.averageExpenseTransactionRwf, format: '#,##0' }
            : { value: 'Data not available' },
        ],
        [{ value: 'Valid Income Transactions' }, { value: fo.incomeTransactionCount }],
        [{ value: 'Valid Expense Transactions' }, { value: fo.expenseTransactionCount }],
        [{ value: 'Expense-to-Income Ratio' }, { value: formatRatioOrNa(fo.expenseToIncomeRatioPercent) }],
        [
          { value: `Income Growth vs Previous Period (${fo.previousPeriodLabel})` },
          {
            value:
              fo.incomeGrowthPercent !== null
                ? formatPercent(fo.incomeGrowthPercent, true)
                : 'Data not available',
          },
        ],
      ],
    });

    sheets.push({
      sheet: 'Income Breakdowns',
      data: [
        ...buildSheetMetadataHeader('Income Breakdowns (Income_Data)', ctx),
        headerRow(['Business Activity', 'Transactions', 'Amount Received (RWF)', 'Share (%)']),
        ...analytics.incomeInvestigation.byActivity.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow(['Payment Method', 'Transactions', 'Amount Received (RWF)', 'Share (%)']),
        ...analytics.incomeInvestigation.byPaymentMethod.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow(['Payment Type', 'Transactions', 'Amount Received (RWF)', 'Share (%)']),
        ...analytics.incomeInvestigation.byPaymentType.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow([
          'Who Received the Payment?',
          'Transactions',
          'Amount Received (RWF)',
          'Share (%)',
        ]),
        ...analytics.incomeInvestigation.byRecipient.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
      ],
    });

    sheets.push({
      sheet: 'Expense & Allowances',
      data: [
        ...buildSheetMetadataHeader('Expense & Staff Allowance Breakdowns (Expesence_Data)', ctx),
        headerRow(['EXPENSE TYPE?', 'Transactions', 'Amount Paid (RWF)', 'Share (%)']),
        ...analytics.expenseInvestigation.byType.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow(['Business Department', 'Transactions', 'Amount Paid (RWF)', 'Share (%)']),
        ...analytics.expenseInvestigation.byDepartment.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow(['Fixed Expense Category', 'Transactions', 'Amount Paid (RWF)', 'Share (%)']),
        ...analytics.expenseInvestigation.byFixedCategory.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow(['Other Expense Category', 'Transactions', 'Amount Paid (RWF)', 'Share (%)']),
        ...analytics.expenseInvestigation.byOtherCategory.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow(['Staff Allowance Purpose', 'Transactions', 'Amount Paid (RWF)', 'Share (%)']),
        ...analytics.expenseInvestigation.staffAllowances.byPurpose.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
        [],
        headerRow([
          'Who received the allowance?',
          'Transactions',
          'Amount Paid (RWF)',
          'Share (%)',
        ]),
        ...analytics.expenseInvestigation.staffAllowances.byRecipient.map((item) => [
          { value: item.name },
          { value: item.count },
          { value: item.amountRwf, format: '#,##0' },
          { value: item.sharePercent },
        ]),
      ],
    });

    sheets.push(
      buildReconciliationSheet(
        'Financial Summary Submission ID Reconciliation',
        ctx,
        filteredIncome,
        filteredExpenses
      )
    );
  } else if (reportId === 'salon_school_performance') {
    const sp = analytics.salonPerformance;
    const sc = analytics.schoolPerformance;

    sheets.push({
      sheet: 'Salon Performance',
      data: [
        ...buildSheetMetadataHeader('Salon Work Performance', ctx),
        [
          {
            value: `Salon Income (Business Activity = Salon Work): ${formatRwf(
              sp.salonIncomeRwf
            )} across ${sp.salonWorkTransactionCount} transactions`,
          },
        ],
        [],
        headerRow(['Service / Product TRUE Indicator', 'TRUE Record Count']),
        ...sp.serviceIndicatorCounts.map((ind) => [
          { value: ind.indicatorLabel },
          { value: ind.count },
        ]),
        [],
        headerRow([
          'Service Location',
          'Transactions',
          'Count Share (%)',
          'Amount Received (RWF)',
          'Income Share (%)',
        ]),
        ...sp.serviceLocationBreakdown.map((loc) => [
          { value: loc.location },
          { value: loc.count },
          { value: loc.shareCountPercent },
          { value: loc.amountRwf, format: '#,##0' },
          { value: loc.shareIncomePercent },
        ]),
        [],
        headerRow(['Hairstyle or Braid Type', 'Transactions', 'Amount Received (RWF)']),
        ...sp.braidingStyles.map((row) => [
          { value: row.styleName },
          { value: row.count },
          { value: row.amountRwf, format: '#,##0' },
        ]),
        [],
        headerRow([
          'Product/Accessory Name',
          'Transactions',
          'Quantity Sold (where available)',
          'Amount Received (RWF)',
        ]),
        ...sp.productSales.map((row) => [
          { value: row.productName },
          { value: row.transactions },
          row.totalQuantitySold !== null
            ? { value: row.totalQuantitySold }
            : { value: 'Data not available' },
          { value: row.amountRwf, format: '#,##0' },
        ]),
      ],
    });

    sheets.push({
      sheet: 'School Performance',
      data: [
        ...buildSheetMetadataHeader('School Work Performance', ctx),
        [
          {
            value: `School Work Income: ${formatRwf(sc.schoolIncomeRwf)} across ${
              sc.totalSchoolTransactions
            } transactions (Named: ${sc.recordsWithStudentName}, Unnamed: ${
              sc.recordsWithoutStudentName
            })`,
          },
        ],
        [],
        headerRow(['Student Name', 'Recorded Payments', 'Amount Received (RWF)', 'Latest Date']),
        ...sc.studentRecords.map((st) => [
          { value: st.studentName },
          { value: st.recordedPayments },
          { value: st.totalPaidRwf, format: '#,##0' },
          { value: st.latestDate || 'Data not available' },
        ]),
      ],
    });

    sheets.push(
      buildReconciliationSheet(
        'Salon & School Submission ID Reconciliation',
        ctx,
        filteredIncome,
        []
      )
    );
  } else if (reportId === 'staff_accountability_audit') {
    const sa = analytics.staffAccountability;
    sheets.push({
      sheet: 'Staff Accountability',
      data: [
        ...buildSheetMetadataHeader('Staff Accountability & Allowances Summary', ctx),
        [
          {
            value:
              'Three separate attribution fields: (1) Who Received the Payment? (Income_Data), (2) Who made the payment? (Expesence_Data), (3) Who received the allowance? (Staff Allowances).',
          },
        ],
        [],
        headerRow([
          'Staff Member',
          'Income Txns (Who Received the Payment?)',
          'Income Received (RWF)',
          'Expense Txns (Who made the payment?)',
          'Expenses Paid By (RWF)',
          'Allowance Txns (Who received the allowance?)',
          'Allowances Received (RWF)',
          'Latest Activity Date',
        ]),
        ...sa.staffRows.map((s) => [
          { value: s.staffName },
          { value: s.incomeTransactions },
          { value: s.incomeReceivedRwf, format: '#,##0' },
          { value: s.expenseTransactions },
          { value: s.expensesPaidByRwf, format: '#,##0' },
          { value: s.allowanceTransactions },
          { value: s.allowancesReceivedRwf, format: '#,##0' },
          { value: s.latestActivityDate || 'Data not available' },
        ]),
        [],
        [
          { value: 'TOTAL ATTRIBUTED TO STAFF', fontWeight: 'bold' },
          { value: sa.attributedIncomeTransactions, fontWeight: 'bold' },
          { value: sa.attributedIncomeReceivedRwf, format: '#,##0', fontWeight: 'bold' },
          { value: sa.attributedExpenseTransactions, fontWeight: 'bold' },
          { value: sa.attributedExpensesPaidRwf, format: '#,##0', fontWeight: 'bold' },
          { value: sa.attributedAllowanceTransactions, fontWeight: 'bold' },
          { value: sa.attributedAllowancesReceivedRwf, format: '#,##0', fontWeight: 'bold' },
          { value: '' },
        ],
        [
          { value: 'UNATTRIBUTED (BLANK STAFF FIELD)' },
          { value: sa.unattributedIncomeTransactions },
          { value: sa.unattributedIncomeRwf, format: '#,##0' },
          { value: sa.unattributedExpenseTransactions },
          { value: sa.unattributedExpensesRwf, format: '#,##0' },
          { value: sa.unattributedAllowanceTransactions },
          { value: sa.unattributedAllowancesRwf, format: '#,##0' },
          { value: '' },
        ],
        [
          { value: 'PERIOD TOTAL (MATCHES DASHBOARD)', fontWeight: 'bold' },
          { value: sa.attributedIncomeTransactions + sa.unattributedIncomeTransactions, fontWeight: 'bold' },
          { value: sa.totalIncomeReceivedRwf, format: '#,##0', fontWeight: 'bold' },
          { value: sa.attributedExpenseTransactions + sa.unattributedExpenseTransactions, fontWeight: 'bold' },
          { value: sa.totalExpensesPaidRwf, format: '#,##0', fontWeight: 'bold' },
          { value: sa.attributedAllowanceTransactions + sa.unattributedAllowanceTransactions, fontWeight: 'bold' },
          { value: sa.totalStaffAllowancesReceivedRwf, format: '#,##0', fontWeight: 'bold' },
          { value: '' },
        ],
      ],
    });

    sheets.push(
      buildReconciliationSheet(
        'Staff Accountability Submission ID Reconciliation',
        ctx,
        filteredIncome,
        filteredExpenses
      )
    );
  } else {
    // Full Transaction Register — ALL filtered records with zero truncation
    const scopedIncomeSum = filteredIncome.reduce((s, r) => s + (r.amountReceivedRwf ?? 0), 0);
    const scopedExpenseSum = filteredExpenses.reduce((s, r) => s + (r.amountPaidRwf ?? 0), 0);

    sheets.push({
      sheet: 'Register Summary',
      data: [
        ...buildSheetMetadataHeader('Transaction Register Summary', ctx),
        headerRow(['Worksheet / Metric', 'Unique Records', 'Calculated Total (RWF)']),
        [
          { value: 'Income_Data (Complete Filtered Register)' },
          { value: filteredIncome.length },
          { value: scopedIncomeSum, format: '#,##0' },
        ],
        [
          { value: 'Expesence_Data (Complete Filtered Register)' },
          { value: filteredExpenses.length },
          { value: scopedExpenseSum, format: '#,##0' },
        ],
        [
          { value: 'Net Cash Movement (Income − Expenses) (RWF)', fontWeight: 'bold' },
          { value: filteredIncome.length + filteredExpenses.length, fontWeight: 'bold' },
          { value: scopedIncomeSum - scopedExpenseSum, format: '#,##0', fontWeight: 'bold' },
        ],
      ],
    });

    sheets.push({
      sheet: 'Income_Data',
      data: [
        ...buildSheetMetadataHeader('Income_Data Complete Filtered Register', ctx),
        headerRow([
          INCOME_COLUMNS.SUBMISSION_ID,
          INCOME_COLUMNS.DATE_PAYMENT_RECEIVED,
          INCOME_COLUMNS.BUSINESS_ACTIVITY,
          INCOME_COLUMNS.CUSTOMER_PHONE,
          INCOME_COLUMNS.CUSTOMER_NAME,
          INCOME_COLUMNS.CUSTOMER_TYPE,
          INCOME_COLUMNS.STUDENT_NAME,
          INCOME_COLUMNS.SERVICES_PRIMARY,
          INCOME_COLUMNS.HAIRSTYLE_OR_BRAID_TYPE,
          INCOME_COLUMNS.SERVICE_LOCATION,
          INCOME_COLUMNS.PRODUCT_ACCESSORY_NAME,
          INCOME_COLUMNS.QUANTITY_SOLD,
          INCOME_COLUMNS.PAYMENT_METHOD,
          INCOME_COLUMNS.PAYMENT_TYPE,
          INCOME_COLUMNS.WHO_RECEIVED_PAYMENT,
          INCOME_COLUMNS.AMOUNT_RECEIVED_RWF,
        ]),
        ...filteredIncome.map((r) => [
          { value: r.submissionId },
          { value: r.datePaymentReceived ?? 'Data not available' },
          { value: r.businessActivity },
          { value: r.customerPhone },
          { value: r.customerName },
          { value: r.customerType },
          { value: r.studentName },
          { value: r.servicesSummary },
          { value: r.hairstyleOrBraidType },
          { value: r.serviceLocation },
          { value: r.productAccessoryName },
          r.quantitySold !== null ? { value: r.quantitySold } : { value: '' },
          { value: r.paymentMethod },
          { value: r.paymentType },
          { value: r.whoReceivedPayment },
          r.amountReceivedRwf !== null
            ? { value: r.amountReceivedRwf, format: '#,##0' }
            : { value: 'Data not available' },
        ]),
        [],
        [
          { value: `TOTAL (${filteredIncome.length} unique records)`, fontWeight: 'bold' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: 'Total Income Received (RWF)', fontWeight: 'bold' },
          { value: scopedIncomeSum, format: '#,##0', fontWeight: 'bold' },
        ],
      ],
    });

    sheets.push({
      sheet: 'Expesence_Data',
      data: [
        ...buildSheetMetadataHeader('Expesence_Data Complete Filtered Register', ctx),
        headerRow([
          EXPENSE_COLUMNS.SUBMISSION_ID,
          EXPENSE_COLUMNS.DATE_OF_EXPENSE,
          EXPENSE_COLUMNS.EXPENSE_TYPE,
          EXPENSE_COLUMNS.FIXED_EXPENSE_CATEGORY.trim(),
          EXPENSE_COLUMNS.OTHER_EXPENSE_CATEGORY,
          EXPENSE_COLUMNS.ALLOWANCE_PURPOSE,
          EXPENSE_COLUMNS.ALLOWANCE_RECIPIENT,
          EXPENSE_COLUMNS.BUSINESS_DEPARTMENT,
          EXPENSE_COLUMNS.PAYMENT_METHOD,
          EXPENSE_COLUMNS.PAID_BY,
          EXPENSE_COLUMNS.RECIPIENT,
          EXPENSE_COLUMNS.AMOUNT_PAID_RWF,
        ]),
        ...filteredExpenses.map((r) => [
          { value: r.submissionId },
          { value: r.dateOfExpense ?? 'Data not available' },
          { value: r.expenseType },
          { value: r.fixedExpenseCategory },
          { value: r.otherExpenseCategory },
          { value: r.allowancePurpose },
          { value: r.allowanceRecipient },
          { value: r.businessDepartment },
          { value: r.paymentMethod },
          { value: r.paidBy },
          { value: r.recipient },
          r.amountPaidRwf !== null
            ? { value: r.amountPaidRwf, format: '#,##0' }
            : { value: 'Data not available' },
        ]),
        [],
        [
          { value: `TOTAL (${filteredExpenses.length} unique records)`, fontWeight: 'bold' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: '' },
          { value: 'Total Expenses Paid (RWF)', fontWeight: 'bold' },
          { value: scopedExpenseSum, format: '#,##0', fontWeight: 'bold' },
        ],
      ],
    });
  }

  return sheets;
}

export async function downloadExecutiveExcelReport(
  reportId: ExecutiveReportId,
  ctx: ReportExportContext
): Promise<void> {
  const sheets = buildExcelWorkbookSheets(reportId, ctx);
  await writeXlsxFile(sheets).toFile(makeFileSlug(reportId, ctx.dateRange, 'xlsx'));
}

function addPdfHeader(doc: jsPDF, title: string, ctx: ReportExportContext): number {
  const isSample = ctx.dataMode === 'sample_development';
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(ctx.businessName, 14, 16);

  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text(title, 14, 23);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Reporting Period: ${formatShortDate(ctx.dateRange.startDate)} to ${formatShortDate(
      ctx.dateRange.endDate
    )}  |  Currency: RWF  |  Generated: ${new Date().toLocaleString('en-GB')}`,
    14,
    29
  );

  if (isSample) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.rect(14, 33, 182, 8, 'FD');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 53, 15);
    doc.text(
      'SAMPLE DEVELOPMENT DATA: Figures below are simulated for testing and do not represent actual business performance.',
      16,
      38.5
    );
    return 46;
  }

  return 36;
}

function getLastAutoTableY(doc: jsPDF, fallbackY: number): number {
  const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return typeof last?.finalY === 'number' ? last.finalY + 8 : fallbackY;
}

export function buildExecutivePdfDocument(
  reportId: ExecutiveReportId,
  ctx: ReportExportContext
): jsPDF {
  const { analytics, filteredIncome, filteredExpenses } = ctx;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const def = EXECUTIVE_REPORT_CATALOG.find((item) => item.id === reportId);
  const startY = addPdfHeader(doc, def?.title ?? 'Executive Report', ctx);

  if (reportId === 'executive_financial_summary') {
    const fo = analytics.financialOverview;
    autoTable(doc, {
      startY,
      head: [['Financial Overview Indicator (RWF)', 'Value']],
      body: [
        ['Total Income Received (RWF)', formatRwf(fo.totalIncomeRwf)],
        ['Total Expenses Paid (RWF)', formatRwf(fo.totalExpensesRwf)],
        ['Net Cash Movement (RWF)', formatRwf(fo.netCashMovementRwf)],
        ['Average Income Transaction (RWF)', formatRwfOrUnavailable(fo.averageIncomeTransactionRwf)],
        ['Average Expense Transaction (RWF)', formatRwfOrUnavailable(fo.averageExpenseTransactionRwf)],
        ['Valid Income Transactions (Unique Submission IDs)', String(fo.incomeTransactionCount)],
        ['Valid Expense Transactions (Unique Submission IDs)', String(fo.expenseTransactionCount)],
        ['Expense-to-Income Ratio', formatRatioOrNa(fo.expenseToIncomeRatioPercent)],
        [
          `Income Growth vs Previous Period (${fo.previousPeriodLabel})`,
          fo.incomeGrowthPercent !== null
            ? formatPercent(fo.incomeGrowthPercent, true)
            : 'Data not available',
        ],
      ],
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 9 },
    });

    const nextY = getLastAutoTableY(doc, startY + 75);
    autoTable(doc, {
      startY: nextY,
      head: [['Income by Business Activity', 'Transactions', 'Amount Received (RWF)', 'Share']],
      body: analytics.incomeInvestigation.byActivity.map((item) => [
        item.name,
        String(item.count),
        formatRwf(item.amountRwf),
        `${item.sharePercent.toFixed(1)}%`,
      ]),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8.5 },
    });

    const expY = getLastAutoTableY(doc, nextY + 45);
    autoTable(doc, {
      startY: expY,
      head: [['Expenses by Type (EXPENSE TYPE?)', 'Transactions', 'Amount Paid (RWF)', 'Share']],
      body: analytics.expenseInvestigation.byType.map((item) => [
        item.name,
        String(item.count),
        formatRwf(item.amountRwf),
        `${item.sharePercent.toFixed(1)}%`,
      ]),
      headStyles: { fillColor: [51, 65, 85] },
      styles: { fontSize: 8.5 },
    });

    const noteY = getLastAutoTableY(doc, expY + 45);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Reconciliation Scope: ${filteredIncome.length} unique Income_Data Submission IDs and ${filteredExpenses.length} unique Expesence_Data Submission IDs. Export Excel (.xlsx) or Transaction Register for complete line-by-line Submission IDs.`,
      14,
      noteY,
      { maxWidth: 182 }
    );
  } else if (reportId === 'salon_school_performance') {
    const sp = analytics.salonPerformance;
    const sc = analytics.schoolPerformance;

    autoTable(doc, {
      startY,
      head: [['Service / Product TRUE Indicator', 'TRUE Record Count']],
      body: sp.serviceIndicatorCounts.map((ind) => [ind.indicatorLabel, String(ind.count)]),
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 9 },
    });

    const nextY = getLastAutoTableY(doc, startY + 55);
    autoTable(doc, {
      startY: nextY,
      head: [['Hairstyle or Braid Type', 'Records', 'Amount Received (RWF)']],
      body:
        sp.braidingStyles.length > 0
          ? sp.braidingStyles.map((b) => [b.styleName, String(b.count), formatRwf(b.amountRwf)])
          : [['Data not available', '0', formatRwf(0)]],
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8.5 },
    });

    const schoolY = getLastAutoTableY(doc, nextY + 50);
    autoTable(doc, {
      startY: schoolY,
      head: [['School Student Name', 'Recorded Payments', 'Amount Received (RWF)', 'Latest Date']],
      body:
        sc.studentRecords.length > 0
          ? sc.studentRecords.map((st) => [
              st.studentName,
              String(st.recordedPayments),
              formatRwf(st.totalPaidRwf),
              st.latestDate || 'Data not available',
            ])
          : [['No named student records in this period', '0', formatRwf(0), '—']],
      headStyles: { fillColor: [51, 65, 85] },
      styles: { fontSize: 8.5 },
    });

    const noteY = getLastAutoTableY(doc, schoolY + 45);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Reconciliation Scope: ${filteredIncome.length} unique Income_Data Submission IDs (Salon Work: ${sp.salonWorkTransactionCount}, School Work: ${sc.totalSchoolTransactions}). Export Excel (.xlsx) for exact Submission ID reconciliation.`,
      14,
      noteY,
      { maxWidth: 182 }
    );
  } else if (reportId === 'staff_accountability_audit') {
    const sa = analytics.staffAccountability;
    autoTable(doc, {
      startY,
      head: [
        [
          'Staff Member',
          'Income Txns (Who Rcvd)',
          'Income Received (RWF)',
          'Expense Txns (Who Paid)',
          'Expenses Paid By (RWF)',
          'Allowance Txns',
          'Allowances Received (RWF)',
        ],
      ],
      body: [
        ...sa.staffRows.map((s) => [
          s.staffName,
          String(s.incomeTransactions),
          formatRwf(s.incomeReceivedRwf),
          String(s.expenseTransactions),
          formatRwf(s.expensesPaidByRwf),
          String(s.allowanceTransactions),
          formatRwf(s.allowancesReceivedRwf),
        ]),
        [
          'TOTAL ATTRIBUTED',
          String(sa.attributedIncomeTransactions),
          formatRwf(sa.attributedIncomeReceivedRwf),
          String(sa.attributedExpenseTransactions),
          formatRwf(sa.attributedExpensesPaidRwf),
          String(sa.attributedAllowanceTransactions),
          formatRwf(sa.attributedAllowancesReceivedRwf),
        ],
      ],
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 7.5 },
    });

    const noteY = getLastAutoTableY(doc, startY + 60);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Three separate source attribution columns: Income = "Who Received the Payment?" (Income_Data), Expenses = "Who made the payment?" (Expesence_Data), Allowances = "Who received the allowance?" (EXPENSE TYPE? = Staff Allowance). Export Excel (.xlsx) for complete Submission ID reconciliation.`,
      14,
      noteY,
      { maxWidth: 182 }
    );
  } else {
    const scopedIncomeSum = filteredIncome.reduce((s, r) => s + (r.amountReceivedRwf ?? 0), 0);
    const scopedExpenseSum = filteredExpenses.reduce((s, r) => s + (r.amountPaidRwf ?? 0), 0);

    autoTable(doc, {
      startY,
      head: [['Register Summary', 'Unique Records', 'Calculated Total (RWF)']],
      body: [
        ['Income_Data Register', String(filteredIncome.length), formatRwf(scopedIncomeSum)],
        ['Expesence_Data Register', String(filteredExpenses.length), formatRwf(scopedExpenseSum)],
        [
          'Net Cash Movement (Income − Expenses)',
          String(filteredIncome.length + filteredExpenses.length),
          formatRwf(scopedIncomeSum - scopedExpenseSum),
        ],
      ],
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });

    let cursorY = getLastAutoTableY(doc, startY + 32);

    if (filteredIncome.length > 0) {
      autoTable(doc, {
        startY: cursorY,
        head: [
          [
            'Date Paid',
            'Submission ID',
            'Activity',
            'Customer / Student',
            'Method',
            'Who Received',
            'Amount Received (RWF)',
          ],
        ],
        body: filteredIncome.slice(0, PDF_INCOME_REGISTER_ROW_LIMIT).map((r) => [
          r.datePaymentReceived ?? 'Data not available',
          r.submissionId,
          r.businessActivity,
          r.customerName || r.customerPhone || r.studentName || '—',
          r.paymentMethod,
          r.whoReceivedPayment,
          formatRwfOrUnavailable(r.amountReceivedRwf),
        ]),
        headStyles: { fillColor: [15, 118, 110] },
        styles: { fontSize: 7.2 },
      });
      cursorY = getLastAutoTableY(doc, cursorY + 40);
      if (filteredIncome.length > PDF_INCOME_REGISTER_ROW_LIMIT) {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Row Limit Disclosure: Showing first ${PDF_INCOME_REGISTER_ROW_LIMIT} of ${filteredIncome.length} filtered Income_Data records. Export Excel (.xlsx) for all ${filteredIncome.length} records.`,
          14,
          cursorY - 2,
          { maxWidth: 182 }
        );
        cursorY += 6;
      }
    }

    if (filteredExpenses.length > 0) {
      autoTable(doc, {
        startY: cursorY,
        head: [
          [
            'Expense Date',
            'Submission ID',
            'Expense Type',
            'Category / Allowance',
            'Paid By',
            'Recipient / Allowance To',
            'Amount Paid (RWF)',
          ],
        ],
        body: filteredExpenses.slice(0, PDF_EXPENSE_REGISTER_ROW_LIMIT).map((r) => [
          r.dateOfExpense ?? 'Data not available',
          r.submissionId,
          r.expenseType,
          r.fixedExpenseCategory || r.otherExpenseCategory || r.allowancePurpose || '—',
          r.paidBy,
          r.allowanceRecipient || r.recipient || '—',
          formatRwfOrUnavailable(r.amountPaidRwf),
        ]),
        headStyles: { fillColor: [51, 65, 85] },
        styles: { fontSize: 7.2 },
      });
      cursorY = getLastAutoTableY(doc, cursorY + 40);
      if (filteredExpenses.length > PDF_EXPENSE_REGISTER_ROW_LIMIT) {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Row Limit Disclosure: Showing first ${PDF_EXPENSE_REGISTER_ROW_LIMIT} of ${filteredExpenses.length} filtered Expesence_Data records. Export Excel (.xlsx) for all ${filteredExpenses.length} records.`,
          14,
          cursorY - 2,
          { maxWidth: 182 }
        );
      }
    }
  }

  return doc;
}

export function downloadExecutivePdfReport(
  reportId: ExecutiveReportId,
  ctx: ReportExportContext
): void {
  const doc = buildExecutivePdfDocument(reportId, ctx);
  doc.save(makeFileSlug(reportId, ctx.dateRange, 'pdf'));
}
