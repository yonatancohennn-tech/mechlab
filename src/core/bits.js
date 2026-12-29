/**
 * Pure numeric & bit-level core for Module 7 (Assembly & Bit Representations — אסמבלי וייצוג סיביות).
 * Zero DOM dependencies — uses exact BigInt bit arithmetic for 4/8/16/32/64-bit precision.
 *
 * Covers:
 * 1. Two's complement integer encoding/decoding (4/8/16/32 bits), sign-magnitude & one's complement comparison,
 *    sign/zero extension (MOVSX/MOVZX), N-bit binary ripple-carry addition/subtraction, and CPU flags (ZF, SF, CF, OF, PF, AF).
 * 2. IEEE-754 floating-point binary32 (single) and binary64 (double) encoding, bit-level decoding,
 *    exact arbitrary-precision dyadic decimal reconstruction, exact rounding error, ULP, nextUp/nextDown,
 *    normal/subnormal/zero/infinity/qNaN/sNaN classification, endianness bytes, and ULP density sampling.
 * 3. Arbitrary number base conversions (bases 2..36, integers & fractions) with exact BigInt rational
 *    arithmetic, division/multiplication step traces, exact repeating-cycle detection, and binary/octal/hex nibble grouping.
 * 4. Bitwise ALU & assembly shift/rotate operations (AND, OR, XOR, NOT, NAND, NOR, SHL, SHR, SAR, ROL, ROR, BSWAP)
 *    with exact carry-out and CPU status flags.
 */

// ============================================================================
// Constants & Formatting Helpers
// ============================================================================

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const SUPPORTED_INT_WIDTHS = [4, 8, 16, 32];

export const IEEE754_FORMATS = {
  float32: {
    id: 'float32',
    nameHe: 'דיוק יחיד (Single — 32 סיביות)',
    shortName: 'binary32 (float)',
    totalBits: 32,
    expBits: 8,
    fracBits: 23,
    bias: 127,
    expMax: 255,
    minNormalExp: -126,
    maxNormalExp: 127,
    subnormalExp: -126,
    hexDigits: 8,
    byteCount: 4,
    machineEps: 2 ** -23,
  },
  float64: {
    id: 'float64',
    nameHe: 'דיוק כפול (Double — 64 סיביות)',
    shortName: 'binary64 (double)',
    totalBits: 64,
    expBits: 11,
    fracBits: 52,
    bias: 1023,
    expMax: 2047,
    minNormalExp: -1022,
    maxNormalExp: 1023,
    subnormalExp: -1022,
    hexDigits: 16,
    byteCount: 8,
    machineEps: 2 ** -52,
  },
};

export function maskForBits(bits) {
  return (1n << BigInt(bits)) - 1n;
}

export function groupBits(binStr, groupSize = 4, sep = ' ') {
  const s = String(binStr);
  const rem = s.length % groupSize;
  const padded = rem === 0 ? s : '0'.repeat(groupSize - rem) + s;
  const chunks = [];
  for (let i = 0; i < padded.length; i += groupSize) {
    chunks.push(padded.slice(i, i + groupSize));
  }
  return chunks.join(sep);
}

export function toBinPadded(uBig, bits) {
  const masked = BigInt(uBig) & maskForBits(bits);
  return masked.toString(2).padStart(bits, '0');
}

export function toHexPadded(uBig, bits, prefix = true) {
  const digits = Math.ceil(bits / 4);
  const masked = BigInt(uBig) & maskForBits(bits);
  const body = masked.toString(16).toUpperCase().padStart(digits, '0');
  return prefix ? `0x${body}` : body;
}

export function toOctPadded(uBig, bits, prefix = true) {
  const digits = Math.ceil(bits / 3);
  const masked = BigInt(uBig) & maskForBits(bits);
  const body = masked.toString(8).padStart(digits, '0');
  return prefix ? `0o${body}` : body;
}

export function bigIntToBitArray(uBig, bits) {
  const masked = BigInt(uBig) & maskForBits(bits);
  const arr = new Array(bits);
  for (let i = 0; i < bits; i++) {
    arr[i] = Number((masked >> BigInt(bits - 1 - i)) & 1n);
  }
  return arr; // index 0 = MSB, index bits-1 = LSB
}

export function bitArrayToBigInt(arr) {
  let acc = 0n;
  for (let i = 0; i < arr.length; i++) {
    acc = (acc << 1n) | (arr[i] ? 1n : 0n);
  }
  return acc;
}

export function countOnes(uBig, bits) {
  let x = BigInt(uBig) & maskForBits(bits);
  let c = 0;
  while (x > 0n) {
    x &= x - 1n;
    c++;
  }
  return c;
}

/**
 * x86 Parity Flag (PF): 1 iff the least-significant byte (or lower N bits if N < 8) has an even number of 1 bits.
 */
export function computeParityFlag(uBig, bits = 8) {
  const w = Math.min(bits, 8);
  return countOnes(uBig, w) % 2 === 0 ? 1 : 0;
}

/**
 * Extract byte array in Big-Endian (MSB byte first) and Little-Endian (LSB byte first).
 */
export function extractBytes(uBig, bits) {
  const byteCount = Math.max(1, Math.ceil(bits / 8));
  const masked = BigInt(uBig) & maskForBits(bits);
  const bigEndian = [];
  for (let i = byteCount - 1; i >= 0; i--) {
    const b = Number((masked >> BigInt(i * 8)) & 0xffn);
    bigEndian.push(b.toString(16).toUpperCase().padStart(2, '0'));
  }
  const littleEndian = bigEndian.slice().reverse();
  return { bigEndian, littleEndian };
}

function validateIntWidth(bits) {
  if (!Number.isInteger(bits) || bits < 2 || bits > 64) {
    throw new RangeError(`Bit width must be an integer in [2, 64], got ${bits}`);
  }
}

// ============================================================================
// 1. Two's Complement, Integer Representations & Binary Arithmetic + Flags
// ============================================================================

export function twosComplementRange(bits) {
  validateIntWidth(bits);
  const mod = 1n << BigInt(bits);
  const half = 1n << BigInt(bits - 1);
  return {
    bits,
    modulusBig: mod,
    minSignedBig: -half,
    maxSignedBig: half - 1n,
    minUnsignedBig: 0n,
    maxUnsignedBig: mod - 1n,
    modulus: Number(mod),
    minSigned: Number(-half),
    maxSigned: Number(half - 1n),
    minUnsigned: 0,
    maxUnsigned: Number(mod - 1n),
  };
}

/**
 * Parse a flexible integer bit pattern (binary, hex, decimal, or bit array) into an N-bit unsigned BigInt.
 */
export function parseRawBits(input, bits) {
  validateIntWidth(bits);
  const mask = maskForBits(bits);

  if (Array.isArray(input)) {
    if (input.length !== bits) {
      throw new RangeError(`Bit array length (${input.length}) does not match width (${bits})`);
    }
    return bitArrayToBigInt(input) & mask;
  }
  if (typeof input === 'bigint') {
    return input & mask;
  }
  if (typeof input === 'number') {
    if (!Number.isInteger(input)) throw new RangeError(`Expected integer value, got ${input}`);
    return BigInt(input) & mask;
  }
  if (typeof input === 'string') {
    const clean = input.trim().replace(/[\s_]/g, '');
    if (!clean) throw new RangeError('Empty bit pattern');
    if (/^0b[01]+$/i.test(clean)) return BigInt(clean) & mask;
    if (/^0x[0-9a-f]+$/i.test(clean)) return BigInt(clean) & mask;
    if (/^0o[0-7]+$/i.test(clean)) return BigInt(clean) & mask;
    if (/^[01]+$/.test(clean) && clean.length === bits) return BigInt(`0b${clean}`) & mask;
    if (/^[+-]?\d+$/.test(clean)) return BigInt(clean) & mask;
    throw new RangeError(`Invalid bit pattern "${input}"`);
  }
  throw new RangeError(`Unsupported bit pattern input type: ${typeof input}`);
}

/**
 * Decode an N-bit pattern under Unsigned, Two's Complement, One's Complement, and Sign-Magnitude.
 */
export function decodeIntegerBits(rawInput, bits = 8) {
  validateIntWidth(bits);
  const mask = maskForBits(bits);
  const raw = parseRawBits(rawInput, bits) & mask;
  const range = twosComplementRange(bits);
  const bitArray = bigIntToBitArray(raw, bits);
  const msb = bitArray[0];
  const lsb = bitArray[bits - 1];

  // Unsigned value
  const unsignedBig = raw;

  // Two's complement signed value: -b_{N-1}*2^(N-1) + sum_{i=0}^{N-2} b_i*2^i
  const signedTwosBig = msb === 1 ? raw - range.modulusBig : raw;

  // One's complement signed value: -(~raw & mask) when MSB = 1 (note: all 1s -> -0)
  const inverted = (~raw) & mask;
  const isNegZeroOnes = msb === 1 && inverted === 0n;
  const signedOnesBig = msb === 1 ? -inverted : raw;

  // Sign-magnitude signed value: MSB is sign, lower N-1 bits are magnitude
  const magMask = (1n << BigInt(bits - 1)) - 1n;
  const mag = raw & magMask;
  const isNegZeroSignMag = msb === 1 && mag === 0n;
  const signMagnitudeBig = msb === 1 ? -mag : mag;

  // Positional weighted terms for Two's complement
  const terms = [];
  for (let i = 0; i < bits; i++) {
    const bitPos = bits - 1 - i;
    const bit = bitArray[i];
    const weight = bitPos === bits - 1 ? -(1n << BigInt(bitPos)) : (1n << BigInt(bitPos));
    terms.push({
      bitPos,
      bit,
      isSignBit: bitPos === bits - 1,
      weightBig: weight,
      weight: Number(weight),
      contributionBig: bit ? weight : 0n,
      contribution: bit ? Number(weight) : 0,
    });
  }

  const binary = toBinPadded(raw, bits);
  const binaryGrouped = groupBits(binary, 4, ' ');
  const hex = toHexPadded(raw, bits, true);
  const octal = toOctPadded(raw, bits, true);
  const onesCount = countOnes(raw, bits);
  const bytes = extractBytes(raw, bits);

  // Negation in two's complement (~raw + 1) mod 2^N
  const negRaw = (inverted + 1n) & mask;
  const negOverflow = signedTwosBig === range.minSignedBig;

  return {
    bits,
    range,
    rawUnsignedBig: unsignedBig,
    rawUnsigned: Number(unsignedBig),
    signedTwosBig,
    signedTwos: Number(signedTwosBig),
    signedOnesBig,
    signedOnes: isNegZeroOnes ? -0 : Number(signedOnesBig),
    isNegZeroOnes,
    signMagnitudeBig,
    signMagnitude: isNegZeroSignMag ? -0 : Number(signMagnitudeBig),
    isNegZeroSignMag,
    bitArray,
    msb,
    lsb,
    binary,
    binaryGrouped,
    hex,
    octal,
    invertedBinary: toBinPadded(inverted, bits),
    negatedBinary: toBinPadded(negRaw, bits),
    negatedSigned: negOverflow ? Number(range.minSignedBig) : Number(-signedTwosBig),
    negOverflow,
    popcount: onesCount,
    parityFlag: computeParityFlag(raw, bits),
    bytes,
    terms,
  };
}

