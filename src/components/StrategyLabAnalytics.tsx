import React, { useMemo, useState } from 'react';
import { BarChart3, GitCompare, Shuffle } from 'lucide-react';
import type {
  BacktestResult,
  OHLCVBar,
  StrategyConfig,
  StrategyType,
  UniverseAsset,
} from '../types/quant';
import { runBacktest } from '../engine/quantEngine';

const COMPARE_CANDIDATES: { type: StrategyType; label: string; color: string }[] = [
  { type: 'EMA_CROSSOVER', label: 'EMA Crossover', color: '#FF9900' },
  { type: 'OPENING_RANGE_BREAKOUT', label: 'NY ORB Breakout', color: '#00E676' },
  { type: 'RSI_MEAN_REVERSION', label: 'RSI Mean Rev', color: '#38BDF8' },
  { type: 'BOLLINGER_BREAKOUT', label: 'Bollinger Break', color: '#FFD000' },
  { type: 'MACD_MOMENTUM', label: 'MACD Momentum', color: '#C084FC' },
  { type: 'MULTI_FACTOR_QUANT', label: 'Multi-Factor', color: '#FB7185' },
];

interface StrategyComparisonPanelProps {
  baseConfig: StrategyConfig;
  bars: OHLCVBar[];
  benchmarkBars: OHLCVBar[];
  activeAsset?: UniverseAsset;
  onApplyStrategy: (cfg: StrategyConfig) => void;
}

