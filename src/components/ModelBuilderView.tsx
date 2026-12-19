import React, { useMemo, useState } from 'react';
import { Activity, Check, Code2, Copy, Cpu, Rocket, Save } from 'lucide-react';
import type {
  OHLCVBar,
  SizingModel,
  StrategyConfig,
  StrategyType,
  UniverseAsset,
  WalkForwardResult,
} from '../types/quant';
import {
  generateAlgoCode,
  runBacktest,
  runWalkForwardOptimization,
} from '../engine/quantEngine';
import { EquityDrawdownChart } from './Charts';
import { CodeExportModal } from './CodeExportModal';

interface ModelBuilderViewProps {
  assets: UniverseAsset[];
  config: StrategyConfig;
  bars: OHLCVBar[];
  benchmarkBars: OHLCVBar[];
  onSavePreset: (cfg: StrategyConfig) => void;
  onDeployAlgo: (cfg: StrategyConfig, maxPosUsd: number, maxDailyLossUsd: number) => void;
  onRunInLab: (cfg: StrategyConfig) => void;
}

export const ModelBuilderView: React.FC<ModelBuilderViewProps> = ({
  assets,
  config,
  bars,
  benchmarkBars,
  onSavePreset,
  onDeployAlgo,
  onRunInLab,
}) => {
  const [draft, setDraft] = useState<StrategyConfig>(() => ({
    ...config,
    id: `MODL-${Date.now().toString(36).toUpperCase().slice(-4)}`,
    name: `${config.symbol} Custom Quant Alpha Model`,
  }));
  const [maxPositionUsd, setMaxPositionUsd] = useState(100_000);
  const [maxDailyLossUsd, setMaxDailyLossUsd] = useState(3_500);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [wfResult, setWfResult] = useState<WalkForwardResult | null>(null);
  const [showExport, setShowExport] = useState(false);

  const activeAsset = useMemo(
    () => assets.find((a) => a.symbol === draft.symbol),
    [assets, draft.symbol]
  );

  const previewResult = useMemo(() => {
    if (bars.length < 40) return null;
    return runBacktest(
      bars,
      benchmarkBars.length > 0 ? benchmarkBars : bars,
      draft,
      activeAsset?.futuresSpec
    );
  }, [bars, benchmarkBars, draft, activeAsset]);

  const algoCode = useMemo(() => generateAlgoCode(draft), [draft]);

  const updateParam = (key: keyof StrategyConfig['params'], val: number) => {
    setDraft((prev) => ({
      ...prev,
      params: { ...prev.params, [key]: val },
    }));
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(algoCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = () => {
    onSavePreset(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleRunWalkForward = () => {
    if (bars.length < 80) return;
    const res = runWalkForwardOptimization(
      bars,
      benchmarkBars.length > 0 ? benchmarkBars : bars,
      draft,
      activeAsset?.futuresSpec,
      4,
      activeAsset?.forexSpec
    );
    setWfResult(res);
  };

  const pm = previewResult?.metrics;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 p-3">
      {/* Left: Factor Alpha & Risk Model Composer */}
      <div className="xl:col-span-5 bg-[#080808] border border-[#261D10] p-3 space-y-3 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-[#261D10] pb-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              QUANT MODEL ARCHITECT &amp; FACTOR STUDIO
            </h1>
          </div>
          <span className="text-[10px] text-[#38BDF8]">ALPHA COMPOSER</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">MODEL NAME</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#FFD000] focus:outline-none focus:border-[#FF9900]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">TARGET INSTRUMENT</label>
            <select
              value={draft.symbol}
              onChange={(e) => setDraft({ ...draft, symbol: e.target.value })}
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#FF9900]"
            >
              {assets.map((a) => (
                <option key={a.symbol} value={a.symbol}>
                  {a.symbol} — {a.sector}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">ALPHA ENGINE</label>
            <select
              value={draft.strategyType}
              onChange={(e) =>
                setDraft({ ...draft, strategyType: e.target.value as StrategyType })
              }
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1.5 text-[#FFD000]"
            >
              <option value="OPENING_RANGE_BREAKOUT">15M NY Open Range Breakout (ORB)</option>
              <option value="CUSTOM_RULE_BUILDER">Custom Strategy Rule Builder</option>
              <option value="MULTI_FACTOR_QUANT">Multi-Factor Alpha Composite</option>
              <option value="EMA_CROSSOVER">Dual EMA Trend Crossover</option>
              <option value="RSI_MEAN_REVERSION">Wilder RSI Mean Reversion</option>
              <option value="BOLLINGER_BREAKOUT">Bollinger Volatility Breakout</option>
              <option value="MACD_MOMENTUM">MACD Histogram Momentum</option>
              <option value="ZSCORE_PAIRS_STATARB">Z-Score Statistical Mean-Rev</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">RISK SIZING MODEL</label>
            <select
              value={draft.sizingModel}
              onChange={(e) =>
                setDraft({ ...draft, sizingModel: e.target.value as SizingModel })
              }
              className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1.5 text-[#38BDF8]"
            >
              <option value="VOL_TARGET">Inverse Volatility Target</option>
              <option value="ATR_RISK_PARITY">ATR Risk-Parity</option>
              <option value="KELLY_FRACTIONAL">Half-Kelly Dynamic Edge</option>
              <option value="FIXED_PCT">Fixed Capital Fraction</option>
            </select>
          </div>
        </div>

        {/* Multi-Factor Alpha Weights */}
        <div className="border-t border-[#1E170C] pt-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#FF9900]">
              FACTOR SIGNAL WEIGHTS (TANH NORMALIZED)
            </span>
            <span className="text-[10px] text-[#8C734B]">REAL-TIME EVALUATION</span>
          </div>

          {[
            { key: 'trendWeight' as const, label: 'EMA TREND SLOPE WEIGHT', color: 'text-[#FF9900]' },
            { key: 'momentumWeight' as const, label: '10-BAR MOMENTUM ROC WEIGHT', color: 'text-[#38BDF8]' },
            { key: 'meanRevWeight' as const, label: 'Z-SCORE MEAN-REVERSION WEIGHT', color: 'text-[#00D26A]' },
            { key: 'volWeight' as const, label: 'VOLATILITY REGIME FILTER WEIGHT', color: 'text-[#FFD000]' },
          ].map((item) => (
            <div key={item.key}>
              <div className="flex justify-between text-[10px] mb-0.5">
                <span className="text-[#A88654]">{item.label}</span>
                <span className={`font-bold ${item.color}`}>
                  {(draft.params[item.key] * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.params[item.key]}
                onChange={(e) => updateParam(item.key, Number(e.target.value))}
                className="w-full accent-[#FF9900]"
              />
            </div>
          ))}
        </div>

        {/* Algo Risk Guardrails */}
        <div className="border-t border-[#1E170C] pt-2.5 space-y-2">
          <div className="text-[10px] font-bold text-[#FF9900]">
            PRODUCTION ALGO RISK GUARDRAILS
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-[#8C734B] mb-1">MAX POSITION ($)</label>
              <input
                type="number"
                step="5000"
                value={maxPositionUsd}
                onChange={(e) => setMaxPositionUsd(Math.max(1000, Number(e.target.value)))}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#E5E5E5] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B] mb-1">MAX DAILY LOSS ($)</label>
              <input
                type="number"
                step="500"
                value={maxDailyLossUsd}
                onChange={(e) => setMaxDailyLossUsd(Math.max(250, Number(e.target.value)))}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FF3B30] tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              onClick={handleSave}
              className="bb-keycap px-3 py-1.5 bg-[#1B1409] border border-[#FF9900] text-[#FFD000] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savedNotice ? 'PRESET SAVED' : 'SAVE MODEL PRESET'}</span>
            </button>
            <button
              onClick={() => onRunInLab(draft)}
              className="bb-keycap px-3 py-1.5 bg-[#141E2B] border border-[#38BDF8] text-[#38BDF8] text-[11px] font-bold cursor-pointer"
            >
              LOAD IN LAB [F2]
            </button>
            <button
              onClick={handleRunWalkForward}
              className="bb-keycap px-3 py-1.5 bg-[#1B1409] border border-[#FFD000] text-[#FFD000] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>RUN WALK-FORWARD VALIDATION (OOS)</span>
            </button>
            <button
              onClick={() => onDeployAlgo(draft, maxPositionUsd, maxDailyLossUsd)}
              className="bb-keycap px-3.5 py-1.5 bg-[#007A3D] hover:bg-[#00994D] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>DEPLOY ALGO [F7]</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right: Live Model Evaluation, Walk-Forward OOS Stress & Production Algo Code */}
      <div className="xl:col-span-7 flex flex-col gap-3">
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-2.5">
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              LIVE IN-SAMPLE MODEL EVALUATION ({draft.symbol})
            </h2>
            <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
              <span>
                RET{' '}
                <strong className={(pm?.totalReturnPct ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                  {pm ? `${pm.totalReturnPct >= 0 ? '+' : ''}${pm.totalReturnPct.toFixed(2)}%` : '--'}
                </strong>
              </span>
              <span>
                SHARPE <strong className="text-[#FFD000]">{pm ? pm.sharpeRatio.toFixed(2) : '--'}</strong>
              </span>
              <span>
                MAX DD <strong className="text-[#FF3B30]">{pm ? `${pm.maxDrawdownPct.toFixed(2)}%` : '--'}</strong>
              </span>
              <span>
                WIN% <strong className="text-[#E5E5E5]">{pm ? `${pm.winRatePct.toFixed(1)}%` : '--'}</strong>
              </span>
            </div>
          </div>

          {previewResult ? (
            <EquityDrawdownChart
              series={previewResult.series}
              benchmarkSymbol={draft.benchmark}
              height={230}
            />
          ) : (
            <div className="h-[230px] flex items-center justify-center font-mono text-xs text-[#8C734B]">
              Loading series for model preview...
            </div>
          )}
        </div>

        {/* Rolling Walk-Forward Out-of-Sample & Slippage Stress Panel */}
        <div className="bg-[#080808] border border-[#261D10] p-3 space-y-2.5 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E170C] pb-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#FFD000]" />
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                WALK-FORWARD OOS VALIDATION &amp; SLIPPAGE STRESS
              </h2>
            </div>
            <button
              type="button"
              onClick={handleRunWalkForward}
              className="px-2.5 py-1 bg-[#141E2B] border border-[#38BDF8] text-[#38BDF8] text-[10px] font-bold cursor-pointer"
            >
              {wfResult ? 'RE-RUN 4-FOLD WFO' : 'RUN 4-FOLD WFO'}
            </button>
          </div>

          {wfResult ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
                <div className="bg-[#0C0906] border border-[#1E170C] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8C734B]">OOS STABILITY RATIO</div>
                  <div className={`text-sm font-bold ${wfResult.oosStabilityRatio >= 0.7 ? 'text-[#00D26A]' : 'text-[#FFD000]'}`}>
                    {wfResult.oosStabilityRatio.toFixed(2)}x
                  </div>
                </div>
                <div className="bg-[#0C0906] border border-[#1E170C] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8C734B]">AVG IS SHARPE</div>
                  <div className="text-sm font-bold text-[#38BDF8]">{wfResult.avgInSampleSharpe.toFixed(2)}</div>
                </div>
                <div className="bg-[#0C0906] border border-[#1E170C] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8C734B]">AVG OOS SHARPE</div>
                  <div className={`text-sm font-bold ${wfResult.avgOutSampleSharpe >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {wfResult.avgOutSampleSharpe.toFixed(2)}
                  </div>
                </div>
                <div className="bg-[#0C0906] border border-[#1E170C] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8C734B]">COMBINED OOS RET</div>
                  <div className={`text-sm font-bold ${wfResult.combinedOosReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {wfResult.combinedOosReturnPct >= 0 ? '+' : ''}
                    {wfResult.combinedOosReturnPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[11px] tabular-nums border-collapse">
                  <thead>
                    <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                      <th className="py-1.5 px-2 text-left">FOLD</th>
                      <th className="py-1.5 px-2 text-left">TRAIN WINDOW</th>
                      <th className="py-1.5 px-2 text-left">OOS TEST WINDOW</th>
                      <th className="py-1.5 px-2 text-center">BEST PARAMS</th>
                      <th className="py-1.5 px-2 text-right">IS SHARPE</th>
                      <th className="py-1.5 px-2 text-right">OOS SHARPE</th>
                      <th className="py-1.5 px-2 text-right">OOS RET</th>
                      <th className="py-1.5 px-2 text-right">OOS MAX DD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wfResult.folds.map((f) => (
                      <tr key={f.fold} className="border-b border-[#16110A] hover:bg-[#120E08]">
                        <td className="py-1.5 px-2 font-bold text-[#FF9900]">F{f.fold}</td>
                        <td className="py-1.5 px-2 text-[#8C734B]">{f.trainRange}</td>
                        <td className="py-1.5 px-2 text-[#D4D4D4]">{f.testRange}</td>
                        <td className="py-1.5 px-2 text-center text-[#38BDF8]">
                          {f.bestFast}/{f.bestSlow}
                        </td>
                        <td className="py-1.5 px-2 text-right text-[#FFD000]">{f.inSampleSharpe.toFixed(2)}</td>
                        <td className={`py-1.5 px-2 text-right font-bold ${f.outSampleSharpe >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                          {f.outSampleSharpe.toFixed(2)}
                        </td>
                        <td className={`py-1.5 px-2 text-right font-bold ${f.outSampleReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                          {f.outSampleReturnPct >= 0 ? '+' : ''}
                          {f.outSampleReturnPct.toFixed(2)}%
                        </td>
                        <td className="py-1.5 px-2 text-right text-[#FF3B30]">{f.outSampleMaxDdPct.toFixed(2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <div className="text-[10px] text-[#8C734B] mb-1">
                  SLIPPAGE SENSITIVITY STRESS SWEEP (EXECUTION ROBUSTNESS)
                </div>
                <div className="grid grid-cols-5 gap-2 tabular-nums">
                  {wfResult.slippageStress.map((s) => (
                    <div key={s.slippageBps} className="bg-[#0C0906] border border-[#1E170C] p-1.5 text-center">
                      <div className="text-[10px] text-[#A88654]">{s.slippageBps} BPS</div>
                      <div className={`text-xs font-bold ${s.returnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                        {s.returnPct >= 0 ? '+' : ''}
                        {s.returnPct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-[#FFD000]">SR {s.sharpe.toFixed(2)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-4 text-[11px] text-[#8C734B]">
              Click <strong className="text-[#FFD000]">RUN WALK-FORWARD VALIDATION (OOS)</strong> to verify rolling out-of-sample stability and test execution decay from 0 bps to 10 bps slippage.
            </div>
          )}
        </div>

        {/* Production TypeScript Algo Module Output */}
        <div className="bg-[#080808] border border-[#261D10] flex flex-col flex-1">
          <div className="px-3 py-2 border-b border-[#261D10] flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              GENERATED EXECUTION MODULE (ALPACA &amp; IBKR ADAPTER COMPATIBLE)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowExport(true)}
                className="px-2.5 py-1 bg-[#071E29] border border-[#38BDF8] hover:bg-[#0D3245] text-[#7DD3FC] font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Code2 className="w-3 h-3" />
                <span>PINE / PYTHON</span>
              </button>
              <button
                onClick={handleCopy}
                className="bb-keycap px-2.5 py-1 bg-[#141414] border border-[#3B2B14] hover:border-[#FF9900] text-[#FFD000] font-mono text-[10px] flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-[#00D26A]" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'COPIED' : 'COPY TS MODULE'}</span>
              </button>
            </div>
          </div>
          <pre className="p-3 bg-[#040404] text-[#F5B041] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-52">
            <code>{algoCode}</code>
          </pre>
        </div>
      </div>
      <CodeExportModal
        open={showExport}
        onClose={() => setShowExport(false)}
        config={draft}
      />
    </div>
  );
};

