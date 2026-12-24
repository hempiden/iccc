import type pptxgen from 'pptxgenjs';

import { newPresentation, savePresentation } from './pptxFile';
import { TopicAnalyticsItem, TopicHighlightSummary } from '../types';

// DHL Colors & Executive Palette
const DHL_RED = 'D40511';
const DHL_YELLOW = 'FFCC00';
const SLATE_DARK = '0F172A';
const SLATE_GRAY = '475569';
const SLATE_LIGHT = '64748B';
const SLATE_MUTED = '94A3B8';
const GREEN_PROMOTER = '16A34A';
const GREEN_BG = 'DCFCE7';
const RED_DETRACTOR = 'DC2626';
const RED_BG = 'FEE2E2';
const BORDER_GRAY = 'CBD5E1';
const BORDER_LIGHT = 'E2E8F0';
const BG_OFFWHITE = 'F8FAFC';
// DHL Cambodia chart colour code (Piden): green = positive, red = negative
const CHART_GREEN = '7CBE34';
const DHL_RED_CODE = 'CC0000';

export async function exportTextAnalyticsToPowerPoint(
  topSubTopics: TopicAnalyticsItem[],
  bottomSubTopics: TopicAnalyticsItem[],
  parentTopics: TopicAnalyticsItem[],
  overallMetrics: {
    totalRecords: number;
    overallPosPercent: number;
    overallNegPercent: number;
    overallNeutralPercent: number;
    overallMixedPercent: number;
    totalPos?: number;
    totalNeg?: number;
    totalMix?: number;
    totalNeu?: number;
  },
  highlights: {
    top3: TopicHighlightSummary[];
    bottom3: TopicHighlightSummary[];
  },
  selectedSlideOption: 'all' | 'top_bottom' | 'summary' | 'iccc' = 'all',
  dateRangeText: string = '06/01/26 to 07/31/26'
): Promise<void> {
  const pres = await newPresentation();
  pres.layout = 'LAYOUT_WIDE'; // 16:9 widescreen layout (13.33 x 7.5 inches)
  pres.title = 'DHL VoC Text Analytics & Topic Impact Report';
  pres.subject = 'Voice of Customer AI Text Analytics';
  pres.author = 'DHL Express (Cambodia) Ltd.';
  pres.company = 'DHL Express';

  let slideIndex = 1;

  // Slide 1: Title Cover (Only if exporting all)
  if (selectedSlideOption === 'all') {
    addCoverSlide(pres, overallMetrics, dateRangeText);
    slideIndex++;
  }

  // Slide 2: Top & Bottom Sub-Topics (Screenshot 1)
  if (selectedSlideOption === 'all' || selectedSlideOption === 'top_bottom') {
    addTopBottomSubTopicsSlide(pres, topSubTopics.slice(0, 7), bottomSubTopics.slice(0, 7), slideIndex++, dateRangeText);
  }

  // Slide 3: Text Analytics Summary (Screenshot 2)
  if (selectedSlideOption === 'all' || selectedSlideOption === 'summary') {
    addTextAnalyticsSummarySlide(pres, parentTopics, overallMetrics, slideIndex++, dateRangeText);
  }

  // Slide 4: ICCC+ - Top and Bottom Topics (Screenshot 3 EXACT Executive Slide)
  if (selectedSlideOption === 'all' || selectedSlideOption === 'iccc') {
    addICCCExecutiveSlide(pres, topSubTopics.slice(0, 4), bottomSubTopics.slice(0, 4), overallMetrics, highlights, slideIndex++, dateRangeText);
  }

  const dateStr = new Date().toISOString().split('T')[0];
  await savePresentation(pres, `DHL_VoC_Text_Analytics_Report_${dateStr}.pptx`);
}

/** What the ICCC+ topics slide needs, as the Text Analytics page computes it. */
export interface IcccSlideInput {
  topSubTopics: TopicAnalyticsItem[];
  bottomSubTopics: TopicAnalyticsItem[];
  overallMetrics: Parameters<typeof exportTextAnalyticsToPowerPoint>[3];
  highlights: { top3: TopicHighlightSummary[]; bottom3: TopicHighlightSummary[] };
  dateRangeText: string;
}

