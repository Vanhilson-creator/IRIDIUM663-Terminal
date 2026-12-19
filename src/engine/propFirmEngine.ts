import type {
  EconomicEvent,
  FuturesSpec,
  OHLCVBar,
  OrbConfig,
  PropBacktestPoint,
  PropBacktestResult,
  PropDailySummary,
  PropFirmRules,
  PropMonteCarloStats,
  StrategyConfig,
  TradeRecord,
} from '../types/quant';
import {
  calcATR,
  calcEMA,
  calcRollingStd,
  calcRSI,
  calcSessionIndicators,
  calcSMA,
  computeOrbSignalAtBar,
  evaluateCustomSignalAtBar,
  type EvalSeriesBundle,
  type SessionBarContext,
} from './quantEngine';

export const PROP_FIRM_PRESETS: PropFirmRules[] = [
  {
    id: 'APEX-50K',
    firmName: 'Apex Trader Funding',
    accountLabel: '50K Full Evaluation',
    accountSize: 50_000,
    profitTarget: 3_000,
    maxTrailingDrawdown: 2_500,
    drawdownMode: 'INTRADAY_TRAILING',
    dailyLossLimit: 0,
    maxContractsMini: 10,
    maxContractsMicro: 100,
    consistencyRulePct: 30,
    minTradingDays: 7,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
  {
    id: 'TOPSTEP-50K',
    firmName: 'Topstep',
    accountLabel: '50K Trading Combine',
    accountSize: 50_000,
    profitTarget: 3_000,
    maxTrailingDrawdown: 2_000,
    drawdownMode: 'EOD_TRAILING',
    dailyLossLimit: 1_000,
    maxContractsMini: 5,
    maxContractsMicro: 50,
    consistencyRulePct: 50,
    minTradingDays: 5,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
  {
    id: 'TOPSTEP-150K',
    firmName: 'Topstep',
    accountLabel: '150K Trading Combine',
    accountSize: 150_000,
    profitTarget: 9_000,
    maxTrailingDrawdown: 4_500,
    drawdownMode: 'EOD_TRAILING',
    dailyLossLimit: 3_000,
    maxContractsMini: 15,
    maxContractsMicro: 150,
    consistencyRulePct: 50,
    minTradingDays: 5,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
  {
    id: 'TPT-50K',
    firmName: 'TakeProfitTrader',
    accountLabel: '50K PRO Evaluation',
    accountSize: 50_000,
    profitTarget: 3_000,
    maxTrailingDrawdown: 2_000,
    drawdownMode: 'EOD_TRAILING',
    dailyLossLimit: 0,
    maxContractsMini: 6,
    maxContractsMicro: 60,
    consistencyRulePct: 50,
    minTradingDays: 5,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
  {
    id: 'MFF-50K',
    firmName: 'MyFundedFutures',
    accountLabel: '50K Expert Plan',
    accountSize: 50_000,
    profitTarget: 3_000,
    maxTrailingDrawdown: 2_000,
    drawdownMode: 'EOD_TRAILING',
    dailyLossLimit: 1_100,
    maxContractsMini: 5,
    maxContractsMicro: 50,
    consistencyRulePct: 40,
    minTradingDays: 5,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
  {
    id: 'FUNDEDNEXT-50K',
    firmName: 'FundedNext Futures',
    accountLabel: '50K Rapid Challenge',
    accountSize: 50_000,
    profitTarget: 3_000,
    maxTrailingDrawdown: 2_000,
    drawdownMode: 'EOD_TRAILING',
    dailyLossLimit: 1_000,
    maxContractsMini: 5,
    maxContractsMicro: 50,
    consistencyRulePct: 40,
    minTradingDays: 3,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
  {
    id: 'FUNDEDNEXT-100K',
    firmName: 'FundedNext Futures',
    accountLabel: '100K Legacy Challenge',
    accountSize: 100_000,
    profitTarget: 6_000,
    maxTrailingDrawdown: 3_000,
    drawdownMode: 'EOD_TRAILING',
    dailyLossLimit: 2_000,
    maxContractsMini: 10,
    maxContractsMicro: 100,
    consistencyRulePct: 40,
    minTradingDays: 5,
    flattenEod: true,
    lockAtStartingBalance: true,
  },
];

function computeSignalAtBar(
  i: number,
  bars: OHLCVBar[],
  closes: number[],
  config: StrategyConfig,
  currentDir: number,
  indicators: {
    fastEma: (number | undefined)[];
    slowEma: (number | undefined)[];
    rsiArr: (number | undefined)[];
    bbMid: (number | undefined)[];
    bbStd: (number | undefined)[];
    zMid: (number | undefined)[];
    zStd: (number | undefined)[];
    macdLine: number[];
    macdSignal: (number | undefined)[];
    rollingVol: (number | undefined)[];
    evalBundle: EvalSeriesBundle;
    sessions: SessionBarContext[];
  },
  tickSize: number,
  tradesToday: number
): number {
  const p = config.params;
  const bar = bars[i];
  const fE = indicators.fastEma[i];
  const sE = indicators.slowEma[i];
  const rsi = indicators.rsiArr[i];
  const mid = indicators.bbMid[i];
  const std = indicators.bbStd[i];

  if (config.strategyType === 'OPENING_RANGE_BREAKOUT') {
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
    return computeOrbSignalAtBar(
      i,
      bar,
      indicators.sessions[i],
      orbCfg,
      tickSize,
      config.allowShort,
      currentDir,
      tradesToday
    );
  }
  if (config.strategyType === 'CUSTOM_RULE_BUILDER' && config.customRules) {
    return evaluateCustomSignalAtBar(
      i,
      indicators.evalBundle,
      config.customRules,
      p.bbStd,
      config.allowShort,
      currentDir,
      tradesToday
    );
  }

  if (config.strategyType === 'EMA_CROSSOVER') {
    if (fE !== undefined && sE !== undefined) {
      return fE > sE ? 1 : config.allowShort ? -1 : 0;
    }
  } else if (config.strategyType === 'RSI_MEAN_REVERSION') {
    if (rsi !== undefined) {
      if (rsi < p.rsiOversold) return 1;
      if (rsi > p.rsiOverbought) return config.allowShort ? -1 : 0;
      return currentDir;
    }
  } else if (config.strategyType === 'BOLLINGER_BREAKOUT') {
    if (mid !== undefined && std !== undefined) {
      const upper = mid + p.bbStd * std;
      const lower = mid - p.bbStd * std;
      if (bar.close > upper) return 1;
      if (bar.close < lower) return config.allowShort ? -1 : 0;
      if (currentDir > 0 && bar.close < mid) return 0;
      if (currentDir < 0 && bar.close > mid) return 0;
      return currentDir;
    }
  } else if (config.strategyType === 'MACD_MOMENTUM') {
    const mSig = indicators.macdSignal[i];
    if (mSig !== undefined && i >= p.slowPeriod) {
      return indicators.macdLine[i] - mSig > 0 ? 1 : config.allowShort ? -1 : 0;
    }
  } else if (config.strategyType === 'ZSCORE_PAIRS_STATARB') {
    const zm = indicators.zMid[i];
    const zs = indicators.zStd[i];
    if (zm !== undefined && zs !== undefined && zs > 0) {
      const z = (bar.close - zm) / zs;
      if (z < -p.zEntry) return 1;
      if (z > p.zEntry) return config.allowShort ? -1 : 0;
      if (Math.abs(z) <= p.zExit) return 0;
      return currentDir;
    }
  } else if (config.strategyType === 'MULTI_FACTOR_QUANT') {
    if (fE !== undefined && sE !== undefined && rsi !== undefined && indicators.zMid[i] !== undefined && indicators.zStd[i]) {
      const trendScore = Math.tanh(((fE - sE) / Math.max(1e-6, sE)) * 25);
      const roc = i >= 10 ? (bar.close - closes[i - 10]) / closes[i - 10] : 0;
      const momScore = Math.tanh(roc * 12);
      const z = (bar.close - indicators.zMid[i]!) / Math.max(1e-6, indicators.zStd[i]!);
      const mrScore = Math.tanh(-z * 0.7);
      const annVol = (indicators.rollingVol[i] ?? 0.015) * Math.sqrt(252);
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
      if (alpha > 0.14) return 1;
      if (alpha < -0.14) return config.allowShort ? -1 : 0;
    }
  }
  return 0;
}

function isTier1BlackoutBar(
  bar: OHLCVBar,
  sess: SessionBarContext,
  blackoutMinutes: number,
  events?: EconomicEvent[]
): boolean {
  // Check exact calendar events first
  if (events && events.length > 0) {
    const windowMs = Math.max(5, blackoutMinutes) * 60_000;
    for (const ev of events) {
      if (ev.impact === 'TIER_1' && Math.abs(bar.timestamp - ev.timestamp) <= windowMs) {
        return true;
      }
    }
  }

  // Deterministic historical Tier-1 schedule proxy (FOMC 14:00 ET / Macro 08:30-09:45 ET on 1st Friday or mid-month Wed)
  const d = new Date(bar.timestamp);
  const dow = d.getUTCDay();
  const dom = d.getUTCDate();
  const isNfpMorning = dow === 5 && dom <= 7;
  const isFomcAfternoon = dow === 3 && dom >= 12 && dom <= 20;

  if (sess.minsEt !== null) {
    if (isFomcAfternoon && Math.abs(sess.minsEt - 14 * 60) <= Math.max(15, blackoutMinutes)) {
      return true;
    }
    if (isNfpMorning && sess.minsEt <= 9 * 60 + 45) {
      return true;
    }
  } else if (isFomcAfternoon || isNfpMorning) {
    return true;
  }
  return false;
}

function runMonteCarloProp(
  trades: TradeRecord[],
  rules: PropFirmRules,
  simulations = 250
): PropMonteCarloStats {
  if (trades.length < 3) {
    return {
      simulations,
      passProbabilityPct: 0,
      blowUpProbabilityPct: 0,
      timeoutProbabilityPct: 100,
      medianDaysToPass: 0,
      avgEndingBalance: rules.accountSize,
    };
  }

  let passes = 0;
  let blows = 0;
  let timeouts = 0;
  const passDays: number[] = [];
  let sumEnd = 0;

  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let s = 0; s < simulations; s++) {
    let eq = rules.accountSize;
    let hwm = rules.accountSize;
    let floor = rules.accountSize - rules.maxTrailingDrawdown;
    const targetEq = rules.accountSize + rules.profitTarget;
    let status: 'PASS' | 'BLOW' | 'TIME' = 'TIME';
    let tradesTaken = 0;

    // Simulate up to 120 trades (~60 trading days)
    for (let step = 0; step < 120; step++) {
      const sample = trades[Math.floor(rand() * trades.length)];
      tradesTaken++;
      // If intraday trailing, intra-trade excursion can push HWM or breach floor
      if (rules.drawdownMode === 'INTRADAY_TRAILING' && sample.pnl > 0) {
        const peakBump = sample.pnl * 1.15;
        const intraEq = eq + peakBump;
        if (intraEq > hwm) {
          hwm = intraEq;
          const nextFloor = hwm - rules.maxTrailingDrawdown;
          floor = rules.lockAtStartingBalance
            ? Math.min(rules.accountSize + 100, Math.max(floor, nextFloor))
            : Math.max(floor, nextFloor);
        }
      }

      eq += sample.pnl;
      if (eq <= floor) {
        status = 'BLOW';
        break;
      }
      if (eq > hwm) {
        hwm = eq;
        if (rules.drawdownMode !== 'STATIC') {
          const nextFloor = hwm - rules.maxTrailingDrawdown;
          floor = rules.lockAtStartingBalance
            ? Math.min(rules.accountSize + 100, Math.max(floor, nextFloor))
            : Math.max(floor, nextFloor);
        }
      }
      if (eq >= targetEq && Math.ceil(tradesTaken / 2) >= rules.minTradingDays) {
        status = 'PASS';
        passDays.push(Math.ceil(tradesTaken / 2));
        break;
      }
    }

    if (status === 'PASS') passes++;
    else if (status === 'BLOW') blows++;
    else timeouts++;
    sumEnd += eq;
  }

  passDays.sort((a, b) => a - b);
  return {
    simulations,
    passProbabilityPct: Number(((passes / simulations) * 100).toFixed(1)),
    blowUpProbabilityPct: Number(((blows / simulations) * 100).toFixed(1)),
    timeoutProbabilityPct: Number(((timeouts / simulations) * 100).toFixed(1)),
    medianDaysToPass: passDays.length > 0 ? passDays[Math.floor(passDays.length / 2)] : 0,
    avgEndingBalance: Number((sumEnd / simulations).toFixed(0)),
  };
}

export function runPropFirmBacktest(
  bars: OHLCVBar[],
  config: StrategyConfig,
  rules: PropFirmRules,
  futuresSpec?: FuturesSpec,
  requestedContracts = 1,
  economicEvents?: EconomicEvent[]
): PropBacktestResult {
  const n = bars.length;
  const closes = bars.map((b) => b.close);
  const p = config.params;

  const isMicro =
    config.symbol === 'MES' ||
    config.symbol === 'MNQ' ||
    config.symbol === 'M2K' ||
    config.symbol === 'MGC';
  const maxAllowed = futuresSpec
    ? isMicro
      ? rules.maxContractsMicro
      : rules.maxContractsMini
    : 1000;
  const contracts = Math.max(1, Math.min(maxAllowed, requestedContracts));
  const pointMult = futuresSpec?.pointValue ?? 1;
  const tickVal = futuresSpec?.tickValue ?? 0.01;
  const commPerSide = futuresSpec?.commissionPerSide ?? 1.5;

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
  const macdFast = calcEMA(closes, Math.max(2, p.fastPeriod));
  const macdSlow = calcEMA(closes, Math.max(p.fastPeriod + 2, p.slowPeriod));
  const macdLine = closes.map((_, i) =>
    macdFast[i] !== undefined && macdSlow[i] !== undefined ? macdFast[i]! - macdSlow[i]! : 0
  );
  const macdSignal = calcEMA(macdLine, 9);
  const logRets = closes.map((c, i) => (i === 0 ? 0 : Math.log(c / Math.max(1e-6, closes[i - 1]))));
  const rollingVol = calcRollingStd(logRets, 20);

  let realizedBalance = rules.accountSize;
  let highWaterMark = rules.accountSize;
  let drawdownFloor = rules.accountSize - rules.maxTrailingDrawdown;
  const targetBalance = rules.accountSize + rules.profitTarget;

  let posContracts = 0; // signed
  let entryPrice = 0;
  let entryBarIdx = 0;
  let entryDate = '';
  let stopPrice: number | undefined;
  let takeProfitPrice: number | undefined;
  let maePct = 0;
  let mfePct = 0;

  let currentDay = '';
  let dayStartBalance = rules.accountSize;
  let dayTradesCount = 0;
  let dayLockedOut = false;
  let dailyLimitHits = 0;
  let newsBlockedBars = 0;

  const trades: TradeRecord[] = [];
  const series: PropBacktestPoint[] = [];
  const dailySummaries: PropDailySummary[] = [];

  let closestCushion = rules.maxTrailingDrawdown;
  let maxDdUsd = 0;
  let blownReason: string | null = null;
  let outcomeDay = 0;

  const indicators = {
    fastEma,
    slowEma,
    rsiArr,
    bbMid,
    bbStd,
    zMid,
    zStd,
    macdLine,
    macdSignal,
    rollingVol,
    evalBundle,
    sessions,
  };

  const closeTrade = (
    exitPrice: number,
    barIdx: number,
    barDate: string,
    reason: TradeRecord['exitReason']
  ) => {
    if (posContracts === 0) return;
    const side = posContracts > 0 ? 'LONG' : 'SHORT';
    const qty = Math.abs(posContracts);
    const qtyOrShares = futuresSpec ? qty : Math.max(1, Math.floor((rules.accountSize * 0.25) / entryPrice));
    const mult = futuresSpec ? pointMult : 1;
    const fees = futuresSpec
      ? commPerSide * qty * 2 + tickVal * qty // 1 tick slippage
      : qtyOrShares * exitPrice * ((config.commissionBps + config.slippageBps) / 10_000) * 2;
    const rawPnl =
      side === 'LONG'
        ? (exitPrice - entryPrice) * mult * (futuresSpec ? qty : qtyOrShares)
        : (entryPrice - exitPrice) * mult * (futuresSpec ? qty : qtyOrShares);
    const netPnl = Number((rawPnl - fees).toFixed(2));
    realizedBalance = Number((realizedBalance + netPnl).toFixed(2));
    dayTradesCount++;

    trades.push({
      id: trades.length + 1,
      entryDate,
      exitDate: barDate,
      side,
      entryPrice: Number(entryPrice.toFixed(2)),
      exitPrice: Number(exitPrice.toFixed(2)),
      shares: futuresSpec ? qty : qtyOrShares,
      pnl: netPnl,
      returnPct: Number(((netPnl / rules.accountSize) * 100).toFixed(2)),
      barsHeld: Math.max(1, barIdx - entryBarIdx),
      maePct: Number(maePct.toFixed(2)),
      mfePct: Number(mfePct.toFixed(2)),
      exitReason: reason,
    });

    posContracts = 0;
    stopPrice = undefined;
    takeProfitPrice = undefined;
  };

  for (let i = 0; i < n; i++) {
    const bar = bars[i];
    const dayKey = bar.date.slice(0, 10);
    const atr = atrArr[i] ?? bar.close * 0.01;

    // Detect New Trading Day
    if (dayKey !== currentDay) {
      if (currentDay !== '') {
        // Close day summary
        if (rules.flattenEod && posContracts !== 0) {
          closeTrade(bars[i - 1].close, i - 1, bars[i - 1].date, 'EOD_CLOSE');
        }
        const dayPnl = Number((realizedBalance - dayStartBalance).toFixed(2));
        dailySummaries.push({
          day: currentDay,
          pnl: dayPnl,
          tradesCount: dayTradesCount,
          endEquity: realizedBalance,
          hitDailyLimit: dayLockedOut,
        });

        // Update EOD Trailing Drawdown Floor
        if (rules.drawdownMode === 'EOD_TRAILING' && realizedBalance > highWaterMark) {
          highWaterMark = realizedBalance;
          const candidate = highWaterMark - rules.maxTrailingDrawdown;
          drawdownFloor = rules.lockAtStartingBalance
            ? Math.min(rules.accountSize + 100, Math.max(drawdownFloor, candidate))
            : Math.max(drawdownFloor, candidate);
        }
      }
      currentDay = dayKey;
      dayStartBalance = realizedBalance;
      dayTradesCount = 0;
      dayLockedOut = false;
    }

    // Open position unrealized excursion & intraday checks
    if (posContracts !== 0) {
      const side = posContracts > 0 ? 'LONG' : 'SHORT';
      const qty = Math.abs(posContracts);
      const qtyOrShares = futuresSpec ? qty : Math.max(1, Math.floor((rules.accountSize * 0.25) / entryPrice));
      const mult = futuresSpec ? pointMult : 1;

      const curMae =
        side === 'LONG'
          ? ((bar.low - entryPrice) / entryPrice) * 100
          : ((entryPrice - bar.high) / entryPrice) * 100;
      const curMfe =
        side === 'LONG'
          ? ((bar.high - entryPrice) / entryPrice) * 100
          : ((entryPrice - bar.low) / entryPrice) * 100;
      maePct = Math.min(maePct, curMae);
      mfePct = Math.max(mfePct, curMfe);

      // Intraday Trailing High-Water Mark (Apex style)
      const bestIntraPrice = side === 'LONG' ? bar.high : bar.low;
      const bestOpenPnl =
        side === 'LONG'
          ? (bestIntraPrice - entryPrice) * mult * (futuresSpec ? qty : qtyOrShares)
          : (entryPrice - bestIntraPrice) * mult * (futuresSpec ? qty : qtyOrShares);
      const intraPeakEq = realizedBalance + bestOpenPnl;

      if (rules.drawdownMode === 'INTRADAY_TRAILING' && intraPeakEq > highWaterMark) {
        highWaterMark = intraPeakEq;
        const candidate = highWaterMark - rules.maxTrailingDrawdown;
        drawdownFloor = rules.lockAtStartingBalance
          ? Math.min(rules.accountSize + 100, Math.max(drawdownFloor, candidate))
          : Math.max(drawdownFloor, candidate);
      }

      // Check Stop / TP / Daily Loss Limit / Prop Floor Breach
      const worstIntraPrice = side === 'LONG' ? bar.low : bar.high;
      const worstOpenPnl =
        side === 'LONG'
          ? (worstIntraPrice - entryPrice) * mult * (futuresSpec ? qty : qtyOrShares)
          : (entryPrice - worstIntraPrice) * mult * (futuresSpec ? qty : qtyOrShares);
      const intraLowEq = realizedBalance + worstOpenPnl;

      if (intraLowEq <= drawdownFloor) {
        const breachPrice = worstIntraPrice;
        closeTrade(breachPrice, i, bar.date, 'PROP_BREACH');
        blownReason = `Trailing drawdown floor ($${drawdownFloor.toFixed(0)}) breached on ${bar.date}`;
        outcomeDay = dailySummaries.length + 1;
        series.push({
          date: bar.date,
          equity: realizedBalance,
          highWaterMark,
          drawdownFloor,
          cushionUsd: Number((realizedBalance - drawdownFloor).toFixed(2)),
          dailyPnl: Number((realizedBalance - dayStartBalance).toFixed(2)),
        });
        break;
      }

      if (rules.dailyLossLimit > 0 && realizedBalance + worstOpenPnl <= dayStartBalance - rules.dailyLossLimit) {
        closeTrade(worstIntraPrice, i, bar.date, 'DAILY_LIMIT');
        dayLockedOut = true;
        dailyLimitHits++;
      } else if (side === 'LONG') {
        if (stopPrice !== undefined && bar.low <= stopPrice) {
          closeTrade(Math.min(bar.open, stopPrice), i, bar.date, 'STOP_LOSS');
        } else if (takeProfitPrice !== undefined && bar.high >= takeProfitPrice) {
          closeTrade(Math.max(bar.open, takeProfitPrice), i, bar.date, 'TAKE_PROFIT');
        }
      } else {
        if (stopPrice !== undefined && bar.high >= stopPrice) {
          closeTrade(Math.max(bar.open, stopPrice), i, bar.date, 'STOP_LOSS');
        } else if (takeProfitPrice !== undefined && bar.low <= takeProfitPrice) {
          closeTrade(Math.min(bar.open, takeProfitPrice), i, bar.date, 'TAKE_PROFIT');
        }
      }
    }

    // Signal Evaluation (with optional Tier-1 News Blackout protection)
    const sess = sessions[i];
    const inNewsBlackout =
      Boolean(rules.blockTier1News) &&
      isTier1BlackoutBar(bar, sess, rules.newsBlackoutMinutes ?? 30, economicEvents);

    if (inNewsBlackout) {
      newsBlockedBars++;
      if (posContracts !== 0) {
        closeTrade(bar.close, i, bar.date, 'EOD_CLOSE');
      }
    } else if (!dayLockedOut && !blownReason) {
      const curDir = posContracts > 0 ? 1 : posContracts < 0 ? -1 : 0;
      const tickSz = futuresSpec?.tickSize ?? Math.max(0.01, bar.close * 0.0002);
      const desired = computeSignalAtBar(
        i,
        bars,
        closes,
        config,
        curDir,
        indicators,
        tickSz,
        dayTradesCount
      );
      if (desired !== curDir && i < n - 1) {
        if (posContracts !== 0) {
          closeTrade(bar.close, i, bar.date, 'SIGNAL');
        }
        if (desired !== 0) {
          posContracts = desired * contracts;
          entryPrice = bar.close;
          entryBarIdx = i;
          entryDate = bar.date;
          maePct = 0;
          mfePct = 0;
          if (
            config.strategyType === 'OPENING_RANGE_BREAKOUT' &&
            config.orbConfig &&
            sess.orbHigh !== undefined &&
            sess.orbLow !== undefined
          ) {
            const orbMid = (sess.orbHigh + sess.orbLow) / 2;
            if (config.orbConfig.stopMode === 'ORB_OPPOSITE') {
              stopPrice = desired > 0 ? sess.orbLow : sess.orbHigh;
            } else if (config.orbConfig.stopMode === 'ORB_MID') {
              stopPrice = orbMid;
            } else if (p.stopAtrMult > 0) {
              stopPrice = desired > 0 ? bar.close - atr * p.stopAtrMult : bar.close + atr * p.stopAtrMult;
            }
            const riskDist =
              stopPrice !== undefined
                ? Math.max(bar.close * 0.0008, Math.abs(bar.close - stopPrice))
                : atr * Math.max(1, p.stopAtrMult);
            if (config.orbConfig.targetRMultiple > 0) {
              takeProfitPrice =
                desired > 0
                  ? bar.close + riskDist * config.orbConfig.targetRMultiple
                  : bar.close - riskDist * config.orbConfig.targetRMultiple;
            }
          } else {
            if (p.stopAtrMult > 0) {
              stopPrice = desired > 0 ? bar.close - atr * p.stopAtrMult : bar.close + atr * p.stopAtrMult;
            }
            if (p.takeProfitAtrMult > 0) {
              takeProfitPrice = desired > 0 ? bar.close + atr * p.takeProfitAtrMult : bar.close - atr * p.takeProfitAtrMult;
            }
          }
        }
      }
    }

    // Mark-to-market snapshot
    const openMtm =
      posContracts !== 0
        ? (posContracts > 0 ? bar.close - entryPrice : entryPrice - bar.close) *
          (futuresSpec ? pointMult * Math.abs(posContracts) : Math.max(1, Math.floor((rules.accountSize * 0.25) / entryPrice)))
        : 0;
    const equityNow = Number((realizedBalance + openMtm).toFixed(2));
    if (rules.drawdownMode === 'INTRADAY_TRAILING' && equityNow > highWaterMark) {
      highWaterMark = equityNow;
      const candidate = highWaterMark - rules.maxTrailingDrawdown;
      drawdownFloor = rules.lockAtStartingBalance
        ? Math.min(rules.accountSize + 100, Math.max(drawdownFloor, candidate))
        : Math.max(drawdownFloor, candidate);
    }

    const cushion = Number((equityNow - drawdownFloor).toFixed(2));
    closestCushion = Math.min(closestCushion, cushion);
    maxDdUsd = Math.max(maxDdUsd, highWaterMark - equityNow);

    series.push({
      date: bar.date,
      equity: equityNow,
      highWaterMark: Number(highWaterMark.toFixed(2)),
      drawdownFloor: Number(drawdownFloor.toFixed(2)),
      cushionUsd: cushion,
      dailyPnl: Number((equityNow - dayStartBalance).toFixed(2)),
    });

    if (equityNow <= drawdownFloor) {
      if (posContracts !== 0) closeTrade(bar.close, i, bar.date, 'PROP_BREACH');
      blownReason = `Drawdown limit breached on ${bar.date} (Equity $${equityNow.toFixed(0)} <= Floor $${drawdownFloor.toFixed(0)})`;
      outcomeDay = dailySummaries.length + 1;
      break;
    }

    // Check if Profit Target & Min Trading Days satisfied
    if (
      equityNow >= targetBalance &&
      dailySummaries.length + 1 >= rules.minTradingDays
    ) {
      if (posContracts !== 0) closeTrade(bar.close, i, bar.date, 'EOD_CLOSE');
      outcomeDay = dailySummaries.length + 1;
      // Record final day summary and stop evaluation upon pass
      dailySummaries.push({
        day: dayKey,
        pnl: Number((realizedBalance - dayStartBalance).toFixed(2)),
        tradesCount: dayTradesCount,
        endEquity: realizedBalance,
        hitDailyLimit: dayLockedOut,
      });
      break;
    }
  }

  // Push final partial day if not already pushed
  if (
    currentDay !== '' &&
    (dailySummaries.length === 0 || dailySummaries[dailySummaries.length - 1].day !== currentDay)
  ) {
    if (posContracts !== 0) {
      const lastBar = bars[bars.length - 1];
      closeTrade(lastBar.close, bars.length - 1, lastBar.date, 'EOD_CLOSE');
    }
    dailySummaries.push({
      day: currentDay,
      pnl: Number((realizedBalance - dayStartBalance).toFixed(2)),
      tradesCount: dayTradesCount,
      endEquity: realizedBalance,
      hitDailyLimit: dayLockedOut,
    });
  }

  const netProfitUsd = Number((realizedBalance - rules.accountSize).toFixed(2));
  const bestDayUsd = dailySummaries.reduce((mx, d) => Math.max(mx, d.pnl), 0);
  const bestDayPctOfProfit =
    netProfitUsd > 0 ? Number(((bestDayUsd / netProfitUsd) * 100).toFixed(1)) : 0;
  const consistencyPassed =
    rules.consistencyRulePct === 0 ||
    (netProfitUsd > 0 && bestDayPctOfProfit <= rules.consistencyRulePct);

  let verdict: PropBacktestResult['verdict'] = 'INCOMPLETE';
  let verdictReason = `Reached $${netProfitUsd.toFixed(0)} profit vs $${rules.profitTarget.toFixed(0)} target across ${dailySummaries.length} days.`;

  if (blownReason) {
    verdict = 'BLOWN';
    verdictReason = blownReason;
  } else if (netProfitUsd >= rules.profitTarget && dailySummaries.length >= rules.minTradingDays) {
    if (consistencyPassed) {
      verdict = 'PASSED';
      verdictReason = `Passed ${rules.firmName} ${rules.accountLabel} in ${outcomeDay || dailySummaries.length} trading days (+$${netProfitUsd.toLocaleString()}).`;
    } else {
      verdict = 'CONSISTENCY_HOLD';
      verdictReason = `Profit target hit, but best day ($${bestDayUsd.toFixed(0)} = ${bestDayPctOfProfit}%) exceeds ${rules.consistencyRulePct}% consistency cap.`;
    }
  }

  const monteCarlo = runMonteCarloProp(trades, rules, 250);

  return {
    verdict,
    verdictReason,
    daysTraded: dailySummaries.length,
    daysToOutcome: outcomeDay || dailySummaries.length,
    endingBalance: realizedBalance,
    netProfitUsd,
    maxDrawdownUsd: Number(maxDdUsd.toFixed(2)),
    closestCushionUsd: Number(closestCushion.toFixed(2)),
    bestDayUsd: Number(bestDayUsd.toFixed(2)),
    bestDayPctOfProfit,
    consistencyPassed,
    dailyLimitHits,
    newsBlockedBars,
    series,
    dailySummaries,
    trades,
    monteCarlo,
  };
}
