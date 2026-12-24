import { describe, it, expect } from 'vitest';
import { VoCRecord } from '../../types';
import { caseWorkOf, applyCaseWork, caseWorkToSync, hasTeamWork, caseWorkDocId, CaseWork } from '../caseWorkCloud';
import { isWorkspaceBackupRows } from '../caseWork';

const base = (over: Partial<VoCRecord> = {}): VoCRecord => ({
  id: '369164595',
  status: 'New',
  owner: '',
  comment: 'secret customer comment',
  customerName: 'Customer Co',
  actionDetailsRaw: '',
  ...over,
} as unknown as VoCRecord);

describe('case work in the cloud', () => {
  it('saves only case work, never the survey itself', () => {
    const w = caseWorkOf(base({ stage: 'summary', status: 'Completed', owner: 'Dara', deadline: '2026-12-31', actionSummary: 'Refunded' }));
    expect(w).toMatchObject({ surveyId: '369164595', stage: 'summary', status: 'Completed', owner: 'Dara', deadline: '2026-12-31', actionSummary: 'Refunded' });
    const json = JSON.stringify(w);
    expect(json).not.toContain('secret customer comment');
    expect(json).not.toContain('Customer Co');
  });

  it('puts the saved stage, status, PIC, deadline and actions back after a re-upload', () => {
    const saved = caseWorkOf(base({ stage: 'summary', status: 'Completed', owner: 'Dara', deadline: '2026-12-31', actionSummary: 'Refunded' }));
    const reuploaded = base({ status: 'In Progress', owner: 'Medallia owner' });
    const back = applyCaseWork(reuploaded, saved);
    expect(back.stage).toBe('summary');
    expect(back.status).toBe('Completed');
    expect(back.owner).toBe('Dara');
    expect(back.deadline).toBe('2026-12-31');
    expect(back.actionSummary).toBe('Refunded');
    expect(back.comment).toBe('secret customer comment');
  });

  it('follows the export when the case was opened again after closing', () => {
    const saved: CaseWork = { surveyId: '1', status: 'Completed', stage: 'closed', logCount: 1, updatedAt: 'x', actionSummary: 'Done' };
    const reopened = base({
      id: '1',
      status: 'In Progress',
      actionDetailsRaw: '[2026-12-01 10:00:00] Alert Created: x; [2026-12-05 10:00:00] Alert Closed; [2026-12-20 10:00:00] Alert Escalated',
    });
    const back = applyCaseWork(reopened, saved);
    expect(back.status).toBe('In Progress');
    expect(back.stage).toBeUndefined();
    expect(back.actionSummary).toBe('Done');
  });

  it('only syncs surveys the team worked on, and only when they changed', () => {
    const worked = base({ id: 'a', stage: 'assigned' });
    const untouched = base({ id: 'b' });
    const saved = new Map<string, CaseWork>();
    expect(hasTeamWork(untouched)).toBe(false);
    const first = caseWorkToSync([worked, untouched], saved);
    expect(first.map(w => w.surveyId)).toEqual(['a']);
    first.forEach(w => saved.set(w.surveyId, w));
    expect(caseWorkToSync([worked, untouched], saved)).toEqual([]);
    expect(caseWorkToSync([{ ...worked, stage: 'summary' }], saved).map(w => w.stage)).toEqual(['summary']);
  });

  it('makes a safe document ID from any survey ID', () => {
    expect(caseWorkDocId('369164595')).toBe('369164595');
    expect(caseWorkDocId('A/B C')).toBe('A_B_C');
  });
});

describe('workspace backup detection', () => {
  it('a survey export with a Case Status column is not a backup', () => {
    expect(isWorkspaceBackupRows([{ 'Survey ID': 1, 'Case Status': 'Closed', 'Likelihood to Recommend': 9 }])).toBe(false);
  });
  it('our own backup is', () => {
    expect(isWorkspaceBackupRows([{ 'Survey ID': 1, 'Case Status': 'Completed', 'Primary Customer Comment (Combined)': 'x' }])).toBe(true);
  });
});

describe('Medallia closing note', () => {
  it('keeps the note and case ID when a later export has no Notes column', async () => {
    const { mergeUploadedRecord } = await import('../caseWork');
    const base = { id: '1', surveyId: '1', comment: 'x', owner: '', status: 'Completed' } as any;
    const existing = { ...base, closingNotes: 'Registered in SPARK', followUpSystem: 'SPARK', systemCaseId: 'CS1' };
    const merged = mergeUploadedRecord(existing, { ...base }, false);
    expect(merged.closingNotes).toBe('Registered in SPARK');
    expect(merged.systemCaseId).toBe('CS1');
    const updated = mergeUploadedRecord(existing, { ...base, closingNotes: 'New note' }, false);
    expect(updated.closingNotes).toBe('New note');
  });
});
