import type {
  CustomConditionRule,
  RuleOperand,
  StrategyConfig,
} from '../types/quant';

function pineOperand(op: RuleOperand, val?: number): string {
  switch (op) {
    case 'CLOSE':
      return 'close';
    case 'OPEN':
      return 'open';
    case 'HIGH':
      return 'high';
    case 'LOW':
      return 'low';
    case 'EMA_FAST':
      return 'emaFast';
    case 'EMA_SLOW':
      return 'emaSlow';
    case 'SMA_20':
      return 'sma20';
    case 'RSI_14':
      return 'rsi14';
    case 'BB_UPPER':
      return 'bbUpper';
    case 'BB_LOWER':
      return 'bbLower';
    case 'ORB_HIGH':
      return 'orbHigh';
    case 'ORB_LOW':
      return 'orbLow';
    case 'VWAP':
      return 'vwapVal';
    case 'VALUE':
    default:
      return String(val ?? 0);
  }
}

function pineCondition(rule: CustomConditionRule): string {
  const l = pineOperand(rule.left);
  const r = pineOperand(rule.right, rule.rightValue);
  if (rule.op === 'CROSSES_ABOVE') return `ta.crossover(${l}, ${r})`;
  if (rule.op === 'CROSSES_BELOW') return `ta.crossunder(${l}, ${r})`;
  return `${l} ${rule.op} ${r}`;
}

function pyOperand(op: RuleOperand, val?: number): string {
  switch (op) {
    case 'CLOSE':
      return 'df["close"]';
    case 'OPEN':
      return 'df["open"]';
    case 'HIGH':
      return 'df["high"]';
    case 'LOW':
      return 'df["low"]';
    case 'EMA_FAST':
      return 'df["ema_fast"]';
    case 'EMA_SLOW':
      return 'df["ema_slow"]';
    case 'SMA_20':
      return 'df["sma_20"]';
    case 'RSI_14':
      return 'df["rsi_14"]';
    case 'BB_UPPER':
      return 'df["bb_upper"]';
    case 'BB_LOWER':
      return 'df["bb_lower"]';
    case 'ORB_HIGH':
      return 'df["orb_high"]';
    case 'ORB_LOW':
      return 'df["orb_low"]';
    case 'VWAP':
      return 'df["vwap"]';
    case 'VALUE':
    default:
      return String(val ?? 0);
  }
}

function pyCondition(rule: CustomConditionRule): string {
  const l = pyOperand(rule.left);
  const r = pyOperand(rule.right, rule.rightValue);
  if (rule.op === 'CROSSES_ABOVE') {
    return `((${l} > ${r}) & (${l}.shift(1) <= ${r}.shift(1) if hasattr(${r}, "shift") else ${l}.shift(1) <= ${r}))`;
  }
  if (rule.op === 'CROSSES_BELOW') {
    return `((${l} < ${r}) & (${l}.shift(1) >= ${r}.shift(1) if hasattr(${r}, "shift") else ${l}.shift(1) >= ${r}))`;
  }
  return `(${l} ${rule.op} ${r})`;
}

