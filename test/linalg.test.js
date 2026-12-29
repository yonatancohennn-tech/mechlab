import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual } from '../src/core/math.js';
import { cApproxEqual, complex } from '../src/core/complex.js';
import {
  vecCross3,
  vecDot,
  matIdentity,
  matTranspose,
  matMul,
  matVecMul,
  matDet,
  matInv,
  solveLinear,
  rref,
  qrDecompose,
  eigen2x2,
  eigenSymmetric,
  matNormFrob,
  matSub,
} from '../src/core/linalg.js';

describe('src/core/linalg — analytic systems, QR, RREF, and symmetric stress tensor eigenvalues', () => {
  it('computes Vandermonde determinant against closed-form product formula', () => {
    // V(1, 2, 3, 4): det = prod_{i<j}(x_j - x_i) = (1*2*3)*(1*2)*(1) = 12
    const xs = [1, 2, 3, 4];
    const V = xs.map((x) => [1, x, x * x, x * x * x]);
    assert.ok(approxEqual(matDet(V), 12, 1e-11));
  });

  it('solves 3x3 system and 4x4 Hilbert system against exact analytic solutions', () => {
    const A = [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ];
    const b = [8, -11, -3];
    // Classic textbook exact solution: x = [2, 3, -1]
    const x = solveLinear(A, b);
    assert.ok(approxEqual(x[0], 2, 1e-12));
    assert.ok(approxEqual(x[1], 3, 1e-12));
    assert.ok(approxEqual(x[2], -1, 1e-12));

    // 4x4 Hilbert matrix H_{ij} = 1/(i+j+1) with exact solution x = [1, 2, 3, 4]
    const H = Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => 1 / (i + j + 1)));
    const xExact = [1, 2, 3, 4];
    const rhs = matVecMul(H, xExact);
    const xSol = solveLinear(H, rhs);
    for (let i = 0; i < 4; i++) {
      assert.ok(approxEqual(xSol[i], xExact[i], 1e-10));
    }

    // Matrix inverse check A * A^-1 = I
    const Ainv = matInv(A);
    const err = matNormFrob(matSub(matMul(A, Ainv), matIdentity(3)));
    assert.ok(err < 1e-13);
  });

  it('computes RREF rank, pivots, and step trace on a rank-deficient 3x4 matrix', () => {
    // Row 3 = Row 1 + 2 * Row 2 -> exact rank = 2
    const M = [
      [1, 2, -1, 3],
      [0, 1, 2, -1],
      [1, 4, 3, 1],
    ];
    const res = rref(M, { recordSteps: true });
    assert.equal(res.rank, 2);
    assert.deepEqual(res.pivots, [0, 1]);
    assert.ok(res.steps.length > 0);
    // Exact RREF row 1: [1, 0, -5, 5], row 2: [0, 1, 2, -1], row 3: [0, 0, 0, 0]
    assert.ok(approxEqual(res.matrix[0][2], -5, 1e-12));
    assert.ok(approxEqual(res.matrix[0][3], 5, 1e-12));
    assert.ok(approxEqual(res.matrix[2][3], 0, 1e-12));
  });

  it('computes Householder QR with orthogonal Q and upper-triangular R', () => {
    const A = [
      [1, -1, 4],
      [1, 4, -2],
      [1, 4, 2],
      [1, -1, 0],
    ];
    const { Q, R } = qrDecompose(A);
    const reconErr = matNormFrob(matSub(matMul(Q, R), A));
    const orthoErr = matNormFrob(matSub(matMul(matTranspose(Q), Q), matIdentity(4)));
    assert.ok(reconErr < 1e-13, `QR reconstruction error ${reconErr}`);
    assert.ok(orthoErr < 1e-13, `Q orthogonality error ${orthoErr}`);
    for (let i = 1; i < 4; i++) {
      for (let j = 0; j < Math.min(i, 3); j++) {
        assert.ok(Math.abs(R[i][j]) < 1e-13);
      }
    }
  });

  it('recovers exact analytic principal stresses of a rotated 3D Cauchy stress tensor via Jacobi', () => {
    // Independent analytic reference: construct sigma = Q * diag(120, 40, -30) * Q^T
    // using an exact orthogonal rotation matrix Q = Rz(35 deg) * Rx(25 deg)
    const a = (35 * Math.PI) / 180;
    const b = (25 * Math.PI) / 180;
    const Rz = [
      [Math.cos(a), -Math.sin(a), 0],
      [Math.sin(a), Math.cos(a), 0],
      [0, 0, 1],
    ];
    const Rx = [
      [1, 0, 0],
      [0, Math.cos(b), -Math.sin(b)],
      [0, Math.sin(b), Math.cos(b)],
    ];
    const Q = matMul(Rz, Rx);
    const D = [
      [120, 0, 0],
      [0, 40, 0],
      [0, 0, -30],
    ];
    const sigma = matMul(matMul(Q, D), matTranspose(Q));

    const { values, vectors } = eigenSymmetric(sigma);
    assert.ok(approxEqual(values[0], 120, 1e-11));
    assert.ok(approxEqual(values[1], 40, 1e-11));
    assert.ok(approxEqual(values[2], -30, 1e-11));

    // Verify A * v_k = lambda_k * v_k and mutual orthogonality
    for (let k = 0; k < 3; k++) {
      const Av = matVecMul(sigma, vectors[k]);
      for (let i = 0; i < 3; i++) {
        assert.ok(approxEqual(Av[i], values[k] * vectors[k][i], 1e-10));
      }
    }
    assert.ok(Math.abs(vecDot(vectors[0], vectors[1])) < 1e-12);
    assert.ok(Math.abs(vecDot(vectors[1], vectors[2])) < 1e-12);
  });

  it('computes analytic 2x2 complex eigenvalues and 3D cross product', () => {
    const theta = Math.PI / 3;
    const rot = [
      [Math.cos(theta), -Math.sin(theta)],
      [Math.sin(theta), Math.cos(theta)],
    ];
    const eig = eigen2x2(rot);
    assert.equal(eig.real, false);
    assert.ok(cApproxEqual(eig.values[0], complex(0.5, Math.sqrt(3) / 2), 1e-14));
    assert.ok(cApproxEqual(eig.values[1], complex(0.5, -Math.sqrt(3) / 2), 1e-14));
    assert.deepEqual(vecCross3([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  });

  it('handles stiff 2x2 eigenvalues without cancellation and micro-scale symmetric matrices in eigenSymmetric', () => {
    const stiff = eigen2x2([[1e8, 1], [0, 1e-8]]);
    assert.equal(stiff.real, true);
    assert.ok(approxEqual(stiff.values[0].re, 1e8, 0, 1e-14));
    assert.ok(approxEqual(stiff.values[1].re, 1e-8, 0, 1e-14));

    const micro = [[2e-14, 1e-14], [1e-14, 2e-14]];
    const { values, vectors } = eigenSymmetric(micro);
    assert.ok(approxEqual(values[0], 3e-14, 0, 1e-12));
    assert.ok(approxEqual(values[1], 1e-14, 0, 1e-12));
    assert.ok(Math.abs(vecDot(vectors[0], vectors[1])) < 1e-13);

    // Non-symmetric micro-scale matrix must still be rejected
    assert.throws(() => eigenSymmetric([[1e-14, 2e-14], [1e-14, 1e-14]]));
  });
});
