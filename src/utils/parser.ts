import { recordWithoutOrgTag } from './orgTag';
import { TimelineEvent, VoCRecord } from '../types';

/**
 * Parses raw action details into structured timeline events.
 * Handles messy text with timestamp brackets: [YYYY-MM-DD HH:MM:SS] Action description;
 * Even works across multiple lines and with or without semicolon delimiters.
 */
export function parseActionDetails(rawText: string, fallbackDate: string = 'N/A'): TimelineEvent[] {
  if (!rawText) return [];

  const timeline: TimelineEvent[] = [];
  
  // A highly robust timestamp regex that matches various formats inside brackets, allowing optional spaces:
  // e.g. [2026-06-02 16:58:34], [ 2026-06-02 16:58:34 ], [02/06/2026 16:58:34], [2026-06-02], [2026-06-02 16:58]
  const timestampRegex = /\[\s*(\d{1,4}[-/.]\d{1,4}[-/.]\d{2,4}(?:[\s\u00A0T]+\d{1,2}:\d{1,2}(?::\d{1,2})?(?:\s*[AaPpMm]{2})?)?)\s*\]/g;

  interface TempMatch {
    timestamp: string;
    startIndex: number;
    endIndex: number;
  }

  const matches: TempMatch[] = [];
  let match;
  
  timestampRegex.lastIndex = 0;
  while ((match = timestampRegex.exec(rawText)) !== null) {
    matches.push({
      timestamp: match[1].trim(),
      startIndex: match.index,
      endIndex: timestampRegex.lastIndex
    });
  }

  if (matches.length > 0) {
    for (let i = 0; i < matches.length; i++) {
      const current = matches[i];
      const next = matches[i + 1];
      
      const actionStart = current.endIndex;
      const actionEnd = next ? next.startIndex : rawText.length;
      
      let action = rawText.substring(actionStart, actionEnd).trim();
      
      // Clean up trailing/leading punctuation, semicolons, commas, or extra separator noise
      action = action
        .replace(/^[:;\s,·•-]+/, '') // leading punctuation/whitespace
        .replace(/[:;\s,·•-]+$/, '') // trailing punctuation/whitespace
        .trim();
        
      if (action) {
        timeline.push({
          timestamp: current.timestamp,
          action: action
        });
      }
    }
  }

  // If regex parsing didn't find any standard timestamps, but text exists, treat the entire text as one initial action
  if (timeline.length === 0 && rawText.trim().length > 0) {
    timeline.push({
      timestamp: fallbackDate,
      action: rawText.trim()
    });
  }

  // Sort timeline events chronologically (or preserve order as in log)
  return timeline;
}

/**
 * Heals a record's parsed timeline if it was previously saved with a failed/N/A parsing,
 * but still has the raw logs in `actionDetailsRaw`.
 */
export function healRecordTimeline(record: VoCRecord): VoCRecord {
  if (!record) return record;
  
  let timeline = record.timeline || [];
  const fallbackDate = record.creationDate || record.responseDate || 'N/A';

  if (timeline.length === 0 && record.actionDetailsRaw) {
    timeline = parseActionDetails(record.actionDetailsRaw, fallbackDate);
  } else {
    // If any event has 'N/A' as timestamp, heal it with record dates
    timeline = timeline.map(event => {
      if (!event.timestamp || event.timestamp === 'N/A') {
        return {
          ...event,
          timestamp: fallbackDate
        };
      }
      return event;
    });
  }

  return recordWithoutOrgTag(correctInferredStatus({
    ...record,
    timeline
  }));
}

type CaseStatus = 'New' | 'In Progress' | 'Completed';

/** What one log entry says about the case's status, or null when it says nothing. */
export function statusOfLogEntry(action: string): CaseStatus | null {
  const a = action.toLowerCase();
  const setTo = a.match(/status (?:set|changed) to:?\s*([a-z ]+)/);
  if (setTo) {
    const s = setTo[1].replace(/[^a-z]/g, '');
    if (['completed', 'complete', 'closed', 'resolved', 'done'].some(w => s.startsWith(w))) return 'Completed';
    if (['inprogress', 'pending', 'ongoing', 'escalated', 'working'].some(w => s.startsWith(w))) return 'In Progress';
    if (['new', 'open', 'reopened'].some(w => s.startsWith(w))) return 'New';
  }
  if (/\b(alert|case) (closed|completed|resolved)\b/.test(a) || a.includes('case completed')) return 'Completed';
  if (/\bescalat/.test(a)) return 'In Progress';
  if (/\b(alert|case) (re-?opened)\b/.test(a)) return 'In Progress';
  if (a.includes('case in progress') || a.includes('status: in progress')) return 'In Progress';
  if (/\balert created\b/.test(a)) return 'New';
  return null;
}

