const TONES = {
  cyan: 'text-[var(--on-surface-variant)]',
  sky: 'text-[var(--on-surface-variant)]',
  purple: 'text-[var(--on-surface-variant)]',
  emerald: 'text-emerald-300',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
};

/** Two-part split drawn to scale, with a gap between the parts and the figures written out beside their key. */
function SegmentedRatioBar({ segments = [] }) {
  if (!segments.length) return null;

  return (
    <div className="space-y-2 my-1.5">
      <div className="w-full h-2 flex gap-0.5" aria-hidden="true">
        {segments
          .filter((segment) => segment.percent > 0)
          .map((segment) => (
            <div
              key={segment.label}
              className={`h-full first:rounded-l-full last:rounded-r-full ${segment.bgColor}`}
              style={{ width: `${Math.max(0, Math.min(100, segment.percent))}%` }}
            />
          ))}
      </div>
      <ul className="space-y-1 text-xs">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-[3px] shrink-0 ${segment.bgColor}`} aria-hidden="true" />
            <span className="text-[var(--on-surface-variant)]">{segment.label}</span>
            <span className="ml-auto font-semibold tabular-nums text-[var(--on-surface)]">
              {segment.amount ?? `${segment.percent}%`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A single figure with its label and one line of context.
 * `variant` only tints the icon: green, amber and red keep their meaning (fine, careful, over).
 */
export default function SummaryMetricCard({
  variant = 'cyan', // 'cyan' | 'emerald' | 'amber' | 'purple' | 'sky' | 'rose'
  label,
  value,
  delta,
  hint,
  icon: IconComponent,
  progress,
  progressColor = 'bg-teal-400',
  segmentedRatio,
  statusBadge,
  invertDeltaColor = false,
  featured = false,
}) {
  const isZero = /^[+\-↑↓]?\s*0(\.0+)?%/.test(delta?.trim() || '');
  const isIncrease = delta?.startsWith('+') || delta?.startsWith('↑');
  const isGood = invertDeltaColor ? !isIncrease : isIncrease;
  const deltaTone = isZero ? 'text-[var(--on-surface-variant)]' : isGood ? 'text-emerald-300' : 'text-amber-300';

  return (
    <div className={`glass-card h-full flex flex-col gap-1.5 ${featured ? 'p-4 sm:p-5' : 'p-3.5 sm:p-4'}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="stat-label min-w-0">{label}</span>
        {IconComponent ? (
          <IconComponent size={16} className={`shrink-0 mt-0.5 ${TONES[variant] || TONES.cyan}`} aria-hidden="true" />
        ) : null}
      </div>

      <p
        className={`font-bold tracking-tight tabular-nums leading-tight text-[var(--on-surface)] break-words ${
          featured ? 'text-xl sm:text-3xl' : 'text-lg sm:text-2xl'
        }`}
      >
        {value}
      </p>

      {segmentedRatio ? <SegmentedRatioBar segments={segmentedRatio.segments} /> : null}

      {!segmentedRatio && typeof progress === 'number' && (
        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden my-1">
          <div className={`h-full rounded-full ${progressColor}`} style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}

      {(delta || statusBadge || hint) && (
        <div className="mt-auto flex items-center gap-x-2 gap-y-1 flex-wrap text-xs">
          {statusBadge && (
            <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${statusBadge.color}`}>
              {statusBadge.text}
            </span>
          )}
          {delta && <span className={`font-semibold tabular-nums ${deltaTone}`}>{delta}</span>}
          {hint && <span className="text-[var(--on-surface-variant)] leading-snug max-w-full">{hint}</span>}
        </div>
      )}
    </div>
  );
}
