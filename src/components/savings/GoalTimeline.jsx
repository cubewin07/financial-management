import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { formatCurrency, formatMonthLabel } from '../../utils/finance';

const MAX_MONTHS = 60;

const describeGap = (months) => `${Math.abs(months)} month${Math.abs(months) === 1 ? '' : 's'} ${months > 0 ? 'late' : 'early'}`;

/** Months the forecast lands after the deadline: negative when early, null without a deadline or a date. */
// eslint-disable-next-line react-refresh/only-export-components -- small helper shared with the goal cards
export function getMonthsLate(goal, forecast) {
  if (!forecast?.month || !/^\d{4}-\d{2}/.test(String(goal?.deadline_date || ''))) return null;
  return differenceInCalendarMonths(parseISO(`${forecast.month}-01`), parseISO(`${String(goal.deadline_date).slice(0, 7)}-01`));
}

/**
 * When each goal is reached if the usual leftover goes into the goals (from getGoalForecast): a bar from
 * now to that month, with a white mark on the deadline.
 */
export default function GoalTimeline({ goals = [], forecast = {}, monthly = 0, currency = 'NZD' }) {
  const rows = goals
    .filter((goal) => forecast[goal.id])
    .map((goal) => {
      const { month, monthsAway } = forecast[goal.id];
      const late = getMonthsLate(goal, forecast[goal.id]);
      return { goal, month, end: monthsAway === null ? Infinity : monthsAway + 1, late, due: late === null ? null : monthsAway + 1 - late };
    })
    .sort((a, b) => (a.end === b.end ? 0 : a.end - b.end));
  if (rows.length === 0) return null;

  const max = Math.min(MAX_MONTHS, Math.max(1, ...rows.flatMap((row) => [Number.isFinite(row.end) ? row.end : MAX_MONTHS, row.due ?? 0])));
  const position = (months) => Math.min(100, Math.max(0, (months / max) * 100));

  return (
    <div className="min-w-0">
      <h3 className="stat-label">
        If {formatCurrency(monthly, currency)} a month goes to your goals
      </h3>
      <ul className="mt-3 space-y-3.5">
        {rows.map(({ goal, month, end, late, due }) => (
          <li key={goal.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="min-w-0 break-words font-medium text-[var(--on-surface)]">{goal.name}</span>
              <span className="ml-auto text-right">
                <span className="font-semibold text-[var(--on-surface)]">{month ? formatMonthLabel(month) : 'Over 20 years away'}</span>
                {late !== null && (
                  <span className={`ml-1.5 text-xs ${late > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>{late === 0 ? 'on time' : describeGap(late)}</span>
                )}
              </span>
            </div>
            <div className="relative mt-1.5 h-2.5 rounded-r bg-white/[0.05]" aria-hidden="true">
              <div className={`h-full rounded-r ${late > 0 ? 'bg-amber-400' : 'bg-[var(--secondary-container)]'}`} style={{ width: `${position(end)}%` }} />
              {due !== null && due > 0 && (
                <span
                  className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                  style={{ left: `calc(${position(due)}% - 1px)` }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.some((row) => row.due > 0) && <p className="mt-3 text-xs text-[var(--outline)]">The white line is the deadline</p>}
    </div>
  );
}
