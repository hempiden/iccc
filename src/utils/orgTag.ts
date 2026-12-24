/**
 * Medallia adds "(DHL KH)" after every Cambodia user's name ("Meun Meas (DHL KH)").
 * Piden asked for it gone from every page, slide and email, so names are stored and shown without it.
 */
import type { VoCRecord } from '../types';

const ORG_TAG = /\s*\(\s*DHL\s+KH\s*\)/gi;

export function withoutOrgTag(text: string): string;
export function withoutOrgTag(text: string | undefined): string | undefined;
export function withoutOrgTag(text: string | undefined): string | undefined {
  return typeof text === 'string' ? text.replace(ORG_TAG, '') : text;
}

/** The same record with "(DHL KH)" taken out of names, the case log and summaries. */
export function recordWithoutOrgTag(r: VoCRecord): VoCRecord {
  const textFields = ['owner', 'actionDetailsRaw', 'actionSummary', 'customSummary', 'closingNotes'] as const;
  let changed = false;
  const next: VoCRecord = { ...r };
  for (const f of textFields) {
    const v = (r as any)[f];
    if (typeof v === 'string' && ORG_TAG.test(v)) { (next as any)[f] = withoutOrgTag(v); changed = true; }
    ORG_TAG.lastIndex = 0;
  }
  if (Array.isArray(r.timeline)) {
    const tl = r.timeline.map(t => {
      const action = withoutOrgTag(t.action);
      const pic = withoutOrgTag(t.pic);
      return action !== t.action || pic !== t.pic ? { ...t, action, pic } : t;
    });
    if (tl.some((t, i) => t !== r.timeline![i])) { next.timeline = tl; changed = true; }
  }
  if (Array.isArray((r as any).comments)) {
    const cs = (r as any).comments.map((c: any) => {
      const author = withoutOrgTag(c.author);
      const text = withoutOrgTag(c.text);
      return author !== c.author || text !== c.text ? { ...c, author, text } : c;
    });
    if (cs.some((c: any, i: number) => c !== (r as any).comments[i])) { (next as any).comments = cs; changed = true; }
  }
  return changed ? next : r;
}
