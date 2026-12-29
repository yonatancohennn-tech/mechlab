/**
 * Pure Complex Analysis Numeric Core for Module 5 (אנליזה מרוכבת).
 * Zero DOM dependencies — directly testable in Node.
 *
 * Covers:
 * 1. Conformal mappings (z², 1/z, e^z, sin(z), Möbius, Joukowsky airfoil, Log(z)),
 *    exact analytic derivatives, Cauchy-Riemann verification, orthogonal grid morphing
 * 2. Isolated singularity classification (removable, pole of order m, essential)
 *    & exact/Cauchy residue computation for presets and arbitrary rational P(z)/Q(z)
 * 3. Closed contour integration (circle, rectangle, upper semicircle, ellipse),
 *    winding numbers, Cauchy Residue Theorem verification & real improper/trig integrals
 * 4. Laurent series expansion in convergence annuli via periodic Cauchy integral (DFT),
 *    automatic annulus partitioning, and partial-sum error analysis
 * 5. Hebrew step-by-step derivation builders for each sub-lab
 */

import { EPS, RAD_TO_DEG, factorial, formatNum, linspace, approxEqual } from './math.js';
import {
  complex,
  fromPolar,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cScale,
  cNeg,
  cInv,
  cAbs,
  cAbs2,
  cArg,
  cExp,
  cLog,
  cPow,
  cSin,
  cCos,
  cFormat,
  C_ZERO,
  C_ONE,
  C_I,
} from './complex.js';
import { polyTrim, polyEvalComplex, polyDeriv, polyRoots, polyRootsWithMultiplicity, polyFormat } from './poly.js';
import { contourIntegral } from './calculus.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

export function formatComplexI(z, sigFigs = 4) {
  return cFormat(z, { sigFigs, imagUnit: 'i', zeroTol: 1e-11 });
}

/**
 * Parse comma- or whitespace-separated polynomial coefficients (descending powers).
 */
export function parsePolyInput(str) {
  if (Array.isArray(str)) return polyTrim(str.map(Number));
  const raw = String(str ?? '').trim();
  if (!raw) throw new Error('יש להזין לפחות מקדם אחד לפולינום');
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  const nums = parts.map((p) => Number(p));
  if (nums.length === 0 || nums.some((v) => !Number.isFinite(v))) {
    throw new Error('מקדמי הפולינום חייבים להיות מספרים ממשיים תקינים (מופרדים בפסיק או רווח)');
  }
  return polyTrim(nums);
}

function isFiniteComplex(z) {
  return z && Number.isFinite(z.re) && Number.isFinite(z.im);
}

// ============================================================================
// 1. CONFORMAL MAPPINGS & CAUCHY-RIEMANN ANALYSIS
// ============================================================================

export const CONFORMAL_MAPS = [
  {
    id: 'z2',
    nameHe: 'העלאה בריבוע  w = z²',
    shortName: 'w = z²',
    formula: 'w = z²',
    derivFormula: 'f′(z) = 2z',
    criticalDesc: 'z = 0 (נקודה קריטית — הזוויות מוכפלות ב-2)',
    descriptionHe: 'מכפילה זוויות בראשית וממפה רשת קרטזית לשתי משפחות פרבולות קונפוקליות אורתוגונליות (זרימה פוטנציאלית בפינה של 90°).',
    defaultDomain: 'cartesian',
    defaultProbe: { re: 1.0, im: 0.6 },
    defaultParams: {},
  },
  {
    id: 'inv',
    nameHe: 'היפוך  w = 1/z',
    shortName: 'w = 1/z',
    formula: 'w = 1 / z',
    derivFormula: 'f′(z) = −1 / z²',
    criticalDesc: 'z = 0 (קוטב פשוט — ממפה את הראשית לאינסוף)',
    descriptionHe: 'העתקת היפוך: ממפה ישרים ומעגלים למעגלים וישרים, ואת חוץ מעגל היחידה אל תוכו.',
    defaultDomain: 'cartesian',
    defaultProbe: { re: 1.0, im: 0.5 },
    defaultParams: {},
  },
  {
    id: 'exp',
    nameHe: 'אקספוננט  w = e^z',
    shortName: 'w = e^z',
    formula: 'w = e^z = e^x(cos y + i·sin y)',
    derivFormula: 'f′(z) = e^z ≠ 0',
    criticalDesc: 'אין נקודות קריטיות — קונפורמית בכל המישור (מחזורית ב-2πi)',
    descriptionHe: 'ממפה רשת קרטזית (x = const, y = const) לרשת פולארית של מעגלים קונצנטריים (r = e^x) וקרניים (θ = y).',
    defaultDomain: 'cartesian',
    defaultProbe: { re: 0.4, im: 0.8 },
    defaultParams: {},
  },
  {
    id: 'sin',
    nameHe: 'סינוס מרוכב  w = sin(z)',
    shortName: 'w = sin(z)',
    formula: 'w = sin(z) = sin(x)cosh(y) + i·cos(x)sinh(y)',
    derivFormula: 'f′(z) = cos(z)',
    criticalDesc: 'z = ±π/2 + kπ (אפסי cos z)',
    descriptionHe: 'ממפה קווים אנכיים ואופקיים להיפרבולות ואליפסות קונפוקליות עם מוקדים ב-±1.',
    defaultDomain: 'cartesian',
    defaultProbe: { re: 0.5, im: 0.6 },
    defaultParams: {},
  },
  {
    id: 'mobius',
    nameHe: 'העתקת מביוס (Bilinear)',
    shortName: 'מביוס',
    formula: 'w = (a·z + b) / (c·z + d)',
    derivFormula: 'f′(z) = (a·d − b·c) / (c·z + d)²',
    criticalDesc: 'z = −d/c (קוטב פשוט), תנאי הפיכות ad − bc ≠ 0',
    descriptionHe: 'העתקה בילינארית (כולל העתקת קיילי (z−i)/(z+i) הממפה את חצי המישור העליון לעיגול היחידה). שומרת על משפחת הישרים והמעגלים.',
    defaultDomain: 'cartesian',
    defaultProbe: { re: 0.5, im: 1.0 },
    defaultParams: {
      aRe: 1, aIm: 0,
      bRe: 0, bIm: -1,
      cRe: 1, cIm: 0,
      dRe: 0, dIm: 1,
    },
  },
  {
    id: 'joukowsky',
    nameHe: 'העתקת ז׳וקובסקי (Joukowsky)',
    shortName: 'z + c²/z',
    formula: 'w = z + c² / z',
    derivFormula: 'f′(z) = 1 − c² / z²',
    criticalDesc: 'z = 0 (קוטב), z = ±c (נקודות קריטיות — יוצרות שפת זרימה חדה ב-w = ±2c)',
    descriptionHe: 'העתקה קלאסית באווירודינמיקה: המעגל |z| = c מועתק לקטע הממשי [−2c, 2c], ומעגל מוסט דרך z = c מועתק לפרופיל כנף (Airfoil)!',
    defaultDomain: 'airfoil',
    defaultProbe: { re: 1.2, im: 0.8 },
    defaultParams: {
      c: 1.0,
      muX: -0.12,
      muY: 0.14,
    },
  },
  {
    id: 'log',
    nameHe: 'לוגריתם ראשי  w = Log(z)',
    shortName: 'Log(z)',
    formula: 'w = Log(z) = ln|z| + i·Arg(z),  Arg ∈ (−π, π]',
    derivFormula: 'f′(z) = 1 / z',
    criticalDesc: 'חתך ענף (Branch Cut) בקרן (−∞, 0] על הציר הממשי השלילי',
    descriptionHe: 'ממפה רשת פולארית (מעגלים וקרניים) לרשת קרטזית בפס −π < Im(w) ≤ π.',
    defaultDomain: 'polar',
    defaultProbe: { re: 1.2, im: 0.9 },
    defaultParams: {},
  },
];

export function getConformalMapSpec(mapId) {
  const spec = CONFORMAL_MAPS.find((m) => m.id === mapId);
  if (!spec) throw new Error(`העתקה קונפורמית לא מוכרת: ${mapId}`);
  return spec;
}

/**
 * Evaluate conformal map w = f(z) and its exact analytic complex derivative f'(z).
 */
export function evalConformalMap(mapId, z, params = {}) {
  const spec = getConformalMapSpec(mapId);
  const p = { ...spec.defaultParams, ...params };
  let w;
  let dw;

  if (mapId === 'z2') {
    w = cMul(z, z);
    dw = cScale(z, 2);
  } else if (mapId === 'inv') {
    if (cAbs(z) < 1e-12) {
      return { w: complex(NaN, NaN), dw: complex(NaN, NaN), isConformal: false, scaleFactor: NaN, rotationRad: NaN, rotationDeg: NaN, valid: false };
    }
    w = cInv(z);
    dw = cNeg(cInv(cMul(z, z)));
  } else if (mapId === 'exp') {
    w = cExp(z);
    dw = w;
  } else if (mapId === 'sin') {
    w = cSin(z);
    dw = cCos(z);
  } else if (mapId === 'mobius') {
    const a = complex(p.aRe ?? 1, p.aIm ?? 0);
    const b = complex(p.bRe ?? 0, p.bIm ?? -1);
    const c = complex(p.cRe ?? 1, p.cIm ?? 0);
    const d = complex(p.dRe ?? 0, p.dIm ?? 1);
    const det = cSub(cMul(a, d), cMul(b, c));
    if (cAbs(det) < 1e-12) {
      throw new Error('העתקת מביוס מנוונת: חייב להתקיים ad − bc ≠ 0');
    }
    const denom = cAdd(cMul(c, z), d);
    if (cAbs(denom) < 1e-12) {
      return { w: complex(NaN, NaN), dw: complex(NaN, NaN), isConformal: false, scaleFactor: NaN, rotationRad: NaN, rotationDeg: NaN, valid: false };
    }
    const numer = cAdd(cMul(a, z), b);
    w = cDiv(numer, denom);
    dw = cDiv(det, cMul(denom, denom));
  } else if (mapId === 'joukowsky') {
    const cVal = Number(p.c ?? 1.0);
    const c2 = cVal * cVal;
    if (cAbs(z) < 1e-12) {
      return { w: complex(NaN, NaN), dw: complex(NaN, NaN), isConformal: false, scaleFactor: NaN, rotationRad: NaN, rotationDeg: NaN, valid: false };
    }
    w = cAdd(z, cDiv(complex(c2, 0), z));
    dw = cSub(C_ONE, cDiv(complex(c2, 0), cMul(z, z)));
  } else if (mapId === 'log') {
    if (cAbs(z) < 1e-12) {
      return { w: complex(NaN, NaN), dw: complex(NaN, NaN), isConformal: false, scaleFactor: NaN, rotationRad: NaN, rotationDeg: NaN, valid: false };
    }
    w = cLog(z);
    dw = cInv(z);
  } else {
    throw new Error(`העתקה קונפורמית לא נתמכת: ${mapId}`);
  }

  const valid = isFiniteComplex(w) && isFiniteComplex(dw);
  const scaleFactor = valid ? cAbs(dw) : NaN;
  const rotationRad = valid ? cArg(dw) : NaN;
  const onBranchCut = mapId === 'log' && z.re <= 0 && Math.abs(z.im) < 1e-9;
  const isConformal = valid && !onBranchCut && scaleFactor > 1e-9;

  return {
    z,
    w,
    dw,
    valid,
    onBranchCut,
    isConformal,
    scaleFactor,
    rotationRad,
    rotationDeg: valid ? rotationRad * RAD_TO_DEG : NaN,
    areaFactor: valid ? scaleFactor * scaleFactor : NaN,
  };
}

/**
 * Independently verify the Cauchy-Riemann equations (u_x = v_y, u_y = -v_x)
 * using 4th-order central finite differences on u(x,y) = Re(f(x+iy)) and v(x,y) = Im(f(x+iy)).
 */
