import {
  cleanDisplayText,
  EXPENSE_COLUMNS,
  EXPENSE_WORKSHEET_NAME,
  getExactBooleanIndicator,
  getExactField,
  INCOME_COLUMNS,
  INCOME_WORKSHEET_NAME,
  isCompletelyEmptyRow,
  MASTER_SPREADSHEET_ID,
  normalizeGroupingKey,
  parseStrictQuantity,
  parseStrictRwfAmount,
  parseStrictTransactionDate,
} from './dataDictionary';
import { buildSampleRawWorksheetRows } from './sampleDevelopmentData';
import type {
  BiDataset,
  ExpenseRecord,
  IncomeRecord,
  OperationalExpenseRecord,
  OperationalIncomeRecord,
  WorksheetQualityStats,
} from './types';

export { MASTER_SPREADSHEET_ID };

interface BackendNormalizedRecord {
  recordKey: string;
  submissionId: string | null;
  normalizedDate: string | null;
  normalizedTimestamp: string | null;
  normalizedAmountRwf: number | null;
  rawFields: Record<string, string>;
}

interface BackendOperationalExpenseRecord {
  submissionId: string | null;
  normalizedDate: string | null;
}

interface BackendAnalyticsDatasetResponse {
  hasLiveData: boolean;
  spreadsheetId: string;
  syncedAt: string | null;
  canViewFinancials: boolean;
  incomeRecords: BackendNormalizedRecord[];
  expenseRecords: BackendNormalizedRecord[];
  expenseOperationalRecords?: BackendOperationalExpenseRecord[];
}

function toStringRawFields(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    out[key] = value === null || value === undefined ? '' : String(value);
  }
  return out;
}

/**
 * Strictly ingests raw `Income_Data` rows using Section 1 exact column mappings and
 * Section 6 data quality rules:
 * - Excludes completely empty rows
 * - Uses `Submission ID` as unique primary key; excludes duplicates from totals
 * - Uses `Date Payment Was Received` strictly (NEVER substitutes `Submitted at`)
 * - Keeps blank monetary amounts as `null` (NEVER converts to 0)
 * - Parses all 6 independent TRUE/FALSE service indicators
 */
