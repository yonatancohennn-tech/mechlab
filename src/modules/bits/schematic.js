/**
 * Dynamic printable SVG schematics for Module 7 (Assembly & Bit Representations):
 * 1. Modular Number Circle (Two's complement wraparound ring + signed OF / unsigned CF seams)
 * 2. N-bit Ripple-Carry Binary Addition/Subtraction chain highlighting Cin(MSB) XOR Cout(MSB) = OF
 * 3. IEEE-754 Single/Double Bit-Field Anatomy & Endianness diagram
 * 4. Binary ↔ Hex (4-bit Nibble) & Binary ↔ Octal (3-bit Triplet) Grouping Schematic
 * 5. Bitwise Logic / Shift / Rotate Hardware Dataflow Schematic
 */

import { createSvg, svgEl, drawArrow } from '../../plot/svg.js';

/**
 * 1. Modular Two's Complement Ring SVG showing A, B, Result, and the CF / OF wraparound seams.
 */
export function renderTwosClockSvg(arithRes) {
  const w = 540;
  const hgt = 250;
  const svg = createSvg(w, hgt, { 'aria-label': 'מעגל מודולרי של משלים ל-2 המציג את גבולות הגלישה CF ו-OF' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const cx = 165;
  const cy = 128;
  const r = 84;
  const { bits, a, b, result, flags, op } = arithRes;
  const mod = 2 ** bits;

  const angleOfUnsigned = (u) => -Math.PI / 2 + (u / mod) * 2 * Math.PI;

  // Semicircle background shading: right = non-negative, left = negative
  svg.appendChild(svgEl('path', {
    d: `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r}`,
    fill: 'none',
    stroke: 'var(--success)',
    'stroke-width': 6,
    opacity: 0.28,
  }));
  svg.appendChild(svgEl('path', {
    d: `M ${cx} ${cy + r} A ${r} ${r} 0 0 1 ${cx} ${cy - r}`,
    fill: 'none',
    stroke: 'var(--series-2)',
    'stroke-width': 6,
    opacity: 0.28,
  }));
  svg.appendChild(svgEl('circle', { cx, cy, r, fill: 'none', stroke: 'var(--border-strong)', 'stroke-width': 1.5 }));

  // Unsigned Carry Seam (between 2^N - 1 and 0, slightly CCW from top)
  const cfAng = -Math.PI / 2 - Math.PI / Math.min(mod, 32);
  svg.appendChild(svgEl('line', {
    x1: cx + (r - 14) * Math.cos(cfAng),
    y1: cy + (r - 14) * Math.sin(cfAng),
    x2: cx + (r + 14) * Math.cos(cfAng),
    y2: cy + (r + 14) * Math.sin(cfAng),
    stroke: flags.CF ? 'var(--warning)' : 'var(--plot-zero)',
    'stroke-width': flags.CF ? 3 : 1.8,
    'stroke-dasharray': '3,2',
  }));
  svg.appendChild(svgEl('text', {
    x: 82,
    y: cy - r - 18,
    fill: flags.CF ? 'var(--warning)' : 'var(--text-muted)',
    'text-anchor': 'middle',
    'font-size': 9.5,
    'font-weight': 700,
  }, ['גבול CF (0 | MaxU)']));

  // Signed Overflow Seam (between +MaxS and -MinS, slightly CW from bottom)
  const ofAng = Math.PI / 2 - Math.PI / Math.min(mod, 32);
  svg.appendChild(svgEl('line', {
    x1: cx + (r - 14) * Math.cos(ofAng),
    y1: cy + (r - 14) * Math.sin(ofAng),
    x2: cx + (r + 14) * Math.cos(ofAng),
    y2: cy + (r + 14) * Math.sin(ofAng),
    stroke: flags.OF ? 'var(--danger)' : 'var(--plot-zero)',
    'stroke-width': flags.OF ? 3 : 1.8,
    'stroke-dasharray': '3,2',
  }));
  svg.appendChild(svgEl('text', {
    x: cx,
    y: cy + r + 26,
    fill: flags.OF ? 'var(--danger)' : 'var(--text-muted)',
    'text-anchor': 'middle',
    'font-size': 9.5,
    'font-weight': 700,
  }, [`גבול OF (+${a.range.maxSigned} | ${a.range.minSigned})`]));

  // Landmark ticks around circle
  const tickCount = bits === 4 ? 16 : 8;
  for (let i = 0; i < tickCount; i++) {
    const u = Math.round((i / tickCount) * mod);
    const ang = angleOfUnsigned(u);
    svg.appendChild(svgEl('line', {
      x1: cx + (r - 4) * Math.cos(ang),
      y1: cy + (r - 4) * Math.sin(ang),
      x2: cx + (r + 4) * Math.cos(ang),
      y2: cy + (r + 4) * Math.sin(ang),
      stroke: 'var(--plot-axis)',
      'stroke-width': 1.2,
    }));
  }

  // Cardinal value labels (compact power-of-2 form for >= 16 bits to prevent clipping)
  const qPosLabel = bits >= 16 ? `+2^${bits - 2}` : `+${Math.floor(mod / 4)}`;
  const qNegLabel = bits >= 16 ? `−2^${bits - 2}` : `−${Math.floor(mod / 4)}`;
  svg.appendChild(svgEl('text', { x: cx + 6, y: cy - r - 9, fill: 'var(--text-primary)', 'text-anchor': 'start', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['0']));
  svg.appendChild(svgEl('text', { x: cx + r + 9, y: cy + 4, fill: 'var(--success)', 'text-anchor': 'start', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [qPosLabel]));
  svg.appendChild(svgEl('text', { x: cx - r - 9, y: cy + 4, fill: 'var(--series-2)', 'text-anchor': 'end', 'font-size': 10, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [qNegLabel]));

  // Draw pointers for A and Result
  const angA = angleOfUnsigned(a.rawUnsigned);
  const angR = angleOfUnsigned(result.rawUnsigned);
  const ax = cx + (r - 12) * Math.cos(angA);
  const ay = cy + (r - 12) * Math.sin(angA);
  const rx = cx + (r - 2) * Math.cos(angR);
  const ry = cy + (r - 2) * Math.sin(angR);

  // Dashed vector for A
  svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: ax, y2: ay, stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-dasharray': '4,3' }));
  svg.appendChild(svgEl('circle', { cx: cx + r * Math.cos(angA), cy: cy + r * Math.sin(angA), r: 5, fill: 'var(--accent)' }));

  // Solid arrow for Result
  svg.appendChild(drawArrow(cx, cy, rx, ry, { color: flags.OF ? 'var(--danger)' : 'var(--series-3)', strokeWidth: 2.6, headSize: 8 }));

  // Center label
  svg.appendChild(svgEl('circle', { cx, cy, r: 4, fill: 'var(--text-primary)' }));

  // Right legend & status summary panel
  const lx = 310;
  svg.appendChild(svgEl('rect', { x: lx, y: 18, width: 214, height: 214, rx: 6, fill: 'var(--surface-elevated)', stroke: 'var(--border)', 'stroke-width': 1 }));
  svg.appendChild(svgEl('text', { x: lx + 107, y: 40, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [`סיכום מודולרי (${bits}-bit)`]));

  const opSym = op === 'add' ? '+' : '−';
  const compactSummary = bits >= 32;
  const lines = compactSummary
    ? [
        { label: `A = ${a.signedTwos} (${a.hex})`, color: 'var(--accent)' },
        { label: `B = ${b.signedTwos} (${b.hex})`, color: 'var(--text-secondary)' },
        { label: `Exact = ${arithRes.exactSigned}`, color: 'var(--text-primary)' },
        { label: `R = ${result.signedTwos} (${result.hex})`, color: flags.OF ? 'var(--danger)' : 'var(--series-3)' },
        { label: `Unsigned = ${result.rawUnsigned}`, color: 'var(--text-secondary)' },
        { label: `OF = ${flags.OF}  |  CF = ${flags.CF}`, color: flags.OF ? 'var(--danger)' : 'var(--success)' },
        { label: `ZF = ${flags.ZF}  |  SF = ${flags.SF}  |  PF = ${flags.PF}`, color: 'var(--text-muted)' },
      ]
    : [
        { label: `A = ${a.signedTwos} (${a.hex})`, color: 'var(--accent)' },
        { label: `B = ${b.signedTwos} (${b.hex})`, color: 'var(--text-secondary)' },
        { label: `A ${opSym} B (exact) = ${arithRes.exactSigned}`, color: 'var(--text-primary)' },
        { label: `Register R = ${result.signedTwos} (${result.hex})`, color: flags.OF ? 'var(--danger)' : 'var(--series-3)' },
        { label: `Unsigned R = ${result.rawUnsigned}`, color: 'var(--text-secondary)' },
        { label: `OF = ${flags.OF}  |  CF = ${flags.CF}`, color: flags.OF ? 'var(--danger)' : 'var(--success)' },
        { label: `ZF = ${flags.ZF}  |  SF = ${flags.SF}  |  PF = ${flags.PF}`, color: 'var(--text-muted)' },
      ];

  lines.forEach((ln, i) => {
    svg.appendChild(svgEl('text', {
      x: lx + 12,
      y: 68 + i * 23,
      fill: ln.color,
      'text-anchor': 'start',
      'font-size': compactSummary ? 9 : 10.5,
      'font-weight': i === 3 || i === 5 ? 700 : 500,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [ln.label]));
  });

  return svg;
}

/**
 * 2. N-bit Ripple-Carry Addition/Subtraction Schematic showing Cin(MSB) and Cout(MSB).
 */
export function renderCarryChainSvg(arithRes) {
  const { bits, columns, cInMSB, cOutMSB, flags, op } = arithRes;
  const compact32 = bits > 16;
  const shownCols = compact32
    ? [...columns.slice(0, 6), { ellipsis: true }, ...columns.slice(-6)]
    : columns;

  const colW = compact32 ? 32 : bits <= 8 ? 46 : 29;
  const leftLabelW = 86;
  const w = Math.max(520, leftLabelW + shownCols.length * colW + 46);
  const hgt = 176;

  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים חיבור בינארי טור-אחר-טור ושרשרת הנשא' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const rowY = { idx: 22, carry: 48, a: 76, b: 102, line: 115, r: 136 };
  const rowLabels = [
    { y: rowY.carry, txt: 'Carry (C)', color: 'var(--warning)' },
    { y: rowY.a, txt: 'A', color: 'var(--accent)' },
    { y: rowY.b, txt: op === 'sub' ? '~B (+1)' : 'B', color: 'var(--series-2)' },
    { y: rowY.r, txt: 'Result (R)', color: 'var(--series-3)' },
  ];

  for (const rl of rowLabels) {
    svg.appendChild(svgEl('text', {
      x: 14,
      y: rl.y,
      fill: rl.color,
      'text-anchor': 'start',
      'font-size': 11,
      'font-weight': 700,
      'font-family': 'var(--font-mono)',
      direction: 'ltr',
    }, [rl.txt]));
  }

  // Carry-out box to the left of MSB
  const xStart = leftLabelW + 30;
  svg.appendChild(svgEl('rect', {
    x: leftLabelW - 4,
    y: rowY.carry - 15,
    width: 28,
    height: 22,
    rx: 4,
    fill: cOutMSB ? 'var(--warning-soft)' : 'var(--surface-elevated)',
    stroke: cOutMSB ? 'var(--warning)' : 'var(--border-strong)',
    'stroke-width': 1.5,
  }));
  svg.appendChild(svgEl('text', {
    x: leftLabelW + 10,
    y: rowY.carry,
    fill: cOutMSB ? 'var(--warning)' : 'var(--text-muted)',
    'text-anchor': 'middle',
    'font-size': 11.5,
    'font-weight': 800,
    'font-family': 'var(--font-mono)',
    direction: 'ltr',
  }, [String(cOutMSB)]));
  svg.appendChild(svgEl('text', {
    x: leftLabelW + 10,
    y: rowY.idx,
    fill: 'var(--warning)',
    'text-anchor': 'middle',
    'font-size': 8.5,
    'font-weight': 700,
    'font-family': 'var(--font-mono)',
    direction: 'ltr',
  }, ['Cout']));

  shownCols.forEach((col, i) => {
    const cx = xStart + i * colW + colW * 0.5;
    if (col.ellipsis) {
      for (const y of [rowY.carry, rowY.a, rowY.b, rowY.r]) {
        svg.appendChild(svgEl('text', { x: cx, y, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 13, 'font-family': 'var(--font-mono)' }, ['…']));
      }
      return;
    }

    const isMsb = col.bitPos === bits - 1;
    if (isMsb) {
      svg.appendChild(svgEl('rect', {
        x: cx - colW * 0.45,
        y: 8,
        width: colW * 0.9,
        height: 138,
        rx: 5,
        fill: flags.OF ? 'var(--danger-soft)' : 'var(--accent-soft)',
        opacity: 0.45,
      }));
    }

    svg.appendChild(svgEl('text', { x: cx, y: rowY.idx, fill: isMsb ? 'var(--danger)' : 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9, 'font-weight': isMsb ? 700 : 500, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [isMsb ? `b${col.bitPos}*` : `b${col.bitPos}`]));
    svg.appendChild(svgEl('text', { x: cx, y: rowY.carry, fill: isMsb ? 'var(--danger)' : 'var(--warning)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(col.cIn)]));
    svg.appendChild(svgEl('text', { x: cx, y: rowY.a, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(col.a)]));
    svg.appendChild(svgEl('text', { x: cx, y: rowY.b, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(col.bEff)]));
    svg.appendChild(svgEl('text', { x: cx, y: rowY.r, fill: isMsb ? 'var(--danger)' : 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(col.r)]));
  });

  // Separator line
  svg.appendChild(svgEl('line', {
    x1: leftLabelW - 4,
    y1: rowY.line,
    x2: xStart + shownCols.length * colW,
    y2: rowY.line,
    stroke: 'var(--plot-axis)',
    'stroke-width': 1.8,
  }));

  // Bottom OF XOR rule readout
  svg.appendChild(svgEl('text', {
    x: w * 0.5,
    y: 164,
    fill: flags.OF ? 'var(--danger)' : 'var(--success)',
    'text-anchor': 'middle',
    'font-size': 9.8,
    'font-weight': 700,
  }, [`${flags.OF ? 'גלישה עם סימן!' : 'ללא גלישה עם סימן'} — OF = C_in(MSB) ⊕ C_out(MSB) = ${cInMSB} ⊕ ${cOutMSB} = ${flags.OF}`]));

  return svg;
}

/**
 * 3. IEEE-754 Bit-Field Anatomy & Memory Endianness SVG.
 */
export function renderIeeeAnatomySvg(enc) {
  const fmt = enc.format;
  const leBytes = enc.bytes.littleEndian;
  const isWide = leBytes.length > 4;
  const w = 580;
  const hgt = isWide ? 208 : 178;
  const svg = createSvg(w, hgt, { 'aria-label': `תרשים שדות תקן IEEE-754 עבור ${enc.hex}` });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  svg.appendChild(svgEl('text', { x: w * 0.5, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': isWide ? 10 : 11.5, 'font-weight': 700 }, [`מבנה ${fmt.shortName}: ${enc.hex} — ${enc.categoryHe}`]));

  const yBox = 34;
  const boxH = 44;
  // Sign box
  svg.appendChild(svgEl('rect', { x: 18, y: yBox, width: 48, height: boxH, rx: 5, fill: 'var(--danger-soft)', stroke: 'var(--danger)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 42, y: yBox + 16, fill: 'var(--danger)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700 }, ['S (1)']));
  svg.appendChild(svgEl('text', { x: 42, y: yBox + 34, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [enc.signBit]));
  svg.appendChild(svgEl('text', { x: 42, y: yBox + 57, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`b${fmt.totalBits - 1}`]));

  // Exponent box
  svg.appendChild(svgEl('rect', { x: 74, y: yBox, width: 158, height: boxH, rx: 5, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 153, y: yBox + 16, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700 }, [`E (${fmt.expBits} bits, Bias=${fmt.bias})`]));
  svg.appendChild(svgEl('text', { x: 153, y: yBox + 34, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [enc.expBitsStr]));
  const expCaption = enc.category === 'normal'
    ? `E=${enc.expRaw} ⇒ e=${enc.unbiasedExp}`
    : enc.category === 'subnormal'
      ? `E=0 ⇒ e_eff=${enc.unbiasedExp}`
      : `E=${enc.expRaw} (special)`;
  svg.appendChild(svgEl('text', { x: 153, y: yBox + 57, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [expCaption]));

  // Mantissa box
  svg.appendChild(svgEl('rect', { x: 240, y: yBox, width: 322, height: boxH, rx: 5, fill: 'var(--success-soft)', stroke: 'var(--success)', 'stroke-width': 2 }));
  svg.appendChild(svgEl('text', { x: 401, y: yBox + 16, fill: 'var(--success)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700 }, [`M (${fmt.fracBits} bits, implicit=${enc.implicitBit})`]));
  const mantDisplay = fmt.fracBits <= 23
    ? enc.fracBitsStr
    : `${enc.fracBitsStr.slice(0, 20)}…${enc.fracBitsStr.slice(-12)}`;
  svg.appendChild(svgEl('text', { x: 401, y: yBox + 34, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.2, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [mantDisplay]));
  svg.appendChild(svgEl('text', { x: 401, y: yBox + 57, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 9, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`bits ${fmt.fracBits - 1}..0`]));

  // Formula line
  const decPreview = enc.exactDecimal.length > 26 ? `${enc.exactDecimal.slice(0, 24)}…` : enc.exactDecimal;
  let formulaLine = '';
  if (enc.category === 'normal') {
    formulaLine = `x = (${enc.sign ? '−1' : '+1'}) × ${enc.significandFloat.toPrecision(7)} × 2^(${enc.unbiasedExp}) = ${decPreview}`;
  } else if (enc.category === 'subnormal') {
    formulaLine = `x = (${enc.sign ? '−1' : '+1'}) × 0.${enc.fracBitsStr.slice(0, 12)}…₂ × 2^(${enc.unbiasedExp}) ≈ ${enc.value.toExponential(5)}`;
  } else {
    formulaLine = `Special IEEE-754 value: ${decPreview}   |   Hex: ${enc.hex}`;
  }
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 118, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': isWide ? 9.5 : 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [formulaLine]));

  // Memory layout comparison (Big-Endian vs Little-Endian bytes)
  const byteY = 136;
  if (isWide) {
    const bw = 46;
    const gap = 6;
    svg.appendChild(svgEl('text', { x: 24, y: byteY + 15, fill: 'var(--text-muted)', 'text-anchor': 'start', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['LE (x86):']));
    leBytes.forEach((byteHex, idx) => {
      const bx = 96 + idx * (bw + gap);
      svg.appendChild(svgEl('rect', { x: bx, y: byteY, width: bw, height: 22, rx: 4, fill: 'var(--surface-elevated)', stroke: 'var(--border-strong)', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('text', { x: bx + bw * 0.5, y: byteY + 15, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [byteHex]));
    });

    const beY = byteY + 30;
    svg.appendChild(svgEl('text', { x: 24, y: beY + 15, fill: 'var(--text-muted)', 'text-anchor': 'start', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['BE (Net):']));
    enc.bytes.bigEndian.forEach((byteHex, idx) => {
      const bx = 96 + idx * (bw + gap);
      svg.appendChild(svgEl('rect', { x: bx, y: beY, width: bw, height: 22, rx: 4, fill: 'var(--surface-elevated)', stroke: 'var(--border-strong)', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('text', { x: bx + bw * 0.5, y: beY + 15, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [byteHex]));
    });
  } else {
    const bw = 46;
    svg.appendChild(svgEl('text', { x: 24, y: byteY + 14, fill: 'var(--text-muted)', 'text-anchor': 'start', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['LE (x86):']));
    leBytes.forEach((byteHex, idx) => {
      const bx = 92 + idx * (bw + 4);
      svg.appendChild(svgEl('rect', { x: bx, y: byteY, width: bw, height: 22, rx: 4, fill: 'var(--surface-elevated)', stroke: 'var(--border-strong)', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('text', { x: bx + bw * 0.5, y: byteY + 15, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [byteHex]));
    });

    const beStart = 325;
    svg.appendChild(svgEl('text', { x: beStart, y: byteY + 14, fill: 'var(--text-muted)', 'text-anchor': 'start', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['BE:']));
    enc.bytes.bigEndian.forEach((byteHex, idx) => {
      const bx = beStart + 30 + idx * (bw + 4);
      svg.appendChild(svgEl('rect', { x: bx, y: byteY, width: bw, height: 22, rx: 4, fill: 'var(--surface-elevated)', stroke: 'var(--border-strong)', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('text', { x: bx + bw * 0.5, y: byteY + 15, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [byteHex]));
    });
  }

  return svg;
}

/**
 * 4. Binary ↔ Hex (4-bit Nibbles) and Binary ↔ Octal (3-bit Triplets) Grouping Schematic.
 */
export function renderBaseGroupingSvg(conv) {
  const { hexGroups, octGroups } = conv;
  const maxGroups = 8;
  const showHex = hexGroups.slice(-maxGroups);
  const showOct = octGroups.slice(-Math.min(10, octGroups.length));

  const w = 560;
  const hgt = 190;
  const svg = createSvg(w, hgt, { 'aria-label': 'תרשים קיבוץ סיביות לרביעיות הקסדצימליות ושלשות אוקטליות' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  // Row 1: 4-bit Hex Nibbles
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 20, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['קיבוץ רביעיות סיביות (4-bit Nibble → Hex, בסיס 16)']));
  const hexSlot = Math.min(64, (w - 40) / Math.max(1, showHex.length));
  const hexStart = (w - showHex.length * hexSlot) * 0.5;

  showHex.forEach((g, idx) => {
    const x = hexStart + idx * hexSlot;
    const cx = x + hexSlot * 0.5;
    svg.appendChild(svgEl('rect', { x: x + 4, y: 28, width: hexSlot - 8, height: 24, rx: 4, fill: 'var(--surface-elevated)', stroke: 'var(--accent)', 'stroke-width': 1.4 }));
    svg.appendChild(svgEl('text', { x: cx, y: 44, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [g.bits]));
    svg.appendChild(drawArrow(cx, 54, cx, 67, { color: 'var(--accent)', strokeWidth: 1.5, headSize: 5 }));
    svg.appendChild(svgEl('rect', { x: cx - 15, y: 69, width: 30, height: 22, rx: 4, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.4 }));
    svg.appendChild(svgEl('text', { x: cx, y: 84, fill: 'var(--accent)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [g.hex]));
  });

  // Row 2: 3-bit Octal Triplets
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 112, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }, ['קיבוץ שלשות סיביות (3-bit Triplet → Octal, בסיס 8)']));
  const octSlot = Math.min(52, (w - 40) / Math.max(1, showOct.length));
  const octStart = (w - showOct.length * octSlot) * 0.5;

  showOct.forEach((g, idx) => {
    const x = octStart + idx * octSlot;
    const cx = x + octSlot * 0.5;
    svg.appendChild(svgEl('rect', { x: x + 3, y: 120, width: octSlot - 6, height: 22, rx: 4, fill: 'var(--surface-elevated)', stroke: 'var(--series-3)', 'stroke-width': 1.3 }));
    svg.appendChild(svgEl('text', { x: cx, y: 135, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [g.bits]));
    svg.appendChild(drawArrow(cx, 144, cx, 155, { color: 'var(--series-3)', strokeWidth: 1.4, headSize: 5 }));
    svg.appendChild(svgEl('rect', { x: cx - 13, y: 157, width: 26, height: 21, rx: 4, fill: 'var(--success-soft)', stroke: 'var(--series-3)', 'stroke-width': 1.3 }));
    svg.appendChild(svgEl('text', { x: cx, y: 171, fill: 'var(--series-3)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [g.oct]));
  });

  return svg;
}

/**
 * 5. Bitwise ALU & Shift/Rotate Hardware Flow SVG.
 */
export function renderBitwiseFlowSvg(res) {
  const { op, bits, a, b, result, shiftAmount, flags } = res;
  const w = 560;
  const hgt = 192;
  const svg = createSvg(w, hgt, { 'aria-label': `תרשים זרימת סיביות עבור פעולת ${op}` });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: hgt, rx: 6, fill: 'var(--plot-bg)' }));

  const isShift = op === 'SHL' || op === 'SHR' || op === 'SAR' || op === 'ROL' || op === 'ROR';

  // For BSWAP, show byte-level crossing diagram!
  if (op === 'BSWAP') {
    const bytesIn = a.bytes.bigEndian;
    const bytesOut = result.bytes.bigEndian;
    const nBytes = bytesIn.length;
    const slotW = Math.min(110, (w - 80) / Math.max(1, nBytes));
    const startX = (w - nBytes * slotW) * 0.5;
    svg.appendChild(svgEl('text', { x: w * 0.5, y: 22, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700 }, [`היפוך סדר בתים (${res.x86Mnemonic} / ${res.armMnemonic})`]));

    const palette = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];
    for (let i = 0; i < nBytes; i++) {
      const xIn = startX + i * slotW + slotW * 0.5;
      const xOut = startX + (nBytes - 1 - i) * slotW + slotW * 0.5;
      const col = palette[i % palette.length];
      svg.appendChild(svgEl('rect', { x: xIn - 28, y: 38, width: 56, height: 32, rx: 5, fill: 'var(--surface-elevated)', stroke: col, 'stroke-width': 2 }));
      svg.appendChild(svgEl('text', { x: xIn, y: 59, fill: col, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`0x${bytesIn[i]}`]));
      svg.appendChild(drawArrow(xIn, 72, xOut, 122, { color: col, strokeWidth: 2, headSize: 7 }));
      svg.appendChild(svgEl('rect', { x: xOut - 28, y: 126, width: 56, height: 32, rx: 5, fill: 'var(--surface-elevated)', stroke: col, 'stroke-width': 2 }));
      svg.appendChild(svgEl('text', { x: xOut, y: 147, fill: col, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`0x${bytesOut[nBytes - 1 - i]}`]));
    }
    svg.appendChild(svgEl('text', { x: w * 0.5, y: 178, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`${a.hex}  ⇄  ${result.hex}`]));
    return svg;
  }

  // Show bit-level visualization (up to 16 bits full; for 32-bit show nibbles compactly)
  const displayBits = bits <= 16 ? bits : 16;
  const aSlice = bits <= 16 ? a.bitArray : [...a.bitArray.slice(0, 8), ...a.bitArray.slice(-8)];
  const bSlice = bits <= 16 ? b.bitArray : [...b.bitArray.slice(0, 8), ...b.bitArray.slice(-8)];
  const rSlice = bits <= 16 ? result.bitArray : [...result.bitArray.slice(0, 8), ...result.bitArray.slice(-8)];
  const cellW = displayBits <= 8 ? 44 : 28;
  const rowW = displayBits * cellW;
  const startX = (w - rowW) * 0.5;

  svg.appendChild(svgEl('text', { x: w * 0.5, y: 20, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`${res.x86Mnemonic}   |   ARM: ${res.armMnemonic}`]));

  if (isShift) {
    const yTop = 40;
    const yBot = 128;
    const k = shiftAmount;

    for (let i = 0; i < displayBits; i++) {
      const x = startX + i * cellW;
      const cx = x + cellW * 0.5;
      const isMsb = i === 0;
      svg.appendChild(svgEl('rect', {
        x: x + 2,
        y: yTop,
        width: cellW - 4,
        height: 28,
        rx: 4,
        fill: isMsb ? 'var(--danger-soft)' : 'var(--accent-soft)',
        stroke: isMsb ? 'var(--danger)' : 'var(--accent)',
        'stroke-width': 1.4,
      }));
      svg.appendChild(svgEl('text', { x: cx, y: yTop + 19, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(aSlice[i])]));

      svg.appendChild(svgEl('rect', {
        x: x + 2,
        y: yBot,
        width: cellW - 4,
        height: 28,
        rx: 4,
        fill: 'var(--success-soft)',
        stroke: 'var(--success)',
        'stroke-width': 1.5,
      }));
      svg.appendChild(svgEl('text', { x: cx, y: yBot + 19, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(rSlice[i])]));

      // Draw transfer arrows (only when full width is shown)
      if (bits <= 16) {
        if (op === 'SHL' && i - k >= 0) {
          const tx = startX + (i - k) * cellW + cellW * 0.5;
          svg.appendChild(drawArrow(cx, yTop + 30, tx, yBot - 3, { color: 'var(--accent)', strokeWidth: 1.5, headSize: 5 }));
        } else if ((op === 'SHR' || op === 'SAR') && i + k < displayBits) {
          const tx = startX + (i + k) * cellW + cellW * 0.5;
          svg.appendChild(drawArrow(cx, yTop + 30, tx, yBot - 3, { color: 'var(--accent)', strokeWidth: 1.5, headSize: 5 }));
        } else if (op === 'ROL') {
          const dst = (i - (k % displayBits) + displayBits) % displayBits;
          const wrapped = i - (k % displayBits) < 0;
          const tx = startX + dst * cellW + cellW * 0.5;
          svg.appendChild(drawArrow(cx, yTop + 30, tx, yBot - 3, { color: wrapped ? 'var(--series-2)' : 'var(--accent)', strokeWidth: wrapped ? 1.8 : 1.4, headSize: 5 }));
        } else if (op === 'ROR') {
          const dst = (i + (k % displayBits)) % displayBits;
          const wrapped = i + (k % displayBits) >= displayBits;
          const tx = startX + dst * cellW + cellW * 0.5;
          svg.appendChild(drawArrow(cx, yTop + 30, tx, yBot - 3, { color: wrapped ? 'var(--series-2)' : 'var(--accent)', strokeWidth: wrapped ? 1.8 : 1.4, headSize: 5 }));
        }
      }
    }

    // Sign-bit replication fan-out arrows for SAR
    if (op === 'SAR' && bits <= 16) {
      const msbX = startX + cellW * 0.5;
      for (let j = 0; j < Math.min(k, displayBits); j++) {
        const tx = startX + j * cellW + cellW * 0.5;
        svg.appendChild(drawArrow(msbX, yTop + 30, tx, yBot - 3, { color: 'var(--danger)', strokeWidth: 2, headSize: 6 }));
      }
    }

    // CF indicator
    const cfLabel = op === 'SAR'
      ? `SAR משכפל סיבית סימן (MSB=${a.msb}) משמאל  |  CF = ${flags.CF}`
      : op === 'SHR'
        ? `SHR מכניס 0 משמאל  |  CF = ${flags.CF}`
        : op === 'SHL'
          ? `SHL מכניס 0 מימין  |  CF = ${flags.CF}`
          : `${op} מסובב ב-${k} סיביות  |  CF = ${flags.CF}`;
    svg.appendChild(svgEl('text', { x: w * 0.5, y: 178, fill: 'var(--warning)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700 }, [cfLabel]));
    return svg;
  }

  // Logic gate rows: A, [B], Result
  const isUnary = op === 'NOT';
  const yA = 38;
  const yB = 78;
  const yR = isUnary ? 104 : 128;

  svg.appendChild(svgEl('text', { x: Math.max(12, startX - 38), y: yA + 18, fill: 'var(--accent)', 'text-anchor': 'start', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['A']));
  if (!isUnary) {
    svg.appendChild(svgEl('text', { x: Math.max(12, startX - 38), y: yB + 18, fill: 'var(--series-2)', 'text-anchor': 'start', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['B']));
  }
  svg.appendChild(svgEl('text', { x: Math.max(12, startX - 38), y: yR + 18, fill: 'var(--series-3)', 'text-anchor': 'start', 'font-size': 11, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, ['R']));

  for (let i = 0; i < displayBits; i++) {
    const x = startX + i * cellW;
    const cx = x + cellW * 0.5;
    svg.appendChild(svgEl('rect', { x: x + 2, y: yA, width: cellW - 4, height: 26, rx: 4, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 1.2 }));
    svg.appendChild(svgEl('text', { x: cx, y: yA + 18, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(aSlice[i])]));

    if (!isUnary) {
      svg.appendChild(svgEl('rect', { x: x + 2, y: yB, width: cellW - 4, height: 26, rx: 4, fill: 'var(--warning-soft)', stroke: 'var(--series-2)', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('text', { x: cx, y: yB + 18, fill: 'var(--text-primary)', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(bSlice[i])]));
    }

    svg.appendChild(svgEl('rect', { x: x + 2, y: yR, width: cellW - 4, height: 28, rx: 4, fill: rSlice[i] ? 'var(--success-soft)' : 'var(--surface-elevated)', stroke: rSlice[i] ? 'var(--success)' : 'var(--border-strong)', 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('text', { x: cx, y: yR + 19, fill: rSlice[i] ? 'var(--success)' : 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [String(rSlice[i])]));
  }

  svg.appendChild(svgEl('line', { x1: startX, y1: yR - 9, x2: startX + rowW, y2: yR - 9, stroke: 'var(--plot-axis)', 'stroke-width': 1.6 }));
  svg.appendChild(svgEl('text', { x: w * 0.5, y: 178, fill: 'var(--text-muted)', 'text-anchor': 'middle', 'font-size': 10.5, 'font-family': 'var(--font-mono)', direction: 'ltr' }, [`${a.hex}${isUnary ? '' : ` ${op} ${b.hex}`} = ${result.hex}  (unsigned=${result.rawUnsigned}, signed=${result.signedTwos})`]));

  return svg;
}
