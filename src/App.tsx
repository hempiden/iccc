import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { 
  FileSpreadsheet, MessageSquare, ShieldAlert, Shield, Award, Sparkles, 
  RefreshCw, RotateCcw, Truck, HelpCircle, User, Users, Activity, TrendingUp, Calendar, LogOut,
  Presentation, Bell, Mail, Database, Upload, Lock, Link2, Check, X
} from 'lucide-react';
import { VoCRecord, ActionOwner } from './types';
import { sampleRecords } from './sampleData';
import ExcelUploader from './components/ExcelUploader';
import SurveyList from './components/SurveyList';
import CompactSidebarList from './components/CompactSidebarList';
import PhoneAuthLogin from './components/PhoneAuthLogin';
import UserProfileModal from './components/UserProfileModal';
import NotificationCenter, { CommentNotification } from './components/NotificationCenter';
import { auth } from './utils/firebase';
import ScreenLoading from './components/ScreenLoading';

// Big screens are downloaded only when they are opened, so the first page
// (login, list, upload) loads much faster.
const ExecutiveOverview = lazy(() => import('./components/ExecutiveOverview'));
const CustomerDetail = lazy(() => import('./components/CustomerDetail'));
const PowerBiMirror = lazy(() => import('./components/PowerBiMirror'));
const PresentationMode = lazy(() => import('./components/PresentationMode'));
const ColleagueManager = lazy(() => import('./components/ColleagueManager'));
const SuperadminPanel = lazy(() => import('./components/SuperadminPanel'));
const TextAnalyticsDashboard = lazy(() =>
  import('./components/TextAnalyticsDashboard').then((m) => ({ default: m.TextAnalyticsDashboard }))
);
import { ensureUserProfile } from './services/accounts';
import { fetchVoCRecords, saveVoCRecord, batchSaveVoCRecords, appendVoCRecords, seedUserSampleData, deleteVoCRecords } from './data/surveyStore';
import { clearLegacySharedStorage, getUserNotificationsStorageKey, getUserDashboardDatesKey } from './data/storageKeys';
import { DateWindow, readDateWindow, resolveDateWindow } from './data/caseWork';
import { CaseWork, applyCaseWork, caseWorkToSync, fetchCaseWork, saveCaseWorkMany } from './data/caseWorkCloud';
import { recordWithoutOrgTag } from './utils/orgTag';
import { healRecordTimeline, facilityOf, FACILITY_CHIPS, getCleanSurveyId } from './utils/parser';
import { parseRoute, routePath, routeTitle, Route, OverviewSection, AnalyticsTab, CaseView } from './utils/routes';
import { exportMasterExcelWorkbook } from './utils/excelDatabase';

// Helper to sanitize database loaded date fields that might contain Excel serial formats (e.g. "45980")
const sanitizeExcelDateString = (val: string | undefined): string | undefined => {
  if (!val) return val;
  const trimmed = val.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial > 1000 && serial < 100000) {
      const date = new Date((serial - 25569) * 86400 * 1000);
      if (!isNaN(date.getTime())) {
        const yyyy = date.getFullYear();
        if (yyyy >= 1970 && yyyy <= 2100) {
          const mm = String(date.getMonth() + 1).padStart(2, '0');
          const dd = String(date.getDate()).padStart(2, '0');
          return `${yyyy}-${mm}-${dd}`;
        }
      }
    }
  }
  return val;
};

// Helper to get time representation of a record's response/creation date
const getRecordTime = (r: VoCRecord): number => {
  let dateStr = r.responseDate || r.creationDate;
  if (!dateStr) return 0;
  
  const trimmed = dateStr.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial > 1000 && serial < 100000) {
      return (serial - 25569) * 86400 * 1000;
    }
  }

  // Handle DD/MM/YYYY or YYYY-MM-DD
  const dmyRegex = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/;
  const ymdRegex = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/;

  let match = trimmed.match(ymdRegex);
  if (match) {
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10) - 1;
    const d = parseInt(match[3], 10);
    const hr = match[4] ? parseInt(match[4], 10) : 0;
    const min = match[5] ? parseInt(match[5], 10) : 0;
    const sec = match[6] ? parseInt(match[6], 10) : 0;
    const date = new Date(y, m, d, hr, min, sec);
    if (!isNaN(date.getTime())) return date.getTime();
  }

  match = trimmed.match(dmyRegex);
  if (match) {
    const p1 = parseInt(match[1], 10);
    const p2 = parseInt(match[2], 10);
    let y = parseInt(match[3], 10);
    if (y < 100) {
      y += y < 50 ? 2000 : 1900;
    }

    let day = p1;
    let month = p2;
    if (p2 > 12) {
      day = p2;
      month = p1;
    } else if (p1 <= 12 && p2 <= 12) {
      day = p1;
      month = p2;
    }

    const hr = match[4] ? parseInt(match[4], 10) : 0;
    const min = match[5] ? parseInt(match[5], 10) : 0;
    const sec = match[6] ? parseInt(match[6], 10) : 0;
    
    const date = new Date(y, month - 1, day, hr, min, sec);
    if (!isNaN(date.getTime())) return date.getTime();
  }

  try {
    const cleaned = dateStr.replace(/-/g, '/');
    const parsed = Date.parse(cleaned);
    if (!isNaN(parsed)) {
      const year = new Date(parsed).getFullYear();
      if (year >= 1970 && year <= 2100) {
        return parsed;
      }
    }
  } catch (e) {}

  return 0;
};

