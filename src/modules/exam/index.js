/**
 * Module 8 (Exam Mode & Printable Formula Sheet — מצב מבחן ודף נוסחאות)
 * Complete offline interactive exam simulator, localStorage progress dashboard,
 * and A4 printable engineering formula sheet:
 * - Tab 1 (`theory`): Stratified sampling, combined tolerance derivation, OLS trend & readiness math, SI sanity table
 * - Tab 2 (`solver`): 3 cohesive sub-labs:
 *     (a) `quiz`: Timed mixed stratified exam across Modules 1–7 with countdown HUD, palette, flagging & graded breakdown
 *     (b) `progress`: Local progress analytics (localStorage), CanvasPlot2D trend/mastery charts, history & JSON backup/restore
 *     (c) `formulas`: Searchable, filterable, A4 print-optimized formula sheet with vector mini-diagrams
 * - Tab 3 (`steps`): Live Hebrew step-by-step grading verification & readiness analytics derivation
 * - Tab 4 (`practice`): 10 deterministic mixed-curriculum & exam-analytics practice problems
 */

import {
  EXAM_MODULE_IDS,
  EXAM_MODULE_META,
  EXAM_PRESETS,
  PASS_THRESHOLD_PCT,
  allocateStratifiedCounts,
  composeExam,
  gradeExam,
  buildStorageAttemptRecord,
  computeTimerState,
  formatCountdown,
  computeProgressAnalytics,
  serializeProgressSnapshot,
  parseProgressSnapshot,
  mergeProgressSnapshots,
  buildExamGradingSteps,
  buildAnalyticsSteps,
  FORMULA_SHEET_SECTIONS,
} from '../../core/exam.js';
import { formatNum } from '../../core/math.js';
import { createRng } from '../../core/prng.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { h, clear, kpiCard, mathBlock, bidiNodes, hasHebrew } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { MODULE_PRACTICE_BANKS } from './banks.js';
import { renderExamTheory } from './theory.js';
import { renderExamBlueprintSvg, renderScoreGaugeSvg } from './schematic.js';
import { renderFormulaSheetView } from './formula-sheet.js';
import { generateExamPracticeProblems } from './practice.js';

function fmt(x, sigFigs = 4) {
  return formatNum(x, { sigFigs });
}

function formatDateHe(ts) {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  try {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '—';
  }
}

function safeSetInterval(fn, ms) {
  if (typeof window !== 'undefined' && typeof window.setInterval === 'function') {
    return window.setInterval(fn, ms);
  }
  if (typeof setInterval === 'function') return setInterval(fn, ms);
  return null;
}

function safeClearInterval(id) {
  if (id === null || id === undefined) return;
  if (typeof window !== 'undefined' && typeof window.clearInterval === 'function') {
    window.clearInterval(id);
    return;
  }
  if (typeof clearInterval === 'function') clearInterval(id);
}

function setBidiContent(el, text) {
  clear(el);
  for (const node of bidiNodes(text)) {
    el.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
  }
}

/**
 * Draw custom vertical bar chart overlay on a CanvasPlot2D canvas.
 */
function makeBarOverlay(bars, { color, widthFrac = 0.55, offset = 0 } = {}) {
  return ({ ctx, scales, plotRect, theme }) => {
    const fillCol = color || theme.series[0];
    const barPixelW = Math.max(8, Math.min(34, ((plotRect.width / Math.max(1, bars.length)) * widthFrac)));
    ctx.save();
    ctx.direction = 'ltr';
    for (const b of bars) {
      if (!Number.isFinite(b.y)) continue;
      const cx = scales.x(b.x) + offset;
      const yTop = scales.y(b.y);
      const yBase = scales.y(0);
      const hBar = Math.max(0, yBase - yTop);
      ctx.fillStyle = b.color || fillCol;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(cx - barPixelW / 2, yTop, barPixelW, hBar);
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.text;
      ctx.font = '700 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(b.y)}%`, cx, Math.max(plotRect.top + 12, yTop - 5));
    }
    ctx.restore();
  };
}

