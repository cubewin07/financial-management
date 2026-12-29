import { useState, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { formatCurrency, getLocalDateString } from '../utils/finance';
import { getExpectedBills } from '../utils/repeatingBills';
import RepeatingBills from '../components/subscriptions/RepeatingBills';
import {
  getBillingAmount,
  getNextBillingDate,
  getSubscriptionBudgetShare,
  projectSubscriptionCost,
} from '../utils/subscriptions';
import SubscriptionCard from '../components/subscriptions/SubscriptionCard';
import SubscriptionDetailModal from '../components/subscriptions/SubscriptionDetailModal';
import AddSubscriptionModal from '../components/subscriptions/AddSubscriptionModal';
import EmptyState from '../components/shell/EmptyState';
import { CustomSelect } from '../components/ui/forms';
import { Plus } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import PlannedBillsSection from '../components/subscriptions/PlannedBillsSection';
import UpcomingCharges from '../components/subscriptions/UpcomingCharges';
import SubscriptionInsights from '../components/subscriptions/SubscriptionInsights';
import FitAmount from '../components/ui/FitAmount';

function SubscriptionsPage({
  subscriptions = [],
  expenses = [],
  totalMonthlyBurden = 0,
  budget,
  onToggleSubscription,
  onAddSubscription,
  onUpdateSubscription,
  onRemoveSubscription,
  defaultCurrency = 'NZD',
  plannedBills = [],
  plannedBillsError = null,
  onAddPlannedBill,
  onPayPlannedBill,
  onRemovePlannedBill,
}) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [billToAdd, setBillToAdd] = useState(null);
  const repeatingBills = useMemo(
    () => getExpectedBills(expenses, { subscriptions, plannedBills }),
    [expenses, subscriptions, plannedBills],
  );
  const closeAddModal = () => {
    setIsAddModalOpen(false);
    setBillToAdd(null);
  };
  const [selectedSubscriptionId, setSelectedSubscriptionId] = useState(null);
  // Looked up from live data so the open modal reflects a skip or toggle straight away.
  const selectedSubscription = subscriptions.find((s) => s.id === selectedSubscriptionId) || null;
  const nextBillingTime = (s) => {
    if (s.active === false) return Infinity;
    return (
      getNextBillingDate({
        startDate: s.start_date,
        initialStartDate: s.initial_start_date,
        frequency: s.frequency,
        skippedDates: s.skipped_dates,
      })?.getTime() ?? Infinity
    );
  };

  const [sortBy, setSortBy] = useState('cost'); // 'cost' | 'name' | 'date'
  const [filterActive, setFilterActive] = useState('all'); // 'all' | 'active'

  const activeSubs = useMemo(() => subscriptions.filter((s) => s.active !== false), [subscriptions]);
  const activeCount = activeSubs.length;
  const missingConversionCount = useMemo(
    () => activeSubs.filter((s) => s.conversion_missing).length,
    [activeSubs]
  );

  const hasBudget = Number.isFinite(Number(budget)) && Number(budget) > 0;
  const budgetShare = hasBudget ? getSubscriptionBudgetShare(subscriptions, budget) : null;

  const activeConvertedSubs = useMemo(
    () => activeSubs.filter((s) => !s.conversion_missing),
    [activeSubs]
  );
  const annualBurden = useMemo(() => {
    if (activeConvertedSubs.length > 0) {
      const sum = activeConvertedSubs.reduce((acc, s) => {
        const amt = getBillingAmount(s);
        return acc + (s.frequency === 'weekly' ? amt * 52 : amt * 12);
      }, 0);
      return Math.round(sum * 100) / 100;
    }
    return Math.round((Number(totalMonthlyBurden) || 0) * 12 * 100) / 100;
  }, [activeConvertedSubs, totalMonthlyBurden]);

  const filteredSubscriptions = useMemo(() => {
    let list = [...subscriptions];
    if (filterActive === 'active') {
      list = list.filter((s) => s.active !== false);
    }
    list.sort((a, b) => {
      if (sortBy === 'cost') return projectSubscriptionCost(b) - projectSubscriptionCost(a);
      if (sortBy === 'name') {
        return (a.label || a.service_name || a.name || '').localeCompare(
          b.label || b.service_name || b.name || ''
        );
      }
      if (sortBy === 'date') return nextBillingTime(a) - nextBillingTime(b);
      return 0;
    });
    return list;
  }, [subscriptions, filterActive, sortBy]);


  const resolvedCurrency = defaultCurrency || 'NZD';
  const hasRateForShare = budgetShare !== null && !(activeConvertedSubs.length === 0 && missingConversionCount > 0);
  const priciest = [...activeConvertedSubs].sort((a, b) => projectSubscriptionCost(b) - projectSubscriptionCost(a))[0];
  const isBudgetExceeded = budgetShare !== null && budgetShare > 100;

  return (
    <div className="space-y-5 sm:space-y-8">
      <PageHeader
        title="Subscriptions and bills"
        description="What leaves your account on repeat, and what is coming up."
        actions={
          <button type="button" onClick={() => setIsAddModalOpen(true)} className="btn-primary min-h-[44px] px-5 rounded-xl text-sm">
            <Plus className="w-4 h-4" />
            Add subscription
          </button>
        }
      />

      {(subscriptions.length > 0 || plannedBills.length > 0) && (
        <section className="glass-card p-4 sm:p-7 pb-1 sm:pb-3" aria-label="What subscriptions cost">
          <div className="grid grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
            <div className="min-w-0">
              <h3 className="stat-label">Subscriptions each month</h3>
              <p className="mt-1 text-4xl sm:text-5xl lg:text-4xl xl:text-5xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)] break-words">
                <FitAmount>{formatCurrency(totalMonthlyBurden, resolvedCurrency)}</FitAmount>
              </p>
              <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{formatCurrency(annualBurden, resolvedCurrency)} a year</p>
              {missingConversionCount > 0 && (
                <p className="mt-1 text-xs text-amber-300">
                  {missingConversionCount} left out until an exchange rate is available
                </p>
              )}
            </div>
            <UpcomingCharges subscriptions={subscriptions} plannedBills={plannedBills} expectedBills={repeatingBills} currency={resolvedCurrency} />
          </div>

          <dl className="ledger-row mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-3">
            {[
              {
                label: 'Share of your budget',
                value: hasRateForShare ? `${budgetShare.toFixed(1)}%` : 'Not available',
                note: budgetShare === null ? 'Set a budget to see this' : `of ${formatCurrency(budget, resolvedCurrency)}`,
                tone: isBudgetExceeded ? 'text-[var(--error)]' : 'text-[var(--on-surface)]',
              },
              {
                label: 'Running now',
                value: activeCount,
                note: subscriptions.length > activeCount ? `${subscriptions.length - activeCount} paused` : 'None paused',
              },
              {
                label: 'Most expensive',
                value: priciest ? formatCurrency(projectSubscriptionCost(priciest), resolvedCurrency) : 'None yet',
                note: priciest ? `${priciest.label || priciest.service_name || priciest.name}, a month` : '',
              },
            ].map((figure) => (
              <div key={figure.label} className="min-w-0 py-3 sm:py-4 sm:px-6 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between flex-wrap gap-x-3">
                <dt className="stat-label">{figure.label}</dt>
                <dd className={`text-base sm:text-xl font-bold tabular-nums sm:mt-0.5 ${figure.tone || 'text-[var(--on-surface)]'}`}>{figure.value}</dd>
                <dd className="w-full text-xs text-[var(--outline)] sm:mt-0.5">{figure.note}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <SubscriptionInsights subscriptions={subscriptions} currency={resolvedCurrency} onSelect={setSelectedSubscriptionId} />

      <RepeatingBills
        bills={repeatingBills}
        today={getLocalDateString()}
        currency={resolvedCurrency}
        onAdd={(bill) => {
          setBillToAdd({ label: bill.name, amount: bill.amount, startDate: bill.next });
          setIsAddModalOpen(true);
        }}
      />

      {/* Subscriptions Filter & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-xl text-sm self-start">
          <button
            type="button"
            aria-pressed={filterActive === 'all'}
            onClick={() => setFilterActive('all')}
            className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              filterActive === 'all' ? 'bg-white/10 text-[var(--on-surface)]' : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
            }`}
          >
            All ({subscriptions.length})
          </button>
          <button
            type="button"
            aria-pressed={filterActive === 'active'}
            onClick={() => setFilterActive('active')}
            className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              filterActive === 'active' ? 'bg-white/10 text-[var(--on-surface)]' : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
            }`}
          >
            Running ({activeCount})
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-400 w-full sm:w-auto">
          <span className="shrink-0 font-medium">Sort by</span>
          <div className="flex-1 sm:flex-initial sm:w-44">
            <CustomSelect
              ariaLabel="Sort subscriptions by"
              options={[
                { label: 'Highest cost', value: 'cost' },
                { label: 'Name', value: 'name' },
                { label: 'Next charge', value: 'date' },
              ]}
              value={sortBy}
              onChange={setSortBy}
            />
          </div>
        </div>
      </div>

      <section>
        {filteredSubscriptions.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredSubscriptions.map((subscription) => (
                <SubscriptionCard
                  key={subscription.id}
                  subscription={subscription}
                  onClick={(sub) => setSelectedSubscriptionId(sub.id)}
                  onToggle={onToggleSubscription}
                  onUpdate={onUpdateSubscription}
                  defaultCurrency={resolvedCurrency}
                />
            ))}
          </div>
        ) : (
          <div className="glass-card">
            <EmptyState
              title={subscriptions.length > 0 ? 'Everything is paused' : 'No subscriptions yet'}
              description={
                subscriptions.length > 0
                  ? 'Show all of them to turn one back on.'
                  : 'Add one to see what it costs you a month and a year.'
              }
              action={
                subscriptions.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setFilterActive('all')}
                    className="btn-primary min-h-[44px] py-2.5 px-5 text-sm font-bold cursor-pointer"
                  >
                    Show all
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    className="btn-primary min-h-[44px] py-2.5 px-5 text-sm font-bold cursor-pointer"
                  >
                    Add a subscription
                  </button>
                )
              }
            />
          </div>
        )}
        {subscriptions.some((s) => s.currency && s.currency !== resolvedCurrency) && (
          <p className="mt-3 text-[11px] text-slate-400">
            Other currencies are converted to {resolvedCurrency} at the latest available rate.{' '}
            <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline hover:text-slate-200">
              Rates By Exchange Rate API
            </a>
          </p>
        )}
      </section>

      {onAddPlannedBill && (
        <PlannedBillsSection
          bills={plannedBills}
          error={plannedBillsError}
          onAdd={onAddPlannedBill}
          onPay={onPayPlannedBill}
          onRemove={onRemovePlannedBill}
          defaultCurrency={resolvedCurrency}
        />
      )}

      <AnimatePresence>
        {isAddModalOpen && (
          <AddSubscriptionModal
            onClose={closeAddModal}
            onAdd={onAddSubscription}
            initial={billToAdd}
            defaultCurrency={resolvedCurrency}
          />
        )}

        {selectedSubscription && (
          <SubscriptionDetailModal
            subscription={selectedSubscription}
            budget={budget}
            defaultCurrency={resolvedCurrency}
            onClose={() => setSelectedSubscriptionId(null)}
            onToggle={onToggleSubscription}
            onUpdate={onUpdateSubscription}
            onRemove={onRemoveSubscription}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default SubscriptionsPage;

