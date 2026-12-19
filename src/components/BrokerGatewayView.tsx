import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  KeyRound,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { BrokerProvider, BrokerStatus } from '../types/quant';
import { apiFetch } from '../lib/authClient';

interface BrokerGatewayViewProps {
  brokerStatus: BrokerStatus | null;
  onConnectBroker: (payload: {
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
  }) => Promise<{ ok: boolean; error?: string }>;
  onRefreshStatus: () => void;
}

export const BrokerGatewayView: React.FC<BrokerGatewayViewProps> = ({
  brokerStatus,
  onConnectBroker,
  onRefreshStatus,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<BrokerProvider>(
    brokerStatus?.activeProvider ?? 'SIMULATOR'
  );
  const [alpacaKey, setAlpacaKey] = useState('');
  const [alpacaSecret, setAlpacaSecret] = useState('');
  const [ibkrUrl, setIbkrUrl] = useState(
    brokerStatus?.activeProvider === 'IBKR_GATEWAY' && brokerStatus?.gatewayUrl
      ? brokerStatus.gatewayUrl
      : 'https://localhost:5000'
  );
  const [ibkrAccountId, setIbkrAccountId] = useState('');
  const [rithmicSystem, setRithmicSystem] = useState(
    brokerStatus?.rithmicSystem || 'Apex - Rithmic'
  );
  const [rithmicUser, setRithmicUser] = useState('');
  const [rithmicPassword, setRithmicPassword] = useState('');
  const [rithmicGatewayUrl, setRithmicGatewayUrl] = useState(
    brokerStatus?.activeProvider === 'RITHMIC_FEED' ? brokerStatus?.gatewayUrl || '' : ''
  );
  const [oandaToken, setOandaToken] = useState('');
  const [oandaAccountId, setOandaAccountId] = useState('');

  // Exness MT5 personal FX / Metals / Indices
  const [exnessServer, setExnessServer] = useState(brokerStatus?.exnessServer || 'Exness-MT5Real');
  const [exnessLogin, setExnessLogin] = useState('');
  const [exnessPassword, setExnessPassword] = useState('');
  const [exnessBridgeUrl, setExnessBridgeUrl] = useState(
    brokerStatus?.activeProvider === 'EXNESS_MT5' && brokerStatus?.gatewayUrl
      ? brokerStatus.gatewayUrl
      : 'http://localhost:8770'
  );

  // AvaFutures MT5 / CQG personal futures
  const [avaPlatform, setAvaPlatform] = useState(brokerStatus?.avaPlatform || 'AvaFutures-MT5-Live');
  const [avaLogin, setAvaLogin] = useState('');
  const [avaPassword, setAvaPassword] = useState('');
  const [avaBridgeUrl, setAvaBridgeUrl] = useState(
    brokerStatus?.activeProvider === 'AVA_FUTURES' && brokerStatus?.gatewayUrl
      ? brokerStatus.gatewayUrl
      : 'http://localhost:8771'
  );

  const [connecting, setConnecting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [bridgeToken, setBridgeToken] = useState<string>('');
  const [bridgeLang, setBridgeLang] = useState<'PYTHON' | 'NODE'>('PYTHON');
  const [tokenBusy, setTokenBusy] = useState(false);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const generateBridgeToken = async () => {
    setTokenBusy(true);
    try {
      const resp = await apiFetch('/api/broker/bridge/token', { method: 'POST' });
      const json = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !json.token) {
        setFeedback({ ok: false, text: json.error || 'Could not generate bridge token.' });
      } else {
        setBridgeToken(json.token);
        setFeedback({
          ok: true,
          text: 'Session bridge token generated in server memory. Set it as BRIDGE_TOKEN in your local Python bridge.',
        });
        onRefreshStatus();
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error generating bridge token.' });
    } finally {
      setTokenBusy(false);
    }
  };

  const mt5BridgeScript = (kind: 'EXNESS' | 'AVA') => {
    const isExness = kind === 'EXNESS';
    const port = isExness ? 8770 : 8771;
    const brokerLabel = isExness ? 'Exness MT5 (FX/Metals/Indices)' : 'AvaFutures MT5 (Futures)';
    const serverName = isExness ? exnessServer : avaPlatform;
    const symbolMap = isExness
      ? `{"EURUSD":"EURUSDm","GBPUSD":"GBPUSDm","USDJPY":"USDJPYm","USDCHF":"USDCHFm","AUDUSD":"AUDUSDm","USDCAD":"USDCADm","NZDUSD":"NZDUSDm","EURGBP":"EURGBPm","EURJPY":"EURJPYm","GBPJPY":"GBPJPYm","GC":"XAUUSDm"}`
      : `{"ES":"ES","MES":"MES","NQ":"NQ","MNQ":"MNQ","YM":"YM","RTY":"RTY","GC":"GC","CL":"CL"}`;
    return `"""
IRIDIUM663 Companion Bridge for ${brokerLabel}
Run on your PC/VPS alongside MetaTrader 5 logged into your personal account.
Requires: pip install MetaTrader5 flask
Set env vars (never hardcode passwords in code):
  set BRIDGE_TOKEN=<paste-generated-token-from-CONN>
  set MT5_LOGIN=<your-account-id>
  set MT5_PASSWORD=<your-password>
  set MT5_SERVER=${serverName}
  set IRIDIUM_INGEST_URL=${originUrl}/api/broker/bridge/ingest
"""
import os, hmac
from flask import Flask, request, jsonify
import MetaTrader5 as mt5

app = Flask(__name__)
TOKEN = os.environ.get("BRIDGE_TOKEN", "")
SYMBOL_MAP = ${symbolMap}

def auth_ok():
    if not TOKEN:
        return False
    hdr = request.headers.get("Authorization", "")
    if not hdr.startswith("Bearer "):
        return False
    return hmac.compare_digest(hdr[7:].strip(), TOKEN)

def ensure_mt5():
    if not mt5.initialize():
        login = os.environ.get("MT5_LOGIN")
        pw = os.environ.get("MT5_PASSWORD")
        srv = os.environ.get("MT5_SERVER", "${serverName}")
        if login and pw:
            mt5.initialize(login=int(login), password=pw, server=srv)
    return mt5.account_info() is not None

@app.get("/health")
def health():
    return jsonify({"ok": ensure_mt5(), "broker": "${brokerLabel}"})

@app.get("/status")
def status():
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    if not ensure_mt5(): return jsonify({"error": "mt5_not_initialized"}), 503
    acct = mt5.account_info()
    return jsonify({
        "accountId": str(acct.login),
        "equity": float(acct.equity),
        "balance": float(acct.balance),
        "cash": float(acct.balance),
        "freeMargin": float(acct.margin_free),
        "buyingPower": float(acct.margin_free),
        "marginUsed": float(acct.margin),
        "unrealizedPnl": float(acct.profit),
        "dayPnl": float(acct.profit),
    })

@app.get("/positions")
def positions():
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    if not ensure_mt5(): return jsonify({"positions": []})
    out = []
    for p in (mt5.positions_get() or []):
        out.append({
            "symbol": p.symbol,
            "qty": float(p.volume),
            "avgEntryPrice": float(p.price_open),
            "currentPrice": float(p.price_current),
            "marketValue": float(p.volume * p.price_current * (100000 if "${kind}" == "EXNESS" else 1)),
            "unrealizedPnl": float(p.profit),
            "side": "SHORT" if p.type == 1 else "LONG",
        })
    return jsonify({"positions": out})

@app.get("/orders")
def orders():
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    if not ensure_mt5(): return jsonify({"orders": []})
    out = []
    for o in (mt5.orders_get() or []):
        out.append({
            "id": str(o.ticket),
            "symbol": o.symbol,
            "side": "SELL" if o.type in (1, 3, 5) else "BUY",
            "qty": float(o.volume_current),
            "orderType": "LIMIT" if o.type in (2, 3) else "STOP" if o.type in (4, 5) else "MARKET",
            "limitPrice": float(o.price_open) if o.type in (2, 3) else None,
            "stopPrice": float(o.price_open) if o.type in (4, 5) else None,
            "status": "WORKING",
        })
    return jsonify({"orders": out})

@app.post("/orders")
def place_order():
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    if not ensure_mt5(): return jsonify({"error": "mt5_not_initialized"}), 503
    body = request.get_json(force=True)
    sym = SYMBOL_MAP.get(body["symbol"].upper(), body["symbol"].upper())
    mt5.symbol_select(sym, True)
    tick = mt5.symbol_info_tick(sym)
    is_buy = body["side"].upper() == "BUY"
    price = tick.ask if is_buy else tick.bid
    req = {
        "action": mt5.TRADE_ACTION_DEAL if body.get("orderType","MARKET") == "MARKET" else mt5.TRADE_ACTION_PENDING,
        "symbol": sym,
        "volume": float(body["qty"]),
        "type": mt5.ORDER_TYPE_BUY if is_buy else mt5.ORDER_TYPE_SELL,
        "price": float(body.get("limitPrice") or body.get("stopPrice") or price),
        "deviation": 20,
        "magic": 663001,
        "comment": "IRIDIUM663",
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    if body.get("stopLossPrice"): req["sl"] = float(body["stopLossPrice"])
    if body.get("takeProfitPrice"): req["tp"] = float(body["takeProfitPrice"])
    res = mt5.order_send(req)
    if res is None or res.retcode not in (mt5.TRADE_RETCODE_DONE, mt5.TRADE_RETCODE_PLACED):
        return jsonify({"error": getattr(res, "comment", "order_rejected")}), 400
    return jsonify({"id": str(res.order), "status": "FILLED" if res.retcode == mt5.TRADE_RETCODE_DONE else "WORKING", "filledPrice": float(res.price or price)})

@app.post("/orders/<ticket>/cancel")
def cancel_order(ticket):
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    res = mt5.order_send({"action": mt5.TRADE_ACTION_REMOVE, "order": int(ticket)})
    return jsonify({"ok": bool(res and res.retcode == mt5.TRADE_RETCODE_DONE)})

@app.post("/positions/close")
def close_position():
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    sym = request.get_json(force=True)["symbol"].upper()
    sym = SYMBOL_MAP.get(sym, sym)
    for p in (mt5.positions_get(symbol=sym) or []):
        tick = mt5.symbol_info_tick(p.symbol)
        is_buy_close = p.type == 1
        mt5.order_send({
            "action": mt5.TRADE_ACTION_DEAL,
            "symbol": p.symbol,
            "position": p.ticket,
            "volume": p.volume,
            "type": mt5.ORDER_TYPE_BUY if is_buy_close else mt5.ORDER_TYPE_SELL,
            "price": tick.ask if is_buy_close else tick.bid,
            "deviation": 20,
            "comment": "IRIDIUM663-CLOSE",
        })
    return jsonify({"ok": True})

@app.post("/positions/flatten")
def flatten():
    if not auth_ok(): return jsonify({"error": "unauthorized"}), 401
    for p in (mt5.positions_get() or []):
        tick = mt5.symbol_info_tick(p.symbol)
        is_buy_close = p.type == 1
        mt5.order_send({
            "action": mt5.TRADE_ACTION_DEAL,
            "symbol": p.symbol,
            "position": p.ticket,
            "volume": p.volume,
            "type": mt5.ORDER_TYPE_BUY if is_buy_close else mt5.ORDER_TYPE_SELL,
            "price": tick.ask if is_buy_close else tick.bid,
            "deviation": 20,
            "comment": "IRIDIUM663-FLAT",
        })
    return jsonify({"ok": True})

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=${port})
`;
  };

  const rithmicBridgeScript =
    bridgeLang === 'PYTHON'
      ? `"""
IRIDIUM663 Rithmic Companion Bridge Starter (Python)
  export IRIDIUM_INGEST_URL="${originUrl}/api/broker/bridge/ingest"
  export RITHMIC_INGEST_TOKEN="<paste-generated-token>"
"""
import os, json, urllib.request
INGEST_URL = os.environ["IRIDIUM_INGEST_URL"]
TOKEN = os.environ["RITHMIC_INGEST_TOKEN"]

def push_ticks(ticks):
    req = urllib.request.Request(
        INGEST_URL,
        data=json.dumps({"ticks": ticks}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {TOKEN}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))

if __name__ == "__main__":
    print(push_ticks([{"symbol": "ES", "last": 6045.25, "bid": 6045.00, "ask": 6045.25, "bidSize": 32, "askSize": 28}]))
`
      : `// IRIDIUM663 Rithmic Companion Bridge Starter (Node.js 20+)
const INGEST_URL = process.env.IRIDIUM_INGEST_URL;
const TOKEN = process.env.RITHMIC_INGEST_TOKEN;
if (!INGEST_URL || !TOKEN) throw new Error('Set IRIDIUM_INGEST_URL and RITHMIC_INGEST_TOKEN');
fetch(INGEST_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${TOKEN}\` },
  body: JSON.stringify({ ticks: [{ symbol: 'ES', last: 6045.25, bid: 6045.0, ask: 6045.25, bidSize: 32, askSize: 28 }] }),
}).then((r) => r.json()).then(console.log);
`;

  const downloadTextFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setFeedback(null);

    const res = await onConnectBroker({
      provider: selectedProvider,
      alpacaKey: alpacaKey || undefined,
      alpacaSecret: alpacaSecret || undefined,
      alpacaEnv: selectedProvider === 'ALPACA_LIVE' ? 'live' : 'paper',
      ibkrGatewayUrl: selectedProvider === 'IBKR_GATEWAY' ? ibkrUrl : undefined,
      ibkrAccountId: selectedProvider === 'IBKR_GATEWAY' ? ibkrAccountId : undefined,
      rithmicSystem: selectedProvider === 'RITHMIC_FEED' ? rithmicSystem : undefined,
      rithmicUser: selectedProvider === 'RITHMIC_FEED' ? rithmicUser : undefined,
      rithmicPassword: selectedProvider === 'RITHMIC_FEED' ? rithmicPassword : undefined,
      rithmicGatewayUrl: selectedProvider === 'RITHMIC_FEED' ? rithmicGatewayUrl : undefined,
      oandaToken:
        selectedProvider === 'OANDA_PRACTICE' || selectedProvider === 'OANDA_LIVE'
          ? oandaToken || undefined
          : undefined,
      oandaAccountId:
        selectedProvider === 'OANDA_PRACTICE' || selectedProvider === 'OANDA_LIVE'
          ? oandaAccountId || undefined
          : undefined,
      oandaEnv: selectedProvider === 'OANDA_LIVE' ? 'live' : 'practice',
      exnessServer: selectedProvider === 'EXNESS_MT5' ? exnessServer : undefined,
      exnessLogin: selectedProvider === 'EXNESS_MT5' ? exnessLogin || undefined : undefined,
      exnessPassword: selectedProvider === 'EXNESS_MT5' ? exnessPassword || undefined : undefined,
      exnessBridgeUrl: selectedProvider === 'EXNESS_MT5' ? exnessBridgeUrl : undefined,
      avaPlatform: selectedProvider === 'AVA_FUTURES' ? avaPlatform : undefined,
      avaLogin: selectedProvider === 'AVA_FUTURES' ? avaLogin || undefined : undefined,
      avaPassword: selectedProvider === 'AVA_FUTURES' ? avaPassword || undefined : undefined,
      avaBridgeUrl: selectedProvider === 'AVA_FUTURES' ? avaBridgeUrl : undefined,
    });

    setConnecting(false);
    if (res.ok) {
      setAlpacaKey('');
      setAlpacaSecret('');
      setRithmicPassword('');
      setOandaToken('');
      setExnessPassword('');
      setAvaPassword('');
      setFeedback({
        ok: true,
        text: `Active adapter switched to ${selectedProvider}. Password/token inputs cleared from browser memory.`,
      });
    } else {
      setFeedback({ ok: false, text: res.error || 'Connection handshake failed.' });
    }
  };

  const providers: {
    id: BrokerProvider;
    title: string;
    mode: string;
    isLive?: boolean;
    desc: string;
  }[] = [
    {
      id: 'EXNESS_MT5',
      title: 'EXNESS PERSONAL (MT5 BRIDGE)',
      mode: 'FX · METALS · LIVE',
      isLive: !/trial|demo/i.test(exnessServer),
      desc: 'Trade your personal Exness FX, XAUUSD, and index accounts via our authenticated local MetaTrader 5 Python bridge.',
    },
    {
      id: 'AVA_FUTURES',
      title: 'AVAFUTURES PERSONAL (MT5 / CQG)',
      mode: 'FUTURES · LIVE',
      isLive: !/demo|paper/i.test(avaPlatform),
      desc: 'Route real ES, MES, NQ, MNQ, GC, and CL futures orders to your personal AvaFutures account via companion bridge.',
    },
    {
      id: 'IBKR_GATEWAY',
      title: 'INTERACTIVE BROKERS (IBKR)',
      mode: 'STK · FUT · OPT',
      isLive: !ibkrAccountId.toUpperCase().startsWith('DU'),
      desc: 'Real multi-asset order routing, conid lookup, bracket orders, and live account metrics for Equities, Futures & Options.',
    },
    {
      id: 'OANDA_PRACTICE',
      title: 'OANDA v20 PRACTICE (SPOT FX)',
      mode: 'FREE FX DEMO',
      desc: 'Free direct cloud REST API (api-fxpractice.oanda.com) with instant spot FX fills, spreads & SL/TP brackets.',
    },
    {
      id: 'OANDA_LIVE',
      title: 'OANDA v20 LIVE (SPOT FX)',
      mode: 'PRODUCTION FX',
      isLive: true,
      desc: 'Direct production FX execution via api-fxtrade.oanda.com with live pre-trade safety confirmation.',
    },
    {
      id: 'ALPACA_PAPER',
      title: 'ALPACA MARKETS (PAPER)',
      mode: 'EQ · PAPER REST',
      desc: 'Paper equities & ETF order execution with live IEX bars and bracket orders.',
    },
    {
      id: 'ALPACA_LIVE',
      title: 'ALPACA MARKETS (LIVE)',
      mode: 'PRODUCTION EQ',
      isLive: true,
      desc: 'Production US equities execution via api.alpaca.markets with server-side key isolation.',
    },
    {
      id: 'RITHMIC_FEED',
      title: 'RITHMIC FUTURES (R | PROTOCOL)',
      mode: 'PROP · CME L2',
      desc: 'Stage Apex, Topstep, FundedNext, or direct Rithmic credentials & ingest live CME L2 ticks.',
    },
    {
      id: 'SIMULATOR',
      title: 'IRIDIUM663 PAPER SANDBOX',
      mode: 'BUILT-IN',
      desc: 'Deterministic multi-regime L1 tick simulator & $250K virtual execution ledger.',
    },
  ];

  const isSelectedLive =
    selectedProvider === 'OANDA_LIVE' ||
    selectedProvider === 'ALPACA_LIVE' ||
    (selectedProvider === 'IBKR_GATEWAY' && !ibkrAccountId.toUpperCase().startsWith('DU')) ||
    (selectedProvider === 'EXNESS_MT5' && !/trial|demo/i.test(exnessServer)) ||
    (selectedProvider === 'AVA_FUTURES' && !/demo|paper/i.test(avaPlatform));

  return (
    <div className="p-3 space-y-3">
      {/* Institutional Account Telemetry Bar */}
      <div className="bg-[#090B0E] border border-[#2A313D] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#1E242E]">
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider uppercase">
              Broker Connectivity &amp; Execution Gateway
            </h1>
            {brokerStatus?.mode === 'LIVE' && (
              <span className="px-2 py-0.5 bg-[#450A0A] border border-[#EF4444] text-[#FCA5A5] font-mono text-[10.5px] font-bold tracking-wider">
                LIVE REAL-MONEY MODE
              </span>
            )}
            {brokerStatus?.mode === 'PAPER' && (
              <span className="px-2 py-0.5 bg-[#082F49] border border-[#38BDF8] text-[#7DD3FC] font-mono text-[10.5px] font-bold tracking-wider">
                PAPER ACCOUNT
              </span>
            )}
          </div>
          <button
            onClick={onRefreshStatus}
            className="bb-keycap px-3 py-1.5 bg-[#151921] border border-[#4B5563] hover:border-[#FF9900] text-[#FFD400] font-mono text-[11px] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>PING GATEWAY</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 font-mono tabular-nums">
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">ADAPTER</div>
            <div className="text-xs font-bold text-[#FF9900] mt-0.5 truncate">
              {brokerStatus?.activeProvider ?? 'SIMULATOR'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">STATUS</div>
            <div
              className={`text-sm font-bold mt-0.5 ${
                brokerStatus?.connected ? 'text-[#00D26A]' : 'text-[#FF433D]'
              }`}
            >
              {brokerStatus?.connected ? 'ONLINE' : 'STANDBY'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">ACCOUNT ID</div>
            <div className="text-sm font-bold text-[#F3F4F6] mt-0.5 truncate">
              {brokerStatus?.accountId ?? '--'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">NET LIQ</div>
            <div className="text-sm font-bold text-[#FFD400] mt-0.5">
              ${(brokerStatus?.equity ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">BUYING PWR</div>
            <div className="text-sm font-bold text-[#38BDF8] mt-0.5">
              ${(brokerStatus?.buyingPower ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">MARGIN USED</div>
            <div className="text-sm font-bold text-[#F3F4F6] mt-0.5">
              ${(brokerStatus?.marginUsed ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">DAY P&amp;L</div>
            <div
              className={`text-sm font-bold mt-0.5 ${
                (brokerStatus?.dayPnl ?? 0) >= 0 ? 'text-[#00D26A]' : 'text-[#FF433D]'
              }`}
            >
              {(brokerStatus?.dayPnl ?? 0) >= 0 ? '+' : '-'}$
              {Math.abs(brokerStatus?.dayPnl ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-[#9CA3AF]">LATENCY</div>
            <div className="text-sm font-bold text-[#4AF6C3] mt-0.5">
              {brokerStatus?.latencyMs !== undefined ? `${brokerStatus.latencyMs} ms` : '--'}
            </div>
          </div>
        </div>
        {brokerStatus?.error && (
          <div className="mt-2.5 px-2.5 py-1.5 bg-[#1B1206] border border-[#78350F] text-[#FCD34D] font-mono text-[11px]">
            {brokerStatus.error}
          </div>
        )}
      </div>

      {/* Adapter Selector + Credential Configuration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-5 space-y-2 max-h-[760px] overflow-y-auto pr-1">
          {providers.map((p) => {
            const isActive = brokerStatus?.activeProvider === p.id;
            const isSel = selectedProvider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedProvider(p.id);
                  setFeedback(null);
                }}
                className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-[#17120A] border-[#FF9900] shadow-[inset_3px_0_0_#FF9900]'
                    : 'bg-[#090B0E] border-[#252B36] hover:border-[#6B7280]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="font-bold text-[#FFD400]">{p.title}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 border ${
                        p.isLive
                          ? 'bg-[#3B0A0A] border-[#DC2626] text-[#FCA5A5]'
                          : 'bg-[#0F172A] border-[#334155] text-[#7DD3FC]'
                      }`}
                    >
                      {p.mode}
                    </span>
                    {isActive && <CheckCircle2 className="w-4 h-4 text-[#00D26A]" />}
                  </div>
                </div>
                <p className="font-sans text-[11.5px] text-[#CBD5E1] mt-1 leading-snug">{p.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="xl:col-span-7 bg-[#090B0E] border border-[#2A313D] p-4 font-mono text-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E242E] pb-2.5">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#FF9900]" />
              <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
                CONFIGURE {selectedProvider}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-[10.5px] text-[#4AF6C3]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>SERVER-SIDE CREDENTIAL ISOLATION</span>
            </div>
          </div>

          {isSelectedLive && (
            <div className="p-2.5 bg-[#2A0B0B] border border-[#EF4444] text-[#FECACA] text-[11.5px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              <span>
                <strong>Real-Money Account Adapter:</strong> Every live order requires explicit confirmation in the execution ticket before routing to your broker.
              </span>
            </div>
          )}

          <form onSubmit={handleConnect} className="space-y-3">
            {selectedProvider === 'SIMULATOR' && (
              <div className="p-3 bg-[#0D1117] border border-[#252B36] text-[#E5E7EB] space-y-1.5">
                <p className="text-[#FFD400] font-bold">SANDBOX PAPER DESK READY</p>
                <p className="text-[11.5px] text-[#CBD5E1]">
                  No external keys required. Executes deterministic L1 bid/ask fills with CME futures multipliers and margin accounting inside Express memory.
                </p>
              </div>
            )}

            {(selectedProvider === 'EXNESS_MT5' || selectedProvider === 'AVA_FUTURES') && (() => {
              const isExness = selectedProvider === 'EXNESS_MT5';
              const serverList = isExness
                ? ['Exness-MT5Real', 'Exness-MT5Real2', 'Exness-MT5Real3', 'Exness-MT5Real6', 'Exness-MT5Trial']
                : ['AvaFutures-MT5-Live', 'AvaFutures-MT5-Demo', 'AvaFutures-CQG-Bridge'];
              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                        {isExness ? 'EXNESS MT5 SERVER' : 'AVAFUTURES PLATFORM'}
                      </label>
                      <select
                        value={isExness ? exnessServer : avaPlatform}
                        onChange={(e) =>
                          isExness ? setExnessServer(e.target.value) : setAvaPlatform(e.target.value)
                        }
                        className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                      >
                        {serverList.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                        {isExness ? 'EXNESS MT5 LOGIN ID' : 'AVAFUTURES ACCOUNT ID'}
                      </label>
                      <input
                        type="text"
                        value={isExness ? exnessLogin : avaLogin}
                        onChange={(e) =>
                          isExness ? setExnessLogin(e.target.value) : setAvaLogin(e.target.value)
                        }
                        placeholder={isExness ? 'e.g. 123456789' : 'e.g. AF-987654'}
                        className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                        TRADING PASSWORD (SERVER MEMORY ONLY)
                      </label>
                      <input
                        type="password"
                        value={isExness ? exnessPassword : avaPassword}
                        onChange={(e) =>
                          isExness ? setExnessPassword(e.target.value) : setAvaPassword(e.target.value)
                        }
                        placeholder="••••••••••••••••"
                        className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                        LOCAL MT5 BRIDGE URL
                      </label>
                      <input
                        type="text"
                        value={isExness ? exnessBridgeUrl : avaBridgeUrl}
                        onChange={(e) =>
                          isExness ? setExnessBridgeUrl(e.target.value) : setAvaBridgeUrl(e.target.value)
                        }
                        placeholder={isExness ? 'http://localhost:8770' : 'http://localhost:8771'}
                        className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#38BDF8] focus:outline-none focus:border-[#FF9900]"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-[#0D1117] border border-[#2A313D] space-y-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#FF9900] font-bold">
                        {isExness ? 'EXNESS' : 'AVAFUTURES'} MT5 PYTHON EXECUTION BRIDGE
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={generateBridgeToken}
                          disabled={tokenBusy}
                          className="bb-keycap px-2.5 py-1 bg-[#1B1409] border border-[#FF9900] text-[#FFD400] text-[10.5px] cursor-pointer"
                        >
                          {tokenBusy ? 'GENERATING...' : bridgeToken ? 'ROTATE TOKEN' : 'GENERATE TOKEN'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              isExness ? 'iridium663_exness_mt5_bridge.py' : 'iridium663_avafutures_bridge.py',
                              mt5BridgeScript(isExness ? 'EXNESS' : 'AVA')
                            )
                          }
                          className="bb-keycap px-2.5 py-1 bg-[#064E3B] border border-[#10B981] text-[#A7F3D0] text-[10.5px] flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>DOWNLOAD BRIDGE (.PY)</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-[#CBD5E1] leading-relaxed">
                      Personal {isExness ? 'Exness' : 'AvaFutures'} accounts execute natively through MetaTrader 5. Download the bridge script, run it beside your logged-in MT5 desktop terminal with <code className="text-[#38BDF8]">BRIDGE_TOKEN</code> set, and click Connect to pull real equity, margin, positions, and execute live orders directly from this terminal.
                    </p>
                    {bridgeToken && (
                      <div className="p-2 bg-[#11151B] border border-[#38BDF8] flex items-center justify-between gap-2">
                        <span className="text-[#FFD400] break-all text-[10.5px]">BRIDGE_TOKEN={bridgeToken}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(bridgeToken);
                            setFeedback({ ok: true, text: 'Bridge token copied.' });
                          }}
                          className="px-2 py-1 bg-[#0C4A6E] text-[#BAE6FD] text-[10px] flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          COPY
                        </button>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {(selectedProvider === 'ALPACA_PAPER' || selectedProvider === 'ALPACA_LIVE') && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                      ALPACA API KEY ID
                    </label>
                    <input
                      type="text"
                      value={alpacaKey}
                      onChange={(e) => setAlpacaKey(e.target.value)}
                      placeholder={brokerStatus?.maskedKey || 'PK...'}
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                      ALPACA SECRET KEY
                    </label>
                    <input
                      type="password"
                      value={alpacaSecret}
                      onChange={(e) => setAlpacaSecret(e.target.value)}
                      placeholder="••••••••••••••••••••••••"
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  Credentials stay strictly on the server (or in <code className="text-[#38BDF8]">ALPACA_API_KEY</code> / <code className="text-[#38BDF8]">ALPACA_API_SECRET</code> env secrets). Supports Equities, ETFs, and attached SL/TP bracket orders.
                </p>
              </>
            )}

            {selectedProvider === 'IBKR_GATEWAY' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                      IBKR CLIENT PORTAL GATEWAY URL
                    </label>
                    <input
                      type="text"
                      value={ibkrUrl}
                      onChange={(e) => setIbkrUrl(e.target.value)}
                      placeholder="https://localhost:5000"
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                      IBKR ACCOUNT ID (U… LIVE / DU… PAPER)
                    </label>
                    <input
                      type="text"
                      value={ibkrAccountId}
                      onChange={(e) => setIbkrAccountId(e.target.value)}
                      placeholder="U1234567 or DU1234567"
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                    />
                  </div>
                </div>
                <div className="p-3 bg-[#0D1117] border border-[#2A313D] text-[11.5px] text-[#CBD5E1] space-y-1">
                  <p className="text-[#38BDF8] font-bold">MULTI-ASSET IBKR EXECUTION (EQUITIES, FUTURES &amp; OPTIONS)</p>
                  <p>1. Launch the official IBKR Client Portal Gateway and sign in via IBKR SSO on port 5000.</p>
                  <p>2. Orders auto-resolve contract <code className="text-[#FFD400]">conid</code> via <code className="text-[#E5E7EB]">/v1/api/iserver/secdef/search</code> for <code className="text-[#4AF6C3]">STK</code>, <code className="text-[#4AF6C3]">FUT</code>, and <code className="text-[#4AF6C3]">OPT</code> (or enter an exact option/futures conid in the Algo ticket) with real bracket orders, cancellations, and margin metrics.</p>
                </div>
              </>
            )}

            {(selectedProvider === 'OANDA_PRACTICE' || selectedProvider === 'OANDA_LIVE') && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                      OANDA v20 {selectedProvider === 'OANDA_LIVE' ? 'LIVE' : 'PRACTICE'} ACCOUNT ID
                    </label>
                    <input
                      type="text"
                      value={oandaAccountId}
                      onChange={(e) => setOandaAccountId(e.target.value)}
                      placeholder={selectedProvider === 'OANDA_LIVE' ? '001-001-12345678-001' : '101-001-12345678-001'}
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">
                      OANDA PERSONAL ACCESS TOKEN
                    </label>
                    <input
                      type="password"
                      value={oandaToken}
                      onChange={(e) => setOandaToken(e.target.value)}
                      placeholder="Paste API Token"
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400] focus:outline-none focus:border-[#FF9900]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  Connects strictly to{' '}
                  <code className="text-[#38BDF8]">
                    {selectedProvider === 'OANDA_LIVE'
                      ? 'https://api-fxtrade.oanda.com'
                      : 'https://api-fxpractice.oanda.com'}
                  </code>{' '}
                  from the server. Tokens stay in server memory and clear from the browser immediately after submission.
                </p>
              </>
            )}

            {selectedProvider === 'RITHMIC_FEED' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">RITHMIC SYSTEM</label>
                    <select
                      value={rithmicSystem}
                      onChange={(e) => setRithmicSystem(e.target.value)}
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400]"
                    >
                      <option value="Apex - Rithmic">Apex Trader (Rithmic)</option>
                      <option value="Topstep - Rithmic">Topstep (Rithmic)</option>
                      <option value="FundedNext - Rithmic">FundedNext Futures (Rithmic)</option>
                      <option value="Rithmic Paper Trading">Rithmic Paper Trading</option>
                      <option value="Rithmic 01 (Live Chicago)">Rithmic 01 (Live Chicago)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">RITHMIC USER ID</label>
                    <input
                      type="text"
                      value={rithmicUser}
                      onChange={(e) => setRithmicUser(e.target.value)}
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">RITHMIC PASSWORD</label>
                    <input
                      type="password"
                      value={rithmicPassword}
                      onChange={(e) => setRithmicPassword(e.target.value)}
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#FFD400]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-[#CBD5E1] mb-1 font-bold">R | PROTOCOL BRIDGE URL</label>
                    <input
                      type="text"
                      value={rithmicGatewayUrl}
                      onChange={(e) => setRithmicGatewayUrl(e.target.value)}
                      placeholder="https://localhost:8765"
                      className="w-full bg-[#11151B] border border-[#3B4454] px-2.5 py-2 text-[#38BDF8]"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={generateBridgeToken}
                    disabled={tokenBusy}
                    className="bb-keycap px-2.5 py-1 bg-[#1B1409] border border-[#FF9900] text-[#FFD400] text-[10.5px] cursor-pointer"
                  >
                    {tokenBusy ? 'GENERATING...' : 'GENERATE TOKEN'}
                  </button>
                  {(['PYTHON', 'NODE'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setBridgeLang(lang)}
                      className={`px-2 py-1 text-[10.5px] border cursor-pointer ${
                        bridgeLang === lang ? 'bg-[#FF9900] text-black font-bold border-[#FFD400]' : 'bg-[#11151B] text-[#CBD5E1] border-[#3B4454]'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `iridium663_rithmic_bridge.${bridgeLang === 'PYTHON' ? 'py' : 'mjs'}`,
                        rithmicBridgeScript
                      )
                    }
                    className="bb-keycap px-2.5 py-1 bg-[#064E3B] border border-[#10B981] text-[#A7F3D0] text-[10.5px] flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    DOWNLOAD
                  </button>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={connecting}
              className="bb-keycap px-5 py-2.5 bg-[#FF9900] hover:bg-[#FFA928] disabled:opacity-50 text-black font-bold text-xs tracking-wide cursor-pointer"
            >
              {connecting ? 'VERIFYING HANDSHAKE...' : `CONNECT & ACTIVATE ${selectedProvider}`}
            </button>

            {feedback && (
              <div
                className={`p-2.5 border text-[11.5px] ${
                  feedback.ok
                    ? 'border-[#00D26A] bg-[#052E16] text-[#86EFAC]'
                    : 'border-[#FF433D] bg-[#3B0A0A] text-[#FECACA]'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </form>

          {/* Unified Broker Scaling Matrix */}
          <div className="border-t border-[#1E242E] pt-3">
            <div className="flex items-center gap-2 mb-2">
              <Globe className="w-3.5 h-3.5 text-[#38BDF8]" />
              <h3 className="font-display text-xs font-bold text-[#FF9900] tracking-wider uppercase">
                Supported Execution Venues
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[10.5px] border-collapse">
                <thead>
                  <tr className="bg-[#11151B] text-[#CBD5E1] border-b border-[#2A313D]">
                    <th className="py-1.5 px-2 text-left">BROKER</th>
                    <th className="py-1.5 px-2 text-left">ASSETS</th>
                    <th className="py-1.5 px-2 text-left">EXECUTION</th>
                    <th className="py-1.5 px-2 text-left">CANCEL / CLOSE</th>
                  </tr>
                </thead>
                <tbody className="text-[#E5E7EB]">
                  <tr className="border-b border-[#1A2029]">
                    <td className="py-1.5 px-2 text-[#FFD400] font-bold">Exness MT5</td>
                    <td className="py-1.5 px-2">FX, Metals, Indices</td>
                    <td className="py-1.5 px-2">Local MT5 Bridge</td>
                    <td className="py-1.5 px-2 text-[#4AF6C3]">Full Live</td>
                  </tr>
                  <tr className="border-b border-[#1A2029]">
                    <td className="py-1.5 px-2 text-[#FFD400] font-bold">AvaFutures</td>
                    <td className="py-1.5 px-2">CME/COMEX Futures</td>
                    <td className="py-1.5 px-2">Local MT5/CQG Bridge</td>
                    <td className="py-1.5 px-2 text-[#4AF6C3]">Full Live</td>
                  </tr>
                  <tr className="border-b border-[#1A2029]">
                    <td className="py-1.5 px-2 text-[#38BDF8] font-bold">Interactive Brokers</td>
                    <td className="py-1.5 px-2">Equities, Futures, Options</td>
                    <td className="py-1.5 px-2">Client Portal API + Conid</td>
                    <td className="py-1.5 px-2 text-[#4AF6C3]">Full Live</td>
                  </tr>
                  <tr className="border-b border-[#1A2029]">
                    <td className="py-1.5 px-2 text-[#FF9900] font-bold">OANDA v20</td>
                    <td className="py-1.5 px-2">Spot FX (10 Pairs)</td>
                    <td className="py-1.5 px-2">Practice &amp; Live REST</td>
                    <td className="py-1.5 px-2 text-[#4AF6C3]">Full Live</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-2 text-[#E5E7EB] font-bold">Alpaca Markets</td>
                    <td className="py-1.5 px-2">US Equities &amp; ETFs</td>
                    <td className="py-1.5 px-2">Paper &amp; Live REST v2</td>
                    <td className="py-1.5 px-2 text-[#4AF6C3]">Full Live</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