/**
 * Encode a signed integer into N-bit Two's Complement (with optional modular wraparound).
 */
export function encodeTwosComplement(value, bits = 8, { wrap = false } = {}) {
  validateIntWidth(bits);
  let bigVal;
  if (typeof value === 'bigint') {
    bigVal = value;
  } else if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new RangeError(`Two's complement requires an integer, got ${value}`);
    }
    bigVal = BigInt(value);
  } else if (typeof value === 'string') {
    const clean = value.trim().replace(/^[\u2212\u2013]/, '-').replace(/[\s_]/g, '');
    if (!/^[+-]?\d+$/.test(clean)) {
      throw new RangeError(`Two's complement requires an integer, got "${value}"`);
    }
    bigVal = BigInt(clean);
  } else {
    throw new RangeError(`Two's complement requires an integer, got ${value}`);
  }
  const range = twosComplementRange(bits);
  const inRange = bigVal >= range.minSignedBig && bigVal <= range.maxSignedBig;
  if (!inRange && !wrap) {
    throw new RangeError(
      `Value ${bigVal} is outside ${bits}-bit signed two's complement range [${range.minSignedBig}, ${range.maxSignedBig}]`
    );
  }
  const mask = maskForBits(bits);
  const raw = ((bigVal % range.modulusBig) + range.modulusBig) & mask;
  const decoded = decodeIntegerBits(raw, bits);

  // Also show explicit invert+1 derivation when input is negative (and representable)
  const absVal = bigVal < 0n ? -bigVal : bigVal;
  const magRaw = absVal & mask;
  const magInverted = (~magRaw) & mask;
  const magPlusOne = (magInverted + 1n) & mask;

  return {
    ...decoded,
    inputValueBig: bigVal,
    inputValue: Number(bigVal),
    wasWrapped: !inRange,
    derivation: {
      isNegative: bigVal < 0n,
      isMinBoundary: bigVal === range.minSignedBig,
      absBinary: toBinPadded(magRaw, bits),
      invertedBinary: toBinPadded(magInverted, bits),
      plusOneBinary: toBinPadded(magPlusOne, bits),
    },
  };
}

/**
 * Sign-extend (MOVSX) and Zero-extend (MOVZX) an N-bit raw bit pattern to M bits (M >= N).
 */
export function extendBits(rawInput, fromBits, toBits) {
  validateIntWidth(fromBits);
  validateIntWidth(toBits);
  if (toBits < fromBits) {
    throw new RangeError(`Target width (${toBits}) must be >= source width (${fromBits})`);
  }
  const src = decodeIntegerBits(rawInput, fromBits);
  const zeroExtRaw = src.rawUnsignedBig;
  const signFillMask = src.msb === 1 ? (maskForBits(toBits) ^ maskForBits(fromBits)) : 0n;
  const signExtRaw = src.rawUnsignedBig | signFillMask;

  return {
    fromBits,
    toBits,
    source: src,
    zeroExtended: decodeIntegerBits(zeroExtRaw, toBits),
    signExtended: decodeIntegerBits(signExtRaw, toBits),
  };
}

/**
 * Exact N-bit Two's Complement addition or subtraction with full ripple-carry chain
 * and x86/ARM assembly status flags (ZF, SF, CF, OF, PF, AF).
 *
 * Conventions:
 * - For ADD: R = A + B (mod 2^N); CF = carryOut(MSB); OF = cIn(MSB) XOR cOut(MSB).
 * - For SUB: R = A - B = A + (~B + 1) (mod 2^N);
 *            x86 CF = borrow = (A_unsigned < B_unsigned) ? 1 : 0  (= 1 - cOut(MSB));
 *            ARM C  = !borrow = cOut(MSB);
 *            OF = cIn(MSB) XOR cOut(MSB)  (identical for both x86 and ARM!).
 */
export function addSubTwosComplement(aInput, bInput, bits = 8, op = 'add') {
  validateIntWidth(bits);
  if (op !== 'add' && op !== 'sub') {
    throw new RangeError(`Unsupported operation "${op}", expected "add" or "sub"`);
  }
  const mask = maskForBits(bits);
  const aDec = typeof aInput === 'number' || typeof aInput === 'bigint'
    ? encodeTwosComplement(aInput, bits, { wrap: true })
    : decodeIntegerBits(aInput, bits);
  const bDec = typeof bInput === 'number' || typeof bInput === 'bigint'
    ? encodeTwosComplement(bInput, bits, { wrap: true })
    : decodeIntegerBits(bInput, bits);

  const aRaw = aDec.rawUnsignedBig;
  const bRaw = bDec.rawUnsignedBig;
  const bEffective = op === 'sub' ? ((~bRaw) & mask) : bRaw;
  const carryIn0 = op === 'sub' ? 1 : 0;

  // Ripple-carry chain from bit 0 (LSB) to bit N-1 (MSB)
  const carries = new Array(bits + 1).fill(0); // carries[i] is carry INTO bit i; carries[bits] is carry OUT of MSB
  carries[0] = carryIn0;
  const resultBitsLSB = new Array(bits).fill(0);
  const columns = [];

  for (let i = 0; i < bits; i++) {
    const ai = Number((aRaw >> BigInt(i)) & 1n);
    const biEff = Number((bEffective >> BigInt(i)) & 1n);
    const biOrig = Number((bRaw >> BigInt(i)) & 1n);
    const ci = carries[i];
    const sum = ai + biEff + ci;
    const ri = sum & 1;
    const cOut = sum >> 1;
    resultBitsLSB[i] = ri;
    carries[i + 1] = cOut;
    columns.push({ bitPos: i, a: ai, bOrig: biOrig, bEff: biEff, cIn: ci, r: ri, cOut });
  }

  const resBitsMSB = resultBitsLSB.slice().reverse();
  const resRaw = bitArrayToBigInt(resBitsMSB);
  const result = decodeIntegerBits(resRaw, bits);

  const cInMSB = carries[bits - 1];
  const cOutMSB = carries[bits];

  const ZF = result.rawUnsignedBig === 0n ? 1 : 0;
  const SF = result.msb;
  const OF = cInMSB ^ cOutMSB;
  const CF = op === 'add' ? cOutMSB : (aRaw < bRaw ? 1 : 0);
  const armC = cOutMSB; // ARM Carry flag (= NOT borrow on SUB)
  const PF = result.parityFlag;
  const AF = bits >= 4 ? (op === 'add' ? carries[4] : ((aRaw & 0xfn) < (bRaw & 0xfn) ? 1 : 0)) : 0;

  const exactSignedBig = op === 'add'
    ? aDec.signedTwosBig + bDec.signedTwosBig
    : aDec.signedTwosBig - bDec.signedTwosBig;
  const exactUnsignedBig = op === 'add'
    ? aDec.rawUnsignedBig + bDec.rawUnsignedBig
    : aDec.rawUnsignedBig - bDec.rawUnsignedBig;

  const range = twosComplementRange(bits);
  const signedOverflow = exactSignedBig < range.minSignedBig || exactSignedBig > range.maxSignedBig;
  const unsignedOverflow = exactUnsignedBig < 0n || exactUnsignedBig > range.maxUnsignedBig;

  return {
    op,
    bits,
    a: aDec,
    b: bDec,
    bEffectiveBinary: toBinPadded(bEffective, bits),
    result,
    carries, // index 0..bits (LSB to MSB+1)
    carriesMSB: carries.slice().reverse(), // [cOutMSB, cInMSB, ..., carryIn0]
    cInMSB,
    cOutMSB,
    columns: columns.slice().reverse(), // MSB to LSB
    flags: { ZF, SF, CF, OF, PF, AF, armC },
    exactSignedBig,
    exactSigned: Number(exactSignedBig),
    exactUnsignedBig,
    exactUnsigned: Number(exactUnsignedBig),
    signedOverflow,
    unsignedOverflow,
  };
}

// ============================================================================
// 2. IEEE-754 Floating-Point (binary32 & binary64) — Pure Bit-Exact Engine
// ============================================================================

/**
 * Compute exact decimal string for a finite dyadic rational: (-1)^sign * mantissaInt * 2^exp2.
 * Uses pure BigInt arithmetic with zero rounding loss (e.g. float32(0.1) -> "0.100000001490116119384765625").
 */
export function dyadicToExactDecimal(sign, mantissaIntBig, exp2) {
  if (mantissaIntBig === 0n) return sign ? '-0' : '0';
  const signPrefix = sign ? '-' : '';
  if (exp2 >= 0) {
    const val = mantissaIntBig << BigInt(exp2);
    return `${signPrefix}${val.toString(10)}`;
  }
  const shift = -exp2;
  // mantissaInt / 2^shift = (mantissaInt * 5^shift) / 10^shift
  const scaled = mantissaIntBig * (5n ** BigInt(shift));
  let s = scaled.toString(10);
  if (s.length <= shift) {
    s = '0'.repeat(shift - s.length + 1) + s;
  }
  const intPart = s.slice(0, s.length - shift);
  let fracPart = s.slice(s.length - shift).replace(/0+$/, '');
  return fracPart.length > 0 ? `${signPrefix}${intPart}.${fracPart}` : `${signPrefix}${intPart}`;
}

/**
 * Convert an exact BigInt rational n/d (d > 0) to a high-precision JS Number
 * without intermediate float64 overflow/underflow for arbitrarily huge denominators.
 */
function bigRationalToNumber(n, d) {
  if (n === 0n) return 0;
  const sign = n < 0n ? -1 : 1;
  const an = n < 0n ? -n : n;
  const nb = an.toString(2).length;
  const db = d.toString(2).length;
  const shift = 56 - (nb - db);
  let q;
  if (shift >= 0) {
    q = (an << BigInt(shift)) / d;
  } else {
    q = an / (d << BigInt(-shift));
  }
  let val = Number(q);
  let remShift = -shift;
  while (remShift > 512) {
    val *= 2 ** 512;
    remShift -= 512;
  }
  while (remShift < -512) {
    val *= 2 ** -512;
    remShift += 512;
  }
  return sign * val * (2 ** remShift);
}

