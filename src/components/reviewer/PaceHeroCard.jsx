import { CARD, STATUS } from './styles';
import { formatCurrency } from '../../utils/finance';

export default function PaceHeroCard({
  name = '',
  monthLabel = '',
  pace = {},
  status = 'on-track',
  currency = 'NZD',
  children = null,
}) {
  const budget = Number(pace?.monthlyBudget ?? pace?.budget ?? 0);
  const remaining = Number(pace?.remaining ?? 0);
  const rawSpent = Number(
    pace?.monthSpent ??
      (budget > 0 ? budget - remaining : Number(pace?.dailyAvg ?? 0) * Number(pace?.currentDay ?? 1)),
  );
  const spent = Number.isFinite(rawSpent) ? rawSpent : 0;
  const projectedEnd = Number(pace?.projectedEndSpend ?? 0);
  const spentPct = pace?.budgetSpentPercent;
  const elapsedPct = pace?.monthElapsedPercent ?? 0;

  const statusMeta = STATUS[status] || STATUS.none;
  const hasBudget = status !== 'none';
  const money = (value) => formatCurrency(value, currency);

  let verdict = 'No monthly budget set';
  if (status === 'on-track') {
    const isEarly = Number(pace?.currentDay) > 0 && Number(pace?.currentDay) < 7;
    verdict = isEarly || projectedEnd > budget
      ? `${money(Math.max(0, remaining))} left this month`
      : `Heading for ${money(Math.max(0, budget - projectedEnd))} under budget`;
  } else if (status === 'watch' || (status === 'over' && remaining >= 0)) {
    verdict = `Heading for ${money(Math.max(0, projectedEnd - budget))} over budget`;
  } else if (status === 'over') {
    verdict = `${money(Math.abs(remaining))} over budget`;
  }

  const safeSpentPct = Math.min(100, Math.max(0, spentPct ?? 0));
  const safeElapsedPct = Math.min(100, Math.max(0, elapsedPct));

  const figures = [
    { label: 'Spent', value: money(spent), note: hasBudget ? `of ${money(budget)}` : null },
    ...(hasBudget ? [{ label: 'Left', value: money(remaining), tone: remaining < 0 ? 'text-rose-300' : '' }] : []),
    { label: 'Spent a day', value: money(pace?.dailyAvg ?? 0), note: 'on average' },
    ...(hasBudget ? [{ label: 'Can spend a day', value: money(pace?.safeDailyAllowance ?? 0), note: 'to stay in budget' }] : []),
  ];

  return (
    <section className={`${CARD} p-4 sm:p-7 pb-1 sm:pb-3`} aria-label={`${name ? `${name}'s ` : ''}${monthLabel} so far`}>
      <div className={children ? 'grid gap-6 lg:gap-8 lg:grid-cols-[4fr_7fr] lg:items-center' : ''}>
        <div>
          <p className="stat-label">{monthLabel} so far</p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--on-surface)] text-balance">{verdict}</h2>

          {hasBudget && (
            <>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={safeSpentPct}
                aria-label={`${Math.round(spentPct ?? 0)}% of budget spent, ${safeElapsedPct}% of the month elapsed`}
                className="relative mt-5 h-2.5 rounded-full bg-white/10"
              >
                <div className={`h-full rounded-full ${statusMeta.bar}`} style={{ width: `${safeSpentPct}%` }} />
                <div
                  aria-hidden="true"
                  className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)] pointer-events-none"
                  style={{ left: `clamp(0px, calc(${safeElapsedPct}% - 1px), calc(100% - 2px))` }}
                />
              </div>
              <p className="mt-2.5 text-xs text-[var(--on-surface-variant)]">
                {Math.round(spentPct ?? 0)}% spent, {Math.round(safeElapsedPct)}% of the month gone (the white line)
              </p>
              {pace?.projectedRange && Number(pace.currentDay) >= 7 && (
                <p className="mt-1 text-xs text-[var(--on-surface-variant)]">Most likely to finish between {money(pace.projectedRange.low)} and {money(pace.projectedRange.high)}</p>
              )}
            </>
          )}
        </div>
        {children}
      </div>

      <div className={`ledger-row mt-5 sm:mt-6 grid grid-cols-1 ${hasBudget ? 'sm:grid-cols-4' : 'sm:grid-cols-2'}`}>
        {figures.map((figure) => (
          <div key={figure.label} className="min-w-0 py-3 sm:py-4 sm:px-5 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between gap-x-3">
            <p className="stat-label">{figure.label}</p>
            <div className="text-right sm:text-left">
              <p className={`whitespace-nowrap text-base md:text-lg xl:text-xl font-bold tabular-nums sm:mt-0.5 ${figure.tone || 'text-[var(--on-surface)]'}`}>{figure.value}</p>
              {figure.note && <p className="text-xs text-[var(--outline)]">{figure.note}</p>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
