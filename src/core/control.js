/**
 * Pure numerical core for Module 4 (Linear Systems & Control — מערכות לינאריות ובקרה).
 * Zero DOM dependencies — runs directly in Node (`node --test`) and in the offline bundle.
 *
 * Implements:
 * - Transfer function algebra (series, parallel, feedback), pole/zero & DC-gain/type analysis
 * - Canonical 2nd-order analytic step/frequency formulas
 * - General proper transfer function time-domain simulation (controllable canonical form + RK45
 *   with Brent-refined peak time t_p / overshoot M_p, rise time t_r, 2%/5% settling time, IAE/ISE)
 * - Exact Bode frequency response (analytic factored unwrapped phase) + algebraic Gain/Phase margins
 * - Nyquist contour generation, critical-point distance (modulus margin), and Z = N + P criterion
 * - Evans Root Locus (asymptotes, real-axis segments, breakaway/break-in points, departure/arrival
 *   angles, jω-crossings, continuous branch tracking)
 * - Routh-Hurwitz stability table (normal, Case 1 ε-replacement, Case 2 auxiliary polynomial) +
 *   exact parametric gain stability range for D(s) + K·N(s) = 0
 * - PID closed-loop simulator (output y(t), control u(t), disturbance rejection, Ziegler-Nichols)
 * - Hebrew step-by-step derivation builders for every sub-lab
 */

import { EPS, RAD_TO_DEG, DEG_TO_RAD, clamp, approxEqual, logspace, formatNum } from './math.js';
import { complex, cAdd, cSub, cMul, cDiv, cAbs, cArg } from './complex.js';
import {
  polyTrim,
  polyDegree,
  polyEval,
  polyEvalComplex,
  polyScale,
  polyAdd,
  polySub,
  polyMul,
  polyDeriv,
  polyRoots,
  polyFormat,
} from './poly.js';
import { brent, rk45Integrate } from './calculus.js';
import { magToDb } from './units.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function fmtComplex(z, sigFigs = 4) {
  const re = Math.abs(z.re) < 1e-10 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-10 ? 0 : z.im;
  if (im === 0) return fmt(re, sigFigs);
  const absIm = Math.abs(im);
  const imStr = approxEqual(absIm, 1, 1e-9, 1e-9) ? 'j' : `${fmt(absIm, sigFigs)}j`;
  if (re === 0) return im < 0 ? `-${imStr}` : imStr;
  return `${fmt(re, sigFigs)} ${im < 0 ? '-' : '+'} ${imStr}`;
}

function wrapDeg180(deg) {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a <= -180 + 1e-12) a = 180;
  return a;
}

// ============================================================================
// 1. TRANSFER FUNCTION REPRESENTATION & ALGEBRA
// ============================================================================

/**
 * Parse a comma- or whitespace-separated list of descending polynomial coefficients.
 */
export function parseCoeffList(input) {
  if (Array.isArray(input)) {
    const arr = input.map(Number);
    if (arr.length === 0 || arr.some((v) => !Number.isFinite(v))) {
      throw new RangeError('מקדמי הפולינום חייבים להיות מספרים סופיים.');
    }
    return polyTrim(arr, 0);
  }
  const tokens = String(input ?? '')
    .trim()
    .split(/[\s,;]+/)
    .filter((t) => t.length > 0);
  if (tokens.length === 0) {
    throw new RangeError('נא להזין לפחות מקדם אחד לפולינום.');
  }
  const nums = tokens.map((t) => Number(t));
  if (nums.some((v) => !Number.isFinite(v))) {
    throw new RangeError('נמצא ערך לא מספרי ברשימת המקדמים.');
  }
  return polyTrim(nums, 0);
}

/**
 * Create a validated transfer function G(s) = num(s) / den(s) with positive leading denominator coefficient.
 */
export function createTF(numRaw, denRaw) {
  let num = parseCoeffList(numRaw);
  let den = parseCoeffList(denRaw);
  const denMax = Math.max(...den.map((v) => Math.abs(v)));
  if (denMax <= EPS) {
    throw new RangeError('מכנה פונקציית התמסורת לא יכול להיות פולינום האפס.');
  }
  den = polyTrim(den, denMax * 1e-14);
  const numMax = Math.max(...num.map((v) => Math.abs(v)));
  num = numMax <= EPS ? [0] : polyTrim(num, numMax * 1e-14);

  if (den[0] < 0) {
    num = num.map((c) => -c);
    den = den.map((c) => -c);
  }
  return { num, den };
}

export function tfScale(tf, k) {
  const g = createTF(tf.num, tf.den);
  if (!Number.isFinite(k)) throw new RangeError('ההגבר K חייב להיות מספר סופי.');
  return createTF(polyScale(g.num, k), g.den);
}

export function tfSeries(g1, g2) {
  const a = createTF(g1.num, g1.den);
  const b = createTF(g2.num, g2.den);
  return createTF(polyMul(a.num, b.num), polyMul(a.den, b.den));
}

export function tfParallel(g1, g2) {
  const a = createTF(g1.num, g1.den);
  const b = createTF(g2.num, g2.den);
  return createTF(
    polyAdd(polyMul(a.num, b.den), polyMul(b.num, a.den)),
    polyMul(a.den, b.den)
  );
}

/**
 * Feedback interconnection: T(s) = G(s) / (1 - sign * G(s) * H(s)).
 * Default sign = -1 gives standard negative feedback G / (1 + GH).
 */
export function tfFeedback(G, H = { num: [1], den: [1] }, sign = -1) {
  const g = createTF(G.num, G.den);
  const h = createTF(H.num, H.den);
  const num = polyMul(g.num, h.den);
  const dgdh = polyMul(g.den, h.den);
  const ngnh = polyMul(g.num, h.num);
  const den = sign < 0 ? polyAdd(dgdh, ngnh) : polySub(dgdh, ngnh);
  return createTF(num, den);
}

export function tfEval(tf, s) {
  const z = typeof s === 'number' ? complex(s, 0) : s;
  const nVal = polyEvalComplex(tf.num, z);
  const dVal = polyEvalComplex(tf.den, z);
  return cDiv(nVal, dVal);
}

export function tfEvalFreq(tf, omega) {
  return tfEval(tf, complex(0, omega));
}

export function tfFormat(tf, sigFigs = 4) {
  const numStr = polyFormat(tf.num, 's', sigFigs);
  const denStr = polyFormat(tf.den, 's', sigFigs);
  return {
    numStr,
    denStr,
    text: `(${numStr}) / (${denStr})`,
  };
}

/**
 * Split a polynomial P(s) evaluated at s = jω into real & imaginary parts in u = ω²:
 *   P(jω) = evenPoly(u) + j·ω·oddPoly(u)
 * where evenPoly and oddPoly are descending polynomials in u = ω².
 */
function polyEvenOddAtJw(coeffs) {
  const p = polyTrim(coeffs, 0);
  const deg = p.length - 1;
  const maxEvenDeg = Math.floor(deg / 2);
  const maxOddDeg = deg >= 1 ? Math.floor((deg - 1) / 2) : -1;
  const even = new Array(maxEvenDeg + 1).fill(0);
  const odd = maxOddDeg >= 0 ? new Array(maxOddDeg + 1).fill(0) : [0];

  for (let i = 0; i <= deg; i++) {
    const power = deg - i;
    const c = p[i];
    if (power % 2 === 0) {
      const m = power / 2;
      const sign = m % 2 === 0 ? 1 : -1;
      even[maxEvenDeg - m] = sign * c;
    } else {
      const m = (power - 1) / 2;
      const sign = m % 2 === 0 ? 1 : -1;
      odd[maxOddDeg - m] = sign * c;
    }
  }
  return { even: polyTrim(even, 0), odd: polyTrim(odd, 0) };
}

/**
 * Count trailing near-zero coefficients (multiplicity of root s = 0).
 */
function countOriginMultiplicity(coeffs) {
  const maxAbs = Math.max(...coeffs.map((c) => Math.abs(c)));
  if (maxAbs <= EPS) return 0;
  const tol = maxAbs * 1e-12;
  let count = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    if (Math.abs(coeffs[i]) <= tol) count++;
    else break;
  }
  return count;
}

/**
 * Classify stability of a set of poles (handling repeated jω-axis poles as unstable).
 */
export function classifyPoleStability(poles, tol = 1e-8) {
  let lhp = 0;
  let jw = 0;
  let rhp = 0;
  const jwPoles = [];
  for (const p of poles) {
    if (p.re > tol) rhp++;
    else if (p.re < -tol) lhp++;
    else {
      jw++;
      jwPoles.push(p);
    }
  }
  let repeatedJw = false;
  for (let i = 0; i < jwPoles.length; i++) {
    for (let j = i + 1; j < jwPoles.length; j++) {
      if (cAbs(cSub(jwPoles[i], jwPoles[j])) < 1e-4) {
        repeatedJw = true;
      }
    }
  }
  let status = 'stable';
  let statusHe = 'יציבה אסימפטוטית';
  if (rhp > 0 || repeatedJw) {
    status = 'unstable';
    statusHe = repeatedJw && rhp === 0 ? 'לא יציבה (קטבים כפולים על הציר המדומה)' : 'לא יציבה';
  } else if (jw > 0) {
    status = 'marginal';
    statusHe = 'יציבה גבולית';
  }
  return { lhp, jw, rhp, repeatedJw, status, statusHe };
}

/**
 * Comprehensive structural analysis of a transfer function G(s).
 */
export function analyzeTF(tfRaw) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const order = polyDegree(tf.den);
  const numOrder = polyDegree(tf.num);
  const relativeDegree = order - numOrder;
  const isProper = relativeDegree >= 0;
  const isStrictlyProper = relativeDegree > 0;

  const zeros = polyRoots(tf.num);
  const poles = polyRoots(tf.den);
  const stability = classifyPoleStability(poles);

  const polesAtOrigin = countOriginMultiplicity(tf.den);
  const zerosAtOrigin = countOriginMultiplicity(tf.num);
  const systemType = Math.max(0, polesAtOrigin - zerosAtOrigin);

  // Lowest nonzero coefficients for low-frequency gain
  const numLow = tf.num[tf.num.length - 1 - zerosAtOrigin] ?? 0;
  const denLow = tf.den[tf.den.length - 1 - polesAtOrigin] ?? 1;
  const lowFreqGain = numLow / denLow;
  const highFreqGain = tf.num[0] / tf.den[0];

  let dcGain;
  if (Math.abs(numLow) <= EPS) dcGain = 0;
  else if (polesAtOrigin > zerosAtOrigin) dcGain = Math.sign(lowFreqGain) * Infinity;
  else if (zerosAtOrigin > polesAtOrigin) dcGain = 0;
  else dcGain = lowFreqGain;

  // Unity-feedback open-loop static error constants (Kp, Kv, Ka)
  const calcLimitSK = (k) => {
    const netPower = k + zerosAtOrigin - polesAtOrigin;
    if (Math.abs(numLow) <= EPS) return 0;
    if (netPower > 0) return 0;
    if (netPower < 0) return Math.sign(lowFreqGain) * Infinity;
    return lowFreqGain;
  };
  const Kp = calcLimitSK(0);
  const Kv = calcLimitSK(1);
  const Ka = calcLimitSK(2);

  const essStep = !Number.isFinite(Kp) ? 0 : Math.abs(1 + Kp) <= EPS ? Infinity : 1 / (1 + Kp);
  const essRamp = !Number.isFinite(Kv) ? 0 : Math.abs(Kv) <= EPS ? Infinity : 1 / Kv;
  const essParabola = !Number.isFinite(Ka) ? 0 : Math.abs(Ka) <= EPS ? Infinity : 1 / Ka;

  // Dominant pole (closest LHP pole to imaginary axis)
  const lhpPoles = poles.filter((p) => p.re < -1e-9);
  let dominantPole = null;
  if (lhpPoles.length > 0) {
    lhpPoles.sort((a, b) => Math.abs(a.re) - Math.abs(b.re));
    const p = lhpPoles[0];
    const wn = cAbs(p);
    const zeta = wn > EPS ? -p.re / wn : 1;
    dominantPole = { pole: p, sigma: -p.re, wd: Math.abs(p.im), wn, zeta };
  }

  // Detect exact canonical 1st-order or 2nd-order all-pole form
  let canonicalSecondOrder = null;
  if (order === 2 && numOrder === 0) {
    const a2 = tf.den[0];
    const a1 = tf.den[1];
    const a0 = tf.den[2];
    if (a0 > EPS && a1 >= 0) {
      const wn = Math.sqrt(a0 / a2);
      const zeta = a1 / (2 * a2 * wn);
      const K = tf.num[0] / a0;
      canonicalSecondOrder = { wn, zeta, K, specs: secondOrderStepSpecs(wn, zeta, K) };
    }
  }
  let canonicalFirstOrder = null;
  if (order === 1 && numOrder === 0 && tf.den[1] > EPS) {
    const tau = tf.den[0] / tf.den[1];
    const K = tf.num[0] / tf.den[1];
    canonicalFirstOrder = { tau, K, cutoffOmega: 1 / tau };
  }

  return {
    tf,
    order,
    numOrder,
    relativeDegree,
    isProper,
    isStrictlyProper,
    zeros,
    poles,
    polesAtOrigin,
    zerosAtOrigin,
    systemType,
    lowFreqGain,
    highFreqGain,
    dcGain,
    errorConstants: { Kp, Kv, Ka, essStep, essRamp, essParabola },
    stability,
    dominantPole,
    canonicalFirstOrder,
    canonicalSecondOrder,
    formatted: tfFormat(tf),
  };
}

// ============================================================================
// 2. CANONICAL 2ND-ORDER ANALYTIC FORMULAS & GENERAL TIME-DOMAIN SIMULATION
// ============================================================================

/**
 * Exact closed-form formulas for canonical 2nd-order system:
 *   G(s) = K * wn^2 / (s^2 + 2*zeta*wn*s + wn^2)
 */
