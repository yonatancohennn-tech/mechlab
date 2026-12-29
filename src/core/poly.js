/**
 * Polynomial algebra and complex root finding.
 * Convention: descending powers of x, i.e., `[a_n, a_{n-1}, ..., a_1, a_0]`
 * represents a_n * x^n + ... + a_1 * x + a_0.
 */

import { EPS, formatNum } from './math.js';
import { complex, fromPolar, cAdd, cSub, cMul, cDiv, cAbs, cSqrt, cScale } from './complex.js';

export function polyTrim(coeffs, tol = EPS) {
  if (!Array.isArray(coeffs) || coeffs.length === 0) return [0];
  let idx = 0;
  while (idx < coeffs.length - 1 && Math.abs(coeffs[idx]) <= tol) {
    idx++;
  }
  return coeffs.slice(idx);
}

export function polyDegree(coeffs, tol = EPS) {
  const trimmed = polyTrim(coeffs, tol);
  return trimmed.length - 1;
}

/**
 * Evaluate real polynomial at real x using Horner's method.
 */
export function polyEval(coeffs, x) {
  let acc = 0;
  for (let i = 0; i < coeffs.length; i++) {
    acc = acc * x + coeffs[i];
  }
  return acc;
}

/**
 * Evaluate real (or complex) polynomial at complex z using Horner's method.
 */
export function polyEvalComplex(coeffs, z) {
  let acc = complex(0, 0);
  for (let i = 0; i < coeffs.length; i++) {
    const c = typeof coeffs[i] === 'number' ? complex(coeffs[i], 0) : coeffs[i];
    acc = cAdd(cMul(acc, z), c);
  }
  return acc;
}

export function polyScale(coeffs, s) {
  return polyTrim(coeffs.map((c) => c * s));
}

export function polyAdd(a, b) {
  const len = Math.max(a.length, b.length);
  const out = new Array(len).fill(0);
  for (let i = 0; i < a.length; i++) out[len - a.length + i] += a[i];
  for (let i = 0; i < b.length; i++) out[len - b.length + i] += b[i];
  return polyTrim(out);
}

export function polySub(a, b) {
  const len = Math.max(a.length, b.length);
  const out = new Array(len).fill(0);
  for (let i = 0; i < a.length; i++) out[len - a.length + i] += a[i];
  for (let i = 0; i < b.length; i++) out[len - b.length + i] -= b[i];
  return polyTrim(out);
}

export function polyMul(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] += a[i] * b[j];
    }
  }
  return polyTrim(out);
}

/**
 * Euclidean polynomial long division: a(x) = q(x)*b(x) + r(x).
 */
export function polyDiv(a, b) {
  const dividend = polyTrim(a);
  const divisor = polyTrim(b);
  if (divisor.length === 1 && Math.abs(divisor[0]) <= EPS) {
    throw new RangeError('polyDiv: division by zero polynomial');
  }
  const degA = dividend.length - 1;
  const degB = divisor.length - 1;
  if (degA < degB) {
    return { quotient: [0], remainder: dividend };
  }
  const rem = dividend.slice();
  const quot = new Array(degA - degB + 1).fill(0);
  const leadB = divisor[0];

  for (let i = 0; i <= degA - degB; i++) {
    const factor = rem[i] / leadB;
    quot[i] = factor;
    for (let j = 0; j <= degB; j++) {
      rem[i + j] -= factor * divisor[j];
    }
  }
  return {
    quotient: polyTrim(quot),
    remainder: polyTrim(rem.slice(degA - degB + 1)),
  };
}

export function polyDeriv(coeffs) {
  const p = polyTrim(coeffs);
  const n = p.length - 1;
  if (n <= 0) return [0];
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = p[i] * (n - i);
  }
  return polyTrim(out);
}

export function polyInteg(coeffs, constant = 0) {
  const p = polyTrim(coeffs);
  const n = p.length - 1;
  const out = new Array(p.length + 1);
  for (let i = 0; i < p.length; i++) {
    out[i] = p[i] / (n - i + 1);
  }
  out[p.length] = constant;
  return polyTrim(out);
}

/**
 * Build a monic polynomial from an array of real or complex roots.
 * Returns real coefficients when imaginary parts are negligible.
 */
export function polyFromRoots(roots) {
  let coeffs = [complex(1, 0)];
  for (const rRaw of roots) {
    const r = typeof rRaw === 'number' ? complex(rRaw, 0) : rRaw;
    const next = new Array(coeffs.length + 1).fill(null).map(() => complex(0, 0));
    for (let i = 0; i < coeffs.length; i++) {
      next[i] = cAdd(next[i], coeffs[i]);
      next[i + 1] = cSub(next[i + 1], cMul(coeffs[i], r));
    }
    coeffs = next;
  }
  const maxImag = Math.max(...coeffs.map((c) => Math.abs(c.im)));
  if (maxImag < 1e-10) {
    return polyTrim(coeffs.map((c) => c.re));
  }
  return coeffs;
}