/**
 * Parse a decimal string (e.g. "-13.625", "−13.625", "0.1", "1.25e-3") into exact signed rational { num, den } (BigInt).
 * Returns null for special values (NaN, Infinity) or invalid strings.
 */
export function parseDecimalToRational(str) {
  const s = String(str).trim().replace(/[\u2212\u2013]/g, '-');
  const m = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m) return null;
  const neg = m[1] === '-';
  const intDigits = m[2] || '0';
  const fracDigits = m[3] || m[4] || '';
  const exp10 = m[5] ? Number.parseInt(m[5], 10) : 0;
  if (!Number.isFinite(exp10) || Math.abs(exp10) > 400) return null;

  const digits = BigInt(intDigits + fracDigits);
  const netExp10 = exp10 - fracDigits.length;
  let num = neg ? -digits : digits;
  let den = 1n;
  if (netExp10 >= 0) {
    num *= 10n ** BigInt(netExp10);
  } else {
    den = 10n ** BigInt(-netExp10);
  }
  return { num, den, neg, isZero: digits === 0n };
}

/**
 * Compute exact floating-point rounding error (stored - input) as JS Number using exact BigInt rationals.
 */
function exactRoundingError(storedSign, storedMantInt, storedExp2, inputRational) {
  if (!inputRational) return null;
  // stored = sNum / sDen
  let sNum = storedMantInt;
  let sDen = 1n;
  if (storedExp2 >= 0) {
    sNum <<= BigInt(storedExp2);
  } else {
    sDen = 1n << BigInt(-storedExp2);
  }
  if (storedSign) sNum = -sNum;

  // diff = sNum/sDen - iNum/iDen = (sNum*iDen - iNum*sDen) / (sDen*iDen)
  const diffNum = sNum * inputRational.den - inputRational.num * sDen;
  const diffDen = sDen * inputRational.den;
  if (diffNum === 0n) return { absError: 0, signedError: 0, relError: 0, exact: true };

  const signedError = bigRationalToNumber(diffNum, diffDen);
  const absError = Math.abs(signedError);
  const relError = inputRational.isZero
    ? (absError === 0 ? 0 : Infinity)
    : Math.abs(bigRationalToNumber(diffNum * inputRational.den, diffDen * (inputRational.num < 0n ? -inputRational.num : inputRational.num)));

  return { absError, signedError, relError, exact: false };
}

/**
 * Pure algorithmic decimal-to-binary scientific normalization trace for Hebrew step-by-step display.
 */
export function buildBinaryNormalizationTrace(absValue, fracBits = 23) {
  if (!Number.isFinite(absValue) || absValue === 0) return null;
  const intPart = Math.floor(absValue);
  const fracPart = absValue - intPart;

  // Integer part binary (up to 64 bits safe via BigInt when huge)
  let intBin;
  if (intPart <= Number.MAX_SAFE_INTEGER) {
    intBin = intPart.toString(2);
  } else {
    intBin = BigInt(intPart).toString(2);
  }

  // Fractional part bits: produce enough bits to show mantissa + Guard/Round/Sticky
  const maxSteps = Math.min(fracBits + 8, 60);
  const fracSteps = [];
  let f = fracPart;
  let fracBin = '';
  let exactFrac = f === 0;
  for (let i = 0; i < maxSteps && f > 0; i++) {
    const doubled = f * 2;
    const bit = doubled >= 1 ? 1 : 0;
    const rem = doubled - bit;
    fracSteps.push({ step: i + 1, input: f, doubled, bit, remainder: rem });
    fracBin += String(bit);
    f = rem;
    if (f === 0) {
      exactFrac = true;
      break;
    }
  }

  return {
    intPart,
    fracPart,
    intBin,
    fracBin,
    exactFrac,
    fracSteps,
  };
}

/**
 * Decode an IEEE-754 bit pattern (BigInt, hex string, or binary string) in binary32 or binary64.
 */
export function decodeIEEE754(rawInput, precision = 'float32') {
  const fmt = IEEE754_FORMATS[precision];
  if (!fmt) throw new RangeError(`Unsupported IEEE-754 precision "${precision}"`);

  const raw = parseRawBits(rawInput, fmt.totalBits);
  const sign = Number((raw >> BigInt(fmt.totalBits - 1)) & 1n);
  const expMask = (1n << BigInt(fmt.expBits)) - 1n;
  const fracMask = (1n << BigInt(fmt.fracBits)) - 1n;
  const expRaw = Number((raw >> BigInt(fmt.fracBits)) & expMask);
  const fracRawBig = raw & fracMask;

  const signBit = String(sign);
  const expBitsStr = expRaw.toString(2).padStart(fmt.expBits, '0');
  const fracBitsStr = fracRawBig.toString(2).padStart(fmt.fracBits, '0');
  const fullBinary = `${signBit}${expBitsStr}${fracBitsStr}`;
  const bitArray = bigIntToBitArray(raw, fmt.totalBits);
  const hex = toHexPadded(raw, fmt.totalBits, true);
  const bytes = extractBytes(raw, fmt.totalBits);

  let category;
  let categoryHe;
  let unbiasedExp = null;
  let implicitBit = 0;
  let value;
  let exactDecimal;
  let mantissaIntBig = 0n;
  let dyadicExp2 = 0;
  let ulp = NaN;
  let significandFloat = 0;
  let isQuietNaN = false;

  if (expRaw === 0 && fracRawBig === 0n) {
    category = 'zero';
    categoryHe = sign ? 'אפס שלילי (−0)' : 'אפס חיובי (+0)';
    unbiasedExp = 1 - fmt.bias;
    implicitBit = 0;
    value = sign ? -0 : 0;
    exactDecimal = sign ? '-0' : '0';
    ulp = 2 ** (1 - fmt.bias - fmt.fracBits);
    significandFloat = 0;
  } else if (expRaw === 0 && fracRawBig !== 0n) {
    category = 'subnormal';
    categoryHe = 'מספר תת-נורמלי (Subnormal / Denormal)';
    unbiasedExp = 1 - fmt.bias;
    implicitBit = 0;
    mantissaIntBig = fracRawBig;
    dyadicExp2 = unbiasedExp - fmt.fracBits;
    significandFloat = Number(fracRawBig) * (2 ** -fmt.fracBits);
    value = (sign ? -1 : 1) * significandFloat * (2 ** unbiasedExp);
    exactDecimal = dyadicToExactDecimal(sign, mantissaIntBig, dyadicExp2);
    ulp = 2 ** (1 - fmt.bias - fmt.fracBits);
  } else if (expRaw === fmt.expMax && fracRawBig === 0n) {
    category = 'infinity';
    categoryHe = sign ? 'אינסוף שלילי (−∞)' : 'אינסוף חיובי (+∞)';
    value = sign ? -Infinity : Infinity;
    exactDecimal = sign ? '-Infinity' : '+Infinity';
    ulp = Infinity;
  } else if (expRaw === fmt.expMax && fracRawBig !== 0n) {
    category = 'nan';
    const quietBit = Number((fracRawBig >> BigInt(fmt.fracBits - 1)) & 1n);
    isQuietNaN = quietBit === 1;
    categoryHe = isQuietNaN ? 'לא-מספר שקט (qNaN)' : 'לא-מספר מאותת (sNaN)';
    value = NaN;
    exactDecimal = isQuietNaN ? 'qNaN' : 'sNaN';
    ulp = NaN;
  } else {
    category = 'normal';
    categoryHe = 'מספר נורמלי (Normal)';
    unbiasedExp = expRaw - fmt.bias;
    implicitBit = 1;
    mantissaIntBig = (1n << BigInt(fmt.fracBits)) | fracRawBig;
    dyadicExp2 = unbiasedExp - fmt.fracBits;
    significandFloat = 1 + Number(fracRawBig) * (2 ** -fmt.fracBits);
    value = (sign ? -1 : 1) * significandFloat * (2 ** unbiasedExp);
    exactDecimal = dyadicToExactDecimal(sign, mantissaIntBig, dyadicExp2);
    ulp = 2 ** (unbiasedExp - fmt.fracBits);
  }

  // Active mantissa fractional terms 2^(-k)
  const mantissaTerms = [];
  for (let k = 1; k <= fmt.fracBits; k++) {
    const bit = Number((fracRawBig >> BigInt(fmt.fracBits - k)) & 1n);
    if (bit === 1) {
      mantissaTerms.push({ k, value: 2 ** -k });
    }
  }

  // Neighboring representable numbers (nextUp / nextDown) for finite values
  let nextUpHex = null;
  let nextDownHex = null;
  let nextUpVal = null;
  let nextDownVal = null;
  if (category === 'normal' || category === 'subnormal' || category === 'zero') {
    const maxMagRaw = (BigInt(fmt.expMax) << BigInt(fmt.fracBits)); // +Infinity bits
    const magRaw = raw & ((1n << BigInt(fmt.totalBits - 1)) - 1n);
    let upRaw;
    let downRaw;
    if (category === 'zero') {
      upRaw = 1n; // +minSubnormal
      downRaw = (1n << BigInt(fmt.totalBits - 1)) | 1n; // -minSubnormal
    } else if (sign === 0) {
      upRaw = magRaw < maxMagRaw ? raw + 1n : raw;
      downRaw = magRaw > 0n ? raw - 1n : raw;
    } else {
      upRaw = magRaw > 0n ? raw - 1n : 0n;
      downRaw = magRaw < maxMagRaw ? raw + 1n : raw;
    }
    nextUpHex = toHexPadded(upRaw, fmt.totalBits, true);
    nextDownHex = toHexPadded(downRaw, fmt.totalBits, true);
    nextUpVal = rawToNumberIEEE754(upRaw, precision);
    nextDownVal = rawToNumberIEEE754(downRaw, precision);
  }

  // Compact display of exactDecimal (if very long, provide both full and preview)
  const exactDecimalShort = exactDecimal.length > 34
    ? `${exactDecimal.slice(0, 32)}… (${exactDecimal.length} ספרות)`
    : exactDecimal;

  return {
    precision,
    format: fmt,
    rawBig: raw,
    hex,
    fullBinary,
    groupedBinary: groupBits(fullBinary, 4, ' '),
    bitArray,
    sign,
    signBit,
    expRaw,
    expBitsStr,
    unbiasedExp,
    bias: fmt.bias,
    fracRawBig,
    fracBitsStr,
    implicitBit,
    significandFloat,
    mantissaTerms,
    category,
    categoryHe,
    isQuietNaN,
    value,
    exactDecimal,
    exactDecimalShort,
    mantissaIntBig,
    dyadicExp2,
    ulp,
    nextUpHex,
    nextDownHex,
    nextUpVal,
    nextDownVal,
    bytes,
  };
}

