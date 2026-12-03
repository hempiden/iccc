import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { VoCRecord } from '../types';
import { LOW_SAMPLE, dataPeriod, formatNps, formatPeriod, transactionStats } from '../data/metrics';
import { ChartCard, DataTable, LowSample, NpsBars, ShareBars } from './charts/ChartKit';

interface TransactionOverviewProps {
  records: VoCRecord[];
  allRecords?: VoCRecord[];
  onSelectTransactionFilter?: (transactionName: string | null) => void;
  selectedTransactionFilter?: string | null;
}

export default function TransactionOverview({
  records,
  onSelectTransactionFilter,
  selectedTransactionFilter,
}: TransactionOverviewProps) {
  const [localSelected, setLocalSelected] = React.useState<string | null>(null);
  const selected = selectedTransactionFilter !== undefined ? selectedTransactionFilter : localSelected;

  const select = (name: string | null) => {
    const next = selected === name ? null : name;
    if (onSelectTransactionFilter) onSelectTransactionFilter(next);
    else setLocalSelected(next);
  };

  const rows = useMemo(() => transactionStats(records), [records]);
  const answered = rows.filter(r => r.n > 0);
  const notAnswered = rows.filter(r => r.n === 0);
  const meta = `${formatPeriod(dataPeriod(records))} · ${records.length} response${records.length === 1 ? '' : 's'}`;

  const best = [...answered].filter(r => r.nps !== null && r.n >= LOW_SAMPLE).sort((a, b) => (b.nps ?? 0) - (a.nps ?? 0));
  const summary =
    best.length >= 2
      ? `Highest NPS: ${best[0].name} (${formatNps(best[0].nps)}). Lowest: ${best[best.length - 1].name} (${formatNps(best[best.length - 1].nps)}).`
      : undefined;

  const empty = records.length === 0 ? 'No responses in this period yet. Change the filters or upload a survey file.' : undefined;

  const clearFilter = selected ? (
    <button
      type="button"
      onClick={() => select(null)}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
    >
      <X className="w-3 h-3" aria-hidden />
      Clear filter: {selected}
    </button>
  ) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" id="voc-transaction-analytics-section">
      <ChartCard
        className="lg:col-span-8"
        title="Which transactions do customers recommend?"
        meta={meta}
        actions={clearFilter}
        summary={summary}
        empty={empty}
        chart={
          <>
            <NpsBars
              rows={answered.map(r => ({ key: r.name, label: r.name, nps: r.nps, n: r.n }))}
              selected={selected}
              onSelect={key => select(key)}
            />
            <p className="mt-3 text-xs text-slate-500">Select a transaction to filter the whole dashboard.</p>
          </>
        }
        table={
          <DataTable
            head={['Transaction', 'NPS', 'Responses', 'Promoters', 'Detractors']}
            numeric={[1, 2, 3, 4]}
            rows={answered.map(r => [
              <button type="button" className="text-left hover:underline cursor-pointer" onClick={() => select(r.name)}>
                {r.name} <LowSample n={r.n} />
              </button>,
              formatNps(r.nps),
              r.n,
              `${Math.round(r.promoterPct)}%`,
              `${Math.round(r.detractorPct)}%`,
            ])}
          />
        }
      >
        {notAnswered.length > 0 && (
          <p className="mt-4 text-xs text-slate-500">
            No responses yet for: {notAnswered.map(r => r.name).join(', ')}.
          </p>
        )}
      </ChartCard>

      <ChartCard
        className="lg:col-span-4"
        title="Where do the responses come from?"
        meta={meta}
        empty={empty}
        table={<ShareBars rows={answered.map(r => ({ key: r.name, label: r.name, n: r.n, sharePct: r.sharePct }))} />}
      />
    </div>
  );
}
