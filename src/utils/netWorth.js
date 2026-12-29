import { differenceInCalendarMonths, format, parseISO } from 'date-fns';
import { formatMonthLabel, roundCurrency } from './finance.js';

export const currentMonthKey = (now = new Date()) => format(now, 'yyyy-MM');

/** Monthly readings oldest first, as chart points. */
export function getNetWorthSeries(snapshots = []) {
  return [...(snapshots || [])]
    .filter((snapshot) => /^\d{4}-\d{2}$/.test(String(snapshot?.month || '')))
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((snapshot) => ({
      month: snapshot.month,
      label: formatMonthLabel(snapshot.month).split(' ')[0].slice(0, 3),
      netWorth: roundCurrency(Number(snapshot.net_worth) || 0),
      liquid: roundCurrency(Number(snapshot.liquid) || 0),
    }));
}

/** Change from the first reading to the last, or null with fewer than two readings. */
export function getNetWorthChange(series = []) {
  if (series.length < 2) return null;
  const first = series[0];
  const last = series[series.length - 1];
  const amount = roundCurrency(last.netWorth - first.netWorth);
  const percent = first.netWorth !== 0 ? Math.round((amount / Math.abs(first.netWorth)) * 1000) / 10 : null;
  return { amount, percent, since: first.month };
}

/**
 * How fast net worth has moved: the change since the reading before, and the average change a month
 * over up to a year of readings. Months without a reading still count toward the average.
 */
export function getNetWorthPace(series = []) {
  if (series.length < 2) return null;
  const last = series[series.length - 1];
  const monthsBetween = (point) => differenceInCalendarMonths(parseISO(`${last.month}-01`), parseISO(`${point.month}-01`));
  const from = series.find((point) => monthsBetween(point) <= 12);
  const months = monthsBetween(from);
  const previous = series[series.length - 2];
  return {
    latest: { amount: roundCurrency(last.netWorth - previous.netWorth), since: previous.month },
    average: months > 0 ? roundCurrency((last.netWorth - from.netWorth) / months) : 0,
    months,
  };
}

/**
 * Whether this month's stored reading needs refreshing to match today's totals. Readings are
 * skipped while any asset is missing an exchange rate, since the total would be wrong.
 */
export function shouldRecordNetWorth({ snapshots = [], netWorth, liquid, assetCount, missingConversionCount, now = new Date() }) {
  if (!assetCount || missingConversionCount > 0 || !Number.isFinite(netWorth)) return false;
  const stored = (snapshots || []).find((snapshot) => snapshot.month === currentMonthKey(now));
  if (!stored) return true;
  return roundCurrency(Number(stored.net_worth)) !== roundCurrency(netWorth) || roundCurrency(Number(stored.liquid)) !== roundCurrency(liquid);
}
