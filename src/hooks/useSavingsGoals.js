import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isPersistedGoal, roundCurrency } from '../utils/finance.js';

const INITIAL_GOALS = [
  { id: 'starter-1', name: 'Emergency Fund', target_amount: 5000, current_amount: 3200, priority: 'high', deadline_date: '2026-12-31' },
  { id: 'starter-2', name: 'Car Replacement', target_amount: 12000, current_amount: 4500, priority: 'medium', deadline_date: '2027-06-30' },
  { id: 'starter-3', name: 'Vacation Trip', target_amount: 2500, current_amount: 1800, priority: 'low', deadline_date: '2026-09-15' },
];

// PostgREST and Postgres codes for a column that a database without migration 029 does not have.
const isMissingColumn = (error) => error?.code === 'PGRST204' || error?.code === '42703';

const normalizeGoalCurrency = (value) => String(value || '').trim().toUpperCase() || 'NZD';

export default function useSavingsGoals({ userId }) {
  const [goals, setGoals] = useState(userId ? [] : INITIAL_GOALS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reachedGoal, setReachedGoal] = useState(null);
  // The account the state above belongs to; anything else is stale.
  const [ownerId, setOwnerId] = useState(userId);
  const goalsRef = useRef(goals);
  const depositWritesRef = useRef(Promise.resolve());
  const pendingDepositsRef = useRef(new Map());
  const activeUserRef = useRef(userId);

  useEffect(() => {
    goalsRef.current = goals;
  }, [goals]);

  useEffect(() => {
    activeUserRef.current = userId;
    pendingDepositsRef.current.clear();

    goalsRef.current = userId ? [] : INITIAL_GOALS;
    setOwnerId(userId);
    setGoals(goalsRef.current);
    setError(null);
    setLoadError(null);
    setReachedGoal(null);
    setLoading(Boolean(userId));

    if (!userId) return;

    let isMounted = true;

    const fetchGoals = async () => {
      try {
        const { data, error } = await supabase
          .from('savings_goals')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!isMounted) return;

        if (error) {
          setError(error.message);
          setLoadError(error.message);
          return;
        }

        // No saved goals means an empty list: sample goals would read as real money.
        const normalized = (data || []).map((item) => ({
          ...item,
          target_amount: Number(item.target_amount),
          current_amount: Number(item.current_amount || 0),
          priority: item.priority || 'medium',
        }));
        goalsRef.current = normalized;
        setGoals(normalized);
      } catch (err) {
        if (!isMounted) return;
        console.warn('Failed to fetch savings goals:', err);
        const message = err.message || 'Failed to load savings goals';
        setError(message);
        setLoadError(message);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchGoals();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const addGoal = async (newGoal) => {
    const trimmedName = String(newGoal?.name || '').trim();
    const rawTarget = Number(newGoal?.target_amount);
    const targetAmount = Number.isFinite(rawTarget) ? roundCurrency(rawTarget) : 0;
    const rawCurrent = Number(newGoal?.current_amount || 0);
    const currentAmount = Number.isFinite(rawCurrent) ? Math.max(0, roundCurrency(rawCurrent)) : 0;
    const currency = normalizeGoalCurrency(newGoal?.currency);
    const rewardLabel = String(newGoal?.reward_label || '').trim().slice(0, 80);

    if (!trimmedName || targetAmount <= 0) {
      setError('Goal name and target amount greater than 0 are required.');
      return null;
    }

    if (!userId) {
      const created = {
        id: `mock-${Date.now()}`,
        ...newGoal,
        name: trimmedName,
        target_amount: targetAmount,
        current_amount: currentAmount,
        currency,
      };
      setError(null);
      goalsRef.current = [created, ...goalsRef.current];
      setGoals(goalsRef.current);
      return created;
    }

    const targetUserId = userId;
    const { data, error } = await supabase
      .from('savings_goals')
      .insert([
        {
          user_id: targetUserId,
          name: trimmedName,
          target_amount: targetAmount,
          current_amount: currentAmount,
          currency,
          priority: newGoal.priority || 'medium',
          deadline_date: newGoal.deadline_date || null,
          ...(rewardLabel ? { reward_label: rewardLabel } : {}),
        },
      ])
      .select('*')
      .single();

    if (activeUserRef.current !== targetUserId) return null;

    if (error) {
      if (rewardLabel && isMissingColumn(error)) {
        return { error: { message: 'Rewards need database migration 029. Run it, or save this goal without a reward.' } };
      }
      setError(error.message);
      return null;
    }

    const created = {
      ...data,
      target_amount: Number(data.target_amount),
      current_amount: Number(data.current_amount || 0),
      currency: normalizeGoalCurrency(data.currency || currency),
      priority: data.priority || 'medium',
    };

    setError(null);
    goalsRef.current = [created, ...goalsRef.current];
    setGoals(goalsRef.current);
    return created;
  };

  const deleteGoal = async (goalId) => {
    const targetUserId = userId;
    const deletedIndex = goalsRef.current.findIndex((g) => String(g.id) === String(goalId));
    const deletedGoal = deletedIndex >= 0 ? goalsRef.current[deletedIndex] : null;
    goalsRef.current = goalsRef.current.filter((g) => String(g.id) !== String(goalId));
    setGoals(goalsRef.current);

    const restoreDeletedGoal = () => {
      if (!deletedGoal || activeUserRef.current !== targetUserId) return;
      if (goalsRef.current.some((g) => String(g.id) === String(goalId))) return;
      const next = [...goalsRef.current];
      const insertAt = Math.min(Math.max(0, deletedIndex), next.length);
      next.splice(insertAt, 0, deletedGoal);
      goalsRef.current = next;
      setGoals(next);
    };

    if (targetUserId && isPersistedGoal(goalId)) {
      try {
        const { error } = await supabase
          .from('savings_goals')
          .delete()
          .eq('id', goalId)
          .eq('user_id', targetUserId);

        if (activeUserRef.current !== targetUserId) return false;

        if (error) {
          console.error('Failed to delete savings goal:', error);
          setError(error.message);
          restoreDeletedGoal();
          return false;
        }
      } catch (err) {
        if (activeUserRef.current !== targetUserId) return false;
        console.error('Failed to delete savings goal:', err);
        setError(err?.message || 'Could not delete this goal. Please try again.');
        restoreDeletedGoal();
        return false;
      }
    }

    if (activeUserRef.current !== targetUserId) return false;
    setError(null);
    return true;
  };

  /**
   * Celebrates a goal the first time it reaches its target. Deposits only add, so one deposit crosses the target;
   * reached_at keeps it to once after the target or the amount is edited, on any device.
   */
  const celebrateIfReached = async (goalId, amountBefore, amountAfter, targetUserId) => {
    const goal = goalsRef.current.find((g) => String(g.id) === String(goalId));
    if (!goal || goal.reached_at) return;
    const target = Number(goal.target_amount);
    if (!(target > 0) || roundCurrency(amountBefore) >= target || roundCurrency(amountAfter) < target) return;

    const reachedAt = new Date().toISOString();
    let isFirst = true;
    if (targetUserId && isPersistedGoal(goalId)) {
      const { data, error } = await supabase
        .from('savings_goals')
        .update({ reached_at: reachedAt })
        .eq('id', goalId)
        .eq('user_id', targetUserId)
        .is('reached_at', null)
        .select('id');
      // The deposit is saved, so a failure to note the date must not look like a failed deposit.
      if (error && !isMissingColumn(error)) console.warn('Failed to note that a goal was reached:', error);
      isFirst = Boolean(error) || Boolean(data?.length);
    }
    if (activeUserRef.current !== targetUserId) return;
    goalsRef.current = goalsRef.current.map((g) =>
      String(g.id) === String(goalId) ? { ...g, reached_at: reachedAt } : g,
    );
    setGoals(goalsRef.current);
    if (isFirst) setReachedGoal({ ...goal, reached_at: reachedAt });
  };

  const addDeposit = async (goalId, amount) => {
    const targetUserId = userId;
    const raw = Number(amount);
    const depositAmount = Number.isFinite(raw) ? roundCurrency(raw) : 0;
    if (depositAmount <= 0) {
      const err = new Error('Deposit amount must be greater than 0.');
      setError(err.message);
      throw err;
    }

    const applyToGoal = (delta) => {
      if (activeUserRef.current !== targetUserId) return;
      goalsRef.current = goalsRef.current.map((g) =>
        String(g.id) === String(goalId)
          ? { ...g, current_amount: Math.max(0, roundCurrency(Number(g.current_amount || 0) + delta)) }
          : g,
      );
      setGoals(goalsRef.current);
    };

    const setGoalAmount = (amountValue) => {
      if (activeUserRef.current !== targetUserId) return;
      const nextAmount = Math.max(0, roundCurrency(amountValue));
      goalsRef.current = goalsRef.current.map((g) =>
        String(g.id) === String(goalId)
          ? { ...g, current_amount: nextAmount }
          : g,
      );
      setGoals(goalsRef.current);
    };

    applyToGoal(depositAmount);

    if (!targetUserId || !isPersistedGoal(goalId)) {
      const total = Number(goalsRef.current.find((g) => String(g.id) === String(goalId))?.current_amount || 0);
      // After this call returns, so the deposit form closes before the celebration opens.
      setTimeout(() => celebrateIfReached(goalId, total - depositAmount, total, targetUserId));
      return;
    }

    let savedTotal = NaN;

    const goalKey = String(goalId);
    pendingDepositsRef.current.set(
      goalKey,
      roundCurrency((pendingDepositsRef.current.get(goalKey) || 0) + depositAmount),
    );
    const releasePending = () => {
      const remaining = roundCurrency((pendingDepositsRef.current.get(goalKey) || 0) - depositAmount);
      if (remaining > 0) {
        pendingDepositsRef.current.set(goalKey, remaining);
        return remaining;
      }
      pendingDepositsRef.current.delete(goalKey);
      return 0;
    };

    // The database adds the amount atomically, so other devices cannot overwrite it.
    // Writes also run in order so the fallback for an unmigrated database stays correct.
    const write = depositWritesRef.current.then(async () => {
      try {
        if (activeUserRef.current !== targetUserId) {
          releasePending();
          return;
        }
        const { data: newTotal, error: rpcError } = await supabase.rpc('add_savings_goal_deposit', {
          goal_id: goalId,
          deposit_amount: depositAmount,
        });
        if (activeUserRef.current !== targetUserId) {
          releasePending();
          return;
        }
        if (!rpcError) {
          const remainingPending = releasePending();
          const parsedTotal =
            newTotal === null || newTotal === undefined || newTotal === '' ? NaN : Number(newTotal);
          if (Number.isFinite(parsedTotal)) {
            setGoalAmount(parsedTotal + remainingPending);
            savedTotal = parsedTotal;
          }
          return;
        }
        if (rpcError.code !== 'PGRST202' && rpcError.code !== '42883') throw rpcError;

        const goal = goalsRef.current.find((g) => String(g.id) === goalKey);
        if (!goal) {
          throw new Error('Savings goal not found');
        }
        const remainingAfterThis = Math.max(
          0,
          roundCurrency((pendingDepositsRef.current.get(goalKey) || 0) - depositAmount),
        );
        const amountToPersist = Math.max(0, roundCurrency(goal.current_amount - remainingAfterThis));
        const { data: updatedRows, error: updateError } = await supabase
          .from('savings_goals')
          .update({ current_amount: amountToPersist })
          .eq('id', goalId)
          .eq('user_id', targetUserId)
          .select('id');
        if (updateError) throw updateError;
        if (!updatedRows?.length) {
          throw new Error('Savings goal not found');
        }
        savedTotal = amountToPersist;
        releasePending();
      } catch (err) {
        releasePending();
        applyToGoal(-depositAmount);
        throw err;
      }
    });
    depositWritesRef.current = write.catch(() => {});

    try {
      await write;
      if (activeUserRef.current === targetUserId) {
        setError(null);
      }
      if (Number.isFinite(savedTotal)) {
        // Not awaited, so the deposit form closes before the celebration opens.
        celebrateIfReached(goalId, savedTotal - depositAmount, savedTotal, targetUserId).catch((err) => {
          console.warn('Failed to note that a goal was reached:', err);
        });
      }
    } catch (updateError) {
      console.error('Failed to update savings goal deposit:', updateError);
      if (activeUserRef.current === targetUserId) {
        setError(updateError.message);
      }
      throw updateError;
    }
  };

  const isStale = ownerId !== userId;

  return {
    goals: isStale ? (userId ? [] : INITIAL_GOALS) : goals,
    loading: isStale ? Boolean(userId) : loading,
    error: isStale ? null : error,
    loadError: isStale ? null : loadError,
    addGoal,
    deleteGoal,
    addDeposit,
    reachedGoal: isStale ? null : reachedGoal,
    dismissReachedGoal: () => setReachedGoal(null),
    setGoals,
  };
}
