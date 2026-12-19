import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, X } from 'lucide-react';
import type { StrategyConfig } from '../types/quant';
import { generatePineScriptV5, generatePythonScript } from '../engine/codeExport';

interface CodeExportModalProps {
  open: boolean;
  onClose: () => void;
  config: StrategyConfig;
}

export const CodeExportModal: React.FC<CodeExportModalProps> = ({
  open,
  onClose,
  config,
}) => {
  const [lang, setLang] = useState<'PINE' | 'PYTHON'>('PINE');
  const [copied, setCopied] = useState(false);

  const code = useMemo(
    () =>
      lang === 'PINE'
        ? generatePineScriptV5(config)
        : generatePythonScript(config),
    [config, lang]
  );

  if (!open) return null;

  const ext = lang === 'PINE' ? 'pine' : 'py';
  const fileBase = `${config.symbol}_${config.strategyType}`
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored in restricted clipboard context
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBase}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-[#090704] border border-[#FF9900] w-full max-w-4xl max-h-[88vh] flex flex-col font-mono shadow-[0_0_40px_rgba(255,153,0,0.16)]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#1E1305] border-b border-[#6E440B]">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#FF9900]" />
            <h2 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              EXPORT STRATEGY CODE · {config.symbol} ({config.strategyType})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#0B0804] border border-[#4F330B] p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setLang('PINE')}
                className={`px-2.5 py-1 cursor-pointer ${
                  lang === 'PINE'
                    ? 'bg-[#FF9900] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                PINE SCRIPT v5
              </button>
              <button
                type="button"
                onClick={() => setLang('PYTHON')}
                className={`px-2.5 py-1 cursor-pointer ${
                  lang === 'PYTHON'
                    ? 'bg-[#38BDF8] text-black font-bold'
                    : 'text-[#A88654] hover:text-[#38BDF8]'
                }`}
              >
                PYTHON (ALPACA / IBKR)
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="px-2.5 py-1 bg-[#17120A] border border-[#4F330B] hover:border-[#FF9900] text-[#FFD000] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-[#00D26A]" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'COPIED' : 'COPY'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-2.5 py-1 bg-[#007A3D] hover:bg-[#00994D] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>.{ext.toUpperCase()}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#A88654] hover:text-[#FF9900] cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-1.5 bg-[#0F0B05] border-b border-[#2B1E0D] text-[10px] text-[#A88654] flex items-center justify-between">
          <span>
            {lang === 'PINE'
              ? 'Paste directly into TradingView Pine Editor (v5 strategy with ATR brackets).'
              : 'Starter module using pandas + alpaca-py MarketOrderRequest bracket orders.'}
          </span>
          <span className="text-[#FFD000]">
            TF {config.timeframe} · SL {config.params.stopAtrMult}x ATR · TP {config.params.takeProfitAtrMult}x ATR
          </span>
        </div>

        <pre className="p-4 overflow-auto flex-1 text-[11px] leading-relaxed text-[#E5E5E5] bg-[#050403] select-all">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
};
