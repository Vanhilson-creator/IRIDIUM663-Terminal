import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Camera,
  ChevronRight,
  Columns2,
  Crosshair,
  Eye,
  EyeOff,
  GitCommitHorizontal,
  Layers,
  Magnet,
  Maximize2,
  Minimize2,
  Minus,
  MoveHorizontal,
  Plus,
  RotateCcw,
  Ruler,
  Settings,
  SlidersHorizontal,
  Square,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
} from 'lucide-react';
import type { OHLCVBar, TradeRecord } from '../types/quant';
import { calcEMA, calcSMA, calcRollingStd } from '../engine/quantEngine';
import {
  DRAW_COLORS,
  calcHeikinAshi,
  calcMACD,
  calcRSI,
  computeAutoPivotLevels,
  computeFloorPivots,
  dashArrayForStyle,
  getPipSize,
  getPriceDecimals,
  isLightHex,
  loadChartSettings,
  loadDrawings,
  saveChartSettings,
  saveDrawings,
  type ChartDrawing,
  type ChartSettings,
  type ChartType,
  type DragHandle,
  type DrawAnchor,
  type DrawTool,
} from './chartDrawings';
import { ChartSettingsPopover } from './ChartSettingsPopover';
import { DrawingInspectorBar, ObjectTreeDrawer } from './DrawingInspector';
import { ChartDrawingsLayer } from './ChartDrawingsLayer';

