import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  BacktestResult,
  CashTransferRecord,
  CloudWorkspaceStatePayload,
  JournalEntry,
  StrategyConfig,
  TerminalSettings,
  TrackedPropAccount,
} from '../types/quant';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './client';

export interface CloudSavedStrategy {
  id: string;
  name: string;
  symbol: string;
  timeframe: '1D' | '1H' | '15M';
  strategyType: string;
  config: StrategyConfig;
}

export interface CloudBacktestArchive {
  id: string;
  name: string;
  symbol: string;
  timeframe: '1D' | '1H' | '15M';
  strategyType: string;
  totalReturnPct: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  winRatePct: number;
  profitFactor: number;
  totalTrades: number;
  finalEquity: number;
}

export interface CloudWorkspaceCounts {
  strategies: number;
  journal: number;
  backtests: number;
  propAccounts: number;
  ledger: number;
}

export interface CloudWorkspaceSnapshot {
  strategies: CloudSavedStrategy[];
  journal: JournalEntry[];
  backtests: CloudBacktestArchive[];
  propAccounts: TrackedPropAccount[];
  ledger: CashTransferRecord[];
  terminalSettings?: Partial<TerminalSettings>;
  workspaceState?: CloudWorkspaceStatePayload;
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

function sanitizeSymbol(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9.-]/g, '')
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'ES';
}

function clampNum(val: number, min: number, max: number, fallback = 0): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeTimeframe(tf: string): '1D' | '1H' | '15M' {
  if (tf === '1H' || tf === '15M') return tf;
  return '1D';
}

function compactConfigMap(cfg: StrategyConfig): Record<string, unknown> {
  // Keep top-level keys <= 30 per firestore.rules
  return {
    id: sanitizeId(cfg.id, 'strat'),
    name: cfg.name.slice(0, 80),
    symbol: sanitizeSymbol(cfg.symbol),
    benchmark: sanitizeSymbol(cfg.benchmark || 'SPY'),
    timeframe: sanitizeTimeframe(cfg.timeframe),
    lookbackBars: clampNum(cfg.lookbackBars, 20, 5000, 300),
    strategyType: cfg.strategyType.slice(0, 40),
    params: cfg.params,
    ...(cfg.orbConfig ? { orbConfig: cfg.orbConfig } : {}),
    ...(cfg.customRules ? { customRules: cfg.customRules } : {}),
    sizingModel: cfg.sizingModel,
    capital: clampNum(cfg.capital, 100, 100000000, 50000),
    positionSizePct: clampNum(cfg.positionSizePct, 1, 500, 100),
    targetVolPct: clampNum(cfg.targetVolPct, 1, 200, 15),
    commissionBps: clampNum(cfg.commissionBps, 0, 500, 2),
    slippageBps: clampNum(cfg.slippageBps, 0, 500, 2),
    allowShort: Boolean(cfg.allowShort),
    ...(cfg.futuresContracts !== undefined
      ? { futuresContracts: clampNum(cfg.futuresContracts, 0, 500, 1) }
      : {}),
  };
}

