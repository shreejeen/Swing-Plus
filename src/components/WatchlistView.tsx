import {Plus, Trash2, RefreshCw, ChevronRight, TrendingUp, TrendingDown, Minus} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {SignalType, WatchlistItemData} from '../types/stock';
import {formatINR, formatSignedPercent, getSignalMeta} from '../utils/format';

interface WatchlistViewProps {
  symbols: string[];
  items: WatchlistItemData[];
  loading: boolean;
  onRefresh: () => void;
  onSelectSymbol: (symbol: string) => void;
  onAddSymbol: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => void;
}

type SignalFilter = 'ALL' | SignalType;

const MiniSparkline: React.FC<{values: number[]; positive: boolean}> = ({values, positive}) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 68;
  const h = 24;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / range) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#059669' : '#E11D48';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  symbols,
  items,
  loading,
  onRefresh,
  onSelectSymbol,
  onAddSymbol,
  onRemoveSymbol,
}) => {
  const [newSymbol, setNewSymbol] = useState('');
  const [filter, setFilter] = useState<SignalFilter>('ALL');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSymbol.trim().toUpperCase().replace(/\.NS$/i, '');
    if (!cleaned) return;
    onAddSymbol(cleaned);
    setNewSymbol('');
  };

  const enrichedItems = useMemo(() => {
    return items.map((item) => ({
      ...item,
      activeSignal: item.signal,
    }));
  }, [items]);

  const counts = useMemo(() => {
    return {
      ALL: enrichedItems.length,
      BUY: enrichedItems.filter((i) => i.activeSignal === 'BUY').length,
      WAIT_HOLD: enrichedItems.filter((i) => i.activeSignal === 'WAIT_HOLD').length,
      SELL: enrichedItems.filter((i) => i.activeSignal === 'SELL').length,
    };
  }, [enrichedItems]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return enrichedItems;
    return enrichedItems.filter((i) => i.activeSignal === filter);
  }, [enrichedItems, filter]);

  return (
    <div className="space-y-4">
      {/* Header & Add control */}
      <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              NSE Watchlist
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saved on this device · Live signals using 27 / 54 / 108 SMA rule
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 dark:border-[#24303F] bg-slate-50 dark:bg-[#0F1720] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#19232E] disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh All</span>
          </button>
        </div>

        <form onSubmit={handleAdd} className="mt-4 flex items-center gap-2">
          <input
            type="text"
            value={newSymbol}
            onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
            placeholder="Add NSE ticker (e.g. TATAMOTORS, WIPRO)"
            aria-label="Add NSE ticker to watchlist"
            autoCapitalize="characters"
            className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1117] border border-slate-200 dark:border-[#24303F] text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={!newSymbol.trim()}
            className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </form>

        {/* Filter bar */}
        <div className="mt-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ['ALL', `All (${counts.ALL})`],
              ['BUY', `Buy (${counts.BUY})`],
              ['WAIT_HOLD', `Wait/Hold (${counts.WAIT_HOLD})`],
              ['SELL', `Sell (${counts.SELL})`],
            ] as Array<[SignalFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                filter === key
                  ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                  : 'bg-slate-100 dark:bg-[#0B1117] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#19232E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Watchlist items */}
      {symbols.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Your watchlist is empty
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add any NSE stock code above to track live prices and SMA signals in one place.
          </p>
        </div>
      ) : loading && items.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {symbols.map((sym) => (
            <div
              key={sym}
              className="h-32 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-4 animate-pulse"
            >
              <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="mt-2 h-3 w-40 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="mt-6 h-6 w-28 rounded bg-slate-200 dark:bg-slate-700" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No stocks match the selected signal filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((item) => {
            const meta = getSignalMeta(item.activeSignal);
            const isUp = item.change >= 0;
            return (
              <div
                key={item.symbol}
                className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-4 flex flex-col justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectSymbol(item.symbol)}
                    className="text-left min-w-0 flex-1 group"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-base text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {item.symbol}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.name}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveSymbol(item.symbol)}
                    aria-label={`Remove ${item.symbol} from watchlist`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectSymbol(item.symbol)}
                  className="text-left flex items-end justify-between gap-3"
                >
                  <div>
                    <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatINR(item.currentPrice)}
                    </div>
                    <div
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isUp
                          ? 'text-[#047857] dark:text-[#34D399]'
                          : 'text-[#BE123C] dark:text-[#FB7185]'
                      }`}
                    >
                      {formatSignedPercent(item.changePercent)}
                    </div>
                  </div>
                  <MiniSparkline values={item.sparkline} positive={isUp} />
                </button>

                <div className="pt-3 border-t border-slate-100 dark:border-[#1E2936] flex items-center justify-between gap-2 text-xs">
                  <div className={`inline-flex items-center gap-1 font-bold ${meta.textClass}`}>
                    {item.activeSignal === 'BUY' ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : item.activeSignal === 'SELL' ? (
                      <TrendingDown className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" />
                    )}
                    <span>{meta.shortLabel}</span>
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    27: {item.sma27 !== null ? Math.round(item.sma27) : '—'} · 54:{' '}
                    {item.sma54 !== null ? Math.round(item.sma54) : '—'} · 108:{' '}
                    {item.sma108 !== null ? Math.round(item.sma108) : '—'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
