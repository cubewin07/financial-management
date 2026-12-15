import { isRecurringExpense } from './finance.js';

// Words that bank statements and receipts add around the actual merchant name.
const NOISE = new Set([
  'pos', 'eftpos', 'visa', 'debit', 'credit', 'purchase', 'card', 'payment', 'contactless', 'paywave',
  'nz', 'nzl', 'ltd', 'limited', 'the', 'and', 'co', 'inc', 'store', 'online', 'transaction',
]);

/** Lowercase merchant key: the first two meaningful words, with numbers and punctuation dropped. */
export function normalizeMerchant(text = '') {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !NOISE.has(word));
  return words.slice(0, 2).join(' ');
}

/**
 * What each description has been filed under before. Subscription rows are skipped; their
 * category comes from the subscription itself.
 */
export function buildMerchantMemory(expenses = []) {
  const memory = new Map();
  for (const expense of expenses || []) {
    if (isRecurringExpense(expense)) continue;
    const label = String(expense?.note || '').trim();
    const key = normalizeMerchant(label);
    if (!key || !expense?.category) continue;
    const entry = memory.get(key) || { key, label, count: 0, categories: {}, lastDate: '' };
    entry.count += 1;
    entry.categories[expense.category] = (entry.categories[expense.category] || 0) + 1;
    const date = String(expense.date || '');
    if (date >= entry.lastDate) {
      entry.lastDate = date;
      entry.label = label;
    }
    memory.set(key, entry);
  }
  return memory;
}

function topCategory(entry) {
  const [category, hits] = Object.entries(entry.categories).sort((a, b) => b[1] - a[1])[0] || [];
  return category ? { category, hits } : null;
}

/**
 * The category this description is usually filed under, or null when there is no history or
 * past entries disagree (the winner needs at least 60% of them). Falls back to the first word
 * so "Countdown Ponsonby" learns from "Countdown weekly shop".
 */
export function suggestCategory(memory, text) {
  const key = normalizeMerchant(text);
  if (!key || !memory) return null;
  let entries = memory.has(key) ? [memory.get(key)] : [];
  if (entries.length === 0) {
    const first = key.split(' ')[0];
    entries = [...memory.values()].filter((entry) => entry.key.split(' ')[0] === first);
  }
  if (entries.length === 0) return null;
  const merged = { categories: {}, count: 0 };
  for (const entry of entries) {
    merged.count += entry.count;
    for (const [category, hits] of Object.entries(entry.categories)) {
      merged.categories[category] = (merged.categories[category] || 0) + hits;
    }
  }
  const top = topCategory(merged);
  if (!top || top.hits / merged.count < 0.6) return null;
  return { category: top.category, count: merged.count };
}

/** Most used descriptions, optionally narrowed to ones containing the typed text. */
export function getFrequentMerchants(memory, query = '', limit = 5) {
  if (!memory) return [];
  const needle = String(query).trim().toLowerCase();
  return [...memory.values()]
    .filter((entry) => entry.count >= 2 || needle)
    .filter((entry) => !needle || (entry.label.toLowerCase().includes(needle) && entry.label.toLowerCase() !== needle))
    .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate))
    .slice(0, limit)
    .map((entry) => ({ label: entry.label, category: topCategory(entry)?.category || null, count: entry.count }));
}
