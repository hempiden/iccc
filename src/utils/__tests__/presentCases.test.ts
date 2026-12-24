import { describe, expect, it } from 'vitest';
import { casePool, presentedCases, readChoice } from '../presentCases';
import type { VoCRecord } from '../../types';

const r = (id: string, likelihood: number, category: VoCRecord['category']): VoCRecord =>
  ({ id, surveyId: id, likelihood, category, comment: '', actionDetailsRaw: '', timeline: [], owner: '', status: 'Completed' }) as VoCRecord;

const cases = [r('p', 10, 'Promoter'), r('a', 8, 'Passive'), r('d2', 5, 'Detractor'), r('d1', 2, 'Detractor')];

describe('presentation cases', () => {
  it('shows detractors then passives by default, promoters left out', () => {
    expect(casePool(cases, readChoice(null).groups).map(c => c.id)).toEqual(['d1', 'd2', 'a']);
  });
  it('presents nothing until cases are ticked', () => {
    expect(presentedCases(cases, readChoice(null))).toEqual([]);
  });
  it('shows only the ticked cases when some are ticked', () => {
    expect(presentedCases(cases, { groups: ['Detractor'], picked: ['p', 'd2'] }).map(c => c.id)).toEqual(['d2', 'p']);
  });
  it('falls back to defaults on bad saved data', () => {
    expect(readChoice('{bad').groups).toEqual(['Detractor', 'Passive']);
    expect(readChoice('{"groups":[],"picked":[1,"x"]}')).toEqual({ groups: ['Detractor', 'Passive'], picked: ['x'] });
  });
});
