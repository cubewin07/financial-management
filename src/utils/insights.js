import { addDays, differenceInCalendarDays, format, getISODay, max, parseISO, startOfDay, subDays } from 'date-fns';
import { createOneOffTest, formatCurrency, getWeekdayAverages, isRecurringExpense, roundCurrency } from './finance.js';
import { getIncomeForMonth } from './incomeLog.js';
import { normalizeMerchant } from './merchantMemory.js';
import { previousMonthKey } from './monthReport.js';
import { getBillKey, getRepeatingBills } from './repeatingBills.js';

const monthOf = (value) => String(value || '').slice(0, 7);
const dayOf = (value) => Number(String(value || '').slice(8, 10));
const amountOf = (item) => Number(item?.amount) || 0;

/**
 * Where the money goes by name: purchases whose descriptions share a merchant are added together,
 * biggest total first. `label` is the most recent wording. Subscriptions are left out, since they
 * have their own page, and so are expenses without a description.
 */
export function getTopPlaces(expenses = [], limit = Infinity) {
  const places = new Map();
  for (const expense of expenses || []) {
    const label = String(expense?.note || '').trim();
    const key = normalizeMerchant(label) || label.toLowerCase();
    if (!key || isRecurringExpense(expense) || !(amountOf(expense) > 0)) continue;
    const place = places.get(key) || { key, label, category: expense.category || 'Other', total: 0, count: 0, lastDate: '' };
    place.total += amountOf(expense);
    place.count += 1;
    const date = String(expense.date || '').slice(0, 10);
    if (date >= place.lastDate) Object.assign(place, { lastDate: date, label, category: expense.category || 'Other' });
    places.set(key, place);
  }
  return [...places.values()]
    .map((place) => ({ ...place, total: roundCurrency(place.total), average: roundCurrency(place.total / place.count) }))
    .sort((a, b) => b.total - a.total || b.count - a.count)
    .slice(0, limit);
}

/** The finished months before `currentMonth`, newest first, no earlier than the first with spending. */
function getFinishedMonths(expenses, currentMonth, count) {
  const first = (expenses || []).map((expense) => monthOf(expense?.date)).filter(Boolean).sort()[0];
  const months = [];
  for (let key = previousMonthKey(currentMonth); first && key >= first && months.length < count; key = previousMonthKey(key)) months.push(key);
  return months;
}

/**
 * A month-end estimate for each category: what is spent so far plus what usually still follows after
 * this day, averaged over the last `count` finished months. `usualByNow` is the usual amount by today
 * and `usual` the usual whole month. Categories with no spending yet but a usual amount are included.
 * With `monthlyBudget`, large one-off purchases in those months are left out, since a laptop bought last
 * month says nothing about this one. Empty without a finished month to learn from.
 */
export function getCategoryOutlook({ monthExpenses = [], allExpenses = [], monthlyBudget = 0, now = new Date(), count = 3 } = {}) {
  const months = getFinishedMonths(allExpenses, format(now, 'yyyy-MM'), count);
  if (months.length === 0) return {};
  const today = now.getDate();
  const isLarge = createOneOffTest(allExpenses, monthlyBudget, now);
  const bills = new Set(getRepeatingBills(allExpenses, { now }).map((bill) => bill.key));
  const isOneOff = (expense) => isLarge(expense) && !isRecurringExpense(expense) && !bills.has(getBillKey(expense?.note));
  const outlook = {};
  const entry = (name) => (outlook[name] ||= { spent: 0, usualByNow: 0, usual: 0 });
  for (const expense of monthExpenses || []) entry(expense?.category || 'Other').spent += amountOf(expense);
  for (const expense of allExpenses || []) {
    if (!months.includes(monthOf(expense?.date)) || isOneOff(expense)) continue;
    const item = entry(expense.category || 'Other');
    item.usual += amountOf(expense) / months.length;
    if (dayOf(expense.date) <= today) item.usualByNow += amountOf(expense) / months.length;
  }
  return Object.fromEntries(
    Object.entries(outlook).map(([name, { spent, usualByNow, usual }]) => [
      name,
      {
        spent: roundCurrency(spent),
        usualByNow: roundCurrency(usualByNow),
        usual: roundCurrency(usual),
        projected: roundCurrency(spent + Math.max(0, usual - usualByNow)),
      },
    ]),
  );
}

