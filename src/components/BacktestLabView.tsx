import React, { useMemo, useState } from 'react';
import { Code2, Grid, Play, Plus, Sliders, Trash2, TrendingUp } from 'lucide-react';
import type {
  BacktestResult,
  CustomConditionRule,
  CustomStrategySpec,
  OHLCVBar,
  OptimizationPoint,
  OrbConfig,
  RuleOperand,
  RuleOperator,
  SizingModel,
  StrategyConfig,
  StrategyType,
  UniverseAsset,
} from '../types/quant';
import { DEFAULT_CUSTOM_RULES, DEFAULT_ORB_CONFIG } from '../data/presets';
import { runParameterSweep } from '../engine/quantEngine';
import { CandlestickChart, EquityDrawdownChart } from './Charts';
import { CodeExportModal } from './CodeExportModal';
import {
  MonteCarloStressPanel,
  StrategyComparisonPanel,
} from './StrategyLabAnalytics';
import { WalkForwardPanel } from './WalkForwardPanel';
import { PortfolioBacktestPanel } from './PortfolioBacktestPanel';

interface BacktestLabViewProps {
  assets: UniverseAsset[];
  presets: StrategyConfig[];
  config: StrategyConfig;
  onChangeConfig: (cfg: StrategyConfig) => void;
  onRunBacktest: (overrideConfig?: StrategyConfig) => void;
  result: BacktestResult | null;
  history: BacktestResult[];
  onSelectHistoryRun: (run: BacktestResult) => void;
  onOpenTearSheet: () => void;
  bars: OHLCVBar[];
  benchmarkBars: OHLCVBar[];
}

const STRATEGY_LABELS: Record<StrategyType, string> = {
  OPENING_RANGE_BREAKOUT: 'NY Open Opening Range Breakout (ORB)',
  CUSTOM_RULE_BUILDER: 'Custom Strategy Rule Builder',
  EMA_CROSSOVER: 'Dual EMA Trend Crossover',
  RSI_MEAN_REVERSION: 'Wilder RSI Mean Reversion',
  BOLLINGER_BREAKOUT: 'Bollinger Volatility Breakout',
  MACD_MOMENTUM: 'MACD Histogram Momentum',
  ZSCORE_PAIRS_STATARB: 'Z-Score Statistical Mean-Rev',
  MULTI_FACTOR_QUANT: 'Multi-Factor Alpha Composite',
};

const RULE_OPERANDS: { value: RuleOperand; label: string }[] = [
  { value: 'CLOSE', label: 'Close' },
  { value: 'OPEN', label: 'Open' },
  { value: 'HIGH', label: 'High' },
  { value: 'LOW', label: 'Low' },
  { value: 'ORB_HIGH', label: 'NY ORB High' },
  { value: 'ORB_LOW', label: 'NY ORB Low' },
  { value: 'VWAP', label: 'Session VWAP' },
  { value: 'EMA_FAST', label: 'EMA Fast' },
  { value: 'EMA_SLOW', label: 'EMA Slow' },
  { value: 'SMA_20', label: 'SMA 20' },
  { value: 'RSI_14', label: 'RSI 14' },
  { value: 'BB_UPPER', label: 'BB Upper' },
  { value: 'BB_LOWER', label: 'BB Lower' },
  { value: 'VALUE', label: 'Fixed Value' },
];

const RULE_OPERATORS: { value: RuleOperator; label: string }[] = [
  { value: '>', label: '>' },
  { value: '<', label: '<' },
  { value: 'CROSSES_ABOVE', label: 'Crosses Above' },
  { value: 'CROSSES_BELOW', label: 'Crosses Below' },
];

const SIZING_LABELS: Record<SizingModel, string> = {
  FIXED_PCT: 'Fixed Capital Fraction',
  VOL_TARGET: 'Inverse Volatility Target',
  KELLY_FRACTIONAL: 'Half-Kelly Dynamic Edge',
  ATR_RISK_PARITY: 'ATR Risk-Parity Sizing',
};

