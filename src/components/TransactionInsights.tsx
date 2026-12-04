// Second row of the transaction section: what each score is made of, where
// detractors cost the most, what moved in the last 12 months and what detractors
// talk about. Same chart kit, palette and Chart / Table switch as the rest.

import React, { useMemo } from 'react';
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

export default function TransactionInsights({ records }: { records: VoCRecord[] }) {
  const rows = useMemo(() => transactionStats(records).filter(r => r.n > 0), [records]);
  const lift = useMemo(() => detractorLift(records), [records]);
  const change = useMemo(() => transactionChange(records), [records]);
  const topics = useMemo(() => detractorTopics(records), [records]);
  const overall = useMemo(() => npsBreakdown(records), [records]);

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" id="voc-transaction-insights">
      <ChartCard
        className="lg:col-span-7"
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
                            className="h-full flex items-center justify-center text-[10px] font-medium text-white tabular-nums border-l border-white first:border-l-0"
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

      <ChartCard
        className="lg:col-span-5"
        title="Where would fewer detractors lift NPS most?"
        meta={meta}
        empty={empty || (lift.length === 0 ? 'No detractors in this period.' : undefined)}
        summary={liftSummary}
        chart={
          <>
            <ul className="space-y-2.5">
              {lift.map((l, i) => (
                <li key={l.name} className="text-[13px]" title={`${l.detractors} detractors of ${l.n} responses`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-slate-700 line-clamp-2 leading-snug">
                      <span className="text-slate-400 tabular-nums mr-1.5">{i + 1}</span>
                      {l.name}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-slate-900">
                      +{l.lift.toFixed(1)} <span className="font-normal text-slate-500">pts</span>
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100" aria-hidden>
                      <div className="h-full rounded-full" style={{ width: `${(l.lift / maxLift) * 100}%`, backgroundColor: PALETTE.detractor }} />
                    </div>
                    <span className="w-28 shrink-0 text-right text-[11px] text-slate-500 tabular-nums">{l.detractors} detractors</span>
                  </div>
                </li>
              ))}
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

      <ChartCard
        className="lg:col-span-5"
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

      <ChartCard
        className="lg:col-span-7"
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
    </div>
  );
}
