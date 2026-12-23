import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { PartyPopper } from 'lucide-react';
import useModalDialog from '../../hooks/useModalDialog';
import ModalPortal from '../ui/ModalPortal';
import { formatCurrency } from '../../utils/finance';

const COLORS = ['var(--secondary-container)', '#6ee7b7', '#c4b5fd', '#fda4af'];

// Fixed positions, so a render never moves a piece that is already falling.
const PIECES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37 + 5) % 100,
  drift: ((i * 53) % 60) - 30,
  turn: ((i * 97) % 540) - 270,
  delay: ((i * 29) % 50) / 100,
  duration: 1.8 + ((i * 41) % 90) / 100,
  color: COLORS[i % COLORS.length],
}));

/** Shown once, when a deposit takes a goal to its target. */
export default function GoalReachedDialog({ goal, onClose }) {
  const reduceMotion = useReducedMotion();
  const dialogRef = useModalDialog(Boolean(goal), onClose);

  return (
    <AnimatePresence>
      {goal && (
        <ModalPortal key="goal-reached">
          <div className="fixed inset-0 z-[170] flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
              onClick={onClose}
              aria-hidden="true"
            />
            {!reduceMotion && (
              <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
                {PIECES.map((piece, i) => (
                  <motion.span
                    key={i}
                    className="absolute top-0 h-3 w-1.5 rounded-[2px]"
                    style={{ left: `${piece.left}%`, backgroundColor: piece.color }}
                    initial={{ y: '-5vh', x: 0, rotate: 0, opacity: 1 }}
                    animate={{ y: '105vh', x: piece.drift, rotate: piece.turn, opacity: [1, 1, 0] }}
                    transition={{ duration: piece.duration, delay: piece.delay, ease: 'easeIn' }}
                  />
                ))}
              </div>
            )}
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="goal-reached-title"
              aria-describedby="goal-reached-description"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="outline-none relative z-10 p-5 sm:p-7 rounded-3xl border border-white/15 bg-slate-900/95 backdrop-blur-2xl shadow-2xl w-full max-w-sm text-center max-h-[90dvh] overflow-y-auto overscroll-contain"
            >
              <PartyPopper size={36} className="mx-auto text-[var(--secondary-container)]" aria-hidden="true" />
              <h3 id="goal-reached-title" className="mt-4 text-2xl font-bold text-slate-100 break-words text-balance">
                You reached {goal.name}
              </h3>
              <p id="goal-reached-description" className="mt-2 text-sm text-[var(--on-surface-variant)]">
                {formatCurrency(goal.target_amount, goal.currency || 'NZD')} saved.
              </p>
              {goal.reward_label && (
                <p className="mt-4 rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3">
                  <span className="block text-xs text-[var(--on-surface-variant)]">Your reward</span>
                  <span className="mt-0.5 block font-semibold text-[var(--on-surface)] break-words">{goal.reward_label}</span>
                </p>
              )}
              <button type="button" onClick={onClose} className="btn-primary mt-6 w-full min-h-[44px] py-3 rounded-xl text-sm">
                Done
              </button>
            </motion.div>
          </div>
        </ModalPortal>
      )}
    </AnimatePresence>
  );
}
