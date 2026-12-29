/**
 * Module 6 (Linear Algebra — אלגברה לינארית)
 * Complete interactive engineering study module:
 * - Tab 1: Theory & Derivations (Gaussian Elimination / RREF & 4 Fundamental Subspaces,
 *          Eigen-decomposition / Spectral Theorem / Normal Modes, SVD & Eckart-Young & A+,
 *          2x2 Geometric Linear Transformations)
 * - Tab 2: Interactive Lab with 4 cohesive sub-labs:
 *          (a) Gaussian Elimination / RREF Step-by-Step Scrubber & 4 Subspaces
 *          (b) Eigen-decomposition & Diagonalization (2x2 / 3x3 / 4x4, Complex Plane + 2D Eigenvectors)
 *          (c) SVD Factorization (A = UΣVᵀ), Eckart-Young Rank-k Compression & Pseudoinverse A⁺
 *          (d) 2×2 Linear Transformation Animation (Direct Homotopy I→A & 3-Stage SVD Vᵀ→Σ→U)
 * - Tab 3: Live Hebrew step-by-step derivation synced to the active sub-lab
 * - Tab 4: 10 deterministic seeded practice problems with checked answers & full Hebrew solutions
 */

import { matClone, matCreate, matVecMul } from '../../core/linalg.js';
import {
  ELIMINATION_PRESETS,
  EIGEN_PRESETS,
  SVD_PRESETS,
  TRANSFORM_2X2_PRESETS,
  solveEliminationSystem,
  eigenDecompose,
  computeSVD,
  lowRankApprox,
  analyzeTransform2x2,
  interpolateTransform2x2,
  sampleTransformGeometry2x2,
  buildEliminationSteps,
  buildEigenSteps,
  buildSvdSteps,
  buildTransform2x2Steps,
  fmtVal,
  formatComplexVal,
  formatVectorAscii,
  formatComplexVectorAscii,
} from '../../core/linalg-module.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { AnimationLoop, prefersReducedMotion } from '../../plot/animation.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, mathBlock, kpiCard, bidiNodes, hasHebrew } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { renderLinalgTheory } from './theory.js';
import {
  renderSubspacesSvg,
  renderSvdSummarySvg,
  renderTransformSummarySvg,
} from './schematic.js';
import { generateLinalgProblems } from './practice.js';

// ============================================================================
// Reusable pure-DOM UI helpers for matrices & canvas vector arrows
// ============================================================================

function resizeMatrix(A, newRows, newCols) {
  const out = matCreate(newRows, newCols, 0);
  for (let i = 0; i < newRows; i++) {
    for (let j = 0; j < newCols; j++) {
      if (i < A.length && j < A[0].length) out[i][j] = A[i][j];
      else out[i][j] = i === j ? 1 : 0;
    }
  }
  return out;
}

function resizeVector(v, newLen) {
  const out = new Array(newLen).fill(0);
  for (let i = 0; i < newLen; i++) {
    out[i] = i < v.length ? v[i] : 0;
  }
  return out;
}

/**
 * Render an interactive editable LTR numeric grid for matrix A (and optional augmented column b).
 */
function buildMatrixEditor({ A, b = null, onChange }) {
  const rows = A.length;
  const cols = A[0].length;
  const totalCols = b ? cols + 1 : cols;
  const grid = h('div', {
    className: 'ml-la-mat-editor',
    dir: 'ltr',
    style: { gridTemplateColumns: `repeat(${totalCols}, auto)` },
    role: 'group',
    'aria-label': b ? 'עריכת מטריצה מורחבת A ווקטור b' : 'עריכת איברי המטריצה A',
  });

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const inp = h('input', {
        type: 'number',
        dir: 'ltr',
        inputmode: 'decimal',
        step: 'any',
        className: 'ml-input ml-la-mat-cell',
        value: A[i][j],
        'aria-label': `איבר A בשורה ${i + 1}, עמודה ${j + 1}`,
        onChange: () => {
          const val = Number(inp.value);
          if (Number.isFinite(val)) {
            A[i][j] = val;
            onChange();
          }
        },
      });
      grid.appendChild(inp);
    }
    if (b) {
      const bInp = h('input', {
        type: 'number',
        dir: 'ltr',
        inputmode: 'decimal',
        step: 'any',
        className: 'ml-input ml-la-mat-cell is-rhs',
        value: b[i],
        'aria-label': `איבר וקטור b בשורה ${i + 1}`,
        onChange: () => {
          const val = Number(bInp.value);
          if (Number.isFinite(val)) {
            b[i] = val;
            onChange();
          }
        },
      });
      grid.appendChild(bInp);
    }
  }
  return h('div', { className: 'ml-la-mat-scroll' }, [grid]);
}

/**
 * Render a clean LTR bracketed HTML matrix with optional pivot/row highlights & augmented divider.
 */
function renderMatrixBox(M, { sigFigs = 3, splitCol = null, highlightRows = [], pivotCell = null, isComplex = false } = {}) {
  const rowSet = new Set(highlightRows);
  const tbody = h('tbody');
  for (let i = 0; i < M.length; i++) {
    const tr = h('tr', { className: rowSet.has(i) ? 'is-row-active' : '' });
    for (let j = 0; j < M[i].length; j++) {
      const isPiv = pivotCell && pivotCell.row === i && pivotCell.col === j;
      const cls = [];
      if (splitCol !== null && j === splitCol) cls.push('is-rhs-sep');
      if (isPiv) cls.push('is-pivot');
      const txt = isComplex ? formatComplexVal(M[i][j], sigFigs) : fmtVal(M[i][j], sigFigs);
      tr.appendChild(h('td', { className: cls.join(' ') }, txt));
    }
    tbody.appendChild(tr);
  }
  return h('div', { className: 'ml-la-mat-box', dir: 'ltr' }, [h('table', { className: 'ml-la-mat-table', role: 'presentation' }, [tbody])]);
}

function renderMatrixCard(title, M, opts = {}) {
  const isHe = hasHebrew(title);
  return h('div', { className: 'ml-la-mat-card' }, [
    h(
      'div',
      {
        className: `ml-la-mat-card-title${isHe ? '' : ' ltr'}`,
        dir: isHe ? 'rtl' : 'ltr',
      },
      bidiNodes(title)
    ),
    renderMatrixBox(M, opts),
  ]);
}

/**
 * Draw a labeled arrow on a CanvasPlot2D overlay.
 */
