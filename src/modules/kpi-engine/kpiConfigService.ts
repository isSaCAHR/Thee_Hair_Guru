import { doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { auth, db } from '../auth/firebase';
import { handleFirestoreError, OperationType } from '../auth/firestoreError';
import { ALL_OPERATIONAL_KPI_IDS } from './operationalKpiRegistry';
import type { OperationalKpiId } from './types';

const KPI_CONFIG_PATH = 'kpi_config/default';

export interface KpiVisibilityConfig {
  enabledKpiIds: OperationalKpiId[];
  updatedAt: Timestamp | null;
  updatedByUid: string | null;
}

const VALID_KPI_SET = new Set<string>(ALL_OPERATIONAL_KPI_IDS);

/**
 * Maps legacy pre-data-dictionary KPI IDs to the canonical 16 strict KPI IDs so
 * previously saved Firestore documents continue working seamlessly.
 */
const LEGACY_KPI_ALIASES: Record<string, OperationalKpiId> = {
  salon_services_delivered: 'salon_services',
  product_sales_activity: 'hair_products_sales_activity',
  hair_accessories_sales: 'hair_accessories_sales_activity',
};

export function subscribeToKpiConfig(
  onData: (config: KpiVisibilityConfig) => void,
  onError: (message: string) => void
): () => void {
  const ref = doc(db, 'kpi_config', 'default');

  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData({
          enabledKpiIds: [...ALL_OPERATIONAL_KPI_IDS],
          updatedAt: null,
          updatedByUid: null,
        });
        return;
      }

      const data = snapshot.data();
      const rawIds = Array.isArray(data.enabledKpiIds)
        ? data.enabledKpiIds
        : ALL_OPERATIONAL_KPI_IDS;

      const mapped = new Set<OperationalKpiId>();
      let sawLegacyId = false;

      for (const rawId of rawIds) {
        if (typeof rawId !== 'string') continue;
        if (VALID_KPI_SET.has(rawId)) {
          mapped.add(rawId as OperationalKpiId);
        } else if (LEGACY_KPI_ALIASES[rawId]) {
          mapped.add(LEGACY_KPI_ALIASES[rawId]);
          sawLegacyId = true;
        }
      }

      // If config was saved under the older 10/11-KPI schema, enable the full 16 strict KPIs by default
      // until an administrator explicitly saves their updated selection.
      const finalIds =
        sawLegacyId || mapped.size === 0 ? [...ALL_OPERATIONAL_KPI_IDS] : Array.from(mapped);

      onData({
        enabledKpiIds: finalIds,
        updatedAt: (data.updatedAt as Timestamp | null) ?? null,
        updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : null,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, KPI_CONFIG_PATH);
      } catch {
        onError('Unable to load KPI visibility configuration.');
      }
    }
  );
}

export async function saveKpiVisibilityConfig(enabledKpiIds: OperationalKpiId[]): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication is required to update KPI configuration.');
  }

  const deduped = Array.from(new Set(enabledKpiIds)).filter((id) => VALID_KPI_SET.has(id));
  const ref = doc(db, 'kpi_config', 'default');

  try {
    await setDoc(ref, {
      enabledKpiIds: deduped,
      updatedAt: serverTimestamp(),
      updatedByUid: currentUser.uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, KPI_CONFIG_PATH);
  }
}