export function verifyCauchyRiemann(mapId, z, params = {}, h = 1e-4) {
  const evalW = (re, im) => evalConformalMap(mapId, complex(re, im), params).w;
  const fxP1 = evalW(z.re + h, z.im);
  const fxM1 = evalW(z.re - h, z.im);
  const fxP2 = evalW(z.re + 2 * h, z.im);
  const fxM2 = evalW(z.re - 2 * h, z.im);

  const fyP1 = evalW(z.re, z.im + h);
  const fyM1 = evalW(z.re, z.im - h);
  const fyP2 = evalW(z.re, z.im + 2 * h);
  const fyM2 = evalW(z.re, z.im - 2 * h);

  const ux = (-fxP2.re + 8 * fxP1.re - 8 * fxM1.re + fxM2.re) / (12 * h);
  const vx = (-fxP2.im + 8 * fxP1.im - 8 * fxM1.im + fxM2.im) / (12 * h);
  const uy = (-fyP2.re + 8 * fyP1.re - 8 * fyM1.re + fyM2.re) / (12 * h);
  const vy = (-fyP2.im + 8 * fyP1.im - 8 * fyM1.im + fyM2.im) / (12 * h);

  const crResidual1 = Math.abs(ux - vy);
  const crResidual2 = Math.abs(uy + vx);
  const jacobian = ux * vy - uy * vx;
  const analytic = evalConformalMap(mapId, z, params);
  const absDerivSq = analytic.valid ? cAbs2(analytic.dw) : NaN;

  return {
    ux,
    uy,
    vx,
    vy,
    crResidual1,
    crResidual2,
    maxResidual: Math.max(crResidual1, crResidual2),
    jacobian,
    absDerivSq,
    jacobianError: Math.abs(jacobian - absDerivSq),
    satisfied: Math.max(crResidual1, crResidual2) < 1e-6,
  };
}

/**
 * Compute exact Joukowsky airfoil geometry from an offset circle passing through z = c
 * and enclosing z = -c, with center z_c = muX + i*muY (muX <= 0) and radius R = |c - z_c|.
 * When muX = 0, muY = 0, maps the unit circle |z| = c exactly onto the flat-plate slit [-2c, 2c].
 */
export function joukowskyAirfoilCurve({ c = 1.0, muX = -0.12, muY = 0.14, samples = 240 } = {}) {
  if (!(c > 0)) throw new RangeError('הפרמטר c של העתקת ז׳וקובסקי חייב להיות חיובי (c > 0)');
  const center = complex(muX, muY);
  const R = Math.hypot(c - muX, -muY);
  const zCircle = [];
  const wAirfoil = [];
  const unitCircleZ = [];
  const flatPlateW = [];

  let minRe = Infinity;
  let maxRe = -Infinity;
  let minIm = Infinity;
  let maxIm = -Infinity;

  for (let i = 0; i <= samples; i++) {
    const theta = (2 * Math.PI * i) / samples;
    const zPt = complex(muX + R * Math.cos(theta), muY + R * Math.sin(theta));
    const wPt = evalConformalMap('joukowsky', zPt, { c }).w;
    zCircle.push(zPt);
    wAirfoil.push(wPt);

    if (isFiniteComplex(wPt)) {
      if (wPt.re < minRe) minRe = wPt.re;
      if (wPt.re > maxRe) maxRe = wPt.re;
      if (wPt.im < minIm) minIm = wPt.im;
      if (wPt.im > maxIm) maxIm = wPt.im;
    }

    const zUnit = fromPolar(c, theta);
    const wUnit = evalConformalMap('joukowsky', zUnit, { c }).w;
    unitCircleZ.push(zUnit);
    flatPlateW.push(wUnit);
  }

  return {
    c,
    center,
    R,
    zCircle,
    wAirfoil,
    unitCircleZ,
    flatPlateW,
    trailingEdge: complex(2 * c, 0),
    chord: maxRe - minRe,
    maxThickness: maxIm - minIm,
    xBounds: [minRe, maxRe],
    yBounds: [minIm, maxIm],
  };
}

/**
 * Sample a single complex curve through a conformal map with optional morph interpolation
 * `morphT in [0, 1]` and clean NaN breaks at poles, branch cuts, or clipping boundaries.
 */
function mapCurvePoints(mapId, zPoints, params, { morphT = 1, clipBound = 10, jumpLimit = 2.8 } = {}) {
  const zX = [];
  const zY = [];
  const wX = [];
  const wY = [];
  let prevW = null;

  for (const z of zPoints) {
    zX.push(z.re);
    zY.push(z.im);
    const res = evalConformalMap(mapId, z, params);
    if (!res.valid || cAbs(res.w) > clipBound) {
      wX.push(NaN);
      wY.push(NaN);
      prevW = null;
      continue;
    }
    const pt = morphT === 1
      ? res.w
      : complex((1 - morphT) * z.re + morphT * res.w.re, (1 - morphT) * z.im + morphT * res.w.im);

    // Detect branch-cut / singularity discontinuity jumps
    if (prevW && cAbs(cSub(pt, prevW)) > jumpLimit) {
      wX.push(NaN);
      wY.push(NaN);
    }
    wX.push(pt.re);
    wY.push(pt.im);
    prevW = pt;
  }

  return { zX, zY, wX, wY };
}

/**
 * Generate paired orthogonal curve families in z-plane and mapped (or morphed) w-plane.
 */
export function generateConformalGrid(
  mapId,
  {
    domainType = 'cartesian',
    xMin = -1.6,
    xMax = 1.6,
    yMin = -1.6,
    yMax = 1.6,
    rMin = 0.4,
    rMax = 2.0,
    nLines = 9,
    samplesPerLine = 96,
    params = {},
    morphT = 1,
    clipBound = 10,
  } = {}
) {
  const spec = getConformalMapSpec(mapId);
  const mergedParams = { ...spec.defaultParams, ...params };
  const familyA = []; // vertical lines x=const OR concentric circles r=const
  const familyB = []; // horizontal lines y=const OR radial rays theta=const
  const special = []; // e.g., Joukowsky airfoil + unit circle

  if (domainType === 'airfoil' && mapId === 'joukowsky') {
    const cVal = Number(mergedParams.c ?? 1.0);
    const muX = Number(mergedParams.muX ?? -0.12);
    const muY = Number(mergedParams.muY ?? 0.14);
    const foil = joukowskyAirfoilCurve({ c: cVal, muX, muY, samples: 180 });

    // Concentric rings outside the airfoil circle (like flow shells)
    for (const mult of [1.0, 1.25, 1.55, 1.9]) {
      const rRing = foil.R * mult;
      const pts = linspace(0, 2 * Math.PI, 160).map((th) =>
        complex(muX + rRing * Math.cos(th), muY + rRing * Math.sin(th))
      );
      familyA.push({
        label: mult === 1 ? 'Airfoil Circle' : `r = ${fmt(rRing, 3)}`,
        isPrimary: mult === 1,
        ...mapCurvePoints(mapId, pts, mergedParams, { morphT, clipBound }),
      });
    }

    // Radial rays from the offset circle outward
    for (let k = 0; k < 12; k++) {
      const th = (2 * Math.PI * k) / 12;
      const pts = linspace(foil.R, foil.R * 2.0, 48).map((rr) =>
        complex(muX + rr * Math.cos(th), muY + rr * Math.sin(th))
      );
      familyB.push({
        label: `θ = ${Math.round(th * RAD_TO_DEG)}°`,
        ...mapCurvePoints(mapId, pts, mergedParams, { morphT, clipBound }),
      });
    }

    // Reference unit circle |z|=c -> flat plate [-2c, 2c]
    special.push({
      label: '|z| = c → [−2c, 2c]',
      ...mapCurvePoints(mapId, foil.unitCircleZ, mergedParams, { morphT, clipBound }),
    });

    return { mapId, domainType, familyA, familyB, special, airfoil: foil };
  }

  if (domainType === 'polar') {
    const radii = linspace(Math.max(0.15, rMin), Math.max(rMin + 0.2, rMax), Math.max(3, Math.min(nLines, 11)));
    const angles = linspace(-Math.PI + 0.08, Math.PI - 0.08, Math.max(6, nLines + 1));

    for (const r of radii) {
      const pts = linspace(-Math.PI + 0.03, Math.PI - 0.03, samplesPerLine).map((th) => fromPolar(r, th));
      familyA.push({
        label: `r = ${fmt(r, 3)}`,
        ...mapCurvePoints(mapId, pts, mergedParams, { morphT, clipBound }),
      });
    }
    for (const th of angles) {
      const pts = linspace(Math.max(0.15, rMin), Math.max(rMin + 0.2, rMax), samplesPerLine).map((r) => fromPolar(r, th));
      familyB.push({
        label: `θ = ${fmt(th * RAD_TO_DEG, 3)}°`,
        ...mapCurvePoints(mapId, pts, mergedParams, { morphT, clipBound }),
      });
    }
    return { mapId, domainType, familyA, familyB, special };
  }

  // Default Cartesian grid
  const xs = linspace(xMin, xMax, Math.max(3, nLines));
  const ys = linspace(yMin, yMax, Math.max(3, nLines));

  for (const x of xs) {
    const pts = linspace(yMin, yMax, samplesPerLine).map((y) => complex(x, y));
    familyA.push({
      label: `x = ${fmt(x, 3)}`,
      ...mapCurvePoints(mapId, pts, mergedParams, { morphT, clipBound }),
    });
  }
  for (const y of ys) {
    const pts = linspace(xMin, xMax, samplesPerLine).map((x) => complex(x, y));
    familyB.push({
      label: `y = ${fmt(y, 3)}`,
      ...mapCurvePoints(mapId, pts, mergedParams, { morphT, clipBound }),
    });
  }
  return { mapId, domainType, familyA, familyB, special };
}

// ============================================================================
// 2. SINGULARITIES CLASSIFICATION & RESIDUE CALCULATOR
// ============================================================================

/**
 * Compute Residue Res(f, z0) = (1 / (2πi)) ∮_{|z-z0|=r} f(z) dz via periodic trapezoid rule.
 * Exponentially convergent for analytic functions on circles (machine precision with 64-128 panels).
 */
export function computeResidueCauchy(f, z0, { radius = 0.2, panels = 128 } = {}) {
  if (!(radius > 0)) throw new RangeError('computeResidueCauchy: radius must be > 0');
  const gamma = (t) => complex(z0.re + radius * Math.cos(t), z0.im + radius * Math.sin(t));
  const dgamma = (t) => complex(-radius * Math.sin(t), radius * Math.cos(t));
  const integral = contourIntegral(f, gamma, dgamma, 0, 2 * Math.PI, { panels, closed: true });
  return cDiv(integral, complex(0, 2 * Math.PI));
}

/**
 * Compute Laurent coefficient a_n = (1 / (2πi)) ∮_{|z-z0|=rho} f(z) / (z-z0)^{n+1} dz
 * simultaneously for all integers n in [nMin, nMax] using one periodic circle pass.
 */
export function computeLaurentCoeffsCircle(f, z0, rho, nMin, nMax, panels = 256) {
  if (!(rho > 0)) throw new RangeError('computeLaurentCoeffsCircle: rho must be > 0');
  const N = Math.max(panels, 4 * (Math.abs(nMax) + Math.abs(nMin) + 8));
  const samples = new Array(N);
  const dTheta = (2 * Math.PI) / N;
  let fMax = 0;

  for (let k = 0; k < N; k++) {
    const th = k * dTheta;
    const z = complex(z0.re + rho * Math.cos(th), z0.im + rho * Math.sin(th));
    const val = f(z);
    samples[k] = val;
    const mag = cAbs(val);
    if (Number.isFinite(mag) && mag > fMax) fMax = mag;
  }

  const coeffs = [];
  for (let n = nMin; n <= nMax; n++) {
    let reSum = 0;
    let imSum = 0;
    for (let k = 0; k < N; k++) {
      const ang = -n * k * dTheta;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const fk = samples[k];
      reSum += fk.re * ca - fk.im * sa;
      imSum += fk.re * sa + fk.im * ca;
    }
    const scale = 1 / (N * rho ** n);
    let re = reSum * scale;
    let im = imSum * scale;
    const zeroTol = fMax > 0 ? 1e-14 * fMax / (rho ** n) : 1e-14;
    if (Math.abs(re) < zeroTol) re = 0;
    if (Math.abs(im) < zeroTol) im = 0;
    const val = complex(re, im);
    coeffs.push({
      n,
      value: val,
      abs: cAbs(val),
      isPrincipal: n < 0,
    });
  }
  return coeffs;
}

/**
 * Classify an isolated singularity of f at z0 via local Laurent principal part
 * and a Maximum-Modulus-Principle shrinking-radius growth test for essential singularities.
 */
