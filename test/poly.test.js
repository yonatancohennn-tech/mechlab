import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual } from '../src/core/math.js';
import { complex, fromPolar, cAbs, cSub } from '../src/core/complex.js';
import {
  polyEval,
  polyEvalComplex,
  polyMul,
  polyDiv,
  polyDeriv,
  polyInteg,
  polyRoots,
  polySquareFree,
  polyRootsWithMultiplicity,
  polyFromRoots,
} from '../src/core/poly.js';

function maxRootMatchError(computed, expected) {
  assert.equal(computed.length, expected.length);
  const used = new Set();
  let worst = 0;
  for (const exp of expected) {
    let bestErr = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < computed.length; i++) {
      if (used.has(i)) continue;
      const err = cAbs(cSub(computed[i], exp));
      if (err < bestErr) {
        bestErr = err;
        bestIdx = i;
      }
    }
    used.add(bestIdx);
    worst = Math.max(worst, bestErr);
  }
  return worst;
}

describe('src/core/poly — algebra, division, and Aberth-Ehrlich complex roots', () => {
  it('avoids catastrophic cancellation on stiff quadratic x^2 - 1e8 x + 1 = 0', () => {
    const roots = polyRoots([1, -1e8, 1]);
    // Exact small root = 1 / (5e7 + sqrt(2.5e15 - 1)) = 1e-8 + 1e-24 + ...
    assert.ok(approxEqual(roots[0].re, 1e-8, 0, 1e-13));
    assert.ok(approxEqual(roots[1].re, 1e8, 0, 1e-13));
  });

  it('finds all 4 complex roots of z^4 + 1 = 0 against analytic e^(i*pi*(2k+1)/4)', () => {
    const computed = polyRoots([1, 0, 0, 0, 1]);
    const exact = [0, 1, 2, 3].map((k) => fromPolar(1, (Math.PI * (2 * k + 1)) / 4));
    const err = maxRootMatchError(computed, exact);
    assert.ok(err < 1e-12, `Expected root error < 1e-12, got ${err}`);
  });

  it('finds all 6th roots of unity z^6 - 1 = 0', () => {
    const computed = polyRoots([1, 0, 0, 0, 0, 0, -1]);
    const exact = [0, 1, 2, 3, 4, 5].map((k) => fromPolar(1, (Math.PI * k) / 3));
    const err = maxRootMatchError(computed, exact);
    assert.ok(err < 1e-12, `Expected root error < 1e-12, got ${err}`);
  });

  it('finds mixed real + complex conjugate roots and exact zero roots', () => {
    // (s + 1)(s + 2)(s^2 + 2s + 5) = s^4 + 5s^3 + 13s^2 + 19s + 10
    const p = [1, 5, 13, 19, 10];
    const computed = polyRoots(p);
    const exact = [complex(-2, 0), complex(-1, 0), complex(-1, 2), complex(-1, -2)];
    assert.ok(maxRootMatchError(computed, exact) < 1e-12);
    for (const r of computed) {
      assert.ok(cAbs(polyEvalComplex(p, r)) < 1e-11);
    }

    // s^3 * (s - 3) = s^4 - 3s^3
    const withZeros = polyRoots([1, -3, 0, 0, 0]);
    const exactZeros = [complex(0, 0), complex(0, 0), complex(0, 0), complex(3, 0)];
    assert.ok(maxRootMatchError(withZeros, exactZeros) < 1e-12);
  });

  it('satisfies polynomial remainder theorem and derivative/integral inverses', () => {
    const p = [2, -3, 0, 5, -7];
    const r = 2.5;
    const { quotient, remainder } = polyDiv(p, [1, -r]);
    assert.equal(remainder.length, 1);
    assert.ok(approxEqual(remainder[0], polyEval(p, r), 1e-12));

    // Reconstruct dividend: q*(x - r) + R == p
    const rebuilt = polyMul(quotient, [1, -r]);
    rebuilt[rebuilt.length - 1] += remainder[0];
    for (let i = 0; i < p.length; i++) {
      assert.ok(approxEqual(rebuilt[i], p[i], 1e-12));
    }

    // d/dx (integral(p)) == p
    const dp = polyDeriv(polyInteg(p, 42));
    assert.equal(dp.length, p.length);
    for (let i = 0; i < p.length; i++) {
      assert.ok(approxEqual(dp[i], p[i], 1e-12));
    }

    // polyFromRoots matches expanded product
    const monic = polyFromRoots([-1, -2, complex(-1, 2), complex(-1, -2)]);
    for (let i = 0; i < monic.length; i++) {
      assert.ok(approxEqual(monic[i], [1, 5, 13, 19, 10][i], 1e-12));
    }
  });

  it('recovers exact high-multiplicity roots via square-free decomposition without merging close distinct roots', () => {
    // High-multiplicity real and complex roots: (z+1)^3, (z-10)^4, (z^2+1)^2
    const sf3 = polySquareFree([1, 3, 3, 1]);
    assert.equal(sf3.length, 1);
    assert.equal(sf3[0].multiplicity, 3);

    const m10 = polyRootsWithMultiplicity([1, -40, 600, -4000, 10000]);
    assert.equal(m10.length, 1);
    assert.equal(m10[0].multiplicity, 4);
    assert.ok(approxEqual(m10[0].root.re, 10, 1e-12));
    assert.equal(m10[0].root.im, 0);

    const mImag2 = polyRootsWithMultiplicity([1, 0, 2, 0, 1]); // (s^2 + 1)^2
    assert.equal(mImag2.length, 2);
    assert.equal(mImag2[0].multiplicity, 2);
    assert.equal(mImag2[1].multiplicity, 2);
    assert.ok(cAbs(cSub(mImag2[0].root, complex(0, 1))) < 1e-12);
    assert.ok(cAbs(cSub(mImag2[1].root, complex(0, -1))) < 1e-12);

    // Closely spaced distinct roots (z-1)(z-1.00005) must NOT be merged
    const mClose = polyRootsWithMultiplicity([1, -2.00005, 1.00005]);
    assert.equal(mClose.length, 2);
    assert.equal(mClose[0].multiplicity, 1);
    assert.equal(mClose[1].multiplicity, 1);
    assert.ok(approxEqual(mClose[0].root.re, 1.0, 1e-10));
    assert.ok(approxEqual(mClose[1].root.re, 1.00005, 1e-10));
  });
});
