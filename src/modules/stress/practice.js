/**
 * Deterministic generated practice problem bank (10 problems) for Module 2 (Stress).
 * Covers Mohr's circle, principal stresses & angles, 3D absolute max shear,
 * von Mises & Tresca yield criteria, torsion (shafts + power/RPM + Bredt-Batho),
 * combined loading, and Euler column buckling (including weak-axis inertia).
 * Every numeric answer is computed & verified directly by `src/core/stress.js`.
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import { formatNum } from '../../core/math.js';
import {
  planeStressAnalysis,
  yieldCriteria,
  solveTorsion,
  torqueFromPower,
  solveCombinedLoading,
  solveColumnBuckling,
  BUCKLING_END_CONDITIONS,
} from '../../core/stress.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

/**
 * Generate 10 randomized (seeded) Hebrew stress/torsion/buckling problems with full solutions.
 */
export function generateStressProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. Mohr's circle: Major principal stress sigma_1 [MPa]
  {
    const sx = randInt(rng, 4, 14) * 10;
    const sy = -randInt(rng, 1, 8) * 10;
    const txy = randInt(rng, 2, 7) * 10;
    const res = planeStressAnalysis({ sx, sy, txy });
    const ans = res.sigma1;

    problems.push({
      id: `stress-p1-${seed}`,
      prompt: `אלמנט במצב מאמץ מישורי נתון תחת σ_x = ${sx} MPa, σ_y = ${sy} MPa ו-τ_xy = ${txy} MPa. חשב את המאמץ הראשי המרבי σ₁ (ביחידות MPa).`,
      formulaHint: 'σ₁ = (σ_x + σ_y)/2 + √[((σ_x − σ_y)/2)² + τ_xy²]',
      type: 'number',
      answer: ans,
      unit: 'MPa',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב מרכז ורדיוס מעגל מור',
          explanation: 'מחשבים את המאמץ הממוצע ואת רדיוס המעגל R.',
          formula: `σ_avg = (${sx} + (${sy}))/2 = ${fmt(res.sigmaAvg)} MPa\nR = √[(${fmt((sx - sy) / 2)})² + ${txy}²] = ${fmt(res.radius)} MPa`,
        },
        {
          title: 'חישוב המאמץ הראשי המרבי σ₁',
          explanation: 'מוסיפים את הרדיוס למרכז המעגל.',
          formula: `σ₁ = ${fmt(res.sigmaAvg)} + ${fmt(res.radius)} = ${fmt(ans)} MPa   (σ₂ = ${fmt(res.sigma2)} MPa)`,
          result: `σ₁ = ${fmt(ans)} MPa`,
        },
      ],
    });
  }

  // 2. Mohr's circle: Principal angle theta_p1 [deg]
  {
    // Pick clean positive txy and sx > sy so theta_p1 is nicely in (0, 45) deg
    const halfDiff = randChoice(rng, [20, 30, 40, 50, 60]);
    const avg = randChoice(rng, [10, 20, 30, 40]);
    const sx = avg + halfDiff;
    const sy = avg - halfDiff;
    const txy = randChoice(rng, [15, 20, 30, 40, 50]);
    const res = planeStressAnalysis({ sx, sy, txy });
    const ans = res.thetaP1Deg;

    problems.push({
      id: `stress-p2-${seed}`,
      prompt: `עבור מצב מאמץ מישורי σ_x = ${sx} MPa, σ_y = ${sy} MPa ו-τ_xy = ${txy} MPa, חשב את הזווית הראשית θ_p1 (במעלות, חיובית נגד כיוון השעון) מציר x אל כיוון המאמץ הראשי המרבי σ₁.`,
      formulaHint: 'tan(2θ_p1) = 2·τ_xy / (σ_x − σ_y)',
      type: 'number',
      answer: ans,
      unit: '°',
      absTol: 0.15,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב הזווית הכפולה 2θ_p1 על מעגל מור',
          explanation: 'מכיוון ש-σ_x > σ_y ו-τ_xy > 0, הזווית 2θ_p1 נמצאת ברביע הראשון (בין 0° ל-90°).',
          formula: `tan(2θ_p1) = (2 × ${txy}) / (${sx} − ${sy}) = ${fmt((2 * txy) / (sx - sy))}\n2θ_p1 = ${fmt(2 * ans)}°`,
        },
        {
          title: 'חלוקה ב-2 למציאת הזווית הפיזית θ_p1',
          explanation: 'זוויות על מעגל מור כפולות מהזוויות הפיזיות באלמנט.',
          formula: `θ_p1 = ${fmt(2 * ans)}° / 2 = ${fmt(ans)}°`,
          result: `θ_p1 = ${fmt(ans)}°`,
        },
      ],
    });
  }

  // 3. 3D Mohr's circle trap: Absolute max shear stress when sigma1 > sigma2 > 0
  {
    const sx = randChoice(rng, [120, 140, 160, 180]);
    const sy = randChoice(rng, [60, 80, 90, 100]);
    const txy = randChoice(rng, [15, 20, 25, 30]);
    const res = planeStressAnalysis({ sx, sy, txy });
    const ans = res.tauMaxAbs;

    problems.push({
      id: `stress-p3-${seed}`,
      prompt: `בדופן של רכיב במאמץ מישורי (σ₃ = 0) נמדדו σ_x = ${sx} MPa, σ_y = ${sy} MPa ו-τ_xy = ${txy} MPa. חשב את מאמץ הגזירה המרבי המוחלט בתלת-ממד τ_max,abs (ביחידות MPa). שים לב לסימן המאמצים הראשיים!`,
      formulaHint: 'τ_max,abs = (σ_I − σ_III)/2   where (σ_I, σ_II, σ_III) = sort(σ₁, σ₂, 0)',
      type: 'number',
      answer: ans,
      unit: 'MPa',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב המאמצים הראשיים במישור',
          explanation: 'מחשבים σ₁ ו-σ₂ ממעגל מור הדו-ממדי.',
          formula: `σ_avg = ${fmt(res.sigmaAvg)} MPa ,  R = ${fmt(res.radius)} MPa\nσ₁ = ${fmt(res.sigma1)} MPa ,  σ₂ = ${fmt(res.sigma2)} MPa`,
        },
        {
          title: 'הוספת σ₃ = 0 ומציאת הגזירה המרבית המוחלטת',
          explanation: 'מכיוון ששני המאמצים הראשיים במישור חיוביים (מתיחה), המאמץ הראשי המינימלי בתלת-ממד הוא σ_III = 0 ולכן τ_max,abs = σ₁/2 > R!',
          formula: `τ_max,abs = (σ₁ − 0)/2 = ${fmt(res.sigma1)} / 2 = ${fmt(ans)} MPa  (vs R = ${fmt(res.radius)} MPa)`,
          result: `τ_max,abs = ${fmt(ans)} MPa`,
        },
      ],
    });
  }

  // 4. von Mises equivalent stress & Safety Factor
  {
    const s1 = randChoice(rng, [120, 140, 160, 180]);
    const s2 = -randChoice(rng, [40, 60, 80, 100]);
    const Sy = randChoice(rng, [250, 300, 350, 400]);
    const y = yieldCriteria({ s1, s2, s3: 0, Sy });
    const ans = y.sfVM;

    problems.push({
      id: `stress-p4-${seed}`,
      prompt: `בנקודה קריטית בחלק מפלדה משיכה בעלת גבול כניעה S_y = ${Sy} MPa נמצאו מאמצים ראשיים במאמץ מישורי: σ₁ = ${s1} MPa ו-σ₂ = ${s2} MPa (ו-σ₃ = 0). חשב את מקדם הביטחון לכניעה לפי קריטריון פון-מיזס (SF_vM).`,
      formulaHint: 'σ_vM = √(σ₁² − σ₁σ₂ + σ₂²)   |   SF_vM = S_y / σ_vM',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.03,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב מאמץ פון-מיזס השקול σ_vM',
          explanation: 'מציבים את המאמצים הראשיים בנוסחת אנרגיית העיוות (שים לב לסימן השלילי של σ₂!).',
          formula: `σ_vM = √[(${s1})² − (${s1})(${s2}) + (${s2})²] = ${fmt(y.sigmaVM)} MPa`,
        },
        {
          title: 'חישוב מקדם הביטחון SF_vM',
          explanation: 'מחלקים את חוזק הכניעה S_y במאמץ השקול.',
          formula: `SF_vM = ${Sy} / ${fmt(y.sigmaVM)} = ${fmt(ans)}`,
          result: `SF_vM = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 5. Tresca safety factor vs pure shear / biaxial
  {
    const tau = randChoice(rng, [65, 75, 85, 95, 110]);
    const Sy = randChoice(rng, [250, 300, 350, 400]);
    const y = yieldCriteria({ s1: tau, s2: -tau, s3: 0, Sy });
    const ans = y.sfTresca;

    problems.push({
      id: `stress-p5-${seed}`,
      prompt: `אלמנט נמצא במצב של גזירה טהורה τ = ${tau} MPa (ללא מאמצים נורמליים). גבול הכניעה של החומר במתיחה הוא S_y = ${Sy} MPa. חשב את מקדם הביטחון לכניעה לפי קריטריון טרסקה (SF_Tr).`,
      formulaHint: 'Pure shear: σ₁ = +τ, σ₂ = −τ  ⇒  σ_Tr = 2τ  ⇒  SF_Tr = S_y / (2τ)',
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.03,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב המאמץ השקול לפי טרסקה',
          explanation: 'בגזירה טהורה המאמצים הראשיים הם +τ וכן −τ, ולכן הפרשם הוא 2τ.',
          formula: `σ_Tr = σ_I − σ_III = τ − (−τ) = 2·${tau} = ${fmt(y.sigmaTresca)} MPa`,
        },
        {
          title: 'חישוב מקדם הביטחון והשוואה לפון-מיזס',
          explanation: `לצורך השוואה, לפי פון-מיזס מתקבל SF_vM = ${fmt(y.sfVM)} (גבוה ב-15.5% מטרסקה השמרני).`,
          formula: `SF_Tr = ${Sy} / ${fmt(y.sigmaTresca)} = ${fmt(ans)}`,
          result: `SF_Tr = ${fmt(ans)}`,
        },
      ],
    });
  }

  // 6. Torsion: Power + RPM -> Max shear stress in solid shaft [MPa]
  {
    const powerKW = randChoice(rng, [30, 45, 60, 75, 90]);
    const rpm = randChoice(rng, [300, 450, 600, 900, 1200]);
    const Dmm = randChoice(rng, [40, 45, 50, 60]);
    const { torque, omega } = torqueFromPower(powerKW * 1e3, rpm);
    const sol = solveTorsion({
      T: torque,
      L: 1.0,
      G: 77e9,
      section: { type: 'solid-circle', D: Dmm / 1e3 },
    });
    const ans = sol.tauMax / 1e6;

    problems.push({
      id: `stress-p6-${seed}`,
      prompt: `גל עגול מלא בקוטר D = ${Dmm} mm מעביר הספק של P = ${powerKW} kW במהירות סיבוב N = ${rpm} rpm. חשב את מאמץ הגזירה המרבי בגל τ_max (ביחידות MPa).`,
      formulaHint: 'ω = 2πN/60 ,  T = P/ω ,  τ_max = 16·T / (π·D³)',
      type: 'number',
      answer: ans,
      unit: 'MPa',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'המרת הספק ומהירות סיבוב למומנט פיתול T',
          explanation: 'מחשבים מהירות זוויתית ω ברדיאנים לשנייה ומחלקים את ההספק ב-ω.',
          formula: `ω = 2π·${rpm}/60 = ${fmt(omega)} rad/s\nT = (${powerKW}×10³) / ${fmt(omega)} = ${fmt(torque)} N·m`,
        },
        {
          title: 'חישוב מאמץ הגזירה המרבי בחתך מלא',
          explanation: `מומנט האינרציה הפולארי J = π·D⁴/32 = ${fmt(sol.J * 1e8)} cm⁴.`,
          formula: `τ_max = 16·T / (π·D³) = 16·${fmt(torque)} / (π·${fmt(Dmm / 1e3)}³) = ${fmt(ans)} MPa`,
          result: `τ_max = ${fmt(ans)} MPa`,
        },
      ],
    });
  }

  // 7. Torsion: Angle of twist [deg] in hollow shaft
  {
    const T = randChoice(rng, [1200, 1600, 2000, 2500, 3000]);
    const L = randChoice(rng, [1.5, 2.0, 2.5, 3.0]);
    const Dmm = randChoice(rng, [50, 60, 70]);
    const dmm = Dmm - randChoice(rng, [12, 16, 20]);
    const GGPa = randChoice(rng, [77, 80, 26]);
    const sol = solveTorsion({
      T,
      L,
      G: GGPa * 1e9,
      section: { type: 'hollow-circle', D: Dmm / 1e3, d: dmm / 1e3 },
    });
    const ans = sol.phiDeg;

    problems.push({
      id: `stress-p7-${seed}`,
      prompt: `צינור פיתול עגול חלול באורך L = ${L} m, קוטר חיצוני D = ${Dmm} mm וקוטר פנימי d = ${dmm} mm (מודול גזירה G = ${GGPa} GPa) עמוס במומנט פיתול T = ${T} N·m. חשב את זווית הפיתול הכוללת φ (במעלות).`,
      formulaHint: 'J = π·(D⁴ − d⁴)/32   |   φ [rad] = T·L / (G·J)   |   φ [°] = φ [rad] × 180/π',
      type: 'number',
      answer: ans,
      unit: '°',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב מומנט האינרציה הפולארי J של החתך החלול',
          explanation: 'ממירים קטרים למטרים ומחשבים את J.',
          formula: `J = π·(${fmt(Dmm / 1e3)}⁴ − ${fmt(dmm / 1e3)}⁴)/32 = ${fmt(sol.J)} m⁴ (${fmt(sol.J * 1e8)} cm⁴)`,
        },
        {
          title: 'חישוב זווית הפיתול והמרה למעלות',
          explanation: 'מחשבים φ ברדיאנים ומכפילים ב-180/π.',
          formula: `φ = (${T} × ${L}) / (${GGPa}×10⁹ × ${fmt(sol.J)}) = ${fmt(sol.phiRad)} rad = ${fmt(ans)}°`,
          result: `φ = ${fmt(ans)}°`,
        },
      ],
    });
  }

  // 8. Combined loading: von Mises stress at top fiber under bending M + torsion T
  {
    const Dmm = randChoice(rng, [40, 50, 60]);
    const M = randChoice(rng, [800, 1000, 1200, 1500]);
    const T = randChoice(rng, [1000, 1400, 1800, 2200]);
    const sol = solveCombinedLoading({ N: 0, M, T, V: 0, D: Dmm / 1e3, d: 0, Sy: 250e6 });
    const ptA = sol.points[0];
    const ans = ptA.sigmaVM / 1e6;

    problems.push({
      id: `stress-p8-${seed}`,
      prompt: `גל עגול מלא בקוטר D = ${Dmm} mm עמוס בו-זמנית במומנט כפיפה M = ${M} N·m ובמומנט פיתול T = ${T} N·m (ללא כוח צירי או גזירה רוחבית). חשב את מאמץ פון-מיזס השקול σ_vM בסיב הקיצוני (ביחידות MPa).`,
      formulaHint: 'σ = 32M/(πD³) ,  τ = 16T/(πD³) ,  σ_vM = √(σ² + 3τ²)',
      type: 'number',
      answer: ans,
      unit: 'MPa',
      absTol: 0.25,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב מאמץ הכפיפה σ ומאמץ הפיתול τ בהיקף',
          explanation: 'בסיב הקיצוני שני המאמצים מגיעים יחד למקסימום.',
          formula: `σ_b = 32·${M}/(π·${fmt(Dmm / 1e3)}³) = ${fmt(sol.components.sigmaBendMax / 1e6)} MPa\nτ_t = 16·${T}/(π·${fmt(Dmm / 1e3)}³) = ${fmt(sol.components.tauTorsion / 1e6)} MPa`,
        },
        {
          title: 'שילוב בקריטריון פון-מיזס',
          explanation: 'עבור מצב (σ_x = σ_b, σ_y = 0, τ_xy = τ_t) נוסחת פון-מיזס היא √(σ² + 3τ²).',
          formula: `σ_vM = √[(${fmt(sol.components.sigmaBendMax / 1e6)})² + 3·(${fmt(sol.components.tauTorsion / 1e6)})²] = ${fmt(ans)} MPa`,
          result: `σ_vM = ${fmt(ans)} MPa`,
        },
      ],
    });
  }

  // 9. Column Buckling: Euler critical load P_cr [kN] (varied end condition & weak-axis rect/circle)
  {
    const ec = randChoice(rng, BUCKLING_END_CONDITIONS);
    const L = randChoice(rng, [2.0, 2.5, 3.0, 3.5, 4.0]);
    const EGPa = randChoice(rng, [200, 70]);
    // Rectangular cross-section where b < h to test weak-axis I_min = h*b^3/12!
    const bmm = randChoice(rng, [30, 35, 40, 45]);
    const hmm = bmm + randChoice(rng, [20, 30, 40]);
    const sol = solveColumnBuckling({
      L,
      E: EGPa * 1e9,
      Sy: 400e6,
      endCondition: ec.id,
      section: { type: 'rect', b: bmm / 1e3, h: hmm / 1e3 },
    });
    const ans = sol.PcrEuler / 1e3;

    problems.push({
      id: `stress-p9-${seed}`,
      prompt: `עמוד באורך L = ${L} m עם תנאי שפה ${ec.shortName} (K = ${ec.K}) ומודול אלסטיות E = ${EGPa} GPa הוא בעל חתך מלבני ${bmm} mm × ${hmm} mm. חשב את עומס הקריסה הקריטי של אוילר P_cr (ביחידות kN). שים לב לציר הקריסה החלש!`,
      formulaHint: 'I_min = h·b³ / 12  (b < h)   |   P_cr = π²·E·I_min / (K·L)²',
      type: 'number',
      answer: ans,
      unit: 'kN',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'מציאת מומנט האינרציה המינימלי I_min (ציר חלש)',
          explanation: `העמוד קורס סביב הציר המקביל לצלע הארוכה (${hmm} mm), שבו העובי בחזקה שלישית הוא הקטן ביותר (${bmm} mm).`,
          formula: `I_min = (${fmt(hmm / 1e3)})·(${fmt(bmm / 1e3)})³ / 12 = ${fmt(sol.props.Imin)} m⁴ (${fmt(sol.props.Imin * 1e8)} cm⁴)`,
        },
        {
          title: 'הצבה בנוסחת אוילר עם האורך האפקטיבי L_e = K·L',
          explanation: `האורך האפקטיבי הוא L_e = ${ec.K} × ${L} = ${fmt(sol.Le)} m.`,
          formula: `P_cr = π²·(${EGPa}×10⁹)·(${fmt(sol.props.Imin)}) / (${fmt(sol.Le)})² = ${fmt(ans)} kN`,
          result: `P_cr = ${fmt(ans)} kN`,
        },
      ],
    });
  }

  // 10. Conceptual diagnostic multiple-choice question (3 variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const choices = shuffle(rng, [
        { value: 'tresca_conservative', label: 'טרסקה שמרני יותר; בגזירה טהורה הוא מנבא כניעה ב-0.50·S_y לעומת 0.577·S_y אצל פון-מיזס' },
        { value: 'vm_conservative', label: 'פון-מיזס תמיד שמרני יותר מטרסקה ב-15.5%' },
        { value: 'identical', label: 'שני הקריטריונים נותנים תמיד בדיוק אותו מקדם ביטחון בכל מצב מאמץ' },
        { value: 'hydrostatic', label: 'שני הקריטריונים מנבאים כניעה מיידית תחת לחץ הידרוסטטי טהור σ₁ = σ₂ = σ₃ = S_y' },
      ]);
      problems.push({
        id: `stress-p10-${seed}`,
        prompt: 'מהו הקשר הנכון בין קריטריון הכניעה של טרסקה (Tresca) לבין קריטריון פון-מיזס (von Mises) בחומרים משיכים?',
        formulaHint: 'Pure shear:  σ_vM = √3·τ   vs   σ_Tr = 2·τ',
        type: 'choice',
        answer: 'tresca_conservative',
        choices,
        steps: [
          {
            title: 'השוואת מעטפת המשושה לאליפסה',
            explanation: 'משושה טרסקה חסום בתוך אליפסת פון-מיזס ולכן טרסקה תמיד שמרני יותר או שווה לפון-מיזס. ההפרש המרבי (15.5%) מתקבל בגזירה טהורה (τ_y = S_y/2 מול S_y/√3).',
            formula: 'τ_y,Tresca = 0.500·S_y  <  τ_y,vM = S_y/√3 ≈ 0.577·S_y',
            result: 'טרסקה שמרני יותר (עד 15.5% בגזירה טהורה)',
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'quadruples', label: 'עומס הקריסה הקריטי P_cr גדל פי 4' },
        { value: 'doubles', label: 'עומס הקריסה הקריטי P_cr גדל פי 2' },
        { value: 'halves', label: 'עומס הקריסה הקריטי P_cr קטן בחצי' },
        { value: 'unchanged', label: 'עומס הקריסה תלוי רק בחתך ובחומר ואינו משתנה' },
      ]);
      problems.push({
        id: `stress-p10-${seed}`,
        prompt: 'עמוד תמיר בתחום אוילר משנה את תנאי השפה שלו מפרק–פרק (K = 1) לריתום–ריתום (K = 0.5), ללא שינוי באורך L, בחתך או בחומר. כיצד משתנה עומס הקריסה הקריטי P_cr?',
        formulaHint: 'P_cr = π²·E·I_min / (K·L)²',
        type: 'choice',
        answer: 'quadruples',
        choices,
        steps: [
          {
            title: 'תלות ריבועית הפוכה ב-K',
            explanation: 'מכיוון ש-K מופיע במכנה בריבוע, הקטנת K בחצי (מ-1 ל-0.5) מקטינה את המכנה פי 4 ולכן מגדילה את P_cr פי 4.',
            formula: 'P_cr(K=0.5) / P_cr(K=1) = 1 / 0.5² = 4',
            result: 'גדל פי 4',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'out_of_plane', label: 'τ_max,abs = σ₁/2, והוא פועל במישור נטוי ב-45° מחוץ למישור xy (גדול מ-R)' },
        { value: 'in_plane', label: 'τ_max,abs = R = (σ₁ − σ₂)/2 תמיד, כי σ₃ = 0 אינו משפיע על גזירה' },
        { value: 'zero_shear', label: 'אין מאמץ גזירה בכלל כי שני המאמצים הראשיים חיוביים' },
        { value: 'sum', label: 'τ_max,abs = (σ₁ + σ₂)/2' },
      ]);
      problems.push({
        id: `stress-p10-${seed}`,
        prompt: 'במצב מאמץ מישורי (σ₃ = 0) נמצאו מאמצים ראשיים שניהם במתיחה: σ₁ = 160 MPa ו-σ₂ = 100 MPa. מהו מאמץ הגזירה המרבי המוחלט בחומר?',
        formulaHint: '3D Mohr: τ_max,abs = (σ_I − σ_III)/2',
        type: 'choice',
        answer: 'out_of_plane',
        choices,
        steps: [
          {
            title: 'מעגל מור תלת-ממדי עם σ₃ = 0',
            explanation: 'בתלת-ממד שלושת המאמצים הראשיים הם (160, 100, 0). רדיוס המעגל במישור הוא רק (160−100)/2 = 30 MPa, אך המעגל הגדול ביותר מחבר 160 ל-0 ורדיוסו 80 MPa = σ₁/2.',
            formula: 'τ_max,in = 30 MPa  <  τ_max,abs = (160 − 0)/2 = 80 MPa',
            result: 'τ_max,abs = σ₁/2 (מחוץ למישור)',
          },
        ],
      });
    }
  }

  return problems;
}
