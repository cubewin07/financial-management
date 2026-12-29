import { addDays, format, startOfDay } from 'date-fns';
import { formatCurrency, roundCurrency } from '../../utils/finance';
import { getUpcomingCharges } from '../../utils/subscriptions';

const KIND = {
  subscription: { label: 'Subscriptions', color: 'var(--primary)' },
  bill: { label: 'One-off bills', color: '#7a92c3' },
  expected: { label: 'Added by hand', color: '#5fae8c' },
};
const DAYS = 30;

/** The next 30 days as a strip of days, each with a bar as tall as what is due that day. */
export default function UpcomingCharges({ subscriptions = [], plannedBills = [], expectedBills = [], currency = 'NZD', today = new Date() }) {
  const money = (value) => formatCurrency(value, currency);
  const charges = getUpcomingCharges(subscriptions, plannedBills, { today, days: DAYS, expectedBills });
  const total = roundCurrency(charges.reduce((sum, charge) => sum + charge.amount, 0));
  const start = startOfDay(today);
  const days = Array.from({ length: DAYS + 1 }, (_, index) => {
    const date = addDays(start, index);
    const due = charges.filter((charge) => charge.date === format(date, 'yyyy-MM-dd'));
    return { date, due, total: due.reduce((sum, charge) => sum + charge.amount, 0) };
  });
  const max = Math.max(...days.map((day) => day.total), 1);
  const kinds = Object.keys(KIND).filter((kind) => charges.some((charge) => charge.kind === kind));

  if (charges.length === 0) {
    return (
      <div className="h-full flex flex-col justify-center">
        <h3 className="stat-label">Next 30 days</h3>
        <p className="mt-1 text-sm text-[var(--on-surface-variant)]">Nothing is due in the next 30 days.</p>
      </div>
    );
  }

  return (
    <section aria-label="Charges in the next 30 days" className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="stat-label">
          <strong className="font-semibold text-[var(--on-surface)]">{money(total)}</strong> due in the next 30 days
        </h3>
        {kinds.length > 1 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)]">
            {kinds.map((kind) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: KIND[kind].color }} aria-hidden="true" />
                {KIND[kind].label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-stretch gap-0.5 sm:gap-1 h-36 sm:h-40" aria-hidden="true">
        {days.map((day, index) => (
          <div
            key={day.date.getTime()}
            className={`relative flex-1 min-w-0 flex flex-col rounded-md ${day.total > 0 ? 'hover:bg-white/[0.05]' : ''}`}
            title={
              day.total > 0
                ? `${format(day.date, 'EEE, MMM d')}\n${day.due.map((charge) => `${charge.name}: ${money(charge.amount)}`).join('\n')}`
                : undefined
            }
          >
            <div className="flex-1 flex flex-col justify-end items-center gap-0.5 border-b border-white/15">
              {day.due.map((charge, chargeIndex) => (
                <span
                  key={`${charge.kind}-${charge.name}-${chargeIndex}`}
                  className="w-full max-w-[20px] first:rounded-t"
                  style={{ height: `${Math.max(4, (charge.amount / max) * 92)}%`, backgroundColor: KIND[charge.kind].color }}
                />
              ))}
            </div>
            <span className="relative h-5">
              {index % 7 === 0 && (
                <span className={`absolute top-1.5 whitespace-nowrap text-xs text-[var(--outline)] ${index === 0 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
                  {index === 0 ? 'Today' : format(day.date, 'MMM d')}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>

      <ul className="sr-only">
        {charges.map((charge, index) => (
          <li key={`${charge.date}-${charge.name}-${index}`}>
            {format(new Date(`${charge.date}T00:00:00`), 'd MMMM')}: {charge.name}, {money(charge.amount)}
          </li>
        ))}
      </ul>
    </section>
  );
}
