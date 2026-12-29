import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildAll, ROOT_DIR } from '../scripts/build.mjs';
import { hasHebrew, isTechnicalLtr, splitBidiRuns, isolateBidiString, LRI, PDI } from '../src/core/bidi.js';
import { generateBeamProblems } from '../src/modules/beams/practice.js';
import { generateStressProblems } from '../src/modules/stress/practice.js';
import { generateKinematicsProblems } from '../src/modules/kinematics/practice.js';
import { generateControlProblems } from '../src/modules/control/practice.js';
import { generateComplexProblems } from '../src/modules/complex/practice.js';
import { generateLinalgProblems } from '../src/modules/linalg/practice.js';
import { generateBitsProblems } from '../src/modules/bits/practice.js';
import { generateExamPracticeProblems } from '../src/modules/exam/practice.js';

function hasBalancedDelimiters(s) {
  // Genuine half-open math intervals like `[a, b)`, `(a, b]`, `[2^e, 2^(e+1))`, `(−180°, 180°]`
  const isHalfOpen =
    s.length >= 4 &&
    ((s[0] === '[' && s[s.length - 1] === ')') || (s[0] === '(' && s[s.length - 1] === ']')) &&
    s.slice(1, -1).includes(',');
  const checkStr = isHalfOpen ? s.slice(1, -1) : s;
  let dp = 0;
  let db = 0;
  let dc = 0;
  for (const ch of checkStr) {
    if (ch === '(') dp++;
    else if (ch === ')') dp--;
    else if (ch === '[') db++;
    else if (ch === ']') db--;
    else if (ch === '{') dc++;
    else if (ch === '}') dc--;
    if (dp < 0 || db < 0 || dc < 0) return false;
  }
  return dp === 0 && db === 0 && dc === 0;
}

