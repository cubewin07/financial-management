import { eachDayOfInterval, endOfMonth, format, getISODay, isAfter, isSameMonth, parseISO, startOfMonth } from 'date-fns';
import { formatCompactCurrency, formatCurrency } from '../../utils/finance';
import CardHeader from '../ui/CardHeader';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STEPS = [0.12, 0.3, 0.52, 0.8];

/** One month as a calendar, shaded by how much was spent each day. `month` is any day in it, this month by default. */
export default function SpendCalendar({ expenses = [], defaultCurrency = 'NZD', today = new Date(), month = today }) {
  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const totals = {};
  for (const expense of expenses) {
    const key = String(expense?.date || '').slice(0, 10);
    totals[key] = (totals[key] || 0) + (Number(expense?.amount) || 0);
  }
  // Steps come from the spread of this month's days, so one very large day doesn't wash out the rest.
  const spent = Object.values(totals).filter((value) => value > 0).sort((a, b) => a - b);
  const cut = (share) => spent[Math.min(spent.length - 1, Math.floor(spent.length * share))] ?? 0;
  const cuts = [cut(0.25), cut(0.5), cut(0.8)];
  const stepOf = (value) => cuts.filter((limit) => value > limit).length;
  const todayKey = format(today, 'yyyy-MM-dd');
  // A day's cell holds about five characters on a phone. If any amount is longer, the whole month drops the symbol.
  const withSymbol = spent.every((value) => formatCompactCurrency(value, defaultCurrency).length <= 5);
  const short = new Intl.NumberFormat('en-NZ', { notation: 'compact', maximumSignificantDigits: 3 });
  const quietDays = days.filter((day) => !isAfter(day, today) && !(totals[format(day, 'yyyy-MM-dd')] > 0)).length;

  return (
    <section className="glass-card p-4 sm:p-6" aria-label="Spending calendar">
      <CardHeader
        title={`Day by day in ${format(month, 'MMMM')}`}
        eyebrow={
          quietDays > 0
            ? `${quietDays} day${quietDays === 1 ? '' : 's'} with no spending${isSameMonth(month, today) ? ' so far' : ''}`
            : `Something was spent every day${isSameMonth(month, today) ? ' so far' : ''}`
        }
      />
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {WEEKDAYS.map((name) => (
          <span key={name} className="text-center text-xs text-[var(--outline)] pb-1" aria-hidden="true">
            {name}
          </span>
        ))}
        {days.map((day, index) => {
          const key = format(day, 'yyyy-MM-dd');
          const value = totals[key] || 0;
          const step = value > 0 ? stepOf(value) : -1;
          const isFuture = isAfter(day, parseISO(todayKey));
          const label = `${format(day, 'EEEE, MMMM d')}: ${isFuture && value === 0 ? 'still to come' : value > 0 ? formatCurrency(value, defaultCurrency) : 'nothing spent'}`;
          return (
            <div
              key={key}
              role="img"
              aria-label={label}
              title={label}
              className={`h-12 sm:h-14 rounded-lg p-1 sm:p-1.5 flex flex-col justify-between ${
                key === todayKey ? 'ring-2 ring-[var(--on-surface)]' : ''
              } ${isFuture && value === 0 ? 'border border-dashed border-white/10' : ''}`}
              style={{
                gridColumnStart: index === 0 ? getISODay(day) : undefined,
                backgroundColor: step >= 0 ? `rgba(226, 189, 107, ${STEPS[step]})` : isFuture ? undefined : 'rgba(255, 255, 255, 0.03)',
                color: step === 3 ? 'var(--on-primary)' : 'var(--on-surface)',
              }}
            >
              <span className={`text-[11px] leading-none ${step === 3 ? '' : 'text-[var(--on-surface-variant)]'}`}>{format(day, 'd')}</span>
              {value > 0 && (
                <span className="text-[11px] sm:text-xs font-semibold leading-none text-right">{withSymbol ? formatCompactCurrency(value, defaultCurrency) : short.format(value)}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
