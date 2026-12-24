import { facilityOf } from './parser';
import type { VoCRecord } from '../types';
import { responseDate } from '../data/metrics';

export type NpsGroup = 'Detractor' | 'Passive' | 'Promoter';
export const NPS_GROUPS: NpsGroup[] = ['Detractor', 'Passive', 'Promoter'];
/** Detractors and passives first: they are the cases the meeting needs to talk about. */
export const DEFAULT_GROUPS: NpsGroup[] = ['Detractor', 'Passive'];

export interface PresentChoice {
  groups: NpsGroup[];
  /** Survey keys ticked to present. Empty = every case in the chosen groups. */
  picked: string[];
  /** The one date filter of presentation mode ("YYYY-MM-DD", empty = all dates). Every page but the Summary follows it. */
  from?: string;
  to?: string;
}

export const caseKey = (r: VoCRecord) => String(r.surveyId || r.id);

export const groupOf = (r: VoCRecord): NpsGroup => {
  if (r.category === 'Detractor' || r.category === 'Passive' || r.category === 'Promoter') return r.category;
  const s = Number(r.likelihood);
  return s >= 9 ? 'Promoter' : s >= 7 ? 'Passive' : 'Detractor';
};

const RANK: Record<NpsGroup, number> = { Detractor: 0, Passive: 1, Promoter: 2 };
const dateOf = (r: VoCRecord) => Date.parse(r.responseDate || r.creationDate || '') || 0;

/** Cases in the chosen groups: detractors, then passives, then promoters; lowest score, then newest, first. */
export function casePool(cases: VoCRecord[], groups: NpsGroup[]): VoCRecord[] {
  const keep = new Set(groups);
  return cases
    .filter(r => keep.has(groupOf(r)))
    .sort((a, b) =>
      RANK[groupOf(a)] - RANK[groupOf(b)] ||
      (Number(a.likelihood) || 0) - (Number(b.likelihood) || 0) ||
      dateOf(b) - dateOf(a));
}

/**
 * What goes on the Detail VOC slides: only the ticked cases, worst first (Piden: Detail VOC follows
 * the ticks). The group chips only narrow the list to pick from; a ticked case always shows.
 */
export function presentedCases(cases: VoCRecord[], choice: PresentChoice): VoCRecord[] {
  if (choice.picked.length === 0) return [];
  const ticked = new Set(choice.picked);
  return casePool(cases, NPS_GROUPS).filter(r => ticked.has(caseKey(r)));
}

export function readChoice(raw: string | null): PresentChoice {
  try {
    const v = raw ? JSON.parse(raw) : null;
    const groups = Array.isArray(v?.groups) ? v.groups.filter((g: unknown) => NPS_GROUPS.includes(g as NpsGroup)) : DEFAULT_GROUPS;
    const picked = Array.isArray(v?.picked) ? v.picked.filter((p: unknown) => typeof p === 'string') : [];
    const day = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : '');
    return { groups: groups.length ? groups : DEFAULT_GROUPS, picked, from: day(v?.from), to: day(v?.to) };
  } catch {
    return { groups: DEFAULT_GROUPS, picked: [] };
  }
}

/** "2026-12-19" for a date, in local time (what a date input shows). */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Keep cases answered between `from` and `to` (both "YYYY-MM-DD", either may be empty). Undated cases only pass with no range. */
export function inDateRange(cases: VoCRecord[], from: string, to: string): VoCRecord[] {
  if (!from && !to) return cases;
  return cases.filter(r => {
    const d = responseDate(r);
    if (!d) return false;
    const day = isoDay(d);
    return (!from || day >= from) && (!to || day <= to);
  });
}

/** The `days`-day window ending on the newest case's date, as [from, to]. */
export function lastDays(cases: VoCRecord[], days: number): [string, string] | null {
  const times = cases.map(r => responseDate(r)?.getTime()).filter((t): t is number => t !== undefined);
  if (times.length === 0) return null;
  const end = new Date(Math.max(...times));
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));
  return [isoDay(start), isoDay(end)];
}

export interface SlideFilter {
  /** 'All' or a facility chip (PNHSVC…, "Other"). */
  facility: string;
  from: string;
  to: string;
  /** Empty = every NPS category. */
  groups: NpsGroup[];
}

export const NO_SLIDE_FILTER: SlideFilter = { facility: 'All', from: '', to: '', groups: [] };

/** The facility slide's slicers: facility, answered date range and NPS category. */
export function sliceRecords(records: VoCRecord[], f: SlideFilter): VoCRecord[] {
  return inDateRange(records, f.from, f.to).filter(
    r => (f.facility === 'All' || facilityOf(r) === f.facility) && (f.groups.length === 0 || f.groups.includes(groupOf(r))),
  );
}

/** The Summary slide: the last 13 calendar months up to the newest response (Piden), whatever the date filter. */
export function lastMonths(records: VoCRecord[], months = 13): VoCRecord[] {
  const times = records.map(r => responseDate(r)?.getTime()).filter((t): t is number => t !== undefined);
  if (times.length === 0) return records;
  const end = new Date(Math.max(...times));
  const from = isoDay(new Date(end.getFullYear(), end.getMonth() - (months - 1), 1));
  return inDateRange(records, from, isoDay(end));
}
