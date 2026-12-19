import React, { useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import type { QuoteTick, UniverseAsset } from '../types/quant';

interface TickerHeatmapPanelProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onSendToBacktest: (symbol: string) => void;
}

type HeatMetric = 'CHG' | 'VOL' | 'RS';
type HeatFilter = 'ALL' | 'FUTURES' | 'EQUITY' | 'ETF' | 'CRYPTO';

interface TileMetrics {
  asset: UniverseAsset;
  quote?: QuoteTick;
  last: number;
  changePct: number;
  rsPct: number;
  volPct: number;
}

function getDirectionalBg(val: number, scale = 1): string {
  const v = val / scale;
  if (v >= 2.0) return 'bg-[#075F33] hover:bg-[#0A7540]';
  if (v >= 1.1) return 'bg-[#064A28] hover:bg-[#095E34]';
  if (v >= 0.45) return 'bg-[#083820] hover:bg-[#0B4A2B]';
  if (v > 0.08) return 'bg-[#0B2618] hover:bg-[#103622]';
  if (v < -2.0) return 'bg-[#821818] hover:bg-[#991D1D]';
  if (v < -1.1) return 'bg-[#611313] hover:bg-[#781818]';
  if (v < -0.45) return 'bg-[#451111] hover:bg-[#591616]';
  if (v < -0.08) return 'bg-[#2B1010] hover:bg-[#3A1616]';
  return 'bg-[#15120E] hover:bg-[#211B13]';
}

function getVolatilityBg(volPct: number): string {
  if (volPct >= 55) return 'bg-[#7A1A1A] hover:bg-[#922020]';
  if (volPct >= 40) return 'bg-[#6A3508] hover:bg-[#82420B]';
  if (volPct >= 28) return 'bg-[#442909] hover:bg-[#59360C]';
  if (volPct >= 18) return 'bg-[#103245] hover:bg-[#154159]';
  return 'bg-[#0B212E] hover:bg-[#102E40]';
}

