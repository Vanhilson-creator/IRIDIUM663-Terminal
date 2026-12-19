import type { OHLCVBar, QuoteTick, UniverseAsset } from '../src/types/quant';

export const UNIVERSE_ASSETS: UniverseAsset[] = [
  {
    symbol: 'ES',
    name: 'E-mini S&P 500 Futures (CME)',
    sector: 'INDEX FUTURES',
    assetClass: 'FUTURES',
    basePrice: 6042.5,
    annualDrift: 0.11,
    annualVol: 0.16,
    beta: 1.0,
    futuresSpec: {
      exchange: 'CME',
      contractCode: 'ESZ26',
      tickSize: 0.25,
      tickValue: 12.5,
      pointValue: 50,
      initialMargin: 13200,
      commissionPerSide: 2.1,
    },
  },
  {
    symbol: 'MES',
    name: 'Micro E-mini S&P 500 Futures (CME)',
    sector: 'MICRO FUTURES',
    assetClass: 'FUTURES',
    basePrice: 6042.5,
    annualDrift: 0.11,
    annualVol: 0.16,
    beta: 1.0,
    futuresSpec: {
      exchange: 'CME',
      contractCode: 'MESZ26',
      tickSize: 0.25,
      tickValue: 1.25,
      pointValue: 5,
      initialMargin: 1320,
      commissionPerSide: 0.62,
    },
  },
  {
    symbol: 'NQ',
    name: 'E-mini Nasdaq-100 Futures (CME)',
    sector: 'INDEX FUTURES',
    assetClass: 'FUTURES',
    basePrice: 21485.0,
    annualDrift: 0.15,
    annualVol: 0.22,
    beta: 1.26,
    futuresSpec: {
      exchange: 'CME',
      contractCode: 'NQZ26',
      tickSize: 0.25,
      tickValue: 5.0,
      pointValue: 20,
      initialMargin: 18700,
      commissionPerSide: 2.1,
    },
  },
  {
    symbol: 'MNQ',
    name: 'Micro E-mini Nasdaq-100 Futures (CME)',
    sector: 'MICRO FUTURES',
    assetClass: 'FUTURES',
    basePrice: 21485.0,
    annualDrift: 0.15,
    annualVol: 0.22,
    beta: 1.26,
    futuresSpec: {
      exchange: 'CME',
      contractCode: 'MNQZ26',
      tickSize: 0.25,
      tickValue: 0.5,
      pointValue: 2,
      initialMargin: 1870,
      commissionPerSide: 0.62,
    },
  },
  {
    symbol: 'RTY',
    name: 'E-mini Russell 2000 Futures (CME)',
    sector: 'INDEX FUTURES',
    assetClass: 'FUTURES',
    basePrice: 2348.4,
    annualDrift: 0.1,
    annualVol: 0.23,
    beta: 1.18,
    futuresSpec: {
      exchange: 'CME',
      contractCode: 'RTYZ26',
      tickSize: 0.1,
      tickValue: 5.0,
      pointValue: 50,
      initialMargin: 7900,
      commissionPerSide: 2.1,
    },
  },
  {
    symbol: 'M2K',
    name: 'Micro E-mini Russell 2000 Futures (CME)',
    sector: 'MICRO FUTURES',
    assetClass: 'FUTURES',
    basePrice: 2348.4,
    annualDrift: 0.1,
    annualVol: 0.23,
    beta: 1.18,
    futuresSpec: {
      exchange: 'CME',
      contractCode: 'M2KZ26',
      tickSize: 0.1,
      tickValue: 0.5,
      pointValue: 5,
      initialMargin: 790,
      commissionPerSide: 0.62,
    },
  },
  {
    symbol: 'YM',
    name: 'E-mini Dow Jones Futures (CBOT)',
    sector: 'INDEX FUTURES',
    assetClass: 'FUTURES',
    basePrice: 44120.0,
    annualDrift: 0.09,
    annualVol: 0.15,
    beta: 0.92,
    futuresSpec: {
      exchange: 'CBOT',
      contractCode: 'YMZ26',
      tickSize: 1.0,
      tickValue: 5.0,
      pointValue: 5,
      initialMargin: 9800,
      commissionPerSide: 2.1,
    },
  },
  {
    symbol: 'GC',
    name: 'Gold Futures (COMEX)',
    sector: 'METALS FUTURES',
    assetClass: 'FUTURES',
    basePrice: 2684.5,
    annualDrift: 0.09,
    annualVol: 0.16,
    beta: 0.12,
    futuresSpec: {
      exchange: 'COMEX',
      contractCode: 'GCZ26',
      tickSize: 0.1,
      tickValue: 10.0,
      pointValue: 100,
      initialMargin: 11500,
      commissionPerSide: 2.35,
    },
  },
  {
    symbol: 'MGC',
    name: 'Micro Gold Futures (COMEX)',
    sector: 'MICRO FUTURES',
    assetClass: 'FUTURES',
    basePrice: 2684.5,
    annualDrift: 0.09,
    annualVol: 0.16,
    beta: 0.12,
    futuresSpec: {
      exchange: 'COMEX',
      contractCode: 'MGCZ26',
      tickSize: 0.1,
      tickValue: 1.0,
      pointValue: 10,
      initialMargin: 1150,
      commissionPerSide: 0.72,
    },
  },
  {
    symbol: 'CL',
    name: 'WTI Crude Oil Futures (NYMEX)',
    sector: 'ENERGY FUTURES',
    assetClass: 'FUTURES',
    basePrice: 71.45,
    annualDrift: 0.06,
    annualVol: 0.34,
    beta: 0.32,
    futuresSpec: {
      exchange: 'NYMEX',
      contractCode: 'CLF27',
      tickSize: 0.01,
      tickValue: 10.0,
      pointValue: 1000,
      initialMargin: 6900,
      commissionPerSide: 2.35,
    },
  },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', sector: 'BROAD INDEX', assetClass: 'ETF', basePrice: 594.2, annualDrift: 0.11, annualVol: 0.15, beta: 1.0 },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust Series 1', sector: 'TECH INDEX', assetClass: 'ETF', basePrice: 518.6, annualDrift: 0.15, annualVol: 0.21, beta: 1.24 },
  { symbol: 'IWM', name: 'iShares Russell 2000 ETF', sector: 'SMALL CAP', assetClass: 'ETF', basePrice: 228.4, annualDrift: 0.09, annualVol: 0.22, beta: 1.18 },
  { symbol: 'DIA', name: 'SPDR Dow Jones Industrial ETF', sector: 'BLUE CHIP', assetClass: 'ETF', basePrice: 441.2, annualDrift: 0.09, annualVol: 0.14, beta: 0.91 },
  { symbol: 'SMH', name: 'VanEck Semiconductor ETF', sector: 'SEMICONDUCTORS', assetClass: 'ETF', basePrice: 254.8, annualDrift: 0.22, annualVol: 0.33, beta: 1.54 },
  { symbol: 'XLF', name: 'Financial Select Sector SPDR', sector: 'FINANCIALS', assetClass: 'ETF', basePrice: 49.35, annualDrift: 0.11, annualVol: 0.19, beta: 1.06 },
  { symbol: 'GLD', name: 'SPDR Gold Shares', sector: 'COMMODITIES', assetClass: 'ETF', basePrice: 244.7, annualDrift: 0.08, annualVol: 0.14, beta: 0.12 },
  { symbol: 'TLT', name: 'iShares 20+ Year Treasury Bond', sector: 'FIXED INCOME', assetClass: 'ETF', basePrice: 89.6, annualDrift: 0.03, annualVol: 0.16, beta: -0.28 },
  { symbol: 'HYG', name: 'iShares iBoxx High Yield Corp Bond', sector: 'CREDIT', assetClass: 'ETF', basePrice: 79.4, annualDrift: 0.05, annualVol: 0.09, beta: 0.42 },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', sector: 'SEMICONDUCTORS', assetClass: 'EQUITY', basePrice: 138.4, annualDrift: 0.28, annualVol: 0.44, beta: 1.72 },
  { symbol: 'AAPL', name: 'Apple Inc.', sector: 'CONSUMER TECH', assetClass: 'EQUITY', basePrice: 248.1, annualDrift: 0.14, annualVol: 0.22, beta: 1.15 },
  { symbol: 'MSFT', name: 'Microsoft Corporation', sector: 'CLOUD SOFTWARE', assetClass: 'EQUITY', basePrice: 446.8, annualDrift: 0.16, annualVol: 0.23, beta: 1.12 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', sector: 'E-COMMERCE', assetClass: 'EQUITY', basePrice: 224.5, annualDrift: 0.18, annualVol: 0.29, beta: 1.28 },
  { symbol: 'META', name: 'Meta Platforms Inc.', sector: 'DIGITAL MEDIA', assetClass: 'EQUITY', basePrice: 612.3, annualDrift: 0.21, annualVol: 0.34, beta: 1.35 },
  { symbol: 'GOOGL', name: 'Alphabet Inc. Class A', sector: 'DIGITAL MEDIA', assetClass: 'EQUITY', basePrice: 192.6, annualDrift: 0.15, annualVol: 0.26, beta: 1.18 },
  { symbol: 'TSLA', name: 'Tesla Inc.', sector: 'AUTONOMOUS EV', assetClass: 'EQUITY', basePrice: 382.9, annualDrift: 0.22, annualVol: 0.52, beta: 1.85 },
  { symbol: 'AMD', name: 'Advanced Micro Devices Inc.', sector: 'SEMICONDUCTORS', assetClass: 'EQUITY', basePrice: 146.2, annualDrift: 0.2, annualVol: 0.46, beta: 1.65 },
  { symbol: 'AVGO', name: 'Broadcom Inc.', sector: 'SEMICONDUCTORS', assetClass: 'EQUITY', basePrice: 228.9, annualDrift: 0.24, annualVol: 0.36, beta: 1.44 },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'MONEY CENTER BANK', assetClass: 'EQUITY', basePrice: 242.7, annualDrift: 0.12, annualVol: 0.21, beta: 1.08 },
  { symbol: 'GS', name: 'Goldman Sachs Group Inc.', sector: 'INVESTMENT BANK', assetClass: 'EQUITY', basePrice: 584.1, annualDrift: 0.13, annualVol: 0.25, beta: 1.24 },
  { symbol: 'NFLX', name: 'Netflix Inc.', sector: 'STREAMING MEDIA', assetClass: 'EQUITY', basePrice: 912.4, annualDrift: 0.19, annualVol: 0.35, beta: 1.22 },
  { symbol: 'BTC-USD', name: 'Bitcoin Spot Index', sector: 'DIGITAL ASSETS', assetClass: 'CRYPTO', basePrice: 96420.0, annualDrift: 0.35, annualVol: 0.58, beta: 1.42 },
  { symbol: 'ETH-USD', name: 'Ethereum Spot Index', sector: 'DIGITAL ASSETS', assetClass: 'CRYPTO', basePrice: 3680.0, annualDrift: 0.32, annualVol: 0.64, beta: 1.56 },
  { symbol: 'SOL-USD', name: 'Solana Spot Index', sector: 'DIGITAL ASSETS', assetClass: 'CRYPTO', basePrice: 218.5, annualDrift: 0.38, annualVol: 0.78, beta: 1.78 },
  // Spot Forex Majors & Crosses (Free Yahoo FX + ECB Frankfurter Reference)
  {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar Spot',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 1.0845,
    annualDrift: 0.0,
    annualVol: 0.075,
    beta: -0.18,
    forexSpec: { base: 'EUR', quote: 'USD', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.4, pipValueUsdPerLot: 10.0 },
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar Spot',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 1.269,
    annualDrift: 0.0,
    annualVol: 0.088,
    beta: -0.15,
    forexSpec: { base: 'GBP', quote: 'USD', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.6, pipValueUsdPerLot: 10.0 },
  },
  {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen Spot',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 153.4,
    annualDrift: 0.02,
    annualVol: 0.098,
    beta: 0.22,
    forexSpec: { base: 'USD', quote: 'JPY', pipSize: 0.01, decimals: 3, standardLotUnits: 100000, typicalSpreadPips: 0.5, pipValueUsdPerLot: 6.52 },
  },
  {
    symbol: 'USDCHF',
    name: 'US Dollar / Swiss Franc Spot',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 0.884,
    annualDrift: 0.0,
    annualVol: 0.072,
    beta: -0.12,
    forexSpec: { base: 'USD', quote: 'CHF', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.7, pipValueUsdPerLot: 11.31 },
  },
  {
    symbol: 'AUDUSD',
    name: 'Australian Dollar / US Dollar',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 0.6485,
    annualDrift: 0.01,
    annualVol: 0.105,
    beta: 0.34,
    forexSpec: { base: 'AUD', quote: 'USD', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.6, pipValueUsdPerLot: 10.0 },
  },
  {
    symbol: 'USDCAD',
    name: 'US Dollar / Canadian Dollar',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 1.402,
    annualDrift: 0.0,
    annualVol: 0.068,
    beta: -0.24,
    forexSpec: { base: 'USD', quote: 'CAD', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.8, pipValueUsdPerLot: 7.13 },
  },
  {
    symbol: 'NZDUSD',
    name: 'New Zealand Dollar / US Dollar',
    sector: 'FX MAJORS',
    assetClass: 'FOREX',
    basePrice: 0.59,
    annualDrift: 0.0,
    annualVol: 0.11,
    beta: 0.31,
    forexSpec: { base: 'NZD', quote: 'USD', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.9, pipValueUsdPerLot: 10.0 },
  },
  {
    symbol: 'EURGBP',
    name: 'Euro / British Pound Cross',
    sector: 'FX CROSSES',
    assetClass: 'FOREX',
    basePrice: 0.8545,
    annualDrift: 0.0,
    annualVol: 0.056,
    beta: -0.05,
    forexSpec: { base: 'EUR', quote: 'GBP', pipSize: 0.0001, decimals: 5, standardLotUnits: 100000, typicalSpreadPips: 0.8, pipValueUsdPerLot: 12.69 },
  },
  {
    symbol: 'EURJPY',
    name: 'Euro / Japanese Yen Cross',
    sector: 'FX CROSSES',
    assetClass: 'FOREX',
    basePrice: 166.35,
    annualDrift: 0.01,
    annualVol: 0.102,
    beta: 0.28,
    forexSpec: { base: 'EUR', quote: 'JPY', pipSize: 0.01, decimals: 3, standardLotUnits: 100000, typicalSpreadPips: 1.0, pipValueUsdPerLot: 6.52 },
  },
  {
    symbol: 'GBPJPY',
    name: 'British Pound / Japanese Yen',
    sector: 'FX CROSSES',
    assetClass: 'FOREX',
    basePrice: 194.65,
    annualDrift: 0.01,
    annualVol: 0.118,
    beta: 0.32,
    forexSpec: { base: 'GBP', quote: 'JPY', pipSize: 0.01, decimals: 3, standardLotUnits: 100000, typicalSpreadPips: 1.4, pipValueUsdPerLot: 6.52 },
  },
  {
    symbol: 'DXY',
    name: 'US Dollar Index (ICE)',
    sector: 'FX INDEX',
    assetClass: 'INDEX',
    basePrice: 106.45,
    annualDrift: 0.0,
    annualVol: 0.072,
    beta: -0.35,
  },
];

