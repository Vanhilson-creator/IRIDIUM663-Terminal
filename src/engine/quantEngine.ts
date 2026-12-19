import type {
  BacktestMetrics,
  BacktestPoint,
  BacktestResult,
  CustomConditionRule,
  CustomStrategySpec,
  ForexSpec,
  FuturesSpec,
  MonthlyReturn,
  OHLCVBar,
  OptimizationPoint,
  OrbConfig,
  RuleOperand,
  StrategyConfig,
  TradeRecord,
  WalkForwardFold,
  WalkForwardResult,
} from '../types/quant';

export function calcSMA(values: number[], period: number): (number | undefined)[] {
  const out: (number | undefined)[] = new Array(values.length).fill(undefined);
  if (period <= 0) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function calcEMA(values: number[], period: number): (number | undefined)[] {
  const out: (number | undefined)[] = new Array(values.length).fill(undefined);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function calcRollingStd(values: number[], period: number): (number | undefined)[] {
  const out: (number | undefined)[] = new Array(values.length).fill(undefined);
  const sma = calcSMA(values, period);
  for (let i = period - 1; i < values.length; i++) {
    const mean = sma[i];
    if (mean === undefined) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = values[j] - mean;
      sq += diff * diff;
    }
    out[i] = Math.sqrt(sq / period);
  }
  return out;
}

export function calcRSI(closes: number[], period: number): (number | undefined)[] {
  const out: (number | undefined)[] = new Array(closes.length).fill(undefined);
  if (closes.length <= period || period <= 0) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function calcATR(bars: OHLCVBar[], period: number): (number | undefined)[] {
  const out: (number | undefined)[] = new Array(bars.length).fill(undefined);
  if (bars.length <= period || period <= 0) return out;
  const trs: number[] = [bars[0].high - bars[0].low];
  for (let i = 1; i < bars.length; i++) {
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - prevClose),
      Math.abs(bars[i].low - prevClose)
    );
    trs.push(tr);
  }
  let sum = 0;
  for (let i = 0; i < period; i++) sum += trs[i];
  let atr = sum / period;
  out[period - 1] = atr;
  for (let i = period; i < bars.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function calcCorrelationMatrix(
  seriesMap: Record<string, OHLCVBar[]>
): { symbols: string[]; matrix: number[][] } {
  const symbols = Object.keys(seriesMap);
  const returnsMap: Record<string, number[]> = {};

  for (const sym of symbols) {
    const bars = seriesMap[sym] || [];
    const rets: number[] = [];
    for (let i = 1; i < bars.length; i++) {
      rets.push(Math.log(bars[i].close / Math.max(1e-6, bars[i - 1].close)));
    }
    returnsMap[sym] = rets;
  }

  const matrix: number[][] = symbols.map((s1) =>
    symbols.map((s2) => {
      if (s1 === s2) return 1;
      const r1 = returnsMap[s1];
      const r2 = returnsMap[s2];
      const n = Math.min(r1.length, r2.length);
      if (n < 5) return 0;
      let m1 = 0;
      let m2 = 0;
      for (let i = 0; i < n; i++) {
        m1 += r1[r1.length - n + i];
        m2 += r2[r2.length - n + i];
      }
      m1 /= n;
      m2 /= n;
      let num = 0;
      let d1 = 0;
      let d2 = 0;
      for (let i = 0; i < n; i++) {
        const a = r1[r1.length - n + i] - m1;
        const b = r2[r2.length - n + i] - m2;
        num += a * b;
        d1 += a * a;
        d2 += b * b;
      }
      const denom = Math.sqrt(d1 * d2);
      return denom > 0 ? Number((num / denom).toFixed(3)) : 0;
    })
  );

  return { symbols, matrix };
}

function barsPerYear(tf: StrategyConfig['timeframe']): number {
  return tf === '1D' ? 252 : tf === '1H' ? 252 * 6.5 : 252 * 26;
}

export function parseTimeToMinutes(hhmm: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return fallback;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function getBarEtMinutes(barDate: string): number | null {
  if (barDate.length < 16) return null;
  const hh = Number(barDate.slice(11, 13));
  const mm = Number(barDate.slice(14, 16));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

export interface SessionBarContext {
  dayKey: string;
  minsEt: number | null;
  vwap: number;
  orbHigh: number | undefined;
  orbLow: number | undefined;
  orbLocked: boolean;
  isEndBarOfSession: boolean;
}

export function calcSessionIndicators(
  bars: OHLCVBar[],
  timeframe: StrategyConfig['timeframe'],
  orbCfg?: OrbConfig
): SessionBarContext[] {
  const startMin = parseTimeToMinutes(orbCfg?.sessionStartEt ?? '09:30', 9 * 60 + 30);
  const orbWindow = orbCfg?.orbMinutes ?? 15;
  const orbEndMin = startMin + orbWindow;
  const sessionEndMin = parseTimeToMinutes(orbCfg?.sessionEndEt ?? '15:45', 15 * 60 + 45);

  const out: SessionBarContext[] = [];
  let curDay = '';
  let cumPV = 0;
  let cumV = 0;
  let orbHigh: number | undefined;
  let orbLow: number | undefined;
  let orbLocked = false;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const dayKey = bar.date.slice(0, 10);
    const minsEt = getBarEtMinutes(bar.date);
    const nextBarDay = i < bars.length - 1 ? bars[i + 1].date.slice(0, 10) : '';
    const isLastBarOfDay = i === bars.length - 1 || nextBarDay !== dayKey;

    if (dayKey !== curDay) {
      curDay = dayKey;
      cumPV = 0;
      cumV = 0;
      orbHigh = undefined;
      orbLow = undefined;
      orbLocked = false;
    }

    const typical = (bar.high + bar.low + bar.close) / 3;
    const vol = Math.max(1, bar.volume);
    cumPV += typical * vol;
    cumV += vol;
    const vwap = cumPV / cumV;

    if (timeframe === '1D') {
      // Fallback on daily timeframe: prior candle high/low forms breakout box
      if (i > 0) {
        orbHigh = bars[i - 1].high;
        orbLow = bars[i - 1].low;
        orbLocked = true;
      }
    } else if (minsEt !== null) {
      // Determine whether this bar belongs inside the opening range window [startMin, orbEndMin)
      const barSpan = timeframe === '15M' ? 15 : 60;
      if (minsEt >= startMin && minsEt < orbEndMin) {
        orbHigh = orbHigh === undefined ? bar.high : Math.max(orbHigh, bar.high);
        orbLow = orbLow === undefined ? bar.low : Math.min(orbLow, bar.low);
        // Lock immediately after the opening candle(s) finish forming
        if (minsEt + barSpan >= orbEndMin) {
          orbLocked = true;
        }
      } else if (minsEt >= orbEndMin && orbHigh !== undefined && orbLow !== undefined) {
        orbLocked = true;
      }
    }

    const isEndBarOfSession =
      timeframe !== '1D' && (isLastBarOfDay || (minsEt !== null && minsEt >= sessionEndMin));

    out.push({
      dayKey,
      minsEt,
      vwap,
      orbHigh,
      orbLow,
      orbLocked,
      isEndBarOfSession,
    });
  }

  return out;
}

export interface EvalSeriesBundle {
  bars: OHLCVBar[];
  sma20: (number | undefined)[];
  fastEma: (number | undefined)[];
  slowEma: (number | undefined)[];
  rsiArr: (number | undefined)[];
  bbMid: (number | undefined)[];
  bbStd: (number | undefined)[];
  sessions: SessionBarContext[];
}

function getOperandValue(
  operand: RuleOperand,
  idx: number,
  bundle: EvalSeriesBundle,
  bbStdMult: number,
  literalValue?: number
): number | undefined {
  if (idx < 0 || idx >= bundle.bars.length) return undefined;
  const bar = bundle.bars[idx];
  switch (operand) {
    case 'CLOSE':
      return bar.close;
    case 'OPEN':
      return bar.open;
    case 'HIGH':
      return bar.high;
    case 'LOW':
      return bar.low;
    case 'EMA_FAST':
      return bundle.fastEma[idx];
    case 'EMA_SLOW':
      return bundle.slowEma[idx];
    case 'SMA_20':
      return bundle.sma20[idx];
    case 'RSI_14':
      return bundle.rsiArr[idx];
    case 'BB_UPPER': {
      const m = bundle.bbMid[idx];
      const s = bundle.bbStd[idx];
      return m !== undefined && s !== undefined ? m + bbStdMult * s : undefined;
    }
    case 'BB_LOWER': {
      const m = bundle.bbMid[idx];
      const s = bundle.bbStd[idx];
      return m !== undefined && s !== undefined ? m - bbStdMult * s : undefined;
    }
    case 'ORB_HIGH':
      return bundle.sessions[idx]?.orbHigh;
    case 'ORB_LOW':
      return bundle.sessions[idx]?.orbLow;
    case 'VWAP':
      return bundle.sessions[idx]?.vwap;
    case 'VALUE':
      return literalValue ?? 0;
    default:
      return undefined;
  }
}

function evalSingleRule(
  rule: CustomConditionRule,
  idx: number,
  bundle: EvalSeriesBundle,
  bbStdMult: number
): boolean {
  const lNow = getOperandValue(rule.left, idx, bundle, bbStdMult, rule.rightValue);
  const rNow = getOperandValue(rule.right, idx, bundle, bbStdMult, rule.rightValue);
  if (lNow === undefined || rNow === undefined) return false;

  if (rule.op === '>') return lNow > rNow;
  if (rule.op === '<') return lNow < rNow;

  if (idx < 1) return false;
  const lPrev = getOperandValue(rule.left, idx - 1, bundle, bbStdMult, rule.rightValue);
  const rPrev = getOperandValue(rule.right, idx - 1, bundle, bbStdMult, rule.rightValue);
  if (lPrev === undefined || rPrev === undefined) return false;

  if (rule.op === 'CROSSES_ABOVE') return lPrev <= rPrev && lNow > rNow;
  if (rule.op === 'CROSSES_BELOW') return lPrev >= rPrev && lNow < rNow;
  return false;
}

function evalRuleGroup(
  rules: CustomConditionRule[],
  logic: 'AND' | 'OR',
  idx: number,
  bundle: EvalSeriesBundle,
  bbStdMult: number
): boolean {
  if (!rules || rules.length === 0) return false;
  if (logic === 'AND') {
    return rules.every((r) => evalSingleRule(r, idx, bundle, bbStdMult));
  }
  return rules.some((r) => evalSingleRule(r, idx, bundle, bbStdMult));
}

export function evaluateCustomSignalAtBar(
  idx: number,
  bundle: EvalSeriesBundle,
  custom: CustomStrategySpec,
  bbStdMult: number,
  allowShort: boolean,
  currentDir: number,
  tradesToday: number
): number {
  const sess = bundle.sessions[idx];
  if (!sess) return 0;

  if (custom.flattenEod && sess.isEndBarOfSession) {
    return 0;
  }

  if (custom.useSessionFilter && sess.minsEt !== null) {
    const startMin = parseTimeToMinutes(custom.sessionStartEt, 9 * 60 + 30);
    const endMin = parseTimeToMinutes(custom.sessionEndEt, 15 * 60 + 45);
    if (sess.minsEt < startMin || sess.minsEt > endMin) {
      return currentDir;
    }
  }

  if (currentDir !== 0 && evalRuleGroup(custom.exitRules, custom.exitLogic, idx, bundle, bbStdMult)) {
    return 0;
  }

  if (currentDir === 0 && tradesToday >= Math.max(1, custom.maxTradesPerDay)) {
    return 0;
  }

  const wantLong = evalRuleGroup(custom.longRules, custom.longLogic, idx, bundle, bbStdMult);
  const wantShort =
    allowShort && evalRuleGroup(custom.shortRules, custom.shortLogic, idx, bundle, bbStdMult);

  if (wantLong && !wantShort) return 1;
  if (wantShort && !wantLong) return -1;
  return currentDir;
}

export function computeOrbSignalAtBar(
  idx: number,
  bar: OHLCVBar,
  sess: SessionBarContext,
  orbCfg: OrbConfig,
  tickSize: number,
  allowShort: boolean,
  currentDir: number,
  tradesToday: number
): number {
  if (orbCfg.flattenEod && sess.isEndBarOfSession) {
    return 0;
  }
  if (!sess.orbLocked || sess.orbHigh === undefined || sess.orbLow === undefined) {
    return currentDir;
  }
  if (sess.minsEt !== null) {
    const orbReadyMin =
      parseTimeToMinutes(orbCfg.sessionStartEt, 9 * 60 + 30) + orbCfg.orbMinutes;
    const endMin = parseTimeToMinutes(orbCfg.sessionEndEt, 15 * 60 + 45);
    // Ensure we are strictly AFTER the opening range candle(s)
    if (sess.minsEt < orbReadyMin || sess.minsEt >= endMin) {
      return currentDir;
    }
  }

  if (currentDir === 0 && tradesToday >= Math.max(1, orbCfg.maxTradesPerDay)) {
    return 0;
  }

  const buffer = (orbCfg.breakoutBufferTicks ?? 1) * tickSize;
  if (currentDir === 0) {
    if (bar.close > sess.orbHigh + buffer) return 1;
    if (allowShort && bar.close < sess.orbLow - buffer) return -1;
    return 0;
  }

  // Flip if opposite ORB boundary breaks while holding (optional protection)
  if (currentDir > 0 && allowShort && bar.close < sess.orbLow - buffer) return -1;
  if (currentDir < 0 && bar.close > sess.orbHigh + buffer) return 1;
  return currentDir;
}

export function runBacktest(
  bars: OHLCVBar[],
  benchmarkBars: OHLCVBar[],
  config: StrategyConfig,
  futuresSpec?: FuturesSpec,
  fxSpec?: ForexSpec
): BacktestResult {
  const n = bars.length;
  const closes = bars.map((b) => b.close);
  const p = config.params;

  const sma20 = calcSMA(closes, 20);
  const fastEma = calcEMA(closes, Math.max(2, p.fastPeriod));
  const slowEma = calcEMA(closes, Math.max(p.fastPeriod + 1, p.slowPeriod));
  const rsiArr = calcRSI(closes, Math.max(2, p.rsiPeriod));
  const atrArr = calcATR(bars, Math.max(2, p.atrPeriod));
  const bbMid = calcSMA(closes, Math.max(5, p.bbPeriod));
  const bbStd = calcRollingStd(closes, Math.max(5, p.bbPeriod));
  const zMid = calcSMA(closes, Math.max(5, p.zWindow));
  const zStd = calcRollingStd(closes, Math.max(5, p.zWindow));
  const sessions = calcSessionIndicators(bars, config.timeframe, config.orbConfig);
  const evalBundle: EvalSeriesBundle = {
    bars,
    sma20,
    fastEma,
    slowEma,
    rsiArr,
    bbMid,
    bbStd,
    sessions,
  };

  // MACD components (12, 26, 9 scaled by fast/slow)
  const macdFast = calcEMA(closes, Math.max(2, p.fastPeriod));
  const macdSlow = calcEMA(closes, Math.max(p.fastPeriod + 2, p.slowPeriod));
  const macdLine = closes.map((_, i) =>
    macdFast[i] !== undefined && macdSlow[i] !== undefined
      ? macdFast[i]! - macdSlow[i]!
      : 0
  );
  const macdSignal = calcEMA(macdLine, 9);

  // Rolling realized vol (20-bar)
  const logRets = closes.map((c, i) =>
    i === 0 ? 0 : Math.log(c / Math.max(1e-6, closes[i - 1]))
  );
  const rollingVol = calcRollingStd(logRets, 20);
  const annualFactor = barsPerYear(config.timeframe);

  const costRate = (config.commissionBps + config.slippageBps) / 10_000;
  const fxSpreadPips = fxSpec ? Math.max(0, config.fxSpreadPips ?? fxSpec.typicalSpreadPips) : 0;
  const fxSwapBpsPerDay = fxSpec ? config.fxSwapBpsPerDay ?? 0 : 0;
  const fxSessionFilter = fxSpec ? config.fxSessionFilter ?? 'ALL' : 'ALL';
  const barsPerDay = config.timeframe === '1D' ? 1 : config.timeframe === '1H' ? 24 : 96;
  const priceDecimals = fxSpec?.decimals ?? 2;
  let totalSpreadCostUsd = 0;
  let totalSwapCostUsd = 0;
  let fxSessionFilteredBars = 0;

  const isInFxSession = (ts: number): boolean => {
    if (fxSessionFilter === 'ALL') return true;
    const h = new Date(ts).getUTCHours();
    if (fxSessionFilter === 'LONDON') return h >= 8 && h < 17;
    if (fxSessionFilter === 'NY') return h >= 13 && h < 22;
    if (fxSessionFilter === 'LDN_NY_OVERLAP') return h >= 13 && h < 17;
    if (fxSessionFilter === 'TOKYO') return h >= 0 && h < 9;
    return true;
  };

  let cash = config.capital;
  let posShares = 0;
  let entryPrice = 0;
  let entryBarIdx = 0;
  let entryDate = '';
  let maxFavExcursion = 0;
  let maxAdvExcursion = 0;
  let stopPrice: number | undefined;
  let takeProfitPrice: number | undefined;
  let curDayTrack = '';
  let tradesToday = 0;

  const trades: TradeRecord[] = [];
  const series: BacktestPoint[] = [];

  let peakEquity = config.capital;
  let benchPeak = config.capital;
  const benchStart = benchmarkBars[0]?.close ?? closes[0];
  let exposureBars = 0;
  const barReturns: number[] = [];
  const benchReturns: number[] = [];

  let maxDd = 0;
  let currentDdDur = 0;
  let maxDdDur = 0;

  const monthlyMap = new Map<string, { startEq: number; endEq: number; year: number; month: number }>();

  for (let i = 0; i < n; i++) {
    const bar = bars[i];
    const sess = sessions[i];
    if (sess.dayKey !== curDayTrack) {
      curDayTrack = sess.dayKey;
      tradesToday = 0;
    }
    const bClose = benchmarkBars[Math.min(i, benchmarkBars.length - 1)]?.close ?? bar.close;
    const atr = atrArr[i] ?? bar.close * 0.015;

    // 0. Overnight FX swap / rollover accrual while holding a position
    if (fxSpec && posShares !== 0 && fxSwapBpsPerDay !== 0) {
      const notional = Math.abs(posShares * bar.close);
      const swapFee = (notional * (fxSwapBpsPerDay / 10_000)) / barsPerDay;
      cash -= swapFee;
      totalSwapCostUsd += swapFee;
    }

    // 1. Check intra-bar Stop Loss / Take Profit if in position
    if (posShares !== 0) {
      const side = posShares > 0 ? 'LONG' : 'SHORT';
      const curMae =
        side === 'LONG'
          ? ((bar.low - entryPrice) / entryPrice) * 100
          : ((entryPrice - bar.high) / entryPrice) * 100;
      const curMfe =
        side === 'LONG'
          ? ((bar.high - entryPrice) / entryPrice) * 100
          : ((entryPrice - bar.low) / entryPrice) * 100;
      maxAdvExcursion = Math.min(maxAdvExcursion, curMae);
      maxFavExcursion = Math.max(maxFavExcursion, curMfe);

      let forcedExitPrice: number | undefined;
      let exitReason: TradeRecord['exitReason'] = 'SIGNAL';

      if (side === 'LONG') {
        if (stopPrice !== undefined && bar.low <= stopPrice) {
          forcedExitPrice = Math.min(bar.open, stopPrice);
          exitReason = 'STOP_LOSS';
        } else if (takeProfitPrice !== undefined && bar.high >= takeProfitPrice) {
          forcedExitPrice = Math.max(bar.open, takeProfitPrice);
          exitReason = 'TAKE_PROFIT';
        }
      } else {
        if (stopPrice !== undefined && bar.high >= stopPrice) {
          forcedExitPrice = Math.max(bar.open, stopPrice);
          exitReason = 'STOP_LOSS';
        } else if (takeProfitPrice !== undefined && bar.low <= takeProfitPrice) {
          forcedExitPrice = Math.min(bar.open, takeProfitPrice);
          exitReason = 'TAKE_PROFIT';
        }
      }

      if (forcedExitPrice !== undefined) {
        if (futuresSpec) {
          const contracts = Math.abs(posShares);
          const fee = (futuresSpec.commissionPerSide + futuresSpec.tickValue * 0.5) * contracts * 2;
          const rawPnl =
            side === 'LONG'
              ? (forcedExitPrice - entryPrice) * futuresSpec.pointValue * contracts
              : (entryPrice - forcedExitPrice) * futuresSpec.pointValue * contracts;
          const pnl = rawPnl - fee;
          cash += pnl;
          trades.push({
            id: trades.length + 1,
            entryDate,
            exitDate: bar.date,
            side,
            entryPrice: Number(entryPrice.toFixed(2)),
            exitPrice: Number(forcedExitPrice.toFixed(2)),
            shares: contracts,
            pnl: Number(pnl.toFixed(2)),
            returnPct: Number(((pnl / Math.max(1, config.capital)) * 100).toFixed(2)),
            barsHeld: Math.max(1, i - entryBarIdx),
            maePct: Number(maxAdvExcursion.toFixed(2)),
            mfePct: Number(maxFavExcursion.toFixed(2)),
            exitReason,
          });
        } else {
          const grossValue = posShares * forcedExitPrice;
          const fxHalfSpreadCost = fxSpec
            ? Math.abs(posShares) * ((fxSpreadPips * fxSpec.pipSize) / Math.max(1e-6, forcedExitPrice)) * forcedExitPrice * 0.5
            : 0;
          const fee = fxSpec ? fxHalfSpreadCost : Math.abs(grossValue) * costRate;
          if (fxSpec) totalSpreadCostUsd += fxHalfSpreadCost;
          cash += grossValue - fee;
          const pnl =
            side === 'LONG'
              ? (forcedExitPrice - entryPrice) * posShares - fee * 2
              : (entryPrice - forcedExitPrice) * Math.abs(posShares) - fee * 2;
          const costBasis = Math.abs(posShares) * entryPrice;
          const dec = fxSpec ? fxSpec.decimals : 2;
          trades.push({
            id: trades.length + 1,
            entryDate,
            exitDate: bar.date,
            side,
            entryPrice: Number(entryPrice.toFixed(dec)),
            exitPrice: Number(forcedExitPrice.toFixed(dec)),
            shares: Math.abs(posShares),
            pnl: Number(pnl.toFixed(2)),
            returnPct: Number(((pnl / Math.max(1, costBasis)) * 100).toFixed(2)),
            barsHeld: Math.max(1, i - entryBarIdx),
            maePct: Number(maxAdvExcursion.toFixed(2)),
            mfePct: Number(maxFavExcursion.toFixed(2)),
            exitReason,
          });
        }
        posShares = 0;
        stopPrice = undefined;
        takeProfitPrice = undefined;
      }
    }

    // 2. Compute Desired Signal (-1, 0, +1)
    let desiredSignal = 0;
    const fE = fastEma[i];
    const sE = slowEma[i];
    const rsi = rsiArr[i];
    const mid = bbMid[i];
    const std = bbStd[i];
    const upper = mid !== undefined && std !== undefined ? mid + p.bbStd * std : undefined;
    const lower = mid !== undefined && std !== undefined ? mid - p.bbStd * std : undefined;

    if (config.strategyType === 'EMA_CROSSOVER') {
      if (fE !== undefined && sE !== undefined) {
        desiredSignal = fE > sE ? 1 : config.allowShort ? -1 : 0;
      }
    } else if (config.strategyType === 'RSI_MEAN_REVERSION') {
      if (rsi !== undefined) {
        if (rsi < p.rsiOversold) desiredSignal = 1;
        else if (rsi > p.rsiOverbought) desiredSignal = config.allowShort ? -1 : 0;
        else desiredSignal = posShares > 0 ? 1 : posShares < 0 ? -1 : 0;
      }
    } else if (config.strategyType === 'BOLLINGER_BREAKOUT') {
      if (upper !== undefined && lower !== undefined && mid !== undefined) {
        if (bar.close > upper) desiredSignal = 1;
        else if (bar.close < lower) desiredSignal = config.allowShort ? -1 : 0;
        else if (posShares > 0 && bar.close < mid) desiredSignal = 0;
        else if (posShares < 0 && bar.close > mid) desiredSignal = 0;
        else desiredSignal = posShares > 0 ? 1 : posShares < 0 ? -1 : 0;
      }
    } else if (config.strategyType === 'MACD_MOMENTUM') {
      const mSig = macdSignal[i];
      if (mSig !== undefined && i >= p.slowPeriod) {
        const hist = macdLine[i] - mSig;
        desiredSignal = hist > 0 ? 1 : config.allowShort ? -1 : 0;
      }
    } else if (config.strategyType === 'ZSCORE_PAIRS_STATARB') {
      const zm = zMid[i];
      const zs = zStd[i];
      if (zm !== undefined && zs !== undefined && zs > 0) {
        const z = (bar.close - zm) / zs;
        if (z < -p.zEntry) desiredSignal = 1;
        else if (z > p.zEntry) desiredSignal = config.allowShort ? -1 : 0;
        else if (Math.abs(z) <= p.zExit) desiredSignal = 0;
        else desiredSignal = posShares > 0 ? 1 : posShares < 0 ? -1 : 0;
      }
    } else if (config.strategyType === 'OPENING_RANGE_BREAKOUT') {
      const orbCfg: OrbConfig = config.orbConfig ?? {
        orbMinutes: 15,
        sessionStartEt: '09:30',
        sessionEndEt: '15:45',
        breakoutBufferTicks: 1,
        stopMode: 'ORB_OPPOSITE',
        targetRMultiple: 2.0,
        maxTradesPerDay: 2,
        flattenEod: true,
      };
      const tickSz = futuresSpec?.tickSize ?? Math.max(0.01, bar.close * 0.0002);
      const curDir = posShares > 0 ? 1 : posShares < 0 ? -1 : 0;
      desiredSignal = computeOrbSignalAtBar(
        i,
        bar,
        sess,
        orbCfg,
        tickSz,
        config.allowShort,
        curDir,
        tradesToday
      );
    } else if (config.strategyType === 'CUSTOM_RULE_BUILDER' && config.customRules) {
      const curDir = posShares > 0 ? 1 : posShares < 0 ? -1 : 0;
      desiredSignal = evaluateCustomSignalAtBar(
        i,
        evalBundle,
        config.customRules,
        p.bbStd,
        config.allowShort,
        curDir,
        tradesToday
      );
    } else if (config.strategyType === 'MULTI_FACTOR_QUANT') {
      if (fE !== undefined && sE !== undefined && rsi !== undefined && zMid[i] !== undefined && zStd[i]) {
        const trendScore = Math.tanh(((fE - sE) / Math.max(1e-6, sE)) * 25);
        const roc = i >= 10 ? (bar.close - closes[i - 10]) / closes[i - 10] : 0;
        const momScore = Math.tanh(roc * 12);
        const z = (bar.close - zMid[i]!) / Math.max(1e-6, zStd[i]!);
        const mrScore = Math.tanh(-z * 0.7);
        const annVol = (rollingVol[i] ?? 0.015) * Math.sqrt(annualFactor);
        const volRegime = annVol < 0.25 ? 0.5 : -0.4;
        const totalW =
          Math.abs(p.trendWeight) +
            Math.abs(p.momentumWeight) +
            Math.abs(p.meanRevWeight) +
            Math.abs(p.volWeight) || 1;
        const alpha =
          (trendScore * p.trendWeight +
            momScore * p.momentumWeight +
            mrScore * p.meanRevWeight +
            volRegime * p.volWeight) /
          totalW;
        if (alpha > 0.14) desiredSignal = 1;
        else if (alpha < -0.14) desiredSignal = config.allowShort ? -1 : 0;
        else desiredSignal = 0;
      }
    }

    // Apply FX session-only entry filter (allow closing existing positions anytime)
    if (fxSpec && fxSessionFilter !== 'ALL' && posShares === 0 && desiredSignal !== 0) {
      if (!isInFxSession(bar.timestamp)) {
        desiredSignal = 0;
        fxSessionFilteredBars++;
      }
    }

    // 3. Execute Rebalance on Signal Change
    const currentSideSignal = posShares > 0 ? 1 : posShares < 0 ? -1 : 0;
    if (desiredSignal !== currentSideSignal && i < n - 1) {
      // Close existing position first
      if (posShares !== 0) {
        const side = posShares > 0 ? 'LONG' : 'SHORT';
        if (futuresSpec) {
          const contracts = Math.abs(posShares);
          const fee = (futuresSpec.commissionPerSide + futuresSpec.tickValue * 0.5) * contracts * 2;
          const rawPnl =
            side === 'LONG'
              ? (bar.close - entryPrice) * futuresSpec.pointValue * contracts
              : (entryPrice - bar.close) * futuresSpec.pointValue * contracts;
          const pnl = rawPnl - fee;
          cash += pnl;
          trades.push({
            id: trades.length + 1,
            entryDate,
            exitDate: bar.date,
            side,
            entryPrice: Number(entryPrice.toFixed(2)),
            exitPrice: Number(bar.close.toFixed(2)),
            shares: contracts,
            pnl: Number(pnl.toFixed(2)),
            returnPct: Number(((pnl / Math.max(1, config.capital)) * 100).toFixed(2)),
            barsHeld: Math.max(1, i - entryBarIdx),
            maePct: Number(maxAdvExcursion.toFixed(2)),
            mfePct: Number(maxFavExcursion.toFixed(2)),
            exitReason: 'SIGNAL',
          });
        } else {
          const grossValue = posShares * bar.close;
          const fxHalfSpreadCost = fxSpec
            ? Math.abs(posShares) * ((fxSpreadPips * fxSpec.pipSize) / Math.max(1e-6, bar.close)) * bar.close * 0.5
            : 0;
          const fee = Math.abs(grossValue) * (fxSpec ? 0 : costRate) + fxHalfSpreadCost;
          if (fxSpec) totalSpreadCostUsd += fxHalfSpreadCost;
          cash += grossValue - fee;
          const pnl =
            side === 'LONG'
              ? (bar.close - entryPrice) * posShares - fee * 2
              : (entryPrice - bar.close) * Math.abs(posShares) - fee * 2;
          const costBasis = Math.abs(posShares) * entryPrice;
          trades.push({
            id: trades.length + 1,
            entryDate,
            exitDate: bar.date,
            side,
            entryPrice: Number(entryPrice.toFixed(priceDecimals)),
            exitPrice: Number(bar.close.toFixed(priceDecimals)),
            shares: Math.abs(posShares),
            pnl: Number(pnl.toFixed(2)),
            returnPct: Number(((pnl / Math.max(1, costBasis)) * 100).toFixed(2)),
            barsHeld: Math.max(1, i - entryBarIdx),
            maePct: Number(maxAdvExcursion.toFixed(2)),
            mfePct: Number(maxFavExcursion.toFixed(2)),
            exitReason: 'SIGNAL',
          });
        }
        posShares = 0;
        stopPrice = undefined;
        takeProfitPrice = undefined;
      }

      // Open new position if desiredSignal != 0
      if (desiredSignal !== 0) {
        const equityNow = cash;
        if (futuresSpec) {
          const baseContracts = Math.max(1, config.futuresContracts ?? 2);
          let contracts = baseContracts;
          if (config.sizingModel === 'ATR_RISK_PARITY') {
            const riskBudget = equityNow * 0.015;
            const stopDollars = Math.max(50, atr * Math.max(0.5, p.stopAtrMult) * futuresSpec.pointValue);
            contracts = Math.max(1, Math.min(20, Math.floor(riskBudget / stopDollars)));
          } else if (config.sizingModel === 'VOL_TARGET') {
            const rVol = Math.max(0.06, (rollingVol[i] ?? 0.012) * Math.sqrt(annualFactor));
            const scale = (config.targetVolPct / 100) / rVol;
            contracts = Math.max(1, Math.min(20, Math.round(baseContracts * scale)));
          }
          posShares = desiredSignal * contracts;
        } else {
          let allocPct = config.positionSizePct / 100;

          if (config.sizingModel === 'VOL_TARGET') {
            const rVol = Math.max(0.05, (rollingVol[i] ?? 0.012) * Math.sqrt(annualFactor));
            allocPct = Math.min(1.0, (config.targetVolPct / 100) / rVol);
          } else if (config.sizingModel === 'ATR_RISK_PARITY') {
            const riskDollars = equityNow * 0.015;
            const stopDist = Math.max(0.01, atr * Math.max(0.5, p.stopAtrMult));
            const targetNotional = (riskDollars / stopDist) * bar.close;
            allocPct = Math.min(1.0, targetNotional / Math.max(1, equityNow));
          } else if (config.sizingModel === 'KELLY_FRACTIONAL') {
            const recent = trades.slice(-20);
            if (recent.length >= 6) {
              const wins = recent.filter((t) => t.pnl > 0);
              const losses = recent.filter((t) => t.pnl <= 0);
              const w = wins.length / recent.length;
              const avgW = wins.reduce((a, b) => a + Math.abs(b.returnPct), 0) / Math.max(1, wins.length);
              const avgL = losses.reduce((a, b) => a + Math.abs(b.returnPct), 0) / Math.max(1, losses.length);
              const ratio = avgL > 0 ? avgW / avgL : 1.5;
              const kelly = Math.max(0.1, Math.min(0.95, (w - (1 - w) / ratio) * 0.5));
              allocPct = kelly;
            } else {
              allocPct = Math.min(0.5, allocPct);
            }
          }

          const notional = equityNow * Math.max(0.05, Math.min(1.0, allocPct));
          const qty = Math.max(1, Math.floor(notional / bar.close));
          const signedQty = desiredSignal * qty;
          const fxHalfSpreadCost = fxSpec
            ? Math.abs(qty) * ((fxSpreadPips * fxSpec.pipSize) / Math.max(1e-6, bar.close)) * bar.close * 0.5
            : 0;
          const fee = Math.abs(signedQty * bar.close) * (fxSpec ? 0 : costRate) + fxHalfSpreadCost;
          if (fxSpec) totalSpreadCostUsd += fxHalfSpreadCost;
          cash -= signedQty * bar.close + fee;
          posShares = signedQty;
        }
        entryPrice = Number(bar.close.toFixed(priceDecimals));
        entryBarIdx = i;
        entryDate = bar.date;
        maxAdvExcursion = 0;
        maxFavExcursion = 0;
        tradesToday++;

        if (
          config.strategyType === 'OPENING_RANGE_BREAKOUT' &&
          config.orbConfig &&
          sess.orbHigh !== undefined &&
          sess.orbLow !== undefined
        ) {
          const orbMid = (sess.orbHigh + sess.orbLow) / 2;
          if (config.orbConfig.stopMode === 'ORB_OPPOSITE') {
            stopPrice = desiredSignal > 0 ? sess.orbLow : sess.orbHigh;
          } else if (config.orbConfig.stopMode === 'ORB_MID') {
            stopPrice = orbMid;
          } else if (p.stopAtrMult > 0) {
            stopPrice =
              desiredSignal > 0 ? bar.close - atr * p.stopAtrMult : bar.close + atr * p.stopAtrMult;
          }
          const riskDist =
            stopPrice !== undefined
              ? Math.max(bar.close * 0.0008, Math.abs(bar.close - stopPrice))
              : atr * Math.max(1, p.stopAtrMult);
          if (config.orbConfig.targetRMultiple > 0) {
            takeProfitPrice =
              desiredSignal > 0
                ? bar.close + riskDist * config.orbConfig.targetRMultiple
                : bar.close - riskDist * config.orbConfig.targetRMultiple;
          }
        } else {
          if (p.stopAtrMult > 0) {
            stopPrice =
              desiredSignal > 0
                ? bar.close - atr * p.stopAtrMult
                : bar.close + atr * p.stopAtrMult;
          }
          if (p.takeProfitAtrMult > 0) {
            takeProfitPrice =
              desiredSignal > 0
                ? bar.close + atr * p.takeProfitAtrMult
                : bar.close - atr * p.takeProfitAtrMult;
          }
        }
      }
    }

    // Force close open position at final bar for clean ledger accounting
    if (i === n - 1 && posShares !== 0) {
      const side = posShares > 0 ? 'LONG' : 'SHORT';
      if (futuresSpec) {
        const contracts = Math.abs(posShares);
        const fee = (futuresSpec.commissionPerSide + futuresSpec.tickValue * 0.5) * contracts * 2;
        const rawPnl =
          side === 'LONG'
            ? (bar.close - entryPrice) * futuresSpec.pointValue * contracts
            : (entryPrice - bar.close) * futuresSpec.pointValue * contracts;
        const pnl = rawPnl - fee;
        cash += pnl;
        trades.push({
          id: trades.length + 1,
          entryDate,
          exitDate: bar.date,
          side,
          entryPrice: Number(entryPrice.toFixed(2)),
          exitPrice: Number(bar.close.toFixed(2)),
          shares: contracts,
          pnl: Number(pnl.toFixed(2)),
          returnPct: Number(((pnl / Math.max(1, config.capital)) * 100).toFixed(2)),
          barsHeld: Math.max(1, i - entryBarIdx),
          maePct: Number(maxAdvExcursion.toFixed(2)),
          mfePct: Number(maxFavExcursion.toFixed(2)),
          exitReason: 'EOD_CLOSE',
        });
      } else {
        const grossValue = posShares * bar.close;
        const fxHalfSpreadCost = fxSpec
          ? Math.abs(posShares) * ((fxSpreadPips * fxSpec.pipSize) / Math.max(1e-6, bar.close)) * bar.close * 0.5
          : 0;
        const fee = fxSpec ? fxHalfSpreadCost : Math.abs(grossValue) * costRate;
        if (fxSpec) totalSpreadCostUsd += fxHalfSpreadCost;
        cash += grossValue - fee;
        const pnl =
          side === 'LONG'
            ? (bar.close - entryPrice) * posShares - fee * 2
            : (entryPrice - bar.close) * Math.abs(posShares) - fee * 2;
        const costBasis = Math.abs(posShares) * entryPrice;
        const dec = fxSpec ? fxSpec.decimals : 2;
        trades.push({
          id: trades.length + 1,
          entryDate,
          exitDate: bar.date,
          side,
          entryPrice: Number(entryPrice.toFixed(dec)),
          exitPrice: Number(bar.close.toFixed(dec)),
          shares: Math.abs(posShares),
          pnl: Number(pnl.toFixed(2)),
          returnPct: Number(((pnl / Math.max(1, costBasis)) * 100).toFixed(2)),
          barsHeld: Math.max(1, i - entryBarIdx),
          maePct: Number(maxAdvExcursion.toFixed(2)),
          mfePct: Number(maxFavExcursion.toFixed(2)),
          exitReason: 'EOD_CLOSE',
        });
      }
      posShares = 0;
    }

    if (posShares !== 0) exposureBars++;

    const equity = futuresSpec
      ? cash +
        (posShares !== 0
          ? (posShares > 0 ? bar.close - entryPrice : entryPrice - bar.close) *
            futuresSpec.pointValue *
            Math.abs(posShares)
          : 0)
      : cash + posShares * bar.close;
    const benchEq = config.capital * (bClose / Math.max(1e-6, benchStart));
    peakEquity = Math.max(peakEquity, equity);
    benchPeak = Math.max(benchPeak, benchEq);

    const ddPct = ((equity - peakEquity) / peakEquity) * 100;
    const bDdPct = ((benchEq - benchPeak) / benchPeak) * 100;

    if (ddPct < 0) {
      currentDdDur++;
      maxDdDur = Math.max(maxDdDur, currentDdDur);
    } else {
      currentDdDur = 0;
    }
    maxDd = Math.min(maxDd, ddPct);

    if (i > 0) {
      const prevEq = series[i - 1].equity;
      const prevBench = series[i - 1].benchmarkEquity;
      barReturns.push((equity - prevEq) / Math.max(1, prevEq));
      benchReturns.push((benchEq - prevBench) / Math.max(1, prevBench));
    }

    // Rolling 30-bar Sharpe
    let rollingSharpe = 0;
    if (barReturns.length >= 30) {
      const slice = barReturns.slice(-30);
      const m = slice.reduce((a, b) => a + b, 0) / slice.length;
      const v = slice.reduce((a, b) => a + (b - m) * (b - m), 0) / slice.length;
      const sd = Math.sqrt(v);
      rollingSharpe = sd > 0 ? Number(((m / sd) * Math.sqrt(annualFactor)).toFixed(2)) : 0;
    }

    // Monthly bucket
    const dObj = new Date(bar.timestamp);
    const yr = dObj.getUTCFullYear();
    const mo = dObj.getUTCMonth() + 1;
    const mKey = `${yr}-${mo}`;
    const existingM = monthlyMap.get(mKey);
    if (!existingM) {
      monthlyMap.set(mKey, { startEq: i > 0 ? series[i - 1].equity : config.capital, endEq: equity, year: yr, month: mo });
    } else {
      existingM.endEq = equity;
    }

    series.push({
      date: bar.date,
      timestamp: bar.timestamp,
      close: bar.close,
      equity: Number(equity.toFixed(2)),
      benchmarkEquity: Number(benchEq.toFixed(2)),
      drawdownPct: Number(ddPct.toFixed(2)),
      benchmarkDrawdownPct: Number(bDdPct.toFixed(2)),
      rollingSharpe,
      signal: desiredSignal,
      positionShares: posShares,
      fastIndicator: fE !== undefined ? Number(fE.toFixed(2)) : undefined,
      slowIndicator: sE !== undefined ? Number(sE.toFixed(2)) : undefined,
      upperBand: upper !== undefined ? Number(upper.toFixed(2)) : undefined,
      lowerBand: lower !== undefined ? Number(lower.toFixed(2)) : undefined,
      rsi: rsi !== undefined ? Number(rsi.toFixed(2)) : undefined,
      orbHigh: sess.orbHigh !== undefined ? Number(sess.orbHigh.toFixed(2)) : undefined,
      orbLow: sess.orbLow !== undefined ? Number(sess.orbLow.toFixed(2)) : undefined,
    });
  }

  // Portfolio metrics computation
  const finalEquity = series[series.length - 1]?.equity ?? config.capital;
  const benchFinal = series[series.length - 1]?.benchmarkEquity ?? config.capital;
  const totalReturnPct = ((finalEquity - config.capital) / config.capital) * 100;
  const benchmarkReturnPct = ((benchFinal - config.capital) / config.capital) * 100;

  const years = Math.max(0.1, n / annualFactor);
  const cagrPct = (Math.pow(Math.max(0.01, finalEquity / config.capital), 1 / years) - 1) * 100;

  const meanRet = barReturns.reduce((a, b) => a + b, 0) / Math.max(1, barReturns.length);
  const varRet =
    barReturns.reduce((a, b) => a + Math.pow(b - meanRet, 2), 0) /
    Math.max(1, barReturns.length);
  const stdRet = Math.sqrt(varRet);
  const annualVolPct = stdRet * Math.sqrt(annualFactor) * 100;
  const sharpeRatio = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(annualFactor) : 0;

  const downRets = barReturns.filter((r) => r < 0);
  const downVar =
    downRets.reduce((a, b) => a + b * b, 0) / Math.max(1, barReturns.length);
  const downStd = Math.sqrt(downVar);
  const sortinoRatio = downStd > 0 ? (meanRet / downStd) * Math.sqrt(annualFactor) : 0;
  const calmarRatio = maxDd < 0 ? cagrPct / Math.abs(maxDd) : 0;

  // VaR 95% & CVaR 95%
  const sortedRets = [...barReturns].sort((a, b) => a - b);
  const varIdx = Math.max(0, Math.floor(sortedRets.length * 0.05));
  const var95Pct = (sortedRets[varIdx] ?? 0) * 100;
  const tailSlice = sortedRets.slice(0, Math.max(1, varIdx + 1));
  const cvar95Pct =
    (tailSlice.reduce((a, b) => a + b, 0) / Math.max(1, tailSlice.length)) * 100;

  // Beta, Alpha, Information Ratio
  const meanBench = benchReturns.reduce((a, b) => a + b, 0) / Math.max(1, benchReturns.length);
  let cov = 0;
  let bVar = 0;
  let activeDiffSq = 0;
  for (let i = 0; i < barReturns.length; i++) {
    cov += (barReturns[i] - meanRet) * (benchReturns[i] - meanBench);
    bVar += Math.pow(benchReturns[i] - meanBench, 2);
    activeDiffSq += Math.pow(barReturns[i] - benchReturns[i], 2);
  }
  const beta = bVar > 0 ? cov / bVar : 1;
  const alphaPct = (meanRet - beta * meanBench) * annualFactor * 100;
  const trackingErr = Math.sqrt(activeDiffSq / Math.max(1, barReturns.length)) * Math.sqrt(annualFactor);
  const informationRatio =
    trackingErr > 0 ? ((meanRet - meanBench) * annualFactor) / trackingErr : 0;

  // Trade statistics
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const winRatePct = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
  const grossWin = wins.reduce((a, b) => a + b.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b.pnl, 0));
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
  const expectancy =
    trades.length > 0 ? trades.reduce((a, b) => a + b.pnl, 0) / trades.length : 0;
  const avgWinPct =
    wins.length > 0 ? wins.reduce((a, b) => a + b.returnPct, 0) / wins.length : 0;
  const avgLossPct =
    losses.length > 0 ? losses.reduce((a, b) => a + b.returnPct, 0) / losses.length : 0;

  const metrics: BacktestMetrics = {
    totalReturnPct: Number(totalReturnPct.toFixed(2)),
    benchmarkReturnPct: Number(benchmarkReturnPct.toFixed(2)),
    cagrPct: Number(cagrPct.toFixed(2)),
    annualVolPct: Number(annualVolPct.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(2)),
    sortinoRatio: Number(sortinoRatio.toFixed(2)),
    calmarRatio: Number(calmarRatio.toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    maxDrawdownDurationBars: maxDdDur,
    winRatePct: Number(winRatePct.toFixed(1)),
    profitFactor: Number(profitFactor.toFixed(2)),
    expectancy: Number(expectancy.toFixed(2)),
    avgWinPct: Number(avgWinPct.toFixed(2)),
    avgLossPct: Number(avgLossPct.toFixed(2)),
    totalTrades: trades.length,
    exposurePct: Number(((exposureBars / Math.max(1, n)) * 100).toFixed(1)),
    var95Pct: Number(var95Pct.toFixed(2)),
    cvar95Pct: Number(cvar95Pct.toFixed(2)),
    alphaPct: Number(alphaPct.toFixed(2)),
    beta: Number(beta.toFixed(2)),
    informationRatio: Number(informationRatio.toFixed(2)),
    finalEquity: Number(finalEquity.toFixed(2)),
    totalSpreadCostUsd: fxSpec ? Number(totalSpreadCostUsd.toFixed(2)) : undefined,
    totalSwapCostUsd: fxSpec ? Number(totalSwapCostUsd.toFixed(2)) : undefined,
    fxSessionFilteredBars: fxSpec ? fxSessionFilteredBars : undefined,
  };

  const monthlyReturns: MonthlyReturn[] = Array.from(monthlyMap.values()).map((m) => ({
    year: m.year,
    month: m.month,
    returnPct: Number((((m.endEq - m.startEq) / Math.max(1, m.startEq)) * 100).toFixed(2)),
  }));

  // Build return distribution histogram (-5% to +5%)
  const bucketEdges = [-5, -3.5, -2.5, -1.5, -0.75, 0, 0.75, 1.5, 2.5, 3.5, 5];
  const returnHistogram = bucketEdges.slice(0, -1).map((edge, idx) => {
    const nextEdge = bucketEdges[idx + 1];
    const count = barReturns.filter((r) => {
      const pct = r * 100;
      if (idx === 0) return pct < nextEdge;
      if (idx === bucketEdges.length - 2) return pct >= edge;
      return pct >= edge && pct < nextEdge;
    }).length;
    return {
      bucket: `${edge >= 0 ? '+' : ''}${edge.toFixed(1)}%`,
      count,
      isPositive: edge >= 0,
    };
  });

  return {
    id: `BT-${Date.now().toString(36).toUpperCase()}`,
    runAt: Date.now(),
    config,
    bars,
    series,
    trades,
    metrics,
    monthlyReturns,
    returnHistogram,
  };
}

export function runParameterSweep(
  bars: OHLCVBar[],
  benchmarkBars: OHLCVBar[],
  baseConfig: StrategyConfig,
  paramAKey: keyof StrategyConfig['params'],
  paramAValues: number[],
  paramBKey: keyof StrategyConfig['params'],
  paramBValues: number[],
  futuresSpec?: FuturesSpec,
  fxSpec?: ForexSpec
): OptimizationPoint[] {
  const results: OptimizationPoint[] = [];
  for (const aVal of paramAValues) {
    for (const bVal of paramBValues) {
      const cfg: StrategyConfig = {
        ...baseConfig,
        params: {
          ...baseConfig.params,
          [paramAKey]: aVal,
          [paramBKey]: bVal,
        },
      };
      const bt = runBacktest(bars, benchmarkBars, cfg, futuresSpec, fxSpec);
      results.push({
        paramA: aVal,
        paramB: bVal,
        sharpe: bt.metrics.sharpeRatio,
        totalReturnPct: bt.metrics.totalReturnPct,
        maxDrawdownPct: bt.metrics.maxDrawdownPct,
        winRatePct: bt.metrics.winRatePct,
        trades: bt.metrics.totalTrades,
      });
    }
  }
  return results;
}

export function runWalkForwardOptimization(
  bars: OHLCVBar[],
  benchmarkBars: OHLCVBar[],
  baseConfig: StrategyConfig,
  futuresSpec?: FuturesSpec,
  foldsCount = 4,
  fxSpec?: ForexSpec
): WalkForwardResult {
  const n = bars.length;
  const folds: WalkForwardFold[] = [];
  const fastCandidates = [6, 9, 12, 16];
  const slowCandidates = [20, 28, 36, 48];

  const minSlice = Math.max(40, Math.floor(n / (foldsCount + 1)));
  let cumOosGrowth = 1.0;

  for (let f = 0; f < foldsCount; f++) {
    const trainEnd = Math.min(n - 20, minSlice * (f + 1) + Math.floor(minSlice * 0.4));
    const testEnd = f === foldsCount - 1 ? n : Math.min(n, trainEnd + minSlice);
    if (trainEnd < 35 || testEnd - trainEnd < 12) continue;

    const isBars = bars.slice(0, trainEnd);
    const isBench = benchmarkBars.slice(0, trainEnd);
    const oosBars = bars.slice(trainEnd, testEnd);
    const oosBench = benchmarkBars.slice(trainEnd, testEnd);

    let bestFast = baseConfig.params.fastPeriod;
    let bestSlow = baseConfig.params.slowPeriod;
    let bestIsSharpe = -999;
    let bestIsRet = 0;

    for (const fP of fastCandidates) {
      for (const sP of slowCandidates) {
        if (fP >= sP) continue;
        const candidateCfg: StrategyConfig = {
          ...baseConfig,
          params: { ...baseConfig.params, fastPeriod: fP, slowPeriod: sP },
        };
        const isRes = runBacktest(isBars, isBench.length > 0 ? isBench : isBars, candidateCfg, futuresSpec, fxSpec);
        if (isRes.metrics.sharpeRatio > bestIsSharpe) {
          bestIsSharpe = isRes.metrics.sharpeRatio;
          bestIsRet = isRes.metrics.totalReturnPct;
          bestFast = fP;
          bestSlow = sP;
        }
      }
    }

    const oosCfg: StrategyConfig = {
      ...baseConfig,
      params: { ...baseConfig.params, fastPeriod: bestFast, slowPeriod: bestSlow },
    };
    const oosRes = runBacktest(oosBars, oosBench.length > 0 ? oosBench : oosBars, oosCfg, futuresSpec, fxSpec);
    cumOosGrowth *= 1 + oosRes.metrics.totalReturnPct / 100;

    folds.push({
      fold: folds.length + 1,
      trainRange: `${isBars[0].date.slice(0, 10)} → ${isBars[isBars.length - 1].date.slice(0, 10)}`,
      testRange: `${oosBars[0].date.slice(0, 10)} → ${oosBars[oosBars.length - 1].date.slice(0, 10)}`,
      bestFast,
      bestSlow,
      inSampleSharpe: Number(bestIsSharpe.toFixed(2)),
      outSampleSharpe: oosRes.metrics.sharpeRatio,
      inSampleReturnPct: Number(bestIsRet.toFixed(2)),
      outSampleReturnPct: oosRes.metrics.totalReturnPct,
      outSampleTrades: oosRes.metrics.totalTrades,
      outSampleMaxDdPct: oosRes.metrics.maxDrawdownPct,
    });
  }

  const avgInSampleSharpe =
    folds.length > 0
      ? Number((folds.reduce((a, b) => a + b.inSampleSharpe, 0) / folds.length).toFixed(2))
      : 0;
  const avgOutSampleSharpe =
    folds.length > 0
      ? Number((folds.reduce((a, b) => a + b.outSampleSharpe, 0) / folds.length).toFixed(2))
      : 0;
  const oosStabilityRatio =
    avgInSampleSharpe > 0.05
      ? Number((avgOutSampleSharpe / avgInSampleSharpe).toFixed(2))
      : avgOutSampleSharpe >= 0
      ? 1.0
      : 0;

  const slippageLevels = [0, 1, 2.5, 5, 10];
  const slippageStress = slippageLevels.map((bps) => {
    const res = runBacktest(
      bars,
      benchmarkBars.length > 0 ? benchmarkBars : bars,
      { ...baseConfig, slippageBps: bps },
      futuresSpec,
      fxSpec
    );
    return {
      slippageBps: bps,
      returnPct: res.metrics.totalReturnPct,
      sharpe: res.metrics.sharpeRatio,
      profitFactor: res.metrics.profitFactor,
    };
  });

  return {
    folds,
    avgInSampleSharpe,
    avgOutSampleSharpe,
    oosStabilityRatio,
    combinedOosReturnPct: Number(((cumOosGrowth - 1) * 100).toFixed(2)),
    slippageStress,
  };
}

export function generateAlgoCode(config: StrategyConfig): string {
  const extraSpec =
    config.strategyType === 'OPENING_RANGE_BREAKOUT' && config.orbConfig
      ? `  orbConfig: ${JSON.stringify(config.orbConfig, null, 4)},`
      : config.strategyType === 'CUSTOM_RULE_BUILDER' && config.customRules
      ? `  customRules: ${JSON.stringify(config.customRules, null, 4)},`
      : `  params: ${JSON.stringify(config.params, null, 4)},`;

  return `// IRIDIUM663 Quant Lab - Production Execution Algo Module
// Target Broker Adapters: Alpaca Markets (REST/WS) & Interactive Brokers (Client Portal)
import type { OHLCVBar, IBrokerAdapter } from '@iridium663/runtime';

export const ALGO_SPEC = {
  id: '${config.id}',
  name: '${config.name}',
  symbol: '${config.symbol}',
  timeframe: '${config.timeframe}',
  strategyType: '${config.strategyType}',
  sizingModel: '${config.sizingModel}',
  allowShort: ${config.allowShort},
${extraSpec}
} as const;

export async function onMarketBar(
  bars: OHLCVBar[],
  broker: IBrokerAdapter
): Promise<{ signal: -1 | 0 | 1; targetQty: number }> {
  const close = bars[bars.length - 1].close;
  const signal = computeSignal(bars, ALGO_SPEC);

  const account = await broker.getAccountSummary();
  const riskNotional = account.equity * (${config.positionSizePct} / 100);
  const targetQty = signal === 0 ? 0 : Math.floor(riskNotional / close);

  const currentPos = await broker.getPosition('${config.symbol}');
  const currentQty = currentPos?.signedQty ?? 0;

  if (signal * targetQty !== currentQty) {
    const delta = signal * targetQty - currentQty;
    if (delta !== 0) {
      await broker.submitOrder({
        symbol: '${config.symbol}',
        side: delta > 0 ? 'BUY' : 'SELL',
        qty: Math.abs(delta),
        orderType: 'MARKET',
        algoId: ALGO_SPEC.id,
      });
    }
  }
  return { signal, targetQty };
}`;
}
