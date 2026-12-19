import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Filter, RotateCcw } from 'lucide-react';
import type { QuoteTick } from '../types/quant';

interface TapePrint {
  id: number;
  timeStr: string;
  price: number;
  size: number;
  side: 'BUY' | 'SELL';
  cvdAfter: number;
  isBlock: boolean;
}

interface TimeAndSalesTapeProps {
  symbol: string;
  quote?: QuoteTick;
  tickSize?: number;
  compact?: boolean;
}

const SIZE_FILTERS = [
  { label: 'ALL', min: 1 },
  { label: '5+', min: 5 },
  { label: '15+', min: 15 },
  { label: '30+', min: 30 },
] as const;

export const TimeAndSalesTape: React.FC<TimeAndSalesTapeProps> = ({
  symbol,
  quote,
  tickSize = 0.25,
  compact = false,
}) => {
  const [prints, setPrints] = useState<TapePrint[]>([]);
  const [minSize, setMinSize] = useState<number>(1);
  const [cvd, setCvd] = useState<number>(0);
  const idRef = useRef(1);
  const lastPriceRef = useRef<number>(quote?.last ?? 0);
  const lastTsRef = useRef<number>(0);
  const cvdRef = useRef<number>(0);
  const symbolRef = useRef<string>(symbol);

  const precision = tickSize < 0.05 ? 3 : 2;

  // Reset tape cleanly when switching symbol
  useEffect(() => {
    symbolRef.current = symbol;
    cvdRef.current = 0;
    lastPriceRef.current = quote?.last ?? 0;
    lastTsRef.current = 0;
    setCvd(0);

    // Seed initial contextual prints anchored to current price so tape is never blank
    const base = quote?.last ?? 100;
    const seed: TapePrint[] = [];
    let runningCvd = 0;
    const now = Date.now();
    for (let i = 14; i >= 0; i--) {
      const side: 'BUY' | 'SELL' = (i * 7 + symbol.charCodeAt(0)) % 3 === 0 ? 'SELL' : 'BUY';
      const rawSz = ((i * 13 + symbol.length * 5) % 18) + 1;
      const isBlock = i === 4 || i === 10;
      const size = isBlock ? rawSz + 24 : rawSz;
      const delta = side === 'BUY' ? size : -size;
      runningCvd += delta;
      const pxShift = (side === 'BUY' ? 1 : -1) * (i % 3) * tickSize * 0.5;
      const t = new Date(now - i * 950);
      seed.push({
        id: idRef.current++,
        timeStr: t.toLocaleTimeString('en-GB', { hour12: false }),
        price: Number((base + pxShift).toFixed(precision)),
        size,
        side,
        cvdAfter: runningCvd,
        isBlock: size >= 25,
      });
    }
    cvdRef.current = runningCvd;
    setCvd(runningCvd);
    setPrints(seed.reverse());
  }, [symbol, tickSize, precision]);

  // Append real tick-anchored prints on quote updates
  useEffect(() => {
    if (!quote || quote.symbol !== symbolRef.current) return;
    if (quote.timestamp === lastTsRef.current) return;

    const prevPx = lastPriceRef.current || quote.last;
    lastPriceRef.current = quote.last;
    lastTsRef.current = quote.timestamp;

    const inferredSide: 'BUY' | 'SELL' =
      quote.last > prevPx
        ? 'BUY'
        : quote.last < prevPx
        ? 'SELL'
        : quote.last >= quote.vwap
        ? 'BUY'
        : 'SELL';

    const noise = Math.abs(Math.sin(quote.timestamp * 0.0031));
    const isBlock = noise > 0.88;
    const baseSize = Math.max(
      1,
      Math.min(
        80,
        Math.round(
          isBlock
            ? 26 + noise * 32
            : ((quote.bidSize + quote.askSize) % 14) + 1 + noise * 8
        )
      )
    );

    cvdRef.current += inferredSide === 'BUY' ? baseSize : -baseSize;
    const t = new Date(quote.timestamp);
    const nextPrint: TapePrint = {
      id: idRef.current++,
      timeStr: t.toLocaleTimeString('en-GB', { hour12: false }),
      price: Number(quote.last.toFixed(precision)),
      size: baseSize,
      side: inferredSide,
      cvdAfter: cvdRef.current,
      isBlock: baseSize >= 25,
    };

    setCvd(cvdRef.current);
    setPrints((prev) => [nextPrint, ...prev].slice(0, 80));
  }, [quote, precision]);

  const filtered = useMemo(
    () => prints.filter((p) => p.size >= minSize),
    [prints, minSize]
  );

  const flowStats = useMemo(() => {
    const buyVol = prints.filter((p) => p.side === 'BUY').reduce((s, p) => s + p.size, 0);
    const sellVol = prints.filter((p) => p.side === 'SELL').reduce((s, p) => s + p.size, 0);
    const tot = Math.max(1, buyVol + sellVol);
    return {
      buyVol,
      sellVol,
      buyPct: (buyVol / tot) * 100,
      sellPct: (sellVol / tot) * 100,
    };
  }, [prints]);

  const sparkPoints = useMemo(() => {
    const chronological = [...prints].reverse();
    if (chronological.length < 2) return '';
    const vals = chronological.map((p) => p.cvdAfter);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    return vals
      .map((v, idx) => {
        const x = (idx / (vals.length - 1)) * 100;
        const y = 26 - ((v - min) / span) * 22;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [prints]);

  const handleReset = () => {
    cvdRef.current = 0;
    setCvd(0);
    setPrints([]);
  };

  return (
    <div className="bg-gradient-to-br from-[#120C04] via-[#070503] to-[#100903] border border-[#6E440B] p-2.5 font-mono text-[10px] tabular-nums flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1F1304] border border-[#5C3A0B] px-2 py-1 mb-2">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-[#FF9900]" />
          <span className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
            TIME &amp; SALES · {symbol}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Filter className="w-2.5 h-2.5 text-[#8C734B]" />
          {SIZE_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => setMinSize(f.min)}
              className={`px-1.5 py-0.5 text-[9px] cursor-pointer ${
                minSize === f.min
                  ? 'bg-[#FF9900] text-black font-bold'
                  : 'bg-[#120C05] text-[#A88654] hover:text-[#FFD000]'
              }`}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleReset}
            title="Reset CVD & Tape"
            className="ml-1 text-[#8C734B] hover:text-[#FFD000] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* CVD Delta Flow Summary & Sparkline */}
      <div className="border border-[#402A0C] bg-[#0B0804] px-2 py-1.5 mb-2">
        <div className="flex items-center justify-between text-[9px] mb-1">
          <span className="text-[#00E676] font-bold">
            BUY {flowStats.buyVol} ({flowStats.buyPct.toFixed(0)}%)
          </span>
          <span
            className={`font-bold px-1.5 border ${
              cvd >= 0
                ? 'bg-[#06381D] border-[#00D26A] text-[#6EE7B7]'
                : 'bg-[#450A0A] border-[#FF3B30] text-[#FCA5A5]'
            }`}
          >
            CVD {cvd >= 0 ? `+${cvd}` : cvd}
          </span>
          <span className="text-[#FF453A] font-bold">
            SELL {flowStats.sellVol} ({flowStats.sellPct.toFixed(0)}%)
          </span>
        </div>
        <div className="h-1.5 w-full bg-[#120C04] flex overflow-hidden border border-[#54360C] mb-1.5">
          <div
            className="h-full bg-gradient-to-r from-[#008A45] to-[#00FFA3] transition-all duration-300"
            style={{ width: `${flowStats.buyPct}%` }}
          />
          <div className="w-[2px] h-full bg-[#FF9900]" />
          <div
            className="h-full bg-gradient-to-r from-[#FF9900] to-[#B91C1C] transition-all duration-300"
            style={{ width: `${flowStats.sellPct}%` }}
          />
        </div>
        <svg
          viewBox="0 0 100 30"
          preserveAspectRatio="none"
          className="w-full h-7 bg-[#060402] border border-[#241809]"
        >
          <line x1="0" y1="15" x2="100" y2="15" stroke="#3B280E" strokeWidth="0.6" strokeDasharray="2 2" />
          {sparkPoints && (
            <polyline
              fill="none"
              stroke={cvd >= 0 ? '#00E676' : '#FF453A'}
              strokeWidth="1.5"
              points={sparkPoints}
            />
          )}
        </svg>
      </div>

      {/* Scrolling Tape Print Grid */}
      <div className="border border-[#4F330B] bg-[#060402] flex-1 overflow-hidden flex flex-col">
        <div className="grid grid-cols-[58px_1fr_44px_46px] bg-[#1B1104] border-b border-[#5C3A0B] text-[9px] font-bold text-[#A88654] py-1 px-1.5">
          <div>TIME</div>
          <div className="text-right">PRICE</div>
          <div className="text-right">SIZE</div>
          <div className="text-right">SIDE</div>
        </div>
        <div className={`overflow-y-auto ${compact ? 'max-h-[168px]' : 'max-h-[340px]'}`}>
          {filtered.slice(0, compact ? 18 : 40).map((p) => (
            <div
              key={p.id}
              className={`grid grid-cols-[58px_1fr_44px_46px] items-center py-0.5 px-1.5 border-b border-[#1A1208] ${
                p.isBlock
                  ? p.side === 'BUY'
                    ? 'bg-[#083820] text-[#FFD000] font-bold'
                    : 'bg-[#450A0A] text-[#FFD000] font-bold'
                  : p.side === 'BUY'
                  ? 'bg-[#061F12]/55 text-[#34D399]'
                  : 'bg-[#240707]/55 text-[#FCA5A5]'
              }`}
            >
              <span className="text-[#8C734B]">{p.timeStr}</span>
              <span className="text-right font-semibold">
                {p.price.toFixed(precision)}
              </span>
              <span className="text-right font-bold flex items-center justify-end gap-1">
                {p.isBlock && (
                  <span className="px-0.5 bg-[#1C1304] border border-[#FFD000] text-[#FFD000] text-[7px]">
                    B
                  </span>
                )}
                <span>{p.size}</span>
              </span>
              <span
                className={`text-right text-[9px] font-bold ${
                  p.side === 'BUY' ? 'text-[#00E676]' : 'text-[#FF453A]'
                }`}
              >
                {p.side === 'BUY' ? 'ASK↑' : 'BID↓'}
              </span>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="py-6 text-center text-[#7D6644]">
              Waiting for prints &ge; {minSize}...
            </div>
          )}
        </div>
      </div>

      <div className="mt-1.5 text-[8px] text-[#8C734B] flex items-center justify-between">
        <span>ASK↑ = AGGRESSIVE BUY · BID↓ = SELL</span>
        <span className="text-[#FFD000]">B = BLOCK (25+)</span>
      </div>
    </div>
  );
};
