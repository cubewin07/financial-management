import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import useModalDialog from '../hooks/useModalDialog';
import { Plus, Trash2, X } from 'lucide-react';
import {
  formatCurrency as baseFormatCurrency,
  formatMonthLabel,
  getCurrencyScale,
  getCurrencySymbol,
  getGoalPace,
  getGoalProgress,
  getGoalsTotals,
  getMonthlySavingsNeeded,
} from '../utils/finance';
import { convertCurrency } from '../utils/exchangeRates';
import { getSuggestedGoalAllocation } from '../utils/carryOver';
import ModalPortal from '../components/ui/ModalPortal';
import EmptyState from '../components/shell/EmptyState';
import LoadingState from '../components/shell/LoadingState';
import { CustomInput, CustomNumberInput, CustomSelect, CustomDatePicker } from '../components/ui/forms';
import { useConfirm } from '../context/ConfirmationContext';
import PageHeader from '../components/shell/PageHeader';
import CardHeader from '../components/ui/CardHeader';
import GoalPlanChart from '../components/savings/GoalPlanChart';
import GoalTimeline, { getMonthsLate } from '../components/savings/GoalTimeline';
import { getGoalForecast, getGoalPlan } from '../utils/goalPlan';
import FitAmount from '../components/ui/FitAmount';

const INITIAL_GOALS = [
  { id: 'starter-1', name: 'Emergency Fund', target_amount: 5000, current_amount: 3200, priority: 'high', deadline_date: '2026-12-31' },
  { id: 'starter-2', name: 'Car Replacement', target_amount: 12000, current_amount: 4500, priority: 'medium', deadline_date: '2027-06-30' },
  { id: 'starter-3', name: 'Vacation Trip', target_amount: 2500, current_amount: 1800, priority: 'low', deadline_date: '2026-09-15' },
];

const PRIORITY_LABEL = { high: 'High priority', medium: 'Medium priority', low: 'Low priority' };

const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;