// Helper to preserve exact decimal/pip precision across futures, FX, and equities
export function roundAssetPrice(asset: UniverseAsset | undefined, val: number): number {
  if (asset?.forexSpec) {
    return Number(val.toFixed(asset.forexSpec.decimals));
  }
  if (asset?.futuresSpec) {
    const t = asset.futuresSpec.tickSize;
    return Number((Math.round(val / t) * t).toFixed(2));
  }
  return Number(val.toFixed(2));
}

// Strict allowlist mapping our terminal symbols to Yahoo Finance public ticker symbols (prevents SSRF)
const YAHOO_SYMBOL_MAP: Record<string, string> = {
  ES: 'ES=F',
  MES: 'MES=F',
  NQ: 'NQ=F',
  MNQ: 'MNQ=F',
  RTY: 'RTY=F',
  M2K: 'M2K=F',
  YM: 'YM=F',
  GC: 'GC=F',
  MGC: 'MGC=F',
  CL: 'CL=F',
  SPY: 'SPY',
  QQQ: 'QQQ',
  IWM: 'IWM',
  DIA: 'DIA',
  SMH: 'SMH',
  XLF: 'XLF',
  GLD: 'GLD',
  TLT: 'TLT',
  HYG: 'HYG',
  NVDA: 'NVDA',
  AAPL: 'AAPL',
  MSFT: 'MSFT',
  AMZN: 'AMZN',
  META: 'META',
  GOOGL: 'GOOGL',
  TSLA: 'TSLA',
  AMD: 'AMD',
  AVGO: 'AVGO',
  JPM: 'JPM',
  GS: 'GS',
  NFLX: 'NFLX',
  'BTC-USD': 'BTC-USD',
  'ETH-USD': 'ETH-USD',
  'SOL-USD': 'SOL-USD',
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'USDJPY=X',
  USDCHF: 'USDCHF=X',
  AUDUSD: 'AUDUSD=X',
  USDCAD: 'USDCAD=X',
  NZDUSD: 'NZDUSD=X',
  EURGBP: 'EURGBP=X',
  EURJPY: 'EURJPY=X',
  GBPJPY: 'GBPJPY=X',
  DXY: 'DX-Y.NYB',
};

const etDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const etDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatEtBarDate(tsMs: number, timeframe: '1D' | '1H' | '15M'): string {
  if (timeframe === '1D') {
    return etDateFormatter.format(new Date(tsMs));
  }
  const parts = etDateTimeFormatter.formatToParts(new Date(tsMs));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const hh = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}`;
}

// Seeded PRNG (Mulberry32) for deterministic fallback datasets
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSymbol(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function gaussianPair(rng: () => number): [number, number] {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const mag = Math.sqrt(-2.0 * Math.log(u1));
  return [mag * Math.cos(2.0 * Math.PI * u2), mag * Math.sin(2.0 * Math.PI * u2)];
}

function getMarketFactorSeries(barsCount: number, timeframe: '1D' | '1H' | '15M'): number[] {
  const rng = createRng(hashSymbol(`MARKET_FACTOR_${timeframe}`));
  const shocks: number[] = [];
  let volState = 1.0;
  for (let i = 0; i < barsCount; i++) {
    const [z1, z2] = gaussianPair(rng);
    const regimeWave = 0.25 * Math.sin((i / barsCount) * Math.PI * 5);
    volState = Math.max(0.55, Math.min(2.4, 0.92 * volState + 0.08 * Math.abs(z2) * 1.25));
    shocks.push(z1 * volState + regimeWave * 0.12);
  }
  return shocks;
}

// Compute NY RTH session timestamps going backward from the most recent trading day
function buildNySessionTimestamps(
  count: number,
  timeframe: '1D' | '1H' | '15M',
  isCrypto: boolean
): number[] {
  const slots: number[] = [];
  // Anchor to today's UTC date midnight (normalized around recent trading calendar)
  const now = new Date();
  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (timeframe === '1D') {
    while (slots.length < count) {
      const dow = cursor.getUTCDay();
      if (isCrypto || (dow !== 0 && dow !== 6)) {
        // 16:00 ET close (~21:00 UTC in winter / 20:00 UTC in summer)
        slots.push(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), 21, 0, 0));
      }
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    return slots.reverse();
  }

  // Determine ET->UTC offset roughly (+5h standard, +4h DST Mar-Nov)
  const isDst = (d: Date) => {
    const m = d.getUTCMonth() + 1;
    return m >= 3 && m <= 11;
  };

  if (timeframe === '1H') {
    const hourSlotsMin = [9 * 60 + 30, 10 * 60 + 30, 11 * 60 + 30, 12 * 60 + 30, 13 * 60 + 30, 14 * 60 + 30, 15 * 60 + 30];
    while (slots.length < count) {
      const dow = cursor.getUTCDay();
      if (isCrypto || (dow !== 0 && dow !== 6)) {
        const offsetMin = isDst(cursor) ? 240 : 300;
        for (let k = hourSlotsMin.length - 1; k >= 0 && slots.length < count; k--) {
          const utcMin = hourSlotsMin[k] + offsetMin;
          const ts = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), 0, utcMin, 0);
          slots.push(ts);
        }
      }
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    return slots.reverse();
  }

  // 15M NY Regular Trading Hours: 09:30 to 15:45 ET (26 candles/day)
  const minSlots: number[] = [];
  for (let m = 9 * 60 + 30; m <= 15 * 60 + 45; m += 15) {
    minSlots.push(m);
  }
  while (slots.length < count) {
    const dow = cursor.getUTCDay();
    if (isCrypto || (dow !== 0 && dow !== 6)) {
      const offsetMin = isDst(cursor) ? 240 : 300;
      for (let k = minSlots.length - 1; k >= 0 && slots.length < count; k--) {
        const utcMin = minSlots[k] + offsetMin;
        const ts = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), 0, utcMin, 0);
        slots.push(ts);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return slots.reverse();
}

const historicalCache = new Map<string, OHLCVBar[]>();

export function generateHistoricalBars(
  symbol: string,
  timeframe: '1D' | '1H' | '15M' = '1D',
  limit = 500
): OHLCVBar[] {
  const upper = symbol.toUpperCase();
  const asset = UNIVERSE_ASSETS.find((a) => a.symbol === upper) ?? {
    symbol: upper,
    name: `${upper} Equity`,
    sector: 'CUSTOM',
    assetClass: 'EQUITY' as const,
    basePrice: 125.0,
    annualDrift: 0.12,
    annualVol: 0.26,
    beta: 1.05,
  };

  // Include quantized basePrice in cache key so live anchor updates propagate
  const key = `${upper}_${timeframe}_${limit}_${asset.forexSpec ? Math.round(asset.basePrice * 100000) : Math.round(asset.basePrice * 100)}`;
  const cached = historicalCache.get(key);
  if (cached) return cached;

  const barsPerYear = timeframe === '1D' ? 252 : timeframe === '1H' ? 252 * 6.5 : 252 * 26;
  const dt = 1 / barsPerYear;

  const marketShocks = getMarketFactorSeries(limit, timeframe);
  const rng = createRng(hashSymbol(`${upper}_${timeframe}_IDIO`));
  const timestamps = buildNySessionTimestamps(limit, timeframe, asset.assetClass === 'CRYPTO');
  const bars: OHLCVBar[] = [];

  const rawCloses: number[] = [100];
  let price = 100;
  for (let i = 1; i < limit; i++) {
    const [idioZ] = gaussianPair(rng);
    const mShock = marketShocks[i];
    const mWeight = Math.min(0.85, Math.abs(asset.beta) * 0.48);
    const mSign = asset.beta >= 0 ? 1 : -1;
    const idioWeight = Math.sqrt(Math.max(0.15, 1 - mWeight * mWeight));
    const combinedZ = mSign * mWeight * mShock + idioWeight * idioZ;

    const cycle = Math.sin(i / 28) * 0.0007;
    const logRet =
      (asset.annualDrift - 0.5 * asset.annualVol * asset.annualVol) * dt +
      asset.annualVol * Math.sqrt(dt) * combinedZ +
      cycle;
    price = price * Math.exp(logRet);
    rawCloses.push(price);
  }

  const scaleFactor = asset.basePrice / rawCloses[rawCloses.length - 1];

  const snapPrice = (val: number) => roundAssetPrice(asset, val);

  for (let i = 0; i < limit; i++) {
    const ts = timestamps[i];
    const dateStr = formatEtBarDate(ts, timeframe);
    const isNyOpenBar = timeframe !== '1D' && dateStr.endsWith('09:30');

    const close = snapPrice(rawCloses[i] * scaleFactor);
    const prevClose =
      i === 0 ? snapPrice(close * (1 - 0.002)) : snapPrice(rawCloses[i - 1] * scaleFactor);
    const [g1, g2] = gaussianPair(rng);
    const openGapScale = isNyOpenBar ? 0.55 : 0.22;
    const gap = 1 + g1 * asset.annualVol * Math.sqrt(dt) * openGapScale;
    const open = snapPrice(prevClose * gap);
    const wickScale = isNyOpenBar ? 1.35 : 0.85;
    const rangeSpread = Math.abs(g2) * asset.annualVol * Math.sqrt(dt) * wickScale;
    const high = snapPrice(Math.max(open, close) * (1 + rangeSpread));
    const low = snapPrice(Math.min(open, close) * Math.max(0.92, 1 - rangeSpread));

    const baseVol =
      asset.assetClass === 'CRYPTO'
        ? 28_500
        : asset.symbol === 'ES' || asset.symbol === 'NQ'
        ? 1_850_000
        : asset.symbol === 'MES' || asset.symbol === 'MNQ'
        ? 1_240_000
        : asset.symbol === 'SPY'
        ? 68_400_000
        : 18_200_000;
    const volBoost = (isNyOpenBar ? 1.85 : 1) + Math.abs((close - open) / Math.max(0.01, open)) * 38;
    const volume = Math.round(
      (baseVol / (timeframe === '1D' ? 1 : timeframe === '1H' ? 7 : 26)) * volBoost * (0.7 + rng() * 0.6)
    );

    bars.push({
      timestamp: ts,
      date: dateStr,
      open,
      high,
      low,
      close,
      volume,
    });
  }

  historicalCache.set(key, bars);
  return bars;
}

// Cached Yahoo Finance public bars & quotes (strictly allowlisted symbols)
const yahooBarsCache = new Map<string, { bars: OHLCVBar[]; fetchedAt: number }>();

export async function fetchYahooHistoricalBars(
  symbol: string,
  timeframe: '1D' | '1H' | '15M',
  limit = 400
): Promise<OHLCVBar[] | null> {
  const upper = symbol.toUpperCase();
  const yahooSym = YAHOO_SYMBOL_MAP[upper];
  if (!yahooSym) return null;

  const cacheKey = `${upper}_${timeframe}`;
  const cached = yahooBarsCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 90_000) {
    return cached.bars.slice(-limit);
  }

  const interval = timeframe === '1D' ? '1d' : timeframe === '1H' ? '60m' : '15m';
  const range = timeframe === '1D' ? '2y' : timeframe === '1H' ? '3mo' : '1mo';
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSym
  )}?interval=${interval}&range=${range}&includePrePost=false`;

  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IRIDIUM663QuantLab/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;

    const json = (await resp.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: (number | null)[];
              high?: (number | null)[];
              low?: (number | null)[];
              close?: (number | null)[];
              volume?: (number | null)[];
            }>;
          };
        }>;
      };
    };

    const result = json.chart?.result?.[0];
    const tsList = result?.timestamp;
    const q = result?.indicators?.quote?.[0];
    if (!tsList || !q || !q.close || tsList.length < 25) return null;

    const asset = UNIVERSE_ASSETS.find((a) => a.symbol === upper);
    const snap = (v: number) => roundAssetPrice(asset, v);

    const parsed: OHLCVBar[] = [];
    for (let i = 0; i < tsList.length; i++) {
      const c = q.close[i];
      const o = q.open?.[i];
      const h = q.high?.[i];
      const l = q.low?.[i];
      const v = q.volume?.[i];
      if (
        c === null ||
        c === undefined ||
        !Number.isFinite(c) ||
        o === null ||
        o === undefined ||
        h === null ||
        h === undefined ||
        l === null ||
        l === undefined
      ) {
        continue;
      }
      const tsMs = tsList[i] * 1000;
      parsed.push({
        timestamp: tsMs,
        date: formatEtBarDate(tsMs, timeframe),
        open: snap(o),
        high: snap(h),
        low: snap(l),
        close: snap(c),
        volume: Math.max(0, Math.round(v ?? 0)),
      });
    }

    if (parsed.length < 25) return null;
    yahooBarsCache.set(cacheKey, { bars: parsed, fetchedAt: Date.now() });

    // Also keep asset anchor synced to latest real close
    if (asset && parsed.length > 0) {
      asset.basePrice = parsed[parsed.length - 1].close;
    }

    return parsed.slice(-limit);
  } catch {
    return null;
  }
}

