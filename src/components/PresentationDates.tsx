// Date window for presentation mode: the same period the dashboard uses, changed
// here without leaving the slides. Every slide (and the download) follows it.

import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';

export interface DateRange { start: number; end: number; min: number; max: number }

const DAY = 86400000;
const iso = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const parse = (s: string, endOfDay: boolean) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0).getTime(); };
const short = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function PresentationDates({ range, onChange }: { range: DateRange; onChange: (start: number, end: number) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const { start, end, min, max } = range;
  const latest = new Date(max);
  const presets: { label: string; from: number; to: number }[] = [
    { label: 'Last 4 weeks', from: Math.max(min, max - 28 * DAY), to: max },
    { label: 'Last 3 months', from: Math.max(min, new Date(latest.getFullYear(), latest.getMonth() - 2, 1).getTime()), to: max },
    { label: 'This month', from: Math.max(min, new Date(latest.getFullYear(), latest.getMonth(), 1).getTime()), to: max },
    { label: `Year ${latest.getFullYear()}`, from: Math.max(min, new Date(latest.getFullYear(), 0, 1).getTime()), to: max },
    { label: 'All dates', from: min, to: max },
  ];

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} title="Change the period shown on every slide"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-sm cursor-pointer ${open ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
        <CalendarDays className="w-4 h-4" aria-hidden />
        <span className="hidden lg:inline tabular-nums">{short(start)} – {short(end)}</span>
        <span className="lg:hidden">Dates</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Period" className="absolute right-0 top-full mt-1 w-80 bg-white border border-slate-200 rounded-lg shadow-lg p-3 z-30">
          <div className="flex flex-wrap gap-1.5">
            {presets.map(p => {
              const on = Math.abs(p.from - start) < DAY && Math.abs(p.to - end) < DAY;
              return (
                <button key={p.label} type="button" onClick={() => onChange(p.from, p.to)}
                  className={`px-2.5 py-1 rounded-full border text-xs cursor-pointer ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-600">From
              <input type="date" value={iso(start)} min={iso(min)} max={iso(end)}
                onChange={e => e.target.value && onChange(Math.max(min, parse(e.target.value, false)), end)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900" />
            </label>
            <label className="text-xs text-slate-600">To
              <input type="date" value={iso(end)} min={iso(start)} max={iso(max)}
                onChange={e => e.target.value && onChange(start, Math.min(max, parse(e.target.value, true)))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900" />
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">Every slide and the download use this period. The dashboard keeps it too.</p>
        </div>
      )}
    </div>
  );
}
