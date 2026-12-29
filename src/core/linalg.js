/**
 * Pure dense vector & matrix linear algebra library.
 * Includes LU, Gaussian elimination (with optional step recording for Hebrew UI),
 * RREF, Householder QR, 2x2 analytic eigendecomposition, and symmetric Jacobi eigensolver.
 */

import { EPS } from './math.js';
import { complex } from './complex.js';

// ---------- Vector operations ----------

export function vecAdd(a, b) {
  if (a.length !== b.length) throw new RangeError('vecAdd: dimension mismatch');
  return a.map((v, i) => v + b[i]);
}

export function vecSub(a, b) {
  if (a.length !== b.length) throw new RangeError('vecSub: dimension mismatch');
  return a.map((v, i) => v - b[i]);
}

export function vecScale(v, s) {
  return v.map((x) => x * s);
}

export function vecDot(a, b) {
  if (a.length !== b.length) throw new RangeError('vecDot: dimension mismatch');
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function vecCross3(a, b) {
  if (a.length !== 3 || b.length !== 3) throw new RangeError('vecCross3: vectors must have length 3');
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vecNorm(v) {
  return Math.hypot(...v);
}

export function vecNormalize(v) {
  const n = vecNorm(v);
  if (n <= EPS) throw new RangeError('vecNormalize: zero vector');
  return v.map((x) => x / n);
}

// ---------- Matrix creation & basic ops ----------

export function matCreate(rows, cols, fill = 0) {
  return Array.from({ length: rows }, () => new Array(cols).fill(fill));
}

export function matIdentity(n) {
  const M = matCreate(n, n, 0);
  for (let i = 0; i < n; i++) M[i][i] = 1;
  return M;
}

export function matClone(A) {
  return A.map((row) => row.slice());
}

export function matShape(A) {
  return [A.length, A.length > 0 ? A[0].length : 0];
}

export function matTranspose(A) {
  const [m, n] = matShape(A);
  const T = matCreate(n, m);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      T[j][i] = A[i][j];
    }
  }
  return T;
}

export function matAdd(A, B) {
  const [m, n] = matShape(A);
  const [mb, nb] = matShape(B);
  if (m !== mb || n !== nb) throw new RangeError('matAdd: dimension mismatch');
  return A.map((row, i) => row.map((v, j) => v + B[i][j]));
}

export function matSub(A, B) {
  const [m, n] = matShape(A);
  const [mb, nb] = matShape(B);
  if (m !== mb || n !== nb) throw new RangeError('matSub: dimension mismatch');
  return A.map((row, i) => row.map((v, j) => v - B[i][j]));
}

export function matScale(A, s) {
  return A.map((row) => row.map((v) => v * s));
}

export function matMul(A, B) {
  const [m, kA] = matShape(A);
  const [kB, n] = matShape(B);
  if (kA !== kB) throw new RangeError(`matMul: incompatible dimensions (${m}x${kA}) * (${kB}x${n})`);
  const C = matCreate(m, n, 0);
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < kA; k++) {
      const aik = A[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < n; j++) {
        C[i][j] += aik * B[k][j];
      }
    }
  }
  return C;
}

export function matVecMul(A, x) {
  const [m, n] = matShape(A);
  if (n !== x.length) throw new RangeError('matVecMul: dimension mismatch');
  const out = new Array(m).fill(0);
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += A[i][j] * x[j];
    out[i] = s;
  }
  return out;
}

export function matTrace(A) {
  const [m, n] = matShape(A);
  if (m !== n) throw new RangeError('matTrace: matrix must be square');
  let s = 0;
  for (let i = 0; i < n; i++) s += A[i][i];
  return s;
}

export function matNormFrob(A) {
  let s = 0;
  for (const row of A) {
    for (const v of row) s += v * v;
  }
  return Math.sqrt(s);
}

// ---------- LU decomposition, determinant, linear solve, inverse ----------

/**
 * Partial-pivoting LU decomposition: P * A = L * U.
 * Returns { L, U, perm, sign, singular }.
 */
export function luDecompose(A, tol = EPS) {
  const [m, n] = matShape(A);
  if (m !== n) throw new RangeError('luDecompose: matrix must be square');
  const U = matClone(A);
  const L = matIdentity(n);
  const perm = Array.from({ length: n }, (_, i) => i);
  let sign = 1;
  let singular = false;

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let pivotVal = Math.abs(U[k][k]);
    for (let i = k + 1; i < n; i++) {
      const val = Math.abs(U[i][k]);
      if (val > pivotVal) {
        pivotVal = val;
        pivotRow = i;
      }
    }
    if (pivotVal <= tol) {
      singular = true;
      continue;
    }
    if (pivotRow !== k) {
      [U[k], U[pivotRow]] = [U[pivotRow], U[k]];
      [perm[k], perm[pivotRow]] = [perm[pivotRow], perm[k]];
      for (let j = 0; j < k; j++) {
        [L[k][j], L[pivotRow][j]] = [L[pivotRow][j], L[k][j]];
      }
      sign = -sign;
    }
    for (let i = k + 1; i < n; i++) {
      const factor = U[i][k] / U[k][k];
      L[i][k] = factor;
      U[i][k] = 0;
      for (let j = k + 1; j < n; j++) {
        U[i][j] -= factor * U[k][j];
      }
    }
  }
  return { L, U, perm, sign, singular };
}

