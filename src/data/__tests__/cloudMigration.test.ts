import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// --- Fake Firestore (lite) -------------------------------------------------
const cloud: Record<string, Record<string, Record<string, unknown>>> = {};
const deleted: string[] = [];
let readFails = false;

vi.mock('../../utils/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore/lite', () => ({
  collection: (_db: unknown, ...path: string[]) => path.join('/'),
  getDocs: async (path: string) => {
    if (readFails) throw new Error('offline');
    const docs = Object.entries(cloud[path] ?? {}).map(([id, data]) => ({
      id,
      ref: `${path}/${id}`,
      data: () => data,
    }));
    return { docs };
  },
  writeBatch: () => {
    const pending: string[] = [];
    return {
      delete: (ref: string) => pending.push(ref),
      commit: async () => {
        pending.forEach((ref) => {
          deleted.push(ref);
          const [, uid, kind, id] = ref.split('/');
          delete cloud[`users/${uid}/${kind}`][id];
        });
      },
    };
  },
}));

const { ensureCloudDataMoved } = await import('../cloudMigration');
const store = await import('../surveyStore');
const { vaultSet } = await import('../localVault');
const { vaultKeys } = await import('../storageKeys');

let n = 0;
let uid = '';
beforeEach(() => {
  uid = `user${++n}`;
  deleted.length = 0;
  readFails = false;
});

function putCloud(kind: string, id: string, data: Record<string, unknown>) {
  const key = `users/${uid}/${kind}`;
  cloud[key] = cloud[key] ?? {};
  cloud[key][id] = data;
}

describe('one-time move of old cloud data', () => {
  it('copies cloud records onto the computer, checks them, then deletes the cloud copy', async () => {
    putCloud('voc_records', 'a', { comment: 'one' });
    putCloud('voc_records', 'b', { comment: 'two' });
    putCloud('topic_records', 't1', { topicTheme: 'Delivery' });
    putCloud('topic_highlights', 'default', { top3: [{ x: 1 }], bottom3: [] });

    const result = await ensureCloudDataMoved(uid);

    expect(result.status).toBe('moved');
    expect(result.copied).toEqual({ voc_records: 2, topic_records: 1, topic_highlights: 1 });
    expect(result.deleted).toBe(4);
    expect(deleted).toHaveLength(4);

    const local = await store.fetchVoCRecords(uid);
    expect(local.map((r) => r.id).sort()).toEqual(['a', 'b']);
    expect(await store.fetchTopicRecords(uid)).toHaveLength(1);
    expect(await store.fetchTopicHighlights(uid)).toEqual({ top3: [{ x: 1 }], bottom3: [] });
  });

  it('keeps newer data already on this computer, and still empties the cloud', async () => {
    await vaultSet(vaultKeys.voc(uid), [{ id: 'local', comment: 'newer' }]);
    putCloud('voc_records', 'old', { comment: 'older' });

    const result = await ensureCloudDataMoved(uid);

    expect(result.status).toBe('moved');
    expect(result.copied.voc_records).toBe(0);
    expect(deleted).toEqual([`users/${uid}/voc_records/old`]);
    expect((await store.fetchVoCRecords(uid)).map((r) => r.id)).toEqual(['local']);
  });

  it('deletes nothing when the cloud cannot be read, and tries again later', async () => {
    putCloud('voc_records', 'a', { comment: 'one' });
    readFails = true;

    const first = await ensureCloudDataMoved(uid);
    expect(first.status).toBe('failed');
    expect(deleted).toHaveLength(0);

    readFails = false;
    const second = await ensureCloudDataMoved(uid);
    expect(second.status).toBe('moved');
    expect(deleted).toHaveLength(1);
  });

  it('runs only once per person', async () => {
    putCloud('voc_records', 'a', { comment: 'one' });
    await ensureCloudDataMoved(uid);
    putCloud('voc_records', 'late', { comment: 'should stay' });
    // A fresh page load (new module state) must still remember it is done.
    vi.resetModules();
    const again = await import('../cloudMigration');
    expect((await again.ensureCloudDataMoved(uid)).status).toBe('already-done');
  });

  it('does nothing when the cloud is already empty', async () => {
    const result = await ensureCloudDataMoved(uid);
    expect(result.status).toBe('nothing-in-cloud');
    expect(await store.fetchVoCRecords(uid)).toEqual([]);
  });
});

describe('survey store on this computer', () => {
  it('replace, append (same id = update), delete and clear', async () => {
    await store.batchSaveVoCRecords(uid, [{ id: 'a', comment: '1' } as never, { id: 'a', comment: 'dup' } as never]);
    expect(await store.fetchVoCRecords(uid)).toHaveLength(1);

    const merged = await store.appendVoCRecords(uid, [{ id: 'a', comment: 'new' } as never, { id: 'b' } as never]);
    expect(merged).toHaveLength(2);
    expect(merged.find((r) => r.id === 'a')?.comment).toBe('new');

    await store.deleteVoCRecords(uid, ['a']);
    expect((await store.fetchVoCRecords(uid)).map((r) => r.id)).toEqual(['b']);

    await store.clearVoCRecords(uid);
    expect(await store.fetchVoCRecords(uid)).toEqual([]);
  });
});
