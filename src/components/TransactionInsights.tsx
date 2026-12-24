// Second row of the transaction section: ONE card with four views — what each
// score is made of, where detractors cost the most, what moved in the last 12
// months and what detractors talk about. Same chart kit, palette and
// Chart / Table switch as the rest.

import React, { useMemo, useRef, useState } from 'react';
import { VoCRecord } from '../types';
import { LOW_SAMPLE, dataPeriod, formatDay, formatNps, formatPeriod, npsBreakdown, transactionStats } from '../data/metrics';
import { detractorLift, detractorTopics, transactionChange } from '../data/transactionInsights';
import { ChartCard, DataTable, Legend, LowSample, PALETTE } from './charts/ChartKit';

const pct = (v: number) => `${Math.round(v)}%`;
const pts = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

function Label({ text }: { text: string }) {
  return (
    <span className="w-[38%] shrink-0 pr-3 text-[13px] text-slate-700 line-clamp-2 leading-snug" title={text}>
      {text}
    </span>
  );
}

type ViewKey = 'mix' | 'lift' | 'change' | 'topics';
const VIEWS: { key: ViewKey; label: string }[] = [
  { key: 'mix', label: 'Score mix' },
  { key: 'lift', label: 'NPS lift' },
  { key: 'change', label: '12-month change' },
  { key: 'topics', label: 'Detractor topics' },
];
const VIEW_KEY = 'voc-transaction-insights-view';

function readView(): ViewKey {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    if (v && VIEWS.some(x => x.key === v)) return v as ViewKey;
  } catch {
    /* storage blocked: use the default */
  }
  return 'mix';
}

