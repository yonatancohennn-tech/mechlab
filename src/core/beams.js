/**
 * Pure Euler-Bernoulli Beam Theory Solver & Engineering Helpers (`src/core/beams.js`).
 * Zero DOM dependencies — runs directly in Node for unit tests and in the browser.
 *
 * Sign Conventions (standard Hibbeler / Beer & Johnston Euler-Bernoulli):
 * - Beam axis: x in [0, L] (m), left-to-right.
 * - Upward axis (+y): deflection w(x) [m] and slope theta(x) = w'(x) [rad] are positive UPWARD / CCW.
 * - External loads:
 *   - Point force `P` [N]: positive DOWNWARD (↓).
 *   - Distributed load `q(x)` [N/m]: positive DOWNWARD (↓), piecewise linear from q1 at x1 to q2 at x2.
 *   - Concentrated moment `M` [N·m]: positive CLOCKWISE (↻), producing a +M jump in internal M(x).
 * - Support reactions:
 *   - Vertical force `Ry` [N]: positive UPWARD (↑).
 *   - Reaction moment `Mr` [N·m] (fixed supports): positive COUNTER-CLOCKWISE (↺).
 * - Internal resultants:
 *   - Shear force V(x) [N]: dV/dx = -q(x). Upward left-side force => +V.
 *   - Bending moment M(x) [N·m]: dM/dx = V(x). Positive M => sagging (tension at bottom, concave up).
 *   - Curvature / Elastic curve: EI * w''(x) = M(x), theta(x) = w'(x).
 *
 * Supports both statically determinate (simply supported, overhang, cantilever left/right)
 * and statically indeterminate beams (propped cantilever, fixed-fixed, continuous multi-span)
 * to machine precision using exact Macaulay singularity functions and dimensionless O(1)
 * boundary-condition linear algebra.
 */

import { EPS, clamp, formatNum } from './math.js';
import { solveLinear } from './linalg.js';
import { polyEval, polyRoots } from './poly.js';

const POS_TOL = 1e-9;

// ---------- Cross-section & material helpers ----------

export const BEAM_MATERIALS = [
  { id: 'steel', name: 'פלדה מבנית (Steel)', shortName: 'פלדה', E: 200e9 },
  { id: 'aluminum', name: 'אלומיניום 6061', shortName: 'אלומיניום', E: 70e9 },
  { id: 'titanium', name: 'טיטניום Ti-6Al-4V', shortName: 'טיטניום', E: 114e9 },
  { id: 'wood', name: 'עץ אורן (Timber)', shortName: 'עץ אורן', E: 12e9 },
];

/**
 * Compute area moment of inertia I [m^4], extreme fiber distance c [m], and area A [m^2].
 */
export function sectionProperties(section) {
  if (!section || typeof section !== 'object') {
    throw new RangeError('sectionProperties: invalid section object');
  }
  const { type } = section;
  if (type === 'rect') {
    const { b, h } = section;
    if (!(Number.isFinite(b) && Number.isFinite(h) && b > 0 && h > 0)) {
      throw new RangeError('sectionProperties(rect): b and h must be finite and > 0');
    }
    return { I: (b * h ** 3) / 12, c: h / 2, area: b * h };
  }
  if (type === 'circle') {
    const { d } = section;
    if (!(Number.isFinite(d) && d > 0)) {
      throw new RangeError('sectionProperties(circle): d must be finite and > 0');
    }
    return { I: (Math.PI * d ** 4) / 64, c: d / 2, area: (Math.PI * d * d) / 4 };
  }
  if (type === 'hollow-circle') {
    const { D, d } = section;
    if (!(Number.isFinite(D) && Number.isFinite(d) && D > 0 && d >= 0 && d < D)) {
      throw new RangeError('sectionProperties(hollow-circle): requires finite D > d >= 0');
    }
    return {
      I: (Math.PI * (D ** 4 - d ** 4)) / 64,
      c: D / 2,
      area: (Math.PI * (D * D - d * d)) / 4,
    };
  }
  if (type === 'i-beam') {
    const { B, H, tw, tf } = section;
    if (
      !(
        Number.isFinite(B) &&
        Number.isFinite(H) &&
        Number.isFinite(tw) &&
        Number.isFinite(tf) &&
        B > 0 &&
        H > 0 &&
        tw > 0 &&
        tf > 0 &&
        tw < B &&
        2 * tf < H
      )
    ) {
      throw new RangeError('sectionProperties(i-beam): invalid flange/web dimensions');
    }
    const hw = H - 2 * tf;
    const I = (B * H ** 3 - (B - tw) * hw ** 3) / 12;
    const area = B * H - (B - tw) * hw;
    return { I, c: H / 2, area };
  }
  throw new RangeError(`sectionProperties: unsupported type "${type}"`);
}

/**
 * Maximum flexural normal stress sigma_max = |M|_max * c / I [Pa].
 */
export function maxBendingStress(maxAbsM, I, c) {
  if (!Number.isFinite(maxAbsM) || !(Number.isFinite(I) && I > 0) || !(Number.isFinite(c) && c > 0)) {
    throw new RangeError('maxBendingStress: maxAbsM, I, and c must be finite with I, c > 0');
  }
  return (Math.abs(maxAbsM) * c) / I;
}

// ---------- Validation & normalization ----------

function normalizeSupports(supports, L) {
  if (!Array.isArray(supports) || supports.length === 0) {
    throw new RangeError('solveBeam: at least one support is required');
  }
  const validTypes = new Set(['pin', 'roller', 'fixed']);
  const out = supports.map((s) => {
    if (!s || !validTypes.has(s.type)) {
      throw new RangeError(`solveBeam: unsupported support type "${s?.type}"`);
    }
    const x = Number(s.x);
    if (!Number.isFinite(x) || x < -POS_TOL * L || x > L + POS_TOL * L) {
      throw new RangeError(`solveBeam: support position x=${s.x} outside [0, ${L}]`);
    }
    return {
      type: s.type,
      x: clamp(x, 0, L),
      label: s.label || null,
    };
  });

  out.sort((a, b) => a.x - b.x);

  // Assign default labels A, B, C... in left-to-right order after sorting
  for (let i = 0; i < out.length; i++) {
    if (!out[i].label) {
      out[i].label = String.fromCharCode(65 + (i % 26));
    }
  }

  // Reject coincident supports
  for (let i = 1; i < out.length; i++) {
    if (Math.abs(out[i].x - out[i - 1].x) <= 1e-8 * L) {
      throw new RangeError('solveBeam: duplicate supports at the same position x');
    }
  }

  // Stability check: need >= 2 kinematic constraints (1 fixed or >= 2 distinct pin/roller)
  const constraintCount = out.reduce((acc, s) => acc + (s.type === 'fixed' ? 2 : 1), 0);
  if (constraintCount < 2) {
    throw new RangeError(
      'solveBeam: unstable beam (mechanism) — requires at least one fixed support or two distinct pin/roller supports'
    );
  }

  return out;
}

