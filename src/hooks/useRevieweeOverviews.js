import { useState, useEffect, useCallback, useRef } from 'react';
import { format, isSameMonth, parseISO, startOfMonth, subMonths } from 'date-fns';
import { supabase } from '../lib/supabaseClient';
import { shouldTriggerVisibilitySync } from '../lib/connectionHealth';
import {
  fetchCandidateBudgetSettings,
  resolveCandidateBudgetSettings,
} from '../lib/candidateSettings';
import { getMonthKey } from '../utils/carryOver';
import { mergeSubscriptionOccurrences } from '../utils/subscriptions';
import { getMonthPace, roundCurrency } from '../utils/finance';
import { getMonthForecast } from '../utils/forecast';
import { classifyPace } from '../utils/reviewInsights';
import { FALLBACK_RATES, withConvertedAmounts } from '../utils/exchangeRates';
import { loadExchangeRates } from '../lib/exchangeRates';

const OVERVIEW_CACHE_TTL = 60_000; // 60s
const OVERVIEW_BATCH_SIZE = 5;
// Enough earlier spending for the same forecast the owner sees.
const HISTORY_MONTHS = 4;
const overviewCache = new Map(); // Map<ownerId, { at: number, monthKey: string, data: Overview, createdAts: string[] }>

// Other people's budget figures must not outlive the signed-in session.
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') overviewCache.clear();
});

function computeNewCount(ownerId, createdAts = [], currentUserId = null) {
  try {
    const lastSeen = localStorage.getItem(`reviewerHub:lastSeen:${currentUserId}:${ownerId}`);
    // A first visit has no baseline, so nothing counts as "new since you last looked".
    if (!lastSeen) return 0;
    return createdAts.filter((ts) => ts && ts > lastSeen).length;
  } catch {
    return 0;
  }
}

// Only this month's expenses count as new, whatever else was loaded for the forecast.
const getMonthCreatedAts = (expenses, now) =>
  (expenses || [])
    .filter((e) => String(e?.date || '').startsWith(format(now, 'yyyy-MM')))
    .map((e) => e.created_at)
    .filter(Boolean);

/**
 * Builds a candidate's current-month overview using their effective monthly budget
 * (base monthly budget + current-month carry-over top-up) for pace, status, and CandidateRow.
 */
export function buildRevieweeOverview({
  settingsData,
  rawExpenses = [],
  subsData = [],
  rates = FALLBACK_RATES,
  ownerId,
  currentUserId = null,
  now = new Date(),
} = {}) {
  const {
    baseMonthlyBudget,
    carryOverAllocated,
    effectiveMonthlyBudget,
    defaultCurrency: currency,
  } = resolveCandidateBudgetSettings(settingsData, now);

  const subscriptions = withConvertedAmounts(subsData || [], currency, rates);
  const allExpenses = mergeSubscriptionOccurrences(rawExpenses || [], subscriptions, now);
  const currentMonthExpenses = allExpenses.filter((e) => {
    if (!e || !e.date) return false;
    try {
      return isSameMonth(parseISO(e.date), now);
    } catch {
      return false;
    }
  });

  const monthSpent = roundCurrency(
    currentMonthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
  );

  const forecast = getMonthForecast({
    monthExpenses: currentMonthExpenses,
    allExpenses,
    subscriptions,
    monthlyBudget: effectiveMonthlyBudget,
    now,
  });
  const pace = getMonthPace({ monthlyBudget: effectiveMonthlyBudget, monthSpent, now, ...forecast });
  const status = classifyPace({ monthlyBudget: effectiveMonthlyBudget, monthSpent, now, ...forecast });
  const createdAts = getMonthCreatedAts(rawExpenses, now);
  const newCount = computeNewCount(ownerId, createdAts, currentUserId);

  return {
    monthSpent,
    monthlyBudget: effectiveMonthlyBudget,
    baseMonthlyBudget,
    carryOverAllocated,
    currency,
    status,
    newCount,
    pace,
  };
}

