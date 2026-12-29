/**
 * Offline localStorage state manager with safe in-memory fallback
 * (guards against strict file:// privacy modes where localStorage may throw).
 */

const STORAGE_KEY = 'mechlab_state_v1';

const DEFAULT_STATE = {
  theme: null, // 'light' | 'dark' | null (auto)
  progress: {}, // { [moduleId]: { visited: boolean, solved: number, total: number, updatedAt: number } }
  examHistory: [], // [{ date, score, total, durationSec }]
};

let memoryFallback = null;

function readRaw() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredCopy(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredCopy(DEFAULT_STATE),
      ...parsed,
      progress: { ...(parsed.progress || {}) },
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
    };
  } catch {
    if (!memoryFallback) memoryFallback = structuredCopy(DEFAULT_STATE);
    return structuredCopy(memoryFallback);
  }
}

function writeRaw(state) {
  memoryFallback = structuredCopy(state);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Graceful degradation: state stays persisted in memory for the current session
  }
}

function structuredCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export const storage = {
  getState() {
    return readRaw();
  },

  getTheme() {
    return readRaw().theme;
  },

  setTheme(theme) {
    const s = readRaw();
    s.theme = theme;
    writeRaw(s);
  },

  markVisited(moduleId) {
    const s = readRaw();
    const cur = s.progress[moduleId] || { visited: false, solved: 0, total: 10 };
    s.progress[moduleId] = { ...cur, visited: true, updatedAt: Date.now() };
    writeRaw(s);
  },

  recordPracticeSolved(moduleId, solved, total) {
    const s = readRaw();
    const cur = s.progress[moduleId] || { visited: true, solved: 0, total };
    s.progress[moduleId] = {
      visited: true,
      solved: Math.max(cur.solved || 0, solved),
      total,
      updatedAt: Date.now(),
    };
    writeRaw(s);
  },

  addExamAttempt(attempt) {
    const s = readRaw();
    s.examHistory.unshift({ ...attempt, date: Number.isFinite(attempt.date) ? attempt.date : Date.now() });
    s.examHistory = s.examHistory.slice(0, 25);
    writeRaw(s);
  },

  replaceProgressData({ progress, examHistory }) {
    const s = readRaw();
    if (progress && typeof progress === 'object') {
      s.progress = { ...progress };
    }
    if (Array.isArray(examHistory)) {
      s.examHistory = examHistory.slice(0, 25);
    }
    writeRaw(s);
  },

  clearExamHistory() {
    const s = readRaw();
    s.examHistory = [];
    writeRaw(s);
  },

  resetProgress() {
    const s = readRaw();
    s.progress = {};
    s.examHistory = [];
    writeRaw(s);
  },
};
