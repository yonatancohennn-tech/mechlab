/**
 * MechLab browser entrypoint.
 * Bundled by `scripts/build.mjs` into `dist/app.bundle.js` (classic IIFE script)
 * so opening `index.html` over `file://` works completely offline.
 */

import { initTheme } from './theme.js';
import { createAppShell } from './shell.js';
import { startRouter } from './router.js';

function bootstrap() {
  initTheme();
  const root = document.getElementById('app');
  if (!root) return;
  const shell = createAppShell(root);
  startRouter((routeInfo) => shell.renderRoute(routeInfo));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
