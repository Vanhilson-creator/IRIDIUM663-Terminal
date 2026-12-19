import type { EconomicEvent, NewsItem } from '../src/types/quant';

interface FeedSource {
  name: string;
  url: string;
  category: NewsItem['category'];
}

const RSS_SOURCES: FeedSource[] = [
  {
    name: 'MarketWatch Real-Time',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_realtimeheadlines',
    category: 'MARKETS',
  },
  {
    name: 'MarketWatch Pulse',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_marketpulse',
    category: 'EQUITIES',
  },
  {
    name: 'CNBC Markets',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664',
    category: 'MARKETS',
  },
  {
    name: 'Federal Reserve',
    url: 'https://www.federalreserve.gov/feeds/press_all.xml',
    category: 'MACRO',
  },
  {
    name: 'Cointelegraph',
    url: 'https://cointelegraph.com/rss',
    category: 'CRYPTO',
  },
];

const TICKER_KEYWORDS: { pattern: RegExp; ticker: string }[] = [
  { pattern: /\b(S&P\s*500|SPX|SPY|E-MINI)\b/i, ticker: 'ES' },
  { pattern: /\b(NASDAQ|NDX|QQQ|TECH STOCKS)\b/i, ticker: 'NQ' },
  { pattern: /\b(RUSSELL\s*2000|SMALL CAPS?|IWM)\b/i, ticker: 'RTY' },
  { pattern: /\b(DOW\s*JONES|DJIA|DIA)\b/i, ticker: 'YM' },
  { pattern: /\b(GOLD|BULLION|COMEX)\b/i, ticker: 'GC' },
  { pattern: /\b(CRUDE|OIL|WTI|BRENT|OPEC)\b/i, ticker: 'CL' },
  { pattern: /\b(FED|FEDERAL RESERVE|FOMC|POWELL|TREASURY|YIELDS?|RATES?|CPI|INFLATION)\b/i, ticker: 'TLT' },
  { pattern: /\b(NVIDIA|NVDA)\b/i, ticker: 'NVDA' },
  { pattern: /\b(APPLE|AAPL)\b/i, ticker: 'AAPL' },
  { pattern: /\b(MICROSOFT|MSFT)\b/i, ticker: 'MSFT' },
  { pattern: /\b(AMAZON|AMZN)\b/i, ticker: 'AMZN' },
  { pattern: /\b(META|FACEBOOK)\b/i, ticker: 'META' },
  { pattern: /\b(GOOGLE|ALPHABET|GOOGL)\b/i, ticker: 'GOOGL' },
  { pattern: /\b(TESLA|TSLA)\b/i, ticker: 'TSLA' },
  { pattern: /\b(AMD|SEMICONDUCTOR|CHIPS?)\b/i, ticker: 'AMD' },
  { pattern: /\b(JPMORGAN|JPM)\b/i, ticker: 'JPM' },
  { pattern: /\b(GOLDMAN SACHS|GS)\b/i, ticker: 'GS' },
  { pattern: /\b(BITCOIN|BTC)\b/i, ticker: 'BTC-USD' },
  { pattern: /\b(ETHEREUM|ETH)\b/i, ticker: 'ETH-USD' },
  { pattern: /\b(SOLANA|SOL)\b/i, ticker: 'SOL-USD' },
];

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 126 ? String.fromCharCode(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function detectTickers(text: string): string[] {
  const found: string[] = [];
  for (const tk of TICKER_KEYWORDS) {
    if (tk.pattern.test(text) && !found.includes(tk.ticker)) {
      found.push(tk.ticker);
    }
    if (found.length >= 4) break;
  }
  return found;
}

function parseRssXml(xml: string, source: FeedSource): NewsItem[] {
  const items: NewsItem[] = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];

  for (let i = 0; i < Math.min(18, itemMatches.length); i++) {
    const raw = itemMatches[i];
    const title = decodeEntities(extractTag(raw, 'title'));
    const link = sanitizeHttpUrl(decodeEntities(extractTag(raw, 'link')));
    const desc = decodeEntities(extractTag(raw, 'description'));
    const pubDateRaw = decodeEntities(extractTag(raw, 'pubDate'));

    if (!title || !link) continue;
    const ts = Date.parse(pubDateRaw) || Date.now() - i * 120_000;
    const tickers = detectTickers(`${title} ${desc}`);

    items.push({
      id: `${source.name.slice(0, 4).toUpperCase()}-${ts}-${i}`,
      title: title.slice(0, 220),
      summary: desc.slice(0, 280),
      source: source.name,
      category: source.category,
      url: link,
      publishedAt: new Date(ts).toISOString(),
      timestamp: ts,
      tickers,
    });
  }
  return items;
}

