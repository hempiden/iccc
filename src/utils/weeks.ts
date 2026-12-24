// Calendar week of a survey date, shared by the facility charts on screen and in PowerPoint.
import { VoCRecord } from '../types';
import { surveyOfFacility } from './parser';
import { groupOf } from './presentCases';

/** Calendar week and year from a date string (returns null if missing/invalid). */
export const getYearAndWeekFromDate = (dateStr?: string): { year: number; week: number; weekKey: string } | null => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return null;

  try {
    let parsedDate: Date | null = null;

    // 1. Numeric Excel serial date (e.g. "46295")
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const serial = Number(trimmed);
      if (serial > 1000 && serial < 100000) {
        const d = new Date((serial - 25569) * 86400 * 1000);
        if (!isNaN(d.getTime())) {
          parsedDate = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        }
      }
    }

    // 2. YYYY-MM-DD or YYYY/MM/DD (with optional T or space time)
    if (!parsedDate) {
      const ymd = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
      if (ymd) {
        const y = parseInt(ymd[1], 10);
        const m = parseInt(ymd[2], 10) - 1;
        const d = parseInt(ymd[3], 10);
        const candidate = new Date(y, m, d);
        if (!isNaN(candidate.getTime()) && candidate.getFullYear() === y && candidate.getMonth() === m && candidate.getDate() === d) {
          parsedDate = candidate;
        }
      }
    }

    // 3. DD/MM/YYYY or DD-MM-YYYY (with MM/DD/YYYY disambiguation)
    if (!parsedDate) {
      const dmy = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[T\s].*)?$/);
      if (dmy) {
        const p1 = parseInt(dmy[1], 10);
        const p2 = parseInt(dmy[2], 10);
        let y = parseInt(dmy[3], 10);
        if (y < 100) y += y < 50 ? 2000 : 1900;

        let day = p1;
        let month = p2;
        if (p2 > 12) {
          day = p2;
          month = p1;
        }

        const candidate = new Date(y, month - 1, day);
        if (!isNaN(candidate.getTime()) && candidate.getFullYear() === y && candidate.getMonth() === month - 1 && candidate.getDate() === day) {
          parsedDate = candidate;
        }
      }
    }

    // 4. General Date fallback (handles ISO strings, "15 Jun 2026", etc.)
    if (!parsedDate) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        parsedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      } else {
        const dSlash = new Date(trimmed.replace(/-/g, '/'));
        if (!isNaN(dSlash.getTime())) {
          parsedDate = new Date(dSlash.getFullYear(), dSlash.getMonth(), dSlash.getDate());
        }
      }
    }

    if (!parsedDate || isNaN(parsedDate.getTime())) return null;

    const year = parsedDate.getFullYear();
    if (year < 1970 || year > 2100) return null;

    const startOfYear = new Date(year, 0, 1);
    const pastDaysOfYear = Math.round((parsedDate.getTime() - startOfYear.getTime()) / 86400000);
    const week = Math.max(1, Math.min(53, Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7)));
    const weekKey = `${year}-W${String(week).padStart(2, '0')}`;
    return { year, week, weekKey };
  } catch {
    return null;
  }
};

/** The week a response belongs to: response date, then creation date, then the first log entry. */
export function weekOfRecord(r: VoCRecord): { year: number; week: number; weekKey: string } | null {
  const raw = r.actionDetailsRaw?.match(/\[\s*(\d{1,4}[-/.]\d{1,4}[-/.]\d{2,4})/)?.[1];
  for (const c of [r.responseDate, r.creationDate, r.timeline?.[0]?.timestamp, raw]) {
    const w = getYearAndWeekFromDate(c);
    if (w) return w;
  }
  return null;
}

export type FacilitySurvey = 'SVC' | 'ASC' | 'GTW';
export const FACILITY_SURVEYS: FacilitySurvey[] = ['SVC', 'ASC', 'GTW'];

export interface FacilityWeek {
  weekKey: string;
  week: number;
  year: number;
  promoters: number;
  passives: number;
  detractors: number;
  total: number;
  /** Responses in the same week number a year earlier (null when no comparison data was given). */
  lastYear: number | null;
}

/**
 * Responses per survey per week for the latest `weeks` weeks that have responses,
 * with the same week a year earlier from `compare` (all responses).
 */
export function facilityWeeks(
  records: VoCRecord[],
  weeks = 12,
  compare?: VoCRecord[],
): Record<FacilitySurvey, FacilityWeek[]> {
  const rows = records.map(r => ({ r, w: weekOfRecord(r), ch: surveyOfFacility(r.interaction) as FacilitySurvey | null }));
  const keys = Array.from(new Set(rows.filter(x => x.w).map(x => x.w!.weekKey))).sort().slice(-weeks);
  const ly = new Map<string, number>();
  compare?.forEach(r => {
    const w = weekOfRecord(r);
    const ch = surveyOfFacility(r.interaction);
    if (!w || !ch) return;
    const k = `${ch}|${w.year + 1}-W${String(w.week).padStart(2, '0')}`;
    ly.set(k, (ly.get(k) || 0) + 1);
  });
  const out = {} as Record<FacilitySurvey, FacilityWeek[]>;
  FACILITY_SURVEYS.forEach(ch => {
    out[ch] = keys.map(k => {
      const [y, wk] = k.split('-W');
      const these = rows.filter(x => x.ch === ch && x.w?.weekKey === k);
      const g = these.map(x => groupOf(x.r));
      return {
        weekKey: k,
        week: Number(wk),
        year: Number(y),
        promoters: g.filter(v => v === 'Promoter').length,
        passives: g.filter(v => v === 'Passive').length,
        detractors: g.filter(v => v === 'Detractor').length,
        total: these.length,
        lastYear: compare ? ly.get(`${ch}|${k}`) || 0 : null,
      };
    });
  });
  return out;
}
