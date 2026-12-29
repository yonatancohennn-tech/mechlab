/**
 * Fundamental numeric helpers, tolerances, grid generators, and engineering formatters.
 * Pure functions — zero DOM dependencies.
 */

export const EPS = 1e-12;
export const MACHINE_EPS = Number.EPSILON;
export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export function isFiniteNumber(x) {
  return typeof x === 'number' && Number.isFinite(x);
}

export function clamp(x, min, max) {
  if (min > max) throw new RangeError(`clamp: min (${min}) > max (${max})`);
  return x < min ? min : x > max ? max : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function degToRad(deg) {
  return deg * DEG_TO_RAD;
}

export function radToDeg(rad) {
  return rad * RAD_TO_DEG;
}

export function normalizeAngle(rad) {
  const twoPi = 2 * Math.PI;
  let a = ((rad % twoPi) + twoPi) % twoPi;
  if (a > Math.PI) a -= twoPi;
  return a;
}

/**
 * Combined absolute & relative tolerance check:
 * |a - b| <= absTol + relTol * max(|a|, |b|)
 */
export function approxEqual(a, b, absTol = 1e-9, relTol = 1e-9) {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= absTol + relTol * Math.max(Math.abs(a), Math.abs(b));
}

export function roundTo(value, decimals = 4) {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON * Math.sign(value)) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Generate `count` linearly spaced points from `start` to `end` (inclusive).
 */
export function linspace(start, end, count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError('linspace: count must be an integer >= 1');
  }
  if (count === 1) return [start];
  const out = new Array(count);
  const step = (end - start) / (count - 1);
  for (let i = 0; i < count - 1; i++) {
    out[i] = start + i * step;
  }
  out[count - 1] = end;
  return out;
}

/**
 * Generate `count` logarithmically spaced points from base^expStart to base^expEnd.
 */
export function logspace(expStart, expEnd, count, base = 10) {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError('logspace: count must be an integer >= 1');
  }
  if (count === 1) return [base ** expStart];
  const exps = linspace(expStart, expEnd, count);
  return exps.map((e) => base ** e);
}

export function factorial(n) {
  if (!Number.isInteger(n) || n < 0) {
    throw new RangeError('factorial: n must be a non-negative integer');
  }
  if (n > 170) return Infinity;
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

export function binomial(n, k) {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) {
    throw new RangeError(`binomial: invalid arguments (${n}, ${k})`);
  }
  const m = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= m; i++) {
    res = (res * (n - m + i)) / i;
  }
  return Math.round(res);
}

export function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function lcm(a, b) {
  if (a === 0 || b === 0) return 0;
  return Math.abs(Math.trunc(a) / gcd(a, b) * Math.trunc(b));
}

/**
 * Format a number cleanly for LTR engineering display without trailing zeros or "-0".
 */
export function formatNum(value, { sigFigs = 4, fixed = null, sciThreshold = 1e5, smallThreshold = 1e-4 } = {}) {
  if (Number.isNaN(value)) return 'NaN';
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '−∞';
  const clean = Math.abs(value) < 1e-14 ? 0 : value;
  if (clean === 0) return '0';
  if (fixed !== null) {
    const str = clean.toFixed(fixed);
    return str === '-0' || /^-(0\.0+)$/.test(str) ? str.slice(1) : str;
  }
  const abs = Math.abs(clean);
  if (abs >= sciThreshold || abs < smallThreshold) {
    return formatScientific(clean, Math.max(1, sigFigs - 1));
  }
  const s = Number(clean.toPrecision(sigFigs)).toString();
  return s === '-0' ? '0' : s;
}

export function formatScientific(value, decimals = 3) {
  if (!Number.isFinite(value)) return formatNum(value);
  if (value === 0) return '0';
  const [mantissa, expStr] = value.toExponential(decimals).split('e');
  const trimmed = mantissa.replace(/\.?0+$/, '');
  const exp = Number.parseInt(expStr, 10);
  return `${trimmed}×10^${exp}`;
}

const SI_PREFIXES = [
  { exp: 12, symbol: 'T' },
  { exp: 9, symbol: 'G' },
  { exp: 6, symbol: 'M' },
  { exp: 3, symbol: 'k' },
  { exp: 0, symbol: '' },
  { exp: -3, symbol: 'm' },
  { exp: -6, symbol: 'μ' },
  { exp: -9, symbol: 'n' },
  { exp: -12, symbol: 'p' },
];

/**
 * Format an engineering quantity with automatic SI prefix (e.g. 2.5e7 Pa -> "25 MPa").
 */
export function formatEngineering(value, unit = '', sigFigs = 4) {
  if (!Number.isFinite(value)) return `${formatNum(value)}${unit ? ' ' + unit : ''}`;
  if (Math.abs(value) < 1e-15) return unit ? `0 ${unit}` : '0';
  const exp3 = Math.floor(Math.log10(Math.abs(value)) / 3) * 3;
  const clampedExp = clamp(exp3, -12, 12);
  const entry = SI_PREFIXES.find((p) => p.exp === clampedExp) || { exp: 0, symbol: '' };
  const scaled = value / 10 ** entry.exp;
  const numStr = formatNum(scaled, { sigFigs, sciThreshold: 1e6, smallThreshold: 1e-4 });
  const suffix = `${entry.symbol}${unit}`;
  return suffix ? `${numStr} ${suffix}` : numStr;
}
