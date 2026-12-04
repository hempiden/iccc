import { VoCRecord } from '../types';
import { parseActionDetails } from '../utils/parser';

export type CaseStatus = VoCRecord['status'];

/**
 * Reads a status cell from an uploaded file. Matching ignores case and
 * spacing; anything we don't recognise returns null so the caller can
 * fall back to its own rule instead of guessing.
 */
export function normaliseStatus(value: unknown): CaseStatus | null {
  if (value === undefined || value === null) return null;
  const s = String(value).toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return null;
  if (['completed', 'complete', 'closed', 'resolved', 'done'].includes(s)) return 'Completed';
  if (['inprogress', 'pending', 'ongoing', 'escalated', 'working'].includes(s)) return 'In Progress';
  if (['new', 'open', 'notstarted', 'unassigned'].includes(s)) return 'New';
  return null;
}

/** The fields the team edits in the app (case screen). */
export const CASE_WORK_FIELDS = [
  'status',
  'owner',
  'deadline',
  'customSummary',
  'actionSummary',
  'followUpComments',
  'comments',
] as const;

/**
 * Merges a freshly uploaded record into the one already on this computer.
 *
 * - A workspace backup (our own export, it has a "Case Status" column)
 *   restores everything from the file.
 * - Any other upload (the survey system's export) refreshes the survey
 *   data, but the team's case work — status, owner, deadline, summaries,
 *   comments — stays as it was, so a re-upload never undoes it.
 */
export function mergeUploadedRecord(
  existing: VoCRecord | undefined,
  uploaded: VoCRecord,
  isWorkspaceBackup: boolean,
): VoCRecord {
  if (!existing || isWorkspaceBackup) return uploaded;
  const merged: VoCRecord = { ...uploaded };
  // The case was closed here, but the new export's log has more entries and
  // ends on an escalation or a new alert: it is open again.
  const reopened =
    existing.status === 'Completed' &&
    uploaded.status !== 'Completed' &&
    parseActionDetails(uploaded.actionDetailsRaw || '').length >
      parseActionDetails(existing.actionDetailsRaw || '').length;
  for (const field of CASE_WORK_FIELDS) {
    const kept = existing[field];
    const hasKept = Array.isArray(kept) ? kept.length > 0 : kept !== undefined && kept !== null && kept !== '';
    if (field === 'status' && reopened) continue;
    if (field === 'status' || hasKept) {
      (merged as any)[field] = kept;
    }
  }
  return merged;
}

/** Saved date window. null = "from the first response" / "up to the latest". */
export interface DateWindow {
  start: number | null;
  end: number | null;
}

export function readDateWindow(raw: string | null): DateWindow {
  if (!raw) return { start: null, end: null };
  try {
    const v = JSON.parse(raw);
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    return { start: num(v?.start), end: num(v?.end) };
  } catch {
    return { start: null, end: null };
  }
}

/** Applies a saved window to the data's range, keeping it inside the data. */
export function resolveDateWindow(saved: DateWindow, min: number, max: number): { start: number; end: number } {
  let start = saved.start === null ? min : Math.min(Math.max(saved.start, min), max);
  let end = saved.end === null ? max : Math.min(Math.max(saved.end, min), max);
  if (start > end) {
    start = min;
    end = max;
  }
  return { start, end };
}
