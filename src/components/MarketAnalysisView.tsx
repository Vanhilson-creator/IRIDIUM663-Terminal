import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, BarChart2, Maximize2, Newspaper, Play, Search } from 'lucide-react';
import type {
  ChartOverlayState,
  NewsItem,
  OHLCVBar,
  QuoteTick,
  UniverseAsset,
  WatchlistGroup,
} from '../types/quant';
import { CandlestickChart } from './Charts';
import { TimeAndSalesTape } from './TimeAndSalesTape';
import { TickerHeatmapPanel } from './TickerHeatmapPanel';
import { calcATR, calcCorrelationMatrix, calcRSI } from '../engine/quantEngine';

interface PositionBracketView {
  side: 'LONG' | 'SHORT';
  qty: number;
  entry: number;
  stopLoss?: number;
  takeProfit?: number;
  unrealizedPnl: number;
}

interface MarketAnalysisViewProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  timeframe: '1D' | '1H' | '15M';
  onChangeTimeframe: (tf: '1D' | '1H' | '15M') => void;
  bars: OHLCVBar[];
  barsLoading: boolean;
  onSendToBacktest: (symbol: string) => void;
  onOpenDomTrade?: () => void;
  onMaximizeDom?: () => void;
  newsItems?: NewsItem[];
  onOpenNews?: () => void;
  overlays: ChartOverlayState;
  onChangeOverlays: (next: ChartOverlayState) => void;
  savedLevelsMap?: Record<string, number[]>;
  onChangeSavedLevelsMap?: (next: Record<string, number[]>) => void;
  watchlists?: WatchlistGroup[];
  onCreateWatchlist?: (name: string) => void;
  onDeleteWatchlist?: (id: string) => void;
  onToggleWatchlistSymbol?: (wlId: string, symbol: string) => void;
  positionBracket?: PositionBracketView | null;
  hotkeysEnabled?: boolean;
  onToggleHotkeys?: (enabled: boolean) => void;
  onQuickOrder?: (side: 'BUY' | 'SELL') => void;
  onFlattenAll?: () => void;
  onCancelAllOrders?: () => void;
  onMoveStopToBreakeven?: () => void;
  hotkeyFeedback?: string | null;
}

const CORR_SYMBOLS = ['ES', 'NQ', 'GC', 'CL', 'SPY', 'TLT', 'NVDA', 'BTC-USD'];

