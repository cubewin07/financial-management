import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState, useCallback, lazy, Suspense } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import CommentDrawer from './components/comments/CommentDrawer';
import useCarryOver from './hooks/useCarryOver';
import useComments from './hooks/useComments';
import useSubscriptions from './hooks/useSubscriptions';
import useUserSettings from './hooks/useUserSettings';
import useSavingsGoals from './hooks/useSavingsGoals';
import AddExpenseModal from './components/AddExpenseModal';
import BankImportModal from './components/expenses/BankImportModal';
import { FileUp } from 'lucide-react';
import PasswordRecoveryModal from './components/auth/PasswordRecoveryModal';
import DashboardPage from './pages/DashboardPage';
import LoadingState from './components/shell/LoadingState';
import DatabasePausedBanner from './components/shell/DatabasePausedBanner';

// Lazy-loaded routes to minimize initial mobile bundle size
const SpendingBreakdownPage = lazy(() => import('./pages/SpendingBreakdownPage'));
const SubscriptionsPage = lazy(() => import('./pages/SubscriptionsPage'));
const SavingsGoalsPage = lazy(() => import('./pages/SavingsGoalsPage'));
const BudgetSettingsPage = lazy(() => import('./pages/BudgetSettingsPage'));
const InvestmentsPage = lazy(() => import('./pages/InvestmentsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'));
const MonthReportPage = lazy(() => import('./pages/MonthReportPage'));
const SplitsPage = lazy(() => import('./pages/SplitsPage'));
const ReviewerHubPage = lazy(() => import('./pages/ReviewerHubPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

import AppShell from './components/shell/AppShell';
import { useAuth } from './components/auth/AuthGuard';
import {
  computePeriodBudget,
  getCurrentMonthExpenses,
  getFinanceSummary,
  getExpensesForPeriod,
  sortExpenses,
} from './utils/finance';
import { getTotalSubscriptionBurden, mergeSubscriptionOccurrences } from './utils/subscriptions';
import { getBudgetAlerts } from './utils/budgetAlerts';
import { getAverageMonthlySpend, getCashFlow } from './utils/insights';
import { withConvertedAmounts, withConvertedGoalAmounts } from './utils/exchangeRates';
import { allocateCarryOverToGoal } from './utils/carryOver';
import useExchangeRates from './hooks/useExchangeRates';
import useExpenses from './hooks/useExpenses';

import useMembership from './hooks/useMembership';
import useReceiptQueue from './hooks/useReceiptQueue';
import useUserRows from './hooks/useUserRows';
import { countUnreadFeedback } from './utils/reviewInsights';
import { getAverageLeftover } from './utils/goalPlan';
import { getUsualCategorySpending } from './utils/monthReport';

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuth();
  
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [bankImportOpen, setBankImportOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState('current-month');
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [selectedExpense, setSelectedExpense] = useState(null);
  

  const authUserId = session?.user?.id || '';
  const {
    expenses: supabaseExpenses,
    loading: expensesLoading,
    error: supabaseError,
    addExpenses,
    deleteExpense,
  } = useExpenses({ userId: authUserId });
  const {
    myReviewers,
    revieweeCandidates,
    addReviewer,
    removeReviewer,
    refreshMembership,
    accessLoading,
    error: membershipError,
  } = useMembership({ sessionUserId: authUserId });


  const {
    subscriptions: rawSubscriptions,
    allSubscriptions,
    isLoaded: subscriptionsLoaded,
    addSubscription,
    toggleSubscription,
    updateSubscription,
    removeSubscription,
    error: subscriptionsError,
  } = useSubscriptions({
    userId: authUserId,
  });

  const {
    settings: userSettings,
    isLoading: userSettingsLoading,
    error: userSettingsError,
    isHydrated: userSettingsHydrated,
    updateUserSettings,
  } = useUserSettings({
    userId: authUserId,
  });

  const { rates: exchangeRates, ready: exchangeRatesReady } = useExchangeRates();
  const budgetCurrency = userSettings?.default_currency || 'NZD';
  const subscriptions = useMemo(
    () => withConvertedAmounts(rawSubscriptions, budgetCurrency, exchangeRates),
    [rawSubscriptions, budgetCurrency, exchangeRates],
  );
  // Includes removed subscriptions, whose recent charges stay in history.
  const billingSubscriptions = useMemo(
    () => withConvertedAmounts(allSubscriptions, budgetCurrency, exchangeRates),
    [allSubscriptions, budgetCurrency, exchangeRates],
  );
  const totalMonthlyBurden = useMemo(() => getTotalSubscriptionBurden(subscriptions), [subscriptions]);

  const {
    goals: savingsGoals,
    addGoal: handleAddGoal,
    deleteGoal: handleDeleteGoal,
    addDeposit: handleAddDeposit,
    loading: savingsGoalsLoading,
    loadError: savingsGoalsLoadError,
    error: savingsGoalsError,
  } = useSavingsGoals({
    userId: authUserId,
  });
  const convertedGoals = useMemo(
    () => withConvertedGoalAmounts(savingsGoals, budgetCurrency, exchangeRates),
    [savingsGoals, budgetCurrency, exchangeRates],
  );

  const monthlyBudget = Number(userSettings?.monthly_budget) || 0;

  const expenses = useMemo(() => {
    return sortExpenses(mergeSubscriptionOccurrences(supabaseExpenses, billingSubscriptions));
  }, [supabaseExpenses, billingSubscriptions]);

  const {
    snapshots,
    effectiveBudget,
    previousCarryOver,
    currentMonth,
    categoryLimits,
    updateCategoryLimits,
    allocateCarryOver,
    refundCarryOver,
    carryOver,
    budgetTopUp,
    allocateCarryOverToBudget,
    error: carryOverError,
  } = useCarryOver({
    expenses,
    baseBudget: monthlyBudget,
    userId: authUserId,
    canCloseMonths:
      !accessLoading &&
      !expensesLoading &&
      !supabaseError &&
      subscriptionsLoaded &&
      !subscriptionsError &&
      !userSettingsLoading &&
      !userSettingsError &&
      exchangeRatesReady,
  });

  const handleAllocateCarryOver = (goalId, amount) =>
    allocateCarryOverToGoal({
      amount,
      goal: convertedGoals.find((goal) => String(goal.id) === String(goalId)),
      carryOver,
      budgetCurrency,
      rates: exchangeRates,
      ratesReady: exchangeRatesReady,
      takeFromCarryOver: allocateCarryOver,
      depositToGoal: handleAddDeposit,
      refundToCarryOver: refundCarryOver,
    });

  const {
    expenseComments,
    monthComments,
    commentCounts,
    getExpenseComments,
    addCommentToExpense,
    getReviewerMonthComment,
    saveReviewerMonthComment,
    error: commentsError,
  } = useComments({
    userId: authUserId,
  });

  const [ownerSeenIso, setOwnerSeenIso] = useState(null);

  useEffect(() => {
    setSelectedExpense(null);
    setAddExpenseOpen(false);
    try {
      setOwnerSeenIso(authUserId ? localStorage.getItem(`reviewerHub:ownerSeen:${authUserId}`) : null);
    } catch {
      setOwnerSeenIso(null);
    }
  }, [authUserId]);

  const markOwnerFeedbackSeen = useCallback(() => {
    const nowIso = new Date().toISOString();
    try {
      localStorage.setItem(`reviewerHub:ownerSeen:${authUserId}`, nowIso);
    } catch { /* ignore */ }
    setOwnerSeenIso(nowIso);
  }, [authUserId]);

  const unreadFeedbackCount = useMemo(() => {
    // Ignore any comments left by the user themselves.
    return countUnreadFeedback({
      expenseComments,
      monthComments,
      seenIso: ownerSeenIso,
      currentUserId: authUserId,
    });
  }, [expenseComments, monthComments, ownerSeenIso, authUserId]);

  const monthlyExpenses = getCurrentMonthExpenses(expenses);
  const summary = getFinanceSummary(monthlyExpenses, effectiveBudget);
  const periodExpenses = getExpensesForPeriod(expenses, selectedPeriod, customRange);

  const periodBudget = useMemo(() => {
    return computePeriodBudget({
      period: selectedPeriod,
      monthlyBudget,
      effectiveBudget,
      customRange,
      monthsCount: snapshots?.length || 1,
      expenses,
    });
  }, [selectedPeriod, effectiveBudget, monthlyBudget, customRange, snapshots, expenses]);

  const periodSummary = getFinanceSummary(
    periodExpenses,
    periodBudget,
  );

  const currentCategoryLimits = useMemo(() => {
    if (categoryLimits && Object.keys(categoryLimits).length > 0) return categoryLimits;
    if (!snapshots || snapshots.length === 0) return {};
    const currentSnapshot = snapshots.find((s) => s.month === currentMonth);
    return currentSnapshot?.category_limits || snapshots[0]?.category_limits || {};
  }, [categoryLimits, snapshots, currentMonth]);

  const plannedBills = useUserRows('planned_bills', authUserId, { orderBy: 'due_date', ascending: true });
  const incomeLog = useUserRows('income_entries', authUserId, { orderBy: 'received_on' });
  const averageLeftover = useMemo(
    () => getAverageLeftover({ expenses, incomeEntries: incomeLog.rows, currentMonth }),
    [expenses, incomeLog.rows, currentMonth],
  );
  const usualSpending = useMemo(() => getUsualCategorySpending({ expenses, currentMonth }), [expenses, currentMonth]);
  const expenseSplits = useUserRows('expense_splits', authUserId, { orderBy: 'date' });

  const usualMonthlySpend = useMemo(() => getAverageMonthlySpend({ expenses, currentMonth }), [expenses, currentMonth]);
  const cashFlow = useMemo(
    () => getCashFlow({ expenses, incomeEntries: incomeLog.rows, currentMonth }),
    [expenses, incomeLog.rows, currentMonth],
  );
  const budgetAlerts = useMemo(
    () =>
      getBudgetAlerts({
        monthExpenses: getCurrentMonthExpenses(expenses),
        allExpenses: expenses,
        monthlyBudget: effectiveBudget,
        categoryLimits: currentCategoryLimits,
        currency: budgetCurrency,
        subscriptions: billingSubscriptions,
        plannedBills: plannedBills.rows,
      }),
    [expenses, effectiveBudget, currentCategoryLimits, budgetCurrency, billingSubscriptions, plannedBills.rows],
  );

  const selectedExpenseComments = selectedExpense ? getExpenseComments(selectedExpense.id) : [];
  const reviewerMonthComment = getReviewerMonthComment(currentMonth);



  const handleAddExpense = async (expenseOrExpenses) => {
    const added = await addExpenses(expenseOrExpenses);
    setAddExpenseOpen(false);
    return added;
  };

  // A shared cost records only the user's share as an expense; the rest becomes a balance.
  const handleAddSplit = async ({ description, person, total, myShare, balance, category, date }) => {
    let expenseId = null;
    if (myShare > 0) {
      try {
        const [added] = await addExpenses({ amount: myShare, category, date, note: `${description} (split with ${person})` });
        expenseId = added?.id ?? null;
      } catch {
        return null; // useExpenses reports the error
      }
    }
    const split = await expenseSplits.add({ description, person, total, amount: balance, date, expense_id: expenseId });
    // Without the split the share would be an expense with no balance; take it back out.
    if (!split && expenseId !== null) await deleteExpense(expenseId);
    return split;
  };

  const handleSettleSplits = async (ids) => {
    const settledAt = new Date().toISOString();
    for (const id of ids) {
      if (!(await expenseSplits.update(id, { settled_at: settledAt }))) return;
    }
  };

  // Paying a planned bill records it as today's expense, then drops it from the plan.
  const handlePayPlannedBill = async (bill) => {
    try {
      await addExpenses({ amount: bill.amount, category: bill.category, note: bill.name });
    } catch {
      return; // useExpenses reports the error
    }
    await plannedBills.remove(bill.id);
  };

  const {
    readyReceipts,
    pendingCount,
    failedReceipts,
    totalReadyAmount,
    pendingStorageBytes,
    pendingStorageSize,
    isApproving: isApprovingReceipts,
    error: receiptQueueError,
    clearError: clearReceiptQueueError,
    approveReceipt,
    approveAll: approveAllReceipts,
    dismissReceipt,
    dismissFailedReceipt,
    refreshQueue,
  } = useReceiptQueue({
    userId: authUserId,
    onExpensesAdded: handleAddExpense,
  });

  const activeSupabaseError =
    supabaseError ||
    subscriptionsError ||
    carryOverError ||
    commentsError ||
    membershipError ||
    userSettingsError ||
    savingsGoalsError ||
    receiptQueueError;

  const canDeleteExpense = (expense) => {
    const userId = session?.user?.id;
    return Boolean(userId && expense?.user_id === userId);
  };

  const handleDeleteExpense = async (expenseId) => {
    if (await deleteExpense(expenseId)) {
      setSelectedExpense((current) => (current?.id === expenseId ? null : current));
    }
  };

  const handleAddSubscription = async (input) => {
    return addSubscription(input);
  };

  const handleToggleSubscription = async (subscriptionId) => {
    return toggleSubscription(subscriptionId);
  };

  const handleUpdateSubscription = async (subscriptionId, updates) => {
    return updateSubscription(subscriptionId, updates);
  };

  const handleRemoveSubscription = async (subscriptionId) => {
    return removeSubscription(subscriptionId);
  };


  const reviewerHubPage = (
    <ReviewerHubPage
      revieweeCandidates={revieweeCandidates}
      myReviewers={myReviewers}
      onAddReviewer={addReviewer}
      onRemoveReviewer={removeReviewer}
      expenses={expenses}
      expenseComments={expenseComments}
      monthComments={monthComments}
      onOpenExpenseComments={(exp) => setSelectedExpense(exp)}
      defaultCurrency={userSettings?.default_currency}
      accessLoading={accessLoading}
      membershipError={membershipError}
      onRetryMembership={refreshMembership}
      ownerSeenIso={ownerSeenIso}
      onMarkOwnerFeedbackSeen={markOwnerFeedbackSeen}
      currentUserId={authUserId}
    />
  );

  return (
    <AppShell
      userEmail={session?.user?.email}
      subscriptions={subscriptions}
      defaultCurrency={userSettings?.default_currency}
      isProMember={userSettings?.is_pro_member}
      onAddExpense={() => setAddExpenseOpen(true)}
      revieweeCandidates={revieweeCandidates}
      unreadFeedbackCount={unreadFeedbackCount}
      budgetAlerts={budgetAlerts}
      plannedBills={plannedBills.rows}
    >
      <DatabasePausedBanner />

      <AnimatePresence mode="wait">
        {activeSupabaseError ? (
          <motion.div
            key={activeSupabaseError}
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            className="mb-6 rounded-2xl border border-[rgba(255,180,171,0.2)] bg-[rgba(255,180,171,0.1)] px-4 py-3"
          >
            <div className="flex items-start gap-3">
              <div className="text-sm">
                <p className="font-medium text-[var(--error)]">Sync issue detected</p>
                <p className="mt-0.5 text-[var(--error)]">{activeSupabaseError}</p>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {expensesLoading ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-6 rounded-2xl border border-[var(--outline-variant)] bg-[var(--surface-container)] px-4 py-3"
          >
            <div className="flex items-center gap-3 text-sm text-[var(--on-surface-variant)]">
              <div className="w-4 h-4 rounded-full border-2 border-[rgba(226,189,107,0.2)] border-t-[var(--primary)] animate-spin" />
              <span>Loading shared expenses…</span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Routes setup with route-level lazy loading and Suspense boundary */}
      <Suspense fallback={<LoadingState message="Loading…" />}>
        {/* Keyed by the first path segment so each route plays the same short entrance, while
            /review-hub and /review-hub/:candidateId stay one mounted page */}
        <div key={location.pathname.split('/')[1] || 'home'} className="page-enter">
        <Routes>
          <Route path="/" element={
            <DashboardPage
              effectiveBudget={effectiveBudget}
              expenses={expenses}
              monthlyExpenses={monthlyExpenses}
              summary={summary}
              previousCarryOver={previousCarryOver}
              budgetTopUp={budgetTopUp}
              onAllocateCarryOverToBudget={allocateCarryOverToBudget}
              currentMonth={currentMonth}
              reviewerMonthComment={reviewerMonthComment}
              myReviewers={myReviewers}
              loading={expensesLoading && supabaseExpenses.length === 0}
              onOpenSpendingBreakdown={() => navigate('/breakdown')}
              onOpenComments={(expense) => setSelectedExpense(expense)}
              commentCounts={commentCounts}
              subscriptions={subscriptions}
              plannedBills={plannedBills.rows}
              savingsGoals={convertedGoals}
              defaultCurrency={userSettings?.default_currency}
              receiptQueue={{
                readyReceipts,
                pendingCount,
                failedReceipts,
                totalReadyAmount,
                pendingStorageBytes,
                pendingStorageSize,
                isApproving: isApprovingReceipts,
                error: receiptQueueError,
                clearError: clearReceiptQueueError,
                approveReceipt,
                approveAll: approveAllReceipts,
                dismissReceipt,
                dismissFailedReceipt,
              }}
            />
          } />
          <Route path="/transactions" element={
            <TransactionsPage
              expenses={expenses}
              defaultCurrency={budgetCurrency}
              commentCounts={commentCounts}
              onOpenComments={(expense) => setSelectedExpense(expense)}
              headerActions={
                <button type="button" onClick={() => setBankImportOpen(true)} className="btn-secondary min-h-[44px] px-4 rounded-xl text-sm">
                  <FileUp size={16} />
                  Import CSV
                </button>
              }
            />
          } />
          <Route path="/report" element={
            <MonthReportPage
              expenses={expenses}
              snapshots={snapshots}
              currentMonth={currentMonth}
              effectiveBudget={effectiveBudget}
              monthlyBudget={monthlyBudget}
              categoryLimits={currentCategoryLimits}
              incomeEntries={incomeLog.rows}
              userId={authUserId}
              defaultCurrency={budgetCurrency}
              canShare={myReviewers.length > 0}
              onShare={(month, body) => saveReviewerMonthComment(month, body, 'owner')}
            />
          } />
          <Route path="/splits" element={
            <SplitsPage
              splits={expenseSplits.rows}
              error={expenseSplits.error || supabaseError}
              onAddSplit={handleAddSplit}
              onSettle={handleSettleSplits}
              onRemove={expenseSplits.remove}
              defaultCurrency={budgetCurrency}
            />
          } />
          <Route path="/subscriptions" element={
            <SubscriptionsPage
              subscriptions={subscriptions}
              totalMonthlyBurden={totalMonthlyBurden}
              budget={monthlyBudget}
              onToggleSubscription={handleToggleSubscription}
              expenses={expenses}
              onAddSubscription={handleAddSubscription}
              onUpdateSubscription={handleUpdateSubscription}
              onRemoveSubscription={handleRemoveSubscription}
              defaultCurrency={userSettings?.default_currency}
              plannedBills={plannedBills.rows}
              plannedBillsError={plannedBills.error}
              onAddPlannedBill={plannedBills.add}
              onPayPlannedBill={handlePayPlannedBill}
              onRemovePlannedBill={plannedBills.remove}
            />
          } />
          <Route path="/breakdown" element={
            <SpendingBreakdownPage
              expenses={periodExpenses}
              allExpenses={expenses}
              period={selectedPeriod}
              summary={periodSummary}
              customRange={customRange}
              snapshots={snapshots}
              categoryLimits={currentCategoryLimits}
              subscriptions={subscriptions}
              plannedBills={plannedBills.rows}
              monthBudget={effectiveBudget}
              currentMonth={currentMonth}
              isLoading={expensesLoading}
              onPeriodChange={setSelectedPeriod}
              onCustomRangeChange={setCustomRange}
              onOpenComments={(expense) => setSelectedExpense(expense)}
              commentCounts={commentCounts}
              onDeleteExpense={handleDeleteExpense}
              canDeleteExpense={canDeleteExpense}
              defaultCurrency={userSettings?.default_currency}
              onSaveCategoryLimits={updateCategoryLimits}
            />
          } />
          <Route path="/savings" element={
            <SavingsGoalsPage
              goals={convertedGoals}
              onAddGoal={handleAddGoal}
              onDeleteGoal={handleDeleteGoal}
              onAddDeposit={handleAddDeposit}
              onAllocateCarryOver={handleAllocateCarryOver}
              previousCarryOver={previousCarryOver}
              defaultCurrency={userSettings?.default_currency}
              exchangeRates={exchangeRates}
              leftover={averageLeftover}
              loading={savingsGoalsLoading}
              error={savingsGoalsLoadError}
            />
          } />
          <Route path="/settings" element={
            <BudgetSettingsPage
              loading={userSettingsLoading}
              error={userSettingsHydrated ? '' : userSettingsError}
              baseBudget={monthlyBudget}
              userSettings={userSettings}
              onSaveUserSettings={updateUserSettings}
              categoryLimits={currentCategoryLimits}
              onSaveCategoryLimits={updateCategoryLimits}
              defaultCurrency={userSettings?.default_currency}
              incomeLog={incomeLog}
              usualSpending={usualSpending}
              usualMonthlySpend={usualMonthlySpend}
              cashFlow={cashFlow}
            />
          } />
          <Route path="/review-hub" element={reviewerHubPage} />
          <Route path="/review-hub/:candidateId" element={reviewerHubPage} />
          <Route path="/investments" element={
            <InvestmentsPage
              defaultCurrency={budgetCurrency}
              exchangeRates={exchangeRates}
              userId={authUserId}
              usualMonthlySpend={usualMonthlySpend}
            />
          } />
          <Route path="/notifications" element={
            <NotificationsPage subscriptions={subscriptions} plannedBills={plannedBills.rows} defaultCurrency={userSettings?.default_currency} budgetAlerts={budgetAlerts} />
          } />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </div>
      </Suspense>

      <CommentDrawer
        open={Boolean(selectedExpense)}
        onClose={() => setSelectedExpense(null)}
        expense={selectedExpense}
        comments={selectedExpenseComments}
        currency={budgetCurrency}
        role="owner"
        onSubmitComment={(body) => {
          if (!selectedExpense) return;
          return addCommentToExpense(selectedExpense.id, body, 'owner');
        }}
      />
      <PasswordRecoveryModal />
      <AddExpenseModal
        defaultCurrency={userSettings?.default_currency}
        open={addExpenseOpen}
        onClose={() => setAddExpenseOpen(false)}
        onAddExpense={handleAddExpense}
        userId={authUserId}
        onReceiptQueued={refreshQueue}
        pastExpenses={supabaseExpenses}
      />
      <BankImportModal
        open={bankImportOpen}
        onClose={() => setBankImportOpen(false)}
        onImport={addExpenses}
        pastExpenses={supabaseExpenses}
        defaultCurrency={budgetCurrency}
      />
    </AppShell>
  );
}

export default App;
