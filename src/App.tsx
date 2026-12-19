import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TerminalHeader } from './components/TerminalHeader';
import { MarketAnalysisView } from './components/MarketAnalysisView';
import { BacktestLabView } from './components/BacktestLabView';
import { PropFirmLabView } from './components/PropFirmLabView';
import { OptionsLabView } from './components/OptionsLabView';
import { TearSheetView } from './components/TearSheetView';
import { ModelBuilderView } from './components/ModelBuilderView';
import { AlgoEngineView } from './components/AlgoEngineView';
import { BrokerGatewayView } from './components/BrokerGatewayView';
import { NewsWireView } from './components/NewsWireView';
import { HelpCenterView } from './components/HelpCenterView';
import { MarketReplayView } from './components/MarketReplayView';
import { MarketScannerView } from './components/MarketScannerView';
import { ForexDeskView } from './components/ForexDeskView';
import { CloudWorkspaceModal } from './components/CloudWorkspaceModal';
import { DomModalWorkspace } from './components/DomModalWorkspace';
import { DEFAULT_TERMINAL_SETTINGS, SettingsModal } from './components/SettingsModal';
import {
  AlertsCenterModal,
  fireDesktopNotification,
  playDeskChime,
} from './components/AlertsCenterModal';
import { RiskCalculatorModal } from './components/RiskCalculatorModal';
import { TerminalAuthGate } from './components/TerminalAuthGate';
import { SecurityPasswordModal } from './components/SecurityPasswordModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { apiFetch, setAuthToken, setUnauthorizedHandler } from './lib/authClient';
import {
  loadLockPolicy,
  saveLockPolicy,
  useScreenSleepLock,
  type IdleDetectorStatus,
  type LockPolicy,
} from './hooks/useScreenSleepLock';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase/client';
import {
  deletePropAccountFromCloud,
  ensureUserProfile,
  fetchCloudWorkspace,
  saveJournalEntryToCloud,
  saveLedgerEventToCloud,
  savePropAccountToCloud,
  saveSettingsToCloud,
  saveStrategyToCloud,
  saveWorkspaceSnapshotToCloud,
  saveWorkspaceStateToCloud,
  type CloudWorkspaceCounts,
} from './firebase/workspaceStore';
import { DEFAULT_STRATEGY_CONFIGS, INITIAL_DEPLOYED_ALGOS } from './data/presets';
import { runBacktest } from './engine/quantEngine';
import type {
  AlertLogEntry,
  BacktestResult,
  BrokerProvider,
  BrokerStatus,
  CashTransferRecord,
  ChartOverlayState,
  DeployedAlgo,
  DeskAlertRule,
  EconomicEvent,
  JournalEntry,
  NewsItem,
  OHLCVBar,
  OrderRecord,
  PaperGuardrails,
  Position,
  QuoteTick,
  StrategyConfig,
  TerminalSettings,
  TerminalTab,
  TrackedPropAccount,
  UniverseAsset,
  WatchlistGroup,
  WorkspacePreset,
} from './types/quant';

const STORAGE_PRESETS_KEY = 'iridium663_presets_v2';
const STORAGE_ALGOS_KEY = 'iridium663_algos_v1';
const STORAGE_PROP_ACCOUNTS_KEY = 'iridium663_prop_accounts_v1';
const STORAGE_SETTINGS_KEY = 'iridium663_settings_v1';
const STORAGE_ALERTS_KEY = 'iridium663_alerts_v1';
const STORAGE_ALERT_SOUND_KEY = 'iridium663_alert_sound_v1';
const STORAGE_ALERT_LOG_KEY = 'iridium663_alert_log_v1';
const STORAGE_DESKTOP_NOTIFY_KEY = 'iridium663_desktop_notify_v1';
const STORAGE_WORKSPACES_KEY = 'iridium663_workspaces_v1';
const STORAGE_SAVED_LEVELS_KEY = 'iridium663_saved_levels_v1';
const STORAGE_REFLECTIONS_KEY = 'iridium663_session_reflections_v1';
const STORAGE_WATCHLISTS_KEY = 'iridium663_watchlists_v1';

const BUILT_IN_WATCHLISTS: WatchlistGroup[] = [
  { id: 'WL-FUT', name: 'FUTURES', symbols: ['ES', 'MES', 'NQ', 'MNQ', 'RTY', 'M2K', 'YM', 'GC', 'CL'], builtIn: true },
  { id: 'WL-FX', name: 'FX MAJORS', symbols: ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY', 'DXY'], builtIn: true },
  { id: 'WL-MEGA', name: 'MEGA TECH', symbols: ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'META', 'AMZN', 'GOOGL'], builtIn: true },
  { id: 'WL-MACRO', name: 'MACRO', symbols: ['SPY', 'QQQ', 'TLT', 'GLD', 'GC', 'CL', 'BTC-USD', 'ETH-USD'], builtIn: true },
];

const DEFAULT_OVERLAYS: ChartOverlayState = {
  showEma: true,
  showBb: false,
  showVwap: true,
  showPdhPdl: true,
  showOrb: false,
  showVolProfile: true,
  focusMode: false,
};

const BUILT_IN_WORKSPACES: WorkspacePreset[] = [
  {
    id: 'WS-DEFAULT',
    name: 'DESK DEFAULT',
    tab: 'MKT',
    symbol: 'ES',
    timeframe: '1H',
    density: 'COMPACT',
    overlays: DEFAULT_OVERLAYS,
    builtIn: true,
  },
  {
    id: 'WS-SCALP',
    name: 'FUTURES SCALP',
    tab: 'MKT',
    symbol: 'NQ',
    timeframe: '15M',
    density: 'COMPACT',
    overlays: {
      showEma: true,
      showBb: false,
      showVwap: true,
      showPdhPdl: true,
      showOrb: true,
      showVolProfile: true,
      focusMode: true,
    },
    builtIn: true,
  },
  {
    id: 'WS-MACRO',
    name: 'MACRO DESK',
    tab: 'NEWS',
    symbol: 'GC',
    timeframe: '1D',
    density: 'STANDARD',
    overlays: {
      showEma: true,
      showBb: true,
      showVwap: false,
      showPdhPdl: true,
      showOrb: false,
      showVolProfile: false,
      focusMode: false,
    },
    builtIn: true,
  },
  {
    id: 'WS-PROP',
    name: 'PROP AUDIT',
    tab: 'PROP',
    symbol: 'MES',
    timeframe: '15M',
    density: 'COMPACT',
    overlays: DEFAULT_OVERLAYS,
    builtIn: true,
  },
];

const DEFAULT_PROP_ACCOUNTS: TrackedPropAccount[] = [
  {
    id: 'APEX-50K-01',
    firmName: 'Apex Trader',
    label: 'APEX-50K-EVAL-1',
    phase: 'EVAL',
    accountSize: 50000,
    currentBalance: 51420,
    highWaterMark: 51650,
    profitTarget: 3000,
    maxDrawdown: 2500,
    dailyLossLimit: 0,
    bestDayPnl: 680,
    consistencyPct: 30,
    tradingDays: 4,
    minTradingDays: 7,
    copyGroup: 'GROUP-A',
  },
  {
    id: 'TOPSTEP-50K-01',
    firmName: 'Topstep',
    label: 'TS-50K-XFA-1',
    phase: 'PA',
    accountSize: 50000,
    currentBalance: 52150,
    highWaterMark: 52150,
    profitTarget: 3000,
    maxDrawdown: 2000,
    dailyLossLimit: 1000,
    bestDayPnl: 720,
    consistencyPct: 50,
    tradingDays: 6,
    minTradingDays: 5,
    copyGroup: 'GROUP-A',
  },
];

