/**
 * Deterministic generated practice problem bank (10 problems) for Module 7 (Assembly & Bits).
 * Every answer is computed directly via `src/core/bits.js` with full Hebrew step-by-step derivations.
 *
 * Covers:
 * 1. 8-bit Two's complement binary → signed decimal value (number)
 * 2. Negative integer → 8-bit Two's complement binary & hex encoding (choice)
 * 3. 8-bit signed arithmetic (ADD/SUB) wrapped result & OF/CF overflow detection (choice)
 * 4. Number base conversion (Hex or fractional Binary) → exact decimal (number)
 * 5. Decimal integer → Hexadecimal / Binary conversion (choice)
 * 6. IEEE-754 binary32 hex word → exact decoded decimal value (number)
 * 7. Exact dyadic decimal → IEEE-754 binary32 32-bit hex encoding (choice)
 * 8. IEEE-754 special values / ULP / binary representation conceptual check (choice)
 * 9. 8-bit bitwise logic (AND / OR / XOR) on hex bytes → unsigned decimal (number)
 * 10. Arithmetic vs Logical right shift (SAR vs SHR) on signed negative 8-bit integer (number)
 */

import { createRng, randInt, randChoice, shuffle } from '../../core/prng.js';
import {
  decodeIntegerBits,
  encodeTwosComplement,
  addSubTwosComplement,
  encodeIEEE754,
  decodeIEEE754,
  convertBase,
  evalBitwiseOp,
  groupBits,
  toBinPadded,
  toHexPadded,
  buildTwosComplementSteps,
  buildIEEE754Steps,
  buildBaseConversionSteps,
  buildBitwiseSteps,
} from '../../core/bits.js';

function uniqueChoices(rng, correct, distractorList) {
  const seen = new Set([correct.value]);
  const out = [correct];
  for (const d of distractorList) {
    if (!seen.has(d.value)) {
      seen.add(d.value);
      out.push(d);
    }
    if (out.length === 4) break;
  }
  return shuffle(rng, out);
}

/**
 * Generate 10 deterministic seeded Hebrew Assembly & Bits practice problems.
 */
