// Deeper reads of the per-transaction numbers: where detractors cost the most NPS,
// what changed over the last 12 months, and what detractors talk about.
// Pure functions so the screen and the tests agree.

import { VoCRecord } from '../types';
import { NpsBreakdown, categoryOf, npsBreakdown, responseDate, transactionOf, transactionStats } from './metrics';

const round1 = (v: number) => Math.round(v * 10) / 10;

export interface LiftRow {
  name: string;
  n: number;
  detractors: number;
  /** NPS points the overall score would gain if this transaction had no detractors (they became passives). */
  lift: number;
}

/**
 * Overall NPS = (promoters − detractors) / all responses. Turning one transaction's
 * detractors into passives adds detractors / all × 100 points: that is where effort
 * pays most. Busiest losses first; transactions without detractors are left out.
 */
export function detractorLift(records: VoCRecord[]): LiftRow[] {
  const total = records.length;
  if (!total) return [];
  return transactionStats(records)
    .filter(r => r.detractors > 0)
    .map(r => ({ name: r.name, n: r.n, detractors: r.detractors, lift: round1((r.detractors / total) * 100) }))
    .sort((a, b) => b.lift - a.lift || b.n - a.n);
}

export interface ChangeRow {
  name: string;
  current: NpsBreakdown;
  previous: NpsBreakdown;
  /** NPS points, current − previous; null when either side has no responses */
  change: number | null;
}

export interface TransactionChange {
  /** Last 12 months up to the latest response, and the 12 months before. */
  current: { from: Date; to: Date };
  previous: { from: Date; to: Date };
  rows: ChangeRow[];
}

const DAY = 86400000;

export function transactionChange(records: VoCRecord[]): TransactionChange | null {
  const dated = records
    .map(r => ({ r, d: responseDate(r) }))
    .filter((x): x is { r: VoCRecord; d: Date } => x.d !== null);
  if (!dated.length) return null;
  const to = new Date(Math.max(...dated.map(x => x.d.getTime())));
  const curFrom = new Date(to.getTime() - 365 * DAY);
  const prevFrom = new Date(to.getTime() - 730 * DAY);
  const cur = dated.filter(x => x.d > curFrom).map(x => x.r);
  const prev = dated.filter(x => x.d > prevFrom && x.d <= curFrom).map(x => x.r);
  if (!prev.length) return null;

  const group = (list: VoCRecord[]) => {
    const m = new Map<string, VoCRecord[]>();
    list.forEach(r => {
      const t = transactionOf(r);
      if (!m.has(t)) m.set(t, []);
      m.get(t)!.push(r);
    });
    return m;
  };
  const gc = group(cur);
  const gp = group(prev);
  const names = transactionStats(cur.concat(prev)).filter(r => r.n > 0).map(r => r.name);
  const rows = names.map(name => {
    const current = npsBreakdown(gc.get(name) || []);
    const previous = npsBreakdown(gp.get(name) || []);
    const change = current.nps !== null && previous.nps !== null ? round1(current.nps - previous.nps) : null;
    return { name, current, previous, change };
  });
  rows.sort((a, b) => {
    if (a.change === null && b.change === null) return b.current.n - a.current.n;
    if (a.change === null) return 1;
    if (b.change === null) return -1;
    return Math.abs(b.change) - Math.abs(a.change);
  });
  return {
    current: { from: new Date(curFrom.getTime() + DAY), to },
    previous: { from: new Date(prevFrom.getTime() + DAY), to: curFrom },
    rows,
  };
}

export interface TopicMatrix {
  topics: string[];
  rows: { name: string; detractors: number; counts: number[] }[];
  /** detractors per topic across all shown transactions */
  totals: number[];
  totalDetractors: number;
}

/** Detractor counts by transaction × topic: the most common topics and the transactions with most detractors. */
export function detractorTopics(records: VoCRecord[], maxTopics = 6, maxRows = 6): TopicMatrix {
  const det = records.filter(r => categoryOf(r) === 'Detractor');
  const topicOf = (r: VoCRecord) => (r.topic || '').trim() || 'Not tagged';
  const topicCount = new Map<string, number>();
  det.forEach(r => topicCount.set(topicOf(r), (topicCount.get(topicOf(r)) || 0) + 1));
  const topics = [...topicCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, maxTopics).map(([t]) => t);
  const txCount = new Map<string, VoCRecord[]>();
  det.forEach(r => {
    const t = transactionOf(r);
    if (!txCount.has(t)) txCount.set(t, []);
    txCount.get(t)!.push(r);
  });
  const rows = [...txCount.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, maxRows)
    .map(([name, list]) => ({
      name,
      detractors: list.length,
      counts: topics.map(t => list.filter(r => topicOf(r) === t).length),
    }));
  const totals = topics.map((_, i) => rows.reduce((s, r) => s + r.counts[i], 0));
  return { topics, rows, totals, totalDetractors: det.length };
}
