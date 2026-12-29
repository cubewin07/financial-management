import {
  addDays,
  endOfMonth,
  format,
  isAfter,
  isBefore,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
  differenceInCalendarDays,
  isValid,
} from 'date-fns';
import { normalizeMerchant } from './merchantMemory.js';

function toFiniteAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function parseExpenseDate(dateValue) {
  if (!dateValue) return null;
  if (dateValue instanceof Date) {
    return isValid(dateValue) ? startOfDay(dateValue) : null;
  }
  if (typeof dateValue !== 'string') return null;
  const trimmed = dateValue.trim();
  if (!trimmed) return null;
  const isoDay = /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
  const parsed = parseISO(isoDay);
  return isValid(parsed) ? startOfDay(parsed) : null;
}

export function getLocalDateString(d = new Date()) {
  if (!d) return format(new Date(), 'yyyy-MM-dd');
  if (typeof d === 'string') {
    const parsed = parseISO(d);
    return isValid(parsed) ? format(parsed, 'yyyy-MM-dd') : d;
  }
  return isValid(d) ? format(d, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
}

export const CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Entertainment',
  'Shopping',
  'Bills',
  'Health',
  'Education',
  'Other',
];

// One hue per category, so a category keeps its colour on every page. The eight hues were checked as a
// set on the card surface (#1a211e): any two stay apart for readers with colour-blindness and each has
// at least 3:1 contrast. Change them together, not one at a time.
const CATEGORY_COLORS = {
  food: '#21876a',
  groceries: '#83ac6a',
  transport: '#387ff4',
  entertainment: '#985dc2',
  shopping: '#ee790a',
  bills: '#9c6d2a',
  health: '#df4b88',
  education: '#1fafd1',
  other: '#8b9991',
};

export const CATEGORY_COLOR_PALETTE = Object.values(CATEGORY_COLORS).slice(0, 8);

export function roundCurrency(value) {
  const num = toFiniteAmount(value);
  const sign = num < 0 ? -1 : 1;
  const rounded = (sign * Math.round(Math.abs(num) * 100 + 1e-9)) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function hashCode(value = '') {
  return [...String(value).trim().toLowerCase()].reduce(
    (hash, character, index) => hash + character.charCodeAt(0) * (index + 1),
    0,
  );
}

export function getCategoryColor(categoryName) {
  const normalizedName = String(categoryName || '').trim().toLowerCase();

  if (CATEGORY_COLORS[normalizedName]) {
    return CATEGORY_COLORS[normalizedName];
  }

  const index = hashCode(normalizedName) % CATEGORY_COLOR_PALETTE.length;
  return CATEGORY_COLOR_PALETTE[index];
}

export function getCategoryBadgeStyle(categoryName) {
  const color = getCategoryColor(categoryName);

  return {
    backgroundColor: `${color}26`,
    borderColor: `${color}66`,
    // The tint carries the category; the words stay in a text colour so they are readable on any hue.
    color: 'var(--on-surface)',
  };
}

/** Uses the currency's own decimals: cents for dollars, none for đồng. */
export function formatCurrency(value, currency = 'NZD', locale = 'en-NZ') {
  const numericValue = toFiniteAmount(value);

  try {
    return new Intl.NumberFormat(locale || 'en-NZ', {
      style: 'currency',
      currency: currency || 'NZD',
    }).format(numericValue);
  } catch {
    return `NZ$${numericValue.toFixed(2)}`;
  }
}

/** Short amount for tight spaces, such as 7-column mobile charts ($950, $1.2K). */
export function formatCompactCurrency(value, currency = 'NZD', locale = 'en-NZ') {
  const amount = toFiniteAmount(value);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency || 'NZD',
      notation: 'compact',
      maximumFractionDigits: Math.abs(amount) >= 1000 ? 1 : 0,
    }).format(amount);
  } catch {
    return formatCurrency(amount, currency, locale);
  }
}

export function getCurrencySymbol(currency = 'NZD', locale = 'en-NZ') {
  try {
    const parts = new Intl.NumberFormat(locale || 'en-NZ', {
      style: 'currency',
      currency: currency || 'NZD',
    }).formatToParts(0);
    const symbolPart = parts.find((p) => p.type === 'currency');
    return symbolPart ? symbolPart.value : '$';
  } catch {
    return '$';
  }
}

/**
 * Formats raw byte counts into dynamic, exact MB representations (e.g., '0.24 MB', '1.5 MB', '0 MB').
 */
export function formatStorageMb(bytes) {
  if (!bytes || bytes <= 0 || isNaN(bytes)) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.01) return '< 0.01 MB';
  if (mb < 0.1) return `${mb.toFixed(2)} MB`;
  if (mb < 10) {
    const fixed2 = mb.toFixed(2);
    if (fixed2.endsWith('.00')) return `${mb.toFixed(0)} MB`;
    if (fixed2.endsWith('0')) return `${mb.toFixed(1)} MB`;
    return `${fixed2} MB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export function createExpense(input, userId = 'local-owner') {
  const expenseId =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `expense-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  return {
    id: expenseId,
    user_id: userId,
    amount: roundCurrency(input.amount),
    category: input.category,
    date: input.date,
    note: input.note?.trim() || '',
    created_at: new Date().toISOString(),
  };
}

export function sortExpenses(expenses = []) {
  return [...(expenses || [])].sort((left, right) => {
    const rightDate = parseExpenseDate(right?.date);
    const leftDate = parseExpenseDate(left?.date);
    const rightTime = rightDate ? rightDate.getTime() : 0;
    const leftTime = leftDate ? leftDate.getTime() : 0;

    if (rightTime === leftTime) {
      const rightCreated = new Date(right?.created_at || 0).getTime();
      const leftCreated = new Date(left?.created_at || 0).getTime();
      return (Number.isFinite(rightCreated) ? rightCreated : 0) - (Number.isFinite(leftCreated) ? leftCreated : 0);
    }

    return rightTime - leftTime;
  });
}

export function getCurrentMonthExpenses(expenses = []) {
  const now = new Date();

  return sortExpenses(
    (expenses || []).filter((expense) => {
      const parsed = parseExpenseDate(expense?.date);
      return parsed !== null && isSameMonth(parsed, now);
    }),
  );
}

