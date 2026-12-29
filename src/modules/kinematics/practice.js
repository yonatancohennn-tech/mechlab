/**
 * Deterministic generated practice problem bank (10 problems) for Module 3 (Kinematics & Dynamics).
 * Covers:
 * 1. Normal-tangential total acceleration magnitude |a| = sqrt(at^2 + (v^2/rho)^2)
 * 2. Normal-tangential parabolic track curvature rho(x) and centripetal force Fn
 * 3. Polar coordinates: transverse acceleration a_theta = r*thetaDDot + 2*rDot*thetaDot (Coriolis)
 * 4. Polar coordinates: radial force Fr = m*(rDDot - r*thetaDot^2)
 * 5. Projectile motion (level vacuum): range R = v0^2*sin(2*theta)/g
 * 6. Projectile motion (elevated cliff launch y0 > 0): flight time T & range
 * 7. Slider-crank: exact piston position xp(theta) or velocity |vp| at quadrature / general angle
 * 8. Slider-crank: TDC maximum piston acceleration |a_TDC| = r*w^2*(1 + r/l) & inertia force
 * 9. 4-bar linkage: Grashof minimum transmission angle mu_min at theta2 = 0
 * 10. Conceptual diagnostic multiple-choice question (3 randomized variants)
 *
 * Every numeric answer is computed directly by `src/core/kinematics.js`.
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import { formatNum } from '../../core/math.js';
import {
  analyzeNT,
  evaluateCurveNT,
  analyzePolar,
  solveProjectileVacuum,
  solveSliderCrank,
  classifyFourBar,
} from '../../core/kinematics.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

/**
 * Generate 10 randomized (seeded) Hebrew kinematics & dynamics practice problems.
 */
