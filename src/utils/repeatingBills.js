import { addMonths, differenceInCalendarDays, format, parseISO, subMonths } from 'date-fns';
import { isRecurringExpense, roundCurrency } from './finance.js';
import { normalizeMerchant } from './merchantMemory.js';

const MIN_CHARGES = 3;
const MAX_CHARGES = 6; // how far back a bill's habits are read
const DAYS_ADRIFT = 3; // a due date moves a little around weekends and holidays
const MAX_AMOUNT_RATIO = 2.5; // a power bill doubles in winter; a shop varies far more
const DAYS_LATE = 10; // after this long without a charge the bill has probably stopped
const STEADY_SPREAD = 0.05;

const amountOf = (item) => Number(item?.amount) || 0;
const dateOf = (item) => String(item?.date || '').slice(0, 10);

/** What ties charges from the same biller together, however the description is written. */
export const getBillKey = (name) => normalizeMerchant(name) || String(name || '').trim().toLowerCase();

/** The latest charges that each fall about a month apart, newest first. */
function getMonthlyRun(charges) {
  const last = parseISO(dateOf(charges[0]));
  const run = [];
  for (const charge of charges.slice(0, MAX_CHARGES)) {
    if (Math.abs(differenceInCalendarDays(parseISO(dateOf(charge)), subMonths(last, run.length))) > DAYS_ADRIFT) break;
    run.push(charge);
  }
  return run;
}

/**
 * Bills typed in by hand every month, like power or rent: the same description about a month apart, at
 * least three times running and up to now. `amount` is the middle of the last three, `next` the day the
 * next one is expected ('yyyy-MM-dd', which may be a few days ago), `steady` whether it barely changes
 * and `tracked` whether a running subscription already covers it. Largest first.
 */
export function getRepeatingBills(expenses = [], { subscriptions = [], now = new Date() } = {}) {
  const groups = new Map();
  for (const expense of expenses || []) {
    const key = getBillKey(expense?.note);
    if (!key || !dateOf(expense) || isRecurringExpense(expense) || !(amountOf(expense) > 0)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(expense);
  }
  const running = new Set(
    (subscriptions || []).filter((sub) => sub && sub.active !== false).map((sub) => getBillKey(sub.label || sub.service_name || sub.name)),
  );

  const bills = [];
  for (const [key, charges] of groups) {
    if (charges.length < MIN_CHARGES) continue;
    charges.sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
    const run = getMonthlyRun(charges);
    if (run.length < MIN_CHARGES) continue;
    const amounts = run.map(amountOf);
    const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
    if (high > low * MAX_AMOUNT_RATIO) continue;
    const next = addMonths(parseISO(dateOf(run[0])), 1);
    if (differenceInCalendarDays(now, next) > DAYS_LATE) continue;
    const amount = roundCurrency(amounts.slice(0, 3).sort((a, b) => a - b)[1]);
    bills.push({
      key,
      name: String(run[0].note).trim(),
      category: run[0].category || 'Other',
      amount,
      low: roundCurrency(low),
      high: roundCurrency(high),
      steady: high - low <= amount * STEADY_SPREAD,
      next: format(next, 'yyyy-MM-dd'),
      charges: run.length,
      tracked: running.has(key),
    });
  }
  return bills.sort((a, b) => b.amount - a.amount);
}