export const PERIOD_OPTIONS = [
  { value: 'current-month', label: 'This month' },
  { value: 'last-90-days', label: 'Last 90 days' },
  { value: 'this-year', label: 'This year' },
  { value: 'all-time', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
];

// Reviewer report has no date picker, so the custom range option is not offered.
export const REVIEWER_PERIOD_OPTIONS = PERIOD_OPTIONS.filter((option) => option.value !== 'custom');

// Builds CustomSelect `options` ("All Categories" + each unique category present in the expenses).
export function getCategoryFilterOptions(expenses = []) {
  const categories = Array.from(new Set(expenses.map((e) => e.category).filter(Boolean)));
  return [
    { value: 'all', label: 'All Categories' },
    ...categories.map((category) => ({ value: category, label: category })),
  ];
}

// Virtual rows generated from subscriptions have no row in `expenses`, so they cannot hold comments.
export function isRecurringExpense(expense) {
  return Boolean(expense?.subscription_id) || String(expense?.id ?? '').startsWith('sub-exp-');
}

// Each goal counts only up to its own target, so over-funding one cannot hide another goal's shortfall.
export function getGoalsTotals(goals = []) {
  let saved = 0;
  let target = 0;
  let cappedSaved = 0;

  for (const goal of goals || []) {
    // base_* are the budget-currency values (see withConvertedGoalAmounts).
    const goalSaved = Math.max(0, Number(goal?.base_current_amount ?? goal?.current_amount) || 0);
    const goalTarget = Math.max(0, Number(goal?.base_target_amount ?? goal?.target_amount) || 0);
    saved += goalSaved;
    target += goalTarget;
    cappedSaved += Math.min(goalSaved, goalTarget);
  }

  return {
    saved: roundCurrency(saved),
    target: roundCurrency(target),
    remaining: roundCurrency(target - cappedSaved),
    percent: target > 0 ? Math.round((cappedSaved / target) * 100) : 0,
  };
}

export function getFinanceSummary(expenses = [], budget = 0) {
  const list = Array.isArray(expenses) ? expenses : [];
  const budgetNum = toFiniteAmount(budget);
  const totalSpent = roundCurrency(
    list.reduce((sum, expense) => sum + toFiniteAmount(expense?.amount), 0),
  );
  const remaining = roundCurrency(budgetNum - totalSpent);
  const percentSpent = budgetNum <= 0 ? 0 : Math.max((totalSpent / budgetNum) * 100, 0);

  return {
    totalSpent,
    remaining,
    percentSpent,
    transactionCount: list.length,
  };
}

/**
 * Normalizes open-ended (start-only / end-only) and inverted custom date ranges
 * so filtering, budget scaling, daily trend, and burn rate agree on the exact span.
 */
export function normalizeCustomRange(customRange, expenses = [], now = new Date()) {
  const refNow = startOfDay(now instanceof Date && isValid(now) ? now : new Date());
  const rawStart = customRange?.start ? parseExpenseDate(customRange.start) : null;
  const rawEnd = customRange?.end ? parseExpenseDate(customRange.end) : null;

  if (!rawStart && !rawEnd) return null;

  let start;
  let end;
  if (rawStart && rawEnd) {
    if (isAfter(rawStart, rawEnd)) {
      start = rawEnd;
      end = rawStart;
    } else {
      start = rawStart;
      end = rawEnd;
    }
  } else if (rawStart) {
    if (isAfter(rawStart, refNow)) {
      start = refNow;
      end = rawStart;
    } else {
      start = rawStart;
      end = refNow;
    }
  } else {
    let earliest = null;
    for (const exp of expenses || []) {
      const parsed = parseExpenseDate(exp?.date);
      if (parsed && !isAfter(parsed, rawEnd) && (!earliest || isBefore(parsed, earliest))) {
        earliest = parsed;
      }
    }
    start = earliest || rawEnd;
    end = rawEnd;
  }

  const diffDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
  // Whole calendar months count exactly; anything else is measured in 30-day months.
  const isWholeMonths = start.getDate() === 1 && addDays(end, 1).getDate() === 1;
  const wholeMonths = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
  return {
    start,
    end,
    diffDays,
    months: isWholeMonths ? wholeMonths : Math.max(1, diffDays / 30),
  };
}

/**
 * Computes the total budget scaled across the selected period while using
 * `effectiveBudget` (which includes carry-over top-ups) only for the current month.
 */
export function computePeriodBudget({
  period = 'current-month',
  monthlyBudget = 0,
  effectiveBudget = null,
  customRange = null,
  monthsCount = 1,
  expenses = [],
  now = new Date(),
} = {}) {
  const baseMonthly = toFiniteAmount(monthlyBudget);
  const activeMonthly =
    effectiveBudget !== null && effectiveBudget !== undefined
      ? toFiniteAmount(effectiveBudget)
      : baseMonthly;
  const refNow = now instanceof Date && isValid(now) ? now : new Date();

  if (period === 'current-month') {
    return roundCurrency(activeMonthly);
  }
  if (period === 'last-90-days') {
    return roundCurrency(baseMonthly * 3);
  }
  if (period === 'this-year') {
    return roundCurrency(baseMonthly * (refNow.getMonth() + 1));
  }
  if (period === 'custom') {
    const normalized = normalizeCustomRange(customRange, expenses, refNow);
    if (normalized) {
      return roundCurrency(baseMonthly * normalized.months);
    }
    return roundCurrency(baseMonthly);
  }

  const safeMonths = Number.isFinite(Number(monthsCount)) ? Math.max(1, Number(monthsCount)) : 1;
  return roundCurrency(baseMonthly * safeMonths);
}

export function getCategoryBreakdown(expenses = []) {
  return Object.entries(
    (expenses || []).reduce((groups, expense) => {
      const cat = expense?.category || 'Other';
      groups[cat] = roundCurrency(
        toFiniteAmount(groups[cat]) + toFiniteAmount(expense?.amount),
      );
      return groups;
    }, {}),
  )
    .map(([name, value]) => ({
      name,
      value,
      color: getCategoryColor(name),
    }))
    .sort((left, right) => right.value - left.value);
}

export function getChartCategoryBreakdown(expenses) {
  return getCategoryBreakdown(expenses).map((item) => ({
    ...item,
    color: getCategoryColor(item.name),
  }));
}

export function getDailyTrend(expenses = [], period = 'current-month', customRange = null, allExpenses = [], nowInput = new Date()) {
  const now = nowInput instanceof Date && isValid(nowInput) ? nowInput : new Date();
  const todayStart = startOfDay(now);
  let startDate, endDate;

  if (period === 'current-month') {
    startDate = startOfMonth(todayStart);
    endDate = todayStart;
  } else if (period === 'last-90-days') {
    startDate = subDays(todayStart, 89);
    endDate = todayStart;
  } else if (period === 'this-year') {
    startDate = new Date(todayStart.getFullYear(), 0, 1);
    endDate = todayStart;
  } else if (period === 'custom') {
    const pool = allExpenses && allExpenses.length > 0 ? allExpenses : (expenses || []);
    const normalized = normalizeCustomRange(customRange, pool, now);
    if (normalized) {
      startDate = normalized.start;
      endDate = normalized.end;
    } else {
      const meta = getDateRangeMeta(expenses);
      startDate = (meta.startDate && parseExpenseDate(meta.startDate)) || startOfMonth(todayStart);
      endDate = (meta.endDate && parseExpenseDate(meta.endDate)) || todayStart;
    }
  } else {
    const meta = getDateRangeMeta(expenses);
    startDate = (meta.startDate && parseExpenseDate(meta.startDate)) || startOfMonth(todayStart);
    endDate = (meta.endDate && parseExpenseDate(meta.endDate)) || todayStart;
  }

  // Create lookup for expenses by isoDate
  const spendingByDay = (expenses || []).reduce((groups, expense) => {
    const parsed = parseExpenseDate(expense?.date);
    if (!parsed) return groups;
    const key = format(parsed, 'yyyy-MM-dd');
    groups[key] = roundCurrency(toFiniteAmount(groups[key]) + toFiniteAmount(expense?.amount));
    return groups;
  }, {});

  // Generate zero-filled date series
  const actualTrend = [];
  let curr = startOfDay(startDate);
  const end = startOfDay(endDate);
  while (curr <= end) {
    const isoDate = format(curr, 'yyyy-MM-dd');
    const displayDate = format(curr, 'MMM d');
    actualTrend.push({
      date: displayDate,
      isoDate,
      total: spendingByDay[isoDate] || 0,
    });
    curr = addDays(curr, 1);
  }

  // Compute ghost trend (the whole of last month, day by day)
  let previousMonthTrend = [];
  if (period === 'current-month') {
    const prevMonthDate = subDays(startOfMonth(now), 1);
    const prevMonthStart = startOfMonth(prevMonthDate);
    const prevMonthPrefix = format(prevMonthStart, 'yyyy-MM');
    const daysInPrevMonth = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 0).getDate();
    const daysInCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    const pool = (allExpenses && allExpenses.length > 0) ? allExpenses : (expenses || []);
    const prevSpendingByDay = pool.reduce((acc, exp) => {
      const parsed = parseExpenseDate(exp?.date);
      if (!parsed) return acc;
      const isoKey = format(parsed, 'yyyy-MM-dd');
      if (isoKey.startsWith(prevMonthPrefix)) {
        acc[isoKey] = roundCurrency(toFiniteAmount(acc[isoKey]) + toFiniteAmount(exp?.amount));
      }
      return acc;
    }, {});

    let runningPrevTotal = 0;
    const maxDays = Math.min(daysInPrevMonth, daysInCurrentMonth);
    for (let day = 1; day <= maxDays; day++) {
      const dayStr = String(day).padStart(2, '0');
      const isoDate = `${prevMonthPrefix}-${dayStr}`;
      runningPrevTotal = roundCurrency(runningPrevTotal + (prevSpendingByDay[isoDate] || 0));

      // Calculate matching day offset in current month for alignment on X-axis
      const currentMonthDayDate = new Date(now.getFullYear(), now.getMonth(), day);
      previousMonthTrend.push({
        date: format(currentMonthDayDate, 'MMM d'),
        dayNumber: day,
        total: runningPrevTotal,
      });
    }
  }

  return { actualTrend, previousMonthTrend };
}

