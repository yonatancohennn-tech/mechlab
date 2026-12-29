/**
 * Pure numeric domain solvers for Module 6 (Linear Algebra — אלגברה לינארית).
 * Zero DOM dependencies — runs directly in Node (`node --test`) and in the offline bundle.
 *
 * Covers:
 * 1. Gaussian Elimination (REF & Gauss-Jordan RREF) with full Hebrew elementary-operation traces,
 *    augmented linear system classification (unique / infinite parametric / inconsistent),
 *    and all Four Fundamental Subspaces (Column, Row, Null, Left Null).
 * 2. General Eigen-decomposition & Diagonalization for real 2x2, symmetric n x n (Jacobi),
 *    and general non-symmetric real matrices (characteristic polynomial + Aberth-Ehrlich roots +
 *    complex null-space eigenvectors + algebraic/geometric multiplicity & defectiveness detection).
 * 3. Full Singular Value Decomposition (A = U * Sigma * V^T) via One-Sided Hestenes-Jacobi SVD
 *    (avoids squaring condition number), Eckart-Young low-rank approximations, and Moore-Penrose
 *    pseudoinverse A^+.
 * 4. 2x2 Linear Transformation Analysis & Smooth Animation (Direct homotopy I -> A and exact
 *    3-stage proper-rotation SVD choreography V^T -> Sigma -> U for det > 0, det < 0, and det = 0).
 */

import { EPS, formatNum, RAD_TO_DEG } from './math.js';
import {
  complex,
  cAdd,
  cSub,
  cMul,
  cDiv,
  cAbs,
  cConj,
  C_ZERO,
  C_ONE,
} from './complex.js';
import { polyRootsWithMultiplicity, polyDeriv, polyEvalComplex } from './poly.js';
import {
  vecDot,
  vecNorm,
  matCreate,
  matIdentity,
  matClone,
  matShape,
  matTranspose,
  matAdd,
  matSub,
  matScale,
  matMul,
  matVecMul,
  matTrace,
  matNormFrob,
  matDet,
  matInv,
  eigenSymmetric,
} from './linalg.js';

// ============================================================================
// Formatting helpers (pure)
// ============================================================================

export function cleanZero(x, tol = 1e-12) {
  if (!Number.isFinite(x)) return x;
  return Math.abs(x) < tol ? 0 : x;
}

export function fmtVal(x, sigFigs = 4) {
  return formatNum(cleanZero(x, 1e-11), { sigFigs });
}

export function formatComplexVal(z, sigFigs = 4) {
  const re = cleanZero(z.re, 1e-10);
  const im = cleanZero(z.im, 1e-10);
  if (im === 0) return formatNum(re, { sigFigs });
  if (re === 0) {
    if (Math.abs(im - 1) < 1e-10) return 'i';
    if (Math.abs(im + 1) < 1e-10) return '−i';
    return `${formatNum(im, { sigFigs })}i`;
  }
  const sign = im >= 0 ? ' + ' : ' − ';
  const absIm = Math.abs(im);
  const imPart = Math.abs(absIm - 1) < 1e-10 ? 'i' : `${formatNum(absIm, { sigFigs })}i`;
  return `${formatNum(re, { sigFigs })}${sign}${imPart}`;
}

export function formatMatrixAscii(A, { sigFigs = 3, splitCol = null } = {}) {
  const [m, n] = matShape(A);
  if (m === 0 || n === 0) return '[]';
  const strs = A.map((row) => row.map((v) => fmtVal(v, sigFigs)));
  const colWidths = Array.from({ length: n }, (_, j) =>
    Math.max(...strs.map((row) => row[j].length))
  );
  return strs
    .map((row) => {
      const cells = [];
      for (let j = 0; j < n; j++) {
        if (splitCol !== null && j === splitCol) cells.push('|');
        cells.push(row[j].padStart(colWidths[j], ' '));
      }
      return `[ ${cells.join('  ')} ]`;
    })
    .join('\n');
}

export function formatVectorAscii(v, sigFigs = 3) {
  return `[${v.map((x) => fmtVal(x, sigFigs)).join(', ')}]ᵀ`;
}

export function formatComplexVectorAscii(v, sigFigs = 3) {
  return `[${v.map((z) => formatComplexVal(z, sigFigs)).join(', ')}]ᵀ`;
}

function validateMatrix(A, name = 'Matrix') {
  if (!Array.isArray(A) || A.length === 0 || !Array.isArray(A[0]) || A[0].length === 0) {
    throw new RangeError(`${name}: מטריצה לא תקינה או ריקה`);
  }
  const cols = A[0].length;
  for (let i = 0; i < A.length; i++) {
    if (!Array.isArray(A[i]) || A[i].length !== cols) {
      throw new RangeError(`${name}: כל השורות חייבות להיות באותו אורך`);
    }
    for (let j = 0; j < cols; j++) {
      if (!Number.isFinite(A[i][j])) {
        throw new RangeError(`${name}: ערכים חייבים להיות סופיים`);
      }
    }
  }
  return [A.length, cols];
}

// ============================================================================
// 1. GAUSSIAN ELIMINATION (REF / RREF), LINEAR SYSTEMS & 4 FUNDAMENTAL SUBSPACES
// ============================================================================

export const ELIMINATION_PRESETS = [
  {
    id: 'unique-3x3',
    nameHe: 'מערכת 3×3 — פתרון יחיד',
    shortName: '3×3 יחיד',
    descriptionHe: 'מערכת לינארית קלאסית בדרגה מלאה (rank = 3) עם פתרון יחיד x = [2, 3, −1]ᵀ.',
    A: [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ],
    b: [8, -11, -3],
    augmented: true,
  },
  {
    id: 'spring-mass-3x3',
    nameHe: 'מערכת 3 קפיצים בטור (Ku = F)',
    shortName: '3 קפיצים Ku=F',
    descriptionHe: 'מטריצת קשיחות סימטרית חיובית לחישוב הזזות שיווי משקל של 3 מסות מחוברות בקפיצים.',
    A: [
      [3, -1, 0],
      [-1, 2, -1],
      [0, -1, 3],
    ],
    b: [2, 0, 6],
    augmented: true,
  },
  {
    id: 'infinite-3x4',
    nameHe: 'מערכת 3×4 — אינסוף פתרונות',
    shortName: '3×4 אינסוף פתרונות',
    descriptionHe: 'מערכת תת-מוגדרת וחסרת דרגה (rank = 2, nullity = 2) עם משפחה פרמטרית של פתרונות.',
    A: [
      [1, 2, -1, 3],
      [0, 1, 2, -1],
      [1, 4, 3, 1],
    ],
    b: [4, 1, 6],
    augmented: true,
  },
  {
    id: 'inconsistent-3x3',
    nameHe: 'מערכת 3×3 — סתירה (אין פתרון)',
    shortName: '3×3 אין פתרון',
    descriptionHe: 'שורה שלישית היא צירוף לינארי של שתי הראשונות ב-A אך לא ב-b — מתקבלת שורת סתירה [0 0 0 | c ≠ 0].',
    A: [
      [1, 1, 1],
      [2, 3, 1],
      [3, 4, 2],
    ],
    b: [3, 5, 10],
    augmented: true,
  },
  {
    id: 'swap-needed-3x3',
    nameHe: 'מערכת הדורשת החלפת שורות',
    shortName: 'החלפת שורות',
    descriptionHe: 'איבר מוביל אפס בפינה העליונה (a₁₁ = 0) המחייב פעולת החלפת שורות R₁ ↔ R₂.',
    A: [
      [0, 2, 1],
      [1, -2, -3],
      [-1, 1, 2],
    ],
    b: [4, -1, 0],
    augmented: true,
  },
  {
    id: 'rect-2x3',
    nameHe: 'מטריצה 2×3 — מרחב אפס 1D',
    shortName: '2×3 מרחב אפס',
    descriptionHe: 'שתי משוואות בשלושה נעלמים: פתרון פרטי + כיוון מרחב אפס חד-ממדי.',
    A: [
      [1, 2, 1],
      [2, 5, 0],
    ],
    b: [4, 7],
    augmented: true,
  },
];

/**
 * Pure RREF / REF Gaussian elimination engine with complete Hebrew step tracing
 * and elementary row-operation metadata.
 */