function polyNormMax(coeffs) {
  let m = 0;
  for (let i = 0; i < coeffs.length; i++) {
    const a = Math.abs(coeffs[i]);
    if (a > m) m = a;
  }
  return m;
}

function polyDivRaw(aRaw, bRaw) {
  const a = polyTrim(aRaw, 0);
  const b = polyTrim(bRaw, 0);
  const degA = a.length - 1;
  const degB = b.length - 1;
  if (degB === 0 && b[0] === 0) {
    throw new RangeError('polyDivRaw: division by zero polynomial');
  }
  if (degA < degB) {
    return { quotient: [0], remainder: a.slice() };
  }
  const rem = a.slice();
  const quot = new Array(degA - degB + 1).fill(0);
  const leadB = b[0];
  for (let i = 0; i <= degA - degB; i++) {
    const factor = rem[i] / leadB;
    quot[i] = factor;
    for (let j = 0; j <= degB; j++) {
      rem[i + j] -= factor * b[j];
    }
  }
  return {
    quotient: polyTrim(quot, 0),
    remainder: rem.slice(degA - degB + 1),
  };
}

function polyMakeMonic(coeffs) {
  const p = polyTrim(coeffs, 0);
  if (p.length === 0 || p[0] === 0) return [0];
  const lead = p[0];
  return p.map((c) => c / lead);
}

/**
 * Numerically verified monic Euclidean GCD of two real polynomials.
 * Operates on normalized polynomials and verifies divisibility residuals against
 * both inputs so closely spaced distinct roots are not falsely merged.
 */
function polyGcdNormalized(aRaw, bRaw, relTol = 1e-11) {
  const aOrig = polyMakeMonic(aRaw);
  const bOrig = polyMakeMonic(bRaw);
  if (aOrig.length <= 1 || bOrig.length <= 1) return [1];

  const aNorm = Math.max(1, polyNormMax(aOrig));
  const bNorm = Math.max(1, polyNormMax(bOrig));
  let u = aOrig;
  let v = bOrig;

  for (let guard = 0; guard < aOrig.length + bOrig.length + 4; guard++) {
    if (v.length <= 1) return [1];
    const { remainder } = polyDivRaw(u, v);
    const remMax = polyNormMax(remainder);
    const stepScale = Math.max(1, polyNormMax(u), polyNormMax(v));
    if (remMax <= relTol * stepScale) {
      const candidate = polyMakeMonic(v);
      // Verify candidate truly divides BOTH original polynomials within tolerance
      const checkA = polyDivRaw(aOrig, candidate).remainder;
      const checkB = polyDivRaw(bOrig, candidate).remainder;
      if (polyNormMax(checkA) <= relTol * 20 * aNorm && polyNormMax(checkB) <= relTol * 20 * bNorm) {
        return candidate;
      }
      return [1];
    }
    const trimmedRem = polyTrim(remainder, relTol * stepScale);
    if (trimmedRem.length <= 1) {
      const r0 = Math.abs(trimmedRem[0]);
      if (r0 <= relTol * stepScale) {
        const candidate = polyMakeMonic(v);
        const checkA = polyDivRaw(aOrig, candidate).remainder;
        const checkB = polyDivRaw(bOrig, candidate).remainder;
        if (polyNormMax(checkA) <= relTol * 20 * aNorm && polyNormMax(checkB) <= relTol * 20 * bNorm) {
          return candidate;
        }
      }
      return [1];
    }
    u = v;
    v = polyMakeMonic(trimmedRem);
  }
  return [1];
}

/**
 * Musser square-free decomposition of a non-constant real polynomial p(x) (with p(0) != 0):
 *   p(x) = lead * prod_m (f_m(x))^m
 * where each f_m is monic, square-free (only simple roots), and pairwise coprime.
 * Uses geometric root-modulus rescaling x = R * y so coefficients are O(1) before GCD.
 */
