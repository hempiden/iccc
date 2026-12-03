/**
 * One-time move of OLD cloud survey data onto this computer, then deletion of
 * the cloud copy.
 *
 * Earlier versions of the dashboard saved survey rows, topic rows and topic
 * highlights in Firestore under /users/{uid}/... . Survey data now lives only
 * in this browser (see surveyStore.ts). The first time a person signs in on
 * the new version, this module:
 *
 *   1. reads their old cloud records (only their own; Firestore rules allow
 *      nothing else),
 *   2. saves them on this computer IF this computer has nothing yet for that
 *      kind of data (data already on this computer is newer and wins),
 *   3. reads them back from disk and checks the count,
 *   4. only then deletes the cloud copy, and remembers that it is done.
 *
 * If any step fails, nothing is deleted and it simply tries again at the next
 * sign-in. It never writes survey data TO the cloud.
 */
import { collection, doc, getDocs, writeBatch, type DocumentReference } from 'firebase/firestore/lite';
import { db } from '../utils/firebase';
import { vaultGet, vaultSet } from './localVault';
import { vaultKeys } from './storageKeys';

const CLOUD_KINDS = ['voc_records', 'topic_records', 'topic_highlights'] as const;
type CloudKind = (typeof CLOUD_KINDS)[number];

/** Firestore allows at most 500 writes per batch; stay well below it. */
const DELETE_BATCH = 400;

export interface CloudMoveResult {
  status: 'already-done' | 'nothing-in-cloud' | 'moved' | 'failed';
  /** Records copied onto this computer, per kind. */
  copied: Record<CloudKind, number>;
  /** Cloud documents deleted. */
  deleted: number;
  error?: string;
}

interface CloudMoveRecord {
  at: string;
  copied: Record<CloudKind, number>;
  deleted: number;
}

const inFlight = new Map<string, Promise<CloudMoveResult>>();

function emptyCounts(): Record<CloudKind, number> {
  return { voc_records: 0, topic_records: 0, topic_highlights: 0 };
}

/**
 * Runs the move at most once per user per page load; every caller waits for
 * the same run, so screens never read the computer's data half-way through.
 */
export function ensureCloudDataMoved(userId: string): Promise<CloudMoveResult> {
  if (!userId) return Promise.resolve({ status: 'nothing-in-cloud', copied: emptyCounts(), deleted: 0 });
  let run = inFlight.get(userId);
  if (!run) {
    run = moveOldCloudDataToThisComputer(userId).catch((err) => ({
      status: 'failed' as const,
      copied: emptyCounts(),
      deleted: 0,
      error: err instanceof Error ? err.message : String(err),
    }));
    inFlight.set(userId, run);
    // A failed run may be retried later in the same session.
    run.then((r) => {
      if (r.status === 'failed') inFlight.delete(userId);
    });
  }
  return run;
}

async function moveOldCloudDataToThisComputer(userId: string): Promise<CloudMoveResult> {
  const done = await vaultGet<CloudMoveRecord>(vaultKeys.cloudMoved(userId));
  if (done) return { status: 'already-done', copied: done.copied, deleted: done.deleted };

  // 1. Read everything first. If the cloud can't be read, stop: nothing changes.
  const cloud = {} as Record<CloudKind, { refs: DocumentReference[]; rows: Record<string, unknown>[] }>;
  for (const kind of CLOUD_KINDS) {
    const snap = await getDocs(collection(db, 'users', userId, kind));
    cloud[kind] = {
      refs: snap.docs.map((d) => d.ref),
      rows: snap.docs.map((d) => ({ ...d.data(), id: d.id })),
    };
  }

  const total = CLOUD_KINDS.reduce((n, k) => n + cloud[k].refs.length, 0);
  const copied = emptyCounts();
  if (total === 0) {
    await vaultSet<CloudMoveRecord>(vaultKeys.cloudMoved(userId), { at: new Date().toISOString(), copied, deleted: 0 });
    return { status: 'nothing-in-cloud', copied, deleted: 0 };
  }

  // 2 + 3. Copy onto this computer where it has nothing yet, then verify.
  await copyListIfEmpty(vaultKeys.voc(userId), cloud.voc_records.rows, userId, (n) => (copied.voc_records = n));
  await copyListIfEmpty(vaultKeys.topic(userId), cloud.topic_records.rows, userId, (n) => (copied.topic_records = n));

  const highlights = cloud.topic_highlights.rows.find((r) => r.id === 'default') ?? cloud.topic_highlights.rows[0];
  if (highlights) {
    const local = await vaultGet(vaultKeys.highlights(userId));
    if (!local && Array.isArray(highlights.top3) && Array.isArray(highlights.bottom3)) {
      await vaultSet(vaultKeys.highlights(userId), { top3: highlights.top3, bottom3: highlights.bottom3 });
      const back = await vaultGet<{ top3?: unknown[] }>(vaultKeys.highlights(userId));
      if (!back || !Array.isArray(back.top3)) throw new Error('Topic highlights did not save on this computer.');
      copied.topic_highlights = 1;
    }
  }

  // 4. Only now delete the cloud copy.
  const refs = CLOUD_KINDS.flatMap((k) => cloud[k].refs);
  for (let i = 0; i < refs.length; i += DELETE_BATCH) {
    const batch = writeBatch(db);
    refs.slice(i, i + DELETE_BATCH).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }

  await vaultSet<CloudMoveRecord>(vaultKeys.cloudMoved(userId), {
    at: new Date().toISOString(),
    copied,
    deleted: refs.length,
  });
  return { status: 'moved', copied, deleted: refs.length };
}

async function copyListIfEmpty(
  key: string,
  rows: Record<string, unknown>[],
  userId: string,
  setCount: (n: number) => void
): Promise<void> {
  if (rows.length === 0) return;
  const local = await vaultGet<unknown[]>(key);
  if (Array.isArray(local)) return; // this computer already has newer data
  const unique = new Map<string, Record<string, unknown>>();
  rows.forEach((r) => unique.set(String(r.id), { ...r, ownerId: userId }));
  const list = Array.from(unique.values());
  await vaultSet(key, list);
  const back = await vaultGet<unknown[]>(key);
  if (!Array.isArray(back) || back.length !== list.length) {
    throw new Error('Records did not save completely on this computer; the cloud copy was kept.');
  }
  setCount(list.length);
}
