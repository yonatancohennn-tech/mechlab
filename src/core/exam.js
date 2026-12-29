/**
 * Pure numeric & domain engine for Module 8 (Exam Mode, Progress Analytics & Printable Formula Sheet).
 * Zero DOM, zero window/localStorage dependencies — 100% testable in Node.
 *
 * Covers:
 * 1. Deterministic stratified exam composition across Modules 1–7 (via injected practice generators)
 * 2. Strict numeric tolerance & multiple-choice grading with per-module diagnostics
 * 3. Countdown timer state machine & MM:SS / HH:MM:SS formatting
 * 4. Offline progress & mastery analytics (mean, median, std dev, OLS trendline, readiness index)
 * 5. JSON progress snapshot export, validation & monotonic merge
 * 6. Complete structured formula sheet catalog for all 7 engineering modules with search & filtering
 * 7. Hebrew step-by-step derivation builders for graded exams and readiness analytics
 */

import { approxEqual, clamp, formatNum, roundTo } from './math.js';
import { createRng, shuffle } from './prng.js';
import { hasHebrew } from './bidi.js';

// ============================================================================
// 1. Curriculum Metadata, Presets & Grade Scale
// ============================================================================

export const EXAM_MODULE_IDS = [
  'beams',
  'stress',
  'kinematics',
  'control',
  'complex',
  'linalg',
  'bits',
];

export const EXAM_MODULE_META = {
  beams: {
    id: 'beams',
    order: 1,
    title: 'קורות וכפיפה',
    shortTitle: 'קורות',
    englishTitle: 'Beams & Bending',
    colorVar: '--series-1',
    defaultPracticeTotal: 10,
  },
  stress: {
    id: 'stress',
    order: 2,
    title: 'מאמצים, פיתול וקריסה',
    shortTitle: 'מאמצים',
    englishTitle: 'Stress, Torsion & Buckling',
    colorVar: '--series-2',
    defaultPracticeTotal: 10,
  },
  kinematics: {
    id: 'kinematics',
    order: 3,
    title: 'קינמטיקה ודינמיקה',
    shortTitle: 'קינמטיקה',
    englishTitle: 'Kinematics & Dynamics',
    colorVar: '--series-3',
    defaultPracticeTotal: 10,
  },
  control: {
    id: 'control',
    order: 4,
    title: 'מערכות לינאריות ובקרה',
    shortTitle: 'בקרה',
    englishTitle: 'Linear Systems & Control',
    colorVar: '--series-4',
    defaultPracticeTotal: 10,
  },
  complex: {
    id: 'complex',
    order: 5,
    title: 'אנליזה מרוכבת',
    shortTitle: 'מרוכבת',
    englishTitle: 'Complex Analysis',
    colorVar: '--series-5',
    defaultPracticeTotal: 10,
  },
  linalg: {
    id: 'linalg',
    order: 6,
    title: 'אלגברה לינארית',
    shortTitle: 'לינארית',
    englishTitle: 'Linear Algebra',
    colorVar: '--series-6',
    defaultPracticeTotal: 10,
  },
  bits: {
    id: 'bits',
    order: 7,
    title: 'אסמבלי וייצוג סיביות',
    shortTitle: 'סיביות',
    englishTitle: 'Assembly & Bits',
    colorVar: '--accent',
    defaultPracticeTotal: 10,
  },
};

export const EXAM_PRESETS = [
  {
    id: 'quick',
    label: 'מבחן בזק (7 שאלות)',
    description: 'שאלה אחת מכל אחד מ-7 המודולים — סקירה מהירה ב-12 דקות.',
    moduleIds: [...EXAM_MODULE_IDS],
    questionCount: 7,
    durationSec: 12 * 60,
    shuffleOrder: true,
    strictMode: false,
  },
  {
    id: 'standard',
    label: 'מבחן סמסטריאלי (14 שאלות)',
    description: '2 שאלות מכל מודול (14 שאלות בסך הכול) עם 25 דקות לפתרון.',
    moduleIds: [...EXAM_MODULE_IDS],
    questionCount: 14,
    durationSec: 25 * 60,
    shuffleOrder: true,
    strictMode: false,
  },
  {
    id: 'comprehensive',
    label: 'סימולציה מלאה (21 שאלות)',
    description: '3 שאלות מכל מודול (21 שאלות) במתכונת בחינת גמר — 40 דקות.',
    moduleIds: [...EXAM_MODULE_IDS],
    questionCount: 21,
    durationSec: 40 * 60,
    shuffleOrder: true,
    strictMode: true,
  },
  {
    id: 'mechanics',
    label: 'מיקוד מכניקה וחוזק (9 שאלות)',
    description: 'קורות, מאמצים/פיתול/קריסה וקינמטיקה — 3 שאלות מכל נושא ב-18 דקות.',
    moduleIds: ['beams', 'stress', 'kinematics'],
    questionCount: 9,
    durationSec: 18 * 60,
    shuffleOrder: true,
    strictMode: false,
  },
  {
    id: 'systems-math',
    label: 'מיקוד מערכות ומתמטיקה (12 שאלות)',
    description: 'בקרה, אנליזה מרוכבת, אלגברה לינארית וסיביות — 3 שאלות מכל נושא ב-22 דקות.',
    moduleIds: ['control', 'complex', 'linalg', 'bits'],
    questionCount: 12,
    durationSec: 22 * 60,
    shuffleOrder: true,
    strictMode: false,
  },
];

export const PASS_THRESHOLD_PCT = 55;

export const GRADE_BANDS = [
  { min: 90, code: 'A', label: 'מצוין', tone: 'success' },
  { min: 80, code: 'B+', label: 'טוב מאוד', tone: 'success' },
  { min: 70, code: 'B', label: 'טוב', tone: 'accent' },
  { min: 55, code: 'C', label: 'עובר', tone: 'warning' },
  { min: 0, code: 'F', label: 'לא עובר — נדרש חיזוק', tone: 'danger' },
];

export function classifyGrade(scorePct) {
  const s = Number.isFinite(scorePct) ? clamp(scorePct, 0, 100) : 0;
  for (const band of GRADE_BANDS) {
    if (s >= band.min - 1e-9) {
      return {
        ...band,
        passed: s >= PASS_THRESHOLD_PCT - 1e-9,
        scorePct: roundTo(s, 2),
      };
    }
  }
  return { ...GRADE_BANDS[GRADE_BANDS.length - 1], passed: false, scorePct: 0 };
}

// ============================================================================
// 2. Deterministic Seed Derivation & Stratified Exam Composition
// ============================================================================

/**
 * Derive a deterministic 32-bit unsigned sub-seed from masterSeed + moduleId + optional round salt
 * using FNV-1a mixing so different modules never correlate even on adjacent seeds.
 */
