/**
 * Module 3 (Particle & Rigid-Body Kinematics / Dynamics — קינמטיקה ודינמיקה)
 * Complete interactive engineering study module:
 * - Tab 1: Theory & Derivations (n-t, polar/Coriolis, projectile + drag, slider-crank, 4-bar Grashof)
 * - Tab 2: Interactive Lab with 5 cohesive animated sub-labs:
 *          (a) Normal-Tangential (n-t) with osculating circle & vector decomposition
 *          (b) Polar (r-theta) with rotating slotted arm, collar & Coriolis highlight
 *          (c) Projectile Motion (vacuum vs linear/quadratic drag, wind & flight animation)
 *          (d) Slider-Crank Mechanism (60fps animation, inline/offset, x/v/a cycle diagrams & torque)
 *          (e) 4-Bar Linkage (Grashof classifier, 60fps animation, coupler curve & transmission angle)
 * - Tab 3: Live Hebrew step-by-step derivation synced to the active sub-lab
 * - Tab 4: 10 deterministic seeded practice problems with checked answers & full Hebrew solutions
 */

import { formatNum, clamp } from '../../core/math.js';
import {
  GRAVITY_PRESETS,
  NT_PRESETS,
  POLAR_PRESETS,
  PROJECTILE_PRESETS,
  SLIDER_CRANK_PRESETS,
  FOUR_BAR_PRESETS,
  analyzeNT,
  evaluateCurveNT,
  sampleCurveNT,
  analyzePolar,
  evaluatePolarTrajectory,
  samplePolarTrajectory,
  solveProjectile,
  solveSliderCrank,
  sampleSliderCrankCycle,
  classifyFourBar,
  solveFourBar,
  sampleFourBarCycle,
  buildNTSteps,
  buildPolarSteps,
  buildProjectileSteps,
  buildSliderCrankSteps,
  buildFourBarSteps,
} from '../../core/kinematics.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { AnimationLoop, prefersReducedMotion } from '../../plot/animation.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, kpiCard, bidiNodes, isolateBidiString, lri } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { renderKinematicsTheory } from './theory.js';
import {
  renderNTSchematicSvg,
  renderPolarSchematicSvg,
  renderProjectileSchematicSvg,
  renderSliderCrankSchematicSvg,
  renderFourBarSchematicSvg,
} from './schematic.js';
import { generateKinematicsProblems } from './practice.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function canUseRaf() {
  return typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function';
}

/**
 * Draw a crisp arrow on Canvas 2D in pixel coordinates with optional mono label.
 */
function drawPxArrow(ctx, x0, y0, x1, y1, color, { lineWidth = 2.4, head = 8, label = null, font = '11px monospace', rect = null } = {}) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 2) return;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(ang - Math.PI / 6), y1 - head * Math.sin(ang - Math.PI / 6));
  ctx.lineTo(x1 - head * Math.cos(ang + Math.PI / 6), y1 - head * Math.sin(ang + Math.PI / 6));
  ctx.closePath();
  ctx.fill();

  if (label) {
    ctx.font = `600 ${font}`;
    let align = dx >= 0 ? 'left' : 'right';
    let baseline = dy >= 0 ? 'top' : 'bottom';
    let tx = x1 + (dx >= 0 ? 5 : -5);
    let ty = y1 + (dy >= 0 ? 3 : -3);
    if (rect) {
      const pad = 4;
      const tw = ctx.measureText(label).width;
      if (align === 'left' && tx + tw > rect.right - pad) {
        align = 'right';
        tx = Math.min(rect.right - pad, x1 - 5);
      } else if (align === 'right' && tx - tw < rect.left + pad) {
        align = 'left';
        tx = Math.max(rect.left + pad, x1 + 5);
      }
      tx = clamp(tx, rect.left + pad, rect.right - pad);
      if (baseline === 'top' && ty + 13 > rect.bottom - pad) {
        baseline = 'bottom';
        ty = Math.min(rect.bottom - pad, y1 - 4);
      } else if (baseline === 'bottom' && ty - 13 < rect.top + pad) {
        baseline = 'top';
        ty = Math.max(rect.top + pad, y1 + 4);
      }
      ty = clamp(ty, rect.top + pad, rect.bottom - pad);
    }
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(label, tx, ty);
  }
  ctx.restore();
}

/**
 * Draw a grounded mechanical pin bearing in pixel coordinates.
 */
function drawCanvasGroundPin(ctx, x, y, theme, label = null) {
  ctx.save();
  ctx.strokeStyle = theme.axis;
  ctx.fillStyle = theme.surface;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 10, y + 14);
  ctx.lineTo(x + 10, y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - 14, y + 14);
  ctx.lineTo(x + 14, y + 14);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.strokeStyle = theme.text;
  ctx.stroke();

  if (label) {
    ctx.fillStyle = theme.text;
    ctx.font = `700 11px ${theme.fontMono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, x, y + 17);
  }
  ctx.restore();
}

/**
 * Draw a circular revolute pin joint in pixel coordinates.
 */
function drawCanvasJoint(ctx, x, y, theme, color, label = null, dy = -10) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.strokeStyle = color || theme.text;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  if (label) {
    ctx.fillStyle = theme.text;
    ctx.font = `700 11px ${theme.fontMono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = dy < 0 ? 'bottom' : 'top';
    ctx.fillText(label, x, y + dy);
  }
  ctx.restore();
}

/**
 * Create a reusable Play / Pause / Reset + Speed animation transport bar.
 */
function createTransportBar({ anim, onReset, onToggle, initialSpeed = 1, extraEl = null }) {
  const speeds = [0.25, 0.5, 1, 2];
  let currentSpeed = initialSpeed;

  const playBtn = h(
    'button',
    {
      type: 'button',
      className: 'ml-btn ml-btn-primary ml-btn-xs',
      onClick: () => {
        if (!canUseRaf()) return;
        const running = anim.toggle();
        syncPlayLabel(running);
        if (onToggle) onToggle(running);
      },
    },
    [h('span', { 'aria-hidden': 'true' }, '▶'), ' הפעל אנימציה']
  );

  function syncPlayLabel(isRunning) {
    playBtn.replaceChildren(
      h('span', { 'aria-hidden': 'true' }, isRunning ? '⏸' : '▶'),
      isRunning ? ' השהה' : ' הפעל אנימציה'
    );
  }

  const resetBtn = h(
    'button',
    {
      type: 'button',
      className: 'ml-btn ml-btn-xs',
      onClick: () => {
        anim.pause();
        syncPlayLabel(false);
        if (onReset) onReset();
      },
    },
    [h('span', { 'aria-hidden': 'true' }, '↺'), ' אפס']
  );

  const speedBtns = [];
  const speedGroup = h('div', { className: 'ml-kin-speed-group', role: 'group', 'aria-label': 'מהירות אנימציה' }, [
    h('span', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginInlineEnd: '0.25rem' } }, 'מהירות:'),
  ]);
  for (const sp of speeds) {
    const b = h(
      'button',
      {
        type: 'button',
        className: `ml-btn ml-kin-speed-btn${sp === currentSpeed ? ' is-active' : ''}`,
      dir: 'ltr',
        'aria-pressed': sp === currentSpeed ? 'true' : 'false',
        'aria-label': `מהירות ${sp}×`,
        onClick: () => {
          currentSpeed = sp;
          anim.setSpeed(sp);
          for (const item of speedBtns) {
            const act = item.sp === sp;
            item.btn.classList.toggle('is-active', act);
            item.btn.setAttribute('aria-pressed', act ? 'true' : 'false');
          }
        },
      },
      `${sp}×`
    );
    speedBtns.push({ sp, btn: b });
    speedGroup.appendChild(b);
  }

  const bar = h('div', { className: 'ml-kin-transport ml-no-print' }, [playBtn, resetBtn, extraEl, speedGroup]);
  return { element: bar, syncPlayLabel };
}

