import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calculator,
  LineChart,
  Radar,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { OHLCVBar, QuoteTick, UniverseAsset, WatchlistGroup } from '../types/quant';
import { calcATR, calcEMA } from '../engine/quantEngine';

interface MarketScannerViewProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  watchlists: WatchlistGroup[];
  onOpenChart: (symbol: string) => void;
  onOpenRiskTicket: (symbol: string) => void;
}

interface ScanRow {
  asset: UniverseAsset;
  last: number;
  changePct: number;
  spreadPct: number;
  vwapDistPct: number;
  atrPct: number;
  orbStatus: 'BREAK UP' | 'BREAK DN' | 'INSIDE' | 'WAIT';
  trend: 'BULL' | 'BEAR' | 'FLAT';
  pdhDistPct: number | null;
  pdlDistPct: number | null;
  score: number;
}

type SortKey =
  | 'symbol'
  | 'last'
  | 'changePct'
  | 'vwapDistPct'
  | 'atrPct'
  | 'pdhDistPct'
  | 'pdlDistPct'
  | 'score';

function computeBarMetrics(bars: OHLCVBar[], last: number) {
  if (bars.length < 25 || last <= 0) {
    return {
      atrPct: 0,
      orbStatus: 'WAIT' as const,
      trend: 'FLAT' as const,
      pdhDistPct: null as number | null,
      pdlDistPct: null as number | null,
    };
  }
  const closes = bars.map((b) => b.close);
  const ema9 = calcEMA(closes, 9);
  const ema21 = calcEMA(closes, 21);
  const atrArr = calcATR(bars, 14);
  const lastAtr = atrArr[atrArr.length - 1] ?? 0;
  const e9 = ema9[ema9.length - 1] ?? last;
  const e21 = ema21[ema21.length - 1] ?? last;

  const trend: 'BULL' | 'BEAR' | 'FLAT' =
    e9 > e21 * 1.0008 && last >= e9
      ? 'BULL'
      : e9 < e21 * 0.9992 && last <= e9
      ? 'BEAR'
      : 'FLAT';

  const dayBounds = new Map<string, { high: number; low: number; startIdx: number; endIdx: number }>();
  bars.forEach((b, i) => {
    const key = b.date.slice(0, 10);
    const cur = dayBounds.get(key);
    if (!cur) dayBounds.set(key, { high: b.high, low: b.low, startIdx: i, endIdx: i });
    else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.endIdx = i;
    }
  });
  const keys = Array.from(dayBounds.keys());
  let pdh: number | null = null;
  let pdl: number | null = null;
  if (keys.length >= 2) {
    const prev = dayBounds.get(keys[keys.length - 2]);
    if (prev) {
      pdh = prev.high;
      pdl = prev.low;
    }
  } else {
    const slice = bars.slice(-40, -10);
    if (slice.length > 0) {
      pdh = Math.max(...slice.map((b) => b.high));
      pdl = Math.min(...slice.map((b) => b.low));
    }
  }

  let orbStatus: 'BREAK UP' | 'BREAK DN' | 'INSIDE' | 'WAIT' = 'INSIDE';
  const lastDay = keys.length > 0 ? dayBounds.get(keys[keys.length - 1]) : undefined;
  if (lastDay) {
    const orbBars = bars.slice(lastDay.startIdx, Math.min(lastDay.endIdx + 1, lastDay.startIdx + 2));
    if (orbBars.length > 0) {
      const oHigh = Math.max(...orbBars.map((b) => b.high));
      const oLow = Math.min(...orbBars.map((b) => b.low));
      if (last > oHigh) orbStatus = 'BREAK UP';
      else if (last < oLow) orbStatus = 'BREAK DN';
      else orbStatus = 'INSIDE';
    }
  }

  return {
    atrPct: (lastAtr / last) * 100,
    orbStatus,
    trend,
    pdhDistPct: pdh && pdh > 0 ? ((last - pdh) / pdh) * 100 : null,
    pdlDistPct: pdl && pdl > 0 ? ((last - pdl) / pdl) * 100 : null,
  };
}

