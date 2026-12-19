import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Send, X } from 'lucide-react';
import type { QuoteTick, UniverseAsset } from '../types/quant';

interface RiskCalculatorContentProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  defaultSymbol: string;
  defaultRiskUsd?: number;
  onSubmitOrder: (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    qty: number;
    orderType: 'MARKET' | 'LIMIT' | 'STOP';
    stopLossPrice?: number;
    takeProfitPrice?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const RiskCalculatorContent: React.FC<RiskCalculatorContentProps> = ({
  assets,
  quotes,
  defaultSymbol,
  defaultRiskUsd = 350,
  onSubmitOrder,
}) => {
  const [symbol, setSymbol] = useState(defaultSymbol || 'MES');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [maxRiskUsd, setMaxRiskUsd] = useState<number>(defaultRiskUsd);
  const [stopTicks, setStopTicks] = useState<number>(12);
  const [rewardR, setRewardR] = useState<number>(2);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const asset = assets.find((a) => a.symbol === symbol);
  const quote = quotes[symbol];
  const lastPx = quote?.last ?? asset?.basePrice ?? 100;
  const fSpec = asset?.futuresSpec;
  const fxSpec = asset?.forexSpec;

  const calc = useMemo(() => {
    const decimals = fxSpec?.decimals ?? ((fSpec?.tickSize ?? 0.05) < 0.05 ? 3 : 2);
    const tickSize = fxSpec?.pipSize ?? fSpec?.tickSize ?? (lastPx > 500 ? 0.25 : 0.05);

    // Estimate USD pip value per unit (1 unit) for FX pairs using live cross quotes
    let fxPipValuePerUnit = tickSize;
    if (fxSpec) {
      if (fxSpec.quote === 'USD') {
        fxPipValuePerUnit = fxSpec.pipSize;
      } else if (fxSpec.base === 'USD') {
        fxPipValuePerUnit = fxSpec.pipSize / Math.max(0.0001, lastPx);
      } else {
        const directQuote = quotes[`${fxSpec.quote}USD`]?.last;
        const inverseQuote = quotes[`USD${fxSpec.quote}`]?.last;
        if (directQuote && directQuote > 0) fxPipValuePerUnit = fxSpec.pipSize * directQuote;
        else if (inverseQuote && inverseQuote > 0) fxPipValuePerUnit = fxSpec.pipSize / inverseQuote;
      }
    }

    const tickValue = fxSpec ? fxPipValuePerUnit : fSpec?.tickValue ?? tickSize;
    const stopDistancePx = Math.max(tickSize, stopTicks * tickSize);
    const riskPerUnit = Math.max(fxSpec ? 0.00001 : 0.01, stopTicks * tickValue);
    const qty = Math.max(1, Math.floor(maxRiskUsd / riskPerUnit));
    const exactRiskUsd = qty * riskPerUnit;
    const targetDistancePx = stopDistancePx * rewardR;
    const targetProfitUsd = exactRiskUsd * rewardR;
    const slPrice = Number(
      (side === 'BUY' ? lastPx - stopDistancePx : lastPx + stopDistancePx).toFixed(decimals)
    );
    const tpPrice = Number(
      (side === 'BUY' ? lastPx + targetDistancePx : lastPx - targetDistancePx).toFixed(decimals)
    );
    const marginImpact = fSpec
      ? qty * fSpec.initialMargin
      : fxSpec
      ? qty * lastPx * 0.02
      : qty * lastPx * 0.5;
    return {
      decimals,
      tickSize,
      tickValue,
      stopDistancePx,
      riskPerUnit,
      qty,
      exactRiskUsd,
      targetProfitUsd,
      slPrice,
      tpPrice,
      marginImpact,
      fxPipValuePerLot: fxPipValuePerUnit * 100_000,
    };
  }, [fSpec, fxSpec, quotes, lastPx, maxRiskUsd, stopTicks, rewardR, side]);

  const handleSend = async () => {
    setSubmitting(true);
    setFeedback(null);
    const res = await onSubmitOrder({
      symbol,
      side,
      qty: calc.qty,
      orderType: 'MARKET',
      stopLossPrice: calc.slPrice,
      takeProfitPrice: calc.tpPrice,
    });
    setSubmitting(false);
    setFeedback(
      res.ok
        ? { ok: true, msg: `Sent ${side} ${calc.qty} ${symbol} · SL $${calc.slPrice} / TP $${calc.tpPrice}` }
        : { ok: false, msg: res.error || 'Order rejected' }
    );
  };

  return (
    <div className="font-mono text-xs tabular-nums space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <label>
          <span className="block text-[10.5px] text-[#BFB095] mb-1">INSTRUMENT</span>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="w-full bg-[#140F08] border border-[#4F330B] px-2 py-1.5 text-[#FFD400] font-bold"
          >
            {assets.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.symbol}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="block text-[10.5px] text-[#BFB095] mb-1">SIDE</span>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`py-1.5 font-bold cursor-pointer border ${
                side === 'BUY'
                  ? 'bg-[#007A3D] border-[#00D26A] text-white'
                  : 'bg-[#140F08] border-[#3B280E] text-[#BFB095]'
              }`}
            >
              BUY
            </button>
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`py-1.5 font-bold cursor-pointer border ${
                side === 'SELL'
                  ? 'bg-[#991B1B] border-[#FF433D] text-white'
                  : 'bg-[#140F08] border-[#3B280E] text-[#BFB095]'
              }`}
            >
              SELL
            </button>
          </div>
        </div>
        <label>
          <span className="block text-[10.5px] text-[#BFB095] mb-1">MAX RISK ($)</span>
          <input
            type="number"
            min={25}
            step={25}
            value={maxRiskUsd}
            onChange={(e) => setMaxRiskUsd(Math.max(10, Number(e.target.value)))}
            className="w-full bg-[#140F08] border border-[#4F330B] px-2 py-1.5 text-[#FF433D] font-bold"
          />
        </label>
        <label>
          <span className="block text-[10.5px] text-[#BFB095] mb-1">
            {fxSpec ? 'STOP (PIPS)' : 'STOP (TICKS)'}
          </span>
          <input
            type="number"
            min={1}
            max={500}
            value={stopTicks}
            onChange={(e) => setStopTicks(Math.max(1, Number(e.target.value)))}
            className="w-full bg-[#140F08] border border-[#4F330B] px-2 py-1.5 text-[#F2F2F2]"
          />
        </label>
        <label>
          <span className="block text-[10.5px] text-[#BFB095] mb-1">TARGET (R)</span>
          <input
            type="number"
            min={0.5}
            max={10}
            step={0.25}
            value={rewardR}
            onChange={(e) => setRewardR(Math.max(0.5, Number(e.target.value)))}
            className="w-full bg-[#140F08] border border-[#4F330B] px-2 py-1.5 text-[#00D26A]"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-[#0F0B06] border border-[#2B1E0D] p-2.5">
        <div>
          <div className="text-[10px] text-[#BFB095]">EXACT QTY</div>
          <div className="text-base font-bold text-[#FFD400]">
            {fxSpec
              ? `${(calc.qty / 100_000).toFixed(2)} LOT`
              : `${calc.qty} ${fSpec ? 'CTR' : 'SH'}`}
          </div>
          {fxSpec && (
            <div className="text-[9.5px] text-[#BFB095]">
              {calc.qty.toLocaleString('en-US')} units
            </div>
          )}
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">RISK ($)</div>
          <div className="text-sm font-bold text-[#FF433D]">-${calc.exactRiskUsd.toFixed(0)}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">TARGET ($)</div>
          <div className="text-sm font-bold text-[#00D26A]">+${calc.targetProfitUsd.toFixed(0)}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">STOP LOSS</div>
          <div className="text-sm font-bold text-[#FCA5A5]">
            {fxSpec ? '' : '$'}
            {calc.slPrice.toFixed(calc.decimals)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">TAKE PROFIT</div>
          <div className="text-sm font-bold text-[#86EFAC]">
            {fxSpec ? '' : '$'}
            {calc.tpPrice.toFixed(calc.decimals)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#BFB095]">{fxSpec ? 'MARGIN (50:1)' : 'EST. MARGIN'}</div>
          <div className="text-sm font-bold text-[#38BDF8]">
            ${calc.marginImpact.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10.5px] text-[#BFB095]">
          {fxSpec
            ? `LAST ${lastPx.toFixed(calc.decimals)} · PIP ${calc.tickSize} ($${calc.fxPipValuePerLot.toFixed(2)}/std lot)`
            : `LAST $${lastPx.toFixed(2)} · TICK $${calc.tickSize} ($${calc.tickValue.toFixed(2)}/tick) · RISK/UNIT $${calc.riskPerUnit.toFixed(2)}`}
        </span>
        <div className="flex items-center gap-2">
          {feedback && (
            <span className={`text-[11px] font-bold ${feedback.ok ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
              {feedback.msg}
            </span>
          )}
          <button
            type="button"
            onClick={handleSend}
            disabled={submitting}
            className="bb-keycap px-3.5 py-1.5 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
            <span>{submitting ? 'SENDING...' : `SEND BRACKET (${calc.qty} ${symbol})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RiskCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  defaultSymbol: string;
  defaultRiskUsd?: number;
  onSubmitOrder: RiskCalculatorContentProps['onSubmitOrder'];
}

export const RiskCalculatorModal: React.FC<RiskCalculatorModalProps> = ({
  open,
  onClose,
  ...rest
}) => {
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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-[#0A0805] border border-[#FF9900] w-full max-w-3xl">
        <div className="flex items-center justify-between px-4 py-3 bg-[#1A1206] border-b border-[#6E440B]">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              POSITION SIZE &amp; BRACKET RISK TICKET (ALT+R)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#BFB095] hover:text-[#FF9900] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4">
          <RiskCalculatorContent {...rest} />
        </div>
      </div>
    </div>
  );
};
