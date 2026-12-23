import { CheckCircle2 } from 'lucide-react';
import { CARD } from './styles';

/** How many expenses are waiting for a look, and the way into them. */
export default function ReviewQueueCard({ needsReviewCount = 0, onStartReview }) {
  if (needsReviewCount <= 0) {
    return (
      <div className={`${CARD} p-4 sm:p-5 flex items-center gap-3`}>
        <CheckCircle2 size={18} className="text-emerald-300 shrink-0" aria-hidden="true" />
        <p className="text-sm text-[var(--on-surface)]">You have looked at every expense in this period.</p>
      </div>
    );
  }

  return (
    <div className={`${CARD} p-4 sm:p-5`}>
      <h3 className="card-title">
        {needsReviewCount} expense{needsReviewCount === 1 ? '' : 's'} to review
      </h3>
      <p className="card-eyebrow mt-0.5">No reviewer has commented on {needsReviewCount === 1 ? 'it' : 'these'} yet</p>
      <button type="button" onClick={onStartReview} className="btn-primary mt-4 w-full min-h-[44px] rounded-xl text-sm">
        Start review
      </button>
    </div>
  );
}
