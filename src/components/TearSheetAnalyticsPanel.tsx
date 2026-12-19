import React, { useEffect, useMemo, useState } from 'react';
import { Grid3x3, Layers } from 'lucide-react';
import type { JournalEntry, OHLCVBar, TradeRecord } from '../types/quant';
import { calcCorrelationMatrix } from '../engine/quantEngine';

interface TearSheetAnalyticsPanelProps {
  trades: TradeRecord[];
  journalEntries: JournalEntry[];
}

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const ET_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16];
const MATRIX_SYMBOLS = ['ES', 'NQ', 'RTY', 'YM', 'GC', 'CL', 'SPY', 'QQQ', 'TLT', 'BTC-USD'];

function parseTradeTimestamp(dateStr: string): number {
  const normalized = dateStr.includes(' ') ? dateStr.replace(' ', 'T') : dateStr;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function getEtDayHour(ts: number): { day: number; hour: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ts));
    const wk = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hr = Number(parts.find((p) => p.type === 'hour')?.value ?? '10');
    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    return { day: dayMap[wk] ?? 1, hour: hr % 24 };
  } catch {
    const d = new Date(ts);
    return { day: d.getUTCDay(), hour: d.getUTCHours() };
  }
}

export const TearSheetAnalyticsPanel: React.FC<TearSheetAnalyticsPanelProps> = ({
  trades,
  journalEntries,
}) => {
  const [source, setSource] = useState<'BACKTEST' | 'JOURNAL'>('BACKTEST');
  const [corrData, setCorrData] = useState<{ symbols: string[]; matrix: number[][] } | null>(null);
  const [corrLoading, setCorrLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setCorrLoading(true);
      try {
        const seriesMap: Record<string, OHLCVBar[]> = {};
        await Promise.all(
          MATRIX_SYMBOLS.map(async (sym) => {
            const res = await fetch(
              `/api/market/bars?symbol=${encodeURIComponent(sym)}&timeframe=1D&limit=180`
            );
            if (res.ok) {
              const json = (await res.json()) as { bars?: OHLCVBar[] };
              if (Array.isArray(json.bars) && json.bars.length > 20) {
                seriesMap[sym] = json.bars;
              }
            }
          })
        );
        if (!cancelled && Object.keys(seriesMap).length >= 2) {
          setCorrData(calcCorrelationMatrix(seriesMap));
        }
      } catch {
        // Ignore transient network failures
      } finally {
        if (!cancelled) setCorrLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const heat = useMemo(() => {
    const records =
      source === 'BACKTEST'
        ? trades.map((t) => ({ ts: parseTradeTimestamp(t.entryDate), pnl: t.pnl }))
        : journalEntries.map((j) => ({ ts: j.timestamp, pnl: j.pnl }));

    const byHour = new Map<number, { pnl: number; wins: number; count: number }>();
    const byDay = new Map<number, { pnl: number; wins: number; count: number }>();
    for (const h of ET_HOURS) byHour.set(h, { pnl: 0, wins: 0, count: 0 });
    for (let d = 1; d <= 5; d++) byDay.set(d, { pnl: 0, wins: 0, count: 0 });

    for (const r of records) {
      const { day, hour } = getEtDayHour(r.ts);
      const bucketHour = ET_HOURS.includes(hour) ? hour : hour < 8 ? 8 : hour > 16 ? 16 : hour;
      const hEntry = byHour.get(bucketHour);
      if (hEntry) {
        hEntry.pnl += r.pnl;
        hEntry.count += 1;
        if (r.pnl > 0) hEntry.wins += 1;
      }
      const dEntry = byDay.get(day);
      if (dEntry) {
        dEntry.pnl += r.pnl;
        dEntry.count += 1;
        if (r.pnl > 0) dEntry.wins += 1;
      }
    }

    const hourRows = ET_HOURS.map((h) => ({ hour: h, ...(byHour.get(h)!) }));
    const dayRows = [1, 2, 3, 4, 5].map((d) => ({ day: DAYS[d], ...(byDay.get(d)!) }));
    return { hourRows, dayRows, totalCount: records.length };
  }, [source, trades, journalEntries]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 font-mono text-xs tabular-nums">
      {/* Time-of-Day & Day-of-Week Heatmap */}
      <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E170C] pb-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              TIME-OF-DAY (ET) &amp; DAY-OF-WEEK EDGE HEATMAP
            </h2>
          </div>
          <div className="flex bg-[#120C05] border border-[#3B280E] p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setSource('BACKTEST')}
              className={`px-2 py-0.5 cursor-pointer ${
                source === 'BACKTEST'
                  ? 'bg-[#FF9900] text-black font-bold'
                  : 'text-[#A88654] hover:text-[#FFD000]'
              }`}
            >
              BACKTEST ({trades.length})
            </button>
            <button
              type="button"
              onClick={() => setSource('JOURNAL')}
              className={`px-2 py-0.5 cursor-pointer ${
                source === 'JOURNAL'
                  ? 'bg-[#38BDF8] text-black font-bold'
                  : 'text-[#A88654] hover:text-[#38BDF8]'
              }`}
            >
              JOURNAL ({journalEntries.length})
            </button>
          </div>
        </div>

        {/* Hour-of-Day ET Grid */}
        <div>
          <div className="text-[10px] text-[#8C734B] mb-1.5">
            NET PNL &amp; WIN RATE BY HOUR (ET)
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-9 gap-1">
            {heat.hourRows.map((h) => {
              const wr = h.count ? (h.wins / h.count) * 100 : 0;
              const bg =
                h.count === 0
                  ? 'bg-[#0C0A07] border-[#1E170C] text-[#5C4A30]'
                  : h.pnl > 0
                  ? 'bg-[#062E19] border-[#00A854] text-[#6EE7B7]'
                  : 'bg-[#360A0A] border-[#DC2626] text-[#FCA5A5]';
              return (
                <div key={h.hour} className={`border p-1.5 text-center ${bg}`}>
                  <div className="text-[9px] text-[#FFD000] font-bold">
                    {String(h.hour).padStart(2, '0')}:00
                  </div>
                  <div className="text-[10px] font-bold mt-0.5">
                    {h.count ? `${h.pnl >= 0 ? '+' : '-'}$${Math.abs(h.pnl).toFixed(0)}` : '--'}
                  </div>
                  <div className="text-[8px] opacity-80">
                    {h.count ? `${wr.toFixed(0)}% · ${h.count}t` : '0t'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Day-of-Week Grid */}
        <div>
          <div className="text-[10px] text-[#8C734B] mb-1.5">
            NET PNL &amp; WIN RATE BY WEEKDAY
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {heat.dayRows.map((d) => {
              const wr = d.count ? (d.wins / d.count) * 100 : 0;
              const bg =
                d.count === 0
                  ? 'bg-[#0C0A07] border-[#1E170C] text-[#5C4A30]'
                  : d.pnl > 0
                  ? 'bg-[#062E19] border-[#00A854] text-[#6EE7B7]'
                  : 'bg-[#360A0A] border-[#DC2626] text-[#FCA5A5]';
              return (
                <div key={d.day} className={`border p-2 text-center ${bg}`}>
                  <div className="text-[10px] text-[#FF9900] font-bold">{d.day}</div>
                  <div className="text-xs font-bold mt-0.5">
                    {d.count ? `${d.pnl >= 0 ? '+' : '-'}$${Math.abs(d.pnl).toFixed(0)}` : '--'}
                  </div>
                  <div className="text-[9px] opacity-80">
                    {d.count ? `WR ${wr.toFixed(0)}% (${d.count})` : 'No trades'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Multi-Asset Correlation Matrix */}
      <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3">
        <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Grid3x3 className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              MULTI-ASSET CORRELATION MATRIX (180D PEARSON R)
            </h2>
          </div>
          <span className="text-[10px] text-[#8C734B]">CROSS-DESK HEDGE</span>
        </div>

        {corrLoading ? (
          <div className="h-44 flex items-center justify-center text-[#8C734B]">
            Loading 10-asset correlation matrix...
          </div>
        ) : corrData ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[9px] border-collapse">
              <thead>
                <tr>
                  <th className="p-1 text-left text-[#8C734B]" />
                  {corrData.symbols.map((s) => (
                    <th key={s} className="p-1 text-center text-[#FFD000] font-bold">
                      {s.replace('-USD', '')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {corrData.symbols.map((rowSym, rIdx) => (
                  <tr key={rowSym}>
                    <td className="p-1 font-bold text-[#FF9900]">
                      {rowSym.replace('-USD', '')}
                    </td>
                    {corrData.matrix[rIdx].map((val, cIdx) => {
                      const cls =
                        rIdx === cIdx
                          ? 'bg-[#2B2112] text-[#FFD000]'
                          : val >= 0.7
                          ? 'bg-[#064E29] text-[#6EE7B7]'
                          : val >= 0.35
                          ? 'bg-[#0A2618] text-[#86EFAC]'
                          : val <= -0.2
                          ? 'bg-[#450A0A] text-[#FCA5A5]'
                          : 'bg-[#12100C] text-[#A3A3A3]';
                      return (
                        <td
                          key={cIdx}
                          className={`p-1 text-center border border-black ${cls}`}
                        >
                          {val.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-44 flex items-center justify-center text-[#7D6644]">
            Unable to compute correlation matrix right now.
          </div>
        )}
      </div>
    </div>
  );
};