export function eliminateMatrix(
  A,
  { b = null, mode = 'rref', partialPivoting = true, tol = 1e-10 } = {}
) {
  const [m, n] = validateMatrix(A, 'eliminateMatrix');
  const hasRhs = Array.isArray(b) && b.length === m;
  if (b !== null && !hasRhs) {
    throw new RangeError('eliminateMatrix: אורך וקטור b חייב להתאים למספר השורות של A');
  }

  const totalCols = hasRhs ? n + 1 : n;
  let maxAbsA = 0;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      const av = Math.abs(A[i][j]);
      if (av > maxAbsA) maxAbsA = av;
    }
  }
  const effTol = maxAbsA > 0 ? tol * maxAbsA : tol;
  const bNorm = hasRhs ? vecNorm(b) : 0;
  const rhsCleanTol = hasRhs && maxAbsA > 0 ? tol * 0.1 * Math.max(1, bNorm / maxAbsA) : tol * 0.1;
  const M = A.map((row, i) => (hasRhs ? [...row, b[i]] : row.slice()));
  const steps = [
    {
      index: 0,
      op: 'init',
      phase: 'init',
      notation: hasRhs ? '[A | b]₀' : 'A₀',
      titleHe: hasRhs ? 'מטריצה מורחבת התחלתית [A | b]' : 'מטריצה התחלתית A',
      explanationHe: `מתחילים ממטריצה בגודל ${m}×${n}${hasRhs ? ' מורחבת עם וקטור האגף הימני b' : ''}.`,
      highlightRows: [],
      pivotCell: null,
      matrix: matClone(M),
    },
  ];

  const pivots = []; // { row, col }
  let r = 0;

  // Forward pass (Gaussian elimination to REF, and normalize pivots in RREF)
  for (let c = 0; c < n && r < m; c++) {
    let pivotRow = -1;
    if (partialPivoting) {
      let maxVal = effTol;
      for (let i = r; i < m; i++) {
        const v = Math.abs(M[i][c]);
        if (v > maxVal) {
          maxVal = v;
          pivotRow = i;
        }
      }
    } else {
      for (let i = r; i < m; i++) {
        if (Math.abs(M[i][c]) > effTol) {
          pivotRow = i;
          break;
        }
      }
    }

    if (pivotRow === -1) continue;

    if (pivotRow !== r) {
      [M[r], M[pivotRow]] = [M[pivotRow], M[r]];
      steps.push({
        index: steps.length,
        op: 'swap',
        phase: 'forward',
        r1: r,
        r2: pivotRow,
        pivotCol: c,
        notation: `R${r + 1} ↔ R${pivotRow + 1}`,
        titleHe: `החלפת שורות R${r + 1} ↔ R${pivotRow + 1}`,
        explanationHe: partialPivoting
          ? `מביאים איבר ציר מרבי (${fmtVal(M[r][c])}) לעמודה ${c + 1} בשורה ${r + 1} ליציבות נומרית.`
          : `מחליפים שורות כדי להביא איבר ציר שונה מאפס (${fmtVal(M[r][c])}) לעמודה ${c + 1} בשורה ${r + 1}.`,
        highlightRows: [r, pivotRow],
        pivotCell: { row: r, col: c },
        matrix: matClone(M),
      });
    }

    const pivotVal = M[r][c];
    if (mode === 'rref' && Math.abs(pivotVal - 1) > tol) {
      const invP = 1 / pivotVal;
      for (let j = c; j < totalCols; j++) {
        M[r][j] = cleanZero(M[r][j] * invP, j < n ? tol * 0.1 : rhsCleanTol);
      }
      steps.push({
        index: steps.length,
        op: 'scale',
        phase: 'forward',
        row: r,
        factor: invP,
        pivotCol: c,
        notation: `R${r + 1} ← (${fmtVal(invP)}) · R${r + 1}`,
        titleHe: `נרמול איבר הציר בשורה ${r + 1} ל-1`,
        explanationHe: `מחלקים את שורה ${r + 1} באיבר הציר ${fmtVal(pivotVal)} כדי לקבל איבר מוביל 1 בעמודה ${c + 1}.`,
        highlightRows: [r],
        pivotCell: { row: r, col: c },
        matrix: matClone(M),
      });
    }

    const curPivot = M[r][c];
    // Eliminate entries BELOW pivot
    for (let i = r + 1; i < m; i++) {
      const entry = M[i][c];
      if (Math.abs(entry) <= effTol) {
        M[i][c] = 0;
        continue;
      }
      const mult = entry / curPivot;
      for (let j = c; j < totalCols; j++) {
        const cleanT = j < n ? effTol * 0.1 : (bNorm > 0 ? tol * 0.1 * bNorm : tol * 0.1);
        M[i][j] = cleanZero(M[i][j] - mult * M[r][j], cleanT);
      }
      M[i][c] = 0;
      const signStr = mult >= 0 ? `− ${fmtVal(mult)}` : `+ ${fmtVal(-mult)}`;
      steps.push({
        index: steps.length,
        op: 'eliminate',
        phase: 'forward',
        target: i,
        source: r,
        factor: -mult,
        pivotCol: c,
        notation: `R${i + 1} ← R${i + 1} ${signStr}·R${r + 1}`,
        titleHe: `איפוס מתחת לציר בעמודה ${c + 1} (שורה ${i + 1})`,
        explanationHe: mult >= 0
          ? `מחסרים ${fmtVal(mult)} פעמים שורה ${r + 1} משורה ${i + 1} כדי לאפס את האיבר בשורה ${i + 1}, עמודה ${c + 1}.`
          : `מוסיפים ${fmtVal(-mult)} פעמים שורה ${r + 1} לשורה ${i + 1} כדי לאפס את האיבר בשורה ${i + 1}, עמודה ${c + 1}.`,
        highlightRows: [i, r],
        pivotCell: { row: r, col: c },
        matrix: matClone(M),
      });
    }

    pivots.push({ row: r, col: c });
    r++;
  }

  // Backward pass for RREF (eliminate entries ABOVE each pivot from right to left)
  if (mode === 'rref') {
    for (let pIdx = pivots.length - 1; pIdx >= 0; pIdx--) {
      const { row: pr, col: pc } = pivots[pIdx];
      // Ensure pivot is 1 (already true from forward pass, guard defensively)
      if (Math.abs(M[pr][pc] - 1) > tol) {
        const invP = 1 / M[pr][pc];
        for (let j = pc; j < totalCols; j++) {
          M[pr][j] = cleanZero(M[pr][j] * invP, j < n ? tol * 0.1 : rhsCleanTol);
        }
      }
      for (let i = pr - 1; i >= 0; i--) {
        const entry = M[i][pc];
        if (Math.abs(entry) <= tol) {
          M[i][pc] = 0;
          continue;
        }
        for (let j = pc; j < totalCols; j++) {
          M[i][j] = cleanZero(M[i][j] - entry * M[pr][j], j < n ? tol * 0.1 : rhsCleanTol);
        }
        M[i][pc] = 0;
        const signStr = entry >= 0 ? `− ${fmtVal(entry)}` : `+ ${fmtVal(-entry)}`;
        steps.push({
          index: steps.length,
          op: 'eliminate',
          phase: 'backward',
          target: i,
          source: pr,
          factor: -entry,
          pivotCol: pc,
          notation: `R${i + 1} ← R${i + 1} ${signStr}·R${pr + 1}`,
          titleHe: `איפוס מעל הציר בעמודה ${pc + 1} (שורה ${i + 1})`,
          explanationHe: `דירוג גאוס–ז׳ורדן לאחור: מאפסים את האיבר מעל הציר (שורה ${i + 1}, עמודה ${pc + 1}).`,
          highlightRows: [i, pr],
          pivotCell: { row: pr, col: pc },
          matrix: matClone(M),
        });
      }
    }
  }

  const pivotCols = pivots.map((p) => p.col);
  const pivotColSet = new Set(pivotCols);
  const freeCols = [];
  for (let c = 0; c < n; c++) {
    if (!pivotColSet.has(c)) freeCols.push(c);
  }

  return {
    rows: m,
    cols: n,
    hasRhs,
    mode,
    matrix: M,
    pivots,
    pivotCols,
    freeCols,
    rank: pivots.length,
    nullity: n - pivots.length,
    steps,
  };
}

/**
 * Compute basis for the null space N(A) from RREF of A.
 */
export function computeNullSpace(A, tol = 1e-10) {
  const res = eliminateMatrix(A, { mode: 'rref', tol });
  const { matrix: R, pivots, freeCols, cols: n } = res;
  const basis = [];
  for (const fc of freeCols) {
    const v = new Array(n).fill(0);
    v[fc] = 1;
    for (const { row, col } of pivots) {
      v[col] = cleanZero(-R[row][fc], tol);
    }
    basis.push(v);
  }
  return basis;
}

/**
 * Complete linear system & Four Fundamental Subspaces analyzer for A (and optional b).
 */
export function solveEliminationSystem(
  A,
  { b = null, mode = 'rref', partialPivoting = true, tol = 1e-10 } = {}
) {
  const [m, n] = validateMatrix(A, 'solveEliminationSystem');
  const hasRhs = Array.isArray(b) && b.length === m;

  // Primary elimination in user-requested mode (REF or RREF) for step-by-step display
  const elim = eliminateMatrix(A, { b: hasRhs ? b : null, mode, partialPivoting, tol });
  // Always also compute canonical RREF for exact classification & null space
  const rrefRes = mode === 'rref' ? elim : eliminateMatrix(A, { b: hasRhs ? b : null, mode: 'rref', partialPivoting: true, tol });

  const R = rrefRes.matrix;
  const rank = rrefRes.rank;
  const nullity = n - rank;
  const leftNullity = m - rank;

  // Four fundamental subspaces
  const columnSpaceBasis = rrefRes.pivotCols.map((c) => A.map((row) => row[c]));
  const rowSpaceBasis = [];
  for (let i = 0; i < rank; i++) {
    rowSpaceBasis.push(R[i].slice(0, n).map((v) => cleanZero(v, tol)));
  }
  const nullSpaceBasis = [];
  for (const fc of rrefRes.freeCols) {
    const v = new Array(n).fill(0);
    v[fc] = 1;
    for (const { row, col } of rrefRes.pivots) {
      v[col] = cleanZero(-R[row][fc], tol);
    }
    nullSpaceBasis.push(v);
  }
  const leftNullSpaceBasis = computeNullSpace(matTranspose(A), tol);

  // Classify system Ax = b when b is supplied
  let status = 'homogeneous';
  let statusHe = 'ניתוח מטריצה (ללא וקטור b)';
  let contradictionRow = null;
  let particularSolution = null;
  let residualNorm = 0;

  if (hasRhs) {
    // Check for inconsistent row [0 ... 0 | d != 0] (scale-relative to ||b||_2)
    const bNorm = vecNorm(b);
    const rhsTol = bNorm > 0 ? tol * bNorm : tol;
    for (let i = rank; i < m; i++) {
      if (Math.abs(R[i][n]) > rhsTol) {
        contradictionRow = i;
        break;
      }
    }

    if (contradictionRow !== null) {
      status = 'inconsistent';
      statusHe = 'אין פתרון (מערכת לא עקבית — קיימת שורת סתירה)';
    } else {
      // Consistent: particular solution sets all free vars to 0
      const maxAbsA = Math.max(...A.flatMap((row) => row.map((v) => Math.abs(v))));
      const solCleanTol = maxAbsA > 0 && bNorm > 0 ? tol * 0.1 * (bNorm / maxAbsA) : tol;
      particularSolution = new Array(n).fill(0);
      for (const { row, col } of rrefRes.pivots) {
        particularSolution[col] = cleanZero(R[row][n], solCleanTol);
      }
      const Ax = matVecMul(A, particularSolution);
      residualNorm = vecNorm(Ax.map((v, i) => v - b[i]));
      if (nullity === 0) {
        status = 'unique';
        statusHe = 'פתרון יחיד (דרגה מלאה לעמודות)';
      } else {
        status = 'infinite';
        statusHe = `אינסוף פתרונות (משפחה פרמטרית מממד ${nullity})`;
      }
    }
  }

  // Square-matrix extra properties (scale-relative tolerances so micro-scale invertible matrices work)
  const isSquare = m === n;
  const maxAbsA = Math.max(...A.flatMap((row) => row.map((v) => Math.abs(v))));
  const luTol = maxAbsA > 0 ? tol * maxAbsA : tol;
  const detTol = maxAbsA > 0 ? tol * Math.pow(maxAbsA, n) : tol;
  const det = isSquare ? cleanZero(matDet(A, luTol), detTol) : null;
  const trace = isSquare ? cleanZero(matTrace(A), maxAbsA > 0 ? tol * maxAbsA : tol) : null;
  let inverse = null;
  if (isSquare && rank === n && Math.abs(det) > detTol) {
    try {
      inverse = matInv(A, luTol);
    } catch {
      inverse = null;
    }
  }

  // Build parametric string when consistent
  let parametricFormula = '';
  if (hasRhs && particularSolution) {
    const terms = [formatVectorAscii(particularSolution, 3)];
    nullSpaceBasis.forEach((v, idx) => {
      terms.push(`t${idx + 1}·${formatVectorAscii(v, 3)}`);
    });
    parametricFormula = `x = ${terms.join(' + ')}`;
  }

  return {
    rows: m,
    cols: n,
    A: matClone(A),
    b: hasRhs ? b.slice() : null,
    hasRhs,
    mode,
    elim,
    rrefMatrix: R,
    pivots: rrefRes.pivots,
    pivotCols: rrefRes.pivotCols,
    freeCols: rrefRes.freeCols,
    rank,
    nullity,
    leftNullity,
    status,
    statusHe,
    contradictionRow,
    particularSolution,
    residualNorm,
    parametricFormula,
    subspaces: {
      columnSpace: columnSpaceBasis,
      rowSpace: rowSpaceBasis,
      nullSpace: nullSpaceBasis,
      leftNullSpace: leftNullSpaceBasis,
    },
    isSquare,
    det,
    trace,
    inverse,
  };
}

