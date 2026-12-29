import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, PieChart, Search, Plus, Trash2, X, Save, AlertTriangle } from 'lucide-react';
import { formatCurrency, CATEGORIES, getCategoryColor } from '../utils/finance';
import { CustomNumberInput, CustomSelect } from '../components/ui/forms';
import { useConfirm } from '../context/ConfirmationContext';
import PageHeader from '../components/shell/PageHeader';
import IncomeLogSection from '../components/income/IncomeLogSection';
import FitAmount from '../components/ui/FitAmount';

const CURRENCY_OPTIONS = [
  { label: 'NZD ($)', value: 'NZD' },
  { label: 'USD ($)', value: 'USD' },
  { label: 'EUR (€)', value: 'EUR' },
  { label: 'GBP (£)', value: 'GBP' },
  { label: 'CAD ($)', value: 'CAD' },
  { label: 'AUD ($)', value: 'AUD' },
  { label: 'VND (₫)', value: 'VND' },
];

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const parseNonNegativeNumber = (val) => {
  if (val === '' || val === null || val === undefined) return 0;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
};

// eslint-disable-next-line react-refresh/only-export-components -- pure helper exported for unit testing
export function getHydratedIncomeBaseline(userSettings, defaultCurrency = 'NZD') {
  const rawHours = Math.max(0, Number(userSettings?.part_time_hours ?? 0) || 0);
  const rawRate = Math.max(0, Number(userSettings?.part_time_rate ?? 0) || 0);
  const rawSalary = Math.max(0, Number(userSettings?.salary_allocation ?? 0) || 0);
  const rawFixed = Math.max(0, Number(userSettings?.fixed_budget ?? 0) || 0);
  const rawMonthly = Math.max(0, Number(userSettings?.monthly_budget ?? 0) || 0);

  const isLegacyMonthlyFallback =
    rawFixed + rawSalary + rawHours * rawRate === 0 && rawMonthly > 0;
  const fixed = roundMoney(rawFixed);
  const monthly = roundMoney(rawMonthly);

  return {
    // A budget saved before income sources existed has no breakdown: keep it as the fixed base, or saving would zero it.
    fixedBudget: isLegacyMonthlyFallback ? monthly : fixed,
    salaryAllocation: roundMoney(rawSalary),
    partTimeHours: roundMoney(rawHours),
    partTimeRate: roundMoney(rawRate),
    monthlyBudget: monthly,
    currency: userSettings?.default_currency || defaultCurrency || 'NZD',
    isLegacyMonthlyFallback,
  };
}

// eslint-disable-next-line react-refresh/only-export-components -- pure helper exported for unit testing
export function computeChangedUserSettings({
  userSettings,
  defaultCurrency = 'NZD',
  fixedBudget,
  salaryAllocation,
  partTimeHours,
  partTimeRate,
  currencySetting,
}) {
  const baseline = getHydratedIncomeBaseline(userSettings, defaultCurrency);
  const curFixed = roundMoney(Math.max(0, Number(fixedBudget) || 0));
  const curSalary = roundMoney(Math.max(0, Number(salaryAllocation) || 0));
  const curHours = roundMoney(Math.max(0, Number(partTimeHours) || 0));
  const curRate = roundMoney(Math.max(0, Number(partTimeRate) || 0));
  const activeCurrency = currencySetting || defaultCurrency || 'NZD';
  const computedTotalMonthlyBudget = roundMoney(
    curFixed + curSalary + roundMoney(curHours * curRate)
  );

  const changes = {};
  if (curFixed !== baseline.fixedBudget) changes.fixed_budget = curFixed;
  if (curSalary !== baseline.salaryAllocation) changes.salary_allocation = curSalary;
  if (curHours !== baseline.partTimeHours) changes.part_time_hours = curHours;
  if (curRate !== baseline.partTimeRate) changes.part_time_rate = curRate;
  if (activeCurrency !== baseline.currency) changes.default_currency = activeCurrency;

  if (Object.keys(changes).length > 0 || computedTotalMonthlyBudget !== baseline.monthlyBudget) {
    // Persist the hydrated legacy fixed_budget when another field is edited so monthly_budget
    // stays consistent with fixed_budget + salary_allocation + wages without dirtying initial load.
    if (baseline.isLegacyMonthlyFallback && changes.fixed_budget === undefined) {
      changes.fixed_budget = curFixed;
    }
    changes.monthly_budget = computedTotalMonthlyBudget;
  }

  return changes;
}

