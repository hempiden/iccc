import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import type { VoCRecord } from '../types';
import { FACILITY_CHIPS, FACILITY_OTHER, facilityOf } from '../utils/parser';
import { NPS_GROUPS, NpsGroup, NO_SLIDE_FILTER, SlideFilter, groupOf, lastDays, sliceRecords } from '../utils/presentCases';

const GROUP_STYLE: Record<NpsGroup, { dot: string; label: string }> = {
  Detractor: { dot: 'bg-[#CC0000]', label: 'Detractors' },
  Passive: { dot: 'bg-[#FFCC00]', label: 'Passives' },
  Promoter: { dot: 'bg-[#7CBE34]', label: 'Promoters' },
};

const chip = (on: boolean) =>
  `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
    on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
  }`;

interface Props {
  records: VoCRecord[];
  value: SlideFilter;
  onChange: (next: SlideFilter) => void;
}

/** Facility, date and NPS category slicers for the "NPS by facility" slide. */
export default function FacilitySlicer({ records, value, onChange }: Props) {
  const facilities = useMemo(() => {
    const seen = new Set(records.map(facilityOf));
    return [...FACILITY_CHIPS.filter(f => seen.has(f)), ...(seen.has(FACILITY_OTHER) ? [FACILITY_OTHER] : [])];
  }, [records]);
  const presets = useMemo(
    () => [7, 30, 90].map(days => ({ label: `Last ${days} days`, range: lastDays(records, days) })),
    [records],
  );
  // Counts next to each category follow the other two slicers.
  const counts = useMemo(() => {
    const c: Record<NpsGroup, number> = { Detractor: 0, Passive: 0, Promoter: 0 };
    sliceRecords(records, { ...value, groups: [] }).forEach(r => { c[groupOf(r)] += 1; });
    return c;
  }, [records, value]);

  const set = (patch: Partial<SlideFilter>) => onChange({ ...value, ...patch });
  const toggleGroup = (g: NpsGroup) =>
    set({ groups: value.groups.includes(g) ? value.groups.filter(x => x !== g) : NPS_GROUPS.filter(x => x === g || value.groups.includes(x)) });
  const anyDate = !value.from && !value.to;
  const active = value.facility !== 'All' || !anyDate || value.groups.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 mb-3">
      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="sr-only">Facility</legend>
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-1" aria-hidden>Facility</span>
        {['All', ...facilities].map(f => (
          <button key={f} type="button" aria-pressed={value.facility === f} onClick={() => set({ facility: f })} className={chip(value.facility === f)}>
            {f}
          </button>
        ))}
      </fieldset>

      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="sr-only">Answered</legend>
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-1" aria-hidden>Date</span>
        <button type="button" aria-pressed={anyDate} onClick={() => set({ from: '', to: '' })} className={chip(anyDate)}>All dates</button>
        {presets.map(p =>
          p.range ? (
            <button
              key={p.label}
              type="button"
              aria-pressed={value.from === p.range[0] && value.to === p.range[1]}
              title="Counted back from the newest response"
              onClick={() => set({ from: p.range![0], to: p.range![1] })}
              className={chip(value.from === p.range[0] && value.to === p.range[1])}
            >
              {p.label}
            </button>
          ) : null,
        )}
        <label className="inline-flex items-center gap-1 text-xs text-slate-600">
          <span className="sr-only">From</span>
          <input type="date" value={value.from} max={value.to || undefined} onChange={e => set({ from: e.target.value })}
            className="border border-slate-200 rounded-md px-1.5 py-0.5 text-xs" />
        </label>
        <span className="text-xs text-slate-400" aria-hidden>to</span>
        <label className="inline-flex items-center gap-1 text-xs text-slate-600">
          <span className="sr-only">To</span>
          <input type="date" value={value.to} min={value.from || undefined} onChange={e => set({ to: e.target.value })}
            className="border border-slate-200 rounded-md px-1.5 py-0.5 text-xs" />
        </label>
      </fieldset>

      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="sr-only">NPS category</legend>
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-1" aria-hidden>NPS category</span>
        {NPS_GROUPS.map(g => {
          const on = value.groups.includes(g);
          return (
            <button key={g} type="button" aria-pressed={on} onClick={() => toggleGroup(g)} className={chip(on)}>
              <span className={`w-2 h-2 rounded-full ${GROUP_STYLE[g].dot}`} aria-hidden />
              {GROUP_STYLE[g].label}
              <span className={on ? 'text-slate-300' : 'text-slate-400'}>{counts[g]}</span>
            </button>
          );
        })}
      </fieldset>

      <p className="basis-full text-[11px] text-slate-500 -mt-1">
        Facility and NPS category narrow the cases below. The charts always show every response at all three facilities{' '}
        (the dates above, or the last 12 weeks), with last year's count for the same week.
      </p>

      {active && (
        <button type="button" onClick={() => onChange(NO_SLIDE_FILTER)}
          className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer">
          <X className="w-3.5 h-3.5" aria-hidden /> Clear filters
        </button>
      )}
    </div>
  );
}
