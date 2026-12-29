/**
 * Deterministic generated practice problem bank (10 problems) for Module 5 (Complex Analysis).
 * Covers:
 * 1. Conformal map local magnification factor |f'(z0)|
 * 2. Conformal map local rotation angle arg(f'(z0)) in degrees
 * 3. Joukowsky transformation w = z + c²/z image of a point on the circle |z| = c
 * 4. Simple-pole residue of rational function (A*z + B) / [(z - p1)(z - p2)]
 * 5. Higher-order pole residue of e^(a*z) / z^m at z = 0
 * 6. Essential singularity residue of z^k * e^(a/z) at z = 0
 * 7. Cauchy Residue Theorem contour integral (1/(2πi)) ∮_{|z|=R} f(z) dz (inside vs outside poles!)
 * 8. Real improper or trigonometric integral via residues (alternating ∫ dx/(x²+a²) & ∫ dθ/(a+b cos θ))
 * 9. Laurent series coefficient a_n in the middle annulus a < |z| < b of 1/[(z-a)(z-b)]
 * 10. Conceptual diagnostic multiple-choice (3 randomized variants: Cauchy-Riemann, singularities, Laurent annuli)
 *
 * Every numeric answer is computed directly via `src/core/complex-analysis.js`.
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import { formatNum, factorial, DEG_TO_RAD } from '../../core/math.js';
import { lri } from '../../core/bidi.js';
import { complex, fromPolar, cDiv, cExp, cMul, cPow, cInv } from '../../core/complex.js';
import {
  evalConformalMap,
  analyzeRationalSingularities,
  exactExpPoleResidue,
  computeResidueCauchy,
  evaluateContourIntegral,
  realTrigIntegralRef,
  computeLaurentSeries,
  formatComplexI,
} from '../../core/complex-analysis.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

/**
 * Generate 10 randomized (seeded) Hebrew complex analysis practice problems.
 */
