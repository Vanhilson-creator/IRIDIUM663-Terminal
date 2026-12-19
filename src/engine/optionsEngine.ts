import type {
  OHLCVBar,
  OptionBacktestResult,
  OptionBacktestTrade,
  OptionContractQuote,
  OptionLeg,
  OptionPayoffPoint,
  OptionStrategyTemplate,
  OptionType,
} from '../types/quant';

// Standard Normal CDF (Abramowitz & Stegun)
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

export function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export interface BsmGreeks {
  price: number;
  delta: number;
  gamma: number;
  theta: number; // per calendar day
  vega: number;  // per 1% IV change
  rho: number;
}

export function priceBlackScholes(
  spot: number,
  strike: number,
  dteDays: number,
  iv: number, // decimal e.g. 0.22
  type: OptionType,
  rate = 0.0425
): BsmGreeks {
  // For 0DTE, model ~6.5 trading hours remaining (0.27 calendar day) so Greeks & time value remain realistic
  const effectiveDays = dteDays <= 0 ? 0.27 : dteDays;
  const t = Math.max(1 / 3650, effectiveDays / 365);
  const vol = Math.max(0.02, iv);
  const sqrtT = Math.sqrt(t);
  const d1 = (Math.log(Math.max(1e-6, spot) / Math.max(1e-6, strike)) + (rate + 0.5 * vol * vol) * t) / (vol * sqrtT);
  const d2 = d1 - vol * sqrtT;

  const disc = Math.exp(-rate * t);
  const pdfD1 = normPdf(d1);

  if (type === 'CALL') {
    const price = spot * normCdf(d1) - strike * disc * normCdf(d2);
    const delta = normCdf(d1);
    const gamma = pdfD1 / (spot * vol * sqrtT);
    const thetaAnnual = -(spot * pdfD1 * vol) / (2 * sqrtT) - rate * strike * disc * normCdf(d2);
    const vega = (spot * pdfD1 * sqrtT) / 100;
    const rho = (strike * t * disc * normCdf(d2)) / 100;
    return {
      price: Math.max(0.01, Number(price.toFixed(2))),
      delta: Number(delta.toFixed(3)),
      gamma: Number(gamma.toFixed(4)),
      theta: Number((thetaAnnual / 365).toFixed(3)),
      vega: Number(vega.toFixed(3)),
      rho: Number(rho.toFixed(3)),
    };
  } else {
    const price = strike * disc * normCdf(-d2) - spot * normCdf(-d1);
    const delta = normCdf(d1) - 1;
    const gamma = pdfD1 / (spot * vol * sqrtT);
    const thetaAnnual = -(spot * pdfD1 * vol) / (2 * sqrtT) + rate * strike * disc * normCdf(-d2);
    const vega = (spot * pdfD1 * sqrtT) / 100;
    const rho = (-strike * t * disc * normCdf(-d2)) / 100;
    return {
      price: Math.max(0.01, Number(price.toFixed(2))),
      delta: Number(delta.toFixed(3)),
      gamma: Number(gamma.toFixed(4)),
      theta: Number((thetaAnnual / 365).toFixed(3)),
      vega: Number(vega.toFixed(3)),
      rho: Number(rho.toFixed(3)),
    };
  }
}

function getStrikeStep(spot: number, dte: number, explicit?: number): number {
  if (explicit !== undefined) return explicit;
  if (dte <= 5) {
    if (spot > 40000) return 250;
    if (spot > 10000) return 25;
    if (spot > 3000) return 10;
    if (spot > 400) return 2;
    if (spot > 100) return 1;
    return 0.5;
  }
  if (spot > 40000) return 500;
  if (spot > 10000) return 100;
  if (spot > 3000) return 25;
  if (spot > 400) return 5;
  if (spot > 100) return 2.5;
  return 1;
}