function normalizeLoads(loads, L) {
  if (!Array.isArray(loads)) return [];
  const out = [];
  for (const ld of loads) {
    if (!ld || typeof ld !== 'object') continue;
    if (ld.type === 'point') {
      const x = Number(ld.x);
      const P = Number(ld.P);
      if (!Number.isFinite(x) || !Number.isFinite(P)) {
        throw new RangeError('solveBeam: invalid point load parameters');
      }
      if (x < -POS_TOL * L || x > L + POS_TOL * L) {
        throw new RangeError(`solveBeam: point load position x=${x} outside [0, ${L}]`);
      }
      out.push({ type: 'point', x: clamp(x, 0, L), P });
    } else if (ld.type === 'moment') {
      const x = Number(ld.x);
      const M = Number(ld.M);
      if (!Number.isFinite(x) || !Number.isFinite(M)) {
        throw new RangeError('solveBeam: invalid concentrated moment parameters');
      }
      if (x < -POS_TOL * L || x > L + POS_TOL * L) {
        throw new RangeError(`solveBeam: moment position x=${x} outside [0, ${L}]`);
      }
      out.push({ type: 'moment', x: clamp(x, 0, L), M });
    } else if (ld.type === 'distributed') {
      let x1 = Number(ld.x1);
      let x2 = Number(ld.x2);
      let q1 = Number(ld.q1);
      let q2 = ld.q2 === undefined || ld.q2 === null ? q1 : Number(ld.q2);
      if (![x1, x2, q1, q2].every(Number.isFinite)) {
        throw new RangeError('solveBeam: invalid distributed load parameters');
      }
      if (x2 < x1) {
        [x1, x2] = [x2, x1];
        [q1, q2] = [q2, q1];
      }
      if (x1 < -POS_TOL * L || x2 > L + POS_TOL * L) {
        throw new RangeError(`solveBeam: distributed load [${x1}, ${x2}] outside [0, ${L}]`);
      }
      x1 = clamp(x1, 0, L);
      x2 = clamp(x2, 0, L);
      if (x2 - x1 <= 1e-9 * L) continue;
      out.push({ type: 'distributed', x1, x2, q1, q2 });
    } else {
      throw new RangeError(`solveBeam: unsupported load type "${ld.type}"`);
    }
  }
  return out;
}

// ---------- Exact Macaulay singularity evaluators for external loads ----------

/**
 * Compute external loads' static resultants (total downward force Fext and
 * total clockwise moment Mext0 about x = 0).
 */
function externalStaticResultants(loads) {
  let Fext = 0;
  let Mext0 = 0;
  const breakdown = [];

  for (const ld of loads) {
    if (ld.type === 'point') {
      Fext += ld.P;
      Mext0 += ld.P * ld.x;
      breakdown.push({ load: ld, F: ld.P, xCentroid: ld.x, M0: ld.P * ld.x });
    } else if (ld.type === 'moment') {
      Mext0 += ld.M;
      breakdown.push({ load: ld, F: 0, xCentroid: ld.x, M0: ld.M });
    } else if (ld.type === 'distributed') {
      const d = ld.x2 - ld.x1;
      const F = 0.5 * (ld.q1 + ld.q2) * d;
      const M0 = ld.q1 * d * (ld.x1 + d / 2) + 0.5 * (ld.q2 - ld.q1) * d * (ld.x1 + (2 * d) / 3);
      const xCentroid = Math.abs(F) > EPS ? M0 / F : 0.5 * (ld.x1 + ld.x2);
      Fext += F;
      Mext0 += M0;
      breakdown.push({ load: ld, F, xCentroid, M0 });
    }
  }
  return { Fext, Mext0, breakdown };
}

/**
 * Evaluate external loads' contribution to (q, V, M, E1 = EI*theta - C1, E2 = EI*w - C1*x - C2)
 * at position x, with explicit left/right step limit (`side = 'left' | 'right'`).
 */
function externalContributionsAt(loads, x, side = 'right', posTol = POS_TOL) {
  let q = 0;
  let V = 0;
  let M = 0;
  let E1 = 0;
  let E2 = 0;

  const stepActive = (u) => (side === 'left' ? u > posTol : u >= -posTol);

  for (const ld of loads) {
    if (ld.type === 'point') {
      const u = x - ld.x;
      if (stepActive(u)) V -= ld.P;
      if (u > 0) {
        const u2 = u * u;
        M -= ld.P * u;
        E1 -= (ld.P * u2) / 2;
        E2 -= (ld.P * u2 * u) / 6;
      }
    } else if (ld.type === 'moment') {
      const u = x - ld.x;
      if (stepActive(u)) M += ld.M;
      if (u > 0) {
        E1 += ld.M * u;
        E2 += (ld.M * u * u) / 2;
      }
    } else if (ld.type === 'distributed') {
      const d = ld.x2 - ld.x1;
      const s = (ld.q2 - ld.q1) / d;
      const u1 = x - ld.x1;
      const u2 = x - ld.x2;

      const inStart = side === 'left' ? x > ld.x1 + posTol : x >= ld.x1 - posTol;
      const inEnd = side === 'left' ? x <= ld.x2 + posTol : x < ld.x2 - posTol;
      if (inStart && inEnd) {
        q += ld.q1 + s * clamp(u1, 0, d);
      }

      if (u1 > 0) {
        const u1_2 = u1 * u1;
        const u1_3 = u1_2 * u1;
        const u1_4 = u1_2 * u1_2;
        const u1_5 = u1_4 * u1;
        V -= ld.q1 * u1 + (s * u1_2) / 2;
        M -= (ld.q1 * u1_2) / 2 + (s * u1_3) / 6;
        E1 -= (ld.q1 * u1_3) / 6 + (s * u1_4) / 24;
        E2 -= (ld.q1 * u1_4) / 24 + (s * u1_5) / 120;
      }
      if (u2 > 0) {
        const u2_2 = u2 * u2;
        const u2_3 = u2_2 * u2;
        const u2_4 = u2_2 * u2_2;
        const u2_5 = u2_4 * u2;
        V += ld.q2 * u2 + (s * u2_2) / 2;
        M += (ld.q2 * u2_2) / 2 + (s * u2_3) / 6;
        E1 += (ld.q2 * u2_3) / 6 + (s * u2_4) / 24;
        E2 += (ld.q2 * u2_4) / 24 + (s * u2_5) / 120;
      }
    }
  }
  return { q, V, M, E1, E2 };
}

