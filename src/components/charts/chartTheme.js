// Shared look for every recharts plot, so axes, grids and lines match from page to page.
export const CHART = {
  spend: 'var(--primary)',
  compare: '#7a92c3',
  reference: 'var(--outline)',
  positive: '#5fae8c',
  negative: 'var(--error)',
  muted: '#55625b',
  surface: 'var(--surface-container)',
};

export const GRID = { stroke: 'rgba(255, 255, 255, 0.07)' };

export const AXIS = {
  axisLine: false,
  tickLine: false,
  tick: { fill: 'var(--outline)', fontSize: 12 },
};

export const CURSOR_LINE = { stroke: 'rgba(255, 255, 255, 0.28)', strokeWidth: 1 };
export const CURSOR_BAND = { fill: 'rgba(255, 255, 255, 0.04)' };
