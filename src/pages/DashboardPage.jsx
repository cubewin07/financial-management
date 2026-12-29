import { useState, useMemo } from 'react';
import BalanceHero from '../components/dashboard/BalanceHero';
import MonthlySpendingChart from '../components/dashboard/MonthlySpendingChart';
import SavingsGoalWidget from '../components/dashboard/SavingsGoalWidget';
import TransactionList from '../components/dashboard/TransactionList';
import SubscriptionWidget from '../components/dashboard/SubscriptionWidget';
import WeekCard from '../components/dashboard/WeekCard';
import MonthCommentCard from '../components/MonthCommentCard';
import CarryOverCoverCard from '../components/dashboard/CarryOverCoverCard';
import ReceiptReviewBanner from '../components/expenses/ReceiptReviewBanner';
import ReceiptReviewDrawer from '../components/expenses/ReceiptReviewDrawer';
import LoadingState from '../components/shell/LoadingState';
import ErrorState from '../components/shell/ErrorState';
import {
  formatMonthLabel,
  getChartCategoryBreakdown,
  getDailyBurnRate,
  getDailyTrend,
  getProjectedDailyTrend,
} from '../utils/finance';
import { getMonthForecast } from '../utils/forecast';
import { getExpectedBills } from '../utils/repeatingBills';
import { getCategoryOutlook } from '../utils/insights';
import { getMonthVerdict } from '../utils/monthVerdict';

const NO_BILLS = [];

function DashboardPage({
  effectiveBudget,
  expenses = [],
  monthlyExpenses = [],
  summary = { remaining: 0, totalSpent: 0 },
  previousCarryOver = 0,
  budgetTopUp = 0,
  onAllocateCarryOverToBudget,
  subscriptions = [],
  plannedBills = NO_BILLS,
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
  const recurring = useMemo(
    () => getMonthForecast({ monthExpenses: monthlyExpenses, allExpenses: expenses, subscriptions, plannedBills, monthlyBudget: effectiveBudget }),
    [monthlyExpenses, subscriptions, expenses, effectiveBudget, plannedBills],
  );

  const expectedBills = useMemo(() => getExpectedBills(expenses, { subscriptions, plannedBills }), [expenses, subscriptions, plannedBills]);

  // What each category has usually reached by this day of the month, over the last three months.
  const usualByNow = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(getCategoryOutlook({ monthExpenses: monthlyExpenses, allExpenses: expenses, monthlyBudget: effectiveBudget })).map(([name, item]) => [name, item.usualByNow]),
      ),
    [monthlyExpenses, expenses, effectiveBudget],
  );

  const verdict = useMemo(
    () => getMonthVerdict({ totalSpent: summary.totalSpent, effectiveBudget, burnRate, recurring, currency: defaultCurrency || 'NZD' }),
    [summary.totalSpent, effectiveBudget, burnRate, recurring, defaultCurrency],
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
    if (today && rows.length > 0) Object.assign(rows[rows.length - 1], { projected: today.total, band: [today.total, today.total] });
    return [...rows, ...ahead.map((day) => ({ date: day.date, projected: day.total, band: day.band }))];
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
            verdict={verdict}
            monthName={currentMonth ? formatMonthLabel(currentMonth).split(' ')[0] : 'this month'}
          />
        </div>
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
          <MonthlySpendingChart
            data={categoryData}
            previous={usualByNow}
            previousLabel="usually by now"
            previousNote="The white mark is what you usually spend by now"
            differenceNoun="usual by now"
            month={currentMonth}
            defaultCurrency={defaultCurrency}
          />
        </div>
        <div className="order-3 xl:order-none xl:col-span-5 min-w-0 flex flex-col gap-4 sm:gap-6">
          <WeekCard expenses={expenses} defaultCurrency={defaultCurrency} />
          <div className="flex-1">
            <SavingsGoalWidget goals={savingsGoals} defaultCurrency={defaultCurrency} />
          </div>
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
          <SubscriptionWidget subscriptions={subscriptions || []} plannedBills={plannedBills} expectedBills={expectedBills} defaultCurrency={defaultCurrency} />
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
