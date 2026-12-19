import React, { useEffect, useMemo, useState } from 'react';
import { Layers, Play, Plus, Trash2 } from 'lucide-react';
import type {
  OHLCVBar,
  OptionBacktestResult,
  OptionLeg,
  OptionPayoffPoint,
  OptionStrategyTemplate,
  QuoteTick,
  UniverseAsset,
} from '../types/quant';
import {
  buildOptionChain,
  buildTemplateLegs,
  evaluateOptionPortfolio,
  runOptionsStrategyBacktest,
} from '../engine/optionsEngine';

interface OptionsLabViewProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
}

const TEMPLATE_LABELS: Record<OptionStrategyTemplate, string> = {
  IRON_CONDOR: 'Iron Condor (4-Leg Credit)',
  BULL_CALL_SPREAD: 'Bull Call Debit Spread',
  BEAR_PUT_SPREAD: 'Bear Put Debit Spread',
  IRON_BUTTERFLY: 'Iron Butterfly (ATM)',
  SHORT_STRANGLE: 'Short Strangle (Theta)',
  LONG_STRADDLE: 'Long Straddle (Vol Expansion)',
  LONG_CALL: 'Long Call',
  LONG_PUT: 'Long Put',
  COVERED_CALL: 'Covered Call Overwrite',
};

