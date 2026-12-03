import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Presentation } from 'lucide-react';
import { VoCRecord, ActionOwner } from '../types';
import { exportExecutiveSummarySlideToPowerPoint, exportVoCToPowerPoint, exportTransactionAnalyticsSlideToPowerPoint } from '../utils/pptxExport';
import TransactionOverview from './TransactionOverview';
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
import { ChartCard, DataTable, KpiTile, MixTrend, PALETTE, changeTone } from './charts/ChartKit';

interface ExecutiveOverviewProps {
  records: VoCRecord[];
  allRecords?: VoCRecord[];
  currentUser?: ActionOwner | null;
  onSelectTransactionFilter?: (transactionName: string | null) => void;
  selectedTransactionFilter?: string | null;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Section = 'all' | 'trends' | 'transactions';

export default function ExecutiveOverview({
  records,
  allRecords,
  currentUser,
  onSelectTransactionFilter,
  selectedTransactionFilter,
}: ExecutiveOverviewProps) {
  const [section, setSection] = useState<Section>('all');
  const [interval, setTrendInterval] = useState<TrendInterval>('monthly');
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
  const comparison = useMemo(() => periodComparison(records), [records]);
  const overall = useMemo(() => npsBreakdown(records), [records]);
  const avgRecommend = useMemo(() => average(records.map(r => r.likelihood)), [records]);
  const easeValues = useMemo(() => records.map(r => r.easeOfUse).filter((v): v is number => typeof v === 'number'), [records]);
  const avgEase = useMemo(() => average(easeValues), [easeValues]);
  const trend = useMemo(() => trendBuckets(records, interval), [records, interval]);

  const handleExportPPT = async (mode: 'summary' | 'transactions' | 'full') => {
    if (total === 0) return;
    setIsExporting(true);
    try {
      const opts = { trendInterval: interval, showLastYear: Boolean(comparison?.hasLastYear) };
      if (mode === 'summary') await exportExecutiveSummarySlideToPowerPoint(records, undefined, currentUser, opts);
      else if (mode === 'transactions') await exportTransactionAnalyticsSlideToPowerPoint(records, undefined, currentUser);
      else await exportVoCToPowerPoint(records, undefined, currentUser, opts);
    } catch (err) {
      console.error('PPT export error:', err);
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
  ];

  const trendSummary = (() => {
    const withData = trend.filter(b => b.n > 0);
    if (withData.length < 2) return undefined;
    const first = withData[0];
    const last = withData[withData.length - 1];
    return `NPS went from ${formatNps(first.nps)} in ${first.fullLabel} to ${formatNps(last.nps)} in ${last.fullLabel}.`;
  })();

  const intervalLabel: Record<TrendInterval, string> = { monthly: 'Month', weekly: 'Week', daily: 'Weekday' };

  return (
    <div className="w-full space-y-5 print:hidden" id="voc-executive-kpi-dashboard">
      {/* Heading row */}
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
                  { mode: 'full' as const, title: 'Full deck', note: `Both slides plus one slide per case (${total})` },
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
          {/* Split of promoters / passives / detractors */}
          <ChartCard
            className="lg:col-span-4"
            title="How do customers rate us overall?"
            meta={`${formatPeriod(period)} · ${total} responses`}
            table={
              <div>
                <p className="flex items-baseline gap-2">
                  <span className="text-4xl font-semibold tabular-nums text-slate-900">{formatNps(overall.nps)}</span>
                  <span className="text-sm text-slate-500">NPS</span>
                </p>
                {/* NPS on its real −100..+100 scale */}
                <div className="mt-3" aria-hidden>
                  <div className="relative h-2 rounded-full bg-slate-100">
                    <span className="absolute inset-y-[-3px] left-1/2 w-px bg-slate-400" />
                    {overall.nps !== null && (
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow"
                        style={{ left: `${(overall.nps + 100) / 2}%`, backgroundColor: overall.nps >= 0 ? PALETTE.promoter : PALETTE.detractor }}
                      />
                    )}
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>−100</span>
                    <span>0</span>
                    <span>+100</span>
                  </div>
                </div>

                {/* 100% split bar */}
                <div className="mt-6 flex h-3 rounded-full overflow-hidden" aria-hidden>
                  {[
                    { v: overall.promoterPct, c: PALETTE.promoter },
                    { v: overall.passivePct, c: PALETTE.passive },
                    { v: overall.detractorPct, c: PALETTE.detractor },
                  ].map((s, i) => (s.v > 0 ? <span key={i} style={{ width: `${s.v}%`, backgroundColor: s.c }} className="border-l-2 border-white first:border-l-0" /> : null))}
                </div>
                <dl className="mt-3 space-y-2 text-sm">
                  {[
                    { label: 'Promoters (9–10)', n: overall.promoters, pct: overall.promoterPct, c: PALETTE.promoter },
                    { label: 'Passives (7–8)', n: overall.passives, pct: overall.passivePct, c: PALETTE.passive },
                    { label: 'Detractors (0–6)', n: overall.detractors, pct: overall.detractorPct, c: PALETTE.detractor },
                  ].map(s => (
                    <div key={s.label} className="flex items-center justify-between gap-3">
                      <dt className="flex items-center gap-2 text-slate-700">
                        <span aria-hidden className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: s.c }} />
                        {s.label}
                      </dt>
                      <dd className="tabular-nums text-slate-900">
                        {Math.round(s.pct)}% <span className="text-slate-500">({s.n})</span>
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-xs text-slate-500">NPS = % promoters − % detractors.</p>
              </div>
            }
          />

          {/* Trend */}
          <ChartCard
            className="lg:col-span-8"
            title={`How has NPS changed ${interval === 'daily' ? 'by day of the week' : interval === 'weekly' ? 'week by week' : 'month by month'}?`}
            meta={`${formatPeriod(period)} · ${total} responses`}
            summary={trendSummary}
            actions={
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Group by
                <select
                  value={interval}
                  onChange={e => setTrendInterval(e.target.value as TrendInterval)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 cursor-pointer"
                >
                  <option value="monthly">Month</option>
                  <option value="weekly">Week</option>
                  <option value="daily">Day of the week</option>
                </select>
              </label>
            }
            empty={trend.length === 0 ? 'None of these responses has a date, so there is no trend to show.' : undefined}
            chart={<MixTrend columns={trend.map(b => ({ ...b }))} />}
            table={
              <DataTable
                head={[intervalLabel[interval], 'NPS', 'Responses', 'Promoters', 'Passives', 'Detractors']}
                numeric={[1, 2, 3, 4, 5]}
                rows={trend.map(b => [
                  b.fullLabel,
                  formatNps(b.nps),
                  b.n,
                  b.n ? `${Math.round(b.promoterPct)}%` : '—',
                  b.n ? `${Math.round(b.passivePct)}%` : '—',
                  b.n ? `${Math.round(b.detractorPct)}%` : '—',
                ])}
              />
            }
          />
        </div>
      )}

      {(section === 'all' || section === 'transactions') && (
        <TransactionOverview
          records={records}
          allRecords={allRecords}
          onSelectTransactionFilter={onSelectTransactionFilter}
          selectedTransactionFilter={selectedTransactionFilter}
        />
      )}
    </div>
  );
}
