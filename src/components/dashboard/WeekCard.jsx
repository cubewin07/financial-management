import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { formatCurrency } from '../../utils/finance';
import { getWeekSummary } from '../../utils/insights';
import CardHeader from '../ui/CardHeader';

/** The last seven days beside what those weekdays usually cost. Bills and subscriptions are left out. */
export default function WeekCard({ expenses = [], defaultCurrency }) {
  const currency = defaultCurrency || 'NZD';
  const money = (value) => formatCurrency(value, currency);
  const { days, total, change, count } = useMemo(() => getWeekSummary({ expenses }), [expenses]);
  const scale = Math.max(1, ...days.flatMap((day) => [day.total, day.usual || 0]));
  let comparison = `${count} purchase${count === 1 ? '' : 's'}, bills left out`;
  if (change !== null) {
    comparison = change === 0 ? 'The same as a usual week' : `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than a usual week`;
  }

  return (
    <section className="glass-card p-4 sm:p-6" aria-label="Last 7 days">
      <CardHeader title="Last 7 days" eyebrow={change !== null ? 'Bills left out. The white mark is that weekday’s usual amount' : null} />
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <p className="text-2xl font-bold tracking-tight tabular-nums text-[var(--on-surface)]">{money(total)}</p>
        <p className={`text-sm ${change > 0 ? 'text-amber-300' : change < 0 ? 'text-emerald-300' : 'text-[var(--on-surface-variant)]'}`}>{comparison}</p>
      </div>
      <ul className="mt-4 grid grid-cols-7 gap-2 sm:gap-3">
        {days.map((day) => {
          const label = `${format(parseISO(day.date), 'EEEE, MMMM d')}: ${day.total > 0 ? money(day.total) : 'nothing spent'}${day.usual !== null ? `, usually ${money(day.usual)}` : ''}`;
          return (
            <li key={day.date} title={label} className="min-w-0">
              <span className="sr-only">{label}</span>
              <div aria-hidden="true" className="relative h-20 border-b border-white/15">
                <div
                  className="absolute bottom-0 inset-x-0 mx-auto max-w-[28px] rounded-t bg-[var(--primary)]"
                  style={{ height: `${(day.total / scale) * 100}%` }}
                />
                {day.usual > 0 && (
                  <span
                    className="absolute inset-x-0 mx-auto max-w-[36px] h-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                    style={{ bottom: `calc(${(day.usual / scale) * 100}% - 1px)` }}
                  />
                )}
              </div>
              <p aria-hidden="true" className={`mt-1.5 text-center text-xs ${day.isToday ? 'font-semibold text-[var(--on-surface)]' : 'text-[var(--outline)]'}`}>
                {day.isToday ? 'Today' : day.weekday}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
