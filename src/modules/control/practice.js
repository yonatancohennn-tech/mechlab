/**
 * Deterministic generated practice problem bank (10 problems) for Module 4 (Linear Systems & Control).
 * Covers:
 * 1. 2nd-order canonical step overshoot Mp (%)
 * 2. 2nd-order step peak time tp (s) from polynomial transfer function
 * 3. 2nd-order 2% settling time ts ≈ 4/(ζωₙ)
 * 4. Unity-feedback steady-state error ess (Type-0 step or Type-1 ramp)
 * 5. Bode 1st-order lag magnitude (dB) at a specified frequency ω
 * 6. Bode 1st-order lag phase (deg) at a specified frequency ω
 * 7. Bode Gain Margin (dB) of 3rd-order Type-1 loop K / [s(s+a)(s+b)]
 * 8. Routh-Hurwitz critical marginal gain K_crit of cubic s^3 + a*s^2 + b*s + K = 0
 * 9. Root locus asymptote centroid σ_a for open-loop poles & zeros
 * 10. Conceptual control diagnostic multiple-choice (3 randomized variants: Nyquist, Routh, PID)
 *
 * Every numeric answer is computed directly by `src/core/control.js`.
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import { formatNum } from '../../core/math.js';
import { cAbs } from '../../core/complex.js';
import { magToDb } from '../../core/units.js';
import {
  createTF,
  analyzeTF,
  secondOrderStepSpecs,
  tfEvalFreq,
  exactBodePhaseDeg,
  computeMargins,
  routhGainRange,
  computeRootLocus,
} from '../../core/control.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

/**
 * Generate 10 randomized (seeded) Hebrew linear systems & control practice problems.
 */
