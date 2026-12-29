import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  complex,
  fromPolar,
  cAdd,
  cMul,
  cDiv,
  cAbs,
  cSqrt,
  cExp,
  cLog,
  cPow,
  cSin,
  cCos,
  cSinh,
  cCosh,
  cApproxEqual,
  C_ONE,
  C_I,
} from '../src/core/complex.js';

describe('src/core/complex — analytic complex identities', () => {
  it('satisfies Euler identity e^(i*pi) + 1 = 0', () => {
    const res = cAdd(cExp(complex(0, Math.PI)), C_ONE);
    assert.ok(cApproxEqual(res, complex(0, 0), 1e-15));
  });

  it('satisfies De Moivre theorem (cos t + i sin t)^7 = cos(7t) + i sin(7t)', () => {
    const t = Math.PI / 5;
    const lhs = cPow(fromPolar(1, t), 7);
    const rhs = complex(Math.cos(7 * t), Math.sin(7 * t));
    assert.ok(cApproxEqual(lhs, rhs, 1e-14));
  });

  it('computes overflow-safe division at 1e200 magnitude (Smith algorithm)', () => {
    const a = complex(3e200, 4e200);
    const b = complex(1e200, 2e200);
    // Exact: (3+4i)/(1+2i) = (3+4i)(1-2i)/5 = (11 - 2i)/5 = 2.2 - 0.4i
    const q = cDiv(a, b);
    assert.ok(cApproxEqual(q, complex(2.2, -0.4), 1e-14));
  });

  it('computes principal square roots accurately across quadrants', () => {
    assert.ok(cApproxEqual(cSqrt(complex(3, 4)), complex(2, 1), 1e-15));
    assert.ok(cApproxEqual(cSqrt(complex(-1, 0)), complex(0, 1), 1e-15));
    assert.ok(cApproxEqual(cSqrt(complex(-3, -4)), complex(1, -2), 1e-15));
  });

  it('evaluates i^i = e^(-pi/2) and ln(e^z) = z in principal strip', () => {
    const ii = cPow(C_I, C_I);
    assert.ok(cApproxEqual(ii, complex(Math.exp(-Math.PI / 2), 0), 1e-14));

    const z = complex(1.3, -2.1);
    assert.ok(cApproxEqual(cLog(cExp(z)), z, 1e-14));
  });

  it('satisfies complex trigonometric and hyperbolic identities', () => {
    const z = complex(0.7, -1.2);
    const s = cSin(z);
    const c = cCos(z);
    const trigSum = cAdd(cMul(s, s), cMul(c, c));
    assert.ok(cApproxEqual(trigSum, C_ONE, 1e-14));

    const sh = cSinh(z);
    const ch = cCosh(z);
    const hypDiff = cAdd(cMul(ch, ch), complex(-cMul(sh, sh).re, -cMul(sh, sh).im));
    assert.ok(cApproxEqual(hypDiff, C_ONE, 1e-14));

    // sin(i*y) = i*sinh(y)
    const y = 1.4;
    assert.ok(cApproxEqual(cSin(complex(0, y)), complex(0, Math.sinh(y)), 1e-14));
    assert.ok(cAbs(complex(3, 4)) === 5);
  });
});