export function getExpensesForPeriod(expenses = [], period, customRange, nowInput = new Date()) {
  const now = nowInput instanceof Date && isValid(nowInput) ? nowInput : new Date();
  const today = startOfDay(now);
  const normalizedCustom =
    period === 'custom' ? normalizeCustomRange(customRange, expenses, today) : null;

  return sortExpenses(
    (expenses || []).filter((expense) => {
      const expenseDate = parseExpenseDate(expense?.date);
      if (!expenseDate) return false;

      if (period === 'current-month') {
        return isSameMonth(expenseDate, today);
      }

      if (period === 'last-90-days') {
        const start = subDays(today, 89);
        return !isBefore(expenseDate, start) && !isAfter(expenseDate, today);
      }

      if (period === 'this-year') {
        return expenseDate.getFullYear() === today.getFullYear();
      }

      if (period === 'custom') {
        if (!normalizedCustom) return false;
        return !isBefore(expenseDate, normalizedCustom.start) && !isAfter(expenseDate, normalizedCustom.end);
      }

      return true;
    }),
  );
}

export function getPeriodLabel(period, customRange) {
  if (period === 'custom') {
    if (customRange?.start && customRange?.end) {
      return `${formatShortDate(customRange.start)} - ${formatShortDate(customRange.end)}`;
    }

    if (customRange?.start) {
      return `From ${formatShortDate(customRange.start)}`;
    }

    if (customRange?.end) {
      return `Until ${formatShortDate(customRange.end)}`;
    }

    return 'Custom range';
  }

  return PERIOD_OPTIONS.find((option) => option.value === period)?.label || 'Selected period';
}

export function getBudgetRemainingPercent(remaining, budget) {
  const budgetNum = toFiniteAmount(budget);
  const remainingNum = toFiniteAmount(remaining);
  if (budgetNum <= 0) {
    return 0;
  }

  return Math.max((remainingNum / budgetNum) * 100, 0);
}

export function getBudgetProgressTone(percentSpent) {
  if (percentSpent < 60) {
    return 'var(--accent-teal)';
  }

  if (percentSpent < 90) {
    return 'var(--accent-amber)';
  }

  return 'var(--accent-coral)';
}

export function getTopCategories(expenses, limit = 3) {
  return getCategoryBreakdown(expenses).slice(0, limit);
}

export function formatLongDate(date) {
  const parsed = parseExpenseDate(date);
  return parsed ? format(parsed, 'MMM d, yyyy') : '—';
}

export function formatShortDate(date) {
  const parsed = parseExpenseDate(date);
  return parsed ? format(parsed, 'MMM d') : '—';
}

export function formatMonthLabel(month) {
  if (!month || typeof month !== 'string') return '—';
  const normalized = /^\d{4}-\d{2}$/.test(month.trim()) ? `${month.trim()}-01` : month.trim();
  const parsed = parseExpenseDate(normalized);
  return parsed ? format(parsed, 'MMMM yyyy') : '—';
}

export function getDateRangeMeta(expenses = []) {
  if (!Array.isArray(expenses) || expenses.length === 0) {
    return {
      daysCovered: 0,
      startDate: null,
      endDate: null,
    };
  }

  const validDates = expenses
    .map((expense) => parseExpenseDate(expense?.date))
    .filter(Boolean)
    .sort((left, right) => left.getTime() - right.getTime());

  if (validDates.length === 0) {
    return {
      daysCovered: 0,
      startDate: null,
      endDate: null,
    };
  }

  const startDate = validDates[0];
  const endDate = validDates[validDates.length - 1];

  return {
    daysCovered: Math.max(1, differenceInCalendarDays(endDate, startDate) + 1),
    startDate: format(startDate, 'yyyy-MM-dd'),
    endDate: format(endDate, 'yyyy-MM-dd'),
  };
}

export function getMonthLabel(date = new Date()) {
  const parsed = date instanceof Date ? (isValid(date) ? date : new Date()) : (parseExpenseDate(date) || new Date());
  return format(startOfMonth(parsed), 'MMMM yyyy');
}

export function getMonthOverMonthDelta(snapshots, currentMonthKey, expenses = [], nowInput = new Date()) {
  const now = nowInput instanceof Date && isValid(nowInput) ? nowInput : new Date();
  const currentKey = currentMonthKey || format(now, 'yyyy-MM');
  const currentMonthDate = parseExpenseDate(`${currentKey}-01`);
  if (!currentMonthDate) return null;
  const isCurrentMonth = currentKey === format(now, 'yyyy-MM');
  const currentDayNum = now.getDate();

  // Like-for-like comparison up to day N if expenses are available
  if (expenses && expenses.length > 0) {
    const dayStr = String(currentDayNum).padStart(2, '0');
    const currentCutoffIso = `${currentKey}-${dayStr}`;

    const currentMonthExpenses = expenses.filter((e) => {
      const parsed = parseExpenseDate(e?.date);
      if (!parsed) return false;
      const iso = format(parsed, 'yyyy-MM-dd');
      if (!iso.startsWith(currentKey)) return false;
      return isCurrentMonth ? iso <= currentCutoffIso : true;
    });
    const currentTotal = roundCurrency(
      currentMonthExpenses.reduce((sum, e) => sum + toFiniteAmount(e?.amount), 0),
    );

    const prevMonthDate = subDays(startOfMonth(currentMonthDate), 1);
    const prevKey = format(prevMonthDate, 'yyyy-MM');
    const prevCutoffIso = `${prevKey}-${dayStr}`;

    const prevMonthExpensesCutoff = expenses.filter((e) => {
      const parsed = parseExpenseDate(e?.date);
      if (!parsed) return false;
      const iso = format(parsed, 'yyyy-MM-dd');
      if (!iso.startsWith(prevKey)) return false;
      return isCurrentMonth ? iso <= prevCutoffIso : true;
    });

    if (prevMonthExpensesCutoff.length > 0) {
      const prevTotal = roundCurrency(
        prevMonthExpensesCutoff.reduce((sum, e) => sum + toFiniteAmount(e?.amount), 0),
      );
      if (prevTotal > 0) {
        const deltaValue = roundCurrency(currentTotal - prevTotal);
        const deltaPercent = Math.round((deltaValue / prevTotal) * 100);
        return {
          value: deltaValue,
          percent: deltaPercent,
          isIncrease: deltaValue > 0,
          isDecrease: deltaValue < 0,
          ...(isCurrentMonth ? { comparedDays: currentDayNum } : {}),
        };
      }
    }

    // No like-for-like figures yet: a part month cannot be compared with a full snapshot.
    return null;
  }

  if (!snapshots || snapshots.length === 0) return null;
  const prevMonth = subDays(startOfMonth(currentMonthDate), 1);
  const prevKey = format(prevMonth, 'yyyy-MM');

  const currentSnapshot = snapshots.find((s) => s.month === currentKey);
  const prevSnapshot = snapshots.find((s) => s.month === prevKey);

  if (!prevSnapshot || !prevSnapshot.total_spent) return null;

  const currentTotal = currentSnapshot ? toFiniteAmount(currentSnapshot.total_spent) : 0;
  const prevTotal = toFiniteAmount(prevSnapshot.total_spent);
  if (prevTotal <= 0) return null;

  const deltaValue = roundCurrency(currentTotal - prevTotal);
  const deltaPercent = Math.round((deltaValue / prevTotal) * 100);

  return {
    value: deltaValue,
    percent: deltaPercent,
    isIncrease: deltaValue > 0,
    isDecrease: deltaValue < 0,
  };
}

