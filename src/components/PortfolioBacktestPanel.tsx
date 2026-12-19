import React, { useMemo, useState } from 'react';
import { Briefcase, Play, Plus, Trash2 } from 'lucide-react';
import type {
  BacktestPoint,
  BacktestResult,
  OHLCVBar,
  StrategyConfig,
  StrategyType,
  UniverseAsset,
} from '../types/quant';
import { runBacktest } from '../engine/quantEngine';
import { EquityDrawdownChart } from './Charts';

interface PortfolioBacktestPanelProps {
  assets: UniverseAsset[];
  presets: StrategyConfig[];
  baseConfig: StrategyConfig;
}

interface BasketLeg {
  id: string;
  symbol: string;
  strategyType: StrategyType;
  timeframe: '1D' | '1H' | '15M';
  weight: number;
}

interface LegResult {
  leg: BasketLeg;
  result: BacktestResult;
}

const DEFAULT_LEGS: BasketLeg[] = [
  { id: 'LEG-1', symbol: 'ES', strategyType: 'EMA_CROSSOVER', timeframe: '1H', weight: 40 },
  { id: 'LEG-2', symbol: 'GC', strategyType: 'BOLLINGER_BREAKOUT', timeframe: '1H', weight: 30 },
  { id: 'LEG-3', symbol: 'CL', strategyType: 'RSI_MEAN_REVERSION', timeframe: '1H', weight: 30 },
];

const STRATEGY_OPTS: { id: StrategyType; label: string }[] = [
  { id: 'EMA_CROSSOVER', label: 'Dual EMA Trend' },
  { id: 'RSI_MEAN_REVERSION', label: 'Wilder RSI Rev' },
  { id: 'BOLLINGER_BREAKOUT', label: 'Bollinger Breakout' },
  { id: 'MACD_MOMENTUM', label: 'MACD Momentum' },
  { id: 'MULTI_FACTOR_QUANT', label: 'Multi-Factor Alpha' },
  { id: 'OPENING_RANGE_BREAKOUT', label: 'NY Open ORB' },
];

function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 5) return 0;
  const xs = a.slice(-n);
  const ys = b.slice(-n);
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i] - mx;
    const vy = ys[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  const den = Math.sqrt(dx * dy);
  return den > 0 ? num / den : 0;
}

