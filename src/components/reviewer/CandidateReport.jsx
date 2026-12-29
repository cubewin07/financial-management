import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { format, subMonths } from 'date-fns';
import { ArrowLeft, MessageSquarePlus } from 'lucide-react';
import useCandidateReport from '../../hooks/useCandidateReport';
import useComments from '../../hooks/useComments';
import useMediaQuery from '../../hooks/useMediaQuery';
import CommentDrawer from '../comments/CommentDrawer';
import ErrorState from '../shell/ErrorState';
import {
  formatCurrency,
  getMonthPace,
  getProjectedDailyTrend,
  isRecurringExpense,
} from '../../utils/finance';
import { getMonthForecast } from '../../utils/forecast';
import { getTopPlaces } from '../../utils/insights';
import { isValidMonthKey } from '../../utils/carryOver';
import {
  classifyPace,
  findOutliers,
  groupByDay,
  needsReview,
  getSuggestedNote,
  displayName,
  nextUnreviewed,
  REVIEWER_QUICK_REPLIES,
} from '../../utils/reviewInsights';

import BudgetChips from './BudgetChips';
import PeriodSegmented from './PeriodSegmented';
import PaceHeroCard from './PaceHeroCard';
import ReportTabs from './ReportTabs';
import WorthALookStrip from './WorthALookStrip';
import CategoryBar from './CategoryBar';
import FilterBar from './FilterBar';
import TransactionList from './TransactionList';
import AdviceComposer from './AdviceComposer';
import AdviceSheet from './AdviceSheet';
import AdviceHistory from './AdviceHistory';
import ReviewQueueCard from './ReviewQueueCard';
import StatusChip from './StatusChip';
import TopPlaces from '../ui/TopPlaces';
import CumulativeChart from '../charts/CumulativeChart';
import { SeriesKey } from '../charts/ChartTooltip';
import { CHART } from '../charts/chartTheme';
import { getMonthRunningTotals } from '../../utils/monthReport';
import { CARD, ROW, FOCUS } from './styles';

const INITIAL_FILTER = { filterType: 'all', categoryFilter: 'all', searchQuery: '' };
const ALLOWED_PERIODS = ['current-month', 'last-90-days', 'this-year', 'all-time'];
const ALLOWED_TABS = ['overview', 'transactions', 'advice'];

