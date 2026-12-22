import { formatCurrency, getGoalProgress, getGoalsTotals } from '../../utils/finance';
import CardHeader from '../ui/CardHeader';

const PRIORITY_LABEL = { high: 'High priority', low: 'Low priority', medium: 'Medium priority' };

function Bar({ percent, thick = false }) {
  return (
    <div className={`${thick ? 'h-2.5' : 'h-2'} rounded-full bg-white/10 overflow-hidden`}>
      <div className="h-full rounded-full bg-[var(--secondary-container)]" style={{ width: `${percent > 0 ? Math.max(2, Math.min(100, percent)) : 0}%` }} />
    </div>
  );
}

export default function SavingsGoalWidget({ goals = [], defaultCurrency }) {
  const currency = defaultCurrency || 'NZD';
  const displayGoals = (goals || []).slice(0, 4);
  const { saved, target, percent: overallPercent } = getGoalsTotals(goals);

  return (
    <section className="glass-card p-4 sm:p-6 flex flex-col h-full" aria-label="Savings goals">
      <CardHeader title="Savings goals" linkTo="/savings" linkLabel="View all" />

      {displayGoals.length > 0 ? (
        <>
          <div className="pb-4 mb-1 border-b border-[var(--rule)]">
            <div className="flex items-baseline justify-between gap-3 mb-2.5">
              <p className="min-w-0">
                <span className="text-2xl font-bold tracking-tight tabular-nums text-[var(--on-surface)]">{formatCurrency(saved, currency)}</span>
                <span className="text-sm text-[var(--on-surface-variant)]"> of {formatCurrency(target, currency)}</span>
              </p>
              <span className="text-sm font-semibold tabular-nums text-[var(--on-surface)] shrink-0">{overallPercent}%</span>
            </div>
            <Bar percent={overallPercent} thick />
          </div>

          <ul className="ruled-list">
            {displayGoals.map((goal) => {
              const goalCurrency = goal.currency || currency;
              const current = Math.max(0, Number(goal.current_amount) || 0);
              const goalTarget = Math.max(0, Number(goal.target_amount) || 0);
              const percent = Math.round(getGoalProgress(goal).clampedRenderPercent);
              const amounts = `${formatCurrency(current, goalCurrency)} of ${formatCurrency(goalTarget, goalCurrency)}`;

              return (
                <li key={goal.id} className="py-3 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3 text-sm mb-1.5">
                    <span className="min-w-0 truncate font-semibold text-[var(--on-surface)]">{goal.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--on-surface)]">{percent}%</span>
                  </div>
                  <Bar percent={percent} />
                  <p className="mt-1.5 text-xs text-[var(--on-surface-variant)] tabular-nums sm:hidden">{amounts}</p>
                  <div className="mt-1.5 hidden sm:block">
                    <p className="flex justify-between gap-3 text-xs text-[var(--on-surface-variant)] tabular-nums">
                      <span>{amounts}</span>
                      <span>{PRIORITY_LABEL[goal.priority] || PRIORITY_LABEL.medium}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="text-sm text-[var(--on-surface-variant)] py-2">No savings goals yet. Add one to start tracking it here.</p>
      )}
    </section>
  );
}
