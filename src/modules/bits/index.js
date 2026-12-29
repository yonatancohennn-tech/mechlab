/**
 * Module 7 (Assembly & Bit Representations — אסמבלי וייצוג סיביות)
 * Complete interactive engineering study module:
 * - Tab 1: Theory & Derivations (Two's Complement & Overflow proof, IEEE-754 binary32/64,
 *          Number Bases & repeating fractions, Bitwise ALU / Shifts / Endianness / CPU Flags)
 * - Tab 2: Interactive Lab with 4 cohesive sub-labs:
 *          (a) Two's Complement Register Workbench, Signed/Unsigned Arithmetic, Sign Extension & Modular Clock SVG
 *          (b) IEEE-754 Single (32-bit) / Double (64-bit) Clickable Bit Strip, Exact Decimal, Endianness & ULP CanvasPlot2D
 *          (c) Arbitrary Number Base Converter (2..36, Integers & Fractions), Nibble Grouping SVG & Convergence CanvasPlot2D
 *          (d) Bitwise ALU, Shifts/Rotates (SHR vs SAR), Byte-Swap & Assembly Flags Inspector
 * - Tab 3: Live Hebrew step-by-step derivation synced to the active sub-lab
 * - Tab 4: 10 deterministic seeded practice problems with checked answers & full Hebrew solutions
 */

import {
  SUPPORTED_INT_WIDTHS,
  IEEE754_FORMATS,
  BITWISE_OPS,
  TWOS_PRESETS,
  IEEE754_PRESETS,
  BASE_PRESETS,
  BITWISE_PRESETS,
  twosComplementRange,
  decodeIntegerBits,
  encodeTwosComplement,
  extendBits,
  addSubTwosComplement,
  encodeIEEE754,
  decodeIEEE754,
  sampleIeeeUlpCurve,
  convertBase,
  evalBitwiseOp,
  buildTwosComplementSteps,
  buildIEEE754Steps,
  buildBaseConversionSteps,
  buildBitwiseSteps,
} from '../../core/bits.js';
import { CanvasPlot2D } from '../../plot/canvas2d.js';
import { getPlotTheme } from '../../plot/theme.js';
import { h, clear, kpiCard, bidiNodes, hasHebrew } from '../../ui/dom.js';
import {
  createTabBar,
  createSliderField,
  createStepsView,
  createPracticeRunner,
} from '../../ui/components.js';
import { renderBitsTheory } from './theory.js';
import {
  renderTwosClockSvg,
  renderCarryChainSvg,
  renderIeeeAnatomySvg,
  renderBaseGroupingSvg,
  renderBitwiseFlowSvg,
} from './schematic.js';
import { generateBitsProblems } from './practice.js';

// ============================================================================
// Reusable UI primitives for interactive bit strips, error translation & CPU flag LEDs
// ============================================================================

/**
 * Translate core English RangeError messages from src/core/bits.js into natural Hebrew.
 */
function translateBitsErrorHe(err) {
  const msg = err && err.message ? String(err.message) : '';
  if (!msg) return 'קלט לא תקין.';
  if (/Empty (bit pattern|number input)/i.test(msg)) return 'הקלט ריק — נא להזין ערך.';
  let m = msg.match(/Digit "([^"]+)" is invalid in base (\d+)/i);
  if (m) return `הספרה "${m[1]}" אינה חוקית בבסיס ${m[2]}.`;
  if (/Multiple radix points/i.test(msg)) return 'מותר לכלול נקודה עשרונית אחת בלבד.';
  m = msg.match(/Invalid base-(\d+) number "([^"]*)"/i);
  if (m) return `מספר לא תקין בבסיס ${m[1]}: ${m[2]}`;
  m = msg.match(/Invalid bit pattern "([^"]*)"/i);
  if (m) return `תבנית סיביות לא תקינה (${m[1]}) — הזן ערך עשרוני, 0xHex או 0bBin.`;
  m = msg.match(/Invalid IEEE-754 numeric input "([^"]*)"/i);
  if (m) return `ערך IEEE-754 לא תקין (${m[1]}) — הזן מספר עשרוני, 0xHex, Infinity או NaN.`;
  if (/requires an integer/i.test(msg)) return 'נדרש מספר שלם בלבד.';
  if (/outside \d+-bit signed/i.test(msg)) return 'הערך חורג מטווח הרוחב שנבחר.';
  return hasHebrew(msg) ? msg : `ערך לא תקין (${msg}).`;
}

/**
 * Interactive clickable LTR bit register (grouped in 4-bit nibbles, MSB on left).
 */
function buildClickableBitStrip({ bitArray, bits, label, onToggleBit, highlightMsb = true }) {
  const strip = h('div', { className: 'ml-bits-reg-wrap' }, [
    label ? h('div', { className: 'ml-bits-reg-label' }, bidiNodes(label)) : null,
  ]);
  const grid = h('div', {
    className: `ml-bits-grid${bits >= 32 ? ' is-compact' : ''}`,
    dir: 'ltr',
    role: 'group',
    'aria-label': label || 'עריכת סיביות רגיסטר',
  });

  // Group into 4-bit nibbles (aligned to LSB) so registers never break mid-nibble on mobile
  const rem = bitArray.length % 4;
  let idx = 0;
  while (idx < bitArray.length) {
    const chunkLen = idx === 0 && rem > 0 ? rem : 4;
    const nibble = h('div', { className: 'ml-bits-nibble' });
    for (let j = 0; j < chunkLen && idx < bitArray.length; j++, idx++) {
      const bitPos = bits - 1 - idx;
      const isMsb = highlightMsb && idx === 0;
      const val = bitArray[idx];

      nibble.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `ml-bit-cell${val ? ' is-one' : ''}${isMsb ? ' is-msb' : ''}`,
            'aria-pressed': val ? 'true' : 'false',
            'aria-label': `סיבית ${bitPos}${isMsb ? ' (MSB)' : ''}: ${val}`,
            title: isMsb ? `סיבית סימן MSB (סיבית ${bitPos}, משקל −2^${bitPos})` : `סיבית ${bitPos} (משקל 2^${bitPos})`,
            onClick: () => onToggleBit(bitPos),
          },
          [
            h('span', { className: 'ml-bit-val' }, String(val)),
            h('span', { className: 'ml-bit-idx' }, String(bitPos)),
          ]
        )
      );
    }
    grid.appendChild(nibble);
  }

  strip.appendChild(grid);
  return strip;
}

/**
 * Render CPU Status Flags LED strip (ZF, SF, CF, OF, PF, optional AF).
 */
function buildFlagsStrip(flags, { includeAF = false, op = 'add' } = {}) {
  const specs = [
    { key: 'ZF', title: 'דגל אפס (תוצאה = 0)', tone: 'accent' },
    { key: 'SF', title: 'דגל סימן (MSB = 1)', tone: 'accent' },
    { key: 'CF', title: op === 'sub' ? 'דגל נשא/שאילה (שאילה ללא סימן ב-x86)' : 'דגל נשא (נשא/גלישה ללא סימן)', tone: 'warning' },
    { key: 'OF', title: 'דגל גלישה (גלישה עם סימן!)', tone: 'danger' },
    { key: 'PF', title: 'דגל זוגיות (זוגיות הבית הנמוך)', tone: 'success' },
  ];
  if (includeAF) specs.push({ key: 'AF', title: 'נשא עזר (חצי-בית, סיבית 3)', tone: 'warning' });

  return h(
    'div',
    { className: 'ml-bits-flags', dir: 'ltr', role: 'group', 'aria-label': 'דגלי סטטוס של המעבד' },
    specs.map((sp) => {
      const on = Boolean(flags[sp.key]);
      return h(
        'div',
        {
          className: `ml-bits-flag${on ? ` is-on is-${sp.tone}` : ''}`,
          title: sp.title,
          'aria-label': `דגל ${sp.key}: ${on ? '1 (פעיל)' : '0 (כבוי)'} — ${sp.title}`,
        },
        [
          h('span', { className: 'ml-bits-flag-name', 'aria-hidden': 'true' }, sp.key),
          h('span', { className: 'ml-bits-flag-val', 'aria-hidden': 'true' }, on ? '1' : '0'),
        ]
      );
    })
  );
}

// ============================================================================
// Main Module Mount
// ============================================================================

