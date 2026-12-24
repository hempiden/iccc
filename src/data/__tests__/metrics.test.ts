import { describe, expect, it } from 'vitest';
import { VoCRecord } from '../../types';
import {
  npsBreakdown,
  periodComparison,
  transactionYearOnYear,
  transactionStats,
  trendBuckets,
  formatNps,
  average,
  TRANSACTION_TYPES,
} from '../metrics';

let id = 0;
function rec(likelihood: number, date: string, extra: Partial<VoCRecord> = {}): VoCRecord {
  const category = likelihood >= 9 ? 'Promoter' : likelihood >= 7 ? 'Passive' : 'Detractor';
  return {
    id: `r${id++}`,
    likelihood,
    category,
    comment: '',
    actionDetailsRaw: '',
    timeline: [],
    owner: '',
    status: 'New',
    responseDate: date,
    ...extra,
  } as VoCRecord;
}

describe('npsBreakdown', () => {
  it('computes NPS from promoters minus detractors', () => {
    const b = npsBreakdown([rec(10, '2026-03-01'), rec(9, '2026-03-02'), rec(7, '2026-03-03'), rec(2, '2026-03-04')]);
    expect(b.n).toBe(4);
    expect(b.nps).toBe(25);
  });

  it('returns null NPS when there are no responses', () => {
    expect(npsBreakdown([]).nps).toBeNull();
  });
});

describe('periodComparison', () => {
  it('never invents last-year figures', () => {
    const p = periodComparison([rec(10, '2026-03-12'), rec(3, '2026-06-30')])!;
    expect(p.hasLastYear).toBe(false);
    expect(p.ytd.lastYearCount).toBeNull();
    expect(p.ytd.countChangePct).toBeNull();
    expect(p.ytd.npsChange).toBeNull();
    expect(p.mtd.count).toBe(1);
  });

  it('compares with the same days of last year when that data exists', () => {
    const p = periodComparison([
      rec(10, '2026-03-12'),
      rec(10, '2026-06-30'),
      rec(2, '2025-03-01'),
      rec(10, '2025-12-01'), // after 30 Jun, so not in last year's YTD
    ])!;
    expect(p.hasLastYear).toBe(true);
    expect(p.ytd.lastYearCount).toBe(1);
    expect(p.ytd.countChangePct).toBe(100);
    expect(p.ytd.npsChange).toBe(200);
  });
});

describe('transactionStats', () => {
  it('reports only real responses; empty types have n = 0 and no NPS', () => {
    const rows = transactionStats([
      rec(10, '2026-03-01', { transactionName: 'Pickup by Courier' }),
      rec(1, '2026-03-02', { transactionName: 'Pickup by Courier' }),
    ]);
    const pickup = rows.find(r => r.name === 'Pickup by Courier')!;
    expect(pickup.n).toBe(2);
    expect(pickup.nps).toBe(0);
    expect(rows[0].name).toBe('Pickup by Courier');
    const empty = rows.filter(r => r.n === 0);
    expect(empty.length).toBe(TRANSACTION_TYPES.length - 1);
    empty.forEach(r => expect(r.nps).toBeNull());
    expect(rows.reduce((s, r) => s + r.n, 0)).toBe(2);
  });
});

describe('trendBuckets', () => {
  it('keeps empty months so gaps are visible', () => {
    const b = trendBuckets([rec(10, '2026-03-12'), rec(3, '2026-06-30')], 'monthly');
    expect(b.map(x => x.label)).toEqual(['Mar', 'Apr', 'May', 'Jun']);
    expect(b[1].n).toBe(0);
    expect(b[1].nps).toBeNull();
  });

  it('shows at most the last 13 months, ending with the latest month', () => {
    const b = trendBuckets([rec(10, '2017-02-20'), rec(9, '2025-01-05'), rec(2, '2026-12-03')], 'monthly');
    expect(b).toHaveLength(13);
    expect(b[0].fullLabel).toBe('Dec 2025');
    expect(b[12].fullLabel).toBe('Dec 2026');
  });

  it('pairs each month with the same month last year', () => {
    const b = trendBuckets([rec(10, '2025-03-01'), rec(0, '2025-03-02'), rec(10, '2026-03-10')], 'monthly');
    const mar26 = b.find(x => x.fullLabel === 'Mar 2026')!;
    expect(mar26.lastYear).toEqual({ label: 'Mar 2025', n: 2, nps: 0 });
    expect(b[0].lastYear?.n).toBe(0);
  });

  it('reads last year from the full history when the chart shows a shorter window', () => {
    const shown = [rec(10, '2025-12-02'), rec(10, '2026-03-10')];
    const history = [rec(0, '2025-03-01'), ...shown];
    const b = trendBuckets(shown, 'monthly', history);
    expect(b.find(x => x.fullLabel === 'Mar 2026')!.lastYear).toEqual({ label: 'Mar 2025', n: 1, nps: -100 });
    expect(periodComparison(shown, history)!.hasLastYear).toBe(true);
  });
});

describe('formatting', () => {
  it('formats NPS with a real minus sign', () => {
    expect(formatNps(-57.14)).toBe('−57.1');
    expect(formatNps(12)).toBe('+12.0');
    expect(formatNps(null)).toBe('—');
  });

  it('averages only real values', () => {
    expect(average([undefined, undefined])).toBeNull();
    expect(average([4, 5])).toBe(4.5);
  });
});

describe('transactionYearOnYear', () => {
  it('compares this year to date with the same days last year, per transaction', () => {
    const t = { transactionName: 'Pickup by Courier' };
    const y = transactionYearOnYear([
      rec(10, '2026-02-01', t),
      rec(10, '2026-06-30', t),
      rec(2, '2025-03-01', t),
      rec(10, '2025-12-01', t), // after 30 Jun, left out
      rec(10, '2024-03-01', t), // two years back, left out
    ])!;
    expect(y.current).toHaveLength(2);
    expect(y.lastYear.get('Pickup by Courier')).toEqual({ n: 1, nps: -100 });
    expect(y.label).toBe('1 Feb – 30 Jun 2026');
    expect(y.lastYearLabel).toBe('1 Feb – 30 Jun 2025');
  });

  it('gives nothing when last year has no responses', () => {
    expect(transactionYearOnYear([rec(10, '2026-02-01')])).toBeNull();
  });
});