export function ingestIncomeRows(rawRows: ReadonlyArray<Record<string, unknown>>): {
  records: IncomeRecord[];
  stats: WorksheetQualityStats;
} {
  const records: IncomeRecord[] = [];
  const seenSubmissionIds = new Set<string>();

  let emptyRowsExcluded = 0;
  let missingSubmissionIdRows = 0;
  let duplicateSubmissionIdRowsExcluded = 0;
  let blankOrInvalidDateRecords = 0;
  let blankOrInvalidAmountRecords = 0;

  for (const raw of rawRows) {
    if (isCompletelyEmptyRow(raw)) {
      emptyRowsExcluded++;
      continue;
    }

    const submissionId = getExactField(raw, INCOME_COLUMNS.SUBMISSION_ID);
    if (!submissionId) {
      missingSubmissionIdRows++;
      continue;
    }

    const submissionKey = normalizeGroupingKey(submissionId);
    if (seenSubmissionIds.has(submissionKey)) {
      duplicateSubmissionIdRowsExcluded++;
      continue;
    }
    seenSubmissionIds.add(submissionKey);

    const datePaymentReceived = parseStrictTransactionDate(
      getExactField(raw, INCOME_COLUMNS.DATE_PAYMENT_RECEIVED)
    );
    if (!datePaymentReceived) {
      blankOrInvalidDateRecords++;
    }

    const amountReceivedRwf = parseStrictRwfAmount(
      getExactField(raw, INCOME_COLUMNS.AMOUNT_RECEIVED_RWF)
    );
    if (amountReceivedRwf === null) {
      blankOrInvalidAmountRecords++;
    }

    const quantitySold = parseStrictQuantity(getExactField(raw, INCOME_COLUMNS.QUANTITY_SOLD));

    records.push({
      submissionId,
      respondentId: getExactField(raw, INCOME_COLUMNS.RESPONDENT_ID),
      submittedAt: getExactField(raw, INCOME_COLUMNS.SUBMITTED_AT),
      datePaymentReceived,
      businessActivity: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.BUSINESS_ACTIVITY)),
      customerName: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.CUSTOMER_NAME)),
      customerPhone: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.CUSTOMER_PHONE)),
      customerType: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.CUSTOMER_TYPE)),
      servicesSummary: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.SERVICES_PRIMARY)),
      hasHairBraiding: getExactBooleanIndicator(raw, INCOME_COLUMNS.IND_HAIR_BRAIDING),
      hasHairWashingOnly: getExactBooleanIndicator(raw, INCOME_COLUMNS.IND_HAIR_WASHING),
      hasHairTreatmentOrRelaxing: getExactBooleanIndicator(raw, INCOME_COLUMNS.IND_HAIR_TREATMENT),
      hasHairProductsSale: getExactBooleanIndicator(raw, INCOME_COLUMNS.IND_HAIR_PRODUCTS),
      hasHairAccessoriesSale: getExactBooleanIndicator(raw, INCOME_COLUMNS.IND_HAIR_ACCESSORIES),
      hasOtherSalonService: getExactBooleanIndicator(raw, INCOME_COLUMNS.IND_OTHER_SALON),
      hairstyleOrBraidType: cleanDisplayText(
        getExactField(raw, INCOME_COLUMNS.HAIRSTYLE_OR_BRAID_TYPE)
      ),
      serviceLocation: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.SERVICE_LOCATION)),
      treatmentOrServiceDetails: cleanDisplayText(
        getExactField(raw, INCOME_COLUMNS.TREATMENT_OR_SERVICE_DETAILS)
      ),
      productAccessoryName: cleanDisplayText(
        getExactField(raw, INCOME_COLUMNS.PRODUCT_ACCESSORY_NAME)
      ),
      quantitySold,
      amountReceivedRwf,
      paymentMethod: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.PAYMENT_METHOD)),
      paymentType: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.PAYMENT_TYPE)),
      whoReceivedPayment: cleanDisplayText(
        getExactField(raw, INCOME_COLUMNS.WHO_RECEIVED_PAYMENT)
      ),
      additionalNotes: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.ADDITIONAL_NOTES)),
      studentName: cleanDisplayText(getExactField(raw, INCOME_COLUMNS.STUDENT_NAME)),
      rawFields: toStringRawFields(raw),
    });
  }

  return {
    records,
    stats: {
      totalRawRows: rawRows.length,
      emptyRowsExcluded,
      missingSubmissionIdRows,
      duplicateSubmissionIdRowsExcluded,
      validUniqueRecords: records.length,
      blankOrInvalidDateRecords,
      blankOrInvalidAmountRecords,
    },
  };
}

/**
 * Strictly ingests raw `Expesence_Data` rows using Section 2 exact column mappings and
 * Section 6 data quality rules:
 * - Excludes completely empty rows
 * - Uses `Submission ID` as unique primary key; excludes duplicates from totals
 * - Uses `Date of Expense` strictly (NEVER substitutes `Submitted at`)
 * - Handles leading-space header `" Fixed Expense Category"` accurately
 * - Keeps blank monetary amounts as `null` (NEVER converts to 0)
 */
