import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAM_MODULE_IDS,
  EXAM_PRESETS,
  PASS_THRESHOLD_PCT,
  FORMULA_SHEET_SECTIONS,
  classifyGrade,
  deriveModuleSeed,
  allocateStratifiedCounts,
  composeExam,
  parseNumericResponse,
  gradeAnswer,
  gradeExam,
  buildStorageAttemptRecord,
  formatCountdown,
  computeTimerState,
  linearRegressionOLS,
  computeProgressAnalytics,
  serializeProgressSnapshot,
  parseProgressSnapshot,
  mergeProgressSnapshots,
  filterFormulaSheet,
  buildExamGradingSteps,
  buildAnalyticsSteps,
} from '../src/core/exam.js';
import { createRng } from '../src/core/prng.js';
import { MODULE_PRACTICE_BANKS } from '../src/modules/exam/banks.js';
import { generateExamPracticeProblems } from '../src/modules/exam/practice.js';

describe('src/core/exam — independent analytic verification (Exam Engine, Analytics & Formula Sheet)', () => {
  it('composes deterministic stratified exams across all 7 real module banks with balanced quotas', () => {
    // Reproducibility for identical seed & config
    const e1 = composeExam(MODULE_PRACTICE_BANKS, { seed: 2026, questionCount: 14, durationSec: 1500 });
    const e2 = composeExam(MODULE_PRACTICE_BANKS, { seed: 2026, questionCount: 14, durationSec: 1500 });
    const e3 = composeExam(MODULE_PRACTICE_BANKS, { seed: 9001, questionCount: 14, durationSec: 1500 });

    assert.equal(e1.questions.length, 14);
    assert.deepEqual(
      e1.questions.map((q) => ({ id: q.examQuestionId, ans: q.answer })),
      e2.questions.map((q) => ({ id: q.examQuestionId, ans: q.answer })),
      'Identical seed must produce identical questions & answer key'
    );
    assert.notDeepEqual(
      e1.questions.map((q) => q.answer),
      e3.questions.map((q) => q.answer),
      'Distinct seeds should produce distinct randomized exams'
    );

    // Exact 2 per module for 14 questions across 7 modules
    for (const id of EXAM_MODULE_IDS) {
      assert.equal(e1.allocation[id], 2, `Expected exactly 2 questions for ${id}`);
    }

    // Remainder stratification test: 10 questions across 7 modules => counts in {1, 2}, sum = 10
    const alloc10 = allocateStratifiedCounts(EXAM_MODULE_IDS, 10, createRng(77));
    const vals10 = Object.values(alloc10);
    assert.equal(vals10.reduce((a, b) => a + b, 0), 10);
    assert.ok(Math.max(...vals10) - Math.min(...vals10) <= 1, 'Stratified allocation must differ by at most 1');

    // Unique question IDs and valid answers across every preset
    for (const pr of EXAM_PRESETS) {
      const ex = composeExam(MODULE_PRACTICE_BANKS, {
        presetId: pr.id,
        moduleIds: pr.moduleIds,
        questionCount: pr.questionCount,
        durationSec: pr.durationSec,
        seed: 4242,
      });
      assert.equal(ex.questions.length, pr.questionCount);
      const idSet = new Set(ex.questions.map((q) => q.examQuestionId));
      assert.equal(idSet.size, pr.questionCount, `Duplicate examQuestionId in preset ${pr.id}`);
      for (const q of ex.questions) {
        assert.ok(typeof q.prompt === 'string' && q.prompt.length > 10);
        if (q.type === 'number') {
          assert.ok(Number.isFinite(Number(q.answer)), `Non-finite numeric answer in ${q.moduleId}`);
        } else if (q.type === 'choice') {
          assert.ok(Array.isArray(q.choices) && q.choices.length >= 2);
          assert.ok(q.choices.some((c) => String(c.value) === String(q.answer)));
        }
      }
    }

    // Sub-seed derivation should differ across modules
    const seeds = new Set(EXAM_MODULE_IDS.map((m) => deriveModuleSeed(2026, m, 0)));
    assert.equal(seeds.size, EXAM_MODULE_IDS.length);
  });

  it('grades numeric tolerances against exact closed-form acceptance bounds, parses Unicode/sci inputs & computes exact scores', () => {
    // Analytic tolerance test: x* = 100, absTol = 0.5, relTol = 0.02
    // Upper bound: x - 100 = 0.5 + 0.02*x => x_max = 100.5 / 0.98
    // Lower bound: 100 - x = 0.5 + 0.02*100 => x_min = 97.5
    const qNum = { id: 'q-tol', type: 'number', answer: 100, absTol: 0.5, relTol: 0.02 };
    const xMax = 100.5 / 0.98;
    const xMin = 97.5;

    assert.equal(gradeAnswer(qNum, xMax - 1e-9).isCorrect, true);
    assert.equal(gradeAnswer(qNum, xMax + 1e-6).isCorrect, false);
    assert.equal(gradeAnswer(qNum, xMin + 1e-9).isCorrect, true);
    assert.equal(gradeAnswer(qNum, xMin - 1e-6).isCorrect, false);

    // Numeric parser edge cases (Unicode minus, scientific notation, invalid text)
    assert.equal(parseNumericResponse(' −42.5 '), -42.5);
    assert.equal(parseNumericResponse('–3.25e-2'), -0.0325);
    assert.equal(parseNumericResponse('+1.5E+3'), 1500);
    assert.equal(parseNumericResponse(''), null);
    assert.equal(parseNumericResponse('abc'), null);
    assert.equal(parseNumericResponse('12.3px'), null);
    assert.equal(parseNumericResponse(Infinity), null);

    // Invalid and unanswered states
    assert.equal(gradeAnswer(qNum, '').status, 'unanswered');
    assert.equal(gradeAnswer(qNum, null).status, 'unanswered');
    assert.equal(gradeAnswer(qNum, 'not-a-number').status, 'invalid');

    // Weighted exam grading against known fixed answer key
    const fixedExam = {
      id: 'fixed-ref',
      presetId: 'ref',
      seed: 123,
      moduleIds: ['beams', 'stress', 'bits'],
      durationSec: 600,
      questions: [
        { examQuestionId: 'q1', moduleId: 'beams', moduleOrder: 1, moduleTitle: 'קורות', moduleShortTitle: 'קורות', type: 'number', answer: 50, absTol: 0.1, relTol: 0.02, points: 2, prompt: 'Q1' },
        { examQuestionId: 'q2', moduleId: 'stress', moduleOrder: 2, moduleTitle: 'מאמצים', moduleShortTitle: 'מאמצים', type: 'number', answer: -20, absTol: 0.1, relTol: 0.02, points: 3, prompt: 'Q2' },
        { examQuestionId: 'q3', moduleId: 'bits', moduleOrder: 7, moduleTitle: 'סיביות', moduleShortTitle: 'סיביות', type: 'choice', answer: '0xC15A0000', points: 5, prompt: 'Q3' },
        { examQuestionId: 'q4', moduleId: 'beams', moduleOrder: 1, moduleTitle: 'קורות', moduleShortTitle: 'קורות', type: 'number', answer: 10, absTol: 0.05, relTol: 0.01, points: 2, prompt: 'Q4' },
      ],
    };

    // q1 correct (2 pts), q2 correct via Unicode minus (3 pts), q3 wrong (0 pts), q4 unanswered (0 pts)
    // Raw: 2/4 = 50%; Weighted: 5/12 = 41.666666...%
    const graded = gradeExam(
      fixedExam,
      { q1: '50.5', q2: '−20.1', q3: '0x3F800000', q4: '' },
      { elapsedSec: 240, timedOut: false }
    );
    assert.equal(graded.correctCount, 2);
    assert.equal(graded.wrongCount, 1);
    assert.equal(graded.unansweredCount, 1);
    assert.ok(Math.abs(graded.rawScorePct - 50) < 1e-12);
    assert.ok(Math.abs(graded.weightedScorePct - (5 / 12) * 100) < 1e-12);
    assert.equal(graded.passed, false);
    assert.equal(graded.perModule.beams.correct, 1);
    assert.equal(graded.perModule.beams.total, 2);
    assert.equal(graded.perModule.beams.accuracyPct, 50);
    assert.equal(graded.perModule.stress.accuracyPct, 100);
    assert.equal(graded.perModule.bits.accuracyPct, 0);
    assert.equal(graded.avgSecPerQuestion, 60);

    // Full end-to-end fixed-seed exam checked against its exact answer key => 100%
    const realExam = composeExam(MODULE_PRACTICE_BANKS, { seed: 2026, questionCount: 14, durationSec: 1500 });
    const perfectKey = {};
    for (const q of realExam.questions) perfectKey[q.examQuestionId] = q.answer;
    const perfect = gradeExam(realExam, perfectKey, { elapsedSec: 700, timedOut: false });
    assert.equal(perfect.scorePct, 100);
    assert.equal(perfect.passed, true);
    assert.equal(perfect.grade.code, 'A');

    // Storage record adapter check
    const rec = buildStorageAttemptRecord(perfect);
    assert.equal(rec.score, 100);
    assert.equal(rec.correct, 14);
    assert.equal(rec.total, 14);
    assert.equal(rec.perModule.beams.accuracyPct, 100);

    // Grade band classification boundaries
    assert.equal(classifyGrade(92).code, 'A');
    assert.equal(classifyGrade(82).code, 'B+');
    assert.equal(classifyGrade(72).code, 'B');
    assert.equal(classifyGrade(PASS_THRESHOLD_PCT).passed, true);
    assert.equal(classifyGrade(PASS_THRESHOLD_PCT - 0.1).passed, false);
  });

  it('computes countdown timer phases and MM:SS / HH:MM:SS formats accurately', () => {
    assert.equal(formatCountdown(0), '00:00');
    assert.equal(formatCountdown(-10), '00:00');
    assert.equal(formatCountdown(59), '00:59');
    assert.equal(formatCountdown(60), '01:00');
    assert.equal(formatCountdown(3661), '01:01:01');

    assert.equal(computeTimerState(1200, 100).phase, 'normal');
    assert.equal(computeTimerState(1200, 1050).phase, 'warning'); // 150s remaining <= 180s
    assert.equal(computeTimerState(1200, 1150).phase, 'critical'); // 50s remaining <= 60s
    const exp = computeTimerState(1200, 1300);
    assert.equal(exp.phase, 'expired');
    assert.equal(exp.expired, true);
    assert.equal(exp.remainingSec, 0);
  });

  it('matches exact analytic statistics, OLS linear regression & weighted Readiness Index', () => {
    // Independent analytic reference case:
    // Practice: 7 modules * 10 = 70 total; solved = [10, 8, 6, 4, 2, 5, 0] => 35/70 = 50%
    // Visited: 6 out of 7 (bits not visited) => coverage = 600/7 %
    // Exam scores chronologically: [50, 57.5, 65, 72.5, 80] => y(t) = 42.5 + 7.5*t
    const storageState = {
      progress: {
        beams: { visited: true, solved: 10, total: 10 },
        stress: { visited: true, solved: 8, total: 10 },
        kinematics: { visited: true, solved: 6, total: 10 },
        control: { visited: true, solved: 4, total: 10 },
        complex: { visited: true, solved: 2, total: 10 },
        linalg: { visited: true, solved: 5, total: 10 },
        bits: { visited: false, solved: 0, total: 10 },
      },
      // Stored newest-first as localStorage does
      examHistory: [
        { date: 5000, score: 80, correct: 8, total: 10, perModule: { beams: { correct: 2, total: 2 } } },
        { date: 4000, score: 72.5, correct: 29, total: 40 },
        { date: 3000, score: 65, correct: 13, total: 20 },
        { date: 2000, score: 57.5, correct: 23, total: 40 },
        { date: 1000, score: 50, correct: 5, total: 10, perModule: { beams: { correct: 1, total: 2 } } },
      ],
    };

    const an = computeProgressAnalytics(storageState);
    const meanRef = 65;
    const medianRef = 65;
    const stdPopRef = Math.sqrt(112.5);
    const stdSampleRef = Math.sqrt(140.625);
    const readinessRef = 0.45 * 50 + 0.40 * 65 + 0.15 * (600 / 7);

    assert.ok(Math.abs(an.practice.practicePct - 50) < 1e-12);
    assert.ok(Math.abs(an.practice.coveragePct - 600 / 7) < 1e-12);
    assert.ok(Math.abs(an.exams.meanScore - meanRef) < 1e-12);
    assert.ok(Math.abs(an.exams.medianScore - medianRef) < 1e-12);
    assert.ok(Math.abs(an.exams.stdDevPop - stdPopRef) < 1e-12);
    assert.ok(Math.abs(an.exams.stdDevSample - stdSampleRef) < 1e-12);
    assert.ok(Math.abs(an.exams.passRatePct - 80) < 1e-12);
    assert.ok(Math.abs(an.exams.trend.slope - 7.5) < 1e-12);
    assert.ok(Math.abs(an.exams.trend.intercept - 42.5) < 1e-12);
    assert.ok(Math.abs(an.exams.trend.rSquared - 1.0) < 1e-12);
    assert.ok(Math.abs(an.readinessIndex - readinessRef) < 1e-12);

    // Aggregated per-module exam accuracy for beams: (2+1)/(2+2) = 75%
    const beamsRow = an.moduleBreakdown.find((m) => m.moduleId === 'beams');
    assert.equal(beamsRow.examAccuracyPct, 75);

    // Even-count median & noisy OLS check: (1,2), (2,3), (3,5), (4,4)
    // meanX = 2.5, meanY = 3.5, Sxx = 5, Sxy = (-1.5)(-1.5)+(-0.5)(-0.5)+(0.5)(1.5)+(1.5)(0.5) = 2.25+0.25+0.75+0.75 = 4
    // => slope = 4/5 = 0.8, intercept = 3.5 - 2.0 = 1.5, Syy = 2.25+0.25+2.25+0.25 = 5 => R^2 = 16/25 = 0.64
    const ols = linearRegressionOLS([1, 2, 3, 4], [2, 3, 5, 4]);
    assert.ok(Math.abs(ols.slope - 0.8) < 1e-14);
    assert.ok(Math.abs(ols.intercept - 1.5) < 1e-14);
    assert.ok(Math.abs(ols.rSquared - 0.64) < 1e-14);

    const evenAn = computeProgressAnalytics({
      examHistory: [
        { date: 4, score: 90, total: 10 },
        { date: 3, score: 80, total: 10 },
        { date: 2, score: 60, total: 10 },
        { date: 1, score: 40, total: 10 },
      ],
    });
    assert.equal(evenAn.exams.medianScore, 70);
  });

  it('round-trips & merges offline JSON progress snapshots and rejects corrupt backups', () => {
    const cur = {
      progress: { beams: { visited: true, solved: 4, total: 10, updatedAt: 100 } },
      examHistory: [{ date: 1000, seed: 10, score: 70, correct: 7, total: 10 }],
    };
    const inc = {
      progress: {
        beams: { visited: true, solved: 9, total: 10, updatedAt: 200 },
        bits: { visited: true, solved: 5, total: 10, updatedAt: 200 },
      },
      examHistory: [
        { date: 1000, seed: 10, score: 70, correct: 7, total: 10 }, // duplicate
        { date: 2000, seed: 20, score: 85, correct: 17, total: 20 },
      ],
    };

    const json = serializeProgressSnapshot(inc, 9999);
    const parsed = parseProgressSnapshot(json);
    assert.equal(parsed.progress.beams.solved, 9);
    assert.equal(parsed.examHistory.length, 2);

    const merged = mergeProgressSnapshots(cur, parsed);
    assert.equal(merged.progress.beams.solved, 9);
    assert.equal(merged.progress.bits.solved, 5);
    assert.equal(merged.examHistory.length, 2, 'Duplicate exam attempt should be deduplicated');
    assert.equal(merged.examHistory[0].score, 85, 'Merged history should sort newest-first');

    assert.throws(() => parseProgressSnapshot(''), /ריק/);
    assert.throws(() => parseProgressSnapshot('{bad json'), /JSON/);
    assert.throws(() => parseProgressSnapshot('{"schema":"unknown-v9"}'), /לא נתמכת/);
  });

  it('provides complete 7-module formula sheet, search filtering, Hebrew steps & 10 deterministic practice problems', () => {
    assert.equal(FORMULA_SHEET_SECTIONS.length, 7);
    const covered = FORMULA_SHEET_SECTIONS.map((s) => s.moduleId);
    assert.deepEqual(covered, EXAM_MODULE_IDS);
    for (const sec of FORMULA_SHEET_SECTIONS) {
      assert.ok(sec.items.length >= 3, `Module ${sec.moduleId} should have >= 3 formula blocks`);
      assert.ok(sec.signConvention.length > 10);
    }

    // Hebrew & English search filters
    const mohrHits = filterFormulaSheet(FORMULA_SHEET_SECTIONS, { query: 'Mohr' });
    assert.equal(mohrHits.length, 1);
    assert.equal(mohrHits[0].moduleId, 'stress');

    const coriolisHits = filterFormulaSheet(FORMULA_SHEET_SECTIONS, { query: 'קוריוליס' });
    assert.equal(coriolisHits.length, 1);
    assert.equal(coriolisHits[0].moduleId, 'kinematics');

    const subset = filterFormulaSheet(FORMULA_SHEET_SECTIONS, { moduleIds: ['beams', 'bits'] });
    assert.deepEqual(subset.map((s) => s.moduleId), ['beams', 'bits']);

    // Step builders
    const ex = composeExam(MODULE_PRACTICE_BANKS, { seed: 515, questionCount: 7, durationSec: 720 });
    const gr = gradeExam(ex, { [ex.questions[0].examQuestionId]: ex.questions[0].answer }, { elapsedSec: 210 });
    const gSteps = buildExamGradingSteps(gr);
    assert.ok(gSteps.length === 3 + 7);
    const aSteps = buildAnalyticsSteps(computeProgressAnalytics({ examHistory: [buildStorageAttemptRecord(gr)] }));
    assert.equal(aSteps.length, 4);

    // Module 8 practice bank: 10 deterministic seeded problems
    const pA = generateExamPracticeProblems(2026);
    const pB = generateExamPracticeProblems(2026);
    assert.equal(pA.length, 10);
    assert.deepEqual(
      pA.map((p) => ({ id: p.id, answer: p.answer })),
      pB.map((p) => ({ id: p.id, answer: p.answer }))
    );
    for (const p of pA) {
      assert.ok(typeof p.prompt === 'string' && p.prompt.length > 12);
      assert.ok(Array.isArray(p.steps) && p.steps.length >= 2);
      if (p.type === 'number') {
        assert.ok(Number.isFinite(Number(p.answer)), `Practice problem ${p.id} must have finite numeric answer`);
      } else {
        assert.ok(Array.isArray(p.choices) && p.choices.some((c) => String(c.value) === String(p.answer)));
      }
    }
  });
});
