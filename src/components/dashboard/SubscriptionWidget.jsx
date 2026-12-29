import { useEffect, useState } from 'react';
import { formatCurrency } from '../../utils/finance';
import { getBillingAmount, getServicePresentation, getNextBillingDate, formatNextBilling, getUpcomingCharges } from '../../utils/subscriptions';
import { describeDue, sortPlannedBills } from '../../utils/plannedBills';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import EmptyState from '../shell/EmptyState';
import CardHeader from '../ui/CardHeader';

function SubscriptionWidgetLogo({ logoUrl, name, displayColor, displayInitials }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  if (logoUrl && !imgError) {
    return (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-9 h-9 rounded-xl object-cover border border-white/15 bg-[var(--surface-container-high)]"
      />
    );
  }

  return (
    <div
      className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-label-sm text-slate-950 border border-white/20"
      style={{ backgroundColor: displayColor }}
    >
      {displayInitials}
    </div>
  );
}

/** What is about to be charged, soonest first: subscriptions, one-off bills and the ones entered by hand each month. */
export default function SubscriptionWidget({ subscriptions = [], plannedBills = [], expectedBills = [], defaultCurrency }) {
  const currency = defaultCurrency || 'NZD';
  const activeSubs = (subscriptions || []).filter((s) => s.active !== false);
  const renewals = activeSubs.map((sub) => {
    const { name, initials, color, logoUrl } = getServicePresentation(sub);
    const date = getNextBillingDate({
      startDate: sub.start_date,
      initialStartDate: sub.initial_start_date,
      frequency: sub.frequency,
      skippedDates: sub.skipped_dates,
    });
    return {
      key: `sub-${sub.id}`,
      name,
      initials: initials || name.substring(0, 2).toUpperCase(),
      color: color || 'var(--primary-container)',
      logoUrl,
      dateText: formatNextBilling(date),
      daysUntil: date ? differenceInCalendarDays(date, new Date()) : null,
      amount: sub.conversion_missing ? formatCurrency(sub.amount, sub.currency || currency) : formatCurrency(getBillingAmount(sub), currency),
      unit: sub.frequency === 'weekly' ? ' a week' : ' a month',
      noRate: sub.conversion_missing,
    };
  });
  const bills = sortPlannedBills(plannedBills).map((bill) => ({
    key: `bill-${bill.id}`,
    name: bill.name,
    initials: String(bill.name || '').substring(0, 2).toUpperCase(),
    color: 'var(--outline)',
    dateText: format(parseISO(String(bill.due_date).slice(0, 10)), 'MMM d'),
    daysUntil: bill.daysUntil,
    amount: formatCurrency(bill.amount, currency),
    unit: ' once',
  }));
  const byHand = expectedBills.map((bill) => ({
    key: `expected-${bill.key}`,
    name: bill.name,
    initials: String(bill.name || '').substring(0, 2).toUpperCase(),
    color: 'var(--secondary)',
    dateText: `Around ${format(parseISO(bill.next), 'MMM d')}`,
    daysUntil: Math.max(0, differenceInCalendarDays(parseISO(bill.next), new Date())),
    isEstimate: true,
    amount: `${bill.steady ? '' : 'About '}${formatCurrency(bill.amount, currency)}`,
    unit: ' a month',
  }));
  const upcoming = [...renewals, ...bills, ...byHand].sort((a, b) => (a.daysUntil ?? Infinity) - (b.daysUntil ?? Infinity)).slice(0, 5);
  const dueSoon = getUpcomingCharges(subscriptions, plannedBills, { days: 30, expectedBills }).reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0,
  );

  return (
    <section className="glass-card p-4 sm:p-6 flex flex-col justify-start h-full" aria-label="Next bills">
      <CardHeader
        title="Next bills"
        eyebrow={dueSoon > 0 ? `${formatCurrency(dueSoon, currency)} due in the next 30 days` : null}
        className="shrink-0"
        linkTo="/subscriptions"
        linkLabel="Manage"
      />

      {upcoming.length > 0 ? (
        <ul className="ruled-list">
          {upcoming.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center justify-between gap-y-1 py-3">
              <div className="flex flex-[1_1_9.5rem] items-center gap-3 min-w-0">
                <SubscriptionWidgetLogo logoUrl={item.logoUrl} name={item.name} displayColor={item.color} displayInitials={item.initials} />
                <div className="min-w-0">
                  <p className="text-label-md text-white break-words font-bold">{item.name}</p>
                  <div className="flex items-center flex-wrap gap-x-1.5 gap-y-1 text-[var(--on-surface-variant)] text-label-sm mt-0.5">
                    <span className="whitespace-nowrap">{item.dateText}</span>
                    {!item.isEstimate && item.daysUntil !== null && item.daysUntil <= 7 && (
                      <span className={`font-semibold shrink-0 ${item.daysUntil <= 1 ? 'text-amber-300' : 'text-[var(--on-surface)]'}`}>
                        {describeDue(item.daysUntil)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 ml-auto pl-3">
                <span className="text-label-md text-[var(--on-surface)] font-bold inline-block tabular-nums">
                  {item.amount}
                  <span className="text-xs font-normal text-[var(--outline)]">{item.unit}</span>
                </span>
                {item.noRate && <p className="text-[11px] text-amber-300 mt-0.5">No exchange rate yet</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-2 flex items-center justify-center relative z-10">
          <EmptyState type="subscriptions" />
        </div>
      )}
    </section>
  );
}