// ============================================================================
// 2. EIGEN-DECOMPOSITION & DIAGONALIZATION (REAL SYMMETRIC + GENERAL REAL n x n)
// ============================================================================

export const EIGEN_PRESETS = [
  {
    id: 'sym-2x2',
    nameHe: 'מטריצה סימטרית 2×2 (אורתוגונלית)',
    shortName: 'סימטרית 2×2',
    descriptionHe: 'מטריצה סימטרית עם ערכים עצמיים ממשיים λ = 4, 2 ווקטורים עצמיים אורתוגונליים לחלוטין.',
    A: [
      [3, 1],
      [1, 3],
    ],
  },
  {
    id: 'nonsym-real-2x2',
    nameHe: 'מטריצה לא-סימטרית 2×2 (לכסינה)',
    shortName: 'לא-סימטרית 2×2',
    descriptionHe: 'ערכים עצמיים ממשיים שונים λ = 5, 2 — לכסינה (A = PDP⁻¹) אך הווקטורים העצמיים אינם ניצבים.',
    A: [
      [4, 1],
      [2, 3],
    ],
  },
  {
    id: 'complex-rot-2x2',
    nameHe: 'סיבוב ומתיחה 2×2 (ע״ע מרוכבים)',
    shortName: 'מרוכבים 2×2',
    descriptionHe: 'ערכים עצמיים צמודים מרוכבים λ = 1 ± 2i — אין כיוון שמור במישור הממשי.',
    A: [
      [1, -2],
      [2, 1],
    ],
  },
  {
    id: 'defective-2x2',
    nameHe: 'מטריצת גזירה פגומה (לא לכסינה!)',
    shortName: 'גזירה פגומה 2×2',
    descriptionHe: 'ריבוי אלגברי AM = 2 אך ריבוי גיאומטרי GM = 1 עבור λ = 2 — דוגמה קלאסית למטריצה לא לכסינה.',
    A: [
      [2, 1],
      [0, 2],
    ],
  },
  {
    id: 'modes-3x3',
    nameHe: 'אופני תנודה טבעיים 3-DOF (קשיחות)',
    shortName: 'תנודות 3-DOF',
    descriptionHe: 'מטריצת קשיחות סימטרית של 3 מסות וקפיצים: λ = 2+√2, 2, 2−√2 (פרופורציוניים ל-ωₙ²).',
    A: [
      [2, -1, 0],
      [-1, 2, -1],
      [0, -1, 2],
    ],
  },
  {
    id: 'stress-3x3',
    nameHe: 'טנזור מאמצים תלת-ממדי (3×3 סימטרי)',
    shortName: 'טנזור מאמצים 3×3',
    descriptionHe: 'טנזור מאמץ קושי תלת-ממדי: הערכים העצמיים הם המאמצים הראשיים σ₁, σ₂, σ₃.',
    A: [
      [80, 20, 0],
      [20, 40, -15],
      [0, -15, -20],
    ],
  },
  {
    id: 'nonsym-3x3',
    nameHe: 'מטריצה 3×3 לא-סימטרית (1 ממשי + 2 מרוכבים)',
    shortName: 'מעורבת 3×3',
    descriptionHe: 'סיבוב סביב ציר z יחד עם מתיחה צירית: λ₁ = 3, λ₂,₃ = 1 ± 2i.',
    A: [
      [1, -2, 0],
      [2, 1, 0],
      [0, 0, 3],
    ],
  },
];

export function isMatrixSymmetric(A, tol = 1e-9) {
  const [m, n] = matShape(A);
  if (m !== n) return false;
  const frob = matNormFrob(A);
  const scale = frob > 0 ? frob : 1;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(A[i][j] - A[j][i]) > tol * scale) return false;
    }
  }
  return true;
}

/**
 * Exact characteristic polynomial p(λ) = det(λI - A) = λ^n + c_{n-1} λ^{n-1} + ... + c_0
 * returned in descending-power order `[1, c_{n-1}, ..., c_0]`.
 * Uses exact closed-form invariants for n=1,2,3 and Faddeev-LeVerrier for n >= 4.
 */
export function characteristicPolynomial(A) {
  const [m, n] = validateMatrix(A, 'characteristicPolynomial');
  if (m !== n) throw new RangeError('characteristicPolynomial: מטריצה חייבת להיות ריבועית');

  if (n === 1) return [1, -A[0][0]];
  if (n === 2) {
    const tr = A[0][0] + A[1][1];
    const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    return [1, -tr, det];
  }
  if (n === 3) {
    const tr = A[0][0] + A[1][1] + A[2][2];
    const m01 = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    const m02 = A[0][0] * A[2][2] - A[0][2] * A[2][0];
    const m12 = A[1][1] * A[2][2] - A[1][2] * A[2][1];
    const det = matDet(A);
    return [1, -tr, m01 + m02 + m12, -det];
  }

  // Faddeev-LeVerrier for n >= 4
  const coeffs = [1];
  let M = matCreate(n, n, 0);
  for (let k = 1; k <= n; k++) {
    const AM = k === 1 ? A : matMul(A, M);
    const ck = -matTrace(AM) / k;
    coeffs.push(ck);
    M = matAdd(AM, matScale(matIdentity(n), ck));
  }
  return coeffs;
}

export function formatCharPoly(coeffs, sigFigs = 4) {
  const deg = coeffs.length - 1;
  const parts = [];
  for (let i = 0; i <= deg; i++) {
    const c = cleanZero(coeffs[i], 1e-10);
    if (c === 0) continue;
    const p = deg - i;
    const absC = Math.abs(c);
    const sign = parts.length === 0 ? (c < 0 ? '−' : '') : c < 0 ? ' − ' : ' + ';
    const showCoeff = p === 0 || Math.abs(absC - 1) > 1e-9;
    const cStr = showCoeff ? formatNum(absC, { sigFigs }) : '';
    const varStr = p === 0 ? '' : p === 1 ? 'λ' : `λ^${p}`;
    parts.push(`${sign}${cStr}${varStr}`);
  }
  return parts.length > 0 ? `p(λ) = ${parts.join('')}` : 'p(λ) = 0';
}

/**
 * Complex RREF for finding exact null space of (A - λI) over ℂ.
 */
function complexNullSpace(M, tol = 1e-7) {
  const rows = M.length;
  const cols = M[0].length;
  const A = M.map((row) => row.map((z) => complex(z.re, z.im)));
  const pivots = [];
  let r = 0;

  for (let c = 0; c < cols && r < rows; c++) {
    let pivotRow = r;
    let maxVal = cAbs(A[r][c]);
    for (let i = r + 1; i < rows; i++) {
      const v = cAbs(A[i][c]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = i;
      }
    }
    if (maxVal <= tol) continue;

    if (pivotRow !== r) {
      [A[r], A[pivotRow]] = [A[pivotRow], A[r]];
    }
    const pv = A[r][c];
    for (let j = c; j < cols; j++) {
      A[r][j] = cDiv(A[r][j], pv);
    }
    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const factor = A[i][c];
      if (cAbs(factor) <= tol * 0.01) {
        A[i][c] = C_ZERO;
        continue;
      }
      for (let j = c; j < cols; j++) {
        A[i][j] = cSub(A[i][j], cMul(factor, A[r][j]));
      }
      A[i][c] = C_ZERO;
    }
    pivots.push({ row: r, col: c });
    r++;
  }

  const pivotSet = new Set(pivots.map((p) => p.col));
  const basis = [];
  for (let fc = 0; fc < cols; fc++) {
    if (pivotSet.has(fc)) continue;
    const vec = Array.from({ length: cols }, () => C_ZERO);
    vec[fc] = C_ONE;
    for (const { row, col } of pivots) {
      vec[col] = complex(-A[row][fc].re, -A[row][fc].im);
    }
    // Normalize to unit Euclidean norm and align phase so largest component is real positive
    let norm2 = 0;
    let maxIdx = 0;
    let maxMag = -1;
    for (let i = 0; i < cols; i++) {
      const mag = cAbs(vec[i]);
      norm2 += mag * mag;
      if (mag > maxMag) {
        maxMag = mag;
        maxIdx = i;
      }
    }
    const norm = Math.sqrt(norm2);
    if (norm > EPS) {
      const phase = maxMag > EPS ? cDiv(cConj(vec[maxIdx]), complex(maxMag, 0)) : C_ONE;
      const unit = vec.map((z) => {
        const w = cMul(cDiv(z, complex(norm, 0)), phase);
        return complex(cleanZero(w.re, 1e-11), cleanZero(w.im, 1e-11));
      });
      basis.push(unit);
    }
  }
  return basis;
}

/**
 * Invert an n x n complex matrix via Gauss-Jordan partial pivoting.
 */
