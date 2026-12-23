import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatCurrency, getCategoryColor } from '../../utils/finance';
import { CARD, FOCUS } from './styles';

export default function CategoryBar({
  data = [],
  total = 0,
  currency = 'NZD',
  onSelect,
}) {
  const [showAll, setShowAll] = useState(false);

  const validData = (data || []).filter((item) => Number(item?.value || 0) > 0);
  const safeTotal = total > 0 ? total : validData.reduce((sum, item) => sum + Number(item.value || 0), 0);

  const displayedItems = showAll ? validData : validData.slice(0, 4);
  const hasMore = validData.length > 4;

  return (
    <section className={`${CARD} p-4 sm:p-6 space-y-4`} aria-label="Spending by category">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="card-title">Where it went</h3>
        <span className="text-sm font-semibold tabular-nums text-[var(--on-surface)]">
          {formatCurrency(safeTotal, currency)}
        </span>
      </div>

      {validData.length === 0 ? (
        <p className="text-sm text-[var(--on-surface-variant)]">Nothing spent in this period.</p>
      ) : (
        <>
          {/* Proportional Flex Bar - never exceeds 100% */}
          <div
            className="flex h-3 w-full rounded-full overflow-hidden bg-white/5 gap-[2px]"
            aria-hidden="true"
          >
            {validData.map((item) => {
              const color = item.color || getCategoryColor(item.name);
              const val = Number(item.value || 0);

              return (
                <div
                  key={item.name}
                  title={`${item.name}: ${formatCurrency(val, currency)}`}
                  style={{
                    flexGrow: val,
                    flexBasis: 0,
                    minWidth: 4,
                    backgroundColor: color,
                  }}
                  className="h-full"
                />
              );
            })}
          </div>
          <p className="sr-only">
            {validData
              .map((item) => {
                const val = Number(item.value || 0);
                const pct = safeTotal > 0 ? Math.round((val / safeTotal) * 100) : 0;
                return `${item.name}: ${formatCurrency(val, currency)} (${pct}%)`;
              })
              .join(', ')}
          </p>

          <ul className="ruled-list">
            {displayedItems.map((item) => {
              const val = Number(item.value || 0);
              const pct = safeTotal > 0 ? Math.round((val / safeTotal) * 100) : 0;

              return (
                <li key={item.name}>
                  <button
                    type="button"
                    onClick={() => onSelect && onSelect(item.name)}
                    title={`Show ${item.name} transactions`}
                    className={`w-full min-h-[44px] py-2 flex items-center gap-2.5 text-sm text-left rounded-lg hover:bg-white/[0.03] cursor-pointer ${FOCUS}`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: item.color || getCategoryColor(item.name) }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 break-words text-[var(--on-surface)]">{item.name}</span>
                    <span className="font-semibold tabular-nums text-[var(--on-surface)]">{formatCurrency(val, currency)}</span>
                    <span className="w-9 text-right text-xs tabular-nums text-[var(--outline)]">{pct}%</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Show All / Show Less Toggle */}
          {hasMore && (
            <div className="flex">
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[32px] px-2 -mx-2 py-1.5 rounded-lg text-xs font-semibold text-[var(--primary)] hover:bg-white/[0.04] transition-colors cursor-pointer ${FOCUS}`}
              >
                <span>{showAll ? 'Show less' : `Show all ${validData.length}`}</span>
                {showAll ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