export function ingestExpenseRows(rawRows: ReadonlyArray<Record<string, unknown>>): {
  records: ExpenseRecord[];
  stats: WorksheetQualityStats;
} {
  const records: ExpenseRecord[] = [];
  const seenSubmissionIds = new Set<string>();

  let emptyRowsExcluded = 0;
  let missingSubmissionIdRows = 0;
  let duplicateSubmissionIdRowsExcluded = 0;
  let blankOrInvalidDateRecords = 0;
  let blankOrInvalidAmountRecords = 0;

  for (const raw of rawRows) {
    if (isCompletelyEmptyRow(raw)) {
      emptyRowsExcluded++;
      continue;
    }

    const submissionId = getExactField(raw, EXPENSE_COLUMNS.SUBMISSION_ID);
    if (!submissionId) {
      missingSubmissionIdRows++;
      continue;
    }

    const submissionKey = normalizeGroupingKey(submissionId);
    if (seenSubmissionIds.has(submissionKey)) {
      duplicateSubmissionIdRowsExcluded++;
      continue;
    }
    seenSubmissionIds.add(submissionKey);

    const dateOfExpense = parseStrictTransactionDate(
      getExactField(raw, EXPENSE_COLUMNS.DATE_OF_EXPENSE)
    );
    if (!dateOfExpense) {
      blankOrInvalidDateRecords++;
    }

    const amountPaidRwf = parseStrictRwfAmount(
      getExactField(raw, EXPENSE_COLUMNS.AMOUNT_PAID_RWF)
    );
    if (amountPaidRwf === null) {
      blankOrInvalidAmountRecords++;
    }

    const quantityPurchased = parseStrictQuantity(
      getExactField(raw, EXPENSE_COLUMNS.QUANTITY_PURCHASED)
    );

    records.push({
      submissionId,
      respondentId: getExactField(raw, EXPENSE_COLUMNS.RESPONDENT_ID),
      submittedAt: getExactField(raw, EXPENSE_COLUMNS.SUBMITTED_AT),
      dateOfExpense,
      expenseType: cleanDisplayText(getExactField(raw, EXPENSE_COLUMNS.EXPENSE_TYPE)),
      fixedExpenseCategory: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.FIXED_EXPENSE_CATEGORY)
      ),
      whatExactlyPaidFor: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.WHAT_EXACTLY_PAID_FOR)
      ),
      otherExpenseCategory: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.OTHER_EXPENSE_CATEGORY)
      ),
      whatExactlyPurchased: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.WHAT_EXACTLY_PURCHASED)
      ),
      productsOrAccessoriesPurchased: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.PRODUCTS_OR_ACCESSORIES_PURCHASED)
      ),
      quantityPurchased,
      allowancePurpose: cleanDisplayText(getExactField(raw, EXPENSE_COLUMNS.ALLOWANCE_PURPOSE)),
      allowanceRecipient: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.ALLOWANCE_RECIPIENT)
      ),
      businessDepartment: cleanDisplayText(
        getExactField(raw, EXPENSE_COLUMNS.BUSINESS_DEPARTMENT)
      ),
      amountPaidRwf,
      paymentMethod: cleanDisplayText(getExactField(raw, EXPENSE_COLUMNS.PAYMENT_METHOD)),
      paidBy: cleanDisplayText(getExactField(raw, EXPENSE_COLUMNS.PAID_BY)),
      recipient: cleanDisplayText(getExactField(raw, EXPENSE_COLUMNS.RECIPIENT)),
      additionalNotes: cleanDisplayText(getExactField(raw, EXPENSE_COLUMNS.ADDITIONAL_NOTES)),
      rawFields: toStringRawFields(raw),
    });
  }

  return {
    records,
    stats: {
      totalRawRows: rawRows.length,
      emptyRowsExcluded,
      missingSubmissionIdRows,
      duplicateSubmissionIdRowsExcluded,
      validUniqueRecords: records.length,
      blankOrInvalidDateRecords,
      blankOrInvalidAmountRecords,
    },
  };
}

export function toOperationalIncomeProjection(rec: IncomeRecord): OperationalIncomeRecord {
  return {
    submissionId: rec.submissionId,
    date: rec.datePaymentReceived,
    businessActivity: rec.businessActivity,
    hasCustomerName: rec.customerName.trim().length > 0,
    customerType: rec.customerType,
    serviceLocation: rec.serviceLocation,
    hasHairBraiding: rec.hasHairBraiding,
    hasHairWashingOnly: rec.hasHairWashingOnly,
    hasHairTreatmentOrRelaxing: rec.hasHairTreatmentOrRelaxing,
    hasHairProductsSale: rec.hasHairProductsSale,
    hasHairAccessoriesSale: rec.hasHairAccessoriesSale,
    hasOtherSalonService: rec.hasOtherSalonService,
  };
}

export function toOperationalExpenseProjection(rec: ExpenseRecord): OperationalExpenseRecord {
  return {
    submissionId: rec.submissionId,
    date: rec.dateOfExpense,
  };
}

let cachedSampleIngested: {
  income: ReturnType<typeof ingestIncomeRows>;
  expense: ReturnType<typeof ingestExpenseRows>;
} | null = null;

function getIngestedSampleBundle() {
  if (!cachedSampleIngested) {
    const raw = buildSampleRawWorksheetRows();
    cachedSampleIngested = {
      income: ingestIncomeRows(raw.rawIncomeRows),
      expense: ingestExpenseRows(raw.rawExpenseRows),
    };
  }
  return cachedSampleIngested;
}

