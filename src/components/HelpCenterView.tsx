import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Download, HelpCircle, Keyboard, Loader2, Search, ShieldCheck, Terminal } from 'lucide-react';
import type { TerminalTab } from '../types/quant';
import { apiFetch } from '../lib/authClient';

interface HelpCenterViewProps {
  onNavigateTab: (tab: TerminalTab) => void;
}

interface FaqItem {
  id: string;
  category: 'DATA' | 'PAPER' | 'PROP' | 'OPTIONS' | 'BROKERS' | 'QUANT';
  question: string;
  answer: string;
}

const MODULES: { tab: TerminalTab; keycap: string; name: string; summary: string }[] = [
  {
    tab: 'MKT',
    keycap: 'F1',
    name: 'MARKETS & MULTI-ASSET SCREENER',
    summary:
      'Live multi-asset screener covering Equities, ETFs, Crypto, CME Futures (ES/MES/NQ/MNQ/RTY/YM/GC/CL), and Spot FX/DXY with interactive OHLCV candlestick charts, EMA/Bollinger/VWAP overlays, Level 2 DOM, and a full-width ticker heatmap.',
  },
  {
    tab: 'FX',
    keycap: 'FX',
    name: 'GLOBAL FX DESK & MACRO RATES',
    summary:
      '10 spot FX pairs + DXY quote board with live ECB/Yahoo FX pricing, carry (bps), 3M forward points, per-pair Tier-1 event blackout badges, US Treasury yield curve (3M–30Y), G8 central bank policy rates, 60-day FX correlation matrix, and pip/lot position sizing.',
  },
  {
    tab: 'SCAN',
    keycap: 'F12',
    name: 'MULTI-ASSET SCANNER',
    summary:
      'Real-time cross-asset opportunity scanner with asset-class filters (Futures, Equities, Crypto, Forex), momentum/change rankings, watchlist pinning, and one-click drill-down into charts or the risk ticket.',
  },
  {
    tab: 'LAB',
    keycap: 'F2',
    name: 'STRATEGY BACKTEST LAB',
    summary:
      'Event-driven backtester supporting 6 quantitative engines (EMA Crossover, RSI Mean Reversion, Bollinger Breakout, MACD Momentum, Z-Score Stat-Arb, Multi-Factor Quant), 4 position sizing models, ATR stop-loss/take-profit brackets, commission & slippage modeling, and authentic CME futures tick/point multipliers.',
  },
  {
    tab: 'PROP',
    keycap: 'F3',
    name: 'FUTURES PROP FIRM EVALUATOR',
    summary:
      'Simulates Apex Trader Funding, FundedNext Futures, Topstep, TakeProfitTrader, and MyFundedFutures evaluations. Tracks high-water mark trailing drawdown (Intraday vs EOD vs Static), daily loss limits, consistency % rules, EOD flatten discipline, and executes 250-run Monte Carlo pass probability stress tests.',
  },
  {
    tab: 'OPT',
    keycap: 'F4',
    name: 'OPTIONS CHAIN, GREEKS & STRATEGY LAB',
    summary:
      'Full Black-Scholes-Merton pricing engine with volatility skew surface, multi-leg payoff diagram (Expiration vs T+0 curve), portfolio Greeks (Delta, Gamma, Theta, Vega), 9 spread templates (Iron Condor, Straddle, Verticals, Covered Call), and historical delta/DTE strategy backtesting.',
  },
  {
    tab: 'TEAR',
    keycap: 'F5',
    name: 'INSTITUTIONAL TEAR SHEET',
    summary:
      'Deep risk-adjusted performance audit: Sharpe, Sortino, Calmar, Information Ratio, Alpha, Beta, VaR/CVaR (95%), win/loss expectancy, monthly return calendar heatmap, MAE/MFE trade excursion distribution, and downloadable CSV ledger.',
  },
  {
    tab: 'MODL',
    keycap: 'F6',
    name: 'ALPHA MODEL BUILDER & CODE GENERATOR',
    summary:
      'Composite multi-factor alpha studio with interactive 7×7 parameter sweep heatmap to detect overfitting vs robust parameter plateaus. Generates downloadable Python (Backtrader/VectorBT) and PineScript v5 algo templates and deploys strategies straight to the OMS.',
  },
  {
    tab: 'ALGO',
    keycap: 'F7',
    name: 'ALGO OMS & PAPER BROKERAGE DESK',
    summary:
      'Live Order Management System and Paper Brokerage treasury desk. Fund, withdraw, or reset your virtual margin account, route Market/Limit/Stop orders matched tick-by-tick, monitor CME futures margin & excess liquidity, flatten positions, and execute algo ticks.',
  },
  {
    tab: 'NEWS',
    keycap: 'F9',
    name: 'LIVE FINANCIAL NEWS WIRE',
    summary:
      'Zero-fee live RSS financial news aggregator pulling breaking headlines from MarketWatch, CNBC Markets, the Federal Reserve, and Cointelegraph with automatic ticker tagging for instant chart drill-down.',
  },
  {
    tab: 'CONN',
    keycap: 'F8',
    name: 'BROKER CONNECTIVITY GATEWAY',
    summary:
      'Unified IBrokerAdapter gateway supporting Paper Sandbox, Interactive Brokers (Futures, Options & Equities), Alpaca (Paper & Live), OANDA v20 (Practice & Live FX), Exness (MT5 Companion Bridge), AvaFutures (MT5/CQG Bridge), and Rithmic Futures.',
  },
  {
    tab: 'RPLY',
    keycap: 'F11',
    name: 'HISTORICAL MARKET REPLAY',
    summary:
      'Bar-by-bar trade simulator for practicing entries, stops, and opening range executions on historical sessions with instant P&L review and journal logging.',
  },
];

const FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'DATA',
    question: 'Are the futures and market prices real live exchange feeds?',
    answer:
      'Out of the box without external broker credentials, IRIDIUM663 runs a calibrated deterministic GARCH multi-regime market simulator anchored to realistic reference levels for ES/MES, NQ/MNQ, RTY, GC, CL, Equities, ETFs, and Crypto. When you connect an Alpaca API key in [F8] CONN, historical bars and order routing automatically switch to live Alpaca IEX/REST v2 data. When you connect an Interactive Brokers Client Portal Gateway, the terminal binds to your authenticated IBKR session.',
  },
  {
    id: 'faq-2',
    category: 'PAPER',
    question: 'How does the upgraded IRIDIUM663 Paper Brokerage work?',
    answer:
      'In [F7] ALGO, the built-in Paper Brokerage now models institutional margin, cash, excess liquidity, realized & unrealized PnL, and commissions. You can deposit extra virtual capital, withdraw excess cash, or reset your account to any starting balance ($50K, $100K, $250K, or custom). Market orders fill immediately at the live bid/ask, while Limit and Stop orders rest as WORKING orders and automatically match when live ticks cross your price.',
  },
  {
    id: 'faq-3',
    category: 'PAPER',
    question: 'How are CME Futures (ES, MES, NQ, MNQ, GC, CL) settled in Paper Trading?',
    answer:
      'Unlike stocks where cash pays full notional share value, CME futures positions reserve Initial Margin per contract (e.g., $13,200/ES or $1,320/MES) and settle realized profit/loss directly into cash upon closing or reducing contracts using the true point multiplier ($50/pt for ES, $5/pt for MES, $20/pt for NQ, $2/pt for MNQ, $100/oz for GC, $1,000/bbl for CL), minus per-side exchange/clearing commissions.',
  },
  {
    id: 'faq-4',
    category: 'PROP',
    question: 'What is the difference between Intraday Trailing and EOD Trailing Drawdown?',
    answer:
      'Intraday Trailing Drawdown (used by Apex Trader Funding) moves your liquidation floor upward in real time with open unrealized trade highs, meaning a trade that goes +$1,500 green and pulls back reduces your trailing cushion even if you close flat. End-of-Day (EOD) Trailing Drawdown (used by Topstep, MyFundedFutures, and TakeProfitTrader funded/eval tiers) only ratchets the floor based on closed daily balance.',
  },
  {
    id: 'faq-5',
    category: 'OPTIONS',
    question: 'How accurate are the Options Lab prices, Greeks, and backtests?',
    answer:
      'The Options Lab computes theoretical prices and exact analytical Greeks (Delta, Gamma, Theta, Vega) using the Black-Scholes-Merton model with strike-dependent implied volatility skew (put skew & convexity smile). Multi-leg payoff curves plot both Expiration P&L and instantaneous T+0 mark-to-market curves, and the historical tester rolls spreads across actual historical bars using realized volatility.',
  },
  {
    id: 'faq-6',
    category: 'BROKERS',
    question: 'How do I connect Exness, AvaFutures, IBKR, OANDA, or Alpaca to trade real orders?',
    answer:
      'Open [F8] CONN. For Alpaca and OANDA v20 (Practice or Live), enter your API credentials directly—requests run strictly from the server to their official HTTPS endpoints. For Interactive Brokers (Equities, Futures & Options), run the IBKR Client Portal Gateway and connect your authenticated session. For personal Exness (FX/Metals) or AvaFutures (Futures) MT5 accounts, download the starter Python MT5 bridge script right inside [F8] CONN, run it next to your logged-in MetaTrader 5 terminal, and enter your bridge URL to sync balances, positions, and transmit real orders.',
  },
  {
    id: 'faq-fx',
    category: 'QUANT',
    question: 'How do FX pip spread, overnight swap, and session filters work in backtests?',
    answer:
      'When you load any Forex pair in [F2] LAB, the terminal switches to FX decimal precision (including 3 decimals for JPY pairs), deducts your configured pip spread on entries and exits, accrues daily swap/rollover drag while positions remain open, and restricts new entries to your chosen UTC session (London, New York, Overlap, or Tokyo). All sweeps and walk-forward folds use the same FX friction model.',
  },
  {
    id: 'faq-7',
    category: 'DATA',
    question: 'Where does the free Financial News Wire pull headlines from?',
    answer:
      'The [F9] NEWS module fetches live public RSS feeds directly from MarketWatch Real-Time, MarketWatch MarketPulse, CNBC Markets, the Federal Reserve press wire, and Cointelegraph. All XML/HTML markup is stripped server-side so headlines render safely with zero external API keys or paid subscriptions.',
  },
  {
    id: 'faq-8',
    category: 'QUANT',
    question: 'What position sizing models are included in the backtester?',
    answer:
      'You can choose between Fixed % Equity, Volatility Target (scales exposure inversely to trailing realized volatility toward your annual vol target), Fractional Half-Kelly (derived from rolling edge and payoff ratio), and ATR Risk Parity (sizes each trade so a stop-loss hit equals a capped fraction of account equity). For futures, you can also test explicit fixed contract counts.',
  },
];

