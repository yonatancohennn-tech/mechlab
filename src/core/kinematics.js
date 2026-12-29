/**
 * Pure numeric solver engine for Module 3: Particle & Rigid-Body Kinematics / Dynamics.
 * Zero DOM or browser dependencies — directly testable in Node via `node --test`.
 *
 * Covers:
 * 1. Normal-Tangential (n-t) particle kinematics & kinetics (direct + exact parametric tracks
 *    with osculating circle, curvature kappa, radius of curvature rho, and Newton's 2nd law)
 * 2. Polar (r-theta) particle kinematics & kinetics (radial, centripetal, angular & Coriolis
 *    accelerations, Newton's 2nd law, angular momentum, and exact parametric trajectories)
 * 3. Projectile motion: exact vacuum solution (level & elevated), exact closed-form linear drag
 *    (with Brent root-finding for impact), and adaptive Dormand-Prince RK45 quadratic drag
 * 4. Slider-crank mechanism (inline & offset): exact closed-form position, velocity,
 *    acceleration, connecting-rod kinematics, reciprocating inertia force & crank torque
 * 5. Planar 4-bar linkage: Grashof classification, valid crank-angle range, exact Freudenstein /
 *    vector loop-closure position (open & crossed), exact analytical velocity & acceleration,
 *    coupler point kinematics, and transmission angle mu
 * 6. Hebrew step-by-step derivation builders for every sub-lab
 */

import { EPS, DEG_TO_RAD, RAD_TO_DEG, clamp, normalizeAngle, linspace, formatNum } from './math.js';
import { brent, rk4Step, rk45Integrate } from './calculus.js';

export const STANDARD_GRAVITY = 9.80665;

export const GRAVITY_PRESETS = [
  { id: 'earth', name: 'כדור הארץ', g: 9.80665 },
  { id: 'earth-simple', name: 'כדור הארץ (9.81)', g: 9.81 },
  { id: 'moon', name: 'הירח', g: 1.62 },
  { id: 'mars', name: 'מאדים', g: 3.721 },
];

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function assertFinite(val, name) {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new RangeError(`Kinematics: ${name} must be a finite number`);
  }
}

function assertPositive(val, name) {
  assertFinite(val, name);
  if (val <= 0) {
    throw new RangeError(`Kinematics: ${name} must be > 0`);
  }
}

// ============================================================================
// 1. NORMAL-TANGENTIAL (n-t) KINEMATICS & DYNAMICS
// ============================================================================

export const NT_PRESETS = [
  {
    id: 'circular-accel',
    name: 'מסלול מעגלי מואץ',
    description: 'חלקיק במסלול מעגלי ברדיוס 25 m עם תאוצה משיקית קבועה',
    mode: 'curve',
    curveType: 'circle',
    R: 25,
    omega0: 0.4,
    alpha: 0.15,
    t: 2.0,
    mass: 1200,
  },
  {
    id: 'ellipse-orbit',
    name: 'מסלול אליפטי (עקמומיות משתנה)',
    description: 'מסלול אליפטי שבו רדיוס העקמומיות ρ משתנה משמעותית בין הקודקודים',
    mode: 'curve',
    curveType: 'ellipse',
    a: 12,
    b: 6,
    omega: 0.8,
    t: 0.7,
    mass: 5,
  },
  {
    id: 'parabolic-ramp',
    name: 'מסילה פרבולית y = k·x²',
    description: 'גוף הנע על מסילה פרבולית בתאוצה אופקית קבועה — חישוב ρ(x) ו-a_n',
    mode: 'curve',
    curveType: 'parabola',
    k: 0.08,
    vx0: 4.0,
    ax0: 0.5,
    x0: -5,
    t: 2.2,
    mass: 10,
  },
  {
    id: 'sine-road',
    name: 'כביש גלי y = A·sin(k·x)',
    description: 'תנועה מעל פסגה/שקע סינוסואידלי ובדיקת תאוצה צנטריפטלית',
    mode: 'curve',
    curveType: 'sine',
    A: 3.0,
    k: 0.25,
    vx0: 6.0,
    t: 1.0,
    mass: 1000,
  },
  {
    id: 'direct-car',
    name: 'קלט ישיר (v, v̇, ρ)',
    description: 'רכב בעיקול ברדיוס ρ = 80 m במהירות v = 20 m/s המאיץ ב-v̇ = 3 m/s²',
    mode: 'direct',
    v: 20,
    vDot: 3,
    rho: 80,
    mass: 1500,
    headingDeg: 25,
  },
];

/**
 * Direct instantaneous normal-tangential analysis from (v, vDot, rho, mass).
 */
export function analyzeNT({ v, vDot = 0, rho, mass = 1, headingDeg = 0 }) {
  assertFinite(v, 'v');
  assertFinite(vDot, 'vDot');
  assertFinite(headingDeg, 'headingDeg');
  assertPositive(mass, 'mass');
  if (typeof rho !== 'number' || Number.isNaN(rho) || rho <= 0) {
    throw new RangeError('Kinematics (n-t): radius of curvature rho must be > 0 (or Infinity)');
  }

  const speed = Math.abs(v);
  const kappa = Number.isFinite(rho) ? 1 / rho : 0;
  const at = vDot;
  const an = Number.isFinite(rho) ? (speed * speed) / rho : 0;
  const aMag = Math.hypot(at, an);
  const betaRad = Math.atan2(an, at);
  const betaDeg = betaRad * RAD_TO_DEG;

  const headingRad = headingDeg * DEG_TO_RAD;
  const et = { x: Math.cos(headingRad), y: Math.sin(headingRad) };
  const en = { x: -Math.sin(headingRad), y: Math.cos(headingRad) };

  const Ft = mass * at;
  const Fn = mass * an;
  const FMag = mass * aMag;
  const power = Ft * speed;

  return {
    mode: 'direct',
    v: speed,
    vDot,
    rho,
    kappa,
    at,
    an,
    aMag,
    betaRad,
    betaDeg,
    mass,
    Ft,
    Fn,
    FMag,
    power,
    headingDeg,
    pos: { x: 0, y: 0 },
    vel: { x: speed * et.x, y: speed * et.y },
    acc: { x: at * et.x + an * en.x, y: at * et.y + an * en.y },
    et,
    en,
    centerOfCurvature: Number.isFinite(rho) ? { x: rho * en.x, y: rho * en.y } : null,
  };
}

/**
 * Extract exact n-t kinematics & kinetics from instantaneous Cartesian state (x, y, vx, vy, ax, ay).
 */
export function ntFromCartesian({ x = 0, y = 0, vx, vy, ax, ay, mass = 1 }) {
  assertFinite(x, 'x');
  assertFinite(y, 'y');
  assertFinite(vx, 'vx');
  assertFinite(vy, 'vy');
  assertFinite(ax, 'ax');
  assertFinite(ay, 'ay');
  assertPositive(mass, 'mass');

  const speed = Math.hypot(vx, vy);
  const aMag = Math.hypot(ax, ay);

  let et = { x: 1, y: 0 };
  let en = { x: 0, y: 1 };
  let at = 0;
  let an = 0;
  let signedCurvature = 0;
  let kappa = 0;
  let rho = Infinity;
  let centerOfCurvature = null;

  if (speed > EPS) {
    et = { x: vx / speed, y: vy / speed };
    at = (vx * ax + vy * ay) / speed;
    const cross = vx * ay - vy * ax; // z-component of v x a
    an = Math.abs(cross) / speed;
    signedCurvature = cross / (speed * speed * speed);
    kappa = Math.abs(signedCurvature);
    const turnSign = cross >= 0 ? 1 : -1;
    en = { x: -turnSign * et.y, y: turnSign * et.x };
    if (kappa > 1e-12) {
      rho = 1 / kappa;
      centerOfCurvature = { x: x + rho * en.x, y: y + rho * en.y };
    }
  } else if (aMag > EPS) {
    et = { x: ax / aMag, y: ay / aMag };
    en = { x: -et.y, y: et.x };
    at = aMag;
  } else {
    at = 0;
  }

  const betaRad = Math.atan2(an, at);
  const betaDeg = betaRad * RAD_TO_DEG;
  const Ft = mass * at;
  const Fn = mass * an;
  const FMag = mass * aMag;
  const power = vx * (mass * ax) + vy * (mass * ay);

  return {
    mode: 'curve',
    v: speed,
    vDot: at,
    rho,
    kappa,
    signedCurvature,
    at,
    an,
    aMag,
    betaRad,
    betaDeg,
    mass,
    Ft,
    Fn,
    FMag,
    power,
    headingDeg: Math.atan2(et.y, et.x) * RAD_TO_DEG,
    pos: { x, y },
    vel: { x: vx, y: vy },
    acc: { x: ax, y: ay },
    et,
    en,
    centerOfCurvature,
  };
}

/**
 * Exact analytic evaluation of built-in parametric curves in n-t coordinates at time t.
 */
export function evaluateCurveNT(params) {
  const { curveType = 'circle', t = 0, mass = 1 } = params;
  assertFinite(t, 't');
  assertPositive(mass, 'mass');

  let x, y, vx, vy, ax, ay;
  let tRange = [0, 6];
  let formulaLabel = '';

  if (curveType === 'circle') {
    const R = params.R ?? 25;
    const omega0 = params.omega0 ?? 0.4;
    const alpha = params.alpha ?? 0.15;
    assertPositive(R, 'R');
    const th = omega0 * t + 0.5 * alpha * t * t;
    const om = omega0 + alpha * t;
    const c = Math.cos(th);
    const s = Math.sin(th);
    x = R * c;
    y = R * s;
    vx = -R * om * s;
    vy = R * om * c;
    ax = -R * alpha * s - R * om * om * c;
    ay = R * alpha * c - R * om * om * s;
    const period = Math.abs(omega0) > 0.1 ? (2 * Math.PI) / Math.abs(omega0) : 8;
    tRange = [0, clamp(period, 4, 10)];
    formulaLabel = `r(t) = ${fmt(R)}·(cos θ, sin θ),  θ(t) = ${fmt(omega0)}t + ½(${fmt(alpha)})t²`;
  } else if (curveType === 'ellipse') {
    const a = params.a ?? 12;
    const b = params.b ?? 6;
    const omega = params.omega ?? 0.8;
    assertPositive(a, 'a');
    assertPositive(b, 'b');
    const th = omega * t;
    const c = Math.cos(th);
    const s = Math.sin(th);
    x = a * c;
    y = b * s;
    vx = -a * omega * s;
    vy = b * omega * c;
    ax = -a * omega * omega * c;
    ay = -b * omega * omega * s;
    const period = Math.abs(omega) > 0.05 ? (2 * Math.PI) / Math.abs(omega) : 8;
    tRange = [0, period];
    formulaLabel = `x(t) = ${fmt(a)}·cos(${fmt(omega)}t),  y(t) = ${fmt(b)}·sin(${fmt(omega)}t)`;
  } else if (curveType === 'parabola') {
    const k = params.k ?? 0.08;
    const vx0 = params.vx0 ?? 4.0;
    const ax0 = params.ax0 ?? 0.5;
    const x0 = params.x0 ?? -5;
    x = x0 + vx0 * t + 0.5 * ax0 * t * t;
    vx = vx0 + ax0 * t;
    ax = ax0;
    y = k * x * x;
    vy = 2 * k * x * vx;
    ay = 2 * k * (vx * vx + x * ax);
    tRange = [0, 4.5];
    formulaLabel = `y(x) = ${fmt(k)}·x²,  x(t) = ${fmt(x0)} + ${fmt(vx0)}t + ½(${fmt(ax0)})t²`;
  } else if (curveType === 'sine') {
    const A = params.A ?? 3.0;
    const k = params.k ?? 0.25;
    const vx0 = params.vx0 ?? 6.0;
    x = vx0 * t;
    vx = vx0;
    ax = 0;
    const arg = k * x;
    y = A * Math.sin(arg);
    vy = A * k * vx * Math.cos(arg);
    ay = -A * k * k * vx * vx * Math.sin(arg);
    const period = Math.abs(k * vx0) > 0.05 ? (2 * Math.PI) / Math.abs(k * vx0) : 6;
    tRange = [0, period];
    formulaLabel = `y(x) = ${fmt(A)}·sin(${fmt(k)}·x),  v_x = ${fmt(vx0)} m/s`;
  } else {
    throw new Error(`Unknown n-t curveType: ${curveType}`);
  }

  const res = ntFromCartesian({ x, y, vx, vy, ax, ay, mass });
  return {
    ...res,
    curveType,
    t,
    tRange,
    formulaLabel,
  };
}

