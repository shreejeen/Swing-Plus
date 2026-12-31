import 'dotenv/config';
import express, {type NextFunction, type Request, type Response} from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Server-only environment configuration (never exposed to client responses or logs)
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY ?? '').trim();
export function hasGeminiApiKey(): boolean {
  return GEMINI_API_KEY.length > 0;
}

const DEFAULT_ACCESS_CODES = ['FRIEND101', 'STOCK2026', 'VIP99'];
const VALID_ACCESS_CODES: string[] = (() => {
  const raw = (process.env.ACCESS_CODES ?? '').trim();
  if (!raw) return DEFAULT_ACCESS_CODES;
  const parsed = raw
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter((code) => code.length > 0 && code.length <= 64);
  return parsed.length > 0 ? parsed : DEFAULT_ACCESS_CODES;
})();

const SESSION_COOKIE_NAME = 'niftypulse_access';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const SESSION_SECRET =
  (process.env.SESSION_SECRET ?? '').trim() || crypto.randomBytes(32).toString('hex');

const VERIFY_WINDOW_MS = 5 * 60 * 1000;
const VERIFY_MAX_ATTEMPTS = 20;
const verifyAttempts = new Map<string, {count: number; resetAt: number}>();

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function isValidAccessCode(candidate: string): boolean {
  const normalized = candidate.trim().toUpperCase();
  if (!normalized || normalized.length > 64) return false;
  const candidateDigest = sha256Digest(normalized);
  let matched = false;
  for (const validCode of VALID_ACCESS_CODES) {
    const validDigest = sha256Digest(validCode);
    if (crypto.timingSafeEqual(candidateDigest, validDigest)) {
      matched = true;
    }
  }
  return matched;
}

function signSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
      n: crypto.randomBytes(12).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return false;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: unknown;
    };
    return typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isRequestAuthenticated(req: Request): boolean {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

function setAccessCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearAccessCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function isSameOriginRequest(req: Request): boolean {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) return true;
      return false;
    } catch {
      return false;
    }
  }
  return req.headers['x-requested-with'] === 'XMLHttpRequest';
}

function checkRateLimit(req: Request): boolean {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const entry = verifyAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    verifyAttempts.set(key, {count: 1, resetAt: now + VERIFY_WINDOW_MS});
    return true;
  }
  if (entry.count >= VERIFY_MAX_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function requireAccess(req: Request, res: Response, next: NextFunction): void {
  if (!isRequestAuthenticated(req)) {
    res.status(401).json({error: 'Access required. Please enter a valid access code.'});
    return;
  }
  next();
}

type SignalType = 'BUY' | 'SELL' | 'WAIT_HOLD';

interface RawBar {
  date: string;
  label: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const stockCache = new Map<string, CacheEntry<unknown>>();
const searchCache = new Map<string, CacheEntry<unknown>>();

const STOCK_CACHE_TTL_MS = 20_000;
const SEARCH_CACHE_TTL_MS = 120_000;

const USER_AGENT = 'Mozilla/5.0';

function toISTDateKey(unixMs: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(unixMs));
}

function toISTShortLabel(unixMs: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
  }).format(new Date(unixMs));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeSymbol(input: string): {clean: string; yahoo: string} | null {
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9.\-&^]/g, '');
  if (!cleaned || cleaned.length > 24) return null;

  if (cleaned.startsWith('^')) {
    return {clean: cleaned, yahoo: cleaned};
  }
  if (cleaned.endsWith('.NS')) {
    return {clean: cleaned.slice(0, -3), yahoo: cleaned};
  }
  if (cleaned.endsWith('.BO')) {
    return {clean: cleaned, yahoo: cleaned};
  }
  return {clean: cleaned, yahoo: `${cleaned}.NS`};
}

function computeSMA(values: number[], endIndex: number, period: number): number | null {
  if (endIndex + 1 < period) return null;
  let sum = 0;
  for (let i = endIndex - period + 1; i <= endIndex; i++) {
    sum += values[i];
  }
  return round2(sum / period);
}

function evaluateSignal(
  price: number,
  sma27: number | null,
  sma54: number | null,
  sma108: number | null
): SignalType {
  if (sma27 === null || sma54 === null || sma108 === null) {
    return 'WAIT_HOLD';
  }
  if (price > sma27 && sma27 > sma54 && sma54 > sma108) {
    return 'BUY';
  }
  if (price < sma27 && sma27 < sma54 && sma54 < sma108) {
    return 'SELL';
  }
  return 'WAIT_HOLD';
}

async function fetchYahooJson(urls: string[]): Promise<Record<string, unknown>> {
  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) {
        lastError = new Error(`Upstream returned HTTP ${response.status}`);
        continue;
      }
      return (await response.json()) as Record<string, unknown>;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error('Unable to reach market data provider');
}