function complexMatInv(M, tol = 1e-10) {
  const n = M.length;
  const aug = M.map((row, i) => [
    ...row.map((z) => complex(z.re, z.im)),
    ...Array.from({ length: n }, (_, j) => (i === j ? C_ONE : C_ZERO)),
  ]);

  for (let c = 0; c < n; c++) {
    let pivotRow = c;
    let maxVal = cAbs(aug[c][c]);
    for (let i = c + 1; i < n; i++) {
      const v = cAbs(aug[i][c]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = i;
      }
    }
    if (maxVal <= tol) return null;
    if (pivotRow !== c) [aug[c], aug[pivotRow]] = [aug[pivotRow], aug[c]];
    const pv = aug[c][c];
    for (let j = c; j < 2 * n; j++) aug[c][j] = cDiv(aug[c][j], pv);
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const f = aug[i][c];
      if (cAbs(f) <= 1e-15) continue;
      for (let j = c; j < 2 * n; j++) {
        aug[i][j] = cSub(aug[i][j], cMul(f, aug[c][j]));
      }
    }
  }
  return aug.map((row) => row.slice(n));
}

function complexMatMul(A, B) {
  const m = A.length;
  const kLen = A[0].length;
  const n = B[0].length;
  const C = Array.from({ length: m }, () => Array.from({ length: n }, () => C_ZERO));
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < kLen; k++) {
      const aik = A[i][k];
      for (let j = 0; j < n; j++) {
        C[i][j] = cAdd(C[i][j], cMul(aik, B[k][j]));
      }
    }
  }
  return C;
}

/**
 * Compute full eigen-decomposition & diagonalization of a real square matrix A.
 * - Symmetric matrices use Jacobi orthogonal solver (guaranteed real, orthonormal Q).
 * - General real matrices use exact characteristic polynomial + Aberth-Ehrlich + cluster
 *   Vieta-mean refinement + complex null-space eigenspaces (handles real, complex conjugate,
 *   repeated non-defective, and defective non-diagonalizable matrices!).
 */
export function eigenDecompose(A, { tol = 1e-9 } = {}) {
  const [m, n] = validateMatrix(A, 'eigenDecompose');
  if (m !== n) throw new RangeError('eigenDecompose: מטריצה חייבת להיות ריבועית');

  const frob = matNormFrob(A);
  const scale = frob > 0 ? frob : 1;
  const symmetric = isMatrixSymmetric(A, 1e-12);
  const trace = cleanZero(matTrace(A), 1e-14 * scale);
  const detTol = n === 2
    ? 1e-14 * (Math.abs(A[0][0] * A[1][1]) + Math.abs(A[0][1] * A[1][0]))
    : 1e-14 * Math.pow(scale, n);
  const detRaw = n === 2 ? A[0][0] * A[1][1] - A[0][1] * A[1][0] : matDet(A, 0);
  const det = cleanZero(detRaw, detTol);
  const charPoly = characteristicPolynomial(A);
  const charPolyStr = formatCharPoly(charPoly);
  // Only snap tiny Jacobi/polynomial roundoff eigenvalues to 0 when det == 0
  const canHaveZeroEig = det === 0;
  const cleanEigRe = (x) => (canHaveZeroEig ? cleanZero(x, 1e-12 * scale) : x);

  let pairs = []; // { value: Complex, vector: Complex[] }
  let eigenspaces = []; // { value: Complex, algMult, geomMult, vectors: Complex[][], isReal }
  let allReal = true;
  let diagonalizable = false;
  let P = null;
  let PInv = null;
  let D = null;
  let reconstructionError = null;
  let orthogonalityError = null;

  if (symmetric) {
    const jac = eigenSymmetric(A);
    const rawVals = jac.values.map((v) => complex(cleanEigRe(v), 0));
    const rawVecs = jac.vectors.map((vec) => vec.map((x) => complex(cleanZero(x, 1e-11), 0)));

    // Group repeated eigenvalues for AM / GM reporting
    const groups = [];
    for (let i = 0; i < n; i++) {
      const existing = groups.find((g) => Math.abs(g.value.re - rawVals[i].re) <= 1e-6 * scale);
      if (existing) {
        existing.indices.push(i);
      } else {
        groups.push({ value: rawVals[i], indices: [i] });
      }
    }

    for (const g of groups) {
      const meanRe = g.indices.reduce((s, idx) => s + rawVals[idx].re, 0) / g.indices.length;
      const val = complex(cleanEigRe(meanRe), 0);
      const vecs = g.indices.map((idx) => rawVecs[idx]);
      eigenspaces.push({
        value: val,
        algMult: g.indices.length,
        geomMult: g.indices.length,
        vectors: vecs,
        isReal: true,
      });
      for (const vec of vecs) {
        pairs.push({ value: val, vector: vec, isReal: true });
      }
    }

    allReal = true;
    diagonalizable = true;
    // Build real Q, D, Q^T
    const Q = matCreate(n, n, 0);
    const Dmat = matCreate(n, n, 0);
    for (let k = 0; k < n; k++) {
      Dmat[k][k] = pairs[k].value.re;
      for (let i = 0; i < n; i++) Q[i][k] = pairs[k].vector[i].re;
    }
    const Qt = matTranspose(Q);
    P = Q;
    PInv = Qt;
    D = Dmat;
    reconstructionError = matNormFrob(matSub(matMul(matMul(Q, Dmat), Qt), A));
    orthogonalityError = matNormFrob(matSub(matMul(Qt, Q), matIdentity(n)));
  } else {
    // General non-symmetric real matrix
    const valCleanTol = 1e-11 * scale;
    const clusters = [];

    if (n === 2) {
      // Cancellation-free discriminant (a-d)^2 + 4bc and Citardauq sign choice for real 2x2 eigenvalues
      const a00 = A[0][0];
      const a01 = A[0][1];
      const a10 = A[1][0];
      const a11 = A[1][1];
      const trExact = a00 + a11;
      const detExact = a00 * a11 - a01 * a10;
      const diff = a00 - a11;
      const disc = diff * diff + 4 * a01 * a10;
      let r1;
      let r2;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        const q = 0.5 * (trExact + (trExact >= 0 ? s : -s));
        r1 = complex(q, 0);
        r2 = complex(Math.abs(q) > 0 ? detExact / q : trExact - q, 0);
      } else {
        const s = Math.sqrt(-disc);
        r1 = complex(0.5 * trExact, 0.5 * s);
        r2 = complex(0.5 * trExact, -0.5 * s);
      }
      if (cAbs(cSub(r1, r2)) <= 1e-9 * scale) {
        clusters.push({
          items: [r1, r2],
          mean: complex(0.5 * (r1.re + r2.re), 0.5 * (r1.im + r2.im)),
        });
      } else {
        clusters.push({ items: [r1], mean: r1 });
        clusters.push({ items: [r2], mean: r2 });
      }
    } else {
      // Square-free multiplicity-aware root finder handles Jordan blocks (e.g. J_4(2)) without
      // O(eps^(1/m)) splitting while preserving close distinct eigenvalues!
      const entries = polyRootsWithMultiplicity(charPoly, { gcdTol: 1e-11 });
      const hasExactMult = entries.some((e) => e.multiplicity > 1);
      const mergeTol = hasExactMult ? 1e-9 * scale : 1e-7 * scale;

      for (const { root, multiplicity } of entries) {
        const found = clusters.find((cl) => cAbs(cSub(cl.mean, root)) <= mergeTol);
        if (found) {
          for (let k = 0; k < multiplicity; k++) found.items.push(root);
          const reSum = found.items.reduce((s, z) => s + z.re, 0);
          const imSum = found.items.reduce((s, z) => s + z.im, 0);
          found.mean = complex(reSum / found.items.length, imSum / found.items.length);
        } else {
          const items = Array.from({ length: multiplicity }, () => root);
          clusters.push({ items, mean: root });
        }
      }

      // Polish any clustered m-fold root to machine precision via Newton on p^(m-1)(λ) = 0
      for (const cl of clusters) {
        const mOrd = cl.items.length;
        if (mOrd <= 1) continue;
        let g = charPoly;
        for (let d = 0; d < mOrd - 1; d++) g = polyDeriv(g);
        const gp = polyDeriv(g);
        let z = cl.mean;
        let ok = true;
        for (let iter = 0; iter < 8; iter++) {
          const gv = polyEvalComplex(g, z);
          const gpv = polyEvalComplex(gp, z);
          if (cAbs(gpv) <= 1e-15 * Math.pow(scale, Math.max(1, n - mOrd))) {
            ok = false;
            break;
          }
          const dz = cDiv(gv, gpv);
          z = cSub(z, dz);
          if (cAbs(dz) <= 1e-14 * Math.max(scale, cAbs(z))) break;
        }
        if (ok && cAbs(cSub(z, cl.mean)) <= 5e-5 * scale) {
          if (cAbs(polyEvalComplex(charPoly, z)) <= Math.max(1e-8 * Math.pow(scale, n), cAbs(polyEvalComplex(charPoly, cl.mean)))) {
            cl.mean = z;
          }
        }
      }
    }

    // Sort clusters: real descending first, then complex by descending real part then positive imaginary first
    clusters.sort((a, b) => {
      const aReal = Math.abs(a.mean.im) < 1e-7 * scale;
      const bReal = Math.abs(b.mean.im) < 1e-7 * scale;
      if (aReal !== bReal) return aReal ? -1 : 1;
      if (Math.abs(b.mean.re - a.mean.re) > 1e-9 * scale) return b.mean.re - a.mean.re;
      return b.mean.im - a.mean.im;
    });

    const nullTol = 1e-9 * scale;
    for (const cl of clusters) {
      const isReal = Math.abs(cl.mean.im) < 1e-7 * scale;
      const val = complex(n === 2 ? cl.mean.re : cleanEigRe(cl.mean.re), isReal ? 0 : cleanZero(cl.mean.im, valCleanTol));
      if (!isReal) allReal = false;

      // Build M = A - val * I
      const M = A.map((row, i) =>
        row.map((a, j) => (i === j ? complex(a - val.re, -val.im) : complex(a, 0)))
      );
      let basis = complexNullSpace(M, nullTol);
      // Fallback: if numerical tolerance slightly missed a simple eigenvector, relax minimally
      if (basis.length === 0) {
        basis = complexNullSpace(M, 1e-6 * scale);
      }
      if (basis.length === 0) {
        basis = complexNullSpace(M, 1e-4 * scale);
      }
      // Trim to algebraic multiplicity if numerical noise created extra vector
      if (basis.length > cl.items.length) {
        basis = basis.slice(0, cl.items.length);
      }

      eigenspaces.push({
        value: val,
        algMult: cl.items.length,
        geomMult: basis.length,
        vectors: basis,
        isReal,
      });

      for (const vec of basis) {
        pairs.push({ value: val, vector: vec, isReal });
      }
    }

    diagonalizable = pairs.length === n;

    if (diagonalizable) {
      if (allReal) {
        const Preal = matCreate(n, n, 0);
        const Dreal = matCreate(n, n, 0);
        for (let k = 0; k < n; k++) {
          Dreal[k][k] = pairs[k].value.re;
          for (let i = 0; i < n; i++) Preal[i][k] = pairs[k].vector[i].re;
        }
        try {
          const PInvReal = matInv(Preal, 1e-12);
          P = Preal;
          PInv = PInvReal;
          D = Dreal;
          reconstructionError = matNormFrob(matSub(matMul(matMul(Preal, Dreal), PInvReal), A));
        } catch {
          diagonalizable = false;
        }
      } else {
        // Complex diagonalization A = P * D * P^-1 over C
        const Pc = Array.from({ length: n }, (_, i) =>
          Array.from({ length: n }, (_, k) => pairs[k].vector[i])
        );
        const Dc = Array.from({ length: n }, (_, i) =>
          Array.from({ length: n }, (_, j) => (i === j ? pairs[i].value : C_ZERO))
        );
        const PcInv = complexMatInv(Pc, 1e-11);
        if (PcInv) {
          const recon = complexMatMul(complexMatMul(Pc, Dc), PcInv);
          let err2 = 0;
          for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
              const d = cSub(recon[i][j], complex(A[i][j], 0));
              err2 += d.re * d.re + d.im * d.im;
            }
          }
          P = Pc;
          PInv = PcInv;
          D = Dc;
          reconstructionError = Math.sqrt(err2);
        } else {
          diagonalizable = false;
        }
      }
    }
  }

  // Eigenpair residual max ||A v - λ v||_2
  let maxEigenpairResidual = 0;
  for (const pr of pairs) {
    let r2 = 0;
    for (let i = 0; i < n; i++) {
      let av = C_ZERO;
      for (let j = 0; j < n; j++) {
        av = cAdd(av, cMul(complex(A[i][j], 0), pr.vector[j]));
      }
      const lv = cMul(pr.value, pr.vector[i]);
      const diff = cSub(av, lv);
      r2 += diff.re * diff.re + diff.im * diff.im;
    }
    maxEigenpairResidual = Math.max(maxEigenpairResidual, Math.sqrt(r2));
  }

  // Expand full list of n eigenvalues (with algebraic multiplicity)
  const eigenvalues = [];
  for (const es of eigenspaces) {
    for (let k = 0; k < es.algMult; k++) eigenvalues.push(es.value);
  }
  const spectralRadius = Math.max(...eigenvalues.map((z) => cAbs(z)));

  // Definiteness classification for symmetric matrices
  let definitenessHe = null;
  if (symmetric) {
    const reals = eigenvalues.map((z) => z.re);
    if (reals.every((v) => v > tol * scale)) definitenessHe = 'חיובית לחלוטין (SPD: כל λ > 0)';
    else if (reals.every((v) => v >= -tol * scale)) definitenessHe = 'חיובית למחצה (PSD: כל λ ≥ 0)';
    else if (reals.every((v) => v < -tol * scale)) definitenessHe = 'שלילית לחלוטין (כל λ < 0)';
    else if (reals.every((v) => v <= tol * scale)) definitenessHe = 'שלילית למחצה (כל λ ≤ 0)';
    else definitenessHe = 'לא מוגדרת (Indefinite: ע״ע חיוביים ושליליים)';
  }

  // Trace & determinant sanity checks from eigenvalues
  let eigSum = C_ZERO;
  let eigProd = C_ONE;
  for (const z of eigenvalues) {
    eigSum = cAdd(eigSum, z);
    eigProd = cMul(eigProd, z);
  }

  return {
    n,
    A: matClone(A),
    symmetric,
    allReal,
    diagonalizable,
    defective: !diagonalizable,
    trace,
    det,
    spectralRadius,
    charPoly,
    charPolyStr,
    eigenvalues,
    eigenspaces,
    pairs,
    P,
    D,
    PInv,
    reconstructionError,
    orthogonalityError,
    maxEigenpairResidual,
    traceCheckErr: Math.abs(eigSum.re - trace),
    detCheckErr: Math.abs(eigProd.re - det),
    definitenessHe,
  };
}

