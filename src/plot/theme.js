/**
 * Reads active design-system CSS tokens for Canvas 2D and SVG plots so charts
 * automatically adapt to light and dark themes.
 */

const LIGHT_FALLBACK = {
  bg: '#ffffff',
  surface: '#f8fafc',
  grid: '#e2e8f0',
  gridMinor: '#f1f5f9',
  axis: '#64748b',
  zeroLine: '#94a3b8',
  text: '#0f172a',
  textMuted: '#475569',
  accent: '#0f62fe',
  series: ['#0f62fe', '#d9480f', '#0d9488', '#7c3aed', '#ca8a04', '#dc2626'],
  fontSans: 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif',
  fontMono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
};

const DARK_FALLBACK = {
  bg: '#0f172a',
  surface: '#162033',
  grid: '#243247',
  gridMinor: '#1b2638',
  axis: '#94a3b8',
  zeroLine: '#64748b',
  text: '#f1f5f9',
  textMuted: '#94a3b8',
  accent: '#60a5fa',
  series: ['#60a5fa', '#fb923c', '#2dd4bf', '#c084fc', '#facc15', '#f87171'],
  fontSans: 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif',
  fontMono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
};

export function getPlotTheme() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ...LIGHT_FALLBACK, series: LIGHT_FALLBACK.series.slice() };
  }
  const root = document.documentElement;
  const isDark = root.getAttribute('data-theme') === 'dark';
  const base = isDark ? DARK_FALLBACK : LIGHT_FALLBACK;
  const cs = window.getComputedStyle(root);
  const read = (varName, fallback) => {
    const val = cs.getPropertyValue(varName).trim();
    return val || fallback;
  };
  return {
    bg: read('--plot-bg', base.bg),
    surface: read('--surface-elevated', base.surface),
    grid: read('--plot-grid', base.grid),
    gridMinor: read('--plot-grid-minor', base.gridMinor),
    axis: read('--plot-axis', base.axis),
    zeroLine: read('--plot-zero', base.zeroLine),
    text: read('--text-primary', base.text),
    textMuted: read('--text-secondary', base.textMuted),
    accent: read('--accent', base.accent),
    series: [
      read('--series-1', base.series[0]),
      read('--series-2', base.series[1]),
      read('--series-3', base.series[2]),
      read('--series-4', base.series[3]),
      read('--series-5', base.series[4]),
      read('--series-6', base.series[5]),
    ],
    fontSans: read('--font-sans', base.fontSans),
    fontMono: read('--font-mono', base.fontMono),
  };
}