export function secondOrderStepSpecs(wn, zeta, K = 1) {
  if (!Number.isFinite(wn) || wn <= 0) {
    throw new RangeError('התדירות הטבעית ωₙ חייבת להיות גדולה מ-0.');
  }
  if (!Number.isFinite(zeta) || zeta < 0) {
    throw new RangeError('יחס הריסון ζ חייב להיות אי-שלילי (ζ ≥ 0).');
  }

  const sigma = zeta * wn;
  let regime;
  let wd = 0;
  let overshootRatio = 0;
  let peakTime = Infinity;
  let riseTime0_100 = Infinity;
  let settlingTime2Approx = sigma > EPS ? 4 / sigma : Infinity;
  let settlingTime5Approx = sigma > EPS ? 3 / sigma : Infinity;
  let settlingTime2ExactEnv = Infinity;
  let evaluate;

  if (Math.abs(zeta) < 1e-12) {
    regime = 'undamped';
    wd = wn;
    overshootRatio = 1;
    peakTime = Math.PI / wn;
    riseTime0_100 = Math.PI / (2 * wn);
    evaluate = (t) => K * (1 - Math.cos(wn * t));
  } else if (zeta < 1 - 1e-12) {
    regime = 'underdamped';
    const sq = Math.sqrt(1 - zeta * zeta);
    wd = wn * sq;
    const beta = Math.atan2(sq, zeta);
    overshootRatio = Math.exp((-Math.PI * zeta) / sq);
    peakTime = Math.PI / wd;
    riseTime0_100 = (Math.PI - beta) / wd;
    settlingTime2ExactEnv = -Math.log(0.02 * sq) / sigma;
    evaluate = (t) => K * (1 - (Math.exp(-sigma * t) / sq) * Math.sin(wd * t + beta));
  } else if (Math.abs(zeta - 1) <= 1e-12) {
    regime = 'critically-damped';
    const errFn = (t) => Math.exp(-wn * t) * (1 + wn * t);
    evaluate = (t) => K * (1 - errFn(t));
    // Exact root of e^{-u}(1 + u) = 0.02 via Brent
    const uStar = brent((u) => Math.exp(-u) * (1 + u) - 0.02, 3, 8, { tol: 1e-13 }).root;
    settlingTime2ExactEnv = uStar / wn;
  } else {
    regime = 'overdamped';
    const sq = Math.sqrt(zeta * zeta - 1);
    const a = zeta * wn;
    const d = wn * sq;
    const slowRate = a - d; // |s1| > 0
    // Cancellation-free & overflow-free error fraction 1 - y(t)/K, continuous across zeta -> 1+
    const errFn = (t) => {
      const x = 2 * d * t;
      const expNeg2dt = Math.exp(-x);
      const sinhRatio = x > 1e-7 ? -Math.expm1(-x) / x : 1 - 0.5 * x + (x * x) / 6;
      return Math.exp(-slowRate * t) * (0.5 * (1 + expNeg2dt) + a * t * sinhRatio);
    };
    evaluate = (t) => K * (1 - errFn(t));
    let tHi = 6 / slowRate;
    while (errFn(tHi) > 0.02 && tHi < 1e9 / slowRate) tHi *= 2;
    settlingTime2ExactEnv = brent((t) => errFn(t) - 0.02, 0, tHi, { tol: 1e-12 }).root;
  }

  // Frequency-domain resonant peak & -3 dB bandwidth
  const hasResonance = zeta > 0 && zeta < Math.SQRT1_2;
  const resonantPeak = hasResonance ? 1 / (2 * zeta * Math.sqrt(1 - zeta * zeta)) : zeta === 0 ? Infinity : 1;
  const resonantFreq = hasResonance ? wn * Math.sqrt(1 - 2 * zeta * zeta) : zeta === 0 ? wn : 0;
  const bandwidth = wn * Math.sqrt(1 - 2 * zeta * zeta + Math.sqrt(4 * zeta ** 4 - 4 * zeta * zeta + 2));

  return {
    wn,
    zeta,
    K,
    sigma,
    wd,
    regime,
    overshootRatio,
    overshootPercent: overshootRatio * 100,
    peakTime,
    riseTime0_100,
    settlingTime2Approx,
    settlingTime5Approx,
    settlingTime2ExactEnv,
    resonantPeak,
    resonantPeakDb: magToDb(resonantPeak),
    resonantFreq,
    bandwidth,
    evaluate,
  };
}

/**
 * Convert any proper transfer function G(s) = N(s)/D(s) into controllable canonical form:
 *   dx_k/dt = x_{k+1} (k = 0..n-2),  dx_{n-1}/dt = -sum(a_k * x_k) + u(t)
 *   y(t)    = sum(bTilde_k * x_k) + d * u(t)
 */
export function tfToStateSpace(tfRaw) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const n = tf.den.length - 1;
  const m = tf.num.length - 1;
  if (m > n) {
    throw new RangeError('פונקציית התמסורת אינה כשרה (Improper: מעלת המונה גדולה ממעלת המכנה).');
  }
  const lead = tf.den[0];
  const a = new Array(n); // ascending power index: a[k] is coeff of s^k
  for (let k = 0; k < n; k++) {
    a[k] = tf.den[n - k] / lead;
  }
  const bPad = new Array(n + 1).fill(0);
  for (let k = 0; k <= m; k++) {
    bPad[k] = tf.num[m - k] / lead;
  }
  const d = bPad[n];
  const bTilde = new Array(n);
  for (let k = 0; k < n; k++) {
    bTilde[k] = bPad[k] - d * a[k];
  }
  return { n, a, bTilde, d };
}

/**
 * Auto-select a sensible simulation horizon tEnd from pole locations.
 */
export function chooseSimHorizon(analysis) {
  const poles = analysis.poles;
  if (poles.length === 0) return 5;

  const nonZeroMags = poles.map((p) => cAbs(p)).filter((m) => m > 1e-6);
  const maxMag = nonZeroMags.length > 0 ? Math.max(...nonZeroMags) : 1;

  if (analysis.stability.status === 'stable') {
    const minSigma = Math.min(...poles.map((p) => Math.abs(p.re)));
    const base = 7.5 / Math.max(minSigma, 1e-3);
    // Ensure lightly damped systems show enough oscillations
    const maxWd = Math.max(...poles.map((p) => Math.abs(p.im)));
    const oscMin = maxWd > 1e-6 ? Math.min(6 * ((2 * Math.PI) / maxWd), base * 1.4) : 0;
    return clamp(Math.max(base, oscMin), 0.2, 60);
  }

  if (analysis.stability.status === 'marginal') {
    const jwFreqs = poles.filter((p) => Math.abs(p.re) <= 1e-8 && Math.abs(p.im) > 1e-6).map((p) => Math.abs(p.im));
    if (jwFreqs.length > 0) {
      return clamp((4 * 2 * Math.PI) / Math.min(...jwFreqs), 1, 30);
    }
    return clamp(6 / Math.max(maxMag, 0.5), 2, 15);
  }

  // Unstable
  const maxPosRe = Math.max(0.2, ...poles.filter((p) => p.re > 0).map((p) => p.re));
  return clamp(4.5 / maxPosRe, 0.5, 12);
}

/**
 * Simulate the step response of any proper rational transfer function G(s)
 * via controllable canonical form and adaptive Dormand-Prince RK45.
 * Computes high-precision peak time t_p & overshoot M_p via Brent refinement on dy/dt = 0.
 */
export function simulateStepResponse(
  tfRaw,
  { tEnd = null, numPoints = 320, inputAmplitude = 1, absTol = 1e-10, relTol = 1e-9 } = {}
) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const analysis = analyzeTF(tf);
  if (!analysis.isProper) {
    throw new RangeError('לא ניתן לסמלץ תגובת מדרגה עבור פונקציית תמסורת לא כשרה (deg N > deg D).');
  }
  const ss = tfToStateSpace(tf);
  const horizon = tEnd !== null && Number.isFinite(tEnd) && tEnd > 0 ? tEnd : chooseSimHorizon(analysis);
  const steps = Math.max(60, Math.min(1200, Math.round(numPoints)));
  const dt = horizon / steps;

  const t = new Array(steps + 1);
  const y = new Array(steps + 1);
  const yDot = new Array(steps + 1);

  if (ss.n === 0) {
    for (let i = 0; i <= steps; i++) {
      t[i] = i * dt;
      y[i] = ss.d * inputAmplitude;
      yDot[i] = 0;
    }
    return {
      tf,
      t,
      y,
      yDot,
      tEnd: horizon,
      inputAmplitude,
      stability: analysis.stability,
      yss: ss.d * inputAmplitude,
      yPeak: ss.d * inputAmplitude,
      peakTime: 0,
      overshootPercent: 0,
      riseTime10_90: 0,
      riseTime0_100: 0,
      settlingTime2: 0,
      settlingTime5: 0,
      steadyStateError: inputAmplitude - ss.d * inputAmplitude,
      iae: Math.abs(inputAmplitude - ss.d * inputAmplitude) * horizon,
      ise: (inputAmplitude - ss.d * inputAmplitude) ** 2 * horizon,
      diverged: false,
    };
  }

  const { n, a, bTilde, d } = ss;
  const rhs = (_time, x) => {
    const dx = new Array(n);
    for (let k = 0; k < n - 1; k++) dx[k] = x[k + 1];
    let last = inputAmplitude;
    for (let k = 0; k < n; k++) last -= a[k] * x[k];
    dx[n - 1] = last;
    return dx;
  };
  const evalOut = (x) => {
    let val = d * inputAmplitude;
    for (let k = 0; k < n; k++) val += bTilde[k] * x[k];
    return val;
  };
  const evalOutDot = (x) => {
    const dx = rhs(0, x);
    let val = 0;
    for (let k = 0; k < n; k++) val += bTilde[k] * dx[k];
    return val;
  };

  let xCur = new Array(n).fill(0);
  const states = new Array(steps + 1);
  t[0] = 0;
  y[0] = evalOut(xCur);
  yDot[0] = evalOutDot(xCur);
  states[0] = xCur.slice();

  let diverged = false;
  let actualLen = steps + 1;
  const bMax = bTilde.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const dcScale = Number.isFinite(analysis.dcGain) ? Math.abs(analysis.dcGain) : 0;
  const divergeLimit = 1e8 * Math.max(1, Math.abs(inputAmplitude) * Math.max(dcScale, Math.abs(d), bMax));

  for (let i = 0; i < steps; i++) {
    const t0 = i * dt;
    const t1 = i === steps - 1 ? horizon : (i + 1) * dt;
    const seg = rk45Integrate(rhs, xCur, t0, t1, { absTol, relTol, maxSteps: 4000 });
    xCur = seg.y[seg.y.length - 1];
    const yVal = evalOut(xCur);
    if (!Number.isFinite(yVal) || Math.abs(yVal) > divergeLimit) {
      diverged = true;
      actualLen = i + 1;
      break;
    }
    t[i + 1] = t1;
    y[i + 1] = yVal;
    yDot[i + 1] = evalOutDot(xCur);
    states[i + 1] = xCur.slice();
  }

  const tOut = actualLen === steps + 1 ? t : t.slice(0, actualLen);
  const yOut = actualLen === steps + 1 ? y : y.slice(0, actualLen);
  const yDotOut = actualLen === steps + 1 ? yDot : yDot.slice(0, actualLen);

  // Compute transient metrics
  const isStable = analysis.stability.status === 'stable';
  const yss = isStable && Number.isFinite(analysis.dcGain) ? analysis.dcGain * inputAmplitude : null;
  const signRef = yss !== null && Math.abs(yss) > 1e-12 ? Math.sign(yss) : 1;

  // Locate global peak in signRef direction and refine with Brent on dy/dt = 0
  let peakIdx = 0;
  let bestVal = signRef * yOut[0];
  for (let i = 1; i < yOut.length; i++) {
    if (signRef * yOut[i] > bestVal) {
      bestVal = signRef * yOut[i];
      peakIdx = i;
    }
  }

  let peakTime = tOut[peakIdx];
  let yPeak = yOut[peakIdx];

  // Refine interior extremum via Brent on exact state derivative dy/dt = 0
  if (peakIdx > 0 && peakIdx < yOut.length - 1) {
    let bracketLo = -1;
    if (signRef * yDotOut[peakIdx - 1] >= 0 && signRef * yDotOut[peakIdx] <= 0) {
      bracketLo = peakIdx - 1;
    } else if (signRef * yDotOut[peakIdx] >= 0 && signRef * yDotOut[peakIdx + 1] <= 0) {
      bracketLo = peakIdx;
    }
    if (bracketLo >= 0) {
      const ta = tOut[bracketLo];
      const tb = tOut[bracketLo + 1];
      const xa = states[bracketLo];
      const evalAtTau = (tau) => {
        if (tau <= ta + 1e-15) return xa;
        const seg = rk45Integrate(rhs, xa, ta, tau, { absTol: 1e-12, relTol: 1e-11, maxSteps: 1000 });
        return seg.y[seg.y.length - 1];
      };
      try {
        const br = brent((tau) => evalOutDot(evalAtTau(tau)), ta, tb, { tol: 1e-12, maxIter: 60 });
        const xPeak = evalAtTau(br.root);
        const yRefined = evalOut(xPeak);
        if (Number.isFinite(yRefined) && signRef * yRefined >= bestVal - 1e-12) {
          peakTime = br.root;
          yPeak = yRefined;
        }
      } catch {
        // fallback to sampled peak
      }
    }
  }

  let overshootPercent = null;
  let riseTime10_90 = null;
  let riseTime0_100 = null;
  let settlingTime2 = null;
  let settlingTime5 = null;

  if (yss !== null && Math.abs(yss) > 1e-12) {
    overshootPercent = Math.max(0, (yPeak / yss - 1) * 100);
    if (overshootPercent < 1e-6) overshootPercent = 0;

    // Helper: first crossing of target fraction of yss
    const firstCross = (frac) => {
      const target = frac * yss;
      for (let i = 1; i < yOut.length; i++) {
        const aVal = (yOut[i - 1] - target) * signRef;
        const bVal = (yOut[i] - target) * signRef;
        if (aVal <= 0 && bVal >= 0 && bVal - aVal > 1e-15) {
          const w = -aVal / (bVal - aVal);
          return tOut[i - 1] + w * (tOut[i] - tOut[i - 1]);
        }
      }
      return null;
    };

    const t10 = firstCross(0.1);
    const t90 = firstCross(0.9);
    if (t10 !== null && t90 !== null && t90 >= t10) {
      riseTime10_90 = t90 - t10;
    }
    riseTime0_100 = firstCross(1.0);

    // Settling time (2% and 5% bands) scanning backward from horizon
    const findSettling = (bandFrac) => {
      const band = bandFrac * Math.abs(yss);
      if (Math.abs(yOut[yOut.length - 1] - yss) > band) return null;
      for (let i = yOut.length - 2; i >= 0; i--) {
        if (Math.abs(yOut[i] - yss) > band) {
          const eOut = Math.abs(yOut[i] - yss) - band;
          const eIn = band - Math.abs(yOut[i + 1] - yss);
          const denom = eOut + eIn;
          const frac = denom > 1e-15 ? eOut / denom : 1;
          return tOut[i] + frac * (tOut[i + 1] - tOut[i]);
        }
      }
      return 0;
    };
    settlingTime2 = findSettling(0.02);
    settlingTime5 = findSettling(0.05);
  }

  // Error integrals against unit/scaled reference r(t) = inputAmplitude
  let iae = 0;
  let ise = 0;
  for (let i = 1; i < tOut.length; i++) {
    const h = tOut[i] - tOut[i - 1];
    const e0 = inputAmplitude - yOut[i - 1];
    const e1 = inputAmplitude - yOut[i];
    iae += 0.5 * (Math.abs(e0) + Math.abs(e1)) * h;
    ise += 0.5 * (e0 * e0 + e1 * e1) * h;
  }

  return {
    tf,
    t: tOut,
    y: yOut,
    yDot: yDotOut,
    tEnd: horizon,
    inputAmplitude,
    stability: analysis.stability,
    yss,
    yPeak,
    peakTime,
    overshootPercent,
    riseTime10_90,
    riseTime0_100,
    settlingTime2,
    settlingTime5,
    steadyStateError: yss !== null ? inputAmplitude - yss : null,
    iae,
    ise,
    diverged,
  };
}