/**
 * Sample an n-t parametric curve across its time window for trajectory & time-history plots.
 */
export function sampleCurveNT(params, count = 160) {
  const probe = evaluateCurveNT(params);
  const [t0, t1] = probe.tRange;
  const ts = linspace(t0, t1, count);
  const x = new Array(count);
  const y = new Array(count);
  const v = new Array(count);
  const at = new Array(count);
  const an = new Array(count);
  const aMag = new Array(count);
  const rho = new Array(count);

  for (let i = 0; i < count; i++) {
    const st = evaluateCurveNT({ ...params, t: ts[i] });
    x[i] = st.pos.x;
    y[i] = st.pos.y;
    v[i] = st.v;
    at[i] = st.at;
    an[i] = st.an;
    aMag[i] = st.aMag;
    rho[i] = st.rho;
  }
  return { t: ts, x, y, v, at, an, aMag, rho, tRange: probe.tRange };
}

// ============================================================================
// 2. POLAR (r-theta) KINEMATICS & DYNAMICS
// ============================================================================

export const POLAR_PRESETS = [
  {
    id: 'slotted-arm',
    name: 'זרוע מסתובבת + טבעת מחליקה (קוריוליס)',
    description: 'טבעת המחליקה החוצה במהירות קבועה לאורך זרוע מסתובבת — הדגמת תאוצת קוריוליס 2ṙθ̇',
    mode: 'trajectory',
    trajType: 'archimedean',
    r0: 0.4,
    rDot0: 0.35,
    omega0: 2.0,
    alpha: 0.3,
    t: 1.5,
    mass: 2.0,
  },
  {
    id: 'harmonic-collar',
    name: 'טבעת מתנודדת על זרוע מסתובבת',
    description: 'r(t) = r₀ + A·sin(Ωt) בזרוע מסתובבת במהירות זוויתית קבועה ω',
    mode: 'trajectory',
    trajType: 'harmonic',
    r0: 1.2,
    A: 0.5,
    Omega: 3.0,
    omega: 1.8,
    t: 0.8,
    mass: 1.5,
  },
  {
    id: 'cardioid-cam',
    name: 'עוקב זיז קרדיואידי r = R₀(1 + e·cosθ)',
    description: 'עוקב גלילי הנצמד לפרופיל זיז מסתובב r(θ) = R₀(1 + e·cosθ)',
    mode: 'trajectory',
    trajType: 'cardioid',
    R0: 1.0,
    e: 0.45,
    omega: 2.5,
    t: 0.6,
    mass: 0.8,
  },
  {
    id: 'log-spiral',
    name: 'ספירלה לוגריתמית r = r₀·e^(kθ)',
    description: 'מסלול ספירלי שבו הזווית בין וקטור המיקום למהירות קבועה',
    mode: 'trajectory',
    trajType: 'log-spiral',
    r0: 0.3,
    k: 0.18,
    omega: 2.0,
    t: 1.6,
    mass: 1.0,
  },
  {
    id: 'direct-polar',
    name: 'קלט ישיר (r, ṙ, r̈, θ, θ̇, θ̈)',
    description: 'ניתוח רגעי ישיר מכל 6 הגדלים הפולאריים ומסת הגוף',
    mode: 'direct',
    r: 1.5,
    rDot: 0.8,
    rDDot: -0.6,
    thetaDeg: 35,
    thetaDot: 2.5,
    thetaDDot: 1.2,
    mass: 2.0,
  },
];

/**
 * Direct instantaneous polar (r, theta) kinematics & kinetics.
 */
export function analyzePolar({
  r,
  rDot = 0,
  rDDot = 0,
  thetaDeg = 0,
  thetaDot = 0,
  thetaDDot = 0,
  mass = 1,
}) {
  assertFinite(r, 'r');
  if (r < 0) throw new RangeError('Kinematics (polar): r must be >= 0');
  assertFinite(rDot, 'rDot');
  assertFinite(rDDot, 'rDDot');
  assertFinite(thetaDeg, 'thetaDeg');
  assertFinite(thetaDot, 'thetaDot');
  assertFinite(thetaDDot, 'thetaDDot');
  assertPositive(mass, 'mass');

  const thetaRad = thetaDeg * DEG_TO_RAD;
  const c = Math.cos(thetaRad);
  const s = Math.sin(thetaRad);

  const er = { x: c, y: s };
  const eTheta = { x: -s, y: c };

  const vr = rDot;
  const vTheta = r * thetaDot;
  const vMag = Math.hypot(vr, vTheta);

  const aRadialLinear = rDDot;
  const aCentripetal = -r * thetaDot * thetaDot;
  const ar = aRadialLinear + aCentripetal;

  const aAngular = r * thetaDDot;
  const aCoriolis = 2 * rDot * thetaDot;
  const aTheta = aAngular + aCoriolis;

  const aMag = Math.hypot(ar, aTheta);

  const pos = { x: r * c, y: r * s };
  const vel = { x: vr * er.x + vTheta * eTheta.x, y: vr * er.y + vTheta * eTheta.y };
  const acc = { x: ar * er.x + aTheta * eTheta.x, y: ar * er.y + aTheta * eTheta.y };

  // Kinetics (Newton's 2nd law in polar coordinates)
  const Fr = mass * ar;
  const FTheta = mass * aTheta;
  const FMag = mass * aMag;
  const angularMomentum = mass * r * r * thetaDot; // H_O = m r^2 thetaDot
  const torqueO = r * FTheta; // M_O = r F_theta = dH_O/dt

  return {
    mode: 'direct',
    r,
    rDot,
    rDDot,
    thetaDeg,
    thetaRad,
    thetaDot,
    thetaDDot,
    vr,
    vTheta,
    vMag,
    aRadialLinear,
    aCentripetal,
    ar,
    aAngular,
    aCoriolis,
    aTheta,
    aMag,
    mass,
    Fr,
    FTheta,
    FMag,
    angularMomentum,
    torqueO,
    er,
    eTheta,
    pos,
    vel,
    acc,
  };
}

/**
 * Exact analytic evaluation of built-in polar trajectories at time t.
 */
export function evaluatePolarTrajectory(params) {
  const { trajType = 'archimedean', t = 0, mass = 1 } = params;
  assertFinite(t, 't');
  assertPositive(mass, 'mass');

  let r, rDot, rDDot, thetaRad, thetaDot, thetaDDot;
  let clampedAtStop = false;
  let tRange = [0, 4];
  let formulaLabel = '';

  if (trajType === 'archimedean') {
    const r0 = params.r0 ?? 0.4;
    const rDot0 = params.rDot0 ?? 0.35;
    const omega0 = params.omega0 ?? 2.0;
    const alpha = params.alpha ?? 0.3;
    assertFinite(r0, 'r0');
    assertFinite(rDot0, 'rDot0');
    assertFinite(omega0, 'omega0');
    assertFinite(alpha, 'alpha');
    if (r0 < 0) throw new RangeError('Kinematics (polar): r0 must be >= 0');
    const rMin = 0.01;
    const rRaw = r0 + rDot0 * t;
    if (rRaw <= rMin) {
      r = rMin;
      rDot = 0;
      rDDot = 0;
      clampedAtStop = true;
    } else {
      r = rRaw;
      rDot = rDot0;
      rDDot = 0;
    }
    thetaRad = omega0 * t + 0.5 * alpha * t * t;
    thetaDot = omega0 + alpha * t;
    thetaDDot = alpha;
    tRange = [0, 3.6];
    formulaLabel = `r(t) = ${fmt(r0)} + ${fmt(rDot0)}t ,  θ(t) = ${fmt(omega0)}t + ½(${fmt(alpha)})t²`;
  } else if (trajType === 'harmonic') {
    const r0 = params.r0 ?? 1.2;
    const A = params.A ?? 0.5;
    const Omega = params.Omega ?? 3.0;
    const omega = params.omega ?? 1.8;
    assertPositive(r0, 'r0');
    assertFinite(A, 'A');
    assertFinite(Omega, 'Omega');
    assertFinite(omega, 'omega');
    const ang = Omega * t;
    const rMin = 0.05;
    const rRaw = r0 + A * Math.sin(ang);
    if (rRaw <= rMin) {
      r = rMin;
      rDot = 0;
      rDDot = 0;
      clampedAtStop = true;
    } else {
      r = rRaw;
      rDot = A * Omega * Math.cos(ang);
      rDDot = -A * Omega * Omega * Math.sin(ang);
    }
    thetaRad = omega * t;
    thetaDot = omega;
    thetaDDot = 0;
    const period = Math.abs(omega) > 0.1 ? (2 * Math.PI) / Math.abs(omega) : 4;
    tRange = [0, clamp(period, 3, 6)];
    formulaLabel = `r(t) = ${fmt(r0)} + ${fmt(A)}·sin(${fmt(Omega)}t) ,  θ(t) = ${fmt(omega)}t`;
  } else if (trajType === 'cardioid') {
    const R0 = params.R0 ?? 1.0;
    const e = clamp(params.e ?? 0.45, 0, 0.92);
    const omega = params.omega ?? 2.5;
    assertPositive(R0, 'R0');
    assertFinite(omega, 'omega');
    thetaRad = omega * t;
    thetaDot = omega;
    thetaDDot = 0;
    r = R0 * (1 + e * Math.cos(thetaRad));
    rDot = -R0 * e * omega * Math.sin(thetaRad);
    rDDot = -R0 * e * omega * omega * Math.cos(thetaRad);
    const period = Math.abs(omega) > 0.1 ? (2 * Math.PI) / Math.abs(omega) : 4;
    tRange = [0, period];
    formulaLabel = `r(θ) = ${fmt(R0)}·(1 + ${fmt(e)}·cos θ) ,  θ̇ = ${fmt(omega)} rad/s`;
  } else if (trajType === 'log-spiral') {
    const r0 = params.r0 ?? 0.3;
    const k = params.k ?? 0.18;
    const omega = params.omega ?? 2.0;
    assertPositive(r0, 'r0');
    assertFinite(k, 'k');
    assertFinite(omega, 'omega');
    thetaRad = omega * t;
    thetaDot = omega;
    thetaDDot = 0;
    r = r0 * Math.exp(k * thetaRad);
    rDot = k * omega * r;
    rDDot = k * k * omega * omega * r;
    tRange = [0, 3.2];
    formulaLabel = `r(t) = ${fmt(r0)}·e^(${fmt(k)}·θ) ,  θ(t) = ${fmt(omega)}t`;
  } else {
    throw new Error(`Unknown polar trajType: ${trajType}`);
  }

  const res = analyzePolar({
    r,
    rDot,
    rDDot,
    thetaDeg: thetaRad * RAD_TO_DEG,
    thetaDot,
    thetaDDot,
    mass,
  });

  return {
    ...res,
    mode: 'trajectory',
    trajType,
    t,
    tRange,
    formulaLabel,
    clampedAtStop,
  };
}

