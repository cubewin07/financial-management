import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import CardHeader from '../ui/CardHeader';
import { CustomDatePicker, CustomInput, CustomNumberInput, CustomSelect } from '../ui/forms';
import { CATEGORIES, formatCurrency, formatShortDate, getLocalDateString } from '../../utils/finance';
import { describeDue, getPlannedBillsDueThisMonth, sortPlannedBills } from '../../utils/plannedBills';

const categoryOptions = CATEGORIES.map((category) => ({ label: category, value: category }));
const EMPTY_BILL = { name: '', amount: '', due_date: '', category: 'Bills' };

/** One-off bills that are coming but not paid yet. Paying one records it as an expense. */
export default function PlannedBillsSection({ bills = [], onAdd, onPay, onRemove, error, defaultCurrency = 'NZD' }) {
  const [draft, setDraft] = useState(EMPTY_BILL);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const sorted = sortPlannedBills(bills);
  const dueThisMonth = getPlannedBillsDueThisMonth(bills);

  const handleAdd = async (event) => {
    event.preventDefault();
    const amount = Number(draft.amount);
    if (!draft.name.trim() || !(amount > 0) || !draft.due_date) {
      setFormError('Add a name, an amount above 0 and a due date.');
      return;
    }
    setFormError('');
    const saved = await onAdd({ name: draft.name.trim(), amount, due_date: draft.due_date, category: draft.category });
    if (saved) setDraft(EMPTY_BILL);
  };

  const run = async (id, action) => {
    setBusyId(id);
    try {
      await action();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="glass-card p-4 sm:p-6 space-y-4" aria-label="One-off bills">
      <CardHeader
        title="One-off bills"
        eyebrow={
          dueThisMonth.count > 0
            ? `${formatCurrency(dueThisMonth.total, defaultCurrency)} still due this month`
            : 'Rego, insurance, appointments'
        }
        className="!mb-0"
      />
      <p className="text-xs text-[var(--on-surface-variant)]">
        Bills you know are coming. Ones due this month are counted in your forecast until you mark them paid.
      </p>

      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
        <CustomInput
          label="Bill"
          placeholder="Car registration"
          value={draft.name}
          onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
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
          label="Due"
          placeholder="Pick a date"
          value={draft.due_date}
          onChange={(value) => setDraft((prev) => ({ ...prev, due_date: value }))}
        />
        <CustomSelect
          label="Category"
          options={categoryOptions}
          value={draft.category}
          onChange={(value) => setDraft((prev) => ({ ...prev, category: value }))}
        />
        <button type="submit" className="btn-primary h-11 px-4 rounded-xl text-sm">
          <Plus size={16} /> Add bill
        </button>
      </form>
      {(formError || error) && <p className="text-xs text-rose-300" role="alert">{formError || error}</p>}

      {sorted.length > 0 ? (
        <ul className="ruled-list">
          {sorted.map((bill) => {
            const overdue = bill.daysUntil < 0;
            const soon = bill.daysUntil >= 0 && bill.daysUntil <= 7;
            return (
              <li key={bill.id} className="py-2.5 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 min-h-[60px]">
                <div className="min-w-0 basis-full sm:basis-0 grow">
                  <p className="text-sm font-bold text-[var(--on-surface)] break-words">{bill.name}</p>
                  <p className="mt-0.5 text-xs text-[var(--on-surface-variant)] flex flex-wrap items-center gap-x-2">
                    <span>{formatShortDate(bill.due_date)}</span>
                    <span className={overdue ? 'text-rose-300 font-semibold' : soon ? 'text-amber-300 font-semibold' : ''}>
                      {describeDue(bill.daysUntil)}
                    </span>
                    <span>{bill.category}</span>
                  </p>
                </div>
                <span className="mr-auto sm:mr-0 text-base font-bold tabular-nums text-[var(--on-surface)]">
                  {formatCurrency(bill.amount, defaultCurrency)}
                </span>
                <button
                  type="button"
                  disabled={busyId === bill.id}
                  onClick={() => run(bill.id, () => onPay(bill))}
                  className="btn-secondary h-11 w-11 sm:h-9 sm:w-auto p-0 sm:px-3 justify-center rounded-lg text-xs shrink-0"
                  aria-label={`Mark ${bill.name} paid`}
                  title={`Record ${bill.name} as an expense dated ${formatShortDate(getLocalDateString())}`}
                >
                  <Check size={14} /> <span className="hidden sm:inline">Paid</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === bill.id}
                  onClick={() => run(bill.id, () => onRemove(bill.id))}
                  className="w-11 h-11 -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                  aria-label={`Delete ${bill.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-[var(--on-surface-variant)]">No one-off bills planned.</p>
      )}
    </section>
  );
}
