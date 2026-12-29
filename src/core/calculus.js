/**
 * Pure numerical calculus helpers:
 * - Differentiation (central 2nd/4th order, 2nd derivative, complex-step)
 * - Quadrature (trapezoid, cumulative trapezoid, Simpson, adaptive Simpson,
 *   5-point Gauss-Legendre, complex contour integration)
 * - Root finding (bisection, Brent's method, Newton-Raphson)
 * - ODE solvers (fixed-step RK4, adaptive Dormand-Prince RK45)
 */

import { EPS } from './math.js';
import { complex, cAdd, cMul, cScale } from './complex.js';

// ---------- Differentiation ----------

export function diffCentral(f, x, h = 1e-6) {
  return (f(x + h) - f(x - h)) / (2 * h);
}

/**
 * 4th-order Richardson-extrapolated central difference.
 */
export function diffCentral4(f, x, h = 1e-4) {
  return (-f(x + 2 * h) + 8 * f(x + h) - 8 * f(x - h) + f(x - 2 * h)) / (12 * h);
}

/**
 * 4th-order 5-point central difference for f''(x), optimal default h = 1e-3
 * balances O(h^4) truncation against IEEE-754 O(eps/h^2) roundoff (~1e-10 accuracy).
 */
export function diffSecond(f, x, h = 1e-3) {
  return (-f(x + 2 * h) + 16 * f(x + h) - 30 * f(x) + 16 * f(x - h) - f(x - 2 * h)) / (12 * h * h);
}

/**
 * Complex-step derivative for analytic functions supporting complex input `{ re, im }`:
 * f'(x) = Im(f(x + i*h)) / h — avoids subtractive cancellation down to ~1e-16!
 */
export function diffComplex(fComplex, x, h = 1e-20) {
  return fComplex(complex(x, h)).im / h;
}

// ---------- Integration ----------

export function integrateTrapz(f, a, b, n = 200) {
  if (n < 1) throw new RangeError('integrateTrapz: n must be >= 1');
  const h = (b - a) / n;
  let sum = 0.5 * (f(a) + f(b));
  for (let i = 1; i < n; i++) {
    sum += f(a + i * h);
  }
  return sum * h;
}

/**
 * Cumulative trapezoidal integral for sampled arrays (x, y).
 * Ideal for verifying beam shear -> moment -> slope -> deflection diagrams.
 */
export function cumulativeTrapz(xs, ys, initial = 0) {
  if (xs.length !== ys.length || xs.length === 0) {
    throw new RangeError('cumulativeTrapz: xs and ys must have matching non-zero length');
  }
  const out = new Array(xs.length);
  out[0] = initial;
  for (let i = 1; i < xs.length; i++) {
    out[i] = out[i - 1] + 0.5 * (ys[i - 1] + ys[i]) * (xs[i] - xs[i - 1]);
  }
  return out;
}

export function integrateSimpson(f, a, b, n = 100) {
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let sum = f(a) + f(b);
  for (let i = 1; i < steps; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  }
  return (sum * h) / 3;
}

/**
 * Adaptive Simpson quadrature with error tolerance and recursion guard.
 */
export function integrateAdaptiveSimpson(f, a, b, { tol = 1e-10, maxDepth = 18 } = {}) {
  const fa = f(a);
  const fb = f(b);
  const m = 0.5 * (a + b);
  const fm = f(m);
  const whole = ((b - a) / 6) * (fa + 4 * fm + fb);

  function recurse(x0, x2, fx0, fx2, fx1, S, eps, depth) {
    const x1 = 0.5 * (x0 + x2);
    const xl = 0.5 * (x0 + x1);
    const xr = 0.5 * (x1 + x2);
    const fxl = f(xl);
    const fxr = f(xr);
    const h = x2 - x0;
    const Sleft = (h / 12) * (fx0 + 4 * fxl + fx1);
    const Sright = (h / 12) * (fx1 + 4 * fxr + fx2);
    const S2 = Sleft + Sright;
    const err = S2 - S;
    if (depth <= 0 || Math.abs(err) <= 15 * eps) {
      return S2 + err / 15;
    }
    return (
      recurse(x0, x1, fx0, fx1, fxl, Sleft, eps * 0.5, depth - 1) +
      recurse(x1, x2, fx1, fx2, fxr, Sright, eps * 0.5, depth - 1)
    );
  }

  return recurse(a, b, fa, fb, fm, whole, tol, maxDepth);
}