/** Log entries in the order they happened (timestamps when readable, else log order). */
function entriesInOrder(rawText: string): string[] {
  const events = parseActionDetails(rawText);
  const withTime = events.map((e, i) => {
    const t = Date.parse(e.timestamp.replace(' ', 'T'));
    return { action: e.action, i, t: Number.isFinite(t) ? t : null };
  });
  if (withTime.every(e => e.t !== null)) {
    withTime.sort((x, y) => (x.t as number) - (y.t as number) || x.i - y.i);
  }
  // One bracketed entry can hold several actions separated by ";".
  return withTime.flatMap(e => e.action.split(';').map(s => s.trim()).filter(Boolean));
}

/**
 * The status the case log ends on: the LATEST entry that says something
 * about status wins. An early "Alert Closed" followed by "Alert Escalated"
 * or a new "Alert Created" means the case is open again.
 * Returns null when the log never mentions status.
 */
export function statusFromLog(rawText: string): CaseStatus | null {
  if (!rawText) return null;
  let status: CaseStatus | null = null;
  for (const entry of entriesInOrder(rawText)) {
    const s = statusOfLogEntry(entry);
    if (s) status = s;
  }
  return status;
}

/**
 * Infers Case Status from the case log. Defaults to 'New'.
 */
export function inferStatus(_timeline: TimelineEvent[], rawText: string): CaseStatus {
  return statusFromLog(rawText) ?? 'New';
}

/**
 * The rule used before 2026-12-04: any "alert closed" anywhere in the log
 * meant Completed. Kept only to recognise records whose saved status came
 * from that rule, so they can be corrected (see correctInferredStatus).
 */
function oldInferredStatus(rawText: string): CaseStatus {
  const t = (rawText || '').toLowerCase();
  if (['alert closed', 'case closed', 'status set to closed', 'status set to completed', 'case completed'].some(w => t.includes(w))) return 'Completed';
  if (['status set to in progress', 'case in progress', 'status: in progress'].some(w => t.includes(w))) return 'In Progress';
  return 'New';
}

/**
 * Fixes a saved record marked Completed only because the old rule saw an
 * early "Alert Closed", while its log ends on an escalation or a new alert.
 * Records the team worked on in the app (actions added to the timeline)
 * keep the status they set.
 */
export function correctInferredStatus(record: VoCRecord): VoCRecord {
  if (record.status !== 'Completed' || !record.actionDetailsRaw) return record;
  if (oldInferredStatus(record.actionDetailsRaw) !== 'Completed') return record;
  const fromLog = statusFromLog(record.actionDetailsRaw);
  if (!fromLog || fromLog === 'Completed') return record;
  const logEvents = parseActionDetails(record.actionDetailsRaw).length;
  if ((record.timeline?.length ?? 0) > logEvents) return record;
  return { ...record, status: fromLog };
}

/**
 * Formats or computes target deadline based on record response/creation date or explicit deadline.
 */
export function formatTargetDeadline(dateStr?: string, explicitDeadline?: string): string {
  if (explicitDeadline && explicitDeadline !== '30 Apr' && explicitDeadline !== 'N/A' && explicitDeadline.trim() !== '') {
    return explicitDeadline;
  }
  if (!dateStr || dateStr === 'N/A') return 'N/A';
  
  try {
    const cleaned = dateStr.replace(/\[|\]/g, '').trim();
    // Match date YYYY-MM-DD or MM/DD/YYYY
    const d = new Date(cleaned.replace(/-/g, '/'));
    if (isNaN(d.getTime())) {
      const parts = cleaned.match(/(\d{1,2})\s+([A-Za-z]{3})/);
      if (parts) {
        return `${parts[1]} ${parts[2]}`;
      }
      return 'N/A';
    }
    // Calculate 2-day target SLA deadline
    const targetDate = new Date(d.getTime() + 2 * 24 * 60 * 60 * 1000);
    const day = String(targetDate.getDate()).padStart(2, '0');
    const month = targetDate.toLocaleString('en-US', { month: 'short' });
    return `${day} ${month}`;
  } catch {
    return 'N/A';
  }
}

