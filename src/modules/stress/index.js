/**
 * Module 2 (Stress, Torsion & Buckling — מאמצים, פיתול וקריסה) complete interactive UI:
 * - Tab 1: Theory & Derivations (Cauchy wedge SVG, Mohr 2D/3D, von Mises/Tresca,
 *          Torsion + Bredt-Batho, Combined loading, Euler/Johnson/Secant buckling)
 * - Tab 2: Interactive Lab with 4 cohesive engineering sub-labs:
 *          (a) Mohr's Circle, Rotating Stress Element & von Mises/Tresca Yield Envelope
 *          (b) Torsion (Solid, Hollow Circular, Thin-Walled Bredt-Batho + Power/RPM)
 *          (c) Combined Loading (N, M, T, V on circular shaft + 4 critical points + send to Mohr)
 *          (d) Column Buckling (Euler, Johnson parabola, weak-axis section & Secant eccentricity)
 * - Tab 3: Live Hebrew step-by-step derivation for the active sub-lab
 * - Tab 4: 10 generated practice problems with checked answers & full Hebrew solutions
 */

import { formatNum, clamp, DEG_TO_RAD } from '../../core/math.js';
import {
  STRESS_MATERIALS,
  BUCKLING_END_CONDITIONS,
  MOHR_PRESETS,
  TORSION_PRESETS,
  COMBINED_PRESETS,
  BUCKLING_PRESETS,
  planeStressAnalysis,
  yieldEnvelopePoints,
  solveTorsion,
  torqueFromPower,
  solveCombinedLoading,
  solveColumnBuckling,
  bucklingCurveSamples,
  buildMohrSteps,
  buildTorsionSteps,
  buildCombinedSteps,
  buildBucklingSteps,
} from '../../core/stress.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, kpiCard, mathInline, bidiNodes, isolateBidiString, lri } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import {
  renderStressElementSvg,
  renderTorsionSchematicSvg,
  renderCombinedSchematicSvg,
  renderBucklingSchematicSvg,
} from './schematic.js';
import { renderStressTheory } from './theory.js';
import { generateStressProblems } from './practice.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function fmtSF(sf) {
  if (!Number.isFinite(sf)) return '∞';
  return formatNum(sf, { sigFigs: 3 });
}

function cloneSection(sec) {
  return { ...sec };
}

