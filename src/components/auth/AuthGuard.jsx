import { useEffect, useState, createContext, useContext, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { connectionHealth, useConnectionHealth, analyzeSupabaseError } from '../../lib/connectionHealth';
import LoginPage from './LoginPage';
import DatabasePausedScreen from '../shell/DatabasePausedScreen';
import DatabasePausedBanner from '../shell/DatabasePausedBanner';
import { motion } from 'framer-motion';
import { WifiOff, RefreshCw } from 'lucide-react';

const AuthContext = createContext({
  session: null,
  isOffline: false,
  setDatabasePaused: () => {},
});

// eslint-disable-next-line react-refresh/only-export-components -- hook is kept beside its provider
export const useAuth = () => useContext(AuthContext);

import {
  getStoredSession,
  hasStoredAuthToken,
  resolveInitialAuthView,
  resolveAuthGuardState,
  resolveSessionCheck,
  setPasswordRecoveryPending,
} from '../../lib/authSession';

function OfflineScreen({ onRetry }) {
  const [isRetrying, setIsRetrying] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);

  const handleRetry = async () => {
    setIsRetrying(true);
    setStillOffline(false);
    // A short pause so a repeated "still offline" result is visibly a new attempt.
    await new Promise((resolve) => setTimeout(resolve, 500));
    const reached = await onRetry();
    setStillOffline(!reached);
    setIsRetrying(false);
  };

  return (
    <div className="min-h-[100dvh] bg-[#0b0a12] text-slate-100 flex flex-col items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-white/10 bg-slate-900/90 backdrop-blur-2xl p-8 max-w-md w-full text-center shadow-2xl"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 mb-5">
          <WifiOff className="h-7 w-7" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">No Internet Connection</h2>
        <p className="text-sm text-slate-300 mb-6 leading-relaxed">
          Your device is currently offline. Financial tracking and session authorization require an active connection.
        </p>
        <button
          type="button"
          onClick={handleRetry}
          disabled={isRetrying}
          className="w-full py-3.5 px-5 rounded-2xl font-bold bg-purple-600 hover:bg-purple-500 active:scale-95 text-white transition-all shadow-[0_0_25px_rgba(168,85,247,0.35)] flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isRetrying ? 'animate-spin' : ''}`} />
          <span>{isRetrying ? 'Checking…' : 'Try Again'}</span>
        </button>
        <p role="status" className="mt-3 min-h-[1.25rem] text-sm text-amber-300">
          {stillOffline ? 'Still offline. Check your connection and try again.' : ''}
        </p>
      </motion.div>
    </div>
  );
}

function OfflineBanner() {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)]"
    >
      <p className="flex items-center gap-2 rounded-full border border-amber-500/40 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-amber-300 shadow-xl">
        <WifiOff className="h-4 w-4 shrink-0" />
        <span>You are offline. Changes may not save until you reconnect.</span>
      </p>
    </div>
  );
}

/**
 * Root gatekeeper for the entire application.
 *
 * Responsibilities:
 * 1. Checks backend reachability before presenting protected data.
 * 2. If client device is offline (Option B), blocks entry with a dedicated offline screen.
 *    An app that is already on screen stays mounted under an offline banner.
 * 3. If database is paused, displays <DatabasePausedScreen />.
 * 4. If backend is alive but unauthenticated, renders <LoginPage />.
 * 5. If authenticated, renders the protected application ({children}).
 */
