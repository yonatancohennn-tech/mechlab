#!/usr/bin/env node
/**
 * Zero-dependency ES Module & CSS bundler for MechLab.
 *
 * Bundles ES modules rooted at `src/app/main.js` into a single classic IIFE
 * script (`dist/app.bundle.js`) and resolves `@import` chains rooted at
 * `src/styles/main.css` into `dist/styles.bundle.css`, so `index.html` runs
 * completely offline from `file://` without CORS or module-loader restrictions.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isIdentStart(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function isWhitespace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v';
}

/**
 * Scan JS source into top-level segments so we never touch strings, template
 * literals, comments, or nested blocks when rewriting ESM `import`/`export`.
 */
function scanTopLevelTokens(code) {
  const len = code.length;
  let i = 0;
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  const templateBraceStack = [];
  const tokens = []; // { type: 'ident'|'string'|'punct', value, start, end, topLevel }

  // Rough heuristic for whether `/` starts a regex literal vs division.
  const regexPreceders = new Set([
    '(', '[', '{', ',', ';', ':', '=', '!', '?', '&', '|', '^', '~', '+', '-', '*', '%', '<', '>',
  ]);
  const regexKeywords = new Set([
    'return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete', 'new', 'yield', 'await', 'else', 'do',
  ]);
  let prevSig = null;

  function canStartRegex() {
    if (!prevSig) return true;
    if (prevSig.type === 'punct') return regexPreceders.has(prevSig.value);
    if (prevSig.type === 'ident') return regexKeywords.has(prevSig.value);
    return false;
  }

  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];

    // Line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && code[i] !== '\n') i++;
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const start = i;
      const quote = ch;
      i++;
      while (i < len && code[i] !== quote) {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      const tok = {
        type: 'string',
        value: code.slice(start, i),
        raw: code.slice(start + 1, i - 1),
        start,
        end: i,
        topLevel: braceDepth === 0 && parenDepth === 0 && bracketDepth === 0 && templateBraceStack.length === 0,
      };
      tokens.push(tok);
      prevSig = tok;
      continue;
    }

    // Template literal
    if (ch === '`') {
      const start = i;
      i++;
      while (i < len) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === '$' && code[i + 1] === '{') {
          templateBraceStack.push(braceDepth);
          braceDepth++;
          i += 2;
          break;
        }
        if (code[i] === '`') {
          i++;
          break;
        }
        i++;
      }
      const tok = {
        type: 'template',
        value: code.slice(start, i),
        start,
        end: i,
        topLevel: false,
      };
      prevSig = tok;
      continue;
    }

    // Regex literal
    if (ch === '/' && canStartRegex()) {
      const start = i;
      i++;
      let inClass = false;
      while (i < len) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === '[') inClass = true;
        else if (code[i] === ']') inClass = false;
        else if (code[i] === '/' && !inClass) {
          i++;
          break;
        }
        i++;
      }
      while (i < len && isIdentPart(code[i])) i++;
      prevSig = { type: 'regex', value: code.slice(start, i), start, end: i, topLevel: false };
      continue;
    }

    // Resume template literal after matching `}`
    if (ch === '}' && templateBraceStack.length > 0 && braceDepth - 1 === templateBraceStack[templateBraceStack.length - 1]) {
      templateBraceStack.pop();
      braceDepth--;
      i++;
      while (i < len) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === '$' && code[i + 1] === '{') {
          templateBraceStack.push(braceDepth);
          braceDepth++;
          i += 2;
          break;
        }
        if (code[i] === '`') {
          i++;
          break;
        }
        i++;
      }
      prevSig = { type: 'template', value: '`', start: i - 1, end: i, topLevel: false };
      continue;
    }

    // Whitespace
    if (isWhitespace(ch)) {
      i++;
      continue;
    }

    // Identifier / keyword
    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < len && isIdentPart(code[i])) i++;
      const topLevel = braceDepth === 0 && parenDepth === 0 && bracketDepth === 0 && templateBraceStack.length === 0;
      const tok = { type: 'ident', value: code.slice(start, i), start, end: i, topLevel };
      tokens.push(tok);
      prevSig = tok;
      continue;
    }

    // Numbers
    if (ch >= '0' && ch <= '9') {
      const start = i;
      i++;
      while (i < len && (isIdentPart(code[i]) || code[i] === '.')) i++;
      const tok = { type: 'number', value: code.slice(start, i), start, end: i, topLevel: false };
      prevSig = tok;
      continue;
    }

    // Punctuation and nesting
    const topLevelBefore = braceDepth === 0 && parenDepth === 0 && bracketDepth === 0 && templateBraceStack.length === 0;
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    const tok = {
      type: 'punct',
      value: ch,
      start: i,
      end: i + 1,
      topLevel: topLevelBefore || (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0 && templateBraceStack.length === 0),
    };
    tokens.push(tok);
    prevSig = tok;
    i++;
  }

  return tokens;
}