function rawToNumberIEEE754(rawBig, precision) {
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  if (precision === 'float32') {
    dv.setUint32(0, Number(rawBig & 0xffffffffn), false);
    return dv.getFloat32(0, false);
  }
  const hi = Number((rawBig >> 32n) & 0xffffffffn);
  const lo = Number(rawBig & 0xffffffffn);
  dv.setUint32(0, hi, false);
  dv.setUint32(4, lo, false);
  return dv.getFloat64(0, false);
}

/**
 * Pure BigInt IEEE-754 encoder from exact rational { num, den, neg, isZero } using
 * IEEE-754-2008 round-to-nearest ties-to-even (eliminates any float64 double-rounding for float32!).
 */
function encodeRationalToIEEE754Bits(rat, precision) {
  const fmt = IEEE754_FORMATS[precision];
  const signBit = rat.neg ? 1n : 0n;
  if (rat.isZero) {
    return signBit << BigInt(fmt.totalBits - 1);
  }

  const num = rat.num < 0n ? -rat.num : rat.num;
  const den = rat.den;

  // Find integer exponent e such that 2^e <= num/den < 2^(e+1)
  const bitLen = (x) => x.toString(2).length;
  let e = bitLen(num) - bitLen(den);
  // Adjust e by at most +-1
  const cmpPow2 = (k) => {
    // compare num/den with 2^k
    if (k >= 0) {
      const rhs = den << BigInt(k);
      return num < rhs ? -1 : num > rhs ? 1 : 0;
    }
    const lhs = num << BigInt(-k);
    return lhs < den ? -1 : lhs > den ? 1 : 0;
  };
  while (cmpPow2(e) < 0) e--;
  while (cmpPow2(e + 1) >= 0) e++;

  const minNormalExp = fmt.minNormalExp; // -126 or -1022
  const maxNormalExp = fmt.maxNormalExp; // 127 or 1023
  const p = fmt.fracBits;

  // Determine target bit position of LSB of significand:
  // Normal: LSB weight is 2^(e - p). Subnormal: LSB weight is 2^(minNormalExp - p).
  const isSubnormalCandidate = e < minNormalExp;
  const lsbExp = isSubnormalCandidate ? (minNormalExp - p) : (e - p);

  // Compute scaled = (num / den) / 2^lsbExp = q + rem / denScaled
  let scaledNum;
  let scaledDen;
  if (lsbExp >= 0) {
    scaledNum = num;
    scaledDen = den << BigInt(lsbExp);
  } else {
    scaledNum = num << BigInt(-lsbExp);
    scaledDen = den;
  }

  let q = scaledNum / scaledDen;
  const rem = scaledNum % scaledDen;
  const twiceRem = rem << 1n;

  // Round-to-nearest ties-to-even
  if (twiceRem > scaledDen || (twiceRem === scaledDen && (q & 1n) === 1n)) {
    q += 1n;
  }

  let expField;
  let fracField;
  const normalTop = 1n << BigInt(p);
  const normalOverflow = 1n << BigInt(p + 1);

  if (isSubnormalCandidate) {
    if (q >= normalTop) {
      // Rounded up into smallest normal!
      expField = 1n;
      fracField = 0n;
    } else {
      expField = 0n;
      fracField = q;
    }
  } else {
    let effE = e;
    if (q >= normalOverflow) {
      q >>= 1n;
      effE += 1;
    }
    if (effE > maxNormalExp) {
      // Overflow to Infinity
      expField = BigInt(fmt.expMax);
      fracField = 0n;
    } else {
      expField = BigInt(effE + fmt.bias);
      fracField = q - normalTop;
    }
  }

  return (signBit << BigInt(fmt.totalBits - 1)) | (expField << BigInt(p)) | fracField;
}

/**
 * Encode a JS number or numeric/special string into IEEE-754 binary32 or binary64.
 * Supports decimal strings (exact round-to-nearest-even without double-rounding!),
 * JS numbers, "NaN", "Infinity", "-Infinity", "-0", and hex literals ("0xC15A0000").
 */
export function encodeIEEE754(input, precision = 'float32') {
  const fmt = IEEE754_FORMATS[precision];
  if (!fmt) throw new RangeError(`Unsupported IEEE-754 precision "${precision}"`);

  let rawBig;
  let inputRational = null;
  let inputLabel = String(input).trim();

  if (typeof input === 'string') {
    const s = input.trim().replace(/[\u2212\u2013]/g, '-');
    if (/^0x[0-9a-f_\s]+$/i.test(s)) {
      rawBig = parseRawBits(s, fmt.totalBits);
      const dec = decodeIEEE754(rawBig, precision);
      return { ...dec, inputLabel: s, rounding: null, binaryTrace: null };
    }
    if (/^[+-]?inf(?:inity)?$/i.test(s) || s === '∞' || s === '+∞' || s === '-∞') {
      const neg = s.startsWith('-');
      rawBig = (neg ? 1n : 0n) << BigInt(fmt.totalBits - 1) | (BigInt(fmt.expMax) << BigInt(fmt.fracBits));
    } else if (/^q?nan$/i.test(s)) {
      rawBig = (BigInt(fmt.expMax) << BigInt(fmt.fracBits)) | (1n << BigInt(fmt.fracBits - 1));
    } else if (/^snan$/i.test(s)) {
      rawBig = (BigInt(fmt.expMax) << BigInt(fmt.fracBits)) | 1n;
    } else {
      inputRational = parseDecimalToRational(s);
      if (inputRational) {
        rawBig = encodeRationalToIEEE754Bits(inputRational, precision);
      } else {
        const parsed = Number(s);
        if (Number.isNaN(parsed)) throw new RangeError(`Invalid IEEE-754 numeric input "${input}"`);
        rawBig = numberToIEEE754Raw(parsed, precision);
      }
    }
  } else if (typeof input === 'number') {
    inputLabel = Object.is(input, -0) ? '-0' : String(input);
    rawBig = numberToIEEE754Raw(input, precision);
    if (Number.isFinite(input)) {
      inputRational = parseDecimalToRational(inputLabel);
    }
  } else {
    throw new RangeError(`Unsupported IEEE-754 input: ${input}`);
  }

  const decoded = decodeIEEE754(rawBig, precision);
  let rounding = null;
  if (inputRational && (decoded.category === 'normal' || decoded.category === 'subnormal' || decoded.category === 'zero')) {
    rounding = exactRoundingError(decoded.sign, decoded.mantissaIntBig, decoded.dyadicExp2, inputRational);
  }

  const absVal = Math.abs(decoded.value);
  const binaryTrace = decoded.category === 'normal' && absVal > 0 && absVal < 1e12 && absVal > 1e-9
    ? buildBinaryNormalizationTrace(absVal, Math.min(fmt.fracBits, 24))
    : null;

  return {
    ...decoded,
    inputLabel,
    rounding,
    binaryTrace,
  };
}

function numberToIEEE754Raw(num, precision) {
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  if (precision === 'float32') {
    dv.setFloat32(0, num, false);
    return BigInt(dv.getUint32(0, false));
  }
  dv.setFloat64(0, num, false);
  const hi = BigInt(dv.getUint32(0, false));
  const lo = BigInt(dv.getUint32(4, false));
  return (hi << 32n) | lo;
}

/**
 * Sample log10(|x|) vs log10(ulp(x)) staircase across the representable range for CanvasPlot2D.
 */
export function sampleIeeeUlpCurve(precision = 'float32', centerExp = 0) {
  const fmt = IEEE754_FORMATS[precision];
  const minE = fmt.minNormalExp;
  const maxE = fmt.maxNormalExp;
  const span = precision === 'float32' ? 18 : 28;
  const eStart = Math.max(minE - fmt.fracBits, Math.min(maxE - 2 * span, centerExp - span));
  const eEnd = Math.min(maxE, eStart + 2 * span);

  const logX = [];
  const logUlp = [];
  const LOG10_2 = Math.LOG10E * Math.LN2;
  const subFloorExp = minE - fmt.fracBits;

  for (let e = eStart; e <= eEnd; e++) {
    const ulpExp = e < minE ? subFloorExp : (e - fmt.fracBits);
    const x0 = e * LOG10_2;
    const x1 = (e + 1) * LOG10_2;
    const y = ulpExp * LOG10_2;
    logX.push(x0, x1);
    logUlp.push(y, y);
  }

  return {
    logX,
    logUlp,
    subnormalLogBoundary: minE * LOG10_2,
    subnormalLogFloor: subFloorExp * LOG10_2,
    eStart,
    eEnd,
  };
}

// ============================================================================
// 3. Arbitrary Number Base Conversions (2..36, Integers & Fractions)
// ============================================================================

function bigIntGcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * Parse a number string (integer or fractional, optional sign/prefix) in base `fromBase` (2..36).
 */
export function parseBaseNumber(rawStr, fromBase = 10) {
  if (!Number.isInteger(fromBase) || fromBase < 2 || fromBase > 36) {
    throw new RangeError(`Source base must be an integer in [2, 36], got ${fromBase}`);
  }
  let s = String(rawStr).trim().replace(/[\s_]/g, '').toUpperCase();
  if (!s) throw new RangeError('Empty number input');

  let negative = false;
  if (s.startsWith('-') || s.startsWith('\u2212') || s.startsWith('\u2013')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  // Strip optional matching base prefix
  if (fromBase === 2 && s.startsWith('0B')) s = s.slice(2);
  else if (fromBase === 8 && s.startsWith('0O')) s = s.slice(2);
  else if (fromBase === 16 && s.startsWith('0X')) s = s.slice(2);

  if (!s || s === '.') throw new RangeError(`Invalid base-${fromBase} number "${rawStr}"`);

  const parts = s.split('.');
  if (parts.length > 2) throw new RangeError(`Multiple radix points in "${rawStr}"`);
  const intStr = parts[0] || '0';
  const fracStr = parts[1] || '';

  const baseBig = BigInt(fromBase);
  let intValBig = 0n;
  const intTerms = [];

  for (let i = 0; i < intStr.length; i++) {
    const ch = intStr[i];
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= fromBase) {
      throw new RangeError(`Digit "${ch}" is invalid in base ${fromBase}`);
    }
    const power = intStr.length - 1 - i;
    intValBig = intValBig * baseBig + BigInt(d);
    intTerms.push({ digitChar: ch, digit: d, power, contribution: d * (fromBase ** power) });
  }

  let fracNumBig = 0n;
  let fracDenBig = 1n;
  const fracTerms = [];

  for (let i = 0; i < fracStr.length; i++) {
    const ch = fracStr[i];
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= fromBase) {
      throw new RangeError(`Digit "${ch}" is invalid in base ${fromBase}`);
    }
    const power = -(i + 1);
    fracNumBig = fracNumBig * baseBig + BigInt(d);
    fracDenBig *= baseBig;
    fracTerms.push({ digitChar: ch, digit: d, power, contribution: d * (fromBase ** power) });
  }

  // Reduce fraction
  const g = bigIntGcd(fracNumBig, fracDenBig);
  const redNum = fracNumBig / g;
  const redDen = fracDenBig / g;

  // Approximate JS float value (overflow-safe for arbitrary fraction lengths)
  const isNegNonZero = negative && (intValBig > 0n || redNum > 0n);
  const absFloat = Number(intValBig) + (redNum === 0n ? 0 : bigRationalToNumber(redNum, redDen));
  const valueFloat = isNegNonZero ? -absFloat : absFloat;

  return {
    normalizedInput: `${isNegNonZero ? '-' : ''}${intStr}${fracStr ? '.' + fracStr : ''}`,
    fromBase,
    negative: isNegNonZero,
    intStr,
    fracStr,
    intValBig,
    fracNumBig: redNum,
    fracDenBig: redDen,
    valueFloat,
    intTerms,
    fracTerms,
  };
}

