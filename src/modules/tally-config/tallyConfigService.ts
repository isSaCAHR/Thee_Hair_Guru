import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../auth/firebase';
import { handleFirestoreError, OperationType } from '../auth/firestoreError';
import {
  EMPTY_TALLY_CONFIG_STATE,
  TALLY_FORM_NAMES,
  type TallyConfigState,
  type TallyFormKey,
} from './types';
import { validateTallyFormUrl } from './validation';

const TALLY_FORMS_COLLECTION = 'tallyForms';
const TALLY_FORMS_DOC_ID = 'config';
const TALLY_FORMS_PATH = `${TALLY_FORMS_COLLECTION}/${TALLY_FORMS_DOC_ID}`;

function parseTallyFormsSnapshot(snapshot: DocumentSnapshot): TallyConfigState {
  if (!snapshot.exists()) {
    return EMPTY_TALLY_CONFIG_STATE;
  }

  const data = snapshot.data();
  const updatedAt = (data.updatedAt as Timestamp | null) ?? null;
  const updatedBy = typeof data.updatedBy === 'string' ? data.updatedBy : null;

  const rawIncomeUrl = typeof data.incomeFormUrl === 'string' ? data.incomeFormUrl.trim() : '';
  const incomeValid =
    rawIncomeUrl.length > 0 && validateTallyFormUrl(rawIncomeUrl, 'Income Tally Form URL').valid;

  const rawExpenseUrl = typeof data.expenseFormUrl === 'string' ? data.expenseFormUrl.trim() : '';
  const expenseValid =
    rawExpenseUrl.length > 0 &&
    validateTallyFormUrl(rawExpenseUrl, 'Expense Tally Form URL').valid;

  return {
    income: {
      formKey: 'income',
      formName: TALLY_FORM_NAMES.income,
      url: incomeValid ? rawIncomeUrl : '',
      isActive: incomeValid && data.incomeFormActive === true,
      configured: incomeValid,
      updatedAt,
      updatedBy,
    },
    expense: {
      formKey: 'expense',
      formName: TALLY_FORM_NAMES.expense,
      url: expenseValid ? rawExpenseUrl : '',
      isActive: expenseValid && data.expenseFormActive === true,
      configured: expenseValid,
      updatedAt,
      updatedBy,
    },
  };
}

export function subscribeToTallyFormsConfig(
  onData: (state: TallyConfigState) => void,
  onError: (message: string) => void
): () => void {
  const ref = doc(db, TALLY_FORMS_COLLECTION, TALLY_FORMS_DOC_ID);

  return onSnapshot(
    ref,
    (snapshot) => {
      onData(parseTallyFormsSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, TALLY_FORMS_PATH);
      } catch {
        onError('Unable to load Tally Forms configuration from the central backend database.');
      }
    }
  );
}

export async function saveTallyFormUrl(params: {
  formKey: TallyFormKey;
  rawUrl: string;
  isActive: boolean;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator authentication is required to save Tally form URLs.');
  }

  const fieldLabel =
    params.formKey === 'income' ? 'Income Tally Form URL' : 'Expense Tally Form URL';
  const validation = validateTallyFormUrl(params.rawUrl, fieldLabel);

  if (!validation.valid) {
    throw new Error(validation.error ?? `${fieldLabel} is invalid.`);
  }

  const ref = doc(db, TALLY_FORMS_COLLECTION, TALLY_FORMS_DOC_ID);

  try {
    const existingSnap = await getDoc(ref);

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        incomeFormUrl: params.formKey === 'income' ? validation.normalized : '',
        expenseFormUrl: params.formKey === 'expense' ? validation.normalized : '',
        incomeFormActive: params.formKey === 'income' ? params.isActive : false,
        expenseFormActive: params.formKey === 'expense' ? params.isActive : false,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
    } else if (params.formKey === 'income') {
      await updateDoc(ref, {
        incomeFormUrl: validation.normalized,
        incomeFormActive: params.isActive,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
    } else {
      await updateDoc(ref, {
        expenseFormUrl: validation.normalized,
        expenseFormActive: params.isActive,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, TALLY_FORMS_PATH);
  }

  return validation.normalized;
}

export async function updateTallyFormActiveStatus(params: {
  formKey: TallyFormKey;
  isActive: boolean;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator authentication is required to update form status.');
  }

  const ref = doc(db, TALLY_FORMS_COLLECTION, TALLY_FORMS_DOC_ID);

  try {
    if (params.formKey === 'income') {
      await updateDoc(ref, {
        incomeFormActive: params.isActive,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
    } else {
      await updateDoc(ref, {
        expenseFormActive: params.isActive,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, TALLY_FORMS_PATH);
  }
}