function parseNamedList(tokens, startIdx) {
  // startIdx points at '{'
  let idx = startIdx + 1;
  const specifiers = [];
  while (idx < tokens.length && !(tokens[idx].type === 'punct' && tokens[idx].value === '}')) {
    if (tokens[idx].type === 'punct' && tokens[idx].value === ',') {
      idx++;
      continue;
    }
    const localOrImported = tokens[idx].value;
    idx++;
    let alias = localOrImported;
    if (idx < tokens.length && tokens[idx].type === 'ident' && tokens[idx].value === 'as') {
      idx++;
      alias = tokens[idx].value;
      idx++;
    }
    specifiers.push({ orig: localOrImported, alias });
  }
  return { specifiers, endIdx: idx }; // endIdx points at '}'
}

/**
 * Extract bound identifiers from a `const`/`let`/`var` declaration header
 * starting right after the keyword, stopping before `=`, `;`, or newline-level end.
 */
function extractDeclaredBindings(tokens, startIdx, code) {
  const names = [];
  let idx = startIdx;
  let depth = 0;
  const stmtStarters = new Set(['export', 'import', 'const', 'let', 'var', 'function', 'class', 'async']);

  while (idx < tokens.length) {
    const t = tokens[idx];
    if (depth === 0 && t.type === 'punct' && t.value === ';') break;

    if (depth === 0 && t.type === 'ident') {
      names.push(t.value);
      idx++;
      // Skip initializer `= ...` until next top-level `,` or `;` or ASI statement start
      if (idx < tokens.length && tokens[idx].type === 'punct' && tokens[idx].value === '=') {
        idx++;
        let initDepth = 0;
        while (idx < tokens.length) {
          const it = tokens[idx];
          if (it.type === 'punct') {
            if (it.value === '(' || it.value === '[' || it.value === '{') initDepth++;
            else if (it.value === ')' || it.value === ']' || it.value === '}') initDepth--;
            else if (initDepth === 0 && (it.value === ',' || it.value === ';')) break;
          } else if (
            initDepth === 0 &&
            it.type === 'ident' &&
            stmtStarters.has(it.value) &&
            idx > 0 &&
            code.slice(tokens[idx - 1].end, it.start).includes('\n')
          ) {
            break;
          }
          idx++;
        }
      }
      if (idx < tokens.length && tokens[idx].type === 'punct' && tokens[idx].value === ',') {
        idx++;
        continue;
      }
      break;
    }

    if (depth === 0 && t.type === 'punct' && (t.value === '{' || t.value === '[')) {
      // Destructuring pattern: capture leaf identifiers (after `:` in objects if present)
      let pDepth = 0;
      const startPattern = idx;
      while (idx < tokens.length) {
        const pt = tokens[idx];
        if (pt.type === 'punct' && (pt.value === '{' || pt.value === '[')) pDepth++;
        else if (pt.type === 'punct' && (pt.value === '}' || pt.value === ']')) {
          pDepth--;
          if (pDepth === 0) {
            idx++;
            break;
          }
        }
        idx++;
      }
      const patternSlice = tokens.slice(startPattern, idx);
      for (let p = 0; p < patternSlice.length; p++) {
        const pt = patternSlice[p];
        if (pt.type === 'ident') {
          const next = patternSlice[p + 1];
          // Skip property key when followed by `:` (the alias identifier comes after `:`)
          if (next && next.type === 'punct' && next.value === ':') continue;
          names.push(pt.value);
        }
      }
      break;
    }

    idx++;
  }
  return names;
}