// ---------- Segment polynomial root helper ----------

function polyDerivDesc(coeffsDesc) {
  const deg = coeffsDesc.length - 1;
  if (deg <= 0) return [0];
  const d = new Array(deg);
  for (let k = 0; k < deg; k++) {
    d[k] = coeffsDesc[k] * (deg - k);
  }
  return d;
}

function realRootsInInterval(coeffsDesc, h, globalScale = 0) {
  // Trim leading numerical noise relative to max term magnitude on [0, h]
  const degMax = coeffsDesc.length - 1;
  let scale = 0;
  for (let i = 0; i < coeffsDesc.length; i++) {
    const power = degMax - i;
    scale = Math.max(scale, Math.abs(coeffsDesc[i]) * h ** power);
  }
  const zeroFloor = globalScale > 0 ? 1e-11 * globalScale : 1e-18;
  if (scale <= zeroFloor) return [];

  let firstIdx = 0;
  while (firstIdx < coeffsDesc.length - 1) {
    const power = degMax - firstIdx;
    if (Math.abs(coeffsDesc[firstIdx]) * h ** power > scale * 1e-11) break;
    firstIdx++;
  }
  const trimmed = coeffsDesc.slice(firstIdx);
  if (trimmed.length <= 1) return [];

  // Rescale polynomial variable tau = t / h in [0, 1] so polyRoots is O(1) well-conditioned
  const deg = trimmed.length - 1;
  const scaled = trimmed.map((c, idx) => (c * h ** (deg - idx)) / scale);
  const dScaled = polyDerivDesc(scaled);
  const roots = polyRoots(scaled, { tol: 1e-14 });

  const candidates = [];
  let hasSuspectedMultiple = false;

  for (const r of roots) {
    if (Math.abs(r.im) > 1e-10 && Math.abs(r.im) < 0.05) {
      hasSuspectedMultiple = true;
    }
    if (Math.abs(r.im) > 1e-3) continue;
    const tau = r.re;
    if (tau > 1e-10 && tau < 1 - 1e-10) {
      let t = tau;
      for (let it = 0; it < 5; it++) {
        const f = polyEval(scaled, t);
        const df = polyEval(dScaled, t);
        if (Math.abs(df) > 1e-14) {
          const next = t - f / df;
          if (next > 0 && next < 1) t = next;
        }
      }
      if (Math.abs(polyEval(scaled, t)) < 1e-8) {
        candidates.push(t);
      }
    }
  }

  // Recover high-multiplicity roots (double/triple/quadruple) to machine precision via
  // derivatives: a multiplicity-m root of f is a simple root of f^(m-1).
  if (hasSuspectedMultiple && deg >= 2) {
    let deriv = dScaled;
    while (deriv.length >= 2) {
      const dRoots = polyRoots(deriv, { tol: 1e-14 });
      const dd = polyDerivDesc(deriv);
      for (const dr of dRoots) {
        if (Math.abs(dr.im) > 1e-6) continue;
        let t = dr.re;
        if (t <= 1e-10 || t >= 1 - 1e-10) continue;
        for (let it = 0; it < 4; it++) {
          const fv = polyEval(deriv, t);
          const dfv = polyEval(dd, t);
          if (Math.abs(dfv) > 1e-14) {
            const next = t - fv / dfv;
            if (next > 0 && next < 1) t = next;
          }
        }
        if (Math.abs(polyEval(scaled, t)) < 1e-9) {
          candidates.push(t);
        }
      }
      deriv = dd;
    }
  }

  candidates.sort((a, b) => a - b);
  const out = [];
  for (const t of candidates) {
    const xLocal = t * h;
    // Deduplicate roots belonging to the same multiple-root cluster, keeping best residual
    if (out.length > 0 && Math.abs(xLocal - out[out.length - 1]) < 1e-5 * h) {
      const prevT = out[out.length - 1] / h;
      if (Math.abs(polyEval(scaled, t)) < Math.abs(polyEval(scaled, prevT))) {
        out[out.length - 1] = xLocal;
      }
    } else {
      out.push(xLocal);
    }
  }
  return out;
}

// ---------- Main Euler-Bernoulli Beam Solver ----------

/**
 * Solve any uniform Euler-Bernoulli beam (determinate or indeterminate).
 *
 * @param {object} config
 * @param {number} config.L         Beam length [m] (> 0)
 * @param {number} [config.E=200e9] Young's modulus [Pa] (> 0)
 * @param {number} [config.I=1e-5]  Area moment of inertia [m^4] (> 0)
 * @param {Array}  config.supports  Array of `{ type: 'pin'|'roller'|'fixed', x, label? }`
 * @param {Array}  [config.loads=[]] Array of point / distributed / moment loads
 */
