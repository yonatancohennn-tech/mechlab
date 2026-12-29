import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual, DEG_TO_RAD } from '../src/core/math.js';
import { cAbs, cSub, complex } from '../src/core/complex.js';
import {
  vecDot,
  vecNorm,
  matIdentity,
  matTranspose,
  matMul,
  matAdd,
  matSub,
  matScale,
  matVecMul,
  matDet,
  matNormFrob,
  qrDecompose,
} from '../src/core/linalg.js';
import {
  ELIMINATION_PRESETS,
  EIGEN_PRESETS,
  SVD_PRESETS,
  TRANSFORM_2X2_PRESETS,
  solveEliminationSystem,
  characteristicPolynomial,
  eigenDecompose,
  computeSVD,
  lowRankApprox,
  properSvd2x2,
  interpolateTransform2x2,
  analyzeTransform2x2,
  sampleTransformGeometry2x2,
  buildEliminationSteps,
  buildEigenSteps,
  buildSvdSteps,
  buildTransform2x2Steps,
} from '../src/core/linalg-module.js';
import { generateLinalgProblems } from '../src/modules/linalg/practice.js';

function rot2(deg) {
  const th = deg * DEG_TO_RAD;
  return [
    [Math.cos(th), -Math.sin(th)],
    [Math.sin(th), Math.cos(th)],
  ];
}

