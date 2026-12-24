import { describe, expect, it } from 'vitest';
import { keyActions } from '../keyActions';
import type { VoCRecord } from '../../types';

const base = { id: '1', comment: '', actionDetailsRaw: '', owner: '', status: 'Completed', timeline: [{ timestamp: 't', action: 'Alert Created' }] } as unknown as VoCRecord;

describe('key actions on the slide', () => {
  it('follows the Actions Taken Summary, one line per action', () => {
    expect(keyActions({ ...base, actionSummary: '1. Called customer\n- Re-delivered parcel\n\n' }).map(a => a.action))
      .toEqual(['Called customer', 'Re-delivered parcel']);
  });
  it('falls back to the case log when no summary is written', () => {
    expect(keyActions(base).map(a => a.action)).toEqual(['Alert Created']);
  });
});

describe('team actions before Medallia alert events', () => {
  const log = [
    { timestamp: '2026-12-12 21:25:18', action: 'Alert Created: Detractor: Allowed follow-up' },
    { timestamp: '2026-12-12 21:25:33', action: 'Alert status set to New' },
    { timestamp: '2026-12-13 18:19:50', action: 'Alert Assigned: Assigned to Sreysros' },
    { timestamp: '2026-12-13 19:53:44', action: 'Case Updated: Type of Contact' },
    { timestamp: '2026-12-15', action: '-Called customer for more information\n-Check history shipment\n-Email to DPSS team' },
    { timestamp: '2026-12-13 19:54:34', action: 'Alert Closed' },
  ];
  it('shows only what the team did, one line per action, date on the first', () => {
    const got = keyActions({ ...base, timeline: log } as VoCRecord);
    expect(got.map(a => a.action)).toEqual(['Called customer for more information', 'Check history shipment', 'Email to DPSS team']);
    expect(got[0].timestamp).toBe('2026-12-15');
    expect(got[1].timestamp).toBeUndefined();
  });
  it('uses the closing notes when the log holds only alert events', () => {
    const got = keyActions({ ...base, timeline: log.filter((_, i) => i !== 4), closingNotes: '-Called customer' } as VoCRecord);
    expect(got.map(a => a.action)).toEqual(['Called customer']);
  });
});
