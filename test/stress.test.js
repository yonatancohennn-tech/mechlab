import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  stressTransform2D,
  planeStressAnalysis,
  stressTensor3DAnalysis,
  vonMisesStress,
  vonMisesFromComponents,
  trescaStress,
  yieldCriteria,
  yieldEnvelopePoints,
  torsionSectionProperties,
  torqueFromPower,
  solveTorsion,
  solveIndeterminateTorsion,
  solveCombinedLoading,
  columnSectionProperties,
  solveColumnBuckling,
  bucklingCurveSamples,
  bucklingModeShape,
  MOHR_PRESETS,
  TORSION_PRESETS,
  COMBINED_PRESETS,
  BUCKLING_PRESETS,
  buildMohrSteps,
  buildTorsionSteps,
  buildCombinedSteps,
  buildBucklingSteps,
} from '../src/core/stress.js';
import { matMul, matTranspose } from '../src/core/linalg.js';
import { approxEqual, DEG_TO_RAD } from '../src/core/math.js';
import { generateStressProblems } from '../src/modules/stress/practice.js';

describe('src/core/stress — independent analytic verification (Mohr, Yield, Torsion, Combined, Buckling)', () => {
  it('matches plane stress Mohr circle reference case & independent 2x2 matrix tensor rotation', () => {
    // Reference case listed in docs/VALIDATION.md: sx=80, sy=-40, txy=30 MPa
    const sx = 80;
    const sy = -40;
    const txy = 30;
    const res = planeStressAnalysis({ sx, sy, txy, Sy: 250 });

    const avgExact = 20;
    const rExact = 30 * Math.sqrt(5); // sqrt(60^2 + 30^2) = sqrt(4500)
    const s1Exact = avgExact + rExact;
    const s2Exact = avgExact - rExact;
    const thetaP1ExactRad = 0.5 * Math.atan(0.5);

    assert.ok(approxEqual(res.sigmaAvg, avgExact, 1e-13, 1e-13));
    assert.ok(approxEqual(res.radius, rExact, 1e-13, 1e-13));
    assert.ok(approxEqual(res.sigma1, s1Exact, 1e-13, 1e-13));
    assert.ok(approxEqual(res.sigma2, s2Exact, 1e-13, 1e-13));
    assert.ok(approxEqual(res.thetaP1Rad, thetaP1ExactRad, 1e-14, 1e-14));
    assert.ok(approxEqual(res.tauMaxAbs, rExact, 1e-13, 1e-13));
    assert.equal(res.is3DShearGoverning, false);

    // Independent check via Q^T * sigma * Q for arbitrary angles (plus invariants)
    const S = [
      [sx, txy],
      [txy, sy],
    ];
    for (const deg of [-73, -22, 17, 35, 64]) {
      const th = deg * DEG_TO_RAD;
      const c = Math.cos(th);
      const s = Math.sin(th);
      // Columns of Q are rotated basis vectors e_x' = [cos, sin]^T, e_y' = [-sin, cos]^T
      const Q = [
        [c, -s],
        [s, c],
      ];
      const Sp = matMul(matMul(matTranspose(Q), S), Q);
      const tr = stressTransform2D(sx, sy, txy, th);
      assert.ok(approxEqual(tr.sx, Sp[0][0], 1e-12, 1e-12));
      assert.ok(approxEqual(tr.sy, Sp[1][1], 1e-12, 1e-12));
      assert.ok(approxEqual(tr.txy, Sp[0][1], 1e-12, 1e-12));
      // Trace & determinant invariants
      assert.ok(approxEqual(tr.sx + tr.sy, sx + sy, 1e-12, 1e-12));
      assert.ok(approxEqual(tr.sx * tr.sy - tr.txy * tr.txy, sx * sy - txy * txy, 1e-11, 1e-12));
    }

    // Rotating to thetaP1 must diagonalize to (sigma1, sigma2, 0), even when sx < sy!
    for (const tc of [
      { sx: 80, sy: -40, txy: 30 },
      { sx: -50, sy: 90, txy: -40 },
      { sx: 0, sy: 0, txy: -75 },
    ]) {
      const a = planeStressAnalysis(tc);
      const atP1 = stressTransform2D(tc.sx, tc.sy, tc.txy, a.thetaP1Rad);
      assert.ok(approxEqual(atP1.sx, a.sigma1, 1e-11, 1e-12));
      assert.ok(approxEqual(atP1.sy, a.sigma2, 1e-11, 1e-12));
      assert.ok(Math.abs(atP1.txy) < 1e-11);

      const atS1 = stressTransform2D(tc.sx, tc.sy, tc.txy, a.thetaS1Rad);
      assert.ok(approxEqual(atS1.sx, a.sigmaAvg, 1e-11, 1e-12));
      assert.ok(approxEqual(atS1.sy, a.sigmaAvg, 1e-11, 1e-12));
      assert.ok(approxEqual(atS1.txy, a.radius, 1e-11, 1e-12));
    }
  });

  it('catches 3D out-of-plane absolute max shear and recovers exact 3D Cauchy tensor principals', () => {
    // Same-sign biaxial tension: sigma1 = 150, sigma2 = 90, sigma3 = 0 => R=30, tau_max_abs = 75
    const pos = planeStressAnalysis({ sx: 150, sy: 90, txy: 0, Sy: 250 });
    assert.ok(approxEqual(pos.tauMaxInPlane, 30, 1e-13));
    assert.ok(approxEqual(pos.tauMaxAbs, 75, 1e-13));
    assert.equal(pos.is3DShearGoverning, true);

    // Same-sign biaxial compression: sigma1 = -40, sigma2 = -120, sigma3 = 0 => tau_max_abs = 60 > R=40
    const neg = planeStressAnalysis({ sx: -120, sy: -40, txy: 0, Sy: 250 });
    assert.ok(approxEqual(neg.tauMaxInPlane, 40, 1e-13));
    assert.ok(approxEqual(neg.tauMaxAbs, 60, 1e-13));
    assert.equal(neg.is3DShearGoverning, true);

    // Full 3D rotated Cauchy stress tensor Q * diag(150, 40, -60) * Q^T
    const a = 35 * DEG_TO_RAD;
    const b = -20 * DEG_TO_RAD;
    const c = 50 * DEG_TO_RAD;
    const Rz = [
      [Math.cos(a), -Math.sin(a), 0],
      [Math.sin(a), Math.cos(a), 0],
      [0, 0, 1],
    ];
    const Ry = [
      [Math.cos(b), 0, Math.sin(b)],
      [0, 1, 0],
      [-Math.sin(b), 0, Math.cos(b)],
    ];
    const Rx = [
      [1, 0, 0],
      [0, Math.cos(c), -Math.sin(c)],
      [0, Math.sin(c), Math.cos(c)],
    ];
    const Q = matMul(matMul(Rz, Ry), Rx);
    const D = [
      [150, 0, 0],
      [0, 40, 0],
      [0, 0, -60],
    ];
    const T = matMul(matMul(Q, D), matTranspose(Q));
    const res3D = stressTensor3DAnalysis({
      sx: T[0][0],
      sy: T[1][1],
      sz: T[2][2],
      txy: T[0][1],
      tyz: T[1][2],
      tzx: T[0][2],
      Sy: 300,
    });
    assert.ok(approxEqual(res3D.s1, 150, 1e-10, 1e-12));
    assert.ok(approxEqual(res3D.s2, 40, 1e-10, 1e-12));
    assert.ok(approxEqual(res3D.s3, -60, 1e-10, 1e-12));
    assert.ok(approxEqual(res3D.I1, 130, 1e-10, 1e-12));
    assert.ok(approxEqual(res3D.I2, -5400, 1e-9, 1e-12));
    assert.ok(approxEqual(res3D.I3, -360000, 1e-7, 1e-12));
    assert.ok(approxEqual(res3D.tauMaxAbs, 105, 1e-10, 1e-12));
    const vmExact = Math.sqrt(0.5 * ((150 - 40) ** 2 + (40 + 60) ** 2 + (-60 - 150) ** 2));
    assert.ok(approxEqual(res3D.yield.sigmaVM, vmExact, 1e-10, 1e-12));
    assert.ok(
      approxEqual(
        vonMisesFromComponents({
          sx: T[0][0],
          sy: T[1][1],
          sz: T[2][2],
          txy: T[0][1],
          tyz: T[1][2],
          tzx: T[0][2],
        }),
        vmExact,
        1e-10,
        1e-12
      )
    );
  });

  it('matches von Mises and Tresca analytic identities and exact yield envelopes', () => {
    // Pure shear tau = 100 MPa, Sy = 250 MPa
    const tau = 100;
    const Sy = 250;
    const pure = yieldCriteria({ s1: tau, s2: -tau, s3: 0, Sy });
    assert.ok(approxEqual(pure.sigmaVM, Math.sqrt(3) * tau, 1e-13, 1e-13));
    assert.ok(approxEqual(pure.sigmaTresca, 2 * tau, 1e-13, 1e-13));
    assert.ok(approxEqual(pure.sfVM, Sy / (Math.sqrt(3) * tau), 1e-13, 1e-13));
    assert.ok(approxEqual(pure.sfTresca, Sy / (2 * tau), 1e-13, 1e-13));
    assert.ok(approxEqual(pure.ratioTrescaToVM, 2 / Math.sqrt(3), 1e-13, 1e-13));

    // Uniaxial & equal biaxial tension: both criteria equal sigma
    assert.ok(approxEqual(vonMisesStress(150, 0, 0), 150, 1e-13));
    assert.ok(approxEqual(trescaStress(150, 0, 0), 150, 1e-13));
    assert.ok(approxEqual(vonMisesStress(150, 150, 0), 150, 1e-13));
    assert.ok(approxEqual(trescaStress(150, 150, 0), 150, 1e-13));

    // Hydrostatic pressure: zero deviatoric stress => zero equivalent stress, infinite SF
    const hydro = yieldCriteria({ s1: 200, s2: 200, s3: 200, Sy: 250 });
    assert.equal(hydro.sigmaVM, 0);
    assert.equal(hydro.sigmaTresca, 0);
    assert.equal(hydro.sfVM, Infinity);
    assert.equal(hydro.sfTresca, Infinity);

    // Every sampled point on yield envelopes satisfies exact boundary equation
    const env = yieldEnvelopePoints(Sy, 64);
    for (let i = 0; i < env.vonMises.x.length; i++) {
      const s1 = env.vonMises.x[i];
      const s2 = env.vonMises.y[i];
      assert.ok(approxEqual(vonMisesStress(s1, s2, 0), Sy, 1e-11, 1e-12));
    }
    for (let i = 0; i < env.tresca.x.length; i++) {
      const s1 = env.tresca.x[i];
      const s2 = env.tresca.y[i];
      assert.ok(approxEqual(trescaStress(s1, s2, 0), Sy, 1e-11, 1e-12));
    }
  });

  it('matches torsion analytic formulas (solid, hollow, Bredt-Batho thin-walled, power, indeterminate)', () => {
    // 1. Solid circular shaft
    const D = 0.05;
    const L = 2.0;
    const T = 1500;
    const G = 77e9;
    const solid = solveTorsion({ T, L, G, Sy: 250e6, section: { type: 'solid-circle', D } });
    const jSolidExact = (Math.PI * D ** 4) / 32;
    const tauSolidExact = (16 * T) / (Math.PI * D ** 3);
    const phiSolidExact = (T * L) / (G * jSolidExact);
    assert.ok(approxEqual(solid.J, jSolidExact, 1e-18, 1e-14));
    assert.ok(approxEqual(solid.tauMax, tauSolidExact, 1e-6, 1e-13));
    assert.ok(approxEqual(solid.phiRad, phiSolidExact, 1e-14, 1e-13));

    // 2. Hollow circular shaft (D=60mm, d=40mm)
    const Dh = 0.06;
    const dh = 0.04;
    const hollow = solveTorsion({ T: 2400, L: 1.5, G, section: { type: 'hollow-circle', D: Dh, d: dh } });
    const jHollowExact = (Math.PI * (Dh ** 4 - dh ** 4)) / 32;
    assert.ok(approxEqual(hollow.J, jHollowExact, 1e-18, 1e-14));
    assert.ok(approxEqual(hollow.tauInner / hollow.tauMax, dh / Dh, 1e-14));
    assert.ok(approxEqual(hollow.solidRef.massSavedFraction, (dh / Dh) ** 2, 1e-14));
    assert.ok(approxEqual(hollow.solidRef.stiffnessRatio, 1 - (dh / Dh) ** 4, 1e-14));

    // 3. Thin-walled rectangular closed tube (Bredt-Batho)
    const bm = 0.08;
    const hm = 0.05;
    const t = 0.004;
    const Tbox = 3200;
    const Lbox = 2.5;
    const Gbox = 26e9;
    const box = solveTorsion({
      T: Tbox,
      L: Lbox,
      G: Gbox,
      section: { type: 'thin-rect', bm, hm, t },
    });
    const Am = bm * hm; // 0.004 m^2
    const qExact = Tbox / (2 * Am); // 400e3 N/m
    const tauBoxExact = qExact / t; // 100 MPa
    const phiBoxExact = (Tbox * Lbox * (2 * (bm + hm))) / (4 * Gbox * Am * Am * t);
    assert.ok(approxEqual(box.shearFlow, qExact, 1e-8, 1e-13));
    assert.ok(approxEqual(box.tauMax, tauBoxExact, 1e-5, 1e-13));
    assert.ok(approxEqual(box.phiRad, phiBoxExact, 1e-14, 1e-13));

    // 4. Asymptotic check: thin circular tube matches hollow circular shaft as t/rm -> 0
    const rm = 0.05;
    const tw = 0.0005;
    const thinC = torsionSectionProperties({ type: 'thin-circle', rm, t: tw });
    const exactH = torsionSectionProperties({ type: 'hollow-circle', D: 2 * rm + tw, d: 2 * rm - tw });
    assert.ok(approxEqual(thinC.J, exactH.J, 1e-12, 1e-4));

    // 5. Power & RPM conversion
    const pw = torqueFromPower(60e3, 600);
    assert.ok(approxEqual(pw.omega, 20 * Math.PI, 1e-13));
    assert.ok(approxEqual(pw.torque, 3000 / Math.PI, 1e-12, 1e-13));

    // 6. Indeterminate fixed-fixed shaft: T0 = 1000 at a=1, b=3 => TA = 750, TB = 250
    const ind = solveIndeterminateTorsion({ T0: 1000, a: 1, b: 3, G1: G, J1: jSolidExact });
    assert.ok(approxEqual(ind.TA, 750, 1e-11, 1e-13));
    assert.ok(approxEqual(ind.TB, 250, 1e-11, 1e-13));
    assert.ok(approxEqual(ind.TA + ind.TB, 1000, 1e-12));
  });

  it('matches combined loading closed-form bending+torsion & 4-point superposition formulas', () => {
    // 1. Classic pure bending + torsion on solid shaft (N=0, V=0)
    const D = 0.05;
    const M = 1200;
    const T = 1600;
    const Sy = 250e6;
    const res = solveCombinedLoading({ N: 0, M, T, V: 0, D, d: 0, Sy });

    const factor = 16 / (Math.PI * D ** 3);
    const s1Exact = factor * (M + Math.hypot(M, T));
    const s2Exact = factor * (M - Math.hypot(M, T));
    const vmExact = factor * Math.sqrt(4 * M * M + 3 * T * T);
    const trExact = 2 * factor * Math.hypot(M, T);

    const ptA = res.points.find((p) => p.id === 'A');
    assert.ok(approxEqual(ptA.sigma1, s1Exact, 1e-5, 1e-13));
    assert.ok(approxEqual(ptA.sigma2, s2Exact, 1e-5, 1e-13));
    assert.ok(approxEqual(ptA.sigmaVM, vmExact, 1e-5, 1e-13));
    assert.ok(approxEqual(ptA.sigmaTresca, trExact, 1e-5, 1e-13));
    assert.ok(approxEqual(ptA.sfVM, Sy / vmExact, 1e-12, 1e-13));
    assert.ok(approxEqual(ptA.sfTresca, Sy / trExact, 1e-12, 1e-13));

    // 2. Transverse shear + torsion makes point C strictly govern over point D on neutral axis
    const shearDom = solveCombinedLoading({ N: 0, M: 0, T: 900, V: 50e3, D: 0.05, d: 0, Sy });
    const ptC = shearDom.points.find((p) => p.id === 'C');
    const ptD = shearDom.points.find((p) => p.id === 'D');
    const areaExact = (Math.PI * 0.05 * 0.05) / 4;
    const tauVExact = (4 * 50e3) / (3 * areaExact);
    assert.ok(approxEqual(shearDom.components.tauShearMax, tauVExact, 1e-5, 1e-13));
    assert.equal(shearDom.criticalPoint.id, 'C');
    assert.ok(ptC.sigmaVM > ptD.sigmaVM);

    // 3. Thin hollow circular tube transverse shear approaches exact 2V/A
    const thinV = solveCombinedLoading({ N: 0, M: 0, T: 0, V: 20e3, D: 0.100, d: 0.099, Sy });
    assert.ok(approxEqual(thinV.components.tauShearMax, (2 * 20e3) / thinV.geometry.area, 1e-2, 1e-4));
  });

  it('matches Euler buckling across K=1, 2, 0.5, 0.7, weak-axis Imin, Johnson C1 tangency, and Secant formula', () => {
    const L = 3.0;
    const E = 200e9;
    const Sy = 250e6;
    const d = 0.05;
    const I = (Math.PI * d ** 4) / 64;
    const A = (Math.PI * d * d) / 4;

    // 1. Euler P_cr across K = 1, 2, 0.5, 0.7
    const pp = solveColumnBuckling({ L, E, Sy, endCondition: 'pinned-pinned', section: { type: 'circle', d } });
    const ff = solveColumnBuckling({ L, E, Sy, endCondition: 'fixed-free', section: { type: 'circle', d } });
    const fx = solveColumnBuckling({ L, E, Sy, endCondition: 'fixed-fixed', section: { type: 'circle', d } });
    const fp = solveColumnBuckling({ L, E, Sy, endCondition: 'fixed-pinned', section: { type: 'circle', d } });

    const pcrPPExact = (Math.PI * Math.PI * E * I) / (L * L);
    assert.ok(approxEqual(pp.PcrEuler, pcrPPExact, 1e-6, 1e-13));
    assert.ok(approxEqual(ff.PcrEuler, pcrPPExact / 4, 1e-6, 1e-13));
    assert.ok(approxEqual(fx.PcrEuler, pcrPPExact * 4, 1e-6, 1e-13));
    assert.ok(approxEqual(fp.PcrEuler, pcrPPExact / (0.7 * 0.7), 1e-6, 1e-13));

    // 2. Weak-axis inertia for I-beam & rectangle
    const rectSec = columnSectionProperties({ type: 'rect', b: 0.04, h: 0.08 });
    assert.ok(approxEqual(rectSec.Imin, (0.08 * 0.04 ** 3) / 12, 1e-16, 1e-14));
    assert.equal(rectSec.weakAxis, 'y');

    const ibSec = columnSectionProperties({ type: 'i-beam', B: 0.1, H: 0.2, tw: 0.008, tf: 0.012 });
    const iyExact = (2 * 0.012 * 0.1 ** 3 + 0.176 * 0.008 ** 3) / 12;
    assert.ok(approxEqual(ibSec.Imin, iyExact, 1e-16, 1e-14));
    assert.ok(ibSec.Imin < ibSec.Imax);

    // 3. Johnson-Euler exact C1 tangency at lambda = lambda_c = sqrt(2*pi^2*E/Sy)
    const lambdaC = Math.sqrt((2 * Math.PI * Math.PI * E) / Sy);
    const r = d / 4;
    const Lcrit = lambdaC * r; // pinned-pinned K=1 => slenderness == lambdaC
    const atCrit = solveColumnBuckling({ L: Lcrit, E, Sy, endCondition: 'pinned-pinned', section: { type: 'circle', d } });
    assert.ok(approxEqual(atCrit.sigmaCrEuler, Sy / 2, 1e-5, 1e-13));
    assert.ok(approxEqual(atCrit.sigmaCrJohnson, Sy / 2, 1e-5, 1e-13));

    // Intermediate column (lambda = 0.6 * lambdaC) uses Johnson parabola strictly below Euler
    const Lshort = 0.6 * Lcrit;
    const inter = solveColumnBuckling({ L: Lshort, E, Sy, endCondition: 'pinned-pinned', section: { type: 'circle', d } });
    const lamS = 0.6 * lambdaC;
    const sigJohnsonExact = Sy * (1 - (Sy * lamS * lamS) / (4 * Math.PI * Math.PI * E));
    assert.equal(inter.regime, 'johnson');
    assert.ok(approxEqual(inter.sigmaCrJohnson, sigJohnsonExact, 1e-5, 1e-13));
    assert.ok(inter.sigmaCrJohnson < inter.sigmaCrEuler);

    // 4. Secant formula for eccentric loading
    const P = 0.5 * pcrPPExact;
    const ecc = 0.005;
    const secCol = solveColumnBuckling({
      L,
      E,
      Sy,
      endCondition: 'pinned-pinned',
      section: { type: 'circle', d },
      appliedLoad: P,
      eccentricity: ecc,
    });
    const argExact = (L / (2 * r)) * Math.sqrt(P / (E * A));
    const sigSecExact = (P / A) * (1 + ((ecc * (d / 2)) / (r * r)) / Math.cos(argExact));
    const vMaxExact = ecc * (1 / Math.cos(argExact) - 1);
    assert.ok(approxEqual(secCol.secant.sigmaMax, sigSecExact, 1e-4, 1e-13));
    assert.ok(approxEqual(secCol.secant.vMax, vMaxExact, 1e-13, 1e-13));

    // 5. Mode shape boundary conditions for all 4 end conditions
    for (const ec of ['pinned-pinned', 'fixed-free', 'fixed-pinned', 'fixed-fixed']) {
      const m = bucklingModeShape(ec, 100);
      assert.ok(Math.abs(m.disp[0]) < 1e-12, `${ec} base must be fixed at 0`);
      if (ec !== 'fixed-free') {
        assert.ok(Math.abs(m.disp[m.disp.length - 1]) < 1e-10, `${ec} top must have 0 lateral displacement`);
      } else {
        assert.ok(approxEqual(m.disp[m.disp.length - 1], 1, 1e-12));
      }
    }

    const curve = bucklingCurveSamples({ E, Sy });
    assert.ok(curve.lambdas.length > 50);
  });

  it('solves all presets cleanly, builds Hebrew steps, rejects invalid inputs, and generates 10 deterministic practice problems', () => {
    for (const pr of MOHR_PRESETS) {
      const r = planeStressAnalysis(pr);
      assert.ok(buildMohrSteps(r).length >= 5);
    }
    for (const pr of TORSION_PRESETS) {
      const r = solveTorsion(pr);
      assert.ok(buildTorsionSteps(r).length >= 4);
    }
    for (const pr of COMBINED_PRESETS) {
      const r = solveCombinedLoading(pr);
      assert.ok(buildCombinedSteps(r).length >= 4);
    }
    for (const pr of BUCKLING_PRESETS) {
      const r = solveColumnBuckling(pr);
      assert.ok(buildBucklingSteps(r).length >= 3);
    }

    // Invalid inputs throw RangeError
    assert.throws(() => solveTorsion({ T: 100, L: 1, G: 77e9, section: { type: 'hollow-circle', D: 0.04, d: 0.05 } }), RangeError);
    assert.throws(() => solveCombinedLoading({ D: 0.04, d: 0.04, Sy: 250e6 }), RangeError);
    assert.throws(() => solveColumnBuckling({ L: -1, E: 200e9, Sy: 250e6, section: { type: 'circle', d: 0.05 } }), RangeError);

    // Practice problem bank: >= 8 problems (10), deterministic per seed, varies across seeds
    const setA = generateStressProblems(1234);
    const setB = generateStressProblems(1234);
    const setC = generateStressProblems(5678);

    assert.ok(setA.length >= 8);
    assert.equal(setA.length, 10);
    assert.deepEqual(setA.map((p) => p.answer), setB.map((p) => p.answer));
    assert.notDeepEqual(setA.map((p) => p.prompt), setC.map((p) => p.prompt));

    for (const p of setA) {
      assert.ok(typeof p.prompt === 'string' && p.prompt.length > 20);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 1);
      if (p.type === 'number') {
        assert.ok(Number.isFinite(p.answer), `Invalid numeric answer for ${p.id}: ${p.answer}`);
      } else {
        assert.equal(p.type, 'choice');
        assert.ok(p.choices.some((c) => c.value === p.answer));
      }
    }
  });

  it('handles skeptical edge cases: degenerate Mohr/3D tensors, multi-material torsion, rim maxima & Tresca divergence, eccentric Secant failure', () => {
    // 1. Zero stress, equal biaxial tension/compression, sx < sy (theta_p1 = 90°), negative pure shear (-45°)
    const z = planeStressAnalysis({ sx: 0, sy: 0, txy: 0, Sy: 250 });
    assert.equal(z.radius, 0);
    assert.equal(z.tauMaxAbs, 0);
    assert.equal(z.yield.sfVM, Infinity);
    assert.equal(z.yield.sfTresca, Infinity);

    const eqBiax = planeStressAnalysis({ sx: 120, sy: 120, txy: 0, Sy: 250 });
    assert.equal(eqBiax.radius, 0);
    assert.equal(eqBiax.tauMaxAbs, 60);
    assert.equal(eqBiax.is3DShearGoverning, true);
    assert.ok(approxEqual(eqBiax.yield.sigmaVM, 120, 1e-13));

    const sxLtSy = planeStressAnalysis({ sx: -50, sy: 90, txy: 0 });
    assert.ok(approxEqual(sxLtSy.thetaP1Deg, 90, 1e-12));
    assert.ok(approxEqual(stressTransform2D(-50, 90, 0, sxLtSy.thetaP1Rad).sx, 90, 1e-12));

    const negShear = planeStressAnalysis({ sx: 0, sy: 0, txy: -80 });
    assert.ok(approxEqual(negShear.thetaP1Deg, -45, 1e-12));
    assert.ok(approxEqual(stressTransform2D(0, 0, -80, negShear.thetaP1Rad).sx, 80, 1e-12));

    // 2. 3D Cauchy tensor: hydrostatic (J2 = 0, tauOct = 0) and Pa-scale invariant check (tauOct = sqrt(2)/3 * sigmaVM)
    const hydro3D = stressTensor3DAnalysis({ sx: -100, sy: -100, sz: -100, Sy: 250 });
    assert.equal(hydro3D.J2, 0);
    assert.equal(hydro3D.tauOct, 0);
    assert.equal(hydro3D.yield.sfVM, Infinity);

    const pa3D = stressTensor3DAnalysis({ sx: 150e6, sy: 40e6, sz: -60e6, txy: 25e6, tyz: -15e6, tzx: 10e6, Sy: 250e6 });
    assert.ok(approxEqual(pa3D.s1 + pa3D.s2 + pa3D.s3, pa3D.I1, 1e-6, 1e-12));
    assert.ok(approxEqual(pa3D.s1 * pa3D.s2 * pa3D.s3, pa3D.I3, 1e-2, 1e-10));
    assert.ok(approxEqual(pa3D.tauOct, (Math.SQRT2 / 3) * pa3D.yield.sigmaVM, 1e-5, 1e-12));

    // 3. Torsion edge cases: negative torque, zero torque, and multi-material stepped indeterminate shaft
    const negT = solveTorsion({ T: -1500, L: 2.0, G: 77e9, Sy: 250e6, section: { type: 'solid-circle', D: 0.05 } });
    assert.ok(negT.phiRad < 0 && negT.tauMax > 0 && negT.yield.sfVM > 0);
    const zeroT = solveTorsion({ T: 0, L: 2.0, G: 77e9, Sy: 250e6, section: { type: 'solid-circle', D: 0.05 } });
    assert.equal(zeroT.tauMax, 0);
    assert.equal(zeroT.yield.sfVM, Infinity);

    // Multi-material indeterminate torsion: steel (G1=80 GPa, a=1.2 m, J1=2e-6) + aluminum (G2=26 GPa, b=0.8 m, J2=4e-6)
    const multi = solveIndeterminateTorsion({ T0: 2000, a: 1.2, b: 0.8, G1: 80e9, J1: 2e-6, G2: 26e9, J2: 4e-6 });
    const phi1 = (multi.TA * 1.2) / (80e9 * 2e-6);
    const phi2 = (multi.TB * 0.8) / (26e9 * 4e-6);
    assert.ok(approxEqual(multi.TA + multi.TB, 2000, 1e-11, 1e-13));
    assert.ok(approxEqual(phi1, phi2, 1e-15, 1e-13));
    assert.ok(approxEqual(phi1, multi.phiLoadRad, 1e-15, 1e-13));

    // 4. Combined loading: interior circumferential rimMax with T = 0 against closed-form sin(alpha*) = sN*sM/(3*tauV^2 - sM^2)
    {
      const combT0 = solveCombinedLoading({ N: 50e3, M: 300, T: 0, V: 60e3, D: 0.05, d: 0, Sy: 250e6 });
      const { sigmaAxial: sN, sigmaBendMax: sM, tauShearMax: tV } = combT0.components;
      const sinAlphaStar = (sN * sM) / (3 * tV * tV - sM * sM);
      const vmStarExact = Math.sqrt(
        (sN + sM * sinAlphaStar) ** 2 + 3 * tV * tV * (1 - sinAlphaStar * sinAlphaStar)
      );
      assert.equal(combT0.rimMax.exceedsFourPoints, true);
      assert.ok(approxEqual(combT0.rimMax.sigmaVM, vmStarExact, 1e-3, 1e-10));
    }

    // 5. Combined loading: von Mises criticalPoint (A) diverges from Tresca criticalPointTresca (C)
    // Choose N=0, T=0, sigma_M = 100 MPa at A -> vM_A = 100, Tr_A = 100; tau_V = 55 MPa at C -> vM_C = 95.26 < 100, Tr_C = 110 > 100
    {
      const D = 0.05;
      const A = (Math.PI * D * D) / 4;
      const I = (Math.PI * D ** 4) / 64;
      const M = (100e6 * I) / (D / 2);
      const V = (55e6 * 3 * A) / 4;
      const div = solveCombinedLoading({ N: 0, M, T: 0, V, D, d: 0, Sy: 250e6 });
      assert.equal(div.criticalPoint.id, 'A');
      assert.equal(div.criticalPointTresca.id, 'C');
      assert.ok(div.criticalPoint.sigmaVM > div.criticalPointTresca.sigmaVM);
      assert.ok(div.criticalPointTresca.sigmaTresca > div.criticalPoint.sigmaTresca);
    }

    // 6. Combined loading with N < 0 and M > 0: point B (compression adds) governs over A
    {
      const compB = solveCombinedLoading({ N: -60e3, M: 1500, T: 2000, V: 15e3, D: 0.065, d: 0.045, Sy: 415e6 });
      assert.equal(compB.criticalPoint.id, 'B');
      assert.equal(compB.rimMax.exceedsFourPoints, true);
      assert.ok(compB.rimMax.alphaDeg > 270 && compB.rimMax.alphaDeg < 360);
    }

    // 7. Column buckling: concentrically safe (SF > 1) yet eccentrically failing via Secant yielding
    {
      const eccCol = solveColumnBuckling({
        L: 1.5, E: 200e9, Sy: 250e6, endCondition: 'pinned-pinned',
        section: { type: 'circle', d: 0.05 },
        appliedLoad: 180e3,
        eccentricity: 0.012,
      });
      assert.equal(eccCol.isConcentricSafe, true);
      assert.ok(eccCol.sfDesign > 1);
      assert.equal(eccCol.secant.yields, true);
      assert.ok(eccCol.secant.sfYield < 1);
      assert.equal(eccCol.isSafe, false);
      const steps = buildBucklingSteps(eccCol);
      const lastResult = steps[steps.length - 1].result;
      assert.ok(lastResult.includes('סקנט'), `Expected eccentric Secant failure message, got: ${lastResult}`);
      assert.ok(!lastResult.includes(`${eccCol.sfDesign.toFixed(2)} < 1`));

      // Eccentric column at/above Euler Pcr cleanly reports buckled = true and Infinity stress
      const overCol = solveColumnBuckling({
        L: 3.0, E: 200e9, Sy: 250e6, endCondition: 'pinned-pinned',
        section: { type: 'circle', d: 0.05 },
        appliedLoad: eccCol.PcrEuler * 1.1,
        eccentricity: 0.005,
      });
      assert.equal(overCol.secant.buckled, true);
      assert.equal(overCol.secant.sigmaMax, Infinity);
      assert.equal(overCol.secant.sfYield, 0);

      // Exact C1 derivative continuity of Johnson parabola & Euler hyperbola at lambda_c
      const E = 200e9, Sy = 250e6;
      const lamC = Math.sqrt((2 * Math.PI * Math.PI * E) / Sy);
      const dJohnsonAtC = -(Sy * Sy * lamC) / (2 * Math.PI * Math.PI * E);
      const dEulerAtC = -(2 * Math.PI * Math.PI * E) / (lamC ** 3);
      assert.ok(approxEqual(dJohnsonAtC, dEulerAtC, 1e-6, 1e-13));
    }

    // 8. Invalid inputs for yield, torsion, and buckling throw RangeError
    assert.throws(() => yieldCriteria({ s1: 100, s2: 0, s3: 0, Sy: 0 }), RangeError);
    assert.throws(() => torsionSectionProperties({ type: 'thin-rect', bm: 0.05, hm: 0.04, t: 0.04 }), RangeError);
    assert.throws(() => solveColumnBuckling({ L: 2, E: 200e9, Sy: 250e6, endCondition: 'unknown', section: { type: 'circle', d: 0.05 } }), RangeError);
  });
});
