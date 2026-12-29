/**
 * Pure mathematical scaling, axis-tick generation, and bounding-box logic
 * shared by both Canvas 2D and SVG plotters. Zero DOM dependencies.
 */

import { EPS, formatNum } from '../core/math.js';

/**
 * Paul Heckbert's "Nice Numbers for Graph Labels" algorithm.
 */
export function niceNumber(range, round = false) {
  if (!Number.isFinite(range) || range <= 0) return 1;
  const exp = Math.floor(Math.log10(range));
  const frac = range / 10 ** exp;
  let niceFrac;
  if (round) {
    if (frac < 1.5) niceFrac = 1;
    else if (frac < 3) niceFrac = 2;
    else if (frac < 7) niceFrac = 5;
    else niceFrac = 10;
  } else {
    if (frac <= 1) niceFrac = 1;
    else if (frac <= 2) niceFrac = 2;
    else if (frac <= 5) niceFrac = 5;
    else niceFrac = 10;
  }
  return niceFrac * 10 ** exp;
}

/**
 * Compute clean axis ticks spanning [min, max].
 */
export function niceTicks(min, max, targetCount = 6) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: -1, max: 1, step: 0.5, ticks: [-1, -0.5, 0, 0.5, 1] };
  }
  let lo = Math.min(min, max);
  let hi = Math.max(min, max);
  if (Math.abs(hi - lo) <= EPS) {
    const pad = Math.abs(lo) > EPS ? Math.abs(lo) * 0.2 : 1;
    lo -= pad;
    hi += pad;
  }
  const range = niceNumber(hi - lo, false);
  const step = niceNumber(range / Math.max(2, targetCount - 1), true);
  const graphMin = Math.floor(lo / step + 1e-9) * step;
  const graphMax = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  const count = Math.min(200, Math.round((graphMax - graphMin) / step));
  for (let i = 0; i <= count; i++) {
    const v = graphMin + i * step;
    ticks.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  }
  return { min: graphMin, max: graphMax, step, ticks };
}

/**
 * Compute logarithmic decade major and minor ticks for positive ranges (e.g. Bode plots).
 */
export function niceLogTicks(min, max) {
  const safeMin = Math.max(1e-12, Math.min(min, max));
  const safeMax = Math.max(safeMin * 10, Math.max(min, max));
  const expMin = Math.floor(Math.log10(safeMin));
  const expMax = Math.ceil(Math.log10(safeMax));
  const major = [];
  const minor = [];
  for (let e = expMin; e <= expMax; e++) {
    const base = 10 ** e;
    major.push(base);
    if (e < expMax) {
      for (let m = 2; m <= 9; m++) {
        minor.push(m * base);
      }
    }
  }
  return {
    min: 10 ** expMin,
    max: 10 ** expMax,
    major,
    minor,
  };
}

export function linearScale(domainMin, domainMax, rangeMin, rangeMax) {
  const span = domainMax - domainMin;
  const outSpan = rangeMax - rangeMin;
  const fn = (value) => {
    if (Math.abs(span) <= EPS) return 0.5 * (rangeMin + rangeMax);
    return rangeMin + ((value - domainMin) / span) * outSpan;
  };
  fn.invert = (px) => {
    if (Math.abs(outSpan) <= EPS) return 0.5 * (domainMin + domainMax);
    return domainMin + ((px - rangeMin) / outSpan) * span;
  };
  fn.domain = [domainMin, domainMax];
  fn.range = [rangeMin, rangeMax];
  return fn;
}

export function logScale(domainMin, domainMax, rangeMin, rangeMax) {
  if (domainMin <= 0 || domainMax <= 0) {
    throw new RangeError('logScale: domain bounds must be strictly positive');
  }
  const logMin = Math.log10(domainMin);
  const logMax = Math.log10(domainMax);
  const span = logMax - logMin;
  const outSpan = rangeMax - rangeMin;
  const fn = (value) => {
    if (value <= 0 || !Number.isFinite(value)) return NaN;
    if (Math.abs(span) <= EPS) return 0.5 * (rangeMin + rangeMax);
    return rangeMin + ((Math.log10(value) - logMin) / span) * outSpan;
  };
  fn.invert = (px) => {
    if (Math.abs(outSpan) <= EPS) return 10 ** (0.5 * (logMin + logMax));
    return 10 ** (logMin + ((px - rangeMin) / outSpan) * span);
  };
  fn.domain = [domainMin, domainMax];
  fn.range = [rangeMin, rangeMax];
  return fn;
}

