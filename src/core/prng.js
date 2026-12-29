/**
 * Deterministic seeded PRNG (Mulberry32) and sampling helpers for reproducible
 * practice problem generators and Exam Mode quizzes.
 */

export function createRng(seed = 1) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng, min, max) {
  if (min > max) throw new RangeError(`randInt: min (${min}) > max (${max})`);
  return min + Math.floor(rng() * (max - min + 1));
}

export function randRange(rng, min, max, step = null) {
  if (step !== null) {
    const count = Math.floor((max - min) / step);
    return min + randInt(rng, 0, Math.max(0, count)) * step;
  }
  return min + rng() * (max - min);
}

export function randChoice(rng, items) {
  if (!items || items.length === 0) throw new RangeError('randChoice: empty list');
  return items[Math.floor(rng() * items.length)];
}

export function shuffle(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