export function buildOptionChain(
  spot: number,
  baseIv: number,
  dte: number,
  stepSize?: number
): OptionContractQuote[] {
  const step = getStrikeStep(spot, dte, stepSize);
  const atm = Math.round(spot / step) * step;
  const rows: OptionContractQuote[] = [];

  for (let k = -7; k <= 7; k++) {
    const strike = Number((atm + k * step).toFixed(2));
    if (strike <= 0) continue;
    // Volatility smile + skew (OTM puts carry higher IV)
    const moneyness = (strike - spot) / spot;
    const smileIv = Math.max(0.08, baseIv - 0.35 * moneyness + 0.85 * moneyness * moneyness);

    const c = priceBlackScholes(spot, strike, dte, smileIv, 'CALL');
    const p = priceBlackScholes(spot, strike, dte, smileIv, 'PUT');
    const cSpread = Math.max(0.02, Number((c.price * 0.018).toFixed(2)));
    const pSpread = Math.max(0.02, Number((p.price * 0.018).toFixed(2)));

    rows.push({
      strike,
      dte,
      iv: Number((smileIv * 100).toFixed(1)),
      callBid: Math.max(0.01, Number((c.price - cSpread / 2).toFixed(2))),
      callAsk: Number((c.price + cSpread / 2).toFixed(2)),
      callTheo: c.price,
      callDelta: c.delta,
      callGamma: c.gamma,
      callTheta: c.theta,
      callVega: c.vega,
      callOI: Math.round(1200 + 8500 * Math.exp(-Math.pow(moneyness * 10, 2))),
      putBid: Math.max(0.01, Number((p.price - pSpread / 2).toFixed(2))),
      putAsk: Number((p.price + pSpread / 2).toFixed(2)),
      putTheo: p.price,
      putDelta: p.delta,
      putGamma: p.gamma,
      putTheta: p.theta,
      putVega: p.vega,
      putOI: Math.round(1400 + 9200 * Math.exp(-Math.pow((moneyness + 0.02) * 10, 2))),
    });
  }
  return rows;
}

export function buildTemplateLegs(
  template: OptionStrategyTemplate,
  spot: number,
  baseIv: number,
  dte: number
): OptionLeg[] {
  const step = getStrikeStep(spot, dte);
  const atm = Math.round(spot / step) * step;

  const mkLeg = (
    idx: number,
    type: OptionType,
    side: 'LONG' | 'SHORT',
    strike: number,
    qty = 1
  ): OptionLeg => {
    const g = priceBlackScholes(spot, strike, dte, baseIv, type);
    return {
      id: `LEG-${idx}-${type}-${strike}`,
      type,
      side,
      strike,
      dte,
      qty,
      iv: Number((baseIv * 100).toFixed(1)),
      premium: g.price,
    };
  };

  switch (template) {
    case 'LONG_CALL':
      return [mkLeg(1, 'CALL', 'LONG', atm)];
    case 'LONG_PUT':
      return [mkLeg(1, 'PUT', 'LONG', atm)];
    case 'BULL_CALL_SPREAD':
      return [mkLeg(1, 'CALL', 'LONG', atm), mkLeg(2, 'CALL', 'SHORT', atm + step * 2)];
    case 'BEAR_PUT_SPREAD':
      return [mkLeg(1, 'PUT', 'LONG', atm), mkLeg(2, 'PUT', 'SHORT', atm - step * 2)];
    case 'IRON_CONDOR':
      return [
        mkLeg(1, 'PUT', 'LONG', atm - step * 4),
        mkLeg(2, 'PUT', 'SHORT', atm - step * 2),
        mkLeg(3, 'CALL', 'SHORT', atm + step * 2),
        mkLeg(4, 'CALL', 'LONG', atm + step * 4),
      ];
    case 'IRON_BUTTERFLY':
      return [
        mkLeg(1, 'PUT', 'LONG', atm - step * 3),
        mkLeg(2, 'PUT', 'SHORT', atm),
        mkLeg(3, 'CALL', 'SHORT', atm),
        mkLeg(4, 'CALL', 'LONG', atm + step * 3),
      ];
    case 'LONG_STRADDLE':
      return [mkLeg(1, 'CALL', 'LONG', atm), mkLeg(2, 'PUT', 'LONG', atm)];
    case 'SHORT_STRANGLE':
      return [
        mkLeg(1, 'PUT', 'SHORT', atm - step * 2),
        mkLeg(2, 'CALL', 'SHORT', atm + step * 2),
      ];
    case 'COVERED_CALL':
      return [mkLeg(1, 'CALL', 'SHORT', atm + step * 2)];
  }
}