/**
 * Clean BI Data Service Layer:
 * Feeds live Master Google Spreadsheet rows (`Income_Data` & `Expesence_Data`) or clearly-labelled
 * Sample Development rows through the exact same strict data-dictionary ingestion pipeline.
 */
export async function loadBiDataset(params: {
  authorizedFetch: (url: string, init?: RequestInit) => Promise<Response>;
  includeFinancials: boolean;
}): Promise<BiDataset> {
  const { authorizedFetch, includeFinancials } = params;

  try {
    const response = await authorizedFetch('/api/analytics/dataset', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (response.ok) {
      const payload = (await response.json()) as BackendAnalyticsDatasetResponse;
      if (payload.hasLiveData) {
        const incomeIngested = ingestIncomeRows(payload.incomeRecords.map((r) => r.rawFields));
        const allowFinancials = includeFinancials && payload.canViewFinancials;

        let expenseRecords: ExpenseRecord[] = [];
        let operationalExpenseRecords: OperationalExpenseRecord[] = [];
        let expenseStats: WorksheetQualityStats;

        if (allowFinancials) {
          const expIngested = ingestExpenseRows(payload.expenseRecords.map((r) => r.rawFields));
          expenseRecords = expIngested.records;
          operationalExpenseRecords = expIngested.records.map(toOperationalExpenseProjection);
          expenseStats = expIngested.stats;
        } else {
          // Deduplicate non-financial expense operational records for Staff Home Dashboard counts
          const seen = new Set<string>();
          let missing = 0;
          let dupes = 0;
          let blankDate = 0;
          const rawOpExp = payload.expenseOperationalRecords ?? [];
          for (const item of rawOpExp) {
            const subId = item.submissionId?.trim() ?? '';
            if (!subId) {
              missing++;
              continue;
            }
            const key = normalizeGroupingKey(subId);
            if (seen.has(key)) {
              dupes++;
              continue;
            }
            seen.add(key);
            const dt = parseStrictTransactionDate(item.normalizedDate);
            if (!dt) blankDate++;
            operationalExpenseRecords.push({ submissionId: subId, date: dt });
          }
          expenseStats = {
            totalRawRows: rawOpExp.length,
            emptyRowsExcluded: 0,
            missingSubmissionIdRows: missing,
            duplicateSubmissionIdRowsExcluded: dupes,
            validUniqueRecords: operationalExpenseRecords.length,
            blankOrInvalidDateRecords: blankDate,
            blankOrInvalidAmountRecords: 0,
          };
        }

        return {
          mode: 'live_master_sheet',
          sourceLabel: 'Master Google Spreadsheet (Live Synced Data)',
          spreadsheetId: payload.spreadsheetId || MASTER_SPREADSHEET_ID,
          incomeWorksheet: INCOME_WORKSHEET_NAME,
          expenseWorksheet: EXPENSE_WORKSHEET_NAME,
          syncedAt: payload.syncedAt,
          qualityAudit: {
            income: incomeIngested.stats,
            expense: expenseStats,
          },
          operationalIncomeRecords: incomeIngested.records.map(toOperationalIncomeProjection),
          operationalExpenseRecords,
          incomeRecords: allowFinancials ? incomeIngested.records : [],
          expenseRecords,
        };
      }
    }
  } catch {
    // Gracefully fall back to sample development data when live sync is not yet active
  }

  const sample = getIngestedSampleBundle();
  return {
    mode: 'sample_development',
    sourceLabel: 'Sample Development Data (Pending Master Google Spreadsheet Connection)',
    spreadsheetId: MASTER_SPREADSHEET_ID,
    incomeWorksheet: INCOME_WORKSHEET_NAME,
    expenseWorksheet: EXPENSE_WORKSHEET_NAME,
    syncedAt: null,
    qualityAudit: {
      income: sample.income.stats,
      expense: sample.expense.stats,
    },
    operationalIncomeRecords: sample.income.records.map(toOperationalIncomeProjection),
    operationalExpenseRecords: sample.expense.records.map(toOperationalExpenseProjection),
    incomeRecords: includeFinancials ? sample.income.records : [],
    expenseRecords: includeFinancials ? sample.expense.records : [],
  };
}
