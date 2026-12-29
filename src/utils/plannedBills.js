import { differenceInCalendarDays, endOfMonth, format, parseISO, startOfDay } from 'date-fns';
import { roundCurrency } from './finance.js';

/** Unpaid bills soonest first, each with `daysUntil` (negative when overdue). */
export function sortPlannedBills(bills = [], now = new Date()) {
  const today = startOfDay(now);
  return (bills || [])
    .filter((bill) => bill?.due_date)
    .map((bill) => ({ ...bill, daysUntil: differenceInCalendarDays(parseISO(String(bill.due_date).slice(0, 10)), today) }))
    .sort((a, b) => a.daysUntil - b.daysUntil);
}

/**
 * What unpaid bills still take out of this month: everything due by month end, overdue ones
 * included, since they have not been paid yet.
 */
export function getPlannedBillsDueThisMonth(bills = [], now = new Date()) {
  const monthEnd = format(endOfMonth(now), 'yyyy-MM-dd');
  const due = (bills || []).filter((bill) => bill?.due_date && String(bill.due_date).slice(0, 10) <= monthEnd);
  return {
    count: due.length,
    total: roundCurrency(due.reduce((sum, bill) => sum + (Number(bill.amount) || 0), 0)),
  };
}

const REMIND_DAYS = 7;

/** Unpaid bills worth a reminder: overdue, or due within a week. */
export const getBillReminders = (bills = [], now = new Date()) => sortPlannedBills(bills, now).filter((bill) => bill.daysUntil <= REMIND_DAYS);

export function describeDue(daysUntil) {
  if (daysUntil < -1) return `${-daysUntil} days overdue`;
  if (daysUntil === -1) return 'Due yesterday';
  if (daysUntil === 0) return 'Due today';
  if (daysUntil === 1) return 'Due tomorrow';
  return `Due in ${daysUntil} days`;
}
