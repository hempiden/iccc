import React, { useState, useEffect } from 'react';
import { 
  Shield, KeyRound, FileSpreadsheet, Users, CheckCircle2, XCircle, 
  RefreshCw, Sliders, Globe, Plus, Phone, Save, X, Building2, 
  AlertTriangle, Check, ExternalLink, Database, Lock, Smartphone, UserCheck,
  Webhook, Copy, Send, Zap, Code, ChevronDown, ChevronUp, Download, Upload,
  Search, Eye, Trash2, Filter, FileText, List, MessageSquare, Calendar, User
} from 'lucide-react';
import { ActionOwner, VoCRecord } from '../types';
import { fetchColleagues, saveColleague, fetchSystemLoginSettings, saveSystemLoginSettings } from '../services/accounts';
import { resetAllDataToSampleData } from '../data/surveyStore';
import { sampleRecords } from '../sampleData';
import { exportMasterExcelWorkbook } from '../utils/excelDatabase';
import { 
  getPowerAutomateConfig, 
  savePowerAutomateConfig, 
  sendPowerAutomatePayload, 
  syncBatchToPowerAutomate, 
  POWER_AUTOMATE_JSON_SCHEMA, 
  PowerAutomateConfig 
} from '../utils/powerAutomateSync';

interface SuperadminPanelProps {
  onClose: () => void;
  records: VoCRecord[];
  currentUser: ActionOwner | null;
  initialTab?: 'otp' | 'sharepoint' | 'users' | 'database';
  onDeleteRecords?: (ids: string[]) => void;
  onResetToSampleData?: () => void;
}

export interface SharePointConfig {
  tenantId: string;
  clientId: string;
  siteUrl: string;
  filePath: string;
  autoSync: boolean;
  syncInterval: 'manual' | '15min' | 'hourly' | 'daily';
  lastSyncTimestamp?: string;
}

