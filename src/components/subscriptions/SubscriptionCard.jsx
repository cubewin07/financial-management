import { useEffect, useState } from 'react';
import { formatCurrency } from '../../utils/finance';
import {
  getServicePresentation,
  projectSubscriptionCost,
  getNextBillingDate,
  formatNextBilling,
  getUpcomingBillingAlerts,
  computeSkipPayload,
} from '../../utils/subscriptions';
import { differenceInCalendarDays, startOfDay } from 'date-fns';

export default function SubscriptionCard({ subscription, onClick, onToggle, onUpdate, defaultCurrency }) {
  const [imgError, setImgError] = useState(false);
  const { id, active, start_date, frequency, plan_tier } = subscription;
  const { name, initials, color, logoUrl } = getServicePresentation(subscription);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const monthlyCost = projectSubscriptionCost(subscription);
  const budgetCurrency = defaultCurrency || 'NZD';
  const subCurrency = subscription.currency || budgetCurrency;
  const billedInOtherCurrency = Boolean(subscription.currency) && subscription.currency !== budgetCurrency;
  const billedText = `${formatCurrency(subscription.amount, subCurrency)} a ${frequency === 'weekly' ? 'week' : 'month'}`;
  const nextBillingDate = getNextBillingDate({
    startDate: start_date,
    initialStartDate: subscription.initial_start_date,
    frequency,
    skippedDates: subscription.skipped_dates,
  });

  const displayInitials = initials || name.substring(0, 2).toUpperCase();
  const displayColor = color || 'var(--primary-container)';

  const isAlert = getUpcomingBillingAlerts([subscription], { daysAhead: 0 }).length > 0;
  const daysUntil = nextBillingDate
    ? differenceInCalendarDays(nextBillingDate, startOfDay(new Date()))
    : null;
  const alertText =
    daysUntil === null
      ? ''
      : daysUntil <= 0
        ? 'today'
        : daysUntil === 1
          ? 'tomorrow'
          : `in ${daysUntil} days`;
  const formattedDate = active ? formatNextBilling(nextBillingDate) : 'Paused';

  const [isPending, setIsPending] = useState(false);

  const handleSkipNext = async (e) => {
    e.stopPropagation();
    if (!onUpdate || isPending) return;
    const skipPayload = computeSkipPayload(subscription);
    if (!skipPayload) return;
    setIsPending(true);
    try {
      await onUpdate(id, {
        start_date: skipPayload.start_date,
        initial_start_date: skipPayload.initial_start_date,
        skipped_dates: skipPayload.skipped_dates,
      });
    } finally {
      setIsPending(false);
    }
  };

  const handleToggleClick = async (e) => {
    e.stopPropagation();
    if (!onToggle || isPending) return;
    setIsPending(true);
    try {
      await onToggle(id);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className={`glass-card relative overflow-hidden group transition-colors ${
      active 
        ? 'hover:border-[color-mix(in_srgb,var(--primary)_40%,transparent)]' 
        : 'opacity-70'
    }`}>
      <button
        type="button"
        onClick={() => onClick(subscription)}
        className="absolute inset-0 w-full h-full z-0 cursor-pointer rounded-2xl sm:rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
        aria-label={`View and edit details for ${name}`}
      />

      {/* Phones */}
      <div className="sm:hidden px-3.5 py-2.5 relative z-10 pointer-events-none">
        <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {logoUrl && !imgError ? (
            <img
              src={logoUrl}
              alt={`${name} logo`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-9 h-9 rounded-xl object-cover border border-white/15 bg-slate-900 shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold text-slate-950 border border-white/20 shrink-0"
              style={{ backgroundColor: displayColor }}
            >
              {displayInitials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="text-sm font-semibold text-[var(--on-surface)] min-w-0 break-words line-clamp-2">{name}</h3>
            </div>
            <div className="text-xs mt-0.5">
              <span className="text-[var(--on-surface-variant)]">
                {formattedDate}
                {isAlert && active && alertText ? <span className="font-semibold text-amber-300"> {alertText}</span> : null}
              </span>
            </div>
          </div>
        </div>

        {/* Mobile status toggle (>=44px tap target) */}
        <div className="flex items-center gap-1 shrink-0 pointer-events-auto -mr-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(active)}
            disabled={isPending}
            onClick={handleToggleClick}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60 disabled:opacity-50"
            aria-label={`${name} is running`}
          >
            <span
              className={`relative inline-flex items-center h-[22px] rounded-full w-10 shrink-0 transition-colors ${
                active ? 'bg-[var(--secondary-container)]' : 'bg-slate-700/80 border border-white/10'
              }`}
            >
              <span
                className={`inline-block w-3.5 h-3.5 transform bg-white rounded-full transition-transform ${
                  active ? 'translate-x-[22px]' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>
        </div>

        {/* Second line: full cost + Skip, indented to line up with the name */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 pl-[46px] -mb-1.5">
          <span className="text-sm text-[var(--on-surface)] font-semibold tabular-nums">
            {subscription.conversion_missing ? `${billedText}, no exchange rate` : `${formatCurrency(monthlyCost, budgetCurrency)}/m`}
          </span>
          {active && onUpdate && (
            <button
              type="button"
              onClick={handleSkipNext}
              disabled={isPending}
              className="pointer-events-auto ml-auto -mr-1.5 min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-[11px]  font-bold text-purple-300 hover:bg-purple-500/15 transition-all flex items-center justify-center gap-1 active:scale-95 cursor-pointer disabled:opacity-50"
              title={`Skip next ${frequency === 'weekly' ? 'week' : 'cycle'}`}
              aria-label={`Skip next billing cycle for ${name}`}
            >
              Skip next
            </button>
          )}
        </div>
      </div>

      {/* ========================================================
          DESKTOP DETAILED VIEW (>= sm) — Full Luminous Velocity Card
          ======================================================== */}
      <div className="hidden sm:flex p-5 flex-col justify-between h-full gap-5 relative z-10 pointer-events-none">
        {/* Top Section */}
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {logoUrl && !imgError ? (
                <img
                  src={logoUrl}
                  alt={`${name} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-11 h-11 rounded-2xl object-cover  border border-white/15 bg-slate-900 shrink-0"
                />
              ) : (
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-base font-bold text-slate-950  border border-white/20 shrink-0"
                  style={{ backgroundColor: displayColor }}
                >
                  {displayInitials}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-100 tracking-tight break-words line-clamp-2">{name}</h3>
                <p className="text-xs text-slate-400 font-medium leading-tight mt-0.5 capitalize">
                  {plan_tier || frequency}
                </p>
              </div>
            </div>

            <div className="pointer-events-auto shrink-0 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(active)}
                disabled={isPending}
                onClick={handleToggleClick}
                className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60 cursor-pointer disabled:opacity-50 ${
                  active ? 'bg-[var(--secondary-container)]' : 'bg-slate-700/80 border border-white/10'
                }`}
                title={active ? 'Pause this subscription' : 'Turn this subscription back on'}
                aria-label={`${name} is running`}
              >
                <span
                  className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${
                    active ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-2xl font-bold text-[var(--on-surface)] tabular-nums tracking-tight">
              {subscription.conversion_missing ? billedText : formatCurrency(monthlyCost, budgetCurrency)}
              {subscription.conversion_missing ? null : <span className="text-xs font-normal tracking-normal text-[var(--outline)]"> a month</span>}
            </p>
            <p className="text-xs text-[var(--on-surface-variant)] mt-1">
              {active ? 'Next on ' : ''}
              {formattedDate}
              {active && alertText ? (
                <span className={isAlert ? 'font-semibold text-amber-300' : ''}>, {alertText}</span>
              ) : null}
            </p>
            {subscription.conversion_missing ? (
              <p className="text-xs text-amber-300 mt-0.5">No exchange rate yet</p>
            ) : (
              (billedInOtherCurrency || frequency === 'weekly') && (
                <p className="text-xs text-[var(--outline)] mt-0.5">Billed {billedText}</p>
              )
            )}
          </div>
          {active && onUpdate && (
            <button
              type="button"
              onClick={handleSkipNext}
              disabled={isPending}
              className="btn-secondary pointer-events-auto min-h-[36px] px-3 rounded-lg text-xs shrink-0"
              title={`Skip the next ${frequency === 'weekly' ? 'week' : 'month'}`}
              aria-label={`Skip the next charge for ${name}`}
            >
              Skip next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