describe('src/core/linalg-module — independent analytic verification (Elimination, Eigen, SVD, 2x2 Animation)', () => {
  it('verifies Gaussian elimination (REF/RREF), unique/infinite/inconsistent classification & 4 Fundamental Subspaces', () => {
    // 1. Unique 3x3 system: exact x = [2, 3, -1]
    const A1 = [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ];
    const b1 = [8, -11, -3];
    const s1 = solveEliminationSystem(A1, { b: b1, mode: 'rref' });
    assert.equal(s1.status, 'unique');
    assert.equal(s1.rank, 3);
    assert.equal(s1.nullity, 0);
    assert.equal(s1.leftNullity, 0);
    assert.ok(approxEqual(s1.det, -1, 1e-12));
    assert.ok(approxEqual(s1.particularSolution[0], 2, 1e-12));
    assert.ok(approxEqual(s1.particularSolution[1], 3, 1e-12));
    assert.ok(approxEqual(s1.particularSolution[2], -1, 1e-12));
    assert.ok(s1.residualNorm < 1e-13);
    assert.ok(matNormFrob(matSub(matMul(A1, s1.inverse), matIdentity(3))) < 1e-13);
    assert.ok(s1.elim.steps.length >= 4);

    // 2. Underdetermined rank-deficient 3x4 system (Row 3 = Row 1 + 2*Row 2 -> rank 2, nullity 2, leftNullity 1)
    const A2 = [
      [1, 2, -1, 3],
      [0, 1, 2, -1],
      [1, 4, 3, 1],
    ];
    const b2 = [4, 1, 6];
    const s2 = solveEliminationSystem(A2, { b: b2, mode: 'rref' });
    assert.equal(s2.status, 'infinite');
    assert.equal(s2.rank, 2);
    assert.equal(s2.nullity, 2);
    assert.equal(s2.leftNullity, 1);
    assert.equal(s2.rank + s2.nullity, 4); // Rank-Nullity theorem
    assert.equal(s2.subspaces.columnSpace.length, 2);
    assert.equal(s2.subspaces.rowSpace.length, 2);
    assert.equal(s2.subspaces.nullSpace.length, 2);
    assert.equal(s2.subspaces.leftNullSpace.length, 1);

    // Parametric solution A*(x_p + t1*v1 + t2*v2) = b for arbitrary t1, t2
    const xParam = s2.particularSolution.map(
      (v, i) => v + 3.7 * s2.subspaces.nullSpace[0][i] - 2.3 * s2.subspaces.nullSpace[1][i]
    );
    const AxParam = matVecMul(A2, xParam);
    for (let i = 0; i < 3; i++) assert.ok(approxEqual(AxParam[i], b2[i], 1e-12));

    // Fundamental Subspace Orthogonality: C(A^T) perp N(A) and C(A) perp N(A^T)
    for (const rVec of s2.subspaces.rowSpace) {
      for (const nVec of s2.subspaces.nullSpace) {
        assert.ok(Math.abs(vecDot(rVec, nVec)) < 1e-12, 'Row space must be orthogonal to Null space');
      }
    }
    for (const cVec of s2.subspaces.columnSpace) {
      for (const lnVec of s2.subspaces.leftNullSpace) {
        assert.ok(Math.abs(vecDot(cVec, lnVec)) < 1e-12, 'Column space must be orthogonal to Left Null space');
      }
    }

    // 3. Inconsistent 3x3 system
    const A3 = [[1, 1, 1], [2, 3, 1], [3, 4, 2]];
    const b3 = [3, 5, 10];
    const s3 = solveEliminationSystem(A3, { b: b3, mode: 'rref' });
    assert.equal(s3.status, 'inconsistent');
    assert.equal(s3.particularSolution, null);
    assert.notEqual(s3.contradictionRow, null);

    // 4. Zero-pivot swap required + REF mode
    const A4 = [[0, 2, 1], [1, -2, -3], [-1, 1, 2]];
    const b4 = [4, -1, 0];
    const s4 = solveEliminationSystem(A4, { b: b4, mode: 'ref', partialPivoting: true });
    assert.equal(s4.status, 'unique');
    assert.ok(s4.elim.steps.some((st) => st.op === 'swap'), 'Expected row swap step for zero top-left pivot');
    assert.ok(s4.residualNorm < 1e-12);
  });

  it('verifies eigen-decomposition across symmetric 3-DOF modes, complex rotations, defective Jordan blocks & Cayley-Hamilton', () => {
    // 1. 3-DOF vibration stiffness matrix: exact closed-form eigenvalues 2 + sqrt(2), 2, 2 - sqrt(2)
    const K = [
      [2, -1, 0],
      [-1, 2, -1],
      [0, -1, 2],
    ];
    const eigK = eigenDecompose(K);
    assert.equal(eigK.symmetric, true);
    assert.equal(eigK.diagonalizable, true);
    assert.ok(approxEqual(eigK.eigenvalues[0].re, 2 + Math.SQRT2, 1e-12));
    assert.ok(approxEqual(eigK.eigenvalues[1].re, 2, 1e-12));
    assert.ok(approxEqual(eigK.eigenvalues[2].re, 2 - Math.SQRT2, 1e-12));
    assert.ok(eigK.reconstructionError < 1e-13);
    assert.ok(eigK.orthogonalityError < 1e-13);
    assert.ok(eigK.maxEigenpairResidual < 1e-12);

    // 2. Non-symmetric 2x2 with distinct real eigenvalues: [[4,1],[2,3]] -> lambda = 5, 2
    const eigNS = eigenDecompose([[4, 1], [2, 3]]);
    assert.equal(eigNS.symmetric, false);
    assert.equal(eigNS.allReal, true);
    assert.equal(eigNS.diagonalizable, true);
    assert.ok(approxEqual(eigNS.eigenvalues[0].re, 5, 1e-12));
    assert.ok(approxEqual(eigNS.eigenvalues[1].re, 2, 1e-12));
    assert.ok(eigNS.reconstructionError < 1e-13);

    // 3. Complex conjugate 2x2 rotation-scaling [[1,-2],[2,1]] -> lambda = 1 +/- 2i
    const eigC = eigenDecompose([[1, -2], [2, 1]]);
    assert.equal(eigC.allReal, false);
    assert.equal(eigC.diagonalizable, true);
    assert.ok(cAbs(cSub(eigC.eigenvalues[0], complex(1, 2))) < 1e-12);
    assert.ok(cAbs(cSub(eigC.eigenvalues[1], complex(1, -2))) < 1e-12);
    assert.ok(eigC.reconstructionError < 1e-12);
    assert.ok(eigC.maxEigenpairResidual < 1e-12);

    // 4. Defective 2x2 shear [[2,1],[0,2]] -> AM=2, GM=1, not diagonalizable
    const eigDef2 = eigenDecompose([[2, 1], [0, 2]]);
    assert.equal(eigDef2.diagonalizable, false);
    assert.equal(eigDef2.defective, true);
    assert.equal(eigDef2.eigenspaces.length, 1);
    assert.equal(eigDef2.eigenspaces[0].algMult, 2);
    assert.equal(eigDef2.eigenspaces[0].geomMult, 1);
    assert.ok(approxEqual(eigDef2.eigenspaces[0].value.re, 2, 1e-12));

    // 5. Defective 3x3 Jordan block [[3,1,0],[0,3,1],[0,0,3]] -> AM=3, GM=1
    const eigDef3 = eigenDecompose([[3, 1, 0], [0, 3, 1], [0, 0, 3]]);
    assert.equal(eigDef3.diagonalizable, false);
    assert.equal(eigDef3.eigenspaces[0].algMult, 3);
    assert.equal(eigDef3.eigenspaces[0].geomMult, 1);
    assert.ok(approxEqual(eigDef3.eigenspaces[0].value.re, 3, 1e-11));

    // 6. Mixed 3x3 non-symmetric (1 real + 2 complex): lambda = 3, 1 +/- 2i
    const eigMix3 = eigenDecompose([[1, -2, 0], [2, 1, 0], [0, 0, 3]]);
    assert.equal(eigMix3.diagonalizable, true);
    assert.ok(approxEqual(eigMix3.eigenvalues[0].re, 3, 1e-11));
    assert.ok(eigMix3.reconstructionError < 1e-11);
    assert.ok(eigMix3.maxEigenpairResidual < 1e-11);

    // 7. 4x4 Faddeev-LeVerrier characteristic polynomial checked by Cayley-Hamilton p(A) = 0
    const A4 = [
      [2, 1, 0, -1],
      [0, 3, 1, 2],
      [-1, 0, 1, 1],
      [1, -1, 2, 4],
    ];
    const cp = characteristicPolynomial(A4); // [1, c3, c2, c1, c0]
    const I4 = matIdentity(4);
    const A4_2 = matMul(A4, A4);
    const A4_3 = matMul(A4_2, A4);
    const A4_4 = matMul(A4_3, A4);
    const pA = matAdd(
      matAdd(matAdd(A4_4, matScale(A4_3, cp[1])), matAdd(matScale(A4_2, cp[2]), matScale(A4, cp[3]))),
      matScale(I4, cp[4])
    );
    assert.ok(matNormFrob(pA) < 1e-11, `Cayley-Hamilton residual ${matNormFrob(pA)}`);
    assert.ok(approxEqual(cp[4], matDet(A4), 1e-11)); // det(A) = (-1)^4 c0
  });

  it('verifies SVD (One-Sided Jacobi) against rotated diag(5,2), shear, rectangular, ill-conditioned, Eckart-Young & Moore-Penrose', () => {
    // 1. VALIDATION.md reference case: Q1(35 deg) * diag(5, 2) * Q2(-25 deg)^T
    const Q1 = rot2(35);
    const Q2 = rot2(-25);
    const Aref = matMul(matMul(Q1, [[5, 0], [0, 2]]), matTranspose(Q2));
    const svd1 = computeSVD(Aref);
    assert.ok(approxEqual(svd1.S[0], 5, 1e-13));
    assert.ok(approxEqual(svd1.S[1], 2, 1e-13));
    assert.ok(svd1.reconstructionError < 1e-13);
    assert.ok(svd1.orthoUError < 1e-13);
    assert.ok(svd1.orthoVError < 1e-13);
    assert.ok(approxEqual(svd1.conditionNumber, 2.5, 1e-13));

    // 2. Shear [[1, 1.5], [0, 1]]: exact analytic singular values 2 and 0.5
    const svdShear = computeSVD([[1, 1.5], [0, 1]]);
    assert.ok(approxEqual(svdShear.S[0], 2.0, 1e-13));
    assert.ok(approxEqual(svdShear.S[1], 0.5, 1e-13));
    assert.ok(svdShear.reconstructionError < 1e-13);

    // 3. Classic wide 2x3 matrix [[3,2,2],[2,3,-2]]: exact analytic singular values 5 and 3
    const Awide = [[3, 2, 2], [2, 3, -2]];
    const svdWide = computeSVD(Awide);
    assert.equal(svdWide.U.length, 2);
    assert.equal(svdWide.V.length, 3);
    assert.ok(approxEqual(svdWide.S[0], 5, 1e-12));
    assert.ok(approxEqual(svdWide.S[1], 3, 1e-12));
    assert.ok(svdWide.reconstructionError < 1e-12);
    assert.ok(svdWide.orthoUError < 1e-13);
    assert.ok(svdWide.orthoVError < 1e-13);

    // 4. Ill-conditioned 2x2: sigma1 = 1, sigma2 = 1e-9 (One-sided Jacobi avoids squaring kappa!)
    const Aill = matMul(matMul(rot2(41), [[1, 0], [0, 1e-9]]), matTranspose(rot2(-19)));
    const svdIll = computeSVD(Aill);
    assert.ok(approxEqual(svdIll.S[0], 1, 1e-13));
    assert.ok(Math.abs(svdIll.S[1] - 1e-9) / 1e-9 < 1e-6, `Small singular value rel err: ${Math.abs(svdIll.S[1] - 1e-9) / 1e-9}`);

    // 5. Tall 3x2 matrix: Moore-Penrose 4 axioms & least-squares normal equations A^T(A x_LS - b) = 0
    const Atall = [[1, 2], [2, 1], [1, -1]];
    const svdTall = computeSVD(Atall);
    const Ap = svdTall.pseudoInverse;
    assert.ok(matNormFrob(matSub(matMul(matMul(Atall, Ap), Atall), Atall)) < 1e-13, 'Penrose 1: A A+ A = A');
    assert.ok(matNormFrob(matSub(matMul(matMul(Ap, Atall), Ap), Ap)) < 1e-13, 'Penrose 2: A+ A A+ = A+');
    const AAp = matMul(Atall, Ap);
    const ApA = matMul(Ap, Atall);
    assert.ok(matNormFrob(matSub(AAp, matTranspose(AAp))) < 1e-13, 'Penrose 3: (A A+)^T = A A+');
    assert.ok(matNormFrob(matSub(ApA, matTranspose(ApA))) < 1e-13, 'Penrose 4: (A+ A)^T = A+ A');

    const bLS = [3, 5, 1];
    const xLS = matVecMul(Ap, bLS);
    const normalRes = matVecMul(matTranspose(Atall), matVecMul(Atall, xLS).map((v, i) => v - bLS[i]));
    assert.ok(vecNorm(normalRes) < 1e-13, 'Normal equations must vanish for x_LS = A+ b');

    // 6. Rank-deficient 3x3 & Eckart-Young-Mirsky theorem
    const Adef = [[1, 2, 3], [2, 5, 7], [3, 7, 10]];
    const svdDef = computeSVD(Adef);
    assert.equal(svdDef.rank, 2);
    assert.ok(svdDef.S[2] < 1e-12);
    assert.equal(svdDef.conditionNumber, Infinity);
    const a1 = lowRankApprox(svdDef, 1);
    const a2 = lowRankApprox(svdDef, 2);
    assert.ok(approxEqual(a1.spectralError, svdDef.S[1], 1e-13));
    assert.ok(approxEqual(a1.frobError, a1.theoreticFrobError, 1e-13));
    assert.ok(a2.frobError < 1e-12);

    // 7. Zero matrix edge case
    const svdZ = computeSVD([[0, 0], [0, 0]]);
    assert.equal(svdZ.rank, 0);
    assert.equal(svdZ.normFrob, 0);
  });

  it('verifies 2x2 transformation animation (Direct homotopy & exact 3-stage SVD across det>0, det<0, det=0)', () => {
    const cases = [
      { name: 'shear (det>0)', A: [[1, 1.5], [0, 1]], expectedOrient: 'preserved' },
      { name: 'reflection-scale (det<0)', A: [[1, 2], [2, 1]], expectedOrient: 'reversed' },
      { name: 'projection (det=0)', A: [[0.8, 0.4], [0.4, 0.2]], expectedOrient: 'degenerate' },
    ];

    for (const tc of cases) {
      const tr = analyzeTransform2x2(tc.A, [1, 2]);
      assert.equal(tr.orientation, tc.expectedOrient, tc.name);

      // Direct homotopy endpoints
      const d0 = interpolateTransform2x2(tc.A, 0, { mode: 'direct' });
      const d1 = interpolateTransform2x2(tc.A, 1, { mode: 'direct' });
      assert.ok(matNormFrob(matSub(d0.matrix, matIdentity(2))) < 1e-14);
      assert.ok(matNormFrob(matSub(d1.matrix, tc.A)) < 1e-14);

      // SVD 3-stage endpoints: t=0 -> I, t=1 -> proper orthogonal R(-psi), t=3 -> exact A!
      const pSvd = properSvd2x2(tc.A);
      const s0 = interpolateTransform2x2(tc.A, 0, { mode: 'svd', properSvd: pSvd });
      const s1 = interpolateTransform2x2(tc.A, 1, { mode: 'svd', properSvd: pSvd });
      const s3 = interpolateTransform2x2(tc.A, 3, { mode: 'svd', properSvd: pSvd });
      assert.ok(matNormFrob(matSub(s0.matrix, matIdentity(2))) < 1e-14, `${tc.name} t=0`);
      assert.ok(
        matNormFrob(matSub(matMul(matTranspose(s1.matrix), s1.matrix), matIdentity(2))) < 1e-13,
        `${tc.name} t=1 must be orthogonal`
      );
      assert.ok(approxEqual(matDet(s1.matrix), 1, 1e-13), `${tc.name} t=1 proper rotation det=+1`);
      assert.ok(matNormFrob(matSub(s3.matrix, tc.A)) < 1e-13, `${tc.name} t=3 must reconstruct A exactly`);

      // Unit square parallelogram area equals |det(A)|
      const geom = sampleTransformGeometry2x2(tc.A);
      assert.ok(approxEqual(geom.unitSquare.area, Math.abs(matDet(tc.A)), 1e-13));
    }
  });

  it('solves all presets cleanly, builds Hebrew steps, and generates 10 deterministic practice problems', () => {
    for (const pr of ELIMINATION_PRESETS) {
      const res = solveEliminationSystem(pr.A, { b: pr.b, mode: 'rref' });
      const steps = buildEliminationSteps(res);
      assert.ok(steps.length >= 2, `Elimination preset ${pr.id}`);
    }
    for (const pr of EIGEN_PRESETS) {
      const res = eigenDecompose(pr.A);
      const steps = buildEigenSteps(res);
      assert.ok(steps.length >= 3, `Eigen preset ${pr.id}`);
    }
    for (const pr of SVD_PRESETS) {
      const res = computeSVD(pr.A);
      assert.ok(res.reconstructionError < 1e-11, `SVD preset ${pr.id}`);
      const steps = buildSvdSteps(res, 1);
      assert.ok(steps.length >= 4, `SVD steps ${pr.id}`);
    }
    for (const pr of TRANSFORM_2X2_PRESETS) {
      const res = analyzeTransform2x2(pr.A, pr.probe);
      const steps = buildTransform2x2Steps(res);
      assert.ok(steps.length >= 4, `Transform preset ${pr.id}`);
    }

    // Practice problem bank checks (10 seeded problems)
    const setA = generateLinalgProblems(2026);
    const setB = generateLinalgProblems(2026);
    const setC = generateLinalgProblems(9001);
    assert.equal(setA.length, 10);
    assert.deepEqual(
      setA.map((p) => ({ id: p.id, answer: p.answer })),
      setB.map((p) => ({ id: p.id, answer: p.answer }))
    );
    assert.notDeepEqual(
      setA.map((p) => p.answer),
      setC.map((p) => p.answer)
    );
    for (const p of setA) {
      assert.ok(typeof p.prompt === 'string' && p.prompt.length > 10);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 1);
      if (p.type === 'number') {
        assert.ok(Number.isFinite(p.answer), `Problem ${p.id} numeric answer must be finite`);
      } else {
        assert.equal(p.type, 'choice');
        assert.ok(p.choices.some((c) => c.value === p.answer), `Problem ${p.id} choice answer missing`);
      }
    }
  });

  it('handles skeptical edge cases: stiff non-symmetric 2x2, 4x4 & rotated Jordan blocks, close distinct eigenvalues, micro-scale elimination/det/inv/eigen/SVD & practice non-singularity across 500 seeds', () => {
    // L1: Stiff non-symmetric 2x2 [[1e8, 1], [0, 1e-8]] must NOT falsely route to eigenSymmetric and preserves exact 1e-8 eigenvalue
    const eStiff = eigenDecompose([[1e8, 1], [0, 1e-8]]);
    assert.equal(eStiff.symmetric, false);
    assert.equal(eStiff.diagonalizable, true);
    assert.ok(approxEqual(eStiff.eigenvalues[0].re, 1e8, 0, 1e-13));
    assert.ok(approxEqual(eStiff.eigenvalues[1].re, 1e-8, 0, 1e-13));
    assert.ok(approxEqual(eStiff.det, 1, 1e-12, 1e-12));
    assert.ok(eStiff.reconstructionError < 1e-12);

    // L2: 4x4 Jordan block J_4(2) & orthogonally rotated Q*J_4(2)*Q^T must stay single defective eigenspace (AM=4, GM=1)
    const J4 = [
      [2, 1, 0, 0],
      [0, 2, 1, 0],
      [0, 0, 2, 1],
      [0, 0, 0, 2],
    ];
    const eJ4 = eigenDecompose(J4);
    assert.equal(eJ4.defective, true);
    assert.equal(eJ4.eigenspaces.length, 1);
    assert.equal(eJ4.eigenspaces[0].algMult, 4);
    assert.equal(eJ4.eigenspaces[0].geomMult, 1);
    assert.ok(approxEqual(eJ4.eigenspaces[0].value.re, 2, 1e-12));

    const Q4 = qrDecompose([
      [1, 2, -1, 3],
      [2, -1, 4, 1],
      [-1, 3, 2, -2],
      [3, 1, -2, 1],
    ]).Q;
    const J4rot = matMul(matMul(Q4, J4), matTranspose(Q4));
    const eJ4rot = eigenDecompose(J4rot);
    assert.equal(eJ4rot.defective, true);
    assert.equal(eJ4rot.eigenspaces.length, 1);
    assert.equal(eJ4rot.eigenspaces[0].algMult, 4);
    assert.equal(eJ4rot.eigenspaces[0].geomMult, 1);
    assert.ok(approxEqual(eJ4rot.eigenspaces[0].value.re, 2, 1e-11));

    // Close distinct non-symmetric eigenvalues [[1, 1], [0, 1.00005]] must NOT be falsely merged into a defective block
    const eClose = eigenDecompose([[1, 1], [0, 1.00005]]);
    assert.equal(eClose.diagonalizable, true);
    assert.equal(eClose.eigenspaces.length, 2);
    assert.ok(approxEqual(eClose.eigenvalues[0].re, 1.00005, 1e-12));
    assert.ok(approxEqual(eClose.eigenvalues[1].re, 1.0, 1e-12));
    assert.ok(eClose.reconstructionError < 1e-10);

    // L3: Practice Problem 2 is strictly non-singular (rank 3, unique solution) across 500 seeds (including seed=4)
    for (let s = 1; s <= 500; s++) {
      const p2 = generateLinalgProblems(s)[1];
      assert.ok(
        p2.steps[0].explanation.includes('rank(A) = 3'),
        `Seed ${s}: Practice Problem 2 generated singular matrix (${p2.steps[0].explanation})`
      );
    }

    // L4: Scale-relative tolerances for micro-scale elimination, determinant/inverse, symmetric eigen & SVD
    const sMicro = solveEliminationSystem([[1e-11, 0], [0, 1e-11]], { b: [1e-11, 2e-11] });
    assert.equal(sMicro.rank, 2);
    assert.equal(sMicro.status, 'unique');
    assert.ok(approxEqual(sMicro.particularSolution[0], 1, 1e-12));
    assert.ok(approxEqual(sMicro.particularSolution[1], 2, 1e-12));
    assert.ok(approxEqual(sMicro.det, 1e-22, 0, 1e-12));
    assert.notEqual(sMicro.inverse, null);

    // Micro-scale inconsistent system must still detect contradiction
    const sMicroInc = solveEliminationSystem([[1e-11, 0], [0, 0]], { b: [1e-11, 1e-11] });
    assert.equal(sMicroInc.status, 'inconsistent');

    // 0.001 * I_4 (det = 1e-12, κ = 1) must compute exact det and inverse
    const sSmall4 = solveEliminationSystem([
      [1e-3, 0, 0, 0],
      [0, 1e-3, 0, 0],
      [0, 0, 1e-3, 0],
      [0, 0, 0, 1e-3],
    ]);
    assert.equal(sSmall4.rank, 4);
    assert.ok(approxEqual(sSmall4.det, 1e-12, 0, 1e-12));
    assert.notEqual(sSmall4.inverse, null);
    assert.ok(approxEqual(sSmall4.inverse[0][0], 1000, 1e-9));

    // Micro-scale SPD symmetric eigen-decomposition must preserve eigenvalues and SPD classification
    const eMicro = eigenDecompose([[1e-12, 0], [0, 1e-12]]);
    assert.equal(eMicro.symmetric, true);
    assert.ok(approxEqual(eMicro.eigenvalues[0].re, 1e-12, 0, 1e-12));
    assert.ok(approxEqual(eMicro.eigenvalues[1].re, 1e-12, 0, 1e-12));
    assert.ok(eMicro.definitenessHe.includes('SPD'));

    // Micro-scale SVD & 1x1 negative SVD
    const svdMicro = computeSVD([[1e-14, 0], [0, 1e-14]]);
    assert.equal(svdMicro.rank, 2);
    assert.ok(approxEqual(svdMicro.S[0], 1e-14, 0, 1e-12));
    assert.ok(approxEqual(svdMicro.conditionNumber, 1, 1e-12));
    assert.ok(approxEqual(svdMicro.pseudoInverse[0][0], 1e14, 0, 1e-12));

    const svd1x1 = computeSVD([[-5]]);
    assert.equal(svd1x1.rank, 1);
    assert.ok(approxEqual(svd1x1.S[0], 5, 1e-14));
    assert.ok(svd1x1.reconstructionError < 1e-14);
  });
});