/**
 * Transform one ES module file into CommonJS-style factory body and return
 * its list of resolved local module dependencies.
 */
export function transformModule(filePath, rootDir = ROOT_DIR) {
  const code = fs.readFileSync(filePath, 'utf8');
  const tokens = scanTopLevelTokens(code);
  const deps = [];
  const edits = []; // { start, end, replacement }
  const exportedGetters = []; // { exportName, localName }
  let tempCounter = 0;

  function resolveDep(specifier) {
    if (!specifier.startsWith('.')) {
      throw new Error(`External/bare import "${specifier}" is forbidden in offline MechLab (${filePath})`);
    }
    const dir = path.dirname(filePath);
    let resolved = path.resolve(dir, specifier);
    if (!fs.existsSync(resolved) && fs.existsSync(`${resolved}.js`)) {
      resolved = `${resolved}.js`;
    }
    if (!fs.existsSync(resolved)) {
      throw new Error(`Cannot resolve import "${specifier}" from ${filePath}`);
    }
    const relId = toPosix(path.relative(rootDir, resolved));
    deps.push({ id: relId, absPath: resolved });
    return relId;
  }

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok.topLevel || tok.type !== 'ident') continue;

    // Ignore `import.meta` or dynamic `import(`
    if (tok.value === 'import') {
      const next = tokens[i + 1];
      if (!next) continue;
      if (next.type === 'punct' && (next.value === '.' || next.value === '(')) continue;

      const stmtStart = tok.start;
      let cursor = i + 1;

      // Side-effect import: import './x.js';
      if (tokens[cursor].type === 'string') {
        const depId = resolveDep(tokens[cursor].raw);
        let stmtEnd = tokens[cursor].end;
        if (tokens[cursor + 1] && tokens[cursor + 1].type === 'punct' && tokens[cursor + 1].value === ';') {
          stmtEnd = tokens[cursor + 1].end;
          cursor++;
        }
        edits.push({ start: stmtStart, end: stmtEnd, replacement: `__require(${JSON.stringify(depId)});` });
        i = cursor;
        continue;
      }

      let defaultName = null;
      let namespaceName = null;
      let namedSpecs = null;

      if (tokens[cursor].type === 'ident') {
        defaultName = tokens[cursor].value;
        cursor++;
        if (tokens[cursor] && tokens[cursor].type === 'punct' && tokens[cursor].value === ',') {
          cursor++;
        }
      }

      if (tokens[cursor] && tokens[cursor].type === 'punct' && tokens[cursor].value === '*') {
        // * as ns
        cursor++; // skip *
        if (tokens[cursor]?.value !== 'as') {
          throw new Error(`Expected 'as' in namespace import in ${filePath}`);
        }
        cursor++;
        namespaceName = tokens[cursor].value;
        cursor++;
      } else if (tokens[cursor] && tokens[cursor].type === 'punct' && tokens[cursor].value === '{') {
        const parsed = parseNamedList(tokens, cursor);
        namedSpecs = parsed.specifiers;
        cursor = parsed.endIdx + 1;
      }

      if (tokens[cursor]?.type !== 'ident' || tokens[cursor].value !== 'from') {
        throw new Error(`Expected 'from' in import statement in ${filePath}`);
      }
      cursor++;
      if (tokens[cursor]?.type !== 'string') {
        throw new Error(`Expected module path string in import statement in ${filePath}`);
      }
      const depId = resolveDep(tokens[cursor].raw);
      let stmtEnd = tokens[cursor].end;
      if (tokens[cursor + 1] && tokens[cursor + 1].type === 'punct' && tokens[cursor + 1].value === ';') {
        stmtEnd = tokens[cursor + 1].end;
        cursor++;
      }

      const parts = [];
      const reqExpr = `__require(${JSON.stringify(depId)})`;
      if (namespaceName && !defaultName && !namedSpecs) {
        parts.push(`const ${namespaceName} = ${reqExpr};`);
      } else if (defaultName && !namespaceName && !namedSpecs) {
        parts.push(`const ${defaultName} = ${reqExpr}.default;`);
      } else if (namedSpecs && !defaultName && !namespaceName) {
        const destruct = namedSpecs
          .map((s) => (s.orig === s.alias ? s.orig : `${s.orig}: ${s.alias}`))
          .join(', ');
        parts.push(`const { ${destruct} } = ${reqExpr};`);
      } else {
        const tmp = `__imp_${tempCounter++}`;
        parts.push(`const ${tmp} = ${reqExpr};`);
        if (defaultName) parts.push(`const ${defaultName} = ${tmp}.default;`);
        if (namespaceName) parts.push(`const ${namespaceName} = ${tmp};`);
        if (namedSpecs) {
          const destruct = namedSpecs
            .map((s) => (s.orig === s.alias ? s.orig : `${s.orig}: ${s.alias}`))
            .join(', ');
          parts.push(`const { ${destruct} } = ${tmp};`);
        }
      }

      edits.push({ start: stmtStart, end: stmtEnd, replacement: parts.join(' ') });
      i = cursor;
      continue;
    }

    if (tok.value === 'export') {
      const next = tokens[i + 1];
      if (!next) continue;

      // Case 1: export * from './x.js'; OR export * as ns from './x.js';
      if (next.type === 'punct' && next.value === '*') {
        let cursor = i + 2;
        let nsAlias = null;
        if (tokens[cursor]?.type === 'ident' && tokens[cursor].value === 'as') {
          cursor++;
          nsAlias = tokens[cursor].value;
          cursor++;
        }
        if (tokens[cursor]?.value !== 'from') {
          throw new Error(`Expected 'from' in export * statement in ${filePath}`);
        }
        cursor++;
        const depId = resolveDep(tokens[cursor].raw);
        let stmtEnd = tokens[cursor].end;
        if (tokens[cursor + 1]?.type === 'punct' && tokens[cursor + 1].value === ';') {
          stmtEnd = tokens[cursor + 1].end;
          cursor++;
        }
        const replacement = nsAlias
          ? `__exports.${nsAlias} = __require(${JSON.stringify(depId)});`
          : `__reexport(__exports, __require(${JSON.stringify(depId)}));`;
        edits.push({ start: tok.start, end: stmtEnd, replacement });
        i = cursor;
        continue;
      }

      // Case 2: export { a, b as c } [from './x.js'];
      if (next.type === 'punct' && next.value === '{') {
        const parsed = parseNamedList(tokens, i + 1);
        let cursor = parsed.endIdx + 1;
        if (tokens[cursor]?.type === 'ident' && tokens[cursor].value === 'from') {
          cursor++;
          const depId = resolveDep(tokens[cursor].raw);
          let stmtEnd = tokens[cursor].end;
          if (tokens[cursor + 1]?.type === 'punct' && tokens[cursor + 1].value === ';') {
            stmtEnd = tokens[cursor + 1].end;
            cursor++;
          }
          const tmp = `__reexp_${tempCounter++}`;
          const lines = [`const ${tmp} = __require(${JSON.stringify(depId)});`];
          for (const s of parsed.specifiers) {
            lines.push(`__defineExport(__exports, ${JSON.stringify(s.alias)}, () => ${tmp}[${JSON.stringify(s.orig)}]);`);
          }
          edits.push({ start: tok.start, end: stmtEnd, replacement: lines.join(' ') });
          i = cursor;
          continue;
        }
        // Local export list: export { a, b as c };
        let stmtEnd = tokens[parsed.endIdx].end;
        if (tokens[cursor]?.type === 'punct' && tokens[cursor].value === ';') {
          stmtEnd = tokens[cursor].end;
          cursor++;
        } else {
          cursor = parsed.endIdx;
        }
        for (const s of parsed.specifiers) {
          exportedGetters.push({ exportName: s.alias, localName: s.orig });
        }
        edits.push({ start: tok.start, end: stmtEnd, replacement: '' });
        i = cursor;
        continue;
      }

      // Case 3: export default ...
      if (next.type === 'ident' && next.value === 'default') {
        const after = tokens[i + 2];
        if (
          after &&
          after.type === 'ident' &&
          (after.value === 'function' || after.value === 'class' || after.value === 'async')
        ) {
          // Check if named function/class declaration
          let nameTokIdx = i + 3;
          if (after.value === 'async' && tokens[i + 3]?.value === 'function') {
            nameTokIdx = i + 4;
          }
          if (tokens[nameTokIdx]?.type === 'punct' && tokens[nameTokIdx].value === '*') {
            nameTokIdx++;
          }
          if (tokens[nameTokIdx]?.type === 'ident') {
            const name = tokens[nameTokIdx].value;
            edits.push({ start: tok.start, end: next.end, replacement: '' });
            exportedGetters.push({ exportName: 'default', localName: name });
            i = nameTokIdx;
            continue;
          }
        }
        // Expression default export
        edits.push({ start: tok.start, end: next.end, replacement: '__exports.default =' });
        i = i + 1;
        continue;
      }

      // Case 4: export function / async function / class
      if (next.type === 'ident' && (next.value === 'function' || next.value === 'class' || next.value === 'async')) {
        let nameTokIdx = i + 2;
        if (next.value === 'async' && tokens[i + 2]?.value === 'function') {
          nameTokIdx = i + 3;
        }
        if (tokens[nameTokIdx]?.type === 'punct' && tokens[nameTokIdx].value === '*') {
          nameTokIdx++;
        }
        const name = tokens[nameTokIdx]?.value;
        if (!name) throw new Error(`Missing identifier in export declaration in ${filePath}`);
        edits.push({ start: tok.start, end: tok.end, replacement: '' });
        exportedGetters.push({ exportName: name, localName: name });
        i = nameTokIdx;
        continue;
      }

      // Case 5: export const / let / var
      if (next.type === 'ident' && (next.value === 'const' || next.value === 'let' || next.value === 'var')) {
        const bound = extractDeclaredBindings(tokens, i + 2, code);
        if (bound.length === 0) {
          throw new Error(`Could not extract binding names from export ${next.value} in ${filePath}`);
        }
        edits.push({ start: tok.start, end: tok.end, replacement: '' });
        for (const name of bound) {
          exportedGetters.push({ exportName: name, localName: name });
        }
        i = i + 1;
        continue;
      }
    }
  }

  // Apply edits in reverse offset order
  edits.sort((a, b) => b.start - a.start);
  let transformed = code;
  for (const e of edits) {
    transformed = transformed.slice(0, e.start) + e.replacement + transformed.slice(e.end);
  }

  // Attach exported getters at end of module body (supports hoisting & live let bindings)
  if (exportedGetters.length > 0) {
    const tail = exportedGetters
      .map(
        ({ exportName, localName }) =>
          `__defineExport(__exports, ${JSON.stringify(exportName)}, () => ${localName});`
      )
      .join('\n');
    transformed = `${transformed}\n${tail}\n`;
  }

  return { transformed, deps };
}