// eslint-disable-next-line react-refresh/only-export-components -- pure helper exported for unit testing
export function normalizeCategoryLimits(limits) {
  const cleaned = {};
  Object.entries(limits || {}).forEach(([cat, val]) => {
    const parsed = Number(val);
    if (val !== '' && val !== null && val !== undefined && Number.isFinite(parsed) && parsed > 0) {
      cleaned[cat] = roundMoney(parsed);
    }
  });
  return cleaned;
}

// eslint-disable-next-line react-refresh/only-export-components -- pure helper exported for unit testing
export function haveCategoryLimitsChanged(currentLimits, originalLimits) {
  const cleaned = normalizeCategoryLimits(currentLimits);
  const origCleaned = normalizeCategoryLimits(originalLimits);
  const keysA = Object.keys(cleaned);
  const keysB = Object.keys(origCleaned);
  if (keysA.length !== keysB.length) return true;
  return keysA.some((k) => cleaned[k] !== origCleaned[k]);
}

function toSaveError(errorValue, fallbackMessage) {
  if (errorValue instanceof Error) return errorValue;
  const detail = typeof errorValue === 'string' ? errorValue : errorValue?.message;
  return new Error(detail || fallbackMessage);
}

// eslint-disable-next-line react-refresh/only-export-components -- pure helper exported for unit testing
export async function saveBudgetSettingsAndLimits({
  changedFields,
  hasCategoryChanges,
  cleanedLimits,
  onSaveUserSettings,
  onSaveCategoryLimits,
}) {
  const hasIncomeChanges = Object.keys(changedFields || {}).length > 0;
  let userSettingsSaved = false;

  if (hasIncomeChanges && onSaveUserSettings) {
    const payload = { ...changedFields };
    const result = await onSaveUserSettings(payload);
    if (result === false || result?.error) {
      throw toSaveError(result?.error, 'Budget settings could not be saved.');
    }
    userSettingsSaved = true;
  }

  if (hasCategoryChanges && onSaveCategoryLimits) {
    let limitsResult;
    try {
      limitsResult = await onSaveCategoryLimits(cleanedLimits);
    } catch (err) {
      if (userSettingsSaved) {
        const detail = err?.message || String(err);
        throw new Error(
          `Budget settings were saved, but category limits could not be saved: ${detail}`
        );
      }
      throw err;
    }

    if (limitsResult === false || limitsResult?.error) {
      const limitsErr = toSaveError(limitsResult?.error, 'Category limits could not be saved.');
      if (userSettingsSaved) {
        throw new Error(
          limitsResult?.error
            ? `Budget settings were saved, but category limits could not be saved: ${limitsErr.message}`
            : 'Budget settings were saved, but category limits could not be saved.'
        );
      }
      throw limitsErr;
    }
  }
}

