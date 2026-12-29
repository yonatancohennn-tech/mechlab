/**
 * Hebrew Theory & Methodology tab for Module 8 (Exam Mode & Formula Sheet).
 * Covers:
 * 1. Stratified Exam Sampling & Combined Absolute/Relative Numeric Tolerance Derivation
 * 2. Learning Analytics: Descriptive Statistics, OLS Trend Regression & Readiness Index
 * 3. Mechanical Engineering Exam Strategy & Dimensional / SI Sanity-Check Protocol
 * 4. Offline Persistence (`localStorage`), JSON Backups & Printable A4 Formula Sheets
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

function buildToleranceBandSvg() {
  const w = 560;
  const hgt = 132;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים תחום הסבילות המשולב לבדיקת תשובות מספריות' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Number line
  svg.appendChild(svgEl('line', { x1: 36, y1: 68, x2: 524, y2: 68, stroke: 'var(--plot-axis)', 'stroke-width': 2 }));
  // Accepted interval highlight
  svg.appendChild(svgEl('rect', { x: 170, y: 54, width: 220, height: 28, rx: 4, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 1.8 }));
  // Exact value tick
  svg.appendChild(svgEl('line', { x1: 280, y1: 42, x2: 280, y2: 92, stroke: 'var(--accent)', 'stroke-width': 2.5 }));
  svg.appendChild(svgEl('circle', { cx: 280, cy: 68, r: 4.5, fill: 'var(--accent)' }));

  svg.appendChild(svgEl('text', { x: 280, y: 30, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['x* (Exact Analytic Answer)']));
  svg.appendChild(svgEl('text', { x: 170, y: 105, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['x_min']));
  svg.appendChild(svgEl('text', { x: 390, y: 105, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['x_max']));
  svg.appendChild(svgEl('text', { x: 280, y: 120, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Accepted iff  |x − x*| ≤ ε_abs + ε_rel · max(|x|, |x*|)']));

  // Error regions
  svg.appendChild(svgEl('text', { x: 96, y: 58, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }, ['נדחה (שגיאה גדולה)']));
  svg.appendChild(svgEl('text', { x: 462, y: 58, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }, ['נדחה (שגיאה גדולה)']));
  svg.appendChild(drawArrow(280, 48, 386, 48, { color: 'var(--success)', strokeWidth: 1.4, headSize: 5 }));
  svg.appendChild(svgEl('text', { x: 333, y: 44, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['+Tol']));
  return svg;
}

export function renderExamTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Stratified Exam Composition & Numeric Tolerance Grading
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('1. דגימה מרובדת (Stratified Sampling) וגזירת סף הבדיקה המספרי')),
      h('p', {}, [
        ...bidiNodes('במקום להגריל שאלות באקראי טהור (שיכול להשמיט מודול שלם), מצב המבחן של MechLab משתמש ב'),
        h('strong', {}, 'דגימה מרובדת מאוזנת'),
        ': עבור ',
        mathInline('N'),
        ' שאלות ו-',
        mathInline('K'),
        ' מודולים נבחרים, כל מודול מקבל ',
        mathInline('⌊N/K⌋'),
        ' או ',
        mathInline('⌈N/K⌉'),
        ...bidiNodes(' שאלות בעזרת מחולל פסאודו-אקראי דטרמיניסטי (Mulberry32 + FNV-1a sub-seeds). כך ניתן לשחזר במדויק כל מבחן לפי מספר הגרעין ('),
        mathInline('Seed'),
        '), ושונות האומדן של הציון נמוכה משונות דגימה אקראית פשוטה:',
      ]),
      mathBlock(
        'Allocation:   n_k ∈ { ⌊N/K⌋, ⌈N/K⌉ } ,   Σ_{k=1}^{K} n_k = N ,   max(n_k) − min(n_k) ≤ 1\n' +
        'Stratified Variance:  Var(Ȳ_strat) = Σ W_k² (σ_k² / n_k) ≤ Var(Ȳ_SRS)'
      ),
      h('p', {}, [
        'בבדיקת תשובות מספריות הנדסיות, בדיקת שגיאה יחסית בלבד נכשלת סביב ',
        mathInline('x* = 0'),
        ...bidiNodes(' (למשל תאוצה ב-TDC או שארית מתאפסת), ואילו שגיאה מוחלטת בלבד מחמירה מדי בערכים גדולים (MPa, kN). לכן משתמשים בתנאי סבילות משולב:'),
      ]),
      mathBlock(
        '|x − x*| ≤ ε_abs + ε_rel · max(|x|, |x*|)\n' +
        'For x > x* > 0:   x_max = (x* + ε_abs) / (1 − ε_rel)   |   For 0 < x < x*:   x_min = (1 − ε_rel)·x* − ε_abs'
      ),
      h('div', { className: 'ml-plot-card', style: { marginTop: '0.75rem' } }, [buildToleranceBandSvg()]),
    ])
  );

  // Section 2: Analytics, OLS Trend & Readiness Index
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('2. אנליטיקת התקדמות, רגרסיה לינארית (OLS) ומדד מוכנות')),
      h('p', {}, [
        'לוח ההתקדמות המקומי קורא את נתוני התרגול והיסטוריית המבחנים השמורים ב-',
        mathInline('localStorage'),
        ...bidiNodes(' (ללא שרת חיצוני) ומחשב מדדים סטטיסטיים מדויקים — ממוצע, חציון, סטיית תקן, ומגמת שיפור לאורך זמן באמצעות שיטת הריבועים הפחותים (Ordinary Least Squares):'),
      ]),
      mathBlock(
        'μ = (1/n) Σ y_i   |   s = √[ (1/(n−1)) Σ (y_i − μ)² ]\n' +
        'OLS Trend Slope:   m = Σ (t_i − t̄)(y_i − ȳ) / Σ (t_i − t̄)²   [pts / exam]\n' +
        'Readiness Index:   R = 0.45 · M_practice + 0.40 · M_exam(last ≤5) + 0.15 · C_coverage   ∈ [0, 100]'
      ),
      h('p', {}, [
        'סף המעבר במבחן מוגדר כ-',
        mathInline('55%'),
        ' (בדומה לנהוג בפקולטות להנדסה בישראל), ומדד המוכנות ',
        mathInline('R'),
        ' משלב שליטה רוחבית בכל 7 המודולים עם ביצועי זמן-אמת במבחנים המתוזמנים.',
      ]),
    ])
  );

  // Section 3: Dimensional & SI Sanity Check Table
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('3. בקרת יחידות SI וסדרי גודל למבחני הנדסת מכונות')),
      h('p', {}, bidiNodes('מרבית הטעויות במבחן מתוזמן נובעות מהמרת יחידות שגויה (mm מול m, RPM מול rad/s, מעלות מול רדיאנים). טבלת האימות המהירה הבאה מרכזת את המלכודות הנפוצות בכל מודול:')),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'מודול'),
              h('th', { scope: 'col' }, bidiNodes('יחידות עבודה (SI)')),
              h('th', { scope: 'col' }, 'המרה קריטית'),
              h('th', { scope: 'col' }, 'מלכודת מבחן קלאסית'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, bidiNodes('01 קורות')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'kN, kN·m, GPa, cm⁴ → mm'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1 cm⁴ = 10⁻⁸ m⁴ ,  1 GPa = 10⁹ Pa'),
              h('td', {}, bidiNodes('השמטת סימן שלילי בשקיעה כלפי מטה או שימוש ב-L במקום L⁴')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('02 מאמצים')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'MPa, N·m, rad, RPM'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'ω = 2πN/60 ,  1 MPa = 1 N/mm²'),
              h('td', {}, bidiNodes('התעלמות מ-σ₃=0 ב-τ_max,abs או שימוש ב-I_max במקום I_min בקריסה')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('03 קינמטיקה')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'm, s, rad/s, N'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'deg → rad = × π/180'),
              h('td', {}, bidiNodes('השמטת מקדם 2 בתאוצת קוריוליס (2ṙθ̇) או סימן צנטריפטלי (−rθ̇²)')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('04 בקרה')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'rad/s, dB, deg, %'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'dB = 20·log₁₀|G| ,  ω_d = ωₙ√(1−ζ²)'),
              h('td', {}, bidiNodes('בלבול בין תדירות חציית פאזה ω_pc לחציית הגבר ω_gc')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('05 מרוכבת')),
              h('td', {}, bidiNodes('rad, deg, חסר ממד')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '∮ f dz = 2πi·ΣRes'),
              h('td', {}, bidiNodes('הכללת קוטב שמחוץ למסלול (יש לסכום רק קטבים בפנים!) או פיתוח לורן לטבעת הלא-נכונה')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('06 לינארית')),
              h('td', {}, 'חסר ממד'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'det(A)=Πλ_i ,  |det(A)|=σ₁σ₂'),
              h('td', {}, bidiNodes('השמטת ערך מוחלט בשינוי שטח |det(A)| או הנחת לכסינות במטריצה פגומה')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('07 סיביות')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'bits, hex, Bias=127/1023'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '−x = (~x + 1) mod 2^N'),
              h('td', {}, bidiNodes('בלבול בין SHR (אפס ב-MSB) ל-SAR (שכפול סיבית סימן) או השמטת +1 במשלים ל-2')),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  // Section 4: Offline Formula Sheet & Local Storage Guide
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('4. דף נוסחאות להדפסה (A4) ושמירה מקומית ללא אינטרנט')),
      h('ul', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)' } }, [
        h('li', { style: { marginBottom: '0.4rem' } }, bidiNodes('בלשונית "דף נוסחאות להדפסה" ניתן לסנן מודולים, לחפש נוסחה ספציפית, לבחור פריסת A4 דחוסה דו-עמודית ולהדפיס ישירות (או לשמור כ-PDF) — גיליון ההדפסה מסתיר אוטומטית את סרגלי הניווט והכפתורים.')),
        h('li', { style: { marginBottom: '0.4rem' } }, bidiNodes('כל נתוני התרגול והיסטוריית המבחנים נשמרים בדפדפן תחת המפתח mechlab_state_v1 ב-localStorage עם מנגנון גיבוי בזיכרון במקרה של הגבלות פרטיות ב-file://.')),
        h('li', { style: { marginBottom: '0' } }, bidiNodes('ניתן לייצא ולייבא את ההתקדמות כקובץ JSON מאומת לצורך מעבר בין מחשבים או גיבוי לפני בחינה.')),
      ]),
    ])
  );

  return wrap;
}