/** Whether an outlook is clearly past a limit. Ten percent of leeway, since it is only an estimate. */
export const isLikelyOver = (projected, limit) => limit > 0 && projected > limit * 1.1;

/**
 * Money in against money out for the last `count` months, oldest first, starting from the first month
 * with income logged. `rate` is the share of income kept, in percent, or null without income.
 */
export function getCashFlow({ expenses = [], incomeEntries = [], currentMonth, count = 6 }) {
  const firstIncome = (incomeEntries || []).map((item) => monthOf(item?.received_on)).filter(Boolean).sort()[0];
  if (!firstIncome) return [];
  const spentBy = {};
  for (const expense of expenses || []) {
    const key = monthOf(expense?.date);
    spentBy[key] = (spentBy[key] || 0) + amountOf(expense);
  }
  const months = [];
  for (let key = currentMonth; months.length < count && key >= firstIncome; key = previousMonthKey(key)) months.unshift(key);
  return months.map((month) => {
    const income = getIncomeForMonth(incomeEntries, month);
    const spent = roundCurrency(spentBy[month] || 0);
    const kept = roundCurrency(income - spent);
    return {
      month,
      label: format(parseISO(`${month}-01`), 'MMM'),
      income,
      spent,
      kept,
      rate: income > 0 ? Math.round((kept / income) * 100) : null,
      isCurrent: month === currentMonth,
    };
  });
}

/** Share of income kept over the finished months in `cashFlow`, or null when none has income. */
export function getSavingsRate(cashFlow = []) {
  const finished = cashFlow.filter((month) => !month.isCurrent && month.income > 0);
  if (finished.length === 0) return null;
  const income = finished.reduce((sum, month) => sum + month.income, 0);
  const kept = finished.reduce((sum, month) => sum + month.kept, 0);
  return { rate: Math.round((kept / income) * 100), months: finished.length, average: roundCurrency(kept / finished.length) };
}

/** Days with and without everyday spending in a month, up to `through` (a day of the month). */
export function getSpendingDays(expenses = [], through) {
  const days = new Set(
    (expenses || []).filter((expense) => !isRecurringExpense(expense) && amountOf(expense) > 0).map((expense) => dayOf(expense.date)),
  );
  const spending = [...days].filter((day) => day >= 1 && day <= through).length;
  return { spending, free: Math.max(0, through - spending) };
}

/**
 * What is usually spent in a month by a given day, averaged over the `count` months before `month`
 * ('yyyy-MM'). Null when there is no earlier month to compare with.
 */
export function getUsualSpendBy({ expenses = [], month, throughDay = 31, count = 3 }) {
  const months = getFinishedMonths(expenses, month, count);
  if (months.length === 0) return null;
  const total = (expenses || [])
    .filter((expense) => months.includes(monthOf(expense?.date)) && dayOf(expense.date) <= throughDay)
    .reduce((sum, expense) => sum + amountOf(expense), 0);
  return roundCurrency(total / months.length);
}

/** Average spent a month over the last `count` finished months, or null before the first one ends. */
export function getAverageMonthlySpend({ expenses = [], currentMonth, count = 3 }) {
  const months = getFinishedMonths(expenses, currentMonth, count);
  if (months.length === 0) return null;
  const total = (expenses || []).filter((expense) => months.includes(monthOf(expense?.date))).reduce((sum, expense) => sum + amountOf(expense), 0);
  return { average: roundCurrency(total / months.length), months: months.length };
}

/**
 * The most recent price change of each running subscription, largest yearly effect first. Compared in
 * the budget currency at today's rate, and only between prices billed in the same currency, so an
 * exchange rate moving is never reported as a price change.
 */
export function getPriceChanges(subscriptions = []) {
  return (subscriptions || [])
    .filter((sub) => sub && sub.active !== false && !sub.conversion_missing)
    .flatMap((sub) => {
      const last = [...(sub.price_history || [])].filter((price) => price?.until).sort((a, b) => b.until.localeCompare(a.until))[0];
      const before = Number(last?.amount);
      const after = Number(sub.amount);
      if (!(before > 0) || !(after > 0) || before === after) return [];
      if ((last.currency || sub.currency) !== sub.currency) return [];
      const change = (Number(sub.base_amount ?? sub.amount) * (after - before)) / after;
      return [{
        id: sub.id,
        name: sub.label || sub.name,
        before,
        after,
        currency: sub.currency,
        percent: Math.round(((after - before) / before) * 100),
        perYear: roundCurrency(change * (sub.frequency === 'weekly' ? 52 : 12)),
        since: last.until,
      }];
    })
    .sort((a, b) => Math.abs(b.perYear) - Math.abs(a.perYear));
}