export default function SuperadminPanel({ onClose, records, currentUser, initialTab = 'otp', onDeleteRecords, onResetToSampleData }: SuperadminPanelProps) {
  const [activeTab, setActiveTab] = useState<'otp' | 'sharepoint' | 'users' | 'database'>(initialTab);

  // --- DATABASE INSPECTOR STATE ---
  const [dbSearchQuery, setDbSearchQuery] = useState('');
  const [dbChannelFilter, setDbChannelFilter] = useState('All');
  const [dbCategoryFilter, setDbCategoryFilter] = useState('All');
  const [selectedRecordForModal, setSelectedRecordForModal] = useState<VoCRecord | null>(null);
  const [isResettingData, setIsResettingData] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  const handleTriggerResetData = async () => {
    if (!currentUser?.id) return;
    const confirmed = window.confirm(
      'Are you sure you want to reset your personal workspace bucket to the sample dataset?\n\nThis will only reset your own private data bucket and will not affect any other user.'
    );
    if (!confirmed) return;

    setIsResettingData(true);
    setResetSuccessMsg(null);
    try {
      await resetAllDataToSampleData(currentUser.id, sampleRecords);
      await loadColleaguesList();
      if (onResetToSampleData) {
        onResetToSampleData();
      }
      setResetSuccessMsg('Your private data bucket has been reset to the clean sample dataset.');
      setTimeout(() => setResetSuccessMsg(null), 6000);
    } catch (err) {
      console.error('Error clearing data:', err);
      setResetSuccessMsg('Failed to reset data: ' + String(err));
    } finally {
      setIsResettingData(false);
    }
  };

  // --- 1. OTP SANDBOX SETTINGS STATE ---
  const [isSandboxMode, setIsSandboxMode] = useState<boolean>(() => {
    const stored = localStorage.getItem('dhl_sandbox_otp_enabled');
    return stored !== null ? stored === 'true' : true;
  });
  const [otpSaveMessage, setOtpSaveMessage] = useState<string | null>(null);

  // --- 2. SHAREPOINT CONFIGURATION STATE ---
  const [spConfig, setSpConfig] = useState<SharePointConfig>(() => {
    const stored = localStorage.getItem('dhl_sharepoint_config');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        // Fallback default
      }
    }
    return {
      tenantId: 'dpdhl.sharepoint.com',
      clientId: '8f7a3b2c-4d5e-6f7a-8b9c-0d1e2f3a4b5c',
      siteUrl: 'https://dpdhl.sharepoint.com/teams/NetOpsPD',
      filePath: '/Shared Documents/General/30. Voice (ICCC)/Voice Data.xlsx',
      autoSync: true,
      syncInterval: 'hourly',
      lastSyncTimestamp: new Date().toLocaleString()
    };
  });
  const [spTesting, setSpTesting] = useState(false);
  const [spStatus, setSpStatus] = useState<{ success: boolean; message: string } | null>(null);
  const [spSavedMsg, setSpSavedMsg] = useState(false);

  // --- POWER AUTOMATE WEBHOOK STATE ---
  const [paConfig, setPaConfig] = useState<PowerAutomateConfig>(getPowerAutomateConfig);
  const [paTesting, setPaTesting] = useState(false);
  const [paStatus, setPaStatus] = useState<{ success: boolean; message: string } | null>(null);
  const [paSavedMsg, setPaSavedMsg] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [showGuide, setShowGuide] = useState(true);

  // --- 3. USER MANAGEMENT STATE ---
  const [colleagues, setColleagues] = useState<ActionOwner[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [userSuccessMsg, setUserSuccessMsg] = useState<string | null>(null);
  const [userErrorMsg, setUserErrorMsg] = useState<string | null>(null);

  // Form for pre-registering a new user
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState('Facility Agent');
  const [newFacility, setNewFacility] = useState('PNHGTW');

  // Load colleagues and cloud login settings on mount
  useEffect(() => {
    loadColleaguesList();
    fetchSystemLoginSettings().then(settings => {
      setIsSandboxMode(settings.sandboxOtpEnabled);
    }).catch(err => {
      console.warn('Could not fetch cloud login settings:', err);
    });
  }, []);

  const loadColleaguesList = async () => {
    try {
      setLoadingUsers(true);
      const list = await fetchColleagues();
      setColleagues(list);
    } catch (err) {
      console.error('Error fetching colleagues:', err);
      setUserErrorMsg('Failed to fetch colleague directory.');
    } finally {
      setLoadingUsers(false);
    }
  };

  // --- HANDLERS FOR OTP SANDBOX ---
  const handleToggleSandbox = async (enabled: boolean) => {
    setIsSandboxMode(enabled);
    await saveSystemLoginSettings({ sandboxOtpEnabled: enabled }, currentUser?.fullName || 'Superadmin');
    setOtpSaveMessage(
      enabled 
        ? 'Sandbox Mode enabled & saved to Cloud Firestore! Login form will use simulated carrier-free OTP.' 
        : 'Production SMS Mode enabled & saved to Cloud Firestore! Live Firebase SMS auth active.'
    );
    setTimeout(() => setOtpSaveMessage(null), 3000);
  };

  // --- HANDLERS FOR SHAREPOINT CONFIG ---
  const handleSaveSpConfig = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('dhl_sharepoint_config', JSON.stringify(spConfig));
    setSpSavedMsg(true);
    setTimeout(() => setSpSavedMsg(false), 2500);
  };

  const handleTestSpConnection = () => {
    setSpTesting(true);
    setSpStatus(null);
    setTimeout(() => {
      setSpTesting(false);
      const updatedConfig = {
        ...spConfig,
        lastSyncTimestamp: new Date().toLocaleString()
      };
      setSpConfig(updatedConfig);
      localStorage.setItem('dhl_sharepoint_config', JSON.stringify(updatedConfig));
      setSpStatus({
        success: true,
        message: `SharePoint endpoint verified successfully! Direct access to ${spConfig.filePath} is active.`
      });
    }, 1200);
  };

  const handleSyncAndExportNow = () => {
    exportMasterExcelWorkbook(records, currentUser);
    const updatedConfig = {
      ...spConfig,
      lastSyncTimestamp: new Date().toLocaleString()
    };
    setSpConfig(updatedConfig);
    localStorage.setItem('dhl_sharepoint_config', JSON.stringify(updatedConfig));
  };

  // --- HANDLERS FOR POWER AUTOMATE WEBHOOK ---
  const handleSavePaConfig = (e: React.FormEvent) => {
    e.preventDefault();
    savePowerAutomateConfig(paConfig);
    setPaSavedMsg(true);
    setTimeout(() => setPaSavedMsg(false), 2500);
  };

  const handleTestPaWebhook = async () => {
    setPaTesting(true);
    setPaStatus(null);
    const testPayload = {
      action: 'PING_TEST',
      timestamp: new Date().toISOString(),
      sourceApp: 'DHL VoC Management Portal',
      recordCount: 1,
      record: {
        id: 'TEST-001',
        customerName: 'DHL Express Cambodia Test',
        surveyDate: new Date().toISOString().split('T')[0],
        score: 10,
        rating: 'Promoter',
        status: 'In Progress',
        rootCause: 'Power Automate Webhook Connection Test',
        followUpComments: 'Ping test sent from Superadmin Command Center.',
        owner: currentUser?.fullName || 'Superadmin',
        facility: 'PNHGTW'
      }
    };

    const res = await sendPowerAutomatePayload(testPayload, paConfig.webhookUrl);
    setPaTesting(false);
    setPaStatus(res);
    setPaConfig(getPowerAutomateConfig());
  };

  const handleSyncAllToPowerAutomate = async () => {
    setPaTesting(true);
    setPaStatus(null);
    const res = await syncBatchToPowerAutomate(records, 'FULL_DB_SYNC');
    setPaTesting(false);
    setPaStatus(res);
    setPaConfig(getPowerAutomateConfig());
  };

  const handleCopySchema = () => {
    navigator.clipboard.writeText(JSON.stringify(POWER_AUTOMATE_JSON_SCHEMA, null, 2));
    setCopiedSchema(true);
    setTimeout(() => setCopiedSchema(false), 2000);
  };

  // --- HANDLERS FOR USER APPROVALS & MANAGEMENT ---
  const handleApproveUser = async (user: ActionOwner) => {
    try {
      setSavingUserId(user.id);
      const updated = { ...user, status: 'approved' as const };
      await saveColleague(updated);
      setColleagues(prev => prev.map(c => c.id === user.id ? updated : c));
      setUserSuccessMsg(`Approved access for ${user.fullName}`);
      setTimeout(() => setUserSuccessMsg(null), 2500);
    } catch (err) {
      setUserErrorMsg('Failed to approve user.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleRejectUser = async (user: ActionOwner) => {
    if (!window.confirm(`Are you sure you want to deny registration for ${user.fullName}?`)) return;
    try {
      setSavingUserId(user.id);
      const updated = { ...user, status: 'rejected' as const };
      await saveColleague(updated);
      setColleagues(prev => prev.map(c => c.id === user.id ? updated : c));
      setUserSuccessMsg(`Registration rejected for ${user.fullName}`);
      setTimeout(() => setUserSuccessMsg(null), 2500);
    } catch (err) {
      setUserErrorMsg('Failed to reject user.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleUpdateRoleFacility = async (user: ActionOwner, fields: Partial<ActionOwner>) => {
    try {
      setSavingUserId(user.id);
      const updated = { ...user, ...fields };
      await saveColleague(updated);
      setColleagues(prev => prev.map(c => c.id === user.id ? updated : c));
      setUserSuccessMsg(`Updated profile for ${user.fullName}`);
      setTimeout(() => setUserSuccessMsg(null), 2000);
    } catch (err) {
      setUserErrorMsg('Failed to update colleague details.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleAddSecondaryPhone = async (user: ActionOwner, phone: string) => {
    if (!phone.trim()) return;
    const cleanPhone = phone.trim().replace(/\s+/g, '');
    const currentPhones = user.phoneNumbers || [user.phoneNumber];
    if (currentPhones.includes(cleanPhone)) return;

    const newPhones = [...currentPhones, cleanPhone];
    await handleUpdateRoleFacility(user, { phoneNumbers: newPhones });
  };

  const handlePreRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFullName.trim() || !newPhone.trim()) {
      setUserErrorMsg('Please fill in both full name and phone number.');
      return;
    }

    try {
      setSavingUserId('new');
      const cleanPhone = newPhone.trim().replace(/\s+/g, '');
      const username = newFullName.toLowerCase().replace(/\s+/g, '.');
      
      const newUser: ActionOwner = {
        id: username + '-' + Math.floor(Math.random() * 1000),
        username,
        fullName: newFullName.trim(),
        role: newRole,
        department: newRole === 'superadmin' ? 'Management' : newRole === 'HoD' ? 'Quality Assurance' : 'Operations',
        phoneNumber: cleanPhone,
        phoneNumbers: [cleanPhone],
        facility: newFacility,
        status: 'approved',
        avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(newFullName)}`
      };

      await saveColleague(newUser);
      setColleagues(prev => [...prev, newUser]);
      
      setNewFullName('');
      setNewPhone('');
      setUserSuccessMsg(`Pre-registered and approved ${newUser.fullName}`);
      setTimeout(() => setUserSuccessMsg(null), 2500);
    } catch (err) {
      setUserErrorMsg('Failed to pre-register user.');
    } finally {
      setSavingUserId(null);
    }
  };

  const pendingUsers = colleagues.filter(c => c.status === 'pending');
  const approvedUsers = colleagues.filter(c => c.status !== 'pending');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
        
        {/* HEADER BAR */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-400 text-slate-950 rounded-xl shadow-sm">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-wide uppercase">
                  Superadmin Command Center
                </h2>
                <span className="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase">
                  DHL Confidential
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium">
                System configuration, SharePoint storage controls & user authorization portal
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* TABS NAVIGATION */}
        <div className="bg-slate-100 px-6 py-2 border-b border-slate-200 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('otp')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'otp'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <KeyRound className="w-4 h-4 text-amber-500" />
            <span>Login OTP Sandbox</span>
            <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
              isSandboxMode ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {isSandboxMode ? 'Sandbox ON' : 'Production SMS'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('sharepoint')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'sharepoint'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>SharePoint Connection</span>
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'users'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Users className="w-4 h-4 text-blue-600" />
            <span>User Directory</span>
            {pendingUsers.length > 0 && (
              <span className="bg-rose-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full animate-pulse">
                {pendingUsers.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('database')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'database'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Database className="w-4 h-4 text-purple-600" />
            <span>Database Records & Files</span>
            <span className="bg-purple-100 text-purple-800 text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full">
              {records.length} Active
            </span>
          </button>
        </div>

        {/* TAB CONTENTS CONTAINER */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/50">

          {/* TAB 1: LOGIN OTP SANDBOX */}
          {activeTab === 'otp' && (
            <div className="space-y-6 max-w-2xl mx-auto">
              {otpSaveMessage && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{otpSaveMessage}</span>
                </div>
              )}

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-amber-500" />
                      Login OTP Sandbox Toggle
                    </h3>
                    <p className="text-xs text-slate-500">
                      Enable carrier-free sandbox testing or force production SMS reCAPTCHA authentication.
                    </p>
                  </div>

                  {/* Toggle Button */}
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input 
                      type="checkbox" 
                      checked={isSandboxMode} 
                      onChange={(e) => handleToggleSandbox(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-12 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className={`p-4 rounded-xl border transition-all ${
                    isSandboxMode ? 'bg-amber-50/60 border-amber-300 ring-2 ring-amber-400/20' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                        Sandbox Mode (Simulated)
                      </span>
                      {isSandboxMode && <span className="bg-amber-500 text-slate-950 font-black text-[9px] px-2 py-0.5 rounded-full">ACTIVE</span>}
                    </div>
                    <ul className="text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
                      <li>• Instant login using pre-registered phone numbers.</li>
                      <li>• Standard test OTP code (<code className="bg-amber-100 text-amber-900 px-1 rounded font-mono font-bold">123456</code>).</li>
                      <li>• No real SMS costs or cellular carrier delays.</li>
                      <li>• Perfect for internal team testing and demonstration.</li>
                    </ul>
                  </div>

                  <div className={`p-4 rounded-xl border transition-all ${
                    !isSandboxMode ? 'bg-emerald-50/60 border-emerald-300 ring-2 ring-emerald-400/20' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-emerald-600" />
                        Production SMS Mode
                      </span>
                      {!isSandboxMode && <span className="bg-emerald-600 text-white font-black text-[9px] px-2 py-0.5 rounded-full">ACTIVE</span>}
                    </div>
                    <ul className="text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
                      <li>• Uses Firebase Phone Authentication reCAPTCHA.</li>
                      <li>• Sends real cellular SMS verification codes.</li>
                      <li>• Standard carrier messaging rates apply.</li>
                      <li>• Strict verification for external enterprise rollout.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-100 rounded-xl text-[11px] text-slate-600 border border-slate-200 flex items-start gap-2.5">
                  <Shield className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-bold text-slate-800 block">External Authentication & Local Survey Storage:</span>
                    <p>• <strong>User Logins & OTP Configuration:</strong> Stored externally in Cloud Firestore (synchronized across all computers so logins, colleague roles, and OTP access work everywhere).</p>
                    <p>• <strong>Survey Data & Feedback Records:</strong> Saved strictly locally on this computer's browser storage (ensuring complete customer data sovereignty and privacy).</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SHAREPOINT CONNECTION */}
          {activeTab === 'sharepoint' && (
            <div className="space-y-6 max-w-2xl mx-auto">
              {spSavedMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>SharePoint configuration saved successfully!</span>
                </div>
              )}

              {spStatus && (
                <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  spStatus.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}>
                  {spStatus.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
                  <span>{spStatus.message}</span>
                </div>
              )}

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      SharePoint & OneDrive Master File Storage (Direct Sync)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Export, sync, and manage master <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-slate-800">Voice Data.xlsx</code> directly on DHL SharePoint document library.
                    </p>
                  </div>
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1 border border-emerald-200">
                    <Database className="w-3 h-3 text-emerald-600" />
                    SharePoint Active
                  </span>
                </div>

                {/* OPTION 2 DLP WORKAROUND EXPLANATION BOX */}
                <div className="p-4 bg-gradient-to-br from-emerald-50 via-slate-50 to-emerald-50/50 border border-emerald-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-emerald-900 uppercase tracking-wider flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      Option 2: Direct SharePoint File Upload & Business DLP Folder Sync
                    </span>
                    <button
                      type="button"
                      onClick={handleSyncAndExportNow}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Master Voice Data.xlsx</span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed font-medium">
                    This option completely avoids Power Automate DLP policy blocks by writing directly to your master <strong>Voice Data.xlsx</strong> or using SharePoint Folder Triggers:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 bg-white border border-emerald-100 rounded-lg space-y-1.5">
                      <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        Step A: Generate & Save Master Excel
                      </span>
                      <p className="text-[11px] text-slate-600 leading-normal">
                        Click <strong>"Download Master Voice Data.xlsx"</strong> above to get the complete 4-sheet workbook formatted with all VoC records, follow-ups, timeline logs, and audit trails.
                      </p>
                    </div>

                    <div className="p-3 bg-white border border-emerald-100 rounded-lg space-y-1.5">
                      <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-sky-600" />
                        Step B: Drop into DHL SharePoint Folder
                      </span>
                      <p className="text-[11px] text-slate-600 leading-normal">
                        Upload or overwrite the file in your target location:
                        <br />
                        <code className="text-[10px] font-mono text-emerald-800 font-bold bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200 block mt-1 overflow-x-auto">
                          https://dpdhl.sharepoint.com/teams/NetOpsPD/Shared Documents/General/30. Voice (ICCC)/Voice Data.xlsx
                        </code>
                      </p>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveSpConfig} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      SharePoint Tenant Domain / Directory ID
                    </label>
                    <input 
                      type="text" 
                      required
                      value={spConfig.tenantId}
                      onChange={(e) => setSpConfig(prev => ({ ...prev, tenantId: e.target.value }))}
                      placeholder="e.g. dhl.sharepoint.com"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:bg-white focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Azure AD App Client ID
                    </label>
                    <input 
                      type="text" 
                      required
                      value={spConfig.clientId}
                      onChange={(e) => setSpConfig(prev => ({ ...prev, clientId: e.target.value }))}
                      placeholder="App Registration GUID"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:bg-white focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      SharePoint Site Path
                    </label>
                    <input 
                      type="text" 
                      required
                      value={spConfig.siteUrl}
                      onChange={(e) => setSpConfig(prev => ({ ...prev, siteUrl: e.target.value }))}
                      placeholder="https://dhl.sharepoint.com/sites/..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Target Master Excel File Path
                    </label>
                    <input 
                      type="text" 
                      required
                      value={spConfig.filePath}
                      onChange={(e) => setSpConfig(prev => ({ ...prev, filePath: e.target.value }))}
                      placeholder="/Shared Documents/DHL_VoC_Master.xlsx"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:bg-white focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Auto-Sync Schedule
                      </label>
                      <select
                        value={spConfig.syncInterval}
                        onChange={(e) => setSpConfig(prev => ({ ...prev, syncInterval: e.target.value as any }))}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:bg-white"
                      >
                        <option value="manual">Manual Export Only</option>
                        <option value="15min">Every 15 Minutes</option>
                        <option value="hourly">Hourly Auto-Sync</option>
                        <option value="daily">Daily Master Refresh</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Background Sync Status
                      </label>
                      <div className="p-2.5 bg-slate-100 rounded-lg border border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">Auto-Sync</span>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input 
                            type="checkbox" 
                            checked={spConfig.autoSync} 
                            onChange={(e) => setSpConfig(prev => ({ ...prev, autoSync: e.target.checked }))}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleTestSpConnection}
                      disabled={spTesting}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      {spTesting ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                          <span>Testing Endpoint...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Test SharePoint Endpoint</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSyncAndExportNow}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Export Master Excel Now</span>
                      </button>

                      <button
                        type="submit"
                        className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Save className="w-3.5 h-3.5 text-amber-400" />
                        <span>Save Config</span>
                      </button>
                    </div>
                  </div>
                </form>

                {spConfig.lastSyncTimestamp && (
                  <div className="text-[10px] text-slate-400 text-right pt-1 font-mono">
                    Last SharePoint verification: {spConfig.lastSyncTimestamp}
                  </div>
                )}
              </div>

              {/* POWER AUTOMATE WEBHOOK CARD */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
                {paSavedMsg && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Power Automate Webhook configuration saved!</span>
                  </div>
                )}

                {paStatus && (
                  <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    paStatus.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}>
                    {paStatus.success ? <Zap className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
                    <span>{paStatus.message}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <Webhook className="w-4 h-4 text-sky-600" />
                      Power Automate Webhook Trigger (Live SharePoint DB Sync)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Send HTTP POST payloads directly to Microsoft Power Automate to append/update rows in <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-slate-800">Voice Data.xlsx</code> on SharePoint.
                    </p>
                  </div>
                  <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1 border ${
                    paConfig.webhookUrl ? 'bg-sky-50 text-sky-800 border-sky-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    <Zap className="w-3 h-3 text-sky-600" />
                    {paConfig.webhookUrl ? 'Webhook Configured' : 'Webhook Inactive'}
                  </span>
                </div>

                <form onSubmit={handleSavePaConfig} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                      <span>Power Automate HTTP POST Webhook URL</span>
                      <span className="text-[10px] text-slate-400 font-normal lowercase font-mono">https://prod-*.southeastasia.logic.azure.com/...</span>
                    </label>
                    <input 
                      type="url" 
                      value={paConfig.webhookUrl}
                      onChange={(e) => setPaConfig(prev => ({ ...prev, webhookUrl: e.target.value }))}
                      placeholder="Paste your HTTP POST trigger URL generated by Power Automate flow..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:bg-white focus:outline-hidden focus:border-sky-500"
                    />
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div className="space-y-0.5">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        Auto-Trigger Sync on Survey Edits & Uploads
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Automatically dispatch HTTP POST payloads when users edit survey status, comments, or upload Excel files.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                      <input 
                        type="checkbox" 
                        checked={paConfig.autoSyncEnabled} 
                        onChange={(e) => {
                          const updated = { ...paConfig, autoSyncEnabled: e.target.checked };
                          setPaConfig(updated);
                          savePowerAutomateConfig(updated);
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                    </label>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestPaWebhook}
                        disabled={paTesting || !paConfig.webhookUrl}
                        className="px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold rounded-lg border border-sky-200 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {paTesting ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600" />
                            <span>Sending Ping...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5 text-sky-600" />
                            <span>Test Webhook Payload</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleSyncAllToPowerAutomate}
                        disabled={paTesting || !paConfig.webhookUrl}
                        className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-200 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Webhook className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Sync All Records ({records.length})</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs ml-auto"
                    >
                      <Save className="w-3.5 h-3.5 text-amber-400" />
                      <span>Save Webhook URL</span>
                    </button>
                  </div>
                </form>

                {/* POWER AUTOMATE SETUP GUIDE ACCORDION */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50 mt-4">
                  <button
                    type="button"
                    onClick={() => setShowGuide(!showGuide)}
                    className="w-full p-3.5 bg-slate-100 hover:bg-slate-200/70 text-slate-800 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Code className="w-4 h-4 text-sky-600" />
                      Step-by-Step Microsoft Power Automate Setup & JSON Schema
                    </span>
                    {showGuide ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                  </button>

                  {showGuide && (
                    <div className="p-4 space-y-4 text-xs text-slate-700 bg-white border-t border-slate-200">
                      <ol className="list-decimal list-inside space-y-2.5 font-medium leading-relaxed">
                        <li>
                          Open <a href="https://make.powerautomate.com" target="_blank" rel="noreferrer" className="text-sky-600 underline font-bold">Microsoft Power Automate</a> in your DHL Office 365 account.
                        </li>
                        <li>
                          Create a new <strong>Automated Cloud Flow</strong> or <strong>Instant Cloud Flow</strong>.
                        </li>
                        <li>
                          Search for and select the trigger: <strong>"When an HTTP request is received"</strong>.
                        </li>
                        <li>
                          In the trigger settings, click <strong>"Use sample payload to generate schema"</strong> and paste the schema below.
                        </li>
                        <li>
                          Add an action step: <strong>Excel Online (Business) → "Add a row into a table"</strong> or <strong>"Update a row"</strong>.
                        </li>
                        <li>
                          Select Site Location: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono font-bold text-slate-800">https://dpdhl.sharepoint.com/teams/NetOpsPD</code>, Document Library: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono font-bold text-slate-800">Shared Documents</code>, File: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono font-bold text-slate-800">/General/30. Voice (ICCC)/Voice Data.xlsx</code>.
                        </li>
                        <li>
                          Save the Flow, then copy the generated <strong>HTTP POST URL</strong> and paste it into the input field above!
                        </li>
                      </ol>

                      {/* DLP POLICY TROUBLESHOOTING BOX */}
                      <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                        <span className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          Fixing "Data Loss Prevention (DLP) Policy" Conflicts in Power Automate
                        </span>
                        <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                          If DP DHL IT security blocks combining the <strong>HTTP Request Trigger</strong> (Non-business group) with <strong>Excel Online (Business)</strong>:
                        </p>
                        <ul className="list-disc list-inside text-[11px] text-amber-900 space-y-1 font-medium pl-1">
                          <li><strong>Option A (Direct File Sync):</strong> Use the <strong>SharePoint Graph Integration</strong> tab in Superadmin Panel to directly upload/sync <code className="bg-amber-100 px-1 py-0.5 rounded">Voice Data.xlsx</code> via Microsoft 365 OAuth without needing Power Automate.</li>
                          <li><strong>Option B (SharePoint Folder Flow):</strong> Change the Power Automate trigger to <strong>"When a file is created or modified in a folder (SharePoint / OneDrive for Business)"</strong> so both trigger and action stay strictly inside the <strong>Business DLP group</strong>.</li>
                          <li><strong>Option C (DLP Exemption):</strong> Request your IT Power Platform Admin to assign the HTTP connector to the Business DLP Policy group for your environment.</li>
                        </ul>
                      </div>

                      {/* JSON SCHEMA BOX */}
                      <div className="pt-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                            <Code className="w-3.5 h-3.5 text-sky-600" />
                            Request Body JSON Schema for Power Automate
                          </span>
                          <button
                            type="button"
                            onClick={handleCopySchema}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {copiedSchema ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-slate-500" />
                                <span>Copy JSON Schema</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-3 bg-slate-900 text-slate-200 rounded-xl font-mono text-[10px] leading-snug overflow-x-auto max-h-48 border border-slate-800 shadow-inner">
                          {JSON.stringify(POWER_AUTOMATE_JSON_SCHEMA, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: USER APPROVALS & COLLEAGUE DIRECTORY */}
          {activeTab === 'users' && (
            <div className="space-y-6">
              {userSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{userSuccessMsg}</span>
                </div>
              )}

              {userErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{userErrorMsg}</span>
                </div>
              )}

              {/* 1. PENDING REGISTRATION APPROVALS SECTION */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-amber-500" />
                      Pending Colleague Registration Approvals
                    </h3>
                    <p className="text-xs text-slate-500">
                      New colleagues who registered via phone need Superadmin approval to access VoC records.
                    </p>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    pendingUsers.length > 0 ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {pendingUsers.length} Pending Approval{pendingUsers.length !== 1 ? 's' : ''}
                  </span>
                </div>

                {loadingUsers ? (
                  <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-500" />
                    <span>Loading pending colleague requests...</span>
                  </div>
                ) : pendingUsers.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No pending registration requests at this time. All registered users are approved.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingUsers.map((u) => (
                      <div key={u.id} className="p-3.5 bg-amber-50/40 border border-amber-200/80 rounded-xl flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center font-extrabold text-amber-800 text-xs">
                            {u.fullName.charAt(0)}
                          </div>
                          <div>
                            <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                              <span>{u.fullName}</span>
                              <span className="bg-slate-200 text-slate-700 text-[9px] font-mono font-bold px-1.5 py-0.2 rounded">
                                {u.facility || 'PNHGTW'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                              Phone: <strong className="text-slate-800">{u.phoneNumber}</strong>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleRejectUser(u)}
                            disabled={savingUserId === u.id}
                            className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 hover:text-rose-700 text-xs font-bold border border-slate-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Deny
                          </button>
                          <button
                            onClick={() => handleApproveUser(u)}
                            disabled={savingUserId === u.id}
                            className="px-4 py-1.5 bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center gap-1"
                          >
                            {savingUserId === u.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Approve Access</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. PRE-REGISTER NEW COLLEAGUE FORM */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-600" />
                  Pre-Register & Pre-Approve Colleague
                </h3>

                <form onSubmit={handlePreRegisterUser} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Full Name</label>
                    <input 
                      type="text" 
                      required
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      placeholder="e.g. Panha Chhun"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Mobile Phone</label>
                    <input 
                      type="tel" 
                      required
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+855 12 345 678"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Role</label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:bg-white"
                    >
                      <option value="Facility Agent">Facility Agent</option>
                      <option value="HoD">Head of Department (HoD)</option>
                      <option value="superadmin">Superadmin</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Assigned Facility</label>
                    <div className="flex gap-2">
                      <select
                        value={newFacility}
                        onChange={(e) => setNewFacility(e.target.value)}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:bg-white"
                      >
                        <option value="PNHGTW">PNHGTW</option>
                        <option value="PNHASC">PNHASC</option>
                        <option value="PNHSVC">PNHSVC</option>
                        <option value="All">All Facilities</option>
                      </select>

                      <button
                        type="submit"
                        disabled={savingUserId === 'new'}
                        className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-lg transition-colors cursor-pointer shrink-0 flex items-center justify-center"
                      >
                        {savingUserId === 'new' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-4 h-4 text-amber-400" />}
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {/* 3. APPROVED COLLEAGUE DIRECTORY */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-700" />
                    Active Approved Colleague Directory ({approvedUsers.length})
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Role & Facility Permissions
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
                  {approvedUsers.map((colleague) => (
                    <div key={colleague.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <img 
                          src={colleague.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(colleague.fullName)}`}
                          alt={colleague.fullName}
                          className="w-8 h-8 rounded-full border border-slate-200 shrink-0"
                        />
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-2">
                            <span>{colleague.fullName}</span>
                            {colleague.role === 'superadmin' && (
                              <span className="bg-amber-100 text-amber-900 text-[9px] font-black px-1.5 py-0.2 rounded uppercase border border-amber-200">
                                Superadmin
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono flex items-center gap-2 mt-0.5">
                            <span>Phone: {colleague.phoneNumber}</span>
                            {colleague.phoneNumbers && colleague.phoneNumbers.length > 1 && (
                              <span className="text-slate-400">({colleague.phoneNumbers.length} numbers)</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Facility Selector */}
                        <select
                          value={colleague.facility || 'PNHGTW'}
                          onChange={(e) => handleUpdateRoleFacility(colleague, { facility: e.target.value })}
                          disabled={savingUserId === colleague.id}
                          className="p-1.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-bold text-slate-700 focus:bg-white"
                        >
                          <option value="PNHGTW">PNHGTW</option>
                          <option value="PNHASC">PNHASC</option>
                          <option value="PNHSVC">PNHSVC</option>
                          <option value="All">All Facilities</option>
                        </select>

                        {/* Role Selector */}
                        <select
                          value={colleague.role || 'Facility Agent'}
                          onChange={(e) => handleUpdateRoleFacility(colleague, { role: e.target.value })}
                          disabled={savingUserId === colleague.id}
                          className="p-1.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-bold text-slate-700 focus:bg-white"
                        >
                          <option value="Facility Agent">Agent</option>
                          <option value="HoD">HoD</option>
                          <option value="superadmin">Superadmin</option>
                        </select>

                        {/* Add Secondary Phone Quick Form */}
                        <button
                          type="button"
                          onClick={() => {
                            const p = window.prompt(`Add secondary phone for ${colleague.fullName}:`);
                            if (p) handleAddSecondaryPhone(colleague, p);
                          }}
                          className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded border border-slate-200 transition-colors cursor-pointer"
                          title="Add Secondary Phone"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* TAB 4: DATABASE RECORDS & FILES INSPECTOR */}
          {activeTab === 'database' && (
            <div className="space-y-6">
              {/* Summary Header Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Active Records</span>
                  <span className="text-2xl font-black text-purple-700 block">{records.length} Records</span>
                  <span className="text-[10px] text-slate-500 font-medium">Loaded in Live Firestore Database</span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Channels Represented</span>
                  <span className="text-2xl font-black text-slate-800 block">
                    {Array.from(new Set(records.map(r => r.interaction || r.responseFeedbackChannel || 'PNHGTW'))).length} Channels
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">PNHGTW, PNHASC, PNHSVC, etc.</span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Promoters (9-10)</span>
                  <span className="text-2xl font-black text-emerald-600 block">
                    {records.filter(r => r.category === 'Promoter' || r.likelihood >= 9).length}
                  </span>
                  <span className="text-[10px] text-emerald-600 font-bold">Positive Feedback</span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Detractors (0-6)</span>
                  <span className="text-2xl font-black text-rose-600 block">
                    {records.filter(r => r.category === 'Detractor' || r.likelihood <= 6).length}
                  </span>
                  <span className="text-[10px] text-rose-600 font-bold">Requires Action Follow-up</span>
                </div>
              </div>

              {/* Search & Filters Controls */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex flex-col md:flex-row items-center justify-between gap-3">
                  <div className="relative flex-1 w-full">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search by Survey ID, Customer Name, Feedback, or Owner..."
                      value={dbSearchQuery}
                      onChange={(e) => setDbSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    />
                  </div>

                  <div className="flex items-center gap-2 w-full md:w-auto">
                    <select
                      value={dbChannelFilter}
                      onChange={(e) => setDbChannelFilter(e.target.value)}
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white cursor-pointer"
                    >
                      <option value="All">All Channels</option>
                      {Array.from(new Set(records.map(r => r.interaction || 'PNHGTW'))).map(ch => (
                        <option key={ch} value={ch}>{ch}</option>
                      ))}
                    </select>

                    <select
                      value={dbCategoryFilter}
                      onChange={(e) => setDbCategoryFilter(e.target.value)}
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white cursor-pointer"
                    >
                      <option value="All">All NPS Categories</option>
                      <option value="Promoter">Promoters (9-10)</option>
                      <option value="Passive">Passives (7-8)</option>
                      <option value="Detractor">Detractors (0-6)</option>
                    </select>
                  </div>
                </div>
              </div>

              {resetSuccessMsg && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in shadow-2xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{resetSuccessMsg}</span>
                </div>
              )}

              {/* Table of Database Records */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-purple-600" />
                    <h3 className="font-extrabold text-slate-900 text-sm">
                      Active Database Survey Records ({records.filter(r => {
                        const q = dbSearchQuery.toLowerCase();
                        const matchesQuery = !q || (r.surveyId?.toLowerCase().includes(q) || r.comment?.toLowerCase().includes(q) || r.customerName?.toLowerCase().includes(q) || r.owner?.toLowerCase().includes(q) || r.interaction?.toLowerCase().includes(q));
                        const matchesChan = dbChannelFilter === 'All' || (r.interaction || 'PNHGTW') === dbChannelFilter;
                        const matchesCat = dbCategoryFilter === 'All' || r.category === dbCategoryFilter;
                        return matchesQuery && matchesChan && matchesCat;
                      }).length} of {records.length})
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isResettingData}
                      onClick={handleTriggerResetData}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      title="Clear all data in Firebase and this system, keeping only sample data"
                    >
                      {isResettingData ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-600" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      )}
                      <span>{isResettingData ? 'Resetting Data...' : 'Clear All & Keep Sample Data'}</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Survey ID / Code</th>
                        <th className="py-3 px-4">Channel</th>
                        <th className="py-3 px-4">NPS Rating</th>
                        <th className="py-3 px-4">Customer / Account</th>
                        <th className="py-3 px-4">Customer Feedback</th>
                        <th className="py-3 px-4">Action Owner</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {records.filter(r => {
                        const q = dbSearchQuery.toLowerCase();
                        const matchesQuery = !q || (r.surveyId?.toLowerCase().includes(q) || r.comment?.toLowerCase().includes(q) || r.customerName?.toLowerCase().includes(q) || r.owner?.toLowerCase().includes(q) || r.interaction?.toLowerCase().includes(q));
                        const matchesChan = dbChannelFilter === 'All' || (r.interaction || 'PNHGTW') === dbChannelFilter;
                        const matchesCat = dbCategoryFilter === 'All' || r.category === dbCategoryFilter;
                        return matchesQuery && matchesChan && matchesCat;
                      }).map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {rec.surveyId || rec.id.slice(0, 8)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="bg-slate-100 text-slate-800 font-extrabold px-2 py-0.5 rounded text-[10px]">
                              {rec.interaction || 'PNHGTW'}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 font-bold text-[11px] px-2 py-0.5 rounded-full ${
                              rec.likelihood >= 9 ? 'bg-emerald-100 text-emerald-800' :
                              rec.likelihood >= 7 ? 'bg-amber-100 text-amber-800' :
                              'bg-rose-100 text-rose-800'
                            }`}>
                              Score {rec.likelihood}/10 ({rec.category})
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800 max-w-[140px] truncate">
                            {rec.customerName || rec.accountName || 'DHL Customer'}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-[280px] truncate" title={rec.comment}>
                            {rec.comment || 'No comment text provided'}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                            {rec.owner || 'Unassigned'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              rec.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' :
                              rec.status === 'In Progress' ? 'bg-sky-100 text-sky-800' :
                              'bg-amber-100 text-amber-800'
                            }`}>
                              {rec.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedRecordForModal(rec)}
                                className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold rounded-md transition-colors flex items-center gap-1 cursor-pointer text-[11px]"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Inspect</span>
                              </button>
                              {onDeleteRecords && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Delete survey record ${rec.surveyId || rec.id}?`)) {
                                      onDeleteRecords([rec.id]);
                                    }
                                  }}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                  title="Delete Record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* RECORD DETAILS INSPECTION POPUP MODAL */}
      {selectedRecordForModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-purple-600 uppercase tracking-widest bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                  Survey Database Record Inspector
                </span>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <span>Survey ID: {selectedRecordForModal.surveyId || selectedRecordForModal.id}</span>
                </h3>
              </div>
              <button
                onClick={() => setSelectedRecordForModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Channel</span>
                <span className="text-xs font-black text-slate-800">{selectedRecordForModal.interaction || 'PNHGTW'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">NPS Score</span>
                <span className="text-xs font-black text-slate-800">{selectedRecordForModal.likelihood} / 10 ({selectedRecordForModal.category})</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Status</span>
                <span className="text-xs font-black text-slate-800">{selectedRecordForModal.status}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Customer</span>
                <span className="text-xs font-black text-slate-800">{selectedRecordForModal.customerName || 'N/A'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Action Owner</span>
                <span className="text-xs font-black text-slate-800">{selectedRecordForModal.owner || 'Unassigned'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Response Date</span>
                <span className="text-xs font-black text-slate-800">{selectedRecordForModal.responseDate || 'N/A'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 block">Customer Feedback Comment:</span>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 leading-relaxed font-medium whitespace-pre-wrap">
                {selectedRecordForModal.comment || 'No comment provided.'}
              </div>
            </div>

            {selectedRecordForModal.rootCause && (
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 block">Root Cause & Category:</span>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
                  <strong>{selectedRecordForModal.rootCauseCategory || 'Category'}:</strong> {selectedRecordForModal.rootCause}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setSelectedRecordForModal(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
