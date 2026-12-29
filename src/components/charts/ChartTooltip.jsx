/** Key for a series: a line for lines, a square for bars, a pale block for a range. Dashed keys match dashed lines. */
export function SeriesKey({ color, kind = 'line', dashed = false }) {
  if (kind === 'bar') {
    return <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: color }} />;
  }
  if (kind === 'band') {
    return <span aria-hidden="true" className="w-3.5 h-2.5 rounded-[2px] shrink-0 opacity-30" style={{ backgroundColor: color }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="w-3.5 shrink-0"
      style={{ borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${color}` }}
    />
  );
}

/** Tooltip card shared by all charts: the value leads, the series name follows. */
export default function ChartTooltip({ title, rows = [], note }) {
  return (
    <div className="rounded-xl border border-white/15 bg-[var(--surface-container-highest)] px-3 py-2.5 shadow-xl text-xs max-w-[260px]">
      {title ? <p className="text-[var(--on-surface-variant)] mb-1.5">{title}</p> : null}
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2">
            {row.color ? <SeriesKey color={row.color} kind={row.kind} dashed={row.dashed} /> : null}
            <span className="font-bold tabular-nums text-[var(--on-surface)]">{row.value}</span>
            <span className="text-[var(--on-surface-variant)]">{row.label}</span>
          </li>
        ))}
      </ul>
      {note ? <p className="mt-1.5 text-[var(--on-surface-variant)]">{note}</p> : null}
    </div>
  );
}