function TerminalWorkspace({
  authSource,
  lockPolicy,
  onChangeLockPolicy,
  idleStatus,
  onEnableOsScreenLock,
  onLockTerminal,
}: {
  authSource: 'ENV' | 'LOCAL' | 'NONE';
  lockPolicy: LockPolicy;
  onChangeLockPolicy: (next: LockPolicy) => void;
  idleStatus: IdleDetectorStatus;
  onEnableOsScreenLock: () => Promise<boolean>;
  onLockTerminal: () => void;
}) {
  const [securityOpen, setSecurityOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TerminalTab>('MKT');
  const [assets, setAssets] = useState<UniverseAsset[]>([]);
  const [quotes, setQuotes] = useState<Record<string, QuoteTick>>({});
  const [streamConnected, setStreamConnected] = useState(false);

  const [selectedSymbol, setSelectedSymbol] = useState('ES');
  const [timeframe, setTimeframe] = useState<'1D' | '1H' | '15M'>('1H');
  const [marketBars, setMarketBars] = useState<OHLCVBar[]>([]);
  const [barsLoading, setBarsLoading] = useState(false);

  const [presets, setPresets] = useState<StrategyConfig[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StrategyConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_STRATEGY_CONFIGS;
  });

  const [strategyConfig, setStrategyConfig] = useState<StrategyConfig>(DEFAULT_STRATEGY_CONFIGS[0]);
  const [labBars, setLabBars] = useState<OHLCVBar[]>([]);
  const [benchmarkBars, setBenchmarkBars] = useState<OHLCVBar[]>([]);
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [backtestHistory, setBacktestHistory] = useState<BacktestResult[]>([]);

  const [algos, setAlgos] = useState<DeployedAlgo[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ALGOS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DeployedAlgo[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_DEPLOYED_ALGOS;
  });

  const [brokerStatus, setBrokerStatus] = useState<BrokerStatus | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [transfers, setTransfers] = useState<CashTransferRecord[]>([]);
  const [guardrails, setGuardrails] = useState<PaperGuardrails | null>(null);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [newsItems, setNewsItems] = useState<NewsItem[]>([]);
  const [economicEvents, setEconomicEvents] = useState<EconomicEvent[]>([]);
  const [newsSources, setNewsSources] = useState<string[]>([]);
  const [newsFetchedAt, setNewsFetchedAt] = useState<number>(0);
  const [newsLoading, setNewsLoading] = useState(false);
  const initialBacktestRan = useRef(false);

  // Multi-Account Prop Firm Tracker
  const [propAccounts, setPropAccounts] = useState<TrackedPropAccount[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PROP_ACCOUNTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TrackedPropAccount[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROP_ACCOUNTS;
  });

  // Firebase Cloud Workspace State
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [cloudCounts, setCloudCounts] = useState<CloudWorkspaceCounts>({
    strategies: 0,
    journal: 0,
    backtests: 0,
    propAccounts: 0,
    ledger: 0,
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [domMaximized, setDomMaximized] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [riskModalOpen, setRiskModalOpen] = useState(false);
  const [alertSound, setAlertSound] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ALERT_SOUND_KEY);
      if (raw !== null) return raw === '1';
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const [alerts, setAlerts] = useState<DeskAlertRule[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ALERTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DeskAlertRule[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [alertLog, setAlertLog] = useState<AlertLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ALERT_LOG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AlertLogEntry[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [desktopNotify, setDesktopNotify] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_DESKTOP_NOTIFY_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [overlays, setOverlays] = useState<ChartOverlayState>(DEFAULT_OVERLAYS);
  const [workspacePresets, setWorkspacePresets] = useState<WorkspacePreset[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_WORKSPACES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WorkspacePreset[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return [...BUILT_IN_WORKSPACES, ...parsed.filter((p) => !p.builtIn)];
        }
      }
    } catch {
      // ignore storage errors
    }
    return BUILT_IN_WORKSPACES;
  });
  const [activePresetId, setActivePresetId] = useState<string>('WS-DEFAULT');
  const [savedLevelsMap, setSavedLevelsMap] = useState<Record<string, number[]>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_LEVELS_KEY);
      if (raw) return JSON.parse(raw) as Record<string, number[]>;
    } catch {
      // ignore
    }
    return {};
  });
  const [sessionReflections, setSessionReflections] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_REFLECTIONS_KEY);
      if (raw) return JSON.parse(raw) as Record<string, string>;
    } catch {
      // ignore
    }
    return {};
  });
  const [watchlists, setWatchlists] = useState<WatchlistGroup[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_WATCHLISTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WatchlistGroup[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return [...BUILT_IN_WATCHLISTS, ...parsed.filter((w) => !w.builtIn)];
        }
      }
    } catch {
      // ignore
    }
    return BUILT_IN_WATCHLISTS;
  });
  const [hotkeyFeedback, setHotkeyFeedback] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const autoFlattenedEventsRef = useRef<Set<string>>(new Set());
  const seenFilledOrdersRef = useRef<Set<string> | null>(null);
  const seenNewsIdsRef = useRef<Set<string> | null>(null);
  const prevRithmicLiveRef = useRef<boolean>(false);

  const [settings, setSettings] = useState<TerminalSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_TERMINAL_SETTINGS, ...(JSON.parse(raw) as Partial<TerminalSettings>) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_TERMINAL_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRiskModalOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ALERTS_KEY, JSON.stringify(alerts));
    } catch {
      // ignore
    }
  }, [alerts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ALERT_LOG_KEY, JSON.stringify(alertLog.slice(0, 100)));
    } catch {
      // ignore
    }
  }, [alertLog]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ALERT_SOUND_KEY, alertSound ? '1' : '0');
    } catch {
      // ignore
    }
  }, [alertSound]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DESKTOP_NOTIFY_KEY, desktopNotify ? '1' : '0');
    } catch {
      // ignore
    }
  }, [desktopNotify]);

  useEffect(() => {
    try {
      const custom = workspacePresets.filter((w) => !w.builtIn);
      localStorage.setItem(STORAGE_WORKSPACES_KEY, JSON.stringify(custom));
    } catch {
      // ignore
    }
  }, [workspacePresets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_LEVELS_KEY, JSON.stringify(savedLevelsMap));
    } catch {
      // ignore
    }
  }, [savedLevelsMap]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_REFLECTIONS_KEY, JSON.stringify(sessionReflections));
    } catch {
      // ignore
    }
  }, [sessionReflections]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_WATCHLISTS_KEY,
        JSON.stringify(watchlists.filter((w) => !w.builtIn))
      );
    } catch {
      // ignore
    }
  }, [watchlists]);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const flashHotkeyMsg = useCallback((msg: string) => {
    setHotkeyFeedback(msg);
    setTimeout(() => {
      setHotkeyFeedback((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const macroCountdown = useMemo(() => {
    const tier1 = economicEvents
      .filter((e) => e.impact === 'TIER_1' && Number.isFinite(e.timestamp))
      .sort((a, b) => a.timestamp - b.timestamp);
    if (tier1.length === 0) return null;
    const beforeMs = (settings.newsBlackoutMinutesBefore ?? 15) * 60_000;
    const afterMs = (settings.newsBlackoutMinutesAfter ?? 15) * 60_000;

    // Check active blackout window first
    const active = tier1.find(
      (ev) => nowTick >= ev.timestamp - beforeMs && nowTick <= ev.timestamp + afterMs
    );
    if (active) {
      const remMin = Math.max(0, Math.ceil((active.timestamp + afterMs - nowTick) / 60_000));
      return {
        label: `BLACKOUT · ${active.currency} (${remMin}m)`,
        isBlackout: true,
        eventTitle: active.title,
        eventId: active.id,
      };
    }

    const upcoming = tier1.find((ev) => ev.timestamp > nowTick);
    if (!upcoming) return null;
    const diffMin = Math.max(1, Math.round((upcoming.timestamp - nowTick) / 60_000));
    const labelTime =
      diffMin >= 1440
        ? `${Math.floor(diffMin / 1440)}d`
        : diffMin >= 60
        ? `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`
        : `${diffMin}m`;
    return {
      label: `NEXT T1: ${upcoming.currency} · ${labelTime}`,
      isBlackout: false,
      eventTitle: `${upcoming.title} (${upcoming.date} ${upcoming.timeEt})`,
      eventId: upcoming.id,
    };
  }, [economicEvents, nowTick, settings.newsBlackoutMinutesBefore, settings.newsBlackoutMinutesAfter]);

  useEffect(() => {
    // Track newly filled orders, newly arrived headlines, and Rithmic bridge transitions
    const currentFilled = orders.filter((o) => o.status === 'FILLED');
    const newFills = seenFilledOrdersRef.current
      ? currentFilled.filter((o) => !seenFilledOrdersRef.current!.has(o.id))
      : [];
    seenFilledOrdersRef.current = new Set(currentFilled.map((o) => o.id));

    const newNews = seenNewsIdsRef.current
      ? newsItems.filter((n) => !seenNewsIdsRef.current!.has(n.id))
      : [];
    if (newsItems.length > 0) {
      seenNewsIdsRef.current = new Set(newsItems.map((n) => n.id));
    }

    const rithmicLiveNow =
      brokerStatus?.activeProvider === 'RITHMIC_FEED' &&
      brokerStatus?.rithmicBridgeState === 'BRIDGE_LIVE';
    const rithmicJustDropped = prevRithmicLiveRef.current && !rithmicLiveNow;
    prevRithmicLiveRef.current = rithmicLiveNow;

    const newLogs: AlertLogEntry[] = [];
    let shouldChime = false;
    const now = Date.now();

    setAlerts((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((a) => {
        if (!a.enabled || a.triggered) return a;
        let hit = false;
        let lastValue: number | undefined;
        let detail = a.label;

        if (a.kind === 'PRICE_ABOVE' || a.kind === 'PRICE_BELOW' || a.kind === 'CROSS_VWAP') {
          const q = quotes[a.symbol];
          if (!q || !Number.isFinite(q.last)) return a;
          lastValue = q.last;
          if (a.kind === 'PRICE_ABOVE' && q.last >= a.threshold) {
            hit = true;
            detail = `${a.symbol} traded at $${q.last.toFixed(2)} (>= $${a.threshold})`;
          } else if (a.kind === 'PRICE_BELOW' && q.last <= a.threshold) {
            hit = true;
            detail = `${a.symbol} traded at $${q.last.toFixed(2)} (<= $${a.threshold})`;
          } else if (
            a.kind === 'CROSS_VWAP' &&
            Math.abs(q.last - q.vwap) <= Math.max(0.05, q.last * 0.0005)
          ) {
            hit = true;
            detail = `${a.symbol} touched VWAP at $${q.last.toFixed(2)}`;
          }
        } else if (a.kind === 'DLL_PCT') {
          if (guardrails?.maxDailyLossUsd && brokerStatus && brokerStatus.dayPnl < 0) {
            const pct = (Math.abs(brokerStatus.dayPnl) / guardrails.maxDailyLossUsd) * 100;
            lastValue = pct;
            if (pct >= a.threshold) {
              hit = true;
              detail = `Daily loss limit usage hit ${pct.toFixed(1)}%`;
            }
          }
        } else if (a.kind === 'CUSHION_BELOW') {
          if (guardrails?.maxTrailingDrawdownUsd && brokerStatus && brokerStatus.equity > 0) {
            const ddUsed = Math.max(0, guardrails.highWaterMark - brokerStatus.equity);
            const cushion = guardrails.maxTrailingDrawdownUsd - ddUsed;
            lastValue = cushion;
            if (cushion < a.threshold) {
              hit = true;
              detail = `Drawdown cushion dropped to $${cushion.toFixed(0)}`;
            }
          }
        } else if (a.kind === 'DAY_PROFIT_TARGET') {
          if (brokerStatus && brokerStatus.dayPnl >= a.threshold) {
            hit = true;
            lastValue = brokerStatus.dayPnl;
            detail = `Day P&L hit +$${brokerStatus.dayPnl.toFixed(2)}`;
          }
        } else if (a.kind === 'ORDER_FILL' && newFills.length > 0) {
          const match = newFills.find((o) => a.symbol === 'ANY' || o.symbol === a.symbol);
          if (match) {
            hit = true;
            lastValue = match.filledPrice ?? match.limitPrice;
            detail = `Filled ${match.side} ${match.qty} ${match.symbol} @ $${(match.filledPrice ?? 0).toFixed(2)}`;
          }
        } else if (a.kind === 'RITHMIC_DROP' && rithmicJustDropped) {
          hit = true;
          detail = 'Rithmic live bridge stopped sending quotes or disconnected.';
        } else if (a.kind === 'NEWS_KEYWORD' && a.keyword && newNews.length > 0) {
          const kw = a.keyword.toUpperCase();
          const match = newNews.find(
            (n) => n.title.toUpperCase().includes(kw) || n.tickers.includes(kw)
          );
          if (match) {
            hit = true;
            detail = match.title;
          }
        } else if (a.kind === 'FX_BLACKOUT' && economicEvents.length > 0) {
          const soon = economicEvents.find(
            (ev) => ev.impact === 'TIER_1' && ev.timestamp >= now - 5 * 60_000 && ev.timestamp <= now + 30 * 60_000
          );
          if (soon) {
            hit = true;
            const mins = Math.max(0, Math.round((soon.timestamp - now) / 60_000));
            detail = `${soon.currency} Tier-1: ${soon.title} (${mins === 0 ? 'LIVE NOW' : `in ${mins}m`})`;
          }
        }

        if (hit) {
          changed = true;
          if (alertSound && a.sound) shouldChime = true;
          newLogs.push({
            id: `LOG-${now.toString(36)}-${a.id}`,
            alertId: a.id,
            label: a.label,
            kind: a.kind,
            symbol: a.symbol,
            detail,
            timestamp: now,
          });
          if (desktopNotify) {
            fireDesktopNotification(`IRIDIUM663 · ${a.label}`, detail);
          }
          return { ...a, triggered: true, triggeredAt: now, lastValue };
        }
        return a;
      });
      if (shouldChime) playDeskChime();
      if (newLogs.length > 0) {
        setAlertLog((lPrev) => [...newLogs, ...lPrev].slice(0, 100));
      }
      return changed ? next : prev;
    });
  }, [quotes, brokerStatus, guardrails, orders, newsItems, economicEvents, alertSound, desktopNotify]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(presets));
    } catch {
      // ignore
    }
  }, [presets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ALGOS_KEY, JSON.stringify(algos));
    } catch {
      // ignore
    }
  }, [algos]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROP_ACCOUNTS_KEY, JSON.stringify(propAccounts));
    } catch {
      // ignore
    }
  }, [propAccounts]);

  const loadCloudData = useCallback(async (user: User) => {
    const snap = await fetchCloudWorkspace(user.uid);
    if (snap.strategies.length > 0) {
      setPresets((prev) => {
        const ids = new Set(snap.strategies.map((s) => s.config.id));
        return [...snap.strategies.map((s) => s.config), ...prev.filter((p) => !ids.has(p.id))];
      });
    }
    if (snap.journal.length > 0) {
      setJournalEntries((prev) => {
        const ids = new Set(snap.journal.map((j) => j.id));
        return [...snap.journal, ...prev.filter((p) => !ids.has(p.id))];
      });
    }
    if (snap.propAccounts.length > 0) {
      setPropAccounts(snap.propAccounts);
    }
    if (snap.ledger.length > 0) {
      setTransfers((prev) => {
        const ids = new Set(snap.ledger.map((l) => l.id));
        return [...snap.ledger, ...prev.filter((p) => !ids.has(p.id))];
      });
    }
    if (snap.terminalSettings) {
      setSettings((prev) => ({ ...prev, ...snap.terminalSettings }));
    }
    if (snap.workspaceState) {
      if (snap.workspaceState.savedLevels) {
        setSavedLevelsMap(snap.workspaceState.savedLevels);
      }
      if (snap.workspaceState.reflections) {
        setSessionReflections(snap.workspaceState.reflections);
      }
      if (Array.isArray(snap.workspaceState.watchlists)) {
        const custom = snap.workspaceState.watchlists.filter((w) => !w.builtIn);
        setWatchlists([...BUILT_IN_WATCHLISTS, ...custom]);
      }
      if (Array.isArray(snap.workspaceState.alerts)) {
        setAlerts(snap.workspaceState.alerts);
      }
      if (Array.isArray(snap.workspaceState.presets)) {
        const custom = snap.workspaceState.presets.filter((p) => !p.builtIn);
        setWorkspacePresets([...BUILT_IN_WORKSPACES, ...custom]);
      }
    }
    setCloudCounts({
      strategies: snap.strategies.length,
      journal: snap.journal.length,
      backtests: snap.backtests.length,
      propAccounts: snap.propAccounts.length,
      ledger: snap.ledger.length,
    });
    setLastSyncedAt(Date.now());
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setCloudUser(u);
      setAuthLoading(false);
      if (u) {
        try {
          await ensureUserProfile(u);
          await loadCloudData(u);
        } catch {
          // Errors logged by handleFirestoreError; app remains usable locally
        }
      } else {
        setCloudCounts({ strategies: 0, journal: 0, backtests: 0, propAccounts: 0, ledger: 0 });
      }
    });
    return () => unsub();
  }, [loadCloudData]);

  const refreshBrokerData = useCallback(async () => {
    try {
      const [statusRes, posRes, ordRes, xferRes, grRes, jrnRes] = await Promise.all([
        apiFetch('/api/broker/status'),
        apiFetch('/api/broker/positions'),
        apiFetch('/api/broker/orders'),
        apiFetch('/api/broker/paper/transfers'),
        apiFetch('/api/broker/paper/guardrails'),
        apiFetch('/api/broker/paper/journal'),
      ]);
      if (statusRes.ok) setBrokerStatus((await statusRes.json()) as BrokerStatus);
      if (posRes.ok) {
        const pJson = (await posRes.json()) as { positions: Position[] };
        setPositions(pJson.positions ?? []);
      }
      if (ordRes.ok) {
        const oJson = (await ordRes.json()) as { orders: OrderRecord[] };
        setOrders(oJson.orders ?? []);
      }
      if (xferRes.ok) {
        const xJson = (await xferRes.json()) as { transfers: CashTransferRecord[] };
        setTransfers(xJson.transfers ?? []);
      }
      if (grRes.ok) {
        const gJson = (await grRes.json()) as { guardrails?: PaperGuardrails };
        if (gJson.guardrails) setGuardrails(gJson.guardrails);
      }
      if (jrnRes.ok) {
        const jJson = (await jrnRes.json()) as { entries?: JournalEntry[] };
        setJournalEntries(jJson.entries ?? []);
      }
    } catch {
      // ignore transient poll failures
    }
  }, []);

  const refreshNews = useCallback(async (force = false) => {
    setNewsLoading(true);
    try {
      const [resp, calResp] = await Promise.all([
        fetch(`/api/news${force ? '?refresh=1' : ''}`),
        fetch('/api/news/calendar'),
      ]);
      if (resp.ok) {
        const json = (await resp.json()) as {
          items?: NewsItem[];
          sourcesActive?: string[];
          fetchedAt?: number;
        };
        setNewsItems(json.items ?? []);
        setNewsSources(json.sourcesActive ?? []);
        setNewsFetchedAt(json.fetchedAt ?? Date.now());
      }
      if (calResp.ok) {
        const calJson = (await calResp.json()) as { events?: EconomicEvent[] };
        setEconomicEvents(calJson.events ?? []);
      }
    } catch {
      // ignore transient news errors
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/market/universe')
      .then((r) => r.json())
      .then((data: { assets: UniverseAsset[]; quotes: QuoteTick[] }) => {
        setAssets(data.assets ?? []);
        const map: Record<string, QuoteTick> = {};
        for (const q of data.quotes ?? []) map[q.symbol] = q;
        setQuotes(map);
      })
      .catch(() => {});

    refreshBrokerData();
    refreshNews(false);

    const es = new EventSource('/api/stream/quotes');
    es.onopen = () => setStreamConnected(true);
    es.onerror = () => setStreamConnected(false);
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as { type: string; ticks?: QuoteTick[] };
        if (msg.type === 'quotes' && Array.isArray(msg.ticks)) {
          setStreamConnected(true);
          setQuotes((prev) => {
            const next = { ...prev };
            for (const t of msg.ticks!) next[t.symbol] = t;
            return next;
          });
        }
      } catch {
        // ignore parse errors
      }
    };

    const pollTimer = setInterval(refreshBrokerData, 6000);
    return () => {
      es.close();
      clearInterval(pollTimer);
    };
  }, [refreshBrokerData, refreshNews]);

  useEffect(() => {
    let cancelled = false;
    setBarsLoading(true);
    fetch(`/api/market/bars?symbol=${encodeURIComponent(selectedSymbol)}&timeframe=${timeframe}&limit=800`)
      .then((r) => r.json())
      .then((data: { bars?: OHLCVBar[] }) => {
        if (!cancelled && Array.isArray(data.bars)) {
          setMarketBars(data.bars);
        }
      })
      .finally(() => {
        if (!cancelled) setBarsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, timeframe]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(
        `/api/market/bars?symbol=${encodeURIComponent(strategyConfig.symbol)}&timeframe=${strategyConfig.timeframe}&limit=${strategyConfig.lookbackBars}`
      ).then((r) => r.json()),
      fetch(
        `/api/market/bars?symbol=${encodeURIComponent(strategyConfig.benchmark)}&timeframe=${strategyConfig.timeframe}&limit=${strategyConfig.lookbackBars}`
      ).then((r) => r.json()),
    ])
      .then(([symData, benchData]: [{ bars?: OHLCVBar[] }, { bars?: OHLCVBar[] }]) => {
        if (cancelled) return;
        const b1 = symData.bars ?? [];
        const b2 = benchData.bars ?? b1;
        setLabBars(b1);
        setBenchmarkBars(b2);
        if (!initialBacktestRan.current && b1.length > 30) {
          initialBacktestRan.current = true;
          const activeAssetObj = assets.find((a) => a.symbol === strategyConfig.symbol);
          const fSpec = activeAssetObj?.futuresSpec;
          const fxSpec = activeAssetObj?.forexSpec;
          const res = runBacktest(b1, b2, strategyConfig, fSpec, fxSpec);
          setBacktestResult(res);
          setBacktestHistory([res]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    strategyConfig.symbol,
    strategyConfig.benchmark,
    strategyConfig.timeframe,
    strategyConfig.lookbackBars,
    assets,
  ]);

  const handleRunBacktest = useCallback(
    async (overrideCfg?: StrategyConfig) => {
      const cfg = overrideCfg ?? strategyConfig;
      let targetBars = labBars;
      let targetBench = benchmarkBars;

      if (
        overrideCfg &&
        (overrideCfg.symbol !== strategyConfig.symbol ||
          overrideCfg.timeframe !== strategyConfig.timeframe)
      ) {
        const [r1, r2] = await Promise.all([
          fetch(
            `/api/market/bars?symbol=${encodeURIComponent(cfg.symbol)}&timeframe=${cfg.timeframe}&limit=${cfg.lookbackBars}`
          ).then((r) => r.json()),
          fetch(
            `/api/market/bars?symbol=${encodeURIComponent(cfg.benchmark)}&timeframe=${cfg.timeframe}&limit=${cfg.lookbackBars}`
          ).then((r) => r.json()),
        ]);
        targetBars = r1.bars ?? [];
        targetBench = r2.bars ?? targetBars;
        setLabBars(targetBars);
        setBenchmarkBars(targetBench);
      }

      if (targetBars.length < 20) return;
      const activeAssetObj = assets.find((a) => a.symbol === cfg.symbol);
      const fSpec = activeAssetObj?.futuresSpec;
      const fxSpec = activeAssetObj?.forexSpec;
      const res = runBacktest(
        targetBars,
        targetBench.length > 0 ? targetBench : targetBars,
        cfg,
        fSpec,
        fxSpec
      );
      setBacktestResult(res);
      setBacktestHistory((prev) => [res, ...prev.slice(0, 14)]);
      if (activeTab === 'MKT') {
        setActiveTab('LAB');
      }
    },
    [strategyConfig, labBars, benchmarkBars, activeTab, assets]
  );

  const handleSendToBacktest = (symbol: string) => {
    setSelectedSymbol(symbol);
    const updated: StrategyConfig = {
      ...strategyConfig,
      symbol,
      name: `${symbol} Quantitative Strategy`,
    };
    setStrategyConfig(updated);
    setActiveTab('LAB');
    handleRunBacktest(updated);
  };

  const handleKillAllAlgos = useCallback(() => {
    setAlgos((prev) =>
      prev.map((a) =>
        a.status === 'RUNNING'
          ? { ...a, status: 'STOPPED', lastSignal: 'HALTED VIA ESC KILL SWITCH', lastCheckAt: Date.now() }
          : a
      )
    );
  }, []);

  const handleSubmitOrder = async (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    qty: number;
    orderType: 'MARKET' | 'LIMIT' | 'STOP';
    limitPrice?: number;
    stopPrice?: number;
    stopLossPrice?: number;
    takeProfitPrice?: number;
    algoId?: string;
    assetClass?: 'STK' | 'FUT' | 'OPT' | 'FX';
    conid?: number;
    liveConfirmed?: boolean;
  }) => {
    // Enforce Tier-1 news blackout on new entry orders (allow closing/reducing positions)
    if (settings.newsBlackoutEnabled !== false && macroCountdown?.isBlackout) {
      const existingPos = positions.find((p) => p.symbol === order.symbol);
      const isClosing =
        existingPos &&
        ((existingPos.side === 'LONG' && order.side === 'SELL') ||
          (existingPos.side === 'SHORT' && order.side === 'BUY'));
      if (!isClosing) {
        const errMsg = `Blocked by Tier-1 News Blackout (${macroCountdown.eventTitle ?? 'Macro Release'}).`;
        flashHotkeyMsg(errMsg);
        return { ok: false, error: errMsg };
      }
    }

    try {
      const resp = await apiFetch('/api/broker/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
      });
      const json = (await resp.json()) as { order?: OrderRecord; error?: string };
      if (!resp.ok) {
        return { ok: false, error: json.error || 'Order submission failed' };
      }
      await refreshBrokerData();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleUpdateGuardrails = async (patch: {
    enabled?: boolean;
    maxDailyLossUsd?: number;
    maxTrailingDrawdownUsd?: number;
    autoFlattenOnBreach?: boolean;
    unlock?: boolean;
  }) => {
    try {
      const resp = await apiFetch('/api/broker/paper/guardrails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = (await resp.json()) as { guardrails?: PaperGuardrails; error?: string };
      if (!resp.ok) return { ok: false, error: json.error || 'Failed to update guardrails' };
      if (json.guardrails) setGuardrails(json.guardrails);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleUpsertJournal = async (entry: {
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
  }) => {
    try {
      const resp = await apiFetch('/api/broker/paper/journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      const json = (await resp.json()) as { entries?: JournalEntry[]; error?: string };
      if (!resp.ok) return { ok: false, error: json.error || 'Failed to save journal entry' };
      if (json.entries) {
        setJournalEntries(json.entries);
        if (cloudUser && autoSync && json.entries[0]) {
          void saveJournalEntryToCloud(cloudUser.uid, json.entries[0]).catch(() => {});
        }
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleLogReplayJournal = async (entry: Omit<JournalEntry, 'id'>) => {
    const localEntry: JournalEntry = {
      ...entry,
      id: `RPL-${Date.now().toString(36).toUpperCase()}`,
    };
    setJournalEntries((prev) => [localEntry, ...prev]);
    if (cloudUser && autoSync) {
      await saveJournalEntryToCloud(cloudUser.uid, localEntry).catch(() => {});
    }
    try {
      await apiFetch('/api/broker/paper/journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: entry.symbol,
          side: entry.side,
          qty: entry.qty,
          entryPrice: entry.entryPrice,
          exitPrice: entry.exitPrice,
          pnl: entry.pnl,
          rMultiple: entry.rMultiple,
          setupTag: entry.setupTag,
          sessionTag: entry.sessionTag,
          notes: entry.notes,
        }),
      });
    } catch {
      // Keep replay log locally & in Firestore even if backend API is unavailable
    }
  };

  const handleAddPropAccount = (acct: TrackedPropAccount) => {
    setPropAccounts((prev) => [acct, ...prev]);
    if (cloudUser && autoSync) {
      void savePropAccountToCloud(cloudUser.uid, acct).catch(() => {});
    }
  };

  const handleUpdatePropAccount = (acct: TrackedPropAccount) => {
    setPropAccounts((prev) => prev.map((a) => (a.id === acct.id ? acct : a)));
    if (cloudUser && autoSync) {
      void savePropAccountToCloud(cloudUser.uid, acct).catch(() => {});
    }
  };

  const handleDeletePropAccount = (id: string) => {
    setPropAccounts((prev) => prev.filter((a) => a.id !== id));
    if (cloudUser && autoSync) {
      void deletePropAccountFromCloud(cloudUser.uid, id).catch(() => {});
    }
  };

  const handleTriggerAlgoTick = async (algo: DeployedAlgo) => {
    const res = await fetch(
      `/api/market/bars?symbol=${encodeURIComponent(algo.strategyConfig.symbol)}&timeframe=${algo.strategyConfig.timeframe}&limit=160`
    );
    const data = (await res.json()) as { bars?: OHLCVBar[] };
    const bars = data.bars ?? [];
    if (bars.length < 30) return;

    const fSpec = assets.find((a) => a.symbol === algo.strategyConfig.symbol)?.futuresSpec;
    const bt = runBacktest(bars, bars, algo.strategyConfig, fSpec);
    const lastPt = bt.series[bt.series.length - 1];
    const sig = lastPt?.signal ?? 0;
    const price = lastPt?.close ?? 100;
    const signalLabel =
      sig > 0 ? `BUY SIGNAL @ $${price.toFixed(2)}` : sig < 0 ? `SELL SIGNAL @ $${price.toFixed(2)}` : 'NEUTRAL HOLD';

    let executed = false;
    if (sig !== 0) {
      const qty = fSpec
        ? Math.max(1, algo.strategyConfig.futuresContracts ?? 1)
        : Math.max(1, Math.min(50, Math.floor((algo.maxPositionUsd * 0.1) / price)));
      const ordRes = await handleSubmitOrder({
        symbol: algo.strategyConfig.symbol,
        side: sig > 0 ? 'BUY' : 'SELL',
        qty,
        orderType: 'MARKET',
        algoId: algo.name,
      });
      executed = ordRes.ok;
    }

    setAlgos((prev) =>
      prev.map((a) =>
        a.id === algo.id
          ? {
              ...a,
              signalsTriggered: a.signalsTriggered + (sig !== 0 ? 1 : 0),
              ordersExecuted: a.ordersExecuted + (executed ? 1 : 0),
              lastSignal: signalLabel,
              lastCheckAt: Date.now(),
            }
          : a
      )
    );
  };

  const handleConnectBroker = async (payload: {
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
  }) => {
    try {
      const resp = await apiFetch('/api/broker/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await resp.json()) as BrokerStatus & { error?: string };
      if (!resp.ok) {
        return { ok: false, error: json.error || 'Connection failed' };
      }
      setBrokerStatus(json);
      await refreshBrokerData();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleManageFunds = async (
    action: 'DEPOSIT' | 'WITHDRAWAL' | 'RESET',
    amount: number,
    note?: string
  ) => {
    try {
      const resp = await apiFetch('/api/broker/paper/funds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, amount, note }),
      });
      const json = (await resp.json()) as {
        status?: BrokerStatus;
        transfers?: CashTransferRecord[];
        error?: string;
      };
      if (!resp.ok) return { ok: false, error: json.error || 'Funding failed' };
      if (json.status) setBrokerStatus(json.status);
      if (json.transfers) {
        setTransfers(json.transfers);
        if (cloudUser && autoSync && json.transfers[0]) {
          void saveLedgerEventToCloud(cloudUser.uid, json.transfers[0]).catch(() => {});
        }
      }
      await refreshBrokerData();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleClosePosition = async (symbol: string) => {
    try {
      const resp = await apiFetch(`/api/broker/positions/${encodeURIComponent(symbol)}/close`, {
        method: 'POST',
      });
      const json = (await resp.json()) as { error?: string };
      if (!resp.ok) return { ok: false, error: json.error || 'Close position failed' };
      await refreshBrokerData();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleFlattenAll = async () => {
    try {
      const resp = await apiFetch('/api/broker/positions/flatten', { method: 'POST' });
      const json = (await resp.json()) as { error?: string };
      if (!resp.ok) return { ok: false, error: json.error || 'Flatten failed' };
      await refreshBrokerData();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const resp = await apiFetch(`/api/broker/orders/${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
      });
      const json = (await resp.json()) as { error?: string };
      if (!resp.ok) return { ok: false, error: json.error || 'Cancel failed' };
      await refreshBrokerData();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleCancelAllOrders = useCallback(async () => {
    try {
      const resp = await apiFetch('/api/broker/orders/cancel-all', { method: 'POST' });
      const json = (await resp.json()) as { cancelled?: number; error?: string };
      if (!resp.ok) {
        flashHotkeyMsg(json.error || 'Cancel all failed');
        return;
      }
      await refreshBrokerData();
      flashHotkeyMsg(`CANCELLED ${json.cancelled ?? 0} WORKING ORDERS`);
    } catch {
      flashHotkeyMsg('Cancel all network error');
    }
  }, [refreshBrokerData, flashHotkeyMsg]);

  const handleModifyOrderPrice = useCallback(
    async (orderId: string, patch: { stopPrice?: number; limitPrice?: number }) => {
      try {
        const resp = await apiFetch(`/api/broker/orders/${encodeURIComponent(orderId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (resp.ok) {
          await refreshBrokerData();
          return true;
        }
      } catch {
        // ignore transient error
      }
      return false;
    },
    [refreshBrokerData]
  );

  const activePositionBracket = useMemo(() => {
    const pos = positions.find((p) => p.symbol === selectedSymbol && p.qty > 0);
    if (!pos) return null;
    const working = orders.filter((o) => o.symbol === selectedSymbol && o.status === 'WORKING');
    const slOrd = working.find((o) => o.bracketRole === 'STOP_LOSS' || o.orderType === 'STOP');
    const tpOrd = working.find((o) => o.bracketRole === 'TAKE_PROFIT' || o.orderType === 'LIMIT');
    return {
      side: pos.side,
      qty: pos.qty,
      entry: pos.avgEntryPrice,
      stopLoss: slOrd?.stopPrice,
      takeProfit: tpOrd?.limitPrice,
      unrealizedPnl: pos.unrealizedPnl,
      slOrderId: slOrd?.id,
    };
  }, [positions, orders, selectedSymbol]);

  const handleMoveStopToBreakeven = useCallback(async () => {
    if (!activePositionBracket) return;
    if (activePositionBracket.slOrderId) {
      const ok = await handleModifyOrderPrice(activePositionBracket.slOrderId, {
        stopPrice: activePositionBracket.entry,
      });
      flashHotkeyMsg(ok ? `SL MOVED TO BE @ ${activePositionBracket.entry.toFixed(2)}` : 'SL update failed');
    } else {
      const res = await handleSubmitOrder({
        symbol: selectedSymbol,
        side: activePositionBracket.side === 'LONG' ? 'SELL' : 'BUY',
        qty: activePositionBracket.qty,
        orderType: 'STOP',
        stopPrice: activePositionBracket.entry,
        algoId: 'BE-STOP',
      });
      flashHotkeyMsg(res.ok ? `BE STOP SET @ ${activePositionBracket.entry.toFixed(2)}` : res.error || 'BE stop failed');
    }
  }, [activePositionBracket, handleModifyOrderPrice, selectedSymbol, flashHotkeyMsg]);

  const handleQuickOrder = useCallback(
    async (side: 'BUY' | 'SELL') => {
      const asset = assets.find((a) => a.symbol === selectedSymbol);
      const q = quotes[selectedSymbol];
      const last = q?.last ?? asset?.basePrice ?? 100;
      const tickSize = asset?.futuresSpec?.tickSize ?? (last > 500 ? 0.25 : 0.05);
      const slDist = settings.defaultSlTicks * tickSize;
      const tpDist = settings.defaultTpTicks * tickSize;
      const slPx = Number((side === 'BUY' ? last - slDist : last + slDist).toFixed(2));
      const tpPx = Number((side === 'BUY' ? last + tpDist : last - tpDist).toFixed(2));
      const res = await handleSubmitOrder({
        symbol: selectedSymbol,
        side,
        qty: settings.defaultOrderQty,
        orderType: 'MARKET',
        stopLossPrice: slPx,
        takeProfitPrice: tpPx,
        algoId: 'HOTKEY-SCALP',
      });
      flashHotkeyMsg(
        res.ok
          ? `${side} ${settings.defaultOrderQty} ${selectedSymbol} · SL ${slPx} / TP ${tpPx}`
          : res.error || 'Order rejected'
      );
    },
    [assets, selectedSymbol, quotes, settings.defaultSlTicks, settings.defaultTpTicks, settings.defaultOrderQty, flashHotkeyMsg]
  );

  // Auto-flatten once upon entering Tier-1 news blackout when configured
  useEffect(() => {
    if (!settings.newsAutoFlatten || !macroCountdown?.isBlackout || !macroCountdown.eventId) return;
    if (positions.length === 0) return;
    if (autoFlattenedEventsRef.current.has(macroCountdown.eventId)) return;
    autoFlattenedEventsRef.current.add(macroCountdown.eventId);
    void handleFlattenAll().then(() => {
      flashHotkeyMsg(`AUTO-FLATTENED FOR ${macroCountdown.eventTitle ?? 'TIER-1 NEWS'}`);
    });
  }, [settings.newsAutoFlatten, macroCountdown, positions.length, flashHotkeyMsg]);

  // Safety-gated global execution hotkeys (Shift+B / Shift+S / Shift+F / Shift+C)
  useEffect(() => {
    if (!settings.hotkeysEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        void handleQuickOrder('BUY');
      } else if (key === 's') {
        e.preventDefault();
        void handleQuickOrder('SELL');
      } else if (key === 'f') {
        e.preventDefault();
        void handleFlattenAll().then(() => flashHotkeyMsg('FLATTENED ALL POSITIONS'));
      } else if (key === 'c') {
        e.preventDefault();
        void handleCancelAllOrders();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.hotkeysEnabled, handleQuickOrder, handleCancelAllOrders, flashHotkeyMsg]);

  // Auto-breakeven & trailing stop monitor for open paper positions
  useEffect(() => {
    const beR = settings.autoBreakevenR ?? 0;
    const trailTicks = settings.trailingStopTicks ?? 0;
    if (beR <= 0 && trailTicks <= 0) return;

    for (const pos of positions) {
      if (pos.qty <= 0) continue;
      const q = quotes[pos.symbol];
      if (!q) continue;
      const slOrd = orders.find(
        (o) =>
          o.symbol === pos.symbol &&
          o.status === 'WORKING' &&
          (o.bracketRole === 'STOP_LOSS' || o.orderType === 'STOP') &&
          o.stopPrice !== undefined
      );
      if (!slOrd || !slOrd.stopPrice) continue;
      const asset = assets.find((a) => a.symbol === pos.symbol);
      const tickSize = asset?.forexSpec?.pipSize ?? asset?.futuresSpec?.tickSize ?? (q.last > 500 ? 0.25 : 0.05);
      const decimals = asset?.forexSpec?.decimals ?? 2;
      const isLong = pos.side === 'LONG';

      // Auto-Breakeven
      if (beR > 0) {
        const riskDist = Math.abs(pos.avgEntryPrice - slOrd.stopPrice);
        if (riskDist > tickSize * 0.5) {
          const gainDist = isLong ? q.last - pos.avgEntryPrice : pos.avgEntryPrice - q.last;
          const alreadyAtBe = isLong
            ? slOrd.stopPrice >= pos.avgEntryPrice
            : slOrd.stopPrice <= pos.avgEntryPrice;
          if (!alreadyAtBe && gainDist >= riskDist * beR) {
            void handleModifyOrderPrice(slOrd.id, { stopPrice: pos.avgEntryPrice });
            flashHotkeyMsg(`AUTO-BE TRIGGERED: ${pos.symbol} @ ${pos.avgEntryPrice.toFixed(decimals)}`);
            continue;
          }
        }
      }

      // Trailing Stop
      if (trailTicks > 0) {
        const trailDist = trailTicks * tickSize;
        const candidate = Number((isLong ? q.last - trailDist : q.last + trailDist).toFixed(decimals));
        const improved = isLong
          ? candidate > slOrd.stopPrice + tickSize
          : candidate < slOrd.stopPrice - tickSize;
        if (improved) {
          void handleModifyOrderPrice(slOrd.id, { stopPrice: candidate });
        }
      }
    }
  }, [quotes, positions, orders, assets, settings.autoBreakevenR, settings.trailingStopTicks, handleModifyOrderPrice, flashHotkeyMsg]);

  const handleExecuteCommand = (rawCmd: string): { ok: boolean; message: string } => {
    const tokens = rawCmd
      .trim()
      .toUpperCase()
      .replace(/<EQUITY>|<INST>|<GO>/g, '')
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return { ok: false, message: 'Empty command' };

    const knownSymbols = new Set(assets.map((a) => a.symbol));
    let matchedSymbol: string | null = null;
    for (const tok of tokens) {
      if (knownSymbols.has(tok)) {
        matchedSymbol = tok;
        setSelectedSymbol(tok);
        setStrategyConfig((prev) => ({ ...prev, symbol: tok }));
      }
    }

    const joined = tokens.join(' ');
    if (
      joined.includes('PROP') ||
      joined.includes('APEX') ||
      joined.includes('TOPSTEP') ||
      joined.includes('FUNDEDNEXT')
    ) {
      setActiveTab('PROP');
      return { ok: true, message: 'Opened Futures Prop Firm Lab [F3]' };
    }
    if (joined.includes('OPT') || joined.includes('OMON') || joined.includes('GREEKS')) {
      setActiveTab('OPT');
      return { ok: true, message: 'Opened Options Chain & Strategy Lab [F4]' };
    }
    if (joined.includes('NEWS') || joined.includes('WIRE') || joined.includes('TOP') || joined.includes('HEADLINES')) {
      setActiveTab('NEWS');
      return { ok: true, message: 'Opened Financial News Wire [F9]' };
    }
    if (joined.includes('HELP') || joined.includes('FAQ') || joined.includes('MANUAL')) {
      setActiveTab('HELP');
      return { ok: true, message: 'Opened Reference Manual & FAQ [F10]' };
    }
    if (joined.includes('RPLY') || joined.includes('REPLAY') || joined.includes('SIM')) {
      setActiveTab('RPLY');
      return { ok: true, message: 'Opened Market Replay Simulator [F11]' };
    }
    if (joined === 'DOM' || joined.includes('BOOK') || joined.includes('LADDER')) {
      setDomMaximized(true);
      return { ok: true, message: `Maximized L2 DOM for ${matchedSymbol ?? selectedSymbol}` };
    }
    if (joined === 'SET' || joined.includes('SETTING') || joined.includes('PREF')) {
      setSettingsOpen(true);
      return { ok: true, message: 'Opened Terminal Settings' };
    }
    if (joined === 'ALRT' || joined.includes('ALERT')) {
      setAlertsOpen(true);
      return { ok: true, message: 'Opened Desk Alerts Center' };
    }
    if (joined === 'RISK' || joined.includes('SIZE') || joined.includes('CALC')) {
      setRiskModalOpen(true);
      return { ok: true, message: 'Opened Position Size & Risk Ticket (ALT+R)' };
    }
    if (joined === 'REVIEW' || joined.includes('EOD') || joined.includes('RECAP')) {
      setActiveTab('TEAR');
      return { ok: true, message: 'Opened Daily Session Review [F5 TEAR]' };
    }
    if (joined === 'FX' || joined === 'FOREX' || joined === 'PIP' || joined === 'FXDESK') {
      setActiveTab('FX');
      return { ok: true, message: 'Opened FX Spot Desk & ECB Strength Matrix [FX]' };
    }
    if (joined === 'SCAN' || joined.includes('SCREENER')) {
      setActiveTab('SCAN');
      return { ok: true, message: 'Opened Multi-Asset Market Scanner [F12]' };
    }
    if (joined.includes('BACKTEST') || joined.includes('LAB')) {
      setActiveTab('LAB');
      if (matchedSymbol) {
        const nextCfg = { ...strategyConfig, symbol: matchedSymbol };
        setStrategyConfig(nextCfg);
        handleRunBacktest(nextCfg);
      } else {
        handleRunBacktest();
      }
      return { ok: true, message: `Executed Backtest ${matchedSymbol ?? strategyConfig.symbol}` };
    }
    if (joined.includes('TEAR')) {
      setActiveTab('TEAR');
      return { ok: true, message: 'Opened Tear Sheet [F5]' };
    }
    if (joined.includes('MODL') || joined.includes('MODEL')) {
      setActiveTab('MODL');
      return { ok: true, message: 'Opened Model Builder [F6]' };
    }
    if (joined.includes('ALGO') || joined.includes('OMS') || joined.includes('PAPER')) {
      setActiveTab('ALGO');
      return { ok: true, message: 'Opened Paper & Algo OMS [F7]' };
    }
    if (joined.includes('CONN') || joined.includes('ALPACA') || joined.includes('IBKR') || joined.includes('BROKER')) {
      setActiveTab('CONN');
      return { ok: true, message: 'Opened Broker Gateway [F8]' };
    }
    if (joined.includes('MKT') || joined.includes('GP')) {
      setActiveTab('MKT');
      return { ok: true, message: `Loaded ${matchedSymbol ?? selectedSymbol} Market Terminal` };
    }
    if (joined.includes('HALT') || joined.includes('KILL')) {
      handleKillAllAlgos();
      return { ok: true, message: 'Halted all running algorithms' };
    }
    if (matchedSymbol) {
      return { ok: true, message: `Loaded ${matchedSymbol}` };
    }
    return { ok: false, message: `Unknown mnemonic: ${tokens[0]}` };
  };

  const runningAlgosCount = useMemo(
    () => algos.filter((a) => a.status === 'RUNNING').length,
    [algos]
  );

  const handleApplyWorkspace = (id: string) => {
    const preset = workspacePresets.find((w) => w.id === id);
    if (!preset) return;
    setActivePresetId(preset.id);
    setActiveTab(preset.tab);
    setSelectedSymbol(preset.symbol);
    setStrategyConfig((prev) => ({ ...prev, symbol: preset.symbol }));
    setTimeframe(preset.timeframe);
    setSettings((prev) => ({ ...prev, uiDensity: preset.density }));
    setOverlays(preset.overlays);
  };

  const handleSaveWorkspace = (name: string) => {
    const next: WorkspacePreset = {
      id: `WS-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      name,
      tab: activeTab,
      symbol: selectedSymbol,
      timeframe,
      density: settings.uiDensity,
      overlays,
    };
    setWorkspacePresets((prev) => [...prev, next]);
    setActivePresetId(next.id);
  };

  return (
    <div
      data-density={settings.uiDensity}
      className="min-h-screen bg-black text-[#FF9900] flex flex-col"
    >
      <TerminalHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedSymbol={selectedSymbol}
        onSelectSymbol={(sym) => {
          setSelectedSymbol(sym);
          setStrategyConfig((prev) => ({ ...prev, symbol: sym }));
        }}
        onRunBacktest={() => handleRunBacktest()}
        onKillAllAlgos={handleKillAllAlgos}
        onExecuteCommand={handleExecuteCommand}
        brokerStatus={brokerStatus}
        quotes={quotes}
        streamConnected={streamConnected}
        runningAlgosCount={runningAlgosCount}
        cloudUserEmail={cloudUser?.email ?? null}
        onOpenCloudModal={() => setCloudModalOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSecurity={() => setSecurityOpen(true)}
        onOpenMaxDom={() => setDomMaximized(true)}
        onOpenAlerts={() => setAlertsOpen(true)}
        triggeredAlertsCount={alerts.filter((a) => a.triggered).length}
        tapeSpeed={settings.tapeSpeed}
        presets={workspacePresets}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyWorkspace}
        onSavePreset={handleSaveWorkspace}
        macroCountdown={macroCountdown}
      />

      <main className="flex-1">
        {activeTab === 'MKT' && (
          <MarketAnalysisView
            assets={assets}
            quotes={quotes}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={(sym) => {
              setSelectedSymbol(sym);
              setStrategyConfig((prev) => ({ ...prev, symbol: sym }));
            }}
            timeframe={timeframe}
            onChangeTimeframe={setTimeframe}
            bars={marketBars}
            barsLoading={barsLoading}
            onSendToBacktest={handleSendToBacktest}
            onOpenDomTrade={() => setActiveTab('ALGO')}
            onMaximizeDom={() => setDomMaximized(true)}
            newsItems={newsItems}
            onOpenNews={() => setActiveTab('NEWS')}
            overlays={overlays}
            onChangeOverlays={setOverlays}
            savedLevelsMap={savedLevelsMap}
            onChangeSavedLevelsMap={setSavedLevelsMap}
            watchlists={watchlists}
            onCreateWatchlist={(name) => {
              const id = `WL-${Date.now().toString(36).toUpperCase().slice(-5)}`;
              setWatchlists((prev) => [...prev, { id, name, symbols: [selectedSymbol] }]);
            }}
            onDeleteWatchlist={(id) =>
              setWatchlists((prev) => prev.filter((w) => w.id !== id))
            }
            onToggleWatchlistSymbol={(wlId, sym) =>
              setWatchlists((prev) =>
                prev.map((w) =>
                  w.id !== wlId
                    ? w
                    : {
                        ...w,
                        symbols: w.symbols.includes(sym)
                          ? w.symbols.filter((s) => s !== sym)
                          : [...w.symbols, sym],
                      }
                )
              )
            }
            positionBracket={activePositionBracket}
            hotkeysEnabled={Boolean(settings.hotkeysEnabled)}
            onToggleHotkeys={(enabled) => setSettings((prev) => ({ ...prev, hotkeysEnabled: enabled }))}
            onQuickOrder={(side) => void handleQuickOrder(side)}
            onFlattenAll={() => void handleFlattenAll().then(() => flashHotkeyMsg('FLATTENED ALL POSITIONS'))}
            onCancelAllOrders={() => void handleCancelAllOrders()}
            onMoveStopToBreakeven={() => void handleMoveStopToBreakeven()}
            hotkeyFeedback={hotkeyFeedback}
          />
        )}

        {activeTab === 'FX' && (
          <ForexDeskView
            assets={assets}
            quotes={quotes}
            economicEvents={economicEvents}
            defaultAccountBalance={brokerStatus?.equity ?? 50000}
            onOpenChart={(sym) => {
              setSelectedSymbol(sym);
              setStrategyConfig((prev) => ({ ...prev, symbol: sym }));
              setActiveTab('MKT');
            }}
            onSendToBacktest={handleSendToBacktest}
            onSubmitOrder={handleSubmitOrder}
          />
        )}

        {activeTab === 'SCAN' && (
          <MarketScannerView
            assets={assets}
            quotes={quotes}
            watchlists={watchlists}
            onOpenChart={(sym) => {
              setSelectedSymbol(sym);
              setStrategyConfig((prev) => ({ ...prev, symbol: sym }));
              setActiveTab('MKT');
            }}
            onOpenRiskTicket={(sym) => {
              setSelectedSymbol(sym);
              setRiskModalOpen(true);
            }}
          />
        )}

        {activeTab === 'LAB' && (
          <BacktestLabView
            assets={assets}
            presets={presets}
            config={strategyConfig}
            onChangeConfig={setStrategyConfig}
            onRunBacktest={handleRunBacktest}
            result={backtestResult}
            history={backtestHistory}
            onSelectHistoryRun={(run) => {
              setBacktestResult(run);
              setStrategyConfig(run.config);
            }}
            onOpenTearSheet={() => setActiveTab('TEAR')}
            bars={labBars}
            benchmarkBars={benchmarkBars}
          />
        )}

        {activeTab === 'PROP' && (
          <PropFirmLabView
            assets={assets}
            config={strategyConfig}
            economicEvents={economicEvents}
            onChangeConfig={setStrategyConfig}
            propAccounts={propAccounts}
            onAddPropAccount={handleAddPropAccount}
            onUpdatePropAccount={handleUpdatePropAccount}
            onDeletePropAccount={handleDeletePropAccount}
            positions={positions}
            defaultRiskUsd={settings.defaultRiskUsd}
            journalEntries={journalEntries}
          />
        )}

        {activeTab === 'OPT' && (
          <OptionsLabView assets={assets} quotes={quotes} />
        )}

        {activeTab === 'TEAR' && (
          <TearSheetView
            result={backtestResult}
            journalEntries={journalEntries}
            onGoToLab={() => setActiveTab('LAB')}
            reflections={sessionReflections}
            onChangeReflections={setSessionReflections}
          />
        )}

        {activeTab === 'MODL' && (
          <ModelBuilderView
            assets={assets}
            config={strategyConfig}
            bars={labBars}
            benchmarkBars={benchmarkBars}
            onSavePreset={(cfg) => {
              setPresets((prev) => [cfg, ...prev.filter((p) => p.id !== cfg.id)]);
              if (cloudUser && autoSync) {
                void saveStrategyToCloud(cloudUser.uid, cfg).catch(() => {});
              }
            }}
            onDeployAlgo={(cfg, maxPosUsd, maxDailyLossUsd) => {
              const newAlgo: DeployedAlgo = {
                id: `ALGO-${Date.now().toString(36).toUpperCase().slice(-5)}`,
                name: cfg.name.toUpperCase().slice(0, 22),
                strategyConfig: cfg,
                status: 'RUNNING',
                provider: brokerStatus?.activeProvider ?? 'SIMULATOR',
                maxPositionUsd: maxPosUsd,
                maxDailyLossUsd,
                deployedAt: Date.now(),
                signalsTriggered: 0,
                ordersExecuted: 0,
                realizedPnl: 0,
                lastSignal: 'DEPLOYED · MONITORING',
                lastCheckAt: Date.now(),
              };
              setAlgos((prev) => [newAlgo, ...prev]);
              setActiveTab('ALGO');
            }}
            onRunInLab={(cfg) => {
              setStrategyConfig(cfg);
              setActiveTab('LAB');
              handleRunBacktest(cfg);
            }}
          />
        )}

        {activeTab === 'ALGO' && (
          <AlgoEngineView
            assets={assets}
            quotes={quotes}
            selectedSymbol={selectedSymbol}
            algos={algos}
            onToggleAlgoStatus={(id, status) =>
              setAlgos((prev) =>
                prev.map((a) => (a.id === id ? { ...a, status, lastCheckAt: Date.now() } : a))
              )
            }
            onRemoveAlgo={(id) => setAlgos((prev) => prev.filter((a) => a.id !== id))}
            onTriggerAlgoTick={handleTriggerAlgoTick}
            brokerStatus={brokerStatus}
            positions={positions}
            orders={orders}
            transfers={transfers}
            guardrails={guardrails}
            journalEntries={journalEntries}
            onSubmitOrder={handleSubmitOrder}
            onManageFunds={handleManageFunds}
            onUpdateGuardrails={handleUpdateGuardrails}
            onSaveJournalEntry={handleUpsertJournal}
            onClosePosition={handleClosePosition}
            onFlattenAll={handleFlattenAll}
            onCancelOrder={handleCancelOrder}
            onMaximizeDom={() => setDomMaximized(true)}
          />
        )}

        {activeTab === 'NEWS' && (
          <NewsWireView
            items={newsItems}
            economicEvents={economicEvents}
            sourcesActive={newsSources}
            fetchedAt={newsFetchedAt}
            loading={newsLoading}
            onRefresh={() => refreshNews(true)}
            onSelectSymbolAndOpenMarket={(sym) => {
              setSelectedSymbol(sym);
              setStrategyConfig((prev) => ({ ...prev, symbol: sym }));
              setActiveTab('MKT');
            }}
          />
        )}

        {activeTab === 'CONN' && (
          <BrokerGatewayView
            brokerStatus={brokerStatus}
            onConnectBroker={handleConnectBroker}
            onRefreshStatus={refreshBrokerData}
          />
        )}

        {activeTab === 'RPLY' && (
          <MarketReplayView
            assets={assets}
            defaultSymbol={selectedSymbol}
            onLogJournal={handleLogReplayJournal}
          />
        )}

        {activeTab === 'HELP' && (
          <HelpCenterView onNavigateTab={setActiveTab} />
        )}
      </main>

      <CloudWorkspaceModal
        open={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        user={cloudUser}
        authLoading={authLoading}
        autoSync={autoSync}
        onToggleAutoSync={setAutoSync}
        cloudCounts={cloudCounts}
        lastSyncedAt={lastSyncedAt}
        onSignIn={async () => {
          const cred = await signInWithPopup(auth, googleProvider);
          await ensureUserProfile(cred.user, strategyConfig.capital);
          await loadCloudData(cred.user);
        }}
        onSignOut={async () => {
          await signOut(auth);
        }}
        onSaveSnapshot={async () => {
          if (!cloudUser) throw new Error('Sign in first.');
          const saved = await saveWorkspaceSnapshotToCloud(cloudUser, {
            activeConfig: strategyConfig,
            journalEntries,
            lastBacktest: backtestResult,
            propAccounts,
            transfers,
          });
          await saveWorkspaceStateToCloud(cloudUser, {
            savedLevels: savedLevelsMap,
            reflections: sessionReflections,
            watchlists: watchlists.filter((w) => !w.builtIn),
            alerts,
            presets: workspacePresets.filter((p) => !p.builtIn),
          });
          await saveSettingsToCloud(cloudUser, settings);
          setCloudCounts(saved);
          setLastSyncedAt(Date.now());
        }}
        onLoadWorkspace={async () => {
          if (!cloudUser) throw new Error('Sign in first.');
          await loadCloudData(cloudUser);
        }}
        localSyncSummary={{
          levels: Object.values(savedLevelsMap).reduce((s, arr) => s + arr.length, 0),
          watchlists: watchlists.filter((w) => !w.builtIn).length,
          alerts: alerts.length,
          presets: workspacePresets.filter((p) => !p.builtIn).length,
        }}
        onExportJson={() => {
          const payload = {
            version: 1,
            exportedAt: new Date().toISOString(),
            settings,
            savedLevelsMap,
            sessionReflections,
            watchlists: watchlists.filter((w) => !w.builtIn),
            alerts,
            workspacePresets: workspacePresets.filter((p) => !p.builtIn),
            propAccounts,
          };
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `IRIDIUM663_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onImportJson={(rawText) => {
          try {
            const data = JSON.parse(rawText) as {
              settings?: Partial<TerminalSettings>;
              savedLevelsMap?: Record<string, number[]>;
              sessionReflections?: Record<string, string>;
              watchlists?: WatchlistGroup[];
              alerts?: DeskAlertRule[];
              workspacePresets?: WorkspacePreset[];
              propAccounts?: TrackedPropAccount[];
            };
            if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
            if (data.savedLevelsMap) setSavedLevelsMap(data.savedLevelsMap);
            if (data.sessionReflections) setSessionReflections(data.sessionReflections);
            if (Array.isArray(data.watchlists)) {
              setWatchlists([...BUILT_IN_WATCHLISTS, ...data.watchlists.filter((w) => !w.builtIn)]);
            }
            if (Array.isArray(data.alerts)) setAlerts(data.alerts);
            if (Array.isArray(data.workspacePresets)) {
              setWorkspacePresets([
                ...BUILT_IN_WORKSPACES,
                ...data.workspacePresets.filter((p) => !p.builtIn),
              ]);
            }
            if (Array.isArray(data.propAccounts) && data.propAccounts.length > 0) {
              setPropAccounts(data.propAccounts);
            }
            return { ok: true, message: 'Workspace backup restored.' };
          } catch {
            return { ok: false, message: 'Invalid JSON backup file.' };
          }
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdate={(next) => {
          setSettings(next);
          if (next.defaultSymbol !== settings.defaultSymbol) {
            setSelectedSymbol(next.defaultSymbol);
          }
          if (next.defaultTimeframe !== settings.defaultTimeframe) {
            setTimeframe(next.defaultTimeframe);
          }
          if (cloudUser && autoSync) {
            void saveSettingsToCloud(cloudUser, next).catch(() => {});
          }
        }}
        autoSync={autoSync}
        onToggleAutoSync={setAutoSync}
      />

      <DomModalWorkspace
        open={domMaximized}
        onClose={() => setDomMaximized(false)}
        symbol={selectedSymbol}
        onSelectSymbol={(sym) => {
          setSelectedSymbol(sym);
          setStrategyConfig((prev) => ({ ...prev, symbol: sym }));
        }}
        assets={assets}
        quotes={quotes}
        orders={orders}
        positions={positions}
        settings={settings}
        onSubmitOrder={handleSubmitOrder}
        onFlattenAll={handleFlattenAll}
      />

      <AlertsCenterModal
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        alerts={alerts}
        onUpdateAlerts={setAlerts}
        alertLog={alertLog}
        onClearLog={() => setAlertLog([])}
        quotes={quotes}
        defaultSymbol={selectedSymbol}
        soundEnabled={alertSound}
        onToggleSound={setAlertSound}
        desktopNotify={desktopNotify}
        onToggleDesktopNotify={setDesktopNotify}
      />

      <RiskCalculatorModal
        open={riskModalOpen}
        onClose={() => setRiskModalOpen(false)}
        assets={assets}
        quotes={quotes}
        defaultSymbol={selectedSymbol}
        defaultRiskUsd={settings.defaultRiskUsd}
        onSubmitOrder={handleSubmitOrder}
      />

      <SecurityPasswordModal
        open={securityOpen}
        source={authSource}
        lockPolicy={lockPolicy}
        onChangeLockPolicy={onChangeLockPolicy}
        idleStatus={idleStatus}
        onEnableOsScreenLock={onEnableOsScreenLock}
        onClose={() => setSecurityOpen(false)}
        onLockNow={onLockTerminal}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  const [authState, setAuthState] = useState<{
    loading: boolean;
    configured: boolean;
    source: 'ENV' | 'LOCAL' | 'NONE';
    authenticated: boolean;
  }>({
    loading: true,
    configured: true,
    source: 'NONE',
    authenticated: false,
  });

  const checkAuthStatus = useCallback(async () => {
    try {
      const resp = await apiFetch('/api/auth/status');
      if (!resp.ok) throw new Error('status error');
      const data = (await resp.json()) as {
        configured: boolean;
        source: 'ENV' | 'LOCAL' | 'NONE';
        authenticated: boolean;
      };
      setAuthState({
        loading: false,
        configured: data.configured,
        source: data.source,
        authenticated: data.authenticated,
      });
    } catch {
      setAuthState({ loading: false, configured: false, source: 'NONE', authenticated: false });
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
    setUnauthorizedHandler(() => {
      setAuthState((prev) => ({ ...prev, authenticated: false }));
    });
    return () => setUnauthorizedHandler(null);
  }, [checkAuthStatus]);

  const [lockPolicy, setLockPolicy] = useState<LockPolicy>(() => loadLockPolicy());

  const handleChangeLockPolicy = useCallback((next: LockPolicy) => {
    setLockPolicy(next);
    saveLockPolicy(next);
  }, []);

  const handleLock = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setAuthState((prev) => ({ ...prev, authenticated: false }));
  }, []);

  const { idleStatus, requestOsScreenLock } = useScreenSleepLock(
    authState.authenticated,
    lockPolicy,
    () => {
      void handleLock();
    }
  );

  if (authState.loading) {
    return (
      <div className="min-h-screen w-full bg-[#020305] text-[#FF9900] flex items-center justify-center font-mono text-sm tracking-[0.2em]">
        IRIDIUM663 · INITIALIZING SECURITY...
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <>
        <TerminalAuthGate
          configured={authState.configured}
          source={authState.source}
          onUnlocked={(source) =>
            setAuthState({ loading: false, configured: true, source, authenticated: true })
          }
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <TerminalWorkspace
      authSource={authState.source}
      lockPolicy={lockPolicy}
      onChangeLockPolicy={handleChangeLockPolicy}
      idleStatus={idleStatus}
      onEnableOsScreenLock={requestOsScreenLock}
      onLockTerminal={handleLock}
    />
  );
}

