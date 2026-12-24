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