/**
 * Convert an integer (BigInt >= 0) and rational fraction (0 <= fracNum < fracDen) to `toBase` (2..36),
 * returning full repeated-division & repeated-multiplication traces plus exact repeating-cycle detection.
 */
function formatRationalInBase(intValBig, fracNumBig, fracDenBig, toBase, { maxFracDigits = 16, negative = false } = {}) {
  const bBig = BigInt(toBase);

  // Integer part: repeated division by toBase
  const divSteps = [];
  let intOut = '';
  if (intValBig === 0n) {
    divSteps.push({ dividend: '0', quotient: '0', remainder: 0, digit: '0' });
    intOut = '0';
  } else {
    let q = intValBig;
    const remDigits = [];
    while (q > 0n) {
      const nextQ = q / bBig;
      const rem = Number(q % bBig);
      const digit = DIGITS[rem];
      divSteps.push({ dividend: q.toString(10), quotient: nextQ.toString(10), remainder: rem, digit });
      remDigits.push(digit);
      q = nextQ;
    }
    intOut = remDigits.reverse().join('');
  }

  // Fractional part: repeated multiplication by toBase with cycle detection on exact rational remainders
  const mulSteps = [];
  let fracOut = '';
  let isExact = fracNumBig === 0n;
  let repeatingStart = -1;
  let repeatingPeriod = '';

  if (fracNumBig > 0n) {
    const seen = new Map();
    let num = fracNumBig;
    const den = fracDenBig;

    for (let i = 0; i < maxFracDigits; i++) {
      if (num === 0n) {
        isExact = true;
        break;
      }
      const key = num.toString(10);
      if (seen.has(key) && repeatingStart < 0) {
        repeatingStart = seen.get(key);
        repeatingPeriod = fracOut.slice(repeatingStart);
        isExact = false;
        break;
      }
      seen.set(key, i);

      const prod = num * bBig;
      const digitIdx = Number(prod / den);
      const nextNum = prod % den;
      const digit = DIGITS[digitIdx];
      mulSteps.push({
        step: i + 1,
        fracBefore: bigRationalToNumber(num, den),
        product: bigRationalToNumber(prod, den),
        digitIdx,
        digit,
        fracAfter: bigRationalToNumber(nextNum, den),
      });
      fracOut += digit;
      num = nextNum;
      if (num === 0n) {
        isExact = true;
        break;
      }
      const nextKey = num.toString(10);
      if (seen.has(nextKey)) {
        repeatingStart = seen.get(nextKey);
        repeatingPeriod = fracOut.slice(repeatingStart);
        isExact = false;
        break;
      }
    }
  }

  const signStr = negative ? '-' : '';
  const plain = fracOut.length > 0 ? `${signStr}${intOut}.${fracOut}` : `${signStr}${intOut}`;
  let periodicNotation = plain;
  if (repeatingStart >= 0) {
    periodicNotation = `${signStr}${intOut}.${fracOut.slice(0, repeatingStart)}(${repeatingPeriod})`;
  } else if (!isExact && fracOut.length > 0) {
    periodicNotation = `${plain}…`;
  }

  return {
    toBase,
    intOut,
    fracOut,
    plain,
    periodicNotation,
    isExact,
    repeatingStart,
    repeatingPeriod,
    divSteps,
    mulSteps,
  };
}

/**
 * Full number base conversion from `fromBase` to `toBase` (2..36), plus simultaneous
 * Base-2, Base-8, Base-10, and Base-16 readouts and 4-bit/3-bit nibble grouping.
 */
export function convertBase(inputStr, fromBase = 10, toBase = 16, { maxFracDigits = 16 } = {}) {
  if (!Number.isInteger(toBase) || toBase < 2 || toBase > 36) {
    throw new RangeError(`Target base must be an integer in [2, 36], got ${toBase}`);
  }
  const parsed = parseBaseNumber(inputStr, fromBase);
  const commonOpts = { maxFracDigits, negative: parsed.negative };

  const target = formatRationalInBase(parsed.intValBig, parsed.fracNumBig, parsed.fracDenBig, toBase, commonOpts);
  const asBin = toBase === 2 ? target : formatRationalInBase(parsed.intValBig, parsed.fracNumBig, parsed.fracDenBig, 2, commonOpts);
  const asOct = toBase === 8 ? target : formatRationalInBase(parsed.intValBig, parsed.fracNumBig, parsed.fracDenBig, 8, commonOpts);
  const asDec = toBase === 10 ? target : formatRationalInBase(parsed.intValBig, parsed.fracNumBig, parsed.fracDenBig, 10, commonOpts);
  const asHex = toBase === 16 ? target : formatRationalInBase(parsed.intValBig, parsed.fracNumBig, parsed.fracDenBig, 16, commonOpts);

  // Nibble (4-bit -> Hex) and Triplet (3-bit -> Octal) grouping for integer binary part
  const binIntPadded4 = groupBits(asBin.intOut, 4, ' ').split(' ');
  const hexGroups = binIntPadded4.map((nib) => ({
    bits: nib,
    hex: Number.parseInt(nib, 2).toString(16).toUpperCase(),
  }));

  const binIntPadded3 = groupBits(asBin.intOut, 3, ' ').split(' ');
  const octGroups = binIntPadded3.map((tri) => ({
    bits: tri,
    oct: Number.parseInt(tri, 2).toString(8),
  }));

  // Fractional binary convergence curve (for CanvasPlot2D when fractional part exists)
  const fracConvergence = [];
  if (parsed.fracNumBig > 0n) {
    const exactFrac = bigRationalToNumber(parsed.fracNumBig, parsed.fracDenBig);
    let approx = 0;
    for (let k = 0; k < asBin.fracOut.length; k++) {
      if (asBin.fracOut[k] === '1') approx += 2 ** -(k + 1);
      fracConvergence.push({ bits: k + 1, approx, exact: exactFrac, error: Math.abs(exactFrac - approx) });
    }
  }

  return {
    parsed,
    fromBase,
    toBase,
    target,
    bases: {
      bin: asBin,
      oct: asOct,
      dec: asDec,
      hex: asHex,
    },
    hexGroups,
    octGroups,
    fracConvergence,
  };
}

// ============================================================================
// 4. Bitwise ALU, Shifts, Rotates & Assembly Operations
// ============================================================================

export const BITWISE_OPS = [
  { id: 'AND', label: 'AND (&)', asm: 'AND', unary: false, isShift: false, descHe: 'AND ברמת הסיבית — מאפסת סיביות (Masking)' },
  { id: 'OR', label: 'OR (|)', asm: 'OR', unary: false, isShift: false, descHe: 'OR ברמת הסיבית — מדליקה סיביות (Set bits)' },
  { id: 'XOR', label: 'XOR (^)', asm: 'XOR', unary: false, isShift: false, descHe: 'XOR ברמת הסיבית — הופכת סיביות (Toggle / Swap)' },
  { id: 'NOT', label: 'NOT (~)', asm: 'NOT', unary: true, isShift: false, descHe: 'NOT — שלילת כל הסיביות (משלים ל-1)' },
  { id: 'SHL', label: 'SHL (<<)', asm: 'SHL', unary: true, isShift: true, descHe: 'הזזה שמאלה (כפל ב-2^k, מילוי 0 מימין)' },
  { id: 'SHR', label: 'SHR (>>>)', asm: 'SHR', unary: true, isShift: true, descHe: 'הזזה לוגית ימינה (חלוקה ללא-סימן, מילוי 0 משמאל)' },
  { id: 'SAR', label: 'SAR (>>)', asm: 'SAR', unary: true, isShift: true, descHe: 'הזזה אריתמטית ימינה (שומרת על סיבית הסימן MSB!)' },
  { id: 'ROL', label: 'ROL', asm: 'ROL', unary: true, isShift: true, descHe: 'סיבוב סיביות שמאלה (Rotate Left)' },
  { id: 'ROR', label: 'ROR', asm: 'ROR', unary: true, isShift: true, descHe: 'סיבוב סיביות ימינה (Rotate Right)' },
  { id: 'BSWAP', label: 'BSWAP', asm: 'BSWAP', unary: true, isShift: false, descHe: 'היפוך סדר בתים (Big ↔ Little Endian)' },
];

/**
 * Evaluate a bitwise logic, shift, rotate, or byte-swap ALU operation on N-bit operands
 * and compute x86/ARM assembly status flags (ZF, SF, CF, OF, PF).
 */