export const BacktestLabView: React.FC<BacktestLabViewProps> = ({
  assets,
  presets,
  config,
  onChangeConfig,
  onRunBacktest,
  result,
  history,
  onSelectHistoryRun,
  onOpenTearSheet,
  bars,
  benchmarkBars,
}) => {
  const [labTab, setLabTab] = useState<'ENGINE' | 'COMPARE' | 'MONTE_CARLO' | 'WALK_FORWARD' | 'PORTFOLIO'>('ENGINE');
  const [chartTab, setChartTab] = useState<'EQUITY' | 'SIGNALS'>('EQUITY');
  const [sweepGrid, setSweepGrid] = useState<OptimizationPoint[] | null>(null);
  const [sweepMetric, setSweepMetric] = useState<'sharpe' | 'totalReturnPct'>('sharpe');
  const [showExport, setShowExport] = useState(false);

  const fastValues = [6, 9, 12, 15, 18, 22, 26];
  const slowValues = [20, 26, 32, 38, 45, 55, 65];

  const handleSweep = () => {
    if (bars.length < 60) return;
    const grid = runParameterSweep(
      bars,
      benchmarkBars.length > 0 ? benchmarkBars : bars,
      config,
      'fastPeriod',
      fastValues,
      'slowPeriod',
      slowValues,
      activeAsset?.futuresSpec,
      activeAsset?.forexSpec
    );
    setSweepGrid(grid);
  };

  const updateParam = (key: keyof StrategyConfig['params'], val: number) => {
    onChangeConfig({
      ...config,
      params: {
        ...config.params,
        [key]: val,
      },
    });
  };

  const orbCfg: OrbConfig = config.orbConfig ?? DEFAULT_ORB_CONFIG;
  const customCfg: CustomStrategySpec = config.customRules ?? DEFAULT_CUSTOM_RULES;

  const updateOrb = (patch: Partial<OrbConfig>) => {
    onChangeConfig({
      ...config,
      orbConfig: { ...orbCfg, ...patch },
    });
  };

  const updateCustom = (patch: Partial<CustomStrategySpec>) => {
    onChangeConfig({
      ...config,
      customRules: { ...customCfg, ...patch },
    });
  };

  const addRuleRow = (bucket: 'longRules' | 'shortRules' | 'exitRules') => {
    const nextRule: CustomConditionRule = {
      id: `R-${Date.now().toString(36)}`,
      left: 'CLOSE',
      op: '>',
      right: bucket === 'shortRules' ? 'ORB_LOW' : 'ORB_HIGH',
      rightValue: 50,
    };
    updateCustom({
      [bucket]: [...customCfg[bucket], nextRule],
    });
  };

  const updateRuleRow = (
    bucket: 'longRules' | 'shortRules' | 'exitRules',
    id: string,
    patch: Partial<CustomConditionRule>
  ) => {
    updateCustom({
      [bucket]: customCfg[bucket].map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const removeRuleRow = (bucket: 'longRules' | 'shortRules' | 'exitRules', id: string) => {
    updateCustom({
      [bucket]: customCfg[bucket].filter((r) => r.id !== id),
    });
  };

  const bestSweepPoint = useMemo(() => {
    if (!sweepGrid || sweepGrid.length === 0) return null;
    return [...sweepGrid].sort((a, b) => b.sharpe - a.sharpe)[0];
  }, [sweepGrid]);

  const m = result?.metrics;
  const activeAsset = assets.find((a) => a.symbol === config.symbol);

  return (
    <div className="p-3 space-y-3">
      {/* Bloomberg Lab Internal Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0804] border border-[#3B280E] px-3 py-2 font-mono text-[11px]">
        <div className="flex items-center gap-1.5">
          {([
            { id: 'ENGINE', label: 'BACKTEST ENGINE' },
            { id: 'COMPARE', label: 'STRATEGY COMPARE' },
            { id: 'MONTE_CARLO', label: 'MONTE CARLO STRESS' },
            { id: 'WALK_FORWARD', label: 'WALK-FORWARD & HEATMAP' },
            { id: 'PORTFOLIO', label: 'PORTFOLIO BASKET' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setLabTab(t.id)}
              className={`px-3 py-1 cursor-pointer transition-colors ${
                labTab === t.id
                  ? 'bg-[#FF9900] text-black font-bold'
                  : 'bg-[#17120A] border border-[#3B280E] text-[#A88654] hover:text-[#FFD000]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-[#8C734B]">
          {config.symbol} · {config.timeframe} · {bars.length} BARS LOADED
        </span>
      </div>

      {labTab === 'COMPARE' && (
        <StrategyComparisonPanel
          baseConfig={config}
          bars={bars}
          benchmarkBars={benchmarkBars}
          activeAsset={activeAsset}
          onApplyStrategy={(cfg) => {
            onChangeConfig(cfg);
            onRunBacktest(cfg);
            setLabTab('ENGINE');
          }}
        />
      )}

      {labTab === 'MONTE_CARLO' && (
        <MonteCarloStressPanel result={result} />
      )}

      {labTab === 'WALK_FORWARD' && (
        <WalkForwardPanel
          config={config}
          bars={bars}
          benchmarkBars={benchmarkBars}
          activeAsset={activeAsset}
          onApplyParams={(fastPeriod, slowPeriod) => {
            const nextCfg: StrategyConfig = {
              ...config,
              params: { ...config.params, fastPeriod, slowPeriod },
            };
            onChangeConfig(nextCfg);
            onRunBacktest(nextCfg);
            setLabTab('ENGINE');
          }}
        />
      )}

      {labTab === 'PORTFOLIO' && (
        <PortfolioBacktestPanel
          assets={assets}
          presets={presets}
          baseConfig={config}
        />
      )}

      {labTab === 'ENGINE' && (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
      {/* Left Rail: Strategy Parameters & Execution Controls */}
      <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3 flex flex-col gap-3 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-[#261D10] pb-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold tracking-wider text-[#FF9900]">
              STRATEGY &amp; ENGINE PARAMETERS
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowExport(true)}
              className="px-2 py-1 bg-[#071E29] border border-[#38BDF8] hover:bg-[#0D3245] text-[#7DD3FC] font-bold text-[10px] flex items-center gap-1 cursor-pointer"
              title="Export Pine Script v5 or Python"
            >
              <Code2 className="w-3 h-3" />
              <span>EXPORT</span>
            </button>
            <button
              onClick={() => onRunBacktest()}
              className="bb-keycap px-3 py-1 bg-[#FF9900] hover:bg-[#FFA928] text-black font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>RUN</span>
            </button>
          </div>
        </div>
        <CodeExportModal
          open={showExport}
          onClose={() => setShowExport(false)}
          config={config}
        />

        {/* Preset Loader & Quick Custom Launchers */}
        <div className="space-y-1.5">
          <label className="block text-[10px] text-[#8C734B]">LOAD QUANT PRESET OR CUSTOM TEMPLATE</label>
          <select
            value={config.id}
            onChange={(e) => {
              const found = presets.find((p) => p.id === e.target.value);
              if (found) {
                onChangeConfig(found);
                onRunBacktest(found);
              }
            }}
            className="w-full bg-[#100D08] border border-[#3B2B14] text-[#FFD000] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#FF9900]"
          >
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.symbol})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => {
                const nextCfg: StrategyConfig = {
                  ...config,
                  timeframe: '15M',
                  strategyType: 'OPENING_RANGE_BREAKOUT',
                  allowShort: true,
                  orbConfig: {
                    ...DEFAULT_ORB_CONFIG,
                    orbMinutes: 15,
                    sessionStartEt: '09:30',
                  },
                };
                onChangeConfig(nextCfg);
                onRunBacktest(nextCfg);
              }}
              className="px-2 py-1 bg-[#1B1409] border border-[#FF9900]/70 hover:bg-[#2B1F0D] text-[#FFD000] font-bold cursor-pointer"
            >
              15M NY OPEN ORB
            </button>
            <button
              type="button"
              onClick={() => {
                const nextCfg: StrategyConfig = {
                  ...config,
                  timeframe: '15M',
                  strategyType: 'CUSTOM_RULE_BUILDER',
                  customRules: config.customRules ?? { ...DEFAULT_CUSTOM_RULES },
                };
                onChangeConfig(nextCfg);
                onRunBacktest(nextCfg);
              }}
              className="px-2 py-1 bg-[#121C29] border border-[#38BDF8]/70 hover:bg-[#19283B] text-[#38BDF8] font-bold cursor-pointer"
            >
              CUSTOM RULE BUILDER
            </button>
          </div>
        </div>

        {/* Instrument & Benchmark */}
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">SYMBOL</label>
            <select
              value={config.symbol}
              onChange={(e) => onChangeConfig({ ...config, symbol: e.target.value })}
              className="w-full bg-[#100D08] border border-[#3B2B14] text-[#FF9900] px-2 py-1.5 text-xs"
            >
              {assets.map((a) => (
                <option key={a.symbol} value={a.symbol}>
                  {a.symbol}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">BENCHMARK</label>
            <select
              value={config.benchmark}
              onChange={(e) => onChangeConfig({ ...config, benchmark: e.target.value })}
              className="w-full bg-[#100D08] border border-[#3B2B14] text-[#38BDF8] px-2 py-1.5 text-xs"
            >
              {['SPY', 'QQQ', 'IWM', 'BTC-USD'].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">TIMEFRAME</label>
            <select
              value={config.timeframe}
              onChange={(e) =>
                onChangeConfig({ ...config, timeframe: e.target.value as '1D' | '1H' | '15M' })
              }
              className="w-full bg-[#100D08] border border-[#3B2B14] text-[#E5E5E5] px-2 py-1.5 text-xs"
            >
              <option value="1D">1D</option>
              <option value="1H">1H</option>
              <option value="15M">15M</option>
            </select>
          </div>
        </div>

        {/* Strategy & Sizing Model */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">SIGNAL ARCHETYPE</label>
            <select
              value={config.strategyType}
              onChange={(e) =>
                onChangeConfig({ ...config, strategyType: e.target.value as StrategyType })
              }
              className="w-full bg-[#100D08] border border-[#3B2B14] text-[#FFD000] px-2 py-1.5 text-xs"
            >
              {Object.entries(STRATEGY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8C734B] mb-1">POSITION SIZING</label>
            <select
              value={config.sizingModel}
              onChange={(e) =>
                onChangeConfig({ ...config, sizingModel: e.target.value as SizingModel })
              }
              className="w-full bg-[#100D08] border border-[#3B2B14] text-[#38BDF8] px-2 py-1.5 text-xs"
            >
              {Object.entries(SIZING_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Core Strategy Hyperparameters / ORB / Custom Rule Builder */}
        <div className="border-t border-[#1E170C] pt-2.5 space-y-2.5">
          <div className="text-[10px] text-[#FF9900] font-bold">
            {config.strategyType === 'OPENING_RANGE_BREAKOUT'
              ? 'NY OPEN OPENING RANGE BREAKOUT (ORB)'
              : config.strategyType === 'CUSTOM_RULE_BUILDER'
              ? 'CUSTOM STRATEGY RULE COMPOSER'
              : 'SIGNAL HYPERPARAMETERS'}
          </div>

          {config.strategyType === 'OPENING_RANGE_BREAKOUT' && (
            <div className="space-y-2 bg-[#0C0A06] border border-[#2A2012] p-2">
              {config.timeframe === '1D' && (
                <div className="flex items-center justify-between gap-2 bg-[#241807] border border-[#FF9900]/60 px-2 py-1 text-[10px] text-[#FFD000]">
                  <span>ORB works best on 15M NY Open bars.</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...config, timeframe: '15M' as const };
                      onChangeConfig(next);
                      onRunBacktest(next);
                    }}
                    className="underline font-bold text-[#38BDF8] cursor-pointer"
                  >
                    SWITCH TO 15M
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-[#8C734B] mb-0.5">ORB WINDOW</label>
                  <select
                    value={orbCfg.orbMinutes}
                    onChange={(e) =>
                      updateOrb({ orbMinutes: Number(e.target.value) as OrbConfig['orbMinutes'] })
                    }
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FFD000]"
                  >
                    <option value={5}>First 5M</option>
                    <option value={15}>First 15M (NY)</option>
                    <option value={30}>First 30M</option>
                    <option value={60}>First 60M</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-[#8C734B] mb-0.5">NY OPEN (ET)</label>
                  <input
                    type="text"
                    value={orbCfg.sessionStartEt}
                    onChange={(e) => updateOrb({ sessionStartEt: e.target.value })}
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#E5E5E5] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8C734B] mb-0.5">EOD EXIT (ET)</label>
                  <input
                    type="text"
                    value={orbCfg.sessionEndEt}
                    onChange={(e) => updateOrb({ sessionEndEt: e.target.value })}
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#E5E5E5] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-[#8C734B] mb-0.5">STOP MODE</label>
                  <select
                    value={orbCfg.stopMode}
                    onChange={(e) =>
                      updateOrb({ stopMode: e.target.value as OrbConfig['stopMode'] })
                    }
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FF3B30]"
                  >
                    <option value="ORB_OPPOSITE">Opposite ORB</option>
                    <option value="ORB_MID">ORB Midpoint</option>
                    <option value="ATR">ATR Stop</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-[#8C734B] mb-0.5">TARGET (R)</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.5}
                    max={8}
                    value={orbCfg.targetRMultiple}
                    onChange={(e) => updateOrb({ targetRMultiple: Number(e.target.value) })}
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#00D26A] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8C734B] mb-0.5">MAX/DAY</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={orbCfg.maxTradesPerDay}
                    onChange={(e) => updateOrb({ maxTradesPerDay: Math.max(1, Number(e.target.value)) })}
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#38BDF8] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer text-[#C4A474]">
                  <input
                    type="checkbox"
                    checked={orbCfg.flattenEod}
                    onChange={(e) => updateOrb({ flattenEod: e.target.checked })}
                    className="accent-[#FF9900]"
                  />
                  <span>Flatten Before Close</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#8C734B]">BUFFER TICKS</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={orbCfg.breakoutBufferTicks}
                    onChange={(e) => updateOrb({ breakoutBufferTicks: Math.max(0, Number(e.target.value)) })}
                    className="w-12 bg-[#100D08] border border-[#3B2B14] px-1.5 py-0.5 text-[#FFD000] tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {config.strategyType === 'CUSTOM_RULE_BUILDER' && (
            <div className="space-y-2.5 bg-[#0C0A06] border border-[#2A2012] p-2">
              {([
                { key: 'longRules', logicKey: 'longLogic', title: 'LONG ENTRY RULES', color: 'text-[#00D26A]' },
                { key: 'shortRules', logicKey: 'shortLogic', title: 'SHORT ENTRY RULES', color: 'text-[#FF3B30]' },
                { key: 'exitRules', logicKey: 'exitLogic', title: 'CUSTOM EXIT RULES', color: 'text-[#38BDF8]' },
              ] as const).map((sec) => {
                const rules = customCfg[sec.key];
                const logic = customCfg[sec.logicKey];
                return (
                  <div key={sec.key} className="border-b border-[#1E170C] pb-2 last:border-b-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className={`text-[10px] font-bold ${sec.color}`}>{sec.title}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCustom({ [sec.logicKey]: logic === 'AND' ? 'OR' : 'AND' })}
                          className="px-1.5 py-0.5 bg-[#17120A] border border-[#3B2B14] text-[9px] text-[#FFD000] cursor-pointer"
                        >
                          MATCH: {logic}
                        </button>
                        <button
                          type="button"
                          onClick={() => addRuleRow(sec.key)}
                          className="px-1.5 py-0.5 bg-[#121C29] border border-[#38BDF8] text-[#38BDF8] text-[9px] flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          <span>RULE</span>
                        </button>
                      </div>
                    </div>

                    {rules.map((r) => (
                      <div key={r.id} className="flex items-center gap-1">
                        <select
                          value={r.left}
                          onChange={(e) => updateRuleRow(sec.key, r.id, { left: e.target.value as RuleOperand })}
                          className="flex-1 min-w-0 bg-[#100D08] border border-[#3B2B14] px-1 py-0.5 text-[10px] text-[#FFD000]"
                        >
                          {RULE_OPERANDS.filter((o) => o.value !== 'VALUE').map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={r.op}
                          onChange={(e) => updateRuleRow(sec.key, r.id, { op: e.target.value as RuleOperator })}
                          className="w-20 bg-[#100D08] border border-[#3B2B14] px-1 py-0.5 text-[10px] text-[#E5E5E5]"
                        >
                          {RULE_OPERATORS.map((op) => (
                            <option key={op.value} value={op.value}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={r.right}
                          onChange={(e) => updateRuleRow(sec.key, r.id, { right: e.target.value as RuleOperand })}
                          className="flex-1 min-w-0 bg-[#100D08] border border-[#3B2B14] px-1 py-0.5 text-[10px] text-[#38BDF8]"
                        >
                          {RULE_OPERANDS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        {r.right === 'VALUE' && (
                          <input
                            type="number"
                            value={r.rightValue ?? 50}
                            onChange={(e) => updateRuleRow(sec.key, r.id, { rightValue: Number(e.target.value) })}
                            className="w-12 bg-[#100D08] border border-[#3B2B14] px-1 py-0.5 text-[10px] text-[#FFD000] tabular-nums"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => removeRuleRow(sec.key, r.id)}
                          title="Remove rule"
                          className="p-0.5 text-[#7D6644] hover:text-[#FF3B30] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}

              <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
                <label className="flex items-center gap-1 cursor-pointer text-[#C4A474]">
                  <input
                    type="checkbox"
                    checked={customCfg.useSessionFilter}
                    onChange={(e) => updateCustom({ useSessionFilter: e.target.checked })}
                    className="accent-[#FF9900]"
                  />
                  <span>ET Window</span>
                </label>
                <input
                  type="text"
                  value={customCfg.sessionStartEt}
                  onChange={(e) => updateCustom({ sessionStartEt: e.target.value })}
                  className="bg-[#100D08] border border-[#3B2B14] px-1.5 py-0.5 text-[#E5E5E5] tabular-nums"
                />
                <input
                  type="text"
                  value={customCfg.sessionEndEt}
                  onChange={(e) => updateCustom({ sessionEndEt: e.target.value })}
                  className="bg-[#100D08] border border-[#3B2B14] px-1.5 py-0.5 text-[#E5E5E5] tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex justify-between text-[10px] text-[#A88654]">
                <span>FAST PERIOD</span>
                <span className="text-[#FFD000]">{config.params.fastPeriod}</span>
              </div>
              <input
                type="range"
                min={3}
                max={40}
                value={config.params.fastPeriod}
                onChange={(e) => updateParam('fastPeriod', Number(e.target.value))}
                className="w-full accent-[#FF9900]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-[#A88654]">
                <span>SLOW PERIOD</span>
                <span className="text-[#FFD000]">{config.params.slowPeriod}</span>
              </div>
              <input
                type="range"
                min={12}
                max={120}
                value={config.params.slowPeriod}
                onChange={(e) => updateParam('slowPeriod', Number(e.target.value))}
                className="w-full accent-[#FF9900]"
              />
            </div>
          </div>

          {config.strategyType === 'RSI_MEAN_REVERSION' && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-[#8C734B]">RSI LEN</label>
                <input
                  type="number"
                  value={config.params.rsiPeriod}
                  onChange={(e) => updateParam('rsiPeriod', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">OVERSOLD</label>
                <input
                  type="number"
                  value={config.params.rsiOversold}
                  onChange={(e) => updateParam('rsiOversold', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#00D26A]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">OVERBOUGHT</label>
                <input
                  type="number"
                  value={config.params.rsiOverbought}
                  onChange={(e) => updateParam('rsiOverbought', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FF3B30]"
                />
              </div>
            </div>
          )}

          {config.strategyType === 'BOLLINGER_BREAKOUT' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[#8C734B]">BB WINDOW</label>
                <input
                  type="number"
                  value={config.params.bbPeriod}
                  onChange={(e) => updateParam('bbPeriod', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">STD DEV MULT</label>
                <input
                  type="number"
                  step="0.1"
                  value={config.params.bbStd}
                  onChange={(e) => updateParam('bbStd', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
                />
              </div>
            </div>
          )}

          {config.strategyType === 'ZSCORE_PAIRS_STATARB' && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-[#8C734B]">Z WINDOW</label>
                <input
                  type="number"
                  value={config.params.zWindow}
                  onChange={(e) => updateParam('zWindow', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">Z ENTRY</label>
                <input
                  type="number"
                  step="0.1"
                  value={config.params.zEntry}
                  onChange={(e) => updateParam('zEntry', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B]">Z EXIT</label>
                <input
                  type="number"
                  step="0.1"
                  value={config.params.zExit}
                  onChange={(e) => updateParam('zExit', Number(e.target.value))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Risk & Execution Friction */}
        <div className="border-t border-[#1E170C] pt-2.5 space-y-2">
          <div className="text-[10px] text-[#FF9900] font-bold">CAPITAL, RISK &amp; FRICTION</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-[#8C734B]">INITIAL CAPITAL ($)</label>
              <input
                type="number"
                step="10000"
                value={config.capital}
                onChange={(e) => onChangeConfig({ ...config, capital: Math.max(1000, Number(e.target.value)) })}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#E5E5E5] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B]">
                {assets.find((a) => a.symbol === config.symbol)?.futuresSpec
                  ? 'CONTRACTS'
                  : config.sizingModel === 'VOL_TARGET'
                  ? 'TARGET VOL (%)'
                  : 'ALLOCATION (%)'}
              </label>
              {assets.find((a) => a.symbol === config.symbol)?.futuresSpec ? (
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={config.futuresContracts ?? 2}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      futuresContracts: Math.max(1, Math.min(50, Number(e.target.value))),
                    })
                  }
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FFD000] tabular-nums"
                />
              ) : (
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={config.sizingModel === 'VOL_TARGET' ? config.targetVolPct : config.positionSizePct}
                  onChange={(e) => {
                    const val = Math.max(5, Math.min(100, Number(e.target.value)));
                    if (config.sizingModel === 'VOL_TARGET') {
                      onChangeConfig({ ...config, targetVolPct: val });
                    } else {
                      onChangeConfig({ ...config, positionSizePct: val });
                    }
                  }}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#38BDF8] tabular-nums"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="block text-[10px] text-[#8C734B]">STOP ATR</label>
              <input
                type="number"
                step="0.2"
                min={0}
                value={config.params.stopAtrMult}
                onChange={(e) => updateParam('stopAtrMult', Number(e.target.value))}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FF3B30] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B]">TP ATR</label>
              <input
                type="number"
                step="0.2"
                min={0}
                value={config.params.takeProfitAtrMult}
                onChange={(e) => updateParam('takeProfitAtrMult', Number(e.target.value))}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#00D26A] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B]">COMM BPS</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={config.commissionBps}
                onChange={(e) => onChangeConfig({ ...config, commissionBps: Number(e.target.value) })}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#E5E5E5] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8C734B]">SLIP BPS</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={config.slippageBps}
                onChange={(e) => onChangeConfig({ ...config, slippageBps: Number(e.target.value) })}
                className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#E5E5E5] tabular-nums"
              />
            </div>
          </div>

          {activeAsset?.forexSpec && (
            <div className="pt-2 mt-1 border-t border-[#1E170C] space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#38BDF8] font-bold tracking-wider">FX EXECUTION COSTS &amp; SESSION</span>
                <span className="text-[#8C734B] tabular-nums">
                  {activeAsset.forexSpec.base}/{activeAsset.forexSpec.quote} · {activeAsset.forexSpec.pipSize} PIP
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-[#8C734B]">FX SPREAD (PIPS)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={config.fxSpreadPips ?? activeAsset.forexSpec.typicalSpreadPips}
                    onChange={(e) => onChangeConfig({ ...config, fxSpreadPips: Number(e.target.value) })}
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FFD000] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8C734B]">SWAP BPS / DAY</label>
                  <input
                    type="number"
                    step="0.1"
                    value={config.fxSwapBpsPerDay ?? 0}
                    onChange={(e) => onChangeConfig({ ...config, fxSwapBpsPerDay: Number(e.target.value) })}
                    className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#E5E5E5] tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-0.5">FX SESSION FILTER (UTC)</label>
                <select
                  value={config.fxSessionFilter ?? 'ALL'}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      fxSessionFilter: e.target.value as NonNullable<StrategyConfig['fxSessionFilter']>,
                    })
                  }
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#38BDF8] text-[11px]"
                >
                  <option value="ALL">ALL SESSIONS (24/5)</option>
                  <option value="LONDON">LONDON (08:00–17:00 UTC)</option>
                  <option value="NY">NEW YORK (13:00–22:00 UTC)</option>
                  <option value="LDN_NY_OVERLAP">LDN / NY OVERLAP (13:00–17:00 UTC)</option>
                  <option value="TOKYO">TOKYO / ASIA (00:00–09:00 UTC)</option>
                </select>
              </div>
            </div>
          )}

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span className="text-[11px] text-[#C4A474]">ALLOW SHORT SELLING</span>
            <input
              type="checkbox"
              checked={config.allowShort}
              onChange={(e) => onChangeConfig({ ...config, allowShort: e.target.checked })}
              className="accent-[#FF9900]"
            />
          </label>
        </div>
      </div>

      {/* Right Viewport: KPI Strip, Equity/Signal Charts, & 2D Parameter Optimization */}
      <div className="xl:col-span-8 flex flex-col gap-3">
        {/* Top Metrics Strip */}
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#1E170C]">
            <div className="flex items-center gap-3">
              <TrendingUp className="w-4 h-4 text-[#FF9900]" />
              <span className="font-display text-sm font-bold text-[#FF9900]">
                BACKTEST SIMULATION RESULTS · {config.symbol}
              </span>
              {result && (
                <span className="font-mono text-[10px] text-[#8C734B]">
                  RUN {result.id} · {result.bars.length} BARS
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSweep}
                className="bb-keycap px-2.5 py-1 bg-[#141E2B] border border-[#38BDF8] text-[#38BDF8] font-mono text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Grid className="w-3 h-3" />
                <span>SWEEP 7x7 GRID</span>
              </button>
              <button
                onClick={onOpenTearSheet}
                className="bb-keycap px-2.5 py-1 bg-[#1B1409] border border-[#FF9900] text-[#FFD000] font-mono text-[10px] font-semibold cursor-pointer"
              >
                FULL TEAR SHEET [F5]
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-[#8C734B]">TOTAL RET</div>
              <div className={`text-sm font-bold ${(m?.totalReturnPct ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                {m ? `${m.totalReturnPct >= 0 ? '+' : ''}${m.totalReturnPct.toFixed(2)}%` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">BENCHMARK</div>
              <div className="text-sm font-bold text-[#38BDF8]">
                {m ? `${m.benchmarkReturnPct >= 0 ? '+' : ''}${m.benchmarkReturnPct.toFixed(2)}%` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">SHARPE</div>
              <div className="text-sm font-bold text-[#FFD000]">{m ? m.sharpeRatio.toFixed(2) : '--'}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">SORTINO</div>
              <div className="text-sm font-bold text-[#FF9900]">{m ? m.sortinoRatio.toFixed(2) : '--'}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">MAX DD</div>
              <div className="text-sm font-bold text-[#FF3B30]">{m ? `${m.maxDrawdownPct.toFixed(2)}%` : '--'}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">WIN RATE</div>
              <div className="text-sm font-bold text-[#E5E5E5]">{m ? `${m.winRatePct.toFixed(1)}%` : '--'}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">PROFIT FAC</div>
              <div className="text-sm font-bold text-[#00D26A]">{m ? m.profitFactor.toFixed(2) : '--'}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8C734B]">TRADES</div>
              <div className="text-sm font-bold text-[#E5E5E5]">{m ? m.totalTrades : '--'}</div>
            </div>
          </div>

          {m && m.totalSpreadCostUsd !== undefined && (
            <div className="mt-2 pt-2 border-t border-[#1E170C] flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[10.5px] tabular-nums">
              <span className="text-[#38BDF8] font-bold">FX FRICTION:</span>
              <span className="text-[#A88654]">
                SPREAD COST:{' '}
                <strong className="text-[#FF433D]">
                  -${m.totalSpreadCostUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span className="text-[#A88654]">
                SWAP / ROLL:{' '}
                <strong className={(m.totalSwapCostUsd ?? 0) > 0 ? 'text-[#FF433D]' : 'text-[#00D26A]'}>
                  {(m.totalSwapCostUsd ?? 0) > 0 ? '-' : '+'}
                  ${Math.abs(m.totalSwapCostUsd ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span className="text-[#A88654]">
                SESSION-FILTERED BARS:{' '}
                <strong className="text-[#FFD000]">{m.fxSessionFilteredBars ?? 0}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Chart Switcher */}
        <div className="bg-[#080808] border border-[#261D10]">
          <div className="px-3 py-1.5 border-b border-[#1E170C] flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <button
                onClick={() => setChartTab('EQUITY')}
                className={`px-2.5 py-1 cursor-pointer ${
                  chartTab === 'EQUITY'
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                EQUITY &amp; DRAWDOWN
              </button>
              <button
                onClick={() => setChartTab('SIGNALS')}
                className={`px-2.5 py-1 cursor-pointer ${
                  chartTab === 'SIGNALS'
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                PRICE &amp; EXECUTION SIGNALS
              </button>
            </div>
            {m && (
              <span className="font-mono text-[11px] text-[#A88654] tabular-nums">
                FINAL EQUITY: <strong className="text-[#FFD000]">${m.finalEquity.toLocaleString('en-US')}</strong>
              </span>
            )}
          </div>

          {result ? (
            chartTab === 'EQUITY' ? (
              <EquityDrawdownChart
                series={result.series}
                benchmarkSymbol={config.benchmark}
                height={315}
              />
            ) : (
              <CandlestickChart
                bars={result.bars}
                symbol={config.symbol}
                fastPeriod={config.params.fastPeriod}
                slowPeriod={config.params.slowPeriod}
                trades={result.trades}
                height={315}
              />
            )
          ) : (
            <div className="h-[315px] flex items-center justify-center font-mono text-xs text-[#8C734B]">
              Click RUN BACKTEST [SPACE] to simulate strategy execution.
            </div>
          )}
        </div>

        {/* 2D Parameter Optimization Matrix (if run) + Run History Comparison */}
        {sweepGrid && (
          <div className="bg-[#080808] border border-[#261D10] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                2D HYPERPARAMETER OPTIMIZATION SURFACE (FAST PERIOD × SLOW PERIOD)
              </div>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                {bestSweepPoint && (
                  <span className="text-[#00D26A]">
                    OPTIMAL: FAST={bestSweepPoint.paramA} / SLOW={bestSweepPoint.paramB} (SHARPE {bestSweepPoint.sharpe.toFixed(2)})
                  </span>
                )}
                <button
                  onClick={() => setSweepMetric(sweepMetric === 'sharpe' ? 'totalReturnPct' : 'sharpe')}
                  className="px-2 py-0.5 border border-[#38BDF8] text-[#38BDF8] cursor-pointer"
                >
                  VIEW: {sweepMetric === 'sharpe' ? 'SHARPE' : 'RETURN %'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full font-mono text-[10px] tabular-nums border-collapse">
                <thead>
                  <tr>
                    <th className="p-1 text-left text-[#8C734B]">FAST \ SLOW</th>
                    {slowValues.map((s) => (
                      <th key={s} className="p-1 text-center text-[#FFD000]">
                        {s}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fastValues.map((f) => (
                    <tr key={f}>
                      <td className="p-1 font-bold text-[#FF9900]">{f}</td>
                      {slowValues.map((s) => {
                        const cell = sweepGrid.find((pt) => pt.paramA === f && pt.paramB === s);
                        const val = cell ? cell[sweepMetric] : 0;
                        const isBest =
                          bestSweepPoint && bestSweepPoint.paramA === f && bestSweepPoint.paramB === s;
                        const bg =
                          val >= (sweepMetric === 'sharpe' ? 1.5 : 30)
                            ? 'bg-[#064E29] text-[#6EE7B7]'
                            : val >= (sweepMetric === 'sharpe' ? 0.8 : 10)
                            ? 'bg-[#0A2E1A] text-[#A7F3D0]'
                            : val >= 0
                            ? 'bg-[#17140D] text-[#E5E5E5]'
                            : 'bg-[#3A1010] text-[#FCA5A5]';

                        return (
                          <td
                            key={s}
                            onClick={() => {
                              const nextCfg: StrategyConfig = {
                                ...config,
                                params: { ...config.params, fastPeriod: f, slowPeriod: s },
                              };
                              onChangeConfig(nextCfg);
                              onRunBacktest(nextCfg);
                            }}
                            title={`Apply Fast=${f}, Slow=${s} | Sharpe: ${cell?.sharpe.toFixed(2)} | Ret: ${cell?.totalReturnPct.toFixed(1)}%`}
                            className={`p-1.5 text-center border cursor-pointer hover:border-[#FF9900] ${bg} ${
                              isBest ? 'border-[#FFD000] font-bold' : 'border-black'
                            }`}
                          >
                            {sweepMetric === 'sharpe' ? val.toFixed(2) : `${val.toFixed(1)}%`}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Backtest Run Comparison Ledger */}
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display text-xs font-bold tracking-wider text-[#FF9900]">
              SESSION BACKTEST RUN LEDGER ({history.length})
            </h3>
            <span className="font-mono text-[10px] text-[#8C734B]">CLICK ROW TO INSPECT</span>
          </div>
          <div className="overflow-x-auto max-h-44">
            <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                  <th className="py-1.5 px-2 text-left">RUN ID</th>
                  <th className="py-1.5 px-2 text-left">SYMBOL</th>
                  <th className="py-1.5 px-2 text-left">STRATEGY</th>
                  <th className="py-1.5 px-2 text-right">RET %</th>
                  <th className="py-1.5 px-2 text-right">SHARPE</th>
                  <th className="py-1.5 px-2 text-right">MAX DD</th>
                  <th className="py-1.5 px-2 text-right">WIN %</th>
                  <th className="py-1.5 px-2 text-right">TRADES</th>
                </tr>
              </thead>
              <tbody>
                {history.map((run) => {
                  const isActive = run.id === result?.id;
                  return (
                    <tr
                      key={run.id}
                      onClick={() => onSelectHistoryRun(run)}
                      className={`border-b border-[#16110A] cursor-pointer ${
                        isActive ? 'bg-[#211606] text-[#FFD000]' : 'hover:bg-[#120E08] text-[#D4D4D4]'
                      }`}
                    >
                      <td className="py-1.5 px-2 text-[#FF9900]">{run.id}</td>
                      <td className="py-1.5 px-2 font-bold">{run.config.symbol}</td>
                      <td className="py-1.5 px-2 text-[#A88654]">{run.config.strategyType}</td>
                      <td className={`py-1.5 px-2 text-right font-semibold ${run.metrics.totalReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                        {run.metrics.totalReturnPct >= 0 ? '+' : ''}
                        {run.metrics.totalReturnPct.toFixed(2)}%
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#FFD000]">{run.metrics.sharpeRatio.toFixed(2)}</td>
                      <td className="py-1.5 px-2 text-right text-[#FF3B30]">{run.metrics.maxDrawdownPct.toFixed(2)}%</td>
                      <td className="py-1.5 px-2 text-right">{run.metrics.winRatePct.toFixed(1)}%</td>
                      <td className="py-1.5 px-2 text-right">{run.metrics.totalTrades}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
      )}
    </div>
  );
};
