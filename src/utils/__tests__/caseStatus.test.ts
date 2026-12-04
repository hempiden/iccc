import { describe, it, expect } from 'vitest';
import { statusFromLog, inferStatus, correctInferredStatus, parseActionDetails } from '../parser';
import { mergeUploadedRecord } from '../../data/caseWork';
import type { VoCRecord } from '../../types';

const closedThenEscalated =
  '[2026-11-02 09:00:00] Alert Created: First Call; [2026-11-02 09:00:01] Alert status set to New; ' +
  '[2026-11-02 10:00:00] Alert Assigned: ICCC Team; [2026-11-03 11:00:00] Alert Closed; ' +
  '[2026-11-05 08:00:00] Alert Escalated: overdue';

describe('case status from the log', () => {
  it('lets the latest status entry win', () => {
    expect(statusFromLog(closedThenEscalated)).toBe('In Progress');
    expect(statusFromLog('[2026-11-02 09:00:00] Alert Created: x; [2026-11-03 09:00:00] Alert Escalated; [2026-11-04 09:00:00] Alert Closed')).toBe('Completed');
  });

  it('treats a new alert after a close as a new case', () => {
    expect(statusFromLog('[2026-11-02 09:00:00] Alert Closed; [2026-11-04 09:00:00] Alert Created: Detractor: Requested follow-up')).toBe('New');
  });

  it('orders by time, not by position in the text', () => {
    expect(statusFromLog('[2026-11-05 08:00:00] Alert Escalated; [2026-11-03 11:00:00] Alert Closed')).toBe('In Progress');
  });

  it('reads "status set to" entries and defaults to New', () => {
    expect(statusFromLog('[2026-11-02 09:00:00] Alert status set to In Progress')).toBe('In Progress');
    expect(statusFromLog('[2026-11-02 09:00:00] Alert status set to Closed')).toBe('Completed');
    expect(statusFromLog('[2026-11-02 09:00:00] Thank-you email sent')).toBeNull();
    expect(inferStatus([], '')).toBe('New');
  });
});

const base = (over: Partial<VoCRecord>): VoCRecord => ({
  id: '1', likelihood: 2, category: 'Detractor', comment: '', actionDetailsRaw: closedThenEscalated,
  timeline: parseActionDetails(closedThenEscalated), owner: 'ICCC Team', status: 'Completed', ...over,
});

describe('fixing saved records', () => {
  it('reopens a record the old rule closed', () => {
    expect(correctInferredStatus(base({})).status).toBe('In Progress');
  });

  it('keeps the status of a record the team worked on', () => {
    const worked = base({ timeline: [...parseActionDetails(closedThenEscalated), { timestamp: '6 Nov', action: 'Called customer' }] });
    expect(correctInferredStatus(worked).status).toBe('Completed');
  });

  it('reopens on re-upload when the new log adds an escalation', () => {
    const old = '[2026-11-02 09:00:00] Alert Created: x; [2026-11-03 11:00:00] Alert Closed';
    const existing = base({ actionDetailsRaw: old, timeline: parseActionDetails(old) });
    const uploaded = base({ status: 'In Progress' });
    expect(mergeUploadedRecord(existing, uploaded, false).status).toBe('In Progress');
    expect(mergeUploadedRecord(existing, base({ actionDetailsRaw: old, status: 'New' }), false).status).toBe('Completed');
  });
});
