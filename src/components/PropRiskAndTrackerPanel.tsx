import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Copy,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { Position, TrackedPropAccount } from '../types/quant';

interface FuturesPair {
  mini: string;
  micro: string;
  name: string;
  miniTickVal: number;
  microTickVal: number;
  tickSize: number;
  miniCommRt: number;
  microCommRt: number;
}

const FUTURES_PAIRS: FuturesPair[] = [
  { mini: 'ES', micro: 'MES', name: 'E-mini / Micro S&P 500', miniTickVal: 12.5, microTickVal: 1.25, tickSize: 0.25, miniCommRt: 4.5, microCommRt: 1.24 },
  { mini: 'NQ', micro: 'MNQ', name: 'E-mini / Micro Nasdaq-100', miniTickVal: 5.0, microTickVal: 0.5, tickSize: 0.25, miniCommRt: 4.5, microCommRt: 1.24 },
  { mini: 'RTY', micro: 'M2K', name: 'E-mini / Micro Russell 2000', miniTickVal: 5.0, microTickVal: 0.5, tickSize: 0.1, miniCommRt: 4.5, microCommRt: 1.24 },
  { mini: 'YM', micro: 'MYM', name: 'E-mini / Micro Dow Jones', miniTickVal: 5.0, microTickVal: 0.5, tickSize: 1.0, miniCommRt: 4.5, microCommRt: 1.24 },
  { mini: 'GC', micro: 'MGC', name: 'Gold / Micro Gold', miniTickVal: 10.0, microTickVal: 1.0, tickSize: 0.1, miniCommRt: 5.2, microCommRt: 1.64 },
  { mini: 'CL', micro: 'MCL', name: 'Crude Oil / Micro Crude', miniTickVal: 10.0, microTickVal: 1.0, tickSize: 0.01, miniCommRt: 5.2, microCommRt: 1.64 },
];

