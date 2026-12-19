import React, { useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  DRAW_COLORS,
  getDrawingLabel,
  type ChartDrawing,
  type LineStyle,
} from './chartDrawings';

interface DrawingInspectorBarProps {
  drawing: ChartDrawing;
  formatPx: (p: number) => string;
  onUpdate: (patch: Partial<ChartDrawing>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const WIDTH_OPTIONS = [1, 1.5, 2, 3, 4];

const TYPE_TITLE: Record<ChartDrawing['kind'], string> = {
  POSITION: 'POSITION',
  TREND: 'TRENDLINE',
  RAY: 'RAY',
  HLINE: 'H-LINE',
  VLINE: 'V-LINE',
  RECT: 'ZONE',
  CHANNEL: 'CHANNEL',
  FIB: 'FIBONACCI',
  MEASURE: 'MEASURE',
  TEXT: 'TEXT NOTE',
};

export const DrawingInspectorBar: React.FC<DrawingInspectorBarProps> = ({
  drawing,
  formatPx,
  onUpdate,
  onDuplicate,
  onDelete,
  onClose,
}) => {
  const [showPropsModal, setShowPropsModal] = useState(false);

  const curColor =
    drawing.color ??
    (drawing.kind === 'POSITION'
      ? drawing.side === 'LONG'
        ? '#00C853'
        : '#FF3B30'
      : '#FF9900');
  const curWidth = drawing.lineWidth ?? (drawing.kind === 'TREND' || drawing.kind === 'RAY' ? 1.8 : 1.4);
  const curStyle: LineStyle = drawing.lineStyle ?? 'SOLID';
  const isLocked = Boolean(drawing.locked);
  const supportsFill = drawing.kind === 'RECT' || drawing.kind === 'CHANNEL' || drawing.kind === 'POSITION';
  const supportsStroke = drawing.kind !== 'TEXT';

  const applyRR = (mult: number) => {
    if (drawing.kind !== 'POSITION') return;
    const isLong = drawing.side === 'LONG';
    const risk = Math.max(1e-6, Math.abs(drawing.entryPrice - drawing.stopPrice));
    onUpdate({
      targetPrice: isLong
        ? drawing.entryPrice + risk * mult
        : Math.max(1e-6, drawing.entryPrice - risk * mult),
    } as Partial<ChartDrawing>);
  };

  const flipSide = () => {
    if (drawing.kind !== 'POSITION') return;
    const risk = Math.max(1e-6, Math.abs(drawing.entryPrice - drawing.stopPrice));
    const reward = Math.max(1e-6, Math.abs(drawing.targetPrice - drawing.entryPrice));
    const nextSide = drawing.side === 'LONG' ? 'SHORT' : 'LONG';
    onUpdate({
      side: nextSide,
      targetPrice: nextSide === 'LONG' ? drawing.entryPrice + reward : Math.max(1e-6, drawing.entryPrice - reward),
      stopPrice: nextSide === 'LONG' ? Math.max(1e-6, drawing.entryPrice - risk) : drawing.entryPrice + risk,
    } as Partial<ChartDrawing>);
  };

  return (
    <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[96%]">
      {/* Compact Floating Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-2 py-1 bg-[#080B0F]/95 border border-[#FF9900]/75 shadow-2xl font-mono text-[10px]">
        <span className="text-[#FF9900] font-bold tracking-wider pr-1.5 border-r border-[#2B313C] whitespace-nowrap">
          {drawing.kind === 'POSITION' ? drawing.side : TYPE_TITLE[drawing.kind]}
        </span>

        {/* Color Swatches */}
        <div className="flex items-center gap-0.5 px-1">
          {DRAW_COLORS.slice(0, 6).map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => onUpdate({ color: col } as Partial<ChartDrawing>)}
              title={`Set color ${col}`}
              className={`w-3.5 h-3.5 cursor-pointer border ${
                curColor.toUpperCase() === col.toUpperCase() ? 'border-white scale-110' : 'border-black/60'
              }`}
              style={{ backgroundColor: col }}
            />
          ))}
          <input
            type="color"
            value={curColor}
            onChange={(e) => onUpdate({ color: e.target.value } as Partial<ChartDrawing>)}
            title="Custom color"
            className="w-4 h-4 p-0 border border-[#3B4252] bg-transparent cursor-pointer ml-0.5"
          />
        </div>

        {/* Line Width */}
        {supportsStroke && (
          <select
            value={curWidth}
            onChange={(e) => onUpdate({ lineWidth: Number(e.target.value) } as Partial<ChartDrawing>)}
            title="Line thickness"
            className="bg-[#0F131A] border border-[#2B313C] text-[#E2E8F0] px-1 py-0.5 text-[10px] cursor-pointer"
          >
            {WIDTH_OPTIONS.map((w) => (
              <option key={w} value={w}>
                {w}px
              </option>
            ))}
          </select>
        )}

