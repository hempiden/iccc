/**
 * Accounts service: everything that still lives in Firebase.
 * Sign-in profiles (/users/{uid}), login settings (/system_settings) and the
 * colleague directory (/colleagues). Survey data never comes through here;
 * it is kept on this computer by src/data/surveyStore.ts.
 */
import { User as FirebaseUser } from 'firebase/auth';
import { collection, doc, getDocs, getDoc, setDoc } from 'firebase/firestore/lite';
import { ActionOwner } from '../types';
import { auth, db, handleFirestoreError, OperationType } from '../utils/firebase';
import { sanitizeFirestoreId } from '../utils/ids';

const COLLEAGUE_STORAGE_KEY = 'dhl_voc_colleagues_v2';
const SYSTEM_SETTINGS_KEY = 'dhl_system_settings_v1';
const BOOTSTRAPPED_ADMIN_EMAIL = 'hempiden@gmail.com';


export interface SystemLoginSettings {
  sandboxOtpEnabled: boolean;
  allowedCountryCodes?: string[];
  lastUpdatedBy?: string;
  updatedAt?: string;
}

export const DEFAULT_INITIAL_COLLEAGUES: ActionOwner[] = [
  {
    id: 'superadmin-hempiden-1',
    username: 'hempiden.superadmin',
    fullName: 'Hempiden (Superadmin)',
    role: 'superadmin',
    department: 'Management',
    phoneNumber: '+85561999906',
    phoneNumbers: ['+85561999906', '+85561999905', '+855964277775', '+15555555555'],
    email: 'hempiden@gmail.com',
    facility: 'All',
    status: 'approved',
    avatarUrl: 'https://api.dicebear.com/7.x/initials/svg?seed=Hempiden',
  },
  {
    id: 'colleague-2',
    username: 'panha.chhun',
    fullName: 'Panha Chhun',
    role: 'Customs Clearance Agent',
    department: 'Clearance Operations',
    phoneNumber: '+85512345678',
    phoneNumbers: ['+85512345678'],
    facility: 'PNHGTW',
    status: 'approved',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&fit=crop&q=80',
  },
  {
    id: 'colleague-3',
    username: 'sreynich.kong',
    fullName: 'Sreynich Kong',
    role: 'Retail Supervisor',
    department: 'Counter Services',
    phoneNumber: '+85587654321',
    phoneNumbers: ['+85587654321'],
    facility: 'PNHGTW',
    status: 'approved',
    avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=80&fit=crop&q=80',
  },
  {
    id: 'colleague-4',
    username: 'thida.sovann',
    fullName: 'Thida Sovann',
    role: 'Resolution Specialist',
    department: 'Escalations Team',
    phoneNumber: '+85598765432',
    phoneNumbers: ['+85598765432'],
    facility: 'PNHGTW',
    status: 'approved',
    avatarUrl: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=80&fit=crop&q=80',
  },
  {
    id: 'colleague-5',
    username: 'sok.chea',
    fullName: 'Sok Chea',
    role: 'Facility Agent',
    department: 'Operations',
    phoneNumber: '+15552222222',
    phoneNumbers: ['+15552222222'],
    facility: 'PNHGTW',
    status: 'approved',
    avatarUrl: 'https://api.dicebear.com/7.x/initials/svg?seed=SokChea',
  },
];


