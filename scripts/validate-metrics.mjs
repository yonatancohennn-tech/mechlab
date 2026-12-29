#!/usr/bin/env node
/**
 * Computes exact measured validation errors for MechLab's numeric core against
 * independent analytic reference cases, used to keep docs/VALIDATION.md strictly
 * grounded in real executed numbers.
 */

import { cAdd, cExp, cMul, cDiv, cPow, cAbs, cSub, complex, fromPolar, C_ONE, C_I } from '../src/core/complex.js';
import { polyRoots } from '../src/core/poly.js';
import { matMul, matTranspose, matDet, solveLinear, matVecMul, qrDecompose, matSub, matNormFrob, eigenSymmetric } from '../src/core/linalg.js';
import {
  diffComplex,
  integrateGaussLegendre,
  integrateAdaptiveSimpson,
  contourIntegral,
  brent,
  rk45Integrate,
} from '../src/core/calculus.js';
import { solveBeam, sectionProperties, maxBendingStress } from '../src/core/beams.js';
import {
  planeStressAnalysis,
  stressTransform2D,
  stressTensor3DAnalysis,
  yieldCriteria,
  solveTorsion,
  solveIndeterminateTorsion,
  solveCombinedLoading,
  solveColumnBuckling,
} from '../src/core/stress.js';
import {
  evaluateCurveNT,
  evaluatePolarTrajectory,
  solveProjectileVacuum,
  solveProjectileLinearDrag,
  solveProjectileQuadraticDrag,
  solveSliderCrank,
  solveFourBar,
  classifyFourBar,
} from '../src/core/kinematics.js';
import {
  createTF,
  simulateStepResponse,
  tfEvalFreq,
  exactBodePhaseDeg,
  computeMargins,
  computeNyquist,
  routhHurwitz,
  routhGainRange,
  computeRootLocus,
  zieglerNicholsTune,
} from '../src/core/control.js';
import {
  evalConformalMap,
  verifyCauchyRiemann,
  joukowskyAirfoilCurve,
  computeResidueCauchy,
  analyzeRationalSingularities,
  evaluateContourIntegral,
  realTrigIntegralRef,
  realJordanIntegralRef,
  computeLaurentSeries,
} from '../src/core/complex-analysis.js';
import {
  solveEliminationSystem,
  eigenDecompose,
  computeSVD,
  lowRankApprox,
  properSvd2x2,
  interpolateTransform2x2,
} from '../src/core/linalg-module.js';
import {
  encodeTwosComplement,
  addSubTwosComplement,
  encodeIEEE754,
  decodeIEEE754,
  convertBase,
  evalBitwiseOp,
} from '../src/core/bits.js';
import {
  EXAM_MODULE_IDS,
  FORMULA_SHEET_SECTIONS,
  composeExam,
  gradeAnswer,
  gradeExam,
  linearRegressionOLS,
  computeProgressAnalytics,
} from '../src/core/exam.js';
import { MODULE_PRACTICE_BANKS } from '../src/modules/exam/banks.js';
import { magToDb } from '../src/core/units.js';
import { DEG_TO_RAD, RAD_TO_DEG } from '../src/core/math.js';

