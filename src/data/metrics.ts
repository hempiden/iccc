// One place for the dashboard's numbers. Every chart, key figure and the
// PowerPoint export read from here, so the screen and the deck always agree.
//
// Rule: these functions only count what is in the records. If a number can't be
// worked out (no responses, no last-year data, no ease score), they return null
// and the screen says so. They never fill gaps with made-up values.

import { VoCRecord } from '../types';

export type NpsCategory = 'Promoter' | 'Passive' | 'Detractor';

/** Below this many responses an NPS swings by 10+ points from one answer. */
export const LOW_SAMPLE = 5;

export const TRANSACTION_TYPES = [
  'Pickup by Courier',
  'Pickup Exception',
  'Drop-off at Service Point',
  'Self-Collection at Service Point',
  'Delivery by Courier',
  'Delivery Exception',
  'Delivery Notification',
  'Delivery Change by Employee',
  'Duties and Taxes Payment to Employee',
  'Delivery Management via Self-Service',
] as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Reads the response date (falls back to the creation date). Handles ISO, d/m/y and Excel serials. */
export function responseDate(r: Pick<VoCRecord, 'responseDate' | 'creationDate'>): Date | null {
  const raw = (r.responseDate || r.creationDate || '').trim();
  if (!raw) return null;
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const dt = new Date((Number(raw) - 25569) * 86400 * 1000);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (iso) {
    const [, y, m, d, hh = '0', mm = '0', ss = '0'] = iso;
    const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy && Number(dmy[1]) > 12) {
    const dt = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return isNaN(dt.getTime()) ? null : dt;
  }
  const parsed = Date.parse(raw);
  return isNaN(parsed) ? null : new Date(parsed);
}

export function categoryOf(r: Pick<VoCRecord, 'category' | 'likelihood'>): NpsCategory {
  if (r.category === 'Promoter' || r.category === 'Passive' || r.category === 'Detractor') return r.category;
  if (r.likelihood >= 9) return 'Promoter';
  if (r.likelihood >= 7) return 'Passive';
  return 'Detractor';
}

export interface NpsBreakdown {
  n: number;
  promoters: number;
  passives: number;
  detractors: number;
  promoterPct: number;
  passivePct: number;
  detractorPct: number;
  /** -100..100, one decimal; null when there are no responses */
  nps: number | null;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export function npsBreakdown(list: VoCRecord[]): NpsBreakdown {
  let promoters = 0;
  let passives = 0;
  let detractors = 0;
  list.forEach(r => {
    const c = categoryOf(r);
    if (c === 'Promoter') promoters++;
    else if (c === 'Passive') passives++;
    else detractors++;
  });
  const n = list.length;
  const pct = (x: number) => (n ? (x / n) * 100 : 0);
  return {
    n,
    promoters,
    passives,
    detractors,
    promoterPct: pct(promoters),
    passivePct: pct(passives),
    detractorPct: pct(detractors),
    nps: n ? round1(pct(promoters) - pct(detractors)) : null,
  };
}

export function average(values: (number | undefined | null)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && !isNaN(v));
  if (nums.length === 0) return null;
  return round1(nums.reduce((a, b) => a + b, 0) / nums.length);
}

export interface DataPeriod {
  from: Date;
  to: Date;
}

export function dataPeriod(records: VoCRecord[]): DataPeriod | null {
  const times = records.map(responseDate).filter((d): d is Date => d !== null).map(d => d.getTime());
  if (times.length === 0) return null;
  return { from: new Date(Math.min(...times)), to: new Date(Math.max(...times)) };
}

