import { useState, useMemo } from 'react';
import { format, parseISO, formatDistanceToNow, isValid, addMonths, subMonths } from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  ArrowRight,
} from 'lucide-react';
import { formatCurrency, formatShortDate } from '../../utils/finance';
import { getReviewerFeedback, resolveAuthorName } from '../../utils/reviewInsights';
import { CategoryTile } from '../ui/CategoryIcon';
import { CARD, ROW, FOCUS } from './styles';

export default function OwnerFeedback({
  expenses = [],
  expenseComments = {},
  monthComments = {},
  myReviewers = [],
  onOpenExpenseComments,
  defaultCurrency = 'NZD',
}) {
  const now = useMemo(() => new Date(), []);
  const currentMonthKey = useMemo(() => format(now, 'yyyy-MM'), [now]);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);

  const selectedMonthDate = useMemo(() => {
    if (!selectedMonthKey) return now;
    const parsed = parseISO(`${selectedMonthKey}-01`);
    return isValid(parsed) ? parsed : now;
  }, [selectedMonthKey, now]);
  const monthTitle = useMemo(() => format(selectedMonthDate, 'MMMM yyyy'), [selectedMonthDate]);

  // Extract all months that have notes
  const availableMonths = useMemo(() => {
    const set = new Set([currentMonthKey, ...Object.keys(monthComments || {})]);
    return Array.from(set).sort();
  }, [currentMonthKey, monthComments]);

  const canGoPrev = availableMonths.length > 0 && selectedMonthKey > availableMonths[0];
  const canGoNext = selectedMonthKey < currentMonthKey;

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    setSelectedMonthKey(format(subMonths(selectedMonthDate, 1), 'yyyy-MM'));
  };

  const handleNextMonth = () => {
    if (!canGoNext) return;
    setSelectedMonthKey(format(addMonths(selectedMonthDate, 1), 'yyyy-MM'));
  };

  // Get reviewer monthly notes for selected month
  const activeMonthNotes = useMemo(() => {
    const notes = monthComments?.[selectedMonthKey] || [];
    return notes
      .filter((n) => n && n.author_role === 'reviewer')
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  }, [monthComments, selectedMonthKey]);

  // Expenses with reviewer feedback
  const feedbackExpenses = useMemo(() => {
    return getReviewerFeedback(expenses, expenseComments, myReviewers);
  }, [expenses, expenseComments, myReviewers]);

  return (
    <div className="space-y-6">
      {/* Monthly Advice Card */}
      <section className={`${CARD} p-5 sm:p-6 space-y-4`} aria-label="Monthly advice from reviewers">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="card-title">Advice from your reviewers</h3>

          {/* Month Switcher */}
          <div className="flex items-center gap-1 bg-[#0e1311]/80 rounded-xl p-0.5 border border-white/[0.05] shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={!canGoPrev}
              aria-label="Previous month"
              className={`w-11 h-11 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer ${FOCUS}`}
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-sm font-semibold text-slate-200 px-1.5 select-none">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={!canGoNext}
              aria-label="Next month"
              className={`w-11 h-11 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer ${FOCUS}`}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {activeMonthNotes.length > 0 ? (
          <div className="space-y-2.5">
            {activeMonthNotes.map((note) => {
              const reviewerTitle = resolveAuthorName(note, myReviewers, 'Reviewer');
              let timeAgo = '';
              if (note.created_at) {
                const parsed = new Date(note.created_at);
                if (!Number.isNaN(parsed.getTime())) {
                  try {
                    timeAgo = formatDistanceToNow(parsed, { addSuffix: true });
                  } catch {
                    timeAgo = '';
                  }
                }
              }

              return (
                <div
                  key={note.id}
                  className="p-4 rounded-2xl bg-[#b8893a]/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-purple-300">
                      {reviewerTitle}
                    </span>
                    <span className="text-[11px] text-slate-400">{timeAgo}</span>
                  </div>
                  <p className="text-sm text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                    {note.body}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={`${ROW} p-5 text-center text-xs text-slate-400 space-y-1`}>
            <p>No reviewer notes for {monthTitle}.</p>
            <p className="text-[11px] text-slate-400">
              What they write about your month shows up here.
            </p>
          </div>
        )}
      </section>

      {/* Expenses with Comments Section */}
      <section className={`${CARD} p-4 sm:p-6 space-y-2`} aria-label="Reviewer comments on individual transactions">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="card-title">Comments on your expenses</h3>
            <p className="card-eyebrow mt-0.5">Select one to reply</p>
          </div>
        </div>

        {feedbackExpenses.length > 0 ? (
          <div className="ruled-list">
            {feedbackExpenses.map(({ expense, latestComment, reviewerName, commentCount }) => {
              let timeAgo = '';
              if (latestComment.created_at) {
                const parsed = new Date(latestComment.created_at);
                if (!Number.isNaN(parsed.getTime())) {
                  try {
                    timeAgo = formatDistanceToNow(parsed, { addSuffix: true });
                  } catch {
                    timeAgo = '';
                  }
                }
              }

              return (
                <button
                  key={expense.id}
                  type="button"
                  onClick={() => onOpenExpenseComments && onOpenExpenseComments(expense)}
                  className={`w-full text-left py-3 sm:py-4 block hover:bg-white/[0.03] cursor-pointer group ${FOCUS}`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryTile category={expense.category} />
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold text-white truncate">
                          {expense.item || expense.note || 'Expense'}
                        </span>
                        <span className="block text-xs text-slate-400 truncate">
                          {expense.category || 'Other'}, {formatShortDate(expense.date)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="block text-sm font-bold text-white tabular-nums">
                        {formatCurrency(expense.amount, defaultCurrency)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-purple-300 font-medium">
                        <MessageCircle size={12} />
                        <span>{commentCount}</span>
                      </span>
                    </div>
                  </div>

                  {/* Reviewer Comment Bubble Preview */}
                  <div className="p-2.5 rounded-xl bg-white/[0.04] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-purple-300 block truncate">
                        {reviewerName}{timeAgo ? `, ${timeAgo}` : ''}
                      </span>
                      <p className="text-sm text-slate-200 line-clamp-2 mt-0.5">
                        {latestComment.body}
                      </p>
                    </div>
                    <ArrowRight size={14} className="text-slate-400 group-hover:text-purple-300 transition-colors shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className={`${ROW} p-6 text-center text-xs text-slate-400 space-y-1`}>
            <p>No reviewer comments on your transactions yet.</p>
            <p className="text-[11px] text-slate-400">
              Questions about a purchase show up here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
