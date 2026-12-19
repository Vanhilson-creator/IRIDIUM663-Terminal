export type ChartType = 'CANDLE' | 'HOLLOW' | 'OHLC' | 'HEIKIN' | 'LINE' | 'AREA';

export type DrawTool =
  | 'CURSOR'
  | 'TREND'
  | 'RAY'
  | 'HLINE'
  | 'VLINE'
  | 'RECT'
  | 'CHANNEL'
  | 'FIB'
  | 'LONG'
  | 'SHORT'
  | 'MEASURE'
  | 'TEXT';

export type LineStyle = 'SOLID' | 'DASHED' | 'DOTTED';
export type GridStyle = 'DASHED' | 'SOLID' | 'OFF';
export type WatermarkMode = 'BRAND' | 'SYMBOL' | 'BOTH';

export interface DrawAnchor {
  idx: number;
  price: number;
  time?: number;
}

export interface DrawingStyleProps {
  color?: string;
  lineWidth?: number;
  lineStyle?: LineStyle;
  fillOpacity?: number;
  locked?: boolean;
  hidden?: boolean;
  label?: string;
  extendRight?: boolean;
  fontSize?: number;
}

export type ChartDrawing =
  | ({ id: string; kind: 'TREND'; a: DrawAnchor; b: DrawAnchor; color: string } & DrawingStyleProps)
  | ({ id: string; kind: 'RAY'; a: DrawAnchor; b: DrawAnchor; color: string } & DrawingStyleProps)
  | ({ id: string; kind: 'HLINE'; price: number; color: string; label?: string } & DrawingStyleProps)
  | ({ id: string; kind: 'VLINE'; idx: number; time?: number; color: string } & DrawingStyleProps)
  | ({ id: string; kind: 'RECT'; a: DrawAnchor; b: DrawAnchor; color: string } & DrawingStyleProps)
  | ({ id: string; kind: 'CHANNEL'; a: DrawAnchor; b: DrawAnchor; heightPrice: number; color: string } & DrawingStyleProps)
  | ({ id: string; kind: 'FIB'; a: DrawAnchor; b: DrawAnchor } & DrawingStyleProps)
  | ({ id: string; kind: 'MEASURE'; a: DrawAnchor; b: DrawAnchor } & DrawingStyleProps)
  | ({
      id: string;
      kind: 'POSITION';
      side: 'LONG' | 'SHORT';
      entryIdx: number;
      entryTime?: number;
      endIdx: number;
      entryPrice: number;
      targetPrice: number;
      stopPrice: number;
      accountSize?: number;
      riskPct?: number;
    } & DrawingStyleProps)
  | ({ id: string; kind: 'TEXT'; anchor: DrawAnchor; text: string; color: string } & DrawingStyleProps);

export type DragHandle =
  | { drawingId: string; part: 'A' | 'B' | 'LINE' | 'TARGET' | 'STOP' | 'ENTRY' | 'END' | 'CH_HEIGHT' };

export type ChartThemeId = 'BLOOMBERG' | 'WALLST' | 'MIDNIGHT' | 'HIGH_CONTRAST' | 'LIGHT_PAPER';

export interface ChartSettings {
  themeId: ChartThemeId;
  bgColor: string;
  axisBgColor: string;
  axisTextColor: string;
  borderColor: string;
  gridColor: string;
  gridStyle: GridStyle;
  bullColor: string;
  bearColor: string;
  wickUpColor: string;
  wickDownColor: string;
  lineColor: string;
  crosshairColor: string;
  crosshairStyle: LineStyle;
  showVolume: boolean;
  volumeOpacity: number;
  showWatermark: boolean;
  watermarkMode: WatermarkMode;
  watermarkColor: string;
  watermarkOpacity: number;
  watermarkSize: 'SM' | 'MD' | 'LG' | 'XL';
  showCornerBrand: boolean;
  cornerBrandColor: string;
  showPriceLine: boolean;
  showHighLowTags: boolean;
  showSessionLines: boolean;
  percentScale: boolean;
  emaFastColor: string;
  emaSlowColor: string;
}

