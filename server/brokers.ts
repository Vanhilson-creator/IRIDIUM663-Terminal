import crypto from 'crypto';
import type {
  BrokerProvider,
  BrokerStatus,
  CashTransferRecord,
  JournalEntry,
  OHLCVBar,
  OrderRecord,
  PaperGuardrails,
  Position,
  QuoteTick,
} from '../src/types/quant';
import {
  fetchYahooHistoricalBars,
  generateHistoricalBars,
  LiveSimulatorFeed,
  UNIVERSE_ASSETS,
} from './marketData';

export interface PlaceOrderInput {
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  orderType: 'MARKET' | 'LIMIT' | 'STOP';
  limitPrice?: number;
  stopPrice?: number;
  algoId?: string;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  assetClass?: 'STK' | 'FUT' | 'OPT' | 'FX';
  conid?: number;
  liveConfirmed?: boolean;
}

export interface ConnectBrokerInput {
  provider: BrokerProvider;
  alpacaKey?: string;
  alpacaSecret?: string;
  alpacaEnv?: 'paper' | 'live';
  ibkrGatewayUrl?: string;
  ibkrAccountId?: string;
  rithmicSystem?: string;
  rithmicUser?: string;
  rithmicPassword?: string;
  rithmicGatewayUrl?: string;
  oandaToken?: string;
  oandaAccountId?: string;
  oandaEnv?: 'practice' | 'live';
  exnessServer?: string;
  exnessLogin?: string;
  exnessPassword?: string;
  exnessBridgeUrl?: string;
  avaPlatform?: string;
  avaLogin?: string;
  avaPassword?: string;
  avaBridgeUrl?: string;
}

interface ServerCredentials {
  alpacaKey: string;
  alpacaSecret: string;
  alpacaEnv: 'paper' | 'live';
  ibkrGatewayUrl: string;
  ibkrAccountId: string;
  rithmicSystem: string;
  rithmicUser: string;
  rithmicPassword: string;
  rithmicGatewayUrl: string;
  oandaToken: string;
  oandaAccountId: string;
  oandaEnv: 'practice' | 'live';
  exnessServer: string;
  exnessLogin: string;
  exnessPassword: string;
  exnessBridgeUrl: string;
  avaPlatform: string;
  avaLogin: string;
  avaPassword: string;
  avaBridgeUrl: string;
}

function maskKey(key?: string): string | undefined {
  if (!key || key.length < 6) return undefined;
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

// Strict SSRF check for IBKR Client Portal Gateway URL
/**
 * Blocks cloud-metadata / link-local targets, including IPv6 and IPv4-mapped forms
 * (e.g. [::ffff:a9fe:a9fe]) that a simple startsWith('169.254.') check would miss.
 */
function isRestrictedHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'metadata.google.internal' || host === 'metadata' || host === 'instance-data') return true;
  if (/^169\.254\./.test(host)) return true;
  if (/^(0+:)*:?ffff:(169\.254\.|a9fe:)/.test(host) || /^::ffff:(169\.254\.|a9fe:)/.test(host)) return true;
  if (/^fe[89ab][0-9a-f]?:/.test(host)) return true; // IPv6 link-local fe80::/10
  if (host === 'fd00:ec2::254') return true; // AWS IPv6 metadata
  return false;
}

export function validateIbkrGatewayUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'Gateway URL must use http:// or https://' };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, error: 'Gateway URL must not contain embedded credentials' };
    }
    if (isRestrictedHost(parsed.hostname)) {
      return { valid: false, error: 'Blocked restricted metadata address' };
    }
    const allowedPorts = new Set(['5000', '5001', '7496', '7497', '4001', '4002', '']);
    if (!allowedPorts.has(parsed.port)) {
      return {
        valid: false,
        error: 'Port must be a standard IBKR Client Portal / TWS port (5000, 5001, 7496, 7497, 4001, 4002)',
      };
    }
    return { valid: true, normalized: `${parsed.protocol}//${parsed.host}` };
  } catch {
    return { valid: false, error: 'Invalid IBKR Gateway URL format' };
  }
}

export function validateRithmicBridgeUrl(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  if (!rawUrl.trim()) return { valid: true, normalized: '' };
  try {
    const parsed = new URL(rawUrl.trim());
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(parsed.protocol)) {
      return { valid: false, error: 'Bridge URL must use http://, https://, ws://, or wss://' };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, error: 'Bridge URL must not contain embedded credentials' };
    }
    if (isRestrictedHost(parsed.hostname)) {
      return { valid: false, error: 'Blocked restricted metadata address' };
    }
    // The server talks to bridges with fetch(), which only supports http(s):
    // map ws:// -> http:// and wss:// -> https:// instead of failing later at runtime.
    if (parsed.protocol === 'ws:') parsed.protocol = 'http:';
    if (parsed.protocol === 'wss:') parsed.protocol = 'https:';
    return { valid: true, normalized: parsed.toString().replace(/\/$/, '') };
  } catch {
    return { valid: false, error: 'Invalid Rithmic bridge URL format' };
  }
}

export class BrokerManager {
  private activeProvider: BrokerProvider = 'SIMULATOR';
  private feed = new LiveSimulatorFeed();
  private creds: ServerCredentials = {
    alpacaKey: process.env.ALPACA_API_KEY ?? '',
    alpacaSecret: process.env.ALPACA_API_SECRET ?? '',
    alpacaEnv: process.env.ALPACA_ENV === 'live' ? 'live' : 'paper',
    ibkrGatewayUrl: process.env.IBKR_GATEWAY_URL ?? 'https://localhost:5000',
    ibkrAccountId: process.env.IBKR_ACCOUNT_ID ?? '',
    rithmicSystem: process.env.RITHMIC_SYSTEM ?? 'Rithmic Paper Trading',
    rithmicUser: process.env.RITHMIC_USER ?? '',
    rithmicPassword: process.env.RITHMIC_PASSWORD ?? '',
    rithmicGatewayUrl: process.env.RITHMIC_BRIDGE_URL ?? '',
    oandaToken: process.env.OANDA_API_KEY ?? '',
    oandaAccountId: process.env.OANDA_ACCOUNT_ID ?? '',
    oandaEnv: process.env.OANDA_ENV === 'live' ? 'live' : 'practice',
    exnessServer: process.env.EXNESS_SERVER ?? 'Exness-MT5Real',
    exnessLogin: process.env.EXNESS_LOGIN ?? '',
    exnessPassword: process.env.EXNESS_PASSWORD ?? '',
    exnessBridgeUrl: process.env.EXNESS_BRIDGE_URL ?? '',
    avaPlatform: process.env.AVA_FUTURES_PLATFORM ?? 'AvaFutures-MT5-Live',
    avaLogin: process.env.AVA_FUTURES_LOGIN ?? '',
    avaPassword: process.env.AVA_FUTURES_PASSWORD ?? '',
    avaBridgeUrl: process.env.AVA_FUTURES_BRIDGE_URL ?? '',
  };

  // Institutional Paper Brokerage Ledger
  private simCash = 250_000;
  private simNetDeposits = 250_000;
  private simDayStartEquity = 250_000;
  private simRealizedPnl = 0;
  private simCommissionsPaid = 0;
  private simPositions = new Map<string, { qty: number; avgEntryPrice: number; riskPerUnit?: number; setupTag?: string }>();
  private simOrders: OrderRecord[] = [];
  private simTransfers: CashTransferRecord[] = [];
  private simJournal: JournalEntry[] = [];
  private simGuardrails: PaperGuardrails = {
    enabled: true,
    maxDailyLossUsd: 3_500,
    maxTrailingDrawdownUsd: 6_000,
    autoFlattenOnBreach: true,
    highWaterMark: 250_000,
    lockedOut: false,
    lastCheckedAt: Date.now(),
  };
  private lastError: string | undefined;
  private rithmicIngestToken: string = (process.env.RITHMIC_INGEST_TOKEN ?? '').trim();
  private rithmicTicksReceived = 0;
  private rithmicLastTickAt = 0;

  constructor() {
    this.seedInitialPaperState(250_000);
    if (this.creds.alpacaKey && this.creds.alpacaSecret) {
      this.activeProvider = this.creds.alpacaEnv === 'live' ? 'ALPACA_LIVE' : 'ALPACA_PAPER';
    }
  }

  private getCurrentEtSessionTag(): JournalEntry['sessionTag'] {
    try {
      const hm = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/New_York',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date());
      const [hStr, mStr] = hm.split(':');
      const mins = Number(hStr) * 60 + Number(mStr);
      if (mins >= 9 * 60 + 30 && mins < 12 * 60) return 'NY_OPEN';
      if (mins >= 12 * 60 && mins <= 16 * 60) return 'NY_PM';
      if (mins >= 3 * 60 && mins < 9 * 60 + 30) return 'LONDON';
      return 'OVERNIGHT';
    } catch {
      return 'NY_OPEN';
    }
  }

  private getAssetMeta(symbol: string) {
    return UNIVERSE_ASSETS.find((a) => a.symbol === symbol.toUpperCase());
  }

  private seedInitialPaperState(initialFunding: number) {
    this.simPositions.clear();
    this.simOrders = [];
    this.simRealizedPnl = 0;
    this.simCommissionsPaid = 0;
    this.simNetDeposits = initialFunding;
    this.simDayStartEquity = initialFunding;

    // Seed clean initial institutional positions (2 MES futures + 100 SPY)
    const mesQ = this.feed.getQuote('MES')?.last ?? 6042.5;
    const spyQ = this.feed.getQuote('SPY')?.last ?? 594.2;
    const nvdaQ = this.feed.getQuote('NVDA')?.last ?? 138.4;

    const mesEntry = Number((mesQ - 4.25).toFixed(2));
    const spyEntry = Number((spyQ * 0.992).toFixed(2));
    const nvdaEntry = Number((nvdaQ * 0.985).toFixed(2));

    this.simPositions.set('MES', { qty: 2, avgEntryPrice: mesEntry });
    this.simPositions.set('SPY', { qty: 80, avgEntryPrice: spyEntry });
    this.simPositions.set('NVDA', { qty: 120, avgEntryPrice: nvdaEntry });

    const eqCost = 80 * spyEntry + 120 * nvdaEntry;
    this.simCommissionsPaid = 4.24;
    this.simCash = Number((initialFunding - eqCost - this.simCommissionsPaid).toFixed(2));

    this.simOrders = [
      {
        id: 'IR663-9001',
        symbol: 'MES',
        side: 'BUY',
        qty: 2,
        orderType: 'MARKET',
        status: 'FILLED',
        filledPrice: mesEntry,
        timestamp: Date.now() - 3_600_000 * 4,
        provider: 'SIMULATOR',
        algoId: 'CME-TREND-01',
      },
      {
        id: 'IR663-9002',
        symbol: 'SPY',
        side: 'BUY',
        qty: 80,
        orderType: 'LIMIT',
        limitPrice: spyEntry,
        status: 'FILLED',
        filledPrice: spyEntry,
        timestamp: Date.now() - 3_600_000 * 3,
        provider: 'SIMULATOR',
        algoId: 'CORE-ALPHA',
      },
      {
        id: 'IR663-9003',
        symbol: 'NVDA',
        side: 'BUY',
        qty: 120,
        orderType: 'MARKET',
        status: 'FILLED',
        filledPrice: nvdaEntry,
        timestamp: Date.now() - 3_600_000 * 2,
        provider: 'SIMULATOR',
        algoId: 'VOL-BREAKOUT',
      },
    ];

    this.simTransfers = [
      {
        id: 'XFER-INIT',
        type: 'DEPOSIT',
        amount: initialFunding,
        balanceAfter: initialFunding,
        note: 'Initial Institutional Paper Margin Funding',
        timestamp: Date.now() - 86400_000,
      },
    ];

    this.simGuardrails.highWaterMark = initialFunding;
    this.simGuardrails.lockedOut = false;
    this.simGuardrails.lockReason = undefined;

    this.simJournal = [
      {
        id: 'JRN-SEED-1',
        timestamp: Date.now() - 3_600_000 * 5,
        symbol: 'ES',
        side: 'LONG',
        qty: 1,
        entryPrice: Number(((this.feed.getQuote('ES')?.last ?? 6042.5) - 6.5).toFixed(2)),
        exitPrice: Number((this.feed.getQuote('ES')?.last ?? 6042.5).toFixed(2)),
        pnl: 325.0,
        rMultiple: 1.85,
        setupTag: 'NY-OPEN-ORB-15M',
        sessionTag: 'NY_OPEN',
        notes: 'Clean 15M opening range breakout retest above VWAP.',
        source: 'AUTO_EXEC',
      },
      {
        id: 'JRN-SEED-2',
        timestamp: Date.now() - 3_600_000 * 2.5,
        symbol: 'MNQ',
        side: 'SHORT',
        qty: 2,
        entryPrice: Number(((this.feed.getQuote('MNQ')?.last ?? 21485) + 18).toFixed(2)),
        exitPrice: Number(((this.feed.getQuote('MNQ')?.last ?? 21485) + 2).toFixed(2)),
        pnl: 64.0,
        rMultiple: 1.15,
        setupTag: 'OCO-SCALP-LADDER',
        sessionTag: 'NY_OPEN',
        notes: 'DOM limit fade at liquidity shelf with tight OCO stop.',
        source: 'AUTO_EXEC',
      },
    ];
  }

