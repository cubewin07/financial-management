import { useState } from 'react';
import { addDays, differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { formatCompactCurrency, formatCurrency, getWeekOverWeekBreakdown, getWeekdayAverages } from '../../utils/finance';
import EmptyState from '../ui/EmptyState';
import CardHeader from '../ui/CardHeader';

const WEEK_START_DAYS = [1, 8, 15, 22, 29];
const FULL_DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

/** How many days of the period fall on the 1st to 7th, 8th to 14th and so on. */
function countMonthWeekDays(range, expenses) {
  const dates = expenses.map((expense) => String(expense?.date || '').slice(0, 10)).filter(Boolean).sort();
  const start = parseISO(range?.start || dates[0]);
  const end = parseISO(range?.end || dates.at(-1));
  const counts = [0, 0, 0, 0, 0];
  for (let day = start; day <= end; day = addDays(day, 1)) counts[Math.min(4, Math.floor((day.getDate() - 1) / 7))] += 1;
  return counts;
}

/** What a typical Monday, Tuesday… costs, and how the spending falls across the weeks of the month. */
export default function DayOfWeekChart({ expenses = [], defaultCurrency = 'NZD', period = 'current-month', customRange = null, range = null }) {
  const [selectedDay, setSelectedDay] = useState(null);
  const money = (value) => formatCurrency(value, defaultCurrency);
  const days = getWeekdayAverages(expenses, range);
  const weekTotals = getWeekOverWeekBreakdown(expenses);
  const maxAverage = Math.max(...days.map((day) => day.average), 0);

  const startDate = customRange?.start ? parseISO(customRange.start) : null;
  const endDate = customRange?.end ? parseISO(customRange.end) : null;
  const isLongCustomRange = period === 'custom' && startDate && endDate && isValid(startDate) && isValid(endDate)
    && differenceInCalendarDays(endDate, startDate) > 31;
  const isMultiMonth = period === 'last-90-days' || period === 'this-year' || period === 'all-time' || isLongCustomRange;

  if (maxAverage <= 0) {
    return (
      <div className="glass-card p-4 sm:p-6">
        <EmptyState title="No patterns yet" description="Add a few expenses to see which days cost you the most." />
      </div>
    );
  }

  // Over several months the last days of a month come round less often, so compare a day, not a total.
  const weekDays = isMultiMonth ? countMonthWeekDays(range, expenses) : null;
  const weeks = weekTotals.map((week, index) => ({ ...week, total: weekDays ? (weekDays[index] > 0 ? week.total / weekDays[index] : 0) : week.total }));
  const todayOfMonth = new Date().getDate();
  const isUpcomingWeek = (week, index) => period === 'current-month' && week.total === 0 && WEEK_START_DAYS[index] > todayOfMonth;
  const maxWeek = Math.max(...weeks.map((week) => week.total), 1);
  const active = days.find((day) => day.day === selectedDay) || days.find((day) => day.average === maxAverage);
  const activeName = FULL_DAY_NAMES[active.day];

  return (
    <section className="glass-card p-4 sm:p-6 h-full" aria-label="Average spend by day of the week">
      <CardHeader title="A typical week" eyebrow="Average spent on each day of the week" />

      <div className="grid grid-cols-7 gap-1.5 sm:gap-3 items-end h-40 sm:h-44">
        {days.map((day) => {
          const isActive = active.day === day.day;
          return (
            <button
              key={day.day}
              type="button"
              aria-pressed={selectedDay === day.day}
              aria-label={`${FULL_DAY_NAMES[day.day]}: ${money(day.average)} on average`}
              onClick={() => setSelectedDay((current) => (current === day.day ? null : day.day))}
              className="group h-full min-h-[44px] flex flex-col items-center justify-end gap-1.5 rounded-lg hover:bg-white/[0.03] transition-colors"
            >
              <div title={money(day.average)} className="hidden sm:block text-xs font-semibold tabular-nums text-[var(--on-surface)]">
                {formatCompactCurrency(day.average, defaultCurrency)}
              </div>
              <span className="w-full flex-1 flex items-end justify-center border-b border-white/15">
                <span
                  className={`w-full max-w-[28px] rounded-t transition-colors ${isActive ? 'bg-[var(--primary)]' : 'bg-[#7a6a45] group-hover:bg-[#92804f]'}`}
                  style={{ height: `${(day.average / maxAverage) * 100}%` }}
                />
              </span>
              <span className={`text-xs ${isActive ? 'font-semibold text-[var(--on-surface)]' : 'text-[var(--on-surface-variant)]'}`}>{day.day}</span>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-sm text-[var(--on-surface-variant)]" aria-live="polite">
        <strong className="font-semibold text-[var(--on-surface)]">{activeName}s: {money(active.average)} on average.</strong>{' '}
        {money(active.total)} over {active.count} {activeName}
        {active.count === 1 ? '' : 's'}, {active.percent}% of the total.
      </p>

      <div className="mt-5 pt-4 border-t border-[var(--rule)]">
        <h4 className="text-sm font-semibold text-[var(--on-surface)] mb-3">
          {isMultiMonth ? 'Average a day in each week of the month' : 'Week by week'}
        </h4>
        <ul className="grid grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-sm">
          {weeks.map((week, index) => (
            <li key={week.label} className="contents">
              <span className="text-[var(--on-surface-variant)]">{week.label}</span>
              <span className="h-2.5" aria-hidden="true">
                <span className="block h-full rounded-r bg-[#7a6a45]" style={{ width: `${(week.total / maxWeek) * 100}%` }} />
              </span>
              <span className={`text-right tabular-nums ${isUpcomingWeek(week, index) ? 'text-[var(--outline)]' : 'font-semibold text-[var(--on-surface)]'}`}>
                {isUpcomingWeek(week, index) ? 'Still to come' : money(week.total)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