export interface CandlestickChartProps {
  bars: OHLCVBar[];
  symbol: string;
  showEma?: boolean;
  showBollinger?: boolean;
  showVwap?: boolean;
  showPdhPdl?: boolean;
  showOrb?: boolean;
  showVolProfile?: boolean;
  enableRuler?: boolean;
  onClearRuler?: () => void;
  savedLevels?: number[];
  positionBracket?: {
    side: 'LONG' | 'SHORT';
    qty: number;
    entry: number;
    stopLoss?: number;
    takeProfit?: number;
    unrealizedPnl: number;
  } | null;
  fastPeriod?: number;
  slowPeriod?: number;
  trades?: TradeRecord[];
  height?: number;
}

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  bars,
  symbol,
  showEma = true,
  showBollinger = false,
  showVwap = false,
  showPdhPdl = false,
  showOrb = false,
  showVolProfile = false,
  enableRuler = false,
  savedLevels = [],
  positionBracket = null,
  fastPeriod = 12,
  slowPeriod = 34,
  trades = [],
  height = 360,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 940, h: height });

  // Persisted Chart Appearance & Settings
  const [settings, setSettings] = useState<ChartSettings>(() => loadChartSettings());
  const [showSettings, setShowSettings] = useState(false);
  const [showObjects, setShowObjects] = useState(false);

  useEffect(() => {
    saveChartSettings(settings);
  }, [settings]);

  // Real-time UTC clock for Bloomberg header
  const [utcNow, setUtcNow] = useState<string>(() => new Date().toISOString().slice(11, 19));
  useEffect(() => {
    const id = setInterval(() => setUtcNow(new Date().toISOString().slice(11, 19)), 1000);
    return () => clearInterval(id);
  }, []);

  // Viewport
  const [visibleCount, setVisibleCount] = useState<number>(110);
  const [rightOffset, setRightOffset] = useState<number>(-10);
  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [chartType, setChartType] = useState<ChartType>('CANDLE');
  const [logScale, setLogScale] = useState<boolean>(false);
  const [autoScale, setAutoScale] = useState<boolean>(true);
  const [manualSpanFactor, setManualSpanFactor] = useState<number>(1);
  const [manualPriceShift, setManualPriceShift] = useState<number>(0);

  // Indicators
  const [localEma, setLocalEma] = useState<boolean>(showEma);
  const [localSma, setLocalSma] = useState<boolean>(false);
  const [localBb, setLocalBb] = useState<boolean>(showBollinger);
  const [localVwap, setLocalVwap] = useState<boolean>(showVwap);
  const [localVp, setLocalVp] = useState<boolean>(showVolProfile);
  const [localSr, setLocalSr] = useState<boolean>(false);
  const [localPivots, setLocalPivots] = useState<boolean>(false);
  const [localRsi, setLocalRsi] = useState<boolean>(false);
  const [localMacd, setLocalMacd] = useState<boolean>(false);

  useEffect(() => setLocalEma(showEma), [showEma]);
  useEffect(() => setLocalBb(showBollinger), [showBollinger]);
  useEffect(() => setLocalVwap(showVwap), [showVwap]);
  useEffect(() => setLocalVp(showVolProfile), [showVolProfile]);

  // Drawing suite state
  const [activeTool, setActiveTool] = useState<DrawTool>(enableRuler ? 'LONG' : 'CURSOR');
  const [activeColor, setActiveColor] = useState<string>('#FF9900');
  const [showColorMenu, setShowColorMenu] = useState<boolean>(false);
  const [magnetEnabled, setMagnetEnabled] = useState<boolean>(true);
  const [hideDrawings, setHideDrawings] = useState<boolean>(false);
  const [showToolsRail, setShowToolsRail] = useState<boolean>(true);
  const [drawings, setDrawings] = useState<ChartDrawing[]>(() => loadDrawings(symbol));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingAnchor, setPendingAnchor] = useState<DrawAnchor | null>(null);
  const [textDraft, setTextDraft] = useState<{ anchor: DrawAnchor; x: number; y: number; value: string } | null>(null);

  // Tick flash
  const prevCloseRef = useRef<number | null>(null);
  const [tickPulse, setTickPulse] = useState<'UP' | 'DOWN' | null>(null);

  // Pointer / crosshair
  const [hoverGlobalIdx, setHoverGlobalIdx] = useState<number | null>(null);
  const [hoverRelX, setHoverRelX] = useState<number | null>(null);
  const [hoverRelY, setHoverRelY] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragRef = useRef<{
    mode: 'PAN' | 'YSCALE' | 'HANDLE';
    handle?: DragHandle;
    startX: number;
    startY: number;
    startOffset: number;
    startSpanFactor: number;
    startPriceShift: number;
    startDrawing?: ChartDrawing;
  } | null>(null);

  useEffect(() => {
    if (enableRuler) setActiveTool('LONG');
    else if (activeTool === 'LONG' || activeTool === 'SHORT') setActiveTool('CURSOR');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enableRuler]);

  useEffect(() => {
    setDrawings(loadDrawings(symbol));
    setSelectedId(null);
    setPendingAnchor(null);
    setTextDraft(null);
    setRightOffset(-10);
    setVisibleCount((prev) => Math.max(40, Math.min(Math.max(40, bars.length), prev)));
    setAutoScale(true);
    setManualSpanFactor(1);
    setManualPriceShift(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  useEffect(() => {
    saveDrawings(symbol, drawings);
  }, [symbol, drawings]);

  const latestClose = bars[bars.length - 1]?.close ?? null;
  useEffect(() => {
    if (latestClose === null) return;
    if (prevCloseRef.current !== null && latestClose !== prevCloseRef.current) {
      setTickPulse(latestClose > prevCloseRef.current ? 'UP' : 'DOWN');
      const timer = setTimeout(() => setTickPulse(null), 500);
      prevCloseRef.current = latestClose;
      return () => clearTimeout(timer);
    }
    prevCloseRef.current = latestClose;
  }, [latestClose]);

  const minBars = 20;
  const maxBars = Math.max(minBars, bars.length);
  const effCount = Math.max(minBars, Math.min(maxBars, visibleCount));
  const minRightOffset = -Math.round(Math.min(60, effCount * 0.45));
  const maxRightOffset = Math.max(0, bars.length - 10);
  const effRightOffset = Math.max(minRightOffset, Math.min(maxRightOffset, rightOffset));

  // Extra height when RSI / MACD sub-panes enabled
  const subPaneCount = (localRsi ? 1 : 0) + (localMacd ? 1 : 0);
  const extraSubH = subPaneCount * 68;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 120) {
        const nextH = isMaximized
          ? Math.max(460, window.innerHeight - 104)
          : Math.max(280, height + extraSubH);
        setBoxSize({ w: Math.floor(rect.width), h: nextH });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [height, isMaximized, showToolsRail, showObjects, extraSubH]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'h') { e.preventDefault(); setActiveTool('HLINE'); return; }
        if (k === 't') { e.preventDefault(); setActiveTool('TREND'); return; }
        if (k === 'f') { e.preventDefault(); setActiveTool('FIB'); return; }
        if (k === 'l') { e.preventDefault(); setActiveTool('LONG'); return; }
        if (k === 's') { e.preventDefault(); setActiveTool('SHORT'); return; }
      }

      if (e.key === 'Escape') {
        if (showSettings) { setShowSettings(false); return; }
        if (textDraft) { setTextDraft(null); return; }
        if (pendingAnchor) { setPendingAnchor(null); return; }
        if (isMaximized) { setIsMaximized(false); return; }
        if (activeTool !== 'CURSOR') { setActiveTool('CURSOR'); return; }
        if (selectedId) setSelectedId(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        setDrawings((prev) => prev.filter((d) => d.id !== selectedId));
        setSelectedId(null);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && isMaximized) {
        setDrawings((prev) => prev.slice(0, -1));
      } else if (isMaximized) {
        if (e.key === 'ArrowLeft') setRightOffset((o) => Math.min(maxRightOffset, o + Math.max(2, Math.round(effCount * 0.08))));
        else if (e.key === 'ArrowRight') setRightOffset((o) => Math.max(minRightOffset, o - Math.max(2, Math.round(effCount * 0.08))));
        else if (e.key === '+' || e.key === '=') setVisibleCount((c) => Math.max(minBars, Math.round(c * 0.85)));
        else if (e.key === '-' || e.key === '_') setVisibleCount((c) => Math.min(maxBars, Math.round(c * 1.18)));
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [showSettings, textDraft, pendingAnchor, isMaximized, activeTool, selectedId, effCount, maxRightOffset, minRightOffset, maxBars]);

  // Display bars (Heikin-Ashi transforms candles visually while indicators stay on real prices)
  const displayBars = useMemo(
    () => (chartType === 'HEIKIN' ? calcHeikinAshi(bars) : bars),
    [bars, chartType]
  );

  // Full-series indicators
  const fullIndicators = useMemo(() => {
    const closes = bars.map((b) => b.close);
    const fastEma = calcEMA(closes, fastPeriod);
    const slowEma = calcEMA(closes, slowPeriod);
    const sma50 = calcSMA(closes, 50);
    const sma200 = calcSMA(closes, 200);
    const mid = calcSMA(closes, 20);
    const std = calcRollingStd(closes, 20);
    const bbUpper = mid.map((m, i) => (m !== undefined && std[i] !== undefined ? m + 2 * std[i]! : undefined));
    const bbLower = mid.map((m, i) => (m !== undefined && std[i] !== undefined ? m - 2 * std[i]! : undefined));
    const rsi = calcRSI(closes, 14);
    const macd = calcMACD(closes, 12, 26, 9);
    const floorPivots = computeFloorPivots(bars);

    const vwap: (number | undefined)[] = [];
    const sessionStarts: number[] = [];
    let cumPv = 0;
    let cumV = 0;
    let prevDay = '';
    const dayBounds = new Map<string, { high: number; low: number; startIdx: number; endIdx: number }>();

    bars.forEach((b, i) => {
      const dayKey = b.date.slice(0, 10);
      const isIntraday = b.date.length > 10;
      if (isIntraday && dayKey !== prevDay) {
        if (i > 0) sessionStarts.push(i);
        cumPv = 0;
        cumV = 0;
        prevDay = dayKey;
      }
      const tp = (b.high + b.low + b.close) / 3;
      const vol = Math.max(1, b.volume);
      cumPv += tp * vol;
      cumV += vol;
      vwap.push(cumV > 0 ? cumPv / cumV : b.close);

      const rec = dayBounds.get(dayKey);
      if (!rec) dayBounds.set(dayKey, { high: b.high, low: b.low, startIdx: i, endIdx: i });
      else {
        rec.high = Math.max(rec.high, b.high);
        rec.low = Math.min(rec.low, b.low);
        rec.endIdx = i;
      }
    });

    const dayKeys = Array.from(dayBounds.keys());
    let pdh: number | null = null;
    let pdl: number | null = null;
    if (dayKeys.length >= 2) {
      const prev = dayBounds.get(dayKeys[dayKeys.length - 2]);
      if (prev) { pdh = prev.high; pdl = prev.low; }
    } else if (bars.length >= 20) {
      const priorSlice = bars.slice(-40, -10);
      pdh = Math.max(...priorSlice.map((b) => b.high));
      pdl = Math.min(...priorSlice.map((b) => b.low));
    }

    let orbHigh: number | null = null;
    let orbLow: number | null = null;
    let orbStartIdx = 0;
    if (dayKeys.length >= 1 && bars[0]?.date.length > 10) {
      const lastDay = dayBounds.get(dayKeys[dayKeys.length - 1]);
      if (lastDay) {
        orbStartIdx = lastDay.startIdx;
        const orbBars = bars.slice(lastDay.startIdx, Math.min(lastDay.endIdx + 1, lastDay.startIdx + 2));
        if (orbBars.length > 0) {
          orbHigh = Math.max(...orbBars.map((b) => b.high));
          orbLow = Math.min(...orbBars.map((b) => b.low));
        }
      }
    } else if (bars.length >= 12) {
      orbStartIdx = Math.max(0, bars.length - 24);
      const orbBars = bars.slice(orbStartIdx, orbStartIdx + 3);
      orbHigh = Math.max(...orbBars.map((b) => b.high));
      orbLow = Math.min(...orbBars.map((b) => b.low));
    }

    return {
      fastEma,
      slowEma,
      sma50,
      sma200,
      bbUpper,
      bbLower,
      vwap,
      rsi,
      macd,
      floorPivots,
      sessionStarts,
      pdh,
      pdl,
      orbHigh,
      orbLow,
      orbStartIdx,
    };
  }, [bars, fastPeriod, slowPeriod]);

  // Visible window
  const viewEndExcl = bars.length - effRightOffset;
  const viewStart = viewEndExcl - effCount;
  const clampedStart = Math.max(0, Math.floor(viewStart));
  const clampedEnd = Math.min(bars.length, Math.ceil(viewEndExcl));
  const pctAnchorClose = bars[clampedStart]?.close ?? bars[0]?.close ?? 1;

  const autoSrLevels = useMemo(
    () => (localSr ? computeAutoPivotLevels(bars, clampedStart, clampedEnd) : []),
    [localSr, bars, clampedStart, clampedEnd]
  );

  // Price bounds + visible H/L markers
  const { minP, maxP, maxVol, vpBuckets, pocPrice, lastBar, visHigh, visLow } = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    let mv = 1;
    let vh: { idx: number; price: number } | null = null;
    let vl: { idx: number; price: number } | null = null;

    for (let i = clampedStart; i < clampedEnd; i++) {
      const b = displayBars[i];
      if (!b) continue;
      if (!vh || b.high > vh.price) vh = { idx: i, price: b.high };
      if (!vl || b.low < vl.price) vl = { idx: i, price: b.low };
      mn = Math.min(mn, b.low);
      mx = Math.max(mx, b.high);
      if (localBb) {
        const up = fullIndicators.bbUpper[i];
        const lo = fullIndicators.bbLower[i];
        if (up !== undefined) mx = Math.max(mx, up);
        if (lo !== undefined) mn = Math.min(mn, lo);
      }
      mv = Math.max(mv, b.volume);
    }

    if (showPdhPdl && fullIndicators.pdh !== null && fullIndicators.pdl !== null) {
      mn = Math.min(mn, fullIndicators.pdl);
      mx = Math.max(mx, fullIndicators.pdh);
    }
    if (showOrb && fullIndicators.orbHigh !== null && fullIndicators.orbLow !== null) {
      mn = Math.min(mn, fullIndicators.orbLow);
      mx = Math.max(mx, fullIndicators.orbHigh);
    }
    if (positionBracket) {
      mn = Math.min(mn, positionBracket.entry);
      mx = Math.max(mx, positionBracket.entry);
      if (positionBracket.stopLoss) { mn = Math.min(mn, positionBracket.stopLoss); mx = Math.max(mx, positionBracket.stopLoss); }
      if (positionBracket.takeProfit) { mn = Math.min(mn, positionBracket.takeProfit); mx = Math.max(mx, positionBracket.takeProfit); }
    }

    if (!Number.isFinite(mn) || !Number.isFinite(mx)) { mn = 0; mx = 100; }
    if (logScale) { mn = Math.max(1e-6, mn); mx = Math.max(mn * 1.001, mx); }

    const baseSpan = Math.max(1e-6, mx - mn);
    const pad = baseSpan * 0.1;
    let minPrice = logScale ? Math.max(1e-6, mn * 0.985) : mn - pad;
    let maxPrice = logScale ? mx * 1.015 : mx + pad;

    if (!autoScale) {
      const mid = (minPrice + maxPrice) / 2;
      const half = ((maxPrice - minPrice) / 2) * manualSpanFactor;
      const shift = manualPriceShift * (maxPrice - minPrice);
      minPrice = logScale ? Math.max(1e-6, mid - half + shift) : mid - half + shift;
      maxPrice = mid + half + shift;
      if (maxPrice <= minPrice) maxPrice = minPrice + 1e-4;
    }

    const binCount = 24;
    const span = Math.max(1e-6, maxPrice - minPrice);
    const buckets = Array.from({ length: binCount }, (_, i) => {
      const pl = minPrice + (i / binCount) * span;
      const ph = minPrice + ((i + 1) / binCount) * span;
      return { priceLow: pl, priceHigh: ph, priceMid: (pl + ph) / 2, vol: 0 };
    });
    for (let i = clampedStart; i < clampedEnd; i++) {
      const b = bars[i];
      if (!b) continue;
      const idx = Math.max(0, Math.min(binCount - 1, Math.floor(((b.close - minPrice) / span) * binCount)));
      buckets[idx].vol += b.volume;
    }
    const maxBucketVol = Math.max(1, ...buckets.map((bk) => bk.vol));
    const pocBucket = buckets.reduce((best, cur) => (cur.vol > best.vol ? cur : best), buckets[0]);

    return {
      minP: minPrice,
      maxP: maxPrice,
      maxVol: mv,
      vpBuckets: buckets.map((bk) => ({ ...bk, pct: bk.vol / maxBucketVol })),
      pocPrice: pocBucket?.priceMid ?? null,
      lastBar: bars[bars.length - 1] ?? null,
      visHigh: vh,
      visLow: vl,
    };
  }, [bars, displayBars, clampedStart, clampedEnd, fullIndicators, localBb, showPdhPdl, showOrb, positionBracket, logScale, autoScale, manualSpanFactor, manualPriceShift]);

  const decimals = useMemo(() => getPriceDecimals(symbol, lastBar?.close ?? 100), [symbol, lastBar]);
  const pipSize = useMemo(() => getPipSize(symbol), [symbol]);
  const formatPx = useCallback((p: number) => p.toFixed(decimals), [decimals]);
  const formatAxisPx = useCallback(
    (p: number) => {
      if (settings.percentScale && pctAnchorClose > 0) {
        const pct = ((p - pctAnchorClose) / pctAnchorClose) * 100;
        return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      }
      return p.toFixed(decimals);
    },
    [settings.percentScale, pctAnchorClose, decimals]
  );

  // Layout geometry (dynamic volume + RSI + MACD panes)
  const w = Math.max(360, boxSize.w);
  const h = Math.max(280, boxSize.h);
  const padLeft = 8;
  const padRight = decimals >= 4 || settings.percentScale ? 84 : 76;
  const padTop = 14;
  const xAxisH = 20;
  const xAxisY = h - xAxisH;
  const volH = settings.showVolume ? 32 : 0;
  const rsiH = localRsi ? 62 : 0;
  const macdH = localMacd ? 62 : 0;
  const subTotalH = (volH ? volH + 8 : 0) + (rsiH ? rsiH + 8 : 0) + (macdH ? macdH + 8 : 0);
  const plotH = Math.max(96, xAxisY - padTop - subTotalH - 4);
  const plotW = Math.max(100, w - padLeft - padRight);
  const volTop = padTop + plotH + 8;
  const rsiTop = volTop + (volH ? volH + 8 : 0);
  const macdTop = rsiTop + (rsiH ? rsiH + 8 : 0);

  const yOf = useCallback(
    (price: number) => {
      if (logScale) {
        const lMin = Math.log(Math.max(1e-6, minP));
        const lMax = Math.log(Math.max(1e-5, maxP));
        const lp = Math.log(Math.max(1e-6, price));
        return padTop + ((lMax - lp) / Math.max(1e-6, lMax - lMin)) * plotH;
      }
      return padTop + ((maxP - price) / Math.max(1e-6, maxP - minP)) * plotH;
    },
    [logScale, minP, maxP, padTop, plotH]
  );

  const priceOfY = useCallback(
    (y: number) => {
      const frac = (y - padTop) / Math.max(1, plotH);
      if (logScale) {
        const lMin = Math.log(Math.max(1e-6, minP));
        const lMax = Math.log(Math.max(1e-5, maxP));
        return Math.exp(lMax - frac * (lMax - lMin));
      }
      return maxP - frac * (maxP - minP);
    },
    [logScale, minP, maxP, padTop, plotH]
  );

  const xOfGlobal = useCallback(
    (globalIdx: number) => padLeft + ((globalIdx - viewStart + 0.5) / Math.max(1, effCount)) * plotW,
    [padLeft, viewStart, effCount, plotW]
  );

  const globalIdxOfX = useCallback(
    (relX: number) => viewStart + ((relX - padLeft) / Math.max(1, plotW)) * effCount - 0.5,
    [viewStart, padLeft, plotW, effCount]
  );

  const barStepPx = plotW / Math.max(1, effCount);
  const candleW = Math.max(1.5, Math.min(22, barStepPx * 0.66));

  const buildLinePath = (arr: (number | undefined)[], yFn: (v: number) => number = yOf) => {
    let d = '';
    const start = Math.max(0, clampedStart - 1);
    const end = Math.min(bars.length, clampedEnd + 1);
    for (let i = start; i < end; i++) {
      const val = arr[i];
      if (val === undefined) continue;
      d += `${d === '' ? 'M' : 'L'} ${xOfGlobal(i).toFixed(1)} ${yFn(val).toFixed(1)} `;
    }
    return d;
  };

  const buildBandFill = () => {
    const start = Math.max(0, clampedStart - 1);
    const end = Math.min(bars.length, clampedEnd + 1);
    const upper: string[] = [];
    const lower: string[] = [];
    for (let i = start; i < end; i++) {
      const u = fullIndicators.bbUpper[i];
      const l = fullIndicators.bbLower[i];
      if (u === undefined || l === undefined) continue;
      const x = xOfGlobal(i).toFixed(1);
      upper.push(`${x},${yOf(u).toFixed(1)}`);
      lower.unshift(`${x},${yOf(l).toFixed(1)}`);
    }
    if (upper.length < 2) return '';
    return `M ${upper.join(' L ')} L ${lower.join(' L ')} Z`;
  };

  const makeAnchor = (relX: number, relY: number, allowFuture = false): DrawAnchor => {
    const rawIdx = globalIdxOfX(relX);
    const snappedIdx = allowFuture
      ? Math.max(0, Math.round(rawIdx))
      : Math.max(0, Math.min(bars.length - 1, Math.round(rawIdx)));
    let price = priceOfY(relY);
    if (magnetEnabled && bars[snappedIdx]) {
      const b = bars[snappedIdx];
      const cands = [b.open, b.high, b.low, b.close];
      let best = cands[0];
      let bestDist = Infinity;
      for (const c of cands) {
        const dist = Math.abs(yOf(c) - relY);
        if (dist < bestDist) { bestDist = dist; best = c; }
      }
      if (bestDist <= 20) price = best;
    }
    return { idx: snappedIdx, price, time: bars[snappedIdx]?.timestamp };
  };

  const resolveIdx = (idx: number, time?: number) => {
    if (time) {
      const found = bars.findIndex((b) => b.timestamp === time);
      if (found >= 0) return found;
    }
    return idx;
  };

  // Wheel zoom + horizontal trackpad pan
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15 && Math.abs(e.deltaX) > 2) {
        const barsDelta = (e.deltaX / Math.max(4, barStepPx)) * 0.9;
        setRightOffset((prev) => Math.max(minRightOffset, Math.min(maxRightOffset, prev - barsDelta)));
        return;
      }
      const rect = svg.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const fracFromRight = Math.max(0, Math.min(1, 1 - (relX - padLeft) / Math.max(1, plotW)));
      const zoomFactor = e.deltaY < 0 ? 0.86 : 1.16;
      setVisibleCount((prevCount) => {
        const nextCount = Math.max(minBars, Math.min(maxBars, Math.round(prevCount * zoomFactor)));
        const deltaCount = nextCount - prevCount;
        setRightOffset((prevOff) =>
          Math.max(minRightOffset, Math.min(maxRightOffset, prevOff - deltaCount * fracFromRight))
        );
        return nextCount;
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [barStepPx, maxBars, maxRightOffset, minRightOffset, padLeft, plotW]);

  const tradeDateMap = useMemo(() => {
    const m = new Map<string, TradeRecord[]>();
    for (const t of trades) {
      const list = m.get(t.entryDate) ?? [];
      list.push(t);
      m.set(t.entryDate, list);
    }
    return m;
  }, [trades]);

  const xTicks = useMemo(() => {
    const targetTicks = Math.max(4, Math.min(9, Math.floor(plotW / 115)));
    const step = Math.max(1, Math.round(effCount / targetTicks));
    const list: { idx: number; label: string }[] = [];
    const startTick = Math.max(0, Math.ceil(clampedStart / step) * step);
    for (let i = startTick; i < clampedEnd; i += step) {
      const b = bars[i];
      if (!b) continue;
      list.push({ idx: i, label: b.date.length > 10 ? b.date.slice(5, 16) : b.date.slice(0, 10) });
    }
    return list;
  }, [bars, clampedStart, clampedEnd, effCount, plotW]);

  const gridLevels = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const activeBar = hoverGlobalIdx !== null && bars[hoverGlobalIdx] ? bars[hoverGlobalIdx] : lastBar;
  const activeIdx = hoverGlobalIdx !== null && bars[hoverGlobalIdx] ? hoverGlobalIdx : bars.length - 1;
  const prevBar = activeIdx > 0 ? bars[activeIdx - 1] : null;
  const barChange = activeBar && prevBar ? activeBar.close - prevBar.close : 0;
  const barChangePct = activeBar && prevBar && prevBar.close > 0 ? (barChange / prevBar.close) * 100 : 0;
  const lastIsUp = lastBar ? lastBar.close >= lastBar.open : true;
  const isScrolledBack = effRightOffset > 1;
  const isLightBg = isLightHex(settings.bgColor);

  const selectedDrawing = useMemo(
    () => (selectedId ? drawings.find((d) => d.id === selectedId) ?? null : null),
    [selectedId, drawings]
  );

  const updateDrawing = (id: string, patch: Partial<ChartDrawing>) => {
    setDrawings((prev) =>
      prev.map((d) => (d.id === id ? ({ ...d, ...patch } as ChartDrawing) : d))
    );
  };

  const duplicateDrawing = (id: string) => {
    const src = drawings.find((d) => d.id === id);
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src)) as ChartDrawing;
    const shiftPx = (maxP - minP) * 0.04;
    copy.id = `dup-${Date.now()}`;
    copy.locked = false;
    if (copy.kind === 'HLINE') copy.price += shiftPx;
    else if (copy.kind === 'VLINE') copy.idx += 4;
    else if (copy.kind === 'TEXT') copy.anchor.price += shiftPx;
    else if (copy.kind === 'POSITION') {
      copy.entryIdx += 4;
      copy.endIdx += 4;
      copy.entryPrice += shiftPx;
      copy.targetPrice += shiftPx;
      copy.stopPrice += shiftPx;
    } else {
      copy.a.price += shiftPx;
      copy.b.price += shiftPx;
    }
    setDrawings((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  };

  const deleteDrawing = (id: string) => {
    setDrawings((prev) => prev.filter((d) => d.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const startHandleDrag = (e: React.PointerEvent, drawing: ChartDrawing, part: DragHandle['part']) => {
    e.stopPropagation();
    if (drawing.locked) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    setSelectedId(drawing.id);
    setIsDragging(true);
    dragRef.current = {
      mode: 'HANDLE',
      handle: { drawingId: drawing.id, part },
      startX: e.clientX,
      startY: e.clientY,
      startOffset: effRightOffset,
      startSpanFactor: manualSpanFactor,
      startPriceShift: manualPriceShift,
      startDrawing: JSON.parse(JSON.stringify(drawing)) as ChartDrawing,
    };
  };

  const previewDrawing: ChartDrawing | null = useMemo(() => {
    if (!pendingAnchor || hoverRelX === null || hoverRelY === null) return null;
    const rawIdx = Math.max(0, Math.round(globalIdxOfX(hoverRelX)));
    const price = priceOfY(hoverRelY);
    const b: DrawAnchor = { idx: rawIdx, price, time: bars[rawIdx]?.timestamp };
    if (activeTool === 'TREND') return { id: '__prev', kind: 'TREND', a: pendingAnchor, b, color: activeColor };
    if (activeTool === 'RAY') return { id: '__prev', kind: 'RAY', a: pendingAnchor, b, color: activeColor };
    if (activeTool === 'RECT') return { id: '__prev', kind: 'RECT', a: pendingAnchor, b, color: activeColor };
    if (activeTool === 'CHANNEL') return { id: '__prev', kind: 'CHANNEL', a: pendingAnchor, b, heightPrice: (maxP - minP) * 0.1, color: activeColor };
    if (activeTool === 'FIB') return { id: '__prev', kind: 'FIB', a: pendingAnchor, b };
    if (activeTool === 'MEASURE') return { id: '__prev', kind: 'MEASURE', a: pendingAnchor, b };
    return null;
  }, [pendingAnchor, hoverRelX, hoverRelY, activeTool, activeColor, bars, globalIdxOfX, priceOfY, maxP, minP]);

  const allDrawings = hideDrawings ? [] : previewDrawing ? [...drawings, previewDrawing] : drawings;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    setShowColorMenu(false);
    const rect = svgRef.current.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;

    if (relX >= w - padRight) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setAutoScale(false);
      setIsDragging(true);
      dragRef.current = {
        mode: 'YSCALE',
        startX: e.clientX,
        startY: e.clientY,
        startOffset: effRightOffset,
        startSpanFactor: manualSpanFactor,
        startPriceShift: manualPriceShift,
      };
      return;
    }

    if (activeTool !== 'CURSOR') {
      if (relY < padTop || relY > padTop + plotH) return;
      const anchor = makeAnchor(relX, relY, true);

      if (activeTool === 'HLINE') {
        const id = `hl-${Date.now()}`;
        setDrawings((prev) => [...prev, { id, kind: 'HLINE', price: anchor.price, color: activeColor }]);
        setSelectedId(id);
        setActiveTool('CURSOR');
        return;
      }
      if (activeTool === 'VLINE') {
        const id = `vl-${Date.now()}`;
        setDrawings((prev) => [...prev, { id, kind: 'VLINE', idx: anchor.idx, time: anchor.time, color: activeColor }]);
        setSelectedId(id);
        setActiveTool('CURSOR');
        return;
      }
      if (activeTool === 'TEXT') {
        setTextDraft({ anchor, x: Math.min(w - 220, Math.max(12, relX)), y: Math.min(h - 90, Math.max(16, relY)), value: '' });
        return;
      }
      if (activeTool === 'LONG' || activeTool === 'SHORT') {
        const span = Math.max(1e-5, maxP - minP);
        const riskDist = span * 0.1;
        const rewardDist = riskDist * 2.0;
        const isLong = activeTool === 'LONG';
        const id = `pos-${Date.now()}`;
        const widthBars = Math.max(12, Math.round(effCount * 0.22));
        setDrawings((prev) => [
          ...prev,
          {
            id,
            kind: 'POSITION',
            side: activeTool,
            entryIdx: anchor.idx,
            entryTime: anchor.time,
            endIdx: anchor.idx + widthBars,
            entryPrice: anchor.price,
            targetPrice: isLong ? anchor.price + rewardDist : Math.max(1e-6, anchor.price - rewardDist),
            stopPrice: isLong ? Math.max(1e-6, anchor.price - riskDist) : anchor.price + riskDist,
            accountSize: 100000,
            riskPct: 1,
          },
        ]);
        setSelectedId(id);
        setActiveTool('CURSOR');
        return;
      }

      if (!pendingAnchor) {
        setPendingAnchor(anchor);
      } else {
        const id = `dw-${Date.now()}`;
        if (activeTool === 'TREND') setDrawings((prev) => [...prev, { id, kind: 'TREND', a: pendingAnchor, b: anchor, color: activeColor }]);
        else if (activeTool === 'RAY') setDrawings((prev) => [...prev, { id, kind: 'RAY', a: pendingAnchor, b: anchor, color: activeColor }]);
        else if (activeTool === 'RECT') setDrawings((prev) => [...prev, { id, kind: 'RECT', a: pendingAnchor, b: anchor, color: activeColor }]);
        else if (activeTool === 'CHANNEL') setDrawings((prev) => [...prev, { id, kind: 'CHANNEL', a: pendingAnchor, b: anchor, heightPrice: (maxP - minP) * 0.11, color: activeColor }]);
        else if (activeTool === 'FIB') setDrawings((prev) => [...prev, { id, kind: 'FIB', a: pendingAnchor, b: anchor }]);
        else if (activeTool === 'MEASURE') setDrawings((prev) => [...prev, { id, kind: 'MEASURE', a: pendingAnchor, b: anchor }]);
        setPendingAnchor(null);
        setSelectedId(id);
        if (activeTool !== 'MEASURE') setActiveTool('CURSOR');
      }
      return;
    }

    setSelectedId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      mode: 'PAN',
      startX: e.clientX,
      startY: e.clientY,
      startOffset: effRightOffset,
      startSpanFactor: manualSpanFactor,
      startPriceShift: manualPriceShift,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    setHoverRelX(relX);
    setHoverRelY(relY);

    const drag = dragRef.current;
    if (drag) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (drag.mode === 'PAN') {
        const barsDelta = dx / Math.max(2, barStepPx);
        setRightOffset(Math.max(minRightOffset, Math.min(maxRightOffset, drag.startOffset + barsDelta)));
        if (!autoScale && Math.abs(dy) > 1) setManualPriceShift(drag.startPriceShift + dy / Math.max(80, plotH));
        return;
      }
      if (drag.mode === 'YSCALE') {
        setManualSpanFactor(Math.max(0.2, Math.min(6, drag.startSpanFactor * Math.exp(dy * 0.008))));
        return;
      }
      if (drag.mode === 'HANDLE' && drag.handle && drag.startDrawing) {
        const { drawingId, part } = drag.handle;
        const curPrice = priceOfY(Math.max(padTop, Math.min(padTop + plotH, relY)));
        const curIdx = Math.max(0, Math.round(globalIdxOfX(relX)));
        const sd = drag.startDrawing;
        const dPrice = curPrice - priceOfY(drag.startY - rect.top);
        const dBars = Math.round(dx / Math.max(2, barStepPx));

        setDrawings((prev) =>
          prev.map((d) => {
            if (d.id !== drawingId || d.locked) return d;
            if (d.kind === 'HLINE' && sd.kind === 'HLINE') return { ...d, price: curPrice };
            if (d.kind === 'VLINE' && sd.kind === 'VLINE') return { ...d, idx: curIdx, time: bars[curIdx]?.timestamp };
            if (d.kind === 'TEXT' && sd.kind === 'TEXT') return { ...d, anchor: { idx: curIdx, price: curPrice, time: bars[curIdx]?.timestamp } };
            if ((d.kind === 'TREND' || d.kind === 'RAY' || d.kind === 'RECT' || d.kind === 'FIB' || d.kind === 'MEASURE') && d.kind === sd.kind) {
              if (part === 'A') return { ...d, a: { idx: curIdx, price: curPrice, time: bars[curIdx]?.timestamp } };
              if (part === 'B') return { ...d, b: { idx: curIdx, price: curPrice, time: bars[curIdx]?.timestamp } };
            }
            if (d.kind === 'CHANNEL' && sd.kind === 'CHANNEL') {
              if (part === 'A') return { ...d, a: { idx: curIdx, price: curPrice, time: bars[curIdx]?.timestamp } };
              if (part === 'B') return { ...d, b: { idx: curIdx, price: curPrice, time: bars[curIdx]?.timestamp } };
              if (part === 'CH_HEIGHT') return { ...d, heightPrice: curPrice - sd.b.price };
            }
            if (d.kind === 'POSITION' && sd.kind === 'POSITION') {
              const isLong = sd.side === 'LONG';
              if (part === 'TARGET') return { ...d, targetPrice: isLong ? Math.max(sd.entryPrice + 1e-6, curPrice) : Math.min(sd.entryPrice - 1e-6, curPrice) };
              if (part === 'STOP') return { ...d, stopPrice: isLong ? Math.min(sd.entryPrice - 1e-6, curPrice) : Math.max(sd.entryPrice + 1e-6, curPrice) };
              if (part === 'END') return { ...d, endIdx: Math.max(d.entryIdx + 4, curIdx) };
              if (part === 'ENTRY') {
                return {
                  ...d,
                  entryIdx: Math.max(0, sd.entryIdx + dBars),
                  entryTime: bars[Math.max(0, sd.entryIdx + dBars)]?.timestamp,
                  endIdx: Math.max(4, sd.endIdx + dBars),
                  entryPrice: Math.max(1e-6, sd.entryPrice + dPrice),
                  targetPrice: Math.max(1e-6, sd.targetPrice + dPrice),
                  stopPrice: Math.max(1e-6, sd.stopPrice + dPrice),
                };
              }
            }
            return d;
          })
        );
        return;
      }
    }

    const idx = Math.round(globalIdxOfX(relX));
    setHoverGlobalIdx(idx >= 0 && idx < bars.length ? idx : null);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      setIsDragging(false);
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left >= w - padRight) {
      setAutoScale(true);
      setManualSpanFactor(1);
      setManualPriceShift(0);
    } else setRightOffset(-10);
  };

  const resetView = () => {
    setVisibleCount(Math.min(maxBars, 110));
    setRightOffset(-10);
    setAutoScale(true);
    setManualSpanFactor(1);
    setManualPriceShift(0);
  };

  const exportChartPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w * 2;
      canvas.height = h * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(2, 2);
        ctx.fillStyle = settings.bgColor;
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const link = document.createElement('a');
        link.download = `IRIDIUM663_${symbol}_${new Date().toISOString().slice(0, 10)}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const applyRailColor = (col: string) => {
    setActiveColor(col);
    setShowColorMenu(false);
    if (selectedId) updateDrawing(selectedId, { color: col } as Partial<ChartDrawing>);
  };

  const clipId = useMemo(
    () => `chart-clip-${symbol.replace(/[^A-Z0-9]/gi, '')}-${isMaximized ? 'max' : 'std'}`,
    [symbol, isMaximized]
  );

  const toolItems: Array<{ id: DrawTool; title: string; accent?: string; icon: React.ReactNode }> = [
    { id: 'CURSOR', title: 'Crosshair / Pan / Select Drawings', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'TREND', title: 'Trendline (Alt+T)', icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: 'RAY', title: 'Trend Ray (extends right)', icon: <MoveHorizontal className="w-3.5 h-3.5" /> },
    { id: 'HLINE', title: 'Horizontal Line (Alt+H)', icon: <Minus className="w-3.5 h-3.5" /> },
    { id: 'VLINE', title: 'Vertical Line', icon: <GitCommitHorizontal className="w-3.5 h-3.5 rotate-90" /> },
    { id: 'RECT', title: 'Supply / Demand Rectangle Zone', icon: <Square className="w-3.5 h-3.5" /> },
    { id: 'CHANNEL', title: 'Parallel Channel', icon: <Columns2 className="w-3.5 h-3.5" /> },
    { id: 'FIB', title: 'Fibonacci Retracement (Alt+F)', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
    { id: 'LONG', title: 'LONG Position R:R Tool (Alt+L)', accent: '#00C853', icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
    { id: 'SHORT', title: 'SHORT Position R:R Tool (Alt+S)', accent: '#FF3B30', icon: <ArrowDownRight className="w-3.5 h-3.5" /> },
    { id: 'MEASURE', title: 'Measure Price / % / Bars / Pips', icon: <Ruler className="w-3.5 h-3.5" /> },
    { id: 'TEXT', title: 'Text Annotation', icon: <Type className="w-3.5 h-3.5" /> },
  ];

  const liveFastEma = fullIndicators.fastEma[activeIdx];
  const liveSlowEma = fullIndicators.slowEma[activeIdx];
  const liveVwap = fullIndicators.vwap[activeIdx];
  const liveRsi = fullIndicators.rsi[activeIdx];
  const liveMacd = fullIndicators.macd.macd[activeIdx];
  const wmScale = settings.watermarkSize === 'XL' ? 0.14 : settings.watermarkSize === 'LG' ? 0.105 : settings.watermarkSize === 'MD' ? 0.08 : 0.055;
  const wmFontPx = Math.max(28, Math.min(108, Math.round(plotW * wmScale)));
  const gridDash = settings.gridStyle === 'DASHED' ? '2 3' : undefined;
  const crossDash = dashArrayForStyle(settings.crosshairStyle);

  const commitTextDraft = () => {
    if (!textDraft) return;
    const cleaned = textDraft.value.trim();
    if (cleaned) {
      const id = `txt-${Date.now()}`;
      setDrawings((prev) => [...prev, { id, kind: 'TEXT', anchor: textDraft.anchor, text: cleaned, color: activeColor, fontSize: 11 }]);
      setSelectedId(id);
    }
    setTextDraft(null);
    setActiveTool('CURSOR');
  };

  return (
    <div
      className={
        isMaximized
          ? 'fixed inset-0 z-50 flex flex-col select-none border border-[#FF9900]/70'
          : 'w-full select-none flex flex-col'
      }
      style={{ backgroundColor: settings.bgColor }}
    >
      {/* Bloomberg Institutional Header & OHLCV Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 border-b border-[#2B313C] bg-[#07090D] font-mono text-[11px] tabular-nums">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="text-[#FF9900] font-bold tracking-wider text-[12px] whitespace-nowrap">{symbol}</span>
          <span className="text-[#64748B]">|</span>
          <span className="text-[#CBD5E1] text-[10px] whitespace-nowrap">{utcNow} UTC</span>
          {activeBar && (
            <>
              <span className="text-[#94A3B8] text-[10.5px] hidden md:inline">{activeBar.date}</span>
              <span className="text-[#94A3B8]">O <span className="text-[#F8FAFC]">{formatPx(activeBar.open)}</span></span>
              <span className="text-[#94A3B8]">H <span style={{ color: settings.bullColor }}>{formatPx(activeBar.high)}</span></span>
              <span className="text-[#94A3B8]">L <span style={{ color: settings.bearColor }}>{formatPx(activeBar.low)}</span></span>
              <span className="text-[#94A3B8]">
                C <span className="font-bold" style={{ color: barChange >= 0 ? settings.bullColor : settings.bearColor }}>{formatPx(activeBar.close)}</span>
              </span>
              <span className="font-bold text-[10.5px]" style={{ color: barChange >= 0 ? settings.bullColor : settings.bearColor }}>
                {barChange >= 0 ? '+' : ''}{formatPx(barChange)} ({barChangePct >= 0 ? '+' : ''}{barChangePct.toFixed(2)}%)
              </span>
              <span className="text-[#94A3B8] hidden xl:inline">
                V <span className="text-[#38BDF8]">{activeBar.volume >= 1_000_000 ? `${(activeBar.volume / 1_000_000).toFixed(2)}M` : `${(activeBar.volume / 1_000).toFixed(1)}K`}</span>
              </span>
            </>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => { setActiveTool((t) => (t === 'LONG' ? 'CURSOR' : 'LONG')); setPendingAnchor(null); }}
            title="Draw Long Position Tool (Alt+L)"
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'LONG' ? 'bg-[#00C853] border-[#4AF6C3] text-black' : 'bg-[#071D11] border-[#00C853]/65 text-[#4AF6C3] hover:bg-[#0B3320]'
            }`}
          >
            <ArrowUpRight className="w-3 h-3" />
            LONG
          </button>
          <button
            type="button"
            onClick={() => { setActiveTool((t) => (t === 'SHORT' ? 'CURSOR' : 'SHORT')); setPendingAnchor(null); }}
            title="Draw Short Position Tool (Alt+S)"
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'SHORT' ? 'bg-[#FF3B30] border-[#FCA5A5] text-black' : 'bg-[#260909] border-[#FF3B30]/65 text-[#FCA5A5] hover:bg-[#3B1010]'
            }`}
          >
            <ArrowDownRight className="w-3 h-3" />
            SHORT
          </button>

          <div className="w-px h-4 bg-[#2B313C] mx-0.5" />

          {/* Chart Style Switcher */}
          <div className="flex items-center border border-[#2B313C] bg-[#0B0F15]">
            {(['CANDLE', 'HOLLOW', 'OHLC', 'HEIKIN', 'LINE', 'AREA'] as ChartType[]).map((ct) => (
              <button
                key={ct}
                type="button"
                onClick={() => setChartType(ct)}
                className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  chartType === ct ? 'bg-[#FF9900] text-black' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {ct === 'CANDLE' ? 'CNDL' : ct === 'HOLLOW' ? 'HLW' : ct === 'HEIKIN' ? 'HA' : ct}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSettings((s) => ({ ...s, percentScale: !s.percentScale }))}
            title="Toggle Percent (%) Return Scale"
            className={`px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer shrink-0 ${
              settings.percentScale ? 'bg-[#2A1D06] border-[#FF9900] text-[#FFD400]' : 'bg-[#0B0F15] border-[#2B313C] text-[#94A3B8] hover:text-white'
            }`}
          >
            %
          </button>
          <button
            type="button"
            onClick={() => setLogScale((v) => !v)}
            className={`px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer shrink-0 ${
              logScale ? 'bg-[#07293D] border-[#38BDF8] text-[#38BDF8]' : 'bg-[#0B0F15] border-[#2B313C] text-[#94A3B8] hover:text-white'
            }`}
          >
            LOG
          </button>
          <button
            type="button"
            onClick={() => { setAutoScale(true); setManualSpanFactor(1); setManualPriceShift(0); }}
            className={`px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer shrink-0 ${
              autoScale ? 'bg-[#2A1D06] border-[#FF9900] text-[#FFD400]' : 'bg-[#0B0F15] border-[#2B313C] text-[#94A3B8] hover:text-white'
            }`}
          >
            AUTO
          </button>

          <button type="button" onClick={() => setVisibleCount((c) => Math.max(minBars, Math.round(c * 0.8)))} title="Zoom In" className="p-1 border border-[#2B313C] bg-[#0B0F15] text-[#CBD5E1] hover:text-[#FFD400] hover:border-[#FF9900] cursor-pointer">
            <Plus className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => setVisibleCount((c) => Math.min(maxBars, Math.round(c * 1.25)))} title="Zoom Out" className="p-1 border border-[#2B313C] bg-[#0B0F15] text-[#CBD5E1] hover:text-[#FFD400] hover:border-[#FF9900] cursor-pointer">
            <Minus className="w-3 h-3" />
          </button>
          <button type="button" onClick={resetView} title="Reset zoom, scroll & scale" className="p-1 border border-[#2B313C] bg-[#0B0F15] text-[#CBD5E1] hover:text-[#FFD400] hover:border-[#FF9900] cursor-pointer">
            <RotateCcw className="w-3 h-3" />
          </button>
          <button type="button" onClick={exportChartPng} title="Export Chart as PNG Snapshot" className="p-1 border border-[#2B313C] bg-[#0B0F15] text-[#CBD5E1] hover:text-[#FFD400] hover:border-[#FF9900] cursor-pointer">
            <Camera className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setShowObjects((v) => !v)}
            title="Manage Drawings & Objects Tree"
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              showObjects ? 'bg-[#1D1508] border-[#FF9900] text-[#FFD400]' : 'bg-[#0B0F15] border-[#2B313C] text-[#CBD5E1] hover:border-[#FF9900]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{drawings.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            title="Chart Appearance, Candles & Watermark Settings"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#FF9900]/70 bg-[#1A1306] text-[#FFD400] hover:bg-[#FF9900] hover:text-black text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings className="w-3 h-3" />
            <span>SET</span>
          </button>
          <button
            type="button"
            onClick={() => setShowToolsRail((v) => !v)}
            className={`px-1.5 py-0.5 border text-[10px] font-bold cursor-pointer shrink-0 ${
              showToolsRail ? 'border-[#38BDF8]/60 text-[#38BDF8] bg-[#072233]' : 'border-[#2B313C] text-[#94A3B8] bg-[#0B0F15]'
            }`}
          >
            TOOLS
          </button>
          <button
            type="button"
            onClick={() => setIsMaximized((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              isMaximized ? 'bg-[#FF9900] border-[#FFD400] text-black' : 'bg-[#121822] border-[#38BDF8] text-[#7DD3FC] hover:bg-[#38BDF8] hover:text-black'
            }`}
          >
            {isMaximized ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span>{isMaximized ? 'RESTORE' : 'MAX'}</span>
          </button>
        </div>
      </div>

      {/* Institutional Indicators & Studies Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 border-b border-[#1E242E] bg-[#05070A] font-mono text-[10px] tabular-nums">
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => setLocalEma((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localEma ? 'border-[#38BDF8]/70 bg-[#082030] text-[#38BDF8]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            EMA({fastPeriod}/{slowPeriod}) {localEma && liveFastEma !== undefined ? `${formatPx(liveFastEma)}` : ''}
          </button>
          <button type="button" onClick={() => setLocalSma((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localSma ? 'border-[#FACC15]/70 bg-[#262006] text-[#FACC15]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            SMA(50/200)
          </button>
          <button type="button" onClick={() => setLocalBb((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localBb ? 'border-[#C4B5FD]/70 bg-[#1B142E] text-[#C4B5FD]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            BB(20,2)
          </button>
          <button type="button" onClick={() => setLocalVwap((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localVwap ? 'border-[#38BDF8]/70 bg-[#082030] text-[#7DD3FC]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            VWAP {localVwap && liveVwap !== undefined ? formatPx(liveVwap) : ''}
          </button>
          <button type="button" onClick={() => setLocalSr((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localSr ? 'border-[#FFD400]/70 bg-[#261D07] text-[#FFD400]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            AUTO S/R
          </button>
          <button type="button" onClick={() => setLocalPivots((v) => !v)} title="Daily Floor Trader Pivot Points (PP, R1, R2, S1, S2)" className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localPivots ? 'border-[#E879F9]/70 bg-[#25112B] text-[#F5D0FE]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            PIVOTS
          </button>
          <button type="button" onClick={() => setLocalVp((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localVp ? 'border-[#FF9900]/70 bg-[#261807] text-[#FF9900]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            VP {localVp && pocPrice !== null ? `POC ${formatPx(pocPrice)}` : ''}
          </button>
          <span className="text-[#2B313C] mx-0.5">|</span>
          <button type="button" onClick={() => setLocalRsi((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localRsi ? 'border-[#FF9900] bg-[#261705] text-[#FFD400]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            RSI(14) {localRsi && liveRsi !== undefined ? liveRsi.toFixed(1) : ''}
          </button>
          <button type="button" onClick={() => setLocalMacd((v) => !v)} className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap ${localMacd ? 'border-[#38BDF8] bg-[#072233] text-[#7DD3FC]' : 'border-[#1E242E] text-[#94A3B8] hover:text-white'}`}>
            MACD {localMacd && liveMacd !== undefined ? liveMacd.toFixed(decimals >= 4 ? 4 : 2) : ''}
          </button>
        </div>
        <div className="flex items-center gap-3 text-[#94A3B8]">
          <span><strong className="text-[#F8FAFC]">{Math.max(0, clampedEnd - clampedStart)}</strong>/{bars.length} BARS</span>
          <span className="hidden lg:inline text-[#64748B]">
            {activeTool !== 'CURSOR' ? `TOOL: ${activeTool}` : 'Drag Pan · Scroll Zoom · Click Drawing to Edit'}
          </span>
        </div>
      </div>

      {/* Main Chart Body */}
      <div className="flex flex-1 min-h-0 relative">
        {showToolsRail && (
          <div className="w-10 shrink-0 border-r border-[#2B313C] bg-[#07090D] py-1.5 flex flex-col items-center gap-1 overflow-y-auto relative z-20">
            {toolItems.map((t) => {
              const isAct = activeTool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setActiveTool(t.id); setPendingAnchor(null); }}
                  title={t.title}
                  className={`w-7 h-7 shrink-0 flex items-center justify-center border cursor-pointer transition-colors ${
                    isAct
                      ? t.accent ? 'text-black font-bold border-white' : 'bg-[#FF9900] border-[#FFD400] text-black font-bold'
                      : 'bg-[#0C1016] border-[#1F2733] hover:border-[#FF9900]'
                  }`}
                  style={
                    isAct && t.accent ? { backgroundColor: t.accent } : !isAct && t.accent ? { color: t.accent } : { color: isAct ? '#000' : '#94A3B8' }
                  }
                >
                  {t.icon}
                </button>
              );
            })}

            <div className="w-5 h-px bg-[#2B313C] my-0.5 shrink-0" />

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowColorMenu((v) => !v)}
                title="Drawing Color"
                className="w-7 h-7 flex items-center justify-center border border-[#1F2733] bg-[#0C1016] hover:border-[#FF9900] cursor-pointer"
              >
                <span className="w-3.5 h-3.5 border border-white/40" style={{ backgroundColor: activeColor }} />
              </button>
              {showColorMenu && (
                <div className="fixed sm:absolute left-11 sm:left-9 bottom-20 sm:bottom-0 z-50 bg-[#080B0F] border border-[#FF9900] p-1.5 flex gap-1 shadow-xl">
                  {DRAW_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => applyRailColor(col)}
                      className={`w-4 h-4 cursor-pointer border ${activeColor === col ? 'border-white scale-110' : 'border-black/40'}`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              )}
            </div>

            <button type="button" onClick={() => setMagnetEnabled((v) => !v)} title="OHLC Magnet Snap" className={`w-7 h-7 shrink-0 flex items-center justify-center border cursor-pointer ${magnetEnabled ? 'bg-[#07293D] border-[#38BDF8] text-[#38BDF8]' : 'bg-[#0C1016] border-[#1F2733] text-[#64748B]'}`}>
              <Magnet className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setHideDrawings((v) => !v)} title={hideDrawings ? 'Show Drawings' : 'Hide Drawings'} className={`w-7 h-7 shrink-0 flex items-center justify-center border cursor-pointer ${hideDrawings ? 'bg-[#2A1D06] border-[#FFD400] text-[#FFD400]' : 'bg-[#0C1016] border-[#1F2733] text-[#94A3B8] hover:text-white'}`}>
              {hideDrawings ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => { setPendingAnchor(null); setDrawings((prev) => prev.slice(0, -1)); }} disabled={drawings.length === 0} title="Undo Last Drawing" className="w-7 h-7 shrink-0 flex items-center justify-center border border-[#1F2733] bg-[#0C1016] text-[#94A3B8] hover:text-[#FFD400] disabled:opacity-35 cursor-pointer">
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingAnchor(null);
                if (selectedId) deleteDrawing(selectedId);
                else setDrawings([]);
              }}
              disabled={drawings.length === 0}
              title={selectedId ? 'Delete Selected Drawing (DEL)' : `Clear All Drawings (${drawings.length})`}
              className="w-7 h-7 shrink-0 flex items-center justify-center border border-[#1F2733] bg-[#0C1016] text-[#94A3B8] hover:text-[#FF3B30] disabled:opacity-35 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Plot Canvas */}
        <div ref={containerRef} className="flex-1 min-w-0 relative overflow-hidden" style={{ backgroundColor: settings.bgColor }}>
          {/* Floating Selected Drawing Inspector Bar */}
          {selectedDrawing && (
            <DrawingInspectorBar
              drawing={selectedDrawing}
              formatPx={formatPx}
              onUpdate={(patch) => updateDrawing(selectedDrawing.id, patch)}
              onDuplicate={() => duplicateDrawing(selectedDrawing.id)}
              onDelete={() => deleteDrawing(selectedDrawing.id)}
              onClose={() => setSelectedId(null)}
            />
          )}

          <svg
            ref={svgRef}
            width="100%"
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            className={`block touch-none ${
              activeTool !== 'CURSOR' ? 'cursor-crosshair' : isDragging ? 'cursor-grabbing' : hoverRelX !== null && hoverRelX >= w - padRight ? 'cursor-ns-resize' : 'cursor-grab'
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              if (!dragRef.current) {
                setHoverGlobalIdx(null);
                setHoverRelX(null);
                setHoverRelY(null);
              }
            }}
            onDoubleClick={handleDoubleClick}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={padLeft} y={padTop} width={plotW} height={plotH} />
              </clipPath>
              <linearGradient id={`${clipId}-area`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={settings.lineColor} stopOpacity="0.32" />
                <stop offset="100%" stopColor={settings.lineColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Canvas Background */}
            <rect x={0} y={0} width={w - padRight} height={h} fill={settings.bgColor} />

            {/* Big Visible Bloomberg-Amber IRIDIUM663 Watermark (NO diamond) */}
            {settings.showWatermark && (
              <g pointerEvents="none" opacity={settings.watermarkOpacity}>
                {(settings.watermarkMode === 'BRAND' || settings.watermarkMode === 'BOTH') && (
                  <text
                    x={padLeft + plotW / 2}
                    y={padTop + plotH * (settings.watermarkMode === 'BOTH' ? 0.48 : 0.54)}
                    fill={settings.watermarkColor}
                    fontSize={wmFontPx}
                    fontWeight="800"
                    textAnchor="middle"
                    fontFamily="IBM Plex Mono, monospace"
                    letterSpacing={Math.max(4, Math.round(wmFontPx * 0.12))}
                  >
                    IRIDIUM663
                  </text>
                )}
                {settings.watermarkMode === 'SYMBOL' && (
                  <text
                    x={padLeft + plotW / 2}
                    y={padTop + plotH * 0.54}
                    fill={settings.watermarkColor}
                    fontSize={wmFontPx}
                    fontWeight="800"
                    textAnchor="middle"
                    fontFamily="IBM Plex Mono, monospace"
                    letterSpacing="6"
                  >
                    {symbol}
                  </text>
                )}
                {settings.watermarkMode === 'BOTH' && (
                  <text
                    x={padLeft + plotW / 2}
                    y={padTop + plotH * 0.48 + Math.max(22, Math.round(wmFontPx * 0.48))}
                    fill={settings.watermarkColor}
                    fontSize={Math.max(14, Math.round(wmFontPx * 0.34))}
                    fontWeight="700"
                    textAnchor="middle"
                    fontFamily="IBM Plex Mono, monospace"
                    letterSpacing="8"
                  >
                    {symbol}
                  </text>
                )}
              </g>
            )}

            {/* Axes Chrome */}
            <rect x={w - padRight} y={0} width={padRight} height={h} fill={settings.axisBgColor} />
            <line x1={w - padRight} y1={0} x2={w - padRight} y2={h} stroke={settings.borderColor} strokeWidth="1" />
            <line x1={0} y1={xAxisY} x2={w} y2={xAxisY} stroke={settings.borderColor} strokeWidth="1" />
            {volH > 0 && <line x1={0} y1={volTop - 4} x2={w - padRight} y2={volTop - 4} stroke={settings.borderColor} strokeOpacity="0.6" strokeWidth="1" />}
            {rsiH > 0 && <line x1={0} y1={rsiTop - 4} x2={w - padRight} y2={rsiTop - 4} stroke={settings.borderColor} strokeWidth="1" />}
            {macdH > 0 && <line x1={0} y1={macdTop - 4} x2={w - padRight} y2={macdTop - 4} stroke={settings.borderColor} strokeWidth="1" />}

            {/* Vertical Grid & X Labels */}
            {xTicks.map((t) => {
              const x = xOfGlobal(t.idx);
              return (
                <g key={t.idx}>
                  {settings.gridStyle !== 'OFF' && (
                    <line x1={x} y1={padTop} x2={x} y2={xAxisY} stroke={settings.gridColor} strokeWidth="1" strokeDasharray={gridDash} />
                  )}
                  <text x={x} y={h - 6} fill={settings.axisTextColor} fontSize="10" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
                    {t.label}
                  </text>
                </g>
              );
            })}

            {/* Session Day Dividers */}
            {settings.showSessionLines &&
              fullIndicators.sessionStarts
                .filter((si) => si >= clampedStart && si < clampedEnd)
                .map((si) => (
                  <line
                    key={`sess-${si}`}
                    x1={xOfGlobal(si)}
                    y1={padTop}
                    x2={xOfGlobal(si)}
                    y2={xAxisY}
                    stroke={settings.watermarkColor}
                    strokeOpacity="0.22"
                    strokeDasharray="3 5"
                  />
                ))}

            {/* Horizontal Grid & Y Labels */}
            {gridLevels.map((lvl) => {
              const y = padTop + lvl * plotH;
              const p = priceOfY(y);
              return (
                <g key={lvl}>
                  {settings.gridStyle !== 'OFF' && (
                    <line x1={padLeft} y1={y} x2={w - padRight} y2={y} stroke={settings.gridColor} strokeDasharray={gridDash} />
                  )}
                  <text x={w - padRight + 6} y={y + 3.5} fill={settings.axisTextColor} fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    {formatAxisPx(p)}
                  </text>
                </g>
              );
            })}

            {/* Main Clipped Plot */}
            <g clipPath={`url(#${clipId})`}>
              {/* Volume Profile */}
              {localVp && (
                <g>
                  {vpBuckets.map((bk, i) => {
                    const yTop = yOf(bk.priceHigh);
                    const yBot = yOf(bk.priceLow);
                    const barH = Math.max(1.5, yBot - yTop - 1);
                    const barW = Math.max(2, bk.pct * (plotW * 0.14));
                    const isPoc = pocPrice !== null && Math.abs(bk.priceMid - pocPrice) < 1e-6;
                    return <rect key={i} x={w - padRight - barW} y={yTop} width={barW} height={barH} fill={isPoc ? '#FF9900' : '#38BDF8'} opacity={isPoc ? 0.55 : 0.2} />;
                  })}
                  {pocPrice !== null && <line x1={padLeft} y1={yOf(pocPrice)} x2={w - padRight} y2={yOf(pocPrice)} stroke="#FF9900" strokeWidth="1" strokeDasharray="4 3" opacity="0.75" />}
                </g>
              )}

              {/* Floor Trader Pivot Points */}
              {localPivots && fullIndicators.floorPivots && (() => {
                const fp = fullIndicators.floorPivots;
                const rows = [
                  { lbl: 'R2', p: fp.r2, col: '#FF3B30' },
                  { lbl: 'R1', p: fp.r1, col: '#F87171' },
                  { lbl: 'PP', p: fp.pp, col: '#FFD400' },
                  { lbl: 'S1', p: fp.s1, col: '#4AF6C3' },
                  { lbl: 'S2', p: fp.s2, col: '#00C853' },
                ];
                return rows.map((r) => (
                  <g key={r.lbl}>
                    <line x1={padLeft} y1={yOf(r.p)} x2={w - padRight} y2={yOf(r.p)} stroke={r.col} strokeWidth="0.9" strokeDasharray="3 4" opacity="0.75" />
                    <text x={w - padRight - 6} y={yOf(r.p) - 2.5} fill={r.col} fontSize="8.5" fontWeight="700" textAnchor="end" fontFamily="IBM Plex Mono, monospace">
                      {r.lbl} {formatPx(r.p)}
                    </text>
                  </g>
                ));
              })()}

              {/* Auto Swing S/R */}
              {autoSrLevels.map((lv, idx) => {
                const yy = yOf(lv.price);
                const col = lv.kind === 'RES' ? '#FF6B4A' : '#4AF6C3';
                return (
                  <g key={`sr-${idx}`}>
                    <line x1={padLeft} y1={yy} x2={w - padRight} y2={yy} stroke={col} strokeWidth="1" strokeDasharray="6 4" opacity="0.72" />
                    <text x={padLeft + 6} y={yy - 3} fill={col} fontSize="8.8" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                      {lv.kind} {formatPx(lv.price)} ({lv.touches}×)
                    </text>
                  </g>
                );
              })}

              {/* ORB */}
              {showOrb && fullIndicators.orbHigh !== null && fullIndicators.orbLow !== null && (
                <g>
                  <rect x={xOfGlobal(fullIndicators.orbStartIdx)} y={yOf(fullIndicators.orbHigh)} width={Math.max(8, w - padRight - xOfGlobal(fullIndicators.orbStartIdx))} height={Math.max(2, yOf(fullIndicators.orbLow) - yOf(fullIndicators.orbHigh))} fill="#FFD400" opacity="0.08" />
                  <line x1={xOfGlobal(fullIndicators.orbStartIdx)} y1={yOf(fullIndicators.orbHigh)} x2={w - padRight} y2={yOf(fullIndicators.orbHigh)} stroke="#FFD400" strokeDasharray="4 2" />
                  <line x1={xOfGlobal(fullIndicators.orbStartIdx)} y1={yOf(fullIndicators.orbLow)} x2={w - padRight} y2={yOf(fullIndicators.orbLow)} stroke="#FFD400" strokeDasharray="4 2" />
                </g>
              )}

              {/* PDH / PDL */}
              {showPdhPdl && fullIndicators.pdh !== null && fullIndicators.pdl !== null && (
                <g>
                  <line x1={padLeft} y1={yOf(fullIndicators.pdh)} x2={w - padRight} y2={yOf(fullIndicators.pdh)} stroke="#FF6B4A" strokeDasharray="5 3" />
                  <text x={padLeft + 4} y={yOf(fullIndicators.pdh) - 3} fill="#FF6B4A" fontSize="9.2" fontWeight="700" fontFamily="IBM Plex Mono, monospace">PDH {formatPx(fullIndicators.pdh)}</text>
                  <line x1={padLeft} y1={yOf(fullIndicators.pdl)} x2={w - padRight} y2={yOf(fullIndicators.pdl)} stroke="#4AF6C3" strokeDasharray="5 3" />
                  <text x={padLeft + 4} y={yOf(fullIndicators.pdl) + 10} fill="#4AF6C3" fontSize="9.2" fontWeight="700" fontFamily="IBM Plex Mono, monospace">PDL {formatPx(fullIndicators.pdl)}</text>
                </g>
              )}

              {/* Saved Horizontal Levels */}
              {savedLevels.map((lvl) => (
                <g key={`lvl-${lvl}`}>
                  <line x1={padLeft} y1={yOf(lvl)} x2={w - padRight} y2={yOf(lvl)} stroke="#E879F9" strokeWidth="1.2" strokeDasharray="6 3" />
                  <text x={w - padRight - 6} y={yOf(lvl) - 3} fill="#F5D0FE" fontSize="9" fontWeight="700" textAnchor="end" fontFamily="IBM Plex Mono, monospace">LVL {formatPx(lvl)}</text>
                </g>
              ))}

              {/* Live Broker Position Bracket */}
              {positionBracket && (
                <g>
                  <line x1={padLeft} y1={yOf(positionBracket.entry)} x2={w - padRight} y2={yOf(positionBracket.entry)} stroke="#FFD400" strokeWidth="1.4" strokeDasharray="4 2" />
                  <rect x={padLeft + 2} y={yOf(positionBracket.entry) - 13} width={154} height={12.5} fill="#2E2204" stroke="#FFD400" strokeWidth="0.6" />
                  <text x={padLeft + 6} y={yOf(positionBracket.entry) - 3.5} fill="#FFD400" fontSize="9" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                    {positionBracket.side} {positionBracket.qty} @ {formatPx(positionBracket.entry)}
                  </text>
                  {positionBracket.stopLoss !== undefined && <line x1={padLeft} y1={yOf(positionBracket.stopLoss)} x2={w - padRight} y2={yOf(positionBracket.stopLoss)} stroke="#FF3B30" strokeWidth="1.2" strokeDasharray="3 2" />}
                  {positionBracket.takeProfit !== undefined && <line x1={padLeft} y1={yOf(positionBracket.takeProfit)} x2={w - padRight} y2={yOf(positionBracket.takeProfit)} stroke="#00C853" strokeWidth="1.2" strokeDasharray="3 2" />}
                </g>
              )}

              {/* Bollinger Bands */}
              {localBb && (
                <>
                  <path d={buildBandFill()} fill="#C4B5FD" opacity="0.06" />
                  <path d={buildLinePath(fullIndicators.bbUpper)} fill="none" stroke="#C4B5FD" strokeWidth="1" strokeDasharray="3 2" opacity="0.72" />
                  <path d={buildLinePath(fullIndicators.bbLower)} fill="none" stroke="#C4B5FD" strokeWidth="1" strokeDasharray="3 2" opacity="0.72" />
                </>
              )}

              {/* LINE / AREA */}
              {(chartType === 'LINE' || chartType === 'AREA') && (() => {
                let lineD = '';
                let firstX = padLeft;
                let lastX = padLeft;
                for (let i = Math.max(0, clampedStart - 1); i < Math.min(bars.length, clampedEnd + 1); i++) {
                  const b = bars[i];
                  if (!b) continue;
                  const x = xOfGlobal(i);
                  const y = yOf(b.close);
                  if (lineD === '') { lineD = `M ${x.toFixed(1)} ${y.toFixed(1)}`; firstX = x; }
                  else lineD += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
                  lastX = x;
                }
                const areaD = lineD ? `${lineD} L ${lastX.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${firstX.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z` : '';
                return (
                  <g>
                    {chartType === 'AREA' && areaD && <path d={areaD} fill={`url(#${clipId}-area)`} />}
                    {lineD && <path d={lineD} fill="none" stroke={settings.lineColor} strokeWidth="1.8" />}
                  </g>
                );
              })()}

              {/* OHLC Bars */}
              {chartType === 'OHLC' &&
                displayBars.slice(clampedStart, clampedEnd).map((b, offsetIdx) => {
                  const i = clampedStart + offsetIdx;
                  const x = xOfGlobal(i);
                  const up = b.close >= b.open;
                  const col = up ? settings.bullColor : settings.bearColor;
                  const tick = Math.max(2, candleW * 0.55);
                  return (
                    <g key={b.timestamp}>
                      <line x1={x} y1={yOf(b.high)} x2={x} y2={yOf(b.low)} stroke={col} strokeWidth={1.3} />
                      <line x1={x - tick} y1={yOf(b.open)} x2={x} y2={yOf(b.open)} stroke={col} strokeWidth={1.3} />
                      <line x1={x} y1={yOf(b.close)} x2={x + tick} y2={yOf(b.close)} stroke={col} strokeWidth={1.3} />
                    </g>
                  );
                })}

              {/* Candlesticks / Hollow / Heikin-Ashi */}
              {(chartType === 'CANDLE' || chartType === 'HOLLOW' || chartType === 'HEIKIN') &&
                displayBars.slice(clampedStart, clampedEnd).map((b, offsetIdx) => {
                  const i = clampedStart + offsetIdx;
                  const x = xOfGlobal(i);
                  const up = b.close >= b.open;
                  const col = up ? settings.bullColor : settings.bearColor;
                  const wickCol = up ? settings.wickUpColor : settings.wickDownColor;
                  const bodyTop = yOf(Math.max(b.open, b.close));
                  const bodyBot = yOf(Math.min(b.open, b.close));
                  const bodyH = Math.max(1.2, bodyBot - bodyTop);
                  const isHollowUp = chartType === 'HOLLOW' && up;
                  return (
                    <g key={b.timestamp}>
                      <line x1={x} y1={yOf(b.high)} x2={x} y2={yOf(b.low)} stroke={wickCol} strokeWidth={candleW > 7 ? 1.25 : 1} />
                      <rect
                        x={x - candleW / 2}
                        y={bodyTop}
                        width={candleW}
                        height={bodyH}
                        fill={isHollowUp ? settings.bgColor : col}
                        stroke={col}
                        strokeWidth={isHollowUp ? 1.2 : 0}
                        opacity={hoverGlobalIdx === i ? 1 : 0.96}
                      />
                      {tradeDateMap.has(b.date) && (
                        <polygon points={`${x},${yOf(b.low) + 7} ${x - 4},${yOf(b.low) + 13} ${x + 4},${yOf(b.low) + 13}`} fill="#FFD400" />
                      )}
                    </g>
                  );
                })}

              {/* Moving Averages & VWAP */}
              {localSma && (
                <>
                  <path d={buildLinePath(fullIndicators.sma50)} fill="none" stroke="#FACC15" strokeWidth="1.35" opacity="0.9" />
                  <path d={buildLinePath(fullIndicators.sma200)} fill="none" stroke="#F472B6" strokeWidth="1.5" opacity="0.9" />
                </>
              )}
              {localVwap && <path d={buildLinePath(fullIndicators.vwap)} fill="none" stroke="#38BDF8" strokeWidth="1.4" strokeDasharray="4 2" />}
              {localEma && (
                <>
                  <path d={buildLinePath(fullIndicators.fastEma)} fill="none" stroke={settings.emaFastColor} strokeWidth="1.4" />
                  <path d={buildLinePath(fullIndicators.slowEma)} fill="none" stroke={settings.emaSlowColor} strokeWidth="1.4" />
                </>
              )}

              {/* Visible Range High / Low Callout Flags */}
              {settings.showHighLowTags && visHigh && visLow && (
                <g pointerEvents="none" fontFamily="IBM Plex Mono, monospace" fontSize="8.6" fontWeight="700">
                  <text
                    x={Math.max(padLeft + 34, Math.min(w - padRight - 34, xOfGlobal(visHigh.idx)))}
                    y={Math.max(padTop + 9, yOf(visHigh.price) - 5)}
                    fill={settings.bullColor}
                    textAnchor="middle"
                  >
                    H {formatPx(visHigh.price)}
                  </text>
                  <text
                    x={Math.max(padLeft + 34, Math.min(w - padRight - 34, xOfGlobal(visLow.idx)))}
                    y={Math.min(padTop + plotH - 3, yOf(visLow.price) + 10)}
                    fill={settings.bearColor}
                    textAnchor="middle"
                  >
                    L {formatPx(visLow.price)}
                  </text>
                </g>
              )}

              {/* Live Price Line */}
              {settings.showPriceLine && lastBar && (() => {
                const ly = yOf(lastBar.close);
                const col = lastIsUp ? settings.bullColor : settings.bearColor;
                return (
                  <line x1={padLeft} y1={ly} x2={w - padRight} y2={ly} stroke={col} strokeWidth="1" strokeDasharray="3 3" opacity="0.85" pointerEvents="none" />
                );
              })()}

              {/* Interactive Drawings Layer */}
              <ChartDrawingsLayer
                drawings={allDrawings}
                selectedId={selectedId}
                bars={bars}
                lastClose={lastBar?.close ?? null}
                padLeft={padLeft}
                padTop={padTop}
                plotW={plotW}
                plotH={plotH}
                w={w}
                padRight={padRight}
                xAxisY={xAxisY}
                pipSize={pipSize}
                isLightBg={isLightBg}
                axisBgColor={settings.axisBgColor}
                formatPx={formatPx}
                xOfGlobal={xOfGlobal}
                yOf={yOf}
                resolveIdx={resolveIdx}
                onSelect={setSelectedId}
                onStartDrag={startHandleDrag}
              />
            </g>

            {/* Volume Sub-Pane */}
            {volH > 0 &&
              bars.slice(clampedStart, clampedEnd).map((b, offsetIdx) => {
                const i = clampedStart + offsetIdx;
                const x = xOfGlobal(i);
                const up = b.close >= b.open;
                const vH = (b.volume / maxVol) * volH;
                return (
                  <rect
                    key={`v-${b.timestamp}`}
                    x={x - candleW / 2}
                    y={volTop + (volH - vH)}
                    width={candleW}
                    height={Math.max(1, vH)}
                    fill={up ? settings.bullColor : settings.bearColor}
                    opacity={settings.volumeOpacity}
                  />
                );
              })}

            {/* RSI(14) Sub-Pane */}
            {rsiH > 0 && (() => {
              const yRsi = (val: number) => rsiTop + ((100 - val) / 100) * rsiH;
              return (
                <g>
                  <rect x={padLeft} y={rsiTop + rsiH * 0.3} width={plotW} height={rsiH * 0.4} fill="#FF9900" opacity="0.045" />
                  <line x1={padLeft} y1={yRsi(70)} x2={w - padRight} y2={yRsi(70)} stroke="#FF3B30" strokeWidth="0.7" strokeDasharray="2 3" opacity="0.6" />
                  <line x1={padLeft} y1={yRsi(30)} x2={w - padRight} y2={yRsi(30)} stroke="#00C853" strokeWidth="0.7" strokeDasharray="2 3" opacity="0.6" />
                  <path d={buildLinePath(fullIndicators.rsi, yRsi)} fill="none" stroke="#FF9900" strokeWidth="1.3" />
                  <text x={padLeft + 4} y={rsiTop + 9} fill="#FF9900" fontSize="8.8" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                    RSI(14) {liveRsi !== undefined ? liveRsi.toFixed(1) : ''}
                  </text>
                  <text x={w - padRight + 6} y={yRsi(70) + 3} fill={settings.axisTextColor} fontSize="8.6" fontFamily="IBM Plex Mono, monospace">70</text>
                  <text x={w - padRight + 6} y={yRsi(30) + 3} fill={settings.axisTextColor} fontSize="8.6" fontFamily="IBM Plex Mono, monospace">30</text>
                </g>
              );
            })()}

            {/* MACD Sub-Pane */}
            {macdH > 0 && (() => {
              let maxAbs = 1e-5;
              for (let i = clampedStart; i < clampedEnd; i++) {
                const a = Math.abs(fullIndicators.macd.macd[i] ?? 0);
                const b = Math.abs(fullIndicators.macd.signalLine[i] ?? 0);
                const c = Math.abs(fullIndicators.macd.hist[i] ?? 0);
                maxAbs = Math.max(maxAbs, a, b, c);
              }
              const yMacd = (v: number) => macdTop + macdH / 2 - (v / maxAbs) * (macdH * 0.44);
              const zeroY = yMacd(0);
              return (
                <g>
                  <line x1={padLeft} y1={zeroY} x2={w - padRight} y2={zeroY} stroke={settings.borderColor} strokeWidth="0.8" />
                  {bars.slice(clampedStart, clampedEnd).map((b, offsetIdx) => {
                    const i = clampedStart + offsetIdx;
                    const hv = fullIndicators.macd.hist[i];
                    if (hv === undefined) return null;
                    const x = xOfGlobal(i);
                    const y = yMacd(hv);
                    return (
                      <rect
                        key={`mh-${b.timestamp}`}
                        x={x - candleW * 0.38}
                        y={Math.min(y, zeroY)}
                        width={Math.max(1.2, candleW * 0.76)}
                        height={Math.max(1, Math.abs(y - zeroY))}
                        fill={hv >= 0 ? settings.bullColor : settings.bearColor}
                        opacity="0.55"
                      />
                    );
                  })}
                  <path d={buildLinePath(fullIndicators.macd.macd, yMacd)} fill="none" stroke="#38BDF8" strokeWidth="1.2" />
                  <path d={buildLinePath(fullIndicators.macd.signalLine, yMacd)} fill="none" stroke="#FF9900" strokeWidth="1.1" />
                  <text x={padLeft + 4} y={macdTop + 9} fill="#38BDF8" fontSize="8.8" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                    MACD(12,26,9)
                  </text>
                </g>
              );
            })()}

            {/* Lower-Left IRIDIUM663 Wordmark ONLY (NO diamond, NO box, Bloomberg Amber) */}
            {settings.showCornerBrand && (
              <text
                x={padLeft + 10}
                y={plotH + padTop - 10}
                fill={settings.cornerBrandColor}
                fontSize="14"
                fontWeight="800"
                fontFamily="IBM Plex Mono, monospace"
                letterSpacing="2.4"
                opacity="0.92"
                pointerEvents="none"
              >
                IRIDIUM663
              </text>
            )}

            {/* Right-Axis Last Price Badge */}
            {lastBar && (() => {
              const badgeY = Math.max(2, Math.min(xAxisY - 17, yOf(lastBar.close) - 8.5));
              const fill = tickPulse === 'UP' ? '#00E676' : tickPulse === 'DOWN' ? '#FF1744' : lastIsUp ? settings.bullColor : settings.bearColor;
              return (
                <g>
                  <rect x={w - padRight} y={badgeY} width={padRight} height={17} fill={fill} />
                  <text x={w - padRight + 5} y={badgeY + 11.8} fill="#FFFFFF" fontSize="9.8" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                    {formatAxisPx(lastBar.close)}
                  </text>
                </g>
              );
            })()}

            {/* Crosshair */}
            {hoverRelX !== null && hoverRelY !== null && hoverRelX < w - padRight && hoverRelY >= padTop && hoverRelY <= xAxisY && (
              <g pointerEvents="none">
                <line
                  x1={hoverGlobalIdx !== null ? xOfGlobal(hoverGlobalIdx) : hoverRelX}
                  y1={padTop}
                  x2={hoverGlobalIdx !== null ? xOfGlobal(hoverGlobalIdx) : hoverRelX}
                  y2={xAxisY}
                  stroke={settings.crosshairColor}
                  strokeWidth="0.75"
                  strokeDasharray={crossDash}
                />
                <line
                  x1={padLeft}
                  y1={hoverRelY}
                  x2={w - padRight}
                  y2={hoverRelY}
                  stroke={settings.crosshairColor}
                  strokeWidth="0.75"
                  strokeDasharray={crossDash}
                />
                {hoverRelY <= padTop + plotH && (
                  <>
                    <rect x={w - padRight} y={hoverRelY - 8} width={padRight} height={16} fill={settings.axisBgColor} stroke={settings.crosshairColor} strokeWidth="0.8" />
                    <text x={w - padRight + 5} y={hoverRelY + 3.5} fill="#FFD400" fontSize="9.6" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                      {formatAxisPx(priceOfY(hoverRelY))}
                    </text>
                  </>
                )}
                {hoverGlobalIdx !== null && bars[hoverGlobalIdx] && (() => {
                  const lbl = bars[hoverGlobalIdx].date.length > 10 ? bars[hoverGlobalIdx].date.slice(0, 16) : bars[hoverGlobalIdx].date.slice(0, 10);
                  const pw = Math.max(70, lbl.length * 6.4);
                  const cx = Math.max(padLeft + pw / 2, Math.min(w - padRight - pw / 2, xOfGlobal(hoverGlobalIdx)));
                  return (
                    <g>
                      <rect x={cx - pw / 2} y={xAxisY} width={pw} height={16} fill={settings.axisBgColor} stroke={settings.crosshairColor} strokeWidth="0.8" />
                      <text x={cx} y={xAxisY + 11} fill="#FFD400" fontSize="9.1" fontWeight="700" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
                        {lbl}
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}
          </svg>

          {/* Inline Text Note Popover */}
          {textDraft && (
            <div className="absolute z-30 bg-[#080B0F] border border-[#FF9900] p-2 shadow-2xl flex items-center gap-1.5" style={{ left: textDraft.x, top: textDraft.y }}>
              <input
                type="text"
                autoFocus
                value={textDraft.value}
                onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTextDraft();
                  if (e.key === 'Escape') setTextDraft(null);
                }}
                placeholder="Type note & press Enter..."
                className="bg-[#030508] border border-[#3B4252] px-2 py-1 text-xs font-mono text-white w-44 focus:outline-none focus:border-[#FF9900]"
              />
              <button type="button" onClick={commitTextDraft} className="px-2 py-1 bg-[#FF9900] text-black font-mono text-[10px] font-bold cursor-pointer">ADD</button>
              <button type="button" onClick={() => setTextDraft(null)} className="px-1.5 py-1 border border-[#3B4252] text-[#94A3B8] font-mono text-[10px] cursor-pointer">×</button>
            </div>
          )}

          {/* Jump-to-Latest Button */}
          {isScrolledBack && (
            <button
              type="button"
              onClick={() => setRightOffset(-10)}
              title="Jump to latest bar"
              className="absolute bottom-14 right-24 flex items-center gap-1 px-2 py-1 bg-[#080B0F] hover:bg-[#FF9900] text-[#FFD400] hover:text-black border border-[#FF9900] font-mono text-[10px] font-bold shadow-lg cursor-pointer transition-colors"
            >
              <span>LATEST</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Objects Tree Drawer */}
        {showObjects && (
          <ObjectTreeDrawer
            drawings={drawings}
            selectedId={selectedId}
            formatPx={formatPx}
            onSelect={(id) => { setSelectedId(id); setActiveTool('CURSOR'); }}
            onToggleLock={(id) => {
              const target = drawings.find((d) => d.id === id);
              if (target) updateDrawing(id, { locked: !target.locked } as Partial<ChartDrawing>);
            }}
            onToggleHide={(id) => {
              const target = drawings.find((d) => d.id === id);
              if (target) updateDrawing(id, { hidden: !target.hidden } as Partial<ChartDrawing>);
            }}
            onDelete={deleteDrawing}
            onClearAll={() => { setDrawings([]); setSelectedId(null); }}
            onClose={() => setShowObjects(false)}
          />
        )}
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <ChartSettingsPopover
          settings={settings}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
};
