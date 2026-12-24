import React, { useMemo, useState } from 'react';
import { ExternalLink, CalendarClock, UserRound, X, GripVertical } from 'lucide-react';
import { VoCRecord, CaseStage } from '../types';
import { CASE_STAGES, stageOf, moveToStage } from '../data/caseWork';
import { getSurveyUrl, getCleanSurveyId } from '../utils/parser';

interface Props {
  records: VoCRecord[];
  canEdit: boolean;
  onUpdateRecord: (record: VoCRecord) => void;
  onOpenRecord: (record: VoCRecord) => void;
}

const scoreClass = (score: number) =>
  score >= 9 ? 'bg-[#7CBE34] text-slate-900' : score >= 7 ? 'bg-[#FFCC00] text-slate-900' : 'bg-[#CC0000] text-white';

/** Survey board: drag a card (or use "Move to") to change its stage; click it to edit the person in charge, deadline and summary. */
export default function CaseKanban({ records, canEdit, onUpdateRecord, onOpenRecord }: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<CaseStage | null>(null);
  const [editing, setEditing] = useState<VoCRecord | null>(null);

  const columns = useMemo(() => {
    const by: Record<CaseStage, VoCRecord[]> = {
      new: [], assigned: [], escalated: [], facility: [], action: [], closed: [], summary: [],
    };
    for (const r of records) by[stageOf(r)].push(r);
    return by;
  }, [records]);

  const move = (id: string, stage: CaseStage) => {
    const r = records.find(x => x.id === id);
    if (!r || !canEdit || stageOf(r) === stage) return;
    onUpdateRecord(moveToStage(r, stage));
  };

  return (
    <div>
      {!canEdit && (
        <p className="text-xs text-slate-500 mb-3">Sign in to move surveys between stages.</p>
      )}
      <div className="flex gap-3 overflow-x-auto pb-3" role="list" aria-label="Survey board">
        {CASE_STAGES.map(col => {
          const items = columns[col.id];
          const isOver = overStage === col.id && dragId !== null;
          return (
            <section
              key={col.id}
              role="listitem"
              aria-label={`${col.label}, ${items.length} ${items.length === 1 ? "survey" : "surveys"}`}
              onDragOver={e => { if (canEdit && dragId) { e.preventDefault(); setOverStage(col.id); } }}
              onDragLeave={() => setOverStage(s => (s === col.id ? null : s))}
              onDrop={e => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain') || dragId;
                if (id) move(id, col.id);
                setDragId(null);
                setOverStage(null);
              }}
              className={`w-64 shrink-0 rounded-lg border flex flex-col max-h-[75vh] ${
                isOver ? 'border-amber-400 bg-amber-50/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <header className="px-3 py-2 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800">{col.label}</h3>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{items.length}</span>
                </div>
                <p className="text-[10px] text-slate-400">{col.hint}</p>
              </header>
              <div className="p-2 space-y-2 overflow-y-auto flex-1 min-h-[80px]">
                {items.length === 0 && (
                  <p className="text-[11px] text-slate-400 text-center py-4">
                    {canEdit ? 'Drop a survey here' : 'No surveys'}
                  </p>
                )}
                {items.map(r => {
                  const id = getCleanSurveyId(r.surveyId || r.id);
                  const owner = (r.owner || '').trim();
                  return (
                    <article
                      key={r.id}
                      draggable={canEdit}
                      onDragStart={e => { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; setDragId(r.id); }}
                      onDragEnd={() => { setDragId(null); setOverStage(null); }}
                      className={`bg-white rounded-md border border-slate-200 p-2.5 shadow-2xs hover:shadow-sm transition text-xs ${
                        dragId === r.id ? 'opacity-50' : ''
                      } ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''}`}
                    >
                      <div className="flex items-start gap-2">
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${scoreClass(r.likelihood)}`}>
                          {r.likelihood}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <a
                              href={getSurveyUrl(r.surveyId || r.id)}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-[11px] font-bold text-indigo-700 hover:underline truncate"
                              title="Open this survey in Medallia"
                            >
                              #{id}
                            </a>
                            {canEdit && <GripVertical className="w-3 h-3 text-slate-300 ml-auto shrink-0" aria-hidden />}
                          </div>
                          <p className="font-semibold text-slate-800 truncate">{r.customerName || 'Unknown customer'}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {[r.interaction, r.transactionName || r.transaction].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>
                      {r.comment && (
                        <p className="mt-1.5 text-[11px] text-slate-600 line-clamp-2">{r.comment}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-600">
                        <span className="inline-flex items-center gap-1"><UserRound className="w-3 h-3" aria-hidden />{owner || 'No one yet'}</span>
                        {r.deadline && r.deadline !== 'N/A' && (
                          <span className="inline-flex items-center gap-1"><CalendarClock className="w-3 h-3" aria-hidden />{r.deadline}</span>
                        )}
                      </div>
                      {r.customSummary?.trim() && (
                        <p className="mt-1.5 text-[10px] text-slate-700 bg-slate-50 border border-slate-200 rounded px-1.5 py-1 line-clamp-2">
                          <span className="font-semibold">Summary: </span>{r.customSummary}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-1.5">
                        {canEdit && (
                          <select
                            aria-label={`Move survey ${id} to`}
                            value={stageOf(r)}
                            onChange={e => move(r.id, e.target.value as CaseStage)}
                            className="flex-1 min-w-0 text-[10px] border border-slate-200 rounded px-1 py-0.5 bg-white"
                          >
                            {CASE_STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                          </select>
                        )}
                        {canEdit && (
                          <button type="button" onClick={() => setEditing(r)} className="text-[10px] font-semibold text-slate-700 border border-slate-200 rounded px-1.5 py-0.5 hover:bg-slate-50">
                            Edit
                          </button>
                        )}
                        <button type="button" onClick={() => onOpenRecord(r)} className="text-[10px] font-semibold text-indigo-700 hover:underline inline-flex items-center gap-0.5" title="Open the full case">
                          Case <ExternalLink className="w-3 h-3" aria-hidden />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {editing && (
        <EditCard
          record={editing}
          onClose={() => setEditing(null)}
          onSave={r => { onUpdateRecord(r); setEditing(null); }}
        />
      )}
    </div>
  );
}

/** Small form for what the board tracks: stage, person in charge, deadline, management summary. */
function EditCard({ record, onClose, onSave }: { record: VoCRecord; onClose: () => void; onSave: (r: VoCRecord) => void }) {
  const [stage, setStage] = useState<CaseStage>(stageOf(record));
  const [owner, setOwner] = useState(record.owner || '');
  const [deadline, setDeadline] = useState(/^\d{4}-\d{2}-\d{2}$/.test(record.deadline || '') ? record.deadline! : '');
  const [summary, setSummary] = useState(record.customSummary || '');
  const id = getCleanSurveyId(record.surveyId || record.id);

  const save = () => {
    let next: VoCRecord = { ...record, owner: owner.trim(), customSummary: summary.trim() || undefined };
    if (deadline) next.deadline = deadline;
    if (stage !== stageOf(record)) next = moveToStage(next, stage);
    onSave(next);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onKeyDown={e => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="edit-card-title" className="bg-white rounded-xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <h3 id="edit-card-title" className="text-sm font-bold text-slate-900">Survey #{id}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-3 text-xs">
          <label className="block">
            <span className="block font-semibold text-slate-600 mb-1">Stage</span>
            <select value={stage} onChange={e => setStage(e.target.value as CaseStage)} className="w-full border border-slate-300 rounded-md px-2 py-1.5">
              {CASE_STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block font-semibold text-slate-600 mb-1">Person in charge</span>
            <input value={owner} onChange={e => setOwner(e.target.value)} placeholder="e.g. Sok Dara" className="w-full border border-slate-300 rounded-md px-2 py-1.5" />
          </label>
          <label className="block">
            <span className="block font-semibold text-slate-600 mb-1">Deadline</span>
            <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} className="w-full border border-slate-300 rounded-md px-2 py-1.5" />
            {record.deadline && !deadline && <span className="text-[10px] text-slate-400">Current: {record.deadline}</span>}
          </label>
          <label className="block">
            <span className="block font-semibold text-slate-600 mb-1">Management summary</span>
            <textarea rows={4} value={summary} onChange={e => setSummary(e.target.value)} placeholder="What happened, what we did, and the outcome" className="w-full border border-slate-300 rounded-md px-2 py-1.5" />
          </label>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50 rounded-b-xl">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs font-semibold text-slate-700 rounded-md hover:bg-slate-200">Cancel</button>
          <button type="button" onClick={save} className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md">Save changes</button>
        </div>
      </div>
    </div>
  );
}