export const PropRiskCalculatorPanel: React.FC = () => {
  const [pairIdx, setPairIdx] = useState(0);
  const [accountSize, setAccountSize] = useState(50000);
  const [trailingDd, setTrailingDd] = useState(2500);
  const [dll, setDll] = useState(1250);
  const [riskPerTrade, setRiskPerTrade] = useState(350);
  const [stopTicks, setStopTicks] = useState(12);
  const [targetR, setTargetR] = useState(2);

  const pair = FUTURES_PAIRS[pairIdx];

  const calc = useMemo(() => {
    const miniRiskPerContract = stopTicks * pair.miniTickVal + pair.miniCommRt;
    const microRiskPerContract = stopTicks * pair.microTickVal + pair.microCommRt;
    const maxMini = Math.floor(riskPerTrade / Math.max(0.01, miniRiskPerContract));
    const maxMicro = Math.floor(riskPerTrade / Math.max(0.01, microRiskPerContract));
    const hybridMini = Math.floor(riskPerTrade / Math.max(0.01, miniRiskPerContract));
    const remainder = Math.max(0, riskPerTrade - hybridMini * miniRiskPerContract);
    const hybridMicro = Math.floor(remainder / Math.max(0.01, microRiskPerContract));

    const tradesToDll = dll > 0 ? Math.floor(dll / Math.max(1, riskPerTrade)) : 0;
    const tradesToBlow = Math.floor(trailingDd / Math.max(1, riskPerTrade));
    const stopPoints = stopTicks * pair.tickSize;
    const targetPoints = stopPoints * targetR;
    const rewardUsd = riskPerTrade * targetR;
    const riskPctDd = (riskPerTrade / Math.max(1, trailingDd)) * 100;
    const riskPctAcct = (riskPerTrade / Math.max(1, accountSize)) * 100;

    return {
      miniRiskPerContract,
      microRiskPerContract,
      maxMini,
      maxMicro,
      hybridMini,
      hybridMicro,
      tradesToDll,
      tradesToBlow,
      stopPoints,
      targetPoints,
      rewardUsd,
      riskPctDd,
      riskPctAcct,
    };
  }, [pair, stopTicks, riskPerTrade, dll, trailingDd, targetR, accountSize]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 font-mono text-xs tabular-nums">
      <div className="lg:col-span-5 bg-[#080808] border border-[#261D10] p-3 space-y-3">
        <div className="flex items-center gap-2 border-b border-[#1E170C] pb-2">
          <Calculator className="w-4 h-4 text-[#FF9900]" />
          <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
            PROP CONTRACT SIZING INPUTS
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="col-span-2">
            <span className="block text-[10px] text-[#8C734B] mb-1">INSTRUMENT PAIR (MINI / MICRO)</span>
            <select
              value={pairIdx}
              onChange={(e) => setPairIdx(Number(e.target.value))}
              className="w-full bg-[#120C05] border border-[#4F330B] px-2.5 py-1.5 text-[#FFD000] font-bold"
            >
              {FUTURES_PAIRS.map((p, i) => (
                <option key={p.mini} value={i}>
                  {p.mini} / {p.micro} — {p.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="block text-[10px] text-[#8C734B] mb-1">ACCOUNT SIZE ($)</span>
            <input
              type="number"
              step="5000"
              value={accountSize}
              onChange={(e) => setAccountSize(Math.max(1000, Number(e.target.value)))}
              className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#E5E5E5]"
            />
          </label>
          <label>
            <span className="block text-[10px] text-[#8C734B] mb-1">TRAILING DD ($)</span>
            <input
              type="number"
              step="250"
              value={trailingDd}
              onChange={(e) => setTrailingDd(Math.max(100, Number(e.target.value)))}
              className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#FFD000]"
            />
          </label>
          <label>
            <span className="block text-[10px] text-[#8C734B] mb-1">DAILY LOSS LIMIT ($)</span>
            <input
              type="number"
              step="250"
              value={dll}
              onChange={(e) => setDll(Math.max(0, Number(e.target.value)))}
              className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#FF453A]"
            />
          </label>
          <label>
            <span className="block text-[10px] text-[#00D26A] mb-1">MAX RISK / TRADE ($)</span>
            <input
              type="number"
              step="50"
              value={riskPerTrade}
              onChange={(e) => setRiskPerTrade(Math.max(10, Number(e.target.value)))}
              className="w-full bg-[#062615] border border-[#007A3D] px-2 py-1.5 text-[#86EFAC] font-bold"
            />
          </label>
          <label>
            <span className="block text-[10px] text-[#8C734B] mb-1">STOP LOSS (TICKS)</span>
            <input
              type="number"
              min={1}
              max={200}
              value={stopTicks}
              onChange={(e) => setStopTicks(Math.max(1, Number(e.target.value)))}
              className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#FF9900]"
            />
          </label>
          <label>
            <span className="block text-[10px] text-[#8C734B] mb-1">TARGET R-MULTIPLE</span>
            <input
              type="number"
              step="0.5"
              min={0.5}
              max={10}
              value={targetR}
              onChange={(e) => setTargetR(Math.max(0.5, Number(e.target.value)))}
              className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#38BDF8]"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
          {[150, 250, 350, 500, 750].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setRiskPerTrade(preset)}
              className="px-2 py-1 bg-[#17120A] border border-[#3B280E] hover:border-[#FF9900] text-[#FFD000] cursor-pointer"
            >
              ${preset} RISK
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-gradient-to-br from-[#170F04] to-[#080603] border border-[#6E440B] p-3">
            <div className="text-[10px] text-[#A88654]">MAX {pair.mini} (MINI)</div>
            <div className="text-3xl font-bold text-[#FF9900] mt-1">{calc.maxMini}x</div>
            <div className="text-[10px] text-[#8C734B] mt-1">
              ${calc.miniRiskPerContract.toFixed(2)} risk/ct incl. RT fee
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#062616] to-[#050C08] border border-[#00A854] p-3">
            <div className="text-[10px] text-[#6EE7B7]">MAX {pair.micro} (MICRO)</div>
            <div className="text-3xl font-bold text-[#00E676] mt-1">{calc.maxMicro}x</div>
            <div className="text-[10px] text-[#8C734B] mt-1">
              ${calc.microRiskPerContract.toFixed(2)} risk/ct incl. RT fee
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#071E29] to-[#050A0E] border border-[#0284C7] p-3">
            <div className="text-[10px] text-[#7DD3FC]">OPTIMAL HYBRID</div>
            <div className="text-2xl font-bold text-[#38BDF8] mt-1">
              {calc.hybridMini} {pair.mini} + {calc.hybridMicro} {pair.micro}
            </div>
            <div className="text-[10px] text-[#8C734B] mt-1">
              Fits tightly inside ${riskPerTrade} budget
            </div>
          </div>
        </div>

        <div className="bg-[#080808] border border-[#261D10] p-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <div className="text-[10px] text-[#8C734B]">STOP / TARGET DIST</div>
            <div className="text-sm font-bold text-[#E5E5E5] mt-0.5">
              {calc.stopPoints.toFixed(2)} pt / {calc.targetPoints.toFixed(2)} pt
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">TARGET REWARD ({targetR}R)</div>
            <div className="text-sm font-bold text-[#00D26A] mt-0.5">
              +${calc.rewardUsd.toFixed(0)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">% OF TRAILING DD</div>
            <div
              className={`text-sm font-bold mt-0.5 ${
                calc.riskPctDd > 25 ? 'text-[#FF3B30]' : calc.riskPctDd > 15 ? 'text-[#FFD000]' : 'text-[#00D26A]'
              }`}
            >
              {calc.riskPctDd.toFixed(1)}% ({calc.riskPctAcct.toFixed(2)}% acct)
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">CONSECUTIVE LOSSES TO DLL</div>
            <div className="text-sm font-bold text-[#FFD000] mt-0.5">
              {dll > 0 ? `${calc.tradesToDll} trades` : 'NO DLL'}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">CONSECUTIVE LOSSES TO BLOW</div>
            <div className="text-sm font-bold text-[#FF453A] mt-0.5">
              {calc.tradesToBlow} trades
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8C734B]">RISK GUIDANCE</div>
            <div className="text-[11px] font-bold text-[#38BDF8] mt-0.5">
              {calc.riskPctDd <= 12 ? 'INSTITUTIONAL SAFE' : calc.riskPctDd <= 22 ? 'BALANCED EVAL' : 'AGGRESSIVE — REDUCE SIZE'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface MultiAccountTrackerPanelProps {
  accounts: TrackedPropAccount[];
  positions?: Position[];
  defaultRiskUsd?: number;
  onAddAccount: (acct: TrackedPropAccount) => void;
  onUpdateAccount: (acct: TrackedPropAccount) => void;
  onDeleteAccount: (id: string) => void;
}

const CLUSTER_MAP: Record<string, string> = {
  ES: 'US EQUITY BETA',
  MES: 'US EQUITY BETA',
  NQ: 'US EQUITY BETA',
  MNQ: 'US EQUITY BETA',
  RTY: 'US EQUITY BETA',
  M2K: 'US EQUITY BETA',
  YM: 'US EQUITY BETA',
  SPY: 'US EQUITY BETA',
  QQQ: 'US EQUITY BETA',
  NVDA: 'US EQUITY BETA',
  AAPL: 'US EQUITY BETA',
  MSFT: 'US EQUITY BETA',
  GC: 'METALS',
  MGC: 'METALS',
  CL: 'ENERGY',
  MCL: 'ENERGY',
  'BTC-USD': 'CRYPTO',
  'ETH-USD': 'CRYPTO',
};

export const MultiAccountTrackerPanel: React.FC<MultiAccountTrackerPanelProps> = ({
  accounts,
  positions = [],
  defaultRiskUsd = 350,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
}) => {
  const [firmName, setFirmName] = useState('Apex Trader');
  const [label, setLabel] = useState('APEX-50K-02');
  const [phase, setPhase] = useState<'EVAL' | 'PA' | 'FUNDED'>('EVAL');
  const [accountSize, setAccountSize] = useState(50000);
  const [profitTarget, setProfitTarget] = useState(3000);
  const [maxDrawdown, setMaxDrawdown] = useState(2500);
  const [consistencyPct, setConsistencyPct] = useState(30);
  const [copyGroup, setCopyGroup] = useState('GROUP-A');
  const [copyTradePnl, setCopyTradePnl] = useState(500);
  const [selectedGroup, setSelectedGroup] = useState('GROUP-A');

  const groups = useMemo(
    () => Array.from(new Set(accounts.map((a) => a.copyGroup))),
    [accounts]
  );

  const summary = useMemo(() => {
    const totalCapital = accounts.reduce((s, a) => s + a.accountSize, 0);
    const totalNetPnl = accounts.reduce(
      (s, a) => s + (a.currentBalance - a.accountSize),
      0
    );
    const totalCushion = accounts.reduce((s, a) => {
      const floor = a.highWaterMark - a.maxDrawdown;
      return s + (a.currentBalance - floor);
    }, 0);
    const groupCount = accounts.filter((a) => a.copyGroup === selectedGroup).length;
    const atRiskAccounts = accounts.filter((a) => {
      const floor = a.highWaterMark - a.maxDrawdown;
      const cushion = a.currentBalance - floor;
      return cushion <= a.maxDrawdown * 0.25;
    });
    const combinedDeskRisk = defaultRiskUsd * Math.max(1, groupCount);
    const totalDllBudget = accounts.reduce((s, a) => s + (a.dailyLossLimit || 0), 0);

    // Group open live positions by correlation cluster
    const clusters = new Map<string, { symbols: string[]; sides: Set<string>; notional: number }>();
    for (const p of positions) {
      const cluster = CLUSTER_MAP[p.symbol] ?? 'OTHER';
      const cur = clusters.get(cluster) ?? { symbols: [], sides: new Set<string>(), notional: 0 };
      cur.symbols.push(`${p.side === 'LONG' ? '+' : '-'}${p.qty} ${p.symbol}`);
      cur.sides.add(p.side);
      cur.notional += Math.abs(p.marketValue);
      clusters.set(cluster, cur);
    }

    const correlatedWarnings = Array.from(clusters.entries())
      .filter(([, c]) => c.symbols.length >= 2)
      .map(([name, c]) => ({
        name,
        symbols: c.symbols,
        stackedDirection: c.sides.size === 1,
        notional: c.notional,
      }));

    return {
      totalCapital,
      totalNetPnl,
      totalCushion,
      groupCount,
      copiedTotal: copyTradePnl * groupCount,
      atRiskAccounts,
      combinedDeskRisk,
      totalDllBudget,
      correlatedWarnings,
    };
  }, [accounts, selectedGroup, copyTradePnl, positions, defaultRiskUsd]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `PROP-${Date.now().toString(36).toUpperCase()}`;
    onAddAccount({
      id,
      firmName: firmName.trim() || 'Prop Firm',
      label: label.trim() || id,
      phase,
      accountSize,
      currentBalance: accountSize,
      highWaterMark: accountSize,
      profitTarget,
      maxDrawdown,
      dailyLossLimit: phase === 'EVAL' ? 0 : Math.round(maxDrawdown * 0.5),
      bestDayPnl: 0,
      consistencyPct,
      tradingDays: 0,
      minTradingDays: phase === 'EVAL' ? 1 : 8,
      copyGroup: copyGroup.trim().toUpperCase() || 'GROUP-A',
    });
    setLabel(`${firmName.split(' ')[0].toUpperCase()}-${Math.round(accountSize / 1000)}K-${accounts.length + 1}`);
  };

  const applyCopyTrade = () => {
    for (const a of accounts) {
      if (a.copyGroup !== selectedGroup) continue;
      const nextBal = Math.max(0, a.currentBalance + copyTradePnl);
      onUpdateAccount({
        ...a,
        currentBalance: nextBal,
        highWaterMark: Math.max(a.highWaterMark, nextBal),
        bestDayPnl: Math.max(a.bestDayPnl, copyTradePnl),
        tradingDays: a.tradingDays + 1,
      });
    }
  };

  return (
    <div className="space-y-3 font-mono text-xs tabular-nums">
      {/* Portfolio Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">TOTAL ALLOCATED CAPITAL</div>
          <div className="text-lg font-bold text-[#FFD000]">
            ${summary.totalCapital.toLocaleString('en-US')}
          </div>
          <div className="text-[10px] text-[#8C734B]">{accounts.length} active accounts</div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">COMBINED NET PNL</div>
          <div className={`text-lg font-bold ${summary.totalNetPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
            {summary.totalNetPnl >= 0 ? '+' : '-'}${Math.abs(summary.totalNetPnl).toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-[#080808] border border-[#261D10] p-3">
          <div className="text-[10px] text-[#8C734B]">TOTAL DD CUSHION</div>
          <div className="text-lg font-bold text-[#38BDF8]">
            ${summary.totalCushion.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-gradient-to-br from-[#170F04] to-[#080603] border border-[#6E440B] p-3">
          <div className="text-[10px] text-[#FF9900] flex items-center gap-1 font-bold">
            <Copy className="w-3 h-3" />
            <span>COPY-TRADE SIMULATOR</span>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="bg-[#120C05] border border-[#4F330B] px-1 py-0.5 text-[10px] text-[#FFD000]"
            >
              {(groups.length ? groups : ['GROUP-A']).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="100"
              value={copyTradePnl}
              onChange={(e) => setCopyTradePnl(Number(e.target.value))}
              className="w-20 bg-[#120C05] border border-[#4F330B] px-1.5 py-0.5 text-[10px] text-[#E5E5E5]"
            />
            <button
              type="button"
              onClick={applyCopyTrade}
              className="px-2 py-0.5 bg-[#FF9900] text-black text-[10px] font-bold cursor-pointer"
            >
              APPLY
            </button>
          </div>
          <div className="text-[9px] text-[#8C734B] mt-1">
            {summary.groupCount}x accts ={' '}
            <strong className={summary.copiedTotal >= 0 ? 'text-[#00D26A]' : 'text-[#FF453A]'}>
              {summary.copiedTotal >= 0 ? '+' : '-'}${Math.abs(summary.copiedTotal).toLocaleString()}
            </strong>
          </div>
        </div>
      </div>

      {/* Cross-Account Exposure & Correlation Guardrails */}
      <div className="bg-[#090704] border border-[#4F330B] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#FF9900] font-bold text-[11px]">
            <ShieldAlert className="w-4 h-4" />
            <span>CROSS-ACCOUNT EXPOSURE &amp; CORRELATION GUARDRAILS</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px]">
            <span className="text-[#A88654]">
              COPY-GROUP RISK ({selectedGroup}):{' '}
              <strong className="text-[#FFD000]">
                ${summary.combinedDeskRisk.toLocaleString()} / trade ({summary.groupCount}x × ${defaultRiskUsd})
              </strong>
            </span>
            <span className="text-[#A88654]">
              TOTAL DLL CAP:{' '}
              <strong className="text-[#38BDF8]">
                {summary.totalDllBudget > 0 ? `$${summary.totalDllBudget.toLocaleString()}` : 'NONE SET'}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          {summary.correlatedWarnings.map((w) => (
            <span
              key={w.name}
              className="px-2 py-1 bg-[#2B1904] border border-[#FF9900] text-[#FFD000] flex items-center gap-1"
            >
              <AlertTriangle className="w-3 h-3 text-[#FF9900]" />
              <span>
                {w.name} STACKED: {w.symbols.join(', ')}
                {w.stackedDirection ? ' (SAME DIR)' : ''}
              </span>
            </span>
          ))}
          {summary.atRiskAccounts.length > 0 && (
            <span className="px-2 py-1 bg-[#2B0B0B] border border-[#FF3B30] text-[#FCA5A5] font-bold">
              {summary.atRiskAccounts.length} ACCT &lt; 25% DD CUSHION
            </span>
          )}
          {summary.correlatedWarnings.length === 0 && summary.atRiskAccounts.length === 0 && (
            <span className="px-2 py-1 bg-[#062916] border border-[#00A854] text-[#86EFAC] font-bold">
              ALL EXPOSURE GUARDRAILS NOMINAL
            </span>
          )}
        </div>
      </div>

      {/* Accounts Table */}
      <div className="bg-[#080808] border border-[#261D10] overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-[#120D07] border-b border-[#261D10] text-[#A88654]">
              <th className="py-2 px-2.5 text-left">ACCOUNT</th>
              <th className="py-2 px-2 text-center">PHASE</th>
              <th className="py-2 px-2 text-center">COPY</th>
              <th className="py-2 px-2 text-right">BALANCE</th>
              <th className="py-2 px-2 text-right">NET PNL</th>
              <th className="py-2 px-2 text-right">FLOOR / CUSHION</th>
              <th className="py-2 px-2 text-right">TARGET %</th>
              <th className="py-2 px-2 text-right">CONSISTENCY</th>
              <th className="py-2 px-2 text-center">STATUS</th>
              <th className="py-2 px-2 text-right">QUICK EDIT</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => {
              const netPnl = a.currentBalance - a.accountSize;
              const floor = a.highWaterMark - a.maxDrawdown;
              const cushion = a.currentBalance - floor;
              const targetPct = a.profitTarget > 0 ? Math.min(100, (netPnl / a.profitTarget) * 100) : 100;
              const bestDayRatio = netPnl > 0 ? (a.bestDayPnl / netPnl) * 100 : 0;
              const consistencyOk = a.consistencyPct === 0 || netPnl <= 0 || bestDayRatio <= a.consistencyPct;
              const payoutReady =
                netPnl >= a.profitTarget &&
                a.tradingDays >= a.minTradingDays &&
                consistencyOk &&
                cushion > 0;
              const blown = cushion <= 0;

              return (
                <tr key={a.id} className="border-b border-[#1A140B] hover:bg-[#120E08]">
                  <td className="py-2 px-2.5">
                    <div className="font-bold text-[#FF9900]">{a.label}</div>
                    <div className="text-[10px] text-[#8C734B]">
                      {a.firmName} · ${(a.accountSize / 1000).toFixed(0)}K · {a.tradingDays}/{a.minTradingDays}d
                    </div>
                  </td>
                  <td className="py-2 px-2 text-center">
                    <span
                      className={`px-1.5 py-0.5 text-[9px] font-bold border ${
                        a.phase === 'FUNDED'
                          ? 'bg-[#06381D] border-[#00D26A] text-[#6EE7B7]'
                          : a.phase === 'PA'
                          ? 'bg-[#071E29] border-[#38BDF8] text-[#7DD3FC]'
                          : 'bg-[#261705] border-[#FF9900] text-[#FFD000]'
                      }`}
                    >
                      {a.phase}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-center text-[#A88654] text-[10px]">
                    {a.copyGroup}
                  </td>
                  <td className="py-2 px-2 text-right font-bold text-[#E5E5E5]">
                    ${a.currentBalance.toLocaleString('en-US')}
                  </td>
                  <td className={`py-2 px-2 text-right font-bold ${netPnl >= 0 ? 'text-[#00D26A]' : 'text-[#FF3B30]'}`}>
                    {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toLocaleString('en-US')}
                  </td>
                  <td className="py-2 px-2 text-right">
                    <div className="text-[#8C734B]">${floor.toLocaleString('en-US')}</div>
                    <div className={blown ? 'text-[#FF3B30] font-bold' : 'text-[#00D26A]'}>
                      +${cushion.toLocaleString('en-US')}
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right text-[#FFD000]">
                    {targetPct.toFixed(0)}%
                  </td>
                  <td className="py-2 px-2 text-right">
                    <span className={consistencyOk ? 'text-[#00D26A]' : 'text-[#FF453A]'}>
                      {bestDayRatio.toFixed(0)}% / {a.consistencyPct}%
                    </span>
                  </td>
                  <td className="py-2 px-2 text-center">
                    {blown ? (
                      <span className="text-[#FF3B30] font-bold text-[10px]">BLOWN</span>
                    ) : payoutReady ? (
                      <span className="inline-flex items-center gap-1 text-[#00E676] font-bold text-[10px]">
                        <CheckCircle2 className="w-3 h-3" /> READY
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#38BDF8] text-[10px]">
                        <TrendingUp className="w-3 h-3" /> ACTIVE
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        const nextBal = a.currentBalance + 500;
                        onUpdateAccount({
                          ...a,
                          currentBalance: nextBal,
                          highWaterMark: Math.max(a.highWaterMark, nextBal),
                          bestDayPnl: Math.max(a.bestDayPnl, 500),
                          tradingDays: a.tradingDays + 1,
                        });
                      }}
                      className="px-1.5 py-0.5 bg-[#062916] border border-[#007A3D] text-[#86EFAC] text-[9px] mr-1 cursor-pointer"
                    >
                      +$500
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextBal = Math.max(0, a.currentBalance - 500);
                        onUpdateAccount({
                          ...a,
                          currentBalance: nextBal,
                          tradingDays: a.tradingDays + 1,
                        });
                      }}
                      className="px-1.5 py-0.5 bg-[#2A0B0B] border border-[#7F1D1D] text-[#FCA5A5] text-[9px] mr-1 cursor-pointer"
                    >
                      -$500
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAccount(a.id)}
                      className="p-0.5 text-[#8C734B] hover:text-[#FF3B30] cursor-pointer align-middle"
                      title="Delete Account"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Account Form */}
      <form
        onSubmit={handleAdd}
        className="bg-[#080808] border border-[#261D10] p-3 flex flex-wrap items-end gap-2.5 text-[10px]"
      >
        <label className="min-w-[120px]">
          <span className="block text-[#8C734B] mb-1">FIRM</span>
          <select
            value={firmName}
            onChange={(e) => setFirmName(e.target.value)}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#E5E5E5]"
          >
            <option value="Apex Trader">Apex Trader</option>
            <option value="FundedNext">FundedNext</option>
            <option value="Topstep">Topstep</option>
            <option value="MyFundedFutures">MyFundedFutures</option>
            <option value="Tradeify">Tradeify</option>
          </select>
        </label>
        <label className="min-w-[125px]">
          <span className="block text-[#8C734B] mb-1">LABEL</span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#FFD000]"
          />
        </label>
        <label className="w-24">
          <span className="block text-[#8C734B] mb-1">PHASE</span>
          <select
            value={phase}
            onChange={(e) => setPhase(e.target.value as 'EVAL' | 'PA' | 'FUNDED')}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#38BDF8]"
          >
            <option value="EVAL">EVAL</option>
            <option value="PA">PA</option>
            <option value="FUNDED">FUNDED</option>
          </select>
        </label>
        <label className="w-24">
          <span className="block text-[#8C734B] mb-1">SIZE ($)</span>
          <input
            type="number"
            step="25000"
            value={accountSize}
            onChange={(e) => setAccountSize(Math.max(10000, Number(e.target.value)))}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#E5E5E5]"
          />
        </label>
        <label className="w-24">
          <span className="block text-[#8C734B] mb-1">TARGET ($)</span>
          <input
            type="number"
            step="500"
            value={profitTarget}
            onChange={(e) => setProfitTarget(Math.max(0, Number(e.target.value)))}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#00D26A]"
          />
        </label>
        <label className="w-24">
          <span className="block text-[#8C734B] mb-1">MAX DD ($)</span>
          <input
            type="number"
            step="250"
            value={maxDrawdown}
            onChange={(e) => setMaxDrawdown(Math.max(100, Number(e.target.value)))}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#FF453A]"
          />
        </label>
        <label className="w-20">
          <span className="block text-[#8C734B] mb-1">CONS %</span>
          <input
            type="number"
            min={0}
            max={100}
            value={consistencyPct}
            onChange={(e) => setConsistencyPct(Math.max(0, Math.min(100, Number(e.target.value))))}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#FFD000]"
          />
        </label>
        <label className="w-24">
          <span className="block text-[#8C734B] mb-1">COPY GRP</span>
          <input
            type="text"
            value={copyGroup}
            onChange={(e) => setCopyGroup(e.target.value)}
            className="w-full bg-[#120C05] border border-[#3B280E] px-2 py-1.5 text-[#C4A474]"
          />
        </label>
        <button
          type="submit"
          className="bb-keycap px-3 py-1.5 bg-[#FF9900] hover:bg-[#FFB000] text-black font-bold flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>ADD ACCOUNT</span>
        </button>
      </form>
    </div>
  );
};