const OptionPayoffChart: React.FC<{
  curve: OptionPayoffPoint[];
  spot: number;
}> = ({ curve, spot }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { minP, maxP, minS, maxS } = useMemo(() => {
    let mp = Infinity;
    let xp = -Infinity;
    for (const pt of curve) {
      mp = Math.min(mp, pt.expiryPnl, pt.t0Pnl, 0);
      xp = Math.max(xp, pt.expiryPnl, pt.t0Pnl, 0);
    }
    if (!Number.isFinite(mp)) {
      mp = -1000;
      xp = 1000;
    }
    const pad = (xp - mp) * 0.1 || 200;
    return {
      minP: mp - pad,
      maxP: xp + pad,
      minS: curve[0]?.spot ?? spot * 0.85,
      maxS: curve[curve.length - 1]?.spot ?? spot * 1.15,
    };
  }, [curve, spot]);

  const w = 680;
  const h = 230;
  const padL = 10;
  const padR = 64;
  const padT = 14;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const xOf = (s: number) => padL + ((s - minS) / Math.max(1e-6, maxS - minS)) * plotW;
  const yOf = (p: number) => padT + ((maxP - p) / Math.max(1, maxP - minP)) * plotH;

  const expPath = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.spot).toFixed(1)} ${yOf(pt.expiryPnl).toFixed(1)}`)
    .join(' ');
  const t0Path = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.spot).toFixed(1)} ${yOf(pt.t0Pnl).toFixed(1)}`)
    .join(' ');

  const active = hoverIdx !== null ? curve[hoverIdx] : curve[Math.floor(curve.length / 2)];
  const zeroY = yOf(0);

  return (
    <div className="w-full select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 border-b border-[#1E170C] font-mono text-[11px] tabular-nums">
        <div className="flex items-center gap-3">
          <span className="text-[#FF9900] font-semibold">EXPIRATION &amp; T+0 PAYOFF PROFILE</span>
          {active && (
            <>
              <span>
                SPOT <strong className="text-[#FFD000]">${active.spot.toFixed(2)}</strong>
              </span>
              <span>
                EXP PNL{' '}
                <strong className={active.expiryPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                  {active.expiryPnl >= 0 ? '+' : '-'}${Math.abs(active.expiryPnl).toLocaleString()}
                </strong>
              </span>
              <span>
                T+0 <strong className="text-[#38BDF8]">${active.t0Pnl.toLocaleString()}</strong>
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="text-[#FF9900]">EXPIRY</span>
          <span className="text-[#38BDF8]">T+0 BSM</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto block bg-[#040404]"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * w;
          const idx = Math.round(((relX - padL) / plotW) * (curve.length - 1));
          if (idx >= 0 && idx < curve.length) setHoverIdx(idx);
        }}
      >
        <line x1={padL} y1={zeroY} x2={w - padR} y2={zeroY} stroke="#453318" strokeWidth="1" />
        <line
          x1={xOf(spot)}
          y1={padT}
          x2={xOf(spot)}
          y2={padT + plotH}
          stroke="#FFD000"
          strokeDasharray="3 3"
          opacity="0.7"
        />

        {[0, 0.5, 1].map((f) => {
          const y = padT + f * plotH;
          const val = maxP - f * (maxP - minP);
          return (
            <text
              key={f}
              x={w - padR + 5}
              y={y + 3}
              fill="#8C734B"
              fontSize="9"
              fontFamily="IBM Plex Mono, monospace"
            >
              ${val.toFixed(0)}
            </text>
          );
        })}

        <path d={t0Path} fill="none" stroke="#38BDF8" strokeWidth="1.4" strokeDasharray="4 2" />
        <path d={expPath} fill="none" stroke="#FF9900" strokeWidth="2" />

        {hoverIdx !== null && curve[hoverIdx] && (
          <line
            x1={xOf(curve[hoverIdx].spot)}
            y1={padT}
            x2={xOf(curve[hoverIdx].spot)}
            y2={padT + plotH}
            stroke="#FFFFFF"
            strokeWidth="0.7"
            opacity="0.5"
          />
        )}
      </svg>
    </div>
  );
};

export const OptionsLabView: React.FC<OptionsLabViewProps> = ({ assets, quotes }) => {
  const optionUnderlyings = useMemo(
    () =>
      assets.filter((a) =>
        [
          'SPY',
          'QQQ',
          'IWM',
          'DIA',
          'ES',
          'MES',
          'NQ',
          'MNQ',
          'GC',
          'CL',
          'NVDA',
          'AAPL',
          'TSLA',
          'MSFT',
          'AMZN',
          'META',
          'AMD',
        ].includes(a.symbol)
      ),
    [assets]
  );

  const [symbol, setSymbol] = useState('SPY');
  const [dte, setDte] = useState(30);
  const [baseIvPct, setBaseIvPct] = useState(21);
  const [template, setTemplate] = useState<OptionStrategyTemplate>('IRON_CONDOR');
  const [legs, setLegs] = useState<OptionLeg[]>(() => buildTemplateLegs('IRON_CONDOR', 594.2, 0.21, 30));

  // Historical Options Backtester state
  const [bars, setBars] = useState<OHLCVBar[]>([]);
  const [profitTargetPct, setProfitTargetPct] = useState(50);
  const [stopLossPct, setStopLossPct] = useState(150);
  const [contractsPerTrade, setContractsPerTrade] = useState(2);
  const [optBacktest, setOptBacktest] = useState<OptionBacktestResult | null>(null);

  const activeAsset = assets.find((a) => a.symbol === symbol);
  const spot = quotes[symbol]?.last ?? activeAsset?.basePrice ?? 594.2;
  const multiplier = activeAsset?.futuresSpec ? activeAsset.futuresSpec.pointValue : 100;

  useEffect(() => {
    const defaultIv = activeAsset ? Math.round(activeAsset.annualVol * 105) : 21;
    setBaseIvPct(defaultIv);
    setLegs(buildTemplateLegs(template, spot, defaultIv / 100, dte));
  }, [symbol]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/market/bars?symbol=${encodeURIComponent(symbol)}&timeframe=1D&limit=360`)
      .then((r) => r.json())
      .then((data: { bars?: OHLCVBar[] }) => {
        if (!cancelled && Array.isArray(data.bars)) {
          setBars(data.bars);
          const bt = runOptionsStrategyBacktest(
            data.bars,
            template,
            dte,
            profitTargetPct,
            stopLossPct,
            contractsPerTrade,
            multiplier
          );
          setOptBacktest(bt);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  useEffect(() => {
    if (bars.length >= 35) {
      const bt = runOptionsStrategyBacktest(
        bars,
        template,
        dte,
        profitTargetPct,
        stopLossPct,
        contractsPerTrade,
        multiplier
      );
      setOptBacktest(bt);
    }
  }, [bars, dte, template, multiplier]);

  const chain = useMemo(
    () => buildOptionChain(spot, baseIvPct / 100, dte),
    [spot, baseIvPct, dte]
  );

  const evaluation = useMemo(
    () => evaluateOptionPortfolio(legs, spot, multiplier),
    [legs, spot, multiplier]
  );

  const applyTemplate = (tpl: OptionStrategyTemplate) => {
    setTemplate(tpl);
    setLegs(buildTemplateLegs(tpl, spot, baseIvPct / 100, dte));
  };

  const addLegFromChain = (
    type: 'CALL' | 'PUT',
    side: 'LONG' | 'SHORT',
    strike: number,
    iv: number,
    premium: number
  ) => {
    setLegs((prev) => [
      ...prev,
      {
        id: `LEG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        side,
        strike,
        dte,
        qty: 1,
        iv,
        premium,
      },
    ]);
  };

  const runHistoricalOptionsTest = () => {
    if (bars.length < 35) return;
    const bt = runOptionsStrategyBacktest(
      bars,
      template,
      dte,
      profitTargetPct,
      stopLossPct,
      contractsPerTrade,
      multiplier
    );
    setOptBacktest(bt);
  };

  return (
    <div className="p-3 space-y-3 min-h-[calc(100vh-140px)] flex flex-col">
      {/* Top Options Control Bar */}
      <div className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wide">
              Options Chain, Greeks &amp; Multi-Leg Strategy Lab
            </h1>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="bg-[#100D08] border border-[#3B2B14] px-2.5 py-1 text-[#FFD000]"
            >
              {optionUnderlyings.map((a) => (
                <option key={a.symbol} value={a.symbol}>
                  {a.symbol} {a.assetClass === 'FUTURES' ? '(FOP)' : '(EQ OPT)'}
                </option>
              ))}
            </select>
            <span className="text-[#E5E5E5] tabular-nums">
              SPOT <strong className="text-[#FF9900]">${spot.toFixed(2)}</strong>
            </span>
            <span className="text-[#8C734B] tabular-nums">MULT ${multiplier}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#8C734B] mr-0.5">DTE</span>
            {[0, 1, 2, 3, 5, 7, 14, 30, 45].map((d) => (
              <button
                key={d}
                onClick={() => {
                  setDte(d);
                  setLegs(buildTemplateLegs(template, spot, baseIvPct / 100, d));
                }}
                className={`px-2 py-0.5 border cursor-pointer ${
                  dte === d
                    ? 'bg-[#FF9900] text-black border-[#FF9900] font-bold'
                    : 'bg-[#100D08] border-[#2E2313] text-[#A88654] hover:text-[#FFD000]'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[#8C734B]">IV {baseIvPct}%</span>
            <input
              type="range"
              min={10}
              max={75}
              value={baseIvPct}
              onChange={(e) => {
                const iv = Number(e.target.value);
                setBaseIvPct(iv);
                setLegs(buildTemplateLegs(template, spot, iv / 100, dte));
              }}
              className="w-24 accent-[#38BDF8]"
            />
          </div>

          <select
            value={template}
            onChange={(e) => applyTemplate(e.target.value as OptionStrategyTemplate)}
            className="bg-[#100D08] border border-[#3B2B14] px-2.5 py-1 text-[#38BDF8]"
          >
            {Object.entries(TEMPLATE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: OMON Option Chain + Multi-Leg Payoff/Greeks */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left: Bloomberg OMON Option Chain */}
        <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] flex flex-col">
          <div className="px-3 py-2 border-b border-[#261D10] flex items-center justify-between">
            <span className="font-display text-xs font-bold text-[#FF9900]">
              {symbol} {dte}-DTE Option Chain (Click Bid to Sell / Ask to Buy)
            </span>
            <span className="font-mono text-[10px] text-[#8C734B]">BLACK-SCHOLES-MERTON</span>
          </div>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full font-mono text-[10px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654] sticky top-0">
                  <th className="py-1.5 px-1.5 text-right">C.DELTA</th>
                  <th className="py-1.5 px-1.5 text-right">C.THETA</th>
                  <th className="py-1.5 px-1.5 text-right text-[#00D26A]">C.BID</th>
                  <th className="py-1.5 px-1.5 text-right text-[#38BDF8]">C.ASK</th>
                  <th className="py-1.5 px-2 text-center bg-[#181209] text-[#FFD000]">STRIKE (IV)</th>
                  <th className="py-1.5 px-1.5 text-right text-[#00D26A]">P.BID</th>
                  <th className="py-1.5 px-1.5 text-right text-[#38BDF8]">P.ASK</th>
                  <th className="py-1.5 px-1.5 text-right">P.THETA</th>
                  <th className="py-1.5 px-1.5 text-right">P.DELTA</th>
                </tr>
              </thead>
              <tbody>
                {chain.map((row) => {
                  const isAtm = Math.abs(row.strike - spot) / spot < 0.008;
                  return (
                    <tr
                      key={row.strike}
                      className={`border-b border-[#16110A] ${
                        isAtm ? 'bg-[#1D1508]' : 'hover:bg-[#110D07]'
                      }`}
                    >
                      <td className="py-1.5 px-1.5 text-right text-[#D4D4D4]">{row.callDelta.toFixed(2)}</td>
                      <td className="py-1.5 px-1.5 text-right text-[#FF3B30]">{row.callTheta.toFixed(2)}</td>
                      <td className="py-1.5 px-1.5 text-right">
                        <button
                          onClick={() => addLegFromChain('CALL', 'SHORT', row.strike, row.iv, row.callBid)}
                          title="Sell Call at Bid"
                          className="text-[#00D26A] hover:underline cursor-pointer"
                        >
                          {row.callBid.toFixed(2)}
                        </button>
                      </td>
                      <td className="py-1.5 px-1.5 text-right">
                        <button
                          onClick={() => addLegFromChain('CALL', 'LONG', row.strike, row.iv, row.callAsk)}
                          title="Buy Call at Ask"
                          className="text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          {row.callAsk.toFixed(2)}
                        </button>
                      </td>
                      <td className="py-1.5 px-2 text-center bg-[#140F07] font-bold text-[#FFD000]">
                        {row.strike.toFixed(row.strike > 1000 ? 0 : 1)}{' '}
                        <span className="text-[#8C734B] font-normal">({row.iv}%)</span>
                      </td>
                      <td className="py-1.5 px-1.5 text-right">
                        <button
                          onClick={() => addLegFromChain('PUT', 'SHORT', row.strike, row.iv, row.putBid)}
                          title="Sell Put at Bid"
                          className="text-[#00D26A] hover:underline cursor-pointer"
                        >
                          {row.putBid.toFixed(2)}
                        </button>
                      </td>
                      <td className="py-1.5 px-1.5 text-right">
                        <button
                          onClick={() => addLegFromChain('PUT', 'LONG', row.strike, row.iv, row.putAsk)}
                          title="Buy Put at Ask"
                          className="text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          {row.putAsk.toFixed(2)}
                        </button>
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#FF3B30]">{row.putTheta.toFixed(2)}</td>
                      <td className="py-1.5 px-1.5 text-right text-[#D4D4D4]">{row.putDelta.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Multi-Leg Payoff, Net Greeks & Active Legs */}
        <div className="xl:col-span-6 flex flex-col gap-3">
          <div className="bg-[#080808] border border-[#261D10] p-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums pb-2.5 border-b border-[#1E170C]">
              <div>
                <div className="text-[10px] text-[#8C734B]">NET CREDIT/DEBIT</div>
                <div className={`text-sm font-bold ${evaluation.netPremiumUsd >= 0 ? 'text-[#00D26A]' : 'text-[#FF9900]'}`}>
                  {evaluation.netPremiumUsd >= 0 ? '+' : '-'}${Math.abs(evaluation.netPremiumUsd).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#8C734B]">MAX PROFIT / LOSS</div>
                <div className="text-xs font-bold text-[#E5E5E5] mt-0.5">
                  <span className="text-[#00D26A]">
                    {typeof evaluation.maxProfitUsd === 'number' ? `$${evaluation.maxProfitUsd}` : 'UNLIM'}
                  </span>
                  {' / '}
                  <span className="text-[#FF3B30]">
                    {typeof evaluation.maxLossUsd === 'number' ? `$${evaluation.maxLossUsd}` : 'UNLIM'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#8C734B]">PROB OF PROFIT</div>
                <div className="text-sm font-bold text-[#FFD000]">{evaluation.popPct}%</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8C734B]">BREAKEVENS</div>
                <div className="text-xs font-bold text-[#38BDF8] mt-0.5">
                  {evaluation.breakevens.length > 0 ? evaluation.breakevens.join(' / ') : '--'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 font-mono text-xs tabular-nums">
              <div>
                <span className="text-[10px] text-[#8C734B]">NET DELTA </span>
                <strong className="text-[#E5E5E5]">{evaluation.netDelta}</strong>
              </div>
              <div>
                <span className="text-[10px] text-[#8C734B]">NET GAMMA </span>
                <strong className="text-[#38BDF8]">{evaluation.netGamma}</strong>
              </div>
              <div>
                <span className="text-[10px] text-[#8C734B]">THETA/DAY </span>
                <strong className={evaluation.netTheta >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                  ${evaluation.netTheta}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-[#8C734B]">NET VEGA </span>
                <strong className="text-[#FFD000]">${evaluation.netVega}</strong>
              </div>
            </div>
          </div>

          <div className="bg-[#080808] border border-[#261D10]">
            <OptionPayoffChart curve={evaluation.payoffCurve} spot={spot} />
          </div>

          {/* Active Legs Table */}
          <div className="bg-[#080808] border border-[#261D10] p-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-display text-xs font-bold text-[#FF9900]">
                Active Option Legs ({legs.length})
              </span>
              <button
                onClick={() => setLegs([])}
                className="font-mono text-[10px] text-[#FF3B30] hover:underline cursor-pointer"
              >
                CLEAR LEGS
              </button>
            </div>
            <div className="overflow-x-auto max-h-36">
              <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
                <thead>
                  <tr className="bg-[#0F0C07] text-[#A88654] border-b border-[#261D10]">
                    <th className="py-1 px-2 text-left">SIDE</th>
                    <th className="py-1 px-2 text-left">TYPE</th>
                    <th className="py-1 px-2 text-right">STRIKE</th>
                    <th className="py-1 px-2 text-right">DTE</th>
                    <th className="py-1 px-2 text-right">QTY</th>
                    <th className="py-1 px-2 text-right">PRICE</th>
                    <th className="py-1 px-2 text-right">DEL</th>
                  </tr>
                </thead>
                <tbody>
                  {legs.map((l) => (
                    <tr key={l.id} className="border-b border-[#16110A]">
                      <td className={`py-1 px-2 font-bold ${l.side === 'LONG' ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                        {l.side}
                      </td>
                      <td className="py-1 px-2 text-[#FFD000]">{l.type}</td>
                      <td className="py-1 px-2 text-right">${l.strike.toFixed(1)}</td>
                      <td className="py-1 px-2 text-right">{l.dte}D</td>
                      <td className="py-1 px-2 text-right">{l.qty}</td>
                      <td className="py-1 px-2 text-right">${l.premium.toFixed(2)}</td>
                      <td className="py-1 px-2 text-right">
                        <button
                          onClick={() => setLegs((prev) => prev.filter((x) => x.id !== l.id))}
                          className="text-[#8C734B] hover:text-[#FF3B30] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {legs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-3 text-center text-[#7D6644]">
                        <Plus className="w-3 h-3 inline mr-1" />
                        Click Bid/Ask in the Option Chain or choose a Strategy Template above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Historical Options Strategy Backtester */}
      <div className="bg-[#080808] border border-[#261D10] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E170C] pb-2">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-sm font-bold text-[#FF9900]">
              Historical Options Strategy Backtester ({symbol} · {TEMPLATE_LABELS[template]})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
            <label className="flex items-center gap-1.5 text-[#A88654]">
              <span>TP %</span>
              <input
                type="number"
                value={profitTargetPct}
                onChange={(e) => setProfitTargetPct(Math.max(10, Number(e.target.value)))}
                className="w-14 bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#00D26A]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#A88654]">
              <span>SL %</span>
              <input
                type="number"
                value={stopLossPct}
                onChange={(e) => setStopLossPct(Math.max(25, Number(e.target.value)))}
                className="w-14 bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FF3B30]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#A88654]">
              <span>CONTRACTS</span>
              <input
                type="number"
                min={1}
                max={25}
                value={contractsPerTrade}
                onChange={(e) => setContractsPerTrade(Math.max(1, Number(e.target.value)))}
                className="w-14 bg-[#100D08] border border-[#3B2B14] px-1.5 py-1 text-[#FFD000]"
              />
            </label>
            <button
              onClick={runHistoricalOptionsTest}
              className="bb-keycap px-3 py-1 bg-[#FF9900] hover:bg-[#FFA928] text-black font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>BACKTEST OPTIONS</span>
            </button>
          </div>
        </div>

        {optBacktest && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-4 space-y-2.5">
              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                <div className="bg-[#0C0A07] border border-[#1E170C] p-2">
                  <div className="text-[10px] text-[#8C734B]">TOTAL RETURN</div>
                  <div className={`text-sm font-bold ${optBacktest.totalReturnPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {optBacktest.totalReturnPct >= 0 ? '+' : ''}
                    {optBacktest.totalReturnPct.toFixed(2)}%
                  </div>
                </div>
                <div className="bg-[#0C0A07] border border-[#1E170C] p-2">
                  <div className="text-[10px] text-[#8C734B]">NET PNL ($100K BASE)</div>
                  <div className={`text-sm font-bold ${optBacktest.netPnlUsd >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {optBacktest.netPnlUsd >= 0 ? '+' : '-'}${Math.abs(optBacktest.netPnlUsd).toLocaleString()}
                  </div>
                </div>
                <div className="bg-[#0C0A07] border border-[#1E170C] p-2">
                  <div className="text-[10px] text-[#8C734B]">WIN RATE</div>
                  <div className="text-sm font-bold text-[#FFD000]">{optBacktest.winRatePct}%</div>
                </div>
                <div className="bg-[#0C0A07] border border-[#1E170C] p-2">
                  <div className="text-[10px] text-[#8C734B]">SHARPE / MAX DD</div>
                  <div className="text-sm font-bold text-[#38BDF8]">
                    {optBacktest.sharpeRatio.toFixed(2)} / <span className="text-[#FF3B30]">{optBacktest.maxDrawdownPct.toFixed(1)}%</span>
                  </div>
                </div>
              </div>
              <div className="font-mono text-[11px] text-[#A88654]">
                Cycles Tested: <strong className="text-[#E5E5E5]">{optBacktest.trades.length}</strong> · Avg Hold:{' '}
                <strong className="text-[#E5E5E5]">{optBacktest.avgDaysHeld} days</strong>
              </div>
            </div>

            <div className="xl:col-span-8 overflow-x-auto max-h-48">
              <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
                <thead>
                  <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                    <th className="py-1.5 px-2 text-left">#</th>
                    <th className="py-1.5 px-2 text-left">ENTRY</th>
                    <th className="py-1.5 px-2 text-left">EXIT</th>
                    <th className="py-1.5 px-2 text-right">SPOT IN/OUT</th>
                    <th className="py-1.5 px-2 text-right">IV IN</th>
                    <th className="py-1.5 px-2 text-right">NET PNL</th>
                    <th className="py-1.5 px-2 text-right">ROR %</th>
                    <th className="py-1.5 px-2 text-right">REASON</th>
                  </tr>
                </thead>
                <tbody>
                  {optBacktest.trades.map((t) => (
                    <tr key={t.id} className="border-b border-[#16110A] hover:bg-[#120E08]">
                      <td className="py-1.5 px-2 text-[#8C734B]">{t.id}</td>
                      <td className="py-1.5 px-2 text-[#D4D4D4]">{t.entryDate}</td>
                      <td className="py-1.5 px-2 text-[#D4D4D4]">{t.exitDate}</td>
                      <td className="py-1.5 px-2 text-right text-[#A88654]">
                        {t.spotEntry.toFixed(1)} → {t.spotExit.toFixed(1)}
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#38BDF8]">{t.ivEntry}%</td>
                      <td className={`py-1.5 px-2 text-right font-bold ${t.pnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                        {t.pnl >= 0 ? '+' : '-'}${Math.abs(t.pnl).toLocaleString()}
                      </td>
                      <td className={`py-1.5 px-2 text-right ${t.returnOnRiskPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                        {t.returnOnRiskPct >= 0 ? '+' : ''}
                        {t.returnOnRiskPct.toFixed(1)}%
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#FFD000]">{t.exitReason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
