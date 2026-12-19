// Free open-source ECB-sourced FX reference rate, macro rates, carry/forward points,
// US Treasury yield benchmarks, and FX pair correlation matrix service.
// Primary sources: Frankfurter API (https://api.frankfurter.dev) + Yahoo Finance public chart API.
import { generateHistoricalBars, fetchYahooHistoricalBars } from './marketData';

export const FX_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD'] as const;
export type FxCurrency = (typeof FX_CURRENCIES)[number];

export const FX_CORR_PAIRS = [
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'USDCHF',
  'AUDUSD',
  'USDCAD',
  'EURJPY',
  'GBPJPY',
] as const;

export interface CurrencyStrengthRow {
  currency: FxCurrency;
  rateVsUsd: number;
  change1dPct: number;
  change5dPct: number;
  change30dPct: number;
  strengthScore: number; // -100 to +100 normalized
}

export interface CentralBankRateRow {
  currency: FxCurrency;
  bank: string;
  rateName: string;
  policyRatePct: number;
  bias: 'HAWKISH' | 'NEUTRAL' | 'DOVISH';
  lastUpdated: string;
}

export interface TreasuryYieldRow {
  symbol: string;
  label: string;
  yieldPct: number;
  changeBps: number;
  source: 'YAHOO_PUBLIC' | 'BASELINE';
}

export interface PairCarryRow {
  symbol: string;
  base: FxCurrency;
  quote: FxCurrency;
  spot: number;
  carryBps: number; // (baseRate - quoteRate) * 100
  fwdPoints3m: number; // 3M interest-rate-parity implied forward points (in pips)
  fwdPoints1y: number; // 1Y implied forward points (in pips)
  carryDirection: 'LONG_CARRY' | 'SHORT_CARRY' | 'FLAT';
}

export interface FxCorrelationPayload {
  symbols: string[];
  matrix: number[][];
  lookbackDays: number;
  source: 'LIVE_YAHOO' | 'MODEL_BASELINE';
}

export interface FxOverviewPayload {
  source: 'FRANKFURTER_ECB' | 'CACHED_BASELINE';
  asOfDate: string;
  fetchedAt: number;
  base: 'USD';
  rates: Record<FxCurrency, number>;
  crossMatrix: number[][]; // [row][col] = value of 1 row currency in col currency
  strength: CurrencyStrengthRow[];
  centralBanks: CentralBankRateRow[];
  treasuryYields: TreasuryYieldRow[];
  yieldSpread10y3mBps: number;
  dxySpot: number;
  dxyChangePct: number;
  pairCarry: PairCarryRow[];
  correlations: FxCorrelationPayload;
}

// Conservative baseline used only if outbound network is temporarily unreachable
const FALLBACK_USD_RATES: Record<FxCurrency, number> = {
  USD: 1,
  EUR: 0.922,
  GBP: 0.788,
  JPY: 153.4,
  CHF: 0.884,
  AUD: 1.542,
  CAD: 1.402,
  NZD: 1.695,
};

// G8 benchmark policy rates (reference macro baseline)
const CENTRAL_BANK_RATES: CentralBankRateRow[] = [
  { currency: 'USD', bank: 'FED', rateName: 'Fed Funds', policyRatePct: 4.375, bias: 'NEUTRAL', lastUpdated: 'FOMC Target' },
  { currency: 'GBP', bank: 'BoE', rateName: 'Bank Rate', policyRatePct: 4.5, bias: 'NEUTRAL', lastUpdated: 'MPC Ref' },
  { currency: 'AUD', bank: 'RBA', rateName: 'Cash Rate', policyRatePct: 4.1, bias: 'NEUTRAL', lastUpdated: 'RBA Target' },
  { currency: 'NZD', bank: 'RBNZ', rateName: 'OCR', policyRatePct: 3.75, bias: 'DOVISH', lastUpdated: 'RBNZ Ref' },
  { currency: 'CAD', bank: 'BoC', rateName: 'Overnight', policyRatePct: 3.25, bias: 'DOVISH', lastUpdated: 'BoC Target' },
  { currency: 'EUR', bank: 'ECB', rateName: 'Deposit Fac.', policyRatePct: 2.75, bias: 'DOVISH', lastUpdated: 'ECB Ref' },
  { currency: 'CHF', bank: 'SNB', rateName: 'SNB Policy', policyRatePct: 0.5, bias: 'DOVISH', lastUpdated: 'SNB Target' },
  { currency: 'JPY', bank: 'BoJ', rateName: 'Call Rate', policyRatePct: 0.5, bias: 'HAWKISH', lastUpdated: 'BoJ Target' },
];

