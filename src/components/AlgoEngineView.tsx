import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  Calculator,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Unlock,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  BrokerStatus,
  CashTransferRecord,
  DeployedAlgo,
  JournalEntry,
  OrderRecord,
  PaperGuardrails,
  Position,
  QuoteTick,
  UniverseAsset,
} from '../types/quant';
import { TimeAndSalesTape } from './TimeAndSalesTape';
import { RiskCalculatorContent } from './RiskCalculatorModal';
import { ExposureHeatmapPanel } from './ExposureHeatmapPanel';

interface AlgoEngineViewProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  selectedSymbol?: string;
  algos: DeployedAlgo[];
  onToggleAlgoStatus: (id: string, status: DeployedAlgo['status']) => void;
  onRemoveAlgo: (id: string) => void;
  onTriggerAlgoTick: (algo: DeployedAlgo) => void;
  brokerStatus: BrokerStatus | null;
  positions: Position[];
  orders: OrderRecord[];
  transfers: CashTransferRecord[];
  guardrails: PaperGuardrails | null;
  journalEntries: JournalEntry[];
  onSubmitOrder: (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    qty: number;
    orderType: 'MARKET' | 'LIMIT' | 'STOP';
    limitPrice?: number;
    stopPrice?: number;
    stopLossPrice?: number;
    takeProfitPrice?: number;
    assetClass?: 'STK' | 'FUT' | 'OPT' | 'FX';
    conid?: number;
    liveConfirmed?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onManageFunds: (
    action: 'DEPOSIT' | 'WITHDRAWAL' | 'RESET',
    amount: number,
    note?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateGuardrails: (patch: {
    enabled?: boolean;
    maxDailyLossUsd?: number;
    maxTrailingDrawdownUsd?: number;
    autoFlattenOnBreach?: boolean;
    unlock?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSaveJournalEntry: (entry: {
    id?: string;
    symbol?: string;
    side?: 'LONG' | 'SHORT';
    qty?: number;
    entryPrice?: number;
    exitPrice?: number;
    pnl?: number;
    rMultiple?: number;
    setupTag?: string;
    sessionTag?: 'NY_OPEN' | 'NY_PM' | 'LONDON' | 'OVERNIGHT';
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClosePosition: (symbol: string) => Promise<{ ok: boolean; error?: string }>;
  onFlattenAll: () => Promise<{ ok: boolean; error?: string }>;
  onCancelOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  onMaximizeDom?: () => void;
}

export const AlgoEngineView: React.FC<AlgoEngineViewProps> = ({
  assets,
  quotes,
  selectedSymbol,
  algos,
  onToggleAlgoStatus,
  onRemoveAlgo,
  onTriggerAlgoTick,
  brokerStatus,
  positions,
  orders,
  transfers,
  guardrails,
  journalEntries,
  onSubmitOrder,
  onManageFunds,
  onUpdateGuardrails,
  onSaveJournalEntry,
  onClosePosition,
  onFlattenAll,
  onCancelOrder,
  onMaximizeDom,
}) => {
  const [symbol, setSymbol] = useState(selectedSymbol || 'ES');

  React.useEffect(() => {
    if (selectedSymbol) setSymbol(selectedSymbol);
  }, [selectedSymbol]);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [qty, setQty] = useState(2);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT' | 'STOP'>('MARKET');
  const [limitPrice, setLimitPrice] = useState('');
  const [stopPrice, setStopPrice] = useState('');
  const [stopLossPrice, setStopLossPrice] = useState('');
  const [takeProfitPrice, setTakeProfitPrice] = useState('');
  const [ibkrAssetClass, setIbkrAssetClass] = useState<'STK' | 'FUT' | 'OPT'>('STK');
  const [ibkrConid, setIbkrConid] = useState('');
  const [liveConfirmed, setLiveConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderMsg, setOrderMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isLiveMode = brokerStatus?.mode === 'LIVE';
  const isIbkrActive = brokerStatus?.activeProvider === 'IBKR_GATEWAY';

  // DOM OCO bracket tick defaults
  const [useDomOco, setUseDomOco] = useState(true);
  const [ocoSlTicks, setOcoSlTicks] = useState(8);
  const [ocoTpTicks, setOcoTpTicks] = useState(16);

  // Paper Treasury
  const [fundAmount, setFundAmount] = useState('25000');
  const [fundNote, setFundNote] = useState('');
  const [fundMsg, setFundMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fundingBusy, setFundingBusy] = useState(false);

  // Paper Guardrails form state
  const [grDllInput, setGrDllInput] = useState('');
  const [grTrailingInput, setGrTrailingInput] = useState('');
  const [grSaving, setGrSaving] = useState(false);

  // Journal form state
  const [jSetupTag, setJSetupTag] = useState('NY-OPEN-ORB-15M');
  const [jSessionTag, setJSessionTag] = useState<'NY_OPEN' | 'NY_PM' | 'LONDON' | 'OVERNIGHT'>('NY_OPEN');
  const [jNotes, setJNotes] = useState('');
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);

  const isSimulator = (brokerStatus?.activeProvider ?? 'SIMULATOR') === 'SIMULATOR';

  const activeQuote = quotes[symbol];
  const activeAsset = assets.find((a) => a.symbol === symbol);
  const estPx = activeQuote?.last ?? activeAsset?.basePrice ?? 100;
  const tickSize =
    activeAsset?.futuresSpec?.tickSize ??
    (estPx > 500 ? 0.25 : estPx > 20 ? 0.05 : 0.01);
  const precision = tickSize < 0.05 ? 3 : 2;

  const estMargin = activeAsset?.futuresSpec
    ? qty * activeAsset.futuresSpec.initialMargin
    : qty * estPx * 0.5;
  const estCommission = activeAsset?.futuresSpec
    ? qty * activeAsset.futuresSpec.commissionPerSide
    : Math.max(0.5, qty * 0.005);

  const domData = useMemo(() => {
    const midTick = Math.round(estPx / tickSize) * tickSize;
    const vwapPx = activeQuote?.vwap ?? estPx;
    const rawRows: {
      price: number;
      isInsideBid: boolean;
      isInsideAsk: boolean;
      isLast: boolean;
      isVwap: boolean;
      bidDepth: number;
      askDepth: number;
      volProfile: number;
      workingBuyQty: number;
      workingSellQty: number;
      workingSlQty: number;
      workingTpQty: number;
      posQtyHere: number;
      posSideHere?: 'LONG' | 'SHORT';
    }[] = [];

    const workingForSym = orders.filter((o) => o.symbol === symbol && o.status === 'WORKING');
    const openPos = positions.find((p) => p.symbol === symbol);

    for (let offset = 6; offset >= -6; offset--) {
      const lvl = Number((midTick + offset * tickSize).toFixed(precision));
      const dist = Math.abs(offset);
      const pseudoSeed = Math.abs(Math.round(lvl * 100)) % 17;
      const whaleBoost = dist === 3 && pseudoSeed > 10 ? 38 : dist === 5 && pseudoSeed < 6 ? 28 : 0;

      const askDepth =
        offset > 0
          ? offset === 1 && activeQuote?.askSize
            ? Math.max(6, Math.min(180, activeQuote.askSize))
            : Math.max(6, 38 - dist * 3 + pseudoSeed + whaleBoost)
          : 0;
      const bidDepth =
        offset < 0
          ? offset === -1 && activeQuote?.bidSize
            ? Math.max(6, Math.min(180, activeQuote.bidSize))
            : Math.max(6, 42 - dist * 3 + pseudoSeed + whaleBoost)
          : 0;

      const vwapDist = Math.abs(lvl - vwapPx) / tickSize;
      const volProfile = Math.round(
        Math.max(55, 360 * Math.exp(-(vwapDist * vwapDist) / 16) + pseudoSeed * 10)
      );

      let workingBuyQty = 0;
      let workingSellQty = 0;
      let workingSlQty = 0;
      let workingTpQty = 0;
      for (const wo of workingForSym) {
        const wPx = wo.limitPrice ?? wo.stopPrice;
        if (wPx !== undefined && Math.abs(wPx - lvl) < tickSize * 0.6) {
          if (wo.bracketRole === 'STOP_LOSS') workingSlQty += wo.qty;
          else if (wo.bracketRole === 'TAKE_PROFIT') workingTpQty += wo.qty;
          else if (wo.side === 'BUY') workingBuyQty += wo.qty;
          else workingSellQty += wo.qty;
        }
      }

      const posAtRow =
        openPos && Math.abs(openPos.avgEntryPrice - lvl) < tickSize * 0.6;

      rawRows.push({
        price: lvl,
        isInsideBid: offset === -1,
        isInsideAsk: offset === 1,
        isLast: offset === 0,
        isVwap: Math.abs(lvl - vwapPx) < tickSize * 0.55,
        bidDepth,
        askDepth,
        volProfile,
        workingBuyQty,
        workingSellQty,
        workingSlQty,
        workingTpQty,
        posQtyHere: posAtRow ? openPos.qty : 0,
        posSideHere: posAtRow ? openPos.side : undefined,
      });
    }

    let runAsk = 0;
    const cumAsks = new Array<number>(rawRows.length).fill(0);
    for (let i = rawRows.length - 1; i >= 0; i--) {
      if (rawRows[i].askDepth > 0) {
        runAsk += rawRows[i].askDepth;
        cumAsks[i] = runAsk;
      }
    }
    let runBid = 0;
    const cumBids = new Array<number>(rawRows.length).fill(0);
    for (let i = 0; i < rawRows.length; i++) {
      if (rawRows[i].bidDepth > 0) {
        runBid += rawRows[i].bidDepth;
        cumBids[i] = runBid;
      }
    }

    const maxBookDepth = Math.max(
      1,
      ...rawRows.map((r) => Math.max(r.bidDepth, r.askDepth))
    );
    const maxVolProfile = Math.max(1, ...rawRows.map((r) => r.volProfile));
    const totalBid = rawRows.reduce((s, r) => s + r.bidDepth, 0);
    const totalAsk = rawRows.reduce((s, r) => s + r.askDepth, 0);
    const totalLiquidity = Math.max(1, totalBid + totalAsk);

    const levels = rawRows.map((r, idx) => ({
      ...r,
      cumBid: cumBids[idx],
      cumAsk: cumAsks[idx],
      bidHeatPct: r.bidDepth > 0 ? Math.min(100, (r.bidDepth / maxBookDepth) * 100) : 0,
      askHeatPct: r.askDepth > 0 ? Math.min(100, (r.askDepth / maxBookDepth) * 100) : 0,
      volPct: Math.min(100, (r.volProfile / maxVolProfile) * 100),
      isPoc: r.volProfile === maxVolProfile,
      isWhaleBid: r.bidDepth >= maxBookDepth * 0.78,
      isWhaleAsk: r.askDepth >= maxBookDepth * 0.78,
    }));

    return {
      levels,
      vwapPx,
      totalBid,
      totalAsk,
      bidPressurePct: (totalBid / totalLiquidity) * 100,
      askPressurePct: (totalAsk / totalLiquidity) * 100,
      openPos,
    };
  }, [estPx, tickSize, precision, orders, positions, symbol, activeQuote?.vwap, activeQuote?.bidSize, activeQuote?.askSize]);

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setOrderMsg(null);
    if (isLiveMode && !liveConfirmed) {
      setSubmitting(false);
      setOrderMsg({
        ok: false,
        text: 'LIVE SAFETY: Check the live execution confirmation box before transmitting a real-money order.',
      });
      return;
    }
    const res = await onSubmitOrder({
      symbol,
      side,
      qty,
      orderType,
      limitPrice: orderType === 'LIMIT' && limitPrice ? Number(limitPrice) : undefined,
      stopPrice: orderType === 'STOP' && stopPrice ? Number(stopPrice) : undefined,
      stopLossPrice: stopLossPrice ? Number(stopLossPrice) : undefined,
      takeProfitPrice: takeProfitPrice ? Number(takeProfitPrice) : undefined,
      assetClass: isIbkrActive ? ibkrAssetClass : undefined,
      conid: isIbkrActive && ibkrConid ? Number(ibkrConid) : undefined,
      liveConfirmed: isLiveMode ? liveConfirmed : undefined,
    });
    setSubmitting(false);
    if (res.ok) {
      setLiveConfirmed(false);
      setOrderMsg({
        ok: true,
        text: `Order routed: ${side} ${qty} ${symbol} (${orderType})${
          stopLossPrice || takeProfitPrice ? ' + OCO Bracket' : ''
        }`,
      });
    } else {
      setOrderMsg({ ok: false, text: res.error || 'Order rejected' });
    }
    setTimeout(() => setOrderMsg(null), 4000);
  };

  const handleDomClick = async (price: number, clickSide: 'BUY' | 'SELL') => {
    const isBuy = clickSide === 'BUY';
    // On a DOM: buying below/at last is a LIMIT, buying strictly above last is a STOP breakout. Vice versa for SELL.
    const ordType: 'LIMIT' | 'STOP' = isBuy
      ? price <= estPx + tickSize * 0.25
        ? 'LIMIT'
        : 'STOP'
      : price >= estPx - tickSize * 0.25
      ? 'LIMIT'
      : 'STOP';

    const sl = useDomOco
      ? Number((isBuy ? price - ocoSlTicks * tickSize : price + ocoSlTicks * tickSize).toFixed(precision))
      : undefined;
    const tp = useDomOco
      ? Number((isBuy ? price + ocoTpTicks * tickSize : price - ocoTpTicks * tickSize).toFixed(precision))
      : undefined;

    const res = await onSubmitOrder({
      symbol,
      side: clickSide,
      qty,
      orderType: ordType,
      limitPrice: ordType === 'LIMIT' ? price : undefined,
      stopPrice: ordType === 'STOP' ? price : undefined,
      stopLossPrice: sl,
      takeProfitPrice: tp,
    });
    setOrderMsg(
      res.ok
        ? {
            ok: true,
            text: `DOM ${clickSide} ${ordType} ${qty} ${symbol} @ $${price.toFixed(precision)}${
              useDomOco ? ` (OCO SL $${sl} / TP $${tp})` : ''
            }`,
          }
        : { ok: false, text: res.error || 'DOM order rejected' }
    );
    setTimeout(() => setOrderMsg(null), 4000);
  };

  const triggerFunding = async (
    action: 'DEPOSIT' | 'WITHDRAWAL' | 'RESET',
    amount: number,
    note?: string
  ) => {
    setFundingBusy(true);
    setFundMsg(null);
    const res = await onManageFunds(action, amount, note);
    setFundingBusy(false);
    if (res.ok) {
      setFundMsg({
        ok: true,
        text: `${action} of $${amount.toLocaleString()} settled to paper ledger.`,
      });
      setFundNote('');
    } else {
      setFundMsg({ ok: false, text: res.error || 'Funding transaction failed' });
    }
    setTimeout(() => setFundMsg(null), 4000);
  };

  const journalStats = useMemo(() => {
    const count = journalEntries.length;
    const wins = journalEntries.filter((j) => j.pnl > 0).length;
    const netPnl = journalEntries.reduce((s, j) => s + j.pnl, 0);
    const avgR = count > 0 ? journalEntries.reduce((s, j) => s + j.rMultiple, 0) / count : 0;
    return {
      count,
      winRate: count > 0 ? (wins / count) * 100 : 0,
      netPnl,
      avgR,
    };
  }, [journalEntries]);

  const effectiveDll = grDllInput !== '' ? Number(grDllInput) : guardrails?.maxDailyLossUsd ?? 1500;
  const effectiveTrailing =
    grTrailingInput !== '' ? Number(grTrailingInput) : guardrails?.maxTrailingDrawdownUsd ?? 3000;

  return (
    <div className="p-3 space-y-3">
      {/* Institutional Paper Brokerage Treasury, Margin & Account Desk */}
      <div className="bg-[#080808] border border-[#261D10] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E170C] pb-2 mb-3">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              INSTITUTIONAL PAPER BROKERAGE &amp; MARGIN TREASURY
            </h1>
            <span className="font-mono text-[10px] text-[#38BDF8]">
              ACCT {brokerStatus?.accountId ?? 'IR663-PRIME-PAPER'} · {brokerStatus?.activeProvider ?? 'SIMULATOR'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <button
              type="button"
              disabled={!isSimulator || fundingBusy}
              onClick={() => triggerFunding('DEPOSIT', 10_000, 'Quick Top-Up +$10K')}
              className="px-2 py-1 bg-[#0A2918] border border-[#00D26A] hover:bg-[#0F3D24] disabled:opacity-40 text-[#6EE7B7] font-bold cursor-pointer"
            >
              +$10K
            </button>
            <button
              type="button"
              disabled={!isSimulator || fundingBusy}
              onClick={() => triggerFunding('DEPOSIT', 50_000, 'Quick Top-Up +$50K')}
              className="px-2 py-1 bg-[#0A2918] border border-[#00D26A] hover:bg-[#0F3D24] disabled:opacity-40 text-[#6EE7B7] font-bold cursor-pointer"
            >
              +$50K
            </button>
            <button
              type="button"
              disabled={!isSimulator || fundingBusy}
              onClick={() => triggerFunding('DEPOSIT', 100_000, 'Desk Capital Injection +$100K')}
              className="px-2 py-1 bg-[#0A2918] border border-[#00D26A] hover:bg-[#0F3D24] disabled:opacity-40 text-[#6EE7B7] font-bold cursor-pointer"
            >
              +$100K
            </button>
            <span aria-hidden="true" className="text-[#3B2B14] mx-1">
              |
            </span>
            {[50_000, 100_000, 250_000].map((bal) => (
              <button
                key={bal}
                type="button"
                disabled={!isSimulator || fundingBusy}
                onClick={() => triggerFunding('RESET', bal, `Account Reset to $${(bal / 1000).toFixed(0)}K`)}
                className="px-2 py-1 bg-[#17120A] border border-[#3B2B14] hover:border-[#FF9900] disabled:opacity-40 text-[#FFD000] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>RESET ${(bal / 1000).toFixed(0)}K</span>
              </button>
            ))}
          </div>
        </div>

        {/* 8-Column Prime Brokerage Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 font-mono tabular-nums pb-3 border-b border-[#16110A]">
          <div>
            <div className="text-[10px] text-[#8C734B]">NET LIQUIDATION</div>
            <div className="text-sm font-bold text-[#FFD000]">
              ${(brokerStatus?.equity ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">FREE CASH</div>
            <div className="text-sm font-bold text-[#E5E5E5]">
              ${(brokerStatus?.cash ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">INIT MARGIN USED</div>
            <div className="text-sm font-bold text-[#38BDF8]">
              ${(brokerStatus?.marginUsed ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">EXCESS LIQUIDITY</div>
            <div className="text-sm font-bold text-[#00D26A]">
              ${(brokerStatus?.excessLiquidity ?? brokerStatus?.cash ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">BUYING POWER</div>
            <div className="text-sm font-bold text-[#FF9900]">
              ${(brokerStatus?.buyingPower ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">REALIZED PNL</div>
            <div className={`text-sm font-bold ${(brokerStatus?.realizedPnl ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
              {(brokerStatus?.realizedPnl ?? 0) >= 0 ? '+' : '-'}${Math.abs(brokerStatus?.realizedPnl ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">UNREALIZED PNL</div>
            <div className={`text-sm font-bold ${(brokerStatus?.unrealizedPnl ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
              {(brokerStatus?.unrealizedPnl ?? 0) >= 0 ? '+' : '-'}${Math.abs(brokerStatus?.unrealizedPnl ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">COMMISSIONS PAID</div>
            <div className="text-sm font-bold text-[#A88654]">
              ${(brokerStatus?.commissionsPaid ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Paper Risk Guardrails Kill Switch Bar */}
        {guardrails && (
          <div
            className={`mt-3 border px-3 py-2 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] ${
              guardrails.lockedOut
                ? 'border-[#FF3B30] bg-[#260909]'
                : 'border-[#261D10] bg-[#0B0905]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 font-bold">
                {guardrails.lockedOut ? (
                  <ShieldAlert className="w-4 h-4 text-[#FF3B30]" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#00D26A]" />
                )}
                <span className={guardrails.lockedOut ? 'text-[#FF3B30]' : 'text-[#00D26A]'}>
                  RISK GUARDRAILS: {guardrails.lockedOut ? 'LOCKED OUT' : guardrails.enabled ? 'ARMED' : 'PAUSED'}
                </span>
              </div>
              {guardrails.lockReason && (
                <span className="text-[#FCA5A5] text-[10px]">{guardrails.lockReason}</span>
              )}
              <span className="text-[#8C734B] text-[10px] tabular-nums">
                HWM: <strong className="text-[#FFD000]">${guardrails.highWaterMark.toLocaleString('en-US')}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[10px] tabular-nums">
              <label className="flex items-center gap-1 text-[#A88654]">
                <span>DLL $</span>
                <input
                  type="number"
                  step="250"
                  min={0}
                  value={effectiveDll}
                  onChange={(e) => setGrDllInput(e.target.value)}
                  className="w-20 bg-[#100D08] border border-[#3B2B14] px-1.5 py-0.5 text-[#FF3B30]"
                />
              </label>
              <label className="flex items-center gap-1 text-[#A88654]">
                <span>TRAIL DD $</span>
                <input
                  type="number"
                  step="250"
                  min={0}
                  value={effectiveTrailing}
                  onChange={(e) => setGrTrailingInput(e.target.value)}
                  className="w-20 bg-[#100D08] border border-[#3B2B14] px-1.5 py-0.5 text-[#FFD000]"
                />
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer text-[#C4A474]">
                <input
                  type="checkbox"
                  checked={guardrails.autoFlattenOnBreach}
                  onChange={(e) => onUpdateGuardrails({ autoFlattenOnBreach: e.target.checked })}
                  className="accent-[#FF9900]"
                />
                <span>Auto-Flatten</span>
              </label>
              <button
                type="button"
                disabled={grSaving}
                onClick={async () => {
                  setGrSaving(true);
                  await onUpdateGuardrails({
                    enabled: true,
                    maxDailyLossUsd: Math.max(0, effectiveDll),
                    maxTrailingDrawdownUsd: Math.max(0, effectiveTrailing),
                  });
                  setGrSaving(false);
                }}
                className="px-2 py-0.5 bg-[#17120A] border border-[#FF9900] text-[#FFD000] font-bold cursor-pointer"
              >
                APPLY LIMITS
              </button>
              {guardrails.lockedOut && (
                <button
                  type="button"
                  onClick={() => onUpdateGuardrails({ unlock: true })}
                  className="px-2.5 py-0.5 bg-[#007A3D] text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Unlock className="w-3 h-3" />
                  <span>RESET LOCKOUT</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Custom Treasury Deposit / Withdraw + Cash Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 font-mono text-xs">
          <div className="lg:col-span-5 flex flex-col justify-between gap-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[120px]">
                <label className="block text-[10px] text-[#8C734B] mb-1">TRANSFER AMOUNT ($)</label>
                <input
                  type="number"
                  min={1}
                  step="500"
                  disabled={!isSimulator}
                  value={fundAmount}
                  onChange={(e) => setFundAmount(e.target.value)}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#FFD000] tabular-nums disabled:opacity-40"
                />
              </div>
              <div className="flex-1 min-w-[130px]">
                <label className="block text-[10px] text-[#8C734B] mb-1">LEDGER MEMO</label>
                <input
                  type="text"
                  disabled={!isSimulator}
                  value={fundNote}
                  onChange={(e) => setFundNote(e.target.value)}
                  placeholder="Optional memo..."
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#E5E5E5] disabled:opacity-40"
                />
              </div>
              <button
                type="button"
                disabled={!isSimulator || fundingBusy}
                onClick={() => triggerFunding('DEPOSIT', Math.max(1, Number(fundAmount) || 0), fundNote || undefined)}
                className="px-3 py-1.5 bg-[#007A3D] hover:bg-[#00994D] disabled:opacity-40 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <ArrowDownCircle className="w-3.5 h-3.5" />
                <span>DEPOSIT</span>
              </button>
              <button
                type="button"
                disabled={!isSimulator || fundingBusy}
                onClick={() => triggerFunding('WITHDRAWAL', Math.max(1, Number(fundAmount) || 0), fundNote || undefined)}
                className="px-3 py-1.5 bg-[#2A0B0B] border border-[#7F1D1D] hover:bg-[#7F1D1D] disabled:opacity-40 text-[#FCA5A5] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>WITHDRAW</span>
              </button>
            </div>

            {!isSimulator && (
              <div className="text-[10px] text-[#38BDF8]">
                Treasury funding &amp; resets are active when connected to IRIDIUM663 Paper Sandbox ([F8] CONN).
              </div>
            )}
            {fundMsg && (
              <div
                className={`text-[11px] px-2 py-1 border ${
                  fundMsg.ok
                    ? 'border-[#00D26A] bg-[#062917] text-[#6EE7B7]'
                    : 'border-[#FF3B30] bg-[#2B0B0B] text-[#FCA5A5]'
                }`}
              >
                {fundMsg.text}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 overflow-x-auto max-h-24 border border-[#1A140B] bg-[#050505]">
            <table className="w-full text-[10px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                  <th className="py-1 px-2 text-left">TIME</th>
                  <th className="py-1 px-2 text-left">TYPE</th>
                  <th className="py-1 px-2 text-right">AMOUNT</th>
                  <th className="py-1 px-2 text-right">CASH AFTER</th>
                  <th className="py-1 px-2 text-left">NOTE</th>
                </tr>
              </thead>
              <tbody>
                {transfers.slice(0, 6).map((x) => (
                  <tr key={x.id} className="border-b border-[#141009]">
                    <td className="py-1 px-2 text-[#8C734B]">
                      {new Date(x.timestamp).toLocaleTimeString([], { hour12: false })}
                    </td>
                    <td
                      className={`py-1 px-2 font-bold ${
                        x.type === 'DEPOSIT'
                          ? 'text-[#00D26A]'
                          : x.type === 'WITHDRAWAL'
                          ? 'text-[#FF3B30]'
                          : 'text-[#FFD000]'
                      }`}
                    >
                      {x.type}
                    </td>
                    <td className="py-1 px-2 text-right text-[#E5E5E5]">
                      {x.amount >= 0 ? '+' : '-'}${Math.abs(x.amount).toLocaleString('en-US')}
                    </td>
                    <td className="py-1 px-2 text-right text-[#38BDF8]">
                      ${x.balanceAfter.toLocaleString('en-US')}
                    </td>
                    <td className="py-1 px-2 text-[#A88654] truncate max-w-[200px]">{x.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Middle Row: Futures DOM Price Ladder + Deployed Algos + Manual Execution Ticket */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Interactive Futures DOM Price Ladder + OCO Bracket Click-Trading */}
        <div className="xl:col-span-4 bg-gradient-to-br from-[#140D04] via-[#080603] to-[#120A03] border border-[#7A4B0C] shadow-[inset_0_1px_0_rgba(255,153,0,0.28),0_0_24px_rgba(255,153,0,0.08)] p-3 font-mono text-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#2E1A04] via-[#1C1104] to-[#2B1703] border border-[#6E440B] px-2.5 py-1.5 mb-2">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#FF9900]" />
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                EXECUTION DOM &amp; OCO ({symbol})
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-[9px] tabular-nums">
              <span className="px-1.5 py-0.5 bg-[#071E29] border border-[#00B8FF]/70 text-[#38BDF8] font-bold">
                VWAP {domData.vwapPx.toFixed(precision)}
              </span>
              <span className="px-1.5 py-0.5 bg-[#241605] border border-[#6E440B] text-[#FFD000] font-bold">
                TK {tickSize}
              </span>
              {onMaximizeDom && (
                <button
                  type="button"
                  onClick={onMaximizeDom}
                  title="Maximize L2 Depth of Market"
                  className="px-1.5 py-0.5 bg-[#FF9900] border border-[#FFD000] text-black font-bold hover:bg-[#FFB000] flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-2.5 h-2.5" />
                  <span>MAX</span>
                </button>
              )}
            </div>
          </div>

          {/* OCO Auto-Bracket Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#1A1104] to-[#120C04] border border-[#4F330B] px-2 py-1.5 mb-2 text-[10px] tabular-nums">
            <label className="flex items-center gap-1.5 cursor-pointer text-[#FF9900] font-bold">
              <input
                type="checkbox"
                checked={useDomOco}
                onChange={(e) => setUseDomOco(e.target.checked)}
                className="accent-[#FF9900]"
              />
              <span>AUTO OCO ({qty}x)</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-[#FF453A] font-bold">SL</span>
              <input
                type="number"
                min={1}
                max={200}
                value={ocoSlTicks}
                onChange={(e) => setOcoSlTicks(Math.max(1, Number(e.target.value)))}
                className="w-11 bg-[#290808] border border-[#B91C1C] px-1 py-0.5 text-[#FECDD3] font-bold text-center"
              />
              <span className="text-[#00E676] font-bold">TP</span>
              <input
                type="number"
                min={1}
                max={400}
                value={ocoTpTicks}
                onChange={(e) => setOcoTpTicks(Math.max(1, Number(e.target.value)))}
                className="w-11 bg-[#062916] border border-[#00A854] px-1 py-0.5 text-[#A7F3D0] font-bold text-center"
              />
              <span className="text-[#A88654]">TKS</span>
            </div>
          </div>

          {/* Bloomberg Order Book Liquidity Imbalance Bar + Active Position Strip */}
          <div className="bg-gradient-to-r from-[#072112] via-[#140D05] to-[#2B0807] border border-[#4F330B] px-2 py-1.5 mb-2 text-[9px] tabular-nums">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[#00E676] font-bold">
                BID Σ {domData.totalBid} ({domData.bidPressurePct.toFixed(0)}%)
              </span>
              {domData.openPos ? (
                <span
                  className={`px-1.5 py-0.2 font-bold border ${
                    domData.openPos.unrealizedPnl >= 0
                      ? 'bg-[#06381D] border-[#00D26A] text-[#6EE7B7]'
                      : 'bg-[#450A0A] border-[#FF3B30] text-[#FCA5A5]'
                  }`}
                >
                  {domData.openPos.side} {domData.openPos.qty} @ {domData.openPos.avgEntryPrice.toFixed(precision)} (
                  {domData.openPos.unrealizedPnl >= 0 ? '+' : ''}${domData.openPos.unrealizedPnl.toFixed(0)})
                </span>
              ) : (
                <span
                  className={`font-bold px-1.5 border ${
                    domData.bidPressurePct >= 52
                      ? 'bg-[#06381D] border-[#00D26A] text-[#6EE7B7]'
                      : domData.askPressurePct >= 52
                      ? 'bg-[#450A0A] border-[#FF3B30] text-[#FCA5A5]'
                      : 'bg-[#261705] border-[#FF9900] text-[#FFD000]'
                  }`}
                >
                  {domData.bidPressurePct >= 52
                    ? `BUY FLOW ${(domData.totalBid / Math.max(1, domData.totalAsk)).toFixed(2)}x`
                    : domData.askPressurePct >= 52
                    ? `SELL FLOW ${(domData.totalAsk / Math.max(1, domData.totalBid)).toFixed(2)}x`
                    : 'BALANCED BOOK'}
                </span>
              )}
              <span className="text-[#FF453A] font-bold">
                ASK Σ {domData.totalAsk} ({domData.askPressurePct.toFixed(0)}%)
              </span>
            </div>
            <div className="h-1.5 w-full bg-[#120C04] flex overflow-hidden border border-[#54360C]">
              <div
                className="h-full bg-gradient-to-r from-[#008A45] via-[#00D26A] to-[#00FFA3] transition-all duration-300"
                style={{ width: `${domData.bidPressurePct}%` }}
              />
              <div className="w-[2px] h-full bg-[#FF9900]" />
              <div
                className="h-full bg-gradient-to-r from-[#FF9900] via-[#FF3B30] to-[#B91C1C] transition-all duration-300"
                style={{ width: `${domData.askPressurePct}%` }}
              />
            </div>
          </div>

          <div className="border border-[#5C3A0B] bg-[#070503] overflow-hidden">
            <div className="grid grid-cols-[54px_1fr_92px_1fr_62px] bg-gradient-to-r from-[#241605] via-[#1B1104] to-[#241605] border-b border-[#6E440B] text-[9px] font-bold tracking-wider py-1">
              <div className="px-1 text-center text-[#38BDF8]">ORD / POS</div>
              <div className="px-1.5 text-left text-[#00D26A]">BUY / BID</div>
              <div className="px-1 text-center text-[#FF9900] border-x border-[#4F330B]">PRICE</div>
              <div className="px-1.5 text-right text-[#FF453A]">ASK / SELL</div>
              <div className="px-1.5 text-right text-[#FFD000]">VP / Σ</div>
            </div>
            {domData.levels.map((lvl) => (
              <div
                key={lvl.price}
                className={`grid grid-cols-[54px_1fr_92px_1fr_62px] items-center border-b border-[#241809] text-[10px] tabular-nums ${
                  lvl.isLast
                    ? 'bg-gradient-to-r from-[#4A2800] via-[#6B3B00] to-[#4A2800]'
                    : lvl.isInsideBid
                    ? 'bg-gradient-to-r from-[#062E19] via-[#07361E] to-[#120D05]'
                    : lvl.isInsideAsk
                    ? 'bg-gradient-to-r from-[#120D05] via-[#3B0909] to-[#450A0A]'
                    : lvl.askDepth > 0
                    ? 'bg-gradient-to-r from-[#0F0A05] via-[#170B08] to-[#290908]'
                    : 'bg-gradient-to-r from-[#062112] via-[#0B140C] to-[#120D05]'
                }`}
              >
                {/* Working Orders / OCO Brackets / Entry Position Badges */}
                <div className="px-1 py-0.5 flex items-center justify-center gap-0.5 flex-wrap min-h-[24px] bg-[#120C05]/85 h-full">
                  {lvl.posQtyHere > 0 && (
                    <span
                      className={`px-1 py-0 text-[8px] font-bold text-black ${
                        lvl.posSideHere === 'LONG' ? 'bg-[#38BDF8]' : 'bg-[#FF9900]'
                      }`}
                    >
                      {lvl.posSideHere === 'LONG' ? `+${lvl.posQtyHere}` : `-${lvl.posQtyHere}`}
                    </span>
                  )}
                  {lvl.workingBuyQty > 0 && (
                    <span className="px-1 bg-[#007A3D] text-[#ECFDF5] border border-[#00D26A] text-[8px] font-bold">
                      B{lvl.workingBuyQty}
                    </span>
                  )}
                  {lvl.workingSellQty > 0 && (
                    <span className="px-1 bg-[#B91C1C] text-[#FEF2F2] border border-[#FF453A] text-[8px] font-bold">
                      S{lvl.workingSellQty}
                    </span>
                  )}
                  {lvl.workingSlQty > 0 && (
                    <span className="px-1 bg-[#DC2626] text-white text-[8px] font-bold">
                      SL
                    </span>
                  )}
                  {lvl.workingTpQty > 0 && (
                    <span className="px-1 bg-[#007A3D] text-[#A7F3D0] text-[8px] font-bold">
                      TP
                    </span>
                  )}
                  {lvl.posQtyHere === 0 &&
                    lvl.workingBuyQty === 0 &&
                    lvl.workingSellQty === 0 &&
                    lvl.workingSlQty === 0 &&
                    lvl.workingTpQty === 0 && (
                      <span className="text-[#5C4422] text-[9px]">·</span>
                    )}
                </div>

                {/* Clickable BUY / BID Cell with Layered Bloomberg Emerald-Amber Heatmap */}
                <button
                  type="button"
                  onClick={() => handleDomClick(lvl.price, 'BUY')}
                  title={`Click to BUY ${qty} ${symbol} @ ${lvl.price.toFixed(precision)}`}
                  className={`relative h-full py-1 px-1.5 text-left cursor-pointer border-l border-[#2B1D0A] flex items-center justify-between overflow-hidden group hover:ring-1 hover:ring-inset hover:ring-[#00FFA3] ${
                    lvl.bidDepth > 0 ? 'bg-[#072616]/75' : 'bg-[#0D0905]/70'
                  }`}
                >
                  {lvl.bidDepth > 0 && (
                    <span
                      className={`absolute inset-y-0 right-0 transition-all duration-200 ${
                        lvl.isWhaleBid
                          ? 'bg-gradient-to-l from-[#00FFA3]/65 via-[#00D26A]/45 to-[#FF9900]/20 border-l-2 border-l-[#FFD000]'
                          : 'bg-gradient-to-l from-[#00D26A]/55 via-[#00994D]/35 to-[#064E3B]/20'
                      }`}
                      style={{ width: `${lvl.bidHeatPct}%` }}
                    />
                  )}
                  <span className="relative z-10 text-[8px] font-bold">
                    {lvl.isWhaleBid ? (
                      <span className="px-0.5 bg-[#1C1304] border border-[#FFD000] text-[#FFD000]">
                        BLK
                      </span>
                    ) : (
                      <span className="opacity-0 group-hover:opacity-100 text-[#A7F3D0]">BUY</span>
                    )}
                  </span>
                  <span
                    className={`relative z-10 font-bold ${
                      lvl.bidDepth > 0
                        ? lvl.isInsideBid || lvl.isWhaleBid
                          ? 'text-[#A7F3D0]'
                          : 'text-[#34D399]'
                        : 'text-[#4A3519] group-hover:text-[#00D26A]'
                    }`}
                  >
                    {lvl.bidDepth > 0 ? lvl.bidDepth : '·'}
                  </span>
                </button>

                {/* Center Price Ladder */}
                <div
                  className={`py-1 px-1 h-full text-center font-bold border-x flex items-center justify-center gap-1 ${
                    lvl.isLast
                      ? 'text-black bg-gradient-to-r from-[#FF9900] via-[#FFB800] to-[#FF9900] border-[#FFE066] shadow-[0_0_12px_rgba(255,153,0,0.55)]'
                      : lvl.isInsideBid
                      ? 'text-[#ECFDF5] bg-gradient-to-r from-[#007A3D] to-[#00994D] border-[#00D26A]'
                      : lvl.isInsideAsk
                      ? 'text-[#FEF2F2] bg-gradient-to-r from-[#B91C1C] to-[#DC2626] border-[#FF453A]'
                      : lvl.isVwap
                      ? 'text-white bg-gradient-to-r from-[#005B82] to-[#0284C7] border-[#38BDF8]'
                      : 'text-[#FFD000] bg-[#160F06] border-[#3B280E]'
                  }`}
                >
                  {lvl.isLast && <span className="text-[8px] text-black">▶</span>}
                  <span>{lvl.price.toFixed(precision)}</span>
                  {lvl.isVwap && !lvl.isLast && (
                    <span className="text-[7px] px-0.5 bg-[#00B8FF] text-black font-bold">VW</span>
                  )}
                </div>

                {/* Clickable ASK / SELL Cell with Layered Bloomberg Crimson-Amber Heatmap */}
                <button
                  type="button"
                  onClick={() => handleDomClick(lvl.price, 'SELL')}
                  title={`Click to SELL ${qty} ${symbol} @ ${lvl.price.toFixed(precision)}`}
                  className={`relative h-full py-1 px-1.5 text-right cursor-pointer border-r border-[#2B1D0A] flex items-center justify-between overflow-hidden group hover:ring-1 hover:ring-inset hover:ring-[#FF453A] ${
                    lvl.askDepth > 0 ? 'bg-[#290908]/75' : 'bg-[#0D0905]/70'
                  }`}
                >
                  {lvl.askDepth > 0 && (
                    <span
                      className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                        lvl.isWhaleAsk
                          ? 'bg-gradient-to-r from-[#FF3B30]/65 via-[#FF9900]/45 to-[#FFD000]/20 border-r-2 border-r-[#FFD000]'
                          : 'bg-gradient-to-r from-[#FF3B30]/55 via-[#DC2626]/35 to-[#7F1D1D]/20'
                      }`}
                      style={{ width: `${lvl.askHeatPct}%` }}
                    />
                  )}
                  <span
                    className={`relative z-10 font-bold ${
                      lvl.askDepth > 0
                        ? lvl.isInsideAsk || lvl.isWhaleAsk
                          ? 'text-[#FECDD3]'
                          : 'text-[#FCA5A5]'
                        : 'text-[#4A3519] group-hover:text-[#FF453A]'
                    }`}
                  >
                    {lvl.askDepth > 0 ? lvl.askDepth : '·'}
                  </span>
                  <span className="relative z-10 text-[8px] font-bold">
                    {lvl.isWhaleAsk ? (
                      <span className="px-0.5 bg-[#1C1304] border border-[#FFD000] text-[#FFD000]">
                        BLK
                      </span>
                    ) : (
                      <span className="opacity-0 group-hover:opacity-100 text-[#FECDD3]">SELL</span>
                    )}
                  </span>
                </button>

                {/* Volume Profile + POC + Cumulative Depth */}
                <div className="relative h-full py-1 px-1 flex items-center justify-between overflow-hidden bg-[#140E05]/85">
                  <span
                    className={`absolute inset-y-0.5 left-0.5 ${
                      lvl.isPoc
                        ? 'bg-gradient-to-r from-[#FF9900]/90 to-[#FFD000]/55'
                        : 'bg-gradient-to-r from-[#0284C7]/70 to-[#38BDF8]/30'
                    }`}
                    style={{ width: `${Math.max(10, lvl.volPct * 0.9)}%` }}
                  />
                  <span
                    className={`relative z-10 text-[8px] font-bold ${
                      lvl.isPoc ? 'text-[#FFFBEB]' : 'text-[#BAE6FD]'
                    }`}
                  >
                    {lvl.isPoc ? 'POC' : lvl.volProfile}
                  </span>
                  <span className="relative z-10 text-[8px] text-[#00E676]">
                    {lvl.cumBid > 0 ? lvl.cumBid : lvl.cumAsk > 0 ? lvl.cumAsk : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1.5 text-[9px] bg-[#140E05] border border-[#3B280E] px-2 py-1 text-[#A88654] flex flex-wrap items-center justify-between gap-1">
            <span>CLICK BID = BUY · CLICK ASK = SELL</span>
            <span className="text-[#FF9900] font-bold">■ LTP · <span className="text-[#38BDF8]">■ VW/VP</span> · <span className="text-[#FFD000]">■ POC</span></span>
          </div>
          <div className="mt-2.5 flex-1">
            <TimeAndSalesTape
              symbol={symbol}
              quote={activeQuote}
              tickSize={tickSize}
              compact
            />
          </div>
        </div>

        {/* Deployed Algo Strategies */}
        <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#1E170C]">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#FF9900]" />
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                DEPLOYED ALGOS ({algos.length})
              </h2>
            </div>
            <span className="font-mono text-[10px] text-[#38BDF8]">
              {brokerStatus?.activeProvider ?? 'SIMULATOR'}
            </span>
          </div>

          <div className="overflow-x-auto max-h-80">
            <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                  <th className="py-1.5 px-2 text-left">ALGO</th>
                  <th className="py-1.5 px-2 text-left">SYM</th>
                  <th className="py-1.5 px-2 text-right">PNL</th>
                  <th className="py-1.5 px-2 text-left">STATE</th>
                  <th className="py-1.5 px-2 text-right">ACT</th>
                </tr>
              </thead>
              <tbody>
                {algos.map((algo) => (
                  <tr key={algo.id} className="border-b border-[#16110A] hover:bg-[#120E08]">
                    <td className="py-1.5 px-2">
                      <div className="font-bold text-[#FF9900] truncate max-w-[110px]">{algo.name}</div>
                      <div className="text-[9px] text-[#8C734B] truncate max-w-[110px]">{algo.lastSignal}</div>
                    </td>
                    <td className="py-1.5 px-2 text-[#FFD000] font-bold">{algo.strategyConfig.symbol}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${algo.realizedPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {algo.realizedPnl >= 0 ? '+' : '-'}${Math.abs(algo.realizedPnl).toFixed(0)}
                    </td>
                    <td
                      className={`py-1.5 px-2 font-bold text-[10px] ${
                        algo.status === 'RUNNING'
                          ? 'text-[#00D26A]'
                          : algo.status === 'PAUSED'
                          ? 'text-[#FFD000]'
                          : 'text-[#FF3B30]'
                      }`}
                    >
                      {algo.status}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {algo.status !== 'RUNNING' ? (
                          <button
                            onClick={() => onToggleAlgoStatus(algo.id, 'RUNNING')}
                            title="Start Algo"
                            className="p-1 bg-[#0B2918] border border-[#00D26A] text-[#00D26A] cursor-pointer"
                          >
                            <Play className="w-2.5 h-2.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => onToggleAlgoStatus(algo.id, 'PAUSED')}
                            title="Pause Algo"
                            className="p-1 bg-[#292007] border border-[#FFD000] text-[#FFD000] cursor-pointer"
                          >
                            <Pause className="w-2.5 h-2.5" />
                          </button>
                        )}
                        <button
                          onClick={() => onToggleAlgoStatus(algo.id, 'STOPPED')}
                          title="Stop Algo"
                          className="p-1 bg-[#260D0D] border border-[#FF3B30] text-[#FF3B30] cursor-pointer"
                        >
                          <Square className="w-2.5 h-2.5" />
                        </button>
                        <button
                          onClick={() => onTriggerAlgoTick(algo)}
                          title="Evaluate Signal & Route Order Now"
                          className="px-1 py-0.5 bg-[#141E2B] border border-[#38BDF8] text-[#38BDF8] text-[9px] cursor-pointer"
                        >
                          EVAL
                        </button>
                        <button
                          onClick={() => onRemoveAlgo(algo.id)}
                          title="Remove Algo"
                          className="p-0.5 text-[#7D6644] hover:text-[#FF3B30] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {algos.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#7D6644]">
                      No deployed algos. Build and deploy a model in Model Builder [F6].
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Manual Direct Order Ticket (with Optional OCO Bracket SL/TP) */}
        <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-2.5">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              DIRECT EXECUTION &amp; OCO TICKET
            </h2>
            <span className="text-[10px] text-[#38BDF8] tabular-nums">
              {activeQuote ? `${symbol} ${activeQuote.bid.toFixed(precision)} × ${activeQuote.ask.toFixed(precision)}` : symbol}
            </span>
          </div>

          <form onSubmit={handleOrder} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-1">SIDE</label>
                <div className="grid grid-cols-2 border border-[#3B2B14]">
                  <button
                    type="button"
                    onClick={() => setSide('BUY')}
                    className={`py-1.5 font-bold cursor-pointer ${
                      side === 'BUY' ? 'bg-[#007A3D] text-white' : 'bg-[#0E0E0E] text-[#8C734B]'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => setSide('SELL')}
                    className={`py-1.5 font-bold cursor-pointer ${
                      side === 'SELL' ? 'bg-[#B91C1C] text-white' : 'bg-[#0E0E0E] text-[#8C734B]'
                    }`}
                  >
                    SELL
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-1">INSTRUMENT</label>
                <select
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1.5 text-[#FFD000]"
                >
                  {assets.map((a) => (
                    <option key={a.symbol} value={a.symbol}>
                      {a.symbol} ({a.assetClass === 'FUTURES' ? 'FUT' : a.assetClass})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-1">
                  {activeAsset?.futuresSpec ? 'CONTRACTS' : 'SHARES / UNITS'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#E5E5E5] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-1">ORDER TYPE</label>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as 'MARKET' | 'LIMIT' | 'STOP')}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1.5 text-[#FF9900]"
                >
                  <option value="MARKET">MARKET (IMMEDIATE)</option>
                  <option value="LIMIT">LIMIT (WORKING MATCH)</option>
                  <option value="STOP">STOP (TRIGGER)</option>
                </select>
              </div>
            </div>

            {orderType === 'LIMIT' && (
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-1">LIMIT PRICE ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder={activeQuote ? activeQuote.last.toFixed(precision) : '0.00'}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#FFD000] tabular-nums"
                />
              </div>
            )}

            {orderType === 'STOP' && (
              <div>
                <label className="block text-[10px] text-[#8C734B] mb-1">STOP TRIGGER ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={stopPrice}
                  onChange={(e) => setStopPrice(e.target.value)}
                  placeholder={activeQuote ? activeQuote.last.toFixed(precision) : '0.00'}
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2.5 py-1.5 text-[#FFD000] tabular-nums"
                />
              </div>
            )}

            {/* Optional OCO Stop-Loss / Take-Profit Bracket */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[#FF3B30] mb-1">OCO STOP LOSS ($ OPT)</label>
                <input
                  type="number"
                  step="0.01"
                  value={stopLossPrice}
                  onChange={(e) => setStopLossPrice(e.target.value)}
                  placeholder="Optional SL"
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#FF3B30] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#00D26A] mb-1">OCO TAKE PROFIT ($ OPT)</label>
                <input
                  type="number"
                  step="0.01"
                  value={takeProfitPrice}
                  onChange={(e) => setTakeProfitPrice(e.target.value)}
                  placeholder="Optional TP"
                  className="w-full bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#00D26A] tabular-nums"
                />
              </div>
            </div>

            {isIbkrActive && (
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1E242E]">
                <div>
                  <label className="block text-[10px] text-[#38BDF8] mb-1">IBKR ASSET CLASS</label>
                  <select
                    value={ibkrAssetClass}
                    onChange={(e) => setIbkrAssetClass(e.target.value as 'STK' | 'FUT' | 'OPT')}
                    className="w-full bg-[#11151B] border border-[#3B4454] px-2 py-1 text-[#FFD400]"
                  >
                    <option value="STK">STK (Equities/ETF)</option>
                    <option value="FUT">FUT (Futures)</option>
                    <option value="OPT">OPT (Options)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-[#38BDF8] mb-1">CONID (OPT OVERRIDE)</label>
                  <input
                    type="number"
                    value={ibkrConid}
                    onChange={(e) => setIbkrConid(e.target.value)}
                    placeholder="Auto-resolve"
                    className="w-full bg-[#11151B] border border-[#3B4454] px-2 py-1 text-[#F3F4F6] tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="bg-[#0C0A07] border border-[#1E170C] px-2.5 py-1.5 flex items-center justify-between text-[10px] tabular-nums text-[#A88654]">
              <span>EST MARGIN REQ: <strong className="text-[#38BDF8]">${estMargin.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong></span>
              <span>EST COMM: <strong className="text-[#FFD000]">${estCommission.toFixed(2)}</strong></span>
            </div>

            {isLiveMode && (
              <label className="flex items-start gap-2 p-2 bg-[#2B0B0B] border border-[#EF4444] text-[10.5px] text-[#FECACA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={liveConfirmed}
                  onChange={(e) => setLiveConfirmed(e.target.checked)}
                  className="accent-[#EF4444] mt-0.5"
                />
                <span>
                  Confirm LIVE real-money order routing to <strong>{brokerStatus?.activeProvider}</strong>
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting || (isLiveMode && !liveConfirmed)}
              className={`bb-keycap w-full py-2 disabled:opacity-45 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer ${
                isLiveMode
                  ? 'bg-[#DC2626] hover:bg-[#EF4444] text-white'
                  : 'bg-[#FF9900] hover:bg-[#FFA928] text-black'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'ROUTING ORDER...'
                  : `${isLiveMode ? 'LIVE ' : ''}TRANSMIT ${side} ${qty} ${symbol} (${brokerStatus?.activeProvider ?? 'SIM'})`}
              </span>
            </button>

            {orderMsg && (
              <div
                className={`text-[11px] px-2 py-1 border ${
                  orderMsg.ok
                    ? 'border-[#00D26A] bg-[#062917] text-[#6EE7B7]'
                    : 'border-[#FF3B30] bg-[#2B0B0B] text-[#FCA5A5]'
                }`}
              >
                {orderMsg.text}
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Bottom Row: Open Portfolio Positions & Order Execution Blotter */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-2">
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              LIVE POSITIONS ({positions.length})
            </h2>
            {positions.length > 0 ? (
              <button
                type="button"
                onClick={() => onFlattenAll()}
                className="px-2 py-0.5 bg-[#2A0B0B] border border-[#7F1D1D] hover:bg-[#991B1B] text-[#FCA5A5] font-mono text-[10px] font-bold cursor-pointer"
              >
                FLATTEN ALL POSITIONS
              </button>
            ) : (
              <span className="font-mono text-[10px] text-[#8C734B]">REAL-TIME MARK-TO-MARKET</span>
            )}
          </div>
          <div className="overflow-x-auto max-h-60">
            <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                  <th className="py-1.5 px-2 text-left">SYMBOL</th>
                  <th className="py-1.5 px-2 text-left">SIDE</th>
                  <th className="py-1.5 px-2 text-right">QTY</th>
                  <th className="py-1.5 px-2 text-right">AVG ENTRY</th>
                  <th className="py-1.5 px-2 text-right">LAST</th>
                  <th className="py-1.5 px-2 text-right">UNREAL PNL</th>
                  <th className="py-1.5 px-2 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => (
                  <tr key={p.symbol} className="border-b border-[#16110A] hover:bg-[#120E08]">
                    <td className="py-1.5 px-2 font-bold text-[#FF9900]">{p.symbol}</td>
                    <td className={`py-1.5 px-2 font-bold ${p.side === 'LONG' ? 'text-[#00D26A]' : 'text-[#38BDF8]'}`}>
                      {p.side}
                    </td>
                    <td className="py-1.5 px-2 text-right">{p.qty}</td>
                    <td className="py-1.5 px-2 text-right">${p.avgEntryPrice.toFixed(2)}</td>
                    <td className="py-1.5 px-2 text-right text-[#FFD000]">${p.currentPrice.toFixed(2)}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${p.unrealizedPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                      {p.unrealizedPnl >= 0 ? '+' : '-'}${Math.abs(p.unrealizedPnl).toFixed(2)} ({p.unrealizedPnlPct >= 0 ? '+' : ''}
                      {p.unrealizedPnlPct.toFixed(2)}%)
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => onClosePosition(p.symbol)}
                        className="px-1.5 py-0.5 bg-[#260D0D] border border-[#FF3B30] hover:bg-[#7F1D1D] text-[#FCA5A5] text-[10px] font-bold cursor-pointer"
                      >
                        CLOSE
                      </button>
                    </td>
                  </tr>
                ))}
                {positions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#7D6644]">
                      No open broker positions.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#1E170C] pb-2 mb-2">
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              ORDER EXECUTION BLOTTER ({orders.length})
            </h2>
            <span className="font-mono text-[10px] text-[#8C734B]">OMS TELEMETRY &amp; OCO WORKING BOOK</span>
          </div>
          <div className="overflow-x-auto max-h-60">
            <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                  <th className="py-1.5 px-2 text-left">TIME</th>
                  <th className="py-1.5 px-2 text-left">SYMBOL</th>
                  <th className="py-1.5 px-2 text-left">SIDE</th>
                  <th className="py-1.5 px-2 text-right">QTY</th>
                  <th className="py-1.5 px-2 text-left">TYPE / OCO</th>
                  <th className="py-1.5 px-2 text-right">PX / FILL</th>
                  <th className="py-1.5 px-2 text-left">STATUS</th>
                  <th className="py-1.5 px-2 text-right">ACT</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const px = o.filledPrice ?? o.limitPrice ?? o.stopPrice;
                  return (
                    <tr key={o.id} className="border-b border-[#16110A] hover:bg-[#120E08]">
                      <td className="py-1.5 px-2 text-[#8C734B]">
                        {new Date(o.timestamp).toLocaleTimeString([], { hour12: false })}
                      </td>
                      <td className="py-1.5 px-2 font-bold text-[#FF9900]">{o.symbol}</td>
                      <td className={`py-1.5 px-2 font-bold ${o.side === 'BUY' ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                        {o.side}
                      </td>
                      <td className="py-1.5 px-2 text-right">{o.qty}</td>
                      <td className="py-1.5 px-2 text-[#D4D4D4]">
                        <span>{o.orderType}</span>
                        {o.bracketRole && o.bracketRole !== 'ENTRY' && (
                          <span className="ml-1 px-1 bg-[#141E2B] text-[#38BDF8] text-[9px] font-bold">
                            {o.bracketRole === 'STOP_LOSS' ? 'OCO-SL' : 'OCO-TP'}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#FFD000]">
                        {px !== undefined ? `$${px.toFixed(2)}` : '--'}
                      </td>
                      <td
                        className={`py-1.5 px-2 font-bold ${
                          o.status === 'FILLED'
                            ? 'text-[#00D26A]'
                            : o.status === 'CANCELLED' || o.status === 'REJECTED'
                            ? 'text-[#FF3B30]'
                            : 'text-[#38BDF8]'
                        }`}
                      >
                        {o.status}
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        {o.status === 'WORKING' ? (
                          <button
                            type="button"
                            onClick={() => onCancelOrder(o.id)}
                            title="Cancel Working Order"
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#260D0D] border border-[#FF3B30] text-[#FCA5A5] text-[10px] cursor-pointer"
                          >
                            <XCircle className="w-2.5 h-2.5" />
                            <span>CXL</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-[#6E5634]">{o.provider.slice(0, 3)}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Execution Trade Journal & Setup Analytics */}
      <div className="bg-[#080808] border border-[#261D10] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E170C] pb-2 mb-2.5">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              EXECUTION TRADE JOURNAL &amp; POST-TRADE AUDIT ({journalStats.count})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums">
            <span>
              WIN RATE <strong className="text-[#FFD000]">{journalStats.winRate.toFixed(1)}%</strong>
            </span>
            <span>
              AVG R <strong className={journalStats.avgR >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>{journalStats.avgR >= 0 ? '+' : ''}{journalStats.avgR.toFixed(2)}R</strong>
            </span>
            <span>
              JOURNAL PNL{' '}
              <strong className={journalStats.netPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                {journalStats.netPnl >= 0 ? '+' : '-'}${Math.abs(journalStats.netPnl).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </span>
            {journalEntries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const header = 'Time,Symbol,Side,Qty,Entry,Exit,PnL,R,Setup,Session,Source,Notes';
                  const rows = journalEntries.map((j) =>
                    [
                      new Date(j.timestamp).toISOString(),
                      j.symbol,
                      j.side,
                      j.qty,
                      j.entryPrice,
                      j.exitPrice,
                      j.pnl,
                      j.rMultiple,
                      `"${(j.setupTag || '').replace(/"/g, '""')}"`,
                      j.sessionTag,
                      j.source,
                      `"${(j.notes || '').replace(/"/g, '""')}"`,
                    ].join(',')
                  );
                  const blob = new Blob([[header, ...rows].join('\n')], {
                    type: 'text/csv;charset=utf-8',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `iridium663_trade_journal_${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-2 py-0.5 bg-[#071E29] border border-[#38BDF8] text-[#7DD3FC] text-[10px] font-bold cursor-pointer"
              >
                EXPORT CSV
              </button>
            )}
          </div>
        </div>

        {/* Setup-Tag Expectancy & R-Multiple Breakdown */}
        {journalEntries.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2.5 font-mono text-[10px] tabular-nums">
            {Array.from(
              journalEntries.reduce((map, entry) => {
                const tag = entry.setupTag || 'UNTAGGED';
                const prev = map.get(tag) ?? { count: 0, wins: 0, pnl: 0, sumR: 0 };
                map.set(tag, {
                  count: prev.count + 1,
                  wins: prev.wins + (entry.pnl > 0 ? 1 : 0),
                  pnl: prev.pnl + entry.pnl,
                  sumR: prev.sumR + entry.rMultiple,
                });
                return map;
              }, new Map<string, { count: number; wins: number; pnl: number; sumR: number }>())
            ).map(([tag, st]) => (
              <div
                key={tag}
                className="px-2 py-1 bg-[#100C06] border border-[#2B1F0D] flex items-center gap-2"
              >
                <span className="text-[#FFD000] font-bold">{tag}</span>
                <span className="text-[#8C734B]">{st.count}t</span>
                <span className="text-[#38BDF8]">{Math.round((st.wins / st.count) * 100)}% WR</span>
                <span className={st.sumR >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}>
                  {st.sumR >= 0 ? '+' : ''}
                  {(st.sumR / st.count).toFixed(2)}R
                </span>
                <span className={st.pnl >= 0 ? 'text-[#00D26A] font-bold' : 'text-[#FF3B30] font-bold'}>
                  {st.pnl >= 0 ? '+' : '-'}${Math.abs(st.pnl).toFixed(0)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Tag / Annotation Bar */}
        <div className="flex flex-wrap items-center gap-2 mb-2.5 font-mono text-[11px]">
          <input
            type="text"
            value={jSetupTag}
            onChange={(e) => setJSetupTag(e.target.value)}
            placeholder="Setup tag (e.g. NY-OPEN-ORB-15M)"
            className="bg-[#100D08] border border-[#3B2B14] px-2.5 py-1 text-[#FFD000] w-48"
          />
          <select
            value={jSessionTag}
            onChange={(e) =>
              setJSessionTag(e.target.value as 'NY_OPEN' | 'NY_PM' | 'LONDON' | 'OVERNIGHT')
            }
            className="bg-[#100D08] border border-[#3B2B14] px-2 py-1 text-[#38BDF8]"
          >
            <option value="NY_OPEN">NY_OPEN</option>
            <option value="NY_PM">NY_PM</option>
            <option value="LONDON">LONDON</option>
            <option value="OVERNIGHT">OVERNIGHT</option>
          </select>
          <input
            type="text"
            value={jNotes}
            onChange={(e) => setJNotes(e.target.value)}
            placeholder="Execution note (click a row below to annotate or add manual entry)..."
            className="flex-1 min-w-[220px] bg-[#100D08] border border-[#3B2B14] px-2.5 py-1 text-[#E5E5E5]"
          />
          <button
            type="button"
            onClick={async () => {
              await onSaveJournalEntry({
                id: editingJournalId ?? undefined,
                symbol: editingJournalId ? undefined : symbol,
                side: editingJournalId ? undefined : side === 'BUY' ? 'LONG' : 'SHORT',
                qty: editingJournalId ? undefined : qty,
                entryPrice: editingJournalId ? undefined : estPx,
                exitPrice: editingJournalId ? undefined : estPx,
                pnl: editingJournalId ? undefined : 0,
                rMultiple: editingJournalId ? undefined : 0,
                setupTag: jSetupTag,
                sessionTag: jSessionTag,
                notes: jNotes,
              });
              setEditingJournalId(null);
              setJNotes('');
            }}
            className="px-3 py-1 bg-[#1B1409] border border-[#FF9900] text-[#FFD000] font-bold cursor-pointer"
          >
            {editingJournalId ? 'UPDATE ROW' : 'LOG NOTE'}
          </button>
          {editingJournalId && (
            <button
              type="button"
              onClick={() => {
                setEditingJournalId(null);
                setJNotes('');
              }}
              className="px-2 py-1 text-[#8C734B] hover:text-[#FFD000] cursor-pointer"
            >
              CANCEL
            </button>
          )}
        </div>

        <div className="overflow-x-auto max-h-56">
          <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
            <thead>
              <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#A88654]">
                <th className="py-1.5 px-2 text-left">TIME</th>
                <th className="py-1.5 px-2 text-left">SYM</th>
                <th className="py-1.5 px-2 text-left">SIDE</th>
                <th className="py-1.5 px-2 text-right">QTY</th>
                <th className="py-1.5 px-2 text-right">ENTRY -&gt; EXIT</th>
                <th className="py-1.5 px-2 text-right">PNL ($)</th>
                <th className="py-1.5 px-2 text-right">R</th>
                <th className="py-1.5 px-2 text-left">SETUP / SESSION</th>
                <th className="py-1.5 px-2 text-left">EXECUTION NOTES</th>
              </tr>
            </thead>
            <tbody>
              {journalEntries.map((j) => (
                <tr
                  key={j.id}
                  onClick={() => {
                    setEditingJournalId(j.id);
                    setJSetupTag(j.setupTag);
                    setJSessionTag(j.sessionTag);
                    setJNotes(j.notes);
                  }}
                  title="Click row to edit setup tag & notes"
                  className={`border-b border-[#16110A] cursor-pointer ${
                    editingJournalId === j.id ? 'bg-[#1D1508]' : 'hover:bg-[#120E08]'
                  }`}
                >
                  <td className="py-1.5 px-2 text-[#8C734B]">
                    {new Date(j.timestamp).toLocaleTimeString([], { hour12: false })}
                  </td>
                  <td className="py-1.5 px-2 font-bold text-[#FF9900]">{j.symbol}</td>
                  <td className={`py-1.5 px-2 font-bold ${j.side === 'LONG' ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {j.side}
                  </td>
                  <td className="py-1.5 px-2 text-right">{j.qty}</td>
                  <td className="py-1.5 px-2 text-right text-[#D4D4D4]">
                    ${j.entryPrice.toFixed(2)} -&gt; ${j.exitPrice.toFixed(2)}
                  </td>
                  <td className={`py-1.5 px-2 text-right font-bold ${j.pnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {j.pnl >= 0 ? '+' : '-'}${Math.abs(j.pnl).toFixed(2)}
                  </td>
                  <td className={`py-1.5 px-2 text-right font-bold ${j.rMultiple >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {j.rMultiple >= 0 ? '+' : ''}{j.rMultiple.toFixed(2)}R
                  </td>
                  <td className="py-1.5 px-2">
                    <span className="text-[#FFD000]">{j.setupTag}</span>{' '}
                    <span className="text-[#38BDF8] text-[10px]">({j.sessionTag})</span>
                  </td>
                  <td className="py-1.5 px-2 text-[#A88654] truncate max-w-[240px]">{j.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Portfolio Risk & Currency Exposure Heatmap */}
      <ExposureHeatmapPanel
        positions={positions}
        assets={assets}
        equity={brokerStatus?.equity ?? 250000}
      />

      {/* Inline Position Size & Bracket Risk Ticket */}
      <div className="bg-[#080808] border border-[#261D10] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b border-[#261D10]">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              QUICK POSITION SIZE &amp; BRACKET RISK TICKET
            </h2>
          </div>
          <span className="font-mono text-[10.5px] text-[#BFB095]">
            GLOBAL HOTKEY: ALT+R · CMD: RISK
          </span>
        </div>
        <RiskCalculatorContent
          assets={assets}
          quotes={quotes}
          defaultSymbol={symbol}
          onSubmitOrder={onSubmitOrder}
        />
      </div>
    </div>
  );
};


