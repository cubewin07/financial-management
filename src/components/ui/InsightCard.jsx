const TILE = {
  good: 'bg-emerald-500/15 text-emerald-300',
  careful: 'bg-amber-500/15 text-amber-300',
  over: 'bg-rose-500/15 text-rose-300',
  neutral: 'bg-white/[0.06] text-[var(--on-surface-variant)]',
};

/** One finding in words, the advice that follows from it, and up to two figures that back it up. */
export default function InsightCard({ icon: Icon, tone = 'neutral', headline, advice, note, figures = [], label, children }) {
  return (
    <section className="glass-card p-4 sm:p-6" aria-label={label}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-8">
        <div className="flex items-start gap-3 sm:gap-4 min-w-0">
          <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${TILE[tone] || TILE.neutral}`} aria-hidden="true">
            <Icon size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="card-title">{headline}</h2>
            {advice ? <p className="text-sm text-[var(--on-surface-variant)] mt-1 max-w-[70ch] text-pretty">{advice}</p> : null}
            {note ? <p className="text-xs text-[var(--outline)] mt-1.5">{note}</p> : null}
          </div>
        </div>

        {figures.length > 0 && (
          <dl className="shrink-0 divide-y sm:flex sm:divide-y-0 sm:divide-x divide-white/10 border-t border-white/10 sm:pt-3 md:border-t-0 md:pt-0">
            {figures.map((figure) => (
              <div key={figure.label} className="py-2 last:pb-0 flex flex-wrap items-baseline justify-between gap-x-3 sm:block sm:flex-1 sm:py-0 sm:px-4 sm:first:pl-0 md:first:pl-4 sm:last:pr-0">
                <dt className="stat-label">{figure.label}</dt>
                <dd className="ml-auto sm:mt-0.5 whitespace-nowrap">
                  <span className={`text-xl font-bold tabular-nums ${figure.tone || 'text-[var(--on-surface)]'}`}>{figure.value}</span>
                  {figure.unit ? <span className="text-xs text-[var(--outline)]"> {figure.unit}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {children}
    </section>
  );
}
