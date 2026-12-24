import type { VoCRecord } from '../types';

export type NpsGroup = 'Detractor' | 'Passive' | 'Promoter';
export const NPS_GROUPS: NpsGroup[] = ['Detractor', 'Passive', 'Promoter'];
/** Detractors and passives first: they are the cases the meeting needs to talk about. */
export const DEFAULT_GROUPS: NpsGroup[] = ['Detractor', 'Passive'];

export interface PresentChoice {
  groups: NpsGroup[];
  /** Survey keys ticked to present. Empty = every case in the chosen groups. */
  picked: string[];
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
    return { groups: groups.length ? groups : DEFAULT_GROUPS, picked };
  } catch {
    return { groups: DEFAULT_GROUPS, picked: [] };
  }
}
