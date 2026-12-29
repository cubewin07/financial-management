import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/finance';
import CardHeader from '../ui/CardHeader';

/**
 * How the forecast halfway through each finished month (from getForecastRecord) compared with what the
 * month came to: the likely range as a band, the forecast as a line on it and the result as a dot.
 */
export default function ForecastRecord({ record, currency = 'NZD' }) {
  if (!record) return null;
  const { months, averageMiss, over } = record;
  const money = (value) => formatCurrency(value, currency);
  const values = months.flatMap((row) => [row.forecast, row.actual, row.range?.low, row.range?.high]).filter(Number.isFinite);
  const span = Math.max(...values) - Math.min(...values) || 1;
  const min = Math.max(0, Math.min(...values) - span * 0.05);
  const max = Math.max(...values) + span * 0.05;
  const at = (value) => ((value - min) / (max - min || 1)) * 100;
  const ranged = months.filter((row) => row.range);
  const inside = ranged.filter((row) => row.inRange).length;

  let lean = '';
  if (months.length >= 3 && over === months.length) lean = ' Every month came in higher, so allow a little extra.';
  else if (months.length >= 3 && over === 0) lean = ' Every month came in lower, so it has been on the careful side.';

  return (
    <section className="glass-card p-4 sm:p-6" aria-label="How close the forecast has been">
      <CardHeader
        title={`The forecast is ${money(averageMiss)} off on average`}
        eyebrow={`Halfway through ${months.length === 1 ? 'last month' : `each of the last ${months.length} months`}, against how it ended`}
      />
      <ul className="space-y-3">
        {months.map((row) => (
          <li key={row.month} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 text-sm">
            <span className="text-[var(--on-surface-variant)]">
              {formatMonthLabel(row.month).slice(0, 3)}
              <span className="sr-only">: forecast {money(row.forecast)}, came to {money(row.actual)}</span>
            </span>
            <span className="relative h-5" aria-hidden="true" title={`Forecast ${money(row.forecast)}, came to ${money(row.actual)}`}>
              <span className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
              {row.range && (
                <span
                  className="absolute top-1 bottom-1 rounded bg-[var(--primary)] opacity-25"
                  style={{ left: `${at(row.range.low)}%`, width: `${at(row.range.high) - at(row.range.low)}%` }}
                />
              )}
              <span className="absolute top-0 bottom-0 w-0.5 -ml-px rounded-full bg-[var(--primary)]" style={{ left: `${at(row.forecast)}%` }} />
              <span
                className="absolute top-1/2 w-2.5 h-2.5 -mt-[5px] -ml-[5px] rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                style={{ left: `${at(row.actual)}%` }}
              />
            </span>
            <span className="text-right font-semibold tabular-nums text-[var(--on-surface)]">
              {row.miss < 0 ? '−' : '+'}
              {formatCurrency(Math.abs(row.miss), currency)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 grid grid-cols-[2.25rem_minmax(0,1fr)_auto] gap-x-3 text-xs tabular-nums text-[var(--outline)]" aria-hidden="true">
        <span />
        <span className="flex justify-between"><span>{formatCompactCurrency(min, currency)}</span><span>{formatCompactCurrency(max, currency)}</span></span>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)]" aria-hidden="true">
        <li className="inline-flex items-center gap-1.5"><span className="w-0.5 h-3 rounded-full bg-[var(--primary)]" /> Forecast</li>
        {ranged.length > 0 && <li className="inline-flex items-center gap-1.5"><span className="w-3.5 h-2.5 rounded-sm bg-[var(--primary)] opacity-25" /> Likely range</li>}
        <li className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[var(--on-surface)]" /> How it ended</li>
      </ul>
      {(ranged.length > 0 || lean) && (
        <p className="mt-3 text-xs text-[var(--on-surface-variant)] text-pretty">
          {ranged.length > 0 && `${inside} of ${ranged.length} ended inside the likely range.`}
          {lean}
        </p>
      )}
    </section>
  );
}
