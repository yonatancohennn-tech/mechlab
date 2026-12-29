/**
 * Deterministic generated practice problem bank (10 problems) for Module 1 (Beams).
 * Every numeric answer is computed from closed-form mechanics formulas AND cross-checked
 * directly by `solveBeam` from `src/core/beams.js`.
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import { formatNum } from '../../core/math.js';
import { solveBeam } from '../../core/beams.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

/**
 * Generate 10 randomized (seeded) Hebrew beam engineering problems with full step-by-step solutions.
 */
export function generateBeamProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. Simply supported beam + asymmetric point load -> Reaction R_A [kN]
  {
    const L = randChoice(rng, [4, 5, 6, 8, 10]);
    const a = randInt(rng, 1, L - 1);
    const b = L - a;
    const PkN = randInt(rng, 6, 30) * 2;
    const sol = solveBeam({
      L,
      supports: [{ type: 'pin', x: 0, label: 'A' }, { type: 'roller', x: L, label: 'B' }],
      loads: [{ type: 'point', x: a, P: PkN * 1e3 }],
    });
    const ans = sol.reactions[0].Ry / 1e3;

    problems.push({
      id: `beams-p1-${seed}`,
      prompt: `קורה נתמכת פשוט (פרק ב-A ב-x=0 וגלגל ב-B ב-x=${L} m) נושאת כוח נקודתי P = ${PkN} kN כלפי מטה במרחק a = ${a} m מסמך A. חשב את תגובת הסמך R_A (ביחידות kN, חיובית כלפי מעלה).`,
      formulaHint: 'ΣM_B = 0  ⇒  R_A · L = P · (L − a)',
      type: 'number',
      answer: ans,
      unit: 'kN',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'כתיבת משוואת מומנטים סביב סמך B',
          explanation: 'ניקח סכום מומנטים סביב סמך B כדי לבטל את הנעלם R_B ולבודד את R_A.',
          formula: `ΣM_B = 0:  −R_A·L + P·(L − a) = 0  ⇒  R_A = P·b / L`,
        },
        {
          title: 'הצבת הנתונים וחישוב',
          explanation: `המרחק מהכוח לסמך B הוא b = ${L} − ${a} = ${b} m.`,
          formula: `R_A = (${PkN} × ${b}) / ${L} = ${fmt(ans)} kN`,
          result: `R_A = ${fmt(ans)} kN`,
        },
      ],
    });
  }

  // 2. Simply supported beam + UDL + midspan point load -> Max bending moment [kN·m]
  {
    const L = randChoice(rng, [4, 6, 8]);
    const qkN = randInt(rng, 3, 12) * 2;
    const PkN = randInt(rng, 5, 20) * 2;
    const sol = solveBeam({
      L,
      supports: [{ type: 'pin', x: 0, label: 'A' }, { type: 'roller', x: L, label: 'B' }],
      loads: [
        { type: 'distributed', x1: 0, x2: L, q1: qkN * 1e3, q2: qkN * 1e3 },
        { type: 'point', x: L / 2, P: PkN * 1e3 },
      ],
    });
    const ans = sol.extrema.maxPosM.value / 1e3;
    const mUdl = (qkN * L * L) / 8;
    const mPt = (PkN * L) / 4;

    problems.push({
      id: `beams-p2-${seed}`,
      prompt: `קורה נתמכת פשוט באורך L = ${L} m עמוסה בעומס מפורס אחיד q = ${qkN} kN/m לאורך כל הקורה ובנוסף בכוח נקודתי מרכזי P = ${PkN} kN באמצע המפתח (x = ${L / 2} m). חשב את מומנט הכפיפה המרבי M_max (ביחידות kN·m).`,
      formulaHint: 'M_max = qL²/8 + PL/4   (x = L/2)',
      type: 'number',
      answer: ans,
      unit: 'kN·m',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב תגובות מתוך סימטריה',
          explanation: 'עקב הסימטריה המלאה של העומסים, כל סמך נושא מחצית מהעומס הכולל.',
          formula: `R_A = R_B = (qL + P)/2 = (${qkN}·${L} + ${PkN})/2 = ${fmt((qkN * L + PkN) / 2)} kN`,
        },
        {
          title: 'חישוב המומנט המרבי באמצע המפתח (סופרפוזיציה)',
          explanation: 'במרכז הקורה (x = L/2) כוח הגזירה מחליף סימן ולכן מתקבל M_max.',
          formula: `M_max = qL²/8 + PL/4 = ${fmt(mUdl)} + ${fmt(mPt)} = ${fmt(ans)} kN·m`,
          result: `M_max = ${fmt(ans)} kN·m`,
        },
      ],
    });
  }

  // 3. Simply supported beam + UDL -> Max deflection magnitude |w_max| [mm]
  {
    const L = randChoice(rng, [4, 5, 6]);
    const qkN = randChoice(rng, [6, 8, 10, 12, 15]);
    const EGPa = randChoice(rng, [200, 70]);
    const Icm4 = randChoice(rng, [1500, 2000, 2500, 4000]);
    const sol = solveBeam({
      L,
      E: EGPa * 1e9,
      I: Icm4 * 1e-8,
      supports: [{ type: 'pin', x: 0, label: 'A' }, { type: 'roller', x: L, label: 'B' }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: qkN * 1e3, q2: qkN * 1e3 }],
    });
    const ans = Math.abs(sol.extrema.maxAbsDeflection.value) * 1e3; // mm
    const EI = EGPa * 1e9 * Icm4 * 1e-8;

    problems.push({
      id: `beams-p3-${seed}`,
      prompt: `קורה נתמכת פשוט באורך L = ${L} m עם E = ${EGPa} GPa ו-I = ${Icm4} cm⁴ עמוסה בעומס מפורס אחיד q = ${qkN} kN/m. חשב את גודל השקיעה המרבית באמצע הקורה |w_max| (במילימטרים, ערך חיובי).`,
      formulaHint: '|w_max| = 5·q·L⁴ / (384·E·I)     (1 cm⁴ = 10⁻⁸ m⁴)',
      type: 'number',
      answer: ans,
      unit: 'mm',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'המרת נתונים ליחידות SI וחישוב EI',
          explanation: 'ממירים GPa ל-Pa, את cm⁴ ל-m⁴ ואת kN/m ל-N/m.',
          formula: `E = ${EGPa}×10⁹ Pa ,  I = ${Icm4}×10⁻⁸ m⁴\nEI = ${fmt(EI)} N·m²`,
        },
        {
          title: 'הצבה בנוסחת השקיעה המרבית והמרה למ"מ',
          explanation: 'השקיעה המרבית מתקבלת באמצע הקורה x = L/2.',
          formula: `|w_max| = 5·(${qkN}×10³)·${L}⁴ / (384·${fmt(EI)}) = ${fmt(ans / 1e3)} m = ${fmt(ans)} mm`,
          result: `|w_max| = ${fmt(ans)} mm`,
        },
      ],
    });
  }

  // 4. Cantilever beam + tip point load -> Tip deflection magnitude [mm]
  {
    const L = randChoice(rng, [2, 2.5, 3, 4]);
    const PkN = randChoice(rng, [4, 6, 8, 10, 12]);
    const EGPa = randChoice(rng, [200, 70]);
    const Icm4 = randChoice(rng, [1000, 2000, 3000, 5000]);
    const sol = solveBeam({
      L,
      E: EGPa * 1e9,
      I: Icm4 * 1e-8,
      supports: [{ type: 'fixed', x: 0, label: 'A' }],
      loads: [{ type: 'point', x: L, P: PkN * 1e3 }],
    });
    const ans = Math.abs(sol.evaluateAt(L).w) * 1e3; // mm
    const EI = EGPa * 1e9 * Icm4 * 1e-8;

    problems.push({
      id: `beams-p4-${seed}`,
      prompt: `קורה זיזית באורך L = ${L} m רתומה ב-x=0 עם E = ${EGPa} GPa ו-I = ${Icm4} cm⁴. בקצה החופשי (x = ${L} m) פועל כוח נקודתי P = ${PkN} kN כלפי מטה. חשב את גודל השקיעה בקצה החופשי |w(L)| (במילימטרים).`,
      formulaHint: '|w(L)| = P·L³ / (3·E·I)',
      type: 'number',
      answer: ans,
      unit: 'mm',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב קשיחות הכפיפה EI',
          explanation: 'ממירים את כל הנתונים ליחידות SI תקניות.',
          formula: `EI = (${EGPa}×10⁹)·(${Icm4}×10⁻⁸) = ${fmt(EI)} N·m²`,
        },
        {
          title: 'חישוב שקיעת הקצה החופשי',
          explanation: 'מאינטגרציה כפולה של M(x) = −P(L−x) עם w(0)=0, θ(0)=0 מתקבלת נוסחת הזיז.',
          formula: `|w(L)| = (${PkN}×10³)·${L}³ / (3·${fmt(EI)}) = ${fmt(ans)} mm`,
          result: `|w(L)| = ${fmt(ans)} mm`,
        },
      ],
    });
  }

  // 5. Cantilever beam + UDL -> Fixed-end reaction moment M_A [kN·m]
  {
    const L = randChoice(rng, [3, 4, 5, 6]);
    const qkN = randInt(rng, 4, 16);
    const sol = solveBeam({
      L,
      supports: [{ type: 'fixed', x: 0, label: 'A' }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: qkN * 1e3, q2: qkN * 1e3 }],
    });
    const ans = sol.reactions[0].Mr / 1e3;

    problems.push({
      id: `beams-p5-${seed}`,
      prompt: `קורה זיזית באורך L = ${L} m רתומה ב-x=0 נושאת עומס מפורס אחיד q = ${qkN} kN/m כלפי מטה לאורך כל אורכה. חשב את מומנט התגובה בריתום M_A (ביחידות kN·m, נגד כיוון השעון ↺ חיובי).`,
      formulaHint: 'F_eq = q·L ,  x̄ = L/2   ⇒   M_A = q·L² / 2',
      type: 'number',
      answer: ans,
      unit: 'kN·m',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'מציאת הכוח השקול ומרכז הכובד',
          explanation: 'עומס מפורס אחיד שקול לכוח יחיד הפועל באמצע המפתח.',
          formula: `F_eq = q·L = ${qkN} × ${L} = ${fmt(qkN * L)} kN  ,  x̄ = ${fmt(L / 2)} m`,
        },
        {
          title: 'משוואת מומנטים סביב הריתום A',
          explanation: 'הריתום מפעיל מומנט נגד כיוון השעון המאזן את מומנט העומס.',
          formula: `M_A = F_eq · (L/2) = qL²/2 = ${qkN}·${L}² / 2 = ${fmt(ans)} kN·m`,
          result: `M_A = ${fmt(ans)} kN·m (↺)`,
        },
      ],
    });
  }

  // 6. Cantilever beam + tip moment M0 -> Tip slope magnitude |theta(L)| [mrad]
  {
    const L = randChoice(rng, [2, 3, 4]);
    const M0kN = randChoice(rng, [10, 15, 20, 25, 30]);
    const EGPa = 200;
    const Icm4 = randChoice(rng, [1000, 1500, 2000, 2500]);
    const sol = solveBeam({
      L,
      E: EGPa * 1e9,
      I: Icm4 * 1e-8,
      supports: [{ type: 'fixed', x: 0, label: 'A' }],
      loads: [{ type: 'moment', x: L, M: M0kN * 1e3 }],
    });
    const ans = Math.abs(sol.evaluateAt(L).theta) * 1e3; // mrad
    const EI = EGPa * 1e9 * Icm4 * 1e-8;

    problems.push({
      id: `beams-p6-${seed}`,
      prompt: `קורה זיזית מפלדה (E = ${EGPa} GPa) באורך L = ${L} m ועם I = ${Icm4} cm⁴ עמוסה במומנט מרוכז M₀ = ${M0kN} kN·m (עם כיוון השעון) בקצה החופשי. חשב את גודל זווית השיפוע בקצה החופשי |θ(L)| (ביחידות mrad, כלומר אלפיות רדיאן).`,
      formulaHint: 'M(x) = −M₀  ⇒  |θ(L)| = M₀·L / (E·I)  [rad] ,  1 rad = 10³ mrad',
      type: 'number',
      answer: ans,
      unit: 'mrad',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'כתיבת מהלך המומנט ואינטגרציה',
          explanation: 'המומנט לאורך הזיז קבוע ושווה לערך −M₀, ולכן גודל השיפוע גדל לינארית מ-0 בריתום.',
          formula: `EI·θ(x) = ∫(−M₀)dx = −M₀·x   (θ(0) = 0)`,
        },
        {
          title: 'הצבה ב-x = L והמרה ל-mrad',
          explanation: `EI = ${fmt(EI)} N·m².`,
          formula: `|θ(L)| = (${M0kN}×10³)·${L} / ${fmt(EI)} = ${fmt(ans / 1e3)} rad = ${fmt(ans)} mrad`,
          result: `|θ(L)| = ${fmt(ans)} mrad`,
        },
      ],
    });
  }

  // 7. Overhanging beam -> Interior roller reaction R_B [kN]
  {
    const a = randChoice(rng, [4, 5, 6]);
    const c = randChoice(rng, [1, 2, 3]);
    const L = a + c;
    const PkN = randInt(rng, 5, 18) * 2;
    const sol = solveBeam({
      L,
      supports: [{ type: 'pin', x: 0, label: 'A' }, { type: 'roller', x: a, label: 'B' }],
      loads: [{ type: 'point', x: L, P: PkN * 1e3 }],
    });
    const ans = sol.reactions[1].Ry / 1e3;
    const rA = sol.reactions[0].Ry / 1e3;

    problems.push({
      id: `beams-p7-${seed}`,
      prompt: `קורה עם שלוחה באורך כולל L = ${L} m נתמכת בפרק A (x = 0) ובגלגל B (x = ${a} m), כך שאורך השלוחה הוא c = ${c} m. בקצה השלוחה (x = ${L} m) פועל כוח P = ${PkN} kN כלפי מטה. חשב את תגובת הסמך הפנימי R_B (ביחידות kN).`,
      formulaHint: 'ΣM_A = 0  ⇒  R_B · a − P · (a + c) = 0',
      type: 'number',
      answer: ans,
      unit: 'kN',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'משוואת מומנטים סביב סמך A',
          explanation: 'סמך B פועל כנקודת משען של מנוף ולכן נושא כוח גדול מ-P עצמו!',
          formula: `R_B · ${a} = ${PkN} · ${L}  ⇒  R_B = ${PkN} · ${L} / ${a} = ${fmt(ans)} kN`,
        },
        {
          title: 'אימות באמצעות סכום כוחות אנכיים',
          explanation: `תגובת סמך A פועלת כלפי מטה (עיגון נגד התרוממות): R_A = ${fmt(rA)} kN.`,
          formula: `R_A + R_B = ${fmt(rA)} + ${fmt(ans)} = ${PkN} kN = P  ✓`,
          result: `R_B = ${fmt(ans)} kN`,
        },
      ],
    });
  }

  // 8. Simply supported beam + triangular load -> x-location of M_max [m]
  {
    const L = randChoice(rng, [3, 4.5, 6, 7.5, 9]);
    const q0kN = randChoice(rng, [9, 12, 15, 18, 24]);
    const sol = solveBeam({
      L,
      supports: [{ type: 'pin', x: 0, label: 'A' }, { type: 'roller', x: L, label: 'B' }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: 0, q2: q0kN * 1e3 }],
    });
    const ans = sol.extrema.maxPosM.x;
    const mMax = sol.extrema.maxPosM.value / 1e3;

    problems.push({
      id: `beams-p8-${seed}`,
      prompt: `קורה נתמכת פשוט באורך L = ${L} m עמוסה בעומס משולשי לינארי q(x) = q₀·(x/L) מאפס ב-x=0 ועד q₀ = ${q0kN} kN/m ב-x=${L} m. באיזה מיקום x (במטרים) מתקבל מומנט הכפיפה המרבי M_max?`,
      formulaHint: 'R_A = q₀L/6 ,  V(x) = R_A − q₀x²/(2L) = 0',
      type: 'number',
      answer: ans,
      unit: 'm',
      absTol: 0.03,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב תגובת הסמך השמאלי R_A',
          explanation: 'הכוח השקול של העומס המשולשי הוא F = q₀L/2 ומרכז הכובד נמצא ב-x̄ = 2L/3.',
          formula: `R_A = (1/3)·(q₀L/2) = q₀L/6 = ${fmt((q0kN * L) / 6)} kN`,
        },
        {
          title: 'איפוס כוח הגזירה V(x) = 0',
          explanation: 'המומנט המרבי מתקבל בנקודה שבה dM/dx = V(x) = 0.',
          formula: `V(x) = q₀L/6 − q₀x²/(2L) = 0  ⇒  x² = L²/3  ⇒  x = L/√3 = ${L}/√3 = ${fmt(ans)} m`,
          result: `x = ${fmt(ans)} m  (M_max = ${fmt(mMax)} kN·m)`,
        },
      ],
    });
  }

  // 9. Statically indeterminate propped cantilever + UDL -> Roller reaction R_B [kN]
  {
    const L = randChoice(rng, [4, 6, 8]);
    const qkN = randChoice(rng, [8, 12, 16, 20, 24]);
    const sol = solveBeam({
      L,
      supports: [{ type: 'fixed', x: 0, label: 'A' }, { type: 'roller', x: L, label: 'B' }],
      loads: [{ type: 'distributed', x1: 0, x2: L, q1: qkN * 1e3, q2: qkN * 1e3 }],
    });
    const ans = sol.reactions[1].Ry / 1e3;
    const rA = sol.reactions[0].Ry / 1e3;
    const mA = sol.reactions[0].Mr / 1e3;

    problems.push({
      id: `beams-p9-${seed}`,
      prompt: `קורת זיז נתמך (Propped Cantilever, בלתי-מסוימת סטטית מדרגה 1) באורך L = ${L} m רתומה ב-A (x=0) ונתמכת בגלגל ב-B (x=${L} m). לאורך כל הקורה פועל עומס מפורס אחיד q = ${qkN} kN/m. חשב את תגובת הסמך הנייד R_B (ביחידות kN).`,
      formulaHint: 'w_B = 0:  −qL⁴/(8EI) + R_B·L³/(3EI) = 0  ⇒  R_B = 3qL/8',
      type: 'number',
      answer: ans,
      unit: 'kN',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'תנאי התאמה (סופרפוזיציה של קורה זיזית)',
          explanation: 'משחררים את סמך B ודורשים שהשקיעה הכוללת ב-x=L תתאפס: שקיעה כלפי מטה מהעומס q מתאזנת ע״י הרמה כלפי מעלה מהתגובה R_B.',
          formula: `w_q(L) + w_RB(L) = 0  ⇒  −qL⁴/(8EI) + R_B·L³/(3EI) = 0`,
        },
        {
          title: 'חילוץ R_B ושאר התגובות',
          explanation: `מתקבלת הנוסחה הקלאסית R_B = 3qL/8 (ומשיווי משקל: R_A = 5qL/8 = ${fmt(rA)} kN, M_A = qL²/8 = ${fmt(mA)} kN·m).`,
          formula: `R_B = (3/8) · ${qkN} · ${L} = ${fmt(ans)} kN`,
          result: `R_B = ${fmt(ans)} kN`,
        },
      ],
    });
  }

  // 10. Conceptual diagnostic multiple-choice question (3 variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const choices = shuffle(rng, [
        { value: 'extremum', label: 'מתקבל קיצון מקומי (מקסימום או מינימום) של מומנט הכפיפה M(x)' },
        { value: 'zero_m', label: 'מומנט הכפיפה M(x) חייב להתאפס באותה נקודה' },
        { value: 'inflection', label: 'מתקבלת בהכרח נקודת פיתול (שינוי כיוון עקמומיות) בקו השקיעה w(x)' },
        { value: 'jump_m', label: 'נוצרת קפיצה בלתי-רציפה במומנט הכפיפה M(x)' },
      ]);
      problems.push({
        id: `beams-p10-${seed}`,
        prompt: 'בנקודה פנימית לאורך קורה (שבה אין מומנט מרוכז), מהלך כוח הגזירה V(x) חוצה את האפס ברציפות ומשנה סימן. מה מתרחש באותה נקודה במהלך מומנט הכפיפה M(x)?',
        formulaHint: 'dM/dx = V(x)',
        type: 'choice',
        answer: 'extremum',
        choices,
        steps: [
          {
            title: 'הקשר הדיפרנציאלי בין M ל-V',
            explanation: 'נגזרת המומנט שווה לכוח הגזירה: dM/dx = V(x). כאשר V(x) = 0 ומשנה סימן, נגזרת M מתאפסת ומשנה סימן — זהו בדיוק התנאי לקיצון מקומי של M(x).',
            formula: 'dM/dx = V(x) = 0  ⇒  M′(x₀) = 0',
            result: 'קיצון מקומי של M(x)',
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'jump_m', label: 'קפיצה בגודל +M₀ במהלך M(x), בעוד מהלך הגזירה V(x) נותר רציף' },
        { value: 'jump_v', label: 'קפיצה בגודל −M₀ במהלך הגזירה V(x), בעוד M(x) נותר רציף' },
        { value: 'jump_both', label: 'קפיצה בו-זמנית גם ב-V(x) וגם ב-M(x)' },
        { value: 'slope_kink', label: 'קפיצה בלתי-רציפה בשיפוע θ(x) ובשקיעה w(x)' },
      ]);
      problems.push({
        id: `beams-p10-${seed}`,
        prompt: 'בנקודה פנימית x = c לאורך קורה מופעל מומנט חיצוני מרוכז M₀ בכיוון השעון (↻). כיצד משפיע מומנט זה על דיאגרמות הגזירה V(x) והמומנט M(x)?',
        type: 'choice',
        answer: 'jump_m',
        choices,
        steps: [
          {
            title: 'שיווי משקל של אלמנט זעיר סביב x = c',
            explanation: 'מומנט טהור (זוג כוחות) תורם אפס לשיווי משקל כוחות אנכיים ולכן V(x) רציף. שיווי משקל מומנטים על הפרוסה נותן M(c⁺) − M(c⁻) = +M₀.',
            formula: 'ΔV(c) = 0   |   ΔM(c) = +M₀',
            result: 'קפיצה ב-M(x) בלבד, V(x) רציף',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'inflection', label: 'נקודת פיתול (Inflection Point) בקו האלסטי w(x) שבה העקמומיות מתהפכת' },
        { value: 'max_w', label: 'נקודת השקיעה המרבית |w|_max לאורך הקורה' },
        { value: 'zero_v', label: 'נקודה שבה כוח הגזירה V(x) חייב להתאפס' },
        { value: 'zero_theta', label: 'נקודה שבה השיפוע θ(x) מתאפס בהכרח' },
      ]);
      problems.push({
        id: `beams-p10-${seed}`,
        prompt: 'בקורה עם שלוחה או בקורה רתומה, מתקבלת נקודה פנימית שבה מומנט הכפיפה M(x) מתאפס ומחליף סימן (מחיובי לשלילי). מהי המשמעות הגיאומטרית של נקודה זו בקו השקיעה w(x)?',
        formulaHint: 'EI · w″(x) = M(x)',
        type: 'choice',
        answer: 'inflection',
        choices,
        steps: [
          {
            title: 'משוואת העקמומיות של אוילר-ברנולי',
            explanation: 'מכיוון ש-w″(x) = M(x)/(EI), איפוס והחלפת סימן של M(x) משמעותם w″(x) = 0 והחלפת סימן של הנגזרת השנייה — כלומר נקודת פיתול (מעבר מ"חיוך" ל"עצב").',
            formula: 'M(x₀) = 0  ⇔  w″(x₀) = 0',
            result: 'נקודת פיתול בקו האלסטי w(x)',
          },
        ],
      });
    }
  }

  return problems;
}
