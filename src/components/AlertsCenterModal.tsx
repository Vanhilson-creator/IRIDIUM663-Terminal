import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Plus, RotateCcw, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import type { AlertLogEntry, DeskAlertRule, QuoteTick } from '../types/quant';

interface AlertsCenterModalProps {
  open: boolean;
  onClose: () => void;
  alerts: DeskAlertRule[];
  onUpdateAlerts: (next: DeskAlertRule[]) => void;
  alertLog: AlertLogEntry[];
  onClearLog: () => void;
  quotes: Record<string, QuoteTick>;
  defaultSymbol: string;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  desktopNotify: boolean;
  onToggleDesktopNotify: (enabled: boolean) => void;
}

const ALERT_SYMBOLS = ['ES', 'MES', 'NQ', 'MNQ', 'RTY', 'YM', 'GC', 'CL', 'SPY', 'QQQ', 'NVDA', 'BTC-USD'];

export function playDeskChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
  } catch {
    // ignore autoplay restriction errors
  }
}

export function fireDesktopNotification(title: string, body: string) {
  try {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      new Notification(title, { body, tag: `iridium663-${Date.now()}` });
    }
  } catch {
    // ignore notification errors inside sandboxed iframes
  }
}

const NO_THRESHOLD_KINDS = new Set<DeskAlertRule['kind']>([
  'CROSS_VWAP',
  'ORDER_FILL',
  'RITHMIC_DROP',
  'NEWS_KEYWORD',
  'FX_BLACKOUT',
]);

const NO_SYMBOL_KINDS = new Set<DeskAlertRule['kind']>([
  'DLL_PCT',
  'CUSHION_BELOW',
  'DAY_PROFIT_TARGET',
  'RITHMIC_DROP',
  'FX_BLACKOUT',
]);

