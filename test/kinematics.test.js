import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEG_TO_RAD, RAD_TO_DEG } from '../src/core/math.js';
import { diffCentral4, diffSecond } from '../src/core/calculus.js';
import {
  NT_PRESETS,
  POLAR_PRESETS,
  PROJECTILE_PRESETS,
  SLIDER_CRANK_PRESETS,
  FOUR_BAR_PRESETS,
  analyzeNT,
  ntFromCartesian,
  evaluateCurveNT,
  sampleCurveNT,
  analyzePolar,
  evaluatePolarTrajectory,
  samplePolarTrajectory,
  solveProjectile,
  solveProjectileVacuum,
  solveProjectileLinearDrag,
  solveProjectileQuadraticDrag,
  solveSliderCrank,
  sampleSliderCrankCycle,
  classifyFourBar,
  solveFourBar,
  sampleFourBarCycle,
  buildNTSteps,
  buildPolarSteps,
  buildProjectileSteps,
  buildSliderCrankSteps,
  buildFourBarSteps,
} from '../src/core/kinematics.js';
import { generateKinematicsProblems } from '../src/modules/kinematics/practice.js';

describe('src/core/kinematics — independent analytic verification', () => {
  it('verifies normal-tangential (n-t) kinematics & kinetics against closed-form curves', () => {
    // Direct state check: v=20, vDot=3, rho=80, m=1500
    const d = analyzeNT({ v: 20, vDot: 3, rho: 80, mass: 1500 });
    assert.ok(Math.abs(d.an - 5) < 1e-14);
    assert.ok(Math.abs(d.aMag - Math.sqrt(34)) < 1e-14);
    assert.ok(Math.abs(d.Fn - 7500) < 1e-12);
    assert.ok(Math.abs(d.Ft - 4500) < 1e-12);
    assert.ok(Math.abs(d.power - 90000) < 1e-11);

    // Parabolic track y = k*x^2: rho = (1 + (2kx)^2)^(3/2) / (2k)
    const k = 0.1, x = 4, vx = 5, mass = 10;
    const p = evaluateCurveNT({ curveType: 'parabola', k, x0: x, vx0: vx, ax0: 0, t: 0, mass });
    const yp = 2 * k * x;
    const rhoRef = (1 + yp * yp) ** 1.5 / (2 * k);
    const vRef = vx * Math.sqrt(1 + yp * yp);
    const anRef = (vRef * vRef) / rhoRef;
    const atRef = (4 * k * k * x * vx * vx) / Math.sqrt(1 + yp * yp);
    assert.ok(Math.abs(p.rho - rhoRef) / rhoRef < 1e-14);
    assert.ok(Math.abs(p.v - vRef) / vRef < 1e-14);
    assert.ok(Math.abs(p.an - anRef) / anRef < 1e-14);
    assert.ok(Math.abs(p.at - atRef) / atRef < 1e-14);

    // Elliptical orbit curvature at apogee (t=0: rho = b^2/a) and general point
    const a = 12, b = 6, omega = 0.8;
    const e0 = evaluateCurveNT({ curveType: 'ellipse', a, b, omega, t: 0, mass: 2 });
    assert.ok(Math.abs(e0.rho - (b * b) / a) < 1e-13);
    assert.ok(Math.abs(e0.at) < 1e-14);
    assert.ok(Math.abs(e0.an - a * omega * omega) < 1e-13);

    const t1 = 0.7;
    const e1 = evaluateCurveNT({ curveType: 'ellipse', a, b, omega, t: t1, mass: 2 });
    const th = omega * t1;
    const rhoEllipseRef = (a * a * Math.sin(th) ** 2 + b * b * Math.cos(th) ** 2) ** 1.5 / (a * b);
    assert.ok(Math.abs(e1.rho - rhoEllipseRef) / rhoEllipseRef < 1e-13);

    // Accelerated circular motion: center of curvature must be exact origin (0, 0)
    const circ = evaluateCurveNT({ curveType: 'circle', R: 15, omega0: 1.2, alpha: 0.4, t: 2.0, mass: 3 });
    assert.ok(Math.abs(circ.rho - 15) < 1e-13);
    assert.ok(Math.hypot(circ.centerOfCurvature.x, circ.centerOfCurvature.y) < 1e-13);
    assert.ok(Math.abs(circ.at - 15 * 0.4) < 1e-13);
    assert.ok(Math.abs(circ.an - 15 * (1.2 + 0.4 * 2.0) ** 2) < 1e-13);
  });

  it('verifies polar (r-theta) kinematics, Coriolis term & central-force angular momentum', () => {
    // Archimedean spiral cross-checked independently against Cartesian 4th-order differentiation
    const r0 = 0.4, c = 0.35, omega0 = 2.0, alpha = 0.3, t = 1.5;
    const pol = evaluatePolarTrajectory({ trajType: 'archimedean', r0, rDot0: c, omega0, alpha, t, mass: 2.0 });
    const xOfT = (ti) => (r0 + c * ti) * Math.cos(omega0 * ti + 0.5 * alpha * ti * ti);
    const yOfT = (ti) => (r0 + c * ti) * Math.sin(omega0 * ti + 0.5 * alpha * ti * ti);
    const vxNum = diffCentral4(xOfT, t, 1e-4);
    const vyNum = diffCentral4(yOfT, t, 1e-4);
    const axNum = diffSecond(xOfT, t, 1e-3);
    const ayNum = diffSecond(yOfT, t, 1e-3);

    const arFromCart = axNum * pol.er.x + ayNum * pol.er.y;
    const aThFromCart = axNum * pol.eTheta.x + ayNum * pol.eTheta.y;
    assert.ok(Math.abs(pol.vel.x - vxNum) < 1e-9);
    assert.ok(Math.abs(pol.vel.y - vyNum) < 1e-9);
    assert.ok(Math.abs(pol.ar - arFromCart) < 1e-7);
    assert.ok(Math.abs(pol.aTheta - aThFromCart) < 1e-7);

    // Exact Coriolis term 2 * rDot * thetaDot
    const omegaNow = omega0 + alpha * t;
    assert.ok(Math.abs(pol.aCoriolis - 2 * c * omegaNow) < 1e-14);
    assert.ok(Math.abs(pol.torqueO - pol.r * pol.FTheta) < 1e-14);

    // Central force conservation of angular momentum: r^2*thetaDot = const => thetaDDot = -2*rDot*thetaDot/r => a_theta = 0
    const r = 2.5, rDot = 1.2, thetaDot = 3.0;
    const kepler = analyzePolar({
      r,
      rDot,
      rDDot: -0.8,
      thetaDeg: 60,
      thetaDot,
      thetaDDot: (-2 * rDot * thetaDot) / r,
      mass: 4,
    });
    assert.ok(Math.abs(kepler.aTheta) < 1e-14, 'Central force must have zero transverse acceleration');
    assert.ok(Math.abs(kepler.torqueO) < 1e-14, 'Central force must have zero torque about origin');

    // Logarithmic spiral r = r0*e^(k*theta): constant angle between r and v equals atan(1/k)
    const k = 0.25;
    const logSp = evaluatePolarTrajectory({ trajType: 'log-spiral', r0: 0.5, k, omega: 2.0, t: 1.3, mass: 1 });
    const angleRV = Math.atan2(logSp.vTheta, logSp.vr);
    assert.ok(Math.abs(angleRV - Math.atan2(1, k)) < 1e-14);
  });

  it('verifies projectile motion in vacuum, linear drag, and quadratic drag (exact 1D hyperbolic drop)', () => {
    // 1. Level ground vacuum: R = v0^2*sin(2*theta)/g, T = 2*v0*sin(theta)/g, H = v0^2*sin^2(theta)/(2g)
    const v0 = 30, angleDeg = 35, g = 9.81;
    const th = angleDeg * DEG_TO_RAD;
    const vac = solveProjectileVacuum({ v0, angleDeg, y0: 0, g });
    const rRef = (v0 * v0 * Math.sin(2 * th)) / g;
    const tRef = (2 * v0 * Math.sin(th)) / g;
    const hRef = (v0 * v0 * Math.sin(th) ** 2) / (2 * g);
    assert.ok(Math.abs(vac.range - rRef) / rRef < 1e-14);
    assert.ok(Math.abs(vac.flightTime - tRef) / tRef < 1e-14);
    assert.ok(Math.abs(vac.maxHeight - hRef) / hRef < 1e-14);

    // Complementary angle 90 - 35 = 55 deg must have identical range
    const vacComp = solveProjectileVacuum({ v0, angleDeg: 90 - angleDeg, y0: 0, g });
    assert.ok(Math.abs(vacComp.range - vac.range) < 1e-12);

    // 2. Elevated launch (y0 = 25 m): energy conservation & optimal launch angle beats +-0.5 deg
    const elev = solveProjectileVacuum({ v0: 25, angleDeg: 35, y0: 25, g });
    const vfRef = Math.sqrt(25 * 25 + 2 * g * 25);
    assert.ok(Math.abs(elev.impactSpeed - vfRef) / vfRef < 1e-14);
    const rOpt = solveProjectileVacuum({ v0: 25, angleDeg: elev.optimalAngleDeg, y0: 25, g }).range;
    const rLow = solveProjectileVacuum({ v0: 25, angleDeg: elev.optimalAngleDeg - 0.5, y0: 25, g }).range;
    const rHigh = solveProjectileVacuum({ v0: 25, angleDeg: elev.optimalAngleDeg + 0.5, y0: 25, g }).range;
    assert.ok(rOpt > rLow && rOpt > rHigh, 'Optimal elevated angle must strictly maximize range');

    // 3. Linear drag exact analytic closed-form verification
    const lin = solveProjectileLinearDrag({ v0: 32, angleDeg: 50, y0: 0, g: 9.81, dragCoeff: 0.25, mass: 1.0 });
    const gamma = 0.25;
    const tApexRef = Math.log(1 + (gamma * 32 * Math.sin(50 * DEG_TO_RAD)) / 9.81) / gamma;
    assert.ok(Math.abs(lin.tApex - tApexRef) < 1e-14);
    assert.ok(Math.abs(lin.evaluateAt(lin.flightTime).y) < 1e-12);
    assert.ok(lin.range < solveProjectileVacuum({ v0: 32, angleDeg: 50, y0: 0, g: 9.81 }).range);

    // 4. Quadratic drag RK45 vs EXACT independent closed-form 1D vertical drop with quadratic drag!
    // Exact analytic solution: y(t) = y0 - (vt^2/g) * ln(cosh(g*t/vt))
    // => T_exact = (vt/g) * acosh(exp(g*y0/vt^2)), vf_exact = vt * sqrt(1 - exp(-2*g*y0/vt^2))
    const yDrop = 100, kQuad = 0.01, mQuad = 1.0;
    const vt = Math.sqrt((mQuad * g) / kQuad);
    const tDropRef = (vt / g) * Math.acosh(Math.exp((g * yDrop) / (vt * vt)));
    const vfDropRef = vt * Math.sqrt(1 - Math.exp((-2 * g * yDrop) / (vt * vt)));
    const qDrop = solveProjectileQuadraticDrag({
      v0: 0,
      angleDeg: 0,
      y0: yDrop,
      g,
      dragCoeff: kQuad,
      mass: mQuad,
    });
    assert.ok(Math.abs(qDrop.flightTime - tDropRef) / tDropRef < 1e-8, `Expected T=${tDropRef}, got ${qDrop.flightTime}`);
    assert.ok(Math.abs(qDrop.impactSpeed - vfDropRef) / vfDropRef < 1e-8, `Expected vf=${vfDropRef}, got ${qDrop.impactSpeed}`);

    // Quadratic drag vacuum limit (tiny dragCoeff -> approaches vacuum range)
    const qTiny = solveProjectile({ v0: 30, angleDeg: 45, y0: 0, g: 9.81, dragModel: 'quadratic', dragCoeff: 1e-9, mass: 1 });
    assert.ok(Math.abs(qTiny.range - qTiny.vacuum.range) / qTiny.vacuum.range < 1e-6);
  });

  it('verifies slider-crank dead centers, quadrature, offset geometry, derivatives & virtual work', () => {
    const r = 0.2, l = 0.6, omega = 10;

    // TDC (theta = 0): x = l + r, v = 0, a = -r*w^2*(1 + r/l)
    const tdc = solveSliderCrank({ r, l, e: 0, thetaDeg: 0, omega, alpha: 0 });
    assert.ok(Math.abs(tdc.xp - (l + r)) < 1e-14);
    assert.ok(Math.abs(tdc.vp) < 1e-14);
    assert.ok(Math.abs(tdc.ap - -r * omega * omega * (1 + r / l)) < 1e-12);

    // BDC (theta = 180): x = l - r, v = 0, a = +r*w^2*(1 - r/l)
    const bdc = solveSliderCrank({ r, l, e: 0, thetaDeg: 180, omega, alpha: 0 });
    assert.ok(Math.abs(bdc.xp - (l - r)) < 1e-14);
    assert.ok(Math.abs(bdc.vp) < 1e-14);
    assert.ok(Math.abs(bdc.ap - r * omega * omega * (1 - r / l)) < 1e-12);

    // Quadrature (theta = 90): x = sqrt(l^2 - r^2), v = -r*w, omega3 = 0, a = r^2*w^2/sqrt(l^2-r^2)
    const q90 = solveSliderCrank({ r, l, e: 0, thetaDeg: 90, omega, alpha: 0 });
    const x90Ref = Math.sqrt(l * l - r * r);
    assert.ok(Math.abs(q90.xp - x90Ref) < 1e-14);
    assert.ok(Math.abs(q90.vp - -r * omega) < 1e-13);
    assert.ok(Math.abs(q90.omega3) < 1e-14);
    assert.ok(Math.abs(q90.ap - (r * r * omega * omega) / x90Ref) < 1e-12);

    // Offset slider-crank exact dead centers (velocity == 0 at thetaTDC & thetaBDC)
    const eOff = 0.08;
    const offBase = solveSliderCrank({ r, l, e: eOff, thetaDeg: 30, omega, alpha: 0 });
    assert.ok(Math.abs(offBase.xTDC - Math.sqrt((l + r) ** 2 - eOff * eOff)) < 1e-14);
    assert.ok(Math.abs(offBase.xBDC - Math.sqrt((l - r) ** 2 - eOff * eOff)) < 1e-14);
    const offTDC = solveSliderCrank({ r, l, e: eOff, thetaDeg: offBase.thetaTDCDeg, omega, alpha: 0 });
    const offBDC = solveSliderCrank({ r, l, e: eOff, thetaDeg: offBase.thetaBDCDeg, omega, alpha: 0 });
    assert.ok(Math.abs(offTDC.vp) < 1e-12);
    assert.ok(Math.abs(offBDC.vp) < 1e-12);

    // Independent 4th-order time differentiation with nonzero alpha & offset + virtual work power check
    const th0 = 52, w0 = 12, al0 = 7, mp = 2.4, fExt = -150;
    const gen = solveSliderCrank({ r, l, e: 0.06, thetaDeg: th0, omega: w0, alpha: al0, massPiston: mp, externalForce: fExt });
    const xpOfT = (dt) => {
      const thDeg = th0 + (w0 * dt + 0.5 * al0 * dt * dt) * RAD_TO_DEG;
      return solveSliderCrank({ r, l, e: 0.06, thetaDeg: thDeg, omega: w0 + al0 * dt, alpha: al0 }).xp;
    };
    const th3OfT = (dt) => {
      const thDeg = th0 + (w0 * dt + 0.5 * al0 * dt * dt) * RAD_TO_DEG;
      return solveSliderCrank({ r, l, e: 0.06, thetaDeg: thDeg, omega: w0 + al0 * dt, alpha: al0 }).theta3Rad;
    };
    assert.ok(Math.abs(gen.vp - diffCentral4(xpOfT, 0, 1e-4)) < 1e-8);
    assert.ok(Math.abs(gen.ap - diffSecond(xpOfT, 0, 1e-3)) < 1e-6);
    assert.ok(Math.abs(gen.omega3 - diffCentral4(th3OfT, 0, 1e-4)) < 1e-8);
    assert.ok(Math.abs(gen.alpha3 - diffSecond(th3OfT, 0, 1e-3)) < 1e-6);
    assert.ok(gen.loopResidual < 1e-14);

    // Virtual work power conservation: T*omega + F_ext*v_p == d/dt(0.5*m_p*v_p^2) = m_p*v_p*a_p
    const powerLHS = gen.crankTorque * w0 + fExt * gen.vp;
    const powerRHS = mp * gen.vp * gen.ap;
    assert.ok(Math.abs(powerLHS - powerRHS) < 1e-11);
  });

  it('verifies 4-bar linkage Grashof classes, Freudenstein loop closure, parallelogram & derivatives', () => {
    // 1. All Grashof classes
    assert.equal(classifyFourBar(10, 4, 9, 7).typeId, 'crank-rocker');
    assert.equal(classifyFourBar(4, 7, 8, 6).typeId, 'double-crank');
    assert.equal(classifyFourBar(9, 7, 4, 10).typeId, 'double-rocker');
    assert.equal(classifyFourBar(10, 7, 9, 4).typeId, 'rocker-crank');
    assert.equal(classifyFourBar(10, 5, 10, 5).typeId, 'change-point');
    assert.equal(classifyFourBar(10, 5, 7, 6).typeId, 'triple-rocker');
    assert.equal(classifyFourBar(20, 4, 5, 6).assemblable, false);

    // 2. Exact Freudenstein & vector loop closure across full 360 deg in BOTH open and crossed branches
    let maxLoopErr = 0;
    let maxFreudErr = 0;
    for (const assembly of ['open', 'crossed']) {
      for (let deg = 0; deg < 360; deg += 15) {
        const res = solveFourBar({ L1: 10, L2: 4, L3: 9, L4: 7, theta2Deg: deg, omega2: 4, alpha2: 1.5, assembly });
        assert.equal(res.valid, true);
        maxLoopErr = Math.max(maxLoopErr, res.loopResidual);
        maxFreudErr = Math.max(maxFreudErr, Math.abs(res.freudensteinResidual));
      }
    }
    assert.ok(maxLoopErr < 1e-13, `4-bar loop closure residual too large: ${maxLoopErr}`);
    assert.ok(maxFreudErr < 1e-13, `4-bar Freudenstein residual too large: ${maxFreudErr}`);

    // 3. Exact transmission angle extremes at theta2 = 0 and theta2 = 180 for Crank-Rocker
    const cr = classifyFourBar(10, 4, 9, 7);
    const muMinRef = Math.acos((9 * 9 + 7 * 7 - 6 * 6) / (2 * 9 * 7)) * RAD_TO_DEG;
    const muMaxRef = Math.acos((9 * 9 + 7 * 7 - 14 * 14) / (2 * 9 * 7)) * RAD_TO_DEG;
    assert.ok(Math.abs(cr.muMinDeg - muMinRef) < 1e-12);
    assert.ok(Math.abs(cr.muMaxDeg - muMaxRef) < 1e-12);
    assert.ok(Math.abs(solveFourBar({ L1: 10, L2: 4, L3: 9, L4: 7, theta2Deg: 0 }).muDeg - muMinRef) < 1e-12);
    assert.ok(Math.abs(solveFourBar({ L1: 10, L2: 4, L3: 9, L4: 7, theta2Deg: 180 }).muDeg - muMaxRef) < 1e-12);

    // 4. Exact parallelogram benchmark (open branch): theta3 == 0, theta4 == theta2, omega3 == 0, omega4 == omega2
    for (const deg of [55, 235]) {
      const para = solveFourBar({ L1: 10, L2: 5, L3: 10, L4: 5, theta2Deg: deg, omega2: 5, alpha2: 2, assembly: 'open' });
      assert.ok(Math.abs(para.theta3Deg) < 1e-12);
      const expectedTh4 = deg > 180 ? deg - 360 : deg;
      assert.ok(Math.abs(para.theta4Deg - expectedTh4) < 1e-12);
      assert.ok(Math.abs(para.omega3) < 1e-12);
      assert.ok(Math.abs(para.omega4 - 5) < 1e-12);
      assert.ok(Math.abs(para.alpha3) < 1e-12);
      assert.ok(Math.abs(para.alpha4 - 2) < 1e-12);
    }

    // 5. Independent 4th-order time differentiation of omega3, omega4, alpha3, alpha4 & coupler point P
    const th20 = 67, w2 = 4.5, a2 = 3.5;
    const cfg = { L1: 10, L2: 4, L3: 9, L4: 7, assembly: 'open', couplerDist: 5, couplerAngleDeg: 28 };
    const fb = solveFourBar({ ...cfg, theta2Deg: th20, omega2: w2, alpha2: a2 });
    const evalAtDt = (dt) => {
      const thDeg = th20 + (w2 * dt + 0.5 * a2 * dt * dt) * RAD_TO_DEG;
      return solveFourBar({ ...cfg, theta2Deg: thDeg, omega2: w2 + a2 * dt, alpha2: a2 });
    };
    assert.ok(Math.abs(fb.omega3 - diffCentral4((dt) => evalAtDt(dt).theta3Rad, 0, 1e-4)) < 1e-8);
    assert.ok(Math.abs(fb.omega4 - diffCentral4((dt) => evalAtDt(dt).theta4Rad, 0, 1e-4)) < 1e-8);
    assert.ok(Math.abs(fb.alpha3 - diffSecond((dt) => evalAtDt(dt).theta3Rad, 0, 1e-3)) < 1e-6);
    assert.ok(Math.abs(fb.alpha4 - diffSecond((dt) => evalAtDt(dt).theta4Rad, 0, 1e-3)) < 1e-6);
    assert.ok(Math.abs(fb.vP.x - diffCentral4((dt) => evalAtDt(dt).P.x, 0, 1e-4)) < 1e-8);
    assert.ok(Math.abs(fb.vP.y - diffCentral4((dt) => evalAtDt(dt).P.y, 0, 1e-4)) < 1e-8);
    assert.ok(Math.abs(fb.aP.x - diffSecond((dt) => evalAtDt(dt).P.x, 0, 1e-3)) < 1e-6);
    assert.ok(Math.abs(fb.aP.y - diffSecond((dt) => evalAtDt(dt).P.y, 0, 1e-3)) < 1e-6);
  });

  it('solves all presets, builds Hebrew steps, rejects invalid inputs, and generates 10 deterministic practice problems', () => {
    for (const p of NT_PRESETS) {
      const res = p.mode === 'curve' ? evaluateCurveNT(p) : analyzeNT(p);
      assert.ok(Number.isFinite(res.aMag));
      assert.ok(buildNTSteps(res).length >= 3);
      if (p.mode === 'curve') assert.equal(sampleCurveNT(p, 40).x.length, 40);
    }
    for (const p of POLAR_PRESETS) {
      const res = p.mode === 'trajectory' ? evaluatePolarTrajectory(p) : analyzePolar(p);
      assert.ok(Number.isFinite(res.aMag));
      assert.ok(buildPolarSteps(res).length >= 3);
      if (p.mode === 'trajectory') assert.equal(samplePolarTrajectory(p, 40).x.length, 40);
    }
    for (const p of PROJECTILE_PRESETS) {
      const res = solveProjectile(p, 50);
      assert.ok(res.range > 0 && res.flightTime > 0);
      assert.ok(buildProjectileSteps(res).length >= 3);
    }
    for (const p of SLIDER_CRANK_PRESETS) {
      const res = solveSliderCrank(p);
      assert.ok(res.loopResidual < 1e-13);
      assert.ok(buildSliderCrankSteps(res).length >= 3);
      assert.equal(sampleSliderCrankCycle(p, 37).xp.length, 37);
    }
    for (const p of FOUR_BAR_PRESETS) {
      const res = solveFourBar(p);
      assert.equal(res.valid, true);
      assert.ok(res.loopResidual < 1e-13);
      assert.ok(buildFourBarSteps(res).length >= 3);
      assert.ok(sampleFourBarCycle(p, 37).theta2Deg.length > 10);
    }

    // Invalid inputs throw RangeError
    assert.throws(() => analyzeNT({ v: 10, vDot: 0, rho: 0 }), RangeError);
    assert.throws(() => analyzePolar({ r: -1, thetaDot: 2 }), RangeError);
    assert.throws(() => solveSliderCrank({ r: 0.5, l: 0.4, e: 0 }), RangeError);
    assert.throws(() => solveFourBar({ L1: 20, L2: 3, L3: 4, L4: 5 }), RangeError);

    // 10 deterministic practice problems
    const setA1 = generateKinematicsProblems(2026);
    const setA2 = generateKinematicsProblems(2026);
    const setB = generateKinematicsProblems(999);
    assert.equal(setA1.length, 10);
    assert.deepEqual(
      setA1.map((q) => ({ id: q.id, answer: q.answer })),
      setA2.map((q) => ({ id: q.id, answer: q.answer }))
    );
    assert.notDeepEqual(
      setA1.map((q) => q.answer),
      setB.map((q) => q.answer)
    );
    for (const q of setA1) {
      assert.ok(q.prompt.length > 15);
      assert.ok(Array.isArray(q.steps) && q.steps.length >= 1);
      if (q.type === 'number') {
        assert.ok(Number.isFinite(q.answer), `Practice problem ${q.id} answer must be finite`);
      } else {
        assert.equal(q.type, 'choice');
        assert.ok(q.choices.some((c) => c.value === q.answer));
      }
    }
  });

  it('handles skeptical edge cases: straight-line n-t, rest basis, polar stop clamping, shallow/vertical/long quad drag, anti-parallelogram & narrow 4-bar', () => {
    // 1. n-t straight line (rho = Infinity) and rest particle (vx=vy=0, a != 0)
    const line = analyzeNT({ v: 12, vDot: 3, rho: Infinity, mass: 5 });
    assert.equal(line.kappa, 0);
    assert.equal(line.an, 0);
    assert.equal(line.Fn, 0);
    assert.equal(line.centerOfCurvature, null);
    assert.equal(line.aMag, 3);

    const rest = ntFromCartesian({ x: 1, y: 2, vx: 0, vy: 0, ax: 3, ay: 4, mass: 2 });
    assert.ok(Math.abs(rest.et.x - 0.6) < 1e-14);
    assert.ok(Math.abs(rest.et.y - 0.8) < 1e-14);
    assert.ok(Math.abs(rest.at - 5) < 1e-14);
    assert.equal(rest.an, 0);

    // Reversing circular motion (omega < 0): speed increases in CW direction => at > 0, center still origin
    const revCirc = evaluateCurveNT({ curveType: 'circle', R: 10, omega0: 0.4, alpha: -0.5, t: 2.0, mass: 2 });
    assert.ok(Math.abs(revCirc.at - 5) < 1e-13);
    assert.ok(Math.abs(revCirc.rho - 10) < 1e-13);
    assert.ok(Math.hypot(revCirc.centerOfCurvature.x, revCirc.centerOfCurvature.y) < 1e-13);

    // Sine road inflection point at x = 0 (y'' = 0 => rho = Infinity, an = 0)
    const infl = evaluateCurveNT({ curveType: 'sine', A: 3, k: 0.25, vx0: 6, t: 0, mass: 1 });
    assert.equal(infl.an, 0);
    assert.equal(infl.rho, Infinity);

    // 2. Polar inner-stop clamping enforces rDot = 0, rDDot = 0, aCoriolis = 0
    const clampArch = evaluatePolarTrajectory({ trajType: 'archimedean', r0: 0.4, rDot0: -0.5, omega0: 2.0, alpha: 0, t: 2.0, mass: 1 });
    assert.equal(clampArch.clampedAtStop, true);
    assert.equal(clampArch.r, 0.01);
    assert.equal(clampArch.rDot, 0);
    assert.equal(clampArch.aCoriolis, 0);

    const clampHarm = evaluatePolarTrajectory({ trajType: 'harmonic', r0: 0.6, A: 0.8, Omega: 3.0, omega: 1.8, t: Math.PI / 2, mass: 1 });
    assert.equal(clampHarm.clampedAtStop, true);
    assert.equal(clampHarm.r, 0.05);
    assert.equal(clampHarm.rDot, 0);
    assert.equal(clampHarm.rDDot, 0);
    assert.equal(clampHarm.aCoriolis, 0);

    // 3. Projectile quadratic drag shallow angles / short flight times (regression for RK45 overshoot & Brent t=0 collapse)
    for (const [v0, ang, k] of [[5, 0.2, 0.01], [2, 0.5, 0.01], [100, 0.02, 0.005]]) {
      const q = solveProjectileQuadraticDrag({ v0, angleDeg: ang, y0: 0, g: 9.81, dragCoeff: k, mass: 1 });
      const vac = solveProjectileVacuum({ v0, angleDeg: ang, y0: 0, g: 9.81 });
      assert.ok(q.flightTime > 0.98 * vac.flightTime && q.flightTime <= vac.flightTime, `Shallow quad drag collapsed: T=${q.flightTime}`);
      assert.ok(q.range > 0.98 * vac.range && q.range <= vac.range, `Shallow quad drag range invalid: R=${q.range}`);
      assert.ok(q.tApex > 0 && q.maxHeight > 0);
      assert.ok(Math.abs(q.evaluateAt(q.flightTime).y) < 1e-12);
    }

    // 4. Vertical 90° quadratic drag launch vs exact closed-form 1D ascent + descent
    {
      const v0 = 20, g = 9.81, k = 0.01, m = 1;
      const vt = Math.sqrt((m * g) / k);
      const tUpRef = (vt / g) * Math.atan(v0 / vt);
      const HRef = ((vt * vt) / (2 * g)) * Math.log(1 + (v0 / vt) ** 2);
      const tDownRef = (vt / g) * Math.acosh(Math.exp((g * HRef) / (vt * vt)));
      const q90 = solveProjectileQuadraticDrag({ v0, angleDeg: 90, y0: 0, g, dragCoeff: k, mass: m });
      assert.ok(Math.abs(q90.tApex - tUpRef) / tUpRef < 1e-8);
      assert.ok(Math.abs(q90.maxHeight - HRef) / HRef < 1e-8);
      assert.ok(Math.abs(q90.flightTime - (tUpRef + tDownRef)) / (tUpRef + tDownRef) < 1e-8);
    }

    // 5. Linear drag with headwind & tailwind + downward cliff launch + input validation
    {
      const lw = solveProjectileLinearDrag({ v0: 25, angleDeg: 40, y0: 0, g: 9.81, dragCoeff: 0.2, mass: 1, windX: -8 });
      const expectedX = -8 * lw.flightTime + ((lw.vx0 + 8) / 0.2) * (1 - Math.exp(-0.2 * lw.flightTime));
      assert.ok(Math.abs(lw.range - expectedX) < 1e-12);
      const steps = buildProjectileSteps(lw);
      assert.ok(steps[1].formula.includes('v_wind'));

      const cliffDownQ = solveProjectileQuadraticDrag({ v0: 15, angleDeg: -30, y0: 40, g: 9.81, dragCoeff: 0.01, mass: 1 });
      const cliffDownV = solveProjectileVacuum({ v0: 15, angleDeg: -30, y0: 40, g: 9.81 });
      assert.ok(cliffDownQ.flightTime > cliffDownV.flightTime);
      assert.equal(cliffDownQ.tApex, 0);
      assert.equal(cliffDownQ.maxHeight, 40);

      assert.throws(() => solveProjectileLinearDrag({ v0: -5, angleDeg: 45, dragCoeff: 0.2 }), RangeError);
      assert.throws(() => solveProjectileLinearDrag({ v0: 10, angleDeg: 45, y0: -1, dragCoeff: 0.2 }), RangeError);
      assert.throws(() => solveProjectileQuadraticDrag({ v0: 10, angleDeg: 45, g: 0, dragCoeff: 0.01 }), RangeError);
      assert.throws(() => solveProjectile({ v0: 20, angleDeg: 45, dragModel: 'quadratic', dragCoeff: -0.1 }), RangeError);
    }

    // 6. Negative-offset & CW slider-crank dead centers and virtual work
    {
      const scNeg = solveSliderCrank({ r: 0.2, l: 0.6, e: -0.07, thetaDeg: 40, omega: -8, alpha: 3, massPiston: 1.5, externalForce: 80 });
      const tdcNeg = solveSliderCrank({ r: 0.2, l: 0.6, e: -0.07, thetaDeg: scNeg.thetaTDCDeg, omega: -8, alpha: 0 });
      const bdcNeg = solveSliderCrank({ r: 0.2, l: 0.6, e: -0.07, thetaDeg: scNeg.thetaBDCDeg, omega: -8, alpha: 0 });
      assert.ok(Math.abs(tdcNeg.vp) < 1e-12);
      assert.ok(Math.abs(bdcNeg.vp) < 1e-12);
      assert.ok(Math.abs(scNeg.crankTorque * -8 + 80 * scNeg.vp - 1.5 * scNeg.vp * scNeg.ap) < 1e-11);
    }

    // 7. 4-bar anti-parallelogram (crossed) exact rational continuity across 360° & change points (zero cancellation)
    for (const [a, b] of [[10, 5], [5, 10]]) {
      for (const deg of [0, 0.0001, 60, 179.9999, 180, 240, 300]) {
        const th2 = deg * DEG_TO_RAD;
        const w2 = 5, a2 = 2;
        const r = solveFourBar({ L1: a, L2: b, L3: a, L4: b, theta2Deg: deg, omega2: w2, alpha2: a2, assembly: 'crossed' });
        const d2 = a * a + b * b - 2 * a * b * Math.cos(th2);
        const diffSq = a * a - b * b;
        const w4Ref = -(diffSq / d2) * w2;
        const a4Ref = -(diffSq / d2) * a2 + ((2 * a * b * diffSq * Math.sin(th2)) / (d2 * d2)) * w2 * w2;
        const w3Ref = w2 + w4Ref;
        const a3Ref = a2 + a4Ref;
        assert.equal(r.valid, true);
        assert.equal(r.nearSingular, false);
        assert.ok(r.loopResidual < 1e-13);
        assert.ok(Math.abs(r.freudensteinResidual) < 1e-13);
        assert.ok(Math.abs(r.omega4 - w4Ref) < 1e-12, `L1=${a},L2=${b},th=${deg}: w4=${r.omega4} vs ${w4Ref}`);
        assert.ok(Math.abs(r.omega3 - w3Ref) < 1e-12);
        assert.ok(Math.abs(r.alpha4 - a4Ref) < 1e-11, `L1=${a},L2=${b},th=${deg}: a4=${r.alpha4} vs ${a4Ref}`);
        assert.ok(Math.abs(r.alpha3 - a3Ref) < 1e-11);
      }
      // Cycle sweep for open parallelogram must have zero NaN gaps in omega4
      const paraCyc = sampleFourBarCycle({ L1: a, L2: b, L3: a, L4: b, omega2: 5, assembly: 'open' }, 73);
      assert.ok(paraCyc.omega4.every((w) => Number.isFinite(w) && Math.abs(w - 5) < 1e-12));
    }

    // 8. Rhombus 4-bar & ultra-narrow non-Grashof sampleFourBarCycle & out-of-range check
    {
      const rh0 = solveFourBar({ L1: 5, L2: 5, L3: 5, L4: 5, theta2Deg: 0, omega2: 4 });
      assert.equal(rh0.valid, false);
      assert.equal(rh0.reason, 'singular-coincident');

      const rhCross = solveFourBar({ L1: 5, L2: 5, L3: 5, L4: 5, theta2Deg: 240, omega2: 4, assembly: 'crossed' });
      assert.equal(rhCross.valid, true);
      assert.ok(Math.abs(rhCross.omega4) < 1e-13);
      assert.ok(Math.abs(rhCross.omega3 - 4) < 1e-13);

      const narrowCyc = sampleFourBarCycle({ L1: 10, L2: 5, L3: 3, L4: 2.00001, omega2: 1, assembly: 'open' }, 40);
      assert.equal(narrowCyc.theta2Deg.length, 40);

      const outRange = solveFourBar({ L1: 10, L2: 5, L3: 7, L4: 6, theta2Deg: 170, omega2: 3 });
      assert.equal(outRange.valid, false);
      assert.equal(outRange.reason, 'angle-out-of-range');
    }
  });
});
