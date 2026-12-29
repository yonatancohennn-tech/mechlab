/**
 * Pure RTL/LTR bidirectional text segmentation & Unicode isolate helpers.
 * Zero DOM dependencies — shared by src/plot (Canvas 2D, SVG) and src/ui.
 */

const HEBREW_RE = /[\u0590-\u05FF]/;
export const LRI = '\u2066';
export const PDI = '\u2069';

/** True when `text` contains at least one Hebrew letter. */
export function hasHebrew(text) {
  return typeof text === 'string' && HEBREW_RE.test(text);
}

/** True when a non-Hebrew segment merits LTR isolation (numbers, formulas, Latin, signs). */
export function isTechnicalLtr(body) {
  if (!body) return false;
  return /[0-9A-Za-z\u0370-\u03FF\u1D2C-\u1D6A\u2070-\u209F\u2100-\u214F\u2200-\u22FF∞√∮∫∑∏∇∂′″°±−×÷]/.test(body);
}

/** True when `s` is a genuine half-open math interval like `[a, b)` or `(a, b]` with balanced internals. */
function isHalfOpenInterval(s) {
  if (s.length < 4) return false;
  const first = s[0];
  const last = s[s.length - 1];
  if (!((first === '[' && last === ')') || (first === '(' && last === ']'))) return false;
  const inner = s.slice(1, -1);
  if (!inner.includes(',')) return false;
  let dp = 0;
  let db = 0;
  let dc = 0;
  for (const ch of inner) {
    if (ch === '(') dp++;
    else if (ch === ')') {
      dp--;
      if (dp < 0) return false;
    } else if (ch === '[') db++;
    else if (ch === ']') {
      db--;
      if (db < 0) return false;
    } else if (ch === '{') dc++;
    else if (ch === '}') {
      dc--;
      if (dc < 0) return false;
    }
  }
  return dp === 0 && db === 0 && dc === 0;
}

/**
 * Strip trailing sentence punctuation from a candidate LTR math run,
 * while preserving mathematical factorials like `k!`, `0!`, `(m−1)!`, `(n+3)!`.
 */
function stripTrailingPunct(body) {
  let trail = '';
  let b = body;
  while (b.length > 0) {
    const last = b[b.length - 1];
    if (last === '!') {
      // Preserve math factorial: preceded by digit, single Latin/Greek symbol, or closing paren/bracket
      const before = b.slice(0, -1);
      const isFactorial =
        /(?:^|[^A-Za-z])[A-Za-z\u0370-\u03FF0-9)\]]$/.test(before) &&
        !/[A-Za-z]{2,}$/.test(before);
      if (isFactorial) break;
      trail = last + trail;
      b = before;
      continue;
    }
    if (last === '|') {
      // Only strip trailing `|` if preceded by whitespace (separator), not closing `|z|`
      if (b.length >= 2 && /\s/.test(b[b.length - 2])) {
        trail = last + trail;
        b = b.slice(0, -1);
        continue;
      }
      break;
    }
    if (/[\s,:;?.״"'–—\-•·/=⇒⇐→←]/.test(last)) {
      trail = last + trail;
      b = b.slice(0, -1);
      continue;
    }
    break;
  }
  return { body: b, trail };
}

/**
 * Trim unmatched outer delimiters and sentence punctuation from a candidate
 * LTR math/technical run inside Hebrew prose.
 */
