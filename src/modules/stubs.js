/**
 * Standardized 4-tab module scaffold used until each individual engineering
 * module replaces its stub with its full interactive solver, theory, and
 * 8+ generated practice problems.
 */

import { h, clear, mathBlock, bidiNodes } from '../ui/dom.js';
import { createTabBar, createStepsView } from '../ui/components.js';

export function createModuleStubMount(spec) {
  return function mountStub(container, { initialTab = 'theory' }) {
    const tabs = [
      { id: 'theory', label: 'תיאוריה וגזירה' },
      { id: 'solver', label: 'מעבדה אינטראקטיבית' },
      { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
      { id: 'practice', label: 'תרגול (8+ שאלות)' },
    ];
    let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'theory';
    const panelId = `stub-${spec.id}-tabpanel`;
    const tabPrefix = `stub-${spec.id}-tab`;

    const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
      h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
        h('div', {}, [
          h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, bidiNodes(`מודול 0${spec.order}`)),
          h('h1', { style: { marginBottom: '0.2rem' } }, bidiNodes(spec.title)),
        ]),
        h('span', { className: 'ml-badge ml-badge-warning' }, 'שלד ארכיטקטורה מוכן'),
      ]),
      h('p', { style: { marginBottom: 0 } }, bidiNodes(spec.summary)),
    ]);

    const body = h('div', { id: panelId, role: 'tabpanel', 'aria-labelledby': `${tabPrefix}-${activeTab}` });

    function renderTab(tabId) {
      activeTab = tabId;
      body.setAttribute('aria-labelledby', `${tabPrefix}-${tabId}`);
      clear(body);

      if (tabId === 'theory') {
        body.appendChild(
          h('div', { className: 'ml-card' }, [
            h('h2', {}, 'נושאי הליבה והמשוואות במודול'),
            h(
              'ul',
              { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)' } },
              spec.topics.map((t) => h('li', { style: { marginBottom: '0.35rem' } }, t))
            ),
            h('h3', { style: { marginTop: '1rem' } }, 'משוואות מפתח'),
            ...spec.formulas.map((f) => mathBlock(f)),
          ])
        );
      } else if (tabId === 'solver') {
        body.appendChild(
          h('div', { className: 'ml-card' }, [
            h('h2', {}, 'פותר אינטראקטיבי וגרפים (Canvas / SVG)'),
            h(
              'p',
              {},
              'המודול מוכן לחיבור ישיר למנוע הנומרי (src/core) ולספריית הגרפים (src/plot) בממשק הדו-עמודי של MechLab.'
            ),
            h('div', { className: 'ml-badge ml-badge-accent ltr' }, `src/modules/${spec.id}/index.js`),
          ])
        );
      } else if (tabId === 'steps') {
        body.appendChild(
          createStepsView([
            {
              title: 'הגדרת נתוני הבעיה ויחידות SI',
              explanation: 'קריאת פרמטרים מהמשתמש ונרמול ליחידות SI תקניות באמצעות src/core/units.js.',
            },
            {
              title: 'הצבה בנוסחאות האנליטיות והנומריות',
              explanation: 'חישוב טהור ב-src/core עם תיעוד תוצאות ביניים להצגה בעברית.',
              formula: spec.formulas[0],
            },
            {
              title: 'בדיקת שפיות ואימות מול מקרה ייחוס',
              explanation: 'כל פותר נבדק ב-node --test מול פתרון אנליטי עצמאי ומתועד ב-docs/VALIDATION.md.',
            },
          ])
        );
      } else {
        body.appendChild(
          h('div', { className: 'ml-card' }, [
            h('h2', {}, 'בנק תרגול מודולרי (8+ שאלות מיוצרות)'),
            h(
              'p',
              {},
              'מנגנון הבדיקה האוטומטית (createPracticeRunner) והמחולל הדטרמיניסטי (src/core/prng.js) כבר זמינים ומוכנים לקבל את מחולל השאלות של המודול.'
            ),
          ])
        );
      }
    }

    const tabBar = createTabBar(tabs, activeTab, renderTab, {
      idPrefix: tabPrefix,
      panelId,
      ariaLabel: `לשוניות מודול ${spec.title}`,
    });
    container.appendChild(header);
    container.appendChild(tabBar.element);
    container.appendChild(body);
    renderTab(activeTab);

    return () => {};
  };
}
