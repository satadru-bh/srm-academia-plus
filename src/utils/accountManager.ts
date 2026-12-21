import { StudentUserResponse, TimetableResponse } from '../api/types';

export const MAX_SAVED_ACCOUNTS = 5;
export const SAVED_ACCOUNTS_STORAGE_KEY = 'srm_saved_accounts_v1';
export const BIOMETRIC_CONFIG_STORAGE_KEY = 'srm_biometric_lock_v1';

export interface SavedAccount {
  netId: string;
  name: string;
  regNo: string;
  email: string;
  semester?: number | string;
  batch?: number | string;
  sessionToken: string;
  csrfToken?: string;
  spSessionId?: string | null;
  snapshot: StudentUserResponse;
  timetable?: TimetableResponse | null;
  lastUsedAt: number;
}

export interface BiometricConfig {
  enabled: boolean;
  credentialId: string;
  enrolledAt: number;
}

function normalizeNetId(value: string): string {
  return (value || '').split('@')[0].trim().toLowerCase();
}

export function deriveNetIdFromUser(user: StudentUserResponse, fallbackNetId?: string | null): string {
  if (fallbackNetId && fallbackNetId.trim()) return normalizeNetId(fallbackNetId);
  if (user.profile?.email) return normalizeNetId(user.profile.email);
  if (user.profile?.regNo) return user.profile.regNo.trim().toLowerCase();
  return 'student';
}

export function loadSavedAccounts(): SavedAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedAccount => Boolean(item && typeof item.netId === 'string' && item.snapshot))
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

function persistSavedAccounts(accounts: SavedAccount[]): SavedAccount[] {
  const capped = [...accounts]
    .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
    .slice(0, MAX_SAVED_ACCOUNTS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // Ignore storage quota errors
    }
  }
  return capped;
}

export function upsertSavedAccount(account: SavedAccount): SavedAccount[] {
  const normalizedId = normalizeNetId(account.netId);
  const existing = loadSavedAccounts();
  const prev = existing.find((a) => normalizeNetId(a.netId) === normalizedId);
  const merged: SavedAccount = {
    ...prev,
    ...account,
    netId: normalizedId,
    timetable: account.timetable !== undefined ? account.timetable : prev?.timetable ?? null,
    spSessionId: account.spSessionId !== undefined ? account.spSessionId : prev?.spSessionId ?? null,
    lastUsedAt: account.lastUsedAt || Date.now(),
  };

  const withoutCurrent = existing.filter((a) => normalizeNetId(a.netId) !== normalizedId);
  return persistSavedAccounts([merged, ...withoutCurrent]);
}

export function removeSavedAccount(netId: string): SavedAccount[] {
  const normalizedId = normalizeNetId(netId);
  const filtered = loadSavedAccounts().filter((a) => normalizeNetId(a.netId) !== normalizedId);
  return persistSavedAccounts(filtered);
}

export function buildSavedAccount(
  user: StudentUserResponse,
  session: {
    sessionToken: string;
    csrfToken?: string | null;
    netId?: string | null;
    spSessionId?: string | null;
  },
  timetable?: TimetableResponse | null
): SavedAccount {
  const netId = deriveNetIdFromUser(user, session.netId);
  return {
    netId,
    name: user.profile?.name || netId,
    regNo: user.profile?.regNo || '',
    email: user.profile?.email || `${netId}@srmist.edu.in`,
    semester: user.profile?.semester,
    batch: user.profile?.batch,
    sessionToken: session.sessionToken,
    csrfToken: session.csrfToken || undefined,
    spSessionId: session.spSessionId ?? null,
    snapshot: user,
    timetable: timetable ?? null,
    lastUsedAt: Date.now(),
  };
}

export function loadBiometricConfig(): BiometricConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BIOMETRIC_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BiometricConfig;
    if (!parsed || !parsed.credentialId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBiometricConfig(config: BiometricConfig | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!config) {
      window.localStorage.removeItem(BIOMETRIC_CONFIG_STORAGE_KEY);
    } else {
      window.localStorage.setItem(BIOMETRIC_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage errors
  }
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function createChallenge(): Uint8Array<ArrayBuffer> {
  const arr = new Uint8Array(new ArrayBuffer(32));
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return arr;
}

export async function isBiometricSupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    return false;
  }
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return false;
  } catch {
    return false;
  }
}

export async function enrollDeviceBiometric(
  displayName: string
): Promise<{ success: boolean; config?: BiometricConfig; message?: string }> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return { success: false, message: 'biometric authentication is not available on this device.' };
  }

  try {
    const userIdBytes = new TextEncoder().encode(`academia-plus-device-${displayName || 'student'}`).slice(0, 32);
    const userId = new Uint8Array(userIdBytes.length);
    userId.set(userIdBytes);
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: createChallenge(),
        rp: { name: 'academia plus' },
        user: {
          id: userId,
          name: displayName || 'academia-user',
          displayName: displayName || 'academia user',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return { success: false, message: 'biometric setup was cancelled.' };
    }

    const config: BiometricConfig = {
      enabled: true,
      credentialId: bufferToBase64Url(credential.rawId),
      enrolledAt: Date.now(),
    };
    saveBiometricConfig(config);
    return { success: true, config };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { success: false, message: 'biometric verification was cancelled.' };
    }
    return { success: false, message: 'could not enable biometric lock on this browser.' };
  }
}

export async function verifyDeviceBiometric(
  credentialId: string
): Promise<{ success: boolean; message?: string }> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return { success: false, message: 'biometric authentication is not available on this device.' };
  }

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: createChallenge(),
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBuffer(credentialId),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    if (!assertion) {
      return { success: false, message: 'biometric verification failed.' };
    }
    return { success: true };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { success: false, message: 'biometric verification was cancelled.' };
    }
    return { success: false, message: 'biometric verification could not be completed.' };
  }
}