export default function SavingsGoalsPage({
  goals: propGoals,
  onAddGoal,
  onDeleteGoal,
  onAddDeposit,
  onAllocateCarryOver,
  previousCarryOver = 0,
  defaultCurrency = 'NZD',
  exchangeRates,
  leftover = null,
  loading = false,
  error = '',
}) {
  const confirm = useConfirm();
  const resolvedCurrency = defaultCurrency || 'NZD';
  const formatCurrency = (amount, cur = resolvedCurrency) => baseFormatCurrency(amount, cur);
  const currencySymbol = getCurrencySymbol(resolvedCurrency);
  const [localGoals, setLocalGoals] = useState(INITIAL_GOALS);
  const [showAddModal, setShowAddModal] = useState(false);
  const [quickDepositError, setQuickDepositError] = useState('');
  const [addGoalError, setAddGoalError] = useState('');
  const [isAddingGoal, setIsAddingGoal] = useState(false);

  // Add Deposit custom modal state (track ID so modal reads live goal updates)
  const [depositGoalId, setDepositGoalId] = useState(null);
  const [depositAmountInput, setDepositAmountInput] = useState('100');
  const [depositError, setDepositError] = useState('');
  const [isDepositing, setIsDepositing] = useState(false);
  const [quickDepositingId, setQuickDepositingId] = useState(null);

  // Carry-over custom allocation state
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [targetGoalId, setTargetGoalId] = useState('');
  const [allocateAmount, setAllocateAmount] = useState('');
  const [allocateError, setAllocateError] = useState('');
  const [isAllocating, setIsAllocating] = useState(false);

  const [newGoal, setNewGoal] = useState({
    name: '',
    target_amount: '',
    current_amount: '',
    priority: 'medium',
    deadline_date: '',
  });

  const goals = propGoals || localGoals;
  const goalForDeposit =
    depositGoalId !== null && depositGoalId !== undefined
      ? goals.find((g) => String(g.id) === String(depositGoalId)) || null
      : null;
  const currencyOf = (goal) => goal?.currency || resolvedCurrency;
  const depositCurrency = currencyOf(goalForDeposit);
  const depositSymbol = getCurrencySymbol(depositCurrency);
  const unconvertedCount = goals.filter((g) => g.conversion_missing).length;

  const closeAddModal = () => {
    if (isAddingGoal) return;
    setShowAddModal(false);
    setAddGoalError('');
  };
  const closeDepositModal = () => {
    if (isDepositing) return;
    setDepositGoalId(null);
    setDepositAmountInput('');
    setDepositError('');
  };
  const closeAllocateModal = () => {
    if (isAllocating) return;
    setShowAllocateModal(false);
    setAllocateAmount('');
    setAllocateError('');
  };
  const addGoalDialogRef = useModalDialog(showAddModal, closeAddModal);
  const depositDialogRef = useModalDialog(Boolean(goalForDeposit), closeDepositModal);
  const allocateDialogRef = useModalDialog(showAllocateModal, closeAllocateModal);

  const normalizedPreviousCarryOver = roundMoney(Math.max(0, Number(previousCarryOver) || 0));
  const remainingCarryOver = normalizedPreviousCarryOver;

  const priorityOptions = [
    { label: 'Low priority', value: 'low' },
    { label: 'Medium priority', value: 'medium' },
    { label: 'High priority', value: 'high' },
  ];

  const goalOptions = goals.map((g) => {
    const { rawValue } = getGoalProgress(g);
    const percent = Math.max(0, Math.round(rawValue));
    return {
      label: `${g.name} (${percent}%)`,
      value: g.id,
    };
  });

  const handleAddGoal = async (e) => {
    e.preventDefault();
    if (isAddingGoal) return;

    const trimmedName = newGoal.name.trim();
    if (!trimmedName) {
      setAddGoalError('Enter a goal name.');
      return;
    }

    const parsedTarget = Number(newGoal.target_amount);
    const roundedTarget = roundMoney(parsedTarget);
    if (!Number.isFinite(parsedTarget) || roundedTarget <= 0) {
      setAddGoalError('Enter a target amount greater than 0.');
      return;
    }

    const parsedCurrent = newGoal.current_amount === '' ? 0 : Number(newGoal.current_amount);
    if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      setAddGoalError('Initial savings must be 0 or greater.');
      return;
    }

    const goalData = {
      name: trimmedName,
      target_amount: roundMoney(parsedTarget),
      current_amount: roundMoney(parsedCurrent),
      currency: resolvedCurrency,
      priority: newGoal.priority,
      deadline_date: newGoal.deadline_date || null,
    };

    if (onAddGoal) {
      setAddGoalError('');
      setIsAddingGoal(true);
      try {
        const created = await onAddGoal(goalData);
        if (!created || created?.error) {
          setAddGoalError(created?.error?.message || 'Could not save this goal. Try again.');
          return;
        }
      } catch (err) {
        setAddGoalError(err?.message || 'Could not save this goal. Try again.');
        return;
      } finally {
        setIsAddingGoal(false);
      }
    } else {
      setLocalGoals((prev) => [
        { id: String(Date.now()), ...goalData },
        ...prev,
      ]);
    }

    setNewGoal({ name: '', target_amount: '', current_amount: '', priority: 'medium', deadline_date: '' });
    setAddGoalError('');
    setShowAddModal(false);
  };

  const handleDeleteGoal = async (goal) => {
    if (!goal) return;
    const isConfirmed = await confirm({
      title: 'Delete this goal?',
      message: `${goal.name}, ${formatCurrency(goal.target_amount, currencyOf(goal))} target`,
      description: 'This can’t be undone.',
      confirmText: 'Delete goal',
      cancelText: 'Cancel',
      variant: 'danger',
    });

    if (isConfirmed) {
      if (onDeleteGoal) {
        try {
          setQuickDepositError('');
          const result = await onDeleteGoal(goal.id);
          if (result === false || result?.error) {
            setQuickDepositError(result?.error?.message || 'Could not delete this goal. Try again.');
          }
        } catch (err) {
          setQuickDepositError(err?.message || 'Could not delete this goal. Try again.');
        }
      } else {
        setLocalGoals((prev) => prev.filter((g) => String(g.id) !== String(goal.id)));
      }
    }
  };

  const handleOpenDepositModal = (goal) => {
    setDepositGoalId(goal.id);
    setDepositAmountInput(String(100 * getCurrencyScale(currencyOf(goal))));
    setDepositError('');
  };

  const handleConfirmDeposit = async (e) => {
    e.preventDefault();
    if (isDepositing || !goalForDeposit) return;

    const cleanAmount = roundMoney(Number(depositAmountInput));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      setDepositError('Enter a valid deposit amount greater than 0.');
      return;
    }

    if (onAddDeposit) {
      setDepositError('');
      setIsDepositing(true);
      try {
        const result = await onAddDeposit(goalForDeposit.id, cleanAmount);
        if (result === false || result?.error) {
          setDepositError(result?.error?.message || 'Could not save this deposit. Try again.');
          return;
        }
      } catch (err) {
        setDepositError(err?.message || 'Could not save this deposit. Try again.');
        return;
      } finally {
        setIsDepositing(false);
      }
    } else {
      setLocalGoals((prev) =>
        prev.map((g) =>
          String(g.id) === String(goalForDeposit.id)
            ? { ...g, current_amount: roundMoney(Number(g.current_amount || 0) + cleanAmount) }
            : g
        )
      );
    }

    closeDepositModal();
  };

  const handleOpenAllocateModal = () => {
    if (remainingCarryOver <= 0 || goals.length === 0) return;
    const initialGoalId = goals[0]?.id ?? '';
    setTargetGoalId(initialGoalId);

    const selected = goals.find((g) => String(g.id) === String(initialGoalId));
    setAllocateAmount(String(getSuggestedGoalAllocation(selected, remainingCarryOver, resolvedCurrency, exchangeRates)));
    setAllocateError('');
    setShowAllocateModal(true);
  };

  const handleConfirmAllocation = async (e) => {
    e.preventDefault();
    if (isAllocating) return;

    const cleanAmount = roundMoney(Number(allocateAmount));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      setAllocateError('Enter a valid allocation amount greater than 0.');
      return;
    }

    if (cleanAmount > remainingCarryOver) {
      setAllocateError(`Amount exceeds available carry-over balance of ${formatCurrency(remainingCarryOver)}.`);
      return;
    }

    if (targetGoalId === '' || targetGoalId === null || targetGoalId === undefined) {
      setAllocateError('Select a target savings goal.');
      return;
    }

    if (onAllocateCarryOver) {
      setAllocateError('');
      setIsAllocating(true);
      try {
        const result = await onAllocateCarryOver(targetGoalId, cleanAmount);
        if (result === false || result?.error) {
          setAllocateError(result?.error?.message || 'Could not allocate this amount. Try again.');
          return;
        }
      } catch (err) {
        setAllocateError(err?.message || 'Could not allocate this amount. Try again.');
        return;
      } finally {
        setIsAllocating(false);
      }
    } else {
      setLocalGoals((prev) =>
        prev.map((g) =>
          String(g.id) === String(targetGoalId)
            ? { ...g, current_amount: roundMoney(Number(g.current_amount || 0) + cleanAmount) }
            : g
        )
      );
    }

    closeAllocateModal();
  };

  const { saved: totalSavings, target: totalTarget, remaining: totalRemaining, percent: fundedPercent } = getGoalsTotals(goals);

  // Carry-over is in the budget currency, so show what a foreign-currency goal will receive.
  let allocationPreview = '';
  const allocationGoal = goals.find((g) => String(g.id) === String(targetGoalId));
  if (allocationGoal && currencyOf(allocationGoal) !== resolvedCurrency && Number(allocateAmount) > 0) {
    const received = convertCurrency(allocateAmount, resolvedCurrency, currencyOf(allocationGoal), exchangeRates);
    allocationPreview = received === null
      ? `No exchange rate for ${currencyOf(allocationGoal)}.`
      : `${allocationGoal.name} receives about ${formatCurrency(received, currencyOf(allocationGoal))}`;
  }

  const monthlyNeeded = getMonthlySavingsNeeded(goals);
  const plan = useMemo(() => getGoalPlan(goals), [goals]);
  const forecast = useMemo(() => getGoalForecast(goals, leftover?.average), [goals, leftover?.average]);
  // The timeline can try any monthly amount; it starts at what is usually left over.
  const [trialMonthly, setTrialMonthly] = useState(null);
  const monthlyPresets = [
    ...(leftover?.average > 0 ? [{ label: 'Usually left over', amount: leftover.average }] : []),
    ...(monthlyNeeded > 0 ? [{ label: 'On time for all', amount: monthlyNeeded }] : []),
  ];
  const timelineMonthly = trialMonthly ?? monthlyPresets[0]?.amount ?? 0;
  const timeline = useMemo(() => getGoalForecast(goals, timelineMonthly), [goals, timelineMonthly]);
  const hasTimeline = Object.keys(timeline).length > 0;
  const nextDrop = plan.months.find((row) => row.total < monthlyNeeded);
  const shortfall = leftover ? roundMoney(monthlyNeeded - leftover.average) : null;
  const leftoverPeriod = leftover?.months === 1 ? 'last month' : `on average over the last ${leftover?.months} months`;
  let planHeadline = `Your goals need ${formatCurrency(monthlyNeeded)} a month`;
  let planAdvice = 'Log your income in Budget settings to see whether that fits what you usually have left.';
  if (leftover && leftover.average <= 0) {
    planHeadline = 'There is nothing left over for your goals yet';
    planAdvice = `You spent ${formatCurrency(-leftover.average)} more than you earned ${leftoverPeriod}. Your goals need ${formatCurrency(monthlyNeeded)} a month.`;
  } else if (leftover && shortfall > 0) {
    planHeadline = `Your goals need ${formatCurrency(shortfall)} a month more than you usually have`;
    planAdvice = `You had ${formatCurrency(leftover.average)} left after spending ${leftoverPeriod}. A later deadline or a smaller target brings the monthly amount down.`;
  } else if (leftover) {
    planHeadline = 'Your goals fit what you usually have left';
    planAdvice = `You had ${formatCurrency(leftover.average)} left after spending ${leftoverPeriod}, and your goals need ${formatCurrency(monthlyNeeded)} a month.`;
  }
  const completedCount = goals.filter((g) => Number(g.target_amount) > 0 && getGoalProgress(g).rawValue >= 100).length;

  const handleDirectDeposit = async (goalId, amount) => {
    if (quickDepositingId !== null) return;
    const cleanAmount = roundMoney(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) return;

    if (onAddDeposit) {
      setQuickDepositingId(goalId);
      try {
        setQuickDepositError('');
        const result = await onAddDeposit(goalId, cleanAmount);
        if (result === false || result?.error) {
          setQuickDepositError(result?.error?.message || 'Could not save this deposit. Try again.');
        }
      } catch (err) {
        setQuickDepositError(err?.message || 'Could not save this deposit. Try again.');
      } finally {
        setQuickDepositingId(null);
      }
    } else {
      setLocalGoals((prev) =>
        prev.map((g) =>
          String(g.id) === String(goalId)
            ? { ...g, current_amount: roundMoney(Number(g.current_amount || 0) + cleanAmount) }
            : g
        )
      );
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Build toward what matters"
        description={
          goals.length === 0
            ? 'Set a target and a date, then see what it takes each month.'
            : `${goals.length} goal${goals.length === 1 ? '' : 's'}${completedCount > 0 ? `, ${completedCount} reached` : ''}`
        }
        actions={
          <button
            type="button"
            onClick={() => {
              setAddGoalError('');
              setShowAddModal(true);
            }}
            className="btn-primary min-h-[44px] px-5 rounded-xl text-sm"
          >
            <Plus size={16} />
            <span>New goal</span>
          </button>
        }
      />

      {(goals.length > 0 || remainingCarryOver > 0) && (
        <section className="glass-card p-4 sm:p-7 pb-1 sm:pb-3" aria-label="All goals together">
          <div className={hasTimeline ? 'grid grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]' : ''}>
          <div className="min-w-0">
          <h3 className="stat-label">Saved so far</h3>
          <p className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)] break-words">
            <FitAmount>{formatCurrency(totalSavings)}</FitAmount>
          </p>
          {totalTarget > 0 && (
            <>
              <p className="mt-2 text-sm text-[var(--on-surface-variant)]">of {formatCurrency(totalTarget)} across all goals</p>
              <div className="mt-4 h-2.5 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
                <div className="h-full rounded-full bg-[var(--secondary-container)]" style={{ width: `${Math.min(100, Math.max(0, fundedPercent))}%` }} />
              </div>
              <p className="mt-2 text-xs text-[var(--on-surface-variant)]">{fundedPercent}% of the way there</p>
            </>
          )}
          {unconvertedCount > 0 && (
            <p className="mt-2 text-xs text-amber-300">
              {unconvertedCount} goal{unconvertedCount === 1 ? '' : 's'} left out until an exchange rate is available
            </p>
          )}
          </div>
          {hasTimeline && (
            <GoalTimeline
              goals={goals}
              forecast={timeline}
              monthly={timelineMonthly}
              currency={resolvedCurrency}
              presets={monthlyPresets}
              onMonthlyChange={setTrialMonthly}
            />
          )}
          </div>

          <div className="ledger-row mt-4 sm:mt-5 grid grid-cols-1 sm:grid-cols-3">
            <div className="min-w-0 py-3 sm:py-4 sm:pr-6">
              <p className="stat-label">Still to save</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--on-surface)]">{formatCurrency(totalRemaining)}</p>
            </div>
            <div className="min-w-0 py-3 sm:py-4 sm:px-6">
              <p className="stat-label">To reach every goal on time</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--on-surface)]">
                {monthlyNeeded > 0 ? formatCurrency(monthlyNeeded) : 'Nothing more'}
                {monthlyNeeded > 0 && <span className="text-xs font-normal text-[var(--outline)]"> a month</span>}
              </p>
            </div>
            <div className="min-w-0 py-3 sm:py-4 sm:pl-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div>
                <p className="stat-label">Carry-over you can use</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--on-surface)]">{formatCurrency(remainingCarryOver)}</p>
              </div>
              {remainingCarryOver > 0 &&
                (goals.length > 0 ? (
                  <button type="button" onClick={handleOpenAllocateModal} className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3 rounded-xl text-xs">
                    Put towards a goal
                  </button>
                ) : (
                  <p className="text-xs text-[var(--outline)]">Add a goal to put it to work.</p>
                ))}
            </div>
          </div>
        </section>
      )}

      {plan.months.length > 0 && (
        <section className="glass-card p-4 sm:p-6" aria-label="What your goals need each month">
          <CardHeader title={planHeadline} className="!mb-1" />
          <p className="text-sm text-[var(--on-surface-variant)] max-w-[75ch] text-pretty mb-5">
            {planAdvice}
            {nextDrop ? ` From ${formatMonthLabel(nextDrop.month)} they need ${formatCurrency(nextDrop.total)}.` : ''}
          </p>
          <GoalPlanChart plan={plan} leftover={leftover} currency={resolvedCurrency} />
        </section>
      )}

      {quickDepositError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs sm:text-sm"
        >
          <span>{quickDepositError}</span>
          <button
            type="button"
            onClick={() => setQuickDepositError('')}
            aria-label="Dismiss error"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 text-rose-200 shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {goals.length === 0 && loading ? (
        <LoadingState message="Loading your savings goals…" />
      ) : goals.length === 0 && error ? (
        <div className="glass-card">
          <EmptyState
            title="Savings goals unavailable"
            description={`Your goals could not be loaded (${error}). Reload the page to try again.`}
          />
        </div>
      ) : goals.length > 0 ? (
        <ul className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((goal) => {
            const goalCurrency = currencyOf(goal);
            const goalSymbol = getCurrencySymbol(goalCurrency);
            const isForeign = goalCurrency !== resolvedCurrency;
            const money = (value) => formatCurrency(value, goalCurrency);
            const current = Number(goal.current_amount) || 0;
            const target = Number(goal.target_amount) || 0;
            const { rawValue, clampedRenderPercent } = getGoalProgress(goal);
            const displayPercent = Math.max(0, Math.round(rawValue));
            const remaining = target > 0 ? Math.max(0, roundMoney(target - current)) : 0;
            const surplus = target > 0 && current > target ? roundMoney(current - target) : 0;
            const isCompleted = target > 0 && remaining === 0;
            const pace = getGoalPace(goal);

            // One line on where the goal stands; amber and rose are kept for dates that need attention.
            let status = target > 0 ? `${money(remaining)} to go` : 'No target set';
            let statusTone = 'text-[var(--on-surface-variant)]';
            if (isCompleted) {
              status = surplus > 0 ? `Reached, with ${money(surplus)} extra` : 'Reached';
              statusTone = 'text-emerald-300';
            } else if (pace && target > 0) {
              if (pace.daysLeft < 0) {
                status = `Deadline passed, ${money(remaining)} short`;
                statusTone = 'text-rose-300';
              } else if (pace.daysLeft === 0) {
                status = `Due today, ${money(remaining)} to go`;
                statusTone = 'text-amber-300';
              } else {
                status = `${money(pace.monthlyNeeded)} a month to get there`;
              }
            }
            const expected = forecast[goal.id];
            const monthsLate = getMonthsLate(goal, expected);
            const timeLeft =
              !pace || isCompleted || pace.daysLeft <= 0
                ? ''
                : pace.daysLeft <= 30
                  ? `, ${pace.daysLeft} day${pace.daysLeft === 1 ? '' : 's'} left`
                  : `, ${pace.monthsLeft} months left`;

            return (
              <li key={goal.id} className="glass-card p-4 sm:p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-[var(--on-surface)] break-words">{goal.name}</h4>
                    <p className="text-xs text-[var(--on-surface-variant)] mt-0.5">
                      {PRIORITY_LABEL[goal.priority] || PRIORITY_LABEL.medium}
                      {pace ? `, by ${format(pace.deadline, 'MMM d, yyyy')}${timeLeft}` : ', no deadline'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteGoal(goal)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-[var(--outline)] hover:text-rose-300 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                    title="Delete goal"
                    aria-label={`Delete ${goal.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div className="mt-auto">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p>
                      <span className="text-2xl font-bold tracking-tight text-[var(--on-surface)] tabular-nums">{money(current)}</span>
                      {target > 0 && <> <span className="text-sm text-[var(--outline)] whitespace-nowrap">of {money(target)}</span></>}
                    </p>
                    {target > 0 && <span className="text-sm font-semibold tabular-nums text-[var(--on-surface)] shrink-0">{displayPercent}%</span>}
                  </div>
                  <div className="mt-2.5 h-2 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
                    <div className="h-full rounded-full bg-[var(--secondary-container)]" style={{ width: `${clampedRenderPercent}%` }} />
                  </div>
                  <p className={`mt-2 text-xs ${statusTone}`}>{status}</p>
                  {expected?.month && !isCompleted && (
                    <p className="mt-0.5 text-xs text-[var(--on-surface-variant)]">
                      With what you usually have left:{' '}
                      <span className={monthsLate > 0 ? 'text-amber-300' : ''}>{formatMonthLabel(expected.month)}</span>
                    </p>
                  )}
                  {isForeign && !goal.conversion_missing && (
                    <p className="text-xs text-[var(--outline)] mt-0.5">
                      About {formatCurrency(goal.base_current_amount)} of {formatCurrency(goal.base_target_amount)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[50, 100].map((step) => step * getCurrencyScale(goalCurrency)).map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      disabled={quickDepositingId !== null}
                      onClick={() => handleDirectDeposit(goal.id, amount)}
                      className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-xs"
                      title={`Add ${goalSymbol}${amount.toLocaleString('en')} to ${goal.name}`}
                    >
                      +{goalSymbol}
                      {amount.toLocaleString('en')}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleOpenDepositModal(goal)}
                    className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-xs ml-auto whitespace-nowrap"
                    aria-label={`Add another amount to ${goal.name}`}
                  >
                    <Plus size={13} className="hidden min-[22.5rem]:block" aria-hidden="true" /> Other amount
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="glass-card">
          <EmptyState
            title="No savings goals created"
            description="Add one to see what it takes each month and to put leftover budget towards it."
            action={
              <button
                type="button"
                onClick={() => {
                  setAddGoalError('');
                  setShowAddModal(true);
                }}
                className="btn-primary min-h-[44px] py-2.5 px-5 rounded-xl text-sm"
              >
                Create your first goal
              </button>
            }
          />
        </div>
      )}

      {/* Add Goal Modal */}
      <AnimatePresence>
        {showAddModal && (
          <ModalPortal key="add-goal">
            <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4">
              <div
                className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
                onClick={closeAddModal}
              />
              <motion.div
                ref={addGoalDialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-goal-modal-title"
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="outline-none relative z-10 p-5 sm:p-7 rounded-3xl border border-white/15 bg-slate-900/95 backdrop-blur-2xl shadow-2xl w-full max-w-md space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 id="add-goal-modal-title" className="text-xl sm:text-2xl font-bold text-slate-100">New savings goal</h3>
                  <button
                    type="button"
                    onClick={closeAddModal}
                    disabled={isAddingGoal}
                    aria-label="Close modal"
                    className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <X size={20} />
                  </button>
                </div>
                <form onSubmit={handleAddGoal} noValidate className="space-y-4">
                  <CustomInput
                    label="Name"
                    placeholder="Emergency fund, new car"
                    value={newGoal.name}
                    onChange={(e) => {
                      setNewGoal({ ...newGoal, name: e.target.value });
                      if (addGoalError) setAddGoalError('');
                    }}
                    required
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <CustomNumberInput
                      currency={resolvedCurrency}
                      label="Target"
                      placeholder="1000"
                      min={0.01}
                      step="0.01"
                      value={newGoal.target_amount}
                      onChange={(e) => {
                        setNewGoal({ ...newGoal, target_amount: e.target.value });
                        if (addGoalError) setAddGoalError('');
                      }}
                      required
                    />
                    <CustomNumberInput
                      currency={resolvedCurrency}
                      label="Saved already"
                      placeholder="0"
                      min={0}
                      step="0.01"
                      value={newGoal.current_amount}
                      onChange={(e) => {
                        setNewGoal({ ...newGoal, current_amount: e.target.value });
                        if (addGoalError) setAddGoalError('');
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <CustomSelect
                      label="Priority"
                      options={priorityOptions}
                      value={newGoal.priority}
                      onChange={(val) => setNewGoal({ ...newGoal, priority: val })}
                    />
                    <CustomDatePicker
                      label="Deadline"
                      value={newGoal.deadline_date}
                      onChange={(val) => setNewGoal({ ...newGoal, deadline_date: val })}
                    />
                  </div>

                  {addGoalError && (
                    <p role="alert" className="text-xs font-medium text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                      {addGoalError}
                    </p>
                  )}

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={closeAddModal}
                      disabled={isAddingGoal}
                      className="flex-1 min-h-[44px] py-3 rounded-xl font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors text-sm cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isAddingGoal}
                      className="btn-primary flex-1 min-h-[44px] py-3 rounded-xl text-sm"
                    >
                      {isAddingGoal ? 'Creating…' : 'Create goal'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* Add Deposit Modal */}
      <AnimatePresence>
        {goalForDeposit && (
          <ModalPortal key="add-deposit">
            <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4">
              <div
                className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
                onClick={closeDepositModal}
              />
              <motion.div
                ref={depositDialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-deposit-modal-title"
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="outline-none relative z-10 p-5 sm:p-7 rounded-3xl border border-white/15 bg-slate-900/95 backdrop-blur-2xl shadow-2xl w-full max-w-md space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 text-purple-400 min-w-0">
                    <div className="min-w-0">
                      <h3 id="add-deposit-modal-title" className="text-xl font-bold text-slate-100">Add to {goalForDeposit.name}</h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeDepositModal}
                    disabled={isDepositing}
                    aria-label="Close modal"
                    className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Progress Summary Card inside modal */}
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex justify-between items-baseline text-xs gap-2">
                    <span className="text-slate-400 font-medium">Saved so far</span>
                    <span className="text-slate-200 font-bold tabular-nums">
                      {formatCurrency(goalForDeposit.current_amount, depositCurrency)} of {formatCurrency(goalForDeposit.target_amount, depositCurrency)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--secondary-container)]"
                      style={{
                        width: `${getGoalProgress(goalForDeposit).clampedRenderPercent}%`,
                      }}
                    />
                  </div>
                </div>


                <form onSubmit={handleConfirmDeposit} noValidate className="space-y-4">
                  <CustomNumberInput
                    currency={depositCurrency}
                    label={`Amount (${depositCurrency})`}
                    placeholder="100"
                    min={0.01}
                    step="0.01"
                    value={depositAmountInput}
                    onChange={(e) => {
                      setDepositAmountInput(e.target.value);
                      if (depositError) setDepositError('');
                    }}
                    required
                  />

                  {/* Quick preset buttons */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {[25, 50, 100, 250, 500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setDepositAmountInput(String(preset));
                          if (depositError) setDepositError('');
                        }}
                        className="min-h-[44px] sm:min-h-[36px] py-1.5 px-3 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition-colors cursor-pointer"
                      >
                        +{depositSymbol}{preset}
                      </button>
                    ))}
                    {Number(goalForDeposit.target_amount) > Number(goalForDeposit.current_amount) && (() => {
                      const fillNeeded = roundMoney(Math.max(0, Number(goalForDeposit.target_amount) - Number(goalForDeposit.current_amount)));
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setDepositAmountInput(String(fillNeeded));
                            if (depositError) setDepositError('');
                          }}
                          className="min-h-[44px] sm:min-h-[36px] py-1.5 px-3 rounded-lg text-xs font-semibold bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 transition-colors cursor-pointer"
                        >
                          The rest ({formatCurrency(fillNeeded, depositCurrency)})
                        </button>
                      );
                    })()}
                  </div>

                  {depositError && (
                    <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                      {depositError}
                    </div>
                  )}

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={closeDepositModal}
                      disabled={isDepositing}
                      className="flex-1 min-h-[44px] py-3 rounded-xl font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors text-sm cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isDepositing}
                      className="btn-primary flex-1 min-h-[44px] py-3 rounded-xl text-sm"
                    >
                      {isDepositing ? 'Adding…' : 'Add to goal'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* Allocate Carry-Over Modal */}
      <AnimatePresence>
        {showAllocateModal && (
          <ModalPortal key="allocate-carry-over">
            <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4">
              <div
                className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
                onClick={closeAllocateModal}
              />
              <motion.div
                ref={allocateDialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby="allocate-carry-over-title"
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="outline-none relative z-10 p-5 sm:p-7 rounded-3xl border border-white/15 bg-slate-900/95 backdrop-blur-2xl shadow-2xl w-full max-w-md space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 text-teal-400 min-w-0">
                    <div className="min-w-0">
                      <h3 id="allocate-carry-over-title" className="text-xl font-bold text-slate-100">Put carry-over towards a goal</h3>
                      <p className="text-xs text-slate-400 truncate">Budget left over from earlier months</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeAllocateModal}
                    disabled={isAllocating}
                    aria-label="Close modal"
                    className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between text-sm">
                  <span className="text-slate-300 font-medium">Available</span>
                  <span className="text-[var(--on-surface)] font-bold text-base tabular-nums">{formatCurrency(remainingCarryOver)}</span>
                </div>


                <form onSubmit={handleConfirmAllocation} noValidate className="space-y-4">
                  <CustomSelect
                    label="Goal"
                    options={goalOptions}
                    value={targetGoalId}
                    onChange={(val) => {
                      setTargetGoalId(val);
                      const selected = goals.find((g) => String(g.id) === String(val));
                      setAllocateAmount(String(getSuggestedGoalAllocation(selected, remainingCarryOver, resolvedCurrency, exchangeRates)));
                      if (allocateError) setAllocateError('');
                    }}
                  />

                  <CustomNumberInput
                    currency={resolvedCurrency}
                    label={`Amount (${resolvedCurrency})`}
                    placeholder="Enter amount"
                    min={0.01}
                    step="0.01"
                    value={allocateAmount}
                    onChange={(e) => {
                      setAllocateAmount(e.target.value);
                      if (allocateError) setAllocateError('');
                    }}
                    required
                  />

                  {allocationPreview && (
                    <p className="text-xs text-slate-400">{allocationPreview}</p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {[50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={remainingCarryOver < preset}
                        onClick={() => {
                          setAllocateAmount(String(roundMoney(Math.min(remainingCarryOver, preset))));
                          if (allocateError) setAllocateError('');
                        }}
                        className="min-h-[44px] sm:min-h-[36px] py-1.5 px-3 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-300 border border-white/10 transition-colors cursor-pointer"
                      >
                        +{currencySymbol}{preset}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setAllocateAmount(String(remainingCarryOver));
                        if (allocateError) setAllocateError('');
                      }}
                      className="min-h-[44px] sm:min-h-[36px] py-1.5 px-3 rounded-lg text-xs font-semibold bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 transition-colors cursor-pointer"
                    >
                      Max ({formatCurrency(remainingCarryOver)})
                    </button>
                  </div>

                  {allocateError && (
                    <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                      {allocateError}
                    </div>
                  )}

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={closeAllocateModal}
                      disabled={isAllocating}
                      className="flex-1 min-h-[44px] py-3 rounded-xl font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors text-sm cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isAllocating}
                      className="btn-primary flex-1 min-h-[44px] py-3 rounded-xl text-sm"
                    >
                      {isAllocating ? 'Moving…' : 'Move to goal'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          </ModalPortal>
        )}
      </AnimatePresence>
    </div>
  );
}
