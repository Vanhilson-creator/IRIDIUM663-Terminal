import React, { useMemo } from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import type { Position, UniverseAsset } from '../types/quant';

interface ExposureHeatmapPanelProps {
  positions: Position[];
  assets: UniverseAsset[];
  equity?: number;
}

interface ExposureBucket {
  key: string;
  label: string;
  group: 'CURRENCY' | 'ASSET_CLASS';
  netUsd: number;
  grossUsd: number;
  sources: string[];
}

const BUCKET_ORDER = [
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CHF',
  'AUD',
  'CAD',
  'NZD',
  'EQUITY/INDEX',
  'METALS/ENERGY',
  'CRYPTO',
  'RATES',
];

export const ExposureHeatmapPanel: React.FC<ExposureHeatmapPanelProps> = ({
  positions,
  assets,
  equity = 250_000,
}) => {
  const { buckets, totalGrossUsd, netPortfolioUsd, warnings } = useMemo(() => {
    const map = new Map<string, ExposureBucket>();
    const assetBySym = new Map(assets.map((a) => [a.symbol, a]));

    const add = (key: string, label: string, group: ExposureBucket['group'], deltaUsd: number, sym: string) => {
      const existing = map.get(key) ?? {
        key,
        label,
        group,
        netUsd: 0,
        grossUsd: 0,
        sources: [],
      };
      existing.netUsd += deltaUsd;
      existing.grossUsd += Math.abs(deltaUsd);
      if (!existing.sources.includes(sym)) existing.sources.push(sym);
      map.set(key, existing);
    };

    for (const pos of positions) {
      if (pos.qty <= 0) continue;
      const asset = assetBySym.get(pos.symbol);
      const dir = pos.side === 'LONG' ? 1 : -1;

      // Estimate true notional exposure (respecting futures multipliers & FX pairs)
      let notional = Math.abs(pos.marketValue);
      if (asset?.futuresSpec) {
        notional = pos.qty * pos.currentPrice * asset.futuresSpec.pointValue;
      } else if (asset?.forexSpec) {
        // Paper FX desk positions may represent micro/std units directly; scale cleanly
        notional =
          pos.qty >= 1000
            ? pos.qty * (asset.forexSpec.base === 'USD' ? 1 : pos.currentPrice)
            : pos.qty * 1000;
      }
      const signed = dir * notional;

      if (asset?.forexSpec) {
        // Long EUR/USD = Long EUR notional, Short USD notional
        add(asset.forexSpec.base, asset.forexSpec.base, 'CURRENCY', signed, pos.symbol);
        add(asset.forexSpec.quote, asset.forexSpec.quote, 'CURRENCY', -signed, pos.symbol);
      } else if (asset?.assetClass === 'CRYPTO') {
        add('CRYPTO', 'CRYPTO', 'ASSET_CLASS', signed, pos.symbol);
        add('USD', 'USD', 'CURRENCY', -signed * 0.25, `${pos.symbol} (implied)`);
      } else if (asset?.symbol === 'GC' || asset?.symbol === 'MGC' || asset?.symbol === 'GLD' || asset?.symbol === 'CL') {
        add('METALS/ENERGY', 'METALS / ENERGY', 'ASSET_CLASS', signed, pos.symbol);
      } else if (asset?.symbol === 'TLT') {
        add('RATES', 'US RATES / BONDS', 'ASSET_CLASS', signed, pos.symbol);
      } else {
        add('EQUITY/INDEX', 'EQUITY / INDEX', 'ASSET_CLASS', signed, pos.symbol);
        add('USD', 'USD', 'CURRENCY', signed * 0.1, `${pos.symbol} (beta)`);
      }
    }

    const ordered = Array.from(map.values()).sort(
      (a, b) => BUCKET_ORDER.indexOf(a.key) - BUCKET_ORDER.indexOf(b.key)
    );
    const totalGross = ordered.reduce((s, b) => s + b.grossUsd, 0);
    const netPort = positions.reduce((s, p) => {
      const asset = assetBySym.get(p.symbol);
      const notional = asset?.futuresSpec
        ? p.qty * p.currentPrice * asset.futuresSpec.pointValue
        : Math.abs(p.marketValue);
      return s + (p.side === 'LONG' ? notional : -notional);
    }, 0);

    const safeEq = Math.max(1, equity);
    const warns: string[] = [];
    for (const b of ordered) {
      const pct = (Math.abs(b.netUsd) / safeEq) * 100;
      if (pct >= 65) {
        warns.push(
          `${b.label} ${b.netUsd >= 0 ? 'LONG' : 'SHORT'} concentration at ${pct.toFixed(0)}% of equity`
        );
      }
    }

    return { buckets: ordered, totalGrossUsd: totalGross, netPortfolioUsd: netPort, warnings: warns };
  }, [positions, assets, equity]);

  const maxAbs = Math.max(1, ...buckets.map((b) => Math.abs(b.netUsd)));
  const safeEq = Math.max(1, equity);

  return (
    <div className="bg-[#080808] border border-[#261D10] p-3 font-mono text-xs tabular-nums space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#261D10] pb-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#FF9900]" />
          <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
            PORTFOLIO RISK &amp; CURRENCY EXPOSURE HEATMAP
          </h2>
        </div>
        <div className="flex items-center gap-4 text-[10.5px] text-[#BFB095]">
          <span>
            GROSS{' '}
            <strong className="text-[#FFD400]">
              ${Math.round(totalGrossUsd).toLocaleString()}
            </strong>
          </span>
          <span>
            NET{' '}
            <strong className={netPortfolioUsd >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}>
              {netPortfolioUsd >= 0 ? '+' : '-'}${Math.round(Math.abs(netPortfolioUsd)).toLocaleString()}
            </strong>
          </span>
          <span>
            LEV{' '}
            <strong className="text-[#38BDF8]">
              {(Math.abs(netPortfolioUsd) / safeEq).toFixed(2)}x
            </strong>
          </span>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="flex items-center gap-2 px-2.5 py-1.5 bg-[#2A1006] border border-[#FF6B4A] text-[10.5px] text-[#FCA5A5]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#FF9900] shrink-0" />
          <span>{warnings.slice(0, 2).join(' · ')}</span>
        </div>
      )}

      {buckets.length === 0 ? (
        <div className="py-5 text-center text-[#BFB095] text-[11px]">
          No open positions — portfolio currency &amp; macro factor exposure is flat (0.00x).
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {buckets.map((b) => {
            const isLong = b.netUsd >= 0;
            const eqPct = (b.netUsd / safeEq) * 100;
            const intensity = Math.min(1, Math.abs(b.netUsd) / maxAbs);
            const tileBg = isLong
              ? intensity > 0.65
                ? 'bg-[#063A20] border-[#00D26A]'
                : 'bg-[#072415] border-[#007A3D]'
              : intensity > 0.65
              ? 'bg-[#3D0D0D] border-[#FF433D]'
              : 'bg-[#240B0B] border-[#991B1B]';
            return (
              <div key={b.key} className={`p-2 border ${tileBg} space-y-1`}>
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-bold text-[#FFD400]">{b.label}</span>
                  <span className={isLong ? 'text-[#4AF6C3] font-bold' : 'text-[#FCA5A5] font-bold'}>
                    {isLong ? 'LONG' : 'SHORT'}
                  </span>
                </div>
                <div className={`text-sm font-bold ${isLong ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>
                  {isLong ? '+' : '-'}${Math.round(Math.abs(b.netUsd)).toLocaleString()}
                </div>
                <div className="h-1.5 bg-black/50 w-full overflow-hidden">
                  <div
                    className={isLong ? 'h-full bg-[#00D26A]' : 'h-full bg-[#FF433D]'}
                    style={{ width: `${Math.max(8, intensity * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[9.5px] text-[#BFB095]">
                  <span>{eqPct >= 0 ? '+' : ''}{eqPct.toFixed(0)}% EQ</span>
                  <span className="truncate max-w-[110px]" title={b.sources.join(', ')}>
                    {b.sources.slice(0, 3).join(', ')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
