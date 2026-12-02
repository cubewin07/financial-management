import { format, subMonths } from 'date-fns';
import { roundCurrency } from './finance.js';

const monthOf = (entry) => String(entry?.received_on || '').slice(0, 7);

/** Income received in one month ('yyyy-MM'). */
export function getIncomeForMonth(entries = [], monthKey) {
  return roundCurrency(
    (entries || []).filter((entry) => monthOf(entry) === monthKey).reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0),
  );
}

/**
 * Received vs expected income for the last `months` months, oldest first. `expected` is the
 * monthly income the budget is built on.
 */
export function getIncomeHistory(entries = [], expected = 0, { months = 6, now = new Date() } = {}) {
  return Array.from({ length: months }, (_, i) => {
    const key = format(subMonths(now, months - 1 - i), 'yyyy-MM');
    const received = getIncomeForMonth(entries, key);
    return { month: key, received, expected: roundCurrency(expected), difference: roundCurrency(received - expected) };
  });
}

/** Entries newest first. */
export function sortIncomeEntries(entries = []) {
  return [...(entries || [])].sort(
    (a, b) => String(b.received_on).localeCompare(String(a.received_on)) || String(b.created_at || '').localeCompare(String(a.created_at || '')),
  );
}
