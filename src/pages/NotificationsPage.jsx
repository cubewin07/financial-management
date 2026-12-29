import { Link } from 'react-router-dom';
import { differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns';
import { AlertTriangle, ArrowRight, CheckCircle2, TrendingUp } from 'lucide-react';
import { getBillingAmount, getUpcomingBillingAlerts } from '../utils/subscriptions';
import { formatCurrency, roundCurrency } from '../utils/finance';
import { describeDue, getBillReminders } from '../utils/plannedBills';
import PageHeader from '../components/shell/PageHeader';
import CardHeader from '../components/ui/CardHeader';

// Each group holds what is due up to and including `until` days from now.
const GROUPS = [
  { key: 'overdue', label: 'Overdue', until: -1 },
  { key: 'now', label: 'Today and tomorrow', until: 1 },
  { key: 'week', label: 'This week', until: 7 },
  { key: 'later', label: 'Later', until: Infinity },
];

/** Reminders whose window is open: subscription renewals and unpaid one-off bills, soonest first. */
function getReminders(subscriptions, plannedBills, currency, today) {
  const renewals = getUpcomingBillingAlerts(subscriptions || [], { today, daysAhead: 0, maxDaysUntilDue: 30 }).map((sub) => ({
    key: `subscription-${sub.id}`,
    name: sub.label,
    date: startOfDay(sub.nextBilling),
    daysUntil: differenceInCalendarDays(startOfDay(sub.nextBilling), today),
    kind: sub.frequency === 'weekly' ? 'Weekly subscription' : 'Monthly subscription',
    amount: sub.conversion_missing ? null : getBillingAmount(sub),
    billed: sub.currency && (sub.conversion_missing || sub.currency !== currency) ? formatCurrency(sub.amount, sub.currency) : '',
  }));
  const bills = getBillReminders(plannedBills, today).map((bill) => ({
    key: `bill-${bill.id}`,
    name: bill.name,
    date: parseISO(String(bill.due_date).slice(0, 10)),
    daysUntil: bill.daysUntil,
    kind: 'One-off bill',
    amount: Number(bill.amount) || 0,
    billed: '',
  }));
  return [...renewals, ...bills].sort((a, b) => a.daysUntil - b.daysUntil);
}

function ReminderRow({ item, currency }) {
  return (
    <li>
      <Link to="/subscriptions" className="-mx-2 px-2 py-3 min-h-[60px] flex items-center gap-4 rounded-lg hover:bg-white/[0.04] transition-colors">
        <span className="w-9 shrink-0 text-center" aria-hidden="true">
          <span className="block text-lg font-bold leading-none tabular-nums text-[var(--on-surface)]">{format(item.date, 'd')}</span>
          <span className="block mt-1 text-xs text-[var(--outline)]">{format(item.date, 'MMM')}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-[var(--on-surface)] break-words">{item.name}</span>
          <span className="block text-xs text-[var(--on-surface-variant)]">
            <span className={item.daysUntil <= 1 ? 'font-semibold text-rose-300' : ''}>{describeDue(item.daysUntil)}</span>, {item.kind.toLowerCase()}
          </span>
        </span>
        <span className="text-right shrink-0">
          <span className="block text-base font-bold tabular-nums text-[var(--on-surface)]">
            {item.amount === null ? item.billed : formatCurrency(item.amount, currency)}
          </span>
          {item.amount === null ? (
            <span className="block text-xs text-amber-300">No exchange rate yet</span>
          ) : item.billed ? (
            <span className="block text-xs text-[var(--outline)]">Billed {item.billed}</span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

export default function NotificationsPage({ subscriptions = [], plannedBills = [], defaultCurrency = 'NZD', budgetAlerts = [] }) {
  const currency = defaultCurrency || 'NZD';
  const reminders = getReminders(subscriptions, plannedBills, currency, startOfDay(new Date()));
  const total = roundCurrency(reminders.reduce((sum, item) => sum + (item.amount ?? 0), 0));
  const missing = reminders.filter((item) => item.amount === null).length;
  const groups = GROUPS.map((group, index) => ({
    ...group,
    items: reminders.filter((item) => item.daysUntil <= group.until && (index === 0 || item.daysUntil > GROUPS[index - 1].until)),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title="Notifications" description="Budget limits you are close to or past, and what is due soon." />

      {reminders.length === 0 && budgetAlerts.length === 0 ? (
        <div className="glass-card p-8 sm:p-12 text-center flex flex-col items-center justify-center min-h-[240px]">
          <CheckCircle2 size={28} className="text-[var(--secondary)] mb-3" aria-hidden="true" />
          <h2 className="card-title">Nothing to deal with</h2>
          <p className="text-sm text-[var(--on-surface-variant)] mt-1 max-w-sm">No budget limits are close and no reminders are due.</p>
          <Link to="/subscriptions" className="btn-secondary mt-5 min-h-[44px] px-5 rounded-xl text-sm">
            See subscriptions
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-2 items-start">
          <section className="glass-card p-4 sm:p-6" aria-label="Budget alerts">
            <CardHeader
              title="Budget"
              eyebrow={budgetAlerts.length > 0 ? `${budgetAlerts.length} to look at` : 'Every limit has room to spare'}
              className="!mb-2"
            />
            {budgetAlerts.length > 0 && (
              <ul className="ruled-list">
                {budgetAlerts.map((alert) => {
                  const isOver = alert.level === 'over';
                  const Icon = isOver ? AlertTriangle : TrendingUp;
                  return (
                    <li key={alert.id}>
                      <Link to={alert.to} className="group -mx-2 px-2 py-3 min-h-[60px] flex items-center gap-4 rounded-lg hover:bg-white/[0.04] transition-colors">
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isOver ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-400/15 text-amber-300'}`}
                          aria-hidden="true"
                        >
                          <Icon size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-[var(--on-surface)]">{alert.title}</span>
                          <span className="block text-xs text-[var(--on-surface-variant)] tabular-nums">{alert.detail}</span>
                        </span>
                        <ArrowRight size={15} className="shrink-0 text-[var(--outline)] group-hover:text-[var(--primary)] transition-colors" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="glass-card p-4 sm:p-6" aria-label="Due soon">
            <CardHeader
              title={reminders.length > 0 ? `${formatCurrency(total, currency)} due soon` : 'Nothing due soon'}
              eyebrow={
                reminders.length === 0
                  ? 'Renewals show up here once their reminder starts'
                  : `${reminders.length} reminder${reminders.length === 1 ? '' : 's'}${missing > 0 ? `, ${missing} left out until an exchange rate is available` : ''}`
              }
            />
            <div className="space-y-5">
              {groups.map((group) => (
                <div key={group.key}>
                  <h3 className={`text-sm font-semibold ${group.key === 'overdue' ? 'text-rose-300' : 'text-[var(--on-surface-variant)]'}`}>{group.label}</h3>
                  <ul className="ruled-list mt-1">
                    {group.items.map((item) => (
                      <ReminderRow key={item.key} item={item} currency={currency} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
