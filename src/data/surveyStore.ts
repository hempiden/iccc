/**
 * Survey store: the ONLY place survey (VoC) records, topic records and topic
 * highlights are read and written. Everything is kept in this browser's
 * IndexedDB on this computer; nothing here talks to a server.
 */
import { VoCRecord, TopicSentimentRecord, TopicHighlightSummary } from '../types';
import { vaultGet, vaultSet, vaultDelete } from './localVault';
import { sanitizeFirestoreId } from '../utils/ids';
import {
  clearLegacySharedStorage,
  getUserVoCStorageKey,
  getUserTopicStorageKey,
  getUserHighlightsStorageKey,
  getUserNotificationsStorageKey,
  vaultKeys,
} from './storageKeys';
import { DEFAULT_INITIAL_COLLEAGUES } from '../services/accounts';
import { ensureCloudDataMoved } from './cloudMigration';

// =============================================================================
// PRIVATE USER VOC SURVEY BUCKET — LOCAL ONLY
// Uploaded survey records stay in this browser's IndexedDB on this computer.
// They are never written to Firestore or any other server.
// =============================================================================
type LocalVoCRecord = VoCRecord & { ownerId: string; updatedAt: string };

/**
 * Prepares a record for local storage. Unlike the old cloud path, nothing is
 * cut short and every column is kept; only the owner tag and timestamp are added.
 */
function toLocalRecord(record: VoCRecord, userId: string): LocalVoCRecord {
  const id = String(record.id ?? '').trim() || sanitizeFirestoreId(undefined, 'voc');
  return {
    ...JSON.parse(JSON.stringify(record)),
    id,
    ownerId: userId,
    updatedAt: new Date().toISOString(),
  };
}