export const AlertsCenterModal: React.FC<AlertsCenterModalProps> = ({
  open,
  onClose,
  alerts,
  onUpdateAlerts,
  alertLog,
  onClearLog,
  quotes,
  defaultSymbol,
  soundEnabled,
  onToggleSound,
  desktopNotify,
  onToggleDesktopNotify,
}) => {
  const [tab, setTab] = useState<'RULES' | 'LOG'>('RULES');
  const [kind, setKind] = useState<DeskAlertRule['kind']>('PRICE_ABOVE');
  const [symbol, setSymbol] = useState(defaultSymbol || 'ES');
  const [threshold, setThreshold] = useState('6050');
  const [keyword, setKeyword] = useState('FOMC');
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (!open) return;
    const q = quotes[symbol];
    if (q && (kind === 'PRICE_ABOVE' || kind === 'PRICE_BELOW')) {
      setThreshold(
        (kind === 'PRICE_ABOVE' ? q.last + 2 : Math.max(0.5, q.last - 2)).toFixed(2)
      );
    } else if (kind === 'DLL_PCT') {
      setThreshold('75');
    } else if (kind === 'CUSHION_BELOW') {
      setThreshold('1000');
    } else if (kind === 'DAY_PROFIT_TARGET') {
      setThreshold('1500');
    }
  }, [kind, symbol, open]);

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

  const handleToggleDesktop = async () => {
    if (!desktopNotify && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }
    onToggleDesktopNotify(!desktopNotify);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(threshold);
    if (!NO_THRESHOLD_KINDS.has(kind) && (!Number.isFinite(num) || num <= 0)) return;
    const cleanKw = keyword.trim().toUpperCase();
    if (kind === 'NEWS_KEYWORD' && !cleanKw) return;

    const autoLabel =
      kind === 'PRICE_ABOVE'
        ? `${symbol} >= ${num}`
        : kind === 'PRICE_BELOW'
        ? `${symbol} <= ${num}`
        : kind === 'CROSS_VWAP'
        ? `${symbol} touches VWAP`
        : kind === 'DLL_PCT'
        ? `Paper DLL usage >= ${num}%`
        : kind === 'CUSHION_BELOW'
        ? `Paper DD cushion < $${num}`
        : kind === 'DAY_PROFIT_TARGET'
        ? `Day profit target >= $${num}`
        : kind === 'ORDER_FILL'
        ? `Order filled (${symbol})`
        : kind === 'RITHMIC_DROP'
        ? 'Rithmic live feed drop'
        : kind === 'FX_BLACKOUT'
        ? 'Tier-1 FX macro blackout (<= 30m)'
        : `Headline mentions "${cleanKw}"`;

    const next: DeskAlertRule = {
      id: `ALR-${Date.now().toString(36).toUpperCase()}`,
      kind,
      symbol: NO_SYMBOL_KINDS.has(kind) ? 'DESK' : symbol,
      threshold: NO_THRESHOLD_KINDS.has(kind) ? 0 : num,
      ...(kind === 'NEWS_KEYWORD' ? { keyword: cleanKw } : {}),
      label: label.trim() || autoLabel,
      enabled: true,
      sound: true,
      triggered: false,
    };
    onUpdateAlerts([next, ...alerts]);
    setLabel('');
  };

  const triggeredCount = alerts.filter((a) => a.triggered).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-[#0A0805] border border-[#FF9900] w-full max-w-3xl font-mono text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#1A1206] border-b border-[#6E440B]">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              DESK ALERTS &amp; EVENT LOG ({triggeredCount} ACTIVE)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleDesktop}
              title="Toggle browser desktop notifications"
              className={`px-2 py-1 border text-[10.5px] flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                desktopNotify
                  ? 'bg-[#072616] border-[#00D26A] text-[#86EFAC]'
                  : 'bg-[#140E05] border-[#4F330B] text-[#BFB095]'
              }`}
            >
              <BellRing className="w-3 h-3" />
              <span>{desktopNotify ? 'DESKTOP ON' : 'DESKTOP OFF'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleSound(!soundEnabled);
                if (!soundEnabled) playDeskChime();
              }}
              className="px-2 py-1 bg-[#140E05] border border-[#4F330B] text-[10.5px] text-[#FFD400] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {soundEnabled ? (
                <Volume2 className="w-3 h-3 text-[#00D26A]" />
              ) : (
                <VolumeX className="w-3 h-3 text-[#BFB095]" />
              )}
              <span>{soundEnabled ? 'CHIME ON' : 'MUTED'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#BFB095] hover:text-[#FF9900] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex items-center justify-between px-4 py-2 bg-[#0F0B06] border-b border-[#2B1E0D]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('RULES')}
              className={`px-3 py-1 text-[11px] font-bold cursor-pointer ${
                tab === 'RULES'
                  ? 'bg-[#FF9900] text-black'
                  : 'bg-[#17120A] border border-[#3B280E] text-[#BFB095] hover:text-[#FFD400]'
              }`}
            >
              ALERT RULES ({alerts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('LOG')}
              className={`px-3 py-1 text-[11px] font-bold cursor-pointer ${
                tab === 'LOG'
                  ? 'bg-[#FF9900] text-black'
                  : 'bg-[#17120A] border border-[#3B280E] text-[#BFB095] hover:text-[#FFD400]'
              }`}
            >
              TRIGGER HISTORY ({alertLog.length})
            </button>
          </div>
          <span className="text-[10.5px] text-[#BFB095]">
            Price · VWAP · Prop Risk · Fills · Feed · Headlines
          </span>
        </div>

        <div className="p-4 space-y-4">
          {tab === 'RULES' ? (
            <>
              <form
                onSubmit={handleAdd}
                className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end bg-[#0F0B06] border border-[#2B1E0D] p-3"
              >
                <label className="sm:col-span-4">
                  <span className="block text-[10.5px] text-[#BFB095] mb-1">RULE TYPE</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as DeskAlertRule['kind'])}
                    className="w-full bg-[#161009] border border-[#4F330B] px-2 py-1.5 text-[#FFD400]"
                  >
                    <option value="PRICE_ABOVE">Price &gt;= Level</option>
                    <option value="PRICE_BELOW">Price &lt;= Level</option>
                    <option value="CROSS_VWAP">Touches Session VWAP</option>
                    <option value="DAY_PROFIT_TARGET">Day Profit Target ($)</option>
                    <option value="DLL_PCT">Daily Loss Limit %</option>
                    <option value="CUSHION_BELOW">DD Cushion Below $</option>
                    <option value="ORDER_FILL">Order Fill Alert</option>
                    <option value="RITHMIC_DROP">Rithmic Feed Disconnect</option>
                    <option value="NEWS_KEYWORD">Breaking Headline Keyword</option>
                    <option value="FX_BLACKOUT">Tier-1 FX Event Blackout</option>
                  </select>
                </label>

                <label className="sm:col-span-2">
                  <span className="block text-[10.5px] text-[#BFB095] mb-1">SYMBOL</span>
                  <select
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    disabled={NO_SYMBOL_KINDS.has(kind) || kind === 'NEWS_KEYWORD'}
                    className="w-full bg-[#161009] border border-[#4F330B] px-2 py-1.5 text-[#38BDF8] disabled:opacity-40"
                  >
                    {kind === 'ORDER_FILL' && <option value="ANY">ANY</option>}
                    {ALERT_SYMBOLS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                {kind === 'NEWS_KEYWORD' ? (
                  <label className="sm:col-span-2">
                    <span className="block text-[10.5px] text-[#BFB095] mb-1">KEYWORD</span>
                    <input
                      type="text"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="FOMC, CPI..."
                      className="w-full bg-[#161009] border border-[#4F330B] px-2 py-1.5 text-[#F2F2F2] uppercase"
                    />
                  </label>
                ) : (
                  <label className="sm:col-span-2">
                    <span className="block text-[10.5px] text-[#BFB095] mb-1">
                      {kind === 'DLL_PCT'
                        ? 'PCT %'
                        : kind === 'CUSHION_BELOW' || kind === 'DAY_PROFIT_TARGET'
                        ? 'USD $'
                        : 'LEVEL'}
                    </span>
                    <input
                      type="number"
                      step="0.25"
                      disabled={NO_THRESHOLD_KINDS.has(kind)}
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                      className="w-full bg-[#161009] border border-[#4F330B] px-2 py-1.5 text-[#F2F2F2] disabled:opacity-40 tabular-nums"
                    />
                  </label>
                )}

                <label className="sm:col-span-2">
                  <span className="block text-[10.5px] text-[#BFB095] mb-1">LABEL</span>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Optional"
                    className="w-full bg-[#161009] border border-[#4F330B] px-2 py-1.5 text-[#F2F2F2]"
                  />
                </label>

                <button
                  type="submit"
                  className="sm:col-span-2 bb-keycap py-1.5 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ADD</span>
                </button>
              </form>

              <div className="max-h-72 overflow-y-auto space-y-1.5">
                {alerts.length === 0 && (
                  <div className="py-8 text-center text-[#BFB095]">
                    No alert rules configured. Add price, VWAP, prop target/drawdown, order fill, feed disconnect, or headline keyword alerts above.
                  </div>
                )}
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border ${
                      a.triggered
                        ? 'bg-[#2B0B0B] border-[#FF433D] text-[#FCA5A5]'
                        : a.enabled
                        ? 'bg-[#0F0B06] border-[#2B1E0D] text-[#F2F2F2]'
                        : 'bg-[#080604] border-[#1D150A] text-[#8F826B]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold flex items-center gap-2">
                        <span className={a.triggered ? 'text-[#FF453A]' : 'text-[#FFD400]'}>
                          {a.label}
                        </span>
                        {a.triggered && (
                          <span className="px-1.5 py-0.2 bg-[#FF433D] text-black text-[10px] font-bold">
                            TRIGGERED
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-[#BFB095]">
                        {a.kind} · {a.symbol}
                        {a.keyword ? ` · "${a.keyword}"` : ''}
                        {a.lastValue !== undefined ? ` · Last: ${a.lastValue.toFixed(2)}` : ''}
                        {a.triggeredAt
                          ? ` · Fired ${new Date(a.triggeredAt).toLocaleTimeString([], { hour12: false })}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {a.triggered && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAlerts(
                              alerts.map((r) =>
                                r.id === a.id
                                  ? { ...r, triggered: false, triggeredAt: undefined }
                                  : r
                              )
                            )
                          }
                          className="px-2 py-0.5 bg-[#1B1409] border border-[#FF9900] text-[#FFD400] text-[10.5px] flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>RE-ARM</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAlerts(
                            alerts.map((r) => (r.id === a.id ? { ...r, enabled: !r.enabled } : r))
                          )
                        }
                        className={`px-2 py-0.5 border text-[10.5px] cursor-pointer ${
                          a.enabled
                            ? 'bg-[#062916] border-[#00A854] text-[#86EFAC]'
                            : 'bg-[#120C05] border-[#3B280E] text-[#BFB095]'
                        }`}
                      >
                        {a.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateAlerts(alerts.filter((r) => r.id !== a.id))}
                        className="p-1 text-[#BFB095] hover:text-[#FF433D] cursor-pointer"
                        title="Delete alert"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="max-h-80 overflow-y-auto space-y-1.5">
              {alertLog.length === 0 ? (
                <div className="py-10 text-center text-[#BFB095]">
                  No triggered alert events recorded yet.
                </div>
              ) : (
                alertLog.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 px-3 py-2 bg-[#0F0B06] border border-[#2B1E0D]"
                  >
                    <div>
                      <div className="font-bold text-[#FFD400]">{ev.label}</div>
                      <div className="text-[11px] text-[#E5E5E5] mt-0.5">{ev.detail}</div>
                      <div className="text-[10.5px] text-[#BFB095] mt-0.5">
                        {ev.kind} · {ev.symbol}
                      </div>
                    </div>
                    <span className="text-[10.5px] text-[#38BDF8] whitespace-nowrap tabular-nums">
                      {new Date(ev.timestamp).toLocaleString('en-US', {
                        month: 'short',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: false,
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#2B1E0D] pt-3">
            {tab === 'RULES' ? (
              <button
                type="button"
                onClick={() =>
                  onUpdateAlerts(
                    alerts.map((r) => ({ ...r, triggered: false, triggeredAt: undefined }))
                  )
                }
                className="px-3 py-1 bg-[#17120A] border border-[#3B280E] text-[#BFB095] hover:text-[#FFD400] text-[10.5px] cursor-pointer"
              >
                RESET ALL TRIGGERED
              </button>
            ) : (
              <button
                type="button"
                onClick={onClearLog}
                className="px-3 py-1 bg-[#17120A] border border-[#3B280E] text-[#BFB095] hover:text-[#FF433D] text-[10.5px] cursor-pointer"
              >
                CLEAR HISTORY
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="bb-keycap px-5 py-1.5 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold cursor-pointer"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
