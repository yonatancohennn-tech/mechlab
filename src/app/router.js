/**
 * Offline-safe hash router (`#/home`, `#/beams`, ...) that works cleanly on file://.
 */

export function parseRoute(hashStr = window.location.hash) {
  const cleaned = (hashStr || '').replace(/^#\/?/, '').trim();
  if (!cleaned) return { route: 'home', tab: null };
  const [route, tab] = cleaned.split('/');
  return { route: route || 'home', tab: tab || null };
}

export function navigateTo(route, tab = null) {
  const target = tab ? `#/${route}/${tab}` : `#/${route}`;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

export function startRouter(onRoute) {
  const dispatch = () => {
    const raw = (window.location.hash || '').trim();
    // Ignore in-page accessibility anchor jumps (e.g. skip-link `#main-content`)
    if (raw === '#main-content') return;
    onRoute(parseRoute(raw));
  };
  window.addEventListener('hashchange', dispatch);
  dispatch();
  return () => window.removeEventListener('hashchange', dispatch);
}
