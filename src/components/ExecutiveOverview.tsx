import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Presentation } from 'lucide-react';
import { VoCRecord, ActionOwner } from '../types';
import { exportExecutiveSummarySlideToPowerPoint, exportVoCToPowerPoint, exportTransactionAnalyticsSlideToPowerPoint } from '../utils/pptxExport';
import { exportFailedMessage } from '../utils/pptxFile';
import TransactionOverview from './TransactionOverview';
import TransactionInsights from './TransactionInsights';
import NpsByTransaction from './NpsByTransaction';
import DriverScores from './DriverScores';
import {
  average,
  dataPeriod,
  formatDay,
  formatNps,
  formatPeriod,
  npsBreakdown,
  periodComparison,
  TrendInterval,
  trendBuckets,
  LOW_SAMPLE,
} from '../data/metrics';
import { KpiTile, changeTone } from './charts/ChartKit';
import { NpsGaugeCard, NpsTrendCard } from './charts/ClassicNpsCards';

interface ExecutiveOverviewProps {
  records: VoCRecord[];
  allRecords?: VoCRecord[];
  /** The same filters as records over every date: last-year comparisons read it, so they stay complete. */
  historyRecords?: VoCRecord[];
  currentUser?: ActionOwner | null;
  onSelectTransactionFilter?: (transactionName: string | null) => void;
  selectedTransactionFilter?: string | null;
  /** Which section is shown; given by the page address so a link opens the same section. */
  section?: Section;
  onSectionChange?: (section: Section) => void;
  /** Presentation mode: hide the heading row (title, download menu, section switcher). */
  presenting?: boolean;
  /** Download the presentation-mode deck (same pages as presentation mode, ticked cases only). */
  onDownloadPresentation?: () => void;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export type Section = 'all' | 'trends' | 'transactions' | 'drivers';

export default function ExecutiveOverview({
  records,
  allRecords,
  historyRecords,
  currentUser,
  onSelectTransactionFilter,
  selectedTransactionFilter,
  section: sectionProp,
  onSectionChange,
  presenting = false,
  onDownloadPresentation,
}: ExecutiveOverviewProps) {
  const [ownSection, setOwnSection] = useState<Section>(sectionProp ?? 'all');
  const section = sectionProp ?? ownSection;
  const setSection = (s: Section) => {
    setOwnSection(s);
    onSectionChange?.(s);
  };
  const [interval, setTrendInterval] = useState<TrendInterval>('monthly');
  const [compareLastYear, setCompareLastYear] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) setShowExportMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setShowExportMenu(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, []);

  const total = records.length;
  const period = useMemo(() => dataPeriod(records), [records]);
  const comparison = useMemo(() => periodComparison(records, historyRecords), [records, historyRecords]);
  const overall = useMemo(() => npsBreakdown(records), [records]);
  const avgRecommend = useMemo(() => average(records.map(r => r.likelihood)), [records]);
  const easeValues = useMemo(() => records.map(r => r.easeOfUse).filter((v): v is number => typeof v === 'number'), [records]);
  const avgEase = useMemo(() => average(easeValues), [easeValues]);
  const trend = useMemo(() => trendBuckets(records, interval, historyRecords), [records, interval, historyRecords]);

  const handleExportPPT = async (mode: 'summary' | 'transactions' | 'full') => {
    if (total === 0) return;
    setIsExporting(true);
    try {
      const opts = { trendInterval: interval, showLastYear: compareLastYear && Boolean(comparison?.hasLastYear) };
      if (mode === 'summary') await exportExecutiveSummarySlideToPowerPoint(records, undefined, currentUser, opts);
      else if (mode === 'transactions') await exportTransactionAnalyticsSlideToPowerPoint(records, undefined, currentUser);
      else if (onDownloadPresentation) onDownloadPresentation();
      else await exportVoCToPowerPoint(records, undefined, currentUser, opts);
    } catch (err) {
      console.error('PPT export error:', err);
      alert(exportFailedMessage(err));
    } finally {
      setIsExporting(false);
      setShowExportMenu(false);
    }
  };

  if (total === 0) return null;

  const monthName = comparison ? MONTH_NAMES[comparison.month] : '';
  const vsLastYear = (change: number | null, unit: 'pct' | 'pts') => {
    if (!comparison?.hasLastYear) return 'No last-year data to compare';
    if (change === null) return 'No responses last year in the same days';
    const sign = change > 0 ? '+' : change < 0 ? '−' : '';
    const abs = Math.abs(change);
    return unit === 'pct'
      ? `${sign}${abs}% vs same days last year`
      : `${sign}${abs.toFixed(1)} pts vs same days last year`;
  };

  const sections: { id: Section; label: string }[] = [
    { id: 'all', label: 'Overview' },
    { id: 'trends', label: 'Trends' },
    { id: 'transactions', label: 'By transaction' },
    { id: 'drivers', label: 'Key drivers' },
  ];

