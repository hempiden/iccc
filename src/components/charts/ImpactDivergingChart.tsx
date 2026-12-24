import React from 'react';
import type { TopicAnalyticsItem } from '../../types';
import { PALETTE } from './ChartKit';

/**
 * Top and bottom topics on ONE scale around a zero line.
 *
 * Positive impact goes up, negative impact goes down, and a bar's length is
 * always proportional to its impact score, so +21.2 is drawn four times as
 * long as -5.8. The number inside each bar is how many responses mention it.
 */

export interface ImpactBar {
  key: string;
  label: string;
  title: string;
  impact: number;
  responses: number;
}

export function toImpactBars(items: TopicAnalyticsItem[]): ImpactBar[] {
  return items.map(t => ({
    key: t.name,
    label: t.subTopic || t.name.replace(/^.*-\s*/, ''),
    title: t.name,
    impact: t.impactScore,
    responses: t.volume,
  }));
}

/** Pixel layout shared by the web chart; the PowerPoint uses the same rule in inches. */
export function impactScale(bars: ImpactBar[], plotHeight: number) {
  const maxUp = Math.max(0, ...bars.map(b => b.impact));
  const maxDown = Math.max(0, ...bars.map(b => -b.impact));
  const span = maxUp + maxDown || 1;
  const perPoint = plotHeight / span;
  return { maxUp, maxDown, perPoint, zeroY: maxUp * perPoint };
}

const PLOT_H = 190; // px for the bars themselves
const PAD = 22; // px above and below for the score labels
const INSIDE_MIN = 20; // px a bar needs before its response count fits inside

const fmt = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;

export const ImpactDivergingChart: React.FC<{ top: ImpactBar[]; bottom: ImpactBar[] }> = ({ top, bottom }) => {
  const bars = [...top, ...bottom];
  if (bars.length === 0) {
    return (
      <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
        No topics with enough responses in this period yet. Try a longer date range.
      </div>
    );
  }
  const { perPoint, zeroY } = impactScale(bars, PLOT_H);
  const zero = PAD + zeroY;

  return (
    <div>
      <div className="relative" style={{ height: PLOT_H + PAD * 2 }} role="img"
        aria-label={bars.map(b => `${b.label} ${fmt(b.impact)}, ${b.responses} responses`).join('; ')}>
        {/* zero line */}
        <div className="absolute left-6 right-0 border-t border-slate-400" style={{ top: zero }} />
        <span className="absolute left-0 text-[10px] font-semibold text-slate-500 -translate-y-1/2" style={{ top: zero }}>0</span>

        <div className="absolute inset-y-0 left-6 right-0 flex">
          {bars.map((b, i) => {
            const up = b.impact >= 0;
            const h = Math.max(2, Math.abs(b.impact) * perPoint);
            const color = up ? PALETTE.promoter : PALETTE.detractor;
            const inside = h >= INSIDE_MIN;
            const gap = i === top.length ? 'ml-4' : '';
            return (
              <div key={b.key} className={`relative flex-1 ${gap}`} title={`${b.title}: impact ${fmt(b.impact)} on NPS, ${b.responses} responses`}>
                <div
                  className="absolute left-[14%] right-[14%] rounded-[3px] flex justify-center"
                  style={{
                    backgroundColor: color,
                    top: up ? zero - h : zero,
                    height: h,
                    alignItems: up ? 'flex-end' : 'flex-start',
                  }}
                >
                  {inside && (
                    <span className={`text-[11px] font-bold tabular-nums leading-none py-1 ${up ? 'text-slate-900' : 'text-white'}`}>
                      {b.responses}
                    </span>
                  )}
                </div>
                <span
                  className={`absolute inset-x-0 text-center text-xs font-extrabold tabular-nums ${up ? 'text-[#3f6b12]' : 'text-[#CC0000]'}`}
                  style={up ? { top: zero - h - 18 } : { top: zero + h + 3 }}
                >
                  {fmt(b.impact)}
                  {!inside && <span className="font-semibold text-slate-500"> · {b.responses}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* category labels */}
      <div className="flex pl-6 pt-1 border-t border-slate-100">
        {bars.map((b, i) => (
          <span
            key={b.key}
            className={`flex-1 px-0.5 text-center text-[11px] leading-tight text-slate-700 font-medium line-clamp-2 ${i === top.length ? 'ml-4' : ''}`}
            title={b.title}
          >
            {b.label}
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PALETTE.promoter }} />Raises NPS</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PALETTE.detractor }} />Lowers NPS</span>
        <span>Bar length = impact score (NPS points). Number in the bar = responses.</span>
      </div>
    </div>
  );
};
