/**
 * Round-numbered axis ticks from 0 (or from a round number below `min`) to just past `max`.
 * Returns the tick values; the first and last double as the axis domain.
 */
export function getNiceTicks(max, { min = 0, count = 4 } = {}) {
  const top = Number(max);
  const bottom = Number(min);
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || top <= bottom) return [bottom || 0, (bottom || 0) + 1];

  const roughStep = (top - bottom) / count;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = [1, 2, 2.5, 5, 10].map((unit) => unit * magnitude).find((value) => value >= roughStep - 1e-9);

  const ticks = [];
  const start = Math.floor(bottom / step + 1e-9);
  const end = Math.ceil(top / step - 1e-9);
  for (let index = start; index <= end; index += 1) {
    ticks.push(Number((index * step).toPrecision(12)));
  }
  return ticks;
}
