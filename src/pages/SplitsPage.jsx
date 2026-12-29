import { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import CardHeader from '../components/ui/CardHeader';
import { CustomDatePicker, CustomInput, CustomNumberInput, CustomSelect } from '../components/ui/forms';
import { CATEGORIES, formatCurrency, formatShortDate, getLocalDateString, roundCurrency } from '../utils/finance';
import FitAmount from '../components/ui/FitAmount';
import { getSplitSummary } from '../utils/insights';
import { getKnownPeople, getOpenSplitIds, getSplitBalances, planSplit } from '../utils/splits';

const categoryOptions = CATEGORIES.map((category) => ({ label: category, value: category }));
const emptyDraft = () => ({ description: '', total: '', myShare: '', person: '', paidBy: 'me', category: 'Food', date: getLocalDateString() });
const HISTORY_SIZE = 20;
const LONG_WAIT_DAYS = 30;

const describeWait = (days) => (days === 0 ? 'since today' : `for ${days} day${days === 1 ? '' : 's'}`);

function Figure({ label, value, note }) {
  return (
    <div className="min-w-0 py-3 sm:py-4 sm:px-6 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between flex-wrap gap-x-3">
      <p className="stat-label">{label}</p>
      <p className="whitespace-nowrap text-base md:text-lg xl:text-xl font-bold tabular-nums text-[var(--on-surface)] sm:mt-0.5">{value}</p>
      {note ? <p className="w-full sm:w-auto text-xs text-[var(--outline)] sm:mt-0.5">{note}</p> : null}
    </div>
  );
}

export default function SplitsPage({ splits = [], onAddSplit, onSettle, onRemove, error, defaultCurrency = 'NZD' }) {
  const currency = defaultCurrency || 'NZD';
  const money = (value) => formatCurrency(value, currency);
  const [draft, setDraft] = useState(emptyDraft);
  const [shareTouched, setShareTouched] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(null);

  const balances = useMemo(() => getSplitBalances(splits), [splits]);
  const people = useMemo(() => getKnownPeople(splits), [splits]);
  const history = useMemo(
    () => [...splits].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created_at || '').localeCompare(String(a.created_at || ''))).slice(0, HISTORY_SIZE),
    [splits],
  );
  const { owedToYou, youOwe, net, waited, longestWait } = useMemo(() => getSplitSummary(splits), [splits]);
  const largestBalance = Math.max(1, ...balances.map((entry) => Math.abs(entry.balance)));
  const waitOf = (person) => waited[person.toLowerCase()] ?? 0;
  const longestWaiting = balances.find((entry) => waitOf(entry.person) === longestWait);
  const year = getLocalDateString().slice(0, 4);
  const thisYear = splits.filter((split) => String(split.date || '').startsWith(year));

  // Until the user sets their share, it follows the total as an even split.
  const myShare = shareTouched ? draft.myShare : draft.total ? String(roundCurrency(Number(draft.total) / 2)) : '';
  const plan = draft.total ? planSplit({ total: draft.total, myShare, paidBy: draft.paidBy }) : null;
  const personName = draft.person.trim() || 'They';
  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!draft.description.trim() || !draft.person.trim()) {
      setFormError('Add what it was for and who you shared it with.');
      return;
    }
    if (!plan || plan.error) {
      setFormError(plan?.error || 'Enter the total above 0.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const saved = await onAddSplit({
        description: draft.description.trim(),
        person: draft.person.trim(),
        total: roundCurrency(Number(draft.total)),
        myShare: plan.myShare,
        balance: plan.balance,
        category: draft.category,
        date: draft.date,
      });
      if (saved) {
        setDraft(emptyDraft());
        setShareTouched(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const run = async (key, action) => {
    setBusy(key);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Split expenses"
        description="Only your share counts toward your budget. The rest stays as a balance until you settle up."
      />

      {splits.length > 0 && (
        <section className="glass-card p-4 sm:p-7 pb-1 sm:pb-3" aria-label="Balances">
          <div className="grid grid-cols-1 gap-5 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
            <div className="min-w-0">
              <h2 className="stat-label">{net > 0 ? 'Owed to you overall' : net < 0 ? 'You owe overall' : 'Balances'}</h2>
              <p className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)]">
                {balances.length > 0 ? <FitAmount>{money(Math.abs(net))}</FitAmount> : 'All settled'}
              </p>
              <p className="mt-3 text-sm text-[var(--on-surface-variant)] text-pretty max-w-[42ch]">
                {balances.length === 0
                  ? 'Nobody owes anybody.'
                  : longestWait >= LONG_WAIT_DAYS && longestWaiting
                    ? `${longestWaiting.person} has been open the longest, ${describeWait(longestWait)}. A good one to settle first.`
                    : `${balances.length} ${balances.length === 1 ? 'person' : 'people'} with something to settle.`}
              </p>
            </div>

            {balances.length > 0 && (
              <ul className="min-w-0 ruled-list">
                {balances.map((entry) => {
                  const owesYou = entry.balance > 0;
                  return (
                    <li key={entry.person} className="py-3 first:pt-0 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="text-sm font-bold text-[var(--on-surface)] break-words">{entry.person}</p>
                          <p className={`text-base font-bold tabular-nums ${owesYou ? 'text-emerald-300' : 'text-amber-300'}`}>{money(Math.abs(entry.balance))}</p>
                        </div>
                        <div className="relative mt-1.5 h-2.5" aria-hidden="true">
                          <span className="absolute left-1/2 -top-1 -bottom-1 w-px bg-white/20" />
                          <span
                            className={`absolute inset-y-0 ${owesYou ? 'left-1/2 rounded-r bg-[#5fae8c]' : 'right-1/2 rounded-l bg-amber-400'}`}
                            style={{ width: `${(Math.abs(entry.balance) / largestBalance) * 50}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--on-surface-variant)]">
                          {owesYou ? 'Owes you' : 'You owe'} for {entry.count} item{entry.count === 1 ? '' : 's'},{' '}
                          <span className={waitOf(entry.person) >= LONG_WAIT_DAYS ? 'text-amber-300' : ''}>open {describeWait(waitOf(entry.person))}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy === entry.person}
                        onClick={() => run(entry.person, () => onSettle(getOpenSplitIds(splits, entry.person)))}
                        aria-label={`Settle with ${entry.person}`}
                        className="btn-secondary min-h-[44px] sm:min-h-[36px] px-4 sm:px-3 rounded-xl sm:rounded-lg text-xs shrink-0"
                      >
                        <Check size={14} /> Settle
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="ledger-row mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-3">
            <Figure label="Owed to you" value={money(owedToYou)} />
            <Figure label="You owe" value={money(youOwe)} />
            <Figure
              label={`Shared in ${year}`}
              value={money(thisYear.reduce((sum, split) => sum + (Number(split.total) || 0), 0))}
              note={`Over ${thisYear.length} shared expense${thisYear.length === 1 ? '' : 's'}`}
            />
          </div>
        </section>
      )}

      <div className={history.length > 0 ? 'grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-2 items-start' : ''}>
        <form onSubmit={handleSubmit} className="glass-card p-4 sm:p-6 space-y-4" aria-label="Add a shared expense">
          <CardHeader title="Add a shared expense" className="!mb-0" />

          <div role="radiogroup" aria-label="Who paid" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10">
            {[
              { value: 'me', label: 'I paid' },
              { value: 'them', label: `${personName === 'They' ? 'They' : personName} paid` },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={draft.paidBy === option.value}
                onClick={() => set('paidBy', option.value)}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors truncate px-2 ${
                  draft.paidBy === option.value ? 'bg-white/[0.1] text-[var(--on-surface)]' : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CustomInput label="What for" placeholder="Dinner" value={draft.description} onChange={(e) => set('description', e.target.value)} />
            <div>
              <CustomInput label="Shared with" placeholder="Sam" value={draft.person} onChange={(e) => set('person', e.target.value)} />
              {people.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5" aria-label="People you have split with">
                  {people.slice(0, 5).map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => set('person', name)}
                      className="min-h-[44px] sm:min-h-[32px] max-w-full px-3 sm:px-2.5 rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-[var(--on-surface)]"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <CustomNumberInput label="Total" placeholder="0.00" currency={currency} showStepper={false} value={draft.total} onChange={(e) => set('total', e.target.value)} />
            <CustomNumberInput
              label="Your share"
              placeholder="Half"
              currency={currency}
              showStepper={false}
              value={myShare}
              onChange={(e) => {
                setShareTouched(true);
                set('myShare', e.target.value);
              }}
            />
            <CustomSelect label="Category" options={categoryOptions} value={draft.category} onChange={(value) => set('category', value)} />
            <CustomDatePicker label="Date" value={draft.date} onChange={(value) => set('date', value)} />
          </div>

          {plan && !plan.error && (
            <p className="text-xs text-[var(--on-surface-variant)] rounded-xl bg-white/[0.04] px-3 py-2.5" aria-live="polite">
              {plan.myShare > 0 ? <>Adds <strong className="text-[var(--on-surface)]">{money(plan.myShare)}</strong> to your spending. </> : 'Adds nothing to your spending. '}
              {plan.balance > 0 ? (
                <>{personName} will owe you <strong className="text-[var(--on-surface)]">{money(plan.balance)}</strong>.</>
              ) : (
                <>You will owe {personName === 'They' ? 'them' : personName} <strong className="text-[var(--on-surface)]">{money(-plan.balance)}</strong>.</>
              )}
            </p>
          )}
          {(formError || error) && <p role="alert" className="text-xs text-rose-300">{formError || error}</p>}

          <button type="submit" disabled={saving} className="btn-primary w-full min-h-[44px] rounded-xl text-sm">
            <Plus size={16} /> {saving ? 'Saving…' : 'Add shared expense'}
          </button>
        </form>

      {history.length > 0 && (
        <section className="glass-card p-4 sm:p-6" aria-label="Shared expense history">
          <CardHeader title="History" eyebrow={splits.length > history.length ? `The latest ${history.length} of ${splits.length}` : undefined} />
          <ul className="ruled-list">
            {history.map((split) => (
              <li key={split.id} className={`py-2.5 flex items-center gap-3 min-h-[56px] ${split.settled_at ? 'opacity-75' : ''}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[var(--on-surface)] break-words">{split.description}</p>
                  <p className="text-xs text-[var(--on-surface-variant)]">
                    {formatShortDate(split.date)}, {money(split.total)} with {split.person}
                    {split.settled_at ? ', settled' : ''}
                  </p>
                </div>
                <span className="text-xs sm:text-sm font-bold tabular-nums text-[var(--on-surface)] text-right">
                  {Number(split.amount) > 0 ? `+${money(split.amount)}` : `−${money(Math.abs(split.amount))}`}
                </span>
                <button
                  type="button"
                  disabled={busy === split.id}
                  onClick={() => run(split.id, () => onRemove(split.id))}
                  className="w-11 h-11 -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                  aria-label={`Delete ${split.description} with ${split.person}`}
                  title="Removes the balance only; the expense stays"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
  );
}
