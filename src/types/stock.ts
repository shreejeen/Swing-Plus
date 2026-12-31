export type SignalType = 'BUY' | 'SELL' | 'WAIT_HOLD';

export interface HistoryPoint {
  date: string; // YYYY-MM-DD in IST
  label: string; // e.g., "14 Nov"
  timestamp: number; // unix ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  change: number;
  changePercent: number;
  sma27: number | null;
  sma54: number | null;
  sma108: number | null;
  signal: SignalType;
}

export interface StockAnalysis {
  symbol: string; // Clean NSE ticker e.g. "RELIANCE"
  yahooSymbol: string; // e.g. "RELIANCE.NS"
  name: string;
  exchange: string;
  currency: string;
  currentPrice: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayOpen: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  sma27: number | null;
  sma54: number | null;
  sma108: number | null;
  signal: SignalType; // Price vs 27 SMA, 27 vs 54, 54 vs 108
  summary54: {
    high: number;
    low: number;
    avgVolume: number;
    returnPercent: number;
    startClose: number;
    buyDays: number;
    sellDays: number;
    waitDays: number;
  };
  history54: HistoryPoint[];
  totalBarsFetched: number;
  marketTime: number; // unix ms from exchange
  fetchedAt: number; // unix ms
}

export interface SearchResult {
  symbol: string; // Clean ticker e.g. "TCS"
  yahooSymbol: string; // e.g. "TCS.NS"
  name: string;
  exchange: string;
  sector?: string;
}

export interface WatchlistItemData {
  symbol: string;
  yahooSymbol: string;
  name: string;
  currentPrice: number;
  previousClose: number;
  change: number;
  changePercent: number;
  sma27: number | null;
  sma54: number | null;
  sma108: number | null;
  signal: SignalType;
  marketTime: number;
  sparkline: number[];
}
