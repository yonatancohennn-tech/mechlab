/**
 * Module 1 (Beams — קורות וכפיפה) complete interactive UI:
 * - Tab 1: Theory & Euler-Bernoulli derivation + SVG sign element + reference table
 * - Tab 2: Interactive Beam Solver with presets, support/load/section editors,
 *          live SVG FBD schematic, cross-section inspector, and 4 synchronized
 *          Canvas 2D diagrams (V, M, θ, w)
 * - Tab 3: Live Hebrew step-by-step derivation of the current beam
 * - Tab 4: 10 generated practice problems with checked answers & full Hebrew solutions
 */

import { formatNum, clamp } from '../../core/math.js';
import {
  BEAM_MATERIALS,
  BEAM_PRESETS,
  sectionProperties,
  maxBendingStress,
  solveBeam,
  sampleBeamDiagrams,
  buildBeamSteps,
} from '../../core/beams.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, kpiCard, mathInline, bidiNodes, isolateBidiString } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { renderBeamSchematic } from './schematic.js';
import { renderBeamsTheory } from './theory.js';
import { generateBeamProblems } from './practice.js';

function clonePreset(preset) {
  return {
    presetId: preset.id,
    L: preset.L,
    E: preset.E,
    I: preset.I,
    c: null, // populated when using cross-section calculator
    supports: preset.supports.map((s) => ({ ...s })),
    loads: preset.loads.map((l) => ({ ...l })),
    showReactions: true,
    showDeflected: true,
    stackedLayout: true,
    probeX: preset.L * 0.5,
    sectionCalcOpen: false,
    section: { type: 'rect', b: 0.1, h: 0.1442 }, // ~2500 cm^4
  };
}

function nextSupportLabel(supports) {
  const used = new Set(supports.map((s) => s.label));
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    if (!used.has(ch)) return ch;
  }
  return `S${supports.length + 1}`;
}

function translateBeamErrorHe(err) {
  const msg = String(err?.message || '');
  if (msg.includes('unstable') || msg.includes('singular') || msg.includes('mechanism')) {
    return 'תצורת הסמכים אינה יציבה (מנגנון): נדרש לפחות ריתום אחד או שני סמכים (פרק/גלגל) במיקומים שונים.';
  }
  if (msg.includes('duplicate supports')) {
    return 'לא ניתן למקם שני סמכים באותו מיקום x בדיוק. הזז אחד מהם.';
  }
  if (msg.includes('outside')) {
    return 'אחד מהסמכים או העומסים נמצא מחוץ לטווח אורך הקורה [0, L].';
  }
  if (msg.includes('positive') || msg.includes('must be >')) {
    return 'ערכי האורך והקשיחות (L, E, I) חייבים להיות חיוביים.';
  }
  return 'שגיאה בנתוני הקורה — יש לבדוק את ערכי הסמכים והעומסים.';
}

