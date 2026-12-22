import { motion } from 'framer-motion';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorState({
  title = 'This page didn’t load',
  message = 'Check your connection, then try again.',
  onRetry,
}) {
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card p-8 rounded-2xl flex flex-col items-center justify-center text-center max-w-md mx-auto w-full relative overflow-hidden my-4"
    >

      <div className="w-11 h-11 rounded-xl bg-[color-mix(in_srgb,var(--error)_14%,transparent)] text-[var(--error)] flex items-center justify-center mb-4">
        <AlertTriangle size={22} />
      </div>

      <h2 className="card-title mb-2">{title}</h2>
      <p className="text-sm text-[var(--on-surface-variant)] max-w-xs mb-6">{message}</p>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="btn-secondary min-h-[44px] py-2.5 px-5 text-label-md flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw size={16} />
          <span>Try again</span>
        </button>
      )}
    </motion.div>
  );
}
