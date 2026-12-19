import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  ExternalLink,
  Globe,
  LineChart,
  Play,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { EconomicEvent, QuoteTick, UniverseAsset } from '../types/quant';

interface CurrencyStrengthRow {
  currency: string;
  rateVsUsd: number;
  change1dPct: number;
  change5dPct: number;
  change30dPct: number;
  strengthScore: number;
}

interface CentralBankRateRow {
  currency: string;
  bank: string;
  rateName: string;
  policyRatePct: number;
  bias: 'HAWKISH' | 'NEUTRAL' | 'DOVISH';
  lastUpdated: string;
}

interface TreasuryYieldRow {
  symbol: string;
  label: string;
  yieldPct: number;
  changeBps: number;
  source: 'YAHOO_PUBLIC' | 'BASELINE';
}

interface PairCarryRow {
  symbol: string;
  base: string;
  quote: string;
  spot: number;
  carryBps: number;
  fwdPoints3m: number;
  fwdPoints1y: number;
  carryDirection: 'LONG_CARRY' | 'SHORT_CARRY' | 'FLAT';
}

interface FxCorrelationPayload {
  symbols: string[];
  matrix: number[][];
  lookbackDays: number;
  source: 'LIVE_YAHOO' | 'MODEL_BASELINE';
}

interface FxOverviewPayload {
  source: 'FRANKFURTER_ECB' | 'CACHED_BASELINE';
  asOfDate: string;
  fetchedAt: number;
  base: 'USD';
  rates: Record<string, number>;
  crossMatrix: number[][];
  strength: CurrencyStrengthRow[];
  centralBanks?: CentralBankRateRow[];
  treasuryYields?: TreasuryYieldRow[];
  yieldSpread10y3mBps?: number;
  dxySpot?: number;
  dxyChangePct?: number;
  pairCarry?: PairCarryRow[];
  correlations?: FxCorrelationPayload;
}