export function getProjectedDailyTrend(actualTrend, recurring = null, nowInput = new Date()) {
  if (!actualTrend || actualTrend.length === 0) return [];

  const today = nowInput instanceof Date && isValid(nowInput) ? nowInput : new Date();
  const todayStart = startOfDay(today);
  const todayIso = format(todayStart, 'yyyy-MM-dd');
  const lastTrendDate = parseExpenseDate(actualTrend[actualTrend.length - 1]?.isoDate);

  if (!lastTrendDate || !isSameMonth(lastTrendDate, todayStart)) {
    return [];
  }

  let totalSpent = 0;

  for (const item of actualTrend) {
    const itemDate = parseExpenseDate(item?.isoDate);
    if (!itemDate) continue;
    const itemIso = format(itemDate, 'yyyy-MM-dd');
    if (isBefore(itemDate, todayStart) || itemIso === todayIso) {
      totalSpent += toFiniteAmount(item?.total);
    }
  }
  totalSpent = roundCurrency(totalSpent);

  const daysPassed = todayStart.getDate();
  if (daysPassed === 0) return [];

  const recurringSpent = toFiniteAmount(recurring?.recurringSpent);
  const upcomingRecurring = toFiniteAmount(recurring?.upcomingRecurring);
  const hasRecurringSplit = recurring !== null && recurring !== undefined;
  const flexSpent = hasRecurringSplit ? Math.max(0, totalSpent - recurringSpent) : totalSpent;
  const dayWeights = recurring?.dayWeights ?? null;
  const dailyAvg = getProjectedDailyRate({
    flexSpent,
    currentDay: daysPassed,
    oneOffSpent: recurring?.oneOffSpent,
    historicalDailyAvg: recurring?.historicalDailyAvg ?? null,
    dayWeights,
    now: todayStart,
  });
  const oneOffDailyAvg = toFiniteAmount(recurring?.oneOffDailyAvg);
  const projectedTrend = [];

  const endOfMonthDate = startOfDay(endOfMonth(todayStart));
  const remainingDays = Math.max(0, differenceInCalendarDays(endOfMonthDate, todayStart));
  // Bills with a known date land on that day; anything left (an overdue bill) is spread evenly.
  const billsByDate = {};
  let datedBills = 0;
  for (const bill of hasRecurringSplit ? recurring?.upcomingBills || [] : []) {
    if (!(bill?.date > todayIso) || bill.date > format(endOfMonthDate, 'yyyy-MM-dd')) continue;
    billsByDate[bill.date] = (billsByDate[bill.date] || 0) + toFiniteAmount(bill.amount);
    // One already entered as an expense isn't part of what is still to come.
    if (!bill.logged) datedBills += toFiniteAmount(bill.amount);
  }
  const dailyUpcomingShare =
    remainingDays > 0 && hasRecurringSplit ? Math.max(0, upcomingRecurring - datedBills) / remainingDays : 0;

  let currentProjectedTotal = totalSpent;
  let currentProjDate = todayStart;
  let certain = totalSpent; // spent already plus bills reached so far; the range never dips below it
  const getBand = (daysAhead) => {
    const swing = getForecastSwing(recurring?.dailyDeviation, daysAhead, daysPassed, recurring?.historyDays);
    if (swing === null) return {};
    return {
      band: [roundCurrency(Math.max(certain, currentProjectedTotal - swing)), roundCurrency(currentProjectedTotal + swing)],
    };
  };

  projectedTrend.push({
    date: format(todayStart, 'MMM d'),
    isoDate: todayIso,
    total: roundCurrency(currentProjectedTotal),
  });

  while (isBefore(currentProjDate, endOfMonthDate)) {
    currentProjDate = addDays(currentProjDate, 1);
    const billsToday = billsByDate[format(currentProjDate, 'yyyy-MM-dd')] || 0;
    currentProjectedTotal += dailyAvg * getDayWeight(dayWeights, currentProjDate) + oneOffDailyAvg + dailyUpcomingShare + billsToday;
    certain += dailyUpcomingShare + billsToday;

    projectedTrend.push({
      date: format(currentProjDate, 'MMM d'),
      isoDate: format(currentProjDate, 'yyyy-MM-dd'),
      total: roundCurrency(currentProjectedTotal),
      ...getBand(projectedTrend.length),
    });
  }

  return projectedTrend;
}

export function getTotalAccountBalance(accounts = [], currency = 'NZD') {
  let totalBalance = 0;
  let excludedCount = 0;

  for (const account of accounts) {
    const accountCurrency = account.currency || 'NZD';
    if (accountCurrency === currency) {
      totalBalance += Number(account.balance || 0);
    } else {
      excludedCount++;
    }
  }

  return {
    totalBalance: roundCurrency(totalBalance),
    excludedCount,
    reportString: `${formatCurrency(totalBalance, currency)} (Excluded ${excludedCount} non-${currency} accounts)`,
  };
}

export function getGoalProgress(goal) {
  if (!goal) return { rawValue: 0, clampedRenderPercent: 0 };
  const current = Number(goal.current_amount || 0);
  const target = Number(goal.target_amount || 0);

  if (target <= 0) {
    const rawValue = current > 0 ? 100 : 0;
    return { rawValue, clampedRenderPercent: rawValue };
  }

  const rawValue = (current / target) * 100;
  const clampedRenderPercent = Math.min(Math.max(rawValue, 0), 100);

  return { rawValue, clampedRenderPercent };
}

/** How long a goal has left and what it takes each month to get there. Null without a deadline. */
export function getGoalPace(goal, now = new Date()) {
  const deadline = parseExpenseDate(goal?.deadline_date);
  if (!deadline) return null;
  const target = Number(goal.target_amount) || 0;
  const remaining = roundCurrency(Math.max(0, target - (Number(goal.current_amount) || 0)));
  const daysLeft = differenceInCalendarDays(deadline, startOfDay(now));
  const monthsLeft = Math.max(1, Math.ceil(Math.max(1, daysLeft) / 30));
  return {
    deadline,
    daysLeft,
    monthsLeft,
    monthlyNeeded: remaining > 0 && daysLeft > 0 ? Math.max(0.01, Math.ceil((remaining / monthsLeft) * 100) / 100) : 0,
  };
}

/** What all goals with a deadline need each month together, in the budget currency. */
export function getMonthlySavingsNeeded(goals = [], now = new Date()) {
  return roundCurrency(
    (goals || [])
      .filter((goal) => !goal?.conversion_missing)
      .reduce((sum, goal) => {
        const pace = getGoalPace(
          {
            deadline_date: goal.deadline_date,
            target_amount: goal.base_target_amount ?? goal.target_amount,
            current_amount: goal.base_current_amount ?? goal.current_amount,
          },
          now,
        );
        return sum + (pace?.monthlyNeeded || 0);
      }, 0),
  );
}

export function getYearlySavingsProgress({ goalAmount, carriedOver }) {
  const goal = Number(goalAmount || 0);
  const saved = Number(carriedOver || 0);

  if (goal <= 0) return { rawValue: 0, clampedRenderPercent: 0, isTracked: false };

  const rawValue = (saved / goal) * 100;
  const clampedRenderPercent = Math.min(Math.max(rawValue, 0), 100);

  return {
    rawValue,
    clampedRenderPercent,
    isTracked: true,
  };
}

