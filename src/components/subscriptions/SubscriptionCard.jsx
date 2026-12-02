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
import { Calendar, FastForward, Power } from 'lucide-react';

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
  const billedText = `${formatCurrency(subscription.amount, subCurrency)}/${frequency === 'weekly' ? 'wk' : 'mo'}`;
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
        ? 'Due today'
        : daysUntil === 1
          ? 'Due tomorrow'
          : `Due in ${daysUntil} days`;
  const formattedDate = active ? formatNextBilling(nextBillingDate) : '—';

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
    <div className={`glass-card relative overflow-hidden group transition-all duration-300 rounded-2xl sm:rounded-3xl ${
      active 
        ? 'hover:border-[color-mix(in_srgb,var(--primary)_40%,transparent)] hover:shadow-[0_0_30px_rgba(208,188,255,0.12)] bg-gradient-to-br from-white/[0.03] to-transparent' 
        : 'opacity-60 border-white/5 bg-slate-950/40'
    }`}>
      {/* Background ambient glow (desktop only) */}
      <div 
        className={`hidden sm:block absolute top-0 right-0 w-32 h-32 blur-3xl rounded-full pointer-events-none transition-opacity duration-300 ${
          active ? 'opacity-15 group-hover:opacity-25' : 'opacity-0'
        }`}
        style={{ backgroundColor: displayColor }}
      />

      <button
        type="button"
        onClick={() => onClick(subscription)}
        className="absolute inset-0 w-full h-full z-0 cursor-pointer rounded-2xl sm:rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
        aria-label={`View and edit details for ${name}`}
      />

      {/* ========================================================
          MOBILE COMPACT VIEW (< sm) — Optimized for iPhone / Mobile
          ======================================================== */}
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
              <h3 className="text-xs font-bold text-slate-100 min-w-0 break-words line-clamp-2">{name}</h3>
              {!active && (
                <span className="text-[9px] uppercase font-bold text-slate-400 bg-slate-800 px-1.5 py-px rounded border border-white/10 shrink-0">
                  Off
                </span>
              )}
              {isAlert && active && alertText && (
                <span className="text-[9px] uppercase font-bold text-rose-300 bg-rose-500/15 px-1.5 py-px rounded border border-rose-500/30 shrink-0">
                  {daysUntil <= 0 ? 'Today' : `${daysUntil}d`}
                </span>
              )}
            </div>
            <div className="text-[11px] mt-0.5">
              <span className="font-extrabold text-[var(--secondary)] shrink-0">{formattedDate}</span>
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
            aria-label={`Toggle active status for ${name}`}
          >
            <span
              className={`relative inline-flex items-center h-[22px] rounded-full w-10 shrink-0 transition-colors ${
                active ? 'bg-purple-600 shadow-[0_0_10px_rgba(168,85,247,0.4)]' : 'bg-slate-700/80 border border-white/10'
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
          <span className="text-[11px] text-slate-400 font-semibold">
            {subscription.conversion_missing ? `${billedText} (No FX)` : `${formatCurrency(monthlyCost, budgetCurrency)}/m`}
          </span>
          {active && onUpdate && (
            <button
              type="button"
              onClick={handleSkipNext}
              disabled={isPending}
              className="pointer-events-auto ml-auto -mr-1.5 min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-[10px] uppercase font-bold tracking-wider text-purple-300 hover:bg-purple-500/15 transition-all flex items-center justify-center gap-1 active:scale-95 cursor-pointer disabled:opacity-50"
              title={`Skip next ${frequency === 'weekly' ? 'week' : 'cycle'}`}
              aria-label={`Skip next billing cycle for ${name}`}
            >
              <span className="px-2 py-1 rounded-md bg-purple-500/20 border border-purple-400/30 flex items-center gap-1">
                <FastForward className="w-2.5 h-2.5" />
                Skip
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================
          DESKTOP DETAILED VIEW (>= sm) — Full Luminous Velocity Card
          ======================================================== */}
      <div className="hidden sm:flex p-5 flex-col justify-between h-full min-h-[225px] relative z-10 pointer-events-none">
        {/* Top Section */}
        <div>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-3 min-w-0">
              {logoUrl && !imgError ? (
                <img
                  src={logoUrl}
                  alt={`${name} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-11 h-11 rounded-2xl object-cover shadow-md border border-white/15 bg-slate-900 shrink-0"
                />
              ) : (
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-base font-bold text-slate-950 shadow-md border border-white/20 shrink-0"
                  style={{ backgroundColor: displayColor }}
                >
                  {displayInitials}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-100 tracking-tight truncate group-hover:text-[var(--primary)] transition-colors">{name}</h3>
                <p className="text-xs text-slate-400 font-medium truncate mt-0.5 capitalize">
                  {plan_tier || `${frequency} plan`}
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
                  active ? 'bg-purple-600 shadow-[0_0_12px_rgba(168,85,247,0.4)]' : 'bg-slate-700/80 border border-white/10'
                }`}
                title={active ? 'Click to stop / disable subscription' : 'Click to activate subscription'}
                aria-label={`Toggle active status for ${name}`}
              >
                <span
                  className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${
                    active ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Badges & Actions Row */}
          <div className="flex items-center justify-between gap-2 min-h-[26px]">
            <div className="flex items-center gap-2 flex-wrap">
              {active ? (
                <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] text-[var(--primary)] font-extrabold border border-[color-mix(in_srgb,var(--primary)_30%,transparent)] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shadow-[0_0_5px_var(--primary)]" />
                  Active
                </span>
              ) : (
                <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-400 font-bold border border-white/10 flex items-center gap-1">
                  <Power className="w-2.5 h-2.5" />
                  Disabled
                </span>
              )}

              {isAlert && active && alertText && (
                <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 font-bold shadow-[0_0_10px_rgba(239,68,68,0.2)] animate-pulse">
                  {alertText}
                </span>
              )}
            </div>

            {active && onUpdate && (
              <button
                type="button"
                onClick={handleSkipNext}
                disabled={isPending}
                className="pointer-events-auto text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/30 text-purple-300 border border-purple-400/25 transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-sm disabled:opacity-50"
                title={`Skip next ${frequency === 'weekly' ? 'week (uni off)' : 'billing cycle'}`}
              >
                <FastForward className="w-2.5 h-2.5" />
                Skip {frequency === 'weekly' ? 'Week' : 'Next'}
              </button>
            )}
          </div>
        </div>

        {/* Footer Grid */}
        <div className="pt-3 border-t border-white/10 mt-4">
          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                {subscription.conversion_missing ? 'Billed' : 'Cost / mo'}
              </p>
              <p className="text-xl font-black text-slate-100 tabular-nums tracking-tight">
                {subscription.conversion_missing ? billedText : formatCurrency(monthlyCost, budgetCurrency)}
              </p>
              {subscription.conversion_missing ? (
                <p className="text-[10px] text-amber-300 mt-0.5">FX rate unavailable</p>
              ) : (
                billedInOtherCurrency && (
                  <p className="text-[10px] text-slate-400 mt-0.5">Billed {billedText}</p>
                )
              )}
            </div>
            <div>
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Next Billing</p>
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--secondary)]">
                <Calendar className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span className="truncate">{formattedDate}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


