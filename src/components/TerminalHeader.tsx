import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Cloud,
  Command,
  CornerDownLeft,
  HelpCircle,
  Lock,
  Maximize2,
  Play,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type {
  BrokerStatus,
  QuoteTick,
  TerminalSettings,
  TerminalTab,
  WorkspacePreset,
} from '../types/quant';

interface TerminalHeaderProps {
  activeTab: TerminalTab;
  onSelectTab: (tab: TerminalTab) => void;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onRunBacktest: () => void;
  onKillAllAlgos: () => void;
  onExecuteCommand: (rawCmd: string) => { ok: boolean; message: string };
  brokerStatus: BrokerStatus | null;
  quotes: Record<string, QuoteTick>;
  streamConnected: boolean;
  runningAlgosCount: number;
  cloudUserEmail?: string | null;
  onOpenCloudModal: () => void;
  onOpenSettings: () => void;
  onOpenSecurity: () => void;
  onOpenMaxDom: () => void;
  onOpenAlerts: () => void;
  triggeredAlertsCount: number;
  tapeSpeed: TerminalSettings['tapeSpeed'];
  presets: WorkspacePreset[];
  activePresetId: string;
  onApplyPreset: (id: string) => void;
  onSavePreset: (name: string) => void;
  macroCountdown?: { label: string; isBlackout: boolean; eventTitle?: string } | null;
}

const TAB_GROUPS: {
  group: string;
  items: { id: TerminalTab; keycap: string; label: string }[];
}[] = [
  {
    group: 'MARKETS',
    items: [
      { id: 'MKT', keycap: 'F1', label: 'MKT' },
      { id: 'FX', keycap: 'FX', label: 'FX' },
      { id: 'SCAN', keycap: 'F12', label: 'SCAN' },
      { id: 'NEWS', keycap: 'F9', label: 'NEWS' },
      { id: 'RPLY', keycap: 'F11', label: 'RPLY' },
    ],
  },
  {
    group: 'RESEARCH',
    items: [
      { id: 'LAB', keycap: 'F2', label: 'LAB' },
      { id: 'TEAR', keycap: 'F5', label: 'TEAR' },
      { id: 'MODL', keycap: 'F6', label: 'MODL' },
      { id: 'OPT', keycap: 'F4', label: 'OPT' },
    ],
  },
  {
    group: 'DESK',
    items: [
      { id: 'PROP', keycap: 'F3', label: 'PROP' },
      { id: 'ALGO', keycap: 'F7', label: 'ALGO' },
      { id: 'CONN', keycap: 'F8', label: 'CONN' },
      { id: 'HELP', keycap: 'F10', label: 'HELP' },
    ],
  },
];

const TAPE_SYMBOLS = [
  'ES',
  'MES',
  'NQ',
  'MNQ',
  'RTY',
  'YM',
  'GC',
  'CL',
  'SPY',
  'QQQ',
  'NVDA',
  'AAPL',
  'MSFT',
  'TSLA',
  'BTC-USD',
  'ETH-USD',
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'DXY',
];

function getDeskClocks() {
  const now = new Date();
  const fmt = (tz: string) =>
    now.toLocaleTimeString('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  return {
    ny: fmt('America/New_York'),
    ldn: fmt('Europe/London'),
    tyo: fmt('Asia/Tokyo'),
  };
}

