import React, { useState, useEffect } from 'react';
import { ShieldCheck, Database, Radio, EyeOff, Trash2 } from 'lucide-react';
import { useSession } from '../../context/SessionContext';

function computeLocalStorageBytes(): number {
  if (typeof window === 'undefined') return 0;
  try {
    let total = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) || '';
      total += (k.length + v.length) * 2; // UTF-16 byte estimate
    }
    return total;
  } catch {
    return 0;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} b`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kb`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} mb`;
}

export const DataPrivacyFooter: React.FC = () => {
  const { logout } = useSession();
  const [storageBytes, setStorageBytes] = useState<number>(0);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setStorageBytes(computeLocalStorageBytes());
  }, []);

  const handleClearAllLocalData = () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.clear();
        window.sessionStorage.clear();
      } catch {
        // ignore
      }
    }
    setConfirmClear(false);
    logout();
  };

  return (
    <footer
      id="section-data-privacy"
      aria-label="how we handle your data"
      className="px-4 sm:px-6 lg:px-8 pt-6 pb-28 sm:pb-32 max-w-7xl mx-auto w-full"
    >
      <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="flex items-center space-x-2 text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>how we handle your data</span>
            </div>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1 max-w-2xl leading-relaxed">
              built with a zero-database, local-first design so your academic records stay on your own device — never sold, tracked, or archived by us.
            </p>
          </div>

          <span className="text-[11px] text-[#71717A] dark:text-[#71717A] lowercase tabular-nums shrink-0">
            {storageBytes > 0 ? `${formatBytes(storageBytes)} stored locally` : 'stored locally in your browser'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-black/[0.015] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.05] space-y-1">
            <div className="flex items-center space-x-1.5 font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
              <Database className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA]" />
              <span>no external database</span>
            </div>
            <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase leading-relaxed">
              snapshots, past gpas, custom credits, exam notes, bookmarks, and avatar live solely in this browser&apos;s local storage.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-black/[0.015] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.05] space-y-1">
            <div className="flex items-center space-x-1.5 font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
              <Radio className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA]" />
              <span>stateless live sync</span>
            </div>
            <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase leading-relaxed">
              credentials are sent over https strictly to authenticate your live session and fetch updates — never stored on our servers.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-black/[0.015] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.05] space-y-1">
            <div className="flex items-center space-x-1.5 font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
              <EyeOff className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA]" />
              <span>zero tracking or ads</span>
            </div>
            <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase leading-relaxed">
              no analytics beacons, no ad trackers, no paywalls, and no background profiling of your grades or attendance.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-black/[0.015] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.05] flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center space-x-1.5 font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
                <Trash2 className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA]" />
                <span>you stay in control</span>
              </div>
              <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase leading-relaxed">
                wipe every cached snapshot, preference, and saved token from this browser at any time.
              </p>
            </div>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="self-start text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-rose-500 dark:hover:text-rose-400 underline-offset-2 hover:underline transition-colors lowercase cursor-pointer"
              >
                clear all local data
              </button>
            ) : (
              <div className="flex items-center space-x-2 text-[11px] lowercase">
                <button
                  type="button"
                  onClick={handleClearAllLocalData}
                  className="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-500 dark:text-rose-400 font-semibold hover:bg-rose-500/25 transition-colors cursor-pointer"
                >
                  confirm wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] cursor-pointer"
                >
                  cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
