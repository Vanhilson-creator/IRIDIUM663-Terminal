import React, { useEffect, useMemo, useState } from 'react';
import { Award, Clock, Play, ShieldAlert, TrendingUp } from 'lucide-react';
import type {
  EconomicEvent,
  JournalEntry,
  OHLCVBar,
  OrbConfig,
  Position,
  PropBacktestPoint,
  PropBacktestResult,
  PropDrawdownMode,
  PropFirmRules,
  StrategyConfig,
  StrategyType,
  TrackedPropAccount,
  UniverseAsset,
} from '../types/quant';
import { DEFAULT_ORB_CONFIG } from '../data/presets';
import { PROP_FIRM_PRESETS, runPropFirmBacktest } from '../engine/propFirmEngine';
import {
  MultiAccountTrackerPanel,
  PropRiskCalculatorPanel,
} from './PropRiskAndTrackerPanel';
import { PropPayoutCalendarPanel } from './PropPayoutCalendarPanel';
import { ExposureHeatmapPanel } from './ExposureHeatmapPanel';

interface PropFirmLabViewProps {
  assets: UniverseAsset[];
  config: StrategyConfig;
  economicEvents?: EconomicEvent[];
  onChangeConfig: (cfg: StrategyConfig) => void;
  propAccounts: TrackedPropAccount[];
  positions?: Position[];
  defaultRiskUsd?: number;
  journalEntries?: JournalEntry[];
  onAddPropAccount: (acct: TrackedPropAccount) => void;
  onUpdatePropAccount: (acct: TrackedPropAccount) => void;
  onDeletePropAccount: (id: string) => void;
}