const RATE_BY_CUR = new Map<FxCurrency, number>(
  CENTRAL_BANK_RATES.map((r) => [r.currency, r.policyRatePct])
);

const PAIR_META: { symbol: string; base: FxCurrency; quote: FxCurrency; pipSize: number }[] = [
  { symbol: 'EURUSD', base: 'EUR', quote: 'USD', pipSize: 0.0001 },
  { symbol: 'GBPUSD', base: 'GBP', quote: 'USD', pipSize: 0.0001 },
  { symbol: 'USDJPY', base: 'USD', quote: 'JPY', pipSize: 0.01 },
  { symbol: 'USDCHF', base: 'USD', quote: 'CHF', pipSize: 0.0001 },
  { symbol: 'AUDUSD', base: 'AUD', quote: 'USD', pipSize: 0.0001 },
  { symbol: 'USDCAD', base: 'USD', quote: 'CAD', pipSize: 0.0001 },
  { symbol: 'NZDUSD', base: 'NZD', quote: 'USD', pipSize: 0.0001 },
  { symbol: 'EURGBP', base: 'EUR', quote: 'GBP', pipSize: 0.0001 },
  { symbol: 'EURJPY', base: 'EUR', quote: 'JPY', pipSize: 0.01 },
  { symbol: 'GBPJPY', base: 'GBP', quote: 'JPY', pipSize: 0.01 },
];

const TREASURY_BASELINE: { yahoo: string; symbol: string; label: string; yieldPct: number }[] = [
  { yahoo: '^IRX', symbol: 'US3M', label: 'US 3M T-BILL', yieldPct: 4.32 },
  { yahoo: '^FVX', symbol: 'US5Y', label: 'US 5Y NOTE', yieldPct: 4.28 },
  { yahoo: '^TNX', symbol: 'US10Y', label: 'US 10Y NOTE', yieldPct: 4.46 },
  { yahoo: '^TYX', symbol: 'US30Y', label: 'US 30Y BOND', yieldPct: 4.68 },
];

let cachedOverview: FxOverviewPayload | null = null;
let cacheFetchedAt = 0;
const CACHE_TTL_MS = 10 * 60_000;

function computeCrossMatrix(rates: Record<FxCurrency, number>): number[][] {
  return FX_CURRENCIES.map((rowCur) =>
    FX_CURRENCIES.map((colCur) => {
      if (rowCur === colCur) return 1;
      const val = rates[colCur] / Math.max(1e-9, rates[rowCur]);
      return colCur === 'JPY' ? Number(val.toFixed(3)) : Number(val.toFixed(5));
    })
  );
}

function buildStrengthRows(
  latest: Record<FxCurrency, number>,
  prev1d: Record<FxCurrency, number>,
  prev5d: Record<FxCurrency, number>,
  prev30d: Record<FxCurrency, number>
): CurrencyStrengthRow[] {
  const raw = FX_CURRENCIES.map((cur) => {
    const chg = (prev: number, curVal: number) =>
      cur === 'USD' ? 0 : prev > 0 && curVal > 0 ? ((prev - curVal) / curVal) * 100 : 0;
    return {
      currency: cur,
      rateVsUsd: latest[cur],
      change1dPct: chg(prev1d[cur], latest[cur]),
      change5dPct: chg(prev5d[cur], latest[cur]),
      change30dPct: chg(prev30d[cur], latest[cur]),
    };
  });

  const others = raw.filter((r) => r.currency !== 'USD');
  const usd1d = -others.reduce((s, r) => s + r.change1dPct, 0) / others.length;
  const usd5d = -others.reduce((s, r) => s + r.change5dPct, 0) / others.length;
  const usd30d = -others.reduce((s, r) => s + r.change30dPct, 0) / others.length;

  const adjusted = raw.map((r) =>
    r.currency === 'USD'
      ? { ...r, change1dPct: usd1d, change5dPct: usd5d, change30dPct: usd30d }
      : r
  );

  const rawScores = adjusted.map(
    (r) => r.change1dPct * 0.45 + r.change5dPct * 0.35 + r.change30dPct * 0.2
  );
  const maxAbs = Math.max(0.25, ...rawScores.map((s) => Math.abs(s)));

  return adjusted
    .map((r, i) => ({
      ...r,
      change1dPct: Number(r.change1dPct.toFixed(3)),
      change5dPct: Number(r.change5dPct.toFixed(3)),
      change30dPct: Number(r.change30dPct.toFixed(3)),
      strengthScore: Math.round((rawScores[i] / maxAbs) * 100),
    }))
    .sort((a, b) => b.strengthScore - a.strengthScore);
}