/** "12 Mar 2026" — the one date format used on the dashboard. */
export function formatDay(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatPeriod(p: DataPeriod | null): string {
  if (!p) return 'No dates in the data';
  const a = formatDay(p.from);
  const b = formatDay(p.to);
  return a === b ? a : `${a} – ${b}`;
}

/** "+42.9", "−12.0", "0.0", or "—" */
export function formatNps(nps: number | null): string {
  if (nps === null) return '—';
  if (nps > 0) return `+${nps.toFixed(1)}`;
  if (nps < 0) return `−${Math.abs(nps).toFixed(1)}`;
  return '0.0';
}

// ---------------------------------------------------------------------------
// Period comparison (year to date / month to date vs the same days last year)
// ---------------------------------------------------------------------------

export interface PeriodFigures {
  count: number;
  nps: number | null;
  /** Same days last year, from real records only. null when last year has no data. */
  lastYearCount: number | null;
  lastYearNps: number | null;
  /** % change in volume; null when last year has no data */
  countChangePct: number | null;
  /** NPS points change; null when either side has no responses */
  npsChange: number | null;
}

export interface PeriodComparison {
  year: number;
  month: number; // 0-based
  asOf: Date; // latest response in the data
  ytd: PeriodFigures;
  mtd: PeriodFigures;
  hasLastYear: boolean;
}

function figures(current: VoCRecord[], lastYear: VoCRecord[] | null): PeriodFigures {
  const cur = npsBreakdown(current);
  if (!lastYear || lastYear.length === 0) {
    return { count: cur.n, nps: cur.nps, lastYearCount: null, lastYearNps: null, countChangePct: null, npsChange: null };
  }
  const ly = npsBreakdown(lastYear);
  return {
    count: cur.n,
    nps: cur.nps,
    lastYearCount: ly.n,
    lastYearNps: ly.nps,
    countChangePct: Math.round(((cur.n - ly.n) / ly.n) * 100),
    npsChange: cur.nps !== null && ly.nps !== null ? round1(cur.nps - ly.nps) : null,
  };
}

/** `history` = the same responses over every date, so last year is complete even when `records` is a shorter window. */
const datedList = (records: VoCRecord[]) =>
  records
    .map(r => ({ r, d: responseDate(r) }))
    .filter((x): x is { r: VoCRecord; d: Date } => x.d !== null);

export function periodComparison(records: VoCRecord[], history?: VoCRecord[]): PeriodComparison | null {
  const dated = datedList(records);
  if (dated.length === 0) return null;
  const past = history ? datedList(history) : dated;

  const asOf = new Date(Math.max(...dated.map(x => x.d.getTime())));
  const year = asOf.getFullYear();
  const month = asOf.getMonth();
  const dayKey = (d: Date) => d.getMonth() * 100 + d.getDate();
  const limit = dayKey(asOf);

  const ytd = dated.filter(x => x.d.getFullYear() === year).map(x => x.r);
  const mtd = dated.filter(x => x.d.getFullYear() === year && x.d.getMonth() === month).map(x => x.r);
  const lastYear = past.filter(x => x.d.getFullYear() === year - 1);
  const hasLastYear = lastYear.length > 0;
  const ytdLy = lastYear.filter(x => dayKey(x.d) <= limit).map(x => x.r);
  const mtdLy = lastYear.filter(x => x.d.getMonth() === month && x.d.getDate() <= asOf.getDate()).map(x => x.r);

  return {
    year,
    month,
    asOf,
    hasLastYear,
    ytd: figures(ytd, hasLastYear ? ytdLy : null),
    mtd: figures(mtd, hasLastYear ? mtdLy : null),
  };
}

// ---------------------------------------------------------------------------
// By transaction
// ---------------------------------------------------------------------------

/** Which of the 10 transaction types a record belongs to (from its field, else its comment). */
export function transactionOf(r: VoCRecord): string {
  const raw = (r.transactionName || r.transaction || '').trim();
  if (raw) {
    const low = raw.toLowerCase();
    const found = TRANSACTION_TYPES.find(t => {
      const tl = t.toLowerCase();
      return tl === low || low.includes(tl) || tl.includes(low);
    });
    return found || raw;
  }
  const c = (r.comment || '').toLowerCase();
  const has = (...words: string[]) => words.some(w => c.includes(w));
  if (has('pickup') && has('fail', 'delay', 'miss', 'late')) return 'Pickup Exception';
  if (has('pickup', 'courier collect')) return 'Pickup by Courier';
  if (has('drop off', 'service point', 'station')) return 'Drop-off at Service Point';
  if (has('self collect', 'collect at')) return 'Self-Collection at Service Point';
  if (has('duty', 'tax', 'payment', 'invoice', 'fee')) return 'Duties and Taxes Payment to Employee';
  if (has('exception', 'damaged', 'lost', 'wrong address')) return 'Delivery Exception';
  if (has('sms', 'notification', 'tracking', 'notify')) return 'Delivery Notification';
  if (has('change', 'reschedule', 'address change')) return 'Delivery Change by Employee';
  if (has('portal', 'app', 'self service', 'ondemand')) return 'Delivery Management via Self-Service';
  return 'Delivery by Courier';
}

export interface TransactionRow extends NpsBreakdown {
  name: string;
  /** share of all responses, 0..100 */
  sharePct: number;
}

/**
 * NPS and volume per transaction type, busiest first. The 10 standard types are
 * always listed (with n = 0 and nps = null when nobody answered), plus any other
 * transaction names found in the data.
 */
export function transactionStats(records: VoCRecord[]): TransactionRow[] {
  const groups = new Map<string, VoCRecord[]>();
  TRANSACTION_TYPES.forEach(t => groups.set(t, []));
  records.forEach(r => {
    const t = transactionOf(r);
    if (!groups.has(t)) groups.set(t, []);
    groups.get(t)!.push(r);
  });
  const total = records.length;
  const order = new Map<string, number>(TRANSACTION_TYPES.map((t, i) => [t, i]));
  return [...groups.entries()]
    .map(([name, list]) => ({ name, ...npsBreakdown(list), sharePct: total ? (list.length / total) * 100 : 0 }))
    .sort((a, b) => b.n - a.n || (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99));
}

/** NPS by transaction for this year to date vs the same days last year (real records only). */
export interface TransactionYearOnYear {
  /** e.g. "1 Jan – 19 Dec 2026" */
  label: string;
  /** e.g. "1 Jan – 19 Dec 2025" */
  lastYearLabel: string;
  current: VoCRecord[];
  lastYear: Map<string, { n: number; nps: number | null }>;
}

/** `history` = the same responses over every date, so the same days last year are found even outside the shown window. */
export function transactionYearOnYear(records: VoCRecord[], history?: VoCRecord[]): TransactionYearOnYear | null {
  const dated = datedList(records);
  if (dated.length === 0) return null;
  const asOf = new Date(Math.max(...dated.map(x => x.d.getTime())));
  const year = asOf.getFullYear();
  const dayKey = (d: Date) => d.getMonth() * 100 + d.getDate();
  const limit = dayKey(asOf);
  const current = dated.filter(x => x.d.getFullYear() === year).map(x => x.r);
  const firstNow = Math.min(...dated.filter(x => x.d.getFullYear() === year).map(x => dayKey(x.d)));
  const prev = (history ? datedList(history) : dated)
    .filter(x => x.d.getFullYear() === year - 1 && dayKey(x.d) <= limit && (!history || dayKey(x.d) >= firstNow))
    .map(x => x.r);
  if (prev.length === 0) return null;
  const lastYear = new Map<string, { n: number; nps: number | null }>();
  transactionStats(prev).forEach(r => lastYear.set(r.name, { n: r.n, nps: r.nps }));
  const first = new Date(Math.min(...dated.filter(x => x.d.getFullYear() === year).map(x => x.d.getTime())));
  const span = (y: number) => `${first.getDate()} ${MONTHS[first.getMonth()]} – ${asOf.getDate()} ${MONTHS[asOf.getMonth()]} ${y}`;
  return { label: span(year), lastYearLabel: span(year - 1), current, lastYear };
}

// ---------------------------------------------------------------------------
// Trend
// ---------------------------------------------------------------------------

export type TrendInterval = 'monthly' | 'weekly' | 'daily';

export interface TrendBucket extends NpsBreakdown {
  key: string;
  label: string;
  fullLabel: string;
  /** The same month (or week) one year earlier; absent for the day-of-week view. */
  lastYear?: { label: string; n: number; nps: number | null };
}

/** How many months the monthly trend shows, ending with the latest month that has data. */
export const TREND_MONTHS = 13;

function isoWeek(d: Date): { year: number; week: number } {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7) };
}

