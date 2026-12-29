/**
 * Offline SVG Engineering Schematics for Module 2 (Stress, Torsion, Combined Loading & Buckling).
 * All vector elements read live CSS design tokens for seamless light/dark & A4 print support.
 */

import { formatNum } from '../../core/math.js';
import { lri } from '../../core/bidi.js';
import { bucklingModeShape } from '../../core/stress.js';
import {
  createSvg,
  svgEl,
  drawArrow,
  drawPinSupport,
  drawFixedSupport,
} from '../../plot/svg.js';

function fmt(x, sigFigs = 3) {
  return formatNum(x, { sigFigs });
}

function drawStressSquare(cx, cy, halfSize, { sx, sy, txy, thetaDeg = 0, axisLabels = ['x', 'y'], maxMag = 100 }) {
  const gOuter = svgEl('g');
  const scale = maxMag > 1e-9 ? 1 / maxMag : 0;
  const arrowLen = (v) => {
    const a = Math.abs(v) * scale;
    return a < 1e-3 ? 0 : 14 + 22 * Math.min(1, a);
  };

  // Faint unrotated reference axes if rotated
  if (Math.abs(thetaDeg) > 0.05) {
    gOuter.appendChild(
      svgEl('line', {
        x1: cx - halfSize - 34,
        y1: cy,
        x2: cx + halfSize + 38,
        y2: cy,
        stroke: 'var(--plot-zero)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3',
      })
    );
    gOuter.appendChild(
      svgEl('line', {
        x1: cx,
        y1: cy + halfSize + 34,
        x2: cx,
        y2: cy - halfSize - 38,
        stroke: 'var(--plot-zero)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3',
      })
    );
  }

  // Rotated local frame: SVG rotate(-thetaDeg) rotates counter-clockwise visually
  const g = svgEl('g', {
    transform: `translate(${cx}, ${cy}) rotate(${(-thetaDeg).toFixed(2)})`,
  });

  // Square material element
  g.appendChild(
    svgEl('rect', {
      x: -halfSize,
      y: -halfSize,
      width: halfSize * 2,
      height: halfSize * 2,
      rx: 2,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2,
    })
  );

  // Local axes crosshair inside element
  g.appendChild(drawArrow(0, 0, halfSize - 6, 0, { color: 'var(--plot-axis)', strokeWidth: 1.2, headSize: 4.5 }));
  g.appendChild(drawArrow(0, 0, 0, -(halfSize - 6), { color: 'var(--plot-axis)', strokeWidth: 1.2, headSize: 4.5 }));

  const s = halfSize;
  const gap = 5;

  // Normal stress sigma_x on +x (right) and -x (left) faces
  const lx = arrowLen(sx);
  if (lx > 0) {
    const colX = sx >= 0 ? 'var(--series-1)' : 'var(--series-6)';
    if (sx > 0) {
      // Tension: outward
      g.appendChild(drawArrow(s + gap, 0, s + gap + lx, 0, { color: colX, strokeWidth: 2.2, headSize: 6.5 }));
      g.appendChild(drawArrow(-(s + gap), 0, -(s + gap + lx), 0, { color: colX, strokeWidth: 2.2, headSize: 6.5 }));
    } else {
      // Compression: inward
      g.appendChild(drawArrow(s + gap + lx, 0, s + gap, 0, { color: colX, strokeWidth: 2.2, headSize: 6.5 }));
      g.appendChild(drawArrow(-(s + gap + lx), 0, -(s + gap), 0, { color: colX, strokeWidth: 2.2, headSize: 6.5 }));
    }
  }

  // Normal stress sigma_y on +y (top, SVG -y) and -y (bottom, SVG +y) faces
  const ly = arrowLen(sy);
  if (ly > 0) {
    const colY = sy >= 0 ? 'var(--series-3)' : 'var(--series-6)';
    if (sy > 0) {
      // Tension: outward
      g.appendChild(drawArrow(0, -(s + gap), 0, -(s + gap + ly), { color: colY, strokeWidth: 2.2, headSize: 6.5 }));
      g.appendChild(drawArrow(0, s + gap, 0, s + gap + ly, { color: colY, strokeWidth: 2.2, headSize: 6.5 }));
    } else {
      // Compression: inward
      g.appendChild(drawArrow(0, -(s + gap + ly), 0, -(s + gap), { color: colY, strokeWidth: 2.2, headSize: 6.5 }));
      g.appendChild(drawArrow(0, s + gap + ly, 0, s + gap, { color: colY, strokeWidth: 2.2, headSize: 6.5 }));
    }
  }

  // Shear stress tau_xy on all 4 faces (positive => up on +x face, right on +y face)
  const lt = arrowLen(txy);
  if (lt > 0) {
    const colT = 'var(--series-2)';
    const shHalf = Math.min(s - 3, lt * 0.65);
    const off = s + 6;
    if (txy > 0) {
      // +x face: up (SVG -y); -x face: down (SVG +y)
      g.appendChild(drawArrow(off, shHalf, off, -shHalf, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
      g.appendChild(drawArrow(-off, -shHalf, -off, shHalf, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
      // +y face (top): right (+x); -y face (bottom): left (-x)
      g.appendChild(drawArrow(-shHalf, -off, shHalf, -off, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
      g.appendChild(drawArrow(shHalf, off, -shHalf, off, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
    } else {
      g.appendChild(drawArrow(off, -shHalf, off, shHalf, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
      g.appendChild(drawArrow(-off, shHalf, -off, -shHalf, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
      g.appendChild(drawArrow(shHalf, -off, -shHalf, -off, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
      g.appendChild(drawArrow(-shHalf, off, shHalf, off, { color: colT, strokeWidth: 1.9, headSize: 5.5 }));
    }
  }

  gOuter.appendChild(g);

  // Upright axis label indicator at bottom-left of local box
  gOuter.appendChild(
    svgEl(
      'text',
      {
        x: cx,
        y: cy + s + 54,
        fill: 'var(--text-secondary)',
        'text-anchor': 'middle',
        'font-size': 10.5,
        'font-family': 'var(--font-mono)',
        direction: 'ltr',
      },
      [`σ_${axisLabels[0]}=${fmt(sx)}  σ_${axisLabels[1]}=${fmt(sy)}  τ=${fmt(txy)}`]
    )
  );

  return gOuter;
}

/**
 * Dual Stress Element SVG: Original (x, y) element on left, Rotated (x', y') at theta on right.
 */
export function renderStressElementSvg(analysis, { width = 560, height = 230 } = {}) {
  const { sx, sy, txy, thetaDeg } = analysis.input;
  const tr = analysis.transformed;
  const maxMag = Math.max(
    1,
    Math.abs(sx),
    Math.abs(sy),
    Math.abs(txy),
    Math.abs(analysis.sigma1),
    Math.abs(analysis.sigma2),
    analysis.radius
  );

  const svg = createSvg(width, height, {
    'aria-label': `אלמנט מאמץ מישורי מקורי ומסובב בזווית ${fmt(thetaDeg)} מעלות`,
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width, height, rx: 6, fill: 'var(--plot-bg)' }));

  // Divider line
  svg.appendChild(
    svgEl('line', {
      x1: width * 0.5,
      y1: 16,
      x2: width * 0.5,
      y2: height - 16,
      stroke: 'var(--plot-grid)',
      'stroke-width': 1,
      'stroke-dasharray': '4 4',
    })
  );

  // Panel headers
  svg.appendChild(
    svgEl('text', {
      x: width * 0.25,
      y: 22,
      fill: 'var(--text-primary)',
      'text-anchor': 'middle',
      'font-size': 12,
      'font-weight': 700,
      'font-family': 'var(--font-sans)',
    }, ['מצב מקורי (θ = 0°)'])
  );

  svg.appendChild(
    svgEl('text', {
      x: width * 0.75,
      y: 22,
      fill: 'var(--accent)',
      'text-anchor': 'middle',
      'font-size': 12,
      'font-weight': 700,
      'font-family': 'var(--font-sans)',
    }, [`אלמנט מסובב (θ = ${fmt(thetaDeg)}°)`])
  );

  svg.appendChild(
    drawStressSquare(width * 0.25, 112, 34, {
      sx,
      sy,
      txy,
      thetaDeg: 0,
      axisLabels: ['x', 'y'],
      maxMag,
    })
  );

  svg.appendChild(
    drawStressSquare(width * 0.75, 112, 34, {
      sx: tr.sx,
      sy: tr.sy,
      txy: tr.txy,
      thetaDeg,
      axisLabels: ['x′', 'y′'],
      maxMag,
    })
  );

  // Color key at bottom center
  svg.appendChild(
    svgEl('text', {
      x: width * 0.5,
      y: height - 8,
      fill: 'var(--text-muted)',
      'text-anchor': 'middle',
      'font-size': 10.5,
      'font-family': 'var(--font-sans)',
    }, ['מתיחה (+ החוצה, כחול/טורקיז)  |  לחיצה (− פנימה, אדום)  |  גזירה τ (כתום)  |  יחידות: MPa'])
  );

  return svg;
}

/**
 * SVG Torsion Shaft + Cross-Section Shear Distribution Schematic.
 */
export function renderTorsionSchematicSvg(res, { width = 620, height = 220 } = {}) {
  const { T, L } = res.input;
  const p = res.props;
  const svg = createSvg(width, height, {
    'aria-label': `תרשים פיתול מוט באורך ${fmt(L)} מטר עם מומנט ${fmt(T)} ניוטון מטר`,
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width, height, rx: 6, fill: 'var(--plot-bg)' }));

  // Left: twisted shaft elevation (x in [70, 355])
  const x0 = 78;
  const x1 = 355;
  const cy = 112;
  const rDraw = 38;

  // Fixed wall at x0
  svg.appendChild(drawFixedSupport(x0, cy, 112, 'left', 'var(--plot-axis)'));

  // Shaft body
  svg.appendChild(
    svgEl('rect', {
      x: x0,
      y: cy - rDraw,
      width: x1 - x0,
      height: rDraw * 2,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2,
    })
  );

  // Hollow inner bore dashed lines
  if (p.type === 'hollow-circle' && p.d > 0) {
    const rInDraw = rDraw * (p.d / p.D);
    svg.appendChild(
      svgEl('line', { x1: x0, y1: cy - rInDraw, x2: x1, y2: cy - rInDraw, stroke: 'var(--accent)', 'stroke-dasharray': '5 4', 'stroke-width': 1.3 })
    );
    svg.appendChild(
      svgEl('line', { x1: x0, y1: cy + rInDraw, x2: x1, y2: cy + rInDraw, stroke: 'var(--accent)', 'stroke-dasharray': '5 4', 'stroke-width': 1.3 })
    );
  }

  // Undeformed generator line (dashed) + twisted helical line (solid orange)
  svg.appendChild(
    svgEl('line', { x1: x0, y1: cy, x2: x1, y2: cy, stroke: 'var(--plot-zero)', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 })
  );
  const twistVis = Math.max(-rDraw * 0.72, Math.min(rDraw * 0.72, (res.phiDeg / 12) * rDraw * 0.6));
  svg.appendChild(
    svgEl('line', {
      x1: x0,
      y1: cy,
      x2: x1,
      y2: cy - twistVis,
      stroke: 'var(--series-2)',
      'stroke-width': 2.2,
    })
  );

  // Right end face ellipse
  svg.appendChild(
    svgEl('ellipse', {
      cx: x1,
      cy,
      rx: 12,
      ry: rDraw,
      fill: 'var(--surface)',
      stroke: 'var(--accent)',
      'stroke-width': 2,
    })
  );
  // Radial angle indicator on end face
  svg.appendChild(svgEl('line', { x1: x1, y1: cy, x2: x1 + 10, y2: cy, stroke: 'var(--plot-zero)', 'stroke-dasharray': '2 2' }));
  svg.appendChild(svgEl('line', { x1: x1, y1: cy, x2: x1 + 8, y2: cy - twistVis, stroke: 'var(--series-2)', 'stroke-width': 2 }));

  // Torque curved arrow around free end
  const dir = T >= 0 ? -1 : 1;
  svg.appendChild(
    svgEl('path', {
      d: `M ${x1 + 26} ${cy + dir * 24} A 26 42 0 0 ${T >= 0 ? 0 : 1} ${x1 + 26} ${cy - dir * 24}`,
      fill: 'none',
      stroke: 'var(--series-2)',
      'stroke-width': 2.5,
    })
  );
  svg.appendChild(
    svgEl('polygon', {
      points:
        T >= 0
          ? `${x1 + 26},${cy - 24} ${x1 + 20},${cy - 14} ${x1 + 33},${cy - 15}`
          : `${x1 + 26},${cy + 24} ${x1 + 20},${cy + 14} ${x1 + 33},${cy + 15}`,
      fill: 'var(--series-2)',
    })
  );
  svg.appendChild(
    svgEl('text', {
      x: x1 + 26,
      y: cy - rDraw - 14,
      fill: 'var(--series-2)',
      'text-anchor': 'middle',
      'font-size': 11.5,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`T = ${fmt(T)} N·m`])
  );
  svg.appendChild(
    svgEl('text', {
      x: (x0 + x1) * 0.5,
      y: cy - rDraw - 14,
      fill: 'var(--text-secondary)',
      'text-anchor': 'middle',
      'font-size': 11.5,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`L = ${fmt(L)} m   |   φ = ${fmt(res.phiDeg)}°`])
  );

  // Right side: cross-section view with shear stress profile
  const scx = 515;
  const scy = 112;
  const sr = 54;
  svg.appendChild(
    svgEl('text', {
      x: scx,
      y: 22,
      fill: 'var(--text-primary)',
      'text-anchor': 'middle',
      'font-size': 11.5,
      'font-weight': 700,
      'font-family': 'var(--font-sans)',
    }, ['חתך ופילוג מאמץ גזירה τ'])
  );

  if (p.type === 'thin-rect') {
    const aspect = Math.max(0.45, Math.min(1.6, p.bm / p.hm));
    const rw = aspect >= 1 ? 94 : 94 * aspect;
    const rh = aspect >= 1 ? 94 / aspect : 94;
    const tw = Math.max(6, Math.min(14, (p.t / Math.min(p.bm, p.hm)) * 80));
    svg.appendChild(
      svgEl('rect', {
        x: scx - rw / 2,
        y: scy - rh / 2,
        width: rw,
        height: rh,
        fill: 'var(--accent-soft)',
        stroke: 'var(--accent)',
        'stroke-width': 2,
      })
    );
    svg.appendChild(
      svgEl('rect', {
        x: scx - rw / 2 + tw,
        y: scy - rh / 2 + tw,
        width: rw - 2 * tw,
        height: rh - 2 * tw,
        fill: 'var(--plot-bg)',
        stroke: 'var(--accent)',
        'stroke-width': 1.5,
      })
    );
    // Shear flow q arrows around wall
    svg.appendChild(drawArrow(scx - rw * 0.25, scy - rh / 2 + tw / 2, scx + rw * 0.25, scy - rh / 2 + tw / 2, { color: 'var(--series-2)', strokeWidth: 2, headSize: 6 }));
    svg.appendChild(drawArrow(scx + rw * 0.25, scy + rh / 2 - tw / 2, scx - rw * 0.25, scy + rh / 2 - tw / 2, { color: 'var(--series-2)', strokeWidth: 2, headSize: 6 }));
    svg.appendChild(
      svgEl('text', { x: scx, y: scy + 4, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A_m'])
    );
  } else {
    svg.appendChild(
      svgEl('circle', { cx: scx, cy: scy, r: sr, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 })
    );
    const rIn = p.type === 'hollow-circle' ? sr * (p.d / p.D) : 0;
    if (rIn > 0) {
      svg.appendChild(
        svgEl('circle', { cx: scx, cy: scy, r: rIn, fill: 'var(--plot-bg)', stroke: 'var(--accent)', 'stroke-width': 1.6 })
      );
    }
    // Linear radial shear distribution arrows along +x radius
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const frac = rIn / sr + (1 - rIn / sr) * (i / steps);
      const rx = scx + sr * frac;
      const len = 8 + 26 * frac;
      svg.appendChild(drawArrow(rx, scy, rx, scy - len, { color: 'var(--series-2)', strokeWidth: 1.8, headSize: 5 }));
    }
    // Envelope line from center (or inner rim) to outer tip
    svg.appendChild(
      svgEl('line', { x1: scx, y1: scy, x2: scx + sr, y2: scy - 34, stroke: 'var(--series-2)', 'stroke-dasharray': '3 3', 'stroke-width': 1.2 })
    );
  }

  svg.appendChild(
    svgEl('text', {
      x: scx,
      y: height - 12,
      fill: 'var(--series-2)',
      'text-anchor': 'middle',
      'font-size': 11,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`τ_max = ${fmt(res.tauMax / 1e6)} MPa`])
  );

  return svg;
}

/**
 * SVG Combined Loading Shaft & 4-Critical-Point Cross-Section Schematic.
 */
export function renderCombinedSchematicSvg(res, { width = 620, height = 225 } = {}) {
  const { N, M, T, V, D, d } = res.input;
  const critId = res.criticalPoint.id;

  const svg = createSvg(width, height, {
    'aria-label': 'תרשים העמסה משולבת על גל עגול ומיקום 4 הנקודות הקריטיות A B C D',
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width, height, rx: 6, fill: 'var(--plot-bg)' }));

  // Left: Loaded shaft elevation
  const x0 = 66;
  const x1 = 300;
  const cy = 114;
  const rDraw = 32;

  svg.appendChild(drawFixedSupport(x0, cy, 102, 'left', 'var(--plot-axis)'));
  svg.appendChild(
    svgEl('rect', {
      x: x0,
      y: cy - rDraw,
      width: x1 - x0,
      height: rDraw * 2,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2,
    })
  );
  if (d > 0) {
    const rIn = rDraw * (d / D);
    svg.appendChild(svgEl('line', { x1: x0, y1: cy - rIn, x2: x1, y2: cy - rIn, stroke: 'var(--accent)', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }));
    svg.appendChild(svgEl('line', { x1: x0, y1: cy + rIn, x2: x1, y2: cy + rIn, stroke: 'var(--accent)', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }));
  }

  // Axial force N arrow
  if (Math.abs(N) > 1e-3) {
    const colN = N > 0 ? 'var(--series-1)' : 'var(--series-6)';
    if (N > 0) {
      svg.appendChild(drawArrow(x1 + 8, cy, x1 + 66, cy, { color: colN, strokeWidth: 2.3, headSize: 7 }));
    } else {
      svg.appendChild(drawArrow(x1 + 66, cy, x1 + 8, cy, { color: colN, strokeWidth: 2.3, headSize: 7 }));
    }
    svg.appendChild(
      svgEl('text', { x: x1 + 40, y: cy - 10, fill: colN, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`N=${fmt(N / 1e3)} kN`])
    );
  }

  // Transverse shear V arrow
  if (Math.abs(V) > 1e-3) {
    const down = V >= 0;
    svg.appendChild(
      drawArrow(x1 - 6, down ? cy - rDraw - 42 : cy + rDraw + 42, x1 - 6, down ? cy - rDraw - 3 : cy + rDraw + 3, {
        color: 'var(--series-3)',
        strokeWidth: 2.3,
        headSize: 7,
      })
    );
    svg.appendChild(
      svgEl('text', { x: x1 - 6, y: down ? cy - rDraw - 47 : cy + rDraw + 54, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`V=${fmt(V / 1e3)} kN`])
    );
  }

  // Bending moment M curved arrow
  if (Math.abs(M) > 1e-3) {
    svg.appendChild(
      svgEl('path', {
        d: `M ${x1 - 76} ${cy - rDraw - 22} A 22 22 0 0 1 ${x1 - 44} ${cy - rDraw - 22}`,
        fill: 'none',
        stroke: 'var(--series-4)',
        'stroke-width': 2.2,
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: `${x1 - 44},${cy - rDraw - 22} ${x1 - 53},${cy - rDraw - 27} ${x1 - 50},${cy - rDraw - 17}`,
        fill: 'var(--series-4)',
      })
    );
    svg.appendChild(
      svgEl('text', { x: x1 - 60, y: cy - rDraw - 34, fill: 'var(--series-4)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`M=${fmt(M)} N·m`])
    );
  }

  // Torque T arc at midspan
  if (Math.abs(T) > 1e-3) {
    const mx = (x0 + x1) * 0.52;
    svg.appendChild(
      svgEl('path', {
        d: `M ${mx} ${cy + rDraw + 10} A 14 42 0 0 1 ${mx} ${cy - rDraw - 10}`,
        fill: 'none',
        stroke: 'var(--series-2)',
        'stroke-width': 2.2,
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: `${mx},${cy - rDraw - 10} ${mx - 8},${cy - rDraw - 2} ${mx + 3},${cy - rDraw - 2}`,
        fill: 'var(--series-2)',
      })
    );
    svg.appendChild(
      svgEl('text', { x: mx, y: cy + rDraw + 28, fill: 'var(--series-2)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`T=${fmt(T)} N·m`])
    );
  }

  // Right: Cross-section with critical points A, B, C, D
  const scx = 495;
  const scy = 114;
  const sr = 58;
  svg.appendChild(
    svgEl('text', { x: scx, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-sans)' }, ['נקודות קריטיות בחתך (A, B, C, D)'])
  );
  svg.appendChild(svgEl('circle', { cx: scx, cy: scy, r: sr, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  if (d > 0) {
    svg.appendChild(svgEl('circle', { cx: scx, cy: scy, r: sr * (d / D), fill: 'var(--plot-bg)', stroke: 'var(--accent)', 'stroke-width': 1.5 }));
  }

  // Neutral axis dashed horizontal line
  svg.appendChild(svgEl('line', { x1: scx - sr - 14, y1: scy, x2: scx + sr + 14, y2: scy, stroke: 'var(--plot-zero)', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: scx, y1: scy - sr - 12, x2: scx, y2: scy + sr + 12, stroke: 'var(--plot-zero)', 'stroke-dasharray': '4 3', 'stroke-width': 1 }));

  const ptCoords = [
    { id: 'A', x: scx, y: scy - sr, lx: scx + 14, ly: scy - sr - 8, anchor: 'start' },
    { id: 'B', x: scx, y: scy + sr, lx: scx + 14, ly: scy + sr + 14, anchor: 'start' },
    { id: 'C', x: scx + sr, y: scy, lx: scx + sr + 12, ly: scy + 4, anchor: 'start' },
    { id: 'D', x: scx - sr, y: scy, lx: scx - sr - 12, ly: scy + 4, anchor: 'end' },
  ];

  for (const pc of ptCoords) {
    const isCrit = pc.id === critId;
    if (isCrit) {
      svg.appendChild(svgEl('circle', { cx: pc.x, cy: pc.y, r: 10, fill: 'var(--danger-soft)', stroke: 'var(--danger)', 'stroke-width': 1.8 }));
    }
    svg.appendChild(
      svgEl('circle', {
        cx: pc.x,
        cy: pc.y,
        r: isCrit ? 5.5 : 4.2,
        fill: isCrit ? 'var(--danger)' : 'var(--series-1)',
      })
    );
    svg.appendChild(
      svgEl('text', {
        x: pc.lx,
        y: pc.ly,
        fill: isCrit ? 'var(--danger)' : 'var(--text-primary)',
        'text-anchor': pc.anchor,
        'font-size': 12,
        'font-weight': 700,
        'font-family': 'var(--font-mono)',
        direction: 'ltr',
      }, [isCrit ? `${pc.id} ★` : pc.id])
    );
  }

  svg.appendChild(
    svgEl('text', {
      x: 455,
      y: height - 8,
      fill: 'var(--danger)',
      'text-anchor': 'middle',
      'font-size': 10.5,
      'font-weight': 700,
      'font-family': 'var(--font-sans)',
    }, [`נקודה קריטית ${lri(critId)} — ${lri(`σ_vM = ${fmt(res.criticalPoint.sigmaVM / 1e6)} MPa`)}`])
  );

  return svg;
}

/**
 * SVG Vertical Column Buckling Mode Shape & End Conditions Schematic.
 */
export function renderBucklingSchematicSvg(res, { width = 320, height = 310 } = {}) {
  const { L, appliedLoad } = res.input;
  const ec = res.endCondition.id;
  const { xi, disp } = bucklingModeShape(ec, 64);

  const svg = createSvg(width, height, {
    'aria-label': `מצב קריסה של עמוד (${res.endCondition.name}) באורך ${fmt(L)} מטר`,
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width, height, rx: 6, fill: 'var(--plot-bg)' }));

  const cx = 158;
  const yBot = height - 54;
  const yTop = 64;
  const colH = yBot - yTop;
  const amp = 42;

  // Undeformed vertical centerline (dashed)
  svg.appendChild(
    svgEl('line', {
      x1: cx,
      y1: yBot,
      x2: cx,
      y2: yTop,
      stroke: 'var(--plot-zero)',
      'stroke-width': 2,
      'stroke-dasharray': '5 4',
    })
  );

  // Buckled mode shape curve
  const pathPts = xi.map((t, i) => {
    const px = cx + disp[i] * amp;
    const py = yBot - t * colH;
    return `${i === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`;
  });
  const modeColor = res.isSafe ? 'var(--series-1)' : 'var(--danger)';
  svg.appendChild(
    svgEl('path', {
      d: pathPts.join(' '),
      fill: 'none',
      stroke: modeColor,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
    })
  );

  // Bottom support at (cx, yBot)
  if (ec === 'pinned-pinned') {
    svg.appendChild(drawPinSupport(cx, yBot, 16, 'var(--plot-axis)'));
  } else {
    // Fixed base horizontal hatched wall
    svg.appendChild(svgEl('line', { x1: cx - 32, y1: yBot, x2: cx + 32, y2: yBot, stroke: 'var(--plot-axis)', 'stroke-width': 3 }));
    for (let xx = cx - 28; xx <= cx + 28; xx += 8) {
      svg.appendChild(svgEl('line', { x1: xx, y1: yBot, x2: xx - 6, y2: yBot + 9, stroke: 'var(--plot-axis)', 'stroke-width': 1.3 }));
    }
  }

  // Top support at (topX, yTop)
  const topX = cx + disp[disp.length - 1] * amp;
  if (ec === 'pinned-pinned' || ec === 'fixed-pinned') {
    // Guided pin at top
    svg.appendChild(svgEl('circle', { cx, cy: yTop, r: 4.5, fill: 'var(--plot-bg)', stroke: 'var(--plot-axis)', 'stroke-width': 2 }));
    svg.appendChild(svgEl('line', { x1: cx - 18, y1: yTop - 9, x2: cx - 18, y2: yTop + 9, stroke: 'var(--plot-axis)', 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('line', { x1: cx + 18, y1: yTop - 9, x2: cx + 18, y2: yTop + 9, stroke: 'var(--plot-axis)', 'stroke-width': 1.5 }));
  } else if (ec === 'fixed-fixed') {
    // Vertically guided clamped block
    svg.appendChild(svgEl('rect', { x: cx - 22, y: yTop - 8, width: 44, height: 8, fill: 'var(--surface-subtle)', stroke: 'var(--plot-axis)', 'stroke-width': 1.8 }));
  }

  // Compressive load P arrow at top
  svg.appendChild(
    drawArrow(topX, 16, topX, yTop - 10, {
      color: 'var(--series-2)',
      strokeWidth: 2.6,
      headSize: 7.5,
    })
  );
  svg.appendChild(
    svgEl('text', {
      x: topX + 10,
      y: 34,
      fill: 'var(--series-2)',
      'font-size': 11.5,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [appliedLoad > 0 ? `P = ${fmt(appliedLoad / 1e3)} kN` : 'P'])
  );

  // Dimension bracket for L on left side
  const dimX = 68;
  svg.appendChild(svgEl('line', { x1: dimX, y1: yTop, x2: dimX, y2: yBot, stroke: 'var(--text-muted)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: dimX - 5, y1: yTop, x2: dimX + 5, y2: yTop, stroke: 'var(--text-muted)', 'stroke-width': 1.2 }));
  svg.appendChild(svgEl('line', { x1: dimX - 5, y1: yBot, x2: dimX + 5, y2: yBot, stroke: 'var(--text-muted)', 'stroke-width': 1.2 }));
  svg.appendChild(
    svgEl('text', {
      x: dimX - 6,
      y: (yTop + yBot) * 0.5,
      fill: 'var(--text-secondary)',
      'text-anchor': 'end',
      'font-size': 10.5,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`L = ${fmt(L)} m`])
  );

  // Effective length & K badge on right
  svg.appendChild(
    svgEl('text', {
      x: width - 14,
      y: 120,
      fill: 'var(--accent)',
      'text-anchor': 'end',
      'font-size': 11.5,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`K = ${fmt(res.K)}`])
  );
  svg.appendChild(
    svgEl('text', {
      x: width - 14,
      y: 138,
      fill: 'var(--text-secondary)',
      'text-anchor': 'end',
      'font-size': 11,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`L_e = ${fmt(res.Le)} m`])
  );
  svg.appendChild(
    svgEl('text', {
      x: width - 14,
      y: 156,
      fill: 'var(--text-secondary)',
      'text-anchor': 'end',
      'font-size': 11,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [`λ = ${fmt(res.slenderness)}`])
  );

  // Bottom status caption
  svg.appendChild(
    svgEl('text', {
      x: width * 0.5,
      y: height - 10,
      fill: modeColor,
      'text-anchor': 'middle',
      'font-size': 11,
      'font-weight': 700,
      'font-family': 'var(--font-sans)',
    }, [`P_cr = ${fmt(res.PcrDesign / 1e3)} kN  (${res.regime === 'euler' ? 'אוילר' : 'ג׳ונסון'})`])
  );

  return svg;
}
