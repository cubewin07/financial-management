import { useState, useMemo } from 'react';
import BalanceHero from '../components/dashboard/BalanceHero';
import MonthlySpendingChart from '../components/dashboard/MonthlySpendingChart';
import SavingsGoalWidget from '../components/dashboard/SavingsGoalWidget';
import TransactionList from '../components/dashboard/TransactionList';
import SubscriptionWidget from '../components/dashboard/SubscriptionWidget';
import VerdictBlock from '../components/breakdown/VerdictBlock';
import MonthCommentCard from '../components/MonthCommentCard';
import CarryOverCoverCard from '../components/dashboard/CarryOverCoverCard';
import ReceiptReviewBanner from '../components/expenses/ReceiptReviewBanner';
import ReceiptReviewDrawer from '../components/expenses/ReceiptReviewDrawer';
import LoadingState from '../components/shell/LoadingState';
import ErrorState from '../components/shell/ErrorState';
import {
  formatMonthLabel,
  getCategorySideBySideComparison,
  getChartCategoryBreakdown,
  getDailyBurnRate,
  getDailyTrend,
  getForecastInputs,
  getMonthPace,
  getProjectedDailyTrend,
} from '../utils/finance';
import { getMonthRecurringBreakdown } from '../utils/subscriptions';

function DashboardPage({
  effectiveBudget,
  expenses = [],
  monthlyExpenses = [],
  summary = { remaining: 0, totalSpent: 0 },
  previousCarryOver = 0,
  budgetTopUp = 0,
  onAllocateCarryOverToBudget,
  subscriptions = [],
  plannedBillsDue = 0,
  savingsGoals = [],
  currentMonth,
  reviewerMonthComment,
  myReviewers = [],
  onOpenSpendingBreakdown,
  onOpenComments,
  commentCounts,
  defaultCurrency,
  receiptQueue = {},
  loading = false,
  error = null,
  onRetry,
}) {
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);
  const categoryData = useMemo(
    () => getChartCategoryBreakdown(monthlyExpenses),
    [monthlyExpenses]
  );

  const {
    readyReceipts = [],
    pendingCount = 0,
    failedReceipts = [],
    totalReadyAmount = 0,
    pendingStorageSize = '0 MB',
    isApproving = false,
    error: queueError = null,
    clearError: clearQueueError,
    approveReceipt,
    approveAll,
    dismissReceipt,
    dismissFailedReceipt,
  } = receiptQueue;

  const burnRate = useMemo(
    () => getDailyBurnRate(monthlyExpenses, 'current-month'),
    [monthlyExpenses]
  );
  const recurring = useMemo(() => {
    const breakdown = getMonthRecurringBreakdown(monthlyExpenses, subscriptions);
    return {
      ...breakdown,
      // Planned one-off bills are known spending still to come, like the rest of this month's renewals.
      upcomingRecurring: breakdown.upcomingRecurring + plannedBillsDue,
      ...getForecastInputs({ monthExpenses: monthlyExpenses, allExpenses: expenses, monthlyBudget: effectiveBudget }),
    };
  }, [monthlyExpenses, subscriptions, expenses, effectiveBudget, plannedBillsDue]);

  const previousByCategory = useMemo(
    () =>
      Object.fromEntries(
        getCategorySideBySideComparison(monthlyExpenses, 'current-month', null, expenses).map((item) => [item.name, item.prevVal]),
      ),
    [monthlyExpenses, expenses],
  );

  const pace = useMemo(
    () => getMonthPace({ monthlyBudget: effectiveBudget, monthSpent: summary.totalSpent, ...recurring }),
    [effectiveBudget, summary.totalSpent, recurring],
  );

  // Running total so far, then the forecast from today to the end of the month.
  const trend = useMemo(() => {
    const { actualTrend } = getDailyTrend(monthlyExpenses, 'current-month');
    let running = 0;
    const rows = actualTrend.map((day) => {
      running += day.total;
      return { date: day.date, actual: Math.round(running * 100) / 100 };
    });
    const [today, ...ahead] = getProjectedDailyTrend(actualTrend, recurring);
    if (today && rows.length > 0) rows[rows.length - 1].projected = today.total;
    return [...rows, ...ahead.map((day) => ({ date: day.date, projected: day.total }))];
  }, [monthlyExpenses, recurring]);

  if (loading) {
    return <LoadingState message="Loading your dashboard…" />;
  }

  if (error) {
    return <ErrorState title="The dashboard didn’t load" message={error} onRetry={onRetry} />;
  }

  return (
    <div className="stagger-children flex flex-col gap-3.5 sm:gap-6">
      {/* Decoupled Agent Receipt Review Banner */}
      <div className="order-1 sm:order-none empty:hidden">
        <ReceiptReviewBanner
          readyCount={readyReceipts.length}
          totalAmount={totalReadyAmount}
          pendingCount={pendingCount}
          failedReceipts={failedReceipts}
          pendingStorageSize={pendingStorageSize}
          defaultCurrency={defaultCurrency}
          onApproveAll={approveAll}
          onOpenReview={() => setReviewDrawerOpen(true)}
          onDismissFailed={dismissFailedReceipt}
          onDismissError={clearQueueError}
          isApproving={isApproving}
          error={queueError}
        />
      </div>

      {/* The month at a glance: first on every screen size */}
      <div className="order-2 sm:order-none">
        <div className="min-w-0">
          <BalanceHero
            remaining={summary.remaining}
            effectiveBudget={effectiveBudget}
            spent={summary.totalSpent}
            carryOverAmount={previousCarryOver}
            budgetTopUp={budgetTopUp}
            onClick={onOpenSpendingBreakdown}
            defaultCurrency={defaultCurrency}
            trend={trend}
            pace={pace}
            monthName={currentMonth ? formatMonthLabel(currentMonth).split(' ')[0] : 'this month'}
          />
        </div>
      </div>

      {/* What the numbers mean and what to do next */}
      <div className="order-3 sm:order-none">
        <VerdictBlock
          totalSpent={summary.totalSpent}
          effectiveBudget={effectiveBudget}
          burnRate={burnRate}
          period="current-month"
          defaultCurrency={defaultCurrency}
          recurring={recurring}
        />
      </div>

      <div className="order-4 sm:order-none empty:hidden">
        <CarryOverCoverCard
          remaining={summary.remaining}
          budget={effectiveBudget}
          reserve={previousCarryOver}
          onAllocate={onAllocateCarryOverToBudget}
          defaultCurrency={defaultCurrency}
        />
      </div>

      {reviewerMonthComment ? (
        <div className="order-5 sm:order-none">
          <MonthCommentCard
            comment={reviewerMonthComment}
            monthLabel={currentMonth ? formatMonthLabel(currentMonth) : ''}
            myReviewers={myReviewers}
          />
        </div>
      ) : null}

      {/* DOM follows the desktop reading order for keyboard users; phones move Recent Transactions first */}
      <div className="order-6 sm:order-none grid gap-4 sm:gap-6 grid-cols-1 xl:grid-cols-12 items-stretch">
        <div className="order-2 xl:order-none xl:col-span-7 min-w-0 flex flex-col">
          <MonthlySpendingChart data={categoryData} previous={previousByCategory} defaultCurrency={defaultCurrency} />
        </div>
        <div className="order-3 xl:order-none xl:col-span-5 min-w-0 flex flex-col">
          <SavingsGoalWidget goals={savingsGoals} defaultCurrency={defaultCurrency} />
        </div>
        <div className="order-1 xl:order-none xl:col-span-6 min-w-0 flex flex-col">
          <TransactionList
            expenses={monthlyExpenses}
            maxItems={5}
            onOpenComments={onOpenComments}
            commentCounts={commentCounts}
            defaultCurrency={defaultCurrency}
          />
        </div>
        <div className="order-4 xl:order-none xl:col-span-6 min-w-0 flex flex-col">
          <SubscriptionWidget subscriptions={subscriptions || []} defaultCurrency={defaultCurrency} />
        </div>
      </div>

      <ReceiptReviewDrawer
        isOpen={reviewDrawerOpen}
        onClose={() => setReviewDrawerOpen(false)}
        receipts={readyReceipts}
        onApproveReceipt={approveReceipt}
        onDismissReceipt={dismissReceipt}
        defaultCurrency={defaultCurrency}
      />
    </div>
  );
}

export default DashboardPage;
