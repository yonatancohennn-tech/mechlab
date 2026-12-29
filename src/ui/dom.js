/**
 * Minimal, XSS-safe DOM builders with first-class LTR isolation for math & numbers
 * inside RTL Hebrew prose.
 */

import { hasHebrew, isTechnicalLtr, splitBidiRuns, isolateBidiString, lri } from '../core/bidi.js';

export { hasHebrew, isTechnicalLtr, splitBidiRuns, isolateBidiString, lri } from '../core/bidi.js';

/**
 * Convert mixed Hebrew/math (or pure LTR technical/math) text into an array of DOM nodes
 * where technical/math runs are isolated in `<span class="bidi-ltr" dir="ltr">`.
 * If `content` is already a Node or Array, returns it unchanged.
 */
export function bidiNodes(content) {
  if (content === null || content === undefined || content === false) return [];
  if (typeof content !== 'string' && typeof content !== 'number') return content;
  const str = String(content);
  if (!str) return [];
  if (!hasHebrew(str)) {
    return isTechnicalLtr(str)
      ? [h('span', { className: 'bidi-ltr', dir: 'ltr' }, str)]
      : [str];
  }
  const runs = splitBidiRuns(str);
  return runs.map((run) =>
    run.ltr ? h('span', { className: 'bidi-ltr', dir: 'ltr' }, run.text) : run.text
  );
}

function appendChildNodes(parent, child) {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) {
    for (const item of child) appendChildNodes(parent, item);
  } else if (typeof child === 'string' || typeof child === 'number') {
    parent.appendChild(document.createTextNode(String(child)));
  } else {
    parent.appendChild(child);
  }
}

export function h(tag, attrs = null, children = []) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === null || val === undefined || val === false) continue;
      if (key === 'className') {
        el.className = String(val);
      } else if (key === 'htmlFor') {
        el.setAttribute('for', String(val));
      } else if (key === 'style' && typeof val === 'object') {
        Object.assign(el.style, val);
      } else if (key.startsWith('on') && typeof val === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) el.dataset[dk] = String(dv);
      } else if (val === true) {
        el.setAttribute(key, '');
      } else {
        el.setAttribute(key, String(val));
      }
    }
  }
  appendChildNodes(el, children);
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** Inline LTR-isolated math expression inside Hebrew prose */
export function mathInline(expr) {
  return h('span', { className: 'math', dir: 'ltr' }, expr);
}

/** Block LTR-isolated equation card */
export function mathBlock(expr) {
  return h('div', { className: 'math-block', dir: 'ltr' }, expr);
}

/**
 * KPI readout box with Hebrew label (bidi-safe) and direction-aware value/unit.
 * - Pure numeric/SI values render in LTR monospace.
 * - Hebrew values render in RTL sans-serif with embedded math isolated.
 * - Numeric value + Hebrew unit (e.g. `45`, `'דק׳'`) keeps number LTR and unit RTL.
 */
export function kpiCard(label, value, unit = '', opts = null) {
  const labelNode = typeof label === 'string' ? bidiNodes(label) : label;
  const valStr = String(value ?? '');
  const unitStr = unit ? String(unit) : '';
  const valHasHe = hasHebrew(valStr);
  const unitHasHe = hasHebrew(unitStr);

  let valueEl;
  if (valHasHe) {
    const combined = unitStr ? `${valStr} ${unitStr}` : valStr;
    valueEl = h('div', { className: 'ml-kpi-value is-hebrew', dir: 'rtl' }, bidiNodes(combined));
  } else if (unitHasHe) {
    valueEl = h('div', { className: 'ml-kpi-value is-mixed', dir: 'rtl' }, [
      h('span', { className: 'ltr', dir: 'ltr' }, valStr),
      ' ',
      h('span', { className: 'ml-kpi-unit-he' }, unitStr),
    ]);
  } else {
    const noSpaceUnit = unitStr === '°' || unitStr === '%';
    const display = unitStr ? (noSpaceUnit ? `${valStr}${unitStr}` : `${valStr} ${unitStr}`) : valStr;
    valueEl = h('div', { className: 'ml-kpi-value', dir: 'ltr' }, display);
  }

  const children = [h('div', { className: 'ml-kpi-label' }, labelNode), valueEl];
  if (opts && opts.status) {
    const toneClass = opts.tone ? ` ml-badge-${opts.tone}` : '';
    children.push(
      h('div', { className: `ml-badge${toneClass} ml-kpi-status` }, bidiNodes(opts.status))
    );
  }
  return h('div', { className: 'ml-kpi' }, children);
}
