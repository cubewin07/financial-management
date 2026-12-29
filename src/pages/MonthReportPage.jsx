import { useMemo, useState } from 'react';
import { parseISO } from 'date-fns';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Check, Send } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import EmptyState from '../components/shell/EmptyState';
import CardHeader from '../components/ui/CardHeader';
import { CustomSelect } from '../components/ui/forms';
import useUserRows from '../hooks/useUserRows';
import { CategoryTile } from '../components/ui/CategoryIcon';
import CashFlowCard from '../components/charts/CashFlowCard';
import SpendCalendar from '../components/breakdown/SpendCalendar';
import CumulativeChart from '../components/charts/CumulativeChart';
import MonthlyHistoryChart from '../components/charts/MonthlyHistoryChart';
import { SeriesKey } from '../components/charts/ChartTooltip';
import { CHART } from '../components/charts/chartTheme';
import { formatCurrency, formatMonthLabel, formatShortDate, getCategoryColor, getLocalDateString } from '../utils/finance';
import {
  buildMonthReport,
  formatMonthReportSummary,
  getMonthRunningTotals,
  getMonthlyHistory,
  getReportMonths,
  previousMonthKey,
} from '../utils/monthReport';
import { getCashFlow, getSpendingDays, getUsualSpendBy } from '../utils/insights';
import { getTransactionsPath } from '../utils/transactionSearch';
import FitAmount from '../components/ui/FitAmount';

function Stat({ label, value, note }) {
  return (
    <div className="min-w-0 py-3 sm:py-4 sm:px-5 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between flex-wrap gap-x-3">
      <p className="stat-label">{label}</p>
      <div className="whitespace-nowrap text-base md:text-lg xl:text-xl font-bold tabular-nums text-[var(--on-surface)] sm:mt-0.5">{value}</div>
      {note ? <p className="w-full text-xs text-[var(--outline)] sm:mt-0.5">{note}</p> : null}
    </div>
  );
}

