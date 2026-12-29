/**
 * Crisp offline SVG schematics and gauges for Module 8 (Exam Mode & Printable Formula Sheet).
 * All diagrams use semantic CSS variables so they render cleanly in light mode, dark mode,
 * and monochrome A4 print output.
 */

import { createSvg, svgEl, drawArrow, drawPinSupport, drawRollerSupport } from '../../plot/svg.js';
import { clamp, formatNum } from '../../core/math.js';
import { EXAM_MODULE_META, PASS_THRESHOLD_PCT } from '../../core/exam.js';

const MODULE_SERIES_COLORS = {
  beams: 'var(--series-1)',
  stress: 'var(--series-2)',
  kinematics: 'var(--series-3)',
  control: 'var(--series-4)',
  complex: 'var(--series-5)',
  linalg: 'var(--series-6)',
  bits: 'var(--accent)',
};

/**
 * Horizontal stacked allocation preview bar before starting an exam.
 */
export function renderExamBlueprintSvg(allocation, moduleIds) {
  const w = 560;
  const hgt = 78;
  const svg = createSvg(w, hgt, { 'aria-label': 'התפלגות שאלות המבחן לפי מודולים' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const total = moduleIds.reduce((sum, id) => sum + (allocation[id] || 0), 0);
  if (total <= 0) return svg;

  const padX = 14;
  const barW = w - 2 * padX;
  const barY = 14;
  const barH = 26;
  let curX = padX;

  for (const id of moduleIds) {
    const count = allocation[id] || 0;
    if (count <= 0) continue;
    const segW = (count / total) * barW;
    const color = MODULE_SERIES_COLORS[id] || 'var(--accent)';
    const meta = EXAM_MODULE_META[id];

    svg.appendChild(
      svgEl('rect', {
        x: curX,
        y: barY,
        width: Math.max(2, segW - 1.5),
        height: barH,
        rx: 3,
        fill: color,
        opacity: 0.88,
      })
    );
    if (segW >= 34) {
      svg.appendChild(
        svgEl(
          'text',
          {
            x: curX + segW / 2,
            y: barY + 17,
            fill: 'var(--accent-ink)',
            'text-anchor': 'middle',
            'font-size': 11,
            'font-weight': 700,
            'font-family': 'var(--font-mono)',
            direction: 'ltr',
          },
          [`${count}`]
        )
      );
    }
    if (meta && segW >= 46) {
      svg.appendChild(
        svgEl(
          'text',
          {
            x: curX + segW / 2,
            y: barY + barH + 18,
            fill: 'var(--text-secondary)',
            'text-anchor': 'middle',
            'font-size': 10,
            'font-weight': 600,
          },
          [meta.shortTitle]
        )
      );
    }
    curX += segW;
  }

  return svg;
}

/**
 * Semicircular SVG gauge (0..100%) with 55% pass-gate marker tick.
 */
export function renderScoreGaugeSvg(scorePct, { title = 'ציון סופי', subtitle = '', passGate = PASS_THRESHOLD_PCT } = {}) {
  const w = 230;
  const hgt = 138;
  const svg = createSvg(w, hgt, {
    'aria-label': `${title}: ${formatNum(scorePct, { sigFigs: 3 })}%${subtitle ? ` — ${subtitle}` : ''}`,
  });
  const cx = w / 2;
  const cy = 104;
  const r = 74;
  const pct = clamp(Number.isFinite(scorePct) ? scorePct : 0, 0, 100);

  const ptAt = (p) => {
    const ang = Math.PI - (p / 100) * Math.PI;
    return { x: cx + r * Math.cos(ang), y: cy - r * Math.sin(ang) };
  };

  // Track background semicircle
  svg.appendChild(
    svgEl('path', {
      d: `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`,
      fill: 'none',
      stroke: 'var(--surface-subtle)',
      'stroke-width': 14,
      'stroke-linecap': 'round',
    })
  );

  // Active score arc
  const strokeColor =
    pct >= 80
      ? 'var(--success)'
      : pct >= passGate
        ? 'var(--accent)'
        : 'var(--danger)';

  if (pct > 0.5) {
    const end = ptAt(pct);
    svg.appendChild(
      svgEl('path', {
        d: `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
        fill: 'none',
        stroke: strokeColor,
        'stroke-width': 14,
        'stroke-linecap': 'round',
      })
    );
  }

  // Pass gate tick mark
  const passAng = Math.PI - (passGate / 100) * Math.PI;
  svg.appendChild(
    svgEl('line', {
      x1: (cx + (r - 11) * Math.cos(passAng)).toFixed(1),
      y1: (cy - (r - 11) * Math.sin(passAng)).toFixed(1),
      x2: (cx + (r + 11) * Math.cos(passAng)).toFixed(1),
      y2: (cy - (r + 11) * Math.sin(passAng)).toFixed(1),
      stroke: 'var(--warning)',
      'stroke-width': 2.2,
    })
  );

  svg.appendChild(
    svgEl(
      'text',
      {
        x: cx,
        y: cy - 16,
        fill: 'var(--text-primary)',
        'text-anchor': 'middle',
        'font-size': 26,
        'font-weight': 800,
        'font-family': 'var(--font-mono)',
        direction: 'ltr',
      },
      [`${formatNum(pct, { sigFigs: 3 })}%`]
    )
  );
  svg.appendChild(
    svgEl(
      'text',
      {
        x: cx,
        y: cy + 6,
        fill: 'var(--text-secondary)',
        'text-anchor': 'middle',
        'font-size': 11,
        'font-weight': 700,
      },
      [title]
    )
  );
  if (subtitle) {
    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx,
          y: cy + 23,
          fill: strokeColor,
          'text-anchor': 'middle',
          'font-size': 11,
          'font-weight': 700,
        },
        [subtitle]
      )
    );
  }

  return svg;
}

/**
 * Compact print-safe vector mini-diagrams for the Printable Formula Sheet (one per module 1–7).
 */
export function renderFormulaMiniDiagram(moduleId) {
  const w = 320;
  const hgt = 92;
  const modTitle = (EXAM_MODULE_META[moduleId] && EXAM_MODULE_META[moduleId].title) || moduleId;
  const svg = createSvg(w, hgt, { 'aria-label': `תרשים עזר — ${modTitle}` });
  svg.appendChild(svgEl('rect', { x: 0.5, y: 0.5, width: w - 1, height: hgt - 1, rx: 5, fill: 'var(--plot-bg)', stroke: 'var(--border)', 'stroke-width': 1 }));

  if (moduleId === 'beams') {
    // Simply supported beam with UDL + positive internal V/M cut sign convention
    svg.appendChild(svgEl('rect', { x: 24, y: 46, width: 120, height: 8, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.5 }));
    svg.appendChild(drawPinSupport(24, 54, 14));
    svg.appendChild(drawRollerSupport(144, 54, 14));
    for (let x = 32; x <= 136; x += 26) {
      svg.appendChild(drawArrow(x, 22, x, 44, { color: 'var(--series-2)', strokeWidth: 1.3, headSize: 5 }));
    }
    svg.appendChild(svgEl('line', { x1: 32, y1: 22, x2: 136, y2: 22, stroke: 'var(--series-2)', 'stroke-width': 1.3 }));
    svg.appendChild(svgEl('text', { x: 84, y: 15, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['q(x) ↓']));

    // Cut element sign convention (right half)
    svg.appendChild(svgEl('rect', { x: 204, y: 36, width: 64, height: 24, fill: 'var(--surface-elevated)', stroke: 'var(--text-primary)', 'stroke-width': 1.5 }));
    svg.appendChild(drawArrow(274, 34, 274, 62, { color: 'var(--series-2)', strokeWidth: 1.5, headSize: 5 }));
    svg.appendChild(drawArrow(198, 62, 198, 34, { color: 'var(--series-2)', strokeWidth: 1.5, headSize: 5 }));
    svg.appendChild(svgEl('text', { x: 288, y: 52, fill: 'var(--series-2)', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['+V']));
    svg.appendChild(svgEl('text', { x: 236, y: 52, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['+M ⌣']));
    svg.appendChild(svgEl('text', { x: 236, y: 80, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 8.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dV/dx = −q , dM/dx = V']));
    return svg;
  }

  if (moduleId === 'stress') {
    // Mohr's circle schematic
    const cx = 148;
    const cy = 48;
    const r = 30;
    svg.appendChild(svgEl('line', { x1: 42, y1: cy, x2: 268, y2: cy, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));
    svg.appendChild(svgEl('line', { x1: 98, y1: 10, x2: 98, y2: 84, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));
    svg.appendChild(svgEl('circle', { cx, cy, r, fill: 'var(--accent-soft)', 'fill-opacity': 0.35, stroke: 'var(--accent)', 'stroke-width': 1.8 }));
    svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: cx + 22, y2: cy - 20, stroke: 'var(--series-2)', 'stroke-width': 1.6 }));
    svg.appendChild(svgEl('circle', { cx: cx + r, cy, r: 2.8, fill: 'var(--success)' }));
    svg.appendChild(svgEl('circle', { cx: cx - r, cy, r: 2.8, fill: 'var(--danger)' }));
    svg.appendChild(svgEl('text', { x: 262, y: cy - 5, fill: 'var(--text-primary)', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ']));
    svg.appendChild(svgEl('text', { x: 86, y: 18, fill: 'var(--text-primary)', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['τ']));
    svg.appendChild(svgEl('text', { x: cx + r + 5, y: cy + 12, fill: 'var(--success)', 'text-anchor': 'start', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₁']));
    svg.appendChild(svgEl('text', { x: cx - r - 5, y: cy + 12, fill: 'var(--danger)', 'text-anchor': 'end', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₂']));
    svg.appendChild(svgEl('text', { x: cx + 10, y: cy - 12, fill: 'var(--series-2)', 'font-size': 9, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R']));
    svg.appendChild(svgEl('text', { x: 245, y: 24, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 8.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['2θ_p1']));
    return svg;
  }

  if (moduleId === 'kinematics') {
    // Left: curved path n-t; Right: polar r-theta
    svg.appendChild(svgEl('path', { d: 'M 22 72 Q 78 12 142 54', fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2 }));
    svg.appendChild(svgEl('circle', { cx: 82, cy: 36, r: 3.5, fill: 'var(--text-primary)' }));
    svg.appendChild(drawArrow(82, 36, 122, 34, { color: 'var(--success)', strokeWidth: 1.6, headSize: 5 }));
    svg.appendChild(drawArrow(82, 36, 84, 72, { color: 'var(--series-2)', strokeWidth: 1.6, headSize: 5 }));
    svg.appendChild(svgEl('text', { x: 125, y: 31, fill: 'var(--success)', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_t (v̇)']));
    svg.appendChild(svgEl('text', { x: 90, y: 74, fill: 'var(--series-2)', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_n (v²/ρ)']));

    // Polar
    svg.appendChild(svgEl('line', { x1: 196, y1: 74, x2: 266, y2: 34, stroke: 'var(--plot-axis)', 'stroke-width': 1.4, 'stroke-dasharray': '3,2' }));
    svg.appendChild(drawArrow(266, 34, 296, 17, { color: 'var(--accent)', strokeWidth: 1.6, headSize: 5 }));
    svg.appendChild(drawArrow(266, 34, 249, 10, { color: 'var(--series-4)', strokeWidth: 1.6, headSize: 5 }));
    svg.appendChild(svgEl('text', { x: 298, y: 20, fill: 'var(--accent)', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_r']));
    svg.appendChild(svgEl('text', { x: 244, y: 14, fill: 'var(--series-4)', 'text-anchor': 'end', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['e_θ (2ṙθ̇)']));
    return svg;
  }

  if (moduleId === 'control') {
    // Classic negative unity feedback loop
    svg.appendChild(drawArrow(12, 36, 48, 36, { color: 'var(--text-primary)', strokeWidth: 1.4, headSize: 5 }));
    svg.appendChild(svgEl('circle', { cx: 58, cy: 36, r: 9, fill: 'var(--surface-elevated)', stroke: 'var(--text-primary)', 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('text', { x: 58, y: 40, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)' }, ['Σ']));
    svg.appendChild(drawArrow(67, 36, 98, 36, { color: 'var(--text-primary)', strokeWidth: 1.4, headSize: 5 }));
    svg.appendChild(svgEl('rect', { x: 98, y: 22, width: 58, height: 28, rx: 4, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('text', { x: 127, y: 40, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['C(s)']));
    svg.appendChild(drawArrow(156, 36, 186, 36, { color: 'var(--text-primary)', strokeWidth: 1.4, headSize: 5 }));
    svg.appendChild(svgEl('rect', { x: 186, y: 22, width: 62, height: 28, rx: 4, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('text', { x: 217, y: 40, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['G(s)']));
    svg.appendChild(drawArrow(248, 36, 304, 36, { color: 'var(--text-primary)', strokeWidth: 1.4, headSize: 5 }));
    svg.appendChild(svgEl('path', { d: 'M 274 36 L 274 72 L 58 72 L 58 46', fill: 'none', stroke: 'var(--plot-axis)', 'stroke-width': 1.4 }));
    svg.appendChild(svgEl('text', { x: 20, y: 28, fill: 'var(--text-secondary)', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R(s)']));
    svg.appendChild(svgEl('text', { x: 282, y: 28, fill: 'var(--text-secondary)', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Y(s)']));
    svg.appendChild(svgEl('text', { x: 66, y: 60, fill: 'var(--danger)', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['−']));
    svg.appendChild(svgEl('text', { x: 166, y: 84, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 8.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['T(s) = C(s)G(s) / (1 + C(s)G(s))']));
    return svg;
  }

  if (moduleId === 'complex') {
    // Closed CCW contour enclosing two poles + one outside
    const cx = 148;
    const cy = 48;
    svg.appendChild(svgEl('line', { x1: 30, y1: cy, x2: 290, y2: cy, stroke: 'var(--plot-axis)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('line', { x1: cx, y1: 10, x2: cx, y2: 84, stroke: 'var(--plot-axis)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('ellipse', { cx, cy, rx: 66, ry: 31, fill: 'var(--accent-soft)', 'fill-opacity': 0.28, stroke: 'var(--accent)', 'stroke-width': 1.8 }));
    // Poles inside
    for (const [px, py, lbl] of [[cx - 26, cy - 8, 'z₁'], [cx + 22, cy + 10, 'z₂']]) {
      svg.appendChild(svgEl('line', { x1: px - 4, y1: py - 4, x2: px + 4, y2: py + 4, stroke: 'var(--danger)', 'stroke-width': 1.8 }));
      svg.appendChild(svgEl('line', { x1: px - 4, y1: py + 4, x2: px + 4, y2: py - 4, stroke: 'var(--danger)', 'stroke-width': 1.8 }));
      svg.appendChild(svgEl('text', { x: px + 6, y: py - 3, fill: 'var(--danger)', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [lbl]));
    }
    svg.appendChild(svgEl('text', { x: cx + 70, y: 24, fill: 'var(--accent)', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['γ (CCW)']));
    svg.appendChild(svgEl('text', { x: 256, y: 78, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 8.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['2πi·ΣRes']));
    return svg;
  }

  if (moduleId === 'linalg') {
    // Unit circle -> SVD ellipse (A = U Sigma V^T)
    svg.appendChild(svgEl('circle', { cx: 68, cy: 46, r: 24, fill: 'none', stroke: 'var(--plot-axis)', 'stroke-width': 1.5, 'stroke-dasharray': '3,2' }));
    svg.appendChild(drawArrow(68, 46, 92, 46, { color: 'var(--accent)', strokeWidth: 1.5, headSize: 5 }));
    svg.appendChild(drawArrow(68, 46, 68, 22, { color: 'var(--success)', strokeWidth: 1.5, headSize: 5 }));
    svg.appendChild(drawArrow(112, 46, 152, 46, { color: 'var(--text-primary)', strokeWidth: 1.6, headSize: 6 }));
    svg.appendChild(svgEl('text', { x: 132, y: 38, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A = UΣVᵀ']));
    svg.appendChild(svgEl('ellipse', { cx: 232, cy: 46, rx: 46, ry: 20, transform: 'rotate(-20 232 46)', fill: 'var(--accent-soft)', 'fill-opacity': 0.35, stroke: 'var(--accent)', 'stroke-width': 1.8 }));
    svg.appendChild(drawArrow(232, 46, 274, 31, { color: 'var(--series-2)', strokeWidth: 1.6, headSize: 5 }));
    svg.appendChild(drawArrow(232, 46, 225, 28, { color: 'var(--success)', strokeWidth: 1.6, headSize: 5 }));
    svg.appendChild(svgEl('text', { x: 277, y: 29, fill: 'var(--series-2)', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₁u₁']));
    svg.appendChild(svgEl('text', { x: 200, y: 24, fill: 'var(--success)', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['σ₂u₂']));
    return svg;
  }

  // bits: IEEE-754 32-bit field layout
  svg.appendChild(svgEl('rect', { x: 14, y: 22, width: 34, height: 32, rx: 4, fill: 'var(--danger-soft)', stroke: 'var(--danger)', 'stroke-width': 1.5 }));
  svg.appendChild(svgEl('text', { x: 31, y: 42, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['S (1)']));
  svg.appendChild(svgEl('rect', { x: 54, y: 22, width: 88, height: 32, rx: 4, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.5 }));
  svg.appendChild(svgEl('text', { x: 98, y: 42, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Exp E (8)']));
  svg.appendChild(svgEl('rect', { x: 148, y: 22, width: 158, height: 32, rx: 4, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 1.5 }));
  svg.appendChild(svgEl('text', { x: 227, y: 42, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Mantissa M (23 bits)']));
  svg.appendChild(svgEl('text', { x: 160, y: 74, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 9, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['IEEE-754 Single: (−1)^S · (1 + M/2²³) · 2^(E−127)']));
  return svg;
}