export const MarketScannerView: React.FC<MarketScannerViewProps> = ({
  assets,
  quotes,
  watchlists,
  onOpenChart,
  onOpenRiskTicket,
}) => {
  const [tf, setTf] = useState<'15M' | '1H' | '1D'>('15M');
  const [barsMap, setBarsMap] = useState<Record<string, OHLCVBar[]>>({});
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'ALL' | UniverseAsset['assetClass']>('ALL');
  const [watchlistId, setWatchlistId] = useState<string>('ALL');
  const [orbOnly, setOrbOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortAsc, setSortAsc] = useState(false);
  const [lastScanAt, setLastScanAt] = useState<number>(0);

  const runScan = useCallback(async () => {
    if (assets.length === 0) return;
    setLoading(true);
    const next: Record<string, OHLCVBar[]> = {};
    const batchSize = 6;
    for (let i = 0; i < assets.length; i += batchSize) {
      const batch = assets.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (a) => {
          try {
            const res = await fetch(
              `/api/market/bars?symbol=${encodeURIComponent(a.symbol)}&timeframe=${tf}&limit=80`
            );
            if (res.ok) {
              const json = (await res.json()) as { bars?: OHLCVBar[] };
              if (Array.isArray(json.bars)) next[a.symbol] = json.bars;
            }
          } catch {
            // Skip transient errors per symbol
          }
        })
      );
    }
    setBarsMap(next);
    setLastScanAt(Date.now());
    setLoading(false);
  }, [assets, tf]);

  useEffect(() => {
    void runScan();
  }, [runScan]);

  const rows = useMemo<ScanRow[]>(() => {
    const activeWl =
      watchlistId === 'ALL' ? null : watchlists.find((w) => w.id === watchlistId) ?? null;
    const qLower = search.trim().toUpperCase();

    return assets
      .filter((a) => {
        if (classFilter !== 'ALL' && a.assetClass !== classFilter) return false;
        if (activeWl && !activeWl.symbols.includes(a.symbol)) return false;
        if (
          qLower &&
          !a.symbol.includes(qLower) &&
          !a.name.toUpperCase().includes(qLower) &&
          !a.sector.toUpperCase().includes(qLower)
        ) {
          return false;
        }
        return true;
      })
      .map((asset) => {
        const q = quotes[asset.symbol];
        const bars = barsMap[asset.symbol] ?? [];
        const last = q?.last ?? bars[bars.length - 1]?.close ?? asset.basePrice;
        const vwap = q?.vwap ?? last;
        const changePct = q?.changePct ?? 0;
        const spreadPct = q && q.last > 0 ? ((q.ask - q.bid) / q.last) * 100 : 0;
        const vwapDistPct = vwap > 0 ? ((last - vwap) / vwap) * 100 : 0;
        const bm = computeBarMetrics(bars, last);

        // Composite setup score (0-100)
        let score = 40;
        if (bm.orbStatus === 'BREAK UP' || bm.orbStatus === 'BREAK DN') score += 26;
        if (
          (bm.trend === 'BULL' && changePct > 0) ||
          (bm.trend === 'BEAR' && changePct < 0)
        ) {
          score += 16;
        }
        if (Math.abs(vwapDistPct) >= 0.25) score += 8;
        if (bm.atrPct >= 0.35) score += Math.min(10, Math.round(bm.atrPct * 4));
        score = Math.max(0, Math.min(100, score));

        return {
          asset,
          last,
          changePct,
          spreadPct,
          vwapDistPct,
          atrPct: bm.atrPct,
          orbStatus: bm.orbStatus,
          trend: bm.trend,
          pdhDistPct: bm.pdhDistPct,
          pdlDistPct: bm.pdlDistPct,
          score,
        };
      })
      .filter((r) => (!orbOnly ? true : r.orbStatus === 'BREAK UP' || r.orbStatus === 'BREAK DN'))
      .sort((a, b) => {
        let va: number | string = a.score;
        let vb: number | string = b.score;
        if (sortKey === 'symbol') {
          va = a.asset.symbol;
          vb = b.asset.symbol;
        } else if (sortKey === 'last') {
          va = a.last;
          vb = b.last;
        } else if (sortKey === 'changePct') {
          va = a.changePct;
          vb = b.changePct;
        } else if (sortKey === 'vwapDistPct') {
          va = Math.abs(a.vwapDistPct);
          vb = Math.abs(b.vwapDistPct);
        } else if (sortKey === 'atrPct') {
          va = a.atrPct;
          vb = b.atrPct;
        } else if (sortKey === 'pdhDistPct') {
          va = a.pdhDistPct ?? -999;
          vb = b.pdhDistPct ?? -999;
        } else if (sortKey === 'pdlDistPct') {
          va = a.pdlDistPct ?? 999;
          vb = b.pdlDistPct ?? 999;
        }
        if (typeof va === 'string' && typeof vb === 'string') {
          return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
        }
        return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
      });
  }, [assets, quotes, barsMap, classFilter, watchlistId, watchlists, search, orbOnly, sortKey, sortAsc]);

  const orbBreakCount = useMemo(
    () => rows.filter((r) => r.orbStatus === 'BREAK UP' || r.orbStatus === 'BREAK DN').length,
    [rows]
  );
  const bullCount = useMemo(() => rows.filter((r) => r.trend === 'BULL').length, [rows]);
  const bearCount = useMemo(() => rows.filter((r) => r.trend === 'BEAR').length, [rows]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'symbol');
    }
  };

  return (
    <div className="p-3 space-y-3 min-h-[calc(100vh-140px)] flex flex-col">
      {/* Header & Scanner Controls */}
      <div className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Radar className="w-4 h-4 text-[#FF9900]" />
          <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            MULTI-ASSET MOMENTUM &amp; ORB SCANNER [F12]
          </h1>
          <span className="font-mono text-[10.5px] text-[#BFB095] tabular-nums">
            {rows.length} MATCHED ·{' '}
            <span className="text-[#FFD400]">{orbBreakCount} ORB BREAKS</span> ·{' '}
            <span className="text-[#00D26A]">{bullCount} BULL</span> /{' '}
            <span className="text-[#FF433D]">{bearCount} BEAR</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
          <div className="flex items-center bg-[#120E08] border border-[#2E2313] p-0.5">
            {(['15M', '1H', '1D'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTf(t)}
                className={`px-2 py-0.5 cursor-pointer ${
                  tf === t ? 'bg-[#FF9900] text-black font-bold' : 'text-[#BFB095] hover:text-[#FFD400]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOrbOnly((v) => !v)}
            className={`px-2.5 py-1 border cursor-pointer font-bold ${
              orbOnly
                ? 'bg-[#2A2207] border-[#FFD400] text-[#FFD400]'
                : 'bg-[#0F0F0F] border-[#2E2313] text-[#BFB095]'
            }`}
          >
            ORB BREAKS ONLY
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void runScan()}
            className="bb-keycap px-3 py-1 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'SCANNING...' : 'RESCAN'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#0A0805] border border-[#261D10] px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 bg-[#120E08] border border-[#3B280E] px-2 py-1">
            <Search className="w-3 h-3 text-[#BFB095]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter ticker / sector..."
              className="bg-transparent text-[#FFD400] placeholder-[#8F826B] focus:outline-none w-36"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#110D07] p-0.5 border border-[#2A2012]">
            {(['ALL', 'FUTURES', 'EQUITY', 'ETF', 'CRYPTO', 'FOREX'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setClassFilter(c)}
                className={`px-2 py-0.5 cursor-pointer ${
                  classFilter === c
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#BFB095] hover:text-[#FFD400]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <select
            aria-label="Watchlist Filter"
            value={watchlistId}
            onChange={(e) => setWatchlistId(e.target.value)}
            className="bg-[#120E08] border border-[#4F330B] px-2 py-1 text-[#38BDF8] cursor-pointer focus:outline-none"
          >
            <option value="ALL">ALL WATCHLISTS</option>
            {watchlists.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.symbols.length})
              </option>
            ))}
          </select>
        </div>

        <span className="text-[#BFB095] tabular-nums">
          {lastScanAt > 0
            ? `LAST SCAN: ${new Date(lastScanAt).toLocaleTimeString([], { hour12: false })}`
            : 'INITIALIZING SCAN...'}
        </span>
      </div>

      {/* Scanner Matrix */}
      <div className="bg-[#080808] border border-[#261D10] flex-1 overflow-x-auto">
        <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
          <thead>
            <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#BFB095] sticky top-0">
              <th className="py-2 px-2.5 text-left">
                <button
                  type="button"
                  onClick={() => handleSort('symbol')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  TICKER <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('last')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  LAST <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('changePct')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  CHG % <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('vwapDistPct')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  VWAP DIST <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('atrPct')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  ATR % <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-center">TREND (9/21)</th>
              <th className="py-2 px-2 text-center">ORB STATUS</th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('pdhDistPct')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  VS PDH <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('pdlDistPct')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  VS PDL <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('score')}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-[#FF9900]"
                >
                  SCORE <ArrowUpDown className="w-2.5 h-2.5" />
                </button>
              </th>
              <th className="py-2 px-2.5 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const up = r.changePct >= 0;
              const vwapUp = r.vwapDistPct >= 0;
              return (
                <tr
                  key={r.asset.symbol}
                  className="border-b border-[#1A140B] hover:bg-[#140F08] transition-colors"
                >
                  <td className="py-1.5 px-2.5">
                    <div className="font-bold text-[#FF9900]">{r.asset.symbol}</div>
                    <div className="text-[10px] text-[#BFB095] truncate max-w-[140px]">
                      {r.asset.assetClass} · {r.asset.sector}
                    </div>
                  </td>
                  <td className="py-1.5 px-2 text-right font-semibold text-[#F2F2F2]">
                    {r.last.toLocaleString('en-US', {
                      minimumFractionDigits: r.asset.forexSpec?.decimals ?? 2,
                      maximumFractionDigits: r.asset.forexSpec?.decimals ?? 2,
                    })}
                  </td>
                  <td className={`py-1.5 px-2 text-right font-bold ${up ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
                    {up ? '+' : ''}
                    {r.changePct.toFixed(2)}%
                  </td>
                  <td className={`py-1.5 px-2 text-right ${vwapUp ? 'text-[#38BDF8]' : 'text-[#FCA5A5]'}`}>
                    {vwapUp ? '+' : ''}
                    {r.vwapDistPct.toFixed(2)}%
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#FFD400]">
                    {r.atrPct > 0 ? `${r.atrPct.toFixed(2)}%` : '--'}
                  </td>
                  <td className="py-1.5 px-2 text-center font-bold">
                    <span
                      className={
                        r.trend === 'BULL'
                          ? 'text-[#00D26A]'
                          : r.trend === 'BEAR'
                          ? 'text-[#FF433D]'
                          : 'text-[#BFB095]'
                      }
                    >
                      {r.trend}
                    </span>
                  </td>
                  <td className="py-1.5 px-2 text-center font-bold">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] border ${
                        r.orbStatus === 'BREAK UP'
                          ? 'bg-[#062E18] border-[#00D26A] text-[#4AF6C3]'
                          : r.orbStatus === 'BREAK DN'
                          ? 'bg-[#2E0B0B] border-[#FF433D] text-[#FCA5A5]'
                          : 'bg-[#121212] border-[#2E2E2E] text-[#BFB095]'
                      }`}
                    >
                      {r.orbStatus}
                    </span>
                  </td>
                  <td
                    className={`py-1.5 px-2 text-right ${
                      r.pdhDistPct !== null && r.pdhDistPct >= 0
                        ? 'text-[#00D26A] font-bold'
                        : 'text-[#D4D4D4]'
                    }`}
                  >
                    {r.pdhDistPct !== null
                      ? `${r.pdhDistPct >= 0 ? '+' : ''}${r.pdhDistPct.toFixed(2)}%`
                      : '--'}
                  </td>
                  <td
                    className={`py-1.5 px-2 text-right ${
                      r.pdlDistPct !== null && r.pdlDistPct <= 0
                        ? 'text-[#FF433D] font-bold'
                        : 'text-[#D4D4D4]'
                    }`}
                  >
                    {r.pdlDistPct !== null
                      ? `${r.pdlDistPct >= 0 ? '+' : ''}${r.pdlDistPct.toFixed(2)}%`
                      : '--'}
                  </td>
                  <td className="py-1.5 px-2 text-right font-bold">
                    <span
                      className={
                        r.score >= 75
                          ? 'text-[#00D26A]'
                          : r.score >= 55
                          ? 'text-[#FFD400]'
                          : 'text-[#BFB095]'
                      }
                    >
                      {r.score}
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenChart(r.asset.symbol)}
                        title="Open in Market Terminal [F1]"
                        className="px-2 py-0.5 bg-[#120E08] border border-[#4F330B] hover:border-[#FF9900] text-[#FF9900] font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <LineChart className="w-3 h-3" />
                        <span>CHART</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenRiskTicket(r.asset.symbol)}
                        title="Open Quick Risk Ticket (ALT+R)"
                        className="px-2 py-0.5 bg-[#071E29] border border-[#38BDF8] hover:bg-[#0D3245] text-[#7DD3FC] font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Calculator className="w-3 h-3" />
                        <span>RISK</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={11} className="py-8 text-center text-[#BFB095]">
                  No tickers match the current scanner filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