function drawCanvasArrow(ctx, sx, sy, x0, y0, x1, y1, { color, width = 2.5, head = 9, dash = null, label = '', theme = null, rect = null } = {}) {
  const px0 = sx(x0);
  const py0 = sy(y0);
  const px1 = sx(x1);
  const py1 = sy(y1);
  if (!Number.isFinite(px0) || !Number.isFinite(py0) || !Number.isFinite(px1) || !Number.isFinite(py1)) return;
  const dist = Math.hypot(px1 - px0, py1 - py0);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(px0, py0);
  ctx.lineTo(px1, py1);
  ctx.stroke();

  if (dist > 4) {
    const ang = Math.atan2(py1 - py0, px1 - px0);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px1 - head * Math.cos(ang - Math.PI / 6), py1 - head * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(px1 - head * Math.cos(ang + Math.PI / 6), py1 - head * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  if (label && dist > 6) {
    ctx.direction = 'ltr';
    ctx.font = `700 11px ${theme ? theme.fontMono : 'monospace'}`;
    const tw = ctx.measureText(label).width;
    let lx = px1 + 6;
    let ly = py1 - 4;
    if (rect) {
      if (lx + tw > rect.right - 4) lx = Math.max(rect.left + 4, px1 - tw - 6);
      if (lx < rect.left + 4) lx = rect.left + 4;
      if (ly < rect.top + 14) ly = Math.min(rect.bottom - 4, py1 + 14);
      if (ly > rect.bottom - 4) ly = rect.bottom - 4;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, lx, ly);
  }
  ctx.restore();
}

// ============================================================================
// MAIN MODULE MOUNT
// ============================================================================

export function mountLinalg(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';

  const subLabs = [
    { id: 'elimination', label: 'דירוג גאוס ו-RREF' },
    { id: 'eigen', label: 'פירוק עצמי ולכסון' },
    { id: 'svd', label: 'פירוק SVD וקירוב' },
    { id: 'transform', label: 'אנימציית העתקה 2×2' },
  ];
  let activeSubLab = 'elimination';

  const state = {
    elimination: {
      presetId: 'unique-3x3',
      A: matClone(ELIMINATION_PRESETS[0].A),
      b: ELIMINATION_PRESETS[0].b.slice(),
      augmented: true,
      mode: 'rref', // 'rref' | 'ref'
      partialPivoting: true,
      stepIdx: 0,
    },
    eigen: {
      presetId: 'sym-2x2',
      A: matClone(EIGEN_PRESETS[0].A),
    },
    svd: {
      presetId: 'rotated-diag-2x2',
      A: matClone(SVD_PRESETS[0].A),
      approxK: 1,
    },
    transform: {
      presetId: 'shear',
      A: matClone(TRANSFORM_2X2_PRESETS[0].A),
      probe: TRANSFORM_2X2_PRESETS[0].probe.slice(),
      animMode: 'direct', // 'direct' | 'svd'
      t: 1.0,
      speed: 1.0,
      showGrid: true,
      showCircle: true,
      showEigen: true,
      showSvdAxes: true,
      showProbe: true,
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

  // Module header card
  const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes('מודול 06')),
        h('h1', { style: { marginBottom: '0.2rem' } }, 'אלגברה לינארית'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, bidiNodes('מודול מלא • דירוג גאוס, פירוק עצמי, SVD ואנימציה 2×2')),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('מעבדה אינטראקטיבית לדירוג מטריצות צעד-אחר-צעד (REF/RREF) וארבעת תתי-המרחבים היסודיים, פירוק עצמי ולכסון (ממשי, מרוכב ופגום), פירוק לערכים סינגולריים (SVD) וקירוב אקרט–יאנג, ואנימציה חיה של העתקות לינאריות 2×2.')
    ),
  ]);

  const body = h('div', { id: 'la-tabpanel', role: 'tabpanel', 'aria-labelledby': `la-tab-${activeTab}` });

  // =========================================================================
  // SUB-LAB 1: GAUSSIAN ELIMINATION / RREF & FOUR FUNDAMENTAL SUBSPACES
  // =========================================================================
  function renderEliminationSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.elimination;

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('דירוג גאוס ו-RREF')));

    // Presets card
    const presetRow = h('div', { className: 'ml-la-presets', role: 'group', 'aria-label': 'דוגמאות מוכנות לדירוג גאוס ופתרון מערכות' });
    for (const pr of ELIMINATION_PRESETS) {
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              st.A = matClone(pr.A);
              st.b = pr.b.slice();
              st.augmented = pr.augmented;
              st.stepIdx = 0;
              renderEliminationSubLab(host);
            },
          },
          bidiNodes(pr.shortName)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'דוגמאות מוכנות לדירוג גאוס ופתרון מערכות'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `${st.A.length}×${st.A[0].length}${st.augmented ? ' [A|b]' : ''}`),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const statusBanner = h('div', { className: 'ml-la-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const scrubberHost = h('div', { className: 'ml-la-step-card' });
    const solutionHost = h('div', { className: 'ml-card' });
    const subspacesHost = h('div', { className: 'ml-card' });

    // Dimension selector buttons
    const dims = [[2, 2], [2, 3], [3, 3], [3, 4], [4, 4]];
    const dimRow = h('div', { className: 'ml-la-mode-row', role: 'group', 'aria-label': 'ממדי המטריצה A' });
    for (const [dr, dc] of dims) {
      const isCur = st.A.length === dr && st.A[0].length === dc;
      dimRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-btn-xs ltr${isCur ? ' ml-btn-primary' : ''}`,
            dir: 'ltr',
            'aria-pressed': isCur ? 'true' : 'false',
            onClick: () => {
              st.presetId = 'custom';
              st.A = resizeMatrix(st.A, dr, dc);
              st.b = resizeVector(st.b, dr);
              st.stepIdx = 0;
              renderEliminationSubLab(host);
            },
          },
          `${dr}×${dc}`
        )
      );
    }

    // Mode toggle (RREF vs REF)
    const modeRow = h('div', { className: 'ml-la-mode-row', role: 'group', 'aria-label': 'צורת יעד לדירוג' }, [
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-la-btn-xs${st.mode === 'rref' ? ' ml-btn-primary' : ''}`,
          'aria-pressed': st.mode === 'rref' ? 'true' : 'false',
          onClick: () => {
            st.mode = 'rref';
            st.stepIdx = 0;
            renderEliminationSubLab(host);
          },
        },
        bidiNodes('RREF (גאוס–ז׳ורדן)')
      ),
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-la-btn-xs${st.mode === 'ref' ? ' ml-btn-primary' : ''}`,
          'aria-pressed': st.mode === 'ref' ? 'true' : 'false',
          onClick: () => {
            st.mode = 'ref';
            st.stepIdx = 0;
            renderEliminationSubLab(host);
          },
        },
        bidiNodes('REF (דירוג קדמי)')
      ),
    ]);

    const augChk = h('input', {
      type: 'checkbox',
      checked: st.augmented,
      onChange: () => {
        st.augmented = augChk.checked;
        st.stepIdx = 0;
        renderEliminationSubLab(host);
      },
    });
    const pivChk = h('input', {
      type: 'checkbox',
      checked: st.partialPivoting,
      onChange: () => {
        st.partialPivoting = pivChk.checked;
        st.stepIdx = 0;
        update();
      },
    });

    const matEditor = buildMatrixEditor({
      A: st.A,
      b: st.augmented ? st.b : null,
      onChange: () => {
        st.presetId = 'custom';
        st.stepIdx = 0;
        update();
      },
    });

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, 'עריכת מטריצה ושיטת דירוג'),
        h('div', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: '0.3rem' } }, bidiNodes('ממדי המטריצה A:')),
        dimRow,
        h('div', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: '0.3rem' } }, 'צורת יעד:'),
        modeRow,
        h('div', { className: 'ml-la-check-row', style: { marginBottom: '0.75rem' } }, [
          h('label', { className: 'ml-la-check-lbl' }, [augChk, ...bidiNodes('מערכת מורחבת [A | b]')]),
          h('label', { className: 'ml-la-check-lbl' }, [pivChk, ...bidiNodes('בחירת ציר חלקית (Partial Pivoting)')]),
        ]),
        h('div', { style: { marginBottom: '0.35rem', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' } }, bidiNodes(st.augmented ? 'העמודה המסומנת בכחול מימין היא וקטור b:' : 'איברי המטריצה A:')),
        matEditor,
        errBox,
      ])
    );

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(scrubberHost);
    visualCol.appendChild(solutionHost);
    visualCol.appendChild(subspacesHost);
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      try {
        const res = solveEliminationSystem(st.A, {
          b: st.augmented ? st.b : null,
          mode: st.mode,
          partialPivoting: st.partialPivoting,
        });
        const totalSteps = res.elim.steps.length;
        if (st.stepIdx >= totalSteps) st.stepIdx = totalSteps - 1;
        if (st.stepIdx < 0) st.stepIdx = 0;

        const statusClass =
          res.status === 'unique'
            ? 'is-ok'
            : res.status === 'inconsistent'
            ? 'is-danger'
            : res.status === 'infinite'
            ? 'is-warn'
            : '';
        statusBanner.className = `ml-la-status-banner ${statusClass}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(res.statusHe)),
          h('span', { className: 'ltr', dir: 'ltr' }, `rank=${res.rank} , nullity=${res.nullity}`)
        );

        kpiStrip.replaceChildren(
          kpiCard('דרגה rank(A)', String(res.rank)),
          kpiCard('אפסיות dim N(A)', String(res.nullity)),
          res.isSquare
            ? kpiCard('דטרמיננטה det(A)', fmtVal(res.det, 4))
            : kpiCard('אפס שמאלי dim N(Aᵀ)', String(res.leftNullity)),
          kpiCard('פעולות שורה', String(totalSteps - 1))
        );

        // Render interactive step scrubber
        const renderScrubber = () => {
          const curStep = res.elim.steps[st.stepIdx];
          clear(scrubberHost);

          const rangeEl = h('input', {
            type: 'range',
            className: 'ml-range',
            min: 0,
            max: Math.max(0, totalSteps - 1),
            step: 1,
            value: st.stepIdx,
            'aria-label': 'בחירת צעד דירוג',
            onInput: () => {
              st.stepIdx = Number(rangeEl.value);
              renderScrubber();
            },
          });

          const transport = h('div', { className: 'ml-la-transport ml-no-print' }, [
            h('button', {
              type: 'button',
              className: 'ml-btn ml-la-btn-xs',
              disabled: st.stepIdx === 0,
              onClick: () => { st.stepIdx = 0; renderScrubber(); },
            }, [h('span', { 'aria-hidden': 'true' }, '⏭'), ' התחלה']),
            h('button', {
              type: 'button',
              className: 'ml-btn ml-la-btn-xs',
              disabled: st.stepIdx === 0,
              onClick: () => { st.stepIdx = Math.max(0, st.stepIdx - 1); renderScrubber(); },
            }, [h('span', { 'aria-hidden': 'true' }, '→'), ' צעד קודם']),
            h('button', {
              type: 'button',
              className: 'ml-btn ml-btn-primary ml-la-btn-xs',
              disabled: st.stepIdx >= totalSteps - 1,
              onClick: () => { st.stepIdx = Math.min(totalSteps - 1, st.stepIdx + 1); renderScrubber(); },
            }, ['צעד הבא ', h('span', { 'aria-hidden': 'true' }, '←')]),
            h('button', {
              type: 'button',
              className: 'ml-btn ml-la-btn-xs',
              disabled: st.stepIdx >= totalSteps - 1,
              onClick: () => { st.stepIdx = totalSteps - 1; renderScrubber(); },
            }, ['סוף ', h('span', { 'aria-hidden': 'true' }, '⏮')]),
            h('span', { className: 'ml-badge ml-badge-accent', style: { marginInlineStart: 'auto' } }, bidiNodes(`צעד ${st.stepIdx} / ${totalSteps - 1}`)),
          ]);

          scrubberHost.appendChild(
            h('div', { className: 'ml-card-header', style: { marginBottom: '0.2rem' } }, [
              h('h3', { style: { marginBottom: 0 } }, bidiNodes(`סימולטור דירוג שורה-אחר-שורה (${st.mode.toUpperCase()})`)),
              h('span', { className: 'ml-badge ltr', dir: 'ltr' }, curStep.notation),
            ])
          );
          scrubberHost.appendChild(transport);
          scrubberHost.appendChild(rangeEl);
          scrubberHost.appendChild(
            h('div', { style: { fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' } }, bidiNodes(curStep.titleHe))
          );
          scrubberHost.appendChild(
            h('p', { style: { fontSize: 'var(--text-xs)', marginBottom: '0.25rem' } }, bidiNodes(curStep.explanationHe))
          );
          scrubberHost.appendChild(
            h('div', { className: 'ml-la-mat-center' }, [
              renderMatrixBox(curStep.matrix, {
                sigFigs: 3,
                splitCol: res.hasRhs ? res.cols : null,
                highlightRows: curStep.highlightRows,
                pivotCell: curStep.pivotCell,
              }),
            ])
          );
        };
        renderScrubber();

        // Solution & inverse card
        clear(solutionHost);
        solutionHost.appendChild(h('h3', { style: { marginBottom: '0.5rem' } }, 'פתרון המערכת ותוצאה סופית'));
        if (res.hasRhs) {
          if (res.status === 'inconsistent') {
            solutionHost.appendChild(
              h('div', { className: 'ml-feedback is-wrong', style: { marginTop: 0 } },
                bidiNodes(`אין פתרון: בשורה ${res.contradictionRow + 1} של RREF מתקבלת סתירה 0 = ${fmtVal(res.rrefMatrix[res.contradictionRow][res.cols], 4)}.`)
              )
            );
          } else {
            solutionHost.appendChild(mathBlock(res.parametricFormula));
            solutionHost.appendChild(
              h('div', { className: 'ml-la-hint' }, bidiNodes(`בדיקת שארית: ||A·x_p − b||₂ = ${res.residualNorm.toExponential(2)}`))
            );
          }
        } else {
          solutionHost.appendChild(
            h('div', { className: 'ml-la-mat-center' }, [
              renderMatrixBox(res.rrefMatrix, { sigFigs: 3 }),
            ])
          );
        }

        if (res.inverse) {
          solutionHost.appendChild(
            h('div', { style: { marginTop: '0.85rem' } }, [
              renderMatrixCard('המטריצה ההופכית A⁻¹ (קיימת כי det(A) ≠ 0)', res.inverse, { sigFigs: 3 }),
            ])
          );
        }

        // Four Fundamental Subspaces card
        clear(subspacesHost);
        subspacesHost.appendChild(h('h3', { style: { marginBottom: '0.6rem' } }, 'ארבעת תתי-המרחבים היסודיים'));
        const renderBasisCard = (title, dim, vecs) =>
          h('div', { className: 'ml-la-subspace-card' }, [
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
              h('strong', { style: { fontSize: 'var(--text-xs)' } }, bidiNodes(title)),
              h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `dim = ${dim}`),
            ]),
            h(
              'div',
              { className: 'ml-la-vec-list', dir: 'ltr' },
              vecs.length > 0
                ? vecs.map((v) => h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, formatVectorAscii(v, 3)))
                : [h('span', { className: 'ml-badge ltr', dir: 'ltr' }, '{ 0 }')]
            ),
          ]);

        subspacesHost.appendChild(
          h('div', { className: 'ml-la-subspace-grid', style: { marginBottom: '0.85rem' } }, [
            renderBasisCard('מרחב העמודות C(A)', res.rank, res.subspaces.columnSpace),
            renderBasisCard('מרחב השורות C(Aᵀ)', res.rank, res.subspaces.rowSpace),
            renderBasisCard('מרחב האפס N(A)', res.nullity, res.subspaces.nullSpace),
            renderBasisCard('מרחב האפס השמאלי N(Aᵀ)', res.leftNullity, res.subspaces.leftNullSpace),
          ])
        );
        subspacesHost.appendChild(h('div', { className: 'ml-plot-card' }, [renderSubspacesSvg(res)]));
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SUB-LAB 2: EIGEN-DECOMPOSITION & DIAGONALIZATION
  // =========================================================================
  function renderEigenSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.eigen;

    host.appendChild(h('h2', { className: 'sr-only' }, 'פירוק עצמי ולכסון'));

    const presetRow = h('div', { className: 'ml-la-presets', role: 'group', 'aria-label': 'דוגמאות מוכנות לפירוק עצמי ולכסון' });
    for (const pr of EIGEN_PRESETS) {
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              st.A = matClone(pr.A);
              renderEigenSubLab(host);
            },
          },
          bidiNodes(pr.shortName)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, 'דוגמאות מוכנות לפירוק עצמי ולכסון'),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `${st.A.length}×${st.A.length}`),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const statusBanner = h('div', { className: 'ml-la-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const polyBox = h('div');
    const tableCard = h('div', { className: 'ml-card' });
    const factorCard = h('div', { className: 'ml-card' });

    const is2x2 = st.A.length === 2;
    const canvasSpec = h('canvas', { className: 'ml-plot-canvas', height: 290, role: 'img', 'aria-label': 'מפת ערכים עצמיים במישור המרוכב' });
    const plotSpec = new CanvasPlot2D(canvasSpec, {});
    activePlots.push(plotSpec);

    let plotGeo = null;
    let canvasGeo = null;
    if (is2x2) {
      canvasGeo = h('canvas', { className: 'ml-plot-canvas', height: 290, role: 'img', 'aria-label': 'כיוונים עצמיים והעתקת מעגל היחידה במישור 2×2' });
      plotGeo = new CanvasPlot2D(canvasGeo, {});
      activePlots.push(plotGeo);
    }

    const sizeRow = h('div', { className: 'ml-la-mode-row', role: 'group', 'aria-label': 'בחירת גודל מטריצה וסימטריזציה' });
    for (const sz of [2, 3, 4]) {
      sizeRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-btn-xs ltr${st.A.length === sz ? ' ml-btn-primary' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.A.length === sz ? 'true' : 'false',
            onClick: () => {
              st.presetId = 'custom';
              st.A = resizeMatrix(st.A, sz, sz);
              renderEigenSubLab(host);
            },
          },
          `${sz}×${sz}`
        )
      );
    }
    sizeRow.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'ml-btn ml-la-btn-xs',
          title: 'הפוך את המטריצה לסימטרית: (A + Aᵀ)/2',
          onClick: () => {
            const n = st.A.length;
            const sym = matCreate(n, n, 0);
            for (let i = 0; i < n; i++) {
              for (let j = 0; j < n; j++) sym[i][j] = Number((0.5 * (st.A[i][j] + st.A[j][i])).toFixed(3));
            }
            st.presetId = 'custom';
            st.A = sym;
            renderEigenSubLab(host);
          },
        },
        bidiNodes('סימטריזציה (A+Aᵀ)/2')
      )
    );

    const matEditor = buildMatrixEditor({
      A: st.A,
      onChange: () => {
        st.presetId = 'custom';
        update();
      },
    });

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('עריכת מטריצה ריבועית A')),
        sizeRow,
        matEditor,
        h('div', { className: 'ml-la-hint' }, bidiNodes('נסה את [2,1;0,2] הפגומה או מטריצת קשיחות סימטרית.')),
        errBox,
      ])
    );

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(polyBox);
    if (is2x2) {
      visualCol.appendChild(
        h('div', { className: 'ml-la-dual' }, [
          h('div', { className: 'ml-plot-card' }, [canvasSpec]),
          h('div', { className: 'ml-plot-card' }, [canvasGeo]),
        ])
      );
    } else {
      visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasSpec]));
    }
    visualCol.appendChild(tableCard);
    visualCol.appendChild(factorCard);
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      try {
        const res = eigenDecompose(st.A);
        const theme = getPlotTheme();

        let bannerCls = 'is-ok';
        let bannerText = '';
        if (res.defective) {
          bannerCls = 'is-danger';
          bannerText = 'מטריצה פגומה (Defective — אינה לכסינה): קיים ע״ע עם ריבוי גיאומטרי GM < AM';
        } else if (res.symmetric) {
          bannerText = `לכסינה אורתוגונלית מעל ℝ (A = QΛQᵀ) • ${res.definitenessHe}`;
        } else if (res.allReal) {
          bannerText = 'לכסינה מעל ℝ (A = PDP⁻¹) עם ערכים עצמיים ממשיים';
        } else {
          bannerCls = 'is-warn';
          bannerText = 'לכסינה מעל ℂ (קיים זוג ערכים עצמיים צמודים מרוכבים)';
        }
        statusBanner.className = `ml-la-status-banner ${bannerCls}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(bannerText)),
          res.symmetric
            ? h('span', { className: 'ltr', dir: 'ltr' }, 'A = Aᵀ')
            : h('span', {}, 'מטריצה כללית')
        );

        kpiStrip.replaceChildren(
          kpiCard('עקבה tr(A)', fmtVal(res.trace, 4)),
          kpiCard('דטרמיננטה det(A)', fmtVal(res.det, 4)),
          kpiCard('רדיוס ספקטרלי ρ(A)', fmtVal(res.spectralRadius, 4)),
          kpiCard('שארית max ||Av−λv||₂', res.maxEigenpairResidual.toExponential(1))
        );

        polyBox.replaceChildren(mathBlock(`${res.charPolyStr} = 0`));

        // Plot 1: Eigenvalues in the complex plane
        const maxEigR = Math.max(1.4, res.spectralRadius * 1.35);
        const realEigs = res.eigenvalues.filter((z) => Math.abs(z.im) < 1e-9);
        const cpxEigs = res.eigenvalues.filter((z) => Math.abs(z.im) >= 1e-9);
        const specSeries = [];
        if (realEigs.length > 0) {
          specSeries.push({
            label: 'ע״ע ממשיים',
            type: 'scatter',
            marker: 'cross',
            markerSize: 6.5,
            color: theme.series[0],
            x: realEigs.map((z) => z.re),
            y: realEigs.map(() => 0),
          });
        }
        if (cpxEigs.length > 0) {
          specSeries.push({
            label: 'ע״ע מרוכבים',
            type: 'scatter',
            marker: 'cross',
            markerSize: 6.5,
            color: theme.series[1],
            x: cpxEigs.map((z) => z.re),
            y: cpxEigs.map((z) => z.im),
          });
        }

        const annotations = res.eigenspaces.map((es, idx) => ({
          x: es.value.re,
          y: es.value.im,
          text: `λ${idx + 1}=${formatComplexVal(es.value, 3)}${es.algMult > 1 ? ` (×${es.algMult})` : ''}`,
          color: es.isReal ? theme.series[0] : theme.series[1],
        }));

        plotSpec.setConfig({
          title: 'מפת הערכים העצמיים במישור המרוכב (ℂ)',
          xLabel: 'Re(λ)',
          yLabel: 'Im(λ)',
          height: 290,
          equalAspect: true,
          xMin: -maxEigR,
          xMax: maxEigR,
          yMin: -maxEigR,
          yMax: maxEigR,
          circles: [{ cx: 0, cy: 0, r: 1, color: theme.zeroLine, width: 1.2, dash: [4, 4] }],
          series: specSeries,
          annotations,
        });

        // Plot 2 (for 2x2): Unit circle -> ellipse & real eigen-lines + v -> Av
        if (plotGeo) {
          const geom = sampleTransformGeometry2x2(st.A, { circleSamples: 100 });
          let span = 1.6;
          for (const x of geom.ellipse.x) span = Math.max(span, Math.abs(x));
          for (const y of geom.ellipse.y) span = Math.max(span, Math.abs(y));
          span *= 1.25;

          const geoSeries = [
            { label: 'מעגל יחידה', x: geom.unitCircle.x, y: geom.unitCircle.y, color: theme.zeroLine, lineWidth: 1.4, dash: [5, 4] },
            { label: 'תמונה A(S¹)', x: geom.ellipse.x, y: geom.ellipse.y, color: theme.series[0], lineWidth: 2.2 },
          ];

          plotGeo.setConfig({
            title: 'כיוונים עצמיים (Av = λv) והעתקת מעגל היחידה',
            xLabel: 'x',
            yLabel: 'y',
            height: 290,
            equalAspect: true,
            xMin: -span,
            xMax: span,
            yMin: -span,
            yMax: span,
            series: geoSeries,
            customDraw: (ctx, { sx, sy, rect, theme: th }) => {
              let colorIdx = 0;
              for (const pr of res.pairs) {
                if (!pr.isReal) continue;
                const vx = pr.vector[0].re;
                const vy = pr.vector[1].re;
                const lam = pr.value.re;
                const col = colorIdx === 0 ? th.series[1] : th.series[2];
                // Eigen-line through origin
                ctx.save();
                ctx.strokeStyle = col;
                ctx.globalAlpha = 0.35;
                ctx.lineWidth = 1.4;
                ctx.setLineDash([6, 4]);
                ctx.beginPath();
                ctx.moveTo(sx(-vx * span * 1.4), sy(-vy * span * 1.4));
                ctx.lineTo(sx(vx * span * 1.4), sy(vy * span * 1.4));
                ctx.stroke();
                ctx.restore();
                // Unit eigenvector v
                drawCanvasArrow(ctx, sx, sy, 0, 0, vx, vy, { color: col, width: 2.2, label: `v${colorIdx + 1}`, theme: th, rect });
                // Image Av = lam * v
                drawCanvasArrow(ctx, sx, sy, 0, 0, lam * vx, lam * vy, {
                  color: col,
                  width: 3,
                  dash: [4, 3],
                  label: `λ${colorIdx + 1}v${colorIdx + 1}`,
                  theme: th,
                  rect,
                });
                colorIdx++;
              }
            },
          });
        }

        // Eigenspaces table
        clear(tableCard);
        tableCard.appendChild(h('h3', { style: { marginBottom: '0.6rem' } }, 'טבלת ערכים ווקטורים עצמיים'));
        const tbody = h('tbody');
        res.eigenspaces.forEach((es, idx) => {
          const vecText =
            es.vectors.length > 0
              ? es.vectors.map((v) => formatComplexVectorAscii(v, 3)).join(' , ')
              : '—';
          const statusBadge =
            es.geomMult < es.algMult
              ? h('span', { className: 'ml-badge ml-badge-warning' }, bidiNodes('פגום (GM < AM)'))
              : es.isReal
              ? h('span', { className: 'ml-badge ml-badge-success' }, 'ממשי')
              : h('span', { className: 'ml-badge ml-badge-accent' }, 'מרוכב');
          tbody.appendChild(
            h('tr', {}, [
              h('td', { className: 'ltr num', dir: 'ltr' }, `λ${idx + 1} = ${formatComplexVal(es.value, 4)}`),
              h('td', { className: 'ltr num', dir: 'ltr' }, `${es.algMult}`),
              h('td', { className: 'ltr num', dir: 'ltr' }, `${es.geomMult}`),
              h('td', { className: 'ltr num', dir: 'ltr' }, vecText),
              h('td', {}, statusBadge),
            ])
          );
        });
        tableCard.appendChild(
          h('div', { className: 'ml-table-wrap' }, [
            h('table', { className: 'ml-table', 'aria-label': 'טבלת ערכים ווקטורים עצמיים' }, [
              h('thead', {}, [
                h('tr', {}, [
                  h('th', { scope: 'col' }, bidiNodes('ערך עצמי λ')),
                  h('th', { scope: 'col' }, bidiNodes('ריבוי אלגברי AM')),
                  h('th', { scope: 'col' }, bidiNodes('ריבוי גיאומטרי GM')),
                  h('th', { scope: 'col' }, bidiNodes('וקטור/י יחידה עצמיים')),
                  h('th', { scope: 'col' }, bidiNodes('סיווג')),
                ]),
              ]),
              tbody,
            ]),
          ])
        );

        // Diagonalization matrices P, D, P^-1
        clear(factorCard);
        factorCard.appendChild(
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
            h('h3', { style: { marginBottom: 0 } }, bidiNodes(res.symmetric ? 'פירוק ספקטרלי אורתוגונלי A = QΛQᵀ' : 'לכסון A = PDP⁻¹')),
            res.diagonalizable
              ? h('span', { className: 'ml-badge ml-badge-success ltr', dir: 'ltr' }, `||A − ${res.symmetric ? 'QΛQᵀ' : 'PDP⁻¹'}||_F = ${res.reconstructionError.toExponential(2)}`)
              : h('span', { className: 'ml-badge ml-badge-warning' }, 'לא לכסינה'),
          ])
        );
        if (res.diagonalizable && res.P && res.D && res.PInv) {
          const isComplex = !res.allReal;
          factorCard.appendChild(
            h('div', { className: 'ml-la-tri' }, [
              renderMatrixCard(res.symmetric ? 'Q (אורתוגונלית)' : 'P (וקטורים עצמיים)', res.P, { sigFigs: 3, isComplex }),
              renderMatrixCard(res.symmetric ? 'Λ (אלכסונית)' : 'D (אלכסונית)', res.D, { sigFigs: 3, isComplex }),
              renderMatrixCard(res.symmetric ? 'Qᵀ = Q⁻¹' : 'P⁻¹', res.PInv, { sigFigs: 3, isComplex }),
            ])
          );
        } else {
          factorCard.appendChild(
            h('p', { style: { marginBottom: 0 } }, bidiNodes('מאחר שסכום הריבויים הגיאומטריים קטן מממד המטריצה, לא קיים בסיס מלא של וקטורים עצמיים. עבור לתת-מעבדת SVD לפירוק אורתוגונלי הקיים תמיד!'))
          );
        }
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SUB-LAB 3: SVD FACTORIZATION, ECKART-YOUNG LOW-RANK & PSEUDOINVERSE
  // =========================================================================
  function renderSvdSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.svd;

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('פירוק SVD וקירוב')));

    const presetRow = h('div', { className: 'ml-la-presets', role: 'group', 'aria-label': 'דוגמאות מוכנות לפירוק SVD' });
    for (const pr of SVD_PRESETS) {
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              st.A = matClone(pr.A);
              st.approxK = 1;
              renderSvdSubLab(host);
            },
          },
          bidiNodes(pr.shortName)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('דוגמאות מוכנות לפירוק SVD (A = UΣVᵀ)')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `${st.A.length}×${st.A[0].length}`),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const factorsCard = h('div', { className: 'ml-card' });
    const approxCard = h('div', { className: 'ml-card' });

    const is2x2 = st.A.length === 2 && st.A[0].length === 2;
    const pMax = Math.min(st.A.length, st.A[0].length);
    if (st.approxK > pMax) st.approxK = pMax;
    if (st.approxK < 1) st.approxK = 1;

    const canvasSpec = h('canvas', { className: 'ml-plot-canvas', height: 280, role: 'img', 'aria-label': 'ספקטרום הערכים הסינגולריים ואנרגיה מצטברת' });
    const plotSpec = new CanvasPlot2D(canvasSpec, {});
    activePlots.push(plotSpec);

    let canvasGeo = null;
    let plotGeo = null;
    if (is2x2) {
      canvasGeo = h('canvas', { className: 'ml-plot-canvas', height: 280, role: 'img', 'aria-label': 'אליפסת SVD וצירי u1, u2 במישור' });
      plotGeo = new CanvasPlot2D(canvasGeo, {});
      activePlots.push(plotGeo);
    }

    const dims = [[2, 2], [2, 3], [3, 2], [3, 3], [4, 3]];
    const dimRow = h('div', { className: 'ml-la-mode-row', role: 'group', 'aria-label': 'ממדי המטריצה A' });
    for (const [dr, dc] of dims) {
      const isCur = st.A.length === dr && st.A[0].length === dc;
      dimRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-btn-xs ltr${isCur ? ' ml-btn-primary' : ''}`,
            dir: 'ltr',
            'aria-pressed': isCur ? 'true' : 'false',
            onClick: () => {
              st.presetId = 'custom';
              st.A = resizeMatrix(st.A, dr, dc);
              st.approxK = 1;
              renderSvdSubLab(host);
            },
          },
          `${dr}×${dc}`
        )
      );
    }

    const matEditor = buildMatrixEditor({
      A: st.A,
      onChange: () => {
        st.presetId = 'custom';
        update();
      },
    });

    const kSlider = createSliderField({
      id: 'la-svd-k',
      label: 'דרגת קירוב אקרט–יאנג (k)',
      min: 1,
      max: Math.max(1, pMax),
      step: 1,
      value: st.approxK,
      onChange: (v) => {
        st.approxK = Math.round(v);
        update();
      },
    });

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('עריכת מטריצה A ודרגת דחיסה k')),
        dimRow,
        matEditor,
        h('div', { style: { marginTop: '0.85rem' } }, [kSlider.element]),
        errBox,
      ])
    );

    visualCol.appendChild(kpiStrip);
    if (is2x2) {
      visualCol.appendChild(
        h('div', { className: 'ml-la-dual' }, [
          h('div', { className: 'ml-plot-card' }, [canvasSpec]),
          h('div', { className: 'ml-plot-card' }, [canvasGeo]),
        ])
      );
    } else {
      visualCol.appendChild(h('div', { className: 'ml-plot-card' }, [canvasSpec]));
    }
    visualCol.appendChild(factorsCard);
    visualCol.appendChild(approxCard);
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      try {
        const svd = computeSVD(st.A);
        const approx = lowRankApprox(svd, st.approxK);
        const theme = getPlotTheme();

        kpiStrip.replaceChildren(
          kpiCard('נורמה σ₁ = ||A||₂', fmtVal(svd.norm2, 4)),
          kpiCard('דרגה rank(A)', String(svd.rank)),
          kpiCard('מספר התניה κ₂(A)', Number.isFinite(svd.conditionNumber) ? fmtVal(svd.conditionNumber, 4) : '∞'),
          kpiCard('שגיאת שחזור ||UΣVᵀ−A||_F', svd.reconstructionError.toExponential(1))
        );

        // Plot 1: Singular value stem/bar plot
        const idxX = svd.S.map((_, i) => i + 1);
        const sMax = Math.max(1, svd.S[0] * 1.18);
        plotSpec.setConfig({
          title: 'ספקטרום הערכים הסינגולריים σᵢ (חתך אקרט–יאנג ב-k)',
          xLabel: 'אינדקס i',
          yLabel: 'σᵢ',
          height: 280,
          xMin: 0.4,
          xMax: svd.p + 0.6,
          yMin: 0,
          yMax: sMax,
          vLines: [{ x: st.approxK + 0.5, color: theme.series[1], dash: [5, 4], label: `k = ${st.approxK}` }],
          series: [
            { label: 'σᵢ', type: 'scatter', marker: 'circle', markerSize: 6, color: theme.series[0], x: idxX, y: svd.S },
          ],
          customDraw: (ctx, { sx, sy, theme: th }) => {
            const y0 = sy(0);
            for (let i = 0; i < svd.p; i++) {
              const cx = sx(i + 1);
              const cy = sy(svd.S[i]);
              const active = i < st.approxK;
              ctx.save();
              ctx.fillStyle = active ? th.series[0] : th.zeroLine;
              ctx.globalAlpha = active ? 0.3 : 0.2;
              const bw = 28;
              ctx.fillRect(cx - bw * 0.5, cy, bw, Math.max(0, y0 - cy));
              ctx.globalAlpha = 1;
              ctx.fillStyle = th.text;
              ctx.font = `700 11px ${th.fontMono}`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.fillText(fmtVal(svd.S[i], 3), cx, cy - 8);
              ctx.restore();
            }
          },
        });

        // Plot 2 (for 2x2): SVD unit circle -> ellipse with sigma1*u1 & sigma2*u2
        if (plotGeo) {
          const geom = sampleTransformGeometry2x2(st.A, { circleSamples: 100 });
          const span = Math.max(1.5, svd.S[0] * 1.25);
          plotGeo.setConfig({
            title: 'גיאומטריית SVD: מעגל יחידה ← אליפסה (σ₁u₁, σ₂u₂)',
            xLabel: 'x',
            yLabel: 'y',
            height: 280,
            equalAspect: true,
            xMin: -span,
            xMax: span,
            yMin: -span,
            yMax: span,
            series: [
              { label: 'מעגל יחידה (v₁,v₂)', x: geom.unitCircle.x, y: geom.unitCircle.y, color: theme.zeroLine, lineWidth: 1.4, dash: [5, 4] },
              { label: 'אליפסת תמונה A(S¹)', x: geom.ellipse.x, y: geom.ellipse.y, color: theme.series[0], lineWidth: 2.2 },
            ],
            customDraw: (ctx, { sx, sy, rect, theme: th }) => {
              // Domain right singular vectors v1, v2 (dashed)
              drawCanvasArrow(ctx, sx, sy, 0, 0, svd.V[0][0], svd.V[1][0], { color: th.series[1], width: 1.8, dash: [4, 3], label: 'v₁', theme: th, rect });
              drawCanvasArrow(ctx, sx, sy, 0, 0, svd.V[0][1], svd.V[1][1], { color: th.series[2], width: 1.8, dash: [4, 3], label: 'v₂', theme: th, rect });
              // Codomain semi-axes sigma1*u1, sigma2*u2 (solid)
              drawCanvasArrow(ctx, sx, sy, 0, 0, svd.S[0] * svd.U[0][0], svd.S[0] * svd.U[1][0], { color: th.series[1], width: 3, label: `σ₁u₁`, theme: th, rect });
              drawCanvasArrow(ctx, sx, sy, 0, 0, svd.S[1] * svd.U[0][1], svd.S[1] * svd.U[1][1], { color: th.series[2], width: 3, label: `σ₂u₂`, theme: th, rect });
            },
          });
        }

        // Factors U, Sigma, V^T
        clear(factorsCard);
        factorsCard.appendChild(
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
            h('h3', { style: { marginBottom: 0 } }, bidiNodes('גורמי הפירוק A = U · Σ · Vᵀ')),
            h('span', { className: 'ml-badge ml-badge-success ltr', dir: 'ltr' }, `||UᵀU−I||=${svd.orthoUError.toExponential(1)} , ||VᵀV−I||=${svd.orthoVError.toExponential(1)}`),
          ])
        );
        factorsCard.appendChild(
          h('div', { className: 'ml-la-tri' }, [
            renderMatrixCard(`U (${svd.rows}×${svd.rows})`, svd.U, { sigFigs: 3 }),
            renderMatrixCard(`Σ (${svd.rows}×${svd.cols})`, svd.Sigma, { sigFigs: 3 }),
            renderMatrixCard(`Vᵀ (${svd.cols}×${svd.cols})`, svd.Vt, { sigFigs: 3 }),
          ])
        );

        // Eckart-Young approximation A_k + Pseudoinverse A+
        clear(approxCard);
        approxCard.appendChild(
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
            h('h3', { style: { marginBottom: 0 } }, bidiNodes(`קירוב דרגה מיטבי A_${approx.k} והופכית מדומה A⁺`)),
            h('span', { className: 'ml-badge ml-badge-accent' }, bidiNodes(`אנרגיה שמורה: ${(approx.energyRetained * 100).toFixed(1)}%`)),
          ])
        );
        approxCard.appendChild(
          h('div', { className: 'ml-la-dual' }, [
            renderMatrixCard(`קירוב דרגה ${approx.k}: A_${approx.k} (||A−A_${approx.k}||₂ = ${fmtVal(approx.spectralError, 3)})`, approx.matrix, { sigFigs: 3 }),
            renderMatrixCard(`הופכית מדומה A⁺ = VΣ⁺Uᵀ (${svd.cols}×${svd.rows})`, svd.pseudoInverse, { sigFigs: 3 }),
          ])
        );
        approxCard.appendChild(
          h('div', { className: 'ml-la-hint', style: { marginTop: '0.55rem' } },
            bidiNodes(`משפט אקרט–יאנג: ||A − A_${approx.k}||₂ = ${fmtVal(approx.spectralError, 4)}  |  ||A − A_${approx.k}||_F = ${fmtVal(approx.frobError, 4)}  |  ||A||_F = ${fmtVal(svd.normFrob, 4)}`)
          )
        );
      } catch (err) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, bidiNodes(err.message)));
      }
    }

    update();
  }

  // =========================================================================
  // SUB-LAB 4: 2x2 LINEAR TRANSFORMATION ANIMATION (DIRECT & SVD 3-STAGE)
  // =========================================================================
  function renderTransformSubLab(host) {
    destroyResources();
    clear(host);
    const st = state.transform;

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('אנימציית העתקה 2×2')));

    const presetRow = h('div', { className: 'ml-la-presets', role: 'group', 'aria-label': 'בחירת העתקה לינארית 2×2' });
    for (const pr of TRANSFORM_2X2_PRESETS) {
      presetRow.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-la-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
            'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
            title: pr.descriptionHe,
            onClick: () => {
              st.presetId = pr.id;
              st.A = matClone(pr.A);
              st.probe = pr.probe.slice();
              st.t = st.animMode === 'svd' ? 3.0 : 1.0;
              renderTransformSubLab(host);
            },
          },
          bidiNodes(pr.shortName)
        )
      );
    }

    host.appendChild(
      h('div', { className: 'ml-card ml-no-print', style: { padding: '0.85rem 1rem' } }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
          h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes('בחירת העתקה לינארית 2×2')),
          h('span', { className: 'ml-badge ltr', dir: 'ltr' }, 'x ↦ A·x'),
        ]),
        presetRow,
      ])
    );

    const controlsCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const visualCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const errBox = h('div', { role: 'alert', 'aria-live': 'assertive' });
    const statusBanner = h('div', { className: 'ml-la-status-banner', 'aria-live': 'polite' });
    const kpiStrip = h('div', { className: 'ml-kpi-grid' });
    const stageBadge = h('span', { className: 'ml-badge ml-badge-accent' });

    const getAnimHeight = () => (typeof window !== 'undefined' && window.innerWidth < 520 ? 320 : 420);
    const canvasAnim = h('canvas', { className: 'ml-plot-canvas', height: getAnimHeight(), role: 'img', 'aria-label': 'אנימציית העתקה לינארית 2×2' });
    const plotAnim = new CanvasPlot2D(canvasAnim, {});
    activePlots.push(plotAnim);

    const maxT = st.animMode === 'svd' ? 3.0 : 1.0;
    if (st.t > maxT) st.t = maxT;

    // Mode switch: Direct vs SVD 3-stage
    const modeRow = h('div', { className: 'ml-la-mode-row', role: 'group', 'aria-label': 'בחירת מצב אנימציית ההעתקה' }, [
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-la-btn-xs${st.animMode === 'direct' ? ' ml-btn-primary' : ''}`,
          'aria-pressed': st.animMode === 'direct' ? 'true' : 'false',
          onClick: () => {
            st.animMode = 'direct';
            st.t = 1.0;
            renderTransformSubLab(host);
          },
        },
        bidiNodes('מעבר ישיר I → A')
      ),
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-la-btn-xs${st.animMode === 'svd' ? ' ml-btn-primary' : ''}`,
          'aria-pressed': st.animMode === 'svd' ? 'true' : 'false',
          onClick: () => {
            st.animMode = 'svd';
            st.t = 3.0;
            renderTransformSubLab(host);
          },
        },
        bidiNodes('פירוק SVD תלת-שלבי (Vᵀ → Σ → U)')
      ),
    ]);

    const tSlider = createSliderField({
      id: 'la-tr-t',
      label: st.animMode === 'svd' ? 'שלב אנימציית SVD (0 → 3)' : 'זמן אנימציה t (0 → 1)',
      min: 0,
      max: maxT,
      step: 0.02,
      value: Number(st.t.toFixed(2)),
      onChange: (v) => {
        st.t = v;
        update();
      },
    });

    const playBtn = h('button', { type: 'button', className: 'ml-btn ml-btn-primary ml-la-btn-xs' }, [
      h('span', { 'aria-hidden': 'true' }, '▶'),
      ' נגן אנימציה',
    ]);
    const resetBtn = h('button', { type: 'button', className: 'ml-btn ml-la-btn-xs' }, [
      h('span', { 'aria-hidden': 'true' }, '↺'),
      ' ',
      ...bidiNodes('t = 0 (זהות I)'),
    ]);
    const endBtn = h('button', { type: 'button', className: 'ml-btn ml-la-btn-xs' }, [
      h('span', { 'aria-hidden': 'true' }, '⏮'),
      ' ',
      ...bidiNodes('סוף (M = A)'),
    ]);

    let animTime = 0;
    const anim = new AnimationLoop((elapsed) => {
      const cycle = st.animMode === 'svd' ? 3.0 : 1.0;
      const rate = st.animMode === 'svd' ? 0.85 : 0.55;
      animTime = (elapsed * rate) % (cycle + 0.6);
      const u = Math.min(cycle, animTime);
      st.t = u;
      tSlider.setValue(Number(st.t.toFixed(2)));
      update();
    }, { speed: st.speed });
    activeAnims.push(anim);

    const setPlayLabel = (running) => {
      playBtn.replaceChildren(
        h('span', { 'aria-hidden': 'true' }, running ? '⏸' : '▶'),
        running ? ' השהה' : ' נגן אנימציה'
      );
    };

    playBtn.addEventListener('click', () => {
      if (prefersReducedMotion()) {
        anim.pause();
        const keyFrames = st.animMode === 'svd' ? [0, 1, 2, 3] : [0, 1];
        const nextT = keyFrames.find((k) => k > st.t + 0.01) ?? 0;
        st.t = nextT;
        tSlider.setValue(Number(st.t.toFixed(2)));
        setPlayLabel(false);
        update();
        return;
      }
      if (!anim.running) anim.time = 0;
      const running = anim.toggle();
      setPlayLabel(running);
    });
    resetBtn.addEventListener('click', () => {
      anim.pause();
      setPlayLabel(false);
      st.t = 0;
      tSlider.setValue(0);
      update();
    });
    endBtn.addEventListener('click', () => {
      anim.pause();
      setPlayLabel(false);
      st.t = maxT;
      tSlider.setValue(maxT);
      update();
    });

    // Matrix entry sliders/inputs
    const mkEntrySlider = (id, label, r, c) =>
      createSliderField({
        id,
        label,
        min: -3,
        max: 3,
        step: 0.1,
        value: Number(st.A[r][c].toFixed(3)),
        onChange: (v) => {
          st.presetId = 'custom';
          st.A[r][c] = v;
          update();
        },
      }).element;

    const mkProbeInput = (label, idx) => {
      const inp = h('input', {
        type: 'number',
        dir: 'ltr',
        inputmode: 'decimal',
        step: '0.25',
        className: 'ml-input ml-input-num',
        style: { width: '100%' },
        value: st.probe[idx],
        onChange: () => {
          const v = Number(inp.value);
          if (Number.isFinite(v)) {
            st.probe[idx] = v;
            update();
          }
        },
      });
      return h('label', { className: 'ml-la-mini-lbl' }, [h('span', {}, bidiNodes(label)), inp]);
    };

    const mkToggle = (label, key) => {
      const cb = h('input', {
        type: 'checkbox',
        checked: st[key],
        onChange: () => {
          st[key] = cb.checked;
          update();
        },
      });
      return h('label', { className: 'ml-la-check-lbl' }, [cb, ...bidiNodes(label)]);
    };

    controlsCol.appendChild(
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('פרמטרי המטריצה A והאנימציה')),
        modeRow,
        mkEntrySlider('la-a11', 'a₁₁ (רכיב x של Ae₁)', 0, 0),
        mkEntrySlider('la-a12', 'a₁₂ (רכיב x של Ae₂)', 0, 1),
        mkEntrySlider('la-a21', 'a₂₁ (רכיב y של Ae₁)', 1, 0),
        mkEntrySlider('la-a22', 'a₂₂ (רכיב y של Ae₂)', 1, 1),
        h('div', { className: 'ml-la-param-grid' }, [
          mkProbeInput('וקטור בדיקה x₁', 0),
          mkProbeInput('וקטור בדיקה x₂', 1),
        ]),
        h('div', { className: 'ml-la-check-row', style: { marginBottom: '0.6rem' } }, [
          mkToggle('רשת מועתקת', 'showGrid'),
          mkToggle('מעגל/אליפסה', 'showCircle'),
          mkToggle('וקטורים עצמיים', 'showEigen'),
          mkToggle('צירי SVD', 'showSvdAxes'),
          mkToggle('וקטור x → Ax', 'showProbe'),
        ]),
        tSlider.element,
        h('div', { className: 'ml-la-transport' }, [playBtn, resetBtn, endBtn]),
        errBox,
      ])
    );

    visualCol.appendChild(statusBanner);
    visualCol.appendChild(kpiStrip);
    visualCol.appendChild(
      h('div', { className: 'ml-plot-card' }, [
        h('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem', marginBottom: '0.4rem' } }, [
          stageBadge,
          h('span', { className: 'ml-badge' }, bidiNodes('e₁′ (כתום), e₂′ (טורקיז)')),
        ]),
        canvasAnim,
      ])
    );
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [controlsCol, visualCol]));

    function update() {
      clear(errBox);
      try {
        const analysis = analyzeTransform2x2(st.A, st.probe);
        const frame = interpolateTransform2x2(st.A, st.t, {
          mode: st.animMode,
          properSvd: analysis.properSvd,
        });
        const M = frame.matrix;
        const geom = sampleTransformGeometry2x2(M, { gridRange: 3, circleSamples: 110 });
        const theme = getPlotTheme();

        stageBadge.replaceChildren(...bidiNodes(frame.stageLabelHe));

        const cls =
          analysis.orientation === 'degenerate'
            ? 'is-danger'
            : analysis.orientation === 'reversed'
            ? 'is-warn'
            : 'is-ok';
        statusBanner.className = `ml-la-status-banner ${cls}`;
        statusBanner.replaceChildren(
          h('span', {}, bidiNodes(`${analysis.classificationHe} • ${analysis.orientationHe}`)),
          h('span', { className: 'ltr', dir: 'ltr' }, `det(A)=${fmtVal(analysis.det, 3)}`)
        );

        kpiStrip.replaceChildren(
          kpiCard('שטח מקבילית |det M(t)|', fmtVal(geom.unitSquare.area, 3)),
          kpiCard('דטרמיננטה det(A)', fmtVal(analysis.det, 4)),
          kpiCard('ע״ע λ₁, λ₂', `${formatComplexVal(analysis.eig.eigenvalues[0], 3)}, ${formatComplexVal(analysis.eig.eigenvalues[1], 3)}`),
          kpiCard('סינגולריים σ₁, σ₂', `${fmtVal(analysis.svd.S[0], 3)}, ${fmtVal(analysis.svd.S[1], 3)}`)
        );

        // Compute fixed bounding span based on A (so camera never jumps during animation!)
        const fullGeom = sampleTransformGeometry2x2(st.A, { gridRange: 1, circleSamples: 60 });
        let span = 3.2;
        for (const v of [
          ...fullGeom.unitSquare.x,
          ...fullGeom.unitSquare.y,
          ...fullGeom.ellipse.x,
          ...fullGeom.ellipse.y,
          st.probe[0],
          st.probe[1],
          analysis.probeImg[0],
          analysis.probeImg[1],
        ]) {
          if (Number.isFinite(v)) span = Math.max(span, Math.abs(v) * 1.25);
        }
        span = Math.min(8, Math.max(3.0, span));

        const series = [];
        if (st.showGrid) {
          geom.verticalLines.forEach((ln, idx) => {
            series.push({
              label: idx === 0 ? 'קווי x=const מועתקים' : '',
              x: ln.x,
              y: ln.y,
              color: theme.series[0],
              lineWidth: ln.isAxis ? 1.8 : 1.0,
            });
          });
          geom.horizontalLines.forEach((ln, idx) => {
            series.push({
              label: idx === 0 ? 'קווי y=const מועתקים' : '',
              x: ln.x,
              y: ln.y,
              color: theme.series[3],
              lineWidth: ln.isAxis ? 1.8 : 1.0,
            });
          });
        }
        if (st.showCircle) {
          series.push({
            label: 'מעגל יחידה',
            x: geom.unitCircle.x,
            y: geom.unitCircle.y,
            color: theme.zeroLine,
            lineWidth: 1.3,
            dash: [5, 4],
          });
          series.push({
            label: 'תמונת מעגל M(t)(S¹)',
            x: geom.ellipse.x,
            y: geom.ellipse.y,
            color: theme.series[4],
            lineWidth: 2.3,
          });
        }

        const curProbeImg = matVecMul(M, st.probe);

        plotAnim.setConfig({
          title: 'העתקה לינארית במישור: רשת, ריבוע יחידה, מעגל ווקטורים',
          xLabel: 'x',
          yLabel: 'y',
          height: getAnimHeight(),
          equalAspect: true,
          xMin: -span,
          xMax: span,
          yMin: -span,
          yMax: span,
          series,
          customDraw: (ctx, { sx, sy, rect, theme: th }) => {
            // 1. Shaded transformed unit square (area = |det M(t)|)
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < geom.unitSquare.x.length; i++) {
              const px = sx(geom.unitSquare.x[i]);
              const py = sy(geom.unitSquare.y[i]);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            const flipped = geom.unitSquare.signedDet < -1e-7;
            ctx.fillStyle = flipped ? 'rgba(220, 38, 38, 0.18)' : 'rgba(13, 148, 136, 0.18)';
            ctx.strokeStyle = flipped ? th.series[5] : th.series[2];
            ctx.lineWidth = 1.6;
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // 2. Real eigen-lines (invariant spans through origin!)
            if (st.showEigen && analysis.eig.allReal) {
              analysis.eig.pairs.forEach((pr, idx) => {
                const vx = pr.vector[0].re;
                const vy = pr.vector[1].re;
                ctx.save();
                ctx.strokeStyle = th.series[5];
                ctx.globalAlpha = 0.55;
                ctx.lineWidth = 1.6;
                ctx.setLineDash([7, 4]);
                ctx.beginPath();
                ctx.moveTo(sx(-vx * span * 1.5), sy(-vy * span * 1.5));
                ctx.lineTo(sx(vx * span * 1.5), sy(vy * span * 1.5));
                ctx.stroke();
                ctx.restore();
                const mv = matVecMul(M, [vx, vy]);
                drawCanvasArrow(ctx, sx, sy, 0, 0, mv[0], mv[1], {
                  color: th.series[5],
                  width: 2.0,
                  label: `v${idx + 1} (λ=${fmtVal(pr.value.re, 2)})`,
                  theme: th,
                  rect,
                });
              });
            }

            // 3. SVD right singular vectors mapped by M(t) -> live semi-axes!
            if (st.showSvdAxes) {
              const v1 = [analysis.properSvd.V[0][0], analysis.properSvd.V[1][0]];
              const v2 = [analysis.properSvd.V[0][1], analysis.properSvd.V[1][1]];
              const mv1 = matVecMul(M, v1);
              const mv2 = matVecMul(M, v2);
              drawCanvasArrow(ctx, sx, sy, 0, 0, mv1[0], mv1[1], {
                color: th.series[4],
                width: 2.2,
                dash: [4, 3],
                label: 'M·v₁',
                theme: th,
                rect,
              });
              drawCanvasArrow(ctx, sx, sy, 0, 0, mv2[0], mv2[1], {
                color: th.series[4],
                width: 2.2,
                dash: [4, 3],
                label: 'M·v₂',
                theme: th,
                rect,
              });
            }

            // 4. Transformed basis vectors M(t)e1 & M(t)e2
            drawCanvasArrow(ctx, sx, sy, 0, 0, geom.e1[0], geom.e1[1], {
              color: th.series[1],
              width: 3.2,
              label: `e₁′`,
              theme: th,
              rect,
            });
            drawCanvasArrow(ctx, sx, sy, 0, 0, geom.e2[0], geom.e2[1], {
              color: th.series[2],
              width: 3.2,
              label: `e₂′`,
              theme: th,
              rect,
            });

            // 5. Probe vector x (faint dashed) & M(t)x (bold)
            if (st.showProbe) {
              drawCanvasArrow(ctx, sx, sy, 0, 0, st.probe[0], st.probe[1], {
                color: th.textMuted,
                width: 1.6,
                dash: [4, 4],
                label: 'x',
                theme: th,
                rect,
              });
              drawCanvasArrow(ctx, sx, sy, 0, 0, curProbeImg[0], curProbeImg[1], {
                color: th.accent,
                width: 2.8,
                label: 'M(t)x',
                theme: th,
                rect,
              });
            }
          },
        });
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
    const switcher = h('div', { className: 'ml-la-subnav ml-no-print', role: 'group', 'aria-label': 'תתי-מעבדות אלגברה לינארית' });

    const btns = [];
    function mountSub(id) {
      activeSubLab = id;
      for (const b of btns) {
        b.btn.classList.toggle('is-active', b.id === activeSubLab);
        b.btn.setAttribute('aria-pressed', b.id === activeSubLab ? 'true' : 'false');
      }
      if (id === 'elimination') renderEliminationSubLab(subHost);
      else if (id === 'eigen') renderEigenSubLab(subHost);
      else if (id === 'svd') renderSvdSubLab(subHost);
      else renderTransformSubLab(subHost);
    }

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-la-subnav-btn${activeSubLab === sl.id ? ' is-active' : ''}`,
          'aria-pressed': activeSubLab === sl.id ? 'true' : 'false',
          onClick: () => mountSub(sl.id),
        },
        bidiNodes(sl.label)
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
    const switcher = h('div', { className: 'ml-la-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת תת-מעבדה לפתרון צעד-אחר-צעד' });
    const stepsContent = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subBtns = [];

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-la-subnav-btn${activeSubLab === sl.id ? ' is-active' : ''}`,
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

        if (activeSubLab === 'elimination') {
          const st = state.elimination;
          const res = solveEliminationSystem(st.A, {
            b: st.augmented ? st.b : null,
            mode: st.mode,
            partialPivoting: st.partialPivoting,
          });
          steps = buildEliminationSteps(res);
          heading = `פתרון צעד-אחר-צעד: דירוג ${st.mode.toUpperCase()} וארבעת תתי-המרחבים`;
          previewSvg = renderSubspacesSvg(res);
        } else if (activeSubLab === 'eigen') {
          const res = eigenDecompose(state.eigen.A);
          steps = buildEigenSteps(res);
          heading = 'פתרון צעד-אחר-צעד: פירוק עצמי ולכסון מטריצה';
        } else if (activeSubLab === 'svd') {
          const res = computeSVD(state.svd.A);
          steps = buildSvdSteps(res, state.svd.approxK);
          heading = 'פתרון צעד-אחר-צעד: פירוק SVD וקירוב אקרט–יאנג';
          previewSvg = renderSvdSummarySvg(res, state.svd.approxK);
        } else {
          const tr = analyzeTransform2x2(state.transform.A, state.transform.probe);
          steps = buildTransform2x2Steps(tr);
          heading = 'פתרון צעד-אחר-צעד: ניתוח העתקה לינארית 2×2';
          previewSvg = renderTransformSummarySvg(tr);
        }

        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
              h('div', {}, [
                h('h2', { style: { marginBottom: '0.15rem' } }, bidiNodes(heading)),
                h('p', { style: { marginBottom: 0, fontSize: 'var(--text-sm)' } }, 'השלבים משקפים בזמן אמת את המטריצה והפרמטרים שהוגדרו במעבדה האינטראקטיבית.'),
              ]),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ml-btn ml-no-print',
                  onClick: () => tabBar.select('solver'),
                },
                'ערוך מטריצה במעבדה'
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
    body.setAttribute('aria-labelledby', `la-tab-${tabId}`);
    destroyResources();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderLinalgTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'linalg',
          generateProblems: generateLinalgProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'la-tab',
    panelId: 'la-tabpanel',
    ariaLabel: 'לשוניות מודול אלגברה לינארית',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyResources();
  };
}