export function mountExam(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה ושיטות מבחן' },
    { id: 'solver', label: 'מבחן, התקדמות ונוסחאות' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  const subLabs = [
    { id: 'quiz', label: 'מבחן מתוזמן מעורב' },
    { id: 'progress', label: 'התקדמות מקומית (localStorage)' },
    { id: 'formulas', label: 'דף נוסחאות להדפסה (A4)' },
  ];

  // Support deep-link aliases (#/exam/quiz, #/exam/progress, #/exam/formulas)
  let activeSubLab = 'quiz';
  let activeTab = 'solver';
  if (initialTab === 'quiz' || initialTab === 'progress' || initialTab === 'formulas') {
    activeTab = 'solver';
    activeSubLab = initialTab;
  } else if (tabs.some((t) => t.id === initialTab)) {
    activeTab = initialTab;
  }

  let activeStepsView = 'exam'; // 'exam' | 'analytics'
  let activePlots = [];
  let timerIntervalId = null;

  function destroyPlots() {
    for (const p of activePlots) {
      if (p && typeof p.destroy === 'function') p.destroy();
    }
    activePlots = [];
  }

  function stopTimer() {
    if (timerIntervalId !== null) {
      safeClearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  // Persistent session state across tabs/sub-labs
  const state = {
    config: {
      presetId: 'standard',
      moduleIds: [...EXAM_MODULE_IDS],
      questionCount: 14,
      durationMin: 25,
      seed: 2026,
      shuffleOrder: true,
      strictMode: false,
    },
    session: {
      phase: 'setup', // 'setup' | 'running' | 'results'
      exam: null,
      responses: {},
      flagged: new Set(),
      currentIdx: 0,
      accumulatedSec: 0,
      resumedAtMs: 0,
      paused: false,
      lastAnnouncedPhase: 'normal',
      showQuickFormulas: false,
      confirmingSubmit: false,
      graded: null,
      reviewFilter: 'all', // 'all' | 'missed' | 'correct'
      expandedSolutions: new Set(),
    },
    formulaSheet: {
      selectedModules: new Set(EXAM_MODULE_IDS),
      query: '',
      compact: false,
      showDiagrams: true,
    },
    progressUi: {
      confirmReset: false,
      exportText: '',
      importText: '',
      statusMsg: null, // { tone: 'ok'|'err', text }
    },
  };

  function getLiveElapsedSec() {
    const s = state.session;
    if (s.phase !== 'running') return s.accumulatedSec;
    if (s.paused || !s.resumedAtMs) return s.accumulatedSec;
    return s.accumulatedSec + Math.max(0, (Date.now() - s.resumedAtMs) / 1000);
  }

  function pauseRunningExam() {
    const s = state.session;
    if (s.phase !== 'running' || s.paused) return;
    s.accumulatedSec = getLiveElapsedSec();
    s.resumedAtMs = 0;
    s.paused = true;
    stopTimer();
  }

  function resumeRunningExam(onTick, onExpire) {
    const s = state.session;
    if (s.phase !== 'running') return;
    s.paused = false;
    s.resumedAtMs = Date.now();
    stopTimer();
    timerIntervalId = safeSetInterval(() => {
      if (state.session.phase !== 'running' || state.session.paused) {
        stopTimer();
        return;
      }
      const tState = computeTimerState(state.session.exam.durationSec, getLiveElapsedSec());
      if (typeof onTick === 'function') onTick(tState);
      if (tState.expired) {
        stopTimer();
        if (typeof onExpire === 'function') onExpire();
      }
    }, 500);
  }

  function startNewExam(customSeed = null) {
    const cfg = state.config;
    const seedToUse = customSeed !== null ? customSeed : cfg.seed;
    const exam = composeExam(MODULE_PRACTICE_BANKS, {
      presetId: cfg.presetId,
      moduleIds: cfg.moduleIds,
      questionCount: cfg.questionCount,
      durationSec: cfg.durationMin * 60,
      seed: seedToUse,
      shuffleOrder: cfg.shuffleOrder,
      strictMode: cfg.strictMode,
    });
    state.session = {
      phase: 'running',
      exam,
      responses: {},
      flagged: new Set(),
      currentIdx: 0,
      accumulatedSec: 0,
      resumedAtMs: Date.now(),
      paused: false,
      lastAnnouncedPhase: 'normal',
      showQuickFormulas: false,
      confirmingSubmit: false,
      graded: null,
      reviewFilter: 'all',
      expandedSolutions: new Set(),
    };
  }

  function submitActiveExam(timedOut = false) {
    const s = state.session;
    if (!s.exam) return;
    const elapsedSec = Math.min(s.exam.durationSec, getLiveElapsedSec());
    stopTimer();
    const graded = gradeExam(s.exam, s.responses, { elapsedSec, timedOut });
    s.accumulatedSec = elapsedSec;
    s.paused = false;
    s.graded = graded;
    s.phase = 'results';
    s.confirmingSubmit = false;
    s.reviewFilter = 'all';
    s.expandedSolutions = new Set();

    if (storage && typeof storage.addExamAttempt === 'function') {
      storage.addExamAttempt(buildStorageAttemptRecord(graded));
    }
  }

  // Module header (hidden during A4 print so formula sheet prints clean)
  const header = h('div', { className: 'ml-card ml-no-print', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.4rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, 'מודול 08'),
        h('h1', { style: { marginBottom: '0.15rem' } }, 'מצב מבחן ודף נוסחאות'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, 'פועל אופליין'),
    ]),
    h(
      'p',
      { style: { marginBottom: 0 } },
      bidiNodes('מבחן מתוזמן מעורב מכל 7 מודולי הנדסת המכונות, מעקב התקדמות ואנליטיקת מוכנות השמורים מקומית ב-localStorage, ודף נוסחאות מלא להדפסת A4.')
    ),
  ]);

  const body = h('div', { id: 'exam-tabpanel', role: 'tabpanel', 'aria-labelledby': `exam-tab-${activeTab}` });

  // =========================================================================
  // SUB-LAB A: MIXED TIMED QUIZ (SETUP -> RUNNING -> RESULTS)
  // =========================================================================
  function renderQuizSubLab(host) {
    destroyPlots();
    stopTimer();
    clear(host);

    const s = state.session;
    if (s.phase === 'running' && s.exam) {
      renderRunningQuiz(host);
    } else if (s.phase === 'results' && s.graded) {
      renderQuizResults(host);
    } else {
      renderQuizSetup(host);
    }
  }

  function renderQuizSetup(host) {
    const cfg = state.config;
    const layout = h('div', { className: 'ml-solver-layout' });
    const leftCard = h('div', { className: 'ml-card' });
    const rightCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    function refreshPreview() {
      clear(rightCol);
      const alloc = allocateStratifiedCounts(cfg.moduleIds, cfg.questionCount, createRng(cfg.seed));
      const secPerQ = Math.round((cfg.durationMin * 60) / cfg.questionCount);

      const previewCard = h('div', { className: 'ml-card' }, [
        h('div', { className: 'ml-card-header' }, [
          h('h2', { style: { marginBottom: 0, fontSize: 'var(--text-lg)' } }, 'תצוגה מקדימה של מבנה המבחן'),
          h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, `Seed #${cfg.seed}`),
        ]),
        h('div', { className: 'ml-kpi-grid' }, [
          kpiCard('מספר שאלות', String(cfg.questionCount)),
          kpiCard('מגבלת זמן', `${cfg.durationMin}`, 'דק׳'),
          kpiCard('זמן ממוצע לשאלה', formatCountdown(secPerQ)),
          kpiCard('מודולים נבחרים', `${cfg.moduleIds.length}/7`),
        ]),
        h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [
          h('div', { style: { fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.4rem' } }, bidiNodes('חלוקה מרובדת (Stratified Allocation) לפי מודולים:')),
          renderExamBlueprintSvg(alloc, cfg.moduleIds),
        ]),
        h('div', { className: 'ml-exam-start-bar' }, [
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-btn-primary ml-exam-start-btn',
              onClick: () => {
                startNewExam();
                renderQuizSubLab(host);
              },
            },
            bidiNodes(`התחל מבחן מתוזמן (${cfg.questionCount} שאלות • ${cfg.durationMin} דק׳)`)
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn',
              onClick: () => {
                activeSubLab = 'formulas';
                renderTab('solver');
              },
            },
            'עבור לדף הנוסחאות'
          ),
        ]),
      ]);

      // Allocation breakdown list + rules card
      const rulesCard = h('div', { className: 'ml-card' }, [
        h('h2', { style: { marginBottom: '0.5rem', fontSize: 'var(--text-lg)' } }, 'כללי המבחן והבדיקה האוטומטית'),
        h('ul', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)', marginBottom: 0 } }, [
          h('li', { style: { marginBottom: '0.35rem' } }, bidiNodes('שאלות מספריות נבדקות בסבילות הנדסית תקנית (2% יחסי + סף מוחלט), ותומכות גם בסימן מינוס Unicode ובכתיב מדעי (כגון 1.5e-3).')),
          h('li', { style: { marginBottom: '0.35rem' } }, bidiNodes(`ציון עובר: ${PASS_THRESHOLD_PCT}% ומעלה. ההיסטוריה נשמרת אוטומטית ב-localStorage לניתוח התקדמות.`)),
          h('li', { style: { marginBottom: '0.35rem' } }, 'ניתן לדלג בין שאלות בחופשיות, לסמן שאלות לחזרה, להשהות את השעון, ובמצב רגיל לפתוח דף נוסחאות מקוצר מתוך המבחן.'),
          h('li', { style: { marginBottom: 0 } }, bidiNodes('כאשר הזמן מגיע ל-00:00 המבחן מוגש אוטומטית ומוצגים פתרונות מלאים צעד-אחר-צעד בעברית.')),
        ]),
      ]);

      rightCol.appendChild(previewCard);
      rightCol.appendChild(rulesCard);
    }

    function refreshControls() {
      clear(leftCard);

      leftCard.appendChild(h('h2', { style: { marginBottom: '0.5rem', fontSize: 'var(--text-lg)' } }, 'מתכונות מבחן מוכנות'));
      leftCard.appendChild(
        h(
          'div',
          { className: 'ml-exam-presets', role: 'group', 'aria-label': 'מתכונות מבחן מוכנות', style: { marginBottom: '0.9rem' } },
          EXAM_PRESETS.map((pr) =>
            h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-exam-preset-btn${cfg.presetId === pr.id ? ' is-active' : ''}`,
                'aria-pressed': cfg.presetId === pr.id ? 'true' : 'false',
                title: pr.description,
                onClick: () => {
                  cfg.presetId = pr.id;
                  cfg.moduleIds = [...pr.moduleIds];
                  cfg.questionCount = pr.questionCount;
                  cfg.durationMin = Math.round(pr.durationSec / 60);
                  cfg.shuffleOrder = pr.shuffleOrder;
                  cfg.strictMode = pr.strictMode;
                  refreshControls();
                  refreshPreview();
                },
              },
              bidiNodes(pr.label)
            )
          )
        )
      );

      // Module multi-select
      leftCard.appendChild(
        h('div', { className: 'ml-field-head', style: { marginBottom: '0.4rem' } }, [
          h('span', {}, 'מודולים כלולים במבחן'),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-exam-btn-xs',
              onClick: () => {
                cfg.moduleIds = [...EXAM_MODULE_IDS];
                cfg.presetId = 'custom';
                refreshControls();
                refreshPreview();
              },
            },
            'בחר הכל'
          ),
        ])
      );

      leftCard.appendChild(
        h(
          'div',
          { className: 'ml-exam-mod-chips', role: 'group', 'aria-label': 'בחירת מודולים כלולים במבחן', style: { marginBottom: '0.9rem' } },
          EXAM_MODULE_IDS.map((id) => {
            const meta = EXAM_MODULE_META[id];
            const active = cfg.moduleIds.includes(id);
            return h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-exam-chip ml-exam-mod-toggle${active ? ' is-active' : ''}`,
                'aria-pressed': active ? 'true' : 'false',
                onClick: () => {
                  if (active) {
                    if (cfg.moduleIds.length > 1) {
                      cfg.moduleIds = cfg.moduleIds.filter((m) => m !== id);
                    }
                  } else {
                    cfg.moduleIds = EXAM_MODULE_IDS.filter((m) => cfg.moduleIds.includes(m) || m === id);
                  }
                  cfg.presetId = 'custom';
                  refreshControls();
                  refreshPreview();
                },
              },
              bidiNodes(`0${meta.order} ${meta.shortTitle}`)
            );
          })
        )
      );

      const qSlider = createSliderField({
        id: 'exam-qcount',
        label: 'מספר שאלות במבחן',
        min: 4,
        max: 28,
        step: 1,
        value: cfg.questionCount,
        unit: 'שאלות',
        onChange: (v) => {
          cfg.questionCount = Math.max(1, Math.min(28, Math.round(v)));
          cfg.presetId = 'custom';
          refreshPreview();
        },
      });

      const tSlider = createSliderField({
        id: 'exam-duration',
        label: 'מגבלת זמן',
        min: 5,
        max: 60,
        step: 1,
        value: cfg.durationMin,
        unit: 'דק׳',
        onChange: (v) => {
          cfg.durationMin = Math.max(1, Math.min(180, Math.round(v)));
          cfg.presetId = 'custom';
          refreshPreview();
        },
      });

      leftCard.appendChild(qSlider.element);
      leftCard.appendChild(tSlider.element);

      // Seed control
      const seedInput = h('input', {
        id: 'exam-seed-input',
        type: 'number',
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        min: 1,
        max: 999999,
        step: 1,
        value: cfg.seed,
        'aria-label': 'גרעין דטרמיניסטי למבחן',
        onChange: (e) => {
          const parsed = Number.parseInt(e.target.value, 10);
          if (Number.isInteger(parsed) && parsed > 0) {
            cfg.seed = parsed;
            refreshPreview();
          }
        },
      });

      leftCard.appendChild(
        h('div', { className: 'ml-field' }, [
          h('div', { className: 'ml-field-head' }, [
            h('label', { htmlFor: 'exam-seed-input' }, bidiNodes('גרעין הגרלה (Seed)')),
            h('span', { className: 'ml-badge' }, 'דטרמיניסטי'),
          ]),
          h('div', { className: 'ml-field-row' }, [
            seedInput,
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn',
                onClick: () => {
                  cfg.seed = ((Date.now() % 89999) + 10001) | 0;
                  seedInput.value = String(cfg.seed);
                  refreshPreview();
                },
              },
              'גרעין אקראי'
            ),
          ]),
        ])
      );

      // Shuffle & Strict mode toggles
      const shuffleCb = h('input', {
        type: 'checkbox',
        id: 'exam-shuffle-cb',
        checked: cfg.shuffleOrder,
        onChange: (e) => {
          cfg.shuffleOrder = Boolean(e.target.checked);
        },
      });
      const strictCb = h('input', {
        type: 'checkbox',
        id: 'exam-strict-cb',
        checked: cfg.strictMode,
        onChange: (e) => {
          cfg.strictMode = Boolean(e.target.checked);
          refreshPreview();
        },
      });

      leftCard.appendChild(
        h('div', { className: 'ml-exam-options-col' }, [
          h('label', { htmlFor: 'exam-shuffle-cb', className: 'ml-exam-check-label' }, [
            shuffleCb,
            h('span', {}, 'ערבב את סדר השאלות בין המודולים'),
          ]),
          h('label', { htmlFor: 'exam-strict-cb', className: 'ml-exam-check-label' }, [
            strictCb,
            h('span', {}, 'מצב מבחן מחמיר (הסתר רמזי נוסחאות ודף עזר)'),
          ]),
        ])
      );
    }

    refreshControls();
    refreshPreview();
    layout.appendChild(leftCard);
    layout.appendChild(rightCol);
    host.appendChild(layout);
  }

  function renderRunningQuiz(host) {
    const s = state.session;
    const exam = s.exam;
    const q = exam.questions[s.currentIdx];

    function countAnswered() {
      return exam.questions.reduce((acc, item) => {
        const v = s.responses[item.examQuestionId];
        return acc + (v !== undefined && v !== null && String(v).trim() !== '' ? 1 : 0);
      }, 0);
    }

    const answeredCount = countAnswered();

    // Sticky Exam HUD with in-place updated countdown readout & polite milestone announcer
    const initTimer = computeTimerState(exam.durationSec, getLiveElapsedSec());
    const timerValEl = h(
      'div',
      { className: `ml-exam-timer-val is-${initTimer.phase} ltr`, dir: 'ltr', 'aria-label': 'זמן נותר' },
      initTimer.formattedRemaining
    );
    const timerBarFill = h('div', {
      className: `ml-exam-timer-fill is-${initTimer.phase}`,
      style: { width: `${Math.max(0, Math.min(100, initTimer.remainingRatio * 100)).toFixed(1)}%` },
    });
    const timerAnnouncer = h('div', { className: 'sr-only', role: 'status', 'aria-live': 'polite' });

    function updateTimerDom(tState) {
      timerValEl.textContent = tState.formattedRemaining;
      timerValEl.className = `ml-exam-timer-val is-${tState.phase} ltr`;
      timerBarFill.className = `ml-exam-timer-fill is-${tState.phase}`;
      timerBarFill.style.width = `${Math.max(0, Math.min(100, tState.remainingRatio * 100)).toFixed(1)}%`;

      if (tState.phase !== s.lastAnnouncedPhase) {
        if (tState.phase === 'warning') {
          s.lastAnnouncedPhase = 'warning';
          timerAnnouncer.textContent = `שים לב: נותרו ${tState.formattedRemaining} לסיום המבחן.`;
        } else if (tState.phase === 'critical') {
          s.lastAnnouncedPhase = 'critical';
          timerAnnouncer.textContent = `אזהרה: נותרה פחות מדקה לסיום המבחן (${tState.formattedRemaining}).`;
        } else if (tState.phase === 'expired') {
          s.lastAnnouncedPhase = 'expired';
          timerAnnouncer.textContent = 'הזמן הסתיים — המבחן מוגש אוטומטית.';
        }
      }
    }

    if (!s.paused) {
      resumeRunningExam(updateTimerDom, () => {
        submitActiveExam(true);
        renderQuizSubLab(host);
      });
    }

    const answeredBadge = h('span', { className: 'ml-badge ml-badge-accent' }, bidiNodes(`נענו ${answeredCount} / ${exam.questionCount}`));
    const submitBtnEl = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-primary ml-exam-submit-btn',
        onClick: () => {
          const unanswered = exam.questionCount - countAnswered();
          if (unanswered > 0 && !s.confirmingSubmit) {
            s.confirmingSubmit = true;
            renderQuizSubLab(host);
            return;
          }
          submitActiveExam(false);
          renderQuizSubLab(host);
        },
      },
      s.confirmingSubmit ? 'אשר הגשה סופית' : 'הגש מבחן'
    );

    const unansweredNow = exam.questionCount - answeredCount;
    const confirmBarEl = s.confirmingSubmit
      ? h('div', { className: 'ml-exam-confirm-bar', role: 'alert' }, [
          h(
            'span',
            {},
            bidiNodes(
              unansweredNow === 1
                ? 'נותרה שאלה אחת ללא תשובה. לחץ שוב על "אשר הגשה סופית" להגשה או המשך לפתור.'
                : `נותרו ${unansweredNow} שאלות ללא תשובה. לחץ שוב על "אשר הגשה סופית" להגשה או המשך לפתור.`
            )
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-exam-btn-xs',
              onClick: () => {
                s.confirmingSubmit = false;
                renderQuizSubLab(host);
              },
            },
            'ביטול'
          ),
        ])
      : null;

    const hud = h('div', { className: 'ml-card ml-exam-hud' }, [
      h('h2', { className: 'sr-only' }, 'מבחן מתוזמן פעיל'),
      timerAnnouncer,
      h('div', { className: 'ml-exam-hud-top' }, [
        h('div', { className: 'ml-exam-timer-box' }, [
          h('span', { className: 'ml-exam-timer-lbl' }, s.paused ? 'מושהה' : 'זמן נותר'),
          timerValEl,
        ]),
        h('div', { className: 'ml-exam-hud-meta' }, [
          answeredBadge,
          s.flagged.size > 0
            ? h('span', { className: 'ml-badge ml-badge-warning' }, bidiNodes(`מסומנות: ${s.flagged.size}`))
            : null,
          exam.strictMode
            ? h('span', { className: 'ml-badge ml-badge-warning' }, 'מצב מחמיר')
            : null,
        ]),
        h('div', { className: 'ml-exam-hud-actions' }, [
          !exam.strictMode
            ? h(
                'button',
                {
                  type: 'button',
                  className: `ml-btn ml-exam-btn-xs${s.showQuickFormulas ? ' is-active' : ''}`,
                  'aria-expanded': s.showQuickFormulas ? 'true' : 'false',
                  onClick: () => {
                    s.showQuickFormulas = !s.showQuickFormulas;
                    renderQuizSubLab(host);
                  },
                },
                s.showQuickFormulas ? 'הסתר דף עזר' : 'נוסחאות מהירות'
              )
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-exam-btn-xs',
              'aria-pressed': s.paused ? 'true' : 'false',
              onClick: () => {
                if (s.paused) {
                  s.paused = false;
                  s.resumedAtMs = Date.now();
                } else {
                  pauseRunningExam();
                }
                renderQuizSubLab(host);
              },
            },
            s.paused ? 'המשך שעון' : 'השהה'
          ),
          submitBtnEl,
        ]),
      ]),
      h('div', { className: 'ml-exam-timer-track', 'aria-hidden': 'true' }, [timerBarFill]),
      confirmBarEl,
    ]);

    // Question Navigator Palette (store button refs for in-place status updates without destroying focus)
    const paletteBtns = [];
    const palette = h(
      'div',
      { className: 'ml-exam-palette', role: 'navigation', 'aria-label': 'ניווט בין שאלות המבחן' },
      exam.questions.map((item, idx) => {
        const val = s.responses[item.examQuestionId];
        const isAns = val !== undefined && val !== null && String(val).trim() !== '';
        const isFlag = s.flagged.has(item.examQuestionId);
        const isCur = idx === s.currentIdx;
        const palLabel = `שאלה ${idx + 1} — ${item.moduleShortTitle}, ${isAns ? 'נענתה' : 'לא נענתה'}${isFlag ? ', מסומנת לבדיקה' : ''}`;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `ml-exam-pal-btn${isCur ? ' is-current' : ''}${isAns ? ' is-answered' : ''}${isFlag ? ' is-flagged' : ''}`,
            'aria-current': isCur ? 'step' : null,
            'aria-label': palLabel,
            title: palLabel,
            onClick: () => {
              s.currentIdx = idx;
              s.confirmingSubmit = false;
              renderQuizSubLab(host);
            },
          },
          [
            h('span', { className: 'ltr', dir: 'ltr', 'aria-hidden': 'true' }, String(idx + 1)),
            isFlag ? h('span', { className: 'ml-exam-flag-dot', 'aria-hidden': 'true' }, '★') : null,
          ]
        );
        paletteBtns.push(btn);
        return btn;
      })
    );

    function syncAnsweredUi() {
      const curItem = exam.questions[s.currentIdx];
      const curVal = s.responses[curItem.examQuestionId];
      const isAns = curVal !== undefined && curVal !== null && String(curVal).trim() !== '';
      const isFlag = s.flagged.has(curItem.examQuestionId);
      const palBtn = paletteBtns[s.currentIdx];
      if (palBtn) {
        palBtn.classList.toggle('is-answered', isAns);
        const nextLabel = `שאלה ${s.currentIdx + 1} — ${curItem.moduleShortTitle}, ${isAns ? 'נענתה' : 'לא נענתה'}${isFlag ? ', מסומנת לבדיקה' : ''}`;
        palBtn.setAttribute('aria-label', nextLabel);
        palBtn.setAttribute('title', nextLabel);
      }
      setBidiContent(answeredBadge, `נענו ${countAnswered()} / ${exam.questionCount}`);
      if (s.confirmingSubmit) {
        s.confirmingSubmit = false;
        if (confirmBarEl && confirmBarEl.parentNode) confirmBarEl.parentNode.removeChild(confirmBarEl);
        submitBtnEl.textContent = 'הגש מבחן';
      }
    }

    // Optional Quick Formula Drawer (only in non-strict mode)
    const quickDrawer =
      !exam.strictMode && s.showQuickFormulas
        ? (() => {
            const sec = FORMULA_SHEET_SECTIONS.find((x) => x.moduleId === q.moduleId);
            return h('div', { className: 'ml-card ml-exam-quick-ref' }, [
              h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
                h('h3', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, bidiNodes(`עזר מהיר — ${sec ? sec.title : q.moduleTitle}`)),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ml-btn ml-exam-btn-xs',
                    onClick: () => {
                      s.showQuickFormulas = false;
                      renderQuizSubLab(host);
                    },
                  },
                  'סגור'
                ),
              ]),
              ...(sec ? sec.items.map((it) => h('div', { style: { marginBottom: '0.45rem' } }, [
                h('div', { style: { fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-secondary)' } }, bidiNodes(it.name)),
                mathBlock(it.formula),
              ])) : []),
            ]);
          })()
        : null;

    // Active Question Card (paused mask if paused)
    const qCard = h('div', { className: 'ml-card ml-exam-qcard' });
    if (s.paused) {
      qCard.appendChild(
        h('div', { style: { textAlign: 'center', padding: '2rem 1rem' } }, [
          h('h2', { style: { fontSize: 'var(--text-lg)' } }, 'המבחן מושהה זמנית'),
          h('p', {}, 'השעון נעצר וגוף השאלה הוסתר. לחץ "המשך מבחן" כדי לחזור לפתור.'),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-btn-primary',
              onClick: () => {
                s.paused = false;
                s.resumedAtMs = Date.now();
                renderQuizSubLab(host);
              },
            },
            'המשך מבחן'
          ),
        ])
      );
    } else {
      const isFlagged = s.flagged.has(q.examQuestionId);
      const currentVal = s.responses[q.examQuestionId] ?? '';

      const qHead = h('div', { className: 'ml-card-header', style: { marginBottom: '0.75rem' } }, [
        h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' } }, [
          h('h2', { style: { marginBottom: 0, fontSize: 'var(--text-base)' } }, [
            h('span', { className: 'ml-badge ml-badge-accent' }, bidiNodes(`שאלה ${s.currentIdx + 1} מתוך ${exam.questionCount}`)),
          ]),
          h('span', { className: 'ml-badge' }, bidiNodes(`0${q.moduleOrder} ${q.moduleTitle}`)),
        ]),
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-exam-btn-xs${isFlagged ? ' is-active' : ''}`,
            'aria-pressed': isFlagged ? 'true' : 'false',
            onClick: () => {
              if (s.flagged.has(q.examQuestionId)) s.flagged.delete(q.examQuestionId);
              else s.flagged.add(q.examQuestionId);
              renderQuizSubLab(host);
            },
          },
          [
            h('span', { 'aria-hidden': 'true' }, isFlagged ? '★' : '☆'),
            isFlagged ? ' מסומנת לבדיקה' : ' סמן לבדיקה',
          ]
        ),
      ]);

      const answerBox = h('div', { className: 'ml-exam-answer-box' });

      if (q.type === 'choice' && Array.isArray(q.choices)) {
        const choiceCards = [];
        const group = h('div', { className: 'ml-exam-choice-list' });
        q.choices.forEach((ch, cIdx) => {
          const inputId = `exam-q-${s.currentIdx}-opt-${cIdx}`;
          const checked = String(currentVal) === String(ch.value);
          const radio = h('input', {
            type: 'radio',
            name: `exam-q-${s.currentIdx}`,
            id: inputId,
            value: ch.value,
            checked,
            onChange: () => {
              s.responses[q.examQuestionId] = ch.value;
              choiceCards.forEach((cardEl, idx2) => {
                cardEl.classList.toggle('is-selected', idx2 === cIdx);
              });
              syncAnsweredUi();
            },
          });
          const labelContent = hasHebrew(ch.label)
            ? bidiNodes(ch.label)
            : h('span', { className: 'ltr', dir: 'ltr' }, ch.label);
          const cardEl = h('label', { htmlFor: inputId, className: `ml-exam-choice-card${checked ? ' is-selected' : ''}` }, [
            radio,
            h('span', {}, labelContent),
          ]);
          choiceCards.push(cardEl);
          group.appendChild(cardEl);
        });
        answerBox.appendChild(
          h('fieldset', { className: 'ml-choice-fieldset' }, [
            h('legend', { className: 'sr-only' }, `אפשרויות תשובה לשאלה ${s.currentIdx + 1}`),
            group,
          ])
        );
      } else {
        const input = h('input', {
          type: 'text',
          inputMode: 'decimal',
          dir: 'ltr',
          className: 'ml-input ml-input-num ml-exam-answer-input',
          value: String(currentVal),
          placeholder: '12.5 / -3.4e-2',
          'aria-label': `תשובה מספרית לשאלת המבחן${q.unit ? ` (${q.unit})` : ''}`,
          onInput: (e) => {
            s.responses[q.examQuestionId] = e.target.value;
            syncAnsweredUi();
          },
          onKeyDown: (e) => {
            if (e.key === 'Enter' && s.currentIdx < exam.questionCount - 1) {
              e.preventDefault();
              s.currentIdx++;
              renderQuizSubLab(host);
            }
          },
        });
        const unitBadge = q.unit
          ? hasHebrew(q.unit)
            ? h('span', { className: 'ml-badge ml-badge-accent' }, q.unit)
            : h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, q.unit)
          : null;
        answerBox.appendChild(
          h('div', { className: 'ml-field-row' }, [
            input,
            unitBadge,
          ])
        );
      }

      const navFooter = h('div', { className: 'ml-exam-q-footer' }, [
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn',
            disabled: s.currentIdx === 0,
            onClick: () => {
              if (s.currentIdx > 0) {
                s.currentIdx--;
                renderQuizSubLab(host);
              }
            },
          },
          [h('span', { 'aria-hidden': 'true' }, '→'), ' שאלה קודמת']
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-ghost',
            onClick: () => {
              stopTimer();
              s.phase = 'setup';
              s.exam = null;
              renderQuizSubLab(host);
            },
          },
          'בטל מבחן'
        ),
        s.currentIdx < exam.questionCount - 1
          ? h(
              'button',
              {
                type: 'button',
                className: 'ml-btn ml-btn-primary',
                onClick: () => {
                  s.currentIdx++;
                  renderQuizSubLab(host);
                },
              },
              ['שאלה הבאה ', h('span', { 'aria-hidden': 'true' }, '←')]
            )
          : h(
              'button',
              {
                type: 'button',
                className: 'ml-btn ml-btn-primary',
                onClick: () => {
                  submitActiveExam(false);
                  renderQuizSubLab(host);
                },
              },
              ['סיים והגש מבחן ', h('span', { 'aria-hidden': 'true' }, '✓')]
            ),
      ]);

      qCard.appendChild(qHead);
      qCard.appendChild(h('p', { className: 'ml-exam-prompt' }, bidiNodes(q.prompt)));
      if (!exam.strictMode && q.formulaHint) {
        qCard.appendChild(mathBlock(q.formulaHint));
      }
      qCard.appendChild(answerBox);
      qCard.appendChild(navFooter);
    }

    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.9rem' } }, [
      hud,
      palette,
      quickDrawer,
      qCard,
    ]);
    host.appendChild(wrap);
  }

  function renderQuizResults(host) {
    const s = state.session;
    const g = s.graded;

    const topCard = h('div', { className: 'ml-card' }, [
      h('div', { className: 'ml-exam-result-hero' }, [
        h('div', { className: 'ml-exam-gauge-box' }, [
          renderScoreGaugeSvg(g.scorePct, {
            title: `ציון ${g.grade.code}`,
            subtitle: g.grade.label,
          }),
        ]),
        h('div', { style: { flex: 1, minWidth: 'min(100%, 240px)' } }, [
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
            h('h2', { style: { marginBottom: 0 } }, g.passed ? 'עברת את המבחן בהצלחה!' : 'המבחן הושלם — מומלץ חיזוק ממוקד'),
            h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, `Seed #${g.seed}`),
          ]),
          h('div', { className: 'ml-kpi-grid' }, [
            kpiCard('תשובות נכונות', `${g.correctCount}/${g.totalCount}`),
            kpiCard('שגויות / לא נענו', `${g.wrongCount} / ${g.unansweredCount}`),
            kpiCard('זמן שנוצל', `${formatCountdown(g.elapsedSec)} / ${formatCountdown(g.durationSec)}`),
            kpiCard('ממוצע לשאלה', `${fmt(g.avgSecPerQuestion, 3)}`, 's'),
          ]),
          h('div', { className: 'ml-exam-result-actions ml-no-print' }, [
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn ml-btn-primary',
                onClick: () => {
                  state.config.seed = ((state.config.seed + 137) % 99991) + 1;
                  startNewExam(state.config.seed);
                  renderQuizSubLab(host);
                },
              },
              'מבחן חדש (גרעין חדש)'
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn',
                onClick: () => {
                  startNewExam(g.seed);
                  renderQuizSubLab(host);
                },
              },
              'נסה שוב אותו מבחן'
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn',
                onClick: () => {
                  s.phase = 'setup';
                  renderQuizSubLab(host);
                },
              },
              'שנה הגדרות מבחן'
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'ml-btn',
                onClick: () => {
                  activeSubLab = 'progress';
                  renderTab('solver');
                },
              },
              'לוח התקדמות'
            ),
          ]),
        ]),
      ]),
    ]);

    // Per-module CanvasPlot2D accuracy bar chart
    const modCanvas = h('canvas', {
      className: 'ml-plot-canvas',
      height: 250,
      'aria-label': 'גרף דיוק במבחן לפי מודולים',
    });
    const modPlotCard = h('div', { className: 'ml-card' }, [
      h('h3', { style: { marginBottom: '0.5rem' } }, 'פילוח ביצועים לפי מודול'),
      h('div', { className: 'ml-plot-card' }, [modCanvas]),
      h(
        'div',
        { className: 'ml-exam-mod-summary-strip', style: { marginTop: '0.75rem' } },
        g.perModuleList.map((pm) =>
          h('div', { className: 'ml-exam-mod-pill' }, [
            h('span', { style: { fontWeight: 700 } }, bidiNodes(`0${pm.order} ${pm.shortTitle}`)),
            h('span', { className: 'ltr num', dir: 'ltr' }, `${pm.correct}/${pm.total} (${Math.round(pm.accuracyPct)}%)`),
            pm.accuracyPct < 80
              ? h('a', { href: `#/${pm.moduleId}/theory`, className: 'ml-exam-inline-link ml-no-print' }, ['חזרה לתיאוריה ', h('span', { 'aria-hidden': 'true' }, '←')])
              : null,
          ])
        )
      ),
    ]);

    // Filterable Question-by-Question Review
    const filterBar = h('div', { className: 'ml-exam-review-filters ml-no-print', role: 'group', 'aria-label': 'סינון שאלות בסקירת המבחן' }, [
      { id: 'all', label: `כל השאלות (${g.totalCount})` },
      { id: 'missed', label: `שגויות / לא נענו (${g.wrongCount + g.unansweredCount})` },
      { id: 'correct', label: `נכונות (${g.correctCount})` },
    ].map((f) =>
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-exam-btn-xs${s.reviewFilter === f.id ? ' is-active' : ''}`,
          'aria-pressed': s.reviewFilter === f.id ? 'true' : 'false',
          onClick: () => {
            s.reviewFilter = f.id;
            renderQuizSubLab(host);
          },
        },
        bidiNodes(f.label)
      )
    ));

    const visibleResults = g.results.filter((r) => {
      if (s.reviewFilter === 'missed') return !r.isCorrect;
      if (s.reviewFilter === 'correct') return r.isCorrect;
      return true;
    });

    const reviewCards = visibleResults.map((r) => {
      const q = r.question;
      const expanded = s.expandedSolutions.has(r.examQuestionId);
      const badgeClass = r.isCorrect ? 'ml-badge-success' : r.status === 'unanswered' ? 'ml-badge-warning' : 'ml-badge-danger';
      const badgeText =
        r.isCorrect ? 'נכון ✓' : r.status === 'unanswered' ? 'לא נענה' : r.status === 'invalid' ? 'קלט לא תקין' : 'שגוי ✗';

      const resolveChoiceDisplay = (val) => {
        if (val === undefined || val === null || String(val).trim() === '') return '—';
        if (Array.isArray(q.choices)) {
          const hit = q.choices.find((c) => String(c.value) === String(val));
          if (hit && hit.label) return hit.label;
        }
        return String(val);
      };

      const ansCompareNodes =
        q.type === 'choice'
          ? bidiNodes(`תשובתך: ${resolveChoiceDisplay(r.userRaw)} | תשובה נכונה: ${resolveChoiceDisplay(r.expectedAnswer)}`)
          : bidiNodes(
              `תשובתך: ${r.userValue !== null ? fmt(r.userValue, 5) : (r.userRaw || '—')} | נכון: ${fmt(r.expectedAnswer, 5)}${q.unit ? ' ' + q.unit : ''}${r.relError !== null ? ` (שגיאה יחסית: ${fmt(r.relError * 100, 3)}%)` : ''}`
            );

      return h('div', { className: `ml-exam-review-item is-${r.isCorrect ? 'ok' : 'bad'}` }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.45rem' } }, [
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' } }, [
            h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, `#${r.questionNumber}`),
            h('span', { className: 'ml-badge' }, bidiNodes(`0${q.moduleOrder} ${r.moduleShortTitle}`)),
            h('span', { className: `ml-badge ${badgeClass}` }, badgeText),
          ]),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-exam-btn-xs ml-no-print',
              'aria-expanded': expanded ? 'true' : 'false',
              onClick: () => {
                if (expanded) s.expandedSolutions.delete(r.examQuestionId);
                else s.expandedSolutions.add(r.examQuestionId);
                renderQuizSubLab(host);
              },
            },
            expanded ? 'הסתר פתרון' : 'הצג פתרון צעד-אחר-צעד'
          ),
        ]),
        h('p', { style: { color: 'var(--text-primary)', marginBottom: '0.4rem' } }, bidiNodes(q.prompt)),
        h('div', { className: 'ml-exam-ans-compare' }, ansCompareNodes),
        expanded
          ? h('div', { style: { marginTop: '0.75rem' } }, [
              q.steps && q.steps.length > 0
                ? createStepsView(q.steps, { headingTag: 'h4' })
                : mathBlock(`Answer = ${q.answer}${q.unit && !hasHebrew(q.unit) ? ' ' + q.unit : ''}`),
            ])
          : null,
      ]);
    });

    const reviewSection = h('div', { className: 'ml-card' }, [
      h('div', { className: 'ml-card-header' }, [
        h('h3', { style: { marginBottom: 0 } }, 'סקירת תשובות ופתרונות מלאים'),
        filterBar,
      ]),
      reviewCards.length > 0
        ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.75rem' } }, reviewCards)
        : h('p', { style: { marginBottom: 0 } }, 'אין שאלות בקטגוריית הסינון שנבחרה.'),
    ]);

    host.appendChild(
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } }, [
        topCard,
        modPlotCard,
        reviewSection,
      ])
    );

    // Mount CanvasPlot2D after canvas is in DOM
    const bars = g.perModuleList.map((pm, idx) => ({
      x: idx + 1,
      y: pm.accuracyPct,
    }));
    const plot = new CanvasPlot2D(modCanvas, {
      title: 'אחוז הצלחה לפי מודול במבחן (%)',
      xLabel: 'אינדקס מודול (לפי סדר המקרא למטה)',
      yLabel: 'דיוק [%]',
      height: 250,
      xMin: 0.3,
      xMax: Math.max(1.7, bars.length + 0.7),
      yMin: 0,
      yMax: 108,
      includeZeroY: true,
      hLines: [{ y: PASS_THRESHOLD_PCT, dash: [5, 5], label: `סף מעבר ${PASS_THRESHOLD_PCT}%` }],
      series: [
        {
          label: 'דיוק במודול (%)',
          x: bars.map((b) => b.x),
          y: bars.map((b) => b.y),
          type: 'scatter',
          marker: 'circle',
          markerSize: 4,
        },
      ],
      customOverlay: makeBarOverlay(bars),
    });
    activePlots.push(plot);
  }

  // =========================================================================
  // SUB-LAB B: LOCAL PROGRESS DASHBOARD (localStorage)
  // =========================================================================
  function renderProgressSubLab(host) {
    destroyPlots();
    stopTimer();
    clear(host);

    const rawState = storage ? storage.getState() : { progress: {}, examHistory: [] };
    const analytics = computeProgressAnalytics(rawState, EXAM_MODULE_IDS);
    const { practice, exams } = analytics;

    // 1. Readiness Hero & KPI strip
    const trendLabel = exams.trend.valid
      ? `${exams.trend.slope >= 0 ? '+' : ''}${fmt(exams.trend.slope, 3)} נק׳/מבחן`
      : 'נדרשים ≥2 מבחנים';

    const heroCard = h('div', { className: 'ml-card' }, [
      h('div', { className: 'ml-exam-result-hero' }, [
        h('div', { className: 'ml-exam-gauge-box' }, [
          renderScoreGaugeSvg(analytics.readinessIndex, {
            title: 'מדד מוכנות כולל',
            subtitle: analytics.readinessGrade.label,
          }),
        ]),
        h('div', { style: { flex: 1, minWidth: 'min(100%, 240px)' } }, [
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
            h('h2', { style: { marginBottom: 0 } }, bidiNodes('לוח מעקב התקדמות מקומי (localStorage)')),
            h('span', { className: 'ml-badge ml-badge-success ltr', dir: 'ltr' }, 'mechlab_state_v1'),
          ]),
          h('div', { className: 'ml-kpi-grid' }, [
            kpiCard('שאלות תרגול שנפתרו', `${practice.totalSolved}/${practice.totalAvailable}`),
            kpiCard('מבחנים שבוצעו', String(exams.attemptCount)),
            kpiCard('ציון ממוצע / שיא', exams.attemptCount > 0 ? `${Math.round(exams.meanScore)}% / ${Math.round(exams.bestScore)}%` : '—'),
            kpiCard('מגמת שיפור (OLS)', trendLabel),
          ]),
          h('div', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)', overflowWrap: 'anywhere' } }, [
            'נוסחת מדד המוכנות: ',
            h('span', { className: 'ltr num', dir: 'ltr' }, 'R = 0.45·Practice% + 0.40·Exam(last ≤5)% + 0.15·Coverage%'),
          ]),
        ]),
      ]),
    ]);

    // 2. Dual CanvasPlot2D analytics charts
    const trendCanvas = h('canvas', { className: 'ml-plot-canvas', height: 240, 'aria-label': 'גרף מגמת ציונים במבחנים' });
    const modCanvas = h('canvas', { className: 'ml-plot-canvas', height: 240, 'aria-label': 'השוואת שליטה לפי מודול' });

    const chartsRow = h('div', { className: 'ml-grid-2' }, [
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('מגמת ציונים במבחנים + קו רגרסיה (OLS)')),
        h('div', { className: 'ml-plot-card' }, [trendCanvas]),
      ]),
      h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('שליטה לפי מודול: תרגול מול מבחן (%)')),
        h('div', { className: 'ml-plot-card' }, [modCanvas]),
      ]),
    ]);

    // 3. 7-Module Mastery Matrix with direct quick-jump links
    const matrixGrid = h(
      'div',
      { className: 'ml-exam-mod-matrix' },
      analytics.moduleBreakdown.map((m) => {
        const stBadge =
          m.status === 'mastered'
            ? { cls: 'ml-badge-success', txt: 'שולט' }
            : m.status === 'in-progress'
              ? { cls: 'ml-badge-accent', txt: 'בתהליך' }
              : { cls: '', txt: 'טרם הותחל' };

        return h('div', { className: 'ml-exam-mod-card' }, [
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.35rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' } }, [
            h('span', { style: { fontWeight: 700, fontSize: 'var(--text-sm)' } }, bidiNodes(`0${m.order} ${m.title}`)),
            h('span', { className: `ml-badge ${stBadge.cls}` }, stBadge.txt),
          ]),
          h('div', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' } }, [
            h('span', {}, bidiNodes(`תרגול: ${m.solved}/${m.total}`)),
            h('span', { className: 'ltr num', dir: 'ltr' }, `${Math.round(m.practicePct)}%`),
          ]),
          h('div', { className: 'ml-progress', style: { marginBottom: '0.45rem' } }, [
            h('div', { className: 'ml-progress-bar', style: { width: `${Math.round(m.practicePct)}%` } }),
          ]),
          h('div', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: '0.55rem' } }, bidiNodes(
            m.examTotal > 0
              ? `דיוק מצטבר במבחנים: ${m.examCorrect}/${m.examTotal} (${Math.round(m.examAccuracyPct)}%)`
              : 'טרם נבחן במבחן מתוזמן'
          )),
          h('div', { className: 'ml-no-print', style: { display: 'flex', gap: '0.4rem', flexWrap: 'wrap' } }, [
            h('a', { href: `#/${m.moduleId}/theory`, className: 'ml-btn ml-exam-btn-xs' }, 'תיאוריה'),
            h('a', { href: `#/${m.moduleId}/practice`, className: 'ml-btn ml-exam-btn-xs' }, 'תרגול'),
          ]),
        ]);
      })
    );

    const matrixCard = h('div', { className: 'ml-card' }, [
      h('h3', { style: { marginBottom: '0.75rem' } }, 'מיפוי שליטה ב-7 מודולי הליבה'),
      matrixGrid,
    ]);

    // 4. Personalized study recommendations
    const recCard = h('div', { className: 'ml-card' }, [
      h('h3', { style: { marginBottom: '0.6rem' } }, 'המלצות מיקוד להמשך למידה'),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '0.5rem' } },
        analytics.recommendations.map((rec) =>
          h('div', { className: 'ml-exam-rec-row' }, [
            h('div', {}, [
              h('strong', {}, bidiNodes(rec.title)),
              h('div', { style: { fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' } }, bidiNodes(rec.reason)),
            ]),
            h('a', { href: `#/${rec.moduleId}/practice`, className: 'ml-btn ml-exam-btn-xs ml-no-print' }, ['לתרגול ', h('span', { 'aria-hidden': 'true' }, '←')]),
          ])
        )
      ),
    ]);

    // 5. Recent Exam History Table
    const histCard = h('div', { className: 'ml-card' }, [
      h('div', { className: 'ml-card-header' }, [
        h('h3', { style: { marginBottom: 0 } }, bidiNodes(`היסטוריית מבחנים (אחרונים: ${exams.attemptCount}/25)`)),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-primary ml-exam-btn-xs ml-no-print',
            onClick: () => {
              activeSubLab = 'quiz';
              renderTab('solver');
            },
          },
          ['מבחן חדש ', h('span', { 'aria-hidden': 'true' }, '+')]
        ),
      ]),
      exams.recentFirst.length > 0
        ? h('div', { className: 'ml-table-wrap' }, [
            h('table', { className: 'ml-table' }, [
              h('thead', {}, [
                h('tr', {}, [
                  h('th', { scope: 'col' }, 'תאריך'),
                  h('th', { scope: 'col' }, 'מתכונת / גרעין'),
                  h('th', { scope: 'col' }, 'ציון'),
                  h('th', { scope: 'col' }, 'נכונות'),
                  h('th', { scope: 'col' }, 'זמן'),
                ]),
              ]),
              h(
                'tbody',
                {},
                exams.recentFirst.map((att) =>
                  h('tr', {}, [
                    h('td', { className: 'ltr num', dir: 'ltr' }, formatDateHe(att.date)),
                    h('td', { className: 'ltr num', dir: 'ltr' }, `${att.presetId || 'exam'}${att.seed ? ` (#${att.seed})` : ''}`),
                    h('td', {}, [
                      h(
                        'span',
                        { className: `ml-badge ltr ${att.passed ? 'ml-badge-success' : 'ml-badge-danger'}`, dir: 'ltr' },
                        `${fmt(att.score, 3)}%`
                      ),
                    ]),
                    h('td', { className: 'ltr num', dir: 'ltr' }, `${att.correct}/${att.total}`),
                    h('td', { className: 'ltr num', dir: 'ltr' }, att.durationSec > 0 ? `${formatCountdown(att.elapsedSec)} / ${formatCountdown(att.durationSec)}` : '—'),
                  ])
                )
              ),
            ]),
          ])
        : h('p', { style: { marginBottom: 0 } }, 'טרם בוצעו מבחנים מתוזמנים. עבור ללשונית "מבחן מתוזמן מעורב" כדי להפעיל את המבחן הראשון שלך.'),
    ]);

    // 6. Offline JSON Backup / Restore & Safe Reset
    const pUi = state.progressUi;
    const importArea = h(
      'textarea',
      {
        id: 'exam-json-import',
        className: 'ml-input ml-exam-json-area ltr',
        dir: 'ltr',
        rows: 4,
        placeholder: '{"schema":"mechlab-progress-v1","progress":{},"examHistory":[]}',
        'aria-label': 'ייבוא גיבוי התקדמות בפורמט JSON',
        onInput: (e) => {
          pUi.importText = e.target.value;
        },
      },
      pUi.importText || ''
    );
    importArea.value = pUi.importText || '';

    let exportArea = null;
    if (pUi.exportText) {
      exportArea = h(
        'textarea',
        {
          id: 'exam-json-export',
          className: 'ml-input ml-exam-json-area ltr',
          dir: 'ltr',
          rows: 5,
          readOnly: true,
          'aria-label': 'גיבוי JSON מיוצא',
        },
        pUi.exportText
      );
      exportArea.value = pUi.exportText;
    }

    const dataCard = h('div', { className: 'ml-card ml-no-print' }, [
      h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('גיבוי, שחזור ואיפוס נתונים מקומיים (Offline JSON)')),
      pUi.statusMsg
        ? h(
            'div',
            {
              className: `ml-feedback ${pUi.statusMsg.tone === 'ok' ? 'is-correct' : 'is-wrong'}`,
              role: pUi.statusMsg.tone === 'ok' ? 'status' : 'alert',
              style: { marginTop: 0, marginBottom: '0.75rem' },
            },
            bidiNodes(pUi.statusMsg.text)
          )
        : null,
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' } }, [
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn',
            onClick: () => {
              pUi.exportText = serializeProgressSnapshot(rawState);
              pUi.statusMsg = { tone: 'ok', text: 'נוצר גיבוי JSON מלא — ניתן להעתיק ולשמור בקובץ טקסט מקומי.' };
              renderProgressSubLab(host);
            },
          },
          bidiNodes('ייצא התקדמות ל-JSON')
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn',
            onClick: () => {
              try {
                const parsed = parseProgressSnapshot(pUi.importText);
                const merged = mergeProgressSnapshots(rawState, parsed);
                if (storage && typeof storage.replaceProgressData === 'function') {
                  storage.replaceProgressData(merged);
                }
                pUi.importText = '';
                pUi.statusMsg = { tone: 'ok', text: 'הגיבוי יובא ומוזג בהצלחה ל-localStorage!' };
              } catch (err) {
                pUi.statusMsg = { tone: 'err', text: err.message || 'שגיאה בקריאת קובץ הגיבוי.' };
              }
              renderProgressSubLab(host);
            },
          },
          bidiNodes('ייבא ומזג JSON')
        ),
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ${pUi.confirmReset ? 'ml-exam-danger-btn' : ''}`,
            onClick: () => {
              if (!pUi.confirmReset) {
                pUi.confirmReset = true;
                pUi.statusMsg = { tone: 'err', text: 'לחיצה נוספת על "אשר איפוס מלא" תמחק את כל היסטוריית המבחנים והתרגול המקומית.' };
                renderProgressSubLab(host);
                return;
              }
              if (storage && typeof storage.resetProgress === 'function') {
                storage.resetProgress();
              }
              pUi.confirmReset = false;
              pUi.exportText = '';
              pUi.statusMsg = { tone: 'ok', text: 'כל נתוני ההתקדמות המקומיים אופסו בהצלחה.' };
              renderProgressSubLab(host);
            },
          },
          pUi.confirmReset ? 'אשר איפוס מלא' : 'אפס התקדמות מקומית'
        ),
        pUi.confirmReset
          ? h(
              'button',
              {
                type: 'button',
                className: 'ml-btn',
                onClick: () => {
                  pUi.confirmReset = false;
                  pUi.statusMsg = null;
                  renderProgressSubLab(host);
                },
              },
              'ביטול'
            )
          : null,
      ]),
      exportArea
        ? h('div', { style: { marginBottom: '0.75rem' } }, [
            h('label', { htmlFor: 'exam-json-export', style: { display: 'block', fontSize: 'var(--text-xs)', fontWeight: 700, marginBottom: '0.25rem' } }, 'פלט גיבוי (העתק ושמור):'),
            exportArea,
          ])
        : null,
      h('label', { htmlFor: 'exam-json-import', style: { display: 'block', fontSize: 'var(--text-xs)', fontWeight: 700, marginBottom: '0.25rem' } }, bidiNodes('ייבוא גיבוי JSON (הדבק כאן ולחץ "ייבא ומזג JSON"):')),
      importArea,
    ]);

    host.appendChild(
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } }, [
        heroCard,
        chartsRow,
        matrixCard,
        recCard,
        histCard,
        dataCard,
      ])
    );

    // Mount CanvasPlot2D #1: Exam Score History + OLS Trend
    const xs = exams.chronological.map((_, i) => i + 1);
    const ys = exams.scores;
    const trendSeries = [];
    if (xs.length > 0) {
      trendSeries.push({
        label: 'ציון מבחן (%)',
        x: xs,
        y: ys,
        type: 'line',
        lineWidth: 2,
      });
      trendSeries.push({
        label: 'נקודות ניסיון',
        x: xs,
        y: ys,
        type: 'scatter',
        marker: 'circle',
        markerSize: 4.5,
      });
      if (exams.trend.valid) {
        const x0 = xs[0];
        const x1 = xs[xs.length - 1];
        trendSeries.push({
          label: 'קו מגמה OLS',
          x: [x0, x1],
          y: [
            Math.max(0, Math.min(100, exams.trend.intercept + exams.trend.slope * x0)),
            Math.max(0, Math.min(100, exams.trend.intercept + exams.trend.slope * x1)),
          ],
          type: 'line',
          dash: [6, 4],
          lineWidth: 2,
        });
      }
    }

    const pTrend = new CanvasPlot2D(trendCanvas, {
      title: xs.length > 0 ? 'התקדמות ציונים לאורך מבחנים' : 'בצע מבחן כדי לראות גרף מגמה',
      xLabel: 'מספר מבחן',
      yLabel: 'ציון [%]',
      height: 240,
      xMin: xs.length > 0 ? 0.5 : 0,
      xMax: Math.max(2.5, xs.length + 0.5),
      yMin: 0,
      yMax: 105,
      hLines: [{ y: PASS_THRESHOLD_PCT, dash: [5, 5], label: `סף מעבר ${PASS_THRESHOLD_PCT}%` }],
      series: trendSeries,
    });
    activePlots.push(pTrend);

    // Mount CanvasPlot2D #2: Practice vs Exam Accuracy across Modules 1–7
    const practiceBars = analytics.moduleBreakdown.map((m) => ({ x: m.order, y: m.practicePct }));
    const examPoints = analytics.moduleBreakdown
      .filter((m) => m.examAccuracyPct !== null)
      .map((m) => ({ x: m.order, y: m.examAccuracyPct }));

    const pMod = new CanvasPlot2D(modCanvas, {
      title: 'מודולים 1–7: תרגול (עמודות) מול מבחן (נקודות)',
      xLabel: 'מספר מודול (1..7)',
      yLabel: 'שליטה [%]',
      height: 240,
      xMin: 0.3,
      xMax: 7.7,
      yMin: 0,
      yMax: 108,
      hLines: [{ y: 80, dash: [4, 4], label: 'יעד שליטה 80%' }],
      series: [
        {
          label: 'תרגול (%)',
          x: practiceBars.map((b) => b.x),
          y: practiceBars.map((b) => b.y),
          type: 'scatter',
          marker: 'ring',
          markerSize: 3,
        },
        ...(examPoints.length > 0
          ? [
              {
                label: 'דיוק במבחנים (%)',
                x: examPoints.map((p) => p.x),
                y: examPoints.map((p) => p.y),
                type: 'scatter',
                marker: 'circle',
                markerSize: 5.5,
              },
            ]
          : []),
      ],
      customOverlay: makeBarOverlay(practiceBars, { widthFrac: 0.45 }),
    });
    activePlots.push(pMod);
  }

  // =========================================================================
  // SUB-LAB C: PRINTABLE A4 FORMULA SHEET
  // =========================================================================
  function renderFormulaSubLab(host) {
    destroyPlots();
    stopTimer();
    clear(host);
    renderFormulaSheetView(host, state.formulaSheet);
  }

  // =========================================================================
  // TAB 3: LIVE HEBREW STEP-BY-STEP DERIVATIONS
  // =========================================================================
  function renderStepsTab(host) {
    destroyPlots();
    stopTimer();
    clear(host);

    const switcher = h(
      'div',
      { className: 'ml-exam-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת סוג ניתוח צעד-אחר-צעד', style: { marginBottom: '1rem' } },
      [
        { id: 'exam', label: 'ניתוח ותיקון המבחן האחרון' },
        { id: 'analytics', label: 'גזירת מדד המוכנות ומגמת ההתקדמות' },
      ].map((item) =>
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-exam-steps-btn${activeStepsView === item.id ? ' is-active' : ''}`,
            'aria-pressed': activeStepsView === item.id ? 'true' : 'false',
            onClick: () => {
              activeStepsView = item.id;
              renderStepsTab(host);
            },
          },
          item.label
        )
      )
    );

    host.appendChild(switcher);

    if (activeStepsView === 'exam') {
      let graded = state.session.graded;
      let isDemo = false;
      if (!graded) {
        // Generate a deterministic illustrative walkthrough so Tab 3 is always rich and educational
        isDemo = true;
        const sampleExam = composeExam(MODULE_PRACTICE_BANKS, {
          seed: state.config.seed,
          moduleIds: EXAM_MODULE_IDS,
          questionCount: 7,
          durationSec: 12 * 60,
          shuffleOrder: false,
          presetId: 'demo-walkthrough',
        });
        const sampleResponses = {};
        sampleExam.questions.forEach((q, idx) => {
          if (idx < 5) {
            sampleResponses[q.examQuestionId] = q.answer;
          } else if (idx === 5 && q.type === 'number') {
            sampleResponses[q.examQuestionId] = Number(q.answer) * 1.12;
          }
          // leave idx === 6 unanswered to demonstrate all 3 grading states
        });
        graded = gradeExam(sampleExam, sampleResponses, { elapsedSec: 490, timedOut: false });
      }

      host.appendChild(
        h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
          h('div', { className: 'ml-card-header', style: { marginBottom: '0.35rem' } }, [
            h('h2', { style: { marginBottom: 0 } }, isDemo ? 'דוגמת ניתוח ובדיקת מבחן צעד-אחר-צעד (המחשה)' : 'ניתוח ותיקון המבחן האחרון שלך צעד-אחר-צעד'),
            isDemo
              ? h('span', { className: 'ml-badge ml-badge-warning' }, 'מבחן הדגמה')
              : h('span', { className: 'ml-badge ml-badge-success ltr', dir: 'ltr' }, `Seed #${graded.seed}`),
          ]),
          h(
            'p',
            { style: { marginBottom: 0 } },
            isDemo
              ? 'טרם הגשת מבחן במפגש הנוכחי — להלן פירוט מדגים של מנוע הבדיקה, חישוב הציון, סף הסבילות ופירוק השאלות. הגש מבחן בלשונית המעבדה כדי לראות את הפירוט האישי שלך.'
              : 'פירוט מלא של חישוב הציון, ניצול הזמן, פילוח המודולים ובדיקת הסבילות המספרית עבור כל שאלה במבחן שהגשת.'
          ),
        ])
      );
      host.appendChild(createStepsView(buildExamGradingSteps(graded)));
    } else {
      const rawState = storage ? storage.getState() : { progress: {}, examHistory: [] };
      const analytics = computeProgressAnalytics(rawState, EXAM_MODULE_IDS);
      host.appendChild(
        h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
          h('h2', { style: { marginBottom: '0.35rem' } }, 'גזירת מדד המוכנות והסטטיסטיקה מהנתונים המקומיים'),
          h('p', { style: { marginBottom: 0 } }, 'חישוב שקוף צעד-אחר-צעד של כל מדדי הלמידה המופיעים בלוח ההתקדמות המקומי שלך.'),
        ])
      );
      host.appendChild(createStepsView(buildAnalyticsSteps(analytics)));
    }
  }

  // =========================================================================
  // MAIN TAB ROUTER
  // =========================================================================
  function renderTab(tabId) {
    activeTab = tabId;
    body.setAttribute('aria-labelledby', `exam-tab-${tabId}`);
    if (state.session.phase === 'running' && (tabId !== 'solver' || activeSubLab !== 'quiz')) {
      pauseRunningExam();
    }
    destroyPlots();
    stopTimer();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderExamTheory());
    } else if (tabId === 'solver') {
      const subHost = h('div', {
        id: 'exam-subpanel',
        role: 'tabpanel',
        'aria-labelledby': `exam-subtab-${activeSubLab}`,
      });
      const subButtons = [];

      function selectSubLab(nextId, focusBtn = false) {
        if (activeSubLab === 'quiz' && nextId !== 'quiz' && state.session.phase === 'running') {
          pauseRunningExam();
        }
        activeSubLab = nextId;
        subHost.setAttribute('aria-labelledby', `exam-subtab-${activeSubLab}`);
        for (const item of subButtons) {
          const selected = item.id === activeSubLab;
          item.btn.classList.toggle('is-active', selected);
          item.btn.setAttribute('aria-selected', selected ? 'true' : 'false');
          item.btn.tabIndex = selected ? 0 : -1;
          if (selected && focusBtn) item.btn.focus();
        }
        if (activeSubLab === 'quiz') renderQuizSubLab(subHost);
        else if (activeSubLab === 'progress') renderProgressSubLab(subHost);
        else renderFormulaSubLab(subHost);
      }

      const subNav = h(
        'div',
        { className: 'ml-exam-subnav ml-no-print', style: { marginBottom: '1rem' }, role: 'tablist', 'aria-label': 'תתי-לשוניות מצב מבחן' },
        subLabs.map((sl, idx) => {
          const isSelected = activeSubLab === sl.id;
          const btn = h(
            'button',
            {
              type: 'button',
              role: 'tab',
              id: `exam-subtab-${sl.id}`,
              'aria-controls': 'exam-subpanel',
              'aria-selected': isSelected ? 'true' : 'false',
              tabIndex: isSelected ? 0 : -1,
              className: `ml-btn ml-exam-subnav-btn${isSelected ? ' is-active' : ''}`,
              onClick: () => selectSubLab(sl.id, false),
              onKeyDown: (e) => {
                // RTL arrow keys: ArrowLeft moves forward visually, ArrowRight moves backward
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  const dir = e.key === 'ArrowLeft' ? 1 : -1;
                  const nextIdx = (idx + dir + subLabs.length) % subLabs.length;
                  selectSubLab(subLabs[nextIdx].id, true);
                } else if (e.key === 'Home') {
                  e.preventDefault();
                  selectSubLab(subLabs[0].id, true);
                } else if (e.key === 'End') {
                  e.preventDefault();
                  selectSubLab(subLabs[subLabs.length - 1].id, true);
                }
              },
            },
            bidiNodes(sl.label)
          );
          subButtons.push({ id: sl.id, btn });
          return btn;
        })
      );

      body.appendChild(subNav);
      body.appendChild(subHost);

      if (activeSubLab === 'quiz') renderQuizSubLab(subHost);
      else if (activeSubLab === 'progress') renderProgressSubLab(subHost);
      else renderFormulaSubLab(subHost);
    } else if (tabId === 'steps') {
      renderStepsTab(body);
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'exam',
          generateProblems: generateExamPracticeProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'exam-tab',
    panelId: 'exam-tabpanel',
    ariaLabel: 'לשוניות מודול מצב מבחן ודף נוסחאות',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    stopTimer();
    destroyPlots();
  };
}