/** Adds the ICCC+ top and bottom topics slide to a deck that is being built elsewhere. */
export function addIcccSlide(pres: pptxgen, input: IcccSlideInput, slideNumber: number): void {
  addICCCExecutiveSlide(
    pres,
    input.topSubTopics.slice(0, 4),
    input.bottomSubTopics.slice(0, 4),
    input.overallMetrics,
    input.highlights,
    slideNumber,
    input.dateRangeText,
  );
}

// =========================================================================
// 1. COVER SLIDE
// =========================================================================
function addCoverSlide(pres: pptxgen, metrics: any, dateRangeText: string = '06/01/26 to 07/31/26') {
  const slide = pres.addSlide();
  slide.background = { color: '0F172A' }; // Dark Slate

  // Top Yellow Accent Line
  slide.addShape(pres.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.33,
    h: 0.16,
    fill: { color: DHL_YELLOW },
    line: { color: DHL_YELLOW }
  });

  // Category Pill
  slide.addShape(pres.ShapeType.roundRect, {
    x: 0.8,
    y: 1.2,
    w: 3.8,
    h: 0.42,
    rectRadius: 0.08,
    fill: { color: '1E293B' },
    line: { color: '334155', width: 1.2 }
  });
  slide.addText('CUSTOMER EXPERIENCE (CX) ANALYTICS', {
    x: 0.8,
    y: 1.25,
    w: 3.8,
    h: 0.32,
    fontSize: 9.5,
    bold: true,
    color: 'FBBF24',
    align: 'center',
    fontFace: 'Arial'
  });

  // Main Title
  slide.addText('Voice of Customer (VoC)\nAI Topic & Sentiment Impact', {
    x: 0.8,
    y: 1.85,
    w: 11.5,
    h: 1.7,
    fontSize: 34,
    bold: true,
    color: 'FFFFFF',
    fontFace: 'Arial'
  });

  // Subtitle
  slide.addText('Bi-Monthly Text Analytics Review | Driver Impact Analysis & Key Action Findings', {
    x: 0.8,
    y: 3.65,
    w: 11.5,
    h: 0.45,
    fontSize: 13,
    color: '94A3B8',
    fontFace: 'Arial'
  });

  // KPI Quick Cards (4 Column Grid)
  const kpis = [
    { label: 'Total Analyzed Records', val: `${metrics.totalRecords}`, color: 'FFFFFF' },
    { label: 'Positive Sentiment Rate', val: `${metrics.overallPosPercent}%`, color: '4ADE80' },
    { label: 'Negative Sentiment Rate', val: `${metrics.overallNegPercent}%`, color: 'F87171' },
    { label: 'Neutral / Mixed Rate', val: `${(metrics.overallNeutralPercent + metrics.overallMixedPercent).toFixed(1)}%`, color: 'FCD34D' }
  ];

  kpis.forEach((k, idx) => {
    const kx = 0.8 + idx * 2.95;
    slide.addShape(pres.ShapeType.roundRect, {
      x: kx,
      y: 4.45,
      w: 2.75,
      h: 1.65,
      rectRadius: 0.1,
      fill: { color: '1E293B' },
      line: { color: '334155', width: 1.2 }
    });
    slide.addText(k.val, {
      x: kx + 0.2,
      y: 4.7,
      w: 2.35,
      h: 0.65,
      fontSize: 26,
      bold: true,
      color: k.color,
      fontFace: 'Arial'
    });
    slide.addText(k.label, {
      x: kx + 0.2,
      y: 5.45,
      w: 2.35,
      h: 0.45,
      fontSize: 10.5,
      bold: true,
      color: '94A3B8',
      fontFace: 'Arial'
    });
  });

  // Footer
  slide.addText('DHL Express Cambodia | ICCC+ Steering Committee', {
    x: 0.8,
    y: 6.85,
    w: 8.0,
    h: 0.3,
    fontSize: 9.5,
    color: '64748B',
    fontFace: 'Arial'
  });
}