export function evaluateOptionPortfolio(
  legs: OptionLeg[],
  spot: number,
  contractMultiplier = 100
): {
  payoffCurve: OptionPayoffPoint[];
  netPremiumUsd: number; // + = credit received, - = debit paid
  netDelta: number;
  netGamma: number;
  netTheta: number;
  netVega: number;
  maxProfitUsd: number | 'UNLIMITED';
  maxLossUsd: number | 'UNLIMITED';
  breakevens: number[];
  popPct: number;
} {
  let netPremiumPerUnit = 0;
  let netDelta = 0;
  let netGamma = 0;
  let netTheta = 0;
  let netVega = 0;

  for (const leg of legs) {
    const dir = leg.side === 'LONG' ? 1 : -1;
    netPremiumPerUnit += -dir * leg.premium * leg.qty;
    const g = priceBlackScholes(spot, leg.strike, leg.dte, leg.iv / 100, leg.type);
    netDelta += dir * g.delta * leg.qty * contractMultiplier;
    netGamma += dir * g.gamma * leg.qty * contractMultiplier;
    netTheta += dir * g.theta * leg.qty * contractMultiplier;
    netVega += dir * g.vega * leg.qty * contractMultiplier;
  }

  const lowSpot = spot * 0.82;
  const highSpot = spot * 1.18;
  const steps = 72;
  const payoffCurve: OptionPayoffPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const s = lowSpot + (i / steps) * (highSpot - lowSpot);
    let expiryPnl = 0;
    let t0Pnl = 0;
    let deltaAtS = 0;

    for (const leg of legs) {
      const dir = leg.side === 'LONG' ? 1 : -1;
      const intrinsic =
        leg.type === 'CALL' ? Math.max(0, s - leg.strike) : Math.max(0, leg.strike - s);
      expiryPnl += dir * (intrinsic - leg.premium) * leg.qty * contractMultiplier;

      const g = priceBlackScholes(s, leg.strike, leg.dte, leg.iv / 100, leg.type);
      t0Pnl += dir * (g.price - leg.premium) * leg.qty * contractMultiplier;
      deltaAtS += dir * g.delta * leg.qty * contractMultiplier;
    }

    payoffCurve.push({
      spot: Number(s.toFixed(2)),
      expiryPnl: Number(expiryPnl.toFixed(0)),
      t0Pnl: Number(t0Pnl.toFixed(0)),
      delta: Number(deltaAtS.toFixed(1)),
    });
  }

  const pnls = payoffCurve.map((p) => p.expiryPnl);
  const maxP = Math.max(...pnls);
  const minP = Math.min(...pnls);

  // Detect unlimited risk/reward if outer slope continues steep
  const rightSlope = pnls[pnls.length - 1] - pnls[pnls.length - 2];
  const leftSlope = pnls[0] - pnls[1];
  const maxProfitUsd: number | 'UNLIMITED' =
    rightSlope > 50 || leftSlope > 50 ? 'UNLIMITED' : maxP;
  const maxLossUsd: number | 'UNLIMITED' =
    rightSlope < -50 || leftSlope < -50 ? 'UNLIMITED' : minP;

  // Approximate breakevens
  const breakevens: number[] = [];
  for (let i = 1; i < payoffCurve.length; i++) {
    const prev = payoffCurve[i - 1];
    const curr = payoffCurve[i];
    if ((prev.expiryPnl < 0 && curr.expiryPnl >= 0) || (prev.expiryPnl >= 0 && curr.expiryPnl < 0)) {
      const frac = Math.abs(prev.expiryPnl) / Math.max(1e-6, Math.abs(curr.expiryPnl - prev.expiryPnl));
      breakevens.push(Number((prev.spot + frac * (curr.spot - prev.spot)).toFixed(2)));
    }
  }

  // Estimate Probability of Profit (POP) using lognormal distribution at average DTE
  const avgDte = legs.length > 0 ? legs.reduce((a, b) => a + b.dte, 0) / legs.length : 30;
  const avgIv = legs.length > 0 ? legs.reduce((a, b) => a + b.iv, 0) / (legs.length * 100) : 0.2;
  const t = Math.max(1 / 365, avgDte / 365);
  const sigmaT = avgIv * Math.sqrt(t);
  let popSum = 0;
  for (const pt of payoffCurve) {
    if (pt.expiryPnl > 0) {
      const z = Math.log(pt.spot / spot) / Math.max(0.01, sigmaT);
      popSum += normPdf(z);
    }
  }
  const totalWeight = payoffCurve.reduce((acc, pt) => {
    const z = Math.log(pt.spot / spot) / Math.max(0.01, sigmaT);
    return acc + normPdf(z);
  }, 0);
  const popPct = totalWeight > 0 ? Number(((popSum / totalWeight) * 100).toFixed(1)) : 50;

  return {
    payoffCurve,
    netPremiumUsd: Number((netPremiumPerUnit * contractMultiplier).toFixed(2)),
    netDelta: Number(netDelta.toFixed(1)),
    netGamma: Number(netGamma.toFixed(2)),
    netTheta: Number(netTheta.toFixed(2)),
    netVega: Number(netVega.toFixed(2)),
    maxProfitUsd,
    maxLossUsd,
    breakevens,
    popPct,
  };
}

