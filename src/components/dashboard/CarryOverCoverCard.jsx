import { useEffect, useState } from 'react';
import { CustomNumberInput } from '../ui/forms';
import { formatCurrency, roundCurrency } from '../../utils/finance';

// Carry-over never tops up the budget by itself: this appears once the budget has run out.
export default function CarryOverCoverCard({ remaining = 0, budget = 0, reserve = 0, onAllocate, defaultCurrency = 'NZD' }) {
  const safeReserve = roundCurrency(reserve);
  const overBy = Math.max(0, -remaining);
  const rawSuggested = overBy > 0 ? Math.min(overBy, safeReserve) : safeReserve;
  const suggested = roundCurrency(rawSuggested);
  const [amount, setAmount] = useState(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Only surface once a positive budget is exhausted or exceeded.
  const isOutOfBudget = budget > 0 && remaining <= 0;
  const isVisible = isOutOfBudget && safeReserve > 0 && Boolean(onAllocate);

  useEffect(() => {
    if (!isVisible) {
      setAmount(null);
      setError('');
    }
  }, [isVisible]);

  if (!isVisible) return null;

  const value = amount ?? String(suggested);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    const rawMoved = Number(value);
    const moved = Number.isFinite(rawMoved) ? roundCurrency(rawMoved) : 0;
    if (!Number.isFinite(rawMoved) || moved <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (moved > safeReserve) {
      setError(`You only have ${formatCurrency(safeReserve, defaultCurrency)} in carry-over.`);
      return;
    }
    setError('');
    setIsSaving(true);
    try {
      const saved = await onAllocate(moved);
      if (saved === false) {
        setError('Could not move your carry-over. Try again.');
        return;
      }
      setAmount(null);
    } catch {
      setError('Could not move your carry-over. Try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="glass-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end gap-3">
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className="min-w-0">
          <h3 className="card-title">
            {overBy > 0 ? `You're ${formatCurrency(overBy, defaultCurrency)} over budget` : 'Your budget is used up'}
          </h3>
          <p className="text-sm text-slate-400 mt-0.5">
            You have {formatCurrency(safeReserve, defaultCurrency)} in carry-over. Move some into this month if you need it.
          </p>
          {error && (
            <p id="carry-over-cover-error" role="alert" className="text-xs text-rose-300 mt-1">
              {error}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-end gap-2 shrink-0">
        <div className="flex-1 sm:w-32">
          <CustomNumberInput
            label="Amount to move"
            currency={defaultCurrency}
            value={value}
            onChange={(e) => {
              setAmount(e.target.value);
              if (error) setError('');
            }}
            showStepper={false}
            hasError={Boolean(error)}
            aria-describedby={error ? 'carry-over-cover-error' : undefined}
          />
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="btn-secondary h-11 min-h-[44px] px-4 rounded-xl text-sm whitespace-nowrap shrink-0"
        >
          {isSaving ? 'Moving…' : 'Move to budget'}
        </button>
      </div>
    </form>
  );
}
