import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { setAuthToken } from '../lib/authClient';
import { PWAInstallButton } from './PWAInstallButton';

interface TerminalAuthGateProps {
  configured: boolean;
  source: 'ENV' | 'LOCAL' | 'NONE';
  onUnlocked: (source: 'ENV' | 'LOCAL' | 'NONE') => void;
}

export const TerminalAuthGate: React.FC<TerminalAuthGateProps> = ({
  configured,
  source,
  onUnlocked,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSetup = !configured;

  const strengthLabel = (() => {
    if (!password) return null;
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
    if (score <= 1) return { label: 'WEAK', color: '#FF3B30', pct: 25 };
    if (score === 2) return { label: 'FAIR', color: '#FF9900', pct: 55 };
    if (score === 3) return { label: 'STRONG', color: '#38BDF8', pct: 80 };
    return { label: 'INSTITUTIONAL', color: '#00C853', pct: 100 };
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Enter your terminal password.');
      return;
    }

    setBusy(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = (await resp.json()) as { token?: string; source?: 'ENV' | 'LOCAL' | 'NONE'; error?: string };
      if (!resp.ok || !json.token) {
        setError(json.error || 'Authentication failed.');
        setBusy(false);
        return;
      }
      setAuthToken(json.token);
      setPassword('');
      setConfirmPassword('');
      onUnlocked(json.source ?? (isSetup ? 'LOCAL' : source));
    } catch {
      setError('Cannot reach terminal server. Make sure it is running.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#020305] text-[#F3F4F6] flex items-center justify-center p-4 font-mono relative overflow-hidden">
      {/* Subtle Bloomberg-amber background watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 flex items-center justify-center overflow-hidden"
      >
        <span className="text-[12vw] font-extrabold tracking-[0.14em] text-[#FF9900] opacity-[0.06] whitespace-nowrap">
          IRIDIUM663
        </span>
      </div>

      <div className="relative z-10 w-full max-w-[430px] bg-[#07090D] border border-[#FF9900]/70 shadow-2xl">
        {/* Top bar */}
        <div className="px-5 py-3 border-b border-[#2B313C] bg-[#0B0E14] flex items-center justify-between">
          <div>
            <div className="text-[16px] font-extrabold tracking-[0.18em] text-[#FF9900]">
              IRIDIUM663
            </div>
            <div className="text-[10px] tracking-[0.14em] text-[#94A3B8]">
              QUANTITATIVE EXECUTION TERMINAL
            </div>
          </div>
          <div className="p-2 border border-[#2B313C] bg-[#05070A] text-[#FF9900]">
            {isSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1">
            <h1 className="text-[14px] font-bold text-[#F8FAFC] tracking-wide">
              {isSetup ? 'FIRST-RUN SECURITY SETUP' : 'TERMINAL LOCKED'}
            </h1>
            <p className="text-[11px] text-[#94A3B8] leading-relaxed font-sans">
              {isSetup
                ? 'Set a master password to protect broker connections, order placement, positions, and saved terminal data.'
                : source === 'ENV'
                ? 'Protected by your server TERMINAL_PASSWORD configuration.'
                : 'Enter your master password to unlock broker controls and trading views.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10.5px] font-bold text-[#CBD5E1] tracking-wider">
              {isSetup ? 'CREATE PASSWORD' : 'PASSWORD'}
            </label>
            <div className="flex items-center bg-[#030508] border border-[#3B4252] focus-within:border-[#FF9900]">
              <input
                type={showPw ? 'text' : 'password'}
                autoFocus
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Minimum 6 characters' : 'Enter terminal password'}
                className="flex-1 bg-transparent px-3 py-2 text-[12.5px] text-white placeholder-[#64748B] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="px-2.5 py-2 text-[#94A3B8] hover:text-[#FFD400] cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {isSetup && strengthLabel && (
              <div className="space-y-1 pt-0.5">
                <div className="w-full h-1 bg-[#1E242E]">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${strengthLabel.pct}%`, backgroundColor: strengthLabel.color }}
                  />
                </div>
                <div className="text-[10px] font-bold" style={{ color: strengthLabel.color }}>
                  STRENGTH: {strengthLabel.label}
                </div>
              </div>
            )}
          </div>

          {isSetup && (
            <div className="space-y-1.5">
              <label className="block text-[10.5px] font-bold text-[#CBD5E1] tracking-wider">
                CONFIRM PASSWORD
              </label>
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full bg-[#030508] border border-[#3B4252] focus:border-[#FF9900] px-3 py-2 text-[12.5px] text-white placeholder-[#64748B] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="px-3 py-2 bg-[#2B0A0A] border border-[#FF3B30] text-[#FCA5A5] text-[11px]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-[#FF9900] hover:bg-[#FFAA22] disabled:opacity-50 text-black font-bold text-[12px] tracking-wider cursor-pointer transition-colors"
          >
            {busy
              ? 'VERIFYING...'
              : isSetup
              ? 'SET PASSWORD & UNLOCK TERMINAL'
              : 'UNLOCK TERMINAL'}
          </button>

          <div className="pt-2 border-t border-[#1E242E] space-y-2.5">
            <PWAInstallButton variant="lock" />
            <p className="text-[10px] text-[#94A3B8] leading-relaxed font-sans">
              Passwords are verified strictly on the server with salted encryption. Once unlocked, your session stays open until you lock, your screen sleeps, or you close the tab.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};
