/**
 * Module 5 (Complex Analysis — אנליזה מרוכבת)
 * Complete interactive engineering study module:
 * - Tab 1: Theory & Derivations (Cauchy-Riemann, Conformal maps & Joukowsky, Singularities & Residues,
 *          Cauchy Residue Theorem & real integrals, Laurent series in annuli)
 * - Tab 2: Interactive Lab with 4 cohesive sub-labs:
 *          (a) Conformal Map Visualiser (z²/1/z/e^z/sin/Möbius/Joukowsky airfoil/Log, morph animation, local tangents)
 *          (b) Singularities & Residue Calculator (presets + parametric e^(az)/(z-z0)^m + custom P(z)/Q(z))
 *          (c) Contour Integrals & Cauchy Residue Theorem (circle/rect/semicircle/ellipse, live R drag, cumulative plot)
 *          (d) Laurent Series in Convergence Annuli (auto annulus partitioning, |a_n| spectrum, exact vs partial sum)
 * - Tab 3: Live Hebrew step-by-step derivation synced to the active sub-lab
 * - Tab 4: 10 deterministic seeded practice problems with checked answers & full Hebrew solutions
 */

import { formatNum } from '../../core/math.js';
import { complex, cAbs, cSub } from '../../core/complex.js';
import {
  CONFORMAL_MAPS,
  RESIDUE_PRESETS,
  CONTOUR_PRESETS,
  LAURENT_PRESETS,
  getConformalMapSpec,
  evalConformalMap,
  verifyCauchyRiemann,
  generateConformalGrid,
  analyzeResiduePreset,
  evaluateContourIntegral,
  solveLaurentPreset,
  formatComplexI,
  buildConformalSteps,
  buildResidueSteps,
  buildContourSteps,
  buildLaurentSteps,
} from '../../core/complex-analysis.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { AnimationLoop, prefersReducedMotion } from '../../plot/animation.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, mathBlock, kpiCard, bidiNodes, hasHebrew, lri } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { renderComplexTheory } from './theory.js';
import {
  renderConformalAngleSvg,
  renderContourSchematicSvg,
  renderAnnulusSchematicSvg,
} from './schematic.js';
import { generateComplexProblems } from './practice.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function drawProbeTangents(ctx, sx, sy, origin, v1, v2, theme, label, rect = null) {
  const ox = sx(origin.re);
  const oy = sy(origin.im);
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return;

  const drawVec = (vec, color) => {
    const tx = sx(origin.re + vec.re);
    const ty = sy(origin.im + vec.im);
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
    const dx = tx - ox;
    const dy = ty - oy;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;
    const scale = Math.min(40, Math.max(16, dist)) / dist;
    const ex = ox + dx * scale;
    const ey = oy + dy * scale;
    const ang = Math.atan2(ey - oy, ex - ox);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - 7 * Math.cos(ang - Math.PI / 6), ey - 7 * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(ex - 7 * Math.cos(ang + Math.PI / 6), ey - 7 * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawVec(v1, theme.series[2]);
  drawVec(v2, theme.series[3]);

  ctx.save();
  ctx.fillStyle = theme.accent;
  ctx.strokeStyle = theme.bg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox, oy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (label) {
    ctx.direction = 'ltr';
    ctx.fillStyle = theme.text;
    ctx.font = `700 11px ${theme.fontMono}`;
    const tw = ctx.measureText(label).width;
    let lx = ox + 7;
    let ly = oy - 6;
    if (rect) {
      if (lx + tw > rect.right - 4) lx = Math.max(rect.left + 4, ox - tw - 7);
      if (lx < rect.left + 4) lx = rect.left + 4;
      if (ly < rect.top + 14) ly = Math.min(rect.bottom - 4, oy + 16);
      if (ly > rect.bottom - 4) ly = rect.bottom - 4;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, lx, ly);
  }
  ctx.restore();
}

function drawContourArrows(ctx, pts, sx, sy, color) {
  if (!pts || pts.length < 12) return;
  ctx.save();
  ctx.fillStyle = color;
  for (const frac of [0.15, 0.42, 0.68, 0.9]) {
    const idx = Math.min(pts.length - 2, Math.floor(pts.length * frac));
    const x0 = sx(pts[idx].re);
    const y0 = sy(pts[idx].im);
    const x1 = sx(pts[idx + 1].re);
    const y1 = sy(pts[idx + 1].im);
    if (Math.hypot(x1 - x0, y1 - y0) < 0.5) continue;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const head = 8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(ang - Math.PI / 6), y1 - head * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x1 - head * Math.cos(ang + Math.PI / 6), y1 - head * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function mountComplex(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';

  const subLabs = [
    { id: 'conformal', label: 'העתקות קונפורמיות' },
    { id: 'residues', label: 'סינגולריות ושאריות' },
    { id: 'contour', label: 'אינטגרלים מסלוליים' },
    { id: 'laurent', label: 'טורי לורן בטבעות' },
  ];
  let activeSubLab = 'conformal';

  const state = {
    conformal: {
      mapId: 'joukowsky',
      domainType: 'airfoil', // 'cartesian' | 'polar' | 'airfoil'
      probeRe: 1.2,
      probeIm: 0.8,
      morphT: 1.0,
      nLines: 9,
      // Mobius parameters (default Cayley map (z-i)/(z+i))
      aRe: 1, aIm: 0,
      bRe: 0, bIm: -1,
      cRe: 1, cIm: 0,
      dRe: 0, dIm: 1,
      // Joukowsky parameters
      c: 1.0,
      muX: -0.12,
      muY: 0.14,
    },
    residues: {
      presetId: 'exp-over-z3',
      selectedIdx: 0,
      a: 2,
      z0Re: 1,
      z0Im: 0,
      m: 3,
      conjA: 2,
      numText: '1, 0, 1',
      denText: '1, -1, -1, 1',
    },
    contour: {
      presetId: 'two-poles-split',
      contourType: 'circle', // 'circle' | 'rectangle' | 'semicircle' | 'ellipse'
      cx: 0,
      cy: 0,
      r: 2.0,
      rx: 2.5,
      ry: 1.5,
      x1: -2,
      x2: 2,
      y1: -1.5,
      y2: 1.5,
      orientation: 1,
      a: 2.0,
      omega: 1.0,
      trigA: 5,
      trigB: 3,
      numText: '1, 2',
      denText: '1, 0, 1',
    },
    laurent: {
      presetId: 'two-poles',
      z0Re: 0,
      z0Im: 0,
      annulusIdx: 1,
      nMin: -5,
      nMax: 5,
      numText: '1',
      denText: '1, -3, 2',
    },
  };

  let activePlots = [];
  let activeAnims = [];

  function destroyResources() {
    for (const anim of activeAnims) {
      try {
        anim.destroy();
      } catch {
        // ignore cleanup error
      }
    }
    activeAnims = [];
    for (const plot of activePlots) {
      try {
        plot.destroy();
      } catch {
        // ignore cleanup error
      }
    }
    activePlots = [];
  }

  function getConformalParams() {
    const s = state.conformal;
    return {
      aRe: s.aRe, aIm: s.aIm,
      bRe: s.bRe, bIm: s.bIm,
      cRe: s.cRe, cIm: s.cIm,
      dRe: s.dRe, dIm: s.dIm,
      c: s.c, muX: s.muX, muY: s.muY,
    };
  }

  function getResidueAnalysis() {
    const s = state.residues;
    return analyzeResiduePreset(s.presetId, {
      a: s.presetId === 'conj-poles' ? s.conjA : s.a,
      z0Re: s.z0Re,
      z0Im: s.z0Im,
      m: s.m,
      num: s.numText,
      den: s.denText,
    });
  }

  function getContourEvaluation() {
    const s = state.contour;
    return evaluateContourIntegral({
      presetId: s.presetId,
      params: {
        a: s.presetId === 'trig-unit-circle' ? s.trigA : s.a,
        b: s.trigB,
        omega: s.omega,
        num: s.numText,
        den: s.denText,
      },
      contour: {
        type: s.contourType,
        cx: s.cx,
        cy: s.cy,
        r: s.r,
        rx: s.rx,
        ry: s.ry,
        x1: s.x1,
        x2: s.x2,
        y1: s.y1,
        y2: s.y2,
        orientation: s.orientation,
      },
    });
  }

  function getLaurentSolution() {
    const s = state.laurent;
    return solveLaurentPreset({
      presetId: s.presetId,
      params: { num: s.numText, den: s.denText },
      z0: complex(s.z0Re, s.z0Im),
      annulusIdx: s.annulusIdx,
      nMin: s.nMin,
      nMax: s.nMax,
    });
  }

  // Module header
  const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes('מודול 05')),
        h('h1', { style: { marginBottom: '0.2rem' } }, 'אנליזה מרוכבת'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, 'מודול מלא • העתקות קונפורמיות, שאריות, מסלולים וטורי לורן'),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('המחשה אינטראקטיבית של העתקות קונפורמיות (כולל פרופיל כנף ז׳וקובסקי ומעבר רציף), מיון נקודות סינגולריות וחישוב שאריות, אינטגרלים קוויים במסלול סגור לפי משפט השארית ופיתוח טורי לורן באזורי טבעת.')
    ),
  ]);

  const body = h('div', { id: 'cpx-tabpanel', role: 'tabpanel', 'aria-labelledby': `cpx-tab-${activeTab}` });

  // =========================================================================
  // SUB-LAB 1: CONFORMAL MAP VISUALISER
  // =========================================================================
  function renderConformalSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.conformal;
    const spec = getConformalMapSpec(st.mapId);

    host.appendChild(h('h2', { className: 'sr-only' }, 'העתקות קונפורמיות'));

    // Preset bar
    const presetRow = h('div', { className: 'ml-cpx-presets', role: 'group', 'aria-label': 'בחירת העתקה קונפורמית' });
    for (const m of CONFORMAL_MAPS) {
      const isLtr = !hasHebrew(m.shortName);
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-cpx-preset-btn${isLtr ? ' ltr' : ''}${st.mapId === m.id ? ' is-active' : ''}`,
            dir: isLtr ? 'ltr' : undefined,
            'aria-pressed': st.mapId === m.id ? 'true' : 'false',
            title: m.descriptionHe,
            onClick: () => {
              st.mapId = m.id;
              st.domainType = m.defaultDomain;
              st.probeRe = m.defaultProbe.re;
              st.probeIm = m.defaultProbe.im;
              st.morphT = 1.0;
              renderConformalSubLab(host);
            },
          },
          isLtr ? m.shortName : bidiNodes(m.shortName)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'בחירת העתקה קונפורמית'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, spec.formula),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const statusBanner = h('div', { className: 'ml-cpx-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const schematicCard = h('div', { className: 'ml-plot-card' });

    const canvasZ = h('canvas', { className: 'ml-plot-canvas', height: 320, role: 'img', 'aria-label': 'מישור המקור z' });
    const canvasW = h('canvas', { className: 'ml-plot-canvas', height: 320, role: 'img', 'aria-label': 'מישור התמונה w' });
    const plotZ = new CanvasPlot2D(canvasZ, {});
    const plotW = new CanvasPlot2D(canvasW, {});
    activePlots.push(plotZ, plotW);

    // Controls card
    const domainOptions = [
      { id: 'cartesian', label: 'רשת קרטזית (x, y)' },
      { id: 'polar', label: 'רשת פולארית (r, θ)' },
    ];
    if (st.mapId === 'joukowsky') {
      domainOptions.push({ id: 'airfoil', label: 'כנף ז׳וקובסקי' });
    }
    if (!domainOptions.some((d) => d.id === st.domainType)) {
      st.domainType = 'cartesian';
    }

    const domainRow = h('div', { className: 'ml-cpx-mode-row', role: 'group', 'aria-label': 'סוג רשת המקור' });
    for (const opt of domainOptions) {
      domainRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-cpx-btn-xs${st.domainType === opt.id ? ' ml-btn-primary' : ''}`,
            'aria-pressed': st.domainType === opt.id ? 'true' : 'false',
            onClick: () => {
              st.domainType = opt.id;
              renderConformalSubLab(host);
            },
          },
          bidiNodes(opt.label)
        )
      );
    }

    const morphSlider = createSliderField({
      id: 'cpx-morph-t',
      label: 'מעבר רציף (t: z → w)',
      min: 0,
      max: 1,
      step: 0.02,
      value: st.morphT,
      onChange: (v) => {
        st.morphT = v;
        update();
      },
    });

    const playBtn = h('button', { type: 'button', className: 'ml-btn ml-btn-primary ml-cpx-btn-xs', 'aria-pressed': 'false' }, [
      h('span', { 'aria-hidden': 'true' }, '▶'),
      ' נגן מעבר',
    ]);
    const resetBtn = h('button', { type: 'button', className: 'ml-btn ml-cpx-btn-xs' }, [
      h('span', { 'aria-hidden': 'true' }, '↺'),
      ' איפוס',
    ]);

    const anim = new AnimationLoop((t) => {
      // Smooth ping-pong 0 -> 1 -> 0
      const phase = (t * 0.55) % 2;
      const u = phase <= 1 ? phase : 2 - phase;
      st.morphT = 0.5 - 0.5 * Math.cos(Math.PI * u);
      morphSlider.setValue(Number(st.morphT.toFixed(2)));
      update();
    });
    activeAnims.push(anim);

    const setPlayLabel = (running) => {
      playBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
      playBtn.replaceChildren(
        h('span', { 'aria-hidden': 'true' }, running ? '⏸' : '▶'),
        running ? ' השהה' : ' נגן מעבר'
      );
    };
    const reducedMorphSteps = [0, 0.5, 1];
    playBtn.addEventListener('click', () => {
      if (prefersReducedMotion()) {
        anim.pause();
        const nextVal = reducedMorphSteps.find((v) => v > st.morphT + 0.01) ?? 0;
        st.morphT = nextVal;
        morphSlider.setValue(Number(st.morphT.toFixed(2)));
        setPlayLabel(false);
        update();
        return;
      }
      const running = anim.toggle();
      setPlayLabel(running);
    });
    resetBtn.addEventListener('click', () => {
      anim.pause();
      setPlayLabel(false);
      st.morphT = 1.0;
      morphSlider.setValue(1.0);
      update();
    });

    const probeReSlider = createSliderField({
      id: 'cpx-probe-re',
      label: 'נקודת בדיקה Re(z₀)',
      min: -2.0,
      max: 2.0,
      step: 0.1,
      value: st.probeRe,
      onChange: (v) => {
        st.probeRe = v;
        update();
      },
    });
    const probeImSlider = createSliderField({
      id: 'cpx-probe-im',
      label: 'נקודת בדיקה Im(z₀)',
      min: -2.0,
      max: 2.0,
      step: 0.1,
      value: st.probeIm,
      onChange: (v) => {
        st.probeIm = v;
        update();
      },
    });

    const extraControls = [];

    if (st.mapId === 'joukowsky') {
      const quickBtns = h('div', { className: 'ml-cpx-mode-row', role: 'group', 'aria-label': 'תצורות כנף ז׳וקובסקי מהירות' }, [
        h('button', {
          type: 'button',
          className: 'ml-btn ml-cpx-btn-xs',
          onClick: () => {
            st.c = 1.0; st.muX = 0; st.muY = 0; st.domainType = 'airfoil';
            renderConformalSubLab(host);
          },
        }, bidiNodes('לוח שטוח [−2, 2]')),
        h('button', {
          type: 'button',
          className: 'ml-btn ml-cpx-btn-xs',
          onClick: () => {
            st.c = 1.0; st.muX = -0.15; st.muY = 0; st.domainType = 'airfoil';
            renderConformalSubLab(host);
          },
        }, 'כנף סימטרית'),
        h('button', {
          type: 'button',
          className: 'ml-btn ml-cpx-btn-xs',
          onClick: () => {
            st.c = 1.0; st.muX = -0.12; st.muY = 0.16; st.domainType = 'airfoil';
            renderConformalSubLab(host);
          },
        }, 'כנף קמורה'),
      ]);
      extraControls.push(
        quickBtns,
        createSliderField({
          id: 'cpx-jouk-c',
          label: 'קבוע ז׳וקובסקי c',
          min: 0.5,
          max: 2.0,
          step: 0.1,
          value: st.c,
          onChange: (v) => { st.c = v; update(); },
        }).element,
        createSliderField({
          id: 'cpx-jouk-mux',
          label: 'הסטת עובי μ_x (ערך שלילי מגדיל עובי)',
          min: -0.4,
          max: 0.0,
          step: 0.02,
          value: st.muX,
          onChange: (v) => { st.muX = v; update(); },
        }).element,
        createSliderField({
          id: 'cpx-jouk-muy',
          label: 'הסטת קימור μ_y',
          min: -0.35,
          max: 0.35,
          step: 0.02,
          value: st.muY,
          onChange: (v) => { st.muY = v; update(); },
        }).element
      );
    } else if (st.mapId === 'mobius') {
      const mobPresets = h('div', { className: 'ml-cpx-mode-row', role: 'group', 'aria-label': 'תבניות מביוס' }, [
        h('button', {
          type: 'button',
          className: 'ml-btn ml-cpx-btn-xs',
          onClick: () => {
            Object.assign(st, { aRe: 1, aIm: 0, bRe: 0, bIm: -1, cRe: 1, cIm: 0, dRe: 0, dIm: 1 });
            renderConformalSubLab(host);
          },
        }, bidiNodes('קיילי (z−i)/(z+i)')),
        h('button', {
          type: 'button',
          className: 'ml-btn ml-cpx-btn-xs ltr',
          dir: 'ltr',
          onClick: () => {
            Object.assign(st, { aRe: 1, aIm: 0, bRe: 1, bIm: 0, cRe: 1, cIm: 0, dRe: -1, dIm: 0 });
            renderConformalSubLab(host);
          },
        }, '(z+1)/(z−1)'),
      ]);
      const mkNum = (lbl, key) => {
        const inp = h('input', {
          type: 'number',
          dir: 'ltr',
          step: '0.25',
          className: 'ml-input ml-cpx-input-mono',
          value: st[key],
          'aria-label': lbl,
          onChange: () => {
            const v = Number(inp.value);
            if (Number.isFinite(v)) {
              st[key] = v;
              update();
            }
          },
        });
        return h('label', { className: 'ml-cpx-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, lbl), inp]);
      };
      extraControls.push(
        mobPresets,
        h('div', { className: 'ml-cpx-param-grid' }, [
          mkNum('Re(a)', 'aRe'), mkNum('Im(a)', 'aIm'),
          mkNum('Re(b)', 'bRe'), mkNum('Im(b)', 'bIm'),
          mkNum('Re(c)', 'cRe'), mkNum('Im(c)', 'cIm'),
          mkNum('Re(d)', 'dRe'), mkNum('Im(d)', 'dIm'),
        ])
      );
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, 'הגדרות רשת ופרמטרים'),
        h('p', { style: { fontSize: 'var(--text-xs)', marginBottom: '0.65rem' } }, bidiNodes(spec.descriptionHe)),
        domainRow,
        ...extraControls,
        probeReSlider.element,
        probeImSlider.element,
        morphSlider.element,
        h('div', { className: 'ml-cpx-transport' }, [playBtn, resetBtn]),
        errBox,
      ])
    );

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(
      h('div', { className: 'ml-cpx-dual' }, [
        h('div', { className: 'ml-plot-card' }, [canvasZ]),
        h('div', { className: 'ml-plot-card' }, [canvasW]),
      ])
    );
    visualCol.appendChild(schematicCard);

    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      try {
        const params = getConformalParams();
        const z0 = complex(st.probeRe, st.probeIm);
        const evalRes = evalConformalMap(st.mapId, z0, params);
        const crRes = evalRes.valid ? verifyCauchyRiemann(st.mapId, z0, params) : null;

        const gridOpts = {
          domainType: st.domainType,
          nLines: st.nLines,
          params,
          morphT: st.morphT,
          xMin: st.mapId === 'mobius' ? -2.0 : -1.5,
          xMax: st.mapId === 'mobius' ? 2.0 : 1.5,
          yMin: st.mapId === 'mobius' ? 0.15 : -1.5,
          yMax: st.mapId === 'mobius' ? 2.4 : 1.5,
          rMin: 0.35,
          rMax: 2.0,
          clipBound: 8,
        };
        const grid = generateConformalGrid(st.mapId, gridOpts);
        const theme = getPlotTheme();

        // Status banner
        statusBanner.className = `ml-cpx-status-banner ${evalRes.isConformal ? 'is-ok' : 'is-warn'}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(evalRes.isConformal
            ? `העתקה קונפורמית ב-z₀ = ${formatComplexI(z0, 3)}: זוויות 90° נשמרות (f′(z₀) ≠ 0)`
            : 'נקודה קריטית / סינגולרית / חתך ענף — ההעתקה אינה קונפורמית בנקודה זו')),
          h('span', { className: 'ltr', dir: 'ltr' }, spec.derivFormula)
        );

        kpiStrip.replaceChildren(
          kpiCard('תמונה w(z₀)', evalRes.valid ? formatComplexI(evalRes.w, 3) : '—'),
          kpiCard('הגדלה |f′(z₀)|', evalRes.valid ? fmt(evalRes.scaleFactor, 4) : '—'),
          kpiCard('סיבוב arg f′(z₀)', evalRes.valid ? fmt(evalRes.rotationDeg, 4) : '—', evalRes.valid ? '°' : ''),
          kpiCard('שגיאת קושי–רימן', crRes ? crRes.maxResidual.toExponential(1) : '—')
        );

        const zSeries = [];
        const wSeries = [];
        grid.familyA.forEach((curve, idx) => {
          const lw = curve.isPrimary ? 2.6 : 1.6;
          zSeries.push({ label: idx === 0 ? (st.domainType === 'cartesian' ? 'x = const' : 'r = const') : '', x: curve.zX, y: curve.zY, color: theme.series[0], lineWidth: lw });
          wSeries.push({ label: idx === 0 ? (st.domainType === 'cartesian' ? 'f(x = const)' : 'f(r = const)') : '', x: curve.wX, y: curve.wY, color: theme.series[0], lineWidth: lw });
        });
        grid.familyB.forEach((curve, idx) => {
          zSeries.push({ label: idx === 0 ? (st.domainType === 'cartesian' ? 'y = const' : 'θ = const') : '', x: curve.zX, y: curve.zY, color: theme.series[1], lineWidth: 1.5 });
          wSeries.push({ label: idx === 0 ? (st.domainType === 'cartesian' ? 'f(y = const)' : 'f(θ = const)') : '', x: curve.wX, y: curve.wY, color: theme.series[1], lineWidth: 1.5 });
        });
        for (const sp of grid.special) {
          zSeries.push({ label: '|z| = c', x: sp.zX, y: sp.zY, color: theme.series[2], lineWidth: 1.6, dash: [5, 4] });
          wSeries.push({ label: '[−2c, 2c]', x: sp.wX, y: sp.wY, color: theme.series[2], lineWidth: 2.2, dash: [5, 4] });
        }

        plotZ.setConfig({
          title: 'מישור המקור (מישור z)',
          xLabel: 'Re(z) = x',
          yLabel: 'Im(z) = y',
          height: 320,
          equalAspect: true,
          series: zSeries,
          customDraw: (ctx, { sx, sy, rect, theme: th }) => {
            drawProbeTangents(ctx, sx, sy, z0, complex(0.45, 0), complex(0, 0.45), th, 'z₀', rect);
          },
        });

        const wOrigin = evalRes.valid
          ? complex((1 - st.morphT) * z0.re + st.morphT * evalRes.w.re, (1 - st.morphT) * z0.im + st.morphT * evalRes.w.im)
          : null;
        const wV1 = evalRes.valid
          ? complex((1 - st.morphT) * 0.45 + st.morphT * 0.45 * evalRes.dw.re, st.morphT * 0.45 * evalRes.dw.im)
          : null;
        const wV2 = evalRes.valid
          ? complex(-st.morphT * 0.45 * evalRes.dw.im, (1 - st.morphT) * 0.45 + st.morphT * 0.45 * evalRes.dw.re)
          : null;

        plotW.setConfig({
          title: st.morphT < 0.99 ? `מעבר רציף (t = ${fmt(st.morphT, 2)})` : `מישור התמונה (${spec.shortName})`,
          xLabel: 'Re(w) = u',
          yLabel: 'Im(w) = v',
          height: 320,
          equalAspect: true,
          series: wSeries,
          customDraw: (ctx, { sx, sy, rect, theme: th }) => {
            if (wOrigin && evalRes.isConformal) {
              drawProbeTangents(ctx, sx, sy, wOrigin, wV1, wV2, th, 'w₀', rect);
            }
          },
        });

        clear(schematicCard);
        schematicCard.appendChild(renderConformalAngleSvg({ z0, evalRes, mapFormula: spec.shortName }));
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SUB-LAB 2: SINGULARITIES & RESIDUE CALCULATOR
  // =========================================================================
  function renderResiduesSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.residues;

    host.appendChild(h('h2', { className: 'sr-only' }, 'נקודות סינגולריות ושאריות'));

    const presetRow = h('div', { className: 'ml-cpx-presets', role: 'group', 'aria-label': 'בחירת פונקציה לחישוב שאריות' });
    for (const pr of RESIDUE_PRESETS) {
      const isLtr = !hasHebrew(pr.shortName);
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-cpx-preset-btn${isLtr ? ' ltr' : ''}${st.presetId === pr.id ? ' is-active' : ''}`,
            dir: isLtr ? 'ltr' : undefined,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              st.selectedIdx = 0;
              renderResiduesSubLab(host);
            },
          },
          isLtr ? pr.shortName : bidiNodes(pr.shortName)
        )
      );
    }

    const activePreset = RESIDUE_PRESETS.find((p) => p.id === st.presetId) || RESIDUE_PRESETS[0];
    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'בחירת פונקציה לחישוב שאריות'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, activePreset.formula),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const tableWrap = h('div', { className: 'ml-card' });
    const canvasPlane = h('canvas', { className: 'ml-plot-canvas', height: 320, role: 'img', 'aria-label': 'מפת נקודות סינגולריות במישור המרוכב' });
    const plotPlane = new CanvasPlot2D(canvasPlane, {});
    activePlots.push(plotPlane);

    const paramNodes = [];
    if (st.presetId === 'exp-pole-m') {
      paramNodes.push(
        createSliderField({ id: 'cpx-res-a', label: 'פרמטר אקספוננט a', min: -3, max: 4, step: 0.5, value: st.a, onChange: (v) => { st.a = v; update(); } }).element,
        createSliderField({ id: 'cpx-res-z0r', label: 'מיקום קוטב Re(z₀)', min: -2, max: 2, step: 0.5, value: st.z0Re, onChange: (v) => { st.z0Re = v; update(); } }).element,
        createSliderField({ id: 'cpx-res-z0i', label: 'מיקום קוטב Im(z₀)', min: -2, max: 2, step: 0.5, value: st.z0Im, onChange: (v) => { st.z0Im = v; update(); } }).element,
        createSliderField({ id: 'cpx-res-m', label: 'סדר הקוטב m', min: 1, max: 5, step: 1, value: st.m, onChange: (v) => { st.m = Math.round(v); update(); } }).element
      );
    } else if (st.presetId === 'conj-poles') {
      paramNodes.push(
        createSliderField({ id: 'cpx-res-conja', label: 'פרמטר a ב-1/(z² + a²)', min: 0.5, max: 5, step: 0.25, value: st.conjA, onChange: (v) => { st.conjA = v; update(); } }).element
      );
    } else if (st.presetId === 'custom-rational') {
      const applyCustom = () => {
        st.numText = numInp.value;
        st.denText = denInp.value;
        st.selectedIdx = 0;
        update();
      };
      const numInp = h('input', {
        id: 'cpx-res-num',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-cpx-input-mono',
        value: st.numText,
        'aria-label': 'מקדמי מונה P(z)',
        onKeydown: (e) => { if (e.key === 'Enter') applyCustom(); },
      });
      const denInp = h('input', {
        id: 'cpx-res-den',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-cpx-input-mono',
        value: st.denText,
        'aria-label': 'מקדמי מכנה Q(z)',
        onKeydown: (e) => { if (e.key === 'Enter') applyCustom(); },
      });
      const applyBtn = h('button', {
        type: 'button',
        className: 'ml-btn ml-btn-primary',
        onClick: applyCustom,
      }, 'חשב שאריות');
      paramNodes.push(
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'cpx-res-num' }, bidiNodes('מקדמי מונה P(z) (חזקות יורדות)')),
          numInp,
          h('div', { className: 'ml-cpx-hint' }, bidiNodes('למשל "1, 0, 1" עבור z² + 1')),
        ]),
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'cpx-res-den' }, bidiNodes('מקדמי מכנה Q(z) (חזקות יורדות)')),
          denInp,
          h('div', { className: 'ml-cpx-hint' }, bidiNodes('למשל "1, -1, -1, 1" עבור (z−1)²(z+1)')),
        ]),
        applyBtn
      );
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.45rem' } }, bidiNodes(activePreset.nameHe)),
        h('p', { style: { fontSize: 'var(--text-sm)', marginBottom: '0.75rem' } }, bidiNodes(activePreset.descriptionHe)),
        ...paramNodes,
        errBox,
      ])
    );

    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasPlane]));
    visualCol.appendChild(tableWrap);
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      try {
        const res = getResidueAnalysis();
        const sings = res.singularities;
        if (st.selectedIdx >= sings.length) st.selectedIdx = 0;
        const sel = sings[st.selectedIdx] || null;
        const theme = getPlotTheme();

        kpiStrip.replaceChildren(
          kpiCard('נקודות סינגולריות', String(sings.length)),
          kpiCard('סוג נבחר', sel ? (sel.type === 'pole' ? `קוטב m=${sel.order}` : sel.type === 'removable' ? 'סליקה' : 'עיקרית') : '—'),
          kpiCard('שארית Res(f, z_k)', sel ? formatComplexI(sel.residue, 4) : '—'),
          kpiCard('סכום שאריות Σ Res', formatComplexI(res.sumResidues, 4))
        );

        // Plot complex plane with singularities
        const poles = sings.filter((s) => s.type === 'pole');
        const removables = sings.filter((s) => s.type === 'removable');
        const essentials = sings.filter((s) => s.type === 'essential');

        const maxCoord = Math.max(2.0, ...sings.map((s) => Math.max(Math.abs(s.z0.re), Math.abs(s.z0.im)) * 1.5));
        const series = [];
        if (poles.length) {
          series.push({
            label: 'קוטב',
            type: 'scatter',
            marker: 'cross',
            markerSize: 7,
            color: theme.series[5],
            x: poles.map((s) => s.z0.re),
            y: poles.map((s) => s.z0.im),
          });
        }
        if (removables.length) {
          series.push({
            label: 'סליקה',
            type: 'scatter',
            marker: 'ring',
            markerSize: 7,
            color: theme.series[2],
            x: removables.map((s) => s.z0.re),
            y: removables.map((s) => s.z0.im),
          });
        }
        if (essentials.length) {
          series.push({
            label: 'עיקרית',
            type: 'scatter',
            marker: 'square',
            markerSize: 6.5,
            color: theme.series[3],
            x: essentials.map((s) => s.z0.re),
            y: essentials.map((s) => s.z0.im),
          });
        }

        const circles = sel
          ? [{ cx: sel.z0.re, cy: sel.z0.im, r: Math.min(0.45, maxCoord * 0.25), color: theme.accent, dash: [5, 4], width: 1.8 }]
          : [];
        const annotations = sings.map((s) => ({
          x: s.z0.re,
          y: s.z0.im,
          text: `z=${formatComplexI(s.z0, 3)}, Res=${formatComplexI(s.residue, 3)}`,
          color: theme.text,
          dx: 8,
          dy: -8,
        }));

        plotPlane.setConfig({
          title: `המישור המרוכב — f(z) = ${res.formula}`,
          xLabel: 'Re(z)',
          yLabel: 'Im(z)',
          height: 320,
          equalAspect: true,
          xMin: -maxCoord,
          xMax: maxCoord,
          yMin: -maxCoord,
          yMax: maxCoord,
          circles,
          series,
          annotations,
        });

        // Summary table
        clear(tableWrap);
        tableWrap.appendChild(h('h3', { style: { marginBottom: '0.6rem' } }, 'טבלת נקודות סינגולריות ושאריות'));
        if (sings.length === 0) {
          tableWrap.appendChild(h('p', { style: { marginBottom: 0 } }, 'לפונקציה זו אין נקודות סינגולריות סופיות (פונקציה שלמה).'));
        } else {
          const tbody = h('tbody');
          sings.forEach((s, idx) => {
            const selectRow = () => {
              st.selectedIdx = idx;
              update();
            };
            const zStr = formatComplexI(s.z0, 4);
            const isSelected = idx === st.selectedIdx;
            const tr = h('tr', {
              className: `is-clickable${isSelected ? ' is-selected' : ''}`,
              onClick: selectRow,
            }, [
              h('td', { className: 'ltr num', dir: 'ltr' }, [
                h('button', {
                  type: 'button',
                  className: `ml-btn ml-btn-xs ml-cpx-btn-xs ltr${isSelected ? ' ml-btn-primary' : ''}`,
                  dir: 'ltr',
                  'aria-pressed': isSelected ? 'true' : 'false',
                  'aria-label': `בחר סינגולריות ${zStr}`,
                  onClick: (e) => {
                    e.stopPropagation();
                    selectRow();
                  },
                }, zStr),
              ]),
              h('td', {}, bidiNodes(s.typeHe)),
              h('td', { className: 'ltr num', dir: 'ltr' }, formatComplexI(s.residue, 5)),
              h('td', { className: 'ltr num', dir: 'ltr' }, (s.checkError ?? 0).toExponential(2)),
              h('td', { style: { fontSize: 'var(--text-xs)' } }, bidiNodes(s.methodHe || '')),
            ]);
            tbody.appendChild(tr);
          });
          tableWrap.appendChild(
            h('div', { className: 'ml-table-wrap' }, [
              h('table', { className: 'ml-table ml-cpx-table', 'aria-label': 'טבלת נקודות סינגולריות ושאריות' }, [
                h('thead', {}, [
                  h('tr', {}, [
                    h('th', { scope: 'col' }, bidiNodes('נקודה z_k')),
                    h('th', { scope: 'col' }, 'סיווג וסדר'),
                    h('th', { scope: 'col' }, bidiNodes('שארית Res(f, z_k)')),
                    h('th', { scope: 'col' }, bidiNodes('אימות קושי |Δ|')),
                    h('th', { scope: 'col' }, 'נוסחת חישוב'),
                  ]),
                ]),
                tbody,
              ]),
            ])
          );
        }
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SUB-LAB 3: CONTOUR INTEGRALS & CAUCHY RESIDUE THEOREM
  // =========================================================================
  function renderContourSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.contour;

    host.appendChild(h('h2', { className: 'sr-only' }, 'אינטגרלים מסלוליים ומשפט השארית'));

    const presetRow = h('div', { className: 'ml-cpx-presets', role: 'group', 'aria-label': 'בחירת אינטגרנד ומסלול' });
    for (const pr of CONTOUR_PRESETS) {
      const isLtr = !hasHebrew(pr.shortName);
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-cpx-preset-btn${isLtr ? ' ltr' : ''}${st.presetId === pr.id ? ' is-active' : ''}`,
            dir: isLtr ? 'ltr' : undefined,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              if (pr.defaultContour) {
                st.contourType = pr.defaultContour.type;
                st.cx = pr.defaultContour.cx ?? 0;
                st.cy = pr.defaultContour.cy ?? 0;
                st.r = pr.defaultContour.r ?? 2.0;
                st.orientation = pr.defaultContour.orientation ?? 1;
              }
              renderContourSubLab(host);
            },
          },
          isLtr ? pr.shortName : bidiNodes(pr.shortName)
        )
      );
    }

    const activePreset = CONTOUR_PRESETS.find((p) => p.id === st.presetId) || CONTOUR_PRESETS[0];
    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'בחירת אינטגרנד ומסלול'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, activePreset.formula),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const statusBanner = h('div', { className: 'ml-cpx-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const realRefBox = h('div');

    const canvasPlane = h('canvas', { className: 'ml-plot-canvas', height: 320, role: 'img', 'aria-label': 'מסלול אינטגרציה סגור במישור המרוכב' });
    const canvasCum = h('canvas', { className: 'ml-plot-canvas', height: 240, role: 'img', 'aria-label': 'הצטברות האינטגרל הקווי לאורך המסלול' });
    const plotPlane = new CanvasPlot2D(canvasPlane, {});
    const plotCum = new CanvasPlot2D(canvasCum, {});
    activePlots.push(plotPlane, plotCum);

    // Shape & orientation selector
    const shapeRow = h('div', { className: 'ml-cpx-mode-row', role: 'group', 'aria-label': 'צורת המסלול הסגור' });
    for (const sh of [
      { id: 'circle', label: 'מעגל' },
      { id: 'rectangle', label: 'מלבן' },
      { id: 'semicircle', label: 'חצי מעגל עליון' },
      { id: 'ellipse', label: 'אליפסה' },
    ]) {
      shapeRow.appendChild(
        h('button', {
          type: 'button',
          className: `ml-btn ml-cpx-btn-xs${st.contourType === sh.id ? ' ml-btn-primary' : ''}`,
          'aria-pressed': st.contourType === sh.id ? 'true' : 'false',
          onClick: () => {
            st.contourType = sh.id;
            renderContourSubLab(host);
          },
        }, sh.label)
      );
    }

    const orientRow = h('div', { className: 'ml-cpx-mode-row', role: 'group', 'aria-label': 'מגמת ההקפה של המסלול' }, [
      h('button', {
        type: 'button',
        className: `ml-btn ml-cpx-btn-xs${st.orientation === 1 ? ' ml-btn-primary' : ''}`,
        'aria-pressed': st.orientation === 1 ? 'true' : 'false',
        onClick: () => { st.orientation = 1; renderContourSubLab(host); },
      }, bidiNodes('נגד כיוון השעון (+)')),
      h('button', {
        type: 'button',
        className: `ml-btn ml-cpx-btn-xs${st.orientation === -1 ? ' ml-btn-primary' : ''}`,
        'aria-pressed': st.orientation === -1 ? 'true' : 'false',
        onClick: () => { st.orientation = -1; renderContourSubLab(host); },
      }, bidiNodes('עם כיוון השעון (−)')),
    ]);

    const geomControls = [];
    if (st.contourType === 'circle') {
      geomControls.push(
        createSliderField({ id: 'cpx-cnt-r', label: 'רדיוס מעגל R', min: 0.3, max: 6.0, step: 0.1, value: st.r, onChange: (v) => { st.r = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-cx', label: 'מרכז Re(c)', min: -3.0, max: 3.0, step: 0.2, value: st.cx, onChange: (v) => { st.cx = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-cy', label: 'מרכז Im(c)', min: -3.0, max: 3.0, step: 0.2, value: st.cy, onChange: (v) => { st.cy = v; update(); } }).element
      );
    } else if (st.contourType === 'semicircle') {
      geomControls.push(
        createSliderField({ id: 'cpx-cnt-sr', label: 'רדיוס חצי מעגל R', min: 0.5, max: 8.0, step: 0.2, value: st.r, onChange: (v) => { st.r = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-scx', label: 'מרכז על הציר הממשי', min: -3.0, max: 3.0, step: 0.2, value: st.cx, onChange: (v) => { st.cx = v; update(); } }).element
      );
    } else if (st.contourType === 'ellipse') {
      geomControls.push(
        createSliderField({ id: 'cpx-cnt-rx', label: 'מחצית ציר אופקי a', min: 0.4, max: 6.0, step: 0.2, value: st.rx, onChange: (v) => { st.rx = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-ry', label: 'מחצית ציר אנכי b', min: 0.4, max: 6.0, step: 0.2, value: st.ry, onChange: (v) => { st.ry = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-ecx', label: 'מרכז Re(c)', min: -3.0, max: 3.0, step: 0.2, value: st.cx, onChange: (v) => { st.cx = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-ecy', label: 'מרכז Im(c)', min: -3.0, max: 3.0, step: 0.2, value: st.cy, onChange: (v) => { st.cy = v; update(); } }).element
      );
    } else {
      geomControls.push(
        createSliderField({ id: 'cpx-cnt-x1', label: 'גבול שמאלי x₁', min: -5, max: 2, step: 0.25, value: st.x1, onChange: (v) => { st.x1 = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-x2', label: 'גבול ימני x₂', min: -2, max: 5, step: 0.25, value: st.x2, onChange: (v) => { st.x2 = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-y1', label: 'גבול תחתון y₁', min: -5, max: 2, step: 0.25, value: st.y1, onChange: (v) => { st.y1 = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-y2', label: 'גבול עליון y₂', min: -2, max: 5, step: 0.25, value: st.y2, onChange: (v) => { st.y2 = v; update(); } }).element
      );
    }

    const fnParams = [];
    if (st.presetId === 'improper-real') {
      fnParams.push(createSliderField({ id: 'cpx-cnt-a', label: 'פרמטר קוטב a (ב-z²+a²)', min: 0.5, max: 4, step: 0.25, value: st.a, onChange: (v) => { st.a = v; update(); } }).element);
    } else if (st.presetId === 'jordan-fourier') {
      fnParams.push(
        createSliderField({ id: 'cpx-cnt-ja', label: 'פרמטר a', min: 0.5, max: 3.5, step: 0.25, value: st.a, onChange: (v) => { st.a = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-jw', label: 'תדירות ω', min: 0, max: 3, step: 0.25, value: st.omega, onChange: (v) => { st.omega = v; update(); } }).element
      );
    } else if (st.presetId === 'trig-unit-circle') {
      fnParams.push(
        createSliderField({ id: 'cpx-cnt-ta', label: 'פרמטר a (גדול מ-|b|)', min: 2, max: 10, step: 0.5, value: st.trigA, onChange: (v) => { st.trigA = v; update(); } }).element,
        createSliderField({ id: 'cpx-cnt-tb', label: 'פרמטר b', min: -6, max: 6, step: 0.5, value: st.trigB, onChange: (v) => { st.trigB = v; update(); } }).element
      );
    } else if (st.presetId === 'custom-rational') {
      const applyCntCustom = () => { st.numText = numInp.value; st.denText = denInp.value; update(); };
      const numInp = h('input', {
        id: 'cpx-cnt-num',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-cpx-input-mono',
        value: st.numText,
        'aria-label': 'מקדמי מונה P(z)',
        onKeydown: (e) => { if (e.key === 'Enter') applyCntCustom(); },
      });
      const denInp = h('input', {
        id: 'cpx-cnt-den',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-cpx-input-mono',
        value: st.denText,
        'aria-label': 'מקדמי מכנה Q(z)',
        onKeydown: (e) => { if (e.key === 'Enter') applyCntCustom(); },
      });
      fnParams.push(
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'cpx-cnt-num' }, bidiNodes('מקדמי מונה P(z) (חזקות יורדות)')),
          numInp,
          h('div', { className: 'ml-cpx-hint' }, bidiNodes('למשל "1, 2" עבור z + 2')),
        ]),
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'cpx-cnt-den' }, bidiNodes('מקדמי מכנה Q(z) (חזקות יורדות)')),
          denInp,
          h('div', { className: 'ml-cpx-hint' }, bidiNodes('למשל "1, 0, 1" עבור z² + 1')),
        ]),
        h('button', {
          type: 'button',
          className: 'ml-btn ml-btn-primary',
          onClick: applyCntCustom,
        }, 'עדכן פונקציה')
      );
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.45rem' } }, bidiNodes('הגדרות מסלול γ')),
        h('p', { style: { fontSize: 'var(--text-xs)', marginBottom: '0.6rem' } }, bidiNodes(activePreset.descriptionHe)),
        shapeRow,
        orientRow,
        ...geomControls,
        ...fnParams,
        errBox,
      ])
    );

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(realRefBox);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasPlane]));
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasCum]));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      clear(realRefBox);
      try {
        const res = getContourEvaluation();
        const theme = getPlotTheme();

        if (res.hasBoundaryPole) {
          statusBanner.className = 'ml-cpx-status-banner is-danger';
          statusBanner.replaceChildren(
            h('span', {}, bidiNodes('אזהרה: נקודה סינגולרית נמצאת על שפת המסלול γ — הזז את המסלול או שנה את הרדיוס R!')),
            h('span', { className: 'ltr', dir: 'ltr' }, res.boundaryPoles.map((p) => formatComplexI(p.z0, 3)).join(', '))
          );
        } else {
          const ok = res.discrepancy < 1e-6;
          statusBanner.className = `ml-cpx-status-banner ${ok ? 'is-ok' : 'is-warn'}`;
          const nIn = res.insidePoles.length;
          const nOut = res.outsidePoles.length;
          const inLabel = nIn === 0 ? 'אין קטבים בפנים' : nIn === 1 ? 'קוטב אחד בפנים' : `${nIn} קטבים בפנים`;
          const outLabel = nOut === 0 ? 'אין קטבים בחוץ' : nOut === 1 ? 'קוטב אחד בחוץ' : `${nOut} קטבים בחוץ`;
          statusBanner.replaceChildren(
            h('span', {}, bidiNodes(`אימות משפט השארית: ${inLabel}, ${outLabel}`)),
            h('span', { className: 'ltr', dir: 'ltr' }, `|I_num − 2πiΣRes| = ${res.discrepancy.toExponential(2)}`)
          );
        }

        kpiStrip.replaceChildren(
          kpiCard('אינטגרל נומרי ∮ f dz', res.hasBoundaryPole ? 'לא מוגדר' : formatComplexI(res.numericValue, 4)),
          kpiCard('משפט השארית 2πiΣRes', res.hasBoundaryPole ? '—' : formatComplexI(res.residueValue, 4)),
          kpiCard('הפרש אימות |Δ|', res.hasBoundaryPole ? '—' : res.discrepancy.toExponential(2)),
          kpiCard('קטבים בתוך γ', `${res.insidePoles.length} / ${res.insidePoles.length + res.outsidePoles.length + res.boundaryPoles.length}`)
        );

        if (res.realIntegralRef) {
          realRefBox.appendChild(mathBlock(`${res.realIntegralRef.labelHe} = ${fmt(res.realIntegralRef.exactValue, 6)}`));
        }

        const cSeries = [
          {
            label: 'מסלול γ',
            x: res.contourPoints.map((p) => p.re),
            y: res.contourPoints.map((p) => p.im),
            color: theme.accent,
            lineWidth: 2.4,
          },
        ];
        if (res.insidePoles.length) {
          cSeries.push({
            label: 'קוטב בפנים',
            type: 'scatter',
            marker: 'cross',
            markerSize: 7.5,
            color: theme.series[5],
            x: res.insidePoles.map((p) => p.z0.re),
            y: res.insidePoles.map((p) => p.z0.im),
          });
        }
        if (res.outsidePoles.length) {
          cSeries.push({
            label: 'קוטב בחוץ',
            type: 'scatter',
            marker: 'cross',
            markerSize: 6.5,
            color: theme.textMuted,
            x: res.outsidePoles.map((p) => p.z0.re),
            y: res.outsidePoles.map((p) => p.z0.im),
          });
        }
        if (res.boundaryPoles.length) {
          cSeries.push({
            label: 'על השפה (!)',
            type: 'scatter',
            marker: 'ring',
            markerSize: 8,
            color: theme.series[4],
            x: res.boundaryPoles.map((p) => p.z0.re),
            y: res.boundaryPoles.map((p) => p.z0.im),
          });
        }

        const annotations = [...res.insidePoles, ...res.outsidePoles].map((p) => ({
          x: p.z0.re,
          y: p.z0.im,
          text: `${formatComplexI(p.z0, 2)} (Res=${formatComplexI(p.residue, 3)})`,
          color: res.insidePoles.includes(p) ? theme.series[5] : theme.textMuted,
          dx: 8,
          dy: -6,
        }));

        plotPlane.setConfig({
          title: `מישור z — ∮_γ ${res.formula} dz`,
          xLabel: 'Re(z)',
          yLabel: 'Im(z)',
          height: 320,
          equalAspect: true,
          series: cSeries,
          annotations,
          customDraw: (ctx, { sx, sy, theme: th }) => {
            // Subtle fill inside contour
            if (res.contourPoints.length > 2) {
              const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
              ctx.save();
              ctx.fillStyle = isDark ? 'rgba(91, 157, 255, 0.18)' : 'rgba(15, 82, 186, 0.10)';
              ctx.beginPath();
              res.contourPoints.forEach((pt, idx) => {
                const px = sx(pt.re);
                const py = sy(pt.im);
                if (idx === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              });
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            drawContourArrows(ctx, res.contourPoints, sx, sy, th.accent);
          },
        });

        if (res.cumulative) {
          const reVal = res.residueValue.re;
          const imVal = res.residueValue.im;
          const hLines = Math.abs(reVal - imVal) < 1e-6
            ? [{ y: reVal, color: theme.series[0], dash: [5, 4], label: `Re = Im = ${fmt(reVal, 3)}` }]
            : [
                { y: reVal, color: theme.series[0], dash: [5, 4], label: `Re(2πiΣRes)=${fmt(reVal, 3)}` },
                { y: imVal, color: theme.series[1], dash: [5, 4], label: `Im(2πiΣRes)=${fmt(imVal, 3)}` },
              ];
          plotCum.setConfig({
            title: 'הצטברות האינטגרל הקווי I(t) לאורך המסלול (t ∈ [0, 1])',
            xLabel: 'התקדמות לאורך המסלול t',
            yLabel: 'Re / Im',
            height: 240,
            hLines,
            series: [
              { label: 'Re I(t)', x: res.cumulative.t, y: res.cumulative.re, color: theme.series[0], lineWidth: 2.2 },
              { label: 'Im I(t)', x: res.cumulative.t, y: res.cumulative.im, color: theme.series[1], lineWidth: 2.2 },
            ],
          });
        } else {
          plotCum.setConfig({
            title: 'האינטגרל אינו מוגדר כאשר נקודה סינגולרית נמצאת על המסלול',
            xLabel: 't',
            yLabel: 'I(t)',
            height: 240,
            series: [],
          });
        }
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SUB-LAB 4: LAURENT SERIES IN ANNULI
  // =========================================================================
  function renderLaurentSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.laurent;

    host.appendChild(h('h2', { className: 'sr-only' }, 'טורי לורן בטבעות התכנסות'));

    const presetRow = h('div', { className: 'ml-cpx-presets', role: 'group', 'aria-label': 'בחירת פונקציה לטור לורן' });
    for (const pr of LAURENT_PRESETS) {
      const isLtr = !hasHebrew(pr.shortName);
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-cpx-preset-btn${isLtr ? ' ltr' : ''}${st.presetId === pr.id ? ' is-active' : ''}`,
            dir: isLtr ? 'ltr' : undefined,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              st.z0Re = pr.defaultZ0.re;
              st.z0Im = pr.defaultZ0.im;
              st.annulusIdx = pr.defaultAnnulusIdx;
              renderLaurentSubLab(host);
            },
          },
          isLtr ? pr.shortName : bidiNodes(pr.shortName)
        )
      );
    }

    const activePreset = LAURENT_PRESETS.find((p) => p.id === st.presetId) || LAURENT_PRESETS[0];
    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'בחירת פונקציה לטור לורן'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, activePreset.formula),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const annulusContainer = h('div', { className: 'ml-cpx-annulus-row', role: 'group', 'aria-label': 'בחירת טבעת התכנסות' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const seriesReadout = h('div');
    const coeffTableWrap = h('div', { className: 'ml-card' });

    const canvasAnnulus = h('canvas', { className: 'ml-plot-canvas', height: 300, role: 'img', 'aria-label': 'טבעת ההתכנסות במישור המרוכב' });
    const canvasCoeffs = h('canvas', { className: 'ml-plot-canvas', height: 240, role: 'img', 'aria-label': 'ספקטרום מקדמי לורן |a_n|' });
    const canvasApprox = h('canvas', { className: 'ml-plot-canvas', height: 240, role: 'img', 'aria-label': 'השוואת פונקציה מדויקת מול טור לורן קטום' });
    const plotAnnulus = new CanvasPlot2D(canvasAnnulus, {});
    const plotCoeffs = new CanvasPlot2D(canvasCoeffs, {});
    const plotApprox = new CanvasPlot2D(canvasApprox, {});
    activePlots.push(plotAnnulus, plotCoeffs, plotApprox);

    const z0ReSlider = createSliderField({
      id: 'cpx-lau-z0r',
      label: 'מרכז הפיתוח Re(z₀)',
      min: -2.0,
      max: 2.0,
      step: 0.25,
      value: st.z0Re,
      onChange: (v) => { st.z0Re = v; update(); },
    });
    const z0ImSlider = createSliderField({
      id: 'cpx-lau-z0i',
      label: 'מרכז הפיתוח Im(z₀)',
      min: -2.0,
      max: 2.0,
      step: 0.25,
      value: st.z0Im,
      onChange: (v) => { st.z0Im = v; update(); },
    });
    const nMinSlider = createSliderField({
      id: 'cpx-lau-nmin',
      label: 'חזקה שלילית מינימלית n_min',
      min: -8,
      max: -1,
      step: 1,
      value: st.nMin,
      onChange: (v) => { st.nMin = Math.round(v); update(); },
    });
    const nMaxSlider = createSliderField({
      id: 'cpx-lau-nmax',
      label: 'חזקה חיובית מרבית n_max',
      min: 0,
      max: 8,
      step: 1,
      value: st.nMax,
      onChange: (v) => { st.nMax = Math.round(v); update(); },
    });

    const customNodes = [];
    if (st.presetId === 'custom-rational') {
      const applyLauCustom = () => { st.numText = numInp.value; st.denText = denInp.value; st.annulusIdx = 0; update(); };
      const numInp = h('input', {
        id: 'cpx-lau-num',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-cpx-input-mono',
        value: st.numText,
        'aria-label': 'מקדמי מונה P(z)',
        onKeydown: (e) => { if (e.key === 'Enter') applyLauCustom(); },
      });
      const denInp = h('input', {
        id: 'cpx-lau-den',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-cpx-input-mono',
        value: st.denText,
        'aria-label': 'מקדמי מכנה Q(z)',
        onKeydown: (e) => { if (e.key === 'Enter') applyLauCustom(); },
      });
      customNodes.push(
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'cpx-lau-num' }, bidiNodes('מקדמי מונה P(z) (חזקות יורדות)')),
          numInp,
          h('div', { className: 'ml-cpx-hint' }, bidiNodes('למשל "1" עבור מונה קבוע 1')),
        ]),
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'cpx-lau-den' }, bidiNodes('מקדמי מכנה Q(z) (חזקות יורדות)')),
          denInp,
          h('div', { className: 'ml-cpx-hint' }, bidiNodes('למשל "1, -3, 2" עבור (z−1)(z−2)')),
        ]),
        h('button', {
          type: 'button',
          className: 'ml-btn ml-btn-primary',
          onClick: applyLauCustom,
        }, 'חשב טור לורן')
      );
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.45rem' } }, 'מרכז וטבעת התכנסות'),
        h('p', { style: { fontSize: 'var(--text-xs)', marginBottom: '0.6rem' } }, bidiNodes(activePreset.descriptionHe)),
        h('div', { style: { fontSize: 'var(--text-xs)', fontWeight: 700, marginBottom: '0.35rem' } }, 'בחר טבעת התכנסות:'),
        annulusContainer,
        z0ReSlider.element,
        z0ImSlider.element,
        h('div', { className: 'ml-cpx-mode-row', role: 'group', 'aria-label': 'קיצורי מרכז פיתוח' }, [
          h('button', {
            type: 'button',
            className: 'ml-btn ml-cpx-btn-xs',
            onClick: () => {
              st.z0Re = 0; st.z0Im = 0;
              z0ReSlider.setValue(0); z0ImSlider.setValue(0);
              update();
            },
          }, bidiNodes('איפוס z₀ = 0')),
          h('button', {
            type: 'button',
            className: 'ml-btn ml-cpx-btn-xs',
            onClick: () => {
              st.z0Re = 1; st.z0Im = 0;
              z0ReSlider.setValue(1); z0ImSlider.setValue(0);
              update();
            },
          }, bidiNodes('הזז ל-z₀ = 1')),
        ]),
        nMinSlider.element,
        nMaxSlider.element,
        ...customNodes,
        errBox,
      ])
    );

    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(seriesReadout);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasAnnulus]));
    visualCol.appendChild(
      h('div', { className: 'ml-cpx-dual' }, [
        h('div', { className: 'ml-plot-card' }, [canvasCoeffs]),
        h('div', { className: 'ml-plot-card' }, [canvasApprox]),
      ])
    );
    visualCol.appendChild(coeffTableWrap);
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      clear(seriesReadout);
      try {
        const res = getLaurentSolution();
        st.annulusIdx = res.activeAnnulusIdx;
        const { activeAnnulus, series, approximation, z0, singularities } = res;
        const theme = getPlotTheme();

        // Update annulus selector buttons
        clear(annulusContainer);
        res.annuli.forEach((ann, idx) => {
          const btnChildren = [
            h('span', {}, bidiNodes(ann.kindHe ? `אזור ${idx + 1} (${ann.kindHe})` : `אזור ${idx + 1}`)),
            h('span', { className: 'ltr', dir: 'ltr' }, ann.mathLabel || ann.label),
          ];
          annulusContainer.appendChild(
            h('button', {
              type: 'button',
              className: `ml-btn ml-cpx-annulus-btn${idx === res.activeAnnulusIdx ? ' is-active' : ''}`,
              'aria-pressed': idx === res.activeAnnulusIdx ? 'true' : 'false',
              onClick: () => {
                st.annulusIdx = idx;
                update();
              },
            }, btnChildren)
          );
        });

        kpiStrip.replaceChildren(
          kpiCard(
            'טבעת פעילה',
            activeAnnulus.mathLabel || activeAnnulus.label,
            '',
            activeAnnulus.kindHe ? { status: activeAnnulus.kindHe, tone: 'accent' } : {}
          ),
          kpiCard('רדיוס בדיקה ρ', fmt(series.rho, 4)),
          kpiCard('שארית a₋₁', formatComplexI(series.residue, 4)),
          kpiCard('שגיאה מרבית על ρ', approximation.maxErr.toExponential(2))
        );

        seriesReadout.appendChild(mathBlock(`f(z) ≈ ${series.seriesText}`));

        // 1. Annulus z-plane plot
        const maxDist = Math.max(
          2.2,
          series.rho * 1.45,
          Number.isFinite(activeAnnulus.rOut) ? activeAnnulus.rOut * 1.4 : activeAnnulus.rIn * 2.1,
          ...singularities.map((s) => cAbs(cSub(s.z0, z0)) * 1.35)
        );
        const circles = [
          { cx: z0.re, cy: z0.im, r: series.rho, color: theme.series[1], width: 2.2 },
        ];
        if (activeAnnulus.rIn > 1e-7) {
          circles.push({ cx: z0.re, cy: z0.im, r: activeAnnulus.rIn, color: theme.accent, dash: [5, 4], width: 1.8 });
        }
        if (Number.isFinite(activeAnnulus.rOut)) {
          circles.push({ cx: z0.re, cy: z0.im, r: activeAnnulus.rOut, color: theme.accent, dash: [5, 4], width: 1.8 });
        }

        plotAnnulus.setConfig({
          title: `טבעת התכנסות סביב ${lri(`z₀ = ${formatComplexI(z0, 3)}`)} — ${activeAnnulus.kindHe ? `${activeAnnulus.kindHe}: ` : ''}${lri(activeAnnulus.mathLabel || activeAnnulus.label)}`,
          xLabel: 'Re(z)',
          yLabel: 'Im(z)',
          height: 300,
          equalAspect: true,
          xMin: z0.re - maxDist,
          xMax: z0.re + maxDist,
          yMin: z0.im - maxDist,
          yMax: z0.im + maxDist,
          circles,
          series: [
            {
              label: 'מרכז z₀',
              type: 'scatter',
              marker: 'circle',
              markerSize: 5,
              color: theme.accent,
              x: [z0.re],
              y: [z0.im],
            },
            {
              label: 'סינגולריות',
              type: 'scatter',
              marker: 'cross',
              markerSize: 7.5,
              color: theme.series[5],
              x: singularities.map((s) => s.z0.re),
              y: singularities.map((s) => s.z0.im),
            },
          ],
          customDraw: (ctx, { sx, sy }) => {
            // Shade active convergence annulus using evenodd winding rule!
            const cxPx = sx(z0.re);
            const cyPx = sy(z0.im);
            const pxPerUnit = Math.abs(sx(z0.re + 1) - cxPx);
            const rOutPx = Number.isFinite(activeAnnulus.rOut) ? activeAnnulus.rOut * pxPerUnit : maxDist * 3 * pxPerUnit;
            const rInPx = activeAnnulus.rIn * pxPerUnit;
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            ctx.save();
            ctx.fillStyle = isDark ? 'rgba(91, 157, 255, 0.18)' : 'rgba(15, 82, 186, 0.10)';
            ctx.beginPath();
            ctx.arc(cxPx, cyPx, rOutPx, 0, Math.PI * 2);
            if (rInPx > 0.5) {
              ctx.moveTo(cxPx + rInPx, cyPx);
              ctx.arc(cxPx, cyPx, rInPx, 0, Math.PI * 2, true);
            }
            ctx.fill('evenodd');
            ctx.restore();
          },
        });

        // 2. Coefficient spectrum |a_n| stem/bar plot
        const maxMag = Math.max(0.2, ...series.coeffs.map((c) => c.abs)) * 1.18;
        plotCoeffs.setConfig({
          title: 'ספקטרום מקדמי לורן |a_n|',
          xLabel: 'חזקה n',
          yLabel: '|a_n|',
          height: 240,
          xMin: series.nMin - 0.7,
          xMax: series.nMax + 0.7,
          yMin: 0,
          yMax: maxMag,
          series: [
            {
              label: '|a_n|',
              type: 'scatter',
              marker: 'circle',
              markerSize: 4,
              color: theme.accent,
              x: series.coeffs.map((c) => c.n),
              y: series.coeffs.map((c) => c.abs),
            },
          ],
          customDraw: (ctx, { sx, sy, theme: th }) => {
            const y0 = sy(0);
            const barW = Math.max(6, Math.min(20, (sx(1) - sx(0)) * 0.48));
            for (const c of series.coeffs) {
              const px = sx(c.n);
              const py = sy(c.abs);
              const col = c.n === -1 ? th.series[5] : c.n < 0 ? th.series[3] : th.series[0];
              ctx.save();
              ctx.fillStyle = col;
              ctx.fillRect(px - barW * 0.5, py, barW, Math.max(0, y0 - py));
              ctx.restore();
            }
          },
        });

        // 3. Exact Re(f) vs Truncated Laurent Re(S) on |z - z0| = rho
        plotApprox.setConfig({
          title: `דיוק הקירוב על |z−z₀| = ${fmt(series.rho, 3)} (Re f מול Re S)`,
          xLabel: 'זווית θ [°]',
          yLabel: 'Re(f)',
          height: 240,
          series: [
            { label: 'מדויק Re f(z)', x: approximation.thetaDeg, y: approximation.exactRe, color: theme.series[0], lineWidth: 2.4 },
            { label: 'לורן קטום Re S(z)', x: approximation.thetaDeg, y: approximation.approxRe, color: theme.series[1], lineWidth: 2.0, dash: [6, 4] },
          ],
        });

        // Coefficient table
        clear(coeffTableWrap);
        coeffTableWrap.appendChild(h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes(`טבלת מקדמי לורן (${series.nMin} ≤ n ≤ ${series.nMax})`)));
        const tbody = h('tbody');
        for (const c of series.coeffs) {
          const partLabel = c.n === -1 ? 'שארית (a₋₁)' : c.n < 0 ? 'חלק עיקרי (n < 0)' : 'חלק אנליטי (n ≥ 0)';
          tbody.appendChild(
            h('tr', { className: c.n === -1 ? 'is-residue' : '' }, [
              h('td', { className: 'ltr num', dir: 'ltr' }, `n = ${c.n}`),
              h('td', { className: 'ltr num', dir: 'ltr' }, formatComplexI(c.value, 5)),
              h('td', { className: 'ltr num', dir: 'ltr' }, fmt(c.abs, 4)),
              h('td', {}, bidiNodes(partLabel)),
            ])
          );
        }
        coeffTableWrap.appendChild(
          h('div', { className: 'ml-table-wrap' }, [
            h('table', { className: 'ml-table ml-cpx-table', 'aria-label': 'טבלת מקדמי טור לורן' }, [
              h('thead', {}, [
                h('tr', {}, [
                  h('th', { scope: 'col' }, bidiNodes('חזקה n')),
                  h('th', { scope: 'col' }, bidiNodes('מקדם a_n')),
                  h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, bidiNodes('|a_n|')),
                  h('th', { scope: 'col' }, 'תפקיד בטור'),
                ]),
              ]),
              tbody,
            ]),
          ])
        );
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SOLVER TAB SHELL (SUB-LAB SWITCHER)
  // =========================================================================
  function renderSolverTab() {
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subHost = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const switcher = h('div', { className: 'ml-cpx-subnav ml-no-print', role: 'group', 'aria-label': 'תתי-מעבדות אנליזה מרוכבת' });

    const btns = [];
    function mountSub(id) {
      activeSubLab = id;
      for (const b of btns) {
        b.btn.classList.toggle('is-active', b.id === activeSubLab);
        b.btn.setAttribute('aria-pressed', b.id === activeSubLab ? 'true' : 'false');
      }
      if (id === 'conformal') renderConformalSubLab(subHost);
      else if (id === 'residues') renderResiduesSubLab(subHost);
      else if (id === 'contour') renderContourSubLab(subHost);
      else renderLaurentSubLab(subHost);
    }

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-cpx-subnav-btn${activeSubLab === sl.id ? ' is-active' : ''}`,
          'aria-pressed': activeSubLab === sl.id ? 'true' : 'false',
          onClick: () => mountSub(sl.id),
        },
        sl.label
      );
      btns.push({ id: sl.id, btn });
      switcher.appendChild(btn);
    }

    wrap.appendChild(switcher);
    wrap.appendChild(subHost);
    mountSub(activeSubLab);
    return wrap;
  }

  // =========================================================================
  // STEP-BY-STEP TAB (SYNCED TO ACTIVE SUB-LAB)
  // =========================================================================
  function renderStepsTab() {
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const switcher = h('div', { className: 'ml-cpx-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת תת-מעבדה לפתרון צעד-אחר-צעד' });
    const stepsContent = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subBtns = [];

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-cpx-subnav-btn${activeSubLab === sl.id ? ' is-active' : ''}`,
          'aria-pressed': activeSubLab === sl.id ? 'true' : 'false',
          onClick: () => {
            activeSubLab = sl.id;
            for (const b of subBtns) {
              b.btn.classList.toggle('is-active', b.id === activeSubLab);
              b.btn.setAttribute('aria-pressed', b.id === activeSubLab ? 'true' : 'false');
            }
            fillSteps();
          },
        },
        sl.label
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

        if (activeSubLab === 'conformal') {
          const params = getConformalParams();
          const z0 = complex(state.conformal.probeRe, state.conformal.probeIm);
          const evalRes = evalConformalMap(state.conformal.mapId, z0, params);
          const crRes = verifyCauchyRiemann(state.conformal.mapId, z0, params);
          const spec = getConformalMapSpec(state.conformal.mapId);
          steps = buildConformalSteps(state.conformal.mapId, z0, params, evalRes, crRes);
          heading = `פתרון צעד-אחר-צעד: ניתוח העתקה קונפורמית (${spec.shortName})`;
          previewSvg = renderConformalAngleSvg({ z0, evalRes, mapFormula: spec.shortName });
        } else if (activeSubLab === 'residues') {
          const analysis = getResidueAnalysis();
          steps = buildResidueSteps(analysis);
          heading = 'פתרון צעד-אחר-צעד: מיון סינגולריות וחישוב שאריות';
        } else if (activeSubLab === 'contour') {
          const contourRes = getContourEvaluation();
          steps = buildContourSteps(contourRes);
          heading = 'פתרון צעד-אחר-צעד: אינטגרל מסלולי ומשפט השארית של קושי';
          previewSvg = renderContourSchematicSvg(contourRes);
        } else {
          const laurentRes = getLaurentSolution();
          steps = buildLaurentSteps(laurentRes);
          heading = 'פתרון צעד-אחר-צעד: פיתוח טור לורן בטבעת התכנסות';
          previewSvg = renderAnnulusSchematicSvg(laurentRes);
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
      } catch (err) {
        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`שגיאה בנתונים הנוכחיים: ${err.message}`)),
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
    body.setAttribute('aria-labelledby', `cpx-tab-${tabId}`);
    destroyResources();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderComplexTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'complex',
          generateProblems: generateComplexProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'cpx-tab',
    panelId: 'cpx-tabpanel',
    ariaLabel: 'לשוניות מודול אנליזה מרוכבת',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyResources();
  };
}
