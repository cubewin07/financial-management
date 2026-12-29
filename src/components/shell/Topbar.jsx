import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Menu,
  Bell,
  Calendar,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import { getBillingAmount, getUpcomingBillingAlerts, formatNextBilling } from '../../utils/subscriptions';
import { describeDue, getBillReminders } from '../../utils/plannedBills';
import { formatCurrency, formatMonthLabel } from '../../utils/finance';

/* ------------------------------------------------------------------ *
 *  Helpers
 * ------------------------------------------------------------------ */
// Parse "YYYY-MM-DD" as a LOCAL date (new Date('2026-10-25') would be UTC)
function parseLocalDate(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value) ? null : value;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(value);
  return isNaN(d) ? null : d;
}

function daysUntil(value) {
  const d = parseLocalDate(value);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d - today) / 86400000);
}

function dueLabel(d) {
  if (d === null) return '';
  if (d <= 0) return 'Due today';
  if (d === 1) return 'Tomorrow';
  return `in ${d} days`;
}

function dueTone(d) {
  if (d === null) return 'text-slate-300 bg-white/5 border-white/10';
  if (d <= 1) return 'text-rose-300 bg-rose-400/10 border-rose-400/25';
  if (d <= 3) return 'text-amber-300 bg-amber-400/10 border-amber-400/25';
  return 'text-teal-300 bg-teal-400/10 border-teal-400/25';
}

const PAGE_TITLES = {
  '/': 'Dashboard',
  '/subscriptions': 'Subscriptions',
  '/transactions': 'Transactions',
  '/breakdown': 'Spending breakdown',
  '/report': 'Month report',
  '/splits': 'Split expenses',
  '/investments': 'Investments',
  '/savings': 'Savings goals',
  '/settings': 'Budget settings',
  '/notifications': 'Notifications',
  '/review-hub': 'Review hub',
};

/* ------------------------------------------------------------------ *
 *  Component
 * ------------------------------------------------------------------ */