export function generateKinematicsProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. n-t: Total acceleration magnitude |a| on a curved track
  {
    const v = randChoice(rng, [12, 15, 18, 20, 24, 25]);
    const vDot = randChoice(rng, [2, 2.5, 3, 4, -3]);
    const rho = randChoice(rng, [40, 50, 60, 80, 100]);
    const res = analyzeNT({ v, vDot, rho, mass: 1200 });
    const ans = res.aMag;

    problems.push({
      id: `kin-p1-${seed}`,
      prompt: `רכב נע בעיקול שרדיוס העקמומיות שלו ρ = ${rho} m במהירות רגעית v = ${v} m/s, תוך שינוי גודל המהירות בקצב v̇ = ${vDot} m/s². חשב את גודל התאוצה השקולה |a| (ביחידות m/s²).`,
      formulaHint: 'a_t = v̇  ,  a_n = v²/ρ  ,  |a| = √(a_t² + a_n²)',
      type: 'number',
      answer: ans,
      unit: 'm/s²',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב התאוצה המשיקית והנורמלית',
          explanation: 'התאוצה הנורמלית תלויה בריבוע המהירות וברדיוס העקמומיות.',
          formula: `a_t = ${vDot} m/s²\na_n = v²/ρ = ${v}² / ${rho} = ${fmt(res.an)} m/s²`,
        },
        {
          title: 'חישוב גודל התאוצה השקולה |a|',
          explanation: 'מסכמים את שני הרכיבים האורתוגונליים לפי פיתגורס.',
          formula: `|a| = √[(${vDot})² + (${fmt(res.an)})²] = ${fmt(ans)} m/s²`,
          result: `|a| = ${fmt(ans)} m/s²`,
        },
      ],
    });
  }

  // 2. n-t: Curvature rho(x) and normal force on a parabolic track y = k*x^2
  {
    const k = randChoice(rng, [0.05, 0.1, 0.125, 0.2]);
    const xPos = randChoice(rng, [2, 3, 4, 5]);
    const vx = randChoice(rng, [4, 5, 6, 8]);
    const mass = randChoice(rng, [4, 5, 8, 10]);
    // Evaluate at t=0 with x0=xPos, vx0=vx, ax0=0
    const res = evaluateCurveNT({ curveType: 'parabola', k, x0: xPos, vx0: vx, ax0: 0, t: 0, mass });
    const ans = res.Fn;
    const yp = 2 * k * xPos;
    const ypp = 2 * k;

    problems.push({
      id: `kin-p2-${seed}`,
      prompt: `גוף שמסתו m = ${mass} kg נע לאורך מסילה פרבולית y = ${k}·x² (במטרים) עם מהירות אופקית קבועה v_x = ${vx} m/s. בנקודה x = ${xPos} m, חשב את הכוח הנורמלי (הצנטריפטלי) השקול ΣF_n = m·v²/ρ (ביחידות N).`,
      formulaHint: 'ρ = [1 + (y′)²]^(3/2) / |y″|  ,  v = v_x·√(1 + (y′)²)  ,  F_n = m·v²/ρ',
      type: 'number',
      answer: ans,
      unit: 'N',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב נגזרות המסלול ורדיוס העקמומיות ρ',
          explanation: 'גוזרים y(x) = k·x² פעמיים ומציבים בנקודה x.',
          formula: `y′ = 2kx = ${fmt(yp)}  ,  y″ = 2k = ${fmt(ypp)}\nρ = (1 + ${fmt(yp)}²)^(3/2) / ${fmt(ypp)} = ${fmt(res.rho)} m`,
        },
        {
          title: 'חישוב גודל המהירות v והכוח הצנטריפטלי F_n',
          explanation: 'מהירות החלקיק משיקה למסלול ולכן v_y = y′·v_x.',
          formula: `v = √(${vx}² + (${fmt(res.vel.y)})²) = ${fmt(res.v)} m/s\nF_n = m·v²/ρ = ${mass}·(${fmt(res.v)})² / ${fmt(res.rho)} = ${fmt(ans)} N`,
          result: `F_n = ${fmt(ans)} N`,
        },
      ],
    });
  }

  // 3. Polar: Transverse acceleration a_theta (highlighting Coriolis 2*rDot*thetaDot)
  {
    const r = randChoice(rng, [0.5, 0.8, 1.0, 1.2, 1.5]);
    const rDot = randChoice(rng, [0.4, 0.6, 0.8, 1.2, -0.5]);
    const thetaDot = randChoice(rng, [2, 3, 4, 5]);
    const thetaDDot = randChoice(rng, [0, 1, 1.5, 2, -1]);
    const res = analyzePolar({ r, rDot, rDDot: 0, thetaDeg: 30, thetaDot, thetaDDot, mass: 2 });
    const ans = res.aTheta;

    problems.push({
      id: `kin-p3-${seed}`,
      prompt: `טבעת מחליקה לאורך זרוע מסתובבת. ברגע מסוים נתון: r = ${r} m, ṙ = ${rDot} m/s, θ̇ = ${thetaDot} rad/s ו-θ̈ = ${thetaDDot} rad/s². חשב את רכיב התאוצה הרוחבית a_θ (כולל תאוצת קוריוליס, ביחידות m/s²).`,
      formulaHint: 'a_θ = r·θ̈ + 2·ṙ·θ̇',
      type: 'number',
      answer: ans,
      unit: 'm/s²',
      absTol: 0.05,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב הרכיב המשיקי r·θ̈ ואיבר קוריוליס 2·ṙ·θ̇',
          explanation: 'מחשבים בנפרד כל אחד משני האיברים של a_θ ושומרים על הסימנים.',
          formula: `r·θ̈ = (${r})·(${thetaDDot}) = ${fmt(res.aAngular)} m/s²\na_cor = 2·ṙ·θ̇ = 2·(${rDot})·(${thetaDot}) = ${fmt(res.aCoriolis)} m/s²`,
        },
        {
          title: 'סיכום לקבלת התאוצה הרוחבית a_θ',
          explanation: 'מחברים את שני האיברים.',
          formula: `a_θ = ${fmt(res.aAngular)} + (${fmt(res.aCoriolis)}) = ${fmt(ans)} m/s²`,
          result: `a_θ = ${fmt(ans)} m/s²`,
        },
      ],
    });
  }

  // 4. Polar: Radial net force Fr = m * (rDDot - r * thetaDot^2)
  {
    const mass = randChoice(rng, [1.5, 2, 2.5, 3, 4]);
    const r = randChoice(rng, [0.4, 0.5, 0.6, 0.8, 1.0]);
    const rDDot = randChoice(rng, [1.0, 2.0, -1.5, 0, 3.0]);
    const thetaDot = randChoice(rng, [3, 4, 5, 6]);
    const res = analyzePolar({ r, rDot: 0.5, rDDot, thetaDeg: 45, thetaDot, thetaDDot: 0, mass });
    const ans = res.Fr;

    problems.push({
      id: `kin-p4-${seed}`,
      prompt: `גוף שמסתו m = ${mass} kg נע במסלול פולארי כך שברגע מסוים r = ${r} m, r̈ = ${rDDot} m/s² ו-θ̇ = ${thetaDot} rad/s. חשב את הכוח הרדיאלי השקול ΣF_r (עם סימן, ביחידות N).`,
      formulaHint: 'a_r = r̈ − r·θ̇²   |   ΣF_r = m·a_r',
      type: 'number',
      answer: ans,
      unit: 'N',
      absTol: 0.1,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב התאוצה הרדיאלית a_r',
          explanation: 'מחסרים מהתאוצה הרדיאלית הישירה את התאוצה הצנטריפטלית r·θ̇².',
          formula: `a_r = ${rDDot} − (${r})·(${thetaDot})² = ${fmt(res.ar)} m/s²`,
        },
        {
          title: 'הפעלת החוק השני של ניוטון בציר הרדיאלי',
          explanation: 'מכפילים במסת הגוף m (ערך שלילי מעיד על כוח הפונה פנימה לכיוון הראשית).',
          formula: `ΣF_r = ${mass} · (${fmt(res.ar)}) = ${fmt(ans)} N`,
          result: `ΣF_r = ${fmt(ans)} N`,
        },
      ],
    });
  }

  // 5. Projectile (vacuum level ground): Range R
  {
    const v0 = randChoice(rng, [20, 25, 30, 35, 40, 45]);
    const angleDeg = randChoice(rng, [25, 30, 35, 40, 50, 55, 60]);
    const g = 9.81;
    const res = solveProjectileVacuum({ v0, angleDeg, y0: 0, g });
    const ans = res.range;

    problems.push({
      id: `kin-p5-${seed}`,
      prompt: `קליע משוגר מקרקע אופקית במהירות התחלתית v₀ = ${v0} m/s בזווית θ = ${angleDeg}° מעל האופק (ללא התנגדות אוויר, g = 9.81 m/s²). חשב את הטווח האופקי R (ביחידות m).`,
      formulaHint: 'R = v₀² · sin(2θ) / g',
      type: 'number',
      answer: ans,
      unit: 'm',
      absTol: 0.2,
      relTol: 0.02,
      steps: [
        {
          title: 'חישוב זמן המעוף T',
          explanation: 'בקרקע מישורית (y₀ = 0) זמן המעוף שווה לפעמיים זמן העלייה לשיא.',
          formula: `T = 2·${v0}·sin(${angleDeg}°) / ${g} = ${fmt(res.flightTime)} s`,
        },
        {
          title: 'חישוב הטווח האופקי R',
          explanation: 'מכפילים את המהירות האופקית הקבועה v_x0 בזמן המעוף T (או משתמשים ב-v₀²sin(2θ)/g).',
          formula: `R = ${v0}² · sin(${2 * angleDeg}°) / ${g} = ${fmt(ans)} m`,
          result: `R = ${fmt(ans)} m`,
        },
      ],
    });
  }

  // 6. Projectile (elevated cliff launch y0 > 0): Flight time T
  {
    const v0 = randChoice(rng, [18, 20, 24, 28, 30]);
    const angleDeg = randChoice(rng, [20, 30, 35, 40, 45]);
    const y0 = randChoice(rng, [15, 20, 25, 30, 40]);
    const g = 9.81;
    const res = solveProjectileVacuum({ v0, angleDeg, y0, g });
    const ans = res.flightTime;

    problems.push({
      id: `kin-p6-${seed}`,
      prompt: `גוף נזרק מראש צוק בגובה y₀ = ${y0} m במהירות v₀ = ${v0} m/s בזווית θ = ${angleDeg}° מעל האופק (ואקום, g = 9.81 m/s²). חשב את זמן המעוף T עד לפגיעה בקרקע y = 0 (ביחידות s).`,
      formulaHint: 'y(T) = y₀ + v₀sinθ·T − ½gT² = 0  ⇒  T = [v_y0 + √(v_y0² + 2g·y₀)] / g',
      type: 'number',
      answer: ans,
      unit: 's',
      absTol: 0.04,
      relTol: 0.02,
      steps: [
        {
          title: 'פירוק רכיב המהירות האנכית ההתחלתית',
          explanation: 'מחשבים v_y0 = v₀·sin(θ).',
          formula: `v_y0 = ${v0}·sin(${angleDeg}°) = ${fmt(res.vy0)} m/s`,
        },
        {
          title: 'פתרון המשוואה הריבועית עבור T > 0',
          explanation: `טווח הפגיעה המתאים יהיה R = ${fmt(res.range)} m ומהירות הפגיעה v_f = ${fmt(res.impactSpeed)} m/s.`,
          formula: `T = [${fmt(res.vy0)} + √(${fmt(res.vy0)}² + 2·${g}·${y0})] / ${g} = ${fmt(ans)} s`,
          result: `T = ${fmt(ans)} s`,
        },
      ],
    });
  }

  // 7. Slider-crank: Exact piston position xp(theta) or speed |vp|
  {
    const r = randChoice(rng, [0.1, 0.15, 0.2, 0.25]);
    const l = randChoice(rng, [0.4, 0.5, 0.6, 0.75]);
    const thetaDeg = randChoice(rng, [30, 45, 60, 90, 120]);
    const omega = randChoice(rng, [10, 12, 15, 20]);
    const res = solveSliderCrank({ r, l, e: 0, thetaDeg, omega, alpha: 0 });
    const ans = Math.abs(res.vp);

    problems.push({
      id: `kin-p7-${seed}`,
      prompt: `במנגנון ארכובה–בוכנה ישר (e = 0) נתונים אורך הארכובה r = ${r} m ואורך הטלטל l = ${l} m. הארכובה מסתובבת במהירות זוויתית קבועה ω = ${omega} rad/s. בזווית θ = ${thetaDeg}°, חשב את גודל מהירות הבוכנה |ẋ_p| (ביחידות m/s).`,
      formulaHint: 'sin(β) = (r/l)·sinθ  ,  ẋ_p = −r·ω·sin(θ + β) / cos(β)',
      type: 'number',
      answer: ans,
      unit: 'm/s',
      absTol: 0.04,
      relTol: 0.02,
      steps: [
        {
          title: 'מציאת זווית הטלטל β',
          explanation: 'מסגירת הלולאה האנכית l·sin(β) = r·sin(θ) מקבלים את β.',
          formula: `sin(β) = (${r}/${l})·sin(${thetaDeg}°) = ${fmt(Math.sin(res.betaRad))}  ⇒  β = ${fmt(res.betaDeg)}°`,
        },
        {
          title: 'חישוב מהירות הבוכנה ẋ_p',
          explanation: 'מציבים בנוסחת המהירות המדויקת של הבוכנה.',
          formula: `ẋ_p = −${r}·${omega}·sin(${thetaDeg}° + ${fmt(res.betaDeg)}°) / cos(${fmt(res.betaDeg)}°) = ${fmt(res.vp)} m/s\n|ẋ_p| = ${fmt(ans)} m/s`,
          result: `|ẋ_p| = ${fmt(ans)} m/s`,
        },
      ],
    });
  }

  // 8. Slider-crank: Maximum piston acceleration at TDC (theta = 0) & inertia force
  {
    const rmm = randChoice(rng, [40, 45, 50, 60]);
    const lmm = randChoice(rng, [160, 180, 200, 240]);
    const r = rmm / 1000;
    const l = lmm / 1000;
    const omega = randChoice(rng, [100, 150, 200, 250]);
    const res = solveSliderCrank({ r, l, e: 0, thetaDeg: 0, omega, alpha: 0 });
    const ans = Math.abs(res.ap);

    problems.push({
      id: `kin-p8-${seed}`,
      prompt: `מנגנון ארכובה–בוכנה ישר בעל רדיוס ארכובה r = ${rmm} mm וטלטל l = ${lmm} mm שארכובתו מסתובבת במהירות זוויתית קבועה ω = ${omega} rad/s. חשב את גודל תאוצת הבוכנה המרבית בנקודה המתה העליונה (TDC, θ = 0°) ביחידות m/s².`,
      formulaHint: '|ẍ_TDC| = r·ω²·(1 + r/l)',
      type: 'number',
      answer: ans,
      unit: 'm/s²',
      absTol: 1.0,
      relTol: 0.02,
      steps: [
        {
          title: 'המרה למטרים וחישוב יחס הארכובה לטלטל λ = r/l',
          explanation: 'בנקודה המתה העליונה (θ = 0°), ההרמוניה הראשונה והשנייה מצטברות באותו כיוון.',
          formula: `r = ${fmt(r)} m ,  l = ${fmt(l)} m  ⇒  λ = r/l = ${fmt(res.ratioLambda)}`,
        },
        {
          title: 'חישוב התאוצה ב-TDC',
          explanation: 'מציבים בנוסחה המדויקת ẍ_TDC = −rω²(1 + λ).',
          formula: `|ẍ_TDC| = (${fmt(r)})·(${omega})²·(1 + ${fmt(res.ratioLambda)}) = ${fmt(ans)} m/s²`,
          result: `|ẍ_TDC| = ${fmt(ans)} m/s²`,
        },
      ],
    });
  }

  // 9. 4-bar linkage: Grashof minimum transmission angle mu_min at theta2 = 0
  {
    // Construct guaranteed Crank-Rocker: L2 shortest, L1+L2 < L3+L4 and L2+Lmax < sum of other two
    const L2 = randChoice(rng, [3, 4, 5]);
    const L1 = L2 + randChoice(rng, [5, 6, 7]);
    const L3 = L1 - 1;
    const L4 = L2 + randChoice(rng, [3, 4]);
    const gr = classifyFourBar(L1, L2, L3, L4);
    const ans = gr.muMinDeg;
    const dMin = Math.abs(L1 - L2);

    problems.push({
      id: `kin-p9-${seed}`,
      prompt: `מנגנון ארבעה מוטות מסוג ארכובה–נדנדה בעל אורכים: בסיס L₁ = ${L1}, ארכובה L₂ = ${L2}, טלטל L₃ = ${L3} ונדנדה L₄ = ${L4}. חשב את זווית התמסורת המינימלית μ_min (במעלות, המתקבלת ב-θ₂ = 0°).`,
      formulaHint: 'θ₂ = 0°: d_min = |L₁ − L₂|   |   cos(μ_min) = (L₃² + L₄² − d_min²) / (2·L₃·L₄)',
      type: 'number',
      answer: ans,
      unit: '°',
      absTol: 0.15,
      relTol: 0.02,
      steps: [
        {
          title: 'אימות גראשהוף ומציאת האלכסון הקצר ביותר d_min',
          explanation: `סיווג המנגנון: ${gr.nameHe} (s + l = ${gr.grashofSumSL} < p + q = ${gr.grashofSumPQ}). המרחק המינימלי בין A ל-O₄ מתקבל ב-θ₂ = 0°.`,
          formula: `d_min = L₁ − L₂ = ${L1} − ${L2} = ${dMin}`,
        },
        {
          title: 'הפעלת משפט הקוסינוסים למציאת μ_min',
          explanation: 'מחשבים את הזווית בין הטלטל L₃ לנדנדה L₄ מול הצלע d_min.',
          formula: `cos(μ_min) = (${L3}² + ${L4}² − ${dMin}²) / (2·${L3}·${L4}) = ${fmt((L3 * L3 + L4 * L4 - dMin * dMin) / (2 * L3 * L4))}\nμ_min = ${fmt(ans)}°   (μ_max = ${fmt(gr.muMaxDeg)}°)`,
          result: `μ_min = ${fmt(ans)}°`,
        },
      ],
    });
  }

  // 10. Conceptual diagnostic multiple-choice question (3 randomized variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const choices = shuffle(rng, [
        { value: 'coriolis_zero_when_fixed_r', label: 'בכיוון e_θ וגודלו 2·ṙ·θ̇; הוא מתאפס אם הטבעת אינה זזה רדיאלית (ṙ = 0) או שהזרוע אינה מסתובבת (θ̇ = 0)' },
        { value: 'coriolis_radial', label: 'בכיוון הרדיאלי e_r וגודלו −r·θ̇²' },
        { value: 'coriolis_alpha', label: 'תלוי אך ורק בתאוצה הזוויתית θ̈ ואינו קיים במהירות זוויתית קבועה' },
        { value: 'coriolis_half', label: 'בכיוון e_θ וגודלו ṙ·θ̇ (ללא פקטור 2)' },
      ]);
      problems.push({
        id: `kin-p10-${seed}`,
        prompt: 'מה מאפיין את רכיב תאוצת קוריוליס במערכת קואורדינטות פולארית (r, θ)?',
        formulaHint: 'a = (r̈ − rθ̇²)·e_r + (rθ̈ + 2ṙθ̇)·e_θ',
        type: 'choice',
        answer: 'coriolis_zero_when_fixed_r',
        choices,
        steps: [
          {
            title: 'ניתוח איבר קוריוליס 2·ṙ·θ̇·e_θ',
            explanation: 'תאוצת קוריוליס פועלת בכיוון הרוחבי e_θ, קיימת גם כאשר θ̇ קבועה (θ̈ = 0), ונובעת משילוב בו-זמני של תנועה רדיאלית ṙ וסיבוב המערכת θ̇.',
            formula: 'a_cor = 2·ṙ·θ̇ · e_θ',
            result: '2·ṙ·θ̇ בכיוון e_θ',
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'double_crank', label: 'ארכובה כפולה (Double-Crank / Drag-Link): גם מוט הכניסה וגם מוט המוצא מסתובבים 360°' },
        { value: 'crank_rocker', label: 'ארכובה–נדנדה: רק מוט הכניסה מסתובב 360°' },
        { value: 'triple_rocker', label: 'לא-גראשהוף: אף מוט אינו משלים סיבוב מלא' },
        { value: 'double_rocker', label: 'נדנדה כפולה: רק הטלטל משלים סיבוב מלא' },
      ]);
      problems.push({
        id: `kin-p10-${seed}`,
        prompt: 'במנגנון ארבעה מוטות המקיים את תנאי גראשהוף s + l < p + q, מוט הבסיס הקבוע (L₁) הוא המוט הקצר ביותר. איזה סוג מנגנון מתקבל?',
        formulaHint: 's + l < p + q   |   L₁ = s',
        type: 'choice',
        answer: 'double_crank',
        choices,
        steps: [
          {
            title: 'היפוך קינמטי (Kinematic Inversion) של תנאי גראשהוף',
            explanation: 'כאשר המוט הקצר ביותר s הוא הבסיס הקבוע L₁, שני המוטות הסמוכים אליו (הכניסה L₂ והמוצא L₄) יכולים להשלים סיבוב מלא של 360°.',
            formula: 's = L₁  ⇒  Double-Crank (Drag-Link)',
            result: 'ארכובה כפולה (Double-Crank)',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'tdc_larger', label: 'ב-TDC (θ = 0°), מכיוון ש-|ẍ_TDC| = rω²(1 + r/l) > |ẍ_BDC| = rω²(1 − r/l)' },
        { value: 'bdc_larger', label: 'ב-BDC (θ = 180°), כי הטלטל קרוב יותר לציר הארכובה' },
        { value: 'equal', label: 'הן שוות בדיוק בגודלן rω² כמו בתנועה הרמונית פשוטה' },
        { value: 'ninety', label: 'בזווית θ = 90°, שבה מהירות הבוכנה מקסימלית' },
      ]);
      problems.push({
        id: `kin-p10-${seed}`,
        prompt: 'במנגנון ארכובה–בוכנה ישר (e = 0) המסתובב במהירות זוויתית קבועה ω, היכן גדולה יותר תאוצת הבוכנה בערכה המוחלט?',
        formulaHint: 'ẍ_TDC = −rω²(1 + λ)   |   ẍ_BDC = +rω²(1 − λ)   (λ = r/l)',
        type: 'choice',
        answer: 'tdc_larger',
        choices,
        steps: [
          {
            title: 'השפעת ההרמוניה השנייה (אורך הטלטל הסופי)',
            explanation: 'ב-TDC התאוצה הצנטריפטלית של הארכובה ושל הטלטל פועלות באותו כיוון (פקטור 1 + r/l), ואילו ב-BDC הן מנוגדות (פקטור 1 − r/l).',
            formula: '|ẍ_TDC| / |ẍ_BDC| = (1 + r/l) / (1 − r/l) > 1',
            result: 'גדולה יותר ב-TDC',
          },
        ],
      });
    }
  }

  return problems;
}
