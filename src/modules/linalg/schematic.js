/**
 * Dynamic printable SVG schematics for Module 6 (Linear Algebra):
 * - Live Four Fundamental Subspaces schematic with computed dimensions (r, n-r, m-r)
 * - Live SVD 3-stage geometry (2x2 circle->ellipse) or singular-value spectrum (general m x n)
 * - Compact printable 2x2 transformation summary (unit square, ellipse, Ae1, Ae2)
 */

import { fmtVal, sampleTransformGeometry2x2 } from '../../core/linalg-module.js';
import { createSvg, svgEl, drawArrow, svgPolylinePath } from '../../plot/svg.js';

/**
 * Dynamic Four Fundamental Subspaces SVG populated with live rank/nullity of `elimRes`.
 */
export function renderSubspacesSvg(res) {
  const w = 560;
  const hgt = 192;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים ארבעת תתי-המרחבים היסודיים של המטריצה הנוכחית' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const { rows: m, cols: n, rank: r, nullity, leftNullity } = res;

  svg.appendChild(svgEl('text', { x: 118, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [`תחום ℝ^${n}`]));
  svg.appendChild(svgEl('text', { x: 442, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [`טווח ℝ^${m}`]));

  // Row space C(A^T)
  svg.appendChild(svgEl('rect', { x: 26, y: 30, width: 184, height: 60, rx: 6, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 118, y: 53, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['מרחב שורות C(Aᵀ)']));
  svg.appendChild(svgEl('text', { x: 118, y: 74, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`dim = ${r}`]));

  // Null space N(A)
  svg.appendChild(svgEl('rect', { x: 26, y: 106, width: 184, height: 60, rx: 6, fill: nullity > 0 ? 'var(--warning-soft)' : 'var(--surface-elevated)', stroke: nullity > 0 ? 'var(--warning)' : 'var(--border-strong)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: 118, y: 129, fill: nullity > 0 ? 'var(--warning)' : 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['מרחב אפס N(A)']));
  svg.appendChild(svgEl('text', { x: 118, y: 150, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [nullity === 0 ? 'dim = 0  ({0})' : `dim = ${nullity}`]));

  // Column space C(A)
  svg.appendChild(svgEl('rect', { x: 350, y: 30, width: 184, height: 60, rx: 6, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 442, y: 53, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['מרחב עמודות C(A)']));
  svg.appendChild(svgEl('text', { x: 442, y: 74, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`dim = ${r}`]));

  // Left null space N(A^T)
  svg.appendChild(svgEl('rect', { x: 350, y: 106, width: 184, height: 60, rx: 6, fill: 'var(--surface-elevated)', stroke: leftNullity > 0 ? 'var(--series-4)' : 'var(--border-strong)', 'stroke-width': 1.8 }));
  svg.appendChild(svgEl('text', { x: 442, y: 129, fill: leftNullity > 0 ? 'var(--series-4)' : 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['מרחב אפס שמאלי N(Aᵀ)']));
  svg.appendChild(svgEl('text', { x: 442, y: 150, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [leftNullity === 0 ? 'dim = 0  ({0})' : `dim = ${leftNullity}`]));

  // Orthogonality markers
  for (const cx of [118, 442]) {
    svg.appendChild(svgEl('text', { x: cx, y: 102, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['⊥']));
  }

  // Mapping arrows
  svg.appendChild(drawArrow(216, 60, 342, 60, { color: 'var(--accent)', strokeWidth: 2.2, headSize: 7 }));
  svg.appendChild(svgEl('text', { x: 279, y: 49, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`A (${m}×${n})`]));
  svg.appendChild(drawArrow(216, 136, 342, 96, { color: 'var(--warning)', strokeWidth: 1.7, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: 280, y: 134, fill: 'var(--warning)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['→ 0']));

  // Rank-Nullity identity
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 184, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`rank(A) + dim N(A) = ${r} + ${nullity} = ${n}   |   rank(A) + dim N(Aᵀ) = ${r} + ${leftNullity} = ${m}`]));

  return svg;
}

/**
 * Compact printable SVG schematic for SVD:
 * - For 2x2 matrices: displays the unit circle with v1,v2 mapped to the ellipse with sigma1*u1, sigma2*u2.
 * - For general m x n matrices: displays a clean singular-value energy bar chart.
 */
export function renderSvdSummarySvg(svdRes, approxK = 1) {
  const w = 540;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים סיכום פירוק SVD' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  if (svdRes.rows === 2 && svdRes.cols === 2) {
    const lx = 132;
    const rx = 408;
    const cy = 100;
    const rUnit = 46;

    // Left: domain unit circle + v1, v2
    svg.appendChild(svgEl('rect', { x: 18, y: 14, width: 228, height: 162, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('text', { x: lx, y: 31, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['מקור: מעגל היחידה (v₁, v₂)']));
    svg.appendChild(svgEl('circle', { cx: lx, cy, r: rUnit, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.8 }));

    const v1 = [svdRes.V[0][0], svdRes.V[1][0]];
    const v2 = [svdRes.V[0][1], svdRes.V[1][1]];
    svg.appendChild(drawArrow(lx, cy, lx + rUnit * v1[0], cy - rUnit * v1[1], { color: 'var(--series-2)', strokeWidth: 2.3, headSize: 7 }));
    svg.appendChild(drawArrow(lx, cy, lx + rUnit * v2[0], cy - rUnit * v2[1], { color: 'var(--series-3)', strokeWidth: 2.3, headSize: 7 }));

    // Center arrow
    svg.appendChild(drawArrow(254, cy, 286, cy, { color: 'var(--accent)', strokeWidth: 2.2, headSize: 7 }));
    svg.appendChild(svgEl('text', { x: 270, y: cy - 10, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A']));

    // Right: image ellipse + sigma1*u1, sigma2*u2
    svg.appendChild(svgEl('rect', { x: 294, y: 14, width: 228, height: 162, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('text', { x: rx, y: 31, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['תמונה: אליפסה (σ₁u₁, σ₂u₂)']));

    const sMax = Math.max(svdRes.S[0], 1e-6);
    const scale = 56 / sMax;
    const geom = sampleTransformGeometry2x2(svdRes.A, { circleSamples: 96 });
    const d = svgPolylinePath(
      geom.ellipse.x,
      geom.ellipse.y,
      (x) => rx + x * scale,
      (y) => cy - y * scale
    );
    if (d) {
      svg.appendChild(svgEl('path', { d: `${d} Z`, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
    }

    const u1 = [svdRes.U[0][0] * svdRes.S[0], svdRes.U[1][0] * svdRes.S[0]];
    const u2 = [svdRes.U[0][1] * svdRes.S[1], svdRes.U[1][1] * svdRes.S[1]];
    if (svdRes.S[0] > 1e-9) {
      svg.appendChild(drawArrow(rx, cy, rx + u1[0] * scale, cy - u1[1] * scale, { color: 'var(--series-2)', strokeWidth: 2.3, headSize: 7 }));
    }
    if (svdRes.S[1] > 1e-9) {
      svg.appendChild(drawArrow(rx, cy, rx + u2[0] * scale, cy - u2[1] * scale, { color: 'var(--series-3)', strokeWidth: 2.3, headSize: 7 }));
    }
    svg.appendChild(svgEl('text', { x: rx, y: 168, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`σ₁=${fmtVal(svdRes.S[0], 3)} , σ₂=${fmtVal(svdRes.S[1], 3)}`]));
    return svg;
  }

  // General m x n singular-value bar spectrum
  const p = svdRes.p;
  const sMax = Math.max(svdRes.S[0] || 1, 1e-9);
  const pad = { top: 32, left: 48, right: 32, bottom: 38 };
  const plotW = w - pad.left - pad.right;
  const plotH = hgt - pad.top - pad.bottom;

  svg.appendChild(svgEl('text', { x: w * 0.5, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [`ספקטרום הערכים הסינגולריים (קירוב דרגה k = ${approxK} מתוך ${p})`]));
  svg.appendChild(svgEl('line', { x1: pad.left, y1: pad.top + plotH, x2: pad.left + plotW, y2: pad.top + plotH, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));

  const slotW = plotW / Math.max(1, p);
  const barW = Math.min(54, slotW * 0.58);
  for (let i = 0; i < p; i++) {
    const frac = svdRes.S[i] / sMax;
    const bh = Math.max(2, frac * (plotH - 12));
    const bx = pad.left + slotW * (i + 0.5) - barW * 0.5;
    const by = pad.top + plotH - bh;
    const active = i < approxK;
    svg.appendChild(svgEl('rect', {
      x: bx,
      y: by,
      width: barW,
      height: bh,
      rx: 4,
      fill: active ? 'var(--accent)' : 'var(--border-strong)',
      opacity: active ? 0.9 : 0.45,
    }));
    svg.appendChild(svgEl('text', { x: bx + barW * 0.5, y: by - 5, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [fmtVal(svdRes.S[i], 3)]));
    svg.appendChild(svgEl('text', { x: bx + barW * 0.5, y: pad.top + plotH + 16, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`σ${i + 1}`]));
  }

  return svg;
}

/**
 * Compact printable 2x2 transformation SVG schematic for the Step-by-Step tab.
 */
export function renderTransformSummarySvg(trRes) {
  const w = 520;
  const hgt = 196;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים סיכום העתקה לינארית 2 על 2' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const geom = sampleTransformGeometry2x2(trRes.A, { circleSamples: 96 });
  let maxCoord = 1.4;
  for (const x of [...geom.unitSquare.x, ...geom.ellipse.x, trRes.probeImg[0]]) {
    if (Number.isFinite(x)) maxCoord = Math.max(maxCoord, Math.abs(x));
  }
  for (const y of [...geom.unitSquare.y, ...geom.ellipse.y, trRes.probeImg[1]]) {
    if (Number.isFinite(y)) maxCoord = Math.max(maxCoord, Math.abs(y));
  }
  maxCoord *= 1.2;

  const cx = 175;
  const cy = 104;
  const scale = 76 / maxCoord;
  const sx = (x) => cx + x * scale;
  const sy = (y) => cy - y * scale;

  // Axes
  svg.appendChild(svgEl('line', { x1: 30, y1: cy, x2: 320, y2: cy, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: cx, y1: 18, x2: cx, y2: 182, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));

  // Reference unit circle
  svg.appendChild(svgEl('circle', { cx, cy, r: scale, fill: 'none', stroke: 'var(--plot-zero)', 'stroke-width': 1.2, 'stroke-dasharray': '4,4' }));

  // Transformed unit square parallelogram
  const sqPath = svgPolylinePath(geom.unitSquare.x, geom.unitSquare.y, sx, sy);
  if (sqPath) {
    const fill = trRes.det < -1e-9 ? 'var(--danger-soft)' : 'var(--success-soft)';
    const stroke = trRes.det < -1e-9 ? 'var(--danger)' : 'var(--success)';
    svg.appendChild(svgEl('path', { d: `${sqPath} Z`, fill, stroke, 'stroke-width': 1.6 }));
  }

  // Transformed ellipse
  const ellPath = svgPolylinePath(geom.ellipse.x, geom.ellipse.y, sx, sy);
  if (ellPath) {
    svg.appendChild(svgEl('path', { d: `${ellPath} Z`, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2 }));
  }

  // Basis images Ae1, Ae2
  svg.appendChild(drawArrow(cx, cy, sx(trRes.e1Img[0]), sy(trRes.e1Img[1]), { color: 'var(--series-2)', strokeWidth: 2.5, headSize: 7 }));
  svg.appendChild(drawArrow(cx, cy, sx(trRes.e2Img[0]), sy(trRes.e2Img[1]), { color: 'var(--series-3)', strokeWidth: 2.5, headSize: 7 }));

  // Summary block on right (consistently right-aligned at x=508 so header & values align cleanly)
  svg.appendChild(svgEl('text', { x: 508, y: 42, fill: 'var(--text-primary)', 'text-anchor': 'start', direction: 'rtl', 'font-size': 11.5, 'font-weight': 700 }, ['מאפייני ההעתקה:']));
  svg.appendChild(svgEl('text', { x: 508, y: 66, fill: 'var(--accent)', 'text-anchor': 'end', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`det(A) = ${fmtVal(trRes.det, 4)}`]));
  svg.appendChild(svgEl('text', { x: 508, y: 88, fill: 'var(--text-secondary)', 'text-anchor': 'end', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`tr(A) = ${fmtVal(trRes.trace, 4)}`]));
  svg.appendChild(svgEl('text', { x: 508, y: 110, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`Ae₁ = [${fmtVal(trRes.e1Img[0], 2)}, ${fmtVal(trRes.e1Img[1], 2)}]ᵀ`]));
  svg.appendChild(svgEl('text', { x: 508, y: 132, fill: 'var(--series-3)', 'text-anchor': 'end', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`Ae₂ = [${fmtVal(trRes.e2Img[0], 2)}, ${fmtVal(trRes.e2Img[1], 2)}]ᵀ`]));
  svg.appendChild(svgEl('text', { x: 508, y: 154, fill: 'var(--text-muted)', 'text-anchor': 'end', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`σ = (${fmtVal(trRes.svd.S[0], 3)}, ${fmtVal(trRes.svd.S[1], 3)})`]));

  return svg;
}