export const HelpCenterView: React.FC<HelpCenterViewProps> = ({ onNavigateTab }) => {
  const [query, setQuery] = useState('');
  const [faqCategory, setFaqCategory] = useState<'ALL' | FaqItem['category']>('ALL');
  const [openFaqIds, setOpenFaqIds] = useState<Set<string>>(new Set(['faq-1', 'faq-2', 'faq-4']));
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleDownloadManual = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setPdfNotice(null);
    try {
      const resp = await apiFetch('/api/manual/pdf');
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new Error(body || `HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'IRIDIUM663_Quant_Lab_Comprehensive_Manual.pdf';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setPdfNotice({ kind: 'ok', text: 'PDF manual downloaded.' });
    } catch (err) {
      setPdfNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to download PDF manual.',
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQS.filter((f) => {
      if (faqCategory !== 'ALL' && f.category !== faqCategory) return false;
      if (q && !f.question.toLowerCase().includes(q) && !f.answer.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [query, faqCategory]);

  return (
    <div className="p-3 space-y-3">
      {/* Banner Header */}
      <div className="bg-[#080808] border border-[#261D10] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E170C] pb-3 mb-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-base font-bold text-[#FF9900] tracking-wider">
              IRIDIUM663 QUANT LAB — TERMINAL REFERENCE MANUAL &amp; FAQ
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[10px] text-[#38BDF8] hidden sm:inline">
              INSTITUTIONAL QUANTITATIVE RESEARCH &amp; EXECUTION PLATFORM
            </span>
            <button
              type="button"
              onClick={handleDownloadManual}
              disabled={downloadingPdf}
              className="bb-keycap inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FF9900] hover:bg-[#FFB020] disabled:opacity-60 text-black font-mono text-[11px] font-bold tracking-wider border border-[#FFD400] cursor-pointer transition-colors"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {downloadingPdf ? 'GENERATING PDF...' : 'DOWNLOAD MANUAL (PDF)'}
            </button>
          </div>
        </div>

        <p className="font-sans text-xs text-[#C4A474] leading-relaxed max-w-4xl">
          IRIDIUM663 Quant Lab integrates multi-asset market surveillance, quantitative strategy backtesting, futures prop-firm rule evaluation, Black-Scholes options analytics, algorithmic model code generation, live financial news, and multi-broker order execution into a unified low-latency workstation.
        </p>

        {pdfNotice && (
          <div
            className={`mt-2.5 inline-flex items-center gap-2 px-2.5 py-1 border font-mono text-[11px] ${
              pdfNotice.kind === 'ok'
                ? 'bg-[#071A12] border-[#00D26A]/50 text-[#00D26A]'
                : 'bg-[#1F0B0B] border-[#FF4D4D]/50 text-[#FF6B6B]'
            }`}
          >
            {pdfNotice.text}
          </div>
        )}

        {/* Workflow Ribbon */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 font-mono text-[10px]">
          {[
            { step: '1. ANALYZE', tab: 'MKT' as TerminalTab, desc: 'Screener & Charts' },
            { step: '2. BACKTEST', tab: 'LAB' as TerminalTab, desc: '6 Quant Engines' },
            { step: '3. PROP AUDIT', tab: 'PROP' as TerminalTab, desc: 'Apex / Topstep MC' },
            { step: '4. OPTIONS', tab: 'OPT' as TerminalTab, desc: 'Chain & Payoffs' },
            { step: '5. TEAR SHEET', tab: 'TEAR' as TerminalTab, desc: 'Sharpe / VaR / MAE' },
            { step: '6. OPTIMIZE', tab: 'MODL' as TerminalTab, desc: '7x7 Grid & Code' },
            { step: '7. EXECUTE', tab: 'ALGO' as TerminalTab, desc: 'Paper & Algo OMS' },
            { step: '8. SCALE', tab: 'CONN' as TerminalTab, desc: 'Alpaca / IBKR' },
          ].map((w) => (
            <button
              key={w.step}
              type="button"
              onClick={() => onNavigateTab(w.tab)}
              className="text-left p-2 bg-[#0F0C07] border border-[#2B2112] hover:border-[#FF9900] cursor-pointer transition-colors"
            >
              <div className="text-[#FF9900] font-bold">{w.step}</div>
              <div className="text-[#A88654] mt-0.5">{w.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Modules & Shortcuts (Left) + Searchable FAQ (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left: Module Reference & Keyboard Mnemonics */}
        <div className="xl:col-span-6 space-y-3">
          <div className="bg-[#080808] border border-[#261D10] p-3">
            <div className="flex items-center gap-2 border-b border-[#1E170C] pb-2 mb-2.5">
              <Terminal className="w-4 h-4 text-[#FF9900]" />
              <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
                TERMINAL MODULES ARCHITECTURE
              </h2>
            </div>

            <div className="space-y-2">
              {MODULES.map((m) => (
                <div
                  key={m.tab}
                  className="p-2.5 bg-[#0C0A07] border border-[#1E170C] hover:border-[#453318] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="px-1.5 py-0.5 bg-[#FF9900] text-black font-bold text-[10px]">
                        {m.keycap}
                      </span>
                      <span className="font-bold text-[#FFD000]">{m.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab(m.tab)}
                      className="font-mono text-[10px] text-[#38BDF8] hover:underline cursor-pointer"
                    >
                      OPEN [{m.tab}]
                    </button>
                  </div>
                  <p className="font-sans text-xs text-[#A88654] leading-relaxed">{m.summary}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#080808] border border-[#261D10] p-3">
            <div className="flex items-center gap-2 border-b border-[#1E170C] pb-2 mb-2.5">
              <Keyboard className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
                KEYCAPS, COMMAND MNEMONICS &amp; RISK FORMULAS
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
              <div className="space-y-1.5">
                <div className="text-[#38BDF8] font-bold text-[10px]">KEYBOARD SHORTCUTS</div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#FFD000]">F1 – F10</span>
                  <span className="text-[#D4D4D4]">Jump to Module</span>
                </div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#FFD000]">CMD+K / /</span>
                  <span className="text-[#D4D4D4]">Focus Command Bar</span>
                </div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#FFD000]">SPACE</span>
                  <span className="text-[#D4D4D4]">Run Active Backtest</span>
                </div>
                <div className="flex justify-between border-b border-[#16110A] py-1">
                  <span className="text-[#FFD000]">ESC</span>
                  <span className="text-[#D4D4D4]">Halt Running Algos</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[#38BDF8] font-bold text-[10px]">COMMAND BAR EXAMPLES</div>
                <div className="border-b border-[#16110A] py-1 text-[#D4D4D4]">
                  <span className="text-[#FFD000]">ES LAB</span> — Load E-mini S&amp;P &amp; backtest
                </div>
                <div className="border-b border-[#16110A] py-1 text-[#D4D4D4]">
                  <span className="text-[#FFD000]">NQ PROP</span> — Eval Nasdaq in Prop Lab
                </div>
                <div className="border-b border-[#16110A] py-1 text-[#D4D4D4]">
                  <span className="text-[#FFD000]">NEWS / WIRE</span> — Open live RSS wire
                </div>
                <div className="border-b border-[#16110A] py-1 text-[#D4D4D4]">
                  <span className="text-[#FFD000]">HALT</span> — Emergency stop all algos
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Searchable FAQ Accordion */}
        <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E170C] pb-2 mb-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#FF9900]" />
              <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
                FREQUENTLY ASKED QUESTIONS ({filteredFaqs.length})
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-[#110D07] p-0.5 border border-[#2A2012] font-mono text-[10px]">
              {(['ALL', 'DATA', 'PAPER', 'PROP', 'OPTIONS', 'BROKERS', 'QUANT'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFaqCategory(cat)}
                  className={`px-2 py-0.5 cursor-pointer ${
                    faqCategory === cat
                      ? 'bg-[#FF9900] text-black font-bold'
                      : 'text-[#A88654] hover:text-[#FF9900]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#0C0C0C] border border-[#3B2B14] focus-within:border-[#FF9900] px-2.5 py-1.5 mb-3">
            <Search className="w-3.5 h-3.5 text-[#8C734B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search FAQ (e.g. trailing drawdown, margin, live futures, Alpaca, Greeks)..."
              className="w-full bg-transparent text-[#FFD000] placeholder-[#5B482C] font-mono text-xs focus:outline-none"
            />
          </div>

          <div className="space-y-2 flex-1">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqIds.has(faq.id);
              return (
                <div key={faq.id} className="border border-[#241B0F] bg-[#0B0906]">
                  <button
                    type="button"
                    onClick={() => toggleFaq(faq.id)}
                    className="w-full px-3 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-[#141009] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-[10px] font-bold text-[#38BDF8] shrink-0">
                        {faq.category}
                      </span>
                      <span className="font-sans text-xs font-semibold text-[#F3F4F6]">
                        {faq.question}
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#FF9900] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#8C734B] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 border-t border-[#1A140B] font-sans text-xs text-[#C4A474] leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 p-3 bg-[#0D0A06] border border-[#261D10] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#00D26A] shrink-0 mt-0.5" />
            <div className="font-sans text-[11px] text-[#A88654] leading-relaxed">
              <strong className="text-[#FFD000]">Security &amp; Risk Note:</strong> API credentials for Alpaca and Interactive Brokers remain isolated in server memory and are never saved in client storage. Historical simulations and paper fills do not guarantee live execution slippage or exchange liquidity.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