// =========================================================================
// 2. SLIDE 2: TOP & BOTTOM SUB-TOPICS (SCREENSHOT 1 REPLICA)
// =========================================================================
function addTopBottomSubTopicsSlide(
  pres: pptxgen,
  topTopics: TopicAnalyticsItem[],
  bottomTopics: TopicAnalyticsItem[],
  slideNumber: number,
  dateRangeText: string = '06/01/26 to 07/31/26'
) {
  const slide = pres.addSlide();
  slide.background = { color: 'FFFFFF' };

  // Top Yellow Accent Line
  slide.addShape(pres.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.33,
    h: 0.1,
    fill: { color: DHL_YELLOW },
    line: { color: DHL_YELLOW }
  });

  // Header
  slide.addText('Top and Bottom Sub-Topics', {
    x: 0.6,
    y: 0.35,
    w: 8.0,
    h: 0.4,
    fontSize: 20,
    bold: true,
    color: SLATE_DARK,
    fontFace: 'Arial'
  });

  slide.addText(`Time Period: ${dateRangeText} | Reporting Date: Responsedate | Question: Main Score incl. Social`, {
    x: 0.6,
    y: 0.78,
    w: 12.1,
    h: 0.25,
    fontSize: 9,
    color: SLATE_GRAY,
    fontFace: 'Arial'
  });

  // Container Card Left: Top Topics
  slide.addShape(pres.ShapeType.roundRect, {
    x: 0.6,
    y: 1.15,
    w: 5.9,
    h: 5.5,
    rectRadius: 0.08,
    fill: { color: 'FFFFFF' },
    line: { color: BORDER_LIGHT, width: 1.2 }
  });

  // Container Card Right: Bottom Topics
  slide.addShape(pres.ShapeType.roundRect, {
    x: 6.83,
    y: 1.15,
    w: 5.9,
    h: 5.5,
    rectRadius: 0.08,
    fill: { color: 'FFFFFF' },
    line: { color: BORDER_LIGHT, width: 1.2 }
  });

  // Left Column Table: TOP TOPICS
  const topTableHeaders = [
    { text: 'Top Topics', options: { bold: true, fontSize: 10, color: SLATE_DARK, fill: { color: 'F1F5F9' }, align: 'left' as const } },
    { text: 'Summary', options: { bold: true, fontSize: 9.5, color: '4F46E5', fill: { color: 'F1F5F9' }, align: 'center' as const } },
    { text: 'Impact Score', options: { bold: true, fontSize: 10, color: SLATE_DARK, fill: { color: 'F1F5F9' }, align: 'right' as const } }
  ];

  const topRows: any[] = [topTableHeaders];

  // Helper for Green Color based on Impact
  const getGreenPillColor = (score: number) => {
    if (score >= 6.0) return '48BB78';
    if (score >= 3.0) return '68D391';
    if (score >= 1.5) return '9AE6B4';
    if (score >= 1.0) return 'C6F6D5';
    return 'E6FFFA';
  };

  topTopics.forEach((t) => {
    topRows.push([
      { 
        text: t.name, 
        options: { 
          bold: true, 
          fontSize: 9.5, 
          color: '4338CA', 
          valign: 'middle' as const,
          margin: [6, 4, 6, 6]
        } 
      },
      { 
        text: 'View', 
        options: { 
          bold: true, 
          fontSize: 9, 
          color: '4F46E5', 
          align: 'center' as const, 
          valign: 'middle' as const 
        } 
      },
      { 
        text: `+${t.impactScore.toFixed(1)}`, 
        options: { 
          bold: true, 
          fontSize: 10.5, 
          color: SLATE_DARK, 
          align: 'right' as const, 
          valign: 'middle' as const,
          fill: { color: getGreenPillColor(t.impactScore) },
          margin: [4, 8, 4, 4]
        } 
      }
    ]);
  });

  slide.addTable(topRows, {
    x: 0.75,
    y: 1.3,
    w: 5.6,
    colW: [3.3, 0.9, 1.4],
    border: { pt: 0.5, color: BORDER_LIGHT },
    rowH: [0.35, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55]
  });

  // Right Column Table: BOTTOM TOPICS
  const botTableHeaders = [
    { text: 'Bottom Topics', options: { bold: true, fontSize: 10, color: SLATE_DARK, fill: { color: 'F1F5F9' }, align: 'left' as const } },
    { text: 'Summary', options: { bold: true, fontSize: 9.5, color: '4F46E5', fill: { color: 'F1F5F9' }, align: 'center' as const } },
    { text: 'Impact Score', options: { bold: true, fontSize: 10, color: SLATE_DARK, fill: { color: 'F1F5F9' }, align: 'right' as const } }
  ];

  const botRows: any[] = [botTableHeaders];

  const getRedPillColor = (score: number) => {
    if (score <= -4.0) return 'E53E3E';
    if (score <= -2.4) return 'F56565';
    if (score <= -1.5) return 'FEB2B2';
    return 'FED7D7';
  };

  bottomTopics.forEach((t) => {
    botRows.push([
      { 
        text: t.name, 
        options: { 
          bold: true, 
          fontSize: 9.5, 
          color: '4338CA', 
          valign: 'middle' as const,
          margin: [6, 4, 6, 6]
        } 
      },
      { 
        text: 'View', 
        options: { 
          bold: true, 
          fontSize: 9, 
          color: '4F46E5', 
          align: 'center' as const, 
          valign: 'middle' as const 
        } 
      },
      { 
        text: `${t.impactScore.toFixed(1)}`, 
        options: { 
          bold: true, 
          fontSize: 10.5, 
          color: SLATE_DARK, 
          align: 'right' as const, 
          valign: 'middle' as const,
          fill: { color: getRedPillColor(t.impactScore) },
          margin: [4, 8, 4, 4]
        } 
      }
    ]);
  });

  slide.addTable(botRows, {
    x: 6.98,
    y: 1.3,
    w: 5.6,
    colW: [3.3, 0.9, 1.4],
    border: { pt: 0.5, color: BORDER_LIGHT },
    rowH: [0.35, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55]
  });

  // Footer Note
  slide.addText('Some content is generated by AI | DHL Express Cambodia VoC Driver Analysis', {
    x: 0.6,
    y: 6.85,
    w: 8.0,
    h: 0.3,
    fontSize: 8.5,
    color: '94A3B8',
    fontFace: 'Arial'
  });

  slide.addText(`Page ${slideNumber}`, {
    x: 11.5,
    y: 6.85,
    w: 1.2,
    h: 0.3,
    fontSize: 9,
    color: '94A3B8',
    fontFace: 'Arial',
    align: 'right'
  });
}

