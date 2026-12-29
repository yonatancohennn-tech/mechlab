import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual } from '../src/core/math.js';
import {
  niceNumber,
  niceTicks,
  niceLogTicks,
  linearScale,
  logScale,
  computeBounds,
  equalAspectBounds,
  formatTick,
} from '../src/plot/scale.js';
import { svgPolylinePath } from '../src/plot/svg.js';

describe('src/plot/scale & src/plot/svg — plotting geometry and scaling', () => {
  it('computes clean Heckbert nice numbers and covering linear ticks', () => {
    assert.equal(niceNumber(0.37, true), 0.5);
    assert.equal(niceNumber(73, false), 100);

    const t = niceTicks(-13, 47, 6);
    assert.ok(t.min <= -13);
    assert.ok(t.max >= 47);
    assert.ok(t.ticks.includes(0));
    assert.ok(t.ticks.length >= 4 && t.ticks.length <= 12);
  });

  it('computes logarithmic decade major and minor ticks for Bode plots', () => {
    const lt = niceLogTicks(0.25, 450);
    assert.equal(lt.min, 0.1);
    assert.equal(lt.max, 1000);
    assert.deepEqual(lt.major, [0.1, 1, 10, 100, 1000]);
    assert.equal(lt.minor.length, 4 * 8); // 4 decades * (2..9)
  });

  it('round-trips linearScale and logScale with .invert()', () => {
    const sx = linearScale(-10, 30, 50, 450);
    assert.ok(approxEqual(sx(10), 250, 1e-12));
    assert.ok(approxEqual(sx.invert(250), 10, 1e-12));

    const sl = logScale(0.1, 1000, 0, 400);
    assert.ok(approxEqual(sl(10), 200, 1e-12));
    assert.ok(approxEqual(sl.invert(300), 100, 1e-11));
    assert.throws(() => logScale(-1, 10, 0, 100), RangeError);
  });

  it('enforces exact 1:1 pixel aspect ratio in equalAspectBounds (for Mohr/Nyquist/linkages)', () => {
    const raw = { xMin: -2, xMax: 2, yMin: -5, yMax: 5 };
    const width = 600;
    const height = 300;
    const eq = equalAspectBounds(raw, width, height);
    const pxPerUnitX = width / (eq.xMax - eq.xMin);
    const pxPerUnitY = height / (eq.yMax - eq.yMin);
    assert.ok(approxEqual(pxPerUnitX, pxPerUnitY, 1e-12));
    // Must fully contain the original bounds
    assert.ok(eq.xMin <= raw.xMin && eq.xMax >= raw.xMax);
    assert.ok(eq.yMin <= raw.yMin && eq.yMax >= raw.yMax);
  });

  it('computes bounds ignoring NaN breaks and builds disjoint SVG paths on discontinuities', () => {
    const b = computeBounds([{ x: [0, 1, 2, 3], y: [5, NaN, 10, 15] }], { includeZeroY: true, padX: 0, padY: 0 });
    assert.equal(b.xMin, 0);
    assert.equal(b.xMax, 3);
    assert.equal(b.yMin, 0);
    assert.equal(b.yMax, 15);

    const sx = linearScale(0, 3, 0, 300);
    const sy = linearScale(0, 15, 150, 0);
    const d = svgPolylinePath([0, 1, 2, 3], [0, NaN, 10, 15], sx, sy);
    // Must restart with a second 'M' command after NaN discontinuity
    assert.equal((d.match(/M/g) || []).length, 2);
    assert.equal(formatTick(1e-14, 1), '0');
  });
});
