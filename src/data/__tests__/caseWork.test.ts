import { describe, expect, it } from 'vitest';
import { VoCRecord } from '../../types';
import { mergeUploadedRecord, normaliseStatus, readDateWindow, resolveDateWindow } from '../caseWork';

const base = (extra: Partial<VoCRecord>): VoCRecord =>
  ({ id: '1', likelihood: 3, category: 'Detractor', comment: '', actionDetailsRaw: '', timeline: [], owner: '', status: 'New', ...extra }) as VoCRecord;

describe('normaliseStatus', () => {
  it('ignores case and spacing', () => {
    expect(normaliseStatus('closed')).toBe('Completed');
    expect(normaliseStatus('IN PROGRESS')).toBe('In Progress');
    expect(normaliseStatus('Open')).toBe('New');
  });
  it('returns null for values it does not know', () => {
    expect(normaliseStatus('Escalated to HQ')).toBeNull();
    expect(normaliseStatus('')).toBeNull();
  });
});

describe('mergeUploadedRecord', () => {
  const mine = base({ status: 'Completed', owner: 'Panha Chhun', deadline: '14 Nov', actionSummary: 'Called back' });
  const fresh = base({ status: 'New', owner: 'Rothana Art', deadline: undefined, comment: 'updated text' });

  it('keeps the team case work when the survey export is uploaded again', () => {
    const m = mergeUploadedRecord(mine, fresh, false);
    expect(m.status).toBe('Completed');
    expect(m.owner).toBe('Panha Chhun');
    expect(m.deadline).toBe('14 Nov');
    expect(m.actionSummary).toBe('Called back');
    expect(m.comment).toBe('updated text');
  });

  it('takes the file owner when nobody was assigned yet', () => {
    const m = mergeUploadedRecord(base({ owner: '' }), fresh, false);
    expect(m.owner).toBe('Rothana Art');
  });

  it('restores everything from a workspace backup', () => {
    expect(mergeUploadedRecord(mine, fresh, true)).toBe(fresh);
  });

  it('uses the upload as is for a new record', () => {
    expect(mergeUploadedRecord(undefined, fresh, false)).toBe(fresh);
  });
});

describe('date window', () => {
  it('open ends follow the data', () => {
    expect(resolveDateWindow(readDateWindow(null), 10, 50)).toEqual({ start: 10, end: 50 });
  });
  it('keeps a saved window and clamps it to the data', () => {
    expect(resolveDateWindow({ start: 20, end: 99 }, 10, 50)).toEqual({ start: 20, end: 50 });
  });
  it('ignores a broken saved value', () => {
    expect(readDateWindow('nonsense')).toEqual({ start: null, end: null });
  });
});
