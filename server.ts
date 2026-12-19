import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { BrokerManager } from './server/brokers';
import { UNIVERSE_ASSETS } from './server/marketData';
import { getFxOverview } from './server/fxService';
import { fetchFinancialNews, getEconomicCalendar } from './server/newsFeed';
import { generateManualPdfBuffer } from './server/manualPdf';
import { TerminalAuthManager } from './server/auth';
import type { BrokerProvider } from './src/types/quant';

const PORT = Number(process.env.PORT || 3000);
const SYMBOL_REGEX = /^[A-Z0-9.\-]{1,14}$/;
const VALID_TIMEFRAMES = new Set(['1D', '1H', '15M']);
const VALID_PROVIDERS = new Set<BrokerProvider>([
  'SIMULATOR',
  'ALPACA_PAPER',
  'ALPACA_LIVE',
  'IBKR_GATEWAY',
  'RITHMIC_FEED',
  'OANDA_PRACTICE',
  'OANDA_LIVE',
  'EXNESS_MT5',
  'AVA_FUTURES',
]);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '512kb' }));

  const terminalAuth = new TerminalAuthManager();
  const broker = new BrokerManager();
  const sseClients = new Set<express.Response>();

  const getClientKey = (req: express.Request) =>
    String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();

  // Terminal Authentication Routes (server-side scrypt hash + Bearer token in memory)
  app.get('/api/auth/status', (req, res) => {
    res.json({
      configured: terminalAuth.isConfigured(),
      source: terminalAuth.getSource(),
      authenticated: terminalAuth.isAuthenticated(req.headers.authorization),
    });
  });

  app.post('/api/auth/setup', async (req, res) => {
    try {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const result = await terminalAuth.setupFirstPassword(password);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ token: result.token, expiresAt: result.expiresAt, source: terminalAuth.getSource() });
    } catch {
      res.status(500).json({ error: 'Failed to configure password' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const result = await terminalAuth.login(password, getClientKey(req));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error, retryAfterSec: result.retryAfterSec });
        return;
      }
      res.json({ token: result.token, expiresAt: result.expiresAt, source: terminalAuth.getSource() });
    } catch {
      res.status(500).json({ error: 'Login verification failed' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    terminalAuth.revokeSession(req.headers.authorization);
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', terminalAuth.requireAuth, async (req, res) => {
    try {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      const result = await terminalAuth.changePassword(currentPassword, newPassword, getClientKey(req));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ token: result.token, expiresAt: result.expiresAt });
    } catch {
      res.status(500).json({ error: 'Password update failed' });
    }
  });

  // Require valid Bearer session token on all broker endpoints (external ingest routes keep their own bridge Bearer token)
  app.use('/api/broker', (req, res, next) => {
    if (req.path === '/rithmic/ingest' || req.path === '/bridge/ingest') {
      next();
      return;
    }
    terminalAuth.requireAuth(req, res, next);
  });

  // Broadcast live ticks every 900ms to connected SSE terminal clients
  setInterval(() => {
    const ticks = broker.stepSimulatorTicks();
    if (sseClients.size === 0) return;
    const payload = `data: ${JSON.stringify({ type: 'quotes', ticks, ts: Date.now() })}\n\n`;
    for (const res of sseClients) {
      res.write(payload);
    }
  }, 900);

  // Market Universe & Historical Bars
  app.get('/api/market/universe', (_req, res) => {
    res.json({ assets: UNIVERSE_ASSETS, quotes: broker.getSimulatorQuotes() });
  });

  app.get('/api/fx/overview', async (_req, res) => {
    try {
      const overview = await getFxOverview();
      res.json(overview);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'FX overview unavailable' });
    }
  });

  app.get('/api/market/bars', async (req, res) => {
    const rawSymbol = String(req.query.symbol || 'SPY').toUpperCase();
    const rawTf = String(req.query.timeframe || '1D').toUpperCase();
    const rawLimit = Number(req.query.limit || 400);

    if (!SYMBOL_REGEX.test(rawSymbol)) {
      res.status(400).json({ error: 'Invalid ticker symbol format' });
      return;
    }
    const timeframe = VALID_TIMEFRAMES.has(rawTf) ? (rawTf as '1D' | '1H' | '15M') : '1D';
    const limit = Math.max(50, Math.min(1000, Number.isFinite(rawLimit) ? rawLimit : 400));

    try {
      const data = await broker.getHistoricalBars(rawSymbol, timeframe, limit);
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load bars' });
    }
  });

  // Live Financial News Wire (Free RSS Aggregation) & Macro Calendar
  app.get('/api/news', async (req, res) => {
    const refresh = req.query.refresh === '1';
    try {
      const data = await fetchFinancialNews(refresh);
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'News feed error' });
    }
  });

  app.get('/api/news/calendar', (_req, res) => {
    res.json({ events: getEconomicCalendar() });
  });

  // Live L1 Quote Stream (SSE)
  app.get('/api/stream/quotes', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initial = broker.getSimulatorQuotes();
    res.write(`data: ${JSON.stringify({ type: 'quotes', ticks: initial, ts: Date.now() })}\n\n`);

    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // Broker Status, Connect, Positions, Orders, & Paper Funding
  app.get('/api/broker/status', async (_req, res) => {
    const status = await broker.getStatus();
    res.json(status);
  });

  app.post('/api/broker/connect', async (req, res) => {
    const body = req.body ?? {};
    const provider = String(body.provider || 'SIMULATOR') as BrokerProvider;
    if (!VALID_PROVIDERS.has(provider)) {
      res.status(400).json({ error: 'Invalid broker provider' });
      return;
    }

    try {
      const status = await broker.connect({
        provider,
        alpacaKey: typeof body.alpacaKey === 'string' ? body.alpacaKey : undefined,
        alpacaSecret: typeof body.alpacaSecret === 'string' ? body.alpacaSecret : undefined,
        alpacaEnv: body.alpacaEnv === 'live' ? 'live' : 'paper',
        ibkrGatewayUrl: typeof body.ibkrGatewayUrl === 'string' ? body.ibkrGatewayUrl : undefined,
        ibkrAccountId: typeof body.ibkrAccountId === 'string' ? body.ibkrAccountId : undefined,
        rithmicSystem: typeof body.rithmicSystem === 'string' ? body.rithmicSystem : undefined,
        rithmicUser: typeof body.rithmicUser === 'string' ? body.rithmicUser : undefined,
        rithmicPassword: typeof body.rithmicPassword === 'string' ? body.rithmicPassword : undefined,
        rithmicGatewayUrl: typeof body.rithmicGatewayUrl === 'string' ? body.rithmicGatewayUrl : undefined,
        oandaToken: typeof body.oandaToken === 'string' ? body.oandaToken : undefined,
        oandaAccountId: typeof body.oandaAccountId === 'string' ? body.oandaAccountId : undefined,
        oandaEnv: body.oandaEnv === 'live' ? 'live' : 'practice',
        exnessServer: typeof body.exnessServer === 'string' ? body.exnessServer : undefined,
        exnessLogin: typeof body.exnessLogin === 'string' ? body.exnessLogin : undefined,
        exnessPassword: typeof body.exnessPassword === 'string' ? body.exnessPassword : undefined,
        exnessBridgeUrl: typeof body.exnessBridgeUrl === 'string' ? body.exnessBridgeUrl : undefined,
        avaPlatform: typeof body.avaPlatform === 'string' ? body.avaPlatform : undefined,
        avaLogin: typeof body.avaLogin === 'string' ? body.avaLogin : undefined,
        avaPassword: typeof body.avaPassword === 'string' ? body.avaPassword : undefined,
        avaBridgeUrl: typeof body.avaBridgeUrl === 'string' ? body.avaBridgeUrl : undefined,
      });
      res.json(status);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Broker connection failed' });
    }
  });

  app.post('/api/broker/rithmic/token', (_req, res) => {
    const token = broker.rotateRithmicIngestToken();
    res.json({ token });
  });

  app.post('/api/broker/bridge/token', (_req, res) => {
    const token = broker.rotateRithmicIngestToken();
    res.json({ token });
  });

  const handleBridgeIngest = (req: express.Request, res: express.Response) => {
    if (!broker.verifyRithmicIngestToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Unauthorized: valid Bearer Rithmic ingest token required' });
      return;
    }
    const rawTicks = Array.isArray(req.body?.ticks) ? req.body.ticks : null;
    if (!rawTicks || rawTicks.length === 0) {
      res.status(400).json({ error: 'Request body must include a non-empty ticks array' });
      return;
    }
    const sanitized: {
      symbol: string;
      last: number;
      bid?: number;
      ask?: number;
      bidSize?: number;
      askSize?: number;
      volume?: number;
      vwap?: number;
    }[] = [];
    for (const item of rawTicks.slice(0, 50)) {
      const sym = typeof item?.symbol === 'string' ? item.symbol.toUpperCase().trim() : '';
      const last = Number(item?.last);
      if (!SYMBOL_REGEX.test(sym) || !Number.isFinite(last) || last <= 0) continue;
      sanitized.push({
        symbol: sym,
        last,
        bid: item?.bid !== undefined ? Number(item.bid) : undefined,
        ask: item?.ask !== undefined ? Number(item.ask) : undefined,
        bidSize: item?.bidSize !== undefined ? Number(item.bidSize) : undefined,
        askSize: item?.askSize !== undefined ? Number(item.askSize) : undefined,
        volume: item?.volume !== undefined ? Number(item.volume) : undefined,
        vwap: item?.vwap !== undefined ? Number(item.vwap) : undefined,
      });
    }
    if (sanitized.length === 0) {
      res.status(400).json({ error: 'No valid ticks found in payload' });
      return;
    }

    const accepted = broker.ingestRithmicTicks(sanitized);
    if (accepted.length > 0 && sseClients.size > 0) {
      const payload = `data: ${JSON.stringify({ type: 'quotes', ticks: accepted, ts: Date.now() })}\n\n`;
      for (const client of sseClients) {
        client.write(payload);
      }
    }
    res.json({ accepted: accepted.length });
  };

  app.post('/api/broker/rithmic/ingest', handleBridgeIngest);
  app.post('/api/broker/bridge/ingest', handleBridgeIngest);


  app.get('/api/broker/paper/transfers', (_req, res) => {
    res.json({ transfers: broker.getPaperTransfers() });
  });

  app.get('/api/broker/paper/guardrails', (_req, res) => {
    res.json({ guardrails: broker.getGuardrails() });
  });

  app.post('/api/broker/paper/guardrails', (req, res) => {
    const body = req.body ?? {};
    const patch: {
      enabled?: boolean;
      maxDailyLossUsd?: number;
      maxTrailingDrawdownUsd?: number;
      autoFlattenOnBreach?: boolean;
      unlock?: boolean;
    } = {};

    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (typeof body.autoFlattenOnBreach === 'boolean') patch.autoFlattenOnBreach = body.autoFlattenOnBreach;
    if (typeof body.unlock === 'boolean') patch.unlock = body.unlock;
    if (body.maxDailyLossUsd !== undefined) {
      const v = Number(body.maxDailyLossUsd);
      if (!Number.isFinite(v) || v < 0 || v > 10_000_000) {
        res.status(400).json({ error: 'Invalid maxDailyLossUsd' });
        return;
      }
      patch.maxDailyLossUsd = v;
    }
    if (body.maxTrailingDrawdownUsd !== undefined) {
      const v = Number(body.maxTrailingDrawdownUsd);
      if (!Number.isFinite(v) || v < 0 || v > 10_000_000) {
        res.status(400).json({ error: 'Invalid maxTrailingDrawdownUsd' });
        return;
      }
      patch.maxTrailingDrawdownUsd = v;
    }

    const guardrails = broker.updateGuardrails(patch);
    res.json({ guardrails });
  });

  app.get('/api/broker/paper/journal', (_req, res) => {
    res.json({ entries: broker.getJournal() });
  });

  app.post('/api/broker/paper/journal', (req, res) => {
    const body = req.body ?? {};
    const symbol = body.symbol ? String(body.symbol).toUpperCase().trim() : undefined;
    if (symbol && !SYMBOL_REGEX.test(symbol)) {
      res.status(400).json({ error: 'Invalid journal symbol' });
      return;
    }
    const allowedSessions = new Set(['NY_OPEN', 'NY_PM', 'LONDON', 'OVERNIGHT']);
    const sessionTag = allowedSessions.has(String(body.sessionTag))
      ? (String(body.sessionTag) as 'NY_OPEN' | 'NY_PM' | 'LONDON' | 'OVERNIGHT')
      : undefined;

    const entries = broker.upsertJournalEntry({
      id: typeof body.id === 'string' ? body.id.slice(0, 64) : undefined,
      symbol,
      side: body.side === 'SHORT' ? 'SHORT' : body.side === 'LONG' ? 'LONG' : undefined,
      qty: body.qty !== undefined && Number.isFinite(Number(body.qty)) ? Number(body.qty) : undefined,
      entryPrice: body.entryPrice !== undefined && Number.isFinite(Number(body.entryPrice)) ? Number(body.entryPrice) : undefined,
      exitPrice: body.exitPrice !== undefined && Number.isFinite(Number(body.exitPrice)) ? Number(body.exitPrice) : undefined,
      pnl: body.pnl !== undefined && Number.isFinite(Number(body.pnl)) ? Number(body.pnl) : undefined,
      rMultiple: body.rMultiple !== undefined && Number.isFinite(Number(body.rMultiple)) ? Number(body.rMultiple) : undefined,
      setupTag: typeof body.setupTag === 'string' ? body.setupTag : undefined,
      sessionTag,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    });
    res.json({ entries });
  });

  app.post('/api/broker/paper/funds', async (req, res) => {
    const body = req.body ?? {};
    const action = String(body.action || '').toUpperCase();
    const amount = Number(body.amount);
    const note = typeof body.note === 'string' ? body.note.slice(0, 100) : undefined;

    if (action !== 'DEPOSIT' && action !== 'WITHDRAWAL' && action !== 'RESET') {
      res.status(400).json({ error: 'Invalid funding action' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 50_000_000) {
      res.status(400).json({ error: 'Amount must be between $1 and $50,000,000' });
      return;
    }

    try {
      const result = broker.managePaperFunds(action, amount, note);
      const status = await result.statusPromise;
      res.json({ status, transfers: result.transfers });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Funding operation failed' });
    }
  });

  app.get('/api/broker/positions', async (_req, res) => {
    const positions = await broker.getPositions();
    res.json({ positions });
  });

  app.post('/api/broker/positions/flatten', async (_req, res) => {
    try {
      const closed = await broker.flattenAllPositions();
      res.json({ closed });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Flatten failed' });
    }
  });

  app.post('/api/broker/positions/:symbol/close', async (req, res) => {
    const symbol = String(req.params.symbol || '').toUpperCase();
    if (!SYMBOL_REGEX.test(symbol)) {
      res.status(400).json({ error: 'Invalid ticker symbol' });
      return;
    }
    try {
      const order = await broker.closePosition(symbol);
      res.json({ order });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Close position failed' });
    }
  });

  app.get('/api/broker/orders', async (_req, res) => {
    const orders = await broker.getOrders();
    res.json({ orders });
  });

  app.delete('/api/broker/orders/:id', async (req, res) => {
    const orderId = String(req.params.id || '').slice(0, 64);
    try {
      const order = await broker.cancelOrder(orderId);
      res.json({ order });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cancel failed' });
    }
  });

  app.post('/api/broker/orders/cancel-all', async (_req, res) => {
    try {
      const cancelled = await broker.cancelAllWorkingOrders();
      res.json({ cancelled });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cancel all failed' });
    }
  });

  app.patch('/api/broker/orders/:id', (req, res) => {
    const orderId = String(req.params.id || '').slice(0, 64);
    const body = req.body ?? {};
    const stopPrice = body.stopPrice !== undefined ? Number(body.stopPrice) : undefined;
    const limitPrice = body.limitPrice !== undefined ? Number(body.limitPrice) : undefined;
    if (stopPrice !== undefined && (!Number.isFinite(stopPrice) || stopPrice <= 0)) {
      res.status(400).json({ error: 'Invalid stopPrice' });
      return;
    }
    if (limitPrice !== undefined && (!Number.isFinite(limitPrice) || limitPrice <= 0)) {
      res.status(400).json({ error: 'Invalid limitPrice' });
      return;
    }
    try {
      const order = broker.modifyOrderPrice(orderId, { stopPrice, limitPrice });
      res.json({ order });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Modify failed' });
    }
  });

  app.post('/api/broker/orders', async (req, res) => {
    const body = req.body ?? {};
    const symbol = String(body.symbol || '').toUpperCase().trim();
    const side = String(body.side || '').toUpperCase();
    const orderType = String(body.orderType || 'MARKET').toUpperCase();
    const qty = Number(body.qty);
    const limitPrice = body.limitPrice !== undefined ? Number(body.limitPrice) : undefined;
    const stopPrice = body.stopPrice !== undefined ? Number(body.stopPrice) : undefined;
    const stopLossPrice = body.stopLossPrice !== undefined ? Number(body.stopLossPrice) : undefined;
    const takeProfitPrice = body.takeProfitPrice !== undefined ? Number(body.takeProfitPrice) : undefined;
    const algoId = typeof body.algoId === 'string' ? body.algoId.slice(0, 48) : undefined;

    if (!SYMBOL_REGEX.test(symbol)) {
      res.status(400).json({ error: 'Invalid ticker symbol' });
      return;
    }
    if (side !== 'BUY' && side !== 'SELL') {
      res.status(400).json({ error: 'Side must be BUY or SELL' });
      return;
    }
    if (orderType !== 'MARKET' && orderType !== 'LIMIT' && orderType !== 'STOP') {
      res.status(400).json({ error: 'Invalid orderType' });
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1_000_000) {
      res.status(400).json({ error: 'Quantity must be a positive finite number' });
      return;
    }
    if (limitPrice !== undefined && (!Number.isFinite(limitPrice) || limitPrice <= 0)) {
      res.status(400).json({ error: 'Invalid limitPrice' });
      return;
    }
    if (stopPrice !== undefined && (!Number.isFinite(stopPrice) || stopPrice <= 0)) {
      res.status(400).json({ error: 'Invalid stopPrice' });
      return;
    }
    if (stopLossPrice !== undefined && (!Number.isFinite(stopLossPrice) || stopLossPrice <= 0)) {
      res.status(400).json({ error: 'Invalid stopLossPrice' });
      return;
    }
    if (takeProfitPrice !== undefined && (!Number.isFinite(takeProfitPrice) || takeProfitPrice <= 0)) {
      res.status(400).json({ error: 'Invalid takeProfitPrice' });
      return;
    }

    const rawAssetClass = String(body.assetClass || '').toUpperCase();
    const assetClass = ['STK', 'FUT', 'OPT', 'FX'].includes(rawAssetClass)
      ? (rawAssetClass as 'STK' | 'FUT' | 'OPT' | 'FX')
      : undefined;
    const conid = body.conid !== undefined ? Number(body.conid) : undefined;
    const liveConfirmed = body.liveConfirmed === true;

    if (conid !== undefined && (!Number.isInteger(conid) || conid <= 0)) {
      res.status(400).json({ error: 'Invalid IBKR contract conid' });
      return;
    }

    try {
      const order = await broker.placeOrder({
        symbol,
        side,
        qty,
        orderType,
        limitPrice,
        stopPrice,
        algoId,
        stopLossPrice,
        takeProfitPrice,
        assetClass,
        conid,
        liveConfirmed,
      });
      res.json({ order });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Order execution error' });
    }
  });

  // Comprehensive Operations & Reference Manual PDF download (protected)
  app.get('/api/manual/pdf', terminalAuth.requireAuth, async (_req, res) => {
    try {
      const pdfBuffer = await generateManualPdfBuffer();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="IRIDIUM663_Quant_Lab_Comprehensive_Manual.pdf"'
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to generate PDF manual' });
    }
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IRIDIUM663 Quant Lab server listening on port ${PORT}`);
  });
}

startServer();
