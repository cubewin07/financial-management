import { ListOrdered } from 'lucide-react';
import InsightCard from '../ui/InsightCard';
import { formatCurrency } from '../../utils/finance';

export default function TransactionVerdict({ expenses = [], defaultCurrency = 'NZD' }) {
  const amounts = expenses.map((expense) => Number(expense?.amount) || 0).sort((a, b) => b - a);
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (total <= 0) return null;

  const top5 = amounts.slice(0, 5).reduce((sum, amount) => sum + amount, 0);
  const top5Percent = Math.round((top5 / total) * 100);
  const middle = Math.floor(amounts.length / 2);
  const median = amounts.length % 2 ? amounts[middle] : (amounts[middle - 1] + amounts[middle]) / 2;
  const money = (value) => formatCurrency(value, defaultCurrency);
  // With five or fewer transactions, the top 5 are always 100%, which says nothing about concentration.
  const hasEnoughData = amounts.length > 5;

  return (
    <InsightCard
      label="How your spending is spread"
      icon={ListOrdered}
      headline={
        hasEnoughData
          ? `Your five biggest expenses make up ${top5Percent}% of spending`
          : `${amounts.length} expense${amounts.length === 1 ? '' : 's'} so far, ${money(total)} in total`
      }
      advice={
        !hasEnoughData
          ? 'With more than five expenses this will show how much the biggest ones matter.'
          : top5Percent >= 60
            ? 'A few large items drive the total. Questioning one of those saves more than trimming small ones.'
            : 'Spending is spread over many smaller items, so everyday habits matter more than any single purchase.'
      }
      figures={hasEnoughData ? [{ label: 'Top five', value: money(top5) }, { label: 'Typical expense', value: money(median) }] : []}
    />
  );
}