export function mountStress(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';

  const subLabs = [
    { id: 'mohr', label: 'מעגל מור וכניעה' },
    { id: 'torsion', label: 'פיתול מוטות' },
    { id: 'combined', label: 'העמסה משולבת' },
    { id: 'buckling', label: 'קריסת עמודים' },
  ];
  let activeSubLab = 'mohr';

  const state = {
    mohr: {
      presetId: MOHR_PRESETS[0].id,
      sx: MOHR_PRESETS[0].sx,
      sy: MOHR_PRESETS[0].sy,
      txy: MOHR_PRESETS[0].txy,
      thetaDeg: MOHR_PRESETS[0].thetaDeg,
      Sy: MOHR_PRESETS[0].Sy,
      show3D: true,
    },
    torsion: {
      presetId: TORSION_PRESETS[0].id,
      T: TORSION_PRESETS[0].T,
      L: TORSION_PRESETS[0].L,
      G: TORSION_PRESETS[0].G,
      Sy: TORSION_PRESETS[0].Sy,
      section: cloneSection(TORSION_PRESETS[0].section),
      powerCalcOpen: false,
      powerKW: 60,
      rpm: 600,
    },
    combined: {
      presetId: COMBINED_PRESETS[0].id,
      N: COMBINED_PRESETS[0].N,
      M: COMBINED_PRESETS[0].M,
      T: COMBINED_PRESETS[0].T,
      V: COMBINED_PRESETS[0].V,
      D: COMBINED_PRESETS[0].D,
      d: COMBINED_PRESETS[0].d,
      Sy: COMBINED_PRESETS[0].Sy,
    },
    buckling: {
      presetId: BUCKLING_PRESETS[0].id,
      L: BUCKLING_PRESETS[0].L,
      E: BUCKLING_PRESETS[0].E,
      Sy: BUCKLING_PRESETS[0].Sy,
      endCondition: BUCKLING_PRESETS[0].endCondition,
      section: cloneSection(BUCKLING_PRESETS[0].section),
      appliedLoad: BUCKLING_PRESETS[0].appliedLoad,
      eccentricity: BUCKLING_PRESETS[0].eccentricity,
    },
  };

  let activePlots = [];
  function destroyPlots() {
    for (const p of activePlots) {
      try {
        p.destroy();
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
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes('מודול 02')),
        h('h1', { style: { marginBottom: '0.2rem' } }, 'מאמצים, פיתול וקריסה'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, 'מודול מלא • חוזק חומרים'),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('ניתוח מלא של מעגל מור (2D + 3D), מאמצים ראשיים, קריטריוני כניעה פון-מיזס וטרסקה, פיתול מוטות עגולים ודקי-דופן, העמסה משולבת וקריסת עמודים (אוילר, ג׳ונסון וסקנט).')
    ),
  ]);

  const body = h('div', { id: 'stress-tabpanel', role: 'tabpanel', 'aria-labelledby': `stress-tab-${activeTab}` });

  // =====================================================================
  // SUB-LAB A: MOHR'S CIRCLE, ROTATING ELEMENT & YIELD CRITERIA
  // =====================================================================
  function renderMohrSubLab(host, { focusPresetId = null } = {}) {
    destroyPlots();
    clear(host);
    const ms = state.mohr;

    host.appendChild(h('h2', { className: 'sr-only' }, 'מעגל מור, מאמצים ראשיים וקריטריוני כניעה'));

    // Presets bar
    const presetGrid = h('div', { className: 'ml-stress-presets', role: 'group', 'aria-label': 'מצבי מאמץ מוכנים להדגמה' });
    const presetBtns = [];
    for (const pr of MOHR_PRESETS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-stress-preset-btn${ms.presetId === pr.id ? ' is-active' : ''}`,
          'aria-pressed': ms.presetId === pr.id ? 'true' : 'false',
          title: isolateBidiString(pr.description),
          onClick: () => {
            ms.presetId = pr.id;
            ms.sx = pr.sx;
            ms.sy = pr.sy;
            ms.txy = pr.txy;
            ms.thetaDeg = pr.thetaDeg;
            ms.Sy = pr.Sy;
            renderMohrSubLab(host, { focusPresetId: pr.id });
          },
        },
        bidiNodes(pr.name)
      );
      presetBtns.push({ id: pr.id, btn });
      presetGrid.appendChild(btn);
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'מצבי מאמץ מוכנים להדגמה'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'σ_x, σ_y, τ_xy [MPa]'),
        ]),
        presetGrid,
      ])
    );
    if (focusPresetId) {
      const targetPreset = presetBtns.find((p) => p.id === focusPresetId);
      if (targetPreset) queueMicrotask(() => targetPreset.btn.focus());
    }

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const safetyBanner = h('div', { 'aria-live': 'polite' });
    const elementWrap = h('div', { className: 'ml-plot-card' });

    const canvasMohr = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 340, 'aria-label': 'מעגל מור במישור σ-τ' });
    const canvasYield = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 340, 'aria-label': 'מעטפות כניעה פון-מיזס וטרסקה' });
    const plotMohr = new CanvasPlot2D(canvasMohr, {});
    const plotYield = new CanvasPlot2D(canvasYield, {});
    activePlots = [plotMohr, plotYield];

    // Controls: Stress tensor sliders
    const clearPreset = () => {
      ms.presetId = null;
      for (const p of presetBtns) {
        p.btn.classList.remove('is-active');
        p.btn.setAttribute('aria-pressed', 'false');
      }
    };

    const sxSlider = createSliderField({
      id: 'mohr-sx',
      label: 'מאמץ נורמלי σ_x',
      min: -250,
      max: 250,
      step: 5,
      value: ms.sx,
      unit: 'MPa',
      onChange: (v) => {
        ms.sx = v;
        clearPreset();
        updateMohr();
      },
    });
    const sySlider = createSliderField({
      id: 'mohr-sy',
      label: 'מאמץ נורמלי σ_y',
      min: -250,
      max: 250,
      step: 5,
      value: ms.sy,
      unit: 'MPa',
      onChange: (v) => {
        ms.sy = v;
        clearPreset();
        updateMohr();
      },
    });
    const txySlider = createSliderField({
      id: 'mohr-txy',
      label: 'מאמץ גזירה τ_xy',
      min: -200,
      max: 200,
      step: 5,
      value: ms.txy,
      unit: 'MPa',
      onChange: (v) => {
        ms.txy = v;
        clearPreset();
        updateMohr();
      },
    });
    const thetaSlider = createSliderField({
      id: 'mohr-theta',
      label: 'זווית סיבוב המישור θ (נגד השעון)',
      min: -90,
      max: 90,
      step: 1,
      value: ms.thetaDeg,
      unit: '°',
      onChange: (v) => {
        ms.thetaDeg = v;
        updateMohr();
      },
    });

    const snapPrincipalBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs',
        onClick: () => {
          const cur = planeStressAnalysis(ms);
          ms.thetaDeg = Number(cur.thetaP1Deg.toFixed(2));
          thetaSlider.setValue(ms.thetaDeg);
          updateMohr();
        },
      },
      bidiNodes('סובב למישור ראשי θ_p1')
    );
    const snapShearBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs',
        onClick: () => {
          const cur = planeStressAnalysis(ms);
          ms.thetaDeg = Number(cur.thetaS1Deg.toFixed(2));
          thetaSlider.setValue(ms.thetaDeg);
          updateMohr();
        },
      },
      bidiNodes('סובב לגזירה מרבית θ_s')
    );
    const resetThetaBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs ml-btn-ghost',
        onClick: () => {
          ms.thetaDeg = 0;
          thetaSlider.setValue(0);
          updateMohr();
        },
      },
      bidiNodes('אפס θ=0°')
    );

    const show3DCheck = h('input', {
      type: 'checkbox',
      id: 'mohr-show-3d',
      checked: ms.show3D,
      onChange: () => {
        ms.show3D = show3DCheck.checked;
        updateMohr();
      },
    });
    show3DCheck.checked = ms.show3D;

    const syYieldSlider = createSliderField({
      id: 'mohr-yield-sy',
      label: 'גבול כניעה S_y',
      min: 50,
      max: 900,
      step: 5,
      value: ms.Sy,
      unit: 'MPa',
      onChange: (v) => {
        ms.Sy = Math.max(10, v);
        clearPreset();
        updateMohr();
      },
    });

    const mohrMatEntries = [];
    const matBtns = h(
      'div',
      { role: 'group', 'aria-label': 'בחירת חומר', style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.55rem' } },
      STRESS_MATERIALS.map((m) => {
        const isMatch = Math.abs(ms.Sy - m.Sy / 1e6) < 0.5;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs ml-stress-mat-btn${isMatch ? ' is-active' : ''}`,
            'aria-pressed': isMatch ? 'true' : 'false',
            onClick: () => {
              ms.Sy = m.Sy / 1e6;
              syYieldSlider.setValue(ms.Sy);
              clearPreset();
              updateMohr();
            },
          },
          bidiNodes(`${m.shortName} (${m.Sy / 1e6} MPa)`)
        );
        mohrMatEntries.push({ m, btn });
        return btn;
      })
    );

    function syncMohrMatBtns() {
      for (const { m, btn } of mohrMatEntries) {
        const isMatch = Math.abs(ms.Sy - m.Sy / 1e6) < 0.5;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.7rem' } }, 'רכיבי טנזור המאמץ המישורי'),
        sxSlider.element,
        sySlider.element,
        txySlider.element,
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.65rem' } }, 'סיבוב מישור ובדיקה תלת-ממדית'),
        thetaSlider.element,
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.7rem' } }, [
          snapPrincipalBtn,
          snapShearBtn,
          resetThetaBtn,
        ]),
        h('label', { htmlFor: 'mohr-show-3d', style: { display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)', cursor: 'pointer' } }, [
          show3DCheck,
          ...bidiNodes('הצג מעגלי מור תלת-ממדיים (σ₃ = 0)'),
        ]),
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'חוזק כניעה וקריטריוני כשל'),
        matBtns,
        syYieldSlider.element,
      ])
    );

    const plotsRow = h('div', { className: 'ml-grid-2' }, [
      h('div', { className: 'ml-plot-card' }, [canvasMohr]),
      h('div', { className: 'ml-plot-card' }, [canvasYield]),
    ]);

    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(safetyBanner);
    visualCol.appendChild(plotsRow);
    visualCol.appendChild(
      h('div', { className: 'ml-card', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.45rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('אלמנט מאמץ מקורי לעומת מסובב בזווית θ')),
          h('span', { className: 'ml-badge' }, ['ציר ', mathInline('x′'), ' מסובב נגד השעון בזווית ', mathInline('θ')]),
        ]),
        elementWrap,
      ])
    );

    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateMohr() {
      syncMohrMatBtns();
      const res = planeStressAnalysis(ms);
      const y = res.yield;
      const theme = getPlotTheme();

      // KPIs
      kpiStrip.replaceChildren(
        kpiCard('מאמץ ראשי σ₁', fmt(res.sigma1), 'MPa'),
        kpiCard('מאמץ ראשי σ₂', fmt(res.sigma2), 'MPa'),
        kpiCard('זווית ראשית θ_p1', fmt(res.thetaP1Deg, 3), '°'),
        kpiCard('גזירה במישור R = τ_in', fmt(res.tauMaxInPlane), 'MPa'),
        kpiCard('גזירה מוחלטת 3D τ_abs', fmt(res.tauMaxAbs), 'MPa'),
        kpiCard('פון-מיזס σ_vM', `${fmt(y.sigmaVM, 3)} MPa (SF=${fmtSF(y.sfVM)})`),
        kpiCard('טרסקה σ_Tr', `${fmt(y.sigmaTresca, 3)} MPa (SF=${fmtSF(y.sfTresca)})`)
      );

      // Safety status banner
      clear(safetyBanner);
      let statusCls = 'ml-feedback is-correct';
      let statusText = `מצב בטוח לפי שני הקריטריונים: SF_vM = ${fmtSF(y.sfVM)} , SF_Tr = ${fmtSF(y.sfTresca)}`;
      if (y.yieldsVM && y.yieldsTresca) {
        statusCls = 'ml-feedback is-wrong';
        statusText = `כניעה צפויה לפי פון-מיזס וטרסקה! (σ_vM = ${fmt(y.sigmaVM)} ≥ S_y = ${fmt(ms.Sy)} MPa)`;
      } else if (y.yieldsTresca && !y.yieldsVM) {
        statusCls = 'ml-feedback ml-feedback-warn';
        statusText = `אזור ביניים: טרסקה מנבא כניעה (SF_Tr = ${fmtSF(y.sfTresca)} < 1) בעוד פון-מיזס עדיין בטוח (SF_vM = ${fmtSF(y.sfVM)})!`;
      }
      if (res.is3DShearGoverning) {
        statusText += ` • שים לב: גזירה מרבית מוחלטת מחוץ למישור (τ_abs = ${fmt(res.tauMaxAbs)} > R = ${fmt(res.radius)} MPa).`;
      }
      safetyBanner.appendChild(
        h(
          'div',
          { className: statusCls, role: y.yieldsVM ? 'alert' : 'status', style: { marginTop: 0 } },
          bidiNodes(statusText)
        )
      );

      // Dual SVG stress element
      clear(elementWrap);
      elementWrap.appendChild(renderStressElementSvg(res));

      // Plot 1: Mohr's Circle (equal aspect)
      const circles = [];
      if (ms.show3D) {
        // Draw the two out-of-plane circles dashed behind main circle
        circles.push({
          cx: res.circles3D[1].center,
          cy: 0,
          r: res.circles3D[1].radius,
          color: theme.series[2],
          dash: [5, 4],
          width: 1.5,
        });
        circles.push({
          cx: res.circles3D[2].center,
          cy: 0,
          r: res.circles3D[2].radius,
          color: theme.series[3],
          dash: [5, 4],
          width: 1.5,
        });
      }
      circles.push({
        cx: res.sigmaAvg,
        cy: 0,
        r: Math.max(res.radius, 1e-6),
        color: theme.series[0],
        width: 2.4,
      });

      const tr = res.transformed;
      const mohrSeries = [
        // Original diameter X - Y
        {
          label: 'קוטר מקורי X–Y',
          x: [ms.sx, ms.sy],
          y: [ms.txy, -ms.txy],
          type: 'line',
          color: theme.textMuted,
          dash: [4, 3],
          lineWidth: 1.5,
          marker: 'ring',
          markerSize: 4.5,
        },
        // Rotated diameter X'(theta) - Y'(theta)
        {
          label: `קוטר מסובב (2θ=${fmt(2 * ms.thetaDeg, 3)}°)`,
          x: [tr.sx, tr.sy],
          y: [tr.txy, -tr.txy],
          type: 'line',
          color: theme.series[1],
          lineWidth: 2.2,
          marker: 'circle',
          markerSize: 5,
        },
        // Principal stresses + center
        {
          label: 'מאמצים ראשיים (σ₁, σ₂)',
          x: [res.sigma1, res.sigma2, res.sigmaAvg],
          y: [0, 0, 0],
          type: 'scatter',
          color: theme.series[0],
          marker: 'circle',
          markerSize: 4.5,
        },
      ];

      // Ensure comfortable bounds even when radius == 0 (hydrostatic)
      const minSpan = Math.max(res.radius * 1.4, Math.abs(res.sigmaAvg) * 0.4, 40);
      const padBounds =
        res.radius < 1e-6
          ? {
              xMin: res.sigmaAvg - minSpan,
              xMax: res.sigmaAvg + minSpan,
              yMin: -minSpan,
              yMax: minSpan,
            }
          : {};

      const mohrAnnotations = [
        { x: res.sigma1, y: 0, text: `σ₁=${fmt(res.sigma1, 3)}`, color: theme.series[0], dx: 6, dy: -8 },
        { x: res.sigma2, y: 0, text: `σ₂=${fmt(res.sigma2, 3)}`, color: theme.series[0], align: 'right', dx: -6, dy: -8 },
        { x: res.sigmaAvg, y: 0, text: `C=${fmt(res.sigmaAvg, 3)}`, color: theme.textMuted, dx: 4, dy: 14 },
        { x: ms.sx, y: ms.txy, text: 'X', color: theme.textMuted, dx: 6, dy: ms.txy >= 0 ? -6 : 14 },
        { x: tr.sx, y: tr.txy, text: 'X′', color: theme.series[1], dx: 6, dy: tr.txy >= 0 ? -6 : 14 },
      ];
      if (ms.show3D) {
        mohrAnnotations.push({ x: 0, y: 0, text: 'σ₃=0', color: theme.series[2], dx: 4, dy: 14 });
      }

      plotMohr.setConfig({
        title: 'מעגל מור במישור (σ, τ) [MPa]',
        xLabel: 'מאמץ נורמלי σ [MPa]',
        yLabel: 'מאמץ גזירה τ [MPa]',
        height: 340,
        equalAspect: true,
        ...padBounds,
        circles,
        series: mohrSeries,
        annotations: mohrAnnotations,
        customDraw: (ctx, { sx: toX, sy: toY }) => {
          if (res.radius < 1e-6 || Math.abs(ms.thetaDeg) < 0.5) return;
          // Draw 2*theta arc around center C from original X to rotated X'
          const cx = toX(res.sigmaAvg);
          const cy = toY(0);
          const rPx = Math.abs(toX(res.sigmaAvg + res.radius) - cx);
          const arcR = Math.min(34, Math.max(14, rPx * 0.32));
          // In screen coords (y down), math angle phi corresponds to screen angle -phi
          const a0 = -Math.atan2(ms.txy, ms.sx - res.sigmaAvg);
          const a1 = -Math.atan2(tr.txy, tr.sx - res.sigmaAvg);
          ctx.save();
          ctx.strokeStyle = theme.series[1];
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          // Positive CCW theta moves CW on (+tau upward) Mohr circle => increasing screen angle
          ctx.arc(cx, cy, arcR, a0, a1, ms.thetaDeg < 0);
          ctx.stroke();
          ctx.restore();
        },
      });

      // Plot 2: Yield Envelopes (von Mises ellipse + Tresca hexagon)
      const env = yieldEnvelopePoints(ms.Sy, 128);
      const maxCoord = Math.max(ms.Sy * 1.35, Math.abs(res.sigma1) * 1.2, Math.abs(res.sigma2) * 1.2);
      const opColor = y.yieldsVM ? theme.series[5] : y.yieldsTresca ? theme.series[4] : theme.series[2];

      plotYield.setConfig({
        title: `מעטפת כניעה במישור (σ₁, σ₂)  |  S_y = ${fmt(ms.Sy)} MPa`,
        xLabel: 'σ₁ [MPa]',
        yLabel: 'σ₂ [MPa]',
        height: 340,
        equalAspect: true,
        xMin: -maxCoord,
        xMax: maxCoord,
        yMin: -maxCoord,
        yMax: maxCoord,
        series: [
          {
            label: 'פון-מיזס (אליפסה)',
            x: env.vonMises.x,
            y: env.vonMises.y,
            type: 'line',
            color: theme.series[0],
            lineWidth: 2.3,
          },
          {
            label: 'טרסקה (משושה)',
            x: env.tresca.x,
            y: env.tresca.y,
            type: 'line',
            color: theme.series[1],
            dash: [6, 4],
            lineWidth: 2,
          },
          {
            label: 'קו עומס (0 → σ₁,σ₂)',
            x: [0, res.sigma1],
            y: [0, res.sigma2],
            type: 'line',
            color: opColor,
            lineWidth: 2.1,
          },
          {
            label: 'נקודת העבודה',
            x: [res.sigma1],
            y: [res.sigma2],
            type: 'scatter',
            color: opColor,
            marker: 'circle',
            markerSize: 6,
          },
        ],
        annotations: [
          {
            x: res.sigma1,
            y: res.sigma2,
            text: `(${fmt(res.sigma1, 3)}, ${fmt(res.sigma2, 3)})`,
            color: opColor,
            align: res.sigma1 > maxCoord * 0.45 ? 'right' : 'left',
            dx: res.sigma1 > maxCoord * 0.45 ? -8 : 8,
            dy: -8,
          },
        ],
      });
    }

    updateMohr();
  }

  // =====================================================================
  // SUB-LAB B: TORSION (SOLID, HOLLOW, THIN-WALLED BREDT-BATHO)
  // =====================================================================
  function renderTorsionSubLab(host, { focusPresetId = null, focusSectionSel = false } = {}) {
    destroyPlots();
    clear(host);
    const ts = state.torsion;

    host.appendChild(h('h2', { className: 'sr-only' }, 'פיתול מוטות עגולים ופרופילים דקי-דופן'));

    // Presets
    const presetGrid = h('div', { className: 'ml-stress-presets', role: 'group', 'aria-label': 'תבניות פיתול מוכנות' });
    const presetBtns = [];
    const clearPreset = () => {
      ts.presetId = null;
      for (const p of presetBtns) {
        p.btn.classList.remove('is-active');
        p.btn.setAttribute('aria-pressed', 'false');
      }
    };
    for (const pr of TORSION_PRESETS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-stress-preset-btn${ts.presetId === pr.id ? ' is-active' : ''}`,
          'aria-pressed': ts.presetId === pr.id ? 'true' : 'false',
          onClick: () => {
            ts.presetId = pr.id;
            ts.T = pr.T;
            ts.L = pr.L;
            ts.G = pr.G;
            ts.Sy = pr.Sy;
            ts.section = cloneSection(pr.section);
            renderTorsionSubLab(host, { focusPresetId: pr.id });
          },
        },
        bidiNodes(pr.name)
      );
      presetBtns.push({ id: pr.id, btn });
      presetGrid.appendChild(btn);
    }
    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'תבניות פיתול מוכנות'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'τ = Tr/J  |  φ = TL/GJ'),
        ]),
        presetGrid,
      ])
    );
    if (focusPresetId) {
      const targetPreset = presetBtns.find((p) => p.id === focusPresetId);
      if (targetPreset) queueMicrotask(() => targetPreset.btn.focus());
    }

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    const errorBox = h('div', { 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const schematicWrap = h('div', { className: 'ml-plot-card' });
    const canvasRadial = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 245, 'aria-label': 'פילוג מאמץ גזירה רדיאלי τ(r)' });
    const canvasAxial = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 245, 'aria-label': 'זווית פיתול לאורך המוט φ(x)' });
    const plotRadial = new CanvasPlot2D(canvasRadial, {});
    const plotAxial = new CanvasPlot2D(canvasAxial, {});
    activePlots = [plotRadial, plotAxial];

    // Torque + Power/RPM quick helper
    const tSlider = createSliderField({
      id: 'torsion-T',
      label: 'מומנט פיתול T',
      min: 50,
      max: 8000,
      step: 50,
      value: ts.T,
      unit: 'N·m',
      onChange: (v) => {
        ts.T = v;
        clearPreset();
        updateTorsion();
      },
    });
    const lSlider = createSliderField({
      id: 'torsion-L',
      label: 'אורך המוט L',
      min: 0.2,
      max: 6,
      step: 0.1,
      value: ts.L,
      unit: 'm',
      onChange: (v) => {
        ts.L = Math.max(0.1, v);
        clearPreset();
        updateTorsion();
      },
    });

    const powerBox = h('div', { id: 'torsion-power-calc', style: { marginTop: '0.4rem' } });
    function renderPowerBox() {
      clear(powerBox);
      if (!ts.powerCalcOpen) return;
      const pInp = h('input', {
        type: 'number',
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '100%' },
        min: 1,
        step: 5,
        value: ts.powerKW,
        onInput: () => { ts.powerKW = Number(pInp.value) || 0; },
      });
      const nInp = h('input', {
        type: 'number',
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '100%' },
        min: 10,
        step: 50,
        value: ts.rpm,
        onInput: () => { ts.rpm = Number(nInp.value) || 1; },
      });
      const applyBtn = h(
        'button',
        {
          type: 'button',
          className: 'ml-btn ml-btn-primary ml-btn-xs',
          style: { marginTop: '0.5rem' },
          onClick: () => {
            if (ts.rpm > 0) {
              const { torque } = torqueFromPower(ts.powerKW * 1e3, ts.rpm);
              ts.T = Number(torque.toFixed(1));
              tSlider.setValue(ts.T);
              clearPreset();
              updateTorsion();
            }
          },
        },
        bidiNodes('חשב T = P / ω והחל')
      );
      powerBox.appendChild(
        h('div', { className: 'ml-stress-subpanel' }, [
          h('div', { className: 'ml-stress-sec-grid' }, [
            h('label', { className: 'ml-stress-mini-lbl' }, [...bidiNodes('הספק P [kW]'), pInp]),
            h('label', { className: 'ml-stress-mini-lbl' }, [...bidiNodes('מהירות N [rpm]'), nInp]),
          ]),
          applyBtn,
        ])
      );
    }
    const powerToggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs',
        'aria-controls': 'torsion-power-calc',
        'aria-expanded': ts.powerCalcOpen ? 'true' : 'false',
        onClick: () => {
          ts.powerCalcOpen = !ts.powerCalcOpen;
          powerToggleBtn.setAttribute('aria-expanded', ts.powerCalcOpen ? 'true' : 'false');
          powerToggleBtn.replaceChildren(
            ...(ts.powerCalcOpen ? ['סגור מחשבון הספק'] : bidiNodes('חשב מומנט מהספק וסל״ד (T = P/ω)'))
          );
          renderPowerBox();
        },
      },
      ts.powerCalcOpen ? 'סגור מחשבון הספק' : bidiNodes('חשב מומנט מהספק וסל״ד (T = P/ω)')
    );
    renderPowerBox();

    // Section editor
    const secTypeSel = h(
      'select',
      {
        className: 'ml-input',
        'aria-label': 'סוג חתך בפיתול',
        onChange: () => {
          const t = secTypeSel.value;
          if (t === 'solid-circle') ts.section = { type: 'solid-circle', D: 0.05 };
          else if (t === 'hollow-circle') ts.section = { type: 'hollow-circle', D: 0.06, d: 0.044 };
          else ts.section = { type: 'thin-rect', bm: 0.08, hm: 0.05, t: 0.004 };
          ts.presetId = null;
          renderTorsionSubLab(host, { focusSectionSel: true });
        },
      },
      [
        h('option', { value: 'solid-circle', selected: ts.section.type === 'solid-circle' }, isolateBidiString('גל עגול מלא (D)')),
        h('option', { value: 'hollow-circle', selected: ts.section.type === 'hollow-circle' }, isolateBidiString('צינור עגול חלול (D, d)')),
        h('option', { value: 'thin-rect', selected: ts.section.type === 'thin-rect' }, isolateBidiString('פרופיל מלבני דק-דופן (Bredt-Batho)')),
      ]
    );
    if (focusSectionSel) queueMicrotask(() => secTypeSel.focus());

    const secFieldsWrap = h('div', { style: { marginTop: '0.65rem' } });
    if (ts.section.type === 'solid-circle') {
      secFieldsWrap.appendChild(
        createSliderField({
          id: 'torsion-D',
          label: 'קוטר חיצוני D',
          min: 15,
          max: 150,
          step: 2,
          value: Number((ts.section.D * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => {
            ts.section.D = v / 1e3;
            clearPreset();
            updateTorsion();
          },
        }).element
      );
    } else if (ts.section.type === 'hollow-circle') {
      secFieldsWrap.appendChild(
        createSliderField({
          id: 'torsion-D',
          label: 'קוטר חיצוני D',
          min: 20,
          max: 160,
          step: 2,
          value: Number((ts.section.D * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => {
            ts.section.D = v / 1e3;
            clearPreset();
            updateTorsion();
          },
        }).element
      );
      secFieldsWrap.appendChild(
        createSliderField({
          id: 'torsion-d',
          label: 'קוטר פנימי d',
          min: 4,
          max: 140,
          step: 2,
          value: Number((ts.section.d * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => {
            ts.section.d = v / 1e3;
            clearPreset();
            updateTorsion();
          },
        }).element
      );
    } else {
      secFieldsWrap.appendChild(
        createSliderField({
          id: 'torsion-bm',
          label: 'רוחב קו אמצע b_m',
          min: 20,
          max: 200,
          step: 2,
          value: Number((ts.section.bm * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { ts.section.bm = v / 1e3; clearPreset(); updateTorsion(); },
        }).element
      );
      secFieldsWrap.appendChild(
        createSliderField({
          id: 'torsion-hm',
          label: 'גובה קו אמצע h_m',
          min: 20,
          max: 200,
          step: 2,
          value: Number((ts.section.hm * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { ts.section.hm = v / 1e3; clearPreset(); updateTorsion(); },
        }).element
      );
      secFieldsWrap.appendChild(
        createSliderField({
          id: 'torsion-t',
          label: 'עובי דופן t',
          min: 1,
          max: 15,
          step: 0.5,
          value: Number((ts.section.t * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { ts.section.t = v / 1e3; clearPreset(); updateTorsion(); },
        }).element
      );
    }

    const gSlider = createSliderField({
      id: 'torsion-G',
      label: 'מודול גזירה G',
      min: 10,
      max: 120,
      step: 1,
      value: Number((ts.G / 1e9).toFixed(1)),
      unit: 'GPa',
      onChange: (v) => { ts.G = v * 1e9; clearPreset(); updateTorsion(); },
    });
    const sySlider = createSliderField({
      id: 'torsion-Sy',
      label: 'גבול כניעה S_y',
      min: 80,
      max: 900,
      step: 5,
      value: Number((ts.Sy / 1e6).toFixed(0)),
      unit: 'MPa',
      onChange: (v) => { ts.Sy = v * 1e6; clearPreset(); updateTorsion(); },
    });

    const torsionMatEntries = [];
    const matBtns = h(
      'div',
      { role: 'group', 'aria-label': 'בחירת חומר', style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' } },
      STRESS_MATERIALS.map((m) => {
        const isMatch = Math.abs(ts.G - m.G) <= 1e-6 * m.G && Math.abs(ts.Sy - m.Sy) <= 1e-6 * m.Sy;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs ml-stress-mat-btn${isMatch ? ' is-active' : ''}`,
            'aria-pressed': isMatch ? 'true' : 'false',
            onClick: () => {
              ts.G = m.G;
              ts.Sy = m.Sy;
              gSlider.setValue(m.G / 1e9);
              sySlider.setValue(m.Sy / 1e6);
              clearPreset();
              updateTorsion();
            },
          },
          bidiNodes(`${m.shortName} (G=${m.G / 1e9} GPa)`)
        );
        torsionMatEntries.push({ m, btn });
        return btn;
      })
    );

    function syncTorsionMatBtns() {
      for (const { m, btn } of torsionMatEntries) {
        const isMatch = Math.abs(ts.G - m.G) <= 1e-6 * m.G && Math.abs(ts.Sy - m.Sy) <= 1e-6 * m.Sy;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.65rem' } }, 'מומנט ואורך המוט'),
        tSlider.element,
        powerToggleBtn,
        powerBox,
        h('div', { style: { marginTop: '0.7rem' } }, [lSlider.element]),
      ])
    );
    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'גיאומטריית החתך'),
        secTypeSel,
        secFieldsWrap,
      ])
    );
    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('חומר (G, S_y)')),
        matBtns,
        gSlider.element,
        sySlider.element,
      ])
    );

    visualCol.appendChild(errorBox);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(
      h('div', { className: 'ml-card', style: { padding: '0.85rem 1rem' } }, [
        h('h3', { style: { marginBottom: '0.45rem', fontSize: 'var(--text-base)' } }, 'תרשים גל בפיתול ופילוג הגזירה בחתך'),
        schematicWrap,
      ])
    );
    visualCol.appendChild(
      h('div', { className: 'ml-grid-2' }, [
        h('div', { className: 'ml-plot-card' }, [canvasRadial]),
        h('div', { className: 'ml-plot-card' }, [canvasAxial]),
      ])
    );

    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateTorsion() {
      syncTorsionMatBtns();
      clear(errorBox);
      let res;
      try {
        res = solveTorsion({ T: ts.T, L: ts.L, G: ts.G, Sy: ts.Sy, section: ts.section });
      } catch {
        errorBox.appendChild(
          h('div', { className: 'ml-feedback is-wrong', role: 'alert', style: { marginTop: 0 } }, bidiNodes('מידות חתך לא תקינות — יש לוודא d < D וכן עובי דופן t קטן ממידות החתך.'))
        );
        return;
      }

      const theme = getPlotTheme();
      const cards = [
        kpiCard('מומנט אינרציה פולארי J', fmt(res.J * 1e8), 'cm⁴'),
        kpiCard('מאמץ גזירה מרבי τ_max', fmt(res.tauMax / 1e6), 'MPa'),
        kpiCard('זווית פיתול φ', `${fmt(res.phiDeg, 3)}°`, `(${fmt(res.phiRad * 1e3, 3)} mrad)`),
        kpiCard('קצב פיתול θ′', fmt(res.twistRateDegPerM, 3), '°/m'),
        kpiCard('מקדם ביטחון פון-מיזס', fmtSF(res.yield.sfVM), ''),
        kpiCard('מקדם ביטחון טרסקה', fmtSF(res.yield.sfTresca), ''),
      ];
      if (res.solidRef) {
        cards.push(
          kpiCard('חיסכון מסה מול גל מלא', `${fmt(res.solidRef.massSavedFraction * 100, 3)}%`, `(J=${fmt(res.solidRef.stiffnessRatio * 100, 3)}%)`)
        );
      }
      if (res.shearFlow !== null) {
        cards.push(kpiCard('זרימת גזירה q = T/(2A_m)', fmt(res.shearFlow / 1e3), 'kN/m'));
      }
      kpiStrip.replaceChildren(...cards);

      clear(schematicWrap);
      schematicWrap.appendChild(renderTorsionSchematicSvg(res));

      // Plot 1: Radial shear stress profile (or uniform thin-wall shear profile)
      if (res.radialProfile) {
        const rMM = res.radialProfile.r.map((r) => r * 1e3);
        const tauMPa = res.radialProfile.tau.map((t) => t / 1e6);
        plotRadial.setConfig({
          title: 'פילוג מאמץ גזירה לאורך הרדיוס τ(r)',
          xLabel: 'רדיוס r [mm]',
          yLabel: 'τ [MPa]',
          height: 245,
          xMin: 0,
          xMax: res.props.rOuter * 1e3,
          includeZeroY: true,
          legend: false,
          hLines: [
            { y: ts.Sy / (Math.sqrt(3) * 1e6), color: theme.series[5], dash: [5, 4], label: 'τ_y (vM)' },
          ],
          series: [
            {
              label: 'τ(r)',
              x: rMM,
              y: tauMPa,
              type: 'area',
              color: theme.series[1],
              fillAlpha: 0.22,
              lineWidth: 2.3,
            },
          ],
        });
      } else {
        // Thin-walled constant shear across wall thickness t
        const tMM = res.props.t * 1e3;
        const tauM = res.tauMax / 1e6;
        plotRadial.setConfig({
          title: 'מאמץ גזירה אחיד בדופן דקה (Bredt-Batho)',
          xLabel: 'עובי דופן z [mm]',
          yLabel: 'τ [MPa]',
          height: 245,
          xMin: 0,
          xMax: tMM,
          includeZeroY: true,
          legend: false,
          hLines: [
            { y: ts.Sy / (Math.sqrt(3) * 1e6), color: theme.series[5], dash: [5, 4], label: 'τ_y (vM)' },
          ],
          series: [
            {
              label: 'τ = T/(2tA_m)',
              x: [0, tMM],
              y: [tauM, tauM],
              type: 'area',
              color: theme.series[1],
              fillAlpha: 0.22,
              lineWidth: 2.4,
            },
          ],
        });
      }

      // Plot 2: Axial twist angle phi(x)
      plotAxial.setConfig({
        title: 'זווית פיתול מצטברת לאורך המוט φ(x)',
        xLabel: 'x [m]',
        yLabel: 'φ [°]',
        height: 245,
        xMin: 0,
        xMax: ts.L,
        includeZeroY: true,
        legend: false,
        series: [
          {
            label: 'φ(x)',
            x: res.axialProfile.x,
            y: res.axialProfile.phiDeg,
            type: 'area',
            color: theme.series[0],
            fillAlpha: 0.18,
            lineWidth: 2.3,
          },
        ],
      });
    }

    updateTorsion();
  }

  // =====================================================================
  // SUB-LAB C: COMBINED LOADING (N + M + T + V ON CIRCULAR SHAFT)
  // =====================================================================
  function renderCombinedSubLab(host, { focusPresetId = null } = {}) {
    destroyPlots();
    clear(host);
    const cs = state.combined;

    host.appendChild(h('h2', { className: 'sr-only' }, 'העמסה משולבת על גל'));

    // Presets
    const presetGrid = h('div', { className: 'ml-stress-presets', role: 'group', 'aria-label': 'תרחישי העמסה משולבת מוכנים' });
    const presetBtns = [];
    const clearPreset = () => {
      cs.presetId = null;
      for (const p of presetBtns) {
        p.btn.classList.remove('is-active');
        p.btn.setAttribute('aria-pressed', 'false');
      }
    };
    for (const pr of COMBINED_PRESETS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-stress-preset-btn${cs.presetId === pr.id ? ' is-active' : ''}`,
          'aria-pressed': cs.presetId === pr.id ? 'true' : 'false',
          onClick: () => {
            cs.presetId = pr.id;
            cs.N = pr.N;
            cs.M = pr.M;
            cs.T = pr.T;
            cs.V = pr.V;
            cs.D = pr.D;
            cs.d = pr.d;
            cs.Sy = pr.Sy;
            renderCombinedSubLab(host, { focusPresetId: pr.id });
          },
        },
        bidiNodes(pr.name)
      );
      presetBtns.push({ id: pr.id, btn });
      presetGrid.appendChild(btn);
    }
    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'תרחישי העמסה משולבת מוכנים'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'N + M + T + V'),
        ]),
        presetGrid,
      ])
    );
    if (focusPresetId) {
      const targetPreset = presetBtns.find((p) => p.id === focusPresetId);
      if (targetPreset) queueMicrotask(() => targetPreset.btn.focus());
    }

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    const errorBox = h('div', { 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const schematicWrap = h('div', { className: 'ml-plot-card' });
    const pointsTableWrap = h('div', { className: 'ml-table-wrap' });
    const sendToMohrBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-primary ml-btn-xs ml-no-print',
        onClick: () => {
          try {
            const cur = solveCombinedLoading(cs);
            const cp = cur.criticalPoint;
            state.mohr.presetId = null;
            state.mohr.sx = Number((cp.sx / 1e6).toFixed(2));
            state.mohr.sy = 0;
            state.mohr.txy = Number((cp.txy / 1e6).toFixed(2));
            state.mohr.thetaDeg = 0;
            state.mohr.Sy = Number((cs.Sy / 1e6).toFixed(0));
            selectSubLab('mohr');
          } catch {
            // ignore
          }
        },
      },
      ['פתח נקודה קריטית במעגל מור ', h('span', { 'aria-hidden': 'true' }, '←')]
    );

    const canvasProfile = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 265, 'aria-label': 'פילוג מאמצים היקפי סביב הגל' });
    const plotProfile = new CanvasPlot2D(canvasProfile, {});
    activePlots = [plotProfile];

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.65rem' } }, 'עומסים הפועלים על החתך'),
        createSliderField({
          id: 'comb-N',
          label: 'כוח צירי N (חיובי: מתיחה, שלילי: לחיצה)',
          min: -150,
          max: 150,
          step: 5,
          value: Number((cs.N / 1e3).toFixed(1)),
          unit: 'kN',
          onChange: (v) => { cs.N = v * 1e3; clearPreset(); updateCombined(); },
        }).element,
        createSliderField({
          id: 'comb-M',
          label: 'מומנט כפיפה M',
          min: 0,
          max: 4000,
          step: 50,
          value: cs.M,
          unit: 'N·m',
          onChange: (v) => { cs.M = v; clearPreset(); updateCombined(); },
        }).element,
        createSliderField({
          id: 'comb-T',
          label: 'מומנט פיתול T',
          min: 0,
          max: 4000,
          step: 50,
          value: cs.T,
          unit: 'N·m',
          onChange: (v) => { cs.T = v; clearPreset(); updateCombined(); },
        }).element,
        createSliderField({
          id: 'comb-V',
          label: 'כוח גזירה רוחבי V',
          min: 0,
          max: 100,
          step: 2,
          value: Number((cs.V / 1e3).toFixed(1)),
          unit: 'kN',
          onChange: (v) => { cs.V = v * 1e3; clearPreset(); updateCombined(); },
        }).element,
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.65rem' } }, 'מידות הגל וחוזק כניעה'),
        createSliderField({
          id: 'comb-D',
          label: 'קוטר חיצוני D',
          min: 20,
          max: 140,
          step: 2,
          value: Number((cs.D * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { cs.D = v / 1e3; clearPreset(); updateCombined(); },
        }).element,
        createSliderField({
          id: 'comb-d',
          label: 'קוטר פנימי d (0 לגל מלא)',
          min: 0,
          max: 120,
          step: 2,
          value: Number((cs.d * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { cs.d = v / 1e3; clearPreset(); updateCombined(); },
        }).element,
        createSliderField({
          id: 'comb-Sy',
          label: 'גבול כניעה S_y',
          min: 100,
          max: 900,
          step: 5,
          value: Number((cs.Sy / 1e6).toFixed(0)),
          unit: 'MPa',
          onChange: (v) => { cs.Sy = v * 1e6; clearPreset(); updateCombined(); },
        }).element,
      ])
    );

    visualCol.appendChild(errorBox);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(
      h('div', { className: 'ml-card', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.45rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'סכמת העמסה ונקודות קריטיות בחתך'),
          sendToMohrBtn,
        ]),
        schematicWrap,
      ])
    );
    visualCol.appendChild(
      h('div', { className: 'ml-card', style: { padding: '0.85rem 1rem' } }, [
        h('h3', { style: { marginBottom: '0.5rem', fontSize: 'var(--text-base)' } }, bidiNodes('השוואת 4 הנקודות הקריטיות על ההיקף')),
        pointsTableWrap,
      ])
    );
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasProfile]));

    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateCombined() {
      clear(errorBox);
      let res;
      try {
        res = solveCombinedLoading(cs);
      } catch {
        errorBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert', style: { marginTop: 0 } }, bidiNodes('נתוני חתך לא תקינים — יש לוודא d < D וערכים חיוביים.')));
        return;
      }

      const cp = res.criticalPoint;
      const theme = getPlotTheme();

      const kpiCards = [
        kpiCard('נקודה קריטית (A–D)', cp.shortName, ''),
        kpiCard('מאמץ ראשי σ₁ (קריטי)', fmt(cp.sigma1 / 1e6), 'MPa'),
        kpiCard('מאמץ ראשי σ₂ (קריטי)', fmt(cp.sigma2 / 1e6), 'MPa'),
        kpiCard('פון-מיזס מרבי σ_vM (A–D)', fmt(cp.sigmaVM / 1e6), 'MPa'),
        kpiCard('מקדם ביטחון SF_vM', fmtSF(cp.sfVM), '', { status: cp.yieldsVM ? 'כניעה!' : 'בטוח', tone: cp.yieldsVM ? 'danger' : 'success' }),
        kpiCard('מקדם ביטחון SF_Tr', fmtSF(cp.sfTresca), '', { status: cp.yieldsTresca ? 'כניעה!' : 'בטוח', tone: cp.yieldsTresca ? 'danger' : 'success' }),
      ];
      if (res.rimMax && res.rimMax.exceedsFourPoints) {
        kpiCards.push(
          kpiCard(`שיא היקפי α*=${fmt(res.rimMax.alphaDeg, 3)}°`, `${fmt(res.rimMax.sigmaVM / 1e6)} MPa`, '', { status: `SF=${fmtSF(res.rimMax.sfVM)}` })
        );
      }
      kpiStrip.replaceChildren(...kpiCards);

      clear(schematicWrap);
      schematicWrap.appendChild(renderCombinedSchematicSvg(res));

      // Points comparison table
      clear(pointsTableWrap);
      pointsTableWrap.appendChild(
        h('table', { className: 'ml-table', 'aria-label': 'השוואת מאמצים ב-4 הנקודות הקריטיות על היקף הגל' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'נקודה'),
              h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, 'σ_x [MPa]'),
              h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, 'τ [MPa]'),
              h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, 'σ₁ / σ₂ [MPa]'),
              h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, 'σ_vM [MPa]'),
              h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, 'σ_Tr [MPa]'),
              h('th', { scope: 'col', className: 'ltr', dir: 'ltr' }, 'SF_vM'),
            ]),
          ]),
          h(
            'tbody',
            {},
            res.points.map((pt) => {
              const isCrit = pt.id === cp.id;
              return h(
                'tr',
                { className: isCrit ? 'ml-stress-row-crit' : '' },
                [
                  h(
                    'td',
                    {},
                    isCrit
                      ? [...bidiNodes(pt.shortName), ' ', h('span', { 'aria-hidden': 'true' }, '★'), h('span', { className: 'sr-only' }, ' (נקודה קריטית)')]
                      : bidiNodes(pt.shortName)
                  ),
                  h('td', { className: 'ltr num', dir: 'ltr' }, fmt(pt.sx / 1e6)),
                  h('td', { className: 'ltr num', dir: 'ltr' }, fmt(pt.txy / 1e6)),
                  h('td', { className: 'ltr num', dir: 'ltr' }, `${fmt(pt.sigma1 / 1e6, 3)} / ${fmt(pt.sigma2 / 1e6, 3)}`),
                  h('td', { className: 'ltr num', dir: 'ltr', style: { fontWeight: isCrit ? 700 : 400 } }, fmt(pt.sigmaVM / 1e6)),
                  h('td', { className: 'ltr num', dir: 'ltr' }, fmt(pt.sigmaTresca / 1e6)),
                  h(
                    'td',
                    { className: 'ltr num', dir: 'ltr', style: { fontWeight: 700, color: pt.yieldsVM ? 'var(--danger)' : 'var(--success)' } },
                    [
                      fmtSF(pt.sfVM),
                      ' ',
                      h('span', { 'aria-hidden': 'true' }, pt.yieldsVM ? '✗' : '✓'),
                      h('span', { className: 'sr-only' }, pt.yieldsVM ? ' (כניעה)' : ' (בטוח)'),
                    ]
                  ),
                ]
              );
            })
          ),
        ])
      );

      // Circumferential stress distribution plot
      plotProfile.setConfig({
        title: 'פילוג מאמצים היקפי לפי α',
        xLabel: 'זווית היקפית α [°]',
        yLabel: 'מאמץ [MPa]',
        height: 265,
        xMin: 0,
        xMax: 360,
        includeZeroY: true,
        vLines: [
          { x: 0, color: theme.zeroLine, dash: [3, 4], label: 'C (0°)' },
          { x: 90, color: theme.zeroLine, dash: [3, 4], label: 'A (90°)' },
          { x: 180, color: theme.zeroLine, dash: [3, 4], label: 'D (180°)' },
          { x: 270, color: theme.zeroLine, dash: [3, 4], label: 'B (270°)' },
        ],
        hLines: [
          { y: cs.Sy / 1e6, color: theme.series[5], dash: [5, 4], label: 'S_y' },
        ],
        series: [
          {
            label: 'σ_vM(α)',
            x: res.profile.alphaDeg,
            y: res.profile.vm.map((v) => v / 1e6),
            type: 'line',
            color: theme.series[5],
            lineWidth: 2.5,
          },
          {
            label: 'σ_x(α) [צירי+כפיפה]',
            x: res.profile.alphaDeg,
            y: res.profile.sigma.map((v) => v / 1e6),
            type: 'line',
            color: theme.series[0],
            lineWidth: 2,
          },
          {
            label: 'τ(α) [פיתול+גזירה]',
            x: res.profile.alphaDeg,
            y: res.profile.tau.map((v) => v / 1e6),
            type: 'line',
            color: theme.series[1],
            dash: [5, 3],
            lineWidth: 2,
          },
        ],
      });
    }

    updateCombined();
  }

  // =====================================================================
  // SUB-LAB D: COLUMN BUCKLING (EULER + JOHNSON + SECANT)
  // =====================================================================
  function renderBucklingSubLab(host, { focusPresetId = null, focusSectionSel = false } = {}) {
    destroyPlots();
    clear(host);
    const bs = state.buckling;

    host.appendChild(h('h2', { className: 'sr-only' }, 'קריסת עמודים — אוילר, ג׳ונסון וסקנט'));

    // Presets
    const presetGrid = h('div', { className: 'ml-stress-presets', role: 'group', 'aria-label': 'תבניות קריסת עמודים מוכנות' });
    const presetBtns = [];
    const clearPreset = () => {
      bs.presetId = null;
      for (const p of presetBtns) {
        p.btn.classList.remove('is-active');
        p.btn.setAttribute('aria-pressed', 'false');
      }
    };
    for (const pr of BUCKLING_PRESETS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-stress-preset-btn${bs.presetId === pr.id ? ' is-active' : ''}`,
          'aria-pressed': bs.presetId === pr.id ? 'true' : 'false',
          onClick: () => {
            bs.presetId = pr.id;
            bs.L = pr.L;
            bs.E = pr.E;
            bs.Sy = pr.Sy;
            bs.endCondition = pr.endCondition;
            bs.section = cloneSection(pr.section);
            bs.appliedLoad = pr.appliedLoad;
            bs.eccentricity = pr.eccentricity;
            renderBucklingSubLab(host, { focusPresetId: pr.id });
          },
        },
        bidiNodes(pr.name)
      );
      presetBtns.push({ id: pr.id, btn });
      presetGrid.appendChild(btn);
    }
    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'תבניות קריסת עמודים מוכנות'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'P_cr = π²EI_min / (KL)²'),
        ]),
        presetGrid,
      ])
    );
    if (focusPresetId) {
      const targetPreset = presetBtns.find((p) => p.id === focusPresetId);
      if (targetPreset) queueMicrotask(() => targetPreset.btn.focus());
    }

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    const errorBox = h('div', { 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const statusBanner = h('div', { 'aria-live': 'polite' });
    const modeSvgWrap = h('div', { className: 'ml-plot-card' });
    const canvasCurve = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 320, 'aria-label': 'עקומת מאמץ קריטי אוילר וג׳ונסון כתלות ביחס התמירות λ' });
    const plotCurve = new CanvasPlot2D(canvasCurve, {});
    activePlots = [plotCurve];

    // End condition selector
    const ecSel = h(
      'select',
      {
        id: 'buck-end-cond',
        className: 'ml-input',
        'aria-label': 'תנאי שפה בקצות העמוד',
        onChange: () => {
          bs.endCondition = ecSel.value;
          clearPreset();
          updateBuckling();
        },
      },
      BUCKLING_END_CONDITIONS.map((ec) =>
        h('option', { value: ec.id, selected: bs.endCondition === ec.id }, isolateBidiString(`${ec.name} — ${lri('K = ' + ec.K)}`))
      )
    );

    // Section type selector
    const secSel = h(
      'select',
      {
        className: 'ml-input',
        'aria-label': 'סוג חתך העמוד',
        onChange: () => {
          const t = secSel.value;
          if (t === 'circle') bs.section = { type: 'circle', d: 0.05 };
          else if (t === 'hollow-circle') bs.section = { type: 'hollow-circle', D: 0.07, d: 0.056 };
          else if (t === 'rect') bs.section = { type: 'rect', b: 0.04, h: 0.07 };
          else bs.section = { type: 'i-beam', B: 0.1, H: 0.2, tw: 0.008, tf: 0.012 };
          bs.presetId = null;
          renderBucklingSubLab(host, { focusSectionSel: true });
        },
      },
      [
        h('option', { value: 'circle', selected: bs.section.type === 'circle' }, isolateBidiString('עיגול מלא (d)')),
        h('option', { value: 'hollow-circle', selected: bs.section.type === 'hollow-circle' }, isolateBidiString('צינור חלול (D, d)')),
        h('option', { value: 'rect', selected: bs.section.type === 'rect' }, isolateBidiString('מלבן (b × h — ציר חלש!)')),
        h('option', { value: 'i-beam', selected: bs.section.type === 'i-beam' }, isolateBidiString('פרופיל I (B, H, tw, tf)')),
      ]
    );
    if (focusSectionSel) queueMicrotask(() => secSel.focus());

    const secSliders = h('div', { style: { marginTop: '0.65rem' } });
    if (bs.section.type === 'circle') {
      secSliders.appendChild(
        createSliderField({
          id: 'buck-d',
          label: 'קוטר d',
          min: 15,
          max: 160,
          step: 2,
          value: Number((bs.section.d * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { bs.section.d = v / 1e3; clearPreset(); updateBuckling(); },
        }).element
      );
    } else if (bs.section.type === 'hollow-circle') {
      secSliders.appendChild(
        createSliderField({
          id: 'buck-D',
          label: 'קוטר חיצוני D',
          min: 20,
          max: 200,
          step: 2,
          value: Number((bs.section.D * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { bs.section.D = v / 1e3; clearPreset(); updateBuckling(); },
        }).element
      );
      secSliders.appendChild(
        createSliderField({
          id: 'buck-d',
          label: 'קוטר פנימי d',
          min: 4,
          max: 180,
          step: 2,
          value: Number((bs.section.d * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { bs.section.d = v / 1e3; clearPreset(); updateBuckling(); },
        }).element
      );
    } else if (bs.section.type === 'rect') {
      secSliders.appendChild(
        createSliderField({
          id: 'buck-b',
          label: 'רוחב b',
          min: 15,
          max: 160,
          step: 2,
          value: Number((bs.section.b * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { bs.section.b = v / 1e3; clearPreset(); updateBuckling(); },
        }).element
      );
      secSliders.appendChild(
        createSliderField({
          id: 'buck-h',
          label: 'גובה h',
          min: 15,
          max: 200,
          step: 2,
          value: Number((bs.section.h * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { bs.section.h = v / 1e3; clearPreset(); updateBuckling(); },
        }).element
      );
    } else {
      const specs = [
        { k: 'B', lbl: 'רוחב אגף B', min: 40, max: 240 },
        { k: 'H', lbl: 'גובה כולל H', min: 60, max: 350 },
        { k: 'tw', lbl: 'עובי דופן tw', min: 3, max: 25 },
        { k: 'tf', lbl: 'עובי אגף tf', min: 4, max: 30 },
      ];
      for (const sp of specs) {
        secSliders.appendChild(
          createSliderField({
            id: `buck-${sp.k}`,
            label: sp.lbl,
            min: sp.min,
            max: sp.max,
            step: 1,
            value: Number((bs.section[sp.k] * 1e3).toFixed(1)),
            unit: 'mm',
            onChange: (v) => { bs.section[sp.k] = v / 1e3; clearPreset(); updateBuckling(); },
          }).element
        );
      }
    }

    const eSlider = createSliderField({
      id: 'buck-E',
      label: 'מודול אלסטיות E',
      min: 10,
      max: 250,
      step: 5,
      value: Number((bs.E / 1e9).toFixed(0)),
      unit: 'GPa',
      onChange: (v) => { bs.E = v * 1e9; clearPreset(); updateBuckling(); },
    });
    const sySlider = createSliderField({
      id: 'buck-Sy',
      label: 'גבול כניעה S_y',
      min: 80,
      max: 900,
      step: 5,
      value: Number((bs.Sy / 1e6).toFixed(0)),
      unit: 'MPa',
      onChange: (v) => { bs.Sy = v * 1e6; clearPreset(); updateBuckling(); },
    });
    const buckMatEntries = [];
    const matBtns = h(
      'div',
      { role: 'group', 'aria-label': 'בחירת חומר', style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' } },
      STRESS_MATERIALS.map((m) => {
        const isMatch = Math.abs(bs.E - m.E) <= 1e-6 * m.E && Math.abs(bs.Sy - m.Sy) <= 1e-6 * m.Sy;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs ml-stress-mat-btn${isMatch ? ' is-active' : ''}`,
            'aria-pressed': isMatch ? 'true' : 'false',
            onClick: () => {
              bs.E = m.E;
              bs.Sy = m.Sy;
              eSlider.setValue(m.E / 1e9);
              sySlider.setValue(m.Sy / 1e6);
              clearPreset();
              updateBuckling();
            },
          },
          bidiNodes(`${m.shortName} (E=${m.E / 1e9} GPa)`)
        );
        buckMatEntries.push({ m, btn });
        return btn;
      })
    );

    function syncBuckMatBtns() {
      for (const { m, btn } of buckMatEntries) {
        const isMatch = Math.abs(bs.E - m.E) <= 1e-6 * m.E && Math.abs(bs.Sy - m.Sy) <= 1e-6 * m.Sy;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'תנאי שפה, אורך ועומס לחיצה'),
        h('div', { className: 'ml-field' }, [
          h('label', { htmlFor: 'buck-end-cond', style: { fontSize: 'var(--text-sm)', fontWeight: 600 } }, bidiNodes('תנאי שפה (מקדם K)')),
          ecSel,
        ]),
        createSliderField({
          id: 'buck-L',
          label: 'אורך העמוד L',
          min: 0.4,
          max: 8,
          step: 0.1,
          value: bs.L,
          unit: 'm',
          onChange: (v) => { bs.L = Math.max(0.2, v); clearPreset(); updateBuckling(); },
        }).element,
        createSliderField({
          id: 'buck-P',
          label: 'עומס לחיצה מופעל P',
          min: 0,
          max: 800,
          step: 5,
          value: Number((bs.appliedLoad / 1e3).toFixed(1)),
          unit: 'kN',
          onChange: (v) => { bs.appliedLoad = v * 1e3; clearPreset(); updateBuckling(); },
        }).element,
        createSliderField({
          id: 'buck-ecc',
          label: 'אקסצנטריות העמסה e (סקנט; 0 לעומס מרכזי)',
          min: 0,
          max: 25,
          step: 0.5,
          value: Number((bs.eccentricity * 1e3).toFixed(1)),
          unit: 'mm',
          onChange: (v) => { bs.eccentricity = v / 1e3; clearPreset(); updateBuckling(); },
        }).element,
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'חתך העמוד וחומר'),
        secSel,
        secSliders,
        h('div', { style: { marginTop: '0.6rem' } }, [matBtns, eSlider.element, sySlider.element]),
      ])
    );

    visualCol.appendChild(errorBox);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(statusBanner);
    visualCol.appendChild(
      h('div', { className: 'ml-stress-buckling-vis' }, [
        modeSvgWrap,
        h('div', { className: 'ml-plot-card' }, [canvasCurve]),
      ])
    );

    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateBuckling() {
      syncBuckMatBtns();
      clear(errorBox);
      let res;
      try {
        res = solveColumnBuckling(bs);
      } catch {
        errorBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert', style: { marginTop: 0 } }, 'מידות עמוד לא תקינות — יש לוודא ערכים חיוביים ותואמים גיאומטרית.'));
        return;
      }

      const theme = getPlotTheme();
      const cards = [
        kpiCard('אורך אפקטיבי L_e = KL', fmt(res.Le, 3), 'm'),
        kpiCard('I_min / r_min (ציר חלש)', `${fmt(res.props.Imin * 1e8, 3)} cm⁴`, `/ ${fmt(res.props.rMin * 1e3, 3)} mm`),
        kpiCard('יחס תמירות λ (מול λ_c)', fmt(res.slenderness, 3), `(λ_c=${fmt(res.lambdaC, 3)})`),
        kpiCard('עומס אוילר P_cr,Euler', fmt(res.PcrEuler / 1e3), 'kN'),
        kpiCard(`עומס תכן (${res.regime === 'euler' ? 'אוילר' : 'ג׳ונסון'})`, fmt(res.PcrDesign / 1e3), 'kN'),
        kpiCard('מאמץ קריטי σ_cr', fmt(res.sigmaCrDesign / 1e6), 'MPa'),
        kpiCard('מקדם ביטחון מרכזי SF', fmtSF(res.sfDesign), '', {
          status: res.isConcentricSafe ? 'יציב' : 'קריסה!',
          tone: res.isConcentricSafe ? 'success' : 'danger',
        }),
      ];
      if (res.secant) {
        cards.push(
          kpiCard(
            'סקנט σ_max (אקסצנטרי)',
            Number.isFinite(res.secant.sigmaMax) ? fmt(res.secant.sigmaMax / 1e6) : '∞',
            'MPa',
            {
              status: `SF=${fmtSF(res.secant.sfYield)}${res.secant.yields ? ' (כניעה!)' : ''}`,
              tone: res.secant.yields ? 'danger' : 'success',
            }
          )
        );
      }
      kpiStrip.replaceChildren(...cards);

      clear(statusBanner);
      const regimeHe =
        res.regime === 'euler'
          ? `תחום עמוד תמיר — אוילר (λ = ${fmt(res.slenderness, 3)} ≥ λ_c = ${fmt(res.lambdaC, 3)})`
          : `תחום עמוד ביניים — פרבולת ג׳ונסון (λ = ${fmt(res.slenderness, 3)} < λ_c = ${fmt(res.lambdaC, 3)})`;
      const bannerCls = res.isSafe ? 'ml-feedback is-correct' : 'ml-feedback is-wrong';
      const concentricOk = res.isConcentricSafe !== false;
      let msg = `${regimeHe} • ${concentricOk ? `יציב מרכזית (SF = ${fmtSF(res.sfDesign)})` : `אזהרת קריסה! העומס המופעל עובר את P_cr = ${fmt(res.PcrDesign / 1e3)} kN`}`;
      if (res.secant && res.secant.yields) {
        msg += ` • כניעה בהעמסה אקסצנטרית לפי נוסחת הסקנט (σ_max = ${Number.isFinite(res.secant.sigmaMax) ? fmt(res.secant.sigmaMax / 1e6) : '∞'} MPa ≥ S_y)!`;
      }
      statusBanner.appendChild(
        h('div', { className: bannerCls, role: res.isSafe ? 'status' : 'alert', style: { marginTop: 0 } }, bidiNodes(msg))
      );

      clear(modeSvgWrap);
      modeSvgWrap.appendChild(renderBucklingSchematicSvg(res));

      // Plot: Buckling stress curve (Euler + Johnson + Operating point)
      const lamMax = Math.max(200, Math.ceil(res.lambdaC * 1.8), Math.ceil(res.slenderness * 1.25));
      const curve = bucklingCurveSamples({ E: bs.E, Sy: bs.Sy, lambdaMax: lamMax, nPoints: 180 });
      const opSigmaMPa = res.sigmaApplied / 1e6;
      const syMPa = bs.Sy / 1e6;

      plotCurve.setConfig({
        title: 'דיאגרמת קריסה: מאמץ קריטי σ_cr כתלות ביחס התמירות λ = KL/r',
        xLabel: 'יחס תמירות λ = L_e / r_min',
        yLabel: 'מאמץ σ [MPa]',
        height: 320,
        xMin: 0,
        xMax: lamMax,
        yMin: 0,
        yMax: Math.max(syMPa * 1.22, opSigmaMPa * 1.15),
        vLines: [
          { x: res.lambdaC, color: theme.zeroLine, dash: [4, 4], label: `λ_c=${fmt(res.lambdaC, 3)}` },
        ],
        hLines: [
          { y: syMPa, color: theme.series[5], dash: [5, 4], label: `S_y=${fmt(syMPa, 3)}` },
        ],
        series: [
          {
            label: 'פרבולת ג׳ונסון (ביניים)',
            x: curve.lambdas,
            y: curve.johnsonStress.map((v) => v / 1e6),
            type: 'line',
            color: theme.series[3],
            lineWidth: 2.5,
          },
          {
            label: 'היפרבולת אוילר (תמיר)',
            x: curve.lambdas,
            y: curve.eulerStress.map((v) => v / 1e6),
            type: 'line',
            color: theme.series[0],
            lineWidth: 2.4,
          },
          {
            label: 'נקודת עבודה (λ, P/A)',
            x: [res.slenderness],
            y: [opSigmaMPa],
            type: 'scatter',
            color: res.isSafe ? theme.series[2] : theme.series[5],
            marker: 'circle',
            markerSize: 6.5,
          },
        ],
        annotations: [
          {
            x: res.slenderness,
            y: opSigmaMPa,
            text: `(${fmt(res.slenderness, 3)}, ${fmt(opSigmaMPa, 3)} MPa)`,
            color: res.isSafe ? theme.series[2] : theme.series[5],
            align: res.slenderness > lamMax * 0.65 ? 'right' : 'left',
            dx: res.slenderness > lamMax * 0.65 ? -8 : 8,
            dy: -8,
          },
        ],
      });
    }

    updateBuckling();
  }

  // =====================================================================
  // SOLVER TAB SHELL (SUB-LAB SWITCHER)
  // =====================================================================
  let subLabHost = null;
  let subLabButtons = [];

  function selectSubLab(id) {
    activeSubLab = id;
    for (const item of subLabButtons) {
      const isAct = item.id === id;
      item.btn.classList.toggle('is-active', isAct);
      item.btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    }
    if (!subLabHost) return;
    if (id === 'mohr') renderMohrSubLab(subLabHost);
    else if (id === 'torsion') renderTorsionSubLab(subLabHost);
    else if (id === 'combined') renderCombinedSubLab(subLabHost);
    else renderBucklingSubLab(subLabHost);
  }

  function renderSolverTab() {
    destroyPlots();
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    subLabButtons = [];
    const navBar = h('div', { className: 'ml-stress-subnav ml-no-print', role: 'group', 'aria-label': 'תת-מעבדות במודול מאמצים' });
    for (const sl of subLabs) {
      const isAct = sl.id === activeSubLab;
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-stress-subnav-btn${isAct ? ' is-active' : ''}`,
          'aria-pressed': isAct ? 'true' : 'false',
          onClick: () => selectSubLab(sl.id),
        },
        sl.label
      );
      subLabButtons.push({ id: sl.id, btn });
      navBar.appendChild(btn);
    }

    subLabHost = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    wrap.appendChild(navBar);
    wrap.appendChild(subLabHost);

    selectSubLab(activeSubLab);
    return wrap;
  }

  // =====================================================================
  // STEP-BY-STEP HEBREW DERIVATION TAB
  // =====================================================================
  function renderStepsTab() {
    destroyPlots();
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const stepsContent = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    const subBtns = [];
    const switcher = h('div', { className: 'ml-stress-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת תת-מעבדה לפתרון צעד-אחר-צעד' });
    for (const sl of subLabs) {
      const isAct = sl.id === activeSubLab;
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-stress-subnav-btn${isAct ? ' is-active' : ''}`,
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
        if (activeSubLab === 'mohr') {
          const res = planeStressAnalysis(state.mohr);
          steps = buildMohrSteps(res);
          heading = 'פתרון צעד-אחר-צעד: מעגל מור, טרנספורמציה וקריטריוני כניעה';
          previewSvg = renderStressElementSvg(res);
        } else if (activeSubLab === 'torsion') {
          const res = solveTorsion(state.torsion);
          steps = buildTorsionSteps(res);
          heading = 'פתרון צעד-אחר-צעד: פיתול מוט';
          previewSvg = renderTorsionSchematicSvg(res);
        } else if (activeSubLab === 'combined') {
          const res = solveCombinedLoading(state.combined);
          steps = buildCombinedSteps(res);
          heading = 'פתרון צעד-אחר-צעד: העמסה משולבת על גל';
          previewSvg = renderCombinedSchematicSvg(res);
        } else {
          const res = solveColumnBuckling(state.buckling);
          steps = buildBucklingSteps(res);
          heading = 'פתרון צעד-אחר-צעד: קריסת עמודים (אוילר / ג׳ונסון)';
          previewSvg = renderBucklingSchematicSvg(res, { width: 320, height: 270 });
        }

        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
              h('div', {}, [
                h('h2', { style: { marginBottom: '0.15rem' } }, bidiNodes(heading)),
                h('p', { style: { marginBottom: 0, fontSize: 'var(--text-sm)' } }, 'החישובים משקפים את הפרמטרים הנוכחיים שהגדרת במעבדה האינטראקטיבית.'),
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
            previewSvg ? h('div', { className: 'ml-plot-card', style: { maxWidth: activeSubLab === 'buckling' ? '340px' : '100%' } }, [previewSvg]) : null,
          ])
        );
        stepsContent.appendChild(createStepsView(steps));
      } catch {
        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('h2', { className: 'sr-only' }, 'פתרון צעד-אחר-צעד — שגיאה בנתונים'),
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

  // =====================================================================
  // TAB ROUTER
  // =====================================================================
  function renderTab(tabId) {
    activeTab = tabId;
    body.setAttribute('aria-labelledby', `stress-tab-${tabId}`);
    destroyPlots();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderStressTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'stress',
          generateProblems: generateStressProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'stress-tab',
    panelId: 'stress-tabpanel',
    ariaLabel: 'לשוניות מודול מאמצים, פיתול וקריסה',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyPlots();
  };
}