interface ForexDeskViewProps {
  assets: UniverseAsset[];
  quotes: Record<string, QuoteTick>;
  economicEvents?: EconomicEvent[];
  defaultAccountBalance?: number;
  onOpenChart: (symbol: string) => void;
  onSendToBacktest: (symbol: string) => void;
  onSubmitOrder: (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    qty: number;
    orderType: 'MARKET' | 'LIMIT' | 'STOP';
    stopLossPrice?: number;
    takeProfitPrice?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const FX_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD'] as const;

const SESSIONS = [
  { name: 'SYDNEY', openUtc: 21, closeUtc: 6, pairFocus: 'AUD / NZD' },
  { name: 'TOKYO', openUtc: 0, closeUtc: 9, pairFocus: 'JPY / AUD' },
  { name: 'LONDON', openUtc: 8, closeUtc: 17, pairFocus: 'EUR / GBP / CHF' },
  { name: 'NEW YORK', openUtc: 13, closeUtc: 22, pairFocus: 'USD / CAD / XAU' },
];

function isHourInSession(utcHour: number, openUtc: number, closeUtc: number): boolean {
  if (openUtc < closeUtc) return utcHour >= openUtc && utcHour < closeUtc;
  return utcHour >= openUtc || utcHour < closeUtc;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diffMin = Math.round((targetMs - nowMs) / 60_000);
  if (Math.abs(diffMin) <= 30) return 'BLACKOUT';
  if (diffMin < 0) return 'PASSED';
  if (diffMin < 60) return `${diffMin}m`;
  if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`;
  return `${Math.floor(diffMin / 1440)}d`;
}

export const ForexDeskView: React.FC<ForexDeskViewProps> = ({
  assets,
  quotes,
  economicEvents = [],
  defaultAccountBalance = 50000,
  onOpenChart,
  onSendToBacktest,
  onSubmitOrder,
}) => {
  const [overview, setOverview] = useState<FxOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [eventFilterMode, setEventFilterMode] = useState<'SELECTED' | 'ALL_G8'>('SELECTED');

  // Pip & Lot Calculator state
  const fxAssets = useMemo(() => assets.filter((a) => a.assetClass === 'FOREX'), [assets]);
  const [calcSymbol, setCalcSymbol] = useState('EURUSD');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [balance, setBalance] = useState(defaultAccountBalance);
  const [riskPct, setRiskPct] = useState(1.0);
  const [slPips, setSlPips] = useState(20);
  const [rewardR, setRewardR] = useState(2.0);
  const [leverage, setLeverage] = useState(100);
  const [submitting, setSubmitting] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [utcNow, setUtcNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setUtcNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/fx/overview');
      if (resp.ok) {
        const json = (await resp.json()) as FxOverviewPayload;
        setOverview(json);
      }
    } catch {
      // keep existing overview
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const activeSessions = useMemo(() => {
    const h = utcNow.getUTCHours();
    return SESSIONS.map((s) => ({
      ...s,
      open: isHourInSession(h, s.openUtc, s.closeUtc),
    }));
  }, [utcNow]);

  const overlapLabel = useMemo(() => {
    const openNames = new Set(activeSessions.filter((s) => s.open).map((s) => s.name));
    if (openNames.has('LONDON') && openNames.has('NEW YORK')) return 'PRIME OVERLAP: LONDON + NEW YORK';
    if (openNames.has('TOKYO') && openNames.has('LONDON')) return 'ACTIVE OVERLAP: TOKYO + LONDON';
    if (openNames.has('SYDNEY') && openNames.has('TOKYO')) return 'ACTIVE OVERLAP: SYDNEY + TOKYO';
    return null;
  }, [activeSessions]);

  const carryBySymbol = useMemo(() => {
    const m = new Map<string, PairCarryRow>();
    for (const c of overview?.pairCarry ?? []) m.set(c.symbol, c);
    return m;
  }, [overview?.pairCarry]);

  // Map each currency -> next upcoming or active Tier-1 event
  const nextEventByCurrency = useMemo(() => {
    const nowMs = utcNow.getTime();
    const map = new Map<string, { ev: EconomicEvent; isBlackout: boolean; label: string }>();
    const tier1 = economicEvents
      .filter((e) => e.impact === 'TIER_1' && Number.isFinite(e.timestamp))
      .sort((a, b) => a.timestamp - b.timestamp);

    for (const ev of tier1) {
      if (ev.timestamp < nowMs - 30 * 60_000) continue;
      if (map.has(ev.currency)) continue;
      const isBlackout = Math.abs(ev.timestamp - nowMs) <= 30 * 60_000;
      map.set(ev.currency, {
        ev,
        isBlackout,
        label: formatCountdown(ev.timestamp, nowMs),
      });
    }
    return map;
  }, [economicEvents, utcNow]);

  const selectedFx = fxAssets.find((a) => a.symbol === calcSymbol) ?? fxAssets[0];
  const selectedQuote = quotes[calcSymbol];
  const dxyQuote = quotes['DXY'];
  const selectedBase = selectedFx?.forexSpec?.base ?? 'EUR';
  const selectedQuoteCur = selectedFx?.forexSpec?.quote ?? 'USD';

  const filteredEvents = useMemo(() => {
    const nowMs = utcNow.getTime();
    return economicEvents
      .filter((e) => e.timestamp >= nowMs - 45 * 60_000)
      .filter((e) =>
        eventFilterMode === 'ALL_G8'
          ? (FX_CURRENCIES as readonly string[]).includes(e.currency)
          : e.currency === selectedBase || e.currency === selectedQuoteCur
      )
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(0, 8);
  }, [economicEvents, utcNow, eventFilterMode, selectedBase, selectedQuoteCur]);

  const lotCalc = useMemo(() => {
    const spec = selectedFx?.forexSpec;
    const pipSize = spec?.pipSize ?? 0.0001;
    const decimals = spec?.decimals ?? 5;
    const last = selectedQuote?.last ?? selectedFx?.basePrice ?? 1.0845;
    const quoteCur = spec?.quote ?? 'USD';

    let pipValuePerStdLot = spec?.pipValueUsdPerLot ?? 10;
    if (quoteCur === 'USD') {
      pipValuePerStdLot = 10;
    } else if (overview?.rates?.[quoteCur] && overview.rates[quoteCur] > 0) {
      pipValuePerStdLot = (100_000 * pipSize) / overview.rates[quoteCur];
    } else if (last > 0 && selectedFx?.forexSpec?.base === 'USD') {
      pipValuePerStdLot = (100_000 * pipSize) / last;
    }

    const riskUsd = balance * (riskPct / 100);
    const stdLots = riskUsd / Math.max(0.01, slPips * pipValuePerStdLot);
    const units = Math.max(1000, Math.round(stdLots * 100_000));
    const exactStdLots = units / 100_000;
    const miniLots = units / 10_000;
    const microLots = units / 1_000;
    const targetPips = slPips * rewardR;
    const targetUsd = riskUsd * rewardR;
    const slPrice = Number(
      (side === 'BUY' ? last - slPips * pipSize : last + slPips * pipSize).toFixed(decimals)
    );
    const tpPrice = Number(
      (side === 'BUY' ? last + targetPips * pipSize : last - targetPips * pipSize).toFixed(decimals)
    );
    const notionalUsd =
      selectedFx?.forexSpec?.base === 'USD'
        ? units
        : quoteCur === 'USD'
        ? units * last
        : (units * last) / Math.max(0.0001, overview?.rates?.[quoteCur] ?? 1);
    const marginRequired = notionalUsd / Math.max(1, leverage);

    return {
      pipSize,
      decimals,
      last,
      pipValuePerStdLot,
      riskUsd,
      stdLots: exactStdLots,
      miniLots,
      microLots,
      units,
      targetPips,
      targetUsd,
      slPrice,
      tpPrice,
      marginRequired,
      notionalUsd,
    };
  }, [selectedFx, selectedQuote, overview, balance, riskPct, slPips, rewardR, side, leverage]);

  const handleSendFxOrder = async () => {
    setSubmitting(true);
    setOrderFeedback(null);
    const paperQty = Math.max(1, Math.round(lotCalc.microLots));
    const res = await onSubmitOrder({
      symbol: calcSymbol,
      side,
      qty: paperQty,
      orderType: 'MARKET',
      stopLossPrice: lotCalc.slPrice,
      takeProfitPrice: lotCalc.tpPrice,
    });
    setSubmitting(false);
    setOrderFeedback(
      res.ok
        ? {
            ok: true,
            msg: `Sent ${side} ${paperQty} micro (${lotCalc.stdLots.toFixed(2)} std) ${calcSymbol} · SL ${lotCalc.slPrice} / TP ${lotCalc.tpPrice}`,
          }
        : { ok: false, msg: res.error || 'Order rejected' }
    );
  };

  const dxyVal = dxyQuote?.last ?? overview?.dxySpot;
  const dxyChg = dxyQuote?.changePct ?? overview?.dxyChangePct ?? 0;
  const curveBps = overview?.yieldSpread10y3mBps ?? 0;

  return (
    <div className="p-3 space-y-3 min-h-[calc(100vh-140px)] font-mono text-xs tabular-nums">
      {/* Header & Global FX Sessions + Macro Yields Strip */}
      <div className="bg-[#080808] border border-[#261D10] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <Globe className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              FX SPOT DESK · MACRO RATES, CARRY &amp; CORRELATIONS
            </h1>
            {dxyVal !== undefined && (
              <span className="px-2 py-0.5 bg-[#120E08] border border-[#4F330B] text-[10.5px]">
                DXY <strong className="text-[#FFD400]">{dxyVal.toFixed(2)}</strong>{' '}
                <span className={dxyChg >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}>
                  {dxyChg >= 0 ? '+' : ''}
                  {dxyChg.toFixed(2)}%
                </span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[10.5px]">
            <span className="text-[#BFB095]">
              FEED:{' '}
              <strong className={overview?.source === 'FRANKFURTER_ECB' ? 'text-[#00D26A]' : 'text-[#FFD400]'}>
                {overview?.source === 'FRANKFURTER_ECB'
                  ? `ECB FRANKFURTER (${overview.asOfDate})`
                  : 'BASELINE REF'}
              </strong>{' '}
              + YAHOO FX/UST
            </span>
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="px-2.5 py-1 bg-[#14100A] border border-[#4F330B] hover:border-[#FF9900] text-[#FFD400] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>REFRESH</span>
            </button>
          </div>
        </div>

        {/* Sessions */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 text-[10.5px]">
          {activeSessions.map((s) => (
            <div
              key={s.name}
              className={`px-2.5 py-1.5 border flex items-center justify-between ${
                s.open
                  ? 'bg-[#062615] border-[#00D26A] text-[#6EE7B7]'
                  : 'bg-[#0D0B08] border-[#261D10] text-[#BFB095]'
              }`}
            >
              <div>
                <div className="font-bold">{s.name}</div>
                <div className="text-[10px] opacity-80">{s.pairFocus}</div>
              </div>
              <span className="font-bold">{s.open ? 'OPEN' : 'CLOSED'}</span>
            </div>
          ))}
          <div
            className={`px-2.5 py-1.5 border flex flex-col justify-center ${
              overlapLabel
                ? 'bg-[#2A1C05] border-[#FF9900] text-[#FFD400]'
                : 'bg-[#0D0B08] border-[#261D10] text-[#BFB095]'
            }`}
          >
            <div className="text-[10px] opacity-80">
              UTC {utcNow.toISOString().slice(11, 16)}
            </div>
            <div className="font-bold truncate">{overlapLabel ?? 'SINGLE / OFF-PEAK'}</div>
          </div>
        </div>

        {/* Live US Treasury Curve vs DXY Strip */}
        {overview?.treasuryYields && overview.treasuryYields.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 border-t border-[#1A140B] text-[10.5px]">
            {overview.treasuryYields.map((y) => (
              <div
                key={y.symbol}
                className="bg-[#0D0A06] border border-[#261D10] px-2.5 py-1.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[9.5px] text-[#BFB095]">{y.label}</div>
                  <div className="text-[#FFD400] font-bold">{y.yieldPct.toFixed(2)}%</div>
                </div>
                <span className={y.changeBps >= 0 ? 'text-[#FF9900]' : 'text-[#38BDF8]'}>
                  {y.changeBps >= 0 ? '+' : ''}
                  {y.changeBps.toFixed(1)}bp
                </span>
              </div>
            ))}
            <div className="bg-[#0D0A06] border border-[#3B280E] px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <div className="text-[9.5px] text-[#BFB095]">10Y − 3M CURVE</div>
                <div className={`font-bold ${curveBps >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
                  {curveBps >= 0 ? '+' : ''}
                  {curveBps} bps
                </div>
              </div>
              <span className="text-[9.5px] text-[#38BDF8]">
                {curveBps >= 0 ? 'NORMAL' : 'INVERTED'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Top Grid: Quote Board (with Carry, Fwd Pts & Event Risk) + Currency Strength */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-8 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#261D10] pb-2 mb-2">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              FX MAJORS &amp; CROSSES · BID/ASK, CARRY, 3M FWD PTS &amp; CATALYST RISK
            </h2>
            <span className="text-[10px] text-[#BFB095]">{fxAssets.length} PAIRS</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="bg-[#0F0C07] border-b border-[#261D10] text-[#BFB095]">
                  <th className="py-1.5 px-2 text-left">PAIR</th>
                  <th className="py-1.5 px-2 text-right">BID</th>
                  <th className="py-1.5 px-2 text-right">ASK</th>
                  <th className="py-1.5 px-2 text-right">SPRD</th>
                  <th className="py-1.5 px-2 text-right">CHG %</th>
                  <th className="py-1.5 px-2 text-right">CARRY</th>
                  <th className="py-1.5 px-2 text-right">3M FWD</th>
                  <th className="py-1.5 px-2 text-center">EVENT</th>
                  <th className="py-1.5 px-2 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {fxAssets.map((a) => {
                  const spec = a.forexSpec!;
                  const q = quotes[a.symbol];
                  const last = q?.last ?? a.basePrice;
                  const bid = q?.bid ?? last;
                  const ask = q?.ask ?? last;
                  const spreadPips = Math.max(0, (ask - bid) / spec.pipSize);
                  const up = (q?.changePct ?? 0) >= 0;
                  const carry = carryBySymbol.get(a.symbol);
                  const baseEv = nextEventByCurrency.get(spec.base);
                  const quoteEv = nextEventByCurrency.get(spec.quote);
                  const topEv =
                    baseEv?.isBlackout
                      ? baseEv
                      : quoteEv?.isBlackout
                      ? quoteEv
                      : baseEv && quoteEv
                      ? baseEv.ev.timestamp <= quoteEv.ev.timestamp
                        ? baseEv
                        : quoteEv
                      : baseEv ?? quoteEv;

                  return (
                    <tr
                      key={a.symbol}
                      onClick={() => setCalcSymbol(a.symbol)}
                      className={`border-b border-[#16110A] cursor-pointer ${
                        calcSymbol === a.symbol ? 'bg-[#1F1506]' : 'hover:bg-[#120E08]'
                      }`}
                    >
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <span className="font-bold text-[#FF9900]">
                          {spec.base}/{spec.quote}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#4AF6C3]">
                        {bid.toFixed(spec.decimals)}
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#FCA5A5]">
                        {ask.toFixed(spec.decimals)}
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#FFD400]">
                        {spreadPips.toFixed(1)}p
                      </td>
                      <td className={`py-1.5 px-2 text-right font-bold ${up ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
                        {up ? '+' : ''}
                        {(q?.changePct ?? 0).toFixed(2)}%
                      </td>
                      <td
                        className={`py-1.5 px-2 text-right font-bold ${
                          (carry?.carryBps ?? 0) > 25
                            ? 'text-[#00D26A]'
                            : (carry?.carryBps ?? 0) < -25
                            ? 'text-[#FF433D]'
                            : 'text-[#BFB095]'
                        }`}
                      >
                        {carry ? `${carry.carryBps >= 0 ? '+' : ''}${carry.carryBps}bp` : '--'}
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#38BDF8]">
                        {carry ? `${carry.fwdPoints3m >= 0 ? '+' : ''}${carry.fwdPoints3m.toFixed(1)}p` : '--'}
                      </td>
                      <td className="py-1.5 px-2 text-center whitespace-nowrap">
                        {topEv ? (
                          <span
                            title={`${topEv.ev.currency}: ${topEv.ev.title} (${topEv.ev.date} ${topEv.ev.timeEt})`}
                            className={`px-1.5 py-0.5 text-[9.5px] font-bold border inline-flex items-center gap-1 ${
                              topEv.isBlackout
                                ? 'bg-[#3B0B0B] border-[#FF433D] text-[#FCA5A5]'
                                : 'bg-[#17120A] border-[#4F330B] text-[#FFD400]'
                            }`}
                          >
                            {topEv.isBlackout && <AlertTriangle className="w-2.5 h-2.5" />}
                            <span>
                              {topEv.ev.currency} {topEv.label}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[#6E5634] text-[10px]">CLEAR</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenChart(a.symbol);
                            }}
                            className="px-1.5 py-0.5 bg-[#120E08] border border-[#4F330B] hover:border-[#FF9900] text-[#FF9900] text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LineChart className="w-2.5 h-2.5" />
                            <span>GP</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSendToBacktest(a.symbol);
                            }}
                            className="px-1.5 py-0.5 bg-[#121923] border border-[#38BDF8] text-[#7DD3FC] text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-2.5 h-2.5" />
                            <span>BT</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* G8 Currency Strength Meter */}
        <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#261D10] pb-2 mb-2.5">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              G8 CURRENCY STRENGTH METER
            </h2>
            <span className="text-[10px] text-[#BFB095]">ECB WEIGHTED</span>
          </div>
          <div className="space-y-2">
            {(overview?.strength ?? []).map((row) => {
              const pos = row.strengthScore >= 0;
              const widthPct = Math.min(100, Math.abs(row.strengthScore));
              return (
                <div key={row.currency} className="grid grid-cols-[40px_1fr_54px_40px] items-center gap-2 text-[11px]">
                  <span className="font-bold text-[#FFD400]">{row.currency}</span>
                  <div className="h-3.5 bg-[#120E08] border border-[#2B2010] relative overflow-hidden">
                    <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#4F330B]" />
                    <div
                      className={`absolute top-0 bottom-0 ${pos ? 'bg-[#00D26A]' : 'bg-[#FF433D]'}`}
                      style={
                        pos
                          ? { left: '50%', width: `${widthPct / 2}%` }
                          : { right: '50%', width: `${widthPct / 2}%` }
                      }
                    />
                  </div>
                  <span className={`text-right ${row.change1dPct >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
                    {row.change1dPct >= 0 ? '+' : ''}
                    {row.change1dPct.toFixed(2)}%
                  </span>
                  <span className={`text-right font-bold ${pos ? 'text-[#00D26A]' : 'text-[#FF433D]'}`}>
                    {pos ? '+' : ''}
                    {row.strengthScore}
                  </span>
                </div>
              );
            })}
            {!overview && (
              <div className="py-6 text-center text-[#BFB095]">Loading ECB reference rates...</div>
            )}
          </div>
        </div>
      </div>

      {/* Middle Row: Central Bank Policy Rates + Pair-Filtered Macro Catalysts + 60D FX Correlation Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Central Bank Rates & Carry */}
        <div className="xl:col-span-4 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#261D10] pb-2 mb-2">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              G8 CENTRAL BANK POLICY RATES
            </h2>
            <span className="text-[10px] text-[#BFB095]">BENCHMARK</span>
          </div>
          <table className="w-full text-[10.5px] border-collapse">
            <thead>
              <tr className="bg-[#0F0C07] text-[#BFB095] border-b border-[#261D10]">
                <th className="py-1 px-2 text-left">CCY / BANK</th>
                <th className="py-1 px-2 text-right">RATE</th>
                <th className="py-1 px-2 text-center">BIAS</th>
                <th className="py-1 px-2 text-right">VS USD</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.centralBanks ?? []).map((cb) => {
                const usdRate = overview?.centralBanks?.find((c) => c.currency === 'USD')?.policyRatePct ?? 4.375;
                const diffBps = Math.round((cb.policyRatePct - usdRate) * 100);
                return (
                  <tr key={cb.currency} className="border-b border-[#16110A]">
                    <td className="py-1 px-2">
                      <span className="font-bold text-[#FFD400]">{cb.currency}</span>{' '}
                      <span className="text-[#BFB095]">{cb.bank}</span>
                    </td>
                    <td className="py-1 px-2 text-right text-[#F2F2F2] font-bold">
                      {cb.policyRatePct.toFixed(2)}%
                    </td>
                    <td className="py-1 px-2 text-center">
                      <span
                        className={`text-[9.5px] font-bold ${
                          cb.bias === 'HAWKISH'
                            ? 'text-[#FF9900]'
                            : cb.bias === 'DOVISH'
                            ? 'text-[#38BDF8]'
                            : 'text-[#BFB095]'
                        }`}
                      >
                        {cb.bias}
                      </span>
                    </td>
                    <td
                      className={`py-1 px-2 text-right ${
                        diffBps > 0 ? 'text-[#00D26A]' : diffBps < 0 ? 'text-[#FF433D]' : 'text-[#BFB095]'
                      }`}
                    >
                      {cb.currency === 'USD' ? 'REF' : `${diffBps >= 0 ? '+' : ''}${diffBps}bp`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 60D FX Pair Correlation Matrix */}
        <div className="xl:col-span-5 bg-[#080808] border border-[#261D10] p-3">
          <div className="flex items-center justify-between border-b border-[#261D10] pb-2 mb-2">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
              60D FX PAIR CORRELATION MATRIX
            </h2>
            <span className="text-[10px] text-[#38BDF8]">
              {overview?.correlations?.source === 'LIVE_YAHOO' ? 'LIVE YAHOO' : 'MODEL'} · PEARSON R
            </span>
          </div>
          {overview?.correlations ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[9.5px] border-collapse">
                <thead>
                  <tr className="bg-[#0F0C07] text-[#FFD400]">
                    <th className="p-1 text-left">PAIR</th>
                    {overview.correlations.symbols.map((s) => (
                      <th key={s} className="p-1 text-center">
                        {s.slice(0, 3)}/{s.slice(3, 5)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {overview.correlations.symbols.map((rowSym, rIdx) => (
                    <tr key={rowSym}>
                      <td className="p-1 font-bold text-[#FF9900] whitespace-nowrap">{rowSym}</td>
                      {overview.correlations!.matrix[rIdx].map((val, cIdx) => {
                        const bg =
                          rIdx === cIdx
                            ? 'bg-[#2B2112] text-[#FFD400]'
                            : val >= 0.65
                            ? 'bg-[#063B20] text-[#4ADE80]'
                            : val >= 0.25
                            ? 'bg-[#0A2416] text-[#86EFAC]'
                            : val <= -0.65
                            ? 'bg-[#4B1111] text-[#FCA5A5]'
                            : val <= -0.25
                            ? 'bg-[#2B0F0F] text-[#FCA5A5]'
                            : 'bg-[#121212] text-[#A3A3A3]';
                        return (
                          <td key={cIdx} className={`p-1 text-center border border-black ${bg}`}>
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
            <div className="py-8 text-center text-[#BFB095]">Computing correlations...</div>
          )}
        </div>

        {/* Per-Pair FX Catalyst & Blackout Watch */}
        <div className="xl:col-span-3 bg-[#080808] border border-[#261D10] p-3 flex flex-col">
          <div className="flex items-center justify-between border-b border-[#261D10] pb-2 mb-2">
            <div className="flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-[#FF9900]" />
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                FX CATALYSTS
              </h2>
            </div>
            <div className="flex items-center gap-1 text-[9.5px]">
              <button
                type="button"
                onClick={() => setEventFilterMode('SELECTED')}
                className={`px-1.5 py-0.5 cursor-pointer border ${
                  eventFilterMode === 'SELECTED'
                    ? 'bg-[#FF9900] text-black border-[#FFD400] font-bold'
                    : 'bg-[#120E08] text-[#BFB095] border-[#2E2313]'
                }`}
              >
                {selectedBase}/{selectedQuoteCur}
              </button>
              <button
                type="button"
                onClick={() => setEventFilterMode('ALL_G8')}
                className={`px-1.5 py-0.5 cursor-pointer border ${
                  eventFilterMode === 'ALL_G8'
                    ? 'bg-[#FF9900] text-black border-[#FFD400] font-bold'
                    : 'bg-[#120E08] text-[#BFB095] border-[#2E2313]'
                }`}
              >
                ALL G8
              </button>
            </div>
          </div>
          <div className="space-y-1.5 overflow-y-auto max-h-56">
            {filteredEvents.length === 0 ? (
              <div className="py-6 text-center text-[#BFB095] text-[10.5px]">
                No upcoming Tier-1 catalysts for {selectedBase}/{selectedQuoteCur}.
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isBlk = Math.abs(ev.timestamp - utcNow.getTime()) <= 30 * 60_000;
                return (
                  <div
                    key={ev.id}
                    className={`p-2 border text-[10px] ${
                      isBlk
                        ? 'bg-[#2B0909] border-[#FF433D]'
                        : 'bg-[#0E0B07] border-[#261D10]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-bold text-[#FFD400]">
                        {ev.currency} · {ev.impact}
                      </span>
                      <span className={isBlk ? 'text-[#FCA5A5] font-bold' : 'text-[#38BDF8]'}>
                        {formatCountdown(ev.timestamp, utcNow.getTime())}
                      </span>
                    </div>
                    <div className="text-[#E5E5E5] leading-snug">{ev.title}</div>
                    <div className="text-[9.5px] text-[#BFB095] mt-0.5">
                      {ev.date} {ev.timeEt} · Cons {ev.consensus}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Pip & Lot Size Calculator + 8x8 Cross-Rate Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-6 bg-[#080808] border border-[#261D10] p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[#261D10] pb-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#FF9900]" />
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                FX LOT SIZE · PIP VALUE &amp; MARGIN CALCULATOR
              </h2>
            </div>
            <span className="text-[10.5px] text-[#38BDF8]">1 STD = 100,000 UNITS</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>
              <span className="block text-[10px] text-[#BFB095] mb-1">PAIR</span>
              <select
                value={calcSymbol}
                onChange={(e) => setCalcSymbol(e.target.value)}
                className="w-full bg-[#120E08] border border-[#4F330B] px-2 py-1 text-[#FFD400] font-bold"
              >
                {fxAssets.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.forexSpec?.base}/{a.forexSpec?.quote}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="block text-[10px] text-[#BFB095] mb-1">SIDE</span>
              <div className="grid grid-cols-2 gap-1">
                {(['BUY', 'SELL'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSide(s)}
                    className={`py-1 border font-bold cursor-pointer ${
                      side === s
                        ? s === 'BUY'
                          ? 'bg-[#062E18] border-[#00D26A] text-[#4AF6C3]'
                          : 'bg-[#330B0B] border-[#FF433D] text-[#FCA5A5]'
                        : 'bg-[#120E08] border-[#2E2313] text-[#BFB095]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </label>
            <label>
              <span className="block text-[10px] text-[#BFB095] mb-1">BALANCE ($)</span>
              <input
                type="number"
                value={balance}
                min={100}
                onChange={(e) => setBalance(Math.max(100, Number(e.target.value)))}
                className="w-full bg-[#120E08] border border-[#4F330B] px-2 py-1 text-[#F2F2F2]"
              />
            </label>
            <label>
              <span className="block text-[10px] text-[#BFB095] mb-1">RISK %</span>
              <input
                type="number"
                step="0.25"
                min={0.1}
                max={20}
                value={riskPct}
                onChange={(e) => setRiskPct(Math.max(0.1, Number(e.target.value)))}
                className="w-full bg-[#120E08] border border-[#4F330B] px-2 py-1 text-[#FF9900]"
              />
            </label>
            <label>
              <span className="block text-[10px] text-[#FF433D] mb-1">STOP LOSS (PIPS)</span>
              <input
                type="number"
                min={1}
                max={500}
                value={slPips}
                onChange={(e) => setSlPips(Math.max(1, Number(e.target.value)))}
                className="w-full bg-[#240707] border border-[#7F1D1D] px-2 py-1 text-[#FCA5A5]"
              />
            </label>
            <label>
              <span className="block text-[10px] text-[#00D26A] mb-1">TARGET (R-MULT)</span>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={15}
                value={rewardR}
                onChange={(e) => setRewardR(Math.max(0.5, Number(e.target.value)))}
                className="w-full bg-[#062615] border border-[#007A3D] px-2 py-1 text-[#86EFAC]"
              />
            </label>
            <label>
              <span className="block text-[10px] text-[#38BDF8] mb-1">LEVERAGE</span>
              <select
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="w-full bg-[#071E29] border border-[#0284C7] px-2 py-1 text-[#7DD3FC]"
              >
                {[10, 20, 30, 50, 100, 200, 500].map((lv) => (
                  <option key={lv} value={lv}>
                    1:{lv}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col justify-end">
              <div className="text-[10px] text-[#BFB095] mb-1">LIVE SPOT</div>
              <div className="bg-[#120E08] border border-[#2E2313] px-2 py-1 text-[#FFD400] font-bold">
                {lotCalc.last.toFixed(lotCalc.decimals)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0F0B06] border border-[#261D10] p-2.5">
            <div>
              <div className="text-[10px] text-[#BFB095]">STANDARD LOTS</div>
              <div className="text-base font-bold text-[#FFD400]">{lotCalc.stdLots.toFixed(2)}</div>
              <div className="text-[10px] text-[#BFB095]">{lotCalc.units.toLocaleString()} units</div>
            </div>
            <div>
              <div className="text-[10px] text-[#BFB095]">MINI / MICRO</div>
              <div className="text-sm font-bold text-[#38BDF8]">
                {lotCalc.miniLots.toFixed(1)} / {Math.round(lotCalc.microLots)}
              </div>
              <div className="text-[10px] text-[#BFB095]">
                ${lotCalc.pipValuePerStdLot.toFixed(2)} / pip / std
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#FF433D]">RISK / SL</div>
              <div className="text-sm font-bold text-[#FF433D]">-${lotCalc.riskUsd.toFixed(2)}</div>
              <div className="text-[10px] text-[#FCA5A5]">
                SL {lotCalc.slPrice.toFixed(lotCalc.decimals)} ({slPips}p)
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#00D26A]">REWARD / TP</div>
              <div className="text-sm font-bold text-[#00D26A]">+${lotCalc.targetUsd.toFixed(2)}</div>
              <div className="text-[10px] text-[#4AF6C3]">
                TP {lotCalc.tpPrice.toFixed(lotCalc.decimals)} ({lotCalc.targetPips.toFixed(0)}p)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10.5px] text-[#BFB095]">
              NOTIONAL: <strong className="text-[#F2F2F2]">${Math.round(lotCalc.notionalUsd).toLocaleString()}</strong> ·{' '}
              REQ MARGIN (1:{leverage}):{' '}
              <strong className="text-[#FFD400]">${Math.round(lotCalc.marginRequired).toLocaleString()}</strong>
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSendFxOrder()}
              className="bb-keycap px-3.5 py-1.5 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3 h-3" />
              <span>{submitting ? 'SENDING...' : 'SEND PAPER FX BRACKET'}</span>
            </button>
          </div>
          {orderFeedback && (
            <div
              className={`px-2.5 py-1.5 border text-[11px] font-bold ${
                orderFeedback.ok
                  ? 'bg-[#062615] border-[#00D26A] text-[#6EE7B7]'
                  : 'bg-[#2B0B0B] border-[#FF433D] text-[#FCA5A5]'
              }`}
            >
              {orderFeedback.msg}
            </div>
          )}
        </div>

        {/* 8x8 Cross-Rate Matrix & Open-Source FX Stack */}
        <div className="xl:col-span-6 space-y-3">
          <div className="bg-[#080808] border border-[#261D10] p-3">
            <div className="flex items-center justify-between border-b border-[#261D10] pb-2 mb-2">
              <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider">
                G8 OFFICIAL CROSS-RATE MATRIX
              </h2>
              <span className="text-[10px] text-[#BFB095]">1 ROW = N COLUMN</span>
            </div>
            {overview ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[10.5px] border-collapse">
                  <thead>
                    <tr className="bg-[#0F0C07] text-[#FFD400]">
                      <th className="p-1.5 text-left">BASE</th>
                      {FX_CURRENCIES.map((c) => (
                        <th key={c} className="p-1.5 text-right">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {FX_CURRENCIES.map((rowCur, rIdx) => (
                      <tr key={rowCur} className="border-t border-[#16110A]">
                        <td className="p-1.5 font-bold text-[#FF9900]">{rowCur}</td>
                        {overview.crossMatrix[rIdx].map((val, cIdx) => (
                          <td
                            key={cIdx}
                            className={`p-1.5 text-right ${
                              rIdx === cIdx
                                ? 'bg-[#1D1508] text-[#FFD400] font-bold'
                                : 'text-[#E5E5E5]'
                            }`}
                          >
                            {rIdx === cIdx
                              ? '1.0000'
                              : FX_CURRENCIES[cIdx] === 'JPY'
                              ? val.toFixed(2)
                              : val.toFixed(4)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-[#BFB095]">Loading matrix...</div>
            )}
          </div>

          <div className="bg-[#0A0805] border border-[#261D10] p-3 text-[10.5px] space-y-1.5">
            <div className="text-[#38BDF8] font-bold">INTEGRATED FREE &amp; OPEN-SOURCE FX STACK</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#BFB095]">
              <a
                href="https://frankfurter.dev/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-2 py-1 bg-[#120E08] border border-[#2E2313] hover:border-[#38BDF8] text-[#E5E5E5]"
              >
                <span>Frankfurter API (ECB Open Data)</span>
                <ExternalLink className="w-3 h-3 text-[#38BDF8]" />
              </a>
              <a
                href="https://fred.stlouisfed.org/categories/94"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-2 py-1 bg-[#120E08] border border-[#2E2313] hover:border-[#38BDF8] text-[#E5E5E5]"
              >
                <span>FRED FX &amp; Central Bank Rates</span>
                <ExternalLink className="w-3 h-3 text-[#38BDF8]" />
              </a>
              <a
                href="https://developer.oanda.com/rest-live-v20/introduction/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-2 py-1 bg-[#120E08] border border-[#2E2313] hover:border-[#FF9900] text-[#E5E5E5]"
              >
                <span>OANDA v20 Practice API (Broker)</span>
                <ExternalLink className="w-3 h-3 text-[#FF9900]" />
              </a>
              <a
                href="https://www.bis.org/statistics/eer.htm"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-2 py-1 bg-[#120E08] border border-[#2E2313] hover:border-[#FF9900] text-[#E5E5E5]"
              >
                <span>BIS Effective Exchange Rates</span>
                <ExternalLink className="w-3 h-3 text-[#FF9900]" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
