/**
 * Module 4 (Linear Systems & Control — מערכות לינאריות ובקרה)
 * Complete interactive engineering study module:
 * - Tab 1: Theory & Derivations (Transfer functions, step response, Bode, Nyquist, Routh, Root Locus, PID)
 * - Tab 2: Interactive Lab with 5 cohesive sub-labs:
 *          (a) Transfer Functions & Step/Impulse Response + s-Plane Pole-Zero Map
 *          (b) Bode Diagrams (exact + asymptotes, GM/PM) & Nyquist Plot (Z = N + P, modulus margin)
 *          (c) Evans Root Locus (asymptotes, breakaway, jω-crossings, interactive K + live step response)
 *          (d) Routh-Hurwitz Stability Table (normal, Case 1 ε, Case 2 A(s)) + parametric K range + s-plane
 *          (e) PID Playground (Kp/Ki/Kd sliders, P/PI/PID overlay, disturbance rejection, control u(t), Z-N)
 * - Tab 3: Live Hebrew step-by-step derivation synced to the active sub-lab
 * - Tab 4: 10 deterministic seeded practice problems with checked answers & full Hebrew solutions
 */

import { formatNum, clamp } from '../../core/math.js';
import { polyAdd, polyScale, polyFormat } from '../../core/poly.js';
import {
  TF_PRESETS,
  ROOT_LOCUS_PRESETS,
  ROUTH_PRESETS,
  PID_PLANT_PRESETS,
  createTF,
  parseCoeffList,
  tfScale,
  tfFeedback,
  tfFormat,
  analyzeTF,
  simulateStepResponse,
  simulateImpulseResponse,
  computeBode,
  computeNyquist,
  routhHurwitz,
  routhGainRange,
  computeRootLocus,
  rootLocusAtGain,
  solvePidClosedLoop,
  zieglerNicholsTune,
  buildTransferStepSteps,
  buildBodeNyquistSteps,
  buildRootLocusSteps,
  buildRouthSteps,
  buildPidSteps,
} from '../../core/control.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, kpiCard, bidiNodes, mathInline, isolateBidiString, lri } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { renderControlTheory } from './theory.js';
import {
  renderBlockDiagramSvg,
  renderPidLoopSvg,
  renderPoleZeroSummarySvg,
} from './schematic.js';
import { generateControlProblems } from './practice.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function arrToCsv(arr) {
  return arr.map((v) => formatNum(v, { sigFigs: 6 })).join(', ');
}

function statusClass(status) {
  if (status === 'stable') return 'is-stable';
  if (status === 'marginal') return 'is-marginal';
  return 'is-unstable';
}

/**
 * Draw shaded RHP instability zone and optional constant-zeta rays on an s-plane canvas.
 */
function drawSPlaneBackdrop(ctx, { sx, sy, rect, theme, bounds }, { showZetaRays = false } = {}) {
  const xZero = sx(0);
  if (xZero < rect.right) {
    ctx.save();
    ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
    const xStart = Math.max(rect.left, xZero);
    ctx.fillRect(xStart, rect.top, rect.right - xStart, rect.height);
    if (rect.right - xStart > 54) {
      ctx.fillStyle = theme.series[5];
      ctx.font = `600 10.5px ${theme.fontSans}`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(isolateBidiString('לא יציב (RHP)'), rect.right - 6, rect.top + 6);
    }
    ctx.restore();
  }

  if (showZetaRays && xZero > rect.left) {
    const oy = sy(0);
    const maxR = Math.hypot(Math.max(Math.abs(bounds.xMin), Math.abs(bounds.xMax)), Math.max(Math.abs(bounds.yMin), Math.abs(bounds.yMax))) * 1.4;
    ctx.save();
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.direction = 'ltr';
    ctx.font = `10px ${theme.fontMono}`;
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const zeta of [0.2, 0.5, 0.707]) {
      const ang = Math.acos(zeta);
      const dx = -maxR * Math.cos(ang);
      const dy = maxR * Math.sin(ang);
      ctx.beginPath();
      ctx.moveTo(xZero, oy);
      ctx.lineTo(sx(dx), sy(dy));
      ctx.moveTo(xZero, oy);
      ctx.lineTo(sx(dx), sy(-dy));
      ctx.stroke();

      const lx = sx(-0.62 * Math.abs(bounds.xMin || 2) * Math.cos(ang));
      const ly = sy(0.62 * Math.abs(bounds.xMin || 2) * Math.sin(ang));
      if (lx > rect.left + 12 && ly > rect.top + 14 && ly < rect.bottom - 10) {
        ctx.fillText(`ζ=${zeta}`, lx, ly - 3);
      }
    }
    ctx.restore();
  }
}

/**
 * Draw direction arrowheads along a parametric canvas curve (used on Nyquist plot).
 */
