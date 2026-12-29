import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { displayName } from '../../utils/reviewInsights';
import { formatCurrency } from '../../utils/finance';
import StatusChip from './StatusChip';
import { STATUS, FOCUS, CARD } from './styles';

export default function CandidateRow({ candidate, overview, loading = false, compact = false }) {
  const ownerId = candidate.owner_user_id;
  const name = displayName(candidate.owner_email || candidate.email);
  const initial = name.charAt(0).toUpperCase() || 'U';

  const status = overview ? (overview.status || 'none') : (loading ? 'none' : 'unavailable');
  const statusMeta = STATUS[status] || STATUS.none;
  const currency = overview?.currency || 'NZD';
  const spent = overview?.monthSpent ?? 0;
  const budget = overview?.monthlyBudget ?? 0;
  const hasBudget = budget > 0 && status !== 'none';
  const rawPct = hasBudget ? Math.round((spent / budget) * 100) : 0;
  const pct = Math.min(100, Math.max(0, rawPct));
  const newCount = overview?.newCount ?? 0;
  // The first week says too little about the month to put a figure on it.
  const heading = hasBudget && overview?.pace?.currentDay >= 7 ? overview.pace.projectedEndSpend : null;

  const newCountLabel = newCount > 0 ? (
    <span className="text-[var(--primary)] font-semibold">
      {newCount} new since you last looked
    </span>
  ) : (
    <span>Nothing new</span>
  );

  // Phones: dense row. Tablet and desktop: roomy card.
  if (compact) {
    return (
    <Link
      to={`/review-hub/${ownerId}`}
      className={`group block w-full min-h-[72px] px-4 py-3 active:bg-white/[0.04] transition-colors ${FOCUS}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 basis-40 items-center gap-3 min-w-0">
          {/* Avatar 40px */}
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-400/20 text-purple-300 flex items-center justify-center font-bold text-sm shrink-0">
            {initial}
          </div>

          <div className="min-w-0">
            <span className="block text-sm font-bold text-white break-words">{name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {loading ? (
            <div className="w-16 h-5 rounded-full bg-white/10 animate-pulse" />
          ) : (
            <StatusChip status={status} />
          )}
          <ChevronRight size={16} className="text-slate-400" />
        </div>
      </div>

      {/* Details row: spent / budget + progress bar + new count */}
      <div className="mt-2.5 space-y-1.5 pl-[52px]">
        {loading ? (
          <div className="space-y-1.5 py-1">
            <div className="w-28 h-3 rounded bg-white/10 animate-pulse" />
            <div className="w-full h-1 rounded-full bg-white/10 animate-pulse" />
          </div>
        ) : status === 'unavailable' ? (
          <div className="flex items-center justify-between text-xs text-rose-300 py-1">
            <span>{overview ? 'Couldn’t load the summary' : 'No summary yet'}</span>
            <span className="text-[11px] text-slate-400">Open the report</span>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums text-slate-300">
              <span>
                <strong className="text-white font-bold">{formatCurrency(spent, currency)}</strong>
                {hasBudget && <span> of {formatCurrency(budget, currency)}</span>}
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                {newCountLabel}
              </span>
            </div>

            {hasBudget && (
              <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${statusMeta.bar}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
            {heading !== null && <p className="text-xs text-slate-400 tabular-nums">Heading for {formatCurrency(heading, currency)}</p>}
          </>
        )}
      </div>
    </Link>
  );
}

  return (
    <Link
      to={`/review-hub/${ownerId}`}
      className={`group flex flex-col justify-between ${CARD} p-5 hover:border-white/20 transition-colors ${FOCUS}`}
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-400/20 text-purple-300 flex items-center justify-center font-bold text-sm shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white break-words">{name}</h3>
              <p className="text-xs text-slate-400 [overflow-wrap:anywhere] mt-0.5">
                {candidate.owner_email || 'Shared budget'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="w-16 h-5 rounded-full bg-white/10 animate-pulse" />
          ) : (
            <StatusChip status={status} />
          )}
        </div>

        {/* Spent figure */}
        {loading ? (
          <div className="py-2 space-y-2">
            <div className="w-36 h-6 rounded bg-white/10 animate-pulse" />
            <div className="w-full h-1.5 rounded-full bg-white/10 animate-pulse" />
          </div>
        ) : status === 'unavailable' ? (
          <div className="py-2 text-xs text-rose-300">
            {overview ? 'Couldn’t load the summary.' : 'No summary yet.'} The full report still opens.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-white">
                {formatCurrency(spent, currency)}
              </span>
              {hasBudget && (
                <span className="text-xs text-slate-400 tabular-nums">
                  of {formatCurrency(budget, currency)}, {rawPct}%
                </span>
              )}
            </div>

            {hasBudget && (
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${statusMeta.bar}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
            {heading !== null && <p className="text-xs text-slate-400 tabular-nums">Heading for {formatCurrency(heading, currency)} by month end</p>}
          </div>
        )}
      </div>

      {/* Card footer */}
      <div className="mt-5 pt-3 border-t border-white/[0.04] flex items-center justify-between text-xs">
        <span className="text-[11px] text-slate-400 font-medium">
          {newCountLabel}
        </span>

        <span className="text-purple-400 font-semibold inline-flex items-center gap-0.5">
          <span>Open report</span>
          <ChevronRight size={14} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
