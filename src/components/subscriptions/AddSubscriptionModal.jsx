import { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import useModalDialog from '../../hooks/useModalDialog';
import ModalPortal from '../ui/ModalPortal';
import { CustomInput, CustomNumberInput, CustomSelect, CustomDatePicker, CustomCheckbox } from '../ui/forms';
import { getLocalDateString } from '../../utils/finance';

/** `initial` ({ label, amount, startDate }) fills the form in advance. */
export default function AddSubscriptionModal({ onClose, onAdd, defaultCurrency = 'NZD', initial = null }) {
  const [label, setLabel] = useState(initial?.label || '');

  const [amount, setAmount] = useState(initial?.amount ? String(initial.amount) : '');
  const [frequency, setFrequency] = useState('monthly');
  const [startDate, setStartDate] = useState(initial?.startDate || getLocalDateString());
  const [domain, setDomain] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency || 'NZD');
  const [planTier, setPlanTier] = useState('');
  const [remindEnabled, setRemindEnabled] = useState(true);
  const [remindDays, setRemindDays] = useState('3');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const safeClose = () => {
    if (isSubmitting) return;
    onClose?.();
  };
  const dialogRef = useModalDialog(true, safeClose);

  const currencyOptions = [
    { label: 'NZD ($)', value: 'NZD' },
    { label: 'USD ($)', value: 'USD' },
    { label: 'EUR (€)', value: 'EUR' },
    { label: 'GBP (£)', value: 'GBP' },
    { label: 'CAD ($)', value: 'CAD' },
    { label: 'AUD ($)', value: 'AUD' },
    { label: 'VND (₫)', value: 'VND' },
  ];

  const frequencyOptions = [
    { label: 'Weekly', value: 'weekly' },
    { label: 'Monthly', value: 'monthly' },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setError('Enter a name.');
      return;
    }

    const parsedAmount = Number(amount);
    const roundedAmount = Math.round(parsedAmount * 100) / 100;
    if (!Number.isFinite(parsedAmount) || roundedAmount <= 0) {
      setError('Enter an amount above zero.');
      return;
    }

    if (!startDate) {
      setError('Pick the date of the first charge.');
      return;
    }

    let normalizedRemindDays = null;
    if (remindEnabled) {
      const parsedRemind = Number(remindDays);
      if (
        remindDays === '' ||
        !Number.isFinite(parsedRemind) ||
        !Number.isInteger(parsedRemind) ||
        parsedRemind < 0 ||
        parsedRemind > 30
      ) {
        setError('Reminder lead time must be a whole number between 0 and 30 days.');
        return;
      }
      normalizedRemindDays = parsedRemind;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const result = await onAdd?.({
        label: trimmedLabel,
        amount: roundedAmount,
        frequency,
        start_date: startDate,
        brand_domain: domain.trim() || null,
        currency: (currency || 'NZD').trim() || 'NZD',
        plan_tier: planTier.trim() || null,
        remind_days_before: normalizedRemindDays,
      });

      if (result === false || result?.error) {
        setError(result?.error?.message || 'This subscription wasn’t added. Try again.');
        return;
      }
      onClose();
    } catch (err) {
      setError(err?.message || 'This subscription wasn’t added. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4">
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
          onClick={safeClose}
        />
        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-subscription-title"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="outline-none relative z-10 w-full max-w-md p-5 sm:p-7 rounded-3xl border border-white/15 bg-slate-900/95 backdrop-blur-2xl shadow-2xl flex flex-col gap-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="add-subscription-title" className="card-title">Add subscription</h2>
            </div>
            <button
              type="button"
              onClick={safeClose}
              disabled={isSubmitting}
              aria-label="Close modal"
              className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <CustomInput
              label="Name"
              placeholder="Netflix, gym, Spotify"
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (error) setError('');
              }}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <CustomNumberInput
                  currency={currency}
                  label="Amount"
                  placeholder="0.00"
                  min={0.01}
                  step="0.01"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError('');
                  }}
                  required
                />
              </div>
              <CustomSelect
                label="Currency"
                options={currencyOptions}
                value={currency}
                onChange={setCurrency}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CustomInput
                label="Website (for the logo)"
                placeholder="netflix.com"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              />
              <CustomInput
                label="Plan"
                placeholder="Premium"
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CustomSelect
                label="Charged"
                options={frequencyOptions}
                value={frequency}
                onChange={setFrequency}
              />
              <CustomDatePicker
                label="First charge"
                value={startDate}
                onChange={(val) => {
                  setStartDate(val);
                  if (error) setError('');
                }}
                required
              />
            </div>

            <div className="flex flex-col gap-3 p-4 bg-white/[0.04] rounded-2xl mt-1">
              <CustomCheckbox
                label="Remind me before it is charged"
                checked={remindEnabled}
                onChange={(checked) => {
                  setRemindEnabled(checked);
                  if (error) setError('');
                }}
              />

              {remindEnabled && (
                <>
                <div className="flex items-center gap-2 pl-1 sm:pl-7 text-xs text-slate-300">
                  <span>Remind me</span>
                  <div className="w-20">
                    <CustomNumberInput
                      prefix=""
                      aria-label="Days before the charge"
                      value={remindDays}
                      onChange={(e) => {
                        setRemindDays(e.target.value);
                        if (error) setError('');
                      }}
                      min={0}
                      max={30}
                      step={1}
                      showStepper={false}
                    />
                  </div>
                  <span>days before</span>
                </div>
                <p className="pl-1 sm:pl-7 -mt-1 text-[11px] text-slate-400">Use 0 to be reminded on the day.</p>
                </>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5"
              >
                {error}
              </p>
            )}

            <div className="flex gap-3 mt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="btn-secondary min-h-[44px] px-5 py-3 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary flex-1 min-h-[44px] py-3 rounded-xl whitespace-nowrap"
              >
                {isSubmitting ? 'Adding…' : 'Add subscription'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </ModalPortal>
  );
}
