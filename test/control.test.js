import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual } from '../src/core/math.js';
import { complex, cAdd, cSub, cMul, cDiv, cAbs, C_ONE } from '../src/core/complex.js';
import { polyEvalComplex, polyAdd, polyScale } from '../src/core/poly.js';
import { magToDb } from '../src/core/units.js';
import {
  TF_PRESETS,
  ROOT_LOCUS_PRESETS,
  ROUTH_PRESETS,
  PID_PLANT_PRESETS,
  createTF,
  tfSeries,
  tfParallel,
  tfFeedback,
  tfEval,
  tfEvalFreq,
  analyzeTF,
  secondOrderStepSpecs,
  simulateStepResponse,
  simulateImpulseResponse,
  exactBodePhaseDeg,
  computeBode,
  computeMargins,
  computeNyquist,
  routhHurwitz,
  routhGainRange,
  computeRootLocus,
  rootLocusAtGain,
  buildPidController,
  solvePidClosedLoop,
  zieglerNicholsTune,
  buildTransferStepSteps,
  buildBodeNyquistSteps,
  buildRootLocusSteps,
  buildRouthSteps,
  buildPidSteps,
} from '../src/core/control.js';
import { generateControlProblems } from '../src/modules/control/practice.js';

describe('src/core/control — independent analytic verification', () => {
  it('satisfies transfer-function algebra, Type-N static error constants, and pole stability rules', () => {
    const G = createTF([2, 6], [1, 3, 2]);
    const H = createTF([1], [1, 4]);
    const sTest = complex(-1.3, 2.7);

    // Independent complex arithmetic verification at sTest
    const gVal = tfEval(G, sTest);
    const hVal = tfEval(H, sTest);
    assert.ok(cAbs(cSub(tfEval(tfSeries(G, H), sTest), cMul(gVal, hVal))) < 1e-13);
    assert.ok(cAbs(cSub(tfEval(tfParallel(G, H), sTest), cAdd(gVal, hVal))) < 1e-13);
    const fbRef = cDiv(gVal, cAdd(C_ONE, cMul(gVal, hVal)));
    assert.ok(cAbs(cSub(tfEval(tfFeedback(G, H, -1), sTest), fbRef)) < 1e-13);

    // Type 0: L(s) = 12 / [(s+2)(s+3)] => Kp = 2, ess_step = 1/3, Kv = 0
    const t0 = analyzeTF(createTF([12], [1, 5, 6]));
    assert.equal(t0.systemType, 0);
    assert.ok(approxEqual(t0.errorConstants.Kp, 2, 1e-12, 1e-12));
    assert.ok(approxEqual(t0.errorConstants.essStep, 1 / 3, 1e-12, 1e-12));
    assert.equal(t0.errorConstants.Kv, 0);
    assert.equal(t0.errorConstants.essRamp, Infinity);

    // Type 1: L(s) = 10 / [s(s+1)(s+5)] => Kp = ∞, ess_step = 0, Kv = 2, ess_ramp = 0.5
    const t1 = analyzeTF(createTF([10], [1, 6, 5, 0]));
    assert.equal(t1.systemType, 1);
    assert.equal(t1.errorConstants.Kp, Infinity);
    assert.equal(t1.errorConstants.essStep, 0);
    assert.ok(approxEqual(t1.errorConstants.Kv, 2, 1e-12, 1e-12));
    assert.ok(approxEqual(t1.errorConstants.essRamp, 0.5, 1e-12, 1e-12));

    // Type 2: L(s) = 6 / [s^2(s+3)] => Ka = 2, ess_parabola = 0.5
    const t2 = analyzeTF(createTF([6], [1, 3, 0, 0]));
    assert.equal(t2.systemType, 2);
    assert.equal(t2.errorConstants.essStep, 0);
    assert.equal(t2.errorConstants.essRamp, 0);
    assert.ok(approxEqual(t2.errorConstants.Ka, 2, 1e-12, 1e-12));
    assert.ok(approxEqual(t2.errorConstants.essParabola, 0.5, 1e-12, 1e-12));

    // Stability: simple jω poles -> marginal; repeated jω poles (1/s^2, 1/(s^2+1)^2) -> unstable
    assert.equal(analyzeTF(createTF([1], [1, 0, 4])).stability.status, 'marginal');
    assert.equal(analyzeTF(createTF([1], [1, 0, 0])).stability.status, 'unstable');
    assert.equal(analyzeTF(createTF([1], [1, 0, 2, 0, 1])).stability.status, 'unstable');
    assert.equal(analyzeTF(createTF([1], [1, -1])).stability.status, 'unstable');
    assert.equal(analyzeTF(createTF([1], [1, 2, 5])).stability.status, 'stable');
  });

  it('matches analytic 1st- and 2nd-order step & impulse responses (Mp, tp, tr, ts) via general RK45 solver', () => {
    // 1. Underdamped 2nd-order: wn = 4, zeta = 0.25, K = 1.5
    const wn = 4.0;
    const zeta = 0.25;
    const K = 1.5;
    const sq = Math.sqrt(1 - zeta * zeta);
    const wd = wn * sq;
    const beta = Math.atan2(sq, zeta);
    const mpRef = Math.exp((-Math.PI * zeta) / sq) * 100;
    const tpRef = Math.PI / wd;

    const tf2 = createTF([K * wn * wn], [1, 2 * zeta * wn, wn * wn]);
    const sim = simulateStepResponse(tf2, { tEnd: 6, numPoints: 300 });

    // Full trajectory max error vs independent closed-form
    let maxTrajErr = 0;
    for (let i = 0; i < sim.t.length; i++) {
      const t = sim.t[i];
      const yExact = K * (1 - (Math.exp(-zeta * wn * t) / sq) * Math.sin(wd * t + beta));
      maxTrajErr = Math.max(maxTrajErr, Math.abs(sim.y[i] - yExact));
    }
    assert.ok(maxTrajErr < 1e-7, `Expected trajectory error < 1e-7, got ${maxTrajErr}`);
    assert.ok(Math.abs(sim.overshootPercent - mpRef) / mpRef < 1e-7, `Mp rel err too large: ${sim.overshootPercent} vs ${mpRef}`);
    assert.ok(Math.abs(sim.peakTime - tpRef) / tpRef < 1e-7, `tp rel err too large: ${sim.peakTime} vs ${tpRef}`);
    assert.ok(approxEqual(sim.yss, K, 1e-12, 1e-12));

    // Also verify secondOrderStepSpecs helper agrees exactly
    const specs = secondOrderStepSpecs(wn, zeta, K);
    assert.ok(approxEqual(specs.overshootPercent, mpRef, 1e-12, 1e-12));
    assert.ok(approxEqual(specs.peakTime, tpRef, 1e-12, 1e-12));

    // 2. Critically damped 2nd-order (wn = 3, zeta = 1)
    const simCrit = simulateStepResponse(createTF([9], [1, 6, 9]), { tEnd: 4, numPoints: 200 });
    assert.equal(simCrit.overshootPercent, 0);
    for (let i = 0; i < simCrit.t.length; i++) {
      const t = simCrit.t[i];
      const yExact = 1 - Math.exp(-3 * t) * (1 + 3 * t);
      assert.ok(Math.abs(simCrit.y[i] - yExact) < 1e-7);
    }

    // 3. Overdamped 2nd-order: poles at -1 and -4 => (s+1)(s+4) = s^2 + 5s + 4
    const simOver = simulateStepResponse(createTF([4], [1, 5, 4]), { tEnd: 6, numPoints: 200 });
    assert.equal(simOver.overshootPercent, 0);
    for (let i = 0; i < simOver.t.length; i++) {
      const t = simOver.t[i];
      const yExact = 1 - (4 / 3) * Math.exp(-t) + (1 / 3) * Math.exp(-4 * t);
      assert.ok(Math.abs(simOver.y[i] - yExact) < 1e-7);
    }

    // 4. 1st-order lag: K = 2.5, tau = 0.5 => step = 2.5(1 - e^-2t), impulse = 5*e^-2t
    const tf1 = createTF([2.5], [0.5, 1]);
    const sim1 = simulateStepResponse(tf1, { tEnd: 4, numPoints: 400 });
    assert.ok(Math.abs(sim1.riseTime10_90 - 0.5 * Math.log(9)) < 1e-3);
    assert.ok(Math.abs(sim1.settlingTime2 - 0.5 * Math.log(50)) < 1e-3);
    const imp1 = simulateImpulseResponse(tf1, { tEnd: 3, numPoints: 200 });
    for (let i = 0; i < imp1.t.length; i++) {
      assert.ok(Math.abs(imp1.y[i] - 5 * Math.exp(-2 * imp1.t[i])) < 1e-7);
    }

    // 5. Non-minimum-phase zero: G(s) = (2 - s)/[(s+1)(s+2)] exhibits initial undershoot (y < 0) then yss = 1
    const simNmp = simulateStepResponse(createTF([-1, 2], [1, 3, 2]), { tEnd: 6, numPoints: 240 });
    assert.ok(Math.min(...simNmp.y) < -0.05, 'Non-minimum-phase system must exhibit initial undershoot');
    assert.ok(approxEqual(simNmp.yss, 1, 1e-12, 1e-12));

    // 6. Improper TF must throw
    assert.throws(() => simulateStepResponse(createTF([1, 0, 1], [1, 1])), RangeError);
  });

  it('matches exact Bode magnitude/phase, 1st-order corner, 2nd-order resonance/BW, and Gain/Phase margins', () => {
    // 1. 1st-order lag 1/(1 + tau*s) at corner omega = 1/tau: exactly -10*log10(2) dB and -45°
    const tau = 0.5;
    const wc = 1 / tau;
    const tfLag = createTF([1], [tau, 1]);
    const gCorner = tfEvalFreq(tfLag, wc);
    const dbCorner = magToDb(cAbs(gCorner));
    const phCorner = exactBodePhaseDeg(tfLag, wc);
    const exactDb = -10 * Math.log10(2); // -3.010299956639812 dB
    assert.ok(Math.abs(dbCorner - exactDb) < 1e-13, `Corner dB error: ${dbCorner} vs ${exactDb}`);
    assert.ok(Math.abs(phCorner - -45) < 1e-13, `Corner phase error: ${phCorner} vs -45`);

    // 2. 2nd-order resonance & -3 dB bandwidth exact analytic check (wn = 5, zeta = 0.2)
    const wn = 5;
    const zeta = 0.2;
    const tfRes = createTF([wn * wn], [1, 2 * zeta * wn, wn * wn]);
    const wrRef = wn * Math.sqrt(1 - 2 * zeta * zeta);
    const mrRef = 1 / (2 * zeta * Math.sqrt(1 - zeta * zeta));
    const bwRef = wn * Math.sqrt(1 - 2 * zeta * zeta + Math.sqrt(4 * zeta ** 4 - 4 * zeta * zeta + 2));
    const magAtWr = cAbs(tfEvalFreq(tfRes, wrRef));
    assert.ok(Math.abs(magAtWr - mrRef) / mrRef < 1e-13);
    const marginsRes = computeMargins(tfRes);
    assert.ok(Math.abs(marginsRes.bandwidth - bwRef) / bwRef < 1e-12);

    // 3. 3rd-order Type-1 loop L(s) = 10 / [s(s+1)(s+5)]: exact wpc = sqrt(5), GM = 3 (9.542425 dB)
    const L = createTF([10], [1, 6, 5, 0]);
    const m = computeMargins(L);
    assert.ok(Math.abs(m.wpc - Math.sqrt(5)) < 1e-13);
    assert.ok(Math.abs(m.gm - 3) < 1e-12);
    assert.ok(Math.abs(m.gmDb - 20 * Math.log10(3)) < 1e-12);
    // Verify gain crossover |L(j*wgc)| = 1 and exact phase
    assert.ok(Math.abs(cAbs(tfEvalFreq(L, m.wgc)) - 1) < 1e-12);
    const phGcRef = -90 - (Math.atan(m.wgc) + Math.atan(m.wgc / 5)) * (180 / Math.PI);
    assert.ok(Math.abs(m.pmDeg - (180 + phGcRef)) < 1e-12);

    // 4. All-pass (1 - s)/(1 + s): constant 0 dB, continuous phase -2*atan(w)
    const ap = createTF([-1, 1], [1, 1]);
    const bodeAp = computeBode(ap, { wMin: 0.01, wMax: 100, numPoints: 80 });
    for (let i = 0; i < bodeAp.omega.length; i++) {
      assert.ok(Math.abs(bodeAp.magDb[i]) < 1e-12);
      const exactPh = -2 * Math.atan(bodeAp.omega[i]) * (180 / Math.PI);
      assert.ok(Math.abs(bodeAp.phaseDeg[i] - exactPh) < 1e-11);
    }
  });

  it('verifies Nyquist stability criterion (Z = N + P) across stable, unstable, and stabilized open-loop unstable plants', () => {
    // Stable: 10 / [s(s+1)(s+5)] => P=0, N=0, Z=0
    const n1 = computeNyquist(createTF([10], [1, 6, 5, 0]));
    assert.equal(n1.P, 0);
    assert.equal(n1.N, 0);
    assert.equal(n1.Z, 0);
    assert.equal(n1.closedLoopStatus, 'stable');

    // Unstable gain (> 30): 40 / [s(s+1)(s+5)] => P=0, N=2, Z=2
    const n2 = computeNyquist(createTF([40], [1, 6, 5, 0]));
    assert.equal(n2.P, 0);
    assert.equal(n2.N, 2);
    assert.equal(n2.Z, 2);
    assert.equal(n2.closedLoopStatus, 'unstable');

    // Open-loop unstable stabilized by feedback: L(s) = 2/(s - 1) => T(s) = 2/(s + 1) => P=1, N=-1 (1 CCW), Z=0
    const n3 = computeNyquist(createTF([2], [1, -1]));
    assert.equal(n3.P, 1);
    assert.equal(n3.N, -1);
    assert.equal(n3.Z, 0);
    assert.equal(n3.closedLoopStatus, 'stable');
    // For L(jω) = 2/(jω - 1), |1 + L(jω)| = |(jω + 1)/(jω - 1)| = 1 for ALL ω!
    assert.ok(Math.abs(n3.modulusMargin - 1) < 1e-12);
  });

  it('verifies Routh-Hurwitz stability table (normal, Case 1 ε, Case 2 auxiliary) and exact parametric gain ranges', () => {
    // Reference benchmark: s^3 + 2s^2 + 3s + K = 0 => stable for 0 < K < 6, marginal at K = 6 (ω = √3)
    const gr3 = routhGainRange([1], [1, 2, 3, 0]);
    assert.ok(Math.abs(gr3.firstCriticalK - 6) < 1e-13);
    assert.ok(Math.abs(gr3.oscillationOmega - Math.sqrt(3)) < 1e-13);
    assert.equal(gr3.positiveStableIntervals.length, 1);
    assert.ok(approxEqual(gr3.positiveStableIntervals[0].low, 0, 1e-12, 1e-12));
    assert.ok(approxEqual(gr3.positiveStableIntervals[0].high, 6, 1e-12, 1e-12));

    // Stable point K = 4
    const rStable = routhHurwitz([1, 2, 3, 4]);
    assert.equal(rStable.status, 'stable');
    assert.equal(rStable.signChanges, 0);
    assert.equal(rStable.counts.rhp, 0);

    // Marginal point K = 6 (Special Case 2: all-zero row, A(s) = 2s^2 + 6 => ±j√3)
    const rMarg = routhHurwitz([1, 2, 3, 6]);
    assert.equal(rMarg.status, 'marginal');
    assert.equal(rMarg.counts.jw, 2);
    assert.equal(rMarg.counts.lhp, 1);
    assert.equal(rMarg.counts.rhp, 0);
    assert.ok(rMarg.specialCases.some((sc) => sc.type === 'all-zero-row'));

    // Unstable point K = 8
    const rUnst = routhHurwitz([1, 2, 3, 8]);
    assert.equal(rUnst.status, 'unstable');
    assert.equal(rUnst.signChanges, 2);
    assert.equal(rUnst.counts.rhp, 2);

    // Special Case 1: zero in first column only — s^4 + s^3 + 2s^2 + 2s + 3 = 0 (2 RHP roots)
    const rCase1 = routhHurwitz([1, 1, 2, 2, 3]);
    assert.equal(rCase1.status, 'unstable');
    assert.equal(rCase1.signChanges, 2);
    assert.equal(rCase1.counts.rhp, 2);
    assert.ok(rCase1.specialCases.some((sc) => sc.type === 'first-col-zero'));

    // Quartic parametric: s^4 + 4s^3 + 6s^2 + 4s + K = 0 => at s=j: 1 - 6 + K = 0 => 0 < K < 5, ω = 1 rad/s
    const gr4 = routhGainRange([1], [1, 4, 6, 4, 0]);
    assert.ok(Math.abs(gr4.firstCriticalK - 5) < 1e-12);
    assert.ok(Math.abs(gr4.oscillationOmega - 1) < 1e-12);
  });

  it('verifies Evans Root Locus rules (asymptotes, breakaway, departure angles, jω-crossings & branch residuals)', () => {
    // 1. Classic cubic G(s) = 1 / [s(s+1)(s+3)] = 1 / (s^3 + 4s^2 + 3s)
    const tf = createTF([1], [1, 4, 3, 0]);
    const rl = computeRootLocus(tf, { kMax: 30 });

    assert.equal(rl.n, 3);
    assert.equal(rl.m, 0);
    assert.equal(rl.asymptotes.count, 3);
    assert.ok(Math.abs(rl.asymptotes.centroid - -4 / 3) < 1e-13);
    assert.deepEqual(rl.asymptotes.anglesDeg, [60, 180, 300]);

    // Analytic breakaway: d/ds(s^3 + 4s^2 + 3s) = 3s^2 + 8s + 3 = 0 => s = (-4 + sqrt(7))/3
    const sbRef = (-4 + Math.sqrt(7)) / 3;
    const kbRef = -(sbRef ** 3 + 4 * sbRef ** 2 + 3 * sbRef);
    assert.equal(rl.breakawayPoints.length, 1);
    assert.ok(Math.abs(rl.breakawayPoints[0].s - sbRef) < 1e-12);
    assert.ok(Math.abs(rl.breakawayPoints[0].K - kbRef) < 1e-12);

    // Analytic jω crossing: K_crit = 12 at ω = √3
    assert.equal(rl.jwCrossings.length, 1);
    assert.ok(Math.abs(rl.jwCrossings[0].K - 12) < 1e-12);
    assert.ok(Math.abs(rl.jwCrossings[0].omega - Math.sqrt(3)) < 1e-12);

    // Every traced branch point satisfies D(s) + K*N(s) = 0
    for (let gi = 0; gi < rl.gains.length; gi += 15) {
      const K = rl.gains[gi];
      const charPoly = polyAdd(tf.den, polyScale(tf.num, K));
      for (let b = 0; b < rl.n; b++) {
        const s = complex(rl.branches[b].re[gi], rl.branches[b].im[gi]);
        const res = cAbs(polyEvalComplex(charPoly, s));
        assert.ok(res < 1e-9, `Root locus residual too large at K=${K}: ${res}`);
      }
    }

    // 2. Complex-pole departure angle: G(s) = (s+3) / [s(s^2 + 2s + 5)], pole at -1 + 2j
    // Analytic: 180° + atan2(2, 2) - atan2(2, -1) - atan2(4, 0) = atan(2) - 45° ≈ 18.4349488°
    const rlC = computeRootLocus(createTF([1, 3], [1, 2, 5, 0]));
    const depRef = Math.atan(2) * (180 / Math.PI) - 45;
    assert.equal(rlC.departureAngles.length, 1);
    assert.ok(Math.abs(rlC.departureAngles[0].angleDeg - depRef) < 1e-10);
  });

  it('verifies PID closed-loop performance, disturbance rejection, and Ziegler-Nichols tuning', () => {
    // 1. Classic ZN benchmark: G(s) = 1 / (s+1)^3 => Ku = 8, wu = sqrt(3), Tu = 2*pi/sqrt(3)
    const plantCubic = createTF([1], [1, 3, 3, 1]);
    const zn = zieglerNicholsTune(plantCubic);
    assert.equal(zn.method, 'ziegler-nichols');
    assert.ok(Math.abs(zn.Ku - 8) < 1e-12);
    assert.ok(Math.abs(zn.wu - Math.sqrt(3)) < 1e-12);
    const tuRef = (2 * Math.PI) / Math.sqrt(3);
    assert.ok(Math.abs(zn.Tu - tuRef) < 1e-12);
    assert.ok(Math.abs(zn.PID.Kp - 4.8) < 1e-12);
    assert.ok(Math.abs(zn.PID.Ki - 9.6 / tuRef) < 1e-12);
    assert.ok(Math.abs(zn.PID.Kd - 0.6 * tuRef) < 1e-12);

    // 2. Integral action eliminates steady-state error on Type-0 plant (and rejects step load disturbance)
    const plantMsd = createTF([1], [1, 1.2, 4]);
    const pOnly = solvePidClosedLoop({ plant: plantMsd, Kp: 8, Ki: 0, Kd: 0, tEnd: 10 });
    const piRes = solvePidClosedLoop({ plant: plantMsd, Kp: 8, Ki: 6, Kd: 0, tEnd: 12 });
    const pidRes = solvePidClosedLoop({ plant: plantMsd, Kp: 8, Ki: 6, Kd: 3, tEnd: 12 });

    // P-only has exact steady-state error 1 / (1 + Kp * G(0)) = 1 / (1 + 8/4) = 1/3
    assert.ok(approxEqual(pOnly.step.steadyStateError, 1 / 3, 1e-12, 1e-12));
    // PI and PID drive steady-state error to 0
    assert.ok(Math.abs(piRes.step.steadyStateError) < 1e-12);
    assert.ok(Math.abs(pidRes.step.steadyStateError) < 1e-12);
    // Derivative action Kd reduces overshoot relative to PI
    assert.ok(pidRes.step.overshootPercent < piRes.step.overshootPercent, 'Derivative action should reduce overshoot');
    assert.ok(pidRes.u !== null && pidRes.uMax > 0, 'Filtered PID must produce finite control effort u(t)');

    // 3. Step disturbance rejection at steady state with integral action
    const distRes = solvePidClosedLoop({
      plant: plantMsd,
      Kp: 10,
      Ki: 10,
      Kd: 3,
      tEnd: 16,
      disturbanceStep: -1.0,
      disturbanceTime: 6,
    });
    const yFinal = distRes.y[distRes.y.length - 1];
    assert.ok(Math.abs(yFinal - 1.0) < 0.02, `Expected PID to reject step disturbance back to 1.0, got ${yFinal}`);

    // 4. Ideal PID builder check
    const cIdeal = buildPidController({ Kp: 4, Ki: 2, Kd: 1, ideal: true });
    assert.deepEqual(cIdeal.num, [1, 4, 2]);
    assert.deepEqual(cIdeal.den, [1, 0]);
  });

  it('solves all presets cleanly, builds Hebrew steps, and generates 10 deterministic practice problems', () => {
    for (const pr of TF_PRESETS) {
      const tf = createTF(pr.num, pr.den);
      const a = analyzeTF(tf);
      const st = simulateStepResponse(tf);
      const bd = computeBode(tf);
      const nq = computeNyquist(tf);
      assert.ok(buildTransferStepSteps(a, st, false).length >= 3);
      assert.ok(buildBodeNyquistSteps(tf, bd, nq).length >= 4);
    }

    for (const pr of ROOT_LOCUS_PRESETS) {
      const rl = computeRootLocus(createTF(pr.num, pr.den), { kMax: pr.kMax });
      assert.ok(rl.branches.length === rl.n);
      assert.ok(buildRootLocusSteps(rl, pr.defaultK).length >= 4);
      const atK = rootLocusAtGain(rl.tf, pr.defaultK);
      assert.equal(atK.poles.length, rl.n);
    }

    for (const pr of ROUTH_PRESETS) {
      const hasParam = pr.num.some((c) => Math.abs(c) > 1e-12);
      const poly = hasParam ? polyAdd(pr.den, polyScale(pr.num, pr.K)) : pr.den;
      const rt = routhHurwitz(poly);
      const gr = hasParam ? routhGainRange(pr.num, pr.den) : null;
      assert.ok(buildRouthSteps(rt, gr).length >= 3);
    }

    for (const pr of PID_PLANT_PRESETS) {
      const plant = createTF(pr.num, pr.den);
      const res = solvePidClosedLoop({ plant, ...pr.defaultPid, tEnd: pr.tEnd });
      assert.ok(buildPidSteps(res).length >= 3);
      const zn = zieglerNicholsTune(plant);
      assert.ok(Number.isFinite(zn.PID.Kp) && zn.PID.Kp > 0);
    }

    // Practice problem bank: 10 deterministic problems, varied across seeds
    const pA1 = generateControlProblems(101);
    const pA2 = generateControlProblems(101);
    const pB = generateControlProblems(202);
    assert.equal(pA1.length, 10);
    assert.deepEqual(pA1, pA2);
    assert.notDeepEqual(pA1.map((p) => p.answer), pB.map((p) => p.answer));

    for (const p of pA1) {
      assert.ok(p.prompt.length > 15);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 1);
      if (p.type === 'number') {
        assert.ok(Number.isFinite(p.answer), `Problem ${p.id} answer must be finite`);
      } else {
        assert.equal(p.type, 'choice');
        assert.ok(p.choices.some((c) => c.value === p.answer));
      }
    }
  });

  it('handles skeptical edge cases: repeated poles in Bode/Root Locus, tiny-coeff Routh Case-1 Laurent ε, PID disturbance u(t), improper routhGainRange, overdamped settling continuity, high-gain step, 5th-order PM & sharp Nyquist resonance', () => {
    // C1: Repeated real pole 1/(s+1)^3 & 1/(s+1)^4 must preserve exact order in Bode phase & asymptotic slope
    const tfCubic = createTF([1], [1, 3, 3, 1]);
    assert.ok(Math.abs(exactBodePhaseDeg(tfCubic, 1) - -135) < 1e-12);
    assert.ok(Math.abs(exactBodePhaseDeg(tfCubic, 10) - -3 * Math.atan(10) * (180 / Math.PI)) < 1e-11);
    const bodeCubic = computeBode(tfCubic, { wMin: 0.1, wMax: 100, numPoints: 80 });
    assert.ok(Math.abs(bodeCubic.asympDb[bodeCubic.asympDb.length - 1] - -120) < 1e-12); // -60 dB/dec over 2 decades

    const tfQuad = createTF([1], [1, 4, 6, 4, 1]);
    assert.ok(Math.abs(exactBodePhaseDeg(tfQuad, 1) - -180) < 1e-12);

    // C2: Root locus for 1/(s+1)^3 has real segment (-∞, -1] and zero bogus complex departure angles
    const rl3 = computeRootLocus(tfCubic);
    assert.equal(rl3.realSegments.length, 1);
    assert.equal(rl3.realSegments[0].from, -Infinity);
    assert.ok(approxEqual(rl3.realSegments[0].to, -1, 1e-12));
    assert.equal(rl3.departureAngles.length, 0);

    // Root locus with zero numerator produces no fake asymptotes/segments; degree-drop preserves branch array length
    const rlZero = computeRootLocus(createTF([0], [1, 2, 1]));
    assert.equal(rlZero.asymptotes, null);
    assert.equal(rlZero.realSegments.length, 0);
    const rlDrop = computeRootLocus(createTF([-1, 1], [1, 2]), { kMax: 5 });
    assert.equal(rlDrop.branches[0].re.length, rlDrop.gains.length);

    // C3: Routh Case-1 exact asymptotic Laurent ε -> 0+ arithmetic with tiny coefficients (1e-7, 1e-8)
    const rTiny1 = routhHurwitz([1, 2, 1, 2, 1e-7]);
    assert.equal(rTiny1.signChanges, 2);
    assert.equal(rTiny1.counts.rhp, 2);
    assert.ok(rTiny1.specialCases.some((sc) => sc.type === 'first-col-zero'));
    assert.ok(rTiny1.rows[3].values[0] < -1e-12, 'Row s^1 proxy must preserve negative sign of -2e-7/ε');

    const rTiny2 = routhHurwitz([1, 1, 2, 2, 3, 3, 1e-8]);
    assert.equal(rTiny2.signChanges, rTiny2.counts.rhp);
    assert.equal(rTiny2.signChanges, 2);

    // C4: PID disturbance feedback shifts control effort u(t) via T_ud(s) = -T_yr(s)
    // Plant G(0) = 1/4, r = 1, d = -1 => pre-dist u_ss = 4, post-dist u_ss = 5 so u + d = 4 => y = 1
    const pidDist = solvePidClosedLoop({
      plant: createTF([1], [1, 1.2, 4]),
      Kp: 10,
      Ki: 10,
      Kd: 3,
      tEnd: 18,
      disturbanceStep: -1.0,
      disturbanceTime: 6,
    });
    const uFinal = pidDist.u[pidDist.u.length - 1];
    const uRefFinal = pidDist.uReferenceOnly[pidDist.uReferenceOnly.length - 1];
    assert.ok(Math.abs(uRefFinal - 4.0) < 1e-3, `Expected reference-only u_ss ≈ 4, got ${uRefFinal}`);
    assert.ok(Math.abs(uFinal - 5.0) < 1e-3, `Expected disturbed u_ss ≈ 5, got ${uFinal}`);

    // C5: routhGainRange includes K = 0 crossing when deg N > deg D (s^2 + 2s + 1 + K*s^3 = 0 => stable iff 0 < K < 2)
    const grImp = routhGainRange([1, 0, 0, 0], [1, 2, 1]);
    assert.equal(grImp.allStableIntervals.length, 1);
    assert.ok(approxEqual(grImp.allStableIntervals[0].low, 0, 1e-12, 1e-12));
    assert.ok(approxEqual(grImp.allStableIntervals[0].high, 2, 1e-12, 1e-12));

    // C6: secondOrderStepSpecs exact 2% settling time is continuous across zeta = 1 -> 1.001
    const spCrit = secondOrderStepSpecs(2, 1.0, 1);
    const spOver = secondOrderStepSpecs(2, 1.001, 1);
    assert.ok(Math.abs(1 - spCrit.evaluate(spCrit.settlingTime2ExactEnv) - 0.02) < 1e-11);
    assert.ok(Math.abs(1 - spOver.evaluate(spOver.settlingTime2ExactEnv) - 0.02) < 1e-11);
    assert.ok(
      spOver.settlingTime2ExactEnv > spCrit.settlingTime2ExactEnv &&
      spOver.settlingTime2ExactEnv - spCrit.settlingTime2ExactEnv < 0.02,
      'Overdamped settling time must be continuous across ζ = 1'
    );

    // C7: Tiny negative a1 = -1e-13 must not throw in analyzeTF, and high-DC-gain stable plant must not spuriously diverge
    const aNeg = analyzeTF(createTF([4], [1, -1e-13, 4]));
    assert.equal(aNeg.canonicalSecondOrder, null);
    const simBig = simulateStepResponse(createTF([1e9], [1, 1]), { tEnd: 8 });
    assert.equal(simBig.diverged, false);
    assert.ok(Math.abs(simBig.y[simBig.y.length - 1] - 1e9 * (1 - Math.exp(-8))) / 1e9 < 1e-6);

    // C8: Unwrapped PM stays strictly negative when phase crosses below -360° (no +140° wrap jump)
    const m5High = computeMargins(createTF([10000], [1, 5, 10, 10, 5, 1]));
    assert.ok(m5High.phaseAtWgc < -360, `Expected 5th-order phase < -360°, got ${m5High.phaseAtWgc}`);
    assert.ok(m5High.pmDeg < -180, `Expected unwrapped negative PM < -180°, got ${m5High.pmDeg}`);
    assert.ok(approxEqual(m5High.pmDeg, 180 + m5High.phaseAtWgc, 1e-12));

    // Nyquist omegas array stays synced with posRe and algebraically resolves sharp off-grid resonance
    const nyqSharp = computeNyquist(createTF([1], [1, 0.02, 100]));
    assert.equal(nyqSharp.omegas.length, nyqSharp.posRe.length);
    const vAtWorst = tfEvalFreq(createTF([1], [1, 0.02, 100]), nyqSharp.worstOmega);
    assert.ok(approxEqual(nyqSharp.modulusMargin, Math.hypot(vAtWorst.re + 1, vAtWorst.im), 1e-12));
    assert.ok(nyqSharp.modulusMargin < 0.2, `Expected sharp resonance modulusMargin < 0.2, got ${nyqSharp.modulusMargin}`);

    // C9: Practice Problem 4 Type-1 branch always produces a closed-loop stable system (K < K_crit)
    for (let s = 1; s <= 120; s++) {
      const p4 = generateControlProblems(s)[3];
      const match = /L\(s\) = (\d+) \/ \[s\(s \+ (\d+)\)\(s \+ (\d+)\)\]/.exec(p4.prompt);
      if (match) {
        const [, K, p1, p2] = match.map(Number);
        assert.ok(K < (p1 + p2) * p1 * p2, `Seed ${s}: unstable Type-1 practice problem K=${K} >= Kcrit=${(p1 + p2) * p1 * p2}`);
      }
    }
  });
});