export function generatePineScriptV5(cfg: StrategyConfig): string {
  const p = cfg.params;
  const orb = cfg.orbConfig ?? {
    orbMinutes: 15,
    sessionStartEt: '09:30',
    sessionEndEt: '15:45',
    breakoutBufferTicks: 2,
    stopMode: 'ORB_MID',
    targetRMultiple: 2,
    maxTradesPerDay: 2,
    flattenEod: true,
  };
  const custom = cfg.customRules;
  const safeName = cfg.name.replace(/"/g, "'");
  const qty = cfg.futuresContracts && cfg.futuresContracts > 0 ? cfg.futuresContracts : 1;
  const fxSession = cfg.fxSessionFilter ?? 'ALL';
  const fxSessionPine =
    fxSession === 'LONDON'
      ? '0800-1700:23456'
      : fxSession === 'NY'
      ? '1300-2200:23456'
      : fxSession === 'LDN_NY_OVERLAP'
      ? '1300-1700:23456'
      : fxSession === 'TOKYO'
      ? '0000-0900:23456'
      : '0000-2359:1234567';
  const fxHeaderComment =
    cfg.fxSpreadPips !== undefined || cfg.fxSwapBpsPerDay !== undefined || fxSession !== 'ALL'
      ? `\n// FX Friction Model: Spread=${cfg.fxSpreadPips ?? 0} pips | Swap=${cfg.fxSwapBpsPerDay ?? 0} bps/day | Session=${fxSession} UTC\nfxSessionAllowed = ${fxSession === 'ALL' ? 'true' : `not na(time(timeframe.period, "${fxSessionPine}", "UTC"))`}`
      : '\nfxSessionAllowed = true';

  let signalBlock = '';
  if (cfg.strategyType === 'EMA_CROSSOVER') {
    signalBlock = `// Signal: EMA Crossover (${p.fastPeriod} / ${p.slowPeriod})
longCond  = ta.crossover(emaFast, emaSlow)
shortCond = ta.crossunder(emaFast, emaSlow)
exitLong  = shortCond
exitShort = longCond`;
  } else if (cfg.strategyType === 'RSI_MEAN_REVERSION') {
    signalBlock = `// Signal: Wilder RSI (${p.rsiPeriod}) Mean Reversion
longCond  = ta.crossover(rsi14, ${p.rsiOversold})
shortCond = ta.crossunder(rsi14, ${p.rsiOverbought})
exitLong  = rsi14 >= 55
exitShort = rsi14 <= 45`;
  } else if (cfg.strategyType === 'BOLLINGER_BREAKOUT') {
    signalBlock = `// Signal: Bollinger Band (${p.bbPeriod}, ${p.bbStd}) Breakout
longCond  = ta.crossover(close, bbUpper)
shortCond = ta.crossunder(close, bbLower)
exitLong  = ta.crossunder(close, bbMid)
exitShort = ta.crossover(close, bbMid)`;
  } else if (cfg.strategyType === 'MACD_MOMENTUM') {
    signalBlock = `// Signal: MACD Momentum Histogram Crossover
[macdLine, sigLine, histLine] = ta.macd(close, ${p.fastPeriod}, ${p.slowPeriod}, 9)
longCond  = ta.crossover(macdLine, sigLine)
shortCond = ta.crossunder(macdLine, sigLine)
exitLong  = shortCond
exitShort = longCond`;
  } else if (cfg.strategyType === 'ZSCORE_PAIRS_STATARB') {
    signalBlock = `// Signal: Rolling Z-Score Stat-Arb Mean Reversion
zMean  = ta.sma(close, ${p.zWindow})
zStd   = ta.stdev(close, ${p.zWindow})
zScore = zStd > 0 ? (close - zMean) / zStd : 0.0
longCond  = zScore <= -${p.zEntry}
shortCond = zScore >= ${p.zEntry}
exitLong  = zScore >= -${p.zExit}
exitShort = zScore <= ${p.zExit}`;
  } else if (cfg.strategyType === 'OPENING_RANGE_BREAKOUT') {
    const startHHMM = orb.sessionStartEt.replace(':', '');
    const endHHMM = orb.sessionEndEt.replace(':', '');
    signalBlock = `// Signal: ${orb.orbMinutes}m Opening Range Breakout (NY ET)
orbSession  = input.session("${startHHMM}-${endHHMM}:23456", "Trading Session (ET)")
inSession   = not na(time(timeframe.period, orbSession, "America/New_York"))
newDay      = ta.change(time("D", "America/New_York")) != 0
var int tradesToday = 0
var int sessionStartTime = na
var float orbHigh = na
var float orbLow  = na
if newDay or (inSession and not inSession[1])
    sessionStartTime := time
    orbHigh := high
    orbLow  := low
    tradesToday := 0
orbWindowEnd = not na(sessionStartTime) and (time < sessionStartTime + ${orb.orbMinutes} * 60 * 1000)
if inSession and orbWindowEnd
    orbHigh := math.max(nz(orbHigh, high), high)
    orbLow  := math.min(nz(orbLow, low), low)
bufferPx  = ${orb.breakoutBufferTicks} * syminfo.mintick
orbReady  = inSession and not orbWindowEnd and not na(orbHigh) and not na(orbLow)
longCond  = orbReady and tradesToday < ${orb.maxTradesPerDay} and ta.crossover(close, orbHigh + bufferPx)
shortCond = orbReady and tradesToday < ${orb.maxTradesPerDay} and ta.crossunder(close, orbLow - bufferPx)
exitLong  = ${orb.flattenEod ? 'not inSession' : 'false'}
exitShort = ${orb.flattenEod ? 'not inSession' : 'false'}
if longCond or shortCond
    tradesToday += 1
plot(orbHigh, "ORB High", color=color.new(#00D26A, 0), linewidth=2, style=plot.style_linebr)
plot(orbLow,  "ORB Low",  color=color.new(#FF3B30, 0), linewidth=2, style=plot.style_linebr)`;
  } else if (cfg.strategyType === 'CUSTOM_RULE_BUILDER' && custom) {
    const longJoin = custom.longLogic === 'AND' ? ' and ' : ' or ';
    const shortJoin = custom.shortLogic === 'AND' ? ' and ' : ' or ';
    const exitJoin = custom.exitLogic === 'AND' ? ' and ' : ' or ';
    const longExpr = custom.longRules.length ? custom.longRules.map(pineCondition).join(longJoin) : 'false';
    const shortExpr = custom.shortRules.length ? custom.shortRules.map(pineCondition).join(shortJoin) : 'false';
    const exitExpr = custom.exitRules.length ? custom.exitRules.map(pineCondition).join(exitJoin) : 'false';
    signalBlock = `// Signal: Custom No-Code Rule Builder
longCond  = ${longExpr}
shortCond = ${shortExpr}
exitLong  = ${exitExpr}
exitShort = ${exitExpr}`;
  } else {
    signalBlock = `// Signal: Multi-Factor Quant Composite
trendScore = emaFast > emaSlow ? 1.0 : -1.0
momScore   = ta.roc(close, 10) > 0 ? 1.0 : -1.0
mrScore    = (50.0 - rsi14) / 25.0
composite  = (${p.trendWeight} * trendScore) + (${p.momentumWeight} * momScore) + (${p.meanRevWeight} * mrScore)
longCond   = composite > 0.45
shortCond  = composite < -0.45
exitLong   = composite < 0.0
exitShort  = composite > 0.0`;
  }

  return `//@version=5
strategy("${safeName}", overlay=true, initial_capital=${cfg.capital}, default_qty_type=strategy.fixed, default_qty_value=${qty}, commission_type=strategy.commission.percent, commission_value=${(cfg.commissionBps / 100).toFixed(4)}, slippage=${Math.max(0, Math.round(cfg.slippageBps))})

// Generated by IRIDIUM663 Quant Lab
// Symbol: ${cfg.symbol} | Timeframe: ${cfg.timeframe} | Strategy: ${cfg.strategyType}

// Core Parameters
fastLen     = input.int(${p.fastPeriod}, "Fast EMA")
slowLen     = input.int(${p.slowPeriod}, "Slow EMA")
rsiLen      = input.int(${p.rsiPeriod}, "RSI Period")
bbLen       = input.int(${p.bbPeriod}, "BB Period")
bbMult      = input.float(${p.bbStd}, "BB StdDev")
atrLen      = input.int(${p.atrPeriod}, "ATR Period")
slAtrMult   = input.float(${p.stopAtrMult}, "Stop Loss ATR Mult")
tpAtrMult   = input.float(${p.takeProfitAtrMult}, "Take Profit ATR Mult")
allowShort  = input.bool(${cfg.allowShort ? 'true' : 'false'}, "Allow Short Entries")

// Core Indicators
emaFast = ta.ema(close, fastLen)
emaSlow = ta.ema(close, slowLen)
sma20   = ta.sma(close, 20)
rsi14   = ta.rsi(close, rsiLen)
[bbMid, bbUpper, bbLower] = ta.bb(close, bbLen, bbMult)
atrVal  = ta.atr(atrLen)
vwapVal = ta.vwap(hlc3)

// Placeholder ORB values for rule references (overridden below if ORB strategy)
${cfg.strategyType === 'OPENING_RANGE_BREAKOUT' ? '' : 'orbHigh = high\norbLow  = low'}

${fxHeaderComment}
${signalBlock}

// Execution & ATR Risk Brackets
if longCond and fxSessionAllowed and strategy.position_size <= 0
    strategy.entry("LONG", strategy.long)
    strategy.exit("LONG_BRACKET", "LONG", stop=close - atrVal * slAtrMult, limit=close + atrVal * tpAtrMult)

if allowShort and shortCond and strategy.position_size >= 0
    strategy.entry("SHORT", strategy.short)
    strategy.exit("SHORT_BRACKET", "SHORT", stop=close + atrVal * slAtrMult, limit=close - atrVal * tpAtrMult)

if exitLong and strategy.position_size > 0
    strategy.close("LONG", comment="SIGNAL_EXIT")

if exitShort and strategy.position_size < 0
    strategy.close("SHORT", comment="SIGNAL_EXIT")

plot(emaFast, "EMA Fast", color=color.new(#38BDF8, 0), linewidth=1)
plot(emaSlow, "EMA Slow", color=color.new(#FF9900, 0), linewidth=1)
`;
}

export function generatePythonScript(cfg: StrategyConfig): string {
  const p = cfg.params;
  const orb = cfg.orbConfig ?? {
    orbMinutes: 15,
    sessionStartEt: '09:30',
    sessionEndEt: '15:45',
    breakoutBufferTicks: 2,
    stopMode: 'ORB_MID',
    targetRMultiple: 2,
    maxTradesPerDay: 2,
    flattenEod: true,
  };
  const custom = cfg.customRules;
  const qty = cfg.futuresContracts && cfg.futuresContracts > 0 ? cfg.futuresContracts : 1;

  let pySignal = '';
  if (cfg.strategyType === 'EMA_CROSSOVER') {
    pySignal = `    long_cond = (df["ema_fast"] > df["ema_slow"]) & (df["ema_fast"].shift(1) <= df["ema_slow"].shift(1))
    short_cond = (df["ema_fast"] < df["ema_slow"]) & (df["ema_fast"].shift(1) >= df["ema_slow"].shift(1))`;
  } else if (cfg.strategyType === 'RSI_MEAN_REVERSION') {
    pySignal = `    long_cond = (df["rsi_14"] > ${p.rsiOversold}) & (df["rsi_14"].shift(1) <= ${p.rsiOversold})
    short_cond = (df["rsi_14"] < ${p.rsiOverbought}) & (df["rsi_14"].shift(1) >= ${p.rsiOverbought})`;
  } else if (cfg.strategyType === 'BOLLINGER_BREAKOUT') {
    pySignal = `    long_cond = (df["close"] > df["bb_upper"]) & (df["close"].shift(1) <= df["bb_upper"].shift(1))
    short_cond = (df["close"] < df["bb_lower"]) & (df["close"].shift(1) >= df["bb_lower"].shift(1))`;
  } else if (cfg.strategyType === 'OPENING_RANGE_BREAKOUT') {
    pySignal = `    # Opening Range (${orb.orbMinutes}m starting ${orb.sessionStartEt} ET)
    df["orb_high"] = df.groupby(df.index.date)["high"].transform(lambda s: s.iloc[:max(1, ${Math.max(1, Math.round(orb.orbMinutes / 15))})].max())
    df["orb_low"] = df.groupby(df.index.date)["low"].transform(lambda s: s.iloc[:max(1, ${Math.max(1, Math.round(orb.orbMinutes / 15))})].min())
    long_cond = (df["close"] > df["orb_high"]) & (df["close"].shift(1) <= df["orb_high"].shift(1))
    short_cond = (df["close"] < df["orb_low"]) & (df["close"].shift(1) >= df["orb_low"].shift(1))`;
  } else if (cfg.strategyType === 'CUSTOM_RULE_BUILDER' && custom) {
    const lOp = custom.longLogic === 'AND' ? ' & ' : ' | ';
    const sOp = custom.shortLogic === 'AND' ? ' & ' : ' | ';
    const lExpr = custom.longRules.length ? custom.longRules.map(pyCondition).join(lOp) : 'pd.Series(False, index=df.index)';
    const sExpr = custom.shortRules.length ? custom.shortRules.map(pyCondition).join(sOp) : 'pd.Series(False, index=df.index)';
    pySignal = `    # Custom Rule Builder Logic
    long_cond = ${lExpr}
    short_cond = ${sExpr}`;
  } else {
    pySignal = `    # Composite Quant Signal (${cfg.strategyType})
    trend = np.where(df["ema_fast"] > df["ema_slow"], 1.0, -1.0)
    mom = np.where(df["close"].pct_change(10) > 0, 1.0, -1.0)
    mr = (50.0 - df["rsi_14"]) / 25.0
    score = ${p.trendWeight} * trend + ${p.momentumWeight} * mom + ${p.meanRevWeight} * mr
    long_cond = score > 0.45
    short_cond = score < -0.45`;
  }

  const fxSession = cfg.fxSessionFilter ?? 'ALL';
  return `"""
${cfg.name} — Generated by IRIDIUM663 Quant Lab
Symbol: ${cfg.symbol} | Timeframe: ${cfg.timeframe} | Strategy: ${cfg.strategyType}
FX Friction: spread_pips=${cfg.fxSpreadPips ?? 0} | swap_bps_day=${cfg.fxSwapBpsPerDay ?? 0} | session_utc=${fxSession}
Compatible starter for Alpaca (alpaca-py), IBKR (ib_insync), OANDA v20, Exness MT5, or AvaFutures MT5.
"""

from dataclasses import dataclass
import numpy as np
import pandas as pd


@dataclass
class StrategyParams:
    symbol: str = "${cfg.symbol}"
    timeframe: str = "${cfg.timeframe}"
    capital: float = ${cfg.capital}.0
    qty: int = ${qty}
    fast_period: int = ${p.fastPeriod}
    slow_period: int = ${p.slowPeriod}
    rsi_period: int = ${p.rsiPeriod}
    bb_period: int = ${p.bbPeriod}
    bb_std: float = ${p.bbStd}
    atr_period: int = ${p.atrPeriod}
    stop_atr_mult: float = ${p.stopAtrMult}
    tp_atr_mult: float = ${p.takeProfitAtrMult}
    allow_short: bool = ${cfg.allowShort ? 'True' : 'False'}
    fx_spread_pips: float = ${cfg.fxSpreadPips ?? 0}
    fx_swap_bps_per_day: float = ${cfg.fxSwapBpsPerDay ?? 0}
    fx_session_filter: str = "${fxSession}"


def in_fx_session(ts: pd.Timestamp, session: str) -> bool:
    h = ts.tz_convert("UTC").hour if ts.tzinfo else ts.hour
    if session == "LONDON":
        return 8 <= h < 17
    if session == "NY":
        return 13 <= h < 22
    if session == "LDN_NY_OVERLAP":
        return 13 <= h < 17
    if session == "TOKYO":
        return 0 <= h < 9
    return True


def compute_indicators(df: pd.DataFrame, params: StrategyParams) -> pd.DataFrame:
    df = df.copy()
    df["ema_fast"] = df["close"].ewm(span=params.fast_period, adjust=False).mean()
    df["ema_slow"] = df["close"].ewm(span=params.slow_period, adjust=False).mean()
    df["sma_20"] = df["close"].rolling(20).mean()

    delta = df["close"].diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / params.rsi_period, adjust=False).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1 / params.rsi_period, adjust=False).mean()
    rs = gain / loss.replace(0, np.nan)
    df["rsi_14"] = (100 - 100 / (1 + rs)).fillna(50.0)

    mid = df["close"].rolling(params.bb_period).mean()
    std = df["close"].rolling(params.bb_period).std()
    df["bb_upper"] = mid + params.bb_std * std
    df["bb_lower"] = mid - params.bb_std * std

    tr = pd.concat([
        df["high"] - df["low"],
        (df["high"] - df["close"].shift(1)).abs(),
        (df["low"] - df["close"].shift(1)).abs(),
    ], axis=1).max(axis=1)
    df["atr"] = tr.ewm(alpha=1 / params.atr_period, adjust=False).mean()
    df["vwap"] = (df["close"] * df["volume"]).cumsum() / df["volume"].replace(0, np.nan).cumsum()
    df["orb_high"] = df["high"]
    df["orb_low"] = df["low"]
    return df


def generate_signals(df: pd.DataFrame, params: StrategyParams) -> pd.DataFrame:
    df = compute_indicators(df, params)
${pySignal}
    df["signal"] = 0
    df.loc[long_cond, "signal"] = 1
    if params.allow_short:
        df.loc[short_cond, "signal"] = -1
    return df


def alpaca_execute_latest(df: pd.DataFrame, params: StrategyParams, api_key: str, secret_key: str, paper: bool = True):
    """Submit latest signal via alpaca-py with ATR bracket orders."""
    from alpaca.trading.client import TradingClient
    from alpaca.trading.requests import MarketOrderRequest, StopLossRequest, TakeProfitRequest
    from alpaca.trading.enums import OrderSide, TimeInForce, OrderClass

    sig_df = generate_signals(df, params)
    latest = sig_df.iloc[-1]
    if latest["signal"] == 0:
        return None

    client = TradingClient(api_key, secret_key, paper=paper)
    price = float(latest["close"])
    atr = float(latest["atr"])
    is_long = int(latest["signal"]) > 0

    req = MarketOrderRequest(
        symbol=params.symbol,
        qty=params.qty,
        side=OrderSide.BUY if is_long else OrderSide.SELL,
        time_in_force=TimeInForce.DAY,
        order_class=OrderClass.BRACKET,
        stop_loss=StopLossRequest(stop_price=round(price - atr * params.stop_atr_mult if is_long else price + atr * params.stop_atr_mult, 2)),
        take_profit=TakeProfitRequest(limit_price=round(price + atr * params.tp_atr_mult if is_long else price - atr * params.tp_atr_mult, 2)),
    )
    return client.submit_order(order_data=req)


if __name__ == "__main__":
    print(f"Loaded strategy {StrategyParams().symbol} ({StrategyParams().timeframe}) — feed OHLCV DataFrame to generate_signals().")
`;
}