// ============================================================================
// 3. SINGULAR VALUE DECOMPOSITION (ONE-SIDED JACOBI SVD), LOW-RANK & PSEUDOINVERSE
// ============================================================================

export const SVD_PRESETS = [
  {
    id: 'rotated-diag-2x2',
    nameHe: 'מטריצה 2×2 מסובבת (σ₁=5, σ₂=2)',
    shortName: '2×2 (σ=5,2)',
    descriptionHe: 'Q₁(35°)·diag(5,2)·Q₂(−25°)ᵀ — דוגמת ייחוס אנליטית שערכיה הסינגולריים המדויקים הם 5 ו-2.',
    A: (() => {
      const a = (35 * Math.PI) / 180;
      const b = (-25 * Math.PI) / 180;
      const Q1 = [[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]];
      const Q2 = [[Math.cos(b), -Math.sin(b)], [Math.sin(b), Math.cos(b)]];
      return matMul(matMul(Q1, [[5, 0], [0, 2]]), matTranspose(Q2)).map((row) =>
        row.map((v) => Number(v.toFixed(6)))
      );
    })(),
  },
  {
    id: 'shear-2x2',
    nameHe: 'גזירה 2×2 (σ₁=2, σ₂=0.5)',
    shortName: 'גזירה 2×2',
    descriptionHe: 'מטריצת גזירה A = [[1, 1.5], [0, 1]]: לא-סימטרית ופגומה בפירוק עצמי, אך בעלת SVD מושלם עם σ₁=2, σ₂=0.5!',
    A: [
      [1, 1.5],
      [0, 1],
    ],
  },
  {
    id: 'rect-2x3',
    nameHe: 'מטריצה רחבה 2×3 (σ₁=5, σ₂=3)',
    shortName: 'רחבה 2×3',
    descriptionHe: 'דוגמת הספר הקלאסית [[3,2,2],[2,3,−2]] עם ערכים סינגולריים שלמים מדויקים σ₁ = 5, σ₂ = 3.',
    A: [
      [3, 2, 2],
      [2, 3, -2],
    ],
  },
  {
    id: 'rect-3x2',
    nameHe: 'מטריצה גבוהה 3×2 (ריבועים פחותים)',
    shortName: 'גבוהה 3×2',
    descriptionHe: 'מערכת עודפת 3×2: ה-SVD מגדיר מיד את ההופכית המדומה A⁺ = VΣ⁺Uᵀ לפתרון ריבועים פחותים.',
    A: [
      [1, 2],
      [2, 1],
      [1, -1],
    ],
  },
  {
    id: 'rank-def-3x3',
    nameHe: 'מטריצה 3×3 בדרגה 2 (σ₃ = 0)',
    shortName: 'דרגה חסרה 3×3',
    descriptionHe: 'עמודה 3 היא סכום שתי הראשונות ולכן σ₃ = 0, מספר ההתניה ∞ וקירוב דרגה 2 משחזר את A ללא שגיאה.',
    A: [
      [1, 2, 3],
      [2, 5, 7],
      [3, 7, 10],
    ],
  },
  {
    id: 'compress-4x3',
    nameHe: 'דחיסת מטריצת נתונים 4×3 (אקרט–יאנג)',
    shortName: 'דחיסה 4×3',
    descriptionHe: 'דעיכה חדה בערכים הסינגולריים — קירוב דרגה 1 או 2 שומר מעל 95% מאנרגיית המטריצה.',
    A: [
      [4, 2, 1],
      [8, 4.1, 2.2],
      [2, 1.2, 0.4],
      [6, 2.9, 1.6],
    ],
  },
];

/**
 * Complete an orthonormal basis of R^m starting from `cols` (each length m, already orthonormal).
 * Uses twice-iterated Modified Gram-Schmidt (DGKS) for machine-precision orthogonality.
 */
function completeOrthonormalBasis(cols, m) {
  const basis = cols.map((v) => v.slice());
  for (let eIdx = 0; eIdx < m && basis.length < m; eIdx++) {
    const v = new Array(m).fill(0);
    v[eIdx] = 1;
    // Two passes of MGS for numerical stability
    for (let pass = 0; pass < 2; pass++) {
      for (const q of basis) {
        const dot = vecDot(q, v);
        for (let i = 0; i < m; i++) v[i] -= dot * q[i];
      }
    }
    const norm = vecNorm(v);
    if (norm > 1e-6) {
      basis.push(v.map((x) => x / norm));
    }
  }
  return basis;
}

/**
 * Internal One-Sided Hestenes-Jacobi SVD for tall/square matrix A (m >= n).
 * Operates directly on columns of A without forming A^T A, preserving full accuracy
 * even for severely ill-conditioned matrices!
 */
function svdTallJacobi(A, { maxSweeps = 60, tol = 1e-14 } = {}) {
  const [m, n] = matShape(A);
  // Store B column-major for fast column dot products and rotations
  const Bcols = Array.from({ length: n }, (_, j) => Array.from({ length: m }, (_, i) => A[i][j]));
  const Vcols = Array.from({ length: n }, (_, j) =>
    Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))
  );

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let converged = true;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const bp = Bcols[p];
        const bq = Bcols[q];
        let alpha = 0;
        let beta = 0;
        let gamma = 0;
        for (let i = 0; i < m; i++) {
          alpha += bp[i] * bp[i];
          beta += bq[i] * bq[i];
          gamma += bp[i] * bq[i];
        }
        const denom = Math.sqrt(alpha * beta);
        if (denom <= 1e-300) continue;
        if (Math.abs(gamma) <= tol * denom) continue;

        converged = false;
        const zeta = (beta - alpha) / (2 * gamma);
        const t =
          zeta >= 0
            ? 1 / (zeta + Math.hypot(1, zeta))
            : -1 / (-zeta + Math.hypot(1, zeta));
        const c = 1 / Math.hypot(1, t);
        const s = t * c;

        for (let i = 0; i < m; i++) {
          const x = bp[i];
          const y = bq[i];
          bp[i] = c * x - s * y;
          bq[i] = s * x + c * y;
        }
        const vp = Vcols[p];
        const vq = Vcols[q];
        for (let i = 0; i < n; i++) {
          const x = vp[i];
          const y = vq[i];
          vp[i] = c * x - s * y;
          vq[i] = s * x + c * y;
        }
      }
    }
    if (converged) break;
  }

  // Extract singular values & sort descending
  const items = Array.from({ length: n }, (_, j) => ({
    sigma: vecNorm(Bcols[j]),
    bCol: Bcols[j],
    vCol: Vcols[j],
  }));
  items.sort((a, b) => b.sigma - a.sigma);

  const sigmaMax = items.length > 0 ? items[0].sigma : 0;
  const zeroThresh = sigmaMax * 1e-14;

  const S = items.map((it) => (it.sigma < zeroThresh ? 0 : it.sigma));
  const uLeading = [];
  for (let j = 0; j < n; j++) {
    if (S[j] > 0) {
      const inv = 1 / items[j].sigma;
      const u = items[j].bCol.map((x) => x * inv);
      // Re-orthogonalize against previous u vectors for ultra-tight orthogonality
      for (const prev of uLeading) {
        const d = vecDot(prev, u);
        for (let i = 0; i < m; i++) u[i] -= d * prev[i];
      }
      const un = vecNorm(u);
      uLeading.push(un > EPS ? u.map((x) => x / un) : u);
    }
  }
  const uFullCols = completeOrthonormalBasis(uLeading, m);

  // Assemble row-major U (m x m) and V (n x n)
  const U = matCreate(m, m, 0);
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) U[i][j] = cleanZero(uFullCols[j][i], 1e-15);
  }
  const V = matCreate(n, n, 0);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) V[i][j] = cleanZero(items[j].vCol[i], 1e-15);
  }

  return { U, S, V };
}