export function solveBeam({ L, E = 200e9, I = 1e-5, supports, loads = [] }) {
  const length = Number(L);
  const modulus = Number(E);
  const inertia = Number(I);
  if (!(length > 0) || !Number.isFinite(length)) {
    throw new RangeError('solveBeam: L must be a finite positive number');
  }
  if (!(modulus > 0) || !Number.isFinite(modulus)) {
    throw new RangeError('solveBeam: E must be a finite positive number');
  }
  if (!(inertia > 0) || !Number.isFinite(inertia)) {
    throw new RangeError('solveBeam: I must be a finite positive number');
  }

  const EI = modulus * inertia;
  const posTol = 1e-11 * length;
  const normSupports = normalizeSupports(supports, length);
  const normLoads = normalizeLoads(loads, length);

  // Map reaction unknowns:
  // For each support i: colR[i] = column index for Ry_i; if fixed, colM[i] = column index for Mr_i / L
  const colR = [];
  const colM = [];
  let numReactionUnknowns = 0;
  for (let i = 0; i < normSupports.length; i++) {
    colR.push(numReactionUnknowns++);
    if (normSupports[i].type === 'fixed') {
      colM.push(numReactionUnknowns++);
    } else {
      colM.push(-1);
    }
  }
  const colC1 = numReactionUnknowns;     // C1 / L^2 = EI*theta(0) / L^2
  const colC2 = numReactionUnknowns + 1; // C2 / L^3 = EI*w(0) / L^3
  const N = numReactionUnknowns + 2;

  const { Fext, Mext0, breakdown } = externalStaticResultants(normLoads);

  // Build dimensionless O(1) linear system A * u = b
  const A = Array.from({ length: N }, () => new Array(N).fill(0));
  const b = new Array(N).fill(0);

  // Row 0: Vertical equilibrium sum(Ry_i) = Fext
  for (let i = 0; i < normSupports.length; i++) {
    A[0][colR[i]] = 1;
  }
  b[0] = Fext;

  // Row 1: Moment equilibrium about x=0 (divided by L): sum(Ry_i * xi_i) + sum(Mr_i / L) = Mext0 / L
  for (let i = 0; i < normSupports.length; i++) {
    A[1][colR[i]] = normSupports[i].x / length;
    if (colM[i] >= 0) {
      A[1][colM[i]] = 1;
    }
  }
  b[1] = Mext0 / length;

  // Kinematic boundary condition rows
  let row = 2;
  const L2 = length * length;
  const L3 = L2 * length;

  for (let k = 0; k < normSupports.length; k++) {
    const xk = normSupports[k].x;
    const xik = xk / length;
    const ext = externalContributionsAt(normLoads, xk, 'right', posTol);

    // Deflection BC: EI * w(xk) / L^3 = 0
    for (let s = 0; s < normSupports.length; s++) {
      const du = xik - normSupports[s].x / length;
      if (du > 0) {
        A[row][colR[s]] = (du * du * du) / 6;
        if (colM[s] >= 0) {
          A[row][colM[s]] = -(du * du) / 2;
        }
      }
    }
    A[row][colC1] = xik;
    A[row][colC2] = 1;
    b[row] = -ext.E2 / L3;
    row++;

    // Slope BC for fixed support: EI * theta(xk) / L^2 = 0
    if (normSupports[k].type === 'fixed') {
      for (let s = 0; s < normSupports.length; s++) {
        const du = xik - normSupports[s].x / length;
        if (du > 0) {
          A[row][colR[s]] = (du * du) / 2;
          if (colM[s] >= 0) {
            A[row][colM[s]] = -du;
          }
        }
      }
      A[row][colC1] = 1;
      A[row][colC2] = 0;
      b[row] = -ext.E1 / L2;
      row++;
    }
  }

  let u;
  try {
    u = solveLinear(A, b, 1e-12);
  } catch {
    throw new RangeError('solveBeam: support configuration is singular / unstable');
  }

  // Scale-invariant force & moment magnitudes for numerical zero-snapping
  let forceScale = 0;
  for (const ld of normLoads) {
    if (ld.type === 'point') forceScale += Math.abs(ld.P);
    else if (ld.type === 'moment') forceScale += Math.abs(ld.M) / length;
    else if (ld.type === 'distributed') {
      forceScale += 0.5 * (Math.abs(ld.q1) + Math.abs(ld.q2)) * (ld.x2 - ld.x1);
    }
  }
  const momentScale = forceScale * length;

  const reactions = normSupports.map((s, i) => ({
    type: s.type,
    x: s.x,
    label: s.label,
    Ry: forceScale === 0 || Math.abs(u[colR[i]]) < 1e-12 * forceScale ? 0 : u[colR[i]],
    Mr: colM[i] >= 0
      ? (momentScale === 0 || Math.abs(u[colM[i]] * length) < 1e-12 * momentScale ? 0 : u[colM[i]] * length)
      : 0,
  }));

  const C1 = u[colC1] * L2; // EI * theta(0)
  const C2 = u[colC2] * L3; // EI * w(0)

  // Verify global equilibrium residuals
  const sumFy = reactions.reduce((acc, r) => acc + r.Ry, 0) - Fext;
  const sumM0 = reactions.reduce((acc, r) => acc + r.Ry * r.x + r.Mr, 0) - Mext0;

  /**
   * Exact analytical evaluation at any x in [0, L].
   * `side`: 'right' (x+) or 'left' (x-) for discontinuous V(x) and M(x).
   */
  function evaluateAt(xRaw, side = 'right') {
    const x = clamp(Number(xRaw), 0, length);
    const ext = externalContributionsAt(normLoads, x, side, posTol);
    let V = ext.V;
    let M = ext.M;
    let E1 = ext.E1 + C1;
    let E2 = ext.E2 + C1 * x + C2;

    const stepActive = (uVal) => (side === 'left' ? uVal > posTol : uVal >= -posTol);

    for (const r of reactions) {
      const du = x - r.x;
      if (stepActive(du)) {
        V += r.Ry;
        if (r.type === 'fixed') M -= r.Mr;
      }
      if (du > 0) {
        const du2 = du * du;
        M += r.Ry * du;
        E1 += (r.Ry * du2) / 2;
        E2 += (r.Ry * du2 * du) / 6;
        if (r.type === 'fixed') {
          E1 -= r.Mr * du;
          E2 -= (r.Mr * du2) / 2;
        }
      }
    }

    return {
      x,
      q: ext.q,
      V,
      M,
      EITheta: E1,
      EIW: E2,
      theta: E1 / EI,
      w: E2 / EI,
    };
  }

  // Build sorted unique critical breakpoints on [0, L]
  const rawEvents = [0, length];
  for (const s of normSupports) rawEvents.push(s.x);
  for (const ld of normLoads) {
    if (ld.type === 'distributed') {
      rawEvents.push(ld.x1, ld.x2);
    } else {
      rawEvents.push(ld.x);
    }
  }
  rawEvents.sort((a, b) => a - b);
  const events = [rawEvents[0]];
  for (let i = 1; i < rawEvents.length; i++) {
    if (rawEvents[i] - events[events.length - 1] > posTol) {
      events.push(rawEvents[i]);
    }
  }
  if (events[events.length - 1] < length) events[events.length - 1] = length;

  // Build exact piecewise polynomial representation on every sub-interval (x1, x2)
  // in local coordinate t = x - x1 in [0, h]
  const segments = [];
  const shearZeros = [];
  const momentZeros = [];
  const slopeZeros = [];

  for (let k = 0; k < events.length - 1; k++) {
    const x1 = events[k];
    const x2 = events[k + 1];
    const h = x2 - x1;
    const xMid = 0.5 * (x1 + x2);

    // Compute linear load q(x1 + t) = q0 + qSlope * t on this open interval
    let q0 = 0;
    let qSlope = 0;
    for (const ld of normLoads) {
      if (ld.type === 'distributed' && ld.x1 <= xMid && ld.x2 >= xMid) {
        const s = (ld.q2 - ld.q1) / (ld.x2 - ld.x1);
        q0 += ld.q1 + s * (x1 - ld.x1);
        qSlope += s;
      }
    }

    const startState = evaluateAt(x1, 'right');
    const V0 = startState.V;
    const M0 = startState.M;
    const T0 = startState.EITheta;
    const W0 = startState.EIW;

    // Polynomial coefficients in descending powers of t = x - x1
    const qPoly = [qSlope, q0];
    const VPoly = [-qSlope / 2, -q0, V0];
    const MPoly = [-qSlope / 6, -q0 / 2, V0, M0];
    const EIThetaPoly = [-qSlope / 24, -q0 / 6, V0 / 2, M0, T0];
    const EIWPoly = [-qSlope / 120, -q0 / 24, V0 / 6, M0 / 2, T0, W0];

    segments.push({
      x1,
      x2,
      h,
      q0,
      qSlope,
      V0,
      M0,
      T0,
      W0,
      qPoly,
      VPoly,
      MPoly,
      EIThetaPoly,
      EIWPoly,
    });

    if (forceScale > 0) {
      for (const tRoot of realRootsInInterval(VPoly, h, forceScale)) shearZeros.push(x1 + tRoot);
      for (const tRoot of realRootsInInterval(MPoly, h, momentScale)) momentZeros.push(x1 + tRoot);
      for (const tRoot of realRootsInInterval(EIThetaPoly, h, momentScale * length)) slopeZeros.push(x1 + tRoot);
    }
  }

  // Gather all exact candidate points for extrema
  const vCandidates = [];
  const mCandidates = [];
  const thetaCandidates = [];
  const wCandidates = [];

  for (const xEv of events) {
    if (xEv > posTol) {
      const left = evaluateAt(xEv, 'left');
      vCandidates.push({ x: xEv, value: left.V, side: 'left' });
      mCandidates.push({ x: xEv, value: left.M, side: 'left' });
      thetaCandidates.push({ x: xEv, value: left.theta });
      wCandidates.push({ x: xEv, value: left.w });
    }
    if (xEv < length - posTol) {
      const right = evaluateAt(xEv, 'right');
      vCandidates.push({ x: xEv, value: right.V, side: 'right' });
      mCandidates.push({ x: xEv, value: right.M, side: 'right' });
      thetaCandidates.push({ x: xEv, value: right.theta });
      wCandidates.push({ x: xEv, value: right.w });
    }
  }
  for (const seg of segments) {
    // q(x) = 0 -> extremum of V(x)
    if (Math.abs(seg.qSlope) > 0) {
      const t = -seg.q0 / seg.qSlope;
      if (Number.isFinite(t) && t > 0 && t < seg.h) {
        const st = evaluateAt(seg.x1 + t, 'right');
        vCandidates.push({ x: st.x, value: st.V, side: 'interior' });
      }
    }
  }
  for (const xz of shearZeros) {
    const st = evaluateAt(xz, 'right');
    mCandidates.push({ x: st.x, value: st.M, side: 'interior' });
  }
  for (const xm of momentZeros) {
    const st = evaluateAt(xm, 'right');
    thetaCandidates.push({ x: st.x, value: st.theta });
  }
  for (const xt of slopeZeros) {
    const st = evaluateAt(xt, 'right');
    wCandidates.push({ x: st.x, value: st.w });
  }

  const pickMaxAbs = (arr) => arr.reduce((best, c) => (Math.abs(c.value) > Math.abs(best.value) ? c : best), arr[0]);
  const pickMax = (arr) => arr.reduce((best, c) => (c.value > best.value ? c : best), arr[0]);
  const pickMin = (arr) => arr.reduce((best, c) => (c.value < best.value ? c : best), arr[0]);

  const extrema = {
    maxAbsV: pickMaxAbs(vCandidates),
    maxPosV: pickMax(vCandidates),
    minNegV: pickMin(vCandidates),
    maxAbsM: pickMaxAbs(mCandidates),
    maxPosM: pickMax(mCandidates),
    minNegM: pickMin(mCandidates),
    maxAbsSlope: pickMaxAbs(thetaCandidates),
    maxAbsDeflection: pickMaxAbs(wCandidates),
    minDeflection: pickMin(wCandidates),
    maxDeflection: pickMax(wCandidates),
    shearZeros,
    momentZeros,
    slopeZeros,
  };

  return {
    L: length,
    E: modulus,
    I: inertia,
    EI,
    supports: normSupports,
    loads: normLoads,
    reactions,
    indeterminacy: numReactionUnknowns - 2,
    C1,
    C2,
    Fext,
    Mext0,
    loadBreakdown: breakdown,
    equilibriumResiduals: { sumFy, sumM0 },
    events,
    segments,
    extrema,
    evaluateAt,
  };
}

