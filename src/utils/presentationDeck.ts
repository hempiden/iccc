// The PowerPoint download of presentation mode: the same pages in the same order.
// Summary, NPS by transaction, key drivers, facility weekly charts, ICCC+ topics,
// then one Action Matrix slide per ticked case.
import type pptxgen from 'pptxgenjs';

import { VoCRecord, ActionOwner } from '../types';
import { newPresentation, savePresentation } from './pptxFile';
import {
  addActionMatrixSlide,
  addExecutiveSummarySlide,
  addTransactionAnalyticsSlide,
  ExecutivePptExportOptions,
} from './pptxExport';
import { addIcccSlide, IcccSlideInput } from './textAnalyticsPptx';
import { driverGroupStats } from '../data/drivers';
import { transactionYearOnYear } from '../data/metrics';
import { FACILITY_SURVEYS, facilityWeeks } from './weeks';

// DHL Cambodia chart colour code (Piden): red = detractor, amber = passive, green = promoter.
const RED = 'CC0000';
const AMBER = 'FFCC00';
const GREEN = '7CBE34';
const DHL_YELLOW = 'FFCC00';
const DHL_RED = 'D40511';
const INK = '0F172A';
const MUTED = '475569';
const LINE = 'CBD5E1';
const FONT = 'Arial';

function header(pres: pptxgen, slide: pptxgen.Slide, title: string, subtitle: string) {
  slide.background = { color: 'FFFFFF' };
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.08, fill: { color: DHL_YELLOW }, line: { color: DHL_YELLOW } });
  slide.addText(title, { x: 0.5, y: 0.25, w: 10, h: 0.45, fontSize: 22, bold: true, color: DHL_RED, fontFace: FONT });
  slide.addText(subtitle, { x: 0.5, y: 0.72, w: 12.3, h: 0.28, fontSize: 10, color: MUTED, fontFace: FONT });
}

const pct = (v: number) => `${Math.round(v)}%`;

/** "NPS by key driver": every driver with answers, % of scores 0–6, 7–8 and 9–10 (Medallia's driver cards). */
export function addDriverScoresSlide(pres: pptxgen, records: VoCRecord[]): void {
  const slide = pres.addSlide();
  const groups = driverGroupStats(records).filter(g => g.sections.length > 0);
  header(pres, slide, 'NPS by key driver', 'Share of scores 0–6, 7–8 and 9–10 per driver. Each survey counted once.');
  if (groups.length === 0) {
    slide.addText('No driver scores in these responses. Upload the export again to fill them in.', {
      x: 0.5, y: 3.2, w: 12.3, h: 0.5, fontSize: 14, color: MUTED, align: 'center', fontFace: FONT,
    });
    return;
  }

  type Row = pptxgen.TableRow;
  const head = (t: string, align: 'left' | 'right' = 'right'): pptxgen.TableCell => ({
    text: t, options: { bold: true, color: MUTED, fontSize: 8, align, fill: { color: 'F1F5F9' } },
  });
  const band = (v: number, color: string, dark = true): pptxgen.TableCell => ({
    text: pct(v), options: { align: 'right', fontSize: 8, color: dark ? INK : 'FFFFFF', fill: { color: v > 0 ? color : 'FFFFFF' } },
  });

  const tableFor = (list: typeof groups): Row[] => {
    const rows: Row[] = [[head('Driver', 'left'), head('n'), head('Avg'), head('0–6'), head('7–8'), head('9–10')]];
    list.forEach(g => {
      rows.push([{ text: `${g.group.title} · ${g.answered} responses`, options: { colspan: 6, bold: true, fontSize: 9, color: INK } }]);
      g.sections.forEach(sec => sec.rows.forEach(r => {
        rows.push([
          { text: r.name, options: { fontSize: 8, color: INK } },
          { text: String(r.n), options: { fontSize: 8, align: 'right', color: MUTED } },
          { text: r.average === null ? '—' : r.average.toFixed(1), options: { fontSize: 8, align: 'right', color: INK } },
          band(r.lowPct, RED, false),
          band(r.midPct, AMBER),
          band(r.highPct, GREEN),
        ]);
      }));
    });
    return rows;
  };

  // Two columns, split where the row count is closest to half.
  const sizes = groups.map(g => 1 + g.sections.reduce((n, s) => n + s.rows.length, 0));
  const half = sizes.reduce((a, b) => a + b, 0) / 2;
  let run = 0;
  let cut = groups.length;
  for (let i = 0; i < groups.length; i++) {
    run += sizes[i];
    if (run >= half) { cut = i + 1; break; }
  }
  const left = groups.slice(0, cut);
  const right = groups.slice(cut);
  const most = Math.max(...[left, right].map(l => 1 + l.reduce((n, g) => n + 1 + g.sections.reduce((m, s) => m + s.rows.length, 0), 0)));
  const rowH = Math.min(0.28, 6.1 / Math.max(1, most));
  const colW = [2.8, 0.55, 0.55, 0.6, 0.6, 0.6];
  const opts = { y: 1.15, w: 5.7, colW, rowH, fontFace: FONT, border: { type: 'solid' as const, pt: 0.5, color: LINE }, margin: 0.04 };
  slide.addTable(tableFor(left), { ...opts, x: 0.5 });
  if (right.length) slide.addTable(tableFor(right), { ...opts, x: 6.9 });
}

/**
 * "NPS by facility": responses per week for SVC, ASC and GTW (every response, all three
 * facilities), stacked promoter / passive / detractor, with the same week last year.
 */
