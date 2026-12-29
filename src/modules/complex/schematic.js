/**
 * Dynamic printable SVG schematics for Module 5 (Complex Analysis):
 * - Conformal local angle-preservation & magnification schematic at probe point z0
 * - Contour & enclosed-poles vector summary for Step-by-Step tab
 * - Laurent convergence annulus schematic around center z0
 */

import { formatNum } from '../../core/math.js';
import { cAbs, cSub } from '../../core/complex.js';
import { formatComplexI } from '../../core/complex-analysis.js';
import { createSvg, svgEl, drawArrow, svgPolylinePath } from '../../plot/svg.js';

function fmt(x, sigFigs = 3) {
  return formatNum(x, { sigFigs });
}

/**
 * Vector schematic illustrating local orthogonality preservation & rotation arg(f'(z0)) at probe point z0.
 */
export function renderConformalAngleSvg({ z0, evalRes, mapFormula = 'w = f(z)' } = {}) {
  const w = 520;
  const hgt = 176;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים שמירת זוויות מקומית בהעתקה קונפורמית' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const zx = 112;
  const zy = 92;
  const wx = 406;
  const wy = 92;
  const L = 42;

  // Source orthogonal unit vectors e_x, e_y at z0
  svg.appendChild(svgEl('text', { x: zx, y: 24, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`z₀ = ${formatComplexI(z0, 3)}`]));
  svg.appendChild(drawArrow(zx, zy, zx + L, zy, { color: 'var(--series-1)', strokeWidth: 2.3, headSize: 7 }));
  svg.appendChild(drawArrow(zx, zy, zx, zy - L, { color: 'var(--series-2)', strokeWidth: 2.3, headSize: 7 }));
  svg.appendChild(svgEl('path', { d: `M ${zx + 11},${zy} L ${zx + 11},${zy - 11} L ${zx},${zy - 11}`, fill: 'none', stroke: 'var(--series-3)', 'stroke-width': 1.6 }));
  svg.appendChild(svgEl('circle', { cx: zx, cy: zy, r: 4, fill: 'var(--accent)' }));
  svg.appendChild(svgEl('text', { x: zx + L + 6, y: zy + 4, fill: 'var(--series-1)', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dx']));
  svg.appendChild(svgEl('text', { x: zx - 4, y: zy - L - 6, fill: 'var(--series-2)', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['i·dy']));

  // Center arrow with formula & scale/rotation
  svg.appendChild(drawArrow(196, 86, 316, 86, { color: 'var(--accent)', strokeWidth: 2.2, headSize: 8 }));
  svg.appendChild(svgEl('text', { x: 256, y: 72, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [mapFormula]));
  if (evalRes && evalRes.valid) {
    svg.appendChild(svgEl('text', { x: 256, y: 108, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`|f′|=${fmt(evalRes.scaleFactor)} , ∠=${fmt(evalRes.rotationDeg)}°`]));
  }

  // Image vectors rotated by arg(f'(z0)) and scaled (clamped nicely for visual clarity)
  if (evalRes && evalRes.valid && evalRes.isConformal) {
    const rot = evalRes.rotationRad;
    const lenImg = Math.max(22, Math.min(42, L * Math.pow(evalRes.scaleFactor, 0.35)));
    const u1x = Math.cos(rot);
    const u1y = -Math.sin(rot); // canvas/SVG y points downward
    const u2x = -Math.sin(rot);
    const u2y = -Math.cos(rot);

    svg.appendChild(svgEl('text', { x: wx, y: 24, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`w₀ = ${formatComplexI(evalRes.w, 3)}`]));
    svg.appendChild(drawArrow(wx, wy, wx + lenImg * u1x, wy + lenImg * u1y, { color: 'var(--series-1)', strokeWidth: 2.3, headSize: 7 }));
    svg.appendChild(drawArrow(wx, wy, wx + lenImg * u2x, wy + lenImg * u2y, { color: 'var(--series-2)', strokeWidth: 2.3, headSize: 7 }));
    const sq = 11;
    const p1x = wx + sq * u1x;
    const p1y = wy + sq * u1y;
    const p2x = wx + sq * (u1x + u2x);
    const p2y = wy + sq * (u1y + u2y);
    const p3x = wx + sq * u2x;
    const p3y = wy + sq * u2y;
    svg.appendChild(svgEl('path', {
      d: `M ${p1x.toFixed(1)},${p1y.toFixed(1)} L ${p2x.toFixed(1)},${p2y.toFixed(1)} L ${p3x.toFixed(1)},${p3y.toFixed(1)}`,
      fill: 'none',
      stroke: 'var(--series-3)',
      'stroke-width': 1.6,
    }));
    svg.appendChild(svgEl('circle', { cx: wx, cy: wy, r: 4, fill: 'var(--accent)' }));
    svg.appendChild(svgEl('text', { x: wx, y: 166, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700 }, ['זווית 90° נשמרת (קונפורמית)']));
  } else {
    svg.appendChild(svgEl('text', { x: wx, y: wy + 4, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['נקודה לא קונפורמית / סינגולרית']));
  }

  return svg;
}

/**
 * Compact printable z-plane contour & singularities SVG summary.
 */
export function renderContourSchematicSvg(res) {
  const w = 520;
  const hgt = 198;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים מסלול אינטגרציה סגור וקטבים במישור המרוכב' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const allPts = [
    ...res.contourPoints,
    ...res.insidePoles.map((p) => p.z0),
    ...res.outsidePoles.map((p) => p.z0),
    ...res.boundaryPoles.map((p) => p.z0),
  ];
  let maxSpan = 1.5;
  for (const p of allPts) {
    if (Number.isFinite(p.re)) maxSpan = Math.max(maxSpan, Math.abs(p.re));
    if (Number.isFinite(p.im)) maxSpan = Math.max(maxSpan, Math.abs(p.im));
  }
  maxSpan *= 1.3;

  const pad = { top: 26, right: 24, bottom: 20, left: 24 };
  const plotW = w - pad.left - pad.right;
  const plotH = hgt - pad.top - pad.bottom;
  const scale = Math.min(plotW / (2 * maxSpan), plotH / (2 * maxSpan));
  const ox = pad.left + plotW * 0.5;
  const oy = pad.top + plotH * 0.5;
  const sx = (re) => ox + re * scale;
  const sy = (im) => oy - im * scale;

  svg.appendChild(svgEl('text', { x: w * 0.5, y: 17, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [`מסלול γ: ${res.contour.label}`]));

  // Axes
  svg.appendChild(svgEl('line', { x1: pad.left, y1: oy, x2: w - pad.right, y2: oy, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: ox, y1: pad.top, x2: ox, y2: pad.top + plotH, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));

  // Contour path
  const d = svgPolylinePath(res.contourPoints.map((p) => p.re), res.contourPoints.map((p) => p.im), sx, sy);
  if (d) {
    svg.appendChild(svgEl('path', { d: `${d} Z`, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2.2 }));
  }

  // Draw singularities
  const drawPole = (p, color, label) => {
    const px = sx(p.z0.re);
    const py = sy(p.z0.im);
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py - 5, x2: px + 5, y2: py + 5, stroke: color, 'stroke-width': 2.3 }));
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py + 5, x2: px + 5, y2: py - 5, stroke: color, 'stroke-width': 2.3 }));
    const nearRight = px > w - pad.right - 52;
    const lx = nearRight ? Math.max(pad.left + 8, px - 7) : Math.min(w - pad.right - 8, px + 7);
    const ly = Math.max(pad.top + 12, Math.min(hgt - 8, py - 6));
    svg.appendChild(svgEl('text', {
      x: lx,
      y: ly,
      fill: color,
      'text-anchor': nearRight ? 'end' : 'start',
      'font-size': 10,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [label]));
  };

  for (const p of res.outsidePoles) drawPole(p, 'var(--text-muted)', formatComplexI(p.z0, 2));
  for (const p of res.insidePoles) drawPole(p, 'var(--danger)', `${formatComplexI(p.z0, 2)}`);
  for (const p of res.boundaryPoles) drawPole(p, 'var(--warning)', `${formatComplexI(p.z0, 2)} (!)`);

  return svg;
}

/**
 * Compact printable Laurent annulus SVG summary around expansion center z0.
 */
export function renderAnnulusSchematicSvg(res) {
  const w = 520;
  const hgt = 198;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים טבעת התכנסות לטור לורן' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const { z0, activeAnnulus, series, singularities } = res;
  const maxDist = Math.max(
    1.5,
    series.rho * 1.4,
    Number.isFinite(activeAnnulus.rOut) ? activeAnnulus.rOut * 1.35 : activeAnnulus.rIn * 2.1,
    ...singularities.map((s) => cAbs(cSub(s.z0, z0)) * 1.25)
  );

  const pad = { top: 26, right: 24, bottom: 20, left: 24 };
  const plotW = w - pad.left - pad.right;
  const plotH = hgt - pad.top - pad.bottom;
  const scale = Math.min(plotW / (2 * maxDist), plotH / (2 * maxDist));
  const cx = pad.left + plotW * 0.5;
  const cy = pad.top + plotH * 0.5;
  const sx = (re) => cx + (re - z0.re) * scale;
  const sy = (im) => cy - (im - z0.im) * scale;

  const annulusText = activeAnnulus.kindHe
    ? `טבעת התכנסות: ${activeAnnulus.mathLabel || activeAnnulus.label} (${activeAnnulus.kindHe})`
    : `טבעת התכנסות: ${activeAnnulus.mathLabel || activeAnnulus.label}`;
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 17, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [annulusText]));

  const rOuterPx = Number.isFinite(activeAnnulus.rOut) ? activeAnnulus.rOut * scale : Math.max(plotW, plotH);
  const rInnerPx = activeAnnulus.rIn * scale;

  // Clipped annulus region
  svg.appendChild(svgEl('circle', { cx, cy, r: Math.min(rOuterPx, plotH * 0.48), fill: 'var(--accent-soft)', stroke: Number.isFinite(activeAnnulus.rOut) ? 'var(--accent)' : 'none', 'stroke-width': 1.6, 'stroke-dasharray': '5,4' }));
  if (rInnerPx > 1) {
    svg.appendChild(svgEl('circle', { cx, cy, r: rInnerPx, fill: 'var(--plot-bg)', stroke: 'var(--accent)', 'stroke-width': 1.6, 'stroke-dasharray': '5,4' }));
  }

  // Test circle rho
  svg.appendChild(svgEl('circle', { cx, cy, r: series.rho * scale, fill: 'none', stroke: 'var(--series-2)', 'stroke-width': 2 }));
  // Center z0
  svg.appendChild(svgEl('circle', { cx, cy, r: 4, fill: 'var(--text-primary)' }));

  // Singularities
  for (const s of singularities) {
    const px = sx(s.z0.re);
    const py = sy(s.z0.im);
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py - 5, x2: px + 5, y2: py + 5, stroke: 'var(--danger)', 'stroke-width': 2.2 }));
    svg.appendChild(svgEl('line', { x1: px - 5, y1: py + 5, x2: px + 5, y2: py - 5, stroke: 'var(--danger)', 'stroke-width': 2.2 }));
  }

  return svg;
}
