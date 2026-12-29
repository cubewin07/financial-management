import { endOfMonth, format, isValid, parseISO } from 'date-fns';
import { isRecurringExpense, roundCurrency, sortExpenses } from './finance.js';
import { normalizeMerchant } from './merchantMemory.js';

export const EMPTY_TRANSACTION_FILTERS = { query: '', category: 'all', from: '', to: '', min: '', max: '' };

export const TRANSACTION_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'largest', label: 'Largest amount' },
  { value: 'smallest', label: 'Smallest amount' },
];

const toNumberOrNull = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

/**
 * Filters expenses by free text (note, category, or another spelling of the same place), category, an inclusive date range
 * (yyyy-MM-dd strings) and an inclusive amount range. Empty filters match everything.
 */
export function filterTransactions(expenses = [], filters = {}) {
  const query = String(filters.query || '').trim().toLowerCase();
  const place = normalizeMerchant(query);
  const category = filters.category && filters.category !== 'all' ? filters.category : null;
  const from = filters.from || null;
  const to = filters.to || null;
  const min = toNumberOrNull(filters.min);
  const max = toNumberOrNull(filters.max);

  return (expenses || []).filter((expense) => {
    const amount = Number(expense?.amount) || 0;
    const date = String(expense?.date || '').slice(0, 10);
    if (category && expense?.category !== category) return false;
    if (from && date < from) return false;
    if (to && date > to) return false;
    if (min !== null && amount < min) return false;
    if (max !== null && amount > max) return false;
    if (query) {
      const haystack = `${expense?.note || ''} ${expense?.item || ''} ${expense?.category || ''}`.toLowerCase();
      if (!haystack.includes(query) && !(place && normalizeMerchant(expense?.note) === place)) return false;
    }
    return true;
  });
}

const isDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
const isAmount = (value) => value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;

/** Reads filters from the page address, ignoring anything that isn't a usable value. */
export function readTransactionFilters(params) {
  const get = (key) => params.get(key) || '';
  return {
    query: get('q'),
    category: get('category') || 'all',
    from: isDateKey(get('from')) ? get('from') : '',
    to: isDateKey(get('to')) ? get('to') : '',
    min: isAmount(get('min')) ? get('min') : '',
    max: isAmount(get('max')) ? get('max') : '',
  };
}

/** The address parameters for a set of filters, leaving out the ones that are not set. */
export function writeTransactionFilters(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ q: filters.query, category: filters.category, from: filters.from, to: filters.to, min: filters.min, max: filters.max })) {
    if (value && value !== 'all') params.set(key, value);
  }
  return params;
}

/** First and last day of a month ('yyyy-MM') as filter dates. */
export function getMonthDateRange(month) {
  return { from: `${month}-01`, to: format(endOfMonth(parseISO(`${month}-01`)), 'yyyy-MM-dd') };
}

/** The month ('yyyy-MM') a date range covers exactly, or null. */
export function getMonthOfDateRange(from, to) {
  if (!isDateKey(from || '') || !isDateKey(to || '')) return null;
  const month = from.slice(0, 7);
  const range = getMonthDateRange(month);
  return range.from === from && range.to === to ? month : null;
}

/** Address of the transactions page for a category, a month or date range, a search, or any mix of them. */
export function getTransactionsPath({ category = 'all', month = null, query = '', from = '', to = '' } = {}) {
  const search = writeTransactionFilters({ query, category, from, to, ...(month ? getMonthDateRange(month) : {}) }).toString();
  return search ? `/transactions?${search}` : '/transactions';
}

export function sortTransactions(expenses = [], sort = 'newest') {
  if (sort === 'largest') return [...expenses].sort((a, b) => Number(b.amount) - Number(a.amount));
  if (sort === 'smallest') return [...expenses].sort((a, b) => Number(a.amount) - Number(b.amount));
  const newest = sortExpenses(expenses);
  return sort === 'oldest' ? newest.reverse() : newest;
}

export function summarizeTransactions(expenses = []) {
  const total = roundCurrency(expenses.reduce((sum, expense) => sum + (Number(expense?.amount) || 0), 0));
  return { count: expenses.length, total };
}

// RFC 4180 quoting; a leading = + - @ tab or CR is prefixed so spreadsheets don't run it as a formula.
export function escapeCsvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows = [], columns = []) {
  const header = columns.map((column) => escapeCsvCell(column.label)).join(',');
  const body = rows.map((row) => columns.map((column) => escapeCsvCell(column.value(row))).join(','));
  return [header, ...body].join('\r\n');
}

export function buildTransactionsCsv(expenses = [], currency = 'NZD') {
  return toCsv(expenses, [
    { label: 'Date', value: (e) => String(e.date || '').slice(0, 10) },
    { label: 'Description', value: (e) => e.note || e.item || '' },
    { label: 'Category', value: (e) => e.category || '' },
    { label: `Amount (${currency})`, value: (e) => roundCurrency(Number(e.amount) || 0).toFixed(2) },
    { label: 'Type', value: (e) => (isRecurringExpense(e) ? 'Subscription' : 'Expense') },
  ]);
}

/** Saves text as a file through a temporary link. Browser only. */
export function downloadTextFile(filename, text, mimeType = 'text/csv;charset=utf-8') {
  // The BOM lets Excel detect UTF-8 so names with accents survive.
  const blob = new Blob([`\uFEFF${text}`], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