export default function App() {
  const [records, setRecords] = useState<VoCRecord[]>([]);
  const [loadingDb, setLoadingDb] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  // The team's case work (board stage, actions, status, deadline, PIC) is kept in
  // Firestore by user + survey ID so a re-upload never loses it. Survey data stays local.
  const caseWorkRef = useRef<{ uid: string | null; loaded: boolean; map: Map<string, CaseWork> }>({ uid: null, loaded: false, map: new Map() });
  const CLOUD_WARNING = 'Could not reach the cloud to save your case work (board stage, actions, status, deadline, PIC). It is saved on this computer; it will be copied to the cloud next time you sign in.';

  /** Loads this user's saved case work once. Returns false if the cloud can't be reached. */
  const ensureCaseWork = async (uid: string): Promise<boolean> => {
    const cw = caseWorkRef.current;
    if (cw.uid !== uid) caseWorkRef.current = { uid, loaded: false, map: new Map() };
    if (caseWorkRef.current.loaded) return true;
    try {
      const map = await fetchCaseWork(uid);
      if (caseWorkRef.current.uid !== uid) return false;
      caseWorkRef.current = { uid, loaded: true, map };
      return true;
    } catch (e) {
      console.error('Could not load case work from the cloud:', e);
      return false;
    }
  };

  /** Puts the saved case work back on surveys (unless the file is our own backup). */
  const withCaseWork = (recs: VoCRecord[]): VoCRecord[] => {
    const { map } = caseWorkRef.current;
    if (map.size === 0) return recs.map(recordWithoutOrgTag);
    return recs.map(r => recordWithoutOrgTag(applyCaseWork(r, map.get(String(r.id)))));
  };

  /** Saves to the cloud any case work that isn't there yet or changed. */
  const syncCaseWork = async (uid: string, recs: VoCRecord[]): Promise<void> => {
    if (!(await ensureCaseWork(uid))) throw new Error('cloud unavailable');
    const todo = caseWorkToSync(recs, caseWorkRef.current.map);
    if (todo.length === 0) return;
    await saveCaseWorkMany(uid, todo);
    todo.forEach(w => caseWorkRef.current.map.set(w.surveyId, w));
  };
  const [currentUser, setCurrentUser] = useState<ActionOwner | null>(null);

  // The page address decides what opens first, so a copied link lands on the same page.
  const [initialAddress] = useState(() => parseRoute(window.location.pathname, window.location.search));
  const initialRoute = initialAddress.route;
  const initialFilters = 'filters' in initialRoute ? initialRoute.filters : {};

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [showColleagueManager, setShowColleagueManager] = useState(false);
  const [showSuperadminPanel, setShowSuperadminPanel] = useState(initialRoute.page === 'admin');
  const [superadminTab, setSuperadminTab] = useState<'otp' | 'sharepoint' | 'users' | 'database'>(
    initialRoute.page === 'admin' ? initialRoute.tab : 'users'
  );
  const [showUserProfileModal, setShowUserProfileModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytics' | 'upload'>(
    initialRoute.page === 'analytics' ? 'analytics' : initialRoute.page === 'upload' ? 'upload' : 'dashboard'
  );
  const [overviewSection, setOverviewSection] = useState<OverviewSection>(
    initialRoute.page === 'dashboard' ? initialRoute.section : 'all'
  );
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTab>(
    initialRoute.page === 'analytics' ? initialRoute.tab : 'top_bottom'
  );
  // Set while the address is /cases or /cases/board; null on the plain dashboard.
  const [casesView, setCasesView] = useState<CaseView | null>(initialRoute.page === 'cases' ? initialRoute.view : null);
  // A survey named in the address, waiting for the survey data to load.
  const [pendingSurvey, setPendingSurvey] = useState<{ surveyId: string; row?: string } | null>(
    initialRoute.page === 'survey' ? { surveyId: initialRoute.surveyId, row: initialRoute.row } : null
  );
  const [missingSurvey, setMissingSurvey] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Notifications states and handlers (strictly scoped per userId)
  const [readNotifications, setReadNotifications] = useState<string[]>([]);

  // Subscribe to Firebase Authentication state so every user gets a verified UID & isolated bucket
  useEffect(() => {
    clearLegacySharedStorage();
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setRecords([]);
        setSelectedRecordId(null);
        setReadNotifications([]);
        setDbError(null);
        setLoadingDb(false);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await ensureUserProfile(fbUser);
        setCurrentUser(profile);
        setDbError(null);
      } catch (err) {
        console.error('Error initializing authenticated user profile:', err);
        setDbError('Could not initialize your workspace profile. Please sign in again.');
        setCurrentUser(null);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const notifications = useMemo(() => {
    if (!currentUser) return [];
    const list: CommentNotification[] = [];
    const lowerUser = currentUser.username.toLowerCase();
    const lowerName = currentUser.fullName.toLowerCase();
    const lowerRole = currentUser.role.toLowerCase();

    records.forEach(r => {
      if (r.comments) {
        r.comments.forEach(c => {
          // Do not notify of own comments
          if (c.author.toLowerCase() === lowerName || c.author.toLowerCase() === lowerUser) {
            return;
          }

          const txt = c.text.toLowerCase();
          const isOwner = r.owner && (r.owner.toLowerCase() === lowerUser || r.owner.toLowerCase() === lowerName);
          const hasMention = txt.includes('@' + lowerUser) || 
                            txt.includes('@' + lowerName.replace(/\s+/g, '')) || 
                            txt.includes(lowerName) ||
                            txt.includes(lowerRole);

          if (isOwner || hasMention) {
            list.push({
              id: `${r.id}-${c.id}`,
              recordId: r.id,
              recordOwner: r.owner,
              awbNumber: r.awbNumber,
              customerName: r.customerName,
              commentId: c.id,
              commentAuthor: c.author,
              commentRole: c.role,
              commentText: c.text,
              timestamp: c.timestamp,
              isMention: hasMention
            });
          }
        });
      }
    });

    // Sort by timestamp descending
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [records, currentUser]);

  const unreadCount = useMemo(() => {
    return notifications.filter(n => !readNotifications.includes(n.id)).length;
  }, [notifications, readNotifications]);

  const handleMarkAsRead = (id: string) => {
    setReadNotifications(prev => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      if (currentUser?.id) {
        localStorage.setItem(getUserNotificationsStorageKey(currentUser.id), JSON.stringify(next));
      }
      return next;
    });
  };

  const handleMarkAllAsRead = () => {
    const ids = notifications.map(n => n.id);
    setReadNotifications(ids);
    if (currentUser?.id) {
      localStorage.setItem(getUserNotificationsStorageKey(currentUser.id), JSON.stringify(ids));
    }
  };

  const handleLoadSampleIntoMyBucket = async () => {
    if (!currentUser?.id) return;
    setLoadingDb(true);
    setDbError(null);
    try {
      const seeded = await seedUserSampleData(currentUser.id, sampleRecords);
      const sanitized = seeded.map(r => {
        const healed = healRecordTimeline(r);
        return {
          ...healed,
          responseDate: sanitizeExcelDateString(healed.responseDate),
          creationDate: sanitizeExcelDateString(healed.creationDate)
        };
      });
      setRecords(sanitized);
      setSelectedRecordId(null);
    } catch (err) {
      console.error('Error loading sample records into user bucket:', err);
      setDbError('Failed to load sample records into your private bucket. Please try again.');
    } finally {
      setLoadingDb(false);
    }
  };

  // Load ONLY the authenticated user's own private bucket records (never shows another user's data)
  useEffect(() => {
    if (!authReady || !currentUser?.id) return;

    let cancelled = false;
    setLoadingDb(true);
    setDbError(null);
    setSelectedRecordId(null);

    try {
      const savedNotifs = localStorage.getItem(getUserNotificationsStorageKey(currentUser.id));
      setReadNotifications(savedNotifs ? JSON.parse(savedNotifs) : []);
    } catch {
      setReadNotifications([]);
    }

    const uid = currentUser.id;
    Promise.all([fetchVoCRecords(uid), ensureCaseWork(uid)])
      .then(async ([data, cloudOk]) => {
        if (cancelled) return;
        const local = data.map(r => {
          const healed = healRecordTimeline(r);
          return {
            ...healed,
            ownerId: currentUser.id,
            responseDate: sanitizeExcelDateString(healed.responseDate),
            creationDate: sanitizeExcelDateString(healed.creationDate)
          };
        });
        const sanitized = withCaseWork(local);
        setRecords(sanitized);
        setLoadingDb(false);
        if (!cloudOk) {
          setDbError(CLOUD_WARNING);
          return;
        }
        // First time: copy the case work already done on this computer to the cloud
        try {
          await syncCaseWork(uid, sanitized);
        } catch (e) {
          console.error('Could not copy case work to the cloud:', e);
          if (!cancelled) setDbError(CLOUD_WARNING);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error loading user private bucket records:', err);
        setRecords([]);
        setDbError('Unable to read your private data bucket right now. Please try refreshing.');
        setLoadingDb(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, currentUser?.id]);

  // Dynamic Date Bounds Extraction
  const dateTimes = React.useMemo(() => {
    return records.map(r => {
      const t = getRecordTime(r);
      return { record: r, time: t };
    }).filter(x => x.time > 0);
  }, [records]);

  const minTime = React.useMemo(() => {
    if (dateTimes.length === 0) return new Date('2026-03-01').getTime();
    return Math.min(...dateTimes.map(x => x.time));
  }, [dateTimes]);

  const maxTime = React.useMemo(() => {
    if (dateTimes.length === 0) return new Date('2026-07-01').getTime();
    return Math.max(...dateTimes.map(x => x.time));
  }, [dateTimes]);

  const safeMin = minTime;
  const safeMax = maxTime === minTime ? minTime + 86400000 : maxTime;

  // Active Slider Ranges
  // Date window, remembered per user on this computer. An end left at the
  // edge of the data stays open, so new uploads are included automatically.
  const datesKey = currentUser?.id ? getUserDashboardDatesKey(currentUser.id) : null;
  const [savedDates, setSavedDates] = useState<DateWindow>({ start: null, end: null });
  React.useEffect(() => {
    let raw: string | null = null;
    try { raw = datesKey ? localStorage.getItem(datesKey) : null; } catch { raw = null; }
    setSavedDates(readDateWindow(raw));
  }, [datesKey]);
  const { start: sliderStart, end: sliderEnd } = resolveDateWindow(savedDates, safeMin, safeMax);
  const saveDates = (change: Partial<DateWindow>) => {
    setSavedDates(prev => {
      const next = { ...prev, ...change };
      if (datesKey) {
        try {
          if (next.start === null && next.end === null) localStorage.removeItem(datesKey);
          else localStorage.setItem(datesKey, JSON.stringify(next));
        } catch { /* storage blocked: the filter still works for this visit */ }
      }
      return next;
    });
  };
  const setSliderStart = (val: number) => saveDates({ start: val <= safeMin ? null : val });
  const setSliderEnd = (val: number) => saveDates({ end: val >= safeMax ? null : val });
  const [statusFilter, setStatusFilter] = useState<'All' | 'New' | 'In Progress' | 'Completed'>(initialFilters.status ?? 'All');
  const [channelFilter, setChannelFilter] = useState<string>('All');
  const [transactionFilter, setTransactionFilter] = useState<string>(initialFilters.transaction ?? 'All');
  const [facilityFilter, setFacilityFilter] = useState<string>(initialFilters.facility ?? 'All');
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  // Full-screen slide show of the dashboard (summary → facility → topics → each closed case).
  const [showSlideShow, setShowSlideShow] = useState(initialRoute.page === 'present');
  const [slideShowDownload, setSlideShowDownload] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Promoter' | 'Passive' | 'Detractor'>(initialFilters.nps ?? 'All');


  // Extract unique Response Feedback Channels dynamically
  const uniqueChannels = React.useMemo(() => {
    const channels = new Set<string>();
    records.forEach(r => {
      if (r.responseFeedbackChannel) {
        channels.add(r.responseFeedbackChannel);
      }
    });
    return Array.from(channels).sort();
  }, [records]);

  // Interaction Facilities in the data (PNHSVC, PNHASC, PNHGTW…), for the facility slicer
  const uniqueFacilities = React.useMemo(() => {
    // Only the four Phnom Penh facilities get a chip; everything else is only under "All".
    const set = new Set<string>();
    records.forEach(r => set.add(facilityOf(r)));
    return FACILITY_CHIPS.filter(f => set.has(f));
  }, [records]);

  // Extract unique Transaction Names dynamically
  const uniqueTransactions = React.useMemo(() => {
    const txSet = new Set<string>();
    records.forEach(r => {
      const name = r.transactionName || r.transaction;
      if (name && name.trim()) {
        txSet.add(name.trim());
      }
    });
    if (txSet.size === 0) {
      // Default DHL Standard Transaction Names
      [
        'Pickup by Courier',
        'Pickup Exception',
        'Drop-off at Service Point',
        'Self-Collection at Service Point',
        'Delivery by Courier',
        'Delivery Exception',
        'Delivery Notification',
        'Delivery Change by Employee',
        'Duties and Taxes Payment to Employee',
        'Delivery Management via Self-Service'
      ].forEach(t => txSet.add(t));
    }
    return Array.from(txSet).sort();
  }, [records]);

  // Dynamic Timeline, Channel & Transaction Filtering (No Status Filtering) - used for Charts
  const filteredByTimelineAndChannel = React.useMemo(() => {
    return records.filter(r => {
      const t = getRecordTime(r);
      const inTimeline = t === 0 || (t >= sliderStart && t <= sliderEnd);
      const matchesChannel = channelFilter === 'All' || r.responseFeedbackChannel === channelFilter;
      const matchesFacility = facilityFilter === 'All' || facilityOf(r) === facilityFilter;
      const matchesTx = transactionFilter === 'All' || 
        r.transactionName === transactionFilter || 
        r.transaction === transactionFilter;
      
      return inTimeline && matchesChannel && matchesFacility && matchesTx;
    });
  }, [records, sliderStart, sliderEnd, channelFilter, facilityFilter, transactionFilter]);

  // Presentation mode has its own single date filter, so it gets every date here.
  const filteredByChannelOnly = React.useMemo(() => records.filter(r =>
    (channelFilter === 'All' || r.responseFeedbackChannel === channelFilter) &&
    (facilityFilter === 'All' || facilityOf(r) === facilityFilter) &&
    (transactionFilter === 'All' || r.transactionName === transactionFilter || r.transaction === transactionFilter),
  ), [records, channelFilter, facilityFilter, transactionFilter]);

  // Dynamic Timeline & Status & Channel & Transaction Filtering - used for Lists, Sidebars and Tables
  const filteredByTimeline = React.useMemo(() => {
    return filteredByTimelineAndChannel.filter(r => {
      const matchesStatus = statusFilter === 'All' || 
        r.status === statusFilter ||
        (statusFilter === 'Completed' && r.status === 'Closed') ||
        (statusFilter === 'In Progress' && r.status === 'Pending');
      
      return matchesStatus;
    });
  }, [filteredByTimelineAndChannel, statusFilter]);

  // Synchronize record updates to ONLY the active user's private Firestore bucket
  const handleUpdateRecord = async (updatedRecord: VoCRecord) => {
    if (!currentUser?.id) return;
    const ownedRecord: VoCRecord = { ...updatedRecord, ownerId: currentUser.id };
    const nextRecords = records.map(r => r.id === ownedRecord.id ? ownedRecord : r);
    setRecords(nextRecords);
    
    try {
      const saved = await saveVoCRecord(currentUser.id, ownedRecord);
      setRecords(prev => prev.map(r => r.id === ownedRecord.id ? saved : r));
      syncCaseWork(currentUser.id, [saved]).catch((e) => {
        console.error('Could not save case work to the cloud:', e);
        setDbError(CLOUD_WARNING);
      });
      // Automatically trigger Power Automate webhook if configured
    } catch (e) {
      console.error('Failed to sync updated record to private bucket:', e);
      setDbError('Failed to save your record edit on this computer.');
    }
  };

  // Delete records from ONLY the active user's private bucket
  const handleDeleteRecords = async (idsToDelete: string[]) => {
    if (!currentUser?.id) return;
    try {
      setLoadingDb(true);
      await deleteVoCRecords(currentUser.id, idsToDelete);
      setRecords(prev => prev.filter(r => !idsToDelete.includes(r.id)));
      if (selectedRecordId && idsToDelete.includes(selectedRecordId)) {
        setSelectedRecordId(null);
      }
    } catch (e) {
      console.error('Failed to delete selected records:', e);
      setDbError('Failed to delete selected surveys from your private bucket.');
    } finally {
      setLoadingDb(false);
    }
  };

  // Find the currently selected record
  const selectedRecord = React.useMemo(() => {
    return records.find(r => r.id === selectedRecordId) || null;
  }, [records, selectedRecordId]);

  /** After an upload: save new or restored case work (e.g. from a backup file) to the cloud. */
  const afterUploadSync = (uid: string, recs: VoCRecord[], cloudOk: boolean) => {
    if (!cloudOk) {
      setDbError(CLOUD_WARNING);
      return;
    }
    syncCaseWork(uid, recs).catch((e) => {
      console.error('Could not save case work to the cloud:', e);
      setDbError(CLOUD_WARNING);
    });
  };

  // Handler for uploading new files (replaces ONLY this user's private bucket)
  const handleRecordsLoaded = async (newRecords: VoCRecord[], isBackup = false) => {
    if (!currentUser?.id) return;
    const uid = currentUser.id;
    setSelectedRecordId(null);
    
    try {
      setLoadingDb(true);
      setDbError(null);
      const cloudOk = await ensureCaseWork(uid);
      // One local transaction: all new records saved, or the old data stays.
      const saved = await batchSaveVoCRecords(uid, isBackup ? newRecords.map(recordWithoutOrgTag) : withCaseWork(newRecords));
      setRecords(saved);
      afterUploadSync(uid, saved, cloudOk);
    } catch (e) {
      console.error('Failed to batch save loaded records to user bucket:', e);
      setDbError('Failed to save uploaded records on this computer.');
      throw e;
    } finally {
      setLoadingDb(false);
    }
  };

  // Handler for appending files into ONLY this user's private bucket
  const handleAppendRecords = async (newRecords: VoCRecord[], isBackup = false) => {
    if (!currentUser?.id) return;
    const uid = currentUser.id;
    try {
      setLoadingDb(true);
      setDbError(null);
      const cloudOk = await ensureCaseWork(uid);
      const combined = await appendVoCRecords(uid, isBackup ? newRecords.map(recordWithoutOrgTag) : withCaseWork(newRecords));
      setRecords(combined);
      afterUploadSync(uid, combined, cloudOk);
    } catch (e) {
      console.error('Failed to batch save appended records to user bucket:', e);
      setDbError('Failed to append uploaded records on this computer.');
      throw e;
    } finally {
      setLoadingDb(false);
    }
  };

  // ---- Page addresses: every page, tab and survey has its own link ----

  // Open the survey named in the address once this user's survey data has loaded.
  useEffect(() => {
    if (!pendingSurvey || !currentUser || loadingDb) return;
    const { surveyId, row } = pendingSurvey;
    const clean = getCleanSurveyId(surveyId);
    const found =
      (row && records.find(r => r.id === row)) ||
      records.find(r => r.id === surveyId || r.surveyId === surveyId) ||
      records.find(r => getCleanSurveyId(r.surveyId || r.id) === clean);
    setPendingSurvey(null);
    if (found) {
      setMissingSurvey(null);
      setSelectedRecordId(found.id);
    } else {
      setMissingSurvey(clean || surveyId);
    }
  }, [pendingSurvey, records, loadingDb, currentUser]);

  const currentRoute: Route = useMemo(() => {
    if (showSuperadminPanel && currentUser?.role === 'superadmin') return { page: 'admin', tab: superadminTab };
    if (selectedRecord) {
      const surveyId = getCleanSurveyId(selectedRecord.surveyId || selectedRecord.id) || selectedRecord.id;
      const first = records.find(r => getCleanSurveyId(r.surveyId || r.id) === surveyId);
      return { page: 'survey', surveyId, row: first && first.id !== selectedRecord.id ? selectedRecord.id : undefined };
    }
    const filters = {
      facility: facilityFilter,
      transaction: transactionFilter,
      status: statusFilter === 'All' ? undefined : statusFilter,
      nps: categoryFilter === 'All' ? undefined : categoryFilter,
    };
    if (showSlideShow) return { page: 'present', filters };
    if (activeTab === 'analytics') return { page: 'analytics', tab: analyticsTab };
    if (activeTab === 'upload') return { page: 'upload' };
    if (casesView) return { page: 'cases', view: casesView, filters };
    return { page: 'dashboard', section: overviewSection, filters };
  }, [showSuperadminPanel, currentUser?.role, superadminTab, selectedRecord, records, activeTab, analyticsTab,
      facilityFilter, transactionFilter, statusFilter, categoryFilter, casesView, overviewSection, showSlideShow]);

  // Keep the address bar in step with what is on screen.
  const firstSync = useRef(true);
  useEffect(() => {
    if (!currentUser || pendingSurvey) return; // keep the link while signing in or loading its survey
    document.title = routeTitle(currentRoute);
    const path = routePath(currentRoute);
    const here = window.location.pathname + window.location.search;
    if (path === here) { firstSync.current = false; return; }
    // Same page with other filters, or the first fix-up of an old/unknown link: replace, don't add a history step.
    const samePage = path.split('?')[0] === window.location.pathname;
    if (firstSync.current || samePage) window.history.replaceState(null, '', path);
    else window.history.pushState(null, '', path);
    firstSync.current = false;
  }, [currentRoute, currentUser, pendingSurvey]);

  // Scroll to the survey list when the address is /cases (after the dashboard has drawn).
  const scrollToCases = useRef(initialRoute.page === 'cases');
  useEffect(() => {
    if (!scrollToCases.current || !casesView || loadingDb || !currentUser) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const el = document.getElementById('power-bi-table-section');
      if (el || ++tries > 20) {
        window.clearInterval(timer);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        scrollToCases.current = false;
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [casesView, loadingDb, currentUser]);

  // Browser back / forward: show the page of that address.
  useEffect(() => {
    const onPop = () => {
      const { route } = parseRoute(window.location.pathname, window.location.search);
      setMissingSurvey(null);
      setShowSuperadminPanel(route.page === 'admin');
      setShowSlideShow(route.page === 'present');
      if (route.page === 'admin') setSuperadminTab(route.tab);
      setActiveTab(route.page === 'analytics' ? 'analytics' : route.page === 'upload' ? 'upload' : 'dashboard');
      if (route.page === 'analytics') setAnalyticsTab(route.tab);
      if (route.page === 'dashboard') setOverviewSection(route.section);
      setCasesView(route.page === 'cases' ? route.view : null);
      scrollToCases.current = route.page === 'cases';
      if (route.page === 'survey') {
        setPendingSurvey({ surveyId: route.surveyId, row: route.row });
      } else {
        setPendingSurvey(null);
        setSelectedRecordId(null);
      }
      if ('filters' in route) {
        setFacilityFilter(route.filters.facility ?? 'All');
        setTransactionFilter(route.filters.transaction ?? 'All');
        setStatusFilter(route.filters.status ?? 'All');
        setCategoryFilter(route.filters.nps ?? 'All');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const copyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
  };

  const handleLogin = (user: ActionOwner) => {
    setCurrentUser(user);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Error signing out:', err);
    }
    setCurrentUser(null);
    setRecords([]);
    setSelectedRecordId(null);
    setActiveTab('dashboard');
    setReadNotifications([]);
  };

  // Render pending approval wall if user exists but is not approved yet
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState<string | null>(null);

  const handleCheckApproval = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setCheckingApproval(true);
    setApprovalMessage(null);
    try {
      const fresh = await ensureUserProfile(fbUser);
      if (fresh.status === 'approved' || !fresh.status) {
        handleLogin(fresh);
      } else if (fresh.status === 'rejected') {
        setCurrentUser(fresh);
      } else {
        setApprovalMessage('Not approved yet. Ask the superadmin to approve you, then check again.');
      }
    } catch (err) {
      console.error('Error checking approval status:', err);
      setApprovalMessage("Couldn't check right now. Check your internet connection and try again.");
    } finally {
      setCheckingApproval(false);
    }
  };

  // Wait for Firebase Auth initialization before rendering login or workspace
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 font-sans text-white gap-3">
        <RefreshCw className="w-7 h-7 text-amber-400 animate-spin" />
        <p className="text-xs font-bold uppercase tracking-widest text-slate-300">
          Loading Your Private Workspace...
        </p>
      </div>
    );
  }

  // If no user is authenticated, render Firebase Google Sign-In wall
  if (!currentUser) {
    return <PhoneAuthLogin onLoginSuccess={(user) => handleLogin(user)} />;
  }

  // Block people the superadmin hasn't approved yet (or has declined)
  if (currentUser.status === 'pending' || currentUser.status === 'rejected') {
    const declined = currentUser.status === 'rejected';
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans relative overflow-hidden">
        <div className="w-full max-w-md bg-slate-800/80 backdrop-blur-md rounded-2xl border border-slate-700 shadow-2xl relative z-10 overflow-hidden text-center p-6 sm:p-8">
          <div className="h-2 bg-[#FFCC00] absolute top-0 left-0 right-0" />

          <div className="flex flex-col items-center text-center mb-6 mt-4">
            <h1 className="text-xl font-black text-white uppercase tracking-tight">DHL Voice Workspace</h1>
            <p className="text-[11px] text-slate-300 font-bold uppercase tracking-wider mt-1">
              {declined ? 'Access declined' : 'Waiting for approval'}
            </p>
          </div>

          <div className="p-4 bg-slate-900/60 border border-slate-700 rounded-xl text-slate-200 text-sm text-left mb-6 space-y-2">
            <p>Hi <span className="font-bold text-white">{currentUser.fullName}</span>{currentUser.email ? <> ({currentUser.email})</> : null}.</p>
            {declined ? (
              <p>The superadmin has declined access for this account. If you think this is a mistake, contact them.</p>
            ) : (
              <>
                <p>You're signed up. The superadmin needs to approve your account before you can open the dashboard.</p>
                <p className="text-slate-400">Once they've approved you, press <span className="font-semibold text-slate-200">Check again</span>.</p>
              </>
            )}
          </div>

          {approvalMessage && (
            <div role="status" className="text-xs p-3 rounded-lg mb-5 border text-left bg-slate-900/60 border-slate-700 text-slate-300">
              {approvalMessage}
            </div>
          )}

          <div className="space-y-3">
            {!declined && (
              <button
                onClick={handleCheckApproval}
                disabled={checkingApproval}
                className="w-full bg-[#FFCC00] hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-900 text-sm font-bold py-3 rounded-lg flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${checkingApproval ? 'animate-spin' : ''}`} />
                <span>{checkingApproval ? 'Checking...' : 'Check again'}</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="w-full border border-slate-600 hover:bg-slate-700/40 text-slate-200 text-sm font-semibold py-2.5 rounded-lg text-center cursor-pointer transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }


  // If activeTab is 'analytics', render dedicated full-screen TextAnalyticsDashboard scoped to currentUser.id
  if (activeTab === 'analytics') {
    return (
      <Suspense fallback={<ScreenLoading />}><TextAnalyticsDashboard 
        userId={currentUser.id}
        vocRecords={records}
        tab={analyticsTab}
        onTabChange={setAnalyticsTab}
        onBackToVoC={() => {
          setActiveTab('dashboard');
          setSelectedRecordId(null);
        }}
        onOpenUpload={() => {
          setActiveTab('upload');
          setSelectedRecordId(null);
        }} 
      /></Suspense>
    );
  }

  const formatDateShort = (timestamp: number) => {
    const d = new Date(timestamp);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col font-sans antialiased text-slate-900 overflow-hidden h-screen" id="voc-main-container">
      {/* 1. Sleek Navigation Header (Hidden during printing) */}
      <nav className="h-16 flex items-center justify-between px-6 bg-white border-b border-slate-200 shrink-0 print:hidden z-50 shadow-xs">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <img 
              src="https://1000logos.net/wp-content/uploads/2018/08/DHL-emblem.jpg" 
              alt="DHL Logo" 
              referrerPolicy="no-referrer"
              className="h-8 w-auto object-contain rounded-md"
            />
            <div>
              <span className="font-extrabold text-base tracking-tight text-slate-800 uppercase">
                Voice Portal
              </span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => {
                setActiveTab('dashboard');
                setSelectedRecordId(null);
                setCasesView(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-white text-slate-800 shadow-xs border border-slate-200/40'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-amber-500" />
              <span>Case CRM</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('analytics');
                setSelectedRecordId(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-white text-slate-800 shadow-xs border border-slate-200/40'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Presentation className="w-3.5 h-3.5 text-red-500" />
              <span>AI Text Analytics</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('upload');
                setSelectedRecordId(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-white text-slate-800 shadow-xs border border-slate-200/40'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-500" />
              <span>Upload Center</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Full-screen slide show of the dashboard for meetings */}
          {records.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSlideShow(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#CC0000] hover:bg-[#A30000] rounded-xl transition-all cursor-pointer shadow-2xs shrink-0"
              title="Show the dashboard as full-screen slides: summary, NPS by transaction, key drivers, facility, top and bottom topics, then each closed case"
            >
              <Presentation className="w-3.5 h-3.5 shrink-0" aria-hidden />
              <span className="hidden sm:inline">Presentation mode</span>
            </button>
          )}

          {/* Copy this page's link to send to a teammate */}
          <button
            type="button"
            onClick={copyPageLink}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-2xs shrink-0"
            title="Copy the link to this page. A teammate who opens it lands on the same page."
          >
            {linkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Link2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
            <span className="hidden sm:inline" aria-live="polite">{linkCopied ? 'Link copied' : 'Copy link'}</span>
          </button>

          {/* Quick Master Excel Export Button for Backup & Resume */}
          <button
            type="button"
            onClick={() => exportMasterExcelWorkbook(records, currentUser)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-900 border border-emerald-200/80 rounded-xl transition-all cursor-pointer shadow-2xs shrink-0"
            title="Export complete master Excel workbook with all updated records, custom summaries, action notes, timelines, and conversation comments"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="hidden sm:inline">Export Excel</span>
            <span className="text-[10px] bg-emerald-200/70 text-emerald-800 px-1.5 py-0.5 rounded-full font-mono font-bold">{records.length}</span>
          </button>

          {/* Superadmin Command Center button */}
          {currentUser.role === 'superadmin' && (
            <button
              onClick={() => {
                setSuperadminTab('users');
                setShowSuperadminPanel(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-black text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-all cursor-pointer shrink-0 shadow-2xs"
              title="Superadmin Command Center: OTP Sandbox, SharePoint Config, Database Inspector & User Approvals"
            >
              <Shield className="w-3.5 h-3.5 text-slate-950" />
              <span>Superadmin Panel</span>
            </button>
          )}

          {/* Home toggle button if record is active */}
          {selectedRecordId && (
            <button
              onClick={() => setSelectedRecordId(null)}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold rounded-lg cursor-pointer transition-all shrink-0"
            >
              Dashboard
            </button>
          )}

          {/* User profile, Notifications & Logout */}
          <div className="flex items-center gap-2 border-l border-slate-200 pl-3 shrink-0">
            {currentUser && (
              <NotificationCenter
                notifications={notifications}
                unreadCount={unreadCount}
                onSelectRecord={(recordId) => setSelectedRecordId(recordId)}
                onMarkAsRead={handleMarkAsRead}
                onMarkAllAsRead={handleMarkAllAsRead}
              />
            )}

            {currentUser && (
              <button
                onClick={() => setShowUserProfileModal(true)}
                className="flex items-center hover:bg-slate-50 p-0.5 rounded-full transition-all cursor-pointer group"
                title={`Profile: ${currentUser.fullName} (${currentUser.role})`}
              >
                <img 
                  src={currentUser.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(currentUser.fullName)}`}
                  alt={currentUser.fullName}
                  className="w-7 h-7 rounded-full border border-slate-200 shadow-2xs select-none group-hover:scale-105 transition-transform"
                />
              </button>
            )}
            <button
              onClick={handleLogout}
              className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>


      {/* 2. Main content layout split */}
      <div className="flex flex-1 overflow-hidden relative">
        
        {/* Left Sidebar: Compact Searchable Table (Visible on desktop, or on mobile when no record selected) */}
        <aside className={`w-[320px] bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-hidden h-full transition-all duration-300 ${
          activeTab === 'upload' ? 'hidden' : (selectedRecordId ? 'hidden md:flex' : 'flex w-full md:w-[320px]')
        } print:hidden`}>
          <CompactSidebarList 
            records={filteredByTimeline}
            selectedId={selectedRecordId}
            onSelect={(id) => setSelectedRecordId(id)}
            sliderStart={sliderStart}
            setSliderStart={setSliderStart}
            sliderEnd={sliderEnd}
            setSliderEnd={setSliderEnd}
            safeMin={safeMin}
            safeMax={safeMax}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            channelFilter={channelFilter}
            setChannelFilter={setChannelFilter}
            uniqueChannels={uniqueChannels}
            facilityFilter={facilityFilter}
            setFacilityFilter={setFacilityFilter}
            uniqueFacilities={uniqueFacilities}
            transactionFilter={transactionFilter}
            setTransactionFilter={setTransactionFilter}
            uniqueTransactions={uniqueTransactions}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            currentUser={currentUser}
          />
        </aside>
 
        {/* Right Panel: Detail View / Dashboard Portfolios */}
        <main className={`flex-1 bg-slate-50/40 overflow-y-auto flex flex-col h-full ${
          selectedRecordId ? 'flex' : (activeTab === 'upload' ? 'flex' : 'hidden md:flex')
        } print:overflow-visible print:h-auto`}>
          
          <div className="p-6 md:p-8 flex flex-col gap-6 max-w-6xl w-full mx-auto print:p-0">
            {missingSurvey && !selectedRecord && (
              <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 print:hidden">
                <ShieldAlert className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" aria-hidden />
                <div className="flex-1 space-y-1">
                  <p className="font-semibold">Survey #{missingSurvey} isn't in the survey data on this computer</p>
                  <p className="text-amber-900">
                    Survey data stays on each person's own computer. Upload the Medallia export that has this survey, then open the link again.
                  </p>
                  <button type="button" onClick={() => { setMissingSurvey(null); setActiveTab('upload'); }} className="mt-1 font-semibold underline underline-offset-2 cursor-pointer">
                    Go to Upload Center
                  </button>
                </div>
                <button type="button" onClick={() => setMissingSurvey(null)} aria-label="Dismiss" className="p-1 rounded hover:bg-amber-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {selectedRecord ? (
              /* Presentation slide detail view */
              <Suspense fallback={<ScreenLoading />}><CustomerDetail 
                record={selectedRecord} 
                onBack={() => setSelectedRecordId(null)} 
                onUpdateRecord={handleUpdateRecord}
                currentUser={currentUser}
                onLogin={handleLogin}
                onLogout={handleLogout}
              /></Suspense>
            ) : activeTab === 'upload' ? (
              /* Dedicated Private User Bucket Upload Ingestion Page */
              <div className="space-y-6 animate-fade-in print:hidden">
                <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-6 md:p-8 border border-slate-800 shadow-md relative overflow-hidden">
                  <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 opacity-5 pointer-events-none">
                    <FileSpreadsheet className="w-80 h-80 text-white opacity-5" />
                  </div>
                  
                  <div className="relative z-10 max-w-2xl space-y-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 uppercase tracking-widest bg-amber-400/10 px-2.5 py-1 rounded-md border border-amber-400/20">
                      <Lock className="w-3 h-3" />
                      Private Bucket: {currentUser.email || currentUser.fullName}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                      My VoC Data Ingestion Center
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">
                      Upload your Customer Experience Voice of Customer survey results from Excel sheets or CSV logs. Files are read in your browser and saved only on this computer (browser storage). Nothing you upload is sent to any server.
                    </p>
                  </div>
                </div>

                {/* Uploader Component */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
                  <ExcelUploader 
                    onRecordsLoaded={async (recs) => {
                      await handleRecordsLoaded(recs);
                      setActiveTab('dashboard');
                    }}
                    onAppendRecords={async (recs) => {
                      await handleAppendRecords(recs);
                      setActiveTab('dashboard');
                    }}
                    currentCount={records.length}
                    allRecords={records}
                    currentUser={currentUser}
                  />
                </div>

                {/* Database Health & Column Mapping Guide */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Card 1: Data Schema Rules */}
                  <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-amber-500" />
                      Smart Column Auto-Mapping
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Our ingestion engine uses smart keyword search to locate relevant data columns in your Excel files automatically. For optimal results, ensure your Excel headers match any of these synonyms:
                    </p>
                    <ul className="space-y-2.5 text-xs">
                      <li className="flex justify-between items-center py-1 border-b border-slate-100">
                        <span className="font-bold text-slate-700">Survey ID</span>
                        <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-md font-mono text-slate-600">Survey ID, ID, Interaction ID</span>
                      </li>
                      <li className="flex justify-between items-center py-1 border-b border-slate-100">
                        <span className="font-bold text-slate-700">NPS Score</span>
                        <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-md font-mono text-slate-600">Likelihood, NPS, Score, Rating</span>
                      </li>
                      <li className="flex justify-between items-center py-1 border-b border-slate-100">
                        <span className="font-bold text-slate-700">Customer Feedback</span>
                        <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-md font-mono text-slate-600">Comment, Feedback, Primary Comment</span>
                      </li>
                      <li className="flex justify-between items-center py-1 border-b border-slate-100">
                        <span className="font-bold text-slate-700">Action Logs / Description</span>
                        <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-md font-mono text-slate-600">Action Details, Logs, Timeline</span>
                      </li>
                      <li className="flex justify-between items-center py-1">
                        <span className="font-bold text-slate-700">Follow-up Owner</span>
                        <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-md font-mono text-slate-600">Owner, Staff, Followup Owner</span>
                      </li>
                    </ul>
                  </div>

                  {/* Card 2: Database Summary Metrics */}
                  <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-500" />
                        Live Database Status ({records.length} Records)
                      </h3>
                      {currentUser?.role === 'superadmin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSuperadminTab('database');
                            setShowSuperadminPanel(true);
                          }}
                          className="px-3 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer border border-purple-200"
                        >
                          <Database className="w-3.5 h-3.5 text-purple-600" />
                          <span>Inspect All {records.length} Records</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-center">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Surveys</span>
                        <span className="text-2xl font-black text-slate-800 block mt-1">{records.length}</span>
                      </div>
                      <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-center">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Active Channels</span>
                        <span className="text-2xl font-black text-slate-800 block mt-1">{uniqueChannels.length || 3}</span>
                      </div>
                    </div>

                    {/* Quick Breakdown of the 7 Database Records */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <span className="text-xs font-extrabold text-slate-700 block">
                        Active Database Items List ({records.length} records):
                      </span>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {records.map((r) => (
                          <div key={r.id} className="p-2 bg-slate-50 border border-slate-200/80 rounded-lg text-xs flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-slate-900 bg-slate-200/80 px-1.5 py-0.5 rounded text-[10px] shrink-0">
                                {r.surveyId || r.id.slice(0, 8)}
                              </span>
                              <span className="font-bold text-slate-800 shrink-0">[{r.interaction || 'PNHGTW'}]</span>
                              <span className="text-slate-600 truncate">{r.comment || 'Survey feedback record'}</span>
                            </div>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              r.likelihood >= 9 ? 'bg-emerald-100 text-emerald-800' :
                              r.likelihood >= 7 ? 'bg-amber-100 text-amber-800' :
                              'bg-rose-100 text-rose-800'
                            }`}>
                              Score {r.likelihood} ({r.category})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed pt-1">
                      Need to reset the system database? You can instantly wipe custom uploads and restore the default DHL VoC sample set using the <strong className="text-slate-700">Reset Button (↻)</strong> in the top navigation bar.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* Welcome block & Executive KPI overview portfolio & Power BI Mirror integrated */
              <div className="space-y-6 animate-fade-in print:hidden">
                {dbError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold px-4 py-3 rounded-xl flex items-center justify-between gap-3">
                    <span>{dbError}</span>
                    <button
                      type="button"
                      onClick={() => setDbError(null)}
                      className="text-rose-600 hover:text-rose-900 font-bold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-6 md:p-8 border border-slate-800 shadow-md relative overflow-hidden">
                  <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 opacity-5 pointer-events-none select-none">
                    <Truck className="w-80 h-80 text-white opacity-5" />
                  </div>
                  
                  <div className="relative z-10 max-w-2xl space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-amber-400 uppercase tracking-widest bg-amber-400/10 px-2.5 py-1 rounded-md border border-amber-400/20">
                        Unified Portal
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-400/20">
                        <Lock className="w-3 h-3" />
                        Private Bucket ({currentUser.email || currentUser.fullName})
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                      DHL iCCC Voice & Slide Intelligence Workspace
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">
                      Power BI Weekly charts and the executive-ready slide compilation suite integrated in one cohesive dashboard. Your uploaded surveys stay on this computer and are never sent to any server.
                    </p>
                  </div>
                </div>

                {!loadingDb && records.length === 0 ? (
                  <div className="bg-white rounded-2xl border-2 border-dashed border-amber-300 p-8 md:p-10 text-center shadow-xs space-y-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
                      <Upload className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5 max-w-lg mx-auto">
                      <h3 className="text-lg font-black text-slate-900">
                        Your Personal VoC Data Bucket is Empty
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Your survey data stays on this computer, so no one else can see it. Upload your Excel or CSV survey file to get started, or load sample demo records into your private bucket.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('upload')}
                        className="px-5 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black uppercase tracking-wider rounded-xl flex items-center gap-2 transition-all shadow-sm cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload My Excel / CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadSampleIntoMyBucket}
                        className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-2 transition-all shadow-sm cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-amber-400" />
                        <span>Load Sample Demo Data</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <Suspense fallback={<ScreenLoading />}><ExecutiveOverview 
                      records={filteredByTimelineAndChannel} 
                      allRecords={records} 
                      historyRecords={filteredByChannelOnly}
                      currentUser={currentUser} 
                      selectedTransactionFilter={transactionFilter !== 'All' ? transactionFilter : null}
                      onSelectTransactionFilter={(tx) => setTransactionFilter(tx || 'All')}
                      section={overviewSection}
                      onDownloadPresentation={() => { setSlideShowDownload(true); setShowSlideShow(true); }}
                      onSectionChange={(s) => {
                        setOverviewSection(s);
                        setCasesView(null);
                      }}
                    /></Suspense>

                    {/* Unified Interactive Power BI Mirror Component */}
                    <Suspense fallback={<ScreenLoading />}><PowerBiMirror 
                      records={filteredByTimelineAndChannel} 
                      onSelectRecord={(r) => setSelectedRecordId(r.id)} 
                      onUpdateRecord={handleUpdateRecord}
                      onDeleteRecords={handleDeleteRecords}
                      presentationMode={presentationMode}
                      onTogglePresentationMode={setPresentationMode}
                      statusFilter={statusFilter}
                      categoryFilter={categoryFilter}
                      setCategoryFilter={setCategoryFilter}
                      currentUser={currentUser}
                      view={casesView ?? undefined}
                      onViewChange={setCasesView}
                    /></Suspense>
                  </>
                )}
              </div>
            )}
          </div>
        </main>

      </div>
      {showSlideShow && (
        <Suspense fallback={<ScreenLoading />}>
          <PresentationMode
            records={filteredByChannelOnly}
            allRecords={records}
            userId={currentUser.id}
            currentUser={currentUser}
            autoDownload={slideShowDownload}
            onClose={() => { setShowSlideShow(false); setSlideShowDownload(false); }}
          />
        </Suspense>
      )}
      {showSuperadminPanel && currentUser?.role === 'superadmin' && (
        <Suspense fallback={<ScreenLoading />}><SuperadminPanel 
          onClose={() => setShowSuperadminPanel(false)} 
          records={records} 
          currentUser={currentUser} 
          initialTab={superadminTab}
          onTabChange={setSuperadminTab}
          onDeleteRecords={handleDeleteRecords}
        /></Suspense>
      )}
      {showColleagueManager && (
        <Suspense fallback={<ScreenLoading />}><ColleagueManager onClose={() => setShowColleagueManager(false)} /></Suspense>
      )}
      {showUserProfileModal && currentUser && (
        <UserProfileModal 
          currentUser={currentUser} 
          onUpdateCurrentUser={(updatedUser) => {
            setCurrentUser(updatedUser);
          }}
          onClose={() => setShowUserProfileModal(false)}
        />
      )}

    </div>
  );
}