export function deriveModuleSeed(masterSeed, moduleId, salt = 0) {
  let h = (2166136261 ^ (masterSeed >>> 0)) >>> 0;
  const key = `${moduleId}:${salt}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 999983) + 1; // positive integer in [1, 999983]
}

/**
 * Balanced stratified quota allocation: distributes `totalQuestions` across `moduleIds`
 * so every module receives either floor(N/K) or ceil(N/K) questions, with remainder slots
 * assigned deterministically via `rng`.
 */
export function allocateStratifiedCounts(moduleIds, totalQuestions, rng) {
  if (!Array.isArray(moduleIds) || moduleIds.length === 0) {
    throw new RangeError('allocateStratifiedCounts: moduleIds must be a non-empty array');
  }
  if (!Number.isInteger(totalQuestions) || totalQuestions < 1) {
    throw new RangeError('allocateStratifiedCounts: totalQuestions must be a positive integer');
  }

  const k = moduleIds.length;
  const base = Math.floor(totalQuestions / k);
  const rem = totalQuestions % k;
  const counts = {};
  for (const id of moduleIds) counts[id] = base;

  if (rem > 0) {
    const order = shuffle(rng, moduleIds);
    for (let i = 0; i < rem; i++) {
      counts[order[i]] += 1;
    }
  }
  return counts;
}

/**
 * Compose a deterministic stratified mixed exam from module practice generators.
 *
 * @param {Record<string, (seed: number) => Array<object>>} generatorsByModule
 * @param {object} config
 */
export function composeExam(generatorsByModule, config = {}) {
  if (!generatorsByModule || typeof generatorsByModule !== 'object') {
    throw new TypeError('composeExam: generatorsByModule map is required');
  }

  const requestedIds = Array.isArray(config.moduleIds) && config.moduleIds.length > 0
    ? config.moduleIds
    : EXAM_MODULE_IDS.filter((id) => typeof generatorsByModule[id] === 'function');

  // Preserve canonical order while deduplicating & filtering to available generators
  const seen = new Set();
  const moduleIds = [];
  for (const id of requestedIds) {
    if (!seen.has(id) && typeof generatorsByModule[id] === 'function') {
      seen.add(id);
      moduleIds.push(id);
    }
  }
  if (moduleIds.length === 0) {
    throw new RangeError('composeExam: at least one valid module generator must be selected');
  }

  const seed = Number.isInteger(config.seed) && config.seed > 0
    ? config.seed >>> 0
    : 2026;
  const questionCount = clamp(
    Math.trunc(Number.isFinite(config.questionCount) ? config.questionCount : 14),
    1,
    56
  );
  const durationSec = clamp(
    Math.trunc(Number.isFinite(config.durationSec) ? config.durationSec : 25 * 60),
    60,
    3 * 3600
  );
  const shuffleOrder = config.shuffleOrder !== false;
  const strictMode = Boolean(config.strictMode);
  const presetId = config.presetId || 'custom';

  const masterRng = createRng(seed);
  const allocation = allocateStratifiedCounts(moduleIds, questionCount, masterRng);

  const selected = [];
  for (const modId of moduleIds) {
    const needed = allocation[modId];
    if (needed <= 0) continue;

    const meta = EXAM_MODULE_META[modId] || {
      id: modId,
      order: 0,
      title: modId,
      shortTitle: modId,
      englishTitle: modId,
    };

    const gen = generatorsByModule[modId];
    let taken = 0;
    let round = 0;
    while (taken < needed) {
      const subSeed = deriveModuleSeed(seed, modId, round);
      const bank = gen(subSeed);
      if (!Array.isArray(bank) || bank.length === 0) {
        throw new Error(`composeExam: generator for "${modId}" returned empty question bank`);
      }
      const modRng = createRng(deriveModuleSeed(seed, `${modId}-pick`, round));
      const shuffledBank = shuffle(modRng, bank);
      for (const q of shuffledBank) {
        if (taken >= needed) break;
        selected.push({
          ...q,
          examQuestionId: `exam-${seed}-${modId}-${round}-${taken}-${q.id}`,
          sourceId: q.id,
          moduleId: modId,
          moduleOrder: meta.order,
          moduleTitle: meta.title,
          moduleShortTitle: meta.shortTitle,
          points: Number.isFinite(q.points) && q.points > 0 ? q.points : 1,
        });
        taken++;
      }
      round++;
    }
  }

  const ordered = shuffleOrder ? shuffle(createRng(deriveModuleSeed(seed, 'exam-order', 0)), selected) : selected;
  const questions = ordered.map((q, idx) => ({
    ...q,
    examIndex: idx,
    questionNumber: idx + 1,
  }));

  return {
    id: `exam-${seed}-${presetId}-${questions.length}`,
    presetId,
    seed,
    moduleIds,
    allocation,
    questionCount: questions.length,
    durationSec,
    shuffleOrder,
    strictMode,
    questions,
  };
}

// ============================================================================
// 3. Pure Numeric & Choice Answer Grading
// ============================================================================

/**
 * Parse a student numeric answer string cleanly:
 * - Normalizes Unicode minus (`−`, `–`) to ASCII `-`
 * - Strips surrounding whitespace
 * - Rejects empty strings, `NaN`, `Infinity`, and trailing garbage
 */
export function parseNumericResponse(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const normalized = raw
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\s+/g, '');
  if (normalized === '') return null;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Grade a single exam question against a student response.
 * Uses exact string comparison for `choice` and combined abs/rel tolerance for `number`:
 *   |x - x*| <= absTol + relTol * max(|x|, |x*|)
 */
export function gradeAnswer(question, rawResponse) {
  const isUnanswered =
    rawResponse === null ||
    rawResponse === undefined ||
    (typeof rawResponse === 'string' && rawResponse.trim() === '');

  if (isUnanswered) {
    return {
      isCorrect: false,
      status: 'unanswered',
      userRaw: '',
      userValue: null,
      expectedAnswer: question.answer,
      absError: null,
      relError: null,
      toleranceBound: null,
    };
  }

  if (question.type === 'choice') {
    const userStr = String(rawResponse).trim();
    const expectedStr = String(question.answer).trim();
    const ok = userStr === expectedStr;
    return {
      isCorrect: ok,
      status: ok ? 'correct' : 'wrong',
      userRaw: userStr,
      userValue: userStr,
      expectedAnswer: expectedStr,
      absError: ok ? 0 : 1,
      relError: ok ? 0 : 1,
      toleranceBound: 0,
    };
  }

  // Numeric question
  const expected = Number(question.answer);
  const absTol = Number.isFinite(question.absTol) ? question.absTol : 1e-2;
  const relTol = Number.isFinite(question.relTol) ? question.relTol : 0.02;
  const parsed = parseNumericResponse(rawResponse);

  if (parsed === null) {
    return {
      isCorrect: false,
      status: 'invalid',
      userRaw: String(rawResponse),
      userValue: null,
      expectedAnswer: expected,
      absError: null,
      relError: null,
      toleranceBound: absTol + relTol * Math.abs(expected),
    };
  }

  const absError = Math.abs(parsed - expected);
  const denom = Math.max(Math.abs(parsed), Math.abs(expected));
  const relError = Math.abs(expected) > 1e-15 ? absError / Math.abs(expected) : absError;
  const toleranceBound = absTol + relTol * denom;
  const ok = approxEqual(parsed, expected, absTol, relTol);

  return {
    isCorrect: ok,
    status: ok ? 'correct' : 'wrong',
    userRaw: String(rawResponse),
    userValue: parsed,
    expectedAnswer: expected,
    absError,
    relError,
    toleranceBound,
  };
}

/**
 * Grade a full exam submission and produce detailed per-module & timing diagnostics.
 *
 * @param {object} exam  Exam object returned by `composeExam`
 * @param {Record<string, string|number|null>} responses  Map of examQuestionId (or index) -> raw answer
 * @param {{ elapsedSec?: number, timedOut?: boolean }} timing
 */
export function gradeExam(exam, responses = {}, timing = {}) {
  if (!exam || !Array.isArray(exam.questions) || exam.questions.length === 0) {
    throw new RangeError('gradeExam: exam must contain at least one question');
  }

  const results = [];
  const perModuleMap = {};
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let earnedPoints = 0;
  let totalPoints = 0;

  for (let i = 0; i < exam.questions.length; i++) {
    const q = exam.questions[i];
    const pts = Number.isFinite(q.points) && q.points > 0 ? q.points : 1;
    totalPoints += pts;

    const raw =
      Object.prototype.hasOwnProperty.call(responses, q.examQuestionId)
        ? responses[q.examQuestionId]
        : Object.prototype.hasOwnProperty.call(responses, q.id)
          ? responses[q.id]
          : Object.prototype.hasOwnProperty.call(responses, String(i))
            ? responses[String(i)]
            : null;

    const g = gradeAnswer(q, raw);
    if (g.isCorrect) {
      correctCount++;
      earnedPoints += pts;
    } else if (g.status === 'unanswered') {
      unansweredCount++;
    } else {
      wrongCount++;
    }

    const modId = q.moduleId || 'general';
    if (!perModuleMap[modId]) {
      const meta = EXAM_MODULE_META[modId] || { id: modId, order: 99, title: modId, shortTitle: modId };
      perModuleMap[modId] = {
        moduleId: modId,
        order: meta.order,
        title: meta.title,
        shortTitle: meta.shortTitle,
        correct: 0,
        wrong: 0,
        unanswered: 0,
        total: 0,
        earnedPoints: 0,
        totalPoints: 0,
        accuracyPct: 0,
      };
    }
    const pm = perModuleMap[modId];
    pm.total += 1;
    pm.totalPoints += pts;
    if (g.isCorrect) {
      pm.correct += 1;
      pm.earnedPoints += pts;
    } else if (g.status === 'unanswered') {
      pm.unanswered += 1;
    } else {
      pm.wrong += 1;
    }

    results.push({
      questionNumber: q.questionNumber ?? i + 1,
      examQuestionId: q.examQuestionId ?? q.id,
      moduleId: modId,
      moduleTitle: q.moduleTitle || perModuleMap[modId].title,
      moduleShortTitle: q.moduleShortTitle || perModuleMap[modId].shortTitle,
      points: pts,
      earnedPoints: g.isCorrect ? pts : 0,
      question: q,
      ...g,
    });
  }

  const perModuleList = Object.values(perModuleMap)
    .map((pm) => ({
      ...pm,
      accuracyPct: pm.total > 0 ? (pm.correct / pm.total) * 100 : 0,
    }))
    .sort((a, b) => a.order - b.order);

  const perModule = {};
  for (const pm of perModuleList) perModule[pm.moduleId] = pm;

  const totalCount = exam.questions.length;
  const rawScorePct = (correctCount / totalCount) * 100;
  const weightedScorePct = totalPoints > 0 ? (earnedPoints / totalPoints) * 100 : 0;
  const grade = classifyGrade(weightedScorePct);

  const durationSec = Math.max(1, Number.isFinite(exam.durationSec) ? exam.durationSec : 1);
  const elapsedSec = clamp(
    Number.isFinite(timing.elapsedSec) ? timing.elapsedSec : 0,
    0,
    durationSec
  );
  const timedOut = Boolean(timing.timedOut) || elapsedSec >= durationSec;
  const timeUtilizationPct = (elapsedSec / durationSec) * 100;
  const avgSecPerQuestion = elapsedSec / totalCount;

  const sortedByAccuracy = [...perModuleList].sort((a, b) => a.accuracyPct - b.accuracyPct || a.order - b.order);
  const weakestModules = sortedByAccuracy.filter((m) => m.accuracyPct < 100).slice(0, 3);
  const strongestModules = [...perModuleList]
    .sort((a, b) => b.accuracyPct - a.accuracyPct || a.order - b.order)
    .filter((m) => m.accuracyPct >= 70)
    .slice(0, 3);

  return {
    examId: exam.id,
    presetId: exam.presetId,
    seed: exam.seed,
    moduleIds: exam.moduleIds,
    totalCount,
    correctCount,
    wrongCount,
    unansweredCount,
    earnedPoints,
    totalPoints,
    rawScorePct,
    weightedScorePct,
    scorePct: weightedScorePct,
    passed: grade.passed,
    grade,
    durationSec,
    elapsedSec,
    remainingSec: Math.max(0, durationSec - elapsedSec),
    timedOut,
    timeUtilizationPct,
    avgSecPerQuestion,
    perModule,
    perModuleList,
    weakestModules,
    strongestModules,
    results,
  };
}

/**
 * Convert a graded exam result into a compact record suitable for `storage.addExamAttempt`.
 */
export function buildStorageAttemptRecord(graded) {
  const perModuleCompact = {};
  for (const pm of graded.perModuleList) {
    perModuleCompact[pm.moduleId] = {
      correct: pm.correct,
      total: pm.total,
      accuracyPct: roundTo(pm.accuracyPct, 1),
    };
  }
  return {
    examId: graded.examId,
    presetId: graded.presetId,
    seed: graded.seed,
    score: roundTo(graded.scorePct, 1),
    correct: graded.correctCount,
    total: graded.totalCount,
    durationSec: graded.durationSec,
    elapsedSec: Math.round(graded.elapsedSec),
    timedOut: graded.timedOut,
    passed: graded.passed,
    moduleIds: graded.moduleIds,
    perModule: perModuleCompact,
  };
}

// ============================================================================
// 4. Countdown Timer Pure Helpers
// ============================================================================

export function formatCountdown(totalSeconds) {
  const clamped = Math.max(0, Math.ceil(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function computeTimerState(durationSec, elapsedSec) {
  const dur = Math.max(1, Number.isFinite(durationSec) ? durationSec : 60);
  const elapsed = clamp(Number.isFinite(elapsedSec) ? elapsedSec : 0, 0, dur);
  const remainingSec = Math.max(0, dur - elapsed);
  const remainingRatio = remainingSec / dur;
  const elapsedPct = (elapsed / dur) * 100;

  let phase = 'normal';
  if (remainingSec <= 0) phase = 'expired';
  else if (remainingSec <= 60 || remainingRatio <= 0.1) phase = 'critical';
  else if (remainingSec <= 180 || remainingRatio <= 0.25) phase = 'warning';

  return {
    durationSec: dur,
    elapsedSec: elapsed,
    remainingSec,
    remainingRatio,
    elapsedPct,
    phase,
    expired: remainingSec <= 0,
    formattedRemaining: formatCountdown(remainingSec),
    formattedElapsed: formatCountdown(elapsed),
  };
}

// ============================================================================
// 5. Pure Progress & Mastery Statistical Analytics
// ============================================================================

/**
 * Exact Ordinary Least Squares (OLS) simple linear regression on points `(x_i, y_i)`:
 *   slope = Σ(x_i - x̄)(y_i - ȳ) / Σ(x_i - x̄)²
 *   intercept = ȳ - slope * x̄
 */
export function linearRegressionOLS(xs, ys) {
  if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length !== ys.length || xs.length < 2) {
    return { slope: 0, intercept: ys && ys.length === 1 ? ys[0] : 0, rSquared: 0, valid: false };
  }
  const n = xs.length;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  if (sxx <= 1e-15) {
    return { slope: 0, intercept: meanY, rSquared: 0, valid: false };
  }
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const rSquared = syy <= 1e-15 ? 1 : clamp((sxy * sxy) / (sxx * syy), 0, 1);

  return { slope, intercept, rSquared, valid: true };
}

/**
 * Compute comprehensive progress, mastery, and exam statistics from a plain storage state object.
 */
export function computeProgressAnalytics(storageState = {}, moduleIds = EXAM_MODULE_IDS) {
  const progressMap = (storageState && storageState.progress) || {};
  const rawHistory = Array.isArray(storageState && storageState.examHistory)
    ? storageState.examHistory
    : [];

  // Normalize exam history into chronological order (oldest -> newest) for trend analysis.
  // Storage prepends newest attempts via unshift(), so we sort deterministically by date ascending
  // while preserving original order when timestamps match (oldest was appended earlier -> higher original index).
  const indexedHistory = rawHistory.map((item, idx) => {
    const total = Number.isFinite(item.total) && item.total > 0 ? item.total : 1;
    const score = Number.isFinite(item.score)
      ? clamp(item.score, 0, 100)
      : Number.isFinite(item.correct)
        ? clamp((item.correct / total) * 100, 0, 100)
        : 0;
    const correct = Number.isFinite(item.correct) ? item.correct : Math.round((score / 100) * total);
    const durationSec = Number.isFinite(item.durationSec) && item.durationSec > 0 ? item.durationSec : 0;
    const elapsedSec = Number.isFinite(item.elapsedSec) ? item.elapsedSec : durationSec;
    return {
      ...item,
      _origIdx: idx,
      date: Number.isFinite(item.date) ? item.date : 0,
      score,
      correct,
      total,
      durationSec,
      elapsedSec,
      passed: typeof item.passed === 'boolean' ? item.passed : score >= PASS_THRESHOLD_PCT,
      perModule: item.perModule && typeof item.perModule === 'object' ? item.perModule : {},
    };
  });

  const chronological = [...indexedHistory].sort((a, b) => {
    if (a.date !== b.date) return a.date - b.date;
    return b._origIdx - a._origIdx;
  });

  // Aggregate per-module exam accuracy across all attempts
  const examModTotals = {};
  for (const modId of moduleIds) {
    examModTotals[modId] = { correct: 0, total: 0 };
  }
  for (const att of chronological) {
    for (const [modId, stats] of Object.entries(att.perModule)) {
      if (!examModTotals[modId]) examModTotals[modId] = { correct: 0, total: 0 };
      if (stats && Number.isFinite(stats.correct) && Number.isFinite(stats.total) && stats.total > 0) {
        examModTotals[modId].correct += stats.correct;
        examModTotals[modId].total += stats.total;
      }
    }
  }

  // Per-module practice & combined mastery
  let totalSolved = 0;
  let totalAvailable = 0;
  let visitedCount = 0;
  let masteredCount = 0;

  const moduleBreakdown = moduleIds.map((modId) => {
    const meta = EXAM_MODULE_META[modId] || {
      id: modId,
      order: 99,
      title: modId,
      shortTitle: modId,
      defaultPracticeTotal: 10,
    };
    const rec = progressMap[modId] || {};
    const total = Number.isFinite(rec.total) && rec.total > 0 ? rec.total : meta.defaultPracticeTotal || 10;
    const solved = clamp(Number.isFinite(rec.solved) ? rec.solved : 0, 0, total);
    const visited = Boolean(rec.visited) || solved > 0;
    const practicePct = (solved / total) * 100;

    const ex = examModTotals[modId] || { correct: 0, total: 0 };
    const examAccuracyPct = ex.total > 0 ? (ex.correct / ex.total) * 100 : null;

    // Combined module mastery: if both practice & exam exist -> 50/50; else whichever exists
    const combinedMasteryPct =
      examAccuracyPct !== null
        ? 0.5 * practicePct + 0.5 * examAccuracyPct
        : practicePct;

    let status = 'not-started';
    if (combinedMasteryPct >= 80 && (solved >= Math.ceil(total * 0.7) || (examAccuracyPct !== null && examAccuracyPct >= 80))) {
      status = 'mastered';
      masteredCount++;
    } else if (visited || solved > 0 || ex.total > 0) {
      status = 'in-progress';
    }

    totalSolved += solved;
    totalAvailable += total;
    if (visited) visitedCount++;

    return {
      moduleId: modId,
      order: meta.order,
      title: meta.title,
      shortTitle: meta.shortTitle,
      visited,
      solved,
      total,
      practicePct,
      examCorrect: ex.correct,
      examTotal: ex.total,
      examAccuracyPct,
      combinedMasteryPct,
      status,
    };
  });

  const practicePct = totalAvailable > 0 ? (totalSolved / totalAvailable) * 100 : 0;
  const coveragePct = moduleIds.length > 0 ? (visitedCount / moduleIds.length) * 100 : 0;

  // Exam history descriptive statistics
  const scores = chronological.map((a) => a.score);
  const attemptCount = scores.length;
  let meanScore = 0;
  let medianScore = 0;
  let stdDevPop = 0;
  let stdDevSample = 0;
  let bestScore = 0;
  let worstScore = 0;
  let latestScore = 0;
  let passCount = 0;
  let totalQuestionsAnswered = 0;
  let totalCorrectAnswers = 0;

  if (attemptCount > 0) {
    meanScore = scores.reduce((acc, s) => acc + s, 0) / attemptCount;
    const sorted = [...scores].sort((a, b) => a - b);
    const mid = Math.floor(attemptCount / 2);
    medianScore = attemptCount % 2 === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
    bestScore = sorted[attemptCount - 1];
    worstScore = sorted[0];
    latestScore = scores[attemptCount - 1];

    const sumSq = scores.reduce((acc, s) => acc + (s - meanScore) ** 2, 0);
    stdDevPop = Math.sqrt(sumSq / attemptCount);
    stdDevSample = attemptCount > 1 ? Math.sqrt(sumSq / (attemptCount - 1)) : 0;

    for (const att of chronological) {
      if (att.passed) passCount++;
      totalQuestionsAnswered += att.total;
      totalCorrectAnswers += att.correct;
    }
  }

  const passRatePct = attemptCount > 0 ? (passCount / attemptCount) * 100 : 0;
  const xs = chronological.map((_, i) => i + 1);
  const trend = linearRegressionOLS(xs, scores);

  // Recent exam average (last up to 5 attempts)
  const recentScores = scores.slice(-5);
  const recentMeanScore =
    recentScores.length > 0
      ? recentScores.reduce((a, b) => a + b, 0) / recentScores.length
      : 0;

  // Composite Readiness Index (0..100):
  //   R = 0.45 * Practice% + 0.40 * ExamRecentMean% + 0.15 * Coverage%
  const readinessIndex = clamp(
    0.45 * practicePct + 0.40 * recentMeanScore + 0.15 * coveragePct,
    0,
    100
  );

  // Study recommendations sorted by lowest combined mastery
  const recommendations = [...moduleBreakdown]
    .sort((a, b) => a.combinedMasteryPct - b.combinedMasteryPct || a.order - b.order)
    .slice(0, 3)
    .map((m) => ({
      moduleId: m.moduleId,
      title: m.title,
      combinedMasteryPct: m.combinedMasteryPct,
      reason:
        m.examAccuracyPct !== null && m.examAccuracyPct < 60
          ? `דיוק במבחנים נמוך (${formatNum(m.examAccuracyPct, { sigFigs: 3 })}%) — מומלץ לחזור על התיאוריה ולתרגל.`
          : m.solved === 0
            ? 'טרם נפתרו שאלות תרגול במודול זה.'
            : `הושלמו ${m.solved}/${m.total} שאלות תרגול — כדאי להשלים את מאגר השאלות.`,
    }));

  return {
    moduleBreakdown,
    practice: {
      totalSolved,
      totalAvailable,
      practicePct,
      visitedCount,
      masteredCount,
      moduleCount: moduleIds.length,
      coveragePct,
    },
    exams: {
      attemptCount,
      chronological,
      recentFirst: [...chronological].reverse(),
      scores,
      meanScore,
      recentMeanScore,
      medianScore,
      stdDevPop,
      stdDevSample,
      bestScore,
      worstScore,
      latestScore,
      passCount,
      passRatePct,
      totalQuestionsAnswered,
      totalCorrectAnswers,
      trend,
    },
    readinessIndex,
    readinessGrade: classifyGrade(readinessIndex),
    recommendations,
  };
}

// ============================================================================
// 6. Offline Progress Snapshot Export / Validation / Merge
// ============================================================================

export function serializeProgressSnapshot(storageState, exportedAt = Date.now()) {
  const payload = {
    schema: 'mechlab-progress-v1',
    exportedAt,
    progress: (storageState && storageState.progress) || {},
    examHistory: Array.isArray(storageState && storageState.examHistory)
      ? storageState.examHistory.slice(0, 25)
      : [],
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProgressSnapshot(jsonText) {
  if (typeof jsonText !== 'string' || jsonText.trim() === '') {
    throw new Error('קובץ הגיבוי ריק.');
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('פורמט JSON אינו תקין.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('מבנה גיבוי לא תקין (צפוי אובייקט JSON).');
  }
  if (parsed.schema && parsed.schema !== 'mechlab-progress-v1') {
    throw new Error(`גרסת סכימה לא נתמכת: ${parsed.schema}`);
  }

  const cleanProgress = {};
  if (parsed.progress && typeof parsed.progress === 'object' && !Array.isArray(parsed.progress)) {
    for (const [modId, rec] of Object.entries(parsed.progress)) {
      if (!rec || typeof rec !== 'object') continue;
      const total = Number.isFinite(rec.total) && rec.total > 0 ? Math.trunc(rec.total) : 10;
      const solved = clamp(Number.isFinite(rec.solved) ? Math.trunc(rec.solved) : 0, 0, total);
      cleanProgress[modId] = {
        visited: Boolean(rec.visited) || solved > 0,
        solved,
        total,
        updatedAt: Number.isFinite(rec.updatedAt) ? rec.updatedAt : Date.now(),
      };
    }
  }

  const cleanHistory = [];
  if (Array.isArray(parsed.examHistory)) {
    for (const item of parsed.examHistory) {
      if (!item || typeof item !== 'object') continue;
      if (!Number.isFinite(item.score) || !Number.isFinite(item.total) || item.total <= 0) continue;
      cleanHistory.push({
        examId: typeof item.examId === 'string' ? item.examId : undefined,
        presetId: typeof item.presetId === 'string' ? item.presetId : 'custom',
        seed: Number.isInteger(item.seed) ? item.seed : 0,
        score: clamp(item.score, 0, 100),
        correct: Number.isFinite(item.correct) ? clamp(Math.trunc(item.correct), 0, Math.trunc(item.total)) : Math.round((item.score / 100) * item.total),
        total: Math.trunc(item.total),
        durationSec: Number.isFinite(item.durationSec) && item.durationSec > 0 ? Math.trunc(item.durationSec) : 0,
        elapsedSec: Number.isFinite(item.elapsedSec) && item.elapsedSec >= 0 ? Math.trunc(item.elapsedSec) : 0,
        timedOut: Boolean(item.timedOut),
        passed: typeof item.passed === 'boolean' ? item.passed : item.score >= PASS_THRESHOLD_PCT,
        moduleIds: Array.isArray(item.moduleIds) ? item.moduleIds.filter((x) => typeof x === 'string') : [],
        perModule: item.perModule && typeof item.perModule === 'object' && !Array.isArray(item.perModule) ? item.perModule : {},
        date: Number.isFinite(item.date) ? item.date : Date.now(),
      });
    }
  }

  return {
    schema: 'mechlab-progress-v1',
    progress: cleanProgress,
    examHistory: cleanHistory.slice(0, 25),
  };
}

/**
 * Monotonically merge incoming progress snapshot into current state:
 * - For practice progress: keeps max solved, logical OR visited, latest updatedAt
 * - For exam history: deduplicates by (date, score, total, seed), sorts newest-first, caps at 25
 */
export function mergeProgressSnapshots(current = {}, incoming = {}) {
  const curProg = current.progress || {};
  const incProg = incoming.progress || {};
  const mergedProgress = {};

  const allKeys = new Set([...Object.keys(curProg), ...Object.keys(incProg)]);
  for (const k of allKeys) {
    const a = curProg[k];
    const b = incProg[k];
    if (a && !b) {
      mergedProgress[k] = { ...a };
    } else if (!a && b) {
      mergedProgress[k] = { ...b };
    } else {
      const total = Math.max(a.total || 0, b.total || 0) || 10;
      mergedProgress[k] = {
        visited: Boolean(a.visited || b.visited),
        solved: Math.min(total, Math.max(a.solved || 0, b.solved || 0)),
        total,
        updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
      };
    }
  }

  const combinedHist = [
    ...(Array.isArray(current.examHistory) ? current.examHistory : []),
    ...(Array.isArray(incoming.examHistory) ? incoming.examHistory : []),
  ];
  const dedup = new Map();
  for (const att of combinedHist) {
    if (!att || !Number.isFinite(att.score)) continue;
    const key = `${att.date || 0}|${att.seed || 0}|${att.score}|${att.total || 0}`;
    if (!dedup.has(key)) dedup.set(key, att);
  }
  const mergedHistory = [...dedup.values()]
    .sort((a, b) => (b.date || 0) - (a.date || 0))
    .slice(0, 25);

  return {
    progress: mergedProgress,
    examHistory: mergedHistory,
  };
}

// ============================================================================
// 7. Complete Printable Formula Sheet Catalog (Modules 1–7)
// ============================================================================

export const FORMULA_SHEET_SECTIONS = [
  {
    moduleId: 'beams',
    order: 1,
    title: '1. קורות וכפיפה (Beams & Euler-Bernoulli)',
    englishSubtitle: 'Equilibrium, Shear/Moment Diagrams, Deflection & Flexural Stress',
    keywords: ['קורה', 'גזירה', 'מומנט', 'שקיעה', 'שיפוע', 'אוילר', 'ברנולי', 'מקולי', 'beam', 'shear', 'moment', 'deflection', 'EI', 'UDL', 'cantilever'],
    signConvention: 'עומס q(x) חיובי כלפי מטה; גזירה V(x) חיובית עם כיוון השעון; מומנט M(x) חיובי קעור כלפי מעלה (Sagging — סיבים תחתונים במתיחה); שקיעה w(x) חיובית כלפי מעלה.',
    items: [
      {
        name: 'קשרים דיפרנציאליים (גזירה–מומנט–עומס)',
        formula: 'dV/dx = −q(x) ,   dM/dx = V(x) ,   ΔM(a) = +M₀ (CW)',
        note: 'מומנט מרוכז עם כיוון השעון (CW) יוצר קפיצה חיובית +M₀; נקודת קיצון במומנט M מתקבלת היכן ש-V(x) = 0 או מחליף סימן.',
      },
      {
        name: 'משוואת הקו האלסטי של אוילר–ברנולי',
        formula: 'EI·w″(x) = M(x) ,   θ(x) = w′(x) ,   EI·w⁗(x) = −q(x)',
        note: 'ריתום: w=0, θ=0; פרק/גלגל: w=0 (וקצה חופשי: V=0, M=0).',
      },
      {
        name: 'מאמץ כפיפה (Navier) ומומנט אינרציה',
        formula: 'σ_x(y) = −M·y / I ,   σ_max = |M|_max·c / I ,   I_rect = b·h³/12 ,   I_circ = π·d⁴/64',
        note: 'עבור פרופיל I סימטרי: I = [B·H³ − (B − t_w)(H − 2t_f)³] / 12.',
      },
    ],
    table: {
      caption: 'מקרים קלאסיים של קורות (תגובות, מומנט ושקיעה מרבית)',
      headers: ['תצורה ועומס', 'M_max', 'θ_max (גודל)', 'w_max (גודל)'],
      rows: [
        ['נתמכת פשוט, כוח מרכזי P', 'PL / 4', 'PL² / (16EI)', 'PL³ / (48EI)'],
        ['נתמכת פשוט, עומס אחיד q', 'qL² / 8', 'qL³ / (24EI)', '5qL⁴ / (384EI)'],
        ['נתמכת פשוט, עומס משולשי q₀x/L', 'q₀L² / (9√3)', 'q₀L³ / (45EI)', '0.00652·q₀L⁴ / EI'],
        ['זיזית (ריתום ב-0), כוח קצה P', '−PL', 'PL² / (2EI)', 'PL³ / (3EI)'],
        ['זיזית, עומס אחיד q', '−qL² / 2', 'qL³ / (6EI)', 'qL⁴ / (8EI)'],
        ['ריתום–ריתום, עומס אחיד q (מרבי בסמך)', '−qL² / 12', 'qL³ / (72√3·EI)', 'qL⁴ / (384EI)'],
        ['ריתום–גלגל, עומס אחיד q', '−qL²/8 (R_B=3qL/8)', 'qL³ / (48EI)', 'qL⁴ / (184.6EI)'],
      ],
    },
  },
  {
    moduleId: 'stress',
    order: 2,
    title: '2. מאמצים, פיתול, העמסה משולבת וקריסה',
    englishSubtitle: 'Mohr Circle, von Mises / Tresca, Torsion & Euler-Johnson Buckling',
    keywords: ['מאמץ', 'מור', 'ראשיים', 'פון מיזס', 'טרסקה', 'פיתול', 'קריסה', 'אוילר', 'ג׳ונסון', 'Mohr', 'von Mises', 'Tresca', 'torsion', 'buckling', 'Bredt'],
    signConvention: 'מתיחה σ > 0, לחיצה σ < 0; זווית ראשית θ_p1 חיובית נגד כיוון השעון (במעגל מור: 2θ_p1). במאמץ מישורי תמיד זכור σ₃ = 0 עבור τ_max,abs!',
    items: [
      {
        name: 'טרנספורמציית מאמצים 2D ומעגל מור',
        formula: 'σ_avg = (σ_x + σ_y)/2 ,   R = √[((σ_x − σ_y)/2)² + τ_xy²]\nσ₁,₂ = σ_avg ± R ,   tan(2θ_p1) = 2τ_xy / (σ_x − σ_y)',
        note: 'גזירה מישורית מרבית τ_max,in = R; גזירה תלת-ממדית מוחלטת τ_max,abs = (σ_I − σ_III)/2.',
      },
      {
        name: 'קריטריוני כניעה לחומרים משיכים (מקדם ביטחון n = S_y / σ_eq)',
        formula: 'von Mises: σ_vM = √[½((σ₁−σ₂)² + (σ₂−σ₃)² + (σ₃−σ₁)²)] = √(σ_x² − σ_xσ_y + σ_y² + 3τ_xy²)\nTresca:    σ_Tr = σ_I − σ_III = 2·τ_max,abs   (pure shear: σ_vM = √3·τ , σ_Tr = 2τ)',
        note: 'טרסקה שמרני יותר מפון-מיזס עד 15.5% (2/√3 ≈ 1.1547 בגזירה טהורה).',
      },
      {
        name: 'פיתול (גל עגול + פרופיל דק-דופן Bredt-Batho)',
        formula: 'τ_max = T·r / J = 16T / (πD³) [solid] ,   φ = T·L / (G·J) ,   T = P / ω = 30P / (π·N_rpm)\nThin-walled closed:  τ = T / (2·t·A_m) ,   φ = (T·L / (4·G·A_m²))·∮(ds/t)',
        note: 'לגל חלול: J = π(D⁴ − d⁴)/32. הספק P [W], מהירות זוויתית ω [rad/s].',
      },
      {
        name: 'העמסה משולבת בגל עגול (כפיפה M + פיתול T + כוח צירי N)',
        formula: 'σ = N/A ± 32M/(πD³) ,   τ_torsion = 16T/(πD³)\nFor N=0, V=0:  σ_vM = (16/πD³)·√(4M² + 3T²) ,   σ_Tr = (32/πD³)·√(M² + T²)',
        note: 'בסיב הקיצוני לכפיפה τ_transverse = 0; בציר הנייטרלי σ_bend = 0 אך τ_V = 4V/(3A) (מלא) מצטרף למאמץ הפיתול.',
      },
      {
        name: 'קריסת עמודים: אוילר, ג׳ונסון וסקנט',
        formula:
          'P_cr = π²·E·I_min / (K·L)² ,   λ = K·L / r_g  (r_g = √(I_min/A)) ,   λ_c = √(2π²E / S_y)\n' +
          'Euler (λ ≥ λ_c): σ_cr = π²E / λ²   |   Johnson (λ < λ_c): σ_cr = S_y − (S_y²/(4π²E))·λ²\n' +
          'Secant (eccentric e): σ_max = (P/A)·[1 + (e·c/r_g²)·sec((K·L/(2r_g))·√(P/(E·A)))]',
        note: 'מקדמי אורך אפקטיבי K: פרק–פרק 1.0 | ריתום–חופשי 2.0 | ריתום–פרק 0.7 | ריתום–ריתום 0.5.',
      },
    ],
  },
  {
    moduleId: 'kinematics',
    order: 3,
    title: '3. קינמטיקה ודינמיקה של חלקיקים ומנגנונים',
    englishSubtitle: 'n-t, Polar/Coriolis, Projectile Motion, Slider-Crank & 4-Bar Linkage',
    keywords: ['קינמטיקה', 'דינמיקה', 'קוריוליס', 'נורמל', 'משיק', 'בליסטי', 'גרר', 'ארכובה', 'בוכנה', 'ארבעה מוטות', 'גראשהוף', 'Coriolis', 'projectile', 'slider-crank', 'Grashof', 'Freudenstein'],
    signConvention: 'נורמל e_n פונה תמיד אל מרכז העקמומיות (a_n ≥ 0); θ חיובית נגד כיוון השעון; משוואת ניוטון ΣF = m·a בכל ציר אורתוגונלי בנפרד.',
    items: [
      {
        name: 'קואורדינטות נורמל–משיק (n-t) ועקמומיות',
        formula: 'v = v·e_t ,   a = v̇·e_t + (v²/ρ)·e_n ,   |a| = √(a_t² + a_n²)\nρ(x) = [1 + (y′)²]^(3/2) / |y″|   ,   ΣF_t = m·v̇ ,   ΣF_n = m·v²/ρ',
        note: 'עבור תנועה בקו ישר ρ → ∞ ולכן a_n = 0.',
      },
      {
        name: 'קואורדינטות פולאריות (r-θ) ותאוצת קוריוליס',
        formula: 'v = ṙ·e_r + (rθ̇)·e_θ\na = (r̈ − rθ̇²)·e_r + (rθ̈ + 2ṙθ̇)·e_θ   [a_Coriolis = 2ṙθ̇·e_θ]',
        note: 'שים לב לסימן המינוס ב-r̈ − rθ̇² (תאוצה צנטריפטלית פנימה) ולמקדם 2 באיבר קוריוליס.',
      },
      {
        name: 'תנועה בליסטית (ואקום + נפילה עם גרר ריבועי)',
        formula: 'Vacuum (y₀=0):  T = 2v₀sinθ / g ,   H = v₀²sin²θ / (2g) ,   R = v₀²sin(2θ) / g\n1D Quad Drag (F_d = k·v²):  v_t = √(mg/k) ,   T_drop = (v_t/g)·arccosh(e^(g·y₀/v_t²))',
        note: 'טווח מרבי בוואקום במישור אופקי מתקבל ב-θ = 45°.',
      },
      {
        name: 'מנגנון ארכובה–בוכנה (Slider-Crank, inline e = 0)',
        formula: 'x_p(θ) = r·cosθ + √(l² − r²sin²θ)   [TDC: l+r , BDC: l−r]\nv_p(θ) = −rω·sinθ · [1 + r·cosθ / √(l² − r²sin²θ)]\na_TDC = −rω²(1 + r/l) ,   a_BDC = +rω²(1 − r/l)   (for ω = const)',
        note: 'תנאי סיבוב מלא של הארכובה: l > r + |e|.',
      },
      {
        name: 'מנגנון 4 מוטות: חוק גראשהוף וזווית תמסורת',
        formula: 'Grashof criterion:  S + L ≤ P + Q   (S = shortest, L = longest)\ncos(μ_min) = (L₃² + L₄² − (L₁ − L₂)²) / (2·L₃·L₄)   [at θ₂ = 0° for crank-rocker]',
        note: 'מומלץ תכנונית 40° ≤ μ ≤ 140° למניעת תקיעה (Locking).',
      },
    ],
  },
  {
    moduleId: 'control',
    order: 4,
    title: '4. מערכות לינאריות ובקרה (Linear Systems & Control)',
    englishSubtitle: 'Transfer Functions, Step Specs, Bode/Nyquist, Routh-Hurwitz, Root Locus & PID',
    keywords: ['בקרה', 'תמסורת', 'מדרגה', 'הגבר', 'בודה', 'נייקוויסט', 'ראות', 'שורשים', 'PID', 'זיגלר', 'Bode', 'Nyquist', 'Routh', 'Root Locus', 'overshoot', 'margin'],
    signConvention: 'משוב יחידה שלילי: T(s) = L(s)/(1 + L(s)); קטבים בחצי המישור השמאלי Re(p) < 0 ⇒ יציבות BIBO אסימפטוטית.',
    items: [
      {
        name: 'מערכת קנונית מסדר שני (תת-מרוסנת 0 < ζ < 1)',
        formula: 'T(s) = ωₙ² / (s² + 2ζωₙs + ωₙ²) ,   ω_d = ωₙ√(1 − ζ²)\nM_p = exp(−πζ/√(1−ζ²)) ,   t_p = π/ω_d ,   t_s(2%) ≈ 4/(ζωₙ) ,   t_r ≈ (π − arccos ζ)/ω_d',
        note: 'עבור מערכת מסדר ראשון K/(τs+1): τ הוא קבוע הזמן (63.2% ב-t=τ), t_s(2%) ≈ 3.91τ.',
      },
      {
        name: 'שגיאת מצב מתמיד (Final Value Theorem, משוב יחידה)',
        formula: 'K_p = lim_{s→0} L(s) ,  e_ss(step) = 1/(1+K_p)  |  K_v = lim_{s→0} sL(s) ,  e_ss(ramp) = 1/K_v',
        note: 'Type 0: e_ss(step) סופית; Type 1: e_ss(step)=0 ו-e_ss(ramp)=1/K_v; Type 2: e_ss(ramp)=0.',
      },
      {
        name: 'עקומי בודה, מרווחי יציבות ונייקוויסט',
        formula: '|G|_dB = 20·log₁₀|G(jω)|   |   Lag 1/(1+τs) at ω=1/τ: −3.01 dB, −45°\nGM_dB = −20·log₁₀|L(jω_pc)|  (∠L = −180°)   |   PM = 180° + ∠L(jω_gc)  (|L| = 1)\nNyquist:  Z = N + P   (N = CW encirclements of −1+0j, P = RHP poles of L)',
        note: 'יציבות בחוג סגור דורשת Z = 0, כלומר N = −P (הקפות נגד כיוון השעון).',
      },
      {
        name: 'ראות׳–הורוויץ ומקום גיאומטרי של השורשים (Root Locus)',
        formula: 'Cubic s³ + a₂s² + a₁s + a₀: stable iff a_i > 0 and a₂·a₁ > a₀\nRoot Locus (n poles, m zeros):  σ_a = (Σp_i − Σz_j)/(n − m) ,  φ_k = (2k+1)·180°/(n − m)',
        note: 'נקודות הסתעפות (Breakaway): dK/ds = 0 ⇔ N′(s)D(s) − N(s)D′(s) = 0.',
      },
      {
        name: 'בקר PID וכוונון זיגלר–ניקולס (Ziegler-Nichols)',
        formula: 'C_PID(s) = K_p + K_i/s + K_d·s\nZN-PID: K_p = 0.60·K_u ,  K_i = 1.20·K_u/T_u ,  K_d = 0.075·K_u·T_u  (T_u = 2π/ω_u)',
        note: 'P: K_p=0.5K_u | PI: K_p=0.45K_u, K_i=0.54K_u/T_u.',
      },
    ],
  },
  {
    moduleId: 'complex',
    order: 5,
    title: '5. אנליזה מרוכבת (Complex Analysis)',
    englishSubtitle: 'Cauchy-Riemann, Conformal Maps, Residues, Contours & Laurent Series',
    keywords: ['מרוכבת', 'קושי', 'רימן', 'קונפורמית', 'ז׳וקובסקי', 'שארית', 'קוטב', 'לורן', 'אינטגרל', 'Cauchy', 'residue', 'Laurent', 'Joukowsky', 'Mobius', 'conformal'],
    signConvention: 'מסלול סגור γ מכוון חיובית נגד כיוון השעון (CCW, W = +1).',
    items: [
      {
        name: 'משוואות קושי–רימן והעתקות קונפורמיות',
        formula: 'f(z) = u(x,y) + i·v(x,y) analytic  ⇒  u_x = v_y ,  u_y = −v_x ,  ∇²u = ∇²v = 0\nLocal scale = |f′(z₀)| ,  Local rotation = arg(f′(z₀)) ,  Area Jacobian J = |f′(z₀)|²',
        note: 'העתקת ז׳וקובסקי: w = z + c²/z מעתיקה |z|=c לקטע [−2c, 2c] ומעגל מוזז לכנף אווירודינמית.',
      },
      {
        name: 'חישוב שאריות (Residues) בקוטב פשוט ובקוטב מסדר m',
        formula: 'Simple pole:   Res(f, z₀) = lim_{z→z₀} (z − z₀)f(z) = P(z₀) / Q′(z₀)\nOrder-m pole:  Res(f, z₀) = [1/(m−1)!] · lim_{z→z₀} d^(m−1)/dz^(m−1) [(z − z₀)^m f(z)]',
        note: 'בנקודה סינגולרית עיקרית (כגון e^(1/z)) קוראים ישירות את המקדם a₋₁ בטור לורן.',
      },
      {
        name: 'משפט השארית של קושי ואינטגרלים ממשיים',
        formula: '∮_γ f(z) dz = 2πi · Σ W(γ, z_k)·Res(f, z_k)\nTrig (a > |b|):  ∫₀^(2π) dθ/(a + b·cosθ) = 2π / √(a² − b²)\nJordan (a>0, ω≥0): ∫_{-∞}^{∞} cos(ωx)/(x² + a²) dx = (π/a)·e^(−ωa)',
        note: 'אינטגרל טריגונומטרי: z = e^(iθ), cosθ = (z+z⁻¹)/2, dθ = dz/(iz).',
      },
      {
        name: 'טורי לורן באזור טבעת r_in < |z − z₀| < r_out',
        formula: 'f(z) = Σ_{n=−∞}^{∞} a_n (z − z₀)^n ,   a_n = (1/(2πi)) ∮_γ f(ζ)/(ζ − z₀)^(n+1) dζ\nGeometric expansion:  1/(1 − q) = Σ_{k=0}^∞ q^k   (|q| < 1)',
        note: 'טור שונה לכל טבעת! ל-|z| > |p| פתח לפי (p/z)^k (חזקות שליליות); ל-|z| < |p| פתח לפי (z/p)^k.',
      },
    ],
  },
  {
    moduleId: 'linalg',
    order: 6,
    title: '6. אלגברה לינארית (Linear Algebra)',
    englishSubtitle: 'RREF, 4 Fundamental Subspaces, Eigen-Decomposition, SVD & 2×2 Geometry',
    keywords: ['מטריצה', 'דירוג', 'גאוס', 'דרגה', 'עצמי', 'לכסון', 'SVD', 'סינגולרי', 'דטרמיננטה', 'RREF', 'eigen', 'rank', 'nullity', 'pseudoinverse'],
    signConvention: 'A ∈ ℝ^(m×n); ערכים סינגולריים מסודרים σ₁ ≥ σ₂ ≥ ... ≥ σ_r > 0.',
    items: [
      {
        name: 'משפט הדרגה והאפסיות וארבעת תתי-המרחבים',
        formula: 'rank(A) + dim N(A) = n   |   dim C(A) = dim C(Aᵀ) = r   |   dim N(Aᵀ) = m − r\nOrthogonality:  C(Aᵀ) ⊥ N(A) in ℝⁿ   ,   C(A) ⊥ N(Aᵀ) in ℝᵐ',
        note: 'למערכת Ax = b קיים פתרון אם ורק אם b ∈ C(A), כלומר rank([A|b]) = rank(A).',
      },
      {
        name: 'ערכים ווקטורים עצמיים והמשפט הספקטרלי',
        formula: 'A·v = λ·v ,   det(A − λI) = 0   |   tr(A) = Σλ_i ,   det(A) = Πλ_i\n2×2: λ² − tr(A)·λ + det(A) = 0   |   Symmetric A=Aᵀ ⇒ λ ∈ ℝ, A = QΛQᵀ (QᵀQ = I)',
        note: 'מטריצה לכסינה אם ורק אם לכל λ מתקיים GM(λ) = AM(λ); אחרת היא פגומה (Defective).',
      },
      {
        name: 'פירוק SVD, אקארט–יאנג והופכית מדומה (Moore-Penrose)',
        formula: 'A = U·Σ·Vᵀ   (UᵀU = I_m, VᵀV = I_n)   |   ||A||₂ = σ₁ ,  ||A||_F = √(Σσ_i²) ,  κ₂(A) = σ₁/σ_r\nEckart-Young: ||A − A_k||_F = √(Σ_{i>k} σ_i²)   |   A⁺ = V·Σ⁺·Uᵀ',
        note: 'למטריצה 2×2: שטח מתעוות פי |det(A)| = σ₁·σ₂; det < 0 הופך אוריינטציה (שיקוף).',
      },
    ],
  },
  {
    moduleId: 'bits',
    order: 7,
    title: '7. אסמבלי, ייצוג סיביות ו-IEEE-754',
    englishSubtitle: 'Two\'s Complement, CPU Flags, IEEE-754 Single/Double, Bases & Bitwise ALU',
    keywords: ['סיביות', 'בינארי', 'משלים', 'גלישה', 'דגלים', 'IEEE', 'נקודה צפה', 'הקס', 'הזזה', 'Twos', 'overflow', 'SAR', 'SHR', 'float', 'endian'],
    signConvention: 'MSB בצד שמאל (bit N−1), LSB בצד ימין (bit 0). ב-x86 Little-Endian הבית הנמוך (LSB) מאוחסן בכתובת הנמוכה.',
    items: [
      {
        name: 'משלים ל-2 (Two\'s Complement) ודגלי גלישה',
        formula: 'x = −b_{N−1}·2^(N−1) + Σ_{i=0}^{N−2} b_i·2^i   ,   Range: [−2^(N−1), 2^(N−1) − 1]\n−x ≡ (~x + 1) mod 2^N   |   Signed Overflow: OF = C_in(MSB) ⊕ C_out(MSB)',
        note: '8-bit: [−128, +127]; 16-bit: [−32768, +32767]. CF מסמן גלישה/שאילה ללא סימן; OF עם סימן.',
      },
      {
        name: 'תקן נקודה צפה IEEE-754 (Single 32-bit & Double 64-bit)',
        formula: 'Normal (0 < E < E_max):  x = (−1)^S · (1 + M/2^p) · 2^(E − Bias)\nSubnormal (E = 0, M≠0): x = (−1)^S · (M/2^p) · 2^(1 − Bias)\nSpecial (E = E_max):    M = 0 ⇒ ±∞   |   M ≠ 0 ⇒ NaN',
        note: 'Single (32-bit): 1/8/23, Bias=127, ε_mach=2⁻²³. Double (64-bit): 1/11/52, Bias=1023, ε_mach=2⁻⁵².',
      },
      {
        name: 'בסיסי ספירה ופעולות סיביות (ALU)',
        formula: '1 Hex digit = 4 bits (Nibble) ,  1 Octal digit = 3 bits\nSHL: ×2^k | SHR (unsigned): 0-fill MSB | SAR (signed): replicate MSB (⌊x/2^k⌋)',
        note: 'שבר 1/b סופי בבסיס 2 רק אם המכנה המצומצם הוא חזקת 2 (לכן 0.1₁₀ = 0.0(0011)₂ מחזורי!).',
      },
    ],
  },
];

/**
 * Filter the formula sheet catalog by selected module IDs and free-text query (Hebrew or English).
 */
export function filterFormulaSheet(sections = FORMULA_SHEET_SECTIONS, { moduleIds = null, query = '' } = {}) {
  const allowedSet = Array.isArray(moduleIds) ? new Set(moduleIds) : null;
  const q = String(query || '').trim().toLowerCase();

  const out = [];
  for (const sec of sections) {
    if (allowedSet && !allowedSet.has(sec.moduleId)) continue;
    if (!q) {
      out.push(sec);
      continue;
    }

    const sectionMatches =
      sec.title.toLowerCase().includes(q) ||
      sec.englishSubtitle.toLowerCase().includes(q) ||
      sec.signConvention.toLowerCase().includes(q) ||
      (sec.keywords || []).some((kw) => kw.toLowerCase().includes(q));

    if (sectionMatches) {
      out.push(sec);
      continue;
    }

    const matchedItems = (sec.items || []).filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.formula.toLowerCase().includes(q) ||
        (it.note && it.note.toLowerCase().includes(q))
    );
    const tableMatches =
      sec.table &&
      (sec.table.caption.toLowerCase().includes(q) ||
        sec.table.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q))));

    if (matchedItems.length > 0 || tableMatches) {
      out.push({
        ...sec,
        items: matchedItems.length > 0 ? matchedItems : sec.items,
      });
    }
  }
  return out;
}

// ============================================================================
// 8. Hebrew Step-by-Step Derivation Builders (for Tab 3)
// ============================================================================

function resolveChoiceLabel(question, rawVal) {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return null;
  if (question && Array.isArray(question.choices)) {
    const hit = question.choices.find((c) => String(c.value) === String(rawVal));
    if (hit && hit.label) return hit.label;
  }
  return String(rawVal);
}

export function buildExamGradingSteps(graded) {
  if (!graded) return [];
  const steps = [];

  const modCountText = graded.moduleIds.length === 1 ? 'מודול אחד' : `${graded.moduleIds.length} מודולים`;
  const totalQText = graded.totalCount === 1 ? 'שאלה אחת' : `${graded.totalCount} שאלות`;
  const correctQText = graded.correctCount === 1 ? 'נענתה נכונה שאלה אחת' : `נענו נכונה ${graded.correctCount} שאלות`;
  const wrongQText = graded.wrongCount === 1 ? 'שגויה אחת' : `${graded.wrongCount} שגויות`;
  const unansQText = graded.unansweredCount === 1 ? 'שאלה אחת ללא מענה' : `${graded.unansweredCount} ללא מענה`;

  steps.push({
    title: 'איסוף תוצאות וחישוב ציון משוקלל',
    explanation: `המבחן (Seed #${graded.seed}) כלל ${totalQText} מתוך ${modCountText}. ${correctQText}, ${wrongQText}, ו-${unansQText}. הערכה: ${graded.grade.label}.`,
    formula: `Score = (Correct / Total) × 100% = (${graded.correctCount} / ${graded.totalCount}) × 100% = ${formatNum(graded.scorePct, { sigFigs: 4 })}%\nGrade: ${graded.grade.code}   |   Pass Gate ≥ ${PASS_THRESHOLD_PCT}%`,
    result: `ציון סופי: ${formatNum(graded.scorePct, { sigFigs: 4 })}% (${graded.grade.label})`,
  });

  steps.push({
    title: 'ניתוח ניצול זמן וקצב פתרון',
    explanation: `מתוך מגבלת זמן של ${formatCountdown(graded.durationSec)}, נוצלו ${formatCountdown(graded.elapsedSec)} (${formatNum(graded.timeUtilizationPct, { sigFigs: 3 })}%)${graded.timedOut ? ' — הזמן הסתיים והמבחן הוגש אוטומטית.' : '.'}`,
    formula: `t_avg = t_elapsed / N = ${Math.round(graded.elapsedSec)} s / ${graded.totalCount} = ${formatNum(graded.avgSecPerQuestion, { sigFigs: 3 })} s/question`,
    result: `ממוצע לשאלה: ${formatNum(graded.avgSecPerQuestion, { sigFigs: 3 })} שניות`,
  });

  const modSummaryLines = graded.perModuleList
    .map((pm) => {
      const enTitle = (EXAM_MODULE_META[pm.moduleId] && EXAM_MODULE_META[pm.moduleId].englishTitle) || pm.moduleId;
      return `0${pm.order} ${enTitle}: ${pm.correct}/${pm.total} (${formatNum(pm.accuracyPct, { sigFigs: 3 })}%)`;
    })
    .join('\n');
  const modSummaryHe = graded.perModuleList
    .map((pm) => `0${pm.order} ${pm.shortTitle} (${pm.correct}/${pm.total})`)
    .join(' • ');
  steps.push({
    title: 'פילוח דיוק לפי מודול ואיתור פערי ידע',
    explanation: graded.weakestModules.length > 0
      ? `פילוח מודולים: ${modSummaryHe}. הנושאים המומלצים ביותר לחזרה: ${graded.weakestModules.map((m) => m.title).join(', ')}.`
      : `פילוח מודולים: ${modSummaryHe}. שליטה מלאה (100%) בכל המודולים שנבחנו!`,
    formula: modSummaryLines,
  });

  // Add per-question verification check steps (highlighting tolerance band or resolved choice labels)
  for (const r of graded.results) {
    const statusHeb =
      r.status === 'correct'
        ? 'נכון ✓'
        : r.status === 'unanswered'
          ? 'לא נענה —'
          : r.status === 'invalid'
            ? 'קלט לא תקין ✗'
            : 'שגוי ✗';
    const q = r.question;
    const firstHint = q.steps && q.steps.length > 0 ? q.steps[q.steps.length - 1].formula : q.formulaHint;
    let explanationLine = q.prompt;
    let formulaLine = '';

    if (q.type === 'choice') {
      const userLabel = resolveChoiceLabel(q, r.userRaw);
      const expectedLabel = resolveChoiceLabel(q, r.expectedAnswer) || String(r.expectedAnswer);
      explanationLine = `${q.prompt}\nתשובתך: ${userLabel || 'ללא תשובה'} | תשובה נכונה: ${expectedLabel}`;
      const choiceLabelsAreLtr = !hasHebrew(userLabel || '') && !hasHebrew(expectedLabel);
      if (choiceLabelsAreLtr) {
        formulaLine = `User = ${userLabel || '(empty)'}   |   Expected = ${expectedLabel}`;
        if (firstHint) formulaLine = `${formulaLine}\nKey formula: ${firstHint}`;
      } else {
        formulaLine = firstHint || '';
      }
    } else {
      const uStr = r.userValue !== null ? formatNum(r.userValue, { sigFigs: 5 }) : '(none)';
      const eStr = formatNum(r.expectedAnswer, { sigFigs: 5 });
      const errStr = r.absError !== null ? formatNum(r.absError, { sigFigs: 3 }) : '—';
      const tolStr = r.toleranceBound !== null ? formatNum(r.toleranceBound, { sigFigs: 3 }) : '—';
      const unitLtr = q.unit && !hasHebrew(q.unit) ? ` ${q.unit}` : '';
      formulaLine = `x_user = ${uStr} ,  x_exact = ${eStr}${unitLtr}\n|x − x*| = ${errStr}   ≤?   Tol = ${tolStr}`;
      if (firstHint) formulaLine = `${formulaLine}\nKey formula: ${firstHint}`;
    }

    steps.push({
      title: `שאלה ${r.questionNumber} (${r.moduleShortTitle}) — ${statusHeb}`,
      explanation: explanationLine,
      formula: formulaLine || undefined,
      result: statusHeb,
    });
  }

  return steps;
}