/**
 * Resolves the follow-up status tag for a VoC record (e.g. "Detractor: No follow-up", "Detractor: Requested follow-up", etc.)
 */
export function getFollowUpTag(r: VoCRecord): string {
  if (r.alertType) return r.alertType;
  
  if (r.actionDetailsRaw) {
    if (r.actionDetailsRaw.includes('Detractor: Requested follow-up')) {
      return 'Detractor: Requested follow-up';
    }
    if (r.actionDetailsRaw.includes('Detractor: No follow-up')) {
      return 'Detractor: No follow-up';
    }
    if (r.actionDetailsRaw.includes('Passive follow-up required')) {
      return 'Passive follow-up required';
    }
    if (r.actionDetailsRaw.includes('Critical detractor alert')) {
      return 'Critical detractor alert';
    }
  }

  if (r.category === 'Promoter' || (typeof r.likelihood === 'number' && r.likelihood >= 9)) {
    return 'Promoter feedback';
  }
  if (r.category === 'Passive' || (typeof r.likelihood === 'number' && (r.likelihood === 7 || r.likelihood === 8))) {
    return 'Passive follow-up';
  }
  
  if (r.followUpComments && r.followUpComments.toLowerCase().includes('requested')) {
    return 'Detractor: Requested follow-up';
  }
  
  return 'Detractor: No follow-up';
}

/**
 * Maps standard NPS score (0-10) to category.
 */
export function getNPSCategory(score: number): 'Promoter' | 'Passive' | 'Detractor' {
  if (score >= 9) return 'Promoter';
  if (score >= 7) return 'Passive';
  return 'Detractor';
}

/**
 * Business Analyst Intelligence: Classifies customer comment into core Topics/Themes
 */
export function classifyTopic(comment: string, transactionName?: string): string {
  const text = comment.toLowerCase();
  
  // High-priority matches
  if (text.includes('customs') || text.includes('clearance') || text.includes('broker') || text.includes('duties') || text.includes('permit') || text.includes('tax') || text.includes('formal')) {
    return 'Customs Clearance';
  }
  
  if (text.includes('price') || text.includes('expensive') || text.includes('surcharge') || text.includes('fee') || text.includes('ppwk') || text.includes('charge') || text.includes('cost')) {
    return 'Price';
  }

  if (text.includes('billing') || text.includes('invoice') || text.includes('invoice accuracy') || text.includes('charged') || text.includes('payment') || text.includes('mybill')) {
    return 'Invoicing and Payment';
  }

  if (text.includes('app') || text.includes('website') || text.includes('tracking') || text.includes('monitored') || text.includes('hotline') || text.includes('ivr') || text.includes('phone') || text.includes('telegram') || text.includes('communication') || text.includes('email')) {
    return 'Digital User Experience';
  }

  if (text.includes('pick up') || text.includes('picks up') || text.includes('picked-up') || text.includes('schedule') || text.includes('drop it off') || text.includes('drop-off') || text.includes('svp') || text.includes('service point')) {
    return 'Pickup';
  }

  if (text.includes('courier') || text.includes('polite') || text.includes('friendly') || text.includes('helpful') || text.includes('professional') || text.includes('staff') || text.includes('morality') || text.includes('employees') || text.includes('driver')) {
    return 'People';
  }

  if (text.includes('delivery') || text.includes('delivered') || text.includes('transit') || text.includes('on time') || text.includes('timed') || text.includes('delay') || text.includes('arrive') || text.includes('route')) {
    return 'Delivery';
  }

  if (text.includes('support') || text.includes('help') || text.includes('resolved') || text.includes('customer service') || text.includes('helpline')) {
    return 'Support';
  }

  if (text.includes('book service') || text.includes('booking') || text.includes('booking tool')) {
    return 'Booking';
  }

  if (text.includes('information') || text.includes('info') || text.includes('regulations')) {
    return 'Information';
  }

  // Fallback on transaction if available
  if (transactionName) {
    const tx = transactionName.toLowerCase();
    if (tx.includes('clearance') || tx.includes('duties')) return 'Customs Clearance';
    if (tx.includes('pickup') || tx.includes('drop')) return 'Pickup';
    if (tx.includes('delivery')) return 'Delivery';
    if (tx.includes('management') || tx.includes('self-service')) return 'Digital User Experience';
  }

  return 'Brand';
}