function truncateStr(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim();
  if (!s) return undefined;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function normalizePhoneNumber(raw: string): string {
  if (!raw) return '';
  let cleaned = raw.replace(/[\s\-\(\)]/g, '');

  if (cleaned.startsWith('+8550')) {
    cleaned = '+855' + cleaned.slice(5);
  } else if (cleaned.startsWith('8550')) {
    cleaned = '+855' + cleaned.slice(4);
  } else if (cleaned.startsWith('0') && !cleaned.startsWith('+') && !cleaned.startsWith('855')) {
    cleaned = '+855' + cleaned.slice(1);
  } else if (cleaned.startsWith('855') && !cleaned.startsWith('+')) {
    cleaned = '+' + cleaned;
  } else if (cleaned && !cleaned.startsWith('+')) {
    cleaned = '+' + cleaned;
  }
  return cleaned;
}

// =============================================================================
// AUTHENTICATED USER PROFILE (Master Gate Anchor: /users/{userId})
// =============================================================================
export async function ensureUserProfile(firebaseUser: FirebaseUser): Promise<ActionOwner> {
  const uid = firebaseUser.uid;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const isBootstrappedAdmin =
    firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
    firebaseUser.emailVerified === true;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const role = isBootstrappedAdmin
        ? 'superadmin'
        : String(existing.role || 'Facility Agent');
      const fullName =
        String(existing.fullName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User');
      const username =
        String(existing.username || fullName.toLowerCase().replace(/[^a-z0-9]+/g, '.') || uid.slice(0, 12));

      return {
        id: uid,
        uid,
        username,
        fullName,
        email: String(existing.email || firebaseUser.email || ''),
        role,
        department: String(existing.department || (isBootstrappedAdmin ? 'Management' : 'Operations')),
        facility: String(existing.facility || (isBootstrappedAdmin ? 'All' : 'PNHGTW')),
        phoneNumber: existing.phoneNumber ? String(existing.phoneNumber) : undefined,
        phoneNumbers: Array.isArray(existing.phoneNumbers)
          ? (existing.phoneNumbers as string[])
          : undefined,
        status: (existing.status as 'approved' | 'pending' | 'rejected') || 'approved',
        avatarUrl:
          String(
            existing.avatarUrl ||
              firebaseUser.photoURL ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fullName)}`
          ),
      };
    }

    const displayName =
      truncateStr(firebaseUser.displayName, 150) ||
      truncateStr(firebaseUser.email?.split('@')[0], 150) ||
      'Workspace User';
    const username =
      truncateStr(displayName.toLowerCase().replace(/[^a-z0-9]+/g, '.'), 128) ||
      `user_${uid.slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    const newProfilePayload: Record<string, unknown> = {
      uid,
      username,
      fullName: displayName,
      role: isBootstrappedAdmin ? 'superadmin' : 'Facility Agent',
      department: isBootstrappedAdmin ? 'Management' : 'Operations',
      facility: isBootstrappedAdmin ? 'All' : 'PNHGTW',
      // A new teammate waits until the superadmin approves them (Superadmin → Users).
      status: isBootstrappedAdmin ? 'approved' : 'pending',
      avatarUrl:
        truncateStr(firebaseUser.photoURL, 1024) ||
        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const email = truncateStr(firebaseUser.email, 254);
    if (email) {
      newProfilePayload.email = email;
    }

    await setDoc(userRef, newProfilePayload);

    return {
      id: uid,
      uid,
      username,
      fullName: displayName,
      email: email || '',
      role: String(newProfilePayload.role),
      department: String(newProfilePayload.department),
      facility: String(newProfilePayload.facility),
      status: newProfilePayload.status as 'approved' | 'pending',
      avatarUrl: String(newProfilePayload.avatarUrl),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }
}

// =============================================================================
// SIGN-UPS: the superadmin lists everyone who signed in and approves or declines
// =============================================================================
export type AccountStatus = 'approved' | 'pending' | 'rejected';

export interface SignedUpAccount {
  uid: string;
  fullName: string;
  email: string;
  role: string;
  facility: string;
  status: AccountStatus;
  avatarUrl?: string;
  createdAt?: string;
}

/** Everyone with a /users profile (superadmin only; the rules refuse anyone else). */
export async function fetchSignedUpAccounts(): Promise<SignedUpAccount[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    const status = ['approved', 'pending', 'rejected'].includes(String(data.status))
      ? (data.status as AccountStatus)
      : 'approved';
    return {
      uid: d.id,
      fullName: String(data.fullName || data.email || d.id),
      email: String(data.email || ''),
      role: String(data.role || 'Facility Agent'),
      facility: String(data.facility || 'PNHGTW'),
      status,
      avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
      createdAt: data.createdAt ? String(data.createdAt) : undefined,
    };
  });
}

/** Superadmin approves or declines a sign-up, optionally setting role and facility. */
export async function setAccountStatus(
  uid: string,
  status: AccountStatus,
  fields: { role?: 'Facility Agent' | 'HoD'; facility?: string } = {}
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('This account no longer exists.');
    const existing = snap.data() as Record<string, unknown>;
    const payload: Record<string, unknown> = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
    };
    if (fields.role) payload.role = fields.role;
    const facility = truncateStr(fields.facility, 64);
    if (facility) payload.facility = facility;
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserProfile(user: ActionOwner): Promise<void> {
  const uid = user.uid || user.id;
  if (!uid) return;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(userRef);
    const existing = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : {};

    const payload: Record<string, unknown> = {
      uid,
      username: truncateStr(user.username || existing.username, 128) || `user_${uid.slice(0, 8)}`,
      fullName: truncateStr(user.fullName, 150) || 'Workspace User',
      role: existing.role || user.role || 'Facility Agent',
      status: existing.status || user.status || 'approved',
      department: truncateStr(user.department || existing.department, 120) || 'Operations',
      facility: truncateStr(user.facility || existing.facility, 64) || 'PNHGTW',
      updatedAt: new Date().toISOString(),
    };

    if (existing.createdAt) {
      payload.createdAt = existing.createdAt;
    } else {
      payload.createdAt = new Date().toISOString();
    }

    const email = truncateStr(user.email, 254);
    if (email) payload.email = email;

    const phone = truncateStr(user.phoneNumber, 40);
    if (phone) payload.phoneNumber = phone;

    if (Array.isArray(user.phoneNumbers) && user.phoneNumbers.length > 0) {
      payload.phoneNumbers = user.phoneNumbers
        .map((p) => truncateStr(p, 40))
        .filter((p): p is string => Boolean(p))
        .slice(0, 10);
    }

    const avatarUrl = truncateStr(user.avatarUrl, 1024);
    if (avatarUrl) payload.avatarUrl = avatarUrl;

    await setDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userDocPath);
  }
}

