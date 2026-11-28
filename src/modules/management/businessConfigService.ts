import { doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { auth, db } from '../auth/firebase';
import { handleFirestoreError, OperationType } from '../auth/firestoreError';

const BUSINESS_CONFIG_PATH = 'business_config/default';

export const ALLOWED_DIVISIONS = [
  'Salon Operations',
  'Hairdressing School',
  'Home Services',
  'Retail Products',
] as const;

export type BusinessDivision = (typeof ALLOWED_DIVISIONS)[number];

export interface BusinessConfig {
  businessName: string;
  country: string;
  city: string;
  currency: string;
  timezone: string;
  divisions: BusinessDivision[];
  updatedAt: Timestamp | null;
  updatedByUid: string | null;
}

export const DEFAULT_BUSINESS_CONFIG: BusinessConfig = {
  businessName: 'THEE HAIR GURU',
  country: 'Rwanda',
  city: 'Kigali',
  currency: 'RWF',
  timezone: 'Africa/Kigali',
  divisions: ['Salon Operations', 'Hairdressing School'],
  updatedAt: null,
  updatedByUid: null,
};

const VALID_DIVISION_SET = new Set<string>(ALLOWED_DIVISIONS);

export function subscribeToBusinessConfig(
  onData: (config: BusinessConfig) => void,
  onError: (message: string) => void
): () => void {
  const ref = doc(db, 'business_config', 'default');

  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(DEFAULT_BUSINESS_CONFIG);
        return;
      }

      const data = snapshot.data();
      const rawDivisions = Array.isArray(data.divisions) ? data.divisions : DEFAULT_BUSINESS_CONFIG.divisions;
      const divisions = rawDivisions.filter(
        (d): d is BusinessDivision => typeof d === 'string' && VALID_DIVISION_SET.has(d)
      );

      onData({
        businessName:
          typeof data.businessName === 'string' && data.businessName.trim()
            ? data.businessName
            : DEFAULT_BUSINESS_CONFIG.businessName,
        country:
          typeof data.country === 'string' && data.country.trim()
            ? data.country
            : DEFAULT_BUSINESS_CONFIG.country,
        city: typeof data.city === 'string' ? data.city : DEFAULT_BUSINESS_CONFIG.city,
        currency:
          typeof data.currency === 'string' && data.currency.trim()
            ? data.currency
            : DEFAULT_BUSINESS_CONFIG.currency,
        timezone:
          typeof data.timezone === 'string' && data.timezone.trim()
            ? data.timezone
            : DEFAULT_BUSINESS_CONFIG.timezone,
        divisions: divisions.length > 0 ? divisions : [...DEFAULT_BUSINESS_CONFIG.divisions],
        updatedAt: (data.updatedAt as Timestamp | null) ?? null,
        updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : null,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, BUSINESS_CONFIG_PATH);
      } catch {
        onError('Unable to load business configuration from central backend.');
      }
    }
  );
}

export async function saveBusinessConfig(input: {
  businessName: string;
  country: string;
  city: string;
  currency: string;
  timezone: string;
  divisions: BusinessDivision[];
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication is required to update business configuration.');
  }

  const businessName = input.businessName.trim().slice(0, 120);
  const country = input.country.trim().slice(0, 80);
  const city = input.city.trim().slice(0, 80);
  const currency = input.currency.trim().toUpperCase().slice(0, 10);
  const timezone = input.timezone.trim().slice(0, 64);
  const divisions = Array.from(new Set(input.divisions)).filter((d) => VALID_DIVISION_SET.has(d));

  if (!businessName) throw new Error('Business name is required.');
  if (!country) throw new Error('Country is required.');
  if (!/^[A-Z]{3,10}$/.test(currency)) {
    throw new Error('Currency must be a valid uppercase ISO code (e.g. RWF).');
  }
  if (!timezone) throw new Error('Timezone is required.');
  if (divisions.length === 0) throw new Error('Select at least one operating division.');

  const ref = doc(db, 'business_config', 'default');

  try {
    await setDoc(ref, {
      businessName,
      country,
      city,
      currency,
      timezone,
      divisions,
      updatedAt: serverTimestamp(),
      updatedByUid: currentUser.uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, BUSINESS_CONFIG_PATH);
  }
}