const PropEquityFloorChart: React.FC<{
  series: PropBacktestPoint[];
  targetBalance: number;
}> = ({ series, targetBalance }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { minY, maxY } = useMemo(() => {
    let mn = Infinity;
    let mx = targetBalance;
    for (const pt of series) {
      mn = Math.min(mn, pt.equity, pt.drawdownFloor);
      mx = Math.max(mx, pt.equity, pt.highWaterMark);
    }
    if (!Number.isFinite(mn)) {
      mn = 45000;
      mx = 55000;
    }
    const pad = (mx - mn) * 0.08 || 500;
    return { minY: mn - pad, maxY: mx + pad };
  }, [series, targetBalance]);

  const w = 900;
  const h = 280;
  const padL = 10;
  const padR = 72;
  const padT = 16;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const xOf = (i: number) => padL + (i / Math.max(1, series.length - 1)) * plotW;
  const yOf = (v: number) => padT + ((maxY - v) / Math.max(1, maxY - minY)) * plotH;

  const eqPath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(pt.equity).toFixed(1)}`)
    .join(' ');
  const floorPath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(pt.drawdownFloor).toFixed(1)}`)
    .join(' ');
  const hwmPath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(pt.highWaterMark).toFixed(1)}`)
    .join(' ');

  const active = hoverIdx !== null ? series[hoverIdx] : series[series.length - 1];

  return (
    <div className="w-full select-none">
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 py-1.5 border-b border-[#1E170C] font-mono text-[11px] tabular-nums">
        <div className="flex items-center gap-4">
          <span className="text-[#FF9900] font-semibold">PROP EQUITY VS TRAILING DRAWDOWN FLOOR</span>
          {active && (
            <>
              <span className="text-[#9E845E]">{active.date}</span>
              <span>
                EQ <strong className="text-[#FF9900]">${active.equity.toLocaleString('en-US')}</strong>
              </span>
              <span>
                FLOOR <strong className="text-[#FF3B30]">${active.drawdownFloor.toLocaleString('en-US')}</strong>
              </span>
              <span>
                CUSHION <strong className="text-[#00D26A]">${active.cushionUsd.toLocaleString('en-US')}</strong>
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="text-[#00D26A]">TARGET</span>
          <span className="text-[#FF9900]">EQUITY</span>
          <span className="text-[#38BDF8]">HWM</span>
          <span className="text-[#FF3B30]">DD FLOOR</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto block bg-[#040404]"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * w;
          const idx = Math.round(((relX - padL) / plotW) * (series.length - 1));
          if (idx >= 0 && idx < series.length) setHoverIdx(idx);
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + f * plotH;
          const val = maxY - f * (maxY - minY);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#19130A" strokeDasharray="2 3" />
              <text x={w - padR + 6} y={y + 3} fill="#8C734B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                ${(val / 1000).toFixed(2)}k
              </text>
            </g>
          );
        })}

        {/* Profit Target Line */}
        <line
          x1={padL}
          y1={yOf(targetBalance)}
          x2={w - padR}
          y2={yOf(targetBalance)}
          stroke="#00D26A"
          strokeWidth="1.2"
          strokeDasharray="5 3"
        />

        <path d={hwmPath} fill="none" stroke="#38BDF8" strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
        <path d={floorPath} fill="none" stroke="#FF3B30" strokeWidth="1.5" />
        <path d={eqPath} fill="none" stroke="#FF9900" strokeWidth="2" />

        {hoverIdx !== null && series[hoverIdx] && (
          <line
            x1={xOf(hoverIdx)}
            y1={padT}
            x2={xOf(hoverIdx)}
            y2={padT + plotH}
            stroke="#FFD000"
            strokeWidth="0.8"
            strokeDasharray="3 3"
          />
        )}
      </svg>
    </div>
  );
};

export const PropFirmLabView: React.FC<PropFirmLabViewProps> = ({
  assets,
  config,
  economicEvents,
  onChangeConfig,
  propAccounts,
  positions,
  defaultRiskUsd,
  journalEntries,
  onAddPropAccount,
  onUpdatePropAccount,
  onDeletePropAccount,
}) => {
  const [subTab, setSubTab] = useState<'BACKTEST' | 'RISK' | 'TRACKER' | 'CALENDAR'>('BACKTEST');
  const [rules, setRules] = useState<PropFirmRules>({
    ...PROP_FIRM_PRESETS[0],
    blockTier1News: true,
    newsBlackoutMinutes: 30,
  });
  const [symbol, setSymbol] = useState<string>(
    ['ES', 'MES', 'NQ', 'MNQ', 'RTY', 'M2K', 'YM', 'GC', 'MGC', 'CL'].includes(config.symbol)
      ? config.symbol
      : 'ES'
  );
  const [timeframe, setTimeframe] = useState<'15M' | '1H' | '1D'>(
    config.strategyType === 'OPENING_RANGE_BREAKOUT' ? '15M' : config.timeframe
  );
  const [contracts, setContracts] = useState<number>(config.futuresContracts ?? 2);
  const [strategyType, setStrategyType] = useState<StrategyType>(config.strategyType);
  const [fastPeriod, setFastPeriod] = useState<number>(config.params.fastPeriod);
  const [slowPeriod, setSlowPeriod] = useState<number>(config.params.slowPeriod);
  const [stopAtrMult, setStopAtrMult] = useState<number>(config.params.stopAtrMult);
  const [takeProfitAtrMult, setTakeProfitAtrMult] = useState<number>(config.params.takeProfitAtrMult);
  const [orbConfig, setOrbConfig] = useState<OrbConfig>(
    config.orbConfig ?? { ...DEFAULT_ORB_CONFIG }
  );

  const [bars, setBars] = useState<OHLCVBar[]>([]);
  const [loading, setLoading] = useState(false);
  const [propResult, setPropResult] = useState<PropBacktestResult | null>(null);

  const futuresAssets = useMemo(
    () => assets.filter((a) => a.assetClass === 'FUTURES' || ['SPY', 'QQQ'].includes(a.symbol)),
    [assets]
  );

  const activeAsset = assets.find((a) => a.symbol === symbol);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/market/bars?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&limit=450`)
      .then((r) => r.json())
      .then((data: { bars?: OHLCVBar[] }) => {
        if (!cancelled && Array.isArray(data.bars)) {
          setBars(data.bars);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, timeframe]);

  const executePropEvaluation = () => {
    if (bars.length < 40) return;
    const evalCfg: StrategyConfig = {
      ...config,
      symbol,
      timeframe,
      strategyType,
      capital: rules.accountSize,
      allowShort: true,
      futuresContracts: contracts,
      orbConfig,
      params: {
        ...config.params,
        fastPeriod,
        slowPeriod,
        stopAtrMult,
        takeProfitAtrMult,
      },
    };
    const res = runPropFirmBacktest(
      bars,
      evalCfg,
      rules,
      activeAsset?.futuresSpec,
      contracts,
      economicEvents
    );
    setPropResult(res);
  };

  useEffect(() => {
    if (bars.length >= 40) {
      executePropEvaluation();
    }
  }, [bars]);

  const verdictStyle =
    propResult?.verdict === 'PASSED'
      ? 'border-[#00D26A] bg-[#062616] text-[#6EE7B7]'
      : propResult?.verdict === 'BLOWN'
      ? 'border-[#FF3B30] bg-[#2B0B0B] text-[#FCA5A5]'
      : propResult?.verdict === 'CONSISTENCY_HOLD'
      ? 'border-[#FFD000] bg-[#261D07] text-[#FDE68A]'
      : 'border-[#38BDF8] bg-[#0D1A26] text-[#BAE6FD]';

  return (
    <div className="p-3 space-y-3">
      {/* Prop Firm Lab Internal Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0804] border border-[#3B280E] px-3 py-2 font-mono text-[11px]">
        <div className="flex items-center gap-1.5">
          {([
            { id: 'BACKTEST', label: 'PROP BACKTEST' },
            { id: 'RISK', label: 'RISK & SIZING' },
            { id: 'TRACKER', label: `MULTI-ACCOUNT TRACKER (${propAccounts.length})` },
            { id: 'CALENDAR', label: 'CALENDAR & PAYOUT' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1 cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-[#FF9900] text-black font-bold'
                  : 'bg-[#17120A] border border-[#3B280E] text-[#A88654] hover:text-[#FFD000]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-[#8C734B]">
          APEX · FUNDEDNEXT · TOPSTEP · COPY-TRADE READY
        </span>
      </div>

      {subTab === 'RISK' && <PropRiskCalculatorPanel />}

      {subTab === 'TRACKER' && (
        <div className="space-y-3">
          <MultiAccountTrackerPanel
            accounts={propAccounts}
            positions={positions}
            defaultRiskUsd={defaultRiskUsd}
            onAddAccount={onAddPropAccount}
            onUpdateAccount={onUpdatePropAccount}
            onDeleteAccount={onDeletePropAccount}
          />
          <ExposureHeatmapPanel
            positions={positions ?? []}
            assets={assets}
            equity={propAccounts[0]?.currentBalance ?? 50000}
          />
        </div>
      )}

      {subTab === 'CALENDAR' && (
        <PropPayoutCalendarPanel
          accounts={propAccounts}
          journalEntries={journalEntries ?? []}
        />
      )}

      {subTab === 'BACKTEST' && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
      {/* Left Rail: Prop Firm Rules & Futures Contract Config */}
      <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3 space-y-3 text-xs">
        <div className="flex items-center justify-between border-b border-[#261D10] pb-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wide">
              Futures Prop Firm Rules
            </h1>
          </div>
          <button
            onClick={executePropEvaluation}
            className="bb-keycap px-3 py-1 bg-[#FF9900] hover:bg-[#FFA928] text-black font-mono font-bold text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>EVALUATE</span>
          </button>
        </div>

        {/* Firm Preset */}
        <div>
          <label className="block text-[11px] font-medium text-[#A88654] mb-1">
            Prop Firm Account Preset
          </label>
          <select
            value={rules.id}
            onChange={(e) => {
              const found = PROP_FIRM_PRESETS.find((p) => p.id === e.target.value);
              if (found) setRules({ ...found });
            }}
            className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 font-mono text-xs text-[#FFD000]"
          >
            {PROP_FIRM_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firmName} — {p.accountLabel} (${(p.accountSize / 1000).toFixed(0)}K)
              </option>
            ))}
          </select>
        </div>

        {/* Editable Rules Grid */}
        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">ACCOUNT SIZE ($)</label>
            <input
              type="number"
              step="5000"
              value={rules.accountSize}
              onChange={(e) => setRules({ ...rules, accountSize: Math.max(5000, Number(e.target.value)) })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#E5E5E5]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">PROFIT TARGET ($)</label>
            <input
              type="number"
              step="250"
              value={rules.profitTarget}
              onChange={(e) => setRules({ ...rules, profitTarget: Math.max(250, Number(e.target.value)) })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#00D26A]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">MAX TRAILING DD ($)</label>
            <input
              type="number"
              step="250"
              value={rules.maxTrailingDrawdown}
              onChange={(e) => setRules({ ...rules, maxTrailingDrawdown: Math.max(250, Number(e.target.value)) })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FF3B30]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">DRAWDOWN MODE</label>
            <select
              value={rules.drawdownMode}
              onChange={(e) => setRules({ ...rules, drawdownMode: e.target.value as PropDrawdownMode })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
            >
              <option value="INTRADAY_TRAILING">Intraday Trailing</option>
              <option value="EOD_TRAILING">EOD Trailing</option>
              <option value="STATIC">Static Floor</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">DAILY LOSS LIMIT ($)</label>
            <input
              type="number"
              step="100"
              value={rules.dailyLossLimit}
              onChange={(e) => setRules({ ...rules, dailyLossLimit: Math.max(0, Number(e.target.value)) })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FF3B30]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">CONSISTENCY RULE (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={rules.consistencyRulePct}
              onChange={(e) => setRules({ ...rules, consistencyRulePct: Math.max(0, Math.min(100, Number(e.target.value))) })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#38BDF8]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">MIN TRADING DAYS</label>
            <input
              type="number"
              min={1}
              max={30}
              value={rules.minTradingDays}
              onChange={(e) => setRules({ ...rules, minTradingDays: Math.max(1, Number(e.target.value)) })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#E5E5E5]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">MAX MINI / MICRO</label>
            <div className="px-2 py-1 bg-[#0E0B06] border border-[#261D10] text-[#A88654]">
              {rules.maxContractsMini} / {rules.maxContractsMicro}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#C4A474] pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.flattenEod}
              onChange={(e) => setRules({ ...rules, flattenEod: e.target.checked })}
              className="accent-[#FF9900]"
            />
            <span>Flatten EOD (No Overnight)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.lockAtStartingBalance}
              onChange={(e) => setRules({ ...rules, lockAtStartingBalance: e.target.checked })}
              className="accent-[#FF9900]"
            />
            <span>Lock DD at Start</span>
          </label>
        </div>

        {/* Tier-1 Macro News Blackout Protection */}
        <div className="bg-[#0D0A06] border border-[#261D10] px-2.5 py-2 flex items-center justify-between gap-2 font-mono text-[10px]">
          <label className="flex items-center gap-2 cursor-pointer text-[#FFD000]">
            <input
              type="checkbox"
              checked={Boolean(rules.blockTier1News)}
              onChange={(e) => setRules({ ...rules, blockTier1News: e.target.checked })}
              className="accent-[#FF3B30]"
            />
            <span>BLOCK TIER-1 NEWS (FOMC/CPI/NFP)</span>
          </label>
          <div className="flex items-center gap-1">
            <span className="text-[#8C734B]">±MIN</span>
            <input
              type="number"
              min={5}
              max={120}
              step={5}
              disabled={!rules.blockTier1News}
              value={rules.newsBlackoutMinutes ?? 30}
              onChange={(e) =>
                setRules({ ...rules, newsBlackoutMinutes: Math.max(5, Math.min(120, Number(e.target.value))) })
              }
              className="w-14 bg-[#100D08] border border-[#3B2B14] px-1.5 py-0.5 text-[#38BDF8] text-right tabular-nums disabled:opacity-40"
            />
          </div>
        </div>

        {/* Futures Contract & Strategy Selector */}
        <div className="border-t border-[#1E170C] pt-2.5 space-y-2.5">
          <div className="font-semibold text-[11px] text-[#FF9900]">
            Futures Contract &amp; Strategy Parameters
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono">
            <div>
              <label className="block text-[10px] text-[#8C734B] mb-1">CONTRACT</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
              >
                {futuresAssets.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B] mb-1">QTY</label>
              <input
                type="number"
                min={1}
                max={['MES', 'MNQ', 'M2K', 'MGC'].includes(symbol) ? rules.maxContractsMicro : rules.maxContractsMini}
                value={contracts}
                onChange={(e) => setContracts(Math.max(1, Number(e.target.value)))}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#38BDF8] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B] mb-1">BARS</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as '15M' | '1H' | '1D')}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#E5E5E5]"
              >
                <option value="15M">15M</option>
                <option value="1H">1H</option>
                <option value="1D">1D</option>
              </select>
            </div>
          </div>

          {activeAsset?.futuresSpec && (
            <div className="bg-[#0D0A06] border border-[#221A0E] px-2.5 py-1.5 font-mono text-[10px] text-[#A88654] flex flex-wrap justify-between gap-2 tabular-nums">
              <span>{activeAsset.futuresSpec.exchange} {activeAsset.futuresSpec.contractCode}</span>
              <span>TICK ${activeAsset.futuresSpec.tickValue.toFixed(2)} ({activeAsset.futuresSpec.tickSize})</span>
              <span>PT ${activeAsset.futuresSpec.pointValue}/pt</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[10px] font-mono text-[#8C734B]">SIGNAL MODEL</label>
              <button
                type="button"
                onClick={() => {
                  setStrategyType('OPENING_RANGE_BREAKOUT');
                  setTimeframe('15M');
                  setOrbConfig({ ...DEFAULT_ORB_CONFIG, orbMinutes: 15, sessionStartEt: '09:30' });
                }}
                className="px-2 py-0.5 bg-[#1B1409] border border-[#FF9900] text-[#FFD000] font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Clock className="w-2.5 h-2.5" />
                <span>15M NY OPEN ORB</span>
              </button>
            </div>
            <select
              value={strategyType}
              onChange={(e) => setStrategyType(e.target.value as StrategyType)}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1.5 font-mono text-xs text-[#FFD000]"
            >
              <option value="OPENING_RANGE_BREAKOUT">15M NY Open Range Breakout (ORB)</option>
              <option value="CUSTOM_RULE_BUILDER">Custom Strategy Rule Builder (Synced from Lab)</option>
              <option value="EMA_CROSSOVER">Dual EMA Trend Crossover</option>
              <option value="MACD_MOMENTUM">MACD Momentum Breakout</option>
              <option value="RSI_MEAN_REVERSION">Wilder RSI Mean Reversion</option>
              <option value="BOLLINGER_BREAKOUT">Bollinger Volatility Breakout</option>
              <option value="ZSCORE_PAIRS_STATARB">Z-Score Mean-Reversion</option>
              <option value="MULTI_FACTOR_QUANT">Multi-Factor Quant Alpha</option>
            </select>
          </div>

          {strategyType === 'OPENING_RANGE_BREAKOUT' ? (
            <div className="bg-[#0D0A06] border border-[#3B2B14] p-2 space-y-2 font-mono text-[10px]">
              <div className="text-[#FFD000] font-bold flex items-center justify-between">
                <span>NY OPEN ORB CONFIG ({orbConfig.sessionStartEt} ET)</span>
                {timeframe === '1D' && <span className="text-[#FF3B30]">SWITCH TO 15M</span>}
              </div>
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div>
                  <label className="block text-[#8C734B] mb-0.5">RANGE</label>
                  <select
                    value={orbConfig.orbMinutes}
                    onChange={(e) =>
                      setOrbConfig({ ...orbConfig, orbMinutes: Number(e.target.value) as OrbConfig['orbMinutes'] })
                    }
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FFD000]"
                  >
                    <option value={5}>5M</option>
                    <option value={15}>15M</option>
                    <option value={30}>30M</option>
                    <option value={60}>60M</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#8C734B] mb-0.5">STOP MODE</label>
                  <select
                    value={orbConfig.stopMode}
                    onChange={(e) =>
                      setOrbConfig({ ...orbConfig, stopMode: e.target.value as OrbConfig['stopMode'] })
                    }
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FF3B30]"
                  >
                    <option value="ORB_OPPOSITE">Opposite OR</option>
                    <option value="ORB_MID">OR Midpoint</option>
                    <option value="ATR">ATR Stop</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#8C734B] mb-0.5">TARGET (R)</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.5}
                    max={8}
                    value={orbConfig.targetRMultiple}
                    onChange={(e) =>
                      setOrbConfig({ ...orbConfig, targetRMultiple: Math.max(0.5, Number(e.target.value)) })
                    }
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#00D26A]"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2 font-mono tabular-nums">
              <div>
                <label className="block text-[10px] text-[#8C734B]">FAST</label>
                <input
                  type="number"
                  value={fastPeriod}
                  onChange={(e) => setFastPeriod(Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FFD000]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">SLOW</label>
                <input
                  type="number"
                  value={slowPeriod}
                  onChange={(e) => setSlowPeriod(Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FFD000]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">STOP ATR</label>
                <input
                  type="number"
                  step="0.2"
                  value={stopAtrMult}
                  onChange={(e) => setStopAtrMult(Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FF3B30]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">TP ATR</label>
                <input
                  type="number"
                  step="0.2"
                  value={takeProfitAtrMult}
                  onChange={(e) => setTakeProfitAtrMult(Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#00D26A]"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onChangeConfig({
                ...config,
                symbol,
                timeframe,
                strategyType,
                orbConfig,
                capital: rules.accountSize,
                futuresContracts: contracts,
                params: { ...config.params, fastPeriod, slowPeriod, stopAtrMult, takeProfitAtrMult },
              })
            }
            className="w-full py-1.5 bg-[#121923] border border-[#38BDF8] text-[#38BDF8] font-mono text-[11px] font-semibold cursor-pointer"
          >
            Sync Strategy Params to Main Lab
          </button>
        </div>
      </div>

      {/* Right Viewport: Prop Evaluation Verdict, Monte Carlo Pass Odds, Charts & Ledger */}
      <div className="xl:col-span-8 flex flex-col gap-3">
        {/* Verdict & Key Prop KPIs */}
        <div className="bg-[#080808] border border-[#261D10] p-3 space-y-3">
          {propResult && (
            <div className={`border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${verdictStyle}`}>
              <div className="flex items-center gap-2 font-mono text-xs font-bold">
                {propResult.verdict === 'BLOWN' ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : (
                  <TrendingUp className="w-4 h-4" />
                )}
                <span>VERDICT: {propResult.verdict.replace('_', ' ')}</span>
              </div>
              <span className="text-xs font-medium">{propResult.verdictReason}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-[#8C734B]">NET PNL</div>
              <div className={`text-sm font-bold ${(propResult?.netProfitUsd ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                {propResult ? `${propResult.netProfitUsd >= 0 ? '+' : '-'}$${Math.abs(propResult.netProfitUsd).toLocaleString('en-US')}` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">DAYS TRADED</div>
              <div className="text-sm font-bold text-[#E5E5E5]">
                {propResult ? `${propResult.daysTraded} / ${rules.minTradingDays} min` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">MAX DD USED</div>
              <div className="text-sm font-bold text-[#FF3B30]">
                {propResult ? `$${propResult.maxDrawdownUsd.toLocaleString('en-US')}` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">CLOSEST CUSHION</div>
              <div className="text-sm font-bold text-[#FFD000]">
                {propResult ? `$${propResult.closestCushionUsd.toLocaleString('en-US')}` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">BEST DAY SHARE</div>
              <div className={`text-sm font-bold ${propResult?.consistencyPassed ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                {propResult ? `${propResult.bestDayPctOfProfit.toFixed(1)}%` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">DLL HITS</div>
              <div className="text-sm font-bold text-[#38BDF8]">
                {propResult ? propResult.dailyLimitHits : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">NEWS BLOCKED</div>
              <div className="text-sm font-bold text-[#FF9900]">
                {propResult ? `${propResult.newsBlockedBars ?? 0} bars` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">MC PASS ODDS</div>
              <div className="text-sm font-bold text-[#00D26A]">
                {propResult ? `${propResult.monteCarlo.passProbabilityPct.toFixed(1)}%` : '--'}
              </div>
            </div>
          </div>
        </div>

        {/* Prop Equity vs Drawdown Floor Chart */}
        <div className="bg-[#080808] border border-[#261D10]">
          {loading || !propResult ? (
            <div className="h-[280px] flex items-center justify-center font-mono text-xs text-[#8C734B]">
              Running Futures Prop Firm rule simulation...
            </div>
          ) : (
            <PropEquityFloorChart
              series={propResult.series}
              targetBalance={rules.accountSize + rules.profitTarget}
            />
          )}
        </div>

        {/* Monte Carlo Summary + Daily PnL Breakdown */}
        {propResult && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 bg-[#080808] border border-[#261D10] p-3 font-mono text-xs space-y-2.5">
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wide">
                Monte Carlo Evaluation Odds ({propResult.monteCarlo.simulations} Runs)
              </h2>
              <div className="space-y-1.5 tabular-nums text-[11px]">
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#A88654]">Pass Probability</span>
                  <span className="text-[#00D26A] font-bold">{propResult.monteCarlo.passProbabilityPct}%</span>
                </div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#A88654]">Trailing DD Blow-Up Risk</span>
                  <span className="text-[#FF3B30] font-bold">{propResult.monteCarlo.blowUpProbabilityPct}%</span>
                </div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#A88654]">Incomplete / Timeout</span>
                  <span className="text-[#FFD000]">{propResult.monteCarlo.timeoutProbabilityPct}%</span>
                </div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#A88654]">Median Trading Days to Pass</span>
                  <span className="text-[#38BDF8] font-bold">{propResult.monteCarlo.medianDaysToPass || '--'} days</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#A88654]">Avg Simulated Ending Balance</span>
                  <span className="text-[#E5E5E5] font-bold">
                    ${propResult.monteCarlo.avgEndingBalance.toLocaleString('en-US')}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#080808] border border-[#261D10] p-3">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wide">
                  Daily Session Ledger &amp; Consistency Audit
                </h2>
                <span className="font-mono text-[10px] text-[#8C734B]">
                  {propResult.dailySummaries.length} SESSIONS
                </span>
              </div>
              <div className="overflow-x-auto max-h-48">
                <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
                  <thead>
                    <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                      <th className="py-1.5 px-2 text-left">SESSION</th>
                      <th className="py-1.5 px-2 text-right">TRADES</th>
                      <th className="py-1.5 px-2 text-right">DAY PNL</th>
                      <th className="py-1.5 px-2 text-right">END EQUITY</th>
                      <th className="py-1.5 px-2 text-right">DLL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {propResult.dailySummaries.map((d) => (
                      <tr key={d.day} className="border-b border-[#16110A] hover:bg-[#120E08]">
                        <td className="py-1.5 px-2 text-[#D4D4D4]">{d.day}</td>
                        <td className="py-1.5 px-2 text-right text-[#A88654]">{d.tradesCount}</td>
                        <td className={`py-1.5 px-2 text-right font-bold ${d.pnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                          {d.pnl >= 0 ? '+' : '-'}${Math.abs(d.pnl).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-1.5 px-2 text-right text-[#FFD000]">
                          ${d.endEquity.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className={`py-1.5 px-2 text-right ${d.hitDailyLimit ? 'text-[#FF3B30] font-bold' : 'text-[#6E5634]'}`}>
                          {d.hitDailyLimit ? 'LOCKED' : 'OK'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
};