  private spawnOcoBrackets(entryOrder: OrderRecord, fillPx: number) {
    if (entryOrder.stopLossPrice === undefined && entryOrder.takeProfitPrice === undefined) return;
    const closeSide: 'BUY' | 'SELL' = entryOrder.side === 'BUY' ? 'SELL' : 'BUY';
    const ocoGroupId = entryOrder.ocoGroupId || `OCO-${Date.now().toString(36).toUpperCase()}`;
    entryOrder.ocoGroupId = ocoGroupId;
    entryOrder.bracketRole = 'ENTRY';

    if (entryOrder.stopLossPrice !== undefined) {
      const slOrder: OrderRecord = {
        id: `IR663-SL-${Math.floor(1000 + Math.random() * 8999)}`,
        symbol: entryOrder.symbol,
        side: closeSide,
        qty: entryOrder.qty,
        orderType: 'STOP',
        stopPrice: Number(entryOrder.stopLossPrice.toFixed(2)),
        status: 'WORKING',
        timestamp: Date.now(),
        provider: 'SIMULATOR',
        algoId: entryOrder.algoId || 'OCO-BRACKET',
        ocoGroupId,
        bracketRole: 'STOP_LOSS',
      };
      this.simOrders.unshift(slOrder);
    }

    if (entryOrder.takeProfitPrice !== undefined) {
      const tpOrder: OrderRecord = {
        id: `IR663-TP-${Math.floor(1000 + Math.random() * 8999)}`,
        symbol: entryOrder.symbol,
        side: closeSide,
        qty: entryOrder.qty,
        orderType: 'LIMIT',
        limitPrice: Number(entryOrder.takeProfitPrice.toFixed(2)),
        status: 'WORKING',
        timestamp: Date.now(),
        provider: 'SIMULATOR',
        algoId: entryOrder.algoId || 'OCO-BRACKET',
        ocoGroupId,
        bracketRole: 'TAKE_PROFIT',
      };
      this.simOrders.unshift(tpOrder);
    }

    // Track risk distance on position for journal R-multiple math
    const pos = this.simPositions.get(entryOrder.symbol);
    if (pos && entryOrder.stopLossPrice !== undefined) {
      pos.riskPerUnit = Math.abs(fillPx - entryOrder.stopLossPrice);
      pos.setupTag = entryOrder.algoId || 'OCO-BRACKET';
    }
  }

  private cancelOcoSiblings(ocoGroupId: string | undefined, filledOrderId: string) {
    if (!ocoGroupId) return;
    for (const o of this.simOrders) {
      if (o.ocoGroupId === ocoGroupId && o.id !== filledOrderId && o.status === 'WORKING') {
        o.status = 'CANCELLED';
      }
    }
  }

  private applySimulatorFill(
    symbol: string,
    side: 'BUY' | 'SELL',
    qty: number,
    execPrice: number,
    setupTag?: string
  ) {
    const asset = this.getAssetMeta(symbol);
    const fSpec = asset?.futuresSpec;
    const signedQty = side === 'BUY' ? qty : -qty;
    const existing = this.simPositions.get(symbol) ?? { qty: 0, avgEntryPrice: 0 };

    const commission = fSpec ? fSpec.commissionPerSide * qty : Math.max(0.5, qty * 0.005);
    this.simCommissionsPaid = Number((this.simCommissionsPaid + commission).toFixed(2));
    this.simCash = Number((this.simCash - commission).toFixed(2));

    if (fSpec) {
      if (existing.qty === 0 || Math.sign(existing.qty) === Math.sign(signedQty)) {
        const totalQty = existing.qty + signedQty;
        const wAvg =
          (Math.abs(existing.qty) * existing.avgEntryPrice + qty * execPrice) /
          Math.abs(totalQty);
        this.simPositions.set(symbol, {
          qty: totalQty,
          avgEntryPrice: Number(wAvg.toFixed(2)),
          riskPerUnit: existing.riskPerUnit,
          setupTag: setupTag || existing.setupTag,
        });
      } else {
        const closedQty = Math.min(Math.abs(existing.qty), qty);
        const dir = existing.qty > 0 ? 1 : -1;
        const rawRealized =
          dir * (execPrice - existing.avgEntryPrice) * fSpec.pointValue * closedQty;
        const netRealized = rawRealized - commission * 2;
        this.simRealizedPnl = Number((this.simRealizedPnl + rawRealized).toFixed(2));
        this.simCash = Number((this.simCash + rawRealized).toFixed(2));

        // Auto-record closed futures leg in Execution Journal
        const riskUsd =
          existing.riskPerUnit && existing.riskPerUnit > 0
            ? existing.riskPerUnit * fSpec.pointValue * closedQty
            : fSpec.initialMargin * 0.12 * closedQty;
        this.simJournal.unshift({
          id: `JRN-${Date.now().toString(36).toUpperCase()}`,
          timestamp: Date.now(),
          symbol,
          side: existing.qty > 0 ? 'LONG' : 'SHORT',
          qty: closedQty,
          entryPrice: existing.avgEntryPrice,
          exitPrice: execPrice,
          pnl: Number(netRealized.toFixed(2)),
          rMultiple: Number((netRealized / Math.max(10, riskUsd)).toFixed(2)),
          setupTag: setupTag || existing.setupTag || 'PAPER-FUTURES',
          sessionTag: this.getCurrentEtSessionTag(),
          notes: `Auto-logged ${closedQty} ${symbol} fill (${dir > 0 ? 'Long' : 'Short'} exit @ ${execPrice.toFixed(2)})`,
          source: 'AUTO_EXEC',
        });
        if (this.simJournal.length > 100) this.simJournal.pop();

        const netQty = existing.qty + signedQty;
        if (netQty === 0) {
          this.simPositions.delete(symbol);
        } else if (Math.sign(netQty) === Math.sign(existing.qty)) {
          this.simPositions.set(symbol, {
            qty: netQty,
            avgEntryPrice: existing.avgEntryPrice,
            riskPerUnit: existing.riskPerUnit,
            setupTag: existing.setupTag,
          });
        } else {
          this.simPositions.set(symbol, {
            qty: netQty,
            avgEntryPrice: execPrice,
            setupTag,
          });
        }
      }
    } else {
      if (existing.qty === 0 || Math.sign(existing.qty) === Math.sign(signedQty)) {
        const newQty = existing.qty + signedQty;
        const totalCost =
          Math.abs(existing.qty) * existing.avgEntryPrice + qty * execPrice;
        this.simPositions.set(symbol, {
          qty: newQty,
          avgEntryPrice: Number((totalCost / Math.abs(newQty)).toFixed(2)),
          riskPerUnit: existing.riskPerUnit,
          setupTag: setupTag || existing.setupTag,
        });
      } else {
        const closedQty = Math.min(Math.abs(existing.qty), qty);
        const dir = existing.qty > 0 ? 1 : -1;
        const rawRealized = dir * (execPrice - existing.avgEntryPrice) * closedQty;
        const netRealized = rawRealized - commission * 2;
        this.simRealizedPnl = Number((this.simRealizedPnl + rawRealized).toFixed(2));

        const riskUsd =
          existing.riskPerUnit && existing.riskPerUnit > 0
            ? existing.riskPerUnit * closedQty
            : existing.avgEntryPrice * closedQty * 0.02;
        this.simJournal.unshift({
          id: `JRN-${Date.now().toString(36).toUpperCase()}`,
          timestamp: Date.now(),
          symbol,
          side: existing.qty > 0 ? 'LONG' : 'SHORT',
          qty: closedQty,
          entryPrice: existing.avgEntryPrice,
          exitPrice: execPrice,
          pnl: Number(netRealized.toFixed(2)),
          rMultiple: Number((netRealized / Math.max(5, riskUsd)).toFixed(2)),
          setupTag: setupTag || existing.setupTag || 'PAPER-SPOT',
          sessionTag: this.getCurrentEtSessionTag(),
          notes: `Auto-logged ${closedQty} ${symbol} exit @ ${execPrice.toFixed(2)}`,
          source: 'AUTO_EXEC',
        });
        if (this.simJournal.length > 100) this.simJournal.pop();

        const newQty = existing.qty + signedQty;
        if (newQty === 0) {
          this.simPositions.delete(symbol);
        } else if (Math.sign(newQty) === Math.sign(existing.qty)) {
          this.simPositions.set(symbol, {
            qty: newQty,
            avgEntryPrice: existing.avgEntryPrice,
            riskPerUnit: existing.riskPerUnit,
            setupTag: existing.setupTag,
          });
        } else {
          this.simPositions.set(symbol, {
            qty: newQty,
            avgEntryPrice: execPrice,
            setupTag,
          });
        }
      }
      this.simCash = Number((this.simCash - signedQty * execPrice).toFixed(2));
    }
  }

  private computeSimEquitySync(): number {
    let spotMktValue = 0;
    let futuresUnrealized = 0;
    for (const [symbol, pos] of this.simPositions.entries()) {
      if (pos.qty === 0) continue;
      const asset = this.getAssetMeta(symbol);
      const tick = this.feed.getQuote(symbol);
      const curPx = tick?.last ?? pos.avgEntryPrice;
      if (asset?.futuresSpec) {
        futuresUnrealized += (curPx - pos.avgEntryPrice) * pos.qty * asset.futuresSpec.pointValue;
      } else {
        spotMktValue += pos.qty * curPx;
      }
    }
    return Number((this.simCash + spotMktValue + futuresUnrealized).toFixed(2));
  }

  /** True when orders go to an external broker account rather than the built-in paper engine. */
  private isRealBrokerActive(): boolean {
    return (
      this.activeProvider === 'ALPACA_PAPER' ||
      this.activeProvider === 'ALPACA_LIVE' ||
      this.activeProvider === 'IBKR_GATEWAY' ||
      this.activeProvider === 'OANDA_PRACTICE' ||
      this.activeProvider === 'OANDA_LIVE' ||
      this.activeProvider === 'EXNESS_MT5' ||
      this.activeProvider === 'AVA_FUTURES'
    );
  }

