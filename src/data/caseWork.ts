import { VoCRecord, CaseStage } from '../types';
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
  'stage',
  'stageUpdatedAt',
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
    if ((field === 'status' || field === 'stage' || field === 'stageUpdatedAt') && reopened) continue;
    if (field === 'status' || hasKept) {
      (merged as any)[field] = kept;
    }
  }
  // Medallia's closing note and case ID: keep them when the new export has no such column.
  for (const field of ['closingNotes', 'followUpSystem', 'systemCaseId'] as const) {
    if (!merged[field] && existing[field]) merged[field] = existing[field];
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

/** Board columns, in the order a survey moves through them. */
export const CASE_STAGES: { id: CaseStage; label: string; hint: string }[] = [
  { id: 'new', label: 'New surveys', hint: 'Not picked up yet' },
  { id: 'assigned', label: 'Assigned', hint: 'Has a person in charge' },
  { id: 'escalated', label: 'Escalated', hint: 'Raised to a lead or another team' },
  { id: 'facility', label: 'Facility alerted', hint: 'Sent to the facility to act' },
  { id: 'action', label: 'In action', hint: 'Fix or follow-up under way' },
  { id: 'closed', label: 'Closed', hint: 'Customer followed up, case done' },
  { id: 'summary', label: 'Summary updated', hint: 'Management summary written' },
];

const STAGE_IDS = new Set(CASE_STAGES.map(s => s.id));

/**
 * The column a survey sits in. A move the team made wins; otherwise it is
 * placed from its case status and owner, so nothing has to be sorted by hand
 * the first time the board opens.
 */
export function stageOf(r: Pick<VoCRecord, 'stage' | 'status' | 'owner' | 'customSummary'>): CaseStage {
  if (r.stage && STAGE_IDS.has(r.stage)) return r.stage;
  if (r.status === 'Completed') return r.customSummary?.trim() ? 'summary' : 'closed';
  if (r.status === 'In Progress') return 'action';
  const owner = (r.owner || '').trim().toLowerCase();
  if (owner && owner !== 'unassigned' && owner !== 'n/a') return 'assigned';
  return 'new';
}

/** The case status that goes with a column, so the list view and charts agree with the board. */
export function statusForStage(stage: CaseStage): VoCRecord['status'] {
  if (stage === 'new') return 'New';
  if (stage === 'closed' || stage === 'summary') return 'Completed';
  return 'In Progress';
}

/** A record moved to another column (status kept in step, time stamped). */
export function moveToStage(r: VoCRecord, stage: CaseStage, now: Date = new Date()): VoCRecord {
  return { ...r, stage, status: statusForStage(stage), stageUpdatedAt: now.toISOString() };
}

const headerKey = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Columns only our own workspace backup has (a Medallia export never does). */
const BACKUP_ONLY_COLUMNS = [
  'Primary Customer Comment (Combined)',
  'Timeline Events JSON',
  'In-System Comments JSON',
  'Board Stage',
  'Assigned Facility / Interaction',
].map(headerKey);

/**
 * True when the uploaded rows are our own workspace backup. A "Case Status"
 * column alone is not enough: the survey system's export can have one too, and
 * treating that file as a backup would overwrite the team's case work.
 */
export function isWorkspaceBackupRows(rows: Record<string, unknown>[]): boolean {
  const headers = new Set<string>();
  rows.forEach(row => Object.keys(row).forEach(k => headers.add(headerKey(k))));
  return headers.has('casestatus') && BACKUP_ONLY_COLUMNS.some(c => headers.has(c));
}
