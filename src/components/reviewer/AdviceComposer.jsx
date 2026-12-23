import { useState, useRef, useEffect } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { Send, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { CustomTextarea } from '../ui/forms';
import { isValidMonthKey } from '../../utils/carryOver';
import { CARD, FOCUS } from './styles';

const QUICK_PROMPTS = [
  { label: 'Pacing well', text: 'Great pacing this month, keep it up!' },
  { label: 'High on extras', text: 'Spending on extras looks high this week. Dining out is a good place to start.' },
  { label: 'Goal progress', text: 'Solid progress towards your monthly savings goal!' },
];

function formatTargetMonth(monthKey) {
  if (!isValidMonthKey(monthKey)) return '';
  const parsed = parseISO(`${monthKey}-01`);
  return isValid(parsed) ? format(parsed, 'MMMM yyyy') : '';
}

export default function AdviceComposer({
  onSubmit,
  suggestedNote = '',
  disabled = false,
  name = '',
  embedded = false,
  monthKey = '',
}) {
  const [draft, setDraft] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const successTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  const handleApplySuggested = () => {
    if (!suggestedNote) return;
    setDraft((prev) => (prev.trim() ? `${prev.trim()}\n${suggestedNote}` : suggestedNote));
  };

  const handleApplyPrompt = (promptText) => {
    setDraft((prev) => (prev.trim() ? `${prev.trim()} ${promptText}` : promptText));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isSubmitting || disabled || !onSubmit) return;

    setIsSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      await onSubmit(text);
      setDraft('');
      setSuccessMessage('Advice posted');
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      successTimerRef.current = setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setErrorMessage(err?.message || 'Your advice wasn’t posted. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const Container = embedded ? 'div' : 'section';
  const containerClass = embedded ? 'space-y-4 pb-2' : `${CARD} p-4 sm:p-6 space-y-4`;
  const targetMonthLabel = formatTargetMonth(monthKey);

  return (
    <Container className={containerClass} aria-label={embedded ? undefined : 'Leave monthly advice'}>
      <div>
        {!embedded && (
          <h3 className="card-title">Leave advice</h3>
        )}
        <p className="card-eyebrow mt-0.5">
          {targetMonthLabel ? `For ${targetMonthLabel}, shown` : 'Shown'} on {name ? `${name}'s` : "the owner's"} dashboard
        </p>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt.label}
            type="button"
            onClick={() => handleApplyPrompt(prompt.text)}
            className={`min-h-[44px] sm:min-h-[32px] px-3 sm:px-2.5 py-2 sm:py-1 rounded-full text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.06] shrink-0 transition-colors cursor-pointer ${FOCUS}`}
          >
            {prompt.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <CustomTextarea
          aria-label="Advice note"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (errorMessage) setErrorMessage('');
          }}
          rows={3}
          placeholder="What went well, and what to watch next"
          disabled={disabled || isSubmitting}
        />

        {/* Feedback Alerts */}
        {errorMessage && (
          <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {suggestedNote ? (
            <button
              type="button"
              onClick={handleApplySuggested}
              disabled={disabled || isSubmitting}
              className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-xl text-xs font-semibold text-purple-300 hover:text-purple-200 hover:bg-purple-500/10 transition-colors cursor-pointer ${FOCUS}`}
            >
              <Sparkles size={14} className="text-purple-400" />
              <span>Use suggestion</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="submit"
            disabled={!draft.trim() || disabled || isSubmitting}
            className={`btn-primary min-h-[44px] px-5 rounded-xl text-sm`}
          >
            <Send size={14} />
            <span>{isSubmitting ? 'Posting…' : 'Post advice'}</span>
          </button>
        </div>
      </form>
    </Container>
  );
}