function ViewTabs({ value, onChange }: { value: ViewKey; onChange: (v: ViewKey) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + VIEWS.length) % VIEWS.length;
    onChange(VIEWS[next].key);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label="Transaction view" className="flex gap-1 overflow-x-auto border-b border-slate-200 -mx-1 px-1">
      {VIEWS.map((v, i) => {
        const on = v.key === value;
        return (
          <button
            key={v.key}
            ref={el => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(v.key)}
            onKeyDown={e => onKey(e, i)}
            className={`whitespace-nowrap px-3 py-2 -mb-px border-b-2 text-[13px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 ${
              on ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {v.label}
          </button>
        );
      })}
    </div>
  );
}

export default function TransactionInsights({ records }: { records: VoCRecord[] }) {
  const rows = useMemo(() => transactionStats(records).filter(r => r.n > 0), [records]);
  const lift = useMemo(() => detractorLift(records), [records]);
  const change = useMemo(() => transactionChange(records), [records]);
  const topics = useMemo(() => detractorTopics(records), [records]);
  const overall = useMemo(() => npsBreakdown(records), [records]);
  const [view, setViewState] = useState<ViewKey>(readView);
  const setView = (v: ViewKey) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* not saved: fine */
    }
  };

  const meta = `${formatPeriod(dataPeriod(records))} · ${records.length} responses`;
  const empty = records.length === 0 ? 'No responses in this period yet. Change the filters or upload a survey file.' : undefined;

  // ---- 1. Score mix --------------------------------------------------------
  const mixLegend = (
    <Legend
      items={[
        { color: PALETTE.promoter, label: 'Promoters (9–10)' },
        { color: PALETTE.passive, label: 'Passives (7–8)' },
        { color: PALETTE.detractor, label: 'Detractors (0–6)' },
      ]}
    />
  );
  const mostDetractors = [...rows].filter(r => r.n >= LOW_SAMPLE).sort((a, b) => b.detractorPct - a.detractorPct)[0];

  // ---- 2. Lift ------------------------------------------------------------
  const maxLift = Math.max(0.1, ...lift.map(l => l.lift));
  const top2 = lift.slice(0, 2).reduce((s, l) => s + l.lift, 0);
  const liftSummary =
    lift.length && overall.nps !== null
      ? `Overall NPS is ${formatNps(overall.nps)}. Without detractors in ${lift[0].name}, it would be ${formatNps(
          Math.min(100, overall.nps + lift[0].lift),
        )}${lift.length > 1 ? `; the top two transactions together are worth ${pts(Math.round(top2 * 10) / 10)} points` : ''}.`
      : undefined;

  // ---- 3. Change ----------------------------------------------------------
  const changeRows = change?.rows ?? [];
  const maxChange = Math.max(5, ...changeRows.map(r => Math.abs(r.change ?? 0)));
  const changeMeta = change
    ? `${formatDay(change.current.from)} – ${formatDay(change.current.to)} vs the 12 months before`
    : meta;
  const solid = changeRows.filter(r => r.change !== null && r.current.n >= LOW_SAMPLE && r.previous.n >= LOW_SAMPLE);
  const up = [...solid].sort((a, b) => (b.change ?? 0) - (a.change ?? 0))[0];
  const down = [...solid].sort((a, b) => (a.change ?? 0) - (b.change ?? 0))[0];
  const changeSummary =
    up && down && up !== down
      ? `Biggest rise: ${up.name} (${pts(up.change!)} pts). Biggest fall: ${down.name} (${pts(down.change!)} pts).`
      : undefined;

  // ---- 4. Topics ----------------------------------------------------------
  const maxCell = Math.max(1, ...topics.rows.flatMap(r => r.counts));
  const topTopic = topics.topics[0];
  const topicSummary =
    topTopic && topics.totalDetractors
      ? `${topTopic} comes up most among detractors (${topics.totals[0]} of ${topics.totalDetractors}).`
      : undefined;
  // Light-to-strong red; text turns white once the cell is dark enough to keep contrast.
  const cellStyle = (v: number) => {
    const a = v === 0 ? 0 : 0.08 + (v / maxCell) * 0.82;
    return { backgroundColor: `rgba(220, 38, 38, ${a})`, color: a > 0.5 ? '#fff' : '#0f172a' };
  };

  const cards: Record<ViewKey, React.ReactElement> = {
    mix: (
      <ChartCard
        title="What makes up each transaction's score?"
        meta={meta}
        empty={empty}
        summary={
          mostDetractors
            ? `${mostDetractors.name} has the largest share of detractors (${pct(mostDetractors.detractorPct)}).`
            : undefined
        }
        chart={
          <>
            <ul className="space-y-2">
              {rows.map(r => {
                const tip = `${r.name}: ${pct(r.promoterPct)} promoters, ${pct(r.passivePct)} passives, ${pct(r.detractorPct)} detractors (n = ${r.n})`;
                return (
                  <li key={r.name} className="flex items-center" title={tip}>
                    <Label text={r.name} />
                    <span tabIndex={0} aria-label={tip} className="flex-1 flex h-5 rounded-[2px] overflow-hidden focus-visible:outline-2 focus-visible:outline-slate-900">
                      {([
                        ['promoterPct', PALETTE.promoter],
                        ['passivePct', PALETTE.passive],
                        ['detractorPct', PALETTE.detractor],
                      ] as const).map(([k, color]) =>
                        r[k] > 0 ? (
                          <span
                            key={k}
                            className={`h-full flex items-center justify-center text-[10px] font-medium tabular-nums border-l border-white first:border-l-0 ${k === 'detractorPct' ? 'text-white' : 'text-slate-900'}`}
                            style={{ width: `${r[k]}%`, backgroundColor: color }}
                          >
                            {r[k] >= 12 ? pct(r[k]) : ''}
                          </span>
                        ) : null,
                      )}
                    </span>
                    <span className="w-16 shrink-0 pl-3 text-right tabular-nums">
                      <span className="text-[13px] font-semibold text-slate-900">{formatNps(r.nps)}</span>
                      <span className={`block text-[11px] leading-tight ${r.n < LOW_SAMPLE ? 'text-amber-800' : 'text-slate-500'}`}>n = {r.n}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            {mixLegend}
          </>
        }
        table={
          <DataTable
            head={['Transaction', 'Promoters', 'Passives', 'Detractors', 'NPS', 'Responses']}
            numeric={[1, 2, 3, 4, 5]}
            rows={rows.map(r => [
              <>
                {r.name} <LowSample n={r.n} />
              </>,
              pct(r.promoterPct),
              pct(r.passivePct),
              pct(r.detractorPct),
              formatNps(r.nps),
              r.n,
            ])}
          />
        }
      />
    ),
    lift: (
      <ChartCard
        title="Where would fewer detractors lift NPS most?"
        meta={meta}
        empty={empty || (lift.length === 0 ? 'No detractors in this period.' : undefined)}
        summary={liftSummary}
        chart={
          <>
            <ul className="space-y-2">
              {lift.map((l, i) => {
                const tip = `${l.name}: +${l.lift.toFixed(1)} NPS points (${l.detractors} detractors of ${l.n} responses)`;
                return (
                  <li key={l.name} className="flex items-center" title={tip}>
                    <Label text={`${i + 1}. ${l.name}`} />
                    <span className="flex-1 h-5 flex items-center" tabIndex={0} aria-label={tip}>
                      <span
                        aria-hidden
                        className="h-3 rounded-[2px]"
                        style={{ width: `${Math.max(1, (l.lift / maxLift) * 100)}%`, backgroundColor: PALETTE.detractor }}
                      />
                    </span>
                    <span className="w-24 shrink-0 pl-3 text-right tabular-nums">
                      <span className="text-[13px] font-semibold text-slate-900">+{l.lift.toFixed(1)} pts</span>
                      <span className="block text-[11px] leading-tight text-slate-500">{l.detractors} detractors</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-[11px] text-slate-500">
              Points the overall NPS would gain if that transaction's detractors became passives. Big, busy transactions weigh most.
            </p>
          </>
        }
        table={
          <DataTable
            head={['Transaction', 'Detractors', 'Responses', 'NPS points']}
            numeric={[1, 2, 3]}
            rows={lift.map(l => [l.name, l.detractors, l.n, `+${l.lift.toFixed(1)}`])}
          />
        }
      />
    ),
    change: (
      <ChartCard
        title="Which transactions changed in the last 12 months?"
        meta={changeMeta}
        empty={
          empty ||
          (!change ? 'Needs responses from more than a year back to compare. Upload older survey files to see the change.' : undefined)
        }
        summary={changeSummary}
        chart={
          <>
            <ul className="space-y-1.5">
              {changeRows.map(r => {
                const low = r.current.n < LOW_SAMPLE || r.previous.n < LOW_SAMPLE;
                const w = r.change === null ? 0 : (Math.abs(r.change) / maxChange) * 50;
                const tip =
                  r.change === null
                    ? `${r.name}: no responses in ${r.current.n ? 'the 12 months before' : 'the last 12 months'}`
                    : `${r.name}: NPS ${formatNps(r.previous.nps)} → ${formatNps(r.current.nps)} (${pts(r.change)} pts; n ${r.previous.n} → ${r.current.n})`;
                return (
                  <li key={r.name} className={`flex items-center ${low ? 'opacity-60' : ''}`} title={tip}>
                    <Label text={r.name} />
                    <span className="relative flex-1 h-5" tabIndex={0} aria-label={tip}>
                      <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-slate-400" />
                      {r.change !== null && (
                        <span
                          aria-hidden
                          className="absolute top-1 bottom-1 rounded-[2px]"
                          style={{
                            left: r.change >= 0 ? '50%' : `${50 - w}%`,
                            width: `${Math.max(0.6, w)}%`,
                            backgroundColor: r.change >= 0 ? PALETTE.promoter : PALETTE.detractor,
                          }}
                        />
                      )}
                    </span>
                    <span className="w-20 shrink-0 pl-3 text-right tabular-nums">
                      <span className={`text-[13px] font-semibold ${r.change === null ? 'text-slate-400' : r.change >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                        {r.change === null ? 'new' : pts(r.change)}
                      </span>
                      <span className={`block text-[11px] leading-tight ${low ? 'text-amber-800' : 'text-slate-500'}`}>
                        n = {r.current.n}
                        {low ? ' · low' : ''}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[11px] text-slate-500">NPS points, last 12 months minus the 12 months before. Faded rows have fewer than {LOW_SAMPLE} responses.</p>
          </>
        }
        table={
          <DataTable
            head={['Transaction', 'NPS before', 'NPS now', 'Change', 'n before', 'n now']}
            numeric={[1, 2, 3, 4, 5]}
            rows={changeRows.map(r => [
              r.name,
              formatNps(r.previous.nps),
              formatNps(r.current.nps),
              r.change === null ? '—' : pts(r.change),
              r.previous.n,
              r.current.n,
            ])}
          />
        }
      />
    ),
    topics: (
      <ChartCard
        title="What do detractors talk about?"
        meta={`${meta} · ${topics.totalDetractors} detractors`}
        empty={empty || (topics.totalDetractors === 0 ? 'No detractors in this period.' : undefined)}
        summary={topicSummary}
        table={
          <>
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-[12px] border-separate border-spacing-0.5">
                <thead>
                  <tr>
                    <th scope="col" className="text-left font-medium text-slate-600 px-1 pb-1 align-bottom">
                      Transaction
                    </th>
                    {topics.topics.map(t => (
                      <th key={t} scope="col" className="font-medium text-slate-600 px-1 pb-1 align-bottom text-center leading-tight">
                        {t}
                      </th>
                    ))}
                    <th scope="col" className="font-medium text-slate-600 px-1 pb-1 align-bottom text-right">
                      Detractors
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {topics.rows.map(r => (
                    <tr key={r.name}>
                      <th scope="row" className="text-left font-normal text-slate-700 px-1 py-1 leading-snug max-w-[11rem]">
                        {r.name}
                      </th>
                      {r.counts.map((c, i) => (
                        <td
                          key={topics.topics[i]}
                          className="text-center tabular-nums rounded-[3px] h-8 min-w-[3rem]"
                          style={cellStyle(c)}
                          title={`${r.name} · ${topics.topics[i]}: ${c} detractor${c === 1 ? '' : 's'}`}
                        >
                          {c || ''}
                        </td>
                      ))}
                      <td className="text-right tabular-nums font-semibold text-slate-900 px-1">{r.detractors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              Detractors (score 0–6) by transaction and topic. Darker = more detractors. Shows the {topics.rows.length} transactions with
              most detractors and the {topics.topics.length} most common topics.
            </p>
          </>
        }
      />
    ),
  };

  const card = cards[view];
  return (
    <div id="voc-transaction-insights">
      {React.cloneElement(card as React.ReactElement<any>, { tabs: <ViewTabs value={view} onChange={setView} /> })}
    </div>
  );
}