export const MarketAnalysisView: React.FC<MarketAnalysisViewProps> = ({
  assets,
  quotes,
  selectedSymbol,
  onSelectSymbol,
  timeframe,
  onChangeTimeframe,
  bars,
  barsLoading,
  onSendToBacktest,
  onOpenDomTrade,
  onMaximizeDom,
  newsItems = [],
  onOpenNews,
  overlays,
  onChangeOverlays,
  savedLevelsMap: controlledLevelsMap,
  onChangeSavedLevelsMap,
  watchlists = [],
  onCreateWatchlist,
  onDeleteWatchlist,
  onToggleWatchlistSymbol,
  positionBracket = null,
  hotkeysEnabled = false,
  onToggleHotkeys,
  onQuickOrder,
  onFlattenAll,
  onCancelAllOrders,
  onMoveStopToBreakeven,
  hotkeyFeedback,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'ALL' | 'FUTURES' | 'EQUITY' | 'ETF' | 'CRYPTO' | 'FOREX'>('ALL');
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>('ALL');
  const [newWlName, setNewWlName] = useState('');
  const [sortBy, setSortBy] = useState<'symbol' | 'last' | 'changePct' | 'annualVol' | 'beta'>('symbol');
  const [sortAsc, setSortAsc] = useState(true);
  const [enableRuler, setEnableRuler] = useState(false);
  const [dualMode, setDualMode] = useState(false);
  const [compareSymbol, setCompareSymbol] = useState('NQ');
  const [compareBars, setCompareBars] = useState<OHLCVBar[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [levelInput, setLevelInput] = useState('');
  const [localLevelsMap, setLocalLevelsMap] = useState<Record<string, number[]>>(() => {
    try {
      const raw = localStorage.getItem('iridium663_saved_levels_v1');
      if (raw) return JSON.parse(raw) as Record<string, number[]>;
    } catch {
      // ignore
    }
    return {};
  });
  const savedLevelsMap = controlledLevelsMap ?? localLevelsMap;
  const setSavedLevelsMap = (
    updater:
      | Record<string, number[]>
      | ((prev: Record<string, number[]>) => Record<string, number[]>)
  ) => {
    const next = typeof updater === 'function' ? updater(savedLevelsMap) : updater;
    if (onChangeSavedLevelsMap) onChangeSavedLevelsMap(next);
    else setLocalLevelsMap(next);
  };
  const [corrData, setCorrData] = useState<{ symbols: string[]; matrix: number[][] } | null>(null);

  useEffect(() => {
    if (controlledLevelsMap) return;
    try {
      localStorage.setItem('iridium663_saved_levels_v1', JSON.stringify(localLevelsMap));
    } catch {
      // ignore
    }
  }, [localLevelsMap, controlledLevelsMap]);

  useEffect(() => {
    if (!dualMode) return;
    let cancelled = false;
    setCompareLoading(true);
    fetch(`/api/market/bars?symbol=${encodeURIComponent(compareSymbol)}&timeframe=${timeframe}&limit=800`)
      .then((r) => r.json())
      .then((data: { bars?: OHLCVBar[] }) => {
        if (!cancelled && Array.isArray(data.bars)) setCompareBars(data.bars);
      })
      .finally(() => {
        if (!cancelled) setCompareLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dualMode, compareSymbol, timeframe]);

  const activeSavedLevels = savedLevelsMap[selectedSymbol] ?? [];
  const handleAddLevel = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(levelInput);
    if (!Number.isFinite(val) || val <= 0) return;
    setSavedLevelsMap((prev) => {
      const existing = prev[selectedSymbol] ?? [];
      if (existing.includes(val)) return prev;
      return { ...prev, [selectedSymbol]: [...existing, val].sort((a, b) => b - a) };
    });
    setLevelInput('');
  };

  useEffect(() => {
    let cancelled = false;
    async function loadCorr() {
      try {
        const seriesMap: Record<string, OHLCVBar[]> = {};
        await Promise.all(
          CORR_SYMBOLS.map(async (sym) => {
            const res = await fetch(`/api/market/bars?symbol=${encodeURIComponent(sym)}&timeframe=1D&limit=180`);
            if (res.ok) {
              const json = (await res.json()) as { bars: OHLCVBar[] };
              seriesMap[sym] = json.bars;
            }
          })
        );
        if (!cancelled && Object.keys(seriesMap).length >= 2) {
          setCorrData(calcCorrelationMatrix(seriesMap));
        }
      } catch {
        // Ignore transient correlation fetch failures
      }
    }
    loadCorr();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toUpperCase();
    const wl =
      activeWatchlistId === 'ALL'
        ? null
        : watchlists.find((w) => w.id === activeWatchlistId) ?? null;
    const list = assets.filter((a) => {
      if (wl && !wl.symbols.includes(a.symbol)) return false;
      if (classFilter !== 'ALL' && a.assetClass !== classFilter) return false;
      if (q && !a.symbol.includes(q) && !a.name.toUpperCase().includes(q) && !a.sector.includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const qa = quotes[a.symbol];
      const qb = quotes[b.symbol];
      let va: number | string = a.symbol;
      let vb: number | string = b.symbol;
      if (sortBy === 'last') {
        va = qa?.last ?? a.basePrice;
        vb = qb?.last ?? b.basePrice;
      } else if (sortBy === 'changePct') {
        va = qa?.changePct ?? 0;
        vb = qb?.changePct ?? 0;
      } else if (sortBy === 'annualVol') {
        va = a.annualVol;
        vb = b.annualVol;
      } else if (sortBy === 'beta') {
        va = a.beta;
        vb = b.beta;
      }
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
  }, [assets, quotes, search, classFilter, sortBy, sortAsc, activeWatchlistId, watchlists]);

  const quantStats = useMemo(() => {
    if (bars.length < 30) return null;
    const closes = bars.map((b) => b.close);
    const rsi = calcRSI(closes, 14);
    const atr = calcATR(bars, 14);
    const rets: number[] = [];
    for (let i = 1; i < closes.length; i++) {
      rets.push((closes[i] - closes[i - 1]) / closes[i - 1]);
    }
    const recent20 = rets.slice(-20);
    const m20 = recent20.reduce((a, b) => a + b, 0) / recent20.length;
    const v20 = recent20.reduce((a, b) => a + (b - m20) ** 2, 0) / recent20.length;
    const annFactor = timeframe === '1D' ? 252 : timeframe === '1H' ? 252 * 6.5 : 252 * 26;
    const realizedVol20 = Math.sqrt(v20) * Math.sqrt(annFactor) * 100;

    const mAll = rets.reduce((a, b) => a + b, 0) / rets.length;
    const vAll = rets.reduce((a, b) => a + (b - mAll) ** 2, 0) / rets.length;
    const sharpe = vAll > 0 ? (mAll / Math.sqrt(vAll)) * Math.sqrt(annFactor) : 0;

    let peak = closes[0];
    let maxDd = 0;
    for (const c of closes) {
      peak = Math.max(peak, c);
      maxDd = Math.min(maxDd, ((c - peak) / peak) * 100);
    }

    const totalRet = ((closes[closes.length - 1] - closes[0]) / closes[0]) * 100;

    return {
      rsi14: rsi[rsi.length - 1] ?? 50,
      atr14: atr[atr.length - 1] ?? 0,
      realizedVol20,
      sharpe,
      maxDd,
      totalRet,
    };
  }, [bars, timeframe]);

  const activeAsset = assets.find((a) => a.symbol === selectedSymbol);
  const activeQuote = quotes[selectedSymbol];

  const marketDom = useMemo(() => {
    const mid = activeQuote?.last ?? activeAsset?.basePrice ?? bars[bars.length - 1]?.close ?? 100;
    const vwapPx = activeQuote?.vwap ?? mid;
    const tickSize =
      activeAsset?.forexSpec?.pipSize ??
      activeAsset?.futuresSpec?.tickSize ??
      (mid > 500 ? 0.25 : mid > 20 ? 0.05 : 0.01);
    const precision = activeAsset?.forexSpec
      ? activeAsset.forexSpec.decimals
      : tickSize < 0.05
      ? 3
      : 2;
    const center = Math.round(mid / tickSize) * tickSize;

    const rawLevels: {
      price: number;
      bidSize: number;
      askSize: number;
      volProfile: number;
      isLast: boolean;
      isInsideBid: boolean;
      isInsideAsk: boolean;
      isVwap: boolean;
    }[] = [];

    for (let offset = 5; offset >= -5; offset--) {
      const price = Number((center + offset * tickSize).toFixed(precision));
      const dist = Math.abs(offset);
      const wave = Math.abs(Math.round(price * 100)) % 19;
      const whaleBoost = dist === 3 && wave > 11 ? 34 : dist === 4 && wave < 6 ? 26 : 0;
      const askSize =
        offset > 0
          ? offset === 1 && activeQuote?.askSize
            ? Math.max(6, Math.min(180, activeQuote.askSize))
            : Math.max(6, 36 - dist * 3 + wave + whaleBoost)
          : 0;
      const bidSize =
        offset < 0
          ? offset === -1 && activeQuote?.bidSize
            ? Math.max(6, Math.min(180, activeQuote.bidSize))
            : Math.max(6, 40 - dist * 3 + wave + whaleBoost)
          : 0;

      // Bell-shaped intraday volume profile centered near VWAP/LTP with micro-nodes
      const vwapDist = Math.abs(price - vwapPx) / tickSize;
      const volProfile = Math.round(
        Math.max(45, 320 * Math.exp(-(vwapDist * vwapDist) / 14) + (wave * 9))
      );

      rawLevels.push({
        price,
        bidSize,
        askSize,
        volProfile,
        isLast: offset === 0,
        isInsideBid: offset === -1,
        isInsideAsk: offset === 1,
        isVwap: Math.abs(price - vwapPx) < tickSize * 0.55,
      });
    }

    // Cumulative ask builds upward from inside ask (index 4 -> 0), cumulative bid builds downward from inside bid (index 6 -> 10)
    let runAsk = 0;
    const cumAsks = new Array<number>(rawLevels.length).fill(0);
    for (let i = rawLevels.length - 1; i >= 0; i--) {
      if (rawLevels[i].askSize > 0) {
        runAsk += rawLevels[i].askSize;
        cumAsks[i] = runAsk;
      }
    }
    let runBid = 0;
    const cumBids = new Array<number>(rawLevels.length).fill(0);
    for (let i = 0; i < rawLevels.length; i++) {
      if (rawLevels[i].bidSize > 0) {
        runBid += rawLevels[i].bidSize;
        cumBids[i] = runBid;
      }
    }

    const maxBookSize = Math.max(
      1,
      ...rawLevels.map((l) => Math.max(l.bidSize, l.askSize))
    );
    const maxVolProfile = Math.max(1, ...rawLevels.map((l) => l.volProfile));
    const totalBid = rawLevels.reduce((s, l) => s + l.bidSize, 0);
    const totalAsk = rawLevels.reduce((s, l) => s + l.askSize, 0);
    const totalDepth = Math.max(1, totalBid + totalAsk);

    const levels = rawLevels.map((l, idx) => ({
      ...l,
      cumBid: cumBids[idx],
      cumAsk: cumAsks[idx],
      bidHeatPct: l.bidSize > 0 ? Math.min(100, (l.bidSize / maxBookSize) * 100) : 0,
      askHeatPct: l.askSize > 0 ? Math.min(100, (l.askSize / maxBookSize) * 100) : 0,
      volPct: Math.min(100, (l.volProfile / maxVolProfile) * 100),
      isPoc: l.volProfile === maxVolProfile,
      isWhaleBid: l.bidSize >= maxBookSize * 0.78,
      isWhaleAsk: l.askSize >= maxBookSize * 0.78,
    }));

    return {
      levels,
      precision,
      tickSize,
      vwapPx,
      totalBid,
      totalAsk,
      bidPressurePct: (totalBid / totalDepth) * 100,
      askPressurePct: (totalAsk / totalDepth) * 100,
      spreadTicks: 2,
    };
  }, [activeQuote?.last, activeQuote?.vwap, activeQuote?.bidSize, activeQuote?.askSize, activeAsset, bars]);

  const handleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(col === 'symbol');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 p-3 min-h-[calc(100vh-140px)]">
      {/* Left Column: Multi-Asset Universe Screener (hidden in Focus Mode) */}
      {!overlays.focusMode && (
      <div className="xl:col-span-5 bg-[#080808] border border-[#261D10] flex flex-col">
        <div className="px-3 py-2 border-b border-[#261D10] flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold tracking-wider text-[#FF9900]">
            MULTI-ASSET SCREENER &amp; L1 FEED
          </h2>
          <div className="flex items-center gap-1 bg-[#110D07] p-0.5 border border-[#2A2012]">
            {(['ALL', 'FUTURES', 'EQUITY', 'ETF', 'CRYPTO', 'FOREX'] as const).map((cf) => (
              <button
                key={cf}
                onClick={() => setClassFilter(cf)}
                className={`px-2 py-0.5 font-mono text-[10px] cursor-pointer whitespace-nowrap ${
                  classFilter === cf
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                {cf}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Watchlist Groups Strip */}
        {watchlists.length > 0 && (
          <div className="px-3 py-1.5 border-b border-[#1A140B] bg-[#0B0804] flex flex-wrap items-center gap-1 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => setActiveWatchlistId('ALL')}
              className={`px-2 py-0.5 cursor-pointer border ${
                activeWatchlistId === 'ALL'
                  ? 'bg-[#38BDF8] border-[#7DD3FC] text-black font-bold'
                  : 'bg-[#12100C] border-[#2E2313] text-[#BFB095] hover:text-[#FFD400]'
              }`}
            >
              ALL
            </button>
            {watchlists.map((w) => {
              const isAct = activeWatchlistId === w.id;
              return (
                <div key={w.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setActiveWatchlistId(w.id)}
                    className={`px-2 py-0.5 cursor-pointer border ${
                      isAct
                        ? 'bg-[#38BDF8] border-[#7DD3FC] text-black font-bold'
                        : 'bg-[#12100C] border-[#2E2313] text-[#BFB095] hover:text-[#FFD400]'
                    }`}
                  >
                    {w.name} ({w.symbols.length})
                  </button>
                  {isAct && !w.builtIn && onDeleteWatchlist && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteWatchlist(w.id);
                        setActiveWatchlistId('ALL');
                      }}
                      title="Delete watchlist"
                      className="px-1 py-0.5 bg-[#2A0B0B] border border-l-0 border-[#7F1D1D] text-[#FCA5A5] cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
            {activeWatchlistId !== 'ALL' && onToggleWatchlistSymbol && (() => {
              const wl = watchlists.find((w) => w.id === activeWatchlistId);
              if (!wl || wl.builtIn) return null;
              const has = wl.symbols.includes(selectedSymbol);
              return (
                <button
                  type="button"
                  onClick={() => onToggleWatchlistSymbol(wl.id, selectedSymbol)}
                  className="px-1.5 py-0.5 bg-[#1D1508] border border-[#FF9900] text-[#FFD400] font-bold cursor-pointer"
                >
                  {has ? `- ${selectedSymbol}` : `+ ${selectedSymbol}`}
                </button>
              );
            })()}
            {onCreateWatchlist && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newWlName.trim().toUpperCase();
                  if (!clean) return;
                  onCreateWatchlist(clean);
                  setNewWlName('');
                }}
                className="inline-flex items-center gap-1 ml-auto"
              >
                <input
                  type="text"
                  value={newWlName}
                  onChange={(e) => setNewWlName(e.target.value)}
                  placeholder="+ New list"
                  maxLength={18}
                  className="w-20 bg-[#120E08] border border-[#3B280E] px-1.5 py-0.5 text-[#FFD400] placeholder-[#8F826B] focus:outline-none focus:border-[#38BDF8]"
                />
                <button
                  type="submit"
                  className="px-1.5 py-0.5 bg-[#141E2B] border border-[#38BDF8] text-[#7DD3FC] font-bold cursor-pointer"
                >
                  ADD
                </button>
              </form>
            )}
          </div>
        )}

        <div className="px-3 py-2 border-b border-[#1A140B] flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-[#8C734B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ticker, name, or sector..."
            className="w-full bg-transparent text-[#FFD000] placeholder-[#5B482C] font-mono text-xs focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse font-mono text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                <th className="py-2 px-2.5">
                  <button onClick={() => handleSort('symbol')} className="flex items-center gap-1 cursor-pointer hover:text-[#FF9900]">
                    TICKER <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-2 text-right">
                  <button onClick={() => handleSort('last')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]">
                    LAST <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-2 text-right">BID / ASK</th>
                <th className="py-2 px-2 text-right">
                  <button onClick={() => handleSort('changePct')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]">
                    CHG% <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-2 text-right">
                  <button onClick={() => handleSort('annualVol')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]">
                    VOL <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-2.5 text-right">
                  <button onClick={() => handleSort('beta')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]">
                    BETA <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map((asset) => {
                const q = quotes[asset.symbol];
                const isSel = asset.symbol === selectedSymbol;
                const up = (q?.changePct ?? 0) >= 0;
                return (
                  <tr
                    key={asset.symbol}
                    onClick={() => onSelectSymbol(asset.symbol)}
                    className={`border-b border-[#16110A] cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[#211606] text-[#FFD000]'
                        : 'hover:bg-[#120E08] text-[#E5E5E5]'
                    }`}
                  >
                    <td className="py-2 px-2.5">
                      <div className="font-bold text-[#FF9900]">{asset.symbol}</div>
                      <div className="text-[10px] text-[#7D6644] truncate max-w-[115px]">{asset.sector}</div>
                    </td>
                    <td className="py-2 px-2 text-right font-semibold">
                      {(q?.last ?? asset.basePrice).toLocaleString('en-US', {
                        minimumFractionDigits: asset.forexSpec?.decimals ?? 2,
                        maximumFractionDigits: asset.forexSpec?.decimals ?? 2,
                      })}
                    </td>
                    <td className="py-2 px-2 text-right text-[#A88654]">
                      {q
                        ? `${q.bid.toFixed(asset.forexSpec?.decimals ?? 2)}/${q.ask.toFixed(asset.forexSpec?.decimals ?? 2)}`
                        : '--'}
                    </td>
                    <td className={`py-2 px-2 text-right font-semibold ${up ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {q ? `${up ? '+' : ''}${q.changePct.toFixed(2)}%` : '0.00%'}
                    </td>
                    <td className="py-2 px-2 text-right text-[#38BDF8]">
                      {(asset.annualVol * 100).toFixed(0)}%
                    </td>
                    <td className="py-2 px-2.5 text-right text-[#D4D4D4]">
                      {asset.beta.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Cross-Asset Pearson Correlation Matrix */}
        <div className="border-t border-[#261D10] p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display text-xs font-bold tracking-wider text-[#FF9900]">
              180D LOG-RETURN CORRELATION MATRIX
            </h3>
            <span className="font-mono text-[10px] text-[#8C734B]">PEARSON R</span>
          </div>
          {corrData ? (
            <div className="overflow-x-auto">
              <table className="w-full font-mono text-[10px] tabular-nums border-collapse">
                <thead>
                  <tr>
                    <th className="p-1 text-left text-[#8C734B]" />
                    {corrData.symbols.map((s) => (
                      <th key={s} className="p-1 text-center text-[#FFD000] font-semibold">
                        {s.replace('-USD', '')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {corrData.symbols.map((rowSym, rIdx) => (
                    <tr key={rowSym}>
                      <td className="p-1 font-semibold text-[#FF9900]">{rowSym.replace('-USD', '')}</td>
                      {corrData.matrix[rIdx].map((val, cIdx) => {
                        const bg =
                          rIdx === cIdx
                            ? 'bg-[#2B2112] text-[#FFD000]'
                            : val >= 0.6
                            ? 'bg-[#063B20] text-[#4ADE80]'
                            : val >= 0.25
                            ? 'bg-[#0A2416] text-[#86EFAC]'
                            : val <= -0.15
                            ? 'bg-[#3F1111] text-[#FCA5A5]'
                            : 'bg-[#121212] text-[#A3A3A3]';
                        return (
                          <td key={cIdx} className={`p-1 text-center border border-black ${bg}`}>
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-28 flex items-center justify-center font-mono text-xs text-[#7D6644]">
              Computing multi-asset correlation matrix...
            </div>
          )}
        </div>
      </div>
      )}

      {/* Right Column: Security Terminal & Quantitative Charting */}
      <div className={`${overlays.focusMode ? 'xl:col-span-12' : 'xl:col-span-7'} flex flex-col gap-3`}>
        {/* Instrument Header + Actions */}
        <div className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-baseline gap-3">
              <h1 className="font-display text-2xl font-bold text-[#FF9900] tracking-wide">
                {selectedSymbol}
              </h1>
              <span className="font-mono text-xs text-[#A88654]">
                {activeAsset?.name ?? 'Custom Instrument'} · {activeAsset?.sector ?? 'MARKET'}
              </span>
            </div>
            <div className="flex items-center gap-4 mt-1 font-mono text-xs tabular-nums">
              <span className="text-lg font-bold text-[#F3F4F6]">
                {activeAsset?.forexSpec ? '' : '$'}
                {(activeQuote?.last ?? bars[bars.length - 1]?.close ?? 0).toLocaleString('en-US', {
                  minimumFractionDigits: activeAsset?.forexSpec?.decimals ?? 2,
                  maximumFractionDigits: activeAsset?.forexSpec?.decimals ?? 2,
                })}
              </span>
              {activeQuote && (
                <span className={activeQuote.change >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                  {activeQuote.change >= 0 ? '+' : ''}
                  {activeQuote.change.toFixed(activeAsset?.forexSpec?.decimals ?? 2)} ({activeQuote.changePct >= 0 ? '+' : ''}
                  {activeQuote.changePct.toFixed(2)}%)
                </span>
              )}
              <span className="text-[#8C734B]">
                VWAP{' '}
                <span className="text-[#38BDF8]">
                  {activeQuote ? activeQuote.vwap.toFixed(activeAsset?.forexSpec?.decimals ?? 2) : '--'}
                </span>
              </span>
              {activeAsset?.futuresSpec && (
                <span className="text-[#FFD000]">
                  CME {activeAsset.futuresSpec.contractCode} · TICK ${activeAsset.futuresSpec.tickValue.toFixed(2)} · PT ${activeAsset.futuresSpec.pointValue}
                </span>
              )}
              {activeAsset?.forexSpec && (
                <span className="text-[#FFD000]">
                  SPOT FX {activeAsset.forexSpec.base}/{activeAsset.forexSpec.quote} · PIP {activeAsset.forexSpec.pipSize} · SPRD ~{activeAsset.forexSpec.typicalSpreadPips}p
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Timeframe Segmented Buttons */}
            <div className="flex items-center bg-[#120E08] border border-[#2E2313] p-0.5 font-mono text-[11px]">
              {(['1D', '1H', '15M'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => onChangeTimeframe(tf)}
                  className={`px-2.5 py-1 cursor-pointer whitespace-nowrap ${
                    timeframe === tf
                      ? 'bg-[#FF9900] text-black font-bold'
                      : 'text-[#A88654] hover:text-[#FF9900]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, showEma: !overlays.showEma })}
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.showEma
                  ? 'bg-[#102230] border-[#38BDF8] text-[#38BDF8]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              EMA
            </button>
            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, showBb: !overlays.showBb })}
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.showBb
                  ? 'bg-[#201733] border-[#A78BFA] text-[#C4B5FD]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              BOLL
            </button>
            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, showVwap: !overlays.showVwap })}
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.showVwap
                  ? 'bg-[#082436] border-[#38BDF8] text-[#7DD3FC]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              VWAP
            </button>
            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, showPdhPdl: !overlays.showPdhPdl })}
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.showPdhPdl
                  ? 'bg-[#2C140F] border-[#FF6B4A] text-[#FCA5A5]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              PDH/L
            </button>
            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, showOrb: !overlays.showOrb })}
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.showOrb
                  ? 'bg-[#2A2207] border-[#FFD400] text-[#FFD400]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              ORB
            </button>
            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, showVolProfile: !overlays.showVolProfile })}
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.showVolProfile
                  ? 'bg-[#291A06] border-[#FF9900] text-[#FF9900]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              VPOC
            </button>
            <button
              type="button"
              onClick={() => setEnableRuler((v) => !v)}
              title="Click entry and stop prices on the chart to project 1R / 2R / 3R targets"
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                enableRuler
                  ? 'bg-[#072E1B] border-[#00D26A] text-[#4AF6C3]'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              R:R
            </button>
            <button
              type="button"
              onClick={() => setDualMode((v) => !v)}
              title="View two correlated tickers side-by-side to spot divergence"
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                dualMode
                  ? 'bg-[#07293D] border-[#38BDF8] text-[#7DD3FC] font-bold'
                  : 'bg-[#0E0E0E] border-[#262626] text-[#BFB095]'
              }`}
            >
              DUAL
            </button>
            <button
              type="button"
              onClick={() => onChangeOverlays({ ...overlays, focusMode: !overlays.focusMode })}
              title="Expand chart, DOM, and heatmap across full screen width"
              className={`px-2 py-1 font-mono text-[10.5px] border cursor-pointer whitespace-nowrap ${
                overlays.focusMode
                  ? 'bg-[#FF9900] border-[#FFD400] text-black font-bold'
                  : 'bg-[#14100A] border-[#4F330B] text-[#FFD400]'
              }`}
            >
              {overlays.focusMode ? 'EXIT FOCUS' : 'FOCUS'}
            </button>
            <button
              onClick={() => onSendToBacktest(selectedSymbol)}
              className="bb-keycap px-3 py-1 bg-[#FF9900] hover:bg-[#FFA928] text-black font-mono text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>BACKTEST {selectedSymbol}</span>
            </button>
          </div>
        </div>

        {/* Saved Price Levels & Dual-Chart Toolbar */}
        <div className="bg-[#0A0805] border border-[#261D10] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
          <form onSubmit={handleAddLevel} className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#F5D0FE] font-bold">LEVELS ({selectedSymbol}):</span>
            <input
              type="number"
              step="0.25"
              value={levelInput}
              onChange={(e) => setLevelInput(e.target.value)}
              placeholder={activeQuote ? activeQuote.last.toFixed(2) : 'Price'}
              className="w-24 bg-[#140F08] border border-[#4F330B] px-1.5 py-0.5 text-[#F2F2F2] tabular-nums focus:outline-none focus:border-[#E879F9]"
            />
            <button
              type="submit"
              className="px-2 py-0.5 bg-[#2A0F30] border border-[#E879F9] text-[#F5D0FE] font-bold cursor-pointer"
            >
              + PIN
            </button>
            {activeSavedLevels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() =>
                  setSavedLevelsMap((prev) => ({
                    ...prev,
                    [selectedSymbol]: (prev[selectedSymbol] ?? []).filter((v) => v !== lvl),
                  }))
                }
                title="Click to remove saved level"
                className="px-1.5 py-0.5 bg-[#190B1C] border border-[#86198F] text-[#F5D0FE] hover:border-[#FF433D] cursor-pointer tabular-nums"
              >
                {lvl.toFixed(lvl > 1000 ? 1 : 2)} ×
              </button>
            ))}
          </form>

          {dualMode && (
            <div className="flex items-center gap-2">
              <span className="text-[#38BDF8] font-bold">COMPARE:</span>
              <select
                value={compareSymbol}
                onChange={(e) => setCompareSymbol(e.target.value)}
                className="bg-[#140F08] border border-[#38BDF8] px-1.5 py-0.5 text-[#7DD3FC]"
              >
                {assets.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol}
                  </option>
                ))}
              </select>
              {activeQuote && quotes[compareSymbol] && (() => {
                const aUp = activeQuote.changePct >= 0;
                const bUp = quotes[compareSymbol].changePct >= 0;
                const diff = activeQuote.changePct - quotes[compareSymbol].changePct;
                return (
                  <span
                    className={`font-bold ${
                      aUp !== bUp ? 'text-[#FFD400]' : 'text-[#BFB095]'
                    }`}
                  >
                    {aUp !== bUp ? 'DIVERGENCE · ' : ''}SPREAD {diff >= 0 ? '+' : ''}
                    {diff.toFixed(2)}%
                  </span>
                );
              })()}
            </div>
          )}
        </div>

        {/* Safety-Gated Hotkey Scalper & Open Position Bracket Bar */}
        <div className="bg-[#080705] border border-[#261D10] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleHotkeys && (
              <button
                type="button"
                onClick={() => onToggleHotkeys(!hotkeysEnabled)}
                title="Arm or disarm Shift+B/S/F/C keyboard execution hotkeys"
                className={`px-2 py-0.5 border font-bold cursor-pointer ${
                  hotkeysEnabled
                    ? 'bg-[#3B0B0B] border-[#FF433D] text-[#FCA5A5]'
                    : 'bg-[#121212] border-[#383838] text-[#BFB095]'
                }`}
              >
                {hotkeysEnabled ? 'HOTKEYS: ARMED' : 'HOTKEYS: SAFE'}
              </button>
            )}
            {onQuickOrder && (
              <>
                <button
                  type="button"
                  onClick={() => onQuickOrder('BUY')}
                  className="px-2 py-0.5 bg-[#062E18] border border-[#00D26A] text-[#4AF6C3] hover:bg-[#0B4A28] font-bold cursor-pointer"
                >
                  BUY [⇧B]
                </button>
                <button
                  type="button"
                  onClick={() => onQuickOrder('SELL')}
                  className="px-2 py-0.5 bg-[#330B0B] border border-[#FF433D] text-[#FCA5A5] hover:bg-[#4F1111] font-bold cursor-pointer"
                >
                  SELL [⇧S]
                </button>
              </>
            )}
            {onFlattenAll && (
              <button
                type="button"
                onClick={onFlattenAll}
                className="px-2 py-0.5 bg-[#2A1C05] border border-[#FF9900] text-[#FFD400] hover:bg-[#FF9900] hover:text-black font-bold cursor-pointer"
              >
                FLAT [⇧F]
              </button>
            )}
            {onCancelAllOrders && (
              <button
                type="button"
                onClick={onCancelAllOrders}
                className="px-2 py-0.5 bg-[#121212] border border-[#4F330B] text-[#BFB095] hover:text-[#FFD400] cursor-pointer"
              >
                CXL ALL [⇧C]
              </button>
            )}
            {hotkeyFeedback && (
              <span className="text-[#38BDF8] font-bold ml-1">{hotkeyFeedback}</span>
            )}
          </div>

          {positionBracket && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#FFD400] font-bold">
                {positionBracket.side} {positionBracket.qty} @ {positionBracket.entry.toFixed(2)}
              </span>
              <span
                className={`font-bold ${
                  positionBracket.unrealizedPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'
                }`}
              >
                {positionBracket.unrealizedPnl >= 0 ? '+' : '-'}$
                {Math.abs(positionBracket.unrealizedPnl).toFixed(2)}
              </span>
              {onMoveStopToBreakeven && (
                <button
                  type="button"
                  onClick={onMoveStopToBreakeven}
                  className="px-2 py-0.5 bg-[#07293D] border border-[#38BDF8] text-[#7DD3FC] hover:bg-[#0B3C59] font-bold cursor-pointer"
                >
                  MOVE SL → BE
                </button>
              )}
            </div>
          )}
        </div>

        {/* Candlestick Chart Panel (Single or Dual Split) */}
        <div className={dualMode ? 'grid grid-cols-1 lg:grid-cols-2 gap-3' : ''}>
          <div className="bg-[#080808] border border-[#261D10]">
            {barsLoading ? (
              <div className="h-[380px] flex items-center justify-center font-mono text-xs text-[#FF9900]">
                Loading {selectedSymbol} {timeframe} market series...
              </div>
            ) : (
              <CandlestickChart
                bars={bars}
                symbol={selectedSymbol}
                showEma={overlays.showEma}
                showBollinger={overlays.showBb}
                showVwap={overlays.showVwap}
                showPdhPdl={overlays.showPdhPdl}
                showOrb={overlays.showOrb}
                showVolProfile={overlays.showVolProfile}
                enableRuler={enableRuler}
                savedLevels={activeSavedLevels}
                positionBracket={positionBracket}
                height={dualMode ? 330 : overlays.focusMode ? 430 : 370}
              />
            )}
          </div>

          {dualMode && (
            <div className="bg-[#080808] border border-[#261D10]">
              {compareLoading ? (
                <div className="h-[330px] flex items-center justify-center font-mono text-xs text-[#38BDF8]">
                  Loading {compareSymbol} {timeframe} comparison...
                </div>
              ) : (
                <CandlestickChart
                  bars={compareBars}
                  symbol={compareSymbol}
                  showEma={overlays.showEma}
                  showBollinger={overlays.showBb}
                  showVwap={overlays.showVwap}
                  showPdhPdl={overlays.showPdhPdl}
                  showOrb={overlays.showOrb}
                  showVolProfile={false}
                  savedLevels={savedLevelsMap[compareSymbol] ?? []}
                  height={330}
                />
              )}
            </div>
          )}
        </div>

        {/* Quantitative Factor Telemetry Grid */}
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-3">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#FF9900]" />
              <h3 className="font-display text-sm font-bold tracking-wider text-[#FF9900]">
                QUANTITATIVE STATISTICAL PROFILE ({bars.length} BARS · {timeframe})
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[#8C734B]">REAL-TIME DIAGNOSTICS</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono tabular-nums">
            <div className="border-r border-[#1A140B] pr-2">
              <div className="text-[10px] text-[#8C734B]">PERIOD RETURN</div>
              <div
                className={`text-sm font-bold mt-0.5 ${
                  (quantStats?.totalRet ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'
                }`}
              >
                {quantStats ? `${quantStats.totalRet >= 0 ? '+' : ''}${quantStats.totalRet.toFixed(2)}%` : '--'}
              </div>
            </div>
            <div className="border-r border-[#1A140B] pr-2">
              <div className="text-[10px] text-[#8C734B]">20-BAR REALIZED VOL</div>
              <div className="text-sm font-bold text-[#38BDF8] mt-0.5">
                {quantStats ? `${quantStats.realizedVol20.toFixed(2)}%` : '--'}
              </div>
            </div>
            <div className="border-r border-[#1A140B] pr-2">
              <div className="text-[10px] text-[#8C734B]">BUY-HOLD SHARPE</div>
              <div className="text-sm font-bold text-[#FFD000] mt-0.5">
                {quantStats ? quantStats.sharpe.toFixed(2) : '--'}
              </div>
            </div>
            <div className="border-r border-[#1A140B] pr-2">
              <div className="text-[10px] text-[#8C734B]">MAX DRAWDOWN</div>
              <div className="text-sm font-bold text-[#FF3B30] mt-0.5">
                {quantStats ? `${quantStats.maxDd.toFixed(2)}%` : '--'}
              </div>
            </div>
            <div className="border-r border-[#1A140B] pr-2">
              <div className="text-[10px] text-[#8C734B]">WILDER RSI (14)</div>
              <div className="text-sm font-bold text-[#E5E5E5] mt-0.5">
                {quantStats ? quantStats.rsi14.toFixed(1) : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">ATR (14)</div>
              <div className="text-sm font-bold text-[#FF9900] mt-0.5">
                {quantStats ? `$${quantStats.atr14.toFixed(2)}` : '--'}
              </div>
            </div>
          </div>
        </div>

        {/* Institutional L2 Depth of Market (DOM) Ladder & Live Desk Wire */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 bg-gradient-to-br from-[#140D04] via-[#080603] to-[#120A03] border border-[#7A4B0C] shadow-[inset_0_1px_0_rgba(255,153,0,0.28),0_0_24px_rgba(255,153,0,0.08)] p-3 font-mono text-[11px] tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#2E1A04] via-[#1C1104] to-[#2B1703] border border-[#6E440B] px-2.5 py-1.5 mb-2">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                  L2 DEPTH OF MARKET · {selectedSymbol}
                </h3>
                <span className="px-1.5 py-0.5 bg-[#071E29] border border-[#00B8FF]/70 text-[#38BDF8] text-[9px] font-bold">
                  VWAP {marketDom.vwapPx.toFixed(marketDom.precision)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {onMaximizeDom && (
                  <button
                    type="button"
                    onClick={onMaximizeDom}
                    title="Maximize L2 Depth of Market"
                    className="px-1.5 py-0.5 bg-[#1C1205] border border-[#FF9900] text-[#FFD000] text-[10px] font-bold hover:bg-[#FF9900] hover:text-black flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>MAX</span>
                  </button>
                )}
                {onOpenDomTrade && (
                  <button
                    type="button"
                    onClick={onOpenDomTrade}
                    className="px-2 py-0.5 bg-[#FF9900] border border-[#FFD000] text-black text-[10px] font-bold hover:bg-[#FFB000] cursor-pointer"
                  >
                    TRADE [F7]
                  </button>
                )}
              </div>
            </div>

            {/* Bloomberg Order Book Imbalance Meter */}
            <div className="bg-gradient-to-r from-[#072112] via-[#140D05] to-[#2B0807] border border-[#4F330B] px-2.5 py-1.5 mb-2">
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-[#00E676] font-bold">
                  BID Σ {marketDom.totalBid} ({marketDom.bidPressurePct.toFixed(0)}%)
                </span>
                <span
                  className={`font-bold px-1.5 py-0.2 border ${
                    marketDom.bidPressurePct >= 52
                      ? 'bg-[#06381D] border-[#00D26A] text-[#6EE7B7]'
                      : marketDom.askPressurePct >= 52
                      ? 'bg-[#450A0A] border-[#FF3B30] text-[#FCA5A5]'
                      : 'bg-[#261705] border-[#FF9900] text-[#FFD000]'
                  }`}
                >
                  {marketDom.bidPressurePct >= 52
                    ? `BUY IMB ${(marketDom.totalBid / Math.max(1, marketDom.totalAsk)).toFixed(2)}x`
                    : marketDom.askPressurePct >= 52
                    ? `SELL IMB ${(marketDom.totalAsk / Math.max(1, marketDom.totalBid)).toFixed(2)}x`
                    : 'BALANCED BOOK'}
                </span>
                <span className="text-[#FF453A] font-bold">
                  ASK Σ {marketDom.totalAsk} ({marketDom.askPressurePct.toFixed(0)}%)
                </span>
              </div>
              <div className="h-2 w-full bg-[#120C04] flex overflow-hidden border border-[#54360C]">
                <div
                  className="h-full bg-gradient-to-r from-[#008A45] via-[#00D26A] to-[#00FFA3] transition-all duration-300"
                  style={{ width: `${marketDom.bidPressurePct}%` }}
                />
                <div className="w-[2px] h-full bg-[#FF9900]" />
                <div
                  className="h-full bg-gradient-to-r from-[#FF9900] via-[#FF3B30] to-[#B91C1C] transition-all duration-300"
                  style={{ width: `${marketDom.askPressurePct}%` }}
                />
              </div>
            </div>

            <div className="border border-[#5C3A0B] bg-[#070503] mb-2">
              <div className="grid grid-cols-[40px_1fr_92px_1fr_64px] bg-gradient-to-r from-[#241605] via-[#1B1104] to-[#241605] border-b border-[#6E440B] text-[9px] font-bold tracking-wider py-1">
                <div className="px-1 text-center text-[#38BDF8]">CUM</div>
                <div className="px-2 text-left text-[#00D26A]">BID DEPTH</div>
                <div className="px-1 text-center text-[#FF9900] border-x border-[#4F330B]">PRICE</div>
                <div className="px-2 text-right text-[#FF453A]">ASK DEPTH</div>
                <div className="px-1.5 text-right text-[#FFD000]">VP / POC</div>
              </div>
              {marketDom.levels.map((lvl) => (
                <div
                  key={lvl.price}
                  className={`grid grid-cols-[40px_1fr_92px_1fr_64px] items-center border-b border-[#241809] text-[10px] ${
                    lvl.isLast
                      ? 'bg-gradient-to-r from-[#4A2800] via-[#6B3B00] to-[#4A2800]'
                      : lvl.isInsideBid
                      ? 'bg-gradient-to-r from-[#062E19] via-[#07361E] to-[#120D05]'
                      : lvl.isInsideAsk
                      ? 'bg-gradient-to-r from-[#120D05] via-[#3B0909] to-[#450A0A]'
                      : lvl.askSize > 0
                      ? 'bg-gradient-to-r from-[#0F0A05] via-[#170B08] to-[#290908]'
                      : 'bg-gradient-to-r from-[#062112] via-[#0B140C] to-[#120D05]'
                  }`}
                >
                  {/* Cumulative Liquidity Column */}
                  <div className="px-1 py-0.5 text-center text-[9px] bg-[#120C05]/85 h-full flex items-center justify-center">
                    {lvl.cumBid > 0 ? (
                      <span className="text-[#00E676] font-semibold">{lvl.cumBid}</span>
                    ) : lvl.cumAsk > 0 ? (
                      <span className="text-[#FF8552] font-semibold">{lvl.cumAsk}</span>
                    ) : (
                      <span className="text-[#5C4422]">--</span>
                    )}
                  </div>

                  {/* Bid Liquidity Heatmap Bar (Right-Aligned toward center price) */}
                  <div
                    className={`relative h-full py-0.5 px-1.5 flex items-center justify-between overflow-hidden border-l border-[#2B1D0A] ${
                      lvl.bidSize > 0 ? 'bg-[#072616]/75' : 'bg-[#0D0905]/70'
                    }`}
                  >
                    {lvl.bidSize > 0 ? (
                      <>
                        <div
                          className={`absolute inset-y-0 right-0 transition-all duration-200 ${
                            lvl.isWhaleBid
                              ? 'bg-gradient-to-l from-[#00FFA3]/65 via-[#00D26A]/45 to-[#FF9900]/20 border-l-2 border-l-[#FFD000]'
                              : 'bg-gradient-to-l from-[#00D26A]/55 via-[#00994D]/35 to-[#064E3B]/20'
                          }`}
                          style={{ width: `${lvl.bidHeatPct}%` }}
                        />
                        <span className="relative z-10 text-[8px] font-bold">
                          {lvl.isWhaleBid ? (
                            <span className="px-1 bg-[#1C1304] border border-[#FFD000] text-[#FFD000]">
                              BLK
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={`relative z-10 font-bold ${
                            lvl.isInsideBid || lvl.isWhaleBid ? 'text-[#A7F3D0]' : 'text-[#34D399]'
                          }`}
                        >
                          {lvl.bidSize}
                        </span>
                      </>
                    ) : (
                      <span className="text-[#4A3519] w-full text-right">·</span>
                    )}
                  </div>

                  {/* Center Price Column (Bloomberg Orange LTP, Emerald Bid, Crimson Ask, Cyan VWAP) */}
                  <div
                    className={`px-1 py-0.5 h-full text-center font-bold border-x flex items-center justify-center gap-1 ${
                      lvl.isLast
                        ? 'text-black bg-gradient-to-r from-[#FF9900] via-[#FFB800] to-[#FF9900] border-[#FFE066] shadow-[0_0_12px_rgba(255,153,0,0.55)]'
                        : lvl.isInsideBid
                        ? 'text-[#ECFDF5] bg-gradient-to-r from-[#007A3D] to-[#00994D] border-[#00D26A]'
                        : lvl.isInsideAsk
                        ? 'text-[#FEF2F2] bg-gradient-to-r from-[#B91C1C] to-[#DC2626] border-[#FF453A]'
                        : lvl.isVwap
                        ? 'text-white bg-gradient-to-r from-[#005B82] to-[#0284C7] border-[#38BDF8]'
                        : 'text-[#FFD000] bg-[#160F06] border-[#3B280E]'
                    }`}
                  >
                    {lvl.isLast && <span className="text-[8px] text-black">▶</span>}
                    <span>{lvl.price.toFixed(marketDom.precision)}</span>
                    {lvl.isVwap && !lvl.isLast && (
                      <span className="text-[7px] px-0.5 bg-[#00B8FF] text-black font-bold">VW</span>
                    )}
                  </div>

                  {/* Ask Liquidity Heatmap Bar (Left-Aligned from center price) */}
                  <div
                    className={`relative h-full py-0.5 px-1.5 flex items-center justify-between overflow-hidden border-r border-[#2B1D0A] ${
                      lvl.askSize > 0 ? 'bg-[#290908]/75' : 'bg-[#0D0905]/70'
                    }`}
                  >
                    {lvl.askSize > 0 ? (
                      <>
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                            lvl.isWhaleAsk
                              ? 'bg-gradient-to-r from-[#FF3B30]/65 via-[#FF9900]/45 to-[#FFD000]/20 border-r-2 border-r-[#FFD000]'
                              : 'bg-gradient-to-r from-[#FF3B30]/55 via-[#DC2626]/35 to-[#7F1D1D]/20'
                          }`}
                          style={{ width: `${lvl.askHeatPct}%` }}
                        />
                        <span
                          className={`relative z-10 font-bold ${
                            lvl.isInsideAsk || lvl.isWhaleAsk ? 'text-[#FECDD3]' : 'text-[#FCA5A5]'
                          }`}
                        >
                          {lvl.askSize}
                        </span>
                        <span className="relative z-10 text-[8px] font-bold">
                          {lvl.isWhaleAsk ? (
                            <span className="px-1 bg-[#1C1304] border border-[#FFD000] text-[#FFD000]">
                              BLK
                            </span>
                          ) : null}
                        </span>
                      </>
                    ) : (
                      <span className="text-[#4A3519] w-full text-left">·</span>
                    )}
                  </div>

                  {/* Volume Profile & POC Column */}
                  <div className="relative h-full py-0.5 px-1.5 flex items-center justify-end overflow-hidden bg-[#140E05]/85">
                    <div
                      className={`absolute inset-y-0.5 left-0.5 ${
                        lvl.isPoc
                          ? 'bg-gradient-to-r from-[#FF9900]/90 to-[#FFD000]/55'
                          : 'bg-gradient-to-r from-[#0284C7]/70 to-[#38BDF8]/30'
                      }`}
                      style={{ width: `${Math.max(10, lvl.volPct * 0.9)}%` }}
                    />
                    <span
                      className={`relative z-10 text-[9px] font-bold ${
                        lvl.isPoc ? 'text-[#FFFBEB]' : 'text-[#BAE6FD]'
                      }`}
                    >
                      {lvl.isPoc ? `POC` : lvl.volProfile}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] bg-[#140E05] border border-[#3B280E] px-2 py-1 mb-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#FF9900] font-bold">■ LTP</span>
                <span className="text-[#00D26A]">■ BBO BID</span>
                <span className="text-[#FF453A]">■ BBO ASK</span>
                <span className="text-[#38BDF8]">■ VWAP</span>
                <span className="text-[#38BDF8]">■ VOL PROFILE</span>
                <span className="text-[#FFD000]">■ POC</span>
              </div>
              <span className="text-[#A88654]">BLK = INSTITUTIONAL SIZE</span>
            </div>

            {activeAsset?.futuresSpec ? (
              <div className="grid grid-cols-2 gap-y-1 text-[10px] pt-0.5">
                <span className="text-[#8C734B]">CONTRACT / TICK</span>
                <span className="text-right text-[#FFD000]">
                  {activeAsset.futuresSpec.exchange} {activeAsset.futuresSpec.contractCode} · ${activeAsset.futuresSpec.tickValue.toFixed(2)}
                </span>
                <span className="text-[#8C734B]">POINT / INIT MARGIN</span>
                <span className="text-right text-[#38BDF8]">
                  ${activeAsset.futuresSpec.pointValue}/PT · ${activeAsset.futuresSpec.initialMargin.toLocaleString()}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-y-1 text-[10px] pt-0.5">
                <span className="text-[#8C734B]">SECTOR / VOL</span>
                <span className="text-right text-[#FFD000]">
                  {activeAsset?.sector ?? '--'} · {activeAsset ? `${(activeAsset.annualVol * 100).toFixed(1)}%` : '--'}
                </span>
                <span className="text-[#8C734B]">BETA / VOLUME</span>
                <span className="text-right text-[#38BDF8]">
                  {activeAsset ? activeAsset.beta.toFixed(2) : '--'} · {activeQuote ? activeQuote.volume.toLocaleString() : '--'}
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col gap-3">
            <TimeAndSalesTape
              symbol={selectedSymbol}
              quote={activeQuote}
              tickSize={marketDom.tickSize}
              compact
            />
            <div className="bg-[#080808] border border-[#261D10] p-3 flex-1 flex flex-col">
            <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-2">
              <div className="flex items-center gap-2">
                <Newspaper className="w-3.5 h-3.5 text-[#FF9900]" />
                <h3 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                  LIVE DESK HEADLINES WIRE
                </h3>
              </div>
              {onOpenNews && (
                <button
                  type="button"
                  onClick={onOpenNews}
                  className="font-mono text-[10px] text-[#38BDF8] hover:underline cursor-pointer"
                >
                  ALL NEWS [F9]
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {newsItems.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  onClick={onOpenNews}
                  className="flex items-baseline justify-between gap-2 border-b border-[#16110A] pb-1 cursor-pointer hover:text-[#FF9900]"
                >
                  <span className="font-sans text-[11px] text-[#D4D4D4] hover:text-[#FF9900] truncate">
                    {item.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#8C734B] shrink-0 uppercase">
                    {item.source.split(' ')[0]} ·{' '}
                    {new Date(item.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}
                  </span>
                </div>
              ))}
              {newsItems.length === 0 && (
                <div className="py-4 text-center font-mono text-[11px] text-[#7D6644]">
                  Polling public financial RSS wires...
                </div>
              )}
            </div>
          </div>
          </div>
        </div>

        {/* Multi-Asset Ticker Heatmap filling remaining vertical space below DOM & News */}
        <TickerHeatmapPanel
          assets={assets}
          quotes={quotes}
          selectedSymbol={selectedSymbol}
          onSelectSymbol={onSelectSymbol}
          onSendToBacktest={onSendToBacktest}
        />
      </div>
    </div>
  );
};
