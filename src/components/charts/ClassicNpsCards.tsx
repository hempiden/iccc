// The original look of the two headline cards (circular NPS gauge, and the
// stacked-bar + NPS-line trend), brought back on request. Real data only:
// the old "compare last year" view made up last-year numbers, so it is not here.

import React from 'react';
import { Calendar } from 'lucide-react';
import { formatNps, NpsBreakdown, TrendBucket, TrendInterval } from '../../data/metrics';

const fmt1 = (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1));

export function NpsGaugeCard({ overall, periodLabel, className = '' }: { overall: NpsBreakdown; periodLabel: string; className?: string }) {
  const nps = overall.nps ?? 0;
  const colour = nps >= 50 ? '#7CBE34' : nps >= 10 ? '#FFCC00' : '#CC0000';
  const rows = [
    { label: 'Promoter (9-10)', dot: 'bg-[#7CBE34]', pct: overall.promoterPct, n: overall.promoters },
    { label: 'Passive (7-8)', dot: 'bg-[#FFCC00]', pct: overall.passivePct, n: overall.passives },
    { label: 'Detractor (0-6)', dot: 'bg-[#CC0000]', pct: overall.detractorPct, n: overall.detractors },
  ];

  return (
    <section
      aria-label={`Net Promoter Score ${formatNps(overall.nps)}, ${periodLabel}`}
      className={`bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between ${className}`}
    >
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Net Promoter Score</h3>
        <span className="text-[10px] text-slate-500 font-bold flex items-center gap-1 mt-1 bg-slate-50 border border-slate-200/50 px-2 py-0.5 rounded w-fit">
          <Calendar className="w-3 h-3 text-amber-500 shrink-0" aria-hidden />
          {periodLabel}
        </span>
      </div>

      <div className="flex flex-col items-center justify-center py-6 relative" aria-hidden>
        <svg className="w-40 h-40 transform -rotate-90">
          <circle cx="80" cy="80" r="64" stroke="#f1f5f9" strokeWidth="12" fill="transparent" strokeDasharray="402" strokeDashoffset="100" strokeLinecap="round" />
          {overall.nps !== null && (
            <circle
              cx="80"
              cy="80"
              r="64"
              stroke={colour}
              strokeWidth="12"
              fill="transparent"
              strokeDasharray="402"
              strokeDashoffset={402 - ((nps + 100) / 200) * 302}
              strokeLinecap="round"
              className="transition-all duration-1000 motion-reduce:transition-none"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center mt-2">
          <span className="text-3xl font-black text-slate-800 tracking-tight tabular-nums">
            {overall.nps === null ? '—' : fmt1(overall.nps)}
          </span>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">NPS Rating</span>
        </div>
        <div className="w-full max-w-[170px] flex justify-between text-[9px] font-bold text-slate-500 px-3 -mt-3">
          <span>-100</span>
          <span>100</span>
        </div>
      </div>

      <dl className="space-y-2 border-t border-slate-100 pt-4">
        {rows.map(r => (
          <div key={r.label} className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <dt className="flex items-center gap-1.5">
              <span aria-hidden className={`w-2.5 h-2.5 rounded-full ${r.dot}`} />
              {r.label}
            </dt>
            <dd className="font-mono text-slate-800">
              {r.pct.toFixed(1)}% ({r.n})
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const INTERVALS: { id: TrendInterval; label: string }[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'daily', label: 'Daily' },
];

export function NpsTrendCard({
  buckets,
  interval,
  onInterval,
  compare,
  onCompare,
  className = '',
}: {
  buckets: TrendBucket[];
  interval: TrendInterval;
  onInterval: (i: TrendInterval) => void;
  /** Draw last year's NPS for the same months (or weeks) as a dashed line. */
  compare: boolean;
  onCompare: (on: boolean) => void;
  className?: string;
}) {
  const n = buckets.length;
  const canCompare = interval !== 'daily' && buckets.some(b => b.lastYear !== undefined);
  const lastYearHasData = buckets.some(b => (b.lastYear?.n ?? 0) > 0);
  const showLastYear = compare && canCompare && lastYearHasData;
  const title = `${interval === 'monthly' ? 'Monthly' : interval === 'daily' ? 'Daily' : 'Weekly'} Sentiment & NPS Trends`;

  const hasNegative = buckets.some(
    b => (b.n > 0 && (b.nps ?? 0) < 0) || (showLastYear && (b.lastYear?.n ?? 0) > 0 && (b.lastYear?.nps ?? 0) < 0),
  );
  const yOf = (nps: number) => (hasNegative ? Math.max(0, Math.min(100, (nps + 100) / 2)) : Math.max(0, Math.min(100, nps)));
  const yTicks = [100, 80, 60, 40, 20, 0];
  const rightTicks = hasNegative ? [100, 60, 20, -20, -60, -100] : yTicks;

  const points = buckets
    .map((b, idx) => (b.n > 0 && b.nps !== null ? { idx, x: ((idx + 0.5) / n) * 100, y: yOf(b.nps), b } : null))
    .filter((p): p is NonNullable<typeof p> => p !== null);
  const line = points.map(p => `${(p.x * 10).toFixed(2)},${((100 - p.y) * 10).toFixed(2)}`).join(' ');
  const lyPoints = showLastYear
    ? buckets
        .map((b, idx) => {
          const ly = b.lastYear;
          return ly && ly.n > 0 && ly.nps !== null ? { idx, x: ((idx + 0.5) / n) * 100, y: yOf(ly.nps), nps: ly.nps } : null;
        })
        .filter((p): p is NonNullable<typeof p> => p !== null)
    : [];
  const lyLine = lyPoints.map(p => `${(p.x * 10).toFixed(2)},${((100 - p.y) * 10).toFixed(2)}`).join(' ');

  const labelEvery = n <= 14;
  const [hover, setHover] = React.useState<number | null>(null);

  return (
    <section aria-label={title} className={`bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between min-h-[300px] ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h3>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
        {canCompare && (
          <label
            className={`flex items-center gap-1.5 text-[11px] font-semibold select-none ${lastYearHasData ? 'text-slate-600 cursor-pointer' : 'text-slate-400 cursor-not-allowed'}`}
            title={lastYearHasData ? undefined : 'No responses from a year earlier to compare with'}
          >
            <input
              type="checkbox"
              checked={showLastYear}
              disabled={!lastYearHasData}
              onChange={e => onCompare(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-700 cursor-pointer disabled:cursor-not-allowed"
            />
            Compare last year
          </label>
        )}
        <div role="group" aria-label="Group by" className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/50">
          {INTERVALS.map(o => (
            <button
              key={o.id}
              type="button"
              aria-pressed={interval === o.id}
              onClick={() => onInterval(o.id)}
              className={`px-2.5 py-1 text-[9px] font-extrabold rounded-md uppercase tracking-wider cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                interval === o.id ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        </div>
      </div>

      {n === 0 ? (
        <div className="flex-1 flex items-center justify-center min-h-[210px] text-xs font-semibold text-slate-500">
          None of these responses has a date, so there is no trend to show.
        </div>
      ) : (
        <div className="flex flex-col mt-2 pt-6 overflow-x-auto">
          <div className="flex items-stretch gap-1.5 min-w-[420px]">
            <div className="relative w-7 shrink-0 h-[220px] select-none" aria-hidden>
              {yTicks.map(t => (
                <span key={t} style={{ bottom: `${t}%` }} className="absolute right-0.5 translate-y-1/2 text-[9px] font-bold text-slate-500 tabular-nums">
                  {t}
                </span>
              ))}
            </div>

            <div className="relative flex-1 h-[220px] border-b border-slate-200">
              <div className="absolute inset-0 pointer-events-none" aria-hidden>
                {yTicks.map(t => (
                  <div key={t} style={{ bottom: `${t}%` }} className="absolute inset-x-0 h-0 border-t border-slate-100" />
                ))}
              </div>

              <div className="relative z-10 h-full w-full flex items-end">
                {buckets.map((b, idx) => {
                  const tip = b.n
                    ? `${b.fullLabel}: NPS ${formatNps(b.nps)}, ${b.n} responses. Promoters ${b.promoters} (${b.promoterPct.toFixed(1)}%), passives ${b.passives} (${b.passivePct.toFixed(1)}%), detractors ${b.detractors} (${b.detractorPct.toFixed(1)}%)`
                    : `${b.fullLabel}: no responses`;
                  const lyTip =
                    showLastYear && b.lastYear
                      ? b.lastYear.n
                        ? `Last year (${b.lastYear.label}): NPS ${formatNps(b.lastYear.nps)}, ${b.lastYear.n} responses`
                        : `Last year (${b.lastYear.label}): no responses`
                      : '';
                  return (
                    <div
                      key={b.key}
                      className="flex-1 min-w-0 h-full flex items-end justify-center relative"
                      onMouseEnter={() => setHover(idx)}
                      onMouseLeave={() => setHover(h => (h === idx ? null : h))}
                      onFocus={() => setHover(idx)}
                      onBlur={() => setHover(h => (h === idx ? null : h))}
                    >
                      <div
                        tabIndex={0}
                        aria-label={lyTip ? `${tip}. ${lyTip}` : tip}
                        className="w-[66%] max-w-[42px] h-full flex flex-col justify-end rounded-[3px] overflow-hidden bg-slate-50 border border-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                      >
                        {b.promoterPct > 0 && (
                          <div style={{ height: `${b.promoterPct}%` }} className="bg-[#7CBE34] flex items-center justify-center overflow-hidden">
                            {b.promoterPct >= 9 && labelEvery && (
                              <span className="text-[9px] font-extrabold text-slate-900 leading-none select-none">{b.promoterPct.toFixed(1)}</span>
                            )}
                          </div>
                        )}
                        {b.passivePct > 0 && (
                          <div style={{ height: `${b.passivePct}%` }} className="bg-[#FFCC00] flex items-center justify-center overflow-hidden">
                            {b.passivePct >= 7 && labelEvery && (
                              <span className="text-[9px] font-extrabold text-slate-900 leading-none select-none">{b.passivePct.toFixed(1)}</span>
                            )}
                          </div>
                        )}
                        {b.detractorPct > 0 && (
                          <div style={{ height: `${b.detractorPct}%` }} className="bg-[#CC0000] flex items-center justify-center overflow-hidden">
                            {b.detractorPct >= 5 && labelEvery && (
                              <span className="text-[9px] font-extrabold text-white leading-none select-none">{b.detractorPct.toFixed(1)}</span>
                            )}
                          </div>
                        )}
                      </div>

                    </div>
                  );
                })}
              </div>

              <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
                {lyPoints.length > 1 && (
                  <polyline fill="none" stroke="#64748b" strokeWidth="1.8" strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={lyLine} />
                )}
                {points.length > 1 && (
                  <>
                    <polyline fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={line} />
                    <polyline fill="none" stroke="#0f766e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={line} />
                  </>
                )}
              </svg>

              <div className="absolute inset-0 pointer-events-none z-30" aria-hidden>
                {lyPoints.map(p => (
                  <div
                    key={`ly-${p.idx}`}
                    style={{ left: `${p.x}%`, bottom: `${p.y}%` }}
                    className="absolute -translate-x-1/2 translate-y-1/2 w-2 h-2 rounded-full bg-slate-500 ring-2 ring-white"
                  />
                ))}
                {points.map(p => (
                  <div key={p.idx} style={{ left: `${p.x}%`, bottom: `${p.y}%` }} className="absolute -translate-x-1/2 translate-y-1/2 flex flex-col items-center">
                    <span className="absolute bottom-full mb-1 px-1 py-px rounded bg-white/85 text-slate-900 text-[10px] font-extrabold leading-tight whitespace-nowrap shadow-2xs tabular-nums">
                      {(p.b.nps as number).toFixed(1)}
                    </span>
                    <div className="w-3 h-3 rounded-full bg-teal-700 border-2 border-white shadow-sm" />
                  </div>
                ))}
              </div>
              {hover !== null && buckets[hover] && (() => {
                const hoverIdx = hover;
                const b = buckets[hoverIdx];
                const lyTip = showLastYear && b.lastYear ? 'ly' : '';
                return (
                  <div className="absolute inset-0 pointer-events-none z-50">
                      <div
                        aria-hidden
                        style={hoverIdx === 0 ? { left: 0 } : hoverIdx === n - 1 ? { right: 0 } : { left: `${((hoverIdx + 0.5) / n) * 100}%` }}
                        className={`absolute top-1 ${hoverIdx === 0 || hoverIdx === n - 1 ? '' : '-translate-x-1/2'} bg-slate-800 text-white text-[10px] font-medium px-2.5 py-1.5 rounded shadow-lg pointer-events-none whitespace-nowrap leading-relaxed`}
                      >
                        <div className="font-bold">
                          {b.fullLabel} ({b.n} survey{b.n === 1 ? '' : 's'})
                        </div>
                        {b.n ? (
                          <>
                            <div className="font-bold">NPS {formatNps(b.nps)}</div>
                            {[
                              { label: 'Promoters', dot: 'bg-[#7CBE34]', count: b.promoters, pct: b.promoterPct },
                              { label: 'Passives', dot: 'bg-[#FFCC00]', count: b.passives, pct: b.passivePct },
                              { label: 'Detractors', dot: 'bg-[#CC0000]', count: b.detractors, pct: b.detractorPct },
                            ].map(r => (
                              <div key={r.label} className="flex items-center gap-1.5 tabular-nums">
                                <span className={`w-2 h-2 rounded-full ${r.dot}`} />
                                <span className="flex-1">{r.label}</span>
                                <span className="font-bold pl-3">{r.count}</span>
                                <span className="text-slate-300 w-11 text-right">{r.pct.toFixed(1)}%</span>
                              </div>
                            ))}
                          </>
                        ) : (
                          <div>No responses</div>
                        )}
                        {lyTip && (
                          <div className="text-slate-300">
                            {b.lastYear && b.lastYear.n ? `Last year ${formatNps(b.lastYear.nps)} (${b.lastYear.n})` : 'Last year: no responses'}
                          </div>
                        )}
                      </div>
                  </div>
                );
              })()}
            </div>

            <div className="relative w-7 shrink-0 h-[220px] select-none" aria-hidden>
              {yTicks.map((t, i) => (
                <span key={t} style={{ bottom: `${t}%` }} className="absolute left-0.5 translate-y-1/2 text-[9px] font-bold text-slate-500 tabular-nums">
                  {rightTicks[i]}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 mt-2 min-w-[420px]" aria-hidden>
            <div className="w-7 shrink-0" />
            <div className="flex-1 flex items-center text-[10px] text-slate-500 font-bold">
              {buckets.map(b => (
                <span key={b.key} className="text-center flex-1 min-w-0 truncate px-0.5">
                  {b.label}
                </span>
              ))}
            </div>
            <div className="w-7 shrink-0" />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 mt-3 pt-3 border-t border-slate-50 text-[10px] font-bold text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#7CBE34]" aria-hidden /> Promoter %
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#FFCC00]" aria-hidden /> Passive %
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#CC0000]" aria-hidden /> Detractor %
        </span>
        <span className="flex items-center gap-1.5">
          <span className="relative flex items-center justify-center w-5 h-2.5" aria-hidden>
            <span className="absolute inset-x-0 h-[2px] bg-teal-700 rounded-full" />
            <span className="relative w-2.5 h-2.5 rounded-full bg-teal-700 border-2 border-white shadow-xs" />
          </span>
          NPS Score (right axis)
        </span>
        {showLastYear && (
          <span className="flex items-center gap-1.5">
            <span className="relative flex items-center justify-center w-5 h-2.5" aria-hidden>
              <span className="absolute inset-x-0 border-t-2 border-dashed border-slate-500" />
              <span className="relative w-2 h-2 rounded-full bg-slate-500 ring-2 ring-white" />
            </span>
            NPS last year
          </span>
        )}
      </div>
    </section>
  );
}
