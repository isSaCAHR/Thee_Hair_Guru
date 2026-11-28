import type { Timestamp } from 'firebase/firestore';

export interface DailyScriptureRecord {
  configured: boolean;
  title: string;
  verse: string;
  reference: string;
  isActive: boolean;
  updatedAt: Timestamp | null;
  updatedByUid: string | null;
}

export const EMPTY_DAILY_SCRIPTURE: DailyScriptureRecord = {
  configured: false,
  title: '',
  verse: '',
  reference: '',
  isActive: false,
  updatedAt: null,
  updatedByUid: null,
};
