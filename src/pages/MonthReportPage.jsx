import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Check, Send } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import EmptyState from '../components/shell/EmptyState';
import CardHeader from '../components/ui/CardHeader';
import { CustomSelect } from '../components/ui/forms';
import useUserRows from '../hooks/useUserRows';
import { formatCurrency, formatMonthLabel, formatShortDate, getCategoryBadgeStyle } from '../utils/finance';
import { buildMonthReport, formatMonthReportSummary, getReportMonths, previousMonthKey } from '../utils/monthReport';

function Stat({ label, value, note }) {
  return (
    <div className="min-w-0">
      <p className="card-eyebrow">{label}</p>
      <p className="mt-1 text-lg sm:text-xl font-extrabold tabular-nums text-[var(--on-surface)] truncate">{value}</p>
      {note ? <p className="text-[11px] text-[var(--on-surface-variant)] tabular-nums">{note}</p> : null}
    </div>
  );
}

function Change({ amount, currency, lowerIsBetter = true }) {
  if (!amount) return <span className="text-[11px] text-[var(--on-surface-variant)]">same as last month</span>;
  const up = amount > 0;
  const good = lowerIsBetter ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${good ? 'text-emerald-300' : 'text-rose-300'}`}>
      <Icon size={12} aria-hidden="true" />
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

  const report = useMemo(
    () => buildMonthReport({ month, expenses, budget, categoryLimits: limits, incomeEntries, expectedIncome: monthlyBudget, netWorthSnapshots }),
    [month, expenses, budget, limits, incomeEntries, monthlyBudget, netWorthSnapshots],
  );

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
  const used = report.usedPercent ?? 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Month report"
        title={`${formatMonthLabel(month)} in review`}
        description={isCurrent ? 'This month so far, set against the plan.' : 'Where the month went, set against the plan.'}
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
                className="btn-primary min-h-[44px] px-4 rounded-xl text-sm shrink-0"
              >
                {shared ? <Check size={16} /> : <Send size={16} />}
                {shared ? 'Shared' : shareState.status === 'sending' ? 'Sharing…' : (
                  <>
                    Share<span className="hidden sm:inline">&nbsp;with reviewers</span>
                  </>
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
          <section className="glass-card p-4 sm:p-6 space-y-5" aria-label="Month summary">
            <div>
              <p className="card-eyebrow">{isCurrent ? 'So far' : 'Result'}</p>
              <p className={`mt-1 text-2xl sm:text-4xl font-black tracking-tight tabular-nums ${over ? 'text-rose-300' : 'text-[var(--on-surface)]'}`}>
                {report.budget > 0 ? `${money(Math.abs(report.remaining))} ${over ? 'over' : 'under'} budget` : `${money(report.spent)} spent`}
              </p>
              {report.budget > 0 && (
                <div className="mt-3">
                  <div
                    className="h-2 rounded-full bg-white/[0.06] overflow-hidden"
                    role="meter"
                    aria-label="Budget used"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, used)}
                  >
                    <div
                      className={`h-full rounded-full ${over ? 'bg-rose-400' : 'bg-[var(--primary)]'}`}
                      style={{ width: `${Math.min(100, used)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--on-surface-variant)] tabular-nums">
                    {used}% of {money(report.budget)} used
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-white/[0.06]">
              <Stat
                label="Spent"
                value={money(report.spent)}
                note={`${report.expenseCount} expenses · ${money(report.recurringSpent)} recurring`}
              />
              <Stat
                label={`vs ${formatMonthLabel(previousMonthKey(month)).split(' ')[0]}`}
                value={`${report.spent >= report.previousSpent ? '+' : '−'}${money(Math.abs(report.spent - report.previousSpent))}`}
                note={`${money(report.previousSpent)} spent then`}
              />
              {report.income ? (
                <Stat
                  label="Income received"
                  value={money(report.income.received)}
                  note={`${report.income.kept >= 0 ? 'Kept' : 'Short'} ${money(Math.abs(report.income.kept))} after spending`}
                />
              ) : (
                <div className="min-w-0">
                  <p className="card-eyebrow">Income received</p>
                  <Link to="/settings" className="mt-1 inline-flex text-sm font-semibold text-[var(--primary)] hover:underline min-h-[32px] items-center">
                    Log income in Settings
                  </Link>
                </div>
              )}
              <Stat
                label="Net worth"
                value={report.netWorth ? money(report.netWorth.value) : '—'}
                note={
                  report.netWorth?.change != null ? (
                    <Change amount={report.netWorth.change} currency={currency} lowerIsBetter={false} />
                  ) : report.netWorth ? 'first reading' : 'no reading this month'
                }
              />
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <section className="glass-card p-4 sm:p-6" aria-label="Spending by category">
              <CardHeader
                title="By category"
                eyebrow={report.overLimit.length > 0 ? `${report.overLimit.length} over limit` : 'All within limits'}
              />
              <ul className="space-y-2">
                {report.categories.map((category) => (
                  <li key={category.name} className="card-row px-3.5 py-2 min-h-[52px] grid grid-cols-[1fr_auto] items-center gap-3">
                    <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="px-1.5 py-px rounded-md border text-[11px] font-semibold" style={getCategoryBadgeStyle(category.name)}>
                        {category.name}
                      </span>
                      <Change amount={category.change} currency={currency} />
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold tabular-nums text-[var(--on-surface)]">{money(category.spent)}</p>
                      {category.limit ? (
                        <p className={`text-[11px] tabular-nums ${category.overLimit ? 'text-rose-300 font-semibold' : 'text-[var(--on-surface-variant)]'}`}>
                          {category.overLimit ? 'over ' : 'of '}
                          {money(category.limit)} limit
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass-card p-4 sm:p-6" aria-label="Biggest purchases">
              <CardHeader title="Biggest purchases" eyebrow="Excluding subscriptions" />
              {report.biggest.length > 0 ? (
                <ol className="space-y-2">
                  {report.biggest.map((expense) => (
                    <li key={expense.id} className="card-row px-3.5 py-2.5 grid grid-cols-[1fr_auto] items-center gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--on-surface)] truncate">{expense.note || expense.category}</p>
                        <p className="text-[11px] text-[var(--on-surface-variant)]">
                          {formatShortDate(expense.date)} · {expense.category}
                        </p>
                      </div>
                      <span className="text-sm font-extrabold tabular-nums text-[var(--on-surface)]">{money(expense.amount)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-[var(--on-surface-variant)]">Only subscriptions this month.</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
