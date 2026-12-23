import { useEffect, useState } from 'react';
import { formatCurrency } from '../../utils/finance';
import { getBillingAmount, getServicePresentation, getNextBillingDate, formatNextBilling, getUpcomingBillingAlerts, getTotalSubscriptionBurden } from '../../utils/subscriptions';
import { differenceInCalendarDays } from 'date-fns';
import EmptyState from '../shell/EmptyState';
import { motion, AnimatePresence } from 'framer-motion';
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

export default function SubscriptionWidget({ subscriptions = [], defaultCurrency }) {
  const activeSubs = (subscriptions || []).filter((s) => s.active !== false);
  const totalBurden = getTotalSubscriptionBurden(activeSubs);
  // Soonest bill first: this widget answers "what is about to charge me?"
  const displaySubs = activeSubs
    .map((sub) => ({
      sub,
      nextBillingDate: getNextBillingDate({
        startDate: sub.start_date,
        initialStartDate: sub.initial_start_date,
        frequency: sub.frequency,
        skippedDates: sub.skipped_dates,
      }),
    }))
    .sort((a, b) => (a.nextBillingDate?.getTime() ?? Infinity) - (b.nextBillingDate?.getTime() ?? Infinity))
    .slice(0, 5);

  return (
    <motion.div
      layout
      className="glass-card p-4 sm:p-6 flex flex-col justify-start relative overflow-hidden h-full"
    >

      <CardHeader
        title="Next bills"
        eyebrow={activeSubs.length > 0 ? `${formatCurrency(totalBurden, defaultCurrency || 'NZD')} a month across ${activeSubs.length} subscription${activeSubs.length === 1 ? '' : 's'}` : null}
        className="shrink-0"
        linkTo="/subscriptions"
        linkLabel="Manage"
      />

      {displaySubs.length > 0 ? (
        <div className="ruled-list">
          <AnimatePresence mode="popLayout">
            {displaySubs.map(({ sub, nextBillingDate }, idx) => {
              const { name, initials, color, logoUrl } = getServicePresentation(sub);
              const nextBilling = formatNextBilling(nextBillingDate);

              const displayInitials = initials || name.substring(0, 2).toUpperCase();
              const displayColor = color || 'var(--primary-container)';

              const isAlert = nextBillingDate && getUpcomingBillingAlerts([sub], { daysAhead: 0 }).length > 0;
              const daysUntil = nextBillingDate ? differenceInCalendarDays(nextBillingDate, new Date()) : null;
              const reminderText =
                daysUntil === 0
                  ? 'Due today'
                  : daysUntil === 1
                    ? 'Due tomorrow'
                    : daysUntil != null
                      ? `Due in ${daysUntil} days`
                      : null;

              const displayAmount = sub.conversion_missing
                ? formatCurrency(sub.amount, sub.currency || defaultCurrency || 'NZD')
                : formatCurrency(getBillingAmount(sub), defaultCurrency || 'NZD');

              return (
                <motion.div
                  key={sub.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                  className="flex flex-wrap items-center justify-between gap-y-1 py-3"
                >
                  <div className="flex flex-[1_1_9.5rem] items-center gap-3 min-w-0">
                    <SubscriptionWidgetLogo
                      logoUrl={logoUrl}
                      name={name}
                      displayColor={displayColor}
                      displayInitials={displayInitials}
                    />
                    <div className="min-w-0">
                      <p className="text-label-md text-white break-words font-bold">{name}</p>
                      <div className="flex items-center flex-wrap gap-x-1.5 gap-y-1 text-[var(--on-surface-variant)] text-label-sm mt-0.5">
                        <span className="whitespace-nowrap">{nextBilling}</span>
                        {isAlert && reminderText && (
                          <span className={`font-semibold shrink-0 ${daysUntil <= 1 ? 'text-amber-300' : 'text-[var(--on-surface)]'}`}>
                            {reminderText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-auto pl-3">
                    <span className="text-label-md text-[var(--on-surface)] font-bold inline-block tabular-nums">
                      {displayAmount}
                      <span className="text-xs font-normal text-[var(--outline)]">{sub.frequency === 'weekly' ? ' a week' : ' a month'}</span>
                    </span>
                    {sub.conversion_missing && (
                      <p className="text-[11px] text-amber-300 mt-0.5">No exchange rate yet</p>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      ) : (
        <div className="py-2 flex items-center justify-center relative z-10">
          <EmptyState type="subscriptions" />
        </div>
      )}
    </motion.div>
  );
}