// 5-point Gauss-Legendre nodes and weights on [-1, 1] (exact up to degree 9)
const GL5_NODES = [
  -0.906179845938664,
  -0.5384693101056831,
  0,
  0.5384693101056831,
  0.906179845938664,
];
const GL5_WEIGHTS = [
  0.23692688505618908,
  0.47862867049936647,
  0.5688888888888889,
  0.47862867049936647,
  0.23692688505618908,
];

export function integrateGaussLegendre(f, a, b, panels = 16) {
  const h = (b - a) / panels;
  let total = 0;
  for (let p = 0; p < panels; p++) {
    const x0 = a + p * h;
    const mid = x0 + 0.5 * h;
    const half = 0.5 * h;
    let panelSum = 0;
    for (let k = 0; k < 5; k++) {
      panelSum += GL5_WEIGHTS[k] * f(mid + half * GL5_NODES[k]);
    }
    total += half * panelSum;
  }
  return total;
}

/**
 * Complex contour integral \int_gamma f(z) dz where gamma(t) and dgamma(t)
 * are parameterized on t in [t0, t1]. Uses periodic trapezoid rule (exponentially
 * convergent on closed analytic loops) or composite Gauss-Legendre for open curves.
 */
export function contourIntegral(f, gamma, dgamma, t0 = 0, t1 = 2 * Math.PI, { panels = 64, closed = true } = {}) {
  if (closed) {
    const dt = (t1 - t0) / panels;
    let acc = complex(0, 0);
    for (let i = 0; i < panels; i++) {
      const t = t0 + i * dt;
      acc = cAdd(acc, cMul(f(gamma(t)), dgamma(t)));
    }
    return cScale(acc, dt);
  }
  const h = (t1 - t0) / panels;
  let acc = complex(0, 0);
  for (let p = 0; p < panels; p++) {
    const mid = t0 + (p + 0.5) * h;
    const half = 0.5 * h;
    for (let k = 0; k < 5; k++) {
      const t = mid + half * GL5_NODES[k];
      acc = cAdd(acc, cScale(cMul(f(gamma(t)), dgamma(t)), half * GL5_WEIGHTS[k]));
    }
  }
  return acc;
}

// ---------- Root Finding ----------

export function bisect(f, a, b, { tol = 1e-12, maxIter = 100 } = {}) {
  let lo = a;
  let hi = b;
  let flo = f(lo);
  let fhi = f(hi);
  if (Math.abs(flo) <= tol) return { root: lo, iterations: 0, converged: true };
  if (Math.abs(fhi) <= tol) return { root: hi, iterations: 0, converged: true };
  if (flo * fhi > 0) {
    throw new Error('bisect: root is not bracketed (f(a) and f(b) have the same sign)');
  }
  for (let iter = 1; iter <= maxIter; iter++) {
    const mid = 0.5 * (lo + hi);
    const fmid = f(mid);
    if (Math.abs(fmid) <= tol || 0.5 * Math.abs(hi - lo) <= tol) {
      return { root: mid, iterations: iter, converged: true };
    }
    if (flo * fmid <= 0) {
      hi = mid;
      fhi = fmid;
    } else {
      lo = mid;
      flo = fmid;
    }
  }
  return { root: 0.5 * (lo + hi), iterations: maxIter, converged: false };
}

/**
 * Brent's bracketed root-finding algorithm (superlinear convergence with guaranteed bracket).
 */