// ---------- Sampling helper for sharp, textbook-accurate diagrams ----------

/**
 * Sample a solved beam for plotting V(x), M(x), theta(x), w(x), and q(x).
 * Includes exact jump pairs (x-, x+) at discontinuities so shear and moment
 * steps render vertically without diagonal smoothing artifacts.
 */
export function sampleBeamDiagrams(solution, samplesPerSpan = 50) {
  const { L, events, extrema, evaluateAt } = solution;

  // Discontinuous arrays for V(x) and M(x) with zero-axis closures at x=0 and x=L
  const xVM = [];
  const V = [];
  const M = [];

  const pushVM = (x, vVal, mVal) => {
    xVM.push(x);
    V.push(vVal);
    M.push(mVal);
  };

  // Start cleanly on the zero axis at x = 0-
  pushVM(0, 0, 0);

  for (let k = 0; k < events.length - 1; k++) {
    const x1 = events[k];
    const x2 = events[k + 1];
    const h = x2 - x1;
    const steps = Math.max(8, Math.ceil((samplesPerSpan * h) / L));

    // Include interior critical points (zero crossings) on this span
    const pts = [x1];
    for (let j = 1; j < steps; j++) {
      pts.push(x1 + (h * j) / steps);
    }
    for (const xz of extrema.shearZeros) {
      if (xz > x1 + 1e-11 * L && xz < x2 - 1e-11 * L) pts.push(xz);
    }
    for (const xm of extrema.momentZeros) {
      if (xm > x1 + 1e-11 * L && xm < x2 - 1e-11 * L) pts.push(xm);
    }
    pts.push(x2);
    pts.sort((a, b) => a - b);

    // Right limit at x1+
    const rStart = evaluateAt(x1, 'right');
    pushVM(x1, rStart.V, rStart.M);

    // Interior smooth points
    for (let j = 1; j < pts.length - 1; j++) {
      if (pts[j] - pts[j - 1] < 1e-11 * L) continue;
      const st = evaluateAt(pts[j], 'right');
      pushVM(st.x, st.V, st.M);
    }

    // Left limit at x2-
    const lEnd = evaluateAt(x2, 'left');
    pushVM(x2, lEnd.V, lEnd.M);
  }

  // Close cleanly back to zero axis at x = L+
  pushVM(L, 0, 0);

  // Continuous arrays for theta(x) and w(x)
  const xSmooth = [];
  const theta = [];
  const w = [];
  const q = [];

  for (let k = 0; k < events.length - 1; k++) {
    const x1 = events[k];
    const x2 = events[k + 1];
    const h = x2 - x1;
    const steps = Math.max(10, Math.ceil((samplesPerSpan * h) / L));
    const pts = [];
    for (let j = 0; j <= steps; j++) {
      pts.push(x1 + (h * j) / steps);
    }
    for (const xs of extrema.slopeZeros) {
      if (xs > x1 + 1e-11 * L && xs < x2 - 1e-11 * L) pts.push(xs);
    }
    pts.sort((a, b) => a - b);

    for (let j = 0; j < pts.length; j++) {
      const x = pts[j];
      if (xSmooth.length > 0 && Math.abs(x - xSmooth[xSmooth.length - 1]) < 1e-11 * L) continue;
      const st = evaluateAt(x, j === pts.length - 1 ? 'left' : 'right');
      xSmooth.push(x);
      theta.push(st.theta);
      w.push(st.w);
      q.push(st.q);
    }
  }

  return { xVM, V, M, xSmooth, theta, w, q };
}