export function samplePolarTrajectory(params, count = 180) {
  const probe = evaluatePolarTrajectory(params);
  const [t0, t1] = probe.tRange;
  const ts = linspace(t0, t1, count);
  const x = new Array(count);
  const y = new Array(count);
  const r = new Array(count);
  const ar = new Array(count);
  const aTheta = new Array(count);
  const aCoriolis = new Array(count);
  const aMag = new Array(count);

  for (let i = 0; i < count; i++) {
    const st = evaluatePolarTrajectory({ ...params, t: ts[i] });
    x[i] = st.pos.x;
    y[i] = st.pos.y;
    r[i] = st.r;
    ar[i] = st.ar;
    aTheta[i] = st.aTheta;
    aCoriolis[i] = st.aCoriolis;
    aMag[i] = st.aMag;
  }
  return { t: ts, x, y, r, ar, aTheta, aCoriolis, aMag, tRange: probe.tRange };
}

// ============================================================================
// 3. PROJECTILE MOTION (VACUUM, LINEAR DRAG & QUADRATIC DRAG)
// ============================================================================

export const PROJECTILE_PRESETS = [
  {
    id: 'vacuum-45',
    name: 'טווח מרבי בוואקום (45°)',
    description: 'זריקה מקרקע מישורית ב-45° ללא התנגדות אוויר: R = v₀²/g',
    v0: 30,
    angleDeg: 45,
    y0: 0,
    g: 9.81,
    dragModel: 'none',
    dragCoeff: 0,
    mass: 1.0,
    windX: 0,
  },
  {
    id: 'cliff-launch',
    name: 'זריקה מצוק מוגבה (y₀ = 25 m)',
    description: 'שיגור מגובה התחלתי y₀ > 0 — הזווית האופטימלית קטנה מ-45°',
    v0: 25,
    angleDeg: 35,
    y0: 25,
    g: 9.81,
    dragModel: 'none',
    dragCoeff: 0,
    mass: 1.0,
    windX: 0,
  },
  {
    id: 'baseball-quad',
    name: 'כדור עם גרר ריבועי (F_d = −kv²)',
    description: 'השוואת מסלול אסימטרי עם התנגדות אוויר ריבועית מול פרבולה אידיאלית',
    v0: 40,
    angleDeg: 40,
    y0: 1.2,
    g: 9.81,
    dragModel: 'quadratic',
    dragCoeff: 0.0045,
    mass: 0.145,
    windX: 0,
  },
  {
    id: 'linear-viscous',
    name: 'גרר לינארי מדויק (F_d = −cv)',
    description: 'פתרון אנליטי סגור עם גרר לינארי ואסימפטוטה אנכית x_∞ = v_x0/γ',
    v0: 32,
    angleDeg: 50,
    y0: 0,
    g: 9.81,
    dragModel: 'linear',
    dragCoeff: 0.25,
    mass: 1.0,
    windX: 0,
  },
];

/**
 * Exact closed-form vacuum projectile analysis (supports y0 >= 0 and any angleDeg in [-89, 90]).
 */
export function solveProjectileVacuum({ v0, angleDeg, y0 = 0, g = STANDARD_GRAVITY }) {
  assertFinite(v0, 'v0');
  if (v0 < 0) throw new RangeError('Projectile: v0 must be >= 0');
  assertFinite(angleDeg, 'angleDeg');
  assertFinite(y0, 'y0');
  if (y0 < 0) throw new RangeError('Projectile: y0 must be >= 0');
  assertPositive(g, 'g');

  const th = angleDeg * DEG_TO_RAD;
  const vx0 = v0 * Math.cos(th);
  const vy0 = v0 * Math.sin(th);

  const tApex = vy0 > 0 ? vy0 / g : 0;
  const xApex = vx0 * tApex;
  const maxHeight = y0 + (vy0 > 0 ? (vy0 * vy0) / (2 * g) : 0);

  // Impact at y(T) = 0 => y0 + vy0*T - 0.5*g*T^2 = 0
  const disc = vy0 * vy0 + 2 * g * y0;
  const flightTime = (vy0 + Math.sqrt(Math.max(0, disc))) / g;
  const range = vx0 * flightTime;

  const impactVx = vx0;
  const impactVy = vy0 - g * flightTime;
  const impactSpeed = Math.hypot(impactVx, impactVy);
  const impactAngleDeg = Math.atan2(impactVy, impactVx) * RAD_TO_DEG;

  // Optimal angle maximizing range for given v0 and y0 >= 0
  const optimalAngleDeg =
    v0 > EPS
      ? Math.asin(clamp(v0 / Math.sqrt(2 * (v0 * v0 + g * y0)), 0, 1)) * RAD_TO_DEG
      : 45;

  const evaluateAt = (tRaw) => {
    const t = clamp(tRaw, 0, Math.max(flightTime, 0));
    const x = vx0 * t;
    const y = Math.max(0, y0 + vy0 * t - 0.5 * g * t * t);
    const vx = vx0;
    const vy = vy0 - g * t;
    const speed = Math.hypot(vx, vy);
    const ax = 0;
    const ay = -g;
    const psi = Math.atan2(vy, vx);
    const at = speed > EPS ? (vx * ax + vy * ay) / speed : -g;
    const an = speed > EPS ? Math.abs(vx * ay - vy * ax) / speed : 0;
    const rho = an > 1e-12 ? (speed * speed) / an : Infinity;
    return { t, x, y, vx, vy, speed, ax, ay, at, an, rho, psiDeg: psi * RAD_TO_DEG };
  };

  return {
    dragModel: 'none',
    v0,
    angleDeg,
    y0,
    g,
    vx0,
    vy0,
    flightTime,
    range,
    tApex,
    xApex,
    maxHeight,
    impactVx,
    impactVy,
    impactSpeed,
    impactAngleDeg,
    optimalAngleDeg,
    terminalSpeed: Infinity,
    asymptoteX: Infinity,
    evaluateAt,
  };
}

/**
 * Exact closed-form linear drag projectile: m * a = m*g - c * (v - v_wind).
 */
export function solveProjectileLinearDrag({
  v0,
  angleDeg,
  y0 = 0,
  g = STANDARD_GRAVITY,
  dragCoeff = 0.2,
  mass = 1.0,
  windX = 0,
}) {
  assertFinite(v0, 'v0');
  if (v0 < 0) throw new RangeError('Projectile: v0 must be >= 0');
  assertFinite(angleDeg, 'angleDeg');
  assertFinite(y0, 'y0');
  if (y0 < 0) throw new RangeError('Projectile: y0 must be >= 0');
  assertPositive(g, 'g');
  assertPositive(mass, 'mass');
  assertFinite(dragCoeff, 'dragCoeff');
  if (dragCoeff < 0) throw new RangeError('Projectile: dragCoeff must be >= 0');
  assertFinite(windX, 'windX');
  if (dragCoeff <= 1e-12) {
    return solveProjectileVacuum({ v0, angleDeg, y0, g });
  }

  const th = angleDeg * DEG_TO_RAD;
  const vx0 = v0 * Math.cos(th);
  const vy0 = v0 * Math.sin(th);
  const gamma = dragCoeff / mass;
  const vt = g / gamma;

  const evalRaw = (t) => {
    const e = Math.exp(-gamma * t);
    const oneMinusE = -Math.expm1(-gamma * t);
    const x = windX * t + ((vx0 - windX) / gamma) * oneMinusE;
    const y = y0 + ((vy0 + vt) / gamma) * oneMinusE - vt * t;
    const vx = windX + (vx0 - windX) * e;
    const vy = (vy0 + vt) * e - vt;
    const ax = -gamma * (vx - windX);
    const ay = -g - gamma * vy;
    const speed = Math.hypot(vx, vy);
    return { t, x, y, vx, vy, speed, ax, ay };
  };

  const tApex = vy0 > 0 ? Math.log(1 + (gamma * vy0) / g) / gamma : 0;
  const apexState = evalRaw(tApex);
  const maxHeight = Math.max(y0, apexState.y);

  let flightTime = 0;
  if (y0 > 0 || vy0 > 0) {
    // Find upper bracket where y(tHi) <= 0
    let tLo = tApex;
    let tHi = Math.max(tApex + 0.5, (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * y0)) / g + 0.5);
    let guard = 0;
    while (evalRaw(tHi).y > 0 && guard < 80) {
      tLo = tHi;
      tHi *= 1.8;
      guard++;
    }
    const root = brent((t) => evalRaw(t).y, tLo, tHi, { tol: 1e-13, maxIter: 120 });
    flightTime = root.root;
  }

  const finalState = evalRaw(flightTime);
  const evaluateAt = (tRaw) => {
    const t = clamp(tRaw, 0, Math.max(flightTime, 0));
    const st = evalRaw(t);
    const at = st.speed > EPS ? (st.vx * st.ax + st.vy * st.ay) / st.speed : Math.hypot(st.ax, st.ay);
    const an = st.speed > EPS ? Math.abs(st.vx * st.ay - st.vy * st.ax) / st.speed : 0;
    const rho = an > 1e-12 ? (st.speed * st.speed) / an : Infinity;
    return {
      ...st,
      y: Math.max(0, st.y),
      at,
      an,
      rho,
      psiDeg: Math.atan2(st.vy, st.vx) * RAD_TO_DEG,
    };
  };

  return {
    dragModel: 'linear',
    v0,
    angleDeg,
    y0,
    g,
    dragCoeff,
    mass,
    windX,
    gamma,
    vx0,
    vy0,
    flightTime,
    range: finalState.x,
    tApex,
    xApex: apexState.x,
    maxHeight,
    impactVx: finalState.vx,
    impactVy: finalState.vy,
    impactSpeed: finalState.speed,
    impactAngleDeg: Math.atan2(finalState.vy, finalState.vx) * RAD_TO_DEG,
    terminalSpeed: vt,
    asymptoteX: windX === 0 ? vx0 / gamma : Infinity,
    evaluateAt,
  };
}

/**
 * Quadratic air drag projectile: m * a = m*g - k * |v - v_wind| * (v - v_wind),
 * integrated via adaptive Dormand-Prince RK45 with exact Brent event refinement for
 * apex (vy = 0) and ground impact (y = 0).
 */
