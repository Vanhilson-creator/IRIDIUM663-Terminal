import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  CHART_THEME_PRESETS,
  DEFAULT_CHART_SETTINGS,
  type ChartSettings,
  type ChartThemeId,
  type GridStyle,
  type LineStyle,
  type WatermarkMode,
} from './chartDrawings';

interface ChartSettingsPopoverProps {
  settings: ChartSettings;
  onChange: (next: ChartSettings) => void;
  onClose: () => void;
}

type TabId = 'THEME' | 'CANDLES' | 'CANVAS' | 'BRAND';

const ColorField: React.FC<{ label: string; value: string; onChange: (val: string) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="flex items-center justify-between gap-2 py-1 text-[11px] font-mono text-[#CBD5E1]">
    <span className="truncate">{label}</span>
    <span className="flex items-center gap-1.5 shrink-0">
      <span className="text-[10px] text-[#94A3B8] tabular-nums uppercase">{value}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 h-5 p-0 border border-[#3B4252] bg-transparent cursor-pointer"
      />
    </span>
  </label>
);

const ToggleRow: React.FC<{ label: string; checked: boolean; onToggle: (next: boolean) => void }> = ({
  label,
  checked,
  onToggle,
}) => (
  <div className="flex items-center justify-between gap-2 py-1 text-[11px] font-mono text-[#CBD5E1]">
    <span>{label}</span>
    <button
      type="button"
      onClick={() => onToggle(!checked)}
      className={`px-2 py-0.5 border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
        checked
          ? 'bg-[#FF9900] border-[#FFD400] text-black'
          : 'bg-[#0C1016] border-[#2B313C] text-[#94A3B8] hover:text-white'
      }`}
    >
      {checked ? 'ON' : 'OFF'}
    </button>
  </div>
);

export const ChartSettingsPopover: React.FC<ChartSettingsPopoverProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<TabId>('THEME');

  const patch = (partial: Partial<ChartSettings>) => onChange({ ...settings, ...partial });

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] bg-[#080B0F] border border-[#FF9900]/70 shadow-2xl flex flex-col font-mono text-[#E2E8F0]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-[#2B313C] bg-[#0C1016]">
          <div>
            <div className="text-[12px] font-bold tracking-wider text-[#FF9900]">
              CHART SETTINGS
            </div>
            <div className="text-[10px] text-[#94A3B8]">
              Appearance, candles, watermark & institutional overlays
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chart settings"
            className="p-1 border border-[#2B313C] text-[#94A3B8] hover:text-white hover:border-[#FF9900] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 border-b border-[#2B313C] bg-[#05070A]">
          {(
            [
              { id: 'THEME', label: 'PRESETS' },
              { id: 'CANDLES', label: 'CANDLES' },
              { id: 'CANVAS', label: 'CANVAS' },
              { id: 'BRAND', label: 'WATERMARK' },
            ] as Array<{ id: TabId; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 text-[10.5px] font-bold border-b-2 cursor-pointer transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-[#FF9900] text-[#FFD400] bg-[#0F131A]'
                  : 'border-transparent text-[#94A3B8] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-3.5 max-h-[380px] overflow-y-auto space-y-2.5">
          {tab === 'THEME' && (
            <div className="space-y-2">
              {(Object.keys(CHART_THEME_PRESETS) as ChartThemeId[]).map((id) => {
                const preset = CHART_THEME_PRESETS[id];
                const isAct = settings.themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch(preset.patch)}
                    className={`w-full text-left p-2.5 border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isAct
                        ? 'border-[#FF9900] bg-[#16120B]'
                        : 'border-[#262C37] bg-[#0B0F15] hover:border-[#4B5563]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold text-white flex items-center gap-2">
                        <span>{preset.label}</span>
                        {isAct && <span className="text-[9.5px] text-[#FF9900]">ACTIVE</span>}
                      </div>
                      <div className="text-[10px] text-[#94A3B8] truncate">{preset.desc}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-4 h-4 border border-white/25"
                        style={{ backgroundColor: preset.patch.bgColor }}
                        title="Background"
                      />
                      <span
                        className="w-2.5 h-4 border border-black/30"
                        style={{ backgroundColor: preset.patch.bullColor }}
                        title="Bull candle"
                      />
                      <span
                        className="w-2.5 h-4 border border-black/30"
                        style={{ backgroundColor: preset.patch.bearColor }}
                        title="Bear candle"
                      />
                      <span
                        className="w-2.5 h-4 border border-black/30"
                        style={{ backgroundColor: preset.patch.watermarkColor }}
                        title="Accent / Watermark"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'CANDLES' && (
            <div className="divide-y divide-[#1E242E]">
              <div className="pb-2 space-y-0.5">
                <div className="text-[10px] font-bold text-[#FF9900] mb-1">CANDLESTICK BODY</div>
                <ColorField label="Bullish (Up) Body" value={settings.bullColor} onChange={(v) => patch({ bullColor: v })} />
                <ColorField label="Bearish (Down) Body" value={settings.bearColor} onChange={(v) => patch({ bearColor: v })} />
              </div>
              <div className="py-2 space-y-0.5">
                <div className="text-[10px] font-bold text-[#FF9900] mb-1">WICKS & SERIES</div>
                <ColorField label="Bullish Wick" value={settings.wickUpColor} onChange={(v) => patch({ wickUpColor: v })} />
                <ColorField label="Bearish Wick" value={settings.wickDownColor} onChange={(v) => patch({ wickDownColor: v })} />
                <ColorField label="Line / Area Series" value={settings.lineColor} onChange={(v) => patch({ lineColor: v })} />
              </div>
              <div className="py-2 space-y-0.5">
                <div className="text-[10px] font-bold text-[#FF9900] mb-1">MOVING AVERAGES</div>
                <ColorField label="Fast EMA" value={settings.emaFastColor} onChange={(v) => patch({ emaFastColor: v })} />
                <ColorField label="Slow EMA" value={settings.emaSlowColor} onChange={(v) => patch({ emaSlowColor: v })} />
              </div>
              <div className="pt-2 space-y-1">
                <ToggleRow label="Show Volume Pane" checked={settings.showVolume} onToggle={(v) => patch({ showVolume: v })} />
                {settings.showVolume && (
                  <label className="flex items-center justify-between gap-3 py-1 text-[11px] text-[#CBD5E1]">
                    <span>Volume Opacity</span>
                    <span className="flex items-center gap-2">
                      <input
                        type="range"
                        min={15}
                        max={90}
                        value={Math.round(settings.volumeOpacity * 100)}
                        onChange={(e) => patch({ volumeOpacity: Number(e.target.value) / 100 })}
                        className="w-24 accent-[#FF9900]"
                      />
                      <span className="w-8 text-right text-[10px] tabular-nums text-[#FFD400]">
                        {Math.round(settings.volumeOpacity * 100)}%
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>
          )}

          {tab === 'CANVAS' && (
            <div className="divide-y divide-[#1E242E]">
              <div className="pb-2 space-y-0.5">
                <div className="text-[10px] font-bold text-[#FF9900] mb-1">BACKGROUND & AXES</div>
                <ColorField label="Chart Background" value={settings.bgColor} onChange={(v) => patch({ bgColor: v })} />
                <ColorField label="Price / Time Axis Bg" value={settings.axisBgColor} onChange={(v) => patch({ axisBgColor: v })} />
                <ColorField label="Axis Label Text" value={settings.axisTextColor} onChange={(v) => patch({ axisTextColor: v })} />
                <ColorField label="Pane Border Color" value={settings.borderColor} onChange={(v) => patch({ borderColor: v })} />
              </div>
              <div className="py-2 space-y-1">
                <div className="text-[10px] font-bold text-[#FF9900] mb-1">GRID & CROSSHAIR</div>
                <ColorField label="Grid Line Color" value={settings.gridColor} onChange={(v) => patch({ gridColor: v })} />
                <div className="flex items-center justify-between py-1 text-[11px] text-[#CBD5E1]">
                  <span>Grid Style</span>
                  <div className="flex border border-[#2B313C]">
                    {(['DASHED', 'SOLID', 'OFF'] as GridStyle[]).map((gs) => (
                      <button
                        key={gs}
                        type="button"
                        onClick={() => patch({ gridStyle: gs })}
                        className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          settings.gridStyle === gs ? 'bg-[#FF9900] text-black' : 'bg-[#0C1016] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {gs}
                      </button>
                    ))}
                  </div>
                </div>
                <ColorField label="Crosshair Color" value={settings.crosshairColor} onChange={(v) => patch({ crosshairColor: v })} />
                <div className="flex items-center justify-between py-1 text-[11px] text-[#CBD5E1]">
                  <span>Crosshair Style</span>
                  <div className="flex border border-[#2B313C]">
                    {(['DASHED', 'SOLID', 'DOTTED'] as LineStyle[]).map((ls) => (
                      <button
                        key={ls}
                        type="button"
                        onClick={() => patch({ crosshairStyle: ls })}
                        className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          settings.crosshairStyle === ls ? 'bg-[#FF9900] text-black' : 'bg-[#0C1016] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {ls}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="pt-2 space-y-0.5">
                <div className="text-[10px] font-bold text-[#FF9900] mb-1">READOUTS & SCALES</div>
                <ToggleRow label="Live Price Line" checked={settings.showPriceLine} onToggle={(v) => patch({ showPriceLine: v })} />
                <ToggleRow label="Visible High / Low Flags" checked={settings.showHighLowTags} onToggle={(v) => patch({ showHighLowTags: v })} />
                <ToggleRow label="Day Session Dividers" checked={settings.showSessionLines} onToggle={(v) => patch({ showSessionLines: v })} />
                <ToggleRow label="Percent (%) Price Scale" checked={settings.percentScale} onToggle={(v) => patch({ percentScale: v })} />
              </div>
            </div>
          )}

          {tab === 'BRAND' && (
            <div className="divide-y divide-[#1E242E]">
              <div className="pb-2 space-y-1.5">
                <div className="text-[10px] font-bold text-[#FF9900]">BACKGROUND WATERMARK</div>
                <ToggleRow label="Show Center Watermark" checked={settings.showWatermark} onToggle={(v) => patch({ showWatermark: v })} />
                {settings.showWatermark && (
                  <>
                    <div className="flex items-center justify-between py-1 text-[11px] text-[#CBD5E1]">
                      <span>Watermark Text</span>
                      <div className="flex border border-[#2B313C]">
                        {(['BRAND', 'SYMBOL', 'BOTH'] as WatermarkMode[]).map((wm) => (
                          <button
                            key={wm}
                            type="button"
                            onClick={() => patch({ watermarkMode: wm })}
                            className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                              settings.watermarkMode === wm ? 'bg-[#FF9900] text-black' : 'bg-[#0C1016] text-[#94A3B8] hover:text-white'
                            }`}
                          >
                            {wm === 'BRAND' ? 'IRIDIUM663' : wm}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-1 text-[11px] text-[#CBD5E1]">
                      <span>Watermark Size</span>
                      <div className="flex border border-[#2B313C]">
                        {(['SM', 'MD', 'LG', 'XL'] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => patch({ watermarkSize: sz })}
                            className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                              settings.watermarkSize === sz ? 'bg-[#FF9900] text-black' : 'bg-[#0C1016] text-[#94A3B8] hover:text-white'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                    <ColorField label="Watermark Color" value={settings.watermarkColor} onChange={(v) => patch({ watermarkColor: v })} />
                    <label className="flex items-center justify-between gap-3 py-1 text-[11px] text-[#CBD5E1]">
                      <span>Watermark Visibility</span>
                      <span className="flex items-center gap-2">
                        <input
                          type="range"
                          min={4}
                          max={35}
                          value={Math.round(settings.watermarkOpacity * 100)}
                          onChange={(e) => patch({ watermarkOpacity: Number(e.target.value) / 100 })}
                          className="w-24 accent-[#FF9900]"
                        />
                        <span className="w-8 text-right text-[10px] tabular-nums text-[#FFD400]">
                          {Math.round(settings.watermarkOpacity * 100)}%
                        </span>
                      </span>
                    </label>
                  </>
                )}
              </div>

              <div className="pt-2 space-y-1">
                <div className="text-[10px] font-bold text-[#FF9900]">LOWER-LEFT WORDMARK</div>
                <ToggleRow label="Show IRIDIUM663 Label" checked={settings.showCornerBrand} onToggle={(v) => patch({ showCornerBrand: v })} />
                {settings.showCornerBrand && (
                  <ColorField label="Wordmark Color" value={settings.cornerBrandColor} onChange={(v) => patch({ cornerBrandColor: v })} />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-3 py-2 border-t border-[#2B313C] bg-[#0C1016]">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_CHART_SETTINGS)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#2B313C] text-[10.5px] text-[#CBD5E1] hover:text-[#FFD400] hover:border-[#FF9900] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Bloomberg Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1 bg-[#FF9900] text-black font-bold text-[10.5px] hover:bg-[#FFAA22] cursor-pointer"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
