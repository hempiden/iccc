import { describe, expect, it } from 'vitest';
import { npsFloor, wrapLabel } from '../../components/NpsByTransaction';

describe('NPS by transaction helpers', () => {
  it('keeps the NPS axis at 0 unless a score is negative', () => {
    expect(npsFloor([70, 14.3, null])).toBe(0);
    expect(npsFloor([-12, 40])).toBe(-20);
    expect(npsFloor([-40])).toBe(-40);
  });

  it('wraps long transaction names into at most three lines', () => {
    expect(wrapLabel('Pickup by Courier')).toEqual(['Pickup by', 'Courier']);
    const lines = wrapLabel('Duties and Taxes Payment to Employee');
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.join(' ')).toBe('Duties and Taxes Payment to Employee');
  });
});
