import { Link } from 'react-router-dom';
import { MessageSquareQuote, ArrowRight } from 'lucide-react';
import { resolveAuthorName } from '../utils/reviewInsights';

function MonthCommentCard({ comment, monthLabel = '', myReviewers = [] }) {
  if (!comment || !comment.body) {
    return null;
  }

  const authorName = resolveAuthorName(comment, myReviewers, 'Your Reviewer');

  return (
    <section aria-label="Advice from your reviewer" className="glass-card p-4 sm:p-5 flex items-start gap-3 sm:gap-4">
      <span className="w-10 h-10 rounded-xl bg-[color-mix(in_srgb,var(--info)_16%,transparent)] text-[var(--info)] flex items-center justify-center shrink-0" aria-hidden="true">
        <MessageSquareQuote size={18} />
      </span>
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-sm sm:text-base text-[var(--on-surface)] line-clamp-3 text-pretty">{comment.body}</p>
          <p className="text-xs text-[var(--on-surface-variant)] mt-1">
            {authorName}
            {monthLabel ? `, on ${monthLabel}` : ''}
          </p>
        </div>
        <Link
          to="/review-hub?view=mine"
          className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-[36px] -ml-2 px-2 rounded-lg text-sm font-semibold text-[var(--primary)] hover:bg-white/[0.05] transition-colors shrink-0"
        >
          Read and reply <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export default MonthCommentCard;
