import type { DawaiAppState } from '../types/dawai.ts';

export function addDaysISO(baseDate: Date, days: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Returns a clean, empty DAWAI network state with zero demo or mock records.
 */
export function createEmptyDawaiState(): DawaiAppState {
  return {
    facilities: [],
    medicines: [],
    batches: [],
    consumption: [],
    transfers: [],
    purchaseOrders: [],
    auditLogs: [],
    readAlertIds: [],
    dismissedRecommendationKeys: [],
  };
}