export const CHART_THEME_PRESETS: Record<
  ChartThemeId,
  { label: string; desc: string; patch: Partial<ChartSettings> }
> = {
  BLOOMBERG: {
    label: 'Bloomberg Amber',
    desc: 'Obsidian desk, amber grid & crisp institutional candles',
    patch: {
      themeId: 'BLOOMBERG',
      bgColor: '#020305',
      axisBgColor: '#07090D',
      axisTextColor: '#CBD5E1',
      borderColor: '#2B313C',
      gridColor: '#1E2126',
      gridStyle: 'DASHED',
      bullColor: '#00C853',
      bearColor: '#FF3B30',
      wickUpColor: '#00C853',
      wickDownColor: '#FF3B30',
      lineColor: '#FF9900',
      crosshairColor: '#FF9900',
      crosshairStyle: 'DASHED',
      watermarkColor: '#FF9900',
      cornerBrandColor: '#FF9900',
      emaFastColor: '#38BDF8',
      emaSlowColor: '#FF9900',
    },
  },
  WALLST: {
    label: 'Wall St. Classic',
    desc: 'Deep slate terminal with emerald & coral candles',
    patch: {
      themeId: 'WALLST',
      bgColor: '#070A0F',
      axisBgColor: '#0C1118',
      axisTextColor: '#94A3B8',
      borderColor: '#1F2937',
      gridColor: '#131B26',
      gridStyle: 'DASHED',
      bullColor: '#089981',
      bearColor: '#F23645',
      wickUpColor: '#089981',
      wickDownColor: '#F23645',
      lineColor: '#38BDF8',
      crosshairColor: '#94A3B8',
      crosshairStyle: 'DASHED',
      watermarkColor: '#FF9900',
      cornerBrandColor: '#FF9900',
      emaFastColor: '#2962FF',
      emaSlowColor: '#FF9800',
    },
  },
  MIDNIGHT: {
    label: 'Midnight Desk',
    desc: 'Deep navy canvas with sky & amber contrast',
    patch: {
      themeId: 'MIDNIGHT',
      bgColor: '#040914',
      axisBgColor: '#081224',
      axisTextColor: '#93C5FD',
      borderColor: '#1E3A5F',
      gridColor: '#10213A',
      gridStyle: 'SOLID',
      bullColor: '#10B981',
      bearColor: '#EF4444',
      wickUpColor: '#34D399',
      wickDownColor: '#F87171',
      lineColor: '#38BDF8',
      crosshairColor: '#38BDF8',
      crosshairStyle: 'DASHED',
      watermarkColor: '#FF9900',
      cornerBrandColor: '#FF9900',
      emaFastColor: '#38BDF8',
      emaSlowColor: '#FBBF24',
    },
  },
  HIGH_CONTRAST: {
    label: 'High Contrast',
    desc: 'Pure black screen for maximum desk visibility',
    patch: {
      themeId: 'HIGH_CONTRAST',
      bgColor: '#000000',
      axisBgColor: '#0A0A0A',
      axisTextColor: '#F3F4F6',
      borderColor: '#404040',
      gridColor: '#1F1F1F',
      gridStyle: 'DASHED',
      bullColor: '#00E676',
      bearColor: '#FF1744',
      wickUpColor: '#00E676',
      wickDownColor: '#FF1744',
      lineColor: '#FFD400',
      crosshairColor: '#FFD400',
      crosshairStyle: 'SOLID',
      watermarkColor: '#FF9900',
      cornerBrandColor: '#FF9900',
      emaFastColor: '#00B0FF',
      emaSlowColor: '#FF9100',
    },
  },
  LIGHT_PAPER: {
    label: 'Institutional Paper',
    desc: 'Crisp light research print palette',
    patch: {
      themeId: 'LIGHT_PAPER',
      bgColor: '#F4F5F7',
      axisBgColor: '#E8EBF0',
      axisTextColor: '#1F2937',
      borderColor: '#CBD5E1',
      gridColor: '#DCE1E8',
      gridStyle: 'SOLID',
      bullColor: '#047857',
      bearColor: '#DC2626',
      wickUpColor: '#047857',
      wickDownColor: '#DC2626',
      lineColor: '#0369A1',
      crosshairColor: '#334155',
      crosshairStyle: 'DASHED',
      watermarkColor: '#D97706',
      cornerBrandColor: '#C2410C',
      emaFastColor: '#1D4ED8',
      emaSlowColor: '#D97706',
    },
  },
};

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  themeId: 'BLOOMBERG',
  bgColor: '#020305',
  axisBgColor: '#07090D',
  axisTextColor: '#CBD5E1',
  borderColor: '#2B313C',
  gridColor: '#1E2126',
  gridStyle: 'DASHED',
  bullColor: '#00C853',
  bearColor: '#FF3B30',
  wickUpColor: '#00C853',
  wickDownColor: '#FF3B30',
  lineColor: '#FF9900',
  crosshairColor: '#FF9900',
  crosshairStyle: 'DASHED',
  showVolume: true,
  volumeOpacity: 0.42,
  showWatermark: true,
  watermarkMode: 'BOTH',
  watermarkColor: '#FF9900',
  watermarkOpacity: 0.14,
  watermarkSize: 'LG',
  showCornerBrand: true,
  cornerBrandColor: '#FF9900',
  showPriceLine: true,
  showHighLowTags: true,
  showSessionLines: true,
  percentScale: false,
  emaFastColor: '#38BDF8',
  emaSlowColor: '#FF9900',
};

