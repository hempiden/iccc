import { sanitizeFirestoreId } from '../utils/ids';

/**
 * Browser-storage key names. Every key is scoped to one signed-in user so
 * two people sharing a computer never see each other's data.
 */
const LEGACY_SHARED_KEYS = [
  'dhl_voc_local_survey_records',
  'dhl_voc_topic_sentiment_records',
  'dhl_voc_topic_highlights',
  'dhl_voc_topic_sentiment_v',
  'dhl_voc_ta_start_date',
  'dhl_voc_ta_end_date',
  'dhl_voc_read_notifications',
  'dhl_voc_current_user',
];
export function getUserVoCStorageKey(userId: string): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_records`;
}

export function getUserTopicStorageKey(userId: string): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_topic_records`;
}

export function getUserHighlightsStorageKey(userId: string): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_topic_highlights`;
}

export function getUserDateFilterKey(userId: string, bound: 'start' | 'end'): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_ta_${bound}_date`;
}

export function getUserDashboardDatesKey(userId: string): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_dashboard_dates`;
}

export function getUserNotificationsStorageKey(userId: string): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_read_notifications`;
}

/**
 * Removes legacy unscoped localStorage keys so shared browser state
 * from before per-user bucketing can never bleed into another user's workspace.
 */
export function clearLegacySharedStorage(): void {
  try {
    LEGACY_SHARED_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore storage errors
  }
}

// =============================================================================
// BLUEPRINT-ALIGNED SANITIZERS (Matches firebase-blueprint.json & firestore.rules)
// =============================================================================

/** IndexedDB keys (see localVault.ts) for each user's data on this computer. */
export const vaultKeys = {
  voc: (userId: string) => `voc:${userId}`,
  topic: (userId: string) => `topic:${userId}`,
  highlights: (userId: string) => `highlights:${userId}`,
  cloudMoved: (userId: string) => `cloud-moved:${userId}`,
};

/** Presentation mode: which NPS groups and which cases the user chose to present. */
export function getUserPresentationKey(userId: string): string {
  return `dhl_voc_bucket_${sanitizeFirestoreId(userId, 'user')}_presentation`;
}
