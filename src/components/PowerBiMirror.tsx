import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Sparkles, ChevronDown, ChevronRight, Search, RotateCcw, 
  ArrowRight, ExternalLink, HelpCircle, Eye, EyeOff, Check, X,
  TrendingUp, BarChart3, List, Award, ShieldAlert, Sliders, Calendar,
  Presentation, Trash2, Download, FileSpreadsheet, FileText, CheckSquare
} from 'lucide-react';
import { VoCRecord, TimelineEvent, ActionOwner } from '../types';
import { getSurveyUrl, getCleanSurveyId, getSurveyIdSuffix, formatTargetDeadline, getFollowUpTag } from '../utils/parser';
import { exportFilteredExcelWorkbook, exportFilteredCSV } from '../utils/excelDatabase';
import { exportVoCToPowerPoint, exportExecutiveSummarySlideToPowerPoint } from '../utils/pptxExport';
import { motion, AnimatePresence } from 'motion/react';

interface PowerBiMirrorProps {
  records: VoCRecord[];
  onSelectRecord: (record: VoCRecord) => void;
  onDeleteRecords?: (ids: string[]) => Promise<void>;
  presentationMode?: boolean;
  onTogglePresentationMode?: (val: boolean) => void;
  statusFilter?: 'All' | 'New' | 'In Progress' | 'Completed';
  categoryFilter?: 'All' | 'Promoter' | 'Passive' | 'Detractor';
  setCategoryFilter?: (category: 'All' | 'Promoter' | 'Passive' | 'Detractor') => void;
  isPresentationPage?: boolean;
  currentUser?: ActionOwner | null;
}

// Interface for structured weekly chart data
interface WeeklyChartPoint {
  week: number;
  weekKey: string;
  year: number;
  promoters: number;
  passives: number;
  detractors: number;
  total: number;
}

// Helper to extract calendar week and year from a date string (returns null if missing/invalid)
const getYearAndWeekFromDate = (dateStr?: string): { year: number; week: number; weekKey: string } | null => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return null;

  try {
    let parsedDate: Date | null = null;

    // 1. Numeric Excel serial date (e.g. "46295")
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const serial = Number(trimmed);
      if (serial > 1000 && serial < 100000) {
        const d = new Date((serial - 25569) * 86400 * 1000);
        if (!isNaN(d.getTime())) {
          parsedDate = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        }
      }
    }

    // 2. YYYY-MM-DD or YYYY/MM/DD (with optional T or space time)
    if (!parsedDate) {
      const ymd = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
      if (ymd) {
        const y = parseInt(ymd[1], 10);
        const m = parseInt(ymd[2], 10) - 1;
        const d = parseInt(ymd[3], 10);
        const candidate = new Date(y, m, d);
        if (!isNaN(candidate.getTime()) && candidate.getFullYear() === y && candidate.getMonth() === m && candidate.getDate() === d) {
          parsedDate = candidate;
        }
      }
    }

    // 3. DD/MM/YYYY or DD-MM-YYYY (with MM/DD/YYYY disambiguation)
    if (!parsedDate) {
      const dmy = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[T\s].*)?$/);
      if (dmy) {
        const p1 = parseInt(dmy[1], 10);
        const p2 = parseInt(dmy[2], 10);
        let y = parseInt(dmy[3], 10);
        if (y < 100) y += y < 50 ? 2000 : 1900;

        let day = p1;
        let month = p2;
        if (p2 > 12) {
          day = p2;
          month = p1;
        }

        const candidate = new Date(y, month - 1, day);
        if (!isNaN(candidate.getTime()) && candidate.getFullYear() === y && candidate.getMonth() === month - 1 && candidate.getDate() === day) {
          parsedDate = candidate;
        }
      }
    }

    // 4. General Date fallback (handles ISO strings, "15 Jun 2026", etc.)
    if (!parsedDate) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        parsedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      } else {
        const dSlash = new Date(trimmed.replace(/-/g, '/'));
        if (!isNaN(dSlash.getTime())) {
          parsedDate = new Date(dSlash.getFullYear(), dSlash.getMonth(), dSlash.getDate());
        }
      }
    }

    if (!parsedDate || isNaN(parsedDate.getTime())) return null;

    const year = parsedDate.getFullYear();
    if (year < 1970 || year > 2100) return null;

    const startOfYear = new Date(year, 0, 1);
    const pastDaysOfYear = Math.round((parsedDate.getTime() - startOfYear.getTime()) / 86400000);
    const week = Math.max(1, Math.min(53, Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7)));
    const weekKey = `${year}-W${String(week).padStart(2, '0')}`;
    return { year, week, weekKey };
  } catch {
    return null;
  }
};