export function getCategoryBudgetImpact({ spent, monthlyLimit }) {
  const spendNum = Number(spent || 0);
  const limitNum = Number(monthlyLimit || 0);

  const utilization = limitNum > 0 ? (spendNum / limitNum) * 100 : null;
  const remaining = limitNum - spendNum;

  return {
    utilization,
    remaining: roundCurrency(remaining),
  };
}

export function getDailyBurnRate(expenses = [], period = null, customRange = null, nowInput = new Date()) {
  const totalSpent = roundCurrency(
    (expenses || []).reduce((sum, expense) => sum + toFiniteAmount(expense?.amount), 0)
  );

  let daysCovered = 1;
  const now = nowInput instanceof Date && isValid(nowInput) ? nowInput : new Date();
  if (period === 'current-month') {
    daysCovered = Math.max(1, now.getDate());
  } else if (period === 'last-90-days') {
    daysCovered = 90;
  } else if (period === 'this-year') {
    daysCovered = Math.max(1, differenceInCalendarDays(now, new Date(now.getFullYear(), 0, 1)) + 1);
  } else if (period === 'custom') {
    const normalized = normalizeCustomRange(customRange, expenses, now);
    daysCovered = normalized ? normalized.diffDays : 1;
  } else {
    const rangeMeta = getDateRangeMeta(expenses);
    daysCovered = rangeMeta.daysCovered > 0 ? rangeMeta.daysCovered : Math.max(1, now.getDate());
  }

  const dailyAvg = roundCurrency(totalSpent / daysCovered);

  return {
    dailyAvg,
    daysCovered,
    totalSpent,
  };
}

// A purchase this large is a one-off: it counts once and is not projected as a daily habit.
export function getOneOffThreshold(monthlyBudget = 0) {
  const budget = toFiniteAmount(monthlyBudget);
  return budget > 0 ? Math.max(50, roundCurrency(budget * 0.05)) : null;
}

const FORECAST_HISTORY_DAYS = 91; // 13 whole weeks, so every weekday is counted equally often
const ROUTINE_VISITS = 5; // in that window: more often than monthly bills come round
const MIN_WEEKDAY_HISTORY_DAYS = 28;
const WEEKDAY_PRIOR_WEEKS = 4;
const ONE_OFF_CAP = 3; // times the one-off threshold: a new car says little about next month
const NO_RHYTHM = { dayWeights: null, dailyDeviation: null, oneOffDailyAvg: 0 };

/**
 * Tells large one-off purchases from large routine ones. A purchase over the threshold is a one-off
 * unless that much is spent at the same place about every two weeks or more, like a big weekly shop.
 */
export function createOneOffTest(expenses, monthlyBudget, now) {
  const threshold = getOneOffThreshold(monthlyBudget);
  if (threshold === null) return () => false;
  const placeOf = (expense) => normalizeMerchant(expense?.note || expense?.item || '') || String(expense?.category || '').toLowerCase();
  const isLarge = (expense) => toFiniteAmount(expense?.amount) >= threshold;
  const from = format(addDays(now, 1 - FORECAST_HISTORY_DAYS), 'yyyy-MM-dd');
  const visits = {};
  for (const expense of expenses) {
    if (!isLarge(expense) || isRecurringExpense(expense) || String(expense.date || '').slice(0, 10) < from) continue;
    const place = placeOf(expense);
    visits[place] = (visits[place] || 0) + 1;
  }
  return (expense) => isLarge(expense) && !(visits[placeOf(expense)] >= ROUTINE_VISITS);
}

const getDayWeight = (dayWeights, date) => dayWeights?.[date.getDay()] ?? 1;

/**
 * How each weekday compares with an average day (1 = average, indexed like Date#getDay) and how much
 * a day's total tends to swing around what its weekday would suggest. Large one-off purchases don't
 * shape the weekdays but do count as swing, since another may still come; `oneOffDailyAvg` is what they
 * usually add up to a day. Each weekday is pulled toward 1 as if four average weeks had also been seen,
 * so a couple of busy Saturdays don't take over.
 */
function getDailyRhythm(purchases, firstDate, today, monthlyBudget) {
  const end = addDays(today, -1);
  const windowStart = addDays(end, 1 - FORECAST_HISTORY_DAYS);
  const start = isBefore(windowStart, firstDate) ? firstDate : windowStart;
  const days = differenceInCalendarDays(end, start) + 1;
  if (days < MIN_WEEKDAY_HISTORY_DAYS) return NO_RHYTHM;

  const totals = new Array(days).fill(0);
  const everything = new Array(days).fill(0);
  const cap = ONE_OFF_CAP * (getOneOffThreshold(monthlyBudget) || 0);
  let oneOffTotal = 0;
  for (const { date, amount, oneOff } of purchases) {
    const index = differenceInCalendarDays(date, start);
    if (index < 0 || index >= days) continue;
    everything[index] += amount;
    if (oneOff) oneOffTotal += Math.min(amount, cap);
    else totals[index] += amount;
  }
  const mean = totals.reduce((sum, value) => sum + value, 0) / days;
  if (!(mean > 0)) return NO_RHYTHM;

  const byWeekday = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));
  totals.forEach((value, index) => {
    const entry = byWeekday[addDays(start, index).getDay()];
    entry.total += value;
    entry.count += 1;
  });
  const raw = byWeekday.map(({ total, count }) => (total / mean + WEEKDAY_PRIOR_WEEKS) / (count + WEEKDAY_PRIOR_WEEKS));
  const scale = raw.reduce((sum, value) => sum + value, 0) / 7;
  const dayWeights = raw.map((value) => value / scale);
  const oneOffDailyAvg = oneOffTotal / days;
  const variance =
    everything.reduce((sum, value, index) => sum + (value - oneOffDailyAvg - mean * dayWeights[addDays(start, index).getDay()]) ** 2, 0) / days;
  return { dayWeights, dailyDeviation: Math.sqrt(variance), oneOffDailyAvg };
}

/**
 * Inputs that make the month-end forecast less jumpy: large one-off purchases this month, the typical
 * routine spend per day over up to three earlier months that have data, and which weekdays run high.
 * Subscription rows are left out of all of them; they are counted as recurring bills instead.
 */
export function getForecastInputs({ monthExpenses = [], allExpenses = [], monthlyBudget = 0, now = new Date() } = {}) {
  const safeNow = now instanceof Date && isValid(now) ? now : new Date();
  const isOneOff = createOneOffTest(allExpenses?.length > 0 ? allExpenses : monthExpenses || [], monthlyBudget, safeNow);

  const oneOffs = (monthExpenses || []).filter((e) => !isRecurringExpense(e) && isOneOff(e));
  const oneOffSpent = roundCurrency(oneOffs.reduce((sum, e) => sum + toFiniteAmount(e.amount), 0));

  const currentKey = format(safeNow, 'yyyy-MM');
  const routineByMonth = {};
  const purchases = [];
  let firstDate = null;
  for (const expense of allExpenses || []) {
    if (isRecurringExpense(expense)) continue;
    const parsed = parseExpenseDate(expense?.date);
    if (!parsed) continue;
    if (!firstDate || isBefore(parsed, firstDate)) firstDate = parsed;
    const amount = toFiniteAmount(expense.amount);
    const oneOff = isOneOff(expense);
    purchases.push({ date: parsed, amount, oneOff });
    if (oneOff) continue;
    const key = format(parsed, 'yyyy-MM');
    if (key >= currentKey) continue;
    routineByMonth[key] = toFiniteAmount(routineByMonth[key]) + amount;
  }
  const months = Object.keys(routineByMonth).sort().slice(-3);
  let historicalDailyAvg = null;
  let historyDays = 0;
  if (months.length > 0) {
    const firstKey = format(firstDate, 'yyyy-MM');
    historyDays = months.reduce((sum, key) => {
      const [y, m] = key.split('-').map(Number);
      const daysInMonth = new Date(y, m, 0).getDate();
      // The first month on record only counts from the day tracking started.
      return sum + (key === firstKey ? daysInMonth - firstDate.getDate() + 1 : daysInMonth);
    }, 0);
    const total = months.reduce((sum, key) => sum + routineByMonth[key], 0);
    historicalDailyAvg = roundCurrency(total / historyDays);
  }
  const rhythm = firstDate
    ? getDailyRhythm(purchases, startOfDay(firstDate), startOfDay(safeNow), monthlyBudget)
    : NO_RHYTHM;

  return { oneOffSpent, oneOffCount: oneOffs.length, historicalDailyAvg, historyMonths: months.length, historyDays, ...rhythm };
}

