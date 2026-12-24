import React, { useState, useEffect } from 'react';
import { 
  Shield, KeyRound, FileSpreadsheet, Users, CheckCircle2, XCircle, 
  RefreshCw, Sliders, Globe, Plus, Phone, Save, X, Building2, 
  AlertTriangle, Check, ExternalLink, Database, Lock, Smartphone, UserCheck,
  Webhook, Copy, Send, Zap, Code, ChevronDown, ChevronUp, Download, Upload,
  Search, Eye, Trash2, Filter, FileText, List, MessageSquare, Calendar, User
} from 'lucide-react';
import { ActionOwner, VoCRecord } from '../types';
import { fetchColleagues, saveColleague, fetchSignedUpAccounts, setAccountStatus, SignedUpAccount, AccountStatus } from '../services/accounts';
import SignUpApprovals from './SignUpApprovals';
import { exportMasterExcelWorkbook } from '../utils/excelDatabase';

interface SuperadminPanelProps {
  onClose: () => void;
  records: VoCRecord[];
  currentUser: ActionOwner | null;
  initialTab?: 'otp' | 'sharepoint' | 'users' | 'database';
  onTabChange?: (tab: 'otp' | 'sharepoint' | 'users' | 'database') => void;
  onDeleteRecords?: (ids: string[]) => void;
}

export default function SuperadminPanel({ onClose, records, currentUser, initialTab = 'users', onDeleteRecords, onTabChange }: SuperadminPanelProps) {
  const [activeTab, setTab] = useState<'otp' | 'sharepoint' | 'users' | 'database'>(initialTab);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const setActiveTab = (t: 'otp' | 'sharepoint' | 'users' | 'database') => {
    setTab(t);
    onTabChange?.(t);
  };

  // --- DATABASE INSPECTOR STATE ---
  const [dbSearchQuery, setDbSearchQuery] = useState('');
  const [dbChannelFilter, setDbChannelFilter] = useState('All');
  const [dbCategoryFilter, setDbCategoryFilter] = useState('All');
  const [selectedRecordForModal, setSelectedRecordForModal] = useState<VoCRecord | null>(null);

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

  // Google sign-ups (/users profiles) waiting for approval
  const [signUps, setSignUps] = useState<SignedUpAccount[]>([]);
  const [loadingSignUps, setLoadingSignUps] = useState(true);
  const [signUpError, setSignUpError] = useState<string | null>(null);

  const loadSignUps = async () => {
    try {
      setLoadingSignUps(true);
      setSignUpError(null);
      setSignUps(await fetchSignedUpAccounts());
    } catch (err) {
      console.error('Error fetching sign-ups:', err);
      setSignUpError("Couldn't load sign-ups. Check that the latest Firestore rules are published, then press Refresh.");
    } finally {
      setLoadingSignUps(false);
    }
  };

  const handleDecideSignUp = async (
    account: SignedUpAccount,
    status: AccountStatus,
    fields: { role: 'Facility Agent' | 'HoD'; facility: string }
  ) => {
    try {
      await setAccountStatus(account.uid, status, status === 'approved' ? fields : {});
      setSignUps(prev => prev.map(a => a.uid === account.uid
        ? { ...a, status, ...(status === 'approved' ? fields : {}) }
        : a));
      setUserSuccessMsg(status === 'approved'
        ? `Approved ${account.fullName}. They can open the dashboard now.`
        : `Declined ${account.fullName}.`);
      setTimeout(() => setUserSuccessMsg(null), 3000);
    } catch (err) {
      setUserErrorMsg(`Couldn't save the decision for ${account.fullName}. Try again.`);
    }
  };

  // Load colleagues and sign-ups on mount
  useEffect(() => {
    loadColleaguesList();
    loadSignUps();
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
  const waitingCount = pendingUsers.length + signUps.filter(a => a.status === 'pending').length;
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
            onClick={() => setActiveTab('sharepoint')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'sharepoint'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Export to Excel</span>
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
            {waitingCount > 0 && (
              <span className="bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full" aria-label={`${waitingCount} waiting for approval`}>
                {waitingCount}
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

          {/* EXPORT TO EXCEL */}
          {activeTab === 'sharepoint' && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="space-y-1">
                  <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    Download all cases as Excel
                  </h3>
                  <p className="text-xs text-slate-600">
                    Saves every case on this computer ({records.length} records), with status, PIC, deadline and notes, as one Excel file.
                    To share it with the team, upload the file to the ICCC folder on SharePoint yourself.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportMasterExcelWorkbook(records, currentUser)}
                  disabled={records.length === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-lg shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download Excel file
                </button>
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

              {/* 0. GOOGLE SIGN-UPS WAITING FOR APPROVAL */}
              <SignUpApprovals
                accounts={signUps}
                loading={loadingSignUps}
                error={signUpError}
                onDecide={handleDecideSignUp}
                onReload={loadSignUps}
              />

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
