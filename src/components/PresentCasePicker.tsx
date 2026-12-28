import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { VoCRecord } from '../types';
import { NPS_GROUPS, NpsGroup, PresentChoice, caseKey, casePool, groupOf, inDateRange, lastDays } from '../utils/presentCases';
import { formatDay, responseDate } from '../data/metrics';

const GROUP_STYLE: Record<NpsGroup, { dot: string; badge: string; label: string }> = {
  Detractor: { dot: 'bg-[#CC0000]', badge: 'bg-[#CC0000] text-white', label: 'Detractors' },
  Passive: { dot: 'bg-[#FFCC00]', badge: 'bg-[#FFCC00] text-slate-900', label: 'Passives' },
  Promoter: { dot: 'bg-[#7CBE34]', badge: 'bg-[#7CBE34] text-slate-900', label: 'Promoters' },
};

interface Props {
  cases: VoCRecord[];
  choice: PresentChoice;
  onChange: (next: PresentChoice) => void;
  onClose: () => void;
}

/** Side panel: which NPS groups to present, and (optionally) exactly which cases. */
export default function PresentCasePicker({ cases, choice, onChange, onClose }: Props) {
  const [query, setQuery] = useState('');
  const from = choice.from ?? '';
  const to = choice.to ?? '';
  const setFrom = (f: string) => onChange({ ...choice, from: f });
  const setTo = (t: string) => onChange({ ...choice, to: t });
  const dated = useMemo(() => inDateRange(cases, from, to), [cases, from, to]);
  const pool = useMemo(() => casePool(dated, choice.groups), [dated, choice.groups]);
  const counts = useMemo(() => {
    const c: Record<NpsGroup, number> = { Detractor: 0, Passive: 0, Promoter: 0 };
    dated.forEach(r => { c[groupOf(r)] += 1; });
    return c;
  }, [dated]);
  const presets = useMemo(
    () =>
      [
        { label: 'Last 7 days', days: 7 },
        { label: 'Last 30 days', days: 30 },
        { label: 'Last 90 days', days: 90 },
      ].map(p => ({ ...p, range: lastDays(cases, p.days) })),
    [cases],
  );
  const setRange = (f: string, t: string) => onChange({ ...choice, from: f, to: t });
  const ticked = useMemo(() => new Set(choice.picked), [choice.picked]);

  const q = query.trim().toLowerCase();
  const shown = q
    ? pool.filter(r => [r.surveyId, r.customerName, r.comment, r.interaction].some(v => String(v ?? '').toLowerCase().includes(q)))
    : pool;

  const toggleGroup = (g: NpsGroup) => {
    const has = choice.groups.includes(g);
    if (has && choice.groups.length === 1) return; // keep at least one group
    const groups = has ? choice.groups.filter(x => x !== g) : NPS_GROUPS.filter(x => x === g || choice.groups.includes(x));
    onChange({ ...choice, groups });
  };
  const toggleCase = (key: string) =>
    onChange({ ...choice, picked: ticked.has(key) ? choice.picked.filter(k => k !== key) : [...choice.picked, key] });
  const tickShown = () => onChange({ ...choice, picked: Array.from(new Set([...choice.picked, ...shown.map(caseKey)])) });

  return (
    <aside
      aria-label="Cases to present"
      className="absolute right-0 top-14 bottom-10 z-20 w-full sm:w-[420px] bg-white border-l border-slate-200 shadow-xl flex flex-col"
    >
      <div className="px-4 pt-4 pb-3 border-b border-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Cases to present</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {choice.picked.length > 0
                ? `Detail VOC shows the ${choice.picked.length} ticked case${choice.picked.length === 1 ? '' : 's'}.`
                : 'Tick the cases Detail VOC should show.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <fieldset className="mt-3">
          <legend className="text-xs font-medium text-slate-700 mb-1.5">Show</legend>
          <div className="flex flex-wrap gap-1.5">
            {NPS_GROUPS.map(g => {
              const on = choice.groups.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleGroup(g)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium cursor-pointer ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
                >
                  <span aria-hidden className={`w-2 h-2 rounded-full ${GROUP_STYLE[g].dot}`} />
                  {GROUP_STYLE[g].label} {counts[g]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-3">
          <legend className="text-xs font-medium text-slate-700 mb-1.5">Dates <span className="font-normal text-slate-500">· every page except the Summary (last 13 months)</span></legend>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={!from && !to}
              onClick={() => setRange('', '')}
              className={`px-2.5 py-1 rounded-full border text-xs font-medium cursor-pointer ${!from && !to ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
            >
              All dates
            </button>
            {presets.map(p => {
              const on = Boolean(p.range && from === p.range[0] && to === p.range[1]);
              return (
                <button
                  key={p.days}
                  type="button"
                  disabled={!p.range}
                  aria-pressed={on}
                  title={p.range ? `${p.range[0]} to ${p.range[1]} (ends on the newest case)` : undefined}
                  onClick={() => p.range && setRange(p.range[0], p.range[1])}
                  className={`px-2.5 py-1 rounded-full border text-xs font-medium cursor-pointer disabled:opacity-40 ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              From
              <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className="px-2 py-1 border border-slate-300 rounded-md text-xs" />
            </label>
            <label className="flex items-center gap-1.5">
              to
              <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className="px-2 py-1 border border-slate-300 rounded-md text-xs" />
            </label>
          </div>
        </fieldset>

        <div className="mt-3 relative">
          <Search aria-hidden className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Find by Survey ID, name or comment"
            aria-label="Find a case"
            className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900/20"
          />
        </div>
        <div className="mt-2 flex items-center gap-3 text-xs">
          <button type="button" onClick={tickShown} disabled={shown.length === 0} className="font-medium text-slate-700 hover:underline disabled:opacity-40 cursor-pointer">
            Tick {q ? 'found' : 'all'} ({shown.length})
          </button>
          <button type="button" onClick={() => onChange({ ...choice, picked: [] })} disabled={choice.picked.length === 0} className="font-medium text-slate-700 hover:underline disabled:opacity-40 cursor-pointer">
            Clear ticks
          </button>
        </div>
      </div>

      <ul className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {shown.length === 0 && (
          <li className="px-4 py-8 text-sm text-slate-500 text-center">
            {pool.length === 0
              ? from || to
                ? 'No closed cases in these groups between these dates. Choose other dates or All dates.'
                : 'No closed cases in these groups for this period.'
              : 'No case matches your search.'}
          </li>
        )}
        {shown.map(r => {
          const key = caseKey(r);
          const g = groupOf(r);
          const d = responseDate(r);
          return (
            <li key={r.id}>
              <label className="flex gap-3 px-4 py-2.5 hover:bg-slate-50 cursor-pointer">
                <input type="checkbox" checked={ticked.has(key)} onChange={() => toggleCase(key)} className="mt-1 w-4 h-4 accent-slate-900" />
                <span className={`shrink-0 w-7 h-7 rounded-full grid place-items-center text-xs font-bold ${GROUP_STYLE[g].badge}`} title={g}>
                  {r.likelihood}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 truncate">
                    #{r.surveyId || r.id}{r.customerName ? ` · ${r.customerName}` : ''}
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    {d ? formatDay(d) : 'No date'}{r.transactionName ? ` · ${r.transactionName}` : ''}
                    {' · '}
                    <span className={r.status === 'Completed' || (r.status as string) === 'Closed' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {r.status === 'Completed' || (r.status as string) === 'Closed' ? 'Closed' : r.status || 'New'}
                    </span>
                  </span>
                  <span className="text-xs text-slate-500 line-clamp-2">{r.comment || 'No comment provided.'}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