export function classifySingularity(f, z0, { radius = 0.5, maxOrder = 8 } = {}) {
  const nMinCheck = -(maxOrder + 2);
  const coeffs = computeLaurentCoeffsCircle(f, z0, radius, nMinCheck, 2, Math.max(192, 4 * (maxOrder + 12)));
  const byN = new Map(coeffs.map((c) => [c.n, c.value]));
  const residue = byN.get(-1) || C_ZERO;

  // Estimate |f| scale on the outer circle for scale-invariant principal-part detection
  let fMax = 0;
  for (let k = 0; k < 16; k++) {
    const th = (2 * Math.PI * k) / 16;
    const val = f(complex(z0.re + radius * Math.cos(th), z0.im + radius * Math.sin(th)));
    const mag = cAbs(val);
    if (Number.isFinite(mag) && mag > fMax) fMax = mag;
  }

  const negCoeffs = coeffs.filter((c) => c.n < 0).sort((a, b) => a.n - b.n); // most negative first
  const nonZeroNeg = negCoeffs.filter((c) => c.abs > (fMax > 0 ? 1e-10 * fMax / (radius ** c.n) : 1e-10));

  // Signature 1: principal part extends strictly deeper than -maxOrder
  let isEssential = nonZeroNeg.some((c) => c.n < -maxOrder);
  const candidateOrder = nonZeroNeg.length === 0 ? 0 : Math.min(maxOrder, -nonZeroNeg[0].n);

  // Signature 2: Maximum Modulus Principle check on g(z) = (z - z0)^m * f(z) as r -> 0+
  // For any removable singularity or pole of order <= m, max_{|z-z0|=r} |g(z)| is non-increasing.
  // For an essential singularity (e.g. e^(0.01/z)), |g(z)| blows up super-polynomially!
  if (!isEssential) {
    const sampleMaxG = (r) => {
      let mx = 0;
      for (let k = 0; k < 16; k++) {
        const th = (2 * Math.PI * k) / 16;
        const dz = complex(r * Math.cos(th), r * Math.sin(th));
        const z = cAdd(z0, dz);
        const fz = f(z);
        if (!isFiniteComplex(fz)) return Infinity;
        const gMag = cAbs(fz) * (candidateOrder > 0 ? r ** candidateOrder : 1);
        if (!Number.isFinite(gMag)) return Infinity;
        if (gMag > mx) mx = gMag;
      }
      return mx;
    };

    const m0 = sampleMaxG(radius);
    const minR = 1e-12 * Math.max(1, cAbs(z0));
    const polyGrowthCap = 10 ** (maxOrder + 1);
    for (let j = 1; j <= 7; j++) {
      const rj = radius * (10 ** -j);
      if (rj < minR) break;
      if (candidateOrder > 0 && rj ** candidateOrder < 1e-150) break;
      const mj = sampleMaxG(rj);
      if (!Number.isFinite(mj)) {
        isEssential = true;
        break;
      }
      if (mj > Math.max(20 * m0, 1e-5)) {
        const rNext = rj * 0.1;
        if (rNext >= minR && !(candidateOrder > 0 && rNext ** candidateOrder < 1e-150)) {
          const mNext = sampleMaxG(rNext);
          if (!Number.isFinite(mNext) || mNext > mj * polyGrowthCap) {
            isEssential = true;
            break;
          }
        } else {
          isEssential = true;
          break;
        }
      }
    }
  }

  if (isEssential) {
    return {
      z0,
      type: 'essential',
      typeHe: 'נקודה סינגולרית עיקרית (Essential)',
      order: Infinity,
      residue,
      limitValue: null,
      principalTerms: nonZeroNeg.slice(-5),
    };
  }

  if (nonZeroNeg.length === 0) {
    const a0 = byN.get(0) || C_ZERO;
    return {
      z0,
      type: 'removable',
      typeHe: 'נקודה סינגולרית סליקה (Removable)',
      order: 0,
      residue: C_ZERO,
      limitValue: a0,
      principalTerms: [],
    };
  }

  const order = -nonZeroNeg[0].n;
  return {
    z0,
    type: 'pole',
    typeHe: order === 1 ? 'קוטב פשוט (סדר 1)' : `קוטב מסדר ${order}`,
    order,
    residue,
    limitValue: null,
    principalTerms: nonZeroNeg,
  };
}

/**
 * Cluster nearly-equal complex roots to recover exact algebraic multiplicity.
 */
export function clusterComplexRoots(roots, tol = 1e-4) {
  const clusters = [];
  for (const r of roots) {
    let found = null;
    for (const cl of clusters) {
      if (cAbs(cSub(r, cl.center)) <= tol) {
        found = cl;
        break;
      }
    }
    if (found) {
      found.members.push(r);
      const m = found.members.length;
      const sumRe = found.members.reduce((acc, p) => acc + p.re, 0);
      const sumIm = found.members.reduce((acc, p) => acc + p.im, 0);
      found.center = complex(
        Math.abs(sumRe / m) < 1e-11 ? 0 : sumRe / m,
        Math.abs(sumIm / m) < 1e-11 ? 0 : sumIm / m
      );
      found.multiplicity = m;
    } else {
      const clean = complex(Math.abs(r.re) < 1e-11 ? 0 : r.re, Math.abs(r.im) < 1e-11 ? 0 : r.im);
      clusters.push({ center: clean, members: [r], multiplicity: 1 });
    }
  }
  return clusters.sort((a, b) => (Math.abs(a.center.re - b.center.re) > 1e-6 ? a.center.re - b.center.re : b.center.im - a.center.im));
}

/**
 * Analyze all singularities & residues of an arbitrary rational function f(z) = P(z)/Q(z).
 * Uses exact algebraic pole multiplicities, P(z0)/Q'(z0) for simple poles, and high-precision
 * safe-radius Cauchy contour integration for higher-order poles & cross-verification.
 */
export function analyzeRationalSingularities(numCoeffs, denCoeffs) {
  const num = polyTrim(numCoeffs);
  const den = polyTrim(denCoeffs);
  if (den.length === 1 && Math.abs(den[0]) < EPS) {
    throw new RangeError('המכנה Q(z) אינו יכול להיות פולינום האפס');
  }

  const isZeroNum = num.length === 1 && Math.abs(num[0]) <= EPS;
  const cleanRoot = (r) => complex(Math.abs(r.re) < 1e-11 ? 0 : r.re, Math.abs(r.im) < 1e-11 ? 0 : r.im);
  const poleClusters = polyRootsWithMultiplicity(den).map(({ root, multiplicity }) => ({
    center: cleanRoot(root),
    multiplicity,
  }));
  const zeroClusters = isZeroNum
    ? []
    : polyRootsWithMultiplicity(num).map(({ root, multiplicity }) => ({
        center: cleanRoot(root),
        multiplicity,
      }));
  const dDen = polyDeriv(den);

  // Cancellation-free factored denominator evaluation avoids O((|z0|/r)^m) Horner loss near high-order poles
  const denLead = complex(den[0], 0);
  const evalDenFactored = (z) => {
    let acc = denLead;
    for (const cl of poleClusters) {
      acc = cMul(acc, cPow(cSub(z, cl.center), cl.multiplicity));
    }
    return acc;
  };
  const fRaw = (z) => cDiv(polyEvalComplex(num, z), evalDenFactored(z));

  const singularities = poleClusters.map((cl, idx) => {
    const z0 = cl.center;
    if (isZeroNum) {
      return {
        z0,
        type: 'removable',
        typeHe: 'נקודה סינגולרית סליקה (Removable)',
        order: 0,
        residue: C_ZERO,
        limitValue: C_ZERO,
        methodHe: 'המונה הוא פולינום האפס f(z) ≡ 0 ⇒ קיים גבול סופי 0 והשארית 0',
        cauchyCheck: C_ZERO,
        checkError: 0,
      };
    }

    const mDen = cl.multiplicity;
    const matchTol = 1e-7 * Math.max(1, cAbs(z0));
    const matchingZero = zeroClusters.find((zc) => cAbs(cSub(zc.center, z0)) < matchTol);
    const mNum = matchingZero ? matchingZero.multiplicity : 0;
    const netOrder = mDen - mNum;

    // Choose safe radius strictly smaller than half the distance to any other singularity
    let minOtherDist = Infinity;
    for (let j = 0; j < poleClusters.length; j++) {
      if (j === idx) continue;
      minOtherDist = Math.min(minOtherDist, cAbs(cSub(poleClusters[j].center, z0)));
    }
    const safeR = Number.isFinite(minOtherDist) ? Math.min(0.35, 0.35 * minOtherDist) : 0.35;

    if (netOrder <= 0) {
      // Removable singularity! Compute limit using Cauchy a_0
      const coeffs = computeLaurentCoeffsCircle(fRaw, z0, safeR, 0, 0, 128);
      return {
        z0,
        type: 'removable',
        typeHe: 'נקודה סינגולרית סליקה (Removable)',
        order: 0,
        residue: C_ZERO,
        limitValue: coeffs[0].value,
        methodHe: 'המונה מתאפס בסדר גדול או שווה למכנה ⇒ קיים גבול סופי והשארית 0',
        cauchyCheck: C_ZERO,
        checkError: 0,
      };
    }

    const cauchyRes = computeResidueCauchy(fRaw, z0, { radius: safeR, panels: 160 });
    let residue = cauchyRes;
    let methodHe = '';

    if (netOrder === 1 && mNum === 0) {
      const pVal = polyEvalComplex(num, z0);
      const qPrimeVal = polyEvalComplex(dDen, z0);
      if (cAbs(qPrimeVal) > 1e-12) {
        residue = cDiv(pVal, qPrimeVal);
        methodHe = 'קוטב פשוט: Res(f, z₀) = P(z₀) / Q′(z₀)';
      }
    } else if (netOrder === 1) {
      methodHe = 'קוטב פשוט לאחר צמצום גורם משותף: Res(f, z₀) = lim_{z→z₀} (z−z₀)·f(z)';
    } else {
      methodHe = `קוטב מסדר ${netOrder}: Res = [1/(${netOrder - 1})!] · d^(${netOrder - 1})/dz^(${netOrder - 1}) [(z−z₀)^${netOrder}·f(z)]`;
    }

    // Clean numerical near-zeros
    residue = complex(Math.abs(residue.re) < 1e-12 ? 0 : residue.re, Math.abs(residue.im) < 1e-12 ? 0 : residue.im);

    return {
      z0,
      type: 'pole',
      typeHe: netOrder === 1 ? 'קוטב פשוט (סדר 1)' : `קוטב מסדר ${netOrder}`,
      order: netOrder,
      residue,
      limitValue: null,
      methodHe,
      cauchyCheck: cauchyRes,
      checkError: cAbs(cSub(residue, cauchyRes)),
    };
  });

  // Analytically extend f across removable singularities so evaluations at removable points never divide 0/0
  const removables = singularities.filter((s) => s.type === 'removable');
  const f = removables.length === 0
    ? fRaw
    : (z) => {
        for (const rem of removables) {
          if (cAbs(cSub(z, rem.z0)) < 1e-10 * Math.max(1, cAbs(rem.z0))) {
            return rem.limitValue;
          }
        }
        return fRaw(z);
      };

  const sumResidues = singularities.reduce((acc, s) => cAdd(acc, s.residue), C_ZERO);

  return {
    formula: `(${polyFormat(num, 'z', 4)}) / (${polyFormat(den, 'z', 4)})`,
    num,
    den,
    f,
    singularities,
    sumResidues,
  };
}

/**
 * Exact residue of f(z) = e^(a*z) / (z - z0)^m at z = z0:
 * Res = a^(m-1) * e^(a*z0) / (m-1)!
 */
export function exactExpPoleResidue(a, z0, m) {
  if (!Number.isInteger(m) || m < 1) throw new RangeError('Pole order m must be an integer >= 1');
  const aC = typeof a === 'number' ? complex(a, 0) : a;
  const z0C = typeof z0 === 'number' ? complex(z0, 0) : z0;
  const term = cMul(cPow(aC, m - 1), cExp(cMul(aC, z0C)));
  return cScale(term, 1 / factorial(m - 1));
}

