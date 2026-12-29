/**
 * Shared accessible UI components used across all 8 MechLab study modules:
 * - Module tab bar (Theory / Interactive Solver / Step-by-step / Practice)
 * - Synchronized range + numeric slider field
 * - Hebrew step-by-step derivation renderer
 * - Practice problem runner with analytic numeric/choice verification
 */

import { approxEqual, formatNum } from '../core/math.js';
import { h, clear, mathBlock, hasHebrew, bidiNodes } from './dom.js';

/**
 * Accessible ARIA tablist supporting ArrowLeft/ArrowRight/Home/End keyboard navigation.
 */
export function createTabBar(tabs, activeId, onChange, { idPrefix = 'tab', panelId = null, ariaLabel = 'לשוניות מודול' } = {}) {
  const tabButtons = [];
  const bar = h('div', { className: 'ml-tabs ml-no-print', role: 'tablist', 'aria-label': ariaLabel });

  function select(id, focusBtn = false) {
    for (const { id: tid, btn } of tabButtons) {
      const selected = tid === id;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
      if (selected && focusBtn) btn.focus();
    }
    onChange(id);
  }

  tabs.forEach((tab, idx) => {
    const isSelected = tab.id === activeId;
    const btn = h(
      'button',
      {
        type: 'button',
        className: 'ml-tab',
        role: 'tab',
        id: `${idPrefix}-${tab.id}`,
        'aria-controls': panelId || null,
        'aria-selected': isSelected ? 'true' : 'false',
        tabIndex: isSelected ? 0 : -1,
        onClick: () => select(tab.id),
        onKeyDown: (e) => {
          // RTL arrow keys: ArrowLeft moves forward visually, ArrowRight moves backward
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            const dir = e.key === 'ArrowLeft' ? 1 : -1;
            const next = (idx + dir + tabs.length) % tabs.length;
            select(tabs[next].id, true);
          } else if (e.key === 'Home') {
            e.preventDefault();
            select(tabs[0].id, true);
          } else if (e.key === 'End') {
            e.preventDefault();
            select(tabs[tabs.length - 1].id, true);
          }
        },
      },
      bidiNodes(tab.label)
    );
    tabButtons.push({ id: tab.id, btn });
    bar.appendChild(btn);
  });

  return { element: bar, select };
}

/**
 * Linked range slider + numeric input with unit readout.
 */
export function createSliderField({ id, label, min, max, step = 0.1, value, unit = '', onChange }) {
  const numAria = `${label}${unit ? ` (${unit})` : ''} — ערך מספרי`;
  const numInput = h('input', {
    id: `${id}-num`,
    type: 'number',
    className: 'ml-input ml-input-num',
    dir: 'ltr',
    min,
    max,
    step,
    value,
    'aria-label': numAria,
  });

  const rangeInput = h('input', {
    id,
    type: 'range',
    className: 'ml-range',
    dir: 'ltr',
    min,
    max,
    step,
    value,
    'aria-label': label,
  });

  const emit = (raw) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    rangeInput.value = String(parsed);
    numInput.value = String(parsed);
    if (typeof onChange === 'function') onChange(parsed);
  };

  rangeInput.addEventListener('input', () => emit(rangeInput.value));
  numInput.addEventListener('change', () => emit(numInput.value));

  const unitBadge = unit
    ? hasHebrew(unit)
      ? h('span', { className: 'ml-badge' }, unit)
      : h('span', { className: 'ml-badge ltr', dir: 'ltr' }, unit)
    : null;

  const field = h('div', { className: 'ml-field' }, [
    h('div', { className: 'ml-field-head' }, [
      h('label', { htmlFor: id }, bidiNodes(label)),
      unitBadge,
    ]),
    h('div', { className: 'ml-field-row' }, [rangeInput, numInput]),
  ]);

  return {
    element: field,
    setValue(v) {
      rangeInput.value = String(v);
      numInput.value = String(v);
    },
    getValue() {
      return Number(numInput.value);
    },
  };
}

/**
 * Render an ordered Hebrew step-by-step solution list.
 * Each step: `{ title, explanation?, formula?, result? }`
 */
