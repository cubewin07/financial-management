import { motion } from 'framer-motion';

export default function LoadingState({ message = 'Loading your data…' }) {
  return (
    <div className="flex items-center justify-center min-h-[300px] w-full">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="glass-card p-8 rounded-2xl flex flex-col items-center justify-center text-center max-w-md w-full relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="w-9 h-9 mb-4 rounded-full border-4 border-white/10 border-t-[var(--primary)] animate-spin motion-reduce:animate-none"
        />
        <p role="status" className="text-sm text-[var(--on-surface-variant)]">{message}</p>
      </motion.div>
    </div>
  );
}