/** Direction in words and an arrow; the colour only says whether it helps or hurts. */
function Change({ amount, currency }) {
  if (!amount) return <span className="text-xs text-[var(--outline)]">No change</span>;
  const up = amount > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs tabular-nums whitespace-nowrap ${up ? 'text-amber-300' : 'text-emerald-300'}`}>
      <Icon size={13} aria-hidden="true" />
      {formatCurrency(Math.abs(amount), currency)} {up ? 'more' : 'less'}
    </span>
  );
}

export default function MonthReportPage({
  expenses = [],
  snapshots = [],
  currentMonth,
  effectiveBudget = 0,
  monthlyBudget = 0,
  categoryLimits = {},
  incomeEntries = [],
  userId = null,
  defaultCurrency = 'NZD',
  canShare = false,
  onShare,
}) {
  const currency = defaultCurrency || 'NZD';
  const money = (value) => formatCurrency(value, currency);
  const months = useMemo(() => getReportMonths(expenses, currentMonth), [expenses, currentMonth]);
  // Early in a month, last month is the one worth closing out.
  const defaultMonth =
    new Date().getDate() <= 7 && months.includes(previousMonthKey(currentMonth)) ? previousMonthKey(currentMonth) : currentMonth;
  const [month, setMonth] = useState(defaultMonth);
  const [shareState, setShareState] = useState({ month: null, status: 'idle', error: '' });
  const { rows: netWorthSnapshots } = useUserRows('net_worth_snapshots', userId, { orderBy: 'month', ascending: true });

  const snapshot = snapshots.find((s) => s.month === month);
  const isCurrent = month === currentMonth;
  const budget = isCurrent ? effectiveBudget : Number(snapshot?.budget) || monthlyBudget;
  const limits = !isCurrent && snapshot?.category_limits ? snapshot.category_limits : categoryLimits;

  const today = getLocalDateString();
  const report = useMemo(
    () =>
      buildMonthReport({
        month,
        expenses,
        budget,
        categoryLimits: limits,
        incomeEntries,
        expectedIncome: monthlyBudget,
        netWorthSnapshots,
        asOf: today,
      }),
    [month, expenses, budget, limits, incomeEntries, monthlyBudget, netWorthSnapshots, today],
  );
  const history = useMemo(
    () => getMonthlyHistory({ expenses, snapshots, currentMonth, budget: effectiveBudget }),
    [expenses, snapshots, currentMonth, effectiveBudget],
  );
  const running = useMemo(() => getMonthRunningTotals({ expenses, month, asOf: today }), [expenses, month, today]);

  const cashFlow = useMemo(() => getCashFlow({ expenses, incomeEntries, currentMonth }), [expenses, incomeEntries, currentMonth]);
  const monthExpenses = useMemo(() => expenses.filter((expense) => String(expense?.date || '').slice(0, 7) === month), [expenses, month]);
  const throughDay = isCurrent ? Number(today.slice(8, 10)) : running.length;
  const usualByNow = useMemo(() => getUsualSpendBy({ expenses, month, throughDay }), [expenses, month, throughDay]);
  const spendingDays = getSpendingDays(monthExpenses, throughDay);

  const shared = shareState.month === month && shareState.status === 'done';
  const handleShare = async () => {
    setShareState({ month, status: 'sending', error: '' });
    try {
      await onShare(month, formatMonthReportSummary(report, currency));
      setShareState({ month, status: 'done', error: '' });
    } catch (err) {
      setShareState({ month, status: 'idle', error: err?.message || 'Could not share the report.' });
    }
  };

  const over = report.budget > 0 && report.remaining < 0;
  const overNames = report.overLimit.map((category) => category.name);
  const limitsLine =
    overNames.length > 0
      ? `${new Intl.ListFormat('en', { type: 'conjunction' }).format(overNames)} went over ${overNames.length === 1 ? 'its limit' : 'their limits'}, by ${money(
          report.overLimit.reduce((sum, category) => sum + category.spent - category.limit, 0),
        )}${overNames.length === 1 ? '' : ' together'}.`
      : report.categories.some((category) => category.limit)
        ? `Every category with a limit ${isCurrent ? 'is' : 'stayed'} within it.`
        : null;
  const used = report.usedPercent ?? 0;
  const monthName = formatMonthLabel(month).split(' ')[0];
  const previousName = formatMonthLabel(previousMonthKey(month)).split(' ')[0];
  const hasPrevious = running.some((day) => day.previous !== null);
  const spentChange = Math.round((report.spent - report.previousSpent) * 100) / 100;
  const usualGap = usualByNow === null ? null : Math.round((report.spent - usualByNow) * 100) / 100;
  const barMax = Math.max(1, ...report.categories.map((category) => Math.max(category.spent, category.limit || 0)));

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title={formatMonthLabel(month)}
        description={isCurrent ? 'The month so far, against your budget and last month.' : 'How the month went against your budget and the month before.'}
        actions={
          <>
            <CustomSelect
              className="min-w-0 sm:w-44"
              ariaLabel="Report month"
              options={months.map((key) => ({ value: key, label: formatMonthLabel(key) }))}
              value={month}
              onChange={setMonth}
            />
            {canShare && onShare && (
              <button
                type="button"
                onClick={handleShare}
                disabled={shared || shareState.status === 'sending' || report.expenseCount === 0}
                className="btn-primary !flex-none min-h-[44px] px-4 rounded-xl text-sm"
              >
                {shared ? <Check size={16} /> : <Send size={16} />}
                {shared ? 'Shared' : shareState.status === 'sending' ? 'Sharing…' : (
                  <span>
                    Share<span className="hidden sm:inline"> with reviewers</span>
                  </span>
                )}
              </button>
            )}
          </>
        }
      />
      {shareState.error && shareState.month === month && (
        <p role="alert" className="text-sm text-rose-300">{shareState.error}</p>
      )}

      {report.expenseCount === 0 ? (
        <div className="glass-card p-6">
          <EmptyState title="Nothing spent this month" description="Pick another month, or add expenses to see a report." />
        </div>
      ) : (
        <>
          <section className="glass-card p-4 sm:p-7 pb-1 sm:pb-3" aria-label="Month summary">
            <div className="grid grid-cols-1 gap-5 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
              <div className="min-w-0 flex flex-col">
                <h3 className="stat-label">
                  {report.budget > 0 ? (over ? 'Over budget by' : isCurrent ? 'Left in the budget' : 'Under budget by') : 'Spent'}
                </h3>
                <p className={`mt-1 text-4xl sm:text-5xl lg:text-4xl xl:text-5xl font-bold tracking-tight tabular-nums leading-none ${over ? 'text-[var(--error)]' : 'text-[var(--on-surface)]'}`}>
                  <FitAmount>{money(report.budget > 0 ? Math.abs(report.remaining) : report.spent)}</FitAmount>
                </p>
                {limitsLine && <p className="mt-3 text-sm text-[var(--on-surface-variant)] text-pretty max-w-[42ch]">{limitsLine}</p>}
                {usualGap !== null && Math.abs(usualGap) >= 1 && (
                  <p className="mt-2 text-sm text-[var(--on-surface-variant)] text-pretty max-w-[42ch]">
                    <span className={`font-semibold ${usualGap > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {money(Math.abs(usualGap))} {usualGap > 0 ? 'more' : 'less'}
                    </span>{' '}
                    than you usually spend {isCurrent ? 'by this day' : 'in a month'}.
                  </p>
                )}
                {report.budget > 0 && (
                  <div className="mt-5 lg:mt-auto lg:pt-6">
                    <div
                      className="h-2 rounded-full bg-white/10 overflow-hidden"
                      role="meter"
                      aria-label="Budget used"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.min(100, used)}
                    >
                      <div
                        className={`h-full rounded-full ${over ? 'bg-[var(--error)]' : 'bg-[var(--primary)]'}`}
                        style={{ width: `${Math.min(100, used)}%` }}
                      />
                    </div>
                    <p className="mt-2.5 text-xs text-[var(--on-surface-variant)]">
                      {used}% of {money(report.budget)} used
                    </p>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)] mb-1">
                  <span className="inline-flex items-center gap-1.5"><SeriesKey color={CHART.spend} /> {monthName}</span>
                  {hasPrevious && <span className="inline-flex items-center gap-1.5"><SeriesKey color={CHART.compare} /> {previousName}</span>}
                </div>
                <div className="h-44 sm:h-56">
                  <CumulativeChart
                    data={running}
                    currency={currency}
                    limit={report.budget}
                    isMonth
                    series={[
                      ...(hasPrevious ? [{ key: 'previous', label: `by this day in ${previousName}`, color: CHART.compare }] : []),
                      { key: 'actual', label: 'spent', color: CHART.spend, area: true },
                    ]}
                    summary={`Running total for ${formatMonthLabel(month)}, reaching ${money(report.spent)}.`}
                  />
                </div>
              </div>
            </div>

            <div className="ledger-row mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-4">
              <Stat label="Spent" value={money(report.spent)} note={`${money(report.spent / throughDay)} a day, ${spendingDays.free} day${spendingDays.free === 1 ? '' : 's'} with no purchases`} />
              <Stat
                label={isCurrent ? `Against ${previousName} so far` : `Against ${previousName}`}
                value={`${spentChange > 0 ? '+' : spentChange < 0 ? '−' : ''}${money(Math.abs(spentChange))}`}
                note={isCurrent ? `${money(report.previousSpent)} by the same day` : `${money(report.previousSpent)} spent then`}
              />
              <Stat
                label="Income received"
                value={
                  report.income ? (
                    money(report.income.received)
                  ) : (
                    <Link to="/settings" className="text-sm font-semibold text-[var(--primary)] hover:underline min-h-[32px] inline-flex items-center">
                      Log income
                    </Link>
                  )
                }
                note={report.income ? `${money(Math.abs(report.income.kept))} ${report.income.kept >= 0 ? `left, ${Math.round((report.income.kept / report.income.received) * 100)}% of it` : 'short after spending'}` : null}
              />
              <Stat
                label="Net worth"
                value={report.netWorth ? money(report.netWorth.value) : <span className="text-sm font-medium text-[var(--outline)]">No reading yet</span>}
                note={
                  report.netWorth?.change
                    ? `${report.netWorth.change > 0 ? 'Up' : 'Down'} ${money(Math.abs(report.netWorth.change))} on ${previousName}`
                    : report.netWorth && report.netWorth.change === null
                      ? 'First reading'
                      : null
                }
              />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[7fr_5fr] items-start">
            <section className="glass-card p-4 sm:p-6" aria-label="Spending by category">
              <CardHeader
                title="By category"
                eyebrow={
                  report.overLimit.length > 0
                    ? `${report.overLimit.length} over the limit. The white line is the limit`
                    : report.categories.some((category) => category.limit)
                      ? 'All within their limits. The white line is the limit'
                      : `Compared with ${previousName}`
                }
              />
              <ul className="space-y-4">
                {report.categories.map((category) => (
                  <li key={category.name}>
                    <Link
                      to={getTransactionsPath({ category: category.name, month })}
                      className="block -mx-2 px-2 py-1 -my-1 rounded-lg hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="font-medium text-[var(--on-surface)]">{category.name}</span>
                        <span className="ml-auto font-semibold tabular-nums text-[var(--on-surface)]">{money(category.spent)}</span>
                      </div>
                      <div className="relative mt-1.5 h-2.5" aria-hidden="true">
                        <div
                          className="h-full rounded-r"
                          style={{ width: `${(category.spent / barMax) * 100}%`, backgroundColor: getCategoryColor(category.name) }}
                        />
                        {category.limit ? (
                          <span
                            className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                            style={{ left: `calc(${(category.limit / barMax) * 100}% - 1px)` }}
                          />
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                        <Change amount={category.change} currency={currency} />
                        {category.limit ? (
                          <span className={category.overLimit ? 'text-rose-300 font-semibold' : 'text-[var(--outline)]'}>
                            {category.overLimit
                              ? `${money(category.spent - category.limit)} over the ${money(category.limit)} limit`
                              : `${money(category.limit)} limit`}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <div className="space-y-5 sm:space-y-6 min-w-0">
              <section className="glass-card p-4 sm:p-6" aria-label="Biggest purchases">
                <CardHeader title="Biggest purchases" eyebrow="Subscriptions left out" className="!mb-2" />
                {report.biggest.length > 0 ? (
                  <ol className="ruled-list">
                    {report.biggest.map((expense) => (
                      <li key={expense.id} className="py-3 last:pb-0 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <CategoryTile category={expense.category} />
                        <div className="min-w-0 flex-[1_1_6rem]">
                          <p className="text-sm font-semibold text-[var(--on-surface)] break-words">{expense.note || expense.category}</p>
                          <p className="text-xs text-[var(--on-surface-variant)]">
                            {expense.category}, {formatShortDate(expense.date)}
                          </p>
                        </div>
                        <span className="ml-auto text-sm font-bold tabular-nums text-[var(--on-surface)]">{money(expense.amount)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-[var(--on-surface-variant)] pt-2">Only subscriptions this month.</p>
                )}
              </section>

              {history.length > 1 && (
                <section className="glass-card p-4 sm:p-6" aria-label="Spending by month">
                  <CardHeader title="Month by month" eyebrow="The white line is that month’s budget. Pick a bar to open the month" />
                  <div className="h-48">
                    <MonthlyHistoryChart
                      data={history}
                      currency={currency}
                      selected={month}
                      onSelect={(key) => months.includes(key) && setMonth(key)}
                    />
                  </div>
                </section>
              )}
            </div>
          </div>

          <div className={cashFlow.length > 0 ? 'grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2 items-start' : ''}>
            <CashFlowCard cashFlow={cashFlow} currency={currency} />
            <SpendCalendar expenses={monthExpenses} defaultCurrency={currency} month={parseISO(`${month}-01`)} />
          </div>
        </>
      )}
    </div>
  );
}
