import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual, factorial } from '../src/core/math.js';
import { complex, fromPolar, cSub, cMul, cDiv, cAbs, cExp, cSin, cPow, cInv, cApproxEqual, C_ZERO, C_ONE, C_I } from '../src/core/complex.js';
import {
  CONFORMAL_MAPS,
  RESIDUE_PRESETS,
  CONTOUR_PRESETS,
  LAURENT_PRESETS,
  evalConformalMap,
  verifyCauchyRiemann,
  joukowskyAirfoilCurve,
  generateConformalGrid,
  computeResidueCauchy,
  classifySingularity,
  analyzeRationalSingularities,
  exactExpPoleResidue,
  analyzeResiduePreset,
  buildContour,
  evaluateContourIntegral,
  realTrigIntegralRef,
  realJordanIntegralRef,
  computeAnnuli,
  computeLaurentSeries,
  solveLaurentPreset,
  buildConformalSteps,
  buildResidueSteps,
  buildContourSteps,
  buildLaurentSteps,
} from '../src/core/complex-analysis.js';
import { generateComplexProblems } from '../src/modules/complex/practice.js';

describe('src/core/complex-analysis — independent analytic verification', () => {
  it('verifies conformal maps, analytic derivatives, Cauchy-Riemann equations, Möbius Cayley map & Joukowsky flat-plate/airfoil', () => {
    // 1. Joukowsky map w = z + 1/z maps the unit circle |z| = 1 onto the real segment [-2, 2]
    const foilFlat = joukowskyAirfoilCurve({ c: 1.0, muX: 0, muY: 0, samples: 180 });
    let maxFlatErr = 0;
    for (let i = 0; i <= 180; i++) {
      const theta = (2 * Math.PI * i) / 180;
      const wRef = complex(2 * Math.cos(theta), 0);
      maxFlatErr = Math.max(maxFlatErr, cAbs(cSub(foilFlat.wAirfoil[i], wRef)));
    }
    assert.ok(maxFlatErr < 1e-14, `Expected Joukowsky unit circle -> [-2,2] error < 1e-14, got ${maxFlatErr}`);
    assert.ok(approxEqual(foilFlat.chord, 4.0, 1e-12, 1e-12));
    assert.ok(foilFlat.maxThickness < 1e-14);

    // Offset Joukowsky airfoil passes through sharp trailing-edge cusp w = +2c
    const foil = joukowskyAirfoilCurve({ c: 1.5, muX: -0.15, muY: 0.18, samples: 240 });
    assert.ok(foil.maxThickness > 0.2, 'Cambered airfoil should have positive thickness');
    const te = evalConformalMap('joukowsky', complex(1.5, 0), { c: 1.5 });
    assert.ok(cApproxEqual(te.w, complex(3.0, 0), 1e-14));
    assert.equal(te.isConformal, false, 'z = c is a critical point (f\'(c) = 0) creating the trailing-edge cusp');

    // 2. Möbius Cayley transform w = (z - i) / (z + i):
    //    - maps every point on the real axis onto the unit circle |w| = 1
    //    - maps z = i to w = 0 and upper half-plane (Im z > 0) into open unit disk |w| < 1
    for (const x of [-5, -1, 0, 1, 3.7]) {
      const res = evalConformalMap('mobius', complex(x, 0));
      assert.ok(approxEqual(cAbs(res.w), 1, 1e-14, 1e-14), `Real axis x=${x} must map to |w|=1`);
    }
    const cayleyI = evalConformalMap('mobius', C_I);
    assert.ok(cApproxEqual(cayleyI.w, C_ZERO, 1e-14));
    assert.ok(cApproxEqual(cayleyI.dw, complex(0, -0.5), 1e-14)); // (ad-bc)/(i+i)^2 = 2i / (-4) = -0.5i
    assert.ok(cAbs(evalConformalMap('mobius', complex(1.4, 2.3)).w) < 1);

    // Degenerate Möbius ad - bc = 0 must throw
    assert.throws(() => evalConformalMap('mobius', C_ONE, { aRe: 2, aIm: 0, bRe: 4, bIm: 0, cRe: 1, cIm: 0, dRe: 2, dIm: 0 }));

    // 3. Cauchy-Riemann equations & Jacobian J = |f'(z)|^2 across every elementary conformal map
    const probe = complex(1.1, 0.7);
    for (const m of CONFORMAL_MAPS) {
      const ev = evalConformalMap(m.id, probe);
      const cr = verifyCauchyRiemann(m.id, probe);
      assert.equal(ev.isConformal, true, `Map ${m.id} should be conformal at ${probe.re}+${probe.im}i`);
      assert.ok(cr.maxResidual < 1e-10, `Cauchy-Riemann residual for ${m.id} too large: ${cr.maxResidual}`);
      assert.ok(cr.jacobianError < 1e-9, `Jacobian vs |f'|^2 mismatch for ${m.id}: ${cr.jacobianError}`);
    }

    // 4. Local angle preservation check on w = z^2 at z0 = 3 + 4i: f'(z0) = 6 + 8i => |f'| = 10
    const z2Ev = evalConformalMap('z2', complex(3, 4));
    assert.ok(approxEqual(z2Ev.scaleFactor, 10, 1e-14, 1e-14));
    assert.ok(approxEqual(z2Ev.rotationRad, Math.atan2(4, 3), 1e-14, 1e-14));

    // Grid generator runs cleanly for cartesian, polar, and airfoil domains
    const gCart = generateConformalGrid('exp', { domainType: 'cartesian', nLines: 5, samplesPerLine: 30 });
    assert.equal(gCart.familyA.length, 5);
    assert.equal(gCart.familyB.length, 5);
    const gFoil = generateConformalGrid('joukowsky', { domainType: 'airfoil', morphT: 0.5 });
    assert.ok(gFoil.airfoil && gFoil.special.length === 1);
  });

  it('classifies isolated singularities and computes exact residues (removable, poles of order m, essential)', () => {
    // 1. Validation ledger reference case: Res(e^z / z^3, 0) = 1 / 2! = 0.5
    const fExpZ3 = (z) => cDiv(cExp(z), cPow(z, 3));
    const resCauchy = computeResidueCauchy(fExpZ3, C_ZERO, { radius: 0.5, panels: 128 });
    assert.ok(cAbs(cSub(resCauchy, complex(0.5, 0))) < 1e-14, `Res(e^z/z^3, 0) error: ${cAbs(cSub(resCauchy, complex(0.5, 0)))}`);

    const clExpZ3 = classifySingularity(fExpZ3, C_ZERO);
    assert.equal(clExpZ3.type, 'pole');
    assert.equal(clExpZ3.order, 3);
    assert.ok(cAbs(cSub(clExpZ3.residue, complex(0.5, 0))) < 1e-13);

    // 2. Parametric pole of order m: Res(e^(az)/(z-z0)^m, z0) = a^(m-1) e^(a*z0) / (m-1)!
    for (const { a, z0, m } of [
      { a: 2, z0: complex(1, 0), m: 1 },
      { a: 3, z0: complex(0, 1), m: 2 },
      { a: -2, z0: complex(0.5, -0.5), m: 4 },
    ]) {
      const f = (z) => cDiv(cExp(cMul(complex(a, 0), z)), cPow(cSub(z, z0), m));
      const exact = exactExpPoleResidue(a, z0, m);
      const num = computeResidueCauchy(f, z0, { radius: 0.4, panels: 160 });
      const err = cAbs(cSub(num, exact)) / Math.max(1, cAbs(exact));
      assert.ok(err < 1e-12, `Order-${m} pole residue rel err too large: ${err}`);
    }

    // 3. Removable singularity: sin(z)/z at z = 0 => limit = 1, Res = 0
    const clRem = classifySingularity((z) => cDiv(cSin(z), z), C_ZERO);
    assert.equal(clRem.type, 'removable');
    assert.equal(clRem.order, 0);
    assert.ok(cApproxEqual(clRem.residue, C_ZERO, 1e-13));
    assert.ok(cApproxEqual(clRem.limitValue, C_ONE, 1e-13));

    // 4. Essential singularities: e^(1/z) => Res = 1; z^2 e^(1/z) => Res = 1/3! = 1/6
    const clEss1 = classifySingularity((z) => cExp(cInv(z)), C_ZERO);
    assert.equal(clEss1.type, 'essential');
    assert.ok(cAbs(cSub(clEss1.residue, C_ONE)) < 1e-13);

    const clEss2 = classifySingularity((z) => cMul(cMul(z, z), cExp(cInv(z))), C_ZERO);
    assert.equal(clEss2.type, 'essential');
    assert.ok(cAbs(cSub(clEss2.residue, complex(1 / 6, 0))) < 1e-13);

    // 5. Rational function with double pole + simple pole: (z^2 + 1) / [(z - 1)^2 (z + 1)]
    //    Partial fractions: (z^2+1)/[(z-1)^2(z+1)] = 1/(z-1)^2 + 1/[2(z-1)] + 1/[2(z+1)]
    //    => Res(1) = 1/2 (order 2), Res(-1) = 1/2 (order 1), sum = 1
    const rat = analyzeRationalSingularities([1, 0, 1], [1, -1, -1, 1]);
    assert.equal(rat.singularities.length, 2);
    const pNeg1 = rat.singularities.find((s) => Math.abs(s.z0.re + 1) < 1e-5);
    const pPos1 = rat.singularities.find((s) => Math.abs(s.z0.re - 1) < 1e-5);
    assert.equal(pNeg1.order, 1);
    assert.equal(pPos1.order, 2);
    assert.ok(cAbs(cSub(pNeg1.residue, complex(0.5, 0))) < 1e-12);
    assert.ok(cAbs(cSub(pPos1.residue, complex(0.5, 0))) < 1e-12);
    assert.ok(cAbs(cSub(rat.sumResidues, C_ONE)) < 1e-12);

    // 6. Rational function with removable cancellation: (z^2 - 1)/(z - 1) => removable at z = 1, lim = 2
    const ratRem = analyzeRationalSingularities([1, 0, -1], [1, -1]);
    assert.equal(ratRem.singularities[0].type, 'removable');
    assert.ok(cApproxEqual(ratRem.singularities[0].limitValue, complex(2, 0), 1e-12));
  });

  it('verifies Cauchy Residue Theorem across circle, rectangle, semicircle, ellipse & real integrals', () => {
    // 1. Radius sweep on 1 / [(z-1)(z-3)] (poles at z=1 with Res=-1/2 and z=3 with Res=+1/2)
    //    R = 0.5 -> 0 poles inside -> I = 0
    const rSmall = evaluateContourIntegral({ presetId: 'two-poles-split', contour: { type: 'circle', cx: 0, cy: 0, r: 0.5, orientation: 1 } });
    assert.equal(rSmall.insidePoles.length, 0);
    assert.ok(cAbs(rSmall.numericValue) < 1e-13);
    assert.ok(rSmall.discrepancy < 1e-13);

    //    R = 2.0 -> only z=1 inside -> I = 2πi * (-1/2) = -πi
    const rMid = evaluateContourIntegral({ presetId: 'two-poles-split', contour: { type: 'circle', cx: 0, cy: 0, r: 2.0, orientation: 1 } });
    assert.equal(rMid.insidePoles.length, 1);
    assert.ok(cAbs(cSub(rMid.numericValue, complex(0, -Math.PI))) < 1e-12);
    assert.ok(rMid.discrepancy < 1e-12);

    //    CW orientation reverses sign -> +πi
    const rMidCW = evaluateContourIntegral({ presetId: 'two-poles-split', contour: { type: 'circle', cx: 0, cy: 0, r: 2.0, orientation: -1 } });
    assert.ok(cAbs(cSub(rMidCW.numericValue, complex(0, Math.PI))) < 1e-12);

    //    R = 4.5 -> both poles inside -> sum of residues = 0 -> I = 0!
    const rBig = evaluateContourIntegral({ presetId: 'two-poles-split', contour: { type: 'circle', cx: 0, cy: 0, r: 4.5, orientation: 1 } });
    assert.equal(rBig.insidePoles.length, 2);
    assert.ok(cAbs(rBig.numericValue) < 1e-12);
    assert.ok(rBig.discrepancy < 1e-12);

    //    Pole on boundary (R = 1.0) must be flagged cleanly
    const rOn = evaluateContourIntegral({ presetId: 'two-poles-split', contour: { type: 'circle', cx: 0, cy: 0, r: 1.0, orientation: 1 } });
    assert.equal(rOn.hasBoundaryPole, true);
    assert.equal(rOn.boundaryPoles.length, 1);

    // 2. Rectangle & ellipse contours enclosing z = 1 for e^z/(z-1) => 2πi·e
    const targetCauchy = complex(0, 2 * Math.PI * Math.E);
    const rectRes = evaluateContourIntegral({
      presetId: 'cauchy-exp',
      contour: { type: 'rectangle', x1: -1, x2: 2.5, y1: -1.5, y2: 1.5, orientation: 1 },
    });
    assert.ok(cAbs(cSub(rectRes.numericValue, targetCauchy)) < 1e-11);
    assert.ok(rectRes.discrepancy < 1e-11);

    const ellRes = evaluateContourIntegral({
      presetId: 'cauchy-exp',
      contour: { type: 'ellipse', cx: 0.5, cy: 0, rx: 2.2, ry: 1.2, orientation: 1 },
    });
    assert.ok(cAbs(cSub(ellRes.numericValue, targetCauchy)) < 1e-12);
    assert.ok(ellRes.discrepancy < 1e-12);

    // 3. Real improper integral ∫_{-∞}^{∞} dx / (x² + a²) = π / a via upper semicircle
    const semiRes = evaluateContourIntegral({
      presetId: 'improper-real',
      params: { a: 2.0 },
      contour: { type: 'semicircle', cx: 0, cy: 0, r: 4.0, orientation: 1 },
    });
    assert.equal(semiRes.insidePoles.length, 1);
    assert.ok(cAbs(cSub(semiRes.residueValue, complex(Math.PI / 2, 0))) < 1e-13);
    assert.ok(semiRes.discrepancy < 1e-11);

    // 4. Jordan's Lemma Fourier integral ∫_{-∞}^{∞} cos(ωx)/(x² + a²) dx = (π/a) e^(-ωa)
    const jordRes = evaluateContourIntegral({
      presetId: 'jordan-fourier',
      params: { a: 1.5, omega: 1.2 },
      contour: { type: 'semicircle', cx: 0, cy: 0, r: 4.5, orientation: 1 },
    });
    const jordExact = realJordanIntegralRef(1.5, 1.2);
    assert.ok(cAbs(cSub(jordRes.residueValue, complex(jordExact, 0))) < 1e-13);
    assert.ok(jordRes.discrepancy < 1e-11);

    // 5. Trigonometric integral on |z| = 1: ∫_0^{2π} dθ / (5 + 3 cos θ) = 2π / √(25 - 9) = π / 2
    const trigRes = evaluateContourIntegral({
      presetId: 'trig-unit-circle',
      params: { a: 5, b: 3 },
      contour: { type: 'circle', cx: 0, cy: 0, r: 1.0, orientation: 1 },
    });
    const trigExact = realTrigIntegralRef(5, 3);
    assert.ok(approxEqual(trigExact, Math.PI / 2, 1e-14, 1e-14));
    assert.ok(cAbs(cSub(trigRes.numericValue, complex(trigExact, 0))) < 1e-13);
    assert.ok(trigRes.discrepancy < 1e-13);
  });

  it('verifies Laurent series coefficients across all 3 convergence annuli against exact geometric formulas', () => {
    // f(z) = 1 / [(z - 1)(z - 2)] = 1/(z - 2) - 1/(z - 1) centered at z0 = 0
    // Region 0 (|z| < 1):      a_n = 1 - 2^(-(n+1)) for n >= 0; 0 for n < 0
    // Region 1 (1 < |z| < 2):  a_n = -1 for n <= -1;  -2^(-(n+1)) for n >= 0
    // Region 2 (|z| > 2):      a_n = 2^(-n-1) - 1 for n <= -2; 0 for n >= -1
    const f = (z) => cDiv(C_ONE, cMul(complex(z.re - 1, z.im), complex(z.re - 2, z.im)));
    const annuli = computeAnnuli(C_ZERO, [{ z0: complex(1, 0) }, { z0: complex(2, 0) }]);
    assert.equal(annuli.length, 3);
    assert.equal(annuli[0].rIn, 0);
    assert.ok(approxEqual(annuli[0].rOut, 1, 1e-12));
    assert.ok(approxEqual(annuli[1].rIn, 1, 1e-12));
    assert.ok(approxEqual(annuli[1].rOut, 2, 1e-12));
    assert.ok(approxEqual(annuli[2].rIn, 2, 1e-12));
    assert.equal(annuli[2].rOut, Infinity);

    // Region 0: |z| < 1 (Taylor)
    const s0 = computeLaurentSeries(f, C_ZERO, { rIn: 0, rOut: 1, nMin: -5, nMax: 5 });
    for (const c of s0.coeffs) {
      const ref = c.n < 0 ? 0 : 1 - 2 ** -(c.n + 1);
      assert.ok(cAbs(cSub(c.value, complex(ref, 0))) < 1e-12, `Region 0 a_${c.n}: got ${c.value.re}, ref ${ref}`);
    }

    // Region 1: 1 < |z| < 2 (Two-sided Laurent)
    const s1 = computeLaurentSeries(f, C_ZERO, { rIn: 1, rOut: 2, nMin: -5, nMax: 5 });
    for (const c of s1.coeffs) {
      const ref = c.n < 0 ? -1 : -(2 ** -(c.n + 1));
      assert.ok(cAbs(cSub(c.value, complex(ref, 0))) < 1e-12, `Region 1 a_${c.n}: got ${c.value.re}, ref ${ref}`);
    }

    // Region 2: |z| > 2 (Principal-only)
    const s2 = computeLaurentSeries(f, C_ZERO, { rIn: 2, rOut: Infinity, nMin: -5, nMax: 5 });
    for (const c of s2.coeffs) {
      const ref = c.n <= -2 ? 2 ** (-c.n - 1) - 1 : 0;
      assert.ok(cAbs(cSub(c.value, complex(ref, 0))) < 1e-11, `Region 2 a_${c.n}: got ${c.value.re}, ref ${ref}`);
    }

    // Shifted center z0 = 1 for f(z) = 1/[z(z-2)] = 1/[(u+1)(u-1)] = 1/(u^2 - 1) where u = z - 1:
    // For |u| < 1: -1 - u^2 - u^4 - ... (a_{2k} = -1 for k>=0, odd = 0)
    // For |u| > 1: u^-2 + u^-4 + ... (a_{-2k} = +1 for k>=1, rest = 0)
    const solShiftIn = solveLaurentPreset({ presetId: 'shifted-poles', z0: C_ONE, annulusIdx: 0, nMin: -4, nMax: 4 });
    assert.ok(approxEqual(solShiftIn.series.coeffMap.get(0).re, -1, 1e-12));
    assert.ok(approxEqual(solShiftIn.series.coeffMap.get(2).re, -1, 1e-12));
    assert.ok(Math.abs(solShiftIn.series.coeffMap.get(1).re) < 1e-12);
    assert.ok(Math.abs(solShiftIn.series.coeffMap.get(-1).re) < 1e-12);

    const solShiftOut = solveLaurentPreset({ presetId: 'shifted-poles', z0: C_ONE, annulusIdx: 1, nMin: -4, nMax: 4 });
    assert.ok(approxEqual(solShiftOut.series.coeffMap.get(-2).re, 1, 1e-12));
    assert.ok(approxEqual(solShiftOut.series.coeffMap.get(-4).re, 1, 1e-11));
    assert.ok(Math.abs(solShiftOut.series.coeffMap.get(0).re) < 1e-12);

    // Essential singularity e^(1/z): a_n = 1 / (-n)! for n <= 0, 0 for n > 0
    const solEss = solveLaurentPreset({ presetId: 'essential-exp', z0: C_ZERO, nMin: -5, nMax: 3 });
    for (const c of solEss.series.coeffs) {
      const ref = c.n <= 0 ? 1 / factorial(-c.n) : 0;
      assert.ok(cAbs(cSub(c.value, complex(ref, 0))) < 1e-12, `e^(1/z) a_${c.n} mismatch`);
    }
  });

  it('solves all presets cleanly, builds Hebrew steps, and generates 10 deterministic practice problems', () => {
    // All residue presets
    for (const pr of RESIDUE_PRESETS) {
      const res = analyzeResiduePreset(pr.id);
      assert.ok(res.singularities.length >= 1, `Preset ${pr.id} should find >= 1 singularity`);
      const steps = buildResidueSteps(res);
      assert.ok(steps.length >= 3);
    }

    // All contour presets
    for (const pr of CONTOUR_PRESETS) {
      const res = evaluateContourIntegral({ presetId: pr.id });
      assert.equal(res.hasBoundaryPole, false, `Default contour for ${pr.id} should not hit a pole`);
      assert.ok(res.discrepancy < 1e-9, `Preset ${pr.id} contour discrepancy too large: ${res.discrepancy}`);
      const steps = buildContourSteps(res);
      assert.ok(steps.length >= 4);
    }

    // All Laurent presets
    for (const pr of LAURENT_PRESETS) {
      const res = solveLaurentPreset({ presetId: pr.id, z0: complex(pr.defaultZ0.re, pr.defaultZ0.im) });
      assert.ok(res.annuli.length >= 1);
      assert.ok(Number.isFinite(res.approximation.maxErr));
      const steps = buildLaurentSteps(res);
      assert.ok(steps.length >= 3);
    }

    // Conformal steps
    const z0 = complex(1.1, 0.7);
    const ev = evalConformalMap('joukowsky', z0);
    const cr = verifyCauchyRiemann('joukowsky', z0);
    assert.ok(buildConformalSteps('joukowsky', z0, { c: 1, muX: -0.1, muY: 0.1 }, ev, cr).length >= 4);

    // Practice problem bank: 10 deterministic problems, verified finite answers & Hebrew steps
    const setA = generateComplexProblems(2026);
    const setB = generateComplexProblems(2026);
    const setC = generateComplexProblems(777);
    assert.equal(setA.length, 10);
    assert.deepEqual(
      setA.map((p) => ({ id: p.id, answer: p.answer })),
      setB.map((p) => ({ id: p.id, answer: p.answer })),
      'Same seed must produce identical problem sets'
    );
    assert.notDeepEqual(
      setA.map((p) => p.answer),
      setC.map((p) => p.answer),
      'Different seeds must vary generated problems'
    );

    for (const p of setA) {
      assert.ok(p.prompt && p.prompt.length > 15);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 1);
      if (p.type === 'number') {
        assert.ok(Number.isFinite(p.answer), `Problem ${p.id} numeric answer must be finite`);
      } else {
        assert.equal(p.type, 'choice');
        assert.ok(p.choices.some((c) => c.value === p.answer));
      }
    }

    // Guard invalid inputs
    assert.throws(() => buildContour({ type: 'unknown' }));
    assert.throws(() => realTrigIntegralRef(3, 5));
    assert.throws(() => analyzeRationalSingularities([1], [0]));
  });

  it('handles skeptical edge cases: high-order/close/zero rational singularities, small-coeff essential classification, near-boundary contour quadrature, small-a trig integral, micro-scale/removable Laurent series & practice pole integrity', () => {
    // X1: High-order pole 1/(z-10)^4 must stay a single order-4 pole with exact residue 0
    const rQuad = analyzeRationalSingularities([1], [1, -40, 600, -4000, 10000]);
    assert.equal(rQuad.singularities.length, 1);
    assert.equal(rQuad.singularities[0].order, 4);
    assert.ok(cAbs(cSub(rQuad.singularities[0].z0, complex(10, 0))) < 1e-11);
    assert.ok(cAbs(rQuad.sumResidues) < 1e-12);

    // Close distinct simple poles 1/[(z-1)(z-1.0005)] must NOT be falsely merged
    const rClose = analyzeRationalSingularities([1], [1, -2.0005, 1.0005]);
    assert.equal(rClose.singularities.length, 2);
    assert.equal(rClose.singularities[0].order, 1);
    assert.equal(rClose.singularities[1].order, 1);
    assert.ok(approxEqual(rClose.singularities[0].residue.re, -2000, 1e-5, 1e-8));
    assert.ok(approxEqual(rClose.singularities[1].residue.re, 2000, 1e-5, 1e-8));

    // Identically zero rational function 0/(z-1) has removable singularity with limit 0 and residue 0
    const rZero = analyzeRationalSingularities([0], [1, -1]);
    assert.equal(rZero.singularities.length, 1);
    assert.equal(rZero.singularities[0].type, 'removable');
    assert.ok(cApproxEqual(rZero.singularities[0].limitValue, C_ZERO, 1e-14));
    assert.ok(cApproxEqual(rZero.singularities[0].residue, C_ZERO, 1e-14));

    // X2: Shrinking-radius growth test catches tiny-coeff essential singularities while preserving high-order poles
    assert.equal(classifySingularity((z) => cExp(cDiv(complex(0.01, 0), z)), C_ZERO).type, 'essential');
    assert.equal(classifySingularity((z) => cExp(cDiv(complex(0.1, 0), z)), C_ZERO).type, 'essential');
    assert.equal(classifySingularity((z) => cSin(cDiv(complex(0.01, 0), z)), C_ZERO).type, 'essential');
    const clPole7 = classifySingularity((z) => cDiv(C_ONE, cPow(z, 7)), C_ZERO, { maxOrder: 8 });
    assert.equal(clPole7.type, 'pole');
    assert.equal(clPole7.order, 7);

    // X3: Near-boundary contour (pole at z = 1, circle R = 1.01) adapts panels to reach machine accuracy
    const nearBoundary = evaluateContourIntegral({
      presetId: 'two-poles-split',
      contour: { type: 'circle', cx: 0, cy: 0, r: 1.01, orientation: 1 },
    });
    assert.equal(nearBoundary.hasBoundaryPole, false);
    assert.ok(nearBoundary.discrepancy < 1e-11, `Expected near-boundary discrepancy < 1e-11, got ${nearBoundary.discrepancy}`);

    // X4: trig-unit-circle allows valid a <= 1.1 whenever a > |b| (e.g. a = 1, b = 0.5 => 4π/√3)
    const trigSmall = evaluateContourIntegral({
      presetId: 'trig-unit-circle',
      params: { a: 1, b: 0.5 },
      contour: { type: 'circle', cx: 0, cy: 0, r: 1.0, orientation: 1 },
    });
    const trigSmallExact = realTrigIntegralRef(1, 0.5);
    assert.ok(Math.abs(trigSmall.numericValue.re - trigSmallExact) < 1e-12);
    assert.ok(trigSmall.discrepancy < 1e-12);

    // X5: Relative Laurent DFT zero threshold preserves small nonzero coefficients & computeAnnuli skips removable poles
    const sSmall = computeLaurentSeries((z) => cDiv(complex(1e-10, 0), cSub(z, complex(2, 0))), C_ZERO, {
      rIn: 0,
      rOut: 2,
      rho: 1,
      nMin: 0,
      nMax: 5,
    });
    assert.ok(approxEqual(sSmall.coeffMap.get(0).re, -0.5e-10, 0, 1e-12));
    assert.ok(approxEqual(sSmall.coeffMap.get(5).re, -1e-10 / 64, 0, 1e-12));

    const laur100 = computeLaurentSeries((z) => cDiv(C_ONE, cSub(z, complex(100, 0))), C_ZERO, {
      rIn: 0,
      rOut: 100,
      rho: 1,
      nMin: 0,
      nMax: 6,
    });
    assert.ok(Math.abs(laur100.coeffMap.get(6).re - -1e-14) < 1e-16);

    const laurRem = solveLaurentPreset({
      presetId: 'custom-rational',
      params: { num: [1, 0, -1], den: [1, -1] },
      z0: C_ZERO,
    });
    assert.equal(laurRem.annuli.length, 1);
    assert.ok(approxEqual(laurRem.series.coeffMap.get(0).re, 1, 1e-12));
    assert.ok(approxEqual(laurRem.series.coeffMap.get(1).re, 1, 1e-12));

    // X6: Practice Problems 4 & 7 never cancel their target simple pole into a removable singularity
    for (let s = 1; s <= 150; s++) {
      const probs = generateComplexProblems(s);
      assert.ok(Math.abs(probs[3].answer) > 1e-9, `Seed ${s}: Problem 4 target pole became removable`);
      assert.ok(Math.abs(probs[6].answer) > 1e-9, `Seed ${s}: Problem 7 inside pole became removable`);
    }
  });
});