export function brent(f, a, b, { tol = 1e-12, maxIter = 100 } = {}) {
  let x0 = a;
  let x1 = b;
  let f0 = f(x0);
  let f1 = f(x1);
  if (Math.abs(f0) <= tol) return { root: x0, iterations: 0, converged: true };
  if (Math.abs(f1) <= tol) return { root: x1, iterations: 0, converged: true };
  if (f0 * f1 > 0) {
    throw new Error('brent: root is not bracketed');
  }

  let x2 = x0;
  let f2 = f0;
  let d = x1 - x0;
  let e = d;

  for (let iter = 1; iter <= maxIter; iter++) {
    if ((f1 > 0 && f2 > 0) || (f1 < 0 && f2 < 0)) {
      x2 = x0;
      f2 = f0;
      d = x1 - x0;
      e = d;
    }
    if (Math.abs(f2) < Math.abs(f1)) {
      x0 = x1;
      x1 = x2;
      x2 = x0;
      f0 = f1;
      f1 = f2;
      f2 = f0;
    }

    const tol1 = 2 * Number.EPSILON * Math.abs(x1) + 0.5 * tol;
    const xm = 0.5 * (x2 - x1);
    if (Math.abs(xm) <= tol1 || f1 === 0) {
      return { root: x1, iterations: iter, converged: true };
    }

    if (Math.abs(e) >= tol1 && Math.abs(f0) > Math.abs(f1)) {
      const s = f1 / f0;
      let p;
      let q;
      if (x0 === x2) {
        p = 2 * xm * s;
        q = 1 - s;
      } else {
        const q0 = f0 / f2;
        const r = f1 / f2;
        p = s * (2 * xm * q0 * (q0 - r) - (x1 - x0) * (r - 1));
        q = (q0 - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) q = -q;
      p = Math.abs(p);
      const min1 = 3 * xm * q - Math.abs(tol1 * q);
      const min2 = Math.abs(e * q);
      if (2 * p < (min1 < min2 ? min1 : min2)) {
        e = d;
        d = p / q;
      } else {
        d = xm;
        e = d;
      }
    } else {
      d = xm;
      e = d;
    }

    x0 = x1;
    f0 = f1;
    if (Math.abs(d) > tol1) {
      x1 += d;
    } else {
      x1 += xm >= 0 ? Math.abs(tol1) : -Math.abs(tol1);
    }
    f1 = f(x1);
  }
  return { root: x1, iterations: maxIter, converged: false };
}

export function newtonRaphson(f, df, x0, { tol = 1e-12, maxIter = 50 } = {}) {
  let x = x0;
  for (let iter = 1; iter <= maxIter; iter++) {
    const fx = f(x);
    if (Math.abs(fx) <= tol) return { root: x, iterations: iter - 1, converged: true };
    const dfx = df ? df(x) : diffCentral(f, x);
    if (Math.abs(dfx) <= EPS) {
      return { root: x, iterations: iter, converged: false };
    }
    const next = x - fx / dfx;
    if (Math.abs(next - x) <= tol * (1 + Math.abs(next))) {
      return { root: next, iterations: iter, converged: true };
    }
    x = next;
  }
  return { root: x, iterations: maxIter, converged: false };
}

// ---------- ODE Solvers (vector state y: number[]) ----------

export function rk4Step(f, t, y, dt) {
  const n = y.length;
  const k1 = f(t, y);
  const y2 = new Array(n);
  for (let i = 0; i < n; i++) y2[i] = y[i] + 0.5 * dt * k1[i];
  const k2 = f(t + 0.5 * dt, y2);
  const y3 = new Array(n);
  for (let i = 0; i < n; i++) y3[i] = y[i] + 0.5 * dt * k2[i];
  const k3 = f(t + 0.5 * dt, y3);
  const y4 = new Array(n);
  for (let i = 0; i < n; i++) y4[i] = y[i] + dt * k3[i];
  const k4 = f(t + dt, y4);
  const next = new Array(n);
  for (let i = 0; i < n; i++) {
    next[i] = y[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  return next;
}

export function rk4Integrate(f, y0, t0, t1, steps = 200) {
  const dt = (t1 - t0) / steps;
  const t = new Array(steps + 1);
  const y = new Array(steps + 1);
  t[0] = t0;
  y[0] = y0.slice();
  for (let i = 0; i < steps; i++) {
    t[i + 1] = i === steps - 1 ? t1 : t0 + (i + 1) * dt;
    y[i + 1] = rk4Step(f, t[i], y[i], t[i + 1] - t[i]);
  }
  return { t, y };
}

/**
 * Adaptive Dormand-Prince RK4(5) integrator with step-size control.
 */
export function rk45Integrate(f, y0, t0, t1, { absTol = 1e-9, relTol = 1e-7, maxSteps = 10000 } = {}) {
  const n = y0.length;
  const dir = t1 >= t0 ? 1 : -1;
  let h = (t1 - t0) / 100;
  let tCur = t0;
  let yCur = y0.slice();
  const ts = [t0];
  const ys = [y0.slice()];

  const linComb = (base, terms) => {
    const out = base.slice();
    for (const [coef, vec] of terms) {
      for (let i = 0; i < n; i++) out[i] += coef * vec[i];
    }
    return out;
  };

  let k1 = f(tCur, yCur);
  let steps = 0;

  while (dir * (t1 - tCur) > 1e-14 && steps < maxSteps) {
    if (dir * (tCur + h - t1) > 0) h = t1 - tCur;

    const k2 = f(tCur + (1 / 5) * h, linComb(yCur, [[(1 / 5) * h, k1]]));
    const k3 = f(
      tCur + (3 / 10) * h,
      linComb(yCur, [
        [(3 / 40) * h, k1],
        [(9 / 40) * h, k2],
      ])
    );
    const k4 = f(
      tCur + (4 / 5) * h,
      linComb(yCur, [
        [(44 / 45) * h, k1],
        [(-56 / 15) * h, k2],
        [(32 / 9) * h, k3],
      ])
    );
    const k5 = f(
      tCur + (8 / 9) * h,
      linComb(yCur, [
        [(19372 / 6561) * h, k1],
        [(-25360 / 2187) * h, k2],
        [(64448 / 6561) * h, k3],
        [(-212 / 729) * h, k4],
      ])
    );
    const k6 = f(
      tCur + h,
      linComb(yCur, [
        [(9017 / 3168) * h, k1],
        [(-355 / 33) * h, k2],
        [(46732 / 5247) * h, k3],
        [(49 / 176) * h, k4],
        [(-5103 / 18656) * h, k5],
      ])
    );

    // 5th-order solution (also FSAL node)
    const y5 = linComb(yCur, [
      [(35 / 384) * h, k1],
      [(500 / 1113) * h, k3],
      [(125 / 192) * h, k4],
      [(-2187 / 6784) * h, k5],
      [(11 / 84) * h, k6],
    ]);
    const k7 = f(tCur + h, y5);

    // Error estimate y5 - y4
    let errNorm = 0;
    for (let i = 0; i < n; i++) {
      const err =
        h *
        ((71 / 57600) * k1[i] +
          (-71 / 16695) * k3[i] +
          (71 / 1920) * k4[i] +
          (-17253 / 339200) * k5[i] +
          (22 / 525) * k6[i] +
          (-1 / 40) * k7[i]);
      const scale = absTol + relTol * Math.max(Math.abs(yCur[i]), Math.abs(y5[i]));
      errNorm += (err / scale) ** 2;
    }
    errNorm = Math.sqrt(errNorm / n);

    if (errNorm <= 1 || Math.abs(h) <= 1e-13) {
      tCur += h;
      yCur = y5;
      k1 = k7;
      ts.push(tCur);
      ys.push(yCur.slice());
      steps++;
    }

    const factor = errNorm === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * errNorm ** -0.2));
    h *= factor;
  }

  return { t: ts, y: ys };
}