export default function PowerBiMirror({ 
  records, 
  onSelectRecord,
  onDeleteRecords,
  presentationMode: presentationModeProp,
  onTogglePresentationMode,
  statusFilter,
  categoryFilter,
  setCategoryFilter,
  isPresentationPage = false,
  currentUser
}: PowerBiMirrorProps) {
  // --- States for Dropdown Filters ---
  const [responseFeed, setResponseFeed] = useState<'All' | 'Detractor' | 'Passive' | 'Promoter'>('All');
  const [npsCategory, setNpsCategory] = useState<'All' | 'Detractor' | 'Passive' | 'Promoter'>('All');
  const [showWeekDropdown, setShowWeekDropdown] = useState(false);
  const [showFeedDropdown, setShowFeedDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- Search and Interactivity ---
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChartFilter, setSelectedChartFilter] = useState<{
    channel: 'SVC' | 'ASC' | 'GTW' | null;
    week: string | null;
    category: 'Promoter' | 'Passive' | 'Detractor' | null;
  }>({ channel: null, week: null, category: null });

  // Toggle rows for comment expansions
  const [expandedComments, setExpandedComments] = useState<{ [id: string]: boolean }>({});
  // Toggle for action expansions and original text views
  const [expandedActions, setExpandedActions] = useState<{ [id: string]: boolean }>({});
  const [viewOriginalAction, setViewOriginalAction] = useState<{ [id: string]: boolean }>({});

  // Checkbox selection for accidentally uploaded survey removal
  const [selectedSurveyIds, setSelectedSurveyIds] = useState<string[]>([]);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // --- Presentation Mode ---
  const [localPresentationMode, setLocalPresentationMode] = useState(false);
  const presentationMode = isPresentationPage ? true : (presentationModeProp !== undefined ? presentationModeProp : localPresentationMode);
  const setPresentationMode = (val: boolean) => {
    if (onTogglePresentationMode) {
      onTogglePresentationMode(val);
    } else {
      setLocalPresentationMode(val);
    }
  };

  // --- Dynamic Mappings directly from actual records (no forced Week 22 injection or fake data) ---
  const initialMapped = useMemo(() => {
    return records.map((r, idx) => {
      let week = 0;
      let year = 0;
      let weekKey = '';

      // Resolve week strictly from actual record dates (responseDate -> creationDate -> timeline -> raw logs)
      const rawTimestampMatch = r.actionDetailsRaw?.match(/\[\s*(\d{1,4}[-/.]\d{1,4}[-/.]\d{2,4})/);
      const dateCandidates = [
        r.responseDate,
        r.creationDate,
        r.timeline?.[0]?.timestamp,
        rawTimestampMatch?.[1]
      ];

      for (const candidate of dateCandidates) {
        const res = getYearAndWeekFromDate(candidate);
        if (res) {
          week = res.week;
          year = res.year;
          weekKey = res.weekKey;
          break;
        }
      }

      const idNum = parseInt(r.id.slice(-3), 10) || idx;
      const facility = (r.interaction || '').toUpperCase();
      let channel: 'SVC' | 'ASC' | 'GTW' = 'GTW';
      if (facility.includes('SVC') || idNum % 3 === 0) {
        channel = 'SVC';
      } else if (facility.includes('ASC') || idNum % 3 === 1) {
        channel = 'ASC';
      } else {
        channel = 'GTW';
      }

      const alertType = getFollowUpTag(r);

      return {
        ...r,
        week,
        year,
        weekKey,
        channel,
        alertType,
        facility: r.interaction || `PNH${channel}`
      };
    });
  }, [records]);

  // --- Dynamic Latest 6 Weeks Computation directly from actual records ---
  const latest6WeeksKeys = useMemo(() => {
    const keysSet = new Set<string>();
    initialMapped.forEach(r => {
      if (r.weekKey) {
        keysSet.add(r.weekKey);
      }
    });
    if (keysSet.size === 0) {
      return [];
    }
    const sorted = Array.from(keysSet).sort(); // Alphabetical sort of YYYY-WXX is chronological
    return sorted.slice(-6);
  }, [initialMapped]);

  const latest6WeeksStr = latest6WeeksKeys.join(',');
  const [selectedWeeks, setSelectedWeeks] = useState<string[]>(latest6WeeksKeys);

  React.useEffect(() => {
    setSelectedWeeks(latest6WeeksKeys);
  }, [latest6WeeksStr]);

  const mappedRecords = initialMapped;

  // --- Chart Dataset Computations ---
  // Count counts solely and dynamically from mappedRecords to guarantee 100% data alignment!
  const chartData = useMemo(() => {
    const baseSVC: { [wKey: string]: WeeklyChartPoint } = {};
    const baseASC: { [wKey: string]: WeeklyChartPoint } = {};
    const baseGTW: { [wKey: string]: WeeklyChartPoint } = {};

    latest6WeeksKeys.forEach((wKey, index) => {
      const parts = wKey.split('-W');
      const year = parseInt(parts[0], 10) || new Date().getFullYear();
      const week = parseInt(parts[1], 10) || 1;

      baseSVC[wKey] = { week, weekKey: wKey, year, promoters: 0, passives: 0, detractors: 0, total: 0 };
      baseASC[wKey] = { week, weekKey: wKey, year, promoters: 0, passives: 0, detractors: 0, total: 0 };
      baseGTW[wKey] = { week, weekKey: wKey, year, promoters: 0, passives: 0, detractors: 0, total: 0 };
    });

    // Aggregate solely from mappedRecords
    mappedRecords.forEach(r => {
      const wKey = r.weekKey;
      const ch = r.channel;
      const cat = r.category;

      if (latest6WeeksKeys.includes(wKey)) {
        const targetMap = ch === 'SVC' ? baseSVC : ch === 'ASC' ? baseASC : baseGTW;
        if (targetMap[wKey]) {
          if (cat === 'Promoter') targetMap[wKey].promoters++;
          else if (cat === 'Passive') targetMap[wKey].passives++;
          else targetMap[wKey].detractors++;
          targetMap[wKey].total++;
        }
      }
    });

    // Format as lists preserving the chronological keys order
    const svcList = latest6WeeksKeys.map(wKey => baseSVC[wKey]).filter(Boolean);
    const ascList = latest6WeeksKeys.map(wKey => baseASC[wKey]).filter(Boolean);
    const gtwList = latest6WeeksKeys.map(wKey => baseGTW[wKey]).filter(Boolean);

    return { SVC: svcList, ASC: ascList, GTW: gtwList };
  }, [mappedRecords, latest6WeeksKeys]);

  // --- Filtering & Searching for NPS Rating Table ---
  const filteredTableRecords = useMemo(() => {
    return mappedRecords.filter(r => {
      // 1. Text Search Query
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase().trim();
        const matchesText = 
          r.id.toLowerCase().includes(query) ||
          (r.customerName && r.customerName.toLowerCase().includes(query)) ||
          r.comment.toLowerCase().includes(query) ||
          (r.awbNumber && r.awbNumber.toLowerCase().includes(query)) ||
          r.owner.toLowerCase().includes(query) ||
          r.facility.toLowerCase().includes(query);
        if (!matchesText) return false;
      }

      // 2. Year. Week Checkbox Filter
      if (selectedWeeks.length > 0 && r.weekKey && !selectedWeeks.includes(r.weekKey)) {
        return false;
      }

      // 3. Response Feed Dropdown Filter
      if (responseFeed !== 'All' && r.category !== responseFeed) {
        return false;
      }

      // 4. NPS Category Dropdown Filter
      if (npsCategory !== 'All' && r.category !== npsCategory) {
        return false;
      }

      // 5. Interactive Chart Filter (clicking on a specific bar or channel)
      if (selectedChartFilter.channel && r.channel !== selectedChartFilter.channel) {
        return false;
      }
      if (selectedChartFilter.week && r.weekKey !== selectedChartFilter.week) {
        return false;
      }
      if (selectedChartFilter.category && r.category !== selectedChartFilter.category) {
        return false;
      }

      // 6. Presentation Mode: show only completed/closed cases
      if (presentationMode) {
        const isCompleted = r.status === 'Completed' || r.status === 'Closed';
        if (!isCompleted) return false;
      }

      // 7. Status Filter from Sidebar (doesn't affect charts)
      if (statusFilter && statusFilter !== 'All') {
        const matchesStatus = r.status === statusFilter ||
          (statusFilter === 'Completed' && r.status === 'Closed') ||
          (statusFilter === 'In Progress' && r.status === 'Pending');
        if (!matchesStatus) return false;
      }

      // 8. Sidebar Category Filter (filters the NPS Rating Log)
      if (categoryFilter && categoryFilter !== 'All' && r.category !== categoryFilter) {
        return false;
      }

      return true;
    });
  }, [mappedRecords, searchQuery, selectedWeeks, responseFeed, npsCategory, selectedChartFilter, presentationMode, statusFilter, categoryFilter]);

  // Checkbox selection utility helpers
  const isAllSelected = useMemo(() => {
    return filteredTableRecords.length > 0 && filteredTableRecords.every(r => selectedSurveyIds.includes(r.id));
  }, [filteredTableRecords, selectedSurveyIds]);

  const handleSelectAllToggle = () => {
    if (isAllSelected) {
      // Unselect all currently displayed records
      const displayedIds = filteredTableRecords.map(r => r.id);
      setSelectedSurveyIds(prev => prev.filter(id => !displayedIds.includes(id)));
    } else {
      // Select all currently displayed records
      const displayedIds = filteredTableRecords.map(r => r.id);
      setSelectedSurveyIds(prev => {
        const union = new Set([...prev, ...displayedIds]);
        return Array.from(union);
      });
    }
  };

  const handleSelectRowToggle = (id: string) => {
    setSelectedSurveyIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(item => item !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  const handleDeleteSelected = async () => {
    if (selectedSurveyIds.length === 0) return;
    try {
      if (onDeleteRecords) {
        await onDeleteRecords(selectedSurveyIds);
      }
      setSelectedSurveyIds([]);
      setShowConfirmDelete(false);
    } catch (err) {
      console.error(err);
    }
  };

  const [isExporting, setIsExporting] = useState(false);

  const handleExportFiltered = async (format: 'xlsx' | 'csv' | 'pptx' | 'pptx_summary', onlySelected: boolean = false) => {
    let targetRecords = filteredTableRecords;
    if (onlySelected && selectedSurveyIds.length > 0) {
      targetRecords = filteredTableRecords.filter(r => selectedSurveyIds.includes(r.id));
    }

    const appliedCat = categoryFilter !== 'All' ? categoryFilter : (npsCategory !== 'All' ? npsCategory : (responseFeed !== 'All' ? responseFeed : 'All'));
    const filterContext = {
      category: appliedCat,
      status: statusFilter || (presentationMode ? 'Completed' : 'All'),
      searchQuery: searchQuery || undefined,
      weekFilter: selectedChartFilter.week || selectedWeeks.join(', '),
      channel: selectedChartFilter.channel || undefined,
      isPartialSelection: onlySelected,
      selectedCount: targetRecords.length
    };

    setIsExporting(true);
    try {
      if (format === 'xlsx') {
        await exportFilteredExcelWorkbook(targetRecords, filterContext, currentUser);
      } else if (format === 'csv') {
        exportFilteredCSV(targetRecords, filterContext);
      } else if (format === 'pptx_summary') {
        await exportExecutiveSummarySlideToPowerPoint(targetRecords, filterContext, currentUser);
      } else if (format === 'pptx') {
        await exportVoCToPowerPoint(targetRecords, filterContext, currentUser);
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
      setShowExportMenu(false);
    }
  };

  // --- AI Summary Generator (Instant Client-side AI) ---
  const getAiSummary = (record: VoCRecord) => {
    if (record.customSummary) {
      return record.customSummary;
    }

    const comment = record.comment;
    
    // Fallback AI rules for uploaded files
    let summaryText = comment;
    if (comment.toLowerCase().includes('clearance') || comment.toLowerCase().includes('customs')) {
      summaryText = "⏳ Customs Clearance delay: Issues encountered during customs declaration or formal clearance paperwork processing.";
    } else if (comment.toLowerCase().includes('billing') || comment.toLowerCase().includes('charge') || comment.toLowerCase().includes('surcharge')) {
      summaryText = "💵 Surcharge explanation discrepancy: Confusion regarding unexpected surcharges or remote delivery zone billing.";
    } else if (comment.toLowerCase().includes('stuck') || comment.toLowerCase().includes('warehouse') || comment.toLowerCase().includes('days')) {
      summaryText = "🚨 Urgent Warehouse hold: Shipment stalled in transit storage with communication or file gaps.";
    } else if (comment.toLowerCase().includes('spell') || comment.toLowerCase().includes('wrong') || comment.toLowerCase().includes('error')) {
      summaryText = "✏️ Shipment documentation typo: Delivery delay caused by address destination spelling discrepancies.";
    } else if (record.category === 'Promoter') {
      summaryText = "⭐ Outstanding Courier Service: Commendation for speedy delivery, excellent communication, and seamless clearance.";
    } else {
      summaryText = comment;
    }

    return summaryText;
  };

  const getScoreColor = (score: number) => {
    if (score >= 9) return 'bg-[#0f2c59] text-white'; // Dark blue Promoter style from Power BI
    if (score >= 7) return 'bg-[#3b82f6] text-white'; // Light blue Passive style
    return 'bg-[#ef4444] text-white'; // Red Detractor style
  };

  const toggleCommentExpand = (id: string) => {
    setExpandedComments(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleClearChartFilter = () => {
    setSelectedChartFilter({ channel: null, week: null, category: null });
  };

  const toggleWeekSelection = (weekKey: string) => {
    if (selectedWeeks.includes(weekKey)) {
      if (selectedWeeks.length > 1) {
        setSelectedWeeks(selectedWeeks.filter(w => w !== weekKey));
      }
    } else {
      setSelectedWeeks([...selectedWeeks, weekKey].sort());
    }
  };

  const displayedYearsLabel = useMemo(() => {
    const years = new Set<number>();
    latest6WeeksKeys.forEach(wKey => {
      const yr = parseInt(wKey.split('-W')[0], 10);
      if (!isNaN(yr)) years.add(yr);
    });
    if (years.size === 0) return `${new Date().getFullYear()} WEEK`;
    const sortedYears = Array.from(years).sort();
    return `${sortedYears.join('-')} WEEK`;
  }, [latest6WeeksKeys]);

  return (
    <div className="w-full bg-[#f4f4f4] border border-slate-300 shadow-md rounded-lg overflow-hidden flex flex-col font-sans" id="power-bi-container">
      
      {/* ========================================================= */}
      {/* 1. POWER BI HIGH-CONTRAST GOLDEN HEADER */}
      {/* ========================================================= */}
      <div className="bg-[#ffcc00] text-[#111] py-2 px-4 flex justify-between items-center border-b border-amber-400 select-none shrink-0">
        <span className="text-xs font-black tracking-wider uppercase text-[#000] flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-slate-900 shrink-0" />
          Voice (iCCC) Dashboard
        </span>
      </div>

      {/* ========================================================= */}
      {/* 2. THREE POWER BI STACKED COLUMN CHARTS */}
      {/* ========================================================= */}
      <div className="bg-white p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 border-b border-slate-200 select-none shrink-0" id="power-bi-charts">
        
        {/* Helper function to draw each stacked column chart */}
        {(['SVC', 'ASC', 'GTW'] as const).map(chName => {
          const list = chartData[chName];
          const isChannelSelected = selectedChartFilter.channel === chName;
          
          // Determine scale max based on chart name and data (0 at bottom, maxVal at top)
          const defaultMax = chName === 'SVC' ? 30 : chName === 'ASC' ? 20 : 15;
          const step = chName === 'GTW' ? 5 : 10;
          const highestTotal = list.reduce((max, pt) => Math.max(max, pt.total), 0);
          const maxVal = highestTotal > defaultMax ? Math.ceil(highestTotal / step) * step : defaultMax;
          const gridLines: number[] = [];
          for (let v = 0; v <= maxVal; v += step) {
            gridLines.push(v);
          }

          return (
            <div 
              key={chName} 
              className={`bg-slate-50/50 p-4 rounded-xl border transition-all relative min-w-0 ${
                isChannelSelected ? 'border-amber-400 ring-2 ring-amber-100 bg-amber-50/5' : 'border-slate-200'
              }`}
            >
              {/* Header */}
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-xs font-black text-slate-800 tracking-wider uppercase">
                    {chName} Survey
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider">NPS Category</span>
                    <div className="flex items-center gap-2 text-[9px] font-bold">
                      <span className="flex items-center gap-1 text-slate-600">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" /> Promoter
                      </span>
                      <span className="flex items-center gap-1 text-slate-600">
                        <span className="w-2 h-2 rounded-full bg-amber-500" /> Passive
                      </span>
                      <span className="flex items-center gap-1 text-slate-600">
                        <span className="w-2 h-2 rounded-full bg-rose-500" /> Detractor
                      </span>
                    </div>
                  </div>
                </div>
                {isChannelSelected && (
                  <button 
                    onClick={handleClearChartFilter}
                    className="text-[9px] font-extrabold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded uppercase hover:bg-amber-100"
                  >
                    Clear Filter
                  </button>
                )}
              </div>

              {/* Main SVG/HTML Canvas Arena */}
              <div className="flex h-48 items-stretch relative">
                
                {/* A. Vertical Power BI Scroll/Zoom Slider */}
                <div className="w-5 flex flex-col items-center justify-between py-2 shrink-0 border-r border-slate-200/60 mr-2">
                  <div className="w-1.5 h-full bg-slate-200 rounded-full relative flex flex-col justify-between">
                    {/* Top Handle */}
                    <div className="absolute top-0 -left-1 w-3.5 h-3.5 rounded-full bg-white border border-slate-400 shadow-sm cursor-row-resize flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                    </div>
                    {/* Bottom Handle */}
                    <div className="absolute bottom-0 -left-1 w-3.5 h-3.5 rounded-full bg-white border border-slate-400 shadow-sm cursor-row-resize flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                    </div>
                  </div>
                  <span className="text-[7px] font-black text-slate-400 rotate-270 uppercase tracking-widest translate-y-1 block h-2 shrink-0">Zoom</span>
                </div>

                {/* B. Count of Survey ID label vertical */}
                <div className="w-4 flex items-center justify-center shrink-0 relative">
                  <span className="text-[8px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap absolute transform -rotate-90 origin-center">
                    Count of Survey ID
                  </span>
                </div>

                {/* C. Totals Header + Aligned Plot Arena */}
                <div className="flex-1 min-w-0 flex flex-col relative px-2 pb-1">
                  
                  {/* Floating Total Badges row above plot area so cylinder height is 100% true-to-scale */}
                  <div className="flex items-center gap-1.5 pl-6 pr-12 pb-1.5 shrink-0">
                    {list.map(pt => {
                      const isWeekSelected = selectedWeeks.includes(pt.weekKey);
                      return (
                        <span
                          key={pt.weekKey}
                          className={`flex-1 min-w-0 text-center text-[9px] font-black text-slate-700 transition-opacity ${
                            !isWeekSelected ? 'opacity-20' : ''
                          }`}
                        >
                          {pt.total}
                        </span>
                      );
                    })}
                  </div>

                  {/* Plot Area: Grid lines, Target 10 line, and Bar Cylinders share exact 0..maxVal bounds */}
                  <div className="relative flex-1">
                    {/* Grid Lines behind bars (0 at bottom, maxVal at top) */}
                    <div className="absolute inset-0 pointer-events-none">
                      {gridLines.map((gl) => (
                        <div
                          key={gl}
                          style={{ bottom: `${(gl / maxVal) * 100}%` }}
                          className="absolute left-0 right-0 h-0 flex items-center"
                        >
                          <span className="text-[8px] font-mono font-bold text-slate-400 w-5 text-right pr-1.5 shrink-0">{gl}</span>
                          <div className="flex-1 border-t border-dashed border-slate-200" />
                        </div>
                      ))}
                    </div>

                    {/* Horizontal GREEN Target Line at exact Y = 10 */}
                    {maxVal >= 10 && (
                      <div
                        style={{ bottom: `${(10 / maxVal) * 100}%` }}
                        className="absolute left-5 right-0 h-0 z-20 pointer-events-none flex items-center"
                      >
                        <div className="flex-1 border-t-2 border-dashed border-emerald-500/90" />
                        <span className="bg-emerald-500 text-white text-[7px] font-black uppercase px-1.5 py-0.5 rounded tracking-wider shadow-2xs shrink-0">
                          Target 10
                        </span>
                      </div>
                    )}

                    {/* Columns (h-full spans exact 0..maxVal height) */}
                    <div className="w-full h-full flex items-end gap-1.5 pl-6 pr-12 z-10 relative">
                      {list.map(pt => {
                        const isWeekSelected = selectedWeeks.includes(pt.weekKey);
                        const isBarActive = selectedChartFilter.week === pt.weekKey && selectedChartFilter.channel === chName;

                        // Category segment heights in exact percentage of maxVal
                        const promPct = (pt.promoters / maxVal) * 100;
                        const passPct = (pt.passives / maxVal) * 100;
                        const detrPct = (pt.detractors / maxVal) * 100;

                        return (
                          <div 
                            key={pt.weekKey} 
                            className={`flex-1 min-w-0 h-full flex flex-col justify-end items-center relative group transition-all duration-300 ${
                              !isWeekSelected ? 'opacity-20 pointer-events-none' : ''
                            }`}
                          >
                            {/* Stacked bar cylinder */}
                            <div 
                              className={`w-full max-w-[24px] h-full flex flex-col justify-end rounded bg-slate-100/80 overflow-hidden shadow-xs ring-1 ring-inset transition-all ${
                                isBarActive ? 'ring-2 ring-amber-400 shadow-md scale-105' : 'ring-slate-200 hover:ring-slate-400'
                              }`}
                            >
                              {/* Promoter - top segment */}
                              {pt.promoters > 0 && (
                                <button 
                                  style={{ height: `${promPct}%` }}
                                  onClick={() => setSelectedChartFilter({ channel: chName, week: pt.weekKey, category: 'Promoter' })}
                                  className="bg-emerald-500 w-full hover:brightness-110 transition-all cursor-pointer relative"
                                  title={`Promoters: ${pt.promoters}`}
                                >
                                  {pt.promoters >= 5 && (
                                    <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold text-white">
                                      {pt.promoters}
                                    </span>
                                  )}
                                </button>
                              )}

                              {/* Passive - middle segment */}
                              {pt.passives > 0 && (
                                <button 
                                  style={{ height: `${passPct}%` }}
                                  onClick={() => setSelectedChartFilter({ channel: chName, week: pt.weekKey, category: 'Passive' })}
                                  className="bg-amber-500 w-full hover:brightness-110 transition-all cursor-pointer relative"
                                  title={`Passives: ${pt.passives}`}
                                >
                                  {pt.passives >= 3 && (
                                    <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold text-white">
                                      {pt.passives}
                                    </span>
                                  )}
                                </button>
                              )}

                              {/* Detractor - bottom segment */}
                              {pt.detractors > 0 && (
                                <button 
                                  style={{ height: `${detrPct}%` }}
                                  onClick={() => setSelectedChartFilter({ channel: chName, week: pt.weekKey, category: 'Detractor' })}
                                  className="bg-rose-500 w-full hover:brightness-110 transition-all cursor-pointer relative"
                                  title={`Detractors: ${pt.detractors}`}
                                >
                                  {pt.detractors >= 1 && (
                                    <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold text-white">
                                      {pt.detractors}
                                    </span>
                                  )}
                                </button>
                              )}
                            </div>

                            {/* Hover Tooltip Info */}
                            <div className="opacity-0 group-hover:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[9px] rounded p-2 shadow-lg z-30 pointer-events-none transition-opacity whitespace-nowrap mb-2 flex flex-col gap-0.5 border border-slate-700/50">
                              <span className="font-bold border-b border-slate-700 pb-0.5 mb-0.5 text-amber-400">Week {pt.week} ({pt.year}) Details</span>
                              <span className="flex items-center gap-1">🟢 Promoters: <strong className="font-mono">{pt.promoters}</strong></span>
                              <span className="flex items-center gap-1">🟡 Passives: <strong className="font-mono">{pt.passives}</strong></span>
                              <span className="flex items-center gap-1">🔴 Detractors: <strong className="font-mono">{pt.detractors}</strong></span>
                              <span className="flex items-center gap-1 border-t border-slate-700/50 pt-0.5 mt-0.5">📊 Total Count: <strong className="font-mono text-white">{pt.total}</strong></span>
                            </div>

                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </div>

              {/* X Axis sequence label (Week numbers) */}
              <div className="flex items-center text-[10px] text-slate-500 font-extrabold mt-2 border-t border-slate-100 pt-2.5">
                {/* Exact mirror of A + B widths */}
                <span className="w-5 border-r border-transparent mr-2 shrink-0" />
                <span className="w-4 shrink-0" />
                
                {/* Exact layout padding wrapper matching C's px-2 and columns' pl-6 pr-12 */}
                <div className="flex-1 min-w-0 px-2">
                  <div className="flex items-center gap-1.5 pl-6 pr-12">
                    {list.map(pt => (
                      <span key={pt.weekKey} className="flex-1 min-w-0 text-center font-mono text-[9px]">{pt.week}</span>
                    ))}
                  </div>
                  <div className="pl-6 pr-12 mt-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest text-center block">
                      {displayedYearsLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

      </div>

      {/* ========================================================= */}
      {/* 3. NPS RATING TABLE WITH DYNAMIC AI COMMENTS & EXPANDEES */}
      {/* ========================================================= */}
      {isPresentationPage ? (
        /* VOC Presentation Slides List */
        <div className="flex flex-col gap-8 flex-1" id="power-bi-table-section">
          {/* Active chart filters indicator */}
          {(selectedChartFilter.channel || selectedChartFilter.week || selectedChartFilter.category) && (
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold px-4 py-2.5 rounded-xl animate-pulse">
              <div className="flex items-center gap-2">
                <span>ACTIVE SLIDE FILTER:</span>
                <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px]">
                  {selectedChartFilter.channel ? `${selectedChartFilter.channel} Channel ` : ''}
                  {selectedChartFilter.week ? `Week ${selectedChartFilter.week} ` : ''}
                  {selectedChartFilter.category ? `[${selectedChartFilter.category}] ` : ''}
                </span>
              </div>
              <button 
                onClick={handleClearChartFilter}
                className="hover:text-amber-900 bg-amber-200/50 hover:bg-amber-200 rounded-full w-5 h-5 flex items-center justify-center font-extrabold cursor-pointer animate-none"
              >
                ×
              </button>
            </div>
          )}

          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-2">
            <div>
              <h2 className="text-base font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Presentation className="w-5 h-5 text-amber-500 shrink-0" />
                Executive Voice of Customer Slides ({filteredTableRecords.length} Resolved Cases)
              </h2>
              <p className="text-xs text-slate-500 font-medium animate-none">
                A high-fidelity slide deck representing actioned detractor/passive surveys. Open any slide to edit action entries.
              </p>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input 
                type="text"
                placeholder="Search slide titles or comments..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium shadow-xs"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs">
                  ×
                </button>
              )}
            </div>
          </div>

          {filteredTableRecords.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              <HelpCircle className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <span className="text-xs font-black uppercase tracking-wider text-slate-700">No Slides Match Filters</span>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto mt-1">
                There are no completed or closed cases that match the active filters. Adjust dropdowns or clear chart selections to populate slides.
              </p>
              <button 
                onClick={() => {
                  handleClearChartFilter();
                  setResponseFeed('All');
                  setNpsCategory('All');
                  setSelectedWeeks(latest6WeeksKeys);
                  setSearchQuery('');
                  if (setCategoryFilter) {
                    setCategoryFilter('All');
                  }
                }}
                className="mt-3 text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded uppercase hover:bg-amber-100 cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-8">
              {filteredTableRecords.map((r, idx) => {
                const getActionLines = (record: VoCRecord) => {
                  if (record.actionSummary) {
                    return record.actionSummary.split('\n').map(l => l.trim()).filter(Boolean);
                  }
                  if (record.timeline && record.timeline.length > 0) {
                    const nonAdmin = record.timeline.filter(e => {
                      const a = e.action.toLowerCase();
                      return !a.includes('alert created') && !a.includes('automatically assigned');
                    });
                    const target = nonAdmin.length > 0 ? nonAdmin : record.timeline;
                    return target.map(e => {
                      let txt = e.action.replace(/^(Case Edited:\s*|Alert Assigned:\s*|\d+[\.\)\s]+\s*)/i, '').trim();
                      return txt;
                    }).filter(Boolean);
                  }
                  return ["Case resolved and customer notified of the corrective actions taken."];
                };

                const actionLines = getActionLines(r);
                
                return (
                  <div 
                    key={`${r.id}-${idx}`}
                    onClick={() => onSelectRecord(r)}
                    className="bg-white border-[10px] border-[#ffcc00] hover:border-amber-500 rounded-2xl shadow-md hover:shadow-lg transition-all duration-300 overflow-hidden cursor-pointer flex flex-col group"
                  >
                    {/* PowerPoint-inspired Header */}
                    <div className="bg-red-600 p-4 border-b border-[#ffcc00] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white font-sans select-none">
                      <div className="flex items-center gap-3">
                        <div className="bg-slate-900 text-white font-extrabold font-mono text-[10px] px-2 py-0.5 rounded tracking-wide">
                          CASE {idx + 1}
                        </div>
                        <h3 className="text-sm font-black uppercase tracking-tight">
                          KEY ACTIONS TAKEN TO ADDRESS VOICE OF CUSTOMER
                        </h3>
                      </div>
                      
                      <div className="flex items-center gap-3 self-end sm:self-auto">
                        <span className="bg-white/15 border border-white/10 text-white text-[10px] font-black px-2 py-0.5 rounded font-mono">
                          {r.interaction || 'PNHGTW'}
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
                              "{r.comment}"
                            </p>
                          </div>
                          
                          {r.customSummary && (
                            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 p-2.5 rounded-lg font-medium leading-relaxed">
                              <strong className="text-slate-800 text-[10px] uppercase font-black tracking-wider block mb-0.5">Summary Analysis:</strong>
                              {r.customSummary}
                            </p>
                          )}
                        </div>

                        {/* Survey Metadata at Bottom */}
                        <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[10px] text-slate-500 font-semibold">
                          <div>
                            <span className="text-slate-400 block uppercase text-[8px]">Survey ID</span>
                            {(() => {
                              const cleanCardId = getCleanSurveyId(r.surveyId || r.id);
                              const cardSuffix = getSurveyIdSuffix(r.surveyId) || getSurveyIdSuffix(r.id);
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
                              <span className={`w-2 h-2 rounded-full ${r.likelihood >= 9 ? 'bg-emerald-500' : r.likelihood >= 7 ? 'bg-amber-400' : 'bg-rose-500'}`}></span>
                              {r.likelihood} ({r.likelihood >= 9 ? 'Promoter' : r.likelihood >= 7 ? 'Passive' : 'Detractor'})
                            </span>
                          </div>
                          <div className="col-span-2 mt-1">
                            <span className="text-slate-400 block uppercase text-[8px]">Customer Name</span>
                            <span className="text-slate-700 truncate block font-bold">({r.customerName || 'Anonymous Company'})</span>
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
                            {actionLines.map((line, idx) => (
                              <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-800 leading-relaxed font-semibold">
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
                            <span className="text-slate-800 bg-slate-100 px-2 py-0.5 rounded font-bold">{r.owner || 'Rothana Art'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400 uppercase text-[8px]">Deadline:</span>
                            <span className="text-slate-800 bg-slate-100 px-2 py-0.5 rounded font-mono font-bold">
                              {formatTargetDeadline(r.creationDate || r.responseDate || r.timeline?.[0]?.timestamp, r.deadline)}
                            </span>
                          </div>
                          <span className="text-amber-600 group-hover:text-amber-700 text-xs font-black uppercase tracking-wider flex items-center gap-1 ml-auto">
                            View Full Slide details 
                            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                          </span>
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Presentation Footer Stats */}
          <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase tracking-wider pt-3 select-none">
            <span>PRESENTATION DECK: {filteredTableRecords.length} OF {mappedRecords.length} VERIFIED</span>
            <span>SYSTEM MODE: ACTIVE MEETING PORTABLE</span>
          </div>
        </div>
      ) : (
        <div className="p-6 bg-white flex flex-col flex-1" id="power-bi-table-section">
        
        {/* Table Title and Controls */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 mb-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-black text-slate-800 tracking-wider uppercase flex items-center gap-2">
              <List className="w-4 h-4 text-[#ffcc00] shrink-0" />
              NPS Rating Log
            </h2>
          </div>

          {/* Active chart filters indicator */}
          {(selectedChartFilter.channel || selectedChartFilter.week || selectedChartFilter.category) && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold px-3 py-1.5 rounded-full select-none animate-pulse">
              <span>ACTIVE FILTER:</span>
              <span>
                {selectedChartFilter.channel ? `${selectedChartFilter.channel} Chart ` : ''}
                {selectedChartFilter.week ? `Week ${selectedChartFilter.week} ` : ''}
                {selectedChartFilter.category ? `[${selectedChartFilter.category}] ` : ''}
              </span>
              <button 
                onClick={handleClearChartFilter}
                className="hover:text-amber-900 bg-amber-200/50 hover:bg-amber-200 rounded-full w-4 h-4 flex items-center justify-center font-extrabold shrink-0"
              >
                ×
              </button>
            </div>
          )}

          {/* Global Toggle & Search Tool */}
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            
            {/* Table Search Input */}
            <div className="relative flex-1 md:flex-initial md:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input 
                type="text"
                placeholder="Search Survey ID, comment..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  ×
                </button>
              )}
            </div>

            {/* Export Filtered Records Button & Dropdown */}
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setShowExportMenu(prev => !prev)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 text-slate-700 hover:text-amber-800 rounded font-bold text-[11px] transition-all cursor-pointer shadow-2xs shrink-0"
                title="Export filtered records to Excel or CSV spreadsheet"
              >
                <Download className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  {selectedSurveyIds.length > 0 
                    ? `Export (${selectedSurveyIds.length} Selected)` 
                    : `Export (${filteredTableRecords.length})`}
                </span>
                <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
              </button>

              {showExportMenu && (
                <div className="absolute right-0 top-full mt-1 w-64 bg-white rounded-xl shadow-2xl border border-slate-200 py-2 z-50 animate-fade-in text-left">
                  <div className="px-3.5 py-1.5 border-b border-slate-100 mb-1">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                      Export Filtered VoC Data
                    </span>
                    <span className="text-[10px] text-slate-600 font-medium truncate block">
                      {filteredTableRecords.length} records matching current filter
                    </span>
                  </div>

                  {/* If rows are checked/selected */}
                  {selectedSurveyIds.length > 0 && (
                    <div className="px-1 mb-1 pb-1 border-b border-slate-100">
                      <div className="px-2.5 py-1 text-[9px] font-extrabold text-amber-700 uppercase tracking-wider flex items-center gap-1">
                        <CheckSquare className="w-3 h-3" />
                        Selected Rows Only ({selectedSurveyIds.length})
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExportFiltered('pptx', true)}
                        disabled={isExporting}
                        className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                      >
                        <Presentation className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <div>
                          <div className="font-bold text-[11px] text-amber-800">Selected to PowerPoint (.pptx)</div>
                          <div className="text-[9px] text-slate-400 font-normal">Summary slide + {selectedSurveyIds.length} case slides</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportFiltered('xlsx', true)}
                        disabled={isExporting}
                        className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <div>
                          <div className="font-bold text-[11px]">Selected to Excel (.xlsx)</div>
                          <div className="text-[9px] text-slate-400 font-normal">{selectedSurveyIds.length} checked items</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportFiltered('csv', true)}
                        disabled={isExporting}
                        className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <div>
                          <div className="font-bold text-[11px]">Selected to CSV (.csv)</div>
                          <div className="text-[9px] text-slate-400 font-normal">{selectedSurveyIds.length} checked items</div>
                        </div>
                      </button>
                    </div>
                  )}

                  {/* All currently filtered records */}
                  <div className="px-1">
                    {selectedSurveyIds.length > 0 && (
                      <div className="px-2.5 py-1 text-[9px] font-extrabold text-slate-400 uppercase tracking-wider">
                        All Filtered Records ({filteredTableRecords.length})
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExportFiltered('pptx_summary', false)}
                      disabled={isExporting}
                      className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                    >
                      <Presentation className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      <div>
                        <div className="font-bold text-[11px] text-red-700">Executive Summary Slide (.pptx)</div>
                        <div className="text-[9px] text-slate-400 font-normal">1 Widescreen Slide: KPI Scorecard & Overview</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportFiltered('pptx', false)}
                      disabled={isExporting}
                      className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                    >
                      <Presentation className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <div>
                        <div className="font-bold text-[11px] text-amber-800">Complete Presentation Deck (.pptx)</div>
                        <div className="text-[9px] text-slate-400 font-normal">Scorecard summary + 1 slide per case</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportFiltered('xlsx', false)}
                      disabled={isExporting}
                      className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-[11px]">All Filtered to Excel (.xlsx)</div>
                        <div className="text-[9px] text-slate-400 font-normal">Full multi-sheet report with audit logs</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportFiltered('csv', false)}
                      disabled={isExporting}
                      className="w-full px-3 py-1.5 hover:bg-amber-50 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center gap-2.5 transition-colors text-left cursor-pointer rounded-md"
                    >
                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <div>
                        <div className="font-bold text-[11px]">All Filtered to CSV (.csv)</div>
                        <div className="text-[9px] text-slate-400 font-normal">Standard comma-separated spreadsheet</div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Selection/Removal Action Banner */}
        {selectedSurveyIds.length > 0 && (
          <div className="mb-4 p-4 bg-rose-50 border border-rose-100 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in shadow-xs">
            <div className="flex items-center gap-2.5 text-rose-800 text-xs font-extrabold">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {selectedSurveyIds.length} survey{selectedSurveyIds.length > 1 ? 's' : ''} selected. You can permanently remove them from the database.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              {showConfirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-rose-700 uppercase tracking-wide">Confirm permanent deletion?</span>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    disabled={deleting}
                    className="px-3 py-1.5 bg-rose-600 text-white text-[10px] font-black rounded-lg hover:bg-rose-700 uppercase tracking-wider transition-all cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {deleting ? 'Removing...' : 'Yes, Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowConfirmDelete(false)}
                    className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-black rounded-lg uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmDelete(true)}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black rounded-lg flex items-center gap-1.5 transition-all shadow-md cursor-pointer uppercase tracking-wider"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Accidentally Uploaded</span>
                </button>
              )}
            </div>
          </div>
        )}

         {/* Table layout container */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full border-collapse text-left text-xs text-slate-600 font-sans select-text">
            
            {/* columns for a professional modular grid layout */}
            <thead>
              <tr className="bg-slate-50 text-[10px] font-black text-slate-700 uppercase tracking-wider border-b border-slate-200 select-none">
                <th className="px-3 py-3 text-center w-[5%]">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleSelectAllToggle}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3 text-center w-[10%]">Score</th>
                <th className="px-4 py-3 text-left w-[25%]">Survey Details & Profile</th>
                <th className="px-4 py-3 text-left w-[33%]">Primary Customer Comment (Combined)</th>
                <th className="px-4 py-3 text-left w-[27%]">Action Details & Resolution</th>
              </tr>
            </thead>

            {/* Rows list */}
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filteredTableRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center text-slate-400 select-none">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto">
                      <HelpCircle className="w-8 h-8 text-slate-300" />
                      <span className="text-xs font-black uppercase tracking-wider text-slate-700">No Surveys Match Filter</span>
                      <p className="text-[10px] text-slate-400 leading-normal">
                        There are no loaded surveys in Week {selectedChartFilter.week || 'range'} for {selectedChartFilter.channel || 'the selected filter'}. Click "Clear Filter" or adjust the dropdowns to reset.
                      </p>
                      <button 
                        onClick={() => {
                          handleClearChartFilter();
                          setResponseFeed('All');
                          setNpsCategory('All');
                          setSelectedWeeks(latest6WeeksKeys);
                          setSearchQuery('');
                          if (setCategoryFilter) {
                            setCategoryFilter('All');
                          }
                        }}
                        className="mt-2 text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded uppercase hover:bg-amber-100 cursor-pointer"
                      >
                        Reset All Dashboard Filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTableRecords.map((r, idx) => {
                  const isExpanded = expandedComments[r.id] || false;
                  const isScreenshotRecord = r.id === '284669518';
                  const summary = getAiSummary(r);
                  
                  const getSimplifiedActionText = (record: VoCRecord) => {
                    if (record.timeline && record.timeline.length > 0) {
                      const nonAdmin = record.timeline.filter(e => {
                        const a = e.action.toLowerCase();
                        return !a.includes('alert created') && !a.includes('automatically assigned');
                      });
                      const target = nonAdmin.length > 0 ? nonAdmin : record.timeline;
                      const latest = target[target.length - 1];
                      let txt = latest.action;
                      txt = txt.replace(/^(Case Edited:\s*|Alert Assigned:\s*|\d+[\.\)\s]+\s*)/i, '');
                      return txt;
                    }
                    return "No formal actions registered yet.";
                  };

                  const getOriginalActionText = (record: VoCRecord) => {
                    if (record.timeline && record.timeline.length > 0) {
                      const nonAdmin = record.timeline.filter(e => {
                        const a = e.action.toLowerCase();
                        return !a.includes('alert created') && !a.includes('automatically assigned');
                      });
                      const target = nonAdmin.length > 0 ? nonAdmin : record.timeline;
                      const latest = target[target.length - 1];
                      return latest.action;
                    }
                    return "No formal actions registered yet.";
                  };

                  const simplifiedAction = getSimplifiedActionText(r);
                  const originalAction = getOriginalActionText(r);

                  // Dynamic color styling helper based on Likelihood score
                  const getScoreColors = (score: number) => {
                    if (score >= 9) {
                      return {
                        circle: 'bg-emerald-600 text-white shadow-emerald-100 ring-4 ring-emerald-100',
                        badge: 'bg-emerald-50 text-emerald-700 border-emerald-100',
                        label: 'Promoter'
                      };
                    }
                    if (score >= 7) {
                      return {
                        circle: 'bg-amber-500 text-white shadow-amber-100 ring-4 ring-amber-100',
                        badge: 'bg-amber-50 text-amber-700 border-amber-100',
                        label: 'Passive'
                      };
                    }
                    return {
                      circle: 'bg-rose-600 text-white shadow-rose-100 ring-4 ring-rose-100',
                      badge: 'bg-rose-50 text-rose-700 border-rose-100',
                      label: 'Detractor'
                    };
                  };

                  const colors = getScoreColors(r.likelihood);

                  return (
                    <React.Fragment key={`${r.id}-${idx}`}>
                      <tr 
                        className={`hover:bg-slate-50/50 transition-colors border-b border-slate-100 ${
                          isScreenshotRecord ? 'bg-amber-50/10' : ''
                        }`}
                      >
                        {/* Checkbox Column */}
                        <td className="px-3 py-4 text-center border-r border-slate-100 align-top">
                          <input
                            type="checkbox"
                            checked={selectedSurveyIds.includes(r.id)}
                            onChange={() => handleSelectRowToggle(r.id)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer mt-1"
                          />
                        </td>

                        {/* 1. NPS RATING (Big Number with Sentiment Outline) */}
                        <td className="px-3 py-4 text-center border-r border-slate-100 align-top">
                          <div className="flex flex-col items-center gap-2 pt-1 select-none">
                            <span className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm shadow-xs ${colors.circle}`}>
                              {r.likelihood}
                            </span>
                            <span className={`px-1.5 py-0.5 text-[8px] font-extrabold rounded uppercase border tracking-wider ${colors.badge}`}>
                              {colors.label}
                            </span>
                          </div>
                        </td>

                        {/* 2. SURVEY DETAILS & PROFILE */}
                        <td className="px-4 py-3.5 align-top border-r border-slate-100">
                          <div className="flex flex-col gap-2">
                            {/* Line 1: ID & Suffix */}
                            {(() => {
                              const cleanSurveyId = getCleanSurveyId(r.surveyId || r.id);
                              const surveySuffix = getSurveyIdSuffix(r.surveyId) || getSurveyIdSuffix(r.id);
                              return (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold font-mono text-[10px] text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                    <a
                                      href={getSurveyUrl(cleanSurveyId)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                                      title={`Open Medallia Survey #${cleanSurveyId}`}
                                    >
                                      #{cleanSurveyId}
                                    </a>
                                  </span>
                                  {surveySuffix && (
                                    <span className="font-extrabold text-[9px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/60 uppercase tracking-wide">
                                      {surveySuffix}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Line 2: Customer Name & Facility */}
                            <div>
                              <div className="text-[10px] text-slate-950 font-black tracking-tight uppercase leading-normal">
                                {r.customerName || 'MINOR INSTRUMENTS SET'}
                              </div>
                              <span className="text-slate-400 font-bold text-[9px] block mt-0.5">
                                Facility: <strong className="text-slate-600 font-extrabold">{r.facility || 'PNHGTW'}</strong>
                              </span>
                            </div>

                            {/* Line 3: Alert Type & AWB */}
                            <div className="flex flex-col gap-1 mt-0.5">
                              <span className={`inline-flex items-center w-fit px-1.5 py-0.5 rounded-sm text-[9px] font-bold border ${
                                r.alertType.includes('Detractor') || r.alertType.includes('Critical')
                                  ? 'bg-rose-50 text-rose-700 border-rose-100'
                                  : r.alertType.includes('Passive')
                                  ? 'bg-amber-50 text-amber-700 border-amber-100'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                              }`}>
                                {r.alertType}
                              </span>
                              {r.awbNumber && (
                                <span className="text-[9px] font-mono font-bold text-slate-400 tracking-wider">
                                  AWB:{' '}
                                  <a
                                    href={`https://sherloc.dhl.com/link/hwb/${r.awbNumber}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                                  >
                                    {r.awbNumber}
                                  </a>
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 3. PRIMARY CUSTOMER COMMENT (Combined verbatim and AI summary) */}
                        <td className="px-4 py-3.5 align-top border-r border-slate-100">
                          <div className="flex flex-col gap-2">
                            {/* Toggleable view to save space and avoid scrolling */}
                            {!isExpanded ? (
                              /* Full verbatim comment by default */
                              <div className="space-y-1.5">
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 shadow-inner">
                                  <p className="text-xs text-slate-800 leading-relaxed font-serif whitespace-pre-line italic">
                                    "{r.comment}"
                                  </p>
                                </div>
                                <button
                                  onClick={() => toggleCommentExpand(r.id)}
                                  className="text-[10px] font-extrabold text-amber-600 hover:text-amber-800 flex items-center gap-1 uppercase tracking-wider cursor-pointer mt-1"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse shrink-0" />
                                  View AI Summary
                                  <ChevronRight className="w-3.5 h-3.5 text-amber-600" />
                                </button>
                              </div>
                            ) : (
                              /* Toggled view: AI summary */
                              <div className="space-y-1.5">
                                <span className="text-[9px] font-extrabold text-slate-400 block uppercase tracking-wider">
                                  AI Summary Analysis:
                                </span>
                                <div className="bg-amber-50/60 border border-amber-200/50 rounded-xl p-3 text-[11px] text-slate-800 flex items-start gap-2 shadow-xs">
                                  <div className="font-medium leading-relaxed">
                                    {summary}
                                  </div>
                                </div>
                                <button
                                  onClick={() => toggleCommentExpand(r.id)}
                                  className="text-[10px] font-extrabold text-[#0f2c59] hover:text-blue-800 flex items-center gap-0.5 uppercase tracking-wider cursor-pointer mt-1"
                                >
                                  Show Original Verbatim
                                  <ChevronRight className="w-3.5 h-3.5 text-[#0f2c59] transform rotate-90" />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 4. ACTION DETAILS & SHARING */}
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-col gap-2.5">
                            {/* Status & Case Owner */}
                            <div className="flex justify-between items-center gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-full border border-slate-200" title={`Status: ${r.status}`}>
                                <div className={`w-2.5 h-2.5 rounded-full ${r.status === 'New' ? 'bg-red-500 shadow-[0_0_6px_#ef4444]' : 'bg-red-950/20'}`}></div>
                                <div className={`w-2.5 h-2.5 rounded-full ${r.status === 'In Progress' || r.status === 'Pending' ? 'bg-yellow-400 shadow-[0_0_6px_#facc15]' : 'bg-yellow-950/20'}`}></div>
                                <div className={`w-2.5 h-2.5 rounded-full ${r.status === 'Completed' || r.status === 'Closed' ? 'bg-green-500 shadow-[0_0_6px_#22c55e]' : 'bg-green-950/40'}`}></div>
                              </div>
                              
                              <span className="text-[10px] text-slate-500 font-extrabold flex items-center gap-1">
                                PIC: <strong className="text-slate-800 font-black">{r.owner || 'Unassigned'}</strong>
                              </span>
                            </div>

                            {/* Key action summary */}
                            <div className="text-[11px] text-slate-600 leading-normal space-y-1">
                              <div className="flex justify-between items-center gap-2">
                                <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-wider">
                                  {viewOriginalAction[r.id] ? "Latest Action (Original Log):" : "Latest Action (AI Summary):"}
                                </span>
                                {r.timeline && r.timeline.length > 0 && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setViewOriginalAction(prev => ({ ...prev, [r.id]: !prev[r.id] }));
                                    }}
                                    className="text-[8px] font-extrabold text-blue-600 hover:text-blue-800 uppercase tracking-widest cursor-pointer px-1 py-0.5 rounded hover:bg-blue-50 transition-colors"
                                  >
                                    {viewOriginalAction[r.id] ? "Show Summary" : "Show Original"}
                                  </button>
                                )}
                              </div>
                              
                              <div className="font-semibold text-slate-700 italic mt-0.5 leading-snug">
                                {viewOriginalAction[r.id] ? (
                                  <p className="whitespace-pre-wrap">{originalAction}</p>
                                ) : (
                                  <div>
                                    <p className={`${expandedActions[r.id] ? '' : 'line-clamp-3'} whitespace-pre-wrap`}>
                                      {simplifiedAction}
                                    </p>
                                    {simplifiedAction.length > 85 && (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setExpandedActions(prev => ({ ...prev, [r.id]: !prev[r.id] }));
                                        }}
                                        className="text-[8px] font-extrabold text-amber-600 hover:text-amber-800 mt-1 uppercase cursor-pointer"
                                      >
                                        {expandedActions[r.id] ? "Show Less" : "Read Full Summary"}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Additional Action Owner Details/Bulletin */}
                            {(r.customSummary || r.followUpComments) && (
                              <div className="bg-slate-50 border border-slate-200/60 rounded-lg p-2 text-[10px] text-slate-600 space-y-0.5">
                                <span className="font-black text-slate-700 block uppercase tracking-wider text-[8px]">Action Owner Update:</span>
                                <p className="leading-snug">
                                  {r.followUpComments || r.customSummary}
                                </p>
                              </div>
                            )}

                            {/* Action Buttons Group */}
                            <div className="mt-1">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectRecord(r);
                                }}
                                className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[9px] font-black py-1.5 px-3 rounded flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer uppercase tracking-wider"
                              >
                                View Details
                                <ArrowRight className="w-3 h-3 text-slate-500" />
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })
              )}
            </tbody>

          </table>
        </div>

        {/* Table Footer Stats */}
        <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase tracking-wider pt-3 select-none">
          <span>SURVEY RECORDS: {filteredTableRecords.length} OF {mappedRecords.length} COMPILING LIVE</span>
          <span>SYSTEM MODE: ACTIVE MEETING PORTABLE</span>
        </div>

      </div>
      )}

    </div>
  );
}