/**
 * Recursively bundle JS modules starting from entryRelPath into a classic IIFE script.
 */
export function bundleJs({
  entryRelPath = 'src/app/main.js',
  outRelPath = 'dist/app.bundle.js',
  rootDir = ROOT_DIR,
} = {}) {
  const entryAbs = path.resolve(rootDir, entryRelPath);
  const entryId = toPosix(path.relative(rootDir, entryAbs));
  const visited = new Map(); // id -> transformed code

  function visit(absPath) {
    const id = toPosix(path.relative(rootDir, absPath));
    if (visited.has(id)) return;
    visited.set(id, null); // reserve slot to prevent infinite loop on cycles
    const { transformed, deps } = transformModule(absPath, rootDir);
    visited.set(id, transformed);
    for (const dep of deps) {
      visit(dep.absPath);
    }
  }

  visit(entryAbs);

  const moduleEntries = [];
  for (const [id, body] of visited.entries()) {
    const indented = body
      .split('\n')
      .map((line) => (line.length ? `    ${line}` : ''))
      .join('\n');
    moduleEntries.push(
      `  ${JSON.stringify(id)}: function (__require, __exports) {\n${indented}\n  }`
    );
  }

  const bundle = `/* MechLab Classic Script Bundle (generated by scripts/build.mjs — offline file:// ready) */
(function () {
  'use strict';

  function __defineExport(target, name, getter) {
    Object.defineProperty(target, name, {
      enumerable: true,
      configurable: true,
      get: getter,
    });
  }

  function __reexport(target, source) {
    for (const key of Object.keys(source)) {
      if (key === 'default') continue;
      __defineExport(target, key, () => source[key]);
    }
  }

  const __modules = {
${moduleEntries.join(',\n\n')}
  };

  const __cache = Object.create(null);

  function __require(id) {
    if (__cache[id]) return __cache[id];
    const factory = __modules[id];
    if (!factory) {
      throw new Error('MechLab bundle: missing module ' + id);
    }
    const exports = {};
    __cache[id] = exports;
    factory(__require, exports);
    return exports;
  }

  __require(${JSON.stringify(entryId)});
})();
`;

  // Verify generated bundle parses cleanly as a classic JS script
  new vm.Script(bundle, { filename: outRelPath });

  const outAbs = path.resolve(rootDir, outRelPath);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, bundle, 'utf8');

  return {
    outPath: outAbs,
    moduleCount: visited.size,
    modules: [...visited.keys()],
    bytes: Buffer.byteLength(bundle, 'utf8'),
  };
}