export function evalBitwiseOp({ a, b = 0, op = 'AND', bits = 8, shiftAmount = 1 } = {}) {
  validateIntWidth(bits);
  const mask = maskForBits(bits);
  const aDec = decodeIntegerBits(a, bits);
  const bDec = decodeIntegerBits(b, bits);
  const aRaw = aDec.rawUnsignedBig;
  const bRaw = bDec.rawUnsignedBig;
  const k = Math.max(0, Math.trunc(Number(shiftAmount) || 0));

  let resRaw = 0n;
  let CF = 0;
  let OF = 0;
  let shiftedOutBits = [];
  let insertedBit = 0;

  const regName = bits <= 8 ? 'AL' : bits <= 16 ? 'AX' : bits <= 32 ? 'EAX' : 'RAX';
  const regB = bits <= 8 ? 'BL' : bits <= 16 ? 'BX' : bits <= 32 ? 'EBX' : 'RBX';
  let x86Mnemonic = '';
  let armMnemonic = '';

  if (op === 'AND') {
    resRaw = aRaw & bRaw;
    x86Mnemonic = `AND ${regName}, ${regB}`;
    armMnemonic = 'AND R0, R0, R1';
  } else if (op === 'OR') {
    resRaw = aRaw | bRaw;
    x86Mnemonic = `OR ${regName}, ${regB}`;
    armMnemonic = 'ORR R0, R0, R1';
  } else if (op === 'XOR') {
    resRaw = aRaw ^ bRaw;
    x86Mnemonic = `XOR ${regName}, ${regB}`;
    armMnemonic = 'EOR R0, R0, R1';
  } else if (op === 'NOT') {
    resRaw = (~aRaw) & mask;
    x86Mnemonic = `NOT ${regName}`;
    armMnemonic = 'MVN R0, R0';
  } else if (op === 'SHL') {
    if (k === 0) {
      resRaw = aRaw;
    } else if (k >= bits) {
      resRaw = 0n;
      CF = k === bits ? Number(aRaw & 1n) : 0;
      shiftedOutBits = aDec.bitArray.slice();
    } else {
      resRaw = (aRaw << BigInt(k)) & mask;
      CF = Number((aRaw >> BigInt(bits - k)) & 1n);
      shiftedOutBits = aDec.bitArray.slice(0, k);
    }
    if (k === 1) {
      const newMsb = Number((resRaw >> BigInt(bits - 1)) & 1n);
      OF = newMsb ^ CF;
    }
    x86Mnemonic = `SHL ${regName}, ${k}`;
    armMnemonic = `LSL R0, R0, #${k}`;
  } else if (op === 'SHR') {
    insertedBit = 0;
    if (k === 0) {
      resRaw = aRaw;
    } else if (k >= bits) {
      resRaw = 0n;
      CF = k === bits ? aDec.msb : 0;
      shiftedOutBits = aDec.bitArray.slice();
    } else {
      resRaw = aRaw >> BigInt(k);
      CF = Number((aRaw >> BigInt(k - 1)) & 1n);
      shiftedOutBits = aDec.bitArray.slice(bits - k);
    }
    if (k === 1) OF = aDec.msb;
    x86Mnemonic = `SHR ${regName}, ${k}`;
    armMnemonic = `LSR R0, R0, #${k}`;
  } else if (op === 'SAR') {
    insertedBit = aDec.msb;
    if (k === 0) {
      resRaw = aRaw;
    } else if (k >= bits) {
      resRaw = aDec.msb ? mask : 0n;
      CF = aDec.msb;
      shiftedOutBits = aDec.bitArray.slice();
    } else {
      const signFill = aDec.msb ? (mask ^ maskForBits(bits - k)) : 0n;
      resRaw = (aRaw >> BigInt(k)) | signFill;
      CF = Number((aRaw >> BigInt(k - 1)) & 1n);
      shiftedOutBits = aDec.bitArray.slice(bits - k);
    }
    OF = 0; // SAR by 1 always clears OF because sign bit does not change
    x86Mnemonic = `SAR ${regName}, ${k}`;
    armMnemonic = `ASR R0, R0, #${k}`;
  } else if (op === 'ROL') {
    const r = k % bits;
    if (r === 0) {
      resRaw = aRaw;
      CF = k > 0 ? Number(aRaw & 1n) : 0;
    } else {
      resRaw = ((aRaw << BigInt(r)) | (aRaw >> BigInt(bits - r))) & mask;
      CF = Number(resRaw & 1n); // last bit rotated from MSB into LSB
    }
    if (k === 1) {
      const newMsb = Number((resRaw >> BigInt(bits - 1)) & 1n);
      OF = newMsb ^ CF;
    }
    x86Mnemonic = `ROL ${regName}, ${k}`;
    armMnemonic = `ROR R0, R0, #${(bits - r) % bits}`;
  } else if (op === 'ROR') {
    const r = k % bits;
    if (r === 0) {
      resRaw = aRaw;
      CF = k > 0 ? aDec.msb : 0;
    } else {
      resRaw = ((aRaw >> BigInt(r)) | (aRaw << BigInt(bits - r))) & mask;
      CF = Number((resRaw >> BigInt(bits - 1)) & 1n); // last bit rotated from LSB into MSB
    }
    if (k === 1) {
      const msb1 = Number((resRaw >> BigInt(bits - 1)) & 1n);
      const msb2 = bits >= 2 ? Number((resRaw >> BigInt(bits - 2)) & 1n) : 0;
      OF = msb1 ^ msb2;
    }
    x86Mnemonic = `ROR ${regName}, ${k}`;
    armMnemonic = `ROR R0, R0, #${r}`;
  } else if (op === 'BSWAP') {
    const byteCount = Math.max(1, Math.ceil(bits / 8));
    let swapped = 0n;
    for (let i = 0; i < byteCount; i++) {
      const byteVal = (aRaw >> BigInt(i * 8)) & 0xffn;
      swapped |= byteVal << BigInt((byteCount - 1 - i) * 8);
    }
    resRaw = swapped & mask;
    x86Mnemonic = bits === 16 ? 'XCHG AL, AH' : bits === 32 ? 'BSWAP EAX' : bits === 64 ? 'BSWAP RAX' : 'NOP (single byte)';
    armMnemonic = bits === 16 ? 'REV16 R0, R0' : bits === 32 ? 'REV R0, R0' : bits === 64 ? 'REV X0, X0' : 'NOP';
  } else {
    throw new RangeError(`Unsupported bitwise operation "${op}"`);
  }

  const result = decodeIntegerBits(resRaw, bits);
  const ZF = result.rawUnsignedBig === 0n ? 1 : 0;
  const SF = result.msb;
  const PF = result.parityFlag;

  // For SHR/SAR comparison, compute the counterpart too so UI can highlight the difference
  let shiftCompare = null;
  if (op === 'SHR' || op === 'SAR') {
    const logicalRes = k >= bits ? 0n : (aRaw >> BigInt(k));
    const signFill = (aDec.msb && k > 0) ? (k >= bits ? mask : (mask ^ maskForBits(bits - k))) : 0n;
    const arithRes = (k >= bits ? (aDec.msb ? mask : 0n) : ((aRaw >> BigInt(k)) | signFill));
    shiftCompare = {
      logical: decodeIntegerBits(logicalRes, bits),
      arithmetic: decodeIntegerBits(arithRes, bits),
      differs: logicalRes !== arithRes,
    };
  }

  return {
    op,
    bits,
    shiftAmount: k,
    a: aDec,
    b: bDec,
    result,
    flags: { ZF, SF, CF, OF, PF },
    shiftedOutBits,
    insertedBit,
    x86Mnemonic,
    armMnemonic,
    shiftCompare,
  };
}

// ============================================================================
// Presets for Interactive Sub-Labs
// ============================================================================

export const TWOS_PRESETS = [
  { id: 'neg42', label: '−42 + 19 (8-bit)', bits: 8, a: -42, b: 19, op: 'add' },
  { id: 'ovf-pos', label: 'גלישה חיובית: 100 + 50', bits: 8, a: 100, b: 50, op: 'add' },
  { id: 'ovf-neg', label: 'גלישה שלילית: −100 + (−50)', bits: 8, a: -100, b: -50, op: 'add' },
  { id: 'min-bound', label: 'גבול מינימלי: −128 − 1', bits: 8, a: -128, b: 1, op: 'sub' },
  { id: 'neg-one', label: '−1 + 1 = 0 (CF=1, OF=0)', bits: 8, a: -1, b: 1, op: 'add' },
  { id: 'sub-borrow', label: 'חיסור 25 − 40 (16-bit)', bits: 16, a: 25, b: 40, op: 'sub' },
];

export const IEEE754_PRESETS = [
  { id: 'ref-neg13', label: '−13.625 (0xC15A0000)', input: '-13.625', precision: 'float32' },
  { id: 'zero-one', label: '0.1 (שגיאת עיגול!)', input: '0.1', precision: 'float32' },
  { id: 'one', label: '1.0 (0x3F800000)', input: '1', precision: 'float32' },
  { id: 'neg-zero', label: '−0.0 (אפס שלילי)', input: '-0', precision: 'float32' },
  { id: 'pi-f32', label: 'π ≈ 3.14159265', input: '3.141592653589793', precision: 'float32' },
  { id: 'subnormal', label: 'תת-נורמלי (Subnormal)', input: '0x00000001', precision: 'float32' },
  { id: 'inf', label: '+∞ (אינסוף)', input: 'Infinity', precision: 'float32' },
  { id: 'qnan', label: 'qNaN (לא-מספר)', input: 'NaN', precision: 'float32' },
  { id: 'f64-ref', label: '−13.625 (64-bit Double)', input: '-13.625', precision: 'float64' },
];

export const BASE_PRESETS = [
  { id: 'dec-hex', label: '255₁₀ → 16', input: '255', fromBase: 10, toBase: 16 },
  { id: 'hex-bin', label: 'CAFE₁₆ → 2', input: 'CAFE', fromBase: 16, toBase: 2 },
  { id: 'frac-exact', label: '13.625₁₀ → 2 (מדויק)', input: '13.625', fromBase: 10, toBase: 2 },
  { id: 'frac-repeat', label: '0.1₁₀ → 2 (מחזורי!)', input: '0.1', fromBase: 10, toBase: 2 },
  { id: 'bin-hex', label: '10110110.101₂ → 16', input: '10110110.101', fromBase: 2, toBase: 16 },
  { id: 'oct-dec', label: '755₈ → 10 (הרשאות)', input: '755', fromBase: 8, toBase: 10 },
];

export const BITWISE_PRESETS = [
  { id: 'mask-and', label: 'מיסוך AND (0xB6 & 0x0F)', bits: 8, a: '0xB6', b: '0x0F', op: 'AND', shiftAmount: 1 },
  { id: 'toggle-xor', label: 'היפוך XOR (0xA5 ^ 0xFF)', bits: 8, a: '0xA5', b: '0xFF', op: 'XOR', shiftAmount: 1 },
  { id: 'sar-neg', label: 'הזזה אריתמטית SAR (−32 >> 2)', bits: 8, a: '0xE0', b: '0x00', op: 'SAR', shiftAmount: 2 },
  { id: 'shr-neg', label: 'הזזה לוגית SHR (0xE0 >>> 2)', bits: 8, a: '0xE0', b: '0x00', op: 'SHR', shiftAmount: 2 },
  { id: 'shl-mul', label: 'הזזה שמאלה SHL (0x15 << 2)', bits: 8, a: '0x15', b: '0x00', op: 'SHL', shiftAmount: 2 },
  { id: 'rol-rot', label: 'סיבוב שמאלה ROL (0x85, 2)', bits: 8, a: '0x85', b: '0x00', op: 'ROL', shiftAmount: 2 },
  { id: 'bswap32', label: 'היפוך בתים BSWAP (32-bit)', bits: 32, a: '0x12345678', b: '0x00', op: 'BSWAP', shiftAmount: 1 },
];