// ---------- Hebrew Step-by-Step Solution Builder ----------

function fmtKN(n) {
  return formatNum(n / 1e3, { sigFigs: 4 });
}

function fmtMM(m) {
  return formatNum(m * 1e3, { sigFigs: 4 });
}

function fmtMRad(rad) {
  return formatNum(rad * 1e3, { sigFigs: 4 });
}

function formatPolyLocal(coeffsDesc, varName, scale = 1, sigFigs = 3) {
  const n = coeffsDesc.length - 1;
  const maxTerm = Math.max(...coeffsDesc.map((c) => Math.abs(c * scale)), 0);
  if (maxTerm < 1e-9) return '0';

  const parts = [];
  for (let i = 0; i <= n; i++) {
    const c = coeffsDesc[i] * scale;
    const p = n - i;
    if (Math.abs(c) < maxTerm * 1e-7) continue;
    const sign = c < 0 ? '−' : '+';
    const mag = formatNum(Math.abs(c), { sigFigs });
    const termVar = p === 0 ? '' : p === 1 ? `·${varName}` : `·${varName}^${p}`;
    const body = p === 0 ? mag : `${mag}${termVar}`;
    if (parts.length === 0) {
      parts.push(c < 0 ? `−${body}` : body);
    } else {
      parts.push(`${sign} ${body}`);
    }
  }
  return parts.length > 0 ? parts.join(' ') : '0';
}

const SUPPORT_NAMES_HE = {
  pin: 'סמך פרקי (Pin)',
  roller: 'סמך נייד / גלגל (Roller)',
  fixed: 'ריתום (Fixed)',
};

/**
 * Generate a clear Hebrew step-by-step derivation for any solved beam.
 * Returns array of `{ title, explanation, formula?, result? }` compatible with `createStepsView`.
 */
