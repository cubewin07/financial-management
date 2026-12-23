import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Database, RefreshCw, ExternalLink, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useConnectionHealth } from '../../lib/connectionHealth';

export default function DatabasePausedBanner() {
  const { status, errorMessage, isPaused, retry } = useConnectionHealth();
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryResult, setRetryResult] = useState(null); // 'success' | 'failed' | null
  const clearTimerRef = useRef(null);

  useEffect(() => () => {
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
  }, []);

  // Extract project ref from VITE_SUPABASE_URL for 1-tap unpause in Supabase dashboard
  const supabaseUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_URL : '';
  const isSupabaseHosted = typeof supabaseUrl === 'string' && supabaseUrl.includes('.supabase.co');
  const projectRef = isSupabaseHosted ? supabaseUrl.replace(/^https?:\/\//, '').split('.')[0] : '';
  const dashboardUrl = projectRef
    ? `https://supabase.com/dashboard/project/${projectRef}`
    : 'https://supabase.com/dashboard';

  const handleRetry = async () => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    setIsRetrying(true);
    setRetryResult(null);
    try {
      const isHealthy = await retry();
      setRetryResult(isHealthy ? 'success' : 'failed');
      if (isHealthy) {
        clearTimerRef.current = setTimeout(() => {
          clearTimerRef.current = null;
          setRetryResult(null);
        }, 3000);
      }
    } catch {
      setRetryResult('failed');
    } finally {
      setIsRetrying(false);
    }
  };

  const isVisible = Boolean(isPaused || status === 'offline' || retryResult === 'success');

  const isExhausted = status === 'exhausted';
  const title = isExhausted
    ? 'Too many connections right now'
    : status === 'offline'
    ? 'Can’t reach the database'
    : 'Your database is asleep';

  const description =
    errorMessage ||
    (isExhausted
      ? 'Updates are on hold and usually start again within a minute.'
      : 'Supabase pauses free projects that haven’t been used for a week. Restore it to see new changes.');

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.aside
          initial={{ opacity: 0, y: -12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.25 }}
          className="glass-card !border-amber-500/30 mb-5 p-4"
          role="alert"
          aria-live="assertive"
        >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Main Status Information */}
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              {retryResult === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              ) : isExhausted ? (
                <Database className="h-5 w-5 text-amber-300" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-[var(--on-surface)]">
                {retryResult === 'success' ? 'You’re back online' : title}
              </h3>
              <p className="mt-0.5 text-sm text-[var(--on-surface-variant)] leading-relaxed">
                {retryResult === 'success' ? 'Your budget is up to date again.' : description}
              </p>
            </div>
          </div>

          {/* Action Buttons (Touch-friendly & Responsive) */}
          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {/* Open Dashboard Link */}
            <a
              href={dashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary min-h-[44px] sm:min-h-[36px] rounded-xl px-3.5 text-xs"
            >
              <span>Open Supabase</span>
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            </a>

            {/* Manual Retry Connection Button */}
            <button
              type="button"
              onClick={handleRetry}
              disabled={isRetrying || status === 'checking'}
              className="btn-primary min-h-[44px] sm:min-h-[36px] rounded-xl px-3.5 text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRetrying || status === 'checking' ? 'animate-spin' : ''}`}
              />
              <span>{isRetrying || status === 'checking' ? 'Checking…' : 'Try again'}</span>
            </button>
          </div>
        </div>
      </motion.aside>
      )}
    </AnimatePresence>
  );
}