/**
 * Simulate impulse response for a strictly proper transfer function G(s).
 */
export function simulateImpulseResponse(tfRaw, { tEnd = null, numPoints = 260, absTol = 1e-10, relTol = 1e-9 } = {}) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const analysis = analyzeTF(tf);
  if (!analysis.isStrictlyProper) {
    throw new RangeError('תגובת הלם רציפה דורשת פונקציית תמסורת כשרה ממש (deg N < deg D).');
  }
  const ss = tfToStateSpace(tf);
  const horizon = tEnd !== null && Number.isFinite(tEnd) && tEnd > 0 ? tEnd : chooseSimHorizon(analysis);
  const steps = Math.max(60, Math.min(1000, Math.round(numPoints)));
  const dt = horizon / steps;
  const { n, a, bTilde } = ss;

  const rhs = (_time, x) => {
    const dx = new Array(n);
    for (let k = 0; k < n - 1; k++) dx[k] = x[k + 1];
    let last = 0;
    for (let k = 0; k < n; k++) last -= a[k] * x[k];
    dx[n - 1] = last;
    return dx;
  };
  const evalOut = (x) => {
    let val = 0;
    for (let k = 0; k < n; k++) val += bTilde[k] * x[k];
    return val;
  };

  let xCur = new Array(n).fill(0);
  xCur[n - 1] = 1; // impulse initial condition B = [0,...,0,1]^T
  const t = new Array(steps + 1);
  const y = new Array(steps + 1);
  t[0] = 0;
  y[0] = evalOut(xCur);

  const bMaxImp = bTilde.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const impDivergeLimit = 1e8 * Math.max(1, bMaxImp);

  for (let i = 0; i < steps; i++) {
    const t0 = i * dt;
    const t1 = i === steps - 1 ? horizon : (i + 1) * dt;
    const seg = rk45Integrate(rhs, xCur, t0, t1, { absTol, relTol, maxSteps: 3000 });
    xCur = seg.y[seg.y.length - 1];
    const yVal = evalOut(xCur);
    if (!Number.isFinite(yVal) || Math.abs(yVal) > impDivergeLimit) {
      return { tf, t: t.slice(0, i + 1), y: y.slice(0, i + 1), tEnd: horizon };
    }
    t[i + 1] = t1;
    y[i + 1] = yVal;
  }
  return { tf, t, y, tEnd: horizon };
}

// ============================================================================
// 3. BODE FREQUENCY RESPONSE & ALGEBRAIC STABILITY MARGINS (GM, PM)
// ============================================================================

/**
 * Group polynomial roots into: origin multiplicity, real non-zero roots, and complex conjugate pairs.
 */
function factorRootsForBode(roots) {
  let originCount = 0;
  const realRoots = [];
  const complexPairs = [];
  const used = new Array(roots.length).fill(false);

  for (let i = 0; i < roots.length; i++) {
    if (used[i]) continue;
    const r = roots[i];
    if (cAbs(r) < 1e-10) {
      originCount++;
      used[i] = true;
    } else if (Math.abs(r.im) < 1e-9) {
      realRoots.push(r.re);
      used[i] = true;
    } else {
      // Pair with conjugate
      let pairIdx = -1;
      let bestDist = Infinity;
      for (let j = i + 1; j < roots.length; j++) {
        if (used[j]) continue;
        const d = Math.hypot(roots[j].re - r.re, roots[j].im + r.im);
        if (d < bestDist) {
          bestDist = d;
          pairIdx = j;
        }
      }
      used[i] = true;
      if (pairIdx >= 0 && bestDist <= 1e-4 * Math.max(1, cAbs(r))) {
        used[pairIdx] = true;
        const sigma = 0.5 * (r.re + roots[pairIdx].re);
        const wd = 0.5 * (Math.abs(r.im) + Math.abs(roots[pairIdx].im));
        const wn = Math.hypot(sigma, wd);
        const zeta = -sigma / wn;
        complexPairs.push({ sigma, wd, wn, zeta });
      } else {
        // Unpaired near-real root: preserve exact polynomial order
        realRoots.push(r.re);
      }
    }
  }
  return { originCount, realRoots, complexPairs };
}

/**
 * Compute exact continuous unwrapped Bode phase (in degrees) of G(jω) at ω > 0
 * directly from factored poles and zeros — immune to 360° wrapping jumps.
 */
export function exactBodePhaseDeg(tfRaw, omega, cachedFactors = null) {
  const factors = cachedFactors || prepareBodeFactors(tfRaw);
  const { lowFreqSign, zFact, pFact } = factors;

  let phaseRad = (zFact.originCount - pFact.originCount) * (Math.PI / 2);
  if (lowFreqSign < 0) phaseRad -= Math.PI;

  const contrib = (fact, sign) => {
    for (const r of fact.realRoots) {
      // Factor (1 + jω/(-r)): if r < 0 (LHP), -r > 0 => +atan(ω/(-r)); if r > 0 (RHP) => -atan(ω/r)
      phaseRad += sign * Math.atan(omega / -r);
    }
    for (const pair of fact.complexPairs) {
      const u = omega / pair.wn;
      if (Math.abs(pair.sigma) < 1e-11) {
        // Purely imaginary pair: jumps by pi at ω = ω_n
        phaseRad += sign * (omega > pair.wn ? Math.PI : 0);
      } else {
        // (1 - u^2) + j*(2*zeta*u): LHP (zeta > 0) gives (0, +pi), RHP (zeta < 0) gives (-pi, 0)
        phaseRad += sign * Math.atan2(2 * pair.zeta * u, 1 - u * u);
      }
    }
  };

  contrib(zFact, +1);
  contrib(pFact, -1);

  return phaseRad * RAD_TO_DEG;
}

function prepareBodeFactors(tfRaw) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const z0 = countOriginMultiplicity(tf.num);
  const p0 = countOriginMultiplicity(tf.den);
  const numLow = tf.num[tf.num.length - 1 - z0] ?? 0;
  const denLow = tf.den[tf.den.length - 1 - p0] ?? 1;
  const lowFreqSign = numLow / denLow < 0 ? -1 : 1;
  const zFact = factorRootsForBode(polyRoots(tf.num));
  const pFact = factorRootsForBode(polyRoots(tf.den));
  return { tf, lowFreqSign, zFact, pFact };
}

/**
 * Evaluate straight-line Bode asymptotic magnitude (in dB) at ω > 0.
 */
function asymptoticMagDb(factors, omega) {
  const { tf, zFact, pFact } = factors;
  const z0 = countOriginMultiplicity(tf.num);
  const p0 = countOriginMultiplicity(tf.den);
  const numLow = tf.num[tf.num.length - 1 - z0] ?? 0;
  const denLow = tf.den[tf.den.length - 1 - p0] ?? 1;
  const Klow = Math.abs(numLow / denLow);
  if (Klow <= EPS) return -Infinity;

  let db = 20 * Math.log10(Klow) + 20 * (z0 - p0) * Math.log10(omega);
  for (const r of zFact.realRoots) {
    const wc = Math.abs(r);
    if (omega > wc) db += 20 * Math.log10(omega / wc);
  }
  for (const pair of zFact.complexPairs) {
    if (omega > pair.wn) db += 40 * Math.log10(omega / pair.wn);
  }
  for (const r of pFact.realRoots) {
    const wc = Math.abs(r);
    if (omega > wc) db -= 20 * Math.log10(omega / wc);
  }
  for (const pair of pFact.complexPairs) {
    if (omega > pair.wn) db -= 40 * Math.log10(omega / pair.wn);
  }
  return db;
}

/**
 * Choose automatic Bode decade span [wMin, wMax] covering all corner frequencies and crossovers.
 */
export function chooseBodeFreqRange(tfRaw, margins = null) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const roots = [...polyRoots(tf.num), ...polyRoots(tf.den)];
  const mags = roots.map((r) => cAbs(r)).filter((m) => m > 1e-6 && Number.isFinite(m));
  if (margins) {
    if (Number.isFinite(margins.wgc) && margins.wgc > 0) mags.push(margins.wgc);
    if (Number.isFinite(margins.wpc) && margins.wpc > 0) mags.push(margins.wpc);
  }
  if (mags.length === 0) return [0.01, 100];
  let eMin = Math.floor(Math.log10(Math.min(...mags))) - 1;
  let eMax = Math.ceil(Math.log10(Math.max(...mags))) + 1;
  if (eMax - eMin < 3) {
    eMin -= 1;
    eMax += 1;
  }
  eMin = clamp(eMin, -4, 3);
  eMax = clamp(eMax, eMin + 2, 6);
  return [10 ** eMin, 10 ** eMax];
}

/**
 * Exact algebraic Gain Margin (GM), Phase Margin (PM), crossover frequencies (wgc, wpc),
 * resonant peak (Mr, wr), and closed-loop -3 dB bandwidth.
 */
export function computeMargins(tfRaw) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const factors = prepareBodeFactors(tf);
  const { even: Ne, odd: No } = polyEvenOddAtJw(tf.num);
  const { even: De, odd: Do } = polyEvenOddAtJw(tf.den);

  // 1. Exact Gain Crossovers: |N(jω)|^2 - |D(jω)|^2 = 0 in u = ω^2
  const uPoly = [1, 0]; // polynomial "u"
  const numMagSq = polyAdd(polyMul(Ne, Ne), polyMul(uPoly, polyMul(No, No)));
  const denMagSq = polyAdd(polyMul(De, De), polyMul(uPoly, polyMul(Do, Do)));
  const gcPoly = polySub(numMagSq, denMagSq);

  const gainCrossovers = [];
  if (polyDegree(gcPoly) >= 1) {
    const uRoots = polyRoots(gcPoly);
    for (const r of uRoots) {
      if (Math.abs(r.im) < 1e-7 && r.re > 1e-12) {
        const w = Math.sqrt(r.re);
        const val = tfEvalFreq(tf, w);
        if (Math.abs(cAbs(val) - 1) < 1e-4) {
          const phaseDeg = exactBodePhaseDeg(tf, w, factors);
          // Continuous unwrapped phase margin: PM = 180° + φ(ω_gc)
          const pmDeg = 180 + phaseDeg;
          gainCrossovers.push({ omega: w, phaseDeg, pmDeg });
        }
      }
    }
  }
  gainCrossovers.sort((a, b) => a.omega - b.omega);

  // 2. Exact Phase Crossovers: Im(N(jω) * conj(D(jω))) = 0 => No(u)*De(u) - Ne(u)*Do(u) = 0 with Re(G(jω)) < 0
  const pcPoly = polySub(polyMul(No, De), polyMul(Ne, Do));
  const phaseCrossovers = [];
  if (polyDegree(pcPoly) >= 1) {
    const uRoots = polyRoots(pcPoly);
    for (const r of uRoots) {
      if (Math.abs(r.im) < 1e-7 && r.re > 1e-12) {
        const w = Math.sqrt(r.re);
        const val = tfEvalFreq(tf, w);
        if (val.re < -1e-12 && Math.abs(val.im) < 1e-4 * Math.max(1, cAbs(val))) {
          const mag = cAbs(val);
          const gm = 1 / mag;
          const gmDb = magToDb(gm);
          phaseCrossovers.push({ omega: w, mag, gm, gmDb, re: val.re });
        }
      }
    }
  }
  phaseCrossovers.sort((a, b) => a.omega - b.omega);

  // Select primary (most critical) GM & PM
  let primaryGM = { omega: null, gm: Infinity, gmDb: Infinity };
  if (phaseCrossovers.length > 0) {
    primaryGM = phaseCrossovers.reduce((best, cur) =>
      Math.abs(cur.gmDb) < Math.abs(best.gmDb) ? cur : best
    );
  }

  let primaryPM = { omega: null, pmDeg: Infinity, phaseDeg: null };
  if (gainCrossovers.length > 0) {
    primaryPM = gainCrossovers.reduce((best, cur) =>
      Math.abs(cur.pmDeg) < Math.abs(best.pmDeg) ? cur : best
    );
  }

  // -3 dB bandwidth (for finite nonzero DC gain)
  const analysis = analyzeTF(tf);
  let bandwidth = null;
  if (Number.isFinite(analysis.dcGain) && Math.abs(analysis.dcGain) > EPS) {
    const dcSq = analysis.dcGain * analysis.dcGain;
    // |G(jω)|^2 = 0.5 * dcSq  =>  2*|N|^2 - dcSq*|D|^2 = 0
    const bwPoly = polySub(polyScale(numMagSq, 2), polyScale(denMagSq, dcSq));
    if (polyDegree(bwPoly) >= 1) {
      const bwRoots = polyRoots(bwPoly)
        .filter((r) => Math.abs(r.im) < 1e-7 && r.re > 1e-12)
        .map((r) => Math.sqrt(r.re))
        .sort((a, b) => a - b);
      if (bwRoots.length > 0) bandwidth = bwRoots[0];
    }
  }

  return {
    gm: primaryGM.gm,
    gmDb: primaryGM.gmDb,
    wpc: primaryGM.omega,
    pmDeg: primaryPM.pmDeg,
    wgc: primaryPM.omega,
    phaseAtWgc: primaryPM.phaseDeg,
    gainCrossovers,
    phaseCrossovers,
    bandwidth,
  };
}

/**
 * Compute full Bode response over a log-spaced frequency grid.
 */
export function computeBode(tfRaw, { wMin = null, wMax = null, numPoints = 320 } = {}) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const factors = prepareBodeFactors(tf);
  const margins = computeMargins(tf);
  const [autoMin, autoMax] = chooseBodeFreqRange(tf, margins);
  const lo = wMin !== null && wMin > 0 ? wMin : autoMin;
  const hi = wMax !== null && wMax > lo ? wMax : autoMax;

  const omega = logspace(Math.log10(lo), Math.log10(hi), Math.max(40, numPoints));
  const mag = new Array(omega.length);
  const magDb = new Array(omega.length);
  const asympDb = new Array(omega.length);
  const phaseDeg = new Array(omega.length);

  let maxMag = -Infinity;
  let resonantFreq = omega[0];

  for (let i = 0; i < omega.length; i++) {
    const w = omega[i];
    const g = tfEvalFreq(tf, w);
    const m = cAbs(g);
    mag[i] = m;
    magDb[i] = m > 1e-30 ? magToDb(m) : -600;
    asympDb[i] = asymptoticMagDb(factors, w);
    phaseDeg[i] = exactBodePhaseDeg(tf, w, factors);
    if (Number.isFinite(m) && m > maxMag) {
      maxMag = m;
      resonantFreq = w;
    }
  }

  // Corner frequencies for annotations
  const corners = [
    ...factors.zFact.realRoots.map((r) => ({ omega: Math.abs(r), type: 'zero', slopeDelta: +20 })),
    ...factors.zFact.complexPairs.map((p) => ({ omega: p.wn, type: 'zero2', slopeDelta: +40, zeta: p.zeta })),
    ...factors.pFact.realRoots.map((r) => ({ omega: Math.abs(r), type: 'pole', slopeDelta: -20 })),
    ...factors.pFact.complexPairs.map((p) => ({ omega: p.wn, type: 'pole2', slopeDelta: -40, zeta: p.zeta })),
  ].sort((a, b) => a.omega - b.omega);

  return {
    tf,
    omega,
    mag,
    magDb,
    asympDb,
    phaseDeg,
    wMin: lo,
    wMax: hi,
    margins,
    corners,
    peakMag: maxMag,
    peakDb: magToDb(maxMag),
    peakFreq: resonantFreq,
  };
}

