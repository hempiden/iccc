// "NPS by transaction", laid out like Medallia's 2.3 card: one 100% stacked column
// per transaction (promoters on top, passives, detractors at the bottom) with the
// NPS drawn as a line across the columns. Transactions follow the journey order.

import React, { useMemo } from 'react';
import { VoCRecord } from '../types';
import { LOW_SAMPLE, TRANSACTION_TYPES, dataPeriod, formatNps, formatPeriod, transactionStats, transactionYearOnYear, type TransactionRow } from '../data/metrics';
import { ChartCard, DataTable, Legend, LowSample, PALETTE } from './charts/ChartKit';

const W = 1000;
const PAD_L = 46;
const PAD_R = 46;
const TOP = 26;
const PLOT_H = 250;
const LABEL_LINE = 13;

const pct1 = (v: number) => v.toFixed(1);

/** Split a label into lines of about `max` characters, at most three lines. */
export function wrapLabel(text: string, max = 16): string[] {
  const lines: string[] = [];
  let line = '';
  text.split(/\s+/).forEach(word => {
    if (line && (line + ' ' + word).length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  });
  if (line) lines.push(line);
  if (lines.length > 3) return [...lines.slice(0, 2), lines.slice(2).join(' ')];
  return lines;
}

/** Lowest value on the NPS axis: 0, or lower in steps of 20 when an NPS is negative. */
export function npsFloor(values: (number | null)[]): number {
  const min = Math.min(0, ...values.filter((v): v is number => v !== null));
  return Math.floor(min / 20) * 20;
}

export type LastYearNps = Map<string, { n: number; nps: number | null }>;

/** "+5.2 pts vs last year (+40.0)" or "no responses last year" */
export function vsLastYear(nps: number | null, ly?: { n: number; nps: number | null }): string {
  if (!ly || ly.n === 0 || ly.nps === null) return 'no responses in the same days last year';
  if (nps === null) return `last year ${formatNps(ly.nps)}`;
  const d = Math.round((nps - ly.nps) * 10) / 10;
  const sign = d > 0 ? '+' : d < 0 ? '−' : '±';
  return `${sign}${Math.abs(d).toFixed(1)} pts vs last year (${formatNps(ly.nps)})`;
}

interface ChartProps {
  rows: TransactionRow[];
  selected?: string | null;
  onSelect?: (name: string) => void;
  /** NPS for the same days last year, drawn as a dashed line. */
  lastYear?: LastYearNps | null;
}

export function NpsMixLineChart({ rows, selected, onSelect, lastYear }: ChartProps) {
  const lyOf = (name: string) => {
    const v = lastYear?.get(name);
    return v && v.n > 0 && v.nps !== null ? v.nps : null;
  };
  const lo = npsFloor([...rows.map(r => r.nps), ...rows.map(r => lyOf(r.name))]);
  const span = 100 - lo;
  const y = (v: number) => TOP + ((100 - v) / span) * PLOT_H;
  const zeroY = y(0);
  const barTop = y(100);
  const colW = (W - PAD_L - PAD_R) / Math.max(1, rows.length);
  const barW = Math.min(64, colW * 0.55);
  const cx = (i: number) => PAD_L + colW * (i + 0.5);
  const maxLines = Math.max(1, ...rows.map(r => wrapLabel(r.name).length));
  const H = TOP + PLOT_H + 14 + maxLines * LABEL_LINE + 18;
  // labels sit under the whole plot, also when the NPS axis goes below 0
  const baseY = y(lo);

  const leftTicks = [0, 20, 40, 60, 80, 100];
  const rightTicks: number[] = [];
  for (let v = lo; v <= 100; v += 20) rightTicks.push(v);

  const segs = [
    { k: 'detractorPct' as const, color: PALETTE.detractor, text: '#fff', name: 'detractors' },
    { k: 'passivePct' as const, color: PALETTE.passive, text: '#0f172a', name: 'passives' },
    { k: 'promoterPct' as const, color: PALETTE.promoter, text: '#0f172a', name: 'promoters' },
  ];

  const points = rows.map((r, i) => (r.nps === null ? null : { x: cx(i), y: y(r.nps), r }));
  const path = points
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const lyPoints = lastYear
    ? rows.map((r, i) => {
        const v = lyOf(r.name);
        return v === null ? null : { x: cx(i), y: y(v), v, r };
      })
    : [];
  // When last year's point sits just above this year's, this year's label goes under its point
  // and last year's above, so the two never overlap. Otherwise this year above, last year below.
  const flipped = (i: number) => {
    const ly = lyPoints[i];
    const cur = points[i];
    return Boolean(ly && cur && ly.y <= cur.y && cur.y - ly.y < 44);
  };
  const lyPath = lyPoints
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const [hover, setHover] = React.useState<number | null>(null);
  const hr = hover !== null ? rows[hover] : null;

  return (
    <div className="min-w-0 overflow-x-auto">
      <div className="relative min-w-[640px]" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label={`NPS by transaction: ${rows.map(r => `${r.name} NPS ${formatNps(r.nps)}, ${r.n} responses`).join('; ')}`}
      >
        {/* grid + axes */}
        {leftTicks.map(t => (
          <g key={`l${t}`}>
            <line x1={PAD_L} x2={W - PAD_R} y1={y(t)} y2={y(t)} stroke={PALETTE.grid} />
            <text x={PAD_L - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill={PALETTE.axis}>
              {t}
            </text>
          </g>
        ))}
        {rightTicks.map(t => (
          <text key={`r${t}`} x={W - PAD_R + 8} y={y(t) + 4} fontSize={11} fill={PALETTE.axis}>
            {t}
          </text>
        ))}
        {lo < 0 && <line x1={PAD_L} x2={W - PAD_R} y1={zeroY} y2={zeroY} stroke="#94a3b8" />}
        <text transform={`translate(12 ${TOP + PLOT_H / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={PALETTE.axis}>
          Share of responses %
        </text>
        <text transform={`translate(${W - 10} ${TOP + PLOT_H / 2}) rotate(90)`} textAnchor="middle" fontSize={11} fill={PALETTE.axis}>
          NPS
        </text>

        {/* columns */}
        {rows.map((r, i) => {
          let acc = 0;
          const x = cx(i) - barW / 2;
          const dim = selected && selected !== r.name;
          const tip = `${r.name}: NPS ${formatNps(r.nps)}${lastYear ? ` (${vsLastYear(r.nps, lastYear.get(r.name))})` : ''}, ${r.n} responses: ${pct1(r.promoterPct)}% promoters, ${pct1(r.passivePct)}% passives, ${pct1(r.detractorPct)}% detractors`;
          return (
            <g
              key={r.name}
              opacity={dim ? 0.35 : 1}
              tabIndex={onSelect ? 0 : undefined}
              role={onSelect ? 'button' : undefined}
              aria-label={tip}
              aria-pressed={onSelect ? selected === r.name : undefined}
              onClick={onSelect ? () => onSelect(r.name) : undefined}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(h => (h === i ? null : h))}
              onKeyDown={onSelect ? e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(r.name)) : undefined}
              className={onSelect ? 'cursor-pointer focus:outline-none [&:focus-visible>rect.focus]:stroke-slate-900' : undefined}
            >
              <rect className="focus" x={x - 3} y={barTop - 3} width={barW + 6} height={zeroY - barTop + 6} fill="none" strokeWidth={2} rx={3} />
              {segs.map(s => {
                const v = r[s.k];
                if (v <= 0) return null;
                const y1 = zeroY - ((acc + v) / span) * PLOT_H;
                const h = (v / span) * PLOT_H;
                acc += v;
                return (
                  <g key={s.k}>
                    <rect x={x} y={y1} width={barW} height={h} fill={s.color} stroke="#fff" strokeWidth={1} />
                    {h >= 15 && !(r.nps !== null && Math.abs(y1 + h / 2 - (y(r.nps) - 14)) < 13) && (
                      <text x={cx(i)} y={y1 + h / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={s.text}>
                        {pct1(v)}
                      </text>
                    )}
                  </g>
                );
              })}
              {wrapLabel(r.name).map((line, li) => (
                <text key={li} x={cx(i)} y={baseY + 18 + li * LABEL_LINE} textAnchor="middle" fontSize={11} fill="#334155">
                  {line}
                </text>
              ))}
              <text
                x={cx(i)}
                y={baseY + 18 + wrapLabel(r.name).length * LABEL_LINE + 2}
                textAnchor="middle"
                fontSize={10}
                fill={r.n < LOW_SAMPLE ? '#92400e' : '#94a3b8'}
              >
                n = {r.n}
              </text>
            </g>
          );
        })}

        {/* last year's NPS, same days */}
        {lyPath && <path d={lyPath} fill="none" stroke="#64748b" strokeWidth={2} strokeDasharray="6 5" pointerEvents="none" />}
        {lyPoints.map((p, i) =>
          p ? (
            <g key={`ly${p.r.name}`} pointerEvents="none">
              <circle cx={p.x} cy={p.y} r={4.5} fill="#fff" stroke="#64748b" strokeWidth={2} />
              <rect x={p.x - 19} y={p.y + (flipped(i) ? -22 : 6)} width={38} height={15} rx={7.5} fill="#fff" stroke="#94a3b8" strokeDasharray="3 2" />
              <text x={p.x} y={p.y + (flipped(i) ? -11 : 17)} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#475569">
                {formatNps(p.v)}
              </text>
            </g>
          ) : null,
        )}

        {/* NPS line */}
        {path && <path d={path} fill="none" stroke="#0f172a" strokeWidth={2} pointerEvents="none" />}
        {points.map((p, i) =>
          p ? (
            <g key={p.r.name} pointerEvents="none">
              <circle cx={p.x} cy={p.y} r={5.5} fill="#0f172a" stroke="#fff" strokeWidth={2} />
              <rect x={p.x - 24} y={p.y + (flipped(i) ? 8 : -25)} width={48} height={18} rx={9} fill="#fff" stroke="#0f172a" strokeWidth={1} />
              <text x={p.x} y={p.y + (flipped(i) ? 21 : -12)} textAnchor="middle" fontSize={12} fontWeight={700} fill="#0f172a">
                {formatNps(p.r.nps)}
              </text>
            </g>
          ) : null,
        )}
      </svg>
      {hr && hover !== null && (
        <div
          aria-hidden
          style={{
            top: `${((barTop + 4) / H) * 100}%`,
            ...(hover === 0
              ? { left: `${((cx(0) - barW / 2) / W) * 100}%` }
              : hover === rows.length - 1
                ? { right: `${((W - cx(hover) - barW / 2) / W) * 100}%` }
                : { left: `${(cx(hover) / W) * 100}%`, transform: 'translateX(-50%)' }),
          }}
          className="absolute z-50 pointer-events-none bg-slate-800 text-white text-[11px] font-medium px-3 py-2 rounded shadow-lg whitespace-nowrap leading-relaxed"
        >
          <div className="font-bold">
            {hr.name} ({hr.n} survey{hr.n === 1 ? '' : 's'})
          </div>
          <div className="font-bold">NPS {formatNps(hr.nps)}</div>
          {[
            { label: 'Promoters', dot: PALETTE.promoter, count: hr.promoters, pct: hr.promoterPct },
            { label: 'Passives', dot: PALETTE.passive, count: hr.passives, pct: hr.passivePct },
            { label: 'Detractors', dot: PALETTE.detractor, count: hr.detractors, pct: hr.detractorPct },
          ].map(x => (
            <div key={x.label} className="flex items-center gap-1.5 tabular-nums">
              <span className="w-2 h-2 rounded-full" style={{ background: x.dot }} />
              <span className="flex-1">{x.label}</span>
              <span className="font-bold pl-3">{x.count}</span>
              <span className="text-slate-300 w-12 text-right">{pct1(x.pct)}%</span>
            </div>
          ))}
          {lastYear && <div className="text-slate-300">{vsLastYear(hr.nps, lastYear.get(hr.name)).replace(/^./, c => c.toUpperCase())}</div>}
        </div>
      )}
      </div>
      <Legend
        items={[
          { color: PALETTE.promoter, label: 'Promoters (9–10)' },
          { color: PALETTE.passive, label: 'Passives (7–8)' },
          { color: PALETTE.detractor, label: 'Detractors (0–6)' },
          { color: '#0f172a', label: lastYear ? 'NPS this year (right axis)' : 'NPS (right axis)' },
          ...(lastYear ? [{ color: '#64748b', label: 'NPS same days last year (dashed)' }] : []),
        ]}
      />
    </div>
  );
}

interface CardProps {
  records: VoCRecord[];
  /** The same filters over every date, for the last-year line. */
  history?: VoCRecord[];
  selected?: string | null;
  onSelect?: (name: string | null) => void;
}

export default function NpsByTransaction({ records, history, selected, onSelect }: CardProps) {
  const yoy = useMemo(() => transactionYearOnYear(records, history), [records, history]);
  const [compare, setCompare] = React.useState(true);
  const showLy = compare && yoy !== null;
  const shown = showLy ? yoy.current : records;
  const lastYear = showLy ? yoy.lastYear : null;
  const rows = useMemo(() => {
    const order = new Map<string, number>(TRANSACTION_TYPES.map((t, i) => [t, i]));
    return transactionStats(shown)
      .filter(r => r.n > 0)
      .sort((a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99) || b.n - a.n);
  }, [shown]);

  const meta = showLy
    ? `${yoy.label} vs same days ${yoy.lastYearLabel.slice(-4)} · ${shown.length} response${shown.length === 1 ? '' : 's'} this year`
    : `${formatPeriod(dataPeriod(records))} · ${records.length} response${records.length === 1 ? '' : 's'}`;
  const empty = rows.length === 0 ? 'No responses in this period yet. Change the filters or upload a survey file.' : undefined;
  const solid = rows.filter(r => r.nps !== null && r.n >= LOW_SAMPLE).sort((a, b) => (b.nps ?? 0) - (a.nps ?? 0));
  const summary =
    solid.length >= 2
      ? `Highest NPS: ${solid[0].name} (${formatNps(solid[0].nps)}). Lowest: ${solid[solid.length - 1].name} (${formatNps(
          solid[solid.length - 1].nps,
        )}).`
      : undefined;
  const moves = showLy
    ? rows
        .map(r => ({ r, ly: lastYear!.get(r.name) }))
        .filter(x => x.r.nps !== null && x.r.n >= LOW_SAMPLE && x.ly && x.ly.n >= LOW_SAMPLE && x.ly.nps !== null)
        .map(x => ({ name: x.r.name, d: (x.r.nps as number) - (x.ly!.nps as number) }))
        .sort((a, b) => b.d - a.d)
    : [];
  const fmtD = (d: number) => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`;
  const moveText =
    moves.length >= 2
      ? ` Biggest gain vs last year: ${moves[0].name} (${fmtD(moves[0].d)}). Biggest drop: ${moves[moves.length - 1].name} (${fmtD(moves[moves.length - 1].d)}).`
      : '';
  const select = onSelect ? (name: string) => onSelect(selected === name ? null : name) : undefined;

  return (
    <ChartCard
      title="NPS by transaction"
      meta={meta}
      summary={summary || moveText ? `${summary ?? ''}${moveText}`.trim() : undefined}
      actions={
        yoy ? (
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={compare}
              onChange={e => setCompare(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-700 cursor-pointer"
            />
            Compare last year
          </label>
        ) : undefined
      }
      empty={empty}
      chart={
        <>
          <NpsMixLineChart rows={rows} selected={selected} onSelect={select} lastYear={lastYear} />
          {select && <p className="mt-2 text-xs text-slate-500">Select a column to filter the whole dashboard.</p>}
        </>
      }
      table={
        <DataTable
          head={['Transaction', 'Promoters %', 'Passives %', 'Detractors %', 'NPS', ...(showLy ? ['NPS last year', 'Change (pts)'] : []), 'Responses']}
          numeric={showLy ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]}
          rows={rows.map(r => [
            <>
              {r.name} <LowSample n={r.n} />
            </>,
            pct1(r.promoterPct),
            pct1(r.passivePct),
            pct1(r.detractorPct),
            formatNps(r.nps),
            ...(showLy
              ? (() => {
                  const ly = lastYear!.get(r.name);
                  const lyN = ly && ly.n > 0 ? ly.nps : null;
                  return [formatNps(lyN), r.nps !== null && lyN !== null ? fmtD(r.nps - lyN) : '—'];
                })()
              : []),
            r.n,
          ])}
        />
      }
    />
  );
}
