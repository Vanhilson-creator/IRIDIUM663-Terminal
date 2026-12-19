import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import type { JournalEntry, TrackedPropAccount } from '../types/quant';

interface PropPayoutCalendarPanelProps {
  accounts: TrackedPropAccount[];
  journalEntries: JournalEntry[];
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export const PropPayoutCalendarPanel: React.FC<PropPayoutCalendarPanelProps> = ({
  accounts,
  journalEntries,
}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedAcctId, setSelectedAcctId] = useState(accounts[0]?.id ?? '');

  const activeAcct = accounts.find((a) => a.id === selectedAcctId) ?? accounts[0] ?? null;

  const dailyMap = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number; wins: number }>();
    for (const j of journalEntries) {
      const d = new Date(j.timestamp);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const cur = map.get(key) ?? { pnl: 0, count: 0, wins: 0 };
      cur.pnl += j.pnl;
      cur.count += 1;
      if (j.pnl > 0) cur.wins += 1;
      map.set(key, cur);
    }
    return map;
  }, [journalEntries]);

  const calendarCells = useMemo(() => {
    const first = new Date(year, month, 1);
    const startDow = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { day: number | null; key: string; pnl: number; count: number }[] = [];
    for (let i = 0; i < startDow; i++) {
      cells.push({ day: null, key: `pad-${i}`, pnl: 0, count: 0 });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const stat = dailyMap.get(key);
      cells.push({ day: d, key, pnl: stat?.pnl ?? 0, count: stat?.count ?? 0 });
    }
    return cells;
  }, [year, month, dailyMap]);

  const monthStats = useMemo(() => {
    let total = 0;
    let greenDays = 0;
    let redDays = 0;
    let bestDay = 0;
    let worstDay = 0;
    for (const c of calendarCells) {
      if (c.day === null || c.count === 0) continue;
      total += c.pnl;
      if (c.pnl >= 0) greenDays += 1;
      else redDays += 1;
      bestDay = Math.max(bestDay, c.pnl);
      worstDay = Math.min(worstDay, c.pnl);
    }
    return { total, greenDays, redDays, bestDay, worstDay };
  }, [calendarCells]);

  const planner = useMemo(() => {
    if (!activeAcct) return null;
    const netProfit = activeAcct.currentBalance - activeAcct.accountSize;
    const remainingTarget = Math.max(0, activeAcct.profitTarget - netProfit);
    const ddUsed = Math.max(0, activeAcct.highWaterMark - activeAcct.currentBalance);
    const ddCushion = Math.max(0, activeAcct.maxDrawdown - ddUsed);
    const daysLeft = Math.max(0, activeAcct.minTradingDays - activeAcct.tradingDays);
    const maxDayConsistency =
      activeAcct.consistencyPct > 0
        ? (activeAcct.profitTarget * activeAcct.consistencyPct) / 100
        : activeAcct.profitTarget;
    const requiredTotalForBestDay =
      activeAcct.consistencyPct > 0 && activeAcct.bestDayPnl > 0
        ? activeAcct.bestDayPnl / (activeAcct.consistencyPct / 100)
        : activeAcct.profitTarget;
    const effectiveTarget = Math.max(activeAcct.profitTarget, requiredTotalForBestDay);
    const effectiveRemaining = Math.max(0, effectiveTarget - netProfit);
    const avgDailyPace = Math.max(
      150,
      activeAcct.tradingDays > 0 && netProfit > 0 ? netProfit / activeAcct.tradingDays : 350
    );
    const estDaysToPayout = Math.max(
      daysLeft,
      Math.ceil(effectiveRemaining / Math.max(100, Math.min(avgDailyPace, maxDayConsistency)))
    );
    const estDate = new Date();
    estDate.setDate(estDate.getDate() + Math.ceil(estDaysToPayout * 1.4));

    return {
      netProfit,
      remainingTarget,
      effectiveTarget,
      effectiveRemaining,
      ddCushion,
      daysLeft,
      maxDayConsistency,
      consistencyHold:
        activeAcct.consistencyPct > 0 &&
        netProfit > 0 &&
        activeAcct.bestDayPnl / netProfit > activeAcct.consistencyPct / 100,
      estDaysToPayout,
      estDateLabel: estDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    };
  }, [activeAcct]);

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const monthLabel = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 font-mono text-xs tabular-nums">
      {/* Left: Monthly Realized P&L Calendar Heatmap */}
      <div className="xl:col-span-7 bg-[#080808] border border-[#261D10] p-3 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#261D10] pb-2 mb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              DAILY P&amp;L CALENDAR · {monthLabel.toUpperCase()}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1 bg-[#140F08] border border-[#4F330B] text-[#FFD400] hover:border-[#FF9900] cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setYear(now.getFullYear());
                setMonth(now.getMonth());
              }}
              className="px-2 py-0.5 bg-[#140F08] border border-[#4F330B] text-[10.5px] text-[#BFB095] hover:text-[#FFD400] cursor-pointer"
            >
              TODAY
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1 bg-[#140F08] border border-[#4F330B] text-[#FFD400] hover:border-[#FF9900] cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 mb-3 bg-[#0F0B06] border border-[#261D10] p-2 text-[11px]">
          <div>
            <div className="text-[10px] text-[#BFB095]">MONTH NET</div>
            <div className={`font-bold ${monthStats.total >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
              {monthStats.total >= 0 ? '+' : '-'}${Math.abs(monthStats.total).toFixed(0)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#BFB095]">WIN / LOSS DAYS</div>
            <div className="font-bold text-[#F2F2F2]">
              <span className="text-[#00D26A]">{monthStats.greenDays}G</span> /{' '}
              <span className="text-[#FF433D]">{monthStats.redDays}R</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#BFB095]">BEST DAY</div>
            <div className="font-bold text-[#4AF6C3]">+${monthStats.bestDay.toFixed(0)}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#BFB095]">WORST DAY</div>
            <div className="font-bold text-[#FF433D]">
              {monthStats.worstDay < 0 ? `-$${Math.abs(monthStats.worstDay).toFixed(0)}` : '$0'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[10.5px] text-[#BFB095] font-bold">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="py-1">
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 flex-1">
          {calendarCells.map((c) => {
            if (c.day === null) {
              return <div key={c.key} className="min-h-[64px] bg-[#050505]" />;
            }
            const bg =
              c.count === 0
                ? 'bg-[#0D0B08] border-[#1F180D]'
                : c.pnl >= 500
                ? 'bg-[#074A28] border-[#00D26A]'
                : c.pnl > 0
                ? 'bg-[#082B1A] border-[#15803D]'
                : c.pnl <= -500
                ? 'bg-[#611313] border-[#FF433D]'
                : 'bg-[#361010] border-[#B91C1C]';
            return (
              <div
                key={c.key}
                className={`min-h-[64px] p-1.5 border flex flex-col justify-between ${bg}`}
              >
                <span className="text-[10.5px] text-[#BFB095]">{c.day}</span>
                {c.count > 0 ? (
                  <div className="text-right">
                    <div
                      className={`font-bold text-[11px] ${
                        c.pnl >= 0 ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                      }`}
                    >
                      {c.pnl >= 0 ? '+' : '-'}${Math.abs(c.pnl).toFixed(0)}
                    </div>
                    <div className="text-[10px] text-[#E5E5E5]/75">{c.count}T</div>
                  </div>
                ) : (
                  <span className="text-[10px] text-[#5C4E38] text-right">--</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Next Payout Eligibility & Consistency Planner */}
      <div className="xl:col-span-5 bg-[#080808] border border-[#261D10] p-3 space-y-3">
        <div className="flex items-center justify-between border-b border-[#261D10] pb-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              NEXT PAYOUT &amp; CONSISTENCY PLANNER
            </h2>
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="py-10 text-center text-[#BFB095]">
            Add a prop account in the Multi-Account Tracker to calculate payout eligibility.
          </div>
        ) : (
          <>
            <label className="block">
              <span className="block text-[10.5px] text-[#BFB095] mb-1">SELECT ACCOUNT</span>
              <select
                value={activeAcct?.id ?? ''}
                onChange={(e) => setSelectedAcctId(e.target.value)}
                className="w-full bg-[#140F08] border border-[#4F330B] px-2.5 py-1.5 text-[#FFD400] font-bold"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} ({a.firmName} · {a.phase})
                  </option>
                ))}
              </select>
            </label>

            {activeAcct && planner && (
              <div className="space-y-3">
                <div
                  className={`p-2.5 border font-bold text-[11px] ${
                    planner.effectiveRemaining === 0 && planner.daysLeft === 0
                      ? 'bg-[#073820] border-[#00D26A] text-[#86EFAC]'
                      : planner.consistencyHold
                      ? 'bg-[#362006] border-[#FF9900] text-[#FFD400]'
                      : 'bg-[#0F0B06] border-[#3B280E] text-[#F2F2F2]'
                  }`}
                >
                  {planner.effectiveRemaining === 0 && planner.daysLeft === 0
                    ? 'ELIGIBLE FOR PASS / PAYOUT REQUEST NOW'
                    : planner.consistencyHold
                    ? `CONSISTENCY HOLD: Best day ($${activeAcct.bestDayPnl.toFixed(0)}) exceeds ${activeAcct.consistencyPct}% cap — target raised to $${planner.effectiveTarget.toFixed(0)}`
                    : `ON TRACK · Est. Payout Window: ${planner.estDateLabel} (~${planner.estDaysToPayout} trading days)`}
                </div>

                <div className="space-y-2 text-[11.5px]">
                  <div className="flex justify-between border-b border-[#1A140B] py-1">
                    <span className="text-[#BFB095]">Net Profit vs Target</span>
                    <span className="font-bold text-[#FFD400]">
                      ${planner.netProfit.toLocaleString('en-US')} / ${activeAcct.profitTarget.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#1A140B] py-1">
                    <span className="text-[#BFB095]">Remaining to Target</span>
                    <span className="font-bold text-[#4AF6C3]">
                      ${planner.effectiveRemaining.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#1A140B] py-1">
                    <span className="text-[#BFB095]">Max Profit / Day ({activeAcct.consistencyPct}% Rule)</span>
                    <span className="font-bold text-[#FF9900]">
                      ${planner.maxDayConsistency.toLocaleString('en-US', { maximumFractionDigits: 0 })}/day
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#1A140B] py-1">
                    <span className="text-[#BFB095]">Drawdown Cushion Remaining</span>
                    <span
                      className={`font-bold ${
                        planner.ddCushion < activeAcct.maxDrawdown * 0.25
                          ? 'text-[#FF433D]'
                          : 'text-[#00D26A]'
                      }`}
                    >
                      ${planner.ddCushion.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#1A140B] py-1">
                    <span className="text-[#BFB095]">Min Trading Days Left</span>
                    <span className="font-bold text-[#38BDF8]">
                      {planner.daysLeft} days ({activeAcct.tradingDays}/{activeAcct.minTradingDays})
                    </span>
                  </div>
                </div>

                {/* Target Progress Bar */}
                <div>
                  <div className="flex justify-between text-[10.5px] text-[#BFB095] mb-1">
                    <span>PROFIT TARGET PROGRESS</span>
                    <span>
                      {Math.max(
                        0,
                        Math.min(100, (planner.netProfit / Math.max(1, planner.effectiveTarget)) * 100)
                      ).toFixed(0)}
                      %
                    </span>
                  </div>
                  <div className="h-3 bg-[#140F08] border border-[#3B280E] overflow-hidden">
                    <div
                      className="h-full bg-[#00D26A] transition-all duration-300"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (planner.netProfit / Math.max(1, planner.effectiveTarget)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
