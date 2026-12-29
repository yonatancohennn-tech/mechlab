/**
 * Pure Stress, Mohr's Circle, Yield Criteria, Torsion, Combined Loading & Column Buckling
 * Numeric Core (`src/core/stress.js`).
 * Zero DOM dependencies — runs directly in Node for unit tests and in the browser.
 *
 * Sign Conventions (standard Beer & Johnston / Hibbeler):
 * - Normal stress sigma_x, sigma_y, sigma_z: positive = tension, negative = compression.
 * - Shear stress tau_xy: positive = upward on +x face (symmetric Cauchy tensor).
 * - Rotation angle theta: positive = counter-clockwise rotation of (x, y) to (x', y').
 * - Plane stress transformation:
 *     sigma_x'(theta) = (sx + sy)/2 + ((sx - sy)/2)*cos(2*theta) + txy*sin(2*theta)
 *     sigma_y'(theta) = (sx + sy)/2 - ((sx - sy)/2)*cos(2*theta) - txy*sin(2*theta)
 *     tau_x'y'(theta) = -((sx - sy)/2)*sin(2*theta) + txy*cos(2*theta)
 * - Yield criteria (in consistent stress units, e.g. Pa or MPa):
 *     von Mises: sigma_vM = sqrt(0.5 * ((s1-s2)^2 + (s2-s3)^2 + (s3-s1)^2))
 *     Tresca:    sigma_Tr = max(|s1-s2|, |s2-s3|, |s3-s1|) = s_I - s_III = 2 * tau_max_abs
 * - Torsion: SI units (T [N·m], L [m], G [Pa], J [m^4], diameters/thicknesses [m]).
 * - Combined loading: SI units (N [N], M [N·m], T [N·m], V [N], diameters [m], Sy [Pa]).
 * - Column buckling: SI units (E [Pa], Sy [Pa], L [m], P [N], dims [m]).
 */

import { EPS, DEG_TO_RAD, RAD_TO_DEG, formatNum } from './math.js';
import { eigenSymmetric } from './linalg.js';

// ---------- Materials & Engineering Reference Constants ----------

export const STRESS_MATERIALS = [
  { id: 'steel-a36', name: 'פלדה מבנית A36', shortName: 'פלדה A36', E: 200e9, G: 77e9, nu: 0.30, Sy: 250e6 },
  { id: 'steel-4140', name: 'פלדת סגסוגת 4140', shortName: 'פלדה 4140', E: 205e9, G: 80e9, nu: 0.29, Sy: 415e6 },
  { id: 'al-6061', name: 'אלומיניום 6061-T6', shortName: 'אלומיניום', E: 69e9, G: 26e9, nu: 0.33, Sy: 276e6 },
  { id: 'ti-6al4v', name: 'טיטניום Ti-6Al-4V', shortName: 'טיטניום', E: 114e9, G: 44e9, nu: 0.34, Sy: 880e6 },
  { id: 'brass', name: 'פליז C360', shortName: 'פליז', E: 97e9, G: 37e9, nu: 0.31, Sy: 310e6 },
];

export const BUCKLING_END_CONDITIONS = [
  {
    id: 'pinned-pinned',
    name: 'פרק – פרק (Pinned–Pinned)',
    shortName: 'פרק–פרק',
    K: 1.0,
    exactK: 1.0,
    description: 'שני קצוות חופשיים להסתובב ומרוסנים מהזזה צידית (מקרה היסוד של אוילר).',
  },
  {
    id: 'fixed-free',
    name: 'ריתום – חופשי (Fixed–Free)',
    shortName: 'ריתום–חופשי',
    K: 2.0,
    exactK: 2.0,
    description: 'עמוד זיזי (תורן דגל): אורך אפקטיבי כפול, עומס קריטי רבע מפרק-פרק.',
  },
  {
    id: 'fixed-pinned',
    name: 'ריתום – פרק (Fixed–Pinned)',
    shortName: 'ריתום–פרק',
    K: 0.7,
    exactK: Math.PI / 4.493409457909064,
    description: 'קצה תחתון רתום וקצה עליון פרקי (תיאורטי מדויק K ≈ 0.6992, תקני 0.7).',
  },
  {
    id: 'fixed-fixed',
    name: 'ריתום – ריתום (Fixed–Fixed)',
    shortName: 'ריתום–ריתום',
    K: 0.5,
    exactK: 0.5,
    description: 'שני קצוות רתומים (מניעת סיבוב והזזה): אורך אפקטיבי מחצית, עומס קריטי פי 4 מפרק–פרק.',
  },
];

function assertFinite(val, name) {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new RangeError(`${name}: expected finite number, got ${val}`);
  }
}

function assertPositive(val, name) {
  assertFinite(val, name);
  if (!(val > 0)) {
    throw new RangeError(`${name}: expected positive number, got ${val}`);
  }
}

function normalizeHalfTurnRad(rad) {
  // Normalize angle to (-pi/2, pi/2]
  let a = ((rad + Math.PI / 2) % Math.PI + Math.PI) % Math.PI - Math.PI / 2;
  if (a <= -Math.PI / 2 + 1e-12) a += Math.PI;
  if (Math.abs(a) < 1e-14) a = 0;
  return a;
}

// ---------- 1. Plane Stress, Stress Transformation & Mohr's Circle ----------

/**
 * Transform 2D plane stress components (sx, sy, txy) to axes rotated CCW by `thetaRad`.
 */
export function stressTransform2D(sx, sy, txy, thetaRad) {
  assertFinite(sx, 'sx');
  assertFinite(sy, 'sy');
  assertFinite(txy, 'txy');
  assertFinite(thetaRad, 'thetaRad');

  const avg = 0.5 * (sx + sy);
  const halfDiff = 0.5 * (sx - sy);
  const c2 = Math.cos(2 * thetaRad);
  const s2 = Math.sin(2 * thetaRad);

  const sxp = avg + halfDiff * c2 + txy * s2;
  const syp = avg - halfDiff * c2 - txy * s2;
  const txyp = -halfDiff * s2 + txy * c2;
  const scale = Math.abs(avg) + Math.hypot(halfDiff, txy);
  const zeroTol = scale > 0 ? 1e-13 * scale : 0;

  return {
    sx: Math.abs(sxp) <= zeroTol ? 0 : sxp,
    sy: Math.abs(syp) <= zeroTol ? 0 : syp,
    txy: Math.abs(txyp) <= zeroTol ? 0 : txyp,
    thetaRad,
    thetaDeg: thetaRad * RAD_TO_DEG,
  };
}

/**
 * Complete plane stress & Mohr's circle analysis (including 3D out-of-plane sigma_3 = 0).
 * Units are scale-invariant (e.g. all inputs in MPa or all in Pa).
 */
export function planeStressAnalysis({ sx, sy, txy, thetaDeg = 0, Sy = null }) {
  assertFinite(sx, 'sx');
  assertFinite(sy, 'sy');
  assertFinite(txy, 'txy');
  assertFinite(thetaDeg, 'thetaDeg');

  const sigmaAvg = 0.5 * (sx + sy);
  const halfDiff = 0.5 * (sx - sy);
  const radius = Math.hypot(halfDiff, txy);
  const stressScale = Math.abs(sigmaAvg) + radius;

  const sigma1 = sigmaAvg + radius;
  const sigma2 = sigmaAvg - radius;
  const sigma3 = 0;

  // Principal angle to sigma1 axis: 2*theta_p1 = atan2(2*txy, sx - sy)
  const twoThetaP1 = radius > 1e-15 * stressScale ? Math.atan2(txy, halfDiff) : 0;
  const thetaP1Rad = normalizeHalfTurnRad(0.5 * twoThetaP1);
  const thetaP2Rad = normalizeHalfTurnRad(thetaP1Rad + Math.PI / 2);

  // Max in-plane shear angles (tau_x'y' = +R at thetaS1, -R at thetaS2)
  const thetaS1Rad = normalizeHalfTurnRad(thetaP1Rad - Math.PI / 4);
  const thetaS2Rad = normalizeHalfTurnRad(thetaP1Rad + Math.PI / 4);

  // Sorted 3D principal stresses for plane stress (sigma_3 = 0)
  const principal3D = [sigma1, sigma2, sigma3].sort((a, b) => b - a);
  const [sI, sII, sIII] = principal3D;
  const tauMaxInPlane = radius;
  const tauMaxAbs = 0.5 * (sI - sIII);

  // Three 3D Mohr circles
  const circles3D = [
    { name: 'in-plane (1-2)', center: 0.5 * (sigma1 + sigma2), radius: 0.5 * Math.abs(sigma1 - sigma2) },
    { name: 'out-of-plane (1-3)', center: 0.5 * (sigma1 + sigma3), radius: 0.5 * Math.abs(sigma1 - sigma3) },
    { name: 'out-of-plane (2-3)', center: 0.5 * (sigma2 + sigma3), radius: 0.5 * Math.abs(sigma2 - sigma3) },
  ];

  // Transformed state at user thetaDeg
  const thetaRad = thetaDeg * DEG_TO_RAD;
  const transformed = stressTransform2D(sx, sy, txy, thetaRad);

  // Yield criteria (plane stress)
  const yieldInfo = yieldCriteria({ s1: sigma1, s2: sigma2, s3: 0, Sy });

  return {
    input: { sx, sy, txy, thetaDeg, Sy },
    sigmaAvg,
    radius,
    sigma1,
    sigma2,
    sigma3,
    principal3D,
    sI,
    sII,
    sIII,
    thetaP1Rad,
    thetaP1Deg: thetaP1Rad * RAD_TO_DEG,
    thetaP2Rad,
    thetaP2Deg: thetaP2Rad * RAD_TO_DEG,
    thetaS1Rad,
    thetaS1Deg: thetaS1Rad * RAD_TO_DEG,
    thetaS2Rad,
    thetaS2Deg: thetaS2Rad * RAD_TO_DEG,
    tauMaxInPlane,
    tauMaxAbs,
    is3DShearGoverning: tauMaxAbs > tauMaxInPlane + 1e-12 * Math.max(Math.abs(sI), Math.abs(sIII)),
    circles3D,
    transformed,
    yield: yieldInfo,
    // Invariants
    I1: sx + sy,
    I2: sx * sy - txy * txy,
  };
}

