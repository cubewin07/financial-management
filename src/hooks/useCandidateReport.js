import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { differenceInCalendarMonths, isValid, startOfMonth } from 'date-fns';
import { supabase } from '../lib/supabaseClient';
import { shouldTriggerVisibilitySync } from '../lib/connectionHealth';
import {
  fetchCandidateBudgetSettings,
  resolveCandidateBudgetSettings,
} from '../lib/candidateSettings';
import {
  computePeriodBudget,
  getExpensesForPeriod,
  getFinanceSummary,
  getChartCategoryBreakdown,
  getLocalDateString,
  sortExpenses,
} from '../utils/finance';
import { isValidMonthKey, monthKeyToDate } from '../utils/carryOver';
import { mergeSubscriptionOccurrences } from '../utils/subscriptions';
import { withConvertedAmounts } from '../utils/exchangeRates';
import useExchangeRates from './useExchangeRates';

/**
 * Computes the reviewer report's period budget so current-month includes the
 * owner's carry-over top-up while multi-month periods scale the base budget,
 * matching Owner Dashboard (`App.jsx`) `computePeriodBudget`.
 */
export function computeCandidatePeriodBudget({
  period = 'current-month',
  baseMonthlyBudget = 0,
  effectiveMonthlyBudget = 0,
  allExpenses = [],
  customRange = null,
  now = new Date(),
} = {}) {
  const safeNow = now instanceof Date && isValid(now) ? now : new Date();
  const months = (allExpenses || []).map((e) => e?.date?.slice(0, 7)).filter(isValidMonthKey).sort();
  const earliest = months[0];
  const monthsSpan = earliest
    ? Math.max(1, differenceInCalendarMonths(startOfMonth(safeNow), monthKeyToDate(earliest)) + 1)
    : 1;
  return computePeriodBudget({
    period,
    monthlyBudget: baseMonthlyBudget,
    effectiveBudget: effectiveMonthlyBudget,
    customRange,
    monthsCount: monthsSpan,
    now: safeNow,
  });
}

export default function useCandidateReport({
  candidateOwnerId,
  period = 'current-month',
  customRange,
  now = null,
} = {}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rawExpenses, setRawExpenses] = useState([]);
  const [rawSubscriptions, setSubscriptions] = useState([]);
  const { rates } = useExchangeRates();
  const [userSettings, setUserSettings] = useState(null);
  const activeCandidateIdRef = useRef(candidateOwnerId);
  const requestIdRef = useRef(0);

  useEffect(() => {
    activeCandidateIdRef.current = candidateOwnerId;
    requestIdRef.current += 1;
    // Clear previous candidate data immediately on ID change to avoid stale cross-budget rendering
    setRawExpenses([]);
    setSubscriptions([]);
    setUserSettings(null);
    setLoading(Boolean(candidateOwnerId));
    setError('');
  }, [candidateOwnerId]);

  const fetchCandidateData = useCallback(async () => {
    const targetId = candidateOwnerId;
    const reqId = ++requestIdRef.current;
    if (!targetId) {
      setRawExpenses([]);
      setSubscriptions([]);
      setUserSettings(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [
        { data: expensesData, error: expensesError },
        { data: subsData, error: subsError },
        { data: settingsData, error: settingsError },
      ] = await Promise.all([
        supabase
          .from('expenses')
          .select('id,user_id,amount,category,date,note,created_at')
          .eq('user_id', targetId)
          .order('date', { ascending: false }),
        supabase
          .from('subscriptions')
          .select('*')
          .eq('user_id', targetId),
        fetchCandidateBudgetSettings(targetId),
      ]);

      // If user switched candidate or a newer refresh started while in-flight, discard stale result
      if (activeCandidateIdRef.current !== targetId || reqId !== requestIdRef.current) {
        return;
      }

      if (expensesError) throw expensesError;
      if (subsError) throw subsError;
      if (settingsError) throw settingsError;

      const normalizedExpenses = (expensesData || []).map((expense) => ({
        ...expense,
        amount: Number.isFinite(Number(expense.amount)) ? Number(expense.amount) : 0,
        note: expense.note || '',
      }));

      setRawExpenses(normalizedExpenses);
      setSubscriptions(subsData || []);
      setUserSettings(settingsData || null);
    } catch (err) {
      if (activeCandidateIdRef.current === targetId && reqId === requestIdRef.current) {
        setError(err?.message || 'Failed to load candidate financial report.');
      }
    } finally {
      if (activeCandidateIdRef.current === targetId && reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [candidateOwnerId]);

  useEffect(() => {
    fetchCandidateData();

    if (!candidateOwnerId || typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }

    const handleSync = () => {
      if (
        document.visibilityState === 'visible' &&
        shouldTriggerVisibilitySync(`candidateReport:${candidateOwnerId}`)
      ) {
        fetchCandidateData();
      }
    };
    document.addEventListener('visibilitychange', handleSync);
    window.addEventListener('focus', handleSync);

    return () => {
      document.removeEventListener('visibilitychange', handleSync);
      window.removeEventListener('focus', handleSync);
    };
  }, [fetchCandidateData, candidateOwnerId]);

  const defaultCurrency = userSettings?.default_currency || 'NZD';
  const subscriptions = useMemo(
    () => withConvertedAmounts(rawSubscriptions, defaultCurrency, rates),
    [rawSubscriptions, defaultCurrency, rates],
  );

  const todayKey = now ? null : getLocalDateString();
  const effectiveNow = useMemo(
    () => (now instanceof Date && isValid(now) ? now : new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshes across day rollover when now is omitted
    [now, todayKey],
  );

  // Combine raw expenses with recurring subscription occurrences up to today
  const allExpenses = useMemo(() => {
    return sortExpenses(mergeSubscriptionOccurrences(rawExpenses, subscriptions, effectiveNow));
  }, [rawExpenses, subscriptions, effectiveNow]);

  // Filter for active period
  const periodExpenses = useMemo(() => {
    return getExpensesForPeriod(allExpenses, period, customRange, effectiveNow);
  }, [allExpenses, period, customRange, effectiveNow]);

  const {
    baseMonthlyBudget,
    carryOverAllocated,
    effectiveMonthlyBudget,
  } = useMemo(
    () => resolveCandidateBudgetSettings(userSettings, effectiveNow),
    [userSettings, effectiveNow],
  );

  const periodBudget = useMemo(() => {
    return computeCandidatePeriodBudget({
      period,
      baseMonthlyBudget,
      effectiveMonthlyBudget,
      allExpenses,
      customRange,
      now: effectiveNow,
    });
  }, [period, baseMonthlyBudget, effectiveMonthlyBudget, effectiveNow, customRange, allExpenses]);

  // Compute summary metrics
  const summary = useMemo(() => {
    return getFinanceSummary(periodExpenses, periodBudget);
  }, [periodBudget, periodExpenses]);

  const categoryData = useMemo(() => {
    return getChartCategoryBreakdown(periodExpenses);
  }, [periodExpenses]);

  return {
    loading,
    error,
    refresh: fetchCandidateData,
    candidateOwnerId,
    defaultCurrency,
    monthlyBudget: effectiveMonthlyBudget,
    baseMonthlyBudget,
    carryOverAllocated,
    effectiveMonthlyBudget,
    periodBudget,
    allExpenses,
    periodExpenses,
    summary,
    categoryData,
    subscriptions,
  };
}
