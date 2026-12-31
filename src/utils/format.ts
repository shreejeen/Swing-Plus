import type {SignalType} from '../types/stock';

export const POPULAR_NSE_STOCKS = [
  {symbol: 'RELIANCE', name: 'Reliance Industries'},
  {symbol: 'TCS', name: 'Tata Consultancy Services'},
  {symbol: 'HDFCBANK', name: 'HDFC Bank'},
  {symbol: 'INFY', name: 'Infosys'},
  {symbol: 'ICICIBANK', name: 'ICICI Bank'},
  {symbol: 'SBIN', name: 'State Bank of India'},
  {symbol: 'BHARTIARTL', name: 'Bharti Airtel'},
  {symbol: 'ITC', name: 'ITC Limited'},
];

export const DEFAULT_WATCHLIST = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN'];

export function formatINR(value: number | null | undefined, showSymbol = true): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  const sign = value < 0 ? '-' : '';
  return showSymbol ? `${sign}₹${formatted}` : `${sign}${formatted}`;
}

export function formatSignedINR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return `${sign}₹${formatted}`;
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}

export function formatIndianVolume(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) {
    return '—';
  }
  if (value >= 1e7) {
    return `${(value / 1e7).toFixed(2)} Cr`;
  }
  if (value >= 1e5) {
    return `${(value / 1e5).toFixed(2)} L`;
  }
  if (value >= 1e3) {
    return `${(value / 1e3).toFixed(1)} K`;
  }
  return value.toLocaleString('en-IN');
}

export function formatISTTime(unixMs: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(unixMs));
}

export function formatISTClock(unixMs: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(unixMs));
}

export function getSignalMeta(signal: SignalType) {
  switch (signal) {
    case 'BUY':
      return {
        label: 'BUY SIGNAL',
        shortLabel: 'BUY',
        description: 'All bullish moving average conditions aligned.',
        textClass: 'text-[#047857] dark:text-[#34D399]',
        softBgClass: 'bg-[#ECFDF5] dark:bg-[#052E1E]/60',
        borderClass: 'border-[#A7F3D0] dark:border-[#065F46]',
        solidBgClass: 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#042F1E]',
      };
    case 'SELL':
      return {
        label: 'SELL SIGNAL',
        shortLabel: 'SELL',
        description: 'All bearish moving average conditions aligned.',
        textClass: 'text-[#BE123C] dark:text-[#FB7185]',
        softBgClass: 'bg-[#FFF1F2] dark:bg-[#4C0519]/50',
        borderClass: 'border-[#FECDD3] dark:border-[#9F1239]',
        solidBgClass: 'bg-[#BE123C] dark:bg-[#F43F5E] text-white',
      };
    default:
      return {
        label: 'WAIT / HOLD',
        shortLabel: 'WAIT / HOLD',
        description: 'Mixed alignment. Wait for clear SMA confirmation.',
        textClass: 'text-[#B45309] dark:text-[#FBBF24]',
        softBgClass: 'bg-[#FFFBEB] dark:bg-[#451A03]/50',
        borderClass: 'border-[#FDE68A] dark:border-[#92400E]',
        solidBgClass: 'bg-[#B45309] dark:bg-[#F59E0B] text-white dark:text-[#271001]',
      };
  }
}