const SETTINGS_STORAGE_KEY = 'iridium663_chart_settings_v1';

export function loadChartSettings(): ChartSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_CHART_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CHART_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_CHART_SETTINGS;
  }
}

export function saveChartSettings(settings: ChartSettings) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function dashArrayForStyle(style?: LineStyle): string | undefined {
  if (style === 'DASHED') return '6 4';
  if (style === 'DOTTED') return '2 3';
  return undefined;
}

export function getDrawingLabel(d: ChartDrawing, formatPx: (p: number) => string): string {
  if (d.label && d.label.trim()) return d.label.trim();
  switch (d.kind) {
    case 'POSITION': {
      const risk = Math.max(1e-6, Math.abs(d.entryPrice - d.stopPrice));
      const rr = Math.abs(d.targetPrice - d.entryPrice) / risk;
      return `${d.side} ${formatPx(d.entryPrice)} · ${rr.toFixed(1)}R`;
    }
    case 'HLINE':
      return `H-Line ${formatPx(d.price)}`;
    case 'VLINE':
      return `V-Line #${d.idx}`;
    case 'TREND':
      return `Trend ${formatPx(d.a.price)} → ${formatPx(d.b.price)}`;
    case 'RAY':
      return `Ray ${formatPx(d.a.price)} → ${formatPx(d.b.price)}`;
    case 'RECT':
      return `Zone ${formatPx(Math.min(d.a.price, d.b.price))}–${formatPx(Math.max(d.a.price, d.b.price))}`;
    case 'CHANNEL':
      return `Channel ${formatPx(d.a.price)} → ${formatPx(d.b.price)}`;
    case 'FIB':
      return `Fib ${formatPx(d.a.price)} → ${formatPx(d.b.price)}`;
    case 'MEASURE':
      return `Measure ${formatPx(d.b.price - d.a.price)}`;
    case 'TEXT':
      return d.text.length > 18 ? `${d.text.slice(0, 18)}…` : d.text;
  }
}

export const DRAW_COLORS = [
  '#FF9900', // Bloomberg Amber
  '#FFD400', // Bloomberg Gold
  '#38BDF8', // Sky Blue
  '#00C853', // Institutional Green
  '#FF3B30', // Institutional Red
  '#E879F9', // Fuchsia
  '#E2E8F0', // Crisp White
  '#94A3B8', // Slate
];

export const FX_PAIRS = new Set([
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'USDCHF',
  'AUDUSD',
  'USDCAD',
  'NZDUSD',
  'EURGBP',
  'EURJPY',
  'GBPJPY',
]);