// How much this month's own daily rate counts against earlier months.
const getOwnRateWeight = (day) => day / (day + 7);

// Routine daily spend to project forward. Early in the month a few days say little, so the
// estimate leans on earlier months and shifts to this month's own rate as days pass. With
// `dayWeights`, this month's rate is what an average day would cost given which weekdays have
// passed, so a month that opened on a weekend isn't read as an expensive one.
export function getProjectedDailyRate({
  flexSpent = 0,
  currentDay = 1,
  oneOffSpent = 0,
  historicalDailyAvg = null,
  dayWeights = null,
  now = null,
} = {}) {
  const day = Math.max(1, currentDay);
  let elapsed = day;
  if (dayWeights && now) {
    elapsed = 0;
    for (let i = 0; i < day; i += 1) elapsed += getDayWeight(dayWeights, addDays(now, -i));
  }
  const routineAvg = Math.max(0, toFiniteAmount(flexSpent) - toFiniteAmount(oneOffSpent)) / elapsed;
  if (historicalDailyAvg === null || historicalDailyAvg === undefined || !Number.isFinite(Number(historicalDailyAvg))) {
    return routineAvg;
  }
  const weight = getOwnRateWeight(day);
  return weight * routineAvg + (1 - weight) * Number(historicalDailyAvg);
}

export function getForecastConfidence(currentDay = 1, historicalDailyAvg = null) {
  if (currentDay >= 10) return 'high';
  return historicalDailyAvg === null || historicalDailyAvg === undefined ? 'low' : 'medium';
}

/**
 * How far spending could drift from the forecast after `daysAhead` more days. Four months in five should
 * land inside it: each day ahead swings on its own, and the daily rate is itself only known as well as
 * the days it was measured over, in this month and in the `historyDays` before it. Null without enough
 * history to know how much days vary.
 */
function getForecastSwing(dailyDeviation, daysAhead, currentDay, historyDays = 0) {
  if (!Number.isFinite(dailyDeviation) || dailyDeviation <= 0 || daysAhead <= 0) return null;
  const own = historyDays > 0 ? getOwnRateWeight(currentDay) : 1;
  const rateVariance = own ** 2 / Math.max(1, currentDay) + (historyDays > 0 ? (1 - own) ** 2 / historyDays : 0);
  return 1.28 * dailyDeviation * Math.sqrt(daysAhead + daysAhead ** 2 * rateVariance);
}

// Pace of the *current calendar month* against the monthly budget. Callers must pass the
// current-month spend only; a 90-day / yearly total would be compared against a monthly cap.
// Pass recurringSpent/upcomingRecurring so bills count once instead of being extrapolated as a daily rate,
// and oneOffSpent/historicalDailyAvg (from getForecastInputs) so big one-offs and a short month-to-date
// don't swing the projection.
export function getMonthPace({
  monthlyBudget = 0,
  monthSpent = 0,
  now = new Date(),
  recurringSpent = 0,
  upcomingRecurring = 0,
  scheduledSpent = 0, // part of monthSpent that is dated later this month
  oneOffSpent = 0,
  historicalDailyAvg = null,
  dayWeights = null,
  dailyDeviation = null,
  historyDays = 0,
  oneOffDailyAvg = 0,
} = {}) {
  const safeNow = now instanceof Date && isValid(now) ? now : new Date();
  const budget = roundCurrency(monthlyBudget);
  const spent = roundCurrency(monthSpent);
  const recSpent = roundCurrency(toFiniteAmount(recurringSpent) + toFiniteAmount(scheduledSpent));
  const upRec = roundCurrency(upcomingRecurring);
  const daysInMonth = new Date(safeNow.getFullYear(), safeNow.getMonth() + 1, 0).getDate();
  const currentDay = safeNow.getDate();
  const daysRemaining = Math.max(1, daysInMonth - currentDay + 1);
  const monthElapsedPercent = Math.min(100, Math.round((currentDay / daysInMonth) * 100));
  const budgetSpentPercent = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : null;

  const dailyAvg = currentDay > 0 ? spent / currentDay : 0;
  const flexSpent = Math.max(0, spent - recSpent);
  const flexDailyAvg = currentDay > 0 ? flexSpent / currentDay : 0;
  const projectedDailyAvg = getProjectedDailyRate({
    flexSpent,
    currentDay,
    oneOffSpent,
    historicalDailyAvg,
    dayWeights,
    now: safeNow,
  });
  const daysAhead = daysInMonth - currentDay;
  let weightAhead = 0;
  for (let i = 1; i <= daysAhead; i += 1) weightAhead += getDayWeight(dayWeights, addDays(safeNow, i));
  const projectedEndSpend = roundCurrency(flexSpent + projectedDailyAvg * weightAhead + oneOffDailyAvg * daysAhead + recSpent + upRec);
  const swing = getForecastSwing(dailyDeviation, daysAhead, currentDay, historyDays);
  const projectedRange =
    swing === null
      ? null
      : {
          low: roundCurrency(Math.max(spent + upRec, projectedEndSpend - swing)),
          high: roundCurrency(projectedEndSpend + swing),
        };
  const forecastConfidence = getForecastConfidence(currentDay, historicalDailyAvg);
  const remaining = roundCurrency(budget - spent);
  const safeDailyAllowance =
    budget > 0 ? Math.max(0, roundCurrency(remaining - upRec) / daysRemaining) : 0;
  const isPacingOver = budget > 0 && (projectedEndSpend > budget || remaining < 0);

  return {
    monthlyBudget: budget,
    budget,
    monthSpent: spent,
    daysInMonth,
    currentDay,
    daysRemaining,
    monthElapsedPercent,
    budgetSpentPercent,
    dailyAvg,
    flexDailyAvg,
    projectedDailyAvg,
    projectedEndSpend,
    projectedRange,
    forecastConfidence,
    oneOffSpent: roundCurrency(toFiniteAmount(oneOffSpent)),
    remaining,
    safeDailyAllowance,
    isPacingOver,
  };
}

