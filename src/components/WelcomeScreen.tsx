import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  ExternalLink,
  KeyRound,
  LineChart,
  Loader2,
  Moon,
  Sun,
  TrendingUp,
} from 'lucide-react';
import {type FormEvent, useState} from 'react';

interface WelcomeScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onUnlocked: () => void;
}

// Placeholder monthly subscription link — replace with your live payment URL (e.g. Razorpay/Stripe)
const SUBSCRIPTION_PAYMENT_URL = 'https://example.com/subscribe';

export function WelcomeScreen({isDark, onToggleTheme, onUnlocked}: WelcomeScreenProps) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Please enter your access code.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/access/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({code: trimmed}),
      });
      const data = (await response.json()) as {unlocked?: boolean; error?: string};

      if (!response.ok || !data.unlocked) {
        setError(data.error || 'Invalid access code. Please check your code and try again.');
        return;
      }

      setCode('');
      onUnlocked();
    } catch {
      setError('Unable to verify your code right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] dark:bg-[#0B1117] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0F1720]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E2936] pt-safe">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            NiftyPulse
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19232E] transition-colors"
          >
            {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
        </div>
      </header>

      {/* Main Split Layout */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-14">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Product Overview */}
          <section className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                NSE Stock Screener · 27 / 54 / 108 SMA
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight leading-[1.12] text-slate-900 dark:text-white">
                Clear trend signals for NSE swing trading.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                Analyze live NSE stock prices with interactive 54-day charts, moving average
                alignment checks, and 52-week high/low positioning built for quick daily scanning.
              </p>
            </div>

            {/* Clean Hairline Feature List (no nested cards or pills) */}
            <div className="border-t border-slate-200 dark:border-[#1E2936] divide-y divide-slate-200 dark:divide-[#1E2936]">
              <div className="py-3.5 flex items-start gap-3.5">
                <LineChart className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    54-Day Triple SMA Chart
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Plots 27 SMA (green), 54 SMA (orange), and 108 SMA (blue) on daily closes.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <TrendingUp className="w-5 h-5 text-[#16A34A] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Instant Signal Checklist
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Flags BUY, SELL, or WAIT / HOLD alongside previous close, 27-day high, and
                    52-week extremes.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <Bookmark className="w-5 h-5 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Saved Watchlist &amp; Session Table
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Monitor favorite NSE tickers side by side on mobile or desktop.
                  </p>
                </div>
              </div>
            </div>

            {/* Quiet SMA Color Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
                27 SMA
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" aria-hidden="true" />
                54 SMA
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
                108 SMA
              </span>
            </div>
          </section>

          {/* Right: Access Card */}
          <section
            aria-labelledby="welcome-access-title"
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-[#24303F] p-6 sm:p-7 space-y-5"
          >
            <div className="space-y-1.5">
              <h2
                id="welcome-access-title"
                className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                Access the Screener
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Start a monthly plan or unlock instantly with your access code.
              </p>
            </div>

            {/* Primary Weekly Subscription CTA */}
            <div className="space-y-2">
              <a
                href={SUBSCRIPTION_PAYMENT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <span>Subscribe for ₹99/month</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                Opens the checkout page in a new tab (placeholder link).
              </p>
            </div>

            {/* Divider */}
            <div className="relative flex items-center" aria-hidden="true">
              <div className="flex-1 border-t border-slate-200 dark:border-[#24303F]" />
              <span className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500">
                or
              </span>
              <div className="flex-1 border-t border-slate-200 dark:border-[#24303F]" />
            </div>

            {/* Access Code Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div>
                <label
                  htmlFor="access-code-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Enter Access Code
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="access-code-input"
                    name="accessCode"
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter Access Code"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={64}
                    aria-invalid={error ? 'true' : 'false'}
                    aria-describedby={error ? 'access-code-error' : undefined}
                    className={`w-full h-12 pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-[#0B1117] border text-sm font-mono uppercase tracking-wider text-slate-900 dark:text-slate-100 placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 ${
                      error
                        ? 'border-rose-400 dark:border-rose-600 focus:ring-rose-500/20'
                        : 'border-slate-200 dark:border-[#24303F] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-blue-500/20'
                    }`}
                  />
                </div>
                {error && (
                  <p
                    id="access-code-error"
                    role="alert"
                    className="mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-slate-200"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    <span>Checking code...</span>
                  </>
                ) : (
                  <>
                    <span>Unlock Screener</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          </section>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="border-t border-slate-200 dark:border-[#1E2936] py-4">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>NiftyPulse · NSE Technical Analysis</span>
          <span>For informational and educational analysis only. Not investment advice.</span>
        </div>
      </footer>
    </div>
  );
}