export async function ensureUserProfile(
  user: User,
  defaultAccountSize = 50000
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Trader').slice(0, 80);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        ...(user.email ? { email: user.email.slice(0, 160) } : {}),
        defaultAccountSize: clampNum(defaultAccountSize, 0, 100000000, 50000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        ...(user.email ? { email: user.email.slice(0, 160) } : {}),
        defaultAccountSize: clampNum(defaultAccountSize, 0, 100000000, 50000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveSettingsToCloud(
  user: User,
  settings: TerminalSettings
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const cleanSettings: TerminalSettings = {
      defaultSymbol: sanitizeSymbol(settings.defaultSymbol),
      defaultTimeframe: sanitizeTimeframe(settings.defaultTimeframe),
      tapeSpeed:
        settings.tapeSpeed === 'SLOW' || settings.tapeSpeed === 'FAST'
          ? settings.tapeSpeed
          : 'NORMAL',
      uiDensity: settings.uiDensity === 'STANDARD' ? 'STANDARD' : 'COMPACT',
      domLevels: settings.domLevels === 11 || settings.domLevels === 21 ? settings.domLevels : 15,
      whaleThreshold: clampNum(settings.whaleThreshold, 5, 200, 25),
      defaultOrderQty: clampNum(settings.defaultOrderQty, 1, 100, 1),
      defaultSlTicks: clampNum(settings.defaultSlTicks, 1, 200, 8),
      defaultTpTicks: clampNum(settings.defaultTpTicks, 1, 400, 16),
      defaultRiskUsd: clampNum(settings.defaultRiskUsd, 25, 100000, 350),
      hotkeysEnabled: Boolean(settings.hotkeysEnabled),
      autoBreakevenR: clampNum(settings.autoBreakevenR ?? 0, 0, 20, 0),
      trailingStopTicks: clampNum(settings.trailingStopTicks ?? 0, 0, 500, 0),
      newsBlackoutEnabled: settings.newsBlackoutEnabled !== false,
      newsBlackoutMinutesBefore: clampNum(settings.newsBlackoutMinutesBefore ?? 15, 1, 120, 15),
      newsBlackoutMinutesAfter: clampNum(settings.newsBlackoutMinutesAfter ?? 15, 1, 120, 15),
      newsAutoFlatten: Boolean(settings.newsAutoFlatten),
    };
    if (!snap.exists()) {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'Trader').slice(0, 80);
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        ...(user.email ? { email: user.email.slice(0, 160) } : {}),
        terminalSettings: cleanSettings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        terminalSettings: cleanSettings,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveWorkspaceStateToCloud(
  user: User,
  state: CloudWorkspaceStatePayload
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);

    // Compact saved maps to stay safely below Firestore 1MB doc limit
    const compactLevels: Record<string, number[]> = {};
    if (state.savedLevels) {
      Object.entries(state.savedLevels)
        .slice(0, 60)
        .forEach(([sym, lvls]) => {
          compactLevels[sanitizeSymbol(sym)] = lvls
            .filter((n) => Number.isFinite(n) && n > 0)
            .slice(0, 25);
        });
    }
    const compactReflections: Record<string, string> = {};
    if (state.reflections) {
      Object.entries(state.reflections)
        .slice(0, 60)
        .forEach(([day, txt]) => {
          compactReflections[String(day).slice(0, 16)] = String(txt || '').slice(0, 2000);
        });
    }
    const workspaceState: CloudWorkspaceStatePayload = {
      savedLevels: compactLevels,
      reflections: compactReflections,
      watchlists: (state.watchlists ?? []).slice(0, 20).map((w) => ({
        id: sanitizeId(w.id, 'wl'),
        name: String(w.name || 'Watchlist').slice(0, 32),
        symbols: w.symbols.slice(0, 40).map(sanitizeSymbol),
        ...(w.builtIn ? { builtIn: true } : {}),
      })),
      alerts: (state.alerts ?? []).slice(0, 40),
      presets: (state.presets ?? []).slice(0, 20),
      updatedAtMs: Date.now(),
    };

    if (!snap.exists()) {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'Trader').slice(0, 80);
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        ...(user.email ? { email: user.email.slice(0, 160) } : {}),
        workspaceState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        workspaceState,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveStrategyToCloud(
  userId: string,
  cfg: StrategyConfig
): Promise<string> {
  const id = sanitizeId(cfg.id || `strat-${cfg.symbol}-${cfg.strategyType}`, 'strat');
  const path = `users/${userId}/strategies/${id}`;
  try {
    const ref = doc(db, 'users', userId, 'strategies', id);
    const snap = await getDoc(ref);
    const payload = {
      name: (cfg.name || `${cfg.symbol} ${cfg.strategyType}`).slice(0, 80),
      symbol: sanitizeSymbol(cfg.symbol),
      timeframe: sanitizeTimeframe(cfg.timeframe),
      strategyType: cfg.strategyType.slice(0, 40),
      config: compactConfigMap(cfg),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: userId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStrategyFromCloud(
  userId: string,
  strategyId: string
): Promise<void> {
  const id = sanitizeId(strategyId, 'strat');
  const path = `users/${userId}/strategies/${id}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'strategies', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveJournalEntryToCloud(
  userId: string,
  entry: JournalEntry
): Promise<string> {
  const id = sanitizeId(entry.id, 'jrn');
  const path = `users/${userId}/journal/${id}`;
  try {
    const ref = doc(db, 'users', userId, 'journal', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        setupTag: (entry.setupTag || '').slice(0, 48),
        sessionTag: entry.sessionTag,
        notes: (entry.notes || '').slice(0, 600),
        rMultiple: clampNum(entry.rMultiple, -1000, 1000, 0),
        pnl: clampNum(entry.pnl, -100000000, 100000000, 0),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        symbol: sanitizeSymbol(entry.symbol),
        side: entry.side === 'SHORT' ? 'SHORT' : 'LONG',
        qty: clampNum(entry.qty, 0.0001, 1000000, 1),
        entryPrice: clampNum(entry.entryPrice, 0, 10000000, 0),
        exitPrice: clampNum(entry.exitPrice, 0, 10000000, 0),
        pnl: clampNum(entry.pnl, -100000000, 100000000, 0),
        rMultiple: clampNum(entry.rMultiple, -1000, 1000, 0),
        setupTag: (entry.setupTag || '').slice(0, 48),
        sessionTag: entry.sessionTag,
        notes: (entry.notes || '').slice(0, 600),
        source:
          entry.source === 'AUTO_EXEC' || entry.source === 'REPLAY'
            ? entry.source
            : 'MANUAL',
        tradeTimeMs: clampNum(entry.timestamp || Date.now(), 0, 9e15, Date.now()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function archiveBacktestToCloud(
  userId: string,
  result: BacktestResult
): Promise<string> {
  const id = sanitizeId(result.id || `bt-${Date.now()}`, 'bt');
  const path = `users/${userId}/backtests/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'backtests', id), {
      ownerId: userId,
      name: (result.config.name || `${result.config.symbol} Backtest`).slice(0, 80),
      symbol: sanitizeSymbol(result.config.symbol),
      timeframe: sanitizeTimeframe(result.config.timeframe),
      strategyType: result.config.strategyType.slice(0, 40),
      totalReturnPct: clampNum(result.metrics.totalReturnPct, -100000, 1000000, 0),
      sharpeRatio: clampNum(result.metrics.sharpeRatio, -100, 100, 0),
      maxDrawdownPct: clampNum(result.metrics.maxDrawdownPct, -1000, 1000, 0),
      winRatePct: clampNum(result.metrics.winRatePct, 0, 100, 0),
      profitFactor: clampNum(result.metrics.profitFactor, 0, 10000, 0),
      totalTrades: clampNum(result.metrics.totalTrades, 0, 1000000, 0),
      finalEquity: clampNum(result.metrics.finalEquity, -1e9, 1e10, 0),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function savePropAccountToCloud(
  userId: string,
  account: TrackedPropAccount
): Promise<string> {
  const id = sanitizeId(account.id, 'prop');
  const path = `users/${userId}/propAccounts/${id}`;
  try {
    const ref = doc(db, 'users', userId, 'propAccounts', id);
    const snap = await getDoc(ref);
    const payload = {
      firmName: (account.firmName || 'Prop Firm').slice(0, 48),
      label: (account.label || 'Account').slice(0, 64),
      phase:
        account.phase === 'PA' || account.phase === 'FUNDED'
          ? account.phase
          : 'EVAL',
      accountSize: clampNum(account.accountSize, 1, 10000000, 50000),
      currentBalance: clampNum(account.currentBalance, 0, 100000000, 50000),
      highWaterMark: clampNum(account.highWaterMark, 0, 100000000, 50000),
      profitTarget: clampNum(account.profitTarget, 0, 10000000, 3000),
      maxDrawdown: clampNum(account.maxDrawdown, 0, 10000000, 2500),
      dailyLossLimit: clampNum(account.dailyLossLimit, 0, 10000000, 0),
      bestDayPnl: clampNum(account.bestDayPnl, -10000000, 10000000, 0),
      consistencyPct: clampNum(account.consistencyPct, 0, 100, 30),
      tradingDays: clampNum(account.tradingDays, 0, 10000, 0),
      minTradingDays: clampNum(account.minTradingDays, 0, 1000, 5),
      copyGroup: (account.copyGroup || 'GROUP-A').slice(0, 32),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: userId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePropAccountFromCloud(
  userId: string,
  accountId: string
): Promise<void> {
  const id = sanitizeId(accountId, 'prop');
  const path = `users/${userId}/propAccounts/${id}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'propAccounts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveLedgerEventToCloud(
  userId: string,
  ev: CashTransferRecord
): Promise<string> {
  const id = sanitizeId(ev.id, 'ldg');
  const path = `users/${userId}/ledger/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'ledger', id), {
      ownerId: userId,
      eventType:
        ev.type === 'DEPOSIT' || ev.type === 'WITHDRAWAL' || ev.type === 'RESET'
          ? ev.type
          : 'SNAPSHOT',
      amount: clampNum(ev.amount, -100000000, 100000000, 0),
      equityAfter: clampNum(ev.balanceAfter, 0, 100000000, 0),
      note: (ev.note || '').slice(0, 160),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchCloudWorkspace(
  userId: string
): Promise<CloudWorkspaceSnapshot> {
  const basePath = `users/${userId}`;
  try {
    const [profileSnap, stratSnap, jrnSnap, btSnap, propSnap, ldgSnap] = await Promise.all([
      getDoc(doc(db, 'users', userId)),
      getDocs(
        query(
          collection(db, 'users', userId, 'strategies'),
          where('ownerId', '==', userId),
          orderBy('updatedAt', 'desc'),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', userId, 'journal'),
          where('ownerId', '==', userId),
          orderBy('tradeTimeMs', 'desc'),
          limit(100)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', userId, 'backtests'),
          where('ownerId', '==', userId),
          orderBy('createdAt', 'desc'),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', userId, 'propAccounts'),
          where('ownerId', '==', userId),
          orderBy('updatedAt', 'desc'),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', userId, 'ledger'),
          where('ownerId', '==', userId),
          orderBy('createdAt', 'desc'),
          limit(50)
        )
      ),
    ]);

    const strategies: CloudSavedStrategy[] = stratSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || d.id),
        symbol: String(data.symbol || 'ES'),
        timeframe: sanitizeTimeframe(String(data.timeframe || '1D')),
        strategyType: String(data.strategyType || 'EMA_CROSSOVER'),
        config: data.config as StrategyConfig,
      };
    });

    const journal: JournalEntry[] = jrnSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        timestamp: Number(data.tradeTimeMs || Date.now()),
        symbol: String(data.symbol || 'ES'),
        side: data.side === 'SHORT' ? 'SHORT' : 'LONG',
        qty: Number(data.qty || 1),
        entryPrice: Number(data.entryPrice || 0),
        exitPrice: Number(data.exitPrice || 0),
        pnl: Number(data.pnl || 0),
        rMultiple: Number(data.rMultiple || 0),
        setupTag: String(data.setupTag || ''),
        sessionTag:
          data.sessionTag === 'NY_PM' ||
          data.sessionTag === 'LONDON' ||
          data.sessionTag === 'OVERNIGHT'
            ? data.sessionTag
            : 'NY_OPEN',
        notes: String(data.notes || ''),
        source:
          data.source === 'AUTO_EXEC' || data.source === 'REPLAY'
            ? data.source
            : 'MANUAL',
      };
    });

    const backtests: CloudBacktestArchive[] = btSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || 'Backtest'),
        symbol: String(data.symbol || 'ES'),
        timeframe: sanitizeTimeframe(String(data.timeframe || '1D')),
        strategyType: String(data.strategyType || 'EMA_CROSSOVER'),
        totalReturnPct: Number(data.totalReturnPct || 0),
        sharpeRatio: Number(data.sharpeRatio || 0),
        maxDrawdownPct: Number(data.maxDrawdownPct || 0),
        winRatePct: Number(data.winRatePct || 0),
        profitFactor: Number(data.profitFactor || 0),
        totalTrades: Number(data.totalTrades || 0),
        finalEquity: Number(data.finalEquity || 0),
      };
    });

    const propAccounts: TrackedPropAccount[] = propSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        firmName: String(data.firmName || 'Apex Trader'),
        label: String(data.label || 'Account'),
        phase:
          data.phase === 'PA' || data.phase === 'FUNDED' ? data.phase : 'EVAL',
        accountSize: Number(data.accountSize || 50000),
        currentBalance: Number(data.currentBalance || 50000),
        highWaterMark: Number(data.highWaterMark || 50000),
        profitTarget: Number(data.profitTarget || 3000),
        maxDrawdown: Number(data.maxDrawdown || 2500),
        dailyLossLimit: Number(data.dailyLossLimit || 0),
        bestDayPnl: Number(data.bestDayPnl || 0),
        consistencyPct: Number(data.consistencyPct || 30),
        tradingDays: Number(data.tradingDays || 0),
        minTradingDays: Number(data.minTradingDays || 5),
        copyGroup: String(data.copyGroup || 'GROUP-A'),
      };
    });

    const ledger: CashTransferRecord[] = ldgSnap.docs.map((d) => {
      const data = d.data();
      const created = data.createdAt?.toMillis?.() ?? Date.now();
      return {
        id: d.id,
        type:
          data.eventType === 'WITHDRAWAL' || data.eventType === 'RESET'
            ? data.eventType
            : 'DEPOSIT',
        amount: Number(data.amount || 0),
        balanceAfter: Number(data.equityAfter || 0),
        note: String(data.note || ''),
        timestamp: created,
      };
    });

    const profileData = profileSnap.exists() ? profileSnap.data() : undefined;
    const terminalSettings = profileData?.terminalSettings as Partial<TerminalSettings> | undefined;
    const workspaceState = profileData?.workspaceState as CloudWorkspaceStatePayload | undefined;

    return {
      strategies,
      journal,
      backtests,
      propAccounts,
      ledger,
      terminalSettings,
      workspaceState,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, basePath);
  }
}

export async function saveWorkspaceSnapshotToCloud(
  user: User,
  params: {
    activeConfig: StrategyConfig;
    journalEntries: JournalEntry[];
    lastBacktest: BacktestResult | null;
    propAccounts: TrackedPropAccount[];
    transfers: CashTransferRecord[];
  }
): Promise<CloudWorkspaceCounts> {
  await ensureUserProfile(user, params.activeConfig.capital);
  await saveStrategyToCloud(user.uid, params.activeConfig);
  await Promise.all(
    params.journalEntries.slice(0, 25).map((j) => saveJournalEntryToCloud(user.uid, j))
  );
  if (params.lastBacktest) {
    await archiveBacktestToCloud(user.uid, params.lastBacktest);
  }
  await Promise.all(
    params.propAccounts.slice(0, 25).map((a) => savePropAccountToCloud(user.uid, a))
  );
  await Promise.all(
    params.transfers.slice(0, 15).map((t) => saveLedgerEventToCloud(user.uid, t))
  );

  return {
    strategies: 1,
    journal: Math.min(25, params.journalEntries.length),
    backtests: params.lastBacktest ? 1 : 0,
    propAccounts: Math.min(25, params.propAccounts.length),
    ledger: Math.min(15, params.transfers.length),
  };
}