export function getCategoryHealthAlerts(expenses = [], categoryLimits = null, allExpenses = []) {
  const breakdown = getCategoryBreakdown(expenses);
  const normalizedLimits = {};
  if (categoryLimits && typeof categoryLimits === 'object') {
    Object.entries(categoryLimits).forEach(([cat, val]) => {
      const numeric = Number(val);
      const key = String(cat || '').trim().toLowerCase();
      if (key && Number.isFinite(numeric) && numeric > 0) {
        normalizedLimits[key] = numeric;
      }
    });
  }

  const trailing3MonthAvgs = {};
  if (allExpenses && allExpenses.length > 0) {
    const now = new Date();
    const currentMonthKey = format(now, 'yyyy-MM');
    const pastExpenses = allExpenses.filter((e) => {
      const parsed = parseExpenseDate(e?.date);
      return parsed && format(parsed, 'yyyy-MM') < currentMonthKey;
    });
    const months = Array.from(
      new Set(pastExpenses.map((e) => format(parseExpenseDate(e.date), 'yyyy-MM')))
    ).sort().slice(-3);
    const monthsCount = Math.max(1, months.length);

    const totalsByCat = pastExpenses.reduce((acc, exp) => {
      const monthKey = format(parseExpenseDate(exp.date), 'yyyy-MM');
      if (months.includes(monthKey)) {
        const cat = exp?.category || 'Other';
        acc[cat] = toFiniteAmount(acc[cat]) + toFiniteAmount(exp?.amount);
      }
      return acc;
    }, {});

    Object.entries(totalsByCat).forEach(([cat, sum]) => {
      trailing3MonthAvgs[cat] = roundCurrency(sum / monthsCount);
    });
  }
  
  const items = breakdown.map((item) => {
    const limit = normalizedLimits[String(item.name || '').trim().toLowerCase()] ?? null;
    const hasLimit = limit !== null && limit > 0;
    const utilization = hasLimit ? roundCurrency((item.value / limit) * 100) : null;
    const isOverBudget = hasLimit && item.value > limit;
    const isWarning = hasLimit && utilization >= 80 && !isOverBudget;

    const trailingAvg = trailing3MonthAvgs[item.name] || null;
    let trailingDeltaPercent = null;
    if (trailingAvg && trailingAvg > 0) {
      trailingDeltaPercent = Math.round(((item.value - trailingAvg) / trailingAvg) * 100);
    }

    return {
      ...item,
      limit,
      hasLimit,
      utilization,
      isOverBudget,
      isWarning,
      trailingAvg,
      trailingDeltaPercent,
    };
  });

  items.sort((a, b) => {
    if (a.hasLimit && b.hasLimit) {
      return (b.utilization || 0) - (a.utilization || 0);
    }
    if (a.hasLimit) return -1;
    if (b.hasLimit) return 1;
    return b.value - a.value;
  });

  const alertCount = items.filter((i) => i.isOverBudget || i.isWarning).length;
  const topCategory = breakdown.length > 0 ? breakdown[0] : null;

  return {
    items,
    alertCount,
    topCategory,
  };
}

export function getFixedVsDiscretionarySplit(expenses = []) {
  const DEFAULT_FIXED_CATEGORIES = new Set(['bills', 'subscriptions', 'utilities', 'rent', 'insurance', 'health', 'housing']);

  let fixedTotal = 0;
  let discretionaryTotal = 0;

  for (const exp of expenses) {
    const catLower = (exp.category || '').toLowerCase();
    const amount = Number(exp.amount || 0);
    if (DEFAULT_FIXED_CATEGORIES.has(catLower) || isRecurringExpense(exp)) {
      fixedTotal += amount;
    } else {
      discretionaryTotal += amount;
    }
  }

  const grandTotal = fixedTotal + discretionaryTotal;
  const fixedPercent = grandTotal > 0 ? Math.round((fixedTotal / grandTotal) * 100) : 0;
  const discretionaryPercent = grandTotal > 0 ? 100 - fixedPercent : 0;

  return {
    fixedTotal: roundCurrency(fixedTotal),
    discretionaryTotal: roundCurrency(discretionaryTotal),
    fixedPercent,
    discretionaryPercent,
  };
}

export function getDayOfWeekPattern(expenses = []) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const totalsByDay = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };

  for (const exp of expenses || []) {
    const dateObj = parseExpenseDate(exp?.date);
    if (!dateObj) continue;
    let dayIndex = dateObj.getDay() - 1; // 0=Sun, so -1 makes Mon=0
    if (dayIndex < 0) dayIndex = 6;
    const dayName = days[dayIndex];
    totalsByDay[dayName] = roundCurrency(totalsByDay[dayName] + toFiniteAmount(exp?.amount));
  }

  const grandTotal = Object.values(totalsByDay).reduce((a, b) => a + b, 0);

  return days.map((day) => ({
    day,
    total: totalsByDay[day],
    percent: grandTotal > 0 ? Math.round((totalsByDay[day] / grandTotal) * 100) : 0,
  }));
}

/**
 * Average spend per weekday: each day's total divided by how many times that day occurs in the
 * range, so a period with five Mondays and four Sundays compares them fairly.
 */
export function getWeekdayAverages(expenses = [], range = null) {
  const dates = (expenses || []).map((expense) => parseExpenseDate(expense?.date)).filter(Boolean).sort((a, b) => a - b);
  const start = parseExpenseDate(range?.start) || dates[0];
  const end = parseExpenseDate(range?.end) || dates[dates.length - 1];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  if (start && end && !isAfter(start, end)) {
    const totalDays = differenceInCalendarDays(end, start) + 1;
    const firstIndex = (start.getDay() + 6) % 7;
    for (let index = 0; index < 7; index += 1) {
      const offset = (index - firstIndex + 7) % 7;
      counts[index] = totalDays > offset ? Math.floor((totalDays - offset - 1) / 7) + 1 : 0;
    }
  }
  return getDayOfWeekPattern(expenses).map((item, index) => ({
    ...item,
    count: counts[index],
    average: counts[index] > 0 ? roundCurrency(item.total / counts[index]) : 0,
  }));
}

/** Multiplier that turns everyday dollar steps (20, 50, 100) into round steps for a currency. */
export function getCurrencyScale(currency = 'NZD') {
  return String(currency || '').trim().toUpperCase() === 'VND' ? 10000 : 1;
}

/** Purchases grouped by size, to show whether small or large ones add up to more. */
export function getPurchaseSizes(expenses = [], currency = 'NZD') {
  const amounts = (expenses || []).map((expense) => toFiniteAmount(expense?.amount)).filter((amount) => amount > 0);
  const edges = [20, 50, 100, 250].map((edge) => edge * getCurrencyScale(currency));
  const money = (value) => formatCompactCurrency(value, currency);
  return [0, ...edges].map((min, index) => {
    const max = edges[index] ?? Infinity;
    const inBand = amounts.filter((amount) => amount >= min && amount < max);
    let label = `${money(min)} to ${money(max)}`;
    if (min === 0) label = `Under ${money(max)}`;
    else if (max === Infinity) label = `${money(min)} and up`;
    return { label, count: inBand.length, total: roundCurrency(inBand.reduce((sum, amount) => sum + amount, 0)) };
  });
}

export function getExpenseStats(expenses = []) {
  if (!expenses || expenses.length === 0) {
    return {
      count: 0,
      median: 0,
      average: 0,
      maxTransaction: null,
    };
  }

  const sortedByAmount = [...expenses].sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
  const maxTransaction = sortedByAmount[0]
    ? {
        amount: Number(sortedByAmount[0].amount || 0),
        category: sortedByAmount[0].category || 'Other',
        note: sortedByAmount[0].note || sortedByAmount[0].item || '',
        date: sortedByAmount[0].date || '',
      }
    : null;

  const amounts = expenses.map((e) => Number(e.amount || 0)).sort((a, b) => a - b);
  const count = amounts.length;
  const total = amounts.reduce((sum, val) => sum + val, 0);
  const average = roundCurrency(total / count);

  let median = 0;
  const mid = Math.floor(count / 2);
  if (count % 2 === 0) {
    median = roundCurrency((amounts[mid - 1] + amounts[mid]) / 2);
  } else {
    median = roundCurrency(amounts[mid]);
  }

  return {
    count,
    median,
    average,
    maxTransaction,
  };
}