/** What you are owed and owe over every open split, with how many days the oldest one has waited. */
export function getSplitSummary(splits = [], now = new Date()) {
  const byPerson = new Map();
  for (const split of splits || []) {
    const name = String(split?.person || '').trim().toLowerCase();
    if (!name || split.settled_at) continue;
    const entry = byPerson.get(name) || { balance: 0, oldest: null };
    entry.balance += amountOf(split);
    const date = String(split.date || '').slice(0, 10);
    if (date && (!entry.oldest || date < entry.oldest)) entry.oldest = date;
    byPerson.set(name, entry);
  }
  const open = [...byPerson.entries()].map(([name, entry]) => ({ name, ...entry, balance: roundCurrency(entry.balance) })).filter((entry) => entry.balance !== 0);
  const waited = Object.fromEntries(
    open.map(({ name, oldest }) => [name, oldest ? Math.max(0, differenceInCalendarDays(now, parseISO(oldest))) : 0]),
  );
  const owedToYou = roundCurrency(open.reduce((sum, { balance }) => sum + Math.max(0, balance), 0));
  const youOwe = roundCurrency(open.reduce((sum, { balance }) => sum + Math.max(0, -balance), 0));
  return { owedToYou, youOwe, net: roundCurrency(owedToYou - youOwe), waited, longestWait: Math.max(0, ...Object.values(waited)) };
}

/** "$18 to $24", the likely month-end range in words, or '' when there is too little history. */
export function describeRange(range, currency) {
  return range ? `${formatCurrency(range.low, currency)} to ${formatCurrency(range.high, currency)}` : '';
}

/**
 * The last seven days of everyday spending, oldest first, each beside what that weekday usually costs.
 * "Usually" is the average over up to twelve earlier weeks, and is null with less than two of them.
 * Bills are left out, also the ones entered by hand each month: rent would drown out everything else.
 */
export function getWeekSummary({ expenses = [], now = new Date() } = {}) {
  const bills = new Set(getRepeatingBills(expenses, { now }).map((bill) => bill.key));
  const everyday = (expenses || []).filter((expense) => !isRecurringExpense(expense) && expense?.date && !bills.has(getBillKey(expense.note)));
  const today = startOfDay(now);
  const start = subDays(today, 6);
  const first = everyday.map((expense) => String(expense.date).slice(0, 10)).sort()[0];
  const historyEnd = subDays(start, 1);
  const historyStart = first ? max([subDays(historyEnd, 83), parseISO(first)]) : null;
  const historyDays = historyStart ? differenceInCalendarDays(historyEnd, historyStart) + 1 : 0;
  const inRange = (from, to) => {
    const [a, b] = [format(from, 'yyyy-MM-dd'), format(to, 'yyyy-MM-dd')];
    return everyday.filter((expense) => String(expense.date).slice(0, 10) >= a && String(expense.date).slice(0, 10) <= b);
  };
  const usual =
    historyDays >= 14
      ? getWeekdayAverages(inRange(historyStart, historyEnd), { start: format(historyStart, 'yyyy-MM-dd'), end: format(historyEnd, 'yyyy-MM-dd') })
      : null;
  const recent = inRange(start, today);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    const key = format(date, 'yyyy-MM-dd');
    return {
      date: key,
      weekday: format(date, 'EEE'),
      isToday: index === 6,
      total: roundCurrency(recent.filter((expense) => String(expense.date).slice(0, 10) === key).reduce((sum, expense) => sum + amountOf(expense), 0)),
      usual: usual ? usual[getISODay(date) - 1].average : null,
    };
  });
  const total = roundCurrency(days.reduce((sum, day) => sum + day.total, 0));
  const usualTotal = usual ? roundCurrency(days.reduce((sum, day) => sum + day.usual, 0)) : null;
  return { days, total, usualTotal, change: usualTotal === null ? null : roundCurrency(total - usualTotal), count: recent.length };
}