export function solveProjectileQuadraticDrag({
  v0,
  angleDeg,
  y0 = 0,
  g = STANDARD_GRAVITY,
  dragCoeff = 0.005,
  mass = 1.0,
  windX = 0,
}) {
  assertFinite(v0, 'v0');
  if (v0 < 0) throw new RangeError('Projectile: v0 must be >= 0');
  assertFinite(angleDeg, 'angleDeg');
  assertFinite(y0, 'y0');
  if (y0 < 0) throw new RangeError('Projectile: y0 must be >= 0');
  assertPositive(g, 'g');
  assertPositive(mass, 'mass');
  assertFinite(dragCoeff, 'dragCoeff');
  if (dragCoeff < 0) throw new RangeError('Projectile: dragCoeff must be >= 0');
  assertFinite(windX, 'windX');
  if (dragCoeff <= 1e-12) {
    return solveProjectileVacuum({ v0, angleDeg, y0, g });
  }

  const th = angleDeg * DEG_TO_RAD;
  const vx0 = v0 * Math.cos(th);
  const vy0 = v0 * Math.sin(th);
  const km = dragCoeff / mass;
  const vt = Math.sqrt(g / km);

  const ode = (_t, s) => {
    const vrx = s[2] - windX;
    const vry = s[3];
    const vrel = Math.hypot(vrx, vry);
    return [s[2], s[3], -km * vrel * vrx, -g - km * vrel * vry];
  };

  // Integrate in chunks until y <= 0, scaling initial chunk to vacuum flight time
  // so shallow / short-flight trajectories are never stepped over in a single RK45 step.
  const yInit = [0, y0, vx0, vy0];
  const vacEst = solveProjectileVacuum({ v0, angleDeg, y0, g });
  let chunkEnd = vacEst.flightTime > 0 ? Math.max(vacEst.flightTime * 1.15, 1e-6) : 1.0;

  const ts = [0];
  const states = [yInit];

  if (y0 > 0 || vy0 > 0) {
    let tCur = 0;
    let sCur = yInit;
    let crossed = false;
    let guard = 0;

    while (!crossed && guard < 30) {
      const tNext = tCur + chunkEnd;
      const seg = rk45Integrate(ode, sCur, tCur, tNext, { absTol: 1e-10, relTol: 1e-9, maxSteps: 6000 });
      for (let i = 1; i < seg.t.length; i++) {
        ts.push(seg.t[i]);
        states.push(seg.y[i]);
        if (seg.y[i][1] <= 0 && seg.t[i] > 0) {
          crossed = true;
          break;
        }
      }
      tCur = ts[ts.length - 1];
      sCur = states[states.length - 1];
      chunkEnd *= 1.5;
      guard++;
    }
  }

  // Refine exact impact time via Brent + RK4 step from the last point with y >= 0.
  // If the first RK45 step already crossed from launch (y0 = 0, vy0 > 0) to y <= 0,
  // locate the interior apex t_a > 0 first so Brent brackets [t_a, dtSpan] and never
  // snaps to the trivial launch root t = 0.
  let flightTime = ts[ts.length - 1];
  let impactState = states[states.length - 1];

  if (ts.length >= 2 && impactState[1] <= 0) {
    const idxPrev = ts.length - 2;
    const tPrev = ts[idxPrev];
    const sPrev = states[idxPrev];
    const dtSpan = ts[idxPrev + 1] - tPrev;
    const yAt = (dt) => rk4Step(ode, tPrev, sPrev, dt)[1];
    let leftDt = 0;
    if (idxPrev === 0 && sPrev[1] <= 1e-12 && sPrev[3] > 0) {
      const vyAt = (dt) => rk4Step(ode, tPrev, sPrev, dt)[3];
      if (vyAt(dtSpan) <= 0) {
        const apexBr = brent(vyAt, 0, dtSpan, { tol: 1e-13, maxIter: 80 });
        leftDt = apexBr.root;
        // Insert apex node before impact so subsequent apex refinement & interpolation see it
        const sApexMid = rk4Step(ode, tPrev, sPrev, leftDt);
        ts.splice(ts.length - 1, 0, tPrev + leftDt);
        states.splice(states.length - 1, 0, sApexMid);
      }
    }
    const yLeft = yAt(leftDt);
    const yRight = yAt(dtSpan);
    if (yLeft >= 0 && yRight <= 0) {
      const br = brent(yAt, leftDt, dtSpan, { tol: 1e-13, maxIter: 80 });
      flightTime = tPrev + br.root;
      impactState = rk4Step(ode, tPrev, sPrev, br.root);
      impactState[1] = 0;
      ts[ts.length - 1] = flightTime;
      states[states.length - 1] = impactState;
    }
  }

  // Refine exact apex time where vy == 0
  let tApex = 0;
  let xApex = 0;
  let maxHeight = y0;
  if (vy0 > 0) {
    for (let i = 1; i < ts.length; i++) {
      if (states[i][3] <= 0 && states[i - 1][3] >= 0) {
        const tA = ts[i - 1];
        const sA = states[i - 1];
        const dtSpan = ts[i] - tA;
        const br = brent((dt) => rk4Step(ode, tA, sA, dt)[3], 0, dtSpan, { tol: 1e-13, maxIter: 80 });
        tApex = tA + br.root;
        const sApex = rk4Step(ode, tA, sA, br.root);
        xApex = sApex[0];
        maxHeight = sApex[1];
        break;
      }
    }
  }

  const evaluateAt = (tRaw) => {
    const t = clamp(tRaw, 0, Math.max(flightTime, 0));
    // Binary search bracketing RK45 node, then advance via single RK4 step
    let lo = 0;
    let hi = ts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ts[mid] <= t) lo = mid;
      else hi = mid;
    }
    const dt = t - ts[lo];
    const s = dt === 0 ? states[lo] : rk4Step(ode, ts[lo], states[lo], dt);
    const d = ode(t, s);
    const vx = s[2];
    const vy = s[3];
    const ax = d[2];
    const ay = d[3];
    const speed = Math.hypot(vx, vy);
    const at = speed > EPS ? (vx * ax + vy * ay) / speed : Math.hypot(ax, ay);
    const an = speed > EPS ? Math.abs(vx * ay - vy * ax) / speed : 0;
    const rho = an > 1e-12 ? (speed * speed) / an : Infinity;
    return {
      t,
      x: s[0],
      y: Math.max(0, s[1]),
      vx,
      vy,
      speed,
      ax,
      ay,
      at,
      an,
      rho,
      psiDeg: Math.atan2(vy, vx) * RAD_TO_DEG,
    };
  };

  return {
    dragModel: 'quadratic',
    v0,
    angleDeg,
    y0,
    g,
    dragCoeff,
    mass,
    windX,
    km,
    vx0,
    vy0,
    flightTime,
    range: impactState[0],
    tApex,
    xApex,
    maxHeight,
    impactVx: impactState[2],
    impactVy: impactState[3],
    impactSpeed: Math.hypot(impactState[2], impactState[3]),
    impactAngleDeg: Math.atan2(impactState[3], impactState[2]) * RAD_TO_DEG,
    terminalSpeed: vt,
    asymptoteX: Infinity,
    evaluateAt,
  };
}

/**
 * Unified projectile solver returning active model + vacuum comparison + sampled curves.
 */
export function solveProjectile(params, sampleCount = 160) {
  const {
    v0 = 30,
    angleDeg = 45,
    y0 = 0,
    g = STANDARD_GRAVITY,
    dragModel = 'none',
    dragCoeff = 0,
    mass = 1.0,
    windX = 0,
  } = params;

  assertPositive(mass, 'mass');
  assertFinite(dragCoeff, 'dragCoeff');
  if (dragCoeff < 0) throw new RangeError('Projectile: dragCoeff must be >= 0');
  assertFinite(windX, 'windX');

  const vacuum = solveProjectileVacuum({ v0, angleDeg, y0, g });
  let primary = vacuum;
  if (dragModel === 'linear' && dragCoeff > 0) {
    primary = solveProjectileLinearDrag({ v0, angleDeg, y0, g, dragCoeff, mass, windX });
  } else if (dragModel === 'quadratic' && dragCoeff > 0) {
    primary = solveProjectileQuadraticDrag({ v0, angleDeg, y0, g, dragCoeff, mass, windX });
  }

  const sampleModel = (model) => {
    const T = Math.max(model.flightTime, 0);
    const ts = T > 0 ? linspace(0, T, sampleCount) : [0];
    const x = new Array(ts.length);
    const y = new Array(ts.length);
    const speed = new Array(ts.length);
    const vx = new Array(ts.length);
    const vy = new Array(ts.length);
    for (let i = 0; i < ts.length; i++) {
      const st = model.evaluateAt(ts[i]);
      x[i] = st.x;
      y[i] = st.y;
      speed[i] = st.speed;
      vx[i] = st.vx;
      vy[i] = st.vy;
    }
    return { t: ts, x, y, speed, vx, vy };
  };

  const samples = sampleModel(primary);
  const vacuumSamples = primary === vacuum ? samples : sampleModel(vacuum);

  const initialEnergy = 0.5 * mass * v0 * v0 + mass * g * y0;
  const finalEnergy = 0.5 * mass * primary.impactSpeed * primary.impactSpeed;
  const energyLoss = Math.max(0, initialEnergy - finalEnergy);
  const rangeReductionPct =
    vacuum.range > EPS ? ((vacuum.range - primary.range) / vacuum.range) * 100 : 0;

  return {
    ...primary,
    mass,
    windX,
    dragCoeff,
    vacuum,
    samples,
    vacuumSamples,
    initialEnergy,
    finalEnergy,
    energyLoss,
    rangeReductionPct,
  };
}

// ============================================================================
// 4. SLIDER-CRANK MECHANISM (POSITION, VELOCITY, ACCELERATION & DYNAMICS)
// ============================================================================

export const SLIDER_CRANK_PRESETS = [
  {
    id: 'ic-engine',
    name: 'מנוע בעירה פנימית (λ = 0.28)',
    description: 'מנגנון ארכובה–בוכנה סטנדרטי (r = 45 mm, l = 160 mm, 3000 rpm)',
    r: 0.045,
    l: 0.16,
    e: 0,
    thetaDeg: 45,
    omega: 314.159265, // 3000 rpm
    alpha: 0,
    massPiston: 0.45,
    externalForce: 0,
  },
  {
    id: 'lab-demo',
    name: 'מנגנון מעבדה (r = 0.2 m, l = 0.6 m)',
    description: 'ממדים נוחים לניתוח ותרגול ידני במהירות ω = 10 rad/s',
    r: 0.2,
    l: 0.6,
    e: 0,
    thetaDeg: 60,
    omega: 10,
    alpha: 0,
    massPiston: 2.0,
    externalForce: 0,
  },
  {
    id: 'offset-quick-return',
    name: 'בוכנה מוסטת (Offset e = 0.08 m)',
    description: 'הסטת קו הבוכנה יוצרת תנועת חזרה מהירה (Quick-Return) והגדלת מהלך',
    r: 0.2,
    l: 0.55,
    e: 0.08,
    thetaDeg: 50,
    omega: 8,
    alpha: 0,
    massPiston: 1.5,
    externalForce: 0,
  },
  {
    id: 'short-rod',
    name: 'טלטל קצר (λ = 0.45 — אי-סימטריה גבוהה)',
    description: 'יחס r/l גדול המדגיש את ההרמוניה השנייה וההבדל החד בין TDC ל-BDC',
    r: 0.225,
    l: 0.5,
    e: 0,
    thetaDeg: 30,
    omega: 12,
    alpha: 5,
    massPiston: 1.2,
    externalForce: -120,
  },
];

/**
 * Exact closed-form kinematics & reciprocating dynamics of an inline or offset slider-crank.
 * Geometry:
 *   O2 = (0, 0), crank pin A = (r cos(theta), r sin(theta)),
 *   piston pin B = (xp, e) moving along horizontal line y = e.
 *   Connecting rod angle beta satisfies: l*sin(beta) = r*sin(theta) - e, cos(beta) > 0.
 *   In standard CCW convention from A to B, rod angle theta3 = -beta.
 */
