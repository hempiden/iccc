import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore/lite';
import { db } from '../utils/firebase';
import { VoCRecord, VoCComment, CaseStage } from '../types';
import { parseActionDetails } from '../utils/parser';

/**
 * The team's work on a survey (board stage, status, person in charge, deadline,
 * summaries, comments). It is kept in Firestore under the signed-in user and the
 * survey ID, so re-uploading the survey export never loses it.
 *
 * The survey itself (customer, comment, scores, contact details) is never sent:
 * it stays on this computer.
 */
export interface CaseWork {
  surveyId: string;
  status: VoCRecord['status'];
  stage?: CaseStage;
  stageUpdatedAt?: string;
  owner?: string;
  deadline?: string;
  customSummary?: string;
  actionSummary?: string;
  followUpComments?: string;
  comments?: VoCComment[];
  /** How many case-log entries the survey had when this was saved (to spot a reopened case). */
  logCount: number;
  updatedAt: string;
}

const MAX_TEXT = 5000;
const clip = (v: unknown, max = MAX_TEXT): string | undefined => {
  if (v === undefined || v === null) return undefined;
  const s = String(v);
  return s.trim() ? s.slice(0, max) : undefined;
};

/** Firestore document ID for a survey (only letters, digits, - and _). */
export function caseWorkDocId(surveyId: string): string {
  const id = String(surveyId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return id || '_';
}

/** True when the team has done something on this survey that a re-upload must not undo. */
export function hasTeamWork(r: VoCRecord): boolean {
  return !!(
    r.stage ||
    r.stageUpdatedAt ||
    r.customSummary?.trim() ||
    r.actionSummary?.trim() ||
    r.followUpComments?.trim() ||
    (r.comments && r.comments.length > 0)
  );
}

/** The case-work part of a record, ready to save (no customer data). */
export function caseWorkOf(r: VoCRecord, now: Date = new Date()): CaseWork {
  const work: CaseWork = {
    surveyId: String(r.id),
    status: r.status,
    logCount: parseActionDetails(r.actionDetailsRaw || '').length,
    updatedAt: now.toISOString(),
  };
  if (r.stage) work.stage = r.stage;
  if (r.stageUpdatedAt) work.stageUpdatedAt = r.stageUpdatedAt;
  const owner = clip(r.owner, 200);
  if (owner) work.owner = owner;
  const deadline = clip(r.deadline, 64);
  if (deadline) work.deadline = deadline;
  const customSummary = clip(r.customSummary);
  if (customSummary) work.customSummary = customSummary;
  const actionSummary = clip(r.actionSummary);
  if (actionSummary) work.actionSummary = actionSummary;
  const followUpComments = clip(r.followUpComments);
  if (followUpComments) work.followUpComments = followUpComments;
  if (r.comments && r.comments.length > 0) {
    work.comments = r.comments.slice(-200).map(c => ({
      id: String(c.id).slice(0, 128),
      timestamp: String(c.timestamp).slice(0, 64),
      author: String(c.author || '').slice(0, 200),
      role: String(c.role || '').slice(0, 100),
      text: String(c.text || '').slice(0, MAX_TEXT),
    }));
  }
  return work;
}

/** Whether two saves carry the same work (ignores when they were saved). */
export function sameCaseWork(a: CaseWork | undefined, b: CaseWork): boolean {
  if (!a) return false;
  const { updatedAt: _a, ...restA } = a;
  const { updatedAt: _b, ...restB } = b;
  return JSON.stringify(sortKeys(restA)) === JSON.stringify(sortKeys(restB));
}

function sortKeys(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
}

/**
 * Puts the saved case work back on a freshly loaded or uploaded survey.
 * If the new export shows the case was opened again after the team closed it
 * (more log entries, and the log no longer ends closed), the board stage and
 * status follow the export; everything else the team wrote is kept.
 */
export function applyCaseWork(r: VoCRecord, work: CaseWork | undefined): VoCRecord {
  if (!work) return r;
  const logNow = parseActionDetails(r.actionDetailsRaw || '').length;
  const reopened = work.status === 'Completed' && r.status !== 'Completed' && logNow > work.logCount;
  const merged: VoCRecord = { ...r };
  if (!reopened) {
    merged.status = work.status;
    if (work.stage) merged.stage = work.stage;
    if (work.stageUpdatedAt) merged.stageUpdatedAt = work.stageUpdatedAt;
  }
  if (work.owner) merged.owner = work.owner;
  if (work.deadline) merged.deadline = work.deadline;
  if (work.customSummary) merged.customSummary = work.customSummary;
  if (work.actionSummary) merged.actionSummary = work.actionSummary;
  if (work.followUpComments) merged.followUpComments = work.followUpComments;
  if (work.comments && work.comments.length > 0) merged.comments = work.comments;
  return merged;
}

/** All saved case work of this user, by survey ID. */
export async function fetchCaseWork(userId: string): Promise<Map<string, CaseWork>> {
  const snap = await getDocs(collection(db, 'users', userId, 'case_work'));
  const map = new Map<string, CaseWork>();
  snap.docs.forEach(d => {
    const data = d.data() as CaseWork;
    if (data && data.surveyId) map.set(String(data.surveyId), data);
  });
  return map;
}

/** Saves one survey's case work. */
export async function saveCaseWork(userId: string, work: CaseWork): Promise<void> {
  await setDoc(doc(db, 'users', userId, 'case_work', caseWorkDocId(work.surveyId)), work);
}

/** Saves many at once (backups, first copy to the cloud). */
export async function saveCaseWorkMany(userId: string, works: CaseWork[]): Promise<void> {
  for (let i = 0; i < works.length; i += 400) {
    const batch = writeBatch(db);
    works.slice(i, i + 400).forEach(w => {
      batch.set(doc(db, 'users', userId, 'case_work', caseWorkDocId(w.surveyId)), w);
    });
    await batch.commit();
  }
}

/**
 * The records whose case work isn't in the cloud yet (or differs), limited to
 * surveys the team has actually worked on.
 */
export function caseWorkToSync(records: VoCRecord[], saved: Map<string, CaseWork>, now: Date = new Date()): CaseWork[] {
  const out: CaseWork[] = [];
  for (const r of records) {
    const work = caseWorkOf(r, now);
    const existing = saved.get(String(r.id));
    if (!existing && !hasTeamWork(r)) continue;
    if (sameCaseWork(existing, work)) continue;
    out.push(work);
  }
  return out;
}