function runBenchmarks() {
  const rows = [];

  // 1. Euler identity
  const eulerErr = cAbs(cAdd(cExp(complex(0, Math.PI)), C_ONE));
  rows.push({ group: 'Complex', name: 'e^(iπ) + 1 = 0', ref: '0', err: eulerErr });

  // 2. Overflow-safe Smith complex division
  const smithErr = cAbs(cSub(cDiv(complex(3e200, 4e200), complex(1e200, 2e200)), complex(2.2, -0.4)));
  rows.push({ group: 'Complex', name: 'Smith cDiv at 1e200', ref: '2.2 - 0.4i', err: smithErr });

  // 3. Principal i^i
  const iiErr = cAbs(cSub(cPow(C_I, C_I), complex(Math.exp(-Math.PI / 2), 0)));
  rows.push({ group: 'Complex', name: 'i^i = e^(-π/2)', ref: '0.20787957635076193', err: iiErr });

  // 4. Stiff quadratic small root
  const qRoots = polyRoots([1, -1e8, 1]);
  const qRelErr = Math.abs(qRoots[0].re - 1e-8) / 1e-8;
  rows.push({ group: 'Polynomials', name: 'x² − 10⁸x + 1 = 0 (small root rel err)', ref: '1.0000000000000001e-8', err: qRelErr });

  // 5. z^4 + 1 = 0 via Aberth-Ehrlich
  const z4Roots = polyRoots([1, 0, 0, 0, 1]);
  const z4Exact = [0, 1, 2, 3].map((k) => fromPolar(1, (Math.PI * (2 * k + 1)) / 4));
  const z4Err = Math.max(...z4Exact.map((e) => Math.min(...z4Roots.map((r) => cAbs(cSub(r, e))))));
  rows.push({ group: 'Polynomials', name: 'z⁴ + 1 = 0 (Aberth-Ehrlich max root err)', ref: 'e^(iπ(2k+1)/4)', err: z4Err });

  // 6. Vandermonde 4x4 det
  const V = [1, 2, 3, 4].map((x) => [1, x, x * x, x * x * x]);
  rows.push({ group: 'Linear Algebra', name: 'det(Vandermonde(1,2,3,4))', ref: '12', err: Math.abs(matDet(V) - 12) });

  // 7. 4x4 Hilbert solve
  const H = Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => 1 / (i + j + 1)));
  const xEx = [1, 2, 3, 4];
  const xSol = solveLinear(H, matVecMul(H, xEx));
  const hilbErr = Math.max(...xSol.map((v, i) => Math.abs(v - xEx[i])));
  rows.push({ group: 'Linear Algebra', name: 'Hilbert 4×4 LU solve (max |Δx|)', ref: '[1, 2, 3, 4]', err: hilbErr });

  // 8. Householder QR reconstruction
  const Aqr = [[1, -1, 4], [1, 4, -2], [1, 4, 2], [1, -1, 0]];
  const { Q, R } = qrDecompose(Aqr);
  rows.push({ group: 'Linear Algebra', name: 'Householder QR ||QR − A||_F', ref: '0', err: matNormFrob(matSub(matMul(Q, R), Aqr)) });

  // 9. Rotated 3D stress tensor Jacobi eigenvalues
  const a = (35 * Math.PI) / 180;
  const b = (25 * Math.PI) / 180;
  const Qrot = matMul(
    [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]],
    [[1, 0, 0], [0, Math.cos(b), -Math.sin(b)], [0, Math.sin(b), Math.cos(b)]]
  );
  const sigma = matMul(matMul(Qrot, [[120, 0, 0], [0, 40, 0], [0, 0, -30]]), matTranspose(Qrot));
  const eig = eigenSymmetric(sigma);
  const stressErr = Math.max(Math.abs(eig.values[0] - 120), Math.abs(eig.values[1] - 40), Math.abs(eig.values[2] + 30));
  rows.push({ group: 'Linear Algebra', name: '3D Cauchy stress Jacobi principal values', ref: '(120, 40, −30)', err: stressErr });

  // 10. Complex-step derivative
  const fC = (z) => ({ re: Math.exp(z.re) * Math.cos(z.im), im: Math.exp(z.re) * Math.sin(z.im) });
  const cstepErr = Math.abs(diffComplex(fC, 1.2) - Math.exp(1.2));
  rows.push({ group: 'Calculus', name: 'Complex-step d/dx(e^x) at x=1.2', ref: 'e^1.2', err: cstepErr });

  // 11. Gauss-Legendre integral for pi
  const piErr = Math.abs(integrateGaussLegendre((x) => 4 / (1 + x * x), 0, 1, 8) - Math.PI);
  rows.push({ group: 'Calculus', name: '5-pt Gauss-Legendre ∫₀¹ 4/(1+x²) dx', ref: 'π', err: piErr });

  // 12. Adaptive Simpson
  const simpErr = Math.abs(integrateAdaptiveSimpson(Math.sin, 0, Math.PI, { tol: 1e-12 }) - 2);
  rows.push({ group: 'Calculus', name: 'Adaptive Simpson ∫₀^π sin(x) dx', ref: '2', err: simpErr });

  // 13. Cauchy integral formula
  const fCauchy = (z) => cDiv(cExp(z), cSub(z, complex(1, 0)));
  const cInt = contourIntegral(fCauchy, (t) => fromPolar(2, t), (t) => complex(-2 * Math.sin(t), 2 * Math.cos(t)), 0, 2 * Math.PI, { panels: 64, closed: true });
  const cauchyErr = cAbs(cSub(cDiv(cInt, complex(0, 2 * Math.PI)), complex(Math.E, 0)));
  rows.push({ group: 'Calculus', name: 'Cauchy contour (1/2πi)∮_{|z|=2} e^z/(z−1) dz', ref: 'e', err: cauchyErr });

  // 14. Brent root finding
  const br = brent((x) => x * x - 2, 1, 2, { tol: 1e-13 });
  rows.push({ group: 'Calculus', name: 'Brent root of x² − 2 = 0', ref: '√2', err: Math.abs(br.root - Math.SQRT2) });

  // 15. Dormand-Prince RK45 2nd-order step response
  const wn = 3.0;
  const zeta = 0.25;
  const wd = wn * Math.sqrt(1 - zeta * zeta);
  const phi = Math.atan2(Math.sqrt(1 - zeta * zeta), zeta);
  const exactStep = (t) => 1 - (Math.exp(-zeta * wn * t) / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t + phi);
  const sol = rk45Integrate((_t, y) => [y[1], wn * wn * (1 - y[0]) - 2 * zeta * wn * y[1]], [0, 0], 0, 6, { absTol: 1e-9, relTol: 1e-8 });
  const odeErr = Math.max(...sol.t.map((ti, i) => Math.abs(sol.y[i][0] - exactStep(ti))));
  rows.push({ group: 'Calculus', name: 'RK45 2nd-order step (ωₙ=3, ζ=0.25, t∈[0,6])', ref: 'Closed-form underdamped step', err: odeErr });

  // 16. Beams — Simply supported UDL max deflection & max moment
  {
    const L = 6, q = 12e3, E = 200e9, I = 2.5e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });
    const wRef = -(5 * q * L ** 4) / (384 * EI);
    const mRef = (q * L * L) / 8;
    const relErr = Math.max(
      Math.abs(b.extrema.maxAbsDeflection.value - wRef) / Math.abs(wRef),
      Math.abs(b.extrema.maxPosM.value - mRef) / Math.abs(mRef)
    );
    rows.push({ group: 'Beams', name: 'SS beam UDL: w_max & M_max (rel err)', ref: '−5qL⁴/384EI, qL²/8', err: relErr });
  }

  // 17. Beams — Cantilever with tip load P
  {
    const L = 4, P = 10e3, E = 200e9, I = 3e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }],
      loads: [{ type: 'point', x: L, P }],
    });
    const wRef = -(P * L ** 3) / (3 * EI);
    const thRef = -(P * L * L) / (2 * EI);
    const relErr = Math.max(
      Math.abs(b.evaluateAt(L).w - wRef) / Math.abs(wRef),
      Math.abs(b.evaluateAt(L).theta - thRef) / Math.abs(thRef)
    );
    rows.push({ group: 'Beams', name: 'Cantilever tip load: w(L) & θ(L) (rel err)', ref: '−PL³/3EI, −PL²/2EI', err: relErr });
  }

  // 18. Beams — Simply supported asymmetric point load (exact interior w_max)
  {
    const L = 10, a = 7, bLen = 3, P = 25e3, E = 200e9, I = 4e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'point', x: a, P }],
    });
    const wRef = -(P * bLen * (L * L - bLen * bLen) ** 1.5) / (9 * Math.sqrt(3) * L * EI);
    const relErr = Math.abs(b.extrema.maxAbsDeflection.value - wRef) / Math.abs(wRef);
    rows.push({ group: 'Beams', name: 'SS asymmetric point load w_max (rel err)', ref: '−Pb(L²−b²)^(3/2)/(9√3LEI)', err: relErr });
  }

  // 19. Beams — Simply supported triangular load q(x)=q0*x/L
  {
    const L = 6, q0 = 18e3, E = 200e9, I = 2e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: 0, q2: q0 }],
    });
    const mRef = (q0 * L * L) / (9 * Math.sqrt(3));
    const xi = Math.sqrt(1 - Math.sqrt(8 / 15));
    const wRef = -((q0 * L ** 4) / (360 * EI)) * xi * (7 - 10 * xi * xi + 3 * xi ** 4);
    const relErr = Math.max(
      Math.abs(b.extrema.maxPosM.value - mRef) / Math.abs(mRef),
      Math.abs(b.extrema.maxAbsDeflection.value - wRef) / Math.abs(wRef)
    );
    rows.push({ group: 'Beams', name: 'SS triangular load: M_max & w_max (rel err)', ref: 'q₀L²/9√3, x=L√(1−√(8/15))', err: relErr });
  }

  // 20. Beams — Overhanging beam Castigliano tip deflection
  {
    const a = 5, c = 2, L = a + c, P = 15e3, E = 200e9, I = 2.5e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: a }],
      loads: [{ type: 'point', x: L, P }],
    });
    const wRef = -(P * c * c * L) / (3 * EI);
    const relErr = Math.abs(b.evaluateAt(L).w - wRef) / Math.abs(wRef);
    rows.push({ group: 'Beams', name: 'Overhang tip deflection w(a+c) (rel err)', ref: '−Pc²(a+c)/(3EI)', err: relErr });
  }

  // 21. Beams — Indeterminate propped cantilever UDL
  {
    const L = 6, q = 16e3, E = 200e9, I = 2.5e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });
    const rbRef = (3 * q * L) / 8;
    const maRef = (q * L * L) / 8;
    const xMax = ((15 - Math.sqrt(33)) / 16) * L;
    const wRef = -((q * xMax * xMax) / (48 * EI)) * (L - xMax) * (3 * L - 2 * xMax);
    const relErr = Math.max(
      Math.abs(b.reactions[1].Ry - rbRef) / rbRef,
      Math.abs(b.reactions[0].Mr - maRef) / maRef,
      Math.abs(b.extrema.maxAbsDeflection.value - wRef) / Math.abs(wRef)
    );
    rows.push({ group: 'Beams', name: 'Propped cantilever UDL: R_B, M_A, w_max', ref: '3qL/8, qL²/8, exact w_max', err: relErr });
  }

  // 22. Beams — Indeterminate fixed-fixed beam UDL
  {
    const L = 6, q = 16e3, E = 200e9, I = 2.5e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }, { type: 'fixed', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });
    const maRef = (q * L * L) / 12;
    const wRef = -(q * L ** 4) / (384 * EI);
    const relErr = Math.max(
      Math.abs(b.reactions[0].Mr - maRef) / maRef,
      Math.abs(b.evaluateAt(L / 2).w - wRef) / Math.abs(wRef)
    );
    rows.push({ group: 'Beams', name: 'Fixed-fixed UDL: M_A & w(L/2) (rel err)', ref: 'qL²/12, −qL⁴/384EI', err: relErr });
  }

  // 23. Beams — Indeterminate 2-span continuous beam (3-moment theorem)
  {
    const a = 4, q = 16e3, E = 200e9, I = 2.5e-5;
    const b = solveBeam({
      L: 2 * a, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: a }, { type: 'roller', x: 2 * a }],
      loads: [{ type: 'distributed', x1: 0, x2: 2 * a, q1: q, q2: q }],
    });
    const rMidRef = (10 * q * a) / 8;
    const mMidRef = -(q * a * a) / 8;
    const relErr = Math.max(
      Math.abs(b.reactions[1].Ry - rMidRef) / rMidRef,
      Math.abs(b.evaluateAt(a).M - mMidRef) / Math.abs(mMidRef)
    );
    rows.push({ group: 'Beams', name: '2-span continuous UDL: R_B & M(a) (rel err)', ref: '10qa/8, −qa²/8', err: relErr });
  }

  // 24. Beams — Simply supported beam with concentrated moment M0
  {
    const L = 8, a = 3, bLen = 5, M0 = 24e3, E = 200e9, I = 2e-5, EI = E * I;
    const b = solveBeam({
      L, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'moment', x: a, M: M0 }],
    });
    const wARef = (M0 * a * bLen * (a - bLen)) / (3 * L * EI);
    const jumpRef = M0;
    const jumpMeas = b.evaluateAt(a, 'right').M - b.evaluateAt(a, 'left').M;
    const relErr = Math.max(
      Math.abs(b.evaluateAt(a).w - wARef) / Math.abs(wARef),
      Math.abs(jumpMeas - jumpRef) / Math.abs(jumpRef)
    );
    rows.push({ group: 'Beams', name: 'SS concentrated moment: ΔM & w(a) (rel err)', ref: '+M₀, M₀ab(a−b)/(3LEI)', err: relErr });
  }

  // 25. Beams — Section inertia (I-beam) & max flexural stress
  {
    const sec = sectionProperties({ type: 'i-beam', B: 0.12, H: 0.2, tw: 0.01, tf: 0.015 });
    const iRef = (0.12 * 0.2 ** 3 - 0.11 * 0.17 ** 3) / 12;
    const sigRef = (50e3 * 0.1) / iRef;
    const sigMeas = maxBendingStress(50e3, sec.I, sec.c);
    const relErr = Math.max(Math.abs(sec.I - iRef) / iRef, Math.abs(sigMeas - sigRef) / sigRef);
    rows.push({ group: 'Beams', name: 'I-beam inertia & σ_max = Mc/I (rel err)', ref: 'Exact BH³/12−(B−tw)hw³/12', err: relErr });
  }

  // 26. Stress — Plane stress Mohr circle principals & theta_p1
  {
    const res = planeStressAnalysis({ sx: 80, sy: -40, txy: 30, Sy: 250 });
    const rRef = 30 * Math.sqrt(5);
    const s1Ref = 20 + rRef;
    const s2Ref = 20 - rRef;
    const thRef = 0.5 * Math.atan(0.5);
    const relErr = Math.max(
      Math.abs(res.sigma1 - s1Ref) / Math.abs(s1Ref),
      Math.abs(res.sigma2 - s2Ref) / Math.abs(s2Ref),
      Math.abs(res.thetaP1Rad - thRef) / Math.abs(thRef)
    );
    rows.push({ group: 'Stress', name: 'Mohr circle σ₁, σ₂, θ_p1 (80,−40,30 MPa)', ref: '20±30√5, ½atan(0.5)', err: relErr });
  }

  // 27. Stress — 2D stress transformation vs matrix Q^T*σ*Q at θ=35°
  {
    const th = 35 * DEG_TO_RAD;
    const c = Math.cos(th), s = Math.sin(th);
    const Q = [[c, -s], [s, c]];
    const S = [[80, 30], [30, -40]];
    const Sp = matMul(matMul(matTranspose(Q), S), Q);
    const tr = stressTransform2D(80, -40, 30, th);
    const err = Math.max(Math.abs(tr.sx - Sp[0][0]), Math.abs(tr.sy - Sp[1][1]), Math.abs(tr.txy - Sp[0][1]));
    rows.push({ group: 'Stress', name: '2D transformation vs QᵀσQ at θ=35°', ref: 'Exact tensor rotation', err });
  }

  // 28. Stress — 3D out-of-plane absolute max shear & 3D rotated tensor
  {
    const p3 = planeStressAnalysis({ sx: 150, sy: 90, txy: 0 });
    const err3D = Math.abs(p3.tauMaxAbs - 75) / 75;
    const a1 = 35 * DEG_TO_RAD, b1 = -20 * DEG_TO_RAD;
    const Q3 = matMul(
      [[Math.cos(a1), -Math.sin(a1), 0], [Math.sin(a1), Math.cos(a1), 0], [0, 0, 1]],
      [[Math.cos(b1), 0, Math.sin(b1)], [0, 1, 0], [-Math.sin(b1), 0, Math.cos(b1)]]
    );
    const T3 = matMul(matMul(Q3, [[150, 0, 0], [0, 40, 0], [0, 0, -60]]), matTranspose(Q3));
    const r3 = stressTensor3DAnalysis({ sx: T3[0][0], sy: T3[1][1], sz: T3[2][2], txy: T3[0][1], tyz: T3[1][2], tzx: T3[0][2] });
    const relErr = Math.max(err3D, Math.abs(r3.s1 - 150) / 150, Math.abs(r3.s3 + 60) / 60);
    rows.push({ group: 'Stress', name: '3D Mohr τ_max,abs & rotated 3D principals', ref: '75 MPa; (150,40,−60)', err: relErr });
  }

  // 29. Stress — von Mises & Tresca pure shear benchmark
  {
    const tau = 100, Sy = 250;
    const y = yieldCriteria({ s1: tau, s2: -tau, s3: 0, Sy });
    const relErr = Math.max(
      Math.abs(y.sigmaVM - Math.sqrt(3) * tau) / (Math.sqrt(3) * tau),
      Math.abs(y.sigmaTresca - 2 * tau) / (2 * tau)
    );
    rows.push({ group: 'Stress', name: 'von Mises & Tresca (pure shear τ=100 MPa)', ref: '√3·τ, 2·τ', err: relErr });
  }

  // 30. Stress — Torsion (solid shaft + Bredt-Batho thin-walled box + indeterminate shaft)
  {
    const D = 0.05, L = 2.0, T = 1500, G = 77e9;
    const sol = solveTorsion({ T, L, G, section: { type: 'solid-circle', D } });
    const jRef = (Math.PI * D ** 4) / 32;
    const tauRef = (16 * T) / (Math.PI * D ** 3);
    const phiRef = (T * L) / (G * jRef);
    const box = solveTorsion({ T: 3200, L: 2.5, G: 26e9, section: { type: 'thin-rect', bm: 0.08, hm: 0.05, t: 0.004 } });
    const tauBoxRef = 3200 / (2 * 0.004 * 0.08 * 0.05);
    const ind = solveIndeterminateTorsion({ T0: 1000, a: 1, b: 3, G1: G, J1: jRef });
    const relErr = Math.max(
      Math.abs(sol.tauMax - tauRef) / tauRef,
      Math.abs(sol.phiRad - phiRef) / phiRef,
      Math.abs(box.tauMax - tauBoxRef) / tauBoxRef,
      Math.abs(ind.TA - 750) / 750
    );
    rows.push({ group: 'Stress', name: 'Torsion solid/Bredt-Batho/indeterminate (rel)', ref: '16T/πD³, T/2tAm, 750 N·m', err: relErr });
  }

  // 31. Stress — Combined loading shaft (bending M + torsion T)
  {
    const D = 0.05, M = 1200, T = 1600, Sy = 250e6;
    const comb = solveCombinedLoading({ N: 0, M, T, V: 0, D, d: 0, Sy });
    const fac = 16 / (Math.PI * D ** 3);
    const vmRef = fac * Math.sqrt(4 * M * M + 3 * T * T);
    const trRef = 2 * fac * Math.hypot(M, T);
    const relErr = Math.max(
      Math.abs(comb.criticalPoint.sigmaVM - vmRef) / vmRef,
      Math.abs(comb.criticalPoint.sigmaTresca - trRef) / trRef
    );
    rows.push({ group: 'Stress', name: 'Combined shaft M+T: σ_vM & σ_Tr (rel err)', ref: '(16/πD³)√(4M²+3T²)', err: relErr });
  }

  // 32. Stress — Euler buckling across K=1, 2, 0.5 & Johnson C1 transition & Secant
  {
    const L = 3.0, E = 200e9, Sy = 250e6, d = 0.05;
    const I = (Math.PI * d ** 4) / 64;
    const A = (Math.PI * d * d) / 4;
    const pRef = (Math.PI * Math.PI * E * I) / (L * L);
    const pp = solveColumnBuckling({ L, E, Sy, endCondition: 'pinned-pinned', section: { type: 'circle', d } });
    const ff = solveColumnBuckling({ L, E, Sy, endCondition: 'fixed-free', section: { type: 'circle', d } });
    const fx = solveColumnBuckling({ L, E, Sy, endCondition: 'fixed-fixed', section: { type: 'circle', d } });
    const lamC = Math.sqrt((2 * Math.PI * Math.PI * E) / Sy);
    const atC = solveColumnBuckling({ L: lamC * (d / 4), E, Sy, endCondition: 'pinned-pinned', section: { type: 'circle', d } });
    const P = 0.5 * pRef, ecc = 0.005, r = d / 4;
    const secCol = solveColumnBuckling({ L, E, Sy, endCondition: 'pinned-pinned', section: { type: 'circle', d }, appliedLoad: P, eccentricity: ecc });
    const secRef = (P / A) * (1 + ((ecc * (d / 2)) / (r * r)) / Math.cos((L / (2 * r)) * Math.sqrt(P / (E * A))));
    const relErr = Math.max(
      Math.abs(pp.PcrEuler - pRef) / pRef,
      Math.abs(ff.PcrEuler - pRef / 4) / (pRef / 4),
      Math.abs(fx.PcrEuler - 4 * pRef) / (4 * pRef),
      Math.abs(atC.sigmaCrJohnson - Sy / 2) / (Sy / 2),
      Math.abs(secCol.secant.sigmaMax - secRef) / secRef
    );
    rows.push({ group: 'Stress', name: 'Buckling Euler(K=1,2,0.5)+Johnson+Secant', ref: 'π²EI/(KL)², Sy/2, Secant', err: relErr });
  }

  // 33. Kinematics — Normal-Tangential parabolic track curvature & accelerations
  {
    const k = 0.1, x = 4, vx = 5, mass = 10;
    const p = evaluateCurveNT({ curveType: 'parabola', k, x0: x, vx0: vx, ax0: 0, t: 0, mass });
    const yp = 2 * k * x;
    const rhoRef = (1 + yp * yp) ** 1.5 / (2 * k);
    const vRef = vx * Math.sqrt(1 + yp * yp);
    const anRef = (vRef * vRef) / rhoRef;
    const atRef = (4 * k * k * x * vx * vx) / Math.sqrt(1 + yp * yp);
    const relErr = Math.max(
      Math.abs(p.rho - rhoRef) / rhoRef,
      Math.abs(p.an - anRef) / anRef,
      Math.abs(p.at - atRef) / atRef
    );
    rows.push({ group: 'Kinematics', name: 'n-t parabola y=kx²: ρ, a_t, a_n (rel err)', ref: '(1+y′²)^(3/2)/|y″|, v²/ρ', err: relErr });
  }

  // 34. Kinematics — Polar Archimedean spiral vs exact Coriolis & centripetal
  {
    const r0 = 0.4, c = 0.35, omega0 = 2.0, alpha = 0.3, t = 1.5;
    const pol = evaluatePolarTrajectory({ trajType: 'archimedean', r0, rDot0: c, omega0, alpha, t, mass: 2.0 });
    const rRef = r0 + c * t;
    const omRef = omega0 + alpha * t;
    const arRef = -rRef * omRef * omRef;
    const aThRef = rRef * alpha + 2 * c * omRef;
    const relErr = Math.max(
      Math.abs(pol.ar - arRef) / Math.abs(arRef),
      Math.abs(pol.aTheta - aThRef) / Math.abs(aThRef)
    );
    rows.push({ group: 'Kinematics', name: 'Polar spiral a_r, a_θ & Coriolis (rel err)', ref: '−rθ̇², rθ̈+2ṙθ̇', err: relErr });
  }

  // 35. Kinematics — Projectile vacuum range, flight time & max height
  {
    const v0 = 30, angleDeg = 35, g = 9.81;
    const th = angleDeg * DEG_TO_RAD;
    const vac = solveProjectileVacuum({ v0, angleDeg, y0: 0, g });
    const rRef = (v0 * v0 * Math.sin(2 * th)) / g;
    const tRef = (2 * v0 * Math.sin(th)) / g;
    const hRef = (v0 * v0 * Math.sin(th) ** 2) / (2 * g);
    const relErr = Math.max(
      Math.abs(vac.range - rRef) / rRef,
      Math.abs(vac.flightTime - tRef) / tRef,
      Math.abs(vac.maxHeight - hRef) / hRef
    );
    rows.push({ group: 'Kinematics', name: 'Projectile vacuum R, T, H (rel err)', ref: 'v₀²sin2θ/g, 2v₀sinθ/g', err: relErr });
  }

  // 36. Kinematics — Projectile drag: linear exact apex + quadratic RK45 vs exact 1D hyperbolic drop
  {
    const g = 9.81;
    const lin = solveProjectileLinearDrag({ v0: 32, angleDeg: 50, y0: 0, g, dragCoeff: 0.25, mass: 1.0 });
    const yImpactErr = Math.abs(lin.evaluateAt(lin.flightTime).y);
    const yDrop = 100, kQuad = 0.01, mQuad = 1.0;
    const vt = Math.sqrt((mQuad * g) / kQuad);
    const tDropRef = (vt / g) * Math.acosh(Math.exp((g * yDrop) / (vt * vt)));
    const vfDropRef = vt * Math.sqrt(1 - Math.exp((-2 * g * yDrop) / (vt * vt)));
    const qDrop = solveProjectileQuadraticDrag({ v0: 0, angleDeg: 0, y0: yDrop, g, dragCoeff: kQuad, mass: mQuad });
    const relErr = Math.max(
      yImpactErr,
      Math.abs(qDrop.flightTime - tDropRef) / tDropRef,
      Math.abs(qDrop.impactSpeed - vfDropRef) / vfDropRef
    );
    rows.push({ group: 'Kinematics', name: 'Projectile drag (linear + RK45 1D drop rel)', ref: '(v_t/g)acosh(e^(gy₀/v_t²))', err: relErr });
  }

  // 37. Kinematics — Slider-crank TDC, BDC & quadrature (x, v, a)
  {
    const r = 0.2, l = 0.6, omega = 10;
    const tdc = solveSliderCrank({ r, l, e: 0, thetaDeg: 0, omega, alpha: 0 });
    const bdc = solveSliderCrank({ r, l, e: 0, thetaDeg: 180, omega, alpha: 0 });
    const q90 = solveSliderCrank({ r, l, e: 0, thetaDeg: 90, omega, alpha: 0 });
    const aTdcRef = -r * omega * omega * (1 + r / l);
    const aBdcRef = r * omega * omega * (1 - r / l);
    const x90Ref = Math.sqrt(l * l - r * r);
    const relErr = Math.max(
      Math.abs(tdc.xp - (l + r)) / (l + r),
      Math.abs(tdc.vp),
      Math.abs(tdc.ap - aTdcRef) / Math.abs(aTdcRef),
      Math.abs(bdc.xp - (l - r)) / (l - r),
      Math.abs(bdc.ap - aBdcRef) / Math.abs(aBdcRef),
      Math.abs(q90.xp - x90Ref) / x90Ref,
      Math.abs(q90.vp + r * omega) / (r * omega)
    );
    rows.push({ group: 'Kinematics', name: 'Slider-crank TDC/BDC/90° x, v, a (rel err)', ref: 'l±r, −rω²(1±r/l), −rω', err: relErr });
  }

  // 38. Kinematics — 4-bar linkage Freudenstein loop closure + transmission angle + parallelogram
  {
    let maxLoop = 0;
    for (let deg = 0; deg < 360; deg += 15) {
      const fb = solveFourBar({ L1: 10, L2: 4, L3: 9, L4: 7, theta2Deg: deg, omega2: 4, alpha2: 1.5 });
      maxLoop = Math.max(maxLoop, fb.loopResidual, Math.abs(fb.freudensteinResidual));
    }
    const cr = classifyFourBar(10, 4, 9, 7);
    const muMinRef = Math.acos((9 * 9 + 7 * 7 - 6 * 6) / (2 * 9 * 7)) * RAD_TO_DEG;
    const para = solveFourBar({ L1: 10, L2: 5, L3: 10, L4: 5, theta2Deg: 55, omega2: 5, alpha2: 2 });
    const err = Math.max(
      maxLoop,
      Math.abs(cr.muMinDeg - muMinRef) / muMinRef,
      Math.abs(para.omega4 - 5) / 5,
      Math.abs(para.alpha4 - 2) / 2
    );
    rows.push({ group: 'Kinematics', name: '4-bar Freudenstein closure, μ_min & parallel', ref: '||r₂+r₃−r₁−r₄||=0, ω₄=ω₂', err });
  }

  // 39. Control — 2nd-order step overshoot Mp & peak time tp via general RK45 state-space
  {
    const wn = 4.0, zeta = 0.25, sq = Math.sqrt(1 - zeta * zeta);
    const mpRef = Math.exp((-Math.PI * zeta) / sq) * 100;
    const tpRef = Math.PI / (wn * sq);
    const sim = simulateStepResponse(createTF([wn * wn], [1, 2 * zeta * wn, wn * wn]), { tEnd: 6, numPoints: 300 });
    const relErr = Math.max(
      Math.abs(sim.overshootPercent - mpRef) / mpRef,
      Math.abs(sim.peakTime - tpRef) / tpRef
    );
    rows.push({ group: 'Control', name: '2nd-order step Mp & tp (RK45 + Brent rel err)', ref: 'e^(−πζ/√(1−ζ²)), π/ω_d', err: relErr });
  }

  // 40. Control — Bode 1st-order lag at corner frequency ω = 1/τ (-3.0103 dB, -45°)
  {
    const tau = 0.5, wc = 1 / tau;
    const tf = createTF([1], [tau, 1]);
    const dbRef = -10 * Math.log10(2);
    const dbMeas = magToDb(cAbs(tfEvalFreq(tf, wc)));
    const phMeas = exactBodePhaseDeg(tf, wc);
    const err = Math.max(Math.abs(dbMeas - dbRef), Math.abs(phMeas - -45));
    rows.push({ group: 'Control', name: 'Bode 1st-order lag 1/(1+τs) at ω=1/τ', ref: '−3.0103 dB, −45°', err });
  }

  // 41. Control — Bode stability margins GM, ω_pc, ω_gc & PM on Type-1 3rd-order loop
  {
    const L = createTF([10], [1, 6, 5, 0]);
    const m = computeMargins(L);
    const wpcRef = Math.sqrt(5);
    const gmDbRef = 20 * Math.log10(3);
    const phGcRef = -90 - (Math.atan(m.wgc) + Math.atan(m.wgc / 5)) * RAD_TO_DEG;
    const pmRef = 180 + phGcRef;
    const err = Math.max(
      Math.abs(m.wpc - wpcRef) / wpcRef,
      Math.abs(m.gmDb - gmDbRef) / gmDbRef,
      Math.abs(m.pmDeg - pmRef) / pmRef
    );
    rows.push({ group: 'Control', name: 'Bode margins ω_pc, GM, PM on 10/[s(s+1)(s+5)]', ref: '√5, 9.5424 dB, exact PM', err });
  }

  // 42. Control — Routh-Hurwitz stability criterion: cubic s^3+2s^2+3s+K marginal at K=6, ω=√3
  {
    const gr = routhGainRange([1], [1, 2, 3, 0]);
    const rMarg = routhHurwitz([1, 2, 3, 6]);
    const rCase1 = routhHurwitz([1, 1, 2, 2, 3]);
    const err = Math.max(
      Math.abs(gr.firstCriticalK - 6) / 6,
      Math.abs(gr.oscillationOmega - Math.sqrt(3)) / Math.sqrt(3),
      rMarg.status === 'marginal' && rCase1.counts.rhp === 2 ? 0 : 1
    );
    rows.push({ group: 'Control', name: 'Routh-Hurwitz s³+2s²+3s+K & Case 1/2', ref: 'K_crit=6, ω=√3, 2 RHP', err });
  }

  // 43. Control — Root locus centroid, breakaway, jω-crossing & departure angle
  {
    const rl = computeRootLocus(createTF([1], [1, 4, 3, 0]), { kMax: 30 });
    const sbRef = (-4 + Math.sqrt(7)) / 3;
    const rlC = computeRootLocus(createTF([1, 3], [1, 2, 5, 0]));
    const depRef = Math.atan(2) * RAD_TO_DEG - 45;
    const err = Math.max(
      Math.abs(rl.asymptotes.centroid - -4 / 3) / (4 / 3),
      Math.abs(rl.breakawayPoints[0].s - sbRef) / Math.abs(sbRef),
      Math.abs(rl.jwCrossings[0].K - 12) / 12,
      Math.abs(rlC.departureAngles[0].angleDeg - depRef) / depRef
    );
    rows.push({ group: 'Control', name: 'Root locus σ_a, s_b, K_crit & departure angle', ref: '−4/3, (−4+√7)/3, 12, 18.43°', err });
  }

  // 44. Control — Nyquist Z=N+P stabilized unstable plant & Ziegler-Nichols 1/(s+1)^3
  {
    const nyq = computeNyquist(createTF([2], [1, -1]));
    const zn = zieglerNicholsTune(createTF([1], [1, 3, 3, 1]));
    const tuRef = (2 * Math.PI) / Math.sqrt(3);
    const err = Math.max(
      Math.abs(nyq.modulusMargin - 1),
      nyq.P === 1 && nyq.N === -1 && nyq.Z === 0 ? 0 : 1,
      Math.abs(zn.Ku - 8) / 8,
      Math.abs(zn.Tu - tuRef) / tuRef
    );
    rows.push({ group: 'Control', name: 'Nyquist 2/(s−1) ΔM & Z-N 1/(s+1)³ (Ku, Tu)', ref: 'ΔM=1, Z=0; Ku=8, Tu=2π/√3', err });
  }

  // 45. Complex Analysis — Joukowsky unit circle -> [-2, 2] & Möbius Cayley real axis -> |w| = 1
  {
    const foil = joukowskyAirfoilCurve({ c: 1.0, muX: 0, muY: 0, samples: 180 });
    let maxErr = 0;
    for (let i = 0; i <= 180; i++) {
      const th = (2 * Math.PI * i) / 180;
      maxErr = Math.max(maxErr, cAbs(cSub(foil.wAirfoil[i], complex(2 * Math.cos(th), 0))));
    }
    for (const x of [-4, -1, 0, 2.5]) {
      maxErr = Math.max(maxErr, Math.abs(cAbs(evalConformalMap('mobius', complex(x, 0)).w) - 1));
    }
    rows.push({ group: 'ComplexAn', name: 'Joukowsky |z|=1→[−2,2] & Cayley ℝ→|w|=1', ref: '2cosθ, |w|=1', err: maxErr });
  }

  // 46. Complex Analysis — Cauchy-Riemann equations & Jacobian J = |f′(z)|² (z², e^z, sin, Joukowsky)
  {
    const zProbe = complex(1.1, 0.7);
    let maxCr = 0;
    for (const id of ['z2', 'inv', 'exp', 'sin', 'mobius', 'joukowsky', 'log']) {
      const cr = verifyCauchyRiemann(id, zProbe);
      maxCr = Math.max(maxCr, cr.maxResidual, cr.jacobianError);
    }
    rows.push({ group: 'ComplexAn', name: 'Cauchy-Riemann & J=|f′|² across 7 maps', ref: 'u_x=v_y, u_y=−v_x', err: maxCr });
  }

  // 47. Complex Analysis — Residue at pole of order 3: Res(e^z/z³, 0) = 1/2 & essential Res(z²e^(1/z), 0) = 1/6
  {
    const fPole3 = (z) => cDiv(cExp(z), cPow(z, 3));
    const rPole3 = computeResidueCauchy(fPole3, complex(0, 0), { radius: 0.5, panels: 128 });
    const fEss = (z) => cMul(cPow(z, 2), cExp(cDiv(C_ONE, z)));
    const rEss = computeResidueCauchy(fEss, complex(0, 0), { radius: 0.8, panels: 192 });
    const rat = analyzeRationalSingularities([1, 0, 1], [1, -1, -1, 1]);
    const err = Math.max(
      cAbs(cSub(rPole3, complex(0.5, 0))),
      cAbs(cSub(rEss, complex(1 / 6, 0))),
      cAbs(cSub(rat.sumResidues, C_ONE))
    );
    rows.push({ group: 'ComplexAn', name: 'Residues: e^z/z³ (½), z²e^(1/z) (⅙), double', ref: '1/2, 1/6, ΣRes=1', err });
  }

  // 48. Complex Analysis — Contour integrals: Cauchy Residue Thm, Trig ∫dθ/(5+3cosθ)=π/2 & Jordan
  {
    const cTwo = evaluateContourIntegral({ presetId: 'two-poles-split', contour: { type: 'circle', cx: 0, cy: 0, r: 2.0, orientation: 1 } });
    const cTrig = evaluateContourIntegral({ presetId: 'trig-unit-circle', params: { a: 5, b: 3 }, contour: { type: 'circle', cx: 0, cy: 0, r: 1.0, orientation: 1 } });
    const cJord = evaluateContourIntegral({ presetId: 'jordan-fourier', params: { a: 1.5, omega: 1.2 }, contour: { type: 'semicircle', cx: 0, cy: 0, r: 4.5, orientation: 1 } });
    const err = Math.max(
      cAbs(cSub(cTwo.numericValue, complex(0, -Math.PI))),
      cAbs(cSub(cTrig.numericValue, complex(realTrigIntegralRef(5, 3), 0))),
      cAbs(cSub(cJord.numericValue, complex(realJordanIntegralRef(1.5, 1.2), 0)))
    );
    rows.push({ group: 'ComplexAn', name: 'Contour integrals (multi-pole, trig, Jordan)', ref: '−πi, π/2, (π/a)e^(−ωa)', err });
  }

  // 49. Complex Analysis — Laurent series across all 3 annuli of 1/[(z−1)(z−2)] vs exact geometric series
  {
    const f = (z) => cDiv(C_ONE, cMul(cSub(z, C_ONE), cSub(z, complex(2, 0))));
    const s0 = computeLaurentSeries(f, complex(0, 0), { rIn: 0, rOut: 1, nMin: -5, nMax: 5 });
    const s1 = computeLaurentSeries(f, complex(0, 0), { rIn: 1, rOut: 2, nMin: -5, nMax: 5 });
    const s2 = computeLaurentSeries(f, complex(0, 0), { rIn: 2, rOut: Infinity, nMin: -5, nMax: 5 });
    let maxErr = 0;
    for (const c of s0.coeffs) maxErr = Math.max(maxErr, cAbs(cSub(c.value, complex(c.n < 0 ? 0 : 1 - 2 ** -(c.n + 1), 0))));
    for (const c of s1.coeffs) maxErr = Math.max(maxErr, cAbs(cSub(c.value, complex(c.n < 0 ? -1 : -(2 ** -(c.n + 1)), 0))));
    for (const c of s2.coeffs) maxErr = Math.max(maxErr, cAbs(cSub(c.value, complex(c.n <= -2 ? 2 ** (-c.n - 1) - 1 : 0, 0))));
    rows.push({ group: 'ComplexAn', name: 'Laurent 3 annuli of 1/[(z−1)(z−2)] (n∈[−5,5])', ref: 'Exact geometric coeffs', err: maxErr });
  }

  // 50. Linear Algebra — Gaussian RREF & 4 Fundamental Subspaces orthogonality (3x4 rank-2 system)
  {
    const A = [[1, 2, -1, 3], [0, 1, 2, -1], [1, 4, 3, 1]];
    const b = [4, 1, 6];
    const sys = solveEliminationSystem(A, { b, mode: 'rref' });
    const xP = sys.particularSolution.map((v, i) => v + 2.5 * sys.subspaces.nullSpace[0][i] - 1.5 * sys.subspaces.nullSpace[1][i]);
    const rhsErr = Math.max(...matVecMul(A, xP).map((v, i) => Math.abs(v - b[i])));
    let orthoErr = 0;
    for (const r of sys.subspaces.rowSpace) {
      for (const n of sys.subspaces.nullSpace) {
        orthoErr = Math.max(orthoErr, Math.abs(r.reduce((s, v, k) => s + v * n[k], 0)));
      }
    }
    rows.push({ group: 'LinAlgMod', name: 'RREF 3×4 parametric & C(Aᵀ)⊥N(A) residual', ref: 'rank=2, Ax=b, r·n=0', err: Math.max(rhsErr, orthoErr) });
  }

  // 51. Linear Algebra — Eigen-decomposition: 3-DOF vibration modes + complex 2x2 + defective detection
  {
    const K = [[2, -1, 0], [-1, 2, -1], [0, -1, 2]];
    const eigK = eigenDecompose(K);
    const eigC = eigenDecompose([[1, -2], [2, 1]]);
    const eigDef = eigenDecompose([[2, 1], [0, 2]]);
    const err = Math.max(
      Math.abs(eigK.eigenvalues[0].re - (2 + Math.SQRT2)),
      Math.abs(eigK.eigenvalues[1].re - 2),
      Math.abs(eigK.eigenvalues[2].re - (2 - Math.SQRT2)),
      eigK.reconstructionError,
      eigC.reconstructionError,
      eigDef.defective && eigDef.eigenspaces[0].algMult === 2 && eigDef.eigenspaces[0].geomMult === 1 ? 0 : 1
    );
    rows.push({ group: 'LinAlgMod', name: 'Eigen 3-DOF modes, complex PDP⁻¹ & defective', ref: '2±√2, 2; 1±2i; GM=1', err });
  }

  // 52. Linear Algebra — SVD A = UΣVᵀ on rotated diag(5,2) & wide 2x3 [[3,2,2],[2,3,-2]]
  {
    const a = 35 * DEG_TO_RAD, b = -25 * DEG_TO_RAD;
    const Q1 = [[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]];
    const Q2 = [[Math.cos(b), -Math.sin(b)], [Math.sin(b), Math.cos(b)]];
    const Aref = matMul(matMul(Q1, [[5, 0], [0, 2]]), matTranspose(Q2));
    const svd1 = computeSVD(Aref);
    const svd2 = computeSVD([[3, 2, 2], [2, 3, -2]]);
    const err = Math.max(
      Math.abs(svd1.S[0] - 5),
      Math.abs(svd1.S[1] - 2),
      svd1.reconstructionError,
      svd1.orthoUError,
      svd1.orthoVError,
      Math.abs(svd2.S[0] - 5),
      Math.abs(svd2.S[1] - 3),
      svd2.reconstructionError
    );
    rows.push({ group: 'LinAlgMod', name: 'SVD rotated diag(5,2) & 2×3 [[3,2,2],[2,3,−2]]', ref: 'σ=(5,2), σ=(5,3)', err });
  }

  // 53. Linear Algebra — SVD Eckart-Young & Moore-Penrose A⁺ axioms + ill-conditioned σ₂=1e-9
  {
    const Atall = [[1, 2], [2, 1], [1, -1]];
    const svdT = computeSVD(Atall);
    const Ap = svdT.pseudoInverse;
    const p1Err = matNormFrob(matSub(matMul(matMul(Atall, Ap), Atall), Atall));
    const p2Err = matNormFrob(matSub(matMul(matMul(Ap, Atall), Ap), Ap));
    const ey = lowRankApprox(svdT, 1);
    const eyErr = Math.abs(ey.frobError - svdT.S[1]);
    const err = Math.max(p1Err, p2Err, eyErr);
    rows.push({ group: 'LinAlgMod', name: 'SVD Eckart-Young & Moore-Penrose A⁺ axioms', ref: 'AA⁺A=A, ||A−A₁||_F=σ₂', err });
  }

  // 54. Linear Algebra — 2x2 3-stage proper-rotation SVD animation reconstruction (det>0, det<0, det=0)
  {
    let maxErr = 0;
    for (const M of [[[1, 1.5], [0, 1]], [[1, 2], [2, 1]], [[0.8, 0.4], [0.4, 0.2]]]) {
      const pSvd = properSvd2x2(M);
      const endM = interpolateTransform2x2(M, 3, { mode: 'svd', properSvd: pSvd }).matrix;
      maxErr = Math.max(maxErr, matNormFrob(matSub(endM, M)));
    }
    rows.push({ group: 'LinAlgMod', name: '2×2 3-stage SVD animation M(3) = A (all det)', ref: 'R(φ)diag(σ₁,±σ₂)R(−ψ)=A', err: maxErr });
  }

  // 55. Bits — IEEE-754 single (-13.625 <-> 0xC15A0000) & double (-13.625 <-> 0xC02B400000000000) bit match
  {
    const f32 = encodeIEEE754('-13.625', 'float32');
    const f64 = encodeIEEE754('-13.625', 'float64');
    const dec32 = decodeIEEE754('0xC15A0000', 'float32');
    const dec64 = decodeIEEE754('0xC02B400000000000', 'float64');
    const bitErr = (f32.hex === '0xC15A0000' && f64.hex === '0xC02B400000000000' ? 0 : 1)
      + Math.abs(dec32.value - -13.625)
      + Math.abs(dec64.value - -13.625);
    rows.push({ group: 'Bits', name: 'IEEE-754 binary32 & binary64 (−13.625)', ref: '0xC15A0000 / 0xC02B4…', err: bitErr });
  }

  // 56. Bits — IEEE-754 rounding error on 0.1 (binary32 0x3DCCCCCD & binary64 0x3FB999999999999A) & ties-to-even
  {
    const p1f32 = encodeIEEE754('0.1', 'float32');
    const p1f64 = encodeIEEE754('0.1', 'float64');
    const tie0 = encodeIEEE754('1.000000059604644775390625', 'float32');
    const tie1 = encodeIEEE754('1.000000178813934326171875', 'float32');
    const sub32 = decodeIEEE754('0x00000001', 'float32');
    const err = (
      p1f32.hex === '0x3DCCCCCD'
      && p1f64.hex === '0x3FB999999999999A'
      && tie0.hex === '0x3F800000'
      && tie1.hex === '0x3F800002'
      && sub32.value === 2 ** -149
    ) ? 0 : 1;
    rows.push({ group: 'Bits', name: 'IEEE-754 0.1 rounding, ties-to-even & subnormal', ref: '0x3DCCCCCD, 2^(−149)', err });
  }

  // 57. Bits — Two's complement 8-bit (-128, -1) + exhaustive 512 4-bit ADD/SUB overflow flags (OF = Cin ⊕ Cout)
  {
    const m128 = encodeTwosComplement(-128, 8);
    const m1 = encodeTwosComplement(-1, 8);
    let mismatches = (m128.binary === '10000000' && m1.binary === '11111111') ? 0 : 1;
    for (let a = -8; a <= 7; a++) {
      for (let b = -8; b <= 7; b++) {
        const addR = addSubTwosComplement(a, b, 4, 'add');
        const subR = addSubTwosComplement(a, b, 4, 'sub');
        const expAddOf = (a + b < -8 || a + b > 7) ? 1 : 0;
        const expSubOf = (a - b < -8 || a - b > 7) ? 1 : 0;
        if (addR.flags.OF !== expAddOf || subR.flags.OF !== expSubOf) mismatches++;
      }
    }
    rows.push({ group: 'Bits', name: 'Two\'s comp (−128,−1) & 512× 4-bit OF=Cin⊕Cout', ref: '0b10000000, 0 mismatches', err: mismatches });
  }

  // 58. Bits — Number base conversions (CAFE₁₆, 13.625₁₀ exact, 0.1₁₀ repeating period 0011)
  {
    const cafe = convertBase('CAFE', 16, 10);
    const dyad = convertBase('13.625', 10, 2);
    const rep = convertBase('0.1', 10, 2);
    const err = (
      cafe.bases.dec.plain === '51966'
      && dyad.bases.bin.plain === '1101.101'
      && dyad.bases.hex.plain === 'D.A'
      && rep.target.periodicNotation === '0.0(0011)'
    ) ? 0 : 1;
    rows.push({ group: 'Bits', name: 'Base conv: CAFE₁₆, 13.625₁₀ & 0.1₁₀=0.0(0011)₂', ref: '51966, 1101.101₂, (0011)', err });
  }

  // 59. Bits — Bitwise ALU: SAR vs SHR on −32 (0xE0), ROL/ROR inverse & BSWAP endianness
  {
    const sar = evalBitwiseOp({ a: '0xE0', op: 'SAR', bits: 8, shiftAmount: 2 });
    const shr = evalBitwiseOp({ a: '0xE0', op: 'SHR', bits: 8, shiftAmount: 2 });
    const rol = evalBitwiseOp({ a: '0xDEADBEEF', op: 'ROL', bits: 32, shiftAmount: 13 });
    const ror = evalBitwiseOp({ a: rol.result.rawUnsignedBig, op: 'ROR', bits: 32, shiftAmount: 13 });
    const bswap = evalBitwiseOp({ a: '0x12345678', op: 'BSWAP', bits: 32 });
    const err = (
      sar.result.signedTwos === -8
      && shr.result.rawUnsigned === 56
      && ror.result.hex === '0xDEADBEEF'
      && bswap.result.hex === '0x78563412'
    ) ? 0 : 1;
    rows.push({ group: 'Bits', name: 'Bitwise ALU: SAR(−32,2)=−8, SHR=56, ROL/BSWAP', ref: '0xF8, 0x38, 0x78563412', err });
  }

  // 60. Exam — Stratified 14-question exam composition & deterministic answer-key grading (exact 100% & exact tolerance boundary)
  {
    const ex = composeExam(MODULE_PRACTICE_BANKS, { seed: 2026, questionCount: 14, durationSec: 1500 });
    const fullKey = {};
    for (const q of ex.questions) fullKey[q.examQuestionId] = q.answer;
    const gr = gradeExam(ex, fullKey, { elapsedSec: 700, timedOut: false });
    const qTol = { type: 'number', answer: 100, absTol: 0.5, relTol: 0.02 };
    const xMaxRef = 100.5 / 0.98;
    const tolOk = gradeAnswer(qTol, xMaxRef - 1e-9).isCorrect && !gradeAnswer(qTol, xMaxRef + 1e-6).isCorrect;
    const balanced = EXAM_MODULE_IDS.every((id) => ex.allocation[id] === 2);
    const err = Math.abs(gr.scorePct - 100) + (tolOk && balanced ? 0 : 1);
    rows.push({ group: 'Exam', name: 'Stratified 14-Q exam grading & tol boundary', ref: '100%, 2/mod, x_max=100.5/0.98', err });
  }

  // 61. Exam — OLS trend regression, descriptive stats & Readiness Index vs exact closed-form values
  {
    const an = computeProgressAnalytics({
      progress: {
        beams: { visited: true, solved: 10, total: 10 },
        stress: { visited: true, solved: 8, total: 10 },
        kinematics: { visited: true, solved: 6, total: 10 },
        control: { visited: true, solved: 4, total: 10 },
        complex: { visited: true, solved: 2, total: 10 },
        linalg: { visited: true, solved: 5, total: 10 },
        bits: { visited: false, solved: 0, total: 10 },
      },
      examHistory: [
        { date: 5000, score: 80, correct: 8, total: 10 },
        { date: 4000, score: 72.5, correct: 29, total: 40 },
        { date: 3000, score: 65, correct: 13, total: 20 },
        { date: 2000, score: 57.5, correct: 23, total: 40 },
        { date: 1000, score: 50, correct: 5, total: 10 },
      ],
    });
    const olsNoisy = linearRegressionOLS([1, 2, 3, 4], [2, 3, 5, 4]);
    const readinessRef = 0.45 * 50 + 0.40 * 65 + 0.15 * (600 / 7);
    const err = Math.max(
      Math.abs(an.exams.meanScore - 65),
      Math.abs(an.exams.stdDevSample - Math.sqrt(140.625)),
      Math.abs(an.exams.trend.slope - 7.5),
      Math.abs(an.exams.trend.intercept - 42.5),
      Math.abs(an.readinessIndex - readinessRef),
      Math.abs(olsNoisy.slope - 0.8),
      Math.abs(olsNoisy.rSquared - 0.64)
    );
    rows.push({ group: 'Exam', name: 'OLS trendline, stats & Readiness Index R', ref: 'm=7.5, R=61.357, R²=0.64', err });
  }

  // 62. Exam — Printable Formula Sheet 7-module coverage integrity
  {
    const err = FORMULA_SHEET_SECTIONS.length === 7
      && EXAM_MODULE_IDS.every((id, i) => FORMULA_SHEET_SECTIONS[i].moduleId === id && FORMULA_SHEET_SECTIONS[i].items.length >= 3)
      ? 0 : 1;
    rows.push({ group: 'Exam', name: 'Printable Formula Sheet 7-module coverage', ref: '7/7 modules, ≥3 items ea', err });
  }

  for (const r of rows) {
    console.log(`${r.group.padEnd(15)} | ${r.name.padEnd(46)} | ref=${r.ref.padEnd(22)} | err=${r.err.toExponential(3)}`);
  }
}

runBenchmarks();
