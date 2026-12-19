import React, { useState } from 'react';
import { Lock, Monitor, ShieldCheck, X } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/authClient';
import type { IdleDetectorStatus, LockPolicy } from '../hooks/useScreenSleepLock';

interface SecurityPasswordModalProps {
  open: boolean;
  source: 'ENV' | 'LOCAL' | 'NONE';
  lockPolicy: LockPolicy;
  onChangeLockPolicy: (next: LockPolicy) => void;
  idleStatus: IdleDetectorStatus;
  onEnableOsScreenLock: () => Promise<boolean>;
  onClose: () => void;
  onLockNow: () => void;
}

export const SecurityPasswordModal: React.FC<SecurityPasswordModalProps> = ({
  open,
  source,
  lockPolicy,
  onChangeLockPolicy,
  idleStatus,
  onEnableOsScreenLock,
  onClose,
  onLockNow,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState<{ kind: 'OK' | 'ERR'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (newPassword.length < 6) {
      setMsg({ kind: 'ERR', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg({ kind: 'ERR', text: 'New passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      const resp = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !json.token) {
        setMsg({ kind: 'ERR', text: json.error || 'Failed to update password.' });
        return;
      }
      setAuthToken(json.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMsg({ kind: 'OK', text: 'Master password updated. Other sessions revoked.' });
    } catch {
      setMsg({ kind: 'ERR', text: 'Network error updating password.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[420px] bg-[#07090D] border border-[#FF9900]/75 shadow-2xl font-mono text-[#E2E8F0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#2B313C] bg-[#0C1016]">
          <span className="text-[12px] font-bold text-[#FF9900] tracking-wider flex items-center gap-2">
            <Lock className="w-3.5 h-3.5" />
            <span>SECURITY &amp; LOCK</span>
          </span>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLockNow();
            }}
            className="w-full py-2 bg-[#2B0A0A] hover:bg-[#FF3B30] border border-[#FF3B30] text-[#FCA5A5] hover:text-white font-bold text-[11px] tracking-wider cursor-pointer transition-colors"
          >
            LOCK TERMINAL NOW
          </button>

          {/* Auto-Lock Policy */}
          <div className="border-t border-[#1E242E] pt-3 space-y-2.5">
            <div className="text-[10.5px] font-bold text-[#FFD400] flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" />
              <span>AUTO-LOCK POLICY</span>
            </div>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-[11px] font-sans font-medium text-[#E2E8F0]">
                  Lock when PC sleeps or screen turns off
                </div>
                <div className="text-[10px] font-sans text-[#94A3B8]">
                  Stays unlocked mid-session while you trade or switch tabs.
                </div>
              </div>
              <input
                type="checkbox"
                checked={lockPolicy.lockOnSleep}
                onChange={(e) =>
                  onChangeLockPolicy({ ...lockPolicy, lockOnSleep: e.target.checked })
                }
                className="mt-1 accent-[#FF9900] cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-sans text-[#CBD5E1]">
                Background tab timeout
              </span>
              <select
                value={lockPolicy.hiddenMinutes}
                onChange={(e) =>
                  onChangeLockPolicy({ ...lockPolicy, hiddenMinutes: Number(e.target.value) })
                }
                className="bg-[#030508] border border-[#2B313C] px-2 py-1 text-[10.5px] text-[#FFD400] focus:outline-none focus:border-[#FF9900] cursor-pointer"
              >
                <option value={0}>OFF (Sleep only)</option>
                <option value={15}>15 MIN</option>
                <option value={30}>30 MIN</option>
                <option value={60}>60 MIN</option>
              </select>
            </div>

            {idleStatus === 'prompt' && (
              <button
                type="button"
                onClick={() => void onEnableOsScreenLock()}
                className="w-full py-1.5 px-2.5 bg-[#0C1520] hover:bg-[#132234] border border-[#38BDF8]/60 text-[#7DD3FC] text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>ENABLE EXACT OS SCREEN-LOCK DETECTION</span>
              </button>
            )}
            {idleStatus === 'granted' && (
              <div className="text-[10px] font-sans text-[#4AF6C3] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Exact OS screen-lock detection active (locks on Win+L / display off).</span>
              </div>
            )}
          </div>

          <div className="border-t border-[#1E242E] pt-3">
            <div className="text-[10.5px] font-bold text-[#FFD400] mb-2">CHANGE MASTER PASSWORD</div>
            {source === 'ENV' ? (
              <p className="text-[11px] text-[#94A3B8] font-sans leading-relaxed">
                Your password is set via <span className="font-mono text-[#FFD400]">TERMINAL_PASSWORD</span> in your server environment / <span className="font-mono text-white">.env</span> file. Update it there and restart the server to change it.
              </p>
            ) : (
              <form onSubmit={handleChange} className="space-y-2.5">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full bg-[#030508] border border-[#2B313C] px-2.5 py-1.5 text-[11.5px] text-white"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="w-full bg-[#030508] border border-[#2B313C] px-2.5 py-1.5 text-[11.5px] text-white"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full bg-[#030508] border border-[#2B313C] px-2.5 py-1.5 text-[11.5px] text-white"
                />
                {msg && (
                  <div
                    className={`px-2.5 py-1.5 border text-[10.5px] ${
                      msg.kind === 'OK'
                        ? 'bg-[#062916] border-[#00C853] text-[#4AF6C3]'
                        : 'bg-[#2B0A0A] border-[#FF3B30] text-[#FCA5A5]'
                    }`}
                  >
                    {msg.text}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 bg-[#FF9900] hover:bg-[#FFAA22] text-black font-bold text-[11px] cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'UPDATING...' : 'UPDATE PASSWORD'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
