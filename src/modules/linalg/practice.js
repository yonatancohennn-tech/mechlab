/**
 * Deterministic generated practice problem bank (10 problems) for Module 6 (Linear Algebra).
 * Every numeric answer is computed directly via `src/core/linalg.js` and `src/core/linalg-module.js`.
 *
 * Covers:
 * 1. 3×3 determinant calculation
 * 2. Gaussian elimination: solve a 3×3 linear system Ax = b for a requested coordinate x_k
 * 3. Rank-Nullity Theorem: compute nullity dim N(A) of a rank-deficient 3×4 matrix
 * 4. 2×2 larger real eigenvalue λ₁ from trace and determinant
 * 5. 2×2 symmetric matrix smaller eigenvalue λ₂
 * 6. 3-DOF mechanical vibration stiffness matrix: largest eigenvalue λ_max (∝ ω_max²)
 * 7. SVD: largest singular value σ₁ of a rotated or shear 2×2 matrix
 * 8. SVD: condition number κ₂(A) = σ₁/σ₂ or Frobenius norm ||A||_F = √(Σσ_i²)
 * 9. 2×2 linear transformation: transformed area |det(A)|·S₀ of a region
 * 10. Conceptual diagnostic multiple-choice (3 randomized variants: subspaces, spectral/defective, SVD/Eckart-Young)
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import { matDet, matMul, matTranspose, matVecMul } from '../../core/linalg.js';
import {
  solveEliminationSystem,
  eigenDecompose,
  computeSVD,
  analyzeTransform2x2,
  fmtVal,
  formatMatrixAscii,
} from '../../core/linalg-module.js';

/**
 * Generate 10 randomized (seeded) Hebrew linear algebra practice problems.
 */
