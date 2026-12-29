/**
 * Hebrew Theory & Derivation tab for Module 5 (Complex Analysis — אנליזה מרוכבת).
 * Covers:
 * 1. Analytic functions, Cauchy-Riemann equations, harmonic conjugates & 2D potential flow
 * 2. Conformal mappings: angle preservation, magnification |f'(z)|, Möbius & Joukowsky airfoil
 * 3. Isolated singularities (Removable, Pole of order m, Essential) & Residue formulas
 * 4. Cauchy's Integral Theorem, Integral Formula, Residue Theorem & real improper/trig integrals
 * 5. Laurent series in annuli, geometric-series expansion method & Cauchy coefficient integral
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

function buildConformalTheorySvg() {
  const w = 560;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'איור שמירת זוויות והגדלה מקומית בהעתקה קונפורמית w = f(z)' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Left panel: z-plane
  const zx = 128;
  const zy = 104;
  svg.appendChild(svgEl('rect', { x: 18, y: 14, width: 215, height: 162, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
  svg.appendChild(svgEl('text', { x: 125, y: 31, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['מישור המקור (מישור z)']));
  svg.appendChild(svgEl('line', { x1: 34, y1: zy, x2: 218, y2: zy, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: zx, y1: 42, x2: zx, y2: 166, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));

  // Orthogonal curves in z-plane meeting at z0 = (zx, zy)
  svg.appendChild(svgEl('line', { x1: zx - 62, y1: zy, x2: zx + 62, y2: zy, stroke: 'var(--series-1)', 'stroke-width': 2.2 }));
  svg.appendChild(svgEl('line', { x1: zx, y1: zy - 48, x2: zx, y2: zy + 48, stroke: 'var(--series-2)', 'stroke-width': 2.2 }));
  // Right-angle square marker
  svg.appendChild(svgEl('path', { d: `M ${zx + 12},${zy} L ${zx + 12},${zy - 12} L ${zx},${zy - 12}`, fill: 'none', stroke: 'var(--series-3)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('circle', { cx: zx, cy: zy, r: 4.5, fill: 'var(--accent)' }));
  svg.appendChild(svgEl('text', { x: zx - 26, y: zy + 18, fill: 'var(--text-primary)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['z₀']));
  svg.appendChild(svgEl('text', { x: zx + 18, y: zy - 16, fill: 'var(--series-3)', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['90°']));

  // Mapping arrow
  svg.appendChild(drawArrow(244, 96, 314, 96, { color: 'var(--accent)', strokeWidth: 2.2, headSize: 8 }));
  svg.appendChild(svgEl('text', { x: 279, y: 82, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['w = f(z)']));
  svg.appendChild(svgEl('text', { x: 279, y: 118, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['f′(z₀) ≠ 0']));

  // Right panel: w-plane (rotated by phi = 34 deg and curved)
  const wx = 434;
  const wy = 104;
  svg.appendChild(svgEl('rect', { x: 326, y: 14, width: 215, height: 162, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
  svg.appendChild(svgEl('text', { x: 434, y: 31, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['מישור התמונה (מישור w)']));

  // Rotated curved orthogonal images
  const phi = (34 * Math.PI) / 180;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  // Tangent 1 along (c, -s), Tangent 2 along (-s, -c)
  svg.appendChild(svgEl('path', {
    d: `M ${wx - 64 * c},${wy + 64 * s + 10} Q ${wx},${wy} ${wx + 64 * c},${wy - 64 * s + 10}`,
    fill: 'none',
    stroke: 'var(--series-1)',
    'stroke-width': 2.2,
  }));
  svg.appendChild(svgEl('path', {
    d: `M ${wx + 48 * s - 8},${wy + 48 * c} Q ${wx},${wy} ${wx - 48 * s - 8},${wy - 48 * c}`,
    fill: 'none',
    stroke: 'var(--series-2)',
    'stroke-width': 2.2,
  }));
  // Rotated right-angle marker
  const sz = 13;
  const p1x = wx + sz * c;
  const p1y = wy - sz * s;
  const p2x = wx + sz * (c - s);
  const p2y = wy - sz * (s + c);
  const p3x = wx - sz * s;
  const p3y = wy - sz * c;
  svg.appendChild(svgEl('path', { d: `M ${p1x.toFixed(1)},${p1y.toFixed(1)} L ${p2x.toFixed(1)},${p2y.toFixed(1)} L ${p3x.toFixed(1)},${p3y.toFixed(1)}`, fill: 'none', stroke: 'var(--series-3)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('circle', { cx: wx, cy: wy, r: 4.5, fill: 'var(--accent)' }));
  svg.appendChild(svgEl('text', { x: wx + 18, y: wy + 22, fill: 'var(--text-primary)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['w₀ = f(z₀)']));
  svg.appendChild(svgEl('text', { x: 534, y: 54, fill: 'var(--series-3)', 'text-anchor': 'start', direction: 'rtl', 'font-size': 10.5, 'font-weight': 700 }, ['90° (נשמרת!)']));
  svg.appendChild(svgEl('text', { x: 434, y: 166, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5 }, ['הגדלה |f′(z₀)| • סיבוב arg f′(z₀)']));

  return svg;
}

function buildContourTheorySvg() {
  const w = 560;
  const hgt = 194;
  const svg = createSvg(w, hgt, { 'aria-label': 'איור משפט השארית של קושי ומסלול חצי מעגל עליון' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Left: General closed contour with inside and outside poles
  svg.appendChild(svgEl('rect', { x: 14, y: 12, width: 256, height: 170, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
  svg.appendChild(svgEl('text', { x: 142, y: 29, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700 }, ['משפט השארית: ∮ f(z) dz = 2πi Σ Res']));
  svg.appendChild(svgEl('ellipse', { cx: 126, cy: 108, rx: 78, ry: 50, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2.2 }));
  // CCW arrow on top of ellipse
  svg.appendChild(svgEl('polygon', { points: '122,58 134,53 133,64', fill: 'var(--accent)' }));
  svg.appendChild(svgEl('text', { x: 64, y: 66, fill: 'var(--accent)', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['γ (+)']));

  // Inside poles
  for (const [px, py, lbl] of [[96, 106, 'z₁'], [152, 114, 'z₂']]) {
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py - 5, x2: px + 5, y2: py + 5, stroke: 'var(--danger)', 'stroke-width': 2.4 }));
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py + 5, x2: px + 5, y2: py - 5, stroke: 'var(--danger)', 'stroke-width': 2.4 }));
    svg.appendChild(svgEl('text', { x: px, y: py - 9, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [lbl]));
  }
  // Outside pole
  svg.appendChild(svgEl('line', { x1: 230, y1: 86, x2: 240, y2: 96, stroke: 'var(--text-muted)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('line', { x1: 230, y1: 96, x2: 240, y2: 86, stroke: 'var(--text-muted)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 235, y: 78, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5 }, ['z₃ (בחוץ)']));

  // Right: Upper half-plane semicircle for improper real integrals
  const ox = 418;
  const oy = 148;
  const r = 82;
  svg.appendChild(svgEl('rect', { x: 288, y: 12, width: 258, height: 170, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
  svg.appendChild(svgEl('text', { x: 418, y: 29, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['חצי מעגל עליון (אינטגרלים ממשיים)']));
  svg.appendChild(svgEl('line', { x1: 308, y1: oy, x2: 528, y2: oy, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: ox, y1: 42, x2: ox, y2: 174, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('path', {
    d: `M ${ox - r},${oy} L ${ox + r},${oy} A ${r},${r} 0 0,0 ${ox - r},${oy} Z`,
    fill: 'var(--accent-soft)',
    stroke: 'var(--series-3)',
    'stroke-width': 2.2,
  }));
  // Pole in UHP
  svg.appendChild(svgEl('line', { x1: ox - 5, y1: oy - 48, x2: ox + 5, y2: oy - 38, stroke: 'var(--danger)', 'stroke-width': 2.4 }));
  svg.appendChild(svgEl('line', { x1: ox - 5, y1: oy - 38, x2: ox + 5, y2: oy - 48, stroke: 'var(--danger)', 'stroke-width': 2.4 }));
  svg.appendChild(svgEl('text', { x: ox + 12, y: oy - 40, fill: 'var(--danger)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['z = ia']));
  svg.appendChild(svgEl('text', { x: ox - r - 4, y: oy + 16, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['−R']));
  svg.appendChild(svgEl('text', { x: ox + r + 4, y: oy + 16, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['+R']));
  svg.appendChild(svgEl('text', { x: ox + 66, y: oy - 64, fill: 'var(--series-3)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['C_R → 0']));

  return svg;
}

function buildAnnulusTheorySvg() {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'איור טבעת התכנסות לטור לורן R1 < |z - z0| < R2' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const cx = 155;
  const cy = 98;
  const r1 = 36;
  const r2 = 76;
  const rho = 56;

  // Outer disk & inner cutout (annulus)
  svg.appendChild(svgEl('circle', { cx, cy, r: r2, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.8, 'stroke-dasharray': '5,4' }));
  svg.appendChild(svgEl('circle', { cx, cy, r: r1, fill: 'var(--plot-bg)', stroke: 'var(--accent)', 'stroke-width': 1.8, 'stroke-dasharray': '5,4' }));
  // Cauchy circle rho inside annulus
  svg.appendChild(svgEl('circle', { cx, cy, r: rho, fill: 'none', stroke: 'var(--series-2)', 'stroke-width': 2 }));
  // Center z0
  svg.appendChild(svgEl('circle', { cx, cy, r: 4, fill: 'var(--text-primary)' }));
  svg.appendChild(svgEl('text', { x: cx + 7, y: cy + 4, fill: 'var(--text-primary)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['z₀']));

  // Singularity on inner boundary (r1) and outer boundary (r2)
  for (const [px, py, lbl] of [[cx + r1, cy, 'z₁'], [cx - r2, cy, 'z₂']]) {
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py - 5, x2: px + 5, y2: py + 5, stroke: 'var(--danger)', 'stroke-width': 2.3 }));
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py + 5, x2: px + 5, y2: py - 5, stroke: 'var(--danger)', 'stroke-width': 2.3 }));
    svg.appendChild(svgEl('text', { x: px, y: py - 9, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [lbl]));
  }

  // Radius labels
  svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: cx, y2: cy - r1, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('text', { x: cx + 5, y: cy - 18, fill: 'var(--text-muted)', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R₁']));
  svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: cx + r2 * 0.707, y2: cy - r2 * 0.707, stroke: 'var(--accent)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('text', { x: cx + 44, y: cy - 42, fill: 'var(--accent)', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R₂']));
  svg.appendChild(svgEl('text', { x: 24, y: 174, fill: 'var(--series-2)', 'text-anchor': 'start', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['|z−z₀| = ρ']));

  // Explanatory labels on right (explicit RTL anchor at right margin so text stays clear of the annulus)
  svg.appendChild(svgEl('text', { x: 506, y: 58, fill: 'var(--text-primary)', 'text-anchor': 'start', direction: 'rtl', 'font-size': 12, 'font-weight': 700 }, ['טבעת התכנסות אנליטית:']));
  svg.appendChild(svgEl('text', { x: 506, y: 80, fill: 'var(--accent)', 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R₁ < |z − z₀| < R₂']));
  svg.appendChild(svgEl('text', { x: 506, y: 108, fill: 'var(--text-secondary)', 'text-anchor': 'start', direction: 'rtl', 'font-size': 11 }, ['• n ≥ 0: חלק אנליטי (טיילור)']));
  svg.appendChild(svgEl('text', { x: 506, y: 128, fill: 'var(--text-secondary)', 'text-anchor': 'start', direction: 'rtl', 'font-size': 11 }, ['• n < 0: חלק עיקרי (חזקות שליליות)']));
  svg.appendChild(svgEl('text', { x: 506, y: 148, fill: 'var(--series-2)', 'text-anchor': 'start', direction: 'rtl', 'font-size': 11, 'font-weight': 700 }, ['• a₋₁: השארית (Residue) בתוך ρ']));

  return svg;
}

export function renderComplexTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Analytic Functions & Cauchy-Riemann
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '1. פונקציות אנליטיות, משוואות קושי–רימן וזרימה פוטנציאלית'),
      h('p', {}, [
        'פונקציה מרוכבת ',
        mathInline('f(z) = u(x,y) + i·v(x,y)'),
        ' היא ',
        h('strong', {}, 'אנליטית (הולומורפית)'),
        ' בתחום אם הנגזרת המרוכבת ',
        mathInline('f′(z) = lim_{Δz→0} [f(z+Δz) − f(z)] / Δz'),
        ' קיימת בכל נקודה בתחום — באופן בלתי תלוי בכיוון ההתקרבות ',
        mathInline('Δz → 0'),
        '. השוואת ההתקרבות לאורך הציר הממשי ולאורך הציר המדומה מניבה את ',
        h('strong', {}, bidiNodes('משוואות קושי–רימן (Cauchy-Riemann)')),
        ':',
      ]),
      mathBlock(
        '∂u/∂x = ∂v/∂y     ,     ∂u/∂y = −∂v/∂x\n' +
        'Complex derivative:  f′(z) = u_x + i·v_x = v_y − i·u_y\n' +
        'Harmonicity:         ∇²u = u_xx + u_yy = 0   ,   ∇²v = v_xx + v_yy = 0'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'קשר ישיר להנדסת מכונות: '),
        bidiNodes('בזרימה דו-ממדית אי-דחיסה ולא-רוטציונית (Potential Flow) ובהולכת חום מתמדת, הפוטנציאל המרוכב '),
        mathInline('Ω(z) = Φ(x,y) + i·Ψ(x,y)'),
        ' הוא אנליטי: קווי שווה-פוטנציאל (',
        mathInline('Φ = const'),
        ') וקווי הזרם (',
        mathInline('Ψ = const'),
        ') אורתוגונליים זה לזה ומקיימים את משוואת לפלס ',
        mathInline('∇²Φ = ∇²Ψ = 0'),
        '.',
      ]),
    ])
  );

  // Section 2: Conformal Mappings
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('2. העתקות קונפורמיות (Conformal Mappings) והעתקת ז׳וקובסקי')),
      h('p', {}, [
        'אם ',
        mathInline('f(z)'),
        ' אנליטית ב-',
        mathInline('z₀'),
        ' ומקיימת ',
        mathInline('f′(z₀) ≠ 0'),
        ', אז בקירוב לינארי ',
        mathInline('Δw ≈ f′(z₀)·Δz = |f′(z₀)|·e^(i·arg f′(z₀))·Δz'),
        '. מכאן נובע שההעתקה ',
        h('strong', {}, 'שומרת על זוויות ומגמה'),
        ' בין עקומים נחתכים, מגדילה אורכים אינפיניטסימליים פי ',
        mathInline('|f′(z₀)|'),
        ', שטחים פי ',
        mathInline('J = |f′(z₀)|²'),
        ' ומסובבת כיוונים בזווית ',
        mathInline('arg f′(z₀)'),
        ':',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildConformalTheorySvg()]),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'טבלת העתקות קונפורמיות נפוצות' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'העתקה'),
              h('th', { scope: 'col' }, 'נוסחה'),
              h('th', { scope: 'col' }, 'נקודות קריטיות'),
              h('th', { scope: 'col' }, 'פעולה גיאומטרית / שימוש הנדסי'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, 'ריבוע'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'w = z²'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'z = 0'),
              h('td', {}, bidiNodes('מכפיל זוויות בראשית; ממפה את הרביע הראשון לחצי המישור העליון (זרימה בפינה 90°)')),
            ]),
            h('tr', {}, [
              h('td', {}, 'היפוך'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'w = 1 / z'),
              h('td', {}, [mathInline('z = 0'), ' (קוטב)']),
              h('td', {}, 'ממפה מעגלים וישרים למעגלים וישרים; מחליף פנים וחוץ של מעגל היחידה'),
            ]),
            h('tr', {}, [
              h('td', {}, 'אקספוננט'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'w = e^z'),
              h('td', {}, 'אין'),
              h('td', {}, ['ממפה פס אופקי ', mathInline('−π < y ≤ π'), ' לכל ', mathInline('ℂ\\{0}'), '; רשת קרטזית ← פולארית']),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('מביוס (Bilinear)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'w = (az+b)/(cz+d)'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'ad − bc ≠ 0'),
              h('td', {}, ['קיילי ', mathInline('(z−i)/(z+i)'), ': ממפה את חצי המישור העליון לעיגול היחידה ', mathInline('|w| < 1')]),
            ]),
            h('tr', {}, [
              h('td', {}, 'ז׳וקובסקי'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'w = z + c²/z'),
              h('td', { className: 'ltr num', dir: 'ltr' }, 'z = ±c'),
              h('td', {}, ['ממפה ', mathInline('|z| = c'), ' לקטע ', mathInline('[−2c, 2c]'), bidiNodes(', ומעגל מוסט לפרופיל כנף אווירודינמי (Airfoil)')]),
            ]),
          ]),
        ]),
      ]),
    ])
  );

  // Section 3: Singularities & Residues
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('3. מיון נקודות סינגולריות מבודדות וחישוב שאריות (Residues)')),
      h('p', {}, [
        'אם ',
        mathInline('f(z)'),
        ' אנליטית בעיגול מנוקב ',
        mathInline('0 < |z − z₀| < R'),
        ', ניתן לסווג את הסינגולריות ב-',
        mathInline('z₀'),
        ' לפי החלק העיקרי (החזקות השליליות) של טור לורן שלה סביב ',
        mathInline('z₀'),
        ':',
      ]),
      h('ul', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)' } }, [
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, bidiNodes('סליקה (Removable): ')),
          'אין כלל חזקות שליליות (',
          mathInline('a_n = 0 ∀n < 0'),
          '). קיים גבול סופי ',
          mathInline('lim_{z→z₀} f(z) = a₀'),
          ' ומתקיים ',
          mathInline('Res(f, z₀) = 0'),
          '. דוגמה: ',
          mathInline('sin(z)/z'),
          ' ב-',
          mathInline('z = 0'),
          '.',
        ]),
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, bidiNodes('קוטב מסדר m (Pole of order m): ')),
          'מספר סופי של חזקות שליליות, כאשר ',
          mathInline('a_{-m} ≠ 0'),
          ' ו-',
          mathInline('a_n = 0'),
          ' לכל ',
          mathInline('n < −m'),
          '. דוגמה: ',
          mathInline('e^z / z³'),
          bidiNodes(' (קוטב מסדר 3 בראשית).'),
        ]),
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, bidiNodes('עיקרית (Essential): ')),
          'אינסוף חזקות שליליות שונות מאפס (משפט קזוראטי–ויירשטראס: התמונה צפופה בכל ',
          mathInline('ℂ'),
          '). דוגמה: ',
          mathInline('e^(1/z)'),
          ' ב-',
          mathInline('z = 0'),
          '.',
        ]),
      ]),
      mathBlock(
        'Definition:         Res(f, z₀) = a_{-1} = (1 / 2πi) ∮_{|z−z₀|=r} f(z) dz\n' +
        'Simple pole (m=1):  Res(f, z₀) = lim_{z→z₀} (z − z₀)·f(z)   |   for P/Q:  Res = P(z₀) / Q′(z₀)\n' +
        'Pole of order m:    Res(f, z₀) = [1 / (m − 1)!] · lim_{z→z₀} d^(m−1)/dz^(m−1) [(z − z₀)^m · f(z)]\n' +
        'Example e^z/z³:     (1/2!) · d²/dz²(e^z)|_{z=0} = e⁰ / 2 = 1/2'
      ),
    ])
  );

  // Section 4: Cauchy Residue Theorem & Contour Integrals
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '4. משפט קושי, משפט השארית ויישום לאינטגרלים ממשיים'),
      h('p', {}, [
        'אם ',
        mathInline('f(z)'),
        ' אנליטית על מסלול סגור פשוט ',
        mathInline('γ'),
        ' (במגמה חיובית נגד כיוון השעון) ובתוכו, למעט מספר סופי של סינגולריות מבודדות ',
        mathInline('z₁, …, z_N'),
        ' בתוך המסלול, אז:',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildContourTheorySvg()]),
      mathBlock(
        'Cauchy-Goursat Theorem (no poles inside):    ∮_γ f(z) dz = 0\n' +
        'Cauchy Integral Formula:                     f^(n)(z₀) = [n! / (2πi)] ∮_γ f(z) / (z − z₀)^(n+1) dz\n' +
        'Cauchy Residue Theorem:                      ∮_γ f(z) dz = 2πi · Σ_{z_k inside γ} W(γ, z_k) · Res(f, z_k)\n' +
        'Real Improper Integral (UHP semicircle):     ∫_{-∞}^{∞} f(x) dx = 2πi · Σ_{Im(z_k)>0} Res(f, z_k)\n' +
        'Real Trig Integral (z = e^(iθ), |z|=1):      ∫_0^{2π} dθ / (a + b·cos θ) = 2π / √(a² − b²)   (a > |b|)\n' +
        'Jordan Lemma (ω > 0):                        ∫_{-∞}^{∞} cos(ωx)/(x² + a²) dx = (π/a)·e^(−ωa)'
      ),
    ])
  );

  // Section 5: Laurent Series in Annuli
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('5. פיתוח טורי לורן באזורי טבעת (Annuli)')),
      h('p', {}, [
        'טור לורן מכליל את טור טיילור לאזורים טבעתיים ',
        mathInline('R₁ < |z − z₀| < R₂'),
        ' שבהם ',
        mathInline('f(z)'),
        ' אנליטית (אף שעשויות להיות סינגולריות בתוך ',
        mathInline('|z − z₀| ≤ R₁'),
        ' או מחוץ ל-',
        mathInline('|z − z₀| ≥ R₂'),
        '). הפיתוח ',
        h('strong', {}, 'יחיד'),
        ' בכל טבעת, אך משתנה באופן מהותי כשעוברים מטבעת אחת לאחרת!',
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildAnnulusTheorySvg()]),
      mathBlock(
        'f(z) = Σ_{n = −∞}^{∞} a_n (z − z₀)^n   ,   R₁ < |z − z₀| < R₂\n' +
        'a_n  = (1 / 2πi) ∮_{|z−z₀|=ρ} f(z) / (z − z₀)^(n+1) dz      (R₁ < ρ < R₂)\n' +
        'Geometric series building blocks:\n' +
        '  |z| < |a|:   1 / (z − a) = −(1/a) · Σ_{n=0}^{∞} (z/a)^n       (Taylor — positive powers)\n' +
        '  |z| > |a|:   1 / (z − a) =  (1/z) · Σ_{n=0}^{∞} (a/z)^n       (Principal — negative powers)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'דוגמת מבחן קלאסית: '),
        'עבור ',
        mathInline('f(z) = 1/[(z−1)(z−2)] = 1/(z−2) − 1/(z−1)'),
        ' סביב ',
        mathInline('z₀ = 0'),
        ': בעיגול ',
        mathInline('|z| < 1'),
        ' שני השברים מתפתחים לחזקות חיוביות (טור טיילור); בטבעת ',
        mathInline('1 < |z| < 2'),
        ' השבר ',
        mathInline('1/(z−1)'),
        ' נותן חזקות שליליות ו-',
        mathInline('1/(z−2)'),
        ' נותן חזקות חיוביות; ובחוץ ',
        mathInline('|z| > 2'),
        ' שני השברים נותנים חזקות שליליות בלבד (',
        mathInline('a_{-1} = 0'),
        ').',
      ]),
    ])
  );

  return wrap;
}
