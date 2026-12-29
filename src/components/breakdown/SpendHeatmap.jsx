import { addDays, differenceInCalendarDays, format, getISODay, parseISO, subDays } from 'date-fns';
import { formatCurrency } from '../../utils/finance';
import CardHeader from '../ui/CardHeader';

const STEPS = [0.14, 0.32, 0.56, 0.85];
const MAX_WEEKS = 53;
const DAY_LABELS = { 1: 'Mon', 3: 'Wed', 5: 'Fri', 7: 'Sun' };

/** Every day of a longer period as a small square, one column a week, darker to brighter by amount. */
export default function SpendHeatmap({ expenses = [], start, end, defaultCurrency = 'NZD' }) {
  const totals = {};
  for (const expense of expenses) {
    const key = String(expense?.date || '').slice(0, 10);
    totals[key] = (totals[key] || 0) + (Number(expense?.amount) || 0);
  }
  const last = parseISO(end);
  const oldest = subDays(last, MAX_WEEKS * 7 - 1);
  const first = parseISO(start) < oldest ? oldest : parseISO(start);
  const days = Array.from({ length: Math.max(1, differenceInCalendarDays(last, first) + 1) }, (_, index) => addDays(first, index));
  const spent = days.map((day) => totals[format(day, 'yyyy-MM-dd')] || 0).filter((value) => value > 0).sort((a, b) => a - b);
  // Steps come from the spread of the days themselves, so one very large day doesn't wash out the rest.
  const cut = (share) => spent[Math.min(spent.length - 1, Math.floor(spent.length * share))] ?? 0;
  const cuts = [cut(0.25), cut(0.5), cut(0.8)];
  const lead = getISODay(first) - 1;
  const weeks = Math.ceil((lead + days.length) / 7);
  const months = days.filter((day, index) => index === 0 || day.getDate() === 1);
  const money = (value) => formatCurrency(value, defaultCurrency);
  const busiest = days.reduce((best, day) => ((totals[format(day, 'yyyy-MM-dd')] || 0) > (totals[format(best, 'yyyy-MM-dd')] || 0) ? day : best), days[0]);
  const free = days.length - spent.length;
  const summary = `${free} day${free === 1 ? '' : 's'} with no spending${spent.length > 0 ? `. The biggest day was ${format(busiest, 'MMMM d')}, ${money(spent.at(-1))}` : ''}`;
  const columnOf = (day) => Math.floor((lead + differenceInCalendarDays(day, first)) / 7) + 2;

  return (
    <section className="glass-card p-4 sm:p-6" aria-label="Spending day by day">
      <CardHeader title="Day by day" eyebrow={summary} />
      {/* The newest weeks matter most, so a narrow screen starts scrolled to the right-hand end. */}
      <div className="overflow-x-auto pb-1" dir="rtl" tabIndex={0} role="group" aria-label="Daily spending, one column a week">
        <div
          dir="ltr"
          className="grid gap-[3px] mr-auto"
          style={{
            gridTemplateColumns: `34px repeat(${weeks}, minmax(0, 1fr))`,
            gridTemplateRows: 'auto repeat(7, 14px)',
            paddingRight: 16, // room for the name of a month that has only just started
            minWidth: 50 + weeks * 14,
            maxWidth: 50 + weeks * 27,
          }}
        >
          {months
            // A first partial month needs room before the next label.
            .filter((day, index) => index !== 0 || months.length === 1 || columnOf(months[1]) - columnOf(day) >= 3)
            .map((day) => (
              <span key={format(day, 'yyyy-MM')} className="text-xs text-[var(--outline)] whitespace-nowrap w-0" style={{ gridRow: 1, gridColumn: columnOf(day) }} aria-hidden="true">
                {format(day, 'MMM')}
              </span>
            ))}
          {Object.entries(DAY_LABELS).map(([row, label]) => (
            <span key={label} className="pr-2 text-[11px] leading-[14px] text-[var(--outline)]" style={{ gridRow: Number(row) + 1, gridColumn: 1 }} aria-hidden="true">
              {label}
            </span>
          ))}
          {days.map((day) => {
            const value = totals[format(day, 'yyyy-MM-dd')] || 0;
            const step = value > 0 ? cuts.filter((limit) => value > limit).length : -1;
            return (
              <span
                key={format(day, 'yyyy-MM-dd')}
                title={`${format(day, 'EEE, MMM d, yyyy')}: ${value > 0 ? money(value) : 'nothing spent'}`}
                className="rounded-[3px]"
                style={{
                  gridRow: getISODay(day) + 1,
                  gridColumn: columnOf(day),
                  backgroundColor: step >= 0 ? `rgba(226, 189, 107, ${STEPS[step]})` : 'rgba(255, 255, 255, 0.05)',
                }}
              />
            );
          })}
        </div>
      </div>
      {spent.length > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--outline)]">
          <span>Less</span>
          {STEPS.map((step) => (
            <span key={step} aria-hidden="true" className="w-3.5 h-3.5 rounded-[3px]" style={{ backgroundColor: `rgba(226, 189, 107, ${step})` }} />
          ))}
          <span>More</span>
        </p>
      )}
    </section>
  );
}