export function matDet(A, tol = EPS) {
  const { U, sign, singular } = luDecompose(A, tol);
  if (singular) return 0;
  let prod = sign;
  for (let i = 0; i < U.length; i++) prod *= U[i][i];
  return Object.is(prod, -0) ? 0 : prod;
}

/**
 * Solve A * x = b using partial-pivoting LU decomposition.
 */
export function solveLinear(A, b, tol = EPS) {
  const [m, n] = matShape(A);
  if (m !== n || b.length !== n) throw new RangeError('solveLinear: dimension mismatch');
  const { L, U, perm, singular } = luDecompose(A, tol);
  if (singular) {
    throw new Error('solveLinear: matrix is singular or numerically ill-conditioned');
  }
  // Forward substitution L * y = P * b
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[perm[i]];
    for (let j = 0; j < i; j++) s -= L[i][j] * y[j];
    y[i] = s;
  }
  // Back substitution U * x = y
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j < n; j++) s -= U[i][j] * x[j];
    x[i] = s / U[i][i];
  }
  return x;
}

export function matInv(A, tol = EPS) {
  const [m, n] = matShape(A);
  if (m !== n) throw new RangeError('matInv: matrix must be square');
  const { L, U, perm, singular } = luDecompose(A, tol);
  if (singular) throw new Error('matInv: matrix is singular');
  const inv = matCreate(n, n);
  for (let col = 0; col < n; col++) {
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = perm[i] === col ? 1 : 0;
      for (let j = 0; j < i; j++) s -= L[i][j] * y[j];
      y[i] = s;
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i];
      for (let j = i + 1; j < n; j++) s -= U[i][j] * inv[j][col];
      inv[i][col] = s / U[i][i];
    }
  }
  return inv;
}

/**
 * Reduced Row Echelon Form (Gauss-Jordan) with optional structured step trace
 * so the Linear Algebra module can narrate every row operation in Hebrew.
 */
export function rref(A, { tol = 1e-10, recordSteps = false } = {}) {
  const M = matClone(A);
  const [rows, cols] = matShape(M);
  const pivots = [];
  const steps = [];
  let r = 0;

  for (let c = 0; c < cols && r < rows; c++) {
    let pivotRow = r;
    let maxVal = Math.abs(M[r][c]);
    for (let i = r + 1; i < rows; i++) {
      const v = Math.abs(M[i][c]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = i;
      }
    }
    if (maxVal <= tol) continue;

    if (pivotRow !== r) {
      [M[r], M[pivotRow]] = [M[pivotRow], M[r]];
      if (recordSteps) {
        steps.push({ op: 'swap', r1: r, r2: pivotRow, matrix: matClone(M) });
      }
    }

    const pivotVal = M[r][c];
    if (Math.abs(pivotVal - 1) > tol) {
      for (let j = c; j < cols; j++) M[r][j] /= pivotVal;
      if (recordSteps) {
        steps.push({ op: 'scale', row: r, factor: 1 / pivotVal, matrix: matClone(M) });
      }
    }

    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const factor = M[i][c];
      if (Math.abs(factor) <= tol) {
        M[i][c] = 0;
        continue;
      }
      for (let j = c; j < cols; j++) {
        M[i][j] -= factor * M[r][j];
        if (Math.abs(M[i][j]) < tol * 0.1) M[i][j] = 0;
      }
      if (recordSteps) {
        steps.push({ op: 'eliminate', target: i, source: r, factor: -factor, matrix: matClone(M) });
      }
    }

    pivots.push(c);
    r++;
  }

  return { matrix: M, pivots, rank: pivots.length, steps };
}

/**
 * Householder QR decomposition for m x n matrices (m >= n): A = Q * R.
 */
