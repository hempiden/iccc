// "Reference: Excel Sourced Timeline Log": the case log from the uploaded export,
// folded away under the case screen and under each Detail VOC slide in presentation mode.
import React from 'react';
import { Clipboard } from 'lucide-react';
import Timeline from './Timeline';
import type { TimelineEvent } from '../types';

const TimelineLogReference: React.FC<{ events: TimelineEvent[]; className?: string }> = ({ events, className = '' }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs print:hidden ${className}`}>
    <details className="group">
      <summary className="flex justify-between items-center p-5 cursor-pointer font-bold text-sm text-slate-800 hover:bg-slate-50/50 select-none">
        <div className="flex items-center gap-2">
          <Clipboard className="w-4 h-4 text-slate-500" />
          <span>📋 Reference: Excel Sourced Timeline Log ({events.length} events)</span>
        </div>
        <span className="text-xs font-bold text-slate-400 group-open:rotate-180 transition-transform duration-200">▼</span>
      </summary>
      <div className="p-6 border-t border-slate-100 bg-slate-50/30">
        <div className="bg-white rounded-xl border border-slate-200/60 p-4 max-h-[350px] overflow-y-auto">
          <Timeline events={events} />
        </div>
      </div>
    </details>
  </div>
);

export default TimelineLogReference;
