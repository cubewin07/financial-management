import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';
import { sortExpenses, roundCurrency, getLocalDateString } from '../utils/finance.js';

const EXPENSE_COLUMNS = 'id,user_id,amount,category,date,note,created_at';

/**
 * The signed-in user's expenses. State is tagged with its owner, so after an account switch
 * nothing from the previous user is shown, and their late responses are ignored.
 */
export default function useExpenses({ userId }) {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ownerId, setOwnerId] = useState(userId);
  const activeUserRef = useRef(userId);
  activeUserRef.current = userId;

  useEffect(() => {
    setOwnerId(userId);
    setExpenses([]);
    setError('');
    setLoading(Boolean(userId));
    if (!userId) return;

    let isMounted = true;

    const loadExpenses = async () => {
      try {
        const { data, error: fetchError } = await supabase
          .from('expenses')
          .select(EXPENSE_COLUMNS)
          .eq('user_id', userId)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false });

        if (!isMounted) return;

        if (fetchError) {
          setError(fetchError.message);
          return;
        }

        const normalized = (data || []).map((expense) => ({
          ...expense,
          amount: Number.isFinite(Number(expense.amount)) ? Number(expense.amount) : 0,
          note: expense.note || '',
        }));

        setExpenses(sortExpenses(normalized));
      } catch (err) {
        if (!isMounted) return;
        setError(err.message || 'Unable to load expenses');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadExpenses();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const addExpenses = async (expenseOrExpenses) => {
    const expensesArray = Array.isArray(expenseOrExpenses) ? expenseOrExpenses : [expenseOrExpenses];

    if (!userId) {
      const msg = 'Sign in before adding an expense.';
      setError(msg);
      throw new Error(msg);
    }

    const rowsToInsert = expensesArray.map((expense) => {
      const rawAmount = Number(expense?.amount);
      const amount = Number.isFinite(rawAmount) ? roundCurrency(rawAmount) : 0;
      const category = String(expense?.category || '').trim();
      if (amount <= 0 || !category) {
        const msg = 'Expense amount greater than 0 and category are required.';
        setError(msg);
        throw new Error(msg);
      }

      return {
        user_id: userId,
        amount,
        category,
        date: (expense.date && expense.date !== 'Today') ? expense.date : getLocalDateString(),
        note: expense.note?.trim() || null,
      };
    });

    const { data, error: insertError } = await supabase
      .from('expenses')
      .insert(rowsToInsert)
      .select(EXPENSE_COLUMNS);

    if (insertError) {
      if (activeUserRef.current === userId) setError(insertError.message);
      throw insertError;
    }

    const normalized = (data || []).map((row) => ({
      ...row,
      amount: Number(row.amount),
      note: row.note || '',
    }));

    if (activeUserRef.current === userId) {
      setExpenses((current) => sortExpenses([...normalized, ...current]));
      setError('');
    }
    return normalized;
  };

  const deleteExpense = async (expenseId) => {
    if (!userId) {
      setError('Sign in before deleting an expense.');
      return false;
    }

    const { error: deleteError } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('user_id', userId);

    if (activeUserRef.current !== userId) return false;

    if (deleteError) {
      setError(deleteError.message);
      return false;
    }

    setExpenses((current) => current.filter((expense) => expense.id !== expenseId));
    setError('');
    return true;
  };

  const isStale = ownerId !== userId;

  return {
    expenses: isStale ? [] : expenses,
    loading: isStale || loading,
    error: isStale ? '' : error,
    addExpenses,
    deleteExpense,
  };
}
