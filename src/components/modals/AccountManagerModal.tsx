import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import {
  MAX_SAVED_ACCOUNTS,
  BiometricConfig,
  loadBiometricConfig,
  saveBiometricConfig,
  isBiometricSupported,
  enrollDeviceBiometric,
  verifyDeviceBiometric,
} from '../../utils/accountManager';

interface AccountManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AccountManagerModal: React.FC<AccountManagerModalProps> = ({ isOpen, onClose }) => {
  const {
    user,
    savedAccounts,
    switchAccount,
    removeAccount,
    addAccountLogin,
    logout,
  } = useSession();

  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricConfig, setBiometricConfig] = useState<BiometricConfig | null>(() => loadBiometricConfig());
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [newNetId, setNewNetId] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const activeNetId = (
    user?.profile?.email?.split('@')[0] ||
    user?.profile?.regNo ||
    ''
  ).toLowerCase();

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setBiometricConfig(loadBiometricConfig());
    let cancelled = false;
    isBiometricSupported().then((ok) => {
      if (!cancelled) setBiometricSupported(ok);
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const handleToggleBiometric = async () => {
    setFeedback(null);
    if (biometricConfig?.enabled) {
      saveBiometricConfig(null);
      setBiometricConfig(null);
      setFeedback('biometric switch disabled.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await enrollDeviceBiometric(user?.profile?.name || activeNetId || 'student');
      if (res.success && res.config) {
        setBiometricConfig(res.config);
        setFeedback('biometric switch enabled on this device.');
      } else {
        setFeedback(res.message || 'could not enable biometric switch.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSwitch = async (targetNetId: string) => {
    setFeedback(null);
    setIsBusy(true);
    try {
      if (biometricConfig?.enabled && biometricConfig.credentialId) {
        const verified = await verifyDeviceBiometric(biometricConfig.credentialId);
        if (!verified.success) {
          setFeedback(verified.message || 'verification required to switch accounts.');
          return;
        }
      }
      const res = await switchAccount(targetNetId);
      if (res.success) {
        onClose();
      } else {
        setFeedback(res.message || 'could not switch account.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNetId.trim() || !newPassword) {
      setFeedback('enter both netid and password.');
      return;
    }
    if (savedAccounts.length >= MAX_SAVED_ACCOUNTS) {
      const exists = savedAccounts.some((a) => a.netId === newNetId.split('@')[0].trim().toLowerCase());
      if (!exists) {
        setFeedback(`maximum ${MAX_SAVED_ACCOUNTS} saved accounts reached. remove one first.`);
        return;
      }
    }
    setFeedback(null);
    setIsBusy(true);
    try {
      const res = await addAccountLogin(newNetId.trim(), newPassword);
      if (res.success) {
        setNewNetId('');
        setNewPassword('');
        setIsAddingAccount(false);
        onClose();
      } else {
        setFeedback(res.message || 'could not add account.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = () => {
    onClose();
    logout();
  };

  const atLimit = savedAccounts.length >= MAX_SAVED_ACCOUNTS;

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[99995] flex items-center justify-center p-4 overflow-hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 dark:bg-black/75 backdrop-blur-md z-[99995]"
          />

          {/* Clean typographic dialog — intentionally zero icons and zero pills */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="account manager"
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md max-h-[86vh] flex flex-col bg-[var(--color-bento-card)] border border-black/[0.08] dark:border-white/[0.08] shadow-2xl rounded-2xl z-[99996] overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-black/[0.06] dark:border-white/[0.06] flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
                  account manager
                </h2>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5 tabular-nums">
                  {savedAccounts.length} / {MAX_SAVED_ACCOUNTS} saved on this device
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] lowercase transition-colors cursor-pointer"
              >
                close
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              {/* Saved Accounts List */}
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {savedAccounts.map((acc) => {
                  const isActive = acc.netId === activeNetId;
                  return (
                    <div
                      key={acc.netId}
                      className="py-3.5 first:pt-1 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase truncate">
                          {acc.name}
                        </div>
                        <div className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase truncate mt-0.5">
                          {acc.netId}
                          {acc.regNo ? ` • ${acc.regNo}` : ''}
                          {acc.semester ? ` • sem ${acc.semester}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-xs lowercase">
                        {isActive ? (
                          <span className="text-[#71717A] dark:text-[#A1A1AA] font-medium">
                            current
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSwitch(acc.netId)}
                            className="font-semibold text-[#111111] dark:text-[#FAFAFA] hover:opacity-70 transition-opacity disabled:opacity-40 cursor-pointer"
                          >
                            {biometricConfig?.enabled ? 'unlock & switch' : 'switch'}
                          </button>
                        )}
                        {!isActive && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              removeAccount(acc.netId);
                              setFeedback(`removed ${acc.netId}.`);
                            }}
                            className="text-[#71717A] dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 transition-colors disabled:opacity-40 cursor-pointer"
                          >
                            remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Biometric Switch Setting */}
              <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
                    biometric switch
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                    {biometricSupported
                      ? biometricConfig?.enabled
                        ? 'required when switching saved accounts'
                        : 'use face id, touch id, or device hello'
                      : 'not available on this browser or device'}
                  </div>
                </div>
                {biometricSupported && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleToggleBiometric}
                    className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] hover:opacity-70 transition-opacity disabled:opacity-40 lowercase shrink-0 cursor-pointer"
                  >
                    {biometricConfig?.enabled ? 'disable' : 'enable'}
                  </button>
                )}
              </div>

              {/* Add Account Form */}
              <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06]">
                {!isAddingAccount ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      {atLimit
                        ? `maximum ${MAX_SAVED_ACCOUNTS} accounts saved`
                        : 'save another academia account on this device'}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy || atLimit}
                      onClick={() => {
                        setFeedback(null);
                        setIsAddingAccount(true);
                      }}
                      className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] hover:opacity-70 transition-opacity disabled:opacity-35 disabled:cursor-not-allowed lowercase shrink-0 cursor-pointer"
                    >
                      add account
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleAddAccount} className="space-y-3">
                    <div className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
                      add account
                    </div>
                    <input
                      type="text"
                      value={newNetId}
                      onChange={(e) => setNewNetId(e.target.value)}
                      placeholder="netid or @srmist.edu.in"
                      autoComplete="username"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.08] dark:border-white/[0.08] text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#71717A] dark:placeholder:text-[#71717A] focus:outline-none focus:border-black/25 dark:focus:border-white/25"
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="academia password"
                      autoComplete="current-password"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.08] dark:border-white/[0.08] text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#71717A] dark:placeholder:text-[#71717A] focus:outline-none focus:border-black/25 dark:focus:border-white/25"
                    />
                    <div className="flex items-center justify-end gap-4 pt-1 text-xs lowercase">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setIsAddingAccount(false);
                          setNewNetId('');
                          setNewPassword('');
                          setFeedback(null);
                        }}
                        className="text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
                      >
                        cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="font-semibold text-[#111111] dark:text-[#FAFAFA] hover:opacity-70 transition-opacity disabled:opacity-40 cursor-pointer"
                      >
                        {isBusy ? 'signing in...' : 'save & switch'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {feedback && (
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase pt-1">
                  {feedback}
                </p>
              )}
            </div>

            {/* Footer: Sign Out */}
            <div className="px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
              <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                passwords are never stored on this device
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSignOut}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:opacity-75 transition-opacity disabled:opacity-40 lowercase cursor-pointer"
              >
                sign out
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
