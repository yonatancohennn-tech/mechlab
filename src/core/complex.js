/**
 * Pure double-precision complex arithmetic and elementary analytic functions.
 * Representation: immutable plain object `{ re, im }`.
 */

import { approxEqual, formatNum } from './math.js';

export function complex(re, im = 0) {
  return { re: Number(re), im: Number(im) };
}

export const C_ZERO = Object.freeze({ re: 0, im: 0 });
export const C_ONE = Object.freeze({ re: 1, im: 0 });
export const C_I = Object.freeze({ re: 0, im: 1 });

export function fromPolar(r, theta) {
  return { re: r * Math.cos(theta), im: r * Math.sin(theta) };
}

export function cAdd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a, b) {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cScale(z, s) {
  return { re: z.re * s, im: z.im * s };
}

export function cNeg(z) {
  return { re: -z.re, im: -z.im };
}

export function cConj(z) {
  return { re: z.re, im: -z.im };
}

export function cMul(a, b) {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

/**
 * Smith's overflow-safe complex division algorithm (avoids intermediate overflow
 * when |b.re| or |b.im| exceeds ~1e154).
 */
export function cDiv(a, b) {
  if (b.re === 0 && b.im === 0) {
    throw new RangeError('cDiv: division by zero');
  }
  if (Math.abs(b.re) >= Math.abs(b.im)) {
    const r = b.im / b.re;
    const denom = b.re + b.im * r;
    return {
      re: (a.re + a.im * r) / denom,
      im: (a.im - a.re * r) / denom,
    };
  }
  const r = b.re / b.im;
  const denom = b.im + b.re * r;
  return {
    re: (a.re * r + a.im) / denom,
    im: (a.im * r - a.re) / denom,
  };
}

export function cInv(z) {
  return cDiv(C_ONE, z);
}

export function cAbs(z) {
  return Math.hypot(z.re, z.im);
}

export function cAbs2(z) {
  return z.re * z.re + z.im * z.im;
}

export function cArg(z) {
  return Math.atan2(z.im, z.re);
}

/**
 * Principal square root of a complex number with Re(sqrt(z)) >= 0.
 */
export function cSqrt(z) {
  const r = cAbs(z);
  if (r === 0) return { re: 0, im: 0 };
  if (z.re >= 0) {
    const u = Math.sqrt(0.5 * (r + z.re));
    return { re: u, im: z.im / (2 * u) };
  }
  const vAbs = Math.sqrt(0.5 * (r - z.re));
  const v = z.im < 0 ? -vAbs : vAbs;
  return { re: Math.abs(z.im) / (2 * vAbs), im: v };
}

export function cExp(z) {
  const ea = Math.exp(z.re);
  return { re: ea * Math.cos(z.im), im: ea * Math.sin(z.im) };
}

/**
 * Principal complex logarithm ln(z) = ln|z| + i Arg(z), Arg in (-pi, pi].
 */
export function cLog(z) {
  const r = cAbs(z);
  if (r === 0) throw new RangeError('cLog: logarithm of zero is undefined');
  return { re: Math.log(r), im: cArg(z) };
}

/**
 * Complex power z^w (w may be a real number or complex object).
 */
export function cPow(z, w) {
  if (typeof w === 'number') {
    if (w === 0) return { re: 1, im: 0 };
    if (Number.isInteger(w) && Math.abs(w) <= 64) {
      let base = w < 0 ? cInv(z) : z;
      let exp = Math.abs(w);
      let acc = { re: 1, im: 0 };
      while (exp > 0) {
        if (exp & 1) acc = cMul(acc, base);
        exp >>= 1;
        if (exp > 0) base = cMul(base, base);
      }
      return acc;
    }
    const r = cAbs(z);
    if (r === 0) return w > 0 ? { re: 0, im: 0 } : { re: NaN, im: NaN };
    const theta = cArg(z);
    return fromPolar(r ** w, w * theta);
  }
  if (z.re === 0 && z.im === 0) {
    if (w.re > 0) return { re: 0, im: 0 };
    throw new RangeError('cPow: 0^w undefined for Re(w) <= 0');
  }
  return cExp(cMul(w, cLog(z)));
}

export function cSin(z) {
  return {
    re: Math.sin(z.re) * Math.cosh(z.im),
    im: Math.cos(z.re) * Math.sinh(z.im),
  };
}

export function cCos(z) {
  return {
    re: Math.cos(z.re) * Math.cosh(z.im),
    im: -Math.sin(z.re) * Math.sinh(z.im),
  };
}

export function cTan(z) {
  return cDiv(cSin(z), cCos(z));
}

export function cSinh(z) {
  return {
    re: Math.sinh(z.re) * Math.cos(z.im),
    im: Math.cosh(z.re) * Math.sin(z.im),
  };
}

export function cCosh(z) {
  return {
    re: Math.cosh(z.re) * Math.cos(z.im),
    im: Math.sinh(z.re) * Math.sin(z.im),
  };
}

export function cApproxEqual(a, b, absTol = 1e-9, relTol = 1e-9) {
  return approxEqual(a.re, b.re, absTol, relTol) && approxEqual(a.im, b.im, absTol, relTol);
}

export function cFormat(z, { sigFigs = 4, imagUnit = 'j', zeroTol = 1e-12 } = {}) {
  const re = Math.abs(z.re) < zeroTol ? 0 : z.re;
  const im = Math.abs(z.im) < zeroTol ? 0 : z.im;
  if (im === 0) return formatNum(re, { sigFigs });
  const imAbs = Math.abs(im);
  const imPart = approxEqual(imAbs, 1, 1e-12, 1e-12) ? imagUnit : `${formatNum(imAbs, { sigFigs })}${imagUnit}`;
  if (re === 0) return im < 0 ? `-${imPart}` : imPart;
  return `${formatNum(re, { sigFigs })} ${im < 0 ? '-' : '+'} ${imPart}`;
}
