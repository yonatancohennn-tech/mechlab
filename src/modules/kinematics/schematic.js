/**
 * Crisp printable SVG schematics for Module 3 (Kinematics & Dynamics) Step-by-Step tab.
 * Renders vector snapshots for n-t, polar, projectile, slider-crank, and 4-bar mechanisms.
 */

import { formatNum } from '../../core/math.js';
import { createSvg, svgEl, drawArrow, drawPinSupport, svgPolylinePath } from '../../plot/svg.js';
import { linearScale } from '../../plot/scale.js';

function fmt(x, sigFigs = 3) {
  return formatNum(x, { sigFigs });
}

/**
 * SVG vector summary for n-t coordinates: tangent/normal basis & acceleration triangle.
 */
export function renderNTSchematicSvg(res) {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים וקטורי מערכת נורמל–משיק (n-t)' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const cx = 195;
  const cy = 104;

  // Curved path arc through particle
  svg.appendChild(
    svgEl('path', {
      d: `M ${cx - 115},${cy + 36} Q ${cx},${cy - 22} ${cx + 125},${cy + 34}`,
      fill: 'none',
      stroke: 'var(--plot-grid)',
      'stroke-width': 3,
    })
  );

  // Scale acceleration vectors neatly into 62px max length
  const aScale = res.aMag > 1e-9 ? 62 / res.aMag : 1;
  const atLen = res.at * aScale;
  const anLen = res.an * aScale;

  // Tangent axis & a_t (horizontal along +x in local frame)
  svg.appendChild(svgEl('line', { x1: cx - 75, y1: cy, x2: cx + 95, y2: cy, stroke: 'var(--plot-axis)', 'stroke-width': 1, 'stroke-dasharray': '4,3' }));
  // Normal axis (downward toward center of curvature)
  svg.appendChild(svgEl('line', { x1: cx, y1: cy - 30, x2: cx, y2: cy + 68, stroke: 'var(--plot-axis)', 'stroke-width': 1, 'stroke-dasharray': '4,3' }));

  if (Math.abs(atLen) > 3) {
    svg.appendChild(drawArrow(cx, cy, cx + atLen, cy, { color: 'var(--series-1)', strokeWidth: 2.6, headSize: 7 }));
  }
  if (anLen > 3) {
    svg.appendChild(drawArrow(cx, cy, cx, cy + anLen, { color: 'var(--series-2)', strokeWidth: 2.6, headSize: 7 }));
  }
  if (res.aMag > 1e-9) {
    svg.appendChild(drawArrow(cx, cy, cx + atLen, cy + anLen, { color: 'var(--series-4)', strokeWidth: 2.8, headSize: 8 }));
    svg.appendChild(
      svgEl('line', {
        x1: cx + atLen,
        y1: cy,
        x2: cx + atLen,
        y2: cy + anLen,
        stroke: 'var(--series-4)',
        'stroke-width': 1.1,
        'stroke-dasharray': '3,3',
      })
    );
    svg.appendChild(
      svgEl('line', {
        x1: cx,
        y1: cy + anLen,
        x2: cx + atLen,
        y2: cy + anLen,
        stroke: 'var(--series-4)',
        'stroke-width': 1.1,
        'stroke-dasharray': '3,3',
      })
    );
  }

  svg.appendChild(svgEl('circle', { cx, cy, r: 5.5, fill: 'var(--accent)', stroke: 'var(--plot-bg)', 'stroke-width': 2 }));
  const atLabelX = res.at < 0 ? Math.max(24, cx + atLen) : Math.min(328, cx + Math.max(40, atLen));
  const atAnchor = res.at < 0 ? 'start' : 'end';
  svg.appendChild(svgEl('text', { x: atLabelX, y: cy - 10, fill: 'var(--series-1)', 'text-anchor': atAnchor, 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`a_t=${fmt(res.at)}`]));
  svg.appendChild(svgEl('text', { x: cx - 10, y: cy + Math.max(24, anLen * 0.65), fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`a_n=${fmt(res.an)}`]));

  // Summary readout on right
  const lines = [
    `v = ${fmt(res.v)} m/s`,
    `ρ = ${Number.isFinite(res.rho) ? fmt(res.rho) + ' m' : '∞'}`,
    `|a| = ${fmt(res.aMag)} m/s²`,
    `β = ${fmt(res.betaDeg)}°`,
    `F_n = ${fmt(res.Fn)} N`,
  ];
  lines.forEach((txt, i) => {
    svg.appendChild(
      svgEl('text', {
        x: 345,
        y: 44 + i * 24,
        fill: i === 2 ? 'var(--series-4)' : 'var(--text-secondary)',
        'font-size': 12,
        'font-weight': i === 2 ? 700 : 500,
        'font-family': 'var(--font-mono)',
        direction: 'ltr',
      }, [txt])
    );
  });

  return svg;
}

