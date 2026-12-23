import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import useModalDialog from '../../hooks/useModalDialog';
import ModalPortal from '../ui/ModalPortal';
import { formatCurrency, getLocalDateString } from '../../utils/finance';
import {
  getNextBillingDate,
  formatNextBilling,
  getSubscriptionBudgetShare,
  computeSkipPayload,
  getBillingAmount,
  getServicePresentation,
} from '../../utils/subscriptions';
import { CustomInput, CustomNumberInput, CustomSelect, CustomCheckbox, CustomDatePicker } from '../ui/forms';
import { FastForward, X } from 'lucide-react';
import { useConfirm } from '../../context/ConfirmationContext';

export default function SubscriptionDetailModal({
  subscription,
  budget,
  onClose,
  onToggle,
  onRemove,
  onUpdate,
  defaultCurrency = 'NZD',
}) {
  const resolvedCurrency = defaultCurrency || 'NZD';
  const confirm = useConfirm();
  const { id, label, amount, frequency, start_date, active, currency, plan_tier, remind_days_before } = subscription;
  const service = getServicePresentation(subscription);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => setLogoFailed(false), [service.logoUrl]);
  const brandDomain = subscription.brand_domain ?? subscription.domain ?? '';

  const [isEditing, setIsEditing] = useState(false);
  const [editLabel, setEditLabel] = useState(label || '');
  const [editAmount, setEditAmount] = useState(amount ?? '');
  const [editFrequency, setEditFrequency] = useState(frequency || 'monthly');
  const [editStartDate, setEditStartDate] = useState(start_date || getLocalDateString());
  const [editDomain, setEditDomain] = useState(brandDomain);
  const [editCurrency, setEditCurrency] = useState(currency || resolvedCurrency);
  const [editPlanTier, setEditPlanTier] = useState(plan_tier || '');
  const [editRemindEnabled, setEditRemindEnabled] = useState(remind_days_before != null);
  const [editRemindDays, setEditRemindDays] = useState(remind_days_before != null ? String(remind_days_before) : '3');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const safeClose = () => {
    if (isSubmitting) return;
    onClose?.();
  };
  const dialogRef = useModalDialog(true, safeClose);

  const resetEditFields = useCallback(() => {
    setEditLabel(label || '');
    setEditAmount(amount ?? '');
    setEditFrequency(frequency || 'monthly');
    setEditStartDate(start_date || getLocalDateString());
    setEditDomain(brandDomain);
    setEditCurrency(currency || resolvedCurrency);
    setEditPlanTier(plan_tier || '');
    setEditRemindEnabled(remind_days_before != null);
    setEditRemindDays(remind_days_before != null ? String(remind_days_before) : '3');
    setError('');
  }, [label, amount, frequency, start_date, brandDomain, currency, resolvedCurrency, plan_tier, remind_days_before]);

  useEffect(() => {
    if (!isEditing) {
      resetEditFields();
    }
  }, [isEditing, resetEditFields]);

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

  const hasBudget = Number.isFinite(Number(budget)) && Number(budget) > 0;
  const billingAmount = getBillingAmount(subscription);
  const annualBaseAmount = subscription.conversion_missing ? Number(amount || 0) : billingAmount;
  const annualTotal =
    frequency === 'monthly'
      ? annualBaseAmount * 12
      : frequency === 'weekly'
        ? annualBaseAmount * 52
        : annualBaseAmount;
  const billedInOtherCurrency = Boolean(currency) && currency !== resolvedCurrency && !subscription.conversion_missing;
  const nextBillingDate = getNextBillingDate({
    startDate: start_date,
    initialStartDate: subscription.initial_start_date,
    frequency,
    skippedDates: subscription.skipped_dates,
  });
  const budgetShare = hasBudget && !subscription.conversion_missing
    ? getSubscriptionBudgetShare([{ ...subscription, active: true }], budget)
    : null;

  const handleToggleEdit = () => {
    if (isEditing) {
      resetEditFields();
      setIsEditing(false);
    } else {
      resetEditFields();
      setIsEditing(true);
    }
  };

  const handleToggleActive = async () => {
    if (isSubmitting) return;
    setError('');
    setIsSubmitting(true);
    try {
      const result = await onToggle?.(id);
      if (result === false || result?.error) {
        setError(result?.error?.message || 'This subscription wasn’t updated. Try again.');
        return;
      }
      onClose();
    } catch (err) {
      setError(err?.message || 'This subscription wasn’t updated. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async () => {
    if (!onRemove || isSubmitting) return;
    const isConfirmed = await confirm({
      title: 'Remove this subscription?',
      message: `${label}, ${formatCurrency(amount, currency || defaultCurrency || 'NZD')} ${frequency}`,
      description: 'It will stop being tracked. Charges from the last 90 days stay in your spending history.',
      confirmText: 'Remove',
      cancelText: 'Cancel',
      variant: 'danger',
    });

    if (!isConfirmed) return;

    setError('');
    setIsSubmitting(true);
    try {
      const result = await onRemove(id);
      if (result === false || result?.error) {
        setError(result?.error?.message || 'This subscription wasn’t removed. Try again.');
        return;
      }
      onClose();
    } catch (err) {
      setError(err?.message || 'This subscription wasn’t removed. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkipCycle = async () => {
    if (!onUpdate || isSubmitting) return;
    const skipPayload = computeSkipPayload(subscription);
    if (!skipPayload) return;

    setError('');
    setIsSubmitting(true);
    try {
      const result = await onUpdate(id, {
        start_date: skipPayload.start_date,
        initial_start_date: skipPayload.initial_start_date,
        skipped_dates: skipPayload.skipped_dates,
      });
      if (result === false || result?.error) {
        setError(result?.error?.message || 'The charge wasn’t skipped. Try again.');
      }
    } catch (err) {
      setError(err?.message || 'The charge wasn’t skipped. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveUpdate = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedLabel = editLabel.trim();
    if (!trimmedLabel) {
      setError('Enter a name.');
      return;
    }

    const parsedAmount = Number(editAmount);
    const roundedAmount = Math.round(parsedAmount * 100) / 100;
    if (!Number.isFinite(parsedAmount) || roundedAmount <= 0) {
      setError('Enter an amount above zero.');
      return;
    }

    if (!editStartDate) {
      setError('Pick the date of the first charge.');
      return;
    }

    let normalizedRemindDays = null;
    if (editRemindEnabled) {
      const parsedRemind = Number(editRemindDays);
      if (
        editRemindDays === '' ||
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

    const startDateChanged = editStartDate !== start_date;
    const preservedInitial = startDateChanged
      ? editStartDate
      : (subscription.initial_start_date || start_date || editStartDate);
    const preservedSkipped = startDateChanged
      ? []
      : (subscription.skipped_dates || []);

    const updates = {
      label: trimmedLabel,
      amount: roundedAmount,
      currency: editCurrency || resolvedCurrency,
      brand_domain: editDomain.trim() || null,
      plan_tier: editPlanTier.trim() || null,
      frequency: editFrequency,
      start_date: editStartDate,
      initial_start_date: preservedInitial,
      skipped_dates: preservedSkipped,
      remind_days_before: normalizedRemindDays,
    };

    setError('');
    setIsSubmitting(true);
    try {
      const result = await onUpdate?.(id, updates);
      if (result === false || result?.error) {
        setError(result?.error?.message || 'Your changes weren’t saved. Try again.');
        return;
      }
      setIsEditing(false);
      onClose();
    } catch (err) {
      setError(err?.message || 'Your changes weren’t saved. Try again.');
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
          aria-labelledby="subscription-detail-title"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="outline-none relative z-10 w-full max-w-md p-5 sm:p-7 rounded-3xl border border-white/15 bg-slate-900/95 backdrop-blur-2xl shadow-2xl flex flex-col gap-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
        >
          <div className="flex justify-between items-start gap-2">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {service.logoUrl && !logoFailed ? (
                <img
                  src={service.logoUrl}
                  alt={`${service.name} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-12 h-12 sm:w-[52px] sm:h-[52px] shrink-0 rounded-2xl object-cover border border-white/15 bg-slate-900"
                />
              ) : (
                <div
                  className="w-12 h-12 sm:w-[52px] sm:h-[52px] shrink-0 rounded-2xl flex items-center justify-center text-base sm:text-lg font-bold text-slate-950 border border-white/20"
                  style={{ backgroundColor: service.color || 'var(--primary-container)' }}
                >
                  {service.initials || (label || '?').trim().substring(0, 2).toUpperCase() || '?'}
                </div>
              )}
              <div className="min-w-0">
                <h2 id="subscription-detail-title" className="text-lg sm:text-xl font-bold text-slate-100 truncate">{label}</h2>
                <p className="text-sm text-slate-400 mt-0.5 truncate">
                  {plan_tier ? `${plan_tier}, charged ${frequency}` : `Charged ${frequency}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 -mr-1.5 -mt-1">
              <button
                type="button"
                onClick={handleToggleEdit}
                disabled={isSubmitting}
                className="btn-secondary min-h-[44px] text-xs px-3.5 rounded-xl"
              >
                {isEditing ? 'Stop editing' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={safeClose}
                disabled={isSubmitting}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {isEditing ? (
            <form onSubmit={handleSaveUpdate} noValidate className="flex flex-col gap-4">
              <CustomInput
                label="Name"
                value={editLabel}
                onChange={(e) => {
                  setEditLabel(e.target.value);
                  if (error) setError('');
                }}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <CustomNumberInput
                    currency={editCurrency}
                    label="Amount"
                    min={0.01}
                    step="0.01"
                    value={editAmount}
                    onChange={(e) => {
                      setEditAmount(e.target.value);
                      if (error) setError('');
                    }}
                    required
                  />
                </div>
                <CustomSelect
                  label="Currency"
                  options={currencyOptions}
                  value={editCurrency}
                  onChange={setEditCurrency}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CustomInput
                  label="Website (for the logo)"
                  placeholder="netflix.com"
                  value={editDomain}
                  onChange={(e) => setEditDomain(e.target.value)}
                />
                <CustomInput
                  label="Plan"
                  placeholder="Premium"
                  value={editPlanTier}
                  onChange={(e) => setEditPlanTier(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CustomSelect
                  label="Charged"
                  options={frequencyOptions}
                  value={editFrequency}
                  onChange={setEditFrequency}
                />
                <CustomDatePicker
                  label="First charge"
                  value={editStartDate}
                  onChange={(val) => {
                    setEditStartDate(val);
                    if (error) setError('');
                  }}
                  required
                />
              </div>

              <div className="flex flex-col gap-3 p-4 bg-white/[0.04] rounded-2xl">
                <CustomCheckbox
                  label="Remind me before it is charged"
                  checked={editRemindEnabled}
                  onChange={(checked) => {
                    setEditRemindEnabled(checked);
                    if (error) setError('');
                  }}
                />

                {editRemindEnabled && (
                  <>
                  <div className="flex items-center gap-2 pl-1 sm:pl-7 text-xs text-slate-300">
                    <span>Remind me</span>
                    <div className="w-20">
                      <CustomNumberInput
                        prefix=""
                        aria-label="Days before the charge"
                        value={editRemindDays}
                        onChange={(e) => {
                          setEditRemindDays(e.target.value);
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
                  onClick={handleToggleEdit}
                  disabled={isSubmitting}
                  className="flex-1 min-h-[44px] py-3 rounded-xl font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors text-sm cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary flex-1 min-h-[44px] py-3 rounded-xl text-sm"
                >
                  {isSubmitting ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                <div className="min-w-0">
                  <p className="stat-label mb-0.5">Each charge</p>
                  <p className="text-lg sm:text-xl font-semibold text-slate-100 tabular-nums">{formatCurrency(amount, currency || resolvedCurrency)}</p>
                  {billedInOtherCurrency && (
                    <p className="text-xs text-slate-400 mt-0.5">About {formatCurrency(billingAmount, resolvedCurrency)}</p>
                  )}
                  {subscription.conversion_missing && (
                    <p className="text-[11px] text-amber-300 mt-0.5">No exchange rate yet</p>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="stat-label mb-0.5">Next charge</p>
                  <p className="text-lg sm:text-xl font-semibold text-slate-100">{active ? formatNextBilling(nextBillingDate) : 'Paused'}</p>
                </div>
                <div className="min-w-0">
                  <p className="stat-label mb-0.5">A year</p>
                  <p className="text-base sm:text-lg font-medium text-slate-200 tabular-nums">
                    {formatCurrency(annualTotal, subscription.conversion_missing ? (currency || resolvedCurrency) : resolvedCurrency)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="stat-label mb-0.5">Share of your budget</p>
                  <p className="text-base sm:text-lg font-medium text-slate-200 tabular-nums">
                    {budgetShare !== null ? `${budgetShare.toFixed(1)}%` : 'Not known'}
                  </p>
                  {subscription.conversion_missing ? (
                    <p className="text-[11px] text-slate-400 mt-0.5">Needs an exchange rate</p>
                  ) : !hasBudget && (
                    <p className="text-[11px] text-slate-400 mt-0.5">No budget set</p>
                  )}
                </div>
                {brandDomain && (
                  <div className="min-w-0">
                    <p className="stat-label mb-0.5">Website</p>
                    <p className="text-sm font-medium text-slate-200 truncate">{brandDomain}</p>
                  </div>
                )}
                {remind_days_before != null && (
                  <div className="min-w-0">
                    <p className="stat-label mb-0.5">Reminder</p>
                    <p className="text-sm font-medium text-slate-200">
                      {remind_days_before === 0
                        ? 'On the day'
                        : `${remind_days_before} day${remind_days_before === 1 ? '' : 's'} before`}
                    </p>
                  </div>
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

              <div className="flex flex-col gap-3 mt-1">
                {active && (
                  <button
                    type="button"
                    onClick={handleSkipCycle}
                    disabled={isSubmitting}
                    className="btn-secondary w-full min-h-[44px] rounded-xl text-sm"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    Skip {frequency === 'weekly' ? 'next week' : 'the next charge'}
                  </button>
                )}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={handleToggleActive}
                    disabled={isSubmitting}
                    className="btn-secondary flex-1 min-h-[44px] rounded-xl text-sm"
                  >
                    {active ? 'Pause' : 'Start again'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={isSubmitting}
                    className="flex-1 min-h-[44px] py-3 px-2 rounded-xl font-semibold bg-red-500/15 text-red-300 hover:bg-red-500/25 transition-colors text-sm cursor-pointer disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </div>
    </ModalPortal>
  );
}