  const trendSummary = (() => {
    const withData = trend.filter(b => b.n > 0);
    if (withData.length < 2) return undefined;
    const first = withData[0];
    const last = withData[withData.length - 1];
    return `NPS went from ${formatNps(first.nps)} in ${first.fullLabel} to ${formatNps(last.nps)} in ${last.fullLabel}.`;
  })();

  return (
    <div className="w-full space-y-5 print:hidden" id="voc-executive-kpi-dashboard">
      {/* Heading row */}
      {!presenting && (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">Customer feedback overview</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {formatPeriod(period)} · {total} response{total === 1 ? '' : 's'}
            {comparison && <> · latest response {formatDay(comparison.asOf)}</>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Show section" className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {sections.map(s => (
              <button
                key={s.id}
                type="button"
                
                aria-pressed={section === s.id}
                onClick={() => setSection(s.id)}
                className={`px-3 py-1.5 rounded-md text-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  section === s.id ? 'bg-white text-slate-900 font-medium shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setShowExportMenu(v => !v)}
              disabled={isExporting}
              aria-haspopup="menu"
              aria-expanded={showExportMenu}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <Presentation className="w-4 h-4" aria-hidden />
              {isExporting ? 'Exporting…' : 'Export to PowerPoint'}
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" aria-hidden />
            </button>
            {showExportMenu && (
              <div role="menu" className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-50">
                {[
                  { mode: 'summary' as const, title: 'Summary slide', note: 'Key figures and the NPS trend on one slide' },
                  { mode: 'transactions' as const, title: 'Transactions slide', note: 'NPS and responses by transaction' },
                  onDownloadPresentation
                    ? { mode: 'full' as const, title: 'Presentation deck', note: 'The presentation mode pages, with the cases you ticked' }
                    : { mode: 'full' as const, title: 'Full deck', note: `Both slides plus one slide per case (${total})` },
                ].map(o => (
                  <button
                    key={o.mode}
                    role="menuitem"
                    type="button"
                    onClick={() => handleExportPPT(o.mode)}
                    disabled={isExporting}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="block text-sm text-slate-900">{o.title}</span>
                    <span className="block text-xs text-slate-500">{o.note}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      )}

      {/* Key figures */}
      {(section === 'all' || section === 'trends') && comparison && (
        <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${avgEase !== null ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          <KpiTile
            label={`NPS, ${comparison.year} to date`}
            value={formatNps(comparison.ytd.nps)}
            note={vsLastYear(comparison.ytd.npsChange, 'pts')}
            tone={changeTone(comparison.ytd.npsChange)}
            footnote={`n = ${comparison.ytd.count}${comparison.ytd.count < LOW_SAMPLE ? ' · low sample' : ''}`}
          />
          <KpiTile
            label={`NPS, ${monthName} to date`}
            value={formatNps(comparison.mtd.nps)}
            note={vsLastYear(comparison.mtd.npsChange, 'pts')}
            tone={changeTone(comparison.mtd.npsChange)}
            footnote={`n = ${comparison.mtd.count}${comparison.mtd.count > 0 && comparison.mtd.count < LOW_SAMPLE ? ' · low sample' : ''}`}
          />
          <KpiTile
            label={`Responses, ${comparison.year} to date`}
            value={String(comparison.ytd.count)}
            note={vsLastYear(comparison.ytd.countChangePct, 'pct')}
            tone={changeTone(comparison.ytd.countChangePct)}
            footnote={`${comparison.mtd.count} in ${monthName}`}
          />
          <KpiTile
            label="Likelihood to recommend"
            value={avgRecommend === null ? '—' : avgRecommend.toFixed(1)}
            unit="/ 10"
            footnote="Average score, all responses"
          />
          {avgEase !== null && (
            <KpiTile
              label="Ease of doing business"
              value={avgEase.toFixed(1)}
              unit="/ 10"
              footnote={`Average score, ${easeValues.length} of ${total} answered`}
            />
          )}
        </div>
      )}

      {(section === 'all' || section === 'trends') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <NpsGaugeCard className="lg:col-span-4" overall={overall} periodLabel={`${formatPeriod(period)} · ${total} responses`} />
          <NpsTrendCard className="lg:col-span-8" buckets={trend} interval={interval} onInterval={setTrendInterval} compare={compareLastYear} onCompare={setCompareLastYear} />
          {trendSummary && <p className="sr-only">{trendSummary}</p>}
        </div>
      )}

      {(section === 'all' || section === 'transactions') && (
        <NpsByTransaction records={records} history={historyRecords} selected={selectedTransactionFilter} onSelect={onSelectTransactionFilter} />
      )}

      {(section === 'all' || section === 'transactions') && (
        <TransactionOverview
          records={records}
          allRecords={allRecords}
          onSelectTransactionFilter={onSelectTransactionFilter}
          selectedTransactionFilter={selectedTransactionFilter}
        />
      )}

      {(section === 'all' || section === 'transactions') && <TransactionInsights records={records} />}

      {(section === 'all' || section === 'drivers') && <DriverScores records={records} />}
    </div>
  );
}