export const FIB_LEVELS = [
  { ratio: 0, label: '0%', color: '#94A3B8' },
  { ratio: 0.236, label: '23.6%', color: '#38BDF8' },
  { ratio: 0.382, label: '38.2%', color: '#4AF6C3' },
  { ratio: 0.5, label: '50.0%', color: '#FFD400' },
  { ratio: 0.618, label: '61.8%', color: '#FF9900' },
  { ratio: 0.786, label: '78.6%', color: '#C4B5FD' },
  { ratio: 1, label: '100%', color: '#94A3B8' },
];

const DRAWING_STORAGE_PREFIX = 'iridium663_chart_drawings_v2_';

export function loadDrawings(symbol: string): ChartDrawing[] {
  try {
    const raw = localStorage.getItem(DRAWING_STORAGE_PREFIX + symbol.toUpperCase());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const v1Raw = localStorage.getItem('iridium663_chart_drawings_v1_' + symbol.toUpperCase());
    if (v1Raw) {
      const v1 = JSON.parse(v1Raw);
      if (Array.isArray(v1)) {
        return v1.map((d) => {
          if (d?.kind === 'RR' && d.a && d.b) {
            const isLong = d.a.price >= d.b.price;
            const risk = Math.max(1e-6, Math.abs(d.a.price - d.b.price));
            return {
              id: d.id,
              kind: 'POSITION' as const,
              side: isLong ? 'LONG' : 'SHORT',
              entryIdx: d.a.idx,
              entryTime: d.a.time,
              endIdx: Math.max(d.a.idx + 12, d.b.idx),
              entryPrice: d.a.price,
              stopPrice: d.b.price,
              targetPrice: isLong ? d.a.price + risk * 2 : d.a.price - risk * 2,
            } satisfies ChartDrawing;
          }
          return d as ChartDrawing;
        });
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveDrawings(symbol: string, drawings: ChartDrawing[]) {
  try {
    localStorage.setItem(DRAWING_STORAGE_PREFIX + symbol.toUpperCase(), JSON.stringify(drawings));
  } catch {
    // ignore storage quota errors
  }
}

export function getPriceDecimals(symbol: string, samplePrice: number): number {
  const upper = symbol.toUpperCase();
  if (FX_PAIRS.has(upper)) {
    return upper.includes('JPY') ? 3 : 5;
  }
  if (upper === 'DXY') return 2;
  if (samplePrice >= 10000) return 1;
  if (samplePrice >= 1000) return 2;
  if (samplePrice >= 1) return 2;
  return 4;
}

export function getPipSize(symbol: string): number | null {
  const upper = symbol.toUpperCase();
  if (!FX_PAIRS.has(upper)) return null;
  return upper.includes('JPY') ? 0.01 : 0.0001;
}

export function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

export function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function computeAutoPivotLevels(
  bars: Array<{ high: number; low: number; close: number }>,
  startIdx: number,
  endIdx: number
): Array<{ price: number; kind: 'RES' | 'SUP'; touches: number }> {
  const s = Math.max(3, startIdx);
  const e = Math.min(bars.length - 3, endIdx);
  const pivots: Array<{ price: number; kind: 'RES' | 'SUP' }> = [];

  for (let i = s; i < e; i++) {
    const cur = bars[i];
    if (!cur) continue;
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= 3; k++) {
      if (bars[i - k].high >= cur.high || bars[i + k].high > cur.high) isHigh = false;
      if (bars[i - k].low <= cur.low || bars[i + k].low < cur.low) isLow = false;
    }
    if (isHigh) pivots.push({ price: cur.high, kind: 'RES' });
    if (isLow) pivots.push({ price: cur.low, kind: 'SUP' });
  }

  if (pivots.length === 0) return [];
  const lastClose = bars[Math.min(bars.length - 1, Math.max(0, endIdx - 1))]?.close ?? 100;
  const tol = lastClose * 0.004;
  const clusters: Array<{ price: number; sum: number; kind: 'RES' | 'SUP'; touches: number }> = [];

  for (const pv of pivots) {
    const match = clusters.find((c) => Math.abs(c.price - pv.price) <= tol && c.kind === pv.kind);
    if (match) {
      match.sum += pv.price;
      match.touches += 1;
      match.price = match.sum / match.touches;
    } else {
      clusters.push({ price: pv.price, sum: pv.price, kind: pv.kind, touches: 1 });
    }
  }

  return clusters
    .sort((a, b) => b.touches - a.touches || Math.abs(a.price - lastClose) - Math.abs(b.price - lastClose))
    .slice(0, 4)
    .map(({ price, kind, touches }) => ({ price, kind, touches }));
}

export interface FloorPivots {
  pp: number;
  r1: number;
  r2: number;
  s1: number;
  s2: number;
}

export function computeFloorPivots(bars: Array<{ high: number; low: number; close: number; date: string }>): FloorPivots | null {
  if (bars.length < 15) return null;
  const dayMap = new Map<string, { high: number; low: number; close: number }>();
  for (const b of bars) {
    const key = b.date.slice(0, 10);
    const rec = dayMap.get(key);
    if (!rec) dayMap.set(key, { high: b.high, low: b.low, close: b.close });
    else {
      rec.high = Math.max(rec.high, b.high);
      rec.low = Math.min(rec.low, b.low);
      rec.close = b.close;
    }
  }
  const keys = Array.from(dayMap.keys());
  let src: { high: number; low: number; close: number };
  if (keys.length >= 2) {
    src = dayMap.get(keys[keys.length - 2])!;
  } else {
    const slice = bars.slice(-20, -1);
    src = {
      high: Math.max(...slice.map((b) => b.high)),
      low: Math.min(...slice.map((b) => b.low)),
      close: slice[slice.length - 1].close,
    };
  }
  const pp = (src.high + src.low + src.close) / 3;
  return {
    pp,
    r1: 2 * pp - src.low,
    r2: pp + (src.high - src.low),
    s1: 2 * pp - src.high,
    s2: pp - (src.high - src.low),
  };
}

export function calcRSI(closes: number[], period = 14): (number | undefined)[] {
  const out: (number | undefined)[] = new Array(closes.length).fill(undefined);
  if (closes.length <= period) return out;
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

export function calcMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signal = 9
): { macd: (number | undefined)[]; signalLine: (number | undefined)[]; hist: (number | undefined)[] } {
  const ema = (arr: number[], p: number) => {
    const res: (number | undefined)[] = new Array(arr.length).fill(undefined);
    if (arr.length < p) return res;
    const k = 2 / (p + 1);
    let sum = 0;
    for (let i = 0; i < p; i++) sum += arr[i];
    let prev = sum / p;
    res[p - 1] = prev;
    for (let i = p; i < arr.length; i++) {
      prev = arr[i] * k + prev * (1 - k);
      res[i] = prev;
    }
    return res;
  };
  const f = ema(closes, fast);
  const s = ema(closes, slow);
  const macd: (number | undefined)[] = closes.map((_, i) =>
    f[i] !== undefined && s[i] !== undefined ? f[i]! - s[i]! : undefined
  );
  const definedMacd: number[] = [];
  const startIdx = macd.findIndex((v) => v !== undefined);
  const signalLine: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const hist: (number | undefined)[] = new Array(closes.length).fill(undefined);
  if (startIdx >= 0) {
    for (let i = startIdx; i < closes.length; i++) definedMacd.push(macd[i]!);
    const sigArr = ema(definedMacd, signal);
    for (let i = 0; i < sigArr.length; i++) {
      const idx = startIdx + i;
      signalLine[idx] = sigArr[i];
      if (macd[idx] !== undefined && sigArr[i] !== undefined) {
        hist[idx] = macd[idx]! - sigArr[i]!;
      }
    }
  }
  return { macd, signalLine, hist };
}

export function calcHeikinAshi<T extends { open: number; high: number; low: number; close: number }>(bars: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const prev = out[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (b.open + b.close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out.push({ ...b, open: haOpen, high: haHigh, low: haLow, close: haClose });
  }
  return out;
}
