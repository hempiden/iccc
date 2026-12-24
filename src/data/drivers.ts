// Key driver scores: the optional 0–10 questions in the Medallia export
// ("Agent knowledge", "Website", "Courier waiting time" …), grouped like
// Medallia's "3. Additional Drivers scores" cards. Each survey response is
// counted once, even when it appears on several topic rows.

import { VoCRecord } from '../types';
import { getCleanSurveyId } from '../utils/parser';

export interface DriverGroup {
  id: string;
  title: string;
  /** Sub-headings inside the card, each with its driver columns (the Excel header). */
  sections: { label: string; drivers: string[] }[];
}

export const DRIVER_GROUPS: DriverGroup[] = [
  { id: 'people', title: 'People', sections: [{ label: 'KPH', drivers: ['Agent knowledge', 'Agent politeness', 'Agent helpfulness'] }] },
  { id: 'digital', title: 'Digitalization', sections: [{ label: 'Digitalization', drivers: ['Website', 'Booking solutions', 'Report quality'] }] },
  {
    id: 'service',
    title: 'Service quality',
    sections: [{ label: 'Key drivers', drivers: ['Interaction with DHL employee', 'Information', 'Speed of process', 'Proactivity'] }],
  },
  {
    id: 'pud',
    title: 'Pickup and delivery',
    sections: [
      { label: 'General', drivers: ['Courier waiting time', 'Courier professionalism', 'Adherence to instruction'] },
      { label: 'Pickup', drivers: ['On-time pick up', 'Appropriate vehicle type', 'Rescheduling'] },
      {
        label: 'Delivery',
        drivers: ['Transparency', 'Frequency of updates', 'Clarity of shipment information', 'Delivery options', 'Vehicle condition'],
      },
    ],
  },
  { id: 'svp', title: 'Service point', sections: [{ label: 'Service point', drivers: ['SVP location', 'SVP presentation', 'SVP waiting time'] }] },
  {
    id: 'customs',
    title: 'Customs clearance',
    sections: [{ label: 'Customs clearance', drivers: ['Visibility on customs clearance', 'Speed of clearance'] }],
  },
];

export const DRIVER_NAMES: string[] = DRIVER_GROUPS.flatMap(g => g.sections.flatMap(s => s.drivers));

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Reads the driver columns from one spreadsheet row. Only whole or decimal
 * scores 0–10 are kept; blanks and text are skipped.
 */
export function readDriverScores(row: Record<string, unknown>): Record<string, number> | undefined {
  const byKey = new Map(Object.keys(row).map(k => [squash(k), k]));
  const out: Record<string, number> = {};
  DRIVER_NAMES.forEach(name => {
    const key = byKey.get(squash(name));
    if (key === undefined) return;
    const raw = row[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') return;
    const v = Number(String(raw).trim());
    if (Number.isFinite(v) && v >= 0 && v <= 10) out[name] = v;
  });
  return Object.keys(out).length ? out : undefined;
}

export interface DriverRow {
  name: string;
  n: number;
  average: number | null;
  lowPct: number; // 0–6
  midPct: number; // 7–8
  highPct: number; // 9–10
}

/** One record per survey: topic rows of the same survey share their driver answers. */
function uniqueSurveys(records: VoCRecord[]): VoCRecord[] {
  const seen = new Map<string, VoCRecord>();
  records.forEach(r => {
    const id = getCleanSurveyId(r.surveyId || r.id);
    const prev = seen.get(id);
    if (!prev || (!prev.drivers && r.drivers)) seen.set(id, r);
  });
  return Array.from(seen.values());
}

export function driverRow(name: string, records: VoCRecord[]): DriverRow {
  const scores = uniqueSurveys(records)
    .map(r => r.drivers?.[name])
    .filter((v): v is number => typeof v === 'number');
  const n = scores.length;
  if (!n) return { name, n: 0, average: null, lowPct: 0, midPct: 0, highPct: 0 };
  const low = scores.filter(v => v <= 6).length;
  const high = scores.filter(v => v >= 9).length;
  return {
    name,
    n,
    average: scores.reduce((a, b) => a + b, 0) / n,
    lowPct: (low / n) * 100,
    midPct: ((n - low - high) / n) * 100,
    highPct: (high / n) * 100,
  };
}

export interface DriverGroupStats {
  group: DriverGroup;
  sections: { label: string; rows: DriverRow[] }[];
  answered: number; // responses that answered at least one driver in this group
}

export function driverGroupStats(records: VoCRecord[]): DriverGroupStats[] {
  const surveys = uniqueSurveys(records);
  return DRIVER_GROUPS.map(group => {
    const names = group.sections.flatMap(s => s.drivers);
    return {
      group,
      sections: group.sections
        .map(s => ({ label: s.label, rows: s.drivers.map(d => driverRow(d, surveys)).filter(r => r.n > 0) }))
        .filter(s => s.rows.length > 0),
      answered: surveys.filter(r => names.some(d => typeof r.drivers?.[d] === 'number')).length,
    };
  });
}

/** The surveys that gave this driver a score in the band, lowest score first. */
export function driverResponses(records: VoCRecord[], name: string, band: 'low' | 'mid' | 'high' | 'all' = 'all'): VoCRecord[] {
  return uniqueSurveys(records)
    .filter(r => {
      const v = r.drivers?.[name];
      if (typeof v !== 'number') return false;
      if (band === 'low') return v <= 6;
      if (band === 'mid') return v > 6 && v < 9;
      if (band === 'high') return v >= 9;
      return true;
    })
    .sort((a, b) => (a.drivers![name] ?? 0) - (b.drivers![name] ?? 0));
}