export const RESIDUE_PRESETS = [
  {
    id: 'exp-over-z3',
    nameHe: 'e^z / z³ (קוטב מסדר 3)',
    shortName: 'e^z / z³',
    formula: 'f(z) = e^z / z³',
    descriptionHe: 'דוגמת ייחוס קלאסית: קוטב מסדר 3 בראשית עם שארית מדויקת Res = 1/2! = 0.5.',
    defaultParams: { a: 1, z0Re: 0, z0Im: 0, m: 3 },
  },
  {
    id: 'exp-pole-m',
    nameHe: 'e^(az) / (z − z₀)^m (פרמטרי)',
    shortName: 'e^(az)/(z−z₀)^m',
    formula: 'f(z) = e^(a·z) / (z − z₀)^m',
    descriptionHe: 'משפחת קטבים מסדר m = 1..5 עם נוסחה סגורה Res = a^(m−1)·e^(a·z₀) / (m−1)!',
    defaultParams: { a: 2, z0Re: 1, z0Im: 0, m: 3 },
  },
  {
    id: 'simple-rational',
    nameHe: '(2z + 1) / [(z − 1)(z + 2)]',
    shortName: 'קטבים פשוטים',
    formula: 'f(z) = (2z + 1) / (z² + z − 2)',
    descriptionHe: 'שני קטבים פשוטים ממשיים ב-z = 1 (Res = 1) וב-z = −2 (Res = 1).',
    defaultParams: {},
  },
  {
    id: 'double-pole-rational',
    nameHe: '(z² + 1) / [(z − 1)²(z + 1)]',
    shortName: 'קוטב כפול + פשוט',
    formula: 'f(z) = (z² + 1) / [(z − 1)²(z + 1)]',
    descriptionHe: 'קוטב מסדר 2 ב-z = 1 (Res = 1/2) וקוטב פשוט ב-z = −1 (Res = 1/2).',
    defaultParams: {},
  },
  {
    id: 'trig-removable',
    nameHe: 'sin(z) / z (סליקה)',
    shortName: 'sin(z)/z',
    formula: 'f(z) = sin(z) / z',
    descriptionHe: 'נקודה סינגולרית סליקה ב-z = 0: הגבול שווה 1 והשארית היא 0.',
    defaultParams: {},
  },
  {
    id: 'essential-exp',
    nameHe: 'e^(1/z) (סינגולריות עיקרית)',
    shortName: 'e^(1/z)',
    formula: 'f(z) = e^(1/z)',
    descriptionHe: 'סינגולריות עיקרית ב-z = 0 (אינסוף חזקות שליליות בטור לורן): a_{-1} = Res = 1.',
    defaultParams: {},
  },
  {
    id: 'essential-z2-exp',
    nameHe: 'z² · e^(1/z) (עיקרית)',
    shortName: 'z²·e^(1/z)',
    formula: 'f(z) = z² · e^(1/z)',
    descriptionHe: 'סינגולריות עיקרית ב-z = 0: מהטור z²(1 + 1/z + 1/(2!z²) + 1/(3!z³) + …) מתקבל Res = 1/6.',
    defaultParams: {},
  },
  {
    id: 'conj-poles',
    nameHe: '1 / (z² + a²) (קטבים צמודים)',
    shortName: '1/(z²+a²)',
    formula: 'f(z) = 1 / (z² + a²)',
    descriptionHe: 'שני קטבים פשוטים מדומים ב-z = ±ia עם שאריות ∓i / (2a).',
    defaultParams: { a: 2 },
  },
  {
    id: 'custom-rational',
    nameHe: 'פונקציה רציונלית מותאמת P(z)/Q(z)',
    shortName: 'P(z)/Q(z) מותאם',
    formula: 'f(z) = P(z) / Q(z)',
    descriptionHe: 'הזן מקדמי פולינום P(z) ו-Q(z) לחישוב אוטומטי של כל הקטבים, הסדרים והשאריות.',
    defaultParams: { num: [1, 0, 1], den: [1, -1, -1, 1] },
  },
];

/**
 * Analyze any preset or custom rational function for singularities and residues.
 */
export function analyzeResiduePreset(presetId, params = {}) {
  const preset = RESIDUE_PRESETS.find((p) => p.id === presetId);
  if (!preset) throw new Error(`תבנית שארית לא מוכרת: ${presetId}`);
  const p = { ...preset.defaultParams, ...params };

  if (presetId === 'simple-rational') {
    const res = analyzeRationalSingularities([2, 1], [1, 1, -2]);
    return { presetId, nameHe: preset.nameHe, ...res };
  }
  if (presetId === 'double-pole-rational') {
    // (z-1)^2 (z+1) = (z^2 - 2z + 1)(z + 1) = z^3 - z^2 - z + 1
    const res = analyzeRationalSingularities([1, 0, 1], [1, -1, -1, 1]);
    return { presetId, nameHe: preset.nameHe, ...res };
  }
  if (presetId === 'conj-poles') {
    const a = Math.max(0.2, Math.abs(Number(p.a ?? 2)));
    const res = analyzeRationalSingularities([1], [1, 0, a * a]);
    return {
      presetId,
      nameHe: `1 / (z² + ${fmt(a * a)})`,
      ...res,
      formula: `1 / (z² + ${fmt(a * a)})`,
    };
  }
  if (presetId === 'custom-rational') {
    const num = parsePolyInput(p.num ?? [1, 0, 1]);
    const den = parsePolyInput(p.den ?? [1, -1, -1, 1]);
    const res = analyzeRationalSingularities(num, den);
    return { presetId, nameHe: preset.nameHe, ...res };
  }

  if (presetId === 'exp-over-z3' || presetId === 'exp-pole-m') {
    const a = presetId === 'exp-over-z3' ? 1 : Number(p.a ?? 2);
    const z0 = presetId === 'exp-over-z3' ? C_ZERO : complex(Number(p.z0Re ?? 1), Number(p.z0Im ?? 0));
    const m = presetId === 'exp-over-z3' ? 3 : Math.max(1, Math.min(6, Math.round(Number(p.m ?? 3))));
    const f = (z) => cDiv(cExp(cScale(z, a)), cPow(cSub(z, z0), m));
    const exactRes = exactExpPoleResidue(a, z0, m);
    const cauchyRes = computeResidueCauchy(f, z0, { radius: 0.4, panels: 160 });
    const z0Str = cAbs(z0) < 1e-12 ? 'z' : `(z − (${formatComplexI(z0, 3)}))`;
    const aStr = approxEqual(a, 1, 1e-12, 1e-12) ? '' : `${fmt(a, 3)}·`;
    const formula = `e^(${aStr}z) / ${z0Str}${m > 1 ? `^${m}` : ''}`;

    return {
      presetId,
      nameHe: preset.nameHe,
      formula,
      f,
      singularities: [
        {
          z0,
          type: 'pole',
          typeHe: m === 1 ? 'קוטב פשוט (סדר 1)' : `קוטב מסדר ${m}`,
          order: m,
          residue: exactRes,
          limitValue: null,
          methodHe: `Res = a^(${m - 1})·e^(a·z₀) / (${m - 1})! = ${fmt(a ** (m - 1), 4)}·e^(${formatComplexI(cScale(z0, a), 3)}) / ${factorial(m - 1)}`,
          cauchyCheck: cauchyRes,
          checkError: cAbs(cSub(exactRes, cauchyRes)),
        },
      ],
      sumResidues: exactRes,
    };
  }

  if (presetId === 'trig-removable') {
    const f = (z) => cDiv(cSin(z), z);
    const cauchyRes = computeResidueCauchy(f, C_ZERO, { radius: 0.4, panels: 128 });
    return {
      presetId,
      nameHe: preset.nameHe,
      formula: 'sin(z) / z',
      f,
      singularities: [
        {
          z0: C_ZERO,
          type: 'removable',
          typeHe: 'נקודה סינגולרית סליקה (Removable)',
          order: 0,
          residue: C_ZERO,
          limitValue: C_ONE,
          methodHe: 'sin(z)/z = 1 − z²/3! + z⁴/5! − … (אין חזקות שליליות, הגבול 1)',
          cauchyCheck: cauchyRes,
          checkError: cAbs(cauchyRes),
        },
      ],
      sumResidues: C_ZERO,
    };
  }

  if (presetId === 'essential-exp' || presetId === 'essential-z2-exp') {
    const k = presetId === 'essential-exp' ? 0 : 2;
    const f = (z) => (k === 0 ? cExp(cInv(z)) : cMul(cPow(z, k), cExp(cInv(z))));
    const exactRes = complex(1 / factorial(k + 1), 0);
    const cauchyRes = computeResidueCauchy(f, C_ZERO, { radius: 0.8, panels: 192 });
    return {
      presetId,
      nameHe: preset.nameHe,
      formula: preset.formula.replace(/^f\(z\)\s*=\s*/, ''),
      f,
      singularities: [
        {
          z0: C_ZERO,
          type: 'essential',
          typeHe: 'נקודה סינגולרית עיקרית (Essential)',
          order: Infinity,
          residue: exactRes,
          limitValue: null,
          methodHe:
            k === 0
              ? 'e^(1/z) = Σ 1/(n!·z^n) ⇒ מקדם 1/z הוא 1/1! = 1'
              : 'z²·e^(1/z) = z² + z + 1/2! + 1/(3!·z) + … ⇒ מקדם 1/z הוא 1/3! = 1/6',
          cauchyCheck: cauchyRes,
          checkError: cAbs(cSub(exactRes, cauchyRes)),
        },
      ],
      sumResidues: exactRes,
    };
  }

  throw new Error(`תבנית שארית לא נתמכת: ${presetId}`);
}

// ============================================================================
// 3. CONTOUR INTEGRALS & CAUCHY RESIDUE THEOREM
// ============================================================================

export const CONTOUR_PRESETS = [
  {
    id: 'cauchy-exp',
    nameHe: 'נוסחת האינטגרל של קושי: e^z / (z − 1)',
    shortName: 'e^z/(z−1)',
    formula: 'f(z) = e^z / (z − 1)',
    descriptionHe: 'במעגל |z| = 2 המקיף את z = 1 מתקבל ∮ f(z) dz = 2πi·e.',
    defaultContour: { type: 'circle', cx: 0, cy: 0, r: 2.0, orientation: 1 },
    defaultParams: {},
  },
  {
    id: 'two-poles-split',
    nameHe: 'שני קטבים: 1 / [(z − 1)(z − 3)]',
    shortName: '1/[(z−1)(z−3)]',
    formula: 'f(z) = 1 / [(z − 1)(z − 3)]',
    descriptionHe: 'שנה את רדיוס המעגל R: עבור R<1 האינטגרל 0; עבור 1<R<3 מתקבל −πi; עבור R>3 שני הקטבים בפנים והסכום שוב 0!',
    defaultContour: { type: 'circle', cx: 0, cy: 0, r: 2.0, orientation: 1 },
    defaultParams: {},
  },
  {
    id: 'improper-real',
    nameHe: 'אינטגרל ממשי לא-אמיתי: 1 / (z² + a²)',
    shortName: '∫ dx/(x²+a²)',
    formula: 'f(z) = 1 / (z² + a²)',
    descriptionHe: 'חצי מעגל עליון (R > a) מקיף את הקוטב z = ia בלבד ונותן ∫_{-∞}^{∞} dx/(x²+a²) = π/a.',
    defaultContour: { type: 'semicircle', cx: 0, cy: 0, r: 4.0, orientation: 1 },
    defaultParams: { a: 2.0 },
  },
  {
    id: 'jordan-fourier',
    nameHe: 'למת ז׳ורדן (פורייה): e^(iωz) / (z² + a²)',
    shortName: 'e^(iωz)/(z²+a²)',
    formula: 'f(z) = e^(iωz) / (z² + a²)',
    descriptionHe: 'חצי מעגל עליון נותן ∫_{-∞}^{∞} cos(ωx)/(x²+a²) dx = (π/a)·e^(−ωa) עבור ω, a > 0.',
    defaultContour: { type: 'semicircle', cx: 0, cy: 0, r: 4.0, orientation: 1 },
    defaultParams: { a: 1.5, omega: 1.0 },
  },
  {
    id: 'trig-unit-circle',
    nameHe: 'אינטגרל טריגונומטרי על |z|=1: 1 / (a + b·cos θ)',
    shortName: '∫ dθ/(a+b cos θ)',
    formula: 'f(z) = −2i / (b·z² + 2a·z + b)   [z = e^(iθ)]',
    descriptionHe: 'הצבת cos θ = (z + z⁻¹)/2 ו-dθ = dz/(iz) הופכת את האינטגרל למסלול על |z| = 1 עם ערך מדויק 2π/√(a²−b²).',
    defaultContour: { type: 'circle', cx: 0, cy: 0, r: 1.0, orientation: 1 },
    defaultParams: { a: 5, b: 3 },
  },
  {
    id: 'double-pole-contour',
    nameHe: 'קוטב מסדר 3: e^z / z³',
    shortName: 'e^z / z³',
    formula: 'f(z) = e^z / z³',
    descriptionHe: 'בכל מסלול סגור נגד כיוון השעון המקיף את הראשית מתקבל ∮ e^z/z³ dz = 2πi·(1/2) = πi.',
    defaultContour: { type: 'circle', cx: 0, cy: 0, r: 1.5, orientation: 1 },
    defaultParams: {},
  },
  {
    id: 'custom-rational',
    nameHe: 'פונקציה רציונלית מותאמת P(z)/Q(z)',
    shortName: 'P(z)/Q(z) מותאם',
    formula: 'f(z) = P(z) / Q(z)',
    descriptionHe: 'בחירת פולינומי מונה ומכנה חופשיים עם אימות משפט השארית על כל מסלול סגור.',
    defaultContour: { type: 'circle', cx: 0, cy: 0, r: 2.2, orientation: 1 },
    defaultParams: { num: [1, 2], den: [1, 0, 1] },
  },
];