export const StrategyComparisonPanel: React.FC<StrategyComparisonPanelProps> = ({
  baseConfig,
  bars,
  benchmarkBars,
  activeAsset,
  onApplyStrategy,
}) => {
  const [selected, setSelected] = useState<StrategyType[]>([
    'EMA_CROSSOVER',
    'OPENING_RANGE_BREAKOUT',
    'RSI_MEAN_REVERSION',
    'MULTI_FACTOR_QUANT',
  ]);

  const toggleType = (t: StrategyType) => {
    setSelected((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      if (prev.length >= 4) return [...prev.slice(1), t];
      return [...prev, t];
    });
  };

  const runs = useMemo(() => {
    if (bars.length < 30) return [];
    const bench = benchmarkBars.length > 0 ? benchmarkBars : bars;
    return selected.map((type) => {
      const meta = COMPARE_CANDIDATES.find((c) => c.type === type)!;
      const cfg: StrategyConfig = {
        ...baseConfig,
        id: `CMP-${type}`,
        name: `${baseConfig.symbol} ${meta.label}`,
        strategyType: type,
      };
      const res = runBacktest(bars, bench, cfg, activeAsset?.futuresSpec);
      return { meta, cfg, res };
    });
  }, [selected, bars, benchmarkBars, baseConfig, activeAsset]);

  const chart = useMemo(() => {
    if (runs.length === 0) return null;
    const allVals = runs.flatMap((r) =>
      r.res.series.map((p) => (p.equity / Math.max(1, baseConfig.capital) - 1) * 100)
    );
    const min = Math.min(-2, ...allVals);
    const max = Math.max(2, ...allVals);
    const span = Math.max(1, max - min);
    const toY = (pct: number) => 20 + (1 - (pct - min) / span) * 210;
    return { min, max, toY, zeroY: toY(0) };
  }, [runs, baseConfig.capital]);

  const bestSharpe = runs.length ? Math.max(...runs.map((r) => r.res.metrics.sharpeRatio)) : -999;
  const bestReturn = runs.length ? Math.max(...runs.map((r) => r.res.metrics.totalReturnPct)) : -999;

  return (
    <div className="space-y-3 font-mono text-xs tabular-nums">
      <div className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GitCompare className="w-4 h-4 text-[#FF9900]" />
          <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            SIDE-BY-SIDE STRATEGY COMPARISON · {baseConfig.symbol} ({baseConfig.timeframe})
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          {COMPARE_CANDIDATES.map((c) => {
            const on = selected.includes(c.type);
            return (
              <button
                key={c.type}
                type="button"
                onClick={() => toggleType(c.type)}
                className={`px-2 py-1 border cursor-pointer flex items-center gap-1.5 ${
                  on
                    ? 'bg-[#1A1308] border-[#FF9900] text-[#FFD000] font-bold'
                    : 'bg-[#0C0A07] border-[#2B2012] text-[#8C734B] hover:text-[#FFD000]'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Normalized Equity Curves Overlay */}
      <div className="bg-[#070503] border border-[#3B280E] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[10px]">
          <span className="text-[#FFD000] font-bold">
            NORMALIZED CUMULATIVE RETURN (%) — {bars.length} BARS
          </span>
          <div className="flex flex-wrap gap-3">
            {runs.map((r) => (
              <span key={r.meta.type} style={{ color: r.meta.color }} className="font-bold">
                ■ {r.meta.label} ({r.res.metrics.totalReturnPct >= 0 ? '+' : ''}
                {r.res.metrics.totalReturnPct.toFixed(1)}%)
              </span>
            ))}
          </div>
        </div>

        {chart ? (
          <svg viewBox="0 0 900 250" className="w-full h-[250px] bg-[#040302] border border-[#241809]">
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = 20 + f * 210;
              const pct = chart.max - f * (chart.max - chart.min);
              return (
                <g key={f}>
                  <line x1="0" y1={y} x2="840" y2={y} stroke="#1B1308" strokeWidth="1" />
                  <text x="846" y={y + 4} fill="#8C734B" fontSize="10">
                    {pct >= 0 ? '+' : ''}
                    {pct.toFixed(1)}%
                  </text>
                </g>
              );
            })}
            <line
              x1="0"
              y1={chart.zeroY}
              x2="840"
              y2={chart.zeroY}
              stroke="#5C4422"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            {runs.map((r) => {
              const pts = r.res.series;
              const d = pts
                .map((p, idx) => {
                  const x = (idx / Math.max(1, pts.length - 1)) * 840;
                  const pct = (p.equity / Math.max(1, baseConfig.capital) - 1) * 100;
                  return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${chart.toY(pct).toFixed(1)}`;
                })
                .join(' ');
              return (
                <path
                  key={r.meta.type}
                  d={d}
                  fill="none"
                  stroke={r.meta.color}
                  strokeWidth="2"
                />
              );
            })}
          </svg>
        ) : (
          <div className="h-44 flex items-center justify-center text-[#8C734B]">
            Need at least 30 historical bars to compare strategies.
          </div>
        )}
      </div>

      {/* Comparative KPI Table */}
      <div className="bg-[#080808] border border-[#261D10] overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-[#120D07] border-b border-[#261D10] text-[#A88654]">
              <th className="py-2 px-3 text-left">STRATEGY</th>
              <th className="py-2 px-2 text-right">TOTAL RET</th>
              <th className="py-2 px-2 text-right">SHARPE</th>
              <th className="py-2 px-2 text-right">SORTINO</th>
              <th className="py-2 px-2 text-right">MAX DD</th>
              <th className="py-2 px-2 text-right">WIN RATE</th>
              <th className="py-2 px-2 text-right">PF</th>
              <th className="py-2 px-2 text-right">TRADES</th>
              <th className="py-2 px-3 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody>
            {runs.map(({ meta, cfg, res }) => {
              const m = res.metrics;
              return (
                <tr key={meta.type} className="border-b border-[#1A140B] hover:bg-[#120E08]">
                  <td className="py-2 px-3 font-bold flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                    <span className="text-[#FFD000]">{meta.label}</span>
                  </td>
                  <td
                    className={`py-2 px-2 text-right font-bold ${
                      m.totalReturnPct === bestReturn ? 'text-[#00FFA3]' : m.totalReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'
                    }`}
                  >
                    {m.totalReturnPct >= 0 ? '+' : ''}
                    {m.totalReturnPct.toFixed(2)}%
                  </td>
                  <td
                    className={`py-2 px-2 text-right font-bold ${
                      m.sharpeRatio === bestSharpe ? 'text-[#FFD000]' : 'text-[#E5E5E5]'
                    }`}
                  >
                    {m.sharpeRatio.toFixed(2)}
                  </td>
                  <td className="py-2 px-2 text-right text-[#38BDF8]">{m.sortinoRatio.toFixed(2)}</td>
                  <td className="py-2 px-2 text-right text-[#FF453A]">{m.maxDrawdownPct.toFixed(2)}%</td>
                  <td className="py-2 px-2 text-right text-[#E5E5E5]">{m.winRatePct.toFixed(1)}%</td>
                  <td className="py-2 px-2 text-right text-[#00D26A]">{m.profitFactor.toFixed(2)}</td>
                  <td className="py-2 px-2 text-right text-[#A88654]">{m.totalTrades}</td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => onApplyStrategy(cfg)}
                      className="px-2 py-0.5 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] text-[#FFD000] text-[10px] cursor-pointer"
                    >
                      LOAD
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface MonteCarloStressPanelProps {
  result: BacktestResult | null;
}

export const MonteCarloStressPanel: React.FC<MonteCarloStressPanelProps> = ({ result }) => {
  const [sims, setSims] = useState<250 | 500 | 1000 | 2000>(500);
  const [extraSlippageBps, setExtraSlippageBps] = useState(2);
  const [ruinDdPct, setRuinDdPct] = useState(15);
  const [seedBump, setSeedBump] = useState(0);

  const mc = useMemo(() => {
    if (!result || result.trades.length < 3) return null;
    const cap = Math.max(1000, result.config.capital);
    const pnls = result.trades.map((t) => t.pnl);
    const n = pnls.length;
    const slipPenaltyPerTrade = (extraSlippageBps / 10000) * cap * 0.25;

    // Deterministic seeded PRNG (LCG) so UI updates predictably and Resample re-rolls cleanly
    let state = (123456789 + sims * 97 + extraSlippageBps * 31 + seedBump * 1013904223) >>> 0;
    const rand = () => {
      state = (1664525 * state + 1013904223) >>> 0;
      return state / 4294967296;
    };

    const allPaths: number[][] = [];
    const finals: number[] = [];
    const maxDds: number[] = [];
    let profitable = 0;
    let ruined = 0;

    for (let s = 0; s < sims; s++) {
      const path: number[] = [cap];
      let eq = cap;
      let peak = cap;
      let worstDd = 0;
      for (let i = 0; i < n; i++) {
        const pick = pnls[Math.floor(rand() * n)] - slipPenaltyPerTrade;
        eq = Math.max(0, eq + pick);
        peak = Math.max(peak, eq);
        const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 100;
        worstDd = Math.max(worstDd, dd);
        path.push(eq);
      }
      finals.push(eq);
      maxDds.push(worstDd);
      if (eq > cap) profitable += 1;
      if (worstDd >= ruinDdPct) ruined += 1;
      if (s < 400) allPaths.push(path);
    }

    const sortNum = (arr: number[]) => [...arr].sort((a, b) => a - b);
    const sortedFinals = sortNum(finals);
    const sortedDds = sortNum(maxDds);
    const pctAt = (arr: number[], q: number) => arr[Math.min(arr.length - 1, Math.floor(q * arr.length))];

    // Build P5/P25/P50/P75/P95 equity bands step-by-step
    const steps = n + 1;
    const bands = { p5: [] as number[], p25: [] as number[], p50: [] as number[], p75: [] as number[], p95: [] as number[] };
    for (let i = 0; i < steps; i++) {
      const col = sortNum(allPaths.map((p) => p[i]));
      bands.p5.push(pctAt(col, 0.05));
      bands.p25.push(pctAt(col, 0.25));
      bands.p50.push(pctAt(col, 0.5));
      bands.p75.push(pctAt(col, 0.75));
      bands.p95.push(pctAt(col, 0.95));
    }

    const minY = Math.min(...bands.p5, cap * 0.85);
    const maxY = Math.max(...bands.p95, cap * 1.15);
    const spanY = Math.max(1, maxY - minY);
    const toY = (v: number) => 20 + (1 - (v - minY) / spanY) * 210;

    return {
      cap,
      steps,
      bands,
      minY,
      maxY,
      toY,
      p5Final: pctAt(sortedFinals, 0.05),
      p50Final: pctAt(sortedFinals, 0.5),
      p95Final: pctAt(sortedFinals, 0.95),
      probProfit: (profitable / sims) * 100,
      probRuin: (ruined / sims) * 100,
      p95Dd: pctAt(sortedDds, 0.95),
      medianDd: pctAt(sortedDds, 0.5),
      tradeCount: n,
    };
  }, [result, sims, extraSlippageBps, ruinDdPct, seedBump]);

  if (!result || result.trades.length < 3) {
    return (
      <div className="bg-[#080808] border border-[#261D10] p-8 text-center font-mono text-xs text-[#A88654]">
        Run a backtest with at least 3 closed trades to run Monte Carlo bootstrap stress-testing.
      </div>
    );
  }

  const linePath = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = (i / Math.max(1, arr.length - 1)) * 830;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${mc!.toY(v).toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-3 font-mono text-xs tabular-nums">
      <div className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#FF9900]" />
          <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            MONTE CARLO STRESS TEST · {result.config.symbol} ({mc?.tradeCount} TRADES)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[10px]">
          <label className="flex items-center gap-1.5 text-[#A88654]">
            <span>RUNS</span>
            <select
              value={sims}
              onChange={(e) => setSims(Number(e.target.value) as typeof sims)}
              className="bg-[#120C05] border border-[#4F330B] px-1.5 py-1 text-[#FFD000]"
            >
              <option value={250}>250</option>
              <option value={500}>500</option>
              <option value={1000}>1,000</option>
              <option value={2000}>2,000</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-[#A88654]">
            <span>SLIP SHOCK</span>
            <input
              type="number"
              min={0}
              max={25}
              value={extraSlippageBps}
              onChange={(e) => setExtraSlippageBps(Math.max(0, Number(e.target.value)))}
              className="w-12 bg-[#120C05] border border-[#4F330B] px-1.5 py-1 text-[#FF9900]"
            />
            <span>BPS</span>
          </label>
          <label className="flex items-center gap-1.5 text-[#A88654]">
            <span>RUIN DD</span>
            <input
              type="number"
              min={2}
              max={80}
              value={ruinDdPct}
              onChange={(e) => setRuinDdPct(Math.max(2, Number(e.target.value)))}
              className="w-12 bg-[#120C05] border border-[#4F330B] px-1.5 py-1 text-[#FF453A]"
            />
            <span>%</span>
          </label>
          <button
            type="button"
            onClick={() => setSeedBump((b) => b + 1)}
            className="bb-keycap px-2.5 py-1 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold flex items-center gap-1 cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>RESAMPLE</span>
          </button>
        </div>
      </div>

      {mc && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="bg-[#080808] border border-[#261D10] p-2.5">
              <div className="text-[9px] text-[#8C734B]">PROB. OF PROFIT</div>
              <div className="text-base font-bold text-[#00D26A]">{mc.probProfit.toFixed(1)}%</div>
            </div>
            <div className="bg-[#080808] border border-[#261D10] p-2.5">
              <div className="text-[9px] text-[#8C734B]">RISK OF RUIN (≥{ruinDdPct}%)</div>
              <div className={`text-base font-bold ${mc.probRuin > 20 ? 'text-[#FF3B30]' : mc.probRuin > 5 ? 'text-[#FFD000]' : 'text-[#00D26A]'}`}>
                {mc.probRuin.toFixed(1)}%
              </div>
            </div>
            <div className="bg-[#080808] border border-[#261D10] p-2.5">
              <div className="text-[9px] text-[#8C734B]">P50 MEDIAN EQUITY</div>
              <div className="text-base font-bold text-[#FFD000]">
                ${mc.p50Final.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="bg-[#080808] border border-[#261D10] p-2.5">
              <div className="text-[9px] text-[#8C734B]">P5 WORST-CASE</div>
              <div className="text-base font-bold text-[#FF453A]">
                ${mc.p5Final.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="bg-[#080808] border border-[#261D10] p-2.5">
              <div className="text-[9px] text-[#8C734B]">P95 UPSIDE</div>
              <div className="text-base font-bold text-[#38BDF8]">
                ${mc.p95Final.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="bg-[#080808] border border-[#261D10] p-2.5">
              <div className="text-[9px] text-[#8C734B]">95% TAIL MAX DD</div>
              <div className="text-base font-bold text-[#FF3B30]">{mc.p95Dd.toFixed(1)}%</div>
            </div>
          </div>

          <div className="bg-[#070503] border border-[#3B280E] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[10px]">
              <span className="text-[#FFD000] font-bold">
                BOOTSTRAP EQUITY FAN CHART (P5 / P25 / P50 MEDIAN / P75 / P95)
              </span>
              <div className="flex items-center gap-3">
                <span className="text-[#38BDF8]">■ P95</span>
                <span className="text-[#00D26A]">■ P75</span>
                <span className="text-[#FF9900] font-bold">■ P50</span>
                <span className="text-[#A88654]">■ P25</span>
                <span className="text-[#FF3B30]">■ P5</span>
              </div>
            </div>

            <svg viewBox="0 0 900 250" className="w-full h-[260px] bg-[#040302] border border-[#241809]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const y = 20 + f * 210;
                const val = mc.maxY - f * (mc.maxY - mc.minY);
                return (
                  <g key={f}>
                    <line x1="0" y1={y} x2="830" y2={y} stroke="#1B1308" strokeWidth="1" />
                    <text x="836" y={y + 4} fill="#8C734B" fontSize="10">
                      ${(val / 1000).toFixed(1)}k
                    </text>
                  </g>
                );
              })}
              <line
                x1="0"
                y1={mc.toY(mc.cap)}
                x2="830"
                y2={mc.toY(mc.cap)}
                stroke="#5C4422"
                strokeDasharray="4 3"
              />
              <path d={linePath(mc.bands.p95)} fill="none" stroke="#38BDF8" strokeWidth="1.5" />
              <path d={linePath(mc.bands.p75)} fill="none" stroke="#00D26A" strokeWidth="1.3" strokeDasharray="3 2" />
              <path d={linePath(mc.bands.p50)} fill="none" stroke="#FF9900" strokeWidth="2.4" />
              <path d={linePath(mc.bands.p25)} fill="none" stroke="#A88654" strokeWidth="1.3" strokeDasharray="3 2" />
              <path d={linePath(mc.bands.p5)} fill="none" stroke="#FF3B30" strokeWidth="1.6" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
};