/** Removes old browser-cache copies left by the previous cloud version. */
function dropLegacyCache(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Fetches ONLY the signed-in user's records from this computer. The first call
 * after sign-in waits for the one-time move of old cloud data (cloudMigration.ts).
 */
export async function fetchVoCRecords(userId: string): Promise<VoCRecord[]> {
  if (!userId) return [];
  await ensureCloudDataMoved(userId);
  dropLegacyCache(getUserVoCStorageKey(userId));
  const stored = await vaultGet<LocalVoCRecord[]>(vaultKeys.voc(userId));
  return Array.isArray(stored) ? stored : [];
}

/** Saves or updates a single record on this computer. */
export async function saveVoCRecord(userId: string, record: VoCRecord): Promise<VoCRecord> {
  if (!userId) throw new Error('Cannot save VoC record without authenticated userId.');
  const local = toLocalRecord(record, userId);
  const existing = await fetchVoCRecords(userId);
  const idx = existing.findIndex((r) => r.id === local.id);
  if (idx >= 0) existing[idx] = local;
  else existing.push(local);
  await vaultSet(vaultKeys.voc(userId), existing);
  return local;
}

function dedupeById(records: VoCRecord[], userId: string): LocalVoCRecord[] {
  const map = new Map<string, LocalVoCRecord>();
  records.forEach((r) => {
    const local = toLocalRecord(r, userId);
    map.set(local.id, local);
  });
  return Array.from(map.values());
}

/**
 * Replaces the user's records with the uploaded ones in ONE local transaction:
 * either all new records are saved, or the previous data stays as it was.
 */
export async function batchSaveVoCRecords(userId: string, records: VoCRecord[]): Promise<VoCRecord[]> {
  if (!userId) throw new Error('Cannot save batch records without authenticated userId.');
  const unique = dedupeById(records, userId);
  await vaultSet(vaultKeys.voc(userId), unique);
  return unique;
}

/** Appends/merges uploaded records (same ID = updated) in one local transaction. */
export async function appendVoCRecords(userId: string, newRecords: VoCRecord[]): Promise<VoCRecord[]> {
  if (!userId) throw new Error('Cannot append records without authenticated userId.');
  const existing = await fetchVoCRecords(userId);
  const combinedMap = new Map<string, VoCRecord>();
  existing.forEach((r) => combinedMap.set(r.id, r));
  dedupeById(newRecords, userId).forEach((r) => combinedMap.set(r.id, r));
  const combined = Array.from(combinedMap.values());
  await vaultSet(vaultKeys.voc(userId), combined);
  return combined;
}

/** Deletes ALL of the user's records from this computer. */
export async function clearVoCRecords(userId: string): Promise<void> {
  if (!userId) return;
  // Store an empty list (not delete): an empty list still counts as "this computer has data".
  await vaultSet(vaultKeys.voc(userId), []);
  dropLegacyCache(getUserVoCStorageKey(userId));
}

/** Deletes specific records from this computer. */
export async function deleteVoCRecords(userId: string, ids: string[]): Promise<void> {
  if (!userId || !ids || ids.length === 0) return;
  const idSet = new Set(ids);
  const existing = await fetchVoCRecords(userId);
  await vaultSet(vaultKeys.voc(userId), existing.filter((r) => !idSet.has(r.id)));
}

/** Loads sample demo records into the user's local bucket. */
export async function seedUserSampleData(
  userId: string,
  defaultSampleRecords: VoCRecord[]
): Promise<VoCRecord[]> {
  if (!userId) return [];
  return batchSaveVoCRecords(userId, defaultSampleRecords);
}

// =============================================================================
// PRIVATE USER TEXT ANALYTICS BUCKET — LOCAL ONLY (IndexedDB on this computer)
// =============================================================================
export async function fetchTopicRecords(userId: string): Promise<TopicSentimentRecord[]> {
  if (!userId) return [];
  await ensureCloudDataMoved(userId);
  const stored = await vaultGet<TopicSentimentRecord[]>(vaultKeys.topic(userId));
  return Array.isArray(stored) ? stored : [];
}

export async function replaceTopicRecords(
  userId: string,
  records: TopicSentimentRecord[]
): Promise<TopicSentimentRecord[]> {
  if (!userId) return [];
  const map = new Map<string, TopicSentimentRecord & { ownerId: string }>();
  records.forEach((r) => {
    const copy = { ...JSON.parse(JSON.stringify(r)), ownerId: userId };
    map.set(String(copy.id), copy);
  });
  const unique = Array.from(map.values());
  await vaultSet(vaultKeys.topic(userId), unique);
  return unique;
}

export async function fetchTopicHighlights(
  userId: string
): Promise<{ top3: TopicHighlightSummary[]; bottom3: TopicHighlightSummary[] } | null> {
  if (!userId) return null;
  await ensureCloudDataMoved(userId);
  const data = await vaultGet<{ top3?: TopicHighlightSummary[]; bottom3?: TopicHighlightSummary[] }>(
    vaultKeys.highlights(userId)
  );
  if (data && Array.isArray(data.top3) && Array.isArray(data.bottom3)) {
    return { top3: data.top3, bottom3: data.bottom3 };
  }
  return null;
}

export async function saveTopicHighlights(
  userId: string,
  highlights: { top3: TopicHighlightSummary[]; bottom3: TopicHighlightSummary[] }
): Promise<void> {
  if (!userId) return;
  await vaultSet(vaultKeys.highlights(userId), JSON.parse(JSON.stringify(highlights)));
  try {
    localStorage.setItem(getUserHighlightsStorageKey(userId), JSON.stringify(highlights));
  } catch {
    // ignore
  }
}


// =============================================================================
// ADMIN-MANAGED COLLEAGUE DIRECTORY (/colleagues/{colleagueId})
/**
 * Resets ONLY the signed-in user's private bucket to the sample dataset
 * without affecting any other user's isolated data bucket.
 */
export async function resetAllDataToSampleData(
  userId: string,
  sampleRecords: VoCRecord[]
): Promise<{ vocCount: number; colleagueCount: number }> {
  const saved = await seedUserSampleData(userId, sampleRecords);
  clearLegacySharedStorage();

  try {
    await vaultDelete(vaultKeys.topic(userId));
    await vaultDelete(vaultKeys.highlights(userId));
  } catch {
    // ignore
  }

  try {
    localStorage.removeItem(getUserTopicStorageKey(userId));
    localStorage.removeItem(getUserHighlightsStorageKey(userId));
    localStorage.removeItem(getUserNotificationsStorageKey(userId));
  } catch {
    // ignore
  }

  return {
    vocCount: saved.length,
    colleagueCount: DEFAULT_INITIAL_COLLEAGUES.length,
  };
}

