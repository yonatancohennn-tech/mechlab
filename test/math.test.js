import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  approxEqual,
  clamp,
  lerp,
  degToRad,
  radToDeg,
  normalizeAngle,
  linspace,
  logspace,
  factorial,
  binomial,
  gcd,
  lcm,
  formatNum,
  formatEngineering,
} from '../src/core/math.js';
import { convertUnit, magToDb, dbToMag } from '../src/core/units.js';
import { createRng, randInt, shuffle } from '../src/core/prng.js';

describe('src/core/math — numeric utilities & tolerances', () => {
  it('evaluates combinatorics against closed-form identities', () => {
    assert.equal(factorial(0), 1);
    assert.equal(factorial(10), 3628800);
    assert.equal(binomial(10, 4), 210);
    // Binomial theorem check: sum_{k=0}^12 C(12, k) = 2^12 = 4096
    let sum = 0;
    for (let k = 0; k <= 12; k++) sum += binomial(12, k);
    assert.equal(sum, 4096);
  });

  it('satisfies gcd(a,b) * lcm(a,b) = |a * b|', () => {
    const a = 84;
    const b = 36;
    assert.equal(gcd(a, b), 12);
    assert.equal(lcm(a, b), 252);
    assert.equal(gcd(a, b) * lcm(a, b), a * b);
  });

  it('generates exact linspace and logspace grids', () => {
    const lin = linspace(0, 10, 5);
    assert.deepEqual(lin, [0, 2.5, 5, 7.5, 10]);

    const log = logspace(-1, 2, 4);
    assert.equal(log.length, 4);
    assert.ok(approxEqual(log[0], 0.1, 1e-12));
    assert.ok(approxEqual(log[1], 1, 1e-12));
    assert.ok(approxEqual(log[2], 10, 1e-12));
    assert.ok(approxEqual(log[3], 100, 1e-12));
  });

  it('handles clamp, lerp, and angle conversions', () => {
    assert.equal(clamp(15, 0, 10), 10);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(lerp(10, 20, 0.25), 12.5);
    assert.ok(approxEqual(degToRad(180), Math.PI, 1e-15));
    assert.ok(approxEqual(radToDeg(Math.PI / 2), 90, 1e-15));
    assert.ok(approxEqual(normalizeAngle(3 * Math.PI), Math.PI, 1e-14));
    assert.ok(approxEqual(normalizeAngle(-3 * Math.PI / 2), Math.PI / 2, 1e-14));
  });

  it('formats numbers cleanly without -0 and with SI engineering prefixes', () => {
    assert.equal(formatNum(-1e-16), '0');
    assert.equal(formatNum(3.14159, { sigFigs: 4 }), '3.142');
    assert.equal(formatEngineering(25e6, 'Pa'), '25 MPa');
    assert.equal(formatEngineering(0.0045, 'm'), '4.5 mm');
  });
});

describe('src/core/units — engineering unit conversions', () => {
  it('converts SI stresses, angles, frequencies, and decibels accurately', () => {
    assert.ok(approxEqual(convertUnit(200, 'GPa', 'MPa'), 200000, 1e-9));
    assert.ok(approxEqual(convertUnit(60, 'rpm', 'rad/s'), 2 * Math.PI, 1e-12));
    assert.ok(approxEqual(convertUnit(1, 'in', 'mm'), 25.4, 1e-12));
    assert.ok(approxEqual(magToDb(10), 20, 1e-12));
    assert.ok(approxEqual(dbToMag(-6.020599913279624), 0.5, 1e-12));
    assert.throws(() => convertUnit(1, 'm', 'Pa'), RangeError);
  });
});

describe('src/core/prng — deterministic seeded PRNG', () => {
  it('produces identical sequences for identical seeds and preserves shuffle elements', () => {
    const r1 = createRng(2026);
    const r2 = createRng(2026);
    const seq1 = Array.from({ length: 10 }, () => randInt(r1, 1, 100));
    const seq2 = Array.from({ length: 10 }, () => randInt(r2, 1, 100));
    assert.deepEqual(seq1, seq2);

    const base = [1, 2, 3, 4, 5, 6, 7, 8];
    const shuf = shuffle(createRng(7), base);
    assert.deepEqual([...shuf].sort((a, b) => a - b), base);
  });
});