export function generateLinalgProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. 3x3 Determinant (upper-perturbed unimodular/clean integer matrix)
  {
    const a11 = randChoice(rng, [1, 2, 3]);
    const a12 = randChoice(rng, [-2, -1, 1, 2, 3]);
    const a13 = randChoice(rng, [-1, 0, 1, 2]);
    const a21 = randChoice(rng, [-2, 1, 2]);
    const a22 = randChoice(rng, [1, 2, 3, -1]);
    const a23 = randChoice(rng, [-2, 1, 2]);
    const a31 = randChoice(rng, [0, 1, -1]);
    const a32 = randChoice(rng, [-1, 1, 2]);
    const a33 = randChoice(rng, [2, 3, -2]);
    const A = [
      [a11, a12, a13],
      [a21, a22, a23],
      [a31, a32, a33],
    ];
    const ans = matDet(A);
    const m1 = a22 * a33 - a23 * a32;
    const m2 = a21 * a33 - a23 * a31;
    const m3 = a21 * a32 - a22 * a31;

    problems.push({
      id: `la-p1-${seed}`,
      prompt: 'חשב את הדטרמיננטה det(A) של המטריצה 3×3 הבאה:',
      formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}`,
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'פיתוח לפי השורה הראשונה (מינורים וקופקטורים)',
          explanation: 'det(A) = a₁₁·M₁₁ − a₁₂·M₁₂ + a₁₃·M₁₃.',
          formula: `M₁₁ = (${a22})(${a33}) − (${a23})(${a32}) = ${m1}\nM₁₂ = (${a21})(${a33}) − (${a23})(${a31}) = ${m2}\nM₁₃ = (${a21})(${a32}) − (${a22})(${a31}) = ${m3}`,
        },
        {
          title: 'סיכום הדטרמיננטה',
          explanation: 'מציבים את שלושת המינורים עם סימני הקופקטורים (+, −, +).',
          formula: `det(A) = (${a11})(${m1}) − (${a12})(${m2}) + (${a13})(${m3}) = ${fmtVal(ans, 5)}`,
          result: `det(A) = ${fmtVal(ans, 5)}`,
        },
      ],
    });
  }

  // 2. Gaussian elimination: solve 3x3 linear system Ax = b with exact integer solution
  {
    const xExact = [
      randChoice(rng, [-2, -1, 1, 2, 3]),
      randChoice(rng, [-3, -1, 1, 2, 4]),
      randChoice(rng, [-2, 1, 2, 3]),
    ];
    const A = [
      [1, randChoice(rng, [1, 2, -1]), randChoice(rng, [-1, 1, 2])],
      [randChoice(rng, [2, -1, 3]), 1, randChoice(rng, [1, -2])],
      [randChoice(rng, [-1, 1]), randChoice(rng, [2, -1]), 3],
    ];
    // Guarantee strictly non-singular integer matrix (since det(A + λI) is a monic cubic, <= 3 diagonal shifts suffice)
    if (Math.abs(matDet(A)) < 0.5) A[2][2] = 5;
    for (let shift = 0; shift < 4 && Math.abs(matDet(A)) < 0.5; shift++) {
      A[0][0] += 1;
      A[1][1] += 1;
      A[2][2] += 1;
    }
    const b = matVecMul(A, xExact);
    const sys = solveEliminationSystem(A, { b, mode: 'rref' });
    const askIdx = randInt(rng, 0, 2);
    const ans = sys.particularSolution[askIdx];

    problems.push({
      id: `la-p2-${seed}`,
      prompt: `פתור את מערכת המשוואות הלינארית Ax = b באמצעות דירוג גאוס, ומצא את הערך של הנעלם x${askIdx + 1}:`,
      formulaHint: `[A | b] =\n${formatMatrixAscii(
        A.map((row, i) => [...row, b[i]]),
        { sigFigs: 3, splitCol: 3 }
      )}`,
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.02,
      relTol: 0.02,
      steps: [
        {
          title: 'דירוג גאוס–ז׳ורדן לצורת RREF',
          explanation: `המטריצה בדרגה מלאה rank(A) = ${sys.rank} (det(A) = ${fmtVal(sys.det, 4)} ≠ 0), ולכן קיים פתרון יחיד.`,
          formula: `RREF([A | b]) =\n${formatMatrixAscii(sys.rrefMatrix, { sigFigs: 3, splitCol: 3 })}`,
        },
        {
          title: 'קריאת הפתרון היחיד',
          explanation: 'מהעמודה האחרונה של צורת ה-RREF מקבלים את כל רכיבי הפתרון.',
          formula: `x = [${sys.particularSolution.map((v) => fmtVal(v, 3)).join(', ')}]ᵀ`,
          result: `x${askIdx + 1} = ${fmtVal(ans, 4)}`,
        },
      ],
    });
  }

  // 3. Rank-Nullity Theorem on a rank-deficient 3x4 matrix
  {
    const k1 = randChoice(rng, [1, 2, -1]);
    const k2 = randChoice(rng, [1, 2, 3]);
    const r1 = [1, randChoice(rng, [1, 2, -1]), randChoice(rng, [0, 1, -2]), randChoice(rng, [1, 3, -1])];
    const r2 = [0, 1, randChoice(rng, [1, 2, -1]), randChoice(rng, [-1, 2, 1])];
    const isRank1 = randInt(rng, 0, 2) === 0;
    const r2Use = isRank1 ? r1.map((v) => v * 2) : r2;
    const r3 = r1.map((v, j) => k1 * v + k2 * r2Use[j]);
    const A = [r1, r2Use, r3];
    const sys = solveEliminationSystem(A, { mode: 'rref' });
    const ans = sys.nullity;

    problems.push({
      id: `la-p3-${seed}`,
      prompt: 'נתונה מטריצה A בגודל 3×4. דרג את המטריצה וחשב את ממד מרחב האפס (האפסיות) dim N(A):',
      formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nRank-Nullity: rank(A) + dim N(A) = n`,
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.01,
      relTol: 0.01,
      steps: [
        {
          title: 'דירוג המטריצה למציאת הדרגה rank(A)',
          explanation: sys.rank === 1
            ? `לאחר דירוג ל-RREF מתקבלת שורה אחת שונה מאפס (עמודת ציר: ${sys.pivotCols[0] + 1}).`
            : `לאחר דירוג ל-RREF מתקבלות ${sys.rank} שורות שונות מאפס (עמודות ציר: ${sys.pivotCols.map((c) => c + 1).join(', ')}).`,
          formula: `RREF(A) =\n${formatMatrixAscii(sys.rrefMatrix, { sigFigs: 3 })}`,
        },
        {
          title: 'יישום משפט הדרגה והאפסיות',
          explanation: `מספר העמודות הוא n = 4, ולכן dim N(A) = n − rank(A).`,
          formula: `dim N(A) = 4 − ${sys.rank} = ${ans}`,
          result: `dim N(A) = ${ans}`,
        },
      ],
    });
  }

  // 4. 2x2 non-symmetric matrix: find larger real eigenvalue λ₁
  {
    const l1 = randChoice(rng, [4, 5, 6, 7, 8]);
    const l2 = randChoice(rng, [-2, -1, 1, 2, 3]);
    // Construct A = P * diag(l1, l2) * P^-1 with integer unimodular P = [[1, 1], [p, p+1]]
    const p = randChoice(rng, [1, 2, -1]);
    const P = [[1, 1], [p, p + 1]];
    const Pinv = [[p + 1, -1], [-p, 1]];
    const A = matMul(matMul(P, [[l1, 0], [0, l2]]), Pinv);
    const eig = eigenDecompose(A);
    const ans = eig.eigenvalues[0].re;

    problems.push({
      id: `la-p4-${seed}`,
      prompt: 'מצא את הערך העצמי הגדול ביותר (λ₁) של המטריצה 2×2 הבאה:',
      formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nλ² − tr(A)·λ + det(A) = 0`,
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.02,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב העקבה והדטרמיננטה ובניית הפולינום האופייני',
          explanation: `tr(A) = ${fmtVal(eig.trace, 4)}, det(A) = ${fmtVal(eig.det, 4)}.`,
          formula: `${eig.charPolyStr} = 0`,
        },
        {
          title: 'פתרון המשוואה הריבועית',
          explanation: 'פותרים את המשוואה האופיינית ובוחרים את הערך העצמי הגדול.',
          formula: `λ₁ = ${fmtVal(eig.eigenvalues[0].re, 4)} ,  λ₂ = ${fmtVal(eig.eigenvalues[1].re, 4)}`,
          result: `λ₁ = ${fmtVal(ans, 4)}`,
        },
      ],
    });
  }

  // 5. 2x2 symmetric matrix: find smaller eigenvalue λ₂
  {
    const d0 = randChoice(rng, [2, 3, 4, 5, 6]);
    const b = randChoice(rng, [1, 2, 3, 4]);
    const delta = randChoice(rng, [0, 2, 4]);
    const A = [
      [d0 + delta, b],
      [b, d0],
    ];
    const eig = eigenDecompose(A);
    const ans = eig.eigenvalues[1].re;

    problems.push({
      id: `la-p5-${seed}`,
      prompt: 'נתונה מטריצה סימטרית 2×2 (A = Aᵀ). חשב את הערך העצמי הקטן יותר (λ₂):',
      formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nλ₁,₂ = tr(A)/2 ± √[(tr(A)/2)² − det(A)]`,
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.02,
      relTol: 0.02,
      steps: [
        {
          title: 'בניית המשוואה האופיינית למטריצה סימטרית',
          explanation: 'לכל מטריצה סימטרית ממשית מובטחים ערכים עצמיים ממשיים.',
          formula: `tr(A) = ${fmtVal(eig.trace, 4)} , det(A) = ${fmtVal(eig.det, 4)}\n${eig.charPolyStr} = 0`,
        },
        {
          title: 'חישוב λ₂',
          explanation: 'לוקחים את השורש הקטן יותר בנוסחת השורשים.',
          formula: `λ₁ = ${fmtVal(eig.eigenvalues[0].re, 4)} ,  λ₂ = ${fmtVal(ans, 4)}`,
          result: `λ₂ = ${fmtVal(ans, 4)}`,
        },
      ],
    });
  }

  // 6. 3-DOF Mechanical vibration stiffness matrix k * [[2,-1,0],[-1,2,-1],[0,-1,2]] -> λ_max = k*(2 + √2)
  {
    const kStiff = randChoice(rng, [1, 2, 3, 4, 5, 10]);
    const A = [
      [2 * kStiff, -kStiff, 0],
      [-kStiff, 2 * kStiff, -kStiff],
      [0, -kStiff, 2 * kStiff],
    ];
    const eig = eigenDecompose(A);
    const ans = eig.eigenvalues[0].re;

    problems.push({
      id: `la-p6-${seed}`,
      prompt: `במערכת תנודות של 3 מסות יחידה המחוברות בקפיצים זהים (k = ${kStiff}), מטריצת הקשיחות היא K. חשב את הערך העצמי המרבי λ_max (השווה ל-ω_max²):`,
      formulaHint: `K =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nFor tridiagonal [2,−1,0; −1,2,−1; 0,−1,2]:  λ = k·(2 ± √2), 2k`,
      type: 'number',
      answer: ans,
      unit: 'rad²/s²',
      absTol: 0.03,
      relTol: 0.02,
      steps: [
        {
          title: 'פיתוח הפולינום האופייני של מטריצת הקשיחות',
          explanation: 'מפתחים det(λI − K) = 0 ומקבלים גורם לינארי (λ − 2k) כפול גורם ריבועי.',
          formula: `det(λI − K) = (λ − ${2 * kStiff})·[(λ − ${2 * kStiff})² − ${2 * kStiff * kStiff}] = 0`,
        },
        {
          title: 'מציאת הערך העצמי המרבי',
          explanation: 'שלושת הערכים העצמיים הם k(2 − √2), 2k ו-k(2 + √2).',
          formula: `λ_max = ${kStiff}·(2 + √2) = ${fmtVal(ans, 5)}`,
          result: `λ_max = ${fmtVal(ans, 4)} rad²/s²`,
        },
      ],
    });
  }

  // 7. SVD: Largest singular value σ₁ of a 2x2 matrix (exact rotated diag or exact rational shear)
  {
    const useShear = randInt(rng, 0, 1) === 1;
    if (useShear) {
      // Shear [[s, s*1.5], [0, s]] has exact singular values 2*s and 0.5*s!
      const s = randChoice(rng, [1, 2, 3, 4]);
      const A = [[s, 1.5 * s], [0, s]];
      const svd = computeSVD(A);
      const ans = svd.S[0];

      problems.push({
        id: `la-p7-${seed}`,
        prompt: 'חשב את הערך הסינגולרי הגדול ביותר σ₁ = ||A||₂ של מטריצת הגזירה הבאה:',
        formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nσ_i = √(λ_i(AᵀA))`,
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.02,
        relTol: 0.02,
        steps: [
          {
            title: 'בניית המטריצה הסימטרית AᵀA',
            explanation: 'הערכים הסינגולריים של A הם שורשי הערכים העצמיים של AᵀA.',
            formula: `AᵀA =\n${formatMatrixAscii(matMul(matTranspose(A), A), { sigFigs: 4 })}`,
          },
          {
            title: 'חילוץ σ₁ = √λ_max(AᵀA)',
            explanation: 'מוצאים את הערך העצמי הגדול של AᵀA ולוקחים שורש ריבועי.',
            formula: `σ₁ = ${fmtVal(svd.S[0], 4)}  ,  σ₂ = ${fmtVal(svd.S[1], 4)}`,
            result: `σ₁ = ${fmtVal(ans, 4)}`,
          },
        ],
      });
    } else {
      // Exact Pythagorean rotation 3-4-5 of diag(s1, s2): exact singular values s1, s2!
      const s1 = randChoice(rng, [5, 6, 8, 10]);
      const s2 = randChoice(rng, [1, 2, 3]);
      const Q = [[0.6, -0.8], [0.8, 0.6]];
      const A = matMul(Q, [[s1, 0], [0, s2]]);
      const svd = computeSVD(A);
      const ans = svd.S[0];

      problems.push({
        id: `la-p7-${seed}`,
        prompt: 'חשב את הערך הסינגולרי הגדול ביותר σ₁ של המטריצה 2×2 הבאה (רמז: העמודות אורתוגונליות!):',
        formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 4 })}\nAᵀA = diag(||a₁||², ||a₂||²)  when columns are orthogonal`,
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.02,
        relTol: 0.02,
        steps: [
          {
            title: 'בדיקת אורתוגונליות העמודות (AᵀA אלכסונית)',
            explanation: 'המכפלה הסקלרית בין שתי העמודות של A היא אפס, ולכן AᵀA היא מטריצה אלכסונית עם ריבועי אורכי העמודות.',
            formula: `||col₁||₂ = ${fmtVal(s1, 4)}  ,  ||col₂||₂ = ${fmtVal(s2, 4)}`,
          },
          {
            title: 'קריאת הערך הסינגולרי הגדול σ₁',
            explanation: 'הערכים הסינגולריים הם פשוט אורכי העמודות בסדר יורד.',
            formula: `σ₁ = ${fmtVal(ans, 4)}  ,  σ₂ = ${fmtVal(svd.S[1], 4)}`,
            result: `σ₁ = ${fmtVal(ans, 4)}`,
          },
        ],
      });
    }
  }

  // 8. SVD: Condition number κ₂(A) = σ₁/σ₂ or Frobenius norm ||A||_F
  {
    const askCond = randInt(rng, 0, 1) === 1;
    if (askCond) {
      // [[s1, 0], [0, s2]] rotated by 45 deg or 3-4-5 -> exact κ₂ = s1 / s2
      const s2 = randChoice(rng, [1, 2, 2.5]);
      const ratio = randChoice(rng, [3, 4, 5, 6, 8]);
      const s1 = s2 * ratio;
      const Q = [[0.8, -0.6], [0.6, 0.8]];
      const A = matMul(matMul(Q, [[s1, 0], [0, s2]]), matTranspose(Q));
      const svd = computeSVD(A);
      const ans = svd.conditionNumber;

      problems.push({
        id: `la-p8-${seed}`,
        prompt: 'חשב את מספר ההתניה הספקטרלי κ₂(A) = σ₁ / σ₂ של המטריצה הסימטרית החיובית הבאה:',
        formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 4 })}\nFor symmetric SPD:  σ_i = λ_i ,  κ₂(A) = λ_max / λ_min`,
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.05,
        relTol: 0.02,
        steps: [
          {
            title: 'מציאת הערכים הסינגולריים (השווים לערכים העצמיים)',
            explanation: 'מאחר ש-A סימטרית וחיובית לחלוטין, σ₁ = λ₁ ו-σ₂ = λ₂.',
            formula: `σ₁ = ${fmtVal(svd.S[0], 4)} ,  σ₂ = ${fmtVal(svd.S[1], 4)}`,
          },
          {
            title: 'חישוב מספר ההתניה κ₂(A)',
            explanation: 'מחלקים את הערך הסינגולרי הגדול ביותר בקטן ביותר.',
            formula: `κ₂(A) = ${fmtVal(svd.S[0], 4)} / ${fmtVal(svd.S[1], 4)} = ${fmtVal(ans, 4)}`,
            result: `κ₂(A) = ${fmtVal(ans, 4)}`,
          },
        ],
      });
    } else {
      // Classic rectangular 2x3 matrix scaled by c: [[3c,2c,2c],[2c,3c,-2c]] has exact S = [5c, 3c], ||A||_F = c*sqrt(34)
      const c = randChoice(rng, [1, 2, 3]);
      const A = [
        [3 * c, 2 * c, 2 * c],
        [2 * c, 3 * c, -2 * c],
      ];
      const svd = computeSVD(A);
      const ans = svd.normFrob;

      problems.push({
        id: `la-p8-${seed}`,
        prompt: 'חשב את נורמת פרובניוס ||A||_F של המטריצה המלבנית 2×3 הבאה (ואמת כי ||A||_F = √(σ₁² + σ₂²)):',
        formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\n||A||_F = √(Σ_{i,j} a_{ij}²) = √(σ₁² + σ₂²)`,
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.03,
        relTol: 0.02,
        steps: [
          {
            title: 'סכום ריבועי כל איברי המטריצה',
            explanation: `ערכיה הסינגולריים של A הם σ₁ = ${5 * c} ו-σ₂ = ${3 * c}.`,
            formula: `Σ a_{ij}² = σ₁² + σ₂² = ${(5 * c) ** 2} + ${(3 * c) ** 2} = ${34 * c * c}`,
          },
          {
            title: 'שורש ריבועי לקבלת ||A||_F',
            explanation: 'שתי הנוסחאות (איברים או ערכים סינגולריים) נותנות תוצאה זהה.',
            formula: `||A||_F = √(${34 * c * c}) = ${fmtVal(ans, 5)}`,
            result: `||A||_F = ${fmtVal(ans, 4)}`,
          },
        ],
      });
    }
  }

  // 9. 2x2 Linear Transformation: Area of transformed shape |det(A)| * S0
  {
    const a = randChoice(rng, [2, 3, -2, 1]);
    const b = randChoice(rng, [1, -1, 2, -2]);
    const c = randChoice(rng, [1, -1, 2]);
    const d = randChoice(rng, [2, 3, -3, -2]);
    const A = [[a, b], [c, d]];
    if (Math.abs(a * d - b * c) < 0.5) A[1][1] = d + 2;
    const tr = analyzeTransform2x2(A);
    const area0 = randChoice(rng, [3, 4, 5, 6, 8, 10]);
    const ans = tr.absDet * area0;

    problems.push({
      id: `la-p9-${seed}`,
      prompt: `העתקה לינארית במישור מוגדרת ע״י המטריצה A. אם צורה מישורית היא בעלת שטח התחלתי S₀ = ${area0} cm², מה יהיה שטח התמונה שלה לאחר ההעתקה (ביחידות cm²)?`,
      formulaHint: `A =\n${formatMatrixAscii(A, { sigFigs: 3 })}\nS_new = |det(A)| · S₀`,
      type: 'number',
      answer: ans,
      unit: 'cm²',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב הדטרמיננטה det(A)',
          explanation: `הדטרמיננטה קובעת את גורם שינוי השטח (ואת שימור/היפוך המגמה: ${tr.orientationHe}).`,
          formula: `det(A) = (${A[0][0]})(${A[1][1]}) − (${A[0][1]})(${A[1][0]}) = ${fmtVal(tr.det, 4)}`,
        },
        {
          title: 'חישוב השטח החדש (ערך מוחלט!)',
          explanation: 'שטח תמיד אי-שלילי ולכן כופלים ב-|det(A)|.',
          formula: `S_new = |${fmtVal(tr.det, 4)}| · ${area0} = ${fmtVal(ans, 4)} cm²`,
          result: `${fmtVal(ans, 4)} cm²`,
        },
      ],
    });
  }

  // 10. Conceptual diagnostic multiple-choice (3 randomized variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const choices = shuffle(rng, [
        { value: 'ortho_subspaces', label: 'מרחב השורות C(Aᵀ) ניצב למרחב האפס N(A) ב-ℝⁿ, ומתקיים rank(A) + dim N(A) = n' },
        { value: 'col_null_ortho', label: 'מרחב העמודות C(A) תמיד ניצב למרחב האפס N(A) גם במטריצה לא-ריבועית' },
        { value: 'row_ops_col', label: 'פעולות שורה אלמנטריות משמרות תמיד את בסיס מרחב העמודות C(A)' },
        { value: 'rank_gt_min', label: 'דרגת מטריצה 3×5 יכולה להגיע ל-4 אם אין בה שורות אפסים' },
      ]);
      problems.push({
        id: `la-p10-${seed}`,
        prompt: 'איזו טענה נכונה תמיד עבור כל מטריצה ממשית A ∈ ℝ^{m×n}?',
        formulaHint: 'Four Fundamental Subspaces & Rank-Nullity',
        type: 'choice',
        answer: 'ortho_subspaces',
        choices,
        steps: [
          {
            title: 'אורתוגונליות תתי-המרחבים היסודיים',
            explanation: 'לכל x ∈ N(A) מתקיים Ax = 0, כלומר x ניצב לכל שורה של A ולכן ניצב לכל C(Aᵀ). בנוסף פעולות שורה משנות את C(A), והדרגה חסומה ע״י min(m,n).',
            formula: 'C(Aᵀ) ⊥ N(A) in ℝⁿ  ,  rank(A) + nullity(A) = n',
            result: 'C(Aᵀ) ⊥ N(A) ו-rank + nullity = n',
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'spectral_defective', label: 'כל מטריצה ממשית סימטרית (A = Aᵀ) לכסינה אורתוגונלית מעל ℝ (A = QΛQᵀ), בעוד מטריצה לא-סימטרית עם GM < AM אינה לכסינה כלל' },
        { value: 'all_diag', label: 'כל מטריצה הפיכה (det(A) ≠ 0) היא בהכרח לכסינה מעל ℝ' },
        { value: 'det_zero_defective', label: 'אם det(A) = 0 אז המטריצה בהכרח אינה לכסינה' },
        { value: 'sym_complex', label: 'למטריצה סימטרית ממשית עשויים להיות ערכים עצמיים מרוכבים צמודים' },
      ]);
      problems.push({
        id: `la-p10-${seed}`,
        prompt: 'איזו קביעה נכונה לגבי לכסון מטריצות וערכים עצמיים?',
        formulaHint: 'Spectral Theorem & Diagonalizability (GM vs AM)',
        type: 'choice',
        answer: 'spectral_defective',
        choices,
        steps: [
          {
            title: 'משפט הספקטרום ותנאי הלכסינות',
            explanation: 'משפט הספקטרום מבטיח שלכל מטריצה סימטרית ממשית כל הערכים העצמיים ממשיים וקיים בסיס אורתונורמלי של וקטורים עצמיים. מנגד, המטריצה ההפיכה [[2,1],[0,2]] היא בעלת det = 4 ≠ 0 אך אינה לכסינה (GM=1 < AM=2).',
            formula: 'A = Aᵀ ⇒ A = QΛQᵀ (real)   |   Diagonalizable ⇔ ∀λ, GM(λ) = AM(λ)',
            result: 'סימטרית ⇒ לכסינה אורתוגונלית; GM < AM ⇒ לא לכסינה',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'svd_ey', label: 'פירוק SVD קיים לכל מטריצה m×n; הקירוב הטוב ביותר מדרגה k הוא A_k = Σ_{i=1}^k σ_i u_i v_iᵀ עם שגיאה ספקטרלית σ_{k+1}' },
        { value: 'svd_square_only', label: 'פירוק SVD מוגדר רק למטריצות ריבועיות והפיכות' },
        { value: 'svd_neg_sigma', label: 'הערכים הסינגולריים σ_i יכולים להיות שליליים כאשר det(A) < 0' },
        { value: 'svd_equals_eig', label: 'הערכים הסינגולריים של כל מטריצה ריבועית תמיד שווים לערכים המוחלטים של ערכיה העצמיים' },
      ]);
      problems.push({
        id: `la-p10-${seed}`,
        prompt: 'מהי הטענה הנכונה לגבי פירוק SVD (A = UΣVᵀ) ומשפט אקרט–יאנג?',
        formulaHint: 'SVD: A = UΣVᵀ  |  Eckart-Young-Mirsky Theorem',
        type: 'choice',
        answer: 'svd_ey',
        choices,
        steps: [
          {
            title: 'תכונות יסוד של SVD ומשפט אקרט–יאנג',
            explanation: 'SVD קיים לכל מטריצה מלבנית, σ_i ≥ 0 תמיד (היפוך סימן של det נכנס לתוך U/V), ועבור מטריצות לא-נורמליות (כגון גזירה) σ_i ≠ |λ_i|. משפט אקרט–יאנג קובע ש-A_k ממזער את ||A − B||₂ (שווה ל-σ_{k+1}) ואת ||A − B||_F.',
            formula: '||A − A_k||₂ = σ_{k+1}   ,   σ₁ ≥ σ₂ ≥ … ≥ 0',
            result: 'קיים לכל m×n, קירוב מיטבי A_k עם שגיאה σ_{k+1}',
          },
        ],
      });
    }
  }

  return problems;
}
