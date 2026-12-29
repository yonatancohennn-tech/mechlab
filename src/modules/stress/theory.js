/**
 * Hebrew Theory & Derivation tab for Module 2 (Stress, Torsion & Buckling).
 * Covers:
 * 1. Plane stress transformation & Mohr's circle (2D + 3D out-of-plane check) with Cauchy wedge SVG
 * 2. Yield criteria: von Mises (distortion energy) vs Tresca (maximum shear stress)
 * 3. Torsion of circular shafts & Bredt-Batho thin-walled closed tubes
 * 4. Combined loading superposition & critical perimeter points (A, B, C, D)
 * 5. Column buckling: Euler elastic derivation, end-condition K-factors, Johnson parabola & Secant formula
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';
import { BUCKLING_END_CONDITIONS } from '../../core/stress.js';

/**
 * Crisp inline SVG showing Cauchy's inclined triangular wedge for deriving
 * stress transformation equations sigma_x'(theta) and tau_x'y'(theta).
 */
function buildCauchyWedgeSvg() {
  const w = 520;
  const hgt = 195;
  const svg = createSvg(w, hgt, { 'aria-label': 'גזירת טרנספורמציית מאמצים בעזרת טריז קושי בזווית θ' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Triangle vertices: right-angle corner at (185, 152), top (185, 50), right (295, 152)
  const xL = 185;
  const yB = 152;
  const yT = 50;
  const xR = 295;

  svg.appendChild(
    svgEl('polygon', {
      points: `${xL},${yB} ${xL},${yT} ${xR},${yB}`,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2.2,
      'stroke-linejoin': 'round',
    })
  );

  // Left vertical face: -sigma_x (leftward) and -tau_xy (downward)
  svg.appendChild(drawArrow(xL - 6, 102, xL - 48, 102, { color: 'var(--series-1)', strokeWidth: 2.1, headSize: 6.5 }));
  svg.appendChild(svgEl('text', { x: xL - 54, y: 106, fill: 'var(--series-1)', 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ_x · dA cosθ']));
  svg.appendChild(drawArrow(xL - 8, 72, xL - 8, 130, { color: 'var(--series-2)', strokeWidth: 1.9, headSize: 5.5 }));
  svg.appendChild(svgEl('text', { x: xL - 16, y: 136, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['τ_xy']));

  // Bottom horizontal face: -sigma_y (downward) and -tau_xy (leftward)
  svg.appendChild(drawArrow(240, yB + 6, 240, yB + 36, { color: 'var(--series-3)', strokeWidth: 2.1, headSize: 6.5 }));
  svg.appendChild(svgEl('text', { x: 252, y: yB + 32, fill: 'var(--series-3)', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ_y · dA sinθ']));
  svg.appendChild(drawArrow(266, yB + 8, 212, yB + 8, { color: 'var(--series-2)', strokeWidth: 1.9, headSize: 5.5 }));

  // Inclined face midpoint (240, 101), outward normal unit vector n = (cos43, -sin43) ~ (0.68, -0.73)
  const mx = 240;
  const my = 101;
  svg.appendChild(drawArrow(mx + 4, my - 4, mx + 44, my - 46, { color: 'var(--series-1)', strokeWidth: 2.4, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: mx + 50, y: my - 46, fill: 'var(--series-1)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ_x′(θ) · dA']));

  // Tangential shear along inclined face (up-left along face)
  svg.appendChild(drawArrow(mx + 14, my + 8, mx - 18, my - 22, { color: 'var(--series-2)', strokeWidth: 2.1, headSize: 6.5 }));
  svg.appendChild(svgEl('text', { x: mx - 18, y: my - 26, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['τ_x′y′(θ) · dA']));

  // Angle theta arc near top corner
  svg.appendChild(svgEl('text', { x: xL + 12, y: yT + 34, fill: 'var(--text-primary)', 'font-size': 12.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['θ']));
  svg.appendChild(svgEl('text', { x: mx + 12, y: my + 28, fill: 'var(--text-muted)', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A = dA']));

  // Coordinate legend right side
  svg.appendChild(
    svgEl('text', {
      x: 410,
      y: 96,
      fill: 'var(--text-secondary)',
      'text-anchor': 'middle',
      'font-size': 11,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, ['ΣF_x′ = 0 ⇒ σ_x′(θ)'])
  );
  svg.appendChild(
    svgEl('text', {
      x: 410,
      y: 116,
      fill: 'var(--text-secondary)',
      'text-anchor': 'middle',
      'font-size': 11,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, ['ΣF_y′ = 0 ⇒ τ_x′y′(θ)'])
  );

  return svg;
}

export function renderStressTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Plane Stress Transformation & Mohr's Circle
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '1. מאמץ מישורי, טרנספורמציית מאמצים ומעגל מור'),
      h('p', {}, [
        'נחתוך אלמנט מישורי בעל רכיבי מאמץ ידועים ',
        mathInline('(σ_x, σ_y, τ_xy)'),
        ' באמצעות מישור משופע שהנורמל שלו מסובב נגד כיוון השעון בזווית ',
        mathInline('θ'),
        ' ביחס לציר ',
        mathInline('x'),
        '. דרישת שיווי משקל כוחות ',
        mathInline('ΣF_x′ = 0, ΣF_y′ = 0'),
        ...bidiNodes(' על טריז קושי (Cauchy Wedge) והשימוש בזהויות זווית כפולה מניבים את משוואות הטרנספורמציה:'),
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildCauchyWedgeSvg()]),
      mathBlock(
        'σ_x′(θ) = (σ_x + σ_y)/2 + ((σ_x − σ_y)/2)·cos(2θ) + τ_xy·sin(2θ)\n' +
        'σ_y′(θ) = (σ_x + σ_y)/2 − ((σ_x − σ_y)/2)·cos(2θ) − τ_xy·sin(2θ)\n' +
        'τ_x′y′(θ) = −((σ_x − σ_y)/2)·sin(2θ) + τ_xy·cos(2θ)'
      ),
      h('p', {}, [
        'אם נעלה בריבוע ונחבר את המשוואה הראשונה והשלישית, הזווית ',
        mathInline('2θ'),
        ' מתבטלת ומתקבלת משוואת מעגל מור במישור ',
        mathInline('(σ, τ)'),
        ':',
      ]),
      mathBlock(
        '(σ_x′ − σ_avg)² + τ_x′y′² = R²\n' +
        'σ_avg = (σ_x + σ_y)/2   |   R = τ_max,in = √[((σ_x − σ_y)/2)² + τ_xy²]\n' +
        'σ₁,₂ = σ_avg ± R   |   tan(2θ_p) = 2·τ_xy / (σ_x − σ_y)   (θ_p1 = ½·atan2(2τ_xy, σ_x−σ_y))'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, bidiNodes('דגש קריטי בתלת-ממד (3D Mohr): ')),
        'במאמץ מישורי קיים תמיד מאמץ ראשי שלישי ',
        mathInline('σ₃ = 0'),
        '. אם ',
        mathInline('σ₁'),
        ' ו-',
        mathInline('σ₂'),
        ...bidiNodes(' הם בעלי אותו סימן (שניהם מתיחה או שניהם לחיצה), הגזירה המרבית המוחלטת פועלת במישור נטוי ב-45° מחוץ למישור החלק ושווה '),
        mathInline('τ_max,abs = (σ_I − σ_III)/2 = max(R, |σ₁|/2, |σ₂|/2)'),
        '. בנוסף, בגרף מעגל מור במעבדה ציר ',
        mathInline('+τ'),
        ' מופנה כלפי מעלה, כך שקריאות הסמן ',
        mathInline('(σ, τ)'),
        ' תואמות לסימן האלגברי המדויק, וסיבוב פיזי נגד השעון ',
        mathInline('+θ'),
        ' מתאים לסיבוב עם השעון ',
        mathInline('2θ'),
        ' על המעגל.',
      ]),
    ])
  );

  // Section 2: Yield Criteria (von Mises vs Tresca)
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '2. קריטריוני כניעה לחומרים משיכים: פון-מיזס מול טרסקה'),
      h('p', {}, [
        'חומרים משיכים (פלדה, אלומיניום, טיטניום) אינם נכנעים תחת לחץ הידרוסטטי טהור ',
        mathInline('σ₁ = σ₂ = σ₃'),
        ...bidiNodes(' אלא תחת רכיב הגזירה/עיוות הצורה (Deviatoric Stress). שני הקריטריונים הקלאסיים משווים את מצב המאמץ הכללי למתיחה חד-צירית בגבול הכניעה '),
        mathInline('S_y'),
        ':',
      ]),
      mathBlock(
        'von Mises (Distortion Energy / J₂):  σ_vM = √[½((σ₁−σ₂)² + (σ₂−σ₃)² + (σ₃−σ₁)²)] ≤ S_y\n' +
        'Plane stress (σ₃ = 0):               σ_vM = √(σ₁² − σ₁σ₂ + σ₂²) = √(σ_x² − σ_xσ_y + σ_y² + 3τ_xy²)\n' +
        'Tresca (Maximum Shear Stress):       σ_Tr = σ_I − σ_III = 2·τ_max,abs = max(|σ₁−σ₂|,|σ₂−σ₃|,|σ₃−σ₁|) ≤ S_y'
      ),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'השוואה בין קריטריון פון-מיזס לקריטריון טרסקה' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'תכונה / מצב מאמץ'),
              h('th', { scope: 'col' }, bidiNodes('פון-מיזס (von Mises)')),
              h('th', { scope: 'col' }, bidiNodes('טרסקה (Tresca)')),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, 'בסיס פיזיקלי'),
              h('td', {}, 'אנרגיית שינוי צורה (עיוות) ליחידת נפח'),
              h('td', {}, ['מאמץ גזירה מרבי מוחלט ', mathInline('τ_max,abs')]),
            ]),
            h('tr', {}, [
              h('td', {}, ['מעטפת כניעה במישור ', mathInline('(σ₁, σ₂)')]),
              h('td', {}, bidiNodes('אליפסה חלקה נטויה ב-45°')),
              h('td', {}, 'משושה חסום בתוך האליפסה (שמרני יותר)'),
            ]),
            h('tr', {}, [
              h('td', {}, ['גזירה טהורה (', mathInline('σ₁ = −σ₂ = τ'), ')']),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'σ_vM = √3·τ  ⇒  τ_y = S_y/√3 ≈ 0.577·S_y'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'σ_Tr = 2·τ  ⇒  τ_y = 0.500·S_y'),
            ]),
            h('tr', {}, [
              h('td', {}, 'יחס שמרנות מקסימלי'),
              h('td', {}, 'תואם לניסויים ברוב המתכות המשיכות'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'σ_Tr / σ_vM ≤ 2/√3 ≈ 1.1547 (+15.5%)'),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  // Section 3: Torsion
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '3. פיתול מוטות עגולים ופרופילים סגורים דקי-דופן'),
      h('p', {}, [
        'במוט עגול אלסטי לינארי באורך ',
        mathInline('L'),
        ' תחת מומנט פיתול ',
        mathInline('T'),
        ', חתכים מישוריים נשארים מישוריים ומסתובבים כגוף קשיח. לכן עיבור הגזירה גדל לינארית עם הרדיוס: ',
        mathInline('γ(r) = r·(dφ/dx) = r·φ/L'),
        '. מחוק הוק בגזירה ',
        mathInline('τ = G·γ'),
        ' ומשיווי משקל המומנט ',
        mathInline('T = ∫_A r·τ dA = (Gφ/L)∫_A r² dA = (GJ/L)φ'),
        ' מתקבלות משוואות הפיתול היסודיות:',
      ]),
      mathBlock(
        'τ(r) = T·r / J   |   τ_max = T·r_o / J   |   φ = T·L / (G·J)   |   T = P / ω = 60·P / (2π·N_rpm)\n' +
        'Solid circle:  J = π·D⁴ / 32     |     Hollow tube:  J = π·(D⁴ − d⁴) / 32\n' +
        'Thin-walled closed tube (Bredt-Batho):  q = T/(2A_m) ,  τ = T/(2tA_m) ,  φ = (TL / (4GA_m²))·∮(ds/t)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        'החלפת גל מלא בצינור חלול באותו קוטר חיצוני ',
        mathInline('D'),
        ' חוסכת מסה רבה (השטח קטן לפי ',
        mathInline('d²/D²'),
        ') תוך איבוד זניח של קשיחות פיתול (הקטנה רק לפי ',
        mathInline('d⁴/D⁴'),
        ').',
      ]),
    ])
  );

  // Section 4: Combined Loading
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '4. העמסה משולבת על גלים (סופרפוזיציה)'),
      h('p', {}, [
        'באלמנטים מכניים (גלי הנעה, צירים, זרועות) פועלים בו-זמנית כוח צירי ',
        mathInline('N'),
        ', מומנט כפיפה ',
        mathInline('M'),
        ', מומנט פיתול ',
        mathInline('T'),
        ' וכוח גזירה רוחבי ',
        mathInline('V'),
        '. בתחומי האלסטיות הלינארית מחשבים כל רכיב בנפרד ומסכמים בנקודות הקריטיות על ההיקף:',
      ]),
      mathBlock(
        'σ_x(y) = N/A + M·y/I   |   τ_torsion = T·r_o/J   |   τ_shear,NA = (4V/3A)·[(r_o² + r_o r_i + r_i²)/(r_o² + r_i²)]\n' +
        'Points A, B (top/bottom, y = ±r_o):  σ_x = N/A ± M·r_o/I ,   τ = T·r_o/J   (τ_V = 0)\n' +
        'Points C, D (neutral axis, y = 0):   σ_x = N/A ,             τ = T·r_o/J ± τ_shear,NA'
      ),
    ])
  );

  // Section 5: Column Buckling (Euler + Johnson + Secant)
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '5. קריסת עמודים (אוילר, ג׳ונסון ונוסחת הסקנט)'),
      h('p', {}, [
        'עמוד תמיר תחת לחיצה צירית ',
        mathInline('P'),
        ' עלול לאבד יציבות צידית (קריסה אלסטית) הרבה לפני שמאמץ הלחיצה מגיע לגבול הכניעה ',
        mathInline('S_y'),
        '. במומנט פנימי ',
        mathInline('M(x) = −P·y(x)'),
        ', משוואת אוילר-ברנולי ',
        mathInline('EI·y″ + P·y = 0'),
        ' (עם ',
        mathInline('k² = P/EI'),
        ') מובילה לבעיית ערך עצמי שפתרונה הראשון לפרק-פרק הוא ',
        mathInline('kL = π'),
        ':',
      ]),
      mathBlock(
        'P_cr,Euler = π²·E·I_min / (K·L)²   |   σ_cr,Euler = π²·E / λ²   |   λ = K·L / r_min ,  r_min = √(I_min / A)\n' +
        'Transition slenderness (Shigley):  λ_c = √(2π²E / S_y)   (where σ_cr = S_y / 2)\n' +
        'Intermediate column (λ < λ_c, Johnson):  σ_cr,J = S_y·[1 − S_y·λ² / (4π²E)]\n' +
        'Eccentric loading (Secant formula):      σ_max = (P/A)·[1 + (e·c/r²)·sec((L_e/2r)·√(P/(EA)))]'
      ),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'מקדמי אורך אפקטיבי K בקריסת עמודים' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'תנאי שפה בקצות העמוד'),
              h('th', { scope: 'col' }, ['מקדם אורך אפקטיבי ', mathInline('K')]),
              h('th', { scope: 'col' }, ['אורך אפקטיבי ', mathInline('L_e')]),
              h('th', { scope: 'col' }, 'עומס קריטי יחסי לפרק–פרק'),
            ]),
          ]),
          h(
            'tbody',
            {},
            BUCKLING_END_CONDITIONS.map((ec) =>
              h('tr', {}, [
                h('td', {}, bidiNodes(ec.name)),
                ec.id === 'fixed-pinned'
                  ? h('td', {}, [mathInline('0.7'), ' (מדויק: ', mathInline('0.6992'), ')'])
                  : h('td', { className: 'ltr num', dir: 'ltr' }, String(ec.K)),
                h('td', { className: 'ltr num', dir: 'ltr' }, `${ec.K}·L`),
                h('td', { className: 'ltr num', dir: 'ltr' }, `${(1 / (ec.K * ec.K)).toFixed(2)} × P_cr,0`),
              ])
            )
          ),
        ]),
      ]),
    ])
  );

  return wrap;
}