// =============================================================================
// SYSTEM LOGIN SETTINGS (/system_settings/auth_settings)
// =============================================================================
export async function fetchSystemLoginSettings(): Promise<SystemLoginSettings> {
  const defaultFallback: SystemLoginSettings = {
    sandboxOtpEnabled: true,
    allowedCountryCodes: ['+855', '+1'],
    lastUpdatedBy: 'Superadmin',
    updatedAt: new Date().toISOString(),
  };

  try {
    if (db && auth.currentUser) {
      const snap = await getDoc(doc(db, 'system_settings', 'auth_settings'));
      if (snap.exists()) {
        const data = snap.data() as SystemLoginSettings;
        localStorage.setItem(SYSTEM_SETTINGS_KEY, JSON.stringify(data));
        localStorage.setItem('dhl_sandbox_otp_enabled', String(data.sandboxOtpEnabled));
        return data;
      }
    }
  } catch (err) {
    console.warn('Falling back to local storage for system settings:', err);
  }

  try {
    const raw = localStorage.getItem(SYSTEM_SETTINGS_KEY);
    if (raw) {
      return JSON.parse(raw) as SystemLoginSettings;
    }
    return defaultFallback;
  } catch {
    return defaultFallback;
  }
}

export async function saveSystemLoginSettings(
  settings: Partial<SystemLoginSettings>,
  updatedBy?: string
): Promise<void> {
  const current = await fetchSystemLoginSettings();
  const merged: SystemLoginSettings = {
    sandboxOtpEnabled:
      typeof settings.sandboxOtpEnabled === 'boolean'
        ? settings.sandboxOtpEnabled
        : current.sandboxOtpEnabled,
    allowedCountryCodes: (settings.allowedCountryCodes || current.allowedCountryCodes || ['+855', '+1']).slice(0, 20),
    lastUpdatedBy: truncateStr(updatedBy || current.lastUpdatedBy || 'Superadmin', 150),
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(SYSTEM_SETTINGS_KEY, JSON.stringify(merged));
    localStorage.setItem('dhl_sandbox_otp_enabled', String(merged.sandboxOtpEnabled));
  } catch {
    // ignore localStorage errors
  }

  if (db && auth.currentUser) {
    const path = 'system_settings/auth_settings';
    try {
      await setDoc(doc(db, 'system_settings', 'auth_settings'), merged);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

// =============================================================================
function isCurrentUserBootstrappedAdmin(): boolean {
  return (
    auth.currentUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
    auth.currentUser?.emailVerified === true
  );
}

/** Demo people who are not DHL staff; dropped even if an old copy is still saved. */
const REMOVED_COLLEAGUE_USERNAMES = new Set(['rothana.art']);
const withoutRemoved = (list: ActionOwner[]): ActionOwner[] =>
  list.filter((c) => !REMOVED_COLLEAGUE_USERNAMES.has((c.username || '').toLowerCase()));

export async function fetchColleagues(): Promise<ActionOwner[]> {
  // Only admins can list /colleagues (PII-isolated in firestore.rules)
  if (db && isCurrentUserBootstrappedAdmin()) {
    try {
      const snap = await getDocs(collection(db, 'colleagues'));
      if (!snap.empty) {
        const list = withoutRemoved(snap.docs.map((d) => d.data() as ActionOwner));
        localStorage.setItem(COLLEAGUE_STORAGE_KEY, JSON.stringify(list));
        return list;
      }
    } catch (error) {
      console.warn('Error reading colleagues from Firestore:', error);
    }
  }

  try {
    const raw = localStorage.getItem(COLLEAGUE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ActionOwner[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return withoutRemoved(parsed);
      }
    }
    return DEFAULT_INITIAL_COLLEAGUES;
  } catch {
    return DEFAULT_INITIAL_COLLEAGUES;
  }
}

export async function saveColleague(colleague: ActionOwner): Promise<void> {
  // If user is updating their own profile, persist to /users/{uid}
  if (auth.currentUser && (colleague.uid === auth.currentUser.uid || colleague.id === auth.currentUser.uid)) {
    await saveUserProfile({ ...colleague, uid: auth.currentUser.uid, id: auth.currentUser.uid });
    if (!isCurrentUserBootstrappedAdmin()) {
      return;
    }
  }

  const cleanId = sanitizeFirestoreId(colleague.id, 'colleague');
  const payload: Record<string, unknown> = {
    id: cleanId,
    fullName: truncateStr(colleague.fullName, 150) || 'Colleague',
    role: truncateStr(colleague.role, 64) || 'Facility Agent',
  };

  const optionalStrings: Array<[keyof ActionOwner, number]> = [
    ['uid', 128],
    ['username', 128],
    ['department', 120],
    ['facility', 64],
    ['phoneNumber', 40],
    ['email', 254],
    ['avatarUrl', 1024],
  ];
  for (const [key, maxLen] of optionalStrings) {
    const val = truncateStr(colleague[key], maxLen);
    if (val) payload[key] = val;
  }
  if (colleague.status && ['pending', 'approved', 'rejected'].includes(colleague.status)) {
    payload.status = colleague.status;
  }
  if (Array.isArray(colleague.phoneNumbers)) {
    payload.phoneNumbers = colleague.phoneNumbers
      .map((p) => truncateStr(p, 40))
      .filter((p): p is string => Boolean(p))
      .slice(0, 10);
  }

  if (db && isCurrentUserBootstrappedAdmin()) {
    const docPath = `colleagues/${cleanId}`;
    try {
      await setDoc(doc(db, 'colleagues', cleanId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  try {
    const list = await fetchColleagues();
    const idx = list.findIndex((c) => c.id === cleanId || c.username === colleague.username);
    const merged = { ...colleague, id: cleanId };
    if (idx >= 0) list[idx] = { ...list[idx], ...merged };
    else list.push(merged);
    localStorage.setItem(COLLEAGUE_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore localStorage errors
  }
}

export async function findColleagueByPhoneNumber(phoneNumber: string): Promise<ActionOwner | null> {
  try {
    const cleanPhone = normalizePhoneNumber(phoneNumber);
    const colleagues = await fetchColleagues();
    const existing = colleagues.find((c) => {
      const matchPrimary = normalizePhoneNumber(c.phoneNumber || '') === cleanPhone;
      const matchArray = c.phoneNumbers?.some((p) => normalizePhoneNumber(p) === cleanPhone);
      return matchPrimary || matchArray;
    });
    return existing || null;
  } catch {
    return null;
  }
}

