/**
 * Interactive & Printable A4 Formula Sheet covering all 7 MechLab engineering modules.
 * Includes screen-only search, module filtering, compact 2-column A4 mode,
 * schematic toggle, and direct `window.print()` trigger.
 */

import {
  EXAM_MODULE_IDS,
  EXAM_MODULE_META,
  FORMULA_SHEET_SECTIONS,
  filterFormulaSheet,
} from '../../core/exam.js';
import { h, clear, mathBlock, bidiNodes, hasHebrew } from '../../ui/dom.js';
import { renderFormulaMiniDiagram } from './schematic.js';

export function renderFormulaSheetView(host, sheetState) {
  const wrap = h('div', { className: 'ml-exam-sheet-wrap' });

  const toolbar = h('div', { className: 'ml-card ml-no-print ml-exam-sheet-toolbar' });
  const sheetContainer = h('div', {});

  function renderSheetContent() {
    clear(sheetContainer);

    const activeIds = EXAM_MODULE_IDS.filter((id) => sheetState.selectedModules.has(id));
    const filtered = filterFormulaSheet(FORMULA_SHEET_SECTIONS, {
      moduleIds: activeIds,
      query: sheetState.query,
    });

    const sheet = h('section', {
      className: `ml-formula-sheet${sheetState.compact ? ' is-compact' : ''}`,
      'aria-label': 'דף נוסחאות להדפסה — MechLab',
    });

    // Crisp print + screen sheet header
    sheet.appendChild(
      h('header', { className: 'ml-formula-sheet-header' }, [
        h('div', {}, [
          h('h2', { style: { marginBottom: '0.15rem' } }, bidiNodes('MechLab — דף נוסחאות מרוכז להנדסת מכונות')),
          h(
            'div',
            { className: 'ml-formula-sheet-sub', role: 'status', 'aria-live': 'polite' },
            bidiNodes(`מודולים כלולים: ${filtered.length} מתוך 7 | מערכת יחידות SI תקנית | עזר A4 לעבודה לא מקוונת`)
          ),
        ]),
        h('span', { className: 'ml-badge ml-badge-accent ml-no-print' }, bidiNodes('מוכן להדפסת A4')),
      ])
    );

    if (filtered.length === 0) {
      sheet.appendChild(
        h('div', { className: 'ml-card', style: { textAlign: 'center', padding: '2rem' } }, [
          h('p', { style: { marginBottom: '0.75rem' } }, 'לא נמצאו נוסחאות התואמות לסינון או לחיפוש הנוכחי.'),
          h(
            'button',
            {
              type: 'button',
              className: 'ml-btn ml-no-print',
              onClick: () => {
                sheetState.query = '';
                sheetState.selectedModules = new Set(EXAM_MODULE_IDS);
                renderToolbar();
                renderSheetContent();
              },
            },
            'איפוס סינון'
          ),
        ])
      );
      sheetContainer.appendChild(sheet);
      return;
    }

    const grid = h('div', { className: 'ml-formula-grid' });

    for (const sec of filtered) {
      const card = h('article', { className: 'ml-formula-section' });

      card.appendChild(
        h('div', { className: 'ml-formula-sec-head' }, [
          h('div', {}, [
            h('h3', { className: 'ml-formula-sec-title' }, bidiNodes(sec.title)),
            h('div', { className: 'ml-formula-sec-en ltr', dir: 'ltr' }, sec.englishSubtitle),
          ]),
          h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, `0${sec.order}`),
        ])
      );

      card.appendChild(
        h('div', { className: 'ml-formula-sign' }, [
          h('strong', {}, 'מוסכמת סימנים: '),
          ...bidiNodes(sec.signConvention),
        ])
      );

      if (sheetState.showDiagrams) {
        card.appendChild(
          h('div', { className: 'ml-formula-diagram' }, [renderFormulaMiniDiagram(sec.moduleId)])
        );
      }

      for (const item of sec.items) {
        card.appendChild(
          h('div', { className: 'ml-formula-item' }, [
            h('div', { className: 'ml-formula-item-name' }, bidiNodes(item.name)),
            mathBlock(item.formula),
            item.note ? h('div', { className: 'ml-formula-item-note' }, bidiNodes(item.note)) : null,
          ])
        );
      }

      if (sec.table) {
        card.appendChild(
          h('div', { className: 'ml-formula-table-wrap' }, [
            h('div', { className: 'ml-formula-item-name', style: { marginBottom: '0.25rem' } }, bidiNodes(sec.table.caption)),
            h('table', { className: 'ml-table ml-formula-table' }, [
              h('thead', {}, [
                h('tr', {}, sec.table.headers.map((th) => h('th', { scope: 'col' }, bidiNodes(th)))),
              ]),
              h(
                'tbody',
                {},
                sec.table.rows.map((row) =>
                  h(
                    'tr',
                    {},
                    row.map((cell, ci) =>
                      ci > 0 && !hasHebrew(cell)
                        ? h('td', { className: 'ltr num', dir: 'ltr' }, cell)
                        : h('td', {}, bidiNodes(cell))
                    )
                  )
                )
              ),
            ]),
          ])
        );
      }

      grid.appendChild(card);
    }

    sheet.appendChild(grid);
    sheetContainer.appendChild(sheet);
  }

  function renderToolbar() {
    clear(toolbar);

    const searchInput = h('input', {
      type: 'search',
      className: 'ml-input ml-exam-search-input',
      value: sheetState.query,
      placeholder: 'חפש נוסחה, מושג או סמל (למשל: Mohr, קוריוליס, SVD, IEEE, בודה)...',
      'aria-label': 'חיפוש בדף הנוסחאות',
      onInput: (e) => {
        sheetState.query = e.target.value;
        renderSheetContent();
      },
    });

    const topRow = h('div', { className: 'ml-exam-sheet-toprow' }, [
      searchInput,
      h('div', { className: 'ml-exam-sheet-actions' }, [
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-exam-toggle-btn${sheetState.compact ? ' is-active' : ''}`,
            'aria-pressed': sheetState.compact ? 'true' : 'false',
            onClick: () => {
              sheetState.compact = !sheetState.compact;
              renderToolbar();
              renderSheetContent();
            },
          },
          bidiNodes(sheetState.compact ? 'פריסה: A4 דחוסה (2 עמודות)' : 'פריסה: מפורטת (עמודה)')
        ),
        h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-exam-toggle-btn${sheetState.showDiagrams ? ' is-active' : ''}`,
            'aria-pressed': sheetState.showDiagrams ? 'true' : 'false',
            onClick: () => {
              sheetState.showDiagrams = !sheetState.showDiagrams;
              renderToolbar();
              renderSheetContent();
            },
          },
          sheetState.showDiagrams ? 'תרשימים: מוצגים' : 'תרשימים: מוסתרים'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ml-btn ml-btn-primary ml-exam-print-btn',
            onClick: () => {
              if (typeof window !== 'undefined' && typeof window.print === 'function') {
                window.print();
              }
            },
          },
          bidiNodes('הדפס / שמור PDF (A4)')
        ),
      ]),
    ]);

    const allSelected = sheetState.selectedModules.size === EXAM_MODULE_IDS.length;
    const chipRow = h('div', { className: 'ml-exam-mod-chips', role: 'group', 'aria-label': 'סינון מודולים בדף הנוסחאות' }, [
      h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-exam-chip${allSelected ? ' is-active' : ''}`,
          'aria-pressed': allSelected ? 'true' : 'false',
          onClick: () => {
            sheetState.selectedModules = new Set(EXAM_MODULE_IDS);
            renderToolbar();
            renderSheetContent();
          },
        },
        bidiNodes('הכל (7)')
      ),
      ...EXAM_MODULE_IDS.map((id) => {
        const meta = EXAM_MODULE_META[id];
        const active = sheetState.selectedModules.has(id);
        return h(
          'button',
          {
            type: 'button',
            className: `ml-btn ml-exam-chip${active ? ' is-active' : ''}`,
            'aria-pressed': active ? 'true' : 'false',
            onClick: () => {
              if (sheetState.selectedModules.has(id)) {
                if (sheetState.selectedModules.size > 1) sheetState.selectedModules.delete(id);
              } else {
                sheetState.selectedModules.add(id);
              }
              renderToolbar();
              renderSheetContent();
            },
          },
          bidiNodes(`0${meta.order} ${meta.shortTitle}`)
        );
      }),
    ]);

    toolbar.appendChild(topRow);
    toolbar.appendChild(chipRow);
  }

  renderToolbar();
  renderSheetContent();

  wrap.appendChild(toolbar);
  wrap.appendChild(sheetContainer);
  host.appendChild(wrap);
}
