import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

/**
 * Load and edit the signed-in user's rows in one table. Without a user the rows live in
 * memory only, so the page still works in local mode.
 */
export default function useUserRows(table, userId, { orderBy = 'created_at', ascending = false } = {}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState(null);

  useEffect(() => {
    setRows([]);
    setError(null);
    setLoading(Boolean(userId));
    if (!userId) return undefined;

    let active = true;
    supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order(orderBy, { ascending })
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) setError(loadError.message);
        else setRows(data || []);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [table, userId, orderBy, ascending]);

  const fail = useCallback((err) => {
    setError(err?.message || `Could not save to ${table}`);
    return null;
  }, [table]);

  const add = useCallback(async (row) => {
    setError(null);
    if (!userId) {
      const created = { ...row, id: `local-${Date.now()}` };
      setRows((prev) => [created, ...prev]);
      return created;
    }
    const { data, error: saveError } = await supabase.from(table).insert([{ ...row, user_id: userId }]).select().single();
    if (saveError) return fail(saveError);
    setRows((prev) => [data, ...prev]);
    return data;
  }, [table, userId, fail]);

  const update = useCallback(async (id, patch) => {
    setError(null);
    if (userId) {
      const { error: saveError } = await supabase.from(table).update(patch).eq('id', id).eq('user_id', userId);
      if (saveError) return fail(saveError);
    }
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    return true;
  }, [table, userId, fail]);

  const remove = useCallback(async (id) => {
    setError(null);
    if (userId) {
      const { error: saveError } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId);
      if (saveError) return fail(saveError);
    }
    setRows((prev) => prev.filter((row) => row.id !== id));
    return true;
  }, [table, userId, fail]);

  /** Insert or replace the row matching `onConflict` columns (besides user_id). */
  const upsert = useCallback(async (row, onConflict) => {
    setError(null);
    const keys = onConflict.split(',').map((key) => key.trim()).filter((key) => key !== 'user_id');
    const sameKey = (existing) => keys.every((key) => existing[key] === row[key]);
    if (!userId) {
      setRows((prev) => {
        const match = prev.find(sameKey);
        return match ? prev.map((r) => (r === match ? { ...match, ...row } : r)) : [{ ...row, id: `local-${Date.now()}` }, ...prev];
      });
      return row;
    }
    const { data, error: saveError } = await supabase
      .from(table)
      .upsert([{ ...row, user_id: userId }], { onConflict })
      .select()
      .single();
    if (saveError) return fail(saveError);
    setRows((prev) => {
      const rest = prev.filter((r) => !sameKey(r));
      return [data, ...rest];
    });
    return data;
  }, [table, userId, fail]);

  return { rows, loading, error, add, update, remove, upsert, clearError: () => setError(null) };
}
