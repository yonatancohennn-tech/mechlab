/**
 * Hebrew Theory & Derivation tab for Module 6 (Linear Algebra — אלגברה לינארית).
 * Covers:
 * 1. Gaussian Elimination (REF / RREF), Rank-Nullity & the Four Fundamental Subspaces (Strang diagram)
 * 2. Eigen-decomposition, Diagonalization, Spectral Theorem & Mechanical Vibration Normal Modes
 * 3. Singular Value Decomposition (SVD: A = UΣVᵀ), Eckart-Young Low-Rank Approximation & Pseudoinverse A⁺
 * 4. Geometric Interpretation of 2×2 Linear Transformations (Basis Images, Area = |det A|, Trace-Det Map)
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

function buildFourSubspacesTheorySvg() {
  const w = 580;
  const hgt = 210;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים ארבעת תתי-המרחבים היסודיים של מטריצה A בגודל m על n' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Domain R^n (left)
  svg.appendChild(svgEl('text', { x: 122, y: 22, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, ['תחום ℝⁿ']));
  // Row space box
  svg.appendChild(svgEl('rect', { x: 30, y: 34, width: 184, height: 68, rx: 6, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 122, y: 58, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['מרחב השורות C(Aᵀ)']));
  svg.appendChild(svgEl('text', { x: 122, y: 78, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dim = r']));
  svg.appendChild(svgEl('text', { x: 122, y: 94, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['x_r ∈ C(Aᵀ)']));

  // Right-angle orthogonality symbol between Row Space and Null Space
  svg.appendChild(svgEl('rect', { x: 115, y: 102, width: 14, height: 14, fill: 'var(--surface-elevated)', stroke: 'var(--series-3)', 'stroke-width': 1.6 }));
  svg.appendChild(svgEl('text', { x: 122, y: 113, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['⊥']));

  // Null space box
  svg.appendChild(svgEl('rect', { x: 30, y: 116, width: 184, height: 68, rx: 6, fill: 'var(--warning-soft)', stroke: 'var(--warning)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: 122, y: 140, fill: 'var(--warning)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['מרחב האפס N(A)']));
  svg.appendChild(svgEl('text', { x: 122, y: 160, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dim = n − r']));
  svg.appendChild(svgEl('text', { x: 122, y: 176, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A·x_n = 0']));

  // Codomain R^m (right)
  svg.appendChild(svgEl('text', { x: 458, y: 22, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, ['טווח ℝᵐ']));
  // Column space box
  svg.appendChild(svgEl('rect', { x: 366, y: 34, width: 184, height: 68, rx: 6, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 458, y: 58, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['מרחב העמודות C(A)']));
  svg.appendChild(svgEl('text', { x: 458, y: 78, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dim = r']));
  svg.appendChild(svgEl('text', { x: 458, y: 94, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['b = A·x_r ∈ C(A)']));

  // Orthogonality badge right
  svg.appendChild(svgEl('rect', { x: 451, y: 102, width: 14, height: 14, fill: 'var(--surface-elevated)', stroke: 'var(--series-3)', 'stroke-width': 1.6 }));
  svg.appendChild(svgEl('text', { x: 458, y: 113, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['⊥']));

  // Left null space box
  svg.appendChild(svgEl('rect', { x: 366, y: 116, width: 184, height: 68, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--series-4)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: 458, y: 140, fill: 'var(--series-4)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['מרחב האפס השמאלי N(Aᵀ)']));
  svg.appendChild(svgEl('text', { x: 458, y: 160, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dim = m − r']));
  svg.appendChild(svgEl('text', { x: 458, y: 176, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Aᵀ·y = 0']));

  // Bijection arrow C(A^T) -> C(A)
  svg.appendChild(drawArrow(222, 68, 356, 68, { color: 'var(--accent)', strokeWidth: 2.3, headSize: 8 }));
  svg.appendChild(svgEl('text', { x: 290, y: 56, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['A (חד-חד-ערכית ועל)']));
  svg.appendChild(svgEl('text', { x: 290, y: 84, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A·v_i = σ_i·u_i']));

  // Null arrow N(A) -> 0
  svg.appendChild(drawArrow(222, 148, 356, 108, { color: 'var(--warning)', strokeWidth: 1.8, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 290, y: 154, fill: 'var(--warning)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A·x_n = 0']));

  // Bottom rank-nullity footer
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 202, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5 }, ['משפט הדרגה והאפסיות: r + (n − r) = n  |  C(Aᵀ) ⊥ N(A)  |  C(A) ⊥ N(Aᵀ)']));

  return svg;
}

function buildSvdPipelineTheorySvg() {
  const w = 640;
  const hgt = 178;
  const svg = createSvg(w, hgt, { 'aria-label': 'איור גיאומטרי תלת-שלבי של פירוק SVD: סיבוב V^T, מתיחה Σ וסיבוב U' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const centers = [69, 236, 403, 570];
  const cy = 96;
  const labels = ['1. מעגל יחידה', '2. לאחר Vᵀ', '3. לאחר ΣVᵀ', '4. לאחר UΣVᵀ = A'];
  const arrows = [
    ['Vᵀ', '(סיבוב)'],
    ['Σ', '(מתיחה)'],
    ['U', '(סיבוב)'],
  ];

  for (let i = 0; i < 4; i++) {
    const cx = centers[i];
    svg.appendChild(svgEl('rect', { x: cx - 54, y: 14, width: 108, height: 148, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('text', { x: cx, y: 31, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700 }, [labels[i]]));
    svg.appendChild(svgEl('line', { x1: cx - 44, y1: cy, x2: cx + 44, y2: cy, stroke: 'var(--plot-grid)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('line', { x1: cx, y1: 42, x2: cx, y2: 150, stroke: 'var(--plot-grid)', 'stroke-width': 1 }));
  }

  for (let i = 0; i < 3; i++) {
    const x1 = centers[i] + 57;
    const x2 = centers[i + 1] - 57;
    const mx = (x1 + x2) * 0.5;
    svg.appendChild(drawArrow(x1, cy, x2, cy, { color: 'var(--accent)', strokeWidth: 2, headSize: 6 }));
    svg.appendChild(
      svgEl('text', { x: mx, y: cy - 22, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700 }, [
        svgEl('tspan', { x: mx, dy: 0, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [arrows[i][0]]),
        svgEl('tspan', { x: mx, dy: 12 }, [arrows[i][1]]),
      ])
    );
  }

  // Stage 1: unit circle with tilted orthogonal v1, v2
  const r0 = 28;
  const ang1 = (30 * Math.PI) / 180;
  svg.appendChild(svgEl('circle', { cx: centers[0], cy, r: r0, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.8 }));
  svg.appendChild(drawArrow(centers[0], cy, centers[0] + r0 * Math.cos(ang1), cy - r0 * Math.sin(ang1), { color: 'var(--series-2)', strokeWidth: 2.2, headSize: 6 }));
  svg.appendChild(drawArrow(centers[0], cy, centers[0] - r0 * Math.sin(ang1), cy - r0 * Math.cos(ang1), { color: 'var(--series-3)', strokeWidth: 2.2, headSize: 6 }));

  // Stage 2: aligned with standard axes
  svg.appendChild(svgEl('circle', { cx: centers[1], cy, r: r0, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.8 }));
  svg.appendChild(drawArrow(centers[1], cy, centers[1] + r0, cy, { color: 'var(--series-2)', strokeWidth: 2.2, headSize: 6 }));
  svg.appendChild(drawArrow(centers[1], cy, centers[1], cy - r0, { color: 'var(--series-3)', strokeWidth: 2.2, headSize: 6 }));

  // Stage 3: stretched axis-aligned ellipse (rx=40, ry=18)
  svg.appendChild(svgEl('ellipse', { cx: centers[2], cy, rx: 40, ry: 18, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.8 }));
  svg.appendChild(drawArrow(centers[2], cy, centers[2] + 40, cy, { color: 'var(--series-2)', strokeWidth: 2.2, headSize: 6 }));
  svg.appendChild(drawArrow(centers[2], cy, centers[2], cy - 18, { color: 'var(--series-3)', strokeWidth: 2.2, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: centers[2] + 22, y: cy + 14, fill: 'var(--series-2)', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₁']));
  svg.appendChild(svgEl('text', { x: centers[2] - 18, y: cy - 20, fill: 'var(--series-3)', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₂']));

  // Stage 4: rotated ellipse by -35 deg
  const g4 = svgEl('g', { transform: `translate(${centers[3]}, ${cy}) rotate(-35)` });
  g4.appendChild(svgEl('ellipse', { cx: 0, cy: 0, rx: 40, ry: 18, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.8 }));
  g4.appendChild(drawArrow(0, 0, 40, 0, { color: 'var(--series-2)', strokeWidth: 2.2, headSize: 6 }));
  g4.appendChild(drawArrow(0, 0, 0, -18, { color: 'var(--series-3)', strokeWidth: 2.2, headSize: 6 }));
  svg.appendChild(g4);
  svg.appendChild(svgEl('text', { x: centers[3], y: 156, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₁u₁ , σ₂u₂']));

  return svg;
}

export function renderLinalgTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Elimination, RREF & Four Fundamental Subspaces
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('1. דירוג גאוס (REF / RREF), פתרון מערכות וארבעת תתי-המרחבים')),
      h('p', {}, [
        'דירוג גאוס–ז׳ורדן ממיר כל מטריצה מורחבת ',
        mathInline('[A | b]'),
        ' לצורה המדורגת הקנונית (',
        h('strong', {}, bidiNodes('RREF — Reduced Row Echelon Form')),
        ') באמצעות שלוש פעולות שורה אלמנטריות הפיכות שאינן משנות את קבוצת הפתרונות: החלפת שתי שורות (',
        mathInline('R_i ↔ R_j'),
        '), הכפלת שורה בסקלר שונה מאפס (',
        mathInline('R_i ← αR_i'),
        '), וחיבור כפולה של שורה אחת לשורה אחרת (',
        mathInline('R_i ← R_i + αR_p'),
        ').',
      ]),
      mathBlock(
        'Rank-Nullity Theorem:     rank(A) + nullity(A) = n   (columns of A)\n' +
        'General Solution Ax = b:  x = x_p + Σ_{k=1}^{n−r} t_k · v_k   (v_k ∈ N(A))\n' +
        'Consistency criterion:    Ax = b has a solution  ⇔  b ∈ C(A)  ⇔  rank([A|b]) = rank(A)'
      ),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '0.85rem' } }, [buildFourSubspacesTheorySvg()]),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'משפט האורתוגונליות היסודי: '),
        'מרחב השורות ',
        mathInline('C(Aᵀ)'),
        ' ומרחב האפס ',
        mathInline('N(A)'),
        ' הם משלימים אורתוגונליים ב-',
        mathInline('ℝⁿ'),
        ', ומרחב העמודות ',
        mathInline('C(A)'),
        ' ומרחב האפס השמאלי ',
        mathInline('N(Aᵀ)'),
        ' הם משלימים אורתוגונליים ב-',
        mathInline('ℝᵐ'),
        '.',
      ]),
    ])
  );

  // Section 2: Eigenvalues, Diagonalization & Mechanical Modes
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '2. ערכים ווקטורים עצמיים, לכסון ומשפט הספקטרום'),
      h('p', {}, [
        'וקטור שונה מאפס ',
        mathInline('v ≠ 0'),
        ' הוא ',
        h('strong', {}, 'וקטור עצמי'),
        ' של מטריצה ריבועית ',
        mathInline('A ∈ ℝ^{n×n}'),
        ' עם ',
        h('strong', {}, 'ערך עצמי'),
        ' ',
        mathInline('λ'),
        ' אם ההעתקה ',
        mathInline('A'),
        ' רק מותחת או הופכת אותו לאורך אותו כיוון: ',
        mathInline('A v = λ v'),
        '. כלומר ',
        mathInline('(A − λI)v = 0'),
        ', ולכן ',
        mathInline('λ'),
        ' הוא שורש של הפולינום האופייני:',
      ]),
      mathBlock(
        'Characteristic Equation:   p(λ) = det(λI − A) = 0\n' +
        'Trace & Det invariants:    Σ λ_i = tr(A)   ,   Π λ_i = det(A)\n' +
        'Diagonalization (GM=AM):   A = P · D · P⁻¹   ⇒   A^k = P · D^k · P⁻¹\n' +
        'Spectral Theorem (A = Aᵀ): A = Q · Λ · Qᵀ   (λ_i ∈ ℝ ,  QᵀQ = I)'
      ),
      h('ul', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' } }, [
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, 'ריבוי אלגברי מול ריבוי גיאומטרי: '),
          'לכל ערך עצמי מתקיים ',
          mathInline('1 ≤ GM(λ) = dim N(A − λI) ≤ AM(λ)'),
          '. מטריצה היא ',
          h('strong', {}, 'לכסינה'),
          ' אם ורק אם ',
          mathInline('GM(λ) = AM(λ)'),
          bidiNodes(' לכל ערך עצמי (אחרת המטריצה פגומה — Defective, כמו מטריצת גזירה).'),
        ]),
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, 'יישום ישיר בהנדסת מכונות: '),
          'במערכת תנודות חופשיות מרובת דרגות חופש ',
          mathInline('M·ẍ + K·x = 0'),
          ', הצבת פתרון הרמוני ',
          mathInline('x(t) = φ·e^(iωt)'),
          ' מובילה לבעיית הערכים העצמיים ',
          mathInline('(K − ω²M)φ = 0'),
          ' — הערכים העצמיים נותנים את התדירויות הטבעיות ',
          mathInline('ω_n²'),
          bidiNodes(' והווקטורים העצמיים הם אופני התנודה האורתוגונליים (Normal Modes). באופן דומה, המאמצים הראשיים בטנזור מאמץ קושי '),
          mathInline('σ = σᵀ'),
          ' הם בדיוק ערכיו העצמיים!',
        ]),
      ]),
    ])
  );

  // Section 3: SVD, Eckart-Young & Moore-Penrose Pseudoinverse
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('3. פירוק לערכים סינגולריים (SVD), קירוב דרגה נמוכה והופכית מדומה')),
      h('p', {}, [
        'בניגוד ללכסון עצמי (הדורש מטריצה ריבועית ולא-פגומה), ',
        h('strong', {}, [...bidiNodes('פירוק SVD קיים לכל מטריצה ממשית '), mathInline('A ∈ ℝ^{m×n}')]),
        ' מכל ממד ודרגה! הפירוק מציג כל העתקה לינארית כהרכבה של סיבוב/שיקוף במרחב המקור (',
        mathInline('Vᵀ'),
        '), מתיחה צירית אי-שלילית (',
        mathInline('Σ'),
        ') וסיבוב/שיקוף במרחב התמונה (',
        mathInline('U'),
        '):',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '0.9rem' } }, [buildSvdPipelineTheorySvg()]),
      mathBlock(
        'SVD Factorization:          A = U · Σ · Vᵀ   (UᵀU = I_m , VᵀV = I_n , σ₁ ≥ σ₂ ≥ … ≥ σ_p ≥ 0)\n' +
        'Outer-Product Expansion:    A = Σ_{i=1}^{r} σ_i · u_i · v_iᵀ   where  A v_i = σ_i u_i ,  Aᵀ u_i = σ_i v_i\n' +
        'Norms & Condition Number:   ||A||₂ = σ₁  ,  ||A||_F = √(Σ σ_i²)  ,  κ₂(A) = σ₁ / σ_min\n' +
        'Eckart-Young-Mirsky (A_k):  min_{rank(B)≤k} ||A − B||₂ = σ_{k+1}  ,  ||A − A_k||_F = √(Σ_{i>k} σ_i²)\n' +
        'Moore-Penrose Pseudoinv:    A⁺ = V · Σ⁺ · Uᵀ   ⇒   x_LS = A⁺ b  (min-norm least-squares solution)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, bidiNodes('הערה נומרית (One-Sided Jacobi SVD): ')),
        'במקום לחשב את המטריצה ',
        mathInline('AᵀA'),
        ' (המכפילה בריבוע את מספר ההתניה ',
        mathInline('κ(AᵀA) = κ(A)²'),
        bidiNodes(' וגורמת לאובדן ספרות בערכים סינגולריים קטנים), MechLab מיישמת אלגוריתם יעקובי חד-צדדי הפועל ישירות על עמודות '),
        mathInline('A'),
        ' ושומר על דיוק מלא.',
      ]),
    ])
  );

  // Section 4: 2x2 Geometric Transformations
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('4. משמעות גיאומטרית של העתקות לינאריות 2×2')),
      h('p', {}, [
        'עמודות המטריצה ',
        mathInline('A = [a, b; c, d]'),
        ' הן התמונות המדויקות של וקטורי הבסיס ',
        mathInline('e₁ = [1,0]ᵀ ↦ [a,c]ᵀ'),
        ' ו-',
        mathInline('e₂ = [0,1]ᵀ ↦ [b,d]ᵀ'),
        '. הדטרמיננטה ',
        mathInline('det(A) = ad − bc'),
        ' היא ',
        h('strong', {}, 'גורם שינוי השטח המכוון'),
        ': שטח כל צורה במישור מוכפל ב-',
        mathInline('|det(A)|'),
        ', הסימן מציין שימור (',
        mathInline('> 0'),
        ') או היפוך (',
        mathInline('< 0'),
        ') של המגמה, ו-',
        mathInline('det(A) = 0'),
        ' משמעו קריסת המישור לישר או לראשית.',
      ]),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'טבלת סוגי העתקות לינאריות במישור 2×2' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'סוג ההעתקה'),
              h('th', { scope: 'col' }, 'מטריצה אופיינית'),
              h('th', { scope: 'col' }, mathInline('det(A)')),
              h('th', { scope: 'col' }, 'ערכים עצמיים והתנהגות גיאומטרית'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, ['סיבוב בזווית ', mathInline('θ')]),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[cosθ, −sinθ; sinθ, cosθ]'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '+1'),
              h('td', {}, [mathInline('λ = e^(±iθ)'), ' מרוכבים; שימור אורכים, זוויות ושטח (', mathInline('σ₁ = σ₂ = 1'), ')']),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('גזירה (Shear)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[1, k; 0, 1]'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '+1'),
              h('td', {}, [mathInline('λ = 1'), ' (פגומה: כיוון עצמי יחיד); משמרת שטח אך מותחת מעגל לאליפסה']),
            ]),
            h('tr', {}, [
              h('td', {}, 'שיקוף'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[0, 1; 1, 0]'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '−1'),
              h('td', {}, [mathInline('λ = +1'), ' (ציר השיקוף), ', mathInline('λ = −1'), ' (ניצב); הופכת מגמה']),
            ]),
            h('tr', {}, [
              h('td', {}, 'מתיחה סימטרית'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'A = Aᵀ'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'λ₁·λ₂'),
              h('td', {}, bidiNodes('צירי המתיחה העצמיים ניצבים ומתלכדים עם צירי ה-SVD')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('הטלה (דרגה 1)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'u·uᵀ / ||u||²'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '0'),
              h('td', {}, [mathInline('λ = 1, 0'), '; מכווצת את כל המישור לישר ', mathInline('span{u}')]),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  return wrap;
}