export function mountBeams(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  // Default to 'solver' for immediate interactive lab experience unless a specific tab was requested
  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';

  let state = clonePreset(BEAM_PRESETS[0]);
  let activePlots = [];
  let isHoverSyncing = false;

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

  function computeSolution() {
    try {
      const solution = solveBeam({
        L: state.L,
        E: state.E,
        I: state.I,
        supports: state.supports,
        loads: state.loads,
      });
      return { solution, error: null };
    } catch (err) {
      return { solution: null, error: translateBeamErrorHe(err) };
    }
  }

  // Module header
  const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes('מודול 01')),
        h('h1', { style: { marginBottom: '0.2rem' } }, 'קורות וכפיפה'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, 'מודול מלא • אוילר-ברנולי'),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('ניתוח מלא של קורות מסוימות ובלתי-מסוימות סטטית: סמכים, עומסים נקודתיים, מפורסים (אחיד/משולשי/טרפזי) ומומנטים; חישוב תגובות ומהלכי גזירה V(x), מומנט M(x), שיפוע θ(x) ושקיעה w(x).')
    ),
  ]);

  const body = h('div', { id: 'beams-tabpanel', role: 'tabpanel', 'aria-labelledby': `beams-tab-${activeTab}` });

  // ---------- Interactive Solver Tab ----------
  function renderSolverTab({ focusPresetId = null } = {}) {
    destroyPlots();

    const solverWrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    solverWrap.appendChild(h('h2', { className: 'sr-only' }, 'מעבדה אינטראקטיבית לניתוח קורות'));

    // 1. Preset selector bar
    const presetBar = h('div', { className: 'ml-card ml-no-print', style: { padding: '0.9rem 1.1rem' } });
    const presetBtns = [];
    const presetGrid = h('div', { className: 'ml-beam-presets', role: 'group', 'aria-label': 'תבניות קורה מוכנות' });
    for (const preset of BEAM_PRESETS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-beam-preset-btn${state.presetId === preset.id ? ' is-active' : ''}`,
          'aria-pressed': state.presetId === preset.id ? 'true' : 'false',
          title: isolateBidiString(preset.description),
          onClick: () => {
            const keepLayout = state.stackedLayout;
            state = clonePreset(preset);
            state.stackedLayout = keepLayout;
            renderSolverTabIntoBody({ focusPresetId: preset.id });
          },
        },
        bidiNodes(preset.name)
      );
      presetBtns.push({ id: preset.id, btn });
      presetGrid.appendChild(btn);
    }
    presetBar.appendChild(
      h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
        h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'תבניות קורה מוכנות (לחקירה מהירה)'),
        h('span', { className: 'ml-badge' }, 'כולל קורות בלתי-מסוימות סטטית'),
      ])
    );
    presetBar.appendChild(presetGrid);
    solverWrap.appendChild(presetBar);
    if (focusPresetId) {
      const targetPreset = presetBtns.find((p) => p.id === focusPresetId);
      if (targetPreset) queueMicrotask(() => targetPreset.btn.focus());
    }

    // 2. Main 2-column solver layout
    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    // Visualization live regions
    const errorBox = h('div', { 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const schematicWrap = h('div', { className: 'ml-plot-card' });
    const probeReadout = h('div', { className: 'ml-beam-probe-readout' });
    const diagramsGrid = h('div', {
      className: state.stackedLayout ? 'ml-beam-diagrams-stack' : 'ml-grid-2',
    });

    // Create 4 CanvasPlot2D instances (V, M, theta, w)
    const canvasV = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 210, 'aria-label': 'דיאגרמת כוח גזירה V(x)' });
    const canvasM = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 210, 'aria-label': 'דיאגרמת מומנט כפיפה M(x)' });
    const canvasTheta = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 200, 'aria-label': 'דיאגרמת שיפוע θ(x)' });
    const canvasW = h('canvas', { className: 'ml-plot-canvas', role: 'img', height: 215, 'aria-label': 'דיאגרמת שקיעה w(x)' });

    const plotV = new CanvasPlot2D(canvasV, {});
    const plotM = new CanvasPlot2D(canvasM, {});
    const plotTheta = new CanvasPlot2D(canvasTheta, {});
    const plotW = new CanvasPlot2D(canvasW, {});
    activePlots = [plotV, plotM, plotTheta, plotW];

    // Cross-section inspector slider (explicit refs so L changes update max/step without tearing down DOM)
    const probeNum = h('input', {
      id: 'beam-probe-x-num',
      type: 'number',
      dir: 'ltr',
      className: 'ml-input ml-input-num',
      min: 0,
      max: state.L,
      step: Math.max(0.01, Number((state.L / 200).toFixed(3))),
      value: Number(clamp(state.probeX, 0, state.L).toFixed(3)),
      'aria-label': 'בדיקת חתך במיקום x (ערך מספרי במטרים)',
    });
    const probeRange = h('input', {
      id: 'beam-probe-x',
      type: 'range',
      dir: 'ltr',
      className: 'ml-range',
      min: 0,
      max: state.L,
      step: Math.max(0.01, Number((state.L / 200).toFixed(3))),
      value: Number(clamp(state.probeX, 0, state.L).toFixed(3)),
      'aria-label': 'בדיקת חתך במיקום x',
    });
    const setProbeInputs = (val) => {
      const s = String(Number(clamp(val, 0, state.L).toFixed(3)));
      probeRange.value = s;
      probeNum.value = s;
    };
    const syncProbeRangeBounds = () => {
      const stp = String(Math.max(0.01, Number((state.L / 200).toFixed(3))));
      probeRange.setAttribute('max', state.L);
      probeNum.setAttribute('max', state.L);
      probeRange.setAttribute('step', stp);
      probeNum.setAttribute('step', stp);
      setProbeInputs(state.probeX);
    };
    const emitProbe = (raw) => {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) return;
      state.probeX = clamp(parsed, 0, state.L);
      setProbeInputs(state.probeX);
      updateVisualsOnly();
    };
    probeRange.addEventListener('input', () => emitProbe(probeRange.value));
    probeNum.addEventListener('change', () => emitProbe(probeNum.value));

    const probeFieldEl = h('div', { className: 'ml-field' }, [
      h('div', { className: 'ml-field-head' }, [
        h('label', { htmlFor: 'beam-probe-x' }, bidiNodes('בדיקת חתך במיקום x')),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'm'),
      ]),
      h('div', { className: 'ml-field-row' }, [probeRange, probeNum]),
    ]);

    function handlePlotHover(pt) {
      if (isHoverSyncing || !pt || !Number.isFinite(pt.x)) return;
      const nextX = clamp(pt.x, 0, state.L);
      if (Math.abs(nextX - state.probeX) < state.L * 0.002) return;
      isHoverSyncing = true;
      state.probeX = nextX;
      setProbeInputs(nextX);
      updateVisualsOnly(true);
      isHoverSyncing = false;
    }

    // ---- Controls: Card A — Geometry, Material & Section Calculator ----
    const geomCard = h('div', { className: 'ml-card' });
    const lenSlider = createSliderField({
      id: 'beam-length',
      label: 'אורך הקורה (L)',
      min: 1,
      max: 20,
      step: 0.5,
      value: state.L,
      unit: 'm',
      onChange: (newL) => {
        const oldL = state.L;
        if (!(newL > 0)) return;
        const ratio = newL / oldL;
        state.L = newL;
        state.presetId = null;
        // Scale positions proportionally so supports/loads remain valid during smooth drag
        for (const s of state.supports) s.x = Number(clamp(s.x * ratio, 0, newL).toFixed(3));
        for (const ld of state.loads) {
          if (ld.type === 'distributed') {
            ld.x1 = Number(clamp(ld.x1 * ratio, 0, newL).toFixed(3));
            ld.x2 = Number(clamp(ld.x2 * ratio, 0, newL).toFixed(3));
          } else {
            ld.x = Number(clamp(ld.x * ratio, 0, newL).toFixed(3));
          }
        }
        state.probeX = clamp(state.probeX * ratio, 0, newL);
        syncProbeRangeBounds();
        renderSupportsList();
        renderLoadsList();
        updateAll();
      },
    });

    const eInput = h('input', {
      id: 'beam-E-gpa',
      type: 'number',
      dir: 'ltr',
      className: 'ml-input ml-input-num',
      min: 1,
      max: 1000,
      step: 5,
      value: formatNum(state.E / 1e9, { sigFigs: 4 }),
      'aria-label': 'מודול אלסטיות E בגיגה-פסקל',
      onChange: () => {
        const v = Number(eInput.value);
        if (v > 0 && Number.isFinite(v)) {
          state.E = v * 1e9;
          state.presetId = null;
          updateAll();
        }
      },
    });

    const iInput = h('input', {
      id: 'beam-I-cm4',
      type: 'number',
      dir: 'ltr',
      className: 'ml-input ml-input-num',
      min: 1,
      max: 1e7,
      step: 100,
      value: formatNum(state.I * 1e8, { sigFigs: 4 }),
      'aria-label': 'מומנט אינרציה I בסנטימטר ברביעית',
      onChange: () => {
        const v = Number(iInput.value);
        if (v > 0 && Number.isFinite(v)) {
          state.I = v * 1e-8;
          state.c = null;
          state.presetId = null;
          updateAll();
        }
      },
    });

    const matBtnEntries = [];
    const matBtns = h(
      'div',
      { role: 'group', 'aria-label': 'בחירת חומר', style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.6rem' } },
      BEAM_MATERIALS.map((mat) => {
        const isMatch = Math.abs(state.E - mat.E) <= 1e-6 * mat.E;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-btn-xs ml-beam-mat-btn${isMatch ? ' is-active' : ''}`,
            'aria-pressed': isMatch ? 'true' : 'false',
            onClick: () => {
              state.E = mat.E;
              state.presetId = null;
              eInput.value = formatNum(mat.E / 1e9, { sigFigs: 4 });
              updateAll();
            },
          },
          bidiNodes(`${mat.shortName} (${mat.E / 1e9} GPa)`)
        );
        matBtnEntries.push({ mat, btn });
        return btn;
      })
    );

    function syncMaterialBtns() {
      for (const { mat, btn } of matBtnEntries) {
        const isMatch = Math.abs(state.E - mat.E) <= 1e-6 * mat.E;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }

    // Optional Cross-section calculator drawer
    const secContainer = h('div', { id: 'beam-section-calc', style: { marginTop: '0.5rem' } });
    function renderSectionCalc(focusTypeSel = false) {
      clear(secContainer);
      if (!state.sectionCalcOpen) return;
      const sec = state.section;
      const typeSel = h(
        'select',
        {
          className: 'ml-input',
          'aria-label': 'סוג חתך',
          onChange: () => {
            const t = typeSel.value;
            if (t === 'rect') state.section = { type: 'rect', b: 0.1, h: 0.15 };
            else if (t === 'circle') state.section = { type: 'circle', d: 0.15 };
            else if (t === 'hollow-circle') state.section = { type: 'hollow-circle', D: 0.16, d: 0.12 };
            else state.section = { type: 'i-beam', B: 0.12, H: 0.2, tw: 0.008, tf: 0.012 };
            renderSectionCalc(true);
          },
        },
        [
          h('option', { value: 'rect', selected: sec.type === 'rect' }, isolateBidiString('מלבן (b × h)')),
          h('option', { value: 'circle', selected: sec.type === 'circle' }, isolateBidiString('עיגול מלא (d)')),
          h('option', { value: 'hollow-circle', selected: sec.type === 'hollow-circle' }, isolateBidiString('צינור עגול (D, d)')),
          h('option', { value: 'i-beam', selected: sec.type === 'i-beam' }, isolateBidiString('חתך I (B, H, tw, tf)')),
        ]
      );

      const paramDefs =
        sec.type === 'rect'
          ? [{ k: 'b', lbl: 'רוחב b [mm]' }, { k: 'h', lbl: 'גובה h [mm]' }]
          : sec.type === 'circle'
            ? [{ k: 'd', lbl: 'קוטר d [mm]' }]
            : sec.type === 'hollow-circle'
              ? [{ k: 'D', lbl: 'קוטר חיצוני D [mm]' }, { k: 'd', lbl: 'קוטר פנימי d [mm]' }]
              : [
                  { k: 'B', lbl: 'רוחב אגף B [mm]' },
                  { k: 'H', lbl: 'גובה כולל H [mm]' },
                  { k: 'tw', lbl: 'עובי דופן tw [mm]' },
                  { k: 'tf', lbl: 'עובי אגף tf [mm]' },
                ];

      const inputsGrid = h('div', { className: 'ml-beam-sec-grid' });
      for (const pd of paramDefs) {
        const inp = h('input', {
          type: 'number',
          dir: 'ltr',
          className: 'ml-input ml-input-num',
          style: { width: '100%' },
          min: 1,
          step: 2,
          value: formatNum(sec[pd.k] * 1e3, { sigFigs: 4 }),
          onInput: () => {
            const mm = Number(inp.value);
            if (mm > 0 && Number.isFinite(mm)) sec[pd.k] = mm / 1e3;
          },
          onChange: () => {
            const mm = Number(inp.value);
            if (mm > 0 && Number.isFinite(mm)) sec[pd.k] = mm / 1e3;
          },
        });
        inputsGrid.appendChild(
          h('label', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' } }, [
            ...bidiNodes(pd.lbl),
            inp,
          ])
        );
      }

      const secFeedback = h('div', {
        'aria-live': 'polite',
        style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: '0.35rem' },
      });
      const applyBtn = h(
        'button',
        {
          type: 'button',
          className: 'ml-btn ml-btn-primary ml-btn-xs',
          style: { marginTop: '0.5rem' },
          onClick: () => {
            try {
              const props = sectionProperties(sec);
              state.I = props.I;
              state.c = props.c;
              state.presetId = null;
              iInput.value = formatNum(props.I * 1e8, { sigFigs: 4 });
              secFeedback.replaceChildren(
                h('span', { className: 'ltr', dir: 'ltr' }, `I = ${formatNum(props.I * 1e8)} cm⁴ , c = ${formatNum(props.c * 1e3)} mm`)
              );
              updateAll();
            } catch {
              secFeedback.textContent = 'מידות חתך לא תקינות — יש לוודא ערכים חיוביים ותואמים גיאומטרית.';
            }
          },
        },
        bidiNodes('חשב והחל I לחתך')
      );

      secContainer.appendChild(
        h('div', { className: 'ml-beam-subpanel' }, [
          h('div', { style: { marginBottom: '0.45rem' } }, [typeSel]),
          inputsGrid,
          applyBtn,
          secFeedback,
        ])
      );
      if (focusTypeSel) typeSel.focus();
    }

    const secToggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs',
        'aria-controls': 'beam-section-calc',
        'aria-expanded': state.sectionCalcOpen ? 'true' : 'false',
        onClick: () => {
          state.sectionCalcOpen = !state.sectionCalcOpen;
          secToggleBtn.setAttribute('aria-expanded', state.sectionCalcOpen ? 'true' : 'false');
          secToggleBtn.replaceChildren(
            ...bidiNodes(state.sectionCalcOpen ? 'סגור מחשבון חתך' : 'מחשבון I לחתך (מלבן / I / עגול)')
          );
          renderSectionCalc();
        },
      },
      bidiNodes(state.sectionCalcOpen ? 'סגור מחשבון חתך' : 'מחשבון I לחתך (מלבן / I / עגול)')
    );

    geomCard.appendChild(h('h3', { style: { marginBottom: '0.75rem' } }, bidiNodes('גיאומטריה וקשיחות (L, E, I)')));
    geomCard.appendChild(lenSlider.element);
    geomCard.appendChild(
      h('div', { className: 'ml-field' }, [
        h('div', { className: 'ml-field-head' }, [
          h('label', { htmlFor: 'beam-E-gpa' }, bidiNodes('מודול אלסטיות (E)')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'GPa'),
        ]),
        matBtns,
        eInput,
      ])
    );
    geomCard.appendChild(
      h('div', { className: 'ml-field', style: { marginBottom: '0.35rem' } }, [
        h('div', { className: 'ml-field-head' }, [
          h('label', { htmlFor: 'beam-I-cm4' }, bidiNodes('מומנט אינרציה (I)')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'cm⁴'),
        ]),
        iInput,
      ])
    );
    geomCard.appendChild(secToggleBtn);
    geomCard.appendChild(secContainer);
    renderSectionCalc();

    // ---- Controls: Card B — Supports Editor ----
    const supportsCard = h('div', { className: 'ml-card' });
    const detBadge = h('span', { className: 'ml-badge ml-badge-accent' });
    const supportsList = h('div', { className: 'ml-beam-item-list' });

    const addSupportBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs',
        style: { marginTop: '0.55rem' },
        onClick: () => {
          // Find an unoccupied position
          const candidates = [state.L * 0.5, state.L, 0, state.L * 0.25, state.L * 0.75, state.L / 3, (2 * state.L) / 3];
          let pos = state.L * 0.5;
          for (const c of candidates) {
            if (!state.supports.some((s) => Math.abs(s.x - c) < 1e-3)) {
              pos = Number(c.toFixed(2));
              break;
            }
          }
          state.supports.push({ type: 'roller', x: pos, label: nextSupportLabel(state.supports) });
          state.presetId = null;
          renderSupportsList();
          updateAll();
        },
      },
      '+ הוסף סמך'
    );

    function renderSupportsList(focusIdx = null) {
      clear(supportsList);
      const delBtns = [];
      state.supports.forEach((sup, idx) => {
        const typeSel = h(
          'select',
          {
            className: 'ml-input',
            'aria-label': `סוג סמך ${sup.label}`,
            onChange: () => {
              sup.type = typeSel.value;
              state.presetId = null;
              updateAll();
            },
          },
          [
            h('option', { value: 'pin', selected: sup.type === 'pin' }, isolateBidiString('פרק (Pin)')),
            h('option', { value: 'roller', selected: sup.type === 'roller' }, isolateBidiString('גלגל (Roller)')),
            h('option', { value: 'fixed', selected: sup.type === 'fixed' }, isolateBidiString('ריתום (Fixed)')),
          ]
        );

        const xInp = h('input', {
          type: 'number',
          dir: 'ltr',
          className: 'ml-input ml-input-num',
          style: { width: '5rem' },
          min: 0,
          max: state.L,
          step: 0.25,
          value: sup.x,
          'aria-label': `מיקום x של סמך ${sup.label}`,
          onChange: () => {
            const v = Number(xInp.value);
            if (Number.isFinite(v)) {
              sup.x = clamp(v, 0, state.L);
              xInp.value = String(sup.x);
              state.presetId = null;
              updateAll();
            }
          },
        });

        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-xs ml-btn-danger-ghost',
            'aria-label': `הסר סמך ${sup.label}`,
            title: 'הסר סמך',
            onClick: () => {
              state.supports.splice(idx, 1);
              state.presetId = null;
              renderSupportsList(idx);
              updateAll();
            },
          },
          h('span', { 'aria-hidden': 'true' }, '×')
        );
        delBtns.push(delBtn);

        supportsList.appendChild(
          h('div', { className: 'ml-beam-item-row' }, [
            h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, sup.label),
            typeSel,
            h(
              'span',
              { className: 'ltr', dir: 'ltr', style: { display: 'inline-flex', alignItems: 'center', gap: '0.25rem' } },
              [
                h('span', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)' } }, 'x='),
                xInp,
                h('span', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)' } }, 'm'),
              ]
            ),
            delBtn,
          ])
        );
      });
      if (focusIdx !== null) {
        if (delBtns.length > 0) {
          delBtns[Math.min(focusIdx, delBtns.length - 1)].focus();
        } else {
          addSupportBtn.focus();
        }
      }
    }

    supportsCard.appendChild(
      h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
        h('h3', { style: { marginBottom: 0 } }, 'סמכים'),
        detBadge,
      ])
    );
    supportsCard.appendChild(supportsList);
    supportsCard.appendChild(addSupportBtn);
    renderSupportsList();

    // ---- Controls: Card C — Loads Editor ----
    const loadsCard = h('div', { className: 'ml-card' });
    const loadsList = h('div', { className: 'ml-beam-item-list' });

    const addPointLoadBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs',
        onClick: () => {
          state.loads.push({ type: 'point', x: Number((state.L * 0.5).toFixed(2)), P: 10e3 });
          state.presetId = null;
          renderLoadsList();
          updateAll();
        },
      },
      '+ כוח נקודתי'
    );

    function makeNumMini(val, { min, max, step = 0.5, ariaLabel, onChange }) {
      const inp = h('input', {
        type: 'number',
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '4.8rem', padding: '0.28rem 0.4rem' },
        min,
        max,
        step,
        value: val,
        'aria-label': ariaLabel,
        onChange: () => {
          const v = Number(inp.value);
          if (Number.isFinite(v)) onChange(v, inp);
        },
      });
      return inp;
    }

    function renderLoadsList(focusIdx = null) {
      clear(loadsList);
      if (state.loads.length === 0) {
        loadsList.appendChild(
          h('p', { style: { fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 0 } }, 'אין עומסים מוגדרים — הוסף כוח, עומס מפורס או מומנט.')
        );
        if (focusIdx !== null) addPointLoadBtn.focus();
        return;
      }

      const delBtns = [];
      state.loads.forEach((ld, idx) => {
        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-xs ml-btn-danger-ghost',
            'aria-label': `הסר עומס ${idx + 1}`,
            title: 'הסר עומס',
            onClick: () => {
              state.loads.splice(idx, 1);
              state.presetId = null;
              renderLoadsList(idx);
              updateAll();
            },
          },
          h('span', { 'aria-hidden': 'true' }, '×')
        );
        delBtns.push(delBtn);

        if (ld.type === 'point') {
          const pInp = makeNumMini(Number((ld.P / 1e3).toFixed(3)), {
            step: 1,
            ariaLabel: `עומס ${idx + 1}: כוח נקודתי בקילו-ניוטון`,
            onChange: (v) => {
              ld.P = v * 1e3;
              state.presetId = null;
              updateAll();
            },
          });
          const xInp = makeNumMini(ld.x, {
            min: 0,
            max: state.L,
            step: 0.25,
            ariaLabel: `עומס ${idx + 1}: מיקום כוח נקודתי במטרים`,
            onChange: (v, el) => {
              ld.x = clamp(v, 0, state.L);
              el.value = String(ld.x);
              state.presetId = null;
              updateAll();
            },
          });
          loadsList.appendChild(
            h('div', { className: 'ml-beam-load-card' }, [
              h('div', { className: 'ml-beam-load-head' }, [
                h('span', { className: 'ml-badge', style: { color: 'var(--series-2)' } }, ['כוח נקודתי ', mathInline('+↓')]),
                delBtn,
              ]),
              h('div', { className: 'ml-beam-load-fields' }, [
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'P [kN]'), pInp]),
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'x [m]'), xInp]),
              ]),
            ])
          );
        } else if (ld.type === 'moment') {
          const mInp = makeNumMini(Number((ld.M / 1e3).toFixed(3)), {
            step: 1,
            ariaLabel: `עומס ${idx + 1}: מומנט מרוכז בקילו-ניוטון מטר`,
            onChange: (v) => {
              ld.M = v * 1e3;
              state.presetId = null;
              updateAll();
            },
          });
          const xInp = makeNumMini(ld.x, {
            min: 0,
            max: state.L,
            step: 0.25,
            ariaLabel: `עומס ${idx + 1}: מיקום מומנט מרוכז במטרים`,
            onChange: (v, el) => {
              ld.x = clamp(v, 0, state.L);
              el.value = String(ld.x);
              state.presetId = null;
              updateAll();
            },
          });
          loadsList.appendChild(
            h('div', { className: 'ml-beam-load-card' }, [
              h('div', { className: 'ml-beam-load-head' }, [
                h('span', { className: 'ml-badge', style: { color: 'var(--series-4)' } }, ['מומנט מרוכז ', mathInline('+↻')]),
                delBtn,
              ]),
              h('div', { className: 'ml-beam-load-fields' }, [
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'M₀ [kN·m]'), mInp]),
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'x [m]'), xInp]),
              ]),
            ])
          );
        } else if (ld.type === 'distributed') {
          const q1Inp = makeNumMini(Number((ld.q1 / 1e3).toFixed(3)), {
            step: 1,
            ariaLabel: `עומס ${idx + 1}: עומס מפורס התחלתי q1 בקילו-ניוטון למטר`,
            onChange: (v) => {
              ld.q1 = v * 1e3;
              state.presetId = null;
              updateAll();
            },
          });
          const q2Inp = makeNumMini(Number(((ld.q2 ?? ld.q1) / 1e3).toFixed(3)), {
            step: 1,
            ariaLabel: `עומס ${idx + 1}: עומס מפורס סופי q2 בקילו-ניוטון למטר`,
            onChange: (v) => {
              ld.q2 = v * 1e3;
              state.presetId = null;
              updateAll();
            },
          });
          const x1Inp = makeNumMini(ld.x1, {
            min: 0,
            max: state.L,
            step: 0.25,
            ariaLabel: `עומס ${idx + 1}: תחילת עומס מפורס x1 במטרים`,
            onChange: (v, el) => {
              ld.x1 = clamp(v, 0, state.L);
              el.value = String(ld.x1);
              state.presetId = null;
              updateAll();
            },
          });
          const x2Inp = makeNumMini(ld.x2, {
            min: 0,
            max: state.L,
            step: 0.25,
            ariaLabel: `עומס ${idx + 1}: סוף עומס מפורס x2 במטרים`,
            onChange: (v, el) => {
              ld.x2 = clamp(v, 0, state.L);
              el.value = String(ld.x2);
              state.presetId = null;
              updateAll();
            },
          });
          loadsList.appendChild(
            h('div', { className: 'ml-beam-load-card' }, [
              h('div', { className: 'ml-beam-load-head' }, [
                h('span', { className: 'ml-badge', style: { color: 'var(--series-1)' } }, ['עומס מפורס ', mathInline('+↓')]),
                delBtn,
              ]),
              h('div', { className: 'ml-beam-load-fields' }, [
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'q₁ [kN/m]'), q1Inp]),
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'q₂ [kN/m]'), q2Inp]),
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'x₁ [m]'), x1Inp]),
                h('label', { className: 'ml-beam-mini-lbl' }, [h('span', { className: 'ltr', dir: 'ltr' }, 'x₂ [m]'), x2Inp]),
              ]),
            ])
          );
        }
      });
      if (focusIdx !== null && delBtns.length > 0) {
        delBtns[Math.min(focusIdx, delBtns.length - 1)].focus();
      }
    }

    loadsCard.appendChild(
      h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
        h('h3', { style: { marginBottom: 0 } }, 'עומסים'),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-xs ml-btn-ghost',
            'aria-label': 'נקה את כל העומסים',
            onClick: () => {
              state.loads = [];
              state.presetId = null;
              renderLoadsList(0);
              updateAll();
            },
          },
          'נקה'
        ),
      ])
    );
    loadsCard.appendChild(loadsList);
    loadsCard.appendChild(
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.65rem' } }, [
        addPointLoadBtn,
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-xs',
            onClick: () => {
              state.loads.push({ type: 'distributed', x1: 0, x2: state.L, q1: 8e3, q2: 8e3 });
              state.presetId = null;
              renderLoadsList();
              updateAll();
            },
          },
          '+ עומס מפורס'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-xs',
            onClick: () => {
              state.loads.push({ type: 'moment', x: Number((state.L * 0.5).toFixed(2)), M: 12e3 });
              state.presetId = null;
              renderLoadsList();
              updateAll();
            },
          },
          '+ מומנט מרוכז'
        ),
      ])
    );
    renderLoadsList();

    controlsCol.appendChild(geomCard);
    controlsCol.appendChild(supportsCard);
    controlsCol.appendChild(loadsCard);

    // ---- Visualization Panel ----
    const fbdToggle = h('input', {
      type: 'checkbox',
      id: 'beam-toggle-fbd',
      checked: state.showReactions,
      onChange: () => {
        state.showReactions = fbdToggle.checked;
        updateVisualsOnly();
      },
    });
    fbdToggle.checked = state.showReactions;
    const deflToggle = h('input', {
      type: 'checkbox',
      id: 'beam-toggle-defl',
      checked: state.showDeflected,
      onChange: () => {
        state.showDeflected = deflToggle.checked;
        updateVisualsOnly();
      },
    });
    deflToggle.checked = state.showDeflected;
    const layoutToggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-xs ml-no-print ml-beam-layout-toggle',
        'aria-pressed': String(!state.stackedLayout),
        onClick: () => {
          state.stackedLayout = !state.stackedLayout;
          diagramsGrid.className = state.stackedLayout ? 'ml-beam-diagrams-stack' : 'ml-grid-2';
          layoutToggleBtn.setAttribute('aria-pressed', String(!state.stackedLayout));
          for (const p of activePlots) p.render();
        },
      },
      bidiNodes('תצוגת רשת 2×2')
    );

    const schematicCard = h('div', { className: 'ml-card', style: { padding: '0.9rem 1rem' } }, [
      h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
        h('h3', { style: { marginBottom: 0 } }, 'תרשים גוף חופשי (דג״ח) ועומסים'),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', fontSize: 'var(--text-xs)' } }, [
          h('label', { htmlFor: 'beam-toggle-fbd', style: { display: 'inline-flex', gap: '0.3rem', alignItems: 'center', cursor: 'pointer' } }, [fbdToggle, 'תגובות סמכים']),
          h('label', { htmlFor: 'beam-toggle-defl', style: { display: 'inline-flex', gap: '0.3rem', alignItems: 'center', cursor: 'pointer' } }, [deflToggle, 'קו שקיעה מוגזם']),
        ]),
      ]),
      schematicWrap,
    ]);

    const probeCard = h('div', { className: 'ml-card', style: { padding: '0.85rem 1rem' } }, [
      h('div', { className: 'ml-card-header', style: { marginBottom: '0.4rem' } }, [
        h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'סורק חתך מסונכרן לאורך הקורה'),
        layoutToggleBtn,
      ]),
      probeFieldEl,
      probeReadout,
    ]);

    diagramsGrid.appendChild(h('div', { className: 'ml-plot-card' }, [canvasV]));
    diagramsGrid.appendChild(h('div', { className: 'ml-plot-card' }, [canvasM]));
    diagramsGrid.appendChild(h('div', { className: 'ml-plot-card' }, [canvasTheta]));
    diagramsGrid.appendChild(h('div', { className: 'ml-plot-card' }, [canvasW]));

    visualCol.appendChild(errorBox);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(schematicCard);
    visualCol.appendChild(probeCard);
    visualCol.appendChild(diagramsGrid);

    solverWrap.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    // ---- Rendering engine for visuals ----
    let cachedResult = null;
    let cachedSampled = null;

    function updateVisualsOnly(fromHover = false) {
      if (!cachedResult) return;
      const { solution } = cachedResult;
      const theme = getPlotTheme();

      // Update SVG schematic
      clear(schematicWrap);
      schematicWrap.appendChild(
        renderBeamSchematic(state, solution, {
          showReactions: state.showReactions,
          showDeflected: state.showDeflected,
          probeX: solution ? state.probeX : null,
        })
      );

      if (!solution || !cachedSampled) return;

      // Update probe readout bar
      const px = clamp(state.probeX, 0, state.L);
      const stR = solution.evaluateAt(px, px >= state.L - 1e-9 ? 'left' : 'right');
      const stL = solution.evaluateAt(px, px <= 1e-9 ? 'right' : 'left');
      const vJump = Math.abs(stR.V - stL.V) > 1e-3;
      const mJump = Math.abs(stR.M - stL.M) > 1e-3;

      const vText = vJump
        ? `${formatNum(stL.V / 1e3, { sigFigs: 3 })} → ${formatNum(stR.V / 1e3, { sigFigs: 3 })} kN`
        : `${formatNum(stR.V / 1e3, { sigFigs: 4 })} kN`;
      const mText = mJump
        ? `${formatNum(stL.M / 1e3, { sigFigs: 3 })} → ${formatNum(stR.M / 1e3, { sigFigs: 3 })} kN·m`
        : `${formatNum(stR.M / 1e3, { sigFigs: 4 })} kN·m`;

      probeReadout.replaceChildren(
        h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, `x = ${formatNum(px, { sigFigs: 4 })} m`),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `V = ${vText}`),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `M = ${mText}`),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `θ = ${formatNum(stR.theta * 1e3, { sigFigs: 4 })} mrad`),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `w = ${formatNum(stR.w * 1e3, { sigFigs: 4 })} mm`)
      );

      const supportVLines = solution.supports.map((s) => ({
        x: s.x,
        color: theme.zeroLine,
        dash: [3, 4],
        width: 1,
        label: s.label,
      }));
      const probeVLine = {
        x: px,
        color: theme.series[5],
        dash: [4, 3],
        width: 1.4,
      };
      const vLines = [...supportVLines, probeVLine];
      const commonPad = { left: 66, right: 20 };
      const plotH = state.stackedLayout ? 205 : 225;

      const { xVM, V, M, xSmooth, theta, w } = cachedSampled;
      const VkN = V.map((v) => v / 1e3);
      const MkN = M.map((m) => m / 1e3);
      const thMRad = theta.map((t) => t * 1e3);
      const wMM = w.map((y) => y * 1e3);

      const ex = solution.extrema;

      plotV.setConfig({
        title: 'דיאגרמת כוח גזירה V(x) [kN]',
        xLabel: 'x [m]',
        yLabel: 'V [kN]',
        height: plotH,
        padding: commonPad,
        xMin: 0,
        xMax: state.L,
        includeZeroY: true,
        legend: false,
        vLines,
        onHover: handlePlotHover,
        series: [
          {
            label: 'V(x)',
            x: xVM,
            y: VkN,
            type: 'area',
            color: theme.series[0],
            fillAlpha: 0.2,
            lineWidth: 2.2,
          },
          ...(ex.shearZeros.length > 0
            ? [{ x: ex.shearZeros, y: ex.shearZeros.map(() => 0), type: 'scatter', marker: 'ring', markerSize: 4.5, color: theme.series[1] }]
            : []),
        ],
        annotations: [
          {
            x: ex.maxAbsV.x,
            y: ex.maxAbsV.value / 1e3,
            text: `|V|_max=${formatNum(ex.maxAbsV.value / 1e3, { sigFigs: 3 })}`,
            color: theme.series[0],
            align: ex.maxAbsV.x > state.L * 0.7 ? 'right' : 'left',
            dx: ex.maxAbsV.x > state.L * 0.7 ? -6 : 6,
          },
        ],
      });

      plotM.setConfig({
        title: 'דיאגרמת מומנט כפיפה M(x) [kN·m]',
        xLabel: 'x [m]',
        yLabel: 'M [kN·m]',
        height: plotH,
        padding: commonPad,
        xMin: 0,
        xMax: state.L,
        includeZeroY: true,
        legend: false,
        vLines,
        onHover: handlePlotHover,
        series: [
          {
            label: 'M(x)',
            x: xVM,
            y: MkN,
            type: 'area',
            color: theme.series[1],
            fillAlpha: 0.2,
            lineWidth: 2.2,
          },
          {
            x: [ex.maxAbsM.x],
            y: [ex.maxAbsM.value / 1e3],
            type: 'scatter',
            marker: 'circle',
            markerSize: 4.5,
            color: theme.series[1],
          },
        ],
        annotations: [
          {
            x: ex.maxAbsM.x,
            y: ex.maxAbsM.value / 1e3,
            text: `M_ext=${formatNum(ex.maxAbsM.value / 1e3, { sigFigs: 3 })}`,
            color: theme.series[1],
            align: ex.maxAbsM.x > state.L * 0.7 ? 'right' : 'left',
            dx: ex.maxAbsM.x > state.L * 0.7 ? -6 : 6,
          },
        ],
      });

      plotTheta.setConfig({
        title: 'דיאגרמת שיפוע θ(x) = w′(x) [mrad]',
        xLabel: 'x [m]',
        yLabel: 'θ [mrad]',
        height: plotH,
        padding: commonPad,
        xMin: 0,
        xMax: state.L,
        includeZeroY: true,
        legend: false,
        vLines,
        onHover: handlePlotHover,
        series: [
          {
            label: 'θ(x)',
            x: xSmooth,
            y: thMRad,
            type: 'line',
            color: theme.series[2],
            lineWidth: 2.2,
          },
        ],
        annotations: [
          {
            x: ex.maxAbsSlope.x,
            y: ex.maxAbsSlope.value * 1e3,
            text: `θ_ext=${formatNum(ex.maxAbsSlope.value * 1e3, { sigFigs: 3 })}`,
            color: theme.series[2],
            align: ex.maxAbsSlope.x > state.L * 0.7 ? 'right' : 'left',
            dx: ex.maxAbsSlope.x > state.L * 0.7 ? -6 : 6,
          },
        ],
      });

      plotW.setConfig({
        title: 'דיאגרמת שקיעה (הקו האלסטי) w(x) [mm]',
        xLabel: 'x [m]',
        yLabel: 'w [mm]',
        height: plotH + 10,
        padding: commonPad,
        xMin: 0,
        xMax: state.L,
        includeZeroY: true,
        legend: false,
        vLines,
        onHover: handlePlotHover,
        series: [
          {
            label: 'w(x)',
            x: xSmooth,
            y: wMM,
            type: 'area',
            color: theme.series[3],
            fillAlpha: 0.16,
            lineWidth: 2.4,
          },
          {
            x: solution.supports.map((s) => s.x),
            y: solution.supports.map(() => 0),
            type: 'scatter',
            marker: 'square',
            markerSize: 4,
            color: theme.axis,
          },
          {
            x: [ex.maxAbsDeflection.x],
            y: [ex.maxAbsDeflection.value * 1e3],
            type: 'scatter',
            marker: 'circle',
            markerSize: 4.5,
            color: theme.series[3],
          },
        ],
        annotations: [
          {
            x: ex.maxAbsDeflection.x,
            y: ex.maxAbsDeflection.value * 1e3,
            text: `w_ext=${formatNum(ex.maxAbsDeflection.value * 1e3, { sigFigs: 3 })} mm`,
            color: theme.series[3],
            align: ex.maxAbsDeflection.x > state.L * 0.7 ? 'right' : 'left',
            dx: ex.maxAbsDeflection.x > state.L * 0.7 ? -6 : 6,
            dy: ex.maxAbsDeflection.value < 0 ? 14 : -6,
          },
        ],
      });

      if (!fromHover) {
        for (const p of presetBtns) {
          const isAct = state.presetId === p.id;
          p.btn.classList.toggle('is-active', isAct);
          p.btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        }
      }
    }

    function updateAll() {
      syncMaterialBtns();
      cachedResult = computeSolution();
      const { solution, error } = cachedResult;

      clear(errorBox);
      if (error || !solution) {
        cachedSampled = null;
        detBadge.className = 'ml-badge ml-badge-warning';
        detBadge.textContent = 'לא יציבה';
        errorBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(error || 'שגיאה בפתרון')));
        kpiStrip.replaceChildren();
        probeReadout.replaceChildren();
        updateVisualsOnly();
        return;
      }

      cachedSampled = sampleBeamDiagrams(solution, 60);

      // Update determinacy badge
      if (solution.indeterminacy === 0) {
        detBadge.className = 'ml-badge ml-badge-success';
        detBadge.textContent = 'מסוימת סטטית';
      } else {
        detBadge.className = 'ml-badge ml-badge-accent';
        detBadge.replaceChildren(...bidiNodes(`בלתי-מסוימת (דרגה ${solution.indeterminacy})`));
      }

      // Build KPI cards
      const cards = [];
      for (const r of solution.reactions) {
        cards.push(kpiCard(`תגובה R_${r.label} (x = ${formatNum(r.x)} m)`, formatNum(r.Ry / 1e3, { sigFigs: 4 }), 'kN'));
        if (r.type === 'fixed') {
          cards.push(kpiCard(`מומנט ריתום M_${r.label}`, formatNum(r.Mr / 1e3, { sigFigs: 4 }), 'kN·m'));
        }
      }
      const ex = solution.extrema;
      cards.push(kpiCard(`גזירה מרבית |V|_max (x = ${formatNum(ex.maxAbsV.x)} m)`, formatNum(ex.maxAbsV.value / 1e3, { sigFigs: 4 }), 'kN'));
      cards.push(kpiCard(`מומנט קיצוני M_ext (x = ${formatNum(ex.maxAbsM.x)} m)`, formatNum(ex.maxAbsM.value / 1e3, { sigFigs: 4 }), 'kN·m'));
      cards.push(kpiCard(`שיפוע קיצוני θ_ext (x = ${formatNum(ex.maxAbsSlope.x)} m)`, formatNum(ex.maxAbsSlope.value * 1e3, { sigFigs: 4 }), 'mrad'));
      cards.push(kpiCard(`שקיעה קיצונית w_ext (x = ${formatNum(ex.maxAbsDeflection.x)} m)`, formatNum(ex.maxAbsDeflection.value * 1e3, { sigFigs: 4 }), 'mm'));
      if (state.c && state.c > 0) {
        const sigmaMPa = maxBendingStress(ex.maxAbsM.value, state.I, state.c) / 1e6;
        cards.push(kpiCard('מאמץ כפיפה מרבי σ_max', formatNum(sigmaMPa, { sigFigs: 4 }), 'MPa'));
      }
      kpiStrip.replaceChildren(...cards);

      updateVisualsOnly();
    }

    updateAll();
    return solverWrap;
  }

  function renderSolverTabIntoBody(opts) {
    clear(body);
    body.appendChild(renderSolverTab(opts));
  }

  // ---------- Step-by-step Hebrew Derivation Tab ----------
  function renderStepsTab() {
    destroyPlots();
    const { solution, error } = computeSolution();
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    if (error || !solution) {
      wrap.appendChild(
        h('div', { className: 'ml-card' }, [
          h('h2', { className: 'sr-only' }, 'פתרון צעד-אחר-צעד — שגיאה בהגדרת הקורה'),
          h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(error || 'יש להגדיר קורה יציבה במעבדה לפני הצגת הפתרון.')),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-btn-primary',
              style: { marginTop: '0.75rem' },
              onClick: () => tabBar.select('solver'),
            },
            'חזור למעבדה האינטראקטיבית'
          ),
        ])
      );
      return wrap;
    }

    const steps = buildBeamSteps(solution);
    wrap.appendChild(
      h('div', { className: 'ml-card' }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('div', {}, [
            h('h2', { style: { marginBottom: '0.15rem' } }, 'פתרון מלא צעד-אחר-צעד עבור הקורה הנוכחית'),
            h('p', { style: { marginBottom: 0, fontSize: 'var(--text-sm)' } }, 'השלבים מתעדכנים אוטומטית לפי הסמכים, העומסים והקשיחות שהגדרת במעבדה האינטראקטיבית.'),
          ]),
          h('div', { style: { display: 'flex', gap: '0.5rem' }, className: 'ml-no-print' }, [
            h(
              'button',
              { type: 'button', className: 'ml-btn', onClick: () => tabBar.select('solver') },
              'ערוך קורה במעבדה'
            ),
          ]),
        ]),
        h('div', { className: 'ml-plot-card', style: { marginTop: '0.5rem' } }, [
          renderBeamSchematic(state, solution, { showReactions: true, showDeflected: true }),
        ]),
      ])
    );

    wrap.appendChild(createStepsView(steps));
    return wrap;
  }

  // ---------- Tab Router ----------
  function renderTab(tabId) {
    activeTab = tabId;
    body.setAttribute('aria-labelledby', `beams-tab-${tabId}`);
    destroyPlots();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderBeamsTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'beams',
          generateProblems: generateBeamProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'beams-tab',
    panelId: 'beams-tabpanel',
    ariaLabel: 'לשוניות מודול קורות וכפיפה',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyPlots();
  };
}
