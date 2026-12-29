// Runs every practice generator over 1000 seeds and checks that each problem is well formed and solvable.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_PRACTICE_BANKS } from '../src/modules/exam/banks.js';
import { generateExamPracticeProblems } from '../src/modules/exam/practice.js';

const banks = { ...MODULE_PRACTICE_BANKS, exam: generateExamPracticeProblems };
const SEEDS = 1000;

describe('practice generators over 1000 seeds', () => {
  for (const [name, generate] of Object.entries(banks)) {
    it(`${name}: finite answers, full solutions, unique ids, valid choices`, () => {
      const bad = [];
      for (let seed = 1; seed <= SEEDS; seed++) {
        const problems = generate(seed);
        assert.ok(problems.length >= 8);
        assert.equal(new Set(problems.map((p) => p.id)).size, problems.length, `duplicate ids, seed ${seed}`);
        for (const p of problems) {
          const where = `${name} ${p.id}`;
          if (!p.prompt || !p.steps?.length) bad.push(`${where}: missing prompt or steps`);
          const text = JSON.stringify([p.prompt, p.formulaHint, p.steps, p.choices ?? p.options]);
          // IEEE-754 questions legitimately talk about NaN; anywhere else it is a failed computation.
          const broken = /IEEE/.test(text) ? /undefined|\[object Object\]/ : /\bNaN\b|undefined|\[object Object\]/;
          if (broken.test(text)) bad.push(`${where}: broken text`);
          const options = p.choices ?? p.options;
          if (options) {
            const labels = options.map((o) => (typeof o === 'object' ? o.label ?? o.text : o));
            if (new Set(labels).size !== labels.length) bad.push(`${where}: duplicate choices`);
            const right = options.filter((o) => String(o.value ?? o) === String(p.answer)).length;
            if (right !== 1) bad.push(`${where}: ${right} correct choices`);
          } else if (typeof p.answer === 'number' && !Number.isFinite(p.answer)) {
            bad.push(`${where}: answer ${p.answer}`);
          }
        }
      }
      assert.deepEqual(bad.slice(0, 10), [], `${bad.length} bad problems`);
    });
  }
});
