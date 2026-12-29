/**
 * Hebrew Theory & Derivation tab for Module 4 (Linear Systems & Control — מערכות לינאריות ובקרה).
 * Covers:
 * 1. Transfer functions, unity/general negative feedback, s-plane stability & static error constants
 * 2. Step response of 1st- and 2nd-order canonical systems (Mp, tp, tr, ts) with s-plane SVG
 * 3. Frequency response: Bode diagrams (exact & asymptotic), Gain/Phase margins & Nyquist criterion
 * 4. Routh-Hurwitz stability criterion (normal, Case 1 ε-method, Case 2 auxiliary polynomial)
 * 5. Evans Root Locus rules (asymptotes, real-axis, breakaway, departure angles, jω-crossings)
 * 6. PID control architecture, tuning effects table & Ziegler-Nichols ultimate-gain formulas
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

function buildFeedbackLoopTheorySvg() {
  const w = 560;
  const hgt = 178;
  const svg = createSvg(w, hgt, { 'aria-label': 'דיאגרמת בלוקים של מערכת בקרה בחוג סגור עם משוב שלילי' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const yMain = 66;
  const yFb = 136;

  // R(s) -> Sum1
  svg.appendChild(drawArrow(26, yMain, 92, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 54, y: yMain - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R(s)']));

  // Summing junction 1
  svg.appendChild(svgEl('circle', { cx: 106, cy: yMain, r: 14, fill: 'var(--surface)', stroke: 'var(--plot-axis)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 106, y: yMain + 4, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700 }, ['Σ']));
  svg.appendChild(svgEl('text', { x: 87, y: yMain - 8, fill: 'var(--success)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['+']));
  svg.appendChild(svgEl('text', { x: 118, y: yMain + 26, fill: 'var(--danger)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['−']));

  // E(s) -> Controller C(s)
  svg.appendChild(drawArrow(120, yMain, 174, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 147, y: yMain - 10, fill: 'var(--series-2)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['E(s)']));

  // Controller C(s) block
  svg.appendChild(svgEl('rect', { x: 174, y: yMain - 24, width: 92, height: 48, rx: 6, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 220, y: yMain - 3, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['C(s)']));
  svg.appendChild(svgEl('text', { x: 220, y: yMain + 14, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10.5 }, ['בקר (PID)']));

  // U(s) -> Sum2 (disturbance)
  svg.appendChild(drawArrow(266, yMain, 314, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 290, y: yMain - 10, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['U(s)']));

  // Disturbance junction
  svg.appendChild(svgEl('circle', { cx: 326, cy: yMain, r: 12, fill: 'var(--surface)', stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: 326, y: yMain + 4, fill: 'var(--text-primary)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 12, 'font-weight': 700 }, ['+']));
  svg.appendChild(drawArrow(326, 18, 326, yMain - 12, { color: 'var(--series-5)', strokeWidth: 1.8, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: 356, y: 26, fill: 'var(--series-5)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['D(s)']));

  // -> Plant G(s)
  svg.appendChild(drawArrow(338, yMain, 372, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('rect', { x: 372, y: yMain - 24, width: 98, height: 48, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--series-3)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 421, y: yMain - 3, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['G(s)']));
  svg.appendChild(svgEl('text', { x: 421, y: yMain + 14, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10.5 }, ['מערכת (Plant)']));

  // -> Y(s)
  svg.appendChild(drawArrow(470, yMain, 536, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 514, y: yMain - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Y(s)']));

  // Feedback path with H(s)
  svg.appendChild(svgEl('circle', { cx: 494, cy: yMain, r: 3.5, fill: 'var(--plot-axis)' }));
  svg.appendChild(svgEl('path', { d: `M 494,${yMain} L 494,${yFb} L 348,${yFb}`, fill: 'none', stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('rect', { x: 264, y: yFb - 18, width: 84, height: 36, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--series-4)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: 306, y: yFb + 4, fill: 'var(--series-4)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['H(s)']));
  svg.appendChild(svgEl('path', { d: `M 264,${yFb} L 106,${yFb}`, fill: 'none', stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));
  svg.appendChild(drawArrow(106, yFb, 106, yMain + 14, { color: 'var(--plot-axis)', strokeWidth: 1.8, headSize: 7 }));

  return svg;
}

function buildSPlaneTheorySvg() {
  const w = 520;
  const hgt = 198;
  const svg = createSvg(w, hgt, { 'aria-label': 'מיפוי קטבים במישור s: ריסון ζ, תדירות טבעית ωₙ ותחום אי-יציבות RHP' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const ox = 335;
  const oy = 104;

  // Shaded RHP instability region
  svg.appendChild(svgEl('rect', { x: ox, y: 12, width: w - ox - 12, height: hgt - 24, fill: 'var(--danger-soft)', opacity: 0.6 }));
  svg.appendChild(svgEl('text', { x: ox + 86, y: 50, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['RHP — לא יציב']));
  svg.appendChild(svgEl('text', { x: 112, y: 30, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['LHP — יציב אסימפטוטית']));

  // Axes
  svg.appendChild(drawArrow(30, oy, w - 16, oy, { color: 'var(--plot-axis)', strokeWidth: 1.6, headSize: 6 }));
  svg.appendChild(drawArrow(ox, hgt - 14, ox, 14, { color: 'var(--plot-axis)', strokeWidth: 1.6, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: w - 16, y: oy + 16, fill: 'var(--text-muted)', 'text-anchor': 'end', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Re(s) = σ']));
  svg.appendChild(svgEl('text', { x: ox + 10, y: 24, fill: 'var(--text-muted)', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Im(s) = jω']));

  // Pole pair at (-120, ±64)
  const px = ox - 120;
  const py1 = oy - 64;
  const py2 = oy + 64;

  // Constant-sigma & constant-wn circle arc
  const R = Math.hypot(120, 64);
  svg.appendChild(svgEl('line', { x1: px, y1: 18, x2: px, y2: hgt - 18, stroke: 'var(--series-3)', 'stroke-width': 1.2, 'stroke-dasharray': '4,4' }));
  svg.appendChild(svgEl('path', { d: `M ${ox},${oy - R} A ${R},${R} 0 0,0 ${ox - R},${oy} A ${R},${R} 0 0,0 ${ox},${oy + R}`, fill: 'none', stroke: 'var(--plot-grid)', 'stroke-width': 1.3, 'stroke-dasharray': '5,4' }));

  // Rays from origin to poles
  svg.appendChild(svgEl('line', { x1: ox, y1: oy, x2: px, y2: py1, stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('line', { x1: ox, y1: oy, x2: px, y2: py2, stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-dasharray': '4,3' }));

  // Angle arc beta
  const beta = Math.atan2(64, 120);
  const ar = 44;
  svg.appendChild(svgEl('path', {
    d: `M ${ox - ar},${oy} A ${ar},${ar} 0 0,1 ${ox - ar * Math.cos(beta)},${oy - ar * Math.sin(beta)}`,
    fill: 'none',
    stroke: 'var(--series-2)',
    'stroke-width': 2,
  }));
  svg.appendChild(svgEl('text', { x: ox - 50, y: oy - 12, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['β = arccos(ζ)']));

  // Cross markers for poles
  for (const py of [py1, py2]) {
    svg.appendChild(svgEl('line', { x1: px - 6, y1: py - 6, x2: px + 6, y2: py + 6, stroke: 'var(--series-1)', 'stroke-width': 2.6 }));
    svg.appendChild(svgEl('line', { x1: px - 6, y1: py + 6, x2: px + 6, y2: py - 6, stroke: 'var(--series-1)', 'stroke-width': 2.6 }));
  }

  // Dimension labels
  svg.appendChild(svgEl('text', { x: (ox + px) * 0.5 - 6, y: (oy + py1) * 0.5 - 10, fill: 'var(--accent)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['ωₙ']));
  svg.appendChild(svgEl('text', { x: px - 6, y: py1 - 10, fill: 'var(--series-1)', 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['−ζωₙ + jω_d']));
  svg.appendChild(svgEl('text', { x: px + 6, y: oy + 15, fill: 'var(--series-3)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ = ζωₙ']));

  return svg;
}

export function renderControlTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Transfer Functions & Feedback
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '1. פונקציות תמסורת, חוג סגור ושגיאת מצב מתמיד'),
      h('p', {}, [
        'פונקציית התמסורת ',
        mathInline('G(s) = Y(s)/U(s) = N(s)/D(s)'),
        ...bidiNodes(' מתארת מערכת לינארית קבועה בזמן (LTI) בתנאי התחלה אפסיים במישור לפלס. שורשי המכנה '),
        mathInline('D(s) = 0'),
        ' הם ה',
        h('strong', {}, bidiNodes('קטבים (Poles)')),
        ' הקובעים את אופני התנועה הטבעיים ואת היציבות, ושורשי המונה ',
        mathInline('N(s) = 0'),
        ' הם ה',
        h('strong', {}, bidiNodes('אפסים (Zeros)')),
        ' המשפיעים על משרעת האופנים ועל חריגת היתר.',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildFeedbackLoopTheorySvg()]),
      mathBlock(
        'Open-loop:    L(s) = C(s)·G(s)·H(s)\n' +
        'Closed-loop:  T(s) = Y(s)/R(s) = C(s)G(s) / [1 + C(s)G(s)H(s)]\n' +
        'Sensitivity:  S(s) = E(s)/R(s) = 1 / [1 + L(s)]   |   Disturbance: Y(s)/D(s) = G(s) / [1 + L(s)]\n' +
        'BIBO Stability ⇔ ∀ pole p_i of T(s): Re(p_i) < 0   (all poles strictly in open LHP)'
      ),
      h('p', {}, [
        'במשוב שלילי אחיד (',
        mathInline('H(s) = 1'),
        '), שגיאת המצב המתמיד נקבעת ממשפט הערך הסופי ',
        mathInline('e_ss = lim_{s→0} s·E(s)'),
        ' ותלויה ב',
        h('strong', {}, bidiNodes('טיפוס המערכת (System Type N)')),
        ' — מספר האינטגרטורים הטהורים ',
        mathInline('1/s^N'),
        ' בחוג הפתוח ',
        mathInline('L(s)'),
        ':',
      ]),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'שגיאות מצב מתמיד לפי טיפוס המערכת' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, bidiNodes('טיפוס המערכת (Type)')),
              h('th', { scope: 'col' }, ['מדרגה ', mathInline('1/s (K_p = lim L)')]),
              h('th', { scope: 'col' }, ['שיפוע ', mathInline('1/s² (K_v = lim sL)')]),
              h('th', { scope: 'col' }, ['פרבולה ', mathInline('1/s³ (K_a = lim s²L)')]),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, bidiNodes('מטיפוס 0')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1 / (1 + K_p)'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '∞'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '∞'),
            ]),
            h('tr', {}, [
              h('td', {}, ['מטיפוס 1 (', mathInline('1/s'), ')']),
              h('td', { className: 'ltr num', dir: 'ltr' }, '0'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1 / K_v'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '∞'),
            ]),
            h('tr', {}, [
              h('td', {}, ['מטיפוס 2 (', mathInline('1/s²'), ')']),
              h('td', { className: 'ltr num', dir: 'ltr' }, '0'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '0'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1 / K_a'),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  // Section 2: Step response & Canonical 1st/2nd order
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '2. תגובת מדרגה ומערכות קנוניות מסדר ראשון ושני'),
      h('p', {}, [
        'מערכת מסדר שני תת-מרוסנת (',
        mathInline('0 < ζ < 1'),
        ') כגון מערכת מסה–קפיץ–מרסן או מנוע סרוו מאופיינת בתדירות טבעית ',
        mathInline('ωₙ'),
        ' ויחס ריסון ',
        mathInline('ζ'),
        '. הקטבים נמצאים ב-',
        mathInline('s = −ζωₙ ± jω_d'),
        ', כאשר ',
        mathInline('ω_d = ωₙ√(1 − ζ²)'),
        ' וזווית הריסון ',
        mathInline('β = arccos(ζ)'),
        ':',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildSPlaneTheorySvg()]),
      mathBlock(
        '1st-order:  G(s) = K / (τs + 1)  ⇒  y(t) = K(1 − e^(−t/τ)) ,  t_r(10–90%) ≈ 2.2τ ,  t_s(2%) ≈ 4τ\n' +
        '2nd-order:  G(s) = K·ωₙ² / (s² + 2ζωₙs + ωₙ²)\n' +
        'Step (0 < ζ < 1):  y(t) = K [1 − (e^(−ζωₙt) / √(1−ζ²)) · sin(ω_d·t + β)] ,   β = arccos(ζ)\n' +
        'Peak time:  t_p = π / (ωₙ√(1 − ζ²))     |     Overshoot:  M_p = exp(−πζ / √(1 − ζ²))\n' +
        'Rise (0–100%):  t_r = (π − β) / ω_d     |     Settling:   t_s(2%) ≈ 4 / (ζωₙ) ,  t_s(5%) ≈ 3 / (ζωₙ)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'כלל אצבע הנדסי: '),
        'יחס ריסון ',
        mathInline('ζ = 0.707'),
        ' נותן חריגת יתר עדינה של ',
        mathInline('M_p ≈ 4.3%'),
        ' ללא שיא תהודה בתדר; ',
        mathInline('ζ = 0.5'),
        ' נותן ',
        mathInline('M_p ≈ 16.3%'),
        ...bidiNodes('. אפס בחצי המישור הימני (לא-מינימום פאזה) יוצר תגובת חסר ראשונית (Undershoot) בכיוון הפוך.'),
      ]),
    ])
  );

  // Section 3: Bode & Nyquist
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '3. תגובת תדירות: עקומי בודה, מרווחי יציבות וקריטריון נייקוויסט'),
      h('p', {}, [
        'כניסה סינוסואידית ',
        mathInline('u(t) = sin(ωt)'),
        ...bidiNodes(' למערכת LTI יציבה מניבה במצב מתמיד מוצא סינוסואידי באותה תדירות עם הגבר '),
        mathInline('|G(jω)|'),
        ' והסטת פאזה ',
        mathInline('∠G(jω)'),
        '. בעקום בודה ההגבר מוצג בדציבלים (',
        mathInline('20 log₁₀|G(jω)|'),
        ') מול תדירות לוגריתמית כך שמכפלות הופכות לסכומים:',
      ]),
      mathBlock(
        '1st-order lag G(s) = 1/(1 + τs) at corner ω = 1/τ:   |G(j/τ)| = 1/√2 = −3.0103 dB ,   ∠G(j/τ) = −45°\n' +
        'Gain Margin:   at ω_pc where ∠L(jω_pc) = −180°:   GM = 1 / |L(jω_pc)| ,   GM_dB = −20·log₁₀|L(jω_pc)|\n' +
        'Phase Margin:  at ω_gc where |L(jω_gc)| = 1 (0 dB):   PM = 180° + ∠L(jω_gc)\n' +
        'Nyquist Criterion:   Z = N + P   (Z = CL RHP poles, P = OL RHP poles, N = CW encirclements of −1 + 0j)\n' +
        'Modulus Margin (Vector Margin):   ΔM = min_ω |1 + L(jω)| = 1 / M_s'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        'עבור מערכות פתוחות יציבות ומינימום-פאזה (',
        mathInline('P = 0'),
        '), החוג הסגור יציב כאשר ',
        mathInline('GM > 0 dB'),
        ' ו-',
        mathInline('PM > 0°'),
        '. בתכנון הנדסי שואפים לרוב ל-',
        mathInline('GM ≥ 6 dB'),
        ' ו-',
        mathInline('PM ∈ [45°, 60°]'),
        ' (קירוב שימושי: ',
        mathInline('ζ ≈ PM° / 100'),
        ').',
      ]),
    ])
  );

  // Section 4: Routh-Hurwitz
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '4. קריטריון היציבות האלגברי של ראות׳–הורוויץ'),
      h('p', {}, [
        'קריטריון ראות׳–הורוויץ קובע את מספר השורשים של הפולינום האופייני ',
        mathInline('P(s) = a_n s^n + a_{n-1}s^{n-1} + … + a_0 = 0'),
        ' בחצי המישור הימני מבלי לחלץ שורשים נומרית — ומאפשר למצוא את תחום ההגבר שבו המערכת יציבה ',
        mathInline('K_min < K < K_max'),
        ' באופן אנליטי:',
      ]),
      mathBlock(
        'Necessary condition:  all coefficients a_k exist and have the same sign (all > 0)\n' +
        'Routh recurrence:     b_k = (r_{i-1,0}·r_{i-2,k+1} − r_{i-2,0}·r_{i-1,k+1}) / r_{i-1,0}\n' +
        'Sufficient condition: # of RHP roots = # of sign changes in Column 1\n' +
        'Special Case 1 (zero in Col 1 only):   replace 0 by ε → 0⁺ and evaluate limits of Column 1 signs\n' +
        'Special Case 2 (entire row of zeros):  build auxiliary A(s) from previous row; replace zero row with A′(s);\n' +
        '                                       roots of A(s) = 0 are symmetric (±jω pairs or ±σ ± jω)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'דוגמת ייחוס קלאסית: '),
        'עבור ',
        mathInline('s³ + 2s² + 3s + K = 0'),
        ', שורת ',
        mathInline('s¹'),
        ' היא ',
        mathInline('(6 − K)/2'),
        ' ושורת ',
        mathInline('s⁰'),
        ' היא ',
        mathInline('K'),
        '. לכן המערכת יציבה אסימפטוטית עבור ',
        mathInline('0 < K < 6'),
        ' ויציבה גבולית ב-',
        mathInline('K = 6'),
        ' עם ',
        mathInline('A(s) = 2s² + 6 = 0 ⇒ s = ±j√3'),
        '.',
      ]),
    ])
  );

  // Section 5: Root Locus
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('5. המקום הגיאומטרי של השורשים (Evans Root Locus)')),
      h('p', {}, [
        'המקום הגיאומטרי של השורשים עוקב אחר מסלול כל קטבי החוג הסגור של ',
        mathInline('1 + K·G(s) = 0'),
        ' כאשר ההגבר ',
        mathInline('K'),
        ' משתנה מ-',
        mathInline('0'),
        ' עד ',
        mathInline('∞'),
        '. כל נקודה ',
        mathInline('s'),
        ' על המסלול מקיימת את תנאי הגודל והזווית:',
      ]),
      mathBlock(
        'Magnitude condition:  |G(s)| = 1 / K       (determines K at any point on locus)\n' +
        'Angle condition:      ∠G(s) = (2k + 1)·180°   (for K > 0)\n' +
        'Asymptotes (q = n−m): σ_a = (Σp_i − Σz_j) / (n − m)  ,   θ_k = (2k + 1)·180° / (n − m)\n' +
        'Breakaway / Break-in: dK/ds = 0  ⇔  N(s)·D′(s) − N′(s)·D(s) = 0   (with K = −D(s)/N(s) ≥ 0)\n' +
        'Departure from p_i:   θ_dep = 180° + Σ∠(p_i − z_j) − Σ_{k≠i}∠(p_i − p_k)'
      ),
    ])
  );

  // Section 6: PID Control & Tuning
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('6. בקר PID וכוונון זיגלר–ניקולס (Ziegler-Nichols)')),
      h('p', {}, [
        ...bidiNodes('בקר PID משלב תיקון יחסי לשגיאה הנוכחית ('),
        mathInline('K_p'),
        '), צבירה של שגיאות עבר (',
        mathInline('K_i'),
        ') וחיזוי קצב השינוי (',
        mathInline('K_d'),
        '). במימוש מעשי מוסיפים מסנן מעביר-נמוכים ',
        mathInline('1/(1 + τ_f s)'),
        ' לנגזרת כדי למנוע הגברת רעש מדידה ומאמץ אינסופי ברגע המדרגה:',
      ]),
      mathBlock(
        'C_PID(s) = K_p + K_i / s + K_d·s / (1 + τ_f·s)     (τ_f = K_d / (N·K_p),  typically N = 10..20)\n' +
        'Ziegler-Nichols (from ultimate gain K_u and period T_u = 2π/ω_u):\n' +
        '  P:   K_p = 0.50·K_u\n' +
        '  PI:  K_p = 0.45·K_u ,   K_i = 0.54·K_u / T_u\n' +
        '  PID: K_p = 0.60·K_u ,   K_i = 1.20·K_u / T_u ,   K_d = 0.075·K_u·T_u'
      ),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'השפעת פרמטרי בקר PID על תגובת החוג הסגור' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'הגדלת פרמטר'),
              h('th', { scope: 'col' }, ['זמן עלייה ', mathInline('t_r')]),
              h('th', { scope: 'col' }, ['חריגת יתר ', mathInline('M_p')]),
              h('th', { scope: 'col' }, ['זמן התייצבות ', mathInline('t_s')]),
              h('th', { scope: 'col' }, ['שגיאת מצב מתמיד ', mathInline('e_ss')]),
              h('th', { scope: 'col' }, 'יציבות'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, [mathInline('K_p'), ' (יחסי)']),
              h('td', {}, 'מקטין'),
              h('td', {}, 'מגדיל'),
              h('td', {}, 'שינוי קטן'),
              h('td', {}, bidiNodes('מקטין (לא מאפס במערכת מטיפוס 0)')),
              h('td', {}, 'מקטין מרווחים'),
            ]),
            h('tr', {}, [
              h('td', {}, [mathInline('K_i'), ' (אינטגרלי)']),
              h('td', {}, 'מקטין'),
              h('td', {}, 'מגדיל משמעותית'),
              h('td', {}, 'מגדיל'),
              h('td', {}, ['מאפס לחלוטין (', mathInline('e_ss = 0'), ')']),
              h('td', {}, ['פוגע ביציבות (', mathInline('−90°'), ' פאזה)']),
            ]),
            h('tr', {}, [
              h('td', {}, [mathInline('K_d'), ' (נגזרי)']),
              h('td', {}, 'שינוי קטן'),
              h('td', {}, 'מקטין (מוסיף ריסון)'),
              h('td', {}, 'מקטין'),
              h('td', {}, 'ללא השפעה'),
              h('td', {}, ['משפר מרווח פאזה (', mathInline('+90°'), ')']),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  return wrap;
}