/**
 * Business Analyst Intelligence: Analyzes sentiment of comment
 */
export function analyzeSentiment(comment: string, score: number): 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'NO_OPINION' {
  const text = comment.toLowerCase();
  
  if (text === '' || text.includes('no comment') || text === 'no comment provided.') {
    return 'NO_OPINION';
  }

  if (score >= 9) {
    // Promoters are usually positive, unless they complain about price/surcharges
    if (text.includes('expensive') || text.includes('high surcharge') || text.includes('but') && (text.includes('expensive') || text.includes('delay'))) {
      return 'NEUTRAL';
    }
    return 'POSITIVE';
  }

  if (score >= 7) {
    // Passives are mixed or neutral
    if (text.includes('good') || text.includes('great') || text.includes('fast') || text.includes('friendly')) {
      if (text.includes('but') || text.includes('however') || text.includes('expensive') || text.includes('delay')) {
        return 'NEUTRAL'; // mixed
      }
      return 'POSITIVE';
    }
    return 'NEUTRAL';
  }

  // Detractors are negative
  return 'NEGATIVE';
}

/**
 * Extracts the clean numerical/alphanumeric Survey ID without concatenated topic suffixes (e.g., "290628401_Pickup" -> "290628401")
 */
export function getCleanSurveyId(id?: string): string {
  if (!id) return '';
  let clean = String(id).trim().replace(/^["']|["']$/g, '');
  if (clean.includes('_')) {
    clean = clean.split('_')[0];
  }
  if (clean.length === 11 && clean.startsWith('22')) {
    clean = clean.substring(2);
  }
  return clean;
}

/**
 * Extracts suffix tag if concatenated with survey ID (e.g. "290628401_Pickup" -> "Pickup")
 */
export function getSurveyIdSuffix(id?: string): string | undefined {
  if (!id) return undefined;
  const str = String(id).trim();
  if (!str.includes('_')) return undefined;
  const parts = str.split('_');
  if (parts.length > 1 && parts[1]) {
    return parts.slice(1).join('_');
  }
  return undefined;
}

/**
 * Generates the Medallia URL for a given Survey ID, handling 11-digit IDs with leading '22'
 * and stripping any concatenated topic suffix (e.g. '_Pickup') to prevent broken URLs.
 */
export function getSurveyUrl(id: string): string {
  const cleanId = getCleanSurveyId(id);
  return `https://dhl.medallia.eu/sso/dhl/applications/ex_WEB-9/pages/435?roleId=556&v.id=%22${encodeURIComponent(cleanId)}%22`;
}

export type SurveyChannel = 'SVC' | 'ASC' | 'GTW';

/** Which survey a response belongs to, read from its "Interaction Facility"
 *  (e.g. PNHSVC → SVC). null when the facility is missing or unknown. */
export function surveyOfFacility(facility: string | undefined | null): SurveyChannel | null {
  const f = String(facility ?? '').toUpperCase();
  if (f.includes('SVC')) return 'SVC';
  if (f.includes('ASC')) return 'ASC';
  if (f.includes('GTW')) return 'GTW';
  return null;
}

export const FACILITY_OTHER = 'Other';

/** The facilities that get a chip in the Case CRM slicer, in this order (Piden, 2026-12-24). */
export const FACILITY_CHIPS = ['PNHASC', 'PNHSVC', 'PNHGTW', 'PNHSRP'];

/**
 * A response's Interaction Facility as shown in the slicer. Only Phnom Penh
 * facilities (PNH…) are under the team's control, so each gets its own chip;
 * anything else (other countries' facilities, or none) is grouped as "Other".
 */
export function facilityOf(r: { interaction?: string }): string {
  const f = String(r.interaction ?? '').trim().toUpperCase();
  return f.startsWith('PNH') ? f : FACILITY_OTHER;
}
