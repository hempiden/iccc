// The "Key actions taken to address Voice of Customer" slide, drawn as HTML
// for presentation mode. It mirrors the downloaded Action Matrix slide
// (addActionMatrixSlide in utils/pptxExport.ts), the template Piden likes:
// amber banner with a traffic light, then one table row
// VOC | Key actions taken | Deadline | PIC | Status.
// Keep the two in step when one changes.

import React from 'react';
import { withoutOrgTag } from '../utils/orgTag';
import type { VoCRecord } from '../types';
import { keyActions } from '../utils/keyActions';
import { getCleanSurveyId, formatTargetDeadline, getFollowUpTag } from '../utils/parser';

const STATUS_BG: Record<string, string> = { Completed: '#059669', 'In Progress': '#D97706' };

/** The same action list the PPTX slide prints (Actions Taken Summary, else the case log). */
export const matrixActions = keyActions;

const VocMatrixSlide: React.FC<{ record: VoCRecord }> = ({ record }) => {
  const surveyId = getCleanSurveyId(record.surveyId || record.id);
  const deadline = formatTargetDeadline(record.creationDate || record.responseDate, record.deadline);
  const tag = getFollowUpTag(record);
  const tagStyle = tag.includes('Detractor') || tag.includes('Critical')
    ? 'bg-rose-100 text-rose-700 border-rose-200'
    : tag.includes('Passive') ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200';
  const actions = matrixActions(record).slice(0, 6);
  const quote = record.comment?.trim() || record.customSummary || '';
  const company = record.accountName || record.customerName;
  const statusBg = STATUS_BG[record.status] || '#DC2626';
  const light = (on: boolean, onColor: string, offColor: string) => (
    <span className="w-4 h-4 rounded-full" style={{ backgroundColor: on ? onColor : offColor }} />
  );

  return (
    <div className="w-full max-w-[1280px] mx-auto aspect-[13.33/7.5] bg-slate-50 p-[2%]">
      <div className="h-full rounded-2xl border-[6px] border-[#F59E0B] bg-white flex flex-col overflow-hidden">
        {/* Banner */}
        <div className="m-1 rounded-xl bg-[#F59E0B] px-5 py-3 flex items-center justify-between">
          <h2 className="text-white font-bold text-lg tracking-tight">KEY ACTIONS TAKEN TO ADDRESS VOICE OF CUSTOMER</h2>
          <span className="flex items-center gap-3 rounded-full bg-slate-900 border border-slate-700 px-3 py-1.5" aria-label={`Status ${record.status}`}>
            {light(record.status === 'New', '#EF4444', '#450A0A')}
            {light(record.status === 'In Progress', '#FACC15', '#422006')}
            {light(record.status === 'Completed', '#22C55E', '#052E16')}
          </span>
        </div>

        {/* Table */}
        <div className="flex-1 min-h-0 mx-5 mb-4 mt-2 flex flex-col">
          <div className="grid grid-cols-[29%_43%_8%_9%_11%] rounded-md bg-[#FFCC00] border border-[#F59E0B] text-[13px] font-bold text-slate-900 text-center">
            <div className="py-2.5">VOC</div>
            <div className="py-2.5">KEY ACTIONS TAKEN</div>
            <div className="py-2.5">DEADLINE</div>
            <div className="py-2.5">PIC</div>
            <div className="py-2.5">STATUS</div>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-[29%_43%_8%_9%_11%] border border-slate-300 divide-x divide-slate-300">
            {/* VOC */}
            <div className="p-3 flex flex-col gap-2 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto rounded-lg bg-[#FEF9C3] border border-[#FDE047] p-3 text-[13px] italic leading-relaxed text-slate-800">
                {quote ? `“${quote}”` : <span className="not-italic text-slate-500">No customer comment.</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${tagStyle}`}>{tag}</span>
                {Number.isFinite(record.likelihood) && (
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${record.likelihood >= 9 ? 'bg-[#7CBE34] text-slate-900' : record.likelihood >= 7 ? 'bg-[#FFCC00] text-slate-900' : 'bg-[#CC0000] text-white'}`}
                    title="Likelihood to recommend, 0–10"
                  >
                    NPS score: {record.likelihood}/10
                  </span>
                )}
              </div>
              {record.awbNumber && <div className="text-[11px] font-bold text-blue-600">AWB: {record.awbNumber}</div>}
              <div className="text-[11px] font-bold text-blue-600">Survey ID: {surveyId}</div>
              <div className="flex flex-wrap gap-1.5">
                {record.topic && (
                  <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                    {String(record.topic).toUpperCase().replace(/\s+/g, '_')}
                  </span>
                )}
                {record.category && (
                  <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                    {String(record.category).toUpperCase()}
                  </span>
                )}
              </div>
              {company && <div className="text-[11px] font-bold text-slate-900">({String(company).toUpperCase()})</div>}
            </div>

            {/* Key actions */}
            <div className="p-4 min-h-0 overflow-y-auto">
              {actions.length > 0 ? (
                <ol className="space-y-3 text-[13px] leading-relaxed text-slate-900">
                  {actions.map((a, i) => (
                    <li key={i}>
                      {i + 1}. {a.timestamp && <span className="text-slate-500">[{a.timestamp}] </span>}
                      {a.action}
                      {a.pic && <span className="text-slate-500"> (Owner: {a.pic})</span>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="h-full flex items-center justify-center text-center text-[13px] text-slate-400">
                  No follow-up actions recorded yet.
                </p>
              )}
            </div>

            {/* Deadline */}
            <div className="flex items-center justify-center p-2">
              <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-[12px] font-bold text-slate-900 text-center">
                {deadline || '—'}
              </span>
            </div>

            {/* PIC */}
            <div className="flex items-center justify-center p-2 text-center text-[12px] font-bold text-slate-900">
              {record.owner ? <span>{withoutOrgTag(record.owner)}</span> : <span className="text-slate-400 font-semibold">Unassigned</span>}
            </div>

            {/* Status */}
            <div className="flex items-center justify-center text-white text-sm font-bold" style={{ backgroundColor: statusBg }}>
              {String(record.status || 'Pending').toUpperCase()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VocMatrixSlide;