/**
 * Exact analytic real trigonometric integral:
 * ∫_0^{2π} dθ / (a + b cos θ) = 2π / √(a² − b²)  for a > |b| >= 0.
 */
export function realTrigIntegralRef(a, b) {
  if (!(a > Math.abs(b))) {
    throw new RangeError('realTrigIntegralRef requires a > |b|');
  }
  return (2 * Math.PI) / Math.sqrt(a * a - b * b);
}

/**
 * Exact analytic real Fourier-Lorentzian integral via Jordan's Lemma:
 * ∫_{-∞}^{∞} cos(ωx) / (x² + a²) dx = (π / a) · e^(−ωa)  for a > 0, ω >= 0.
 */
export function realJordanIntegralRef(a, omega) {
  if (!(a > 0) || omega < 0) {
    throw new RangeError('realJordanIntegralRef requires a > 0 and omega >= 0');
  }
  return (Math.PI / a) * Math.exp(-omega * a);
}

/**
 * Build a closed contour object supporting sampling, integration, distance check,
 * and exact point-in-contour / winding-number classification.
 */
export function buildContour({
  type = 'circle',
  cx = 0,
  cy = 0,
  r = 2.0,
  rx = 2.5,
  ry = 1.5,
  x1 = -2,
  x2 = 2,
  y1 = -1.5,
  y2 = 1.5,
  orientation = 1,
} = {}) {
  const orient = orientation >= 0 ? 1 : -1;

  if (type === 'circle') {
    const radius = Math.max(0.1, Number(r));
    const center = complex(Number(cx), Number(cy));
    return {
      type: 'circle',
      scale: radius,
      label: `|z − (${formatComplexI(center, 3)})| = ${fmt(radius, 3)}`,
      orientation: orient,
      sample(n = 160) {
        return linspace(0, 2 * Math.PI, n).map((t) => {
          const ang = orient * t;
          return complex(center.re + radius * Math.cos(ang), center.im + radius * Math.sin(ang));
        });
      },
      integrate(f, panels = 160) {
        const gamma = (t) => complex(center.re + radius * Math.cos(orient * t), center.im + radius * Math.sin(orient * t));
        const dgamma = (t) => complex(-orient * radius * Math.sin(orient * t), orient * radius * Math.cos(orient * t));
        return contourIntegral(f, gamma, dgamma, 0, 2 * Math.PI, { panels, closed: true });
      },
      distanceToPoint(z) {
        return Math.abs(cAbs(cSub(z, center)) - radius);
      },
      windingNumber(z) {
        const dist = cAbs(cSub(z, center));
        if (Math.abs(dist - radius) < 1e-6) return null; // on boundary
        return dist < radius ? orient : 0;
      },
      cumulativeIntegral(f, steps = 96) {
        const dt = (2 * Math.PI) / steps;
        const ts = [0];
        const reVals = [0];
        const imVals = [0];
        let acc = C_ZERO;
        const gamma = (t) => complex(center.re + radius * Math.cos(orient * t), center.im + radius * Math.sin(orient * t));
        const dgamma = (t) => complex(-orient * radius * Math.sin(orient * t), orient * radius * Math.cos(orient * t));
        for (let i = 0; i < steps; i++) {
          const seg = contourIntegral(f, gamma, dgamma, i * dt, (i + 1) * dt, { panels: 4, closed: false });
          acc = cAdd(acc, seg);
          ts.push((i + 1) / steps);
          reVals.push(acc.re);
          imVals.push(acc.im);
        }
        return { t: ts, re: reVals, im: imVals, total: acc };
      },
    };
  }

  if (type === 'ellipse') {
    const a = Math.max(0.15, Number(rx));
    const b = Math.max(0.15, Number(ry));
    const center = complex(Number(cx), Number(cy));
    return {
      type: 'ellipse',
      scale: Math.min(a, b),
      label: `אליפסה במרכז (${formatComplexI(center, 3)}), a=${fmt(a, 3)}, b=${fmt(b, 3)}`,
      orientation: orient,
      sample(n = 160) {
        return linspace(0, 2 * Math.PI, n).map((t) => {
          const ang = orient * t;
          return complex(center.re + a * Math.cos(ang), center.im + b * Math.sin(ang));
        });
      },
      integrate(f, panels = 160) {
        const gamma = (t) => complex(center.re + a * Math.cos(orient * t), center.im + b * Math.sin(orient * t));
        const dgamma = (t) => complex(-orient * a * Math.sin(orient * t), orient * b * Math.cos(orient * t));
        return contourIntegral(f, gamma, dgamma, 0, 2 * Math.PI, { panels, closed: true });
      },
      distanceToPoint(z) {
        const dx = (z.re - center.re) / a;
        const dy = (z.im - center.im) / b;
        return Math.abs(Math.hypot(dx, dy) - 1) * Math.min(a, b);
      },
      windingNumber(z) {
        const val = ((z.re - center.re) / a) ** 2 + ((z.im - center.im) / b) ** 2;
        if (Math.abs(val - 1) < 1e-6) return null;
        return val < 1 ? orient : 0;
      },
      cumulativeIntegral(f, steps = 96) {
        const dt = (2 * Math.PI) / steps;
        const ts = [0];
        const reVals = [0];
        const imVals = [0];
        let acc = C_ZERO;
        const gamma = (t) => complex(center.re + a * Math.cos(orient * t), center.im + b * Math.sin(orient * t));
        const dgamma = (t) => complex(-orient * a * Math.sin(orient * t), orient * b * Math.cos(orient * t));
        for (let i = 0; i < steps; i++) {
          const seg = contourIntegral(f, gamma, dgamma, i * dt, (i + 1) * dt, { panels: 4, closed: false });
          acc = cAdd(acc, seg);
          ts.push((i + 1) / steps);
          reVals.push(acc.re);
          imVals.push(acc.im);
        }
        return { t: ts, re: reVals, im: imVals, total: acc };
      },
    };
  }

  if (type === 'rectangle') {
    const xmin = Math.min(Number(x1), Number(x2));
    const xmax = Math.max(Number(x1), Number(x2));
    const ymin = Math.min(Number(y1), Number(y2));
    const ymax = Math.max(Number(y1), Number(y2));
    if (xmax - xmin < 1e-3 || ymax - ymin < 1e-3) {
      throw new RangeError('ממדי המלבן חייבים להיות חיוביים');
    }
    const cornersCCW = [
      complex(xmin, ymin),
      complex(xmax, ymin),
      complex(xmax, ymax),
      complex(xmin, ymax),
    ];
    const verts = orient === 1 ? cornersCCW : [cornersCCW[0], cornersCCW[3], cornersCCW[2], cornersCCW[1]];
    const segments = [0, 1, 2, 3].map((i) => {
      const p0 = verts[i];
      const p1 = verts[(i + 1) % 4];
      const diff = cSub(p1, p0);
      return {
        gamma: (u) => cAdd(p0, cScale(diff, u)),
        dgamma: () => diff,
      };
    });

    return {
      type: 'rectangle',
      scale: Math.min(xmax - xmin, ymax - ymin),
      label: `[${fmt(xmin, 3)}, ${fmt(xmax, 3)}] × [${fmt(ymin, 3)}, ${fmt(ymax, 3)}]`,
      orientation: orient,
      sample(n = 160) {
        const per = Math.max(10, Math.floor(n / 4));
        const pts = [];
        for (const seg of segments) {
          for (let i = 0; i < per; i++) pts.push(seg.gamma(i / per));
        }
        pts.push(verts[0]);
        return pts;
      },
      integrate(f, panels = 128) {
        const perEdge = Math.max(16, Math.ceil(panels / 4));
        let total = C_ZERO;
        for (const seg of segments) {
          total = cAdd(total, contourIntegral(f, seg.gamma, seg.dgamma, 0, 1, { panels: perEdge, closed: false }));
        }
        return total;
      },
      distanceToPoint(z) {
        const insideX = z.re >= xmin && z.re <= xmax;
        const insideY = z.im >= ymin && z.im <= ymax;
        if (insideX && insideY) {
          return Math.min(z.re - xmin, xmax - z.re, z.im - ymin, ymax - z.im);
        }
        const dx = z.re < xmin ? xmin - z.re : z.re > xmax ? z.re - xmax : 0;
        const dy = z.im < ymin ? ymin - z.im : z.im > ymax ? z.im - ymax : 0;
        return Math.hypot(dx, dy);
      },
      windingNumber(z) {
        if (this.distanceToPoint(z) < 1e-6) return null;
        return z.re > xmin && z.re < xmax && z.im > ymin && z.im < ymax ? orient : 0;
      },
      cumulativeIntegral(f, steps = 96) {
        const perEdge = Math.max(8, Math.floor(steps / 4));
        const ts = [0];
        const reVals = [0];
        const imVals = [0];
        let acc = C_ZERO;
        let done = 0;
        const totalSteps = perEdge * 4;
        for (const seg of segments) {
          for (let i = 0; i < perEdge; i++) {
            const part = contourIntegral(f, seg.gamma, seg.dgamma, i / perEdge, (i + 1) / perEdge, { panels: 4, closed: false });
            acc = cAdd(acc, part);
            done++;
            ts.push(done / totalSteps);
            reVals.push(acc.re);
            imVals.push(acc.im);
          }
        }
        return { t: ts, re: reVals, im: imVals, total: acc };
      },
    };
  }

  if (type === 'semicircle') {
    const radius = Math.max(0.2, Number(r));
    const centerX = Number(cx);
    // Upper half-plane semicircle: line [centerX - R, centerX + R] on real axis + upper arc R e^(i t), t in [0, pi]
    const segLine = orient === 1
      ? {
          gamma: (u) => complex(centerX - radius + 2 * radius * u, 0),
          dgamma: () => complex(2 * radius, 0),
        }
      : {
          gamma: (u) => complex(centerX + radius - 2 * radius * u, 0),
          dgamma: () => complex(-2 * radius, 0),
        };
    const segArc = orient === 1
      ? {
          gamma: (u) => complex(centerX + radius * Math.cos(Math.PI * u), radius * Math.sin(Math.PI * u)),
          dgamma: (u) => complex(-Math.PI * radius * Math.sin(Math.PI * u), Math.PI * radius * Math.cos(Math.PI * u)),
        }
      : {
          gamma: (u) => complex(centerX + radius * Math.cos(Math.PI * (1 - u)), radius * Math.sin(Math.PI * (1 - u))),
          dgamma: (u) => complex(Math.PI * radius * Math.sin(Math.PI * (1 - u)), -Math.PI * radius * Math.cos(Math.PI * (1 - u))),
        };
    const parts = orient === 1 ? [segLine, segArc] : [segArc, segLine];

    return {
      type: 'semicircle',
      scale: radius,
      label: `חצי מעגל עליון R = ${fmt(radius, 3)} (מרכז ${fmt(centerX, 3)})`,
      orientation: orient,
      sample(n = 160) {
        const half = Math.max(20, Math.floor(n / 2));
        const pts = [];
        for (const seg of parts) {
          for (let i = 0; i < half; i++) pts.push(seg.gamma(i / half));
        }
        pts.push(parts[0].gamma(0));
        return pts;
      },
      integrate(f, panels = 128) {
        const per = Math.max(32, Math.ceil(panels / 2));
        return cAdd(
          contourIntegral(f, parts[0].gamma, parts[0].dgamma, 0, 1, { panels: per, closed: false }),
          contourIntegral(f, parts[1].gamma, parts[1].dgamma, 0, 1, { panels: per, closed: false })
        );
      },
      distanceToPoint(z) {
        const distCenter = Math.hypot(z.re - centerX, z.im);
        const distLine = z.re >= centerX - radius && z.re <= centerX + radius
          ? Math.abs(z.im)
          : Math.min(Math.hypot(z.re - (centerX - radius), z.im), Math.hypot(z.re - (centerX + radius), z.im));
        const distArc = z.im >= 0
          ? Math.abs(distCenter - radius)
          : Math.min(Math.hypot(z.re - (centerX - radius), z.im), Math.hypot(z.re - (centerX + radius), z.im));
        return Math.min(distLine, distArc);
      },
      windingNumber(z) {
        if (this.distanceToPoint(z) < 1e-6) return null;
        const distCenter = Math.hypot(z.re - centerX, z.im);
        return z.im > 0 && distCenter < radius ? orient : 0;
      },
      cumulativeIntegral(f, steps = 96) {
        const per = Math.max(16, Math.floor(steps / 2));
        const ts = [0];
        const reVals = [0];
        const imVals = [0];
        let acc = C_ZERO;
        let done = 0;
        const totalSteps = per * 2;
        for (const seg of parts) {
          for (let i = 0; i < per; i++) {
            const part = contourIntegral(f, seg.gamma, seg.dgamma, i / per, (i + 1) / per, { panels: 6, closed: false });
            acc = cAdd(acc, part);
            done++;
            ts.push(done / totalSteps);
            reVals.push(acc.re);
            imVals.push(acc.im);
          }
        }
        return { t: ts, re: reVals, im: imVals, total: acc };
      },
    };
  }

  throw new Error(`סוג מסלול לא מוכר: ${type}`);
}

