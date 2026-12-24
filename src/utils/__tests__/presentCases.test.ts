import { describe, expect, it } from 'vitest';
import { casePool, lastMonths, presentedCases, readChoice } from '../presentCases';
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
    expect(readChoice('{"groups":[],"picked":[1,"x"]}')).toEqual({ groups: ['Detractor', 'Passive'], picked: ['x'], from: '', to: '' });
    expect(readChoice('{"groups":["Detractor"],"picked":[],"from":"2026-11-01","to":"bad"}')).toMatchObject({ from: '2026-11-01', to: '' });
  });

  it('summary shows the last 13 calendar months up to the newest response', () => {
    const rec = (d: string) => ({ surveyId: d, responseDate: d } as unknown as VoCRecord);
    const out = lastMonths([rec('2025-11-30'), rec('2025-12-01'), rec('2026-12-20')]);
    expect(out.map(r => r.surveyId)).toEqual(['2025-12-01', '2026-12-20']);
  });
});

import { inDateRange, lastDays } from '../presentCases';

describe('present cases by date', () => {
  const r = (id: string, responseDate: string) => ({ id, responseDate, likelihood: 3, comment: '' }) as unknown as import('../../types').VoCRecord;
  const cases = [r('a', '2026-12-01'), r('b', '2026-12-15'), r('c', '2026-12-19'), r('d', '')];

  it('keeps cases answered inside the range, both ends included', () => {
    expect(inDateRange(cases, '2026-12-15', '2026-12-19').map(c => c.id)).toEqual(['b', 'c']);
    expect(inDateRange(cases, '', '2026-12-01').map(c => c.id)).toEqual(['a']);
    expect(inDateRange(cases, '', '')).toHaveLength(4);
  });

  it('counts the last N days back from the newest case', () => {
    expect(lastDays(cases, 7)).toEqual(['2026-12-13', '2026-12-19']);
  });
});

import { sliceRecords, NO_SLIDE_FILTER } from '../presentCases';

describe('facility slide slicers', () => {
  const r = (id: string, interaction: string, likelihood: number, responseDate: string) =>
    ({ id, interaction, likelihood, responseDate, comment: '' }) as unknown as import('../../types').VoCRecord;
  const rows = [r('a', 'PNHSVC', 9, '2026-12-01'), r('b', 'PNHASC', 3, '2026-12-10'), r('c', 'PNHSVC', 7, '2026-12-19'), r('d', 'BKKHUB', 2, '2026-12-19')];

  it('passes everything with no slicer set', () => {
    expect(sliceRecords(rows, NO_SLIDE_FILTER)).toHaveLength(4);
  });

  it('combines facility, date and NPS category', () => {
    expect(sliceRecords(rows, { ...NO_SLIDE_FILTER, facility: 'PNHSVC' }).map(x => x.id)).toEqual(['a', 'c']);
    expect(sliceRecords(rows, { ...NO_SLIDE_FILTER, facility: 'Other' }).map(x => x.id)).toEqual(['d']);
    expect(sliceRecords(rows, { ...NO_SLIDE_FILTER, groups: ['Detractor'], from: '2026-12-15' }).map(x => x.id)).toEqual(['d']);
    expect(sliceRecords(rows, { facility: 'PNHSVC', from: '2026-12-05', to: '', groups: ['Passive'] }).map(x => x.id)).toEqual(['c']);
  });
});