// ============================================================================
// 4. NYQUIST PLOT & CRITERION (Z = N + P)
// ============================================================================

/**
 * Compute Nyquist frequency locus L(jω) for ω ∈ (0, ∞) and mirror ω ∈ (-∞, 0),
 * modulus margin (min distance to -1 + j0), and exact Nyquist criterion counts (P, N, Z).
 */
export function computeNyquist(tfRaw, { numPoints = 420, clipRadius = 12 } = {}) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const openAnalysis = analyzeTF(tf);
  const closedTF = tfFeedback(tf, { num: [1], den: [1] }, -1);
  const closedAnalysis = analyzeTF(closedTF);
  const margins = computeMargins(tf);

  const P = openAnalysis.stability.rhp;
  const Z = closedAnalysis.stability.rhp;
  const N = Z - P; // CW encirclements of (-1 + j0) by Cauchy argument principle

  // Detect any imaginary-axis poles (including origin)
  const jwPoles = openAnalysis.poles
    .filter((p) => Math.abs(p.re) < 1e-8)
    .map((p) => Math.abs(p.im));
  const hasOriginPole = openAnalysis.polesAtOrigin > 0;

  // Build non-uniform frequency grid spanning low to very high ω with dense samples near poles/crossovers
  const [bMin, bMax] = chooseBodeFreqRange(tf, margins);
  const wLow = hasOriginPole ? Math.min(bMin * 0.1, 1e-3) : Math.min(bMin * 0.05, 1e-4);
  const wHigh = Math.max(bMax * 20, 1e3);
  const wSet = new Set(logspace(Math.log10(wLow), Math.log10(wHigh), numPoints));

  // Add dense samples around crossovers & non-zero jω poles
  for (const pc of margins.phaseCrossovers) {
    for (const f of [0.85, 0.95, 0.99, 1.0, 1.01, 1.05, 1.15]) wSet.add(pc.omega * f);
  }
  for (const gc of margins.gainCrossovers) {
    for (const f of [0.9, 0.98, 1.0, 1.02, 1.1]) wSet.add(gc.omega * f);
  }
  if (!hasOriginPole) wSet.add(0);

  const omegas = [...wSet].filter((w) => Number.isFinite(w) && w >= 0).sort((a, b) => a - b);

  const posRe = [];
  const posIm = [];
  const negRe = [];
  const negIm = [];
  const validOmegas = [];

  let minDistToMinus1 = Infinity;
  let worstOmega = null;
  let closestPoint = null;

  for (const w of omegas) {
    // Skip right on a nonzero jω pole while keeping validOmegas synchronized
    if (jwPoles.some((wp) => wp > 1e-8 && Math.abs(w - wp) < 1e-5)) {
      validOmegas.push(w);
      posRe.push(NaN);
      posIm.push(NaN);
      negRe.push(NaN);
      negIm.push(NaN);
      continue;
    }
    let val;
    try {
      val = tfEvalFreq(tf, w);
    } catch {
      continue;
    }
    const r = cAbs(val);
    if (!Number.isFinite(r)) continue;

    // Exact distance to critical point (-1, 0) = |1 + L(jω)|
    const dist = Math.hypot(val.re + 1, val.im);
    if (dist < minDistToMinus1) {
      minDistToMinus1 = dist;
      worstOmega = w;
      closestPoint = { re: val.re, im: val.im };
    }

    validOmegas.push(w);
    if (r <= clipRadius) {
      posRe.push(val.re);
      posIm.push(val.im);
      negRe.push(val.re);
      negIm.push(-val.im);
    } else {
      // Break curve smoothly outside clip radius
      posRe.push(NaN);
      posIm.push(NaN);
      negRe.push(NaN);
      negIm.push(NaN);
    }
  }

  // Exact algebraic refinement of modulus margin min_{ω >= 0} |1 + L(jω)|
  // Minimize |C(jω)|^2 / |D(jω)|^2 = P(u) / Q(u) in u = ω^2 via critical points P'(u)Q(u) - P(u)Q'(u) = 0
  {
    const uPoly = [1, 0];
    const Cpoly = polyAdd(tf.den, tf.num);
    const { even: Ce, odd: Co } = polyEvenOddAtJw(Cpoly);
    const { even: De, odd: Do } = polyEvenOddAtJw(tf.den);
    const P = polyAdd(polyMul(Ce, Ce), polyMul(uPoly, polyMul(Co, Co)));
    const Q = polyAdd(polyMul(De, De), polyMul(uPoly, polyMul(Do, Do)));
    const critPoly = polySub(polyMul(polyDeriv(P), Q), polyMul(P, polyDeriv(Q)));
    const candOmegas = [];
    if (!hasOriginPole) candOmegas.push(0);
    if (polyDegree(critPoly) >= 1) {
      for (const r of polyRoots(critPoly)) {
        if (Math.abs(r.im) < 1e-6 * Math.max(1, Math.abs(r.re)) && r.re > 1e-14) {
          candOmegas.push(Math.sqrt(r.re));
        }
      }
    }
    for (const w of candOmegas) {
      if (jwPoles.some((wp) => wp > 1e-8 && Math.abs(w - wp) < 1e-9)) continue;
      let val;
      try {
        val = tfEvalFreq(tf, w);
      } catch {
        continue;
      }
      if (!Number.isFinite(val.re) || !Number.isFinite(val.im)) continue;
      const dist = Math.hypot(val.re + 1, val.im);
      if (dist < minDistToMinus1) {
        minDistToMinus1 = dist;
        worstOmega = w;
        closestPoint = { re: val.re, im: val.im };
      }
    }
    if (openAnalysis.isProper) {
      const lInf = openAnalysis.relativeDegree === 0 ? openAnalysis.highFreqGain : 0;
      const distInf = Math.abs(1 + lInf);
      if (distInf < minDistToMinus1) {
        minDistToMinus1 = distInf;
        worstOmega = Infinity;
        closestPoint = { re: lInf, im: 0 };
      }
    }
  }

  // Sensitivity peak Ms = 1 / min|1 + L(jω)| (modulus margin ΔM = minDistToMinus1)
  const sensitivityPeak = minDistToMinus1 > 1e-12 ? 1 / minDistToMinus1 : Infinity;
  const hitsCriticalPoint = minDistToMinus1 < 1e-6 || closedAnalysis.stability.jw > 0;

  // Smart focused viewport around critical point (-1, 0) & key crossings
  const finitePts = posRe
    .map((re, i) => ({ re, im: posIm[i] }))
    .filter((pt) => Number.isFinite(pt.re) && Number.isFinite(pt.im));
  let focusRadius = 2.2;
  if (Number.isFinite(openAnalysis.dcGain) && Math.abs(openAnalysis.dcGain) <= 8) {
    focusRadius = Math.max(focusRadius, Math.abs(openAnalysis.dcGain) * 1.25);
  }
  for (const pc of margins.phaseCrossovers) {
    if (Math.abs(pc.re) <= 8) focusRadius = Math.max(focusRadius, Math.abs(pc.re) * 1.35);
  }
  const fullMax = finitePts.length > 0
    ? Math.min(clipRadius, Math.max(2, ...finitePts.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im)))))
    : 3;

  return {
    tf,
    omegas: validOmegas,
    posRe,
    posIm,
    negRe,
    negIm,
    P,
    N,
    Z,
    hitsCriticalPoint,
    closedLoopStatus: closedAnalysis.stability.status,
    closedLoopStatusHe: closedAnalysis.stability.statusHe,
    hasOriginPole,
    systemType: openAnalysis.systemType,
    margins,
    modulusMargin: minDistToMinus1,
    sensitivityPeak,
    worstOmega,
    closestPoint,
    focusBounds: { xMin: -focusRadius, xMax: focusRadius, yMin: -focusRadius, yMax: focusRadius },
    fullBounds: { xMin: -fullMax * 1.1, xMax: fullMax * 1.1, yMin: -fullMax * 1.1, yMax: fullMax * 1.1 },
  };
}

// ============================================================================
// 5. ROUTH-HURWITZ STABILITY TABLE & PARAMETRIC GAIN RANGE
// ============================================================================

/**
 * Exact asymptotic Laurent-series helpers in ε -> 0+ for Routh-Hurwitz Special Case 1.
 * Representation: sorted array of `{ p: int, c: number }` (ascending powers of ε, c != 0).
 */
const LAURENT_SPAN = 8;

function laurentFromConst(x, zeroTol = 0) {
  return Math.abs(x) <= zeroTol ? [] : [{ p: 0, c: x }];
}

function laurentAdd(a, b, signB = 1) {
  const mapVal = new Map();
  const mapMag = new Map();
  for (const t of a) {
    mapVal.set(t.p, (mapVal.get(t.p) || 0) + t.c);
    mapMag.set(t.p, Math.max(mapMag.get(t.p) || 0, Math.abs(t.c)));
  }
  for (const t of b) {
    const val = signB * t.c;
    mapVal.set(t.p, (mapVal.get(t.p) || 0) + val);
    mapMag.set(t.p, Math.max(mapMag.get(t.p) || 0, Math.abs(val)));
  }
  const out = [];
  const powers = [...mapVal.keys()].sort((x, y) => x - y);
  for (const p of powers) {
    const v = mapVal.get(p);
    const mag = mapMag.get(p);
    if (Math.abs(v) > 1e-12 * mag) {
      out.push({ p, c: v });
    }
  }
  if (out.length === 0) return out;
  const pMin = out[0].p;
  return out.filter((t) => t.p <= pMin + LAURENT_SPAN);
}

function laurentMul(a, b) {
  if (a.length === 0 || b.length === 0) return [];
  const pMin = a[0].p + b[0].p;
  const pMax = pMin + LAURENT_SPAN;
  const mapVal = new Map();
  const mapSum = new Map();
  for (const ta of a) {
    for (const tb of b) {
      const p = ta.p + tb.p;
      if (p > pMax) continue;
      const prod = ta.c * tb.c;
      mapVal.set(p, (mapVal.get(p) || 0) + prod);
      mapSum.set(p, (mapSum.get(p) || 0) + Math.abs(prod));
    }
  }
  const out = [];
  const powers = [...mapVal.keys()].sort((x, y) => x - y);
  for (const p of powers) {
    const v = mapVal.get(p);
    if (Math.abs(v) > 1e-12 * mapSum.get(p)) {
      out.push({ p, c: v });
    }
  }
  return out;
}

function laurentDiv(a, b) {
  if (a.length === 0) return [];
  if (b.length === 0) throw new RangeError('חלוקה באפס בחישוב טור לורן (מערך ראות׳).');
  const { p: pB, c: cB } = b[0];
  // Scale A / (cB * eps^pB)
  const aScaled = a.map((t) => ({ p: t.p - pB, c: t.c / cB }));
  if (b.length === 1) return aScaled;
  // b / (cB * eps^pB) = 1 + R(eps), where every power in R is >= 1
  const R = b.slice(1).map((t) => ({ p: t.p - pB, c: t.c / cB }));
  let inv = [{ p: 0, c: 1 }];
  let rPow = [{ p: 0, c: 1 }];
  for (let k = 1; k <= LAURENT_SPAN; k++) {
    rPow = laurentMul(rPow, R);
    if (rPow.length === 0 || rPow[0].p > LAURENT_SPAN) break;
    inv = laurentAdd(inv, rPow, k % 2 === 1 ? -1 : 1);
  }
  return laurentMul(aScaled, inv);
}

function laurentToProxy(terms) {
  if (terms.length === 0) return 0;
  const { p, c } = terms[0];
  if (p === 0) return c;
  if (p > 0) return Math.sign(c) * Math.max(1e-9, Math.min(1e-6, Math.abs(c) * 1e-9));
  return Math.sign(c) * Math.max(1e6, Math.min(1e12, Math.abs(c) * 1e9));
}

function laurentToDisplay(terms) {
  if (terms.length === 0) return '0';
  const { p, c } = terms[0];
  if (p === 0) {
    if (terms.length === 1) return fmt(c, 4);
    return `${fmt(c, 4)} + O(ε)`;
  }
  const absC = Math.abs(c);
  const signPrefix = c < 0 ? '−' : '';
  if (p === 1) {
    return Math.abs(absC - 1) < 1e-12 ? `${signPrefix}ε` : `${fmt(c, 3)}·ε`;
  }
  if (p > 1) {
    return Math.abs(absC - 1) < 1e-12 ? `${signPrefix}ε^${p}` : `${fmt(c, 3)}·ε^${p}`;
  }
  if (p === -1) {
    return `${fmt(c, 3)}/ε`;
  }
  return `${fmt(c, 3)}/ε^${-p}`;
}

/**
 * Construct the full Routh-Hurwitz array for polynomial P(s) = a_n s^n + ... + a_0.
 * Handles normal polynomials, Special Case 1 (exact asymptotic Laurent ε → 0⁺ arithmetic),
 * and Special Case 2 (all-zero row -> auxiliary polynomial A(s) and its derivative A'(s)).
 */