// =========================================================================
// 3. SLIDE 3: TEXT ANALYTICS SUMMARY MATRIX (SCREENSHOT 2 REPLICA)
// =========================================================================
function addTextAnalyticsSummarySlide(
  pres: pptxgen,
  parentTopics: TopicAnalyticsItem[],
  overallMetrics: any,
  slideNumber: number,
  dateRangeText: string = '06/01/26 to 07/31/26'
) {
  const slide = pres.addSlide();
  slide.background = { color: 'FFFFFF' };

  // Top Yellow Accent Line
  slide.addShape(pres.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.33,
    h: 0.1,
    fill: { color: DHL_YELLOW },
    line: { color: DHL_YELLOW }
  });

  // Title
  slide.addText('Text Analytics Summary - Topic Matrix', {
    x: 0.6,
    y: 0.35,
    w: 7.0,
    h: 0.38,
    fontSize: 19,
    bold: true,
    color: SLATE_DARK,
    fontFace: 'Arial'
  });

  slide.addText(`Time Period: ${dateRangeText} | Question: Main Score incl. Social`, {
    x: 0.6,
    y: 0.75,
    w: 6.5,
    h: 0.22,
    fontSize: 8.5,
    color: SLATE_GRAY,
    fontFace: 'Arial'
  });

  // Top Right KPI Summary Card
  const kpiX = 7.7;
  slide.addShape(pres.ShapeType.roundRect, {
    x: kpiX,
    y: 0.32,
    w: 5.0,
    h: 0.68,
    rectRadius: 0.06,
    fill: { color: BG_OFFWHITE },
    line: { color: BORDER_LIGHT, width: 1 }
  });

  slide.addText(`${overallMetrics.overallPosPercent}% Positive (${overallMetrics.totalRecords} recs)`, {
    x: kpiX + 0.15,
    y: 0.44,
    w: 2.6,
    h: 0.4,
    fontSize: 10,
    bold: true,
    color: GREEN_PROMOTER,
    fontFace: 'Arial'
  });

  slide.addText(`${overallMetrics.overallNegPercent}% Negative`, {
    x: kpiX + 2.85,
    y: 0.44,
    w: 2.0,
    h: 0.4,
    fontSize: 10,
    bold: true,
    color: RED_DETRACTOR,
    fontFace: 'Arial'
  });

  // Matrix Table (Spanning full height from y=1.15 down to y=6.6)
  const headers = [
    { text: 'Topic Category', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'left' as const } },
    { text: 'Volume', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'center' as const } },
    { text: 'Vol Change', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'center' as const } },
    { text: '% Responses', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'center' as const } },
    { text: '% Positive', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'center' as const } },
    { text: '% Negative', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'center' as const } },
    { text: 'Impact Score', options: { bold: true, fill: { color: '0F172A' }, color: 'FFFFFF', fontSize: 9.5, align: 'center' as const } }
  ];

  const rows: any[] = [headers];

  parentTopics.slice(0, 11).forEach((pt, idx) => {
    const isPos = pt.impactScore >= 0;
    const rowBg = idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';

    rows.push([
      { 
        text: pt.name, 
        options: { 
          bold: true, 
          fontSize: 9, 
          align: 'left' as const, 
          color: SLATE_DARK, 
          fill: { color: rowBg },
          margin: [5, 6, 5, 8]
        } 
      },
      { 
        text: `${pt.volume}`, 
        options: { 
          fontSize: 9, 
          bold: true,
          align: 'center' as const, 
          color: SLATE_DARK, 
          fill: { color: rowBg } 
        } 
      },
      { 
        text: pt.volumeChange || 'NEW', 
        options: { 
          fontSize: 8.5, 
          align: 'center' as const, 
          color: SLATE_GRAY, 
          fill: { color: rowBg } 
        } 
      },
      { 
        text: `${pt.percentOfResponses}%`, 
        options: { 
          fontSize: 9, 
          align: 'center' as const, 
          color: SLATE_DARK, 
          fill: { color: rowBg } 
        } 
      },
      { 
        text: `${pt.percentPositive}%`, 
        options: { 
          fontSize: 9, 
          align: 'center' as const, 
          color: GREEN_PROMOTER, 
          bold: true, 
          fill: { color: rowBg } 
        } 
      },
      { 
        text: `${pt.percentNegative}%`, 
        options: { 
          fontSize: 9, 
          align: 'center' as const, 
          color: pt.percentNegative > 0 ? RED_DETRACTOR : SLATE_GRAY, 
          bold: pt.percentNegative > 0,
          fill: { color: rowBg } 
        } 
      },
      { 
        text: isPos ? `+${pt.impactScore.toFixed(1)}` : `${pt.impactScore.toFixed(1)}`, 
        options: { 
          fontSize: 9.5, 
          bold: true, 
          align: 'center' as const, 
          color: isPos ? GREEN_PROMOTER : RED_DETRACTOR, 
          fill: { color: isPos ? 'DCFCE7' : 'FEE2E2' },
          margin: [3, 4, 3, 4]
        } 
      }
    ]);
  });

  slide.addTable(rows, {
    x: 0.6,
    y: 1.15,
    w: 12.13,
    colW: [3.13, 1.2, 1.3, 1.6, 1.6, 1.6, 1.7],
    border: { pt: 0.5, color: BORDER_LIGHT },
    rowH: [0.36, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45]
  });

  // Footer
  slide.addText('DHL Express Cambodia | VoC Text Analytics Topic Distribution Matrix', {
    x: 0.6,
    y: 6.85,
    w: 8.0,
    h: 0.3,
    fontSize: 8.5,
    color: '94A3B8',
    fontFace: 'Arial'
  });

  slide.addText(`Page ${slideNumber}`, {
    x: 11.5,
    y: 6.85,
    w: 1.2,
    h: 0.3,
    fontSize: 9,
    color: '94A3B8',
    fontFace: 'Arial',
    align: 'right'
  });
}

