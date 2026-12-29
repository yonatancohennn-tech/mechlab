/**
 * Offline SVG Free-Body / Load Schematic renderer for Module 1 (Beams).
 * Draws supports, point loads, uniform/trapezoidal/triangular distributed loads,
 * concentrated moments, optional reaction vectors, optional deflected elastic curve,
 * and synchronized cross-section probe cursor.
 */

import { formatNum } from '../../core/math.js';
import {
  createSvg,
  svgEl,
  drawArrow,
  drawPinSupport,
  drawRollerSupport,
  drawFixedSupport,
} from '../../plot/svg.js';

function fmtKN(n) {
  return formatNum(n / 1e3, { sigFigs: 3 });
}

/**
 * Draw a curved moment arc centered at (cx, cy) with radius r.
 * `clockwise = true` draws a CW arrow (↻); `false` draws a CCW arrow (↺).
 */
function drawMomentArc(
  cx,
  cy,
  r,
  clockwise,
  { color, label = null, labelDy = -r - 10, labelX = cx, labelAnchor = 'middle' } = {}
) {
  // Arc from top-left (~215 deg) around top to right (~35 deg) in SVG screen coords (y down)
  // Note: in SVG y-down coords, increasing angle is CLOCKWISE!
  const startDeg = clockwise ? 205 : -25;
  const endDeg = clockwise ? 335 : -155;
  const toRad = (d) => (d * Math.PI) / 180;
  const a1 = toRad(startDeg);
  const a2 = toRad(endDeg);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const x2 = cx + r * Math.cos(a2);
  const y2 = cy + r * Math.sin(a2);
  const sweep = clockwise ? 1 : 0;

  // Tangent direction at endpoint a2
  const tangent = clockwise ? a2 + Math.PI / 2 : a2 - Math.PI / 2;
  const head = 7;
  const hx1 = x2 - head * Math.cos(tangent - Math.PI / 6);
  const hy1 = y2 - head * Math.sin(tangent - Math.PI / 6);
  const hx2 = x2 - head * Math.cos(tangent + Math.PI / 6);
  const hy2 = y2 - head * Math.sin(tangent + Math.PI / 6);

  const g = svgEl('g', { class: 'ml-svg-moment' }, [
    svgEl('path', {
      d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      fill: 'none',
      stroke: color,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    }),
    svgEl('polygon', {
      points: `${x2.toFixed(2)},${y2.toFixed(2)} ${hx1.toFixed(2)},${hy1.toFixed(2)} ${hx2.toFixed(2)},${hy2.toFixed(2)}`,
      fill: color,
    }),
  ]);

  if (label) {
    g.appendChild(
      svgEl(
        'text',
        {
          x: labelX,
          y: cy + labelDy,
          fill: color,
          'text-anchor': labelAnchor,
          'font-size': 11.5,
          'font-weight': 600,
          'font-family': 'var(--font-mono)',
          direction: 'ltr',
          'unicode-bidi': 'isolate',
        },
        [label]
      )
    );
  }
  return g;
}

/**
 * Render an SVG schematic of the beam, loads, supports, optional reactions & deflected curve.
 */
