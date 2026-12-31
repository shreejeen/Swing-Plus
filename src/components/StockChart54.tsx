import React, {useEffect, useMemo, useRef, useState} from 'react';
import type {HistoryPoint} from '../types/stock';
import {formatINR, formatIndianVolume, formatSignedPercent, getSignalMeta} from '../utils/format';

interface StockChart54Props {
  history: HistoryPoint[];
  currentPrice: number;
  isDark: boolean;
}

type ChartMode = 'line' | 'candle';

export const StockChart54: React.FC<StockChart54Props> = ({
  history,
  currentPrice,
  isDark,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(640);
  const [chartMode, setChartMode] = useState<ChartMode>('line');
  const [showSma27, setShowSma27] = useState(true);
  const [showSma54, setShowSma54] = useState(true);
  const [showSma108, setShowSma108] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setChartWidth(Math.max(300, Math.round(entry.contentRect.width)));
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const height = chartWidth < 480 ? 300 : 370;
  const padLeft = 10;
  const padRight = chartWidth < 480 ? 60 : 68;
  const padTop = 18;
  const padBottom = 28;
  const plotW = Math.max(100, chartWidth - padLeft - padRight);
  const volHeight = showVolume ? (chartWidth < 480 ? 44 : 56) : 0;
  const pricePlotH = Math.max(140, height - padTop - padBottom - (showVolume ? volHeight + 12 : 0));

  const {minVal, maxVal, maxVol, yTicks, xTickIndices} = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    let mVol = 0;

    for (const p of history) {
      if (chartMode === 'candle') {
        if (p.low < min) min = p.low;
        if (p.high > max) max = p.high;
      } else {
        if (p.close < min) min = p.close;
        if (p.close > max) max = p.close;
      }
      if (showSma27 && p.sma27 !== null) {
        min = Math.min(min, p.sma27);
        max = Math.max(max, p.sma27);
      }
      if (showSma54 && p.sma54 !== null) {
        min = Math.min(min, p.sma54);
        max = Math.max(max, p.sma54);
      }
      if (showSma108 && p.sma108 !== null) {
        min = Math.min(min, p.sma108);
        max = Math.max(max, p.sma108);
      }
      if (p.volume > mVol) mVol = p.volume;
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0;
      max = 100;
    }
    const range = Math.max(max - min, min * 0.01 || 1);
    const paddedMin = min - range * 0.06;
    const paddedMax = max + range * 0.06;

    const tickCount = 5;
    const ticks: number[] = [];
    for (let i = 0; i < tickCount; i++) {
      ticks.push(paddedMin + ((paddedMax - paddedMin) * i) / (tickCount - 1));
    }

    const len = history.length;
    const step = chartWidth < 480 ? Math.max(1, Math.floor((len - 1) / 3)) : Math.max(1, Math.floor((len - 1) / 5));
    const xIdx: number[] = [];
    for (let i = 0; i < len; i += step) {
      xIdx.push(i);
    }
    if (len > 1 && xIdx[xIdx.length - 1] !== len - 1) {
      if (len - 1 - xIdx[xIdx.length - 1] < step * 0.45) {
        xIdx[xIdx.length - 1] = len - 1;
      } else {
        xIdx.push(len - 1);
      }
    }

    return {
      minVal: paddedMin,
      maxVal: paddedMax,
      maxVol: mVol || 1,
      yTicks: ticks,
      xTickIndices: xIdx,
    };
  }, [history, chartMode, showSma27, showSma54, showSma108, chartWidth]);

  if (history.length === 0) {
    return null;
  }

  const getX = (index: number) => {
    if (history.length <= 1) return padLeft + plotW / 2;
    return padLeft + (index / (history.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    const ratio = (val - minVal) / (maxVal - minVal || 1);
    return padTop + (1 - ratio) * pricePlotH;
  };

  const buildPath = (accessor: (p: HistoryPoint) => number | null) => {
    let d = '';
    let started = false;
    for (let i = 0; i < history.length; i++) {
      const v = accessor(history[i]);
      if (v === null || !Number.isFinite(v)) {
        started = false;
        continue;
      }
      const x = getX(i).toFixed(1);
      const y = getY(v).toFixed(1);
      if (!started) {
        d += `M${x},${y}`;
        started = true;
      } else {
        d += `L${x},${y}`;
      }
    }
    return d;
  };

  const priceLinePath = buildPath((p) => p.close);
  const areaPath =
    history.length > 1
      ? `${priceLinePath}L${getX(history.length - 1).toFixed(1)},${(padTop + pricePlotH).toFixed(1)}L${getX(0).toFixed(1)},${(padTop + pricePlotH).toFixed(1)}Z`
      : '';

  const sma27Path = buildPath((p) => p.sma27);
  const sma54Path = buildPath((p) => p.sma54);
  const sma108Path = buildPath((p) => p.sma108);

  const periodReturn = history[history.length - 1].close >= history[0].close;
  const priceStroke = isDark
    ? periodReturn
      ? '#34D399'
      : '#FB7185'
    : periodReturn
      ? '#047857'
      : '#BE123C';

  const candleWidth = Math.max(2.5, Math.min(9, (plotW / history.length) * 0.64));
  const volTop = padTop + pricePlotH + 12;

  const activePoint = hoverIndex !== null ? history[hoverIndex] : history[history.length - 1];
  const activeSignalMeta = getSignalMeta(activePoint.signal);

  const handlePointerUpdate = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || history.length <= 1) return;
    const rect = svg.getBoundingClientRect();
    const relX = clientX - rect.left - padLeft;
    const ratio = Math.max(0, Math.min(1, relX / plotW));
    const idx = Math.round(ratio * (history.length - 1));
    setHoverIndex(idx);
  };

  const liveY = getY(currentPrice);
  const clampedLiveY = Math.max(padTop + 10, Math.min(padTop + pricePlotH - 10, liveY));

  const gridColor = isDark ? '#1E2936' : '#E8EDF2';
  const axisTextColor = isDark ? '#7C8BA1' : '#64748B';
  const sma27Color = isDark ? '#4ADE80' : '#16A34A';
  const sma54Color = isDark ? '#FB923C' : '#EA580C';
  const sma108Color = isDark ? '#60A5FA' : '#2563EB';

  return (
    <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-4 sm:p-5">
      {/* Header row with title and chart controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            Last {history.length} Trading Days
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Touch or hover chart to inspect daily price and moving averages
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1117]">
          <button
            type="button"
            onClick={() => setChartMode('line')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              chartMode === 'line'
                ? 'bg-white dark:bg-[#1D2835] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Area
          </button>
          <button
            type="button"
            onClick={() => setChartMode('candle')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              chartMode === 'candle'
                ? 'bg-white dark:bg-[#1D2835] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Candles
          </button>
          <button
            type="button"
            onClick={() => setShowVolume((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              showVolume
                ? 'bg-white dark:bg-[#1D2835] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Vol
          </button>
        </div>
      </div>

      {/* Interactive readout strip (updates on touch/hover, defaults to latest session) */}
      <div className="mb-3 pb-3 border-b border-slate-100 dark:border-[#1E2936] flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 text-xs">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono tabular-nums">
          <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
            {hoverIndex !== null ? activePoint.date : 'Latest Session'}
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            O <strong className="text-slate-800 dark:text-slate-200">{formatINR(activePoint.open, false)}</strong>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            H <strong className="text-slate-800 dark:text-slate-200">{formatINR(activePoint.high, false)}</strong>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            L <strong className="text-slate-800 dark:text-slate-200">{formatINR(activePoint.low, false)}</strong>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            C <strong className="text-slate-900 dark:text-white">{formatINR(activePoint.close, false)}</strong>
          </span>
          <span
            className={
              activePoint.changePercent >= 0
                ? 'text-[#047857] dark:text-[#34D399] font-semibold'
                : 'text-[#BE123C] dark:text-[#FB7185] font-semibold'
            }
          >
            {formatSignedPercent(activePoint.changePercent)}
          </span>
          {showVolume && (
            <span className="text-slate-500 dark:text-slate-400">
              Vol <strong className="text-slate-700 dark:text-slate-300">{formatIndianVolume(activePoint.volume)}</strong>
            </span>
          )}
        </div>
        <span className={`font-semibold whitespace-nowrap ${activeSignalMeta.textClass}`}>
          {activeSignalMeta.shortLabel}
        </span>
      </div>

      {/* SVG chart canvas */}
      <div ref={containerRef} className="w-full select-none touch-pan-y">
        <svg
          ref={svgRef}
          width={chartWidth}
          height={height}
          viewBox={`0 0 ${chartWidth} ${height}`}
          className="block w-full overflow-visible cursor-crosshair"
          onPointerMove={(e) => handlePointerUpdate(e.clientX)}
          onPointerDown={(e) => handlePointerUpdate(e.clientX)}
          onPointerLeave={() => setHoverIndex(null)}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointerUpdate(e.touches[0].clientX);
          }}
          onTouchEnd={() => setHoverIndex(null)}
          role="img"
          aria-label={`54-day stock price chart with 27, 54, and 108 SMA plotted`}
        >
          <defs>
            <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={priceStroke} stopOpacity={isDark ? 0.22 : 0.16} />
              <stop offset="100%" stopColor={priceStroke} stopOpacity={0.0} />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines & right Y-axis labels */}
          {yTicks.map((tick, idx) => {
            const y = getY(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke={gridColor}
                  strokeWidth={1}
                />
                <text
                  x={padLeft + plotW + 8}
                  y={y + 4}
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fill={axisTextColor}
                >
                  {tick >= 10000 ? Math.round(tick).toLocaleString('en-IN') : tick.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Volume histogram */}
          {showVolume &&
            history.map((p, i) => {
              const barH = Math.max(2, (p.volume / maxVol) * volHeight);
              const x = getX(i) - candleWidth / 2;
              const y = volTop + volHeight - barH;
              const isUp = p.close >= p.open;
              return (
                <rect
                  key={`vol-${p.date}`}
                  x={x}
                  y={y}
                  width={candleWidth}
                  height={barH}
                  rx={1}
                  fill={isUp ? (isDark ? '#10B981' : '#059669') : isDark ? '#F43F5E' : '#E11D48'}
                  fillOpacity={hoverIndex === i ? 0.65 : 0.22}
                />
              );
            })}

          {/* Area or Candlestick series */}
          {chartMode === 'line' ? (
            <>
              {areaPath && <path d={areaPath} fill="url(#priceAreaGrad)" />}
              <path
                d={priceLinePath}
                fill="none"
                stroke={priceStroke}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          ) : (
            history.map((p, i) => {
              const cx = getX(i);
              const isUp = p.close >= p.open;
              const color = isUp
                ? isDark
                  ? '#34D399'
                  : '#059669'
                : isDark
                  ? '#FB7185'
                  : '#DC2626';
              const yHigh = getY(p.high);
              const yLow = getY(p.low);
              const yOpen = getY(p.open);
              const yClose = getY(p.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
              return (
                <g key={p.date}>
                  <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={color} strokeWidth={1.2} />
                  <rect
                    x={cx - candleWidth / 2}
                    y={bodyTop}
                    width={candleWidth}
                    height={bodyH}
                    rx={1}
                    fill={color}
                  />
                </g>
              );
            })
          )}

          {/* SMA overlays */}
          {showSma108 && sma108Path && (
            <path
              d={sma108Path}
              fill="none"
              stroke={sma108Color}
              strokeWidth={1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {showSma54 && sma54Path && (
            <path
              d={sma54Path}
              fill="none"
              stroke={sma54Color}
              strokeWidth={1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {showSma27 && sma27Path && (
            <path
              d={sma27Path}
              fill="none"
              stroke={sma27Color}
              strokeWidth={1.9}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Current live price dashed line & Y-axis pill */}
          <line
            x1={padLeft}
            y1={clampedLiveY}
            x2={padLeft + plotW}
            y2={clampedLiveY}
            stroke={priceStroke}
            strokeWidth={1}
            strokeDasharray="3 3"
            strokeOpacity={0.65}
          />
          <rect
            x={padLeft + plotW + 2}
            y={clampedLiveY - 10}
            width={padRight - 4}
            height={20}
            rx={4}
            fill={priceStroke}
          />
          <text
            x={padLeft + plotW + (padRight - 4) / 2 + 2}
            y={clampedLiveY + 4}
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
            fill={isDark ? '#0B1117' : '#FFFFFF'}
          >
            {currentPrice >= 10000
              ? currentPrice.toFixed(0)
              : currentPrice.toFixed(1)}
          </text>

          {/* X-axis date labels */}
          {xTickIndices.map((idx) => {
            const p = history[idx];
            if (!p) return null;
            const x = getX(idx);
            const anchor =
              idx === 0 ? 'start' : idx === history.length - 1 ? 'end' : 'middle';
            return (
              <text
                key={`x-${p.date}`}
                x={x}
                y={height - 6}
                textAnchor={anchor}
                fontSize="10.5"
                fontFamily="JetBrains Mono, monospace"
                fill={axisTextColor}
              >
                {p.label}
              </text>
            );
          })}

          {/* Crosshair on hover / touch */}
          {hoverIndex !== null && (
            <g>
              <line
                x1={getX(hoverIndex)}
                y1={padTop}
                x2={getX(hoverIndex)}
                y2={height - padBottom}
                stroke={isDark ? '#64748B' : '#94A3B8'}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <circle
                cx={getX(hoverIndex)}
                cy={getY(history[hoverIndex].close)}
                r={4.5}
                fill={priceStroke}
                stroke={isDark ? '#131B24' : '#FFFFFF'}
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
      </div>

      {/* Interactive SMA Legend Toggles */}
      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E2936] flex flex-wrap items-center gap-2">
        <LegendToggle
          active={showSma27}
          color="#16A34A"
          darkColor="#4ADE80"
          isDark={isDark}
          label="27 SMA"
          value={activePoint.sma27}
          onClick={() => setShowSma27((v) => !v)}
        />
        <LegendToggle
          active={showSma54}
          color="#EA580C"
          darkColor="#FB923C"
          isDark={isDark}
          label="54 SMA"
          value={activePoint.sma54}
          onClick={() => setShowSma54((v) => !v)}
        />
        <LegendToggle
          active={showSma108}
          color="#2563EB"
          darkColor="#60A5FA"
          isDark={isDark}
          label="108 SMA"
          value={activePoint.sma108}
          onClick={() => setShowSma108((v) => !v)}
        />
      </div>
    </div>
  );
};

interface LegendToggleProps {
  active: boolean;
  color: string;
  darkColor: string;
  isDark: boolean;
  label: string;
  value: number | null;
  dashed?: boolean;
  onClick: () => void;
}

const LegendToggle: React.FC<LegendToggleProps> = ({
  active,
  color,
  darkColor,
  isDark,
  label,
  value,
  dashed,
  onClick,
}) => {
  const stroke = isDark ? darkColor : color;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs inline-flex items-center gap-2 transition-opacity whitespace-nowrap ${
        active
          ? 'bg-slate-50 dark:bg-[#0F1720] border-slate-200 dark:border-[#24303F] text-slate-800 dark:text-slate-100 opacity-100'
          : 'bg-transparent border-slate-200/70 dark:border-[#1E2936] text-slate-400 opacity-60 hover:opacity-90'
      }`}
    >
      <svg width="14" height="6" aria-hidden="true" className="shrink-0">
        <line
          x1="0"
          y1="3"
          x2="14"
          y2="3"
          stroke={stroke}
          strokeWidth="2.5"
          strokeDasharray={dashed ? '3 2' : undefined}
          strokeLinecap="round"
        />
      </svg>
      <span className="font-medium">{label}</span>
      <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
        {value !== null ? formatINR(value, false) : 'N/A'}
      </span>
    </button>
  );
};
