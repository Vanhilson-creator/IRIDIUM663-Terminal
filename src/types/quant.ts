export type BrokerProvider =
  | 'SIMULATOR'
  | 'ALPACA_PAPER'
  | 'ALPACA_LIVE'
  | 'IBKR_GATEWAY'
  | 'RITHMIC_FEED'
  | 'OANDA_PRACTICE'
  | 'OANDA_LIVE'
  | 'EXNESS_MT5'
  | 'AVA_FUTURES';

export interface FuturesSpec {
  exchange: string;
  contractCode: string;
  tickSize: number;
  tickValue: number;
  pointValue: number;
  initialMargin: number;
  commissionPerSide: number;
}

export interface ForexSpec {
  base: string;
  quote: string;
  pipSize: number;
  decimals: number;
  standardLotUnits: number;
  typicalSpreadPips: number;
  pipValueUsdPerLot: number;
}

export interface UniverseAsset {
  symbol: string;
  name: string;
  sector: string;
  assetClass: 'EQUITY' | 'ETF' | 'CRYPTO' | 'INDEX' | 'FUTURES' | 'FOREX';
  basePrice: number;
  annualDrift: number;
  annualVol: number;
  beta: number;
  futuresSpec?: FuturesSpec;
  forexSpec?: ForexSpec;
}