// ============================================================================
// Hebrew Step-by-Step Derivation Builders (for Tab 3 & Practice)
// ============================================================================

export function buildTwosComplementSteps(arithRes) {
  const { a, b, result, bits, op, flags, cInMSB, cOutMSB, exactSigned, exactUnsigned } = arithRes;
  const opSym = op === 'add' ? '+' : '−';
  const steps = [];

  // Step 1: Encoding Operand A
  const activeTermsA = a.terms
    .filter((t) => t.bit === 1)
    .map((t) => (t.isSignBit ? `(−2^${t.bitPos})` : `2^${t.bitPos}`))
    .join(' + ') || '0';

  steps.push({
    title: `קידוד האופרנד הראשון A = ${a.signedTwos} ב-${bits} סיביות (משלים ל-2)`,
    explanation: a.signedTwos < 0
      ? `מאחר ש-A שלילי, הופכים את כל הסיביות של |A| ומוסיפים 1 (או מחשבים 2^${bits} − ${Math.abs(a.signedTwos)} = ${a.rawUnsigned}).`
      : `מאחר ש-A אי-שלילי, הייצוג במשלים ל-2 זהה לייצוג הבינארי הרגיל עם סיבית סימן MSB = 0.`,
    formula: `A = ${a.signedTwos}  ⇒  ${a.binaryGrouped}₂  =  ${a.hex}\nCheck: ${activeTermsA} = ${a.signedTwos}`,
    result: `A: ${a.binaryGrouped}₂ (${a.hex})`,
  });

  // Step 2: Encoding Operand B (and negation if SUB)
  steps.push({
    title: op === 'sub'
      ? `המרת חיסור לחיבור עם המשלים ל-2 של B = ${b.signedTwos}`
      : `קידוד האופרנד השני B = ${b.signedTwos} ב-${bits} סיביות`,
    explanation: op === 'sub'
      ? 'במעבד אין מעגל חיסור נפרד: מחשבים A − B באמצעות A + (~B) + 1 (היפוך סיביות B והכנסת Carry ראשוני C₀ = 1).'
      : `מקודדים את B = ${b.signedTwos} ב-${bits} סיביות (טווח מותר: [${a.range.minSigned}, ${a.range.maxSigned}]).`,
    formula: op === 'sub'
      ? `B  = ${b.binaryGrouped}₂ (${b.hex})\n~B = ${groupBits(arithRes.bEffectiveBinary, 4)}₂ ,  C₀ = 1`
      : `B  = ${b.signedTwos}  ⇒  ${b.binaryGrouped}₂  =  ${b.hex}`,
    result: `B: ${b.binaryGrouped}₂`,
  });

  // Step 3: Bit-by-bit Ripple Carry Addition
  const carryLine = arithRes.carriesMSB.slice(1).join('');
  steps.push({
    title: `ביצוע חיבור בינארי טור-אחר-טור (Ripple-Carry ${bits}-bit)`,
    explanation: `מסכמים מימין לשמאל (LSB → MSB). הנשא הנכנס לסיבית הסימן הוא C_in(MSB) = ${cInMSB}, והנשא היוצא מסיבית הסימן הוא C_out(MSB) = ${cOutMSB}.`,
    formula:
      `Carry:  ${groupBits(carryLine, 4)}\n` +
      `A    :  ${a.binaryGrouped}\n` +
      `${op === 'sub' ? '~B+1' : 'B   '} :  ${groupBits(arithRes.bEffectiveBinary, 4)}${op === 'sub' ? '  (+ C₀=1)' : ''}\n` +
      `Result: ${result.binaryGrouped}₂ = ${result.hex}  (C_out = ${cOutMSB})`,
    result: `${result.binaryGrouped}₂ = ${result.signedTwos} (signed) / ${result.rawUnsigned} (unsigned)`,
  });

  // Step 4: Overflow & CPU Flags verification
  steps.push({
    title: 'בדיקת גלישה (Overflow) ודגלי מעבד (ZF, SF, CF, OF, PF)',
    explanation: arithRes.signedOverflow
      ? `זוהתה גלישה עם סימן (OF = 1)! התוצאה המתמטית היא ${exactSigned}, החורגת מהטווח [${a.range.minSigned}, ${a.range.maxSigned}], ולכן הרגיסטר גלש מודולרית ל-${result.signedTwos}.`
      : `אין גלישה עם סימן (OF = 0): התוצאה ${a.signedTwos} ${opSym} ${b.signedTwos} = ${exactSigned} נכנסת בדיוק ב-${bits} סיביות.`,
    formula:
      `OF = C_in(MSB) ⊕ C_out(MSB) = ${cInMSB} ⊕ ${cOutMSB} = ${flags.OF}   (exact signed = ${exactSigned})\n` +
      `CF = ${flags.CF} (${op === 'add' ? 'unsigned carry-out' : 'x86 unsigned borrow'}; exact unsigned = ${exactUnsigned})\n` +
      `ZF = ${flags.ZF} ,  SF = ${flags.SF} ,  PF = ${flags.PF} ,  AF = ${flags.AF}`,
    result: `OF=${flags.OF}, CF=${flags.CF}, ZF=${flags.ZF}, SF=${flags.SF}`,
  });

  return steps;
}

export function buildIEEE754Steps(enc) {
  const fmt = enc.format;
  const steps = [];

  // Step 1: Sign bit & category check
  steps.push({
    title: `קביעת סיבית הסימן (S) וסיווג הערך (${fmt.shortName})`,
    explanation: `לערך ${enc.inputLabel ?? enc.exactDecimalShort} סיבית הסימן היא S = ${enc.sign} (${enc.sign ? 'שלילי' : 'חיובי'}). סיווג התקן: ${enc.categoryHe}.`,
    formula: `S = ${enc.sign}  ⇒  (-1)^S = ${enc.sign ? '-1' : '+1'}\nFormat: 1 sign + ${fmt.expBits} exp (Bias = ${fmt.bias}) + ${fmt.fracBits} mantissa = ${fmt.totalBits} bits`,
    result: `S = ${enc.sign} (${enc.category})`,
  });

  if (enc.category === 'zero' || enc.category === 'infinity' || enc.category === 'nan') {
    steps.push({
      title: 'קידוד ערך מיוחד בתקן IEEE-754',
      explanation: enc.category === 'zero'
        ? 'כאשר כל סיביות המעריך והמנטיסה הן 0, המספר מייצג אפס מדויק (עם סימן S = 0 ל-+0 או S = 1 ל-−0).'
        : enc.category === 'infinity'
          ? `כאשר כל סיביות המעריך הן 1 (E = ${fmt.expMax}) והמנטיסה כולה 0, מיוצג אינסוף (±∞).`
          : `כאשר כל סיביות המעריך הן 1 (E = ${fmt.expMax}) והמנטיסה שונה מאפס (M ≠ 0), מיוצג NaN (${enc.isQuietNaN ? 'Quiet NaN' : 'Signaling NaN'}).`,
      formula: `E = ${enc.expRaw} (${enc.expBitsStr}₂)\nM = ${enc.fracBitsStr}₂\nHex = ${enc.hex}`,
      result: enc.hex,
    });
    return steps;
  }

  // Step 2: Binary conversion & scientific normalization
  if (enc.category === 'normal') {
    const mantTrim = enc.fracBitsStr.replace(/0+$/, '') || '0';
    const traceNote = enc.binaryTrace
      ? `|x| ≈ ${enc.binaryTrace.intBin}${enc.binaryTrace.fracBin ? '.' + enc.binaryTrace.fracBin : ''}₂`
      : `|x| = 1.${mantTrim}₂ × 2^(${enc.unbiasedExp})`;
    steps.push({
      title: 'מעבר לבינארי ונרמול לצורה מדעית בינארית (1.M × 2^e)',
      explanation: 'ממירים את הערך המוחלט לבסיס 2 ומזיזים את הנקודה הבינארית עד שנותרת בדיוק הספרה 1 לפני הנקודה (הסיבית הסמויה Implicit Leading 1).',
      formula: `${traceNote}\nNormalized:  1.${mantTrim}₂ × 2^(${enc.unbiasedExp})\nUnbiased exponent e = ${enc.unbiasedExp}`,
      result: `e = ${enc.unbiasedExp}`,
    });
  } else {
    const mantTrim = enc.fracBitsStr.replace(/0+$/, '') || '0';
    steps.push({
      title: 'מספר תת-נורמלי (Subnormal — ללא סיבית 1 סמויה)',
      explanation: `המספר קטן מ-2^(${fmt.minNormalExp}), ולכן המעריך המאוחסן הוא E = 0, המעריך האפקטיבי קבוע על e = 1 − Bias = ${enc.unbiasedExp}, והסיבית הסמויה היא 0.`,
      formula: `|x| = 0.${mantTrim}₂ × 2^(${enc.unbiasedExp})`,
      result: `E = 0, e_eff = ${enc.unbiasedExp}`,
    });
  }

  // Step 3: Biased Exponent
  steps.push({
    title: `חישוב המעריך המוזז (Biased Exponent, Bias = ${fmt.bias})`,
    explanation: enc.category === 'subnormal'
      ? 'עבור מספרים תת-נורמליים, שדה המעריך מקודד כ-E = 0.'
      : `מוסיפים את ההיסט (Bias = ${fmt.bias}) למעריך האמיתי e = ${enc.unbiasedExp} וממירים ל-${fmt.expBits} סיביות.`,
    formula: enc.category === 'subnormal'
      ? `E = 0  ⇒  ${enc.expBitsStr}₂`
      : `E = e + Bias = ${enc.unbiasedExp} + ${fmt.bias} = ${enc.expRaw}  ⇒  ${enc.expBitsStr}₂`,
    result: `E = ${enc.expRaw} (${enc.expBitsStr}₂)`,
  });

  // Step 4: Mantissa / Fraction field
  const termsPreview = enc.mantissaTerms.slice(0, 6).map((t) => `2^(-${t.k})`).join(' + ');
  const termsSuffix = enc.mantissaTerms.length > 6 ? ` + … (${enc.mantissaTerms.length} terms)` : '';
  steps.push({
    title: `חילוץ שדה המנטיסה (${fmt.fracBits} סיביות) ושחזור הערך`,
    explanation: 'משמיטים את הסיבית הסמויה ומאחסנים את הספרות שלאחר הנקודה (בעיגול Round-to-Nearest-Even).',
    formula:
      `M = ${enc.fracBitsStr}₂\n` +
      `Significand = ${enc.implicitBit} + ${termsPreview || '0'}${termsSuffix} ≈ ${enc.significandFloat.toPrecision(10)}\n` +
      `x = (${enc.sign ? '-1' : '+1'}) × ${enc.significandFloat.toPrecision(10)} × 2^(${enc.unbiasedExp})`,
    result: `ערך מאוחסן מדויק: ${enc.exactDecimalShort}`,
  });

  // Step 5: Packing into Hex, Endianness & Rounding Error
  const roundLine = enc.rounding
    ? (enc.rounding.exact
      ? 'Rounding error = 0 (exact)'
      : `Rounding error = ${enc.rounding.signedError.toExponential(4)}  (rel = ${enc.rounding.relError.toExponential(3)})`)
    : `ULP(x) = ${enc.ulp.toExponential(4)}`;
  const roundExplain = enc.rounding && enc.rounding.exact
    ? ' הייצוג הבינארי מדויק ללא שגיאת עיגול.'
    : '';

  steps.push({
    title: 'הרכבת מילת הסיביות, הקסדצימלי, סדר בתים (Endianness) ו-ULP',
    explanation: `מצרפים את שלושת השדות [S | E | M] ומקבצים לרביעיות סיביות להקסדצימלי. בזיכרון x86 (Little-Endian) הבית הנמוך נשמר בכתובת הנמוכה ביותר.${roundExplain}`,
    formula:
      `Bits: ${enc.signBit} | ${enc.expBitsStr} | ${enc.fracBitsStr}\n` +
      `Hex : ${enc.hex}\n` +
      `BE  : [${enc.bytes.bigEndian.join(' ')}]   |   LE (x86): [${enc.bytes.littleEndian.join(' ')}]\n` +
      `${roundLine}   |   ULP = ${enc.ulp.toExponential(4)}`,
    result: `${enc.hex}`,
  });

  return steps;
}

