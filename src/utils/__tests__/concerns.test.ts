import { describe, it, expect } from 'vitest';
import { concernGroups, ruleConcerns } from '../concerns';

const neg = (surveyId: string, comment: string) => ({ surveyId, comment, sentiment: 'NEGATIVE' as const });

describe('customer concerns (grouped by meaning)', () => {
  it('puts differently worded tax complaints in one group', () => {
    const groups = concernGroups([
      neg('1', 'The duty and tax charge was very high.'),
      neg('2', 'Import tax is too expensive for a small parcel.'),
      neg('3', 'I had to pay so much customs duty.'),
    ], 'negative');
    expect(groups[0].phrase).toBe('High duty and tax charges');
    expect(groups[0].examples.map(e => e.surveyId).sort()).toEqual(['1', '2', '3']);
  });

  it('does not make a group out of a repeated word', () => {
    const groups = concernGroups([neg('1', 'I decided to wait.'), neg('2', 'We decided later.')], 'negative');
    expect(groups.map(g => g.phrase.toLowerCase())).not.toContain('decided');
  });

  it('counts a tax complaint as tax, not as a high shipping price', () => {
    const ids = ruleConcerns('The tax charge was too high', 'negative');
    expect(ids).toContain('high-tax');
    expect(ids).not.toContain('shipping-price');
  });

  it('adds what the in-browser AI matched', () => {
    const ai = new Map([['9', ['late']]]);
    const groups = concernGroups([neg('9', 'Still waiting for my parcel since Monday.')], 'negative', ai);
    expect(groups.some(g => g.id === 'late' && g.examples[0].surveyId === '9')).toBe(true);
  });
});
