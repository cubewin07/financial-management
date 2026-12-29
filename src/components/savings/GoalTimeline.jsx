import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { getNiceTicks } from '../../utils/chartScale';
import { formatCurrency, formatMonthLabel } from '../../utils/finance';
import { getGoalForecast } from '../../utils/goalPlan';

const MAX_MONTHS = 60;

const describeGap = (months) => `${Math.abs(months)} month${Math.abs(months) === 1 ? '' : 's'} ${months > 0 ? 'late' : 'early'}`;

/** Months the forecast lands after the deadline: negative when early, null without a deadline or a date. */
// eslint-disable-next-line react-refresh/only-export-components -- small helper shared with the goal cards
export function getMonthsLate(goal, forecast) {
  if (!forecast?.month || !/^\d{4}-\d{2}/.test(String(goal?.deadline_date || ''))) return null;
  return differenceInCalendarMonths(parseISO(`${forecast.month}-01`), parseISO(`${String(goal.deadline_date).slice(0, 7)}-01`));
}

/** A round step and top for the slider, wide enough to try about twice the largest amount that matters. */
function getSliderScale(amounts) {
  const ticks = getNiceTicks(Math.max(1, ...amounts) * 2);
  return { step: ticks[1] / 20, max: ticks.at(-1) };
}

/**
 * When each goal is reached if `monthly` goes into the goals (from getGoalForecast): a bar from now to
 * that month, with a white mark on the deadline. The slider tries other amounts, and `presets`
 * ({ label, amount }) are one tap away.
 */
export default function GoalTimeline({ goals = [], forecast = {}, monthly = 0, currency = 'NZD', presets = [], onMonthlyChange }) {
  // Order and scale come from the smallest preset, so only the bars move while the slider does.
  const base = getGoalForecast(goals, Math.min(...presets.map((preset) => preset.amount)));
  const baseEnd = (goal) => (Number.isFinite(base[goal.id]?.monthsAway) ? base[goal.id].monthsAway + 1 : MAX_MONTHS);
  const rows = goals
    .filter((goal) => forecast[goal.id])
    .map((goal) => {
      const { month, monthsAway } = forecast[goal.id];
      const late = getMonthsLate(goal, forecast[goal.id]);
      return { goal, month, end: monthsAway === null ? Infinity : monthsAway + 1, late, due: late === null ? null : monthsAway + 1 - late };
    })
    .sort((a, b) => baseEnd(a.goal) - baseEnd(b.goal));
  if (rows.length === 0) return null;

  const max = Math.min(MAX_MONTHS, Math.max(1, ...rows.flatMap((row) => [baseEnd(row.goal), row.due ?? 0])));
  const position = (months) => Math.min(100, Math.max(0, (months / max) * 100));

  const { step, max: most } = getSliderScale(presets.map((preset) => preset.amount));
  const dated = rows.filter((row) => row.late !== null);
  const late = dated.filter((row) => row.late > 0).length;

  return (
    <div className="min-w-0">
      <label htmlFor="goal-monthly" className="stat-label block">
        If <strong className="font-semibold text-[var(--on-surface)] tabular-nums">{formatCurrency(monthly, currency)}</strong> a month goes to your goals
        {dated.length > 0 && `, ${late === 0 ? 'every deadline is met' : `${late} of ${dated.length} deadlines ${dated.length === 1 ? 'is' : 'are'} missed`}`}
      </label>
      <input
        id="goal-monthly"
        type="range"
        min={step}
        max={most}
        step={step}
        value={monthly}
        onChange={(event) => onMonthlyChange(Number(event.target.value))}
        aria-valuetext={`${formatCurrency(monthly, currency)} a month`}
        className="mt-1 block w-full h-11 sm:h-8 cursor-pointer accent-[var(--primary)]"
      />
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            aria-pressed={preset.amount === monthly}
            onClick={() => onMonthlyChange(preset.amount)}
            className={`btn-secondary min-h-[44px] sm:min-h-[32px] px-3 rounded-lg text-xs ${preset.amount === monthly ? '!bg-white/[0.12]' : ''}`}
          >
            {preset.label} {formatCurrency(preset.amount, currency)}
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-3.5">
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
