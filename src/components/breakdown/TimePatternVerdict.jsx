import { CalendarDays } from 'lucide-react';
import InsightCard from '../ui/InsightCard';
import { formatCurrency, getWeekdayAverages, getWeekdayVsWeekendSplit } from '../../utils/finance';

const FULL_DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

export default function TimePatternVerdict({ expenses = [], defaultCurrency = 'NZD', range = null }) {
  const money = (value) => formatCurrency(value, defaultCurrency);
  const days = getWeekdayAverages(expenses, range);
  const split = getWeekdayVsWeekendSplit(expenses, range);

  // The chart below already says there is nothing to show.
  if (!days.some((day) => day.total > 0)) return null;

  const peak = [...days].sort((a, b) => b.average - a.average)[0];
  // Per-day rates use the days that have actually passed in the period (0 days stays 0)
  const weekdayDays = split.weekdayDays ?? 5;
  const weekendDays = split.weekendDays ?? 2;
  const weekdayRate = weekdayDays > 0 ? split.weekdayTotal / weekdayDays : 0;
  const weekendRate = weekendDays > 0 ? split.weekendTotal / weekendDays : 0;

  let advice = 'Weekends and weekdays cost you about the same per day.';
  if (weekendDays === 0 || split.weekendTotal === 0) {
    advice = 'Everything so far was spent on weekdays.';
  } else if (weekdayRate === 0) {
    advice = 'Everything so far was spent at the weekend.';
  } else if (weekendRate >= weekdayRate * 1.15) {
    advice = `A weekend day costs ${(weekendRate / weekdayRate).toFixed(1)} times a weekday. A weekend limit would make the biggest difference.`;
  } else if (weekdayRate >= weekendRate * 1.15) {
    advice = `A weekday costs ${(weekdayRate / weekendRate).toFixed(1)} times a weekend day, so weekday habits are the place to look for savings.`;
  }

  return (
    <InsightCard
      label="Spending patterns"
      icon={CalendarDays}
      headline={`${FULL_DAY_NAMES[peak.day]}s cost you the most, ${money(peak.average)} on average`}
      advice={advice}
      figures={[
        { label: 'Weekday', value: money(weekdayRate), unit: 'a day' },
        { label: 'Weekend', value: money(weekendRate), unit: 'a day' },
      ]}
    />
  );
}
