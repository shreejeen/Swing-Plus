import {Search, X, ArrowRight, Loader2} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import type {SearchResult} from '../types/stock';
import {POPULAR_NSE_STOCKS} from '../utils/format';

interface StockSearchProps {
  currentSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  isLoading: boolean;
}

export const StockSearch: React.FC<StockSearchProps> = ({
  currentSymbol,
  onSelectSymbol,
  isLoading,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (!res.ok) throw new Error('Search failed');
        const data = (await res.json()) as {results?: SearchResult[]};
        setResults(Array.isArray(data.results) ? data.results : []);
        setActiveIndex(-1);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const submitSymbol = (symbol: string) => {
    const clean = symbol.trim().toUpperCase().replace(/\.NS$/i, '');
    if (!clean) return;
    onSelectSymbol(clean);
    setQuery('');
    setResults([]);
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && results[activeIndex]) {
      submitSymbol(results[activeIndex].symbol);
      return;
    }
    if (query.trim()) {
      submitSymbol(query);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className="space-y-3" ref={containerRef}>
      <form onSubmit={handleFormSubmit} className="relative">
        <div className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] px-3.5 h-13 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-600/15 transition-colors">
          <Search className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search NSE stock name or code (e.g. RELIANCE, TCS)"
            aria-label="Search NSE stock name or code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="w-full min-w-0 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={!query.trim() || isLoading}
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading || searching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>Analyze</span>
                <ArrowRight className="w-3.5 h-3.5 hidden sm:block" />
              </>
            )}
          </button>
        </div>

        {/* Autocomplete dropdown */}
        {isOpen && query.trim().length >= 2 && (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] shadow-lg overflow-hidden"
          >
            {searching && results.length === 0 ? (
              <div className="px-4 py-4 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Searching NSE equities...</span>
              </div>
            ) : results.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-[#1E2936] max-h-72 overflow-y-auto">
                {results.map((item, idx) => (
                  <li key={item.yahooSymbol}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={idx === activeIndex}
                      onClick={() => submitSymbol(item.symbol)}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors min-h-[52px] ${
                        idx === activeIndex
                          ? 'bg-slate-100 dark:bg-[#1B2633]'
                          : 'hover:bg-slate-50 dark:hover:bg-[#19232E]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {item.symbol}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.name}
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                        {item.sector ? `${item.sector} · NSE` : 'NSE'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-3.5 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                <span>No autocomplete match for &ldquo;{query.trim().toUpperCase()}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => submitSymbol(query)}
                  className="text-blue-600 dark:text-blue-400 font-medium whitespace-nowrap hover:underline"
                >
                  Load {query.trim().toUpperCase()}.NS
                </button>
              </div>
            )}
          </div>
        )}
      </form>

      {/* Horizontal quick-select stock buttons */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pr-1">
          Popular:
        </span>
        {POPULAR_NSE_STOCKS.map((stock) => {
          const isActive = currentSymbol === stock.symbol;
          return (
            <button
              key={stock.symbol}
              type="button"
              onClick={() => submitSymbol(stock.symbol)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-mono font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                  : 'bg-white dark:bg-[#131B24] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#24303F] hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              {stock.symbol}
            </button>
          );
        })}
      </div>
    </div>
  );
};
