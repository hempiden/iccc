import { describe, it, expect } from 'vitest';
import { detractorLift, detractorTopics, transactionChange } from '../transactionInsights';
import { VoCRecord } from '../../types';

const rec = (id: string, score: number, tx: string, date: string, topic = 'Delivery'): VoCRecord =>
  ({ id, likelihood: score, category: score >= 9 ? 'Promoter' : score >= 7 ? 'Passive' : 'Detractor', comment: '', actionDetailsRaw: '', timeline: [], owner: '', status: 'New', transactionName: tx, responseDate: date, topic } as VoCRecord);

describe('detractorLift', () => {
  it('gives the NPS points each transaction costs, biggest first', () => {
    const rs = [
      rec('1', 2, 'Delivery by Courier', '2026-01-01'),
      rec('2', 3, 'Delivery by Courier', '2026-01-01'),
      rec('3', 10, 'Delivery by Courier', '2026-01-01'),
      rec('4', 1, 'Pickup by Courier', '2026-01-01'),
      rec('5', 10, 'Pickup by Courier', '2026-01-01'),
    ];
    const l = detractorLift(rs);
    expect(l.map(x => [x.name, x.detractors, x.lift])).toEqual([
      ['Delivery by Courier', 2, 40],
      ['Pickup by Courier', 1, 20],
    ]);
  });
});

describe('transactionChange', () => {
  it('compares the last 12 months with the 12 before', () => {
    const rs = [
      rec('a', 10, 'Delivery by Courier', '2026-06-01'),
      rec('b', 10, 'Delivery by Courier', '2026-03-01'),
      rec('c', 2, 'Delivery by Courier', '2025-03-01'),
      rec('d', 10, 'Delivery by Courier', '2025-02-01'),
      rec('e', 10, 'Pickup by Courier', '2026-05-01'),
    ];
    const c = transactionChange(rs)!;
    const d = c.rows.find(r => r.name === 'Delivery by Courier')!;
    expect(d.previous.nps).toBe(0);
    expect(d.current.nps).toBe(100);
    expect(d.change).toBe(100);
    expect(c.rows.find(r => r.name === 'Pickup by Courier')!.change).toBeNull();
  });
  it('is null without a year before', () => {
    expect(transactionChange([rec('a', 10, 'Delivery by Courier', '2026-06-01')])).toBeNull();
  });
});

describe('detractorTopics', () => {
  it('counts detractors by transaction and topic', () => {
    const rs = [
      rec('1', 2, 'Delivery by Courier', '2026-01-01', 'Price'),
      rec('2', 2, 'Delivery by Courier', '2026-01-01', 'Price'),
      rec('3', 2, 'Pickup by Courier', '2026-01-01', 'People'),
      rec('4', 10, 'Pickup by Courier', '2026-01-01', 'Price'),
    ];
    const m = detractorTopics(rs);
    expect(m.topics).toEqual(['Price', 'People']);
    expect(m.rows).toEqual([
      { name: 'Delivery by Courier', detractors: 2, counts: [2, 0] },
      { name: 'Pickup by Courier', detractors: 1, counts: [0, 1] },
    ]);
    expect(m.totalDetractors).toBe(3);
  });
});
