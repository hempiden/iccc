import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Maximize2, Minimize2, Link2, Check, ListChecks, Download } from 'lucide-react';
import { VoCRecord, ActionOwner } from '../types';
import ExecutiveOverview from './ExecutiveOverview';
import NpsByTransaction from './NpsByTransaction';
import DriverScores from './DriverScores';
import PowerBiMirror from './PowerBiMirror';
import { TextAnalyticsDashboard } from './TextAnalyticsDashboard';
import VocMatrixSlide from './VocMatrixSlide';
import FitToScreen from './FitToScreen';
import PresentCasePicker from './PresentCasePicker';
import FacilitySlicer from './FacilitySlicer';
import { getUserPresentationKey } from '../data/storageKeys';
import type { IcccSlideInput } from '../utils/textAnalyticsPptx';
import { exportFailedMessage } from '../utils/pptxFile';
import { NO_SLIDE_FILTER, PresentChoice, SlideFilter, inDateRange, lastMonths, presentedCases, readChoice, sliceRecords } from '../utils/presentCases';

interface PresentationModeProps {
  /** The responses the dashboard is showing (same period and channel filters). */
  records: VoCRecord[];
  allRecords?: VoCRecord[];
  userId: string;
  currentUser?: ActionOwner | null;
  onClose: () => void;
  /** Start the PowerPoint download as soon as the slides are ready (from the dashboard's Export menu). */
  autoDownload?: boolean;
}

type Slide =
  | { kind: 'summary' | 'transactions' | 'drivers' | 'facility' | 'topics'; title: string }
  | { kind: 'case'; title: string; record: VoCRecord; caseNumber: number; caseCount: number };

const shortDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const isClosed = (r: VoCRecord) => r.status === 'Completed' || (r.status as string) === 'Closed';

/**
 * Full-screen slide show of the dashboard. Every slide is the live chart, not a picture,
 * so pointing at a bar or a phrase still shows its numbers.
 */