export const TerminalHeader: React.FC<TerminalHeaderProps> = ({
  activeTab,
  onSelectTab,
  selectedSymbol,
  onSelectSymbol,
  onRunBacktest,
  onKillAllAlgos,
  onExecuteCommand,
  brokerStatus,
  quotes,
  streamConnected,
  runningAlgosCount,
  cloudUserEmail,
  onOpenCloudModal,
  onOpenSettings,
  onOpenSecurity,
  onOpenMaxDom,
  onOpenAlerts,
  triggeredAlertsCount,
  tapeSpeed,
  presets,
  activePresetId,
  onApplyPreset,
  onSavePreset,
  macroCountdown,
}) => {
  const [cmdInput, setCmdInput] = useState('');
  const [cmdFeedback, setCmdFeedback] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [tapePaused, setTapePaused] = useState(false);
  const [clocks, setClocks] = useState(getDeskClocks);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = setInterval(() => setClocks(getDeskClocks()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }

      if (!isInput && e.key === '/') {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        onSelectTab('MKT');
      } else if (e.key === 'F2') {
        e.preventDefault();
        onSelectTab('LAB');
      } else if (e.key === 'F3') {
        e.preventDefault();
        onSelectTab('PROP');
      } else if (e.key === 'F4') {
        e.preventDefault();
        onSelectTab('OPT');
      } else if (e.key === 'F5') {
        e.preventDefault();
        onSelectTab('TEAR');
      } else if (e.key === 'F6') {
        e.preventDefault();
        onSelectTab('MODL');
      } else if (e.key === 'F7') {
        e.preventDefault();
        onSelectTab('ALGO');
      } else if (e.key === 'F8') {
        e.preventDefault();
        onSelectTab('CONN');
      } else if (e.key === 'F9') {
        e.preventDefault();
        onSelectTab('NEWS');
      } else if (e.key === 'F10') {
        e.preventDefault();
        onSelectTab('HELP');
      } else if (e.key === 'F11') {
        e.preventDefault();
        onSelectTab('RPLY');
      } else if (e.key === 'F12') {
        e.preventDefault();
        onSelectTab('SCAN');
      } else if (!isInput && e.key === ' ') {
        e.preventDefault();
        onRunBacktest();
      } else if (e.key === 'Escape') {
        if (showHelp) {
          setShowHelp(false);
        } else if (isInput) {
          inputRef.current?.blur();
        } else if (runningAlgosCount > 0) {
          onKillAllAlgos();
        }
      } else if (!isInput && e.key === '?') {
        e.preventDefault();
        setShowHelp((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelectTab, onRunBacktest, onKillAllAlgos, showHelp, runningAlgosCount]);

  const submitCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim()) return;
    const res = onExecuteCommand(cmdInput);
    setCmdFeedback(res.message);
    if (res.ok) setCmdInput('');
    setTimeout(() => setCmdFeedback(null), 3200);
  };

  const dayPnl = brokerStatus?.dayPnl ?? 0;

  return (
    <>
      {/* Institutional Wall Street Session & Account Telemetry Strip */}
      <div className="bg-[#05070A] border-b border-[#1E242E] px-4 py-1.5 flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] tabular-nums">
        <div className="flex items-center gap-4 text-[#CBD5E1]">
          <span className="text-[#FF9900] font-bold tracking-[0.14em]">IRIDIUM663 PRO DESK</span>
          <span>
            NY <span className="text-[#F9FAFB] font-semibold">{clocks.ny} ET</span>
          </span>
          <span className="hidden sm:inline">
            LDN <span className="text-[#E5E7EB]">{clocks.ldn} GMT</span>
          </span>
          <span className="hidden md:inline">
            TYO <span className="text-[#E5E7EB]">{clocks.tyo} JST</span>
          </span>
        </div>

        <div className="flex items-center gap-4">
          {macroCountdown && (
            <button
              type="button"
              onClick={() => onSelectTab('NEWS')}
              title={macroCountdown.eventTitle ?? 'Next Tier-1 Economic Event'}
              className={`px-2 py-0.5 border font-bold cursor-pointer ${
                macroCountdown.isBlackout
                  ? 'bg-[#450A0A] border-[#EF4444] text-[#FECACA]'
                  : 'bg-[#1C1408] border-[#B45309] text-[#FDE047] hover:border-[#FF9900]'
              }`}
            >
              {macroCountdown.label}
            </button>
          )}
          <span
            className={`px-1.5 py-0.5 border text-[10.5px] font-bold tracking-wider ${
              brokerStatus?.mode === 'LIVE'
                ? 'bg-[#450A0A] border-[#EF4444] text-[#FECACA]'
                : brokerStatus?.mode === 'PAPER'
                ? 'bg-[#082F49] border-[#38BDF8] text-[#7DD3FC]'
                : 'bg-[#111827] border-[#4B5563] text-[#D1D5DB]'
            }`}
          >
            {brokerStatus?.mode ?? 'SANDBOX'}
          </span>
          <span className="text-[#9CA3AF]">
            NET LIQ{' '}
            <span className="text-[#FFD400] font-bold">
              ${(brokerStatus?.equity ?? 250000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
          <span className="hidden sm:inline text-[#9CA3AF]">
            MARGIN{' '}
            <span className="text-[#38BDF8] font-semibold">
              ${(brokerStatus?.marginUsed ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </span>
          </span>
          <span className="text-[#9CA3AF]">
            DAY P&amp;L{' '}
            <span className={`font-bold ${dayPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
              {dayPnl >= 0 ? '+' : '-'}${Math.abs(dayPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
        </div>
      </div>

      {/* Organized Wall Street Top Bar: Brand | 3 Function Groups | Utility Cluster */}
      <header className="bg-[#090B0E] border-b border-[#374151] px-3 py-2 flex items-center justify-between gap-3">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('MKT');
          }}
          className="font-display text-base font-bold tracking-[0.12em] text-[#FF9900] whitespace-nowrap shrink-0 flex items-center gap-2"
        >
          <span className="inline-block w-2.5 h-5 bg-[#FF9900]" />
          <span>IRIDIUM663</span>
        </a>

        <nav className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto py-0.5" aria-label="Terminal Modules">
          {TAB_GROUPS.map((grp, gIdx) => (
            <div key={grp.group} className="flex items-center gap-1.5 shrink-0">
              {gIdx > 0 && <div className="h-5 w-px bg-[#2E2110] mx-1" />}
              <span className="hidden xl:inline font-mono text-[8px] tracking-widest text-[#6E5634] mr-0.5">
                {grp.group}
              </span>
              {grp.items.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTab(t.id)}
                    className={`group flex items-center gap-1.5 px-2 py-1 text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      active
                        ? 'border-[#FF9900] text-[#FFD400] bg-[#1F1607] font-bold'
                        : 'border-transparent text-[#CBD5E1] hover:text-[#FFD400] hover:bg-[#131820]'
                    }`}
                  >
                    <span
                      className={`bb-keycap px-1.5 py-0.5 text-[10px] rounded-xs border ${
                        active
                          ? 'bg-[#FF9900] text-black border-[#FDE047]'
                          : 'bg-[#151A22] text-[#FFD400] border-[#4B5563] group-hover:border-[#FF9900]'
                      }`}
                    >
                      {t.keycap}
                    </span>
                    <span className="font-semibold">{t.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMaxDom}
            title="Maximize L2 Depth of Market"
            className="bb-keycap flex items-center gap-1 px-2 py-1 bg-[#140E05] border border-[#6E440B] hover:border-[#FF9900] text-[#FF9900] font-mono text-[10px] font-bold rounded-xs cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden md:inline">DOM</span>
          </button>
          <button
            type="button"
            onClick={onOpenAlerts}
            title="Desk Alerts & Drawdown Watch"
            className={`bb-keycap relative flex items-center gap-1 px-2 py-1 font-mono text-[10px] font-bold rounded-xs border cursor-pointer whitespace-nowrap ${
              triggeredAlertsCount > 0
                ? 'bg-[#2B0B0B] border-[#FF3B30] text-[#FCA5A5]'
                : 'bg-[#12100C] border-[#3B280E] hover:border-[#FFD000] text-[#FFD000]'
            }`}
          >
            <Bell className="w-3 h-3" />
            <span className="hidden lg:inline">
              {triggeredAlertsCount > 0 ? `ALRT (${triggeredAlertsCount})` : 'ALRT'}
            </span>
          </button>
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenSecurity}
            title="Security, Change Password & Lock Terminal"
            className="bb-keycap flex items-center gap-1 px-2 py-1 bg-[#161009] border border-[#6E440B] hover:border-[#FF3B30] text-[#FF9900] hover:text-[#FCA5A5] font-mono text-[10px] font-bold rounded-xs cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3 h-3" />
            <span className="hidden lg:inline">LOCK</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Terminal Settings & Preferences"
            className="bb-keycap flex items-center gap-1 px-2 py-1 bg-[#12100C] border border-[#3B280E] hover:border-[#38BDF8] text-[#38BDF8] font-mono text-[10px] font-bold rounded-xs cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-3 h-3" />
            <span className="hidden md:inline">SET</span>
          </button>
          <button
            type="button"
            onClick={onOpenCloudModal}
            title={cloudUserEmail ? `Cloud Synced: ${cloudUserEmail}` : 'Sign in for Cloud Sync'}
            className={`bb-keycap flex items-center gap-1 px-2 py-1 font-mono text-[10px] font-bold rounded-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              cloudUserEmail
                ? 'bg-[#062916] border-[#00D26A] text-[#6EE7B7] hover:bg-[#0B3D22]'
                : 'bg-[#17120A] border-[#4F330B] text-[#FFD000] hover:border-[#FF9900]'
            }`}
          >
            <Cloud className="w-3 h-3" />
            <span className="hidden sm:inline">{cloudUserEmail ? 'SYNC' : 'CLOUD'}</span>
          </button>
          <button
            onClick={onRunBacktest}
            className="bb-keycap flex items-center gap-1 px-2.5 py-1 bg-[#FF9900] hover:bg-[#FFA928] text-black font-mono text-[10px] font-bold rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>RUN BT</span>
          </button>
        </div>
      </header>

      {/* Command Bar & Tactile Keycaps */}
      <div className="bg-[#05070A] border-b border-[#1E242E] px-4 py-2 flex flex-wrap items-center justify-between gap-4">
        <form onSubmit={submitCommand} className="flex items-center gap-2 flex-1 min-w-[280px] max-w-2xl">
          <div className="flex items-center gap-2 bg-[#0D1117] border border-[#3B4454] focus-within:border-[#FF9900] px-3 py-1.5 flex-1 rounded-xs">
            <span className="font-mono text-xs font-bold text-[#38BDF8] shrink-0">
              {selectedSymbol} &lt;INST&gt;
            </span>
            <span className="text-[#9CA3AF] font-mono text-xs">&gt;</span>
            <input
              ref={inputRef}
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder="Type ES, NQ, EURUSD, FX, DXY, PROP, OPT, CONN, HELP..."
              className="w-full bg-transparent text-[#FFD400] placeholder-[#9CA3AF] font-mono text-xs focus:outline-none uppercase"
            />
            <span className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] font-mono text-[#9CA3AF] shrink-0">
              <Command className="w-3 h-3" />K
            </span>
          </div>
          <button
            type="submit"
            className="bb-keycap px-2.5 py-1 bg-[#007A3D] hover:bg-[#00994D] text-white font-mono text-[11px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>GO</span>
            <CornerDownLeft className="w-3 h-3" />
          </button>
          {cmdFeedback && (
            <span className="font-mono text-[11px] text-[#38BDF8] whitespace-nowrap">
              {cmdFeedback}
            </span>
          )}
        </form>

        {/* Mechanical Function Keycaps & Live Feed Indicator */}
        <div className="flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            onClick={() => onRunBacktest()}
            title="Run Strategy Backtest (Spacebar)"
            className="bb-keycap px-2 py-1 bg-[#1A140B] border border-[#453318] hover:border-[#FF9900] text-[#FFD000] font-mono text-[10px] rounded-xs cursor-pointer whitespace-nowrap"
          >
            [SPACE] EXEC BT
          </button>
          <button
            onClick={onKillAllAlgos}
            title="Halt All Running Algos (Esc)"
            className="bb-keycap px-2 py-1 bg-[#2A0B0B] border border-[#7F1D1D] hover:bg-[#991B1B] text-[#FCA5A5] font-mono text-[10px] font-semibold rounded-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ShieldAlert className="w-3 h-3" />
            <span>[ESC] HALT ({runningAlgosCount})</span>
          </button>
          <button
            onClick={() => setShowHelp(true)}
            title="Keyboard Shortcuts (?)"
            className="bb-keycap px-2 py-1 bg-[#121212] border border-[#2E2E2E] hover:border-[#38BDF8] text-[#38BDF8] font-mono text-[10px] rounded-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <HelpCircle className="w-3 h-3" />
            <span>[?] KEYS</span>
          </button>

          <div className="h-4 w-px bg-[#261D10] mx-0.5" />

          <div className="flex items-center gap-1 shrink-0">
            <select
              aria-label="Workspace Preset"
              value={activePresetId}
              onChange={(e) => onApplyPreset(e.target.value)}
              className="bg-[#120E08] border border-[#4F330B] text-[#FFD400] px-1.5 py-0.5 font-mono text-[10.5px] cursor-pointer focus:outline-none focus:border-[#FF9900]"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const count = presets.filter((p) => !p.builtIn).length + 1;
                onSavePreset(`CUSTOM ${count}`);
              }}
              title="Save current tab, symbol, timeframe, density, and chart overlays as a preset"
              className="px-1.5 py-0.5 bg-[#1A140B] border border-[#4F330B] hover:border-[#FF9900] text-[#BFB095] hover:text-[#FFD400] font-mono text-[10.5px] cursor-pointer whitespace-nowrap"
            >
              SAVE
            </button>
          </div>

          <div className="h-4 w-px bg-[#261D10] mx-1" />

          {/* Real live feed & broker telemetry */}
          <button
            onClick={() => onSelectTab('CONN')}
            className="flex items-center gap-2 font-mono text-[11px] text-[#C4A474] hover:text-[#FF9900] cursor-pointer whitespace-nowrap"
          >
            <Activity
              className={`w-3.5 h-3.5 ${
                streamConnected && brokerStatus?.connected
                  ? 'text-[#00D26A]'
                  : 'text-[#FF3B30]'
              }`}
            />
            <span className="text-[#FF9900] font-semibold">
              {brokerStatus?.activeProvider ?? 'SIMULATOR'}
            </span>
            <span className="hidden lg:inline text-[10.5px] text-[#CBD5E1]">
              ·{' '}
              {brokerStatus?.feedSource === 'YAHOO_PUBLIC'
                ? 'LIVE EXCHANGE FEED'
                : brokerStatus?.feedSource === 'RITHMIC'
                ? 'RITHMIC L2 FEED'
                : brokerStatus?.feedSource === 'MT5_BRIDGE'
                ? 'MT5 LIVE BRIDGE'
                : brokerStatus?.feedSource === 'IBKR'
                ? 'IBKR LIVE GATEWAY'
                : brokerStatus?.feedSource === 'ALPACA'
                ? 'ALPACA IEX FEED'
                : 'SIM FEED'}
            </span>
          </button>
        </div>
      </div>

      {/* Animated Right-to-Left Multi-Asset Quote Tape */}
      <div className="w-full bg-[#050505] border-b border-[#1D160B] flex items-center overflow-hidden">
        <button
          type="button"
          onClick={() => setTapePaused((p) => !p)}
          title={tapePaused ? 'Resume live ticker scroll' : 'Pause live ticker scroll'}
          className="px-2.5 py-1 bg-[#0E0B06] border-r border-[#261D10] font-mono text-[10px] font-bold text-[#FF9900] hover:text-[#FFD000] shrink-0 cursor-pointer z-10"
        >
          {tapePaused ? 'TAPE ❚❚' : 'TAPE ◀'}
        </button>
        <div
          className={`bb-marquee-wrap flex-1 py-1 ${tapePaused ? 'bb-marquee-paused' : ''}`}
          aria-label="Scrolling Live Market Quote Tape"
        >
          <div
            className="bb-marquee-track"
            style={{
              animationDuration:
                tapeSpeed === 'FAST' ? '16s' : tapeSpeed === 'SLOW' ? '46s' : '28s',
            }}
          >
            {[0, 1].map((loopIdx) => (
              <div key={loopIdx} className="flex items-center gap-4 px-4 shrink-0">
                {TAPE_SYMBOLS.map((sym) => {
                  const q = quotes[sym];
                  const isSelected = sym === selectedSymbol;
                  const up = (q?.changePct ?? 0) >= 0;
                  return (
                    <button
                      key={`${loopIdx}-${sym}`}
                      type="button"
                      onClick={() => onSelectSymbol(sym)}
                      className={`flex items-center gap-2 font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded-xs transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-[#241807] text-[#FFD000] border border-[#FF9900]/60'
                          : 'text-[#B89B72] hover:text-[#FF9900]'
                      }`}
                    >
                      <span className="font-bold">{sym}</span>
                      <span className="text-[#F3F4F6]">
                        {q
                          ? (() => {
                              const decimals = sym.endsWith('JPY') ? 3 : q.last < 20 ? 5 : 2;
                              return q.last.toLocaleString('en-US', {
                                minimumFractionDigits: decimals,
                                maximumFractionDigits: decimals,
                              });
                            })()
                          : '--'}
                      </span>
                      <span className={up ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                        {q ? `${up ? '+' : ''}${q.changePct.toFixed(2)}%` : '--'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {macroCountdown?.isBlackout && (
        <div className="w-full bg-[#2B0909] border-b border-[#FF433D] px-4 py-1 flex items-center justify-between gap-2 font-mono text-[11px] text-[#FCA5A5]">
          <span className="font-bold">
            TIER-1 NEWS BLACKOUT ACTIVE: {macroCountdown.eventTitle ?? macroCountdown.label}
          </span>
          <span className="text-[#FFD400]">
            New entry orders blocked by risk guardrail (closing/flatten orders allowed)
          </span>
        </div>
      )}

      {/* Keyboard Shortcuts Reference Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0A0A0A] border border-[#FF9900] w-full max-w-xl p-5 font-mono">
            <div className="flex items-center justify-between border-b border-[#2B2112] pb-3 mb-4">
              <h2 className="font-display text-lg font-bold text-[#FF9900] tracking-wide">
                IRIDIUM663 TERMINAL KEYCAPS &amp; MNEMONICS
              </h2>
              <button
                onClick={() => setShowHelp(false)}
                className="text-[#A88654] hover:text-[#FF9900] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs mb-4">
              <div className="flex justify-between border-b border-[#1A140B] py-1.5">
                <span className="text-[#FFD000]">F1 – F12</span>
                <span className="text-[#D4D4D4]">Switch Terminal Modules</span>
              </div>
              <div className="flex justify-between border-b border-[#1A140B] py-1.5">
                <span className="text-[#FFD000]">CMD+K or /</span>
                <span className="text-[#D4D4D4]">Focus Command Line</span>
              </div>
              <div className="flex justify-between border-b border-[#1A140B] py-1.5">
                <span className="text-[#FFD000]">ALT+R</span>
                <span className="text-[#D4D4D4]">Position Size &amp; Risk Ticket</span>
              </div>
              <div className="flex justify-between border-b border-[#1A140B] py-1.5">
                <span className="text-[#FFD000]">SHIFT+B/S/F/C</span>
                <span className="text-[#D4D4D4]">Buy / Sell / Flat / Cxl (Armed)</span>
              </div>
              <div className="flex justify-between border-b border-[#1A140B] py-1.5">
                <span className="text-[#FFD000]">SPACE</span>
                <span className="text-[#D4D4D4]">Execute Backtest</span>
              </div>
              <div className="flex justify-between border-b border-[#1A140B] py-1.5">
                <span className="text-[#FFD000]">ESC</span>
                <span className="text-[#D4D4D4]">Halt Running Algos</span>
              </div>
            </div>
            <div className="text-xs text-[#A88654] space-y-1.5 mb-4">
              <p className="text-[#38BDF8] font-semibold">COMMAND LINE MNEMONICS:</p>
              <p>
                <span className="text-[#FFD000]">ES / MES / NQ / MNQ / GC / CL</span> — Load CME Futures
              </p>
              <p>
                <span className="text-[#FFD000]">FX / EURUSD / GBPUSD / USDJPY / DXY</span> — FX Spot Desk &amp; pairs
              </p>
              <p>
                <span className="text-[#FFD000]">SCAN [F12] · PROP [F3] · OPT [F4] · NEWS [F9] · RISK</span> — Jump to tools
              </p>
              <p>
                <span className="text-[#FFD000]">MKT / LAB / TEAR / REVIEW / MODL / ALGO / CONN</span> — Direct module jump
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowHelp(false);
                onSelectTab('HELP');
              }}
              className="bb-keycap w-full py-2 bg-[#FF9900] hover:bg-[#FFA928] text-black font-bold text-xs cursor-pointer"
            >
              OPEN FULL REFERENCE MANUAL &amp; FAQ [F10]
            </button>
          </div>
        </div>
      )}
    </>
  );
};
