import { useState, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { analyzeSupabaseError } from '../../lib/connectionHealth';
import { CustomInput } from '../ui/forms';
import { Mail, Lock, LogIn, UserPlus, KeyRound, AlertCircle, CheckCircle2, Wallet } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

/**
 * Clean, lightweight authentication view with sign-in, registration, and reset modes.
 * Backend reachability, session checking, and pause gating
 * are managed by parent <AuthGuard> with fallback via onDatabaseError.
 */
export default function LoginPage({ onDatabaseError }) {
  const [authMode, setAuthMode] = useState('signin'); // 'signin' | 'signup' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const reduceMotion = useReducedMotion();
  const signInTabRef = useRef(null);
  const signUpTabRef = useRef(null);

  const switchMode = (mode) => {
    setAuthMode(mode);
    setError(null);
    setMessage(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleAuthTabKeyDown = (e, current) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = current === 'signin' ? 'signup' : 'signin';
      switchMode(next);
      (next === 'signin' ? signInTabRef : signUpTabRef).current?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      switchMode('signin');
      signInTabRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      switchMode('signup');
      signUpTabRef.current?.focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your email address.');
      setLoading(false);
      return;
    }

    try {
      if (authMode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
        });
        if (error) throw error;
        setMessage('Check your email for a link to set a new password.');
        return;
      }

      if (authMode === 'signup') {
        if (password.length < 6) {
          setError('Use at least 6 characters for the password.');
          return;
        }

        if (password !== confirmPassword) {
          setError('The two passwords don’t match.');
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });

        if (error) throw error;

        // Supabase hides existing accounts by returning a user with no identities.
        if (data?.user && data.user.identities?.length === 0) {
          setError('An account with this email already exists. Sign in or reset your password.');
          setAuthMode('signin');
          setPassword('');
          setConfirmPassword('');
        } else if (data?.user && !data?.session) {
          setMessage(
            'Your account is ready. If you were sent a confirmation email, open its link before signing in.'
          );
          setAuthMode('signin');
          setPassword('');
          setConfirmPassword('');
        } else if (data?.session) {
          setMessage('Account created. Opening your budget…');
        }
        return;
      }

      // Default: 'signin'
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) throw error;
    } catch (err) {
      const analysis = analyzeSupabaseError(err);
      const statusCode = Number(err?.status ?? err?.code);
      const isOutage = analysis.isPaused || statusCode === 503 || statusCode === 504;

      if (isOutage && onDatabaseError) {
        onDatabaseError(err);
      } else if (statusCode === 429) {
        setError('Too many attempts. Wait a minute, then try again.');
      } else {
        setError(err?.message || 'Sign in didn’t work. Check your email and password.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--background)] flex items-center justify-center p-4 overflow-x-hidden">
      <motion.div
        layout={!reduceMotion}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          layout: { type: 'spring', stiffness: 350, damping: 32 },
          opacity: { duration: 0.3, ease: 'easeOut' },
          y: { duration: 0.3, ease: 'easeOut' },
        }}
        className="glass-card w-full max-w-md p-6 sm:p-8"
      >
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-[var(--primary)] flex items-center justify-center">
            <Wallet size={22} className="text-[var(--on-primary)]" aria-hidden="true" />
          </div>
          <h1 className="page-title text-[2rem] sm:text-[2.375rem]">
            Luminous
          </h1>
          <div className="min-h-[22px] flex items-center justify-center mt-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={authMode}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16 }}
                className="text-sm text-[var(--on-surface-variant)]"
              >
                {authMode === 'signup'
                  ? 'Create an account to track and share your budget'
                  : authMode === 'reset'
                  ? 'We’ll email you a link to set a new password'
                  : 'Sign in to see where this month stands'}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        {/* Sign in or create an account */}
        <AnimatePresence initial={false}>
          {authMode !== 'reset' && (
            <motion.div
              key="auth-tabs"
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 24 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div role="tablist" aria-label="Sign in or create an account" className="relative grid grid-cols-2 p-1 rounded-2xl bg-black/30 border border-white/[0.08]">
                <button
                  ref={signInTabRef}
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signin'}
                  tabIndex={authMode === 'signin' ? 0 : -1}
                  onClick={() => switchMode('signin')}
                  onKeyDown={(e) => handleAuthTabKeyDown(e, 'signin')}
                  className="relative min-h-[44px] py-2.5 text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer select-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70 focus-visible:ring-inset"
                >
                  {authMode === 'signin' && (
                    <motion.div
                      layoutId="activeAuthTabPill"
                      className="absolute inset-0 bg-white/[0.12] rounded-xl border border-white/[0.08]"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 500, damping: 38 }
                      }
                    />
                  )}
                  <span
                    className={`relative z-10 flex items-center gap-1.5 font-medium transition-colors duration-200 ${
                      authMode === 'signin'
                        ? 'text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <LogIn size={15} />
                    <span>Sign in</span>
                  </span>
                </button>

                <button
                  ref={signUpTabRef}
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signup'}
                  tabIndex={authMode === 'signup' ? 0 : -1}
                  onClick={() => switchMode('signup')}
                  onKeyDown={(e) => handleAuthTabKeyDown(e, 'signup')}
                  className="relative min-h-[44px] py-2.5 text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer select-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70 focus-visible:ring-inset"
                >
                  {authMode === 'signup' && (
                    <motion.div
                      layoutId="activeAuthTabPill"
                      className="absolute inset-0 bg-white/[0.12] rounded-xl border border-white/[0.08]"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 500, damping: 38 }
                      }
                    />
                  )}
                  <span
                    className={`relative z-10 flex items-center gap-1.5 font-medium transition-colors duration-200 ${
                      authMode === 'signup'
                        ? 'text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <UserPlus size={15} />
                    <span>Create account</span>
                  </span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Smooth Alerts & Feedback */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key="error"
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden mb-4"
            >
              <div role="alert" className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2.5 text-sm text-rose-200">
                <AlertCircle size={17} className="shrink-0 text-rose-400 mt-0.5" />
                <span>{error}</span>
              </div>
            </motion.div>
          )}

          {message && (
            <motion.div
              key="message"
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden mb-4"
            >
              <div role="status" className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2.5 text-sm text-emerald-200">
                <CheckCircle2 size={17} className="shrink-0 text-emerald-400 mt-0.5" />
                <span>{message}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Form Fields with Smooth Expansion/Collapsing */}
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <CustomInput
            label="Email"
            type="email"
            icon={Mail}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            spellCheck={false}
            autoCapitalize="none"
            enterKeyHint={authMode === 'reset' ? 'send' : 'next'}
            required
          />

          <AnimatePresence initial={false}>
            {authMode !== 'reset' && (
              <motion.div
                key="password-field-wrapper"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden px-1 -mx-1 pb-1 -mb-1"
              >
                <div className="pt-0.5">
                  <CustomInput
                    label="Password"
                    type="password"
                    icon={Lock}
                    placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    enterKeyHint={authMode === 'signup' ? 'next' : 'done'}
                    required
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {authMode === 'signup' && (
              <motion.div
                key="confirm-password-field-wrapper"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden px-1 -mx-1 pb-1 -mb-1"
              >
                <div className="pt-0.5">
                  <CustomInput
                    label="Repeat the password"
                    type="password"
                    icon={Lock}
                    placeholder="Same password again"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            whileTap={reduceMotion ? undefined : { scale: 0.985 }}
            type="submit"
            disabled={loading}
            className="btn-primary w-full min-h-[44px] mt-3 rounded-xl text-sm"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={loading ? 'loading' : authMode}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.15 }}
                className="flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-black/20 border-t-[var(--on-primary)] animate-spin" />
                    <span>{authMode === 'signup' ? 'Creating account…' : authMode === 'reset' ? 'Sending…' : 'Signing in…'}</span>
                  </>
                ) : authMode === 'signup' ? (
                  <>
                    <UserPlus size={16} />
                    <span>Create account</span>
                  </>
                ) : authMode === 'reset' ? (
                  <>
                    <KeyRound size={16} />
                    <span>Send reset link</span>
                  </>
                ) : (
                  <>
                    <LogIn size={16} />
                    <span>Sign in</span>
                  </>
                )}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </form>

        {/* Footer Navigation with Smooth Cross-Fade */}
        <div className="mt-6 text-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={authMode}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.15 }}
            >
              {authMode === 'reset' ? (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="min-h-[44px] px-2 -mx-2 inline-flex items-center text-sm font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Back to sign in
                </button>
              ) : authMode === 'signin' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="min-h-[44px] px-2 -mx-2 inline-flex items-center font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="min-h-[44px] px-2 -mx-2 inline-flex items-center font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Create an account
                  </button>
                </div>
              ) : (
                <p className="text-sm text-slate-400">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="min-h-[44px] px-2 inline-flex items-center font-semibold text-slate-200 hover:text-white underline transition-colors cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