/**
 * Resolve function + known singularities for a contour preset.
 */
function buildContourFunctionSpec(presetId, params = {}) {
  const preset = CONTOUR_PRESETS.find((p) => p.id === presetId);
  if (!preset) throw new Error(`תבנית מסלול לא מוכרת: ${presetId}`);
  const p = { ...preset.defaultParams, ...params };

  if (presetId === 'cauchy-exp') {
    const f = (z) => cDiv(cExp(z), cSub(z, C_ONE));
    return {
      formula: 'e^z / (z − 1)',
      f,
      singularities: [
        { z0: C_ONE, type: 'pole', typeHe: 'קוטב פשוט', order: 1, residue: complex(Math.E, 0) },
      ],
      realIntegralRef: null,
    };
  }

  if (presetId === 'two-poles-split') {
    const res = analyzeRationalSingularities([1], [1, -4, 3]);
    return {
      formula: '1 / [(z − 1)(z − 3)]',
      f: res.f,
      singularities: res.singularities,
      realIntegralRef: null,
    };
  }

  if (presetId === 'improper-real') {
    const a = Math.max(0.25, Math.abs(Number(p.a ?? 2.0)));
    const res = analyzeRationalSingularities([1], [1, 0, a * a]);
    return {
      formula: `1 / (z² + ${fmt(a * a)})`,
      f: res.f,
      singularities: res.singularities,
      realIntegralRef: {
        labelHe: `∫_{-∞}^{∞} dx / (x² + ${fmt(a)}²) = π / ${fmt(a)}`,
        exactValue: Math.PI / a,
      },
    };
  }

  if (presetId === 'jordan-fourier') {
    const a = Math.max(0.25, Math.abs(Number(p.a ?? 1.5)));
    const omega = Math.max(0, Number(p.omega ?? 1.0));
    const f = (z) => cDiv(cExp(cMul(complex(0, omega), z)), cAdd(cMul(z, z), complex(a * a, 0)));
    const resUpper = cDiv(complex(Math.exp(-omega * a), 0), complex(0, 2 * a)); // e^(-wa) / (2ia) = -i*e^(-wa)/(2a)
    const resLower = cDiv(complex(Math.exp(omega * a), 0), complex(0, -2 * a));
    return {
      formula: `e^(i·${fmt(omega)}·z) / (z² + ${fmt(a * a)})`,
      f,
      singularities: [
        { z0: complex(0, a), type: 'pole', typeHe: 'קוטב פשוט', order: 1, residue: resUpper },
        { z0: complex(0, -a), type: 'pole', typeHe: 'קוטב פשוט', order: 1, residue: resLower },
      ],
      realIntegralRef: {
        labelHe: `∫_{-∞}^{∞} cos(${fmt(omega)}x)/(x² + ${fmt(a)}²) dx = (π/${fmt(a)})·e^(−${fmt(omega * a)})`,
        exactValue: realJordanIntegralRef(a, omega),
      },
    };
  }

  if (presetId === 'trig-unit-circle') {
    const aRaw = Math.abs(Number(p.a ?? 5));
    const a = Number.isFinite(aRaw) && aRaw > 1e-6 ? aRaw : 5;
    const bRaw = Number(p.b ?? 3);
    const b = Math.abs(bRaw) >= a - 1e-6 ? Math.sign(bRaw || 1) * (a * 0.999) : bRaw;
    if (Math.abs(b) < 1e-9) {
      // Degenerate b = 0: f(z) = 1/(i*a*z)
      const f = (z) => cDiv(complex(0, -1 / a), z);
      return {
        formula: `−i / (${fmt(a)}·z)`,
        f,
        singularities: [
          { z0: C_ZERO, type: 'pole', typeHe: 'קוטב פשוט', order: 1, residue: complex(0, -1 / a) },
        ],
        realIntegralRef: {
          labelHe: `∫_0^{2π} dθ / ${fmt(a)} = 2π / ${fmt(a)}`,
          exactValue: (2 * Math.PI) / a,
        },
      };
    }
    // ∫_0^{2π} dθ/(a + b cos θ) = ∮_{|z|=1} [dz/(iz)] / [a + b(z + 1/z)/2] = ∮ (-2i) / (b z^2 + 2 a z + b) dz
    const f = (z) => cDiv(complex(0, -2), cAdd(cAdd(cScale(cMul(z, z), b), cScale(z, 2 * a)), complex(b, 0)));
    const disc = Math.sqrt(a * a - b * b);
    const z1 = complex((-a + disc) / b, 0); // inside |z|=1
    const z2 = complex((-a - disc) / b, 0); // outside |z|=1
    // Res = -2i / (2 b z_k + 2 a) = -i / (b z_k + a)
    const r1 = complex(0, -1 / disc);
    const r2 = complex(0, 1 / disc);
    return {
      formula: `−2i / (${fmt(b)}z² + ${fmt(2 * a)}z + ${fmt(b)})`,
      f,
      singularities: [
        { z0: z1, type: 'pole', typeHe: 'קוטב פשוט', order: 1, residue: r1 },
        { z0: z2, type: 'pole', typeHe: 'קוטב פשוט', order: 1, residue: r2 },
      ],
      realIntegralRef: {
        labelHe: `∫_0^{2π} dθ / (${fmt(a)} + ${fmt(b)}·cos θ) = 2π / √(${fmt(a)}² − ${fmt(b)}²)`,
        exactValue: realTrigIntegralRef(a, b),
      },
    };
  }

  if (presetId === 'double-pole-contour') {
    const res = analyzeResiduePreset('exp-over-z3');
    return {
      formula: res.formula,
      f: res.f,
      singularities: res.singularities,
      realIntegralRef: null,
    };
  }

  if (presetId === 'custom-rational') {
    const num = parsePolyInput(p.num ?? [1, 2]);
    const den = parsePolyInput(p.den ?? [1, 0, 1]);
    const res = analyzeRationalSingularities(num, den);
    return {
      formula: res.formula,
      f: res.f,
      singularities: res.singularities,
      realIntegralRef: null,
    };
  }

  throw new Error(`תבנית מסלול לא נתמכת: ${presetId}`);
}

/**
 * Evaluate a complex contour integral numerically AND via Cauchy's Residue Theorem,
 * classifying every singularity relative to the contour and measuring agreement.
 */
export function evaluateContourIntegral({ presetId = 'cauchy-exp', params = {}, contour: contourSpec = {}, panels = 192 } = {}) {
  const fnSpec = buildContourFunctionSpec(presetId, params);
  const preset = CONTOUR_PRESETS.find((p) => p.id === presetId);
  const contour = buildContour({ ...(preset?.defaultContour || {}), ...contourSpec });

  const insidePoles = [];
  const outsidePoles = [];
  const boundaryPoles = [];

  for (const s of fnSpec.singularities) {
    const dist = contour.distanceToPoint(s.z0);
    const wNum = contour.windingNumber(s.z0);
    const entry = { ...s, winding: wNum ?? 0, distanceToContour: dist };
    if (wNum === null || dist < 1e-4) {
      boundaryPoles.push(entry);
    } else if (wNum !== 0) {
      insidePoles.push(entry);
    } else {
      outsidePoles.push(entry);
    }
  }

  const hasBoundaryPole = boundaryPoles.length > 0;
  const contourPoints = contour.sample(180);

  if (hasBoundaryPole) {
    return {
      presetId,
      formula: fnSpec.formula,
      contour,
      contourPoints,
      hasBoundaryPole: true,
      boundaryPoles,
      insidePoles,
      outsidePoles,
      sumWeightedResidues: complex(NaN, NaN),
      residueValue: complex(NaN, NaN),
      numericValue: complex(NaN, NaN),
      discrepancy: NaN,
      cumulative: null,
      realIntegralRef: fnSpec.realIntegralRef,
    };
  }

  // Cauchy Residue Theorem: ∮ f(z) dz = 2πi Σ W(γ, z_k) Res(f, z_k)
  let sumWeightedResidues = C_ZERO;
  for (const s of insidePoles) {
    sumWeightedResidues = cAdd(sumWeightedResidues, cScale(s.residue, s.winding));
  }
  const residueValue = cMul(complex(0, 2 * Math.PI), sumWeightedResidues);

  // Adaptive panel boost when any singularity sits close to the contour boundary
  let minPoleDist = Infinity;
  for (const s of insidePoles) minPoleDist = Math.min(minPoleDist, s.distanceToContour);
  for (const s of outsidePoles) minPoleDist = Math.min(minPoleDist, s.distanceToContour);
  let effPanels = panels;
  if (Number.isFinite(minPoleDist) && minPoleDist > 0) {
    const ratio = minPoleDist / Math.max(contour.scale || 1, 1e-6);
    if (contour.type === 'circle' || contour.type === 'ellipse') {
      const needed = Math.ceil(40 / Math.log(1 + ratio));
      effPanels = Math.min(8192, Math.max(panels, needed));
    } else {
      const needed = Math.ceil(16 / Math.max(ratio, 1e-3));
      effPanels = Math.min(2048, Math.max(panels, needed));
    }
  }

  // Direct numerical quadrature along γ
  const numericValue = contour.integrate(fnSpec.f, effPanels);
  const discrepancy = cAbs(cSub(numericValue, residueValue));
  const cumulative = contour.cumulativeIntegral(fnSpec.f, 96);

  return {
    presetId,
    formula: fnSpec.formula,
    contour,
    contourPoints,
    hasBoundaryPole: false,
    boundaryPoles,
    insidePoles,
    outsidePoles,
    sumWeightedResidues,
    residueValue,
    numericValue,
    discrepancy,
    cumulative,
    realIntegralRef: fnSpec.realIntegralRef,
  };
}

// ============================================================================
// 4. LAURENT SERIES IN ANNULI
// ============================================================================

export const LAURENT_PRESETS = [
  {
    id: 'two-poles',
    nameHe: '1 / [(z − 1)(z − 2)]  (3 טבעות התכנסות)',
    shortName: '1/[(z−1)(z−2)]',
    formula: 'f(z) = 1 / [(z − 1)(z − 2)]',
    descriptionHe: 'הדוגמה הקלאסית ל-3 אזורי פיתוח סביב z₀ = 0: עיגול |z|<1 (טיילור), טבעת 1<|z|<2 (לורן דו-צדדי), וחוץ |z|>2 (חזקות שליליות בלבד).',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 1,
    defaultParams: {},
  },
  {
    id: 'shifted-poles',
    nameHe: '1 / [z(z − 2)]  (הזזת מרכז z₀)',
    shortName: '1/[z(z−2)]',
    formula: 'f(z) = 1 / [z(z − 2)]',
    descriptionHe: 'בדוק כיצד שינוי מרכז הפיתוח (למשל z₀ = 0 לעומת z₀ = 1) משנה את רדיוסי הטבעת ואת סדר הקוטב.',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 0,
    defaultParams: {},
  },
  {
    id: 'exp-over-z3',
    nameHe: 'e^z / z³  (טור לורן מלא)',
    shortName: 'e^z / z³',
    formula: 'f(z) = e^z / z³ = z⁻³ + z⁻² + ½z⁻¹ + ⅙ + …',
    descriptionHe: 'קוטב מסדר 3 בראשית: a_n = 1/(n+3)! עבור n ≥ −3, כולל השארית a_{-1} = 1/2.',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 0,
    defaultParams: {},
  },
  {
    id: 'essential-exp',
    nameHe: 'e^(1/z)  (אינסוף חזקות שליליות)',
    shortName: 'e^(1/z)',
    formula: 'f(z) = e^(1/z) = 1 + 1/z + 1/(2!z²) + 1/(3!z³) + …',
    descriptionHe: 'סינגולריות עיקרית בראשית: a_n = 1/(−n)! עבור n ≤ 0, וכל מקדמי החזקות החיוביות מתאפסים.',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 0,
    defaultParams: {},
  },
  {
    id: 'sin-over-z4',
    nameHe: 'sin(z) / z⁴  (חזקות אי-זוגיות)',
    shortName: 'sin(z)/z⁴',
    formula: 'f(z) = sin(z) / z⁴ = z⁻³ − (1/6)z⁻¹ + (1/120)z − …',
    descriptionHe: 'קוטב מסדר 3 בראשית (האפס הפשוט של sin(z) בראשית מצמצם סדר קוטב אחד): רק חזקות אי-זוגיות מופיעות, והשארית a_{-1} = −1/6.',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 0,
    defaultParams: {},
  },
  {
    id: 'partial-frac-3',
    nameHe: 'z / [(z − 1)(z + 3)]  (טבעות 1 ו-3)',
    shortName: 'z/[(z−1)(z+3)]',
    formula: 'f(z) = z / [(z − 1)(z + 3)]',
    descriptionHe: 'קטבים ב-z = 1 וב-z = −3: יוצר 3 אזורי התכנסות סביב הראשית (|z|<1, 1<|z|<3, |z|>3).',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 1,
    defaultParams: {},
  },
  {
    id: 'custom-rational',
    nameHe: 'פונקציה רציונלית מותאמת P(z)/Q(z)',
    shortName: 'P(z)/Q(z) מותאם',
    formula: 'f(z) = P(z) / Q(z)',
    descriptionHe: 'פיתוח טור לורן אוטומטי בכל טבעת חוקית סביב כל מרכז z₀.',
    defaultZ0: { re: 0, im: 0 },
    defaultAnnulusIdx: 0,
    defaultParams: { num: [1], den: [1, -3, 2] },
  },
];