/**
 * Responses grouped over time. Monthly: the last 13 months ending with the
 * latest month that has a response (fewer when the data is shorter; empty
 * months kept, so gaps show), each with the same month a year earlier. Weekly: ISO weeks, the last 12 with
 * data range. Daily: day of the week (Mon–Sun) across the whole period.
 */
export function trendBuckets(records: VoCRecord[], interval: TrendInterval, history?: VoCRecord[]): TrendBucket[] {
  const dated = datedList(records);
  if (dated.length === 0) return [];
  // Last year's figures come from the full history when given (the chart may show only a window).
  const past = history ? datedList(history) : dated;

  if (interval === 'daily') {
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const buckets: VoCRecord[][] = names.map(() => []);
    dated.forEach(({ r, d }) => buckets[(d.getDay() + 6) % 7].push(r));
    return names.map((n, i) => ({ key: n, label: n.slice(0, 3), fullLabel: n, ...npsBreakdown(buckets[i]) }));
  }

  const times = dated.map(x => x.d.getTime());
  const first = new Date(Math.min(...times));
  const last = new Date(Math.max(...times));

  if (interval === 'monthly') {
    const start = first.getFullYear() * 12 + first.getMonth();
    const end = last.getFullYear() * 12 + last.getMonth();
    const count = Math.min(TREND_MONTHS, end - start + 1);
    const from = end - count + 1;
    const group = (list: { r: VoCRecord; d: Date }[]) => {
      const map = new Map<number, VoCRecord[]>();
      list.forEach(({ r, d }) => {
        const k = d.getFullYear() * 12 + d.getMonth();
        const items = map.get(k);
        if (items) items.push(r);
        else map.set(k, [r]);
      });
      return map;
    };
    const byMonth = group(dated);
    const pastByMonth = history ? group(past) : byMonth;
    const multiYear = Math.floor(from / 12) !== Math.floor(end / 12);
    return Array.from({ length: count }, (_, i) => {
      const abs = from + i;
      const y = Math.floor(abs / 12);
      const m = abs % 12;
      const prev = npsBreakdown(pastByMonth.get(abs - 12) ?? []);
      return {
        key: `${y}-${m}`,
        label: multiYear ? `${MONTHS[m]} ’${String(y).slice(-2)}` : MONTHS[m],
        fullLabel: `${MONTHS[m]} ${y}`,
        ...npsBreakdown(byMonth.get(abs) ?? []),
        lastYear: { label: `${MONTHS[m]} ${y - 1}`, n: prev.n, nps: prev.nps },
      };
    });
  }

  // weekly: Monday-start weeks, at most the last 12
  const monday = (d: Date) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  };
  const lastMonday = monday(last);
  const firstMonday = monday(first);
  const weeks = Math.min(12, Math.round((lastMonday.getTime() - firstMonday.getTime()) / (7 * 86400000)) + 1);
  return Array.from({ length: weeks }, (_, i) => {
    const start = new Date(lastMonday);
    start.setDate(start.getDate() - (weeks - 1 - i) * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const list = dated.filter(x => x.d >= start && x.d < end).map(x => x.r);
    // 52 weeks earlier keeps the Monday start and the same week number
    const prevStart = new Date(start);
    prevStart.setDate(prevStart.getDate() - 364);
    const prevEnd = new Date(prevStart);
    prevEnd.setDate(prevEnd.getDate() + 7);
    const prev = npsBreakdown(past.filter(x => x.d >= prevStart && x.d < prevEnd).map(x => x.r));
    const w = isoWeek(start);
    return {
      key: `${w.year}-W${w.week}`,
      label: `W${w.week}`,
      fullLabel: `Week ${w.week} (from ${formatDay(start)})`,
      ...npsBreakdown(list),
      lastYear: { label: `week from ${formatDay(prevStart)}`, n: prev.n, nps: prev.nps },
    };
  });
}