export function addFacilityWeeklySlide(pres: pptxgen, records: VoCRecord[], compare: VoCRecord[], weeks = 12): void {
  const slide = pres.addSlide();
  const data = facilityWeeks(records, weeks, compare);
  const shown = data.SVC.length;
  header(
    pres,
    slide,
    'NPS by facility',
    shown
      ? `Responses per week, latest ${shown} weeks with responses · grey line = same week last year · target 10 a week`
      : 'No dated responses yet',
  );
  const w = 4.0;
  FACILITY_SURVEYS.forEach((ch, i) => {
    const list = data[ch];
    const x = 0.5 + i * (w + 0.17);
    const total = list.reduce((s, p) => s + p.total, 0);
    const lastYear = list.reduce((s, p) => s + (p.lastYear || 0), 0);
    const onTarget = list.filter(p => p.total >= 10).length;
    slide.addShape(pres.ShapeType.roundRect, { x, y: 1.15, w, h: 5.9, fill: { color: 'FFFFFF' }, line: { color: LINE }, rectRadius: 0.08 });
    slide.addText(`${ch} survey`, { x: x + 0.2, y: 1.25, w: w - 0.4, h: 0.3, fontSize: 13, bold: true, color: INK, fontFace: FONT });
    slide.addText(`${total} responses · ${onTarget} of ${list.length} weeks on target · last year ${lastYear}`, {
      x: x + 0.2, y: 1.55, w: w - 0.4, h: 0.25, fontSize: 9, color: MUTED, fontFace: FONT,
    });
    if (!list.length || (total === 0 && lastYear === 0)) {
      slide.addText(`No ${ch} responses in these weeks.`, { x, y: 3.8, w, h: 0.4, fontSize: 11, color: MUTED, align: 'center', fontFace: FONT });
      return;
    }
    const labels = list.map(p => `W${p.week}`);
    // Combo chart (stacked bars + lines): pptxgenjs's typings only describe the single-type call.
    (slide.addChart as unknown as (types: unknown, opts: unknown) => void)(
      [
        {
          type: pres.ChartType.bar,
          data: [
            { name: 'Detractors', labels, values: list.map(p => p.detractors) },
            { name: 'Passives', labels, values: list.map(p => p.passives) },
            { name: 'Promoters', labels, values: list.map(p => p.promoters) },
          ],
          options: { barGrouping: 'stacked', chartColors: [RED, AMBER, GREEN], barGapWidthPct: 60 },
        },
        {
          type: pres.ChartType.line,
          data: [
            { name: 'Target', labels, values: list.map(() => 10) },
          ],
          options: { chartColors: [INK], lineSize: 1.5, lineDataSymbol: 'none', lineDash: 'dash' },
        },
      ],
      {
        x: x + 0.1, y: 1.85, w: w - 0.2, h: 5.1,
        showLegend: true, legendPos: 'b', legendFontSize: 8, legendFontFace: FONT,
        catAxisLabelFontSize: 8, valAxisLabelFontSize: 8, catAxisLabelColor: MUTED, valAxisLabelColor: MUTED,
        valAxisMinVal: 0, valGridLine: { color: 'EEF2F6', size: 0.5 },
      },
    );
  });
}

export interface PresentationDeckInput {
  /** Responses the dashboard shows (same period and channel filters as presentation mode). */
  records: VoCRecord[];
  /** Every response, for the last-year comparisons. */
  allRecords?: VoCRecord[];
  /** The ticked cases, in presentation order. */
  cases: VoCRecord[];
  /** The ICCC+ topics slide's figures; left out when Text Analytics has no data yet. */
  topics?: IcccSlideInput | null;
  currentUser?: ActionOwner | null;
  summaryOptions?: ExecutivePptExportOptions;
  /** The Summary slide's responses (presentation mode: the last 13 months). Defaults to records. */
  summaryRecords?: VoCRecord[];
  /** The same responses over every date, for last-year figures. */
  history?: VoCRecord[];
  /** Weeks on the facility slide (12 with all dates, else every week in the chosen dates). */
  weeks?: number;
}

export async function exportPresentationDeck(input: PresentationDeckInput): Promise<void> {
  const { records, allRecords, cases, topics, currentUser, summaryOptions, summaryRecords, weeks = 12, history } = input;
  if (!records.length) {
    alert('No responses to put on the slides.');
    return;
  }
  const pres = await newPresentation();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = 'DHL Voice of Customer - Presentation';
  pres.subject = 'Presentation mode slides';
  pres.author = currentUser?.fullName || 'ICCC dashboard';
  pres.company = 'DHL Express';

  addExecutiveSummarySlide(pres, summaryRecords?.length ? summaryRecords : records, undefined, currentUser, true, { ...summaryOptions, history: history ?? summaryOptions?.history });
  const yoy = transactionYearOnYear(records, history);
  addTransactionAnalyticsSlide(pres, yoy ? yoy.current : records, undefined, currentUser, yoy?.lastYear ?? null);
  addDriverScoresSlide(pres, records);
  addFacilityWeeklySlide(pres, records, allRecords ?? records, weeks);
  if (topics && (topics.topSubTopics.length || topics.bottomSubTopics.length)) addIcccSlide(pres, topics, 5);
  cases.forEach((r, i) => addActionMatrixSlide(pres, r, i + 1, cases.length));

  const day = new Date().toISOString().split('T')[0];
  await savePresentation(pres, `DHL_VoC_Presentation_${cases.length}Cases_${day}.pptx`);
}