export function routhHurwitz(coeffsRaw) {
  let coeffs = parseCoeffList(coeffsRaw);
  const deg = polyDegree(coeffs);
  if (deg < 1) {
    throw new RangeError('מערך ראות׳ דורש פולינום ממעלה 1 לפחות.');
  }
  let negated = false;
  if (coeffs[0] < 0) {
    coeffs = coeffs.map((c) => -c);
    negated = true;
  }

  const maxCoeff = Math.max(...coeffs.map((c) => Math.abs(c)));
  const tol = Math.max(1e-11 * maxCoeff, 1e-14);
  const cols = Math.ceil((deg + 1) / 2);

  // Necessary condition check: all coefficients strictly positive
  const allCoeffsPositive = coeffs.every((c) => c > tol);

  const row0 = new Array(cols).fill(0);
  const row1 = new Array(cols).fill(0);
  for (let i = 0; i <= deg; i++) {
    if (i % 2 === 0) row0[i / 2] = coeffs[i];
    else row1[(i - 1) / 2] = coeffs[i];
  }

  const laurentRows = [
    row0.map((v) => laurentFromConst(v, 0)),
    row1.map((v) => laurentFromConst(v, 0)),
  ];

  const rows = [
    { power: deg, label: `s^${deg}`, values: row0.slice(), displayValues: row0.map((v) => fmt(v, 4)), note: null },
    { power: deg - 1, label: `s^${deg - 1}`, values: row1.slice(), displayValues: row1.map((v) => fmt(v, 4)), note: null },
  ];

  const specialCases = [];
  let hasSymbolicEps = false;
  let nextEpsPower = 1;

  /**
   * Build the full-degree auxiliary polynomial A(s) from a Routh row of degree p.
   */
  const buildAuxPoly = (rowVals, power) => {
    const poly = new Array(power + 1).fill(0);
    for (let k = 0; k < rowVals.length; k++) {
      const p = power - 2 * k;
      if (p >= 0) poly[power - p] = rowVals[k];
    }
    return polyTrim(poly, 0);
  };

  const syncRowDisplay = (idx) => {
    const lRow = laurentRows[idx];
    rows[idx].values = lRow.map((entry) => laurentToProxy(entry));
    rows[idx].displayValues = lRow.map((entry) => laurentToDisplay(entry));
  };

  /**
   * Check and handle Case 1 (leading zero only) or Case 2 (entire row of zeros) on row index `idx`.
   */
  const sanitizePivotRow = (idx) => {
    const cur = rows[idx];
    const lRow = laurentRows[idx];

    let isAllZero;
    let isFirstColZero;

    if (!hasSymbolicEps) {
      const numVals = lRow.map((e) => (e.length > 0 ? e[0].c : 0));
      const rowMax = Math.max(...numVals.map((v) => Math.abs(v)));
      const rowTol = Math.max(tol, 1e-11 * rowMax);
      isAllZero = rowMax <= tol;
      isFirstColZero = !isAllZero && Math.abs(numVals[0]) <= rowTol;
    } else {
      isAllZero = lRow.every((e) => e.length === 0);
      isFirstColZero = !isAllZero && lRow[0].length === 0;
    }

    // Special Case 2: entire row is zero
    if (isAllZero) {
      const prev = rows[idx - 1];
      const prevLRow = laurentRows[idx - 1];
      const prevNumeric = prevLRow.map((e) => (e.length > 0 ? e[0].c : 0));
      const auxPoly = buildAuxPoly(prevNumeric, prev.power);
      const auxDeriv = polyDeriv(auxPoly);
      const auxRoots = polyRoots(auxPoly);
      const newVals = new Array(cols).fill(0);
      for (let k = 0; k < cols; k++) {
        const p = cur.power - 2 * k;
        if (p >= 0) {
          const dIdx = auxDeriv.length - 1 - p;
          newVals[k] = dIdx >= 0 && dIdx < auxDeriv.length ? auxDeriv[dIdx] : 0;
        }
      }
      laurentRows[idx] = newVals.map((v) => laurentFromConst(v, 0));
      syncRowDisplay(idx);
      cur.note = `מקרה מיוחד 2 (שורת אפסים): הוחלפה בנגזרת פולינום העזר A′(s) מתוך A(s) = ${polyFormat(auxPoly, 's', 4)}`;
      specialCases.push({
        type: 'all-zero-row',
        rowIndex: idx,
        power: cur.power,
        auxPower: prev.power,
        auxPoly,
        auxPolyStr: polyFormat(auxPoly, 's', 4),
        auxDerivStr: polyFormat(auxDeriv, 's', 4),
        auxRoots,
      });
      return;
    }

    // Special Case 1: first column is zero, at least one other entry non-zero
    if (isFirstColZero) {
      const epsPow = nextEpsPower;
      nextEpsPower += 4;
      hasSymbolicEps = true;
      lRow[0] = [{ p: epsPow, c: 1 }];
      syncRowDisplay(idx);
      cur.note = 'מקרה מיוחד 1 (אפס בעמודה הראשונה בלבד): הוחלף ב-ε → 0⁺ (חישוב אסימפטוטי מדויק)';
      specialCases.push({
        type: 'first-col-zero',
        rowIndex: idx,
        power: cur.power,
        epsilon: 0,
      });
    }
  };

  // Sanitize row 1 before computing row 2 (only if deg >= 2)
  if (deg >= 2) {
    sanitizePivotRow(1);
  }

  for (let i = 2; i <= deg; i++) {
    const lPrev = laurentRows[i - 1];
    const lPrev2 = laurentRows[i - 2];
    const pivot = lPrev[0];
    const curLRow = Array.from({ length: cols }, () => []);
    const ratio0 = laurentDiv(lPrev2[0], pivot);
    for (let k = 0; k < cols - 1; k++) {
      // b_k = r_{i-2, k+1} - (r_{i-2, 0} / r_{i-1, 0}) * r_{i-1, k+1}
      const subTerm = laurentMul(ratio0, lPrev[k + 1]);
      curLRow[k] = laurentAdd(lPrev2[k + 1], subTerm, -1);
      if (!hasSymbolicEps && curLRow[k].length > 0) {
        const magRef = Math.max(
          lPrev2[k + 1].length > 0 ? Math.abs(lPrev2[k + 1][0].c) : 0,
          subTerm.length > 0 ? Math.abs(subTerm[0].c) : 0
        );
        if (Math.abs(curLRow[k][0].c) <= Math.max(1e-13 * maxCoeff, 1e-12 * magRef)) {
          curLRow[k] = [];
        }
      }
    }
    laurentRows.push(curLRow);
    const power = deg - i;
    const rowObj = {
      power,
      label: `s^${power}`,
      values: curLRow.map((e) => laurentToProxy(e)),
      displayValues: curLRow.map((e) => laurentToDisplay(e)),
      note: null,
    };
    rows.push(rowObj);
    // Only sanitize rows above s^0 (a zero in s^0 simply means s=0 is a root)
    if (i < deg) {
      sanitizePivotRow(i);
    }
  }

  // Exact asymptotic first-column sign changes as ε -> 0+
  const firstColumn = rows.map((r) => r.values[0]);
  const nonZeroSigns = laurentRows
    .map((lRow) => (lRow[0].length > 0 ? Math.sign(lRow[0][0].c) : 0))
    .filter((s) => s !== 0);
  let signChanges = 0;
  for (let i = 1; i < nonZeroSigns.length; i++) {
    if (nonZeroSigns[i - 1] * nonZeroSigns[i] < 0) signChanges++;
  }

  // Independent exact roots & counts
  const roots = polyRoots(coeffs);
  const stability = classifyPoleStability(roots);

  return {
    coeffs,
    polyStr: polyFormat(coeffs, 's', 4),
    degree: deg,
    negated,
    allCoeffsPositive,
    rows,
    firstColumn,
    signChanges,
    specialCases,
    roots,
    counts: {
      lhp: stability.lhp,
      jw: stability.jw,
      rhp: stability.rhp,
      repeatedJw: stability.repeatedJw,
    },
    status: stability.status,
    statusHe: stability.statusHe,
    isStable: stability.status === 'stable',
  };
}

/**
 * Exact algebraic stability gain range for characteristic polynomial D(s) + K·N(s) = 0.
 * Finds all jω-axis crossings (ω > 0) and origin crossings (ω = 0) to machine precision,
 * then classifies every resulting K interval via Routh-Hurwitz.
 */
export function routhGainRange(numRaw, denRaw) {
  const tf = createTF(numRaw, denRaw);
  const { even: De, odd: Do } = polyEvenOddAtJw(tf.den);
  const { even: Ne, odd: No } = polyEvenOddAtJw(tf.num);

  const crossings = [];
  const pushCrossing = (K, omega, type) => {
    if (!Number.isFinite(K)) return;
    const dup = crossings.find((c) => Math.abs(c.K - K) < 1e-7 && Math.abs(c.omega - omega) < 1e-6);
    if (!dup) crossings.push({ K, omega, type });
  };

  // 1. Origin crossing (s = 0): d0 + K*n0 = 0
  const d0 = tf.den[tf.den.length - 1];
  const n0 = tf.num[tf.num.length - 1];
  if (Math.abs(n0) > EPS) {
    pushCrossing(-d0 / n0, 0, 'origin');
  }

  // 2. Leading-coefficient / infinite-root crossing
  const degN = polyDegree(tf.num);
  const degD = polyDegree(tf.den);
  if (degN === degD && Math.abs(tf.num[0]) > EPS) {
    pushCrossing(-tf.den[0] / tf.num[0], Infinity, 'infinity');
  } else if (degN > degD) {
    pushCrossing(0, Infinity, 'infinity');
  }

  // 3. Exact jω-axis crossings (ω > 0): De(u)*No(u) - Do(u)*Ne(u) = 0, u = ω^2 > 0
  const crossPoly = polySub(polyMul(De, No), polyMul(Do, Ne));
  if (polyDegree(crossPoly) >= 1) {
    const uRoots = polyRoots(crossPoly);
    for (const r of uRoots) {
      if (Math.abs(r.im) < 1e-7 && r.re > 1e-12) {
        const u = r.re;
        const omega = Math.sqrt(u);
        const deVal = polyEval(De, u);
        const doVal = polyEval(Do, u);
        const neVal = polyEval(Ne, u);
        const noVal = polyEval(No, u);
        let K = null;
        if (Math.abs(neVal) >= Math.abs(noVal) && Math.abs(neVal) > 1e-12) {
          K = -deVal / neVal;
        } else if (Math.abs(noVal) > 1e-12) {
          K = -doVal / noVal;
        }
        if (K !== null && Number.isFinite(K)) {
          // Verify both real and imag equations hold
          const resRe = Math.abs(deVal + K * neVal);
          const resIm = Math.abs(doVal + K * noVal);
          const scale = Math.max(1, Math.abs(deVal), Math.abs(doVal), Math.abs(K * neVal), Math.abs(K * noVal));
          if (resRe <= 1e-5 * scale && resIm <= 1e-5 * scale) {
            pushCrossing(K, omega, 'jw');
          }
        }
      }
    }
  }

  crossings.sort((a, b) => a.K - b.K);

  // Partition real axis using unique sorted K breakpoints
  const breaks = [];
  for (const c of crossings) {
    if (breaks.length === 0 || Math.abs(c.K - breaks[breaks.length - 1]) > 1e-7) {
      breaks.push(c.K);
    }
  }

  const testInterval = (lo, hi) => {
    let kMid;
    if (!Number.isFinite(lo) && !Number.isFinite(hi)) kMid = 1;
    else if (!Number.isFinite(lo)) kMid = hi - Math.max(1, Math.abs(hi) * 0.5);
    else if (!Number.isFinite(hi)) kMid = lo + Math.max(1, Math.abs(lo) * 0.5);
    else kMid = 0.5 * (lo + hi);

    const charPoly = polyAdd(tf.den, polyScale(tf.num, kMid));
    if (polyDegree(charPoly) < 1) return false;
    const roots = polyRoots(charPoly);
    return classifyPoleStability(roots).status === 'stable';
  };

  const allStableIntervals = [];
  const edges = [-Infinity, ...breaks, Infinity];
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i];
    const hi = edges[i + 1];
    if (testInterval(lo, hi)) {
      allStableIntervals.push({ low: lo, high: hi });
    }
  }

  // Intersect with K > 0 (positive feedback gain)
  const positiveStableIntervals = [];
  for (const iv of allStableIntervals) {
    const low = Math.max(0, iv.low);
    const high = iv.high;
    if (high > low + 1e-12) {
      positiveStableIntervals.push({ low, high });
    }
  }

  // First positive jω crossing (ultimate gain Ku for Ziegler-Nichols / marginal stability)
  const positiveJwCrossings = crossings.filter((c) => c.type === 'jw' && c.K > 1e-9);
  const firstCritical = positiveJwCrossings.length > 0 ? positiveJwCrossings[0] : null;

  return {
    tf,
    criticalCrossings: crossings,
    positiveJwCrossings,
    allStableIntervals,
    positiveStableIntervals,
    firstCriticalK: firstCritical ? firstCritical.K : null,
    oscillationOmega: firstCritical ? firstCritical.omega : null,
  };
}

// ============================================================================
// 6. EVANS ROOT LOCUS (מקום גיאומטרי של השורשים)
// ============================================================================

/**
 * Optimal branch matching between previous root vector `prev` and new roots `curr`
 * using greedy nearest-neighbor initialization followed by exhaustive 2-opt swaps.
 */
function matchRootsToBranches(prev, curr) {
  const n = prev.length;
  const used = new Array(n).fill(false);
  const perm = new Array(n);

  // Greedy nearest-neighbor
  for (let i = 0; i < n; i++) {
    let bestJ = -1;
    let bestD = Infinity;
    for (let j = 0; j < n; j++) {
      if (used[j]) continue;
      const d = (curr[j].re - prev[i].re) ** 2 + (curr[j].im - prev[i].im) ** 2;
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    perm[i] = bestJ;
    used[bestJ] = true;
  }

  // 2-opt refinement guarantees minimum total squared step distance
  let improved = true;
  let guard = 0;
  while (improved && guard < 30) {
    improved = false;
    guard++;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const pi = perm[i];
        const pj = perm[j];
        const curCost =
          (curr[pi].re - prev[i].re) ** 2 + (curr[pi].im - prev[i].im) ** 2 +
          (curr[pj].re - prev[j].re) ** 2 + (curr[pj].im - prev[j].im) ** 2;
        const swapCost =
          (curr[pj].re - prev[i].re) ** 2 + (curr[pj].im - prev[i].im) ** 2 +
          (curr[pi].re - prev[j].re) ** 2 + (curr[pi].im - prev[j].im) ** 2;
        if (swapCost + 1e-18 < curCost) {
          perm[i] = pj;
          perm[j] = pi;
          improved = true;
        }
      }
    }
  }
  return perm.map((idx) => curr[idx]);
}

/**
 * Compute full Evans Root Locus analysis and continuous branch trajectories for 1 + K·G(s) = 0 (K >= 0).
 */