describe('RTL/LTR bidi math segmentation, WCAG contrast & full-screen DOM accessibility audit', () => {
  it('segments mixed Hebrew and math expressions cleanly without unbalanced brackets or clause reversals', () => {
    const cases = [
      {
        in: 'ייצוג נקודה צפה IEEE-754 (32/64 סיביות) והמרות.',
        expectLtr: ['IEEE-754', '32/64'],
      },
      {
        in: 'משלים ל-2 (8/16/32 סיביות), טווח וגלישה (Overflow)',
        expectLtr: ['2', '8/16/32', '(Overflow)'],
      },
      {
        in: 'מקרה 1 (אפס בעמודה 1): s⁴+s³+2s²+2s+3',
        expectLtr: ['1', '1', 's⁴+s³+2s²+2s+3'],
      },
      {
        in: 'חילופי סימן בעמודה 1: 2',
        expectLtr: ['1', '2'],
      },
      {
        in: 'בקר / PID',
        expectLtr: ['PID'],
      },
      {
        in: 'SF_vM = 1.45 (בטוח)  |  SF_Tr = 1.25 (בטוח)',
        expectLtr: ['SF_vM = 1.45', 'SF_Tr = 1.25'],
      },
      {
        in: 'הפונקציה e^(2z) = Σ (2z)^k / k!, ולכן עבור (m−1)! מתקיים',
        expectLtr: ['e^(2z) = Σ (2z)^k / k!', '(m−1)!'],
      },
      {
        in: 'במעלות (בתחום (−180°, 180°]) בנקודה z₀ = 1 + i.',
        expectLtr: ['(−180°, 180°]', 'z₀ = 1 + i'],
      },
      {
        in: 'שלושה אזורי פיתוח סביב z₀ = 0: |z| < 1 (טיילור), 1 < |z| < 3 (לורן)',
        expectLtr: ['z₀ = 0', '|z| < 1', '1 < |z| < 3'],
      },
      {
        in: 'מקודדים את B = -71 ב-8 סיביות (טווח מותר: [-128, 127]).',
        expectLtr: ['B = -71', '8', '[-128, 127]'],
      },
      {
        in: '• a₋₁: השארית (Residue) בתוך ρ',
        expectLtr: ['a₋₁', '(Residue)', 'ρ'],
      },
      {
        in: 'טווח ℝᵐ ומערכת מורחבת [A | b]',
        expectLtr: ['ℝᵐ', '[A | b]'],
      },
    ];

    for (const tc of cases) {
      const runs = splitBidiRuns(tc.in);
      const ltrRuns = runs.filter((r) => r.ltr).map((r) => r.text);
      assert.deepEqual(ltrRuns, tc.expectLtr, `Unexpected LTR runs for "${tc.in}"`);
      for (const r of ltrRuns) {
        assert.equal(hasBalancedDelimiters(r), true, `Unbalanced delimiters in LTR run "${r}" from "${tc.in}"`);
      }
    }

    // Pure non-Hebrew technical strings must be LRI/PDI isolated for RTL <option>/SVG/Canvas contexts
    const pureMath = '−42 + 19 (8-bit)';
    assert.equal(isolateBidiString(pureMath), `${LRI}${pureMath}${PDI}`);
    assert.equal(isolateBidiString('255₁₀ → 16'), `${LRI}255₁₀ → 16${PDI}`);
  });

  it('keeps all 400 generated practice problem instances bidi-balanced and free of Hebrew inside LTR formula blocks', () => {
    const generators = [
      ['beams', generateBeamProblems],
      ['stress', generateStressProblems],
      ['kinematics', generateKinematicsProblems],
      ['control', generateControlProblems],
      ['complex', generateComplexProblems],
      ['linalg', generateLinalgProblems],
      ['bits', generateBitsProblems],
      ['exam', generateExamPracticeProblems],
    ];

    for (const [name, fn] of generators) {
      for (const seed of [1, 7, 42, 99, 2025]) {
        const problems = fn(seed);
        assert.ok(problems.length >= 8, `${name} should generate >= 8 problems`);
        for (const [idx, p] of problems.entries()) {
          const checkBidi = (field, text) => {
            if (!text || typeof text !== 'string') return;
            for (const run of splitBidiRuns(text)) {
              if (run.ltr) {
                assert.equal(
                  hasBalancedDelimiters(run.text),
                  true,
                  `Unbalanced LTR run "${run.text}" in ${name}@${seed}#${idx + 1}.${field}`
                );
              }
            }
          };
          checkBidi('prompt', p.prompt);
          assert.equal(
            hasHebrew(p.formulaHint || ''),
            false,
            `Hebrew found inside formulaHint in ${name}@${seed}#${idx + 1}`
          );
          for (const ch of p.choices || []) checkBidi('choice', ch.label);
          for (const st of p.steps || []) {
            checkBidi('step.title', st.title);
            checkBidi('step.explanation', st.explanation);
            assert.equal(
              hasHebrew(st.formula || ''),
              false,
              `Hebrew found inside LTR step.formula in ${name}@${seed}#${idx + 1}: "${st.formula}"`
            );
            checkBidi('step.result', st.result);
          }
        }
      }
    }
  });

  it('meets WCAG 2.1 AA contrast ratios across light and dark design tokens', () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, 'src/styles/tokens.css'), 'utf8');
    const parseHex = (h) => {
      let s = h.replace('#', '').trim();
      if (s.length === 3) s = s.split('').map((c) => c + c).join('');
      return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
    };
    const parseRgba = (s, bg) => {
      const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      const r = +m[1];
      const g = +m[2];
      const b = +m[3];
      const a = m[4] !== undefined ? +m[4] : 1;
      return [Math.round(r * a + bg[0] * (1 - a)), Math.round(g * a + bg[1] * (1 - a)), Math.round(b * a + bg[2] * (1 - a))];
    };
    const toRgb = (v, bg) => (v.startsWith('#') ? parseHex(v) : parseRgba(v, bg));
    const lum = ([r, g, b]) => {
      const f = (c) => {
        const n = c / 255;
        return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (c1, c2) => {
      const l1 = lum(c1);
      const l2 = lum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const extractVars = (block) => {
      const vars = {};
      for (const m of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
      return vars;
    };

    const [lightPart, darkPart] = css.split(':root[data-theme="dark"]');
    const themes = { light: extractVars(lightPart), dark: extractVars(darkPart) };

    const textPairs = [
      ['text-primary', 'bg-page'],
      ['text-primary', 'surface'],
      ['text-primary', 'surface-elevated'],
      ['text-primary', 'surface-subtle'],
      ['text-secondary', 'surface'],
      ['text-secondary', 'surface-elevated'],
      ['text-muted', 'surface'],
      ['text-muted', 'surface-elevated'],
      ['text-muted', 'surface-subtle'],
      ['accent', 'surface'],
      ['accent', 'accent-soft'],
      ['accent-ink', 'accent'],
      ['accent-ink', 'accent-hover'],
      ['accent-ink', 'danger'],
      ['accent-ink', 'success'],
      ['success', 'success-soft'],
      ['warning', 'warning-soft'],
      ['danger', 'danger-soft'],
      ['series-2', 'surface-subtle'],
      ['series-5', 'plot-bg'],
    ];

    const uiPairs = [
      ['border-strong', 'surface'],
      ['border-strong', 'surface-elevated'],
      ['plot-axis', 'plot-bg'],
      ['plot-zero', 'plot-bg'],
      ['series-1', 'plot-bg'],
      ['series-2', 'plot-bg'],
      ['series-3', 'plot-bg'],
      ['series-4', 'plot-bg'],
      ['series-5', 'plot-bg'],
      ['series-6', 'plot-bg'],
    ];

    for (const [tname, vars] of Object.entries(themes)) {
      const surfRgb = toRgb(vars.surface);
      for (const [fg, bg] of textPairs) {
        const bgRgb = toRgb(vars[bg], surfRgb);
        const fgRgb = toRgb(vars[fg], bgRgb);
        const cr = ratio(fgRgb, bgRgb);
        assert.ok(cr >= 4.5, `${tname} text contrast FAIL: --${fg} on --${bg} = ${cr.toFixed(2)} < 4.5`);
      }
      for (const [fg, bg] of uiPairs) {
        const bgRgb = toRgb(vars[bg], surfRgb);
        const fgRgb = toRgb(vars[fg], bgRgb);
        const cr = ratio(fgRgb, bgRgb);
        assert.ok(cr >= 3.0, `${tname} UI contrast FAIL: --${fg} on --${bg} = ${cr.toFixed(2)} < 3.0`);
      }
    }
  });

  it('passes DOM accessibility, RTL/LTR bidi, and mobile table-wrap invariants across every screen', () => {
    const built = buildAll(ROOT_DIR);
    const jsBundle = fs.readFileSync(built.js.outPath, 'utf8');

    const makeCtx2d = () => ({
      direction: 'rtl',
      _stack: [],
      save() { this._stack.push(this.direction); },
      restore() { if (this._stack.length) this.direction = this._stack.pop(); },
      scale() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
      rect() {}, clip() {}, setLineDash() {}, ellipse() {}, arc() {}, translate() {}, rotate() {},
      fillText() {},
      measureText(s) { return { width: String(s).length * 7 }; },
    });

    class FakeElement {
      constructor(tag, ns = null) {
        this.tagName = tag.toUpperCase();
        this.ns = ns;
        this.children = [];
        this.attributes = new Map();
        this.style = {};
        this.dataset = {};
        this.listeners = new Map();
        this.className = '';
        this.value = '';
        this.checked = false;
        this.disabled = false;
        this.parentElement = null;
        this.clientWidth = 375;
        this.clientHeight = 300;
        this.classList = {
          _set: new Set(),
          toggle(c, force) {
            if (force === undefined) {
              if (this._set.has(c)) this._set.delete(c);
              else this._set.add(c);
            } else if (force) this._set.add(c);
            else this._set.delete(c);
          },
          add(c) { this._set.add(c); },
          remove(c) { this._set.delete(c); },
          contains(c) { return this._set.has(c); },
        };
      }
      get firstChild() { return this.children[0] || null; }
      get textContent() {
        return this.children.map((c) => (!c ? '' : c.nodeType === 3 ? c.textContent : c.textContent ?? '')).join('');
      }
      set textContent(v) {
        this.children = [{ nodeType: 3, textContent: String(v), parentElement: this }];
      }
      appendChild(child) {
        if (typeof child === 'string' || typeof child === 'number') {
          child = { nodeType: 3, textContent: String(child), parentElement: this };
        } else if (child) {
          child.parentElement = this;
        }
        this.children.push(child);
        return child;
      }
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
      }
      replaceChildren(...nodes) {
        this.children = [];
        for (const n of nodes) this.appendChild(n);
      }
      setAttribute(k, v) {
        this.attributes.set(k, String(v));
        if (k === 'class') this.className = String(v);
      }
      getAttribute(k) {
        if (k === 'class') return this.className;
        return this.attributes.get(k) ?? null;
      }
      removeAttribute(k) { this.attributes.delete(k); }
      addEventListener(type, fn) {
        const arr = this.listeners.get(type) || [];
        arr.push(fn);
        this.listeners.set(type, arr);
      }
      removeEventListener() {}
      getContext() { return makeCtx2d(); }
      getBoundingClientRect() { return { left: 0, top: 0, width: 375, height: 300 }; }
      focus() {}
      querySelectorAll() { return []; }
    }

    const appRoot = new FakeElement('div');
    const docEl = new FakeElement('html');
    docEl.setAttribute('data-theme', 'light');
    const winListeners = new Map();
    const store = new Map();

    const fakeWindow = {
      innerWidth: 375,
      devicePixelRatio: 1,
      location: { hash: '#/home' },
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
      },
      matchMedia: () => ({ matches: false }),
      getComputedStyle: () => ({ getPropertyValue: () => '', paddingLeft: '12px', paddingRight: '12px' }),
      scrollTo() {},
      print() {},
      setInterval() { return 1; },
      clearInterval() {},
      requestAnimationFrame() { return 1; },
      cancelAnimationFrame() {},
      addEventListener(type, fn) {
        const arr = winListeners.get(type) || [];
        arr.push(fn);
        winListeners.set(type, arr);
      },
      removeEventListener() {},
      dispatchEvent() {},
    };

    const fakeDocument = {
      readyState: 'complete',
      title: '',
      documentElement: docEl,
      body: new FakeElement('body'),
      getElementById: (id) => (id === 'app' ? appRoot : null),
      createElement: (tag) => new FakeElement(tag),
      createElementNS: (ns, tag) => new FakeElement(tag, ns),
      createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt) }),
      addEventListener() {},
    };
    class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }

    const sandbox = vm.createContext({
      window: fakeWindow,
      document: fakeDocument,
      CustomEvent: FakeCustomEvent,
      console,
      Math,
      Number,
      Array,
      Object,
      Map,
      Set,
      Date,
      JSON,
      String,
      Boolean,
      Error,
      RangeError,
      parseInt,
      parseFloat,
      isFinite,
      isNaN,
      BigInt,
      Float32Array,
      Float64Array,
      Uint32Array,
      Uint8Array,
      ArrayBuffer,
      DataView,
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    });

    new vm.Script(jsBundle).runInContext(sandbox);

    const auditScreen = (screenName, root) => {
      const issues = [];
      const ids = new Map();
      const labelFors = new Set();
      const headings = [];

      const collect = (n) => {
        if (!n || n.nodeType === 3 || typeof n.getAttribute !== 'function') return;
        const id = n.getAttribute('id');
        if (id) ids.set(id, (ids.get(id) || 0) + 1);
        if (n.tagName === 'LABEL' && n.getAttribute('for')) labelFors.add(n.getAttribute('for'));
        for (const ch of n.children || []) collect(ch);
      };
      collect(root);

      for (const [id, cnt] of ids.entries()) {
        if (cnt > 1) issues.push(`Duplicate ID "${id}" (${cnt}x)`);
      }

      const hasAncestorTag = (n, tag) => {
        let p = n.parentElement;
        while (p) {
          if (p.tagName === tag) return true;
          p = p.parentElement;
        }
        return false;
      };
      const isLtrIsolated = (n) => {
        let p = n;
        while (p) {
          const d = p.getAttribute?.('dir') || p.getAttribute?.('direction');
          const cls = String(p.className || '');
          if (
            d === 'ltr' ||
            /\b(ltr|bidi-ltr|math|math-block|num|ml-routh-wrap|ml-la-mat-editor|ml-la-mat-box|ml-bits-grid|ml-bits-ieee-grid|ml-bits-flags|ml-la-vec-list)\b/.test(cls) ||
            p.tagName === 'CODE' ||
            p.tagName === 'PRE'
          ) {
            return true;
          }
          if (d === 'rtl') return false;
          p = p.parentElement;
        }
        return false;
      };
      const isInTableWrap = (n) => {
        let p = n.parentElement;
        while (p) {
          const cls = String(p.className || '');
          if (/\b(ml-table-wrap|ml-routh-wrap|ml-formula-table-wrap|ml-la-mat-box|ml-la-mat-scroll)\b/.test(cls)) {
            return true;
          }
          p = p.parentElement;
        }
        return false;
      };

      const walk = (n) => {
        if (!n) return;
        if (n.nodeType === 3) {
          const txt = n.textContent || '';
          const parent = n.parentElement;
          if (!parent || parent.getAttribute('aria-hidden') === 'true') return;
          const inLtr = isLtrIsolated(parent);
          const isSvgText = parent.ns && (parent.tagName === 'TEXT' || parent.tagName === 'TSPAN');
          const isOption = parent.tagName === 'OPTION';

          if (!inLtr && !isSvgText && hasHebrew(txt) && isTechnicalLtr(txt)) {
            if (isOption) {
              if (!txt.includes(LRI)) issues.push(`<option> mixed He+math lacks LRI: "${txt}"`);
            } else {
              const stripped = txt.replace(/\u2066[^\u2069]*\u2069/g, '');
              if (hasHebrew(stripped) && isTechnicalLtr(stripped)) {
                const nonHe = stripped.replace(/[\u0590-\u05FF׳״\s,.:;!?()[\]{}•·—–\-/]+/g, '');
                if (nonHe.length > 0 && !/^\d+$/.test(nonHe)) {
                  issues.push(`Raw mixed He+math in <${parent.tagName.toLowerCase()}>: "${txt.slice(0, 70)}"`);
                }
              }
            }
          }
          if (!inLtr && !isSvgText && !hasHebrew(txt) && txt.trim().length > 0) {
            const t = txt.trim();
            if (!t.includes(LRI) && /(^[-−+]|[\[\]()<>=/×·±→←]|^\d+\s*\/\s*\d+)/.test(t) && isTechnicalLtr(t)) {
              if (parent.tagName !== 'STYLE' && parent.tagName !== 'SCRIPT') {
                issues.push(`Unisolated LTR math in RTL <${parent.tagName.toLowerCase()}>: "${t.slice(0, 60)}"`);
              }
            }
          }
          if (parent.className && String(parent.className).includes('math-block') && hasHebrew(txt)) {
            issues.push(`Hebrew inside LTR .math-block: "${txt.slice(0, 70)}"`);
          }
          if (isSvgText && !inLtr && !hasHebrew(txt) && isTechnicalLtr(txt) && /[-−+=()[\]<>/·×°]/.test(txt)) {
            issues.push(`SVG <text> math missing direction=ltr: "${txt.slice(0, 60)}"`);
          }
          return;
        }

        const tag = n.tagName;
        if (/^H[1-6]$/.test(tag)) headings.push({ level: Number(tag[1]), text: n.textContent.trim().slice(0, 40) });
        if (tag === 'BUTTON') {
          if (!n.getAttribute('type')) issues.push(`<button> missing type="button"`);
          if (!(n.getAttribute('aria-label') || n.textContent || '').trim()) issues.push(`<button> missing accessible name`);
        }
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
          const id = n.getAttribute('id');
          const hasLbl =
            (id && labelFors.has(id)) ||
            n.getAttribute('aria-label') ||
            n.getAttribute('aria-labelledby') ||
            hasAncestorTag(n, 'LABEL');
          if (!hasLbl) issues.push(`<${tag.toLowerCase()}> missing label (id="${id || ''}")`);
        }
        if (tag === 'SVG' && n.getAttribute('aria-hidden') !== 'true') {
          if (!n.getAttribute('role') || (!n.getAttribute('aria-label') && !n.getAttribute('aria-labelledby'))) {
            issues.push(`<svg> missing role="img" or aria-label`);
          }
        }
        if (tag === 'CANVAS') {
          if (!n.getAttribute('role') || !n.getAttribute('aria-label')) {
            issues.push(`<canvas> missing role="img" or aria-label`);
          }
        }
        if (tag === 'TABLE' && n.getAttribute('role') !== 'presentation' && !isInTableWrap(n)) {
          issues.push(`<table> missing scrollable wrapper`);
        }
        if (tag === 'TH' && !n.getAttribute('scope')) {
          issues.push(`<th> missing scope attr: "${n.textContent.trim()}"`);
        }
        if (n.getAttribute('role') === 'tab') {
          const ctrl = n.getAttribute('aria-controls');
          if (!ctrl || !ids.has(ctrl)) issues.push(`role="tab" invalid/missing aria-controls="${ctrl || ''}"`);
        }
        if (n.getAttribute('role') === 'tabpanel') {
          if (!n.getAttribute('aria-labelledby') && !n.getAttribute('aria-label')) {
            issues.push(`role="tabpanel" missing aria-labelledby`);
          }
        }

        for (const ch of n.children || []) walk(ch);
      };
      walk(root);

      for (let i = 1; i < headings.length; i++) {
        if (headings[i].level > headings[i - 1].level + 1) {
          issues.push(`Heading skip h${headings[i - 1].level} -> h${headings[i].level} ("${headings[i].text}")`);
        }
      }

      assert.deepEqual(issues, [], `UI audit issues on screen "${screenName}":\n  - ${issues.join('\n  - ')}`);
    };

    const go = (hash) => {
      fakeWindow.location.hash = hash;
      for (const fn of winListeners.get('hashchange') || []) fn();
    };
    const findBtns = (root, cls, out = []) => {
      if (!root || root.nodeType === 3) return out;
      if (root.tagName === 'BUTTON' && String(root.className || '').includes(cls)) out.push(root);
      for (const ch of root.children || []) findBtns(ch, cls, out);
      return out;
    };
    const getMain = (root) => {
      if (!root || root.nodeType === 3) return null;
      if (root.tagName === 'MAIN') return root;
      for (const ch of root.children || []) {
        const r = getMain(ch);
        if (r) return r;
      }
      return null;
    };

    auditScreen('shell+home', appRoot);

    const mods = [
      ['beams', null],
      ['stress', 'ml-stress-subnav-btn'],
      ['kinematics', 'ml-kin-subnav-btn'],
      ['control', 'ml-ctrl-subnav-btn'],
      ['complex', 'ml-cpx-subnav-btn'],
      ['linalg', 'ml-la-subnav-btn'],
      ['bits', 'ml-bits-subnav-btn'],
      ['exam', 'ml-exam-subnav-btn'],
    ];

    for (const [m, subCls] of mods) {
      for (const tab of ['theory', 'solver', 'steps', 'practice']) {
        go(`#/${m}/${tab}`);
        const main = getMain(appRoot);
        auditScreen(`${m}/${tab}`, main);
        if (subCls && (tab === 'solver' || tab === 'steps')) {
          const count = findBtns(main, subCls).length;
          for (let i = 0; i < count; i++) {
            const curBtns = findBtns(main, subCls);
            if (!curBtns[i]) continue;
            for (const fn of curBtns[i].listeners.get('click') || []) fn();
            auditScreen(`${m}/${tab}[sub-${i}]`, main);
          }
        }
      }
    }

    // Exam running quiz & graded results screens
    go('#/exam/solver');
    const mainExam = getMain(appRoot);
    const startBtn = findBtns(mainExam, 'ml-exam-start-btn')[0];
    assert.ok(startBtn, 'Exam start button must exist');
    for (const fn of startBtn.listeners.get('click') || []) fn();
    auditScreen('exam/running', mainExam);

    const sub1 = findBtns(mainExam, 'ml-exam-submit-btn')[0];
    for (const fn of sub1.listeners.get('click') || []) fn();
    const sub2 = findBtns(mainExam, 'ml-exam-submit-btn')[0];
    for (const fn of sub2.listeners.get('click') || []) fn();
    auditScreen('exam/results', mainExam);
  });
});
