import React from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { VoCRecord } from '../types';
import { getCleanSurveyId, getSurveyIdSuffix, formatTargetDeadline } from '../utils/parser';

/** The lines shown under "Key resolution actions taken": the action summary, else the case log. */
export function actionLinesOf(record: VoCRecord): string[] {
  if (record.actionSummary) {
    return record.actionSummary.split('\n').map(l => l.trim()).filter(Boolean);
  }
  if (record.timeline && record.timeline.length > 0) {
    const nonAdmin = record.timeline.filter(e => {
      const a = e.action.toLowerCase();
      return !a.includes('alert created') && !a.includes('automatically assigned');
    });
    const target = nonAdmin.length > 0 ? nonAdmin : record.timeline;
    return target
      .map(e => e.action.replace(/^(Case Edited:\s*|Alert Assigned:\s*|\d+[\.\)\s]+\s*)/i, '').trim())
      .filter(Boolean);
  }
  return ['Case resolved and customer notified of the corrective actions taken.'];
}

interface ActionMatrixCardProps {
  record: VoCRecord;
  caseNumber: number;
  /** Opens the case. Leave out to show the card without the "View full slide details" link. */
  onOpen?: () => void;
}

/** "Key actions taken to address voice of customer": one case as a slide card. */
const ActionMatrixCard: React.FC<ActionMatrixCardProps> = ({ record, caseNumber, onOpen }) => {
  const actionLines = actionLinesOf(record);
  return (
    <div
      onClick={onOpen}
      className={`bg-white border-[10px] border-[#ffcc00] rounded-2xl shadow-md transition-all duration-300 overflow-hidden flex flex-col group ${onOpen ? 'hover:border-amber-500 hover:shadow-lg cursor-pointer' : ''}`}
    >
      {/* PowerPoint-inspired Header */}
      <div className="bg-red-600 p-4 border-b border-[#ffcc00] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white font-sans select-none">
        <div className="flex items-center gap-3">
          <div className="bg-slate-900 text-white font-extrabold font-mono text-[10px] px-2 py-0.5 rounded tracking-wide">
            CASE {caseNumber}
          </div>
          <h3 className="text-sm font-black uppercase tracking-tight">
            KEY ACTIONS TAKEN TO ADDRESS VOICE OF CUSTOMER
          </h3>
        </div>
        
        <div className="flex items-center gap-3 self-end sm:self-auto">
          <span className="bg-white/15 border border-white/10 text-white text-[10px] font-black px-2 py-0.5 rounded font-mono">
            {record.interaction || 'PNHGTW'}
          </span>
          <div className="flex items-center gap-1.5 bg-slate-950/20 px-2.5 py-1 rounded-full text-xs font-black">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
            <span className="text-[10px] text-white tracking-wider">RESOLVED</span>
          </div>
        </div>
      </div>
    
      {/* Slide Body */}
      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-150 p-6 gap-6 md:gap-0 bg-white">
        
        {/* Left Column: Customer Feedback and details */}
        <div className="col-span-12 md:col-span-5 md:pr-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-slate-500 text-[10px] font-black uppercase tracking-wider">
              <span>Voice of the Customer (VoC)</span>
            </div>
            
            <div className="bg-amber-400/10 border border-amber-400/20 p-4 rounded-xl relative overflow-hidden">
              <span className="absolute -right-1 -bottom-4 text-amber-200/20 text-5xl font-serif pointer-events-none select-none">“</span>
              <p className="text-xs text-slate-950 leading-relaxed italic relative z-10 whitespace-pre-line font-semibold">
                "{record.comment}"
              </p>
            </div>
            
            {record.customSummary && (
              <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 p-2.5 rounded-lg font-medium leading-relaxed">
                <strong className="text-slate-800 text-[10px] uppercase font-black tracking-wider block mb-0.5">Summary Analysis:</strong>
                {record.customSummary}
              </p>
            )}
          </div>
    
          {/* Survey Metadata at Bottom */}
          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[10px] text-slate-500 font-semibold">
            <div>
              <span className="text-slate-400 block uppercase text-[8px]">Survey ID</span>
              {(() => {
                const cleanCardId = getCleanSurveyId(record.surveyId || record.id);
                const cardSuffix = getSurveyIdSuffix(record.surveyId) || getSurveyIdSuffix(record.id);
                return (
                  <div className="flex items-center gap-1 flex-wrap mt-0.5">
                    <span className="text-slate-800 font-mono font-extrabold bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded">#{cleanCardId}</span>
                    {cardSuffix && (
                      <span className="text-blue-700 font-bold bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded text-[9px] uppercase">{cardSuffix}</span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div>
              <span className="text-slate-400 block uppercase text-[8px]">NPS Score</span>
              <span className="text-slate-800 font-extrabold bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded flex items-center gap-1 w-fit">
                <span className={`w-2 h-2 rounded-full ${record.likelihood >= 9 ? 'bg-[#7CBE34]' : record.likelihood >= 7 ? 'bg-[#FFCC00]' : 'bg-[#CC0000]'}`}></span>
                {record.likelihood} ({record.likelihood >= 9 ? 'Promoter' : record.likelihood >= 7 ? 'Passive' : 'Detractor'})
              </span>
            </div>
            <div className="col-span-2 mt-1">
              <span className="text-slate-400 block uppercase text-[8px]">Customer Name</span>
              <span className="text-slate-700 truncate block font-bold">({record.customerName || 'Anonymous Company'})</span>
            </div>
          </div>
        </div>
    
        {/* Right Column: Key Actions and Resolution */}
        <div className="col-span-12 md:col-span-7 md:pl-6 pt-4 md:pt-0 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-slate-500 text-[10px] font-black uppercase tracking-wider">
              <span>Key Resolution Actions Taken</span>
            </div>
    
            <div className="space-y-2">
              {actionLines.map((line, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs text-slate-800 leading-relaxed font-semibold">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 bg-emerald-50 border border-emerald-100 rounded p-0.5" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </div>
    
          {/* PIC & Status info */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[10px] font-semibold text-slate-500">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase text-[8px]">PIC Owner:</span>
              <span className="text-slate-800 bg-slate-100 px-2 py-0.5 rounded font-bold">{record.owner || 'Unassigned'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase text-[8px]">Deadline:</span>
              <span className="text-slate-800 bg-slate-100 px-2 py-0.5 rounded font-mono font-bold">
                {formatTargetDeadline(record.creationDate || record.responseDate || record.timeline?.[0]?.timestamp, record.deadline)}
              </span>
            </div>
            {onOpen && (
              <span className="text-amber-600 group-hover:text-amber-700 text-xs font-black uppercase tracking-wider flex items-center gap-1 ml-auto">
                View Full Slide details
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ActionMatrixCard;
