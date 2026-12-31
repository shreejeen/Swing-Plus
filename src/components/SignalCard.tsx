import {TrendingUp, TrendingDown, Minus, Check, X as XIcon} from 'lucide-react';
import React from 'react';
import type {StockAnalysis} from '../types/stock';
import {formatINR, formatSignedPercent, getSignalMeta} from '../utils/format';

interface SignalCardProps {
  stock: StockAnalysis;
}

export const SignalCard: React.FC<SignalCardProps> = ({stock}) => {
  const signal = stock.signal;
  const meta = getSignalMeta(signal);

  const conditions = [
    {
      label: 'Price vs 27 SMA',
      left: stock.currentPrice,
      right: stock.sma27,
      bullish: stock.sma27 !== null ? stock.currentPrice > stock.sma27 : null,
      bearish: stock.sma27 !== null ? stock.currentPrice < stock.sma27 : null,
      detail:
        stock.sma27 !== null
          ? `${formatINR(stock.currentPrice)} vs ${formatINR(stock.sma27)}`
          : 'Not enough history',
    },
    {
      label: '27 SMA vs 54 SMA',
      left: stock.sma27,
      right: stock.sma54,
      bullish: stock.sma27 !== null && stock.sma54 !== null ? stock.sma27 > stock.sma54 : null,
      bearish: stock.sma27 !== null && stock.sma54 !== null ? stock.sma27 < stock.sma54 : null,
      detail:
        stock.sma27 !== null && stock.sma54 !== null
          ? `${formatINR(stock.sma27)} vs ${formatINR(stock.sma54)}`
          : 'Not enough history',
    },
    {
      label: '54 SMA vs 108 SMA',
      left: stock.sma54,
      right: stock.sma108,
      bullish: stock.sma54 !== null && stock.sma108 !== null ? stock.sma54 > stock.sma108 : null,
      bearish: stock.sma54 !== null && stock.sma108 !== null ? stock.sma54 < stock.sma108 : null,
      detail:
        stock.sma54 !== null && stock.sma108 !== null
          ? `${formatINR(stock.sma54)} vs ${formatINR(stock.sma108)}`
          : 'Requires 108 sessions',
    },
  ];

  const recent27 = stock.history54.slice(-27);
  const high27 =
    recent27.length > 0 ? Math.max(...recent27.map((p) => p.high)) : null;

  const priceChecks = [
    {
      label: 'Price vs Previous Close',
      left: stock.currentPrice,
      right: stock.previousClose,
      bullish: stock.previousClose > 0 ? stock.currentPrice > stock.previousClose : null,
      bearish: stock.previousClose > 0 ? stock.currentPrice < stock.previousClose : null,
      detail: `${formatINR(stock.currentPrice)} vs ${formatINR(stock.previousClose)}`,
      bullLabel: 'Bullish',
      bearLabel: 'Bearish',
    },
    {
      label: 'Price vs 27-Day High',
      left: stock.currentPrice,
      right: high27,
      bullish: high27 !== null ? stock.currentPrice >= high27 - 0.005 : null,
      bearish: high27 !== null ? stock.currentPrice < high27 - 0.005 : null,
      detail:
        high27 !== null
          ? `${formatINR(stock.currentPrice)} vs ${formatINR(high27)}`
          : 'Not enough history',
      bullLabel: 'At High',
      bearLabel: 'Below High',
    },
  ];

  const totalDays = stock.history54.length || 1;
  let buyDays = 0;
  let sellDays = 0;
  let waitDays = 0;
  for (const pt of stock.history54) {
    if (pt.signal === 'BUY') buyDays++;
    else if (pt.signal === 'SELL') sellDays++;
    else waitDays++;
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-5 flex flex-col gap-5">
      {/* Verdict header */}
      <div className={`rounded-xl p-4 border ${meta.softBgClass} ${meta.borderClass}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Technical Signal
            </div>
            <div className={`mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight ${meta.textClass}`}>
              {meta.label}
            </div>
          </div>
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${meta.solidBgClass}`}>
            {signal === 'BUY' ? (
              <TrendingUp className="w-6 h-6" />
            ) : signal === 'SELL' ? (
              <TrendingDown className="w-6 h-6" />
            ) : (
              <Minus className="w-6 h-6" />
            )}
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {meta.description}
        </p>
      </div>

      {/* SMA Rules & Price Comparisons */}
      <div>
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
          Moving Average Rules
        </div>

        {/* 3 Condition Checklist */}
        <ul className="divide-y divide-slate-100 dark:divide-[#1E2936]">
          {conditions.map((c) => {
            const diffPct =
              c.left !== null && c.right !== null && c.right > 0
                ? ((c.left - c.right) / c.right) * 100
                : null;
            const stateLabel =
              c.bullish === null ? 'Pending' : c.bullish ? 'Bullish' : 'Bearish';
            const stateColor =
              c.bullish === null
                ? 'text-slate-400'
                : c.bullish
                  ? 'text-[#047857] dark:text-[#34D399]'
                  : 'text-[#BE123C] dark:text-[#FB7185]';

            return (
              <li key={c.label} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {c.label}
                  </div>
                  <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {c.detail}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`inline-flex items-center gap-1 text-xs font-semibold ${stateColor}`}>
                    {c.bullish === true && <Check className="w-3.5 h-3.5" />}
                    {c.bullish === false && <XIcon className="w-3.5 h-3.5" />}
                    <span>{stateLabel}</span>
                  </div>
                  {diffPct !== null && (
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatSignedPercent(diffPct)}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E2936]">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Price Comparisons
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-[#1E2936]">
            {priceChecks.map((c) => {
              const diffPct =
                c.right !== null && c.right > 0
                  ? ((c.left - c.right) / c.right) * 100
                  : null;
              const isFlat = c.bullish === false && c.bearish === false;
              const stateLabel =
                c.bullish === null
                  ? 'Pending'
                  : isFlat
                    ? 'Flat'
                    : c.bullish
                      ? c.bullLabel
                      : c.bearLabel;
              const stateColor =
                c.bullish === null || isFlat
                  ? 'text-slate-500 dark:text-slate-400'
                  : c.bullish
                    ? 'text-[#047857] dark:text-[#34D399]'
                    : 'text-[#BE123C] dark:text-[#FB7185]';

              return (
                <li key={c.label} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {c.label}
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {c.detail}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`inline-flex items-center gap-1 text-xs font-semibold ${stateColor}`}>
                      {c.bullish === true && <Check className="w-3.5 h-3.5" />}
                      {c.bearish === true && <XIcon className="w-3.5 h-3.5" />}
                      <span>{stateLabel}</span>
                    </div>
                    {diffPct !== null && (
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatSignedPercent(diffPct)}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* 54-Day Signal Distribution */}
      <div className="pt-3 border-t border-slate-100 dark:border-[#1E2936]">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            54-Day Signal Mix
          </span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {totalDays} sessions
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#0B1117]">
          {buyDays > 0 && (
            <div
              style={{width: `${(buyDays / totalDays) * 100}%`}}
              className="bg-[#059669] dark:bg-[#10B981]"
              title={`Buy: ${buyDays} days`}
            />
          )}
          {waitDays > 0 && (
            <div
              style={{width: `${(waitDays / totalDays) * 100}%`}}
              className="bg-[#D97706] dark:bg-[#F59E0B]"
              title={`Wait/Hold: ${waitDays} days`}
            />
          )}
          {sellDays > 0 && (
            <div
              style={{width: `${(sellDays / totalDays) * 100}%`}}
              className="bg-[#E11D48] dark:bg-[#F43F5E]"
              title={`Sell: ${sellDays} days`}
            />
          )}
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="text-[#047857] dark:text-[#34D399]">Buy: {buyDays}d</span>
          <span className="text-[#B45309] dark:text-[#FBBF24]">Wait: {waitDays}d</span>
          <span className="text-[#BE123C] dark:text-[#FB7185]">Sell: {sellDays}d</span>
        </div>
      </div>

      {/* Key Range Summary */}
      <div className="pt-3 border-t border-slate-100 dark:border-[#1E2936] grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
        <div>
          <div className="text-slate-500 dark:text-slate-400">54-Day High</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(stock.summary54.high)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">54-Day Low</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(stock.summary54.low)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">52-Week High</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(stock.fiftyTwoWeekHigh)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">52-Week Low</div>
          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(stock.fiftyTwoWeekLow)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">54-Day Return</div>
          <div
            className={`font-mono font-semibold tabular-nums ${
              stock.summary54.returnPercent >= 0
                ? 'text-[#047857] dark:text-[#34D399]'
                : 'text-[#BE123C] dark:text-[#FB7185]'
            }`}
          >
            {formatSignedPercent(stock.summary54.returnPercent)}
          </div>
        </div>
      </div>

      {stock.totalBarsFetched < 108 && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl px-3 py-2 border border-amber-200 dark:border-amber-900/60">
          Only {stock.totalBarsFetched} trading days are available for this stock. The 108 SMA requires at least 108 sessions.
        </p>
      )}
    </div>
  );
};
