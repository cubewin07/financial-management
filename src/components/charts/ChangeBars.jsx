import { formatCurrency } from '../../utils/finance';

/** Change per category around a centre line: more spending to the right, less to the left. */
export default function ChangeBars({ items = [], currency = 'NZD' }) {
  const max = Math.max(...items.map((item) => Math.abs(item.change)), 1);
  return (
    <ul className="space-y-2.5">
      {items.map((item) => {
        const up = item.change > 0;
        const width = `${(Math.abs(item.change) / max) * 50}%`;
        return (
          <li key={item.name} className="grid grid-cols-[6.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm">
            <span className="truncate text-[var(--on-surface)]">{item.name}</span>
            <span className="relative h-3" aria-hidden="true">
              <span className="absolute left-1/2 -top-1.5 -bottom-1.5 w-px bg-white/20" />
              <span
                className={`absolute inset-y-0 ${up ? 'left-1/2 rounded-r bg-amber-400' : 'right-1/2 rounded-l bg-[#5fae8c]'}`}
                style={{ width }}
              />
            </span>
            <span className="text-right tabular-nums font-semibold text-[var(--on-surface)]">
              {up ? '+' : '−'}
              {formatCurrency(Math.abs(item.change), currency)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