export function buildBaseConversionSteps(conv) {
  const { parsed, fromBase, toBase, target, bases, hexGroups, octGroups } = conv;
  const steps = [];

  // Step 1: Positional expansion to Decimal
  const intPoly = parsed.intTerms
    .map((t) => `${t.digit}·${fromBase}^${t.power}`)
    .join(' + ');
  const fracPoly = parsed.fracTerms
    .map((t) => `${t.digit}·${fromBase}^(${t.power})`)
    .join(' + ');
  const polyExpr = fracPoly ? `${intPoly} + ${fracPoly}` : intPoly;

  steps.push({
    title: `פירוק פולינומי מבסיס ${fromBase} לערך עשרוני (בסיס 10)`,
    explanation: `כל ספרה d_k מוכפלת בחזקה המתאימה של הבסיס b = ${fromBase}: N = Σ d_k · b^k.`,
    formula: `(${parsed.normalizedInput})_${fromBase} = ${parsed.negative ? '−(' : ''}${polyExpr}${parsed.negative ? ')' : ''}\n= (${bases.dec.periodicNotation})₁₀`,
    result: `(${bases.dec.periodicNotation})₁₀`,
  });

  // Step 2: Integer part repeated division
  const divLines = target.divSteps
    .slice(0, 12)
    .map((s) => `${s.dividend} ÷ ${toBase} = ${s.quotient}  (rem ${s.remainder} → '${s.digit}')`)
    .join('\n');
  const divMore = target.divSteps.length > 12 ? `\n… (${target.divSteps.length} steps total)` : '';

  steps.push({
    title: `המרת החלק השלם לבסיס ${toBase} (חלוקה חוזרת בשאריות)`,
    explanation: `מחלקים את החלק השלם ב-${toBase} שוב ושוב עד לקבלת מנה 0, וקוראים את השאריות מלמטה למעלה (מהשארית האחרונה לראשונה).`,
    formula: `${divLines}${divMore}\nInteger part (bottom → top): (${target.intOut})_${toBase}`,
    result: `(${target.intOut})_${toBase}`,
  });

  // Step 3: Fractional part if present
  if (parsed.fracNumBig > 0n) {
    const mulLines = target.mulSteps
      .slice(0, 10)
      .map((s) => `${s.fracBefore.toFixed(6)} × ${toBase} = ${s.product.toFixed(6)}  → digit '${s.digit}'`)
      .join('\n');
    const repeatNote = target.repeatingStart >= 0
      ? `השבר אינו סופי בבסיס ${toBase}! המחזור החוזר הוא (${target.repeatingPeriod}).`
      : target.isExact
        ? `ההמרה של החלק השברי בבסיס ${toBase} הסתיימה בדיוק ללא שארית.`
        : `השבר נחתך לאחר ${target.mulSteps.length} ספרות.`;

    steps.push({
      title: `המרת החלק השברי לבסיס ${toBase} (כפל חוזר)`,
      explanation: `כופלים את החלק השברי ב-${toBase} בכל שלב ורושמים את החלק השלם שמתקבל (מלמעלה למטה). ${repeatNote}`,
      formula: `${mulLines}\nResult: (${target.periodicNotation})_${toBase}`,
      result: `(${target.periodicNotation})_${toBase}`,
    });
  }

  // Step 4: Fast grouping (Hex 4-bit nibbles & Octal 3-bit triplets)
  const hexMapStr = hexGroups.map((g) => `${g.bits}→${g.hex}`).join(' | ');
  const octMapStr = octGroups.map((g) => `${g.bits}→${g.oct}`).join(' | ');
  steps.push({
    title: 'קיצור דרך מהיר בין בסיסי חזקות של 2 (בינארי ↔ אוקטלי ↔ הקסדצימלי)',
    explanation: 'מאחר ש-16 = 2⁴ ו-8 = 2³, כל ספרה הקסדצימלית שקולה בדיוק ל-4 סיביות (Nibble) וכל ספרה אוקטלית שקולה ל-3 סיביות.',
    formula:
      `Binary → Hex (4-bit): ${hexMapStr}\n` +
      `Binary → Oct (3-bit): ${octMapStr}\n` +
      `Summary: BIN=${bases.bin.periodicNotation} | OCT=${bases.oct.periodicNotation} | DEC=${bases.dec.periodicNotation} | HEX=${bases.hex.periodicNotation}`,
    result: `(${target.periodicNotation})_${toBase}`,
  });

  return steps;
}

export function buildBitwiseSteps(res) {
  const { op, bits, a, b, result, flags, shiftAmount, x86Mnemonic, armMnemonic, shiftCompare } = res;
  const info = BITWISE_OPS.find((o) => o.id === op) || { descHe: op, unary: false, isShift: false };
  const steps = [];

  steps.push({
    title: `הצגת האופרנדים והוראת האסמבלי (${op}, ${bits}-bit)`,
    explanation: info.descHe,
    formula: info.unary
      ? `A = ${a.binaryGrouped}₂  (${a.hex}, unsigned=${a.rawUnsigned}, signed=${a.signedTwos})\nASM: ${x86Mnemonic}   |   ARM: ${armMnemonic}`
      : `A = ${a.binaryGrouped}₂  (${a.hex}, dec=${a.rawUnsigned})\nB = ${b.binaryGrouped}₂  (${b.hex}, dec=${b.rawUnsigned})\nASM: ${x86Mnemonic}   |   ARM: ${armMnemonic}`,
    result: x86Mnemonic,
  });

  if (info.isShift) {
    const outStr = res.shiftedOutBits.length > 0 ? res.shiftedOutBits.join('') : '—';
    const extra = shiftCompare && shiftCompare.differs
      ? `\nCompare: SHR=${shiftCompare.logical.binaryGrouped}₂ (${shiftCompare.logical.signedTwos}) vs SAR=${shiftCompare.arithmetic.binaryGrouped}₂ (${shiftCompare.arithmetic.signedTwos})`
      : '';
    steps.push({
      title: `ביצוע ${op} ב-${shiftAmount} סיביות ומעקב אחר סיבית הנשא CF`,
      explanation: op === 'SAR'
        ? `בהזזה אריתמטית ימינה סיבית הסימן המקורית (MSB = ${a.msb}) משוכפלת משמאל — כך שמתקיימת חלוקה שלמה ב-2^${shiftAmount} עם שמירת הסימן.`
        : op === 'SHR'
          ? `בהזזה לוגית ימינה נכנסים אפסים משמאל — מתאים למספרים ללא סימן (Unsigned ÷ 2^${shiftAmount}).`
          : op === 'SHL'
            ? `בהזזה שמאלה נכנסים אפסים מימין — שקול לכפל ב-2^${shiftAmount} מודולו 2^${bits}.`
            : 'בסיבוב (Rotate) הסיביות היוצאות מקצה אחד חוזרות מיד לקצה השני מבלי שיאבדו.',
      formula:
        `Input : ${a.binaryGrouped}₂\n` +
        `Output: ${result.binaryGrouped}₂  (${result.hex})\n` +
        `Shifted-out bits: [${outStr}]  ⇒  Last bit into CF = ${flags.CF}${extra}`,
      result: `${result.hex} (signed=${result.signedTwos}, unsigned=${result.rawUnsigned})`,
    });
  } else {
    steps.push({
      title: `יישום פעולת ${op} סיבית-אחר-סיבית`,
      explanation: op === 'BSWAP'
        ? `היפוך סדר הבתים משנה ייצוג Big-Endian [${a.bytes.bigEndian.join(' ')}] ל-[${result.bytes.bigEndian.join(' ')}].`
        : 'כל עמודת סיביות מחושבת באופן בלתי תלוי לפי טבלת האמת של השער הלוגי.',
      formula: info.unary
        ? `A   = ${a.binaryGrouped}₂\nRes = ${result.binaryGrouped}₂  (${result.hex})`
        : `A   = ${a.binaryGrouped}₂\nB   = ${b.binaryGrouped}₂\nRes = ${result.binaryGrouped}₂  (${result.hex})`,
      result: `${result.binaryGrouped}₂ (${result.hex})`,
    });
  }

  steps.push({
    title: 'עדכון דגלי הסטטוס של המעבד (FLAGS)',
    explanation: `דגל האפס ZF=${flags.ZF} (${flags.ZF ? 'התוצאה אפס' : 'התוצאה שונה מאפס'}), דגל הסימן SF=${flags.SF} (MSB=${result.msb}), דגל הנשא CF=${flags.CF}, דגל הגלישה OF=${flags.OF}, דגל הזוגיות PF=${flags.PF}.`,
    formula: `ZF=${flags.ZF} | SF=${flags.SF} | CF=${flags.CF} | OF=${flags.OF} | PF=${flags.PF}\nUnsigned = ${result.rawUnsigned}  |  Two's Comp Signed = ${result.signedTwos}`,
    result: `ZF=${flags.ZF}, SF=${flags.SF}, CF=${flags.CF}`,
  });

  return steps;
}