export function computeRootLocus(tfRaw, { kMax = null, numSteps = 220 } = {}) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const isZeroNum = tf.num.length === 1 && Math.abs(tf.num[0]) <= EPS;
  const poles = polyRoots(tf.den);
  const zeros = isZeroNum ? [] : polyRoots(tf.num);
  const n = poles.length;
  const m = zeros.length;
  const q = isZeroNum ? 0 : n - m;

  if (n < 1) {
    throw new RangeError('מקום גיאומטרי של השורשים דורש לפחות קוטב אחד (deg D >= 1).');
  }
  if (q < 0) {
    throw new RangeError('פונקציית התמסורת אינה כשרה (deg N > deg D).');
  }

  const positiveLeadGain = tf.num[0] >= 0;

  // 1. Asymptotes (for q = n - m > 0 and non-zero numerator)
  let asymptotes = null;
  if (!isZeroNum && q > 0) {
    const sumP = poles.reduce((acc, p) => acc + p.re, 0);
    const sumZ = zeros.reduce((acc, z) => acc + z.re, 0);
    const centroid = (sumP - sumZ) / q;
    const anglesDeg = [];
    for (let k = 0; k < q; k++) {
      anglesDeg.push(positiveLeadGain ? ((2 * k + 1) * 180) / q : (2 * k * 180) / q);
    }
    asymptotes = { count: q, centroid, anglesDeg };
  }

  // 2. Real-axis locus segments (odd count to right for K*gain > 0, even count if lead gain < 0)
  const realCrit = isZeroNum ? [] : [
    ...poles.filter((p) => Math.abs(p.im) < 1e-8).map((p) => p.re),
    ...zeros.filter((z) => Math.abs(z.im) < 1e-8).map((z) => z.re),
  ].sort((a, b) => b - a); // descending

  const realSegments = [];
  if (!isZeroNum && positiveLeadGain) {
    for (let i = 0; i < realCrit.length; i += 2) {
      const right = realCrit[i];
      const left = i + 1 < realCrit.length ? realCrit[i + 1] : -Infinity;
      if (right - left > 1e-9 || !Number.isFinite(left)) {
        realSegments.push({ from: left, to: right });
      }
    }
  } else if (!isZeroNum) {
    if (realCrit.length === 0) {
      realSegments.push({ from: -Infinity, to: Infinity });
    } else {
      realSegments.push({ from: realCrit[0], to: Infinity });
      for (let i = 1; i < realCrit.length; i += 2) {
        const right = realCrit[i];
        const left = i + 1 < realCrit.length ? realCrit[i + 1] : -Infinity;
        if (right - left > 1e-9 || !Number.isFinite(left)) {
          realSegments.push({ from: left, to: right });
        }
      }
    }
  }

  // 3. Breakaway / break-in points: roots of N(s)D'(s) - N'(s)D(s) = 0 with K = -D(s)/N(s) >= 0
  const dPoly = isZeroNum
    ? [0]
    : polySub(polyMul(tf.num, polyDeriv(tf.den)), polyMul(polyDeriv(tf.num), tf.den));
  const breakawayPoints = [];
  if (!isZeroNum && polyDegree(dPoly) >= 1) {
    const cand = polyRoots(dPoly);
    for (const r of cand) {
      if (Math.abs(r.im) < 1e-6) {
        const sVal = r.re;
        const nVal = polyEval(tf.num, sVal);
        const dVal = polyEval(tf.den, sVal);
        if (Math.abs(nVal) > 1e-12) {
          const K = -dVal / nVal;
          if (K >= -1e-7 && Number.isFinite(K)) {
            const dup = breakawayPoints.find((b) => Math.abs(b.s - sVal) < 1e-5);
            if (!dup) breakawayPoints.push({ s: sVal, K: Math.max(0, K) });
          }
        }
      }
    }
  }
  breakawayPoints.sort((a, b) => a.K - b.K);

  // 4. Angles of departure (from complex poles) & arrival (at complex zeros)
  const departureAngles = [];
  const arrivalAngles = [];
  const uniqueComplex = (list) => {
    const out = [];
    for (const pt of list) {
      if (pt.im <= 1e-7) continue;
      const found = out.find((u) => cAbs(cSub(u.pt, pt)) < 1e-5);
      if (found) found.mult++;
      else out.push({ pt, mult: 1 });
    }
    return out;
  };

  if (!isZeroNum) {
    const baseAngle = positiveLeadGain ? 180 : 0;
    for (const { pt, mult } of uniqueComplex(poles)) {
      let angle = baseAngle;
      for (const z of zeros) angle += cArg(cSub(pt, z)) * RAD_TO_DEG;
      for (const p of poles) {
        if (cAbs(cSub(pt, p)) < 1e-5) continue;
        angle -= cArg(cSub(pt, p)) * RAD_TO_DEG;
      }
      departureAngles.push({ pole: pt, angleDeg: wrapDeg180(angle / mult) });
    }
    for (const { pt, mult } of uniqueComplex(zeros)) {
      let angle = baseAngle;
      for (const p of poles) angle += cArg(cSub(pt, p)) * RAD_TO_DEG;
      for (const z of zeros) {
        if (cAbs(cSub(pt, z)) < 1e-5) continue;
        angle -= cArg(cSub(pt, z)) * RAD_TO_DEG;
      }
      arrivalAngles.push({ zero: pt, angleDeg: wrapDeg180(angle / mult) });
    }
  }

  // 5. Imaginary-axis crossings via exact Routh/algebraic solver
  const gainRange = routhGainRange(tf.num, tf.den);
  const jwCrossings = gainRange.positiveJwCrossings;

  // 6. Choose smart K grid covering breakaways, jω-crossings, and asymptotic tail
  const characteristicScale = Math.max(
    1,
    ...poles.map((p) => cAbs(p)),
    ...zeros.map((z) => cAbs(z))
  );
  const leadScale = Math.abs(tf.den[0] / (tf.num[0] || 1));
  const autoKMax = Math.max(
    20,
    ...breakawayPoints.map((b) => b.K * 8),
    ...jwCrossings.map((c) => c.K * 2.5),
    leadScale * characteristicScale ** Math.max(1, q) * 3
  );
  const kLimit = kMax !== null && kMax > 0 ? kMax : Math.min(autoKMax, 1e5);

  const kSet = new Set([0, kLimit]);
  const logK = logspace(Math.log10(Math.max(1e-4, kLimit * 1e-5)), Math.log10(kLimit), numSteps);
  for (const k of logK) kSet.add(k);

  // Cluster densely around breakaway and jω-crossing gains so branches turn sharply and cleanly
  const specialKs = [
    ...breakawayPoints.map((b) => b.K),
    ...jwCrossings.map((c) => c.K),
  ].filter((k) => k > 0 && k < kLimit);

  for (const ks of specialKs) {
    for (const mult of [0.8, 0.9, 0.96, 0.99, 0.998, 1.0, 1.002, 1.01, 1.04, 1.1, 1.25]) {
      const kv = ks * mult;
      if (kv > 0 && kv <= kLimit) kSet.add(kv);
    }
  }

  const gains = [...kSet].sort((a, b) => a - b);

  // 7. Trace continuous branches across K
  const branches = Array.from({ length: n }, () => ({ re: [], im: [] }));
  let prevRoots = poles.slice();
  for (let b = 0; b < n; b++) {
    branches[b].re.push(prevRoots[b].re);
    branches[b].im.push(prevRoots[b].im);
  }

  for (let gi = 1; gi < gains.length; gi++) {
    const K = gains[gi];
    const charPoly = polyAdd(tf.den, polyScale(tf.num, K));
    if (polyDegree(charPoly) !== n) {
      for (let b = 0; b < n; b++) {
        branches[b].re.push(NaN);
        branches[b].im.push(NaN);
      }
      continue;
    }
    const curRoots = polyRoots(charPoly);
    const matched = matchRootsToBranches(prevRoots, curRoots);
    for (let b = 0; b < n; b++) {
      branches[b].re.push(matched[b].re);
      branches[b].im.push(matched[b].im);
    }
    prevRoots = matched;
  }

  return {
    tf,
    poles,
    zeros,
    n,
    m,
    q,
    asymptotes,
    realSegments,
    breakawayPoints,
    departureAngles,
    arrivalAngles,
    jwCrossings,
    gainRange,
    gains,
    kMax: kLimit,
    branches,
  };
}

/**
 * Evaluate closed-loop poles and stability at a specific gain K >= 0 for 1 + K·G(s) = 0.
 */
export function rootLocusAtGain(tfRaw, K) {
  const tf = createTF(tfRaw.num, tfRaw.den);
  const closedTF = tfFeedback(tfScale(tf, K), { num: [1], den: [1] }, -1);
  const analysis = analyzeTF(closedTF);
  return {
    K,
    closedTF,
    poles: analysis.poles,
    zeros: analysis.zeros,
    stability: analysis.stability,
    dominantPole: analysis.dominantPole,
    dcGain: analysis.dcGain,
    charPolyStr: polyFormat(closedTF.den, 's', 4),
  };
}

// ============================================================================
// 7. PID CONTROLLER, CLOSED-LOOP SIMULATOR & ZIEGLER-NICHOLS TUNING
// ============================================================================

/**
 * Build realizable (or ideal) PID controller transfer function:
 *   C(s) = Kp + Ki/s + Kd*s / (1 + tau_f * s)
 */
export function buildPidController({ Kp = 1, Ki = 0, Kd = 0, derivativeFilterN = 20, tauF = null, ideal = false } = {}) {
  const hasI = Math.abs(Ki) > 1e-14;
  const hasD = Math.abs(Kd) > 1e-14;

  if (!hasD) {
    if (!hasI) return createTF([Kp], [1]);
    return createTF([Kp, Ki], [1, 0]);
  }

  if (ideal) {
    if (!hasI) return createTF([Kd, Kp], [1]);
    return createTF([Kd, Kp, Ki], [1, 0]);
  }

  const N = Math.max(2, Number.isFinite(derivativeFilterN) ? derivativeFilterN : 20);
  const tfVal = tauF !== null && Number.isFinite(tauF) && tauF > 0
    ? tauF
    : Math.max(1e-4, Math.abs(Kd) / (N * Math.max(Math.abs(Kp), 1)));

  if (!hasI) {
    // Kp + Kd*s / (1 + tf*s) = ((Kp*tf + Kd)*s + Kp) / (tf*s + 1)
    return createTF([Kp * tfVal + Kd, Kp], [tfVal, 1]);
  }
  // Kp + Ki/s + Kd*s / (1 + tf*s) = ((Kp*tf + Kd)*s^2 + (Kp + Ki*tf)*s + Ki) / (tf*s^2 + s)
  return createTF([Kp * tfVal + Kd, Kp + Ki * tfVal, Ki], [tfVal, 1, 0]);
}

/**
 * Ziegler-Nichols ultimate-gain tuning (when plant has a finite ultimate gain Ku),
 * with automatic analytical pole-placement fallback for 1st/2nd-order minimum-phase plants.
 */
export function zieglerNicholsTune(plantRaw) {
  const plant = createTF(plantRaw.num, plantRaw.den);
  const gainRange = routhGainRange(plant.num, plant.den);

  if (gainRange.firstCriticalK !== null && gainRange.oscillationOmega > 1e-9) {
    const Ku = gainRange.firstCriticalK;
    const wu = gainRange.oscillationOmega;
    const Tu = (2 * Math.PI) / wu;
    return {
      method: 'ziegler-nichols',
      methodHe: 'זיגלר–ניקולס (הגבר גבולי K_u)',
      Ku,
      wu,
      Tu,
      P: { Kp: 0.5 * Ku, Ki: 0, Kd: 0 },
      PI: { Kp: 0.45 * Ku, Ki: (0.54 * Ku) / Tu, Kd: 0 },
      PID: { Kp: 0.6 * Ku, Ki: (1.2 * Ku) / Tu, Kd: 0.075 * Ku * Tu },
    };
  }

  // Analytical tuning for 1st/2nd-order plants without finite ultimate gain
  const info = analyzeTF(plant);
  const dc = Number.isFinite(info.dcGain) && Math.abs(info.dcGain) > 1e-6 ? Math.abs(info.dcGain) : 1;
  const wScale = info.poles.length > 0 ? Math.max(0.5, ...info.poles.map((p) => cAbs(p))) : 2;

  if (info.canonicalFirstOrder) {
    const { tau, K } = info.canonicalFirstOrder;
    const kpPi = 1.6 / Math.abs(K);
    const kiPi = 1.6 / (Math.abs(K) * tau);
    return {
      method: 'analytical',
      methodHe: 'כוונון אנליטי (מערכת מסדר ראשון — אין K_u סופי)',
      Ku: null,
      wu: null,
      Tu: null,
      P: { Kp: 3 / Math.abs(K), Ki: 0, Kd: 0 },
      PI: { Kp: kpPi, Ki: kiPi, Kd: 0 },
      PID: { Kp: 2.4 / Math.abs(K), Ki: 2.4 / (Math.abs(K) * tau), Kd: 0.15 * tau / Math.abs(K) },
    };
  }

  // 2nd-order or Type-1 plant fallback: well-damped PID
  const kp = 2.0 / dc;
  const ki = (0.8 * wScale) / dc;
  const kd = (0.6 / wScale) / dc;
  return {
    method: 'analytical',
    methodHe: 'כוונון אנליטי (הצבת קטבים — אין K_u סופי)',
    Ku: null,
    wu: null,
    Tu: null,
    P: { Kp: kp, Ki: 0, Kd: 0 },
    PI: { Kp: 0.85 * kp, Ki: 0.7 * ki, Kd: 0 },
    PID: { Kp: 1.5 * kp, Ki: ki, Kd: kd },
  };
}

/**
 * Full PID closed-loop simulation: output y(t), control effort u(t), optional step load disturbance,
 * closed-loop poles, Bode stability margins of L(s) = C(s)G(s), and transient performance metrics.
 */
export function solvePidClosedLoop({
  plant,
  Kp = 1,
  Ki = 0,
  Kd = 0,
  derivativeFilterN = 20,
  tauF = null,
  ideal = false,
  tEnd = null,
  numPoints = 300,
  disturbanceStep = 0,
  disturbanceTime = null,
} = {}) {
  const G = createTF(plant.num, plant.den);
  const C = buildPidController({ Kp, Ki, Kd, derivativeFilterN, tauF, ideal });
  const L = tfSeries(C, G);
  const Tyr = tfFeedback(L, { num: [1], den: [1] }, -1);
  const Tur = tfFeedback(C, G, -1); // C / (1 + CG)
  const Tyd = tfFeedback(G, C, -1); // G / (1 + CG)

  const clAnalysis = analyzeTF(Tyr);
  const horizon = tEnd !== null && tEnd > 0 ? tEnd : chooseSimHorizon(clAnalysis);
  const stepRes = simulateStepResponse(Tyr, { tEnd: horizon, numPoints });

  // Safe linear interpolation against an actual simulated time array (handles early divergence cleanly)
  const interpSeries = (tArr, yArr, tau) => {
    const len = tArr.length;
    if (len === 0) return NaN;
    if (tau <= tArr[0]) return yArr[0];
    if (tau > tArr[len - 1] + 1e-12) return NaN;
    if (tau >= tArr[len - 1]) return yArr[len - 1];
    let lo = 0;
    let hi = len - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (tArr[mid] <= tau) lo = mid;
      else hi = mid;
    }
    const dtSeg = tArr[hi] - tArr[lo];
    const w = dtSeg > 1e-15 ? (tau - tArr[lo]) / dtSeg : 0;
    return yArr[lo] * (1 - w) + yArr[hi] * w;
  };

  // Control effort u(t): U(s) = T_ur(s)*R(s) - T_yr(s)*D(s)
  let uRes = null;
  let uSignal = null;
  let uReferenceOnly = null;
  let uMax = null;
  const turAnalysis = analyzeTF(Tur);
  if (turAnalysis.isProper) {
    uRes = simulateStepResponse(Tur, { tEnd: horizon, numPoints });
    uReferenceOnly = uRes.y.slice();
    uSignal = uRes.y.slice();
    uMax = uSignal.reduce((acc, v) => (Number.isFinite(v) ? Math.max(acc, Math.abs(v)) : acc), 0);
  }

  // Optional step load disturbance at plant input applied at t = tDist
  const tDist = disturbanceTime !== null ? disturbanceTime : 0.5 * horizon;
  let yWithDist = stepRes.y.slice();
  if (Math.abs(disturbanceStep) > 1e-12 && tDist < horizon) {
    const distRes = simulateStepResponse(Tyd, {
      tEnd: horizon - tDist,
      numPoints: Math.max(80, Math.round(numPoints * (1 - tDist / horizon))),
      inputAmplitude: disturbanceStep,
    });
    // Superpose shifted disturbance response onto stepRes.t
    yWithDist = stepRes.t.map((ti, idx) => {
      if (ti < tDist) return stepRes.y[idx];
      const dVal = interpSeries(distRes.t, distRes.y, ti - tDist);
      return Number.isFinite(dVal) ? stepRes.y[idx] + dVal : NaN;
    });
    // Superpose disturbance feedback contribution onto control effort: T_ud(s) = -T_yr(s)
    if (uSignal !== null && uRes !== null) {
      uSignal = uRes.t.map((ti, idx) => {
        if (ti < tDist) return uReferenceOnly[idx];
        const yUnitShifted = interpSeries(stepRes.t, stepRes.y, ti - tDist);
        return Number.isFinite(yUnitShifted)
          ? uReferenceOnly[idx] - disturbanceStep * yUnitShifted
          : NaN;
      });
      uMax = uSignal.reduce((acc, v) => (Number.isFinite(v) ? Math.max(acc, Math.abs(v)) : acc), 0);
    }
  }

  const margins = computeMargins(L);

  return {
    plant: G,
    controller: C,
    openLoop: L,
    closedLoop: Tyr,
    controlEffortTF: Tur,
    disturbanceTF: Tyd,
    params: { Kp, Ki, Kd, derivativeFilterN, ideal, disturbanceStep, disturbanceTime: tDist },
    clAnalysis,
    margins,
    step: stepRes,
    t: stepRes.t,
    y: yWithDist,
    yReferenceOnly: stepRes.y,
    u: uSignal,
    uReferenceOnly,
    uMax,
  };
}