/**
 * Partition the complex plane around z0 into maximal concentric annuli of analyticity
 * determined by the distances |z_k - z0| to all singularities.
 */
export function computeAnnuli(z0, singularities) {
  const genuine = singularities.filter((s) => s.type !== 'removable');
  const rawRadii = genuine
    .map((s) => cAbs(cSub(s.z0, z0)))
    .filter((r) => Number.isFinite(r) && r > 1e-7)
    .sort((a, b) => a - b);

  // Deduplicate close radii
  const radii = [];
  for (const r of rawRadii) {
    if (radii.length === 0 || Math.abs(r - radii[radii.length - 1]) > 1e-5) {
      radii.push(r);
    }
  }

  const hasCenterSingularity = genuine.some((s) => cAbs(cSub(s.z0, z0)) <= 1e-7);
  const edges = [0, ...radii, Infinity];
  const annuli = [];

  for (let i = 0; i < edges.length - 1; i++) {
    const rIn = edges[i];
    const rOut = edges[i + 1];
    const isDisk = rIn === 0 && !hasCenterSingularity;
    const isPuncturedDisk = rIn === 0 && hasCenterSingularity;
    const isExterior = !Number.isFinite(rOut);

    // Choose numerically well-conditioned Cauchy integration radius rho strictly inside (rIn, rOut)
    let defaultRho;
    if (rIn === 0 && !Number.isFinite(rOut)) {
      defaultRho = 1.0;
    } else if (rIn === 0) {
      defaultRho = Math.min(1.0, 0.55 * rOut);
    } else if (!Number.isFinite(rOut)) {
      defaultRho = Math.max(rIn * 1.65, rIn + 0.8);
    } else {
      defaultRho = Math.sqrt(rIn * rOut);
    }
    // Avoid landing directly on a removable singularity circle (0/0 cancellation noise)
    const removableRadii = singularities
      .filter((s) => s.type === 'removable')
      .map((s) => cAbs(cSub(s.z0, z0)));
    if (removableRadii.some((rr) => Math.abs(defaultRho - rr) < 1e-3 * Math.max(1, rr))) {
      const alt = Number.isFinite(rOut) ? 0.5 * (defaultRho + rIn) : defaultRho * 1.37;
      if (alt > rIn && alt < rOut) defaultRho = alt;
    }

    const zStr = cAbs(z0) < 1e-11 ? '|z|' : `|z − (${formatComplexI(z0, 3)})|`;
    let mathLabel;
    let kindHe = null;
    if (rIn === 0 && !Number.isFinite(rOut)) {
      mathLabel = hasCenterSingularity ? `0 < ${zStr} < ∞` : `${zStr} < ∞`;
      kindHe = hasCenterSingularity ? null : 'פונקציה שלמה';
    } else if (rIn === 0) {
      mathLabel = hasCenterSingularity ? `0 < ${zStr} < ${fmt(rOut, 3)}` : `${zStr} < ${fmt(rOut, 3)}`;
      kindHe = hasCenterSingularity ? null : 'טיילור';
    } else if (!Number.isFinite(rOut)) {
      mathLabel = `${zStr} > ${fmt(rIn, 3)}`;
    } else {
      mathLabel = `${fmt(rIn, 3)} < ${zStr} < ${fmt(rOut, 3)}`;
    }
    const label = kindHe ? `${mathLabel} (${kindHe})` : mathLabel;

    annuli.push({
      index: i,
      rIn,
      rOut,
      defaultRho,
      isDisk,
      isPuncturedDisk,
      isExterior,
      mathLabel,
      kindHe,
      label,
    });
  }
  return annuli;
}

/**
 * Format a truncated Laurent series cleanly as an LTR math expression.
 */
export function formatLaurentSeries(coeffs, z0, { tol = 1e-7, sigFigs = 4 } = {}) {
  const zVar = cAbs(z0) < 1e-11 ? 'z' : `(z − (${formatComplexI(z0, 3)}))`;
  const terms = [];

  for (const c of coeffs) {
    if (c.abs < tol) continue;
    const isReal = Math.abs(c.value.im) < tol;
    const isImag = Math.abs(c.value.re) < tol;
    const powStr = c.n === 0 ? '' : c.n === 1 ? zVar : `${zVar}^(${c.n})`;

    if (isReal) {
      const val = c.value.re;
      const sign = val < 0 ? '−' : '+';
      const absV = Math.abs(val);
      const showNum = c.n === 0 || !approxEqual(absV, 1, 1e-7, 1e-7);
      const numStr = showNum ? fmt(absV, sigFigs) : '';
      const sep = showNum && powStr ? '·' : '';
      const body = `${numStr}${sep}${powStr}`;
      terms.push(terms.length === 0 ? (val < 0 ? `−${body}` : body) : `${sign} ${body}`);
    } else if (isImag) {
      const val = c.value.im;
      const sign = val < 0 ? '−' : '+';
      const absV = Math.abs(val);
      const coeffStr = approxEqual(absV, 1, 1e-7, 1e-7) ? 'i' : `${fmt(absV, sigFigs)}i`;
      const body = powStr ? `${coeffStr}·${powStr}` : coeffStr;
      terms.push(terms.length === 0 ? (val < 0 ? `−${body}` : body) : `${sign} ${body}`);
    } else {
      const body = powStr ? `(${formatComplexI(c.value, sigFigs)})·${powStr}` : `(${formatComplexI(c.value, sigFigs)})`;
      terms.push(terms.length === 0 ? body : `+ ${body}`);
    }
  }
  return terms.length > 0 ? terms.join(' ') : '0';
}

/**
 * Resolve function + singularities for a Laurent preset.
 */
function buildLaurentFunctionSpec(presetId, params = {}) {
  const preset = LAURENT_PRESETS.find((p) => p.id === presetId);
  if (!preset) throw new Error(`תבנית טור לורן לא מוכרת: ${presetId}`);
  const p = { ...preset.defaultParams, ...params };

  if (presetId === 'two-poles') {
    const res = analyzeRationalSingularities([1], [1, -3, 2]);
    return { formula: '1 / [(z − 1)(z − 2)]', f: res.f, singularities: res.singularities };
  }
  if (presetId === 'shifted-poles') {
    const res = analyzeRationalSingularities([1], [1, -2, 0]);
    return { formula: '1 / [z(z − 2)]', f: res.f, singularities: res.singularities };
  }
  if (presetId === 'exp-over-z3') {
    const res = analyzeResiduePreset('exp-over-z3');
    return { formula: 'e^z / z³', f: res.f, singularities: res.singularities };
  }
  if (presetId === 'essential-exp') {
    const res = analyzeResiduePreset('essential-exp');
    return { formula: 'e^(1/z)', f: res.f, singularities: res.singularities };
  }
  if (presetId === 'sin-over-z4') {
    const f = (z) => cDiv(cSin(z), cPow(z, 4));
    return {
      formula: 'sin(z) / z⁴',
      f,
      singularities: [{ z0: C_ZERO, type: 'pole', typeHe: 'קוטב מסדר 3', order: 3, residue: complex(-1 / 6, 0) }],
    };
  }
  if (presetId === 'partial-frac-3') {
    const res = analyzeRationalSingularities([1, 0], [1, 2, -3]);
    return { formula: 'z / [(z − 1)(z + 3)]', f: res.f, singularities: res.singularities };
  }
  if (presetId === 'custom-rational') {
    const num = parsePolyInput(p.num ?? [1]);
    const den = parsePolyInput(p.den ?? [1, -3, 2]);
    const res = analyzeRationalSingularities(num, den);
    return { formula: res.formula, f: res.f, singularities: res.singularities };
  }
  throw new Error(`תבנית טור לורן לא נתמכת: ${presetId}`);
}

/**
 * Compute Laurent series of `f` around `z0` in the specified annulus (rIn, rOut).
 */
export function computeLaurentSeries(f, z0, { rIn = 0, rOut = Infinity, rho = null, nMin = -6, nMax = 6, panels = 256 } = {}) {
  const nLo = Math.round(Math.min(nMin, nMax));
  const nHi = Math.round(Math.max(nMin, nMax));
  let chosenRho = rho;
  if (!(chosenRho > rIn && chosenRho < rOut)) {
    if (rIn === 0 && !Number.isFinite(rOut)) chosenRho = 1.0;
    else if (rIn === 0) chosenRho = Math.min(1.0, 0.55 * rOut);
    else if (!Number.isFinite(rOut)) chosenRho = Math.max(rIn * 1.65, rIn + 0.8);
    else chosenRho = Math.sqrt(rIn * rOut);
  }

  const coeffs = computeLaurentCoeffsCircle(f, z0, chosenRho, nLo, nHi, panels);
  const byN = new Map(coeffs.map((c) => [c.n, c.value]));
  const residue = byN.get(-1) || C_ZERO;

  const evaluatePartial = (z, lo = nLo, hi = nHi) => {
    const dz = cSub(z, z0);
    let acc = C_ZERO;
    for (const c of coeffs) {
      if (c.n < lo || c.n > hi) continue;
      if (c.abs === 0) continue;
      acc = cAdd(acc, cMul(c.value, cPow(dz, c.n)));
    }
    return acc;
  };

  const principalTerms = coeffs.filter((c) => c.n < 0 && c.abs > 1e-8);
  const analyticTerms = coeffs.filter((c) => c.n >= 0 && c.abs > 1e-8);

  return {
    z0,
    rIn,
    rOut,
    rho: chosenRho,
    nMin: nLo,
    nMax: nHi,
    coeffs,
    coeffMap: byN,
    residue,
    principalTerms,
    analyticTerms,
    seriesText: formatLaurentSeries(coeffs, z0),
    evaluatePartial,
  };
}

/**
 * High-level Laurent solver for presets / custom rational functions:
 * computes all convergence annuli, expands in the selected annulus, and measures
 * exact vs truncated Laurent approximation along the test circle |z - z0| = rho.
 */
export function solveLaurentPreset({
  presetId = 'two-poles',
  params = {},
  z0 = C_ZERO,
  annulusIdx = null,
  nMin = -5,
  nMax = 5,
  panels = 256,
} = {}) {
  const preset = LAURENT_PRESETS.find((p) => p.id === presetId);
  const fnSpec = buildLaurentFunctionSpec(presetId, params);
  const annuli = computeAnnuli(z0, fnSpec.singularities);
  const defaultIdx = annulusIdx !== null ? annulusIdx : (preset?.defaultAnnulusIdx ?? 0);
  const activeIdx = Math.max(0, Math.min(annuli.length - 1, defaultIdx));
  const activeAnnulus = annuli[activeIdx];

  const series = computeLaurentSeries(fnSpec.f, z0, {
    rIn: activeAnnulus.rIn,
    rOut: activeAnnulus.rOut,
    rho: activeAnnulus.defaultRho,
    nMin,
    nMax,
    panels,
  });

  // Evaluate exact vs Laurent partial sum around test circle |z - z0| = rho
  const thetas = linspace(0, 2 * Math.PI, 121);
  const exactRe = [];
  const approxRe = [];
  const exactIm = [];
  const approxIm = [];
  let maxErr = 0;
  let sumSqErr = 0;

  for (const th of thetas) {
    const z = complex(z0.re + series.rho * Math.cos(th), z0.im + series.rho * Math.sin(th));
    const ex = fnSpec.f(z);
    const ap = series.evaluatePartial(z);
    exactRe.push(ex.re);
    approxRe.push(ap.re);
    exactIm.push(ex.im);
    approxIm.push(ap.im);
    const err = cAbs(cSub(ex, ap));
    if (err > maxErr) maxErr = err;
    sumSqErr += err * err;
  }

  return {
    presetId,
    formula: fnSpec.formula,
    f: fnSpec.f,
    singularities: fnSpec.singularities,
    z0,
    annuli,
    activeAnnulusIdx: activeIdx,
    activeAnnulus,
    series,
    approximation: {
      thetaDeg: thetas.map((t) => t * RAD_TO_DEG),
      exactRe,
      approxRe,
      exactIm,
      approxIm,
      maxErr,
      rmsErr: Math.sqrt(sumSqErr / thetas.length),
    },
  };
}

