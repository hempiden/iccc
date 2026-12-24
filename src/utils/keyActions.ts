import type { VoCRecord } from '../types';

export interface KeyAction { timestamp?: string; action: string; pic?: string }

/**
 * The "Key actions taken" list on the Action Matrix slide (presentation + PPTX).
 * Piden: it follows the team's Actions Taken Summary, one line per action; only when
 * no summary is written does it fall back to the case log.
 */
export function keyActions(record: VoCRecord): KeyAction[] {
  const summary = (record.actionSummary || '').trim();
  if (summary) {
    return summary
      .split(/\r?\n+/)
      .map(line => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
      .filter(Boolean)
      .map(action => ({ action }));
  }
  if (record.timeline && record.timeline.length > 0) return record.timeline;
  const text = (record.followUpComments || '').trim();
  return text ? [{ timestamp: record.responseDate || 'Recent', action: text, pic: record.owner || undefined }] : [];
}
