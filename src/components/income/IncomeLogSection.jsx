import { useState } from 'react';
import { Banknote, Plus, Trash2 } from 'lucide-react';
import { CustomDatePicker, CustomInput, CustomNumberInput } from '../ui/forms';
import { formatCurrency, formatMonthLabel, formatShortDate, getLocalDateString } from '../../utils/finance';
import { getIncomeHistory, sortIncomeEntries } from '../../utils/incomeLog';

const SHOWN_ENTRIES = 8;

/** Income actually received, compared with the monthly income the budget assumes. */
export default function IncomeLogSection({ entries = [], expected = 0, onAdd, onRemove, error, defaultCurrency = 'NZD' }) {
  const [draft, setDraft] = useState({ source: '', amount: '', received_on: getLocalDateString() });
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const money = (value) => formatCurrency(value, defaultCurrency);

  const history = getIncomeHistory(entries, expected);
  const thisMonth = history[history.length - 1];
  const earlierMonths = history.slice(0, -1).filter((month) => month.received > 0).reverse();
  const share = expected > 0 ? Math.min(100, Math.round((thisMonth.received / expected) * 100)) : 0;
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
    difference === 0 ? 'as expected' : difference > 0 ? `${money(difference)} above` : `${money(-difference)} short`;

  return (
    <section
      aria-label="Income received"
      className="p-4 sm:p-7 rounded-2xl sm:rounded-3xl border border-white/10 bg-slate-900/70 backdrop-blur-xl space-y-4 sm:space-y-5 shadow-xl"
    >
      <div className="flex items-center gap-2.5 pb-3 border-b border-white/10">
        <Banknote className="text-teal-400 shrink-0" size={20} />
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-100">Income received</h3>
          <p className="text-xs text-slate-400">Log pay as it lands to check it against the income your budget assumes.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-3">
          <div>
            <p className="card-eyebrow">{formatMonthLabel(thisMonth.month)}</p>
            <p className="mt-1 text-2xl sm:text-3xl font-black tabular-nums text-slate-100">{money(thisMonth.received)}</p>
            {expected > 0 ? (
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                of {money(expected)} expected · {thisMonth.received > 0 ? differenceLabel(thisMonth.difference) : 'nothing logged yet'}
              </p>
            ) : (
              <p className="text-xs text-slate-400 mt-0.5">Set your income streams above to compare.</p>
            )}
          </div>
          {expected > 0 && (
            <div
              className="h-2 rounded-full bg-white/[0.06] overflow-hidden"
              role="meter"
              aria-label="Share of expected income received this month"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={share}
            >
              <div className="h-full rounded-full bg-teal-400 transition-[width] duration-500" style={{ width: `${share}%` }} />
            </div>
          )}
          {earlierMonths.length > 0 && (
            <ul className="pt-1 space-y-1 text-xs" aria-label="Earlier months">
              {earlierMonths.map((month) => (
                <li key={month.month} className="flex items-center justify-between gap-3 tabular-nums">
                  <span className="text-slate-400">{formatMonthLabel(month.month)}</span>
                  <span className="text-slate-200 font-semibold">
                    {money(month.received)}
                    {expected > 0 && <span className="text-slate-400 font-normal"> · {differenceLabel(month.difference)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3">
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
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
            <ul className="space-y-1.5">
              {recent.map((entry) => (
                <li key={entry.id} className="card-row px-3 py-2 flex items-center gap-3 min-h-[48px]">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-100 truncate">{entry.source}</p>
                    <p className="text-[11px] text-slate-400">{formatShortDate(entry.received_on)}</p>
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
                    className="btn-ghost h-9 w-9 p-0 justify-center rounded-lg shrink-0"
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
