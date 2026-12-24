import { describe, expect, it } from 'vitest';
import { keyThemes, responsesWith, type ThemeSource } from '../keyThemes';
import type { SentimentType } from '../../types';
import { impactScale } from '../../components/charts/ImpactDivergingChart';

const r = (surveyId: string, phrase: string, sentiment: SentimentType = 'POSITIVE'): ThemeSource => ({ surveyId, phrase, sentiment });

describe('keyThemes', () => {
  it('counts a phrase once per response, across many responses', () => {
    const themes = keyThemes([
      r('1', 'Courier was on time'),
      r('1', 'on time again'),
      r('2', 'Delivery on timed'),
      r('3', 'In time and polite courier'),
    ]);
    const onTime = themes.find(t => t.phrase === 'on time');
    expect(onTime?.count).toBe(3);
  });

  it('keeps only the asked sentiment', () => {
    const recs = [
      r('1', 'price too high', 'NEGATIVE'),
      r('2', 'price too high', 'NEGATIVE'),
      r('3', 'fast delivery', 'POSITIVE'),
      r('4', 'fast delivery', 'POSITIVE'),
    ];
    expect(keyThemes(recs, 'negative').map(t => t.phrase).join(' ')).not.toContain('fast');
    expect(responsesWith(recs, 'positive')).toBe(2);
  });

  it('does not list a theme twice in overlapping forms', () => {
    const recs = ['1', '2', '3'].map(id => r(id, 'customs clearance handled quickly'));
    const phrases = keyThemes(recs).map(t => t.phrase);
    const withCustoms = phrases.filter(p => p.includes('customs'));
    expect(withCustoms.length).toBe(1);
  });
});

describe('impactScale', () => {
  it('draws +21 longer than -5.8 on one shared scale', () => {
    const s = impactScale([
      { key: 'a', label: 'a', title: 'a', impact: 21.2, responses: 1216 },
      { key: 'b', label: 'b', title: 'b', impact: -5.8, responses: 232 },
    ], 200);
    expect(21.2 * s.perPoint).toBeGreaterThan(5.8 * s.perPoint);
    expect(s.zeroY).toBeCloseTo(21.2 * s.perPoint);
  });
});

describe('high price and examples', () => {
  const neg = (id: string, comment: string): ThemeSource => ({ surveyId: id, comment, phrase: comment, sentiment: 'NEGATIVE' });

  it('counts "price is high", "high price" and "expensive" as one theme', () => {
    const themes = keyThemes([neg('1', 'The price is high'), neg('2', 'High price for small box'), neg('3', 'Too expensive')], 'negative');
    expect(themes[0]).toMatchObject({ phrase: 'high price', count: 3 });
    expect(themes.find(t => t.phrase === 'high' || t.phrase === 'price')).toBeUndefined();
  });

  it('keeps every response behind a theme with its full comment', () => {
    const themes = keyThemes([neg('11', 'Delivery was not on time again'), neg('12', 'Pickup not on time')], 'negative');
    const onTime = themes.find(t => t.phrase === 'on time');
    expect(onTime?.examples.map(e => e.surveyId).sort()).toEqual(['11', '12']);
    expect(onTime?.examples.find(e => e.surveyId === '11')?.text).toBe('Delivery was not on time again');
  });
});