export default function BudgetSettingsPage({
  baseBudget = 0,
  userSettings = null,
  onSaveUserSettings,
  categoryLimits = {},
  onSaveCategoryLimits,
  defaultCurrency = 'NZD',
  loading = false,
  error = '',
  incomeLog = null,
  usualSpending = {},
  usualMonthlySpend = null,
  cashFlow = [],
}) {
  // Until the saved values arrive the form holds zeros, and saving would overwrite the real budget.
  const isSaveBlocked = loading || Boolean(error);
  const confirm = useConfirm();
  const initialBaseline = getHydratedIncomeBaseline(userSettings, defaultCurrency);
  const [saveFailed, setSaveFailed] = useState(false);
  const [fixedBudget, setFixedBudget] = useState(
    userSettings ? initialBaseline.fixedBudget : (baseBudget ?? 0)
  );
  const [salaryAllocation, setSalaryAllocation] = useState(initialBaseline.salaryAllocation);
  const [partTimeHours, setPartTimeHours] = useState(initialBaseline.partTimeHours);
  const [partTimeRate, setPartTimeRate] = useState(initialBaseline.partTimeRate);
  const [currencySetting, setCurrencySetting] = useState(initialBaseline.currency);
  const [limitsState, setLimitsState] = useState(() => categoryLimits || {});
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const searchContainerRef = useRef(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Keyed on the values, not the object: a background refresh on app resume must not wipe unsaved edits.
  useEffect(() => {
    if (userSettings) {
      const baseline = getHydratedIncomeBaseline(userSettings, defaultCurrency);
      setFixedBudget(baseline.fixedBudget);
      setSalaryAllocation(baseline.salaryAllocation);
      setPartTimeHours(baseline.partTimeHours);
      setPartTimeRate(baseline.partTimeRate);
      setCurrencySetting(baseline.currency);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the values so a refresh does not wipe unsaved edits
  }, [
    userSettings?.fixed_budget,
    userSettings?.salary_allocation,
    userSettings?.part_time_hours,
    userSettings?.part_time_rate,
    userSettings?.monthly_budget,
    userSettings?.default_currency,
    defaultCurrency,
  ]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const categoryLimitsKey = categoryLimits
    ? JSON.stringify(
        Object.keys(categoryLimits)
          .sort()
          .reduce((acc, k) => {
            acc[k] = categoryLimits[k];
            return acc;
          }, {})
      )
    : '';
  useEffect(() => {
    if (categoryLimits) {
      setLimitsState(categoryLimits);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the values so a refresh does not wipe unsaved edits
  }, [categoryLimitsKey]);

  const activeCurrency = currencySetting || defaultCurrency || 'NZD';
  const safeFixed = roundMoney(Math.max(0, Number(fixedBudget) || 0));
  const safeSalary = roundMoney(Math.max(0, Number(salaryAllocation) || 0));
  const safeHours = roundMoney(Math.max(0, Number(partTimeHours) || 0));
  const safeRate = roundMoney(Math.max(0, Number(partTimeRate) || 0));
  const calculatedPartTimeWages = roundMoney(safeHours * safeRate);
  const computedTotalMonthlyBudget = roundMoney(safeFixed + safeSalary + calculatedPartTimeWages);

  // Categories currently active in limits state (with value !== '')
  const activeCategories = useMemo(() => {
    return Object.keys(limitsState).filter((cat) => limitsState[cat] !== undefined && limitsState[cat] !== null);
  }, [limitsState]);

  // Categories not yet added
  const availableCategories = useMemo(() => {
    return CATEGORIES.filter((cat) => !activeCategories.includes(cat));
  }, [activeCategories]);

  // Filtered available categories matching search query
  const filteredSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return availableCategories;
    return availableCategories.filter((cat) =>
      cat.toLowerCase().includes(searchQuery.toLowerCase().trim())
    );
  }, [availableCategories, searchQuery]);

  const handleAddCategory = (catName) => {
    setLimitsState((prev) => ({
      ...prev,
      [catName]: prev[catName] ?? '',
    }));
    setSearchQuery('');
    setIsSearchOpen(false);
  };

  const handleRemoveCategory = async (catName) => {
    const isConfirmed = await confirm({
      title: 'Remove this limit?',
      message: `${catName} will no longer have a monthly limit.`,
      description: 'You can set it again at any time.',
      confirmText: 'Remove limit',
      cancelText: 'Cancel',
      variant: 'warning',
    });

    if (isConfirmed) {
      setLimitsState((prev) => {
        const next = { ...prev };
        delete next[catName];
        return next;
      });
    }
  };

  const handleCategoryLimitChange = (catName, val) => {
    if (val === '') {
      setLimitsState((prev) => ({ ...prev, [catName]: '' }));
      return;
    }
    const parsed = Number(val);
    if (Number.isNaN(parsed)) return;
    setLimitsState((prev) => ({
      ...prev,
      [catName]: parsed < 0 ? '0' : val,
    }));
  };

  const getChangedUserSettings = () =>
    computeChangedUserSettings({
      userSettings,
      defaultCurrency,
      fixedBudget,
      salaryAllocation,
      partTimeHours,
      partTimeRate,
      currencySetting,
    });

  const hasUnsavedChanges = useMemo(() => {
    if (
      Object.keys(
        computeChangedUserSettings({
          userSettings,
          defaultCurrency,
          fixedBudget,
          salaryAllocation,
          partTimeHours,
          partTimeRate,
          currencySetting,
        })
      ).length > 0
    ) {
      return true;
    }
    return haveCategoryLimitsChanged(limitsState, categoryLimits);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tracks current form & category limits state
  }, [fixedBudget, salaryAllocation, partTimeHours, partTimeRate, currencySetting, limitsState, userSettings, categoryLimitsKey, defaultCurrency]);

  const showToast = (message, failed = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setSaveFailed(failed);
    setSaveMessage(message);
    setSaveSuccess(true);
    if (!failed) {
      toastTimerRef.current = setTimeout(() => setSaveSuccess(false), 3500);
    }
  };

  const handleSaveAll = async (e) => {
    if (e) e.preventDefault();
    if (isSaving || isSaveBlocked) return;

    const validFixed = parseNonNegativeNumber(fixedBudget);
    const validSalary = parseNonNegativeNumber(salaryAllocation);
    const validHours = parseNonNegativeNumber(partTimeHours);
    const validRate = parseNonNegativeNumber(partTimeRate);
    if (validFixed === null || validSalary === null || validHours === null || validRate === null) {
      showToast('Income amounts and part-time hours must be 0 or greater.', true);
      return;
    }
    if (validHours > 744) {
      showToast('Part-time hours per month cannot exceed 744.', true);
      return;
    }

    const invalidLimitEntry = Object.entries(limitsState).find(([, val]) => {
      if (val === '' || val === null || val === undefined) return false;
      return parseNonNegativeNumber(val) === null;
    });
    if (invalidLimitEntry) {
      showToast(`Category limit for "${invalidLimitEntry[0]}" must be 0 or greater.`, true);
      return;
    }

    setIsSaving(true);
    try {
      const changedFields = getChangedUserSettings();
      const cleanedLimits = normalizeCategoryLimits(limitsState);
      const hasCategoryChanges = haveCategoryLimitsChanged(cleanedLimits, categoryLimits);

      await saveBudgetSettingsAndLimits({
        changedFields,
        hasCategoryChanges,
        cleanedLimits,
        onSaveUserSettings,
        onSaveCategoryLimits,
      });

      setLimitsState(cleanedLimits);
      showToast('Settings saved.', false);
    } catch (err) {
      showToast('Your settings weren’t saved: ' + (err?.message || String(err)), true);
    } finally {
      setIsSaving(false);
    }
  };

  const totalCategoryLimits = roundMoney(
    activeCategories.reduce((sum, cat) => {
      const val = Number(limitsState[cat]);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0)
  );
  const hasBudget = computedTotalMonthlyBudget > 0;
  const rawAllocationPercent = hasBudget
    ? (totalCategoryLimits / computedTotalMonthlyBudget) * 100
    : totalCategoryLimits > 0
      ? 101
      : 0;
  const allocationPercent = Math.round(rawAllocationPercent);
  const unallocatedAmount = roundMoney(computedTotalMonthlyBudget - totalCategoryLimits);
  const remainingPercent = hasBudget ? Math.max(0, 100 - allocationPercent) : 0;
  const allocationBarWidth = hasBudget
    ? Math.min(Math.max(rawAllocationPercent, 0), 100)
    : totalCategoryLimits > 0
      ? 100
      : 0;
  const isOverAllocated = unallocatedAmount < 0;
  // Past spending is in the saved currency, so it says nothing about a newly picked one.
  const isSavedCurrency = activeCurrency === (defaultCurrency || 'NZD');
  const usualOf = (cat) => (isSavedCurrency ? Number(usualSpending[cat]) || 0 : 0);
  const usualTotal = isSavedCurrency ? usualMonthlySpend?.average || 0 : 0;
  const usualGap = roundMoney(computedTotalMonthlyBudget - usualTotal);
  const usualLimitOf = (cat) => String(Math.ceil(usualOf(cat)));
  const emptyWithUsual = activeCategories.filter((cat) => !(Number(limitsState[cat]) > 0) && usualOf(cat) > 0);
  const incomeSources = [
    { label: 'Fixed amount', amount: safeFixed, color: 'var(--primary)' },
    { label: 'Salary', amount: safeSalary, color: '#7a92c3' },
    {
      label: 'Part-time work',
      amount: calculatedPartTimeWages,
      color: 'var(--secondary-container)',
      note: `${safeHours} hours at ${formatCurrency(safeRate, activeCurrency)}`,
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-8 pb-8 sm:pb-16">
      <PageHeader
        title="Budget settings"
        description="Your income, your currency and a limit for each category."
      />

      {isSaveBlocked && (
        <p
          role={error ? 'alert' : 'status'}
          className="rounded-2xl border border-amber-500/30 bg-amber-500/15 p-3.5 text-xs sm:text-sm text-amber-200"
        >
          {error
            ? `Your saved settings could not be loaded (${error}). Saving is disabled; reload the page to try again.`
            : 'Loading your saved settings…'}
        </p>
      )}

      <section className="glass-card p-4 sm:p-7" aria-label="Your monthly budget">
        <p className="stat-label">Your monthly budget</p>
        <p className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)] break-words">
          <FitAmount>{formatCurrency(computedTotalMonthlyBudget, activeCurrency)}</FitAmount>
        </p>
        <p className="mt-2 text-sm text-[var(--on-surface-variant)]">Adds up as you type below. Save to start using it.</p>
        {hasBudget && usualTotal > 0 && (
          <p className="mt-1 text-sm text-[var(--on-surface-variant)]">
            You usually spend {formatCurrency(usualTotal, activeCurrency)} a month,{' '}
            <span className={`font-semibold ${usualGap >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
              {formatCurrency(Math.abs(usualGap), activeCurrency)} {usualGap >= 0 ? 'less' : 'more'}
            </span>{' '}
            than this.
          </p>
        )}

        {hasBudget && (
          <div className="mt-5 flex gap-0.5 h-2.5 rounded-full overflow-hidden" aria-hidden="true">
            {incomeSources
              .filter((source) => source.amount > 0)
              .map((source) => (
                <div key={source.label} className="h-full" style={{ flexGrow: source.amount, flexBasis: 0, backgroundColor: source.color }} />
              ))}
          </div>
        )}
        <ul className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-3">
          {incomeSources.map((source) => (
            <li key={source.label} className="flex items-start gap-2 text-sm">
              <span className="w-2.5 h-2.5 mt-1.5 rounded-[3px] shrink-0" style={{ backgroundColor: source.color }} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[var(--on-surface-variant)]">{source.label}</span>
                {source.note && <span className="block text-xs text-[var(--outline)]">{source.note}</span>}
              </span>
              <span className="ml-auto font-semibold tabular-nums text-[var(--on-surface)]">{formatCurrency(source.amount, activeCurrency)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Card 1: Income Stream & Currency Inputs Form */}
      <form onSubmit={handleSaveAll} noValidate className="glass-card p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="card-title">Income and currency</h3>
          <p className="card-eyebrow mt-0.5">What your budget is made of each month</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
          <CustomNumberInput
            currency={activeCurrency}
            label={`Fixed amount (${activeCurrency})`}
            min={0}
            step="0.01"
            value={fixedBudget}
            onChange={(e) => setFixedBudget(e.target.value)}
            placeholder="0.00"
          />

          <CustomNumberInput
            currency={activeCurrency}
            label={`Salary you budget with (${activeCurrency})`}
            min={0}
            step="0.01"
            value={salaryAllocation}
            onChange={(e) => setSalaryAllocation(e.target.value)}
            placeholder="0.00"
          />

          <CustomNumberInput
            label="Part-time hours a month"
            prefix=""
            min={0}
            max={744}
            step={0.5}
            value={partTimeHours}
            onChange={(e) => setPartTimeHours(e.target.value)}
            placeholder="0"
          />

          <CustomNumberInput
            currency={activeCurrency}
            label={`Part-time pay an hour (${activeCurrency})`}
            min={0}
            step="0.01"
            value={partTimeRate}
            onChange={(e) => setPartTimeRate(e.target.value)}
            placeholder="0.00"
          />
        </div>

        <div className="pt-1 sm:max-w-xs">
          <CustomSelect
            label="Currency"
            options={CURRENCY_OPTIONS}
            value={activeCurrency}
            onChange={setCurrencySetting}
          />
          <p className="text-[11px] text-slate-400 mt-1.5">
            Amounts in other currencies are converted to this one.
          </p>
        </div>
      </form>

      {incomeLog && (
        <IncomeLogSection
          entries={incomeLog.rows}
          expected={baseBudget}
          onAdd={incomeLog.add}
          onRemove={incomeLog.remove}
          error={incomeLog.error}
          defaultCurrency={defaultCurrency}
          cashFlow={cashFlow}
        />
      )}

      {/* Card 2: Category Budget Limits Planner */}
      <section className="glass-card p-4 sm:p-6 space-y-4 sm:space-y-5" aria-label="Limits by category">
        <div>
          <h3 className="card-title">Limits by category</h3>
          <p className="card-eyebrow mt-0.5">Optional. A limit warns you before a category runs over</p>
        </div>

        <div>
          <div className="flex items-baseline justify-between flex-wrap gap-x-4 gap-y-1 text-sm">
            <span className="text-[var(--on-surface-variant)]">
              <strong className="font-semibold tabular-nums text-[var(--on-surface)]">{formatCurrency(totalCategoryLimits, activeCurrency)}</strong> of{' '}
              {formatCurrency(computedTotalMonthlyBudget, activeCurrency)} has a limit
            </span>
            <span className={isOverAllocated ? 'text-rose-300 font-semibold' : 'text-[var(--on-surface-variant)]'}>
              {!hasBudget && totalCategoryLimits === 0
                ? 'Set your income above first'
                : isOverAllocated
                  ? `${formatCurrency(Math.abs(unallocatedAmount), activeCurrency)} more than your budget`
                  : `${formatCurrency(unallocatedAmount, activeCurrency)} (${remainingPercent}%) without one`}
            </span>
          </div>
          <div className="mt-2.5 h-3 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
            <div className="h-full flex gap-0.5" style={{ width: `${allocationBarWidth}%` }}>
              {activeCategories
                .filter((cat) => Number(limitsState[cat]) > 0)
                .map((cat) => (
                  <div
                    key={cat}
                    className="h-full"
                    title={`${cat}: ${formatCurrency(Number(limitsState[cat]), activeCurrency)}`}
                    style={{ flexGrow: Number(limitsState[cat]), flexBasis: 0, backgroundColor: getCategoryColor(cat) }}
                  />
                ))}
            </div>
          </div>
        </div>

        {/* Search & Add Category Input */}
        <div className="relative" ref={searchContainerRef}>
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              aria-label="Search category to add limit"
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setIsSearchOpen(false);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              placeholder="Find a category to limit"
              className="w-full min-h-[44px] pl-9 pr-11 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-slate-400 text-base sm:text-sm focus:outline-none focus:border-purple-400/50 transition-colors"
            />
            {(searchQuery || isSearchOpen) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
                aria-label="Close category search"
                className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                title="Close category search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Dropdown Suggestions */}
          {isSearchOpen && (
            <div className="absolute top-full left-0 right-0 mt-2 p-2 rounded-2xl bg-slate-900/95 border border-white/15 backdrop-blur-xl shadow-2xl z-30 max-h-56 overflow-y-auto custom-scrollbar space-y-1 overscroll-contain">
              <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold text-slate-400 ">
                <span>Categories</span>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  className="text-slate-300 hover:text-white text-[11px] normal-case underline py-1 px-2 cursor-pointer"
                >
                  Close
                </button>
              </div>
              {filteredSuggestions.length > 0 ? (
                filteredSuggestions.map((cat) => {
                  const catColor = getCategoryColor(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleAddCategory(cat)}
                      className="w-full min-h-[44px] flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-white/10 text-left transition-colors group cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: catColor }} />
                        <span className="text-xs sm:text-sm font-semibold text-white truncate">{cat}</span>
                      </div>
                      <span className="text-xs font-semibold text-teal-400 flex items-center gap-1 opacity-90 group-hover:opacity-100 shrink-0">
                        <Plus size={13} /> Add limit
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="px-2.5 py-3 text-xs text-slate-400 text-center">
                  {availableCategories.length === 0
                    ? 'Every category already has a row.'
                    : 'No category matches that.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Quick-Add Chips for Unconfigured Categories */}
        {availableCategories.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-400  block">
              Add a limit for
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {availableCategories.slice(0, 10).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleAddCategory(cat)}
                  className="min-h-[44px] sm:min-h-[32px] px-3 py-1.5 sm:py-1 rounded-xl sm:rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={11} className="text-purple-400" />
                  <span>{cat}</span>
                  {usualOf(cat) > 0 && <span className="text-[var(--outline)]">usually {formatCurrency(usualOf(cat), activeCurrency)}</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {emptyWithUsual.length > 0 && (
          <button
            type="button"
            onClick={() => setLimitsState((prev) => ({ ...prev, ...Object.fromEntries(emptyWithUsual.map((cat) => [cat, usualLimitOf(cat)])) }))}
            className="btn-secondary min-h-[44px] sm:min-h-[36px] px-4 rounded-xl text-xs"
          >
            Fill the empty limits with what you usually spend
          </button>
        )}

        {/* High-Density Category Limit Rows */}
        {activeCategories.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {activeCategories.map((cat) => {
              const catColor = getCategoryColor(cat);
              const rawLimit = Number(limitsState[cat]);
              const limitVal = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 0;
              const usual = usualOf(cat);
              const belowUsual = limitVal > 0 && usual > limitVal;
              const percentOfTotal = hasBudget ? Math.round((limitVal / computedTotalMonthlyBudget) * 100) : null;

              return (
                <div
                  key={cat}
                  className="p-3 sm:p-3.5 rounded-2xl bg-white/[0.03] space-y-2"
                >
                  {/* Category Header Row with Share badge & Delete */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 min-w-0">
                      <div className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: catColor }} />
                      <span className="text-xs sm:text-sm font-bold text-white break-words">{cat}</span>
                      {percentOfTotal !== null && (
                        <span className="text-xs text-[var(--outline)] shrink-0">{percentOfTotal}% of budget</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(cat)}
                      className="min-w-[44px] min-h-[44px] -mr-2 -my-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                      title={`Remove limit for ${cat}`}
                      aria-label={`Remove limit for ${cat}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {/* Inline Limit Input */}
                  <div>
                    <CustomNumberInput
                      currency={activeCurrency}
                      label={`Monthly limit (${activeCurrency})`}
                      min={0}
                      step="0.01"
                      value={limitsState[cat] ?? ''}
                      onChange={(e) => handleCategoryLimitChange(cat, e.target.value)}
                      placeholder="Enter limit"
                    />
                    {usual > 0 && (
                      <p className={`mt-1.5 text-xs ${belowUsual ? 'text-amber-300' : 'text-[var(--on-surface-variant)]'}`}>
                        {belowUsual
                          ? `You usually spend ${formatCurrency(usual, activeCurrency)}, ${formatCurrency(usual - limitVal, activeCurrency)} more than this`
                          : `You usually spend ${formatCurrency(usual, activeCurrency)} a month`}
                        {String(limitsState[cat] ?? '') !== usualLimitOf(cat) && (
                          <button
                            type="button"
                            onClick={() => handleCategoryLimitChange(cat, usualLimitOf(cat))}
                            aria-label={`Set the ${cat} limit to ${formatCurrency(Number(usualLimitOf(cat)), activeCurrency)}`}
                            className="ml-2 min-h-[44px] sm:min-h-[28px] px-1 font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            Use {formatCurrency(Number(usualLimitOf(cat)), activeCurrency)}
                          </button>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-dashed border-white/10 text-center space-y-2">
            <PieChart size={24} className="mx-auto text-slate-500" />
            <p className="text-xs sm:text-sm font-semibold text-slate-300">No category limits set yet</p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Pick a category above to set the first one.
            </p>
          </div>
        )}
      </section>

      {/* Follows the page, clear of the phone tab bar, so saving and its result are always in view */}
      <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-6 z-20 space-y-2 empty:hidden">
        <AnimatePresence>
          {saveSuccess && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              role={saveFailed ? 'alert' : 'status'}
              className={`flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border shadow-xl ${saveFailed ? 'bg-[color-mix(in_srgb,var(--error)_16%,var(--surface-container-highest))] text-rose-300 border-rose-500/30' : 'bg-[color-mix(in_srgb,var(--secondary-container)_18%,var(--surface-container-highest))] text-teal-300 border-teal-500/30'}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {saveFailed ? (
                  <AlertTriangle size={20} className="shrink-0 text-rose-400" />
                ) : (
                  <CheckCircle2 size={20} className="shrink-0 text-teal-400" />
                )}
                <span className="text-xs sm:text-sm font-semibold">{saveMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSaveSuccess(false)}
                aria-label="Dismiss notification"
                className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        {hasUnsavedChanges && !loading && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[var(--surface-container-highest)] p-2.5 pl-4 shadow-2xl">
            <span className="text-sm font-semibold text-[var(--on-surface)]">You have unsaved changes</span>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving || isSaveBlocked}
              className="btn-primary min-h-[44px] px-5 rounded-xl text-sm shrink-0"
            >
              <Save size={16} />
              <span>{isSaving ? 'Saving…' : 'Save changes'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