function trimLtrRun(raw) {
  let lead = '';
  let body = raw;
  let trail = '';

  const stripLead = () => {
    const m = body.match(/^(?:[\s,:;!?״"'–—•·/⇒⇐→←]+|(?:-\s+|=\s+|\|\s+))+/);
    if (m) {
      lead += m[0];
      body = body.slice(m[0].length);
      return true;
    }
    return false;
  };

  stripLead();
  {
    const res = stripTrailingPunct(body);
    body = res.body;
    trail = res.trail + trail;
  }

  const pairs = [
    ['(', ')'],
    ['[', ']'],
    ['{', '}'],
  ];
  let changed = true;
  while (changed && body.length > 0 && !isHalfOpenInterval(body)) {
    changed = false;
    for (const [open, close] of pairs) {
      let depth = 0;
      let minDepth = 0;
      for (const ch of body) {
        if (ch === open) depth++;
        else if (ch === close) {
          depth--;
          if (depth < minDepth) minDepth = depth;
        }
      }
      if (minDepth < 0 && body.startsWith(close)) {
        body = body.slice(1);
        lead += close;
        changed = true;
      } else if (minDepth < 0 && body.endsWith(close)) {
        body = body.slice(0, -1);
        trail = close + trail;
        changed = true;
      } else if (depth > 0 && body.endsWith(open)) {
        body = body.slice(0, -1);
        trail = open + trail;
        changed = true;
      } else if (depth > 0 && body.startsWith(open)) {
        body = body.slice(1);
        lead += open;
        changed = true;
      }
    }
    if (changed) {
      stripLead();
      const res = stripTrailingPunct(body);
      body = res.body;
      trail = res.trail + trail;
    }
  }

  return { lead, body, trail };
}

/**
 * Find indices of unmatched brackets `(`, `)`, `[`, `]`, `{`, `}` inside a non-Hebrew chunk,
 * treating genuine half-open intervals `[a, b)` and `(a, b]` as matched pairs.
 */
function findUnmatchedBrackets(str) {
  const stack = [];
  const unmatched = new Set();
  const opens = new Set(['(', '[', '{']);
  const matchFor = { ')': '(', ']': '[', '}': '{' };

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (opens.has(ch)) {
      stack.push({ ch, idx: i });
    } else if (matchFor[ch]) {
      if (stack.length > 0 && stack[stack.length - 1].ch === matchFor[ch]) {
        stack.pop();
      } else if (
        stack.length > 0 &&
        ((stack[stack.length - 1].ch === '[' && ch === ')') ||
          (stack[stack.length - 1].ch === '(' && ch === ']')) &&
        str.slice(stack[stack.length - 1].idx + 1, i).includes(',')
      ) {
        // Genuine half-open interval like `(-180°, 180°]` or `[a, b)`
        stack.pop();
      } else {
        unmatched.add(i);
      }
    }
  }
  for (const item of stack) unmatched.add(item.idx);
  return unmatched;
}

/**
 * Split a non-Hebrew chunk (inside Hebrew prose) into sub-pieces so that:
 * 1. Unmatched brackets stay in RTL prose instead of being trapped inside an LTR span.
 * 2. Top-level prose separators (` | `, ` • `, ` — `, ` – `, `": "`, `: `, quotes,
 *    and space-separated gloss parentheticals like `O (M_O)` or `TDC (θ = 0°)`)
 *    stay in RTL flow so clauses keep natural right-to-left Hebrew reading order.
 */
function emitNonHebrewChunk(chunk, push) {
  if (!chunk) return;
  const trimmed = chunk.trim();
  if (!trimmed || /^[→←⇒⇐↔•·|—–,.;:!?()[\]{}"'״׳]+$/.test(trimmed)) {
    push(chunk, false);
    return;
  }

  // First, split around any unmatched brackets so they remain in RTL prose
  const unmatched = findUnmatchedBrackets(chunk);
  if (unmatched.size > 0) {
    let start = 0;
    for (let i = 0; i < chunk.length; i++) {
      if (unmatched.has(i)) {
        if (i > start) emitNonHebrewChunk(chunk.slice(start, i), push);
        push(chunk[i], false);
        start = i + 1;
      }
    }
    if (start < chunk.length) emitNonHebrewChunk(chunk.slice(start), push);
    return;
  }

  // Next, scan at bracket depth 0 for top-level prose separators between separate math runs
  const segments = [];
  let segStart = 0;
  let depth = 0;
  let i = 0;

  while (i < chunk.length) {
    const ch = chunk[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      if (depth === 0 && i > segStart) {
        // Check if preceded by whitespace after a non-operator token (e.g., `O (M_O)`, `1 (GM=9.54 dB)`, `V(x) [kN]`)
        let wsStart = i;
        while (wsStart > segStart && /\s/.test(chunk[wsStart - 1])) wsStart--;
        if (wsStart < i && wsStart > segStart) {
          const prevChar = chunk[wsStart - 1];
          // Keep together if preceded by a math operator, quantifier/sum, or colon/comma
          if (!/[+\-−*·×/=<>≤≥≠≈∈,;:|^~&⊕⇒⇐→←Σ∏∫∮]/.test(prevChar)) {
            segments.push({ text: chunk.slice(segStart, wsStart), sep: false });
            segments.push({ text: chunk.slice(wsStart, i), sep: true });
            segStart = i;
          }
        }
      }
      depth++;
      i++;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (depth > 0) depth--;
      i++;
      continue;
    }

    if (depth === 0) {
      // Split on top-level quotes `"` / `״`
      if (ch === '"' || ch === '״') {
        if (i > segStart) segments.push({ text: chunk.slice(segStart, i), sep: false });
        segments.push({ text: ch, sep: true });
        segStart = i + 1;
        i++;
        continue;
      }

      // Split on top-level spaced separators: ` | `, ` • `, ` — `, ` – `, ` ⇒ `, ` ⇐ `
      const spacedSep = chunk.slice(i).match(/^\s+[|•—–⇒⇐]\s+/);
      if (spacedSep) {
        if (i > segStart) segments.push({ text: chunk.slice(segStart, i), sep: false });
        segments.push({ text: spacedSep[0], sep: true });
        i += spacedSep[0].length;
        segStart = i;
        continue;
      }

      // Split on top-level `: ` or `; ` separating two clauses (e.g., `z₀ = 0: |z| < 1`, `1: 2`, `(K>0): 0 < K < 6`)
      const colonSep = chunk.slice(i).match(/^[:;]\s+/);
      if (colonSep && i > segStart && i + colonSep[0].length < chunk.length) {
        segments.push({ text: chunk.slice(segStart, i), sep: false });
        segments.push({ text: colonSep[0], sep: true });
        i += colonSep[0].length;
        segStart = i;
        continue;
      }
    }

    i++;
  }

  if (segStart < chunk.length) {
    segments.push({ text: chunk.slice(segStart), sep: false });
  }

  for (const seg of segments) {
    if (seg.sep) {
      push(seg.text, false);
      continue;
    }
    const { lead, body, trail } = trimLtrRun(seg.text);
    push(lead, false);
    if (isTechnicalLtr(body)) push(body, true);
    else push(body, false);
    push(trail, false);
  }
}

/**
 * Split a string into `{ text, ltr }` segments so embedded math, negative numbers,
 * space-grouped binary nibbles, byte arrays, intervals, tuples, inequalities,
 * and equations inside RTL Hebrew text never reorder under UAX #9.
 *
 * Honors explicit Unicode LRI/PDI (`\u2066...\u2069`) isolates if already present.
 */
export function splitBidiRuns(text) {
  if (text === null || text === undefined) return [];
  const str = String(text);
  if (!str) return [];
  if (!hasHebrew(str)) {
    const cleaned = str.replace(/[\u2066\u2069]/g, '');
    return [{ text: cleaned, ltr: isTechnicalLtr(cleaned) }];
  }

  const out = [];
  const push = (t, ltr) => {
    if (!t) return;
    if (out.length > 0 && out[out.length - 1].ltr === ltr) {
      out[out.length - 1].text += t;
    } else {
      out.push({ text: t, ltr });
    }
  };

  const explicitParts = str.split(/(\u2066[^\u2069]*\u2069)/g);
  for (const part of explicitParts) {
    if (!part) continue;
    if (part.startsWith(LRI) && part.endsWith(PDI)) {
      push(part.slice(1, -1), true);
      continue;
    }
    if (!hasHebrew(part)) {
      emitNonHebrewChunk(part, push);
      continue;
    }

    // Match Hebrew word + optional single attached prefix hyphen (even before `-5` as in `ב--5`)
    const tokens = part.split(/([\u0590-\u05FF][\u0590-\u05FF׳״]*(?:-(?=[^\s]))?)/g);
    for (const tok of tokens) {
      if (!tok) continue;
      if (hasHebrew(tok)) {
        push(tok, false);
        continue;
      }
      emitNonHebrewChunk(tok, push);
    }
  }

  return out;
}

/**
 * Wrap embedded LTR math runs inside a Hebrew string (or a pure technical/math
 * string displayed inside an RTL context) with Unicode LRI/PDI (`\u2066...\u2069`),
 * safe for `<option>`, `title` tooltips, Canvas 2D `fillText`, and SVG `<text>`.
 */
export function isolateBidiString(text) {
  if (typeof text !== 'string' || !text) return text;
  if (!hasHebrew(text)) {
    if (!isTechnicalLtr(text)) return text;
    if (text.startsWith(LRI) && text.endsWith(PDI)) return text;
    return `${LRI}${text}${PDI}`;
  }
  return splitBidiRuns(text)
    .map((run) => (run.ltr ? `${LRI}${run.text}${PDI}` : run.text))
    .join('');
}

/** Explicitly wrap an LTR math fragment with Unicode LRI/PDI markers. */
export function lri(expr) {
  return `${LRI}${String(expr)}${PDI}`;
}