export function qrDecompose(A) {
  const [m, n] = matShape(A);
  if (m < n) throw new RangeError('qrDecompose: requires rows >= cols');
  const R = matClone(A);
  let Q = matIdentity(m);

  for (let k = 0; k < n; k++) {
    let normX = 0;
    for (let i = k; i < m; i++) normX += R[i][k] * R[i][k];
    normX = Math.sqrt(normX);
    if (normX <= EPS) continue;

    const sign = R[k][k] >= 0 ? 1 : -1;
    const u0 = R[k][k] + sign * normX;
    const v = new Array(m - k);
    v[0] = 1;
    let vNorm2 = 1;
    for (let i = 1; i < m - k; i++) {
      v[i] = R[k + i][k] / u0;
      vNorm2 += v[i] * v[i];
    }
    const beta = 2 / vNorm2;

    // Apply reflector H = I - beta v v^T to R from the left
    for (let j = k; j < n; j++) {
      let dot = 0;
      for (let i = 0; i < m - k; i++) dot += v[i] * R[k + i][j];
      for (let i = 0; i < m - k; i++) R[k + i][j] -= beta * dot * v[i];
    }
    // Zero subdiagonal entries cleanly
    for (let i = k + 1; i < m; i++) R[i][k] = 0;

    // Accumulate Q = Q * H from the right
    for (let i = 0; i < m; i++) {
      let dot = 0;
      for (let j = 0; j < m - k; j++) dot += Q[i][k + j] * v[j];
      for (let j = 0; j < m - k; j++) Q[i][k + j] -= beta * dot * v[j];
    }
  }

  return { Q, R };
}

/**
 * Analytic eigenvalues of a 2x2 real matrix (returns complex pair `{ re, im }`).
 * Uses cancellation-safe Citardauq sign choice for real eigenvalues.
 */
export function eigen2x2(A) {
  const a = A[0][0];
  const b = A[0][1];
  const c = A[1][0];
  const d = A[1][1];
  const tr = a + d;
  const det = a * d - b * c;
  // Cancellation-free discriminant (a - d)^2 + 4bc instead of (a + d)^2 - 4(ad - bc)
  const diff = a - d;
  const disc = diff * diff + 4 * b * c;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    const big = 0.5 * (tr + (tr >= 0 ? s : -s));
    const small = Math.abs(big) > 0 ? det / big : 0.5 * (tr - s);
    const hi = Math.max(big, small);
    const lo = Math.min(big, small);
    return {
      values: [complex(hi, 0), complex(lo, 0)],
      real: true,
    };
  }
  const s = Math.sqrt(-disc);
  return {
    values: [complex(0.5 * tr, 0.5 * s), complex(0.5 * tr, -0.5 * s)],
    real: false,
  };
}

/**
 * Classical cyclic Jacobi eigenvalue solver for real symmetric matrices.
 * Guaranteed orthogonal convergence — ideal for 3D stress principal stresses
 * and symmetric eigen-decomposition.
 *
 * Returns `{ values, vectors }` sorted in descending eigenvalue order, where
 * `vectors[k]` is the unit eigenvector corresponding to `values[k]`.
 */
export function eigenSymmetric(A, { maxIter = 200, tol = 1e-14 } = {}) {
  const [m, n] = matShape(A);
  if (m !== n) throw new RangeError('eigenSymmetric: matrix must be square');
  const frob = matNormFrob(A);
  const symTol = 1e-10 * (frob > 0 ? frob : 1);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(A[i][j] - A[j][i]) > symTol) {
        throw new Error('eigenSymmetric: matrix is not symmetric');
      }
    }
  }

  const D = matClone(A);
  // Symmetrize tiny roundoff differences cleanly
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const avg = 0.5 * (D[i][j] + D[j][i]);
      D[i][j] = avg;
      D[j][i] = avg;
    }
  }
  const V = matIdentity(n);
  const effTol = frob > 0 ? tol * frob : tol;

  for (let iter = 0; iter < maxIter * n * n; iter++) {
    // Find largest off-diagonal element
    let p = 0;
    let q = 1;
    let maxOff = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(D[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff <= effTol) break;

    const app = D[p][p];
    const aqq = D[q][q];
    const apq = D[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.hypot(1, tau)) : -1 / (-tau + Math.hypot(1, tau));
    const c = 1 / Math.hypot(1, t);
    const s = t * c;

    D[p][p] = app - t * apq;
    D[q][q] = aqq + t * apq;
    D[p][q] = 0;
    D[q][p] = 0;

    for (let k = 0; k < n; k++) {
      if (k === p || k === q) continue;
      const dkp = D[k][p];
      const dkq = D[k][q];
      D[k][p] = c * dkp - s * dkq;
      D[p][k] = D[k][p];
      D[k][q] = s * dkp + c * dkq;
      D[q][k] = D[k][q];
    }

    for (let k = 0; k < n; k++) {
      const vkp = V[k][p];
      const vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }

  const pairs = Array.from({ length: n }, (_, idx) => ({
    value: D[idx][idx],
    vector: Array.from({ length: n }, (_, r) => V[r][idx]),
  }));
  pairs.sort((a, b) => b.value - a.value);

  return {
    values: pairs.map((p) => p.value),
    vectors: pairs.map((p) => p.vector),
  };
}