export function solveSliderCrank({
  r,
  l,
  e = 0,
  thetaDeg = 0,
  omega = 10,
  alpha = 0,
  massPiston = 1.0,
  externalForce = 0,
}) {
  assertPositive(r, 'r');
  assertPositive(l, 'l');
  assertFinite(e, 'e');
  assertFinite(thetaDeg, 'thetaDeg');
  assertFinite(omega, 'omega');
  assertFinite(alpha, 'alpha');
  assertPositive(massPiston, 'massPiston');
  assertFinite(externalForce, 'externalForce');

  if (l <= r + Math.abs(e) + 1e-9) {
    throw new RangeError('Slider-crank requires l > r + |e| for full crank rotation');
  }

  const thetaRad = thetaDeg * DEG_TO_RAD;
  const sTh = Math.sin(thetaRad);
  const cTh = Math.cos(thetaRad);

  const sinBeta = (r * sTh - e) / l;
  const cosBeta = Math.sqrt(Math.max(0, 1 - sinBeta * sinBeta));
  const betaRad = Math.asin(clamp(sinBeta, -1, 1));
  const betaDeg = betaRad * RAD_TO_DEG;

  const theta3Rad = -betaRad;
  const theta3Deg = -betaDeg;

  const A = { x: r * cTh, y: r * sTh };
  const xp = r * cTh + l * cosBeta;
  const B = { x: xp, y: e };

  // Exact analytical first derivatives
  const betaDot = (r * omega * cTh) / (l * cosBeta);
  const omega3 = -betaDot;
  const dxDTheta = -r * Math.sin(thetaRad + betaRad) / cosBeta; // exact dx_p / d(theta)
  const vp = dxDTheta * omega;

  const vA = { x: -r * omega * sTh, y: r * omega * cTh };
  const vB = { x: vp, y: 0 };

  // Exact analytical second derivatives
  const betaDDot = (r * alpha * cTh - r * omega * omega * sTh + l * betaDot * betaDot * sinBeta) / (l * cosBeta);
  const alpha3 = -betaDDot;
  const ap = -r * alpha * sTh - r * omega * omega * cTh - l * betaDDot * sinBeta - l * betaDot * betaDot * cosBeta;

  const aA = {
    x: -r * alpha * sTh - r * omega * omega * cTh,
    y: r * alpha * cTh - r * omega * omega * sTh,
  };
  const aB = { x: ap, y: 0 };

  // Connecting rod midpoint C = (A + B) / 2
  const mid = { x: 0.5 * (A.x + B.x), y: 0.5 * (A.y + B.y) };
  const vMid = { x: 0.5 * (vA.x + vB.x), y: 0.5 * (vA.y + vB.y) };
  const aMid = { x: 0.5 * (aA.x + aB.x), y: 0.5 * (aA.y + aB.y) };

  // Exact dead-center positions & stroke
  const xTDC = Math.sqrt((l + r) * (l + r) - e * e);
  const xBDC = Math.sqrt((l - r) * (l - r) - e * e);
  const stroke = xTDC - xBDC;
  const thetaTDCDeg = Math.asin(clamp(e / (l + r), -1, 1)) * RAD_TO_DEG;
  const thetaBDCDeg = (Math.PI + Math.asin(clamp(e / (l - r), -1, 1))) * RAD_TO_DEG;
  const ratioLambda = r / l;

  // Reciprocating piston dynamics (massless connecting rod standard model + virtual work)
  // F_pin_x is the horizontal force exerted BY the rod ON the piston to satisfy m_p*a_p = F_pin_x + F_ext
  const fInertia = -massPiston * ap;
  const fPinX = massPiston * ap - externalForce;
  const rodAxialForce = fPinX / cosBeta; // positive = pushes piston toward +x (compression in rod)
  const wallNormalForce = fPinX * (sinBeta / cosBeta); // side thrust on cylinder wall
  const crankTorque = fPinX * dxDTheta; // required input torque at crank O2 (CCW positive)
  const powerInput = crankTorque * omega;

  // Exact loop-closure residual check
  const loopErrX = A.x + l * Math.cos(theta3Rad) - B.x;
  const loopErrY = A.y + l * Math.sin(theta3Rad) - B.y;
  const loopResidual = Math.hypot(loopErrX, loopErrY);

  return {
    r,
    l,
    e,
    ratioLambda,
    thetaDeg,
    thetaRad,
    omega,
    alpha,
    rpm: (omega * 60) / (2 * Math.PI),
    betaRad,
    betaDeg,
    theta3Rad,
    theta3Deg,
    omega3,
    alpha3,
    xp,
    vp,
    ap,
    dxDTheta,
    xTDC,
    xBDC,
    stroke,
    thetaTDCDeg,
    thetaBDCDeg,
    O2: { x: 0, y: 0 },
    A,
    B,
    mid,
    vA,
    vB,
    vMid,
    aA,
    aB,
    aMid,
    massPiston,
    externalForce,
    fInertia,
    rodAxialForce,
    wallNormalForce,
    crankTorque,
    powerInput,
    loopResidual,
  };
}

/**
 * Sample a full 0..360 deg cycle of the slider-crank mechanism for x(theta), v(theta), a(theta), T(theta).
 */
export function sampleSliderCrankCycle(params, count = 181) {
  const thetaDeg = linspace(0, 360, count);
  const xp = new Array(count);
  const vp = new Array(count);
  const ap = new Array(count);
  const torque = new Array(count);
  const betaDeg = new Array(count);

  let vMaxAbs = 0;
  let aMaxAbs = 0;
  for (let i = 0; i < count; i++) {
    const st = solveSliderCrank({ ...params, thetaDeg: thetaDeg[i] });
    xp[i] = st.xp;
    vp[i] = st.vp;
    ap[i] = st.ap;
    torque[i] = st.crankTorque;
    betaDeg[i] = st.betaDeg;
    vMaxAbs = Math.max(vMaxAbs, Math.abs(st.vp));
    aMaxAbs = Math.max(aMaxAbs, Math.abs(st.ap));
  }
  return { thetaDeg, xp, vp, ap, torque, betaDeg, vMaxAbs, aMaxAbs };
}

// ============================================================================
// 5. PLANAR 4-BAR LINKAGE (GRASHOF, FREUDENSTEIN LOOP CLOSURE & KINEMATICS)
// ============================================================================

export const FOUR_BAR_PRESETS = [
  {
    id: 'crank-rocker',
    name: 'ארכובה–נדנדה (Grashof Crank-Rocker)',
    description: 'מוט הכניסה L₂ הוא הקצר ביותר ומסתובב 360° מלאים בעוד L₄ מתנדנד',
    L1: 10,
    L2: 4,
    L3: 9,
    L4: 7,
    theta2Deg: 60,
    omega2: 4,
    alpha2: 0,
    assembly: 'open',
    couplerDist: 5,
    couplerAngleDeg: 30,
  },
  {
    id: 'double-crank',
    name: 'ארכובה כפולה (Drag-Link)',
    description: 'הבסיס L₁ הוא הקצר ביותר — גם הכניסה L₂ וגם המוצא L₄ משלימים 360°',
    L1: 4,
    L2: 7,
    L3: 8,
    L4: 6,
    theta2Deg: 45,
    omega2: 3,
    alpha2: 0,
    assembly: 'open',
    couplerDist: 4,
    couplerAngleDeg: 25,
  },
  {
    id: 'chebyshev-straight',
    name: 'מנגנון קו ישר (Hoeken / Chebyshev)',
    description: 'נקודת הטלטל P יוצרת קטע קו ישר מדויק לאורך חלק נרחב מהמחזור',
    L1: 2.0,
    L2: 1.0,
    L3: 2.5,
    L4: 2.5,
    theta2Deg: 90,
    omega2: 3,
    alpha2: 0,
    assembly: 'open',
    couplerDist: 5.0,
    couplerAngleDeg: 0,
  },
  {
    id: 'parallelogram',
    name: 'מקבילית (Change-Point)',
    description: 'L₁ = L₃ ו-L₂ = L₄: זווית המוצא שווה תמיד ל-θ₂ ומהירות הטלטל θ̇₃ = 0',
    L1: 10,
    L2: 5,
    L3: 10,
    L4: 5,
    theta2Deg: 55,
    omega2: 5,
    alpha2: 2,
    assembly: 'open',
    couplerDist: 5,
    couplerAngleDeg: 0,
  },
  {
    id: 'non-grashof',
    name: 'לא-גראשהוף (Triple-Rocker)',
    description: 's + l > p + q: אף מוט אינו יכול להשלים סיבוב מלא — תנועת נדנדה מוגבלת',
    L1: 10,
    L2: 5,
    L3: 7,
    L4: 6,
    theta2Deg: 45,
    omega2: 3,
    alpha2: 0,
    assembly: 'open',
    couplerDist: 3.5,
    couplerAngleDeg: 20,
  },
];

/**
 * Grashof classification, assemblability, exact crank-angle limits, and extreme
 * transmission angles for a planar 4-bar linkage (L1=ground, L2=input, L3=coupler, L4=output).
 */
export function classifyFourBar(L1, L2, L3, L4) {
  assertPositive(L1, 'L1');
  assertPositive(L2, 'L2');
  assertPositive(L3, 'L3');
  assertPositive(L4, 'L4');

  const lengths = [
    { key: 'L1', len: L1 },
    { key: 'L2', len: L2 },
    { key: 'L3', len: L3 },
    { key: 'L4', len: L4 },
  ];
  const sorted = lengths.slice().sort((a, b) => a.len - b.len);
  const s = sorted[0].len;
  const p = sorted[1].len;
  const q = sorted[2].len;
  const l = sorted[3].len;

  const assemblable = l < s + p + q - 1e-12;
  const grashofSumSL = s + l;
  const grashofSumPQ = p + q;
  const diff = grashofSumSL - grashofSumPQ;

  let grashofClass = 'non-grashof';
  let typeId = 'triple-rocker';
  let nameHe = 'לא-גראשהוף — נדנדה משולשת (Triple-Rocker)';
  let nameEn = 'Non-Grashof Triple-Rocker';

  if (!assemblable) {
    grashofClass = 'impossible';
    typeId = 'impossible';
    nameHe = 'מנגנון בלתי ניתן להרכבה (מוט אחד ארוך או שווה לסכום השלושה)';
    nameEn = 'Impossible Linkage';
  } else if (Math.abs(diff) <= 1e-9) {
    grashofClass = 'change-point';
    typeId = 'change-point';
    nameHe = 'גראשהוף גבולי — נקודת שינוי (Change-Point)';
    nameEn = 'Special Grashof (Change-Point)';
  } else if (diff < 0) {
    grashofClass = 'grashof';
    const shortestKey = sorted[0].key;
    if (shortestKey === 'L2') {
      typeId = 'crank-rocker';
      nameHe = 'גראשהוף — ארכובה–נדנדה (Crank-Rocker)';
      nameEn = 'Grashof Crank-Rocker';
    } else if (shortestKey === 'L1') {
      typeId = 'double-crank';
      nameHe = 'גראשהוף — ארכובה כפולה (Double-Crank / Drag-Link)';
      nameEn = 'Grashof Double-Crank';
    } else if (shortestKey === 'L3') {
      typeId = 'double-rocker';
      nameHe = 'גראשהוף — נדנדה כפולה (Grashof Double-Rocker)';
      nameEn = 'Grashof Double-Rocker';
    } else {
      typeId = 'rocker-crank';
      nameHe = 'גראשהוף — נדנדה–ארכובה (Rocker-Crank)';
      nameEn = 'Grashof Rocker-Crank';
    }
  }

  // Exact input crank angle domain from |L3 - L4| <= d(theta2) <= L3 + L4
  const cosMinRaw = (L1 * L1 + L2 * L2 - (L3 + L4) * (L3 + L4)) / (2 * L1 * L2);
  const cosMaxRaw = (L1 * L1 + L2 * L2 - (L3 - L4) * (L3 - L4)) / (2 * L1 * L2);
  const fullInputRotation = assemblable && cosMinRaw <= -1 + 1e-12 && cosMaxRaw >= 1 - 1e-12;

  let validAngleRangeDeg = [0, 360];
  if (!assemblable) {
    validAngleRangeDeg = [0, 0];
  } else if (!fullInputRotation) {
    const cLo = clamp(cosMinRaw, -1, 1);
    const cHi = clamp(cosMaxRaw, -1, 1);
    const thLo = Math.acos(cHi) * RAD_TO_DEG; // minimum |theta2| (0 if cosMaxRaw >= 1)
    const thHi = Math.acos(cLo) * RAD_TO_DEG; // maximum |theta2| (180 if cosMinRaw <= -1)
    if (cosMaxRaw >= 1 - 1e-12) {
      // Valid around 0: [-thHi, +thHi]
      validAngleRangeDeg = [-thHi, thHi];
    } else if (cosMinRaw <= -1 + 1e-12) {
      // Valid around 180: [thLo, 360 - thLo]
      validAngleRangeDeg = [thLo, 360 - thLo];
    } else {
      // Two symmetric arcs; use upper branch [thLo, thHi]
      validAngleRangeDeg = [thLo, thHi];
    }
  }

  // Extreme transmission angles mu_min and mu_max across valid input motion
  let muMinDeg = NaN;
  let muMaxDeg = NaN;
  if (assemblable) {
    const dMin = Math.max(Math.abs(L3 - L4), Math.abs(L1 - L2));
    const dMax = Math.min(L3 + L4, L1 + L2);
    const cosAtMinD = clamp((L3 * L3 + L4 * L4 - dMin * dMin) / (2 * L3 * L4), -1, 1);
    const cosAtMaxD = clamp((L3 * L3 + L4 * L4 - dMax * dMax) / (2 * L3 * L4), -1, 1);
    muMinDeg = Math.acos(cosAtMinD) * RAD_TO_DEG;
    muMaxDeg = Math.acos(cosAtMaxD) * RAD_TO_DEG;
  }

  return {
    L1,
    L2,
    L3,
    L4,
    s,
    p,
    q,
    l,
    shortestKey: sorted[0].key,
    assemblable,
    grashofSumSL,
    grashofSumPQ,
    grashofClass,
    typeId,
    nameHe,
    nameEn,
    fullInputRotation,
    validAngleRangeDeg,
    muMinDeg,
    muMaxDeg,
  };
}

