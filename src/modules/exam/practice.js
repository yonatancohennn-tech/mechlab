/**
 * Deterministic generated practice problem bank (10 problems) for Module 8 (Exam Mode).
 * Combines:
 * - Problems 1–7: One freshly sampled, verified engineering question from each of Modules 1–7
 *   (simulating rapid context-switching across the full mechanical engineering curriculum)
 * - Problem 8: Combined absolute/relative numeric grading tolerance boundary check
 * - Problem 9: Weighted Exam Readiness Index calculation (45% Practice + 40% Exam + 15% Coverage)
 * - Problem 10: Ordinary Least Squares (OLS) score trend slope over sequential exam attempts
 *
 * Every answer is computed directly via `src/core/exam.js` and the 7 module core solvers.
 */

import { createRng, randInt, randChoice } from '../../core/prng.js';
import { formatNum } from '../../core/math.js';
import {
  EXAM_MODULE_IDS,
  composeExam,
  gradeAnswer,
  computeProgressAnalytics,
  linearRegressionOLS,
} from '../../core/exam.js';
import { MODULE_PRACTICE_BANKS } from './banks.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

/**
 * Generate 10 deterministic seeded Hebrew mixed-curriculum & exam-analytics practice problems.
 */
export function generateExamPracticeProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1–7: Stratified 1-per-module mixed review drawn cleanly from Modules 1–7
  const mixed = composeExam(MODULE_PRACTICE_BANKS, {
    seed: (seed * 17 + 31) % 999983 || 31,
    moduleIds: EXAM_MODULE_IDS,
    questionCount: 7,
    shuffleOrder: false,
    presetId: 'practice-mix',
  });

  for (let i = 0; i < mixed.questions.length; i++) {
    const q = mixed.questions[i];
    problems.push({
      ...q,
      id: `exam-p${i + 1}-${seed}`,
      prompt: `[מודול 0${q.moduleOrder} — ${q.moduleTitle}] ${q.prompt}`,
    });
  }

  // 8. Combined absolute + relative grading tolerance upper acceptance bound
  {
    const expected = randChoice(rng, [40, 50, 80, 120, 150, 200, 250]);
    const absTol = randChoice(rng, [0.1, 0.2, 0.5, 1.0]);
    const relTol = randChoice(rng, [0.01, 0.02, 0.025, 0.05]);
    // For x > x* > 0: x - x* = absTol + relTol * x  =>  x_max = (x* + absTol) / (1 - relTol)
    const xMax = (expected + absTol) / (1 - relTol);
    // Cross-check boundary directly via gradeAnswer: slightly below passes, slightly above fails
    const checkInside = gradeAnswer({ type: 'number', answer: expected, absTol, relTol }, xMax - 1e-4);
    const checkOutside = gradeAnswer({ type: 'number', answer: expected, absTol, relTol }, xMax + 1e-2);
    if (!checkInside.isCorrect || checkOutside.isCorrect) {
      throw new Error('Exam practice tolerance boundary cross-check failed');
    }

    problems.push({
      id: `exam-p8-${seed}`,
      prompt: `במנוע הבדיקה האוטומטי של MechLab, תשובה מספרית x מתקבלת אם |x − x*| ≤ ε_abs + ε_rel·max(|x|, |x*|). עבור ערך מדויק x* = ${expected}, סף מוחלט ε_abs = ${absTol} וסף יחסי ε_rel = ${relTol * 100}%, מהו הגבול העליון x_max (מעל x*) שעדיין ייחשב נכון?`,
      formulaHint: 'For x > x* > 0:  x − x* ≤ ε_abs + ε_rel·x  ⇒  x_max = (x* + ε_abs) / (1 − ε_rel)',
      type: 'number',
      answer: xMax,
      unit: '',
      absTol: 0.05,
      relTol: 0.01,
      steps: [
        {
          title: 'כתיבת אי-השוויון בתחום x > x* > 0',
          explanation: 'מכיוון ש-x > x* > 0, מתקיים max(|x|, |x*|) = x ו-|x − x*| = x − x*.',
          formula: `x − ${expected} ≤ ${absTol} + ${relTol}·x`,
        },
        {
          title: 'בידוד x_max והצבת הנתונים',
          explanation: 'מעבירים אגפים ומחלקים ב-(1 − ε_rel).',
          formula: `x·(1 − ${relTol}) ≤ ${expected} + ${absTol}\nx_max = (${expected} + ${absTol}) / ${fmt(1 - relTol)} = ${fmt(xMax, 5)}`,
          result: `x_max = ${fmt(xMax, 5)}`,
        },
      ],
    });
  }

  // 9. Weighted Exam Readiness Index R = 0.45*Mp + 0.40*Me + 0.15*C
  {
    const solvedTotal = randChoice(rng, [28, 35, 42, 49, 56, 63]);
    const visitedMods = randInt(rng, 4, 7);
    const examScore1 = randChoice(rng, [60, 65, 70, 75, 80]);
    const examScore2 = randChoice(rng, [70, 75, 80, 85, 90]);

    // Build synthetic storage state matching 7 modules * 10 questions = 70 total
    const fakeProgress = {};
    let rem = solvedTotal;
    for (let i = 0; i < EXAM_MODULE_IDS.length; i++) {
      const s = Math.min(10, rem);
      rem -= s;
      fakeProgress[EXAM_MODULE_IDS[i]] = {
        visited: i < visitedMods || s > 0,
        solved: s,
        total: 10,
      };
    }
    const visitedActual = EXAM_MODULE_IDS.filter((id) => fakeProgress[id].visited).length;
    const analytics = computeProgressAnalytics({
      progress: fakeProgress,
      examHistory: [
        { score: examScore2, total: 14, date: 2000 },
        { score: examScore1, total: 14, date: 1000 },
      ],
    });
    const ans = analytics.readinessIndex;
    const mp = (solvedTotal / 70) * 100;
    const me = 0.5 * (examScore1 + examScore2);
    const cov = (visitedActual / 7) * 100;

    problems.push({
      id: `exam-p9-${seed}`,
      prompt: `סטודנט פתר ${solvedTotal} מתוך 70 שאלות תרגול (וביקר ב-${visitedActual} מתוך 7 מודולים). בשני המבחנים המתוזמנים שביצע קיבל את הציונים ${examScore1}% ו-${examScore2}%. חשב את מדד המוכנות המשוקלל R (בסולם 0–100).`,
      formulaHint: 'R = 0.45·M_practice + 0.40·M_exam + 0.15·C_coverage',
      type: 'number',
      answer: ans,
      unit: 'נק׳',
      absTol: 0.15,
      relTol: 0.015,
      steps: [
        {
          title: 'חישוב שלושת המרכיבים באחוזים',
          explanation: 'מחשבים אחוז פתרון תרגול, ממוצע ציוני המבחנים ואחוז כיסוי המודולים.',
          formula: `M_practice = (${solvedTotal}/70)×100% = ${fmt(mp)}%\nM_exam = (${examScore1} + ${examScore2})/2 = ${fmt(me)}%\nC_coverage = (${visitedActual}/7)×100% = ${fmt(cov)}%`,
        },
        {
          title: 'שקלול לינארי למדד המוכנות R',
          explanation: 'מציבים במשקלים 0.45, 0.40 ו-0.15.',
          formula: `R = 0.45·${fmt(mp)} + 0.40·${fmt(me)} + 0.15·${fmt(cov)} = ${fmt(ans)}`,
          result: `R = ${fmt(ans)} / 100`,
        },
      ],
    });
  }

  // 10. OLS linear regression trend slope across 4 sequential exam attempts
  {
    const s1 = randChoice(rng, [48, 52, 56, 60, 64]);
    const step = randChoice(rng, [4, 6, 8, 10]);
    const jitter = randChoice(rng, [-2, 0, 2, 4]);
    const ys = [s1, s1 + step + jitter, s1 + 2 * step - jitter, s1 + 3 * step];
    const xs = [1, 2, 3, 4];
    const reg = linearRegressionOLS(xs, ys);
    const ans = reg.slope;
    const meanY = ys.reduce((a, b) => a + b, 0) / 4;

    problems.push({
      id: `exam-p10-${seed}`,
      prompt: `בארבעה מבחנים עוקבים (t = 1, 2, 3, 4) התקבלו הציונים ${ys.join('%, ')}%. חשב את שיפוע קו המגמה הלינארי (OLS) ביחידות נקודות-ציון למבחן.`,
      formulaHint: 'slope = Σ(t_i − t̄)(y_i − ȳ) / Σ(t_i − t̄)²   (with t̄ = 2.5, Σ(t_i − t̄)² = 5)',
      type: 'number',
      answer: ans,
      unit: 'נק׳/מבחן',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב ממוצעי הצירים וסכום ריבועי הסטיות בציר הזמן',
          explanation: 'עבור ארבעה ניסיונות עוקבים t = 1, 2, 3, 4 הממוצע הוא t̄ = 2.5.',
          formula: `t̄ = 2.5 ,  Σ(t_i − t̄)² = (−1.5)² + (−0.5)² + (0.5)² + (1.5)² = 5\nȳ = (${ys.join(' + ')}) / 4 = ${fmt(meanY)}`,
        },
        {
          title: 'חישוב השונות המשותפת והשיפוע m',
          explanation: 'מחשבים Σ(t_i − t̄)(y_i − ȳ) ומחלקים ב-5.',
          formula: `Σ(t_i − t̄)(y_i − ȳ) = ${fmt(ans * 5)}\nslope = ${fmt(ans * 5)} / 5 = ${fmt(ans)} pts/exam`,
          result: `slope = ${fmt(ans)} pts/exam`,
        },
      ],
    });
  }

  return problems;
}
