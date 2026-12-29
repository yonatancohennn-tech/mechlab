/**
 * Hebrew Theory & Derivation tab for Module 7 (Assembly & Bit Representations — אסמבלי וייצוג סיביות).
 * Covers:
 * 1. Two's Complement Integer Representation, Range, Overflow Proof (OF = Cin ⊕ Cout) & Representation Comparison
 * 2. IEEE-754 Floating-Point Standard (binary32 & binary64), Normal vs Subnormal, Special Values, Rounding & ULP
 * 3. Positional Number Systems (Base 2, 8, 10, 16, b), Integer Division, Fractional Multiplication & Repeating Cycles
 * 4. Bitwise ALU Operations, Logical vs Arithmetic Shifts (SHR vs SAR), Endianness & CPU Status Flags
 */

import { h, mathInline, mathBlock, bidiNodes } from '../../ui/dom.js';
import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

function buildTwosTheorySvg() {
  const w = 580;
  const hgt = 186;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים מעגל מודולרי של משלים ל-2 ב-4 סיביות וגבולות גלישה' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Left: 4-bit Two's complement clock ring
  const cx = 138;
  const cy = 92;
  const r = 54;
  svg.appendChild(svgEl('circle', { cx, cy, r, fill: 'none', stroke: 'var(--border-strong)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: cx, y: 88, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700 }, ['מעגל 4 סיביות']));
  svg.appendChild(svgEl('text', { x: cx, y: 104, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['[−8 .. +7]']));

  const landmarks = [
    { idx: 0, label: '0 (0000)', color: 'var(--accent)', dy: -2 },
    { idx: 4, label: '+4 (0100)', color: 'var(--success)', dx: -4 },
    { idx: 7, label: '+7 (0111)', color: 'var(--success)', dx: 4, dy: -6 },
    { idx: 8, label: '−8 (1000)', color: 'var(--danger)', dy: 11 },
    { idx: 12, label: '−4 (1100)', color: 'var(--series-2)', dx: 4 },
    { idx: 15, label: '−1 (1111)', color: 'var(--series-2)', dx: -8, dy: 5 },
  ];

  for (let i = 0; i < 16; i++) {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 16;
    const x1 = cx + (r - 4) * Math.cos(ang);
    const y1 = cy + (r - 4) * Math.sin(ang);
    const x2 = cx + (r + 4) * Math.cos(ang);
    const y2 = cy + (r + 4) * Math.sin(ang);
    svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: i < 8 ? 'var(--success)' : 'var(--series-2)', 'stroke-width': 1.5 }));
  }

  for (const lm of landmarks) {
    const ang = -Math.PI / 2 + (lm.idx * 2 * Math.PI) / 16;
    const px = cx + r * Math.cos(ang);
    const py = cy + r * Math.sin(ang);
    svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 3.5, fill: lm.color }));
    const lx = cx + (r + 16) * Math.cos(ang) + (lm.dx || 0);
    const ly = cy + (r + 16) * Math.sin(ang) + 3 + (lm.dy || 0);
    const anchor = Math.cos(ang) > 0.2 ? 'start' : Math.cos(ang) < -0.2 ? 'end' : 'middle';
    svg.appendChild(svgEl('text', {
      x: lx,
      y: ly,
      fill: lm.color,
      'text-anchor': anchor,
      'font-size': 9.2,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [lm.label]));
  }

  // Signed overflow seam at bottom (between 7 and 8)
  const ovfAng = -Math.PI / 2 + (7.5 * 2 * Math.PI) / 16;
  svg.appendChild(svgEl('line', {
    x1: cx + (r - 12) * Math.cos(ovfAng),
    y1: cy + (r - 12) * Math.sin(ovfAng),
    x2: cx + (r + 12) * Math.cos(ovfAng),
    y2: cy + (r + 12) * Math.sin(ovfAng),
    stroke: 'var(--danger)',
    'stroke-width': 2.5,
    'stroke-dasharray': '3,2',
  }));

  // Right: Bit-weight derivation card for 8-bit Two's complement
  svg.appendChild(svgEl('rect', { x: 278, y: 18, width: 284, height: 150, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
  svg.appendChild(svgEl('text', { x: 420, y: 38, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['משקלי הסיביות במשלים ל-2 (8 סיביות)']));

  const weights = ['−128', '+64', '+32', '+16', '+8', '+4', '+2', '+1'];
  const exBits = ['1', '1', '0', '1', '0', '1', '1', '0']; // -42
  for (let i = 0; i < 8; i++) {
    const bx = 290 + i * 33;
    const isMsb = i === 0;
    svg.appendChild(svgEl('rect', {
      x: bx,
      y: 52,
      width: 29,
      height: 28,
      rx: 4,
      fill: isMsb ? 'var(--danger-soft)' : 'var(--accent-soft)',
      stroke: isMsb ? 'var(--danger)' : 'var(--accent)',
      'stroke-width': 1.4,
    }));
    svg.appendChild(svgEl('text', {
      x: bx + 14.5,
      y: 71,
      fill: isMsb ? 'var(--danger)' : 'var(--accent)',
      'text-anchor': 'middle',
      'font-size': 13,
      'font-weight': 800,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [exBits[i]]));
    svg.appendChild(svgEl('text', {
      x: bx + 14.5,
      y: 94,
      fill: isMsb ? 'var(--danger)' : 'var(--text-muted)',
      'text-anchor': 'middle',
      'font-size': 8.8,
      'font-weight': isMsb ? 700 : 500,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [weights[i]]));
  }

  svg.appendChild(svgEl('text', { x: 420, y: 122, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['−128 + 64 + 16 + 4 + 2 = −42']));
  svg.appendChild(svgEl('text', { x: 420, y: 142, fill: 'var(--text-secondary)', 'text-anchor': 'middle', 'font-size': 10, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['−x ≡ (~x + 1) mod 2^N']));
  svg.appendChild(svgEl('text', { x: 420, y: 158, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['Signed Overflow: OF = C_in(MSB) ⊕ C_out(MSB)']));

  return svg;
}

function buildIeeeTheorySvg() {
  const w = 580;
  const hgt = 152;
  const svg = createSvg(w, hgt, { 'aria-label': 'מבנה תקן IEEE-754 single precision 32-bit לדוגמה -13.625' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  svg.appendChild(svgEl('text', { x: w * 0.5, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, ['דוגמה קלאסית ב-IEEE-754 Single (32-bit):  −13.625  ↔  0xC15A0000']));

  // 3 field rectangles
  // Sign (bit 31)
  svg.appendChild(svgEl('rect', { x: 24, y: 36, width: 46, height: 42, rx: 5, fill: 'var(--danger-soft)', stroke: 'var(--danger)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 47, y: 54, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }, ['סימן S']));
  svg.appendChild(svgEl('text', { x: 47, y: 71, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['1']));
  svg.appendChild(svgEl('text', { x: 47, y: 92, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['bit 31']));

  // Exponent (bits 30..23)
  svg.appendChild(svgEl('rect', { x: 78, y: 36, width: 156, height: 42, rx: 5, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 156, y: 54, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }, ['מעריך E (8 סיביות, Bias=127)']));
  svg.appendChild(svgEl('text', { x: 156, y: 71, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['10000010']));
  svg.appendChild(svgEl('text', { x: 156, y: 92, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['bits 30..23 (E=130 ⇒ e=3)']));

  // Mantissa (bits 22..0)
  svg.appendChild(svgEl('rect', { x: 242, y: 36, width: 314, height: 42, rx: 5, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 399, y: 54, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }, ['מנטיסה M (23 סיביות, סיבית 1 סמויה)']));
  svg.appendChild(svgEl('text', { x: 399, y: 71, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['1011010 00000000 00000000']));
  svg.appendChild(svgEl('text', { x: 399, y: 92, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['bits 22..0 (1.101101₂ = 1.703125)']));

  // Bottom reconstruction arrow + equation
  svg.appendChild(drawArrow(290, 99, 290, 114, { color: 'var(--accent)', strokeWidth: 1.8, headSize: 6 }));
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 134, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.2, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['x = (−1)¹ × 1.101101₂ × 2^(130−127) = −1101.101₂ = −(8+4+1 + ½ + ⅛) = −13.625']));

  return svg;
}

export function renderBitsTheory() {
  const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1.25rem' } });

  // Section 1: Two's Complement & Overflow
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('1. ייצוג מספרים שלמים במשלים ל-2 (Two\'s Complement) וגלישה')),
      h('p', {}, [
        ...bidiNodes('במחשבים מודרניים (x86, ARM, RISC-V, מיקרו-בקרים במערכות מכטרוניות) מספרים שלמים בעלי סימן נשמרים בשיטת '),
        h('strong', {}, bidiNodes('משלים ל-2')),
        '. הסיבה המרכזית היא אריתמטיקה מאוחדת: ',
        h('strong', {}, bidiNodes('אותו מעגל חיבור בינארי (Adder) בדיוק')),
        ' מבצע חיבור וחיסור הן למספרים ללא סימן והן למספרים עם סימן, קיים ייצוג יחיד לאפס (',
        mathInline('0000…0'),
        '), ושלילת מספר מתקבלת מהזהות המודולרית:',
      ]),
      mathBlock(
        'Weighted Polynomial (N bits):   x = −b_{N−1} · 2^(N−1) + Σ_{i=0}^{N−2} b_i · 2^i\n' +
        'Additive Inverse (Negation):    −x ≡ 2^N − x = (~x + 1) mod 2^N\n' +
        'Representable Range:            [ −2^(N−1) ,  2^(N−1) − 1 ]   (e.g. 8-bit: [−128, +127])\n' +
        'Hardware Overflow Theorem:      OF = C_in(MSB) ⊕ C_out(MSB)'
      ),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '0.9rem' } }, [buildTwosTheorySvg()]),
      h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('השוואת שיטות ייצוג שלמים (עבור N סיביות)')),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'שיטת ייצוג'),
              h('th', { scope: 'col' }, 'טווח ערכים'),
              h('th', { scope: 'col' }, 'ייצוגי אפס'),
              h('th', { scope: 'col' }, bidiNodes('דוגמה 8-bit ל-(−1)')),
              h('th', { scope: 'col' }, 'הערה הנדסית'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, bidiNodes('ללא סימן (Unsigned)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[0, 2^N − 1]'),
              h('td', {}, bidiNodes('אחד (00000000)')),
              h('td', {}, 'לא קיים'),
              h('td', {}, bidiNodes('כתובות זיכרון, מונים, ADC ללא סימן')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('סימן-גודל (Sign-Magnitude)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[−(2^(N−1)−1), +(2^(N−1)−1)]'),
              h('td', {}, bidiNodes('שניים (+0, −0)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1000 0001'),
              h('td', {}, bidiNodes('דורש מעגל השוואה וחיסור נפרד; משמש ב-IEEE-754')),
            ]),
            h('tr', {}, [
              h('td', {}, bidiNodes('משלים ל-1 (One\'s Complement)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[−(2^(N−1)−1), +(2^(N−1)−1)]'),
              h('td', {}, bidiNodes('שניים (00…0, 11…1)')),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1111 1110'),
              h('td', {}, bidiNodes('דורש End-Around Carry בחיבור')),
            ]),
            h('tr', {}, [
              h('td', {}, h('strong', {}, bidiNodes('משלים ל-2 (Two\'s Complement)'))),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[−2^(N−1), +2^(N−1)−1]'),
              h('td', {}, 'אחד בלבד'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1111 1111 (0xFF)'),
              h('td', {}, bidiNodes('תקן כלל-עולמי; שים לב ש-(−(−2^(N−1))) גולש לעצמו!')),
            ]),
          ]),
        ]),
      ]),
      h('p', { style: { marginTop: '0.75rem', marginBottom: 0 } }, [
        h('strong', {}, 'הוכחת תנאי הגלישה '),
        mathInline('OF = C_in(MSB) ⊕ C_out(MSB)'),
        ': חיבור שני חיוביים (',
        mathInline('a_{N-1} = b_{N-1} = 0'),
        ') יכול לגלוש רק אם נכנס נשא ',
        mathInline('C_in = 1'),
        ' לסיבית הסימן (אז התוצאה הופכת שלילית ו-',
        mathInline('C_out = 0'),
        '). חיבור שני שליליים (',
        mathInline('a_{N-1} = b_{N-1} = 1'),
        ') תמיד מייצר ',
        mathInline('C_out = 1'),
        ', והוא גולש לחיובי רק אם ',
        mathInline('C_in = 0'),
        '. חיבור סימנים הפוכים לעולם אינו גולש (',
        mathInline('C_in = C_out'),
        '). בכל המקרים מתקיים בדיוק ',
        mathInline('OF = C_in ⊕ C_out'),
        '.',
      ]),
    ])
  );

  // Section 2: IEEE-754 Floating-Point
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('2. תקן נקודה צפה IEEE-754 (Single 32-bit ו-Double 64-bit)')),
      h('p', {}, [
        'תקן ',
        h('strong', {}, bidiNodes('IEEE-754')),
        ' מייצג מספרים ממשיים בכתיב מדעי בינארי בעל שלושה שדות: סיבית סימן ',
        mathInline('S'),
        ...bidiNodes(', שדה מעריך מוזז (Biased Exponent) '),
        mathInline('E'),
        ', ושדה מנטיסה/שבר ',
        mathInline('M'),
        '. עבור מספרים ',
        h('strong', {}, 'נורמליים'),
        ' (',
        mathInline('0 < E < E_max'),
        ') קיימת סיבית ',
        mathInline('1'),
        ' סמויה לפני הנקודה הבינארית, המעניקה סיבית דיוק נוספת בחינם:',
      ]),
      mathBlock(
        'Normal (0 < E < E_max):      x = (−1)^S · (1 + M / 2^p) · 2^(E − Bias)\n' +
        'Subnormal (E = 0, M ≠ 0):    x = (−1)^S · (0 + M / 2^p) · 2^(1 − Bias)   [Gradual Underflow]\n' +
        'Special Cases:               E=0, M=0 ⇒ ±0   |   E=E_max, M=0 ⇒ ±∞   |   E=E_max, M≠0 ⇒ NaN\n' +
        'Spacing (ULP) & Precision:   ulp(x) = 2^(⌊log₂|x|⌋ − p)   |   ε_mach = 2^(−p)'
      ),
      h('div', { className: 'ml-plot-card', style: { marginBottom: '0.9rem' } }, [buildIeeeTheorySvg()]),
      h('div', { className: 'ml-table-wrap' }, [
        h('table', { className: 'ml-table' }, [
          h('thead', {}, [
            h('tr', {}, [
              h('th', { scope: 'col' }, 'פורמט'),
              h('th', { scope: 'col' }, bidiNodes('S / E / M')),
              h('th', { scope: 'col' }, bidiNodes('Bias')),
              h('th', { scope: 'col' }, bidiNodes('טווח מעריך e')),
              h('th', { scope: 'col' }, bidiNodes('אפסילון מכונה ε')),
              h('th', { scope: 'col' }, 'ספרות עשרוניות'),
            ]),
          ]),
          h('tbody', {}, [
            h('tr', {}, [
              h('td', {}, h('strong', {}, bidiNodes('Single (binary32)'))),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1 / 8 / 23 (32 bit)'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '127'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[−126, +127]'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '2^(−23) ≈ 1.19×10⁻⁷'),
              h('td', {}, bidiNodes('≈ 7.2 ספרות')),
            ]),
            h('tr', {}, [
              h('td', {}, h('strong', {}, bidiNodes('Double (binary64)'))),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1 / 11 / 52 (64 bit)'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '1023'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '[−1022, +1023]'),
              h('td', { className: 'ltr num', dir: 'ltr' }, '2^(−52) ≈ 2.22×10⁻¹⁶'),
              h('td', {}, bidiNodes('≈ 15.9 ספרות')),
            ]),
          ]),
        ]),
      ]),
      h('p', { style: { marginTop: '0.75rem', marginBottom: 0 } }, [
        h('strong', {}, bidiNodes('מדוע 0.1 + 0.2 ≠ 0.3? ')),
        'שבר מצומצם ',
        mathInline('a/b'),
        ' הוא סופי בבסיס 2 אם ורק אם המכנה ',
        mathInline('b'),
        ' הוא חזקה של 2 (',
        mathInline('b = 2^k'),
        '). מאחר ש-',
        mathInline('0.1 = 1/10 = 1/(2·5)'),
        ' מכיל את הגורם הראשוני 5, פיתוחו הבינארי אינסופי ומחזורי ',
        mathInline('0.0001100110011…₂ = 0.0(0011)₂'),
        ...bidiNodes(', ולכן נחתך ומעוגל (Round-to-Nearest-Even) ל-23 או 52 סיביות מנטיסה.'),
      ]),
    ])
  );

  // Section 3: Number Bases
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, '3. בסיסי ספירה והמרות מהירות (בינארי, אוקטלי, עשרוני, הקסדצימלי)'),
      h('p', {}, [
        'בכל שיטת ספירה מיקומית בבסיס ',
        mathInline('b ≥ 2'),
        ', הערך המספרי של מחרוזת הספרות ',
        mathInline('(d_{m-1}…d_1 d_0 . d_{-1}d_{-2}…)_b'),
        ' מוגדר כפולינום חזקות של ',
        mathInline('b'),
        ':',
      ]),
      mathBlock(
        'Positional Expansion:     N = Σ_{k=−f}^{m−1} d_k · b^k   (0 ≤ d_k ≤ b − 1)\n' +
        'Integer Conversion (→b):  Repeated division by b — read remainders bottom → top\n' +
        'Fraction Conversion (→b): Repeated multiplication by b — read integer parts top → bottom\n' +
        'Power-of-2 Shortcut:      1 Hex digit = 4 bits (2⁴=16)  |  1 Octal digit = 3 bits (2³=8)'
      ),
      h('p', { style: { marginBottom: 0 } }, [
        h('strong', {}, 'טיפ מעשי לאסמבלי: '),
        ...bidiNodes('מעבר בין בינארי להקסדצימלי אינו דורש שום חילוק או מעבר דרך בסיס 10 — פשוט מחלקים את הסיביות לקבוצות של 4 (Nibbles) מהנקודה הבינארית החוצה וממירים כל רביעייה לספרה '),
        mathInline('0..9, A..F'),
        ' (לדוגמה ',
        mathInline('1100 0001 0101 1010₂ = 0xC15A'),
        ').',
      ]),
    ])
  );

  // Section 4: Bitwise ALU, Shifts, Endianness & CPU Flags
  wrap.appendChild(
    h('section', { className: 'ml-card' }, [
      h('h2', {}, bidiNodes('4. פעולות סיביות, הזזות, סדר בתים (Endianness) ודגלי מעבד')),
      h('p', {}, bidiNodes('בתכנות מערכות משובצות (Embedded C / Assembly) ובמימוש בקרים דיגיטליים, פעולות סיביות מאפשרות עבודה ישירה על רגיסטרי חומרה (GPIO, טיימרים, PWM) ומיטוב כפל/חלוקה בחזקות של 2:')),
      mathBlock(
        'Bit Masking Idioms:   Set bit k: x |= (1<<k)   |   Clear: x &= ~(1<<k)   |   Toggle: x ^= (1<<k)\n' +
        'Logical Shift:        SHL (x << k) ≈ x·2^k   |   SHR (unsigned x >>> k) = ⌊x / 2^k⌋\n' +
        'Arithmetic Shift:     SAR (signed x >> k) = ⌊x / 2^k⌋   [replicates MSB sign bit!]\n' +
        'Sign vs Zero Ext:     MOVSX (copies MSB to upper bits)   |   MOVZX (fills upper bits with 0)'
      ),
      h('ul', { style: { paddingInlineStart: '1.25rem', color: 'var(--text-secondary)', marginBottom: 0 } }, [
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, bidiNodes('הבדל קריטי בין SHR ל-SAR: ')),
          'עבור מספר שלילי כמו ',
          mathInline('−32 = 11100000₂ (0xE0)'),
          ', הזזה אריתמטית ',
          mathInline('SAR AL, 2'),
          ' משכפלת את סיבית הסימן 1 ומניבה ',
          mathInline('11111000₂ = −8'),
          ' (חלוקה נכונה ב-4!), ואילו הזזה לוגית ',
          mathInline('SHR AL, 2'),
          ' מכניסה אפסים ומניבה ',
          mathInline('00111000₂ = +56'),
          ' (חלוקת הייצוג ללא-סימן ',
          mathInline('224 / 4 = 56'),
          ').',
        ]),
        h('li', { style: { marginBottom: '0.35rem' } }, [
          h('strong', {}, bidiNodes('דגלי המעבד (Status Flags): ')),
          mathInline('ZF'),
          ' (תוצאה 0), ',
          mathInline('SF'),
          ...bidiNodes(' (סיבית סימן MSB), '),
          mathInline('CF'),
          ' (נשא/שאילה ללא סימן — קפיצות ',
          mathInline('JA/JB'),
          '), ',
          mathInline('OF'),
          ' (גלישה עם סימן — קפיצות ',
          mathInline('JG/JL'),
          '), ',
          mathInline('PF'),
          ' (זוגיות הבית הנמוך).',
        ]),
        h('li', {}, [
          h('strong', {}, bidiNodes('סדר בתים בזיכרון (Endianness): ')),
          'המילה ',
          mathInline('0x12345678'),
          ...bidiNodes(' נשמרת ב-Big-Endian (רשתות TCP/IP) כ-'),
          mathInline('[12 34 56 78]'),
          ...bidiNodes(' וב-Little-Endian (מעבדי x86/x64 ורוב ARM) בסדר הפוך '),
          mathInline('[78 56 34 12]'),
          '.',
        ]),
      ]),
    ])
  );

  return wrap;
}