/**
 * Full Singular Value Decomposition: A = U * Sigma * V^T for any real m x n matrix A.
 * Returns U (m x m), Sigma (m x n), V (n x n), Vt (n x n), S (length min(m,n)),
 * rank, conditionNumber, Moore-Penrose pseudoinverse A^+, rank-1 layers, and exact errors.
 */
export function computeSVD(A, { rankTol = null } = {}) {
  const [m, n] = validateMatrix(A, 'computeSVD');
  const p = Math.min(m, n);

  let U;
  let S;
  let V;
  if (m >= n) {
    ({ U, S, V } = svdTallJacobi(A));
  } else {
    // A^T = V * Sigma^T * U^T
    const resT = svdTallJacobi(matTranspose(A));
    U = resT.V;
    S = resT.S;
    V = resT.U;
  }

  const Sigma = matCreate(m, n, 0);
  for (let i = 0; i < p; i++) Sigma[i][i] = S[i];
  const Vt = matTranspose(V);

  const sigmaMax = S.length > 0 ? S[0] : 0;
  const effTol = rankTol ?? Math.max(m, n) * Number.EPSILON * sigmaMax * 100;
  let rank = 0;
  for (let i = 0; i < p; i++) {
    if (S[i] > effTol) rank++;
  }

  const sigmaMinPos = rank > 0 ? S[rank - 1] : 0;
  const sigmaMin = S.length > 0 ? S[p - 1] : 0;
  const conditionNumber =
    rank < p || sigmaMin <= effTol ? Infinity : sigmaMax / sigmaMin;
  const effectiveConditionNumber =
    rank > 0 && sigmaMinPos > effTol ? sigmaMax / sigmaMinPos : Infinity;

  // Norms & energy spectrum
  const norm2 = sigmaMax;
  const energyTerms = S.map((s) => s * s);
  const totalEnergy = energyTerms.reduce((acc, v) => acc + v, 0);
  const normFrob = Math.sqrt(totalEnergy);
  const energyShare = energyTerms.map((e) => (totalEnergy > 0 ? e / totalEnergy : 0));
  const energyCumulative = [];
  let runE = 0;
  for (let i = 0; i < p; i++) {
    runE += energyShare[i];
    energyCumulative.push(runE);
  }

  // Rank-1 outer product layers: layer_k = sigma_k * u_k * v_k^T
  const rank1Terms = [];
  for (let k = 0; k < p; k++) {
    const uk = Array.from({ length: m }, (_, i) => U[i][k]);
    const vk = Array.from({ length: n }, (_, j) => V[j][k]);
    const outer = matCreate(m, n, 0);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        outer[i][j] = S[k] * uk[i] * vk[j];
      }
    }
    rank1Terms.push({ index: k + 1, sigma: S[k], u: uk, v: vk, matrix: outer });
  }

  // Moore-Penrose pseudoinverse A^+ = V * Sigma^+ * U^T (n x m)
  const SigmaPlus = matCreate(n, m, 0);
  for (let i = 0; i < rank; i++) {
    SigmaPlus[i][i] = 1 / S[i];
  }
  const pseudoInverse = matMul(matMul(V, SigmaPlus), matTranspose(U));

  // Reconstruction and orthogonality diagnostics
  const recon = matMul(matMul(U, Sigma), Vt);
  const reconstructionError = matNormFrob(matSub(recon, A));
  const orthoUError = matNormFrob(matSub(matMul(matTranspose(U), U), matIdentity(m)));
  const orthoVError = matNormFrob(matSub(matMul(Vt, V), matIdentity(n)));

  return {
    rows: m,
    cols: n,
    p,
    A: matClone(A),
    U,
    S,
    Sigma,
    V,
    Vt,
    rank,
    conditionNumber,
    effectiveConditionNumber,
    norm2,
    normFrob,
    energyShare,
    energyCumulative,
    rank1Terms,
    pseudoInverse,
    reconstructionError,
    orthoUError,
    orthoVError,
  };
}

/**
 * Eckart-Young-Mirsky optimal rank-k approximation A_k = sum_{i=0}^{k-1} sigma_i u_i v_i^T.
 */
export function lowRankApprox(svdRes, k) {
  const { rows: m, cols: n, p, S, rank1Terms, A, normFrob } = svdRes;
  const kClamped = Math.max(0, Math.min(p, Math.round(k)));
  const Ak = matCreate(m, n, 0);
  for (let r = 0; r < kClamped; r++) {
    const term = rank1Terms[r].matrix;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) Ak[i][j] += term[i][j];
    }
  }
  const diff = matSub(A, Ak);
  const frobError = matNormFrob(diff);
  const spectralError = kClamped < p ? S[kClamped] : 0;
  let tailSq = 0;
  for (let r = kClamped; r < p; r++) tailSq += S[r] * S[r];
  const theoreticFrobError = Math.sqrt(tailSq);
  const energyRetained = normFrob > 0 ? 1 - tailSq / (normFrob * normFrob) : 1;

  return {
    k: kClamped,
    matrix: Ak,
    frobError,
    theoreticFrobError,
    spectralError,
    energyRetained,
    relativeFrobError: normFrob > 0 ? frobError / normFrob : 0,
  };
}

// ============================================================================
// 4. 2x2 LINEAR TRANSFORMATION ANALYSIS & ANIMATION (DIRECT + SVD 3-STAGE)
// ============================================================================

export const TRANSFORM_2X2_PRESETS = [
  {
    id: 'shear',
    nameHe: 'גזירה אופקית (Shear)',
    shortName: 'גזירה',
    descriptionHe: 'משמרת שטח (det = 1), דוחפת אופקית ביחס ל-y; וקטור עצמי יחיד לאורך ציר x.',
    A: [[1, 1.5], [0, 1]],
    probe: [1, 1],
  },
  {
    id: 'rotation',
    nameHe: 'סיבוב טהור 45°',
    shortName: 'סיבוב 45°',
    descriptionHe: 'העתקה אורתוגונלית משמרת אורכים וזוויות (det = 1, σ₁ = σ₂ = 1) עם ע״ע מרוכבים.',
    A: [[Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2]],
    probe: [1.5, 0.5],
  },
  {
    id: 'sym-stretch',
    nameHe: 'מתיחה סימטרית משופעת',
    shortName: 'מתיחה סימטרית',
    descriptionHe: 'כיווני הווקטורים העצמיים אורתוגונליים ומתלכדים עם צירי ה-SVD של האליפסה.',
    A: [[2, 0.6], [0.6, 1.2]],
    probe: [1, 1],
  },
  {
    id: 'reflection',
    nameHe: 'שיקוף ביחס לישר y = x',
    shortName: 'שיקוף (det=−1)',
    descriptionHe: 'הופכת מגמה (det = −1), משמרת שטח; λ₁ = +1 על ציר השיקוף, λ₂ = −1 בניצב לו.',
    A: [[0, 1], [1, 0]],
    probe: [1.5, 0.5],
  },
  {
    id: 'projection',
    nameHe: 'הטלה לדרגה 1 (קריסת שטח)',
    shortName: 'הטלה (det=0)',
    descriptionHe: 'מטריצה סינגולרית (det = 0, rank = 1): כל המישור קורס לישר y = 0.5x.',
    A: [[0.8, 0.4], [0.4, 0.2]],
    probe: [1, 1.5],
  },
  {
    id: 'squeeze',
    nameHe: 'מתיחה היפרבולית (Squeeze)',
    shortName: 'אוכף (det=1)',
    descriptionHe: 'מותחת ציר x פי 2 ומכווצת ציר y פי 0.5 — השטח נשמר (det = 1).',
    A: [[2, 0], [0, 0.5]],
    probe: [1, 1.5],
  },
  {
    id: 'spiral',
    nameHe: 'סיבוב + הגדלה (ספירלה)',
    shortName: 'סיבוב+הגדלה',
    descriptionHe: 'ערכים עצמיים מרוכבים λ = 1.2 ± 0.8i; מעגל היחידה גדל למעגל ברדיוס √2.08 ≈ 1.44.',
    A: [[1.2, -0.8], [0.8, 1.2]],
    probe: [1.2, 0.6],
  },
];

function rot2(theta) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [
    [c, -s],
    [s, c],
  ];
}

/**
 * Factor any 2x2 real matrix A into proper rotations & signed diagonal:
 *   A = R(phi) * diag(s1, s2) * R(-psi)
 * where s1 = sigma1 >= 0, s2 = sign(det A) * sigma2, and R(phi), R(-psi) in SO(2).
 * Guarantees exact smooth 3-stage SVD animation even when det(A) < 0!
 */
