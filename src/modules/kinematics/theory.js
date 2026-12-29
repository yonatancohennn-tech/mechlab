/**
 * Hebrew Theory & Derivation tab for Module 3 (Particle & Rigid-Body Kinematics / Dynamics).
 * Covers:
 * 1. Normal-Tangential (n-t) coordinates, osculating circle & Newton's 2nd law (with derivation SVG)
 * 2. Polar (r-theta) coordinates, rotating basis derivatives & Coriolis acceleration (with SVG)
 * 3. Projectile motion: vacuum exact solution, elevated launch optimal angle, linear & quadratic drag
 * 4. Slider-crank mechanism: loop closure, exact velocity/acceleration & reciprocating inertia dynamics
 * 5. Planar 4-bar linkage: Grashof criterion table, Freudenstein loop closure, velocity/acceleration & transmission angle
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow, drawPinSupport } from '../../plot/svg.js';

function buildNTBasisSvg() {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'גזירת מערכת נורמל–משיק (n-t) ומעגל נושק ברדיוס ρ' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const cx = 255;
  const cy = 162;
  const R = 118;
  svg.appendChild(
    svgEl('circle', {
      cx,
      cy,
      r: R,
      fill: 'none',
      stroke: 'var(--plot-grid)',
      'stroke-width': 1.5,
      'stroke-dasharray': '5,4',
    })
  );

  svg.appendChild(
    svgEl('path', {
      d: 'M 75,135 Q 245,10 445,120',
      fill: 'none',
      stroke: 'var(--accent)',
      'stroke-width': 2.6,
    })
  );

  svg.appendChild(svgEl('circle', { cx, cy, r: 3.5, fill: 'var(--text-muted)' }));
  svg.appendChild(
    svgEl('text', { x: cx + 8, y: cy + 5, fill: 'var(--text-muted)', 'text-anchor': 'end', direction: 'rtl', 'font-size': 11, 'font-family': 'var(--font-sans)' }, ['מרכז העקמומיות C'])
  );

  const px = 215;
  const py = 52;
  svg.appendChild(svgEl('line', { x1: px, y1: py, x2: cx, y2: cy, stroke: 'var(--plot-axis)', 'stroke-width': 1.3, 'stroke-dasharray': '4,3' }));
  svg.appendChild(svgEl('text', { x: 243, y: 112, fill: 'var(--text-secondary)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['ρ']));

  svg.appendChild(drawArrow(px, py, px + 76, py - 24, { color: 'var(--series-1)', strokeWidth: 2.4, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: px + 80, y: py - 28, fill: 'var(--series-1)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_t , a_t = v̇']));

  const dx = cx - px;
  const dy = cy - py;
  const len = Math.hypot(dx, dy);
  const nx = (dx / len) * 62;
  const ny = (dy / len) * 62;
  svg.appendChild(drawArrow(px, py, px + nx, py + ny, { color: 'var(--series-2)', strokeWidth: 2.4, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: px + nx - 10, y: py + ny + 16, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_n , a_n = v²/ρ']));

  svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 5.5, fill: 'var(--accent)', stroke: 'var(--plot-bg)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: px - 14, y: py - 10, fill: 'var(--text-primary)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['P']));

  svg.appendChild(svgEl('text', { x: 422, y: 48, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['de_t / dt = (v/ρ)·e_n']));
  svg.appendChild(svgEl('text', { x: 422, y: 68, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['ds = ρ·dθ']));

  return svg;
}

function buildPolarBasisSvg() {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'מערכת קואורדינטות פולארית (r, θ) ווקטורי בסיס מסתובבים e_r, e_θ' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const ox = 110;
  const oy = 148;
  svg.appendChild(drawArrow(ox, oy, ox + 210, oy, { color: 'var(--plot-axis)', strokeWidth: 1.4, headSize: 6 }));
  svg.appendChild(drawArrow(ox, oy, ox, oy - 122, { color: 'var(--plot-axis)', strokeWidth: 1.4, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: ox + 215, y: oy + 4, fill: 'var(--text-muted)', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['x']));
  svg.appendChild(svgEl('text', { x: ox - 12, y: oy - 118, fill: 'var(--text-muted)', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['y']));

  const ang = (34 * Math.PI) / 180;
  const rLen = 140;
  const px = ox + rLen * Math.cos(ang);
  const py = oy - rLen * Math.sin(ang);
  const armEndX = ox + 178 * Math.cos(ang);
  const armEndY = oy - 178 * Math.sin(ang);

  svg.appendChild(svgEl('line', { x1: ox, y1: oy, x2: armEndX, y2: armEndY, stroke: 'var(--accent)', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.28 }));
  svg.appendChild(svgEl('line', { x1: ox, y1: oy, x2: px, y2: py, stroke: 'var(--accent)', 'stroke-width': 2.2 }));

  svg.appendChild(svgEl('path', { d: `M ${ox + 42},${oy} A 42,42 0 0,0 ${ox + 42 * Math.cos(ang)},${oy - 42 * Math.sin(ang)}`, fill: 'none', stroke: 'var(--series-3)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: ox + 52, y: oy - 12, fill: 'var(--series-3)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['θ(t)']));

  const erX = 54 * Math.cos(ang);
  const erY = -54 * Math.sin(ang);
  const etX = -54 * Math.sin(ang);
  const etY = -54 * Math.cos(ang);
  svg.appendChild(drawArrow(px, py, px + erX, py + erY, { color: 'var(--series-1)', strokeWidth: 2.4, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: px + erX + 6, y: py + erY + 3, fill: 'var(--series-1)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_r (ṙ, r̈−rθ̇²)']));

  svg.appendChild(drawArrow(px, py, px + etX, py + etY, { color: 'var(--series-2)', strokeWidth: 2.4, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: px + etX - 6, y: py + etY - 4, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_θ (rθ̇, rθ̈+2ṙθ̇)']));

  svg.appendChild(svgEl('circle', { cx: ox, cy: oy, r: 4.5, fill: 'var(--plot-bg)', stroke: 'var(--text-primary)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 5.5, fill: 'var(--series-2)', stroke: 'var(--plot-bg)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: ox + 58, y: oy - 48, fill: 'var(--accent)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['r(t)']));

  svg.appendChild(svgEl('text', { x: 422, y: 118, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['ė_r = +θ̇·e_θ']));
  svg.appendChild(svgEl('text', { x: 422, y: 138, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['ė_θ = −θ̇·e_r']));
  svg.appendChild(svgEl('text', { x: 422, y: 160, fill: 'var(--series-2)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['a_cor = 2·ṙ·θ̇·e_θ']));

  return svg;
}

function buildFourBarVectorLoopSvg() {
  const w = 520;
  const hgt = 195;
  const svg = createSvg(w, hgt, { 'aria-label': 'סגירת לולאה וקטורית במנגנון ארבעה מוטות r₂ + r₃ = r₁ + r₄' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const o2 = { x: 110, y: 145 };
  const o4 = { x: 375, y: 145 };
  const A = { x: 162, y: 58 };
  const B = { x: 332, y: 42 };

  svg.appendChild(svgEl('line', { x1: o2.x, y1: o2.y, x2: o4.x, y2: o4.y, stroke: 'var(--plot-axis)', 'stroke-width': 2, 'stroke-dasharray': '6,4' }));
  svg.appendChild(drawPinSupport(o2.x, o2.y, 13));
  svg.appendChild(drawPinSupport(o4.x, o4.y, 13));

  svg.appendChild(drawArrow(o2.x, o2.y, A.x, A.y, { color: 'var(--series-1)', strokeWidth: 3.2, headSize: 8 }));
  svg.appendChild(drawArrow(A.x, A.y, B.x, B.y, { color: 'var(--series-3)', strokeWidth: 3.2, headSize: 8 }));
  svg.appendChild(drawArrow(o4.x, o4.y, B.x, B.y, { color: 'var(--series-2)', strokeWidth: 3.2, headSize: 8 }));

  for (const pt of [A, B]) {
    svg.appendChild(svgEl('circle', { cx: pt.x, cy: pt.y, r: 5, fill: 'var(--plot-bg)', stroke: 'var(--text-primary)', 'stroke-width': 2.2 }));
  }

  svg.appendChild(svgEl('text', { x: o2.x - 18, y: o2.y + 4, fill: 'var(--text-primary)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['O₂']));
  svg.appendChild(svgEl('text', { x: o4.x + 12, y: o4.y + 4, fill: 'var(--text-primary)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['O₄']));
  svg.appendChild(svgEl('text', { x: A.x - 14, y: A.y - 6, fill: 'var(--text-primary)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A']));
  svg.appendChild(svgEl('text', { x: B.x + 10, y: B.y - 6, fill: 'var(--text-primary)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['B']));

  svg.appendChild(svgEl('text', { x: 242, y: 162, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-family': 'var(--font-sans)' }, ['r₁ (בסיס L₁)']));
  svg.appendChild(svgEl('text', { x: 128, y: 98, fill: 'var(--series-1)', 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['L₂ (θ₂)']));
  svg.appendChild(svgEl('text', { x: 246, y: 38, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-sans)' }, ['L₃ (טלטל, θ₃)']));
  svg.appendChild(svgEl('text', { x: 368, y: 95, fill: 'var(--series-2)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['L₄ (θ₄)']));
  svg.appendChild(svgEl('text', { x: 306, y: 66, fill: 'var(--series-4)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['μ']));
  svg.appendChild(svgEl('text', { x: 445, y: 182, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['r₂ + r₃ = r₁ + r₄']));

  return svg;
}

export function renderKinematicsTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('1. קינמטיקה ודינמיקה במערכת נורמל–משיק (n-t)')),
      h('p', {}, [
        'כאשר מסלול החלקיק ידוע, נוח להצמיד לחלקיק מערכת צירים מקומית הנעה עמו: וקטור יחידה משיקי ',
        mathInline('e_t'),
        ' בכיוון המהירות, ווקטור יחידה נורמלי ',
        mathInline('e_n'),
        ' המצביע תמיד אל מרכז העקמומיות ',
        mathInline('C'),
        ' (רדיוס העקמומיות ',
        mathInline('ρ = 1/κ'),
        '). לאורך קשת אינפיניטסימלית ',
        mathInline('ds = ρ·dθ'),
        ' כיוון המשיק מסתובב ב-',
        mathInline('de_t = dθ·e_n'),
        ', ולכן ',
        mathInline('ė_t = (v/ρ)·e_n'),
        '. גזירת המהירות ',
        mathInline('v = v·e_t'),
        ' מניבה:',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildNTBasisSvg()]),
      mathBlock(
        'v = v · e_t\n' +
        'a = dv/dt = v̇·e_t + v·ė_t = (v̇)·e_t + (v² / ρ)·e_n   |   |a| = √(a_t² + a_n²)\n' +
        'Curvature of y(x):  ρ = [1 + (y′)²]^(3/2) / |y″|     |     Parametric:  ρ = (ẋ² + ẏ²)^(3/2) / |ẋÿ − ẏẍ|\n' +
        'Newton\'s 2nd Law:   ΣF_t = m·v̇ ,   ΣF_n = m·v²/ρ ,   Power P = F_t · v'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'תובנה פיזיקלית: '),
        'הרכיב הנורמלי ',
        mathInline('a_n = v²/ρ ≥ 0'),
        ' אינו מבצע עבודה (הוא ניצב למהירות) ואחראי אך ורק לשינוי כיוון התנועה, בעוד ',
        mathInline('a_t = v̇'),
        ' משנה את גודל המהירות ואת האנרגיה הקינטית.',
      ]),
    ])
  );

  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('2. קואורדינטות פולאריות (r-θ) ותאוצת קוריוליס')),
      h('p', {}, [
        'במנגנוני זרוע מסתובבת, מכ״ם או עוקב זיז מתארים את מיקום החלקיק על-ידי המרחק הרדיאלי ',
        mathInline('r(t)'),
        ' והזווית ',
        mathInline('θ(t)'),
        ': ',
        mathInline('r = r·e_r'),
        '. מכיוון שווקטורי היחידה ',
        mathInline('e_r = (cosθ, sinθ)'),
        ' ו-',
        mathInline('e_θ = (−sinθ, cosθ)'),
        ' מסתובבים בקצב ',
        mathInline('θ̇'),
        ', מתקיים ',
        mathInline('ė_r = θ̇·e_θ'),
        ' ו-',
        mathInline('ė_θ = −θ̇·e_r'),
        '. שתי גזירות עוקבות נותנות:',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildPolarBasisSvg()]),
      mathBlock(
        'v = ṙ·e_r + (r·θ̇)·e_θ\n' +
        'a = (r̈ − r·θ̇²)·e_r + (r·θ̈ + 2·ṙ·θ̇)·e_θ\n' +
        'Kinetics:  ΣF_r = m(r̈ − rθ̇²) ,   ΣF_θ = m(rθ̈ + 2ṙθ̇) ,   M_O = r·F_θ = d(m·r²·θ̇)/dt'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'מקור איבר קוריוליס '),
        mathInline('2·ṙ·θ̇·e_θ'),
        ': חצי אחד (',
        mathInline('ṙ·θ̇'),
        ') נובע משינוי כיוון המהירות הרדיאלית ',
        mathInline('ṙ·e_r'),
        ' עקב סיבוב הזרוע, והחצי השני נובע משינוי המהירות המשיקית ',
        mathInline('r·θ̇'),
        ' עקב יציאת החלקיק לרדיוס גדול יותר. בכוח מרכזי טהור (',
        mathInline('F_θ = 0'),
        ') מתקבל שימור תנע זוויתי ',
        mathInline('r²·θ̇ = const'),
        ' (חוק קפלר השני).',
      ]),
    ])
  );

  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '3. תנועה בליסטית (ואקום, גרר לינארי וגרר ריבועי)'),
      h('p', {}, [
        'בהזנחת התנגדות האוויר התנועה מתפרקת לשני צירים בלתי תלויים: מהירות קבועה בציר ',
        mathInline('x'),
        ' ותאוצה קבועה ',
        mathInline('a_y = −g'),
        ' בציר ',
        mathInline('y'),
        '. הוספת גרר לינארי ',
        mathInline('F_d = −c·v'),
        ' או ריבועי ',
        mathInline('F_d = −k·|v|·v'),
        ' שוברת את הסימטריה, מקצרת את הטווח ויוצרת מהירות סופית ',
        mathInline('v_t'),
        ':',
      ]),
      mathBlock(
        'Vacuum (y₀ ≥ 0):  x(t) = v₀cosθ·t ,  y(t) = y₀ + v₀sinθ·t − ½gt²\n' +
        'Level ground (y₀=0):  T = 2v₀sinθ / g ,   R = v₀²sin(2θ) / g ,   H = v₀²sin²θ / (2g)\n' +
        'Elevated optimal angle:  θ_opt = arcsin(v₀ / √(2(v₀² + g·y₀))) ≤ 45°\n' +
        'Linear drag (γ = c/m, v_t = g/γ):  x(t) = (v_x0/γ)(1−e^(−γt)) ,  y(t) = y₀ + ((v_y0+v_t)/γ)(1−e^(−γt)) − v_t·t\n' +
        'Quadratic drag (v_t = √(mg/k)):    m·v̇ = m·g − k·|v − v_w|·(v − v_w)   [solved via adaptive RK45]'
      ),
    ])
  );

  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('4. מנגנון ארכובה–בוכנה (Slider-Crank) ודינמיקה מחזורית')),
      h('p', {}, [
        'ארכובה באורך ',
        mathInline('r'),
        ' המסתובבת בזווית ',
        mathInline('θ'),
        ' מחוברת לטלטל באורך ',
        mathInline('l > r + |e|'),
        ' המניע בוכנה לאורך קו אופקי ',
        mathInline('y = e'),
        '. מהיטל הלולאה הסגורה בציר האנכי והאופקי מתקבלות משוואות המיקום, המהירות והתאוצה המדויקות:',
      ]),
      mathBlock(
        'sin(β) = (r·sinθ − e) / l  ,   x_p(θ) = r·cosθ + √(l² − (r·sinθ − e)²)\n' +
        'ω₃ = −β̇ = −(r·ω·cosθ)/(l·cosβ)  ,   ẋ_p = −r·ω·sin(θ + β) / cos(β)\n' +
        'ẍ_p = −rα·sinθ − rω²·cosθ − lβ̈·sinβ − lβ̇²·cosβ\n' +
        'Inline dead centers (e=0, α=0, λ=r/l):  ẍ_TDC = −rω²(1 + λ) ,   ẍ_BDC = +rω²(1 − λ)\n' +
        'Reciprocating dynamics (virtual work):  T_crank = (m_p·ẍ_p − F_ext)·(dx_p/dθ)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        'שימו לב כי בנקודה המתה העליונה (',
        mathInline('TDC, θ = 0°'),
        ') תאוצת הבוכנה גדולה יותר בערכה המוחלט מאשר בנקודה המתה התחתונה (',
        mathInline('BDC, θ = 180°'),
        ') עקב ההרמוניה השנייה הפרופורציונית ליחס ',
        mathInline('λ = r/l'),
        '.',
      ]),
    ])
  );

  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('5. מנגנון ארבעה מוטות (4-Bar Linkage), גראשהוף ופרוידנשטיין')),
      h('p', {}, [
        'מנגנון ארבעה מוטות מישורי בעל בסיס ',
        mathInline('L₁'),
        ', מוט כניסה ',
        mathInline('L₂'),
        ', טלטל ',
        mathInline('L₃'),
        ' ומוט מוצא ',
        mathInline('L₄'),
        ' מקיים את משוואת סגירת הלולאה הווקטורית ',
        mathInline('r₂ + r₃ = r₁ + r₄'),
        '. בידוד ',
        mathInline('θ₃'),
        ' והעלאה בריבוע מניבים את משוואת פרוידנשטיין, וגזירה בזמן מניבה את מערכת המהירויות והתאוצות:',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildFourBarVectorLoopSvg()]),
      mathBlock(
        'Vector Loop:   L₂·e^(iθ₂) + L₃·e^(iθ₃) = L₁ + L₄·e^(iθ₄)\n' +
        'Freudenstein:  K₁·cosθ₄ − K₂·cosθ₂ + K₃ = cos(θ₂ − θ₄)   (K₁=L₁/L₂, K₂=L₁/L₄, K₃=(L₁²+L₂²−L₃²+L₄²)/(2L₂L₄))\n' +
        'Velocities:    ω₃ = L₂ω₂·sin(θ₄−θ₂) / [L₃·sin(θ₃−θ₄)]  ,   ω₄ = L₂ω₂·sin(θ₃−θ₂) / [L₄·sin(θ₃−θ₄)]\n' +
        'Transmission:  cos(μ) = (L₃² + L₄² − d²) / (2·L₃·L₄)   (recommended engineering range: 40° ≤ μ ≤ 140°)'
      ),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'סיווג גראשהוף למנגנון ארבעה מוטות' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, ['תנאי גראשהוף (', mathInline('s ≤ p ≤ q ≤ l'), ')']),
              h('th', { scope: 'col' }, ['מיקום המוט הקצר ביותר ', mathInline('s')]),
              h('th', { scope: 'col' }, 'סוג המנגנון'),
              h('th', { scope: 'col' }, 'אופי התנועה'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', { className: 'ltr num', dir: 'ltr' }, 's + l < p + q'),
              h('td', {}, ['מוט הכניסה ', mathInline('L₂')]),
              h('td', {}, bidiNodes('ארכובה–נדנדה (Crank-Rocker)')),
              h('td', {}, [mathInline('L₂'), ' מסתובב ', mathInline('360°'), ', ', mathInline('L₄'), ' מתנדנד']),
            ]),
            h('tr', {}, [
              h('td', { className: 'ltr num', dir: 'ltr' }, 's + l < p + q'),
              h('td', {}, ['מוט הבסיס ', mathInline('L₁')]),
              h('td', {}, bidiNodes('ארכובה כפולה (Double-Crank)')),
              h('td', {}, [mathInline('L₂'), ' וגם ', mathInline('L₄'), ' משלימים ', mathInline('360°')]),
            ]),
            h('tr', {}, [
              h('td', { className: 'ltr num', dir: 'ltr' }, 's + l < p + q'),
              h('td', {}, ['הטלטל ', mathInline('L₃')]),
              h('td', {}, bidiNodes('נדנדה כפולה (Double-Rocker)')),
              h('td', {}, ['הטלטל ', mathInline('L₃'), ' מסתובב ', mathInline('360°'), '; ', mathInline('L₂, L₄'), ' מתנדנדים']),
            ]),
            h('tr', {}, [
              h('td', { className: 'ltr num', dir: 'ltr' }, 's + l = p + q'),
              h('td', {}, 'כל מוט (כולל מקבילית)'),
              h('td', {}, bidiNodes('נקודת שינוי (Change-Point)')),
              h('td', {}, 'כל המוטות מתלכדים פעמיים במחזור'),
            ]),
            h('tr', {}, [
              h('td', { className: 'ltr num', dir: 'ltr' }, 's + l > p + q'),
              h('td', {}, '—'),
              h('td', {}, bidiNodes('לא-גראשהוף (Triple-Rocker)')),
              h('td', {}, 'אף מוט אינו משלים סיבוב מלא'),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  return wrap;
}
