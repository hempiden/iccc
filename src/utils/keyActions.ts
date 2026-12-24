import type { VoCRecord, TimelineEvent } from '../types';

export interface KeyAction { timestamp?: string; action: string; pic?: string }

/** Medallia's own alert events ("Alert Created", "Alert status set to New", …): not actions the team took. */
export function isSystemLogEntry(action: string): boolean {
  const a = action.trim().toLowerCase();
  return (
    /^alert (created|assigned|closed|status|re-?opened|escalated|updated)\b/.test(a) ||
    /^case (updated|closed|created|assigned)\b/.test(a) ||
    /^(status (set|changed) to)\b/.test(a)
  );
}

const lines = (text: string) =>
  text
    .split(/\r?\n+/)
    .map(line => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);

/** One action per line; the entry's date stays on its first line. */
function splitEntry(e: TimelineEvent): KeyAction[] {
  return lines(e.action).map((action, i) => ({ timestamp: i === 0 ? e.timestamp : undefined, action, pic: i === 0 ? e.pic : undefined }));
}

/**
 * The "Key actions taken" list on the Action Matrix slide (presentation + PPTX).
 * Piden: it shows what the team actually did, in this order:
 *  1. the Actions Taken Summary written on the case screen;
 *  2. the team's own entries in the timeline log ("Called customer…"), without Medallia's alert events;
 *  3. Medallia's "Notes" written when the case was closed;
 *  4. only when none of those exist, the case log as it is.
 */
export function keyActions(record: VoCRecord): KeyAction[] {
  const summary = (record.actionSummary || '').trim();
  if (summary) return lines(summary).map(action => ({ action }));

  const timeline = record.timeline || [];
  const team = timeline.filter(e => e.action && !isSystemLogEntry(e.action));
  if (team.length) return team.flatMap(splitEntry);

  const notes = (record.closingNotes || '').trim();
  if (notes) return lines(notes).map(action => ({ action }));

  if (timeline.length > 0) return timeline;
  const text = (record.followUpComments || '').trim();
  return text ? [{ timestamp: record.responseDate || 'Recent', action: text, pic: record.owner || undefined }] : [];
}
