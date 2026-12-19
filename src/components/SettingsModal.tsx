import React, { useEffect } from 'react';
import { RotateCcw, Settings, X } from 'lucide-react';
import type { TerminalSettings } from '../types/quant';

export const DEFAULT_TERMINAL_SETTINGS: TerminalSettings = {
  defaultSymbol: 'ES',
  defaultTimeframe: '15M',
  tapeSpeed: 'NORMAL',
  uiDensity: 'COMPACT',
  domLevels: 15,
  whaleThreshold: 25,
  defaultOrderQty: 1,
  defaultSlTicks: 8,
  defaultTpTicks: 16,
  defaultRiskUsd: 350,
  hotkeysEnabled: false,
  autoBreakevenR: 0,
  trailingStopTicks: 0,
  newsBlackoutEnabled: true,
  newsBlackoutMinutesBefore: 15,
  newsBlackoutMinutesAfter: 15,
  newsAutoFlatten: false,
};

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: TerminalSettings;
  onUpdate: (next: TerminalSettings) => void;
  autoSync: boolean;
  onToggleAutoSync: (enabled: boolean) => void;
}

const SYMBOLS = ['ES', 'MES', 'NQ', 'MNQ', 'RTY', 'M2K', 'YM', 'GC', 'CL', 'SPY', 'QQQ', 'NVDA'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdate,
  autoSync,
  onToggleAutoSync,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [open, onClose]);

  if (!open) return null;

  const set = <K extends keyof TerminalSettings>(key: K, val: TerminalSettings[K]) =>
    onUpdate({ ...settings, [key]: val });

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-[#140D04] via-[#090704] to-[#110A03] border border-[#FF9900] w-full max-w-xl font-mono shadow-[0_0_40px_rgba(255,153,0,0.18)]">
        <div className="flex items-center justify-between px-4 py-3 bg-[#1E1305] border-b border-[#6E440B]">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              TERMINAL CONFIGURATION &amp; PREFERENCES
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>
              <span className="block text-[10px] text-[#8C734B] mb-1">DEFAULT INSTRUMENT</span>
              <select
                value={settings.defaultSymbol}
                onChange={(e) => set('defaultSymbol', e.target.value)}
                className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#FFD000] font-bold"
              >
                {SYMBOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[10px] text-[#8C734B] mb-1">DEFAULT TIMEFRAME</span>
              <select
                value={settings.defaultTimeframe}
                onChange={(e) => set('defaultTimeframe', e.target.value as TerminalSettings['defaultTimeframe'])}
                className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#38BDF8]"
              >
                <option value="15M">15M (Intraday / ORB)</option>
                <option value="1H">1H (Swing / Multi-Day)</option>
                <option value="1D">1D (Daily Macro)</option>
              </select>
            </label>

            <label>
              <span className="block text-[10px] text-[#8C734B] mb-1">QUOTE TAPE SCROLL SPEED</span>
              <select
                value={settings.tapeSpeed}
                onChange={(e) => set('tapeSpeed', e.target.value as TerminalSettings['tapeSpeed'])}
                className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#E5E5E5]"
              >
                <option value="SLOW">Slow (46s loop)</option>
                <option value="NORMAL">Normal (28s loop)</option>
                <option value="FAST">Fast (16s loop)</option>
              </select>
            </label>

            <label>
              <span className="block text-[10px] text-[#8C734B] mb-1">WORKSPACE DENSITY</span>
              <select
                value={settings.uiDensity}
                onChange={(e) => set('uiDensity', e.target.value as TerminalSettings['uiDensity'])}
                className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#E5E5E5]"
              >
                <option value="COMPACT">Compact (Institutional Desk)</option>
                <option value="STANDARD">Standard (Relaxed)</option>
              </select>
            </label>

            <label>
              <span className="block text-[10px] text-[#8C734B] mb-1">MAXIMIZED DOM DEPTH</span>
              <select
                value={settings.domLevels}
                onChange={(e) => set('domLevels', Number(e.target.value) as TerminalSettings['domLevels'])}
                className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#FFD000]"
              >
                <option value={11}>11 Levels (+/- 5 ticks)</option>
                <option value={15}>15 Levels (+/- 7 ticks)</option>
                <option value={21}>21 Levels (+/- 10 ticks)</option>
              </select>
            </label>

            <label>
              <span className="block text-[10px] text-[#8C734B] mb-1">BLK / WHALE SIZE THRESHOLD</span>
              <input
                type="number"
                min={5}
                max={200}
                value={settings.whaleThreshold}
                onChange={(e) => set('whaleThreshold', Math.max(5, Number(e.target.value)))}
                className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#FF9900]"
              />
            </label>
          </div>

          <div className="border-t border-[#2B1E0D] pt-3">
            <div className="text-[10px] text-[#FF9900] font-bold mb-2">
              DEFAULT ORDER &amp; OCO BRACKET PARAMETERS
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label>
                <span className="block text-[9px] text-[#8C734B] mb-1">QTY</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settings.defaultOrderQty}
                  onChange={(e) => set('defaultOrderQty', Math.max(1, Number(e.target.value)))}
                  className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1 text-[#FFD000]"
                />
              </label>
              <label>
                <span className="block text-[9px] text-[#FF453A] mb-1">SL TICKS</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={settings.defaultSlTicks}
                  onChange={(e) => set('defaultSlTicks', Math.max(1, Number(e.target.value)))}
                  className="w-full bg-[#240707] border border-[#7F1D1D] px-2 py-1 text-[#FCA5A5]"
                />
              </label>
              <label>
                <span className="block text-[9px] text-[#00E676] mb-1">TP TICKS</span>
                <input
                  type="number"
                  min={1}
                  max={400}
                  value={settings.defaultTpTicks}
                  onChange={(e) => set('defaultTpTicks', Math.max(1, Number(e.target.value)))}
                  className="w-full bg-[#062615] border border-[#007A3D] px-2 py-1 text-[#86EFAC]"
                />
              </label>
              <label>
                <span className="block text-[9px] text-[#38BDF8] mb-1">RISK / TRADE $</span>
                <input
                  type="number"
                  step="50"
                  min={25}
                  value={settings.defaultRiskUsd}
                  onChange={(e) => set('defaultRiskUsd', Math.max(25, Number(e.target.value)))}
                  className="w-full bg-[#071E29] border border-[#0284C7] px-2 py-1 text-[#7DD3FC]"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-[#2B1E0D] pt-3 space-y-2.5">
            <div className="text-[10px] text-[#FFD400] font-bold">
              HOTKEY SCALPING &amp; BRACKET AUTOMATION
            </div>
            <label className="flex items-center justify-between border border-[#2B1E0D] bg-[#0B0804] px-3 py-2 cursor-pointer">
              <div>
                <div className="text-[#E5E5E5] font-semibold">Arm Execution Hotkeys</div>
                <div className="text-[10px] text-[#BFB095]">
                  Shift+B Buy · Shift+S Sell · Shift+F Flatten · Shift+C Cancel All
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(settings.hotkeysEnabled)}
                onChange={(e) => set('hotkeysEnabled', e.target.checked)}
                className="accent-[#FF433D] w-4 h-4"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label>
                <span className="block text-[9px] text-[#BFB095] mb-1">AUTO-BREAKEVEN AT R (0=OFF)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={10}
                  value={settings.autoBreakevenR ?? 0}
                  onChange={(e) => set('autoBreakevenR', Math.max(0, Number(e.target.value)))}
                  className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1 text-[#4AF6C3]"
                />
              </label>
              <label>
                <span className="block text-[9px] text-[#BFB095] mb-1">TRAILING STOP TICKS (0=OFF)</span>
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={200}
                  value={settings.trailingStopTicks ?? 0}
                  onChange={(e) => set('trailingStopTicks', Math.max(0, Number(e.target.value)))}
                  className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1 text-[#FFD400]"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-[#2B1E0D] pt-3 space-y-2.5">
            <div className="text-[10px] text-[#FF433D] font-bold">
              TIER-1 NEWS BLACKOUT GUARDRAIL
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between border border-[#2B1E0D] bg-[#0B0804] px-2.5 py-2 cursor-pointer">
                <span className="text-[10.5px] text-[#E5E5E5]">Block Orders</span>
                <input
                  type="checkbox"
                  checked={settings.newsBlackoutEnabled !== false}
                  onChange={(e) => set('newsBlackoutEnabled', e.target.checked)}
                  className="accent-[#FF9900] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between border border-[#2B1E0D] bg-[#0B0804] px-2.5 py-2 cursor-pointer">
                <span className="text-[10.5px] text-[#E5E5E5]">Auto-Flatten</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.newsAutoFlatten)}
                  onChange={(e) => set('newsAutoFlatten', e.target.checked)}
                  className="accent-[#FF433D] w-4 h-4"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label>
                <span className="block text-[9px] text-[#BFB095] mb-1">MINUTES BEFORE RELEASE</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={settings.newsBlackoutMinutesBefore ?? 15}
                  onChange={(e) =>
                    set('newsBlackoutMinutesBefore', Math.max(1, Number(e.target.value)))
                  }
                  className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1 text-[#FCA5A5]"
                />
              </label>
              <label>
                <span className="block text-[9px] text-[#BFB095] mb-1">MINUTES AFTER RELEASE</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={settings.newsBlackoutMinutesAfter ?? 15}
                  onChange={(e) =>
                    set('newsBlackoutMinutesAfter', Math.max(1, Number(e.target.value)))
                  }
                  className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1 text-[#FCA5A5]"
                />
              </label>
            </div>
          </div>

          <label className="flex items-center justify-between border border-[#2B1E0D] bg-[#0B0804] px-3 py-2 cursor-pointer">
            <div>
              <div className="text-[#E5E5E5] font-semibold">Auto-Sync to Cloud Workspace</div>
              <div className="text-[10px] text-[#8C734B]">
                Automatically save strategies, journal logs &amp; prop accounts when signed in
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => onToggleAutoSync(e.target.checked)}
              className="accent-[#FF9900] w-4 h-4"
            />
          </label>

          <div className="flex items-center justify-between pt-2 border-t border-[#2B1E0D]">
            <button
              type="button"
              onClick={() => onUpdate({ ...DEFAULT_TERMINAL_SETTINGS })}
              className="px-3 py-1.5 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] text-[#C4A474] text-[10px] flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>RESET DEFAULTS</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="bb-keycap px-5 py-1.5 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold text-xs cursor-pointer"
            >
              DONE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
