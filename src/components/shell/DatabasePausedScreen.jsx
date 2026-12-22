import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, ExternalLink, RefreshCw, Wallet } from 'lucide-react';
import { useConnectionHealth } from '../../lib/connectionHealth';

/**
 * Shown instead of the app when the Supabase database is paused (free projects
 * sleep after 7 days without use) or has no free connections.
 */
export default function DatabasePausedScreen({ onRetry }) {
  const { status, retry } = useConnectionHealth();
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryResult, setRetryResult] = useState(null); // 'success' | 'failed' | null
  const [copied, setCopied] = useState(false);
  const retryTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => () => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const supabaseUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_URL : '';
  const isSupabaseHosted = typeof supabaseUrl === 'string' && supabaseUrl.includes('.supabase.co');
  const projectRef = isSupabaseHosted ? supabaseUrl.replace(/^https?:\/\//, '').split('.')[0] : '';
  const dashboardUrl = projectRef
    ? `https://supabase.com/dashboard/project/${projectRef}`
    : 'https://supabase.com/dashboard';

  const handleRetry = useCallback(async () => {
    setIsRetrying(true);
    setRetryResult(null);
    try {
      const isHealthy = onRetry ? await onRetry() : await retry();
      setRetryResult(isHealthy ? 'success' : 'failed');
      if (isHealthy) {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          setRetryResult(null);
        }, 1500);
      }
    } catch {
      setRetryResult('failed');
    } finally {
      setIsRetrying(false);
    }
  }, [retry, onRetry]);

  // Auto-probe when user returns to this window
  useEffect(() => {
    const handleRecheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      if (!isRetrying && retryResult !== 'success') {
        handleRetry();
      }
    };

    window.addEventListener('focus', handleRecheck);
    document.addEventListener('visibilitychange', handleRecheck);
    return () => {
      window.removeEventListener('focus', handleRecheck);
      document.removeEventListener('visibilitychange', handleRecheck);
    };
  }, [isRetrying, retryResult, handleRetry]);

  // Periodic auto-check while the screen is open
  useEffect(() => {
    const timer = setInterval(() => {
      if (!isRetrying && retryResult !== 'success') {
        handleRetry();
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [isRetrying, retryResult, handleRetry]);

  const handleCopyRef = async () => {
    if (!projectRef) return;
    try {
      await navigator.clipboard.writeText(projectRef);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 2000);
    } catch (err) {
      console.warn('Clipboard write failed:', err);
    }
  };

  const isExhausted = status === 'exhausted';

  const isRestored = retryResult === 'success';

  return (
    <div className="min-h-[100dvh] w-full bg-[var(--background)] flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="w-full max-w-xl"
      >
        <div className="mb-5 flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[var(--primary)] flex items-center justify-center" aria-hidden="true">
            <Wallet size={18} className="text-[var(--on-primary)]" />
          </span>
          <span className="text-lg font-semibold text-[var(--on-surface)]">Luminous</span>
        </div>

        <div className="glass-card p-5 sm:p-8">
          <h1 className="page-title">
            {isRestored ? 'You’re back online' : isExhausted ? 'Too many connections right now' : 'Your database is asleep'}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[var(--on-surface-variant)] leading-relaxed">
            {isRestored
              ? 'Loading your budget…'
              : isExhausted
                ? 'Every database connection is in use. This usually clears within a minute.'
                : 'Supabase pauses free projects after 7 days without use. Your expenses, goals and receipts are kept, and come back once you restore it.'}
          </p>

          {!isExhausted && !isRestored && (
            <ol className="mt-6 ruled-list">
              {[
                ['Open your project in Supabase', 'The button below takes you there.'],
                ['Select Restore', 'It takes a minute or two to start.'],
                ['Come back here', 'This page checks every 20 seconds and opens your budget by itself.'],
              ].map(([title, detail], index) => (
                <li key={title} className="flex gap-3.5 py-3">
                  <span className="w-6 h-6 shrink-0 rounded-full bg-purple-500/20 text-purple-300 text-xs font-bold flex items-center justify-center" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--on-surface)]">{title}</p>
                    <p className="text-sm text-[var(--on-surface-variant)]">{detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {!isRestored && (
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              {!isExhausted && (
                <a href={dashboardUrl} target="_blank" rel="noopener noreferrer" className="btn-primary flex-1 min-h-[46px] px-5 rounded-xl text-sm">
                  <span>Open Supabase</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
              <button
                type="button"
                onClick={handleRetry}
                disabled={isRetrying}
                className={`${isExhausted ? 'btn-primary' : 'btn-secondary'} flex-1 min-h-[46px] px-5 rounded-xl text-sm`}
              >
                <RefreshCw className={`h-4 w-4 ${isRetrying ? 'animate-spin' : ''}`} />
                <span>{isRetrying ? 'Checking…' : 'Check now'}</span>
              </button>
            </div>
          )}

          <p role="status" className="mt-3 min-h-[1.25rem] text-sm text-amber-300">
            {retryResult === 'failed' && !isRetrying ? 'Not ready yet. Checking again shortly.' : ''}
          </p>
        </div>

        {projectRef && (
          <p className="mt-3 flex items-center justify-center gap-1 text-xs text-[var(--outline)]">
            <span>
              Project <span className="select-all">{projectRef}</span>
            </span>
            <button
              type="button"
              onClick={handleCopyRef}
              aria-label={copied ? 'Project name copied' : 'Copy the project name'}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </p>
        )}
      </motion.main>
    </div>
  );
}
