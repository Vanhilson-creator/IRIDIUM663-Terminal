import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Download, Printer, XCircle } from 'lucide-react';
import type { JournalEntry } from '../types/quant';

interface SessionReviewPanelProps {
  journalEntries: JournalEntry[];
  reflections?: Record<string, string>;
  onChangeReflections?: (next: Record<string, string>) => void;
}

const STORAGE_NOTES_KEY = 'iridium663_session_reflections_v1';

export const SessionReviewPanel: React.FC<SessionReviewPanelProps> = ({
  journalEntries,
  reflections: controlledReflections,
  onChangeReflections,
}) => {
  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [localReflections, setLocalReflections] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_NOTES_KEY);
      if (raw) return JSON.parse(raw) as Record<string, string>;
    } catch {
      // ignore
    }
    return {};
  });

  const reflections = controlledReflections ?? localReflections;
  const updateReflections = (next: Record<string, string>) => {
    if (onChangeReflections) onChangeReflections(next);
    else setLocalReflections(next);
  };

  useEffect(() => {
    if (controlledReflections) return;
    try {
      localStorage.setItem(STORAGE_NOTES_KEY, JSON.stringify(localReflections));
    } catch {
      // ignore
    }
  }, [localReflections, controlledReflections]);

  const availableDays = useMemo(() => {
    const s = new Set<string>();
    for (const j of journalEntries) {
      s.add(new Date(j.timestamp).toISOString().slice(0, 10));
    }
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [journalEntries]);

  const scoped = useMemo(() => {
    if (selectedDay === 'ALL') return journalEntries;
    return journalEntries.filter(
      (j) => new Date(j.timestamp).toISOString().slice(0, 10) === selectedDay
    );
  }, [journalEntries, selectedDay]);

  const summary = useMemo(() => {
    const total = scoped.length;
    const wins = scoped.filter((j) => j.pnl > 0);
    const losses = scoped.filter((j) => j.pnl < 0);
    const netPnl = scoped.reduce((s, j) => s + j.pnl, 0);
    const grossWin = wins.reduce((s, j) => s + j.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, j) => s + j.pnl, 0));
    const avgR = total > 0 ? scoped.reduce((s, j) => s + j.rMultiple, 0) / total : 0;
    const winRate = total > 0 ? (wins.length / total) * 100 : 0;
    const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;

    // Setup tag ranking
    const tagMap = new Map<string, { pnl: number; count: number; wins: number }>();
    for (const j of scoped) {
      const k = (j.setupTag || 'UNTAGGED').toUpperCase();
      const cur = tagMap.get(k) ?? { pnl: 0, count: 0, wins: 0 };
      cur.pnl += j.pnl;
      cur.count += 1;
      if (j.pnl > 0) cur.wins += 1;
      tagMap.set(k, cur);
    }
    const tags = Array.from(tagMap.entries())
      .map(([tag, st]) => ({ tag, ...st }))
      .sort((a, b) => b.pnl - a.pnl);

    const bestTrade = [...scoped].sort((a, b) => b.pnl - a.pnl)[0] ?? null;
    const worstTrade = [...scoped].sort((a, b) => a.pnl - b.pnl)[0] ?? null;

    const checks = [
      { label: 'Positive Session Expectancy (Avg R > 0)', ok: avgR > 0 },
      { label: 'Risk Discipline (No trade worse than -2.0R)', ok: !worstTrade || worstTrade.rMultiple >= -2.0 },
      { label: 'Win Rate Above 40% Threshold', ok: total === 0 || winRate >= 40 },
      { label: 'Profit Factor Above 1.25', ok: pf >= 1.25 },
    ];

    return {
      total,
      netPnl,
      winRate,
      avgR,
      pf,
      bestSetup: tags[0] ?? null,
      worstSetup: tags.length > 1 ? tags[tags.length - 1] : null,
      bestTrade,
      worstTrade,
      checks,
    };
  }, [scoped]);

  const reflection = reflections[selectedDay] ?? '';

  const exportMarkdown = () => {
    const lines = [
      `# IRIDIUM663 Daily Session Review (${selectedDay})`,
      '',
      `- **Trades:** ${summary.total}`,
      `- **Net P&L:** $${summary.netPnl.toFixed(2)}`,
      `- **Win Rate:** ${summary.winRate.toFixed(1)}%`,
      `- **Profit Factor:** ${summary.pf.toFixed(2)}`,
      `- **Avg R-Multiple:** ${summary.avgR.toFixed(2)}R`,
      `- **Best Setup:** ${summary.bestSetup ? `${summary.bestSetup.tag} ($${summary.bestSetup.pnl.toFixed(2)})` : 'N/A'}`,
      `- **Worst Setup:** ${summary.worstSetup ? `${summary.worstSetup.tag} ($${summary.worstSetup.pnl.toFixed(2)})` : 'N/A'}`,
      '',
      '## Rule Adherence',
      ...summary.checks.map((c) => `- [${c.ok ? 'x' : ' '}] ${c.label}`),
      '',
      '## Desk Notes & Lessons',
      reflection || '(No reflection recorded)',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IRIDIUM663_Review_${selectedDay}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-[#080808] border border-[#261D10] p-3 space-y-3 font-mono text-xs tabular-nums bb-print-area">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#261D10] pb-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#FF9900]" />
          <h3 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            DAILY SESSION REVIEW &amp; END-OF-DAY REPORT
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 bb-no-print">
          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value)}
            className="bg-[#140F08] border border-[#4F330B] px-2 py-1 text-[#FFD400] text-[11px]"
          >
            <option value="ALL">ALL SESSIONS ({journalEntries.length} trades)</option>
            {availableDays.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={exportMarkdown}
            className="px-2.5 py-1 bg-[#121923] border border-[#38BDF8] text-[#7DD3FC] text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>EXPORT .MD</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="bb-keycap px-2.5 py-1 bg-[#FF9900] hover:bg-[#FFB000] text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3 h-3" />
            <span>PRINT REPORT</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 bg-[#0F0B06] border border-[#261D10] p-2.5">
        <div>
          <div className="text-[10px] text-[#BFB095]">TRADES</div>
          <div className="text-sm font-bold text-[#F2F2F2]">{summary.total}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">NET P&amp;L</div>
          <div className={`text-sm font-bold ${summary.netPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
            {summary.netPnl >= 0 ? '+' : '-'}${Math.abs(summary.netPnl).toFixed(2)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">WIN RATE</div>
          <div className="text-sm font-bold text-[#FFD400]">{summary.winRate.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">PROFIT FACTOR</div>
          <div className="text-sm font-bold text-[#4AF6C3]">{summary.pf.toFixed(2)}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">AVG R-MULTIPLE</div>
          <div className={`text-sm font-bold ${summary.avgR >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
            {summary.avgR >= 0 ? '+' : ''}
            {summary.avgR.toFixed(2)}R
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">BEST SETUP</div>
          <div className="text-sm font-bold text-[#FFD400] truncate">
            {summary.bestSetup ? summary.bestSetup.tag : '--'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-5 space-y-1.5">
          <div className="text-[10.5px] font-bold text-[#FF9900]">RULE ADHERENCE CHECKLIST</div>
          {summary.checks.map((c) => (
            <div
              key={c.label}
              className="flex items-center gap-2 px-2.5 py-1.5 bg-[#0F0B06] border border-[#261D10] text-[11px]"
            >
              {c.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00D26A] shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-[#FF433D] shrink-0" />
              )}
              <span className={c.ok ? 'text-[#E5E5E5]' : 'text-[#FCA5A5]'}>{c.label}</span>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 flex flex-col gap-1.5">
          <div className="text-[10.5px] font-bold text-[#FF9900]">
            DESK REFLECTION &amp; ACTION PLAN ({selectedDay})
          </div>
          <textarea
            rows={5}
            value={reflection}
            onChange={(e) =>
              updateReflections({ ...reflections, [selectedDay]: e.target.value })
            }
            placeholder="Record what worked, execution mistakes, emotional triggers, and your single focus rule for tomorrow..."
            className="w-full flex-1 bg-[#0F0B06] border border-[#3B280E] p-2.5 text-[#F2F2F2] placeholder-[#8F826B] text-[11.5px] focus:outline-none focus:border-[#FF9900]"
          />
        </div>
      </div>
    </div>
  );
};