export function properSvd2x2(A) {
  const svd = computeSVD(A);
  const U = matClone(svd.U);
  const V = matClone(svd.V);
  let s1 = svd.S[0];
  let s2 = svd.S[1];

  // Make V proper rotation (det(V) = +1)
  if (matDet(V) < 0) {
    V[0][1] = -V[0][1];
    V[1][1] = -V[1][1];
    U[0][1] = -U[0][1];
    U[1][1] = -U[1][1];
  }
  // Make U proper rotation (det(U) = +1); move reflection sign onto s2
  if (matDet(U) < 0) {
    U[0][1] = -U[0][1];
    U[1][1] = -U[1][1];
    s2 = -s2;
  }

  const psi = Math.atan2(V[1][0], V[0][0]); // V = R(psi), so V^T = R(-psi)
  const phi = Math.atan2(U[1][0], U[0][0]); // U = R(phi)
  return {
    phi,
    psi,
    phiDeg: phi * RAD_TO_DEG,
    psiDeg: psi * RAD_TO_DEG,
    s1,
    s2,
    U,
    V,
    svd,
  };
}

/**
 * Evaluate interpolated 2x2 matrix M(t) for animation:
 * - mode === 'direct': t in [0, 1], M(t) = (1 - t)*I + t*A
 * - mode === 'svd':    t in [0, 3],
 *     [0,1]: M(t) = R(-t * psi)                         (Stage 1: V^T rotation)
 *     [1,2]: M(t) = diag(lerp(1,s1), lerp(1,s2)) * R(-psi) (Stage 2: Sigma stretch/flip)
 *     [2,3]: M(t) = R((t-2)*phi) * diag(s1,s2) * R(-psi)   (Stage 3: U rotation -> exact A)
 */
export function interpolateTransform2x2(A, t, { mode = 'direct', properSvd = null } = {}) {
  if (mode === 'svd') {
    const f = properSvd || properSvd2x2(A);
    const tc = Math.max(0, Math.min(3, t));
    if (tc <= 1) {
      return {
        matrix: rot2(-tc * f.psi),
        stage: 1,
        stageLabelHe: 'שלב 1/3: סיבוב Vᵀ (יישור וקטורים סינגולריים ימניים)',
      };
    }
    if (tc <= 2) {
      const u = tc - 1;
      const d1 = 1 + u * (f.s1 - 1);
      const d2 = 1 + u * (f.s2 - 1);
      const R1 = rot2(-f.psi);
      return {
        matrix: matMul([[d1, 0], [0, d2]], R1),
        stage: 2,
        stageLabelHe:
          f.s2 < 0
            ? 'שלב 2/3: מתיחה והיפוך מגמה Σ (מעגל ← אליפסה)'
            : 'שלב 2/3: מתיחה לאורך הצירים Σ (מעגל ← אליפסה)',
      };
    }
    const u = tc - 2;
    const R1 = rot2(-f.psi);
    const D = [[f.s1, 0], [0, f.s2]];
    const R2 = rot2(u * f.phi);
    return {
      matrix: matMul(matMul(R2, D), R1),
      stage: 3,
      stageLabelHe: 'שלב 3/3: סיבוב U (כיוון סופי A = UΣVᵀ)',
    };
  }

  // Direct linear homotopy I -> A
  const u = Math.max(0, Math.min(1, t));
  return {
    matrix: [
      [1 - u + u * A[0][0], u * A[0][1]],
      [u * A[1][0], 1 - u + u * A[1][1]],
    ],
    stage: 0,
    stageLabelHe: `מעבר לינארי ישיר M(t) = (1−t)I + tA  (t = ${fmtVal(u, 2)})`,
  };
}

/**
 * Full geometric & algebraic analysis of a 2x2 transformation matrix A.
 */
export function analyzeTransform2x2(A, probe = [1, 1]) {
  const [m, n] = validateMatrix(A, 'analyzeTransform2x2');
  if (m !== 2 || n !== 2) throw new RangeError('analyzeTransform2x2: נדרשת מטריצה 2×2');

  const eig = eigenDecompose(A);
  const pSvd = properSvd2x2(A);
  const det = eig.det;
  const trace = eig.trace;
  const rank = pSvd.svd.rank;
  const orientation =
    Math.abs(det) < 1e-10 ? 'degenerate' : det > 0 ? 'preserved' : 'reversed';
  const orientationHe =
    orientation === 'degenerate'
      ? 'מאבדת ממד (det = 0)'
      : orientation === 'preserved'
      ? 'שומרת מגמה (det > 0)'
      : 'הופכת מגמה (det < 0)';

  // Geometric / phase-plane classification
  let classificationHe = '';
  const eps = 1e-8;
  const isOrtho = matNormFrob(matSub(matMul(matTranspose(A), A), matIdentity(2))) < 1e-5;
  if (Math.abs(det) < eps) {
    classificationHe = rank === 0 ? 'העתקת האפס (קריסה לראשית)' : 'הטלה / קריסה לישר (דרגה 1)';
  } else if (isOrtho) {
    classificationHe = det > 0 ? 'סיבוב אורתוגונלי טהור (שימור אורכים וזוויות)' : 'שיקוף אורתוגונלי (שימור אורכים, היפוך מגמה)';
  } else if (!eig.allReal) {
    const r = cAbs(eig.eigenvalues[0]);
    if (Math.abs(r - 1) < 1e-5) classificationHe = 'סיבוב אליפטי (ע״ע מרוכבים |λ| = 1)';
    else classificationHe = r > 1 ? 'ספירלה מתרחבת (סיבוב + הגדלה)' : 'ספירלה מתכנסת (סיבוב + הקטנה)';
  } else if (eig.defective) {
    classificationHe = 'גזירה / בלוק ז׳ורדן (פגומה — כיוון עצמי יחיד)';
  } else {
    const l1 = eig.eigenvalues[0].re;
    const l2 = eig.eigenvalues[1].re;
    if (l1 * l2 < 0) classificationHe = 'היפוך-אוכף (ע״ע בסימנים הפוכים)';
    else if (eig.symmetric) classificationHe = 'מתיחה סימטרית (כיוונים עצמיים אורתוגונליים)';
    else classificationHe = 'מתיחה א-סימטרית לאורך שני כיוונים עצמיים';
  }

  const e1Img = [A[0][0], A[1][0]];
  const e2Img = [A[0][1], A[1][1]];
  const probeImg = matVecMul(A, probe);

  return {
    A: matClone(A),
    det,
    absDet: Math.abs(det),
    trace,
    rank,
    orientation,
    orientationHe,
    classificationHe,
    e1Img,
    e2Img,
    probe: probe.slice(),
    probeImg,
    eig,
    svd: pSvd.svd,
    properSvd: pSvd,
  };
}

/**
 * Sample transformed Cartesian grid lines, unit square, and unit circle for M (2x2).
 */
export function sampleTransformGeometry2x2(M, { gridRange = 3, circleSamples = 120 } = {}) {
  const verticalLines = [];
  const horizontalLines = [];
  for (let k = -gridRange; k <= gridRange; k++) {
    const p0 = matVecMul(M, [k, -gridRange]);
    const p1 = matVecMul(M, [k, gridRange]);
    verticalLines.push({ k, x: [p0[0], p1[0]], y: [p0[1], p1[1]], isAxis: k === 0 });

    const q0 = matVecMul(M, [-gridRange, k]);
    const q1 = matVecMul(M, [gridRange, k]);
    horizontalLines.push({ k, x: [q0[0], q1[0]], y: [q0[1], q1[1]], isAxis: k === 0 });
  }

  // Unit square corners: (0,0) -> (1,0) -> (1,1) -> (0,1) -> (0,0)
  const sqSrc = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
  const sqImg = sqSrc.map((pt) => matVecMul(M, pt));

  // Unit circle & its transformed ellipse
  const circleX = [];
  const circleY = [];
  const ellipseX = [];
  const ellipseY = [];
  for (let i = 0; i <= circleSamples; i++) {
    const th = (2 * Math.PI * i) / circleSamples;
    const cx = Math.cos(th);
    const cy = Math.sin(th);
    circleX.push(cx);
    circleY.push(cy);
    const img = matVecMul(M, [cx, cy]);
    ellipseX.push(img[0]);
    ellipseY.push(img[1]);
  }

  return {
    verticalLines,
    horizontalLines,
    unitSquare: {
      x: sqImg.map((p) => p[0]),
      y: sqImg.map((p) => p[1]),
      area: Math.abs(matDet(M)),
      signedDet: matDet(M),
    },
    unitCircle: { x: circleX, y: circleY },
    ellipse: { x: ellipseX, y: ellipseY },
    e1: [M[0][0], M[1][0]],
    e2: [M[0][1], M[1][1]],
  };
}

// ============================================================================
// 5. HEBREW STEP-BY-STEP DERIVATION BUILDERS
// ============================================================================

export function buildEliminationSteps(res) {
  const steps = res.elim.steps.map((st) => ({
    title: st.titleHe,
    explanation: st.explanationHe,
    formula: `${st.notation}\n${formatMatrixAscii(st.matrix, {
      sigFigs: 3,
      splitCol: res.hasRhs ? res.cols : null,
    })}`,
  }));

  const pivotColsDesc = res.pivotCols.length === 0
    ? 'אין עמודות ציר (מטריצת האפס).'
    : res.pivotCols.length === 1
    ? `עמודת הציר היא {${res.pivotCols[0] + 1}}.`
    : `עמודות הציר הן {${res.pivotCols.map((c) => c + 1).join(', ')}}.`;

  steps.push({
    title: 'סיכום דרגה, אפסיות וארבעת תתי-המרחבים היסודיים',
    explanation: `מתקיים משפט הדרגה והאפסיות: rank(A) + nullity(A) = ${res.rank} + ${res.nullity} = ${res.cols}. ${pivotColsDesc}`,
    formula:
      `rank(A) = ${res.rank} ,  dim N(A) = ${res.nullity} ,  dim N(Aᵀ) = ${res.leftNullity}` +
      (res.isSquare ? `\ndet(A) = ${fmtVal(res.det)} ,  tr(A) = ${fmtVal(res.trace)}` : ''),
    result: res.statusHe,
  });

  if (res.hasRhs) {
    if (res.status === 'inconsistent') {
      steps.push({
        title: 'מסקנת סתירה — למערכת אין פתרון',
        explanation: `בשורה ${res.contradictionRow + 1} של הצורה המדורגת התקבלה שורה מהצורה [0 … 0 | ${fmtVal(res.rrefMatrix[res.contradictionRow][res.cols])}] שאינה אפשרית (0 = c ≠ 0).`,
        result: 'אין פתרון (Inconsistent)',
      });
    } else {
      steps.push({
        title: res.status === 'unique' ? 'חילוץ הפתרון היחיד' : 'בניית הפתרון הכללי הפרמטרי',
        explanation:
          res.status === 'unique'
            ? `כל העמודות הן עמודות ציר ולכן הפתרון יחיד. שארית בדיקה ||Ax − b||₂ = ${res.residualNorm.toExponential(2)}.`
            : `מציבים משתנים חופשיים לאפס לקבלת פתרון פרטי x_p ומוסיפים צירוף לינארי של בסיס מרחב האפס N(A).`,
        formula: res.parametricFormula,
        result: `||Ax_p − b||₂ = ${res.residualNorm.toExponential(2)}`,
      });
    }
  }

  return steps;
}