export function mountBits(container, { initialTab = 'solver', storage } = {}) {
  const tabs = [
    { id: 'theory', label: 'תיאוריה וגזירה' },
    { id: 'solver', label: 'מעבדה אינטראקטיבית' },
    { id: 'steps', label: 'פתרון צעד-אחר-צעד' },
    { id: 'practice', label: 'תרגול (10 שאלות)' },
  ];
  const subLabs = [
    { id: 'twos', label: 'משלים ל-2 ואריתמטיקה' },
    { id: 'ieee', label: 'נקודה צפה IEEE-754' },
    { id: 'bases', label: 'המרת בסיסי ספירה' },
    { id: 'bitwise', label: 'פעולות סיביות והזזות' },
  ];

  let activeTab = tabs.some((t) => t.id === initialTab) ? initialTab : 'solver';
  let activeSubLab = 'twos';
  let activePlots = [];

  function destroyResources() {
    for (const p of activePlots) {
      if (p && typeof p.destroy === 'function') p.destroy();
    }
    activePlots = [];
  }

  // Persistent interactive state across tabs (so Tab 3 always reflects current solver inputs!)
  const state = {
    twos: {
      bits: 8,
      aRaw: encodeTwosComplement(-42, 8).rawUnsignedBig,
      bRaw: encodeTwosComplement(19, 8).rawUnsignedBig,
      op: 'add',
      presetId: 'neg42',
    },
    ieee: {
      precision: 'float32',
      rawBig: encodeIEEE754('-13.625', 'float32').rawBig,
      inputText: '-13.625',
      presetId: 'ref-neg13',
    },
    bases: {
      input: '13.625',
      fromBase: 10,
      toBase: 2,
      maxFracDigits: 16,
      presetId: 'frac-exact',
    },
    bitwise: {
      bits: 8,
      op: 'SAR',
      aRaw: 0xe0n,
      bRaw: 0x0fn,
      shiftAmount: 2,
      presetId: 'sar-neg',
    },
  };

  // Module header
  const header = h('div', { className: 'ml-card', style: { marginBottom: '1rem' } }, [
    h('div', { className: 'ml-card-header', style: { marginBottom: '0.4rem' } }, [
      h('div', {}, [
        h('span', { className: 'ml-badge ml-badge-accent', style: { marginBottom: '0.35rem' } }, 'מודול 07'),
        h('h1', { style: { marginBottom: '0.15rem' } }, 'אסמבלי וייצוג סיביות'),
      ]),
      h('span', { className: 'ml-badge ml-badge-success' }, 'פועל אופליין'),
    ]),
    h('p', { style: { marginBottom: 0 } }, bidiNodes('משלים ל-2 ואריתמטיקה בינארית עם דגלי מעבד, תקן נקודה צפה IEEE-754 (32/64 סיביות), המרות בסיסי ספירה (כולל שברים מחזוריים) ופעולות לוגיות על סיביות (ALU).')),
  ]);

  const body = h('div', { id: 'bits-tabpanel', role: 'tabpanel', 'aria-labelledby': `bits-tab-${activeTab}` });

  // =========================================================================
  // SUB-LAB 1: TWO'S COMPLEMENT & BINARY ARITHMETIC + CPU FLAGS
  // =========================================================================
  function renderTwosSubLab(host) {
    destroyResources();
    clear(host);

    const st = state.twos;
    const ctrlCard = h('div', { className: 'ml-card' });
    const outCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    function refreshAll() {
      clear(ctrlCard);
      clear(outCol);

      const range = twosComplementRange(st.bits);
      const aDec = decodeIntegerBits(st.aRaw, st.bits);
      const bDec = decodeIntegerBits(st.bRaw, st.bits);
      const arith = addSubTwosComplement(st.aRaw, st.bRaw, st.bits, st.op);

      // Presets bar
      ctrlCard.appendChild(h('h3', { style: { marginBottom: '0.5rem' } }, 'הגדרות ודוגמאות מהירות'));
      ctrlCard.appendChild(
        h(
          'div',
          { className: 'ml-bits-presets', role: 'group', 'aria-label': 'דוגמאות מהירות למשלים ל-2', style: { marginBottom: '0.85rem' } },
          TWOS_PRESETS.map((pr) =>
            h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-bits-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
                'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
                onClick: () => {
                  st.bits = pr.bits;
                  st.aRaw = encodeTwosComplement(pr.a, pr.bits, { wrap: true }).rawUnsignedBig;
                  st.bRaw = encodeTwosComplement(pr.b, pr.bits, { wrap: true }).rawUnsignedBig;
                  st.op = pr.op;
                  st.presetId = pr.id;
                  refreshAll();
                },
              },
              bidiNodes(pr.label)
            )
          )
        )
      );

      // Bit width selector
      ctrlCard.appendChild(h('div', { className: 'ml-field-head', style: { marginBottom: '0.35rem' } }, [
        h('span', {}, 'רוחב רגיסטר (סיביות)'),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `[${range.minSigned}, ${range.maxSigned}]`),
      ]));
      ctrlCard.appendChild(
        h(
          'div',
          { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'בחירת רוחב רגיסטר' },
          SUPPORTED_INT_WIDTHS.map((w) =>
            h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-bits-btn-xs ltr${st.bits === w ? ' is-active' : ''}`,
                dir: 'ltr',
                'aria-pressed': st.bits === w ? 'true' : 'false',
                onClick: () => {
                  if (st.bits !== w) {
                    const prevA = decodeIntegerBits(st.aRaw, st.bits).signedTwos;
                    const prevB = decodeIntegerBits(st.bRaw, st.bits).signedTwos;
                    st.bits = w;
                    st.aRaw = encodeTwosComplement(prevA, w, { wrap: true }).rawUnsignedBig;
                    st.bRaw = encodeTwosComplement(prevB, w, { wrap: true }).rawUnsignedBig;
                    st.presetId = null;
                    refreshAll();
                  }
                },
              },
              `${w}-bit`
            )
          )
        )
      );

      // Operation toggle (ADD / SUB)
      ctrlCard.appendChild(h('div', { className: 'ml-field-head', style: { marginBottom: '0.35rem' } }, [
        h('span', {}, bidiNodes('פעולת ALU')),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, st.op === 'add' ? 'ADD (A + B)' : 'SUB (A − B)'),
      ]));
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'בחירת פעולת חיבור או חיסור' }, [
          h(
            'button',
            {
              type: 'button',
              className: `ml-btn ml-bits-btn-xs${st.op === 'add' ? ' is-active' : ''}`,
              'aria-pressed': st.op === 'add' ? 'true' : 'false',
              onClick: () => { st.op = 'add'; st.presetId = null; refreshAll(); },
            },
            bidiNodes('חיבור (A + B)')
          ),
          h(
            'button',
            {
              type: 'button',
              className: `ml-btn ml-bits-btn-xs${st.op === 'sub' ? ' is-active' : ''}`,
              'aria-pressed': st.op === 'sub' ? 'true' : 'false',
              onClick: () => { st.op = 'sub'; st.presetId = null; refreshAll(); },
            },
            bidiNodes('חיסור (A − B = A + ~B + 1)')
          ),
        ])
      );

      // Operand A numeric + hex inputs
      const errBox = h('div', { 'aria-live': 'polite' });
      const aDecInp = h('input', {
        type: 'number',
        step: '1',
        min: range.minSigned,
        max: range.maxSigned,
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '100%' },
        value: aDec.signedTwos,
        'aria-label': 'אופרנד A (עשרוני עם סימן)',
        onChange: () => {
          const v = Number(aDecInp.value);
          if (!Number.isInteger(v)) return;
          st.aRaw = encodeTwosComplement(v, st.bits, { wrap: true }).rawUnsignedBig;
          st.presetId = null;
          refreshAll();
        },
      });
      const aHexInp = h('input', {
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-bits-mono-input',
        value: aDec.hex,
        'aria-label': 'אופרנד A (הקסדצימלי או בינארי)',
        onChange: () => {
          try {
            st.aRaw = decodeIntegerBits(aHexInp.value, st.bits).rawUnsignedBig;
            st.presetId = null;
            refreshAll();
          } catch (e) {
            clear(errBox);
            errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`קלט A לא תקין: ${translateBitsErrorHe(e)}`)));
          }
        },
      });

      const bDecInp = h('input', {
        type: 'number',
        step: '1',
        min: range.minSigned,
        max: range.maxSigned,
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '100%' },
        value: bDec.signedTwos,
        'aria-label': 'אופרנד B (עשרוני עם סימן)',
        onChange: () => {
          const v = Number(bDecInp.value);
          if (!Number.isInteger(v)) return;
          st.bRaw = encodeTwosComplement(v, st.bits, { wrap: true }).rawUnsignedBig;
          st.presetId = null;
          refreshAll();
        },
      });
      const bHexInp = h('input', {
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-bits-mono-input',
        value: bDec.hex,
        'aria-label': 'אופרנד B (הקסדצימלי או בינארי)',
        onChange: () => {
          try {
            st.bRaw = decodeIntegerBits(bHexInp.value, st.bits).rawUnsignedBig;
            st.presetId = null;
            refreshAll();
          } catch (e) {
            clear(errBox);
            errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`קלט B לא תקין: ${translateBitsErrorHe(e)}`)));
          }
        },
      });

      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-param-grid' }, [
          h('label', { className: 'ml-bits-mini-lbl' }, [...bidiNodes('אופרנד A (עשרוני)'), aDecInp]),
          h('label', { className: 'ml-bits-mini-lbl' }, [...bidiNodes('אופרנד A (Hex / 0b)'), aHexInp]),
          h('label', { className: 'ml-bits-mini-lbl' }, [...bidiNodes('אופרנד B (עשרוני)'), bDecInp]),
          h('label', { className: 'ml-bits-mini-lbl' }, [...bidiNodes('אופרנד B (Hex / 0b)'), bHexInp]),
        ])
      );

      // Quick bit manipulation actions on A
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'פעולות מהירות על אופרנד A', style: { marginTop: '0.5rem' } }, [
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs',
            onClick: () => {
              st.aRaw = (~st.aRaw) & ((1n << BigInt(st.bits)) - 1n);
              st.presetId = null;
              refreshAll();
            },
          }, bidiNodes('היפוך (~A)')),
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs',
            onClick: () => {
              st.aRaw = ((~st.aRaw) + 1n) & ((1n << BigInt(st.bits)) - 1n);
              st.presetId = null;
              refreshAll();
            },
          }, bidiNodes('שלילה (−A = ~A + 1)')),
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs',
            onClick: () => {
              st.aRaw = 1n << BigInt(st.bits - 1);
              st.presetId = null;
              refreshAll();
            },
          }, bidiNodes(`מינימום (${range.minSigned})`)),
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs',
            onClick: () => {
              st.aRaw = (1n << BigInt(st.bits - 1)) - 1n;
              st.presetId = null;
              refreshAll();
            },
          }, bidiNodes(`מקסימום (+${range.maxSigned})`)),
        ])
      );
      ctrlCard.appendChild(errBox);

      // Sign-extension / Zero-extension quick box (when bits < 32)
      if (st.bits < 32) {
        const nextWidth = st.bits === 4 ? 8 : st.bits * 2;
        const ext = extendBits(st.aRaw, st.bits, nextWidth);
        ctrlCard.appendChild(
          h('div', { className: 'ml-bits-ext-box' }, [
            h('div', { className: 'ml-bits-ext-title' }, bidiNodes(`הרחבת רוחב של A (${st.bits} → ${nextWidth} סיביות)`)),
            h('div', { className: 'ml-bits-ext-row ltr', dir: 'ltr' }, [
              h('span', { className: 'ml-badge ml-badge-accent', dir: 'ltr' }, 'MOVSX'),
              h('span', {}, `${ext.signExtended.hex}  (= ${ext.signExtended.signedTwos})`),
            ]),
            h('div', { className: 'ml-bits-ext-row ltr', dir: 'ltr' }, [
              h('span', { className: 'ml-badge', dir: 'ltr' }, 'MOVZX'),
              h('span', {}, `${ext.zeroExtended.hex}  (= ${ext.zeroExtended.rawUnsigned})`),
            ]),
          ])
        );
      }

      // --- OUTPUT COLUMN ---

      // Status banner for overflow
      const opSym = st.op === 'add' ? '+' : '−';
      const bannerCls = arith.signedOverflow
        ? 'ml-bits-status-banner is-danger'
        : arith.unsignedOverflow
          ? 'ml-bits-status-banner is-warn'
          : 'ml-bits-status-banner is-ok';
      const bannerTxt = arith.signedOverflow
        ? `גלישה עם סימן (OF = 1)! התוצאה המתמטית ${arith.exactSigned} חורגת מ-[${range.minSigned}, ${range.maxSigned}] וגלשה מודולרית ל-${arith.result.signedTwos}.`
        : arith.unsignedOverflow
          ? `אין גלישה עם סימן (OF = 0), אך יש ${st.op === 'add' ? 'נשא ללא סימן' : 'שאילה ללא סימן'} (CF = 1).`
          : `תקין (OF = 0, CF = 0): ${aDec.signedTwos} ${opSym} ${bDec.signedTwos} = ${arith.result.signedTwos} בדיוק.`;

      outCol.appendChild(
        h('div', { className: bannerCls, role: 'status' }, [
          h('span', {}, bidiNodes(bannerTxt)),
          h('span', { className: 'ltr num', dir: 'ltr' }, `${arith.result.hex}`),
        ])
      );

      // KPI Strip
      outCol.appendChild(
        h('div', { className: 'ml-kpi-grid', style: { marginBottom: 0 } }, [
          kpiCard('תוצאה במשלים ל-2 (Signed)', arith.result.signedTwos),
          kpiCard('תוצאה ללא סימן (Unsigned)', arith.result.rawUnsigned),
          kpiCard('הקסדצימלי (Hex)', arith.result.hex),
          kpiCard('תוצאה מתמטית מדויקת', arith.exactSigned),
        ])
      );

      // Interactive Bit Registers + CPU Flags Card
      const regCard = h('div', { className: 'ml-card' }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.65rem' } }, [
          h('h3', { style: { marginBottom: 0 } }, 'רגיסטרי סיביות אינטראקטיביים (לחץ להפיכת כל סיבית) ודגלי מעבד'),
          h('span', { className: 'ml-badge ml-badge-accent' }, bidiNodes(`משקל MSB = −${2 ** (st.bits - 1)}`)),
        ]),
        buildClickableBitStrip({
          bitArray: aDec.bitArray,
          bits: st.bits,
          label: `אופרנד A = ${aDec.signedTwos} (unsigned: ${aDec.rawUnsigned}, ${aDec.hex})`,
          onToggleBit: (bitPos) => {
            st.aRaw ^= (1n << BigInt(bitPos));
            st.presetId = null;
            refreshAll();
          },
        }),
        buildClickableBitStrip({
          bitArray: bDec.bitArray,
          bits: st.bits,
          label: `אופרנד B = ${bDec.signedTwos} (unsigned: ${bDec.rawUnsigned}, ${bDec.hex})`,
          onToggleBit: (bitPos) => {
            st.bRaw ^= (1n << BigInt(bitPos));
            st.presetId = null;
            refreshAll();
          },
        }),
        h('div', { style: { marginTop: '0.75rem' } }, [
          h('div', { className: 'ml-bits-reg-label' }, bidiNodes('דגלי המעבד (CPU Status Flags)')),
          buildFlagsStrip(arith.flags, { includeAF: true, op: st.op }),
        ]),
      ]);
      outCol.appendChild(regCard);

      // Visuals: Modular Clock SVG + Carry Chain SVG
      outCol.appendChild(
        h('div', { className: 'ml-plot-card' }, [
          h('h4', { style: { marginBottom: '0.45rem' } }, bidiNodes('שרשרת הנשא (Ripple-Carry) ואימות OF = C_in(MSB) ⊕ C_out(MSB)')),
          renderCarryChainSvg(arith),
        ])
      );

      outCol.appendChild(
        h('div', { className: 'ml-bits-dual' }, [
          h('div', { className: 'ml-plot-card' }, [
            h('h4', { style: { marginBottom: '0.4rem' } }, 'מעגל מודולרי וגבולות גלישה'),
            renderTwosClockSvg(arith),
          ]),
          h('div', { className: 'ml-card', style: { padding: 'var(--space-4)' } }, [
            h('h4', { style: { marginBottom: '0.5rem' } }, bidiNodes(`השוואת פירושים לתבנית A (${aDec.hex})`)),
            h('div', { className: 'ml-table-wrap' }, [
              h('table', { className: 'ml-table' }, [
                h('thead', {}, [h('tr', {}, [h('th', { scope: 'col' }, 'פירוש'), h('th', { scope: 'col' }, 'ערך')])]),
                h('tbody', {}, [
                  h('tr', {}, [h('td', {}, h('strong', {}, bidiNodes('משלים ל-2 (Two\'s)'))), h('td', { className: 'ltr num', dir: 'ltr' }, String(aDec.signedTwos))]),
                  h('tr', {}, [h('td', {}, bidiNodes('ללא סימן (Unsigned)')), h('td', { className: 'ltr num', dir: 'ltr' }, String(aDec.rawUnsigned))]),
                  h('tr', {}, [h('td', {}, bidiNodes('משלים ל-1 (One\'s)')), h('td', { className: 'ltr num', dir: 'ltr' }, aDec.isNegZeroOnes ? '−0' : String(aDec.signedOnes))]),
                  h('tr', {}, [h('td', {}, bidiNodes('סימן-גודל (Sign-Mag)')), h('td', { className: 'ltr num', dir: 'ltr' }, aDec.isNegZeroSignMag ? '−0' : String(aDec.signMagnitude))]),
                  h('tr', {}, [h('td', {}, 'בינארי מקובץ'), h('td', { className: 'ltr num', dir: 'ltr' }, aDec.binaryGrouped)]),
                  h('tr', {}, [h('td', {}, 'אוקטלי / ספירת אחדות'), h('td', { className: 'ltr num', dir: 'ltr' }, `${aDec.octal}  (pop=${aDec.popcount})`)]),
                ]),
              ]),
            ]),
          ]),
        ])
      );
    }

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('מעבדת משלים ל-2 ואריתמטיקה בינארית')));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [ctrlCard, outCol]));
    refreshAll();
  }

  // =========================================================================
  // SUB-LAB 2: IEEE-754 FLOATING-POINT WORKBENCH (32-BIT & 64-BIT)
  // =========================================================================
  function renderIeeeSubLab(host) {
    destroyResources();
    clear(host);

    const st = state.ieee;
    const ctrlCard = h('div', { className: 'ml-card' });
    const outCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    function refreshAll() {
      destroyResources();
      clear(ctrlCard);
      clear(outCol);

      const fmt = IEEE754_FORMATS[st.precision];
      // Decode current bit pattern; if inputText parses to same rawBig, compute exact rounding error too!
      let enc = decodeIEEE754(st.rawBig, st.precision);
      try {
        const probe = encodeIEEE754(st.inputText, st.precision);
        if (probe.rawBig === st.rawBig) {
          enc = probe;
        }
      } catch (_) {
        // user edited individual bits directly
      }

      // Controls card
      ctrlCard.appendChild(h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('תקן IEEE-754 (Single / Double)')));
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'בחירת דיוק IEEE-754' }, [
          h('button', {
            type: 'button',
            className: `ml-btn ml-bits-btn-xs ltr${st.precision === 'float32' ? ' is-active' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.precision === 'float32' ? 'true' : 'false',
            onClick: () => {
              if (st.precision !== 'float32') {
                st.precision = 'float32';
                const conv = encodeIEEE754(st.inputText || String(enc.value), 'float32');
                st.rawBig = conv.rawBig;
                st.presetId = null;
                refreshAll();
              }
            },
          }, 'Single (32-bit)'),
          h('button', {
            type: 'button',
            className: `ml-btn ml-bits-btn-xs ltr${st.precision === 'float64' ? ' is-active' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.precision === 'float64' ? 'true' : 'false',
            onClick: () => {
              if (st.precision !== 'float64') {
                st.precision = 'float64';
                const conv = encodeIEEE754(st.inputText || String(enc.value), 'float64');
                st.rawBig = conv.rawBig;
                st.presetId = null;
                refreshAll();
              }
            },
          }, 'Double (64-bit)'),
        ])
      );

      // Presets
      ctrlCard.appendChild(
        h(
          'div',
          { className: 'ml-bits-presets', role: 'group', 'aria-label': 'דוגמאות מהירות לתקן IEEE-754', style: { marginBottom: '0.85rem' } },
          IEEE754_PRESETS.map((pr) =>
            h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-bits-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
                'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
                onClick: () => {
                  st.precision = pr.precision;
                  const res = encodeIEEE754(pr.input, pr.precision);
                  st.rawBig = res.rawBig;
                  st.inputText = pr.input.startsWith('0x') ? res.exactDecimal : pr.input;
                  st.presetId = pr.id;
                  refreshAll();
                },
              },
              bidiNodes(pr.label)
            )
          )
        )
      );

      const errBox = h('div', { 'aria-live': 'polite' });

      // Decimal input
      const decInp = h('input', {
        id: 'bits-ieee-dec-input',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-bits-mono-input',
        value: st.inputText,
        placeholder: '-13.625, 0.1, -0, Infinity, NaN',
        'aria-label': 'ערך עשרוני ל-IEEE-754',
      });
      const applyDec = () => {
        try {
          const res = encodeIEEE754(decInp.value, st.precision);
          st.rawBig = res.rawBig;
          st.inputText = decInp.value.trim();
          st.presetId = null;
          refreshAll();
        } catch (e) {
          clear(errBox);
          errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`קלט לא תקין: ${translateBitsErrorHe(e)}`)));
        }
      };
      decInp.addEventListener('change', applyDec);

      // Hex input
      const hexInp = h('input', {
        id: 'bits-ieee-hex-input',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-bits-mono-input',
        value: enc.hex,
        'aria-label': 'מילת Hex של IEEE-754',
      });
      const applyHex = () => {
        try {
          const clean = hexInp.value.trim();
          const withPrefix = clean.startsWith('0x') || clean.startsWith('0X') ? clean : `0x${clean}`;
          const res = decodeIEEE754(withPrefix, st.precision);
          st.rawBig = res.rawBig;
          st.inputText = res.exactDecimal;
          st.presetId = null;
          refreshAll();
        } catch (e) {
          clear(errBox);
          errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`קלט Hex לא תקין: ${translateBitsErrorHe(e)}`)));
        }
      };
      hexInp.addEventListener('change', applyHex);

      ctrlCard.appendChild(
        h('div', { className: 'ml-field' }, [
          h('div', { className: 'ml-field-head' }, [
            h('label', { htmlFor: 'bits-ieee-dec-input' }, bidiNodes('ערך עשרוני (או NaN / Infinity / −0)')),
          ]),
          h('div', { className: 'ml-field-row' }, [
            decInp,
            h('button', { type: 'button', className: 'ml-btn ml-btn-primary ml-bits-btn-xs', onClick: applyDec }, 'קודד'),
          ]),
        ])
      );

      ctrlCard.appendChild(
        h('div', { className: 'ml-field' }, [
          h('div', { className: 'ml-field-head' }, [
            h('label', { htmlFor: 'bits-ieee-hex-input' }, bidiNodes(`ייצוג Hex (${fmt.hexDigits} ספרות)`)),
          ]),
          h('div', { className: 'ml-field-row' }, [
            hexInp,
            h('button', { type: 'button', className: 'ml-btn ml-bits-btn-xs', onClick: applyHex }, 'פענח'),
          ]),
        ])
      );

      // ULP Stepping & Sign Flip buttons
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'הזזת ULP והיפוך סימן', style: { marginTop: '0.4rem' } }, [
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs ltr',
            dir: 'ltr',
            disabled: !enc.nextDownHex,
            onClick: () => {
              if (!enc.nextDownHex) return;
              const d = decodeIEEE754(enc.nextDownHex, st.precision);
              st.rawBig = d.rawBig;
              st.inputText = d.exactDecimal;
              st.presetId = null;
              refreshAll();
            },
          }, '−1 ULP'),
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs ltr',
            dir: 'ltr',
            disabled: !enc.nextUpHex,
            onClick: () => {
              if (!enc.nextUpHex) return;
              const d = decodeIEEE754(enc.nextUpHex, st.precision);
              st.rawBig = d.rawBig;
              st.inputText = d.exactDecimal;
              st.presetId = null;
              refreshAll();
            },
          }, '+1 ULP'),
          h('button', {
            type: 'button',
            className: 'ml-btn ml-bits-btn-xs',
            onClick: () => {
              st.rawBig ^= (1n << BigInt(fmt.totalBits - 1));
              const d = decodeIEEE754(st.rawBig, st.precision);
              st.inputText = d.exactDecimal;
              st.presetId = null;
              refreshAll();
            },
          }, bidiNodes('הפוך סימן (±)')),
        ])
      );
      ctrlCard.appendChild(errBox);

      // Quick field readout summary
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-ext-box' }, [
          h('div', { className: 'ml-bits-ext-title' }, 'מאפייני הדיוק והסיווג'),
          h('div', { className: 'ml-bits-ext-row' }, [h('span', {}, 'סיווג: '), h('strong', {}, bidiNodes(enc.categoryHe))]),
          h('div', { className: 'ml-bits-ext-row ltr', dir: 'ltr' }, [`S = ${enc.sign}  |  E = ${enc.expRaw} (Bias ${enc.bias})  |  e = ${enc.unbiasedExp ?? '—'}`]),
          h('div', { className: 'ml-bits-ext-row ltr', dir: 'ltr' }, [`ULP(x) = ${Number.isFinite(enc.ulp) ? enc.ulp.toExponential(4) : String(enc.ulp)}`]),
          enc.rounding
            ? h('div', { className: 'ml-bits-ext-row' }, bidiNodes(
              enc.rounding.exact
                ? 'שגיאת עיגול: 0 (ייצוג מדויק!)'
                : `שגיאת עיגול: ${enc.rounding.signedError.toExponential(3)} (יחסית: ${enc.rounding.relError.toExponential(2)})`
            ))
            : null,
        ])
      );

      // --- OUTPUT COLUMN ---

      // KPI cards
      outCol.appendChild(
        h('div', { className: 'ml-kpi-grid', style: { marginBottom: 0 } }, [
          kpiCard('ערך מאוחסן מדויק', enc.exactDecimalShort),
          kpiCard('מילת Hex', enc.hex),
          kpiCard('מעריך E (אמיתי e)', enc.unbiasedExp !== null ? `${enc.expRaw} (e=${enc.unbiasedExp})` : `${enc.expRaw} (מיוחד)`),
          kpiCard('מרווח ULP(x)', Number.isFinite(enc.ulp) ? enc.ulp.toExponential(3) : String(enc.ulp)),
        ])
      );

      // Interactive Color-Coded 32-bit / 64-bit IEEE-754 Bit Strip
      const bitStripCard = h('div', { className: 'ml-card' }, [
        h('div', { className: 'ml-card-header', style: { marginBottom: '0.6rem' } }, [
          h('h3', { style: { marginBottom: 0 } }, bidiNodes(`עורך סיביות אינטראקטיבי (${fmt.totalBits} סיביות — לחץ על כל סיבית)`)),
          h('div', { className: 'ml-bits-legend' }, [
            h('span', { className: 'ml-bits-leg-chip is-sign' }, bidiNodes('S (סימן)')),
            h('span', { className: 'ml-bits-leg-chip is-exp' }, bidiNodes(`E (${fmt.expBits} מעריך)`)),
            h('span', { className: 'ml-bits-leg-chip is-mant' }, bidiNodes(`M (${fmt.fracBits} מנטיסה)`)),
          ]),
        ]),
      ]);

      const ieeeGrid = h('div', {
        className: `ml-bits-ieee-grid${fmt.totalBits === 64 ? ' is-64' : ''}`,
        dir: 'ltr',
        role: 'group',
        'aria-label': `סיביות IEEE-754 (${fmt.totalBits} סיביות)`,
      });

      const makeIeeeBitBtn = (i, fieldCls, fieldHe) => {
        const bitPos = fmt.totalBits - 1 - i;
        const val = enc.bitArray[i];
        return h(
          'button',
          {
            type: 'button',
            className: `ml-bit-cell ${fieldCls}${val ? ' is-one' : ''}`,
            'aria-pressed': val ? 'true' : 'false',
            'aria-label': `סיבית ${bitPos} (${fieldHe}): ${val}`,
            title: `סיבית ${bitPos} — ${fieldHe}`,
            onClick: () => {
              st.rawBig ^= (1n << BigInt(bitPos));
              const next = decodeIEEE754(st.rawBig, st.precision);
              st.inputText = next.exactDecimal;
              st.presetId = null;
              refreshAll();
            },
          },
          [
            h('span', { className: 'ml-bit-val' }, String(val)),
            h('span', { className: 'ml-bit-idx' }, String(bitPos)),
          ]
        );
      };

      const appendIeeeField = (startIdx, count, fieldCls, fieldHe) => {
        const fieldWrap = h('div', { className: 'ml-bits-ieee-field' });
        const rem = count % 4;
        let offset = 0;
        while (offset < count) {
          const chunkLen = offset === 0 && rem > 0 ? rem : 4;
          const nibble = h('div', { className: 'ml-bits-nibble' });
          for (let j = 0; j < chunkLen && offset < count; j++, offset++) {
            nibble.appendChild(makeIeeeBitBtn(startIdx + offset, fieldCls, fieldHe));
          }
          fieldWrap.appendChild(nibble);
        }
        ieeeGrid.appendChild(fieldWrap);
      };

      appendIeeeField(0, 1, 'is-sign', 'סימן S');
      appendIeeeField(1, fmt.expBits, 'is-exp', 'מעריך E');
      appendIeeeField(1 + fmt.expBits, fmt.fracBits, 'is-mant', 'מנטיסה M');

      bitStripCard.appendChild(ieeeGrid);

      // Exact decimal full readout (crucial for 0.1!)
      bitStripCard.appendChild(
        h('div', { className: 'ml-bits-exact-box' }, [
          h('div', { className: 'ml-bits-exact-lbl' }, 'ערך עשרוני מלא ומדויק של הייצוג הבינארי בזיכרון:'),
          h('div', { className: 'ml-bits-exact-val ltr', dir: 'ltr' }, enc.exactDecimal),
        ])
      );
      outCol.appendChild(bitStripCard);

      // Printable Anatomy & Endianness SVG
      outCol.appendChild(
        h('div', { className: 'ml-plot-card' }, [renderIeeeAnatomySvg(enc)])
      );

      // CanvasPlot2D: Log-Log ULP Staircase & Precision Plot
      const ulpCanvas = h('canvas', {
        className: 'ml-plot-canvas',
        height: 250,
        'aria-label': 'גרף מרווח הדיוק ULP כתלות בגודל המספר בתקן IEEE-754',
      });
      outCol.appendChild(h('div', { className: 'ml-plot-card' }, [ulpCanvas]));

      const centerExp = enc.category === 'normal'
        ? enc.unbiasedExp
        : enc.category === 'subnormal'
          ? fmt.minNormalExp - 4
          : 0;
      const ulpCurve = sampleIeeeUlpCurve(st.precision, centerExp);
      const theme = getPlotTheme();
      const series = [
        {
          label: `ULP(x) [${fmt.shortName}]`,
          x: ulpCurve.logX,
          y: ulpCurve.logUlp,
          type: 'line',
          color: theme.series[0],
          lineWidth: 2.3,
        },
      ];

      const vLines = [];
      if (ulpCurve.subnormalLogBoundary >= ulpCurve.logX[0] && ulpCurve.subnormalLogBoundary <= ulpCurve.logX[ulpCurve.logX.length - 1]) {
        vLines.push({ x: ulpCurve.subnormalLogBoundary, color: theme.series[1], dash: [5, 4], label: 'Subnormal' });
      }

      if ((enc.category === 'normal' || enc.category === 'subnormal') && Number.isFinite(enc.value) && enc.value !== 0) {
        const lx = Math.log10(Math.abs(enc.value));
        const ly = Math.log10(enc.ulp);
        series.push({
          label: 'המספר הנוכחי x',
          x: [lx],
          y: [ly],
          type: 'scatter',
          color: theme.series[1],
          markerSize: 6.5,
        });
      }

      const ulpPlot = new CanvasPlot2D(ulpCanvas, {
        title: `מדרגות דיוק IEEE-754 (${fmt.shortName}): log₁₀(ULP) כתלות ב-log₁₀(|x|)`,
        xLabel: 'log₁₀(|x|)',
        yLabel: 'log₁₀(ulp(x))',
        height: 250,
        vLines,
        series,
      });
      activePlots.push(ulpPlot);
    }

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('מעבדת תקן נקודה צפה IEEE-754')));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [ctrlCard, outCol]));
    refreshAll();
  }

  // =========================================================================
  // SUB-LAB 3: ARBITRARY NUMBER BASES CONVERTER (2..36, INTEGERS & FRACTIONS)
  // =========================================================================
  function renderBasesSubLab(host) {
    destroyResources();
    clear(host);

    const st = state.bases;
    const ctrlCard = h('div', { className: 'ml-card' });
    const outCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    function refreshAll() {
      destroyResources();
      clear(ctrlCard);
      clear(outCol);

      ctrlCard.appendChild(h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('המרת בסיסי ספירה (2 עד 36)')));
      ctrlCard.appendChild(
        h(
          'div',
          { className: 'ml-bits-presets', role: 'group', 'aria-label': 'דוגמאות מהירות להמרת בסיסי ספירה', style: { marginBottom: '0.85rem' } },
          BASE_PRESETS.map((pr) =>
            h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-bits-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
                'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
                onClick: () => {
                  st.input = pr.input;
                  st.fromBase = pr.fromBase;
                  st.toBase = pr.toBase;
                  st.presetId = pr.id;
                  refreshAll();
                },
              },
              bidiNodes(pr.label)
            )
          )
        )
      );

      const errBox = h('div', { 'aria-live': 'polite' });

      const valInp = h('input', {
        id: 'bits-bases-val-input',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-bits-mono-input',
        value: st.input,
        placeholder: '13.625, CAFE, 1011.101',
        'aria-label': 'מספר להמרה',
      });
      const applyVal = () => {
        st.input = valInp.value.trim() || '0';
        st.presetId = null;
        refreshAll();
      };
      valInp.addEventListener('change', applyVal);

      ctrlCard.appendChild(
        h('div', { className: 'ml-field' }, [
          h('div', { className: 'ml-field-head' }, [
            h('label', { htmlFor: 'bits-bases-val-input' }, bidiNodes(`מספר קלט (בסיס ${st.fromBase})`)),
          ]),
          h('div', { className: 'ml-field-row' }, [
            valInp,
            h('button', { type: 'button', className: 'ml-btn ml-btn-primary ml-bits-btn-xs', onClick: applyVal }, 'המר'),
          ]),
        ])
      );

      const quickBases = [
        { b: 2, label: '2 (BIN)' },
        { b: 8, label: '8 (OCT)' },
        { b: 10, label: '10 (DEC)' },
        { b: 16, label: '16 (HEX)' },
      ];

      // Source base controls
      const fromNum = h('input', {
        id: 'bits-bases-from-input',
        type: 'number',
        min: 2,
        max: 36,
        step: 1,
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '4.4rem' },
        value: st.fromBase,
        'aria-label': 'בסיס מקור מותאם אישית',
        onChange: () => {
          const b = Math.max(2, Math.min(36, Math.trunc(Number(fromNum.value) || 10)));
          st.fromBase = b;
          st.presetId = null;
          refreshAll();
        },
      });
      ctrlCard.appendChild(h('div', { className: 'ml-field-head', style: { marginBottom: '0.3rem' } }, [
        h('label', { htmlFor: 'bits-bases-from-input' }, 'בסיס מקור'),
        fromNum,
      ]));
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'בחירה מהירה של בסיס מקור' }, quickBases.map((qb) =>
          h('button', {
            type: 'button',
            className: `ml-btn ml-bits-btn-xs ltr${st.fromBase === qb.b ? ' is-active' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.fromBase === qb.b ? 'true' : 'false',
            onClick: () => { st.fromBase = qb.b; st.presetId = null; refreshAll(); },
          }, qb.label)
        ))
      );

      // Target base controls
      const toNum = h('input', {
        id: 'bits-bases-to-input',
        type: 'number',
        min: 2,
        max: 36,
        step: 1,
        dir: 'ltr',
        className: 'ml-input ml-input-num',
        style: { width: '4.4rem' },
        value: st.toBase,
        'aria-label': 'בסיס יעד מותאם אישית',
        onChange: () => {
          const b = Math.max(2, Math.min(36, Math.trunc(Number(toNum.value) || 16)));
          st.toBase = b;
          st.presetId = null;
          refreshAll();
        },
      });
      ctrlCard.appendChild(h('div', { className: 'ml-field-head', style: { marginBottom: '0.3rem' } }, [
        h('label', { htmlFor: 'bits-bases-to-input' }, 'בסיס יעד'),
        toNum,
      ]));
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'בחירה מהירה של בסיס יעד' }, quickBases.map((qb) =>
          h('button', {
            type: 'button',
            className: `ml-btn ml-bits-btn-xs ltr${st.toBase === qb.b ? ' is-active' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.toBase === qb.b ? 'true' : 'false',
            onClick: () => { st.toBase = qb.b; st.presetId = null; refreshAll(); },
          }, qb.label)
        ))
      );

      // Swap bases button
      ctrlCard.appendChild(
        h('button', {
          type: 'button',
          className: 'ml-btn ml-bits-btn-xs',
          style: { marginTop: '0.35rem' },
          onClick: () => {
            try {
              const cur = convertBase(st.input, st.fromBase, st.toBase, { maxFracDigits: st.maxFracDigits });
              const oldFrom = st.fromBase;
              st.fromBase = st.toBase;
              st.toBase = oldFrom;
              st.input = cur.target.plain;
              st.presetId = null;
              refreshAll();
            } catch (_) {
              const tmp = st.fromBase;
              st.fromBase = st.toBase;
              st.toBase = tmp;
              refreshAll();
            }
          },
        }, [h('span', { 'aria-hidden': 'true' }, '⇄'), ' החלף כיוון בסיסים'])
      );
      ctrlCard.appendChild(errBox);

      // Run conversion
      let conv;
      try {
        conv = convertBase(st.input, st.fromBase, st.toBase, { maxFracDigits: st.maxFracDigits });
      } catch (e) {
        errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`שגיאת קלט בבסיס ${st.fromBase}: ${translateBitsErrorHe(e)}`)));
        return;
      }

      // --- OUTPUT COLUMN ---

      // Highlighted target conversion banner
      const exactBadge = conv.target.repeatingStart >= 0
        ? `שבר מחזורי! מחזור (${conv.target.repeatingPeriod})`
        : conv.target.isExact
          ? 'המרה מדויקת'
          : `מקורב ל-${st.maxFracDigits} ספרות`;
      outCol.appendChild(
        h('div', { className: `ml-bits-status-banner ${conv.target.isExact ? 'is-ok' : 'is-warn'}`, role: 'status' }, [
          h('span', { className: 'ltr num', dir: 'ltr' }, `(${conv.parsed.normalizedInput})_${st.fromBase}  =  (${conv.target.periodicNotation})_${st.toBase}`),
          h('span', { className: 'ml-badge' }, bidiNodes(exactBadge)),
        ])
      );

      // Simultaneous 4-base KPI cards
      outCol.appendChild(
        h('div', { className: 'ml-kpi-grid', style: { marginBottom: 0 } }, [
          kpiCard('בינארי (Base 2)', conv.bases.bin.periodicNotation),
          kpiCard('אוקטלי (Base 8)', conv.bases.oct.periodicNotation),
          kpiCard('עשרוני (Base 10)', conv.bases.dec.periodicNotation),
          kpiCard('הקסדצימלי (Base 16)', conv.bases.hex.periodicNotation),
        ])
      );

      // Nibble & Triplet grouping SVG
      outCol.appendChild(
        h('div', { className: 'ml-plot-card' }, [renderBaseGroupingSvg(conv)])
      );

      // CanvasPlot2D: either fractional binary convergence OR positional weight chart
      const plotCanvas = h('canvas', {
        className: 'ml-plot-canvas',
        height: 230,
        'aria-label': 'גרף התכנסות המרת בסיס או תרומת ספרות מיקומית',
      });
      outCol.appendChild(h('div', { className: 'ml-plot-card' }, [plotCanvas]));
      const theme = getPlotTheme();

      if (conv.fracConvergence.length > 0) {
        const xs = conv.fracConvergence.map((pt) => pt.bits);
        const ys = conv.fracConvergence.map((pt) => pt.approx);
        const exactF = conv.fracConvergence[0].exact;
        const p = new CanvasPlot2D(plotCanvas, {
          title: `התכנסות החלק השברי בבסיס 2 (ערך מדויק = ${exactF.toPrecision(6)})`,
          xLabel: 'מספר סיביות אחרי הנקודה (k)',
          yLabel: 'ערך מקורב',
          height: 230,
          includeZeroY: true,
          hLines: [{ y: exactF, color: theme.series[1], dash: [5, 4], label: 'Exact' }],
          series: [
            { label: 'קירוב בינארי', x: xs, y: ys, type: 'line', color: theme.series[0], lineWidth: 2.2 },
            { label: 'דגימות k', x: xs, y: ys, type: 'scatter', color: theme.series[2], markerSize: 4 },
          ],
        });
        activePlots.push(p);
      } else {
        const allTerms = conv.parsed.intTerms;
        const xs = allTerms.map((t) => t.power);
        const ys = allTerms.map((t) => t.contribution);
        const p = new CanvasPlot2D(plotCanvas, {
          title: `תרומה מיקומית d_k · ${st.fromBase}^k של כל ספרה בקלט`,
          xLabel: 'חזקת המיקום (k)',
          yLabel: `תרומה עשרונית (d_k · ${st.fromBase}^k)`,
          height: 230,
          includeZeroY: true,
          series: [
            { label: 'תרומה מיקומית', x: xs, y: ys, type: 'area', color: theme.series[0], lineWidth: 2 },
            { label: 'ספרות', x: xs, y: ys, type: 'scatter', color: theme.series[1], markerSize: 5 },
          ],
        });
        activePlots.push(p);
      }

      // Division / Multiplication trace table
      const traceTables = h('div', { className: 'ml-bits-dual' });
      traceTables.appendChild(
        h('div', { className: 'ml-card', style: { padding: 'var(--space-4)' } }, [
          h('h4', { style: { marginBottom: '0.5rem' } }, bidiNodes(`טבלת חלוקה חוזרת (שלם → בסיס ${st.toBase})`)),
          h('div', { className: 'ml-table-wrap' }, [
            h('table', { className: 'ml-table' }, [
              h('thead', {}, [h('tr', {}, [h('th', { scope: 'col' }, 'מחולק'), h('th', { scope: 'col' }, 'מנה'), h('th', { scope: 'col' }, 'שארית (ספרה)')])]),
              h('tbody', {}, conv.target.divSteps.slice(0, 12).map((row) =>
                h('tr', {}, [
                  h('td', { className: 'ltr num', dir: 'ltr' }, row.dividend),
                  h('td', { className: 'ltr num', dir: 'ltr' }, row.quotient),
                  h('td', { className: 'ltr num', dir: 'ltr' }, `${row.remainder} (${row.digit})`),
                ])
              )),
            ]),
          ]),
        ])
      );

      if (conv.target.mulSteps.length > 0) {
        traceTables.appendChild(
          h('div', { className: 'ml-card', style: { padding: 'var(--space-4)' } }, [
            h('h4', { style: { marginBottom: '0.5rem' } }, bidiNodes(`טבלת כפל חוזר (שבר → בסיס ${st.toBase})`)),
            h('div', { className: 'ml-table-wrap' }, [
              h('table', { className: 'ml-table' }, [
                h('thead', {}, [h('tr', {}, [h('th', { scope: 'col' }, 'שלב'), h('th', { scope: 'col' }, bidiNodes(`שבר × ${st.toBase}`)), h('th', { scope: 'col' }, 'ספרה')])]),
                h('tbody', {}, conv.target.mulSteps.slice(0, 12).map((row) =>
                  h('tr', {}, [
                    h('td', { className: 'ltr num', dir: 'ltr' }, String(row.step)),
                    h('td', { className: 'ltr num', dir: 'ltr' }, `${row.fracBefore.toFixed(4)} × ${st.toBase} = ${row.product.toFixed(4)}`),
                    h('td', { className: 'ltr num', dir: 'ltr' }, row.digit),
                  ])
                )),
              ]),
            ]),
          ])
        );
      }
      outCol.appendChild(traceTables);
    }

    host.appendChild(h('h2', { className: 'sr-only' }, 'מעבדת המרת בסיסי ספירה'));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [ctrlCard, outCol]));
    refreshAll();
  }

  // =========================================================================
  // SUB-LAB 4: BITWISE ALU, SHIFTS/ROTATES & ASSEMBLY FLAGS
  // =========================================================================
  function renderBitwiseSubLab(host) {
    destroyResources();
    clear(host);

    const st = state.bitwise;
    const ctrlCard = h('div', { className: 'ml-card' });
    const outCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });

    function refreshAll() {
      clear(ctrlCard);
      clear(outCol);

      const opInfo = BITWISE_OPS.find((o) => o.id === st.op) || BITWISE_OPS[0];
      const res = evalBitwiseOp({
        a: st.aRaw,
        b: st.bRaw,
        op: st.op,
        bits: st.bits,
        shiftAmount: st.shiftAmount,
      });

      ctrlCard.appendChild(h('h3', { style: { marginBottom: '0.5rem' } }, bidiNodes('פעולות סיביות והזזות (ALU)')));
      ctrlCard.appendChild(
        h(
          'div',
          { className: 'ml-bits-presets', role: 'group', 'aria-label': 'דוגמאות מהירות לפעולות סיביות', style: { marginBottom: '0.85rem' } },
          BITWISE_PRESETS.map((pr) =>
            h(
              'button',
              {
                type: 'button',
                className: `ml-btn ml-bits-preset-btn${st.presetId === pr.id ? ' is-active' : ''}`,
                'aria-pressed': st.presetId === pr.id ? 'true' : 'false',
                onClick: () => {
                  st.bits = pr.bits;
                  st.op = pr.op;
                  st.aRaw = decodeIntegerBits(pr.a, pr.bits).rawUnsignedBig;
                  st.bRaw = decodeIntegerBits(pr.b, pr.bits).rawUnsignedBig;
                  st.shiftAmount = pr.shiftAmount;
                  st.presetId = pr.id;
                  refreshAll();
                },
              },
              bidiNodes(pr.label)
            )
          )
        )
      );

      // Bit width toggle (8, 16, 32)
      ctrlCard.appendChild(h('div', { className: 'ml-field-head', style: { marginBottom: '0.3rem' } }, [
        h('span', {}, 'רוחב רגיסטר'),
        h('span', { className: 'ml-badge ltr', dir: 'ltr' }, `${st.bits}-bit`),
      ]));
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-mode-row', role: 'group', 'aria-label': 'בחירת רוחב רגיסטר ALU' }, [8, 16, 32].map((w) =>
          h('button', {
            type: 'button',
            className: `ml-btn ml-bits-btn-xs ltr${st.bits === w ? ' is-active' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.bits === w ? 'true' : 'false',
            onClick: () => {
              st.bits = w;
              st.aRaw = st.aRaw & ((1n << BigInt(w)) - 1n);
              st.bRaw = st.bRaw & ((1n << BigInt(w)) - 1n);
              st.shiftAmount = Math.min(st.shiftAmount, w);
              st.presetId = null;
              refreshAll();
            },
          }, `${w}-bit`)
        ))
      );

      // Operation buttons
      ctrlCard.appendChild(h('div', { className: 'ml-field-head', style: { marginBottom: '0.3rem' } }, [
        h('span', {}, 'פעולת אסמבלי'),
      ]));
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-op-grid', role: 'group', 'aria-label': 'בחירת פעולת אסמבלי' }, BITWISE_OPS.map((o) =>
          h('button', {
            type: 'button',
            className: `ml-btn ml-bits-btn-xs ltr${st.op === o.id ? ' is-active' : ''}`,
            dir: 'ltr',
            'aria-pressed': st.op === o.id ? 'true' : 'false',
            title: o.descHe,
            onClick: () => {
              st.op = o.id;
              st.presetId = null;
              refreshAll();
            },
          }, o.label)
        ))
      );
      ctrlCard.appendChild(h('p', { className: 'ml-bits-hint', style: { marginBottom: '0.75rem' } }, bidiNodes(opInfo.descHe)));

      const errBox = h('div', { 'aria-live': 'polite' });
      const aInp = h('input', {
        id: 'bits-alu-a-input',
        type: 'text',
        dir: 'ltr',
        className: 'ml-input ml-bits-mono-input',
        value: res.a.hex,
        'aria-label': 'אופרנד A (Hex / 0b / עשרוני)',
        onChange: () => {
          try {
            st.aRaw = decodeIntegerBits(aInp.value, st.bits).rawUnsignedBig;
            st.presetId = null;
            refreshAll();
          } catch (e) {
            clear(errBox);
            errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`קלט A לא תקין: ${translateBitsErrorHe(e)}`)));
          }
        },
      });
      ctrlCard.appendChild(h('div', { className: 'ml-field' }, [
        h('div', { className: 'ml-field-head' }, [h('label', { htmlFor: 'bits-alu-a-input' }, bidiNodes('רגיסטר A (Hex / 0b / עשרוני)'))]),
        aInp,
      ]));

      if (!opInfo.unary) {
        const bInp = h('input', {
          id: 'bits-alu-b-input',
          type: 'text',
          dir: 'ltr',
          className: 'ml-input ml-bits-mono-input',
          value: res.b.hex,
          'aria-label': 'מסכה / אופרנד B',
          onChange: () => {
            try {
              st.bRaw = decodeIntegerBits(bInp.value, st.bits).rawUnsignedBig;
              st.presetId = null;
              refreshAll();
            } catch (e) {
              clear(errBox);
              errBox.appendChild(h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`קלט B לא תקין: ${translateBitsErrorHe(e)}`)));
            }
          },
        });
        ctrlCard.appendChild(h('div', { className: 'ml-field' }, [
          h('div', { className: 'ml-field-head' }, [h('label', { htmlFor: 'bits-alu-b-input' }, bidiNodes('מסכה / רגיסטר B (Hex / 0b)'))]),
          bInp,
        ]));
      }

      if (opInfo.isShift) {
        const shiftSlider = createSliderField({
          id: 'bits-shift-k',
          label: 'מספר סיביות הזזה / סיבוב (k)',
          min: 0,
          max: st.bits,
          step: 1,
          value: st.shiftAmount,
          unit: 'bits',
          onChange: (v) => {
            st.shiftAmount = Math.trunc(v);
            st.presetId = null;
            refreshAll();
          },
        });
        ctrlCard.appendChild(shiftSlider.element);
      }

      ctrlCard.appendChild(errBox);

      // Assembly instruction card
      ctrlCard.appendChild(
        h('div', { className: 'ml-bits-ext-box' }, [
          h('div', { className: 'ml-bits-ext-title' }, 'הוראות אסמבלי מקבילות'),
          h('div', { className: 'ml-bits-ext-row ltr', dir: 'ltr' }, [h('span', { className: 'ml-badge ml-badge-accent', dir: 'ltr' }, 'x86'), h('span', {}, res.x86Mnemonic)]),
          h('div', { className: 'ml-bits-ext-row ltr', dir: 'ltr' }, [h('span', { className: 'ml-badge ml-badge-success', dir: 'ltr' }, 'ARM'), h('span', {}, res.armMnemonic)]),
        ])
      );

      // --- OUTPUT COLUMN ---

      // SHR vs SAR divergence callout when relevant
      if (res.shiftCompare && res.shiftCompare.differs) {
        outCol.appendChild(
          h('div', { className: 'ml-bits-status-banner is-warn', role: 'status' }, [
            h('span', {}, bidiNodes(`שים לב להבדל SHR מול SAR על מספר שלילי (MSB=1): SAR משמר סימן (${res.shiftCompare.arithmetic.signedTwos}), ואילו SHR ממלא אפסים (${res.shiftCompare.logical.signedTwos})!`)),
          ])
        );
      }

      // KPIs
      outCol.appendChild(
        h('div', { className: 'ml-kpi-grid', style: { marginBottom: 0 } }, [
          kpiCard('תוצאה (Hex)', res.result.hex),
          kpiCard('ללא סימן (Unsigned)', res.result.rawUnsigned),
          kpiCard('עם סימן (Two\'s)', res.result.signedTwos),
          kpiCard('ספירת אחדות (Popcount)', res.result.popcount),
        ])
      );

      // Clickable operand registers + Flags
      const regCard = h('div', { className: 'ml-card' }, [
        h('h3', { style: { marginBottom: '0.6rem' } }, 'רגיסטרי סיביות אינטראקטיביים ודגלי מעבד'),
        buildClickableBitStrip({
          bitArray: res.a.bitArray,
          bits: st.bits,
          label: `רגיסטר A: ${res.a.hex}  (unsigned=${res.a.rawUnsigned}, signed=${res.a.signedTwos})`,
          onToggleBit: (bitPos) => {
            st.aRaw ^= (1n << BigInt(bitPos));
            st.presetId = null;
            refreshAll();
          },
        }),
        !opInfo.unary
          ? buildClickableBitStrip({
            bitArray: res.b.bitArray,
            bits: st.bits,
            label: `רגיסטר B: ${res.b.hex}  (unsigned=${res.b.rawUnsigned})`,
            onToggleBit: (bitPos) => {
              st.bRaw ^= (1n << BigInt(bitPos));
              st.presetId = null;
              refreshAll();
            },
          })
          : null,
        h('div', { style: { marginTop: '0.75rem' } }, [
          h('div', { className: 'ml-bits-reg-label' }, bidiNodes(`תוצאה R: ${res.result.binaryGrouped}₂  (${res.result.hex})`)),
          buildFlagsStrip(res.flags, { includeAF: false }),
        ]),
      ]);
      outCol.appendChild(regCard);

      // Hardware flow SVG
      outCol.appendChild(
        h('div', { className: 'ml-plot-card' }, [renderBitwiseFlowSvg(res)])
      );
    }

    host.appendChild(h('h2', { className: 'sr-only' }, bidiNodes('מעבדת פעולות סיביות והזזות (ALU)')));
    host.appendChild(h('div', { className: 'ml-solver-layout' }, [ctrlCard, outCol]));
    refreshAll();
  }

  // =========================================================================
  // SOLVER TAB SHELL (SUB-LAB SWITCHER)
  // =========================================================================
  function renderSolverTab() {
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subHost = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const switcher = h('div', { className: 'ml-bits-subnav ml-no-print', role: 'group', 'aria-label': 'תתי-מעבדות אסמבלי וסיביות' });

    const btns = [];
    function mountSub(id) {
      activeSubLab = id;
      for (const b of btns) {
        const isActive = b.id === activeSubLab;
        b.btn.classList.toggle('is-active', isActive);
        b.btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }
      if (id === 'twos') renderTwosSubLab(subHost);
      else if (id === 'ieee') renderIeeeSubLab(subHost);
      else if (id === 'bases') renderBasesSubLab(subHost);
      else renderBitwiseSubLab(subHost);
    }

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-bits-subnav-btn${activeSubLab === sl.id ? ' is-active' : ''}`,
          'aria-pressed': activeSubLab === sl.id ? 'true' : 'false',
          onClick: () => mountSub(sl.id),
        },
        bidiNodes(sl.label)
      );
      btns.push({ id: sl.id, btn });
      switcher.appendChild(btn);
    }

    wrap.appendChild(switcher);
    wrap.appendChild(subHost);
    mountSub(activeSubLab);
    return wrap;
  }

  // =========================================================================
  // STEP-BY-STEP TAB (SYNCED TO ACTIVE SUB-LAB)
  // =========================================================================
  function renderStepsTab() {
    const wrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const switcher = h('div', { className: 'ml-bits-subnav ml-no-print', role: 'group', 'aria-label': 'בחירת תת-מעבדה לפתרון צעד-אחר-צעד' });
    const stepsContent = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1rem' } });
    const subBtns = [];

    for (const sl of subLabs) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `ml-btn ml-bits-subnav-btn${activeSubLab === sl.id ? ' is-active' : ''}`,
          'aria-pressed': activeSubLab === sl.id ? 'true' : 'false',
          onClick: () => {
            activeSubLab = sl.id;
            for (const b of subBtns) {
              const isActive = b.id === activeSubLab;
              b.btn.classList.toggle('is-active', isActive);
              b.btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            }
            fillSteps();
          },
        },
        bidiNodes(sl.label)
      );
      subBtns.push({ id: sl.id, btn });
      switcher.appendChild(btn);
    }

    function fillSteps() {
      clear(stepsContent);
      try {
        let steps = [];
        let heading = '';
        let previewSvg = null;

        if (activeSubLab === 'twos') {
          const st = state.twos;
          const arith = addSubTwosComplement(st.aRaw, st.bRaw, st.bits, st.op);
          steps = buildTwosComplementSteps(arith);
          heading = `פתרון צעד-אחר-צעד: אריתמטיקת משלים ל-2 (${st.bits}-bit)`;
          previewSvg = renderCarryChainSvg(arith);
        } else if (activeSubLab === 'ieee') {
          const st = state.ieee;
          let enc = decodeIEEE754(st.rawBig, st.precision);
          try {
            const probe = encodeIEEE754(st.inputText, st.precision);
            if (probe.rawBig === st.rawBig) enc = probe;
          } catch (_) {
            // bit-level state
          }
          steps = buildIEEE754Steps(enc);
          heading = `פתרון צעד-אחר-צעד: ניתוח IEEE-754 (${enc.format.shortName})`;
          previewSvg = renderIeeeAnatomySvg(enc);
        } else if (activeSubLab === 'bases') {
          const st = state.bases;
          const conv = convertBase(st.input, st.fromBase, st.toBase, { maxFracDigits: st.maxFracDigits });
          steps = buildBaseConversionSteps(conv);
          heading = `פתרון צעד-אחר-צעד: המרה מבסיס ${st.fromBase} לבסיס ${st.toBase}`;
          previewSvg = renderBaseGroupingSvg(conv);
        } else {
          const st = state.bitwise;
          const res = evalBitwiseOp({
            a: st.aRaw,
            b: st.bRaw,
            op: st.op,
            bits: st.bits,
            shiftAmount: st.shiftAmount,
          });
          steps = buildBitwiseSteps(res);
          heading = `פתרון צעד-אחר-צעד: פעולת ${st.op} (${st.bits}-bit)`;
          previewSvg = renderBitwiseFlowSvg(res);
        }

        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-card-header', style: { marginBottom: '0.5rem' } }, [
              h('div', {}, [
                h('h2', { style: { marginBottom: '0.15rem' } }, bidiNodes(heading)),
                h('p', { style: { marginBottom: 0, fontSize: 'var(--text-sm)' } }, 'השלבים משקפים בזמן אמת את הערכים והסיביות שהוגדרו במעבדה האינטראקטיבית.'),
              ]),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ml-btn ml-no-print',
                  onClick: () => tabBar.select('solver'),
                },
                'ערוך נתונים במעבדה'
              ),
            ]),
            previewSvg ? h('div', { className: 'ml-plot-card' }, [previewSvg]) : null,
          ])
        );
        stepsContent.appendChild(createStepsView(steps));
      } catch (err) {
        stepsContent.appendChild(
          h('div', { className: 'ml-card' }, [
            h('div', { className: 'ml-feedback is-wrong', role: 'alert' }, bidiNodes(`שגיאה בנתונים הנוכחיים: ${translateBitsErrorHe(err)}`)),
          ])
        );
      }
    }

    wrap.appendChild(switcher);
    wrap.appendChild(stepsContent);
    fillSteps();
    return wrap;
  }

  // =========================================================================
  // MAIN TAB ROUTER
  // =========================================================================
  function renderTab(tabId) {
    activeTab = tabId;
    body.setAttribute('aria-labelledby', `bits-tab-${tabId}`);
    destroyResources();
    clear(body);

    if (tabId === 'theory') {
      body.appendChild(renderBitsTheory());
    } else if (tabId === 'solver') {
      body.appendChild(renderSolverTab());
    } else if (tabId === 'steps') {
      body.appendChild(renderStepsTab());
    } else {
      body.appendChild(
        createPracticeRunner({
          moduleId: 'bits',
          generateProblems: generateBitsProblems,
          storage,
        })
      );
    }
  }

  const tabBar = createTabBar(tabs, activeTab, renderTab, {
    idPrefix: 'bits-tab',
    panelId: 'bits-tabpanel',
    ariaLabel: 'לשוניות מודול אסמבלי וייצוג סיביות',
  });
  container.appendChild(header);
  container.appendChild(tabBar.element);
  container.appendChild(body);
  renderTab(activeTab);

  return () => {
    destroyResources();
  };
}