export interface OHLCVBar {
  timestamp: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface QuoteTick {
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  bidSize: number;
  askSize: number;
  change: number;
  changePct: number;
  volume: number;
  vwap: number;
  timestamp: number;
  provider: BrokerProvider;
  feedSource?: 'YAHOO_PUBLIC' | 'ALPACA' | 'SIMULATOR' | 'RITHMIC';
}

export interface BrokerStatus {
  activeProvider: BrokerProvider;
  connected: boolean;
  mode: 'PAPER' | 'LIVE' | 'SANDBOX';
  accountId: string;
  equity: number;
  cash: number;
  buyingPower: number;
  marginUsed?: number;
  excessLiquidity?: number;
  realizedPnl?: number;
  unrealizedPnl?: number;
  commissionsPaid?: number;
  dayPnl: number;
  dayPnlPct: number;
  maskedKey?: string;
  gatewayUrl?: string;
  lastHeartbeat: number;
  latencyMs?: number;
  error?: string;
  feedSource?: 'YAHOO_PUBLIC' | 'ALPACA' | 'SIMULATOR' | 'RITHMIC' | 'MT5_BRIDGE' | 'IBKR';
  assetClasses?: string[];
  rithmicSystem?: string;
  rithmicBridgeState?: 'BRIDGE_LIVE' | 'BRIDGE_STANDBY' | 'UNCONFIGURED';
  bridgeState?: 'BRIDGE_LIVE' | 'BRIDGE_STANDBY' | 'UNCONFIGURED';
  rithmicTicksReceived?: number;
  rithmicLastTickAt?: number;
  rithmicIngestReady?: boolean;
  exnessServer?: string;
  avaPlatform?: string;
}

export interface DeskAlertRule {
  id: string;
  kind:
    | 'PRICE_ABOVE'
    | 'PRICE_BELOW'
    | 'CROSS_VWAP'
    | 'DLL_PCT'
    | 'CUSHION_BELOW'
    | 'DAY_PROFIT_TARGET'
    | 'ORDER_FILL'
    | 'RITHMIC_DROP'
    | 'NEWS_KEYWORD'
    | 'FX_BLACKOUT';
  symbol: string;
  threshold: number;
  keyword?: string;
  label: string;
  enabled: boolean;
  sound: boolean;
  triggered: boolean;
  triggeredAt?: number;
  lastValue?: number;
}

export interface AlertLogEntry {
  id: string;
  alertId: string;
  label: string;
  kind: DeskAlertRule['kind'];
  symbol: string;
  detail: string;
  timestamp: number;
}

export interface ChartOverlayState {
  showEma: boolean;
  showBb: boolean;
  showVwap: boolean;
  showPdhPdl: boolean;
  showOrb: boolean;
  showVolProfile: boolean;
  focusMode: boolean;
}

export interface WorkspacePreset {
  id: string;
  name: string;
  tab: TerminalTab;
  symbol: string;
  timeframe: '15M' | '1H' | '1D';
  density: 'COMPACT' | 'STANDARD';
  overlays: ChartOverlayState;
  builtIn?: boolean;
}

export interface TerminalSettings {
  defaultSymbol: string;
  defaultTimeframe: '15M' | '1H' | '1D';
  tapeSpeed: 'SLOW' | 'NORMAL' | 'FAST';
  uiDensity: 'COMPACT' | 'STANDARD';
  domLevels: 11 | 15 | 21;
  whaleThreshold: number;
  defaultOrderQty: number;
  defaultSlTicks: number;
  defaultTpTicks: number;
  defaultRiskUsd: number;
  hotkeysEnabled?: boolean;
  autoBreakevenR?: number;
  trailingStopTicks?: number;
  newsBlackoutEnabled?: boolean;
  newsBlackoutMinutesBefore?: number;
  newsBlackoutMinutesAfter?: number;
  newsAutoFlatten?: boolean;
}

export interface WatchlistGroup {
  id: string;
  name: string;
  symbols: string[];
  builtIn?: boolean;
}

export interface CloudWorkspaceStatePayload {
  savedLevels?: Record<string, number[]>;
  reflections?: Record<string, string>;
  watchlists?: WatchlistGroup[];
  alerts?: DeskAlertRule[];
  presets?: WorkspacePreset[];
  updatedAtMs?: number;
}

export interface CashTransferRecord {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'RESET';
  amount: number;
  balanceAfter: number;
  note: string;
  timestamp: number;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  category: 'MARKETS' | 'MACRO' | 'EQUITIES' | 'CRYPTO';
  url: string;
  publishedAt: string;
  timestamp: number;
  tickers: string[];
}

export interface EconomicEvent {
  id: string;
  date: string;
  timeEt: string;
  timestamp: number;
  title: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'JPY' | 'CHF' | 'AUD' | 'CAD' | 'NZD';
  impact: 'TIER_1' | 'TIER_2' | 'EARNINGS';
  consensus: string;
  previous: string;
  affectedTickers: string[];
}

export interface Position {
  symbol: string;
  qty: number;
  avgEntryPrice: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  side: 'LONG' | 'SHORT';
  provider: BrokerProvider;
}

export interface OrderRecord {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  orderType: 'MARKET' | 'LIMIT' | 'STOP';
  limitPrice?: number;
  stopPrice?: number;
  status: 'FILLED' | 'WORKING' | 'CANCELLED' | 'REJECTED';
  filledPrice?: number;
  timestamp: number;
  provider: BrokerProvider;
  algoId?: string;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  ocoGroupId?: string;
  bracketRole?: 'ENTRY' | 'STOP_LOSS' | 'TAKE_PROFIT';
  assetClass?: 'STK' | 'FUT' | 'OPT' | 'FX';
  conid?: number;
}

export interface PaperGuardrails {
  enabled: boolean;
  maxDailyLossUsd: number;
  maxTrailingDrawdownUsd: number;
  autoFlattenOnBreach: boolean;
  highWaterMark: number;
  lockedOut: boolean;
  lockReason?: string;
  lastCheckedAt: number;
}

export interface JournalEntry {
  id: string;
  timestamp: number;
  symbol: string;
  side: 'LONG' | 'SHORT';
  qty: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  rMultiple: number;
  setupTag: string;
  sessionTag: 'NY_OPEN' | 'NY_PM' | 'LONDON' | 'OVERNIGHT';
  notes: string;
  source: 'AUTO_EXEC' | 'MANUAL' | 'REPLAY';
}

export type StrategyType =
  | 'EMA_CROSSOVER'
  | 'RSI_MEAN_REVERSION'
  | 'BOLLINGER_BREAKOUT'
  | 'MACD_MOMENTUM'
  | 'ZSCORE_PAIRS_STATARB'
  | 'MULTI_FACTOR_QUANT'
  | 'OPENING_RANGE_BREAKOUT'
  | 'CUSTOM_RULE_BUILDER';

export type SizingModel =
  | 'FIXED_PCT'
  | 'VOL_TARGET'
  | 'KELLY_FRACTIONAL'
  | 'ATR_RISK_PARITY';

export type RuleOperand =
  | 'CLOSE'
  | 'OPEN'
  | 'HIGH'
  | 'LOW'
  | 'EMA_FAST'
  | 'EMA_SLOW'
  | 'SMA_20'
  | 'RSI_14'
  | 'BB_UPPER'
  | 'BB_LOWER'
  | 'ORB_HIGH'
  | 'ORB_LOW'
  | 'VWAP'
  | 'VALUE';

export type RuleOperator = '>' | '<' | 'CROSSES_ABOVE' | 'CROSSES_BELOW';

export interface CustomConditionRule {
  id: string;
  left: RuleOperand;
  op: RuleOperator;
  right: RuleOperand;
  rightValue?: number;
}

export interface CustomStrategySpec {
  longLogic: 'AND' | 'OR';
  longRules: CustomConditionRule[];
  shortLogic: 'AND' | 'OR';
  shortRules: CustomConditionRule[];
  exitLogic: 'AND' | 'OR';
  exitRules: CustomConditionRule[];
  useSessionFilter: boolean;
  sessionStartEt: string; // e.g. '09:30'
  sessionEndEt: string; // e.g. '15:45'
  flattenEod: boolean;
  maxTradesPerDay: number;
}

export interface OrbConfig {
  orbMinutes: 5 | 15 | 30 | 60;
  sessionStartEt: string; // e.g. '09:30'
  sessionEndEt: string; // e.g. '15:45'
  breakoutBufferTicks: number;
  stopMode: 'ORB_OPPOSITE' | 'ORB_MID' | 'ATR';
  targetRMultiple: number;
  maxTradesPerDay: number;
  flattenEod: boolean;
}

export interface StrategyConfig {
  id: string;
  name: string;
  symbol: string;
  benchmark: string;
  timeframe: '1D' | '1H' | '15M';
  lookbackBars: number;
  strategyType: StrategyType;
  params: {
    fastPeriod: number;
    slowPeriod: number;
    rsiPeriod: number;
    rsiOversold: number;
    rsiOverbought: number;
    bbPeriod: number;
    bbStd: number;
    zWindow: number;
    zEntry: number;
    zExit: number;
    atrPeriod: number;
    stopAtrMult: number;
    takeProfitAtrMult: number;
    trendWeight: number;
    momentumWeight: number;
    meanRevWeight: number;
    volWeight: number;
  };
  orbConfig?: OrbConfig;
  customRules?: CustomStrategySpec;
  sizingModel: SizingModel;
  capital: number;
  positionSizePct: number;
  targetVolPct: number;
  commissionBps: number;
  slippageBps: number;
  allowShort: boolean;
  futuresContracts?: number;
  fxSpreadPips?: number;
  fxSwapBpsPerDay?: number;
  fxSessionFilter?: 'ALL' | 'LONDON' | 'NY' | 'LDN_NY_OVERLAP' | 'TOKYO';
}

export interface TradeRecord {
  id: number;
  entryDate: string;
  exitDate: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  shares: number;
  pnl: number;
  returnPct: number;
  barsHeld: number;
  maePct: number;
  mfePct: number;
  exitReason: 'SIGNAL' | 'STOP_LOSS' | 'TAKE_PROFIT' | 'EOD_CLOSE' | 'DAILY_LIMIT' | 'PROP_BREACH';
}

export interface BacktestPoint {
  date: string;
  timestamp: number;
  close: number;
  equity: number;
  benchmarkEquity: number;
  drawdownPct: number;
  benchmarkDrawdownPct: number;
  rollingSharpe: number;
  signal: number;
  positionShares: number;
  fastIndicator?: number;
  slowIndicator?: number;
  upperBand?: number;
  lowerBand?: number;
  rsi?: number;
  orbHigh?: number;
  orbLow?: number;
}

export interface BacktestMetrics {
  totalReturnPct: number;
  benchmarkReturnPct: number;
  cagrPct: number;
  annualVolPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  maxDrawdownPct: number;
  maxDrawdownDurationBars: number;
  winRatePct: number;
  profitFactor: number;
  expectancy: number;
  avgWinPct: number;
  avgLossPct: number;
  totalTrades: number;
  exposurePct: number;
  var95Pct: number;
  cvar95Pct: number;
  alphaPct: number;
  beta: number;
  informationRatio: number;
  finalEquity: number;
  totalSpreadCostUsd?: number;
  totalSwapCostUsd?: number;
  fxSessionFilteredBars?: number;
}

export interface MonthlyReturn {
  year: number;
  month: number;
  returnPct: number;
}

export interface BacktestResult {
  id: string;
  runAt: number;
  config: StrategyConfig;
  bars: OHLCVBar[];
  series: BacktestPoint[];
  trades: TradeRecord[];
  metrics: BacktestMetrics;
  monthlyReturns: MonthlyReturn[];
  returnHistogram: { bucket: string; count: number; isPositive: boolean }[];
}

export interface OptimizationPoint {
  paramA: number;
  paramB: number;
  sharpe: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  winRatePct: number;
  trades: number;
}

export interface WalkForwardFold {
  fold: number;
  trainRange: string;
  testRange: string;
  bestFast: number;
  bestSlow: number;
  inSampleSharpe: number;
  outSampleSharpe: number;
  inSampleReturnPct: number;
  outSampleReturnPct: number;
  outSampleTrades: number;
  outSampleMaxDdPct: number;
}

export interface WalkForwardResult {
  folds: WalkForwardFold[];
  avgInSampleSharpe: number;
  avgOutSampleSharpe: number;
  oosStabilityRatio: number;
  combinedOosReturnPct: number;
  slippageStress: {
    slippageBps: number;
    returnPct: number;
    sharpe: number;
    profitFactor: number;
  }[];
}

export interface DeployedAlgo {
  id: string;
  name: string;
  strategyConfig: StrategyConfig;
  status: 'RUNNING' | 'PAUSED' | 'STOPPED';
  provider: BrokerProvider;
  maxPositionUsd: number;
  maxDailyLossUsd: number;
  deployedAt: number;
  signalsTriggered: number;
  ordersExecuted: number;
  realizedPnl: number;
  lastSignal: string;
  lastCheckAt: number;
}

// Prop Firm Evaluation & Rules Types
export type PropDrawdownMode = 'INTRADAY_TRAILING' | 'EOD_TRAILING' | 'STATIC';

export interface PropFirmRules {
  id: string;
  firmName: string;
  accountLabel: string;
  accountSize: number;
  profitTarget: number;
  maxTrailingDrawdown: number;
  drawdownMode: PropDrawdownMode;
  dailyLossLimit: number; // 0 = none
  maxContractsMini: number;
  maxContractsMicro: number;
  consistencyRulePct: number; // e.g. 50 means best day <= 50% of total profit; 0 = none
  minTradingDays: number;
  flattenEod: boolean;
  lockAtStartingBalance: boolean;
  blockTier1News?: boolean;
  newsBlackoutMinutes?: number;
}

export interface PropBacktestPoint {
  date: string;
  equity: number;
  highWaterMark: number;
  drawdownFloor: number;
  cushionUsd: number;
  dailyPnl: number;
}

export interface PropDailySummary {
  day: string;
  pnl: number;
  tradesCount: number;
  endEquity: number;
  hitDailyLimit: boolean;
}

export interface PropMonteCarloStats {
  simulations: number;
  passProbabilityPct: number;
  blowUpProbabilityPct: number;
  timeoutProbabilityPct: number;
  medianDaysToPass: number;
  avgEndingBalance: number;
}

export interface PropBacktestResult {
  verdict: 'PASSED' | 'BLOWN' | 'CONSISTENCY_HOLD' | 'INCOMPLETE';
  verdictReason: string;
  daysTraded: number;
  daysToOutcome: number;
  endingBalance: number;
  netProfitUsd: number;
  maxDrawdownUsd: number;
  closestCushionUsd: number;
  bestDayUsd: number;
  bestDayPctOfProfit: number;
  consistencyPassed: boolean;
  dailyLimitHits: number;
  newsBlockedBars?: number;
  series: PropBacktestPoint[];
  dailySummaries: PropDailySummary[];
  trades: TradeRecord[];
  monteCarlo: PropMonteCarloStats;
}

// Options Lab Types
export type OptionType = 'CALL' | 'PUT';

export interface OptionContractQuote {
  strike: number;
  dte: number;
  iv: number;
  callBid: number;
  callAsk: number;
  callTheo: number;
  callDelta: number;
  callGamma: number;
  callTheta: number;
  callVega: number;
  callOI: number;
  putBid: number;
  putAsk: number;
  putTheo: number;
  putDelta: number;
  putGamma: number;
  putTheta: number;
  putVega: number;
  putOI: number;
}

export interface OptionLeg {
  id: string;
  type: OptionType;
  side: 'LONG' | 'SHORT';
  strike: number;
  dte: number;
  qty: number;
  iv: number;
  premium: number; // per share/unit
}

export type OptionStrategyTemplate =
  | 'LONG_CALL'
  | 'LONG_PUT'
  | 'BULL_CALL_SPREAD'
  | 'BEAR_PUT_SPREAD'
  | 'IRON_CONDOR'
  | 'IRON_BUTTERFLY'
  | 'LONG_STRADDLE'
  | 'SHORT_STRANGLE'
  | 'COVERED_CALL';

export interface OptionPayoffPoint {
  spot: number;
  expiryPnl: number;
  t0Pnl: number;
  delta: number;
}

export interface OptionBacktestTrade {
  id: number;
  entryDate: string;
  exitDate: string;
  spotEntry: number;
  spotExit: number;
  ivEntry: number;
  entryCreditDebit: number;
  exitValue: number;
  pnl: number;
  returnOnRiskPct: number;
  daysHeld: number;
  exitReason: 'PROFIT_TARGET' | 'STOP_LOSS' | 'EXPIRY_ROLL';
}

export interface OptionBacktestResult {
  trades: OptionBacktestTrade[];
  equitySeries: { date: string; equity: number }[];
  totalReturnPct: number;
  winRatePct: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  netPnlUsd: number;
  avgDaysHeld: number;
}

export interface TrackedPropAccount {
  id: string;
  firmName: string;
  label: string;
  phase: 'EVAL' | 'PA' | 'FUNDED';
  accountSize: number;
  currentBalance: number;
  highWaterMark: number;
  profitTarget: number;
  maxDrawdown: number;
  dailyLossLimit: number;
  bestDayPnl: number;
  consistencyPct: number;
  tradingDays: number;
  minTradingDays: number;
  copyGroup: string;
}

export type TerminalTab =
  | 'MKT'
  | 'FX'
  | 'SCAN'
  | 'LAB'
  | 'PROP'
  | 'OPT'
  | 'TEAR'
  | 'MODL'
  | 'ALGO'
  | 'NEWS'
  | 'CONN'
  | 'RPLY'
  | 'HELP';
