import React, { useState } from 'react';
import { Check, RefreshCw, UserCheck } from 'lucide-react';
import type { SignedUpAccount, AccountStatus } from '../services/accounts';
import { FACILITY_CHIPS } from '../utils/parser';

interface Props {
  accounts: SignedUpAccount[];
  loading: boolean;
  error: string | null;
  onDecide: (
    account: SignedUpAccount,
    status: AccountStatus,
    fields: { role: 'Facility Agent' | 'HoD'; facility: string }
  ) => Promise<void>;
  onReload: () => void;
}

const FACILITIES = FACILITY_CHIPS;

/** Google sign-ups waiting for the superadmin, plus anyone declined earlier. */
export default function SignUpApprovals({ accounts, loading, error, onDecide, onReload }: Props) {
  const waiting = accounts.filter((a) => a.status === 'pending');
  const declined = accounts.filter((a) => a.status === 'rejected');
  const [choice, setChoice] = useState<Record<string, { role: 'Facility Agent' | 'HoD'; facility: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const pick = (a: SignedUpAccount) =>
    choice[a.uid] || { role: a.role === 'HoD' ? 'HoD' : 'Facility Agent', facility: a.facility || 'PNHGTW' };

  const decide = async (a: SignedUpAccount, status: AccountStatus) => {
    if (status === 'rejected' && !window.confirm(`Decline access for ${a.fullName}?`)) return;
    setBusy(a.uid);
    try {
      await onDecide(a, status, pick(a));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4" aria-labelledby="signups-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="signups-title" className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-amber-600" aria-hidden />
            Waiting for approval
          </h3>
          <p className="text-xs text-slate-500">
            Teammates who signed up with Google. They can't open the dashboard until you approve them.
          </p>
        </div>
        <button type="button" onClick={onReload} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3.5" aria-hidden /> Refresh
        </button>
      </div>

      {error ? (
        <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800">{error}</div>
      ) : loading ? (
        <div className="py-6 text-center text-xs text-slate-500">Loading sign-ups…</div>
      ) : waiting.length === 0 ? (
        <div className="py-5 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          Nobody is waiting. When a teammate signs up with Google, they appear here.
        </div>
      ) : (
        <ul className="space-y-3">
          {waiting.map((a) => {
            const p = pick(a);
            return (
              <li key={a.uid} className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">{a.fullName}</div>
                  <div className="text-xs text-slate-600 truncate">{a.email || 'No email'}</div>
                  {a.createdAt && (
                    <div className="text-[11px] text-slate-500">Signed up {new Date(a.createdAt).toLocaleString()}</div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[11px] text-slate-600">
                    <span className="sr-only">Role</span>
                    <select
                      value={p.role}
                      onChange={(e) => setChoice((c) => ({ ...c, [a.uid]: { ...p, role: e.target.value as 'Facility Agent' | 'HoD' } }))}
                      className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                    >
                      <option value="Facility Agent">Facility Agent</option>
                      <option value="HoD">HoD</option>
                    </select>
                  </label>
                  <label className="text-[11px] text-slate-600">
                    <span className="sr-only">Facility</span>
                    <select
                      value={p.facility}
                      onChange={(e) => setChoice((c) => ({ ...c, [a.uid]: { ...p, facility: e.target.value } }))}
                      className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                    >
                      {FACILITIES.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => decide(a, 'rejected')}
                    disabled={busy === a.uid}
                    className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold border border-slate-300 rounded-lg"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => decide(a, 'approved')}
                    disabled={busy === a.uid}
                    className="px-3 py-1.5 bg-[#FFCC00] hover:bg-amber-300 text-slate-900 text-xs font-bold rounded-lg flex items-center gap-1"
                  >
                    {busy === a.uid ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Check className="w-3.5 h-3.5" aria-hidden />}
                    Approve
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {declined.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-slate-600 font-semibold">Declined ({declined.length})</summary>
          <ul className="mt-2 space-y-2">
            {declined.map((a) => (
              <li key={a.uid} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200">
                <span className="truncate"><strong>{a.fullName}</strong> <span className="text-slate-500">{a.email}</span></span>
                <button type="button" onClick={() => decide(a, 'approved')} disabled={busy === a.uid} className="font-bold text-slate-700 hover:text-slate-900 underline underline-offset-2">
                  Approve after all
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
