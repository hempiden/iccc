import { describe, it, expect } from 'vitest';
import { stageOf, moveToStage, statusForStage, mergeUploadedRecord } from '../caseWork';
import { VoCRecord } from '../../types';

const rec = (p: Partial<VoCRecord> = {}): VoCRecord => ({
  id: 'a', likelihood: 3, category: 'Detractor', comment: 'late', actionDetailsRaw: '', timeline: [],
  owner: '', status: 'New', ...p,
} as VoCRecord);

describe('survey board', () => {
  it('places surveys from their status until someone moves them', () => {
    expect(stageOf(rec())).toBe('new');
    expect(stageOf(rec({ owner: 'Sok Dara' }))).toBe('assigned');
    expect(stageOf(rec({ status: 'In Progress' }))).toBe('action');
    expect(stageOf(rec({ status: 'Completed' }))).toBe('closed');
    expect(stageOf(rec({ status: 'Completed', customSummary: 'done' }))).toBe('summary');
    expect(stageOf(rec({ status: 'Completed', stage: 'escalated' }))).toBe('escalated');
  });

  it('keeps the case status in step with the column', () => {
    const moved = moveToStage(rec(), 'facility', new Date('2026-12-24T04:00:00Z'));
    expect(moved.stage).toBe('facility');
    expect(moved.status).toBe('In Progress');
    expect(moved.stageUpdatedAt).toBe('2026-12-24T04:00:00.000Z');
    expect(statusForStage('summary')).toBe('Completed');
    expect(statusForStage('new')).toBe('New');
  });

  it('a re-upload keeps the board stage', () => {
    const merged = mergeUploadedRecord(rec({ stage: 'escalated', status: 'In Progress' }), rec(), false);
    expect(merged.stage).toBe('escalated');
  });
});