let cachedNews: { items: NewsItem[]; fetchedAt: number; sourcesActive: string[] } = {
  items: [],
  fetchedAt: 0,
  sourcesActive: [],
};

export async function fetchFinancialNews(forceRefresh = false): Promise<{
  items: NewsItem[];
  fetchedAt: number;
  sourcesActive: string[];
}> {
  const now = Date.now();
  if (!forceRefresh && cachedNews.items.length > 0 && now - cachedNews.fetchedAt < 180_000) {
    return cachedNews;
  }

  const allItems: NewsItem[] = [];
  const activeSources: string[] = [];

  await Promise.all(
    RSS_SOURCES.map(async (src) => {
      try {
        const resp = await fetch(src.url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; IRIDIUM663QuantLab/1.0)',
            Accept: 'application/rss+xml, application/xml, text/xml',
          },
          signal: AbortSignal.timeout(4500),
        });
        if (!resp.ok) return;
        const xml = await resp.text();
        const parsed = parseRssXml(xml, src);
        if (parsed.length > 0) {
          activeSources.push(src.name);
          allItems.push(...parsed);
        }
      } catch {
        // Skip unreachable RSS source gracefully
      }
    })
  );

  allItems.sort((a, b) => b.timestamp - a.timestamp);

  // Deduplicate by title prefix
  const seen = new Set<string>();
  const deduped: NewsItem[] = [];
  for (const item of allItems) {
    const key = item.title.toLowerCase().slice(0, 60);
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }

  if (deduped.length > 0) {
    cachedNews = {
      items: deduped.slice(0, 80),
      fetchedAt: now,
      sourcesActive: activeSources,
    };
  }

  return cachedNews;
}