/**
 * Exact Freudenstein / vector loop-closure position, velocity & acceleration solver
 * for a planar 4-bar linkage at crank angle theta2Deg.
 */
export function solveFourBar({
  L1,
  L2,
  L3,
  L4,
  theta2Deg = 60,
  omega2 = 1,
  alpha2 = 0,
  assembly = 'open',
  couplerDist = 0,
  couplerAngleDeg = 0,
}) {
  const grashof = classifyFourBar(L1, L2, L3, L4);
  if (!grashof.assemblable) {
    throw new RangeError('4-bar linkage cannot be assembled (longest link >= sum of the other three)');
  }
  assertFinite(theta2Deg, 'theta2Deg');
  assertFinite(omega2, 'omega2');
  assertFinite(alpha2, 'alpha2');
  assertFinite(couplerDist, 'couplerDist');
  assertFinite(couplerAngleDeg, 'couplerAngleDeg');

  const theta2Rad = theta2Deg * DEG_TO_RAD;
  const O2 = { x: 0, y: 0 };
  const O4 = { x: L1, y: 0 };
  const A = { x: L2 * Math.cos(theta2Rad), y: L2 * Math.sin(theta2Rad) };

  const dx = O4.x - A.x;
  const dy = O4.y - A.y;
  const d = Math.hypot(dx, dy);

  const tol = 1e-10 * Math.max(L1, L2, L3, L4);
  if (d < Math.abs(L3 - L4) - tol || d > L3 + L4 + tol || d <= 1e-12) {
    return {
      valid: false,
      reason: d <= 1e-12 ? 'singular-coincident' : 'angle-out-of-range',
      grashof,
      L1,
      L2,
      L3,
      L4,
      theta2Deg,
      theta2Rad,
      O2,
      O4,
      A,
      d,
    };
  }

  // Exact circle-circle intersection for joint B (singularity-free across all theta4, including pi).
  // For parallelogram / anti-parallelogram (L1 == L3, L2 == L4), use exact rational closed-form
  // kinematics with zero square-root cancellation near the change-point angles theta2 = 0, 180 deg.
  const isParallelogram = Math.abs(L1 - L3) <= 1e-9 && Math.abs(L2 - L4) <= 1e-9;
  const c2 = Math.cos(theta2Rad);
  const s2 = Math.sin(theta2Rad);

  let B;
  let theta3Rad;
  let theta4Rad;
  if (isParallelogram) {
    if (assembly === 'open') {
      B = { x: A.x + L1, y: A.y };
      theta3Rad = 0;
      theta4Rad = Math.atan2(s2, c2);
    } else {
      // Exact anti-parallelogram identity:
      // cos(th4) = ((a^2+b^2)cos(th2) - 2ab)/d^2, sin(th4) = -(a^2-b^2)sin(th2)/d^2, th3 = th2 + th4
      const d2 = L1 * L1 + L2 * L2 - 2 * L1 * L2 * c2;
      const c4 = ((L1 * L1 + L2 * L2) * c2 - 2 * L1 * L2) / d2;
      const s4 = (-(L1 * L1 - L2 * L2) * s2) / d2;
      B = { x: O4.x + L4 * c4, y: O4.y + L4 * s4 };
      theta4Rad = Math.atan2(s4, c4);
      theta3Rad = Math.atan2(Math.sin(theta2Rad + theta4Rad), Math.cos(theta2Rad + theta4Rad));
    }
  } else {
    const ux = dx / d;
    const uy = dy / d;
    const proj = (L3 * L3 - L4 * L4 + d * d) / (2 * d);
    const hSq = L3 * L3 - proj * proj;
    const h = Math.sqrt(Math.max(0, hSq));
    const branchSign = assembly === 'crossed' ? -1 : 1;
    B = {
      x: A.x + proj * ux + branchSign * h * (-uy),
      y: A.y + proj * uy + branchSign * h * ux,
    };
    theta3Rad = Math.atan2(B.y - A.y, B.x - A.x);
    theta4Rad = Math.atan2(B.y - O4.y, B.x - O4.x);
  }
  const theta3Deg = theta3Rad * RAD_TO_DEG;
  const theta4Deg = theta4Rad * RAD_TO_DEG;

  // Transmission angle mu in [0, 180] deg
  const cosMu = clamp((L3 * L3 + L4 * L4 - d * d) / (2 * L3 * L4), -1, 1);
  const muRad = Math.acos(cosMu);
  const muDeg = muRad * RAD_TO_DEG;

  // Freudenstein constants and residual verification
  const K1 = L1 / L2;
  const K2 = L1 / L4;
  const K3 = (L2 * L2 - L3 * L3 + L4 * L4 + L1 * L1) / (2 * L2 * L4);
  const freudensteinResidual =
    K1 * Math.cos(theta4Rad) - K2 * Math.cos(theta2Rad) + K3 - Math.cos(theta2Rad - theta4Rad);

  // Exact vector loop closure residual: r2 + r3 - r1 - r4
  const loopErrX = L2 * c2 + L3 * Math.cos(theta3Rad) - L1 - L4 * Math.cos(theta4Rad);
  const loopErrY = L2 * s2 + L3 * Math.sin(theta3Rad) - L4 * Math.sin(theta4Rad);
  const loopResidual = Math.hypot(loopErrX, loopErrY);

  // Analytical angular velocities & accelerations via exact loop-derivative linear system
  const sin34 = Math.sin(theta3Rad - theta4Rad);
  const nearSingular = !isParallelogram && Math.abs(sin34) < 1e-10;

  let omega3 = 0;
  let omega4 = 0;
  let alpha3 = 0;
  let alpha4 = 0;

  if (isParallelogram) {
    if (assembly === 'open') {
      omega3 = 0;
      omega4 = omega2;
      alpha3 = 0;
      alpha4 = alpha2;
    } else {
      // Exact anti-parallelogram derivatives:
      // d(th4)/d(th2) = -(a^2 - b^2)/d^2, th3 = th2 + th4
      const d2 = L1 * L1 + L2 * L2 - 2 * L1 * L2 * c2;
      const diffSq = L1 * L1 - L2 * L2;
      const ratio = -diffSq / d2;
      omega4 = ratio * omega2;
      alpha4 = ratio * alpha2 + ((2 * L1 * L2 * diffSq * s2) / (d2 * d2)) * omega2 * omega2;
      omega3 = omega2 + omega4;
      alpha3 = alpha2 + alpha4;
    }
  } else if (!nearSingular) {
    omega3 = (L2 * omega2 * Math.sin(theta4Rad - theta2Rad)) / (L3 * sin34);
    omega4 = (L2 * omega2 * Math.sin(theta3Rad - theta2Rad)) / (L4 * sin34);

    const c3 = Math.cos(theta3Rad);
    const s3 = Math.sin(theta3Rad);
    const c4 = Math.cos(theta4Rad);
    const s4 = Math.sin(theta4Rad);

    const Rx = L2 * alpha2 * s2 + L2 * omega2 * omega2 * c2 + L3 * omega3 * omega3 * c3 - L4 * omega4 * omega4 * c4;
    const Ry = -L2 * alpha2 * c2 + L2 * omega2 * omega2 * s2 + L3 * omega3 * omega3 * s3 - L4 * omega4 * omega4 * s4;

    alpha3 = (-Rx * c4 - Ry * s4) / (L3 * sin34);
    alpha4 = (-Rx * c3 - Ry * s3) / (L4 * sin34);
  }

  // Joint linear velocities and accelerations
  const vA = {
    x: -L2 * omega2 * Math.sin(theta2Rad),
    y: L2 * omega2 * Math.cos(theta2Rad),
  };
  const aA = {
    x: -L2 * alpha2 * Math.sin(theta2Rad) - L2 * omega2 * omega2 * Math.cos(theta2Rad),
    y: L2 * alpha2 * Math.cos(theta2Rad) - L2 * omega2 * omega2 * Math.sin(theta2Rad),
  };
  const vB = {
    x: -L4 * omega4 * Math.sin(theta4Rad),
    y: L4 * omega4 * Math.cos(theta4Rad),
  };
  const aB = {
    x: -L4 * alpha4 * Math.sin(theta4Rad) - L4 * omega4 * omega4 * Math.cos(theta4Rad),
    y: L4 * alpha4 * Math.cos(theta4Rad) - L4 * omega4 * omega4 * Math.sin(theta4Rad),
  };

  // Coupler point P attached to link 3 at (couplerDist, couplerAngleDeg) from AB
  const phiP = theta3Rad + couplerAngleDeg * DEG_TO_RAD;
  const P = {
    x: A.x + couplerDist * Math.cos(phiP),
    y: A.y + couplerDist * Math.sin(phiP),
  };
  const vP = {
    x: vA.x - couplerDist * omega3 * Math.sin(phiP),
    y: vA.y + couplerDist * omega3 * Math.cos(phiP),
  };
  const aP = {
    x: aA.x - couplerDist * alpha3 * Math.sin(phiP) - couplerDist * omega3 * omega3 * Math.cos(phiP),
    y: aA.y + couplerDist * alpha3 * Math.cos(phiP) - couplerDist * omega3 * omega3 * Math.sin(phiP),
  };

  return {
    valid: true,
    nearSingular,
    grashof,
    L1,
    L2,
    L3,
    L4,
    assembly,
    theta2Deg,
    theta2Rad,
    theta3Deg,
    theta3Rad,
    theta4Deg,
    theta4Rad,
    omega2,
    omega3,
    omega4,
    alpha2,
    alpha3,
    alpha4,
    muDeg,
    muRad,
    d,
    K1,
    K2,
    K3,
    freudensteinResidual,
    loopResidual,
    O2,
    O4,
    A,
    B,
    P,
    couplerDist,
    couplerAngleDeg,
    vA,
    aA,
    vB,
    aB,
    vP,
    aP,
    vAMag: Math.hypot(vA.x, vA.y),
    vBMag: Math.hypot(vB.x, vB.y),
    vPMag: Math.hypot(vP.x, vP.y),
    aAMag: Math.hypot(aA.x, aA.y),
    aBMag: Math.hypot(aB.x, aB.y),
    aPMag: Math.hypot(aP.x, aP.y),
  };
}

/**
 * Sweep a 4-bar linkage across its valid crank angle domain to produce coupler curve
 * and kinematic diagrams theta4(theta2), omega4(theta2), mu(theta2).
 */
export function sampleFourBarCycle(params, count = 181) {
  const grashof = classifyFourBar(params.L1, params.L2, params.L3, params.L4);
  if (!grashof.assemblable) {
    return { grashof, theta2Deg: [], theta4Deg: [], omega4: [], muDeg: [], couplerX: [], couplerY: [] };
  }
  const [lo, hi] = grashof.validAngleRangeDeg;
  const pad = Math.min(0.25, 0.02 * Math.max(0, hi - lo));
  const [a0, a1] = grashof.fullInputRotation ? [0, 360] : [lo + pad, hi - pad];
  const angles = a1 > a0 ? linspace(a0, a1, count) : [0.5 * (lo + hi)];

  const theta2Deg = [];
  const theta4Deg = [];
  const omega4 = [];
  const muDeg = [];
  const couplerX = [];
  const couplerY = [];

  for (const ang of angles) {
    const st = solveFourBar({ ...params, theta2Deg: ang });
    if (!st.valid) continue;
    theta2Deg.push(ang);
    // Unwrap theta4 smoothly for continuous curves
    let th4 = st.theta4Deg;
    if (theta4Deg.length > 0) {
      const prev = theta4Deg[theta4Deg.length - 1];
      while (th4 - prev > 180) th4 -= 360;
      while (th4 - prev < -180) th4 += 360;
    }
    theta4Deg.push(th4);
    omega4.push(st.nearSingular ? NaN : st.omega4);
    muDeg.push(st.muDeg);
    couplerX.push(st.P.x);
    couplerY.push(st.P.y);
  }

  // Close the coupler loop visually for full-rotation linkages
  if (grashof.fullInputRotation && couplerX.length > 2) {
    couplerX.push(couplerX[0]);
    couplerY.push(couplerY[0]);
  }

  return { grashof, theta2Deg, theta4Deg, omega4, muDeg, couplerX, couplerY };
}