// ============================================================================
// 8. PRESETS (MECHANICAL & CONTROL ENGINEERING BENCHMARKS)
// ============================================================================

export const TF_PRESETS = [
  {
    id: 'msd-underdamped',
    name: 'מסה–קפיץ–מרסן (ζ=0.25)',
    description: 'מערכת מסדר שני קנונית עם ωₙ = 4 rad/s וריסון ζ = 0.25',
    num: [16],
    den: [1, 2, 16],
    openLoop: false,
  },
  {
    id: 'first-order-thermal',
    name: 'תא תרמי מסדר ראשון (τ=0.5s)',
    description: 'פיגור מסדר ראשון G(s) = 1 / (0.5s + 1), תדירות חיתוך ω_c = 2 rad/s',
    num: [1],
    den: [0.5, 1],
    openLoop: false,
  },
  {
    id: 'dc-motor-type1',
    name: 'מנוע DC מטיפוס 1 (GM=9.54 dB)',
    description: 'חוג פתוח L(s) = 10 / [s(s+1)(s+5)], תדירות חציית פאזה √5 rad/s',
    num: [10],
    den: [1, 6, 5, 0],
    openLoop: true,
  },
  {
    id: 'cubic-plant',
    name: 'מערכת מסדר שלישי (1/(s+1)³)',
    description: 'שלושה קטבים זהים ב-s = -1, הגבר גבולי בחוג סגור K_u = 8',
    num: [1],
    den: [1, 3, 3, 1],
    openLoop: true,
  },
  {
    id: 'non-min-phase',
    name: 'לא-מינימום פאזה (תגובת חסר)',
    description: 'אפס בחצי מישור ימני G(s) = (-s + 2) / (s² + 3s + 2)',
    num: [-1, 2],
    den: [1, 3, 2],
    openLoop: false,
  },
  {
    id: 'lead-motor',
    name: 'מנוע + מקזז מוביל פאזה',
    description: 'L(s) = 20(s + 2) / [s(s + 1)(s + 10)] — שיפור מרווח פאזה',
    num: [20, 40],
    den: [1, 11, 10, 0],
    openLoop: true,
  },
];

export const ROOT_LOCUS_PRESETS = [
  {
    id: 'rl-cubic',
    name: 'סרוו קלאסי 1/[s(s+1)(s+3)]',
    description: 'שלוש אסימפטוטות (60°, 180°, 300°), חציית ציר מדומה ב-K=12',
    num: [1],
    den: [1, 4, 3, 0],
    defaultK: 4,
    kMax: 30,
  },
  {
    id: 'rl-second-order',
    name: 'סדר שני 1/[s(s+4)]',
    description: 'נקודת פריצה ב-s = -2 (K = 4), יציב לכל K > 0',
    num: [1],
    den: [1, 4, 0],
    defaultK: 8,
    kMax: 40,
  },
  {
    id: 'rl-complex-poles',
    name: 'קטבים מרוכבים (s+3)/[s(s²+2s+5)]',
    description: 'זוויות יציאה מקטבים מרוכבים ואיזון ע״י אפס ב-s = -3',
    num: [1, 3],
    den: [1, 2, 5, 0],
    defaultK: 5,
    kMax: 40,
  },
  {
    id: 'rl-lead-comp',
    name: 'מעגל (s+2)/(s²+2s+2)',
    description: 'נקודת כניסה לציר הממשי והתכנסות לאפס סופי',
    num: [1, 2],
    den: [1, 2, 2],
    defaultK: 2,
    kMax: 25,
  },
  {
    id: 'rl-triple-pole',
    name: 'קוטב משולש 1/(s+1)³',
    description: 'יציב עבור 0 ≤ K < 8, תדירות תנודה גבולית ω = √3 rad/s',
    num: [1],
    den: [1, 3, 3, 1],
    defaultK: 3,
    kMax: 16,
  },
];

export const ROUTH_PRESETS = [
  {
    id: 'routh-cubic-k',
    name: 'פולינום ממעלה 3: s³+2s²+3s+K',
    description: 'מקרה ייחוס קלאסי: יציב עבור 0 < K < 6, גבולי ב-K = 6 (ω = √3)',
    den: [1, 2, 3, 0],
    num: [1],
    K: 4,
    kMax: 12,
  },
  {
    id: 'routh-case2-marginal',
    name: 'מקרה 2 (שורת אפסים): s³+2s²+3s+6',
    description: 'פולינום עזר A(s) = 2s² + 6 — קטבים על הציר המדומה ±j√3',
    den: [1, 2, 3, 0],
    num: [1],
    K: 6,
    kMax: 12,
  },
  {
    id: 'routh-case1-zero',
    name: 'מקרה 1 (אפס בעמודה 1): s⁴+s³+2s²+2s+3',
    description: 'החלפת אפס בעמודה הראשונה ב-ε → 0⁺ חושפת 2 קטבים ב-RHP',
    den: [1, 1, 2, 2, 3],
    num: [0],
    K: 0,
    kMax: 10,
  },
  {
    id: 'routh-quartic-k',
    name: 'סדר 4 פרמטרי s⁴+4s³+6s²+4s+K',
    description: 'יציב עבור 0 < K < 5, תדירות חצייה ω = 1 rad/s',
    den: [1, 4, 6, 4, 0],
    num: [1],
    K: 2,
    kMax: 10,
  },
  {
    id: 'routh-5th-order',
    name: 'סדר 5: s⁵+2s⁴+3s³+6s²+5s+3',
    description: 'מערכת מסדר חמישי עם אפס בעמודה הראשונה (מקרה מיוחד 1) / בדיקת שורשים מדויקת',
    den: [1, 2, 3, 6, 5, 3],
    num: [0],
    K: 0,
    kMax: 10,
  },
];

export const PID_PLANT_PRESETS = [
  {
    id: 'pid-msd',
    name: 'מסה–קפיץ–מרסן: 1/(s²+1.2s+4)',
    description: 'מערכת רטט מכנית (ωₙ = 2 rad/s, ζ = 0.3)',
    num: [1],
    den: [1, 1.2, 4],
    defaultPid: { Kp: 12, Ki: 8, Kd: 3 },
    tEnd: 8,
  },
  {
    id: 'pid-cubic',
    name: 'תהליך מסדר 3: 1/(s+1)³ (Z-N)',
    description: 'מערכת קלאסית לכוונון זיגלר–ניקולס (K_u = 8, T_u = 3.628 s)',
    num: [1],
    den: [1, 3, 3, 1],
    defaultPid: { Kp: 3.5, Ki: 2.0, Kd: 1.5 },
    tEnd: 15,
  },
  {
    id: 'pid-dc-speed',
    name: 'מהירות מנוע DC: 20/(s²+12s+20)',
    description: 'מנוע DC עם קבועי זמן מכני וחשמלי (קטבים ב-−2 ו-−10)',
    num: [20],
    den: [1, 12, 20],
    defaultPid: { Kp: 2.5, Ki: 6.0, Kd: 0.25 },
    tEnd: 4,
  },
  {
    id: 'pid-dc-pos',
    name: 'מיקום מנוע DC: 10/[s(s+1)(s+5)]',
    description: 'מערכת מטיפוס 1 עם אינטגרטור (K_u = 3, ω_u = √5 rad/s)',
    num: [10],
    den: [1, 6, 5, 0],
    defaultPid: { Kp: 1.4, Ki: 0.2, Kd: 0.6 },
    tEnd: 10,
  },
  {
    id: 'pid-thermal',
    name: 'תנור תרמי: 2/(3s+1)',
    description: 'מערכת מסדר ראשון — PI מבטל שגיאת מצב מתמיד לחלוטין',
    num: [2],
    den: [3, 1],
    defaultPid: { Kp: 2.0, Ki: 1.2, Kd: 0 },
    tEnd: 12,
  },
];

// ============================================================================
// 9. HEBREW STEP-BY-STEP DERIVATION BUILDERS
// ============================================================================

export function buildTransferStepSteps(analysis, stepRes, isClosedLoop = false) {
  const f = analysis.formatted;
  const polesStr = analysis.poles.length > 0 ? analysis.poles.map((p) => fmtComplex(p, 4)).join(' ,  ') : '∅';
  const zerosStr = analysis.zeros.length > 0 ? analysis.zeros.map((z) => fmtComplex(z, 4)).join(' ,  ') : '∅';

  const steps = [
    {
      title: isClosedLoop ? 'זיהוי פונקציית התמסורת בחוג סגור T(s)' : 'זיהוי פונקציית התמסורת G(s)',
      explanation: `מערכת מסדר ${analysis.order} (מעלת המונה ${analysis.numOrder}, מעלה יחסית ${analysis.relativeDegree}, מערכת מטיפוס ${analysis.systemType}).`,
      formula: `${isClosedLoop ? 'T(s)' : 'G(s)'} = (${f.numStr}) / (${f.denStr})`,
      result: `DC Gain = ${Number.isFinite(analysis.dcGain) ? fmt(analysis.dcGain) : '∞'}`,
    },
    {
      title: 'מציאת קטבים, אפסים ובדיקת יציבות',
      explanation: `קטבים הם שורשי המכנה D(s) = 0 ואפסים הם שורשי המונה N(s) = 0. מערכת לינארית יציבה אסימפטוטית אם ורק אם כל קטביה נמצאים בחצי המישור השמאלי הפתוח (Re(p) < 0).`,
      formula: `Poles:  ${polesStr}\nZeros:  ${zerosStr}`,
      result: analysis.stability.statusHe,
    },
  ];

  if (analysis.canonicalSecondOrder) {
    const { wn, zeta, K, specs } = analysis.canonicalSecondOrder;
    const regimeHe =
      specs.regime === 'overdamped'
        ? 'יתר-מרוסנת'
        : specs.regime === 'critically-damped'
          ? 'מרוסנת קריטית'
          : specs.regime === 'undamped'
            ? 'לא מרוסנת'
            : 'תת-מרוסנת';
    steps.push({
      title: 'זיהוי צורה קנונית מסדר שני (ωₙ, ζ)',
      explanation: `משווים את המכנה המנורמל לצורה s² + 2ζωₙs + ωₙ² ומחשבים את מאפייני הריסון האנליטיים (מצב המערכת: ${regimeHe}).`,
      formula: `ωₙ = ${fmt(wn)} rad/s ,  ζ = ${fmt(zeta)} ,  K = ${fmt(K)}\n` +
        (specs.regime === 'underdamped'
          ? `ω_d = ωₙ√(1−ζ²) = ${fmt(specs.wd)} rad/s\nM_p = exp(−πζ/√(1−ζ²)) = ${fmt(specs.overshootPercent)}% ,  t_p = π/ω_d = ${fmt(specs.peakTime)} s\nt_s(2%) ≈ 4/(ζωₙ) = ${fmt(specs.settlingTime2Approx)} s`
          : `M_p = 0% ,  t_s(2%) ≈ ${fmt(specs.settlingTime2ExactEnv)} s`),
      result: `ζ = ${fmt(zeta)}, ωₙ = ${fmt(wn)} rad/s`,
    });
  } else if (analysis.dominantPole) {
    const dp = analysis.dominantPole;
    steps.push({
      title: 'ניתוח הקוטב הדומיננטי',
      explanation: 'הקוטב הקרוב ביותר לציר המדומה שולט בקצב הדעיכה האיטי ביותר של תגובת המעבר.',
      formula: `p_dom = ${fmtComplex(dp.pole, 4)}\nσ = ${fmt(dp.sigma)} s⁻¹ ,  ωₙ = ${fmt(dp.wn)} rad/s ,  ζ = ${fmt(dp.zeta)}`,
    });
  }

  if (stepRes) {
    steps.push({
      title: 'מאפייני תגובת המדרגה (סימולציית RK45 במרחב מצב)',
      explanation: 'פונקציית התמסורת מומרת לצורה קנונית נשלטת (Controllable Canonical Form) ונפתרת באינטגרציה נומרית בשיטת דורמנד–פרינס (RK45).',
      formula:
        `y_ss = ${stepRes.yss !== null ? fmt(stepRes.yss) : '—'}  |  y_peak = ${fmt(stepRes.yPeak)}  (t_p = ${fmt(stepRes.peakTime)} s)\n` +
        `M_p = ${stepRes.overshootPercent !== null ? `${fmt(stepRes.overshootPercent)}%` : '—'}  |  t_r (10%–90%) = ${stepRes.riseTime10_90 !== null ? `${fmt(stepRes.riseTime10_90)} s` : '—'}\n` +
        `t_s (2%) = ${stepRes.settlingTime2 !== null ? `${fmt(stepRes.settlingTime2)} s` : '—'}  |  t_s (5%) = ${stepRes.settlingTime5 !== null ? `${fmt(stepRes.settlingTime5)} s` : '—'}`,
      result: stepRes.overshootPercent !== null ? `Mp = ${fmt(stepRes.overshootPercent)}% , ts(2%) = ${stepRes.settlingTime2 !== null ? `${fmt(stepRes.settlingTime2)} s` : '—'}` : analysis.stability.statusHe,
    });
  }

  return steps;
}