export function generateComplexProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. Conformal map local magnification |f'(z0)| for w = z² or w = e^z
  {
    const useExp = randInt(rng, 0, 1) === 1;
    if (!useExp) {
      const x0 = randChoice(rng, [1, 1.5, 2, 3, -2]);
      const y0 = randChoice(rng, [1, 2, 3, 4, -1.5]);
      const z0 = complex(x0, y0);
      const ev = evalConformalMap('z2', z0);
      const ans = ev.scaleFactor;

      problems.push({
        id: `cpx-p1-${seed}`,
        prompt: `נתונה ההעתקה הקונפורמית w = z². חשב את מקדם ההגדלה המקומי (Magnification Factor) |f′(z₀)| בנקודה z₀ = ${formatComplexI(z0)}.`,
        formulaHint: 'f′(z) = 2z   |   Scale = |f′(z₀)| = 2·√(x₀² + y₀²)',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.02,
        relTol: 0.02,
        steps: [
          {
            title: 'גזירת ההעתקה המרוכבת',
            explanation: 'עבור f(z) = z², הנגזרת המרוכבת היא f′(z) = 2z.',
            formula: `f′(z₀) = 2·(${formatComplexI(z0)}) = ${formatComplexI(ev.dw)}`,
          },
          {
            title: 'חישוב הגודל |f′(z₀)|',
            explanation: 'פקטור ההגדלה של אורכים אינפיניטסימליים הוא מודולוס הנגזרת.',
            formula: `|f′(z₀)| = 2·√((${x0})² + (${y0})²) = ${fmt(ans)}`,
            result: `|f′(z₀)| = ${fmt(ans)}`,
          },
        ],
      });
    } else {
      const x0 = randChoice(rng, [0.5, 1.0, 1.2, 1.5, -0.5]);
      const y0 = randChoice(rng, [0.5, 1.0, 1.5, 2.0]);
      const z0 = complex(x0, y0);
      const ev = evalConformalMap('exp', z0);
      const ans = ev.scaleFactor;

      problems.push({
        id: `cpx-p1-${seed}`,
        prompt: `נתונה ההעתקה הקונפורמית w = e^z. חשב את מקדם ההגדלה המקומי |f′(z₀)| בנקודה z₀ = ${formatComplexI(z0)}.`,
        formulaHint: 'f′(z) = e^z   |   |e^(x₀ + i·y₀)| = e^(x₀)',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.02,
        relTol: 0.02,
        steps: [
          {
            title: 'גזירת w = e^z',
            explanation: 'האקספוננט המרוכב שווה לנגזרתו בכל המישור: f′(z) = e^z.',
            formula: `f′(z₀) = e^(${x0}) · (cos ${y0} + i·sin ${y0})`,
          },
          {
            title: 'חישוב המודולוס |f′(z₀)|',
            explanation: 'החלק המדומה y₀ משפיע רק על זווית הסיבוב, לא על ההגדלה!',
            formula: `|f′(z₀)| = e^(${x0}) = ${fmt(ans)}`,
            result: `|f′(z₀)| = ${fmt(ans)}`,
          },
        ],
      });
    }
  }

  // 2. Conformal map local rotation angle arg(f'(z0)) in degrees for w = z²
  {
    const x0 = randChoice(rng, [1, 2, 3, 4]);
    const y0 = randChoice(rng, [1, 2, 3, -1, -2]);
    const z0 = complex(x0, y0);
    const ev = evalConformalMap('z2', z0);
    const ans = ev.rotationDeg;

    problems.push({
      id: `cpx-p2-${seed}`,
      prompt: `בהעתקה w = z², חשב את זווית הסיבוב המקומית arg(f′(z₀)) במעלות (בתחום ${lri('(−180°, 180°]')}) בנקודה z₀ = ${formatComplexI(z0)}.`,
      formulaHint: 'f′(z₀) = 2z₀   |   θ_rot = arg(2z₀) = atan2(y₀, x₀)',
      type: 'number',
      answer: ans,
      unit: '°',
      absTol: 0.3,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב הנגזרת f′(z₀)',
          explanation: 'כיוון שהכפלה בקבוע החיובי 2 אינה משנה את הארגומנט, arg(2z₀) = arg(z₀).',
          formula: `f′(z₀) = ${formatComplexI(ev.dw)}`,
        },
        {
          title: 'חישוב הזווית במעלות',
          explanation: 'מחשבים atan2(y₀, x₀) וממירים מרדיאנים למעלות.',
          formula: `arg(f′(z₀)) = atan2(${y0}, ${x0}) = ${fmt(ans)}°`,
          result: `${fmt(ans)}°`,
        },
      ],
    });
  }

  // 3. Joukowsky map w = z + c²/z on the circle |z| = c
  {
    const c = randChoice(rng, [1, 1.5, 2, 2.5, 3]);
    const thetaDeg = randChoice(rng, [30, 45, 60, 120, 135, 150]);
    const z0 = fromPolar(c, thetaDeg * DEG_TO_RAD);
    const ev = evalConformalMap('joukowsky', z0, { c });
    const ans = ev.w.re;

    problems.push({
      id: `cpx-p3-${seed}`,
      prompt: `בהעתקת ז׳וקובסקי w = z + ${fmt(c * c)}/z (כלומר c = ${c}), הנקודה z₀ = ${c}·e^(i·${thetaDeg}°) נמצאת על המעגל |z| = ${c}. חשב את הערך הממשי של התמונה w(z₀).`,
      formulaHint: 'z = c·e^(iθ)  ⇒  w = c·e^(iθ) + c·e^(−iθ) = 2c·cos(θ)',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.02,
      relTol: 0.02,
      steps: [
        {
          title: 'הצבת z = c·e^(iθ) בנוסחת ז׳וקובסקי',
          explanation: 'עבור כל נקודה על המעגל |z| = c, האיבר השני הוא הצמוד של הראשון ולכן החלק המדומה מתבטל לחלוטין.',
          formula: `w = ${c}·e^(i·${thetaDeg}°) + (${fmt(c * c)} / (${c}·e^(i·${thetaDeg}°))) = ${c}·(e^(i·${thetaDeg}°) + e^(−i·${thetaDeg}°))`,
        },
        {
          title: 'חישוב 2c·cos(θ)',
          explanation: 'המעגל |z| = c מועתק כולו לקטע הממשי [−2c, 2c].',
          formula: `w(z₀) = 2·${c}·cos(${thetaDeg}°) = ${fmt(ans)}`,
          result: `w(z₀) = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 4. Residue at a simple pole of rational function (A*z + B) / [(z - p1)(z - p2)]
  {
    const p1 = randChoice(rng, [1, 2, 3, -1]);
    const p2 = p1 + randChoice(rng, [2, 3, 4, 5]);
    const A = randChoice(rng, [2, 3, 4, 5]);
    let B = randChoice(rng, [-3, -1, 1, 3, 5]);
    if (A * p1 + B === 0) B += 2; // Ensure numerator does not vanish at z0 = p1 (strictly simple pole)
    // (z - p1)(z - p2) = z^2 - (p1+p2)z + p1*p2
    const analysis = analyzeRationalSingularities([A, B], [1, -(p1 + p2), p1 * p2]);
    const pole1 = analysis.singularities.find((s) => Math.abs(s.z0.re - p1) < 1e-6);
    const ans = pole1.residue.re;

    const p1Term = p1 >= 0 ? `(z − ${p1})` : `(z + ${-p1})`;
    const p2Term = p2 >= 0 ? `(z − ${p2})` : `(z + ${-p2})`;
    const numStr = `${A}z ${B >= 0 ? '+ ' + B : '− ' + (-B)}`;

    problems.push({
      id: `cpx-p4-${seed}`,
      prompt: `נתונה הפונקציה f(z) = (${numStr}) / [${p1Term}${p2Term}]. חשב את השארית Res(f, ${p1}) בקוטב הפשוט z₀ = ${p1}.`,
      formulaHint: 'Simple pole:  Res(f, z₀) = lim_{z→z₀} (z − z₀)·f(z)',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.01,
      relTol: 0.02,
      steps: [
        {
          title: 'צמצום הגורם (z − z₀)',
          explanation: `z₀ = ${p1} הוא קוטב פשוט (ריבוי 1 במכנה והמונה אינו מתאפס בו).`,
          formula: `Res(f, ${p1}) = (${A}·(${p1}) ${B >= 0 ? '+ ' + B : '− ' + (-B)}) / (${p1} − ${p2})`,
        },
        {
          title: 'חישוב הערך הסופי',
          explanation: 'מציבים ומחשבים את היחס.',
          formula: `Res(f, ${p1}) = ${A * p1 + B} / ${p1 - p2} = ${fmt(ans)}`,
          result: `Res = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 5. Higher-order pole residue of e^(a*z) / z^m at z = 0
  {
    const a = randChoice(rng, [1, 2, 3, -2]);
    const m = randChoice(rng, [2, 3, 4]);
    const res = exactExpPoleResidue(a, 0, m);
    const ans = res.re;

    problems.push({
      id: `cpx-p5-${seed}`,
      prompt: `חשב את השארית Res(f, 0) של הפונקציה f(z) = e^(${a}z) / z^${m} בקוטב מסדר ${m} בראשית.`,
      formulaHint: 'Pole of order m:  Res(f, 0) = [1/(m−1)!] · d^(m−1)/dz^(m−1)[e^(az)]|_{z=0} = a^(m−1) / (m−1)!',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.01,
      relTol: 0.02,
      steps: [
        {
          title: 'שימוש בנוסחת קוטב מסדר m (או טור לורן)',
          explanation: `הפונקציה e^(${a}z) = Σ (${a}z)^k / k!, ולכן לאחר חלוקה ב-z^${m}, מקדם 1/z מתקבל עבור k = ${m - 1}.`,
          formula: `Res(f, 0) = (${a})^${m - 1} / ${m - 1}! = ${a ** (m - 1)} / ${factorial(m - 1)}`,
          result: `Res = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 6. Essential singularity residue of z^k * e^(a/z) at z = 0
  {
    const k = randChoice(rng, [1, 2, 3]);
    const a = randChoice(rng, [1, 2, 3]);
    const f = (z) => cMul(cPow(z, k), cExp(cDiv(complex(a, 0), z)));
    const res = computeResidueCauchy(f, complex(0, 0), { radius: 0.8, panels: 160 });
    const ans = res.re;
    const nIdx = k + 1;

    problems.push({
      id: `cpx-p6-${seed}`,
      prompt: `לפונקציה f(z) = z^${k} · e^(${a}/z) יש נקודה סינגולרית עיקרית ב-z = 0. חשב את השארית Res(f, 0) מפיתוח טור לורן.`,
      formulaHint: 'e^(a/z) = Σ_{n=0}^{∞} a^n / (n! · z^n)   ⇒   find coefficient of z^(−1)',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.01,
      relTol: 0.02,
      steps: [
        {
          title: 'פיתוח טור לורן של f(z) סביב הראשית',
          explanation: `מכפילים את טור האקספוננט ב-z^${k}: האיבר הכללי הוא a^n / n! · z^(${k} − n).`,
          formula: `f(z) = Σ_{n=0}^{∞} (${a}^n / n!) · z^(${k} − n)`,
        },
        {
          title: 'חילוץ המקדם a_{-1}',
          explanation: `דורשים ${k} − n = −1 ⇒ n = ${nIdx}.`,
          formula: `Res(f, 0) = ${a}^${nIdx} / ${nIdx}! = ${a ** nIdx} / ${factorial(nIdx)} = ${fmt(ans)}`,
          result: `Res = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 7. Cauchy Residue Theorem: (1 / 2πi) ∮_{|z|=R} (C*z + D) / [(z - p1)(z - p2)] dz where ONLY p1 is inside!
  {
    const p1 = randChoice(rng, [1, -1, 1.5]);
    const p2 = randChoice(rng, [4, 5, -4]);
    const R = 2.5; // strictly between |p1| <= 1.5 and |p2| >= 4!
    const C = randChoice(rng, [2, 3, 4]);
    let D = randChoice(rng, [1, 2, -2, 4]);
    if (Math.abs(C * p1 + D) < 1e-9) D += 2; // Ensure inside pole p1 is not removable
    const den = [1, -(p1 + p2), p1 * p2];
    const evalRes = evaluateContourIntegral({
      presetId: 'custom-rational',
      params: { num: [C, D], den },
      contour: { type: 'circle', cx: 0, cy: 0, r: R, orientation: 1 },
    });
    const ans = evalRes.sumWeightedResidues.re;

    const p1Term = p1 >= 0 ? `(z − ${p1})` : `(z + ${-p1})`;
    const p2Term = p2 >= 0 ? `(z − ${p2})` : `(z + ${-p2})`;
    const numStr = `${C}z ${D >= 0 ? '+ ' + D : '− ' + (-D)}`;

    problems.push({
      id: `cpx-p7-${seed}`,
      prompt: `חשב את ערך הביטוי I = (1 / 2πi) ∮_{|z|=${R}} (${numStr}) / [${p1Term}${p2Term}] dz (במגמה חיובית נגד כיוון השעון). שים לב אילו קטבים נמצאים בתוך המעגל!`,
      formulaHint: '(1 / 2πi) ∮_γ f(z) dz = Σ_{z_k inside γ} Res(f, z_k)',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.01,
      relTol: 0.02,
      steps: [
        {
          title: 'בדיקת מיקום הקטבים ביחס למעגל |z| = ' + R,
          explanation: `הקוטב z₁ = ${p1} מקיים |z₁| = ${Math.abs(p1)} < ${R} (בפנים), בעוד הקוטב z₂ = ${p2} מקיים |z₂| = ${Math.abs(p2)} > ${R} (בחוץ — אינו תורם!).`,
          formula: `Inside: z₁ = ${p1}   |   Outside: z₂ = ${p2}`,
        },
        {
          title: 'חישוב השארית של הקוטב הפנימי בלבד',
          explanation: 'לפי משפט השארית, (1/2πi) ∮ f(z) dz = Res(f, z₁).',
          formula: `I = Res(f, ${p1}) = (${C}·(${p1}) ${D >= 0 ? '+ ' + D : '− ' + (-D)}) / (${p1} ${p2 >= 0 ? '− ' + p2 : '+ ' + (-p2)}) = ${fmt(ans)}`,
          result: `I = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 8. Real integral via residues (alternating improper ∫ dx/(x²+a²) and trig ∫_0^{2π} dθ/(a + b cos θ))
  {
    const isTrig = randInt(rng, 0, 1) === 1;
    if (!isTrig) {
      const a = randChoice(rng, [1, 2, 3, 4, 5]);
      const res = evaluateContourIntegral({
        presetId: 'improper-real',
        params: { a },
        contour: { type: 'semicircle', cx: 0, cy: 0, r: a + 5, orientation: 1 },
      });
      const ans = res.realIntegralRef.exactValue;

      problems.push({
        id: `cpx-p8-${seed}`,
        prompt: `באמצעות משפט השארית על חצי מעגל עליון, חשב את האינטגרל הממשי הלא-אמיתי I = ∫_{-∞}^{∞} dx / (x² + ${a * a}).`,
        formulaHint: 'Pole in UHP: z = i·a   |   I = 2πi · Res(1/(z² + a²), i·a) = π / a',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.01,
        relTol: 0.02,
        steps: [
          {
            title: 'מציאת הקוטב בחצי המישור העליון',
            explanation: `הקטבים של 1/(z² + ${a * a}) הם z = ±${a}i. רק z = +${a}i נמצא בחצי המישור העליון.`,
            formula: `Res(f, ${a}i) = 1 / (2·${a}i) = −i / ${2 * a}`,
          },
          {
            title: 'יישום משפט השארית',
            explanation: 'תרומת הקשת העליונה שואפת ל-0 כ-O(1/R), ולכן האינטגרל הממשי שווה ל-2πi כפול השארית.',
            formula: `I = 2πi · [1 / (${2 * a}i)] = π / ${a} = ${fmt(ans)}`,
            result: `I = ${fmt(ans)}`,
          },
        ],
      });
    } else {
      const pairs = [[5, 3], [5, 4], [10, 6], [13, 5], [13, 12]];
      const [a, b] = randChoice(rng, pairs);
      const ans = realTrigIntegralRef(a, b);
      const sq = Math.sqrt(a * a - b * b);

      problems.push({
        id: `cpx-p8-${seed}`,
        prompt: `באמצעות הצבת z = e^(iθ) על מעגל היחידה |z| = 1 ומשפט השארית, חשב את האינטגרל I = ∫_0^{2π} dθ / (${a} + ${b}·cos θ).`,
        formulaHint: '∫_0^{2π} dθ / (a + b·cos θ) = 2π / √(a² − b²)   (for a > |b|)',
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.01,
        relTol: 0.02,
        steps: [
          {
            title: 'מעבר לאינטגרל על מעגל היחידה |z| = 1',
            explanation: 'מציבים cos θ = (z + z⁻¹)/2 ו-dθ = dz/(iz) ומקבלים קוטב יחיד בתוך מעגל היחידה.',
            formula: `√(a² − b²) = √(${a}² − ${b}²) = √${a * a - b * b} = ${fmt(sq)}`,
          },
          {
            title: 'חישוב הערך הסופי',
            explanation: 'משפט השארית נותן 2π / √(a² − b²).',
            formula: `I = 2π / ${fmt(sq)} = ${fmt(ans)}`,
            result: `I = ${fmt(ans)}`,
          },
        ],
      });
    }
  }

  // 9. Laurent series coefficient a_n in the middle annulus r1 < |z| < r2 of 1/[(z-r1)(z-r2)]
  {
    const r1 = randChoice(rng, [1, 2]);
    const r2 = r1 + randChoice(rng, [1, 2, 3]);
    const targetN = randChoice(rng, [-3, -2, -1, 0, 1, 2]);
    const f = (z) => cDiv(complex(1, 0), cMul(complex(z.re - r1, z.im), complex(z.re - r2, z.im)));
    const series = computeLaurentSeries(f, complex(0, 0), {
      rIn: r1,
      rOut: r2,
      nMin: -4,
      nMax: 4,
    });
    const ans = series.coeffMap.get(targetN).re;

    problems.push({
      id: `cpx-p9-${seed}`,
      prompt: `מפתחים את הפונקציה f(z) = 1 / [(z − ${r1})(z − ${r2})] לטור לורן סביב z₀ = 0 בטבעת הביניים ${r1} < |z| < ${r2}. חשב את המקדם a_{${targetN}} של החזקה z^(${targetN}).`,
      formulaHint: '1/[(z−r₁)(z−r₂)] = [1/(r₂−r₁)] · [1/(z−r₂) − 1/(z−r₁)]   (expand |z|<r₂ & |z|>r₁)',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.005,
      relTol: 0.02,
      steps: [
        {
          title: 'פירוק לשברים חלקיים',
          explanation: 'מפרקים את הפונקציה להפרש שני שברים פשוטים ומתאימים כל שבר לטור גאומטרי מתכנס בטבעת.',
          formula: `f(z) = [1 / ${r2 - r1}] · [1/(z − ${r2}) − 1/(z − ${r1})]`,
        },
        {
          title: 'פיתוח מתכנס בטבעת ' + `${r1} < |z| < ${r2}`,
          explanation: targetN < 0
            ? `עבור חזקה שלילית n = ${targetN} התרומה מגיעה מהאיבר −1/(z−${r1}) (שבו |${r1}/z| < 1): a_n = −(${r1}^(${-targetN - 1})) / (${r2 - r1}).`
            : `עבור חזקה אי-שלילית n = ${targetN} התרומה מגיעה מהאיבר 1/(z−${r2}) (שבו |z/${r2}| < 1): a_n = −1 / [(${r2 - r1}) · ${r2}^(${targetN + 1})].`,
          formula: `a_{${targetN}} = ${fmt(ans)}`,
          result: `a_{${targetN}} = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 10. Conceptual diagnostic multiple-choice (3 randomized variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const choices = shuffle(rng, [
        { value: 'cr_harmonic', label: 'משוואות קושי–רימן (u_x = v_y, u_y = −v_x) מתקיימות, ו-u, v הן פונקציות הרמוניות (∇²u = ∇²v = 0) שקווי הרמה שלהן אורתוגונליים' },
        { value: 'cr_wrong_sign', label: 'מתקיים u_x = −v_y ו-u_y = v_x, ולכן קווי הרמה של u ו-v תמיד מקבילים' },
        { value: 'only_poly', label: 'משוואות קושי–רימן מתקיימות רק עבור פולינומים ואינן תקפות ל-e^z או sin(z)' },
        { value: 'always_conformal', label: 'כל פונקציה אנליטית שומרת על זוויות בכל נקודה, כולל נקודות שבהן f′(z₀) = 0' },
      ]);
      problems.push({
        id: `cpx-p10-${seed}`,
        prompt: 'איזו קביעה מתארת נכונה פונקציה אנליטית f(z) = u(x,y) + i·v(x,y) בתחום פתוח?',
        formulaHint: 'Cauchy-Riemann: u_x = v_y , u_y = −v_x',
        type: 'choice',
        answer: 'cr_harmonic',
        choices,
        steps: [
          {
            title: 'משוואות קושי–רימן והרמוניות',
            explanation: 'גזירה נוספת של u_x = v_y ו-u_y = −v_x נותנת u_xx + u_yy = v_yx − v_xy = 0 (משוואת לפלס), והמכפלה הסקלרית ∇u · ∇v = u_x v_x + u_y v_y = 0 מוכיחה אורתוגונליות.',
            formula: '∇²u = 0 , ∇²v = 0 , ∇u · ∇v = 0',
            result: 'קיום קושי–רימן, הרמוניות ואורתוגונליות',
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'pole_order_2', label: 'קוטב מסדר 2 (Pole of order 2), כי ל-sin(z) יש אפס פשוט בראשית המצמצם חזקה אחת של z³' },
        { value: 'pole_order_3', label: 'קוטב מסדר 3, כי המכנה הוא z³' },
        { value: 'removable', label: 'נקודה סינגולרית סליקה, כי sin(0) = 0' },
        { value: 'essential', label: 'נקודה סינגולרית עיקרית, כי sin(z) היא פונקציה טרנסצנדנטית' },
      ]);
      problems.push({
        id: `cpx-p10-${seed}`,
        prompt: 'מהו סוג הנקודה הסינגולרית של הפונקציה f(z) = sin(z) / z³ בראשית z₀ = 0?',
        formulaHint: 'sin(z) = z − z³/6 + z⁵/120 − …',
        type: 'choice',
        answer: 'pole_order_2',
        choices,
        steps: [
          {
            title: 'פיתוח לורן של sin(z)/z³ סביב z = 0',
            explanation: 'מחלקים את טור טיילור של sin(z) ב-z³: האיבר השלילי ביותר הוא 1/z², ולכן זהו קוטב מסדר 2 (והשארית היא a_{-1} = 0!).',
            formula: 'sin(z)/z³ = 1/z² − 1/6 + z²/120 − …  ⇒  order = 2, Res = 0',
            result: 'קוטב מסדר 2',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'three_annuli', label: 'שלושה אזורי פיתוח שונים סביב z₀ = 0: עיגול |z| < 1 (טיילור), טבעת 1 < |z| < 3 (לורן דו-צדדי), וחוץ |z| > 3 (חזקות שליליות)' },
        { value: 'single_series', label: 'טור לורן יחיד המתכנס בכל המישור המרוכב למעט z = 1 ו-z = −3' },
        { value: 'only_disk', label: 'אזור התכנסות יחיד |z| < 1 בלבד' },
        { value: 'two_annuli', label: 'שני אזורים בלבד: |z| < 3 ו-|z| > 3' },
      ]);
      problems.push({
        id: `cpx-p10-${seed}`,
        prompt: 'כמה טורי לורן שונים קיימים לפונקציה f(z) = 1 / [(z − 1)(z + 3)] סביב המרכז z₀ = 0, ובאילו אזורים?',
        formulaHint: 'Singularities at |z₁| = 1 and |z₂| = 3',
        type: 'choice',
        answer: 'three_annuli',
        choices,
        steps: [
          {
            title: 'חלוקת המישור לפי מרחקי הסינגולריות מ-z₀ = 0',
            explanation: 'הקטבים הם z = 1 (מרחק 1) ו-z = −3 (מרחק 3). שני מעגלים אלו מחלקים את המישור ל-3 טבעות התכנסות נפרדות.',
            formula: 'Region 1: |z| < 1   |   Region 2: 1 < |z| < 3   |   Region 3: |z| > 3',
            result: '3 אזורי פיתוח (|z|<1, 1<|z|<3, |z|>3)',
          },
        ],
      });
    }
  }

  return problems;
}
