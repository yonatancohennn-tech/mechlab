/**
 * Main RTL App Shell: top bar, collapsible mobile sidebar drawer,
 * theme switcher, progress meter, and clean view mount/unmount lifecycle.
 */

import { h, clear, bidiNodes } from '../ui/dom.js';
import { getTheme, toggleTheme } from './theme.js';
import { storage } from './storage.js';
import { MODULES, getModuleById } from '../modules/registry.js';
import { mountHome } from '../modules/home.js';

export function createAppShell(rootEl) {
  let activeCleanup = null;
  let drawerOpen = false;

  const navLinks = new Map();

  const themeBtn = h(
    'button',
    {
      type: 'button',
      className: 'ml-btn',
      'aria-label': 'החלף ערכת צבעים (בהיר/כהה)',
      onClick: () => {
        const next = toggleTheme();
        updateThemeButton(next);
      },
    },
    ''
  );

  function updateThemeButton(theme) {
    clear(themeBtn);
    const isDark = theme === 'dark';
    themeBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    themeBtn.setAttribute('aria-label', isDark ? 'עבור למצב בהיר' : 'עבור למצב כהה');
    themeBtn.appendChild(h('span', { 'aria-hidden': 'true' }, isDark ? '☀' : '☾'));
    themeBtn.appendChild(h('span', { className: 'ml-btn-label' }, isDark ? 'מצב בהיר' : 'מצב כהה'));
  }
  updateThemeButton(getTheme());

  const menuBtn = h(
    'button',
    {
      type: 'button',
      className: 'ml-btn ml-menu-btn',
      'aria-expanded': 'false',
      'aria-controls': 'ml-sidebar',
      'aria-label': 'פתח תפריט ניווט',
      onClick: () => setDrawer(!drawerOpen),
    },
    [h('span', { 'aria-hidden': 'true' }, '☰'), ' תפריט']
  );

  const topbar = h('header', { className: 'ml-topbar' }, [
    h('div', { className: 'ml-topbar-start' }, [
      menuBtn,
      h('a', { href: '#/home', className: 'ml-brand' }, [
        h('span', { className: 'ml-brand-mark', 'aria-hidden': 'true' }, 'ML'),
        h('span', { className: 'ml-brand-text' }, [
          h('span', { className: 'ltr', dir: 'ltr' }, 'MechLab'),
          ' ',
          h('span', { className: 'ml-brand-sub' }, 'מעבדת הנדסת מכונות'),
        ]),
      ]),
    ]),
    h('div', { className: 'ml-topbar-end' }, [
      h(
        'button',
        {
          type: 'button',
          className: 'ml-btn ml-btn-ghost ml-topbar-print ml-no-print',
          onClick: () => window.print(),
          'aria-label': 'הדפס עמוד נוכחי',
        },
        'הדפסה'
      ),
      themeBtn,
    ]),
  ]);

  const homeLink = h('a', { href: '#/home', className: 'ml-nav-link', onClick: () => setDrawer(false) }, [
    h('span', {}, 'דף הבית וסקירה'),
    h('span', { className: 'ml-nav-num', 'aria-hidden': 'true' }, '⌂'),
  ]);
  navLinks.set('home', homeLink);

  const modList = h('ul', { className: 'ml-nav-list' });
  for (const mod of MODULES) {
    const link = h('a', { href: `#/${mod.id}`, className: 'ml-nav-link', onClick: () => setDrawer(false) }, [
      h('span', {}, bidiNodes(mod.shortTitle)),
      h('span', { className: 'ml-nav-num ltr', dir: 'ltr', 'aria-hidden': 'true' }, `0${mod.order}`),
    ]);
    navLinks.set(mod.id, link);
    modList.appendChild(h('li', {}, link));
  }

  const drawerCloseBtn = h(
    'button',
    {
      type: 'button',
      className: 'ml-btn ml-btn-ghost ml-drawer-close',
      'aria-label': 'סגור תפריט ניווט',
      onClick: () => setDrawer(false, true),
    },
    [h('span', { 'aria-hidden': 'true' }, '✕'), ' סגור']
  );

  const sidebar = h('aside', { id: 'ml-sidebar', className: 'ml-sidebar', 'aria-label': 'סרגל ניווט' }, [
    h('div', { className: 'ml-sidebar-mobile-head' }, [
      h('span', { className: 'ml-nav-heading', style: { margin: 0, paddingInline: 0 } }, 'ניווט'),
      drawerCloseBtn,
    ]),
    h('nav', { 'aria-label': 'ניווט מודולים' }, [
      h('ul', { className: 'ml-nav-list' }, [h('li', {}, homeLink)]),
      h('div', { className: 'ml-nav-heading' }, 'מודולי לימוד'),
      modList,
    ]),
  ]);

  const backdrop = h('div', {
    className: 'ml-backdrop',
    'aria-hidden': 'true',
    onClick: () => setDrawer(false, true),
  });
  const main = h('main', { id: 'main-content', className: 'ml-main', tabIndex: -1 });
  const routeAnnouncer = h('div', { className: 'sr-only', role: 'status', 'aria-live': 'polite' });

  const skipLink = h(
    'a',
    {
      href: '#main-content',
      className: 'skip-link',
      onClick: (e) => {
        e.preventDefault();
        if (typeof main.focus === 'function') main.focus();
      },
    },
    'דלג לתוכן הראשי'
  );

  const shell = h('div', { className: 'ml-shell' }, [
    skipLink,
    routeAnnouncer,
    topbar,
    sidebar,
    backdrop,
    main,
  ]);

  const drawerFocusables = [drawerCloseBtn, homeLink, ...MODULES.map((m) => navLinks.get(m.id))];

  function setDrawer(open, restoreFocus = false) {
    drawerOpen = open;
    shell.classList.toggle('is-drawer-open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? 'סגור תפריט ניווט' : 'פתח תפריט ניווט');
    if (open) {
      sidebar.setAttribute('role', 'dialog');
      sidebar.setAttribute('aria-modal', 'true');
      main.setAttribute('aria-hidden', 'true');
      if (document.body && document.body.style) document.body.style.overflow = 'hidden';
      if (typeof homeLink.focus === 'function') homeLink.focus();
    } else {
      sidebar.removeAttribute('role');
      sidebar.removeAttribute('aria-modal');
      main.removeAttribute('aria-hidden');
      if (document.body && document.body.style) document.body.style.overflow = '';
      if (restoreFocus && typeof menuBtn.focus === 'function') menuBtn.focus();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (!drawerOpen) return;
    if (e.key === 'Escape') {
      setDrawer(false, true);
      return;
    }
    if (e.key === 'Tab' && drawerFocusables.length > 0) {
      const first = drawerFocusables[0];
      const last = drawerFocusables[drawerFocusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        if (typeof last.focus === 'function') last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        if (typeof first.focus === 'function') first.focus();
      }
    }
  });

  clear(rootEl);
  rootEl.appendChild(shell);

  function renderRoute({ route, tab }) {
    if (drawerOpen) setDrawer(false);

    if (typeof activeCleanup === 'function') {
      activeCleanup();
      activeCleanup = null;
    }
    clear(main);

    const mod = route === 'home' ? null : getModuleById(route);
    const activeKey = mod ? mod.id : 'home';

    for (const [key, link] of navLinks.entries()) {
      if (key === activeKey) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    if (mod) {
      storage.markVisited(mod.id);
      document.title = `${mod.title} — MechLab`;
      routeAnnouncer.textContent = `נטען מודול: ${mod.title}`;
      activeCleanup = mod.mount(main, { initialTab: tab, storage }) || null;
    } else {
      document.title = 'MechLab — מעבדת הנדסת מכונות';
      routeAnnouncer.textContent = 'נטען דף הבית';
      activeCleanup = mountHome(main, { modules: MODULES, storage }) || null;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  return { renderRoute };
}