export class LiveSimulatorFeed {
  private quotes = new Map<string, QuoteTick>();
  private rng = createRng(991731);
  private liveSyncActive = false;
  private lastSyncAt = 0;

  constructor() {
    for (const asset of UNIVERSE_ASSETS) {
      const bars = generateHistoricalBars(asset.symbol, '1D', 100);
      const lastBar = bars[bars.length - 1];
      const prevBar = bars[bars.length - 2] ?? lastBar;
      const spread = asset.forexSpec
        ? asset.forexSpec.pipSize * asset.forexSpec.typicalSpreadPips
        : asset.futuresSpec
        ? asset.futuresSpec.tickSize
        : Math.max(0.01, Number((lastBar.close * 0.0003).toFixed(2)));
      const change = roundAssetPrice(asset, lastBar.close - prevBar.close);
      const changePct = Number(((change / Math.max(1e-9, prevBar.close)) * 100).toFixed(2));

      this.quotes.set(asset.symbol, {
        symbol: asset.symbol,
        bid: roundAssetPrice(asset, lastBar.close - (asset.futuresSpec ? 0 : spread / 2)),
        ask: roundAssetPrice(asset, lastBar.close + (asset.futuresSpec ? spread : spread / 2)),
        last: roundAssetPrice(asset, lastBar.close),
        bidSize: Math.floor(200 + this.rng() * 1400),
        askSize: Math.floor(200 + this.rng() * 1400),
        change,
        changePct,
        volume: lastBar.volume,
        vwap: roundAssetPrice(asset, (lastBar.high + lastBar.low + lastBar.close) / 3),
        timestamp: Date.now(),
        provider: 'SIMULATOR',
        feedSource: 'SIMULATOR',
      });
    }

    // Kick off non-blocking real quote sync on boot & refresh every 35s
    void this.syncRealQuotes();
    setInterval(() => {
      void this.syncRealQuotes();
    }, 35_000);
  }

