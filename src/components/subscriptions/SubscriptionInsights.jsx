import { formatCurrency, formatShortDate, getCategoryColor, roundCurrency } from '../../utils/finance';
import { getPriceChanges } from '../../utils/insights';
import { projectSubscriptionCost } from '../../utils/subscriptions';
import CardHeader from '../ui/CardHeader';

const SHOWN_CHANGES = 4;

/** Which subscriptions changed price, and what kind of thing the monthly cost goes to. */
export default function SubscriptionInsights({ subscriptions = [], currency = 'NZD', onSelect }) {
  const money = (value) => formatCurrency(value, currency);
  const changes = getPriceChanges(subscriptions);
  const extra = roundCurrency(changes.reduce((sum, change) => sum + change.perYear, 0));

  const totals = {};
  for (const sub of subscriptions) {
    if (sub.active === false || sub.conversion_missing) continue;
    const category = sub.category || 'Bills';
    totals[category] = (totals[category] || 0) + projectSubscriptionCost(sub);
  }
  const categories = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const showCategories = categories.length > 1;
  if (changes.length === 0 && !showCategories) return null;

  return (
    <div className={changes.length > 0 && showCategories ? 'grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2 items-start' : ''}>
      {changes.length > 0 && (
        <section className="glass-card p-4 sm:p-6" aria-label="Price changes">
          <CardHeader
            title={extra === 0 ? 'Price changes cancel out' : `Price changes ${extra > 0 ? 'add' : 'save you'} ${money(Math.abs(extra))} a year`}
            eyebrow="The latest change on each running subscription"
            className="!mb-2"
          />
          <ul className="ruled-list">
            {changes.slice(0, SHOWN_CHANGES).map((change) => (
              <li key={change.id}>
                <button
                  type="button"
                  onClick={() => onSelect(change.id)}
                  className="w-full min-h-[44px] py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[var(--on-surface)] break-words">{change.name}</span>
                    <span className="block text-xs text-[var(--on-surface-variant)] tabular-nums">
                      {formatCurrency(change.before, change.currency)} to {formatCurrency(change.after, change.currency)}, {formatShortDate(change.since)}
                    </span>
                  </span>
                  <span className={`ml-auto text-sm font-semibold tabular-nums ${change.perYear > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {Math.abs(change.percent)}% {change.perYear > 0 ? 'more' : 'less'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {showCategories && (
        <section className="glass-card p-4 sm:p-6" aria-label="Subscriptions by category">
          <CardHeader title="What they are for" eyebrow="Cost a month by category" />
          <ul className="space-y-3.5">
            {categories.map(([category, total]) => (
              <li key={category}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium text-[var(--on-surface)]">{category}</span>
                  <span className="ml-auto font-semibold tabular-nums text-[var(--on-surface)]">{money(total)}</span>
                </div>
                <div className="mt-1.5 h-2.5" aria-hidden="true">
                  <div className="h-full rounded-r" style={{ width: `${(total / categories[0][1]) * 100}%`, backgroundColor: getCategoryColor(category) }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