export function generateBitsProblems(seed = 42) {
  const rng = createRng(seed);
  const problems = [];

  // 1. 8-bit Two's complement binary -> signed decimal (negative number, MSB = 1)
  {
    const val = -randInt(rng, 11, 125);
    const enc = encodeTwosComplement(val, 8);
    const activeTerms = enc.terms
      .filter((t) => t.bit === 1)
      .map((t) => (t.isSignBit ? `−${2 ** t.bitPos}` : `+${2 ** t.bitPos}`))
      .join(' ');

    problems.push({
      id: `bits-p1-${seed}`,
      prompt: `נתון רגיסטר בן 8 סיביות המייצג מספר שלם עם סימן בשיטת משלים ל-2 (Two's Complement): ${enc.binaryGrouped}₂ (${enc.hex}). מהו ערכו העשרוני?`,
      formulaHint: `Bits: ${enc.binaryGrouped}₂\nx = −b₇·128 + Σ_{i=0}^{6} b_i·2^i`,
      type: 'number',
      answer: val,
      unit: '',
      absTol: 0.01,
      relTol: 0.001,
      steps: [
        {
          title: 'זיהוי סיבית הסימן (MSB)',
          explanation: 'סיבית ה-MSB היא 1, ולכן המספר שלילי ומשקלה הוא −128.',
          formula: `MSB = 1  ⇒  x < 0   (unsigned = ${enc.rawUnsigned})`,
        },
        {
          title: 'חישוב לפי פולינום המשקלים (או שיטת היפוך + 1)',
          explanation: `ניתן לחשב ישירות ${enc.rawUnsigned} − 256 = ${val}, או להפוך סיביות (${enc.invertedBinary}₂ = ${Math.abs(val) - 1}) ולהוסיף 1 לקבלת |x| = ${Math.abs(val)}.`,
          formula: `x = ${activeTerms} = ${val}`,
          result: `${val}`,
        },
      ],
    });
  }

  // 2. Encode negative integer to 8-bit Two's complement (choice with classic distractors)
  {
    const val = -randInt(rng, 14, 115);
    const mag = Math.abs(val);
    const enc = encodeTwosComplement(val, 8);
    const onesRaw = (~BigInt(mag)) & 0xffn; // classic mistake: forgot +1!
    const signMagRaw = 0x80n | BigInt(mag); // classic mistake: sign-magnitude!
    const wrongAddRaw = (enc.rawUnsignedBig + 2n) & 0xffn;

    const fmtChoice = (uBig) => {
      const bin = groupBits(toBinPadded(uBig, 8), 4);
      const hex = toHexPadded(uBig, 8, true);
      return { value: hex, label: `${bin}₂  (${hex})` };
    };

    const choices = uniqueChoices(rng, fmtChoice(enc.rawUnsignedBig), [
      fmtChoice(onesRaw),
      fmtChoice(signMagRaw),
      fmtChoice(wrongAddRaw),
      fmtChoice((enc.rawUnsignedBig ^ 0x04n) & 0xffn),
    ]);

    problems.push({
      id: `bits-p2-${seed}`,
      prompt: `מהו הייצוג של המספר השלילי ${val} ב-8 סיביות בשיטת משלים ל-2 (Two's Complement)?`,
      formulaHint: `−x ≡ (~|x| + 1) mod 256`,
      type: 'choice',
      answer: enc.hex,
      choices,
      steps: [
        {
          title: `המרת הערך המוחלט |${val}| = ${mag} לבינארי 8 סיביות`,
          explanation: 'רושמים תחילה את הייצוג הבינארי של המספר החיובי.',
          formula: `+${mag} = ${groupBits(enc.derivation.absBinary, 4)}₂`,
        },
        {
          title: 'היפוך כל הסיביות (משלים ל-1) והוספת 1',
          explanation: 'הופכים 0↔1 ומוסיפים 1 לקבלת המשלים ל-2.',
          formula: `~(${mag}) = ${groupBits(enc.derivation.invertedBinary, 4)}₂\n~(${mag}) + 1 = ${enc.binaryGrouped}₂ = ${enc.hex}`,
          result: `${enc.binaryGrouped}₂ (${enc.hex})`,
        },
      ],
    });
  }

  // 3. 8-bit Signed Arithmetic & Overflow / Carry Flag analysis (choice)
  {
    const scenarios = [
      { a: randInt(rng, 70, 115), b: randInt(rng, 40, 80), op: 'add' }, // pos + pos -> OF=1, CF=0
      { a: -randInt(rng, 70, 110), b: -randInt(rng, 40, 75), op: 'add' }, // neg + neg -> OF=1, CF=1
      { a: -randInt(rng, 10, 45), b: randInt(rng, 50, 95), op: 'add' }, // neg + pos -> OF=0, CF=1
      { a: -randInt(rng, 80, 120), b: randInt(rng, 35, 70), op: 'sub' }, // neg - pos -> OF=1, CF=0
    ];
    const sc = randChoice(rng, scenarios);
    const arith = addSubTwosComplement(sc.a, sc.b, 8, sc.op);
    const opSym = sc.op === 'add' ? '+' : '−';
    const rSigned = arith.result.signedTwos;
    const correctKey = `R=${rSigned}|OF=${arith.flags.OF}|CF=${arith.flags.CF}`;

    const mkOpt = (r, of, cf) => ({
      value: `R=${r}|OF=${of}|CF=${cf}`,
      label: `תוצאה ברגיסטר: ${r} (${toHexPadded(BigInt(r) & 0xffn, 8)}), OF=${of}, CF=${cf}`,
    });

    const choices = uniqueChoices(rng, mkOpt(rSigned, arith.flags.OF, arith.flags.CF), [
      mkOpt(rSigned, 1 - arith.flags.OF, arith.flags.CF),
      mkOpt(rSigned, arith.flags.OF, 1 - arith.flags.CF),
      mkOpt(rSigned, 1 - arith.flags.OF, 1 - arith.flags.CF),
    ]);

    problems.push({
      id: `bits-p3-${seed}`,
      prompt: `מעבד 8-bit מבצע את פעולת החשבון (${sc.a}) ${opSym} (${sc.b}) במשלים ל-2. מהי התוצאה הכתובה ברגיסטר (עם סימן) ומהם דגלי הגלישה OF ו-CF (קונבנציית x86)?`,
      formulaHint: `A = ${arith.a.binaryGrouped}₂ (${arith.a.hex})  ${opSym}  B = ${arith.b.binaryGrouped}₂ (${arith.b.hex})\nOF = C_in(MSB) ⊕ C_out(MSB)`,
      type: 'choice',
      answer: correctKey,
      choices,
      steps: buildTwosComplementSteps(arith),
    });
  }

  // 4. Number Base Conversion -> Exact Decimal (Hex integer OR fractional Binary)
  {
    const useFracBin = randInt(rng, 0, 1) === 1;
    if (useFracBin) {
      const intVal = randInt(rng, 5, 29);
      const fracIdx = randChoice(rng, [1, 3, 5, 7]); // /8 exact dyadic: .001, .011, .101, .111
      const fracBin = fracIdx.toString(2).padStart(3, '0');
      const binStr = `${intVal.toString(2)}.${fracBin}`;
      const conv = convertBase(binStr, 2, 10);
      const ans = conv.parsed.valueFloat;

      problems.push({
        id: `bits-p4-${seed}`,
        prompt: `המר את המספר הבינארי השברי (${binStr})₂ לבסיס עשרוני (בסיס 10):`,
        formulaHint: `(${binStr})₂ = Σ b_k · 2^k   (2⁻¹=0.5, 2⁻²=0.25, 2⁻³=0.125)`,
        type: 'number',
        answer: ans,
        unit: '',
        absTol: 0.002,
        relTol: 0.001,
        steps: buildBaseConversionSteps(conv),
      });
    } else {
      const decVal = randInt(rng, 0x120, 0x9ef);
      const hexStr = decVal.toString(16).toUpperCase();
      const conv = convertBase(hexStr, 16, 10);

      problems.push({
        id: `bits-p4-${seed}`,
        prompt: `המר את המספר ההקסדצימלי (0x${hexStr})₁₆ לבסיס עשרוני (בסיס 10):`,
        formulaHint: `(0x${hexStr})₁₆ = d₂·16² + d₁·16¹ + d₀·16⁰`,
        type: 'number',
        answer: decVal,
        unit: '',
        absTol: 0.01,
        relTol: 0.001,
        steps: buildBaseConversionSteps(conv),
      });
    }
  }

  // 5. Decimal -> Hexadecimal conversion (choice)
  {
    const decVal = randInt(rng, 180, 3900);
    const conv = convertBase(String(decVal), 10, 16);
    const hexCorrect = conv.bases.hex.plain;
    const d1 = (decVal + 16).toString(16).toUpperCase();
    const d2 = (decVal ^ 0x12).toString(16).toUpperCase();
    const d3 = Math.max(1, decVal - 15).toString(16).toUpperCase();

    const choices = uniqueChoices(
      rng,
      { value: hexCorrect, label: `0x${hexCorrect}` },
      [
        { value: d1, label: `0x${d1}` },
        { value: d2, label: `0x${d2}` },
        { value: d3, label: `0x${d3}` },
      ]
    );

    problems.push({
      id: `bits-p5-${seed}`,
      prompt: `המר את המספר העשרוני (${decVal})₁₀ לבסיס הקסדצימלי (בסיס 16):`,
      formulaHint: `Divide ${decVal} repeatedly by 16 (remainders 10..15 → A..F)`,
      type: 'choice',
      answer: hexCorrect,
      choices,
      steps: buildBaseConversionSteps(conv),
    });
  }

  // 6. Decode IEEE-754 binary32 hex word -> exact decimal value (number)
  {
    const sign = randChoice(rng, [-1, 1]);
    const intPart = randChoice(rng, [1, 2, 3, 5, 6, 9, 11, 13, 18, 22]);
    const eigths = randChoice(rng, [1, 2, 3, 5, 6, 7]); // exact multiples of 0.125!
    const exactVal = sign * (intPart + eigths / 8);
    const enc = encodeIEEE754(String(exactVal), 'float32');

    problems.push({
      id: `bits-p6-${seed}`,
      prompt: `נתונה מילת IEEE-754 בדיוק יחיד (32 סיביות): ${enc.hex}. פענח את השדות [S | E | M] ומצא את הערך העשרוני המדויק:`,
      formulaHint: `Hex = ${enc.hex}   ⇒   Binary = ${enc.signBit} | ${enc.expBitsStr} | ${enc.fracBitsStr}\nx = (−1)^S · (1 + M/2²³) · 2^(E − 127)`,
      type: 'number',
      answer: exactVal,
      unit: '',
      absTol: 0.005,
      relTol: 0.002,
      steps: buildIEEE754Steps(enc),
    });
  }

  // 7. Encode clean dyadic decimal -> IEEE-754 binary32 hex (choice)
  {
    const candidates = ['-13.625', '-6.75', '19.5', '-11.25', '27.125', '-5.375', '14.75', '-0.625', '9.875'];
    const numStr = randChoice(rng, candidates);
    const enc = encodeIEEE754(numStr, 'float32');
    const raw = enc.rawBig;
    // Plausible IEEE-754 exam distractors:
    const flipSign = toHexPadded(raw ^ 0x80000000n, 32, true);
    const wrongBiasPlus1 = toHexPadded(((BigInt(enc.expRaw + 1) << 23n) | (raw & 0x807fffffn)), 32, true);
    const wrongBiasMinus1 = toHexPadded(((BigInt(enc.expRaw - 1) << 23n) | (raw & 0x807fffffn)), 32, true);
    const shiftedMant = toHexPadded((raw & 0xff800000n) | ((enc.fracRawBig >> 1n) & 0x7fffffn), 32, true);

    const choices = uniqueChoices(rng, { value: enc.hex, label: enc.hex }, [
      { value: flipSign, label: flipSign },
      { value: wrongBiasPlus1, label: wrongBiasPlus1 },
      { value: wrongBiasMinus1, label: wrongBiasMinus1 },
      { value: shiftedMant, label: shiftedMant },
    ]);

    problems.push({
      id: `bits-p7-${seed}`,
      prompt: `קודד את המספר העשרוני ${numStr} לפורמט IEEE-754 בדיוק יחיד (32 סיביות) ובחר את הייצוג ההקסדצימלי המדויק:`,
      formulaHint: `Single precision: 1 sign bit | 8 exp bits (Bias = 127) | 23 mantissa bits`,
      type: 'choice',
      answer: enc.hex,
      choices,
      steps: buildIEEE754Steps(enc),
    });
  }

  // 8. IEEE-754 Special Values & Floating-Point Precision diagnostic (3 randomized variants)
  {
    const variant = randInt(rng, 0, 2);
    if (variant === 0) {
      const specials = [
        { hex: '0xFF800000', ans: 'neg_inf', desc: 'אינסוף שלילי (−∞): S=1, E=255 (11111111₂), M=0' },
        { hex: '0x7FC00000', ans: 'qnan', desc: 'לא-מספר שקט (qNaN): E=255 (כל הסיביות 1) ו-M≠0' },
        { hex: '0x00400000', ans: 'subnormal', desc: 'מספר תת-נורמלי חיובי (Subnormal): E=0 ו-M≠0 (סיבית סמויה 0)' },
        { hex: '0x80000000', ans: 'neg_zero', desc: 'אפס שלילי (−0): S=1, E=0, M=0' },
      ];
      const sp = randChoice(rng, specials);
      const dec = decodeIEEE754(sp.hex, 'float32');
      const choices = shuffle(rng, [
        { value: 'neg_inf', label: 'אינסוף שלילי (−∞)' },
        { value: 'qnan', label: 'לא-מספר (NaN)' },
        { value: 'subnormal', label: 'מספר תת-נורמלי חיובי (Subnormal)' },
        { value: 'neg_zero', label: 'אפס שלילי (−0)' },
      ]);
      problems.push({
        id: `bits-p8-${seed}`,
        prompt: `מה מייצגת מילת ה-IEEE-754 (32-bit) הבאה: ${sp.hex}?`,
        formulaHint: `S=${dec.signBit} | E=${dec.expBitsStr} (${dec.expRaw}) | M=${dec.fracBitsStr}`,
        type: 'choice',
        answer: sp.ans,
        choices,
        steps: [
          {
            title: 'בדיקת שדות המעריך (E) והמנטיסה (M)',
            explanation: sp.desc,
            formula: `${sp.hex}  ⇒  S=${dec.sign}, E=${dec.expRaw}, M=0x${dec.fracRawBig.toString(16).toUpperCase()}`,
            result: dec.categoryHe,
          },
        ],
      });
    } else if (variant === 1) {
      const choices = shuffle(rng, [
        { value: 'ulp_grows', label: 'המרווח בין מספרים סמוכים ulp(x) מוכפל פי 2 בכל מעבר חזקת-2: ב-[1,2) המרווח 2⁻²³, וב-[8,16) המרווח 2⁻²⁰' },
        { value: 'uniform', label: 'המספרים הייצוגיים ב-IEEE-754 מפוזרים במרווחים קבועים ואחידים על פני כל ציר המספרים' },
        { value: 'sub_implicit1', label: 'במספרים תת-נורמליים (E=0, M≠0) הסיבית הסמויה נשארת 1 והמעריך הוא −127' },
        { value: 'bias_128', label: 'ההיסט (Bias) בדיוק יחיד (32-bit) הוא 128 כדי לאפשר מעריך סימטרי' },
      ]);
      problems.push({
        id: `bits-p8-${seed}`,
        prompt: 'איזו טענה נכונה לגבי פיזור המספרים והדיוק בתקן IEEE-754 (binary32)?',
        formulaHint: 'ulp(x) = 2^(⌊log₂|x|⌋ − 23)  for normal binary32',
        type: 'choice',
        answer: 'ulp_grows',
        choices,
        steps: [
          {
            title: 'צפיפות לוגריתמית וגידול ה-ULP',
            explanation: 'בכל תחום [2^e, 2^(e+1)) יש בדיוק 2²³ מספרים מרווחים שווה בשווה במרווח ulp = 2^(e−23). לכן הדיוק היחסי קבוע (≈2⁻²⁴), בעוד המרווח המוחלט גדל עם |x|.',
            formula: 'ulp(1.0) = 2⁻²³  ,  ulp(8.0) = 2^(3−23) = 2⁻²⁰',
            result: 'ulp(x) מוכפל פי 2 בכל מדרגת חזקת-2 [2^e, 2^(e+1))',
          },
        ],
      });
    } else {
      const choices = shuffle(rng, [
        { value: 'factor5', label: 'ל-0.1 = 1/(2·5) יש גורם ראשוני 5 במכנה ולכן פיתוחו בבסיס 2 הוא שבר מחזורי אינסופי 0.0(0011)₂ המתעגל למנטיסה סופית' },
        { value: 'exp_ovf', label: 'המספר 0.1 קטן מדי וחורג מתחת לתחום המעריך הנורמלי של binary32' },
        { value: 'sign_bit', label: 'סיבית הסימן גורמת לשגיאה רק במספרים עשרוניים קטנים מ-1' },
        { value: 'hex_bug', label: 'השגיאה נובעת מהמרה לא תקינה לבסיס הקסדצימלי בזיכרון' },
      ]);
      problems.push({
        id: `bits-p8-${seed}`,
        prompt: 'מדוע המספר העשרוני 0.1 אינו מיוצג במדויק בתקן IEEE-754 (ולכן 0.1 + 0.2 ≠ 0.3)?',
        formulaHint: '(0.1)₁₀ = 1/10 = (0.0001100110011…)₂',
        type: 'choice',
        answer: 'factor5',
        choices,
        steps: [
          {
            title: 'תנאי לשבר בינארי סופי (Dyadic Rational)',
            explanation: 'רק מספרים מהצורה k / 2^n הם בעלי ייצוג בינארי סופי. ל-1/10 יש גורם 5 במכנה, ולכן הוא אינסופי ומחזורי בבסיס 2 ומתעגל ב-float32 ל-0x3DCCCCCD = 0.100000001490116119384765625.',
            formula: '0.1₁₀ = 0.0(0011)₂  ⇒  float32 error ≈ +1.49×10⁻⁹',
            result: 'גורם 5 במכנה ⇒ פיתוח בינארי מחזורי אינסופי',
          },
        ],
      });
    }
  }

  // 9. 8-bit Bitwise Logic (AND, OR, XOR) -> unsigned decimal (number)
  {
    const op = randChoice(rng, ['AND', 'OR', 'XOR']);
    const aVal = randInt(rng, 0x30, 0xee);
    const bVal = randChoice(rng, [0x0f, 0xf0, 0x55, 0xaa, 0x3c, 0x69, 0x1f]);
    const res = evalBitwiseOp({ a: aVal, b: bVal, op, bits: 8 });
    const sym = op === 'AND' ? '&' : op === 'OR' ? '|' : '^';

    problems.push({
      id: `bits-p9-${seed}`,
      prompt: `חשב את התוצאה העשרונית ללא סימן (Unsigned Decimal) של פעולת הסיביות ב-8 סיביות: ${res.a.hex} ${op} ${res.b.hex}:`,
      formulaHint: `A = ${res.a.hex} = ${res.a.binaryGrouped}₂\nB = ${res.b.hex} = ${res.b.binaryGrouped}₂\nCompute: A ${sym} B`,
      type: 'number',
      answer: res.result.rawUnsigned,
      unit: '',
      absTol: 0.01,
      relTol: 0.001,
      steps: buildBitwiseSteps(res),
    });
  }

  // 10. Arithmetic vs Logical Shift Right (SAR vs SHR) on negative 8-bit signed value (number)
  {
    const useSar = randInt(rng, 0, 1) === 1;
    const shiftK = randChoice(rng, [1, 2, 3]);
    // Choose negative 8-bit integer cleanly divisible (or non-divisible to test floor division!)
    const signedA = -randChoice(rng, [16, 24, 32, 40, 48, 56, 64, 72, 80, 96, 104, 112]);
    const aEnc = encodeTwosComplement(signedA, 8);
    const op = useSar ? 'SAR' : 'SHR';
    const res = evalBitwiseOp({ a: aEnc.rawUnsigned, op, bits: 8, shiftAmount: shiftK });
    const ans = useSar ? res.result.signedTwos : res.result.rawUnsigned;

    problems.push({
      id: `bits-p10-${seed}`,
      prompt: useSar
        ? `הרגיסטר AL (בן 8 סיביות, משלים ל-2) מכיל את הערך השלילי ${signedA} (${aEnc.hex} = ${aEnc.binaryGrouped}₂). מהו הערך העשרוני עם סימן לאחר ביצוע הזזה אריתמטית ימינה SAR AL, ${shiftK}?`
        : `הרגיסטר AL (בן 8 סיביות) מכיל את תבנית הסיביות ${aEnc.hex} (${aEnc.binaryGrouped}₂, כלומר ${aEnc.rawUnsigned} ללא סימן). מהו הערך העשרוני לאחר הזזה לוגית ימינה SHR AL, ${shiftK}?`,
      formulaHint: useSar
        ? `SAR AL, ${shiftK}  (Arithmetic Shift Right — preserves MSB sign bit!)`
        : `SHR AL, ${shiftK}  (Logical Shift Right — fills MSB side with 0s!)`,
      type: 'number',
      answer: ans,
      unit: '',
      absTol: 0.01,
      relTol: 0.001,
      steps: buildBitwiseSteps(res),
    });
  }

  return problems;
}