export function generateControlProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. 2nd-order step overshoot Mp (%)
  {
    const wn = randChoice(rng, [2, 3, 4, 5, 6, 8]);
    const zeta = randChoice(rng, [0.2, 0.25, 0.3, 0.4, 0.5, 0.6]);
    const specs = secondOrderStepSpecs(wn, zeta, 1);
    const a1 = 2 * zeta * wn;
    const a0 = wn * wn;
    const ans = specs.overshootPercent;

    problems.push({
      id: `ctrl-p1-${seed}`,
      prompt: `נתונה מערכת קנונית מסדר שני שפונקציית התמסורת שלה T(s) = ${fmt(a0)} / (s² + ${fmt(a1)}s + ${fmt(a0)}). חשב את אחוז חריגת היתר המרבית (Overshoot, M_p) בתגובה למדרגת יחידה (באחוזים).`,
      formulaHint: 's² + 2ζωₙs + ωₙ²  ⇒  M_p(%) = 100 · exp(−πζ / √(1 − ζ²))',
      type: 'number',
      answer: ans,
      unit: '%',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'חילוץ התדירות הטבעית ωₙ ויחס הריסון ζ',
          explanation: 'משווים את המכנה לצורה הקנונית s² + 2ζωₙs + ωₙ².',
          formula: `ωₙ = √${fmt(a0)} = ${wn} rad/s\n2ζωₙ = ${fmt(a1)}  ⇒  ζ = ${fmt(a1)} / (2·${wn}) = ${zeta}`,
        },
        {
          title: 'חישוב אחוז חריגת היתר M_p',
          explanation: 'מציבים את ζ בנוסחת חריגת היתר האנליטית למערכת תת-מרוסנת.',
          formula: `M_p = exp(−π·${zeta} / √(1 − ${zeta}²)) × 100% = ${fmt(ans)}%`,
          result: `M_p = ${fmt(ans)} %`,
        },
      ],
    });
  }

  // 2. 2nd-order peak time tp (s)
  {
    const wn = randChoice(rng, [3, 4, 5, 6, 10]);
    const zeta = randChoice(rng, [0.2, 0.25, 0.3, 0.4, 0.5]);
    const specs = secondOrderStepSpecs(wn, zeta, 1);
    const a1 = 2 * zeta * wn;
    const a0 = wn * wn;
    const ans = specs.peakTime;

    problems.push({
      id: `ctrl-p2-${seed}`,
      prompt: `עבור המערכת T(s) = ${fmt(a0)} / (s² + ${fmt(a1)}s + ${fmt(a0)}), חשב את זמן השיא t_p (Peak Time) בתגובה למדרגת יחידה (ביחידות s).`,
      formulaHint: 'ω_d = ωₙ·√(1 − ζ²)   |   t_p = π / ω_d',
      type: 'number',
      answer: ans,
      unit: 's',
      absTol: 0.01,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב התדירות המרוסנת ω_d',
          explanation: `מהמכנה מקבלים ωₙ = ${wn} rad/s ו-ζ = ${zeta}.`,
          formula: `ω_d = ${wn}·√(1 − ${zeta}²) = ${fmt(specs.wd)} rad/s`,
        },
        {
          title: 'חישוב זמן השיא t_p',
          explanation: 'השיא הראשון של תגובת המדרגה מתקבל בחצי מחזור מרוסן.',
          formula: `t_p = π / ${fmt(specs.wd)} = ${fmt(ans)} s`,
          result: `t_p = ${fmt(ans)} s`,
        },
      ],
    });
  }

  // 3. 2nd-order 2% settling time ts ≈ 4 / (ζωₙ)
  {
    const sigma = randChoice(rng, [0.5, 0.8, 1.0, 1.25, 1.6, 2.0, 2.5]);
    const wd = randChoice(rng, [2, 3, 4, 5]);
    const a1 = 2 * sigma;
    const a0 = sigma * sigma + wd * wd;
    const wn = Math.sqrt(a0);
    const zeta = sigma / wn;
    const specs = secondOrderStepSpecs(wn, zeta, 1);
    const ans = specs.settlingTime2Approx;

    problems.push({
      id: `ctrl-p3-${seed}`,
      prompt: `מערכת בקרה מסדר שני בעלת קטבים בחוג סגור ב-s = −${fmt(sigma)} ± j${wd} (כלומר מכנה s² + ${fmt(a1)}s + ${fmt(a0)}). חשב את זמן ההתייצבות לפי קריטריון 2% בקירוב התקני t_s(2%) ≈ 4/(ζωₙ) (ביחידות s).`,
      formulaHint: 'σ = ζωₙ = −Re(p)   |   t_s(2%) ≈ 4 / σ',
      type: 'number',
      answer: ans,
      unit: 's',
      absTol: 0.04,
      relTol: 0.02,
      steps: [
        {
          title: 'זיהוי קצב הדעיכה σ = ζωₙ',
          explanation: 'קצב הדעיכה של מעטפת האקספוננט הוא הערך המוחלט של החלק הממשי של הקטבים.',
          formula: `σ = ζωₙ = ${fmt(sigma)} s⁻¹`,
        },
        {
          title: 'חישוב זמן ההתייצבות t_s(2%)',
          explanation: 'מציבים בקירוב ארבעת קבועי הזמן (e⁻⁴ ≈ 0.0183 < 2%).',
          formula: `t_s(2%) ≈ 4 / ${fmt(sigma)} = ${fmt(ans)} s`,
          result: `t_s(2%) = ${fmt(ans)} s`,
        },
      ],
    });
  }

  // 4. Unity-feedback steady-state error (alternating Type-0 step & Type-1 ramp)
  {
    const isRamp = randInt(rng, 0, 1) === 1;
    if (!isRamp) {
      const K = randChoice(rng, [6, 8, 12, 15, 18, 24]);
      const p1 = randChoice(rng, [1, 2, 3]);
      const p2 = randChoice(rng, [2, 3, 4]);
      const L = createTF([K], [1, p1 + p2, p1 * p2]);
      const info = analyzeTF(L);
      const ans = info.errorConstants.essStep;

      problems.push({
        id: `ctrl-p4-${seed}`,
        prompt: `נתונה מערכת בחוג סגור עם משוב שלילי אחיד (H = 1) ופונקציית תמסורת פתוחה L(s) = ${K} / [(s + ${p1})(s + ${p2})]. חשב את שגיאת המצב המתמיד e_ss עבור כניסת מדרגת יחידה r(t) = 1.`,
        formulaHint: 'K_p = lim_{s→0} L(s)   |   e_ss = 1 / (1 + K_p)',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.005,
        relTol: 0.02,
        steps: [
          {
            title: 'חישוב קבוע שגיאת המיקום K_p',
            explanation: 'המערכת היא מטיפוס 0 (אין קוטב בראשית), לכן K_p = L(0).',
            formula: `K_p = ${K} / (${p1} · ${p2}) = ${fmt(info.errorConstants.Kp)}`,
          },
          {
            title: 'חישוב שגיאת המצב המתמיד e_ss',
            explanation: 'ממשפט הערך הסופי מתקבל e_ss = 1 / (1 + K_p).',
            formula: `e_ss = 1 / (1 + ${fmt(info.errorConstants.Kp)}) = ${fmt(ans)}`,
            result: `e_ss = ${fmt(ans)}`,
          },
        ],
      });
    } else {
      const p1 = randChoice(rng, [2, 3, 4, 5]);
      const p2 = randChoice(rng, [2, 4, 5]);
      // Routh stability of 1 + K / [s(s+p1)(s+p2)] = 0 requires 0 < K < (p1+p2)*p1*p2
      const kCrit = (p1 + p2) * p1 * p2;
      const validK = [6, 8, 10, 12, 16, 20, 24, 30].filter((k) => k < 0.85 * kCrit);
      const K = randChoice(rng, validK);
      const L = createTF([K], [1, p1 + p2, p1 * p2, 0]);
      const info = analyzeTF(L);
      const ans = info.errorConstants.essRamp;

      problems.push({
        id: `ctrl-p4-${seed}`,
        prompt: `נתונה מערכת מטיפוס 1 בחוג סגור עם משוב שלילי אחיד ופונקציית תמסורת פתוחה L(s) = ${K} / [s(s + ${p1})(s + ${p2})]. חשב את שגיאת המצב המתמיד e_ss עבור כניסת שיפוע יחידה r(t) = t.`,
        formulaHint: 'K_v = lim_{s→0} s·L(s)   |   e_ss(ramp) = 1 / K_v',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.01,
        relTol: 0.02,
        steps: [
          {
            title: 'חישוב קבוע שגיאת המהירות K_v',
            explanation: 'מצמצמים את האינטגרטור s במונה ובמכנה ומציבים s = 0.',
            formula: `K_v = lim_{s→0} s·L(s) = ${K} / (${p1} · ${p2}) = ${fmt(info.errorConstants.Kv)}`,
          },
          {
            title: 'חישוב שגיאת המצב המתמיד לשיפוע',
            explanation: 'עבור מערכת מטיפוס 1 יציבה, e_ss(ramp) = 1 / K_v.',
            formula: `e_ss = 1 / ${fmt(info.errorConstants.Kv)} = ${fmt(ans)}`,
            result: `e_ss = ${fmt(ans)}`,
          },
        ],
      });
    }
  }

  // 5. Bode 1st-order lag magnitude (dB)
  {
    const K = randChoice(rng, [1, 2, 4, 5, 10]);
    const tau = randChoice(rng, [0.1, 0.2, 0.25, 0.5, 1.0]);
    const mult = randChoice(rng, [1, 2, 3, 4]);
    const w = mult / tau;
    const tf = createTF([K], [tau, 1]);
    const mag = cAbs(tfEvalFreq(tf, w));
    const ans = magToDb(mag);

    problems.push({
      id: `ctrl-p5-${seed}`,
      prompt: `עבור מערכת פיגור מסדר ראשון G(s) = ${K} / (${tau}s + 1), חשב את ההגבר בעקום בודה בדציבלים (dB) בתדירות ω = ${fmt(w)} rad/s.`,
      formulaHint: '|G(jω)|_dB = 20·log₁₀(K) − 10·log₁₀(1 + (ωτ)²)',
      type: 'number',
      answer: ans,
      unit: 'dB',
      absTol: 0.08,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב הגודל |G(jω)|',
          explanation: `המכפלה ωτ = ${fmt(w)}·${tau} = ${mult}.`,
          formula: `|G(j${fmt(w)})| = ${K} / √(1 + ${mult}²) = ${fmt(mag)}`,
        },
        {
          title: 'המרה לדציבלים (dB)',
          explanation: 'מחשבים 20·log₁₀|G(jω)| (בתדירות הפינה ωτ = 1 ההנחתה היא בדיוק −3.01 dB).',
          formula: `|G(j${fmt(w)})|_dB = 20·log₁₀(${fmt(mag)}) = ${fmt(ans)} dB`,
          result: `${fmt(ans)} dB`,
        },
      ],
    });
  }

  // 6. Bode 1st-order lag phase (deg)
  {
    const tau = randChoice(rng, [0.1, 0.2, 0.5, 1.0, 2.0]);
    const ratio = randChoice(rng, [0.5, 1, 2, 3, 5]);
    const w = ratio / tau;
    const tf = createTF([1], [tau, 1]);
    const ans = exactBodePhaseDeg(tf, w);

    problems.push({
      id: `ctrl-p6-${seed}`,
      prompt: `עבור מערכת פיגור מסדר ראשון G(s) = 1 / (${tau}s + 1), חשב את זווית הפאזה ∠G(jω) (במעלות, עם סימן שלילי) בתדירות ω = ${fmt(w)} rad/s.`,
      formulaHint: '∠G(jω) = −arctan(ω·τ)',
      type: 'number',
      answer: ans,
      unit: '°',
      absTol: 0.3,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב המכפלה ωτ',
          explanation: 'מציבים s = jω במכנה (1 + jωτ).',
          formula: `ω·τ = ${fmt(w)} · ${tau} = ${ratio}`,
        },
        {
          title: 'חישוב זווית הפאזה במעלות',
          explanation: 'פאזת קוטב יחיד בחצי המישור השמאלי היא −arctan(ωτ).',
          formula: `∠G(j${fmt(w)}) = −arctan(${ratio}) = ${fmt(ans)}°`,
          result: `${fmt(ans)}°`,
        },
      ],
    });
  }

  // 7. Bode Gain Margin (dB) of 3rd-order Type-1 loop K / [s(s+a)(s+b)]
  {
    const a = randChoice(rng, [1, 2, 3]);
    const b = randChoice(rng, [4, 5, 6, 8]);
    // At w_pc = sqrt(a*b), |L(j w_pc)| = K / ((a+b)*a*b), so K_crit = (a+b)*a*b
    const kCrit = (a + b) * a * b;
    const gmFactor = randChoice(rng, [2, 2.5, 3, 4, 5]);
    const K = kCrit / gmFactor;
    const L = createTF([K], [1, a + b, a * b, 0]);
    const margins = computeMargins(L);
    const ans = margins.gmDb;

    problems.push({
      id: `ctrl-p7-${seed}`,
      prompt: `נתונה מערכת חוג פתוח L(s) = ${fmt(K)} / [s(s + ${a})(s + ${b})]. חשב את מרווח ההגבר (Gain Margin) בדציבלים (dB).`,
      formulaHint: 'Im[L(jω_pc)] = 0 ⇒ ω_pc = √(a·b)  |  GM = 1 / |L(jω_pc)| ,  GM_dB = 20·log₁₀(GM)',
      type: 'number',
      answer: ans,
      unit: 'dB',
      absTol: 0.08,
      relTol: 0.02,
      steps: [
        {
          title: 'מציאת תדירות חציית הפאזה ω_pc',
          explanation: 'מציבים s = jω במכנה s³ + (a+b)s² + ab·s ומשווים את החלק המדומה לאפס.',
          formula: `ab − ω_pc² = 0  ⇒  ω_pc = √(${a}·${b}) = ${fmt(margins.wpc)} rad/s`,
        },
        {
          title: 'חישוב |L(jω_pc)| ומרווח ההגבר בדציבלים',
          explanation: 'בתדירות ω_pc החלק המדומה מתאפס ונותר רק החלק הממשי −(a+b)ω_pc².',
          formula: `|L(jω_pc)| = ${fmt(K)} / [(${a}+${b})·${a * b}] = ${fmt(1 / margins.gm)}\nGM = ${fmt(margins.gm)}  ⇒  GM_dB = 20·log₁₀(${fmt(margins.gm)}) = ${fmt(ans)} dB`,
          result: `GM = ${fmt(ans)} dB`,
        },
      ],
    });
  }

  // 8. Routh-Hurwitz critical marginal gain K_crit of cubic s^3 + a*s^2 + b*s + K = 0
  {
    const a = randChoice(rng, [2, 3, 4, 5, 6]);
    const b = randChoice(rng, [3, 4, 5, 6, 8, 9]);
    const gr = routhGainRange([1], [1, a, b, 0]);
    const ans = gr.firstCriticalK;

    problems.push({
      id: `ctrl-p8-${seed}`,
      prompt: `המשוואה האופיינית של מערכת בחוג סגור היא s³ + ${a}s² + ${b}s + K = 0 (עבור K > 0). באמצעות קריטריון ראות׳–הורוויץ, מצא את ההגבר הגבולי K_crit שבו המערכת עוברת ליציבות גבולית (0 < K < K_crit).`,
      formulaHint: 'Row s¹: (a·b − K) / a > 0   |   Row s⁰: K > 0',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'בניית מערך ראות׳ עבור פולינום ממעלה 3',
          explanation: 'כותבים את שורות s³, s² ומחשבים את האיבר הראשון בשורות s¹ ו-s⁰.',
          formula: `s³:  1 ,  ${b}\ns²:  ${a} ,  K\ns¹:  (${a}·${b} − K) / ${a}\ns⁰:  K`,
        },
        {
          title: 'דרישת חיוביות כל העמודה הראשונה',
          explanation: `עבור K = ${ans} שורת s¹ מתאפסת ומתקבלות תנודות בלתי מרוסנות בתדירות ω = √${b} = ${fmt(gr.oscillationOmega)} rad/s.`,
          formula: `${a}·${b} − K > 0  ⇒  0 < K < ${ans}`,
          result: `K_crit = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 9. Root locus asymptote centroid σ_a
  {
    const p1 = randChoice(rng, [1, 2, 3]);
    const p2 = p1 + randChoice(rng, [2, 3, 4]);
    const p3 = p2 + randChoice(rng, [2, 3, 4]);
    const hasZero = randInt(rng, 0, 1) === 1;

    if (!hasZero) {
      // G(s) = 1 / [s(s+p1)(s+p2)] -> poles 0, -p1, -p2 (n=3, m=0)
      const den = [1, p1 + p2, p1 * p2, 0];
      const rl = computeRootLocus({ num: [1], den });
      const ans = rl.asymptotes.centroid;

      problems.push({
        id: `ctrl-p9-${seed}`,
        prompt: `נתונה מערכת חוג פתוח G(s) = 1 / [s(s + ${p1})(s + ${p2})] בבקרת הגבר K > 0. חשב את נקודת המפגש של האסימפטוטות (Centroid σ_a) על הציר הממשי (עם סימן).`,
        formulaHint: 'σ_a = (Σp_i − Σz_j) / (n − m)',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.02,
        relTol: 0.02,
        steps: [
          {
            title: 'זיהוי הקטבים, האפסים ומספר האסימפטוטות',
            explanation: `יש n = 3 קטבים (0, −${p1}, −${p2}) ו-m = 0 אפסים סופיים, ולכן q = 3 אסימפטוטות בזוויות 60°, 180°, 300°.`,
            formula: `Σp_i = 0 + (−${p1}) + (−${p2}) = ${-(p1 + p2)}  ,  Σz_j = 0`,
          },
          {
            title: 'חישוב מרכז האסימפטוטות σ_a',
            explanation: 'מחלקים את הפרש הסכומים ב-n − m = 3.',
            formula: `σ_a = ${-(p1 + p2)} / 3 = ${fmt(ans)}`,
            result: `σ_a = ${fmt(ans)}`,
          },
        ],
      });
    } else {
      // G(s) = (s + z) / [(s+p1)(s+p2)(s+p3)] -> n=3, m=1, q=2 asymptotes (±90°)
      const z = randChoice(rng, [1, 2, 3]);
      // expand (s+p1)(s+p2)(s+p3)
      const s1 = p1 + p2 + p3;
      const s2 = p1 * p2 + p1 * p3 + p2 * p3;
      const s3 = p1 * p2 * p3;
      const rl = computeRootLocus({ num: [1, z], den: [1, s1, s2, s3] });
      const ans = rl.asymptotes.centroid;

      problems.push({
        id: `ctrl-p9-${seed}`,
        prompt: `נתונה מערכת חוג פתוח G(s) = (s + ${z}) / [(s + ${p1})(s + ${p2})(s + ${p3})]. חשב את מרכז האסימפטוטות σ_a של המקום הגיאומטרי של השורשים (עבור K > 0, עם סימן).`,
        formulaHint: 'σ_a = (Σp_i − Σz_j) / (n − m)',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.02,
        relTol: 0.02,
        steps: [
          {
            title: 'סכימת הקטבים והאפסים',
            explanation: `n = 3 קטבים (−${p1}, −${p2}, −${p3}) ואפס אחד (m = 1, ב-s = −${z}), לכן q = n − m = 2 אסימפטוטות בזוויות ±90°.`,
            formula: `Σp_i = −(${p1} + ${p2} + ${p3}) = ${-s1}  ,  Σz_j = −${z}`,
          },
          {
            title: 'חישוב מרכז האסימפטוטות σ_a',
            explanation: 'מחלקים את (Σp_i − Σz_j) ב-q = 2.',
            formula: `σ_a = (${-s1} − (−${z})) / 2 = ${fmt(ans)}`,
            result: `σ_a = ${fmt(ans)}`,
          },
        ],
      });
    }
  }

  // 10. Conceptual diagnostic multiple-choice question (3 randomized variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const choices = shuffle(rng, [
        { value: 'one_ccw', label: 'הקפה אחת נגד כיוון השעון (N = −1), כדי שיתקיים Z = N + P = −1 + 1 = 0' },
        { value: 'zero_enc', label: 'אפס הקפות (N = 0), כמו במערכת פתוחה יציבה' },
        { value: 'one_cw', label: 'הקפה אחת עם כיוון השעון (N = +1)' },
        { value: 'two_cw', label: 'שתי הקפות עם כיוון השעון (N = +2)' },
      ]);
      problems.push({
        id: `ctrl-p10-${seed}`,
        prompt: 'למערכת בחוג פתוח L(s) יש קוטב אחד בלתי יציב בחצי המישור הימני (P = 1). לפי קריטריון נייקוויסט, מה נדרש מעקום נייקוויסט סביב הנקודה (−1 + 0j) כדי שהחוג הסגור יהיה יציב (Z = 0)?',
        formulaHint: 'Nyquist: Z = N + P   (N > 0 clockwise, N < 0 counter-clockwise)',
        type: 'choice',
        answer: 'one_ccw',
        choices,
        steps: [
          {
            title: 'הצבה בנוסחת נייקוויסט Z = N + P',
            explanation: 'כאשר P = 1 ורוצים יציבות בחוג סגור (Z = 0), חייב להתקיים N = Z − P = −1, כלומר הקפה אחת נגד כיוון השעון סביב (−1, 0).',
            formula: 'Z = N + P = 0  ⇒  N = −P = −1 (1 CCW encirclement)',
            result: 'הקפה אחת נגד כיוון השעון (N = −1)',
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'd_adds_damping', label: 'הגדלת K_d מוסיפה ריסון (מוביל פאזה), מקטינה את חריגת היתר M_p ומשפרת את מרווח הפאזה, אך אינה מאפסת שגיאת מצב מתמיד' },
        { value: 'd_zeroes_ess', label: 'הגדלת K_d מאפסת את שגיאת המצב המתמיד e_ss עבור מדרגה גם במערכת מטיפוס 0' },
        { value: 'i_reduces_mp', label: 'הגדלת K_i מקטינה תמיד את חריגת היתר ומגדילה את מרווח הפאזה' },
        { value: 'p_zeroes_ess', label: 'בקר P טהור מאפס לחלוטין שגיאת מצב מתמיד למדרגה בכל מערכת מטיפוס 0' },
      ]);
      problems.push({
        id: `ctrl-p10-${seed}`,
        prompt: 'איזו קביעה מתארת נכונה את תרומת רכיבי בקר PID לביצועי החוג הסגור?',
        formulaHint: 'C_PID(s) = K_p + K_i/s + K_d·s',
        type: 'choice',
        answer: 'd_adds_damping',
        choices,
        steps: [
          {
            title: 'ניתוח תרומת האיבר הנגזרי (D) לעומת האינטגרלי (I)',
            explanation: 'האיבר הנגזרי מגיב לקצב השינוי של השגיאה (בולם תנודות ומוסיף פאזה חיובית), ומתאפס במצב מתמיד ולכן אינו משפיע על e_ss. האיבר האינטגרלי הוא זה שמאפס e_ss על חשבון פיגור פאזה של −90°.',
            formula: 'D: ↑PM, ↓Mp, e_ss unchanged   |   I: e_ss → 0, ↓PM, ↑Mp',
            result: 'K_d מוסיף ריסון ומקטין M_p ללא שינוי ב-e_ss',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'aux_symmetric', label: 'קיימים שורשים סימטריים ביחס לראשית (כגון זוג על הציר המדומה ±jω); בונים פולינום עזר A(s) מהשורה מעל ומחליפים בנגזרתו A′(s)' },
        { value: 'always_stable', label: 'המערכת תמיד יציבה אסימפטוטית ואין צורך להמשיך בטבלה' },
        { value: 'replace_eps', label: 'מחליפים רק את האפס בעמודה הראשונה ב-ε וממשיכים כרגיל' },
        { value: 'all_rhp', label: 'כל שורשי הפולינום נמצאים בחצי המישור הימני' },
      ]);
      problems.push({
        id: `ctrl-p10-${seed}`,
        prompt: 'מה משמעות הופעת שורה שלמה של אפסים בטבלת ראות׳–הורוויץ (מקרה מיוחד 2), וכיצד ממשיכים את הבנייה?',
        formulaHint: 'All-zero row at s^k ⇒ auxiliary polynomial A(s) from row s^(k+1)',
        type: 'choice',
        answer: 'aux_symmetric',
        choices,
        steps: [
          {
            title: 'שורת אפסים ופולינום העזר A(s)',
            explanation: 'שורת אפסים מעידה כי לפולינום קיים גורם זוגי A(s) ששורשיו סימטריים ביחס לראשית (כולל זוגות מדומים טהורים ±jω). מחליפים את שורת האפסים במקדמי הנגזרת A′(s) וממשיכים לבנות את הטבלה.',
            formula: 'A(s) divides P(s)  ⇒  replace zero row with dA(s)/ds',
            result: 'שורשים סימטריים — בניית A(s) והחלפה ב-A′(s)',
          },
        ],
      });
    }
  }

  return problems;
}