  public async syncRealQuotes(): Promise<void> {
    if (this.liveSyncActive) return;
    this.liveSyncActive = true;
    try {
      // Sync priority symbols first, plus staggered rest of universe
      const symbols = UNIVERSE_ASSETS.map((a) => a.symbol);
      const batchSize = 8;
      let anyLive = false;

      for (let i = 0; i < symbols.length; i += batchSize) {
        const batch = symbols.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (sym) => {
            const yahooSym = YAHOO_SYMBOL_MAP[sym];
            if (!yahooSym) return;
            try {
              const resp = await fetch(
                `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
                  yahooSym
                )}?interval=1d&range=5d`,
                {
                  headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; IRIDIUM663QuantLab/1.0)',
                    Accept: 'application/json',
                  },
                  signal: AbortSignal.timeout(3500),
                }
              );
              if (!resp.ok) return;
              const json = (await resp.json()) as {
                chart?: {
                  result?: Array<{
                    meta?: {
                      regularMarketPrice?: number;
                      chartPreviousClose?: number;
                      previousClose?: number;
                      regularMarketVolume?: number;
                    };
                  }>;
                };
              };
              const meta = json.chart?.result?.[0]?.meta;
              const px = meta?.regularMarketPrice;
              if (!px || !Number.isFinite(px) || px <= 0) return;

              anyLive = true;
              const asset = UNIVERSE_ASSETS.find((a) => a.symbol === sym);
              const snappedLast = roundAssetPrice(asset, px);
              if (asset) asset.basePrice = snappedLast;

              const prevClose = meta?.previousClose ?? meta?.chartPreviousClose ?? px;
              const spread = asset?.forexSpec
                ? asset.forexSpec.pipSize * asset.forexSpec.typicalSpreadPips
                : asset?.futuresSpec
                ? asset.futuresSpec.tickSize
                : Math.max(0.01, Number((snappedLast * (asset?.assetClass === 'CRYPTO' ? 0.0005 : 0.0002)).toFixed(2)));
              const change = roundAssetPrice(asset, snappedLast - prevClose);
              const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

              const existing = this.quotes.get(sym);
              this.quotes.set(sym, {
                symbol: sym,
                bid: roundAssetPrice(asset, snappedLast - (asset?.futuresSpec ? 0 : spread / 2)),
                ask: roundAssetPrice(asset, snappedLast + (asset?.futuresSpec ? spread : spread / 2)),
                last: snappedLast,
                bidSize: existing?.bidSize ?? 450,
                askSize: existing?.askSize ?? 420,
                change,
                changePct,
                volume: meta?.regularMarketVolume ?? existing?.volume ?? 100_000,
                vwap: snappedLast,
                timestamp: Date.now(),
                provider: 'SIMULATOR',
                feedSource: 'YAHOO_PUBLIC',
              });
            } catch {
              // Keep existing quote silently if network blocked
            }
          })
        );
      }

      if (anyLive) {
        this.lastSyncAt = Date.now();
      }
    } finally {
      this.liveSyncActive = false;
    }
  }

  public getFeedSource(): 'YAHOO_PUBLIC' | 'SIMULATOR' {
    return this.lastSyncAt > 0 && Date.now() - this.lastSyncAt < 120_000 ? 'YAHOO_PUBLIC' : 'SIMULATOR';
  }

  private externalTickAt = new Map<string, number>();

  public applyExternalQuote(input: {
    symbol: string;
    last: number;
    bid?: number;
    ask?: number;
    bidSize?: number;
    askSize?: number;
    volume?: number;
    vwap?: number;
  }): QuoteTick | null {
    const sym = input.symbol.toUpperCase();
    const asset = UNIVERSE_ASSETS.find((a) => a.symbol === sym);
    if (!asset) return null;
    if (!Number.isFinite(input.last) || input.last <= 0) return null;

    const existing = this.quotes.get(sym);
    const snap = (v: number) => roundAssetPrice(asset, v);
    const last = snap(input.last);
    const tickSz = asset.forexSpec
      ? asset.forexSpec.pipSize
      : asset.futuresSpec?.tickSize ?? Math.max(0.01, Number((last * 0.0002).toFixed(2)));
    const bid =
      input.bid !== undefined && Number.isFinite(input.bid) && input.bid > 0
        ? snap(input.bid)
        : snap(last - tickSz);
    const ask =
      input.ask !== undefined && Number.isFinite(input.ask) && input.ask > 0
        ? snap(input.ask)
        : snap(last + tickSz);
    const prevClose = existing ? existing.last - existing.change : last;
    const change = roundAssetPrice(asset, last - prevClose);
    const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

    asset.basePrice = last;
    const now = Date.now();
    this.externalTickAt.set(sym, now);

    const updated: QuoteTick = {
      symbol: sym,
      bid,
      ask: Math.max(bid, ask),
      last,
      bidSize:
        input.bidSize !== undefined && Number.isFinite(input.bidSize) && input.bidSize >= 0
          ? Math.round(input.bidSize)
          : existing?.bidSize ?? 120,
      askSize:
        input.askSize !== undefined && Number.isFinite(input.askSize) && input.askSize >= 0
          ? Math.round(input.askSize)
          : existing?.askSize ?? 120,
      change,
      changePct,
      volume:
        input.volume !== undefined && Number.isFinite(input.volume) && input.volume >= 0
          ? Math.round(input.volume)
          : (existing?.volume ?? 0) + 1,
      vwap:
        input.vwap !== undefined && Number.isFinite(input.vwap) && input.vwap > 0
          ? snap(input.vwap)
          : existing?.vwap ?? last,
      timestamp: now,
      provider: 'RITHMIC_FEED',
      feedSource: 'RITHMIC',
    };
    this.quotes.set(sym, updated);
    return updated;
  }

  public stepAll(): QuoteTick[] {
    const marketPulse = (this.rng() - 0.5) * 0.0009;
    const now = Date.now();
    const out: QuoteTick[] = [];
    const liveFeed = this.getFeedSource();

    for (const asset of UNIVERSE_ASSETS) {
      const q = this.quotes.get(asset.symbol)!;
      const lastExt = this.externalTickAt.get(asset.symbol) ?? 0;
      if (lastExt > 0 && now - lastExt < 15_000) {
        // Keep real Rithmic quote authoritative while bridge is streaming
        out.push(q);
        continue;
      }

      const prevClose = q.last - q.change;
      // Tighter micro-tick oscillation around real market anchor when YAHOO_PUBLIC is live
      const volScale = liveFeed === 'YAHOO_PUBLIC' ? 0.35 : 1.6;
      const shock =
        asset.beta * marketPulse * (liveFeed === 'YAHOO_PUBLIC' ? 0.25 : 1) +
        (this.rng() - 0.5) * (asset.annualVol / Math.sqrt(252 * 390)) * volScale;
      const revert = ((asset.basePrice - q.last) / Math.max(0.0001, asset.basePrice)) * (liveFeed === 'YAHOO_PUBLIC' ? 0.18 : 0.004);
      const rawNext = Math.max(asset.forexSpec ? 0.05 : 0.5, q.last * (1 + shock + revert));
      const nextLast = roundAssetPrice(asset, rawNext);
      const spread = asset.forexSpec
        ? asset.forexSpec.pipSize * asset.forexSpec.typicalSpreadPips
        : asset.futuresSpec
        ? asset.futuresSpec.tickSize
        : Math.max(0.01, Number((nextLast * (asset.assetClass === 'CRYPTO' ? 0.0005 : 0.00025)).toFixed(2)));
      const change = roundAssetPrice(asset, nextLast - prevClose);
      const changePct = Number(((change / Math.max(0.0001, prevClose)) * 100).toFixed(2));
      const volDelta = Math.floor(this.rng() * (asset.assetClass === 'CRYPTO' ? 10 : 2500));

      const updated: QuoteTick = {
        symbol: asset.symbol,
        bid: roundAssetPrice(asset, nextLast - (asset.futuresSpec ? 0 : spread / 2)),
        ask: roundAssetPrice(asset, nextLast + (asset.futuresSpec ? spread : spread / 2)),
        last: nextLast,
        bidSize: Math.floor(100 + this.rng() * 1800),
        askSize: Math.floor(100 + this.rng() * 1800),
        change,
        changePct,
        volume: q.volume + volDelta,
        vwap: roundAssetPrice(asset, (q.vwap * 0.98) + nextLast * 0.02),
        timestamp: now,
        provider: 'SIMULATOR',
        feedSource: q.feedSource === 'RITHMIC' ? liveFeed : q.feedSource ?? liveFeed,
      };
      this.quotes.set(asset.symbol, updated);
      out.push(updated);
    }

    return out;
  }

  public getQuotes(): QuoteTick[] {
    return Array.from(this.quotes.values());
  }

  public getQuote(symbol: string): QuoteTick | undefined {
    return this.quotes.get(symbol.toUpperCase());
  }
}