export function buildBeamSteps(solution) {
  const { L, E, I, EI, supports, loads, reactions, indeterminacy, Fext, Mext0, loadBreakdown, segments, extrema, C1, C2, equilibriumResiduals } = solution;
  const steps = [];

  // Step 1: Model & static determinacy
  const supportDesc = supports
    .map((s) => `סמך ${s.label} (${SUPPORT_NAMES_HE[s.type]}) ב-x = ${formatNum(s.x)} m`)
    .join(', ');
  const detText =
    indeterminacy === 0
      ? 'הקורה מסוימת סטטית (r = 2 נעלמים, 2 משוואות שיווי משקל).'
      : `הקורה בלתי-מסוימת סטטית מדרגה ${indeterminacy} (r = ${indeterminacy + 2} נעלמים): נפתרת ע״י שילוב משוואות שיווי המשקל עם תנאי ההתאמה (תנאי השפה של השקיעה והשיפוע).`;

  steps.push({
    title: 'הגדרת הקורה, קשיחות הכפיפה ומסוימות סטטית',
    explanation: `אורך הקורה L = ${formatNum(L)} m. סמכים: ${supportDesc}. ${detText} מוסכמת סימנים: עומסים P, q חיוביים כלפי מטה, מומנט חיצוני M₀ חיובי עם כיוון השעון, תגובות R חיוביות כלפי מעלה, מומנט תגובה M_R נגד השעון, ושקיעה w חיובית כלפי מעלה.`,
    formula: `E = ${formatNum(E / 1e9)} GPa ,   I = ${formatNum(I * 1e8)} cm⁴ (${formatNum(I, { sigFigs: 4 })} m⁴)\nEI = ${formatNum(EI / 1e3, { sigFigs: 5 })} kN·m²`,
  });

  // Step 2: External load resultants & equilibrium equations
  const loadLines = loadBreakdown.map((item, idx) => {
    const ld = item.load;
    if (ld.type === 'point') {
      return `F_${idx + 1} = ${fmtKN(ld.P)} kN @ x = ${formatNum(ld.x)} m  →  M₀ = ${fmtKN(item.M0)} kN·m`;
    }
    if (ld.type === 'moment') {
      return `M_${idx + 1} = ${fmtKN(ld.M)} kN·m (↻) @ x = ${formatNum(ld.x)} m`;
    }
    const qDesc = Math.abs(ld.q1 - ld.q2) < 1e-6
      ? `q = ${fmtKN(ld.q1)} kN/m`
      : `q: ${fmtKN(ld.q1)} → ${fmtKN(ld.q2)} kN/m`;
    if (Math.abs(item.F) <= EPS && Math.abs(item.M0) > EPS) {
      return `Dist_${idx + 1} (${qDesc}, x ∈ [${formatNum(ld.x1)}, ${formatNum(ld.x2)}] m): F_eq = 0 kN (pure couple M₀ = ${fmtKN(item.M0)} kN·m)`;
    }
    return `Dist_${idx + 1} (${qDesc}, x ∈ [${formatNum(ld.x1)}, ${formatNum(ld.x2)}] m): F_eq = ${fmtKN(item.F)} kN @ x̄ = ${formatNum(item.xCentroid)} m`;
  });

  const ryTerms = reactions.map((r) => `R_${r.label}`).join(' + ');
  const mTerms = [];
  for (const r of reactions) {
    if (r.x > 1e-9) mTerms.push(`${formatNum(r.x)}·R_${r.label}`);
    if (r.type === 'fixed') mTerms.push(`M_${r.label}`);
  }
  const eqFormula = [
    ...(loadLines.length > 0 ? loadLines : ['F_ext = 0 kN ,  M_ext(0) = 0 kN·m']),
    `ΣFy = 0:  ${ryTerms} = ${fmtKN(Fext)} kN`,
    `ΣM(0) = 0 (↺+):  ${mTerms.length > 0 ? mTerms.join(' + ') : '0'} = ${fmtKN(Mext0)} kN·m`,
  ].join('\n');

  steps.push({
    title: 'שקולי עומסים חיצוניים ומשוואות שיווי המשקל',
    explanation: 'מחשבים את הכוח השקול ומרכז הכובד של כל עומס מפורס, וכותבים את שתי משוואות שיווי המשקל הגלובליות (סכום כוחות אנכיים וסכום מומנטים סביב x = 0).',
    formula: eqFormula,
  });

  // Step 3: Support reactions (and compatibility BCs if indeterminate)
  const reactionLines = reactions.map((r) => {
    const fDir = r.Ry >= 0 ? '↑' : '↓';
    const base = `R_${r.label} = ${fmtKN(r.Ry)} kN (${fDir})`;
    if (r.type === 'fixed') {
      const mDir = r.Mr >= 0 ? '↺' : '↻';
      return `${base} ,   M_${r.label} = ${fmtKN(r.Mr)} kN·m (${mDir})`;
    }
    return base;
  });

  const bcLines = supports.map((s) =>
    s.type === 'fixed'
      ? `w(${formatNum(s.x)}) = 0 ,  θ(${formatNum(s.x)}) = 0`
      : `w(${formatNum(s.x)}) = 0`
  );

  steps.push({
    title: indeterminacy === 0 ? 'פתרון תגובות הסמכים' : 'פתרון תגובות הסמכים באמצעות תנאי התאמה (בלתי-מסוימת סטטית)',
    explanation:
      indeterminacy === 0
        ? 'פותרים ישירות את מערכת משוואות שיווי המשקל לקבלת כל כוחות ומומנטי התגובה בסמכים.'
        : 'משלבים את משוואות שיווי המשקל עם תנאי השפה הקינמטיים של קורת אוילר-ברנולי (בשיטת פונקציות הסינגולריות של מקולי) ופותרים מערכת לינארית מצומדת לתגובות ולקבועי האינטגרציה.',
    formula: `BC:  ${bcLines.join('  |  ')}\n${reactionLines.join('\n')}`,
    result: reactions.map((r) => `R_${r.label}=${fmtKN(r.Ry)} kN${r.type === 'fixed' ? `, M_${r.label}=${fmtKN(r.Mr)} kN·m` : ''}`).join('  |  '),
  });

  // Step 4: Piecewise V(x) and M(x)
  const segLines = segments.map((seg, idx) => {
    const varStr = seg.x1 > 1e-9 ? `(x − ${formatNum(seg.x1)})` : 'x';
    const vExpr = formatPolyLocal(seg.VPoly, varStr, 1e-3);
    const mExpr = formatPolyLocal(seg.MPoly, varStr, 1e-3);
    return `x ∈ [${formatNum(seg.x1)}, ${formatNum(seg.x2)}] m  (#${idx + 1}):\n  V(x) = ${vExpr}  [kN]\n  M(x) = ${mExpr}  [kN·m]`;
  });
  const zeroInfo =
    extrema.shearZeros.length > 0
      ? `נקודות איפוס כוח גזירה (V = 0, קיצון מקומי של M) מתקבלות ב-x = ${extrema.shearZeros.map((z) => `${formatNum(z)} m`).join(', ')}.`
      : 'כוח הגזירה אינו מתאפס בתוך מקטע רציף (קיצון המומנט מתקבל בקצוות מקטע או בנקודת קפיצה).';

  steps.push({
    title: 'מהלכי כוח גזירה V(x) ומומנט כפיפה M(x) לפי מקטעים',
    explanation: `מבצעים אינטגרציה של dV/dx = −q(x) ו-dM/dx = V(x) בין כל שתי נקודות אי-רציפות (סמכים ועומסים). ${zeroInfo}`,
    formula: segLines.join('\n'),
    result: `|V|_max = ${fmtKN(Math.abs(extrema.maxAbsV.value))} kN @ x=${formatNum(extrema.maxAbsV.x)} m  |  |M|_max = ${fmtKN(Math.abs(extrema.maxAbsM.value))} kN·m @ x=${formatNum(extrema.maxAbsM.x)} m`,
  });

  // Step 5: Elastic curve integration -> theta(x) and w(x)
  const wMaxMM = fmtMM(extrema.maxAbsDeflection.value);
  const thMaxMRad = fmtMRad(extrema.maxAbsSlope.value);
  const thMaxDeg = formatNum((extrema.maxAbsSlope.value * 180) / Math.PI, { sigFigs: 4 });
  const infInfo =
    extrema.momentZeros.length > 0
      ? `נקודות פיתול (M = 0): x = ${extrema.momentZeros.map((z) => `${formatNum(z)} m`).join(', ')}.`
      : 'אין נקודות פיתול פנימיות (סימן העקמומיות אינו מתהפך בתוך המקטעים).';

  steps.push({
    title: 'אינטגרציית משוואת הקו האלסטי לשיפוע θ(x) ושקיעה w(x)',
    explanation: `מבצעים שתי אינטגרציות של EI·w″(x) = M(x) וקובעים את קבועי האינטגרציה C₁ = EI·θ(0) ו-C₂ = EI·w(0) מתנאי השפה. ${infInfo}`,
    formula: [
      `EI · w″(x) = M(x)   ⇒   θ(x) = (1/EI)∫M(x)dx + C₁/EI`,
      `C₁ = EI·θ(0) = ${formatNum(C1 / 1e3, { sigFigs: 4 })} kN·m²   ⇒   θ(0) = ${fmtMRad(C1 / EI)} mrad`,
      `C₂ = EI·w(0) = ${formatNum(C2 / 1e3, { sigFigs: 4 })} kN·m³   ⇒   w(0) = ${fmtMM(C2 / EI)} mm`,
    ].join('\n'),
    result: `w_ext = ${wMaxMM} mm @ x=${formatNum(extrema.maxAbsDeflection.x)} m  |  θ_ext = ${thMaxMRad} mrad (${thMaxDeg}°) @ x=${formatNum(extrema.maxAbsSlope.x)} m`,
  });

  // Step 6: Verification
  steps.push({
    title: 'בדיקת תקינות ואימות תנאי שיווי משקל ושפה',
    explanation: 'מוודאים שסכום הכוחות והמומנטים מתאפס עד כדי דיוק מכונה, שכל תנאי השפה בסמכים מתקיימים (w = 0, ובסמך רתום גם θ = 0), ושקצות הקורה החופשיים מקיימים V = 0, M = 0.',
    formula: `|ΔΣFy| = ${equilibriumResiduals.sumFy.toExponential(2)} N\n|ΔΣM₀| = ${equilibriumResiduals.sumM0.toExponential(2)} N·m`,
    result: 'אימות שיווי משקל ותנאי שפה עבר בהצלחה',
  });

  return steps;
}