// ============================================================================
// 6. HEBREW STEP-BY-STEP DERIVATION BUILDERS
// ============================================================================

export function buildNTSteps(res) {
  const rhoStr = Number.isFinite(res.rho) ? `${fmt(res.rho)} m` : '∞';
  const steps = [];

  if (res.mode === 'curve') {
    steps.push({
      title: 'גזירת המהירות והתאוצה הקרטזיות לאורך המסלול',
      explanation: `מחשבים את המיקום, המהירות והתאוצה של החלקיק ברגע t = ${fmt(res.t)} s לאורך המסלול הנבחר.`,
      formula: `${res.formulaLabel}\nr = (${fmt(res.pos.x)}, ${fmt(res.pos.y)}) m\nv = (${fmt(res.vel.x)}, ${fmt(res.vel.y)}) m/s  ⇒  |v| = ${fmt(res.v)} m/s\na = (${fmt(res.acc.x)}, ${fmt(res.acc.y)}) m/s²`,
      result: `v = ${fmt(res.v)} m/s`,
    });
  } else {
    steps.push({
      title: 'ריכוז נתוני התנועה במערכת נורמל–משיק (n-t)',
      explanation: 'מזהים את המהירות המשיקית v, קצב שינוי גודל המהירות v̇, רדיוס העקמומיות ρ ומסת הגוף m.',
      formula: `v = ${fmt(res.v)} m/s ,   v̇ = ${fmt(res.vDot)} m/s² ,   ρ = ${rhoStr} ,   m = ${fmt(res.mass)} kg`,
      result: `κ = 1/ρ = ${fmt(res.kappa)} m⁻¹`,
    });
  }

  steps.push({
    title: 'חישוב רכיב התאוצה המשיקי (a_t) ורכיב התאוצה הנורמלי (a_n)',
    explanation: 'התאוצה המשיקית משנה את גודל המהירות בלבד, ואילו התאוצה הנורמלית (צנטריפטלית) משנה את כיוונה ומכוונת תמיד אל מרכז העקמומיות.',
    formula: `a_t = v̇ = ${fmt(res.at)} m/s²\na_n = v² / ρ = (${fmt(res.v)})² / ${Number.isFinite(res.rho) ? fmt(res.rho) : '∞'} = ${fmt(res.an)} m/s²`,
    result: `a_t = ${fmt(res.at)} , a_n = ${fmt(res.an)} m/s²`,
  });

  steps.push({
    title: 'שקול התאוצה וזווית הנטייה ביחס למשיק',
    explanation: 'מכיוון שווקטורי היחידה e_t ו-e_n אורתוגונליים, מחשבים את הגודל לפי פיתגורס ואת הזווית β ביחס למשיק.',
    formula: `|a| = √(a_t² + a_n²) = √[(${fmt(res.at)})² + (${fmt(res.an)})²] = ${fmt(res.aMag)} m/s²\nβ = atan2(a_n, a_t) = ${fmt(res.betaDeg)}°`,
    result: `|a| = ${fmt(res.aMag)} m/s²`,
  });

  steps.push({
    title: 'החוק השני של ניוטון בצירים n-t והספק רגעי',
    explanation: 'מכפילים כל רכיב תאוצה במסה m לקבלת הכוח המשיקי והכוח הצנטריפטלי הנדרשים; רק הכוח המשיקי מבצע עבודה.',
    formula: `ΣF_t = m·a_t = ${fmt(res.Ft)} N   |   ΣF_n = m·a_n = ${fmt(res.Fn)} N\n|ΣF| = ${fmt(res.FMag)} N   |   P = F_t · v = ${fmt(res.power)} W`,
    result: `F_n = ${fmt(res.Fn)} N ,  |ΣF| = ${fmt(res.FMag)} N`,
  });

  return steps;
}

export function buildPolarSteps(res) {
  return [
    {
      title: 'נתוני המצב הפולאריים ברגע הנבדק',
      explanation: res.formulaLabel
        ? `גזירה אנליטית של המסלול הפולארי ברגע t = ${fmt(res.t)} s לקבלת (r, ṙ, r̈) ו-(θ, θ̇, θ̈).`
        : 'ריכוז הקואורדינטות הפולאריות ונגזרותיהן בזמן.',
      formula: `${res.formulaLabel ? res.formulaLabel + '\n' : ''}r = ${fmt(res.r)} m ,  ṙ = ${fmt(res.rDot)} m/s ,  r̈ = ${fmt(res.rDDot)} m/s²\nθ = ${fmt(res.thetaDeg)}° ,  θ̇ = ${fmt(res.thetaDot)} rad/s ,  θ̈ = ${fmt(res.thetaDDot)} rad/s²`,
      result: `r = ${fmt(res.r)} m , θ = ${fmt(res.thetaDeg)}°`,
    },
    {
      title: 'חישוב רכיבי המהירות הפולאריים (v_r, v_θ)',
      explanation: 'המהירות מתפרקת לרכיב רדיאלי לאורך הזרוע e_r ורכיב רוחבי הניצב לזרוע e_θ.',
      formula: `v_r = ṙ = ${fmt(res.vr)} m/s\nv_θ = r·θ̇ = (${fmt(res.r)})·(${fmt(res.thetaDot)}) = ${fmt(res.vTheta)} m/s\n|v| = √(v_r² + v_θ²) = ${fmt(res.vMag)} m/s`,
      result: `|v| = ${fmt(res.vMag)} m/s`,
    },
    {
      title: 'חישוב התאוצה הרדיאלית a_r והתאוצה הרוחבית a_θ (כולל קוריוליס)',
      explanation: 'שימו לב לאיבר הצנטריפטלי (−rθ̇²) ולאיבר קוריוליס (2ṙθ̇) הנובע מסיבוב מערכת הצירים e_r, e_θ.',
      formula: `a_r = r̈ − r·θ̇² = ${fmt(res.aRadialLinear)} − ${fmt(-res.aCentripetal)} = ${fmt(res.ar)} m/s²\na_θ = r·θ̈ + 2·ṙ·θ̇ = ${fmt(res.aAngular)} + (${fmt(res.aCoriolis)}) = ${fmt(res.aTheta)} m/s²\n|a| = √(a_r² + a_θ²) = ${fmt(res.aMag)} m/s²`,
      result: `a_cor = ${fmt(res.aCoriolis)} m/s² , |a| = ${fmt(res.aMag)} m/s²`,
    },
    {
      title: 'החוק השני של ניוטון ותנע זוויתי סביב הראשית O',
      explanation: 'הכוח הרוחבי F_θ יוצר מומנט סביב O השווה לקצב שינוי התנע הזוויתי H_O = m·r²·θ̇.',
      formula: `ΣF_r = m·a_r = ${fmt(res.Fr)} N   |   ΣF_θ = m·a_θ = ${fmt(res.FTheta)} N   |   |ΣF| = ${fmt(res.FMag)} N\nH_O = m·r²·θ̇ = ${fmt(res.angularMomentum)} kg·m²/s   |   M_O = r·F_θ = ${fmt(res.torqueO)} N·m`,
      result: `F_r = ${fmt(res.Fr)} N , F_θ = ${fmt(res.FTheta)} N`,
    },
  ];
}

