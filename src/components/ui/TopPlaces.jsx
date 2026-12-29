import { Link } from 'react-router-dom';
import { formatCurrency, getCategoryColor } from '../../utils/finance';
import CardHeader from './CardHeader';
import EmptyState from './EmptyState';

/**
 * The places most money went to (from getTopPlaces), as ranked bars. Each row either links to its
 * purchases (`getPath`) or picks the place in the page (`onSelect`, with `selected` marking the choice).
 */
export default function TopPlaces({ places = [], defaultCurrency = 'NZD', limit = 8, getPath = null, onSelect = null, selected = '', className = '', title = 'Where you spend most' }) {
  const money = (value) => formatCurrency(value, defaultCurrency);
  const shown = places.slice(0, limit);
  const max = Math.max(1, ...shown.map((place) => place.total));
  const total = places.reduce((sum, place) => sum + place.total, 0);
  const share = total > 0 ? Math.round((shown.reduce((sum, place) => sum + place.total, 0) / total) * 100) : 0;
  const rowClass = 'block w-[calc(100%+1rem)] text-left -mx-2 px-2 py-2 rounded-lg transition-colors hover:bg-white/[0.04]';

  return (
    <section className={`glass-card p-4 sm:p-6 ${className}`} aria-label={title}>
      <CardHeader
        title={title}
        eyebrow={places.length > limit ? `The top ${limit} take ${share}% of everyday spending` : 'By place, subscriptions left out'}
      />
      {shown.length === 0 ? (
        <EmptyState title="No places yet" description="Describe your expenses to see which places add up." />
      ) : (
        <ol className="space-y-1">
          {shown.map((place) => {
            const content = (
              <>
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="min-w-0 break-words font-medium text-[var(--on-surface)]">{place.label}</span>
                  <span className="ml-auto font-semibold tabular-nums text-[var(--on-surface)]">{money(place.total)}</span>
                </span>
                <span className="block mt-1.5 h-2" aria-hidden="true">
                  <span className="block h-full rounded-r" style={{ width: `${(place.total / max) * 100}%`, backgroundColor: getCategoryColor(place.category) }} />
                </span>
                <span className="block mt-1 text-xs text-[var(--outline)] tabular-nums">
                  {place.category}, {place.count === 1 ? 'once' : `${place.count} times, ${money(place.average)} each`}
                </span>
              </>
            );
            const isSelected = selected && selected.toLowerCase() === place.label.toLowerCase();
            return (
              <li key={place.key}>
                {onSelect ? (
                  <button type="button" aria-pressed={Boolean(isSelected)} onClick={() => onSelect(isSelected ? '' : place.label)} className={`${rowClass} ${isSelected ? 'bg-white/[0.08]' : ''}`}>
                    {content}
                  </button>
                ) : (
                  <Link to={getPath(place)} className={rowClass}>
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
