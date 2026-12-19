import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  LogIn,
  LogOut,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CloudWorkspaceCounts } from '../firebase/workspaceStore';

interface CloudWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  autoSync: boolean;
  onToggleAutoSync: (enabled: boolean) => void;
  cloudCounts: CloudWorkspaceCounts;
  lastSyncedAt: number | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveSnapshot: () => Promise<void>;
  onLoadWorkspace: () => Promise<void>;
  localSyncSummary?: { levels: number; watchlists: number; alerts: number; presets: number };
  onExportJson?: () => void;
  onImportJson?: (rawText: string) => { ok: boolean; message: string };
}

export const CloudWorkspaceModal: React.FC<CloudWorkspaceModalProps> = ({
  open,
  onClose,
  user,
  authLoading,
  autoSync,
  onToggleAutoSync,
  cloudCounts,
  lastSyncedAt,
  onSignIn,
  onSignOut,
  onSaveSnapshot,
  onLoadWorkspace,
  localSyncSummary,
  onExportJson,
  onImportJson,
}) => {
  const [busy, setBusy] = useState<'signin' | 'signout' | 'save' | 'load' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const runAction = async (
    kind: 'signin' | 'signout' | 'save' | 'load',
    fn: () => Promise<void>,
    successText: string
  ) => {
    setBusy(kind);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: successText });
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Cloud action failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-[#140D04] via-[#090704] to-[#110B03] border border-[#FF9900] w-full max-w-lg font-mono shadow-[0_0_40px_rgba(255,153,0,0.16)]">
        <div className="flex items-center justify-between px-4 py-3 bg-[#1E1305] border-b border-[#6E440B]">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold tracking-wider text-[#FF9900]">
              CLOUD WORKSPACE &amp; SYNC
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#A88654] hover:text-[#FF9900] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {!user ? (
            <div className="space-y-3">
              <div className="border border-[#3B280E] bg-[#0B0804] p-3 text-[#C4A474] leading-relaxed">
                Sign in with Google to save your <strong className="text-[#FFD000]">custom strategies</strong>,{' '}
                <strong className="text-[#FFD000]">trade journal</strong>,{' '}
                <strong className="text-[#FFD000]">backtest archives</strong>,{' '}
                <strong className="text-[#FFD000]">multi-account prop tracker</strong>, and{' '}
                <strong className="text-[#FFD000]">paper ledger</strong> privately across sessions and devices.
              </div>
              <button
                type="button"
                disabled={authLoading || busy === 'signin'}
                onClick={() =>
                  runAction('signin', onSignIn, 'Signed in. Cloud workspace ready.')
                }
                className="bb-keycap w-full py-2.5 bg-[#FF9900] hover:bg-[#FFB000] disabled:opacity-50 text-black font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy === 'signin' ? 'SIGNING IN...' : 'SIGN IN WITH GOOGLE'}</span>
              </button>
              <div className="text-[10px] text-[#8C734B] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#00D26A] shrink-0" />
                <span>
                  Offline mode still works locally in your browser without signing in.
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 border border-[#3B280E] bg-[#0B0804] p-3">
                <div className="min-w-0">
                  <div className="text-[10px] text-[#00D26A] font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>AUTHENTICATED WORKSPACE</span>
                  </div>
                  <div className="text-[#FFD000] font-bold truncate mt-0.5">
                    {user.displayName || 'Trader'}
                  </div>
                  <div className="text-[10px] text-[#8C734B] truncate">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy === 'signout'}
                  onClick={() =>
                    runAction('signout', onSignOut, 'Signed out of cloud workspace.')
                  }
                  className="px-2.5 py-1.5 border border-[#7F1D1D] bg-[#2A0B0B] hover:bg-[#7F1D1D] text-[#FCA5A5] text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3 h-3" />
                  <span>SIGN OUT</span>
                </button>
              </div>

              <div className="grid grid-cols-5 gap-2 text-center tabular-nums">
                {[
                  { label: 'STRATS', val: cloudCounts.strategies, cls: 'text-[#38BDF8]' },
                  { label: 'JOURNAL', val: cloudCounts.journal, cls: 'text-[#00D26A]' },
                  { label: 'BACKTESTS', val: cloudCounts.backtests, cls: 'text-[#FF9900]' },
                  { label: 'PROP ACCT', val: cloudCounts.propAccounts, cls: 'text-[#FFD000]' },
                  { label: 'LEDGER', val: cloudCounts.ledger, cls: 'text-[#E5E5E5]' },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="border border-[#2B1E0D] bg-[#0B0804] py-2 px-1"
                  >
                    <div className={`text-sm font-bold ${c.cls}`}>{c.val}</div>
                    <div className="text-[9px] text-[#8C734B] mt-0.5">{c.label}</div>
                  </div>
                ))}
              </div>

              <label className="flex items-center justify-between border border-[#2B1E0D] bg-[#0B0804] px-3 py-2 cursor-pointer">
                <div>
                  <div className="text-[#E5E5E5] font-semibold">Auto-Sync Changes</div>
                  <div className="text-[10px] text-[#8C734B]">
                    Automatically push new journal logs, strategies &amp; prop accounts
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoSync}
                  onChange={(e) => onToggleAutoSync(e.target.checked)}
                  className="accent-[#FF9900] w-4 h-4"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    runAction('save', onSaveSnapshot, 'Workspace snapshot saved to cloud.')
                  }
                  className="bb-keycap py-2 bg-[#FF9900] hover:bg-[#FFB000] disabled:opacity-50 text-black font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{busy === 'save' ? 'SAVING...' : 'SAVE SNAPSHOT'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    runAction('load', onLoadWorkspace, 'Cloud workspace loaded into terminal.')
                  }
                  className="py-2 bg-[#071E29] border border-[#38BDF8] hover:bg-[#0D3245] disabled:opacity-50 text-[#7DD3FC] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span>{busy === 'load' ? 'LOADING...' : 'LOAD FROM CLOUD'}</span>
                </button>
              </div>

              {lastSyncedAt && (
                <div className="text-[10px] text-[#8C734B] text-right tabular-nums">
                  Last synced: {new Date(lastSyncedAt).toLocaleTimeString([], { hour12: false })}
                </div>
              )}
            </div>
          )}

          {localSyncSummary && (
            <div className="border border-[#2B1E0D] bg-[#0B0804] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span className="text-[#BFB095]">
                SYNCED STATE:{' '}
                <strong className="text-[#F5D0FE]">{localSyncSummary.levels} LVLS</strong> ·{' '}
                <strong className="text-[#38BDF8]">{localSyncSummary.watchlists} LISTS</strong> ·{' '}
                <strong className="text-[#FFD400]">{localSyncSummary.alerts} ALERTS</strong> ·{' '}
                <strong className="text-[#00D26A]">{localSyncSummary.presets} PRESETS</strong>
              </span>
            </div>
          )}

          {(onExportJson || onImportJson) && (
            <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#2B1E0D]">
              {onExportJson && (
                <button
                  type="button"
                  onClick={() => {
                    onExportJson();
                    setMsg({ ok: true, text: 'Workspace JSON backup downloaded.' });
                  }}
                  className="py-1.5 bg-[#12100C] border border-[#4F330B] hover:border-[#FF9900] text-[#FFD400] text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>EXPORT JSON</span>
                </button>
              )}
              {onImportJson && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const res = onImportJson(String(reader.result || ''));
                        setMsg({ ok: res.ok, text: res.message });
                      };
                      reader.readAsText(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="py-1.5 bg-[#12100C] border border-[#38BDF8] hover:bg-[#0B2230] text-[#7DD3FC] text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>IMPORT JSON</span>
                  </button>
                </>
              )}
            </div>
          )}

          {msg && (
            <div
              className={`border px-3 py-2 text-[11px] ${
                msg.ok
                  ? 'border-[#00D26A] bg-[#062917] text-[#6EE7B7]'
                  : 'border-[#FF3B30] bg-[#2B0B0B] text-[#FCA5A5]'
              }`}
            >
              {msg.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