/**
 * Compute bounding box across an array of series `{ x, y }` or `{ points: [{x, y}] }`
 * plus optional circles/vectors.
 */
export function computeBounds(
  seriesList = [],
  {
    xMin = null,
    xMax = null,
    yMin = null,
    yMax = null,
    padX = 0.04,
    padY = 0.08,
    includeZeroY = false,
    logX = false,
    circles = [],
  } = {}
) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const consider = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (logX && x <= 0) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const s of seriesList) {
    if (!s) continue;
    if (Array.isArray(s.x) && Array.isArray(s.y)) {
      const len = Math.min(s.x.length, s.y.length);
      for (let i = 0; i < len; i++) consider(s.x[i], s.y[i]);
    } else if (Array.isArray(s.points)) {
      for (const pt of s.points) {
        if (pt) consider(pt.x, pt.y);
      }
    } else if (Array.isArray(s.vectors)) {
      for (const v of s.vectors) {
        consider(v.x0, v.y0);
        consider(v.x1, v.y1);
      }
    }
  }

  for (const c of circles) {
    if (!c) continue;
    consider(c.cx - c.r, c.cy - c.r);
    consider(c.cx + c.r, c.cy + c.r);
  }

  if (!Number.isFinite(minX)) {
    minX = logX ? 0.1 : -1;
    maxX = logX ? 100 : 1;
  }
  if (!Number.isFinite(minY)) {
    minY = -1;
    maxY = 1;
  }

  if (includeZeroY) {
    minY = Math.min(minY, 0);
    maxY = Math.max(maxY, 0);
  }

  const dx = maxX - minX;
  const dy = maxY - minY;
  if (!logX) {
    const px = dx > EPS ? dx * padX : Math.max(0.5, Math.abs(minX) * 0.1);
    if (xMin === null) minX -= px;
    if (xMax === null) maxX += px;
  }
  const py = dy > EPS ? dy * padY : Math.max(0.5, Math.abs(minY) * 0.1);
  if (yMin === null) minY -= py;
  if (yMax === null) maxY += py;

  return {
    xMin: xMin !== null ? xMin : minX,
    xMax: xMax !== null ? xMax : maxX,
    yMin: yMin !== null ? yMin : minY,
    yMax: yMax !== null ? yMax : maxY,
  };
}

/**
 * Expand bounds around their center so data units map 1:1 to screen pixels.
 */
export function equalAspectBounds(bounds, plotWidth, plotHeight) {
  if (plotWidth <= 0 || plotHeight <= 0) return { ...bounds };
  const dx = bounds.xMax - bounds.xMin;
  const dy = bounds.yMax - bounds.yMin;
  const dataAspect = dx / Math.max(dy, EPS);
  const pixelAspect = plotWidth / plotHeight;
  const cx = 0.5 * (bounds.xMin + bounds.xMax);
  const cy = 0.5 * (bounds.yMin + bounds.yMax);

  if (dataAspect < pixelAspect) {
    const newDx = dy * pixelAspect;
    return {
      xMin: cx - 0.5 * newDx,
      xMax: cx + 0.5 * newDx,
      yMin: bounds.yMin,
      yMax: bounds.yMax,
    };
  }
  const newDy = dx / pixelAspect;
  return {
    xMin: bounds.xMin,
    xMax: bounds.xMax,
    yMin: cy - 0.5 * newDy,
    yMax: cy + 0.5 * newDy,
  };
}

export function formatTick(value, step = 1) {
  if (!Number.isFinite(value)) return '';
  if (Math.abs(value) < Math.abs(step) * 1e-9) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e5 || (abs > 0 && abs < 1e-3)) {
    const exp = Math.floor(Math.log10(abs));
    const mant = value / 10 ** exp;
    if (Math.abs(Math.abs(mant) - 1) < 1e-6) {
      return `${value < 0 ? '-' : ''}10^${exp}`;
    }
    return `${formatNum(mant, { sigFigs: 3 })}e${exp}`;
  }
  return formatNum(value, { sigFigs: 4 });
}
