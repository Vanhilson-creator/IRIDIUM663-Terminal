import React, { useEffect, useMemo, useState } from 'react';
import {
  Minimize2,
  Square,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  OrderRecord,
  Position,
  QuoteTick,
  TerminalSettings,
  UniverseAsset,
} from '../types/quant';
import { TimeAndSalesTape } from './TimeAndSalesTape';

interface DomModalWorkspaceProps {
  open: boolean;
  onClose: () => void;
  symbol: string;
  onSelectSymbol: (symbol: string) => void;
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  orders: OrderRecord[];
  positions: Position[];
  settings: TerminalSettings;
  onSubmitOrder: (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    qty: number;
    orderType: 'MARKET' | 'LIMIT' | 'STOP';
    limitPrice?: number;
    stopPrice?: number;
    stopLossPrice?: number;
    takeProfitPrice?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onFlattenAll: () => Promise<{ ok: boolean; error?: string }>;
}

const DOM_SYMBOLS = ['ES', 'MES', 'NQ', 'MNQ', 'RTY', 'YM', 'GC', 'CL', 'SPY', 'QQQ', 'NVDA'];

export const DomModalWorkspace: React.FC<DomModalWorkspaceProps> = ({
  open,
  onClose,
  symbol,
  onSelectSymbol,
  assets,
  quotes,
  orders,
  positions,
  settings,
  onSubmitOrder,
  onFlattenAll,
}) => {
  const [qty, setQty] = useState(settings.defaultOrderQty);
  const [useOco, setUseOco] = useState(true);
  const [slTicks, setSlTicks] = useState(settings.defaultSlTicks);
  const [tpTicks, setTpTicks] = useState(settings.defaultTpTicks);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setQty(settings.defaultOrderQty);
    setSlTicks(settings.defaultSlTicks);
    setTpTicks(settings.defaultTpTicks);
  }, [open, settings.defaultOrderQty, settings.defaultSlTicks, settings.defaultTpTicks]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [open, onClose]);

  const activeAsset = assets.find((a) => a.symbol === symbol);
  const activeQuote = quotes[symbol];
  const mid = activeQuote?.last ?? activeAsset?.basePrice ?? 100;
  const vwapPx = activeQuote?.vwap ?? mid;
  const tickSize =
    activeAsset?.futuresSpec?.tickSize ?? (mid > 500 ? 0.25 : mid > 20 ? 0.05 : 0.01);
  const precision = tickSize < 0.05 ? 3 : 2;
  const halfLevels = Math.floor((settings.domLevels || 15) / 2);

  const domData = useMemo(() => {
    const center = Math.round(mid / tickSize) * tickSize;
    const workingForSym = orders.filter((o) => o.symbol === symbol && o.status === 'WORKING');
    const openPos = positions.find((p) => p.symbol === symbol);

    const rawRows: {
      price: number;
      bidSize: number;
      askSize: number;
      volProfile: number;
      isLast: boolean;
      isInsideBid: boolean;
      isInsideAsk: boolean;
      isVwap: boolean;
      workingBuy: number;
      workingSell: number;
      posQty: number;
      posSide?: 'LONG' | 'SHORT';
    }[] = [];

    for (let offset = halfLevels; offset >= -halfLevels; offset--) {
      const price = Number((center + offset * tickSize).toFixed(precision));
      const dist = Math.abs(offset);
      const wave = Math.abs(Math.round(price * 100)) % 23;
      const whaleBoost = dist === 3 && wave > 12 ? 42 : dist === 6 && wave < 8 ? 34 : 0;
      const askSize =
        offset > 0
          ? offset === 1 && activeQuote?.askSize
            ? Math.max(8, Math.min(220, activeQuote.askSize))
            : Math.max(6, 46 - dist * 2 + wave + whaleBoost)
          : 0;
      const bidSize =
        offset < 0
          ? offset === -1 && activeQuote?.bidSize
            ? Math.max(8, Math.min(220, activeQuote.bidSize))
            : Math.max(6, 48 - dist * 2 + wave + whaleBoost)
          : 0;
      const vwapDist = Math.abs(price - vwapPx) / tickSize;
      const volProfile = Math.round(
        Math.max(55, 420 * Math.exp(-(vwapDist * vwapDist) / 22) + wave * 11)
      );

      let workingBuy = 0;
      let workingSell = 0;
      for (const wo of workingForSym) {
        const wPx = wo.limitPrice ?? wo.stopPrice;
        if (wPx !== undefined && Math.abs(wPx - price) < tickSize * 0.6) {
          if (wo.side === 'BUY') workingBuy += wo.qty;
          else workingSell += wo.qty;
        }
      }
      const atPos = openPos && Math.abs(openPos.avgEntryPrice - price) < tickSize * 0.6;

      rawRows.push({
        price,
        bidSize,
        askSize,
        volProfile,
        isLast: offset === 0,
        isInsideBid: offset === -1,
        isInsideAsk: offset === 1,
        isVwap: Math.abs(price - vwapPx) < tickSize * 0.55,
        workingBuy,
        workingSell,
        posQty: atPos ? openPos.qty : 0,
        posSide: atPos ? openPos.side : undefined,
      });
    }

    let runAsk = 0;
    const cumAsks = new Array<number>(rawRows.length).fill(0);
    for (let i = rawRows.length - 1; i >= 0; i--) {
      if (rawRows[i].askSize > 0) {
        runAsk += rawRows[i].askSize;
        cumAsks[i] = runAsk;
      }
    }
    let runBid = 0;
    const cumBids = new Array<number>(rawRows.length).fill(0);
    for (let i = 0; i < rawRows.length; i++) {
      if (rawRows[i].bidSize > 0) {
        runBid += rawRows[i].bidSize;
        cumBids[i] = runBid;
      }
    }

    const maxBook = Math.max(1, ...rawRows.map((r) => Math.max(r.bidSize, r.askSize)));
    const maxVol = Math.max(1, ...rawRows.map((r) => r.volProfile));
    const totalBid = rawRows.reduce((s, r) => s + r.bidSize, 0);
    const totalAsk = rawRows.reduce((s, r) => s + r.askSize, 0);
    const tot = Math.max(1, totalBid + totalAsk);

    return {
      levels: rawRows.map((r, i) => ({
        ...r,
        cumBid: cumBids[i],
        cumAsk: cumAsks[i],
        bidPct: r.bidSize > 0 ? Math.min(100, (r.bidSize / maxBook) * 100) : 0,
        askPct: r.askSize > 0 ? Math.min(100, (r.askSize / maxBook) * 100) : 0,
        volPct: Math.min(100, (r.volProfile / maxVol) * 100),
        isPoc: r.volProfile === maxVol,
        isWhaleBid: r.bidSize >= Math.max(settings.whaleThreshold, maxBook * 0.72),
        isWhaleAsk: r.askSize >= Math.max(settings.whaleThreshold, maxBook * 0.72),
      })),
      totalBid,
      totalAsk,
      bidPct: (totalBid / tot) * 100,
      askPct: (totalAsk / tot) * 100,
      openPos,
    };
  }, [mid, vwapPx, tickSize, precision, halfLevels, orders, positions, symbol, activeQuote, settings.whaleThreshold]);

  if (!open) return null;

  const notify = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleClickLevel = async (price: number, side: 'BUY' | 'SELL') => {
    const isBuy = side === 'BUY';
    const ordType: 'LIMIT' | 'STOP' = isBuy
      ? price <= mid + tickSize * 0.25
        ? 'LIMIT'
        : 'STOP'
      : price >= mid - tickSize * 0.25
      ? 'LIMIT'
      : 'STOP';
    const sl = useOco
      ? Number((isBuy ? price - slTicks * tickSize : price + slTicks * tickSize).toFixed(precision))
      : undefined;
    const tp = useOco
      ? Number((isBuy ? price + tpTicks * tickSize : price - tpTicks * tickSize).toFixed(precision))
      : undefined;
    const res = await onSubmitOrder({
      symbol,
      side,
      qty,
      orderType: ordType,
      limitPrice: ordType === 'LIMIT' ? price : undefined,
      stopPrice: ordType === 'STOP' ? price : undefined,
      stopLossPrice: sl,
      takeProfitPrice: tp,
    });
    notify(
      res.ok,
      res.ok
        ? `DOM ${side} ${ordType} ${qty} ${symbol} @ ${price.toFixed(precision)}${
            useOco ? ` (SL ${sl} / TP ${tp})` : ''
          }`
        : res.error || 'Order rejected'
    );
  };

  const handleMarket = async (side: 'BUY' | 'SELL') => {
    const isBuy = side === 'BUY';
    const sl = useOco
      ? Number((isBuy ? mid - slTicks * tickSize : mid + slTicks * tickSize).toFixed(precision))
      : undefined;
    const tp = useOco
      ? Number((isBuy ? mid + tpTicks * tickSize : mid - tpTicks * tickSize).toFixed(precision))
      : undefined;
    const res = await onSubmitOrder({
      symbol,
      side,
      qty,
      orderType: 'MARKET',
      stopLossPrice: sl,
      takeProfitPrice: tp,
    });
    notify(res.ok, res.ok ? `MKT ${side} ${qty} ${symbol} routed` : res.error || 'Order failed');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col font-mono tabular-nums">
      {/* Top Bloomberg DOM Workspace Strip */}
      <div className="bg-gradient-to-r from-[#241504] via-[#140D04] to-[#241504] border-b border-[#FF9900] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-base font-bold text-[#FF9900] tracking-wider">
            L2 DEPTH OF MARKET PRO · {symbol}
          </h2>
          <div className="flex items-center gap-1 overflow-x-auto">
            {DOM_SYMBOLS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSymbol(s)}
                className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer border ${
                  s === symbol
                    ? 'bg-[#FF9900] text-black border-[#FFD000]'
                    : 'bg-[#120C05] text-[#A88654] border-[#3B280E] hover:text-[#FFD000]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px]">
          <span className="text-[#FFD000] font-bold">
            LTP {mid.toFixed(precision)}
          </span>
          <span className="text-[#38BDF8]">
            VWAP {vwapPx.toFixed(precision)}
          </span>
          <span className="text-[#A88654]">
            {settings.domLevels} LVLS · TK {tickSize}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-[#1C1306] border border-[#FF9900] hover:bg-[#FF9900] hover:text-black text-[#FFD000] font-bold text-[10px] flex items-center gap-1.5 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>MINIMIZE [ESC]</span>
          </button>
        </div>
      </div>

      {/* Main Maximized Grid */}
      <div className="flex-1 overflow-auto p-3 grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Expanded Price Ladder */}
        <div className="xl:col-span-8 flex flex-col gap-2.5">
          {/* Quick Execution Toolbar */}
          <div className="bg-[#0D0904] border border-[#5C3A0B] px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-[#A88654]">
                <span>QTY</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  className="w-14 bg-[#140E05] border border-[#6E440B] px-1.5 py-0.5 text-[#FFD000] font-bold text-center"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#FF9900] font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={useOco}
                  onChange={(e) => setUseOco(e.target.checked)}
                  className="accent-[#FF9900]"
                />
                <span>AUTO OCO</span>
              </label>
              <span className="text-[#FF453A]">SL</span>
              <input
                type="number"
                min={1}
                max={200}
                value={slTicks}
                onChange={(e) => setSlTicks(Math.max(1, Number(e.target.value)))}
                className="w-12 bg-[#290808] border border-[#B91C1C] px-1 py-0.5 text-[#FECDD3] text-center"
              />
              <span className="text-[#00E676]">TP</span>
              <input
                type="number"
                min={1}
                max={400}
                value={tpTicks}
                onChange={(e) => setTpTicks(Math.max(1, Number(e.target.value)))}
                className="w-12 bg-[#062916] border border-[#00A854] px-1 py-0.5 text-[#A7F3D0] text-center"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleMarket('BUY')}
                className="px-3.5 py-1 bg-[#007A3D] hover:bg-[#00994D] text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>BUY MKT</span>
              </button>
              <button
                type="button"
                onClick={() => handleMarket('SELL')}
                className="px-3.5 py-1 bg-[#B91C1C] hover:bg-[#DC2626] text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <TrendingDown className="w-3.5 h-3.5" />
                <span>SELL MKT</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await onFlattenAll();
                  notify(res.ok, res.ok ? 'Flattened all open positions.' : res.error || 'Flatten failed');
                }}
                className="px-3 py-1 bg-[#2A0B0B] border border-[#7F1D1D] hover:bg-[#7F1D1D] text-[#FCA5A5] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>FLATTEN</span>
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-3 py-1.5 border text-[11px] ${
                feedback.ok
                  ? 'border-[#00D26A] bg-[#062917] text-[#6EE7B7]'
                  : 'border-[#FF3B30] bg-[#2B0B0B] text-[#FCA5A5]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Pressure Bar */}
          <div className="bg-gradient-to-r from-[#072112] via-[#140D05] to-[#2B0807] border border-[#4F330B] px-3 py-2 text-[11px]">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[#00E676] font-bold">
                TOTAL BID Σ {domData.totalBid} ({domData.bidPct.toFixed(1)}%)
              </span>
              {domData.openPos ? (
                <span className="px-2 py-0.5 bg-[#071E29] border border-[#38BDF8] text-[#7DD3FC] font-bold">
                  OPEN {domData.openPos.side} {domData.openPos.qty} @ {domData.openPos.avgEntryPrice.toFixed(precision)} (
                  {domData.openPos.unrealizedPnl >= 0 ? '+' : ''}${domData.openPos.unrealizedPnl.toFixed(0)})
                </span>
              ) : (
                <span className="text-[#FFD000] font-bold">
                  RATIO {(domData.totalBid / Math.max(1, domData.totalAsk)).toFixed(2)}x BID/ASK
                </span>
              )}
              <span className="text-[#FF453A] font-bold">
                TOTAL ASK Σ {domData.totalAsk} ({domData.askPct.toFixed(1)}%)
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#120C04] flex overflow-hidden border border-[#54360C]">
              <div
                className="h-full bg-gradient-to-r from-[#008A45] via-[#00D26A] to-[#00FFA3] transition-all duration-200"
                style={{ width: `${domData.bidPct}%` }}
              />
              <div className="w-[2px] h-full bg-[#FF9900]" />
              <div
                className="h-full bg-gradient-to-r from-[#FF9900] via-[#FF3B30] to-[#B91C1C] transition-all duration-200"
                style={{ width: `${domData.askPct}%` }}
              />
            </div>
          </div>

          {/* Maximized 21-Level Ladder */}
          <div className="border border-[#6E440B] bg-[#070503] flex-1 overflow-y-auto">
            <div className="grid grid-cols-[72px_54px_1fr_120px_1fr_54px_92px] bg-[#211404] border-b border-[#6E440B] text-[10px] font-bold tracking-wider py-2 sticky top-0 z-10">
              <div className="px-2 text-center text-[#38BDF8]">ORD / POS</div>
              <div className="px-1 text-center text-[#00D26A]">Σ BID</div>
              <div className="px-3 text-left text-[#00D26A]">BID LIQUIDITY (CLICK TO BUY)</div>
              <div className="px-2 text-center text-[#FF9900] border-x border-[#5C3A0B]">PRICE</div>
              <div className="px-3 text-right text-[#FF453A]">ASK LIQUIDITY (CLICK TO SELL)</div>
              <div className="px-1 text-center text-[#FF8552]">Σ ASK</div>
              <div className="px-2 text-right text-[#FFD000]">VP / POC</div>
            </div>

            {domData.levels.map((lvl) => (
              <div
                key={lvl.price}
                className={`grid grid-cols-[72px_54px_1fr_120px_1fr_54px_92px] items-center border-b border-[#241809] text-xs h-8 ${
                  lvl.isLast
                    ? 'bg-gradient-to-r from-[#4A2800] via-[#6B3B00] to-[#4A2800]'
                    : lvl.isInsideBid
                    ? 'bg-gradient-to-r from-[#062E19] via-[#07361E] to-[#120D05]'
                    : lvl.isInsideAsk
                    ? 'bg-gradient-to-r from-[#120D05] via-[#3B0909] to-[#450A0A]'
                    : lvl.askSize > 0
                    ? 'bg-[#170907]/70'
                    : 'bg-[#071C10]/70'
                }`}
              >
                <div className="px-1 flex items-center justify-center gap-1 bg-[#120C05]/85 h-full text-[9px]">
                  {lvl.posQty > 0 && (
                    <span className={`px-1 font-bold text-black ${lvl.posSide === 'LONG' ? 'bg-[#38BDF8]' : 'bg-[#FF9900]'}`}>
                      {lvl.posSide === 'LONG' ? `+${lvl.posQty}` : `-${lvl.posQty}`}
                    </span>
                  )}
                  {lvl.workingBuy > 0 && <span className="px-1 bg-[#007A3D] text-white font-bold">B{lvl.workingBuy}</span>}
                  {lvl.workingSell > 0 && <span className="px-1 bg-[#B91C1C] text-white font-bold">S{lvl.workingSell}</span>}
                  {!lvl.posQty && !lvl.workingBuy && !lvl.workingSell && <span className="text-[#4A3519]">·</span>}
                </div>

                <div className="text-center text-[10px] text-[#00E676] bg-[#0B0804]/80 h-full flex items-center justify-center">
                  {lvl.cumBid > 0 ? lvl.cumBid : ''}
                </div>

                <button
                  type="button"
                  onClick={() => handleClickLevel(lvl.price, 'BUY')}
                  className="relative h-full px-3 flex items-center justify-between overflow-hidden cursor-pointer border-l border-[#2B1D0A] hover:ring-1 hover:ring-inset hover:ring-[#00FFA3]"
                >
                  {lvl.bidSize > 0 && (
                    <span
                      className={`absolute inset-y-0 right-0 transition-all duration-200 ${
                        lvl.isWhaleBid
                          ? 'bg-gradient-to-l from-[#00FFA3]/70 via-[#00D26A]/45 to-[#FF9900]/25 border-l-2 border-l-[#FFD000]'
                          : 'bg-gradient-to-l from-[#00D26A]/55 via-[#00994D]/30 to-transparent'
                      }`}
                      style={{ width: `${lvl.bidPct}%` }}
                    />
                  )}
                  <span className="relative z-10 text-[9px] font-bold">
                    {lvl.isWhaleBid ? <span className="px-1 bg-[#1C1304] border border-[#FFD000] text-[#FFD000]">BLK</span> : null}
                  </span>
                  <span className={`relative z-10 font-bold ${lvl.bidSize > 0 ? 'text-[#A7F3D0]' : 'text-[#3D2C16]'}`}>
                    {lvl.bidSize > 0 ? lvl.bidSize : '·'}
                  </span>
                </button>

                <div
                  className={`h-full text-center font-bold border-x flex items-center justify-center gap-1.5 ${
                    lvl.isLast
                      ? 'text-black bg-gradient-to-r from-[#FF9900] via-[#FFB800] to-[#FF9900] border-[#FFE066]'
                      : lvl.isInsideBid
                      ? 'text-[#ECFDF5] bg-[#007A3D] border-[#00D26A]'
                      : lvl.isInsideAsk
                      ? 'text-[#FEF2F2] bg-[#B91C1C] border-[#FF453A]'
                      : lvl.isVwap
                      ? 'text-white bg-[#0284C7] border-[#38BDF8]'
                      : 'text-[#FFD000] bg-[#160F06] border-[#3B280E]'
                  }`}
                >
                  {lvl.isLast && <span className="text-[9px]">▶</span>}
                  <span>{lvl.price.toFixed(precision)}</span>
                  {lvl.isVwap && !lvl.isLast && (
                    <span className="text-[8px] px-0.5 bg-[#00B8FF] text-black font-bold">VW</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleClickLevel(lvl.price, 'SELL')}
                  className="relative h-full px-3 flex items-center justify-between overflow-hidden cursor-pointer border-r border-[#2B1D0A] hover:ring-1 hover:ring-inset hover:ring-[#FF453A]"
                >
                  {lvl.askSize > 0 && (
                    <span
                      className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                        lvl.isWhaleAsk
                          ? 'bg-gradient-to-r from-[#FF3B30]/70 via-[#FF9900]/45 to-[#FFD000]/25 border-r-2 border-r-[#FFD000]'
                          : 'bg-gradient-to-r from-[#FF3B30]/55 via-[#DC2626]/30 to-transparent'
                      }`}
                      style={{ width: `${lvl.askPct}%` }}
                    />
                  )}
                  <span className={`relative z-10 font-bold ${lvl.askSize > 0 ? 'text-[#FECDD3]' : 'text-[#3D2C16]'}`}>
                    {lvl.askSize > 0 ? lvl.askSize : '·'}
                  </span>
                  <span className="relative z-10 text-[9px] font-bold">
                    {lvl.isWhaleAsk ? <span className="px-1 bg-[#1C1304] border border-[#FFD000] text-[#FFD000]">BLK</span> : null}
                  </span>
                </button>

                <div className="text-center text-[10px] text-[#FF8552] bg-[#0B0804]/80 h-full flex items-center justify-center">
                  {lvl.cumAsk > 0 ? lvl.cumAsk : ''}
                </div>

                <div className="relative h-full px-2 flex items-center justify-end overflow-hidden bg-[#140E05]/85">
                  <span
                    className={`absolute inset-y-1 left-0.5 ${
                      lvl.isPoc
                        ? 'bg-gradient-to-r from-[#FF9900]/90 to-[#FFD000]/55'
                        : 'bg-gradient-to-r from-[#0284C7]/70 to-[#38BDF8]/30'
                    }`}
                    style={{ width: `${Math.max(10, lvl.volPct * 0.9)}%` }}
                  />
                  <span className={`relative z-10 text-[10px] font-bold ${lvl.isPoc ? 'text-white' : 'text-[#BAE6FD]'}`}>
                    {lvl.isPoc ? 'POC' : lvl.volProfile}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Full-Height Time & Sales Tape + CVD Flow */}
        <div className="xl:col-span-4 flex flex-col">
          <TimeAndSalesTape
            symbol={symbol}
            quote={activeQuote}
            tickSize={tickSize}
            compact={false}
          />
        </div>
      </div>
    </div>
  );
};
