import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildAll, ROOT_DIR } from '../scripts/build.mjs';

describe('Offline file:// build and bundling invariants', () => {
  it('bundles ES modules and CSS cleanly into classic scripts with zero external URLs', () => {
    const res = buildAll(ROOT_DIR);
    assert.ok(res.js.moduleCount >= 10, `Expected >=10 bundled JS modules, got ${res.js.moduleCount}`);
    assert.ok(res.css.fileCount >= 5, `Expected >=5 bundled CSS files, got ${res.css.fileCount}`);

    const jsBundle = fs.readFileSync(res.js.outPath, 'utf8');
    const cssBundle = fs.readFileSync(res.css.outPath, 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');

    // Must parse as a classic script (vm.Script rejects top-level import/export)
    assert.doesNotThrow(() => new vm.Script(jsBundle, { filename: 'dist/app.bundle.js' }));

    // Zero external network/CDN references in shipped artifacts
    // (only standard W3C SVG XML namespace URI string is allowed for createElementNS)
    const jsWithoutSvgNs = jsBundle.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    const externalUrlRe = /https?:\/\/|\/\/cdn\./i;
    assert.equal(externalUrlRe.test(jsWithoutSvgNs), false, 'JS bundle must not reference external URLs');
    assert.equal(externalUrlRe.test(cssBundle), false, 'CSS bundle must not reference external URLs');

    // Note: index.html has standard xmlns='http://www.w3.org/2000/svg' inside the data-URI favicon;
    // verify there are no external script/link href/src URLs
    assert.equal(/(?:src|href)\s*=\s*["'](?:https?:)?\/\//i.test(indexHtml), false, 'index.html must not load external assets');
    assert.equal(/type\s*=\s*["']module["']/i.test(indexHtml), false, 'index.html must load a classic script for file:// compatibility');
    assert.ok(/lang="he"/.test(indexHtml) && /dir="rtl"/.test(indexHtml), 'index.html must declare Hebrew RTL');
  });

  it('executes the bundled classic script end-to-end against a minimal DOM and routes across modules', () => {
    const jsBundle = fs.readFileSync(path.join(ROOT_DIR, 'dist/app.bundle.js'), 'utf8');
    const makeCtx2d = () => ({
      save() {}, restore() {}, scale() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
      rect() {}, clip() {}, setLineDash() {}, ellipse() {}, arc() {}, translate() {}, rotate() {},
      fillText() {}, measureText(s) { return { width: String(s).length * 7 }; },
    });

    class FakeElement {
      constructor(tag) {
        this.tagName = tag.toUpperCase();
        this.children = [];
        this.attributes = new Map();
        this.style = {};
        this.dataset = {};
        this.listeners = new Map();
        this.className = '';
        this.textContent = '';
        this.value = '';
        this.parentElement = null;
        this.clientWidth = 600;
        this.clientHeight = 300;
        this.classList = {
          _set: new Set(),
          toggle(c, force) { if (force) this._set.add(c); else this._set.delete(c); },
        };
      }
      get firstChild() { return this.children[0] || null; }
      appendChild(child) {
        if (child && typeof child === 'object') child.parentElement = this;
        this.children.push(child);
        return child;
      }
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
      }
      replaceChildren(...nodes) { this.children = []; for (const n of nodes) this.appendChild(n); }
      setAttribute(k, v) { this.attributes.set(k, String(v)); }
      getAttribute(k) { return this.attributes.get(k) ?? null; }
      removeAttribute(k) { this.attributes.delete(k); }
      addEventListener(type, fn) {
        const arr = this.listeners.get(type) || [];
        arr.push(fn);
        this.listeners.set(type, arr);
      }
      removeEventListener() {}
      getContext() { return makeCtx2d(); }
      getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 300 }; }
    }

    const appRoot = new FakeElement('div');
    const docEl = new FakeElement('html');
    docEl.setAttribute('data-theme', 'light');
    const winListeners = new Map();
    const store = new Map();

    const fakeWindow = {
      devicePixelRatio: 1,
      location: { hash: '#/home' },
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
      },
      matchMedia: () => ({ matches: false }),
      getComputedStyle: () => ({ getPropertyValue: () => '' }),
      scrollTo() {},
      print() {},
      setInterval() { return 1; },
      clearInterval() {},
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
      getElementById: (id) => (id === 'app' ? appRoot : null),
      createElement: (tag) => new FakeElement(tag),
      createElementNS: (_ns, tag) => new FakeElement(tag),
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
      setInterval: () => 1,
      clearInterval: () => {},
    });

    assert.doesNotThrow(() => new vm.Script(jsBundle).runInContext(sandbox));
    assert.ok(appRoot.children.length === 1, 'App shell should mount into #app');
    assert.ok(fakeDocument.title.includes('MechLab'));

    // Simulate navigating to Module 1 (#/beams) across all 4 tabs via hashchange
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/beams/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('קורות וכפיפה'), `Expected Beams title on tab ${tab}, got "${fakeDocument.title}"`);
    }

    // Simulate navigating to Module 2 (#/stress) across all 4 tabs and all 4 interactive sub-labs
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/stress/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('מאמצים, פיתול וקריסה'), `Expected Stress title on tab ${tab}, got "${fakeDocument.title}"`);
      if (tab === 'solver') {
        // Click every sub-lab switcher button (Mohr, Torsion, Combined, Buckling) to verify zero runtime errors
        const collectBtns = (node, out = []) => {
          if (!node || typeof node !== 'object') return out;
          if (node.tagName === 'BUTTON' && String(node.className || '').includes('ml-stress-subnav-btn')) {
            out.push(node);
          }
          for (const ch of node.children || []) collectBtns(ch, out);
          return out;
        };
        const subBtns = collectBtns(appRoot);
        assert.equal(subBtns.length, 4, 'Expected 4 sub-lab buttons in Stress solver');
        for (const btn of subBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
        }
      }
    }

    // Simulate navigating to Module 3 (#/kinematics) across all 4 tabs and all 5 interactive sub-labs
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/kinematics/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('קינמטיקה ודינמיקה'), `Expected Kinematics title on tab ${tab}, got "${fakeDocument.title}"`);
      if (tab === 'solver' || tab === 'steps') {
        const collectKinBtns = (node, out = []) => {
          if (!node || typeof node !== 'object') return out;
          if (node.tagName === 'BUTTON' && String(node.className || '').includes('ml-kin-subnav-btn')) {
            out.push(node);
          }
          for (const ch of node.children || []) collectKinBtns(ch, out);
          return out;
        };
        const kinBtns = collectKinBtns(appRoot);
        assert.equal(kinBtns.length, 5, `Expected 5 sub-lab buttons in Kinematics ${tab}`);
        for (const btn of kinBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
        }
      }
    }

    // Simulate navigating to Module 4 (#/control) across all 4 tabs and all 5 interactive sub-labs
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/control/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('מערכות לינאריות ובקרה'), `Expected Control title on tab ${tab}, got "${fakeDocument.title}"`);
      if (tab === 'solver' || tab === 'steps') {
        const collectCtrlBtns = (node, out = []) => {
          if (!node || typeof node !== 'object') return out;
          if (node.tagName === 'BUTTON' && String(node.className || '').includes('ml-ctrl-subnav-btn')) {
            out.push(node);
          }
          for (const ch of node.children || []) collectCtrlBtns(ch, out);
          return out;
        };
        const ctrlBtns = collectCtrlBtns(appRoot);
        assert.equal(ctrlBtns.length, 5, `Expected 5 sub-lab buttons in Control ${tab}`);
        for (const btn of ctrlBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
        }
      }
    }

    // Simulate navigating to Module 5 (#/complex) across all 4 tabs and all 4 interactive sub-labs
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/complex/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('אנליזה מרוכבת'), `Expected Complex Analysis title on tab ${tab}, got "${fakeDocument.title}"`);
      if (tab === 'solver' || tab === 'steps') {
        const collectCpxBtns = (node, out = []) => {
          if (!node || typeof node !== 'object') return out;
          if (node.tagName === 'BUTTON' && String(node.className || '').includes('ml-cpx-subnav-btn')) {
            out.push(node);
          }
          for (const ch of node.children || []) collectCpxBtns(ch, out);
          return out;
        };
        const cpxBtns = collectCpxBtns(appRoot);
        assert.equal(cpxBtns.length, 4, `Expected 4 sub-lab buttons in Complex Analysis ${tab}`);
        for (const btn of cpxBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
        }
      }
    }

    // Simulate navigating to Module 6 (#/linalg) across all 4 tabs and all 4 interactive sub-labs
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/linalg/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('אלגברה לינארית'), `Expected Linear Algebra title on tab ${tab}, got "${fakeDocument.title}"`);
      if (tab === 'solver' || tab === 'steps') {
        const collectLaBtns = (node, out = []) => {
          if (!node || typeof node !== 'object') return out;
          if (node.tagName === 'BUTTON' && String(node.className || '').includes('ml-la-subnav-btn')) {
            out.push(node);
          }
          for (const ch of node.children || []) collectLaBtns(ch, out);
          return out;
        };
        const laBtns = collectLaBtns(appRoot);
        assert.equal(laBtns.length, 4, `Expected 4 sub-lab buttons in Linear Algebra ${tab}`);
        for (const btn of laBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
        }
      }
    }

    // Simulate navigating to Module 7 (#/bits) across all 4 tabs and all 4 interactive sub-labs
    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/bits/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('אסמבלי וייצוג סיביות'), `Expected Bits title on tab ${tab}, got "${fakeDocument.title}"`);
      if (tab === 'solver' || tab === 'steps') {
        const collectBitsBtns = (node, out = []) => {
          if (!node || typeof node !== 'object') return out;
          if (node.tagName === 'BUTTON' && String(node.className || '').includes('ml-bits-subnav-btn')) {
            out.push(node);
          }
          for (const ch of node.children || []) collectBitsBtns(ch, out);
          return out;
        };
        const bitsBtns = collectBitsBtns(appRoot);
        assert.equal(bitsBtns.length, 4, `Expected 4 sub-lab buttons in Bits ${tab}`);
        for (const btn of bitsBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
          // Also verify interactive bit-cell toggle buttons and preset buttons click cleanly
          if (tab === 'solver') {
            const findFirstByClass = (node, cls) => {
              if (!node || typeof node !== 'object') return null;
              if (node.tagName === 'BUTTON' && String(node.className || '').includes(cls)) return node;
              for (const ch of node.children || []) {
                const hit = findFirstByClass(ch, cls);
                if (hit) return hit;
              }
              return null;
            };
            const firstBit = findFirstByClass(appRoot, 'ml-bit-cell');
            if (firstBit) {
              for (const clickFn of firstBit.listeners.get('click') || []) clickFn();
            }
            const firstPreset = findFirstByClass(appRoot, 'ml-bits-preset-btn');
            if (firstPreset) {
              for (const clickFn of firstPreset.listeners.get('click') || []) clickFn();
            }
          }
        }
      }
    }

    // Simulate navigating to Module 8 (#/exam) across all 4 tabs, 3 sub-labs, timed exam submit & localStorage save
    const findFirstByClassInTree = (node, cls) => {
      if (!node || typeof node !== 'object') return null;
      if (node.tagName === 'BUTTON' && String(node.className || '').includes(cls)) return node;
      for (const ch of node.children || []) {
        const hit = findFirstByClassInTree(ch, cls);
        if (hit) return hit;
      }
      return null;
    };
    const collectBtnsByClass = (node, cls, out = []) => {
      if (!node || typeof node !== 'object') return out;
      if (node.tagName === 'BUTTON' && String(node.className || '').includes(cls)) out.push(node);
      for (const ch of node.children || []) collectBtnsByClass(ch, cls, out);
      return out;
    };

    for (const tab of ['solver', 'theory', 'steps', 'practice']) {
      fakeWindow.location.hash = `#/exam/${tab}`;
      for (const fn of winListeners.get('hashchange') || []) fn();
      assert.ok(fakeDocument.title.includes('מצב מבחן ודף נוסחאות'), `Expected Exam title on tab ${tab}, got "${fakeDocument.title}"`);

      if (tab === 'solver') {
        const subBtns = collectBtnsByClass(appRoot, 'ml-exam-subnav-btn');
        assert.equal(subBtns.length, 3, 'Expected 3 sub-lab buttons in Exam solver (quiz, progress, formulas)');

        // 1. Start a timed exam in Quiz sub-lab and submit it (confirming unanswered -> final submit)
        const startBtn = findFirstByClassInTree(appRoot, 'ml-exam-start-btn');
        assert.ok(startBtn, 'Expected start exam button on Quiz setup');
        for (const clickFn of startBtn.listeners.get('click') || []) clickFn();
        // First click opens inline confirmation (unanswered questions), second click submits
        const submitBtn1 = findFirstByClassInTree(appRoot, 'ml-exam-submit-btn');
        assert.ok(submitBtn1, 'Expected submit exam button while quiz is running');
        for (const clickFn of submitBtn1.listeners.get('click') || []) clickFn();
        const submitBtn2 = findFirstByClassInTree(appRoot, 'ml-exam-submit-btn');
        assert.ok(submitBtn2, 'Expected confirm submit button');
        for (const clickFn of submitBtn2.listeners.get('click') || []) clickFn();

        // Verify localStorage saved the exam attempt
        const persisted = JSON.parse(store.get('mechlab_state_v1') || '{}');
        assert.ok(Array.isArray(persisted.examHistory) && persisted.examHistory.length >= 1, 'Expected exam attempt persisted to localStorage');

        // 2. Switch to Progress sub-lab & Formula Sheet sub-lab and verify zero runtime errors
        const refreshedSubBtns = collectBtnsByClass(appRoot, 'ml-exam-subnav-btn');
        for (const clickFn of refreshedSubBtns[1].listeners.get('click') || []) clickFn(); // progress
        const refreshedSubBtns2 = collectBtnsByClass(appRoot, 'ml-exam-subnav-btn');
        for (const clickFn of refreshedSubBtns2[2].listeners.get('click') || []) clickFn(); // formulas
        const printBtn = findFirstByClassInTree(appRoot, 'ml-exam-print-btn');
        assert.ok(printBtn, 'Expected print formula sheet button');
        for (const clickFn of printBtn.listeners.get('click') || []) clickFn();
      } else if (tab === 'steps') {
        const stepBtns = collectBtnsByClass(appRoot, 'ml-exam-steps-btn');
        assert.equal(stepBtns.length, 2, 'Expected 2 derivation mode buttons in Exam steps');
        for (const btn of stepBtns) {
          for (const clickFn of btn.listeners.get('click') || []) clickFn();
        }
      }
    }
  });
});