  private evaluatePaperGuardrails() {
    this.simGuardrails.lastCheckedAt = Date.now();
    // These guardrails track SIMULATED equity. Never let a simulator breach auto-flatten
    // (or lock out) a real broker account that happens to be connected.
    if (this.isRealBrokerActive()) return;
    if (!this.simGuardrails.enabled || this.simGuardrails.lockedOut) return;

    const eq = this.computeSimEquitySync();
    if (eq > this.simGuardrails.highWaterMark) {
      this.simGuardrails.highWaterMark = eq;
    }

    const dayPnl = eq - this.simDayStartEquity;
    const trailingDd = this.simGuardrails.highWaterMark - eq;

    let breachReason: string | undefined;
    if (this.simGuardrails.maxDailyLossUsd > 0 && dayPnl <= -this.simGuardrails.maxDailyLossUsd) {
      breachReason = `Daily Loss Limit breached ($${dayPnl.toFixed(0)} <= -$${this.simGuardrails.maxDailyLossUsd.toLocaleString()})`;
    } else if (
      this.simGuardrails.maxTrailingDrawdownUsd > 0 &&
      trailingDd >= this.simGuardrails.maxTrailingDrawdownUsd
    ) {
      breachReason = `Trailing Drawdown Limit breached (-$${trailingDd.toFixed(0)} from HWM $${this.simGuardrails.highWaterMark.toFixed(0)})`;
    }

    if (breachReason) {
      this.simGuardrails.lockedOut = true;
      this.simGuardrails.lockReason = breachReason;
      if (this.simGuardrails.autoFlattenOnBreach) {
        this.flattenAllPositions().catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          this.lastError = `Auto-flatten failed: ${msg}`;
          console.error('[guardrails] auto-flatten failed:', msg);
        });
      }
    }
  }

  private processWorkingOrders() {
    for (const order of this.simOrders) {
      if (order.status !== 'WORKING') continue;
      const q = this.feed.getQuote(order.symbol);
      if (!q) continue;

      if (order.orderType === 'LIMIT' && order.limitPrice !== undefined) {
        const canFill =
          (order.side === 'BUY' && q.ask <= order.limitPrice) ||
          (order.side === 'SELL' && q.bid >= order.limitPrice);
        if (canFill) {
          const fillPx = order.limitPrice;
          this.applySimulatorFill(order.symbol, order.side, order.qty, fillPx, order.algoId);
          order.status = 'FILLED';
          order.filledPrice = fillPx;
          order.timestamp = Date.now();
          if (order.bracketRole === 'TAKE_PROFIT' || order.bracketRole === 'STOP_LOSS') {
            this.cancelOcoSiblings(order.ocoGroupId, order.id);
          } else {
            this.spawnOcoBrackets(order, fillPx);
          }
        }
      } else if (order.orderType === 'STOP' && order.stopPrice !== undefined) {
        const triggered =
          (order.side === 'BUY' && q.last >= order.stopPrice) ||
          (order.side === 'SELL' && q.last <= order.stopPrice);
        if (triggered) {
          const fillPx = order.side === 'BUY' ? q.ask : q.bid;
          this.applySimulatorFill(order.symbol, order.side, order.qty, fillPx, order.algoId);
          order.status = 'FILLED';
          order.filledPrice = Number(fillPx.toFixed(2));
          order.timestamp = Date.now();
          if (order.bracketRole === 'TAKE_PROFIT' || order.bracketRole === 'STOP_LOSS') {
            this.cancelOcoSiblings(order.ocoGroupId, order.id);
          } else {
            this.spawnOcoBrackets(order, fillPx);
          }
        }
      }
    }
  }

  public stepSimulatorTicks(): QuoteTick[] {
    const ticks = this.feed.stepAll();
    this.processWorkingOrders();
    this.evaluatePaperGuardrails();
    return ticks;
  }

  public getSimulatorQuotes(): QuoteTick[] {
    return this.feed.getQuotes();
  }

  public rotateRithmicIngestToken(): string {
    const token = crypto.randomBytes(24).toString('hex');
    this.rithmicIngestToken = token;
    return token;
  }

  public verifyRithmicIngestToken(authHeader?: string): boolean {
    if (!this.rithmicIngestToken) return false;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const provided = authHeader.slice(7).trim();
    if (!provided) return false;
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(this.rithmicIngestToken, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  public ingestRithmicTicks(
    ticks: {
      symbol: string;
      last: number;
      bid?: number;
      ask?: number;
      bidSize?: number;
      askSize?: number;
      volume?: number;
      vwap?: number;
    }[]
  ): QuoteTick[] {
    const accepted: QuoteTick[] = [];
    for (const t of ticks.slice(0, 50)) {
      const updated = this.feed.applyExternalQuote(t);
      if (updated) accepted.push(updated);
    }
    if (accepted.length > 0) {
      this.rithmicTicksReceived += accepted.length;
      this.rithmicLastTickAt = Date.now();
      this.processWorkingOrders();
      this.evaluatePaperGuardrails();
    }
    return accepted;
  }

  public getGuardrails(): PaperGuardrails {
    return { ...this.simGuardrails };
  }

  public updateGuardrails(patch: {
    enabled?: boolean;
    maxDailyLossUsd?: number;
    maxTrailingDrawdownUsd?: number;
    autoFlattenOnBreach?: boolean;
    unlock?: boolean;
  }): PaperGuardrails {
    if (typeof patch.enabled === 'boolean') this.simGuardrails.enabled = patch.enabled;
    if (typeof patch.maxDailyLossUsd === 'number' && Number.isFinite(patch.maxDailyLossUsd)) {
      this.simGuardrails.maxDailyLossUsd = Math.max(0, patch.maxDailyLossUsd);
    }
    if (typeof patch.maxTrailingDrawdownUsd === 'number' && Number.isFinite(patch.maxTrailingDrawdownUsd)) {
      this.simGuardrails.maxTrailingDrawdownUsd = Math.max(0, patch.maxTrailingDrawdownUsd);
    }
    if (typeof patch.autoFlattenOnBreach === 'boolean') {
      this.simGuardrails.autoFlattenOnBreach = patch.autoFlattenOnBreach;
    }
    if (patch.unlock) {
      const eq = this.computeSimEquitySync();
      this.simGuardrails.lockedOut = false;
      this.simGuardrails.lockReason = undefined;
      this.simGuardrails.highWaterMark = eq;
      this.simDayStartEquity = eq;
    }
    this.simGuardrails.lastCheckedAt = Date.now();
    return this.getGuardrails();
  }

  public getJournal(): JournalEntry[] {
    return [...this.simJournal];
  }

  public upsertJournalEntry(entry: {
    id?: string;
    symbol?: string;
    side?: 'LONG' | 'SHORT';
    qty?: number;
    entryPrice?: number;
    exitPrice?: number;
    pnl?: number;
    rMultiple?: number;
    setupTag?: string;
    sessionTag?: JournalEntry['sessionTag'];
    notes?: string;
  }): JournalEntry[] {
    if (entry.id) {
      const found = this.simJournal.find((j) => j.id === entry.id);
      if (found) {
        if (entry.setupTag !== undefined) found.setupTag = entry.setupTag.slice(0, 40);
        if (entry.notes !== undefined) found.notes = entry.notes.slice(0, 240);
        if (entry.sessionTag !== undefined) found.sessionTag = entry.sessionTag;
        return this.getJournal();
      }
    }

    const sym = (entry.symbol || 'ES').toUpperCase();
    const asset = this.getAssetMeta(sym);
    const mult = asset?.futuresSpec?.pointValue ?? 1;
    const qty = Math.max(1, entry.qty ?? 1);
    const entryPx = entry.entryPrice ?? this.feed.getQuote(sym)?.last ?? 100;
    const exitPx = entry.exitPrice ?? entryPx;
    const side = entry.side === 'SHORT' ? 'SHORT' : 'LONG';
    const computedPnl =
      entry.pnl !== undefined
        ? entry.pnl
        : Number(((side === 'LONG' ? exitPx - entryPx : entryPx - exitPx) * qty * mult).toFixed(2));

    this.simJournal.unshift({
      id: `JRN-${Date.now().toString(36).toUpperCase()}`,
      timestamp: Date.now(),
      symbol: sym,
      side,
      qty,
      entryPrice: entryPx,
      exitPrice: exitPx,
      pnl: computedPnl,
      rMultiple: entry.rMultiple ?? Number((computedPnl / 250).toFixed(2)),
      setupTag: (entry.setupTag || 'MANUAL-REVIEW').slice(0, 40),
      sessionTag: entry.sessionTag || this.getCurrentEtSessionTag(),
      notes: (entry.notes || '').slice(0, 240),
      source: 'MANUAL',
    });
    if (this.simJournal.length > 100) this.simJournal.pop();
    return this.getJournal();
  }

  // Paper Brokerage Funding / Reset Actions
  public managePaperFunds(
    action: 'DEPOSIT' | 'WITHDRAWAL' | 'RESET',
    amount: number,
    note?: string
  ): { transfers: CashTransferRecord[]; statusPromise: Promise<BrokerStatus> } {
    const cleanAmt = Number(amount.toFixed(2));
    if (action === 'RESET') {
      const target = Math.max(1000, cleanAmt || 100_000);
      this.seedInitialPaperState(target);
      this.simPositions.clear();
      this.simOrders = [];
      this.simCash = target;
      this.simNetDeposits = target;
      this.simDayStartEquity = target;
      this.simCommissionsPaid = 0;
      this.simTransfers = [
        {
          id: `XFER-${Date.now().toString(36).toUpperCase()}`,
          type: 'RESET',
          amount: target,
          balanceAfter: target,
          note: note || `Paper account reset to $${target.toLocaleString()}`,
          timestamp: Date.now(),
        },
      ];
    } else if (action === 'DEPOSIT') {
      if (cleanAmt <= 0) throw new Error('Deposit amount must be positive');
      this.simCash = Number((this.simCash + cleanAmt).toFixed(2));
      this.simNetDeposits = Number((this.simNetDeposits + cleanAmt).toFixed(2));
      this.simDayStartEquity = Number((this.simDayStartEquity + cleanAmt).toFixed(2));
      this.simTransfers.unshift({
        id: `XFER-${Date.now().toString(36).toUpperCase()}`,
        type: 'DEPOSIT',
        amount: cleanAmt,
        balanceAfter: this.simCash,
        note: note || 'Simulated ACH Capital Deposit',
        timestamp: Date.now(),
      });
    } else if (action === 'WITHDRAWAL') {
      if (cleanAmt <= 0) throw new Error('Withdrawal amount must be positive');
      if (cleanAmt > this.simCash) {
        throw new Error('Insufficient free cash for withdrawal (close positions first)');
      }
      this.simCash = Number((this.simCash - cleanAmt).toFixed(2));
      this.simNetDeposits = Number((this.simNetDeposits - cleanAmt).toFixed(2));
      this.simDayStartEquity = Number((this.simDayStartEquity - cleanAmt).toFixed(2));
      this.simTransfers.unshift({
        id: `XFER-${Date.now().toString(36).toUpperCase()}`,
        type: 'WITHDRAWAL',
        amount: -cleanAmt,
        balanceAfter: this.simCash,
        note: note || 'Simulated Wire Withdrawal',
        timestamp: Date.now(),
      });
    }

    return {
      transfers: [...this.simTransfers],
      statusPromise: this.getStatus(),
    };
  }

  public getPaperTransfers(): CashTransferRecord[] {
    return [...this.simTransfers];
  }

  private getBridgeHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.rithmicIngestToken) {
      headers.Authorization = `Bearer ${this.rithmicIngestToken}`;
    }
    return headers;
  }

  private isOandaProvider(p: BrokerProvider = this.activeProvider): boolean {
    return p === 'OANDA_PRACTICE' || p === 'OANDA_LIVE';
  }

  private getOandaHost(p: BrokerProvider = this.activeProvider): string {
    return p === 'OANDA_LIVE'
      ? BrokerManager.OANDA_LIVE_HOST
      : BrokerManager.OANDA_PRACTICE_HOST;
  }

  public async cancelOrder(orderId: string): Promise<OrderRecord> {
    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      const resp = await fetch(
        `${this.getAlpacaBaseUrl()}/v2/orders/${encodeURIComponent(orderId)}`,
        {
          method: 'DELETE',
          headers: this.getAlpacaHeaders(),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok && resp.status !== 204) {
        throw new Error(`Alpaca cancel failed (HTTP ${resp.status})`);
      }
      return {
        id: orderId,
        symbol: '',
        side: 'BUY',
        qty: 0,
        orderType: 'MARKET',
        status: 'CANCELLED',
        timestamp: Date.now(),
        provider: this.activeProvider,
      };
    }

    if (this.isOandaProvider()) {
      const resp = await fetch(
        `${this.getOandaHost()}/v3/accounts/${encodeURIComponent(this.creds.oandaAccountId)}/orders/${encodeURIComponent(orderId)}/cancel`,
        {
          method: 'PUT',
          headers: this.getOandaHeaders(),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok) throw new Error(`OANDA cancel failed (HTTP ${resp.status})`);
      return {
        id: orderId,
        symbol: '',
        side: 'BUY',
        qty: 0,
        orderType: 'MARKET',
        status: 'CANCELLED',
        timestamp: Date.now(),
        provider: this.activeProvider,
      };
    }

    if (this.activeProvider === 'IBKR_GATEWAY' && this.creds.ibkrAccountId) {
      const resp = await fetch(
        `${this.creds.ibkrGatewayUrl}/v1/api/iserver/account/${encodeURIComponent(this.creds.ibkrAccountId)}/order/${encodeURIComponent(orderId)}`,
        {
          method: 'DELETE',
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok) throw new Error(`IBKR cancel failed (HTTP ${resp.status})`);
      return {
        id: orderId,
        symbol: '',
        side: 'BUY',
        qty: 0,
        orderType: 'MARKET',
        status: 'CANCELLED',
        timestamp: Date.now(),
        provider: 'IBKR_GATEWAY',
      };
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const base =
        this.activeProvider === 'EXNESS_MT5'
          ? this.creds.exnessBridgeUrl
          : this.creds.avaBridgeUrl;
      if (!base) throw new Error('Companion MT5 bridge URL is not configured.');
      const resp = await fetch(`${base}/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST',
        headers: this.getBridgeHeaders(),
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) throw new Error(`${this.activeProvider} cancel failed (HTTP ${resp.status})`);
      return {
        id: orderId,
        symbol: '',
        side: 'BUY',
        qty: 0,
        orderType: 'MARKET',
        status: 'CANCELLED',
        timestamp: Date.now(),
        provider: this.activeProvider,
      };
    }

    const found = this.simOrders.find((o) => o.id === orderId);
    if (!found) throw new Error('Order not found');
    if (found.status !== 'WORKING') {
      throw new Error(`Cannot cancel order in status ${found.status}`);
    }
    found.status = 'CANCELLED';
    return found;
  }

  public modifyOrderPrice(
    orderId: string,
    patch: { stopPrice?: number; limitPrice?: number }
  ): OrderRecord {
    const found = this.simOrders.find((o) => o.id === orderId);
    if (!found) throw new Error('Order not found');
    if (found.status !== 'WORKING') {
      throw new Error(`Cannot modify order in status ${found.status}`);
    }
    if (patch.stopPrice !== undefined && Number.isFinite(patch.stopPrice) && patch.stopPrice > 0) {
      found.stopPrice = Number(patch.stopPrice.toFixed(4));
    }
    if (patch.limitPrice !== undefined && Number.isFinite(patch.limitPrice) && patch.limitPrice > 0) {
      found.limitPrice = Number(patch.limitPrice.toFixed(4));
    }
    return found;
  }

  public async cancelAllWorkingOrders(): Promise<number> {
    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      const resp = await fetch(`${this.getAlpacaBaseUrl()}/v2/orders`, {
        method: 'DELETE',
        headers: this.getAlpacaHeaders(),
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) throw new Error(`Alpaca cancel-all failed (HTTP ${resp.status})`);
      const rows = (await resp.json().catch(() => [])) as unknown[];
      return Array.isArray(rows) ? rows.length : 0;
    }

    if (
      this.isOandaProvider() ||
      this.activeProvider === 'IBKR_GATEWAY' ||
      this.activeProvider === 'EXNESS_MT5' ||
      this.activeProvider === 'AVA_FUTURES'
    ) {
      const orders = await this.getOrders();
      let cancelled = 0;
      for (const ord of orders) {
        if (ord.status === 'WORKING') {
          await this.cancelOrder(ord.id).catch(() => {});
          cancelled += 1;
        }
      }
      return cancelled;
    }

    let count = 0;
    for (const ord of this.simOrders) {
      if (ord.status === 'WORKING') {
        ord.status = 'CANCELLED';
        count += 1;
      }
    }
    return count;
  }

  public async closePosition(symbol: string): Promise<OrderRecord> {
    const upper = symbol.toUpperCase();

    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      const resp = await fetch(
        `${this.getAlpacaBaseUrl()}/v2/positions/${encodeURIComponent(upper)}`,
        {
          method: 'DELETE',
          headers: this.getAlpacaHeaders(),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok) throw new Error(`Alpaca close failed (HTTP ${resp.status})`);
      return {
        id: `ALP-CLS-${Date.now()}`,
        symbol: upper,
        side: 'SELL',
        qty: 0,
        orderType: 'MARKET',
        status: 'FILLED',
        timestamp: Date.now(),
        provider: this.activeProvider,
        algoId: 'MANUAL-CLOSE',
      };
    }

    if (this.isOandaProvider()) {
      const instrument = BrokerManager.OANDA_INSTRUMENT_MAP[upper];
      if (!instrument) throw new Error(`Unsupported OANDA instrument: ${upper}`);
      const resp = await fetch(
        `${this.getOandaHost()}/v3/accounts/${encodeURIComponent(this.creds.oandaAccountId)}/positions/${encodeURIComponent(instrument)}/close`,
        {
          method: 'PUT',
          headers: this.getOandaHeaders(),
          body: JSON.stringify({ longUnits: 'ALL', shortUnits: 'ALL' }),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok) throw new Error(`OANDA close failed (HTTP ${resp.status})`);
      return {
        id: `OANDA-CLS-${Date.now()}`,
        symbol: upper,
        side: 'SELL',
        qty: 0,
        orderType: 'MARKET',
        status: 'FILLED',
        timestamp: Date.now(),
        provider: this.activeProvider,
        algoId: 'MANUAL-CLOSE',
      };
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const base =
        this.activeProvider === 'EXNESS_MT5'
          ? this.creds.exnessBridgeUrl
          : this.creds.avaBridgeUrl;
      if (!base) throw new Error('Companion MT5 bridge URL is not configured.');
      const resp = await fetch(`${base}/positions/close`, {
        method: 'POST',
        headers: this.getBridgeHeaders(),
        body: JSON.stringify({ symbol: upper }),
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) throw new Error(`${this.activeProvider} close failed (HTTP ${resp.status})`);
      return {
        id: `MT5-CLS-${Date.now()}`,
        symbol: upper,
        side: 'SELL',
        qty: 0,
        orderType: 'MARKET',
        status: 'FILLED',
        timestamp: Date.now(),
        provider: this.activeProvider,
        algoId: 'MANUAL-CLOSE',
      };
    }

    if (this.activeProvider === 'IBKR_GATEWAY') {
      const positions = await this.getPositions();
      const pos = positions.find((p) => p.symbol.toUpperCase().includes(upper));
      if (!pos || pos.qty === 0) {
        throw new Error(`No open IBKR position matching ${upper}`);
      }
      return this.placeOrder(
        {
          symbol: upper,
          side: pos.side === 'LONG' ? 'SELL' : 'BUY',
          qty: pos.qty,
          orderType: 'MARKET',
          algoId: 'MANUAL-CLOSE',
        },
        { internalClose: true }
      );
    }

    const pos = this.simPositions.get(upper);
    if (!pos || pos.qty === 0) {
      throw new Error(`No open paper position for ${upper}`);
    }
    return this.placeOrder(
      {
        symbol: upper,
        side: pos.qty > 0 ? 'SELL' : 'BUY',
        qty: Math.abs(pos.qty),
        orderType: 'MARKET',
        algoId: 'MANUAL-CLOSE',
      },
      { internalClose: true }
    );
  }

  public async flattenAllPositions(): Promise<OrderRecord[]> {
    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      const flatResp = await fetch(`${this.getAlpacaBaseUrl()}/v2/positions?cancel_orders=true`, {
        method: 'DELETE',
        headers: this.getAlpacaHeaders(),
        signal: AbortSignal.timeout(8000),
      });
      if (!flatResp.ok) throw new Error(`Alpaca flatten failed (HTTP ${flatResp.status})`);
      return [];
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const base =
        this.activeProvider === 'EXNESS_MT5'
          ? this.creds.exnessBridgeUrl
          : this.creds.avaBridgeUrl;
      if (!base) throw new Error('Companion MT5 bridge URL is not configured.');
      const flatResp = await fetch(`${base}/positions/flatten`, {
        method: 'POST',
        headers: this.getBridgeHeaders(),
        signal: AbortSignal.timeout(8000),
      });
      if (!flatResp.ok) throw new Error(`${this.activeProvider} flatten failed (HTTP ${flatResp.status})`);
      return [];
    }

    if (this.isOandaProvider() || this.activeProvider === 'IBKR_GATEWAY') {
      const positions = await this.getPositions();
      const closed: OrderRecord[] = [];
      const failed: string[] = [];
      for (const p of positions) {
        const ord = await this.closePosition(p.symbol).catch(() => null);
        if (ord) closed.push(ord);
        else failed.push(p.symbol);
      }
      const cancelOk = await this.cancelAllWorkingOrders().then(() => true).catch(() => false);
      if (failed.length > 0 || !cancelOk) {
        throw new Error(
          `Flatten incomplete. Could not close: ${failed.join(', ') || 'none'}${cancelOk ? '' : '; could not cancel all working orders'}. Check your broker platform immediately.`
        );
      }
      return closed;
    }

    const closed: OrderRecord[] = [];
    for (const sym of Array.from(this.simPositions.keys())) {
      const ord = await this.closePosition(sym);
      closed.push(ord);
    }
    for (const ord of this.simOrders) {
      if (ord.status === 'WORKING') ord.status = 'CANCELLED';
    }
    return closed;
  }

  private getAlpacaBaseUrl(): string {
    return this.creds.alpacaEnv === 'live'
      ? 'https://api.alpaca.markets'
      : 'https://paper-api.alpaca.markets';
  }

  private getAlpacaHeaders(): Record<string, string> {
    return {
      'APCA-API-KEY-ID': this.creds.alpacaKey,
      'APCA-API-SECRET-KEY': this.creds.alpacaSecret,
      'Content-Type': 'application/json',
    };
  }

  private static readonly OANDA_PRACTICE_HOST = 'https://api-fxpractice.oanda.com';
  private static readonly OANDA_LIVE_HOST = 'https://api-fxtrade.oanda.com';
  private static readonly OANDA_INSTRUMENT_MAP: Record<string, string> = {
    EURUSD: 'EUR_USD',
    GBPUSD: 'GBP_USD',
    USDJPY: 'USD_JPY',
    USDCHF: 'USD_CHF',
    AUDUSD: 'AUD_USD',
    USDCAD: 'USD_CAD',
    NZDUSD: 'NZD_USD',
    EURGBP: 'EUR_GBP',
    EURJPY: 'EUR_JPY',
    GBPJPY: 'GBP_JPY',
  };

  private getOandaHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.creds.oandaToken}`,
      'Content-Type': 'application/json',
    };
  }

  public async connect(input: ConnectBrokerInput): Promise<BrokerStatus> {
    this.lastError = undefined;

    if (input.provider === 'SIMULATOR') {
      this.activeProvider = 'SIMULATOR';
      return this.getStatus();
    }

    if (input.provider === 'ALPACA_PAPER' || input.provider === 'ALPACA_LIVE') {
      const key = (input.alpacaKey ?? '').trim() || this.creds.alpacaKey;
      const secret = (input.alpacaSecret ?? '').trim() || this.creds.alpacaSecret;
      if (!key || !secret) {
        throw new Error('Alpaca API Key ID and Secret Key are required.');
      }
      this.creds.alpacaKey = key;
      this.creds.alpacaSecret = secret;
      this.creds.alpacaEnv = input.provider === 'ALPACA_LIVE' ? 'live' : 'paper';

      const start = Date.now();
      const resp = await fetch(`${this.getAlpacaBaseUrl()}/v2/account`, {
        headers: this.getAlpacaHeaders(),
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => resp.statusText);
        throw new Error(`Alpaca authentication failed (${resp.status}): ${errText.slice(0, 140)}`);
      }
      const acct = (await resp.json()) as Record<string, string>;
      this.activeProvider = input.provider;
      const equity = Number(acct.equity ?? 0);
      const lastEquity = Number(acct.last_equity ?? equity);
      const dayPnl = equity - lastEquity;
      return {
        activeProvider: this.activeProvider,
        connected: true,
        mode: this.creds.alpacaEnv === 'live' ? 'LIVE' : 'PAPER',
        accountId: acct.account_number || acct.id || 'ALPACA-ACCT',
        equity,
        cash: Number(acct.cash ?? 0),
        buyingPower: Number(acct.buying_power ?? 0),
        dayPnl,
        dayPnlPct: lastEquity > 0 ? (dayPnl / lastEquity) * 100 : 0,
        maskedKey: maskKey(this.creds.alpacaKey),
        lastHeartbeat: Date.now(),
        latencyMs: Date.now() - start,
      };
    }

    if (input.provider === 'IBKR_GATEWAY') {
      const rawUrl = (input.ibkrGatewayUrl ?? '').trim() || this.creds.ibkrGatewayUrl;
      const check = validateIbkrGatewayUrl(rawUrl);
      if (!check.valid || !check.normalized) {
        throw new Error(check.error || 'Invalid IBKR Gateway URL');
      }
      this.creds.ibkrGatewayUrl = check.normalized;
      if (input.ibkrAccountId) {
        this.creds.ibkrAccountId = input.ibkrAccountId.trim().slice(0, 32);
      }

      const start = Date.now();
      const resp = await fetch(`${this.creds.ibkrGatewayUrl}/v1/api/iserver/auth/status`, {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) {
        throw new Error(`IBKR Client Portal Gateway responded with ${resp.status}`);
      }
      const auth = (await resp.json()) as { authenticated?: boolean };
      if (!auth.authenticated) {
        throw new Error('IBKR Gateway reachable, but Client Portal session is not authenticated.');
      }
      this.activeProvider = 'IBKR_GATEWAY';
      const status = await this.getStatus();
      status.latencyMs = Date.now() - start;
      return status;
    }

    if (input.provider === 'RITHMIC_FEED') {
      const system = (input.rithmicSystem ?? '').trim().slice(0, 64) || this.creds.rithmicSystem;
      const user = (input.rithmicUser ?? '').trim().slice(0, 64) || this.creds.rithmicUser;
      const pass = (input.rithmicPassword ?? '') || this.creds.rithmicPassword;
      const rawBridge = (input.rithmicGatewayUrl ?? '').trim() || this.creds.rithmicGatewayUrl;
      const check = validateRithmicBridgeUrl(rawBridge);
      if (!check.valid) {
        throw new Error(check.error || 'Invalid Rithmic bridge URL');
      }
      if (!user || !pass) {
        throw new Error('Rithmic User ID and Password are required to stage the R | Protocol connection.');
      }
      this.creds.rithmicSystem = system;
      this.creds.rithmicUser = user;
      this.creds.rithmicPassword = pass;
      this.creds.rithmicGatewayUrl = check.normalized ?? '';
      this.activeProvider = 'RITHMIC_FEED';
      return this.getStatus();
    }

    if (input.provider === 'OANDA_PRACTICE' || input.provider === 'OANDA_LIVE') {
      const isLive = input.provider === 'OANDA_LIVE';
      const token = (input.oandaToken ?? '').trim() || this.creds.oandaToken;
      const acctId = (input.oandaAccountId ?? '').trim() || this.creds.oandaAccountId;
      if (!token || !acctId) {
        throw new Error(`OANDA v20 ${isLive ? 'Live' : 'Practice'} API token and Account ID are required.`);
      }
      if (!/^[A-Za-z0-9\-]{4,40}$/.test(acctId)) {
        throw new Error('Invalid OANDA Account ID format.');
      }
      const host = isLive ? BrokerManager.OANDA_LIVE_HOST : BrokerManager.OANDA_PRACTICE_HOST;
      const start = Date.now();
      const resp = await fetch(
        `${host}/v3/accounts/${encodeURIComponent(acctId)}/summary`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok) {
        throw new Error(`OANDA ${isLive ? 'Live' : 'Practice'} authentication failed (HTTP ${resp.status}). Verify token and Account ID.`);
      }
      this.creds.oandaToken = token;
      this.creds.oandaAccountId = acctId;
      this.creds.oandaEnv = isLive ? 'live' : 'practice';
      this.activeProvider = input.provider;
      const status = await this.getStatus();
      status.latencyMs = Date.now() - start;
      return status;
    }

    if (input.provider === 'EXNESS_MT5') {
      const server = (input.exnessServer ?? '').trim().slice(0, 64) || this.creds.exnessServer;
      const login = (input.exnessLogin ?? '').trim().slice(0, 40) || this.creds.exnessLogin;
      const password = (input.exnessPassword ?? '') || this.creds.exnessPassword;
      const rawBridge = (input.exnessBridgeUrl ?? '').trim() || this.creds.exnessBridgeUrl;
      const check = validateRithmicBridgeUrl(rawBridge);
      if (!check.valid) {
        throw new Error(check.error || 'Invalid Exness MT5 bridge URL');
      }
      if (!login || (!password && !check.normalized)) {
        throw new Error('Exness MT5 Login ID and Password (or a running MT5 bridge URL) are required.');
      }
      this.creds.exnessServer = server;
      this.creds.exnessLogin = login;
      if (password) this.creds.exnessPassword = password;
      this.creds.exnessBridgeUrl = check.normalized ?? '';
      this.activeProvider = 'EXNESS_MT5';
      return this.getStatus();
    }

    if (input.provider === 'AVA_FUTURES') {
      const platform = (input.avaPlatform ?? '').trim().slice(0, 64) || this.creds.avaPlatform;
      const login = (input.avaLogin ?? '').trim().slice(0, 40) || this.creds.avaLogin;
      const password = (input.avaPassword ?? '') || this.creds.avaPassword;
      const rawBridge = (input.avaBridgeUrl ?? '').trim() || this.creds.avaBridgeUrl;
      const check = validateRithmicBridgeUrl(rawBridge);
      if (!check.valid) {
        throw new Error(check.error || 'Invalid AvaFutures bridge URL');
      }
      if (!login || (!password && !check.normalized)) {
        throw new Error('AvaFutures Account ID and Password (or a running bridge URL) are required.');
      }
      this.creds.avaPlatform = platform;
      this.creds.avaLogin = login;
      if (password) this.creds.avaPassword = password;
      this.creds.avaBridgeUrl = check.normalized ?? '';
      this.activeProvider = 'AVA_FUTURES';
      return this.getStatus();
    }

    throw new Error('Unsupported broker provider');
  }

  public async getStatus(): Promise<BrokerStatus> {
    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      try {
        const start = Date.now();
        const resp = await fetch(`${this.getAlpacaBaseUrl()}/v2/account`, {
          headers: this.getAlpacaHeaders(),
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const acct = (await resp.json()) as Record<string, string>;
        const equity = Number(acct.equity ?? 0);
        const lastEquity = Number(acct.last_equity ?? equity);
        const dayPnl = equity - lastEquity;
        return {
          activeProvider: this.activeProvider,
          connected: true,
          mode: this.creds.alpacaEnv === 'live' ? 'LIVE' : 'PAPER',
          accountId: acct.account_number || acct.id || 'ALPACA',
          equity,
          cash: Number(acct.cash ?? 0),
          buyingPower: Number(acct.buying_power ?? 0),
          dayPnl,
          dayPnlPct: lastEquity > 0 ? (dayPnl / lastEquity) * 100 : 0,
          maskedKey: maskKey(this.creds.alpacaKey),
          lastHeartbeat: Date.now(),
          latencyMs: Date.now() - start,
        };
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Alpaca connection error';
        return {
          activeProvider: this.activeProvider,
          connected: false,
          mode: this.creds.alpacaEnv === 'live' ? 'LIVE' : 'PAPER',
          accountId: 'DISCONNECTED',
          equity: 0,
          cash: 0,
          buyingPower: 0,
          dayPnl: 0,
          dayPnlPct: 0,
          maskedKey: maskKey(this.creds.alpacaKey),
          lastHeartbeat: Date.now(),
          error: this.lastError,
        };
      }
    }

    if (this.activeProvider === 'IBKR_GATEWAY') {
      try {
        const start = Date.now();
        const acctId = this.creds.ibkrAccountId;
        const summaryResp = await fetch(
          `${this.creds.ibkrGatewayUrl}/v1/api/portfolio/${encodeURIComponent(acctId)}/summary`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!summaryResp.ok) throw new Error(`HTTP ${summaryResp.status}`);
        const summary = (await summaryResp.json()) as Record<string, { amount?: number }>;
        const equity = Number(summary.netliquidation?.amount ?? 0);
        const cash = Number(summary.totalcashvalue?.amount ?? 0);
        const buyingPower = Number(summary.buyingpower?.amount ?? cash);
        const marginUsed = Number(summary.initmarginreq?.amount ?? 0);
        const excessLiquidity = Number(summary.excessliquidity?.amount ?? Math.max(0, equity - marginUsed));
        const unrealizedPnl = Number(summary.unrealizedpnl?.amount ?? 0);
        const realizedPnl = Number(summary.realizedpnl?.amount ?? 0);
        const dayPnl = Number(summary.dailypnl?.amount ?? unrealizedPnl);
        const isPaper = acctId.toUpperCase().startsWith('DU');
        return {
          activeProvider: 'IBKR_GATEWAY',
          connected: true,
          mode: isPaper ? 'PAPER' : 'LIVE',
          accountId: acctId || 'IBKR-PORTAL',
          equity,
          cash,
          buyingPower,
          marginUsed,
          excessLiquidity,
          unrealizedPnl,
          realizedPnl,
          dayPnl,
          dayPnlPct: equity > 0 ? Number(((dayPnl / equity) * 100).toFixed(2)) : 0,
          gatewayUrl: this.creds.ibkrGatewayUrl,
          lastHeartbeat: Date.now(),
          latencyMs: Date.now() - start,
          feedSource: 'IBKR',
          assetClasses: ['EQUITIES', 'FUTURES', 'OPTIONS', 'FX'],
        };
      } catch (err) {
        return {
          activeProvider: 'IBKR_GATEWAY',
          connected: false,
          mode: this.creds.ibkrAccountId.toUpperCase().startsWith('DU') ? 'PAPER' : 'LIVE',
          accountId: this.creds.ibkrAccountId || 'IBKR-OFFLINE',
          equity: 0,
          cash: 0,
          buyingPower: 0,
          dayPnl: 0,
          dayPnlPct: 0,
          gatewayUrl: this.creds.ibkrGatewayUrl,
          lastHeartbeat: Date.now(),
          assetClasses: ['EQUITIES', 'FUTURES', 'OPTIONS', 'FX'],
          error: err instanceof Error ? err.message : 'IBKR Gateway unreachable',
        };
      }
    }

    if (this.activeProvider === 'RITHMIC_FEED') {
      const hasBridge = Boolean(this.creds.rithmicGatewayUrl);
      let bridgeLive = false;
      let latencyMs: number | undefined;
      let bridgeError: string | undefined;

      if (hasBridge && /^https?:\/\//i.test(this.creds.rithmicGatewayUrl)) {
        try {
          const start = Date.now();
          const resp = await fetch(`${this.creds.rithmicGatewayUrl}/health`, {
            signal: AbortSignal.timeout(3000),
          });
          latencyMs = Date.now() - start;
          bridgeLive = resp.ok;
          if (!resp.ok) bridgeError = `Bridge responded HTTP ${resp.status}`;
        } catch (err) {
          bridgeError =
            err instanceof Error
              ? `Bridge unreachable (${err.message.slice(0, 80)})`
              : 'Rithmic bridge unreachable';
        }
      }

      const ingestFresh =
        this.rithmicLastTickAt > 0 && Date.now() - this.rithmicLastTickAt < 30_000;
      const isLive = bridgeLive || ingestFresh;
      const simEq = Number(this.simCash.toFixed(2));
      return {
        activeProvider: 'RITHMIC_FEED',
        connected: isLive,
        mode: this.creds.rithmicSystem.toLowerCase().includes('paper') ? 'PAPER' : 'LIVE',
        accountId: maskKey(this.creds.rithmicUser) || this.creds.rithmicUser || 'RITHMIC-STAGED',
        equity: simEq,
        cash: simEq,
        buyingPower: simEq * 2,
        dayPnl: Number((this.simRealizedPnl).toFixed(2)),
        dayPnlPct: this.simNetDeposits > 0 ? (this.simRealizedPnl / this.simNetDeposits) * 100 : 0,
        maskedKey: maskKey(this.creds.rithmicUser),
        gatewayUrl: this.creds.rithmicGatewayUrl || undefined,
        lastHeartbeat: Date.now(),
        latencyMs,
        rithmicSystem: this.creds.rithmicSystem,
        rithmicBridgeState: isLive
          ? 'BRIDGE_LIVE'
          : this.creds.rithmicUser || this.rithmicIngestToken
          ? 'BRIDGE_STANDBY'
          : 'UNCONFIGURED',
        rithmicTicksReceived: this.rithmicTicksReceived,
        rithmicLastTickAt: this.rithmicLastTickAt || undefined,
        rithmicIngestReady: Boolean(this.rithmicIngestToken),
        feedSource: ingestFresh || bridgeLive ? 'RITHMIC' : this.feed.getFeedSource(),
        error: isLive
          ? undefined
          : bridgeError || 'Credentials staged in server memory — connect an R | Protocol bridge or push ticks to /api/broker/rithmic/ingest.',
      };
    }

    if (this.isOandaProvider()) {
      const isLive = this.activeProvider === 'OANDA_LIVE';
      try {
        const start = Date.now();
        const acctId = this.creds.oandaAccountId;
        const resp = await fetch(
          `${this.getOandaHost()}/v3/accounts/${encodeURIComponent(acctId)}/summary`,
          {
            headers: this.getOandaHeaders(),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = (await resp.json()) as {
          account?: {
            id?: string;
            balance?: string;
            NAV?: string;
            marginUsed?: string;
            marginAvailable?: string;
            unrealizedPL?: string;
            pl?: string;
          };
        };
        const a = data.account ?? {};
        const equity = Number(a.NAV ?? a.balance ?? 0);
        const cash = Number(a.balance ?? 0);
        const marginUsed = Number(a.marginUsed ?? 0);
        const buyingPower = Number(a.marginAvailable ?? Math.max(0, equity - marginUsed));
        const unrealizedPnl = Number(a.unrealizedPL ?? 0);
        return {
          activeProvider: this.activeProvider,
          connected: true,
          mode: isLive ? 'LIVE' : 'PAPER',
          accountId: maskKey(a.id ?? acctId) || acctId,
          equity,
          cash,
          buyingPower,
          marginUsed,
          excessLiquidity: buyingPower,
          unrealizedPnl,
          realizedPnl: Number(a.pl ?? 0),
          dayPnl: unrealizedPnl,
          dayPnlPct: cash > 0 ? Number(((unrealizedPnl / cash) * 100).toFixed(2)) : 0,
          maskedKey: maskKey(this.creds.oandaToken),
          lastHeartbeat: Date.now(),
          latencyMs: Date.now() - start,
          assetClasses: ['FOREX'],
        };
      } catch (err) {
        return {
          activeProvider: this.activeProvider,
          connected: false,
          mode: isLive ? 'LIVE' : 'PAPER',
          accountId: 'OANDA-OFFLINE',
          equity: 0,
          cash: 0,
          buyingPower: 0,
          dayPnl: 0,
          dayPnlPct: 0,
          maskedKey: maskKey(this.creds.oandaToken),
          lastHeartbeat: Date.now(),
          assetClasses: ['FOREX'],
          error: err instanceof Error ? err.message : `OANDA ${isLive ? 'Live' : 'Practice'} connection error`,
        };
      }
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const isExness = this.activeProvider === 'EXNESS_MT5';
      const base = isExness ? this.creds.exnessBridgeUrl : this.creds.avaBridgeUrl;
      const login = isExness ? this.creds.exnessLogin : this.creds.avaLogin;
      const serverOrPlatform = isExness ? this.creds.exnessServer : this.creds.avaPlatform;
      const isTrial = /trial|demo|paper/i.test(serverOrPlatform);
      let bridgeLive = false;
      let latencyMs: number | undefined;
      let bridgeError: string | undefined;

      if (base && /^https?:\/\//i.test(base)) {
        try {
          const start = Date.now();
          const resp = await fetch(`${base}/status`, {
            headers: this.getBridgeHeaders(),
            signal: AbortSignal.timeout(3500),
          });
          latencyMs = Date.now() - start;
          if (resp.ok) {
            const s = (await resp.json()) as {
              accountId?: string;
              equity?: number;
              balance?: number;
              cash?: number;
              freeMargin?: number;
              buyingPower?: number;
              marginUsed?: number;
              unrealizedPnl?: number;
              realizedPnl?: number;
              dayPnl?: number;
            };
            const equity = Number(s.equity ?? s.balance ?? 0);
            const cash = Number(s.cash ?? s.balance ?? equity);
            const marginUsed = Number(s.marginUsed ?? 0);
            const bp = Number(s.buyingPower ?? s.freeMargin ?? Math.max(0, equity - marginUsed));
            const dayPnl = Number(s.dayPnl ?? s.unrealizedPnl ?? 0);
            bridgeLive = true;
            return {
              activeProvider: this.activeProvider,
              connected: true,
              mode: isTrial ? 'PAPER' : 'LIVE',
              accountId: s.accountId || maskKey(login) || login || (isExness ? 'EXNESS-MT5' : 'AVA-FUT'),
              equity,
              cash,
              buyingPower: bp,
              marginUsed,
              excessLiquidity: bp,
              unrealizedPnl: Number(s.unrealizedPnl ?? 0),
              realizedPnl: Number(s.realizedPnl ?? 0),
              dayPnl,
              dayPnlPct: cash > 0 ? Number(((dayPnl / cash) * 100).toFixed(2)) : 0,
              maskedKey: maskKey(login),
              gatewayUrl: base,
              lastHeartbeat: Date.now(),
              latencyMs,
              feedSource: 'MT5_BRIDGE',
              bridgeState: 'BRIDGE_LIVE',
              exnessServer: isExness ? serverOrPlatform : undefined,
              avaPlatform: isExness ? undefined : serverOrPlatform,
              rithmicIngestReady: Boolean(this.rithmicIngestToken),
              assetClasses: isExness ? ['FOREX', 'METALS', 'INDICES'] : ['FUTURES'],
            };
          }
          bridgeError = `MT5 bridge responded HTTP ${resp.status}`;
        } catch (err) {
          bridgeError = err instanceof Error ? `Bridge unreachable (${err.message.slice(0, 70)})` : 'Bridge unreachable';
        }
      }

      return {
        activeProvider: this.activeProvider,
        connected: bridgeLive,
        mode: isTrial ? 'PAPER' : 'LIVE',
        accountId: maskKey(login) || login || (isExness ? 'EXNESS-STAGED' : 'AVA-STAGED'),
        equity: 0,
        cash: 0,
        buyingPower: 0,
        dayPnl: 0,
        dayPnlPct: 0,
        maskedKey: maskKey(login),
        gatewayUrl: base || undefined,
        lastHeartbeat: Date.now(),
        latencyMs,
        bridgeState: login || this.rithmicIngestToken ? 'BRIDGE_STANDBY' : 'UNCONFIGURED',
        exnessServer: isExness ? serverOrPlatform : undefined,
        avaPlatform: isExness ? undefined : serverOrPlatform,
        rithmicIngestReady: Boolean(this.rithmicIngestToken),
        assetClasses: isExness ? ['FOREX', 'METALS', 'INDICES'] : ['FUTURES'],
        error:
          bridgeError ||
          `Credentials staged in server memory. Start the downloaded ${
            isExness ? 'Exness MT5' : 'AvaFutures MT5'
          } Python bridge on your PC/VPS to sync balances, positions, and execute real orders.`,
      };
    }

    // SIMULATOR institutional paper account telemetry
    const positions = await this.getPositions();
    let spotMktValue = 0;
    let futuresUnrealized = 0;
    let totalUnrealized = 0;
    let marginUsed = 0;

    for (const p of positions) {
      const asset = this.getAssetMeta(p.symbol);
      totalUnrealized += p.unrealizedPnl;
      if (asset?.futuresSpec) {
        futuresUnrealized += p.unrealizedPnl;
        marginUsed += p.qty * asset.futuresSpec.initialMargin;
      } else {
        spotMktValue += p.side === 'LONG' ? p.marketValue : -p.marketValue;
        marginUsed += p.marketValue * 0.5;
      }
    }

    const equity = Number((this.simCash + spotMktValue + futuresUnrealized).toFixed(2));
    const excessLiquidity = Number(Math.max(0, equity - marginUsed).toFixed(2));
    const buyingPower = Number((excessLiquidity * 2).toFixed(2));
    const dayPnl = Number((equity - this.simDayStartEquity).toFixed(2));

    return {
      activeProvider: 'SIMULATOR',
      connected: true,
      mode: 'SANDBOX',
      accountId: 'IR663-PRIME-PAPER',
      equity,
      cash: Number(this.simCash.toFixed(2)),
      buyingPower,
      marginUsed: Number(marginUsed.toFixed(2)),
      excessLiquidity,
      realizedPnl: this.simRealizedPnl,
      unrealizedPnl: Number(totalUnrealized.toFixed(2)),
      commissionsPaid: this.simCommissionsPaid,
      dayPnl,
      dayPnlPct:
        this.simDayStartEquity > 0
          ? Number(((dayPnl / this.simDayStartEquity) * 100).toFixed(2))
          : 0,
      lastHeartbeat: Date.now(),
      latencyMs: 1,
      feedSource: this.feed.getFeedSource(),
    };
  }

  public async getPositions(): Promise<Position[]> {
    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      try {
        const resp = await fetch(`${this.getAlpacaBaseUrl()}/v2/positions`, {
          headers: this.getAlpacaHeaders(),
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) return [];
        const rows = (await resp.json()) as Array<Record<string, string>>;
        return rows.map((r) => ({
          symbol: r.symbol,
          qty: Math.abs(Number(r.qty)),
          avgEntryPrice: Number(r.avg_entry_price),
          currentPrice: Number(r.current_price),
          marketValue: Number(r.market_value),
          unrealizedPnl: Number(r.unrealized_pl),
          unrealizedPnlPct: Number(r.unrealized_plpc) * 100,
          side: r.side === 'short' ? 'SHORT' : 'LONG',
          provider: this.activeProvider,
        }));
      } catch {
        return [];
      }
    }

    if (this.activeProvider === 'IBKR_GATEWAY' && this.creds.ibkrAccountId) {
      try {
        const resp = await fetch(
          `${this.creds.ibkrGatewayUrl}/v1/api/portfolio/${encodeURIComponent(this.creds.ibkrAccountId)}/positions/0`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!resp.ok) return [];
        const rows = (await resp.json()) as Array<Record<string, unknown>>;
        return rows.map((r) => {
          const qty = Number(r.position ?? 0);
          const avg = Number(r.avgPrice ?? 0);
          const mkt = Number(r.mktPrice ?? avg);
          const pnl = Number(r.unrealizedPnl ?? 0);
          return {
            symbol: String(r.contractDesc ?? r.ticker ?? 'UNKNOWN'),
            qty: Math.abs(qty),
            avgEntryPrice: avg,
            currentPrice: mkt,
            marketValue: Number(r.mktValue ?? qty * mkt),
            unrealizedPnl: pnl,
            unrealizedPnlPct: avg > 0 && qty !== 0 ? (pnl / (Math.abs(qty) * avg)) * 100 : 0,
            side: qty < 0 ? 'SHORT' : 'LONG',
            provider: 'IBKR_GATEWAY',
          };
        });
      } catch {
        return [];
      }
    }

    if (this.isOandaProvider() && this.creds.oandaToken && this.creds.oandaAccountId) {
      try {
        const resp = await fetch(
          `${this.getOandaHost()}/v3/accounts/${encodeURIComponent(this.creds.oandaAccountId)}/openPositions`,
          {
            headers: this.getOandaHeaders(),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!resp.ok) return [];
        const data = (await resp.json()) as {
          positions?: Array<{
            instrument?: string;
            unrealizedPL?: string;
            long?: { units?: string; averagePrice?: string; unrealizedPL?: string };
            short?: { units?: string; averagePrice?: string; unrealizedPL?: string };
          }>;
        };
        const out: Position[] = [];
        for (const p of data.positions ?? []) {
          const sym = String(p.instrument ?? '').replace('_', '');
          const lUnits = Number(p.long?.units ?? 0);
          const sUnits = Number(p.short?.units ?? 0);
          if (lUnits !== 0) {
            const avg = Number(p.long?.averagePrice ?? 0);
            const upl = Number(p.long?.unrealizedPL ?? 0);
            const q = this.feed.getQuote(sym);
            out.push({
              symbol: sym,
              qty: Math.abs(lUnits),
              avgEntryPrice: avg,
              currentPrice: q?.last ?? avg,
              marketValue: Number((Math.abs(lUnits) * (q?.last ?? avg)).toFixed(2)),
              unrealizedPnl: upl,
              unrealizedPnlPct: avg > 0 ? Number(((upl / (Math.abs(lUnits) * avg)) * 100).toFixed(2)) : 0,
              side: 'LONG',
              provider: this.activeProvider,
            });
          }
          if (sUnits !== 0) {
            const avg = Number(p.short?.averagePrice ?? 0);
            const upl = Number(p.short?.unrealizedPL ?? 0);
            const q = this.feed.getQuote(sym);
            out.push({
              symbol: sym,
              qty: Math.abs(sUnits),
              avgEntryPrice: avg,
              currentPrice: q?.last ?? avg,
              marketValue: Number((Math.abs(sUnits) * (q?.last ?? avg)).toFixed(2)),
              unrealizedPnl: upl,
              unrealizedPnlPct: avg > 0 ? Number(((upl / (Math.abs(sUnits) * avg)) * 100).toFixed(2)) : 0,
              side: 'SHORT',
              provider: this.activeProvider,
            });
          }
        }
        return out;
      } catch {
        return [];
      }
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const base =
        this.activeProvider === 'EXNESS_MT5'
          ? this.creds.exnessBridgeUrl
          : this.creds.avaBridgeUrl;
      if (!base) return [];
      try {
        const resp = await fetch(`${base}/positions`, {
          headers: this.getBridgeHeaders(),
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) return [];
        const data = (await resp.json()) as { positions?: Array<Record<string, unknown>> };
        return (data.positions ?? []).map((p) => {
          const qty = Math.abs(Number(p.qty ?? p.volume ?? 0));
          const avg = Number(p.avgEntryPrice ?? p.priceOpen ?? 0);
          const cur = Number(p.currentPrice ?? p.priceCurrent ?? avg);
          const upl = Number(p.unrealizedPnl ?? p.profit ?? 0);
          const side = String(p.side ?? '').toUpperCase() === 'SHORT' || Number(p.type) === 1 ? 'SHORT' : 'LONG';
          const notional = Number(p.marketValue ?? qty * cur);
          return {
            symbol: String(p.symbol ?? '').toUpperCase(),
            qty,
            avgEntryPrice: avg,
            currentPrice: cur,
            marketValue: notional,
            unrealizedPnl: upl,
            unrealizedPnlPct: avg > 0 && qty > 0 ? Number(((upl / (qty * avg)) * 100).toFixed(2)) : 0,
            side,
            provider: this.activeProvider,
          };
        });
      } catch {
        return [];
      }
    }

    // SIMULATOR positions (supports Futures point multiplier + Equity notional)
    const list: Position[] = [];
    for (const [symbol, pos] of this.simPositions.entries()) {
      if (pos.qty === 0) continue;
      const asset = this.getAssetMeta(symbol);
      const fSpec = asset?.futuresSpec;
      const tick = this.feed.getQuote(symbol);
      const currentPrice = tick?.last ?? pos.avgEntryPrice;
      const absQty = Math.abs(pos.qty);

      const unrealizedPnl = fSpec
        ? Number(((currentPrice - pos.avgEntryPrice) * pos.qty * fSpec.pointValue).toFixed(2))
        : Number(((currentPrice - pos.avgEntryPrice) * pos.qty).toFixed(2));
      const marketValue = fSpec
        ? Number((absQty * fSpec.initialMargin + unrealizedPnl).toFixed(2))
        : Number((absQty * currentPrice).toFixed(2));
      const costBasis = fSpec ? absQty * fSpec.initialMargin : absQty * pos.avgEntryPrice;

      list.push({
        symbol,
        qty: absQty,
        avgEntryPrice: pos.avgEntryPrice,
        currentPrice,
        marketValue,
        unrealizedPnl,
        unrealizedPnlPct:
          costBasis > 0 ? Number(((unrealizedPnl / costBasis) * 100).toFixed(2)) : 0,
        side: pos.qty >= 0 ? 'LONG' : 'SHORT',
        provider: 'SIMULATOR',
      });
    }
    return list;
  }

  public async getOrders(): Promise<OrderRecord[]> {
    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      try {
        const resp = await fetch(`${this.getAlpacaBaseUrl()}/v2/orders?status=all&limit=50`, {
          headers: this.getAlpacaHeaders(),
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) return [];
        const rows = (await resp.json()) as Array<Record<string, string>>;
        return rows.map((r) => ({
          id: r.id,
          symbol: r.symbol,
          side: r.side?.toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
          qty: Number(r.qty),
          orderType:
            r.type === 'limit' ? 'LIMIT' : r.type === 'stop' ? 'STOP' : 'MARKET',
          limitPrice: r.limit_price ? Number(r.limit_price) : undefined,
          stopPrice: r.stop_price ? Number(r.stop_price) : undefined,
          status:
            r.status === 'filled'
              ? 'FILLED'
              : r.status === 'canceled' || r.status === 'expired'
              ? 'CANCELLED'
              : r.status === 'rejected'
              ? 'REJECTED'
              : 'WORKING',
          filledPrice: r.filled_avg_price ? Number(r.filled_avg_price) : undefined,
          timestamp: Date.parse(r.created_at) || Date.now(),
          provider: this.activeProvider,
        }));
      } catch {
        return [];
      }
    }

    if (this.activeProvider === 'IBKR_GATEWAY') {
      try {
        const resp = await fetch(`${this.creds.ibkrGatewayUrl}/v1/api/iserver/account/orders`, {
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) return [];
        const data = (await resp.json()) as { orders?: Array<Record<string, unknown>> };
        return (data.orders ?? []).map((o) => {
          const st = String(o.status ?? '').toLowerCase();
          return {
            id: String(o.orderId ?? o.id ?? ''),
            symbol: String(o.ticker ?? o.contractDesc ?? '').toUpperCase(),
            side: String(o.side ?? 'BUY').toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
            qty: Number(o.totalSize ?? o.remainingQuantity ?? o.filledQuantity ?? 0),
            orderType:
              String(o.orderType ?? 'MKT').toUpperCase().includes('LMT')
                ? 'LIMIT'
                : String(o.orderType ?? '').toUpperCase().includes('STP')
                ? 'STOP'
                : 'MARKET',
            limitPrice: o.price !== undefined ? Number(o.price) : undefined,
            status: st.includes('fill')
              ? 'FILLED'
              : st.includes('cancel')
              ? 'CANCELLED'
              : st.includes('reject')
              ? 'REJECTED'
              : 'WORKING',
            filledPrice: o.avgPrice !== undefined ? Number(o.avgPrice) : undefined,
            timestamp: Date.now(),
            provider: 'IBKR_GATEWAY',
            conid: o.conid !== undefined ? Number(o.conid) : undefined,
          };
        });
      } catch {
        return [];
      }
    }

    if (this.isOandaProvider() && this.creds.oandaToken && this.creds.oandaAccountId) {
      try {
        const resp = await fetch(
          `${this.getOandaHost()}/v3/accounts/${encodeURIComponent(this.creds.oandaAccountId)}/orders`,
          {
            headers: this.getOandaHeaders(),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!resp.ok) return [];
        const data = (await resp.json()) as {
          orders?: Array<{
            id?: string;
            instrument?: string;
            units?: string;
            type?: string;
            price?: string;
            createTime?: string;
          }>;
        };
        return (data.orders ?? []).map((o) => {
          const u = Number(o.units ?? 0);
          return {
            id: String(o.id ?? ''),
            symbol: String(o.instrument ?? '').replace('_', ''),
            side: u < 0 ? 'SELL' : 'BUY',
            qty: Math.abs(u),
            orderType: o.type === 'LIMIT' ? 'LIMIT' : o.type === 'STOP' ? 'STOP' : 'MARKET',
            limitPrice: o.type === 'LIMIT' && o.price ? Number(o.price) : undefined,
            stopPrice: o.type === 'STOP' && o.price ? Number(o.price) : undefined,
            status: 'WORKING',
            timestamp: o.createTime ? Date.parse(o.createTime) || Date.now() : Date.now(),
            provider: this.activeProvider,
          };
        });
      } catch {
        return [];
      }
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const base =
        this.activeProvider === 'EXNESS_MT5'
          ? this.creds.exnessBridgeUrl
          : this.creds.avaBridgeUrl;
      if (!base) return [];
      try {
        const resp = await fetch(`${base}/orders`, {
          headers: this.getBridgeHeaders(),
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) return [];
        const data = (await resp.json()) as { orders?: Array<Record<string, unknown>> };
        return (data.orders ?? []).map((o) => ({
          id: String(o.id ?? o.ticket ?? ''),
          symbol: String(o.symbol ?? '').toUpperCase(),
          side: String(o.side ?? 'BUY').toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
          qty: Number(o.qty ?? o.volume ?? 0),
          orderType:
            String(o.orderType ?? 'MARKET').toUpperCase() === 'LIMIT'
              ? 'LIMIT'
              : String(o.orderType ?? '').toUpperCase() === 'STOP'
              ? 'STOP'
              : 'MARKET',
          limitPrice: o.limitPrice !== undefined ? Number(o.limitPrice) : undefined,
          stopPrice: o.stopPrice !== undefined ? Number(o.stopPrice) : undefined,
          status:
            String(o.status ?? 'WORKING').toUpperCase() === 'FILLED'
              ? 'FILLED'
              : String(o.status ?? '').toUpperCase() === 'CANCELLED'
              ? 'CANCELLED'
              : String(o.status ?? '').toUpperCase() === 'REJECTED'
              ? 'REJECTED'
              : 'WORKING',
          filledPrice: o.filledPrice !== undefined ? Number(o.filledPrice) : undefined,
          timestamp: Number(o.timestamp ?? Date.now()),
          provider: this.activeProvider,
        }));
      } catch {
        return [];
      }
    }

    return [...this.simOrders].sort((a, b) => b.timestamp - a.timestamp);
  }

  public async placeOrder(
    input: PlaceOrderInput,
    opts: { internalClose?: boolean } = {}
  ): Promise<OrderRecord> {
    const symbol = input.symbol.toUpperCase();

    // Enforce explicit pre-trade live confirmation on real-money adapters
    const isLiveBroker =
      this.activeProvider === 'ALPACA_LIVE' ||
      this.activeProvider === 'OANDA_LIVE' ||
      (this.activeProvider === 'IBKR_GATEWAY' && !this.creds.ibkrAccountId.toUpperCase().startsWith('DU')) ||
      (this.activeProvider === 'EXNESS_MT5' && !/trial|demo/i.test(this.creds.exnessServer)) ||
      (this.activeProvider === 'AVA_FUTURES' && !/demo|paper/i.test(this.creds.avaPlatform));

    // `internalClose` can only be set by server-side code (closePosition); it is NOT derived
    // from request data, so a client cannot skip confirmation by sending a magic algoId.
    if (isLiveBroker && !opts.internalClose) {
      if (process.env.ALLOW_LIVE_TRADING !== 'true') {
        throw new Error(
          'LIVE TRADING DISABLED: set ALLOW_LIVE_TRADING=true in your .env and restart to allow new orders on real-money accounts. (Closing/flattening positions is always allowed.)'
        );
      }
      if (input.liveConfirmed !== true) {
        throw new Error(
          `LIVE ACCOUNT SAFETY: Confirm live execution before transmitting ${input.side} ${input.qty} ${symbol} to ${this.activeProvider}.`
        );
      }
    }

    if (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') {
      const body: Record<string, unknown> = {
        symbol,
        qty: String(input.qty),
        side: input.side.toLowerCase(),
        type: input.orderType.toLowerCase(),
        time_in_force: 'day',
      };
      if (input.orderType === 'LIMIT' && input.limitPrice) {
        body.limit_price = String(input.limitPrice);
      }
      if (input.orderType === 'STOP' && input.stopPrice) {
        body.stop_price = String(input.stopPrice);
      }
      if (input.stopLossPrice && input.takeProfitPrice) {
        body.order_class = 'bracket';
        body.stop_loss = { stop_price: String(input.stopLossPrice) };
        body.take_profit = { limit_price: String(input.takeProfitPrice) };
      }
      const resp = await fetch(`${this.getAlpacaBaseUrl()}/v2/orders`, {
        method: 'POST',
        headers: this.getAlpacaHeaders(),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        const msg = await resp.text().catch(() => resp.statusText);
        throw new Error(`Alpaca order rejected (${resp.status}): ${msg.slice(0, 140)}`);
      }
      const r = (await resp.json()) as Record<string, string>;
      return {
        id: r.id,
        symbol: r.symbol,
        side: input.side,
        qty: input.qty,
        orderType: input.orderType,
        limitPrice: input.limitPrice,
        stopPrice: input.stopPrice,
        stopLossPrice: input.stopLossPrice,
        takeProfitPrice: input.takeProfitPrice,
        status: r.status === 'filled' ? 'FILLED' : 'WORKING',
        filledPrice: r.filled_avg_price ? Number(r.filled_avg_price) : undefined,
        timestamp: Date.now(),
        provider: this.activeProvider,
        algoId: input.algoId,
      };
    }

    if (this.activeProvider === 'IBKR_GATEWAY') {
      if (!this.creds.ibkrAccountId) {
        throw new Error('IBKR Account ID is required to transmit orders.');
      }
      const asset = this.getAssetMeta(symbol);
      const secType: 'STK' | 'FUT' | 'OPT' =
        input.assetClass === 'OPT'
          ? 'OPT'
          : input.assetClass === 'FUT' || asset?.futuresSpec
          ? 'FUT'
          : 'STK';

      let conid = input.conid;
      if (!conid) {
        const searchResp = await fetch(
          `${this.creds.ibkrGatewayUrl}/v1/api/iserver/secdef/search?symbol=${encodeURIComponent(
            symbol
          )}&secType=${secType}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (!searchResp.ok) {
          throw new Error(`IBKR contract lookup failed for ${symbol} (${secType}) — HTTP ${searchResp.status}.`);
        }
        const results = (await searchResp.json()) as Array<{ conid?: number | string }>;
        conid = Number(results[0]?.conid ?? 0);
        if (!Number.isInteger(conid) || conid <= 0) {
          throw new Error(
            `No IBKR conid resolved for ${symbol} (${secType}). Enter the exact contract conid for options/futures contracts.`
          );
        }
      }

      const ibkrOrderType =
        input.orderType === 'LIMIT' ? 'LMT' : input.orderType === 'STOP' ? 'STP' : 'MKT';
      const parentOrder: Record<string, unknown> = {
        acctId: this.creds.ibkrAccountId,
        conid,
        orderType: ibkrOrderType,
        side: input.side,
        quantity: input.qty,
        tif: 'DAY',
      };
      if (input.orderType === 'LIMIT' && input.limitPrice) {
        parentOrder.price = input.limitPrice;
      }
      if (input.orderType === 'STOP' && input.stopPrice) {
        parentOrder.auxPrice = input.stopPrice;
      }

      const ordersPayload: Array<Record<string, unknown>> = [parentOrder];
      const closeSide = input.side === 'BUY' ? 'SELL' : 'BUY';
      if (input.stopLossPrice) {
        ordersPayload.push({
          acctId: this.creds.ibkrAccountId,
          conid,
          orderType: 'STP',
          side: closeSide,
          quantity: input.qty,
          auxPrice: input.stopLossPrice,
          tif: 'GTC',
        });
      }
      if (input.takeProfitPrice) {
        ordersPayload.push({
          acctId: this.creds.ibkrAccountId,
          conid,
          orderType: 'LMT',
          side: closeSide,
          quantity: input.qty,
          price: input.takeProfitPrice,
          tif: 'GTC',
        });
      }

      const placeResp = await fetch(
        `${this.creds.ibkrGatewayUrl}/v1/api/iserver/account/${encodeURIComponent(
          this.creds.ibkrAccountId
        )}/orders`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orders: ordersPayload }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!placeResp.ok) {
        throw new Error(`IBKR order rejected (HTTP ${placeResp.status}). Verify gateway session and contract permissions.`);
      }
      let reply = (await placeResp.json()) as Array<{ id?: string; order_id?: string; order_status?: string; message?: string[] }>;
      // Handle Client Portal interactive confirmation prompt if user confirmed live order
      if (Array.isArray(reply) && reply[0]?.id && !reply[0]?.order_id && input.liveConfirmed) {
        const confirmResp = await fetch(
          `${this.creds.ibkrGatewayUrl}/v1/api/iserver/reply/${encodeURIComponent(reply[0].id)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirmed: true }),
            signal: AbortSignal.timeout(8000),
          }
        );
        if (confirmResp.ok) {
          reply = (await confirmResp.json()) as typeof reply;
        }
      }
      const first = Array.isArray(reply) ? reply[0] : undefined;
      return {
        id: String(first?.order_id ?? first?.id ?? `IBKR-${Date.now()}`),
        symbol,
        side: input.side,
        qty: input.qty,
        orderType: input.orderType,
        limitPrice: input.limitPrice,
        stopPrice: input.stopPrice,
        stopLossPrice: input.stopLossPrice,
        takeProfitPrice: input.takeProfitPrice,
        status: String(first?.order_status ?? '').toLowerCase().includes('fill') ? 'FILLED' : 'WORKING',
        timestamp: Date.now(),
        provider: 'IBKR_GATEWAY',
        algoId: input.algoId,
        assetClass: secType,
        conid,
      };
    }

    if (this.isOandaProvider()) {
      const isLive = this.activeProvider === 'OANDA_LIVE';
      const instrument = BrokerManager.OANDA_INSTRUMENT_MAP[symbol];
      if (!instrument) {
        throw new Error(`Symbol ${symbol} is not an allowlisted OANDA v20 spot FX instrument.`);
      }
      const signedUnits = input.side === 'BUY' ? Math.round(input.qty) : -Math.round(input.qty);
      const orderBody: Record<string, unknown> = {
        type: input.orderType === 'LIMIT' ? 'LIMIT' : input.orderType === 'STOP' ? 'STOP' : 'MARKET',
        instrument,
        units: String(signedUnits),
        timeInForce: input.orderType === 'MARKET' ? 'FOK' : 'GTC',
        positionFill: 'DEFAULT',
      };
      if (input.orderType === 'LIMIT' && input.limitPrice) {
        orderBody.price = String(input.limitPrice);
      }
      if (input.orderType === 'STOP' && input.stopPrice) {
        orderBody.price = String(input.stopPrice);
      }
      if (input.stopLossPrice) {
        orderBody.stopLossOnFill = { price: String(input.stopLossPrice) };
      }
      if (input.takeProfitPrice) {
        orderBody.takeProfitOnFill = { price: String(input.takeProfitPrice) };
      }
      const resp = await fetch(
        `${this.getOandaHost()}/v3/accounts/${encodeURIComponent(this.creds.oandaAccountId)}/orders`,
        {
          method: 'POST',
          headers: this.getOandaHeaders(),
          body: JSON.stringify({ order: orderBody }),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!resp.ok) {
        throw new Error(`OANDA ${isLive ? 'Live' : 'Practice'} order rejected (HTTP ${resp.status}). Check units, price precision, or margin.`);
      }
      const data = (await resp.json()) as {
        orderFillTransaction?: { id?: string; price?: string };
        orderCreateTransaction?: { id?: string };
      };
      const filled = Boolean(data.orderFillTransaction);
      return {
        id: data.orderFillTransaction?.id ?? data.orderCreateTransaction?.id ?? `OANDA-${Date.now()}`,
        symbol,
        side: input.side,
        qty: Math.abs(signedUnits),
        orderType: input.orderType,
        limitPrice: input.limitPrice,
        stopPrice: input.stopPrice,
        stopLossPrice: input.stopLossPrice,
        takeProfitPrice: input.takeProfitPrice,
        status: filled ? 'FILLED' : 'WORKING',
        filledPrice: data.orderFillTransaction?.price ? Number(data.orderFillTransaction.price) : undefined,
        timestamp: Date.now(),
        provider: this.activeProvider,
        algoId: input.algoId,
        assetClass: 'FX',
      };
    }

    if (this.activeProvider === 'EXNESS_MT5' || this.activeProvider === 'AVA_FUTURES') {
      const isExness = this.activeProvider === 'EXNESS_MT5';
      const base = isExness ? this.creds.exnessBridgeUrl : this.creds.avaBridgeUrl;
      if (!base) {
        throw new Error(
          `${isExness ? 'Exness MT5' : 'AvaFutures MT5'} bridge URL is not configured. Start your downloaded Python bridge and enter its URL in [F8] CONN.`
        );
      }
      const resp = await fetch(`${base}/orders`, {
        method: 'POST',
        headers: this.getBridgeHeaders(),
        body: JSON.stringify({
          symbol,
          side: input.side,
          qty: input.qty,
          orderType: input.orderType,
          limitPrice: input.limitPrice,
          stopPrice: input.stopPrice,
          stopLossPrice: input.stopLossPrice,
          takeProfitPrice: input.takeProfitPrice,
          algoId: input.algoId,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        throw new Error(`${isExness ? 'Exness MT5' : 'AvaFutures'} order rejected by bridge (HTTP ${resp.status}).`);
      }
      const data = (await resp.json()) as {
        id?: string | number;
        ticket?: string | number;
        status?: string;
        filledPrice?: number;
      };
      return {
        id: String(data.id ?? data.ticket ?? `MT5-${Date.now()}`),
        symbol,
        side: input.side,
        qty: input.qty,
        orderType: input.orderType,
        limitPrice: input.limitPrice,
        stopPrice: input.stopPrice,
        stopLossPrice: input.stopLossPrice,
        takeProfitPrice: input.takeProfitPrice,
        status: String(data.status ?? 'FILLED').toUpperCase() === 'WORKING' ? 'WORKING' : 'FILLED',
        filledPrice: data.filledPrice !== undefined ? Number(data.filledPrice) : undefined,
        timestamp: Date.now(),
        provider: this.activeProvider,
        algoId: input.algoId,
        assetClass: isExness ? 'FX' : 'FUT',
      };
    }

    // SIMULATOR order matching (Market fills immediately; marketable Limit fills immediately; resting Limit/Stop stays WORKING)
    const quote = this.feed.getQuote(symbol);
    const ask = quote?.ask ?? 100;
    const bid = quote?.bid ?? 100;
    const last = quote?.last ?? 100;

    // Margin check
    const status = await this.getStatus();
    const asset = this.getAssetMeta(symbol);
    const reqMargin = asset?.futuresSpec
      ? input.qty * asset.futuresSpec.initialMargin
      : input.qty * last * 0.5;
    const currentPos = this.simPositions.get(symbol);
    const isReducing =
      currentPos &&
      ((currentPos.qty > 0 && input.side === 'SELL') ||
        (currentPos.qty < 0 && input.side === 'BUY'));

    if (!isReducing && this.simGuardrails.enabled && this.simGuardrails.lockedOut) {
      throw new Error(
        `Paper Risk Guardrail Lockout Active: ${this.simGuardrails.lockReason || 'Unlock guardrails in [F7] ALGO to resume trading'}`
      );
    }

    if (!isReducing && reqMargin > status.buyingPower) {
      throw new Error(
        `Insufficient paper buying power ($${status.buyingPower.toLocaleString()} available vs $${reqMargin.toLocaleString()} required)`
      );
    }

    let immediateFillPrice: number | undefined;
    if (input.orderType === 'MARKET') {
      immediateFillPrice = input.side === 'BUY' ? ask : bid;
    } else if (input.orderType === 'LIMIT' && input.limitPrice !== undefined) {
      if (
        (input.side === 'BUY' && ask <= input.limitPrice) ||
        (input.side === 'SELL' && bid >= input.limitPrice)
      ) {
        immediateFillPrice = input.side === 'BUY' ? ask : bid;
      }
    } else if (input.orderType === 'STOP' && input.stopPrice !== undefined) {
      if (
        (input.side === 'BUY' && last >= input.stopPrice) ||
        (input.side === 'SELL' && last <= input.stopPrice)
      ) {
        immediateFillPrice = input.side === 'BUY' ? ask : bid;
      }
    }

    if (immediateFillPrice !== undefined) {
      const fillPx = Number(immediateFillPrice.toFixed(2));
      this.applySimulatorFill(symbol, input.side, input.qty, fillPx, input.algoId);
      const order: OrderRecord = {
        id: `IR663-${Math.floor(10000 + Math.random() * 89999)}`,
        symbol,
        side: input.side,
        qty: input.qty,
        orderType: input.orderType,
        limitPrice: input.limitPrice,
        stopPrice: input.stopPrice,
        status: 'FILLED',
        filledPrice: fillPx,
        timestamp: Date.now(),
        provider: 'SIMULATOR',
        algoId: input.algoId,
        stopLossPrice: input.stopLossPrice,
        takeProfitPrice: input.takeProfitPrice,
      };
      this.simOrders.unshift(order);
      this.spawnOcoBrackets(order, fillPx);
      if (this.simOrders.length > 180) this.simOrders.length = 180;
      return order;
    }

    // Resting WORKING order
    const workingOrder: OrderRecord = {
      id: `IR663-${Math.floor(10000 + Math.random() * 89999)}`,
      symbol,
      side: input.side,
      qty: input.qty,
      orderType: input.orderType,
      limitPrice: input.limitPrice,
      stopPrice: input.stopPrice,
      status: 'WORKING',
      timestamp: Date.now(),
      provider: 'SIMULATOR',
      algoId: input.algoId,
      stopLossPrice: input.stopLossPrice,
      takeProfitPrice: input.takeProfitPrice,
    };
    this.simOrders.unshift(workingOrder);
    if (this.simOrders.length > 180) this.simOrders.length = 180;
    return workingOrder;
  }

  public async getHistoricalBars(
    symbol: string,
    timeframe: '1D' | '1H' | '15M',
    limit = 400
  ): Promise<{ bars: OHLCVBar[]; source: BrokerProvider; feedSource: 'YAHOO_PUBLIC' | 'ALPACA' | 'SIMULATOR' }> {
    const cleanSymbol = symbol.toUpperCase();

    if (
      (this.activeProvider === 'ALPACA_PAPER' || this.activeProvider === 'ALPACA_LIVE') &&
      this.creds.alpacaKey &&
      this.creds.alpacaSecret
    ) {
      try {
        const tfMap = { '1D': '1Day', '1H': '1Hour', '15M': '15Min' };
        const end = new Date().toISOString();
        const startMs =
          Date.now() -
          (timeframe === '1D'
            ? limit * 1.6 * 86400_000
            : timeframe === '1H'
            ? limit * 3 * 3600_000
            : limit * 900_000 * 3);
        const start = new Date(startMs).toISOString();
        const url = `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(
          cleanSymbol
        )}/bars?timeframe=${tfMap[timeframe]}&start=${encodeURIComponent(
          start
        )}&end=${encodeURIComponent(end)}&limit=${limit}&feed=iex`;
        const resp = await fetch(url, {
          headers: this.getAlpacaHeaders(),
          signal: AbortSignal.timeout(6000),
        });
        if (resp.ok) {
          const json = (await resp.json()) as {
            bars?: Array<{ t: string; o: number; h: number; l: number; c: number; v: number }>;
          };
          if (json.bars && json.bars.length > 30) {
            const bars: OHLCVBar[] = json.bars.map((b) => ({
              timestamp: Date.parse(b.t),
              date:
                timeframe === '1D'
                  ? b.t.slice(0, 10)
                  : b.t.slice(0, 16).replace('T', ' '),
              open: b.o,
              high: b.h,
              low: b.l,
              close: b.c,
              volume: b.v,
            }));
            return { bars, source: this.activeProvider, feedSource: 'ALPACA' };
          }
        }
      } catch {
        // Graceful fallback
      }
    }

    // Try free real exchange historical bars via allowlisted Yahoo Finance endpoint
    const realBars = await fetchYahooHistoricalBars(cleanSymbol, timeframe, limit);
    if (realBars && realBars.length >= 25) {
      return {
        bars: realBars,
        source: 'SIMULATOR',
        feedSource: 'YAHOO_PUBLIC',
      };
    }

    return {
      bars: generateHistoricalBars(cleanSymbol, timeframe, limit),
      source: 'SIMULATOR',
      feedSource: 'SIMULATOR',
    };
  }
}
