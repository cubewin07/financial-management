import { useRef, useState } from 'react';
import { CATEGORIES, getLocalDateString } from '../../utils/finance';
import { CustomNumberInput, CustomSelect, CustomInput, CustomDatePicker } from '../ui/forms';
import { Trash2, Plus } from 'lucide-react';

export default function BulkReviewForm({
  initialItems = [],
  failedCount,
  onSave,
  onCancel,
  defaultCurrency,
  saveError = '',
  isSaving = false,
  onClearError,
}) {
  const nextIdRef = useRef(initialItems.length);
  const [items, setItems] = useState(
    initialItems.map((item, idx) => ({
      id: `row-${idx + 1}`,
      amount: item.amount ?? '',
      category: item.category || CATEGORIES[0],
      date: item.date || getLocalDateString(),
      note: item.note || '',
    }))
  );

  const categoryOptions = CATEGORIES.map((cat) => ({ label: cat, value: cat }));

  const updateItem = (id, field, value) => {
    if (isSaving) return;
    if (onClearError) onClearError();
    setItems((current) => current.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const removeItem = (id) => {
    if (isSaving) return;
    if (onClearError) onClearError();
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const addItem = () => {
    if (isSaving) return;
    if (onClearError) onClearError();
    nextIdRef.current += 1;
    setItems((current) => [
      ...current,
      {
        id: `row-${nextIdRef.current}`,
        amount: '',
        category: CATEGORIES[0],
        date: getLocalDateString(),
        note: '',
      },
    ]);
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex justify-between items-center gap-3">
        <h3 className="text-base font-bold text-[var(--on-surface)]">Check what was read</h3>
        <button
          type="button"
          disabled={isSaving}
          onClick={addItem}
          className="min-h-[44px] sm:min-h-[34px] btn-secondary px-3.5 rounded-xl text-xs shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add row</span>
        </button>
      </div>

      {failedCount > 0 && (
        <p className="text-xs sm:text-sm font-medium text-red-300 bg-red-500/10 p-3 rounded-xl border border-red-500/20">
          {failedCount} receipt{failedCount === 1 ? '' : 's'} couldn’t be read. Add the items by hand below.
        </p>
      )}

      <div className="space-y-3 sm:space-y-4 sm:max-h-[50vh] sm:overflow-y-auto sm:pr-2 sm:overscroll-contain">
        {items.map((item, idx) => (
          <div key={item.id} className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.03] flex flex-col gap-3 group">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-300">
                Item {idx + 1}
              </span>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => removeItem(item.id)}
                aria-label={`Remove item ${idx + 1}`}
                className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-slate-400 hover:text-red-400 transition-colors rounded-lg hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <CustomNumberInput
                currency={defaultCurrency}
                label="Amount"
                value={item.amount}
                onChange={(e) => updateItem(item.id, 'amount', e.target.value)}
                showStepper={false}
                min={0}
                placeholder="0.00"
                disabled={isSaving}
              />
              <CustomSelect
                label="Category"
                options={categoryOptions}
                value={item.category}
                onChange={(val) => updateItem(item.id, 'category', val)}
                disabled={isSaving}
              />
              <CustomDatePicker
                label="Date"
                value={item.date}
                onChange={(val) => updateItem(item.id, 'date', val)}
                required
                disabled={isSaving}
              />
              <CustomInput
                label="Note"
                value={item.note}
                placeholder="What was this for?"
                onChange={(e) => updateItem(item.id, 'note', e.target.value)}
                disabled={isSaving}
              />
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <p className="text-center text-sm text-slate-400 py-8">
            No items to review. Add a row to enter one.
          </p>
        )}
      </div>

      {saveError && <p role="alert" className="text-xs sm:text-sm font-medium text-red-400">{saveError}</p>}

      <div className="flex gap-3 sm:gap-4 mt-1">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="btn-secondary flex-1 min-h-[44px] rounded-xl text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave(items)}
          disabled={items.length === 0 || isSaving}
          className="btn-primary flex-1 min-h-[44px] rounded-xl text-sm"
        >
          {isSaving ? 'Saving…' : `Save ${items.length} item${items.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </div>
  );
}
