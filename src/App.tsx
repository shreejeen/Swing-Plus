/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Activity,
  Bookmark,
  LineChart,
  Lock,
  Moon,
  RefreshCw,
  Sun,
  Table2,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SessionsTable} from './components/SessionsTable';
import {SignalCard} from './components/SignalCard';
import {StockChart54} from './components/StockChart54';
import {StockSearch} from './components/StockSearch';
import {WatchlistView} from './components/WatchlistView';
import {WelcomeScreen} from './components/WelcomeScreen';
import {useOnlineStatus} from './hooks/usePWAInstall';
import type {StockAnalysis, WatchlistItemData} from './types/stock';
import {
  DEFAULT_WATCHLIST,
  formatINR,
  formatISTClock,
  formatISTTime,
  formatIndianVolume,
  formatSignedINR,
  formatSignedPercent,
  getSignalMeta,
} from './utils/format';

type AppTab = 'analyze' | 'watchlist' | 'sessions';

const STORAGE_WATCHLIST_KEY = 'niftypulse_watchlist_v1';
const STORAGE_SYMBOL_KEY = 'niftypulse_last_symbol_v1';
const STORAGE_THEME_KEY = 'niftypulse_theme_v1';

function loadInitialWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_WATCHLIST_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_WATCHLIST;
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [tab, setTab] = useState<AppTab>('analyze');
  const [symbol, setSymbol] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SYMBOL_KEY) || 'RELIANCE';
    } catch {
      return 'RELIANCE';
    }
  });
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [unlocked, setUnlocked] = useState<boolean>(false);

  const [stock, setStock] = useState<StockAnalysis | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const [watchlist, setWatchlist] = useState<string[]>(loadInitialWatchlist);
  const [watchlistData, setWatchlistData] = useState<WatchlistItemData[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState<boolean>(false);

  // Apply dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B1117' : '#0F172A');
    }
  }, [isDark]);

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SYMBOL_KEY, symbol);
    } catch {
      // ignore
    }
  }, [symbol]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  // Check server-side access session on initial load
  useEffect(() => {
    let cancelled = false;
    fetch('/api/access/status', {credentials: 'same-origin'})
      .then((res) => (res.ok ? res.json() : {unlocked: false}))
      .then((data: {unlocked?: boolean}) => {
        if (!cancelled) {
          setUnlocked(Boolean(data.unlocked));
          setAuthChecked(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUnlocked(false);
          setAuthChecked(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLock = useCallback(async () => {
    try {
      await fetch('/api/access/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'X-Requested-With': 'XMLHttpRequest'},
      });
    } catch {
      // still lock locally
    }
    setUnlocked(false);
    setStock(null);
    setWatchlistData([]);
    setError(null);
  }, []);

  const fetchStock = useCallback(async (targetSymbol: string, silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }

    try {
      const res = await fetch(`/api/stock/${encodeURIComponent(targetSymbol)}`, {
        credentials: 'same-origin',
      });
      if (res.status === 401) {
        setUnlocked(false);
        setStock(null);
        setError(null);
        return;
      }
      const payload = (await res.json()) as StockAnalysis & {error?: string};
      if (!res.ok) {
        throw new Error(payload.error || 'Could not load stock data.');
      }
      setStock(payload);
      setError(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to fetch market data right now.';
      if (!silent) {
        setError(message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchWatchlist = useCallback(async (symbolsToFetch: string[]) => {
    if (symbolsToFetch.length === 0) {
      setWatchlistData([]);
      return;
    }
    setWatchlistLoading(true);
    try {
      const res = await fetch(
        `/api/watchlist?symbols=${encodeURIComponent(symbolsToFetch.join(','))}`,
        {credentials: 'same-origin'}
      );
      if (res.status === 401) {
        setUnlocked(false);
        setWatchlistData([]);
        return;
      }
      if (!res.ok) throw new Error('Watchlist fetch failed');
      const data = (await res.json()) as {items?: WatchlistItemData[]};
      setWatchlistData(Array.isArray(data.items) ? data.items : []);
    } catch {
      // keep existing items on transient failure
    } finally {
      setWatchlistLoading(false);
    }
  }, []);

  // Load selected stock when unlocked and symbol changes
  useEffect(() => {
    if (!unlocked) return;
    void fetchStock(symbol, false);
  }, [unlocked, symbol, fetchStock]);

  // Real-time auto-refresh every 30s when enabled, unlocked & online
  useEffect(() => {
    if (!unlocked || !autoRefresh || !isOnline || tab !== 'analyze') return;
    const id = window.setInterval(() => {
      void fetchStock(symbol, true);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [unlocked, autoRefresh, isOnline, tab, symbol, fetchStock]);

  // Load watchlist whenever unlocked and user switches to Watchlist tab or watchlist changes while active
  useEffect(() => {
    if (!unlocked) return;
    if (tab === 'watchlist') {
      void fetchWatchlist(watchlist);
    }
  }, [unlocked, tab, watchlist, fetchWatchlist]);

  const handleSelectSymbol = (next: string) => {
    const clean = next.trim().toUpperCase().replace(/\.NS$/i, '');
    if (!clean) return;
    setSymbol(clean);
    setTab('analyze');
  };

  const toggleBookmark = (sym: string) => {
    setWatchlist((prev) =>
      prev.includes(sym) ? prev.filter((item) => item !== sym) : [sym, ...prev]
    );
  };

  const addWatchlistSymbol = (sym: string) => {
    const clean = sym.trim().toUpperCase().replace(/\.NS$/i, '');
    if (!clean) return;
    setWatchlist((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
  };

  const removeWatchlistSymbol = (sym: string) => {
    setWatchlist((prev) => prev.filter((item) => item !== sym));
    setWatchlistData((prev) => prev.filter((item) => item.symbol !== sym));
  };

  const isSaved = stock ? watchlist.includes(stock.symbol) : watchlist.includes(symbol);
  const activeSignal = stock ? stock.signal : 'WAIT_HOLD';
  const signalMeta = getSignalMeta(activeSignal);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F6F8] dark:bg-[#0B1117] text-[#0F172A] dark:text-[#F1F5F9]">
        <header className="bg-white/95 dark:bg-[#0F1720]/95 border-b border-slate-200 dark:border-[#1E2936] pt-safe">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center">
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              NiftyPulse
            </span>
          </div>
        </header>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <WelcomeScreen
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onUnlocked={() => setUnlocked(true)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] dark:bg-[#0B1117] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Compact Sticky Top App Bar (56px mobile height, 3-zone desktop contract) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F1720]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E2936] pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setTab('analyze')}
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            NiftyPulse
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ['analyze', 'Analyze'],
                ['watchlist', `Watchlist (${watchlist.length})`],
                ['sessions', '54-Day History'],
              ] as Array<[AppTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  tab === key
                    ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() =>
                tab === 'watchlist' ? void fetchWatchlist(watchlist) : void fetchStock(symbol, true)
              }
              aria-label="Refresh stock data"
              title="Refresh stock data"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19232E] transition-colors"
            >
              <RefreshCw
                className={`w-[18px] h-[18px] ${refreshing || watchlistLoading ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19232E] transition-colors"
            >
              {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={() => void handleLock()}
              aria-label="Lock screener"
              title="Lock screener"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19232E] transition-colors"
            >
              <Lock className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-10 space-y-5">
        {tab === 'analyze' && (
          <>
            <StockSearch
              currentSymbol={symbol}
              onSelectSymbol={handleSelectSymbol}
              isLoading={loading}
            />

            {loading && !stock ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
                <div className="lg:col-span-8 space-y-4">
                  <div className="h-36 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F]" />
                  <div className="h-96 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F]" />
                </div>
                <div className="lg:col-span-4 h-[520px] rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F]" />
              </div>
            ) : error ? (
              <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-rose-200 dark:border-rose-900/60 p-6 sm:p-8 text-center max-w-lg mx-auto my-8">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Could not load {symbol}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{error}</p>
                <div className="mt-5 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void fetchStock(symbol, false)}
                    className="h-11 px-5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                  >
                    Try Again
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSymbol('RELIANCE')}
                    className="h-11 px-4 rounded-xl border border-slate-200 dark:border-[#24303F] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19232E]"
                  >
                    Load RELIANCE
                  </button>
                </div>
              </div>
            ) : stock ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Primary Left Column (Quote + Indicators + 54-Day Chart) */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Stock Quote Hero Card */}
                  <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white font-mono">
                            {stock.symbol}
                          </h1>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {stock.exchange} · {stock.currency}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 truncate">
                          {stock.name}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Quick inline signal readout on mobile */}
                        <span
                          className={`lg:hidden text-xs font-display font-extrabold whitespace-nowrap ${signalMeta.textClass}`}
                        >
                          {signalMeta.shortLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(stock.symbol)}
                          aria-label={isSaved ? 'Remove from watchlist' : 'Save to watchlist'}
                          className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                            isSaved
                              ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                              : 'bg-slate-50 dark:bg-[#0F1720] border-slate-200 dark:border-[#24303F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#19232E]'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                          <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Watchlist'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Current Price & Change */}
                    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-mono text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">
                          {formatINR(stock.currentPrice)}
                        </span>
                        <span
                          className={`font-mono text-sm sm:text-base font-semibold tabular-nums ${
                            stock.change >= 0
                              ? 'text-[#047857] dark:text-[#34D399]'
                              : 'text-[#BE123C] dark:text-[#FB7185]'
                          }`}
                        >
                          {formatSignedINR(stock.change)} ({formatSignedPercent(stock.changePercent)})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>As of {formatISTTime(stock.marketTime)} IST</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => setAutoRefresh((v) => !v)}
                          className={`font-medium transition-colors ${
                            autoRefresh
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Auto-refresh {autoRefresh ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>

                    {/* Key Requested Metrics Grid: Prev Close, 27/54/108 SMA, Day H/L, Volume, 52W High, 52W Low */}
                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-[#1E2936] grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3.5">
                      <MetricCell
                        label="Prev Close"
                        value={formatINR(stock.previousClose)}
                      />
                      <MetricCell
                        label="27 SMA"
                        value={formatINR(stock.sma27)}
                        accentClass="text-[#16A34A] dark:text-[#4ADE80]"
                        sub={
                          stock.sma27 !== null
                            ? formatSignedPercent(
                                ((stock.currentPrice - stock.sma27) / stock.sma27) * 100
                              )
                            : undefined
                        }
                      />
                      <MetricCell
                        label="54 SMA"
                        value={formatINR(stock.sma54)}
                        accentClass="text-[#EA580C] dark:text-[#FB923C]"
                        sub={
                          stock.sma54 !== null
                            ? formatSignedPercent(
                                ((stock.currentPrice - stock.sma54) / stock.sma54) * 100
                              )
                            : undefined
                        }
                      />
                      <MetricCell
                        label="108 SMA"
                        value={formatINR(stock.sma108)}
                        accentClass="text-[#2563EB] dark:text-[#60A5FA]"
                        sub={
                          stock.sma108 !== null
                            ? formatSignedPercent(
                                ((stock.currentPrice - stock.sma108) / stock.sma108) * 100
                              )
                            : undefined
                        }
                      />
                      <MetricCell
                        label="52-Week High"
                        value={formatINR(stock.fiftyTwoWeekHigh)}
                        sub={
                          stock.fiftyTwoWeekHigh !== null && stock.fiftyTwoWeekHigh > 0
                            ? `${formatSignedPercent(
                                ((stock.currentPrice - stock.fiftyTwoWeekHigh) /
                                  stock.fiftyTwoWeekHigh) *
                                  100
                              )} from high`
                            : undefined
                        }
                      />
                      <MetricCell
                        label="52-Week Low"
                        value={formatINR(stock.fiftyTwoWeekLow)}
                        sub={
                          stock.fiftyTwoWeekLow !== null && stock.fiftyTwoWeekLow > 0
                            ? `${formatSignedPercent(
                                ((stock.currentPrice - stock.fiftyTwoWeekLow) /
                                  stock.fiftyTwoWeekLow) *
                                  100
                              )} from low`
                            : undefined
                        }
                      />
                      <MetricCell
                        label="Day H / L"
                        value={
                          stock.dayHigh !== null && stock.dayLow !== null
                            ? `${formatINR(stock.dayHigh, false)} / ${formatINR(stock.dayLow, false)}`
                            : '—'
                        }
                      />
                      <MetricCell
                        label="Volume"
                        value={formatIndianVolume(stock.volume)}
                        sub={
                          stock.summary54.avgVolume > 0
                            ? `Avg ${formatIndianVolume(stock.summary54.avgVolume)}`
                            : undefined
                        }
                      />
                    </div>

                    {/* Visual 52-Week Range Position Bar */}
                    {stock.fiftyTwoWeekLow !== null &&
                      stock.fiftyTwoWeekHigh !== null &&
                      stock.fiftyTwoWeekHigh > stock.fiftyTwoWeekLow && (
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E2936]">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                            <span className="font-mono tabular-nums">
                              52W Low {formatINR(stock.fiftyTwoWeekLow)}
                            </span>
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              52-Week Position
                            </span>
                            <span className="font-mono tabular-nums">
                              52W High {formatINR(stock.fiftyTwoWeekHigh)}
                            </span>
                          </div>
                          <div className="relative h-2 rounded-full bg-slate-100 dark:bg-[#0B1117] overflow-hidden">
                            <div
                              className="absolute inset-y-0 left-0 rounded-full bg-slate-900 dark:bg-blue-500"
                              style={{
                                width: `${Math.max(
                                  2,
                                  Math.min(
                                    100,
                                    ((stock.currentPrice - stock.fiftyTwoWeekLow) /
                                      (stock.fiftyTwoWeekHigh - stock.fiftyTwoWeekLow)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                  </section>

                  {/* Mobile Signal Card positioned directly above chart for fast scanning */}
                  <div className="lg:hidden">
                    <SignalCard stock={stock} />
                  </div>

                  {/* Interactive 54-Day SMA Chart */}
                  <StockChart54
                    history={stock.history54}
                    currentPrice={stock.currentPrice}
                    isDark={isDark}
                  />
                </div>

                {/* Desktop Right Column: Signal Verdict + Rule Checklist */}
                <aside className="hidden lg:block lg:col-span-4 space-y-4">
                  <SignalCard stock={stock} />

                  <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-4 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        Last Synced
                      </div>
                      <div className="font-mono tabular-nums mt-0.5">
                        {formatISTClock(stock.fetchedAt)} IST
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('sessions')}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#24303F] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19232E] transition-colors whitespace-nowrap"
                    >
                      View 54-Day Table
                    </button>
                  </div>
                </aside>
              </div>
            ) : null}
          </>
        )}

        {tab === 'watchlist' && (
          <WatchlistView
            symbols={watchlist}
            items={watchlistData}
            loading={watchlistLoading}
            onRefresh={() => void fetchWatchlist(watchlist)}
            onSelectSymbol={handleSelectSymbol}
            onAddSymbol={addWatchlistSymbol}
            onRemoveSymbol={removeWatchlistSymbol}
          />
        )}

        {tab === 'sessions' && (
          <>
            {stock ? (
              <SessionsTable stock={stock} />
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Search and analyze a stock first to inspect its 54-day session table.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('analyze')}
                  className="mt-4 h-10 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold"
                >
                  Go to Analyze
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Subtle footer on desktop */}
      <footer className="hidden lg:block border-t border-slate-200 dark:border-[#1E2936] py-4">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>NiftyPulse · NSE Technical Analysis</span>
          <span>For informational and educational analysis only. Not investment advice.</span>
        </div>
      </footer>

      {/* Android-style Mobile Bottom Tab Bar (60px height) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F1720]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E2936] pb-safe"
      >
        <div className="grid grid-cols-3 h-[60px]">
          <BottomTabButton
            active={tab === 'analyze'}
            label="Analyze"
            icon={<LineChart className="w-5 h-5" />}
            onClick={() => setTab('analyze')}
          />
          <BottomTabButton
            active={tab === 'watchlist'}
            label="Watchlist"
            icon={<Activity className="w-5 h-5" />}
            onClick={() => setTab('watchlist')}
          />
          <BottomTabButton
            active={tab === 'sessions'}
            label="54 Days"
            icon={<Table2 className="w-5 h-5" />}
            onClick={() => setTab('sessions')}
          />
        </div>
      </nav>

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Offline mode — showing last cached NSE data.</span>
        </div>
      )}
    </div>
  );
}

interface MetricCellProps {
  label: string;
  value: string;
  accentClass?: string;
  sub?: string;
}

const MetricCell: React.FC<MetricCellProps> = ({label, value, accentClass, sub}) => (
  <div className="min-w-0">
    <div className={`text-[11px] font-semibold ${accentClass || 'text-slate-500 dark:text-slate-400'}`}>
      {label}
    </div>
    <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100 truncate">
      {value}
    </div>
    {sub && (
      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
        {sub}
      </div>
    )}
  </div>
);

interface BottomTabButtonProps {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}

const BottomTabButton: React.FC<BottomTabButtonProps> = ({active, label, icon, onClick}) => (
  <button
    type="button"
    onClick={onClick}
    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
      active
        ? 'text-blue-600 dark:text-blue-400'
        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
    }`}
  >
    {icon}
    <span className="text-[11px] font-semibold tracking-tight leading-none">{label}</span>
  </button>
);