function buildPairCarry(rates: Record<FxCurrency, number>): PairCarryRow[] {
  return PAIR_META.map((pm) => {
    // 1 base = (rates[quote] / rates[base]) quote
    const spot = rates[pm.quote] / Math.max(1e-9, rates[pm.base]);
    const rBase = (RATE_BY_CUR.get(pm.base) ?? 3.0) / 100;
    const rQuote = (RATE_BY_CUR.get(pm.quote) ?? 3.0) / 100;
    const diff = rBase - rQuote;
    const carryBps = Math.round(diff * 10_000);
    // Interest Rate Parity: F = S * (1 + r_quote * t) / (1 + r_base * t)
    const fwd3m = spot * ((1 + rQuote * 0.25) / (1 + rBase * 0.25));
    const fwd1y = spot * ((1 + rQuote) / (1 + rBase));
    const fwdPoints3m = Number(((fwd3m - spot) / pm.pipSize).toFixed(1));
    const fwdPoints1y = Number(((fwd1y - spot) / pm.pipSize).toFixed(1));
    return {
      symbol: pm.symbol,
      base: pm.base,
      quote: pm.quote,
      spot: pm.quote === 'JPY' ? Number(spot.toFixed(3)) : Number(spot.toFixed(5)),
      carryBps,
      fwdPoints3m,
      fwdPoints1y,
      carryDirection:
        carryBps > 25 ? 'LONG_CARRY' : carryBps < -25 ? 'SHORT_CARRY' : 'FLAT',
    };
  });
}