/**
 * Recursively resolve `@import './...';` statements in CSS into one offline stylesheet.
 */
export function bundleCss({
  entryRelPath = 'src/styles/main.css',
  outRelPath = 'dist/styles.bundle.css',
  rootDir = ROOT_DIR,
} = {}) {
  const entryAbs = path.resolve(rootDir, entryRelPath);
  const seen = new Set();

  function inlineCss(absPath) {
    const norm = path.resolve(absPath);
    if (seen.has(norm)) return '';
    seen.add(norm);
    const raw = fs.readFileSync(norm, 'utf8');
    const relLabel = toPosix(path.relative(rootDir, norm));
    const importRe = /^\s*@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;\s*$/gm;
    const body = raw.replace(importRe, (_, spec) => {
      if (/^https?:\/\//i.test(spec) || spec.startsWith('//')) {
        throw new Error(`External CSS @import "${spec}" is forbidden in offline MechLab (${relLabel})`);
      }
      const target = path.resolve(path.dirname(norm), spec);
      return inlineCss(target);
    });
    return `/* === ${relLabel} === */\n${body.trim()}\n`;
  }

  const combined = `/* MechLab Stylesheet Bundle (generated by scripts/build.mjs — offline file:// ready) */\n\n${inlineCss(entryAbs)}`;
  const outAbs = path.resolve(rootDir, outRelPath);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, combined, 'utf8');

  return {
    outPath: outAbs,
    fileCount: seen.size,
    bytes: Buffer.byteLength(combined, 'utf8'),
  };
}

export function buildAll(rootDir = ROOT_DIR) {
  const jsResult = bundleJs({ rootDir });
  const cssResult = bundleCss({ rootDir });
  return { js: jsResult, css: cssResult };
}

// Run CLI if executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const t0 = performance.now();
  const { js, css } = buildAll(ROOT_DIR);
  const dt = (performance.now() - t0).toFixed(1);
  console.log(
    `[MechLab build] OK in ${dt} ms — JS: ${js.moduleCount} modules (${js.bytes} B), CSS: ${css.fileCount} files (${css.bytes} B)`
  );
}