export default function AuthGuard({ children }) {
  const { isPaused, status } = useConnectionHealth();
  const [session, setSession] = useState(() => getStoredSession());
  const [isClientOffline, setIsClientOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);

  // True while the protected app is on screen
  const [isAppMounted, setIsAppMounted] = useState(false);

  // Determine initial view: 'paused' | 'checking' | 'login' | 'app'
  const [authView, setAuthView] = useState(() => {
    return resolveInitialAuthView({
      isPaused: connectionHealth.getState().isPaused,
      storedSession: getStoredSession(),
      hasStoredToken: hasStoredAuthToken(),
    });
  });

  const applySessionCheck = useCallback((liveSession, error) => {
    const analysis = error ? analyzeSupabaseError(error) : null;
    if (analysis?.isPaused) {
      connectionHealth.trip(analysis.status, analysis.message);
    }
    const next = resolveSessionCheck({
      session: liveSession,
      error,
      analysis,
      storedSession: getStoredSession(),
    });
    if (next.view !== 'paused') setSession(next.session);
    setAuthView(next.view);
    return next.view !== 'paused';
  }, []);

  const checkAuthAndBackend = useCallback(async () => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsClientOffline(true);
        return false;
      }
      setIsClientOffline(false);

      // 1. If currently in paused/outage state, actively probe backend reachability to test recovery
      if (connectionHealth.getState().isPaused) {
        const isAlive = await connectionHealth.checkHealth();
        if (!isAlive) {
          setAuthView('paused');
          return false;
        }
      }

      // 2. Query Gotrue session (handles token validation & auto-refresh if near expiry)
      const { data, error } = await supabase.auth.getSession();
      return applySessionCheck(data?.session, error);
    } catch (err) {
      return applySessionCheck(null, err);
    }
  }, [applySessionCheck]);

  const view = resolveAuthGuardState({ isClientOffline, isPaused, session, authView, isAppMounted });

  useEffect(() => {
    setIsAppMounted(view === 'app');
  }, [view]);

  // Monitor navigator.onLine changes
  useEffect(() => {
    const handleOnline = () => {
      setIsClientOffline(false);
      // Verify anything that was not already on screen. A mounted app is left alone.
      if (authView !== 'app' || !isAppMounted) checkAuthAndBackend();
    };
    const handleOffline = () => setIsClientOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [authView, isAppMounted, checkAuthAndBackend]);

  useEffect(() => {
    let isMounted = true;

    // Run startup reachability check on mount
    checkAuthAndBackend();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryPending(true);
      }

      if (event === 'SIGNED_OUT') {
        setPasswordRecoveryPending(false);
        setSession(null);
        setAuthView('login');
        return;
      }

      // A missing session while offline only means it could not be refreshed
      if (!nextSession && !navigator.onLine) return;

      // Prevent evicting active users if network is temporarily paused
      if (!nextSession && connectionHealth.getState().isPaused) {
        const fallback = getStoredSession();
        if (fallback) {
          setSession(fallback);
          return;
        }
      }

      setSession(nextSession);
      if (nextSession) {
        setAuthView('app');
      } else if (connectionHealth.getState().isPaused) {
        setAuthView('paused');
      } else {
        setAuthView('login');
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [checkAuthAndBackend]);

  // Sync with global pause state changes (e.g. from runtime query failures)
  useEffect(() => {
    if (isPaused && !session) {
      setAuthView('paused');
    }
  }, [isPaused, session]);

  const handleDatabaseDown = (err) => {
    connectionHealth.handleNetworkError(err);
    setAuthView('paused');
  };

  // State 0: Client Device Offline before the app was on screen (Option B - Security Blocking)
  if (view === 'offline') {
    return <OfflineScreen onRetry={checkAuthAndBackend} />;
  }

  // State 1: Paused / Offline Database Screen
  if (view === 'paused') {
    return (
      <DatabasePausedScreen
        onRetry={async () => {
          const isRestored = await checkAuthAndBackend();
          return isRestored;
        }}
      />
    );
  }

  // State 2: Initializing / Checking
  if (view === 'checking') {
    return (
      <div className="min-h-[100dvh] bg-[var(--background)] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md mb-4">
          <DatabasePausedBanner />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-8 flex flex-col items-center max-w-md w-full"
        >
          <div className="w-12 h-12 rounded-full border-4 border-[rgba(208,188,255,0.2)] border-t-[var(--primary)] animate-spin mb-4" />
          <p className="text-body-md text-[var(--on-surface)]">Checking secure session...</p>
        </motion.div>
      </div>
    );
  }

  // State 3: Unauthenticated -> Login View
  if (view === 'login') {
    return <LoginPage onDatabaseError={handleDatabaseDown} />;
  }

  // State 4: Authenticated -> Render App
  return (
    <AuthContext.Provider
      value={{
        session,
        isOffline: status === 'offline' || isClientOffline,
        setDatabasePaused: () => setAuthView('paused'),
      }}
    >
      {isClientOffline && <OfflineBanner />}
      {children}
    </AuthContext.Provider>
  );
}