export function buildProjectileSteps(res) {
  const mass = Number.isFinite(res.mass) && res.mass > 0 ? res.mass : 1.0;
  const vac =
    res.vacuum ||
    (res.dragModel === 'none'
      ? res
      : solveProjectileVacuum({ v0: res.v0, angleDeg: res.angleDeg, y0: res.y0, g: res.g }));
  const initialEnergy = Number.isFinite(res.initialEnergy)
    ? res.initialEnergy
    : 0.5 * mass * res.v0 * res.v0 + mass * res.g * res.y0;
  const finalEnergy = Number.isFinite(res.finalEnergy)
    ? res.finalEnergy
    : 0.5 * mass * res.impactSpeed * res.impactSpeed;
  const energyLoss = Number.isFinite(res.energyLoss)
    ? res.energyLoss
    : Math.max(0, initialEnergy - finalEnergy);
  const rangeReductionPct = Number.isFinite(res.rangeReductionPct)
    ? res.rangeReductionPct
    : vac.range > EPS
      ? ((vac.range - res.range) / vac.range) * 100
      : 0;

  const steps = [
    {
      title: 'פירוק מהירות השיגור לרכיבים אופקי ואנכי',
      explanation: 'מפרקים את מהירות השיגור v₀ לפי זווית ההגבהה θ.',
      formula: `v_x0 = v₀·cos(${fmt(res.angleDeg)}°) = ${fmt(res.vx0)} m/s\nv_y0 = v₀·sin(${fmt(res.angleDeg)}°) = ${fmt(res.vy0)} m/s   |   y₀ = ${fmt(res.y0)} m , g = ${fmt(res.g)} m/s²`,
      result: `v_x0 = ${fmt(res.vx0)} , v_y0 = ${fmt(res.vy0)} m/s`,
    },
  ];

  if (res.dragModel === 'none') {
    steps.push({
      title: 'זמן הגעה לשיא הגובה וגובה מרבי (ואקום)',
      explanation: 'בשיא המסלול v_y(t_apex) = 0, ומכאן מחשבים את זמן השיא והגובה המרבי.',
      formula: `t_apex = v_y0 / g = ${fmt(res.tApex)} s\ny_max = y₀ + v_y0² / (2g) = ${fmt(res.maxHeight)} m`,
      result: `y_max = ${fmt(res.maxHeight)} m`,
    });
    steps.push({
      title: 'זמן מעוף כולל T וטווח אופקי R',
      explanation: res.y0 > 0
        ? 'פותרים את המשוואה הריבועית y(T) = y₀ + v_y0·T − ½gT² = 0 עבור השורש החיובי.'
        : 'עבור y₀ = 0 מתקבלות הנוסחאות הקלאסיות T = 2v₀sinθ/g ו-R = v₀²sin(2θ)/g.',
      formula: `T = [v_y0 + √(v_y0² + 2g·y₀)] / g = ${fmt(res.flightTime)} s\nR = v_x0 · T = ${fmt(res.range)} m   (θ_opt = ${fmt(res.optimalAngleDeg)}°)`,
      result: `R = ${fmt(res.range)} m , T = ${fmt(res.flightTime)} s`,
    });
    steps.push({
      title: 'מהירות הפגיעה ושימור אנרגיה מכנית',
      explanation: 'ללא התנגדות אוויר האנרגיה המכנית נשמרת בדיוק: ½v_f² = ½v₀² + g·y₀.',
      formula: `v_f = √(v₀² + 2g·y₀) = ${fmt(res.impactSpeed)} m/s   |   θ_f = ${fmt(res.impactAngleDeg)}°\nE_0 = E_f = ${fmt(initialEnergy)} J`,
      result: `v_f = ${fmt(res.impactSpeed)} m/s`,
    });
  } else if (res.dragModel === 'linear') {
    const xEq = Math.abs(res.windX || 0) > 1e-12
      ? `x(t) = v_wind·t + ((v_x0 − v_wind)/γ)·(1 − e^(−γt))   (v_wind = ${fmt(res.windX)} m/s)`
      : `x(t) = (v_x0/γ)·(1 − e^(−γt))`;
    const rangeDeltaStr = `ΔR = ${rangeReductionPct >= 0 ? '−' : '+'}${fmt(Math.abs(rangeReductionPct))}%`;
    const rangeChangeText =
      rangeReductionPct >= 0
        ? `הטווח קטן ב-${fmt(rangeReductionPct)}%`
        : `הטווח גדל ב-${fmt(Math.abs(rangeReductionPct))}% (בהשפעת רוח גבית)`;
    steps.push({
      title: 'משוואת התנועה עם גרר לינארי F_d = −c·v ופתרון סגור',
      explanation: 'מגדירים את מקדם הדעיכה γ = c/m ואת המהירות הסופית v_t = g/γ.',
      formula: `γ = c/m = ${fmt(res.gamma)} s⁻¹   |   v_t = g/γ = ${fmt(res.terminalSpeed)} m/s\n${xEq}\ny(t) = y₀ + ((v_y0 + v_t)/γ)·(1 − e^(−γt)) − v_t·t`,
      result: `v_t = ${fmt(res.terminalSpeed)} m/s`,
    });
    steps.push({
      title: 'שיא גובה, זמן מעוף וטווח (מציאת שורש בשיטת Brent)',
      explanation: `זמן השיא מתקבל אנליטית, וזמן הפגיעה y(T)=0 מחושב לדיוק מכונה באמצעות אלגוריתם Brent. בהשוואה למסלול בוואקום (${fmt(vac.range)} m), ${rangeChangeText}.`,
      formula: `t_apex = (1/γ)·ln(1 + γ·v_y0/g) = ${fmt(res.tApex)} s  ⇒  y_max = ${fmt(res.maxHeight)} m\nT = ${fmt(res.flightTime)} s   |   R = ${fmt(res.range)} m   (R_vac = ${fmt(vac.range)} m, ${rangeDeltaStr})`,
      result: `R = ${fmt(res.range)} m`,
    });
    steps.push({
      title: 'מהירות פגיעה ואובדן אנרגיה לגרר',
      explanation: 'עבודת הגרר שוחקת את האנרגיה המכנית וגורמת לירידה תלולה יותר מזווית השיגור.',
      formula: `v_f = ${fmt(res.impactSpeed)} m/s  (θ_f = ${fmt(res.impactAngleDeg)}°)\nΔE_drag = E_0 − E_f = ${fmt(energyLoss)} J`,
      result: `ΔE = ${fmt(energyLoss)} J`,
    });
  } else {
    const rangeDeltaStr = `ΔR = ${rangeReductionPct >= 0 ? '−' : '+'}${fmt(Math.abs(rangeReductionPct))}%`;
    const quadCompareText =
      rangeReductionPct >= 0
        ? `הגרר הריבועי מקטין את הטווח (מ-${fmt(vac.range)} m בוואקום — קטן ב-${fmt(rangeReductionPct)}%) ואת הגובה המרבי (מ-${fmt(vac.maxHeight)} m) והופך את המסלול לא-סימטרי.`
        : `בהשוואה למסלול בוואקום (${fmt(vac.range)} m), הטווח גדל ב-${fmt(Math.abs(rangeReductionPct))}% (בהשפעת רוח גבית), והגובה המרבי משתנה מ-${fmt(vac.maxHeight)} m תוך הפיכת המסלול ללא-סימטרי.`;
    steps.push({
      title: 'מערכת מד״ר עם גרר ריבועי F_d = −k·|v_rel|·v_rel',
      explanation: 'המשוואות בציר x ו-y מצומדות דרך גודל המהירות היחסית |v − v_wind| ולכן פותרים באמצעות אינטגרטור RK45 אדפטיבי.',
      formula: `k/m = ${fmt(res.km)} m⁻¹   |   v_t = √(mg/k) = ${fmt(res.terminalSpeed)} m/s\nv̇_x = −(k/m)|v_rel|·(v_x − v_w) ,   v̇_y = −g − (k/m)|v_rel|·v_y`,
      result: `v_t = ${fmt(res.terminalSpeed)} m/s`,
    });
    steps.push({
      title: 'השוואת ביצועים מול מסלול ואקום',
      explanation: quadCompareText,
      formula: `y_max = ${fmt(res.maxHeight)} m  (y_max,vac = ${fmt(vac.maxHeight)} m)\nT = ${fmt(res.flightTime)} s   |   R = ${fmt(res.range)} m  (R_vac = ${fmt(vac.range)} m, ${rangeDeltaStr})`,
      result: `R = ${fmt(res.range)} m`,
    });
    steps.push({
      title: 'פגיעה ואנרגיה שאבדה להתנגדות האוויר',
      explanation: 'מחשבים את מהירות וזווית הפגיעה בקרקע ואת האנרגיה שפוזרה על-ידי כוח הגרר.',
      formula: `v_f = ${fmt(res.impactSpeed)} m/s  (θ_f = ${fmt(res.impactAngleDeg)}°)\nΔE_drag = ${fmt(energyLoss)} J`,
      result: `v_f = ${fmt(res.impactSpeed)} m/s`,
    });
  }

  return steps;
}

export function buildSliderCrankSteps(res) {
  const offsetNote = Math.abs(res.e) > 1e-12 ? ` − ${fmt(res.e)}` : '';
  return [
    {
      title: 'ניתוח מיקום מדויק וזווית הטלטל β',
      explanation: `מסגירת הלולאה הגיאומטרית בציר y מקבלים את sin(β), ומהיטל ציר x את מיקום פין הבוכנה x_p (אורך המהלך הכולל S = ${fmt(res.stroke)} m).`,
      formula: `sin(β) = (r·sinθ${offsetNote}) / l = ${fmt(Math.sin(res.betaRad))}  ⇒  β = ${fmt(res.betaDeg)}°  (θ₃ = ${fmt(res.theta3Deg)}°)\nx_p = r·cosθ + l·cosβ = ${fmt(res.xp)} m   (S = ${fmt(res.stroke)} m)`,
      result: `x_p = ${fmt(res.xp)} m`,
    },
    {
      title: 'ניתוח מהירות הבוכנה ומהירות זוויתית של הטלטל',
      explanation: 'גוזרים את משוואות סגירת הלולאה בזמן לקבלת ω₃ ומהירות הבוכנה ẋ_p.',
      formula: `ω₃ = −β̇ = −(r·ω·cosθ) / (l·cosβ) = ${fmt(res.omega3)} rad/s\nẋ_p = −r·ω·sin(θ + β) / cos(β) = ${fmt(res.vp)} m/s`,
      result: `ẋ_p = ${fmt(res.vp)} m/s`,
    },
    {
      title: 'ניתוח תאוצת הבוכנה ותאוצה זוויתית של הטלטל',
      explanation: 'גזירה שנייה מדויקת כוללת את התרומה הצנטריפטלית של הארכובה ושל הטלטל (כולל ההרמוניה השנייה λ = r/l).',
      formula: `α₃ = −β̈ = ${fmt(res.alpha3)} rad/s²\nẍ_p = −rα·sinθ − rω²·cosθ − lβ̈·sinβ − lβ̇²·cosβ = ${fmt(res.ap)} m/s²`,
      result: `ẍ_p = ${fmt(res.ap)} m/s²`,
    },
    {
      title: 'דינמיקת הבוכנה: כוח אינרציה, עומס בטלטל ומומנט ארכובה',
      explanation: 'משיווי משקל דינמי של הבוכנה ועקרון העבודה הווירטואלית מחשבים את כוח הטלטל, לחץ הדופן ומומנט ההנעה.',
      formula: `F_inertia = −m_p·ẍ_p = ${fmt(res.fInertia)} N   |   F_rod = ${fmt(res.rodAxialForce)} N\nN_wall = ${fmt(res.wallNormalForce)} N   |   T_crank = (m_p·ẍ_p − F_ext)·(dx_p/dθ) = ${fmt(res.crankTorque)} N·m`,
      result: `T_crank = ${fmt(res.crankTorque)} N·m`,
    },
  ];
}

export function buildFourBarSteps(res) {
  if (!res.valid) {
    return [
      {
        title: 'זווית כניסה מחוץ לתחום ההרכבה',
        explanation: `המרחק בין פין A לציר O₄ הוא d = ${fmt(res.d)}, שאינו מקיים את אי-שוויון המשולש |L₃ − L₄| ≤ d ≤ L₃ + L₄.`,
        formula: `θ₂ ∈ [${fmt(res.grashof.validAngleRangeDeg[0])}°, ${fmt(res.grashof.validAngleRangeDeg[1])}°]`,
        result: 'בלתי ניתן להרכבה בזווית זו',
      },
    ];
  }
  const g = res.grashof;
  return [
    {
      title: 'סיווג גראשהוף (Grashof Criterion)',
      explanation: `ממיינים את ארבעת האורכים ומחשבים s + l לעומת p + q. סיווג המנגנון: ${g.nameHe}.`,
      formula: `s + l = ${fmt(g.s)} + ${fmt(g.l)} = ${fmt(g.grashofSumSL)}   vs   p + q = ${fmt(g.p)} + ${fmt(g.q)} = ${fmt(g.grashofSumPQ)}\ns = ${g.shortestKey}   |   μ ∈ [${fmt(g.muMinDeg)}°, ${fmt(g.muMaxDeg)}°]`,
      result: g.nameHe,
    },
    {
      title: 'פתרון מיקום מדויק (סגירת לולאה וקטורית / פרוידנשטיין)',
      explanation: `מוצאים את צומת B כחיתוך מעגלי המוטות L₃ ו-L₄ (ענף ${res.assembly === 'open' ? 'פתוח (Open)' : 'מוצלב (Crossed)'}) ומאמתים את משוואת פרוידנשטיין.`,
      formula: `d = |O₄ − A| = ${fmt(res.d)}   |   K₁=${fmt(res.K1)}, K₂=${fmt(res.K2)}, K₃=${fmt(res.K3)}\nθ₃ = ${fmt(res.theta3Deg)}° ,   θ₄ = ${fmt(res.theta4Deg)}° ,   μ = ${fmt(res.muDeg)}°\n||r₂ + r₃ − r₁ − r₄|| = ${fmt(res.loopResidual, 2)}`,
      result: `θ₃ = ${fmt(res.theta3Deg)}° , θ₄ = ${fmt(res.theta4Deg)}°`,
    },
    {
      title: 'ניתוח מהירויות זוויתיות ולינאריות',
      explanation: 'מגזירת משוואת הלולאה r₂ + r₃ = r₁ + r₄ מתקבלת מערכת לינארית 2×2 עבור ω₃ ו-ω₄.',
      formula: `ω₃ = (L₂·ω₂·sin(θ₄ − θ₂)) / (L₃·sin(θ₃ − θ₄)) = ${fmt(res.omega3)} rad/s\nω₄ = (L₂·ω₂·sin(θ₃ − θ₂)) / (L₄·sin(θ₃ − θ₄)) = ${fmt(res.omega4)} rad/s\n|v_A| = ${fmt(res.vAMag)} ,  |v_B| = ${fmt(res.vBMag)} ,  |v_P| = ${fmt(res.vPMag)}`,
      result: `ω₃ = ${fmt(res.omega3)} , ω₄ = ${fmt(res.omega4)} rad/s`,
    },
    {
      title: 'ניתוח תאוצות זוויתיות ולינאריות (כולל נקודת טלטל P)',
      explanation: 'גזירה שנייה של סגירת הלולאה נותנת את תאוצות המוטות α₃ ו-α₄ ואת תאוצות המפרקים.',
      formula: `α₃ = ${fmt(res.alpha3)} rad/s²   |   α₄ = ${fmt(res.alpha4)} rad/s²\n|a_A| = ${fmt(res.aAMag)} ,  |a_B| = ${fmt(res.aBMag)} ,  |a_P| = ${fmt(res.aPMag)}`,
      result: `α₃ = ${fmt(res.alpha3)} , α₄ = ${fmt(res.alpha4)} rad/s²`,
    },
  ];
}

// Re-export normalizeAngle helper for angle wrapping convenience
export { normalizeAngle };
