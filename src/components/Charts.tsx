import React, { useMemo, useState } from 'react';
import type { BacktestPoint } from '../types/quant';

export { CandlestickChart, type CandlestickChartProps } from './CandlestickChart';

interface EquityDrawdownChartProps {
  series: BacktestPoint[];
  benchmarkSymbol: string;
  height?: number;
}

export const EquityDrawdownChart: React.FC<EquityDrawdownChartProps> = ({
  series,
  benchmarkSymbol,
  height = 340,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { minEq, maxEq, minDd } = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    let mdd = -5;
    for (const pt of series) {
      mn = Math.min(mn, pt.equity, pt.benchmarkEquity);
      mx = Math.max(mx, pt.equity, pt.benchmarkEquity);
      mdd = Math.min(mdd, pt.drawdownPct, pt.benchmarkDrawdownPct);
    }
    if (!Number.isFinite(mn)) {
      mn = 90000;
      mx = 110000;
    }
    const pad = (mx - mn) * 0.08 || 1000;
    return { minEq: mn - pad, maxEq: mx + pad, minDd: Math.min(-5, mdd * 1.1) };
  }, [series]);

  const w = 920;
  const h = height;
  const padL = 10;
  const padR = 72;
  const eqTop = 16;
  const eqH = Math.round(h * 0.58);
  const ddTop = eqTop + eqH + 18;
  const ddH = h - ddTop - 22;
  const plotW = w - padL - padR;

  const xOf = (idx: number) =>
    padL + (idx / Math.max(1, series.length - 1)) * plotW;
  const yEq = (v: number) =>
    eqTop + ((maxEq - v) / Math.max(1, maxEq - minEq)) * eqH;
  const yDd = (v: number) =>
    ddTop + (Math.abs(v) / Math.max(1, Math.abs(minDd))) * ddH;

  const eqPath = useMemo(() => {
    return series
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yEq(pt.equity).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, minEq, maxEq]);

  const benchPath = useMemo(() => {
    return series
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yEq(pt.benchmarkEquity).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, minEq, maxEq]);

  const ddAreaPath = useMemo(() => {
    if (series.length === 0) return '';
    const line = series
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yDd(pt.drawdownPct).toFixed(1)}`)
      .join(' ');
    return `${line} L ${xOf(series.length - 1).toFixed(1)} ${ddTop} L ${xOf(0).toFixed(1)} ${ddTop} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, minDd]);

  const active = hoverIdx !== null ? series[hoverIdx] : series[series.length - 1];

  return (
    <div className="w-full select-none bg-[#020305]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-2.5 py-1.5 border-b border-[#2B313C] bg-[#07090D] font-mono text-[11px] tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[#FF9900] font-bold tracking-wider">EQUITY CURVE &amp; DRAWDOWN</span>
          {active && (
            <>
              <span className="text-[#94A3B8]">{active.date}</span>
              <span className="text-[#94A3B8]">
                STRAT <span className="text-[#FF9900] font-bold">${active.equity.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </span>
              <span className="text-[#94A3B8]">
                {benchmarkSymbol}{' '}
                <span className="text-[#38BDF8]">${active.benchmarkEquity.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </span>
              <span className="text-[#94A3B8]">
                DD <span className="text-[#FF3B30] font-bold">{active.drawdownPct.toFixed(2)}%</span>
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="text-[#FF9900]">STRATEGY</span>
          <span className="text-[#38BDF8]">BENCHMARK ({benchmarkSymbol})</span>
          <span className="text-[#FF3B30]">DRAWDOWN %</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto block bg-[#020305]"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * w;
          const idx = Math.round(((relX - padL) / plotW) * (series.length - 1));
          if (idx >= 0 && idx < series.length) setHoverIdx(idx);
        }}
      >
        {/* Subtle IRIDIUM663 Watermark */}
        <text
          x={padL + plotW / 2}
          y={eqTop + eqH * 0.56}
          fill="#FF9900"
          opacity="0.09"
          fontSize="48"
          fontWeight="800"
          textAnchor="middle"
          fontFamily="IBM Plex Mono, monospace"
          letterSpacing="8"
          pointerEvents="none"
        >
          IRIDIUM663
        </text>

        {/* Equity Y-grid */}
        {[0, 0.33, 0.66, 1].map((f) => {
          const y = eqTop + f * eqH;
          const val = maxEq - f * (maxEq - minEq);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#1E2126" strokeDasharray="2 3" />
              <text x={w - padR + 6} y={y + 3} fill="#CBD5E1" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                ${(val / 1000).toFixed(1)}k
              </text>
            </g>
          );
        })}

        <path d={benchPath} fill="none" stroke="#38BDF8" strokeWidth="1.35" opacity="0.88" />
        <path d={eqPath} fill="none" stroke="#FF9900" strokeWidth="2" />

        {/* Drawdown Panel */}
        <line x1={padL} y1={ddTop} x2={w - padR} y2={ddTop} stroke="#2B313C" />
        <path d={ddAreaPath} fill="#FF3B30" opacity="0.28" />
        <path
          d={series
            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yDd(pt.drawdownPct).toFixed(1)}`)
            .join(' ')}
          fill="none"
          stroke="#FF3B30"
          strokeWidth="1.2"
        />
        <text x={w - padR + 6} y={ddTop + 8} fill="#94A3B8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          0.0%
        </text>
        <text x={w - padR + 6} y={ddTop + ddH} fill="#FF3B30" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          {minDd.toFixed(1)}%
        </text>

        {[0, 0.25, 0.5, 0.75, 0.98].map((frac) => {
          const idx = Math.min(series.length - 1, Math.floor(frac * (series.length - 1)));
          const pt = series[idx];
          if (!pt) return null;
          return (
            <text
              key={frac}
              x={xOf(idx)}
              y={h - 5}
              fill="#94A3B8"
              fontSize="9"
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
            >
              {pt.date.slice(0, 10)}
            </text>
          );
        })}

        {/* Lower-left IRIDIUM663 wordmark */}
        <text
          x={padL + 8}
          y={eqTop + eqH - 8}
          fill="#FF9900"
          fontSize="11"
          fontWeight="800"
          fontFamily="IBM Plex Mono, monospace"
          letterSpacing="2"
          opacity="0.88"
          pointerEvents="none"
        >
          IRIDIUM663
        </text>

        {hoverIdx !== null && series[hoverIdx] && (
          <line
            x1={xOf(hoverIdx)}
            y1={eqTop}
            x2={xOf(hoverIdx)}
            y2={ddTop + ddH}
            stroke="#FF9900"
            strokeWidth="0.9"
            strokeDasharray="3 3"
          />
        )}
      </svg>
    </div>
  );
};

export const ReturnHistogramChart: React.FC<{
  buckets: { bucket: string; count: number; isPositive: boolean }[];
}> = ({ buckets }) => {
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const w = 440;
  const h = 180;
  const padB = 26;
  const padT = 14;
  const plotH = h - padB - padT;
  const barW = (w - 20) / Math.max(1, buckets.length);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block bg-[#020305]">
      {buckets.map((b, i) => {
        const bH = (b.count / maxCount) * plotH;
        const x = 10 + i * barW + 3;
        const y = padT + (plotH - bH);
        return (
          <g key={b.bucket}>
            <rect
              x={x}
              y={y}
              width={Math.max(4, barW - 6)}
              height={Math.max(1, bH)}
              fill={b.isPositive ? '#00C853' : '#FF3B30'}
              opacity="0.86"
            />
            <text
              x={x + (barW - 6) / 2}
              y={y - 3}
              fill="#CBD5E1"
              fontSize="8.5"
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
            >
              {b.count}
            </text>
            <text
              x={x + (barW - 6) / 2}
              y={h - 8}
              fill="#94A3B8"
              fontSize="8"
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
            >
              {b.bucket}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const RollingSharpeChart: React.FC<{ series: BacktestPoint[] }> = ({ series }) => {
  const values = series.map((s) => s.rollingSharpe);
  const minV = Math.min(-2, ...values);
  const maxV = Math.max(3, ...values);
  const w = 440;
  const h = 180;
  const padT = 14;
  const padB = 22;
  const padR = 36;
  const plotW = w - 10 - padR;
  const plotH = h - padT - padB;

  const xOf = (i: number) => 10 + (i / Math.max(1, series.length - 1)) * plotW;
  const yOf = (v: number) => padT + ((maxV - v) / Math.max(0.1, maxV - minV)) * plotH;

  const path = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(pt.rollingSharpe).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block bg-[#020305]">
      {[0, 1, 2, -1].map((ref) => {
        if (ref < minV || ref > maxV) return null;
        const y = yOf(ref);
        return (
          <g key={ref}>
            <line
              x1={10}
              y1={y}
              x2={w - padR}
              y2={y}
              stroke={ref === 0 ? '#FF9900' : '#1E2126'}
              strokeOpacity={ref === 0 ? 0.65 : 1}
              strokeDasharray="2 2"
            />
            <text x={w - padR + 4} y={y + 3} fill="#94A3B8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              {ref.toFixed(1)}
            </text>
          </g>
        );
      })}
      <path d={path} fill="none" stroke="#FF9900" strokeWidth="1.5" />
    </svg>
  );
};
