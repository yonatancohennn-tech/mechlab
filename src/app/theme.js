/**
 * Light / dark theme controller with system preference detection and
 * live plot re-render notification (`mechlab:theme-change`).
 */

import { storage } from './storage.js';

export function getTheme() {
  return document.documentElement.getAttribute('data-theme') || 'light';
}

export function applyTheme(theme, persist = true) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', normalized);
  if (persist) storage.setTheme(normalized);
  window.dispatchEvent(new CustomEvent('mechlab:theme-change', { detail: { theme: normalized } }));
  return normalized;
}

export function initTheme() {
  const saved = storage.getTheme();
  if (saved === 'light' || saved === 'dark') {
    return applyTheme(saved, false);
  }
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return applyTheme(prefersDark ? 'dark' : 'light', false);
}

export function toggleTheme() {
  return applyTheme(getTheme() === 'dark' ? 'light' : 'dark', true);
}