export function getEconomicCalendar(): EconomicEvent[] {
  const now = new Date();
  const baseUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  const nextWeekday = (offsetDays: number, hourEt: number, minEt: number) => {
    const d = new Date(baseUtc + offsetDays * 86400_000);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
      d.setUTCDate(d.getUTCDate() + 1);
    }
    const date = d.toISOString().slice(0, 10);
    const timeEt = `${String(hourEt).padStart(2, '0')}:${String(minEt).padStart(2, '0')} ET`;
    // Convert ET roughly to UTC (+5h)
    const timestamp = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hourEt + 5, minEt, 0);
    return { date, timeEt, timestamp };
  };

  const templates: Array<{
    offset: number;
    hour: number;
    min: number;
    title: string;
    currency: EconomicEvent['currency'];
    impact: EconomicEvent['impact'];
    consensus: string;
    previous: string;
    tickers: string[];
  }> = [
    {
      offset: -1,
      hour: 8,
      min: 30,
      title: 'US Initial Jobless Claims (Weekly)',
      currency: 'USD',
      impact: 'TIER_2',
      consensus: '220K',
      previous: '218K',
      tickers: ['ES', 'NQ', 'TLT'],
    },
    {
      offset: 0,
      hour: 8,
      min: 30,
      title: 'US Core PCE Price Index (MoM / YoY)',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: '0.2% / 2.8%',
      previous: '0.3% / 2.8%',
      tickers: ['ES', 'NQ', 'GC', 'TLT'],
    },
    {
      offset: 0,
      hour: 10,
      min: 0,
      title: 'Univ. Michigan Consumer Sentiment & Inflation Exp.',
      currency: 'USD',
      impact: 'TIER_2',
      consensus: '74.2',
      previous: '74.0',
      tickers: ['ES', 'SPY', 'RTY'],
    },
    {
      offset: 1,
      hour: 10,
      min: 0,
      title: 'ISM Manufacturing PMI & Prices Paid',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: '49.1',
      previous: '48.4',
      tickers: ['ES', 'YM', 'RTY', 'CL'],
    },
    {
      offset: 2,
      hour: 10,
      min: 30,
      title: 'EIA Weekly Crude Oil Inventories',
      currency: 'USD',
      impact: 'TIER_2',
      consensus: '-1.4M bbl',
      previous: '-1.8M bbl',
      tickers: ['CL'],
    },
    {
      offset: 3,
      hour: 8,
      min: 30,
      title: 'US Consumer Price Index (CPI YoY / Core CPI)',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: '2.7% / 3.3%',
      previous: '2.6% / 3.3%',
      tickers: ['ES', 'NQ', 'MES', 'MNQ', 'GC', 'TLT'],
    },
    {
      offset: 4,
      hour: 14,
      min: 0,
      title: 'FOMC Federal Funds Rate Decision & Dot Plot',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: '4.25% - 4.50%',
      previous: '4.50% - 4.75%',
      tickers: ['ES', 'NQ', 'GC', 'TLT', 'BTC-USD'],
    },
    {
      offset: 4,
      hour: 14,
      min: 30,
      title: 'Fed Chair Powell FOMC Press Conference',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: 'Live Q&A',
      previous: 'Press Briefing',
      tickers: ['ES', 'NQ', 'MES', 'MNQ', 'TLT'],
    },
    {
      offset: 5,
      hour: 8,
      min: 30,
      title: 'US Producer Price Index (PPI Final Demand)',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: '0.3% MoM',
      previous: '0.2% MoM',
      tickers: ['ES', 'NQ', 'TLT'],
    },
    {
      offset: 6,
      hour: 16,
      min: 20,
      title: 'NVIDIA (NVDA) Quarterly Earnings Release',
      currency: 'USD',
      impact: 'EARNINGS',
      consensus: '$0.84 EPS',
      previous: '$0.81 EPS',
      tickers: ['NVDA', 'SMH', 'NQ', 'MNQ'],
    },
    {
      offset: 8,
      hour: 8,
      min: 30,
      title: 'US Non-Farm Payrolls (NFP) & Unemployment Rate',
      currency: 'USD',
      impact: 'TIER_1',
      consensus: '195K / 4.2%',
      previous: '227K / 4.2%',
      tickers: ['ES', 'NQ', 'MES', 'MNQ', 'GC', 'TLT', 'EURUSD', 'USDJPY'],
    },
    {
      offset: 1,
      hour: 8,
      min: 15,
      title: 'ECB Deposit Facility Rate Decision & Lagarde Presser',
      currency: 'EUR',
      impact: 'TIER_1',
      consensus: '2.50%',
      previous: '2.75%',
      tickers: ['EURUSD', 'EURGBP', 'EURJPY', 'DXY'],
    },
    {
      offset: 2,
      hour: 7,
      min: 0,
      title: 'BoE Bank Rate Decision & MPC Vote Split',
      currency: 'GBP',
      impact: 'TIER_1',
      consensus: '4.50%',
      previous: '4.50%',
      tickers: ['GBPUSD', 'EURGBP', 'GBPJPY'],
    },
    {
      offset: 3,
      hour: 22,
      min: 30,
      title: 'BoJ Monetary Policy Statement & Press Conference',
      currency: 'JPY',
      impact: 'TIER_1',
      consensus: '0.50%',
      previous: '0.50%',
      tickers: ['USDJPY', 'EURJPY', 'GBPJPY'],
    },
    {
      offset: 2,
      hour: 3,
      min: 30,
      title: 'SNB Sight Deposit & Policy Rate Assessment',
      currency: 'CHF',
      impact: 'TIER_1',
      consensus: '0.25%',
      previous: '0.50%',
      tickers: ['USDCHF'],
    },
    {
      offset: 4,
      hour: 9,
      min: 45,
      title: 'Bank of Canada (BoC) Overnight Rate Statement',
      currency: 'CAD',
      impact: 'TIER_1',
      consensus: '3.00%',
      previous: '3.25%',
      tickers: ['USDCAD', 'CL'],
    },
    {
      offset: 5,
      hour: 22,
      min: 30,
      title: 'RBA Cash Rate Decision & Statement',
      currency: 'AUD',
      impact: 'TIER_1',
      consensus: '3.85%',
      previous: '4.10%',
      tickers: ['AUDUSD'],
    },
    {
      offset: 6,
      hour: 20,
      min: 0,
      title: 'RBNZ Official Cash Rate (OCR) Decision',
      currency: 'NZD',
      impact: 'TIER_1',
      consensus: '3.50%',
      previous: '3.75%',
      tickers: ['NZDUSD'],
    },
  ];

  return templates.map((tpl, idx) => {
    const slot = nextWeekday(tpl.offset, tpl.hour, tpl.min);
    return {
      id: `ECON-${idx + 1}`,
      date: slot.date,
      timeEt: slot.timeEt,
      timestamp: slot.timestamp,
      title: tpl.title,
      currency: tpl.currency,
      impact: tpl.impact,
      consensus: tpl.consensus,
      previous: tpl.previous,
      affectedTickers: tpl.tickers,
    };
  });
}