export function buildBodeNyquistSteps(tfRaw, bodeRes, nyqRes) {
  const analysis = analyzeTF(tfRaw);
  const m = bodeRes.margins;
  const f = analysis.formatted;

  const cornerStr = bodeRes.corners.length > 0
    ? bodeRes.corners.map((c) => `ω = ${fmt(c.omega)} rad/s (${c.slopeDelta > 0 ? '+' : ''}${c.slopeDelta} dB/dec)`).join('\n')
    : '∅';

  return [
    {
      title: 'מעבר לתחום התדירות s = jω',
      explanation: 'מציבים s = jω בפונקציית התמסורת הפתוחה L(s) כדי לקבל את ההגבר בדציבלים ואת הפאזה הרציפה.',
      formula: `L(s) = (${f.numStr}) / (${f.denStr})\n|L(jω)|_dB = 20·log₁₀|L(jω)|   ,   φ(ω) = ∠L(jω)`,
      result: `טיפוס ${analysis.systemType} • שיפוע התחלתי ${-20 * (analysis.polesAtOrigin - analysis.zerosAtOrigin)} dB/dec`,
    },
    {
      title: 'תדירויות פינה (Corner Frequencies)',
      explanation: bodeRes.corners.length > 0
        ? 'כל קוטב ממשי מפחית את השיפוע ב-20 dB/dec (וזוג מרוכב ב-40 dB/dec), וכל אפס מוסיף 20 dB/dec.'
        : 'אין למערכת תדירויות פינה סופיות (כל הקטבים והאפסים בראשית או קבועים).',
      formula: cornerStr,
    },
    {
      title: 'חישוב תדירויות חצייה ומרווחי יציבות (GM, PM)',
      explanation: 'תדירות חציית ההגבר ω_gc מקיימת |L(jω_gc)| = 1 (0 dB), ותדירות חציית הפאזה ω_pc מקיימת ∠L(jω_pc) = −180°.',
      formula:
        `ω_gc = ${m.wgc !== null ? `${fmt(m.wgc)} rad/s` : '—'}  ⇒  PM = 180° + φ(ω_gc) = ${Number.isFinite(m.pmDeg) ? `${fmt(m.pmDeg)}°` : '∞'}\n` +
        `ω_pc = ${m.wpc !== null ? `${fmt(m.wpc)} rad/s` : '—'}  ⇒  GM = 1/|L(jω_pc)| = ${Number.isFinite(m.gm) ? `${fmt(m.gm)} (${fmt(m.gmDb)} dB)` : '∞'}`,
      result: `GM = ${Number.isFinite(m.gmDb) ? `${fmt(m.gmDb)} dB` : '∞'}  |  PM = ${Number.isFinite(m.pmDeg) ? `${fmt(m.pmDeg)}°` : '∞'}`,
    },
    {
      title: 'קריטריון היציבות של נייקוויסט (Z = N + P)',
      explanation: 'בודקים את מספר הקטבים הפתוחים בחצי המישור הימני (P) ואת מספר ההקפות בכיוון השעון של הנקודה הקריטית (−1 + 0j) (N). המרחק המינימלי מ-(−1, 0) נותן את מרווח המודול (Vector Margin) ΔM = 1/M_s.',
      formula: `P = ${nyqRes.P}  ,  N = ${nyqRes.N}  ⇒  Z = N + P = ${nyqRes.Z}\nModulus margin ΔM = min|1 + L(jω)| = ${fmt(nyqRes.modulusMargin)}  (M_s = ${Number.isFinite(nyqRes.sensitivityPeak) ? fmt(nyqRes.sensitivityPeak) : '∞'})`,
      result: `${nyqRes.closedLoopStatusHe} (Z = ${nyqRes.Z})`,
    },
  ];
}

export function buildRootLocusSteps(rlRes, gainK) {
  const atK = rootLocusAtGain(rlRes.tf, gainK);
  const f = tfFormat(rlRes.tf);
  const realSegStr = rlRes.realSegments.length > 0
    ? rlRes.realSegments.map((s) => `[${Number.isFinite(s.from) ? fmt(s.from) : '−∞'}, ${fmt(s.to)}]`).join('  ∪  ')
    : '∅';

  const breakStr = rlRes.breakawayPoints.length > 0
    ? rlRes.breakawayPoints.map((b) => `s = ${fmt(b.s)} (K = ${fmt(b.K)})`).join(' ,  ')
    : '∅';

  const jwStr = rlRes.jwCrossings.length > 0
    ? rlRes.jwCrossings.map((c) => `K_crit = ${fmt(c.K)}  (s = ±j·${fmt(c.omega)})`).join('\n')
    : '∅';

  const steps = [
    {
      title: 'משוואה אופיינית, קטבים ואפסים פתוחים',
      explanation: `למקום הגיאומטרי של השורשים יש n = ${rlRes.n} ענפים המתחילים בקטבי החוג הפתוח (K = 0), m = ${rlRes.m} מסתיימים באפסים סופיים, ו-q = n − m = ${rlRes.q} הולכים לאינסוף.`,
      formula: `1 + K · (${f.numStr}) / (${f.denStr}) = 0\nPoles (×): ${rlRes.poles.map((p) => fmtComplex(p, 3)).join(', ')}\nZeros (○): ${rlRes.zeros.length ? rlRes.zeros.map((z) => fmtComplex(z, 3)).join(', ') : 'None'}`,
    },
    {
      title: 'קטעים על הציר הממשי ואסימפטוטות',
      explanation: 'נקודה על הציר הממשי שייכת למסלול אם סכום הקטבים והאפסים הממשיים מימינה אי-זוגי.',
      formula: `Real-axis segments: ${realSegStr}\n` +
        (rlRes.asymptotes
          ? `Asymptotes (q = ${rlRes.asymptotes.count}): σ_a = (Σp − Σz)/q = ${fmt(rlRes.asymptotes.centroid)}\nAngles: ${rlRes.asymptotes.anglesDeg.map((a) => `${fmt(a, 4)}°`).join(', ')}`
          : 'No asymptotes (n = m)'),
    },
    {
      title: 'נקודות פריצה/כניסה וחציית הציר המדומה',
      explanation: 'נקודות פריצה מקיימות dK/ds = 0 ⇔ N(s)D′(s) − N′(s)D(s) = 0, וחציות הציר המדומה נקבעות מ-D(jω) + K·N(jω) = 0.',
      formula: `Breakaway/Break-in: ${breakStr}\njω-crossings:\n${jwStr}`,
    },
    {
      title: `קטבי החוג הסגור עבור ההגבר הנבחר K = ${fmt(gainK)}`,
      explanation: 'מציבים את ההגבר הנוכחי K במשוואה האופיינית D(s) + K·N(s) = 0 ובודקים את מיקום הקטבים והריסון הדומיננטי.',
      formula: `${atK.charPolyStr} = 0\nClosed-loop poles: ${atK.poles.map((p) => fmtComplex(p, 4)).join(' ,  ')}` +
        (atK.dominantPole ? `\nDominant: ζ = ${fmt(atK.dominantPole.zeta)} ,  ωₙ = ${fmt(atK.dominantPole.wn)} rad/s` : ''),
      result: atK.stability.statusHe,
    },
  ];
  return steps;
}

export function buildRouthSteps(routhRes, gainRangeRes = null) {
  const col0Str = routhRes.rows.map((r) => `${r.label}: ${r.displayValues[0]}`).join('  |  ');
  const steps = [
    {
      title: 'בדיקת תנאי הכרחי (סימני המקדמים)',
      explanation: routhRes.allCoeffsPositive
        ? 'כל מקדמי הפולינום האופייני קיימים ובעלי אותו סימן (חיוביים) — התנאי ההכרחי מתקיים, ולכן ממשיכים לבניית טבלת ראות׳.'
        : 'לא כל המקדמים חיוביים — כבר מהתנאי ההכרחי ידוע שהמערכת אינה יציבה אסימפטוטית. נבנה את הטבלה כדי לספור כמה שורשים בחצי המישור הימני.',
      formula: `P(s) = ${routhRes.polyStr} = 0`,
      result: routhRes.allCoeffsPositive ? 'תנאי הכרחי מתקיים' : 'תנאי הכרחי נכשל',
    },
    {
      title: 'בניית טבלת ראות׳–הורוויץ',
      explanation: 'שתי השורות הראשונות נלקחות ממקדמי הפולינום לסירוגין, וכל שורה עוקבת מחושבת ע״י דטרמיננטות 2×2.',
      formula: `b_k = (r_{i-1,0}·r_{i-2,k+1} − r_{i-2,0}·r_{i-1,k+1}) / r_{i-1,0}\nFirst column: ${col0Str}`,
    },
  ];

  if (routhRes.specialCases.length > 0) {
    const descHe = routhRes.specialCases
      .map((sc) =>
        sc.type === 'all-zero-row'
          ? `שורה s^${sc.power}: שורת אפסים — פולינום עזר A(s) = ${sc.auxPolyStr}, הנגזרת A′(s) = ${sc.auxDerivStr}.`
          : `שורה s^${sc.power}: אפס בעמודה הראשונה בלבד — הוחלף ב-ε → 0⁺.`
      )
      .join(' ');
    const descFormula = routhRes.specialCases
      .map((sc) =>
        sc.type === 'all-zero-row'
          ? `s^${sc.power}: A(s) = ${sc.auxPolyStr} ,  A′(s) = ${sc.auxDerivStr}\nRoots(A) = ${sc.auxRoots.map((z) => fmtComplex(z, 4)).join(', ')}`
          : `s^${sc.power}: 0 → ε → 0⁺`
      )
      .join('\n');
    steps.push({
      title: 'טיפול במקרים מיוחדים במערך ראות׳',
      explanation: `זוהתה התאפסות באחת השורות והופעל הטיפול האלגברי המתאים: ${descHe}`,
      formula: descFormula,
    });
  }

  steps.push({
    title: 'ספירת חילופי סימן ומסקנת היציבות',
    explanation: `מספר חילופי הסימן בעמודה הראשונה שווה למספר השורשים ב-RHP. לאימות מלא מחושבים גם השורשים המדויקים.`,
    formula:
      `Sign changes in Col 1: ${routhRes.signChanges}\n` +
      `Exact root count: LHP = ${routhRes.counts.lhp} ,  jω-axis = ${routhRes.counts.jw} ,  RHP = ${routhRes.counts.rhp}\n` +
      `Roots: ${routhRes.roots.map((r) => fmtComplex(r, 4)).join(' ,  ')}`,
    result: routhRes.statusHe,
  });

  if (gainRangeRes && gainRangeRes.criticalCrossings.length > 0) {
    const ivFormula = gainRangeRes.positiveStableIntervals.length > 0
      ? gainRangeRes.positiveStableIntervals
          .map((iv) => `${fmt(iv.low)} < K < ${Number.isFinite(iv.high) ? fmt(iv.high) : '∞'}`)
          .join('  ∪  ')
      : '∅';
    const ivResultHe = gainRangeRes.positiveStableIntervals.length > 0
      ? gainRangeRes.positiveStableIntervals
          .map((iv) => `${fmt(iv.low)} < K < ${Number.isFinite(iv.high) ? fmt(iv.high) : '∞'}`)
          .join(' או ')
      : 'אין תחום K > 0 יציב';
    const crossStr = gainRangeRes.criticalCrossings
      .map((c) => `K = ${fmt(c.K)} (${c.type === 'jw' ? `ω = ${fmt(c.omega)} rad/s` : c.type === 'origin' ? 's = 0' : 's → ∞'})`)
      .join(' ,  ');
    steps.push({
      title: 'תחום היציבות הפרמטרי עבור K > 0',
      explanation: 'מפתרון משוואות חציית הציר המדומה D(jω) + K·N(jω) = 0 מתקבלים ערכי הגבול של ההגבר K.',
      formula: `K_crit: ${crossStr}\nK > 0:  ${ivFormula}`,
      result: ivResultHe,
    });
  }

  return steps;
}

export function buildPidSteps(pidRes) {
  const { Kp, Ki, Kd } = pidRes.params;
  const gFmt = tfFormat(pidRes.plant);
  const cFmt = tfFormat(pidRes.controller);
  const tFmt = tfFormat(pidRes.closedLoop);
  const st = pidRes.step;
  const m = pidRes.margins;

  return [
    {
      title: 'בניית בקר ה-PID ופונקציית התמסורת הפתוחה L(s)',
      explanation: 'הבקר משלב איבר יחסי (Kp), אינטגרלי (Ki, לביטול שגיאת מצב מתמיד) ונגזרי מסונן (Kd, להוספת ריסון ושיפור מרווח פאזה).',
      formula: `G(s) = (${gFmt.numStr}) / (${gFmt.denStr})\nC(s) = Kp + Ki/s + Kd·s/(1+τ_f·s) = (${cFmt.numStr}) / (${cFmt.denStr})\nKp = ${fmt(Kp)} ,  Ki = ${fmt(Ki)} ,  Kd = ${fmt(Kd)}`,
    },
    {
      title: 'סגירת החוג T(s) = C(s)G(s) / (1 + C(s)G(s))',
      explanation: 'מחשבים את פונקציית התמסורת בחוג סגור עם משוב שלילי אחיד ואת קטבי החוג הסגור.',
      formula: `T(s) = (${tFmt.numStr}) / (${tFmt.denStr})\nClosed-loop poles: ${pidRes.clAnalysis.poles.map((p) => fmtComplex(p, 3)).join(' ,  ')}`,
      result: pidRes.clAnalysis.stability.statusHe,
    },
    {
      title: 'ביצועי זמן ומרווחי יציבות בתדר',
      explanation: 'מודדים את אחוז חריגת היתר (Mp), זמני עלייה והתייצבות, שגיאת מצב מתמיד, מאמץ בקרה מרבי ומרווחי הגבר ופאזה.',
      formula:
        `Mp = ${st.overshootPercent !== null ? `${fmt(st.overshootPercent)}%` : '—'}  |  t_r = ${st.riseTime10_90 !== null ? `${fmt(st.riseTime10_90)} s` : '—'}  |  t_s(2%) = ${st.settlingTime2 !== null ? `${fmt(st.settlingTime2)} s` : '—'}\n` +
        `e_ss = ${st.steadyStateError !== null ? fmt(st.steadyStateError) : '—'}  |  IAE = ${fmt(st.iae)}  |  max|u(t)| = ${pidRes.uMax !== null ? fmt(pidRes.uMax) : '—'}\n` +
        `GM = ${Number.isFinite(m.gmDb) ? `${fmt(m.gmDb)} dB` : '∞'}  |  PM = ${Number.isFinite(m.pmDeg) ? `${fmt(m.pmDeg)}°` : '∞'}`,
      result: st.overshootPercent !== null ? `Mp = ${fmt(st.overshootPercent)}% , e_ss = ${fmt(st.steadyStateError)}` : pidRes.clAnalysis.stability.statusHe,
    },
  ];
}
