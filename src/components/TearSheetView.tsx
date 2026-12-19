import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { BacktestResult, JournalEntry } from '../types/quant';
import { ReturnHistogramChart, RollingSharpeChart } from './Charts';
import { TearSheetAnalyticsPanel } from './TearSheetAnalyticsPanel';
import { SessionReviewPanel } from './SessionReviewPanel';

interface TearSheetViewProps {
  result: BacktestResult | null;
  journalEntries: JournalEntry[];
  onGoToLab: () => void;
  reflections?: Record<string, string>;
  onChangeReflections?: (next: Record<string, string>) => void;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export const TearSheetView: React.FC<TearSheetViewProps> = ({
  result,
  journalEntries,
  onGoToLab,
  reflections,
  onChangeReflections,
}) => {
  const [tradeFilter, setTradeFilter] = useState<'ALL' | 'WINS' | 'LOSSES' | 'STOP_LOSS'>('ALL');

  const years = useMemo(() => {
    if (!result) return [];
    const yrs = new Set(result.monthlyReturns.map((m) => m.year));
    return Array.from(yrs).sort((a, b) => a - b);
  }, [result]);

  const filteredTrades = useMemo(() => {
    if (!result) return [];
    return result.trades.filter((t) => {
      if (tradeFilter === 'WINS') return t.pnl > 0;
      if (tradeFilter === 'LOSSES') return t.pnl <= 0;
      if (tradeFilter === 'STOP_LOSS') return t.exitReason === 'STOP_LOSS';
      return true;
    });
  }, [result, tradeFilter]);

  const exportCsv = () => {
    if (!result) return;
    const headers = [
      'TradeID',
      'Side',
      'EntryDate',
      'ExitDate',
      'EntryPrice',
      'ExitPrice',
      'Shares',
      'NetPnL',
      'ReturnPct',
      'BarsHeld',
      'MAE_Pct',
      'MFE_Pct',
      'ExitReason',
    ];
    const rows = result.trades.map((t) =>
      [
        t.id,
        t.side,
        t.entryDate,
        t.exitDate,
        t.entryPrice,
        t.exitPrice,
        t.shares,
        t.pnl,
        t.returnPct,
        t.barsHeld,
        t.maePct,
        t.mfePct,
        t.exitReason,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IRIDIUM663_${result.config.symbol}_${result.id}_trades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!result) {
    return (
      <div className="p-3 space-y-3">
        <div className="p-8 flex flex-col items-center justify-center gap-3 font-mono bg-[#080808] border border-[#261D10] bb-no-print">
          <p className="text-sm text-[#A88654]">No backtest results available yet.</p>
          <button
            onClick={onGoToLab}
            className="bb-keycap px-4 py-2 bg-[#FF9900] text-black text-xs font-bold cursor-pointer"
          >
            OPEN BACKTEST LAB [F2]
          </button>
        </div>
        <SessionReviewPanel
          journalEntries={journalEntries}
          reflections={reflections}
          onChangeReflections={onChangeReflections}
        />
      </div>
    );
  }

  const m = result.metrics;
  const kpiCards: { label: string; value: string; tone?: string }[] = [
    { label: 'TOTAL RETURN', value: `${m.totalReturnPct >= 0 ? '+' : ''}${m.totalReturnPct.toFixed(2)}%`, tone: m.totalReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]' },
    { label: 'CAGR (ANN.)', value: `${m.cagrPct >= 0 ? '+' : ''}${m.cagrPct.toFixed(2)}%`, tone: m.cagrPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]' },
    { label: 'ALPHA (CAPM)', value: `${m.alphaPct >= 0 ? '+' : ''}${m.alphaPct.toFixed(2)}%`, tone: m.alphaPct >= 0 ? 'text-[#FFD000]' : 'text-[#FF3B30]' },
    { label: 'BETA VS BENCH', value: m.beta.toFixed(2), tone: 'text-[#38BDF8]' },
    { label: 'SHARPE RATIO', value: m.sharpeRatio.toFixed(2), tone: 'text-[#FFD000]' },
    { label: 'SORTINO RATIO', value: m.sortinoRatio.toFixed(2), tone: 'text-[#FF9900]' },
    { label: 'CALMAR RATIO', value: m.calmarRatio.toFixed(2), tone: 'text-[#E5E5E5]' },
    { label: 'INFO RATIO', value: m.informationRatio.toFixed(2), tone: 'text-[#38BDF8]' },
    { label: 'MAX DRAWDOWN', value: `${m.maxDrawdownPct.toFixed(2)}%`, tone: 'text-[#FF3B30]' },
    { label: 'MAX DD BARS', value: `${m.maxDrawdownDurationBars}`, tone: 'text-[#E5E5E5]' },
    { label: 'ANNUAL VOL', value: `${m.annualVolPct.toFixed(2)}%`, tone: 'text-[#38BDF8]' },
    { label: 'DAILY VAR 95%', value: `${m.var95Pct.toFixed(2)}%`, tone: 'text-[#FF3B30]' },
    { label: 'CVAR (ES 95%)', value: `${m.cvar95Pct.toFixed(2)}%`, tone: 'text-[#FF3B30]' },
    { label: 'WIN RATE', value: `${m.winRatePct.toFixed(1)}%`, tone: 'text-[#00D26A]' },
    { label: 'PROFIT FACTOR', value: m.profitFactor.toFixed(2), tone: 'text-[#00D26A]' },
    { label: 'EXPECTANCY', value: `$${m.expectancy.toFixed(2)}`, tone: m.expectancy >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]' },
    { label: 'AVG WIN / LOSS', value: `+${m.avgWinPct.toFixed(1)}% / ${m.avgLossPct.toFixed(1)}%`, tone: 'text-[#E5E5E5]' },
    { label: 'EXPOSURE TIME', value: `${m.exposurePct.toFixed(1)}%`, tone: 'text-[#FF9900]' },
  ];

  return (
    <div className="p-3 space-y-3 min-h-[calc(100vh-140px)] flex flex-col">
      {/* Header & KPI Matrix */}
      <div className="bg-[#080808] border border-[#261D10] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b border-[#1E170C]">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-base font-bold text-[#FF9900] tracking-wider">
              INSTITUTIONAL TEAR SHEET · {result.config.name}
            </h1>
            <span className="font-mono text-[11px] text-[#A88654]">
              {result.config.symbol} · {result.config.strategyType} · {result.config.sizingModel}
            </span>
          </div>
          <button
            onClick={exportCsv}
            className="bb-keycap px-3 py-1 bg-[#141E2B] border border-[#38BDF8] text-[#38BDF8] font-mono text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>EXPORT LEDGER CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 font-mono tabular-nums">
          {kpiCards.map((k) => (
            <div key={k.label} className="bg-[#0C0A07] border border-[#1E170C] px-2.5 py-2">
              <div className="text-[10px] text-[#8C734B]">{k.label}</div>
              <div className={`text-sm font-bold mt-0.5 ${k.tone ?? 'text-[#E5E5E5]'}`}>{k.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Monthly Returns Heatmap + Histograms */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              MONTHLY RETURNS ATTRIBUTION MATRIX (%)
            </h2>
            <span className="font-mono text-[10px] text-[#8C734B]">COMP. MONTHLY %</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[10px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] text-[#A88654]">
                  <th className="p-1.5 text-left">YEAR</th>
                  {MONTHS.map((mo) => (
                    <th key={mo} className="p-1.5 text-center">
                      {mo}
                    </th>
                  ))}
                  <th className="p-1.5 text-right text-[#FFD000]">YTD</th>
                </tr>
              </thead>
              <tbody>
                {years.map((yr) => {
                  const rowMonths = MONTHS.map((_, idx) =>
                    result.monthlyReturns.find((mr) => mr.year === yr && mr.month === idx + 1)
                  );
                  const ytd = rowMonths.reduce(
                    (acc, mr) => (mr ? acc * (1 + mr.returnPct / 100) : acc),
                    1
                  );
                  const ytdPct = (ytd - 1) * 100;
                  return (
                    <tr key={yr} className="border-t border-[#16110A]">
                      <td className="p-1.5 font-bold text-[#FF9900]">{yr}</td>
                      {rowMonths.map((mr, idx) => {
                        if (!mr) {
                          return (
                            <td key={idx} className="p-1.5 text-center text-[#3D3120] bg-[#060606]">
                              --
                            </td>
                          );
                        }
                        const bg =
                          mr.returnPct >= 4
                            ? 'bg-[#064E29] text-[#6EE7B7]'
                            : mr.returnPct > 0
                            ? 'bg-[#0B2918] text-[#86EFAC]'
                            : mr.returnPct <= -4
                            ? 'bg-[#450A0A] text-[#FCA5A5]'
                            : 'bg-[#260D0D] text-[#F87171]';
                        return (
                          <td key={idx} className={`p-1.5 text-center border border-black ${bg}`}>
                            {mr.returnPct >= 0 ? '+' : ''}
                            {mr.returnPct.toFixed(1)}
                          </td>
                        );
                      })}
                      <td
                        className={`p-1.5 text-right font-bold ${
                          ytdPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'
                        }`}
                      >
                        {ytdPct >= 0 ? '+' : ''}
                        {ytdPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-3 bg-[#080808] border border-[#261D10] p-3">
          <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider mb-2">
            BAR RETURN DISTRIBUTION
          </h2>
          <ReturnHistogramChart buckets={result.returnHistogram} />
        </div>

        <div className="xl:col-span-3 bg-[#080808] border border-[#261D10] p-3">
          <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider mb-2">
            ROLLING 30-BAR SHARPE RATIO
          </h2>
          <RollingSharpeChart series={result.series} />
        </div>
      </div>

      {/* Time-of-Day (ET) Heatmap & 10-Asset Correlation Matrix */}
      <TearSheetAnalyticsPanel
        trades={result.trades}
        journalEntries={journalEntries}
      />

      {/* Dense Trade Execution Ledger */}
      <div className="bg-[#080808] border border-[#261D10] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            TRADE EXECUTION LEDGER ({filteredTrades.length} OF {result.trades.length})
          </h2>
          <div className="flex items-center gap-1 bg-[#110D07] border border-[#2A2012] p-0.5 font-mono text-[10px]">
            {(['ALL', 'WINS', 'LOSSES', 'STOP_LOSS'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setTradeFilter(f)}
                className={`px-2.5 py-1 cursor-pointer ${
                  tradeFilter === f
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-80">
          <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
            <thead>
              <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654] sticky top-0">
                <th className="py-2 px-2 text-left">#</th>
                <th className="py-2 px-2 text-left">SIDE</th>
                <th className="py-2 px-2 text-left">ENTRY DATE</th>
                <th className="py-2 px-2 text-left">EXIT DATE</th>
                <th className="py-2 px-2 text-right">ENTRY $</th>
                <th className="py-2 px-2 text-right">EXIT $</th>
                <th className="py-2 px-2 text-right">SHARES</th>
                <th className="py-2 px-2 text-right">NET PNL</th>
                <th className="py-2 px-2 text-right">RET %</th>
                <th className="py-2 px-2 text-right">BARS</th>
                <th className="py-2 px-2 text-right">MAE%</th>
                <th className="py-2 px-2 text-right">MFE%</th>
                <th className="py-2 px-2 text-right">REASON</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrades.map((t) => {
                const win = t.pnl >= 0;
                return (
                  <tr key={t.id} className="border-b border-[#16110A] hover:bg-[#120E08]">
                    <td className="py-1.5 px-2 text-[#8C734B]">{t.id}</td>
                    <td className={`py-1.5 px-2 font-bold ${t.side === 'LONG' ? 'text-[#00D26A]' : 'text-[#38BDF8]'}`}>
                      {t.side}
                    </td>
                    <td className="py-1.5 px-2 text-[#D4D4D4]">{t.entryDate}</td>
                    <td className="py-1.5 px-2 text-[#D4D4D4]">{t.exitDate}</td>
                    <td className="py-1.5 px-2 text-right">${t.entryPrice.toFixed(2)}</td>
                    <td className="py-1.5 px-2 text-right">${t.exitPrice.toFixed(2)}</td>
                    <td className="py-1.5 px-2 text-right text-[#E5E5E5]">{t.shares}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${win ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {win ? '+' : '-'}${Math.abs(t.pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className={`py-1.5 px-2 text-right ${win ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {win ? '+' : ''}
                      {t.returnPct.toFixed(2)}%
                    </td>
                    <td className="py-1.5 px-2 text-right text-[#A88654]">{t.barsHeld}</td>
                    <td className="py-1.5 px-2 text-right text-[#FF3B30]">{t.maePct.toFixed(2)}%</td>
                    <td className="py-1.5 px-2 text-right text-[#00D26A]">+{t.mfePct.toFixed(2)}%</td>
                    <td className="py-1.5 px-2 text-right text-[#FFD000]">{t.exitReason}</td>
                  </tr>
                );
              })}
              {filteredTrades.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-6 text-center text-[#7D6644]">
                    No trades match filter {tradeFilter}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Session Review & Printable Report */}
      <SessionReviewPanel
        journalEntries={journalEntries}
        reflections={reflections}
        onChangeReflections={onChangeReflections}
      />
    </div>
  );
};
