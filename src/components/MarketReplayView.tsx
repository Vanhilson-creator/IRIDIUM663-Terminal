import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Square,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { JournalEntry, OHLCVBar, UniverseAsset } from '../types/quant';

interface ReplayPosition {
  side: 'LONG' | 'SHORT';
  qty: number;
  entryPrice: number;
  entryDate: string;
  entryTimestamp: number;
  stopLoss?: number;
  takeProfit?: number;
}

interface ReplayClosedTrade {
  id: number;
  symbol: string;
  side: 'LONG' | 'SHORT';
  qty: number;
  entryPrice: number;
  exitPrice: number;
  entryDate: string;
  exitDate: string;
  timestamp: number;
  pnl: number;
  rMultiple: number;
  reason: 'MANUAL' | 'STOP_LOSS' | 'TAKE_PROFIT' | 'RESET';
  logged: boolean;
}

interface MarketReplayViewProps {
  assets: UniverseAsset[];
  defaultSymbol: string;
  onLogJournal: (entry: Omit<JournalEntry, 'id'>) => Promise<void>;
}

const REPLAY_SYMBOLS = ['ES', 'MES', 'NQ', 'MNQ', 'RTY', 'YM', 'GC', 'CL', 'SPY', 'QQQ', 'NVDA'];

function getEtParts(ts: number) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ts));
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    return {
      dayKey: `${map.year}-${map.month}-${map.day}`,
      hhmm: `${map.hour}:${map.minute}`,
      minutes: Number(map.hour) * 60 + Number(map.minute),
    };
  } catch {
    const d = new Date(ts);
    return {
      dayKey: d.toISOString().slice(0, 10),
      hhmm: d.toISOString().slice(11, 16),
      minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    };
  }
}

