import { describe, it, expect, beforeEach } from 'vitest';
import {
  MAX_SAVED_ACCOUNTS,
  SAVED_ACCOUNTS_STORAGE_KEY,
  BIOMETRIC_CONFIG_STORAGE_KEY,
  SavedAccount,
  loadSavedAccounts,
  upsertSavedAccount,
  removeSavedAccount,
  loadBiometricConfig,
  saveBiometricConfig,
} from '../accountManager';
import { StudentUserResponse } from '../../api/types';

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeAccount(netId: string, lastUsedAt: number): SavedAccount {
  const snapshot: StudentUserResponse = {
    profile: {
      name: `Student ${netId}`,
      regNo: `RA251100301${netId.slice(-4)}`,
      email: `${netId}@srmist.edu.in`,
      department: 'CSE',
      program: 'B.Tech',
      semester: 3,
      batch: 2,
      section: 'A',
      comboBatch: '2/2',
    },
    attendance: [],
    marks: [],
  };
  return {
    netId,
    name: snapshot.profile.name,
    regNo: snapshot.profile.regNo,
    email: snapshot.profile.email || `${netId}@srmist.edu.in`,
    semester: 3,
    batch: 2,
    sessionToken: `tok-${netId}`,
    snapshot,
    lastUsedAt,
  };
}

describe('accountManager storage & cap', () => {
  beforeEach(() => {
    const storage = makeMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    });
    window.localStorage.removeItem(SAVED_ACCOUNTS_STORAGE_KEY);
    window.localStorage.removeItem(BIOMETRIC_CONFIG_STORAGE_KEY);
  });

  it('caps saved accounts at 5 and evicts the oldest unused account', () => {
    for (let i = 1; i <= 6; i++) {
      upsertSavedAccount(makeAccount(`st000${i}`, i * 1000));
    }
    const saved = loadSavedAccounts();
    expect(saved).toHaveLength(MAX_SAVED_ACCOUNTS);
    expect(saved.map((a) => a.netId)).toEqual(['st0006', 'st0005', 'st0004', 'st0003', 'st0002']);
  });

  it('updates an existing account in place without creating duplicates', () => {
    upsertSavedAccount(makeAccount('ab1234', 1000));
    upsertSavedAccount(makeAccount('cd5678', 2000));
    upsertSavedAccount({ ...makeAccount('ab1234', 3000), name: 'Updated Name' });

    const saved = loadSavedAccounts();
    expect(saved).toHaveLength(2);
    expect(saved[0].netId).toBe('ab1234');
    expect(saved[0].name).toBe('Updated Name');
  });

  it('removes accounts cleanly and persists biometric configuration', () => {
    upsertSavedAccount(makeAccount('ab1234', 1000));
    upsertSavedAccount(makeAccount('cd5678', 2000));
    const remaining = removeSavedAccount('ab1234');
    expect(remaining.map((a) => a.netId)).toEqual(['cd5678']);

    saveBiometricConfig({ enabled: true, credentialId: 'cred-123', enrolledAt: 5000 });
    expect(loadBiometricConfig()?.credentialId).toBe('cred-123');
    saveBiometricConfig(null);
    expect(loadBiometricConfig()).toBeNull();
  });
});
