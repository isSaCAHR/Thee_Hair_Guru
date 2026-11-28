import type { Timestamp } from 'firebase/firestore';

export type TallyFormKey = 'income' | 'expense';

export type TallyFormName = 'Record Income' | 'Record Expense';

/**
 * Exact Firestore configuration structure stored at /tallyForms/config.
 */
export interface TallyFormsDocument {
  incomeFormUrl: string;
  expenseFormUrl: string;
  incomeFormActive: boolean;
  expenseFormActive: boolean;
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

export interface TallyFormRecord {
  formKey: TallyFormKey;
  formName: TallyFormName;
  url: string;
  isActive: boolean;
  configured: boolean;
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

export interface TallyConfigState {
  income: TallyFormRecord;
  expense: TallyFormRecord;
}

export const TALLY_FORM_NAMES: Record<TallyFormKey, TallyFormName> = {
  income: 'Record Income',
  expense: 'Record Expense',
};

export function createEmptyTallyFormRecord(formKey: TallyFormKey): TallyFormRecord {
  return {
    formKey,
    formName: TALLY_FORM_NAMES[formKey],
    url: '',
    isActive: false,
    configured: false,
    updatedAt: null,
    updatedBy: null,
  };
}

export const EMPTY_TALLY_CONFIG_STATE: TallyConfigState = {
  income: createEmptyTallyFormRecord('income'),
  expense: createEmptyTallyFormRecord('expense'),
};