export function polySquareFree(coeffs, relTol = 1e-11) {
  const pRaw = polyTrim(coeffs, 0);
  const deg = pRaw.length - 1;
  if (deg <= 0) return [];
  if (deg === 1) return [{ poly: polyMakeMonic(pRaw), multiplicity: 1 }];

  const monic = polyMakeMonic(pRaw);
  const c0 = Math.abs(monic[deg]);
  const scaleR = c0 > 0 ? Math.pow(c0, 1 / deg) : 1;
  const useScale = Number.isFinite(scaleR) && scaleR > 1e-100 && scaleR < 1e100 ? scaleR : 1;

  // Scaled monic polynomial q(y) = p(R*y) / R^deg
  const q = monic.map((c, idx) => c / Math.pow(useScale, idx));
  const dq = polyDeriv(q);
  const g0 = polyGcdNormalized(q, dq, relTol);

  if (g0.length <= 1) {
    return [{ poly: monic, multiplicity: 1 }];
  }

  let g = g0;
  let w = polyMakeMonic(polyDivRaw(q, g).quotient);
  const scaledFactors = [];
  let mult = 1;
  let totalDeg = 0;

  while (w.length > 1 && mult <= deg) {
    const y = g.length > 1 ? polyGcdNormalized(w, g, relTol) : [1];
    const z = y.length > 1 ? polyMakeMonic(polyDivRaw(w, y).quotient) : w;
    if (z.length > 1) {
      scaledFactors.push({ poly: z, multiplicity: mult });
      totalDeg += (z.length - 1) * mult;
    }
    w = y;
    g = y.length > 1 ? polyMakeMonic(polyDivRaw(g, y).quotient) : [1];
    mult++;
  }

  if (totalDeg !== deg) {
    return [{ poly: monic, multiplicity: 1 }];
  }

  // Unscale each factor z(y) -> z(x / R) * R^(deg z)
  return scaledFactors.map(({ poly, multiplicity }) => ({
    poly: poly.map((c, idx) => c * Math.pow(useScale, idx)),
    multiplicity,
  }));
}

/**
 * Aberth-Ehrlich solver for a monic polynomial with p(0) != 0 and degree >= 1.
 */
function solveMonicAberth(p, { maxIter = 500, tol = 1e-13 } = {}) {
  const deg = p.length - 1;
  if (deg <= 0) return [];
  if (deg === 1) return [complex(-p[1], 0)];
  if (deg === 2) {
    const b = p[1];
    const c = p[2];
    const disc = b * b - 4 * c;
    if (disc >= 0) {
      // Numerically stable Citardauq/Muller sign choice avoids cancellation
      const sqrtD = Math.sqrt(disc);
      const q = -0.5 * (b + (b >= 0 ? sqrtD : -sqrtD));
      const r1 = q;
      const r2 = Math.abs(q) > 0 ? c / q : -b - q;
      return [complex(r1, 0), complex(r2, 0)];
    }
    const sqrtNeg = Math.sqrt(-disc);
    return [complex(-0.5 * b, 0.5 * sqrtNeg), complex(-0.5 * b, -0.5 * sqrtNeg)];
  }

  // Rescale variable x = R * y for well-conditioned Aberth-Ehrlich across extreme scales
  const c0 = Math.abs(p[deg]);
  const scaleR = c0 > 0 ? Math.pow(c0, 1 / deg) : 1;
  const R = Number.isFinite(scaleR) && scaleR > 1e-100 && scaleR < 1e100 ? scaleR : 1;
  const ps = p.map((c, idx) => c / Math.pow(R, idx));
  const dps = polyDeriv(ps);

  // Cauchy upper bound on root modulus: 1 + max(|a_k|)
  let maxCoeff = 0;
  for (let i = 1; i < ps.length; i++) {
    maxCoeff = Math.max(maxCoeff, Math.abs(ps[i]));
  }
  const radius = Math.max(0.5, Math.min(1 + maxCoeff, 1e6));
  const centroid = -ps[1] / deg;

  // Asymmetric initial guesses on a circle around the root centroid
  const z = new Array(deg);
  for (let k = 0; k < deg; k++) {
    const angle = (2 * Math.PI * k) / deg + 0.1379;
    const offset = fromPolar(radius * (0.7 + 0.03 * (k % 5)), angle);
    z[k] = complex(centroid + offset.re, offset.im);
  }

  for (let iter = 0; iter < maxIter; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      const pz = polyEvalComplex(ps, z[i]);
      const pScale = Math.max(1, cAbs(z[i]) ** deg);
      if (cAbs(pz) < tol * pScale) continue;

      const dpz = polyEvalComplex(dps, z[i]);
      let newton;
      if (cAbs(dpz) < 1e-30) {
        newton = cScale(fromPolar(1, i * 1.1 + iter), 1e-3);
      } else {
        newton = cDiv(pz, dpz);
      }

      let sum = complex(0, 0);
      for (let j = 0; j < deg; j++) {
        if (j === i) continue;
        const diff = cSub(z[i], z[j]);
        if (cAbs(diff) > 1e-30) {
          sum = cAdd(sum, cDiv(complex(1, 0), diff));
        }
      }

      const denom = cSub(complex(1, 0), cMul(newton, sum));
      const w = cAbs(denom) > 1e-30 ? cDiv(newton, denom) : newton;
      z[i] = cSub(z[i], w);
      const step = cAbs(w);
      if (step > maxStep) maxStep = step;
    }
    if (maxStep < tol) break;
  }

  return z.map((r) => {
    const scaled = complex(r.re * R, r.im * R);
    return Math.abs(scaled.im) < 1e-11 * Math.max(1, Math.abs(scaled.re))
      ? complex(scaled.re, 0)
      : scaled;
  });
}