/**
 * SVG summary schematic for Polar (r, theta) coordinates with rotating arm & vectors.
 */
export function renderPolarSchematicSvg(res) {
  const w = 520;
  const hgt = 195;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים וקטורי קואורדינטות פולאריות' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const ox = 132;
  const oy = 98;
  const th = res.thetaRad;
  const armLen = 50;
  const arrowLen = 26;
  const px = ox + armLen * Math.cos(th);
  const py = oy - armLen * Math.sin(th);

  svg.appendChild(svgEl('line', { x1: ox - 85, y1: oy, x2: ox + 95, y2: oy, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: ox, y1: oy - 78, x2: ox, y2: oy + 78, stroke: 'var(--plot-grid)', 'stroke-width': 1.2 }));

  // Arm
  svg.appendChild(svgEl('line', { x1: ox, y1: oy, x2: px, y2: py, stroke: 'var(--accent)', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
  svg.appendChild(svgEl('circle', { cx: ox, cy: oy, r: 4, fill: 'var(--plot-bg)', stroke: 'var(--text-primary)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 5.5, fill: 'var(--series-2)', stroke: 'var(--plot-bg)', 'stroke-width': 2 }));

  // Basis arrows e_r, e_theta
  const erX = arrowLen * Math.cos(th);
  const erY = -arrowLen * Math.sin(th);
  const etX = -arrowLen * Math.sin(th);
  const etY = -arrowLen * Math.cos(th);
  svg.appendChild(drawArrow(px, py, px + erX, py + erY, { color: 'var(--series-1)', strokeWidth: 2, headSize: 6 }));
  svg.appendChild(drawArrow(px, py, px + etX, py + etY, { color: 'var(--series-2)', strokeWidth: 2, headSize: 6 }));

  const lines = [
    `r = ${fmt(res.r)} m , θ = ${fmt(res.thetaDeg)}°`,
    `v_r = ${fmt(res.vr)} , v_θ = ${fmt(res.vTheta)} m/s`,
    `a_r = ${fmt(res.ar)} m/s²`,
    `a_θ = ${fmt(res.aTheta)} m/s²`,
    `a_cor = 2ṙθ̇ = ${fmt(res.aCoriolis)} m/s²`,
  ];
  lines.forEach((txt, i) => {
    svg.appendChild(
      svgEl('text', {
        x: 262,
        y: 42 + i * 26,
        fill: i === 4 ? 'var(--series-2)' : 'var(--text-secondary)',
        'font-size': 11,
        'font-weight': i === 4 ? 700 : 500,
        'font-family': 'var(--font-mono)',
        direction: 'ltr',
      }, [txt])
    );
  });

  return svg;
}

/**
 * SVG summary schematic for Slider-Crank at current crank angle.
 */
export function renderSliderCrankSchematicSvg(res) {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים סכמטי מנגנון ארכובה–בוכנה' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const maxSpan = res.xTDC + res.r + 0.15 * res.l;
  const scale = Math.min(350 / Math.max(maxSpan, 1e-6), 62 / Math.max(res.r + Math.abs(res.e), 1e-6));
  const ox = 95;
  const oy = 104 + res.e * scale * 0.5;
  const tx = (x) => ox + x * scale;
  const ty = (y) => oy - y * scale;

  // Crank circle
  svg.appendChild(svgEl('circle', { cx: tx(0), cy: ty(0), r: res.r * scale, fill: 'none', stroke: 'var(--plot-grid)', 'stroke-width': 1.4, 'stroke-dasharray': '4,3' }));

  // Cylinder track
  const trackY = ty(res.e);
  svg.appendChild(svgEl('line', { x1: tx(res.xBDC) - 22, y1: trackY - 18, x2: tx(res.xTDC) + 26, y2: trackY - 18, stroke: 'var(--plot-axis)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('line', { x1: tx(res.xBDC) - 22, y1: trackY + 18, x2: tx(res.xTDC) + 26, y2: trackY + 18, stroke: 'var(--plot-axis)', 'stroke-width': 2 }));

  // Ground support at O2
  svg.appendChild(drawPinSupport(tx(0), ty(0), 12));

  // Crank and connecting rod
  svg.appendChild(svgEl('line', { x1: tx(0), y1: ty(0), x2: tx(res.A.x), y2: ty(res.A.y), stroke: 'var(--series-1)', 'stroke-width': 4.5, 'stroke-linecap': 'round' }));
  svg.appendChild(svgEl('line', { x1: tx(res.A.x), y1: ty(res.A.y), x2: tx(res.B.x), y2: ty(res.B.y), stroke: 'var(--series-3)', 'stroke-width': 4, 'stroke-linecap': 'round' }));

  // Piston block
  const bx = tx(res.B.x);
  const by = ty(res.B.y);
  svg.appendChild(svgEl('rect', { x: bx - 18, y: by - 14, width: 36, height: 28, rx: 3, fill: 'var(--accent-soft)', stroke: 'var(--series-2)', 'stroke-width': 2.2 }));

  // Pins
  for (const pt of [res.O2, res.A, res.B]) {
    svg.appendChild(svgEl('circle', { cx: tx(pt.x), cy: ty(pt.y), r: 4, fill: 'var(--plot-bg)', stroke: 'var(--text-primary)', 'stroke-width': 2 }));
  }

  svg.appendChild(
    svgEl('text', { x: w / 2, y: 17, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [
      `θ=${fmt(res.thetaDeg)}° | β=${fmt(res.betaDeg)}° | x_p=${fmt(res.xp)} m`,
    ])
  );
  svg.appendChild(
    svgEl('text', { x: w / 2, y: 31, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [
      `v_p=${fmt(res.vp)} m/s | a_p=${fmt(res.ap)} m/s²`,
    ])
  );

  return svg;
}

/**
 * SVG summary schematic for 4-Bar Linkage at current crank angle.
 */
export function renderFourBarSchematicSvg(res) {
  const w = 520;
  const hgt = 200;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים סכמטי מנגנון ארבעה מוטות' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  if (!res.valid) {
    svg.appendChild(
      svgEl('text', { x: w / 2, y: hgt / 2, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 13 }, [
        'זווית הכניסה מחוץ לתחום ההרכבה של המנגנון',
      ])
    );
    return svg;
  }

  const pts = [res.O2, res.O4, res.A, res.B];
  if (res.couplerDist > 0) pts.push(res.P);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const scale = Math.min((w - 110) / spanX, (hgt - 70) / spanY);
  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (minY + maxY);
  const tx = (x) => w * 0.5 + (x - midX) * scale;
  const ty = (y) => hgt * 0.54 - (y - midY) * scale;

  // Ground link dashed
  svg.appendChild(svgEl('line', { x1: tx(res.O2.x), y1: ty(res.O2.y), x2: tx(res.O4.x), y2: ty(res.O4.y), stroke: 'var(--plot-axis)', 'stroke-width': 1.8, 'stroke-dasharray': '5,4' }));
  svg.appendChild(drawPinSupport(tx(res.O2.x), ty(res.O2.y), 11));
  svg.appendChild(drawPinSupport(tx(res.O4.x), ty(res.O4.y), 11));

  // Coupler triangle if P present
  if (res.couplerDist > 0) {
    svg.appendChild(
      svgEl('polygon', {
        points: `${tx(res.A.x)},${ty(res.A.y)} ${tx(res.B.x)},${ty(res.B.y)} ${tx(res.P.x)},${ty(res.P.y)}`,
        fill: 'var(--accent-soft)',
        stroke: 'var(--series-4)',
        'stroke-width': 1.5,
      })
    );
    svg.appendChild(svgEl('circle', { cx: tx(res.P.x), cy: ty(res.P.y), r: 4, fill: 'var(--series-4)' }));
  }

  // Links L2, L3, L4
  svg.appendChild(svgEl('line', { x1: tx(res.O2.x), y1: ty(res.O2.y), x2: tx(res.A.x), y2: ty(res.A.y), stroke: 'var(--series-1)', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  svg.appendChild(svgEl('line', { x1: tx(res.A.x), y1: ty(res.A.y), x2: tx(res.B.x), y2: ty(res.B.y), stroke: 'var(--series-3)', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  svg.appendChild(svgEl('line', { x1: tx(res.O4.x), y1: ty(res.O4.y), x2: tx(res.B.x), y2: ty(res.B.y), stroke: 'var(--series-2)', 'stroke-width': 4, 'stroke-linecap': 'round' }));

  for (const pt of [res.O2, res.O4, res.A, res.B]) {
    svg.appendChild(svgEl('circle', { cx: tx(pt.x), cy: ty(pt.y), r: 4, fill: 'var(--plot-bg)', stroke: 'var(--text-primary)', 'stroke-width': 2 }));
  }

  svg.appendChild(
    svgEl('text', { x: w / 2, y: 20, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [
      `θ₂=${fmt(res.theta2Deg)}° | θ₃=${fmt(res.theta3Deg)}° | θ₄=${fmt(res.theta4Deg)}° | μ=${fmt(res.muDeg)}°`,
    ])
  );

  return svg;
}

/**
 * SVG summary schematic for Projectile motion (showing vacuum vs drag trajectories).
 */
export function renderProjectileSchematicSvg(res) {
  const w = 520;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים סכמטי של מסלול תנועה בליסטית' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const padL = 46;
  const padR = 24;
  const padT = 32;
  const padB = 34;
  const minX = Math.min(0, ...res.samples.x);
  const maxX = Math.max(res.vacuum.range, res.range, 1) * 1.08;
  const maxY = Math.max(res.vacuum.maxHeight, res.maxHeight, res.y0, 1) * 1.15;
  const sx = linearScale(minX - (maxX - minX) * 0.03, maxX, padL, w - padR);
  const sy = linearScale(0, maxY, hgt - padB, padT);

  // Ground line
  svg.appendChild(svgEl('line', { x1: padL - 8, y1: sy(0), x2: w - padR + 8, y2: sy(0), stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));

  // Vacuum dashed curve when drag is active
  if (res.dragModel !== 'none') {
    const dVac = svgPolylinePath(res.vacuumSamples.x, res.vacuumSamples.y, sx, sy);
    if (dVac) {
      svg.appendChild(svgEl('path', { d: dVac, fill: 'none', stroke: 'var(--text-muted)', 'stroke-width': 1.6, 'stroke-dasharray': '5,4' }));
    }
  }

  // Primary trajectory
  const dMain = svgPolylinePath(res.samples.x, res.samples.y, sx, sy);
  if (dMain) {
    svg.appendChild(svgEl('path', { d: dMain, fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2.6 }));
  }

  // Apex marker
  svg.appendChild(svgEl('circle', { cx: sx(res.xApex), cy: sy(res.maxHeight), r: 4, fill: 'var(--series-2)' }));
  svg.appendChild(svgEl('circle', { cx: sx(res.range), cy: sy(0), r: 4, fill: 'var(--series-3)' }));

  svg.appendChild(
    svgEl('text', { x: w / 2, y: 16, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [
      `v₀=${fmt(res.v0)} m/s, θ=${fmt(res.angleDeg)}° | R=${fmt(res.range)} m`,
    ])
  );
  svg.appendChild(
    svgEl('text', { x: w / 2, y: 29, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [
      `H=${fmt(res.maxHeight)} m, T=${fmt(res.flightTime)} s`,
    ])
  );

  return svg;
}