function formatPrice(last: number): string {
  if (last >= 10000) return last.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (last >= 1000) return last.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return last.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const TickerHeatmapPanel: React.FC<TickerHeatmapPanelProps> = ({
  assets,
  quotes,
  selectedSymbol,
  onSelectSymbol,
  onSendToBacktest,
}) => {
  const [metric, setMetric] = useState<HeatMetric>('CHG');
  const [filter, setFilter] = useState<HeatFilter>('ALL');
  const [hoveredSymbol, setHoveredSymbol] = useState<string | null>(null);

  const spyChangePct = quotes['SPY']?.changePct ?? 0;

  const tiles = useMemo<TileMetrics[]>(() => {
    return assets.map((asset) => {
      const quote = quotes[asset.symbol];
      const changePct = quote?.changePct ?? 0;
      return {
        asset,
        quote,
        last: quote?.last ?? asset.basePrice,
        changePct,
        rsPct: changePct - spyChangePct,
        volPct: asset.annualVol * 100,
      };
    });
  }, [assets, quotes, spyChangePct]);

  const breadth = useMemo(() => {
    const scope = filter === 'ALL' ? tiles : tiles.filter((t) => t.asset.assetClass === filter);
    const up = scope.filter((t) => t.changePct > 0.01).length;
    const down = scope.filter((t) => t.changePct < -0.01).length;
    const flat = scope.length - up - down;
    const avgChg = scope.length > 0 ? scope.reduce((s, t) => s + t.changePct, 0) / scope.length : 0;
    const sorted = [...scope].sort((a, b) => b.changePct - a.changePct);
    return {
      total: scope.length,
      up,
      down,
      flat,
      avgChg,
      leader: sorted[0] ?? null,
      laggard: sorted[sorted.length - 1] ?? null,
    };
  }, [tiles, filter]);

  const groups = useMemo(() => {
    const byClass = (cls: UniverseAsset['assetClass']) => {
      const arr = tiles.filter((t) => t.asset.assetClass === cls);
      if (metric === 'CHG') return [...arr].sort((a, b) => b.changePct - a.changePct);
      if (metric === 'RS') return [...arr].sort((a, b) => b.rsPct - a.rsPct);
      return [...arr].sort((a, b) => b.volPct - a.volPct);
    };
    return {
      FUTURES: byClass('FUTURES'),
      EQUITY: byClass('EQUITY'),
      ETF: byClass('ETF'),
      CRYPTO: byClass('CRYPTO'),
    };
  }, [tiles, metric]);

  const hoveredTile = useMemo(() => {
    const target = hoveredSymbol ?? selectedSymbol;
    return tiles.find((t) => t.asset.symbol === target) ?? tiles[0] ?? null;
  }, [hoveredSymbol, selectedSymbol, tiles]);

  const renderTile = (tile: TileMetrics, compact = false) => {
    const isSelected = tile.asset.symbol === selectedSymbol;
    const bgClass =
      metric === 'VOL'
        ? getVolatilityBg(tile.volPct)
        : metric === 'RS'
        ? getDirectionalBg(tile.rsPct, 0.9)
        : getDirectionalBg(tile.changePct, 0.85);

    const primaryMetricText =
      metric === 'VOL'
        ? `${tile.volPct.toFixed(0)}% VOL`
        : metric === 'RS'
        ? `${tile.rsPct >= 0 ? '+' : ''}${tile.rsPct.toFixed(2)}%`
        : `${tile.changePct >= 0 ? '+' : ''}${tile.changePct.toFixed(2)}%`;

    const primaryMetricColor =
      metric === 'VOL'
        ? 'text-[#FDE68A]'
        : (metric === 'RS' ? tile.rsPct : tile.changePct) >= 0.08
        ? 'text-[#86EFAC]'
        : (metric === 'RS' ? tile.rsPct : tile.changePct) <= -0.08
        ? 'text-[#FCA5A5]'
        : 'text-[#D4D4D4]';

    const displaySym = tile.asset.symbol.replace('-USD', '');

    return (
      <button
        key={tile.asset.symbol}
        type="button"
        onClick={() => onSelectSymbol(tile.asset.symbol)}
        onDoubleClick={() => onSendToBacktest(tile.asset.symbol)}
        onMouseEnter={() => setHoveredSymbol(tile.asset.symbol)}
        onMouseLeave={() => setHoveredSymbol(null)}
        title={`${tile.asset.name} · Click to inspect · Double-click to backtest`}
        className={`relative w-full h-full min-h-[62px] ${
          compact ? 'px-1.5 py-2' : 'px-2 py-2.5'
        } flex flex-col items-center justify-center text-center font-mono tabular-nums cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD000] ${bgClass} ${
          isSelected ? 'ring-2 ring-inset ring-[#FFD000] z-10' : ''
        }`}
      >
        <div className="flex items-center gap-1 leading-none">
          <span
            className={`font-bold tracking-wide text-[#F9FAFB] ${
              compact ? 'text-[11px]' : 'text-xs'
            }`}
          >
            {displaySym}
          </span>
          {isSelected && (
            <span className="text-[9px] text-[#FFD000] font-bold" aria-hidden="true">
              *
            </span>
          )}
        </div>
        <div
          className={`font-bold leading-tight mt-1 ${
            compact ? 'text-[11px]' : 'text-xs'
          } ${primaryMetricColor}`}
        >
          {primaryMetricText}
        </div>
        <div className="text-[10px] text-[#E5E7EB]/75 leading-none mt-1">
          {formatPrice(tile.last)}
        </div>
      </button>
    );
  };

  return (
    <section
      aria-label="Multi-Asset Ticker Heatmap"
      className="bg-[#080808] border border-[#261D10] p-3 flex flex-col flex-1 min-h-[380px]"
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#261D10] pb-2 mb-2.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <div className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-[#FF9900]" />
            <h3 className="font-display text-xs font-bold tracking-wider text-[#FF9900] whitespace-nowrap">
              MARKET TICKER HEATMAP
            </h3>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[#8C734B] whitespace-nowrap">
            <span className="text-[#00D26A] font-semibold">{breadth.up} UP</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#FF3B30] font-semibold">{breadth.down} DN</span>
            {breadth.flat > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{breadth.flat} FLAT</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              AVG{' '}
              <span
                className={`font-semibold ${
                  breadth.avgChg >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'
                }`}
              >
                {breadth.avgChg >= 0 ? '+' : ''}
                {breadth.avgChg.toFixed(2)}%
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Metric Switch */}
          <div className="flex items-center bg-[#120E08] border border-[#2E2313] p-0.5 font-mono text-[10px]">
            {(
              [
                { id: 'CHG', label: 'CHG%' },
                { id: 'RS', label: 'RS/SPY' },
                { id: 'VOL', label: 'VOL' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetric(opt.id)}
                className={`px-2 py-0.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  metric === opt.id
                    ? 'bg-[#38BDF8] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FFD000]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Class Filter */}
          <div className="flex items-center bg-[#120E08] border border-[#2E2313] p-0.5 font-mono text-[10px]">
            {(['ALL', 'FUTURES', 'EQUITY', 'ETF', 'CRYPTO'] as const).map((cf) => (
              <button
                key={cf}
                type="button"
                onClick={() => setFilter(cf)}
                className={`px-1.5 py-0.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  filter === cf
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                {cf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Heatmap Mosaic Canvas */}
      {tiles.length === 0 ? (
        <div className="flex-1 flex items-center justify-center font-mono text-xs text-[#7D6644]">
          Loading universe quotes for heatmap...
        </div>
      ) : filter === 'ALL' ? (
        <div className="flex-1 flex flex-col gap-2.5">
          {/* Band 1: Futures (5 x 2) */}
          <div className="flex flex-col flex-[1]">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#A88654] mb-1">
              <span className="font-semibold tracking-wider text-[#FFD000]">
                FUTURES · {groups.FUTURES.length}
              </span>
              <span>CME / COMEX / NYMEX</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-[2px] bg-black flex-1">
              {groups.FUTURES.map((t) => renderTile(t, true))}
            </div>
          </div>

          {/* Band 2: Equities (6 x 2) */}
          <div className="flex flex-col flex-[1]">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#A88654] mb-1">
              <span className="font-semibold tracking-wider text-[#FFD000]">
                US EQUITIES · {groups.EQUITY.length}
              </span>
              <span>MEGA-CAP &amp; SEMIS</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-[2px] bg-black flex-1">
              {groups.EQUITY.map((t) => renderTile(t, true))}
            </div>
          </div>

          {/* Band 3: ETFs (3 x 3) + Crypto (1 x 3) balanced rectangle */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-[1.35]">
            <div className="sm:col-span-9 flex flex-col">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#A88654] mb-1">
                <span className="font-semibold tracking-wider text-[#FFD000]">
                  INDEX &amp; MACRO ETFs · {groups.ETF.length}
                </span>
                <span>BROAD / RATES / CREDIT</span>
              </div>
              <div className="grid grid-cols-3 gap-[2px] bg-black flex-1">
                {groups.ETF.map((t) => renderTile(t, true))}
              </div>
            </div>

            <div className="sm:col-span-3 flex flex-col">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#A88654] mb-1">
                <span className="font-semibold tracking-wider text-[#FFD000]">
                  CRYPTO · {groups.CRYPTO.length}
                </span>
                <span>SPOT</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-1 gap-[2px] bg-black flex-1">
                {groups.CRYPTO.map((t) => renderTile(t, true))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          <div className="flex items-center justify-between text-[10px] font-mono text-[#A88654] mb-1">
            <span className="font-semibold tracking-wider text-[#FFD000]">
              {filter} · {groups[filter].length} INSTRUMENTS
            </span>
            <span>SORTED BY {metric === 'CHG' ? 'DAY CHG%' : metric === 'RS' ? 'REL STRENGTH VS SPY' : 'ANNUAL VOL'}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-[2px] bg-black flex-1">
            {groups[filter].map((t) => renderTile(t, false))}
          </div>
        </div>
      )}

      {/* Footer Live Inspection Strip + Color Legend */}
      <div className="mt-2.5 pt-2 border-t border-[#1F170D] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {hoveredTile ? (
            <>
              <span className="font-bold text-[#FF9900]">{hoveredTile.asset.symbol}</span>
              <span className="text-[#D4D4D4] truncate max-w-[180px]">{hoveredTile.asset.name}</span>
              <span aria-hidden="true" className="text-[#5C4422]">·</span>
              <span className="text-[#A88654]">{hoveredTile.asset.sector}</span>
              <span aria-hidden="true" className="text-[#5C4422]">·</span>
              <span className={hoveredTile.changePct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                {hoveredTile.changePct >= 0 ? '+' : ''}
                {hoveredTile.changePct.toFixed(2)}%
              </span>
              <span aria-hidden="true" className="text-[#5C4422]">·</span>
              <span className="text-[#38BDF8]">VOL {hoveredTile.volPct.toFixed(0)}%</span>
              <span aria-hidden="true" className="text-[#5C4422]">·</span>
              <span className="text-[#A88654]">β {hoveredTile.asset.beta.toFixed(2)}</span>
            </>
          ) : (
            <span className="text-[#7D6644]">Hover tile for specs · Click to select · Double-click to backtest</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {metric === 'VOL' ? (
            <>
              <span className="text-[#7D6644] mr-1">&lt;18%</span>
              <span className="w-3.5 h-2.5 bg-[#0B212E]" />
              <span className="w-3.5 h-2.5 bg-[#103245]" />
              <span className="w-3.5 h-2.5 bg-[#442909]" />
              <span className="w-3.5 h-2.5 bg-[#6A3508]" />
              <span className="w-3.5 h-2.5 bg-[#7A1A1A]" />
              <span className="text-[#7D6644] ml-1">&gt;55%</span>
            </>
          ) : (
            <>
              <span className="text-[#7D6644] mr-1">-2%+</span>
              <span className="w-3.5 h-2.5 bg-[#821818]" />
              <span className="w-3.5 h-2.5 bg-[#451111]" />
              <span className="w-3.5 h-2.5 bg-[#15120E]" />
              <span className="w-3.5 h-2.5 bg-[#083820]" />
              <span className="w-3.5 h-2.5 bg-[#075F33]" />
              <span className="text-[#7D6644] ml-1">+2%+</span>
            </>
          )}
        </div>
      </div>

      {breadth.leader && breadth.laggard && breadth.total > 1 && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-[#7D6644]">
          <span>
            TOP:{' '}
            <button
              type="button"
              onClick={() => onSelectSymbol(breadth.leader!.asset.symbol)}
              className="text-[#00D26A] font-semibold hover:underline cursor-pointer"
            >
              {breadth.leader.asset.symbol} {breadth.leader.changePct >= 0 ? '+' : ''}
              {breadth.leader.changePct.toFixed(2)}%
            </button>
            <span className="mx-1.5" aria-hidden="true">·</span>
            LAG:{' '}
            <button
              type="button"
              onClick={() => onSelectSymbol(breadth.laggard!.asset.symbol)}
              className="text-[#FF3B30] font-semibold hover:underline cursor-pointer"
            >
              {breadth.laggard.asset.symbol} {breadth.laggard.changePct >= 0 ? '+' : ''}
              {breadth.laggard.changePct.toFixed(2)}%
            </button>
          </span>
          <span>CLICK TO INSPECT · DBL-CLICK TO BACKTEST</span>
        </div>
      )}
    </section>
  );
};