export default function CandidateReport({
  candidate,
  revieweeCandidates = [],
  currentUserId = null,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isDesktop = useMediaQuery('(min-width: 64rem)');

  const rawPeriod = searchParams.get('period');
  const period = ALLOWED_PERIODS.includes(rawPeriod) ? rawPeriod : 'current-month';
  const rawTabParam = searchParams.get('tab');
  const rawTab = ALLOWED_TABS.includes(rawTabParam) ? rawTabParam : null;
  const activeTab = isDesktop && (!rawTab || rawTab === 'overview')
    ? 'transactions'
    : rawTab || (isDesktop ? 'transactions' : 'overview');

  const updateParam = (key, val) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(key, val);
      return next;
    }, { replace: true });
  };

  const handlePeriodChange = (newPeriod) => {
    updateParam('period', newPeriod);
    setFilterState((prev) => ({ ...prev, categoryFilter: 'all' }));
  };

  const handleTabChange = (newTab) => updateParam('tab', newTab);

  // Dynamic current date state that updates on visibility/focus and midnight rollover
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const updateNowIfChanged = () => {
      setNow((prev) => {
        const next = new Date();
        if (
          prev.getFullYear() !== next.getFullYear() ||
          prev.getMonth() !== next.getMonth() ||
          prev.getDate() !== next.getDate()
        ) {
          return next;
        }
        return prev;
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        updateNowIfChanged();
      }
    };

    window.addEventListener('focus', updateNowIfChanged);
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = setInterval(updateNowIfChanged, 60000);

    return () => {
      window.removeEventListener('focus', updateNowIfChanged);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, []);

  const currentMonthKey = useMemo(() => format(now, 'yyyy-MM'), [now]);
  const monthName = useMemo(() => format(now, 'MMMM'), [now]);

  const {
    loading: reportLoading,
    error: reportError,
    refresh: refreshReport,
    defaultCurrency,
    monthlyBudget,
    allExpenses,
    periodExpenses,
    summary,
    categoryData,
    subscriptions,
  } = useCandidateReport({ candidateOwnerId: candidate?.owner_user_id, period, now });

  const {
    monthComments,
    getExpenseComments,
    addCommentToExpense,
    getMonthComments,
    saveReviewerMonthComment,
    refreshComments,
    error: commentsError,
  } = useComments({ userId: candidate?.owner_user_id });

  const [adviceMonthKey, setAdviceMonthKey] = useState(currentMonthKey);
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [adviceSheetOpen, setAdviceSheetOpen] = useState(false);
  const [filterState, setFilterState] = useState(INITIAL_FILTER);

  // Reset transient state when switching candidate
  useEffect(() => {
    setFilterState(INITIAL_FILTER);
    setSelectedExpense(null);
    setAdviceSheetOpen(false);
  }, [candidate?.owner_user_id]);

  // Follow the calendar to a new month without discarding in-progress review state
  useEffect(() => {
    setAdviceMonthKey(currentMonthKey);
  }, [candidate?.owner_user_id, currentMonthKey]);

  // Mark candidate seen after 2s on report view
  useEffect(() => {
    const ownerId = candidate?.owner_user_id;
    if (!ownerId || !currentUserId) return undefined;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(`reviewerHub:lastSeen:${currentUserId}:${ownerId}`, new Date().toISOString());
      } catch { /* ignore */ }
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [candidate?.owner_user_id, currentUserId]);

  const candidateName = displayName(candidate?.owner_email || candidate?.email);

  const currentMonthSpent = useMemo(
    () => (allExpenses || [])
      .filter((e) => e?.date?.startsWith(currentMonthKey))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [allExpenses, currentMonthKey],
  );

  const recurring = useMemo(
    () => getMonthForecast({
      monthExpenses: (allExpenses || []).filter((e) => e?.date?.startsWith(currentMonthKey)),
      allExpenses,
      subscriptions,
      monthlyBudget,
      now,
    }),
    [allExpenses, subscriptions, currentMonthKey, monthlyBudget, now],
  );
  const monthPace = useMemo(
    () => getMonthPace({ monthlyBudget, monthSpent: currentMonthSpent, now, ...recurring }),
    [monthlyBudget, currentMonthSpent, now, recurring],
  );
  const paceStatus = useMemo(
    () => classifyPace({ monthlyBudget, monthSpent: currentMonthSpent, now, ...recurring }),
    [monthlyBudget, currentMonthSpent, now, recurring],
  );
  // The running total so far, last month's, and the forecast from today to month end.
  const runningTotals = useMemo(() => {
    const today = format(now, 'yyyy-MM-dd');
    const rows = getMonthRunningTotals({ expenses: allExpenses, month: currentMonthKey, asOf: today });
    const ahead = new Map(
      getProjectedDailyTrend([{ isoDate: today, total: currentMonthSpent }], recurring, now).map((day) => [day.date, day]),
    );
    return rows.map((row) => {
      const day = ahead.get(row.date);
      return day ? { ...row, projected: day.total, band: day.band || [day.total, day.total] } : row;
    });
  }, [allExpenses, currentMonthKey, now, currentMonthSpent, recurring]);
  const hasRange = runningTotals.some((row) => row.band && row.band[1] > row.band[0]);
  const places = useMemo(() => getTopPlaces(periodExpenses), [periodExpenses]);
  const hasLastMonth = runningTotals[0]?.previous !== null;
  const lastMonthName = format(subMonths(now, 1), 'MMMM');
  const outliers = useMemo(
    () => findOutliers(allExpenses, { monthlyBudget, now }),
    [allExpenses, monthlyBudget, now],
  );

  const filteredExpenses = useMemo(() => {
    let list = periodExpenses || [];
    const { filterType, categoryFilter, searchQuery } = filterState;
    if (filterType === 'needs-review') {
      list = list.filter((exp) => needsReview(exp, getExpenseComments(exp.id), currentUserId));
    } else if (filterType === 'has-comments') {
      list = list.filter((exp) => !isRecurringExpense(exp) && (getExpenseComments(exp.id) || []).length > 0);
    }
    if (categoryFilter !== 'all') {
      list = list.filter((exp) => exp.category === categoryFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((exp) =>
        (exp.note && exp.note.toLowerCase().includes(q)) ||
        (exp.item && exp.item.toLowerCase().includes(q)) ||
        (exp.category && exp.category.toLowerCase().includes(q)) ||
        (exp.payment_method && exp.payment_method.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [periodExpenses, filterState, getExpenseComments, currentUserId]);

  const groupedDays = useMemo(() => groupByDay(filteredExpenses, now), [filteredExpenses, now]);
  const needsReviewCount = useMemo(
    () => (periodExpenses || []).filter((exp) => needsReview(exp, getExpenseComments(exp.id), currentUserId)).length,
    [periodExpenses, getExpenseComments, currentUserId],
  );
  const categories = useMemo(
    () => Array.from(new Set((periodExpenses || []).map((e) => e.category).filter(Boolean))),
    [periodExpenses],
  );

  const topSurge = useMemo(() => outliers.find((o) => o.reason === 'surge'), [outliers]);
  const suggestedNote = useMemo(
    () => getSuggestedNote({ name: candidateName, status: paceStatus, pace: monthPace, topSurge, currency: defaultCurrency }),
    [candidateName, paceStatus, monthPace, topSurge, defaultCurrency],
  );

  const adviceBounds = useMemo(() => {
    const months = [
      currentMonthKey,
      ...(allExpenses || []).map((e) => e?.date?.slice(0, 7)),
      ...Object.keys(monthComments || {}),
    ]
      .filter(isValidMonthKey)
      .sort();
    return { minMonthKey: months[0] || currentMonthKey, maxMonthKey: currentMonthKey };
  }, [allExpenses, monthComments, currentMonthKey]);

  const filterByCategory = (cat) => {
    handleTabChange('transactions');
    setFilterState({ filterType: 'all', categoryFilter: cat, searchQuery: '' });
  };

  const filterByPlace = (place) => {
    handleTabChange('transactions');
    setFilterState({ filterType: 'all', categoryFilter: 'all', searchQuery: place });
  };

  const handleStartReview = () => {
    handleTabChange('transactions');
    setFilterState({ filterType: 'needs-review', categoryFilter: 'all', searchQuery: '' });
  };

  // Next unreviewed expense helper for the comment drawer
  const nextExpense = useMemo(() => {
    if (!selectedExpense) return null;
    return nextUnreviewed(periodExpenses || [], selectedExpense.id, getExpenseComments, currentUserId);
  }, [selectedExpense, periodExpenses, getExpenseComments, currentUserId]);

  if (reportError) return <ErrorState message={reportError} onRetry={refreshReport} />;
  if (commentsError) return <ErrorState message={`Could not load review comments: ${commentsError}`} onRetry={refreshComments} />;

  const isFirstReportLoad = reportLoading && (allExpenses || []).length === 0;
  const reportTabs = isDesktop
    ? [{ id: 'transactions', label: 'Transactions' }, { id: 'advice', label: 'Advice' }]
    : [{ id: 'overview', label: 'Overview' }, { id: 'transactions', label: 'Transactions' }, { id: 'advice', label: 'Advice' }];

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-16 lg:pb-0">
      {/* Sleek, Compact Header Row */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 min-h-[56px]">
          <div className="flex flex-[1_1_15rem] items-center gap-3 min-w-0">
            <Link
              to="/review-hub?view=reviewing"
              aria-label="Back to reviewing budgets"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.05] shrink-0 transition-colors ${FOCUS}`}
            >
              <ArrowLeft size={18} />
            </Link>

            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                <h2 className="page-title break-words">
                  {candidateName}
                </h2>
                <StatusChip status={paceStatus} />
                {reportLoading && !isFirstReportLoad && (
                  <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse shrink-0" title="Refreshing report…" />
                )}
              </div>
              <p className="text-sm text-[var(--on-surface-variant)] [overflow-wrap:anywhere]">
                {candidate.owner_email || 'Shared budget'}
              </p>
            </div>
          </div>

          {/* Action Button: Advise (mobile & tablet only, desktop has permanent AdviceComposer in rail) */}
          <button
            type="button"
            onClick={() => setAdviceSheetOpen(true)}
            className={`lg:hidden btn-secondary min-h-[44px] px-4 rounded-xl text-xs shrink-0`}
          >
            <MessageSquarePlus size={15} />
            <span>Leave advice</span>
          </button>
        </div>

        {/* Budget switcher chips (if more than 1 candidate) */}
        {revieweeCandidates.length > 1 && (
          <BudgetChips candidates={revieweeCandidates} activeId={candidate.owner_user_id} />
        )}
      </header>

      {isFirstReportLoad ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading report">
          <div className={`${CARD} p-6 space-y-4 animate-pulse`}>
            <div className="h-4 w-32 rounded bg-white/10" />
            <div className="h-6 w-64 rounded bg-white/10" />
            <div className="h-2 w-full rounded-full bg-white/10" />
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="h-10 rounded bg-white/10" />
              <div className="h-10 rounded bg-white/10" />
              <div className="h-10 rounded bg-white/10" />
            </div>
          </div>
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className={`${ROW} h-14 px-4 animate-pulse bg-white/[0.04]`} />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Streamlined Monthly Pace Hero Card */}
          <PaceHeroCard
            name={candidateName}
            monthLabel={monthName}
            pace={monthPace}
            status={paceStatus}
            currency={defaultCurrency}
          >
            {currentMonthSpent > 0 && (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)] mb-1">
                  <span className="font-semibold text-[var(--on-surface)]">Running total</span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1.5"><SeriesKey color={CHART.spend} /> {monthName}</span>
                    {hasLastMonth && <span className="inline-flex items-center gap-1.5"><SeriesKey color={CHART.compare} /> {lastMonthName}</span>}
                    <span className="inline-flex items-center gap-1.5"><SeriesKey color={CHART.spend} dashed /> Forecast</span>
                    {hasRange && <span className="inline-flex items-center gap-1.5"><SeriesKey color={CHART.spend} kind="band" /> Likely range</span>}
                  </span>
                </div>
                <div className="h-44 sm:h-52">
                  <CumulativeChart
                    data={runningTotals}
                    currency={defaultCurrency}
                    limit={monthlyBudget}
                    isMonth
                    series={[
                      ...(hasLastMonth ? [{ key: 'previous', label: `by this day in ${lastMonthName}`, color: CHART.compare }] : []),
                      { key: 'projected', label: 'forecast', color: CHART.spend, dashed: true },
                      { key: 'actual', label: 'spent', color: CHART.spend, area: true },
                    ]}
                    summary={`Running total for ${monthName}, reaching ${formatCurrency(currentMonthSpent, defaultCurrency)}.`}
                  />
                </div>
              </div>
            )}
          </PaceHeroCard>

          {/* Sticky Tab Bar (Single sticky bar) */}
          <ReportTabs
            tabs={reportTabs}
            value={activeTab}
            onChange={handleTabChange}
            needsReviewCount={needsReviewCount}
          />

          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 lg:items-start">
            <div
              id={`panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`tab-${activeTab}`}
              className="min-w-0 space-y-5"
            >
              {!isDesktop && activeTab === 'overview' && (
                <div className="space-y-5">
                  {/* Top Call to Action for Reviewers */}
                  <ReviewQueueCard
                    needsReviewCount={needsReviewCount}
                    onStartReview={handleStartReview}
                  />

                  {/* Outlier alerts */}
                  <WorthALookStrip
                    items={outliers}
                    currency={defaultCurrency}
                    onOpenExpense={setSelectedExpense}
                    onOpenCategory={filterByCategory}
                  />

                  {/* Category Spending with Period Filter Right Above */}
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <span className="text-sm font-semibold text-[var(--on-surface)]">Show</span>
                      <PeriodSegmented value={period} onChange={handlePeriodChange} layoutId="mainPeriodPill" />
                    </div>

                    <CategoryBar
                      data={categoryData}
                      total={summary.totalSpent}
                      currency={defaultCurrency}
                      onSelect={filterByCategory}
                    />
                    <TopPlaces title="Top places" places={places} limit={5} defaultCurrency={defaultCurrency} selected={filterState.searchQuery} onSelect={filterByPlace} />
                  </div>
                </div>
              )}

              {activeTab === 'transactions' && (
                <div className="space-y-4">
                  {/* Period control right above transaction filter (mobile/tablet; desktop uses right rail) */}
                  <div className="flex lg:hidden flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1">
                    <span className="text-sm font-semibold text-[var(--on-surface)]">Show</span>
                    <PeriodSegmented value={period} onChange={handlePeriodChange} layoutId="mainPeriodPill" />
                  </div>

                  <FilterBar
                    state={filterState}
                    onChange={setFilterState}
                    categories={categories}
                    needsReviewCount={needsReviewCount}
                  />

                  <TransactionList
                    groups={groupedDays}
                    getComments={getExpenseComments}
                    onOpenExpense={setSelectedExpense}
                    currency={defaultCurrency}
                    hasFilters={
                      filterState.filterType !== 'all' ||
                      filterState.categoryFilter !== 'all' ||
                      Boolean(filterState.searchQuery.trim())
                    }
                    resetKey={`${period}-${filterState.filterType}-${filterState.categoryFilter}-${filterState.searchQuery}`}
                    onClearFilters={() => setFilterState(INITIAL_FILTER)}
                  />
                </div>
              )}

              {activeTab === 'advice' && (
                <div className="space-y-5">
                  {!isDesktop && (
                    <AdviceComposer
                      onSubmit={(text) => saveReviewerMonthComment(currentMonthKey, text, 'reviewer')}
                      suggestedNote={suggestedNote}
                      name={candidateName}
                      monthKey={currentMonthKey}
                    />
                  )}
                  <AdviceHistory
                    notes={getMonthComments(adviceMonthKey)}
                    name={candidateName}
                    monthKey={adviceMonthKey}
                    onMonthChange={setAdviceMonthKey}
                    bounds={adviceBounds}
                    currentUserId={currentUserId}
                  />
                </div>
              )}
            </div>

            {/* Desktop Sticky Rail */}
            <aside className="hidden lg:block lg:sticky lg:top-6 space-y-5">
              <ReviewQueueCard
                needsReviewCount={needsReviewCount}
                onStartReview={handleStartReview}
              />

              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--on-surface)]">Show</span>
                  <PeriodSegmented value={period} onChange={handlePeriodChange} layoutId="railPeriodPill" />
                </div>
                <WorthALookStrip
                  items={outliers}
                  currency={defaultCurrency}
                  onOpenExpense={setSelectedExpense}
                  onOpenCategory={filterByCategory}
                />
              </div>

              <CategoryBar
                data={categoryData}
                total={summary.totalSpent}
                currency={defaultCurrency}
                onSelect={filterByCategory}
              />

              <TopPlaces title="Top places" places={places} limit={5} defaultCurrency={defaultCurrency} selected={filterState.searchQuery} onSelect={filterByPlace} />

              <AdviceComposer
                onSubmit={(text) => saveReviewerMonthComment(currentMonthKey, text, 'reviewer')}
                suggestedNote={suggestedNote}
                name={candidateName}
                monthKey={currentMonthKey}
              />
            </aside>
          </div>
        </>
      )}

      {/* Advice Bottom Sheet Modal */}
      <AdviceSheet
        open={adviceSheetOpen}
        onClose={() => setAdviceSheetOpen(false)}
        onSubmit={(text) => saveReviewerMonthComment(currentMonthKey, text, 'reviewer')}
        suggestedNote={suggestedNote}
        name={candidateName}
        monthKey={currentMonthKey}
      />

      {/* Expense Comment Drawer with One-Tap Quick Replies and Next Unreviewed */}
      <CommentDrawer
        open={Boolean(selectedExpense)}
        onClose={() => setSelectedExpense(null)}
        expense={selectedExpense}
        comments={selectedExpense ? getExpenseComments(selectedExpense.id) : []}
        onSubmitComment={(body) => selectedExpense && addCommentToExpense(selectedExpense.id, body, 'reviewer')}
        role="reviewer"
        currency={defaultCurrency}
        quickReplies={REVIEWER_QUICK_REPLIES}
        hasNextExpense={Boolean(nextExpense)}
        onNextExpense={() => setSelectedExpense(nextExpense)}
      />
    </div>
  );
}