export const PortfolioBacktestPanel: React.FC<PortfolioBacktestPanelProps> = ({
  assets,
  presets,
  baseConfig,
}) => {
  const [legs, setLegs] = useState<BasketLeg[]>(DEFAULT_LEGS);
  const [capital, setCapital] = useState<number>(Math.max(50000, baseConfig.capital));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legResults, setLegResults] = useState<LegResult[]>([]);

  const totalWeight = useMemo(
    () => legs.reduce((s, l) => s + Math.max(0, l.weight), 0),
    [legs]
  );

  const handleRunBasket = async () => {
    if (legs.length < 2) {
      setError('Add at least 2 strategy legs to run a portfolio basket.');
      return;
    }
    if (totalWeight <= 0) {
      setError('Total allocation weight must be greater than 0%.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const uniqueSyms = new Set<string>(['SPY', ...legs.map((l) => `${l.symbol}|${l.timeframe}`)]);
      const barMap = new Map<string, OHLCVBar[]>();

      await Promise.all(
        Array.from(uniqueSyms).map(async (key) => {
          if (key === 'SPY') {
            const r = await fetch('/api/market/bars?symbol=SPY&timeframe=1H&limit=320');
            if (r.ok) {
              const j = (await r.json()) as { bars?: OHLCVBar[] };
              if (Array.isArray(j.bars)) barMap.set('SPY', j.bars);
            }
            return;
          }
          const [sym, tf] = key.split('|');
          const r = await fetch(
            `/api/market/bars?symbol=${encodeURIComponent(sym)}&timeframe=${tf}&limit=320`
          );
          if (r.ok) {
            const j = (await r.json()) as { bars?: OHLCVBar[] };
            if (Array.isArray(j.bars)) barMap.set(key, j.bars);
          }
        })
      );

      const computed: LegResult[] = [];
      for (const leg of legs) {
        const bars = barMap.get(`${leg.symbol}|${leg.timeframe}`) ?? [];
        if (bars.length < 30) continue;
        const bench = barMap.get('SPY') ?? bars;
        const fSpec = assets.find((a) => a.symbol === leg.symbol)?.futuresSpec;
        const cfg: StrategyConfig = {
          ...baseConfig,
          id: `PORT-${leg.id}`,
          name: `${leg.symbol} ${leg.strategyType}`,
          symbol: leg.symbol,
          timeframe: leg.timeframe,
          strategyType: leg.strategyType,
          capital: capital * (Math.max(0, leg.weight) / totalWeight),
          futuresContracts: fSpec ? Math.max(1, Math.round((leg.weight / totalWeight) * 3)) : undefined,
        };
        const res = runBacktest(bars, bench.length >= 30 ? bench : bars, cfg, fSpec);
        computed.push({ leg, result: res });
      }
      if (computed.length < 2) {
        setError('Could not load enough bars for at least 2 legs.');
      } else {
        setLegResults(computed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run portfolio simulation.');
    } finally {
      setRunning(false);
    }
  };

  const portfolio = useMemo(() => {
    if (legResults.length < 2) return null;
    const minLen = Math.min(...legResults.map((lr) => lr.result.series.length));
    if (minLen < 15) return null;

    const wSum = legResults.reduce((s, lr) => s + Math.max(0, lr.leg.weight), 0) || 1;
    const normWeights = legResults.map((lr) => Math.max(0, lr.leg.weight) / wSum);

    const eqSeries: BacktestPoint[] = [];
    const portRets: number[] = [];
    let peak = capital;
    let maxDdPct = 0;

    // Normalize each leg to capital = 1.0 then apply portfolio weights
    const alignedSeries = legResults.map((lr) => lr.result.series.slice(-minLen));
    const startEqs = alignedSeries.map((s) => Math.max(1, s[0].equity));
    const benchStart = Math.max(1, alignedSeries[0][0].benchmarkEquity);
    let benchPeak = capital;

    for (let i = 0; i < minLen; i++) {
      let equity = 0;
      for (let k = 0; k < alignedSeries.length; k++) {
        equity += capital * normWeights[k] * (alignedSeries[k][i].equity / startEqs[k]);
      }
      const benchEq = capital * (alignedSeries[0][i].benchmarkEquity / benchStart);
      if (i > 0) {
        const prevEq = eqSeries[i - 1].equity;
        portRets.push(prevEq > 0 ? (equity - prevEq) / prevEq : 0);
      }
      peak = Math.max(peak, equity);
      benchPeak = Math.max(benchPeak, benchEq);
      const ddPct = peak > 0 ? ((equity - peak) / peak) * 100 : 0;
      const bddPct = benchPeak > 0 ? ((benchEq - benchPeak) / benchPeak) * 100 : 0;
      maxDdPct = Math.min(maxDdPct, ddPct);

      eqSeries.push({
        timestamp: alignedSeries[0][i].timestamp,
        date: alignedSeries[0][i].date,
        close: alignedSeries[0][i].close,
        equity,
        benchmarkEquity: benchEq,
        drawdownPct: ddPct,
        benchmarkDrawdownPct: bddPct,
        signal: 0,
        positionShares: 0,
        rollingSharpe: 0,
      });
    }

    const totalReturnPct = ((eqSeries[eqSeries.length - 1].equity - capital) / capital) * 100;
    const meanR = portRets.reduce((s, v) => s + v, 0) / Math.max(1, portRets.length);
    const varR =
      portRets.reduce((s, v) => s + (v - meanR) ** 2, 0) / Math.max(1, portRets.length);
    const stdR = Math.sqrt(varR);
    const annFactor = 252 * 4;
    const sharpe = stdR > 0 ? (meanR / stdR) * Math.sqrt(annFactor) : 0;

    // Pairwise correlation matrix across legs
    const legRets = alignedSeries.map((s) => {
      const r: number[] = [];
      for (let i = 1; i < s.length; i++) {
        r.push(s[i - 1].equity > 0 ? (s[i].equity - s[i - 1].equity) / s[i - 1].equity : 0);
      }
      return r;
    });
    const corrMatrix = legRets.map((ri, i) => legRets.map((rj, j) => (i === j ? 1 : pearson(ri, rj))));

    const weightedAvgDd = legResults.reduce(
      (s, lr, i) => s + lr.result.metrics.maxDrawdownPct * normWeights[i],
      0
    );
    const weightedAvgSharpe = legResults.reduce(
      (s, lr, i) => s + lr.result.metrics.sharpeRatio * normWeights[i],
      0
    );

    return {
      series: eqSeries,
      finalEquity: eqSeries[eqSeries.length - 1].equity,
      totalReturnPct,
      maxDdPct,
      sharpe,
      ddReductionPct: Math.abs(weightedAvgDd) - Math.abs(maxDdPct),
      sharpeLift: sharpe - weightedAvgSharpe,
      corrMatrix,
      weightedAvgDd,
      weightedAvgSharpe,
    };
  }, [legResults, capital]);

  const addLeg = () => {
    if (legs.length >= 4) return;
    const candidateSyms = ['NQ', 'SPY', 'NVDA', 'RTY', 'YM', 'BTC-USD'];
    const used = new Set(legs.map((l) => l.symbol));
    const sym = candidateSyms.find((s) => !used.has(s)) ?? 'NQ';
    setLegs((prev) => [
      ...prev,
      {
        id: `LEG-${Date.now().toString(36).toUpperCase().slice(-4)}`,
        symbol: sym,
        strategyType: 'MULTI_FACTOR_QUANT',
        timeframe: '1H',
        weight: 25,
      },
    ]);
  };

  const applyPresetToBasket = () => {
    if (presets.length < 2) return;
    setLegs(
      presets.slice(0, 3).map((p, idx) => ({
        id: `P-${idx}`,
        symbol: p.symbol,
        strategyType: p.strategyType,
        timeframe: p.timeframe,
        weight: idx === 0 ? 40 : 30,
      }))
    );
  };

  return (
    <div className="space-y-3 font-mono text-xs">
      <div className="bg-[#0A0805] border border-[#3B280E] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#261D10] pb-2">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              MULTI-STRATEGY PORTFOLIO BASKET (2–4 LEGS)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-[#BFB095]">
              <span>CAPITAL $</span>
              <input
                type="number"
                step="10000"
                min={10000}
                value={capital}
                onChange={(e) => setCapital(Math.max(10000, Number(e.target.value)))}
                className="w-28 bg-[#120D07] border border-[#4F330B] px-2 py-1 text-[#FFD400] tabular-nums"
              />
            </label>
            <button
              type="button"
              onClick={applyPresetToBasket}
              className="px-2.5 py-1 bg-[#14120D] border border-[#4F330B] text-[#BFB095] hover:text-[#FFD400] text-[11px] cursor-pointer"
            >
              LOAD SAVED PRESETS
            </button>
            {legs.length < 4 && (
              <button
                type="button"
                onClick={addLeg}
                className="px-2.5 py-1 bg-[#0C1D29] border border-[#38BDF8] text-[#7DD3FC] text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>ADD LEG</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRunBasket}
              disabled={running}
              className="bb-keycap px-3.5 py-1 bg-[#FF9900] hover:bg-[#FFB000] text-black text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{running ? 'SIMULATING...' : 'RUN PORTFOLIO'}</span>
            </button>
          </div>
        </div>

        {/* Leg Builder Rows */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {legs.map((leg, idx) => (
            <div
              key={leg.id}
              className="flex flex-wrap items-center gap-2 bg-[#0F0B06] border border-[#2B1E0D] px-2.5 py-2"
            >
              <span className="text-[#FFD400] font-bold w-6">#{idx + 1}</span>
              <select
                value={leg.symbol}
                onChange={(e) =>
                  setLegs((prev) =>
                    prev.map((l) => (l.id === leg.id ? { ...l, symbol: e.target.value } : l))
                  )
                }
                className="bg-[#161009] border border-[#4F330B] px-2 py-1 text-[#FF9900] font-bold"
              >
                {assets.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol}
                  </option>
                ))}
              </select>
              <select
                value={leg.strategyType}
                onChange={(e) =>
                  setLegs((prev) =>
                    prev.map((l) =>
                      l.id === leg.id ? { ...l, strategyType: e.target.value as StrategyType } : l
                    )
                  )
                }
                className="flex-1 min-w-[130px] bg-[#161009] border border-[#4F330B] px-2 py-1 text-[#F2F2F2]"
              >
                {STRATEGY_OPTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <select
                value={leg.timeframe}
                onChange={(e) =>
                  setLegs((prev) =>
                    prev.map((l) =>
                      l.id === leg.id
                        ? { ...l, timeframe: e.target.value as '1D' | '1H' | '15M' }
                        : l
                    )
                  )
                }
                className="bg-[#161009] border border-[#4F330B] px-1.5 py-1 text-[#38BDF8]"
              >
                <option value="15M">15M</option>
                <option value="1H">1H</option>
                <option value="1D">1D</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] text-[#BFB095]">
                <span>WT%</span>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={leg.weight}
                  onChange={(e) =>
                    setLegs((prev) =>
                      prev.map((l) =>
                        l.id === leg.id ? { ...l, weight: Math.max(0, Number(e.target.value)) } : l
                      )
                    )
                  }
                  className="w-14 bg-[#161009] border border-[#4F330B] px-1.5 py-1 text-[#FFD400] tabular-nums"
                />
              </label>
              {legs.length > 2 && (
                <button
                  type="button"
                  onClick={() => setLegs((prev) => prev.filter((l) => l.id !== leg.id))}
                  title="Remove leg"
                  className="p-1 text-[#BFB095] hover:text-[#FF433D] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#BFB095]">
          <span>
            RAW WEIGHT SUM:{' '}
            <strong className={totalWeight === 100 ? 'text-[#4AF6C3]' : 'text-[#FFD400]'}>
              {totalWeight}%
            </strong>{' '}
            (auto-normalized to 100% during simulation)
          </span>
          {error && <span className="text-[#FF433D] font-bold">{error}</span>}
        </div>
      </div>

      {!portfolio ? (
        <div className="bg-[#080808] border border-[#261D10] py-16 text-center text-[#BFB095]">
          Configure 2–4 strategy legs above and click <strong className="text-[#FF9900]">RUN PORTFOLIO</strong> to simulate combined equity, drawdown reduction, and leg correlations.
        </div>
      ) : (
        <>
          {/* Combined Portfolio KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 bg-[#0A0805] border border-[#261D10] p-3 tabular-nums">
            <div>
              <div className="text-[10.5px] text-[#BFB095]">FINAL EQUITY</div>
              <div className="text-sm font-bold text-[#FFD400]">
                ${portfolio.finalEquity.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[#BFB095]">PORTFOLIO RET</div>
              <div
                className={`text-sm font-bold ${
                  portfolio.totalReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'
                }`}
              >
                {portfolio.totalReturnPct >= 0 ? '+' : ''}
                {portfolio.totalReturnPct.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[#BFB095]">COMBINED SHARPE</div>
              <div className="text-sm font-bold text-[#FFD400]">{portfolio.sharpe.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-[#BFB095]">COMBINED MAX DD</div>
              <div className="text-sm font-bold text-[#FF433D]">{portfolio.maxDdPct.toFixed(2)}%</div>
            </div>
            <div>
              <div className="text-[10.5px] text-[#BFB095]">DD REDUCTION</div>
              <div
                className={`text-sm font-bold ${
                  portfolio.ddReductionPct >= 0 ? 'text-[#4AF6C3]' : 'text-[#FF433D]'
                }`}
              >
                {portfolio.ddReductionPct >= 0 ? '+' : ''}
                {portfolio.ddReductionPct.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[#BFB095]">SHARPE LIFT</div>
              <div
                className={`text-sm font-bold ${
                  portfolio.sharpeLift >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'
                }`}
              >
                {portfolio.sharpeLift >= 0 ? '+' : ''}
                {portfolio.sharpeLift.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-8 bg-[#080808] border border-[#261D10]">
              <EquityDrawdownChart
                series={portfolio.series}
                benchmarkSymbol="SPY"
                height={330}
              />
            </div>

            <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3 flex flex-col gap-3">
              <div>
                <h3 className="font-display text-xs font-bold text-[#FF9900] mb-2">
                  LEG PERFORMANCE BREAKDOWN
                </h3>
                <table className="w-full text-[11px] tabular-nums border-collapse">
                  <thead>
                    <tr className="border-b border-[#261D10] text-[#BFB095] text-left">
                      <th className="py-1">LEG</th>
                      <th className="py-1 text-right">WT</th>
                      <th className="py-1 text-right">RET%</th>
                      <th className="py-1 text-right">SHRP</th>
                      <th className="py-1 text-right">DD%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {legResults.map((lr) => {
                      const normWt = (lr.leg.weight / Math.max(1, totalWeight)) * 100;
                      const m = lr.result.metrics;
                      return (
                        <tr key={lr.leg.id} className="border-b border-[#1A140B]">
                          <td className="py-1.5 font-bold text-[#FFD400]">
                            {lr.leg.symbol}
                            <span className="text-[#BFB095] font-normal ml-1">{lr.leg.timeframe}</span>
                          </td>
                          <td className="py-1.5 text-right text-[#38BDF8]">{normWt.toFixed(0)}%</td>
                          <td
                            className={`py-1.5 text-right font-bold ${
                              m.totalReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'
                            }`}
                          >
                            {m.totalReturnPct >= 0 ? '+' : ''}
                            {m.totalReturnPct.toFixed(1)}%
                          </td>
                          <td className="py-1.5 text-right text-[#F2F2F2]">{m.sharpeRatio.toFixed(2)}</td>
                          <td className="py-1.5 text-right text-[#FF433D]">{m.maxDrawdownPct.toFixed(1)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-[#261D10] pt-2">
                <h3 className="font-display text-xs font-bold text-[#FF9900] mb-2">
                  PAIRWISE RETURN CORRELATION
                </h3>
                <table className="w-full text-[11px] tabular-nums border-collapse">
                  <thead>
                    <tr>
                      <th className="p-1 text-left text-[#BFB095]" />
                      {legResults.map((lr) => (
                        <th key={lr.leg.id} className="p-1 text-center text-[#FFD400]">
                          {lr.leg.symbol}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {legResults.map((rowLr, rIdx) => (
                      <tr key={rowLr.leg.id}>
                        <td className="p-1 font-bold text-[#FF9900]">{rowLr.leg.symbol}</td>
                        {portfolio.corrMatrix[rIdx].map((val, cIdx) => {
                          const bg =
                            rIdx === cIdx
                              ? 'bg-[#261D10] text-[#FFD400]'
                              : val >= 0.5
                              ? 'bg-[#451111] text-[#FCA5A5]'
                              : val <= 0.1
                              ? 'bg-[#073820] text-[#86EFAC]'
                              : 'bg-[#171717] text-[#E5E5E5]';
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
            </div>
          </div>
        </>
      )}
    </div>
  );
};