export const MarketReplayView: React.FC<MarketReplayViewProps> = ({
  assets,
  defaultSymbol,
  onLogJournal,
}) => {
  const [symbol, setSymbol] = useState(
    REPLAY_SYMBOLS.includes(defaultSymbol) ? defaultSymbol : 'ES'
  );
  const [timeframe, setTimeframe] = useState<'15M' | '1H' | '1D'>('15M');
  const [allBars, setAllBars] = useState<OHLCVBar[]>([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(30);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4 | 8>(1);
  const [showOrb, setShowOrb] = useState(true);

  // Order ticket state
  const [qty, setQty] = useState(1);
  const [slTicks, setSlTicks] = useState(12);
  const [tpTicks, setTpTicks] = useState(24);
  const [useBrackets, setUseBrackets] = useState(true);

  // Simulated prop account state
  const [startBalance, setStartBalance] = useState(50000);
  const [maxTrailingDd, setMaxTrailingDd] = useState(2500);
  const [dailyLossLimit, setDailyLossLimit] = useState(1250);
  const [realizedPnl, setRealizedPnl] = useState(0);
  const [hwm, setHwm] = useState(50000);
  const [position, setPosition] = useState<ReplayPosition | null>(null);
  const [trades, setTrades] = useState<ReplayClosedTrade[]>([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const tradeIdRef = useRef(1);

  const asset = assets.find((a) => a.symbol === symbol);
  const pointValue = asset?.futuresSpec?.pointValue ?? 1;
  const tickSize = asset?.futuresSpec?.tickSize ?? (symbol === 'SPY' || symbol === 'QQQ' ? 0.01 : 0.25);
  const precision = tickSize < 0.05 ? 3 : 2;
  const commPerSide = asset?.futuresSpec?.commissionPerSide ?? 0.5;

  // Load historical session bars
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setPlaying(false);
      try {
        const res = await fetch(
          `/api/market/bars?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&limit=240`
        );
        if (res.ok) {
          const json = (await res.json()) as { bars: OHLCVBar[] };
          if (!cancelled && Array.isArray(json.bars) && json.bars.length > 0) {
            setAllBars(json.bars);
            setCursor(Math.min(Math.max(25, Math.floor(json.bars.length * 0.45)), json.bars.length - 1));
          }
        }
      } catch {
        // Ignore transient errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    resetAccount();
    return () => {
      cancelled = true;
    };
  }, [symbol, timeframe]);

  const resetAccount = () => {
    setPlaying(false);
    setPosition(null);
    setRealizedPnl(0);
    setHwm(startBalance);
    setTrades([]);
    setStatusBanner(null);
  };

  // Playback timer
  useEffect(() => {
    if (!playing || allBars.length === 0) return;
    const ms = Math.max(90, Math.round(900 / speed));
    const timer = window.setInterval(() => {
      setCursor((prev) => {
        if (prev >= allBars.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, speed, allBars.length]);

  const currentBar = allBars[Math.min(cursor, Math.max(0, allBars.length - 1))];
  const visibleBars = useMemo(() => {
    const end = Math.min(allBars.length, cursor + 1);
    const start = Math.max(0, end - 64);
    return allBars.slice(start, end);
  }, [allBars, cursor]);

  // Compute 15M NY Open ORB High/Low for the active day within revealed bars
  const orbLevels = useMemo(() => {
    if (!showOrb || !currentBar || timeframe === '1D') return null;
    const targetDay = getEtParts(currentBar.timestamp).dayKey;
    const dayOpenBars = allBars.slice(0, cursor + 1).filter((b) => {
      const et = getEtParts(b.timestamp);
      return et.dayKey === targetDay && et.minutes >= 9 * 60 + 30 && et.minutes < 9 * 60 + 45;
    });
    if (dayOpenBars.length === 0) {
      // Fallback: first bar of active day
      const firstDayBar = allBars.slice(0, cursor + 1).find((b) => getEtParts(b.timestamp).dayKey === targetDay);
      if (!firstDayBar) return null;
      return { high: firstDayBar.high, low: firstDayBar.low, dayKey: targetDay };
    }
    return {
      high: Math.max(...dayOpenBars.map((b) => b.high)),
      low: Math.min(...dayOpenBars.map((b) => b.low)),
      dayKey: targetDay,
    };
  }, [allBars, cursor, currentBar, showOrb, timeframe]);

  const closeCurrentPosition = (
    exitPrice: number,
    reason: ReplayClosedTrade['reason']
  ) => {
    if (!position || !currentBar) return;
    const diff =
      position.side === 'LONG'
        ? exitPrice - position.entryPrice
        : position.entryPrice - exitPrice;
    const gross = diff * pointValue * position.qty;
    const fees = commPerSide * 2 * position.qty;
    const pnl = gross - fees;
    const riskPerTrade = position.stopLoss
      ? Math.max(
          tickSize * pointValue * position.qty,
          Math.abs(position.entryPrice - position.stopLoss) * pointValue * position.qty
        )
      : Math.max(100, slTicks * tickSize * pointValue * position.qty);
    const rMult = pnl / riskPerTrade;

    const nextRealized = realizedPnl + pnl;
    setRealizedPnl(nextRealized);
    setHwm((prev) => Math.max(prev, startBalance + nextRealized));
    setTrades((prev) => [
      {
        id: tradeIdRef.current++,
        symbol,
        side: position.side,
        qty: position.qty,
        entryPrice: position.entryPrice,
        exitPrice,
        entryDate: position.entryDate,
        exitDate: currentBar.date,
        timestamp: currentBar.timestamp,
        pnl,
        rMultiple: Number(rMult.toFixed(2)),
        reason,
        logged: false,
      },
      ...prev,
    ]);
    setPosition(null);
    setStatusBanner(
      `${reason} EXIT: ${position.side} ${position.qty} ${symbol} @ ${exitPrice.toFixed(precision)} (${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)})`
    );
  };

  // Auto-check bracket SL/TP triggers when advancing bar
  useEffect(() => {
    if (!position || !currentBar) return;
    if (position.side === 'LONG') {
      if (position.stopLoss !== undefined && currentBar.low <= position.stopLoss) {
        closeCurrentPosition(position.stopLoss, 'STOP_LOSS');
      } else if (position.takeProfit !== undefined && currentBar.high >= position.takeProfit) {
        closeCurrentPosition(position.takeProfit, 'TAKE_PROFIT');
      }
    } else {
      if (position.stopLoss !== undefined && currentBar.high >= position.stopLoss) {
        closeCurrentPosition(position.stopLoss, 'STOP_LOSS');
      } else if (position.takeProfit !== undefined && currentBar.low <= position.takeProfit) {
        closeCurrentPosition(position.takeProfit, 'TAKE_PROFIT');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor]);

  const unrealizedPnl = useMemo(() => {
    if (!position || !currentBar) return 0;
    const diff =
      position.side === 'LONG'
        ? currentBar.close - position.entryPrice
        : position.entryPrice - currentBar.close;
    return diff * pointValue * position.qty;
  }, [position, currentBar, pointValue]);

  const equity = startBalance + realizedPnl + unrealizedPnl;
  const effectiveHwm = Math.max(hwm, equity);
  const drawdownFloor = effectiveHwm - maxTrailingDd;
  const cushion = equity - drawdownFloor;
  const dllBreached = dailyLossLimit > 0 && realizedPnl + unrealizedPnl <= -dailyLossLimit;
  const ddBreached = cushion <= 0;

  const openOrder = (side: 'LONG' | 'SHORT') => {
    if (!currentBar) return;
    if (position) {
      if (position.side === side) return;
      closeCurrentPosition(currentBar.close, 'MANUAL');
    }
    const px = currentBar.close;
    const sl = useBrackets
      ? Number(
          (side === 'LONG' ? px - slTicks * tickSize : px + slTicks * tickSize).toFixed(precision)
        )
      : undefined;
    const tp = useBrackets
      ? Number(
          (side === 'LONG' ? px + tpTicks * tickSize : px - tpTicks * tickSize).toFixed(precision)
        )
      : undefined;
    setPosition({
      side,
      qty,
      entryPrice: px,
      entryDate: currentBar.date,
      entryTimestamp: currentBar.timestamp,
      stopLoss: sl,
      takeProfit: tp,
    });
    setStatusBanner(
      `OPEN ${side} ${qty} ${symbol} @ ${px.toFixed(precision)}${
        useBrackets ? ` (SL ${sl?.toFixed(precision)} / TP ${tp?.toFixed(precision)})` : ''
      }`
    );
  };

  const jumpToNyOpen = () => {
    setPlaying(false);
    // Find latest 09:30 ET bar in first 75% of series so user has room to replay forward
    const searchLimit = Math.floor(allBars.length * 0.85);
    for (let i = searchLimit; i >= 10; i--) {
      const et = getEtParts(allBars[i].timestamp);
      if (et.minutes === 9 * 60 + 30) {
        setCursor(Math.max(10, i - 1));
        setStatusBanner(`Jumped to NY Open (${et.dayKey} 09:30 ET)`);
        return;
      }
    }
    setCursor(Math.max(10, Math.floor(allBars.length * 0.25)));
    setStatusBanner('Jumped to start of replay window');
  };

  const handleLogTrade = async (t: ReplayClosedTrade) => {
    await onLogJournal({
      timestamp: t.timestamp,
      symbol: t.symbol,
      side: t.side,
      qty: t.qty,
      entryPrice: t.entryPrice,
      exitPrice: t.exitPrice,
      pnl: Number(t.pnl.toFixed(2)),
      rMultiple: t.rMultiple,
      setupTag: `REPLAY-${timeframe}${showOrb ? '-ORB' : ''}`,
      sessionTag: 'NY_OPEN',
      notes: `Replayed ${t.entryDate} → ${t.exitDate} (${t.reason})`,
      source: 'REPLAY',
    });
    setTrades((prev) => prev.map((x) => (x.id === t.id ? { ...x, logged: true } : x)));
    setStatusBanner(`Logged replay trade #${t.id} to Trade Journal.`);
  };

  // Chart scaling geometry
  const chartDims = useMemo(() => {
    const prices = visibleBars.flatMap((b) => [b.high, b.low]);
    if (orbLevels) prices.push(orbLevels.high, orbLevels.low);
    if (position) {
      prices.push(position.entryPrice);
      if (position.stopLoss !== undefined) prices.push(position.stopLoss);
      if (position.takeProfit !== undefined) prices.push(position.takeProfit);
    }
    const min = prices.length ? Math.min(...prices) : 0;
    const max = prices.length ? Math.max(...prices) : 100;
    const pad = Math.max(tickSize * 2, (max - min) * 0.08);
    const lo = min - pad;
    const hi = max + pad;
    const span = Math.max(0.0001, hi - lo);
    return {
      lo,
      hi,
      toY: (px: number) => 20 + (1 - (px - lo) / span) * 290,
    };
  }, [visibleBars, orbLevels, position, tickSize]);

  return (
    <div className="p-3 space-y-3 font-mono text-xs tabular-nums min-h-[calc(100vh-140px)] flex flex-col">
      {/* Control Strip */}
      <div className="bg-gradient-to-r from-[#170F04] via-[#0B0804] to-[#140D04] border border-[#6E440B] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider mr-2">
            MARKET REPLAY SIMULATOR [F11]
          </h1>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="bg-[#120C05] border border-[#4F330B] px-2 py-1 text-[#FFD000] font-bold"
          >
            {REPLAY_SYMBOLS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="flex bg-[#120C05] border border-[#4F330B] p-0.5 text-[10px]">
            {(['15M', '1H', '1D'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2 py-0.5 cursor-pointer ${
                  timeframe === tf
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FFD000]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={jumpToNyOpen}
            className="px-2.5 py-1 bg-[#071E29] border border-[#38BDF8] text-[#7DD3FC] text-[10px] font-bold cursor-pointer hover:bg-[#0C3347]"
          >
            JUMP 09:30 ET
          </button>
          <label className="flex items-center gap-1 text-[10px] text-[#C4A474] cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={showOrb}
              onChange={(e) => setShowOrb(e.target.checked)}
              className="accent-[#FF9900]"
            />
            <span>15M ORB LINES</span>
          </label>
        </div>

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCursor((c) => Math.max(5, c - 1))}
            className="p-1.5 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] text-[#FFD000] cursor-pointer"
            title="Step Back 1 Bar"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={loading || allBars.length === 0}
            className={`px-3 py-1.5 font-bold flex items-center gap-1.5 cursor-pointer text-[11px] ${
              playing
                ? 'bg-[#FF3B30] text-white'
                : 'bg-[#FF9900] text-black hover:bg-[#FFB000]'
            }`}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{playing ? 'PAUSE' : 'PLAY'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCursor((c) => Math.min(Math.max(0, allBars.length - 1), c + 1))}
            className="p-1.5 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] text-[#FFD000] cursor-pointer"
            title="Step Forward 1 Bar"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center bg-[#120C05] border border-[#4F330B] p-0.5 text-[10px]">
            <FastForward className="w-3 h-3 text-[#8C734B] mx-1" />
            {([1, 2, 4, 8] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  speed === sp
                    ? 'bg-[#FFD000] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FFD000]'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={resetAccount}
            className="px-2 py-1.5 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] text-[#C4A474] text-[10px] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>RESET</span>
          </button>
        </div>
      </div>

      {/* Prop Drawdown HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        <div className="bg-[#080808] border border-[#261D10] p-2.5">
          <div className="text-[9px] text-[#8C734B]">REPLAY EQUITY</div>
          <div className="text-sm font-bold text-[#FFD000]">
            ${equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-2.5">
          <div className="text-[9px] text-[#8C734B]">REALIZED PNL</div>
          <div className={`text-sm font-bold ${realizedPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
            {realizedPnl >= 0 ? '+' : '-'}${Math.abs(realizedPnl).toFixed(2)}
          </div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-2.5">
          <div className="text-[9px] text-[#8C734B]">UNREALIZED PNL</div>
          <div className={`text-sm font-bold ${unrealizedPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
            {unrealizedPnl >= 0 ? '+' : '-'}${Math.abs(unrealizedPnl).toFixed(2)}
          </div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-2.5">
          <div className="text-[9px] text-[#8C734B]">TRAILING DD FLOOR</div>
          <div className="text-sm font-bold text-[#38BDF8]">
            ${drawdownFloor.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </div>
        </div>
        <div className={`bg-[#080808] border p-2.5 ${ddBreached ? 'border-[#FF3B30] bg-[#260909]' : 'border-[#261D10]'}`}>
          <div className="text-[9px] text-[#8C734B]">PROP CUSHION</div>
          <div className={`text-sm font-bold ${ddBreached ? 'text-[#FF3B30]' : cushion < maxTrailingDd * 0.3 ? 'text-[#FFD000]' : 'text-[#00D26A]'}`}>
            ${cushion.toFixed(0)} {ddBreached ? 'BLOWN' : ''}
          </div>
        </div>
        <div className={`bg-[#080808] border p-2.5 ${dllBreached ? 'border-[#FF3B30] bg-[#260909]' : 'border-[#261D10]'}`}>
          <div className="text-[9px] text-[#8C734B]">DAILY LOSS LIMIT</div>
          <div className={`text-sm font-bold ${dllBreached ? 'text-[#FF3B30]' : 'text-[#C4A474]'}`}>
            -${dailyLossLimit.toLocaleString()} {dllBreached ? 'HIT' : 'OK'}
          </div>
        </div>
      </div>

      {(ddBreached || dllBreached) && (
        <div className="border border-[#FF3B30] bg-[#2B0808] px-3 py-2 flex items-center gap-2 text-[#FCA5A5] text-[11px]">
          <ShieldAlert className="w-4 h-4 text-[#FF3B30] shrink-0" />
          <span>
            {ddBreached
              ? 'Trailing drawdown limit breached in replay! Reset account or reduce contract sizing.'
              : 'Daily loss limit hit in replay. Real prop desks would auto-flatten and lock out until next session.'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Progressive Replay Candlestick Chart */}
        <div className="xl:col-span-8 bg-[#070503] border border-[#4F330B] p-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]">
            <div className="flex items-center gap-3">
              <span className="text-[#FF9900] font-bold">{symbol} · {timeframe}</span>
              <span className="text-[#E5E5E5]">
                {currentBar ? `${currentBar.date} · C ${currentBar.close.toFixed(precision)}` : 'Loading...'}
              </span>
              {orbLevels && (
                <span className="text-[10px] text-[#38BDF8]">
                  ORB H {orbLevels.high.toFixed(precision)} / L {orbLevels.low.toFixed(precision)}
                </span>
              )}
            </div>
            <span className="text-[10px] text-[#8C734B]">
              BAR {cursor + 1} / {allBars.length || 0}
            </span>
          </div>

          <svg viewBox="0 0 900 340" className="w-full h-[330px] bg-[#040302] border border-[#241809]">
            {/* Horizontal Price Grid */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = 20 + f * 290;
              const px = chartDims.hi - f * (chartDims.hi - chartDims.lo);
              return (
                <g key={f}>
                  <line x1="0" y1={y} x2="832" y2={y} stroke="#1B1308" strokeWidth="1" />
                  <text x="838" y={y + 4} fill="#8C734B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    {px.toFixed(precision)}
                  </text>
                </g>
              );
            })}

            {/* 15M ORB High / Low Lines */}
            {orbLevels && (
              <>
                <line
                  x1="0"
                  x2="832"
                  y1={chartDims.toY(orbLevels.high)}
                  y2={chartDims.toY(orbLevels.high)}
                  stroke="#00D26A"
                  strokeWidth="1.2"
                  strokeDasharray="5 3"
                />
                <text x="6" y={chartDims.toY(orbLevels.high) - 4} fill="#00D26A" fontSize="9">
                  ORB HIGH {orbLevels.high.toFixed(precision)}
                </text>
                <line
                  x1="0"
                  x2="832"
                  y1={chartDims.toY(orbLevels.low)}
                  y2={chartDims.toY(orbLevels.low)}
                  stroke="#FF3B30"
                  strokeWidth="1.2"
                  strokeDasharray="5 3"
                />
                <text x="6" y={chartDims.toY(orbLevels.low) + 11} fill="#FF3B30" fontSize="9">
                  ORB LOW {orbLevels.low.toFixed(precision)}
                </text>
              </>
            )}

            {/* Candles */}
            {visibleBars.map((b, i) => {
              const slot = 820 / Math.max(1, visibleBars.length);
              const cx = 10 + i * slot + slot / 2;
              const bodyW = Math.max(2, Math.min(11, slot * 0.66));
              const up = b.close >= b.open;
              const color = up ? '#00D26A' : '#FF3B30';
              const yH = chartDims.toY(b.high);
              const yL = chartDims.toY(b.low);
              const yO = chartDims.toY(b.open);
              const yC = chartDims.toY(b.close);
              return (
                <g key={b.timestamp}>
                  <line x1={cx} y1={yH} x2={cx} y2={yL} stroke={color} strokeWidth="1" />
                  <rect
                    x={cx - bodyW / 2}
                    y={Math.min(yO, yC)}
                    width={bodyW}
                    height={Math.max(1.5, Math.abs(yC - yO))}
                    fill={color}
                  />
                </g>
              );
            })}

            {/* Open Position + Brackets */}
            {position && (
              <>
                <line
                  x1="0"
                  x2="832"
                  y1={chartDims.toY(position.entryPrice)}
                  y2={chartDims.toY(position.entryPrice)}
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                />
                <text x="6" y={chartDims.toY(position.entryPrice) - 4} fill="#38BDF8" fontSize="9" fontWeight="bold">
                  {position.side} {position.qty} @ {position.entryPrice.toFixed(precision)}
                </text>
                {position.stopLoss !== undefined && (
                  <line
                    x1="0"
                    x2="832"
                    y1={chartDims.toY(position.stopLoss)}
                    y2={chartDims.toY(position.stopLoss)}
                    stroke="#FF3B30"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                )}
                {position.takeProfit !== undefined && (
                  <line
                    x1="0"
                    x2="832"
                    y1={chartDims.toY(position.takeProfit)}
                    y2={chartDims.toY(position.takeProfit)}
                    stroke="#00E676"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                )}
              </>
            )}
          </svg>

          {/* Scrubber Timeline */}
          <div className="mt-2 flex items-center gap-3">
            <span className="text-[10px] text-[#8C734B] shrink-0">TIMELINE</span>
            <input
              type="range"
              min={10}
              max={Math.max(11, allBars.length - 1)}
              value={cursor}
              onChange={(e) => {
                setPlaying(false);
                setCursor(Number(e.target.value));
              }}
              className="flex-1 accent-[#FF9900]"
            />
          </div>
          {statusBanner && (
            <div className="mt-2 px-2.5 py-1 bg-[#17120A] border border-[#4F330B] text-[10px] text-[#FFD000]">
              {statusBanner}
            </div>
          )}
        </div>

        {/* Execution Ticket + Prop Rules Config */}
        <div className="xl:col-span-4 space-y-3">
          <div className="bg-gradient-to-br from-[#140D04] via-[#090704] to-[#110A03] border border-[#6E440B] p-3 space-y-3">
            <div className="flex items-center justify-between border-b border-[#3B280E] pb-1.5">
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                REPLAY EXECUTION TICKET
              </h2>
              <span className="text-[10px] text-[#38BDF8]">
                ${pointValue}/PT · TK {tickSize}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <label>
                <span className="block text-[#8C734B] mb-1">QTY</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  className="w-full bg-[#120C05] border border-[#4F330B] px-2 py-1 text-[#FFD000]"
                />
              </label>
              <label>
                <span className="block text-[#FF453A] mb-1">SL TICKS</span>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={slTicks}
                  onChange={(e) => setSlTicks(Math.max(2, Number(e.target.value)))}
                  className="w-full bg-[#240707] border border-[#7F1D1D] px-2 py-1 text-[#FCA5A5]"
                />
              </label>
              <label>
                <span className="block text-[#00E676] mb-1">TP TICKS</span>
                <input
                  type="number"
                  min={2}
                  max={400}
                  value={tpTicks}
                  onChange={(e) => setTpTicks(Math.max(2, Number(e.target.value)))}
                  className="w-full bg-[#062615] border border-[#007A3D] px-2 py-1 text-[#86EFAC]"
                />
              </label>
            </div>

            <label className="flex items-center justify-between text-[10px] text-[#C4A474] cursor-pointer">
              <span className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={useBrackets}
                  onChange={(e) => setUseBrackets(e.target.checked)}
                  className="accent-[#FF9900]"
                />
                <span>Attach OCO Brackets</span>
              </span>
              <span className="text-[#8C734B]">
                Risk ${(slTicks * tickSize * pointValue * qty).toFixed(0)} · Reward ${(tpTicks * tickSize * pointValue * qty).toFixed(0)}
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openOrder('LONG')}
                className="py-2.5 bg-[#007A3D] hover:bg-[#00994D] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <TrendingUp className="w-4 h-4" />
                <span>BUY MKT</span>
              </button>
              <button
                type="button"
                onClick={() => openOrder('SHORT')}
                className="py-2.5 bg-[#B91C1C] hover:bg-[#DC2626] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <TrendingDown className="w-4 h-4" />
                <span>SELL MKT</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!position || !currentBar}
              onClick={() => currentBar && closeCurrentPosition(currentBar.close, 'MANUAL')}
              className="w-full py-1.5 bg-[#2A0B0B] border border-[#7F1D1D] hover:bg-[#7F1D1D] disabled:opacity-40 text-[#FCA5A5] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>
                FLATTEN POSITION {position ? `(${position.side} ${position.qty})` : ''}
              </span>
            </button>

            <div className="border-t border-[#2B1E0D] pt-2 grid grid-cols-3 gap-2 text-[10px]">
              <label>
                <span className="block text-[#8C734B] mb-0.5">ACCT $</span>
                <input
                  type="number"
                  step="5000"
                  value={startBalance}
                  onChange={(e) => {
                    const v = Math.max(5000, Number(e.target.value));
                    setStartBalance(v);
                    setHwm(v);
                  }}
                  className="w-full bg-[#120C05] border border-[#3B280E] px-1.5 py-0.5 text-[#E5E5E5]"
                />
              </label>
              <label>
                <span className="block text-[#8C734B] mb-0.5">TRAIL DD</span>
                <input
                  type="number"
                  step="250"
                  value={maxTrailingDd}
                  onChange={(e) => setMaxTrailingDd(Math.max(250, Number(e.target.value)))}
                  className="w-full bg-[#120C05] border border-[#3B280E] px-1.5 py-0.5 text-[#FFD000]"
                />
              </label>
              <label>
                <span className="block text-[#8C734B] mb-0.5">DLL $</span>
                <input
                  type="number"
                  step="250"
                  value={dailyLossLimit}
                  onChange={(e) => setDailyLossLimit(Math.max(0, Number(e.target.value)))}
                  className="w-full bg-[#120C05] border border-[#3B280E] px-1.5 py-0.5 text-[#FF453A]"
                />
              </label>
            </div>
          </div>

          {/* Closed Replay Trade Log */}
          <div className="bg-[#080808] border border-[#261D10] p-3">
            <div className="flex items-center justify-between border-b border-[#1E170C] pb-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#FF9900]" />
                <h3 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                  REPLAY LOG ({trades.length})
                </h3>
              </div>
              <span className="text-[10px] text-[#8C734B]">
                WR{' '}
                {trades.length
                  ? `${((trades.filter((t) => t.pnl > 0).length / trades.length) * 100).toFixed(0)}%`
                  : '--'}
              </span>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1.5">
              {trades.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 border border-[#1E170C] bg-[#0B0905] px-2 py-1.5 text-[10px]"
                >
                  <div>
                    <div className="font-bold">
                      <span className={t.side === 'LONG' ? 'text-[#00D26A]' : 'text-[#FF453A]'}>
                        {t.side} {t.qty}
                      </span>{' '}
                      <span className="text-[#FFD000]">{t.symbol}</span>{' '}
                      <span className="text-[#8C734B]">({t.reason})</span>
                    </div>
                    <div className="text-[9px] text-[#8C734B]">
                      {t.entryPrice.toFixed(precision)} → {t.exitPrice.toFixed(precision)} · {t.rMultiple}R
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-bold ${t.pnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {t.pnl >= 0 ? '+' : '-'}${Math.abs(t.pnl).toFixed(0)}
                    </span>
                    <button
                      type="button"
                      disabled={t.logged}
                      onClick={() => handleLogTrade(t)}
                      className="px-1.5 py-0.5 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] disabled:opacity-40 text-[#38BDF8] text-[9px] cursor-pointer"
                    >
                      {t.logged ? 'LOGGED' : 'LOG'}
                    </button>
                  </div>
                </div>
              ))}
              {trades.length === 0 && (
                <div className="py-4 text-center text-[#7D6644] text-[10px]">
                  Press Play or Step Forward, then Buy/Sell to practice execution.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