// ============================================================================
// 5. HEBREW STEP-BY-STEP DERIVATION BUILDERS
// ============================================================================

export function buildConformalSteps(mapId, z0, params, evalRes, crRes) {
  const spec = getConformalMapSpec(mapId);
  const steps = [
    {
      title: `הגדרת ההעתקה ${spec.shortName} ונקודת הבדיקה z₀`,
      explanation: `${spec.descriptionHe} בודקים את ההעתקה בנקודה z₀ = ${formatComplexI(z0)}.`,
      formula: `${spec.formula}   |   ${spec.derivFormula}`,
      result: evalRes.valid ? `w(z₀) = ${formatComplexI(evalRes.w)}` : 'נקודה סינגולרית',
    },
    {
      title: 'בדיקת משוואות קושי–רימן (Cauchy-Riemann)',
      explanation: 'פונקציה מרוכבת f(x+iy) = u(x,y) + i·v(x,y) היא אנליטית בנקודה כאשר הנגזרות החלקיות מקיימות u_x = v_y ו-u_y = −v_x.',
      formula:
        `u_x = ${fmt(crRes.ux)} ,  v_y = ${fmt(crRes.vy)}   (|u_x − v_y| = ${crRes.crResidual1.toExponential(2)})\n` +
        `u_y = ${fmt(crRes.uy)} ,  v_x = ${fmt(crRes.vx)}   (|u_y + v_x| = ${crRes.crResidual2.toExponential(2)})`,
      result: crRes.satisfied ? 'משוואות קושי–רימן מתקיימות' : 'אי-אנליטיות / חתך ענף בנקודה',
    },
    {
      title: 'חישוב הנגזרת המרוכבת f′(z₀), הגדלה וסיבוב מקומי',
      explanation: 'אם f′(z₀) ≠ 0, ההעתקה קונפורמית: כל זוג עקומים החותכים זה את זה בזווית α מועתק לעקומים החותכים באותה זווית ומגמה, עם מקדם הגדלה |f′(z₀)| וסיבוב מקומי arg(f′(z₀)).',
      formula: evalRes.valid
        ? `f′(z₀) = ${formatComplexI(evalRes.dw)}\n|f′(z₀)| = ${fmt(evalRes.scaleFactor)}   |   arg(f′(z₀)) = ${fmt(evalRes.rotationDeg)}°\nJacobian J = u_x·v_y − u_y·v_x = |f′(z₀)|² = ${fmt(evalRes.areaFactor)}`
        : 'f′(z₀) = undefined',
      result: evalRes.isConformal
        ? `קונפורמית: הגדלה ×${fmt(evalRes.scaleFactor)}, סיבוב ${fmt(evalRes.rotationDeg)}°`
        : 'לא קונפורמית בנקודה זו (f′ = 0 או סינגולריות)',
    },
  ];

  if (mapId === 'joukowsky') {
    const cVal = Number(params?.c ?? 1.0);
    const muX = Number(params?.muX ?? -0.12);
    const muY = Number(params?.muY ?? 0.14);
    const foil = joukowskyAirfoilCurve({ c: cVal, muX, muY, samples: 120 });
    steps.push({
      title: 'גיאומטריית פרופיל כנף ז׳וקובסקי (Joukowsky Airfoil)',
      explanation: `הנקודות הקריטיות z = ±${fmt(cVal)} יוצרות שפת זרימה חדה ב-w = +${fmt(2 * cVal)}. המעגל |z| = ${fmt(cVal)} מועתק בדיוק לקטע [−${fmt(2 * cVal)}, ${fmt(2 * cVal)}], ומעגל מוסט ברדיוס R = ${fmt(foil.R)} מועתק לפרופיל כנף.`,
      formula: `z_c = ${formatComplexI(foil.center, 3)} ,  R = |c − z_c| = ${fmt(foil.R)}\nChord ≈ ${fmt(foil.chord)} ,  Max thickness ≈ ${fmt(foil.maxThickness)}`,
      result: `שפת זרימה: w = ${fmt(2 * cVal)}`,
    });
  }

  return steps;
}

export function buildResidueSteps(analysis) {
  const steps = [
    {
      title: 'זיהוי הפונקציה והנקודות הסינגולריות המבודדות',
      explanation: `מנתחים את הפונקציה f(z) = ${analysis.formula} ומאתרים את כל הנקודות שבהן הפונקציה אינה אנליטית.`,
      formula: `f(z) = ${analysis.formula}`,
      result: analysis.singularities.length === 0
        ? 'לא נמצאו נקודות סינגולריות'
        : analysis.singularities.length === 1
        ? 'נמצאה נקודה סינגולרית אחת'
        : `נמצאו ${analysis.singularities.length} נקודות סינגולריות`,
    },
  ];

  analysis.singularities.forEach((s, idx) => {
    steps.push({
      title: `מיון וחישוב שארית בנקודה z_${idx + 1} = ${formatComplexI(s.z0, 4)}`,
      explanation: `${s.typeHe}. ${s.methodHe || ''}`,
      formula:
        s.type === 'removable'
          ? `lim_{z→${formatComplexI(s.z0, 3)}} f(z) = ${formatComplexI(s.limitValue || C_ZERO)}   ⇒   Res(f, z_${idx + 1}) = 0`
          : `Res(f, ${formatComplexI(s.z0, 3)}) = ${formatComplexI(s.residue, 5)}\nCauchy circle check: ${formatComplexI(s.cauchyCheck || s.residue, 5)}   (|Δ| = ${(s.checkError ?? 0).toExponential(2)})`,
      result: `Res = ${formatComplexI(s.residue, 4)}`,
    });
  });

  steps.push({
    title: 'סיכום כל השאריות הסופיות',
    explanation: 'סכום כל השאריות של הקטבים הסופיים קובע את האינטגרל על מעגל גדול המקיף את כולם (ושווה למינוס השארית באינסוף).',
    formula: `Σ Res(f, z_k) = ${formatComplexI(analysis.sumResidues, 5)}\n2πi · Σ Res = ${formatComplexI(cMul(complex(0, 2 * Math.PI), analysis.sumResidues), 5)}`,
    result: `Σ Res = ${formatComplexI(analysis.sumResidues, 4)}`,
  });

  return steps;
}

export function buildContourSteps(res) {
  const orientText = res.contour.orientation >= 0 ? 'חיובית (נגד כיוון השעון, W = +1)' : 'שלילית (עם כיוון השעון, W = −1)';
  const steps = [
    {
      title: 'הגדרת האינטגרנד והמסלול הסגור γ',
      explanation: `מחשבים את האינטגרל הקווי הסגור של f(z) = ${res.formula} לאורך המסלול ${res.contour.label} במגמה ${orientText}.`,
      formula: `I = ∮_γ ${res.formula} dz`,
    },
    {
      title: 'מיון סינגולריות ביחס למסלול (בפנים / בחוץ / על השפה)',
      explanation: res.hasBoundaryPole
        ? 'אזהרה: אחת הנקודות הסינגולריות מונחת ישירות על המסלול γ — האינטגרל הקווי אינו מתכנס במובן הרגיל.'
        : `${res.insidePoles.length === 1 ? 'נמצאה נקודה סינגולרית אחת' : `נמצאו ${res.insidePoles.length} נקודות סינגולריות`} בתוך המסלול ו-${res.outsidePoles.length} מחוצה לו (אלו שמחוצה לו אינן תורמות לאינטגרל).`,
      formula: res.insidePoles.length > 0
        ? res.insidePoles.map((p) => `Inside:  z = ${formatComplexI(p.z0, 4)}  (W = ${p.winding >= 0 ? '+' : ''}${p.winding})  ⇒  Res = ${formatComplexI(p.residue, 5)}`).join('\n')
        : '∅  ⇒  I = 0',
      result: res.hasBoundaryPole
        ? 'קוטב על המסלול!'
        : (res.insidePoles.length === 1 ? 'קוטב אחד בפנים' : `${res.insidePoles.length} קטבים בפנים`),
    },
  ];

  if (!res.hasBoundaryPole) {
    steps.push({
      title: 'יישום משפט השארית של קושי',
      explanation: 'מכפילים את סכום השאריות המשוקלל במספר הליפוף ב-2πi.',
      formula: `Σ W(γ, z_k)·Res(f, z_k) = ${formatComplexI(res.sumWeightedResidues, 5)}\nI_Res = 2πi · (${formatComplexI(res.sumWeightedResidues, 5)}) = ${formatComplexI(res.residueValue, 5)}`,
      result: `I = ${formatComplexI(res.residueValue, 5)}`,
    });
    steps.push({
      title: 'אימות נומרי ישיר לאורך המסלול γ',
      explanation: 'משווים את תוצאת משפט השארית לאינטגרציה נומרית ישירה ∮ f(γ(t))γ′(t) dt על המסלול.',
      formula: `I_num = ${formatComplexI(res.numericValue, 5)}\n|I_num − I_Res| = ${res.discrepancy.toExponential(2)}`,
      result: `הפרש אימות: ${res.discrepancy.toExponential(2)}`,
    });
    if (res.realIntegralRef) {
      steps.push({
        title: 'קשר לאינטגרל הממשי האנליטי',
        explanation: 'המסלול שנבחר משמש לחישוב אינטגרל ממשי סגור באמצעות משפט השארית.',
        formula: `${res.realIntegralRef.labelHe} = ${fmt(res.realIntegralRef.exactValue, 6)}`,
        result: `${fmt(res.realIntegralRef.exactValue, 6)}`,
      });
    }
  }

  return steps;
}

export function buildLaurentSteps(res) {
  const { activeAnnulus, series, approximation } = res;
  const z0Str = formatComplexI(res.z0, 3);
  const steps = [
    {
      title: 'מיפוי כל הסינגולריות וקביעת טבעות ההתכנסות סביב z₀',
      explanation: `מרכז הפיתוח הוא z₀ = ${z0Str}. המרחקים אל הסינגולריות ${
        res.annuli.length === 1
          ? 'מגדירים אזור התכנסות יחיד סביב z₀.'
          : `מחלקים את המישור ל-${res.annuli.length} אזורי התכנסות קונצנטריים.`
      }`,
      formula: res.annuli.map((a, idx) => `${idx === res.activeAnnulusIdx ? '▶ ' : '  '}Region ${idx + 1}:  ${a.mathLabel || a.label}`).join('\n'),
      result: activeAnnulus.label,
    },
    {
      title: 'חישוב מקדמי לורן באמצעות נוסחת האינטגרל של קושי',
      explanation: `בוחרים מעגל אינטגרציה |z − z₀| = ρ = ${fmt(series.rho, 4)} בתוך הטבעת הפעילה ומחשבים את כל המקדמים a_n עבור ${series.nMin} ≤ n ≤ ${series.nMax}.`,
      formula:
        `a_n = (1 / 2πi) ∮_{|z−z₀|=${fmt(series.rho, 3)}} f(z) / (z − z₀)^(n+1) dz\n` +
        `Principal terms (n < 0): ${series.principalTerms.length}   |   Analytic terms (n ≥ 0): ${series.analyticTerms.length}\n` +
        `Residue a_{-1} = ${formatComplexI(series.residue, 5)}`,
      result: `a_{-1} = ${formatComplexI(series.residue, 4)}`,
    },
    {
      title: 'הצגת הטור הקטום ואימות דיוק הקירוב על המעגל |z − z₀| = ρ',
      explanation: 'משווים את הסכום החלקי של טור לורן מול הערך המדויק של f(z) סביב מעגל הבדיקה בתוך הטבעת.',
      formula: `f(z) ≈ ${series.seriesText}\nMax |f(z) − S(z)| on |z−z₀|=${fmt(series.rho, 3)}:  ${approximation.maxErr.toExponential(2)}`,
      result: `שגיאה מרבית: ${approximation.maxErr.toExponential(2)}`,
    },
  ];
  return steps;
}
