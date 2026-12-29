/**
 * Dynamic printable SVG schematics for Module 4 (Linear Systems & Control):
 * - Open-loop & closed-loop transfer-function block diagrams with live polynomials
 * - PID closed-loop architecture schematic with live Kp, Ki, Kd & disturbance indicator
 * - Compact s-plane pole-zero summary schematic for the Step-by-Step tab
 */

import { formatNum } from '../../core/math.js';
import { tfFormat } from '../../core/control.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

function fmt(x, sigFigs = 3) {
  return formatNum(x, { sigFigs });
}

function truncatePoly(str, maxLen = 26) {
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

/**
 * Draw a transfer-function fraction box (numerator / divider line / denominator).
 */
function drawTfBlock(x, y, width, height, numStr, denStr, { stroke = 'var(--accent)', fill = 'var(--surface-elevated)', title = null } = {}) {
  const g = svgEl('g');
  g.appendChild(svgEl('rect', { x, y, width, height, rx: 6, fill, stroke, 'stroke-width': 2 }));
  if (title) {
    g.appendChild(
      svgEl('text', {
        x: x + width * 0.5,
        y: y - 6,
        fill: stroke,
        'text-anchor': 'middle',
        'font-size': 11,
        'font-weight': 700,
        'font-family': 'var(--font-mono)',
        direction: 'ltr',
      }, [title])
    );
  }
  const cx = x + width * 0.5;
  const cy = y + height * 0.5;
  const maxLen = Math.max(10, Math.floor((width - 16) / 6.8));
  g.appendChild(
    svgEl('text', {
      x: cx,
      y: cy - 6,
      fill: 'var(--text-primary)',
      'text-anchor': 'middle',
      'font-size': 11,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [truncatePoly(numStr, maxLen)])
  );
  g.appendChild(
    svgEl('line', {
      x1: x + 10,
      y1: cy + 1,
      x2: x + width - 10,
      y2: cy + 1,
      stroke: 'var(--plot-axis)',
      'stroke-width': 1.2,
    })
  );
  g.appendChild(
    svgEl('text', {
      x: cx,
      y: cy + 16,
      fill: 'var(--text-primary)',
      'text-anchor': 'middle',
      'font-size': 11,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [truncatePoly(denStr, maxLen)])
  );
  return g;
}

/**
 * Render an open-loop or unity-negative-feedback block diagram for G(s) (with optional gain K).
 */
export function renderBlockDiagramSvg({ tf, closedLoop = false, gainK = null } = {}) {
  const w = 540;
  const hgt = closedLoop ? 152 : 108;
  const svg = createSvg(w, hgt, {
    'aria-label': closedLoop ? 'דיאגרמת בלוקים בחוג סגור' : 'דיאגרמת בלוקים בחוג פתוח',
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const f = tfFormat(tf, 3);
  const yMid = closedLoop ? 56 : 56;

  if (!closedLoop) {
    svg.appendChild(drawArrow(36, yMid, 162, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(svgEl('text', { x: 96, y: yMid - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['U(s)']));
    svg.appendChild(drawTfBlock(162, yMid - 28, 216, 56, f.numStr, f.denStr, { stroke: 'var(--accent)', title: 'G(s)' }));
    svg.appendChild(drawArrow(378, yMid, 504, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(svgEl('text', { x: 442, y: yMid - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Y(s)']));
    return svg;
  }

  // Closed-loop with optional gain K block
  svg.appendChild(drawArrow(24, yMid, 94, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 56, y: yMid - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R(s)']));

  // Sum junction
  svg.appendChild(svgEl('circle', { cx: 108, cy: yMid, r: 13, fill: 'var(--surface)', stroke: 'var(--plot-axis)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 108, y: yMid + 4, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, ['Σ']));
  svg.appendChild(svgEl('text', { x: 88, y: yMid - 8, fill: 'var(--success)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['+']));
  svg.appendChild(svgEl('text', { x: 120, y: yMid + 26, fill: 'var(--danger)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['−']));

  if (gainK !== null && Number.isFinite(gainK)) {
    svg.appendChild(drawArrow(121, yMid, 162, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(svgEl('rect', { x: 162, y: yMid - 20, width: 66, height: 40, rx: 6, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
    svg.appendChild(svgEl('text', { x: 195, y: yMid + 4, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`K=${fmt(gainK)}`]));
    svg.appendChild(drawArrow(228, yMid, 260, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(drawTfBlock(260, yMid - 27, 192, 54, f.numStr, f.denStr, { stroke: 'var(--series-3)', title: 'G(s)' }));
  } else {
    svg.appendChild(drawArrow(121, yMid, 192, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(svgEl('text', { x: 156, y: yMid - 10, fill: 'var(--series-2)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['E(s)']));
    svg.appendChild(drawTfBlock(192, yMid - 27, 250, 54, f.numStr, f.denStr, { stroke: 'var(--series-3)', title: 'L(s)' }));
  }

  const outStart = gainK !== null ? 452 : 442;
  svg.appendChild(drawArrow(outStart, yMid, 520, yMid, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 498, y: yMid - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Y(s)']));

  // Unity feedback line
  const yFb = 122;
  svg.appendChild(svgEl('circle', { cx: 478, cy: yMid, r: 3.5, fill: 'var(--plot-axis)' }));
  svg.appendChild(svgEl('path', { d: `M 478,${yMid} L 478,${yFb} L 108,${yFb}`, fill: 'none', stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));
  svg.appendChild(drawArrow(108, yFb, 108, yMid + 14, { color: 'var(--plot-axis)', strokeWidth: 1.8, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 294, y: yFb - 6, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-sans)' }, ['משוב שלילי אחיד  H(s) = 1']));

  return svg;
}

/**
 * Render PID closed-loop architecture SVG with live Kp, Ki, Kd gains and optional disturbance.
 */
export function renderPidLoopSvg({ plant, Kp, Ki, Kd, disturbanceStep = 0 } = {}) {
  const w = 560;
  const hgt = 166;
  const svg = createSvg(w, hgt, { 'aria-label': 'דיאגרמת מערכת בקרת PID בחוג סגור' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const yMain = 66;
  const yFb = 138;
  const pFmt = tfFormat(plant, 3);

  svg.appendChild(drawArrow(20, yMain, 82, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 48, y: yMain - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['r(t)=1']));

  // Error summing node
  svg.appendChild(svgEl('circle', { cx: 95, cy: yMain, r: 13, fill: 'var(--surface)', stroke: 'var(--plot-axis)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 95, y: yMain + 4, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, ['Σ']));
  svg.appendChild(svgEl('text', { x: 77, y: yMain - 8, fill: 'var(--success)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['+']));
  svg.appendChild(svgEl('text', { x: 107, y: yMain + 25, fill: 'var(--danger)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, ['−']));

  // PID block
  svg.appendChild(drawArrow(108, yMain, 146, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 215, y: yMain - 35, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['C(s)']));
  svg.appendChild(svgEl('rect', { x: 146, y: yMain - 29, width: 138, height: 58, rx: 6, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 215, y: yMain - 11, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-sans)' }, ['בקר PID']));
  svg.appendChild(svgEl('text', { x: 215, y: yMain + 7, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`Kp=${fmt(Kp)}  Ki=${fmt(Ki)}`]));
  svg.appendChild(svgEl('text', { x: 215, y: yMain + 22, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`Kd=${fmt(Kd)}`]));

  // Control effort u(t) -> Disturbance -> Plant G(s)
  const hasDist = Math.abs(disturbanceStep) > 1e-9;
  if (hasDist) {
    svg.appendChild(drawArrow(284, yMain, 322, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(svgEl('text', { x: 303, y: yMain - 10, fill: 'var(--series-2)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['u(t)']));
    svg.appendChild(svgEl('circle', { cx: 334, cy: yMain, r: 11, fill: 'var(--surface)', stroke: 'var(--series-5)', 'stroke-width': 2 }));
    svg.appendChild(svgEl('text', { x: 334, y: yMain + 4, fill: 'var(--text-primary)', 'text-anchor': 'middle', direction: 'ltr', 'font-size': 11, 'font-weight': 700 }, ['+']));
    svg.appendChild(drawArrow(334, 16, 334, yMain - 11, { color: 'var(--series-5)', strokeWidth: 1.8, headSize: 6 }));
    svg.appendChild(svgEl('text', { x: 368, y: 24, fill: 'var(--series-5)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`d=${fmt(disturbanceStep)}`]));
    svg.appendChild(drawArrow(345, yMain, 368, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  } else {
    svg.appendChild(drawArrow(284, yMain, 368, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
    svg.appendChild(svgEl('text', { x: 326, y: yMain - 10, fill: 'var(--series-2)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['u(t)']));
  }

  svg.appendChild(drawTfBlock(368, yMain - 28, 134, 56, pFmt.numStr, pFmt.denStr, { stroke: 'var(--series-3)', title: 'G(s)' }));
  svg.appendChild(drawArrow(502, yMain, 548, yMain, { color: 'var(--plot-axis)', strokeWidth: 2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 534, y: yMain - 10, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['y(t)']));

  // Feedback path
  svg.appendChild(svgEl('circle', { cx: 518, cy: yMain, r: 3.5, fill: 'var(--plot-axis)' }));
  svg.appendChild(svgEl('path', { d: `M 518,${yMain} L 518,${yFb} L 95,${yFb}`, fill: 'none', stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));
  svg.appendChild(drawArrow(95, yFb, 95, yMain + 14, { color: 'var(--plot-axis)', strokeWidth: 1.8, headSize: 7 }));

  return svg;
}

/**
 * Compact printable s-plane pole-zero SVG summary for the Step-by-Step tab.
 */
export function renderPoleZeroSummarySvg({ poles = [], zeros = [], title = 'מפת קטבים (×) ואפסים (○) במישור s' } = {}) {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': title });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const pts = [...poles, ...zeros];
  const maxRe = Math.max(1.5, ...pts.map((p) => Math.abs(p.re)));
  const maxIm = Math.max(1.5, ...pts.map((p) => Math.abs(p.im)));
  const span = Math.max(maxRe, maxIm) * 1.3;

  const pad = { top: 26, right: 24, bottom: 24, left: 24 };
  const plotW = w - pad.left - pad.right;
  const plotH = hgt - pad.top - pad.bottom;
  // Equal scale with origin slightly right of center so LHP gets more breathing room
  const scale = Math.min(plotW / (span * 2.4), plotH / (span * 2));
  const ox = pad.left + plotW * 0.65;
  const oy = pad.top + plotH * 0.5;
  const sx = (re) => ox + re * scale;
  const sy = (im) => oy - im * scale;

  // Title
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 17, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, [title]));

  // Shaded RHP
  svg.appendChild(svgEl('rect', { x: ox, y: pad.top, width: w - pad.right - ox, height: plotH, fill: 'var(--danger-soft)', opacity: 0.55 }));

  // Axes
  svg.appendChild(svgEl('line', { x1: pad.left, y1: oy, x2: w - pad.right, y2: oy, stroke: 'var(--plot-axis)', 'stroke-width': 1.4 }));
  svg.appendChild(svgEl('line', { x1: ox, y1: pad.top, x2: ox, y2: pad.top + plotH, stroke: 'var(--plot-axis)', 'stroke-width': 1.4 }));
  svg.appendChild(svgEl('text', { x: w - pad.right - 4, y: oy - 5, fill: 'var(--text-muted)', 'text-anchor': 'end', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Re(s)']));
  svg.appendChild(svgEl('text', { x: ox + 6, y: pad.top + 11, fill: 'var(--text-muted)', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['jω']));

  // Zeros (rings)
  for (const z of zeros) {
    const px = sx(z.re);
    const py = sy(z.im);
    svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 5.5, fill: 'var(--plot-bg)', stroke: 'var(--series-3)', 'stroke-width': 2.2 }));
  }

  // Poles (crosses)
  for (const p of poles) {
    const px = sx(p.re);
    const py = sy(p.im);
    const col = p.re > 1e-8 ? 'var(--danger)' : Math.abs(p.re) <= 1e-8 ? 'var(--warning)' : 'var(--series-1)';
    svg.appendChild(svgEl('line', { x1: px - 5.5, y1: py - 5.5, x2: px + 5.5, y2: py + 5.5, stroke: col, 'stroke-width': 2.4 }));
    svg.appendChild(svgEl('line', { x1: px - 5.5, y1: py + 5.5, x2: px + 5.5, y2: py - 5.5, stroke: col, 'stroke-width': 2.4 }));
  }

  return svg;
}