export function createStepsView(steps, { headingTag = 'h3' } = {}) {
  const list = h('ol', { className: 'ml-steps' });
  steps.forEach((step, idx) => {
    let resultBadge = null;
    if (step.result) {
      const resIsHe = hasHebrew(step.result);
      resultBadge = resIsHe
        ? h('div', { className: 'ml-badge ml-badge-accent', dir: 'rtl' }, bidiNodes(step.result))
        : h('div', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, step.result);
    }

    list.appendChild(
      h('li', { className: 'ml-step' }, [
        h('div', { className: 'ml-step-num', 'aria-hidden': 'true' }, String(idx + 1)),
        h('div', { style: { minWidth: 0 } }, [
          h(headingTag, {}, bidiNodes(step.title)),
          step.explanation ? h('p', {}, bidiNodes(step.explanation)) : null,
          step.formula ? mathBlock(step.formula) : null,
          resultBadge,
        ]),
      ])
    );
  });
  return list;
}

/**
 * Reusable interactive Practice Problem Runner for modules (8+ generated problems).
 */
export function createPracticeRunner({ moduleId, generateProblems, storage }) {
  let seed = (Date.now() & 0xffff) || 42;
  let problems = generateProblems(seed);
  let currentIdx = 0;
  const solvedIds = new Set();

  const root = h('div', { className: 'ml-card' });

  function render(focusHeading = false) {
    clear(root);
    const p = problems[currentIdx];
    let solutionVisible = false;

    const solvedCountSpan = h('span', { className: 'ltr', dir: 'ltr' }, `${solvedIds.size}/${problems.length}`);
    const solvedBadge = h('div', { className: 'ml-badge ml-badge-success' }, [
      'נפתרו נכון: ',
      solvedCountSpan,
    ]);

    const questionHeading = h(
      'h2',
      { style: { marginBottom: '0.2rem', fontSize: 'var(--text-lg)' }, tabIndex: -1 },
      `שאלה ${currentIdx + 1} מתוך ${problems.length}`
    );

    const header = h('div', { className: 'ml-card-header' }, [
      h('div', {}, [
        questionHeading,
        solvedBadge,
      ]),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.5rem' } }, [
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn',
            onClick: () => {
              seed = (seed + 137) % 100000;
              problems = generateProblems(seed);
              currentIdx = 0;
              solvedIds.clear();
              render(true);
            },
          },
          'סט שאלות חדש'
        ),
      ]),
    ]);

    const feedbackBox = h('div', { role: 'status', 'aria-live': 'polite' });
    const solutionBox = h('div', { style: { marginTop: '1rem' } });

    const answerArea = h('div', { style: { marginTop: '0.75rem' } });
    let getUserAnswer;
    let checkTrigger = () => {};

    if (p.type === 'choice' && Array.isArray(p.choices)) {
      let selectedVal = null;
      const fieldset = h('fieldset', { className: 'ml-choice-fieldset' }, [
        h('legend', { className: 'sr-only' }, `אפשרויות תשובה לשאלה ${currentIdx + 1}`),
      ]);
      const group = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.5rem' } });
      p.choices.forEach((ch, idx) => {
        const inputId = `q-${moduleId}-${currentIdx}-${idx}`;
        const radio = h('input', {
          type: 'radio',
          name: `q-${moduleId}-${currentIdx}`,
          id: inputId,
          value: ch.value,
          onChange: () => {
            selectedVal = ch.value;
          },
        });
        const labelContent = hasHebrew(ch.label)
          ? bidiNodes(ch.label)
          : h('span', { className: 'ltr', dir: 'ltr' }, ch.label);
        group.appendChild(
          h(
            'label',
            {
              htmlFor: inputId,
              className: 'ml-choice-option',
            },
            [radio, h('span', {}, labelContent)]
          )
        );
      });
      fieldset.appendChild(group);
      answerArea.appendChild(fieldset);
      getUserAnswer = () => selectedVal;
    } else {
      const input = h('input', {
        type: 'number',
        step: 'any',
        inputmode: 'decimal',
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: 'min(12rem, 100%)' },
        placeholder: 'הקלד תשובה...',
        'aria-label': `תשובה מספרית${p.unit ? ` (${p.unit})` : ''}`,
        onKeyDown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            checkTrigger();
          }
        },
      });
      const unitBadge = p.unit
        ? hasHebrew(p.unit)
          ? h('span', { className: 'ml-badge' }, p.unit)
          : h('span', { className: 'ml-badge ltr', dir: 'ltr' }, p.unit)
        : null;
      answerArea.appendChild(h('div', { className: 'ml-field-row', style: { flexWrap: 'wrap' } }, [input, unitBadge]));
      getUserAnswer = () => (input.value.trim() === '' ? null : Number(input.value));
    }

    const runCheck = () => {
      const val = getUserAnswer();
      clear(feedbackBox);
      if (val === null || (typeof val === 'number' && !Number.isFinite(val))) {
        feedbackBox.appendChild(h('div', { className: 'ml-feedback is-wrong' }, 'נא להזין תשובה לפני הבדיקה.'));
        return;
      }
      const isCorrect =
        p.type === 'choice'
          ? String(val) === String(p.answer)
          : approxEqual(val, Number(p.answer), p.absTol ?? 1e-2, p.relTol ?? 0.02);

      if (isCorrect) {
        solvedIds.add(p.id);
        solvedCountSpan.textContent = `${solvedIds.size}/${problems.length}`;
        if (storage) storage.recordPracticeSolved(moduleId, solvedIds.size, problems.length);
        let correctDisplay = null;
        if (p.type === 'number') {
          if (p.unit && hasHebrew(p.unit)) {
            correctDisplay = h('span', {}, ['(', h('span', { className: 'ltr', dir: 'ltr' }, formatNum(p.answer)), ` ${p.unit})`]);
          } else {
            correctDisplay = h(
              'span',
              { className: 'ltr', dir: 'ltr' },
              `(${formatNum(p.answer)}${p.unit ? ' ' + p.unit : ''})`
            );
          }
        }
        feedbackBox.appendChild(h('div', { className: 'ml-feedback is-correct' }, ['תשובה נכונה! ', correctDisplay]));
      } else {
        feedbackBox.appendChild(
          h('div', { className: 'ml-feedback is-wrong' }, 'עדיין לא מדויק — בדוק יחידות וסימנים או הצג את דרך הפתרון.')
        );
      }
    };
    checkTrigger = runCheck;

    const checkBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn ml-btn-primary',
        onClick: runCheck,
      },
      'בדוק תשובה'
    );

    const revealBtn = h(
      'button',
      {
        type: 'button',
        className: 'ml-btn',
        'aria-expanded': 'false',
        onClick: () => {
          solutionVisible = !solutionVisible;
          revealBtn.setAttribute('aria-expanded', solutionVisible ? 'true' : 'false');
          revealBtn.textContent = solutionVisible ? 'הסתר פתרון מלא' : 'הצג פתרון מלא';
          clear(solutionBox);
          if (!solutionVisible) return;
          if (p.steps && p.steps.length > 0) {
            solutionBox.appendChild(createStepsView(p.steps, { headingTag: 'h3' }));
          } else {
            const ansVal = p.type === 'number' ? formatNum(p.answer) : String(p.answer);
            solutionBox.appendChild(
              h('div', { className: 'ml-badge ml-badge-accent' }, [
                'תשובה: ',
                h('span', { className: 'ltr', dir: 'ltr' }, `${ansVal}${p.unit && !hasHebrew(p.unit) ? ' ' + p.unit : ''}`),
                p.unit && hasHebrew(p.unit) ? ` ${p.unit}` : null,
              ])
            );
          }
        },
      },
      'הצג פתרון מלא'
    );

    // RTL arrows: Previous sits at inline-start (right) pointing right (→); Next sits at inline-end (left) pointing left (←)
    const navBar = h(
      'div',
      { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', marginTop: '1.25rem' } },
      [
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn',
            disabled: currentIdx === 0,
            onClick: () => {
              if (currentIdx > 0) {
                currentIdx--;
                render(true);
              }
            },
          },
          [h('span', { 'aria-hidden': 'true' }, '→'), ' שאלה קודמת']
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn',
            disabled: currentIdx >= problems.length - 1,
            onClick: () => {
              if (currentIdx < problems.length - 1) {
                currentIdx++;
                render(true);
              }
            },
          },
          ['שאלה הבאה ', h('span', { 'aria-hidden': 'true' }, '←')]
        ),
      ]
    );

    root.appendChild(header);
    root.appendChild(h('p', { style: { color: 'var(--text-primary)', fontWeight: 500 } }, bidiNodes(p.prompt)));
    if (p.formulaHint) root.appendChild(mathBlock(p.formulaHint));
    root.appendChild(answerArea);
    root.appendChild(
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.9rem' } }, [checkBtn, revealBtn])
    );
    root.appendChild(feedbackBox);
    root.appendChild(solutionBox);
    root.appendChild(navBar);

    if (focusHeading && typeof questionHeading.focus === 'function') {
      questionHeading.focus();
    }
  }

  render();
  return root;
}
