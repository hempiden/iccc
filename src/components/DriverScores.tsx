// "Key driver scores": one card per driver group (People, Digitalization,
// Pickup and delivery …), laid out like Medallia's "3. Additional Drivers
// scores". Each row shows the share of 0–6 / 7–8 / 9–10 answers as one bar,
// the average score, and the three shares as links that list the responses.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { VoCRecord } from '../types';
import { driverGroupStats, driverResponses, type DriverRow } from '../data/drivers';
import { dataPeriod, formatPeriod, LOW_SAMPLE } from '../data/metrics';
import { ChartCard, DataTable, Legend, LowSample, PALETTE } from './charts/ChartKit';
import { getCleanSurveyId } from '../utils/parser';
import { routePath } from '../utils/routes';

type Band = 'low' | 'mid' | 'high';

const BANDS: { band: Band; key: 'lowPct' | 'midPct' | 'highPct'; label: string; color: string; text: string }[] = [
  { band: 'low', key: 'lowPct', label: '0–6', color: PALETTE.detractor, text: '#fff' },
  { band: 'mid', key: 'midPct', label: '7–8', color: PALETTE.passive, text: '#0f172a' },
  { band: 'high', key: 'highPct', label: '9–10', color: PALETTE.promoter, text: '#0f172a' },
];

const pct1 = (v: number) => v.toFixed(1);
const count = (r: DriverRow, b: Band) => Math.round((r[BANDS.find(x => x.band === b)!.key] / 100) * r.n);

interface Pick {
  driver: string;
  band: Band | 'all';
}

function DriverBar({ row }: { row: DriverRow }) {
  return (
    <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden>
      {BANDS.map(b =>
        row[b.key] > 0 ? (
          <div
            key={b.band}
            className="h-full border-r border-white last:border-r-0"
            style={{ width: `${row[b.key]}%`, backgroundColor: b.color, minWidth: 4 }}
          />
        ) : null,
      )}
    </div>
  );
}