export function buildAnalyticsSteps(analytics) {
  if (!analytics) return [];
  const { practice, exams, readinessIndex, readinessGrade } = analytics;
  const steps = [];

  const solvedText = practice.totalSolved === 1 ? 'נפתרה שאלה אחת' : `נפתרו ${practice.totalSolved} שאלות`;
  const visitedText = practice.visitedCount === 1 ? 'במודול אחד' : `ב-${practice.visitedCount} מודולים`;
  steps.push({
    title: 'חישוב שליטה בתרגול (Practice Mastery) וכיסוי מודולים',
    explanation: `מתוך ${practice.totalAvailable} שאלות תרגול זמינות ב-${practice.moduleCount} המודולים, ${solvedText} וביקרת ${visitedText}.`,
    formula: `M_practice = (${practice.totalSolved} / ${practice.totalAvailable}) × 100% = ${formatNum(practice.practicePct, { sigFigs: 4 })}%\nC_coverage = (${practice.visitedCount} / ${practice.moduleCount}) × 100% = ${formatNum(practice.coveragePct, { sigFigs: 4 })}%`,
    result: `תרגול: ${formatNum(practice.practicePct, { sigFigs: 3 })}%`,
  });

  const attemptText = exams.attemptCount === 1 ? 'בוצע מבחן מתוזמן אחד' : `בוצעו ${exams.attemptCount} מבחנים מתוזמנים`;
  steps.push({
    title: 'מדדים סטטיסטיים על היסטוריית המבחנים',
    explanation: exams.attemptCount > 0
      ? `${attemptText}. ציון שיא: ${formatNum(exams.bestScore, { sigFigs: 4 })}%, חציון: ${formatNum(exams.medianScore, { sigFigs: 4 })}%, אחוז מעבר: ${formatNum(exams.passRatePct, { sigFigs: 3 })}%.`
      : 'טרם בוצעו מבחנים מתוזמנים — בצע לפחות מבחן אחד כדי לחשב ממוצע, סטיית תקן ומגמת שיפור.',
    formula: exams.attemptCount > 0
      ? `μ = (1/n)·Σs_i = ${formatNum(exams.meanScore, { sigFigs: 4 })}%   |   M_recent(≤5) = ${formatNum(exams.recentMeanScore, { sigFigs: 4 })}%\nσ_pop = ${formatNum(exams.stdDevPop, { sigFigs: 3 })}%   |   s_sample = ${formatNum(exams.stdDevSample, { sigFigs: 3 })}%`
      : 'μ = 0% ,  M_recent = 0%  (n = 0)',
    result: exams.attemptCount > 0 ? `ממוצע אחרונים: ${formatNum(exams.recentMeanScore, { sigFigs: 4 })}%` : 'אין מבחנים עדיין',
  });

  steps.push({
    title: 'אמידת מגמת השיפור ברגרסיה לינארית (OLS)',
    explanation: exams.trend.valid
      ? `שיפוע קו המגמה הוא ${exams.trend.slope >= 0 ? '+' : ''}${formatNum(exams.trend.slope, { sigFigs: 3 })} נקודות למבחן (מקדם הסבר R² = ${formatNum(exams.trend.rSquared, { sigFigs: 3 })}).`
      : 'נדרשים לפחות 2 מבחנים לחישוב שיפוע קו מגמה ברגרסיה לינארית.',
    formula: exams.trend.valid
      ? `slope = Σ(t_i − t̄)(y_i − ȳ) / Σ(t_i − t̄)² = ${formatNum(exams.trend.slope, { sigFigs: 4 })} pts/attempt\nŷ(t) = ${formatNum(exams.trend.intercept, { sigFigs: 4 })} + (${formatNum(exams.trend.slope, { sigFigs: 4 })})·t`
      : 'slope = Σ(t_i − t̄)(y_i − ȳ) / Σ(t_i − t̄)²   (n ≥ 2 required)',
  });

  steps.push({
    title: 'חישוב מדד המוכנות הכולל למבחן (Readiness Index)',
    explanation: `מדד המוכנות משקלל 45% השלמת תרגול, 40% ממוצע המבחנים האחרונים ו-15% כיסוי רוחבי של המודולים. רמת מוכנות: ${readinessGrade.label}.`,
    formula: `R = 0.45·(${formatNum(practice.practicePct, { sigFigs: 4 })}) + 0.40·(${formatNum(exams.recentMeanScore, { sigFigs: 4 })}) + 0.15·(${formatNum(practice.coveragePct, { sigFigs: 4 })})\nR = ${formatNum(readinessIndex, { sigFigs: 4 })} / 100`,
    result: `מדד מוכנות: ${formatNum(readinessIndex, { sigFigs: 3 })}/100 (${readinessGrade.label})`,
  });

  return steps;
}