export default function useRevieweeOverviews(revieweeCandidates = [], { enabled = true, currentUserId = null } = {}) {
  const [overviews, setOverviews] = useState(new Map());
  const [loading, setLoading] = useState(Boolean(enabled));
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const activeUserRef = useRef(currentUserId);

  useEffect(() => {
    activeUserRef.current = currentUserId;
    requestIdRef.current += 1;
    setOverviews(new Map());
    setLoading(Boolean(enabled));
  }, [currentUserId, enabled]);

  const fetchOverviews = useCallback(async (force = false) => {
    const reqId = ++requestIdRef.current;
    const targetUserId = currentUserId;

    if (!enabled) {
      setLoading(false);
      return;
    }

    if (!revieweeCandidates || revieweeCandidates.length === 0) {
      setOverviews(new Map());
      setLoading(false);
      return;
    }

    const now = new Date();
    const currentMonthKey = getMonthKey(now);

    setLoading(true);

    const resultMap = new Map();
    const loadOverview = async (candidate) => {
      const ownerId = candidate.owner_user_id;
      if (!ownerId) return;

      const cacheKey = `${targetUserId || ''}:${ownerId}`;
      const cached = overviewCache.get(cacheKey);
      if (
        !force &&
        cached &&
        cached.monthKey === currentMonthKey &&
        Date.now() - cached.at < OVERVIEW_CACHE_TTL
      ) {
        resultMap.set(ownerId, {
          ...cached.data,
          newCount: computeNewCount(ownerId, cached.createdAts, currentUserId),
        });
        return;
      }

      try {
        const [
          { data: expensesData, error: expError },
          { data: subsData, error: subsError },
          { data: settingsData, error: settingsError },
          rates,
        ] = await Promise.all([
          supabase
            .from('expenses')
            .select('id,amount,category,date,created_at,note')
            .eq('user_id', ownerId)
            .gte('date', format(startOfMonth(subMonths(now, HISTORY_MONTHS)), 'yyyy-MM-dd'))
            .order('date', { ascending: false }),
          supabase.from('subscriptions').select('*').eq('user_id', ownerId),
          fetchCandidateBudgetSettings(ownerId, now),
          loadExchangeRates(),
        ]);

        if (!mountedRef.current || reqId !== requestIdRef.current || activeUserRef.current !== targetUserId) {
          return;
        }

        if (expError) throw expError;
        if (subsError) throw subsError;
        if (settingsError) throw settingsError;

        const rawExpenses = expensesData || [];
        const createdAts = getMonthCreatedAts(rawExpenses, now);
        const overview = buildRevieweeOverview({
          settingsData,
          rawExpenses,
          subsData,
          rates,
          ownerId,
          currentUserId,
          now,
        });

        overviewCache.set(cacheKey, {
          at: Date.now(),
          monthKey: currentMonthKey,
          data: overview,
          createdAts,
        });
        resultMap.set(ownerId, overview);
      } catch (err) {
        console.warn(`[ReviewerHub] Failed overview for ${ownerId}:`, err);
        const failedOverview = {
          monthSpent: 0,
          monthlyBudget: 0,
          currency: 'NZD',
          status: 'unavailable',
          newCount: 0,
          error: err?.message || 'Failed to load',
        };
        resultMap.set(ownerId, failedOverview);
      }
    };

    // Small batches keep long reviewer lists from flooding the connection on phones.
    for (let i = 0; i < revieweeCandidates.length; i += OVERVIEW_BATCH_SIZE) {
      await Promise.all(revieweeCandidates.slice(i, i + OVERVIEW_BATCH_SIZE).map(loadOverview));
      if (!mountedRef.current || reqId !== requestIdRef.current || activeUserRef.current !== targetUserId) {
        return;
      }
    }

    if (mountedRef.current && reqId === requestIdRef.current && activeUserRef.current === targetUserId) {
      setOverviews(resultMap);
      setLoading(false);
    }
  }, [revieweeCandidates, enabled, currentUserId]);

  useEffect(() => {
    mountedRef.current = true;
    fetchOverviews();

    if (!enabled || !revieweeCandidates?.length || typeof document === 'undefined' || typeof window === 'undefined') {
      return () => {
        mountedRef.current = false;
      };
    }

    const handleSync = () => {
      if (
        document.visibilityState === 'visible' &&
        shouldTriggerVisibilitySync('revieweeOverviews')
      ) {
        fetchOverviews(true);
      }
    };
    document.addEventListener('visibilitychange', handleSync);
    window.addEventListener('focus', handleSync);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', handleSync);
      window.removeEventListener('focus', handleSync);
    };
  }, [fetchOverviews, enabled, revieweeCandidates?.length]);

  const refresh = useCallback(() => fetchOverviews(true), [fetchOverviews]);

  return { overviews, loading, refresh };
}