function DriverRows({ sections, onPick }: { sections: { label: string; rows: DriverRow[] }[]; onPick: (p: Pick) => void }) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full min-w-[560px] text-[13px] border-collapse">
        <thead>
          <tr className="text-xs text-slate-500">
            <th scope="col" className="py-1.5 pr-3 text-left font-medium">Driver</th>
            <th scope="col" className="py-1.5 px-2 text-left font-medium w-[34%]">
              <span className="sr-only">Share of answers</span>
            </th>
            <th scope="col" className="py-1.5 px-2 text-right font-semibold text-slate-700 bg-slate-50 rounded-t-md">Average</th>
            {BANDS.map(b => (
              <th key={b.band} scope="col" className="py-1.5 px-2 text-right font-medium">
                {b.label} %
              </th>
            ))}
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">n</th>
          </tr>
        </thead>
        {sections.map(s => (
          <tbody key={s.label}>
            {sections.length > 1 && (
              <tr>
                <th colSpan={7} scope="rowgroup" className="pt-3 pb-1 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {s.label}
                </th>
              </tr>
            )}
            {s.rows.map(r => (
              <tr key={r.name} className="border-t border-slate-100">
                <th scope="row" className="py-2 pr-3 text-left font-normal text-slate-800 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onPick({ driver: r.name, band: 'all' })}
                    className="text-left hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded"
                    title={`Read all ${r.n} answers for ${r.name}`}
                  >
                    {r.name}
                  </button>
                </th>
                <td className="py-2 px-2">
                  <DriverBar row={r} />
                </td>
                <td className="py-2 px-2 text-right font-semibold tabular-nums text-slate-900 bg-slate-50">
                  {r.average === null ? '—' : r.average.toFixed(1)}
                </td>
                {BANDS.map(b => {
                  const n = count(r, b.band);
                  return (
                    <td key={b.band} className="py-2 px-2 text-right tabular-nums">
                      {n > 0 ? (
                        <button
                          type="button"
                          onClick={() => onPick({ driver: r.name, band: b.band })}
                          className="text-blue-700 hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded"
                          aria-label={`${r.name}: ${pct1(r[b.key])}% scored ${b.label} (${n} response${n === 1 ? '' : 's'}). Show them`}
                        >
                          {pct1(r[b.key])}
                        </button>
                      ) : (
                        <span className="text-slate-400">0.0</span>
                      )}
                    </td>
                  );
                })}
                <td className="py-2 pl-2 text-right tabular-nums text-slate-500 whitespace-nowrap">
                  {r.n} <LowSample n={r.n} />
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function ResponsesDialog({ records, pick, onClose }: { records: VoCRecord[]; pick: Pick; onClose: () => void }) {
  const list = useMemo(() => driverResponses(records, pick.driver, pick.band), [records, pick]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const bandLabel = pick.band === 'all' ? 'all scores' : `scores ${BANDS.find(b => b.band === pick.band)!.label}`;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('keydown', esc);
      prev?.focus?.();
    };
  }, [onClose]);

  const tone = (v: number) => (v <= 6 ? BANDS[0] : v <= 8 ? BANDS[1] : BANDS[2]);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-3 sm:p-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="driver-dialog-title" className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3 id="driver-dialog-title" className="text-[15px] font-semibold text-slate-900">
              {pick.driver}: {bandLabel}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {list.length} response{list.length === 1 ? '' : 's'}, lowest score first
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>
        <ul className="flex-1 min-h-0 divide-y divide-slate-100 overflow-y-auto px-5">
          {list.map(r => {
            const v = r.drivers![pick.driver];
            const t = tone(v);
            const sid = getCleanSurveyId(r.surveyId || r.id);
            return (
              <li key={r.id} className="flex gap-3 py-3">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums"
                  style={{ backgroundColor: t.color, color: t.text }}
                  aria-label={`Score ${v}`}
                >
                  {v}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <a
                      href={routePath({ page: 'survey', surveyId: sid, row: r.id })}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open the VOC detail page in a new tab"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                    >
                      #{sid}
                      <ExternalLink className="h-3 w-3" aria-hidden />
                      <span className="sr-only">(opens the VOC detail page in a new tab)</span>
                    </a>
                    {r.customerName && <span className="text-slate-700">{r.customerName}</span>}
                    {r.transactionName && <span>· {r.transactionName}</span>}
                    {r.responseDate && <span>· {r.responseDate}</span>}
                    <span>· NPS score {r.likelihood}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">
                    {r.comment?.trim() ? r.comment : <span className="text-slate-400">No comment written</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default function DriverScores({ records }: { records: VoCRecord[] }) {
  const groups = useMemo(() => driverGroupStats(records), [records]);
  const [pick, setPick] = useState<Pick | null>(null);
  const closeDialog = useCallback(() => setPick(null), []);
  const period = formatPeriod(dataPeriod(records));
  const shown = groups.filter(g => g.sections.length > 0);
  const missing = groups.filter(g => g.sections.length === 0).map(g => g.group.title);

  if (shown.length === 0) {
    return (
      <ChartCard
        title="Key driver scores"
        meta={period}
        empty="No driver scores in this data yet. Upload the full Medallia export with the driver columns (for example Agent knowledge, Website or Courier waiting time)."
      />
    );
  }

  return (
    <section aria-labelledby="driver-scores-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="driver-scores-title" className="text-base font-semibold text-slate-900">
            Key driver scores
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Optional 0–10 questions on the survey. Each response counts once. Select a percentage to read those answers.
          </p>
        </div>
        <Legend
          items={[
            { color: PALETTE.detractor, label: '0–6' },
            { color: PALETTE.passive, label: '7–8' },
            { color: PALETTE.promoter, label: '9–10' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {shown.map(g => {
          const rows = g.sections.flatMap(s => s.rows);
          const solid = rows.filter(r => r.n >= LOW_SAMPLE && r.average !== null).sort((a, b) => a.average! - b.average!);
          const summary =
            solid.length >= 2
              ? `Lowest: ${solid[0].name} (${solid[0].average!.toFixed(1)}). Highest: ${solid[solid.length - 1].name} (${solid[
                  solid.length - 1
                ].average!.toFixed(1)}).`
              : undefined;
          return (
            <React.Fragment key={g.group.id}>
            <ChartCard
              className={g.group.id === 'pud' ? 'xl:col-span-2' : ''}
              title={`${g.group.title} drivers`}
              meta={`${period} · ${g.answered} response${g.answered === 1 ? '' : 's'} answered`}
              summary={summary}
              chart={<DriverRows sections={g.sections} onPick={setPick} />}
              table={
                <DataTable
                  head={['Driver', 'Average', '0–6 %', '7–8 %', '9–10 %', 'Responses']}
                  numeric={[1, 2, 3, 4, 5]}
                  rows={rows.map(r => [
                    r.name,
                    r.average === null ? '—' : r.average.toFixed(1),
                    pct1(r.lowPct),
                    pct1(r.midPct),
                    pct1(r.highPct),
                    r.n,
                  ])}
                />
              }
            />
            </React.Fragment>
          );
        })}
      </div>

      {missing.length > 0 && <p className="text-xs text-slate-500">No answers yet in this period for: {missing.join(', ')}.</p>}

      {pick && <ResponsesDialog records={records} pick={pick} onClose={closeDialog} />}
    </section>
  );
}
