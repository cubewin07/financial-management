import { useState, useMemo } from 'react';
import { Sliders, ChevronDown, ChevronUp } from 'lucide-react';
import {
  formatCurrency,
  getCategorySideBySideComparison,
  getCategoryHealthAlerts,
  CATEGORIES,
  getCategoryColor,
  roundCurrency,
} from '../../utils/finance';
import { isLikelyOver } from '../../utils/insights';
import CategoryLimitsModal from './CategoryLimitsModal';
import EmptyState from '../ui/EmptyState';
import CardHeader from '../ui/CardHeader';

/** Spending against a limit. The paler stretch runs on to where the category usually ends the month. */
function LimitBar({ percent, projectedPercent, color }) {
  return (
    <div className="relative w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
      {projectedPercent > percent && (
        <div className={`absolute inset-y-0 left-0 rounded-full opacity-35 ${color}`} style={{ width: `${Math.min(projectedPercent, 100)}%` }} />
      )}
      <div className={`relative h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

export default function CategoryAnalysisTable({
  expenses = [],
  period = 'current-month',
  customRange = null,
  categoryLimits = null,
  allExpenses = [],
  defaultCurrency = 'NZD',
  onSaveCategoryLimits,
  selectedCategory = null,
  onSelectCategory = null,
  limitMonths = 1,
  outlook = null,
}) {
  const [showZeroSpend, setShowZeroSpend] = useState(false);
  const [isLimitsModalOpen, setIsLimitsModalOpen] = useState(false);

  // Raw side-by-side comparison data
  const comparisonItems = useMemo(
    () => getCategorySideBySideComparison(expenses, period, customRange, allExpenses),
    [expenses, period, customRange, allExpenses]
  );
  // Health alert details
  // Limits are monthly, so a longer period is measured against that many months of limit.
  const periodLimits = useMemo(() => {
    if (!categoryLimits) return null;
    const scaled = {};
    Object.entries(categoryLimits).forEach(([cat, limit]) => {
      const numeric = Number(limit);
      if (Number.isFinite(numeric) && numeric > 0) {
        scaled[cat] = roundCurrency(numeric * limitMonths);
      }
    });
    return scaled;
  }, [categoryLimits, limitMonths]);
  const periodLimitsByLower = useMemo(() => {
    const map = new Map();
    Object.entries(periodLimits || {}).forEach(([cat, val]) => {
      map.set(cat.trim().toLowerCase(), val);
    });
    return map;
  }, [periodLimits]);
  const { items: healthItems, alertCount } = useMemo(
    () => getCategoryHealthAlerts(expenses, periodLimits, allExpenses),
    [expenses, periodLimits, allExpenses]
  );
  const hasComparison = period !== 'all-time' && (period !== 'custom' || Boolean(customRange?.start || customRange?.end));
  const isEmptyState =
    (!comparisonItems || comparisonItems.length === 0) &&
    (!healthItems || healthItems.length === 0) &&
    periodLimitsByLower.size === 0;

  // Build a lookup map of health item data by lowercased category name
  const healthLookup = new Map(
    (healthItems || []).map((item) => [String(item.name || '').trim().toLowerCase(), item])
  );

  // Combine comparison & health details for all standard categories + any custom/limited ones present
  const allCategoryNames = [];
  const seenLower = new Set();
  for (const name of [
    ...CATEGORIES,
    ...comparisonItems.map((c) => c.name),
    ...healthItems.map((h) => h.name),
    ...Object.keys(periodLimits || {}),
  ]) {
    const key = String(name || '').trim().toLowerCase();
    if (key && !seenLower.has(key)) {
      seenLower.add(key);
      allCategoryNames.push(name);
    }
  }

  const totalSpentAll = comparisonItems.reduce((sum, item) => sum + (item.currentVal || 0), 0);

  const outlookByLower = new Map(Object.entries(outlook || {}).map(([name, item]) => [name.trim().toLowerCase(), item]));
  const mergedRows = allCategoryNames.map((catName) => {
    const catLower = String(catName || '').trim().toLowerCase();
    const comp = comparisonItems.find((c) => String(c.name || '').trim().toLowerCase() === catLower) || {
      name: catName,
      currentVal: 0,
      prevVal: 0,
      diffVal: 0,
      diffPercent: 0,
      shareOfTotal: 0,
      color: getCategoryColor(catName),
    };

    const configuredLimit = periodLimitsByLower.get(catLower) ?? null;
    const health = healthLookup.get(catLower) || {
      limit: configuredLimit,
      hasLimit: configuredLimit !== null && configuredLimit > 0,
      utilization: 0,
      isOverBudget: false,
      isWarning: false,
    };

    const share = totalSpentAll > 0 ? Math.round(((comp.currentVal || 0) / totalSpentAll) * 100) : 0;

    return {
      name: catName,
      color: comp.color || getCategoryColor(catName),
      currentVal: comp.currentVal || 0,
      prevVal: comp.prevVal || 0,
      diffVal: comp.diffVal || 0,
      diffPercent: comp.diffPercent || 0,
      shareOfTotal: share,
      limit: health.limit,
      hasLimit: health.hasLimit,
      utilization: health.utilization,
      isOverBudget: health.isOverBudget,
      isWarning: health.isWarning,
      projected: outlookByLower.get(catLower)?.projected ?? null,
    };
  });

  // Sort rows: active spending / over budget first, then by currentVal descending
  mergedRows.sort((a, b) => {
    if (a.isOverBudget && !b.isOverBudget) return -1;
    if (!a.isOverBudget && b.isOverBudget) return 1;
    if (b.currentVal !== a.currentVal) return b.currentVal - a.currentVal;
    if (b.prevVal !== a.prevVal) return b.prevVal - a.prevVal;
    return 0;
  });

  // Partition into active vs zero-spend categories
  const activeRows = mergedRows.filter((r) => r.currentVal > 0 || r.prevVal > 0 || r.hasLimit);
  const zeroSpendRows = mergedRows.filter((r) => r.currentVal === 0 && r.prevVal === 0 && !r.hasLimit);

  const displayedRows = showZeroSpend ? mergedRows : activeRows;
  const hasAnyLimits = mergedRows.some((r) => r.hasLimit);
  const headingOver = mergedRows.filter((r) => r.hasLimit && !r.isOverBudget && isLikelyOver(r.projected, r.limit));
  // "Heading for about $520", or null when there is no estimate or nothing more is expected.
  const outlookText = (cat) =>
    cat.projected !== null && cat.projected > cat.currentVal ? `Heading for about ${formatCurrency(cat.projected, defaultCurrency)}` : null;
  const outlookTone = (cat) => (cat.hasLimit && !cat.isOverBudget && isLikelyOver(cat.projected, cat.limit) ? 'text-amber-300' : 'text-slate-400');

  const getPeriodComparisonLabel = () => {
    if (period === 'current-month') return 'Same point last month';
    if (period === 'last-90-days') return '90 days before';
    if (period === 'this-year') return 'Same point last year';
    return 'Period before';
  };

  return (
    <div className="glass-card p-4 sm:p-6 flex flex-col">
      <CardHeader
        title="Categories and limits"
        eyebrow={`${!hasAnyLimits ? 'No limits set yet' : alertCount > 0 ? `${alertCount} over or close to the limit` : 'All within their limits'}${headingOver.length > 0 ? `, ${headingOver.length} likely to pass it` : ''}${
          limitMonths > 1 ? `. Monthly limits are multiplied by ${Math.round(limitMonths * 10) / 10} to match this period` : ''
        }`}
        aside={
          <button
            type="button"
            onClick={() => setIsLimitsModalOpen(true)}
            className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3 rounded-xl text-xs shrink-0"
          >
            <Sliders size={14} aria-hidden="true" /> {hasAnyLimits ? 'Edit limits' : 'Set limits'}
          </button>
        }
      />

      {isEmptyState ? (
        <div className="py-6">
          <EmptyState title="No categories yet" description="Add an expense or set a limit to see categories here." />
        </div>
      ) : (
        <>
          {/* Mobile-First High-Density Category Rows (< sm) */}
          <div className="sm:hidden ruled-list -mx-2">
            {displayedRows.map((cat) => {
              const currentFormatted = formatCurrency(cat.currentVal, defaultCurrency);
              const diffFormatted = formatCurrency(Math.abs(cat.diffVal), defaultCurrency);
              const isIncrease = cat.diffVal > 0;
              const isDecrease = cat.diffVal < 0;
              const isSelected = selectedCategory?.toLowerCase() === cat.name.toLowerCase();

              let statusBadgeColor = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
              let progressBarColor = 'bg-[#5fae8c]';
              if (cat.isOverBudget) {
                statusBadgeColor = 'bg-rose-500/15 text-rose-300 border-rose-500/30';
                progressBarColor = 'bg-rose-400';
              } else if (cat.isWarning) {
                statusBadgeColor = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
                progressBarColor = 'bg-amber-400';
              }

              const barPercent = cat.hasLimit ? Math.min(cat.utilization || 0, 100) : 0;

              return (
                <div
                  key={`mobile-${cat.name}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onClick={() => onSelectCategory?.(isSelected ? null : cat.name)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCategory?.(isSelected ? null : cat.name);
                    }
                  }}
                  className={`px-2 py-3 transition-colors cursor-pointer min-h-[44px] ${
                    isSelected
                      ? 'bg-purple-500/20'
                      : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                      <span className="min-w-0 text-sm font-semibold text-[var(--on-surface)] break-words">{cat.name}</span>
                      {isSelected && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-purple-400/20 text-purple-300 font-bold shrink-0">
                          Selected
                        </span>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-bold text-slate-100 tabular-nums">{currentFormatted}</span>
                    </div>
                  </div>

                  {/* Progress & Limit details if configured */}
                  {cat.hasLimit ? (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">of {formatCurrency(cat.limit, defaultCurrency)}</span>
                        <span className={`px-1.5 py-0.5 text-[11px] font-bold rounded-md border ${statusBadgeColor}`}>
                          {Math.round(cat.utilization)}% used
                        </span>
                      </div>
                      <LimitBar percent={barPercent} projectedPercent={(cat.projected / cat.limit) * 100} color={progressBarColor} />
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{cat.shareOfTotal}% of spending</span>
                      <span>No limit</span>
                    </div>
                  )}

                  {outlookText(cat) && <p className={`mt-1.5 text-[11px] ${outlookTone(cat)}`}>{outlookText(cat)}</p>}

                  {/* Previous period delta */}
                  {hasComparison && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{getPeriodComparisonLabel()}: {formatCurrency(cat.prevVal, defaultCurrency)}</span>
                      <span className={isIncrease ? 'text-amber-300 font-medium' : isDecrease ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                        {isIncrease
                          ? (cat.prevVal > 0 ? `+${diffFormatted} (+${cat.diffPercent}%)` : `+${diffFormatted} (new)`)
                          : isDecrease ? `-${diffFormatted} (${cat.diffPercent}%)` : 'No change'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Unified Table (>= sm) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-[var(--on-surface-variant)] font-semibold">
                  <th className="pb-3 pt-1 px-2">Category</th>
                  <th className="pb-3 pt-1 px-2 text-right">Spent</th>
                  <th className="pb-3 pt-1 px-3 min-w-[180px]">Against the limit</th>
                  {hasComparison && <th className="pb-3 pt-1 px-2 text-right">{getPeriodComparisonLabel()}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {displayedRows.map((cat) => {
                  const currentFormatted = formatCurrency(cat.currentVal, defaultCurrency);
                  const prevFormatted = formatCurrency(cat.prevVal, defaultCurrency);
                  const diffFormatted = formatCurrency(Math.abs(cat.diffVal), defaultCurrency);
                  const isIncrease = cat.diffVal > 0;
                  const isDecrease = cat.diffVal < 0;

                  let progressBarColor = 'bg-[#5fae8c]';
                  if (cat.isOverBudget) progressBarColor = 'bg-rose-400';
                  else if (cat.isWarning) progressBarColor = 'bg-amber-400';

                  const barPercent = cat.hasLimit ? Math.min(cat.utilization || 0, 100) : 0;

                  const isSelected = selectedCategory?.toLowerCase() === cat.name.toLowerCase();

                  return (
                    <tr
                      key={cat.name}
                      onClick={() => onSelectCategory?.(isSelected ? null : cat.name)}
                      className={`transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-purple-500/20 text-white font-semibold'
                          : 'hover:bg-white/[0.04]'
                      }`}
                      title={isSelected ? 'Click to clear the selection' : `Click to select ${cat.name}`}
                    >
                      {/* Category Name & Color */}
                      <td className="py-3 px-2">
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCategory?.(isSelected ? null : cat.name);
                          }}
                          className="flex items-center gap-2 -my-1.5 py-1.5 text-left cursor-pointer focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-400 rounded"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className={`font-semibold ${isSelected ? 'text-purple-200' : 'text-[var(--on-surface)]'}`}>{cat.name}</span>
                          {isSelected && (
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-purple-400/20 text-purple-300 font-bold">
                              Selected
                            </span>
                          )}
                        </button>
                      </td>

                      {/* Current Spend */}
                      <td className="py-3 px-2 text-right tabular-nums font-bold text-slate-100">
                        {currentFormatted}
                      </td>

                      {/* Budget Health / Utilization Bar */}
                      <td className="py-3 px-3">
                        {cat.hasLimit ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium text-slate-300">
                                of {formatCurrency(cat.limit, defaultCurrency)}
                              </span>
                              <span className={cat.isOverBudget ? 'text-rose-400 font-bold' : cat.isWarning ? 'text-amber-400 font-bold' : 'text-emerald-400 font-medium'}>
                                {Math.round(cat.utilization)}%
                              </span>
                            </div>
                            <LimitBar percent={barPercent} projectedPercent={(cat.projected / cat.limit) * 100} color={progressBarColor} />
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {cat.shareOfTotal}% of spending
                          </span>
                        )}
                        {outlookText(cat) && <p className={`mt-1 text-[11px] ${outlookTone(cat)}`}>{outlookText(cat)}</p>}
                      </td>

                      {/* Previous Period & Raw Change */}
                      {hasComparison && (
                        <td className="py-3 px-2 text-right tabular-nums font-medium">
                          <div className="text-sm text-[var(--on-surface-variant)]">{prevFormatted}</div>
                          <div className="text-xs">
                            {isIncrease && (
                              <span className="text-slate-300">
                                +{diffFormatted} ({cat.prevVal > 0 ? `+${cat.diffPercent}%` : 'new'})
                              </span>
                            )}
                            {isDecrease && (
                              <span className="text-slate-300">
                                -{diffFormatted} ({cat.diffPercent}%)
                              </span>
                            )}
                            {!isIncrease && !isDecrease && (
                              <span className="text-slate-500">No change</span>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Collapsible Row for Zero-Spend Categories */}
          {zeroSpendRows.length > 0 && (
            <div className="pt-3 mt-2 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
              <span className="min-w-0">
                {zeroSpendRows.length} {zeroSpendRows.length === 1 ? 'category' : 'categories'} with nothing spent ({zeroSpendRows.map((r) => r.name).join(', ')})
              </span>
              <button
                type="button"
                onClick={() => setShowZeroSpend(!showZeroSpend)}
                className="min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 text-xs font-medium rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition-colors inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer"
              >
                <span>{showZeroSpend ? 'Hide unused' : 'Show all'}</span>
                {showZeroSpend ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          )}
        </>
      )}

      {/* Category Budget Limits Modal */}
      <CategoryLimitsModal
        open={isLimitsModalOpen}
        onClose={() => setIsLimitsModalOpen(false)}
        categoryLimits={categoryLimits}
        onSaveCategoryLimits={onSaveCategoryLimits}
        defaultCurrency={defaultCurrency}
      />
    </div>
  );
}
