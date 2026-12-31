import {Download, ArrowUpDown} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {StockAnalysis} from '../types/stock';
import {
  formatINR,
  formatIndianVolume,
  formatSignedPercent,
  getSignalMeta,
} from '../utils/format';

interface SessionsTableProps {
  stock: StockAnalysis;
}

export const SessionsTable: React.FC<SessionsTableProps> = ({stock}) => {
  const [newestFirst, setNewestFirst] = useState(true);

  const rows = useMemo(() => {
    const list = [...stock.history54];
    if (newestFirst) list.reverse();
    return list;
  }, [stock.history54, newestFirst]);

  const downloadCSV = () => {
    const headers = [
      'Date',
      'Open',
      'High',
      'Low',
      'Close',
      'Change %',
      'Volume',
      'SMA 27',
      'SMA 54',
      'SMA 108',
      'Signal',
    ];
    const csvRows = [headers.join(',')];
    for (const r of stock.history54) {
      csvRows.push(
        [
          r.date,
          r.open,
          r.high,
          r.low,
          r.close,
          r.changePercent,
          r.volume,
          r.sma27 ?? '',
          r.sma54 ?? '',
          r.sma108 ?? '',
          r.signal === 'WAIT_HOLD' ? 'WAIT/HOLD' : r.signal,
        ].join(',')
      );
    }
    const blob = new Blob([csvRows.join('\n')], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${stock.symbol}_NSE_54d_SMA.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] overflow-hidden">
      <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-[#1E2936]">
        <div>
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {stock.symbol} · Last {stock.history54.length} Sessions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily close, moving averages, and historical signal state
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNewestFirst((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 dark:border-[#24303F] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19232E] transition-colors whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{newestFirst ? 'Newest First' : 'Oldest First'}</span>
          </button>
          <button
            type="button"
            onClick={downloadCSV}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="bg-slate-50 dark:bg-[#0F1720] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#24303F]">
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-3 text-right">Close (₹)</th>
              <th className="py-3 px-3 text-right">Change</th>
              <th className="py-3 px-3 text-right text-[#16A34A] dark:text-[#4ADE80]">27 SMA</th>
              <th className="py-3 px-3 text-right text-[#EA580C] dark:text-[#FB923C]">54 SMA</th>
              <th className="py-3 px-3 text-right text-[#2563EB] dark:text-[#60A5FA]">108 SMA</th>
              <th className="py-3 px-3 text-right">Volume</th>
              <th className="py-3 px-4 text-right">Signal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#1E2936] text-xs font-mono tabular-nums">
            {rows.map((r) => {
              const meta = getSignalMeta(r.signal);
              return (
                <tr
                  key={r.date}
                  className="hover:bg-slate-50/80 dark:hover:bg-[#19232E]/70 transition-colors"
                >
                  <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100 font-sans font-medium whitespace-nowrap">
                    {r.label} <span className="text-slate-400 text-[11px] ml-1">{r.date.slice(0, 4)}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                    {formatINR(r.close, false)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-semibold ${
                      r.changePercent >= 0
                        ? 'text-[#047857] dark:text-[#34D399]'
                        : 'text-[#BE123C] dark:text-[#FB7185]'
                    }`}
                  >
                    {formatSignedPercent(r.changePercent)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                    {r.sma27 !== null ? formatINR(r.sma27, false) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                    {r.sma54 !== null ? formatINR(r.sma54, false) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                    {r.sma108 !== null ? formatINR(r.sma108, false) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                    {formatIndianVolume(r.volume)}
                  </td>
                  <td className={`py-2.5 px-4 text-right font-sans font-bold whitespace-nowrap ${meta.textClass}`}>
                    {meta.shortLabel}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