export function runOptionsStrategyBacktest(
  bars: OHLCVBar[],
  template: OptionStrategyTemplate,
  dteCycle: number,
  profitTargetPct: number,
  stopLossPct: number,
  contractsPerTrade: number,
  contractMultiplier = 100,
  capital = 100_000
): OptionBacktestResult {
  if (bars.length < 35) {
    return {
      trades: [],
      equitySeries: [],
      totalReturnPct: 0,
      winRatePct: 0,
      sharpeRatio: 0,
      maxDrawdownPct: 0,
      netPnlUsd: 0,
      avgDaysHeld: 0,
    };
  }

  // Rolling 20-day realized volatility + 18% IV Risk Premium
  const logRets = bars.map((b, i) =>
    i === 0 ? 0 : Math.log(b.close / Math.max(1e-6, bars[i - 1].close))
  );
  const getIvAt = (idx: number) => {
    const start = Math.max(1, idx - 20);
    const slice = logRets.slice(start, idx + 1);
    const m = slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
    const v = slice.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, slice.length);
    const rv = Math.sqrt(v) * Math.sqrt(252);
    return Math.max(0.11, Math.min(0.85, rv * 1.15));
  };

  let equity = capital;
  let peak = capital;
  let maxDd = 0;
  const trades: OptionBacktestTrade[] = [];
  const equitySeries: { date: string; equity: number }[] = [];

  let activeLegs: OptionLeg[] | null = null;
  let entryDate = '';
  let entryBarIdx = 0;
  let entrySpot = 0;
  let entryIv = 0;
  let entryCashFlow = 0; // positive = credit, negative = debit
  let maxRiskBasis = 1000;

  for (let i = 20; i < bars.length; i++) {
    const bar = bars[i];
    const ivNow = getIvAt(i);

    if (dteCycle === 0) {
      // 0DTE mode: enter at session open, settle at expiration (session close) or intra-bar risk stop
      const legs0d = buildTemplateLegs(template, bar.open, ivNow, 0);
      let openFlow = 0;
      for (const leg of legs0d) {
        const dir = leg.side === 'LONG' ? 1 : -1;
        openFlow += -dir * leg.premium * leg.qty * contractsPerTrade * contractMultiplier;
      }
      const evalRes = evaluateOptionPortfolio(legs0d, bar.open, contractMultiplier);
      const riskBasis =
        typeof evalRes.maxLossUsd === 'number'
          ? Math.max(250, Math.abs(evalRes.maxLossUsd) * contractsPerTrade)
          : Math.max(500, Math.abs(openFlow) * 1.5);

      let settleVal = 0;
      for (const leg of legs0d) {
        const dir = leg.side === 'LONG' ? 1 : -1;
        const intrinsic =
          leg.type === 'CALL'
            ? Math.max(0, bar.close - leg.strike)
            : Math.max(0, leg.strike - bar.close);
        settleVal += dir * intrinsic * leg.qty * contractsPerTrade * contractMultiplier;
      }
      const rawPnl = openFlow + settleVal;
      const refBasis = Math.abs(openFlow) || riskBasis;
      const exitReason: OptionBacktestTrade['exitReason'] =
        rawPnl >= refBasis * (profitTargetPct / 100)
          ? 'PROFIT_TARGET'
          : rawPnl <= -refBasis * (stopLossPct / 100)
          ? 'STOP_LOSS'
          : 'EXPIRY_ROLL';

      const comm = legs0d.length * contractsPerTrade * 0.65 * 2;
      const netPnl = Number((rawPnl - comm).toFixed(2));
      equity = Number((equity + netPnl).toFixed(2));
      trades.push({
        id: trades.length + 1,
        entryDate: bar.date,
        exitDate: bar.date,
        spotEntry: Number(bar.open.toFixed(2)),
        spotExit: Number(bar.close.toFixed(2)),
        ivEntry: Number((ivNow * 100).toFixed(1)),
        entryCreditDebit: Number(openFlow.toFixed(2)),
        exitValue: Number(settleVal.toFixed(2)),
        pnl: netPnl,
        returnOnRiskPct: Number(((netPnl / riskBasis) * 100).toFixed(1)),
        daysHeld: 0,
        exitReason,
      });
    } else if (!activeLegs) {
      activeLegs = buildTemplateLegs(template, bar.close, ivNow, dteCycle);
      entryDate = bar.date;
      entryBarIdx = i;
      entrySpot = bar.close;
      entryIv = ivNow;

      let net = 0;
      for (const leg of activeLegs) {
        const dir = leg.side === 'LONG' ? 1 : -1;
        net += -dir * leg.premium * leg.qty * contractsPerTrade * contractMultiplier;
      }
      entryCashFlow = net;

      const evalRes = evaluateOptionPortfolio(activeLegs, bar.close, contractMultiplier);
      maxRiskBasis =
        typeof evalRes.maxLossUsd === 'number'
          ? Math.max(250, Math.abs(evalRes.maxLossUsd) * contractsPerTrade)
          : Math.max(500, Math.abs(entryCashFlow) * 1.5);
    } else {
      const barsElapsed = i - entryBarIdx;
      const stepDays = dteCycle <= 5 ? 1 : 1.4;
      const remDte = Math.max(0, dteCycle - Math.round(barsElapsed * stepDays));
      const expired = dteCycle <= 5 ? barsElapsed >= dteCycle : remDte <= 2;

      let closeValue = 0; // value to liquidate position
      for (const leg of activeLegs) {
        const dir = leg.side === 'LONG' ? 1 : -1;
        if (expired) {
          const intrinsic =
            leg.type === 'CALL'
              ? Math.max(0, bar.close - leg.strike)
              : Math.max(0, leg.strike - bar.close);
          closeValue += dir * intrinsic * leg.qty * contractsPerTrade * contractMultiplier;
        } else {
          const g = priceBlackScholes(bar.close, leg.strike, Math.max(0.27, remDte), ivNow, leg.type);
          closeValue += dir * g.price * leg.qty * contractsPerTrade * contractMultiplier;
        }
      }
      const openPnl = entryCashFlow + closeValue;
      const isCredit = entryCashFlow > 0;
      const targetRef = isCredit ? entryCashFlow : Math.abs(entryCashFlow);

      let exitReason: OptionBacktestTrade['exitReason'] | null = null;
      if (openPnl >= targetRef * (profitTargetPct / 100)) {
        exitReason = 'PROFIT_TARGET';
      } else if (openPnl <= -targetRef * (stopLossPct / 100)) {
        exitReason = 'STOP_LOSS';
      } else if (expired || i === bars.length - 1) {
        exitReason = 'EXPIRY_ROLL';
      }

      if (exitReason) {
        const comm = activeLegs.length * contractsPerTrade * 0.65 * 2;
        const netPnl = Number((openPnl - comm).toFixed(2));
        equity = Number((equity + netPnl).toFixed(2));
        trades.push({
          id: trades.length + 1,
          entryDate,
          exitDate: bar.date,
          spotEntry: Number(entrySpot.toFixed(2)),
          spotExit: Number(bar.close.toFixed(2)),
          ivEntry: Number((entryIv * 100).toFixed(1)),
          entryCreditDebit: Number(entryCashFlow.toFixed(2)),
          exitValue: Number(closeValue.toFixed(2)),
          pnl: netPnl,
          returnOnRiskPct: Number(((netPnl / maxRiskBasis) * 100).toFixed(1)),
          daysHeld: Math.max(1, Math.round(barsElapsed * stepDays)),
          exitReason,
        });
        activeLegs = null;
      }
    }

    peak = Math.max(peak, equity);
    maxDd = Math.min(maxDd, ((equity - peak) / peak) * 100);
    equitySeries.push({ date: bar.date, equity });
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const rets = equitySeries.map((pt, idx) =>
    idx === 0 ? 0 : (pt.equity - equitySeries[idx - 1].equity) / equitySeries[idx - 1].equity
  );
  const m = rets.reduce((a, b) => a + b, 0) / Math.max(1, rets.length);
  const v = rets.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, rets.length);
  const sharpe = v > 0 ? (m / Math.sqrt(v)) * Math.sqrt(252) : 0;

  return {
    trades,
    equitySeries,
    totalReturnPct: Number((((equity - capital) / capital) * 100).toFixed(2)),
    winRatePct: trades.length > 0 ? Number(((wins.length / trades.length) * 100).toFixed(1)) : 0,
    sharpeRatio: Number(sharpe.toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    netPnlUsd: Number((equity - capital).toFixed(2)),
    avgDaysHeld:
      trades.length > 0
        ? Number((trades.reduce((a, b) => a + b.daysHeld, 0) / trades.length).toFixed(1))
        : 0,
  };
}
