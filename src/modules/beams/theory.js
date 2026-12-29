/**
 * Hebrew Theory & Derivation tab for Module 1 (Beams — קורות וכפיפה).
 * Includes differential element SVG diagram, full Euler-Bernoulli derivation,
 * Macaulay singularity functions, boundary conditions, and closed-form reference table.
 */

import { h, mathInline, mathBlock, bidiNodes, lri } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

/**
 * Crisp inline SVG showing an infinitesimal beam slice dx with positive sign conventions:
 * downward q(x), upward V on left face / downward V+dV on right face,
 * CW moment M on left face / CCW moment M+dM on right face (sagging positive).
 */
function buildDifferentialElementSvg() {
  const w = 520;
  const hgt = 216;
  const svg = createSvg(w, hgt, { 'aria-label': 'אלמנט קורה דיפרנציאלי dx ומוסכמת סימנים חיובית' });

  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const bx = 175;
  const by = 82;
  const bw = 170;
  const bh = 46;

  // Distributed load q(x) above slice
  svg.appendChild(
    svgEl('rect', {
      x: bx,
      y: 34,
      width: bw,
      height: 44,
      fill: 'var(--series-1)',
      'fill-opacity': 0.14,
      stroke: 'var(--series-1)',
      'stroke-width': 1.4,
    })
  );
  for (let i = 0; i < 6; i++) {
    const ax = bx + 10 + (i * (bw - 20)) / 5;
    svg.appendChild(drawArrow(ax, 38, ax, by - 4, { color: 'var(--series-1)', strokeWidth: 1.4, headSize: 6 }));
  }
  svg.appendChild(
    svgEl('text', { x: bx + bw / 2, y: 24, fill: 'var(--series-1)', 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['q(x) [N/m] ↓'])
  );

  // Differential slice dx
  svg.appendChild(
    svgEl('rect', {
      x: bx,
      y: by,
      width: bw,
      height: bh,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2.2,
    })
  );
  svg.appendChild(
    svgEl('line', { x1: bx, y1: by + bh / 2, x2: bx + bw, y2: by + bh / 2, stroke: 'var(--plot-zero)', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 })
  );
  svg.appendChild(
    svgEl('text', { x: bx + bw / 2, y: by + bh / 2 + 5, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['dx'])
  );

  // Left face: V upward (+), M clockwise (sagging)
  svg.appendChild(drawArrow(bx - 16, by + bh + 10, bx - 16, by - 10, { color: 'var(--series-2)', strokeWidth: 2.2, headSize: 7 }));
  svg.appendChild(
    svgEl('text', { x: bx - 30, y: by + bh / 2 + 4, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['V'])
  );
  // Left CW curved moment arrow
  svg.appendChild(
    svgEl('path', {
      d: `M ${bx - 56} ${by + bh - 2} A 22 22 0 0 1 ${bx - 56} ${by + 2}`,
      fill: 'none',
      stroke: 'var(--series-4)',
      'stroke-width': 2.2,
    })
  );
  svg.appendChild(svgEl('polygon', { points: `${bx - 56},${by + 2} ${bx - 64},${by + 8} ${bx - 52},${by + 11}`, fill: 'var(--series-4)' }));
  svg.appendChild(
    svgEl('text', { x: bx - 84, y: by + bh / 2 + 4, fill: 'var(--series-4)', 'text-anchor': 'end', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['M'])
  );

  // Right face: V+dV downward (+), M+dM counter-clockwise (sagging)
  svg.appendChild(drawArrow(bx + bw + 16, by - 10, bx + bw + 16, by + bh + 10, { color: 'var(--series-2)', strokeWidth: 2.2, headSize: 7 }));
  svg.appendChild(
    svgEl('text', { x: bx + bw + 28, y: by + bh / 2 + 4, fill: 'var(--series-2)', 'text-anchor': 'start', 'font-size': 12.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['V + dV'])
  );
  // Right CCW curved moment arrow
  svg.appendChild(
    svgEl('path', {
      d: `M ${bx + bw + 82} ${by + bh - 2} A 22 22 0 0 0 ${bx + bw + 82} ${by + 2}`,
      fill: 'none',
      stroke: 'var(--series-4)',
      'stroke-width': 2.2,
    })
  );
  svg.appendChild(svgEl('polygon', { points: `${bx + bw + 82},${by + 2} ${bx + bw + 90},${by + 8} ${bx + bw + 78},${by + 11}`, fill: 'var(--series-4)' }));
  svg.appendChild(
    svgEl('text', { x: bx + bw + 100, y: by + bh / 2 + 4, fill: 'var(--series-4)', 'text-anchor': 'start', 'font-size': 12.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['M + dM'])
  );

  // Coordinate triad at bottom-left
  svg.appendChild(drawArrow(40, 178, 96, 178, { color: 'var(--plot-axis)', strokeWidth: 1.6, headSize: 6 }));
  svg.appendChild(drawArrow(40, 178, 40, 138, { color: 'var(--plot-axis)', strokeWidth: 1.6, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: 102, y: 182, fill: 'var(--text-secondary)', 'font-size': 12, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['+x']));
  svg.appendChild(svgEl('text', { x: 46, y: 142, fill: 'var(--text-secondary)', 'font-size': 12, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['+y, +w']));

  // Bottom summary note stacked cleanly on two lines clear of +x triad
  svg.appendChild(
    svgEl('text', { x: 320, y: 176, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 12.5 }, [
      `${lri('M > 0')}: "חיוך" (${lri('w″ > 0')})`,
    ])
  );
  svg.appendChild(
    svgEl('text', { x: 320, y: 198, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 12.5 }, [
      `${lri('V > 0')}: גזירה עם כיוון השעון`,
    ])
  );

  return svg;
}

const CLASSIC_BEAM_TABLE = [
  {
    caseName: 'קורה נתמכת פשוט — עומס מפורס אחיד q',
    reactions: 'R_A = R_B = qL/2',
    mMax: 'qL²/8  (x = L/2)',
    thetaMax: '±qL³ / (24EI)',
    wMax: '−5qL⁴ / (384EI)',
  },
  {
    caseName: 'קורה נתמכת פשוט — כוח נקודתי P באמצע',
    reactions: 'R_A = R_B = P/2',
    mMax: 'PL/4  (x = L/2)',
    thetaMax: '±PL² / (16EI)',
    wMax: '−PL³ / (48EI)',
  },
  {
    caseName: 'קורה נתמכת פשוט — כוח P במרחק a ≥ b (b = L−a)',
    reactions: 'R_A = Pb/L, R_B = Pa/L',
    mMax: 'Pab/L  (x = a)',
    thetaMax: 'θ_B=+Pab(L+a)/(6LEI) (x=L); θ_A=−Pab(L+b)/(6LEI)',
    wMax: '−Pb(L²−b²)^(3/2)/(9√3·LEI) (a ≥ b)',
  },
  {
    caseName: 'קורה נתמכת פשוט — עומס משולשי 0 → q₀',
    reactions: 'R_A = q₀L/6, R_B = q₀L/3',
    mMax: 'q₀L²/(9√3)  (x = L/√3)',
    thetaMax: '−7q₀L³/(360EI), +q₀L³/(45EI)',
    wMax: '−0.006522·q₀L⁴/(EI)',
  },
  {
    caseName: 'קורה זיזית (ריתום ב-0) — כוח P בקצה L',
    reactions: 'R_A = P, M_A = PL (↺)',
    mMax: '−PL  (x = 0)',
    thetaMax: '−PL² / (2EI)',
    wMax: '−PL³ / (3EI)',
  },
  {
    caseName: 'קורה זיזית (ריתום ב-0) — עומס מפורס אחיד q',
    reactions: 'R_A = qL, M_A = qL²/2 (↺)',
    mMax: '−qL²/2  (x = 0)',
    thetaMax: '−qL³ / (6EI)',
    wMax: '−qL⁴ / (8EI)',
  },
  {
    caseName: 'קורה זיזית (ריתום ב-0) — מומנט קצה M₀ (↻)',
    reactions: 'R_A = 0, M_A = M₀ (↺)',
    mMax: [mathInline('−M₀'), ' (קבוע)'],
    thetaMax: '−M₀L / (EI)',
    wMax: '−M₀L² / (2EI)',
  },
  {
    caseName: 'זיז נתמך (בלתי-מסוימת) — עומס מפורס q',
    reactions: 'R_A = 5qL/8, R_B = 3qL/8, M_A = qL²/8',
    mMax: '−qL²/8 (x=0), +9qL²/128',
    thetaMax: '+qL³ / (48EI)  (x = L)',
    wMax: '−qL⁴ / (184.6·EI)',
  },
  {
    caseName: 'קורה רתומה דו-צדדית (בלתי-מסוימת) — עומס מפורס q',
    reactions: 'R_A = R_B = qL/2, M_A = −M_B = qL²/12',
    mMax: [mathInline('−qL²/12'), ' (קצה), ', mathInline('+qL²/24'), ' (אמצע)'],
    thetaMax: '±qL³ / (72√3·EI)',
    wMax: '−qL⁴ / (384EI)',
  },
  {
    caseName: 'קורה רתומה דו-צדדית (בלתי-מסוימת) — כוח P באמצע',
    reactions: 'R_A = R_B = P/2, M_A = −M_B = PL/8',
    mMax: '±PL/8',
    thetaMax: '±PL² / (64EI)',
    wMax: '−PL³ / (192EI)',
  },
];

export function renderBeamsTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Equilibrium & Sign Convention
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '1. שיווי משקל של אלמנט קורה וקשרים דיפרנציאליים'),
      h('p', {}, [
        'נבחן אלמנט קורה אינפיניטסימלי באורך ',
        mathInline('dx'),
        ' תחת עומס מפורס ',
        mathInline('q(x)'),
        ' (חיובי כלפי מטה). במוסכמת הסימנים הסטנדרטית בהנדסת מכונות, כוח גזירה פנימי חיובי ',
        mathInline('V(x) > 0'),
        ' שואף לסובב את האלמנט עם כיוון השעון, ומומנט כפיפה פנימי חיובי ',
        mathInline('M(x) > 0'),
        ...bidiNodes(' יוצר "חיוך" (Sagging — לחיצה בסיב העליון ומתיחה בסיב התחתון).'),
      ]),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '1rem' } }, [buildDifferentialElementSvg()]),
      h('p', {}, [
        'רישום שתי משוואות שיווי המשקל על האלמנט (והזנחת איברים מסדר שני ',
        mathInline('dx²'),
        ') מניב את המשוואות הדיפרנציאליות היסודיות:',
      ]),
      mathBlock(
        'ΣFy = 0:   V − (V + dV) − q(x)·dx = 0   ⇒   dV/dx = −q(x)\n' +
        'ΣM_right = 0:  −M + (M + dM) − V·dx + q(x)·dx·(dx/2) = 0   ⇒   dM/dx = V(x)'
      ),
      h('ul', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)', marginBottom: 0 } }, [
        h('li', { style: { marginBottom: '0.35rem' } }, [
          'בנקודת כוח מרוכז ',
          mathInline('P'),
          ' (כלפי מטה) נוצרת קפיצה בגזירה: ',
          mathInline('ΔV = V(a⁺) − V(a⁻) = −P'),
          ' (ותגובת סמך ',
          mathInline('R'),
          ' כלפי מעלה יוצרת קפיצה ',
          mathInline('ΔV = +R'),
          ').',
        ]),
        h('li', { style: { marginBottom: '0.35rem' } }, [
          'בנקודת מומנט מרוכז ',
          mathInline('M₀'),
          ' (עם כיוון השעון ↻) נוצרת קפיצה במומנט: ',
          mathInline('ΔM = M(a⁺) − M(a⁻) = +M₀'),
          '.',
        ]),
        h('li', {}, [
          'בכל נקודה שבה כוח הגזירה מתאפס או מחליף סימן (',
          mathInline('V(x) = 0'),
          ') מתקבל קיצון מקומי של מומנט הכפיפה ',
          mathInline('M(x)'),
          '.',
        ]),
      ]),
    ])
  );

  // Section 2: Euler-Bernoulli Derivation
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '2. גזירת משוואת הקו האלסטי של אוילר-ברנולי'),
      h('p', {}, 'תיאוריית אוילר-ברנולי (לקורות דקות בעלות שקיעות קטנות) מבוססת על שלוש הנחות יסוד:'),
      h('ol', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)' } }, [
        h('li', { style: { marginBottom: '0.4rem' } }, [
          h('strong', {}, 'קינמטיקה (הנחת ברנולי): '),
          'חתכים מישוריים הניצבים לציר הנייטרלי נשארים מישוריים וניצבים לציר המעוות. עבור רדיוס עקמומיות ',
          mathInline('ρ'),
          ' ומרחק ',
          mathInline('y'),
          ' מעל הציר הנייטרלי, העיבור האורכי הוא ',
          mathInline('ε_xx = −y / ρ ≈ −y · w″(x)'),
          '.',
        ]),
        h('li', { style: { marginBottom: '0.4rem' } }, [
          h('strong', {}, 'חוק הוק (חומר אלסטי לינארי): '),
          'המאמץ הנורמלי בחתך הוא ',
          mathInline('σ_xx = E · ε_xx = −E · y · w″(x)'),
          '.',
        ]),
        h('li', { style: { marginBottom: '0.4rem' } }, [
          h('strong', {}, 'שקול מומנט הכפיפה בחתך: '),
          'מהדרישה שהכוח הצירי מתאפס ',
          mathInline('∫σ_xx dA = 0'),
          ' נובע שהציר הנייטרלי עובר במרכז הכובד של החתך. אינטגרציה של המומנט נותנת:',
        ]),
      ]),
      mathBlock(
        'M(x) = −∫_A y · σ_xx dA = E·w″(x)·∫_A y² dA = E·I·w″(x)\n' +
        '⇒  θ(x) = w′(x) = (1/EI)∫M(x)dx + C₁/EI\n' +
        '⇒  w(x) = ∫θ(x)dx + C₂/EI\n' +
        '⇒  EI · w⁽⁴⁾(x) = −q(x)     |     σ_xx(x,y) = −M(x)·y / I'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        'כאשר ',
        mathInline('I = ∫y² dA'),
        ' הוא מומנט האינרציה של החתך ביחס לציר הנייטרלי, ו-',
        mathInline('EI'),
        ...bidiNodes(' היא קשיחות הכפיפה (Flexural Rigidity). מאמץ הכפיפה המרבי בסיב הקיצוני במרחק '),
        mathInline('c'),
        ' הוא ',
        mathInline('σ_max = |M|_max · c / I'),
        '.',
      ]),
    ])
  );

  // Section 3: Boundary Conditions & Macaulay Singularity Functions
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('3. סוגי סמכים, תנאי שפה ופונקציות סינגולריות (Macaulay)')),
      h('p', {}, [
        'פונקציות הסינגולריות של מקולי ',
        mathInline('⟨x − a⟩ⁿ'),
        ' (השוות ל-',
        mathInline('(x−a)ⁿ'),
        ' עבור ',
        mathInline('x ≥ a'),
        ' ול-',
        mathInline('0'),
        ' עבור ',
        mathInline('x < a'),
        ') מאפשרות לכתוב ביטוי אנליטי אחיד אחד לכל אורך הקורה, גם כאשר יש מספר עומסים, סמכים ביניים או קורה בלתי-מסוימת סטטית.',
      ]),
      mathBlock(
        'V(x) = Σ R_i⟨x−x_i⟩⁰ − Σ P_j⟨x−a_j⟩⁰ − Σ ∫q(ξ)dξ\n' +
        'M(x) = Σ R_i⟨x−x_i⟩¹ − Σ M_Ri⟨x−x_i⟩⁰ − Σ P_j⟨x−a_j⟩¹ + Σ M_0k⟨x−c_k⟩⁰ − Σ ∫∫q\n' +
        'EI·θ(x) = ∫M(x)dx + C₁   |   EI·w(x) = ∫∫M(x)dx² + C₁·x + C₂'
      ),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'סוגי סמכים ותנאי שפה בקורות' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'סוג סמך / קצה'),
              h('th', { scope: 'col' }, 'תגובות לא ידועות'),
              h('th', { scope: 'col' }, 'תנאי שפה קינמטיים (גיאומטריים)'),
              h('th', { scope: 'col' }, 'תנאי שפה סטטיים (טבעיים)'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, bidiNodes('סמך פרקי (Pin) / גלגל (Roller)')),
              h('td', {}, [mathInline('R_y'), ' (נעלם אחד)']),
              h('td', { className: 'ltr', dir: 'ltr' }, 'w(x_s) = 0'),
              h('td', {}, [mathInline('M = 0'), ' (אם בקצה הקורה)']),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('ריתום (Fixed / Clamped)')),
              h('td', {}, [mathInline('R_y, M_R'), ' (2 נעלמים)']),
              h('td', { className: 'ltr', dir: 'ltr' }, 'w(x_s) = 0 ,  θ(x_s) = 0'),
              h('td', {}, 'אין (הריתום סופג גזירה ומומנט)'),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('קצה חופשי (Free End)')),
              h('td', {}, bidiNodes('אין (0 נעלמים)')),
              h('td', {}, 'אין (שקיעה ושיפוע חופשיים)'),
              h('td', { className: 'ltr', dir: 'ltr' }, 'V = 0 ,  M = 0'),
            ]),
          ]),
        ]),
      ]),
      h('p', { style: { marginTop: '0.75rem', marginBottom: 0 } }, [
        'אם מספר נעלמי התגובה ',
        mathInline('N_r = 2'),
        ' הקורה מסוימת סטטית. אם ',
        mathInline('N_r > 2'),
        ' (למשל זיז נתמך, ריתום דו-צדדי או קורה רציפה על 3 סמכים), הקורה בלתי-מסוימת סטטית מדרגה ',
        mathInline('N_r − 2'),
        ' — והמנוע החישובי של המעבדה מרכיב מערכת של ',
        mathInline('N_r + 2'),
        ...bidiNodes(' משוואות (2 שיווי משקל + '),
        mathInline('N_r'),
        ' תנאי שפה) ופותר אותה במדויק.',
      ]),
    ])
  );

  // Section 4: Classic Reference Table
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '4. טבלת נוסחאות ייחוס למקרים קלאסיים'),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table', 'aria-label': 'טבלת נוסחאות ייחוס למקרים קלאסיים של קורות' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'תצורת הקורה והעמסה'),
              h('th', { scope: 'col' }, 'תגובות סמכים'),
              h('th', { scope: 'col' }, bidiNodes('מומנט מרבי M')),
              h('th', { scope: 'col' }, bidiNodes('שיפוע מרבי θ')),
              h('th', { scope: 'col' }, bidiNodes('שקיעה מרבית w')),
            ]),
          ]),
          h(
            'tbody',
            {},
            CLASSIC_BEAM_TABLE.map((row) =>
              h('tr', {}, [
                h('td', {}, bidiNodes(row.caseName)),
                h('td', { className: 'ltr num', dir: 'ltr' }, row.reactions),
                Array.isArray(row.mMax)
                  ? h('td', {}, row.mMax)
                  : h('td', { className: 'ltr num', dir: 'ltr' }, row.mMax),
                h('td', { className: 'ltr num', dir: 'ltr' }, row.thetaMax),
                h('td', { className: 'ltr num', dir: 'ltr' }, row.wMax),
              ])
            )
          ),
        ]),
      ]),
    ])
  );

  return wrap;
}