export function renderBeamSchematic(
  config,
  solution = null,
  { showReactions = true, showDeflected = true, probeX = null, width = 700, height = 256 } = {}
) {
  const L = Math.max(1e-6, Number(config.L) || 1);
  const supports = config.supports || [];
  const loads = config.loads || [];

  const padL = 92;
  const padR = 92;
  const beamY = 124;
  const beamH = 12;
  const spanPx = width - padL - padR;
  const sx = (x) => padL + (x / L) * spanPx;

  const svg = createSvg(width, height, {
    'aria-label': `תרשים סכמטי של קורה באורך ${formatNum(L)} מטר`,
  });

  // Clean plot background
  svg.appendChild(
    svgEl('rect', {
      x: 0,
      y: 0,
      width,
      height,
      rx: 6,
      fill: 'var(--plot-bg)',
    })
  );

  // Determine load scaling maxima
  let maxQ = 0;
  let maxP = 0;
  for (const ld of loads) {
    if (ld.type === 'distributed') {
      maxQ = Math.max(maxQ, Math.abs(ld.q1 || 0), Math.abs(ld.q2 ?? ld.q1 ?? 0));
    } else if (ld.type === 'point') {
      maxP = Math.max(maxP, Math.abs(ld.P || 0));
    }
  }

  // 1. Distributed loads (drawn behind point loads and beam body)
  for (const ld of loads) {
    if (ld.type !== 'distributed') continue;
    const x1 = Math.min(ld.x1, ld.x2);
    const x2 = Math.max(ld.x1, ld.x2);
    if (x2 - x1 <= 1e-9) continue;
    const q1 = ld.x1 <= ld.x2 ? ld.q1 : ld.q2;
    const q2 = ld.x1 <= ld.x2 ? (ld.q2 ?? ld.q1) : ld.q1;
    const maxLocal = Math.max(Math.abs(q1), Math.abs(q2));
    if (maxLocal <= 1e-9) continue;

    const scaleH = maxQ > 0 ? 46 / maxQ : 0;
    const px1 = sx(x1);
    const px2 = sx(x2);
    const baseY1 = q1 >= 0 ? beamY - beamH / 2 : beamY + beamH / 2;
    const baseY2 = q2 >= 0 ? beamY - beamH / 2 : beamY + beamH / 2;
    const topY1 = q1 >= 0 ? baseY1 - Math.abs(q1) * scaleH : baseY1 + Math.abs(q1) * scaleH;
    const topY2 = q2 >= 0 ? baseY2 - Math.abs(q2) * scaleH : baseY2 + Math.abs(q2) * scaleH;

    // Only draw simple filled trapezoid if same sign (otherwise sample)
    const polyPts =
      q1 * q2 >= 0
        ? `${px1.toFixed(1)},${baseY1} ${px1.toFixed(1)},${topY1.toFixed(1)} ${px2.toFixed(1)},${topY2.toFixed(1)} ${px2.toFixed(1)},${baseY2}`
        : `${px1.toFixed(1)},${beamY} ${px1.toFixed(1)},${topY1.toFixed(1)} ${px2.toFixed(1)},${topY2.toFixed(1)} ${px2.toFixed(1)},${beamY}`;

    svg.appendChild(
      svgEl('polygon', {
        points: polyPts,
        fill: 'var(--series-1)',
        'fill-opacity': 0.14,
        stroke: 'var(--series-1)',
        'stroke-width': 1.4,
      })
    );

    // Distributed load arrows
    const arrowCount = Math.max(3, Math.min(12, Math.round((px2 - px1) / 34) + 1));
    for (let k = 0; k < arrowCount; k++) {
      const t = arrowCount === 1 ? 0.5 : k / (arrowCount - 1);
      const ax = px1 + t * (px2 - px1);
      const qv = q1 + t * (q2 - q1);
      const len = Math.abs(qv) * scaleH;
      if (len < 7) continue;
      if (qv >= 0) {
        svg.appendChild(
          drawArrow(ax, beamY - beamH / 2 - len, ax, beamY - beamH / 2 - 2, {
            color: 'var(--series-1)',
            strokeWidth: 1.4,
            headSize: 5.5,
          })
        );
      } else {
        svg.appendChild(
          drawArrow(ax, beamY + beamH / 2 + len, ax, beamY + beamH / 2 + 2, {
            color: 'var(--series-1)',
            strokeWidth: 1.4,
            headSize: 5.5,
          })
        );
      }
    }

    // Labels for distributed load intensity
    const isUniform = Math.abs(q1 - q2) <= 1e-6 * maxLocal;
    if (isUniform) {
      const labelY = q1 >= 0 ? Math.min(topY1, topY2) - 8 : Math.max(topY1, topY2) + 15;
      // Avoid overlapping point loads or concentrated moments positioned near the UDL midpoint
      const midPx = (px1 + px2) * 0.5;
      const nearbyObstacles = loads
        .filter(
          (other) =>
            (other.type === 'point' && Math.abs(other.P) > 1e-9 && (q1 >= 0 ? other.P > 0 : other.P < 0)) ||
            (other.type === 'moment' && Math.abs(other.M) > 1e-9 && q1 >= 0)
        )
        .map((other) => sx(other.x));
      let labelX = midPx;
      const collidesAt = (cx) => nearbyObstacles.some((ox) => Math.abs(ox - cx) < 64);
      if (collidesAt(labelX) && px2 - px1 > 120) {
        const candidates = [
          px1 + (px2 - px1) * 0.25,
          px1 + (px2 - px1) * 0.75,
          px1 + (px2 - px1) * 0.32,
          px1 + (px2 - px1) * 0.68,
        ];
        let bestX = labelX;
        let bestMinDist = -1;
        for (const cand of candidates) {
          const minDist = Math.min(...nearbyObstacles.map((ox) => Math.abs(ox - cand)));
          if (minDist > bestMinDist) {
            bestMinDist = minDist;
            bestX = cand;
          }
        }
        labelX = bestX;
      }
      svg.appendChild(
        svgEl(
          'text',
          {
            x: labelX,
            y: Math.max(18, Math.min(height - 32, labelY)),
            fill: 'var(--series-1)',
            'text-anchor': 'middle',
            'font-size': 12,
            'font-weight': 600,
            'font-family': 'var(--font-mono)',
            direction: 'ltr',
          },
          [`q = ${fmtKN(Math.abs(q1))} kN/m`]
        )
      );
    } else {
      if (Math.abs(q1) > 1e-6) {
        svg.appendChild(
          svgEl(
            'text',
            {
              x: px1 + 4,
              y: Math.max(18, q1 >= 0 ? topY1 - 7 : topY1 + 15),
              fill: 'var(--series-1)',
              'text-anchor': 'start',
              'font-size': 11.5,
              'font-weight': 600,
              'font-family': 'var(--font-mono)',
              direction: 'ltr',
            },
            [`${fmtKN(Math.abs(q1))} kN/m`]
          )
        );
      }
      if (Math.abs(q2) > 1e-6) {
        svg.appendChild(
          svgEl(
            'text',
            {
              x: px2 - 4,
              y: Math.max(18, q2 >= 0 ? topY2 - 7 : topY2 + 15),
              fill: 'var(--series-1)',
              'text-anchor': 'end',
              'font-size': 11.5,
              'font-weight': 600,
              'font-family': 'var(--font-mono)',
              direction: 'ltr',
            },
            [`${fmtKN(Math.abs(q2))} kN/m`]
          )
        );
      }
    }
  }

  // 2. Beam structural body
  svg.appendChild(
    svgEl('rect', {
      x: padL,
      y: beamY - beamH / 2,
      width: spanPx,
      height: beamH,
      rx: 2,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2,
    })
  );

  // Neutral axis dashed centerline
  svg.appendChild(
    svgEl('line', {
      x1: padL,
      y1: beamY,
      x2: padL + spanPx,
      y2: beamY,
      stroke: 'var(--plot-zero)',
      'stroke-width': 1,
      'stroke-dasharray': '4 4',
    })
  );

  // 3. Optional deflected elastic curve overlay (exaggerated scale)
  if (showDeflected && solution && Math.abs(solution.extrema.maxAbsDeflection.value) > 1e-15) {
    const wMaxAbs = Math.abs(solution.extrema.maxAbsDeflection.value);
    const maxPxDefl = 22;
    const pts = [];
    const nSample = 80;
    for (let i = 0; i <= nSample; i++) {
      const xi = (L * i) / nSample;
      const st = solution.evaluateAt(xi, i === nSample ? 'left' : 'right');
      // w > 0 is UPWARD, so in SVG (y downward) subtract
      const py = beamY - (st.w / wMaxAbs) * maxPxDefl;
      pts.push(`${i === 0 ? 'M' : 'L'}${sx(xi).toFixed(2)},${py.toFixed(2)}`);
    }
    svg.appendChild(
      svgEl('path', {
        d: pts.join(' '),
        fill: 'none',
        stroke: 'var(--series-5)',
        'stroke-width': 2.2,
        'stroke-dasharray': '6 4',
      })
    );
  }

  // 4. Supports
  for (const s of supports) {
    const px = sx(s.x);
    if (s.type === 'pin') {
      svg.appendChild(drawPinSupport(px, beamY + beamH / 2, 18, 'var(--plot-axis)'));
    } else if (s.type === 'roller') {
      svg.appendChild(drawRollerSupport(px, beamY + beamH / 2, 18, 'var(--plot-axis)'));
    } else if (s.type === 'fixed') {
      if (s.x <= 1e-6 * L) {
        svg.appendChild(drawFixedSupport(px, beamY, 58, 'left', 'var(--plot-axis)'));
      } else if (s.x >= L * (1 - 1e-6)) {
        svg.appendChild(drawFixedSupport(px, beamY, 58, 'right', 'var(--plot-axis)'));
      } else {
        svg.appendChild(drawFixedSupport(px, beamY, 52, 'left', 'var(--plot-axis)'));
        svg.appendChild(drawFixedSupport(px, beamY, 52, 'right', 'var(--plot-axis)'));
      }
    }

    // Support letter badge
    svg.appendChild(
      svgEl(
        'text',
        {
          x: px,
          y: beamY + 42,
          fill: 'var(--text-primary)',
          'text-anchor': 'middle',
          'font-size': 12.5,
          'font-weight': 700,
          'font-family': 'var(--font-mono)',
          direction: 'ltr',
        },
        [s.label || '']
      )
    );
  }

  // 5. Point loads
  for (const ld of loads) {
    if (ld.type !== 'point' || Math.abs(ld.P) <= 1e-9) continue;
    const px = sx(ld.x);
    const coveredByDownwardUdl = loads.some(
      (u) =>
        u.type === 'distributed' &&
        Math.min(u.x1, u.x2) <= ld.x &&
        Math.max(u.x1, u.x2) >= ld.x &&
        Math.max(u.q1 || 0, u.q2 ?? u.q1 ?? 0) > 0
    );
    const arrowLen = maxP > 0 ? 32 + 22 * (Math.abs(ld.P) / maxP) : 44;
    const label = `${fmtKN(Math.abs(ld.P))} kN`;
    if (ld.P > 0) {
      // Downward load above beam (lift above UDL envelope when overlapping)
      const effectiveLen = coveredByDownwardUdl ? Math.max(arrowLen, 62) : arrowLen;
      const yTop = Math.max(30, beamY - beamH / 2 - effectiveLen);
      svg.appendChild(
        drawArrow(px, yTop, px, beamY - beamH / 2 - 2, {
          color: 'var(--series-2)',
          strokeWidth: 2.5,
          headSize: 8,
          label,
        })
      );
    } else {
      // Upward load below beam
      const yBot = Math.min(height - 34, beamY + beamH / 2 + arrowLen);
      svg.appendChild(
        drawArrow(px, yBot, px, beamY + beamH / 2 + 2, {
          color: 'var(--series-2)',
          strokeWidth: 2.5,
          headSize: 8,
        })
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: px,
            y: yBot + 14,
            fill: 'var(--series-2)',
            'text-anchor': 'middle',
            'font-size': 12,
            'font-weight': 600,
            'font-family': 'var(--font-mono)',
            direction: 'ltr',
          },
          [label]
        )
      );
    }
  }

  // 6. Concentrated external moments
  for (const ld of loads) {
    if (ld.type !== 'moment' || Math.abs(ld.M) <= 1e-9) continue;
    const px = sx(ld.x);
    const cw = ld.M > 0;
    const label = `${fmtKN(Math.abs(ld.M))} kN·m ${cw ? '↻' : '↺'}`;
    svg.appendChild(
      drawMomentArc(px, beamY, 21, cw, {
        color: 'var(--series-4)',
        label,
        labelDy: -28,
      })
    );
  }

  // 7. Computed Reaction Vectors (Free Body Diagram overlay)
  if (showReactions && solution && Array.isArray(solution.reactions)) {
    for (const r of solution.reactions) {
      const px = sx(r.x);
      if (Math.abs(r.Ry) > 1e-6) {
        const up = r.Ry > 0;
        const yStart = up ? beamY + 76 : beamY + 48;
        const yEnd = up ? beamY + 48 : beamY + 76;
        svg.appendChild(
          drawArrow(px, yStart, px, yEnd, {
            color: 'var(--series-3)',
            strokeWidth: 2.2,
            headSize: 7,
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: px,
              y: beamY + 91,
              fill: 'var(--series-3)',
              'text-anchor': 'middle',
              'font-size': 11.5,
              'font-weight': 700,
              'font-family': 'var(--font-mono)',
              direction: 'ltr',
            },
            [`R${r.label}=${fmtKN(Math.abs(r.Ry))} kN`]
          )
        );
      }
      if (r.type === 'fixed' && Math.abs(r.Mr) > 1e-6) {
        // Mr > 0 is CCW (clockwise = false)
        const cw = r.Mr < 0;
        const isLeftWall = r.x <= 1e-6 * L;
        const isRightWall = r.x >= L * (1 - 1e-6);
        const offsetX = isLeftWall
          ? px - 30
          : isRightWall
            ? px + 30
            : px;
        const labelX = isLeftWall
          ? px - 8
          : isRightWall
            ? px + 8
            : px;
        const labelAnchor = isLeftWall
          ? 'end'
          : isRightWall
            ? 'start'
            : 'middle';
        svg.appendChild(
          drawMomentArc(offsetX, beamY, 15, cw, {
            color: 'var(--series-3)',
            label: `M${r.label}=${fmtKN(Math.abs(r.Mr))} kN·m`,
            labelDy: -38,
            labelX,
            labelAnchor,
          })
        );
      }
    }
  }

  // 8. Synchronized cross-section probe cursor
  if (probeX !== null && Number.isFinite(probeX)) {
    const px = sx(Math.max(0, Math.min(L, probeX)));
    svg.appendChild(
      svgEl('line', {
        x1: px,
        y1: 14,
        x2: px,
        y2: height - 24,
        stroke: 'var(--danger)',
        'stroke-width': 1.5,
        'stroke-dasharray': '4 3',
      })
    );
    svg.appendChild(
      svgEl('circle', {
        cx: px,
        cy: beamY,
        r: 4.5,
        fill: 'var(--danger)',
      })
    );
  }

  // 9. Bottom x-axis dimension bar with key positions
  const dimY = height - 18;
  svg.appendChild(
    svgEl('line', {
      x1: padL,
      y1: dimY,
      x2: padL + spanPx,
      y2: dimY,
      stroke: 'var(--plot-axis)',
      'stroke-width': 1.2,
    })
  );

  const keyXs = solution ? solution.events : [0, L];
  let lastLabelX = -1e9;
  for (const xv of keyXs) {
    const px = sx(xv);
    svg.appendChild(
      svgEl('line', {
        x1: px,
        y1: dimY - 4,
        x2: px,
        y2: dimY + 4,
        stroke: 'var(--plot-axis)',
        'stroke-width': 1.2,
      })
    );
    if (px - lastLabelX >= 42 || xv === L) {
      svg.appendChild(
        svgEl(
          'text',
          {
            x: px,
            y: dimY + 14,
            fill: 'var(--text-muted)',
            'text-anchor': 'middle',
            'font-size': 11.5,
            'font-family': 'var(--font-mono)',
            direction: 'ltr',
          },
          [`${formatNum(xv)} m`]
        )
      );
      lastLabelX = px;
    }
  }

  // Subtle legend in top corner
  const legendItems = [
    { color: 'var(--series-2)', text: 'P' },
    { color: 'var(--series-1)', text: 'q(x)' },
    { color: 'var(--series-4)', text: 'M₀' },
    ...(showReactions ? [{ color: 'var(--series-3)', text: 'R, Mᵣ' }] : []),
    ...(showDeflected ? [{ color: 'var(--series-5)', text: 'w(x)' }] : []),
  ];
  let lx = width - 16;
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const it = legendItems[i];
    svg.appendChild(
      svgEl(
        'text',
        {
          x: lx,
          y: 16,
          fill: it.color,
          'text-anchor': 'end',
          'font-size': 11.5,
          'font-weight': 700,
          'font-family': 'var(--font-mono)',
          direction: 'ltr',
        },
        [it.text]
      )
    );
    lx -= it.text.length * 7.6 + 15;
  }

  return svg;
}
