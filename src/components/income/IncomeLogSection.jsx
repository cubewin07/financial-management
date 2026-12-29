import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import CardHeader from '../ui/CardHeader';
import { getNiceTicks } from '../../utils/chartScale';
import { CustomDatePicker, CustomInput, CustomNumberInput } from '../ui/forms';
import { formatCurrency, formatMonthLabel, formatShortDate, getLocalDateString } from '../../utils/finance';
import { getIncomeHistory, sortIncomeEntries } from '../../utils/incomeLog';
import CashFlowCard from '../charts/CashFlowCard';
import FitAmount from '../ui/FitAmount';

const SHOWN_ENTRIES = 8;

/** Income actually received, compared with the monthly income the budget assumes. */
export default function IncomeLogSection({ entries = [], expected = 0, onAdd, onRemove, error, defaultCurrency = 'NZD', cashFlow = [] }) {
  const [draft, setDraft] = useState({ source: '', amount: '', received_on: getLocalDateString() });
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const money = (value) => formatCurrency(value, defaultCurrency);

  const history = getIncomeHistory(entries, expected);
  const thisMonth = history[history.length - 1];
  const firstLogged = history.findIndex((month) => month.received > 0);
  const shownMonths = firstLogged === -1 ? [] : history.slice(firstLogged);
  const scale = getNiceTicks(Math.max(expected, ...history.map((month) => month.received))).at(-1);
  const recent = sortIncomeEntries(entries).slice(0, SHOWN_ENTRIES);

  const handleAdd = async (event) => {
    event.preventDefault();
    const amount = Number(draft.amount);
    if (!draft.source.trim() || !(amount > 0) || !draft.received_on) {
      setFormError('Add where it came from, an amount above 0 and the date it arrived.');
      return;
    }
    setFormError('');
    const saved = await onAdd({ source: draft.source.trim(), amount, received_on: draft.received_on });
    if (saved) setDraft((prev) => ({ ...prev, source: '', amount: '' }));
  };

  const differenceLabel = (difference) =>
    difference === 0 ? 'Exactly' : difference > 0 ? `${money(difference)} more than` : `${money(-difference)} less than`;

  return (
    <section
      aria-label="Income received"
      className="glass-card p-4 sm:p-6"
    >
      <CardHeader title="Income received" eyebrow="Log pay as it lands to check it against the income your budget assumes" />

      <div className="grid grid-cols-1 gap-6 xl:gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="stat-label">{formatMonthLabel(thisMonth.month)}</p>
          <p className="mt-0.5 text-3xl font-bold tracking-tight tabular-nums text-[var(--on-surface)]"><FitAmount>{money(thisMonth.received)}</FitAmount></p>
          <p className="text-sm text-[var(--on-surface-variant)] mt-0.5">
            {expected > 0
              ? thisMonth.received > 0
                ? `${differenceLabel(thisMonth.difference)} the ${money(expected)} expected`
                : `Nothing logged yet of the ${money(expected)} expected`
              : 'Set your income above to compare.'}
          </p>

          {shownMonths.length > 0 && (
            <div className="mt-5">
              <ul className="grid grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-3 text-sm" aria-label="Income by month">
                {shownMonths.map((month) => (
                  <li key={month.month} className="contents">
                    <span className="text-[var(--on-surface-variant)]">{formatMonthLabel(month.month).slice(0, 3)}</span>
                    <span
                      className="relative h-2.5"
                      title={expected > 0 ? `${formatMonthLabel(month.month)}: ${differenceLabel(month.difference)} the ${money(expected)} expected` : undefined}
                    >
                      <span className="block h-full rounded-r bg-[var(--secondary-container)]" style={{ width: `${(month.received / scale) * 100}%` }} />
                      {expected > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                          style={{ left: `calc(${(expected / scale) * 100}% - 1px)` }}
                        />
                      )}
                    </span>
                    <span className="text-right font-semibold tabular-nums text-[var(--on-surface)]">{money(month.received)}</span>
                  </li>
                ))}
              </ul>
              {expected > 0 && <p className="mt-3 text-xs text-[var(--outline)]">The white line is the income you expect each month.</p>}
            </div>
          )}
          {cashFlow.length > 0 && (
            <div className="mt-6 pt-5 border-t border-[var(--rule)]">
              <CashFlowCard cashFlow={cashFlow} currency={defaultCurrency} bare />
            </div>
          )}
        </div>

        <div className="space-y-3">
          <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <CustomInput
              label="From"
              placeholder="Salary"
              value={draft.source}
              onChange={(event) => setDraft((prev) => ({ ...prev, source: event.target.value }))}
            />
            <CustomNumberInput
              label="Amount"
              placeholder="0.00"
              currency={defaultCurrency}
              showStepper={false}
              value={draft.amount}
              onChange={(event) => setDraft((prev) => ({ ...prev, amount: event.target.value }))}
            />
            <CustomDatePicker
              label="Received"
              value={draft.received_on}
              onChange={(value) => setDraft((prev) => ({ ...prev, received_on: value }))}
            />
            <button type="submit" className="btn-primary h-11 px-4 rounded-xl text-sm">
              <Plus size={16} /> Log
            </button>
          </form>
          {(formError || error) && <p className="text-xs text-rose-300" role="alert">{formError || error}</p>}

          {recent.length > 0 ? (
            <ul className="ruled-list">
              {recent.map((entry) => (
                <li key={entry.id} className="py-2 flex items-center gap-3 min-h-[48px]">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-100 break-words">{entry.source}</p>
                    <p className="text-xs text-[var(--on-surface-variant)]">{formatShortDate(entry.received_on)}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums text-slate-100">{money(entry.amount)}</span>
                  <button
                    type="button"
                    disabled={busyId === entry.id}
                    onClick={async () => {
                      setBusyId(entry.id);
                      await onRemove(entry.id);
                      setBusyId(null);
                    }}
                    className="w-11 h-11 -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                    aria-label={`Delete ${entry.source} on ${formatShortDate(entry.received_on)}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">No income logged yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}
