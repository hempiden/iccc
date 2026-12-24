// A chip naming what customers say ("High duty and tax charges") that shows, on
// hover or keyboard focus, every response behind it: Survey ID (opens Medallia),
// the transaction it was about, and the customer's full comment with the words
// that say it marked.

import { createPortal } from 'react-dom';
import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { getCleanSurveyId, getSurveyUrl } from '../utils/parser';

export interface ThemeChipExample {
  surveyId: string;
  text: string;
}

interface Props {
  phrase: string;
  /** Shown on the chip only when given; the hover box always says how many responses. */
  count?: number;
  examples?: ThemeChipExample[];
  /** Patterns to mark in each comment; without them the phrase's words are marked. */
  cues?: RegExp[];
  /** Survey ID (clean) → transaction name, from the uploaded survey file. */
  transactionOf?: (surveyId: string) => string | undefined;
  chipClass: string;
  countClass?: string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Split text into plain / marked parts: the whole phrase where it appears, else its longer words. */
export function markPhrase(text: string, phrase: string): { text: string; mark: boolean }[] {
  const words = phrase.toLowerCase().split(/\s+/).filter(Boolean);
  if (!text || words.length === 0) return [{ text, mark: false }];
  const stem = (w: string) => escapeRe(w.length > 4 ? w.slice(0, w.length - 1) : w) + '[a-z]*';
  const whole = words.map(stem).join('[\\s\\-]+(?:(?:is|are|was|very|too|so|and)\\s+)?');
  let re = new RegExp(`\\b${whole}`, 'gi');
  if (!re.test(text)) {
    const parts = words.filter(w => w.length >= 3).map(stem);
    if (parts.length === 0) return [{ text, mark: false }];
    re = new RegExp(`\\b(?:${parts.join('|')})`, 'gi');
  }
  re.lastIndex = 0;
  const out: { text: string; mark: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i), mark: false });
    out.push({ text: m[0], mark: true });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), mark: false });
  return out;
}

/** Split text into plain / marked parts where any of the patterns match. */
export function markCues(text: string, cues: RegExp[]): { text: string; mark: boolean }[] {
  const spans: [number, number][] = [];
  for (const cue of cues) {
    const re = new RegExp(cue.source, cue.flags.includes('g') ? cue.flags : `${cue.flags}g`);
    for (const m of text.matchAll(re)) if (m[0]) spans.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  if (spans.length === 0) return [{ text, mark: false }];
  spans.sort((a, b) => a[0] - b[0]);
  const out: { text: string; mark: boolean }[] = [];
  let last = 0;
  for (const [a, b] of spans) {
    if (b <= last) continue;
    const start = Math.max(a, last);
    if (start > last) out.push({ text: text.slice(last, start), mark: false });
    out.push({ text: text.slice(start, b), mark: true });
    last = b;
  }
  if (last < text.length) out.push({ text: text.slice(last), mark: false });
  return out;
}

const ThemeChip: React.FC<Props> = ({ phrase, count, examples = [], cues, transactionOf, chipClass, countClass = '' }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<number>();
  const popId = useId();

  const show = () => {
    window.clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hide = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), 150);
  };

  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    const r = anchor.current.getBoundingClientRect();
    const width = Math.min(420, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const up = window.innerHeight - r.bottom < 300 && r.top > window.innerHeight - r.bottom;
    setPos({ left, top: up ? r.top - 6 : r.bottom + 6, up });
  }, [open]);

  return (
    <span className="relative inline-flex" onMouseEnter={show} onMouseLeave={hide}>
      <span
        ref={anchor}
        tabIndex={0}
        aria-describedby={open ? popId : undefined}
        onFocus={show}
        onBlur={hide}
        onKeyDown={e => e.key === 'Escape' && setOpen(false)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold cursor-help focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900 ${chipClass}`}
      >
        {phrase}
        {count !== undefined && <span className={`tabular-nums font-bold ${countClass}`}>{count}</span>}
      </span>
      {open && pos && examples.length > 0 && createPortal(
        <div
          id={popId}
          role="tooltip"
          onMouseEnter={show}
          onMouseLeave={hide}
          style={{ position: 'fixed', left: pos.left, top: pos.top, width: Math.min(420, window.innerWidth - 16), transform: pos.up ? 'translateY(-100%)' : undefined }}
          className="z-[100] rounded-lg border border-slate-200 bg-white shadow-xl text-left"
        >
          <div className="px-3 py-2 border-b border-slate-100 text-xs text-slate-600">
            <span className="font-bold text-slate-900">{phrase}</span> · {examples.length} {examples.length === 1 ? 'response' : 'responses'}
          </div>
          <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {examples.map(ex => {
              const id = getCleanSurveyId(ex.surveyId);
              const tx = transactionOf?.(id);
              return (
                <li key={ex.surveyId} className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <a
                      href={getSurveyUrl(ex.surveyId)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-mono font-semibold text-slate-700 hover:text-slate-950 hover:underline"
                      title="Open this survey in Medallia"
                    >
                      {id}
                      <ExternalLink className="w-3 h-3" aria-hidden />
                    </a>
                    {tx && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">{tx}</span>}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-800 whitespace-pre-line">
                    {(cues?.length ? markCues(ex.text, cues) : markPhrase(ex.text, phrase)).map((part, i) =>
                      part.mark ? (
                        <mark key={i} className="bg-amber-100 text-slate-900 rounded-sm px-0.5 font-semibold">
                          {part.text}
                        </mark>
                      ) : (
                        <React.Fragment key={i}>{part.text}</React.Fragment>
                      ),
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>,
        // Outside any zoomed slide, and inside the full-screen element when presenting.
        (document.fullscreenElement as HTMLElement | null) ?? document.body,
      )}
    </span>
  );
};

export default ThemeChip;