export default function PresentationMode({ records, allRecords, userId, currentUser, onClose, autoDownload = false}: PresentationModeProps) {
  const closed = useMemo(() => records.filter(isClosed), [records]);
  // Which NPS groups and cases to present, remembered on this computer for this user.
  const choiceKey = getUserPresentationKey(userId);
  const [choice, setChoice] = useState<PresentChoice>(() => readChoice(localStorage.getItem(choiceKey)));
  const changeChoice = (next: PresentChoice) => {
    setChoice(next);
    try { localStorage.setItem(choiceKey, JSON.stringify(next)); } catch { /* storage full: keep for this visit */ }
  };
  const [showPicker, setShowPicker] = useState(false);
  const cases = useMemo(() => presentedCases(closed, choice), [closed, choice]);
  // ONE date filter (in the Cases panel) for every page except the Summary, which always shows the last 13 months.
  const from = choice.from ?? '';
  const to = choice.to ?? '';
  const datesChosen = Boolean(from || to);
  const pageRecords = useMemo(() => inDateRange(records, from, to), [records, from, to]);
  const summaryRecords = useMemo(() => lastMonths(records, 13), [records]);

  const slides = useMemo<Slide[]>(() => {
    const list: Slide[] = [
      { kind: 'summary', title: 'Summary' },
      { kind: 'transactions', title: 'NPS by transaction' },
      { kind: 'drivers', title: 'NPS by key driver' },
      { kind: 'facility', title: 'NPS by facility' },
      { kind: 'topics', title: 'Top and bottom topics' },
    ];
    cases.forEach((record, i) =>
      list.push({ kind: 'case', title: 'Detail VOC', record, caseNumber: i + 1, caseCount: cases.length }),
    );
    if (cases.length === 0) list.push({ kind: 'case', title: 'Detail VOC', record: null as unknown as VoCRecord, caseNumber: 0, caseCount: 0 });
    return list;
  }, [cases]);

  // Slicers on the "NPS by facility" slide (ticked cases when any, else every response).
  const [slideFilter, setSlideFilter] = useState<SlideFilter>(NO_SLIDE_FILTER);
  const facilityBase = useMemo(() => (cases.length ? inDateRange(cases, from, to) : pageRecords), [cases, pageRecords, from, to]);
  const facilityRecords = useMemo(() => sliceRecords(facilityBase, { ...slideFilter, from: '', to: '' }), [facilityBase, slideFilter]);

  const [index, setIndex] = useState(0);
  const last = slides.length - 1;
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(last, i))), [last]);
  // Fewer cases chosen: stay inside the shorter slide list.
  useEffect(() => { setIndex(i => Math.min(i, last)); }, [last]);
  const slide = slides[Math.min(index, last)];

  // "View details" in the survey list opens that survey's case slide when it has one.
  const openCase = useCallback((r: VoCRecord) => {
    const i = slides.findIndex(s => s.kind === 'case' && s.record?.id === r.id);
    if (i >= 0) setIndex(i);
  }, [slides]);

  const [showMenu, setShowMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  // The address bar shows /present (with the dashboard's filters); colleagues open it signed in.
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
  };
  const [isFull, setIsFull] = useState(false);

  // PowerPoint download: the same pages as on screen, ticked cases only.
  const topicsRef = useRef<IcccSlideInput | null>(null);
  const [topicsSeen, setTopicsSeen] = useState(false);
  const onTopics = useCallback((t: IcccSlideInput) => { topicsRef.current = t; setTopicsSeen(true); }, []);
  const [downloading, setDownloading] = useState(false);
  const download = useCallback(async () => {
    setDownloading(true);
    try {
      const { exportPresentationDeck } = await import('../utils/presentationDeck');
      await exportPresentationDeck({
        records: pageRecords,
        summaryRecords,
        weeks: datesChosen ? 53 : 12,
        allRecords,
        cases,
        topics: topicsRef.current,
        currentUser,
        summaryOptions: { trendInterval: 'monthly', showLastYear: true },
      });
    } catch (err) {
      console.error('Presentation download failed:', err);
      alert(exportFailedMessage(err));
    } finally {
      setDownloading(false);
    }
  }, [pageRecords, summaryRecords, datesChosen, allRecords, cases, currentUser]);
  // Opened from the Export menu: wait for the topics figures (at most 8 s), then download once.
  const autoDone = useRef(false);
  useEffect(() => {
    if (!autoDownload || autoDone.current) return;
    const go = () => { if (!autoDone.current) { autoDone.current = true; void download(); } };
    if (topicsSeen) { const t = window.setTimeout(go, 1500); return () => window.clearTimeout(t); }
    const t = window.setTimeout(go, 8000);
    return () => window.clearTimeout(t);
  }, [autoDownload, topicsSeen, download]);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Keyboard: arrows / Page keys / space move, Home/End jump, Esc leaves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === 'Escape' && showPicker) { setShowPicker(false); rootRef.current?.focus(); return; }
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      // A comments box is open over the slide: leave its keys alone.
      if (document.querySelector('[data-voc-modal]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(index + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(index - 1); }
      else if (e.key === 'Home') { e.preventDefault(); go(0); }
      else if (e.key === 'End') { e.preventDefault(); go(last); }
      else if (e.key === 'Escape') {
        if (showMenu) setShowMenu(false);
        else if (showPicker) setShowPicker(false);
        else if (!document.fullscreenElement) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, last, go, onClose, showMenu, showPicker]);

  // Keep the page behind still while presenting.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    rootRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const onFs = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  // Jump menu: the five overview slides, then the first case.
  const menu = slides
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.kind !== 'case' || s.caseNumber <= 1);

  const subtitle =
    slide.kind === 'case'
      ? slide.caseCount > 0 ? `Case ${slide.caseNumber} of ${slide.caseCount}` : 'No cases chosen'
      : slide.kind === 'summary'
        ? `last 13 months · ${summaryRecords.length} responses`
        : `${datesChosen ? `${from ? shortDay(from) : 'start'} – ${to ? shortDay(to) : 'latest'}` : 'all dates'} · ${pageRecords.length} response${pageRecords.length === 1 ? '' : 's'}`;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Presentation mode"
      className="fixed inset-0 z-[90] bg-slate-100 flex flex-col outline-none"
    >
      {/* Top bar */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 flex items-center gap-3 px-4 sm:px-6">
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => setShowMenu(v => !v)}
            aria-expanded={showMenu}
            aria-haspopup="menu"
            className="flex items-center gap-2 min-w-0 rounded-md px-2 py-1 hover:bg-slate-50 cursor-pointer"
          >
            <span aria-hidden className="w-1.5 h-6 rounded-full bg-[#CC0000] shrink-0" />
            <span className="text-base font-semibold text-slate-900 truncate">{slide.title}</span>
            <span className="text-sm text-slate-500 truncate hidden sm:inline">· {subtitle}</span>
          </button>
          {showMenu && (
            <div role="menu" className="absolute left-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-10">
              {menu.map(({ s, i }) => {
                const active = s.kind === 'case' ? slide.kind === 'case' : i === index;
                return (
                  <button
                    key={i}
                    type="button"
                    role="menuitem"
                    onClick={() => { go(i); setShowMenu(false); }}
                    className={`w-full text-left px-3 py-2 text-sm cursor-pointer ${active ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-700 hover:bg-slate-50'}`}
                  >
                    {s.title}
                    {s.kind === 'case' && s.caseCount > 0 && <span className="text-slate-500 font-normal"> · {s.caseCount} cases</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-sm text-slate-500 tabular-nums mr-2" aria-live="polite">
            {Math.min(index, last) + 1} / {slides.length}
          </span>
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous slide"
            className="p-2 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => go(index + 1)} disabled={index === last} aria-label="Next slide"
            className="p-2 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
            <ChevronRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setShowPicker(v => !v)} aria-expanded={showPicker}
            title="Choose the dates for every page and the cases to present"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-sm cursor-pointer ${showPicker ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            <ListChecks className="w-4 h-4" aria-hidden />
            <span className="hidden md:inline">Dates &amp; cases ({cases.length})</span>
          </button>
          <button type="button" onClick={download} disabled={downloading}
            title={`Download these slides as PowerPoint (${5 + cases.length} slides)`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
            <Download className="w-4 h-4" aria-hidden />
            <span className="hidden md:inline">{downloading ? 'Preparing…' : 'Download slides'}</span>
          </button>
          <button type="button" onClick={copyLink} aria-label="Copy link to this presentation" title="Copy link to this presentation"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
            {copied ? <Check className="w-4 h-4 text-[#2E7D32]" aria-hidden /> : <Link2 className="w-4 h-4" aria-hidden />}
            <span className="hidden md:inline">{copied ? 'Link copied' : 'Copy link'}</span>
          </button>
          <button type="button" onClick={toggleFull} aria-label={isFull ? 'Leave full screen' : 'Full screen'}
            className="p-2 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer hidden sm:inline-flex">
            {isFull ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onClose}
            className="ml-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" aria-hidden />
            Exit
          </button>
        </div>
      </header>

      {/* Topics figures for the download, worked out off screen. */}
      <div hidden aria-hidden>
        <TextAnalyticsDashboard userId={userId} vocRecords={pageRecords} slideOnly onIcccSlideData={onTopics} />
      </div>

      {/* Slide */}
      <div ref={bodyRef} className="flex-1 min-h-0 p-3 sm:p-4">
        {slide.kind === 'facility' ? (
          // Charts on top, the survey list scrolls inside the screen below them.
          <div className="h-full max-w-[1600px] mx-auto flex flex-col">
            <FacilitySlicer records={facilityBase} value={slideFilter} onChange={setSlideFilter} />
            <div className="flex-1 min-h-0">
              <PowerBiMirror
                records={pageRecords}
                listRecords={facilityRecords}
                chartWeeks={datesChosen ? 53 : 12}
                compareRecords={allRecords ?? records}
                currentUser={currentUser}
                onSelectRecord={openCase}
                fillHeight
              />
            </div>
          </div>
        ) : slide.kind === 'drivers' ? (
          // Many driver tables: normal text size, scroll down the page instead of shrinking.
          <div className="h-full overflow-y-auto">
            <div className="max-w-[1400px] mx-auto"><DriverScores records={pageRecords} /></div>
          </div>
        ) : (
        <FitToScreen key={index} scroll={slide.kind === 'topics'}>
          {slide.kind === 'summary' && (
            <ExecutiveOverview records={summaryRecords} allRecords={allRecords} historyRecords={records} currentUser={currentUser} section="trends" presenting />
          )}
          {slide.kind === 'transactions' && <NpsByTransaction records={pageRecords} history={records} />}

          {slide.kind === 'topics' && <TextAnalyticsDashboard userId={userId} vocRecords={pageRecords} slideOnly />}
          {slide.kind === 'case' && (
            slide.caseCount > 0 ? (
              <VocMatrixSlide key={slide.record.id} record={slide.record} />
            ) : (
              <p className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-600">
                No cases ticked yet. Use Cases at the top to tick the cases to present.
              </p>
            )
          )}
        </FitToScreen>
        )}
      </div>

      {showPicker && (
        <PresentCasePicker cases={closed} choice={choice} onChange={changeChoice} onClose={() => { setShowPicker(false); rootRef.current?.focus(); }} />
      )}

      {/* Progress dots for the overview slides + case progress */}
      <footer className="h-10 shrink-0 bg-white border-t border-slate-200 flex items-center justify-center gap-2 px-4">
        {menu.map(({ s, i }) => {
          const active = s.kind === 'case' ? slide.kind === 'case' : i === index;
          return (
            <button key={i} type="button" onClick={() => go(i)} aria-label={`Go to ${s.title}`} aria-current={active ? 'step' : undefined}
              className={`h-2 rounded-full transition-all cursor-pointer ${active ? 'w-6 bg-[#CC0000]' : 'w-2 bg-slate-300 hover:bg-slate-400'}`} />
          );
        })}
        <span className="ml-3 text-xs text-slate-500 hidden sm:inline">← → to move · Esc to exit</span>
      </footer>
    </div>
  );
}
