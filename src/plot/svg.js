/**
 * Declarative SVG vector helper & engineering schematic primitives.
 * Works both in the browser DOM (`svgEl`) and via pure path/attribute builders
 * (`svgPolylinePath`) for clean unit testing and printable vector diagrams.
 */

import { niceTicks, linearScale, computeBounds, equalAspectBounds, formatTick } from './scale.js';
import { getPlotTheme } from './theme.js';
import { hasHebrew, isTechnicalLtr, isolateBidiString } from '../core/bidi.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Pure helper: convert sampled (xs, ys) coordinates into an SVG path `d` string,
 * breaking cleanly on non-finite values.
 */
export function svgPolylinePath(xs, ys, sx, sy) {
  const n = Math.min(xs.length, ys.length);
  const parts = [];
  let penDown = false;
  for (let i = 0; i < n; i++) {
    const px = sx(xs[i]);
    const py = sy(ys[i]);
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      penDown = false;
      continue;
    }
    const cmd = penDown ? 'L' : 'M';
    parts.push(`${cmd}${px.toFixed(2)},${py.toFixed(2)}`);
    penDown = true;
  }
  return parts.join(' ');
}

export function svgEl(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVG_NS, tag);
  // Ensure every SVG <text>/<tspan> with pure technical/math content defaults to
  // direction='ltr' + unicode-bidi='isolate', and mixed Hebrew text isolates math runs,
  // so signs, brackets, and tuples never reorder under <html dir="rtl">.
  const isTextTag = tag === 'text' || tag === 'tspan';
  let finalAttrs = attrs ? { ...attrs } : {};
  if (isTextTag && finalAttrs.direction === undefined && Array.isArray(children)) {
    const combined = children.filter((c) => typeof c === 'string').join('');
    if (combined && !hasHebrew(combined) && (isTechnicalLtr(combined) || /[+\-−=<>()[\]/]/.test(combined))) {
      finalAttrs.direction = 'ltr';
    }
  }
  if (isTextTag && finalAttrs.direction === 'ltr' && finalAttrs['unicode-bidi'] === undefined) {
    finalAttrs['unicode-bidi'] = 'isolate';
  }
  for (const [k, v] of Object.entries(finalAttrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  const isLtrText = isTextTag && finalAttrs.direction === 'ltr';
  for (const child of children) {
    if (child === null || child === undefined) continue;
    if (typeof child === 'string') {
      const textVal = isTextTag && !isLtrText && hasHebrew(child) ? isolateBidiString(child) : child;
      el.appendChild(document.createTextNode(textVal));
    } else {
      el.appendChild(child);
    }
  }
  return el;
}

export function createSvg(width, height, attrs = {}) {
  return svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    class: 'ml-svg',
    ...attrs,
  });
}

// ---------- Mechanical-engineering schematic primitives ----------

export function drawArrow(x1, y1, x2, y2, { color = 'currentColor', strokeWidth = 2, headSize = 8, label = null } = {}) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const hx1 = x2 - headSize * Math.cos(angle - Math.PI / 6);
  const hy1 = y2 - headSize * Math.sin(angle - Math.PI / 6);
  const hx2 = x2 - headSize * Math.cos(angle + Math.PI / 6);
  const hy2 = y2 - headSize * Math.sin(angle + Math.PI / 6);
  const g = svgEl('g', { class: 'ml-svg-arrow' }, [
    svgEl('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': strokeWidth, 'stroke-linecap': 'round' }),
    svgEl('polygon', { points: `${x2},${y2} ${hx1.toFixed(2)},${hy1.toFixed(2)} ${hx2.toFixed(2)},${hy2.toFixed(2)}`, fill: color }),
  ]);
  if (label) {
    g.appendChild(
      svgEl(
        'text',
        {
          x: (x1 + x2) * 0.5,
          y: Math.min(y1, y2) - 8,
          fill: color,
          'text-anchor': 'middle',
          'font-size': 12,
          direction: 'ltr',
          'unicode-bidi': 'isolate',
        },
        [label]
      )
    );
  }
  return g;
}

export function drawPinSupport(x, y, size = 16, color = 'var(--plot-axis)') {
  const h = size * 0.9;
  const w = size * 0.75;
  return svgEl('g', { class: 'ml-svg-support-pin' }, [
    svgEl('polygon', {
      points: `${x},${y} ${x - w},${y + h} ${x + w},${y + h}`,
      fill: 'none',
      stroke: color,
      'stroke-width': 2,
      'stroke-linejoin': 'round',
    }),
    svgEl('line', { x1: x - w - 4, y1: y + h, x2: x + w + 4, y2: y + h, stroke: color, 'stroke-width': 2 }),
    svgEl('circle', { cx: x, cy: y, r: 3, fill: 'var(--plot-bg)', stroke: color, 'stroke-width': 1.8 }),
  ]);
}