export function mountKinematics(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';

  const subLabs = [
    { id: 'nt', label: 'נורמל–משיק (n-t)' },
    { id: 'polar', label: 'פולארי (r-θ)' },
    { id: 'projectile', label: 'תנועה בליסטית' },
    { id: 'slider-crank', label: 'ארכובה–בוכנה' },
    { id: 'four-bar', label: 'מנגנון ארבעה מוטות' },
  ];
  let activeSubLab = 'slider-crank';

  const state = {
    nt: {
      presetId: NT_PRESETS[1].id,
      mode: 'curve',
      curveType: 'ellipse',
      R: 25,
      omega0: 0.4,
      alpha: 0.15,
      a: 12,
      b: 6,
      omega: 0.8,
      k: 0.08,
      vx0: 4.0,
      ax0: 0.5,
      x0: -5,
      A: 3.0,
      t: 0.7,
      mass: 5,
      // Direct mode parameters
      v: 20,
      vDot: 3,
      rho: 80,
      headingDeg: 25,
    },
    polar: {
      presetId: POLAR_PRESETS[0].id,
      mode: 'trajectory',
      trajType: 'archimedean',
      r0: 0.4,
      rDot0: 0.35,
      omega0: 2.0,
      alpha: 0.3,
      A: 0.5,
      Omega: 3.0,
      omega: 1.8,
      R0: 1.0,
      e: 0.45,
      k: 0.18,
      t: 1.5,
      mass: 2.0,
      // Direct mode parameters
      r: 1.5,
      rDot: 0.8,
      rDDot: -0.6,
      thetaDeg: 35,
      thetaDot: 2.5,
      thetaDDot: 1.2,
    },
    projectile: {
      presetId: PROJECTILE_PRESETS[2].id,
      v0: PROJECTILE_PRESETS[2].v0,
      angleDeg: PROJECTILE_PRESETS[2].angleDeg,
      y0: PROJECTILE_PRESETS[2].y0,
      g: PROJECTILE_PRESETS[2].g,
      dragModel: PROJECTILE_PRESETS[2].dragModel,
      dragCoeff: PROJECTILE_PRESETS[2].dragCoeff,
      mass: PROJECTILE_PRESETS[2].mass,
      windX: PROJECTILE_PRESETS[2].windX,
      tAnim: 0,
    },
    sliderCrank: {
      presetId: SLIDER_CRANK_PRESETS[1].id,
      r: SLIDER_CRANK_PRESETS[1].r,
      l: SLIDER_CRANK_PRESETS[1].l,
      e: SLIDER_CRANK_PRESETS[1].e,
      thetaDeg: SLIDER_CRANK_PRESETS[1].thetaDeg,
      omega: SLIDER_CRANK_PRESETS[1].omega,
      alpha: SLIDER_CRANK_PRESETS[1].alpha,
      massPiston: SLIDER_CRANK_PRESETS[1].massPiston,
      externalForce: SLIDER_CRANK_PRESETS[1].externalForce,
      showVectors: true,
    },
    fourBar: {
      presetId: FOUR_BAR_PRESETS[0].id,
      L1: FOUR_BAR_PRESETS[0].L1,
      L2: FOUR_BAR_PRESETS[0].L2,
      L3: FOUR_BAR_PRESETS[0].L3,
      L4: FOUR_BAR_PRESETS[0].L4,
      theta2Deg: FOUR_BAR_PRESETS[0].theta2Deg,
      omega2: FOUR_BAR_PRESETS[0].omega2,
      alpha2: FOUR_BAR_PRESETS[0].alpha2,
      assembly: FOUR_BAR_PRESETS[0].assembly,
      couplerDist: FOUR_BAR_PRESETS[0].couplerDist,
      couplerAngleDeg: FOUR_BAR_PRESETS[0].couplerAngleDeg,
      showVectors: true,
      oscDir: 1,
    },
  };

  let activePlots = [];
  let activeLoops = [];

  function destroyResources() {
    for (const loop of activeLoops) {
      try {
        loop.destroy();
      } catch {
        // ignore cleanup error
      }
    }
    activeLoops = [];
    for (const plot of activePlots) {
      try {
        plot.destroy();
      } catch {
        // ignore cleanup error
      }
    }
    activePlots = [];
  }

  // Module header
  const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes('מודול 03')),
        h('h1', { style: { marginBottom: '0.2rem' } }, 'קינמטיקה ודינמיקה'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, 'מודול מלא • חלקיקים ומנגנונים'),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('ניתוח קינמטי ודינמי מלא בקואורדינטות נורמל–משיק (n-t), קואורדינטות פולאריות ותאוצת קוריוליס, תנועה בליסטית ללא התנגדות אוויר ועם גרר, ואנימציית מנגנוני ארכובה–בוכנה וארבעה מוטות (גראשהוף ופרוידנשטיין).')
    ),
  ]);

  const body = h('div', { id: 'kin-tabpanel', role: 'tabpanel', 'aria-labelledby': `kin-tab-${activeTab}` });

  // =========================================================================
  // SUB-LAB 1: NORMAL-TANGENTIAL (n-t)
  // =========================================================================
  function renderNTSubLab(host) {
    destroyResources();
    clear(host);
    const ns = state.nt;

    host.appendChild(h('h2', { className: 'sr-only' }, 'קינמטיקה ודינמיקה במערכת נורמל–משיק'));

    const presetGrid = h('div', { className: 'ml-kin-presets', role: 'group', 'aria-label': 'תרחישי נורמל–משיק מוכנים' });
    for (const pr of NT_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-kin-preset-btn${ns.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': ns.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              Object.assign(ns, pr, { presetId: pr.id });
              renderNTSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'תרחישי נורמל–משיק מוכנים'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'a = v̇·e_t + (v²/ρ)·e_n'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });

    const canvasPath = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 340, 'aria-label': 'מסלול חלקיק במערכת נורמל–משיק ומעגל נושק' });
    const canvasHist = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 235, 'aria-label': 'התפתחות תאוצות a_t, a_n ו-|a| בזמן' });
    const plotPath = new CanvasPlot2D(canvasPath, {});
    const plotHist = new CanvasPlot2D(canvasHist, {});
    activePlots = [plotPath, plotHist];

    // Mode switcher (Curve animation vs Direct v, vDot, rho)
    const modeCard = h('div', { className: 'ml-card' }, [
      h('h3', { style: { marginBottom: '0.6rem' } }, 'אופן הניתוח'),
      h('div', { className: 'ml-kin-mode-row', role: 'group', 'aria-label': 'אופן הניתוח במערכת נורמל–משיק' }, [
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs${ns.mode === 'curve' ? ' ml-btn-primary' : ''}`,
            'aria-pressed': ns.mode === 'curve' ? 'true' : 'false',
            onClick: () => {
              ns.mode = 'curve';
              renderNTSubLab(host);
            },
          },
          'מסלול פרמטרי + אנימציה'
        ),
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs${ns.mode === 'direct' ? ' ml-btn-primary' : ''}`,
            'aria-pressed': ns.mode === 'direct' ? 'true' : 'false',
            onClick: () => {
              ns.mode = 'direct';
              renderNTSubLab(host);
            },
          },
          bidiNodes('קלט ישיר (v, v̇, ρ)')
        ),
      ]),
    ]);
    controlsCol.appendChild(modeCard);

    let timeSlider = null;
    const massSlider = createSliderField({
      id: 'nt-mass',
      label: 'מסת הגוף m',
      min: 1,
      max: 2000,
      step: 1,
      value: ns.mass,
      unit: 'kg',
      onChange: (v) => {
        ns.mass = Math.max(0.1, v);
        updateNT();
      },
    });

    if (ns.mode === 'curve') {
      const curveSel = h(
        'select',
        {
          id: 'nt-curve-type',
          className: 'ml-input',
          onChange: () => {
            ns.curveType = curveSel.value;
            ns.presetId = null;
            ns.t = 0.5;
            renderNTSubLab(host);
          },
        },
        [
          h('option', { value: 'ellipse' }, isolateBidiString('אליפסה x = a·cos(ωt), y = b·sin(ωt)')),
          h('option', { value: 'circle' }, isolateBidiString('מעגל מואץ R, ω₀, α')),
          h('option', { value: 'parabola' }, isolateBidiString('מסילה פרבולית y = k·x²')),
          h('option', { value: 'sine' }, isolateBidiString('כביש גלי y = A·sin(k·x)')),
        ]
      );
      curveSel.value = ns.curveType;

      const paramSliders = [];
      if (ns.curveType === 'circle') {
        paramSliders.push(
          createSliderField({ id: 'nt-R', label: 'רדיוס מעגל R', min: 5, max: 60, step: 1, value: ns.R, unit: 'm', onChange: (v) => { ns.R = v; updateNT(); } }),
          createSliderField({ id: 'nt-w0', label: 'מהירות זוויתית ω₀', min: 0.1, max: 3, step: 0.05, value: ns.omega0, unit: 'rad/s', onChange: (v) => { ns.omega0 = v; updateNT(); } }),
          createSliderField({ id: 'nt-al', label: 'תאוצה זוויתית α', min: -1, max: 1, step: 0.05, value: ns.alpha, unit: 'rad/s²', onChange: (v) => { ns.alpha = v; updateNT(); } })
        );
      } else if (ns.curveType === 'ellipse') {
        paramSliders.push(
          createSliderField({ id: 'nt-a', label: 'חצי ציר ראשי a', min: 4, max: 25, step: 0.5, value: ns.a, unit: 'm', onChange: (v) => { ns.a = v; updateNT(); } }),
          createSliderField({ id: 'nt-b', label: 'חצי ציר משני b', min: 2, max: 20, step: 0.5, value: ns.b, unit: 'm', onChange: (v) => { ns.b = v; updateNT(); } }),
          createSliderField({ id: 'nt-om', label: 'תדירות זוויתית ω', min: 0.2, max: 2.5, step: 0.05, value: ns.omega, unit: 'rad/s', onChange: (v) => { ns.omega = v; updateNT(); } })
        );
      } else if (ns.curveType === 'parabola') {
        paramSliders.push(
          createSliderField({ id: 'nt-k', label: 'מקדם פרבולה k', min: 0.02, max: 0.3, step: 0.01, value: ns.k, unit: '1/m', onChange: (v) => { ns.k = v; updateNT(); } }),
          createSliderField({ id: 'nt-vx0', label: 'מהירות אופקית v_x0', min: 1, max: 12, step: 0.2, value: ns.vx0, unit: 'm/s', onChange: (v) => { ns.vx0 = v; updateNT(); } }),
          createSliderField({ id: 'nt-ax0', label: 'תאוצה אופקית a_x', min: -2, max: 3, step: 0.1, value: ns.ax0, unit: 'm/s²', onChange: (v) => { ns.ax0 = v; updateNT(); } })
        );
      } else {
        paramSliders.push(
          createSliderField({ id: 'nt-A', label: 'משרעת גל A', min: 0.5, max: 8, step: 0.25, value: ns.A, unit: 'm', onChange: (v) => { ns.A = v; updateNT(); } }),
          createSliderField({ id: 'nt-ks', label: 'מספר גל k', min: 0.1, max: 0.6, step: 0.02, value: ns.k, unit: '1/m', onChange: (v) => { ns.k = v; updateNT(); } }),
          createSliderField({ id: 'nt-vxs', label: 'מהירות אופקית v_x', min: 1, max: 15, step: 0.5, value: ns.vx0, unit: 'm/s', onChange: (v) => { ns.vx0 = v; updateNT(); } })
        );
      }

      const probe = evaluateCurveNT(ns);
      timeSlider = createSliderField({
        id: 'nt-t',
        label: 'זמן t',
        min: probe.tRange[0],
        max: Number(probe.tRange[1].toFixed(2)),
        step: 0.02,
        value: Number(clamp(ns.t, probe.tRange[0], probe.tRange[1]).toFixed(2)),
        unit: 's',
        onChange: (v) => {
          ns.t = v;
          updateNT();
        },
      });

      controlsCol.appendChild(
        h('div', { className: 'ml-card' }, [
          h('h3', { style: { marginBottom: '0.6rem' } }, 'פרמטרי המסלול'),
          h('div', { className: 'ml-field' }, [h('label', { htmlFor: 'nt-curve-type', className: 'ml-field-head' }, 'משוואת מסלול'), curveSel]),
          ...paramSliders.map((s) => s.element),
          timeSlider.element,
          massSlider.element,
        ])
      );

      const anim = new AnimationLoop((_time, dt) => {
        const cur = evaluateCurveNT(ns);
        const [t0, t1] = cur.tRange;
        ns.t = t0 + ((ns.t - t0 + dt) % Math.max(t1 - t0, 0.5));
        timeSlider.setValue(Number(ns.t.toFixed(2)));
        updateNT();
      });
      activeLoops.push(anim);

      const transport = createTransportBar({
        anim,
        onReset: () => {
          ns.t = 0;
          timeSlider.setValue(0);
          updateNT();
        },
      });
      visualCol.appendChild(transport.element);
    } else {
      const vSl = createSliderField({ id: 'nt-v', label: 'מהירות משיקית v', min: 1, max: 60, step: 0.5, value: ns.v, unit: 'm/s', onChange: (v) => { ns.v = v; updateNT(); } });
      const vdSl = createSliderField({ id: 'nt-vd', label: 'תאוצה משיקית a_t = v̇', min: -15, max: 15, step: 0.25, value: ns.vDot, unit: 'm/s²', onChange: (v) => { ns.vDot = v; updateNT(); } });
      const rhoSl = createSliderField({ id: 'nt-rho', label: 'רדיוס עקמומיות ρ', min: 5, max: 200, step: 1, value: ns.rho, unit: 'm', onChange: (v) => { ns.rho = v; updateNT(); } });
      const headSl = createSliderField({ id: 'nt-hd', label: 'זווית כיוון המשיק', min: -180, max: 180, step: 5, value: ns.headingDeg, unit: '°', onChange: (v) => { ns.headingDeg = v; updateNT(); } });

      controlsCol.appendChild(
        h('div', { className: 'ml-card' }, [
          h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('מצב תנועה רגעי (n-t)')),
          vSl.element,
          vdSl.element,
          rhoSl.element,
          headSl.element,
          massSlider.element,
        ])
      );
    }

    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasPath]));
    if (ns.mode === 'curve') {
      visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasHist]));
    }
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateNT() {
      const theme = getPlotTheme();
      const res = ns.mode === 'curve' ? evaluateCurveNT(ns) : analyzeNT(ns);

      kpiStrip.replaceChildren(
        kpiCard('מהירות v', fmt(res.v), 'm/s'),
        kpiCard('רדיוס עקמומיות ρ', Number.isFinite(res.rho) ? fmt(res.rho) : '∞', 'm'),
        kpiCard('תאוצה משיקית a_t', fmt(res.at), 'm/s²'),
        kpiCard('תאוצה נורמלית a_n', fmt(res.an), 'm/s²'),
        kpiCard('שקול תאוצה |a|', fmt(res.aMag), 'm/s²'),
        kpiCard('כוח צנטריפטלי F_n', fmt(res.Fn), 'N')
      );

      if (ns.mode === 'curve') {
        const samp = sampleCurveNT(ns, 160);
        const span = Math.max(
          Math.max(...samp.x) - Math.min(...samp.x),
          Math.max(...samp.y) - Math.min(...samp.y),
          4
        );
        const vScale = res.v > 1e-6 ? (span * 0.16) / res.v : 0;
        const aScale = res.aMag > 1e-6 ? (span * 0.2) / res.aMag : 0;

        // Show osculating circle only if reasonable size relative to viewport
        const circles = [];
        if (res.centerOfCurvature && Number.isFinite(res.rho) && res.rho < span * 2.2) {
          circles.push({
            cx: res.centerOfCurvature.x,
            cy: res.centerOfCurvature.y,
            r: res.rho,
            color: theme.textMuted,
            dash: [5, 4],
            width: 1.4,
          });
        }

        plotPath.setConfig({
          title: 'מסלול חלקיק, מעגל נושק (ρ) ופירוק וקטורי התאוצה (a_t, a_n)',
          xLabel: 'x [m]',
          yLabel: 'y [m]',
          height: 340,
          equalAspect: true,
          circles,
          series: [
            { label: 'מסלול החלקיק', x: samp.x, y: samp.y, type: 'line', color: theme.series[0], lineWidth: 2.3 },
          ],
          customDraw: (ctx, { sx, sy, rect }) => {
            const px = sx(res.pos.x);
            const py = sy(res.pos.y);

            // Radius line to center of curvature
            if (res.centerOfCurvature && Number.isFinite(res.rho) && res.rho < span * 2.2) {
              const cx = sx(res.centerOfCurvature.x);
              const cy = sy(res.centerOfCurvature.y);
              ctx.save();
              ctx.strokeStyle = theme.textMuted;
              ctx.lineWidth = 1.2;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(cx, cy);
              ctx.stroke();
              ctx.fillStyle = theme.textMuted;
              ctx.beginPath();
              ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.font = `11px ${theme.fontMono}`;
              const cLabel = `C (ρ=${fmt(res.rho, 3)})`;
              const cTw = ctx.measureText(cLabel).width;
              const flipLeft = cx + 6 + cTw > rect.right - 4;
              ctx.textAlign = flipLeft ? 'right' : 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(cLabel, flipLeft ? cx - 6 : cx + 6, clamp(cy + 2, rect.top + 10, rect.bottom - 10));
              ctx.restore();
            }

            // Velocity vector v
            drawPxArrow(ctx, px, py, sx(res.pos.x + res.vel.x * vScale), sy(res.pos.y + res.vel.y * vScale), theme.series[2], {
              lineWidth: 2.4,
              label: 'v',
              font: `11px ${theme.fontMono}`,
              rect,
            });

            // a_t, a_n, total a
            const atVecX = res.at * res.et.x * aScale;
            const atVecY = res.at * res.et.y * aScale;
            const anVecX = res.an * res.en.x * aScale;
            const anVecY = res.an * res.en.y * aScale;

            drawPxArrow(ctx, px, py, sx(res.pos.x + atVecX), sy(res.pos.y + atVecY), theme.series[0], {
              lineWidth: 2.3,
              label: 'a_t',
              font: `11px ${theme.fontMono}`,
              rect,
            });
            drawPxArrow(ctx, px, py, sx(res.pos.x + anVecX), sy(res.pos.y + anVecY), theme.series[1], {
              lineWidth: 2.3,
              label: 'a_n',
              font: `11px ${theme.fontMono}`,
              rect,
            });
            drawPxArrow(ctx, px, py, sx(res.pos.x + res.acc.x * aScale), sy(res.pos.y + res.acc.y * aScale), theme.series[3], {
              lineWidth: 2.8,
              label: 'a',
              font: `11px ${theme.fontMono}`,
              rect,
            });

            // Particle dot
            ctx.save();
            ctx.beginPath();
            ctx.arc(px, py, 6, 0, Math.PI * 2);
            ctx.fillStyle = theme.accent;
            ctx.fill();
            ctx.strokeStyle = theme.bg;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
          },
        });

        plotHist.setConfig({
          title: 'התפתחות רכיבי התאוצה לאורך זמן',
          xLabel: 't [s]',
          yLabel: 'a [m/s²]',
          height: 235,
          vLines: [{ x: ns.t, color: theme.accent, dash: [4, 3], label: `t=${fmt(ns.t, 3)}s` }],
          series: [
            { label: 'a_t(t)', x: samp.t, y: samp.at, color: theme.series[0], lineWidth: 2 },
            { label: 'a_n(t)', x: samp.t, y: samp.an, color: theme.series[1], lineWidth: 2 },
            { label: '|a|(t)', x: samp.t, y: samp.aMag, color: theme.series[3], dash: [5, 4], lineWidth: 1.8 },
          ],
        });
      } else {
        // Direct mode equal-aspect local vector & osculating circle plot
        const lim = Math.max(res.aMag * 1.45, 5);
        plotPath.setConfig({
          title: `פירוק וקטור התאוצה במערכת n-t  |  β = ${fmt(res.betaDeg, 3)}°`,
          xLabel: 'a_x [m/s²]',
          yLabel: 'a_y [m/s²]',
          height: 340,
          equalAspect: true,
          xMin: -lim,
          xMax: lim,
          yMin: -lim,
          yMax: lim,
          series: [],
          customDraw: (ctx, { sx, sy, rect }) => {
            const ox = sx(0);
            const oy = sy(0);
            const atX = sx(res.at * res.et.x);
            const atY = sy(res.at * res.et.y);
            const anX = sx(res.an * res.en.x);
            const anY = sy(res.an * res.en.y);
            const aX = sx(res.acc.x);
            const aY = sy(res.acc.y);

            // Parallelogram dashed guides
            ctx.save();
            ctx.strokeStyle = theme.grid;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(atX, atY);
            ctx.lineTo(aX, aY);
            ctx.lineTo(anX, anY);
            ctx.stroke();
            ctx.restore();

            drawPxArrow(ctx, ox, oy, atX, atY, theme.series[0], { lineWidth: 2.6, label: `a_t=${fmt(res.at, 3)}`, font: `11px ${theme.fontMono}`, rect });
            drawPxArrow(ctx, ox, oy, anX, anY, theme.series[1], { lineWidth: 2.6, label: `a_n=${fmt(res.an, 3)}`, font: `11px ${theme.fontMono}`, rect });
            drawPxArrow(ctx, ox, oy, aX, aY, theme.series[3], { lineWidth: 3.0, label: `|a|=${fmt(res.aMag, 3)}`, font: `11px ${theme.fontMono}`, rect });

            ctx.save();
            ctx.beginPath();
            ctx.arc(ox, oy, 5, 0, Math.PI * 2);
            ctx.fillStyle = theme.accent;
            ctx.fill();
            ctx.restore();
          },
        });
      }
    }

    updateNT();
  }

  // =========================================================================
  // SUB-LAB 2: POLAR (r-theta) & CORIOLIS
  // =========================================================================
  function renderPolarSubLab(host) {
    destroyResources();
    clear(host);
    const ps = state.polar;

    host.appendChild(h('h2', { className: 'sr-only' }, 'קואורדינטות פולאריות ותאוצת קוריוליס'));

    const presetGrid = h('div', { className: 'ml-kin-presets', role: 'group', 'aria-label': 'תרחישי קואורדינטות פולאריות' });
    for (const pr of POLAR_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-kin-preset-btn${ps.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': ps.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              Object.assign(ps, pr, { presetId: pr.id });
              renderPolarSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'תרחישי קואורדינטות פולאריות'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'a = (r̈−rθ̇²)e_r + (rθ̈+2ṙθ̇)e_θ'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });

    const canvasPolar = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 340, 'aria-label': 'מסלול פולארי, זרוע מסתובבת ותאוצת קוריוליס' });
    const canvasHist = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 235, 'aria-label': 'גרף a_r, a_θ ותאוצת קוריוליס בזמן' });
    const plotPolar = new CanvasPlot2D(canvasPolar, {});
    const plotHist = new CanvasPlot2D(canvasHist, {});
    activePlots = [plotPolar, plotHist];

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'אופן הניתוח'),
        h('div', { className: 'ml-kin-mode-row', role: 'group', 'aria-label': 'אופן הניתוח במערכת פולארית' }, [
          h(
            'button',
            {
              type: 'button',
              className: `ml-btn ml-btn-xs${ps.mode === 'trajectory' ? ' ml-btn-primary' : ''}`,
              'aria-pressed': ps.mode === 'trajectory' ? 'true' : 'false',
              onClick: () => { ps.mode = 'trajectory'; renderPolarSubLab(host); },
            },
            'זרוע מסתובבת + אנימציה'
          ),
          h(
            'button',
            {
              type: 'button',
              className: `ml-btn ml-btn-xs${ps.mode === 'direct' ? ' ml-btn-primary' : ''}`,
              'aria-pressed': ps.mode === 'direct' ? 'true' : 'false',
              onClick: () => { ps.mode = 'direct'; renderPolarSubLab(host); },
            },
            bidiNodes('קלט ישיר (r, ṙ, r̈, θ, θ̇, θ̈)')
          ),
        ]),
      ])
    );

    const massSlider = createSliderField({
      id: 'polar-mass',
      label: 'מסת הטבעת m',
      min: 0.2,
      max: 20,
      step: 0.1,
      value: ps.mass,
      unit: 'kg',
      onChange: (v) => { ps.mass = Math.max(0.1, v); updatePolar(); },
    });

    if (ps.mode === 'trajectory') {
      const trajSel = h(
        'select',
        {
          id: 'polar-traj-type',
          className: 'ml-input',
          onChange: () => {
            ps.trajType = trajSel.value;
            ps.presetId = null;
            ps.t = 0.6;
            renderPolarSubLab(host);
          },
        },
        [
          h('option', { value: 'archimedean' }, isolateBidiString('זרוע מסתובבת + טבעת מחליקה (r = r₀ + ṙ₀t)')),
          h('option', { value: 'harmonic' }, isolateBidiString('טבעת מתנודדת r = r₀ + A·sin(Ωt)')),
          h('option', { value: 'cardioid' }, isolateBidiString('זיז קרדיואידי r = R₀(1 + e·cosθ)')),
          h('option', { value: 'log-spiral' }, isolateBidiString('ספירלה לוגריתמית r = r₀·e^(kθ)')),
        ]
      );
      trajSel.value = ps.trajType;

      const pSliders = [];
      if (ps.trajType === 'archimedean') {
        pSliders.push(
          createSliderField({ id: 'pol-r0', label: 'רדיוס התחלתי r₀', min: 0.1, max: 2, step: 0.05, value: ps.r0, unit: 'm', onChange: (v) => { ps.r0 = v; updatePolar(); } }),
          createSliderField({ id: 'pol-rd0', label: 'מהירות החלקה ṙ₀', min: -0.5, max: 1.5, step: 0.05, value: ps.rDot0, unit: 'm/s', onChange: (v) => { ps.rDot0 = v; updatePolar(); } }),
          createSliderField({ id: 'pol-w0', label: 'מהירות זוויתית ω₀', min: 0.2, max: 5, step: 0.1, value: ps.omega0, unit: 'rad/s', onChange: (v) => { ps.omega0 = v; updatePolar(); } }),
          createSliderField({ id: 'pol-al', label: 'תאוצה זוויתית α', min: -2, max: 2, step: 0.1, value: ps.alpha, unit: 'rad/s²', onChange: (v) => { ps.alpha = v; updatePolar(); } })
        );
      } else if (ps.trajType === 'harmonic') {
        pSliders.push(
          createSliderField({ id: 'pol-hr0', label: 'רדיוס ממוצע r₀', min: 0.6, max: 2.5, step: 0.1, value: ps.r0, unit: 'm', onChange: (v) => { ps.r0 = v; updatePolar(); } }),
          createSliderField({ id: 'pol-hA', label: 'משרעת תנודה A', min: 0.1, max: 0.8, step: 0.05, value: ps.A, unit: 'm', onChange: (v) => { ps.A = v; updatePolar(); } }),
          createSliderField({ id: 'pol-hOm', label: 'תדירות רדיאלית Ω', min: 0.5, max: 6, step: 0.1, value: ps.Omega, unit: 'rad/s', onChange: (v) => { ps.Omega = v; updatePolar(); } }),
          createSliderField({ id: 'pol-hw', label: 'סיבוב זרוע ω', min: 0.3, max: 4, step: 0.1, value: ps.omega, unit: 'rad/s', onChange: (v) => { ps.omega = v; updatePolar(); } })
        );
      } else if (ps.trajType === 'cardioid') {
        pSliders.push(
          createSliderField({ id: 'pol-cR', label: 'רדיוס בסיס R₀', min: 0.4, max: 2.5, step: 0.1, value: ps.R0, unit: 'm', onChange: (v) => { ps.R0 = v; updatePolar(); } }),
          createSliderField({ id: 'pol-ce', label: 'אקסצנטריות e', min: 0.05, max: 0.85, step: 0.05, value: ps.e, unit: '', onChange: (v) => { ps.e = v; updatePolar(); } }),
          createSliderField({ id: 'pol-cw', label: 'מהירות זוויתית ω', min: 0.3, max: 5, step: 0.1, value: ps.omega, unit: 'rad/s', onChange: (v) => { ps.omega = v; updatePolar(); } })
        );
      } else {
        pSliders.push(
          createSliderField({ id: 'pol-lr0', label: 'רדיוס התחלתי r₀', min: 0.1, max: 1, step: 0.05, value: ps.r0, unit: 'm', onChange: (v) => { ps.r0 = v; updatePolar(); } }),
          createSliderField({ id: 'pol-lk', label: 'קצב גידול k', min: 0.05, max: 0.35, step: 0.01, value: ps.k, unit: '', onChange: (v) => { ps.k = v; updatePolar(); } }),
          createSliderField({ id: 'pol-lw', label: 'מהירות זוויתית ω', min: 0.3, max: 4, step: 0.1, value: ps.omega, unit: 'rad/s', onChange: (v) => { ps.omega = v; updatePolar(); } })
        );
      }

      const probe = evaluatePolarTrajectory(ps);
      const tSlider = createSliderField({
        id: 'pol-t',
        label: 'זמן t',
        min: probe.tRange[0],
        max: Number(probe.tRange[1].toFixed(2)),
        step: 0.02,
        value: Number(clamp(ps.t, probe.tRange[0], probe.tRange[1]).toFixed(2)),
        unit: 's',
        onChange: (v) => { ps.t = v; updatePolar(); },
      });

      controlsCol.appendChild(
        h('div', { className: 'ml-card' }, [
          h('h3', { style: { marginBottom: '0.6rem' } }, 'פרמטרי המסלול הפולארי'),
          h('div', { className: 'ml-field' }, [h('label', { htmlFor: 'polar-traj-type', className: 'ml-field-head' }, 'סוג מנגנון / עקומה'), trajSel]),
          ...pSliders.map((s) => s.element),
          tSlider.element,
          massSlider.element,
        ])
      );

      const anim = new AnimationLoop((_time, dt) => {
        const cur = evaluatePolarTrajectory(ps);
        const [t0, t1] = cur.tRange;
        ps.t = t0 + ((ps.t - t0 + dt) % Math.max(t1 - t0, 0.5));
        tSlider.setValue(Number(ps.t.toFixed(2)));
        updatePolar();
      });
      activeLoops.push(anim);

      const transport = createTransportBar({
        anim,
        onReset: () => { ps.t = 0; tSlider.setValue(0); updatePolar(); },
      });
      visualCol.appendChild(transport.element);
    } else {
      const sliders = [
        createSliderField({ id: 'pol-dr', label: 'מרחק רדיאלי r', min: 0.1, max: 5, step: 0.1, value: ps.r, unit: 'm', onChange: (v) => { ps.r = v; updatePolar(); } }),
        createSliderField({ id: 'pol-drd', label: 'מהירות רדיאלית ṙ', min: -5, max: 5, step: 0.1, value: ps.rDot, unit: 'm/s', onChange: (v) => { ps.rDot = v; updatePolar(); } }),
        createSliderField({ id: 'pol-drdd', label: 'תאוצה רדיאלית r̈', min: -10, max: 10, step: 0.2, value: ps.rDDot, unit: 'm/s²', onChange: (v) => { ps.rDDot = v; updatePolar(); } }),
        createSliderField({ id: 'pol-dth', label: 'זווית θ', min: 0, max: 360, step: 5, value: ps.thetaDeg, unit: '°', onChange: (v) => { ps.thetaDeg = v; updatePolar(); } }),
        createSliderField({ id: 'pol-dthd', label: 'מהירות זוויתית θ̇', min: -8, max: 8, step: 0.2, value: ps.thetaDot, unit: 'rad/s', onChange: (v) => { ps.thetaDot = v; updatePolar(); } }),
        createSliderField({ id: 'pol-dthdd', label: 'תאוצה זוויתית θ̈', min: -10, max: 10, step: 0.2, value: ps.thetaDDot, unit: 'rad/s²', onChange: (v) => { ps.thetaDDot = v; updatePolar(); } }),
      ];
      controlsCol.appendChild(
        h('div', { className: 'ml-card' }, [
          h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('קלט ישיר (r, ṙ, r̈, θ, θ̇, θ̈)')),
          ...sliders.map((s) => s.element),
          massSlider.element,
        ])
      );
    }

    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasPolar]));
    if (ps.mode === 'trajectory') {
      visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasHist]));
    }
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updatePolar() {
      const theme = getPlotTheme();
      const res = ps.mode === 'trajectory' ? evaluatePolarTrajectory(ps) : analyzePolar(ps);

      kpiStrip.replaceChildren(
        kpiCard('מהירות |v|', fmt(res.vMag), 'm/s'),
        kpiCard('תאוצה רדיאלית a_r', fmt(res.ar), 'm/s²'),
        kpiCard('תאוצה רוחבית a_θ', fmt(res.aTheta), 'm/s²'),
        kpiCard('תאוצת קוריוליס 2ṙθ̇', fmt(res.aCoriolis), 'm/s²'),
        kpiCard('שקול תאוצה |a|', fmt(res.aMag), 'm/s²'),
        kpiCard('מומנט סביב O (M_O)', fmt(res.torqueO), 'N·m')
      );

      let maxR = Math.max(res.r * 1.4, 1.5);
      let samp = null;
      if (ps.mode === 'trajectory') {
        samp = samplePolarTrajectory(ps, 180);
        maxR = Math.max(...samp.r, 1.0) * 1.25;
      }

      const vScale = res.vMag > 1e-6 ? (maxR * 0.28) / res.vMag : 0;
      const aScale = res.aMag > 1e-6 ? (maxR * 0.34) / res.aMag : 0;

      plotPolar.setConfig({
        title: 'זרוע מסתובבת, טבעת מחליקה ופירוק תאוצה פולארית (כולל קוריוליס)',
        xLabel: 'x [m]',
        yLabel: 'y [m]',
        height: 340,
        equalAspect: true,
        xMin: -maxR,
        xMax: maxR,
        yMin: -maxR,
        yMax: maxR,
        series: samp
          ? [{ label: 'מסלול הטבעת', x: samp.x, y: samp.y, color: theme.series[0], lineWidth: 2 }]
          : [],
        customDraw: (ctx, { sx, sy, rect }) => {
          const ox = sx(0);
          const oy = sy(0);
          const px = sx(res.pos.x);
          const py = sy(res.pos.y);

          // Slotted rotating arm extending slightly beyond maxR
          const armR = Math.max(res.r * 1.25, maxR * 0.92);
          const axEnd = sx(armR * res.er.x);
          const ayEnd = sy(armR * res.er.y);
          ctx.save();
          ctx.strokeStyle = theme.accent;
          ctx.globalAlpha = 0.25;
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(axEnd, ayEnd);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = theme.accent;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.restore();

          // Velocity v
          drawPxArrow(ctx, px, py, sx(res.pos.x + res.vel.x * vScale), sy(res.pos.y + res.vel.y * vScale), theme.series[2], {
            lineWidth: 2.2,
            label: 'v',
            font: `11px ${theme.fontMono}`,
            rect,
          });

          // a_r, a_theta, total a
          drawPxArrow(ctx, px, py, sx(res.pos.x + res.ar * res.er.x * aScale), sy(res.pos.y + res.ar * res.er.y * aScale), theme.series[0], {
            lineWidth: 2.3,
            label: 'a_r',
            font: `11px ${theme.fontMono}`,
            rect,
          });
          drawPxArrow(ctx, px, py, sx(res.pos.x + res.aTheta * res.eTheta.x * aScale), sy(res.pos.y + res.aTheta * res.eTheta.y * aScale), theme.series[1], {
            lineWidth: 2.3,
            label: 'a_θ',
            font: `11px ${theme.fontMono}`,
            rect,
          });
          drawPxArrow(ctx, px, py, sx(res.pos.x + res.acc.x * aScale), sy(res.pos.y + res.acc.y * aScale), theme.series[3], {
            lineWidth: 2.8,
            label: 'a',
            font: `11px ${theme.fontMono}`,
            rect,
          });

          drawCanvasGroundPin(ctx, ox, oy, theme, 'O');
          drawCanvasJoint(ctx, px, py, theme, theme.series[1], 'P');
        },
      });

      if (samp) {
        plotHist.setConfig({
          title: 'רכיבי התאוצה הפולארית לאורך זמן (כולל קוריוליס 2ṙθ̇)',
          xLabel: 't [s]',
          yLabel: 'a [m/s²]',
          height: 235,
          vLines: [{ x: ps.t, color: theme.accent, dash: [4, 3], label: `t=${fmt(ps.t, 3)}s` }],
          series: [
            { label: 'a_r(t)', x: samp.t, y: samp.ar, color: theme.series[0], lineWidth: 2 },
            { label: 'a_θ(t)', x: samp.t, y: samp.aTheta, color: theme.series[1], lineWidth: 2 },
            { label: 'קוריוליס 2ṙθ̇', x: samp.t, y: samp.aCoriolis, color: theme.series[3], dash: [5, 4], lineWidth: 2 },
          ],
        });
      }
    }

    updatePolar();
  }

  // =========================================================================
  // SUB-LAB 3: PROJECTILE MOTION (VACUUM + LINEAR + QUADRATIC DRAG)
  // =========================================================================
  function renderProjectileSubLab(host) {
    destroyResources();
    clear(host);
    const pr = state.projectile;

    host.appendChild(h('h2', { className: 'sr-only' }, 'תנועה בליסטית והתנגדות אוויר'));

    const presetGrid = h('div', { className: 'ml-kin-presets', role: 'group', 'aria-label': 'מצבי שיגור מוכנים' });
    for (const p of PROJECTILE_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-kin-preset-btn${pr.presetId === p.id ? ' is-active' : ''}`,
            'aria-pressed': pr.presetId === p.id ? 'true' : 'false',
            title: p.description,
            onClick: () => {
              Object.assign(pr, p, { presetId: p.id, tAnim: 0 });
              renderProjectileSubLab(host);
            },
          },
          bidiNodes(p.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'מצבי שיגור מוכנים'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'R = v₀²sin(2θ)/g'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });

    const canvasTraj = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 330, 'aria-label': 'גרף מסלול קליע (x, y) והשוואה לואקום' });
    const canvasVel = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 225, 'aria-label': 'רכיבי המהירות לאורך המעוף' });
    const plotTraj = new CanvasPlot2D(canvasTraj, {});
    const plotVel = new CanvasPlot2D(canvasVel, {});
    activePlots = [plotTraj, plotVel];

    let cachedSol = null;
    const recompute = () => {
      cachedSol = solveProjectile(pr, 160);
      pr.tAnim = clamp(pr.tAnim, 0, cachedSol.flightTime);
      drawProjectile();
    };

    const v0Sl = createSliderField({ id: 'proj-v0', label: 'מהירות שיגור v₀', min: 5, max: 100, step: 1, value: pr.v0, unit: 'm/s', onChange: (v) => { pr.v0 = v; pr.presetId = null; pr.tAnim = 0; recompute(); } });
    const angSl = createSliderField({ id: 'proj-ang', label: 'זווית שיגור θ', min: 0, max: 89, step: 1, value: pr.angleDeg, unit: '°', onChange: (v) => { pr.angleDeg = v; pr.presetId = null; pr.tAnim = 0; recompute(); } });
    const y0Sl = createSliderField({ id: 'proj-y0', label: 'גובה התחלתי y₀', min: 0, max: 80, step: 1, value: pr.y0, unit: 'm', onChange: (v) => { pr.y0 = v; pr.presetId = null; pr.tAnim = 0; recompute(); } });
    const gravBtns = [];
    const syncGravBtns = () => {
      for (const { gp, btn } of gravBtns) {
        const active = Math.abs(pr.g - gp.g) < 1e-4;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    };

    const gSl = createSliderField({
      id: 'proj-g',
      label: 'תאוצת כבידה g',
      min: 1,
      max: 25,
      step: 0.05,
      value: pr.g,
      unit: 'm/s²',
      onChange: (v) => {
        pr.g = v;
        pr.presetId = null;
        pr.tAnim = 0;
        syncGravBtns();
        recompute();
      },
    });

    const gravPills = h(
      'div',
      { role: 'group', 'aria-label': 'ערכי כבידה מוכנים', style: { display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.6rem' } },
      GRAVITY_PRESETS.map((gp) => {
        const active = Math.abs(pr.g - gp.g) < 1e-4;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs ml-kin-preset-btn${active ? ' is-active' : ''}`,
            'aria-pressed': active ? 'true' : 'false',
            onClick: () => {
              pr.g = gp.g;
              gSl.setValue(gp.g);
              syncGravBtns();
              recompute();
            },
          },
          bidiNodes(gp.name)
        );
        gravBtns.push({ gp, btn });
        return btn;
      })
    );

    const dragSel = h(
      'select',
      {
        id: 'proj-drag-model',
        className: 'ml-input',
        onChange: () => {
          pr.dragModel = dragSel.value;
          if (pr.dragModel === 'linear' && pr.dragCoeff === 0) pr.dragCoeff = 0.25;
          if (pr.dragModel === 'quadratic' && (pr.dragCoeff === 0 || pr.dragCoeff > 0.1)) pr.dragCoeff = 0.005;
          pr.presetId = null;
          renderProjectileSubLab(host);
        },
      },
      [
        h('option', { value: 'none' }, 'ללא התנגדות אוויר (ואקום — פתרון אנליטי)'),
        h('option', { value: 'linear' }, isolateBidiString('גרר לינארי F_d = −c·v (פתרון אנליטי סגור)')),
        h('option', { value: 'quadratic' }, isolateBidiString('גרר ריבועי F_d = −k·|v|·v (אינטגרטור RK45)')),
      ]
    );
    dragSel.value = pr.dragModel;

    const dragControls = [];
    if (pr.dragModel !== 'none') {
      const maxC = pr.dragModel === 'linear' ? 1.5 : 0.05;
      const stepC = pr.dragModel === 'linear' ? 0.02 : 0.0005;
      dragControls.push(
        createSliderField({
          id: 'proj-cd',
          label: pr.dragModel === 'linear' ? 'מקדם גרר לינארי c' : 'מקדם גרר ריבועי k = ½ρC_dA',
          min: 0,
          max: maxC,
          step: stepC,
          value: pr.dragCoeff,
          unit: pr.dragModel === 'linear' ? 'kg/s' : 'kg/m',
          onChange: (v) => { pr.dragCoeff = v; pr.tAnim = 0; recompute(); },
        }),
        createSliderField({
          id: 'proj-m',
          label: 'מסת הקליע m',
          min: 0.05,
          max: 10,
          step: 0.05,
          value: pr.mass,
          unit: 'kg',
          onChange: (v) => { pr.mass = Math.max(0.05, v); pr.tAnim = 0; recompute(); },
        }),
        createSliderField({
          id: 'proj-wind',
          label: 'רוח אופקית v_wind',
          min: -20,
          max: 20,
          step: 1,
          value: pr.windX,
          unit: 'm/s',
          onChange: (v) => { pr.windX = v; pr.tAnim = 0; recompute(); },
        })
      );
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'תנאי שיגור וכבידה'),
        v0Sl.element,
        angSl.element,
        y0Sl.element,
        gravPills,
        gSl.element,
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'התנגדות אוויר ורוח'),
        h('div', { className: 'ml-field' }, [h('label', { htmlFor: 'proj-drag-model', className: 'ml-field-head' }, 'מודל גרר'), dragSel]),
        ...dragControls.map((s) => s.element),
      ])
    );

    const anim = new AnimationLoop((_t, dt) => {
      if (!cachedSol || cachedSol.flightTime <= 0) return;
      pr.tAnim += dt;
      if (pr.tAnim >= cachedSol.flightTime) {
        pr.tAnim = 0;
      }
      drawProjectile();
    });
    activeLoops.push(anim);

    const transport = createTransportBar({
      anim,
      onReset: () => {
        pr.tAnim = 0;
        drawProjectile();
      },
    });

    visualCol.appendChild(transport.element);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasTraj]));
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasVel]));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function drawProjectile() {
      const sol = cachedSol;
      const theme = getPlotTheme();
      const st = sol.evaluateAt(pr.tAnim);

      const cards = [
        kpiCard('טווח אופקי R', fmt(sol.range), 'm'),
        kpiCard('גובה מרבי y_max', fmt(sol.maxHeight), 'm'),
        kpiCard('זמן מעוף T', fmt(sol.flightTime), 's'),
        kpiCard('מהירות פגיעה v_f', fmt(sol.impactSpeed), 'm/s'),
        kpiCard('זווית פגיעה θ_f', fmt(sol.impactAngleDeg, 3), '°'),
      ];
      if (sol.dragModel === 'none') {
        cards.push(kpiCard('זווית אופטימלית θ_opt', fmt(sol.optimalAngleDeg, 3), '°'));
      } else {
        cards.push(kpiCard('מהירות סופית v_t', fmt(sol.terminalSpeed), 'm/s'));
        if (sol.rangeReductionPct < 0) {
          cards.push(kpiCard('הגדלת טווח (רוח גבית)', fmt(Math.abs(sol.rangeReductionPct), 3), '%'));
        } else {
          cards.push(kpiCard('הפחתת טווח מגרר', fmt(sol.rangeReductionPct, 3), '%'));
        }
      }
      kpiStrip.replaceChildren(...cards);

      const series = [];
      if (sol.dragModel !== 'none') {
        series.push({
          label: 'מסלול בוואקום (ייחוס)',
          x: sol.vacuumSamples.x,
          y: sol.vacuumSamples.y,
          color: theme.textMuted,
          dash: [6, 4],
          lineWidth: 1.7,
        });
      }
      series.push({
        label: sol.dragModel === 'none' ? 'מסלול פרבולי (ואקום)' : `מסלול עם ${sol.dragModel === 'linear' ? 'גרר לינארי' : 'גרר ריבועי'}`,
        x: sol.samples.x,
        y: sol.samples.y,
        color: theme.series[0],
        lineWidth: 2.5,
      });

      const maxX = Math.max(sol.vacuum.range, sol.range, 5) * 1.08;
      const maxY = Math.max(sol.vacuum.maxHeight, sol.maxHeight, pr.y0, 4) * 1.16;
      const minX = Math.min(0, ...sol.samples.x) - maxX * 0.03;

      plotTraj.setConfig({
        title: `מסלול תנועה בליסטית y(x)  |  t = ${fmt(st.t, 3)} s`,
        xLabel: 'טווח אופקי x [m]',
        yLabel: 'גובה y [m]',
        height: 330,
        xMin: minX,
        xMax: maxX,
        yMin: 0,
        yMax: maxY,
        series,
        annotations: [
          { x: sol.xApex, y: sol.maxHeight, text: `H=${fmt(sol.maxHeight, 3)}m`, color: theme.series[1], dx: 6, dy: -6 },
          { x: sol.range, y: 0, text: `R=${fmt(sol.range, 3)}m`, color: theme.series[2], align: 'right', dx: -6, dy: -8 },
        ],
        customDraw: (ctx, { sx, sy, rect }) => {
          // Apex & impact dots
          ctx.save();
          ctx.fillStyle = theme.series[1];
          ctx.beginPath();
          ctx.arc(sx(sol.xApex), sy(sol.maxHeight), 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Live projectile position + velocity & acceleration vectors
          const px = sx(st.x);
          const py = sy(st.y);
          const vScale = pr.v0 > 1e-6 ? (Math.min(maxX, maxY) * 0.24) / Math.max(pr.v0, st.speed) : 0;
          const aMag = Math.hypot(st.ax, st.ay);
          const aScale = aMag > 1e-6 ? (Math.min(maxX, maxY) * 0.16) / aMag : 0;

          drawPxArrow(ctx, px, py, sx(st.x + st.vx * vScale), sy(st.y + st.vy * vScale), theme.series[2], {
            lineWidth: 2.3,
            label: 'v',
            font: `11px ${theme.fontMono}`,
            rect,
          });
          drawPxArrow(ctx, px, py, sx(st.x + st.ax * aScale), sy(st.y + st.ay * aScale), theme.series[1], {
            lineWidth: 2.0,
            label: 'a',
            font: `11px ${theme.fontMono}`,
            rect,
          });

          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.fillStyle = theme.accent;
          ctx.fill();
          ctx.strokeStyle = theme.bg;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        },
      });

      plotVel.setConfig({
        title: 'מהירות הקליע ורכיביה לאורך זמן',
        xLabel: 't [s]',
        yLabel: 'v [m/s]',
        height: 225,
        vLines: [{ x: st.t, color: theme.accent, dash: [4, 3], label: `t=${fmt(st.t, 3)}s` }],
        series: [
          { label: '|v|(t)', x: sol.samples.t, y: sol.samples.speed, color: theme.series[0], lineWidth: 2.2 },
          { label: 'v_x(t)', x: sol.samples.t, y: sol.samples.vx, color: theme.series[2], lineWidth: 1.8 },
          { label: 'v_y(t)', x: sol.samples.t, y: sol.samples.vy, color: theme.series[1], lineWidth: 1.8 },
        ],
      });
    }

    recompute();
  }

  // =========================================================================
  // SUB-LAB 4: SLIDER-CRANK MECHANISM (ANIMATED)
  // =========================================================================
  function renderSliderCrankSubLab(host) {
    destroyResources();
    clear(host);
    const sc = state.sliderCrank;

    host.appendChild(h('h2', { className: 'sr-only' }, 'מנגנון ארכובה–בוכנה'));

    const presetGrid = h('div', { className: 'ml-kin-presets', role: 'group', 'aria-label': 'מנגנוני ארכובה–בוכנה מוכנים' });
    for (const p of SLIDER_CRANK_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-kin-preset-btn${sc.presetId === p.id ? ' is-active' : ''}`,
            'aria-pressed': sc.presetId === p.id ? 'true' : 'false',
            title: p.description,
            onClick: () => {
              Object.assign(sc, p, { presetId: p.id });
              renderSliderCrankSubLab(host);
            },
          },
          bidiNodes(p.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'מנגנוני ארכובה–בוכנה מוכנים'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'x_p(θ) = r·cosθ + √(l² − (r·sinθ − e)²)'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errorBox = h('div', { 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });

    const canvasMech = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 320, 'aria-label': 'אנימציית מנגנון ארכובה–בוכנה' });
    const canvasVel = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 225, 'aria-label': 'מהירות הבוכנה ẋ_p(θ) לאורך מחזור 360°' });
    const canvasAcc = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 225, 'aria-label': 'תאוצת הבוכנה ẍ_p(θ) לאורך מחזור 360°' });
    const plotMech = new CanvasPlot2D(canvasMech, {});
    const plotVel = new CanvasPlot2D(canvasVel, {});
    const plotAcc = new CanvasPlot2D(canvasAcc, {});
    activePlots = [plotMech, plotVel, plotAcc];

    let cycleCache = null;

    const rSl = createSliderField({
      id: 'sc-r',
      label: 'רדיוס ארכובה r',
      min: 0.03,
      max: 0.4,
      step: 0.005,
      value: sc.r,
      unit: 'm',
      onChange: (v) => { sc.r = v; sc.presetId = null; rebuildCycle(); },
    });
    const lSl = createSliderField({
      id: 'sc-l',
      label: 'אורך טלטל l',
      min: 0.1,
      max: 1.2,
      step: 0.01,
      value: sc.l,
      unit: 'm',
      onChange: (v) => { sc.l = v; sc.presetId = null; rebuildCycle(); },
    });
    const eSl = createSliderField({
      id: 'sc-e',
      label: 'הסטת קו הבוכנה (Offset) e',
      min: -0.15,
      max: 0.15,
      step: 0.005,
      value: sc.e,
      unit: 'm',
      onChange: (v) => { sc.e = v; sc.presetId = null; rebuildCycle(); },
    });
    const thSl = createSliderField({
      id: 'sc-th',
      label: 'זווית ארכובה θ',
      min: 0,
      max: 360,
      step: 1,
      value: sc.thetaDeg,
      unit: '°',
      onChange: (v) => { sc.thetaDeg = v; drawFrame(); },
    });
    const omSl = createSliderField({
      id: 'sc-om',
      label: 'מהירות זוויתית ω',
      min: 1,
      max: 350,
      step: 1,
      value: Number(sc.omega.toFixed(1)),
      unit: 'rad/s',
      onChange: (v) => { sc.omega = v; sc.presetId = null; rebuildCycle(); },
    });
    const alSl = createSliderField({
      id: 'sc-al',
      label: 'תאוצה זוויתית α',
      min: -50,
      max: 50,
      step: 1,
      value: sc.alpha,
      unit: 'rad/s²',
      onChange: (v) => { sc.alpha = v; sc.presetId = null; rebuildCycle(); },
    });
    const mpSl = createSliderField({
      id: 'sc-mp',
      label: 'מסת בוכנה m_p',
      min: 0.1,
      max: 10,
      step: 0.05,
      value: sc.massPiston,
      unit: 'kg',
      onChange: (v) => { sc.massPiston = v; rebuildCycle(); },
    });
    const fExtSl = createSliderField({
      id: 'sc-fext',
      label: 'כוח גז/עומס חיצוני F_ext (+x)',
      min: -500,
      max: 500,
      step: 10,
      value: sc.externalForce,
      unit: 'N',
      onChange: (v) => { sc.externalForce = v; rebuildCycle(); },
    });

    const vecCheck = h('input', {
      type: 'checkbox',
      id: 'sc-vecs',
      checked: sc.showVectors,
      onChange: () => { sc.showVectors = vecCheck.checked; drawFrame(); },
    });
    vecCheck.checked = sc.showVectors;

    const deadBtns = h('div', { role: 'group', 'aria-label': 'מעבר לזוויות ארכובה מרכזיות', style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' } }, [
      h('button', { type: 'button', className: 'ml-btn ml-btn-xs ltr', dir: 'ltr', 'aria-label': 'נקודה מתה עליונה (0°)', onClick: () => { sc.thetaDeg = 0; thSl.setValue(0); drawFrame(); } }, 'TDC (0°)'),
      h('button', { type: 'button', className: 'ml-btn ml-btn-xs ltr', dir: 'ltr', 'aria-label': 'זווית ארכובה 90°', onClick: () => { sc.thetaDeg = 90; thSl.setValue(90); drawFrame(); } }, '90°'),
      h('button', { type: 'button', className: 'ml-btn ml-btn-xs ltr', dir: 'ltr', 'aria-label': 'נקודה מתה תחתונה (180°)', onClick: () => { sc.thetaDeg = 180; thSl.setValue(180); drawFrame(); } }, 'BDC (180°)'),
      h('button', { type: 'button', className: 'ml-btn ml-btn-xs ltr', dir: 'ltr', 'aria-label': 'זווית ארכובה 270°', onClick: () => { sc.thetaDeg = 270; thSl.setValue(270); drawFrame(); } }, '270°'),
    ]);

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'גיאומטריית המנגנון'),
        rSl.element,
        lSl.element,
        eSl.element,
        thSl.element,
        deadBtns,
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'קינמטיקה ודינמיקה'),
        omSl.element,
        alSl.element,
        mpSl.element,
        fExtSl.element,
      ])
    );

    // Smooth visual angular rate (capped visually so high-RPM IC engines stay smoothly readable)
    const anim = new AnimationLoop((_t, dt) => {
      const visualDegPerSec = clamp(Math.abs(sc.omega) * 14, 45, 165);
      sc.thetaDeg = (sc.thetaDeg + visualDegPerSec * dt) % 360;
      thSl.setValue(Number(sc.thetaDeg.toFixed(1)));
      drawFrame();
    });
    activeLoops.push(anim);

    const vecToggle = h(
      'label',
      { htmlFor: 'sc-vecs', style: { display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: 'var(--text-xs)', cursor: 'pointer' } },
      [vecCheck, ...bidiNodes('וקטורי v, a')]
    );
    const transport = createTransportBar({
      anim,
      extraEl: vecToggle,
      onReset: () => {
        sc.thetaDeg = 0;
        thSl.setValue(0);
        drawFrame();
      },
    });

    visualCol.appendChild(transport.element);
    visualCol.appendChild(errorBox);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasMech]));
    visualCol.appendChild(
      h('div', { className: 'ml-grid-2' }, [
        h('div', { className: 'ml-plot-card' }, [canvasVel]),
        h('div', { className: 'ml-plot-card' }, [canvasAcc]),
      ])
    );
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function rebuildCycle() {
      clear(errorBox);
      try {
        cycleCache = sampleSliderCrankCycle(sc, 181);
        drawFrame();
      } catch {
        cycleCache = null;
        errorBox.appendChild(
          h('div', { className: 'ml-feedback is-wrong', role: 'alert', style: { marginTop: 0 } }, bidiNodes('גיאומטריה לא תקינה: נדרש l > r + |e| לסיבוב מלא של הארכובה.'))
        );
      }
    }

    function drawFrame() {
      if (!cycleCache) return;
      let res;
      try {
        res = solveSliderCrank(sc);
      } catch {
        return;
      }
      const theme = getPlotTheme();

      kpiStrip.replaceChildren(
        kpiCard('מיקום בוכנה x_p', fmt(res.xp), 'm'),
        kpiCard('מהירות בוכנה ẋ_p', fmt(res.vp), 'm/s'),
        kpiCard('תאוצת בוכנה ẍ_p', fmt(res.ap), 'm/s²'),
        kpiCard('זווית טלטל β', fmt(res.betaDeg, 3), '°'),
        kpiCard('מהירות טלטל ω₃', fmt(res.omega3, 3), 'rad/s'),
        kpiCard('כוח אינרציה F_i', fmt(res.fInertia, 3), 'N'),
        kpiCard('מומנט ארכובה T', fmt(res.crankTorque, 3), 'N·m')
      );

      const xMin = -sc.r * 1.45;
      const xMax = res.xTDC + sc.r * 0.95;
      const yHalf = Math.max(sc.r * 1.55, Math.abs(sc.e) + sc.r * 0.9);

      plotMech.setConfig({
        title: `מנגנון ארכובה–בוכנה  |  ${lri(`θ = ${fmt(res.thetaDeg, 3)}°`)} ,  ${lri(`λ = ${fmt(res.ratioLambda, 3)}`)} ,  מהלך ${lri(`${fmt(res.stroke, 3)} m`)}`,
        xLabel: 'x [m]',
        yLabel: 'y [m]',
        height: 320,
        equalAspect: true,
        interactive: false,
        xMin,
        xMax,
        yMin: -yHalf,
        yMax: yHalf,
        circles: [{ cx: 0, cy: 0, r: sc.r, color: theme.grid, dash: [5, 4], width: 1.5 }],
        series: [],
        customDraw: (ctx, { sx, sy, rect }) => {
          const o2x = sx(0);
          const o2y = sy(0);
          const ax = sx(res.A.x);
          const ay = sy(res.A.y);
          const bx = sx(res.B.x);
          const by = sy(res.B.y);

          const pistonW = Math.min(44, Math.max(22, Math.abs(sx(res.xTDC) - sx(res.xBDC)) * 0.45));
          const pistonHalfW = pistonW * 0.5;

          // Cylinder walls around piston line y = e
          const cylHalfH = 20;
          const xTrackStart = sx(res.xBDC) - (pistonHalfW + 4);
          const xTrackEnd = sx(res.xTDC) + (pistonHalfW + 6);
          ctx.save();
          ctx.strokeStyle = theme.axis;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(xTrackStart, by - cylHalfH);
          ctx.lineTo(xTrackEnd, by - cylHalfH);
          ctx.moveTo(xTrackStart, by + cylHalfH);
          ctx.lineTo(xTrackEnd, by + cylHalfH);
          ctx.stroke();

          // TDC & BDC dashed reference markers
          ctx.strokeStyle = theme.textMuted;
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(sx(res.xTDC), by - cylHalfH - 12);
          ctx.lineTo(sx(res.xTDC), by + cylHalfH + 12);
          ctx.moveTo(sx(res.xBDC), by - cylHalfH - 12);
          ctx.lineTo(sx(res.xBDC), by + cylHalfH + 12);
          ctx.stroke();
          ctx.fillStyle = theme.textMuted;
          ctx.font = `10px ${theme.fontMono}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText('TDC', sx(res.xTDC), by - cylHalfH - 14);
          ctx.fillText('BDC', sx(res.xBDC), by - cylHalfH - 14);
          ctx.restore();

          // Crank link r
          ctx.save();
          ctx.strokeStyle = theme.series[0];
          ctx.lineWidth = 5.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(o2x, o2y);
          ctx.lineTo(ax, ay);
          ctx.stroke();

          // Connecting rod l
          ctx.strokeStyle = theme.series[2];
          ctx.lineWidth = 4.8;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();

          // Piston block
          ctx.fillStyle = theme.surface;
          ctx.strokeStyle = theme.series[1];
          ctx.lineWidth = 2.6;
          ctx.fillRect(bx - pistonHalfW, by - 16, pistonW, 32);
          ctx.strokeRect(bx - pistonHalfW, by - 16, pistonW, 32);
          ctx.restore();

          // Velocity & acceleration vectors
          if (sc.showVectors) {
            const vRef = Math.max(cycleCache.vMaxAbs, 1e-6);
            const aRef = Math.max(cycleCache.aMaxAbs, 1e-6);
            const vLenMax = sc.r * 0.85;
            const vAScale = vLenMax / vRef;
            const aScale = (sc.r * 0.75) / aRef;

            drawPxArrow(ctx, ax, ay, sx(res.A.x + res.vA.x * vAScale), sy(res.A.y + res.vA.y * vAScale), theme.series[3], {
              lineWidth: 2,
              label: 'v_A',
              font: `10px ${theme.fontMono}`,
              rect,
            });
            drawPxArrow(ctx, bx, by - 26, sx(res.B.x + res.vp * vAScale), by - 26, theme.series[2], {
              lineWidth: 2.3,
              label: 'v_p',
              font: `10px ${theme.fontMono}`,
              rect,
            });
            drawPxArrow(ctx, bx, by + 28, sx(res.B.x + res.ap * aScale), by + 28, theme.series[1], {
              lineWidth: 2.3,
              label: 'a_p',
              font: `10px ${theme.fontMono}`,
              rect,
            });
          }

          drawCanvasGroundPin(ctx, o2x, o2y, theme, 'O₂');
          drawCanvasJoint(ctx, ax, ay, theme, theme.series[0], 'A');
          drawCanvasJoint(ctx, bx, by, theme, theme.series[1], 'B', 18);
        },
      });

      plotVel.setConfig({
        title: 'מהירות הבוכנה ẋ_p(θ) לאורך מחזור 360°',
        xLabel: 'θ [°]',
        yLabel: 'ẋ_p [m/s]',
        height: 225,
        xMin: 0,
        xMax: 360,
        vLines: [{ x: res.thetaDeg, color: theme.accent, dash: [4, 3] }],
        series: [
          { label: 'ẋ_p(θ) [m/s]', x: cycleCache.thetaDeg, y: cycleCache.vp, color: theme.series[2], lineWidth: 2.2 },
          { label: 'נקודה נוכחית', x: [res.thetaDeg], y: [res.vp], type: 'scatter', color: theme.series[0], markerSize: 5 },
        ],
      });

      plotAcc.setConfig({
        title: 'תאוצת הבוכנה ẍ_p(θ) (שימו לב: |TDC| > |BDC|)',
        xLabel: 'θ [°]',
        yLabel: 'ẍ_p [m/s²]',
        height: 225,
        xMin: 0,
        xMax: 360,
        vLines: [{ x: res.thetaDeg, color: theme.accent, dash: [4, 3] }],
        series: [
          { label: 'ẍ_p(θ) [m/s²]', x: cycleCache.thetaDeg, y: cycleCache.ap, color: theme.series[1], lineWidth: 2.2 },
          { label: 'נקודה נוכחית', x: [res.thetaDeg], y: [res.ap], type: 'scatter', color: theme.series[0], markerSize: 5 },
        ],
      });
    }

    rebuildCycle();
    if (canUseRaf() && !prefersReducedMotion()) {
      anim.start();
      transport.syncPlayLabel(true);
    }
  }

  // =========================================================================
  // SUB-LAB 5: PLANAR 4-BAR LINKAGE (GRASHOF + FREUDENSTEIN + ANIMATION)
  // =========================================================================
  function renderFourBarSubLab(host) {
    destroyResources();
    clear(host);
    const fb = state.fourBar;

    host.appendChild(h('h2', { className: 'sr-only' }, 'מנגנון ארבעה מוטות — גראשהוף ופרוידנשטיין'));

    const presetGrid = h('div', { className: 'ml-kin-presets', role: 'group', 'aria-label': 'מנגנוני ארבעה מוטות קלאסיים' });
    for (const p of FOUR_BAR_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-kin-preset-btn${fb.presetId === p.id ? ' is-active' : ''}`,
            'aria-pressed': fb.presetId === p.id ? 'true' : 'false',
            title: p.description,
            onClick: () => {
              Object.assign(fb, p, { presetId: p.id, oscDir: 1 });
              renderFourBarSubLab(host);
            },
          },
          bidiNodes(p.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('מנגנוני ארבעה מוטות קלאסיים')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'r₂ + r₃ = r₁ + r₄'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const grashofBanner = h('div', { 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });

    const canvasMech = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 350, 'aria-label': 'אנימציית מנגנון ארבעה מוטות ועקומת נקודת טלטל' });
    const canvasOut = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 225, 'aria-label': 'זווית ומהירות מוט המוצא θ₄, ω₄' });
    const canvasMu = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 225, 'aria-label': 'זווית התמסורת μ(θ₂)' });
    const plotMech = new CanvasPlot2D(canvasMech, {});
    const plotOut = new CanvasPlot2D(canvasOut, {});
    const plotMu = new CanvasPlot2D(canvasMu, {});
    activePlots = [plotMech, plotOut, plotMu];

    let cycleCache = null;

    const l1Sl = createSliderField({ id: 'fb-L1', label: 'בסיס קבוע L₁', min: 1, max: 20, step: 0.5, value: fb.L1, unit: 'm', onChange: (v) => { fb.L1 = v; fb.presetId = null; rebuildCycle(); } });
    const l2Sl = createSliderField({ id: 'fb-L2', label: 'מוט כניסה L₂', min: 1, max: 20, step: 0.5, value: fb.L2, unit: 'm', onChange: (v) => { fb.L2 = v; fb.presetId = null; rebuildCycle(); } });
    const l3Sl = createSliderField({ id: 'fb-L3', label: 'טלטל (Coupler) L₃', min: 1, max: 20, step: 0.5, value: fb.L3, unit: 'm', onChange: (v) => { fb.L3 = v; fb.presetId = null; rebuildCycle(); } });
    const l4Sl = createSliderField({ id: 'fb-L4', label: 'מוט מוצא L₄', min: 1, max: 20, step: 0.5, value: fb.L4, unit: 'm', onChange: (v) => { fb.L4 = v; fb.presetId = null; rebuildCycle(); } });

    const th2Sl = createSliderField({ id: 'fb-th2', label: 'זווית כניסה θ₂', min: -180, max: 360, step: 1, value: fb.theta2Deg, unit: '°', onChange: (v) => { fb.theta2Deg = v; drawFrame(); } });
    const om2Sl = createSliderField({ id: 'fb-om2', label: 'מהירות זוויתית ω₂', min: -15, max: 15, step: 0.5, value: fb.omega2, unit: 'rad/s', onChange: (v) => { fb.omega2 = v; rebuildCycle(); } });
    const al2Sl = createSliderField({ id: 'fb-al2', label: 'תאוצה זוויתית α₂', min: -20, max: 20, step: 0.5, value: fb.alpha2, unit: 'rad/s²', onChange: (v) => { fb.alpha2 = v; rebuildCycle(); } });

    const cpDistSl = createSliderField({ id: 'fb-cpd', label: 'מרחק נקודת טלטל r_P', min: 0, max: 15, step: 0.25, value: fb.couplerDist, unit: 'm', onChange: (v) => { fb.couplerDist = v; rebuildCycle(); } });
    const cpAngSl = createSliderField({ id: 'fb-cpa', label: 'זווית נקודת טלטל γ_P', min: -90, max: 90, step: 5, value: fb.couplerAngleDeg, unit: '°', onChange: (v) => { fb.couplerAngleDeg = v; rebuildCycle(); } });

    const branchRow = h('div', { className: 'ml-kin-mode-row', role: 'group', 'aria-label': 'בחירת ענף הרכבה' }, [
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-btn-xs${fb.assembly === 'open' ? ' ml-btn-primary' : ''}`,
          'aria-pressed': fb.assembly === 'open' ? 'true' : 'false',
          onClick: () => { fb.assembly = 'open'; renderFourBarSubLab(host); },
        },
        bidiNodes('ענף פתוח (Open)')
      ),
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-btn-xs${fb.assembly === 'crossed' ? ' ml-btn-primary' : ''}`,
          'aria-pressed': fb.assembly === 'crossed' ? 'true' : 'false',
          onClick: () => { fb.assembly = 'crossed'; renderFourBarSubLab(host); },
        },
        bidiNodes('ענף מוצלב (Crossed)')
      ),
    ]);

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'אורכי ארבעת המוטות וענף הרכבה'),
        l1Sl.element,
        l2Sl.element,
        l3Sl.element,
        l4Sl.element,
        branchRow,
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('כניסה ונקודת טלטל P')),
        th2Sl.element,
        om2Sl.element,
        al2Sl.element,
        cpDistSl.element,
        cpAngSl.element,
      ])
    );

    const vecCheck = h('input', {
      type: 'checkbox',
      id: 'fb-vecs',
      checked: fb.showVectors,
      onChange: () => { fb.showVectors = vecCheck.checked; drawFrame(); },
    });
    vecCheck.checked = fb.showVectors;

    const anim = new AnimationLoop((_t, dt) => {
      if (!cycleCache || !cycleCache.grashof.assemblable) return;
      const gr = cycleCache.grashof;
      const degRate = clamp(Math.abs(fb.omega2 || 3) * 24, 35, 130);
      if (gr.fullInputRotation) {
        const dir = fb.omega2 < 0 ? -1 : 1;
        fb.theta2Deg = (((fb.theta2Deg + dir * degRate * dt) % 360) + 360) % 360;
      } else {
        const [lo, hi] = gr.validAngleRangeDeg;
        const margin = Math.min(1.5, (hi - lo) * 0.04);
        fb.theta2Deg += fb.oscDir * degRate * dt;
        if (fb.theta2Deg >= hi - margin) {
          fb.theta2Deg = hi - margin;
          fb.oscDir = -1;
        } else if (fb.theta2Deg <= lo + margin) {
          fb.theta2Deg = lo + margin;
          fb.oscDir = 1;
        }
      }
      th2Sl.setValue(Number(fb.theta2Deg.toFixed(1)));
      drawFrame();
    });
    activeLoops.push(anim);

    const vecToggle = h(
      'label',
      { htmlFor: 'fb-vecs', style: { display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: 'var(--text-xs)', cursor: 'pointer' } },
      [vecCheck, 'וקטורי מהירות']
    );
    const transport = createTransportBar({
      anim,
      extraEl: vecToggle,
      onReset: () => {
        const gr = cycleCache?.grashof;
        fb.theta2Deg = gr && !gr.fullInputRotation ? 0.5 * (gr.validAngleRangeDeg[0] + gr.validAngleRangeDeg[1]) : 45;
        th2Sl.setValue(Number(fb.theta2Deg.toFixed(1)));
        drawFrame();
      },
    });

    visualCol.appendChild(transport.element);
    visualCol.appendChild(grashofBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasMech]));
    visualCol.appendChild(
      h('div', { className: 'ml-grid-2' }, [
        h('div', { className: 'ml-plot-card' }, [canvasOut]),
        h('div', { className: 'ml-plot-card' }, [canvasMu]),
      ])
    );
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function drawInvalidMechCanvas(title, mainMsg, subMsg) {
      const theme = getPlotTheme();
      plotMech.setConfig({
        title,
        xLabel: 'x [m]',
        yLabel: 'y [m]',
        height: 350,
        interactive: false,
        xMin: -1,
        xMax: 1,
        yMin: -1,
        yMax: 1,
        grid: false,
        zeroLines: false,
        series: [],
        customDraw: (ctx, { rect }) => {
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          ctx.save();
          ctx.direction = 'rtl';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = theme.series[5];
          ctx.font = `700 13.5px ${theme.fontSans}`;
          ctx.fillText(isolateBidiString(mainMsg), cx, cy - 12, rect.width - 24);
          if (subMsg) {
            ctx.fillStyle = theme.textMuted;
            ctx.font = `500 12px ${theme.fontSans}`;
            ctx.fillText(isolateBidiString(subMsg), cx, cy + 14, rect.width - 24);
          }
          ctx.restore();
        },
      });
    }

    function rebuildCycle() {
      const gr = classifyFourBar(fb.L1, fb.L2, fb.L3, fb.L4);
      clear(grashofBanner);

      if (!gr.assemblable) {
        cycleCache = { grashof: gr };
        grashofBanner.appendChild(
          h('div', { className: 'ml-kin-grashof-banner is-danger', role: 'alert' }, [
            h('strong', {}, bidiNodes(gr.nameHe)),
            h('span', { className: 'ltr', dir: 'ltr' }, `l=${fmt(gr.l)} ≥ s+p+q=${fmt(gr.s + gr.p + gr.q)}`),
          ])
        );
        kpiStrip.replaceChildren();
        drawInvalidMechCanvas(
          'מנגנון ארבעה מוטות — בלתי ניתן להרכבה',
          'לא ניתן להרכיב את המנגנון עם אורכי המוטות הנוכחיים',
          `נדרש שהמוט הארוך ביותר יהיה קצר מסכום השלושה: l = ${fmt(gr.l)} < ${fmt(gr.s + gr.p + gr.q)}`
        );
        return;
      }

      if (!gr.fullInputRotation) {
        const [lo, hi] = gr.validAngleRangeDeg;
        if (fb.theta2Deg < lo + 0.3 || fb.theta2Deg > hi - 0.3) {
          fb.theta2Deg = Number((0.5 * (lo + hi)).toFixed(1));
          th2Sl.setValue(fb.theta2Deg);
        }
      }

      cycleCache = sampleFourBarCycle(fb, 181);
      const cls = gr.grashofClass === 'grashof' ? 'is-grashof' : 'is-warn';
      grashofBanner.appendChild(
        h('div', { className: `ml-kin-grashof-banner ${cls}` }, [
          h('strong', {}, bidiNodes(gr.nameHe)),
          h(
            'span',
            { className: 'ltr', dir: 'ltr' },
            `s+l = ${fmt(gr.grashofSumSL)} ${gr.grashofClass === 'grashof' ? '<' : gr.grashofClass === 'change-point' ? '=' : '>'} p+q = ${fmt(gr.grashofSumPQ)} | μ ∈ [${fmt(gr.muMinDeg, 3)}°, ${fmt(gr.muMaxDeg, 3)}°]`
          ),
        ])
      );
      drawFrame();
    }

    function drawFrame() {
      if (!cycleCache || !cycleCache.grashof.assemblable) return;
      const res = solveFourBar(fb);
      const theme = getPlotTheme();

      if (!res.valid) {
        kpiStrip.replaceChildren(kpiCard('סטטוס הרכבה', 'מחוץ לתחום', ''));
        const [lo, hi] = res.grashof.validAngleRangeDeg;
        drawInvalidMechCanvas(
          `מנגנון ארבעה מוטות  |  ${lri(`θ₂ = ${fmt(fb.theta2Deg, 3)}°`)} — מחוץ לתחום ההרכבה`,
          'זווית הכניסה מחוץ לתחום ההרכבה של המנגנון',
          `תחום תקף: θ₂ ∈ [${fmt(lo, 3)}°, ${fmt(hi, 3)}°]`
        );
        return;
      }

      kpiStrip.replaceChildren(
        kpiCard('זווית טלטל θ₃', fmt(res.theta3Deg, 3), '°'),
        kpiCard('זווית מוצא θ₄', fmt(res.theta4Deg, 3), '°'),
        kpiCard('זווית תמסורת μ', fmt(res.muDeg, 3), '°'),
        kpiCard('מהירות טלטל ω₃', fmt(res.omega3, 3), 'rad/s'),
        kpiCard('מהירות מוצא ω₄', fmt(res.omega4, 3), 'rad/s'),
        kpiCard('תאוצת מוצא α₄', fmt(res.alpha4, 3), 'rad/s²'),
        kpiCard('מהירות נק׳ טלטל |v_P|', fmt(res.vPMag, 3), 'm/s')
      );

      // Compute stable viewport bounds covering full mechanism + coupler curve
      const allX = [0, fb.L1, -fb.L2, fb.L2, fb.L1 + fb.L4, fb.L1 - fb.L4, ...cycleCache.couplerX];
      const allY = [-fb.L2, fb.L2, -fb.L4, fb.L4, ...cycleCache.couplerY];
      const minX = Math.min(...allX);
      const maxX = Math.max(...allX);
      const minY = Math.min(...allY);
      const maxY = Math.max(...allY);
      const pad = Math.max(maxX - minX, maxY - minY, 4) * 0.14;

      const mechSeries = [];
      if (fb.couplerDist > 0 && cycleCache.couplerX.length > 1) {
        mechSeries.push({
          label: 'עקומת נקודת טלטל P',
          x: cycleCache.couplerX,
          y: cycleCache.couplerY,
          color: theme.series[3],
          dash: [5, 3],
          lineWidth: 1.8,
        });
      }

      plotMech.setConfig({
        title: `מנגנון ארבעה מוטות  |  ${lri(`θ₂ = ${fmt(res.theta2Deg, 3)}°`)} ,  ${lri(`μ = ${fmt(res.muDeg, 3)}°`)}`,
        xLabel: 'x [m]',
        yLabel: 'y [m]',
        height: 350,
        equalAspect: true,
        interactive: false,
        xMin: minX - pad,
        xMax: maxX + pad,
        yMin: minY - pad,
        yMax: maxY + pad,
        series: mechSeries,
        customDraw: (ctx, { sx, sy, rect }) => {
          const o2x = sx(res.O2.x);
          const o2y = sy(res.O2.y);
          const o4x = sx(res.O4.x);
          const o4y = sy(res.O4.y);
          const ax = sx(res.A.x);
          const ay = sy(res.A.y);
          const bx = sx(res.B.x);
          const by = sy(res.B.y);
          const px = sx(res.P.x);
          const py = sy(res.P.y);

          // Ground line L1
          ctx.save();
          ctx.strokeStyle = theme.axis;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(o2x, o2y);
          ctx.lineTo(o4x, o4y);
          ctx.stroke();
          ctx.restore();

          // Coupler plate triangle ABP
          if (fb.couplerDist > 0) {
            ctx.save();
            ctx.fillStyle = theme.series[3];
            ctx.globalAlpha = 0.14;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.lineTo(px, py);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.strokeStyle = theme.series[3];
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.restore();
          }

          // Links L2, L3, L4
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = theme.series[0];
          ctx.lineWidth = 5.2;
          ctx.beginPath();
          ctx.moveTo(o2x, o2y);
          ctx.lineTo(ax, ay);
          ctx.stroke();

          ctx.strokeStyle = theme.series[2];
          ctx.lineWidth = 5.0;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();

          ctx.strokeStyle = theme.series[1];
          ctx.lineWidth = 5.2;
          ctx.beginPath();
          ctx.moveTo(o4x, o4y);
          ctx.lineTo(bx, by);
          ctx.stroke();

          // Transmission angle mu arc at joint B between coupler (B->A) and rocker (B->O4)
          const aBA = Math.atan2(ay - by, ax - bx);
          const aBO4 = Math.atan2(o4y - by, o4x - bx);
          let muDiff = aBO4 - aBA;
          while (muDiff > Math.PI) muDiff -= 2 * Math.PI;
          while (muDiff < -Math.PI) muDiff += 2 * Math.PI;
          const muOk = res.muDeg >= 40 && res.muDeg <= 140;
          ctx.strokeStyle = muOk ? theme.series[2] : theme.series[5];
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bx, by, 19, aBA, aBA + muDiff, muDiff < 0);
          ctx.stroke();
          ctx.restore();

          // Velocity vectors at A, B, and P
          if (fb.showVectors && Math.abs(fb.omega2) > 1e-6) {
            const span = Math.max(maxX - minX, maxY - minY, 4);
            const vMax = Math.max(res.vAMag, res.vBMag, res.vPMag, 1e-6);
            const vScale = (span * 0.14) / vMax;
            drawPxArrow(ctx, ax, ay, sx(res.A.x + res.vA.x * vScale), sy(res.A.y + res.vA.y * vScale), theme.series[0], {
              lineWidth: 2,
              label: 'v_A',
              font: `10px ${theme.fontMono}`,
              rect,
            });
            drawPxArrow(ctx, bx, by, sx(res.B.x + res.vB.x * vScale), sy(res.B.y + res.vB.y * vScale), theme.series[1], {
              lineWidth: 2,
              label: 'v_B',
              font: `10px ${theme.fontMono}`,
              rect,
            });
            if (fb.couplerDist > 0) {
              drawPxArrow(ctx, px, py, sx(res.P.x + res.vP.x * vScale), sy(res.P.y + res.vP.y * vScale), theme.series[3], {
                lineWidth: 2,
                label: 'v_P',
                font: `10px ${theme.fontMono}`,
                rect,
              });
            }
          }

          drawCanvasGroundPin(ctx, o2x, o2y, theme, 'O₂');
          drawCanvasGroundPin(ctx, o4x, o4y, theme, 'O₄');
          drawCanvasJoint(ctx, ax, ay, theme, theme.series[0], 'A');
          drawCanvasJoint(ctx, bx, by, theme, theme.series[1], 'B');
          if (fb.couplerDist > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fillStyle = theme.series[3];
            ctx.fill();
            ctx.fillStyle = theme.series[3];
            ctx.font = `700 11px ${theme.fontMono}`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'bottom';
            ctx.fillText('P', clamp(px + 7, rect.left + 4, rect.right - 14), clamp(py - 6, rect.top + 14, rect.bottom - 4));
            ctx.restore();
          }
        },
      });

      const curX = cycleCache.grashof.fullInputRotation ? ((fb.theta2Deg % 360) + 360) % 360 : fb.theta2Deg;
      plotOut.setConfig({
        title: 'מהירות זוויתית של מוט המוצא ω₄(θ₂)',
        xLabel: 'θ₂ [°]',
        yLabel: 'ω₄ [rad/s]',
        height: 225,
        vLines: [{ x: curX, color: theme.accent, dash: [4, 3] }],
        series: [
          { label: 'ω₄(θ₂)', x: cycleCache.theta2Deg, y: cycleCache.omega4, color: theme.series[1], lineWidth: 2.2 },
          { label: 'מצב נוכחי', x: [curX], y: [res.omega4], type: 'scatter', color: theme.series[0], markerSize: 5 },
        ],
      });

      plotMu.setConfig({
        title: 'זווית התמסורת μ(θ₂) ותחום מומלץ (40°–140°)',
        xLabel: 'θ₂ [°]',
        yLabel: 'μ [°]',
        height: 225,
        yMin: 0,
        yMax: 180,
        hLines: [
          { y: 40, color: theme.series[2], dash: [5, 4], label: '40° מינ׳' },
          { y: 140, color: theme.series[2], dash: [5, 4], label: '140° מקס׳' },
        ],
        vLines: [{ x: curX, color: theme.accent, dash: [4, 3] }],
        series: [
          { label: 'μ(θ₂) [°]', x: cycleCache.theta2Deg, y: cycleCache.muDeg, color: theme.series[3], lineWidth: 2.2 },
          { label: 'מצב נוכחי', x: [curX], y: [res.muDeg], type: 'scatter', color: theme.series[0], markerSize: 5 },
        ],
      });
    }

    rebuildCycle();
    if (canUseRaf() && !prefersReducedMotion()) {
      anim.start();
      transport.syncPlayLabel(true);
    }
  }

  // =========================================================================
  // INTERACTIVE SOLVER TAB (SUB-LAB SWITCHER)
  // =========================================================================
  function renderSolverTab() {
    destroyResources();
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subBtns = [];
    const navBar = h('div', { className: 'ml-kin-subnav ml-no-print', role: 'group', 'aria-label': 'תתי-מעבדות בקינמטיקה ודינמיקה' });
    let subHost;

    function selectSubLab(id) {
      activeSubLab = id;
      for (const item of subBtns) {
        item.btn.classList.toggle('is-active', item.id === id);
        item.btn.setAttribute('aria-pressed', item.id === id ? 'true' : 'false');
      }
      if (id === 'nt') renderNTSubLab(subHost);
      else if (id === 'polar') renderPolarSubLab(subHost);
      else if (id === 'projectile') renderProjectileSubLab(subHost);
      else if (id === 'slider-crank') renderSliderCrankSubLab(subHost);
      else renderFourBarSubLab(subHost);
    }

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-kin-subnav-btn${sl.id === activeSubLab ? ' is-active' : ''}`,
          'aria-pressed': sl.id === activeSubLab ? 'true' : 'false',
          onClick: () => selectSubLab(sl.id),
        },
        bidiNodes(sl.label)
      );
      subBtns.push({ id: sl.id, btn });
      navBar.appendChild(btn);
    }

    subHost = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    wrap.appendChild(navBar);
    wrap.appendChild(subHost);

    selectSubLab(activeSubLab);
    return wrap;
  }

  // =========================================================================
  // STEP-BY-STEP HEBREW DERIVATION TAB
  // =========================================================================
  function renderStepsTab() {
    destroyResources();
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const stepsContent = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    const subBtns = [];
    const switcher = h('div', { className: 'ml-kin-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת תת-מעבדה לפתרון צעד-אחר-צעד' });
    for (const sl of subLabs) {
      const isAct = sl.id === activeSubLab;
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-kin-subnav-btn${isAct ? ' is-active' : ''}`,
          'aria-pressed': isAct ? 'true' : 'false',
          onClick: () => {
            activeSubLab = sl.id;
            for (const b of subBtns) {
              const act = b.id === activeSubLab;
              b.btn.classList.toggle('is-active', act);
              b.btn.setAttribute('aria-pressed', act ? 'true' : 'false');
            }
            fillSteps();
          },
        },
        bidiNodes(sl.label)
      );
      subBtns.push({ id: sl.id, btn });
      switcher.appendChild(btn);
    }

    function fillSteps() {
      clear(stepsContent);
      try {
        let steps = [];
        let heading = '';
        let previewSvg = null;
        if (activeSubLab === 'nt') {
          const res = state.nt.mode === 'curve' ? evaluateCurveNT(state.nt) : analyzeNT(state.nt);
          steps = buildNTSteps(res);
          heading = 'פתרון צעד-אחר-צעד: קינמטיקה ודינמיקה במערכת נורמל–משיק (n-t)';
          previewSvg = renderNTSchematicSvg(res);
        } else if (activeSubLab === 'polar') {
          const res = state.polar.mode === 'trajectory' ? evaluatePolarTrajectory(state.polar) : analyzePolar(state.polar);
          steps = buildPolarSteps(res);
          heading = 'פתרון צעד-אחר-צעד: קואורדינטות פולאריות (r-θ) ותאוצת קוריוליס';
          previewSvg = renderPolarSchematicSvg(res);
        } else if (activeSubLab === 'projectile') {
          const res = solveProjectile(state.projectile);
          steps = buildProjectileSteps(res);
          heading = 'פתרון צעד-אחר-צעד: תנועה בליסטית';
          previewSvg = renderProjectileSchematicSvg(res);
        } else if (activeSubLab === 'slider-crank') {
          const res = solveSliderCrank(state.sliderCrank);
          steps = buildSliderCrankSteps(res);
          heading = 'פתרון צעד-אחר-צעד: מנגנון ארכובה–בוכנה (Slider-Crank)';
          previewSvg = renderSliderCrankSchematicSvg(res);
        } else {
          const res = solveFourBar(state.fourBar);
          steps = buildFourBarSteps(res);
          heading = 'פתרון צעד-אחר-צעד: מנגנון ארבעה מוטות (4-Bar Linkage)';
          previewSvg = renderFourBarSchematicSvg(res);
        }

        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
              h('div', {}, [
                h('h2', { style: { marginBottom: '0.15rem' } }, bidiNodes(heading)),
                h('p', { style: { marginBottom: 0, fontSize: 'var(--text-sm)' } }, 'החישובים משקפים בזמן אמת את הפרמטרים שהוגדרו במעבדה האינטראקטיבית.'),
              ]),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ml-btn ml-no-print',
                  onClick: () => tabBar.select('solver'),
                },
                'ערוך פרמטרים במעבדה'
              ),
            ]),
            previewSvg ? h('div', { className: 'ml-plot-card' }, [previewSvg]) : null,
          ])
        );
        stepsContent.appendChild(createStepsView(steps));
      } catch {
        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, 'שגיאה בנתונים הנוכחיים — יש לבדוק את המידות והפרמטרים במעבדה.'),
          ])
        );
      }
    }

    wrap.appendChild(switcher);
    wrap.appendChild(stepsContent);
    fillSteps();
    return wrap;
  }

  // =========================================================================
  // MAIN TAB ROUTER
  // =========================================================================
  function renderTab(tabId) {
    activeTab = tabId;
    body.setAttribute('aria-labelledby', `kin-tab-${tabId}`);
    destroyResources();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderKinematicsTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'kinematics',
          generateProblems: generateKinematicsProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'kin-tab',
    panelId: 'kin-tabpanel',
    ariaLabel: 'לשוניות מודול קינמטיקה ודינמיקה',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyResources();
  };
}
