import { formatCurrency } from '../../utils/finance';
import FitAmount from '../ui/FitAmount';

/**
 * The period's total, how much of it was fixed, and the figures behind it.
 * `figures` are { label, value, note, tone }; `delta` is { percent, isIncrease } against last month.
 */
export default function PeriodSummary({ total = 0, delta = null, note, split, figures = [], currency = 'NZD' }) {
  const parts = [
    { label: 'Bills, subscriptions and health', percent: split.fixedPercent, amount: split.fixedTotal, color: '#7a92c3' },
    { label: 'Everything else', percent: split.discretionaryPercent, amount: split.discretionaryTotal, color: 'var(--primary)' },
  ];

  return (
    <section className="glass-card p-4 sm:p-7 pb-1 sm:pb-3" aria-label="Summary of this period">
      <div className="grid grid-cols-1 gap-5 lg:gap-12 lg:grid-cols-2 lg:items-end">
        <div className="min-w-0">
          <h3 className="stat-label">Total spent</h3>
          <p className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)] break-words">
            <FitAmount>{formatCurrency(total, currency)}</FitAmount>
          </p>
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">
            {delta ? (
              <>
                <span className={`font-semibold tabular-nums ${!delta.percent ? '' : delta.isIncrease ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {delta.percent ? `${Math.abs(delta.percent)}% ${delta.isIncrease ? 'more' : 'less'}` : 'The same'}
                </span>{' '}
                {delta.percent ? 'than' : 'as'} at this point last month
              </>
            ) : (
              note
            )}
          </p>
        </div>

        {total > 0 && (
          <div className="min-w-0">
            <div className="flex gap-0.5 h-2.5 rounded-full overflow-hidden" aria-hidden="true">
              {parts
                .filter((part) => part.percent > 0)
                .map((part) => (
                  <div key={part.label} style={{ flexGrow: part.percent, flexBasis: 0, backgroundColor: part.color }} />
                ))}
            </div>
            <ul className="mt-3 space-y-1.5 text-sm">
              {parts.map((part) => (
                <li key={part.label} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: part.color }} aria-hidden="true" />
                  <span className="flex-[1_1_6.5rem] text-[var(--on-surface-variant)]">{part.label}</span>
                  <span className="ml-auto shrink-0 font-semibold tabular-nums text-[var(--on-surface)]">{formatCurrency(part.amount, currency)}</span>
                  <span className="w-9 shrink-0 text-right text-xs tabular-nums text-[var(--outline)]">{part.percent}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="ledger-row mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-3">
        {figures.map((figure) => (
          <div key={figure.label} className="min-w-0 py-3 sm:py-4 sm:px-4 xl:px-6 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between flex-wrap gap-x-3">
            <p className="stat-label">{figure.label}</p>
            <p className={`text-base sm:text-xl font-bold tabular-nums sm:mt-0.5 ${figure.tone || 'text-[var(--on-surface)]'}`}>{figure.value}</p>
            {figure.note ? <p className="w-full text-xs text-[var(--outline)] sm:mt-0.5">{figure.note}</p> : null}
          </div>
        ))}
      </div>
    </section>
  );
}