export function drawRollerSupport(x, y, size = 16, color = 'var(--plot-axis)') {
  const h = size * 0.72;
  const w = size * 0.7;
  const r = size * 0.16;
  return svgEl('g', { class: 'ml-svg-support-roller' }, [
    svgEl('polygon', {
      points: `${x},${y} ${x - w},${y + h} ${x + w},${y + h}`,
      fill: 'none',
      stroke: color,
      'stroke-width': 2,
      'stroke-linejoin': 'round',
    }),
    svgEl('circle', { cx: x - w * 0.45, cy: y + h + r + 1, r, fill: 'none', stroke: color, 'stroke-width': 1.6 }),
    svgEl('circle', { cx: x + w * 0.45, cy: y + h + r + 1, r, fill: 'none', stroke: color, 'stroke-width': 1.6 }),
    svgEl('line', {
      x1: x - w - 4,
      y1: y + h + 2 * r + 2,
      x2: x + w + 4,
      y2: y + h + 2 * r + 2,
      stroke: color,
      'stroke-width': 2,
    }),
  ]);
}

export function drawFixedSupport(x, y, height = 44, side = 'left', color = 'var(--plot-axis)') {
  const half = height * 0.5;
  const dir = side === 'left' ? -1 : 1;
  const children = [
    svgEl('line', { x1: x, y1: y - half, x2: x, y2: y + half, stroke: color, 'stroke-width': 3 }),
  ];
  const step = 8;
  for (let yy = y - half + 4; yy <= y + half; yy += step) {
    children.push(
      svgEl('line', {
        x1: x,
        y1: yy,
        x2: x + dir * 9,
        y2: yy - 6,
        stroke: color,
        'stroke-width': 1.3,
      })
    );
  }
  return svgEl('g', { class: 'ml-svg-support-fixed' }, children);
}

/**
 * Render a crisp vector SVG 2D plot (shares scale logic with CanvasPlot2D).
 */
export function createSvgPlot2D(config = {}) {
  const theme = getPlotTheme();
  const width = config.width || 560;
  const height = config.height || 300;
  const pad = { top: config.title ? 32 : 16, right: 20, bottom: 42, left: 56, ...(config.padding || {}) };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  let bounds = computeBounds(config.series || [], {
    xMin: config.xMin ?? null,
    xMax: config.xMax ?? null,
    yMin: config.yMin ?? null,
    yMax: config.yMax ?? null,
    includeZeroY: Boolean(config.includeZeroY),
  });
  if (config.equalAspect) bounds = equalAspectBounds(bounds, plotW, plotH);

  const xt = niceTicks(bounds.xMin, bounds.xMax, 6);
  const yt = niceTicks(bounds.yMin, bounds.yMax, 6);
  const sx = linearScale(config.xMin ?? xt.min, config.xMax ?? xt.max, pad.left, pad.left + plotW);
  const sy = linearScale(config.yMin ?? yt.min, config.yMax ?? yt.max, pad.top + plotH, pad.top);

  const svg = createSvg(width, height, { 'aria-label': config.title || 'גרף דו-ממדי' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width, height, fill: theme.bg, rx: 6 }));

  // Gridlines
  const gridGroup = svgEl('g', { stroke: theme.grid, 'stroke-width': 1 });
  for (const xv of xt.ticks) {
    const px = sx(xv);
    gridGroup.appendChild(svgEl('line', { x1: px, y1: pad.top, x2: px, y2: pad.top + plotH }));
  }
  for (const yv of yt.ticks) {
    const py = sy(yv);
    gridGroup.appendChild(svgEl('line', { x1: pad.left, y1: py, x2: pad.left + plotW, y2: py }));
  }
  svg.appendChild(gridGroup);

  // Frame
  svg.appendChild(
    svgEl('rect', {
      x: pad.left,
      y: pad.top,
      width: plotW,
      height: plotH,
      fill: 'none',
      stroke: theme.axis,
      'stroke-width': 1,
    })
  );

  // Series paths
  (config.series || []).forEach((s, idx) => {
    const color = s.color || theme.series[idx % theme.series.length];
    const xs = s.x || (s.points ? s.points.map((p) => p.x) : []);
    const ys = s.y || (s.points ? s.points.map((p) => p.y) : []);
    const d = svgPolylinePath(xs, ys, sx, sy);
    if (d) {
      svg.appendChild(
        svgEl('path', {
          d,
          fill: 'none',
          stroke: color,
          'stroke-width': s.lineWidth || 2,
          'stroke-linejoin': 'round',
        })
      );
    }
  });

  // Tick labels
  const labelsGroup = svgEl('g', {
    fill: theme.textMuted,
    'font-size': 11,
    'font-family': theme.fontMono,
    direction: 'ltr',
    'unicode-bidi': 'isolate',
  });
  for (const xv of xt.ticks) {
    labelsGroup.appendChild(
      svgEl('text', { x: sx(xv), y: pad.top + plotH + 16, 'text-anchor': 'middle' }, [formatTick(xv, xt.step)])
    );
  }
  for (const yv of yt.ticks) {
    labelsGroup.appendChild(
      svgEl('text', { x: pad.left - 8, y: sy(yv) + 4, 'text-anchor': 'end' }, [formatTick(yv, yt.step)])
    );
  }
  svg.appendChild(labelsGroup);

  return svg;
}
