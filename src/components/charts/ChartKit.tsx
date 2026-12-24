// Small chart kit for the dashboard: one look for every card, key figure and chart.
// Rules it enforces: the heading asks the question, the period and sample size sit
// under it, every chart can switch to a table, bars start at a real zero, and colour
// is never the only way to read a value.

import React, { useId, useState } from 'react';
import { BarChart3, Table2, AlertTriangle } from 'lucide-react';
import { formatNps, LOW_SAMPLE, NpsBreakdown } from '../../data/metrics';

// One palette for the whole dashboard. Same meaning, same colour, everywhere.
export const PALETTE = {
  // DHL Cambodia colour code (Piden, 2026-12-24)
  promoter: '#7CBE34', // green: passing, positive, promoter
  passive: '#FFCC00', // amber / DHL yellow: middle, middle target
  detractor: '#CC0000', // red: failure, detractor
  volume: '#334155', // slate-700, single-series bars
  grid: '#e2e8f0',
  axis: '#64748b',
};

// ---------------------------------------------------------------------------

interface ChartCardProps {
  title: string;
  /** e.g. "12 Mar – 30 Jun 2026 · 7 responses" */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** A one-line plain summary read by screen readers and shown under the chart. */
  summary?: string;
  chart?: React.ReactNode;
  table?: React.ReactNode;
  /** When set, shown instead of the chart and table. */
  empty?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
  /** Optional row under the header, e.g. a view switcher. */
  tabs?: React.ReactNode;
}