export function buildEigenSteps(res) {
  const steps = [
    {
      title: 'בדיקת מבנה ואינווריאנטים של המטריצה A',
      explanation: `המטריצה היא בגודל ${res.n}×${res.n} (${res.symmetric ? 'סימטרית — מובטח פירוק אורתוגונלי ממשי לפי משפט הספקטרום' : 'לא סימטרית'}). העקבה שווה לסכום הע״ע והדטרמיננטה למכפלתם.`,
      formula: `${formatMatrixAscii(res.A, { sigFigs: 3 })}\ntr(A) = ${fmtVal(res.trace)}   ,   det(A) = ${fmtVal(res.det)}`,
    },
    {
      title: 'בניית הפולינום האופייני det(λI − A) = 0',
      explanation: 'פותרים את המשוואה האופיינית למציאת כל הערכים העצמיים (ממשיים או זוגות צמודים מרוכבים).',
      formula: `${res.charPolyStr} = 0`,
      result: `λ = { ${res.eigenvalues.map((z) => formatComplexVal(z, 4)).join(', ')} }`,
    },
  ];

  res.eigenspaces.forEach((es, idx) => {
    const vecStr =
      es.vectors.length > 0
        ? es.vectors.map((v) => formatComplexVectorAscii(v, 3)).join('  ,  ')
        : '—';
    steps.push({
      title: `מרחב עצמי ${idx + 1}: פתרון (A − λI)v = 0 עבור λ = ${formatComplexVal(es.value, 4)}`,
      explanation: `ריבוי אלגברי AM = ${es.algMult}, ריבוי גיאומטרי GM = ${es.geomMult}${
        es.geomMult < es.algMult ? ' (GM < AM ⇒ המטריצה פגומה!)' : ' (GM = AM — תקין ללכסון)'
      }.`,
      formula: `E(λ) = span { ${vecStr} }`,
    });
  });

  if (res.diagonalizable) {
    steps.push({
      title: res.symmetric ? 'לכסון אורתוגונלי A = QΛQᵀ' : 'לכסון המטריצה A = PDP⁻¹',
      explanation: res.symmetric
        ? `הווקטורים העצמיים יוצרים מטריצה אורתוגונלית Q (||QᵀQ − I||_F = ${res.orthogonalityError.toExponential(2)}).`
        : `סכום הריבויים הגיאומטריים שווה ל-${res.n}, ולכן המטריצה לכסינה${res.allReal ? ' מעל ℝ' : ' מעל ℂ'}.`,
      formula: res.allReal
        ? `D = diag(${res.pairs.map((p) => fmtVal(p.value.re, 3)).join(', ')})\n||A − ${res.symmetric ? 'QΛQᵀ' : 'PDP⁻¹'}||_F = ${res.reconstructionError.toExponential(2)}`
        : `D = diag(${res.pairs.map((p) => formatComplexVal(p.value, 3)).join(', ')})\n||A − PDP⁻¹||_F = ${res.reconstructionError.toExponential(2)}`,
      result: `max ||Av − λv||₂ = ${res.maxEigenpairResidual.toExponential(2)}`,
    });
  } else {
    steps.push({
      title: 'מסקנה: המטריצה אינה לכסינה (Defective)',
      explanation: `${res.pairs.length === 1 ? 'קיים רק וקטור עצמי אחד בת״ל' : `קיימים רק ${res.pairs.length} וקטורים עצמיים בת״ל`} במקום ${res.n}. לא קיימת מטריצה הפיכה P כך ש-A = PDP⁻¹ (נדרשת צורת ז׳ורדן או פירוק SVD).`,
      result: 'לא לכסינה (GM < AM)',
    });
  }

  return steps;
}

export function buildSvdSteps(res, approxK = 1) {
  const approx = lowRankApprox(res, approxK);
  return [
    {
      title: 'הגדרת פירוק SVD: A = UΣVᵀ',
      explanation: `מפרקים מטריצה ${res.rows}×${res.cols} לשתי מטריצות אורתוגונליות U (${res.rows}×${res.rows}) ו-V (${res.cols}×${res.cols}) ולמטריצה אלכסונית אי-שלילית Σ באמצעות אלגוריתם יעקובי חד-צדדי (המונע ריבוע של מספר ההתניה).`,
      formula: formatMatrixAscii(res.A, { sigFigs: 3 }),
    },
    {
      title: 'ערכים סינגולריים, דרגה ומספר התניה',
      explanation: `הערכים הסינגולריים מסודרים בסדר יורד σ₁ ≥ … ≥ σ_${res.p} ≥ 0. מספר הערכים החיוביים שווה לדרגת המטריצה rank(A) = ${res.rank}.`,
      formula: `σ = [${res.S.map((s) => fmtVal(s, 4)).join(', ')}]\n||A||₂ = σ₁ = ${fmtVal(res.norm2, 4)}  ,  ||A||_F = √(Σσᵢ²) = ${fmtVal(res.normFrob, 4)}\nκ₂(A) = σ₁ / σ_min = ${Number.isFinite(res.conditionNumber) ? fmtVal(res.conditionNumber, 4) : '∞'}`,
      result: `rank(A) = ${res.rank}`,
    },
    {
      title: 'וקטורים סינגולריים ימניים V ושמאליים U',
      explanation: `לכל σᵢ > 0 מתקיים Avᵢ = σᵢuᵢ ו-Aᵀuᵢ = σᵢvᵢ. אימות אורתוגונליות: ||UᵀU − I||_F = ${res.orthoUError.toExponential(2)}, ||VᵀV − I||_F = ${res.orthoVError.toExponential(2)}.`,
      formula: `U =\n${formatMatrixAscii(res.U, { sigFigs: 3 })}\n\nVᵀ =\n${formatMatrixAscii(res.Vt, { sigFigs: 3 })}`,
    },
    {
      title: `משפט אקרט–יאנג: קירוב דרגה מיטבי A_${approx.k}`,
      explanation: `הקירוב הטוב ביותר מדרגה ${approx.k} (בנורמה ספקטרלית ובנורמת פרובניוס) שומר ${(approx.energyRetained * 100).toFixed(2)}% מאנרגיית המטריצה.`,
      formula: `A_${approx.k} = Σ_{i=1}^{${approx.k}} σᵢ uᵢ vᵢᵀ\n||A − A_${approx.k}||₂ = σ_${approx.k + 1} = ${fmtVal(approx.spectralError, 4)}  ,  ||A − A_${approx.k}||_F = ${fmtVal(approx.frobError, 4)}`,
    },
    {
      title: 'אימות שחזור מלא והופכית מדומה (Moore-Penrose A⁺)',
      explanation: 'מחשבים A⁺ = VΣ⁺Uᵀ (היפוך רק של הערכים הסינגולריים השונים מאפס) ומאמתים שחזור מלא.',
      formula: `A⁺ = VΣ⁺Uᵀ =\n${formatMatrixAscii(res.pseudoInverse, { sigFigs: 3 })}`,
      result: `||UΣVᵀ − A||_F = ${res.reconstructionError.toExponential(2)}`,
    },
  ];
}

export function buildTransform2x2Steps(tr) {
  const { A, det, trace, e1Img, e2Img, probe, probeImg, eig, properSvd } = tr;
  return [
    {
      title: 'פעולת המטריצה על וקטורי הבסיס הסטנדרטיים',
      explanation: 'עמודות המטריצה A הן התמונות של וקטורי הבסיס e₁ = [1, 0]ᵀ ו-e₂ = [0, 1]ᵀ. כל נקודה במישור היא צירוף לינארי שלהם.',
      formula: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nA·e₁ = ${formatVectorAscii(e1Img, 3)}  ,  A·e₂ = ${formatVectorAscii(e2Img, 3)}`,
    },
    {
      title: 'דטרמיננטה — גורם שינוי השטח והמגמה',
      explanation: `ריבוע היחידה (שטח 1) מועתק למקבילית ששטחה |det(A)| = ${fmtVal(Math.abs(det), 4)}. המגמה: ${tr.orientationHe}.`,
      formula: `det(A) = (${fmtVal(A[0][0])})(${fmtVal(A[1][1])}) − (${fmtVal(A[0][1])})(${fmtVal(A[1][0])}) = ${fmtVal(det, 4)}\ntr(A) = ${fmtVal(trace, 4)}`,
      result: tr.classificationHe,
    },
    {
      title: 'כיוונים שמורים (ערכים ווקטורים עצמיים)',
      explanation: eig.allReal
        ? 'כיווני הווקטורים העצמיים נשארים על אותו ישר דרך הראשית ורק נמתחים פי λ.'
        : 'הערכים העצמיים מרוכבים צמודים — אין כיוון ממשי שנשמר (ההעתקה כוללת רכיב סיבוב).',
      formula: `${eig.charPolyStr} = 0\nλ₁ = ${formatComplexVal(eig.eigenvalues[0], 4)}  ,  λ₂ = ${formatComplexVal(eig.eigenvalues[1], 4)}`,
    },
    {
      title: 'פירוק גיאומטרי תלת-שלבי (SVD: סיבוב ← מתיחה ← סיבוב)',
      explanation: 'כל העתקה לינארית 2×2 מתפרקת לסיבוב ראשון בזווית −ψ, מתיחה צירית (σ₁, ±σ₂) ההופכת את מעגל היחידה לאליפסה, וסיבוב שני בזווית φ.',
      formula: `A = R(${fmtVal(properSvd.phiDeg, 3)}°) · diag(${fmtVal(properSvd.s1, 4)}, ${fmtVal(properSvd.s2, 4)}) · R(${fmtVal(-properSvd.psiDeg, 3)}°)`,
    },
    {
      title: 'העתקת וקטור הבדיקה x',
      explanation: 'מכפילים את המטריצה A בווקטור x שנבחר.',
      formula: `A · ${formatVectorAscii(probe, 3)} = ${formatVectorAscii(probeImg, 3)}`,
      result: `||Ax|| / ||x|| = ${vecNorm(probe) > EPS ? fmtVal(vecNorm(probeImg) / vecNorm(probe), 4) : '—'}`,
    },
  ];
}
