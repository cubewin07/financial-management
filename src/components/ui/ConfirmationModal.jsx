import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Trash2, Info, Loader2, X } from 'lucide-react';
import useModalDialog from '../../hooks/useModalDialog';

const VARIANT_CONFIGS = {
  danger: {
    iconBadge: 'bg-rose-500/15 text-rose-300',
    defaultIcon: Trash2,
    confirmButton: 'bg-pink-600 hover:bg-pink-500 text-white',
  },
  warning: {
    iconBadge: 'bg-amber-500/15 text-amber-300',
    defaultIcon: AlertTriangle,
    confirmButton: 'btn-primary',
  },
  info: {
    iconBadge: 'bg-purple-500/15 text-purple-300',
    defaultIcon: Info,
    confirmButton: 'btn-primary',
  },
};

/**
 * Parses message string to automatically highlight quoted entities or currency amounts
 */
function renderFormattedMessage(message) {
  if (typeof message !== 'string') return message;

  // Split on double quotes or parentheses to emphasize entity names
  const parts = message.split(/(".*?"|\(.*?\))/g);
  return parts.map((part, i) => {
    if (part.startsWith('"') && part.endsWith('"')) {
      return (
        <span key={i} className="font-semibold text-white">
          {part}
        </span>
      );
    }
    return part;
  });
}

export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  icon: CustomIcon,
  isLoading = false,
}) {
  const reduceMotion = useReducedMotion();
  const config = VARIANT_CONFIGS[variant] || VARIANT_CONFIGS.danger;
  const IconComponent = CustomIcon || config.defaultIcon;
  const cancelBtnRef = useRef(null);
  const confirmBtnRef = useRef(null);

  const dialogRef = useModalDialog(isOpen, () => {
    if (!isLoading) onClose();
  });

  // Focus Cancel by default on destructive confirmations; focus Confirm on non-destructive dialogs.
  useEffect(() => {
    if (!isOpen) return undefined;
    const frameId = requestAnimationFrame(() => {
      if (variant === 'danger') {
        cancelBtnRef.current?.focus();
      } else {
        confirmBtnRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, variant]);

  // Capture-phase ESC listener ensures confirmation dismisses without closing an underlying modal.
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (!isLoading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, isLoading, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[220] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.22, ease: 'easeOut' }}
            onClick={isLoading ? undefined : onClose}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
            aria-hidden="true"
          />

          {/* Modal / Bottom Sheet Card */}
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 36, scale: 0.94 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 24, scale: 0.95 }
            }
            transition={{
              type: 'spring',
              damping: 28,
              stiffness: 380,
              mass: 0.8,
            }}
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby={message ? 'confirm-dialog-description' : undefined}
            className="relative w-full sm:max-w-md bg-[var(--surface-container)] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl z-10 pb-[max(2rem,env(safe-area-inset-bottom))] sm:pb-6 max-h-[90dvh] overflow-y-auto overscroll-contain focus:outline-none"
          >
            {/* Mobile sheet pull bar */}
            <div className="w-10 h-1.5 rounded-full bg-white/20 mx-auto -mt-1.5 mb-4 sm:hidden" aria-hidden="true" />

            <div className="flex items-start gap-3.5">
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${config.iconBadge}`} aria-hidden="true">
                <IconComponent className="w-5 h-5" />
              </span>
              <div className="flex-1 min-w-0 pt-1.5">
                <h3 id="confirm-dialog-title" className="card-title">
                  {title}
                </h3>
                {message && (
                  <p id="confirm-dialog-description" className="mt-2 text-sm text-[var(--on-surface)] leading-relaxed">
                    {renderFormattedMessage(message)}
                  </p>
                )}
                {description && <p className="mt-1.5 text-sm text-[var(--on-surface-variant)] leading-relaxed">{description}</p>}
              </div>
              <button
                type="button"
                onClick={isLoading ? undefined : onClose}
                disabled={isLoading}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2.5 -mt-1 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-white/10 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button ref={cancelBtnRef} type="button" onClick={onClose} disabled={isLoading} className="btn-secondary flex-1 min-h-[46px] px-4 rounded-xl text-sm">
                {cancelText}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={onConfirm}
                disabled={isLoading}
                className={`flex-1 min-h-[46px] px-4 rounded-xl font-bold text-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 ${config.confirmButton}`}
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>{confirmText}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
