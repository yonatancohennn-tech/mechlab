import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  solveBeam,
  sampleBeamDiagrams,
  buildBeamSteps,
  sectionProperties,
  maxBendingStress,
  BEAM_PRESETS,
} from '../src/core/beams.js';
import { diffCentral, diffSecond } from '../src/core/calculus.js';
import { approxEqual } from '../src/core/math.js';
import { generateBeamProblems } from '../src/modules/beams/practice.js';

describe('src/core/beams — independent analytic verification (determinate & indeterminate)', () => {
  it('matches simply supported beam with uniform distributed load (UDL)', () => {
    const L = 6;
    const q = 12e3;
    const E = 200e9;
    const I = 2.5e-5;
    const EI = E * I;

    const sol = solveBeam({
      L,
      E,
      I,
      supports: [
        { type: 'pin', x: 0, label: 'A' },
        { type: 'roller', x: L, label: 'B' },
      ],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });

    assert.equal(sol.indeterminacy, 0);
    assert.ok(approxEqual(sol.reactions[0].Ry, (q * L) / 2, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.reactions[1].Ry, (q * L) / 2, 1e-9, 1e-12));

    // Exact analytic midspan moment & deflection
    const mMaxExact = (q * L * L) / 8;
    const wMaxExact = -(5 * q * L ** 4) / (384 * EI);
    const theta0Exact = -(q * L ** 3) / (24 * EI);

    assert.ok(approxEqual(sol.extrema.maxPosM.value, mMaxExact, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.extrema.maxPosM.x, L / 2, 1e-11));
    assert.ok(approxEqual(sol.extrema.maxAbsDeflection.value, wMaxExact, 1e-14, 1e-12));
    assert.ok(approxEqual(sol.extrema.maxAbsDeflection.x, L / 2, 1e-11));
    assert.ok(approxEqual(sol.evaluateAt(0).theta, theta0Exact, 1e-14, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(L).theta, -theta0Exact, 1e-14, 1e-12));
    assert.ok(Math.abs(sol.evaluateAt(0).w) < 1e-15);
    assert.ok(Math.abs(sol.evaluateAt(L).w) < 1e-15);

    // Pointwise closed-form deflection check along span
    for (const x of [0.7, 1.8, 3.0, 4.9]) {
      const wAnalytic = -((q * x) / (24 * EI)) * (L ** 3 - 2 * L * x * x + x ** 3);
      assert.ok(approxEqual(sol.evaluateAt(x).w, wAnalytic, 1e-14, 1e-12));
    }
  });

  it('matches simply supported beam with asymmetric point load (including exact max deflection location)', () => {
    const L = 10;
    const a = 7;
    const b = L - a; // 3 (a > b so max deflection lies on [0, a])
    const P = 25e3;
    const E = 200e9;
    const I = 4e-5;
    const EI = E * I;

    const sol = solveBeam({
      L,
      E,
      I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'point', x: a, P }],
    });

    assert.ok(approxEqual(sol.reactions[0].Ry, (P * b) / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.reactions[1].Ry, (P * a) / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a, 'left').V, (P * b) / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a, 'right').V, -(P * a) / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a).M, (P * a * b) / L, 1e-9, 1e-12));

    // Exact textbook formulas
    const theta0Exact = -(P * a * b * (L + b)) / (6 * L * EI);
    const thetaLExact = (P * a * b * (L + a)) / (6 * L * EI);
    const wAtAExact = -(P * a * a * b * b) / (3 * L * EI);
    const xMaxExact = Math.sqrt((L * L - b * b) / 3);
    const wMaxExact = -(P * b * (L * L - b * b) ** 1.5) / (9 * Math.sqrt(3) * L * EI);

    assert.ok(approxEqual(sol.evaluateAt(0).theta, theta0Exact, 1e-14, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(L).theta, thetaLExact, 1e-14, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a).w, wAtAExact, 1e-14, 1e-12));
    assert.ok(approxEqual(sol.extrema.maxAbsDeflection.x, xMaxExact, 1e-11));
    assert.ok(approxEqual(sol.extrema.maxAbsDeflection.value, wMaxExact, 1e-14, 1e-12));
  });

  it('matches simply supported beam with concentrated clockwise moment M0', () => {
    const L = 8;
    const a = 3;
    const b = L - a;
    const M0 = 24e3;
    const E = 200e9;
    const I = 2e-5;
    const EI = E * I;

    const sol = solveBeam({
      L,
      E,
      I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'moment', x: a, M: M0 }],
    });

    assert.ok(approxEqual(sol.reactions[0].Ry, -M0 / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.reactions[1].Ry, M0 / L, 1e-9, 1e-12));
    // Moment jumps by +M0 at x = a while V stays continuous
    assert.ok(approxEqual(sol.evaluateAt(a, 'left').M, -(M0 * a) / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a, 'right').M, (M0 * b) / L, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a, 'right').V - sol.evaluateAt(a, 'left').V, 0, 1e-12));

    // Independent closed-form slope & deflection at x = 0 and x = a
    const theta0Exact = (M0 * (L * L - 3 * b * b)) / (6 * L * EI);
    const wAExact = (M0 * a * b * (a - b)) / (3 * L * EI);
    assert.ok(approxEqual(sol.evaluateAt(0).theta, theta0Exact, 1e-14, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a).w, wAExact, 1e-14, 1e-12));
  });

  it('matches simply supported beam with full-span triangular load q(x) = q0*x/L', () => {
    const L = 6;
    const q0 = 18e3;
    const E = 200e9;
    const I = 2e-5;
    const EI = E * I;

    const sol = solveBeam({
      L,
      E,
      I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: 0, q2: q0 }],
    });

    assert.ok(approxEqual(sol.reactions[0].Ry, (q0 * L) / 6, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.reactions[1].Ry, (q0 * L) / 3, 1e-9, 1e-12));

    // Exact analytic M_max at L / sqrt(3)
    const xMExact = L / Math.sqrt(3);
    const mMaxExact = (q0 * L * L) / (9 * Math.sqrt(3));
    assert.ok(approxEqual(sol.extrema.maxPosM.x, xMExact, 1e-11));
    assert.ok(approxEqual(sol.extrema.maxPosM.value, mMaxExact, 1e-9, 1e-12));

    // Exact end slopes and max deflection location x = L*sqrt(1 - sqrt(8/15))
    assert.ok(approxEqual(sol.evaluateAt(0).theta, -(7 * q0 * L ** 3) / (360 * EI), 1e-14, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(L).theta, (q0 * L ** 3) / (45 * EI), 1e-14, 1e-12));

    const xWExact = L * Math.sqrt(1 - Math.sqrt(8 / 15));
    const xi = xWExact / L;
    const wMaxExact = -((q0 * L ** 4) / (360 * EI)) * xi * (7 - 10 * xi * xi + 3 * xi ** 4);
    assert.ok(approxEqual(sol.extrema.maxAbsDeflection.x, xWExact, 1e-11));
    assert.ok(approxEqual(sol.extrema.maxAbsDeflection.value, wMaxExact, 1e-14, 1e-12));
  });

  it('matches cantilever beam (left-fixed & right-fixed) under tip load, UDL, and tip moment', () => {
    const L = 4;
    const P = 10e3;
    const q = 6e3;
    const M0 = 15e3;
    const E = 200e9;
    const I = 3e-5;
    const EI = E * I;

    // 1. Tip point load P at x = L
    const sPt = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }],
      loads: [{ type: 'point', x: L, P }],
    });
    assert.ok(approxEqual(sPt.reactions[0].Ry, P, 1e-9, 1e-12));
    assert.ok(approxEqual(sPt.reactions[0].Mr, P * L, 1e-9, 1e-12));
    assert.ok(approxEqual(sPt.evaluateAt(L).theta, -(P * L * L) / (2 * EI), 1e-14, 1e-12));
    assert.ok(approxEqual(sPt.evaluateAt(L).w, -(P * L ** 3) / (3 * EI), 1e-14, 1e-12));

    // 2. Uniform distributed load q
    const sUdl = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });
    assert.ok(approxEqual(sUdl.reactions[0].Ry, q * L, 1e-9, 1e-12));
    assert.ok(approxEqual(sUdl.reactions[0].Mr, (q * L * L) / 2, 1e-9, 1e-12));
    assert.ok(approxEqual(sUdl.evaluateAt(L).theta, -(q * L ** 3) / (6 * EI), 1e-14, 1e-12));
    assert.ok(approxEqual(sUdl.evaluateAt(L).w, -(q * L ** 4) / (8 * EI), 1e-14, 1e-12));

    // 3. Clockwise tip moment M0 at x = L
    const sMom = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }],
      loads: [{ type: 'moment', x: L, M: M0 }],
    });
    assert.ok(Math.abs(sMom.reactions[0].Ry) < 1e-10);
    assert.ok(approxEqual(sMom.reactions[0].Mr, M0, 1e-9, 1e-12));
    assert.ok(approxEqual(sMom.evaluateAt(L).theta, -(M0 * L) / EI, 1e-14, 1e-12));
    assert.ok(approxEqual(sMom.evaluateAt(L).w, -(M0 * L * L) / (2 * EI), 1e-14, 1e-12));

    // 4. Mirror symmetry: fixed at RIGHT (x = L), downward load P at LEFT tip (x = 0)
    const sRight = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: L }],
      loads: [{ type: 'point', x: 0, P }],
    });
    assert.ok(approxEqual(sRight.reactions[0].Ry, P, 1e-9, 1e-12));
    assert.ok(approxEqual(sRight.reactions[0].Mr, -P * L, 1e-9, 1e-12)); // CW reaction moment
    assert.ok(approxEqual(sRight.evaluateAt(0).w, -(P * L ** 3) / (3 * EI), 1e-14, 1e-12));
    assert.ok(approxEqual(sRight.evaluateAt(0).theta, (P * L * L) / (2 * EI), 1e-14, 1e-12));
    assert.ok(Math.abs(sRight.evaluateAt(L).w) < 1e-15);
    assert.ok(Math.abs(sRight.evaluateAt(L).theta) < 1e-15);
  });

  it('matches overhanging beam tip deflection via Castigliano analytic formula', () => {
    const a = 5;
    const c = 2;
    const L = a + c;
    const P = 15e3;
    const E = 200e9;
    const I = 2.5e-5;
    const EI = E * I;

    const sol = solveBeam({
      L, E, I,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: a }],
      loads: [{ type: 'point', x: L, P }],
    });

    assert.ok(approxEqual(sol.reactions[0].Ry, -(P * c) / a, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.reactions[1].Ry, (P * L) / a, 1e-9, 1e-12));
    assert.ok(approxEqual(sol.evaluateAt(a).M, -P * c, 1e-9, 1e-12));
    // Independent Castigliano result: w(L) = -P * c^2 * (a + c) / (3 EI)
    const wTipExact = -(P * c * c * L) / (3 * EI);
    assert.ok(approxEqual(sol.evaluateAt(L).w, wTipExact, 1e-14, 1e-12));
  });

  it('matches statically indeterminate beams: propped cantilever, fixed-fixed, and 2-span continuous', () => {
    const L = 6;
    const q = 16e3;
    const P = 24e3;
    const E = 200e9;
    const I = 2.5e-5;
    const EI = E * I;

    // 1. Propped cantilever with UDL (indeterminacy = 1)
    const propped = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }, { type: 'roller', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });
    assert.equal(propped.indeterminacy, 1);
    assert.ok(approxEqual(propped.reactions[0].Ry, (5 * q * L) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(propped.reactions[1].Ry, (3 * q * L) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(propped.reactions[0].Mr, (q * L * L) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(propped.extrema.momentZeros[0], L / 4, 1e-11));
    assert.ok(approxEqual(propped.extrema.maxPosM.x, (5 * L) / 8, 1e-11));
    assert.ok(approxEqual(propped.extrema.maxPosM.value, (9 * q * L * L) / 128, 1e-9, 1e-12));
    assert.ok(approxEqual(propped.evaluateAt(L).theta, (q * L ** 3) / (48 * EI), 1e-14, 1e-12));

    const xMaxProp = ((15 - Math.sqrt(33)) / 16) * L;
    const wMaxProp = -((q * xMaxProp * xMaxProp) / (48 * EI)) * (L - xMaxProp) * (3 * L - 2 * xMaxProp);
    assert.ok(approxEqual(propped.extrema.maxAbsDeflection.x, xMaxProp, 1e-11));
    assert.ok(approxEqual(propped.extrema.maxAbsDeflection.value, wMaxProp, 1e-14, 1e-12));

    // 2. Fixed-fixed beam with UDL (indeterminacy = 2)
    const ffUdl = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }, { type: 'fixed', x: L }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: q, q2: q }],
    });
    assert.equal(ffUdl.indeterminacy, 2);
    assert.ok(approxEqual(ffUdl.reactions[0].Ry, (q * L) / 2, 1e-9, 1e-12));
    assert.ok(approxEqual(ffUdl.reactions[1].Ry, (q * L) / 2, 1e-9, 1e-12));
    assert.ok(approxEqual(ffUdl.reactions[0].Mr, (q * L * L) / 12, 1e-9, 1e-12));
    assert.ok(approxEqual(ffUdl.reactions[1].Mr, -(q * L * L) / 12, 1e-9, 1e-12));
    assert.ok(approxEqual(ffUdl.evaluateAt(L / 2).M, (q * L * L) / 24, 1e-9, 1e-12));
    assert.ok(approxEqual(ffUdl.evaluateAt(L / 2).w, -(q * L ** 4) / (384 * EI), 1e-14, 1e-12));

    // 3. Fixed-fixed beam with midspan point load
    const ffPt = solveBeam({
      L, E, I,
      supports: [{ type: 'fixed', x: 0 }, { type: 'fixed', x: L }],
      loads: [{ type: 'point', x: L / 2, P }],
    });
    assert.ok(approxEqual(ffPt.reactions[0].Mr, (P * L) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(ffPt.reactions[1].Mr, -(P * L) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(ffPt.evaluateAt(L / 2).M, (P * L) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(ffPt.evaluateAt(L / 2).w, -(P * L ** 3) / (192 * EI), 1e-14, 1e-12));

    // 4. Two-equal-span continuous beam (supports at 0, a, 2a) with UDL (3-moment theorem)
    const a = 4;
    const cont = solveBeam({
      L: 2 * a, E, I,
      supports: [
        { type: 'pin', x: 0 },
        { type: 'roller', x: a },
        { type: 'roller', x: 2 * a },
      ],
      loads: [{ type: 'distributed', x1: 0, x2: 2 * a, q1: q, q2: q }],
    });
    assert.equal(cont.indeterminacy, 1);
    assert.ok(approxEqual(cont.reactions[0].Ry, (3 * q * a) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(cont.reactions[1].Ry, (10 * q * a) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(cont.reactions[2].Ry, (3 * q * a) / 8, 1e-9, 1e-12));
    assert.ok(approxEqual(cont.evaluateAt(a).M, -(q * a * a) / 8, 1e-9, 1e-12));
  });

  it('satisfies linear superposition and differential equilibrium/curvature equations', () => {
    const L = 8;
    const E = 200e9;
    const I = 3e-5;
    const supports = [{ type: 'pin', x: 0 }, { type: 'roller', x: L }];
    const load1 = { type: 'distributed', x1: 1, x2: 6, q1: 4e3, q2: 14e3 };
    const load2 = { type: 'point', x: 3.5, P: 18e3 };
    const load3 = { type: 'moment', x: 5.5, M: -12e3 };

    const s1 = solveBeam({ L, E, I, supports, loads: [load1] });
    const s2 = solveBeam({ L, E, I, supports, loads: [load2] });
    const s3 = solveBeam({ L, E, I, supports, loads: [load3] });
    const sAll = solveBeam({ L, E, I, supports, loads: [load1, load2, load3] });

    // Superposition at smooth interior points
    for (const x of [0.5, 2.2, 4.4, 7.1]) {
      const a = sAll.evaluateAt(x);
      const sumV = s1.evaluateAt(x).V + s2.evaluateAt(x).V + s3.evaluateAt(x).V;
      const sumM = s1.evaluateAt(x).M + s2.evaluateAt(x).M + s3.evaluateAt(x).M;
      const sumW = s1.evaluateAt(x).w + s2.evaluateAt(x).w + s3.evaluateAt(x).w;
      assert.ok(approxEqual(a.V, sumV, 1e-9, 1e-11));
      assert.ok(approxEqual(a.M, sumM, 1e-9, 1e-11));
      assert.ok(approxEqual(a.w, sumW, 1e-14, 1e-11));
    }

    // Independent numerical derivatives at x = 2.2 (inside linear distributed load)
    const x0 = 2.2;
    const st = sAll.evaluateAt(x0);
    const dVdx = diffCentral((x) => sAll.evaluateAt(x).V, x0, 1e-4);
    const dMdx = diffCentral((x) => sAll.evaluateAt(x).M, x0, 1e-4);
    const dw2 = diffSecond((x) => sAll.evaluateAt(x).w, x0, 1e-4);
    assert.ok(approxEqual(dVdx, -st.q, 1e-4, 1e-6));
    assert.ok(approxEqual(dMdx, st.V, 1e-4, 1e-6));
    assert.ok(approxEqual(sAll.EI * dw2, st.M, 1e-2, 1e-5));
  });

  it('computes cross-section properties, diagram samples, steps, and rejects unstable beams', () => {
    const rect = sectionProperties({ type: 'rect', b: 0.1, h: 0.2 });
    assert.ok(approxEqual(rect.I, (0.1 * 0.2 ** 3) / 12, 1e-15));
    assert.ok(approxEqual(rect.c, 0.1, 1e-15));
    assert.ok(approxEqual(maxBendingStress(10e3, rect.I, rect.c), 15e6, 1e-6));

    const circ = sectionProperties({ type: 'circle', d: 0.1 });
    assert.ok(approxEqual(circ.I, (Math.PI * 0.1 ** 4) / 64, 1e-15));

    const hollow = sectionProperties({ type: 'hollow-circle', D: 0.12, d: 0.08 });
    assert.ok(approxEqual(hollow.I, (Math.PI * (0.12 ** 4 - 0.08 ** 4)) / 64, 1e-15));

    const ibeam = sectionProperties({ type: 'i-beam', B: 0.12, H: 0.2, tw: 0.01, tf: 0.015 });
    assert.ok(approxEqual(ibeam.I, (0.12 * 0.2 ** 3 - 0.11 * 0.17 ** 3) / 12, 1e-15));

    // All presets solve cleanly with tiny equilibrium residuals and non-empty steps & samples
    for (const preset of BEAM_PRESETS) {
      const sol = solveBeam(preset);
      assert.ok(Math.abs(sol.equilibriumResiduals.sumFy) < 1e-8);
      assert.ok(Math.abs(sol.equilibriumResiduals.sumM0) < 1e-8);
      const sampled = sampleBeamDiagrams(sol, 20);
      assert.ok(sampled.xVM.length > 10 && sampled.xSmooth.length > 10);
      assert.equal(sampled.V[0], 0);
      assert.equal(sampled.V[sampled.V.length - 1], 0);
      const steps = buildBeamSteps(sol);
      assert.ok(steps.length >= 5);
    }

    // Unstable / invalid configurations throw RangeError
    assert.throws(() => solveBeam({ L: 6, supports: [{ type: 'pin', x: 0 }], loads: [] }), RangeError);
    assert.throws(() => solveBeam({ L: 6, supports: [{ type: 'pin', x: 2 }, { type: 'roller', x: 2 }], loads: [] }), RangeError);
    assert.throws(() => solveBeam({ L: -2, supports: [{ type: 'fixed', x: 0 }], loads: [] }), RangeError);
  });

  it('generates 10 deterministic practice problems with verified answers and Hebrew solutions', () => {
    const setA = generateBeamProblems(1234);
    const setB = generateBeamProblems(1234);
    const setC = generateBeamProblems(9876);

    assert.ok(setA.length >= 8, `Expected >= 8 practice problems, got ${setA.length}`);
    assert.equal(setA.length, 10);
    assert.deepEqual(
      setA.map((p) => p.answer),
      setB.map((p) => p.answer),
      'Same seed must generate identical answers'
    );
    assert.notDeepEqual(
      setA.map((p) => p.prompt),
      setC.map((p) => p.prompt),
      'Different seeds should vary problem instances'
    );

    for (const p of setA) {
      assert.ok(typeof p.prompt === 'string' && p.prompt.length > 20);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 1);
      if (p.type === 'number') {
        assert.ok(Number.isFinite(p.answer) && p.answer > 0, `Invalid numeric answer for ${p.id}: ${p.answer}`);
      } else {
        assert.equal(p.type, 'choice');
        assert.ok(p.choices.some((c) => c.value === p.answer));
      }
    }
  });

  it('handles skeptical edge cases: unloaded overhangs, MEMS micro-scale, pure-couple load, double roots, support loads, interior fixed & 3-span continuous', () => {
    // 1. Zero-load beam produces identically zero fields and no spurious roots
    const empty = solveBeam({
      L: 6,
      supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: 6 }],
      loads: [],
    });
    assert.equal(empty.reactions[0].Ry, 0);
    assert.equal(empty.reactions[1].Ry, 0);
    assert.equal(empty.extrema.shearZeros.length, 0);
    assert.equal(empty.extrema.momentZeros.length, 0);
    assert.equal(empty.extrema.slopeZeros.length, 0);
    assert.equal(empty.extrema.maxAbsDeflection.value, 0);

    // 2. Unloaded overhang on indeterminate propped beam must produce ZERO spurious shear/moment roots
    for (const [L, a, xP, P] of [
      [11.55, 3.1, 0.3, 17585],
      [7, 4, 1.3, 13700],
      [10, 6, 2.3, 9810],
    ]) {
      const ov = solveBeam({
        L,
        supports: [{ type: 'fixed', x: 0 }, { type: 'roller', x: a }],
        loads: [
          { type: 'point', x: xP, P },
          { type: 'distributed', x1: 0.2, x2: a - 0.1, q1: 3100, q2: 7300 },
        ],
      });
      assert.equal(ov.extrema.momentZeros.filter((z) => z > a).length, 0, `Spurious momentZero on unloaded overhang (L=${L}, a=${a})`);
      assert.equal(ov.extrema.shearZeros.filter((z) => z > a).length, 0, `Spurious shearZero on unloaded overhang (L=${L}, a=${a})`);
    }

    // 3. Micro-scale MEMS beam (L = 1e-4 m, P = 1e-9 N): scale-invariant root finding must locate exact w_max
    {
      const L = 1e-4;
      const a = 0.7 * L;
      const b = 0.3 * L;
      const P = 1e-9;
      const E = 160e9;
      const I = 1e-20;
      const EI = E * I;
      const mems = solveBeam({
        L, E, I,
        supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
        loads: [{ type: 'point', x: a, P }],
      });
      const xMaxRef = Math.sqrt((L * L - b * b) / 3);
      const wMaxRef = -(P * b * (L * L - b * b) ** 1.5) / (9 * Math.sqrt(3) * L * EI);
      assert.equal(mems.extrema.slopeZeros.length, 1);
      assert.ok(approxEqual(mems.extrema.maxAbsDeflection.x, xMaxRef, 1e-15, 1e-11));
      assert.ok(approxEqual(mems.extrema.maxAbsDeflection.value, wMaxRef, 1e-18, 1e-11));
    }

    // 4. Anti-symmetric sign-changing distributed load q(x) = q0*(1 - 2x/L): pure couple Fext=0, M0=-q0*L^2/6
    {
      const L = 6;
      const q0 = 10e3;
      const anti = solveBeam({
        L,
        supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
        loads: [{ type: 'distributed', x1: 0, x2: L, q1: q0, q2: -q0 }],
      });
      assert.ok(approxEqual(anti.Fext, 0, 1e-12));
      assert.ok(approxEqual(anti.Mext0, -(q0 * L * L) / 6, 1e-9, 1e-12));
      assert.ok(approxEqual(anti.reactions[0].Ry, (q0 * L) / 6, 1e-9, 1e-12));
      assert.ok(approxEqual(anti.reactions[1].Ry, -(q0 * L) / 6, 1e-9, 1e-12));
      // V(x) = (q0*L/6)*(1 - 6u + 6u^2) has interior min at u = 0.5 (V = -q0*L/12) and zeros at (3 +- sqrt(3))/6
      assert.ok(approxEqual(anti.extrema.minNegV.x, L / 2, 1e-11));
      assert.ok(approxEqual(anti.extrema.minNegV.value, -(q0 * L) / 12, 1e-9, 1e-12));
      assert.equal(anti.extrema.shearZeros.length, 2);
      assert.ok(approxEqual(anti.extrema.shearZeros[0], (L * (3 - Math.sqrt(3))) / 6, 1e-11));
      assert.ok(approxEqual(anti.extrema.shearZeros[1], (L * (3 + Math.sqrt(3))) / 6, 1e-11));
      assert.equal(anti.extrema.momentZeros.length, 1);
      assert.ok(approxEqual(anti.extrema.momentZeros[0], L / 2, 1e-11));
      const steps = buildBeamSteps(anti);
      assert.ok(steps[1].formula.includes('pure couple'));
    }

    // 5. Tangential double root of M(x) = -(q/2)*(x - L/2)^2 at x = L/2
    {
      const L = 6;
      const q = 12e3;
      const M0 = (q * L * L) / 8;
      const dbl = solveBeam({
        L,
        supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
        loads: [
          { type: 'distributed', x1: 0, x2: L, q1: q, q2: q },
          { type: 'moment', x: 0, M: -M0 },
          { type: 'moment', x: L, M: M0 },
        ],
      });
      assert.equal(dbl.extrema.momentZeros.length, 1);
      assert.ok(approxEqual(dbl.extrema.momentZeros[0], L / 2, 1e-8));
      assert.ok(Math.abs(dbl.evaluateAt(L / 2).M) < 1e-8);
    }

    // 6. External moment applied directly at pin support x = 0 & point load directly at x = 0
    {
      const L = 6, M0 = 18e3, E = 200e9, I = 2e-5, EI = E * I;
      const mAt0 = solveBeam({
        L, E, I,
        supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
        loads: [{ type: 'moment', x: 0, M: M0 }],
      });
      assert.ok(approxEqual(mAt0.reactions[0].Ry, -M0 / L, 1e-9, 1e-12));
      assert.ok(approxEqual(mAt0.reactions[1].Ry, M0 / L, 1e-9, 1e-12));
      assert.ok(approxEqual(mAt0.evaluateAt(0, 'right').M, M0, 1e-9, 1e-12));
      assert.ok(approxEqual(mAt0.evaluateAt(0).theta, -(M0 * L) / (3 * EI), 1e-14, 1e-12));
      assert.ok(approxEqual(mAt0.evaluateAt(L).theta, (M0 * L) / (6 * EI), 1e-14, 1e-12));

      const pAt0 = solveBeam({
        L, E, I,
        supports: [{ type: 'pin', x: 0 }, { type: 'roller', x: L }],
        loads: [{ type: 'point', x: 0, P: 15e3 }],
      });
      assert.ok(approxEqual(pAt0.reactions[0].Ry, 15e3, 1e-9, 1e-12));
      assert.equal(pAt0.reactions[1].Ry, 0);
      assert.ok(Math.abs(pAt0.evaluateAt(L / 2).w) < 1e-15);
    }

    // 7. Interior fixed support decouples beam into two exact cantilevers
    {
      const a = 2.5, b = 3.5, L = a + b, P1 = 12e3, P2 = 8e3, E = 200e9, I = 3e-5, EI = E * I;
      const dblCant = solveBeam({
        L, E, I,
        supports: [{ type: 'fixed', x: a }],
        loads: [{ type: 'point', x: 0, P: P1 }, { type: 'point', x: L, P: P2 }],
      });
      assert.ok(approxEqual(dblCant.reactions[0].Ry, P1 + P2, 1e-9, 1e-12));
      assert.ok(approxEqual(dblCant.reactions[0].Mr, P2 * b - P1 * a, 1e-9, 1e-12));
      assert.ok(approxEqual(dblCant.evaluateAt(0).w, -(P1 * a ** 3) / (3 * EI), 1e-14, 1e-12));
      assert.ok(approxEqual(dblCant.evaluateAt(L).w, -(P2 * b ** 3) / (3 * EI), 1e-14, 1e-12));
      assert.ok(Math.abs(dblCant.evaluateAt(a).w) < 1e-15);
      assert.ok(Math.abs(dblCant.evaluateAt(a).theta) < 1e-15);
    }

    // 8. 3-span equal continuous beam (4 supports, indeterminacy = 2): exact 3-moment theorem
    {
      const a = 4, q = 10e3;
      const cont3 = solveBeam({
        L: 3 * a,
        supports: [
          { type: 'pin', x: 0 },
          { type: 'roller', x: a },
          { type: 'roller', x: 2 * a },
          { type: 'roller', x: 3 * a },
        ],
        loads: [{ type: 'distributed', x1: 0, x2: 3 * a, q1: q, q2: q }],
      });
      assert.equal(cont3.indeterminacy, 2);
      assert.ok(approxEqual(cont3.reactions[0].Ry, 0.4 * q * a, 1e-8, 1e-11));
      assert.ok(approxEqual(cont3.reactions[1].Ry, 1.1 * q * a, 1e-8, 1e-11));
      assert.ok(approxEqual(cont3.reactions[2].Ry, 1.1 * q * a, 1e-8, 1e-11));
      assert.ok(approxEqual(cont3.reactions[3].Ry, 0.4 * q * a, 1e-8, 1e-11));
      assert.ok(approxEqual(cont3.evaluateAt(a).M, -(q * a * a) / 10, 1e-8, 1e-11));
      assert.ok(approxEqual(cont3.evaluateAt(2 * a).M, -(q * a * a) / 10, 1e-8, 1e-11));
    }

    // 9. Unsorted supports get left-to-right default labels A, B and ultra-narrow dist load is dropped cleanly
    {
      const unsorted = solveBeam({
        L: 6,
        supports: [{ type: 'roller', x: 6 }, { type: 'pin', x: 0 }],
        loads: [
          { type: 'point', x: 2, P: 12e3 },
          { type: 'distributed', x1: 3, x2: 3 + 5e-12 * 6, q1: 1e12, q2: 1e12 },
        ],
      });
      assert.equal(unsorted.reactions[0].label, 'A');
      assert.equal(unsorted.reactions[1].label, 'B');
      assert.equal(unsorted.loads.length, 1);
      assert.ok(approxEqual(unsorted.reactions[0].Ry, 8e3, 1e-9, 1e-12));
    }

    // 10. Invalid section/stress/beam inputs throw RangeError
    assert.throws(() => sectionProperties({ type: 'i-beam', B: 0.1, H: 0.2, tw: 0.12, tf: 0.01 }), RangeError);
    assert.throws(() => sectionProperties({ type: 'i-beam', B: 0.1, H: 0.2, tw: 0.01, tf: 0.1 }), RangeError);
    assert.throws(() => sectionProperties({ type: 'hollow-circle', D: 0.1, d: 0.1 }), RangeError);
    assert.throws(() => maxBendingStress(10e3, 0, 0.1), RangeError);
    assert.throws(() => solveBeam({ L: 6, E: 0, I: 1e-5, supports: [{ type: 'fixed', x: 0 }] }), RangeError);
    assert.throws(() => solveBeam({ L: 6, supports: [{ type: 'fixed', x: 0 }], loads: [{ type: 'point', x: 7, P: 1e3 }] }), RangeError);
  });
});
