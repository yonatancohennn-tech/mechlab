import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual, linspace } from '../src/core/math.js';
import { complex, fromPolar, cDiv, cExp, cSub, cMul, cApproxEqual } from '../src/core/complex.js';
import {
  diffCentral,
  diffCentral4,
  diffSecond,
  diffComplex,
  integrateTrapz,
  cumulativeTrapz,
  integrateSimpson,
  integrateAdaptiveSimpson,
  integrateGaussLegendre,
  contourIntegral,
  bisect,
  brent,
  newtonRaphson,
  rk4Integrate,
  rk45Integrate,
} from '../src/core/calculus.js';

describe('src/core/calculus — differentiation, quadrature, contours, roots & ODEs', () => {
  it('matches analytic derivatives (central, 4th-order, 2nd derivative, and complex-step)', () => {
    assert.ok(approxEqual(diffCentral(Math.sin, 1.0), Math.cos(1.0), 1e-10));
    assert.ok(approxEqual(diffCentral4(Math.sin, 1.0), Math.cos(1.0), 1e-13));
    assert.ok(approxEqual(diffSecond((x) => Math.exp(2 * x), 0.5), 4 * Math.exp(1), 1e-8));

    // Complex-step derivative of f(z) = e^z * sin(z) at x = 0.7 -> f'(x) = e^x (sin x + cos x)
    const fC = (z) => cMul(cExp(z), complex(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im)));
    const exact = Math.exp(0.7) * (Math.sin(0.7) + Math.cos(0.7));
    assert.ok(approxEqual(diffComplex(fC, 0.7), exact, 1e-14));
  });

  it('matches closed-form definite integrals across all quadrature methods', () => {
    // int_0^pi sin(x) dx = 2
    assert.ok(approxEqual(integrateTrapz(Math.sin, 0, Math.PI, 400), 2, 2e-5));
    // Simpson n=40 theoretical error = (pi/180)*(pi/40)^4 ≈ 6.64e-7; n=100 ≈ 1.7e-8
    assert.ok(approxEqual(integrateSimpson(Math.sin, 0, Math.PI, 40), 2, 1e-6));
    assert.ok(approxEqual(integrateSimpson(Math.sin, 0, Math.PI, 100), 2, 3e-8));
    assert.ok(approxEqual(integrateAdaptiveSimpson(Math.sin, 0, Math.PI, { tol: 1e-12 }), 2, 1e-12));

    // int_0^1 4/(1+x^2) dx = pi
    const piEst = integrateGaussLegendre((x) => 4 / (1 + x * x), 0, 1, 8);
    assert.ok(approxEqual(piEst, Math.PI, 1e-14));

    // 5-pt Gauss-Legendre is exact for degree-9 polynomials: int_0^2 x^9 dx = 2^10 / 10 = 102.4
    assert.ok(approxEqual(integrateGaussLegendre((x) => x ** 9, 0, 2, 1), 102.4, 1e-12));

    // Cumulative trapezoid of constant shear V = -10 over [0, 4] -> M(x) = -10x
    const xs = linspace(0, 4, 41);
    const vs = xs.map(() => -10);
    const ms = cumulativeTrapz(xs, vs, 40);
    assert.ok(approxEqual(ms[ms.length - 1], 0, 1e-12));
  });

  it('verifies Cauchy integral formula (1/(2*pi*i)) * oint_{|z|=2} e^z/(z-1) dz = e', () => {
    const f = (z) => cDiv(cExp(z), cSub(z, complex(1, 0)));
    const gamma = (t) => fromPolar(2, t);
    const dgamma = (t) => complex(-2 * Math.sin(t), 2 * Math.cos(t));
    const integral = contourIntegral(f, gamma, dgamma, 0, 2 * Math.PI, { panels: 64, closed: true });
    const value = cDiv(integral, complex(0, 2 * Math.PI));
    assert.ok(cApproxEqual(value, complex(Math.E, 0), 1e-12));
  });

  it('finds roots via bisection, Brent, and Newton-Raphson to machine precision', () => {
    const fSqrt2 = (x) => x * x - 2;
    const b1 = bisect(fSqrt2, 1, 2, { tol: 1e-12 });
    const b2 = brent(fSqrt2, 1, 2, { tol: 1e-13 });
    const n1 = newtonRaphson(fSqrt2, (x) => 2 * x, 1.5, { tol: 1e-14 });
    assert.ok(b1.converged && approxEqual(b1.root, Math.SQRT2, 1e-11));
    assert.ok(b2.converged && approxEqual(b2.root, Math.SQRT2, 1e-12));
    assert.ok(n1.converged && approxEqual(n1.root, Math.SQRT2, 1e-14));

    // Kepler's equation E - 0.5*sin(E) = 1
    const kepler = (E) => E - 0.5 * Math.sin(E) - 1;
    const kSol = brent(kepler, 0, Math.PI, { tol: 1e-13 });
    assert.ok(kSol.converged && Math.abs(kepler(kSol.root)) < 1e-13);
  });

  it('matches analytic harmonic oscillator and damped 2nd-order step response via RK4 and RK45', () => {
    // Harmonic oscillator: x'' + 4x = 0, x(0)=1, x'(0)=0 => x(t) = cos(2t)
    const sho = (_t, y) => [y[1], -4 * y[0]];
    const rk4Coarse = rk4Integrate(sho, [1, 0], 0, 2 * Math.PI, 200);
    const rk4Fine = rk4Integrate(sho, [1, 0], 0, 2 * Math.PI, 400);
    const errCoarse = Math.abs(rk4Coarse.y[rk4Coarse.y.length - 1][1]);
    const errFine = Math.abs(rk4Fine.y[rk4Fine.y.length - 1][1]);
    // Verify both accuracy and theoretical 4th-order O(h^4) convergence ratio (~16x)
    assert.ok(approxEqual(rk4Fine.y[rk4Fine.y.length - 1][0], 1, 1e-7));
    assert.ok(errFine < 5e-7, `Expected RK4 velocity error < 5e-7, got ${errFine}`);
    assert.ok(errCoarse / errFine > 15 && errCoarse / errFine < 17, `Expected ~16x O(h^4) ratio, got ${errCoarse / errFine}`);

    // Underdamped step response: y'' + 2*zeta*wn*y' + wn^2*y = wn^2
    const wn = 3.0;
    const zeta = 0.25;
    const wd = wn * Math.sqrt(1 - zeta * zeta);
    const phi = Math.atan2(Math.sqrt(1 - zeta * zeta), zeta);
    const exactStep = (t) => 1 - (Math.exp(-zeta * wn * t) / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t + phi);

    const ode = (_t, y) => [y[1], wn * wn * (1 - y[0]) - 2 * zeta * wn * y[1]];
    const sol = rk45Integrate(ode, [0, 0], 0, 6, { absTol: 1e-9, relTol: 1e-8 });
    let maxErr = 0;
    for (let i = 0; i < sol.t.length; i++) {
      maxErr = Math.max(maxErr, Math.abs(sol.y[i][0] - exactStep(sol.t[i])));
    }
    assert.ok(maxErr < 1e-6, `Expected RK45 error < 1e-6, got ${maxErr}`);
  });
});
