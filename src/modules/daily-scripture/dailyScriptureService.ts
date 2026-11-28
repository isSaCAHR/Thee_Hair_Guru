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
import { EMPTY_DAILY_SCRIPTURE, type DailyScriptureRecord } from './types';
import { validateDailyScriptureInput } from './validation';

const DAILY_SCRIPTURE_COLLECTION = 'daily_scripture';
const DAILY_SCRIPTURE_DOC_ID = 'active';
const DAILY_SCRIPTURE_PATH = `${DAILY_SCRIPTURE_COLLECTION}/${DAILY_SCRIPTURE_DOC_ID}`;

function parseDailyScriptureSnapshot(snapshot: DocumentSnapshot): DailyScriptureRecord {
  if (!snapshot.exists()) {
    return EMPTY_DAILY_SCRIPTURE;
  }

  const data = snapshot.data();
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const verse = typeof data.verse === 'string' ? data.verse.trim() : '';
  const reference = typeof data.reference === 'string' ? data.reference.trim() : '';
  const configured = title.length > 0 && verse.length > 0 && reference.length > 0;

  return {
    configured,
    title,
    verse,
    reference,
    isActive: configured && data.isActive === true,
    updatedAt: (data.updatedAt as Timestamp | null) ?? null,
    updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : null,
  };
}

export function subscribeToDailyScripture(
  onData: (record: DailyScriptureRecord) => void,
  onError: (message: string) => void
): () => void {
  const ref = doc(db, DAILY_SCRIPTURE_COLLECTION, DAILY_SCRIPTURE_DOC_ID);

  return onSnapshot(
    ref,
    (snapshot) => {
      onData(parseDailyScriptureSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, DAILY_SCRIPTURE_PATH);
      } catch {
        onError('Unable to load daily scripture from the central database.');
      }
    }
  );
}

export async function saveDailyScripture(params: {
  title: string;
  verse: string;
  reference: string;
  isActive: boolean;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator authentication is required to save the daily scripture.');
  }

  const validation = validateDailyScriptureInput({
    title: params.title,
    verse: params.verse,
    reference: params.reference,
  });

  if (!validation.valid) {
    throw new Error(validation.error ?? 'Daily scripture details are invalid.');
  }

  const ref = doc(db, DAILY_SCRIPTURE_COLLECTION, DAILY_SCRIPTURE_DOC_ID);

  try {
    const existingSnap = await getDoc(ref);
    const payload = {
      title: validation.normalized.title,
      verse: validation.normalized.verse,
      reference: validation.normalized.reference,
      isActive: params.isActive,
      updatedAt: serverTimestamp(),
      updatedByUid: currentUser.uid,
    };

    if (!existingSnap.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, DAILY_SCRIPTURE_PATH);
  }
}

export async function updateDailyScriptureStatus(isActive: boolean): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator authentication is required to update scripture status.');
  }

  const ref = doc(db, DAILY_SCRIPTURE_COLLECTION, DAILY_SCRIPTURE_DOC_ID);

  try {
    await updateDoc(ref, {
      isActive,
      updatedAt: serverTimestamp(),
      updatedByUid: currentUser.uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, DAILY_SCRIPTURE_PATH);
  }
}
