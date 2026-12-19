import React, { useMemo, useState } from 'react';
import { Activity, Grid, ShieldAlert, TrendingUp } from 'lucide-react';
import type { OHLCVBar, StrategyConfig, UniverseAsset } from '../types/quant';
import { runParameterSweep, runWalkForwardOptimization } from '../engine/quantEngine';

interface WalkForwardPanelProps {
  config: StrategyConfig;
  bars: OHLCVBar[];
  benchmarkBars: OHLCVBar[];
  activeAsset?: UniverseAsset;
  onApplyParams: (fastPeriod: number, slowPeriod: number) => void;
}

const FAST_GRID = [6, 9, 12, 15, 18, 22, 26];
const SLOW_GRID = [20, 26, 32, 38, 45, 55, 65];

export const WalkForwardPanel: React.FC<WalkForwardPanelProps> = ({
  config,
  bars,
  benchmarkBars,
  activeAsset,
  onApplyParams,
}) => {
  const [foldsCount, setFoldsCount] = useState(4);
  const [metric, setMetric] = useState<'sharpe' | 'totalReturnPct'>('sharpe');

  const bench = benchmarkBars.length > 0 ? benchmarkBars : bars;

  const wf = useMemo(() => {
    if (bars.length < 100) return null;
    return runWalkForwardOptimization(
      bars,
      bench,
      config,
      activeAsset?.futuresSpec,
      foldsCount,
      activeAsset?.forexSpec
    );
  }, [bars, bench, config, activeAsset, foldsCount]);

  const heatmap = useMemo(() => {
    if (bars.length < 80) return null;
    const grid = runParameterSweep(
      bars,
      bench,
      config,
      'fastPeriod',
      FAST_GRID,
      'slowPeriod',
      SLOW_GRID,
      activeAsset?.futuresSpec,
      activeAsset?.forexSpec
    );
    const best = [...grid].sort((a, b) => b.sharpe - a.sharpe)[0];
    const positiveShare =
      grid.length > 0
        ? (grid.filter((g) => g.sharpe > 0).length / grid.length) * 100
        : 0;
    return { grid, best, positiveShare };
  }, [bars, bench, config]);

  if (bars.length < 100 || !wf) {
    return (
      <div className="bg-[#080808] border border-[#261D10] p-6 font-mono text-xs text-[#8C734B] text-center">
        Load at least 100 historical bars for {config.symbol} to execute Walk-Forward Optimization.
      </div>
    );
  }

  const robustnessVerdict =
    wf.oosStabilityRatio >= 0.7 && wf.avgOutSampleSharpe > 0.3
      ? { label: 'ROBUST EDGE', cls: 'border-[#00D26A] bg-[#062917] text-[#6EE7B7]' }
      : wf.oosStabilityRatio >= 0.4 && wf.avgOutSampleSharpe >= 0
      ? { label: 'MODERATE STABILITY', cls: 'border-[#FFD000] bg-[#261C06] text-[#FDE68A]' }
      : { label: 'OVERFIT RISK', cls: 'border-[#FF3B30] bg-[#2B0B0B] text-[#FCA5A5]' };

  const maxAbsSharpe = Math.max(
    1,
    ...wf.folds.map((f) => Math.max(Math.abs(f.inSampleSharpe), Math.abs(f.outSampleSharpe)))
  );

  return (
    <div className="space-y-3 font-mono text-xs tabular-nums">
      {/* Header & Fold Control */}
      <div className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#FF9900]" />
          <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            WALK-FORWARD OPTIMIZATION &amp; OVERFIT AUDIT · {config.symbol} ({config.timeframe})
          </h2>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-[#8C734B]">ROLLING FOLDS</span>
          {[3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setFoldsCount(n)}
              className={`px-2 py-0.5 border cursor-pointer ${
                foldsCount === n
                  ? 'bg-[#FF9900] text-black border-[#FFD000] font-bold'
                  : 'bg-[#120C05] text-[#A88654] border-[#3B280E] hover:text-[#FFD000]'
              }`}
            >
              {n}x
            </button>
          ))}
          <span className={`ml-2 px-2 py-0.5 border text-[10px] font-bold ${robustnessVerdict.cls}`}>
            {robustnessVerdict.label}
          </span>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">AVG IN-SAMPLE SHARPE</div>
          <div className="text-xl font-bold text-[#FFD000] mt-0.5">
            {wf.avgInSampleSharpe.toFixed(2)}
          </div>
          <div className="text-[10px] text-[#8C734B]">Optimized on training slices</div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">AVG OUT-OF-SAMPLE SHARPE</div>
          <div
            className={`text-xl font-bold mt-0.5 ${
              wf.avgOutSampleSharpe >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'
            }`}
          >
            {wf.avgOutSampleSharpe.toFixed(2)}
          </div>
          <div className="text-[10px] text-[#8C734B]">Unseen forward windows</div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">OOS STABILITY RATIO</div>
          <div
            className={`text-xl font-bold mt-0.5 ${
              wf.oosStabilityRatio >= 0.7
                ? 'text-[#00E676]'
                : wf.oosStabilityRatio >= 0.4
                ? 'text-[#FFD000]'
                : 'text-[#FF3B30]'
            }`}
          >
            {(wf.oosStabilityRatio * 100).toFixed(0)}%
          </div>
          <div className="text-[10px] text-[#8C734B]">Target &gt;= 70% retention</div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">COMBINED OOS RETURN</div>
          <div
            className={`text-xl font-bold mt-0.5 ${
              wf.combinedOosReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'
            }`}
          >
            {wf.combinedOosReturnPct >= 0 ? '+' : ''}
            {wf.combinedOosReturnPct.toFixed(2)}%
          </div>
          <div className="text-[10px] text-[#8C734B]">Chained forward folds</div>
        </div>
      </div>

      {/* IS vs OOS Visual Comparison & Slippage Stress Ladder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-7 bg-[#080808] border border-[#261D10] p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#1E170C] pb-1.5">
            <div className="flex items-center gap-2 text-[#FF9900] font-bold">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>IN-SAMPLE VS OUT-OF-SAMPLE SHARPE BY FOLD</span>
            </div>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="text-[#FFD000]">■ IN-SAMPLE</span>
              <span className="text-[#00D26A]">■ OUT-OF-SAMPLE</span>
            </div>
          </div>

          <div className="space-y-2.5">
            {wf.folds.map((f) => {
              const isW = Math.min(100, (Math.abs(f.inSampleSharpe) / maxAbsSharpe) * 100);
              const oosW = Math.min(100, (Math.abs(f.outSampleSharpe) / maxAbsSharpe) * 100);
              return (
                <div key={f.fold} className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#E5E5E5] font-bold">
                      FOLD {f.fold} · OPT ({f.bestFast}/{f.bestSlow})
                    </span>
                    <span className="text-[#8C734B]">
                      IS {f.inSampleSharpe.toFixed(2)} | OOS{' '}
                      <strong className={f.outSampleSharpe >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                        {f.outSampleSharpe.toFixed(2)}
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 h-3">
                    <div className="bg-[#120D05] border border-[#2B1F0D] overflow-hidden">
                      <div
                        className="h-full bg-[#FFD000]"
                        style={{ width: `${Math.max(4, isW)}%` }}
                      />
                    </div>
                    <div className="bg-[#120D05] border border-[#2B1F0D] overflow-hidden">
                      <div
                        className={`h-full ${
                          f.outSampleSharpe >= 0 ? 'bg-[#00D26A]' : 'bg-[#FF3B30]'
                        }`}
                        style={{ width: `${Math.max(4, oosW)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-[10px] border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] text-[#A88654] border-b border-[#261D10]">
                  <th className="py-1.5 px-2 text-left">FOLD</th>
                  <th className="py-1.5 px-2 text-left">OOS WINDOW</th>
                  <th className="py-1.5 px-2 text-center">PARAMS</th>
                  <th className="py-1.5 px-2 text-right">IS RET</th>
                  <th className="py-1.5 px-2 text-right">OOS RET</th>
                  <th className="py-1.5 px-2 text-right">OOS DD</th>
                  <th className="py-1.5 px-2 text-right">TRADES</th>
                </tr>
              </thead>
              <tbody>
                {wf.folds.map((f) => (
                  <tr key={f.fold} className="border-b border-[#16110A] hover:bg-[#120E08]">
                    <td className="py-1.5 px-2 text-[#FF9900] font-bold">#{f.fold}</td>
                    <td className="py-1.5 px-2 text-[#A88654]">{f.testRange}</td>
                    <td className="py-1.5 px-2 text-center text-[#38BDF8]">
                      <button
                        type="button"
                        onClick={() => onApplyParams(f.bestFast, f.bestSlow)}
                        className="underline cursor-pointer hover:text-[#FFD000]"
                        title="Apply parameters to Backtest Engine"
                      >
                        {f.bestFast}/{f.bestSlow}
                      </button>
                    </td>
                    <td className={`py-1.5 px-2 text-right ${f.inSampleReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {f.inSampleReturnPct >= 0 ? '+' : ''}
                      {f.inSampleReturnPct.toFixed(1)}%
                    </td>
                    <td className={`py-1.5 px-2 text-right font-bold ${f.outSampleReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {f.outSampleReturnPct >= 0 ? '+' : ''}
                      {f.outSampleReturnPct.toFixed(1)}%
                    </td>
                    <td className="py-1.5 px-2 text-right text-[#FF453A]">
                      {f.outSampleMaxDdPct.toFixed(1)}%
                    </td>
                    <td className="py-1.5 px-2 text-right text-[#E5E5E5]">{f.outSampleTrades}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Slippage Stress Sensitivity Ladder */}
        <div className="xl:col-span-5 bg-[#080808] border border-[#261D10] p-3 space-y-2.5">
          <div className="flex items-center gap-2 border-b border-[#1E170C] pb-1.5 text-[#FF9900] font-bold">
            <ShieldAlert className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>EXECUTION SLIPPAGE STRESS LADDER</span>
          </div>
          <p className="text-[10px] text-[#8C734B]">
            Verify whether this strategy stays profitable under realistic CME fill slippage (0 to 10 bps per side).
          </p>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-[#0F0C07] text-[#A88654] border-b border-[#261D10]">
                <th className="py-1.5 px-2 text-left">SLIPPAGE</th>
                <th className="py-1.5 px-2 text-right">NET RET</th>
                <th className="py-1.5 px-2 text-right">SHARPE</th>
                <th className="py-1.5 px-2 text-right">PROFIT FAC</th>
              </tr>
            </thead>
            <tbody>
              {wf.slippageStress.map((s) => (
                <tr key={s.slippageBps} className="border-b border-[#16110A]">
                  <td className="py-1.5 px-2 text-[#FFD000] font-bold">
                    {s.slippageBps.toFixed(1)} bps
                  </td>
                  <td className={`py-1.5 px-2 text-right font-bold ${s.returnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {s.returnPct >= 0 ? '+' : ''}
                    {s.returnPct.toFixed(2)}%
                  </td>
                  <td className={`py-1.5 px-2 text-right ${s.sharpe >= 0.5 ? 'text-[#00D26A]' : s.sharpe >= 0 ? 'text-[#FFD000]' : 'text-[#FF3B30]'}`}>
                    {s.sharpe.toFixed(2)}
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#38BDF8]">
                    {s.profitFactor.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7x7 Parameter Robustness Heatmap */}
      {heatmap && (
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <Grid className="w-4 h-4 text-[#FF9900]" />
              <span className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                PARAMETER ROBUSTNESS HEATMAP (FAST × SLOW) — CLICK ANY CELL TO APPLY
              </span>
            </div>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="text-[#00D26A]">
                POSITIVE CELLS: <strong>{heatmap.positiveShare.toFixed(0)}%</strong>
              </span>
              {heatmap.best && (
                <span className="text-[#FFD000]">
                  PEAK: {heatmap.best.paramA}/{heatmap.best.paramB} (SHARPE {heatmap.best.sharpe.toFixed(2)})
                </span>
              )}
              <button
                type="button"
                onClick={() => setMetric(metric === 'sharpe' ? 'totalReturnPct' : 'sharpe')}
                className="px-2 py-0.5 border border-[#38BDF8] text-[#38BDF8] cursor-pointer"
              >
                {metric === 'sharpe' ? 'METRIC: SHARPE' : 'METRIC: RET %'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[10px] border-collapse">
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-[#8C734B]">FAST \ SLOW</th>
                  {SLOW_GRID.map((s) => (
                    <th key={s} className="p-1.5 text-center text-[#FFD000]">
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FAST_GRID.map((f) => (
                  <tr key={f}>
                    <td className="p-1.5 font-bold text-[#FF9900]">{f}</td>
                    {SLOW_GRID.map((s) => {
                      const pt = heatmap.grid.find((g) => g.paramA === f && g.paramB === s);
                      const val = pt ? pt[metric] : 0;
                      const isPeak =
                        heatmap.best && heatmap.best.paramA === f && heatmap.best.paramB === s;
                      const cellBg =
                        val >= (metric === 'sharpe' ? 1.5 : 25)
                          ? 'bg-[#064E29] text-[#6EE7B7]'
                          : val >= (metric === 'sharpe' ? 0.7 : 8)
                          ? 'bg-[#0A2E1A] text-[#A7F3D0]'
                          : val >= 0
                          ? 'bg-[#17130A] text-[#E5E5E5]'
                          : 'bg-[#3A1010] text-[#FCA5A5]';
                      return (
                        <td
                          key={s}
                          onClick={() => onApplyParams(f, s)}
                          title={`Click to apply Fast=${f}, Slow=${s} (Trades: ${pt?.trades ?? 0}, MaxDD: ${pt?.maxDrawdownPct ?? 0}%)`}
                          className={`p-1.5 text-center border border-[#241A0C] cursor-pointer hover:ring-1 hover:ring-[#FFD000] ${cellBg} ${
                            isPeak ? 'ring-1 ring-[#FF9900] font-bold' : ''
                          }`}
                        >
                          {metric === 'sharpe' ? val.toFixed(2) : `${val.toFixed(1)}%`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-[#8C734B] mt-2">
            Look for wide green plateaus instead of a single isolated peak. Broad profitable zones indicate stronger resilience on live unseen markets.
          </p>
        </div>
      )}
    </div>
  );
};