/**
 * Find all distinct complex roots of a real polynomial along with exact algebraic multiplicities.
 * Uses square-free decomposition so high-multiplicity roots (e.g. (z+1)^3, (z-10)^4, (z^2+1)^2)
 * are solved as well-conditioned simple roots without O(eps^(1/m)) splitting.
 */
export function polyRootsWithMultiplicity(coeffs, { maxIter = 500, tol = 1e-13, gcdTol = 1e-11 } = {}) {
  const trimmed = polyTrim(coeffs, 0);
  if (trimmed.length <= 1) return [];

  const entries = [];
  // Factor out exact zero roots at the end
  let zeroCount = 0;
  let end = trimmed.length;
  while (end > 1 && trimmed[end - 1] === 0) {
    zeroCount++;
    end--;
  }
  if (zeroCount > 0) {
    entries.push({ root: complex(0, 0), multiplicity: zeroCount });
  }

  const pRaw = trimmed.slice(0, end);
  const deg = pRaw.length - 1;
  if (deg === 0) return entries;

  const monic = polyMakeMonic(pRaw);
  if (deg <= 2) {
    const rts = solveMonicAberth(monic, { maxIter, tol });
    if (deg === 2 && cAbs(cSub(rts[0], rts[1])) <= 1e-12 * Math.max(1, cAbs(rts[0]))) {
      const mid = complex(0.5 * (rts[0].re + rts[1].re), 0.5 * (rts[0].im + rts[1].im));
      entries.push({ root: Math.abs(mid.im) < 1e-12 * Math.max(1, Math.abs(mid.re)) ? complex(mid.re, 0) : mid, multiplicity: 2 });
    } else {
      for (const r of rts) entries.push({ root: r, multiplicity: 1 });
    }
  } else {
    const factors = polySquareFree(monic, gcdTol);
    for (const { poly, multiplicity } of factors) {
      const rts = solveMonicAberth(poly, { maxIter, tol });
      for (const r of rts) {
        entries.push({ root: r, multiplicity });
      }
    }
  }

  entries.sort((a, b) => {
    if (Math.abs(a.root.re - b.root.re) > 1e-9) return a.root.re - b.root.re;
    return b.root.im - a.root.im;
  });
  return entries;
}

/**
 * Find all complex roots of a real polynomial using exact formulas for degree <= 2,
 * square-free decomposition for exact multiple roots, and cubically convergent
 * Aberth-Ehrlich iteration for degree >= 3.
 *
 * Handles zero roots by factoring them out cleanly first.
 */
export function polyRoots(coeffs, { maxIter = 500, tol = 1e-13 } = {}) {
  const entries = polyRootsWithMultiplicity(coeffs, { maxIter, tol });
  const roots = [];
  for (const { root, multiplicity } of entries) {
    for (let k = 0; k < multiplicity; k++) {
      roots.push(complex(root.re, root.im));
    }
  }
  return sortRoots(roots);
}

function sortRoots(roots) {
  return roots.sort((a, b) => {
    if (Math.abs(a.re - b.re) > 1e-9) return a.re - b.re;
    return b.im - a.im;
  });
}

export function polyFormat(coeffs, variable = 's', sigFigs = 4) {
  const p = polyTrim(coeffs);
  const n = p.length - 1;
  const terms = [];
  for (let i = 0; i <= n; i++) {
    const c = p[i];
    const power = n - i;
    if (Math.abs(c) < EPS && !(n === 0 && i === 0)) continue;
    const sign = c < 0 ? '-' : '+';
    const absC = Math.abs(c);
    const showCoeff = power === 0 || Math.abs(absC - 1) > 1e-12;
    const coeffStr = showCoeff ? formatNum(absC, { sigFigs }) : '';
    const varStr = power === 0 ? '' : power === 1 ? variable : `${variable}^${power}`;
    const body = `${coeffStr}${varStr}`;
    if (terms.length === 0) {
      terms.push(c < 0 ? `-${body}` : body);
    } else {
      terms.push(`${sign} ${body}`);
    }
  }
  return terms.length > 0 ? terms.join(' ') : '0';
}