async function fetchStockAnalysis(rawSymbol: string) {
  const normalized = normalizeSymbol(rawSymbol);
  if (!normalized) {
    const err = new Error('Please enter a valid NSE stock symbol (for example, RELIANCE or TCS).');
    (err as Error & {status?: number}).status = 400;
    throw err;
  }

  const cached = stockCache.get(normalized.yahoo);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const encoded = encodeURIComponent(normalized.yahoo);
  const json = await fetchYahooJson([
    `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=1y&interval=1d&includePrePost=false`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encoded}?range=1y&interval=1d&includePrePost=false`,
  ]);

  const chart = json.chart as {
    result?: Array<{
      meta?: Record<string, unknown>;
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: {description?: string};
  };

  if (chart?.error || !chart?.result || chart.result.length === 0) {
    const err = new Error(
      `Stock "${normalized.clean}" was not found on NSE. Try searching by company name or symbol.`
    );
    (err as Error & {status?: number}).status = 404;
    throw err;
  }

  const result = chart.result[0];
  const meta = result.meta ?? {};
  const timestamps = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const volumes = quote.volume ?? [];

  // Deduplicate by IST date keeping the latest entry for each session
  const barsByDate = new Map<string, RawBar>();
  for (let i = 0; i < timestamps.length; i++) {
    const close = closes[i];
    if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) {
      continue;
    }
    const tsMs = timestamps[i] * 1000;
    const dateKey = toISTDateKey(tsMs);
    const open = typeof opens[i] === 'number' && Number.isFinite(opens[i]) ? (opens[i] as number) : close;
    const high = typeof highs[i] === 'number' && Number.isFinite(highs[i]) ? (highs[i] as number) : Math.max(open, close);
    const low = typeof lows[i] === 'number' && Number.isFinite(lows[i]) ? (lows[i] as number) : Math.min(open, close);
    const volume = typeof volumes[i] === 'number' && Number.isFinite(volumes[i]) ? Math.round(volumes[i] as number) : 0;

    barsByDate.set(dateKey, {
      date: dateKey,
      label: toISTShortLabel(tsMs),
      timestamp: tsMs,
      open: round2(open),
      high: round2(high),
      low: round2(low),
      close: round2(close),
      volume,
    });
  }

  const bars = Array.from(barsByDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  if (bars.length < 2) {
    const err = new Error(`Insufficient trading history available for ${normalized.clean}.`);
    (err as Error & {status?: number}).status = 404;
    throw err;
  }

  const regularMarketPrice =
    typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
      ? round2(meta.regularMarketPrice)
      : bars[bars.length - 1].close;

  const regularMarketTimeMs =
    typeof meta.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
      ? meta.regularMarketTime * 1000
      : bars[bars.length - 1].timestamp;

  const marketDateKey = toISTDateKey(regularMarketTimeMs);
  const lastBar = bars[bars.length - 1];

  const metaDayHigh =
    typeof meta.regularMarketDayHigh === 'number' && Number.isFinite(meta.regularMarketDayHigh)
      ? round2(meta.regularMarketDayHigh)
      : null;
  const metaDayLow =
    typeof meta.regularMarketDayLow === 'number' && Number.isFinite(meta.regularMarketDayLow)
      ? round2(meta.regularMarketDayLow)
      : null;
  const metaVolume =
    typeof meta.regularMarketVolume === 'number' && Number.isFinite(meta.regularMarketVolume)
      ? Math.round(meta.regularMarketVolume)
      : null;

  if (lastBar.date === marketDateKey) {
    lastBar.close = regularMarketPrice;
    if (metaDayHigh !== null) lastBar.high = Math.max(lastBar.high, metaDayHigh);
    if (metaDayLow !== null) lastBar.low = Math.min(lastBar.low, metaDayLow);
    if (metaVolume !== null && metaVolume > 0) lastBar.volume = metaVolume;
    lastBar.timestamp = regularMarketTimeMs;
  } else if (marketDateKey > lastBar.date) {
    bars.push({
      date: marketDateKey,
      label: toISTShortLabel(regularMarketTimeMs),
      timestamp: regularMarketTimeMs,
      open: regularMarketPrice,
      high: metaDayHigh ?? regularMarketPrice,
      low: metaDayLow ?? regularMarketPrice,
      close: regularMarketPrice,
      volume: metaVolume ?? 0,
    });
  }

  // Accurate daily previous close: prefer meta.previousClose, else second-to-last daily bar
  const previousClose =
    typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose) && meta.previousClose > 0
      ? round2(meta.previousClose)
      : bars.length >= 2
        ? bars[bars.length - 2].close
        : bars[0].close;

  const currentPrice = regularMarketPrice;
  const change = round2(currentPrice - previousClose);
  const changePercent = previousClose > 0 ? round2((change / previousClose) * 100) : 0;

  const allCloses = bars.map((b) => b.close);
  const totalBars = bars.length;
  const sliceStart = Math.max(0, totalBars - 54);

  const history54 = [];
  let high54 = -Infinity;
  let low54 = Infinity;
  let volSum54 = 0;
  let buyDays = 0;
  let sellDays = 0;
  let waitDays = 0;

  for (let i = sliceStart; i < totalBars; i++) {
    const bar = bars[i];
    const prev = i > 0 ? bars[i - 1].close : bar.close;
    const barChange = round2(bar.close - prev);
    const barChangePercent = prev > 0 ? round2((barChange / prev) * 100) : 0;

    const sma27 = computeSMA(allCloses, i, 27);
    const sma54 = computeSMA(allCloses, i, 54);
    const sma108 = computeSMA(allCloses, i, 108);

    const signal = evaluateSignal(bar.close, sma27, sma54, sma108);

    if (bar.high > high54) high54 = bar.high;
    if (bar.low < low54) low54 = bar.low;
    volSum54 += bar.volume;
    if (signal === 'BUY') buyDays++;
    else if (signal === 'SELL') sellDays++;
    else waitDays++;

    history54.push({
      date: bar.date,
      label: bar.label,
      timestamp: bar.timestamp,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: bar.volume,
      change: barChange,
      changePercent: barChangePercent,
      sma27,
      sma54,
      sma108,
      signal,
    });
  }

  const latest = history54[history54.length - 1];
  const first54 = history54[0];
  const returnPercent =
    first54 && first54.close > 0 ? round2(((latest.close - first54.close) / first54.close) * 100) : 0;

  const finalSymbol = typeof meta.symbol === 'string' ? meta.symbol : normalized.yahoo;
  const cleanSymbol = finalSymbol.endsWith('.NS') ? finalSymbol.slice(0, -3) : finalSymbol;
  const name =
    (typeof meta.longName === 'string' && meta.longName.trim()) ||
    (typeof meta.shortName === 'string' && meta.shortName.trim()) ||
    cleanSymbol;

  const payload = {
    symbol: cleanSymbol,
    yahooSymbol: finalSymbol,
    name,
    exchange: typeof meta.fullExchangeName === 'string' ? meta.fullExchangeName : 'NSE',
    currency: typeof meta.currency === 'string' ? meta.currency : 'INR',
    currentPrice,
    previousClose,
    change,
    changePercent,
    dayOpen: latest.open,
    dayHigh: metaDayHigh ?? latest.high,
    dayLow: metaDayLow ?? latest.low,
    volume: metaVolume ?? latest.volume,
    fiftyTwoWeekHigh:
      typeof meta.fiftyTwoWeekHigh === 'number' && Number.isFinite(meta.fiftyTwoWeekHigh)
        ? round2(Math.max(meta.fiftyTwoWeekHigh, currentPrice))
        : round2(Math.max(...bars.map((b) => b.high))),
    fiftyTwoWeekLow:
      typeof meta.fiftyTwoWeekLow === 'number' && Number.isFinite(meta.fiftyTwoWeekLow)
        ? round2(Math.min(meta.fiftyTwoWeekLow, currentPrice))
        : round2(Math.min(...bars.map((b) => b.low))),
    sma27: latest.sma27,
    sma54: latest.sma54,
    sma108: latest.sma108,
    signal: latest.signal,
    summary54: {
      high: high54 === -Infinity ? latest.high : round2(high54),
      low: low54 === Infinity ? latest.low : round2(low54),
      avgVolume: history54.length > 0 ? Math.round(volSum54 / history54.length) : 0,
      returnPercent,
      startClose: first54.close,
      buyDays,
      sellDays,
      waitDays,
    },
    history54,
    totalBarsFetched: totalBars,
    marketTime: regularMarketTimeMs,
    fetchedAt: Date.now(),
  };

  stockCache.set(normalized.yahoo, {
    value: payload,
    expiresAt: Date.now() + STOCK_CACHE_TTL_MS,
  });

  return payload;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({limit: '16kb'}));

// Access status check (never leaks valid codes or API keys)
app.get('/api/access/status', (req, res) => {
  res.json({unlocked: isRequestAuthenticated(req)});
});

// Verify invite / access code and issue signed HttpOnly session cookie
app.post('/api/access/verify', (req, res) => {
  if (!checkRateLimit(req)) {
    res.status(429).json({
      unlocked: false,
      error: 'Too many attempts. Please wait a few minutes and try again.',
    });
    return;
  }

  const rawCode = (req.body as {code?: unknown} | undefined)?.code;
  if (typeof rawCode !== 'string' || rawCode.trim().length === 0) {
    res.status(400).json({
      unlocked: false,
      error: 'Please enter an access code.',
    });
    return;
  }

  if (rawCode.length > 64 || !isValidAccessCode(rawCode)) {
    res.status(401).json({
      unlocked: false,
      error: 'Invalid access code. Please check your code and try again.',
    });
    return;
  }

  const token = signSessionToken();
  setAccessCookie(res, token);
  res.json({unlocked: true});
});

// Clear access session cookie
app.post('/api/access/logout', (req, res) => {
  if (!isSameOriginRequest(req)) {
    res.status(403).json({error: 'Forbidden request origin.'});
    return;
  }
  clearAccessCookie(res);
  res.json({unlocked: false});
});

// Search NSE stocks by name or ticker code
app.get('/api/search', requireAccess, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q || q.length < 1 || q.length > 60) {
    res.json({results: []});
    return;
  }

  const cacheKey = q.toUpperCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({results: cached.value});
    return;
  }

  try {
    const encoded = encodeURIComponent(q);
    const json = await fetchYahooJson([
      `https://query2.finance.yahoo.com/v1/finance/search?q=${encoded}&quotesCount=16&newsCount=0&enableFuzzyQuery=true`,
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encoded}&quotesCount=16&newsCount=0`,
    ]);

    const quotes = (Array.isArray(json.quotes) ? json.quotes : []) as Array<Record<string, unknown>>;
    const results = quotes
      .filter((item) => {
        const sym = typeof item.symbol === 'string' ? item.symbol : '';
        const exch = typeof item.exchange === 'string' ? item.exchange : '';
        const qType = typeof item.quoteType === 'string' ? item.quoteType : '';
        const isNSE = sym.endsWith('.NS') || exch === 'NSI';
        return isNSE && (qType === 'EQUITY' || qType === 'ETF' || qType === 'INDEX' || qType === '');
      })
      .slice(0, 10)
      .map((item) => {
        const yahooSymbol = String(item.symbol);
        const symbol = yahooSymbol.endsWith('.NS') ? yahooSymbol.slice(0, -3) : yahooSymbol;
        return {
          symbol,
          yahooSymbol,
          name: String(item.longname || item.shortname || symbol),
          exchange: 'NSE',
          sector: typeof item.sectorDisp === 'string' ? item.sectorDisp : undefined,
        };
      });

    searchCache.set(cacheKey, {
      value: results,
      expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    });
    res.json({results});
  } catch (err) {
    console.error('Search error:', err);
    res.status(502).json({error: 'Unable to search NSE stocks right now.', results: []});
  }
});

// Batch watchlist quotes & signals
app.get('/api/watchlist', requireAccess, async (req, res) => {
  const symbolsParam = typeof req.query.symbols === 'string' ? req.query.symbols : '';
  const requested = Array.from(
    new Set(
      symbolsParam
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0 && s.length <= 24)
    )
  ).slice(0, 15);

  if (requested.length === 0) {
    res.json({items: []});
    return;
  }

  const settled = await Promise.allSettled(
    requested.map(async (sym) => {
      const data = (await fetchStockAnalysis(sym)) as Record<string, unknown>;
      const history54 = Array.isArray(data.history54) ? (data.history54 as Array<{close: number}>) : [];
      return {
        symbol: data.symbol,
        yahooSymbol: data.yahooSymbol,
        name: data.name,
        currentPrice: data.currentPrice,
        previousClose: data.previousClose,
        change: data.change,
        changePercent: data.changePercent,
        sma27: data.sma27,
        sma54: data.sma54,
        sma108: data.sma108,
        signal: data.signal,
        marketTime: data.marketTime,
        sparkline: history54.slice(-27).map((p) => p.close),
      };
    })
  );

  const items: Array<Record<string, unknown>> = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      items.push(r.value);
    }
  }

  res.json({items});
});

// Full real-time NSE stock analysis + 54-day SMA history
app.get('/api/stock/:symbol', requireAccess, async (req, res) => {
  try {
    const data = await fetchStockAnalysis(req.params.symbol);
    res.json(data);
  } catch (err) {
    const status = (err as Error & {status?: number}).status || 502;
    const message = err instanceof Error ? err.message : 'Unable to fetch stock data.';
    res.status(status).json({error: message});
  }
});

async function startServer() {
  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          transform(code, id) {
            if (id.includes('/vite/dist/client/client.mjs') || id.endsWith('/@vite/client')) {
              return code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled */'
                )
                .replace(
                  'else throw new SendBeforeConnectError("send was called before connect");',
                  'else return;'
                )
                .replace(
                  'this.transport.send(payload).catch((err) => {\n\t\t\tthis.logger.error(err);\n\t\t});',
                  '/* HMR send disabled */'
                );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NiftyPulse server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