/**
 * Full 3D symmetric Cauchy stress tensor analysis using Jacobi symmetric eigensolver.
 */
export function stressTensor3DAnalysis({ sx, sy, sz = 0, txy = 0, tyz = 0, tzx = 0, Sy = null }) {
  assertFinite(sx, 'sx');
  assertFinite(sy, 'sy');
  assertFinite(sz, 'sz');
  assertFinite(txy, 'txy');
  assertFinite(tyz, 'tyz');
  assertFinite(tzx, 'tzx');

  const tensor = [
    [sx, txy, tzx],
    [txy, sy, tyz],
    [tzx, tyz, sz],
  ];
  const { values, vectors } = eigenSymmetric(tensor);
  const [s1, s2, s3] = values; // already sorted descending

  const I1 = sx + sy + sz;
  const I2 = sx * sy + sy * sz + sz * sx - txy * txy - tyz * tyz - tzx * tzx;
  const I3 =
    sx * (sy * sz - tyz * tyz) -
    txy * (txy * sz - tyz * tzx) +
    tzx * (txy * tyz - sy * tzx);

  const sigmaMean = I1 / 3;
  const J2 =
    ((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2) / 6;
  const tauOct = Math.sqrt((2 / 3) * Math.max(0, J2));
  const tauMaxAbs = 0.5 * (s1 - s3);

  const yieldInfo = yieldCriteria({ s1, s2, s3, Sy });

  return {
    tensor,
    principal: [s1, s2, s3],
    s1,
    s2,
    s3,
    directions: vectors,
    I1,
    I2,
    I3,
    sigmaMean,
    J2,
    tauOct,
    tauMaxAbs,
    circles: [
      { center: 0.5 * (s1 + s3), radius: 0.5 * (s1 - s3) },
      { center: 0.5 * (s1 + s2), radius: 0.5 * (s1 - s2) },
      { center: 0.5 * (s2 + s3), radius: 0.5 * (s2 - s3) },
    ],
    yield: yieldInfo,
  };
}

// ---------- 2. Yield Criteria (von Mises & Tresca) ----------

/**
 * von Mises equivalent stress from principal stresses (s1, s2, s3 = 0).
 */
export function vonMisesStress(s1, s2, s3 = 0) {
  assertFinite(s1, 's1');
  assertFinite(s2, 's2');
  assertFinite(s3, 's3');
  return Math.sqrt(0.5 * ((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2));
}

/**
 * von Mises equivalent stress directly from 3D stress tensor components.
 */
export function vonMisesFromComponents({ sx, sy, sz = 0, txy = 0, tyz = 0, tzx = 0 }) {
  assertFinite(sx, 'sx');
  assertFinite(sy, 'sy');
  assertFinite(sz, 'sz');
  assertFinite(txy, 'txy');
  assertFinite(tyz, 'tyz');
  assertFinite(tzx, 'tzx');
  return Math.sqrt(
    0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2) +
    3 * (txy * txy + tyz * tyz + tzx * tzx)
  );
}

/**
 * Tresca equivalent stress = 2 * tau_max_abs = max(|s1-s2|, |s2-s3|, |s3-s1|).
 */
export function trescaStress(s1, s2, s3 = 0) {
  assertFinite(s1, 's1');
  assertFinite(s2, 's2');
  assertFinite(s3, 's3');
  return Math.max(Math.abs(s1 - s2), Math.abs(s2 - s3), Math.abs(s3 - s1));
}

/**
 * Combined von Mises & Tresca yield assessment with optional yield strength `Sy`.
 */
export function yieldCriteria({ s1, s2, s3 = 0, Sy = null }) {
  const sigmaVM = vonMisesStress(s1, s2, s3);
  const sigmaTresca = trescaStress(s1, s2, s3);
  const tauMaxAbs = 0.5 * sigmaTresca;
  const stressScale = Math.max(Math.abs(s1), Math.abs(s2), Math.abs(s3), Sy || 0);
  const devTol = stressScale > 0 ? 1e-13 * stressScale : 0;

  let sfVM = null;
  let sfTresca = null;
  let yieldsVM = null;
  let yieldsTresca = null;

  if (Sy !== null && Sy !== undefined) {
    assertPositive(Sy, 'Sy');
    sfVM = sigmaVM > devTol ? Sy / sigmaVM : Infinity;
    sfTresca = sigmaTresca > devTol ? Sy / sigmaTresca : Infinity;
    yieldsVM = sigmaVM >= Sy - 1e-12 * Sy;
    yieldsTresca = sigmaTresca >= Sy - 1e-12 * Sy;
  }

  return {
    sigmaVM,
    sigmaTresca,
    tauMaxAbs,
    Sy,
    sfVM,
    sfTresca,
    yieldsVM,
    yieldsTresca,
    ratioTrescaToVM: sigmaVM > devTol ? sigmaTresca / sigmaVM : 1,
  };
}

/**
 * Sample closed 2D yield envelopes (von Mises ellipse + inscribed Tresca hexagon)
 * in the (sigma_1, sigma_2) principal stress plane for plotting.
 */
export function yieldEnvelopePoints(Sy, nEllipse = 128) {
  assertPositive(Sy, 'Sy');
  const vmX = new Array(nEllipse + 1);
  const vmY = new Array(nEllipse + 1);
  for (let i = 0; i <= nEllipse; i++) {
    const t = (2 * Math.PI * i) / nEllipse;
    const u = Math.SQRT2 * Sy * Math.cos(t);
    const v = Math.sqrt(2 / 3) * Sy * Math.sin(t);
    vmX[i] = (u - v) / Math.SQRT2;
    vmY[i] = (u + v) / Math.SQRT2;
  }
  const trescaX = [Sy, Sy, 0, -Sy, -Sy, 0, Sy];
  const trescaY = [0, Sy, Sy, 0, -Sy, -Sy, 0];

  return {
    vonMises: { x: vmX, y: vmY },
    tresca: { x: trescaX, y: trescaY },
  };
}

// ---------- 3. Torsion (Solid, Hollow Circular & Thin-Walled Bredt-Batho) ----------

/**
 * Polar moment of inertia J [m^4] (or equivalent J_eq for thin-walled closed tube),
 * cross-sectional area A [m^2], outer radius rOuter [m], inner radius rInner [m],
 * and Bredt-Batho parameters (Am, perimeterOverT) where applicable.
 */
export function torsionSectionProperties(section) {
  if (!section || typeof section !== 'object') {
    throw new RangeError('torsionSectionProperties: invalid section object');
  }
  const { type } = section;
  if (type === 'solid-circle') {
    const { D } = section;
    assertPositive(D, 'D');
    const r = D / 2;
    const J = (Math.PI * D ** 4) / 32;
    const area = (Math.PI * D * D) / 4;
    return { type, D, d: 0, rOuter: r, rInner: 0, J, area };
  }
  if (type === 'hollow-circle') {
    const { D, d } = section;
    assertPositive(D, 'D');
    assertFinite(d, 'd');
    if (!(d >= 0 && d < D)) {
      throw new RangeError('torsionSectionProperties(hollow-circle): requires 0 <= d < D');
    }
    const J = (Math.PI * (D ** 4 - d ** 4)) / 32;
    const area = (Math.PI * (D * D - d * d)) / 4;
    return { type, D, d, rOuter: D / 2, rInner: d / 2, J, area };
  }
  if (type === 'thin-rect') {
    const { bm, hm, t } = section;
    assertPositive(bm, 'bm');
    assertPositive(hm, 'hm');
    assertPositive(t, 't');
    if (t >= Math.min(bm, hm)) {
      throw new RangeError('torsionSectionProperties(thin-rect): wall thickness t must be < min(bm, hm)');
    }
    const Am = bm * hm;
    const perimeter = 2 * (bm + hm);
    const integralDsOverT = perimeter / t;
    const J = (4 * Am * Am) / integralDsOverT; // Bredt-Batho equivalent J
    const area = perimeter * t;
    return { type, bm, hm, t, Am, perimeter, integralDsOverT, J, area };
  }
  if (type === 'thin-circle') {
    const { rm, t } = section;
    assertPositive(rm, 'rm');
    assertPositive(t, 't');
    if (t >= 2 * rm) {
      throw new RangeError('torsionSectionProperties(thin-circle): thickness t must be < 2*rm');
    }
    const Am = Math.PI * rm * rm;
    const perimeter = 2 * Math.PI * rm;
    const integralDsOverT = perimeter / t;
    const J = (4 * Am * Am) / integralDsOverT; // = 2 * pi * rm^3 * t
    const area = perimeter * t;
    return { type, rm, t, Am, perimeter, integralDsOverT, J, area };
  }
  throw new RangeError(`torsionSectionProperties: unsupported type "${type}"`);
}

/**
 * Convert transmitted power P [W] and rotational speed rpm [rev/min] to torque T [N·m].
 */
export function torqueFromPower(powerW, rpm) {
  assertFinite(powerW, 'powerW');
  assertPositive(rpm, 'rpm');
  const omega = (2 * Math.PI * rpm) / 60;
  return {
    torque: powerW / omega,
    omega,
  };
}

/**
 * Solve uniform shaft torsion (solid circle, hollow circle, or thin-walled closed Bredt-Batho).
 * Inputs in SI: T [N·m], L [m], G [Pa], Sy [Pa] (optional), section object.
 */
export function solveTorsion({ T, L, G, section, Sy = 250e6 }) {
  assertFinite(T, 'T');
  assertPositive(L, 'L');
  assertPositive(G, 'G');
  if (Sy !== null && Sy !== undefined) assertPositive(Sy, 'Sy');

  const props = torsionSectionProperties(section);
  const absT = Math.abs(T);
  const twistRateRadPerM = T / (G * props.J);
  const phiRad = twistRateRadPerM * L;
  const phiDeg = phiRad * RAD_TO_DEG;

  let tauMax;
  let tauInner = 0;
  let shearFlow = null;
  let radialProfile = null;

  if (props.type === 'solid-circle' || props.type === 'hollow-circle') {
    tauMax = (absT * props.rOuter) / props.J;
    tauInner = (absT * props.rInner) / props.J;
    const nPts = 40;
    const rVals = [];
    const tauVals = [];
    for (let i = 0; i <= nPts; i++) {
      const r = props.rInner + ((props.rOuter - props.rInner) * i) / nPts;
      rVals.push(r);
      tauVals.push((absT * r) / props.J);
    }
    radialProfile = { r: rVals, tau: tauVals };
  } else {
    // Thin-walled closed section (Bredt-Batho)
    shearFlow = absT / (2 * props.Am);
    tauMax = shearFlow / props.t;
    tauInner = tauMax;
  }

  // Pure shear stress state (sx=0, sy=0, txy=tauMax) -> principals (+tauMax, -tauMax, 0)
  const yieldInfo = yieldCriteria({ s1: tauMax, s2: -tauMax, s3: 0, Sy });

  // Mass-savings metric vs solid shaft of same outer diameter D
  let solidRef = null;
  if (props.type === 'hollow-circle') {
    const jSolid = (Math.PI * props.D ** 4) / 32;
    const areaSolid = (Math.PI * props.D * props.D) / 4;
    solidRef = {
      areaRatio: props.area / areaSolid,
      massSavedFraction: 1 - props.area / areaSolid,
      stiffnessRatio: props.J / jSolid,
    };
  }

  // Axial twist distribution along x in [0, L]
  const nX = 40;
  const xArr = [];
  const phiArr = [];
  for (let i = 0; i <= nX; i++) {
    const x = (L * i) / nX;
    xArr.push(x);
    phiArr.push((twistRateRadPerM * x) * RAD_TO_DEG);
  }

  return {
    input: { T, L, G, Sy, section },
    props,
    J: props.J,
    area: props.area,
    tauMax,
    tauInner,
    shearFlow,
    twistRateRadPerM,
    twistRateDegPerM: twistRateRadPerM * RAD_TO_DEG,
    phiRad,
    phiDeg,
    yield: yieldInfo,
    solidRef,
    radialProfile,
    axialProfile: { x: xArr, phiDeg: phiArr },
  };
}

/**
 * Statically indeterminate fixed-fixed torsion shaft with interior applied torque T0
 * at distance `a` from left fixed end (segment 1: length a, G1, J1; segment 2: length b, G2, J2).
 * Returns reaction torques (TA, TB) with TA + TB = T0 and max angle of twist at the load point.
 */
export function solveIndeterminateTorsion({ T0, a, b, G1, J1, G2 = G1, J2 = J1 }) {
  assertFinite(T0, 'T0');
  assertPositive(a, 'a');
  assertPositive(b, 'b');
  assertPositive(G1, 'G1');
  assertPositive(J1, 'J1');
  assertPositive(G2, 'G2');
  assertPositive(J2, 'J2');

  const comp1 = a / (G1 * J1); // torsional compliance of segment 1
  const comp2 = b / (G2 * J2); // torsional compliance of segment 2
  const TA = (T0 * comp2) / (comp1 + comp2);
  const TB = (T0 * comp1) / (comp1 + comp2);
  const phiLoadRad = TA * comp1;

  return {
    TA,
    TB,
    phiLoadRad,
    phiLoadDeg: phiLoadRad * RAD_TO_DEG,
  };
}

// ---------- 4. Combined Loading (Circular Shaft: Axial N + Bending M + Torsion T + Shear V) ----------

/**
 * Compute combined loading stresses on a solid or hollow circular shaft:
 * - Axial force N [N] (+ tension, - compression)
 * - Bending moment M [N·m] (+ creates tension at top fiber A, y = +ro, compression at bottom B, y = -ro)
 * - Torque T [N·m]
 * - Transverse shear force V [N] (adds to torsion at point C, opposes at point D on neutral axis)
 *
 * Evaluates exact stress states, principal stresses, von Mises & Tresca at the 4 critical points
 * A (top), B (bottom), C (neutral axis, shear adds), D (neutral axis, shear subtracts),
 * plus circumferential distribution around angle alpha in [0, 360 deg].
 */
export function solveCombinedLoading({
  N = 0,
  M = 0,
  T = 0,
  V = 0,
  D,
  d = 0,
  Sy = 250e6,
}) {
  assertFinite(N, 'N');
  assertFinite(M, 'M');
  assertFinite(T, 'T');
  assertFinite(V, 'V');
  assertPositive(D, 'D');
  assertFinite(d, 'd');
  if (!(d >= 0 && d < D)) {
    throw new RangeError('solveCombinedLoading: requires 0 <= d < D');
  }
  assertPositive(Sy, 'Sy');

  const ro = D / 2;
  const ri = d / 2;
  const area = (Math.PI * (D * D - d * d)) / 4;
  const I = (Math.PI * (D ** 4 - d ** 4)) / 64;
  const J = 2 * I; // = pi*(D^4 - d^4)/32

  // Individual component stresses [Pa]
  const sigmaAxial = N / area;
  const sigmaBendMax = (M * ro) / I; // signed (+M => tension at top A)
  const tauTorsion = (Math.abs(T) * ro) / J;
  // Exact VQ/(It) at neutral axis for solid & hollow circle:
  // (4V / 3A) * (ro^2 + ro*ri + ri^2) / (ro^2 + ri^2)
  const hollowFactor = (ro * ro + ro * ri + ri * ri) / (ro * ro + ri * ri);
  const tauShearMax = ((4 * Math.abs(V)) / (3 * area)) * hollowFactor;

  // Build 4 critical points around perimeter
  const rawPoints = [
    {
      id: 'A',
      name: 'נקודה A (סיב עליון, y = +r)',
      shortName: 'A (עליון)',
      angleDeg: 90,
      sx: sigmaAxial + sigmaBendMax,
      sy: 0,
      txy: tauTorsion,
    },
    {
      id: 'B',
      name: 'נקודה B (סיב תחתון, y = −r)',
      shortName: 'B (תחתון)',
      angleDeg: 270,
      sx: sigmaAxial - sigmaBendMax,
      sy: 0,
      txy: tauTorsion,
    },
    {
      id: 'C',
      name: 'נקודה C (ציר נייטרלי, גזירה מצטברת)',
      shortName: 'C (נייטרלי +)',
      angleDeg: 0,
      sx: sigmaAxial,
      sy: 0,
      txy: tauTorsion + tauShearMax,
    },
    {
      id: 'D',
      name: 'נקודה D (ציר נייטרלי, גזירה מתחסרת)',
      shortName: 'D (נייטרלי −)',
      angleDeg: 180,
      sx: sigmaAxial,
      sy: 0,
      txy: tauTorsion - tauShearMax,
    },
  ];

  const points = rawPoints.map((pt) => {
    const analysis = planeStressAnalysis({ sx: pt.sx, sy: pt.sy, txy: pt.txy, Sy });
    return {
      ...pt,
      sigma1: analysis.sigma1,
      sigma2: analysis.sigma2,
      tauMaxAbs: analysis.tauMaxAbs,
      sigmaVM: analysis.yield.sigmaVM,
      sigmaTresca: analysis.yield.sigmaTresca,
      sfVM: analysis.yield.sfVM,
      sfTresca: analysis.yield.sfTresca,
      yieldsVM: analysis.yield.yieldsVM,
      yieldsTresca: analysis.yield.yieldsTresca,
      analysis,
    };
  });

  // Identify governing critical point among the 4 classic points (A, B, C, D)
  let criticalPoint = points[0];
  let criticalPointTresca = points[0];
  for (const pt of points) {
    if (pt.sigmaVM > criticalPoint.sigmaVM) criticalPoint = pt;
    if (pt.sigmaTresca > criticalPointTresca.sigmaTresca) criticalPointTresca = pt;
  }

  // Circumferential profile around alpha in [0, 360] deg (y = ro * sin(alpha))
  const evalRimVM2 = (rad) => {
    const sx = sigmaAxial + sigmaBendMax * Math.sin(rad);
    const tau = tauTorsion + tauShearMax * Math.cos(rad);
    return sx * sx + 3 * tau * tau;
  };

  const nAlpha = 72;
  const alphaDeg = [];
  const sigmaProfile = [];
  const tauProfile = [];
  const vmProfile = [];
  for (let i = 0; i <= nAlpha; i++) {
    const deg = (360 * i) / nAlpha;
    const rad = deg * DEG_TO_RAD;
    const sx = sigmaAxial + sigmaBendMax * Math.sin(rad);
    // Elementary tangential transverse shear variation along rim: peak at NA (cos=±1), zero at top/bottom (cos=0)
    const tau = tauTorsion + tauShearMax * Math.cos(rad);
    const vm = Math.sqrt(sx * sx + 3 * tau * tau);
    alphaDeg.push(deg);
    sigmaProfile.push(sx);
    tauProfile.push(tau);
    vmProfile.push(vm);
  }

  // Exact continuous circumferential maximum over alpha in [0, 2*pi):
  // when bending M, torsion T, and transverse shear V act together, the true rim
  // von Mises peak can occur at an intermediate angle alpha* not in {A, B, C, D}.
  const phiInv = (Math.sqrt(5) - 1) / 2;
  let bestRad = criticalPoint.angleDeg * DEG_TO_RAD;
  let bestVM2 = evalRimVM2(bestRad);
  const stepRad = (2 * Math.PI) / nAlpha;
  for (let i = 0; i < nAlpha; i++) {
    const prev = vmProfile[(i - 1 + nAlpha) % nAlpha];
    const cur = vmProfile[i];
    const next = vmProfile[(i + 1) % nAlpha];
    if (cur >= prev && cur >= next) {
      let lo = (i - 1) * stepRad;
      let hi = (i + 1) * stepRad;
      let c = hi - phiInv * (hi - lo);
      let dPt = lo + phiInv * (hi - lo);
      let fc = evalRimVM2(c);
      let fd = evalRimVM2(dPt);
      for (let it = 0; it < 52; it++) {
        if (fc < fd) {
          lo = c;
          c = dPt;
          fc = fd;
          dPt = lo + phiInv * (hi - lo);
          fd = evalRimVM2(dPt);
        } else {
          hi = dPt;
          dPt = c;
          fd = fc;
          c = hi - phiInv * (hi - lo);
          fc = evalRimVM2(c);
        }
      }
      const midRad = 0.5 * (lo + hi);
      const midVal = evalRimVM2(midRad);
      if (midVal > bestVM2) {
        bestVM2 = midVal;
        bestRad = midRad;
      }
    }
  }
  const normBestDeg = (((bestRad * RAD_TO_DEG) % 360) + 360) % 360;
  const rimSx = sigmaAxial + sigmaBendMax * Math.sin(bestRad);
  const rimTxy = tauTorsion + tauShearMax * Math.cos(bestRad);
  const rimAnalysis = planeStressAnalysis({ sx: rimSx, sy: 0, txy: rimTxy, Sy });
  const rimMax = {
    alphaDeg: normBestDeg,
    sx: rimSx,
    sy: 0,
    txy: rimTxy,
    sigma1: rimAnalysis.sigma1,
    sigma2: rimAnalysis.sigma2,
    tauMaxAbs: rimAnalysis.tauMaxAbs,
    sigmaVM: rimAnalysis.yield.sigmaVM,
    sigmaTresca: rimAnalysis.yield.sigmaTresca,
    sfVM: rimAnalysis.yield.sfVM,
    sfTresca: rimAnalysis.yield.sfTresca,
    yieldsVM: rimAnalysis.yield.yieldsVM,
    yieldsTresca: rimAnalysis.yield.yieldsTresca,
    exceedsFourPoints: rimAnalysis.yield.sigmaVM > criticalPoint.sigmaVM * (1 + 1e-6),
    analysis: rimAnalysis,
  };

  return {
    input: { N, M, T, V, D, d, Sy },
    geometry: { D, d, ro, ri, area, I, J, hollowFactor },
    components: {
      sigmaAxial,
      sigmaBendMax,
      tauTorsion,
      tauShearMax,
    },
    points,
    criticalPoint,
    criticalPointTresca,
    rimMax,
    profile: { alphaDeg, sigma: sigmaProfile, tau: tauProfile, vm: vmProfile },
  };
}

// ---------- 5. Column Buckling (Euler + Johnson Parabolic + Secant Eccentric) ----------

/**
 * Compute column cross-section area A [m^2], strong/weak moments of inertia Ix, Iy [m^4],
 * governing minimum inertia Imin, minimum radius of gyration rMin [m], and outer fiber distance c [m].
 */
export function columnSectionProperties(section) {
  if (!section || typeof section !== 'object') {
    throw new RangeError('columnSectionProperties: invalid section object');
  }
  const { type } = section;
  if (type === 'rect') {
    const { b, h } = section;
    assertPositive(b, 'b');
    assertPositive(h, 'h');
    const area = b * h;
    const Ix = (b * h ** 3) / 12;
    const Iy = (h * b ** 3) / 12;
    const Imin = Math.min(Ix, Iy);
    const Imax = Math.max(Ix, Iy);
    const cMin = 0.5 * Math.min(b, h); // outer fiber along weak buckling axis
    const rMin = Math.sqrt(Imin / area);
    return { type, area, Ix, Iy, Imin, Imax, cMin, rMin, weakAxis: Ix <= Iy ? 'x' : 'y' };
  }
  if (type === 'circle') {
    const { d } = section;
    assertPositive(d, 'd');
    const area = (Math.PI * d * d) / 4;
    const I = (Math.PI * d ** 4) / 64;
    const rMin = d / 4;
    return { type, area, Ix: I, Iy: I, Imin: I, Imax: I, cMin: d / 2, rMin, weakAxis: 'symmetric' };
  }
  if (type === 'hollow-circle') {
    const { D, d } = section;
    assertPositive(D, 'D');
    assertFinite(d, 'd');
    if (!(d >= 0 && d < D)) {
      throw new RangeError('columnSectionProperties(hollow-circle): requires 0 <= d < D');
    }
    const area = (Math.PI * (D * D - d * d)) / 4;
    const I = (Math.PI * (D ** 4 - d ** 4)) / 64;
    const rMin = Math.sqrt(I / area);
    return { type, area, Ix: I, Iy: I, Imin: I, Imax: I, cMin: D / 2, rMin, weakAxis: 'symmetric' };
  }
  if (type === 'i-beam') {
    const { B, H, tw, tf } = section;
    assertPositive(B, 'B');
    assertPositive(H, 'H');
    assertPositive(tw, 'tw');
    assertPositive(tf, 'tf');
    if (tw >= B || 2 * tf >= H) {
      throw new RangeError('columnSectionProperties(i-beam): invalid flange/web dimensions');
    }
    const hw = H - 2 * tf;
    const area = B * H - (B - tw) * hw;
    const Ix = (B * H ** 3 - (B - tw) * hw ** 3) / 12;
    const Iy = (2 * tf * B ** 3 + hw * tw ** 3) / 12;
    const Imin = Math.min(Ix, Iy);
    const Imax = Math.max(Ix, Iy);
    const cMin = Iy <= Ix ? B / 2 : H / 2;
    const rMin = Math.sqrt(Imin / area);
    return { type, area, Ix, Iy, Imin, Imax, cMin, rMin, weakAxis: Iy <= Ix ? 'y' : 'x' };
  }
  if (type === 'custom') {
    const { area, Imin, cMin = null } = section;
    assertPositive(area, 'area');
    assertPositive(Imin, 'Imin');
    if (cMin !== null && cMin !== undefined) assertPositive(cMin, 'cMin');
    const rMin = Math.sqrt(Imin / area);
    return { type, area, Ix: Imin, Iy: Imin, Imin, Imax: Imin, cMin: cMin ?? rMin, rMin, weakAxis: 'min' };
  }
  throw new RangeError(`columnSectionProperties: unsupported type "${type}"`);
}

/**
 * Solve column buckling (Euler elastic, Johnson intermediate parabolic, yield limit,
 * and optional Secant formula for eccentric load e > 0).
 */
export function solveColumnBuckling({
  L,
  E = 200e9,
  Sy = 250e6,
  endCondition = 'pinned-pinned',
  K: customK = null,
  section,
  appliedLoad = 0,
  eccentricity = 0,
}) {
  assertPositive(L, 'L');
  assertPositive(E, 'E');
  assertPositive(Sy, 'Sy');
  assertFinite(appliedLoad, 'appliedLoad');
  assertFinite(eccentricity, 'eccentricity');
  if (appliedLoad < 0) throw new RangeError('appliedLoad must be >= 0');
  if (eccentricity < 0) throw new RangeError('eccentricity must be >= 0');

  const matchedEc = BUCKLING_END_CONDITIONS.find((e) => e.id === endCondition);
  if (!matchedEc && (customK === null || customK === undefined)) {
    throw new RangeError(`solveColumnBuckling: unsupported endCondition "${endCondition}"`);
  }
  const ecEntry = matchedEc || {
    id: endCondition || 'custom',
    name: `מותאם אישית (K = ${customK})`,
    shortName: 'מותאם',
    K: customK,
    exactK: customK,
    description: 'מקדם אורך אפקטיבי מותאם אישית.',
  };
  const K = customK !== null && customK !== undefined ? customK : ecEntry.K;
  assertPositive(K, 'K');

  const props = columnSectionProperties(section);
  const Le = K * L;
  const slenderness = Le / props.rMin;

  // Critical slenderness ratios
  const lambdaYield = Math.PI * Math.sqrt(E / Sy); // Euler == Sy
  const lambdaC = Math.sqrt((2 * Math.PI * Math.PI * E) / Sy); // Johnson-Euler smooth tangent (sigma = Sy/2)

  // Euler elastic buckling
  const PcrEuler = (Math.PI * Math.PI * E * props.Imin) / (Le * Le);
  const sigmaCrEuler = PcrEuler / props.area; // = pi^2 * E / slenderness^2

  // Johnson parabolic intermediate column formula (valid for slenderness < lambdaC)
  const isSlender = slenderness >= lambdaC;
  const sigmaCrJohnson = isSlender
    ? sigmaCrEuler
    : Sy * (1 - (Sy * slenderness * slenderness) / (4 * Math.PI * Math.PI * E));
  const PcrJohnson = sigmaCrJohnson * props.area;

  // Simple Euler-capped-by-yield reference
  const sigmaCrEulerCapped = Math.min(sigmaCrEuler, Sy);
  const PcrEulerCapped = sigmaCrEulerCapped * props.area;

  // Pure compressive yield load
  const Pyield = Sy * props.area;

  // Applied load evaluation
  const sigmaApplied = appliedLoad / props.area;
  const sfEuler = appliedLoad > EPS ? PcrEuler / appliedLoad : Infinity;
  const sfDesign = appliedLoad > EPS ? PcrJohnson / appliedLoad : Infinity;
  const sfYield = appliedLoad > EPS ? Pyield / appliedLoad : Infinity;

  // Secant formula for eccentric loading (valid strictly below PcrEuler)
  let secant = null;
  if (eccentricity > 0 && appliedLoad > 0) {
    const eccRatio = (eccentricity * props.cMin) / (props.rMin * props.rMin);
    if (appliedLoad < PcrEuler * (1 - 1e-9)) {
      const arg = (Le / (2 * props.rMin)) * Math.sqrt(appliedLoad / (E * props.area));
      const secVal = 1 / Math.cos(arg);
      const sigmaMaxSecant = sigmaApplied * (1 + eccRatio * secVal);
      const vMax = eccentricity * (secVal - 1);
      secant = {
        eccRatio,
        argRad: arg,
        sigmaMax: sigmaMaxSecant,
        vMax,
        sfYield: sigmaMaxSecant > 0 ? Sy / sigmaMaxSecant : Infinity,
        yields: sigmaMaxSecant >= Sy - 1e-12 * Sy,
        buckled: false,
      };
    } else {
      secant = {
        eccRatio,
        argRad: Math.PI / 2,
        sigmaMax: Infinity,
        vMax: Infinity,
        sfYield: 0,
        yields: true,
        buckled: true,
      };
    }
  }

  const isConcentricSafe = appliedLoad <= PcrJohnson;
  const isSafe = isConcentricSafe && !(secant && secant.yields);

  return {
    input: { L, E, Sy, endCondition: ecEntry.id, K, appliedLoad, eccentricity, section },
    endCondition: ecEntry,
    K,
    Le,
    props,
    slenderness,
    lambdaYield,
    lambdaC,
    regime: isSlender ? 'euler' : 'johnson',
    PcrEuler,
    sigmaCrEuler,
    PcrJohnson,
    sigmaCrJohnson,
    PcrDesign: PcrJohnson,
    sigmaCrDesign: sigmaCrJohnson,
    PcrEulerCapped,
    sigmaCrEulerCapped,
    Pyield,
    sigmaApplied,
    sfEuler,
    sfDesign,
    sfYield,
    isConcentricSafe,
    isSafe,
    secant,
  };
}

/**
 * Sample Euler hyperbola & Johnson parabola critical stress curves vs slenderness ratio lambda.
 */
export function bucklingCurveSamples({ E, Sy, lambdaMax = null, nPoints = 160 }) {
  assertPositive(E, 'E');
  assertPositive(Sy, 'Sy');
  const lambdaC = Math.sqrt((2 * Math.PI * Math.PI * E) / Sy);
  const maxLam = lambdaMax || Math.max(200, Math.ceil(lambdaC * 1.9));

  const lambdas = [];
  const eulerStress = [];
  const johnsonStress = [];
  const designStress = [];

  const lamStartEuler = Math.max(5, Math.PI * Math.sqrt(E / (Sy * 1.35)));
  const eulerLam = [];
  for (let i = 0; i <= nPoints; i++) {
    const lam = (maxLam * i) / nPoints;
    lambdas.push(lam);
    const jVal =
      lam <= lambdaC
        ? Sy * (1 - (Sy * lam * lam) / (4 * Math.PI * Math.PI * E))
        : NaN;
    johnsonStress.push(jVal);

    const eVal = lam >= lamStartEuler ? (Math.PI * Math.PI * E) / (lam * lam) : NaN;
    eulerLam.push(lam);
    eulerStress.push(eVal);

    designStress.push(lam <= lambdaC ? jVal : (Math.PI * Math.PI * E) / (lam * lam));
  }

  return {
    lambdaC,
    lambdaYield: Math.PI * Math.sqrt(E / Sy),
    maxLam,
    lambdas,
    eulerStress,
    johnsonStress,
    designStress,
  };
}

/**
 * Evaluate normalized buckled mode shape y(xi) in [0, 1] for xi = x/L in [0, 1].
 */
export function bucklingModeShape(endCondition, nPoints = 60) {
  const xi = [];
  const disp = [];
  const lamFP = 4.493409457909064;

  let maxAbs = 0;
  for (let i = 0; i <= nPoints; i++) {
    const t = i / nPoints;
    xi.push(t);
    let y;
    if (endCondition === 'fixed-free') {
      y = 1 - Math.cos((Math.PI * t) / 2);
    } else if (endCondition === 'fixed-fixed') {
      y = 0.5 * (1 - Math.cos(2 * Math.PI * t));
    } else if (endCondition === 'fixed-pinned') {
      y = Math.sin(lamFP * t) - lamFP * Math.cos(lamFP * t) + lamFP * (1 - t);
    } else {
      // pinned-pinned
      y = Math.sin(Math.PI * t);
    }
    disp.push(y);
    if (Math.abs(y) > maxAbs) maxAbs = Math.abs(y);
  }
  const scale = maxAbs > EPS ? 1 / maxAbs : 1;
  return { xi, disp: disp.map((v) => v * scale) };
}

// ---------- 6. Presets ----------

export const MOHR_PRESETS = [
  {
    id: 'general-plane',
    name: 'מאמץ מישורי כללי',
    description: 'מתיחה ב-x, לחיצה ב-y וגזירה — מקרה הייחוס הקלאסי',
    sx: 80,
    sy: -40,
    txy: 30,
    thetaDeg: 0,
    Sy: 250,
  },
  {
    id: 'pure-shear',
    name: 'גזירה טהורה (Pure Shear)',
    description: 'τ = 100 MPa — מדגים σ_vM = √3·τ מול σ_Tr = 2·τ',
    sx: 0,
    sy: 0,
    txy: 100,
    thetaDeg: 45,
    Sy: 250,
  },
  {
    id: 'equal-sign-biaxial',
    name: 'מתיחה דו-צירית (מלכודת 3D)',
    description: 'σ₁ > σ₂ > 0: הגזירה המרבית המוחלטת היא מחוץ למישור σ₁/2 > R!',
    sx: 150,
    sy: 90,
    txy: 25,
    thetaDeg: 0,
    Sy: 250,
  },
  {
    id: 'pressure-vessel',
    name: 'מכל לחץ דק-דופן',
    description: 'יחס 2:1 בין מאמץ היקפי (140) למאמץ צירי (70 MPa)',
    sx: 140,
    sy: 70,
    txy: 0,
    thetaDeg: 30,
    Sy: 250,
  },
  {
    id: 'uniaxial-tension',
    name: 'מתיחה חד-צירית',
    description: 'σ_x = 180 MPa: זווית גזירה מרבית 45°',
    sx: 180,
    sy: 0,
    txy: 0,
    thetaDeg: 45,
    Sy: 250,
  },
];

export const TORSION_PRESETS = [
  {
    id: 'solid-drive',
    name: 'גל הנעה מלא (פלדה)',
    T: 1800,
    L: 1.5,
    G: 77e9,
    Sy: 250e6,
    section: { type: 'solid-circle', D: 0.05 },
  },
  {
    id: 'hollow-aero',
    name: 'צינור פיתול חלול (חיסכון משקל)',
    T: 2400,
    L: 2.0,
    G: 77e9,
    Sy: 415e6,
    section: { type: 'hollow-circle', D: 0.06, d: 0.044 },
  },
  {
    id: 'thin-box',
    name: 'פרופיל מלבני דק-דופן (Bredt-Batho)',
    T: 3200,
    L: 2.5,
    G: 26e9,
    Sy: 276e6,
    section: { type: 'thin-rect', bm: 0.08, hm: 0.05, t: 0.004 },
  },
];

export const COMBINED_PRESETS = [
  {
    id: 'shaft-bend-torsion',
    name: 'גל מנוע (כפיפה + פיתול)',
    N: 0,
    M: 1200,
    T: 1600,
    V: 0,
    D: 0.05,
    d: 0,
    Sy: 250e6,
  },
  {
    id: 'full-combined',
    name: 'העמסה משולבת מלאה (N+M+T+V)',
    N: 45e3,
    M: 900,
    T: 1400,
    V: 22e3,
    D: 0.055,
    d: 0,
    Sy: 250e6,
  },
  {
    id: 'hollow-crank',
    name: 'צינור חלול תחת לחיצה, כפיפה ופיתול',
    N: -60e3,
    M: 1500,
    T: 2000,
    V: 15e3,
    D: 0.065,
    d: 0.045,
    Sy: 415e6,
  },
  {
    id: 'shear-governed',
    name: 'גזירה רוחבית + פיתול (נקודה C קריטית)',
    N: 0,
    M: 120,
    T: 900,
    V: 48e3,
    D: 0.045,
    d: 0,
    Sy: 250e6,
  },
];

export const BUCKLING_PRESETS = [
  {
    id: 'slender-pinned',
    name: 'עמוד תמיר (פרק–פרק, אוילר)',
    L: 3.0,
    E: 200e9,
    Sy: 250e6,
    endCondition: 'pinned-pinned',
    section: { type: 'circle', d: 0.05 },
    appliedLoad: 50e3,
    eccentricity: 0,
  },
  {
    id: 'flagpole-cantilever',
    name: 'תורן זיזי (ריתום–חופשי, K=2)',
    L: 2.5,
    E: 69e9,
    Sy: 276e6,
    endCondition: 'fixed-free',
    section: { type: 'hollow-circle', D: 0.07, d: 0.056 },
    appliedLoad: 12e3,
    eccentricity: 0,
  },
  {
    id: 'ibeam-weak-axis',
    name: 'פרופיל I — מלכודת ציר חלש (Iy ≪ Ix)',
    L: 4.5,
    E: 200e9,
    Sy: 250e6,
    endCondition: 'fixed-pinned',
    section: { type: 'i-beam', B: 0.1, H: 0.2, tw: 0.008, tf: 0.012 },
    appliedLoad: 260e3,
    eccentricity: 0,
  },
  {
    id: 'intermediate-johnson',
    name: 'עמוד ביניים (פרבולת ג׳ונסון)',
    L: 1.4,
    E: 200e9,
    Sy: 250e6,
    endCondition: 'fixed-fixed',
    section: { type: 'rect', b: 0.04, h: 0.06 },
    appliedLoad: 320e3,
    eccentricity: 0,
  },
];

// ---------- 7. Pure Hebrew Step-by-Step Derivation Builders ----------

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

export function buildMohrSteps(res) {
  const { sx, sy, txy, thetaDeg, Sy } = res.input;
  const steps = [
    {
      title: 'מרכז ורדיוס מעגל מור (מאמץ ממוצע וגזירה מרבית במישור)',
      explanation: 'מחשבים את מרכז המעגל על ציר המאמץ הנורמלי ואת רדיוס המעגל השווה למאמץ הגזירה המרבי במישור xy.',
      formula:
        `σ_avg = (σ_x + σ_y)/2 = (${fmt(sx)} + (${fmt(sy)}))/2 = ${fmt(res.sigmaAvg)} MPa\n` +
        `R = τ_max,in = √[((σ_x − σ_y)/2)² + τ_xy²] = √[(${fmt(0.5 * (sx - sy))})² + (${fmt(txy)})²] = ${fmt(res.radius)} MPa`,
      result: `C = ${fmt(res.sigmaAvg)} MPa ,  R = ${fmt(res.radius)} MPa`,
    },
    {
      title: 'מאמצים ראשיים במישור וזווית ראשית θ_p1',
      explanation: 'המאמצים הראשיים מתקבלים בקצות המעגל (כאשר מאמץ הגזירה מתאפס). הזווית θ_p1 מודדת סיבוב נגד כיוון השעון מציר x אל כיוון σ₁.',
      formula:
        `σ₁ = σ_avg + R = ${fmt(res.sigmaAvg)} + ${fmt(res.radius)} = ${fmt(res.sigma1)} MPa\n` +
        `σ₂ = σ_avg − R = ${fmt(res.sigmaAvg)} − ${fmt(res.radius)} = ${fmt(res.sigma2)} MPa\n` +
        `θ_p1 = ½·atan2(2·τ_xy, σ_x − σ_y) = ${fmt(res.thetaP1Deg)}°   (θ_p2 = ${fmt(res.thetaP2Deg)}°)`,
      result: `σ₁ = ${fmt(res.sigma1)} MPa ,  σ₂ = ${fmt(res.sigma2)} MPa ,  θ_p1 = ${fmt(res.thetaP1Deg)}°`,
    },
    {
      title: 'בדיקה תלת-ממדית (σ₃ = 0) ומאמץ גזירה מרבי מוחלט',
      explanation: res.is3DShearGoverning
        ? 'מכיוון של-σ₁ ו-σ₂ יש אותו סימן, המעגל הגדול ביותר בתלת-ממד מחבר את הקיצון עם σ₃ = 0 — לכן הגזירה המוחלטת גדולה מ-R!'
        : 'מכיוון ש-σ₁ ו-σ₂ הפוכים בסימנם (או אחד מהם אפס), המעגל במישור הוא הגדול ביותר ולכן τ_max,abs = R.',
      formula:
        `(σ_I, σ_II, σ_III) = (${fmt(res.sI)}, ${fmt(res.sII)}, ${fmt(res.sIII)}) MPa\n` +
        `τ_max,abs = (σ_I − σ_III)/2 = (${fmt(res.sI)} − (${fmt(res.sIII)}))/2 = ${fmt(res.tauMaxAbs)} MPa`,
      result: `τ_max,abs = ${fmt(res.tauMaxAbs)} MPa`,
    },
    {
      title: `טרנספורמציית מאמצים בזווית θ = ${fmt(thetaDeg)}°`,
      explanation: 'הצבת הזווית הנבחרת בנוסחאות הטרנספורמציה של קושי נותנת את רכיבי המאמץ על הפאות המסובבות (x′, y′).',
      formula:
        `σ_x′ = ${fmt(res.sigmaAvg)} + (${fmt(0.5 * (sx - sy))})·cos(${fmt(2 * thetaDeg)}°) + (${fmt(txy)})·sin(${fmt(2 * thetaDeg)}°) = ${fmt(res.transformed.sx)} MPa\n` +
        `σ_y′ = ${fmt(res.transformed.sy)} MPa   |   τ_x′y′ = ${fmt(res.transformed.txy)} MPa`,
      result: `(σ_x′, σ_y′, τ_x′y′) = (${fmt(res.transformed.sx)}, ${fmt(res.transformed.sy)}, ${fmt(res.transformed.txy)}) MPa`,
    },
  ];

  if (Sy !== null && Sy !== undefined) {
    const y = res.yield;
    steps.push({
      title: 'קריטריוני כניעה: פון-מיזס (von Mises) וטרסקה (Tresca)',
      explanation: 'משווים את המאמץ השקול לחוזק הכניעה S_y. טרסקה שמרני יותר מפון-מיזס (עד 15.5% בגזירה טהורה).',
      formula:
        `σ_vM = √(σ₁² − σ₁σ₂ + σ₂²) = ${fmt(y.sigmaVM)} MPa   ⇒   SF_vM = S_y / σ_vM = ${fmt(y.sfVM)}\n` +
        `σ_Tr = σ_I − σ_III = 2·τ_max,abs = ${fmt(y.sigmaTresca)} MPa   ⇒   SF_Tr = S_y / σ_Tr = ${fmt(y.sfTresca)}`,
      result: `SF_vM = ${fmt(y.sfVM)} (${y.yieldsVM ? 'כניעה!' : 'בטוח'}) • SF_Tr = ${fmt(y.sfTresca)} (${y.yieldsTresca ? 'כניעה!' : 'בטוח'})`,
    });
  }

  return steps;
}

export function buildTorsionSteps(res) {
  const { T, L, G, Sy } = res.input;
  const p = res.props;
  const isThin = p.type === 'thin-rect' || p.type === 'thin-circle';

  const geomFormula =
    p.type === 'solid-circle'
      ? `J = π·D⁴ / 32 = π·(${fmt(p.D * 1e2)} cm)⁴ / 32 = ${fmt(p.J * 1e8)} cm⁴`
      : p.type === 'hollow-circle'
        ? `J = π·(D⁴ − d⁴) / 32 = π·((${fmt(p.D * 1e2)} cm)⁴ − (${fmt(p.d * 1e2)} cm)⁴) / 32 = ${fmt(p.J * 1e8)} cm⁴`
        : `A_m = ${fmt(p.Am * 1e6)} mm² ,  ∮ds/t = ${fmt(p.integralDsOverT)}\nJ_eq = 4·A_m² / (∮ds/t) = ${fmt(p.J * 1e8)} cm⁴`;

  const stressFormula = isThin
    ? `q = |T| / (2·A_m) = ${fmt(res.shearFlow / 1e3)} kN/m\nτ = q / t = |T| / (2·t·A_m) = ${fmt(res.tauMax / 1e6)} MPa`
    : `τ_max = |T|·r_o / J = ${fmt(Math.abs(T))} · ${fmt(p.rOuter)} / ${fmt(p.J)} = ${fmt(res.tauMax / 1e6)} MPa` +
      (p.type === 'hollow-circle' ? `\nτ_min(r_i) = |T|·r_i / J = ${fmt(res.tauInner / 1e6)} MPa` : '');

  return [
    {
      title: isThin ? 'חישוב שטח כלוא A_m ומומנט אינרציה פולארי שקול (Bredt-Batho)' : 'חישוב מומנט האינרציה הפולארי J',
      explanation: isThin
        ? 'בחתך סגור דק-דופן זרימת הגזירה q קבועה לאורך הדופן, והשטח הכלוא ע״י קו האמצע A_m קובע את קשיחות הפיתול.'
        : 'מומנט האינרציה הפולארי J מודד את התנגדות החתך העגול לפיתול.',
      formula: geomFormula,
      result: `J = ${fmt(p.J * 1e8)} cm⁴ = ${fmt(p.J)} m⁴`,
    },
    {
      title: 'חישוב מאמץ הגזירה המרבי τ_max',
      explanation: isThin
        ? 'מאמץ הגזירה אחיד בקירוב לרוחב עובי הדופן t.'
        : 'המאמץ גדל לינארית עם הרדיוס r ומגיע לשיאו על ההיקף החיצוני r = D/2.',
      formula: stressFormula,
      result: `τ_max = ${fmt(res.tauMax / 1e6)} MPa`,
    },
    {
      title: 'חישוב זווית הפיתול הכוללת φ',
      explanation: 'זווית הפיתול יחסית למומנט ולאורך המוט והפוכה לקשיחות הפיתול GJ.',
      formula:
        `φ = T·L / (G·J) = (${fmt(T)} · ${fmt(L)}) / (${fmt(G / 1e9)}×10⁹ · ${fmt(p.J)})\n` +
        `φ = ${fmt(res.phiRad)} rad = ${fmt(res.phiDeg)}°   (θ′ = ${fmt(res.twistRateDegPerM)} °/m)`,
      result: `φ = ${fmt(res.phiDeg)}° (${fmt(res.phiRad * 1e3)} mrad)`,
    },
    {
      title: 'בדיקת כניעה בגזירה טהורה (פון-מיזס וטרסקה)',
      explanation: 'פיתול טהור יוצר מצב של גזירה טהורה (σ₁ = +τ, σ₂ = −τ, σ₃ = 0), ולכן σ_vM = √3·τ ו-σ_Tr = 2·τ.',
      formula:
        `σ_vM = √3·τ_max = ${fmt(res.yield.sigmaVM / 1e6)} MPa  ⇒  SF_vM = ${fmt(res.yield.sfVM)}\n` +
        `σ_Tr = 2·τ_max = ${fmt(res.yield.sigmaTresca / 1e6)} MPa  ⇒  SF_Tr = ${fmt(res.yield.sfTresca)}   (S_y = ${fmt(Sy / 1e6)} MPa)`,
      result: `SF_vM = ${fmt(res.yield.sfVM)} | SF_Tr = ${fmt(res.yield.sfTresca)}`,
    },
  ];
}

export function buildCombinedSteps(res) {
  const { N, M, T, V, D, d, Sy } = res.input;
  const g = res.geometry;
  const c = res.components;
  const cp = res.criticalPoint;

  return [
    {
      title: 'תכונות גיאומטריות של חתך הגל',
      explanation: d > 0 ? 'חתך עגול חלול (D, d): מומנט האינרציה הפולארי שווה תמיד ל-2I.' : 'חתך עגול מלא בקוטר D: J = 2I.',
      formula:
        `A = ${fmt(g.area * 1e6)} mm² ,  I = ${fmt(g.I * 1e8)} cm⁴ ,  J = 2I = ${fmt(g.J * 1e8)} cm⁴`,
      result: `r_o = ${fmt(g.ro * 1e3)} mm ,  I = ${fmt(g.I * 1e8)} cm⁴`,
    },
    {
      title: 'פירוק מאמצים לפי עקרון הסופרפוזיציה',
      explanation: 'מחשבים בנפרד את המאמץ מכל עומס (צירי, כפיפה, פיתול וגזירה רוחבית בציר הנייטרלי).',
      formula:
        `σ_axial = N/A = ${fmt(N / 1e3)} kN / ${fmt(g.area * 1e6)} mm² = ${fmt(c.sigmaAxial / 1e6)} MPa\n` +
        `σ_bend,max = M·r_o/I = ${fmt(M)}·${fmt(g.ro)} / ${fmt(g.I)} = ${fmt(c.sigmaBendMax / 1e6)} MPa\n` +
        `τ_torsion = |T|·r_o/J = ${fmt(c.tauTorsion / 1e6)} MPa\n` +
        `τ_shear,NA = (4|V|/3A)·f_h = ${fmt(c.tauShearMax / 1e6)} MPa`,
      result: `σ_N=${fmt(c.sigmaAxial / 1e6)}, σ_M=${fmt(c.sigmaBendMax / 1e6)}, τ_T=${fmt(c.tauTorsion / 1e6)}, τ_V=${fmt(c.tauShearMax / 1e6)} MPa`,
    },
    {
      title: 'השוואת 4 הנקודות הקריטיות על ההיקף (A, B, C, D)',
      explanation: 'בסיבים הקיצוניים A, B מאמץ הכפיפה מרבי וגזירה רוחבית מתאפסת; בציר הנייטרלי C, D הכפיפה מתאפסת והגזירה הרוחבית מתווספת/מתחסרת מהפיתול.',
      formula: res.points
        .map(
          (pt) =>
            `${pt.id}: σ_x=${fmt(pt.sx / 1e6)} MPa, τ=${fmt(pt.txy / 1e6)} MPa ⇒ σ_vM=${fmt(pt.sigmaVM / 1e6)} MPa (SF=${fmt(pt.sfVM)})`
        )
        .join('\n'),
      result: `נקודה קריטית: ${cp.shortName} (σ_vM = ${fmt(cp.sigmaVM / 1e6)} MPa)`,
    },
    {
      title: `מאמצים ראשיים ומקדמי ביטחון בנקודה הקריטית ${cp.id}`,
      explanation:
        res.rimMax && res.rimMax.exceedsFourPoints
          ? `מפעילים מעגל מור וקריטריוני כניעה על טנזור המאמץ בנקודה הקריטית ביותר. שים לב כי השיא ההיקפי הרציף מתקבל בזווית α* = ${fmt(res.rimMax.alphaDeg, 3)}°.`
          : 'מפעילים מעגל מור וקריטריוני כניעה על טנזור המאמץ בנקודה הקריטית ביותר.',
      formula:
        `σ₁,₂ = σ_x/2 ± √[(σ_x/2)² + τ²] = ${fmt(cp.sigma1 / 1e6)} MPa , ${fmt(cp.sigma2 / 1e6)} MPa\n` +
        `σ_vM = √(σ_x² + 3τ²) = ${fmt(cp.sigmaVM / 1e6)} MPa  ⇒  SF_vM = ${fmt(cp.sfVM)}\n` +
        `σ_Tr = σ_I − σ_III = ${fmt(cp.sigmaTresca / 1e6)} MPa  ⇒  SF_Tr = ${fmt(cp.sfTresca)}  (S_y = ${fmt(Sy / 1e6)} MPa)` +
        (res.rimMax && res.rimMax.exceedsFourPoints
          ? `\nmax(α* = ${fmt(res.rimMax.alphaDeg, 3)}°): σ_vM = ${fmt(res.rimMax.sigmaVM / 1e6)} MPa (SF_vM = ${fmt(res.rimMax.sfVM)})`
          : ''),
      result: `SF_vM = ${fmt(cp.sfVM)}  |  SF_Tr = ${fmt(cp.sfTresca)}`,
    },
  ];
}

export function buildBucklingSteps(res) {
  const { L, E, Sy, appliedLoad, eccentricity } = res.input;
  const p = res.props;
  const steps = [
    {
      title: 'זיהוי הציר החלש (I_min) ורדיוס האינרציה המינימלי (r_min)',
      explanation: 'עמוד תמיד קורס סביב הציר בעל מומנט האינרציה הקטן ביותר I_min (למשל ציר y החלש בפרופיל I או במלבן צר).',
      formula:
        `A = ${fmt(p.area * 1e6)} mm² ,  I_min = ${fmt(p.Imin * 1e8)} cm⁴\n` +
        `r_min = √(I_min / A) = ${fmt(p.rMin * 1e3)} mm`,
      result: `I_min = ${fmt(p.Imin * 1e8)} cm⁴ ,  r_min = ${fmt(p.rMin * 1e3)} mm`,
    },
    {
      title: 'אורך אפקטיבי (L_e) ויחס תמירות (λ) מול תמירות קריטית (λ_c)',
      explanation: `תנאי השפה "${res.endCondition.name}" נותן K = ${fmt(res.K)}. משווים את יחס התמירות λ לגבול ג׳ונסון-אוילר λ_c.`,
      formula:
        `L_e = K·L = ${fmt(res.K)} × ${fmt(L)} = ${fmt(res.Le)} m\n` +
        `λ = L_e / r_min = ${fmt(res.slenderness)}   |   λ_c = √(2π²E / S_y) = ${fmt(res.lambdaC)}`,
      result: res.regime === 'euler' ? `λ ≥ λ_c — עמוד תמיר (תחום אוילר)` : `λ < λ_c — עמוד ביניים (פרבולת ג׳ונסון)`,
    },
    {
      title: 'חישוב עומס קריסה קריטי של אוילר (וג׳ונסון בעמוד ביניים)',
      explanation:
        res.regime === 'euler'
          ? 'מכיוון שהעמוד תמיר, הקריסה היא אלסטית ונשלטת ע״י נוסחת אוילר.'
          : 'מכיוון ש-λ < λ_c, נוסחת אוילר נותנת ערך אופטימי מדי (מעל S_y/2) ולכן משתמשים בפרבולת ג׳ונסון.',
      formula:
        `P_cr,Euler = π²·E·I_min / (K·L)² = ${fmt(res.PcrEuler / 1e3)} kN   (σ_cr,Euler = ${fmt(res.sigmaCrEuler / 1e6)} MPa)\n` +
        (res.regime === 'johnson'
          ? `σ_cr,Johnson = S_y·[1 − S_y·λ²/(4π²E)] = ${fmt(res.sigmaCrJohnson / 1e6)} MPa\nP_cr,Johnson = A·σ_cr,Johnson = ${fmt(res.PcrJohnson / 1e3)} kN`
          : `P_cr,design = P_cr,Euler = ${fmt(res.PcrDesign / 1e3)} kN`),
      result: `P_cr = ${fmt(res.PcrDesign / 1e3)} kN  (σ_cr = ${fmt(res.sigmaCrDesign / 1e6)} MPa)`,
    },
  ];

  if (appliedLoad > 0) {
    let safetyResult;
    if (res.isSafe) {
      safetyResult = res.secant
        ? `יציב (SF_concentric = ${fmt(res.sfDesign)}, SF_secant = ${fmt(res.secant.sfYield)})`
        : `יציב (SF = ${fmt(res.sfDesign)})`;
    } else if (!res.isConcentricSafe) {
      safetyResult = `סכנת קריסה! (SF = ${fmt(res.sfDesign)} < 1)`;
    } else {
      safetyResult = `כניעה בהעמסה אקסצנטרית (סקנט)! (SF_secant = ${fmt(res.secant.sfYield)} < 1, SF_concentric = ${fmt(res.sfDesign)})`;
    }
    steps.push({
      title: 'בדיקת יציבות ומקדם ביטחון תחת העומס המופעל P',
      explanation: 'משווים את העומס המופעל לעומס הקריסה הקריטי ולעומס הכניעה הטהור A·S_y.',
      formula:
        `σ_app = P / A = ${fmt(res.sigmaApplied / 1e6)} MPa\n` +
        `SF_design = P_cr,design / P = ${fmt(res.sfDesign)}   |   SF_Euler = ${fmt(res.sfEuler)}   |   SF_yield = ${fmt(res.sfYield)}` +
        (res.secant
          ? `\nSecant (e=${fmt(eccentricity * 1e3)} mm): σ_max = ${Number.isFinite(res.secant.sigmaMax) ? fmt(res.secant.sigmaMax / 1e6) : '∞'} MPa, v_max = ${Number.isFinite(res.secant.vMax) ? fmt(res.secant.vMax * 1e3) : '∞'} mm, SF_secant = ${fmt(res.secant.sfYield)}`
          : ''),
      result: safetyResult,
    });
  }

  return steps;
}
