import React, { useMemo, useState } from 'react';
import { Calendar, ExternalLink, Newspaper, RefreshCw, Search } from 'lucide-react';
import type { EconomicEvent, NewsItem } from '../types/quant';

interface NewsWireViewProps {
  items: NewsItem[];
  economicEvents: EconomicEvent[];
  sourcesActive: string[];
  fetchedAt: number;
  loading: boolean;
  onRefresh: () => void;
  onSelectSymbolAndOpenMarket: (symbol: string) => void;
}

const CATEGORIES: ('ALL' | NewsItem['category'])[] = ['ALL', 'MARKETS', 'MACRO', 'EQUITIES', 'CRYPTO'];

export const NewsWireView: React.FC<NewsWireViewProps> = ({
  items,
  economicEvents,
  sourcesActive,
  fetchedAt,
  loading,
  onRefresh,
  onSelectSymbolAndOpenMarket,
}) => {
  const [viewMode, setViewMode] = useState<'WIRE' | 'CALENDAR'>('WIRE');
  const [category, setCategory] = useState<'ALL' | NewsItem['category']>('ALL');
  const [impactFilter, setImpactFilter] = useState<'ALL' | EconomicEvent['impact']>('ALL');
  const [search, setSearch] = useState('');
  const [selectedSource, setSelectedSource] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return items.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (selectedSource !== 'ALL' && item.source !== selectedSource) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${item.source} ${item.tickers.join(' ')}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, category, search, selectedSource]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toUpperCase();
    return economicEvents.filter((ev) => {
      if (impactFilter !== 'ALL' && ev.impact !== impactFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.date} ${ev.affectedTickers.join(' ')}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [economicEvents, impactFilter, search]);

  const tier1Upcoming = useMemo(
    () => economicEvents.filter((e) => e.impact === 'TIER_1' || e.impact === 'EARNINGS').slice(0, 4),
    [economicEvents]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: items.length, MARKETS: 0, MACRO: 0, EQUITIES: 0, CRYPTO: 0 };
    for (const item of items) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  return (
    <div className="p-3 space-y-3 min-h-[calc(100vh-140px)] flex flex-col">
      {/* Pinned Tier-1 Macro Catalyst Strip */}
      {tier1Upcoming.length > 0 && (
        <div className="bg-[#0A0805] border border-[#261D10] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold text-[#FF9900]">
              <Calendar className="w-3.5 h-3.5 text-[#FF3B30]" />
              <span>UPCOMING MACRO &amp; EARNINGS CATALYST STRIP (ET)</span>
            </div>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'WIRE' ? 'CALENDAR' : 'WIRE')}
              className="font-mono text-[10px] text-[#38BDF8] hover:text-[#FFD000] cursor-pointer"
            >
              {viewMode === 'WIRE' ? 'OPEN FULL CALENDAR ->' : 'BACK TO LIVE WIRE ->'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
            {tier1Upcoming.map((ev) => (
              <div key={ev.id} className="bg-[#050505] border border-[#1E170C] px-2.5 py-1.5 flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#FFD000] font-bold">
                    {ev.date} · {ev.timeEt}
                  </span>
                  <span
                    className={`px-1 py-0.2 font-bold ${
                      ev.impact === 'TIER_1'
                        ? 'bg-[#2A0B0B] text-[#FF3B30] border border-[#7F1D1D]'
                        : 'bg-[#0C1D2A] text-[#38BDF8] border border-[#1E3A5F]'
                    }`}
                  >
                    {ev.impact === 'TIER_1' ? 'TIER 1' : 'EARNINGS'}
                  </span>
                </div>
                <div className="text-[#F3F4F6] font-semibold truncate">{ev.title}</div>
                <div className="flex items-center justify-between text-[10px] text-[#8C734B]">
                  <span>EST {ev.consensus} / PREV {ev.previous}</span>
                  <div className="flex items-center gap-1">
                    {ev.affectedTickers.slice(0, 2).map((tk) => (
                      <button
                        key={tk}
                        type="button"
                        onClick={() => onSelectSymbolAndOpenMarket(tk)}
                        className="text-[#FF9900] hover:underline font-bold cursor-pointer"
                      >
                        {tk}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Institutional Wire Header & Controls */}
      <div className="bg-[#080808] border border-[#261D10] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E170C] pb-2.5 mb-2.5">
          <div className="flex items-center gap-2.5">
            <Newspaper className="w-4 h-4 text-[#FF9900]" />
            <h1 className="font-display text-sm font-bold text-[#FF9900] tracking-wider">
              INSTITUTIONAL FINANCIAL NEWS WIRE &amp; MACRO CALENDAR
            </h1>
            <span className="font-mono text-[10px] text-[#8C734B] tabular-nums">
              {items.length} DISPATCHES · {economicEvents.length} MACRO EVENTS · {sourcesActive.length} RSS FEEDS
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[10px]">
            <div className="flex items-center bg-[#110D07] p-0.5 border border-[#2A2012]">
              <button
                type="button"
                onClick={() => setViewMode('WIRE')}
                className={`px-2.5 py-1 cursor-pointer font-bold ${
                  viewMode === 'WIRE' ? 'bg-[#FF9900] text-black' : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                LIVE NEWS WIRE
              </button>
              <button
                type="button"
                onClick={() => setViewMode('CALENDAR')}
                className={`px-2.5 py-1 cursor-pointer font-bold ${
                  viewMode === 'CALENDAR' ? 'bg-[#FF9900] text-black' : 'text-[#A88654] hover:text-[#FF9900]'
                }`}
              >
                MACRO ECONOMIC CALENDAR ({economicEvents.length})
              </button>
            </div>
            <span className="text-[#8C734B] tabular-nums hidden sm:inline">
              UPDATED: {fetchedAt > 0 ? new Date(fetchedAt).toLocaleTimeString([], { hour12: false }) : '--'}
            </span>
            <button
              onClick={onRefresh}
              disabled={loading}
              className="bb-keycap px-2.5 py-1 bg-[#141414] border border-[#3B2B14] hover:border-[#FF9900] disabled:opacity-50 text-[#FFD000] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'POLLING RSS...' : 'REFRESH WIRE'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {viewMode === 'WIRE' ? (
            <div className="flex items-center gap-1 bg-[#110D07] p-0.5 border border-[#2A2012] font-mono text-[10px]">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 cursor-pointer whitespace-nowrap tabular-nums ${
                    category === cat
                      ? 'bg-[#FF9900] text-black font-bold'
                      : 'text-[#A88654] hover:text-[#FF9900]'
                  }`}
                >
                  {cat} ({categoryCounts[cat] ?? 0})
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1 bg-[#110D07] p-0.5 border border-[#2A2012] font-mono text-[10px]">
              {(['ALL', 'TIER_1', 'EARNINGS', 'TIER_2'] as const).map((imp) => (
                <button
                  key={imp}
                  type="button"
                  onClick={() => setImpactFilter(imp)}
                  className={`px-2.5 py-1 cursor-pointer whitespace-nowrap ${
                    impactFilter === imp
                      ? 'bg-[#FF9900] text-black font-bold'
                      : 'text-[#A88654] hover:text-[#FF9900]'
                  }`}
                >
                  {imp.replace('_', ' ')}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 flex-1 max-w-xl">
            {viewMode === 'WIRE' && (
              <select
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="bg-[#100D08] border border-[#3B2B14] px-2.5 py-1 font-mono text-[11px] text-[#FFD000] focus:outline-none focus:border-[#FF9900]"
              >
                <option value="ALL">ALL SOURCES ({sourcesActive.length})</option>
                {sourcesActive.map((src) => (
                  <option key={src} value={src}>
                    {src.toUpperCase()}
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-2 bg-[#0C0C0C] border border-[#3B2B14] focus-within:border-[#FF9900] px-2.5 py-1 flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#8C734B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by keyword, FOMC, CPI, NFP, ES, NVDA..."
                className="w-full bg-transparent text-[#FFD000] placeholder-[#5B482C] font-mono text-xs focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left 9 cols: Either Live Wire or Macro Economic Calendar */}
        {viewMode === 'WIRE' ? (
          <div className="xl:col-span-9 bg-[#080808] border border-[#261D10]">
            <div className="bg-[#0F0C07] border-b border-[#261D10] px-3 py-2 flex items-center justify-between font-mono text-[10px] text-[#A88654]">
              <span>TIMESTAMP (LOCAL) / SOURCE / HEADLINE</span>
              <span className="tabular-nums">SHOWING {filtered.length} STORIES</span>
            </div>

            <div className="divide-y divide-[#16110A] max-h-[640px] overflow-y-auto">
              {loading && items.length === 0 && (
                <div className="py-12 text-center font-mono text-xs text-[#FF9900]">
                  Fetching live financial news from MarketWatch, CNBC, Federal Reserve &amp; Cointelegraph...
                </div>
              )}

              {!loading && filtered.length === 0 && (
                <div className="py-12 text-center font-mono text-xs text-[#7D6644]">
                  No headlines matched your current wire filter. Click REFRESH WIRE or clear filters.
                </div>
              )}

              {filtered.map((item) => {
                const safeUrl =
                  item.url.startsWith('https://') || item.url.startsWith('http://') ? item.url : '';
                return (
                  <article
                    key={item.id}
                    className="px-3 py-2.5 hover:bg-[#110D07] transition-colors flex flex-col gap-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="text-[#FFD000] font-semibold">{formatTime(item.timestamp)}</span>
                        <span aria-hidden="true" className="text-[#5A4528]">
                          ·
                        </span>
                        <span className="text-[#38BDF8] font-bold uppercase">{item.source}</span>
                        <span aria-hidden="true" className="text-[#5A4528]">
                          ·
                        </span>
                        <span className="text-[#A88654] uppercase">{item.category}</span>
                      </div>

                      {item.tickers.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          {item.tickers.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => onSelectSymbolAndOpenMarket(t)}
                              title={`Load ${t} in Market Terminal`}
                              className="px-1.5 py-0.5 bg-[#1A1308] border border-[#3B2B14] hover:border-[#FF9900] text-[#FF9900] font-mono text-[10px] font-bold cursor-pointer"
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-sans text-sm font-semibold text-[#F3F4F6] hover:text-[#FF9900] leading-snug inline-flex items-start gap-1.5"
                        >
                          <span>{item.title}</span>
                          <ExternalLink className="w-3 h-3 text-[#8C734B] shrink-0 mt-1" />
                        </a>
                      ) : (
                        <h2 className="font-sans text-sm font-semibold text-[#F3F4F6] leading-snug">
                          {item.title}
                        </h2>
                      )}
                    </div>

                    {item.summary && (
                      <p className="font-sans text-xs text-[#9C8460] leading-relaxed line-clamp-2">
                        {item.summary}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="xl:col-span-9 bg-[#080808] border border-[#261D10]">
            <div className="bg-[#0F0C07] border-b border-[#261D10] px-3 py-2 flex items-center justify-between font-mono text-[10px] text-[#A88654]">
              <span>US MACRO ECONOMIC RELEASE &amp; EARNINGS SCHEDULE (NEW YORK ET)</span>
              <span className="tabular-nums">{filteredEvents.length} SCHEDULED RELEASES</span>
            </div>
            <div className="overflow-x-auto max-h-[640px]">
              <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
                <thead>
                  <tr className="bg-[#0C0906] border-b border-[#261D10] text-[#A88654]">
                    <th className="py-2 px-3 text-left">DATE</th>
                    <th className="py-2 px-3 text-left">TIME (ET)</th>
                    <th className="py-2 px-3 text-left">CCY</th>
                    <th className="py-2 px-3 text-left">IMPACT</th>
                    <th className="py-2 px-3 text-left">ECONOMIC RELEASE / CATALYST</th>
                    <th className="py-2 px-3 text-right">CONSENSUS</th>
                    <th className="py-2 px-3 text-right">PREVIOUS</th>
                    <th className="py-2 px-3 text-right">AFFECTED TICKERS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.map((ev) => (
                    <tr key={ev.id} className="border-b border-[#16110A] hover:bg-[#120E08]">
                      <td className="py-2 px-3 text-[#FFD000] font-semibold">{ev.date}</td>
                      <td className="py-2 px-3 text-[#E5E5E5]">{ev.timeEt}</td>
                      <td className="py-2 px-3 text-[#A88654]">{ev.currency}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold ${
                            ev.impact === 'TIER_1'
                              ? 'bg-[#2A0B0B] text-[#FF3B30] border border-[#7F1D1D]'
                              : ev.impact === 'EARNINGS'
                              ? 'bg-[#0C1D2A] text-[#38BDF8] border border-[#1E3A5F]'
                              : 'bg-[#211A0A] text-[#FFD000] border border-[#5B4516]'
                          }`}
                        >
                          {ev.impact.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-sans text-xs font-semibold text-[#F3F4F6]">
                        {ev.title}
                      </td>
                      <td className="py-2 px-3 text-right text-[#00D26A] font-bold">{ev.consensus}</td>
                      <td className="py-2 px-3 text-right text-[#8C734B]">{ev.previous}</td>
                      <td className="py-2 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {ev.affectedTickers.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => onSelectSymbolAndOpenMarket(t)}
                              className="px-1.5 py-0.5 bg-[#1A1308] border border-[#3B2B14] hover:border-[#FF9900] text-[#FF9900] text-[10px] font-bold cursor-pointer"
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredEvents.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#7D6644]">
                        No macro releases match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Right Desk Sidebar: Free RSS Sources & Wire Quick Tickers */}
        <div className="xl:col-span-3 space-y-3">
          <div className="bg-[#080808] border border-[#261D10] p-3">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider border-b border-[#1E170C] pb-2 mb-2">
              CONNECTED FREE RSS WIRES
            </h2>
            <div className="space-y-2 font-mono text-[11px]">
              {[
                { name: 'MarketWatch Real-Time', scope: 'US Equities & Futures Headlines' },
                { name: 'MarketWatch Pulse', scope: 'Breaking Market Movers' },
                { name: 'CNBC Markets', scope: 'Wall Street & Earnings' },
                { name: 'Federal Reserve', scope: 'FOMC Statements & Policy' },
                { name: 'Cointelegraph', scope: 'Digital Assets & Macro Crypto' },
              ].map((src) => {
                const online = sourcesActive.includes(src.name);
                return (
                  <div
                    key={src.name}
                    className="flex items-start justify-between border-b border-[#16110A] pb-1.5"
                  >
                    <div>
                      <div className="text-[#FFD000] font-semibold">{src.name}</div>
                      <div className="text-[10px] text-[#7D6644]">{src.scope}</div>
                    </div>
                    <span className={`text-[10px] font-bold ${online ? 'text-[#00D26A]' : 'text-[#8C734B]'}`}>
                      {online ? 'LIVE' : 'STANDBY'}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="font-sans text-[11px] text-[#8C734B] mt-2.5 leading-relaxed">
              Headlines are fetched directly server-side from public financial RSS feeds with zero API key fees and cached for 180 seconds.
            </p>
          </div>

          <div className="bg-[#080808] border border-[#261D10] p-3">
            <h2 className="font-display text-xs font-bold text-[#FF9900] tracking-wider border-b border-[#1E170C] pb-2 mb-2">
              QUICK SYMBOL MONITOR
            </h2>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
              {['ES', 'NQ', 'GC', 'CL', 'TLT', 'NVDA', 'SPY', 'QQQ', 'BTC-USD'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSelectSymbolAndOpenMarket(sym)}
                  className="py-1.5 px-2 bg-[#110D07] border border-[#2A2012] hover:border-[#FF9900] text-[#FFD000] font-bold cursor-pointer text-center"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