export function getWeekdayVsWeekendSplit(expenses = [], range = null) {
  let weekdayTotal = 0;
  let weekendTotal = 0;
  const dates = [];

  for (const exp of expenses || []) {
    const dateObj = parseExpenseDate(exp?.date);
    if (!dateObj) continue;
    const day = dateObj.getDay(); // 0 = Sun, 6 = Sat
    const amount = toFiniteAmount(exp?.amount);

    if (day === 0 || day === 6) {
      weekendTotal += amount;
    } else {
      weekdayTotal += amount;
    }
    dates.push(format(dateObj, 'yyyy-MM-dd'));
  }

  const grandTotal = weekdayTotal + weekendTotal;
  const weekdayPercent = grandTotal > 0 ? Math.round((weekdayTotal / grandTotal) * 100) : 0;
  const weekendPercent = grandTotal > 0 ? 100 - weekdayPercent : 0;

  let weekdayDays = 5;
  let weekendDays = 2;

  if (dates.length > 0) {
    dates.sort();
    const startDate = parseExpenseDate(range?.start) || parseExpenseDate(dates[0]);
    const endDate = parseExpenseDate(range?.end) || parseExpenseDate(dates[dates.length - 1]);
    const totalDays = startDate && endDate ? differenceInCalendarDays(endDate, startDate) + 1 : 0;

    if (totalDays > 0) {
      const fullWeeks = Math.floor(totalDays / 7);
      let wdCount = fullWeeks * 5;
      let weCount = fullWeeks * 2;
      for (let i = 0; i < totalDays % 7; i++) {
        const d = (startDate.getDay() + i) % 7;
        if (d === 0 || d === 6) weCount++;
        else wdCount++;
      }
      weekdayDays = wdCount;
      weekendDays = weCount;
    }
  }

  return {
    weekdayTotal: roundCurrency(weekdayTotal),
    weekendTotal: roundCurrency(weekendTotal),
    weekdayPercent,
    weekendPercent,
    weekdayDays,
    weekendDays,
  };
}

export function getWeekOverWeekBreakdown(expenses = []) {
  const weeks = [
    { label: 'Week 1 (1-7)', total: 0 },
    { label: 'Week 2 (8-14)', total: 0 },
    { label: 'Week 3 (15-21)', total: 0 },
    { label: 'Week 4 (22-28)', total: 0 },
    { label: 'Week 5 (29+)', total: 0 },
  ];

  for (const exp of expenses || []) {
    const parsed = parseExpenseDate(exp?.date);
    if (!parsed) continue;
    const dayOfMonth = parsed.getDate();
    const amount = toFiniteAmount(exp?.amount);

    if (dayOfMonth <= 7) weeks[0].total += amount;
    else if (dayOfMonth <= 14) weeks[1].total += amount;
    else if (dayOfMonth <= 21) weeks[2].total += amount;
    else if (dayOfMonth <= 28) weeks[3].total += amount;
    else weeks[4].total += amount;
  }

  // Filter out Week 5 if zero to keep clean UI
  const filteredWeeks = weeks.filter((w, idx) => idx < 4 || w.total > 0).map((w) => ({
    ...w,
    total: roundCurrency(w.total),
  }));

  const maxWeekSpend = Math.max(...filteredWeeks.map((w) => w.total), 1);

  return filteredWeeks.map((w) => ({
    ...w,
    percent: Math.round((w.total / maxWeekSpend) * 100),
  }));
}

// Compares against the same stretch of the previous period, so a part month is not set against a full one.
export function getCategorySideBySideComparison(expenses = [], period = 'current-month', customRange = null, allExpenses = [], now = new Date()) {
  const pool = allExpenses.length > 0 ? allExpenses : expenses;
  let previousExpenses = [];

  const today = startOfDay(now instanceof Date && isValid(now) ? now : new Date());
  let currentFilteredExpenses = expenses || [];
  if (period === 'current-month') {
    const currentKey = format(today, 'yyyy-MM');
    const todayCutoff = format(today, 'yyyy-MM-dd');
    currentFilteredExpenses = (expenses || []).filter((e) => {
      const d = parseExpenseDate(e?.date);
      if (!d) return false;
      const iso = format(d, 'yyyy-MM-dd');
      return iso.startsWith(currentKey) && iso <= todayCutoff;
    });
    const prevMonthDate = subDays(startOfMonth(today), 1);
    const prevKey = format(prevMonthDate, 'yyyy-MM');
    const cutoff = `${prevKey}-${format(today, 'dd')}`;
    previousExpenses = pool.filter((e) => {
      const d = parseExpenseDate(e?.date);
      if (!d) return false;
      const iso = format(d, 'yyyy-MM-dd');
      return iso.startsWith(prevKey) && iso <= cutoff;
    });
  } else if (period === 'last-90-days') {
    const startPrev = subDays(today, 179);
    const endPrev = subDays(today, 90);
    previousExpenses = pool.filter((e) => {
      const d = parseExpenseDate(e?.date);
      return d !== null && !isBefore(d, startPrev) && !isAfter(d, endPrev);
    });
  } else if (period === 'this-year') {
    const prevYearStr = String(today.getFullYear() - 1);
    const cutoff = `${prevYearStr}-${format(today, 'MM-dd')}`;
    previousExpenses = pool.filter((e) => {
      const d = parseExpenseDate(e?.date);
      if (!d) return false;
      const iso = format(d, 'yyyy-MM-dd');
      return iso.startsWith(prevYearStr) && iso <= cutoff;
    });
  } else if (period === 'custom') {
    const normalized = normalizeCustomRange(customRange, pool, today);
    if (normalized) {
      const startPrev = subDays(normalized.start, normalized.diffDays);
      const endPrev = subDays(normalized.start, 1);
      previousExpenses = pool.filter((e) => {
        const d = parseExpenseDate(e?.date);
        return d !== null && !isBefore(d, startPrev) && !isAfter(d, endPrev);
      });
    }
  }

  const currentMap = {};
  for (const exp of currentFilteredExpenses) {
    const cat = exp?.category || 'Other';
    currentMap[cat] = toFiniteAmount(currentMap[cat]) + toFiniteAmount(exp?.amount);
  }

  const prevMap = {};
  for (const exp of previousExpenses) {
    const cat = exp?.category || 'Other';
    prevMap[cat] = toFiniteAmount(prevMap[cat]) + toFiniteAmount(exp?.amount);
  }

  const allCategories = Array.from(new Set([...Object.keys(currentMap), ...Object.keys(prevMap)]));
  const currentTotal = Object.values(currentMap).reduce((a, b) => a + b, 0);

  const comparisonItems = allCategories.map((cat) => {
    const currentVal = roundCurrency(currentMap[cat] || 0);
    const prevVal = roundCurrency(prevMap[cat] || 0);
    const diffVal = roundCurrency(currentVal - prevVal);
    let diffPercent = null;
    if (prevVal > 0) {
      diffPercent = Math.round((diffVal / prevVal) * 100);
    } else if (currentVal > 0) {
      diffPercent = 100;
    } else {
      diffPercent = 0;
    }

    const shareOfTotal = currentTotal > 0 ? roundCurrency((currentVal / currentTotal) * 100) : 0;

    return {
      name: cat,
      currentVal,
      prevVal,
      diffVal,
      diffPercent,
      shareOfTotal,
      color: getCategoryColor(cat),
    };
  });

  comparisonItems.sort((a, b) => b.currentVal - a.currentVal || b.prevVal - a.prevVal);

  return comparisonItems;
}

/**
 * Determines whether a goal or record ID represents a persisted database entity
 * vs a client-side mock/starter fallback (e.g. 'starter-1', 'mock-12345').
 * Supports generic database IDs (numbers, bigints, numeric strings, custom strings, and UUIDs).
 *
 * @param {string|number|bigint|null|undefined} id
 * @returns {boolean}
 */
export function computeReadyReceiptsTotal(readyReceipts = []) {
  const sum = (readyReceipts || []).reduce((acc, item) => {
    const data = item?.extracted_data;
    if (!data) return acc;
    const hasTotal = data.total !== null && data.total !== undefined && data.total !== '';
    const parsedTotal = hasTotal ? Number(data.total) : NaN;
    if (Number.isFinite(parsedTotal)) return acc + parsedTotal;
    if (Array.isArray(data.items)) {
      const itemsSum = data.items.reduce((s, i) => {
        const itemAmt = Number(i?.amount);
        return s + (Number.isFinite(itemAmt) ? itemAmt : 0);
      }, 0);
      return acc + itemsSum;
    }
    return acc;
  }, 0);
  return roundCurrency(sum);
}

export function isPersistedGoal(id) {
  if (id === null || id === undefined) return false;
  const str = String(id).trim();
  if (!str || str.startsWith('starter-') || str.startsWith('mock-')) return false;
  return true;
}