function drawCurveArrows(ctx, xs, ys, sx, sy, color) {
  const valid = [];
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) valid.push(i);
  }
  if (valid.length < 10) return;

  ctx.save();
  ctx.fillStyle = color;
  for (const frac of [0.28, 0.56, 0.8]) {
    const idx = valid[Math.min(valid.length - 2, Math.floor(valid.length * frac))];
    const next = idx + 1;
    if (!Number.isFinite(xs[next]) || !Number.isFinite(ys[next])) continue;
    const x0 = sx(xs[idx]);
    const y0 = sy(ys[idx]);
    const x1 = sx(xs[next]);
    const y1 = sy(ys[next]);
    if (Math.hypot(x1 - x0, y1 - y0) < 0.5) continue;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const head = 7.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(ang - Math.PI / 6), y1 - head * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x1 - head * Math.cos(ang + Math.PI / 6), y1 - head * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function mountControl(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';

  const subLabs = [
    { id: 'tf-step', label: 'תמסורת ותגובת מדרגה' },
    { id: 'bode-nyquist', label: 'בודה ונייקוויסט' },
    { id: 'root-locus', label: 'מקום גיאומטרי (RL)' },
    { id: 'routh', label: 'ראות׳–הורוויץ' },
    { id: 'pid', label: 'מעבדת PID' },
  ];
  let activeSubLab = 'tf-step';

  const state = {
    tfStep: {
      presetId: TF_PRESETS[0].id,
      inputMode: 'canonical2', // 'canonical2' | 'poly'
      wn: 4.0,
      zeta: 0.25,
      K: 1.0,
      numText: arrToCsv(TF_PRESETS[0].num),
      denText: arrToCsv(TF_PRESETS[0].den),
      closedLoop: false,
      showImpulse: false,
      showZetaRays: true,
    },
    bodeNyquist: {
      presetId: TF_PRESETS[2].id,
      numText: arrToCsv(TF_PRESETS[2].num),
      denText: arrToCsv(TF_PRESETS[2].den),
      gainMult: 1.0,
      showAsymptotes: true,
      nyquistZoom: 'focus', // 'focus' | 'full'
    },
    rootLocus: {
      presetId: ROOT_LOCUS_PRESETS[0].id,
      numText: arrToCsv(ROOT_LOCUS_PRESETS[0].num),
      denText: arrToCsv(ROOT_LOCUS_PRESETS[0].den),
      gainK: ROOT_LOCUS_PRESETS[0].defaultK,
      kMax: ROOT_LOCUS_PRESETS[0].kMax,
      showZetaRays: true,
      showAsymptotes: true,
    },
    routh: {
      presetId: ROUTH_PRESETS[0].id,
      denText: arrToCsv(ROUTH_PRESETS[0].den),
      numText: arrToCsv(ROUTH_PRESETS[0].num),
      parametric: true,
      gainK: ROUTH_PRESETS[0].K,
      kMax: ROUTH_PRESETS[0].kMax,
    },
    pid: {
      presetId: PID_PLANT_PRESETS[1].id,
      numText: arrToCsv(PID_PLANT_PRESETS[1].num),
      denText: arrToCsv(PID_PLANT_PRESETS[1].den),
      Kp: PID_PLANT_PRESETS[1].defaultPid.Kp,
      Ki: PID_PLANT_PRESETS[1].defaultPid.Ki,
      Kd: PID_PLANT_PRESETS[1].defaultPid.Kd,
      filterN: 20,
      tEnd: PID_PLANT_PRESETS[1].tEnd,
      disturbanceStep: 0,
      compareP_PI: true,
      showControlU: true,
    },
  };

  let activePlots = [];

  function destroyResources() {
    for (const plot of activePlots) {
      try {
        plot.destroy();
      } catch {
        // ignore cleanup error
      }
    }
    activePlots = [];
  }

  function getActiveTfStepTF() {
    const s = state.tfStep;
    const base = s.inputMode === 'canonical2'
      ? createTF([s.K * s.wn * s.wn], [1, 2 * s.zeta * s.wn, s.wn * s.wn])
      : createTF(parseCoeffList(s.numText), parseCoeffList(s.denText));
    return s.closedLoop ? tfFeedback(base, { num: [1], den: [1] }, -1) : base;
  }

  function getActiveBodeTF() {
    const s = state.bodeNyquist;
    const base = createTF(parseCoeffList(s.numText), parseCoeffList(s.denText));
    return tfScale(base, s.gainMult);
  }

  function getActiveRootLocusTF() {
    const s = state.rootLocus;
    return createTF(parseCoeffList(s.numText), parseCoeffList(s.denText));
  }

  function getActiveRouthData() {
    const s = state.routh;
    const den = parseCoeffList(s.denText);
    const num = parseCoeffList(s.numText);
    const hasParam = s.parametric && num.some((c) => Math.abs(c) > 1e-14);
    const charPoly = hasParam ? polyAdd(den, polyScale(num, s.gainK)) : den;
    const routhRes = routhHurwitz(charPoly);
    const gainRangeRes = hasParam ? routhGainRange(num, den) : null;
    return { den, num, hasParam, charPoly, routhRes, gainRangeRes };
  }

  function getActivePidPlant() {
    const s = state.pid;
    return createTF(parseCoeffList(s.numText), parseCoeffList(s.denText));
  }

  // Module header
  const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes('מודול 04')),
        h('h1', { style: { marginBottom: '0.2rem' } }, 'מערכות לינאריות ובקרה'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, bidiNodes('מודול מלא • תחום זמן, תדר ובקרת PID')),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('ניתוח מלא של פונקציות תמסורת, תגובת מדרגה והלם, עקומי בודה ונייקוויסט (GM, PM, Z=N+P), מקום גיאומטרי של השורשים, טבלת ראות׳–הורוויץ ומעבדת בקרת PID אינטראקטיבית.')
    ),
  ]);

  const body = h('div', { id: 'ctrl-tabpanel', role: 'tabpanel', 'aria-labelledby': `ctrl-tab-${activeTab}` });

  // =========================================================================
  // SUB-LAB 1: TRANSFER FUNCTIONS & STEP / IMPULSE RESPONSE
  // =========================================================================
  function renderTfStepSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.tfStep;

    host.appendChild(h('h2', { className: 'sr-only' }, 'תמסורת ותגובת מדרגה'));

    const presetGrid = h('div', { className: 'ml-ctrl-presets', role: 'group', 'aria-label': 'מערכות לדוגמה' });
    for (const pr of TF_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              st.presetId = pr.id;
              st.numText = arrToCsv(pr.num);
              st.denText = arrToCsv(pr.den);
              st.closedLoop = Boolean(pr.openLoop);
              if (pr.id === 'msd-underdamped') {
                st.inputMode = 'canonical2';
                st.wn = 4;
                st.zeta = 0.25;
                st.K = 1;
              } else {
                st.inputMode = 'poly';
              }
              renderTfStepSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'מערכות לדוגמה'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'G(s) = N(s) / D(s)'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert' });
    const statusBanner = h('div', { className: 'ml-ctrl-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const diagramCard = h('div', { className: 'ml-plot-card' });

    const canvasStep = h('canvas', { className: 'ml-plot-canvas', height: 310, role: 'img', 'aria-label': 'גרף תגובת מדרגה y(t)' });
    const canvasPZ = h('canvas', { className: 'ml-plot-canvas', height: 280, role: 'img', 'aria-label': 'מפת קטבים ואפסים במישור s' });
    const plotStep = new CanvasPlot2D(canvasStep, {});
    const plotPZ = new CanvasPlot2D(canvasPZ, {});
    activePlots = [plotStep, plotPZ];

    // Mode switcher
    const modeCard = h('div', { className: 'ml-card' }, [
      h('h3', { style: { marginBottom: '0.6rem' } }, 'הגדרת המערכת'),
      h('div', { className: 'ml-ctrl-mode-row', role: 'group', 'aria-label': 'צורת הגדרת המערכת' }, [
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-btn-xs${st.inputMode === 'canonical2' ? ' ml-btn-primary' : ''}`,
            'aria-pressed': st.inputMode === 'canonical2' ? 'true' : 'false',
            onClick: () => {
              st.inputMode = 'canonical2';
              renderTfStepSubLab(host);
            },
          },
          bidiNodes('סדר שני קנוני (ωₙ, ζ, K)')
        ),
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-btn-xs${st.inputMode === 'poly' ? ' ml-btn-primary' : ''}`,
            'aria-pressed': st.inputMode === 'poly' ? 'true' : 'false',
            onClick: () => {
              if (st.inputMode === 'canonical2') {
                st.numText = arrToCsv([st.K * st.wn * st.wn]);
                st.denText = arrToCsv([1, 2 * st.zeta * st.wn, st.wn * st.wn]);
              }
              st.inputMode = 'poly';
              renderTfStepSubLab(host);
            },
          },
          bidiNodes('פולינום כללי N(s)/D(s)')
        ),
      ]),
    ]);

    if (st.inputMode === 'canonical2') {
      const wnSl = createSliderField({
        id: 'tf-wn',
        label: 'תדירות טבעית ωₙ',
        min: 0.5,
        max: 15,
        step: 0.1,
        value: st.wn,
        unit: 'rad/s',
        onChange: (v) => {
          st.wn = Math.max(0.1, v);
          st.presetId = null;
          updateTfStep();
        },
      });
      const zetaSl = createSliderField({
        id: 'tf-zeta',
        label: 'יחס ריסון ζ',
        min: 0,
        max: 2.0,
        step: 0.02,
        value: st.zeta,
        unit: '',
        onChange: (v) => {
          st.zeta = Math.max(0, v);
          st.presetId = null;
          updateTfStep();
        },
      });
      const kSl = createSliderField({
        id: 'tf-k',
        label: 'הגבר סטטי K',
        min: 0.2,
        max: 5,
        step: 0.1,
        value: st.K,
        unit: '',
        onChange: (v) => {
          st.K = v;
          st.presetId = null;
          updateTfStep();
        },
      });
      modeCard.appendChild(wnSl.element);
      modeCard.appendChild(zetaSl.element);
      modeCard.appendChild(kSl.element);
    } else {
      const numInp = h('input', {
        id: 'ctrl-tf-num',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-ctrl-input-mono',
        value: st.numText,
        onChange: () => {
          st.numText = numInp.value;
          st.presetId = null;
          updateTfStep();
        },
        onKeydown: (e) => {
          if (e.key === 'Enter') {
            st.numText = numInp.value;
            st.denText = denInp.value;
            st.presetId = null;
            updateTfStep();
          }
        },
      });
      const denInp = h('input', {
        id: 'ctrl-tf-den',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-ctrl-input-mono',
        value: st.denText,
        onChange: () => {
          st.denText = denInp.value;
          st.presetId = null;
          updateTfStep();
        },
        onKeydown: (e) => {
          if (e.key === 'Enter') {
            st.numText = numInp.value;
            st.denText = denInp.value;
            st.presetId = null;
            updateTfStep();
          }
        },
      });
      const applyBtn = h(
        'button',
        {
          type: 'button',
          className: 'ml-btn ml-btn-primary ml-ctrl-btn-xs',
          onClick: () => {
            st.numText = numInp.value;
            st.denText = denInp.value;
            updateTfStep();
          },
        },
        'חשב ועדכן'
      );
      modeCard.appendChild(
        h('div', { className: 'ml-field' }, [
          h('label', { className: 'ml-field-head', htmlFor: 'ctrl-tf-num' }, bidiNodes('מקדמי מונה N(s) (חזקות יורדות)')),
          numInp,
          h('div', { className: 'ml-ctrl-hint' }, bidiNodes('למשל: 10 או 1, 2 עבור s + 2')),
        ])
      );
      modeCard.appendChild(
        h('div', { className: 'ml-field' }, [
          h('label', { className: 'ml-field-head', htmlFor: 'ctrl-tf-den' }, bidiNodes('מקדמי מכנה D(s) (חזקות יורדות)')),
          denInp,
          h('div', { className: 'ml-ctrl-hint' }, bidiNodes('למשל: 1, 2, 16 עבור s² + 2s + 16')),
        ])
      );
      modeCard.appendChild(applyBtn);
    }

    // Checkboxes: closed-loop, impulse overlay, zeta rays
    const clChk = h('input', {
      id: 'ctrl-tf-cl',
      type: 'checkbox',
      checked: st.closedLoop,
      onChange: () => {
        st.closedLoop = Boolean(clChk.checked);
        updateTfStep();
      },
    });
    const impChk = h('input', {
      id: 'ctrl-tf-imp',
      type: 'checkbox',
      checked: st.showImpulse,
      onChange: () => {
        st.showImpulse = Boolean(impChk.checked);
        updateTfStep();
      },
    });
    const raysChk = h('input', {
      id: 'ctrl-tf-rays',
      type: 'checkbox',
      checked: st.showZetaRays,
      onChange: () => {
        st.showZetaRays = Boolean(raysChk.checked);
        updateTfStep();
      },
    });

    modeCard.appendChild(
      h('div', { className: 'ml-ctrl-check-row' }, [
        h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-tf-cl' }, [clChk, ...bidiNodes('משוב שלילי אחיד T = G/(1+G)')]),
        h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-tf-imp' }, [impChk, ...bidiNodes('הצג תגובת הלם h(t)')]),
        h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-tf-rays' }, [raysChk, ...bidiNodes('קווי ζ קבוע במישור s')]),
      ])
    );
    controlsCol.appendChild(modeCard);
    controlsCol.appendChild(errBox);

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(diagramCard);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasStep]));
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasPZ]));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateTfStep() {
      clear(errBox);
      try {
        const base = st.inputMode === 'canonical2'
          ? createTF([st.K * st.wn * st.wn], [1, 2 * st.zeta * st.wn, st.wn * st.wn])
          : createTF(parseCoeffList(st.numText), parseCoeffList(st.denText));
        const tf = st.closedLoop ? tfFeedback(base, { num: [1], den: [1] }, -1) : base;
        const analysis = analyzeTF(tf);
        const step = simulateStepResponse(tf);
        const imp = st.showImpulse && analysis.isStrictlyProper
          ? simulateImpulseResponse(tf, { tEnd: step.tEnd, numPoints: 240 })
          : null;
        const theme = getPlotTheme();

        statusBanner.className = `ml-ctrl-status-banner ${statusClass(analysis.stability.status)}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(`מצב המערכת: ${analysis.stability.statusHe}`)),
          h('span', { className: 'ltr', dir: 'ltr' }, `${st.closedLoop ? 'T(s)' : 'G(s)'} = ${analysis.formatted.text}`)
        );

        kpiStrip.replaceChildren(
          kpiCard('הגבר סטטי (DC)', Number.isFinite(analysis.dcGain) ? fmt(analysis.dcGain) : '∞'),
          kpiCard('חריגת יתר מרבית M_p', step.overshootPercent !== null ? fmt(step.overshootPercent) : '—', step.overshootPercent !== null ? '%' : ''),
          kpiCard('זמן שיא t_p', step.overshootPercent > 0 ? fmt(step.peakTime) : '—', step.overshootPercent > 0 ? 's' : ''),
          kpiCard('זמן עלייה t_r (10–90%)', step.riseTime10_90 !== null ? fmt(step.riseTime10_90) : '—', step.riseTime10_90 !== null ? 's' : ''),
          kpiCard('זמן התייצבות t_s (2%)', step.settlingTime2 !== null ? fmt(step.settlingTime2) : '—', step.settlingTime2 !== null ? 's' : ''),
          kpiCard('שגיאת מצב מתמיד e_ss', step.steadyStateError !== null ? fmt(step.steadyStateError) : '—')
        );

        diagramCard.replaceChildren(renderBlockDiagramSvg({ tf: base, closedLoop: st.closedLoop }));

        // Step (+ optional Impulse) plot
        const hLines = [];
        if (step.yss !== null) {
          hLines.push({ y: step.yss, color: theme.textMuted, dash: [6, 4], label: `y_ss=${fmt(step.yss, 3)}` });
        }
        const series = [
          { label: 'תגובת מדרגה y(t)', x: step.t, y: step.y, color: theme.series[0], lineWidth: 2.5 },
        ];
        if (imp) {
          series.push({ label: 'תגובת הלם h(t)', x: imp.t, y: imp.y, color: theme.series[1], dash: [6, 4], lineWidth: 1.9 });
        }
        if (step.overshootPercent !== null && step.overshootPercent > 0.1) {
          series.push({
            label: `שיא (t_p=${fmt(step.peakTime, 3)}s)`,
            x: [step.peakTime],
            y: [step.yPeak],
            type: 'markers',
            marker: 'circle',
            markerSize: 5.5,
            color: theme.series[1],
          });
        }

        plotStep.setConfig({
          title: st.closedLoop ? 'תגובת מדרגת יחידה בחוג סגור y(t)' : 'תגובת מדרגת יחידה y(t)',
          xLabel: 't [s]',
          yLabel: 'y(t)',
          height: 310,
          includeZeroY: true,
          hLines,
          series,
          customDraw: (ctx, { sx, sy, rect }) => {
            // ±2% settling band shading
            if (step.yss !== null && Math.abs(step.yss) > 1e-6) {
              const yHi = sy(step.yss * 1.02);
              const yLo = sy(step.yss * 0.98);
              ctx.save();
              ctx.fillStyle = 'rgba(15, 118, 110, 0.11)';
              ctx.fillRect(rect.left, Math.min(yHi, yLo), rect.width, Math.abs(yLo - yHi));
              if (step.settlingTime2 !== null) {
                const xs = sx(step.settlingTime2);
                ctx.strokeStyle = theme.series[2];
                ctx.lineWidth = 1.2;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(xs, rect.top);
                ctx.lineTo(xs, rect.bottom);
                ctx.stroke();
              }
              ctx.restore();
            }
          },
        });

        // s-Plane Pole-Zero Map
        const allPts = [...analysis.poles, ...analysis.zeros];
        const maxCoord = Math.max(2, ...allPts.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im)))) * 1.35;
        plotPZ.setConfig({
          title: 'מפת קטבים (×) ואפסים (○) במישור s',
          xLabel: 'Re(s) [s⁻¹]',
          yLabel: 'Im(s) [rad/s]',
          height: 280,
          equalAspect: true,
          xMin: -maxCoord * 1.15,
          xMax: Math.max(maxCoord * 0.45, ...allPts.map((p) => p.re + 0.8)),
          yMin: -maxCoord,
          yMax: maxCoord,
          series: [
            {
              label: 'קטבים (×)',
              x: analysis.poles.map((p) => p.re),
              y: analysis.poles.map((p) => p.im),
              type: 'markers',
              marker: 'cross',
              markerSize: 7,
              color: theme.series[0],
            },
            ...(analysis.zeros.length > 0
              ? [{
                  label: 'אפסים (○)',
                  x: analysis.zeros.map((z) => z.re),
                  y: analysis.zeros.map((z) => z.im),
                  type: 'markers',
                  marker: 'ring',
                  markerSize: 6.5,
                  color: theme.series[2],
                }]
              : []),
          ],
          customDraw: (ctx, helpers) => {
            drawSPlaneBackdrop(ctx, helpers, { showZetaRays: st.showZetaRays });
          },
        });
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(`שגיאת קלט: ${err.message}`)));
      }
    }

    updateTfStep();
  }

  // =========================================================================
  // SUB-LAB 2: BODE & NYQUIST FREQUENCY RESPONSE
  // =========================================================================
  function renderBodeNyquistSubLab(host) {
    destroyResources();
    clear(host);
    const bn = state.bodeNyquist;

    host.appendChild(h('h2', { className: 'sr-only' }, 'בודה ונייקוויסט'));

    const presetGrid = h('div', { className: 'ml-ctrl-presets', role: 'group', 'aria-label': 'מערכות חוג פתוח לדוגמה' });
    for (const pr of TF_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-preset-btn${bn.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': bn.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              bn.presetId = pr.id;
              bn.numText = arrToCsv(pr.num);
              bn.denText = arrToCsv(pr.den);
              bn.gainMult = 1.0;
              renderBodeNyquistSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('מערכות חוג פתוח L(s) לדוגמה')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'L(jω) • Bode & Nyquist'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert' });
    const statusBanner = h('div', { className: 'ml-ctrl-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });

    const canvasMag = h('canvas', { className: 'ml-plot-canvas', height: 245, role: 'img', 'aria-label': 'עקום בודה הגבר בדציבלים' });
    const canvasPhase = h('canvas', { className: 'ml-plot-canvas', height: 245, role: 'img', 'aria-label': 'עקום בודה פאזה במעלות' });
    const canvasNyq = h('canvas', { className: 'ml-plot-canvas', height: 330, role: 'img', 'aria-label': 'עקום נייקוויסט במישור המרוכב' });
    const plotMag = new CanvasPlot2D(canvasMag, {});
    const plotPhase = new CanvasPlot2D(canvasPhase, {});
    const plotNyq = new CanvasPlot2D(canvasNyq, {});
    activePlots = [plotMag, plotPhase, plotNyq];

    const numInp = h('input', {
      id: 'ctrl-bn-num',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: bn.numText,
      onChange: () => {
        bn.numText = numInp.value;
        bn.presetId = null;
        updateBodeNyq();
      },
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          bn.numText = numInp.value;
          bn.denText = denInp.value;
          bn.presetId = null;
          updateBodeNyq();
        }
      },
    });
    const denInp = h('input', {
      id: 'ctrl-bn-den',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: bn.denText,
      onChange: () => {
        bn.denText = denInp.value;
        bn.presetId = null;
        updateBodeNyq();
      },
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          bn.numText = numInp.value;
          bn.denText = denInp.value;
          bn.presetId = null;
          updateBodeNyq();
        }
      },
    });

    const gainSl = createSliderField({
      id: 'bn-gain',
      label: 'מכפיל הגבר K בחוג הפתוח',
      min: 0.1,
      max: 10,
      step: 0.1,
      value: bn.gainMult,
      unit: '×',
      onChange: (v) => {
        bn.gainMult = Math.max(0.05, v);
        updateBodeNyq();
      },
    });

    const asymChk = h('input', {
      id: 'ctrl-bn-asym',
      type: 'checkbox',
      checked: bn.showAsymptotes,
      onChange: () => {
        bn.showAsymptotes = Boolean(asymChk.checked);
        updateBodeNyq();
      },
    });

    const zoomFocusBtn = h(
      'button',
      {
        type: 'button',
        className: `ml-btn ml-ctrl-btn-xs${bn.nyquistZoom === 'focus' ? ' ml-btn-primary' : ''}`,
        'aria-pressed': bn.nyquistZoom === 'focus' ? 'true' : 'false',
        onClick: () => {
          bn.nyquistZoom = 'focus';
          renderBodeNyquistSubLab(host);
        },
      },
      ['נייקוויסט: מיקוד סביב ', mathInline('(−1, 0)')]
    );
    const zoomFullBtn = h(
      'button',
      {
        type: 'button',
        className: `ml-btn ml-ctrl-btn-xs${bn.nyquistZoom === 'full' ? ' ml-btn-primary' : ''}`,
        'aria-pressed': bn.nyquistZoom === 'full' ? 'true' : 'false',
        onClick: () => {
          bn.nyquistZoom = 'full';
          renderBodeNyquistSubLab(host);
        },
      },
      'נייקוויסט: טווח מורחב'
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('פונקציית תמסורת פתוחה K·L(s)')),
        h('div', { className: 'ml-field' }, [h('label', { className: 'ml-field-head', htmlFor: 'ctrl-bn-num' }, bidiNodes('מונה N(s)')), numInp]),
        h('div', { className: 'ml-field' }, [h('label', { className: 'ml-field-head', htmlFor: 'ctrl-bn-den' }, bidiNodes('מכנה D(s)')), denInp]),
        gainSl.element,
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-primary ml-ctrl-btn-xs',
            style: { marginBottom: '0.65rem' },
            onClick: () => {
              bn.numText = numInp.value;
              bn.denText = denInp.value;
              updateBodeNyq();
            },
          },
          'עדכן בודה ונייקוויסט'
        ),
        h('div', { className: 'ml-ctrl-check-row' }, [
          h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-bn-asym' }, [asymChk, 'הצג אסימפטוטות בודה (קווים ישרים)']),
        ]),
        h('div', { className: 'ml-ctrl-mode-row', role: 'group', 'aria-label': 'תצוגת טווח נייקוויסט' }, [zoomFocusBtn, zoomFullBtn]),
      ])
    );
    controlsCol.appendChild(errBox);

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasMag]));
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasPhase]));
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasNyq]));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateBodeNyq() {
      clear(errBox);
      try {
        const tf = getActiveBodeTF();
        const bode = computeBode(tf);
        const nyq = computeNyquist(tf);
        const m = bode.margins;
        const theme = getPlotTheme();

        statusBanner.className = `ml-ctrl-status-banner ${statusClass(nyq.closedLoopStatus)}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(`מערכת בחוג סגור (נייקוויסט): ${nyq.closedLoopStatusHe}`)),
          h('span', { className: 'ltr', dir: 'ltr' }, `P=${nyq.P} , N=${nyq.N} ⇒ Z = N + P = ${nyq.Z}`)
        );

        kpiStrip.replaceChildren(
          kpiCard('מרווח הגבר GM', Number.isFinite(m.gmDb) ? fmt(m.gmDb) : '∞', Number.isFinite(m.gmDb) ? 'dB' : ''),
          kpiCard('חציית פאזה ω_pc', m.wpc !== null ? fmt(m.wpc) : '—', m.wpc !== null ? 'rad/s' : ''),
          kpiCard('מרווח פאזה PM', Number.isFinite(m.pmDeg) ? fmt(m.pmDeg) : '∞', Number.isFinite(m.pmDeg) ? '°' : ''),
          kpiCard('חציית הגבר ω_gc', m.wgc !== null ? fmt(m.wgc) : '—', m.wgc !== null ? 'rad/s' : ''),
          kpiCard('מרווח מודול ΔM', fmt(nyq.modulusMargin)),
          kpiCard('שיא רגישות M_s', Number.isFinite(nyq.sensitivityPeak) ? fmt(nyq.sensitivityPeak) : '∞')
        );

        // 1. Bode Magnitude (log-X)
        const magSeries = [
          { label: '|L(jω)| [dB]', x: bode.omega, y: bode.magDb, color: theme.series[0], lineWidth: 2.4 },
        ];
        if (bn.showAsymptotes) {
          magSeries.push({
            label: 'אסימפטוטה',
            x: bode.omega,
            y: bode.asympDb,
            color: theme.textMuted,
            dash: [6, 4],
            lineWidth: 1.5,
          });
        }
        const magVLines = [];
        if (m.wgc !== null && m.wgc >= bode.wMin && m.wgc <= bode.wMax) {
          magVLines.push({ x: m.wgc, color: theme.series[2], dash: [4, 3], label: `ω_gc=${fmt(m.wgc, 3)}` });
        }
        if (m.wpc !== null && m.wpc >= bode.wMin && m.wpc <= bode.wMax) {
          magVLines.push({ x: m.wpc, color: theme.series[1], dash: [4, 3], label: `ω_pc=${fmt(m.wpc, 3)}` });
        }

        plotMag.setConfig({
          title: 'עקום בודה — הגבר (Magnitude)',
          xLabel: 'ω [rad/s] (סקלה לוגריתמית)',
          yLabel: '|L(jω)| [dB]',
          xScale: 'log',
          xMin: bode.wMin,
          xMax: bode.wMax,
          height: 245,
          hLines: [{ y: 0, color: theme.axis, dash: [5, 4], label: '0 dB' }],
          vLines: magVLines,
          series: magSeries,
          customDraw: (ctx, { sx, sy }) => {
            if (m.wpc !== null && Number.isFinite(m.gmDb) && m.wpc >= bode.wMin && m.wpc <= bode.wMax) {
              const px = sx(m.wpc);
              const y0 = sy(0);
              const yG = sy(-m.gmDb);
              ctx.save();
              ctx.strokeStyle = m.gmDb >= 0 ? theme.series[2] : theme.series[5];
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(px, y0);
              ctx.lineTo(px, yG);
              ctx.stroke();
              ctx.restore();
            }
          },
        });

        // 2. Bode Phase (log-X)
        plotPhase.setConfig({
          title: 'עקום בודה — פאזה (Phase)',
          xLabel: 'ω [rad/s] (סקלה לוגריתמית)',
          yLabel: '∠L(jω) [°]',
          xScale: 'log',
          xMin: bode.wMin,
          xMax: bode.wMax,
          height: 245,
          hLines: [{ y: -180, color: theme.series[5], dash: [5, 4], label: '−180°' }],
          vLines: magVLines,
          series: [
            { label: '∠L(jω) [°]', x: bode.omega, y: bode.phaseDeg, color: theme.series[1], lineWidth: 2.4 },
          ],
          customDraw: (ctx, { sx, sy }) => {
            if (m.wgc !== null && m.phaseAtWgc !== null && m.wgc >= bode.wMin && m.wgc <= bode.wMax) {
              const px = sx(m.wgc);
              const yRef = sy(-180);
              const yPh = sy(m.phaseAtWgc);
              ctx.save();
              ctx.strokeStyle = m.pmDeg >= 0 ? theme.series[2] : theme.series[5];
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(px, yRef);
              ctx.lineTo(px, yPh);
              ctx.stroke();
              ctx.restore();
            }
          },
        });

        // 3. Nyquist Plot (equal aspect)
        const bounds = bn.nyquistZoom === 'focus' ? nyq.focusBounds : nyq.fullBounds;
        plotNyq.setConfig({
          title: 'עקום נייקוויסט L(jω) — יציבות סביב הנקודה הקריטית (−1, 0)',
          xLabel: 'Re[L(jω)]',
          yLabel: 'Im[L(jω)]',
          height: 330,
          equalAspect: true,
          xMin: bounds.xMin,
          xMax: bounds.xMax,
          yMin: bounds.yMin,
          yMax: bounds.yMax,
          circles: [
            { cx: 0, cy: 0, r: 1, color: theme.textMuted, dash: [5, 4], width: 1.3 },
          ],
          series: [
            { label: 'ω > 0 (קו רציף)', x: nyq.posRe, y: nyq.posIm, color: theme.series[0], lineWidth: 2.4 },
            { label: 'ω < 0 (תמונת מראה)', x: nyq.negRe, y: nyq.negIm, color: theme.series[3], dash: [5, 4], lineWidth: 1.6 },
            { label: 'נקודה קריטית (−1, 0)', x: [-1], y: [0], type: 'markers', marker: 'cross', markerSize: 7, color: theme.series[5] },
          ],
          customDraw: (ctx, { sx, sy }) => {
            drawCurveArrows(ctx, nyq.posRe, nyq.posIm, sx, sy, theme.series[0]);
            // Closest approach line (modulus margin ΔM)
            if (nyq.closestPoint && nyq.modulusMargin < 10) {
              ctx.save();
              ctx.strokeStyle = theme.series[2];
              ctx.lineWidth = 1.6;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(sx(-1), sy(0));
              ctx.lineTo(sx(nyq.closestPoint.re), sy(nyq.closestPoint.im));
              ctx.stroke();
              ctx.restore();
            }
          },
        });
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(`שגיאת קלט: ${err.message}`)));
      }
    }

    updateBodeNyq();
  }

  // =========================================================================
  // SUB-LAB 3: EVANS ROOT LOCUS + SYNCED CLOSED-LOOP STEP RESPONSE
  // =========================================================================
  function renderRootLocusSubLab(host) {
    destroyResources();
    clear(host);
    const rl = state.rootLocus;

    host.appendChild(h('h2', { className: 'sr-only' }, 'מקום גיאומטרי של השורשים'));

    const presetGrid = h('div', { className: 'ml-ctrl-presets', role: 'group', 'aria-label': 'מערכות לדוגמה למקום גיאומטרי' });
    for (const pr of ROOT_LOCUS_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-preset-btn${rl.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': rl.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              rl.presetId = pr.id;
              rl.numText = arrToCsv(pr.num);
              rl.denText = arrToCsv(pr.den);
              rl.gainK = pr.defaultK;
              rl.kMax = pr.kMax;
              renderRootLocusSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'מערכות קלאסיות למקום גיאומטרי של השורשים'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, '1 + K·G(s) = 0'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert' });
    const statusBanner = h('div', { className: 'ml-ctrl-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const quickJumpBox = h('div', { className: 'ml-ctrl-mode-row', role: 'group', 'aria-label': 'קפיצה להגברים מרכזיים' });

    const canvasRL = h('canvas', { className: 'ml-plot-canvas', height: 350, role: 'img', 'aria-label': 'עקום המקום הגיאומטרי של השורשים במישור s' });
    const canvasCLStep = h('canvas', { className: 'ml-plot-canvas', height: 240, role: 'img', 'aria-label': 'תגובת מדרגה בחוג סגור עבור K הנבחר' });
    const plotRL = new CanvasPlot2D(canvasRL, {});
    const plotCLStep = new CanvasPlot2D(canvasCLStep, {});
    activePlots = [plotRL, plotCLStep];

    let cachedRL = null;

    const numInp = h('input', {
      id: 'ctrl-rl-num',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: rl.numText,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          rl.numText = numInp.value;
          rl.denText = denInp.value;
          rl.presetId = null;
          recomputeLocus();
        }
      },
    });
    const denInp = h('input', {
      id: 'ctrl-rl-den',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: rl.denText,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          rl.numText = numInp.value;
          rl.denText = denInp.value;
          rl.presetId = null;
          recomputeLocus();
        }
      },
    });

    const gainSl = createSliderField({
      id: 'rl-gain-k',
      label: 'הגבר חוג K',
      min: 0,
      max: rl.kMax,
      step: Number((rl.kMax / 400).toPrecision(2)),
      value: rl.gainK,
      unit: '',
      onChange: (v) => {
        rl.gainK = Math.max(0, v);
        renderAtCurrentK();
      },
    });

    const raysChk = h('input', {
      id: 'ctrl-rl-rays',
      type: 'checkbox',
      checked: rl.showZetaRays,
      onChange: () => {
        rl.showZetaRays = Boolean(raysChk.checked);
        renderAtCurrentK();
      },
    });
    const asymChk = h('input', {
      id: 'ctrl-rl-asym',
      type: 'checkbox',
      checked: rl.showAsymptotes,
      onChange: () => {
        rl.showAsymptotes = Boolean(asymChk.checked);
        renderAtCurrentK();
      },
    });

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('חוג פתוח G(s) והגבר K')),
        h('div', { className: 'ml-field' }, [h('label', { className: 'ml-field-head', htmlFor: 'ctrl-rl-num' }, bidiNodes('מונה N(s)')), numInp]),
        h('div', { className: 'ml-field' }, [h('label', { className: 'ml-field-head', htmlFor: 'ctrl-rl-den' }, bidiNodes('מכנה D(s)')), denInp]),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-primary ml-ctrl-btn-xs',
            style: { marginBottom: '0.75rem' },
            onClick: () => {
              rl.numText = numInp.value;
              rl.denText = denInp.value;
              rl.presetId = null;
              recomputeLocus();
            },
          },
          'חשב מסלול שורשים'
        ),
        gainSl.element,
        quickJumpBox,
        h('div', { className: 'ml-ctrl-check-row' }, [
          h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-rl-asym' }, [asymChk, 'אסימפטוטות']),
          h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-rl-rays' }, [raysChk, ...bidiNodes('קווי ζ קבוע')]),
        ]),
      ])
    );
    controlsCol.appendChild(errBox);

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasRL]));
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasCLStep]));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function recomputeLocus() {
      clear(errBox);
      clear(quickJumpBox);
      try {
        const tf = getActiveRootLocusTF();
        cachedRL = computeRootLocus(tf, { kMax: rl.kMax });
        if (rl.gainK > cachedRL.kMax) {
          rl.gainK = cachedRL.kMax * 0.25;
          gainSl.setValue(Number(rl.gainK.toFixed(3)));
        }

        // Quick jump buttons for breakaway & critical K
        for (const b of cachedRL.breakawayPoints.slice(0, 2)) {
          quickJumpBox.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn ml-ctrl-btn-xs',
                onClick: () => {
                  rl.gainK = Number(b.K.toFixed(4));
                  gainSl.setValue(rl.gainK);
                  renderAtCurrentK();
                },
              },
              bidiNodes(`קפוץ לנקודת פריצה K=${fmt(b.K, 3)}`)
            )
          );
        }
        for (const c of cachedRL.jwCrossings.slice(0, 2)) {
          quickJumpBox.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn ml-ctrl-btn-xs',
                onClick: () => {
                  rl.gainK = Number(c.K.toFixed(4));
                  gainSl.setValue(rl.gainK);
                  renderAtCurrentK();
                },
              },
              bidiNodes(`קפוץ להגבר גבולי K_crit=${fmt(c.K, 3)}`)
            )
          );
        }

        renderAtCurrentK();
      } catch (err) {
        cachedRL = null;
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(`שגיאת קלט: ${err.message}`)));
      }
    }

    function renderAtCurrentK() {
      if (!cachedRL) return;
      const theme = getPlotTheme();
      const atK = rootLocusAtGain(cachedRL.tf, rl.gainK);
      const stepCL = simulateStepResponse(atK.closedTF);

      statusBanner.className = `ml-ctrl-status-banner ${statusClass(atK.stability.status)}`;
      statusBanner.replaceChildren(
        h('span', {}, bidiNodes(`עבור K = ${fmt(rl.gainK)}: ${atK.stability.statusHe}`)),
        h('span', { className: 'ltr', dir: 'ltr' }, `${atK.charPolyStr} = 0`)
      );

      const firstCrit = cachedRL.jwCrossings[0] || null;
      const firstBreak = cachedRL.breakawayPoints[0] || null;
      kpiStrip.replaceChildren(
        kpiCard('ריסון דומיננטי ζ', atK.dominantPole ? fmt(atK.dominantPole.zeta) : '—'),
        kpiCard('תדירות טבעית ωₙ', atK.dominantPole ? fmt(atK.dominantPole.wn) : '—', atK.dominantPole ? 'rad/s' : ''),
        kpiCard('מרכז אסימפטוטות σ_a', cachedRL.asymptotes ? fmt(cachedRL.asymptotes.centroid) : '—'),
        kpiCard('נקודת פריצה s_b', firstBreak ? fmt(firstBreak.s) : '—'),
        kpiCard('הגבר גבולי K_crit', firstCrit ? fmt(firstCrit.K) : '∞'),
        kpiCard('חריגת יתר בחוג סגור M_p', stepCL.overshootPercent !== null ? fmt(stepCL.overshootPercent) : '—', stepCL.overshootPercent !== null ? '%' : '')
      );

      // Compute clean viewport around open-loop poles/zeros, centroid, jω crossings & current poles
      const keyPts = [
        ...cachedRL.poles,
        ...cachedRL.zeros,
        ...atK.poles,
        ...cachedRL.breakawayPoints.map((b) => ({ re: b.s, im: 0 })),
        ...cachedRL.jwCrossings.map((c) => ({ re: 0, im: c.omega })),
      ];
      if (cachedRL.asymptotes) keyPts.push({ re: cachedRL.asymptotes.centroid, im: 0 });
      const scaleSpan = Math.max(3, ...keyPts.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im)))) * 1.45;

      const series = cachedRL.branches.map((br, idx) => ({
        label: idx === 0 ? 'ענפי המקום הגיאומטרי' : '',
        x: br.re,
        y: br.im,
        color: theme.series[idx % 4],
        lineWidth: 2.3,
      }));
      series.push({
        label: 'קטבים פתוחים (×)',
        x: cachedRL.poles.map((p) => p.re),
        y: cachedRL.poles.map((p) => p.im),
        type: 'markers',
        marker: 'cross',
        markerSize: 7,
        color: theme.text,
      });
      if (cachedRL.zeros.length > 0) {
        series.push({
          label: 'אפסים פתוחים (○)',
          x: cachedRL.zeros.map((z) => z.re),
          y: cachedRL.zeros.map((z) => z.im),
          type: 'markers',
          marker: 'ring',
          markerSize: 6.5,
          color: theme.series[2],
        });
      }
      series.push({
        label: `קטבי חוג סגור (K=${fmt(rl.gainK, 3)})`,
        x: atK.poles.map((p) => p.re),
        y: atK.poles.map((p) => p.im),
        type: 'markers',
        marker: 'square',
        markerSize: 5.5,
        color: theme.series[5],
      });

      plotRL.setConfig({
        title: 'המקום הגיאומטרי של השורשים (Evans Root Locus)',
        xLabel: 'Re(s) [σ]',
        yLabel: 'Im(s) [jω]',
        height: 350,
        equalAspect: true,
        xMin: -scaleSpan * 1.15,
        xMax: Math.max(scaleSpan * 0.6, ...atK.poles.map((p) => p.re + 1)),
        yMin: -scaleSpan,
        yMax: scaleSpan,
        series,
        customDraw: (ctx, helpers) => {
          drawSPlaneBackdrop(ctx, helpers, { showZetaRays: rl.showZetaRays });
          if (rl.showAsymptotes && cachedRL.asymptotes) {
            const { sx, sy } = helpers;
            const c = cachedRL.asymptotes.centroid;
            const rayLen = scaleSpan * 2.5;
            ctx.save();
            ctx.strokeStyle = theme.textMuted;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([6, 5]);
            for (const deg of cachedRL.asymptotes.anglesDeg) {
              const rad = (deg * Math.PI) / 180;
              ctx.beginPath();
              ctx.moveTo(sx(c), sy(0));
              ctx.lineTo(sx(c + rayLen * Math.cos(rad)), sy(rayLen * Math.sin(rad)));
              ctx.stroke();
            }
            ctx.fillStyle = theme.textMuted;
            ctx.beginPath();
            ctx.arc(sx(c), sy(0), 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        },
      });

      plotCLStep.setConfig({
        title: `תגובת מדרגה מסונכרנת בחוג סגור עבור ${lri(`K = ${fmt(rl.gainK)}`)}`,
        xLabel: 't [s]',
        yLabel: 'y(t)',
        height: 240,
        includeZeroY: true,
        hLines: stepCL.yss !== null ? [{ y: stepCL.yss, color: theme.textMuted, dash: [5, 4], label: `y_ss=${fmt(stepCL.yss, 3)}` }] : [],
        series: [
          { label: 'y(t) בחוג סגור', x: stepCL.t, y: stepCL.y, color: theme.series[0], lineWidth: 2.3 },
        ],
      });
    }

    recomputeLocus();
  }

  // =========================================================================
  // SUB-LAB 4: ROUTH-HURWITZ STABILITY TABLE & PARAMETRIC GAIN RANGE
  // =========================================================================
  function renderRouthSubLab(host) {
    destroyResources();
    clear(host);
    const rt = state.routh;

    host.appendChild(h('h2', { className: 'sr-only' }, 'טבלת ראות׳–הורוויץ'));

    const presetGrid = h('div', { className: 'ml-ctrl-presets', role: 'group', 'aria-label': 'פולינומים אופייניים לדוגמה' });
    for (const pr of ROUTH_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-preset-btn${rt.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': rt.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              rt.presetId = pr.id;
              rt.denText = arrToCsv(pr.den);
              rt.numText = arrToCsv(pr.num);
              rt.parametric = pr.num.some((c) => Math.abs(c) > 1e-12);
              rt.gainK = pr.K;
              rt.kMax = pr.kMax;
              renderRouthSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('פולינומים אופייניים לדוגמה (כולל מקרים מיוחדים 1 ו-2)')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'D(s) + K·N(s) = 0'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert' });
    const statusBanner = h('div', { className: 'ml-ctrl-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const tableCard = h('div', { className: 'ml-card' });

    const canvasRoots = h('canvas', { className: 'ml-plot-canvas', height: 265, role: 'img', 'aria-label': 'אימות מיקום שורשי הפולינום האופייני במישור s' });
    const plotRoots = new CanvasPlot2D(canvasRoots, {});
    activePlots = [plotRoots];

    const denInp = h('input', {
      id: 'ctrl-routh-den',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: rt.denText,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          rt.denText = denInp.value;
          rt.numText = numInp.value;
          rt.presetId = null;
          updateRouth();
        }
      },
    });
    const numInp = h('input', {
      id: 'ctrl-routh-num',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: rt.numText,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          rt.denText = denInp.value;
          rt.numText = numInp.value;
          rt.presetId = null;
          updateRouth();
        }
      },
    });
    const paramChk = h('input', {
      id: 'ctrl-routh-param',
      type: 'checkbox',
      checked: rt.parametric,
      onChange: () => {
        rt.parametric = Boolean(paramChk.checked);
        renderRouthSubLab(host);
      },
    });

    const gainSl = createSliderField({
      id: 'routh-k',
      label: 'הגבר פרמטרי K',
      min: 0,
      max: rt.kMax,
      step: 0.1,
      value: rt.gainK,
      unit: '',
      onChange: (v) => {
        rt.gainK = v;
        updateRouth();
      },
    });

    const cardChildren = [
      h('h3', { style: { marginBottom: '0.6rem' } }, 'פולינום אופייני'),
      h('div', { className: 'ml-field' }, [
        h('label', { className: 'ml-field-head', htmlFor: 'ctrl-routh-den' }, bidiNodes('פולינום D(s) (חזקות יורדות)')),
        denInp,
        h('div', { className: 'ml-ctrl-hint' }, bidiNodes('למשל: 1, 2, 3, 0 עבור s³ + 2s² + 3s')),
      ]),
      h('div', { className: 'ml-ctrl-check-row' }, [
        h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-routh-param' }, [paramChk, ...bidiNodes('הוסף איבר פרמטרי + K·N(s)')]),
      ]),
    ];

    if (rt.parametric) {
      cardChildren.push(
        h('div', { className: 'ml-field' }, [
          h('label', { className: 'ml-field-head', htmlFor: 'ctrl-routh-num' }, bidiNodes('מקדמי N(s) עבור + K·N(s)')),
          numInp,
        ]),
        gainSl.element
      );
    }

    cardChildren.push(
      h(
        'button',
        {
          type: 'button',
          className: 'ml-btn ml-btn-primary ml-ctrl-btn-xs',
          onClick: () => {
            rt.denText = denInp.value;
            rt.numText = numInp.value;
            rt.presetId = null;
            updateRouth();
          },
        },
        'בנה טבלת ראות׳'
      )
    );

    controlsCol.appendChild(h('div', { className: 'ml-card' }, cardChildren));
    controlsCol.appendChild(errBox);

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(tableCard);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasRoots]));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updateRouth() {
      clear(errBox);
      try {
        const { routhRes, gainRangeRes, hasParam } = getActiveRouthData();
        const theme = getPlotTheme();

        const rangeNodes = hasParam && gainRangeRes
          ? (gainRangeRes.positiveStableIntervals.length > 0
              ? [
                  'תחום יציב עבור ',
                  mathInline('K > 0'),
                  ': ',
                  ...gainRangeRes.positiveStableIntervals.flatMap((iv, idx) => [
                    ...(idx > 0 ? [' או '] : []),
                    h('span', { className: 'ltr', dir: 'ltr' }, `${fmt(iv.low)} < K < ${Number.isFinite(iv.high) ? fmt(iv.high) : '∞'}`),
                  ]),
                ]
              : ['אין תחום יציב עבור ', mathInline('K > 0')])
          : ['חילופי סימן בעמודה הראשונה: ', h('span', { className: 'ltr', dir: 'ltr' }, String(routhRes.signChanges))];

        statusBanner.className = `ml-ctrl-status-banner ${statusClass(routhRes.status)}`;
        statusBanner.replaceChildren(
          h('span', {}, [...bidiNodes(routhRes.statusHe), '  •  ', ...rangeNodes]),
          h('span', { className: 'ltr', dir: 'ltr' }, `${routhRes.polyStr} = 0`)
        );

        kpiStrip.replaceChildren(
          kpiCard('חילופי סימן (עמודה 1)', String(routhRes.signChanges)),
          kpiCard('קטבים ב-LHP (יציבים)', String(routhRes.counts.lhp)),
          kpiCard('קטבים על ציר jω', String(routhRes.counts.jw)),
          kpiCard('קטבים ב-RHP (לא יציבים)', String(routhRes.counts.rhp)),
          ...(hasParam && gainRangeRes && gainRangeRes.firstCriticalK !== null
            ? [
                kpiCard('הגבר גבולי K_crit', fmt(gainRangeRes.firstCriticalK)),
                kpiCard('תדירות תנודה ω_osc', fmt(gainRangeRes.oscillationOmega), 'rad/s'),
              ]
            : [])
        );

        // Render interactive Routh-Hurwitz table
        const numCols = routhRes.rows[0].values.length;
        const hasNotes = routhRes.rows.some((r) => r.note);
        const theadCols = [h('th', { scope: 'col', dir: 'rtl' }, 'חזקה')];
        for (let c = 0; c < numCols; c++) theadCols.push(h('th', { scope: 'col', dir: 'rtl' }, `עמודה ${c + 1}`));
        if (hasNotes) theadCols.push(h('th', { scope: 'col', dir: 'rtl' }, 'הערה'));

        const tbodyRows = routhRes.rows.map((row) => {
          const cells = [h('th', { scope: 'row', className: 'ml-routh-power' }, row.label)];
          row.displayValues.forEach((disp, cIdx) => {
            let cls = '';
            if (cIdx === 0) {
              if (disp === 'ε') cls = 'ml-routh-col1 is-eps';
              else if (row.values[0] > 1e-12) cls = 'ml-routh-col1 is-pos';
              else if (row.values[0] < -1e-12) cls = 'ml-routh-col1 is-neg';
              else cls = 'ml-routh-col1 is-eps';
            }
            cells.push(h('td', { className: cls }, disp));
          });
          if (hasNotes) cells.push(h('td', { className: 'ml-routh-note' }, bidiNodes(row.note || '')));
          return h('tr', {}, cells);
        });

        tableCard.replaceChildren(
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
            h('h3', { style: { marginBottom: 0 } }, 'טבלת ראות׳–הורוויץ'),
            h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `deg = ${routhRes.degree}`),
          ]),
          h('div', { className: 'ml-routh-wrap' }, [
            h('table', { className: 'ml-routh-table', 'aria-label': 'טבלת ראות׳–הורוויץ' }, [
              h('thead', {}, [h('tr', {}, theadCols)]),
              h('tbody', {}, tbodyRows),
            ]),
          ])
        );

        // Root verification scatter on s-plane
        const maxC = Math.max(2.5, ...routhRes.roots.map((r) => Math.max(Math.abs(r.re), Math.abs(r.im)))) * 1.35;
        const lhpR = routhRes.roots.filter((r) => r.re < -1e-8);
        const jwR = routhRes.roots.filter((r) => Math.abs(r.re) <= 1e-8);
        const rhpR = routhRes.roots.filter((r) => r.re > 1e-8);

        const rootSeries = [];
        if (lhpR.length) rootSeries.push({ label: 'שורשים ב-LHP', x: lhpR.map((r) => r.re), y: lhpR.map((r) => r.im), type: 'markers', marker: 'cross', markerSize: 7, color: theme.series[2] });
        if (jwR.length) rootSeries.push({ label: 'שורשים על jω', x: jwR.map((r) => r.re), y: jwR.map((r) => r.im), type: 'markers', marker: 'cross', markerSize: 7.5, color: theme.series[4] });
        if (rhpR.length) rootSeries.push({ label: 'שורשים ב-RHP', x: rhpR.map((r) => r.re), y: rhpR.map((r) => r.im), type: 'markers', marker: 'cross', markerSize: 7.5, color: theme.series[5] });

        plotRoots.setConfig({
          title: 'אימות מדויק של מיקום השורשים במישור s',
          xLabel: 'Re(s)',
          yLabel: 'Im(s)',
          height: 265,
          equalAspect: true,
          xMin: -maxC,
          xMax: maxC,
          yMin: -maxC,
          yMax: maxC,
          series: rootSeries,
          customDraw: (ctx, helpers) => drawSPlaneBackdrop(ctx, helpers),
        });
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(`שגיאת קלט: ${err.message}`)));
      }
    }

    updateRouth();
  }

  // =========================================================================
  // SUB-LAB 5: INTERACTIVE PID PLAYGROUND
  // =========================================================================
  function renderPidSubLab(host) {
    destroyResources();
    clear(host);
    const ps = state.pid;

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('מעבדת בקרת PID')));

    const presetGrid = h('div', { className: 'ml-ctrl-presets', role: 'group', 'aria-label': 'מערכות מבוקרות לדוגמה' });
    for (const pr of PID_PLANT_PRESETS) {
      presetGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-ctrl-preset-btn${ps.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': ps.presetId === pr.id ? 'true' : 'false',
            title: pr.description,
            onClick: () => {
              ps.presetId = pr.id;
              ps.numText = arrToCsv(pr.num);
              ps.denText = arrToCsv(pr.den);
              ps.Kp = pr.defaultPid.Kp;
              ps.Ki = pr.defaultPid.Ki;
              ps.Kd = pr.defaultPid.Kd;
              ps.tEnd = pr.tEnd;
              renderPidSubLab(host);
            },
          },
          bidiNodes(pr.name)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('מערכות מבוקרות G(s) לדוגמה')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'C(s) = Kp + Ki/s + Kd·s/(1+τ_f s)'),
        ]),
        presetGrid,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert' });
    const statusBanner = h('div', { className: 'ml-ctrl-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const loopDiagramCard = h('div', { className: 'ml-plot-card' });

    const canvasY = h('canvas', { className: 'ml-plot-canvas', height: 310, role: 'img', 'aria-label': 'תגובת מדרגה בחוג סגור עם בקר PID' });
    const canvasU = h('canvas', { className: 'ml-plot-canvas', height: 215, role: 'img', 'aria-label': 'אות מאמץ הבקרה u(t)' });
    const plotY = new CanvasPlot2D(canvasY, {});
    const plotU = new CanvasPlot2D(canvasU, {});
    activePlots = [plotY, plotU];

    const numInp = h('input', {
      id: 'ctrl-pid-num',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: ps.numText,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          ps.numText = numInp.value;
          ps.denText = denInp.value;
          ps.presetId = null;
          updatePid();
        }
      },
    });
    const denInp = h('input', {
      id: 'ctrl-pid-den',
      type: 'text',
      dir: 'ltr',
      className: 'ml-input ml-ctrl-input-mono',
      value: ps.denText,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          ps.numText = numInp.value;
          ps.denText = denInp.value;
          ps.presetId = null;
          updatePid();
        }
      },
    });

    const kpSl = createSliderField({
      id: 'pid-kp',
      label: 'הגבר יחסי K_p',
      min: 0,
      max: 25,
      step: 0.1,
      value: ps.Kp,
      onChange: (v) => {
        ps.Kp = Math.max(0, v);
        updatePid();
      },
    });
    const kiSl = createSliderField({
      id: 'pid-ki',
      label: 'הגבר אינטגרלי K_i',
      min: 0,
      max: 20,
      step: 0.1,
      value: ps.Ki,
      onChange: (v) => {
        ps.Ki = Math.max(0, v);
        updatePid();
      },
    });
    const kdSl = createSliderField({
      id: 'pid-kd',
      label: 'הגבר נגזרי K_d',
      min: 0,
      max: 10,
      step: 0.05,
      value: ps.Kd,
      onChange: (v) => {
        ps.Kd = Math.max(0, v);
        updatePid();
      },
    });
    const distSl = createSliderField({
      id: 'pid-dist',
      label: 'הפרעת מדרגה בעומס d₀ (במחצית הזמן)',
      min: -2,
      max: 2,
      step: 0.1,
      value: ps.disturbanceStep,
      onChange: (v) => {
        ps.disturbanceStep = v;
        updatePid();
      },
    });
    const tEndSl = createSliderField({
      id: 'pid-tend',
      label: 'אופק זמן סימולציה T_end',
      min: 2,
      max: 30,
      step: 1,
      value: ps.tEnd,
      unit: 's',
      onChange: (v) => {
        ps.tEnd = Math.max(1, v);
        updatePid();
      },
    });

    const applyTuning = (mode) => {
      try {
        const plant = getActivePidPlant();
        const tune = zieglerNicholsTune(plant);
        const gains = tune[mode];
        ps.Kp = Number(gains.Kp.toFixed(3));
        ps.Ki = Number(gains.Ki.toFixed(3));
        ps.Kd = Number(gains.Kd.toFixed(3));
        kpSl.setValue(ps.Kp);
        kiSl.setValue(ps.Ki);
        kdSl.setValue(ps.Kd);
        updatePid();
      } catch (err) {
        clear(errBox);
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    };

    const cmpChk = h('input', {
      id: 'ctrl-pid-cmp',
      type: 'checkbox',
      checked: ps.compareP_PI,
      onChange: () => {
        ps.compareP_PI = Boolean(cmpChk.checked);
        updatePid();
      },
    });
    const uChk = h('input', {
      id: 'ctrl-pid-u',
      type: 'checkbox',
      checked: ps.showControlU,
      onChange: () => {
        ps.showControlU = Boolean(uChk.checked);
        renderPidSubLab(host);
      },
    });

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, bidiNodes('כוונון בקר PID')),
        kpSl.element,
        kiSl.element,
        kdSl.element,
        h('div', { className: 'ml-ctrl-mode-row', role: 'group', 'aria-label': 'כוונון אוטומטי של בקר PID', style: { marginTop: '0.4rem' } }, [
          h('button', { type: 'button', className: 'ml-btn ml-ctrl-btn-xs', onClick: () => applyTuning('P') }, bidiNodes('כוונון P')),
          h('button', { type: 'button', className: 'ml-btn ml-ctrl-btn-xs', onClick: () => applyTuning('PI') }, bidiNodes('כוונון PI')),
          h('button', { type: 'button', className: 'ml-btn ml-btn-primary ml-ctrl-btn-xs', onClick: () => applyTuning('PID') }, bidiNodes('כוונון PID אוטומטי')),
        ]),
        distSl.element,
        tEndSl.element,
        h('div', { className: 'ml-ctrl-check-row' }, [
          h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-pid-cmp' }, [cmpChk, ...bidiNodes('השווה מול P ו-PI')]),
          h('label', { className: 'ml-ctrl-check-lbl', htmlFor: 'ctrl-pid-u' }, [uChk, ...bidiNodes('הצג מאמץ בקרה u(t)')]),
        ]),
      ])
    );

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem', fontSize: 'var(--text-base)' } }, bidiNodes('הגדרת המערכת המבוקרת G(s)')),
        h('div', { className: 'ml-field' }, [h('label', { className: 'ml-field-head', htmlFor: 'ctrl-pid-num' }, bidiNodes('מונה N(s)')), numInp]),
        h('div', { className: 'ml-field' }, [h('label', { className: 'ml-field-head', htmlFor: 'ctrl-pid-den' }, bidiNodes('מכנה D(s)')), denInp]),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-ctrl-btn-xs',
            onClick: () => {
              ps.numText = numInp.value;
              ps.denText = denInp.value;
              ps.presetId = null;
              updatePid();
            },
          },
          'עדכן מערכת'
        ),
      ])
    );
    controlsCol.appendChild(errBox);

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(loopDiagramCard);
    visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasY]));
    if (ps.showControlU) {
      visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasU]));
    }
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function updatePid() {
      clear(errBox);
      try {
        const plant = getActivePidPlant();
        const pidRes = solvePidClosedLoop({
          plant,
          Kp: ps.Kp,
          Ki: ps.Ki,
          Kd: ps.Kd,
          derivativeFilterN: ps.filterN,
          tEnd: ps.tEnd,
          disturbanceStep: ps.disturbanceStep,
        });
        const theme = getPlotTheme();
        const st = pidRes.step;
        const m = pidRes.margins;
        const tuneInfo = zieglerNicholsTune(plant);

        statusBanner.className = `ml-ctrl-status-banner ${statusClass(pidRes.clAnalysis.stability.status)}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(`מערכת בחוג סגור (PID): ${pidRes.clAnalysis.stability.statusHe}`)),
          h(
            'span',
            { className: 'ltr', dir: 'ltr' },
            tuneInfo.Ku !== null
              ? `Z-N: K_u=${fmt(tuneInfo.Ku, 3)} , T_u=${fmt(tuneInfo.Tu, 3)}s`
              : `GM=${Number.isFinite(m.gmDb) ? `${fmt(m.gmDb, 3)} dB` : '∞'} , PM=${Number.isFinite(m.pmDeg) ? `${fmt(m.pmDeg, 3)}°` : '∞'}`
          )
        );

        kpiStrip.replaceChildren(
          kpiCard('חריגת יתר M_p', st.overshootPercent !== null ? fmt(st.overshootPercent) : '—', st.overshootPercent !== null ? '%' : ''),
          kpiCard('זמן עלייה t_r', st.riseTime10_90 !== null ? fmt(st.riseTime10_90) : '—', st.riseTime10_90 !== null ? 's' : ''),
          kpiCard('התייצבות t_s (2%)', st.settlingTime2 !== null ? fmt(st.settlingTime2) : '—', st.settlingTime2 !== null ? 's' : ''),
          kpiCard('שגיאת מצב מתמיד e_ss', st.steadyStateError !== null ? fmt(st.steadyStateError) : '—'),
          kpiCard('מרווח פאזה PM', Number.isFinite(m.pmDeg) ? fmt(m.pmDeg) : '∞', Number.isFinite(m.pmDeg) ? '°' : ''),
          kpiCard('מאמץ מרבי |u|_max', pidRes.uMax !== null ? fmt(pidRes.uMax) : '—')
        );

        loopDiagramCard.replaceChildren(
          renderPidLoopSvg({
            plant,
            Kp: ps.Kp,
            Ki: ps.Ki,
            Kd: ps.Kd,
            disturbanceStep: ps.disturbanceStep,
          })
        );

        const seriesY = [
          { label: 'PID נוכחי y(t)', x: pidRes.t, y: pidRes.y, color: theme.series[0], lineWidth: 2.6 },
        ];

        // Optional P-only and PI comparison curves (using same Kp and Ki)
        if (ps.compareP_PI && (ps.Ki > 0 || ps.Kd > 0) && ps.Kp > 0) {
          const pOnly = solvePidClosedLoop({
            plant,
            Kp: ps.Kp,
            Ki: 0,
            Kd: 0,
            tEnd: ps.tEnd,
            numPoints: 200,
            disturbanceStep: ps.disturbanceStep,
          });
          seriesY.push({
            label: `P בלבד (Kp=${fmt(ps.Kp, 3)})`,
            x: pOnly.t,
            y: pOnly.y,
            color: theme.series[4],
            dash: [6, 4],
            lineWidth: 1.7,
          });
          if (ps.Ki > 0 && ps.Kd > 0) {
            const piOnly = solvePidClosedLoop({
              plant,
              Kp: ps.Kp,
              Ki: ps.Ki,
              Kd: 0,
              tEnd: ps.tEnd,
              numPoints: 200,
              disturbanceStep: ps.disturbanceStep,
            });
            seriesY.push({
              label: `PI (ללא D)`,
              x: piOnly.t,
              y: piOnly.y,
              color: theme.series[1],
              dash: [3, 3],
              lineWidth: 1.8,
            });
          }
        }

        const vLines = Math.abs(ps.disturbanceStep) > 1e-9
          ? [{ x: pidRes.params.disturbanceTime, color: theme.series[4], dash: [4, 3], label: `הפרעה d=${fmt(ps.disturbanceStep, 2)}` }]
          : [];

        plotY.setConfig({
          title: 'תגובת המוצא y(t) לעומת ערך ייחוס r(t) = 1',
          xLabel: 't [s]',
          yLabel: 'y(t)',
          height: 310,
          includeZeroY: true,
          hLines: [{ y: 1, color: theme.textMuted, dash: [6, 4], label: 'r(t) = 1' }],
          vLines,
          series: seriesY,
        });

        if (ps.showControlU && pidRes.u) {
          plotU.setConfig({
            title: 'אות הבקרה (מאמץ מפעיל) u(t)',
            xLabel: 't [s]',
            yLabel: 'u(t)',
            height: 215,
            includeZeroY: true,
            series: [
              { label: 'u(t)', x: pidRes.t, y: pidRes.u, color: theme.series[2], lineWidth: 2.1 },
            ],
          });
        }
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(`שגיאת קלט: ${err.message}`)));
      }
    }

    updatePid();
  }

  // =========================================================================
  // INTERACTIVE SOLVER TAB (SUB-LAB SWITCHER)
  // =========================================================================
  function renderSolverTab() {
    destroyResources();
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subBtns = [];
    const navBar = h('div', { className: 'ml-ctrl-subnav ml-no-print', role: 'group', 'aria-label': 'תתי-מעבדות בבקרה ומערכות לינאריות' });
    let subHost;

    function selectSubLab(id) {
      activeSubLab = id;
      for (const item of subBtns) {
        item.btn.classList.toggle('is-active', item.id === id);
        item.btn.setAttribute('aria-pressed', item.id === id ? 'true' : 'false');
      }
      if (id === 'tf-step') renderTfStepSubLab(subHost);
      else if (id === 'bode-nyquist') renderBodeNyquistSubLab(subHost);
      else if (id === 'root-locus') renderRootLocusSubLab(subHost);
      else if (id === 'routh') renderRouthSubLab(subHost);
      else renderPidSubLab(subHost);
    }

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-ctrl-subnav-btn${sl.id === activeSubLab ? ' is-active' : ''}`,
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
    const switcher = h('div', { className: 'ml-ctrl-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת תת-מעבדה לתצוגת פתרון' });
    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-ctrl-subnav-btn${sl.id === activeSubLab ? ' is-active' : ''}`,
          'aria-pressed': sl.id === activeSubLab ? 'true' : 'false',
          onClick: () => {
            activeSubLab = sl.id;
            for (const b of subBtns) {
              b.btn.classList.toggle('is-active', b.id === activeSubLab);
              b.btn.setAttribute('aria-pressed', b.id === activeSubLab ? 'true' : 'false');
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

        if (activeSubLab === 'tf-step') {
          const tf = getActiveTfStepTF();
          const analysis = analyzeTF(tf);
          const stepRes = simulateStepResponse(tf);
          steps = buildTransferStepSteps(analysis, stepRes, state.tfStep.closedLoop);
          heading = 'פתרון צעד-אחר-צעד: ניתוח פונקציית תמסורת ותגובת מדרגה';
          previewSvg = renderPoleZeroSummarySvg({ poles: analysis.poles, zeros: analysis.zeros });
        } else if (activeSubLab === 'bode-nyquist') {
          const tf = getActiveBodeTF();
          const bode = computeBode(tf);
          const nyq = computeNyquist(tf);
          steps = buildBodeNyquistSteps(tf, bode, nyq);
          heading = 'פתרון צעד-אחר-צעד: תגובת תדירות (בודה, GM/PM ונייקוויסט)';
          previewSvg = renderBlockDiagramSvg({ tf, closedLoop: true });
        } else if (activeSubLab === 'root-locus') {
          const tf = getActiveRootLocusTF();
          const rlRes = computeRootLocus(tf, { kMax: state.rootLocus.kMax });
          const atK = rootLocusAtGain(tf, state.rootLocus.gainK);
          steps = buildRootLocusSteps(rlRes, state.rootLocus.gainK);
          heading = 'פתרון צעד-אחר-צעד: המקום הגיאומטרי של השורשים (Root Locus)';
          previewSvg = renderPoleZeroSummarySvg({
            poles: atK.poles,
            zeros: rlRes.zeros,
            title: `קטבי החוג הסגור עבור K = ${fmt(state.rootLocus.gainK)}`,
          });
        } else if (activeSubLab === 'routh') {
          const { routhRes, gainRangeRes } = getActiveRouthData();
          steps = buildRouthSteps(routhRes, gainRangeRes);
          heading = 'פתרון צעד-אחר-צעד: קריטריון היציבות של ראות׳–הורוויץ';
          previewSvg = renderPoleZeroSummarySvg({
            poles: routhRes.roots,
            zeros: [],
            title: `שורשי ${routhRes.polyStr} = 0`,
          });
        } else {
          const plant = getActivePidPlant();
          const pidRes = solvePidClosedLoop({
            plant,
            Kp: state.pid.Kp,
            Ki: state.pid.Ki,
            Kd: state.pid.Kd,
            derivativeFilterN: state.pid.filterN,
            tEnd: state.pid.tEnd,
            disturbanceStep: state.pid.disturbanceStep,
          });
          steps = buildPidSteps(pidRes);
          heading = 'פתרון צעד-אחר-צעד: תכנון וניתוח בקר PID בחוג סגור';
          previewSvg = renderPidLoopSvg({
            plant,
            Kp: state.pid.Kp,
            Ki: state.pid.Ki,
            Kd: state.pid.Kd,
            disturbanceStep: state.pid.disturbanceStep,
          });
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
    body.setAttribute('aria-labelledby', `ctrl-tab-${tabId}`);
    destroyResources();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderControlTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'control',
          generateProblems: generateControlProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'ctrl-tab',
    panelId: 'ctrl-tabpanel',
    ariaLabel: 'לשוניות מודול מערכות לינאריות ובקרה',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyResources();
  };
}