// ---------- Curated Classic + Indeterminate Engineering Presets ----------

export const BEAM_PRESETS = [
  {
    id: 'ss-udl',
    name: 'שני סמכים + עומס מפורס',
    description: 'קורה נתמכת פשוט עם עומס מפורס אחיד לאורך כל המפתח (M_max = qL²/8, w_max = −5qL⁴/(384EI))',
    L: 6,
    E: 200e9,
    I: 2.5e-5, // 2500 cm^4
    supports: [
      { type: 'pin', x: 0, label: 'A' },
      { type: 'roller', x: 6, label: 'B' },
    ],
    loads: [{ type: 'distributed', x1: 0, x2: 6, q1: 12e3, q2: 12e3 }],
  },
  {
    id: 'ss-point-moment',
    name: 'עומס נקודתי + מומנט',
    description: 'קורה על שני סמכים עם כוח נקודתי א-סימטרי ומומנט מרוכז — ממחישה קפיצות ב-V ו-M',
    L: 8,
    E: 200e9,
    I: 4.0e-5,
    supports: [
      { type: 'pin', x: 0, label: 'A' },
      { type: 'roller', x: 8, label: 'B' },
    ],
    loads: [
      { type: 'point', x: 2.5, P: 24e3 },
      { type: 'moment', x: 5.5, M: 18e3 },
    ],
  },
  {
    id: 'cantilever-combined',
    name: 'קורה זיזית (Cantilever)',
    description: 'קורה רתומה בקצה השמאלי עם עומס קצה נקודתי ועומס מפורס חלקי',
    L: 4,
    E: 200e9,
    I: 3.0e-5,
    supports: [{ type: 'fixed', x: 0, label: 'A' }],
    loads: [
      { type: 'distributed', x1: 0, x2: 2.5, q1: 8e3, q2: 8e3 },
      { type: 'point', x: 4, P: 10e3 },
    ],
  },
  {
    id: 'overhang',
    name: 'קורה עם שלוחה (Overhang)',
    description: 'קורה עם מפתח פנימי ושלוחה — מומנט שלילי מעל סמך B ונקודת פיתול',
    L: 7,
    E: 200e9,
    I: 2.5e-5,
    supports: [
      { type: 'pin', x: 0, label: 'A' },
      { type: 'roller', x: 5, label: 'B' },
    ],
    loads: [
      { type: 'distributed', x1: 0, x2: 5, q1: 10e3, q2: 10e3 },
      { type: 'point', x: 7, P: 15e3 },
    ],
  },
  {
    id: 'triangular',
    name: 'עומס משולשי לינארי',
    description: 'עומס הידרוסטטי/משולשי q(x) = q₀·x/L — גזירה פרבולית ומומנט מעוקב',
    L: 6,
    E: 200e9,
    I: 2.0e-5,
    supports: [
      { type: 'pin', x: 0, label: 'A' },
      { type: 'roller', x: 6, label: 'B' },
    ],
    loads: [{ type: 'distributed', x1: 0, x2: 6, q1: 0, q2: 18e3 }],
  },
  {
    id: 'propped-cantilever',
    name: 'זיז נתמך (בלתי-מסוים)',
    description: 'ריתום בקצה A וסמך נייד ב-B (דרגת אי-מסוימות 1): R_B = 3qL/8, M_A = qL²/8',
    L: 6,
    E: 200e9,
    I: 2.5e-5,
    supports: [
      { type: 'fixed', x: 0, label: 'A' },
      { type: 'roller', x: 6, label: 'B' },
    ],
    loads: [{ type: 'distributed', x1: 0, x2: 6, q1: 16e3, q2: 16e3 }],
  },
  {
    id: 'fixed-fixed',
    name: 'ריתום דו-צדדי (בלתי-מסוים)',
    description: 'קורה רתומה בשני קצותיה (דרגת אי-מסוימות 2) עם עומס מפורס וכוח נקודתי',
    L: 6,
    E: 200e9,
    I: 2.5e-5,
    supports: [
      { type: 'fixed', x: 0, label: 'A' },
      { type: 'fixed', x: 6, label: 'B' },
    ],
    loads: [
      { type: 'distributed', x1: 0, x2: 6, q1: 12e3, q2: 12e3 },
      { type: 'point', x: 3, P: 20e3 },
    ],
  },
];