export function ChartCard({ title, meta, actions, summary, chart, table, empty, className = '', children, tabs }: ChartCardProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const headingId = useId();
  const hasToggle = Boolean(chart && table) && !empty;

  return (
    <section
      aria-labelledby={headingId}
      className={`bg-white rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col min-w-0 ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={headingId} className="text-[15px] font-semibold text-slate-900 leading-snug">
            {title}
          </h3>
          {meta && <p className="text-xs text-slate-500 mt-1">{meta}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {hasToggle && (
            <div role="group" aria-label="Show as" className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              {(['chart', 'table'] as const).map(v => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900 ${
                    view === v ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {v === 'chart' ? <BarChart3 className="w-3.5 h-3.5" aria-hidden /> : <Table2 className="w-3.5 h-3.5" aria-hidden />}
                  {v === 'chart' ? 'Chart' : 'Table'}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {tabs && <div className="mt-4">{tabs}</div>}

      <div className="mt-5 flex-1 min-w-0">
        {empty ? (
          <div className="h-full min-h-[160px] flex items-center justify-center text-center text-sm text-slate-500 px-4">
            {empty}
          </div>
        ) : (
          <>
            {chart && (
              // On a phone the table is the clearer view, so the chart is only the default from 640px up.
              <div className={view === 'chart' ? 'hidden sm:block' : 'hidden'}>{chart}</div>
            )}
            {table && <div className={view === 'table' ? '' : chart ? 'sm:hidden' : ''}>{table}</div>}
            {children}
          </>
        )}
      </div>

      {summary && !empty && <p className="mt-4 text-xs text-slate-500">{summary}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------

interface KpiTileProps {
  label: string;
  value: string;
  unit?: string;
  /** e.g. "+3.0 pts vs same days last year" or "No data from last year to compare" */
  note?: React.ReactNode;
  tone?: 'up' | 'down' | 'neutral';
  footnote?: React.ReactNode;
}

export function KpiTile({ label, value, unit, note, tone = 'neutral', footnote }: KpiTileProps) {
  const toneClass = tone === 'up' ? 'text-green-700' : tone === 'down' ? 'text-red-700' : 'text-slate-500';
  return (
    <div className="bg-white rounded-xl border border-slate-200 px-5 py-4 min-w-0">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-3xl font-semibold text-slate-900 tabular-nums tracking-tight">{value}</span>
        {unit && <span className="text-sm text-slate-500">{unit}</span>}
      </p>
      {note && <p className={`mt-1 text-xs ${toneClass}`}>{note}</p>}
      {footnote && <p className="mt-1 text-xs text-slate-500">{footnote}</p>}
    </div>
  );
}

export function changeTone(change: number | null): 'up' | 'down' | 'neutral' {
  if (change === null || change === 0) return 'neutral';
  return change > 0 ? 'up' : 'down';
}

export function LowSample({ n }: { n: number }) {
  if (n === 0 || n >= LOW_SAMPLE) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-amber-800" title={`Only ${n} response${n === 1 ? '' : 's'}: one answer moves NPS a lot`}>
      <AlertTriangle className="w-3 h-3" aria-hidden />
      low sample
    </span>
  );
}

// ---------------------------------------------------------------------------
// NPS bars: horizontal, diverging from zero on a fixed −100..+100 scale.

export interface NpsBarRow {
  key: string;
  label: string;
  nps: number | null;
  n: number;
}

interface NpsBarsProps {
  rows: NpsBarRow[];
  selected?: string | null;
  onSelect?: (key: string) => void;
}

export function NpsBars({ rows, selected, onSelect }: NpsBarsProps) {
  const ticks = [-100, -50, 0, 50, 100];
  const pos = (v: number) => ((v + 100) / 200) * 100;

  return (
    <div className="min-w-0">
      <ul className="space-y-1.5">
        {rows.map(row => {
          const isSel = selected === row.key;
          const dim = Boolean(selected) && !isSel;
          const content = (
            <>
              <span className="w-[42%] sm:w-[38%] shrink-0 pr-3 text-left text-[13px] text-slate-700 line-clamp-2 leading-snug" title={row.label}>
                {row.label}
              </span>
              <span className="relative flex-1 h-6">
                {/* grid */}
                {ticks.map(t => (
                  <span
                    key={t}
                    aria-hidden
                    style={{ left: `${pos(t)}%` }}
                    className={`absolute inset-y-0 w-px ${t === 0 ? 'bg-slate-400' : 'bg-slate-100'}`}
                  />
                ))}
                {row.nps !== null ? (
                  <span
                    aria-hidden
                    className="absolute top-1 bottom-1 rounded-[2px]"
                    style={{
                      left: `${pos(Math.min(0, row.nps))}%`,
                      width: `${Math.max(0.6, Math.abs(row.nps) / 2)}%`,
                      backgroundColor: row.nps >= 0 ? PALETTE.promoter : PALETTE.detractor,
                    }}
                  />
                ) : (
                  <span className="absolute inset-y-0 left-[52%] flex items-center text-xs text-slate-400">No responses</span>
                )}
              </span>
              <span className="w-20 sm:w-24 shrink-0 pl-3 text-right tabular-nums">
                <span className="text-[13px] font-semibold text-slate-900">{formatNps(row.nps)}</span>
                <span className={`block text-[11px] leading-tight ${row.n > 0 && row.n < LOW_SAMPLE ? 'text-amber-800' : 'text-slate-500'}`}>
                  n = {row.n}
                  {row.n > 0 && row.n < LOW_SAMPLE ? ' · low' : ''}
                </span>
              </span>
            </>
          );
          return (
            <li key={row.key} className={dim ? 'opacity-40' : ''}>
              {onSelect ? (
                <button
                  type="button"
                  onClick={() => onSelect(row.key)}
                  aria-pressed={isSel}
                  aria-label={`${row.label}: NPS ${formatNps(row.nps)}, ${row.n} responses. ${isSel ? 'Selected, select to clear filter' : 'Select to filter'}`}
                  className={`w-full flex items-center rounded-md px-1 py-0.5 cursor-pointer hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSel ? 'bg-slate-100' : ''
                  }`}
                >
                  {content}
                </button>
              ) : (
                <div className="flex items-center px-1 py-0.5">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {/* axis */}
      <div className="flex items-start mt-1 px-1" aria-hidden>
        <span className="w-[42%] sm:w-[38%] shrink-0" />
        <span className="relative flex-1 h-4 text-[11px] text-slate-500 tabular-nums">
          {ticks.map(t => (
            <span key={t} style={{ left: `${pos(t)}%` }} className="absolute -translate-x-1/2">
              {t > 0 ? `+${t}` : t < 0 ? `−${Math.abs(t)}` : '0'}
            </span>
          ))}
        </span>
        <span className="w-20 sm:w-24 shrink-0" />
      </div>
      <p className="text-[11px] text-slate-500 text-center mt-1" aria-hidden>
        NPS (−100 to +100)
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Response mix over time: 100% stacked columns, NPS printed above each column.

export interface MixColumn extends NpsBreakdown {
  key: string;
  label: string;
  fullLabel: string;
}

export function MixTrend({ columns }: { columns: MixColumn[] }) {
  const ticks = [100, 75, 50, 25, 0];
  const segs: { k: 'promoterPct' | 'passivePct' | 'detractorPct'; color: string; name: string }[] = [
    { k: 'detractorPct', color: PALETTE.detractor, name: 'Detractors' },
    { k: 'passivePct', color: PALETTE.passive, name: 'Passives' },
    { k: 'promoterPct', color: PALETTE.promoter, name: 'Promoters' },
  ];

  return (
    <div className="min-w-0">
      <div className="flex">
        {/* y axis */}
        <div className="relative w-10 shrink-0 h-56 mt-6 text-[11px] text-slate-500 tabular-nums" aria-hidden>
          {ticks.map(t => (
            <span key={t} style={{ bottom: `${t}%` }} className="absolute right-2 translate-y-1/2">
              {t}%
            </span>
          ))}
        </div>
        <div className="flex-1 min-w-0">
          {/* NPS labels row */}
          <div className="flex h-6" aria-hidden>
            {columns.map(c => (
              <span key={c.key} className="flex-1 min-w-0 text-center text-xs font-semibold tabular-nums text-slate-900 truncate">
                {c.n ? formatNps(c.nps) : ''}
              </span>
            ))}
          </div>
          <div className="relative h-56 border-b border-slate-300">
            {ticks.map(t => (
              <span key={t} aria-hidden style={{ bottom: `${t}%` }} className="absolute inset-x-0 border-t border-slate-100" />
            ))}
            <div className="relative flex h-full">
              {columns.map(c => {
                const tip = c.n
                  ? `${c.fullLabel}: NPS ${formatNps(c.nps)}, ${c.n} responses — ${Math.round(c.promoterPct)}% promoters, ${Math.round(
                      c.passivePct,
                    )}% passives, ${Math.round(c.detractorPct)}% detractors`
                  : `${c.fullLabel}: no responses`;
                return (
                  <div key={c.key} className="flex-1 min-w-0 flex justify-center items-end h-full group relative" title={tip}>
                    {c.n ? (
                      <div
                        tabIndex={0}
                        aria-label={tip}
                        className="w-3/5 max-w-[44px] h-full flex flex-col-reverse rounded-[2px] overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                      >
                        {segs.map(s =>
                          c[s.k] > 0 ? (
                            <span key={s.k} style={{ height: `${c[s.k]}%`, backgroundColor: s.color }} className="block border-t border-white first:border-t-0" />
                          ) : null,
                        )}
                      </div>
                    ) : (
                      <span className="mb-1 text-[11px] text-slate-400" aria-label={tip}>
                        none
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex mt-1.5" aria-hidden>
            {columns.map(c => (
              <span key={c.key} className="flex-1 min-w-0 text-center text-[11px] text-slate-600 truncate">
                {c.label}
              </span>
            ))}
          </div>
          <div className="flex mt-0.5" aria-hidden>
            {columns.map(c => (
              <span key={c.key} className="flex-1 min-w-0 text-center text-[10px] text-slate-400 tabular-nums">
                n={c.n}
              </span>
            ))}
          </div>
        </div>
      </div>
      <Legend
        items={[
          { color: PALETTE.promoter, label: 'Promoters (9–10)' },
          { color: PALETTE.passive, label: 'Passives (7–8)' },
          { color: PALETTE.detractor, label: 'Detractors (0–6)' },
        ]}
        note="Number above each column = NPS"
      />
    </div>
  );
}

export function Legend({ items, note }: { items: { color: string; label: string }[]; note?: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
      {items.map(i => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: i.color }} />
          {i.label}
        </span>
      ))}
      {note && <span className="text-slate-500">{note}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Share bars: horizontal, 0..100%, single colour.

export function ShareBars({ rows }: { rows: { key: string; label: string; n: number; sharePct: number }[] }) {
  const max = Math.max(1, ...rows.map(r => r.sharePct));
  return (
    <ul className="space-y-2.5">
      {rows.map(r => (
        <li key={r.key} className="text-[13px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-slate-700 line-clamp-2 leading-snug" title={r.label}>
              {r.label}
            </span>
            <span className="shrink-0 tabular-nums text-slate-900 font-medium">
              {r.n} <span className="text-slate-500 font-normal">({Math.round(r.sharePct)}%)</span>
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100" aria-hidden>
            <div className="h-full rounded-full" style={{ width: `${(r.sharePct / max) * 100}%`, backgroundColor: PALETTE.volume }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------

export function DataTable({ head, rows, numeric = [] }: { head: string[]; rows: React.ReactNode[][]; numeric?: number[] }) {
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-[13px] border-collapse">
        <thead>
          <tr className="border-b border-slate-200">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`py-2 px-1 font-medium text-slate-600 ${numeric.includes(i) ? 'text-right' : 'text-left'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-slate-100 last:border-0">
              {r.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" className="py-2 px-1 text-left font-normal text-slate-800">
                    {cell}
                  </th>
                ) : (
                  <td key={ci} className={`py-2 px-1 tabular-nums text-slate-800 ${numeric.includes(ci) ? 'text-right' : ''}`}>
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
