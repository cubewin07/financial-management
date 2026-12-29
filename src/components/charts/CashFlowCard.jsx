import { formatCurrency } from '../../utils/finance';
import { getSavingsRate } from '../../utils/insights';
import CardHeader from '../ui/CardHeader';
import CashFlowChart from './CashFlowChart';

/** Money in and out by month, with the share of income usually kept as the headline. Hidden without income. `bare` drops the card around it. */
export default function CashFlowCard({ cashFlow = [], currency = 'NZD', bare = false }) {
  if (cashFlow.length === 0) return null;
  const usual = getSavingsRate(cashFlow);
  let title = 'Money in and out';
  let eyebrow = 'A finished month of income will show how much you keep';
  if (usual) {
    title = usual.rate >= 0 ? `You keep ${usual.rate}% of what comes in` : `You spend ${-usual.rate}% more than comes in`;
    eyebrow = `${formatCurrency(Math.abs(usual.average), currency)} ${usual.average >= 0 ? 'left over' : 'short'} a month, over ${usual.months} finished month${usual.months === 1 ? '' : 's'} with income`;
  }
  return (
    <section className={bare ? '' : 'glass-card p-4 sm:p-6'} aria-label="Money in and out">
      <CardHeader title={title} eyebrow={eyebrow} />
      <CashFlowChart data={cashFlow} currency={currency} />
    </section>
  );
}
