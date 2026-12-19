import React from 'react';
import {
  FIB_LEVELS,
  dashArrayForStyle,
  type ChartDrawing,
  type DragHandle,
} from './chartDrawings';

interface ChartDrawingsLayerProps {
  drawings: ChartDrawing[];
  selectedId: string | null;
  bars: Array<{ timestamp: number }>;
  lastClose: number | null;
  padLeft: number;
  padTop: number;
  plotW: number;
  plotH: number;
  w: number;
  padRight: number;
  xAxisY: number;
  pipSize: number | null;
  isLightBg: boolean;
  axisBgColor: string;
  formatPx: (p: number) => string;
  xOfGlobal: (idx: number) => number;
  yOf: (price: number) => number;
  resolveIdx: (idx: number, time?: number) => number;
  onSelect: (id: string) => void;
  onStartDrag: (e: React.PointerEvent, drawing: ChartDrawing, part: DragHandle['part']) => void;
}

export const ChartDrawingsLayer: React.FC<ChartDrawingsLayerProps> = ({
  drawings,
  selectedId,
  lastClose,
  padLeft,
  padTop,
  plotW,
  plotH,
  w,
  padRight,
  xAxisY,
  pipSize,
  isLightBg,
  axisBgColor,
  formatPx,
  xOfGlobal,
  yOf,
  resolveIdx,
  onSelect,
  onStartDrag,
}) => {
  const handleStroke = isLightBg ? '#0F172A' : '#FFFFFF';
  const handleFill = isLightBg ? '#FFFFFF' : '#080B0F';
  const badgeBg = isLightBg ? '#FFFFFF' : '#080B0F';
  const badgeInk = isLightBg ? '#0F172A' : '#F8FAFC';

  const selectOrDrag = (
    e: React.PointerEvent,
    d: ChartDrawing,
    part: DragHandle['part']
  ) => {
    e.stopPropagation();
    onSelect(d.id);
    if (!d.locked) {
      onStartDrag(e, d, part);
    }
  };

  return (
    <g>
      {drawings.map((d) => {
        if (d.hidden) return null;
        const isSel = selectedId === d.id;
        const strokeDash = dashArrayForStyle(d.lineStyle);
        const lw = d.lineWidth ?? (d.kind === 'TREND' || d.kind === 'RAY' ? 1.8 : 1.4);
        const cursorMove = d.locked ? 'cursor-pointer' : 'cursor-move';
        const cursorNS = d.locked ? 'cursor-pointer' : 'cursor-ns-resize';
        const cursorEW = d.locked ? 'cursor-pointer' : 'cursor-ew-resize';

        if (d.kind === 'HLINE') {
          const y = yOf(d.price);
          const tagText = d.label?.trim() ? `${d.label.trim()} · ${formatPx(d.price)}` : formatPx(d.price);
          const tagW = Math.max(66, tagText.length * 6.2 + 12);
          return (
            <g key={d.id}>
              <line
                x1={padLeft}
                y1={y}
                x2={w - padRight}
                y2={y}
                stroke="transparent"
                strokeWidth="12"
                className={cursorNS}
                onPointerDown={(e) => selectOrDrag(e, d, 'LINE')}
              />
              <line
                x1={padLeft}
                y1={y}
                x2={w - padRight}
                y2={y}
                stroke={d.color}
                strokeWidth={isSel ? lw + 0.8 : lw}
                strokeDasharray={strokeDash}
                pointerEvents="none"
              />
              <rect
                x={w - padRight - tagW - 2}
                y={y - 13}
                width={tagW}
                height={12.5}
                fill={badgeBg}
                stroke={d.color}
                strokeWidth={isSel ? 1.1 : 0.7}
                className={cursorNS}
                onPointerDown={(e) => selectOrDrag(e, d, 'LINE')}
              />
              <text
                x={w - padRight - 7}
                y={y - 3.5}
                fill={d.color}
                fontSize="8.8"
                fontWeight="700"
                textAnchor="end"
                fontFamily="IBM Plex Mono, monospace"
                pointerEvents="none"
              >
                {tagText}
              </text>
              {isSel && !d.locked && (
                <circle
                  cx={padLeft + plotW * 0.5}
                  cy={y}
                  r={4.8}
                  fill={handleFill}
                  stroke={handleStroke}
                  strokeWidth="1.5"
                  className="cursor-ns-resize"
                  onPointerDown={(e) => selectOrDrag(e, d, 'LINE')}
                />
              )}
            </g>
          );
        }

        if (d.kind === 'VLINE') {
          const x = xOfGlobal(resolveIdx(d.idx, d.time));
          const dash = strokeDash ?? '4 3';
          return (
            <g key={d.id}>
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={xAxisY}
                stroke="transparent"
                strokeWidth="12"
                className={cursorEW}
                onPointerDown={(e) => selectOrDrag(e, d, 'LINE')}
              />
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={xAxisY}
                stroke={d.color}
                strokeWidth={isSel ? lw + 0.8 : lw}
                strokeDasharray={dash}
                pointerEvents="none"
              />
              {d.label?.trim() && (
                <text
                  x={x + 4}
                  y={padTop + 12}
                  fill={d.color}
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                  pointerEvents="none"
                >
                  {d.label.trim()}
                </text>
              )}
              {isSel && !d.locked && (
                <circle
                  cx={x}
                  cy={padTop + plotH * 0.5}
                  r={4.8}
                  fill={handleFill}
                  stroke={handleStroke}
                  strokeWidth="1.5"
                  className="cursor-ew-resize"
                  onPointerDown={(e) => selectOrDrag(e, d, 'LINE')}
                />
              )}
            </g>
          );
        }

        if (d.kind === 'TEXT') {
          const x = xOfGlobal(resolveIdx(d.anchor.idx, d.anchor.time));
          const y = yOf(d.anchor.price);
          const fs = d.fontSize ?? 11;
          const bh = fs + 9;
          const bw = Math.max(48, d.text.length * (fs * 0.63) + 14);
          return (
            <g key={d.id} className={cursorMove} onPointerDown={(e) => selectOrDrag(e, d, 'LINE')}>
              <rect
                x={x}
                y={y - bh}
                width={bw}
                height={bh}
                rx="2"
                fill={badgeBg}
                fillOpacity="0.94"
                stroke={isSel ? handleStroke : d.color}
                strokeWidth={isSel ? 1.5 : 0.9}
              />
              <text
                x={x + 7}
                y={y - Math.round(bh * 0.32)}
                fill={d.color}
                fontSize={fs}
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
                pointerEvents="none"
              >
                {d.text}
              </text>
            </g>
          );
        }

        if (d.kind === 'POSITION') {
          const isLong = d.side === 'LONG';
          const x1 = xOfGlobal(resolveIdx(d.entryIdx, d.entryTime));
          const x2 = Math.max(x1 + 54, xOfGlobal(d.endIdx));
          const bw = x2 - x1;
          const yE = yOf(d.entryPrice);
          const yT = yOf(d.targetPrice);
          const yS = yOf(d.stopPrice);

          const risk = Math.max(1e-6, Math.abs(d.entryPrice - d.stopPrice));
          const reward = Math.max(1e-6, Math.abs(d.targetPrice - d.entryPrice));
          const rr = reward / risk;
          const tpPct = (reward / Math.max(1e-6, d.entryPrice)) * 100;
          const slPct = (risk / Math.max(1e-6, d.entryPrice)) * 100;
          const tpPips = pipSize ? ` · ${(reward / pipSize).toFixed(1)}p` : '';
          const slPips = pipSize ? ` · ${(risk / pipSize).toFixed(1)}p` : '';
          const fillOp = d.fillOpacity ?? 0.24;

          const livePx = lastClose ?? d.entryPrice;
          const openDiff = isLong ? livePx - d.entryPrice : d.entryPrice - livePx;
          const openR = openDiff / risk;

          const acct = d.accountSize;
          const riskPct = d.riskPct ?? 1;
          const qtySuffix =
            acct && acct > 0
              ? ` · Qty ${(((acct * riskPct) / 100) / risk).toFixed(0)}`
              : '';
          const centerLbl = d.label?.trim()
            ? `${d.label.trim()} · ${rr.toFixed(2)}R`
            : `${d.side} · R:R ${rr.toFixed(2)} · ${openR >= 0 ? '+' : ''}${openR.toFixed(1)}R${qtySuffix}`;
          const centerW = Math.max(150, centerLbl.length * 5.8 + 16);

          return (
            <g key={d.id}>
              {/* Target Zone */}
              <rect
                x={x1}
                y={Math.min(yE, yT)}
                width={bw}
                height={Math.max(2, Math.abs(yT - yE))}
                fill="#00C853"
                fillOpacity={isSel ? Math.min(0.65, fillOp + 0.08) : fillOp}
                stroke={isSel ? '#4AF6C3' : '#00C853'}
                strokeWidth={isSel ? lw : Math.max(0.8, lw * 0.65)}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect(d.id);
                }}
              />
              {/* Stop Zone */}
              <rect
                x={x1}
                y={Math.min(yE, yS)}
                width={bw}
                height={Math.max(2, Math.abs(yS - yE))}
                fill="#FF3B30"
                fillOpacity={isSel ? Math.min(0.65, fillOp + 0.08) : fillOp}
                stroke={isSel ? '#FCA5A5' : '#FF3B30'}
                strokeWidth={isSel ? lw : Math.max(0.8, lw * 0.65)}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect(d.id);
                }}
              />

              {/* Entry Line */}
              <line
                x1={x1}
                y1={yE}
                x2={x2}
                y2={yE}
                stroke={d.color ?? (isLightBg ? '#0F172A' : '#E2E8F0')}
                strokeWidth={isSel ? 1.9 : 1.3}
                pointerEvents="none"
              />
              <line
                x1={x1}
                y1={yE}
                x2={x2}
                y2={yE}
                stroke="transparent"
                strokeWidth="12"
                className={cursorMove}
                onPointerDown={(e) => selectOrDrag(e, d, 'ENTRY')}
              />

              {/* Diagonal Reference */}
              <line
                x1={x1}
                y1={yE}
                x2={x2}
                y2={yT}
                stroke="#4AF6C3"
                strokeWidth="0.7"
                strokeDasharray="3 3"
                opacity="0.55"
                pointerEvents="none"
              />

              {/* TP Badge */}
              <rect
                x={x1 + bw / 2 - 86}
                y={isLong ? yT - 16.5 : yT + 2}
                width={172}
                height={14.5}
                rx="1"
                fill="#064E3B"
                stroke="#00C853"
                strokeWidth="0.7"
                pointerEvents="none"
              />
              <text
                x={x1 + bw / 2}
                y={isLong ? yT - 6 : yT + 12.2}
                fill="#ECFDF5"
                fontSize="8.6"
                fontWeight="700"
                textAnchor="middle"
                fontFamily="IBM Plex Mono, monospace"
                pointerEvents="none"
              >
                TP {formatPx(d.targetPrice)} (+{tpPct.toFixed(2)}%{tpPips})
              </text>

              {/* Center R:R Pill */}
              <rect
                x={x1 + bw / 2 - centerW / 2}
                y={yE - 8.5}
                width={centerW}
                height={17}
                rx="1"
                fill={badgeBg}
                stroke={isSel ? '#FF9900' : isLong ? '#00C853' : '#FF3B30'}
                strokeWidth={isSel ? 1.3 : 0.9}
                className={cursorMove}
                onPointerDown={(e) => selectOrDrag(e, d, 'ENTRY')}
              />
              <text
                x={x1 + bw / 2}
                y={yE + 3}
                fill={badgeInk}
                fontSize="8.7"
                fontWeight="700"
                textAnchor="middle"
                fontFamily="IBM Plex Mono, monospace"
                pointerEvents="none"
              >
                {centerLbl}
              </text>

              {/* SL Badge */}
              <rect
                x={x1 + bw / 2 - 82}
                y={isLong ? yS + 2 : yS - 16.5}
                width={164}
                height={14.5}
                rx="1"
                fill="#7F1D1D"
                stroke="#FF3B30"
                strokeWidth="0.7"
                pointerEvents="none"
              />
              <text
                x={x1 + bw / 2}
                y={isLong ? yS + 12.2 : yS - 6}
                fill="#FEF2F2"
                fontSize="8.6"
                fontWeight="700"
                textAnchor="middle"
                fontFamily="IBM Plex Mono, monospace"
                pointerEvents="none"
              >
                SL {formatPx(d.stopPrice)} (−{slPct.toFixed(2)}%{slPips})
              </text>

              {/* Handles */}
              {!d.locked && (
                <>
                  <circle
                    cx={x1 + bw * 0.5}
                    cy={yT}
                    r={isSel ? 5.2 : 3.5}
                    fill="#00C853"
                    stroke={handleStroke}
                    strokeWidth={isSel ? 1.5 : 0.9}
                    className="cursor-ns-resize"
                    onPointerDown={(e) => selectOrDrag(e, d, 'TARGET')}
                  />
                  <circle
                    cx={x1 + bw * 0.5}
                    cy={yS}
                    r={isSel ? 5.2 : 3.5}
                    fill="#FF3B30"
                    stroke={handleStroke}
                    strokeWidth={isSel ? 1.5 : 0.9}
                    className="cursor-ns-resize"
                    onPointerDown={(e) => selectOrDrag(e, d, 'STOP')}
                  />
                  <circle
                    cx={x1}
                    cy={yE}
                    r={isSel ? 5.2 : 3.5}
                    fill="#FFD400"
                    stroke="#000000"
                    strokeWidth="1.2"
                    className="cursor-move"
                    onPointerDown={(e) => selectOrDrag(e, d, 'ENTRY')}
                  />
                  <circle
                    cx={x2}
                    cy={yE}
                    r={isSel ? 5.2 : 3.5}
                    fill={handleFill}
                    stroke={handleStroke}
                    strokeWidth={isSel ? 1.5 : 0.9}
                    className="cursor-ew-resize"
                    onPointerDown={(e) => selectOrDrag(e, d, 'END')}
                  />
                </>
              )}
            </g>
          );
        }

        // 2-Point Drawings
        const idxA = resolveIdx(d.a.idx, d.a.time);
        const idxB = resolveIdx(d.b.idx, d.b.time);
        const x1 = xOfGlobal(idxA);
        const y1 = yOf(d.a.price);
        const x2 = xOfGlobal(idxB);
        const y2 = yOf(d.b.price);

        if (d.kind === 'TREND' || d.kind === 'RAY') {
          const isRay = d.kind === 'RAY' || d.extendRight;
          const dx = x2 - x1;
          const dy = y2 - y1;
          const endX = isRay && dx !== 0 ? w - padRight : x2;
          const endY = isRay && dx !== 0 ? y1 + ((endX - x1) / dx) * dy : y2;
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;
          return (
            <g key={d.id}>
              <line
                x1={x1}
                y1={y1}
                x2={endX}
                y2={endY}
                stroke="transparent"
                strokeWidth="12"
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect(d.id);
                }}
              />
              <line
                x1={x1}
                y1={y1}
                x2={endX}
                y2={endY}
                stroke={d.color}
                strokeWidth={isSel ? lw + 0.8 : lw}
                strokeDasharray={strokeDash}
                pointerEvents="none"
              />
              {d.label?.trim() && (
                <text
                  x={midX}
                  y={midY - 6}
                  fill={d.color}
                  fontSize="9.2"
                  fontWeight="700"
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono, monospace"
                  pointerEvents="none"
                >
                  {d.label.trim()}
                </text>
              )}
              {!d.locked && (
                <>
                  <circle
                    cx={x1}
                    cy={y1}
                    r={isSel ? 5 : 3}
                    fill={isSel ? handleFill : d.color}
                    stroke={isSel ? handleStroke : d.color}
                    strokeWidth="1.4"
                    className="cursor-move"
                    onPointerDown={(e) => selectOrDrag(e, d, 'A')}
                  />
                  <circle
                    cx={x2}
                    cy={y2}
                    r={isSel ? 5 : 3}
                    fill={isSel ? handleFill : d.color}
                    stroke={isSel ? handleStroke : d.color}
                    strokeWidth="1.4"
                    className="cursor-move"
                    onPointerDown={(e) => selectOrDrag(e, d, 'B')}
                  />
                </>
              )}
            </g>
          );
        }

        if (d.kind === 'RECT') {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.max(4, Math.abs(x2 - x1));
          const rh = Math.max(4, Math.abs(y2 - y1));
          const fillOp = d.fillOpacity ?? 0.14;
          return (
            <g key={d.id}>
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                fill={d.color}
                fillOpacity={isSel ? Math.min(0.6, fillOp + 0.08) : fillOp}
                stroke={d.color}
                strokeWidth={isSel ? lw + 0.6 : lw}
                strokeDasharray={strokeDash}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect(d.id);
                }}
              />
              <line
                x1={rx}
                y1={ry + rh / 2}
                x2={rx + rw}
                y2={ry + rh / 2}
                stroke={d.color}
                strokeWidth="0.8"
                strokeDasharray="3 3"
                opacity="0.6"
                pointerEvents="none"
              />
              {d.label?.trim() && (
                <text
                  x={rx + 6}
                  y={ry + 12}
                  fill={d.color}
                  fontSize="9.2"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                  pointerEvents="none"
                >
                  {d.label.trim()}
                </text>
              )}
              {!d.locked && (
                <>
                  <circle
                    cx={x1}
                    cy={y1}
                    r={isSel ? 5 : 2.8}
                    fill={handleFill}
                    stroke={d.color}
                    strokeWidth="1.4"
                    className="cursor-move"
                    onPointerDown={(e) => selectOrDrag(e, d, 'A')}
                  />
                  <circle
                    cx={x2}
                    cy={y2}
                    r={isSel ? 5 : 2.8}
                    fill={handleFill}
                    stroke={d.color}
                    strokeWidth="1.4"
                    className="cursor-move"
                    onPointerDown={(e) => selectOrDrag(e, d, 'B')}
                  />
                </>
              )}
            </g>
          );
        }

        if (d.kind === 'CHANNEL') {
          const y1b = yOf(d.a.price + d.heightPrice);
          const y2b = yOf(d.b.price + d.heightPrice);
          const midY1 = (y1 + y1b) / 2;
          const midY2 = (y2 + y2b) / 2;
          const poly = `${x1},${y1} ${x2},${y2} ${x2},${y2b} ${x1},${y1b}`;
          const fillOp = d.fillOpacity ?? 0.1;
          return (
            <g key={d.id}>
              <polygon
                points={poly}
                fill={d.color}
                fillOpacity={fillOp}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect(d.id);
                }}
              />
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={d.color} strokeWidth={isSel ? lw + 0.6 : lw} strokeDasharray={strokeDash} pointerEvents="none" />
              <line x1={x1} y1={y1b} x2={x2} y2={y2b} stroke={d.color} strokeWidth={isSel ? lw + 0.6 : lw} strokeDasharray={strokeDash} pointerEvents="none" />
              <line x1={x1} y1={midY1} x2={x2} y2={midY2} stroke={d.color} strokeWidth="0.9" strokeDasharray="4 3" opacity="0.7" pointerEvents="none" />
              {d.label?.trim() && (
                <text x={x1 + 6} y={Math.min(y1, y1b) - 4} fill={d.color} fontSize="9.2" fontWeight="700" fontFamily="IBM Plex Mono, monospace" pointerEvents="none">
                  {d.label.trim()}
                </text>
              )}
              {!d.locked && (
                <>
                  <circle cx={x1} cy={y1} r={isSel ? 5 : 3} fill={handleFill} stroke={d.color} strokeWidth="1.4" className="cursor-move" onPointerDown={(e) => selectOrDrag(e, d, 'A')} />
                  <circle cx={x2} cy={y2} r={isSel ? 5 : 3} fill={handleFill} stroke={d.color} strokeWidth="1.4" className="cursor-move" onPointerDown={(e) => selectOrDrag(e, d, 'B')} />
                  <circle cx={x2} cy={y2b} r={isSel ? 5 : 3.2} fill="#FFD400" stroke="#000" strokeWidth="1.1" className="cursor-ns-resize" onPointerDown={(e) => selectOrDrag(e, d, 'CH_HEIGHT')} />
                </>
              )}
            </g>
          );
        }

        if (d.kind === 'FIB') {
          const lo = Math.min(x1, x2);
          const hi = d.extendRight ? w - padRight : Math.max(x1, x2);
          const spanW = Math.max(80, hi - lo);
          const diff = d.b.price - d.a.price;
          const y50 = yOf(d.b.price - diff * 0.5);
          const y618 = yOf(d.b.price - diff * 0.618);
          return (
            <g
              key={d.id}
              className="cursor-pointer"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect(d.id);
              }}
            >
              <rect
                x={lo}
                y={Math.min(y50, y618)}
                width={spanW}
                height={Math.max(2, Math.abs(y618 - y50))}
                fill={d.color ?? '#FF9900'}
                fillOpacity="0.14"
              />
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#94A3B8" strokeWidth="0.9" strokeDasharray="3 3" />
              {FIB_LEVELS.map((fl) => {
                const px = d.b.price - diff * fl.ratio;
                const yy = yOf(px);
                const levelColor = d.color && fl.ratio !== 0 && fl.ratio !== 1 ? d.color : fl.color;
                return (
                  <g key={fl.label}>
                    <line
                      x1={lo}
                      y1={yy}
                      x2={lo + spanW}
                      y2={yy}
                      stroke={levelColor}
                      strokeWidth={fl.ratio === 0.618 ? lw + 0.2 : Math.max(0.9, lw * 0.75)}
                      strokeDasharray={strokeDash}
                      opacity={isSel ? 1 : 0.9}
                    />
                    <text
                      x={lo + 4}
                      y={yy - 2.5}
                      fill={levelColor}
                      fontSize="8.6"
                      fontWeight="700"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {fl.label} ({formatPx(px)})
                    </text>
                  </g>
                );
              })}
              {!d.locked && (
                <>
                  <circle cx={x1} cy={y1} r={isSel ? 5 : 3} fill={handleFill} stroke="#FFD400" strokeWidth="1.4" className="cursor-move" onPointerDown={(e) => selectOrDrag(e, d, 'A')} />
                  <circle cx={x2} cy={y2} r={isSel ? 5 : 3} fill={handleFill} stroke="#FFD400" strokeWidth="1.4" className="cursor-move" onPointerDown={(e) => selectOrDrag(e, d, 'B')} />
                </>
              )}
            </g>
          );
        }

        if (d.kind === 'MEASURE') {
          const rectX = Math.min(x1, x2);
          const rectY = Math.min(y1, y2);
          const rectW = Math.max(4, Math.abs(x2 - x1));
          const rectH = Math.max(4, Math.abs(y2 - y1));
          const dp = d.b.price - d.a.price;
          const pct = d.a.price !== 0 ? (dp / d.a.price) * 100 : 0;
          const dBars = Math.abs(idxB - idxA);
          const col = d.color ?? (dp >= 0 ? '#00C853' : '#FF3B30');
          const pipTxt = pipSize ? ` · ${(Math.abs(dp) / pipSize).toFixed(1)}p` : '';
          const label = `${dp >= 0 ? '+' : ''}${formatPx(dp)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${dBars}b${pipTxt}`;
          const lblW = Math.min(230, Math.max(132, label.length * 5.8 + 10));
          return (
            <g
              key={d.id}
              className="cursor-pointer"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect(d.id);
              }}
            >
              <rect x={rectX} y={rectY} width={rectW} height={rectH} fill={col} fillOpacity="0.18" stroke={col} strokeWidth={isSel ? 1.6 : 1} />
              <rect
                x={Math.min(w - padRight - lblW, Math.max(padLeft, rectX))}
                y={Math.max(padTop + 2, rectY - 16)}
                width={lblW}
                height={14}
                rx="1"
                fill={axisBgColor}
                stroke={col}
                strokeWidth="0.7"
              />
              <text
                x={Math.min(w - padRight - lblW + 5, Math.max(padLeft + 5, rectX + 5))}
                y={Math.max(padTop + 12, rectY - 6)}
                fill={col}
                fontSize="8.8"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
              >
                {label}
              </text>
            </g>
          );
        }

        return null;
      })}
    </g>
  );
};