async function fetchYahooYieldQuote(
  yahooSym: string
): Promise<{ price: number; prevClose: number } | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      yahooSym
    )}?interval=1d&range=5d`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IRIDIUM663QuantLab/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            previousClose?: number;
            chartPreviousClose?: number;
          };
        }>;
      };
    };
    const meta = json.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    if (!price || !Number.isFinite(price)) return null;
    const prevClose = meta?.previousClose ?? meta?.chartPreviousClose ?? price;
    return { price, prevClose };
  } catch {
    return null;
  }
}

async function fetchMacroRatesAndDxy(): Promise<{
  treasuryYields: TreasuryYieldRow[];
  yieldSpread10y3mBps: number;
  dxySpot: number;
  dxyChangePct: number;
}> {
  const [yieldResults, dxyQuote] = await Promise.all([
    Promise.all(
      TREASURY_BASELINE.map(async (item) => {
        const live = await fetchYahooYieldQuote(item.yahoo);
        if (live && live.price > 0) {
          return {
            symbol: item.symbol,
            label: item.label,
            yieldPct: Number(live.price.toFixed(3)),
            changeBps: Number(((live.price - live.prevClose) * 100).toFixed(1)),
            source: 'YAHOO_PUBLIC' as const,
          };
        }
        return {
          symbol: item.symbol,
          label: item.label,
          yieldPct: item.yieldPct,
          changeBps: 0,
          source: 'BASELINE' as const,
        };
      })
    ),
    fetchYahooYieldQuote('DX-Y.NYB'),
  ]);

  const y3m = yieldResults.find((y) => y.symbol === 'US3M')?.yieldPct ?? 4.32;
  const y10y = yieldResults.find((y) => y.symbol === 'US10Y')?.yieldPct ?? 4.46;
  const yieldSpread10y3mBps = Math.round((y10y - y3m) * 100);
  const dxySpot = dxyQuote ? Number(dxyQuote.price.toFixed(2)) : 106.4;
  const dxyChangePct =
    dxyQuote && dxyQuote.prevClose > 0
      ? Number((((dxyQuote.price - dxyQuote.prevClose) / dxyQuote.prevClose) * 100).toFixed(2))
      : 0;

  return { treasuryYields: yieldResults, yieldSpread10y3mBps, dxySpot, dxyChangePct };
}

function pearsonCorr(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 10) return 0;
  const xs = a.slice(-n);
  const ys = b.slice(-n);
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const ux = xs[i] - mx;
    const uy = ys[i] - my;
    num += ux * uy;
    dx += ux * ux;
    dy += uy * uy;
  }
  const denom = Math.sqrt(dx * dy);
  if (denom <= 1e-12) return 0;
  return Number(Math.max(-1, Math.min(1, num / denom)).toFixed(2));
}

async function computeFxCorrelationMatrix(): Promise<FxCorrelationPayload> {
  const symbols = [...FX_CORR_PAIRS];
  let liveCount = 0;
  const returnsMap: Record<string, number[]> = {};

  await Promise.all(
    symbols.map(async (sym) => {
      const liveBars = await fetchYahooHistoricalBars(sym, '1D', 75);
      const bars = liveBars && liveBars.length >= 25 ? liveBars : generateHistoricalBars(sym, '1D', 75);
      if (liveBars && liveBars.length >= 25) liveCount++;
      const rets: number[] = [];
      for (let i = 1; i < bars.length; i++) {
        const prev = bars[i - 1].close;
        const cur = bars[i].close;
        if (prev > 0 && cur > 0) rets.push(Math.log(cur / prev));
      }
      returnsMap[sym] = rets.slice(-60);
    })
  );

  const matrix = symbols.map((rowSym) =>
    symbols.map((colSym) => {
      if (rowSym === colSym) return 1;
      return pearsonCorr(returnsMap[rowSym] ?? [], returnsMap[colSym] ?? []);
    })
  );

  return {
    symbols,
    matrix,
    lookbackDays: 60,
    source: liveCount >= 4 ? 'LIVE_YAHOO' : 'MODEL_BASELINE',
  };
}

export async function getFxOverview(): Promise<FxOverviewPayload> {
  if (cachedOverview && Date.now() - cacheFetchedAt < CACHE_TTL_MS) {
    return cachedOverview;
  }

  let source: 'FRANKFURTER_ECB' | 'CACHED_BASELINE' = 'CACHED_BASELINE';
  let asOfDate = new Date().toISOString().slice(0, 10);
  let latest: Record<FxCurrency, number> = { ...FALLBACK_USD_RATES };
  let prev1d: Record<FxCurrency, number> = { ...FALLBACK_USD_RATES, EUR: 0.924, GBP: 0.79, JPY: 153.9, AUD: 1.546 };
  let prev5d: Record<FxCurrency, number> = { ...FALLBACK_USD_RATES, EUR: 0.928, GBP: 0.793, JPY: 154.5, CHF: 0.888 };
  let prev30d: Record<FxCurrency, number> = { ...FALLBACK_USD_RATES, EUR: 0.935, GBP: 0.798, JPY: 155.2, CAD: 1.394 };

  const fxPromise = (async () => {
    try {
      const end = new Date();
      const start = new Date(end.getTime() - 45 * 24 * 3600_000);
      const fmt = (d: Date) => d.toISOString().slice(0, 10);
      const symbols = FX_CURRENCIES.filter((c) => c !== 'USD').join(',');
      const url = `https://api.frankfurter.dev/v1/${fmt(start)}..${fmt(end)}?base=USD&symbols=${encodeURIComponent(symbols)}`;

      const resp = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'IRIDIUM663QuantLab/1.0',
        },
        signal: AbortSignal.timeout(4500),
      });

      if (!resp.ok) throw new Error(`Frankfurter HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        rates?: Record<string, Record<string, number>>;
      };

      const dates = Object.keys(json.rates ?? {}).sort();
      if (dates.length >= 2) {
        const pickRates = (dateKey: string): Record<FxCurrency, number> => {
          const row = json.rates?.[dateKey] ?? {};
          const out = { ...FALLBACK_USD_RATES, USD: 1 };
          for (const c of FX_CURRENCIES) {
            if (c !== 'USD' && typeof row[c] === 'number' && Number.isFinite(row[c])) {
              out[c] = row[c];
            }
          }
          return out;
        };

        asOfDate = dates[dates.length - 1];
        latest = pickRates(asOfDate);
        prev1d = pickRates(dates[Math.max(0, dates.length - 2)]);
        prev5d = pickRates(dates[Math.max(0, dates.length - 6)]);
        prev30d = pickRates(dates[0]);
        source = 'FRANKFURTER_ECB';
      }
    } catch {
      // Keep conservative baseline
    }
  })();

  const [_, macro, correlations] = await Promise.all([
    fxPromise,
    fetchMacroRatesAndDxy(),
    computeFxCorrelationMatrix(),
  ]);

  const payload: FxOverviewPayload = {
    source,
    asOfDate,
    fetchedAt: Date.now(),
    base: 'USD',
    rates: latest,
    crossMatrix: computeCrossMatrix(latest),
    strength: buildStrengthRows(latest, prev1d, prev5d, prev30d),
    centralBanks: CENTRAL_BANK_RATES,
    treasuryYields: macro.treasuryYields,
    yieldSpread10y3mBps: macro.yieldSpread10y3mBps,
    dxySpot: macro.dxySpot,
    dxyChangePct: macro.dxyChangePct,
    pairCarry: buildPairCarry(latest),
    correlations,
  };
  cachedOverview = payload;
  cacheFetchedAt = Date.now();
  return payload;
}