export default function Topbar({ onMenuClick, subscriptions, defaultCurrency, budgetAlerts = [], plannedBills = [] }) {
  const location = useLocation();
  const reduce = useReducedMotion();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const bellButtonRef = useRef(null);
  const panelRef = useRef(null);
  const [panelPos, setPanelPos] = useState({ top: 64, right: 16 });

  const now = new Date();
  const currency = defaultCurrency || 'NZD';

  // Soonest bill first (capped at 30 days)
  const alerts = [
    ...getUpcomingBillingAlerts(subscriptions || [], { today: now, daysAhead: 0, maxDaysUntilDue: 30 }),
  ].sort((a, b) => (daysUntil(a.nextBilling) ?? Infinity) - (daysUntil(b.nextBilling) ?? Infinity));
  const dueBills = getBillReminders(plannedBills, now);
  const notificationCount = alerts.length + budgetAlerts.length + dueBills.length;
  const hasAlerts = notificationCount > 0;
  const nextBill = alerts[0];
  const nextBillDays = nextBill ? daysUntil(nextBill.nextBilling) : null;

  const convertedAlerts = alerts.filter((a) => !a.conversion_missing);
  const missingConversionCount = alerts.length - convertedAlerts.length;
  const totalDue =
    Math.round(
      (convertedAlerts.reduce((sum, a) => sum + getBillingAmount(a), 0) + dueBills.reduce((sum, bill) => sum + (Number(bill.amount) || 0), 0)) * 100,
    ) / 100;

  // Month progress (local time, so the label never flips a day early/late)
  const day = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthPct = Math.round((day / daysInMonth) * 100);
  const currentMonthName = formatMonthLabel(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );

  const pageTitle =
    PAGE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/review-hub/') ? PAGE_TITLES['/review-hub'] : 'Page not found');

  // Names the browser tab and history entry, and tells screen readers which page opened.
  useEffect(() => {
    const siteTitle = document.title;
    document.title = `${pageTitle} | Luminous`;
    return () => {
      document.title = siteTitle;
    };
  }, [pageTitle]);

  useLayoutEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    const updatePosition = () => {
      if (!dropdownRef.current) return;
      const rect = dropdownRef.current.getBoundingClientRect();
      setPanelPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const focusTimer = requestAnimationFrame(() => {
      panelRef.current?.focus();
    });
    function handleClickOutside(event) {
      const inTrigger = dropdownRef.current?.contains(event.target);
      const inPanel = panelRef.current?.contains(event.target);
      if (!inTrigger && !inPanel) {
        setIsOpen(false);
      }
    }
    function handleKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        bellButtonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  return (
    <header className="h-16 sideways:h-12 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 bg-[var(--background)] border-b border-[var(--rule)] z-30 relative">
      {/* ---------- Left: menu, page name (phones), month progress ---------- */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="hidden sm:inline-flex lg:hidden min-w-[44px] min-h-[44px] items-center justify-center rounded-xl -ml-2 text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[rgba(255,255,255,0.05)]"
          aria-label="Open sidebar navigation"
        >
          <Menu size={22} />
        </button>

        {/* Phones scroll the page headline away, so the bar names the page there. Wider screens have the sidebar. */}
        <h1 className="sm:sr-only text-lg max-[22.4375rem]:text-base font-bold tracking-tight text-[var(--on-surface)] truncate">
          {pageTitle}
        </h1>

        <div className="hidden sm:flex items-center gap-3 text-sm text-[var(--on-surface-variant)]">
          <span className="font-semibold text-[var(--on-surface)]">{currentMonthName}</span>
          <span
            className="w-20 h-1 rounded-full bg-white/10 overflow-hidden"
            role="img"
            aria-label={`${monthPct}% of the month has passed`}
          >
            <span className="block h-full rounded-full bg-[var(--on-surface-variant)]" style={{ width: `${monthPct}%` }} />
          </span>
          <span className="tabular-nums">
            Day {day} of {daysInMonth}
          </span>
        </div>
      </div>

      {/* ---------- Right: next bill, bell ---------- */}
      <div className="flex items-center gap-2.5 sm:gap-3 relative shrink-0" ref={dropdownRef}>
        {/* Next bill chip */}
        {nextBill && (
          <Link
            to="/subscriptions"
            className={`hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs transition-colors hover:brightness-125 ${dueTone(nextBillDays)}`}
            title="Next upcoming bill"
          >
            <Calendar size={12} />
            <span className="font-semibold max-w-[110px] truncate">{nextBill.label}</span>
            <span className="opacity-80">{dueLabel(nextBillDays) || formatNextBilling(nextBill.nextBilling)}</span>
          </Link>
        )}

        {/* Notification bell & dropdown */}
        <div className="relative">
          <button
            ref={bellButtonRef}
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[rgba(255,255,255,0.05)] transition-colors relative cursor-pointer"
            aria-label="Notifications"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls="topbar-notifications-panel"
          >
            <motion.span
              className="block"
              style={{ transformOrigin: '50% 10%' }}
              animate={hasAlerts && !reduce ? { rotate: [0, -14, 12, -8, 5, 0] } : { rotate: 0 }}
              transition={{ duration: 0.8 }}
            >
              <Bell size={20} />
            </motion.span>

            {hasAlerts && (
              <span className="absolute top-0.5 right-0.5 flex">
                <span className="relative min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[11px] font-bold flex items-center justify-center">
                  {notificationCount > 9 ? '9+' : notificationCount}
                </span>
              </span>
            )}
          </button>

          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    ref={panelRef}
                    id="topbar-notifications-panel"
                    role="dialog"
                    aria-label="Notifications"
                    tabIndex={-1}
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    style={{
                      transformOrigin: 'top right',
                      top: `${panelPos.top}px`,
                      right: `${panelPos.right}px`,
                      maxHeight: `calc(100dvh - ${panelPos.top + 12}px)`,
                    }}
                    className="fixed w-[min(calc(100vw-2rem),24rem)] flex flex-col glass-card p-4 rounded-2xl shadow-2xl border border-[var(--outline-variant)] bg-[var(--surface-container-high)] z-[120] overscroll-contain"
                  >
                    <div className="flex items-center justify-between mb-3 pb-2 border-b border-[var(--outline-variant)]">
                      <div>
                        <h3 className="text-label-md font-bold text-[var(--on-surface)]">Notifications</h3>
                        {alerts.length + dueBills.length > 0 && (
                          <p className="text-label-sm text-[var(--on-surface-variant)]">
                            {totalDue === 0 && missingConversionCount > 0
                              ? `${missingConversionCount} pending FX rate`
                              : `${formatCurrency(totalDue, currency)} due soon`}
                            {totalDue > 0 && missingConversionCount > 0
                              ? ` (+${missingConversionCount} pending FX)`
                              : ''}
                          </p>
                        )}
                      </div>
                      {hasAlerts && (
                        <span className="text-label-sm px-2 py-0.5 rounded-full bg-[color-mix(in_srgb,var(--info)_20%,transparent)] text-[var(--info)] font-bold">
                          {notificationCount}
                        </span>
                      )}
                    </div>

                    {hasAlerts ? (
                      <div className="space-y-2 min-h-0 max-h-64 overflow-y-auto pr-1">
                        {budgetAlerts.slice(0, 2).map((alert) => (
                          <Link
                            key={alert.id}
                            to="/notifications"
                            onClick={() => setIsOpen(false)}
                            className={`p-2.5 rounded-xl border flex items-start gap-2.5 transition-colors ${
                              alert.level === 'over'
                                ? 'bg-rose-500/10 border-rose-500/25 hover:border-rose-400/50'
                                : 'bg-amber-400/10 border-amber-400/25 hover:border-amber-300/50'
                            }`}
                          >
                            <AlertTriangle size={14} className={`mt-0.5 shrink-0 ${alert.level === 'over' ? 'text-rose-300' : 'text-amber-300'}`} />
                            <div className="min-w-0">
                              <p className="text-label-md font-semibold text-[var(--on-surface)]">{alert.title}</p>
                              <p className="text-label-sm text-[var(--on-surface-variant)]">{alert.detail}</p>
                            </div>
                          </Link>
                        ))}
                        {dueBills.slice(0, 2).map((bill) => (
                          <Link
                            key={`bill-${bill.id}`}
                            to="/notifications"
                            onClick={() => setIsOpen(false)}
                            className="p-2.5 rounded-xl bg-[var(--surface-container-low)] border border-white/5 hover:border-white/15 transition-colors flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-label-md font-semibold text-[var(--on-surface)] break-words">{bill.name}</p>
                              <p className={`text-label-sm ${bill.daysUntil <= 1 ? 'text-rose-300' : 'text-[var(--secondary)]'}`}>{describeDue(bill.daysUntil)}</p>
                            </div>
                            <span className="text-label-md font-bold text-[var(--primary)] shrink-0">{formatCurrency(bill.amount, currency)}</span>
                          </Link>
                        ))}
                        {alerts.slice(0, Math.max(1, 4 - Math.min(2, budgetAlerts.length))).map((sub, i) => {
                          const d = daysUntil(sub.nextBilling);
                          return (
                            <motion.div
                              key={sub.id}
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.05 + i * 0.05 }}
                              className="p-2.5 rounded-xl bg-[var(--surface-container-low)] border border-white/5 hover:border-white/15 transition-colors flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-label-md font-semibold text-[var(--on-surface)] break-words">{sub.label}</p>
                                <p className="text-label-sm text-[var(--secondary)] flex items-center gap-1">
                                  <Calendar size={10} /> {formatNextBilling(sub.nextBilling)}
                                </p>
                              </div>
                              <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                {sub.conversion_missing ? (
                                  <>
                                    <span className="text-label-md font-bold text-amber-300">
                                      {formatCurrency(sub.amount, sub.currency || currency)}
                                    </span>
                                    <span className="text-[11px] font-medium text-amber-300/80">
                                      FX pending
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-label-md font-bold text-[var(--primary)]">
                                    {formatCurrency(getBillingAmount(sub), currency)}
                                  </span>
                                )}
                                {d !== null && (
                                  <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full border ${dueTone(d)}`}>
                                    {dueLabel(d)}
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-body-md text-[var(--on-surface-variant)] text-center py-6">
                        Nothing due and no budget alerts.
                      </p>
                    )}

                    <div className="shrink-0 mt-3 pt-2 border-t border-[var(--outline-variant)] text-center">
                      <Link
                        to="/notifications"
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 text-label-md text-[var(--primary)] hover:underline font-semibold"
                      >
                        View all notifications <ChevronRight size={14} />
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>,
              document.body
            )}
        </div>
      </div>
    </header>
  );
}