        {/* Line Style */}
        {supportsStroke && drawing.kind !== 'POSITION' && (
          <select
            value={curStyle}
            onChange={(e) => onUpdate({ lineStyle: e.target.value as LineStyle } as Partial<ChartDrawing>)}
            title="Line style"
            className="bg-[#0F131A] border border-[#2B313C] text-[#E2E8F0] px-1 py-0.5 text-[10px] cursor-pointer"
          >
            <option value="SOLID">Solid</option>
            <option value="DASHED">Dash</option>
            <option value="DOTTED">Dot</option>
          </select>
        )}

        {/* Quick Position R:R Buttons */}
        {drawing.kind === 'POSITION' && (
          <>
            <button
              type="button"
              onClick={flipSide}
              title="Flip Long / Short"
              className="px-1.5 py-0.5 border border-[#2B313C] bg-[#0F131A] text-[#FFD400] hover:border-[#FF9900] cursor-pointer font-bold"
            >
              FLIP
            </button>
            {[1, 2, 3].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyRR(m)}
                title={`Set Target to ${m}:1 R:R`}
                className="px-1 py-0.5 border border-[#2B313C] bg-[#0F131A] text-[#CBD5E1] hover:text-black hover:bg-[#FF9900] cursor-pointer font-bold"
              >
                {m}R
              </button>
            ))}
          </>
        )}

        <div className="w-px h-4 bg-[#2B313C] mx-0.5" />

        {/* Full Properties Editor */}
        <button
          type="button"
          onClick={() => setShowPropsModal((v) => !v)}
          title="Edit exact coordinates, label & sizing"
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 border font-bold cursor-pointer ${
            showPropsModal
              ? 'bg-[#FF9900] border-[#FFD400] text-black'
              : 'bg-[#0F131A] border-[#2B313C] text-[#E2E8F0] hover:border-[#FF9900]'
          }`}
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span>PROPS</span>
        </button>

        {/* Lock / Unlock */}
        <button
          type="button"
          onClick={() => onUpdate({ locked: !isLocked } as Partial<ChartDrawing>)}
          title={isLocked ? 'Unlock drawing' : 'Lock drawing position'}
          className={`p-1 border cursor-pointer ${
            isLocked
              ? 'bg-[#2B1F06] border-[#FFD400] text-[#FFD400]'
              : 'bg-[#0F131A] border-[#2B313C] text-[#CBD5E1] hover:text-white'
          }`}
        >
          {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        </button>

        {/* Duplicate */}
        <button
          type="button"
          onClick={onDuplicate}
          title="Duplicate drawing"
          className="p-1 border border-[#2B313C] bg-[#0F131A] text-[#CBD5E1] hover:text-[#38BDF8] hover:border-[#38BDF8] cursor-pointer"
        >
          <Copy className="w-3 h-3" />
        </button>

        {/* Delete Specific Drawing */}
        <button
          type="button"
          onClick={onDelete}
          title="Delete this drawing (Delete key)"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#FF3B30]/70 bg-[#2A0A0A] text-[#FCA5A5] hover:bg-[#FF3B30] hover:text-white font-bold cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          <span>DEL</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Deselect"
          className="p-0.5 text-[#94A3B8] hover:text-white cursor-pointer ml-0.5"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Expandable Exact Properties Panel */}
      {showPropsModal && (
        <div className="w-[310px] bg-[#080B0F]/98 border border-[#3B4252] shadow-2xl p-2.5 font-mono text-[10.5px] text-[#E2E8F0] space-y-2">
          <div className="flex items-center justify-between border-b border-[#1E242E] pb-1">
            <span className="text-[#FF9900] font-bold">
              {getDrawingLabel(drawing, formatPx)}
            </span>
            <button
              type="button"
              onClick={() => setShowPropsModal(false)}
              className="text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Label field for most drawings */}
          {drawing.kind !== 'TEXT' && drawing.kind !== 'MEASURE' && (
            <label className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Label</span>
              <input
                type="text"
                value={drawing.label ?? ''}
                placeholder="Optional note..."
                onChange={(e) => onUpdate({ label: e.target.value } as Partial<ChartDrawing>)}
                className="w-40 bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 text-[10.5px] text-white"
              />
            </label>
          )}

          {/* TEXT properties */}
          {drawing.kind === 'TEXT' && (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-[#94A3B8]">Note Text</span>
                <input
                  type="text"
                  value={drawing.text}
                  onChange={(e) => onUpdate({ text: e.target.value } as Partial<ChartDrawing>)}
                  className="w-full bg-[#030508] border border-[#2B313C] px-1.5 py-1 text-[11px] text-white"
                />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Font Size</span>
                <select
                  value={drawing.fontSize ?? 11}
                  onChange={(e) => onUpdate({ fontSize: Number(e.target.value) } as Partial<ChartDrawing>)}
                  className="w-24 bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 text-white"
                >
                  {[9, 10, 11, 12, 14, 16, 18].map((fs) => (
                    <option key={fs} value={fs}>
                      {fs}px
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {/* HLINE exact price */}
          {drawing.kind === 'HLINE' && (
            <label className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Price Level</span>
              <input
                type="number"
                step="any"
                value={drawing.price}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) onUpdate({ price: val } as Partial<ChartDrawing>);
                }}
                className="w-32 bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 text-right tabular-nums text-[#FFD400]"
              />
            </label>
          )}

          {/* 2-Point Drawings exact prices */}
          {(drawing.kind === 'TREND' ||
            drawing.kind === 'RAY' ||
            drawing.kind === 'RECT' ||
            drawing.kind === 'CHANNEL' ||
            drawing.kind === 'FIB') && (
            <>
              <label className="flex items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Point A Price</span>
                <input
                  type="number"
                  step="any"
                  value={drawing.a.price}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdate({ a: { ...drawing.a, price: val } } as Partial<ChartDrawing>);
                    }
                  }}
                  className="w-32 bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 text-right tabular-nums text-white"
                />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Point B Price</span>
                <input
                  type="number"
                  step="any"
                  value={drawing.b.price}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdate({ b: { ...drawing.b, price: val } } as Partial<ChartDrawing>);
                    }
                  }}
                  className="w-32 bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 text-right tabular-nums text-white"
                />
              </label>
              {(drawing.kind === 'TREND' || drawing.kind === 'FIB') && (
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Extend Right</span>
                  <button
                    type="button"
                    onClick={() => onUpdate({ extendRight: !drawing.extendRight } as Partial<ChartDrawing>)}
                    className={`px-2 py-0.5 border text-[10px] font-bold cursor-pointer ${
                      drawing.extendRight ? 'bg-[#FF9900] border-[#FFD400] text-black' : 'bg-[#030508] border-[#2B313C] text-[#94A3B8]'
                    }`}
                  >
                    {drawing.extendRight ? 'YES' : 'NO'}
                  </button>
                </div>
              )}
            </>
          )}

          {/* Fill opacity for RECT, CHANNEL, POSITION */}
          {supportsFill && (
            <label className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Fill Opacity</span>
              <span className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={Math.round((drawing.fillOpacity ?? (drawing.kind === 'POSITION' ? 0.24 : 0.14)) * 100)}
                  onChange={(e) => onUpdate({ fillOpacity: Number(e.target.value) / 100 } as Partial<ChartDrawing>)}
                  className="w-24 accent-[#FF9900]"
                />
                <span className="w-8 text-right tabular-nums text-[#FFD400]">
                  {Math.round((drawing.fillOpacity ?? (drawing.kind === 'POSITION' ? 0.24 : 0.14)) * 100)}%
                </span>
              </span>
            </label>
          )}

          {/* POSITION Exact Entry / TP / SL & Risk Sizing Calculator */}
          {drawing.kind === 'POSITION' && (() => {
            const acct = drawing.accountSize ?? 100000;
            const riskPct = drawing.riskPct ?? 1;
            const riskAmt = acct * (riskPct / 100);
            const stopDist = Math.max(1e-6, Math.abs(drawing.entryPrice - drawing.stopPrice));
            const tpDist = Math.max(1e-6, Math.abs(drawing.targetPrice - drawing.entryPrice));
            const units = riskAmt / stopDist;
            const rewardAmt = units * tpDist;
            return (
              <div className="space-y-1.5 pt-1 border-t border-[#1E242E]">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[#94A3B8]">Entry Price</span>
                  <input
                    type="number"
                    step="any"
                    value={drawing.entryPrice}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val) && val > 0) onUpdate({ entryPrice: val } as Partial<ChartDrawing>);
                    }}
                    className="w-32 bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 text-right tabular-nums text-[#FFD400]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[#00C853]">Take Profit</span>
                  <input
                    type="number"
                    step="any"
                    value={drawing.targetPrice}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val) && val > 0) onUpdate({ targetPrice: val } as Partial<ChartDrawing>);
                    }}
                    className="w-32 bg-[#030508] border border-[#00C853]/60 px-1.5 py-0.5 text-right tabular-nums text-[#4AF6C3]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[#FF3B30]">Stop Loss</span>
                  <input
                    type="number"
                    step="any"
                    value={drawing.stopPrice}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val) && val > 0) onUpdate({ stopPrice: val } as Partial<ChartDrawing>);
                    }}
                    className="w-32 bg-[#030508] border border-[#FF3B30]/60 px-1.5 py-0.5 text-right tabular-nums text-[#FCA5A5]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#1E242E]">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] text-[#94A3B8]">Account ($)</span>
                    <input
                      type="number"
                      min={100}
                      step={1000}
                      value={acct}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (Number.isFinite(val) && val > 0) onUpdate({ accountSize: val } as Partial<ChartDrawing>);
                      }}
                      className="bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 tabular-nums text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] text-[#94A3B8]">Risk (%)</span>
                    <input
                      type="number"
                      min={0.1}
                      max={25}
                      step={0.25}
                      value={riskPct}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (Number.isFinite(val) && val > 0) onUpdate({ riskPct: val } as Partial<ChartDrawing>);
                      }}
                      className="bg-[#030508] border border-[#2B313C] px-1.5 py-0.5 tabular-nums text-white"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between text-[10px] pt-1 text-[#CBD5E1] tabular-nums">
                  <span>Qty: <strong className="text-[#FFD400]">{units >= 100 ? units.toFixed(0) : units.toFixed(2)}</strong></span>
                  <span className="text-[#FCA5A5]">-${riskAmt.toFixed(0)}</span>
                  <span className="text-[#4AF6C3]">+${rewardAmt.toFixed(0)}</span>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

interface ObjectTreeDrawerProps {
  drawings: ChartDrawing[];
  selectedId: string | null;
  formatPx: (p: number) => string;
  onSelect: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleHide: (id: string) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export const ObjectTreeDrawer: React.FC<ObjectTreeDrawerProps> = ({
  drawings,
  selectedId,
  formatPx,
  onSelect,
  onToggleLock,
  onToggleHide,
  onDelete,
  onClearAll,
  onClose,
}) => (
  <div className="w-[235px] shrink-0 border-l border-[#2B313C] bg-[#070A0F] flex flex-col font-mono text-[10.5px] z-20">
    <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#2B313C] bg-[#0C1016]">
      <span className="font-bold text-[#FF9900] tracking-wider">
        OBJECTS ({drawings.length})
      </span>
      <div className="flex items-center gap-1">
        {drawings.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[9.5px] px-1.5 py-0.5 border border-[#FF3B30]/60 text-[#FCA5A5] hover:bg-[#FF3B30] hover:text-white cursor-pointer"
          >
            CLEAR
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 text-[#94A3B8] hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <div className="flex-1 overflow-y-auto divide-y divide-[#181D25]">
      {drawings.length === 0 ? (
        <div className="p-3 text-[#94A3B8] text-[10px] leading-relaxed">
          No drawings on this symbol yet. Select a tool from the left rail to annotate price action.
        </div>
      ) : (
        drawings.map((d) => {
          const isSel = selectedId === d.id;
          const swatch =
            d.color ??
            (d.kind === 'POSITION' ? (d.side === 'LONG' ? '#00C853' : '#FF3B30') : '#FF9900');
          return (
            <div
              key={d.id}
              onClick={() => onSelect(d.id)}
              className={`flex items-center gap-1.5 px-2 py-1.5 cursor-pointer transition-colors ${
                isSel ? 'bg-[#1A1408] text-[#FFD400]' : 'text-[#CBD5E1] hover:bg-[#11161F]'
              }`}
            >
              <span
                className="w-2 h-2 shrink-0 border border-white/25"
                style={{ backgroundColor: swatch }}
              />
              <span className={`flex-1 min-w-0 truncate ${d.hidden ? 'line-through opacity-50' : ''}`}>
                {getDrawingLabel(d, formatPx)}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLock(d.id);
                }}
                title={d.locked ? 'Unlock' : 'Lock'}
                className={`p-0.5 cursor-pointer ${d.locked ? 'text-[#FFD400]' : 'text-[#64748B] hover:text-white'}`}
              >
                {d.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleHide(d.id);
                }}
                title={d.hidden ? 'Show' : 'Hide'}
                className={`p-0.5 cursor-pointer ${d.hidden ? 'text-[#FF9900]' : 'text-[#64748B] hover:text-white'}`}
              >
                {d.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(d.id);
                }}
                title="Delete drawing"
                className="p-0.5 text-[#94A3B8] hover:text-[#FF3B30] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })
      )}
    </div>
  </div>
);