// =========================================================================
// 4. SLIDE 4: ICCC+ EXECUTIVE SLIDE (PERFECT FIT & PROPORTIONS)
// =========================================================================
function addICCCExecutiveSlide(
  pres: pptxgen,
  topTopics: TopicAnalyticsItem[],
  bottomTopics: TopicAnalyticsItem[],
  overallMetrics: any,
  highlights: {
    top3: TopicHighlightSummary[];
    bottom3: TopicHighlightSummary[];
  },
  slideNumber: number,
  dateRangeText: string
) {
  const slide = pres.addSlide();
  slide.background = { color: 'FFFFFF' };
  const FONT = 'Arial';

  // Header
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.08, fill: { color: DHL_YELLOW }, line: { color: DHL_YELLOW } });
  slide.addText('FOR INTERNAL USE', { x: 0.6, y: 0.24, w: 4, h: 0.2, fontSize: 8, bold: true, color: SLATE_MUTED, fontFace: FONT, charSpacing: 1 });
  slide.addText('ICCC+ - Top and Bottom Topics', { x: 0.6, y: 0.44, w: 8, h: 0.45, fontSize: 24, bold: true, color: DHL_RED_CODE, fontFace: FONT });
  slide.addText(`Time period: ${dateRangeText}   ·   Reporting date: Responsedate`, { x: 0.6, y: 0.88, w: 8, h: 0.22, fontSize: 9, color: SLATE_GRAY, fontFace: FONT });
  slide.addText([
    { text: 'ICCC+', options: { fontSize: 20, bold: true, color: DHL_RED_CODE, breakLine: true } },
    { text: 'CAMBODIA', options: { fontSize: 8, bold: true, color: SLATE_MUTED } },
  ], { x: 10.9, y: 0.4, w: 1.83, h: 0.6, align: 'right', fontFace: FONT });

  // ---------------------------------------------------------------------
  // Impact chart: top and bottom topics on ONE scale around a zero line.
  // Positive goes up, negative goes down; bar length = impact score.
  // ---------------------------------------------------------------------
  const cX = 0.6, cY = 1.22, cW = 8.2, cH = 2.3;
  slide.addShape(pres.ShapeType.roundRect, { x: cX, y: cY, w: cW, h: cH, rectRadius: 0.06, fill: { color: 'FFFFFF' }, line: { color: BORDER_LIGHT, width: 0.75 } });
  slide.addText('Which topics raise and lower NPS', { x: cX + 0.15, y: cY + 0.08, w: 5, h: 0.24, fontSize: 10.5, bold: true, color: SLATE_DARK, fontFace: FONT });
  slide.addText('Bar length = impact score (NPS points) · number in bar = responses', { x: cX + 3.6, y: cY + 0.09, w: cW - 3.75, h: 0.22, fontSize: 7.5, color: SLATE_LIGHT, fontFace: FONT, align: 'right' });

  const bars = [...topTopics.slice(0, 4), ...bottomTopics.slice(0, 4)];
  const nTop = Math.min(4, topTopics.length);
  const plotTop = cY + 0.42 + 0.18; // room for score labels above
  const plotH = cH - 0.42 - 0.18 - 0.18 - 0.42; // minus labels below and category row
  const maxUp = Math.max(0, ...bars.map(b => b.impactScore));
  const maxDown = Math.max(0, ...bars.map(b => -b.impactScore));
  const perPoint = plotH / (maxUp + maxDown || 1);
  const zeroY = plotTop + maxUp * perPoint;
  const axisX = cX + 0.35;
  const groupGap = 0.25;
  const colW = (cW - 0.5 - groupGap) / Math.max(1, bars.length);

  slide.addShape(pres.ShapeType.line, { x: axisX, y: zeroY, w: cW - 0.5, h: 0, line: { color: '94A3B8', width: 0.75 } });
  slide.addText('0', { x: cX + 0.08, y: zeroY - 0.09, w: 0.22, h: 0.18, fontSize: 7, color: SLATE_LIGHT, fontFace: FONT, align: 'right' });

  bars.forEach((t, i) => {
    const colX = axisX + i * colW + (i >= nTop ? groupGap : 0);
    const up = t.impactScore >= 0;
    const h = Math.max(0.02, Math.abs(t.impactScore) * perPoint);
    const barX = colX + colW * 0.16;
    const barW = colW * 0.68;
    const barY = up ? zeroY - h : zeroY;
    const color = up ? CHART_GREEN : DHL_RED_CODE;
    slide.addShape(pres.ShapeType.rect, { x: barX, y: barY, w: barW, h, fill: { color }, line: { color, width: 0 } });

    const inside = h >= 0.2;
    const score = `${t.impactScore > 0 ? '+' : ''}${t.impactScore.toFixed(1)}`;
    if (inside) {
      slide.addText(String(t.volume), {
        x: barX, y: up ? zeroY - 0.2 : zeroY, w: barW, h: 0.2,
        fontSize: 8, bold: true, color: up ? SLATE_DARK : 'FFFFFF', align: 'center', valign: 'middle', fontFace: FONT,
      });
    }
    slide.addText(inside ? score : `${score}  ·  ${t.volume}`, {
      x: colX - 0.05, y: up ? barY - 0.19 : barY + h + 0.01, w: colW + 0.1, h: 0.18,
      fontSize: 8.5, bold: true, color: up ? '3F6B12' : DHL_RED_CODE, align: 'center', fontFace: FONT,
    });
    slide.addText(t.subTopic || t.name.replace(/^.*-\s*/, ''), {
      x: colX - 0.03, y: cY + cH - 0.44, w: colW + 0.06, h: 0.38,
      fontSize: 7.5, color: SLATE_DARK, align: 'center', valign: 'top', fontFace: FONT,
    });
  });

  // ---------------------------------------------------------------------
  // Sentiment KPIs
  // ---------------------------------------------------------------------
  const kX = 9.0, kW = 3.73;
  slide.addShape(pres.ShapeType.roundRect, { x: kX, y: cY, w: kW, h: cH, rectRadius: 0.06, fill: { color: 'FFFFFF' }, line: { color: BORDER_LIGHT, width: 0.75 } });
  const total = overallMetrics?.totalRecords ?? 0;
  slide.addText(`SENTIMENT OF ${Number(total).toLocaleString()} RESPONSES`, { x: kX + 0.2, y: cY + 0.12, w: kW - 0.4, h: 0.2, fontSize: 7.5, bold: true, color: SLATE_LIGHT, fontFace: FONT, charSpacing: 0.5 });
  const kpi = (y: number, pct: number, label: string, n: number, color: string) => {
    slide.addText(`${Number(pct).toFixed(1)}%`, { x: kX + 0.2, y, w: 1.6, h: 0.5, fontSize: 28, bold: true, color, fontFace: FONT });
    slide.addText(`${label}\n${Number(n).toLocaleString()} responses`, { x: kX + 1.85, y: y + 0.05, w: kW - 2.0, h: 0.42, fontSize: 9, color: SLATE_GRAY, fontFace: FONT, valign: 'middle' });
  };
  kpi(cY + 0.4, overallMetrics?.overallPosPercent ?? 0, 'Positive', overallMetrics?.totalPos ?? 0, '4D7C0F');
  kpi(cY + 0.98, overallMetrics?.overallNegPercent ?? 0, 'Negative', overallMetrics?.totalNeg ?? 0, DHL_RED_CODE);
  slide.addShape(pres.ShapeType.line, { x: kX + 0.2, y: cY + 1.6, w: kW - 0.4, h: 0, line: { color: BORDER_LIGHT, width: 0.75 } });
  slide.addText(
    `${Number(overallMetrics?.overallMixedPercent ?? 0).toFixed(1)}% Mixed (${overallMetrics?.totalMix ?? 0})     ${Number(overallMetrics?.overallNeutralPercent ?? 0).toFixed(1)}% Neutral (${overallMetrics?.totalNeu ?? 0})`,
    { x: kX + 0.2, y: cY + 1.66, w: kW - 0.4, h: 0.22, fontSize: 8.5, color: SLATE_GRAY, fontFace: FONT },
  );
  slide.addText('A response can carry more than one sentiment, so shares can add up to more than 100%.', { x: kX + 0.2, y: cY + 1.9, w: kW - 0.4, h: 0.32, fontSize: 7, color: SLATE_MUTED, fontFace: FONT });

  // ---------------------------------------------------------------------
  // Top 3 / Bottom 3 tables: the words customers repeat, with counts
  // ---------------------------------------------------------------------
  const tableY = 3.72;
  const tableW = 5.98;
  const themeRuns = (h: TopicHighlightSummary, countColor: string) => {
    const themes = h.themes || [];
    if (themes.length === 0) return [{ text: 'No clear concern in these comments yet.', options: { color: SLATE_LIGHT, italic: true } }];
    const runs: any[] = [];
    themes.forEach((th, i) => {
      runs.push({ text: th.phrase, options: { bold: true, color: SLATE_DARK } });
      if (i < themes.length - 1) runs.push({ text: '   ·   ', options: { color: SLATE_MUTED } });
    });
    return runs;
  };
  const topicCell = (h: TopicHighlightSummary, scoreColor: string) => {
    const runs: any[] = [{ text: h.topic, options: { bold: true, fontSize: 10, color: SLATE_DARK, breakLine: true } }];
    if (h.parentTopic && h.parentTopic !== h.topic && h.parentTopic !== 'General') {
      runs.push({ text: h.parentTopic, options: { fontSize: 7.5, color: SLATE_LIGHT, breakLine: true } });
    }
    if (typeof h.impactScore === 'number') {
      runs.push({ text: `${h.impactScore > 0 ? '+' : ''}${h.impactScore.toFixed(1)} impact`, options: { fontSize: 8, bold: true, color: scoreColor, breakLine: true } });
    }
    if (h.responses) runs.push({ text: `${h.responses} responses`, options: { fontSize: 7.5, color: SLATE_LIGHT } });
    return runs;
  };

  const addTopicTable = (x: number, title: string, items: TopicHighlightSummary[], head: string, headText: string, countColor: string) => {
    const rows: any[] = [
      [{ text: title, options: { colspan: 2, bold: true, fill: { color: head }, color: headText, fontSize: 10.5, align: 'left' as const, margin: [5, 8, 5, 8] } }],
      [{ text: 'What customers say again and again (number = responses that say it)', options: { colspan: 2, fill: { color: 'F8FAFC' }, color: SLATE_LIGHT, fontSize: 7.5, margin: [3, 8, 3, 8] } }],
    ];
    items.slice(0, 3).forEach(h => {
      rows.push([
        { text: topicCell(h, countColor), options: { valign: 'top' as const, margin: [6, 8, 6, 8], fontFace: FONT } },
        { text: themeRuns(h, countColor), options: { valign: 'top' as const, fontSize: 9, margin: [6, 8, 6, 8], fontFace: FONT, lineSpacing: 15 } },
      ]);
    });
    if (items.length === 0) rows.push([{ text: 'No topics in this period yet.', options: { colspan: 2, color: SLATE_LIGHT, fontSize: 9, margin: [6, 8, 6, 8] } }]);
    const bodyRows = Math.max(1, Math.min(3, items.length));
    slide.addTable(rows, {
      x, y: tableY, w: tableW, colW: [1.75, tableW - 1.75],
      border: { type: 'solid', pt: 0.5, color: BORDER_LIGHT },
      rowH: [0.32, 0.24, ...Array(bodyRows).fill(0.82)],
      fontFace: FONT,
    });
  };

  addTopicTable(0.6, 'TOP 3 TOPICS', highlights.top3, CHART_GREEN, SLATE_DARK, '3F6B12');
  addTopicTable(6.75, 'BOTTOM 3 TOPICS', highlights.bottom3, DHL_RED_CODE, 'FFFFFF', DHL_RED_CODE);

  // Presenter notes: the numbers and a few full comments per topic
  const notes: string[] = [
    'DHL EXPRESS CAMBODIA - ICCC+ TOP AND BOTTOM TOPICS',
    `Time period: ${dateRangeText}`,
    '',
    `Positive ${Number(overallMetrics?.overallPosPercent ?? 0).toFixed(1)}% (${overallMetrics?.totalPos ?? 0} responses) | Negative ${Number(overallMetrics?.overallNegPercent ?? 0).toFixed(1)}% (${overallMetrics?.totalNeg ?? 0} responses)`,
  ];
  const noteSection = (label: string, items: TopicHighlightSummary[]) => {
    notes.push('', label);
    items.forEach((h, i) => {
      const impact = typeof h.impactScore === 'number' ? `${h.impactScore > 0 ? '+' : ''}${h.impactScore.toFixed(1)}` : '';
      notes.push(`${i + 1}. ${h.topic} ${impact ? `(impact ${impact}` : '('}${h.responses ? `, ${h.responses} responses` : ''})`);
      if (h.themes?.length) notes.push(`   What customers say: ${h.themes.map(t => `${t.phrase} (${t.count} responses)`).join(', ')}`);
      const phrases = (h.subTopicHighlights || []).flatMap(sh => sh.contributingPhrases || []).slice(0, 3);
      phrases.forEach(cp => notes.push(`   - Survey ${cp.surveyId} (${cp.score}/10): "${cp.fullComment || cp.selectedPhrase}"`));
    });
  };
  noteSection('TOP 3 TOPICS', highlights.top3);
  noteSection('BOTTOM 3 TOPICS', highlights.bottom3);
  slide.addNotes(notes.join('\n'));

  // Footer
  slide.addText('DHL Express Cambodia | ICCC+ Bi-Monthly Meeting', { x: 0.6, y: 7.05, w: 6, h: 0.22, fontSize: 8, color: SLATE_LIGHT, fontFace: FONT });
  slide.addText(String(slideNumber), { x: 12.13, y: 7.05, w: 0.6, h: 0.22, fontSize: 8.5, bold: true, color: SLATE_LIGHT, fontFace: FONT, align: 'right' });
}
