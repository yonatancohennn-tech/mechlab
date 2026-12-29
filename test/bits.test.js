import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approxEqual } from '../src/core/math.js';
import {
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
  parseBaseNumber,
  convertBase,
  evalBitwiseOp,
  buildTwosComplementSteps,
  buildIEEE754Steps,
  buildBaseConversionSteps,
  buildBitwiseSteps,
} from '../src/core/bits.js';
import { generateBitsProblems } from '../src/modules/bits/practice.js';

describe('src/core/bits — independent analytic verification (Two\'s Complement, IEEE-754, Bases, Bitwise ALU)', () => {
  it('verifies Two\'s complement encoding/decoding across 4/8/16/32 bits, exhaustive 8-bit identities & sign/zero extension', () => {
    // Canonical reference cases from docs/VALIDATION.md
    const m128 = encodeTwosComplement(-128, 8);
    assert.equal(m128.binary, '10000000');
    assert.equal(m128.hex, '0x80');
    assert.equal(m128.signedTwos, -128);
    assert.equal(m128.rawUnsigned, 128);
    assert.equal(m128.negOverflow, true);

    const m1 = encodeTwosComplement(-1, 8);
    assert.equal(m1.binary, '11111111');
    assert.equal(m1.hex, '0xFF');
    assert.equal(m1.signedTwos, -1);
    assert.equal(m1.isNegZeroOnes, true);

    const m42 = encodeTwosComplement(-42, 8);
    assert.equal(m42.binary, '11010110');
    assert.equal(m42.hex, '0xD6');
    assert.equal(m42.rawUnsigned, 214);
    assert.equal(m42.signedOnes, -41);
    assert.equal(m42.signMagnitude, -86);

    // 16-bit & 32-bit boundary checks
    assert.equal(encodeTwosComplement(-32768, 16).hex, '0x8000');
    assert.equal(encodeTwosComplement(-1, 16).hex, '0xFFFF');
    assert.equal(encodeTwosComplement(-2147483648, 32).hex, '0x80000000');
    assert.equal(encodeTwosComplement(2147483647, 32).hex, '0x7FFFFFFF');
    assert.equal(decodeIntegerBits('0xFFFFFFFF', 32).signedTwos, -1);
    assert.equal(decodeIntegerBits('0xFFFFFFFF', 32).rawUnsigned, 4294967295);

    // Exhaustive verification over all 256 8-bit bit patterns
    for (let u = 0; u < 256; u++) {
      const dec = decodeIntegerBits(u, 8);
      const expectedSigned = u >= 128 ? u - 256 : u;
      assert.equal(dec.signedTwos, expectedSigned);
      // Verify weighted polynomial sum matches signedTwos exactly
      const polySum = dec.terms.reduce((acc, t) => acc + t.contribution, 0);
      assert.equal(polySum, expectedSigned);
      // Round-trip encode
      const reEnc = encodeTwosComplement(expectedSigned, 8);
      assert.equal(reEnc.rawUnsigned, u);
    }

    // Range rejection without wrap
    assert.throws(() => encodeTwosComplement(128, 8), RangeError);
    assert.throws(() => encodeTwosComplement(-129, 8), RangeError);

    // Sign extension (MOVSX) vs Zero extension (MOVZX)
    const extNeg = extendBits('0xD6', 8, 16); // -42 (214 unsigned)
    assert.equal(extNeg.signExtended.hex, '0xFFD6');
    assert.equal(extNeg.signExtended.signedTwos, -42);
    assert.equal(extNeg.zeroExtended.hex, '0x00D6');
    assert.equal(extNeg.zeroExtended.rawUnsigned, 214);

    const extPos = extendBits('0x5A', 8, 32); // +90
    assert.equal(extPos.signExtended.hex, '0x0000005A');
    assert.equal(extPos.zeroExtended.hex, '0x0000005A');
  });

  it('exhaustively verifies N-bit Two\'s complement ADD/SUB & CPU flags (OF=Cin^Cout, CF, ZF, SF, PF) over all 512 4-bit pairs', () => {
    const r4 = twosComplementRange(4);
    assert.equal(r4.minSigned, -8);
    assert.equal(r4.maxSigned, 7);

    // Exhaustively test every (a, b) in [-8, 7] x [-8, 7] for BOTH add and sub!
    for (let a = -8; a <= 7; a++) {
      for (let b = -8; b <= 7; b++) {
        const aU = (a + 16) & 15;
        const bU = (b + 16) & 15;

        // ADD
        const addRes = addSubTwosComplement(a, b, 4, 'add');
        const exactAddS = a + b;
        const exactAddU = aU + bU;
        const expectedOvfAdd = exactAddS < -8 || exactAddS > 7 ? 1 : 0;
        const expectedCfAdd = exactAddU > 15 ? 1 : 0;
        assert.equal(addRes.flags.OF, expectedOvfAdd, `4-bit ADD OF mismatch for ${a} + ${b}`);
        assert.equal(addRes.flags.OF, addRes.cInMSB ^ addRes.cOutMSB);
        assert.equal(addRes.flags.CF, expectedCfAdd, `4-bit ADD CF mismatch for ${a} + ${b}`);
        assert.equal(addRes.flags.ZF, addRes.result.rawUnsigned === 0 ? 1 : 0);
        assert.equal(addRes.flags.SF, addRes.result.signedTwos < 0 ? 1 : 0);
        assert.equal(addRes.result.rawUnsigned, exactAddU & 15);

        // SUB
        const subRes = addSubTwosComplement(a, b, 4, 'sub');
        const exactSubS = a - b;
        const expectedOvfSub = exactSubS < -8 || exactSubS > 7 ? 1 : 0;
        const expectedCfSub = aU < bU ? 1 : 0; // x86 borrow flag
        assert.equal(subRes.flags.OF, expectedOvfSub, `4-bit SUB OF mismatch for ${a} - ${b}`);
        assert.equal(subRes.flags.OF, subRes.cInMSB ^ subRes.cOutMSB);
        assert.equal(subRes.flags.CF, expectedCfSub, `4-bit SUB CF mismatch for ${a} - ${b}`);
        assert.equal(subRes.flags.ZF, subRes.result.rawUnsigned === 0 ? 1 : 0);
        assert.equal(subRes.flags.SF, subRes.result.signedTwos < 0 ? 1 : 0);
        assert.equal(subRes.result.rawUnsigned, (aU - bU + 16) & 15);
      }
    }

    // Specific 8-bit classic cases
    const ovfPos = addSubTwosComplement(100, 50, 8, 'add');
    assert.equal(ovfPos.result.signedTwos, -106);
    assert.equal(ovfPos.flags.OF, 1);
    assert.equal(ovfPos.flags.CF, 0);

    const negOnePlusOne = addSubTwosComplement(-1, 1, 8, 'add');
    assert.equal(negOnePlusOne.result.signedTwos, 0);
    assert.equal(negOnePlusOne.flags.ZF, 1);
    assert.equal(negOnePlusOne.flags.CF, 1);
    assert.equal(negOnePlusOne.flags.OF, 0);

    const minMinusOne = addSubTwosComplement(-128, 1, 8, 'sub');
    assert.equal(minMinusOne.result.signedTwos, 127);
    assert.equal(minMinusOne.flags.OF, 1);
    assert.equal(minMinusOne.flags.CF, 0);
  });

  it('verifies IEEE-754 binary32 & binary64 bit encoding, exact dyadic decimal, rounding ties-to-even, subnormals & specials', () => {
    // 1. Canonical binary32 reference: -13.625 <-> 0xC15A0000
    const f32Ref = encodeIEEE754('-13.625', 'float32');
    assert.equal(f32Ref.hex, '0xC15A0000');
    assert.equal(f32Ref.sign, 1);
    assert.equal(f32Ref.expRaw, 130);
    assert.equal(f32Ref.unbiasedExp, 3);
    assert.equal(f32Ref.exactDecimal, '-13.625');
    assert.equal(f32Ref.rounding.absError, 0);
    assert.deepEqual(f32Ref.bytes.bigEndian, ['C1', '5A', '00', '00']);
    assert.deepEqual(f32Ref.bytes.littleEndian, ['00', '00', '5A', 'C1']);
    assert.equal(decodeIEEE754('0xC15A0000', 'float32').value, -13.625);

    // 2. Canonical binary64 reference: -13.625 <-> 0xC02B400000000000
    const f64Ref = encodeIEEE754('-13.625', 'float64');
    assert.equal(f64Ref.hex, '0xC02B400000000000');
    assert.equal(f64Ref.expRaw, 1026);
    assert.equal(f64Ref.unbiasedExp, 3);
    assert.equal(f64Ref.exactDecimal, '-13.625');
    assert.equal(f64Ref.rounding.absError, 0);
    assert.equal(decodeIEEE754('0xC02B400000000000', 'float64').value, -13.625);

    // 3. Repeating binary fraction 0.1 in float32 & float64: exact stored decimal & exact rounding error
    const f32P1 = encodeIEEE754('0.1', 'float32');
    assert.equal(f32P1.hex, '0x3DCCCCCD');
    assert.equal(f32P1.exactDecimal, '0.100000001490116119384765625');
    assert.ok(approxEqual(f32P1.rounding.signedError, 1.4901161193847656e-9, 1e-18, 1e-12));

    const f64P1 = encodeIEEE754('0.1', 'float64');
    assert.equal(f64P1.hex, '0x3FB999999999999A');
    assert.equal(f64P1.exactDecimal, '0.1000000000000000055511151231257827021181583404541015625');
    assert.ok(approxEqual(f64P1.rounding.signedError, 5.551115123125783e-18, 1e-26, 1e-12));

    // 4. Round-to-nearest ties-to-even (independent mathematical boundary checks)
    // Halfway between 1.0 (LSB=0) and 1.0 + 2^-23 (LSB=1): 1 + 2^-24 = 1.000000059604644775390625 -> rounds to EVEN (1.0 = 0x3F800000)
    const tieEvenDown = encodeIEEE754('1.000000059604644775390625', 'float32');
    assert.equal(tieEvenDown.hex, '0x3F800000');
    // Halfway between 1 + 2^-23 (LSB=1) and 1 + 2^-22 (LSB=0): 1 + 3*2^-24 = 1.000000178813934326171875 -> rounds UP to EVEN (0x3F800002)
    const tieEvenUp = encodeIEEE754('1.000000178813934326171875', 'float32');
    assert.equal(tieEvenUp.hex, '0x3F800002');

    // 5. Special values: +0, -0, +Inf, -Inf, qNaN, sNaN, Subnormal, Max Normal
    assert.equal(encodeIEEE754('0', 'float32').hex, '0x00000000');
    assert.equal(encodeIEEE754('-0', 'float32').hex, '0x80000000');
    assert.equal(Object.is(decodeIEEE754('0x80000000', 'float32').value, -0), true);
    assert.equal(encodeIEEE754('Infinity', 'float32').hex, '0x7F800000');
    assert.equal(encodeIEEE754('-Infinity', 'float32').hex, '0xFF800000');
    assert.equal(decodeIEEE754('0x7FC00000', 'float32').category, 'nan');
    assert.equal(decodeIEEE754('0x7FC00000', 'float32').isQuietNaN, true);
    assert.equal(decodeIEEE754('0x7F800001', 'float32').isQuietNaN, false);

    // Smallest positive subnormal: 2^-149 in float32, 2^-1074 in float64
    const sub32 = decodeIEEE754('0x00000001', 'float32');
    assert.equal(sub32.category, 'subnormal');
    assert.equal(sub32.value, 2 ** -149);
    assert.equal(sub32.ulp, 2 ** -149);
    assert.equal(sub32.nextDownHex, '0x00000000');
    assert.equal(sub32.nextUpHex, '0x00000002');

    const sub64 = decodeIEEE754('0x0000000000000001', 'float64');
    assert.equal(sub64.category, 'subnormal');
    assert.equal(sub64.value, 2 ** -1074);

    // Cross-check our pure BigInt rational encoder against hardware DataView across diverse decimal values
    const testNums = ['0.15625', '3.141592653589793', '-273.15', '6.02214076e23', '1.602176634e-19', '1e-40', '-1e-45', '3.4028234663852886e38'];
    const buf = new ArrayBuffer(8);
    const dv = new DataView(buf);
    for (const s of testNums) {
      const f64 = encodeIEEE754(s, 'float64');
      dv.setFloat64(0, Number(s), false);
      const ref64 = (BigInt(dv.getUint32(0, false)) << 32n) | BigInt(dv.getUint32(4, false));
      assert.equal(f64.rawBig, ref64, `float64 mismatch on "${s}"`);

      const f32 = encodeIEEE754(s, 'float32');
      dv.setFloat32(0, Number(s), false);
      const ref32 = BigInt(dv.getUint32(0, false));
      assert.equal(f32.rawBig, ref32, `float32 mismatch on "${s}"`);
    }

    // ULP curve sampling sanity
    const curve = sampleIeeeUlpCurve('float32', 0);
    assert.ok(curve.logX.length > 20 && curve.logX.length === curve.logUlp.length);
  });

  it('verifies arbitrary base conversions (2..36), exact fractions, repeating cycle detection & nibble grouping', () => {
    // 255_10 <-> FF_16 <-> 377_8 <-> 11111111_2
    const c255 = convertBase('255', 10, 16);
    assert.equal(c255.bases.hex.plain, 'FF');
    assert.equal(c255.bases.oct.plain, '377');
    assert.equal(c255.bases.bin.plain, '11111111');
    assert.equal(c255.hexGroups.length, 2);
    assert.equal(c255.hexGroups[0].hex, 'F');

    // CAFE_16 <-> 51966_10
    const cafe = convertBase('CAFE', 16, 10);
    assert.equal(cafe.bases.dec.plain, '51966');
    assert.equal(cafe.bases.bin.plain, '1100101011111110');

    // Exact dyadic fraction: 13.625_10 <-> 1101.101_2 <-> 15.5_8 <-> D.A_16
    const dyad = convertBase('13.625', 10, 2);
    assert.equal(dyad.target.isExact, true);
    assert.equal(dyad.bases.bin.plain, '1101.101');
    assert.equal(dyad.bases.oct.plain, '15.5');
    assert.equal(dyad.bases.hex.plain, 'D.A');

    // Repeating binary fraction: 0.1_10 = 0.0(0011)_2
    const rep2 = convertBase('0.1', 10, 2);
    assert.equal(rep2.target.isExact, false);
    assert.equal(rep2.target.repeatingStart, 1);
    assert.equal(rep2.target.repeatingPeriod, '0011');
    assert.equal(rep2.target.periodicNotation, '0.0(0011)');

    // Repeating decimal fraction: (0.1)_3 = 1/3 = 0.(3)_10
    const rep10 = convertBase('0.1', 3, 10);
    assert.equal(rep10.target.isExact, false);
    assert.equal(rep10.target.repeatingStart, 0);
    assert.equal(rep10.target.repeatingPeriod, '3');
    assert.equal(rep10.target.periodicNotation, '0.(3)');

    // Base-36 round-trip
    const b36To10 = convertBase('MECHLAB', 36, 10);
    const b10To36 = convertBase(b36To10.target.plain, 10, 36);
    assert.equal(b10To36.target.plain, 'MECHLAB');

    // Negative fractional hex -> decimal
    const negHex = convertBase('-1A.8', 16, 10);
    assert.equal(negHex.target.plain, '-26.5');

    // Invalid digit rejection
    assert.throws(() => parseBaseNumber('102', 2), RangeError);
    assert.throws(() => parseBaseNumber('89', 8), RangeError);
  });

  it('verifies Bitwise ALU operations, SAR vs SHR divergence, ROL/ROR inverses, BSWAP & CPU flags', () => {
    // Logic ops
    assert.equal(evalBitwiseOp({ a: '0xB6', b: '0x0F', op: 'AND', bits: 8 }).result.hex, '0x06');
    assert.equal(evalBitwiseOp({ a: '0xB6', b: '0x0F', op: 'OR', bits: 8 }).result.hex, '0xBF');
    assert.equal(evalBitwiseOp({ a: '0xA5', b: '0xFF', op: 'XOR', bits: 8 }).result.hex, '0x5A');
    assert.equal(evalBitwiseOp({ a: '0xA5', op: 'NOT', bits: 8 }).result.hex, '0x5A');

    // Zero flag on XOR self
    const zSelf = evalBitwiseOp({ a: '0xC3', b: '0xC3', op: 'XOR', bits: 8 });
    assert.equal(zSelf.result.rawUnsigned, 0);
    assert.equal(zSelf.flags.ZF, 1);
    assert.equal(zSelf.flags.SF, 0);
    assert.equal(zSelf.flags.PF, 1);

    // Critical assembly test: SAR vs SHR on negative 8-bit integer -32 (0xE0 = 1110_0000)
    const sarRes = evalBitwiseOp({ a: '0xE0', op: 'SAR', bits: 8, shiftAmount: 2 });
    assert.equal(sarRes.result.hex, '0xF8');
    assert.equal(sarRes.result.signedTwos, -8); // -32 / 4 = -8 (sign preserved!)
    assert.equal(sarRes.flags.SF, 1);
    assert.equal(sarRes.shiftCompare.differs, true);

    const shrRes = evalBitwiseOp({ a: '0xE0', op: 'SHR', bits: 8, shiftAmount: 2 });
    assert.equal(shrRes.result.hex, '0x38');
    assert.equal(shrRes.result.rawUnsigned, 56); // 224 / 4 = 56
    assert.equal(shrRes.flags.SF, 0);

    // SAR of -1 (0xFF) stays -1 with CF=1
    const sarM1 = evalBitwiseOp({ a: '0xFF', op: 'SAR', bits: 8, shiftAmount: 3 });
    assert.equal(sarM1.result.hex, '0xFF');
    assert.equal(sarM1.flags.CF, 1);

    // SHL carry-out check: 0x85 << 1 = 0x0A, CF = 1
    const shl1 = evalBitwiseOp({ a: '0x85', op: 'SHL', bits: 8, shiftAmount: 1 });
    assert.equal(shl1.result.hex, '0x0A');
    assert.equal(shl1.flags.CF, 1);
    assert.equal(shl1.flags.OF, 1); // MSB flipped from 1 to 0

    // ROL / ROR exact inverse across 8, 16, 32 bits
    for (const [w, val, k] of [[8, '0xA7', 3], [16, '0xBEEF', 5], [32, '0xDEADBEEF', 13]]) {
      const left = evalBitwiseOp({ a: val, op: 'ROL', bits: w, shiftAmount: k });
      const back = evalBitwiseOp({ a: left.result.rawUnsignedBig, op: 'ROR', bits: w, shiftAmount: k });
      assert.equal(back.result.hex, val);
    }

    // BSWAP endianness
    assert.equal(evalBitwiseOp({ a: '0x12345678', op: 'BSWAP', bits: 32 }).result.hex, '0x78563412');
    assert.equal(evalBitwiseOp({ a: '0xCAFE', op: 'BSWAP', bits: 16 }).result.hex, '0xFECA');
  });

  it('solves all presets cleanly, builds Hebrew steps, and generates 10 deterministic practice problems', () => {
    for (const pr of TWOS_PRESETS) {
      const arith = addSubTwosComplement(pr.a, pr.b, pr.bits, pr.op);
      const steps = buildTwosComplementSteps(arith);
      assert.ok(steps.length >= 4);
    }
    for (const pr of IEEE754_PRESETS) {
      const enc = encodeIEEE754(pr.input, pr.precision);
      const steps = buildIEEE754Steps(enc);
      assert.ok(steps.length >= 2);
    }
    for (const pr of BASE_PRESETS) {
      const conv = convertBase(pr.input, pr.fromBase, pr.toBase);
      const steps = buildBaseConversionSteps(conv);
      assert.ok(steps.length >= 3);
    }
    for (const pr of BITWISE_PRESETS) {
      const res = evalBitwiseOp({ a: pr.a, b: pr.b, op: pr.op, bits: pr.bits, shiftAmount: pr.shiftAmount });
      const steps = buildBitwiseSteps(res);
      assert.ok(steps.length >= 3);
    }

    // Practice problem generator determinism & integrity across multiple seeds
    const pA = generateBitsProblems(123);
    const pB = generateBitsProblems(123);
    const pC = generateBitsProblems(999);

    assert.equal(pA.length, 10);
    assert.deepEqual(pA.map((p) => p.answer), pB.map((p) => p.answer));
    assert.notDeepEqual(pA.map((p) => p.answer), pC.map((p) => p.answer));

    for (const seed of [7, 42, 123, 555, 2026]) {
      const set = generateBitsProblems(seed);
      assert.equal(set.length, 10);
      for (const prob of set) {
        assert.ok(prob.prompt.length > 12);
        assert.ok(Array.isArray(prob.steps) && prob.steps.length >= 1);
        if (prob.type === 'number') {
          assert.ok(Number.isFinite(prob.answer), `Non-finite numeric answer in ${prob.id}`);
        } else {
          assert.equal(prob.type, 'choice');
          assert.equal(prob.choices.length, 4, `Expected 4 choices in ${prob.id}`);
          const vals = new Set(prob.choices.map((c) => c.value));
          assert.equal(vals.size, 4, `Duplicate choice values in ${prob.id}`);
          assert.ok(vals.has(prob.answer), `Answer missing from choices in ${prob.id}`);
        }
      }
    }
  });

  it('handles skeptical edge cases: shift/rotate k > bits & 64-bit BSWAP, off-by-one base cycles & 320-digit fractions, strict integer & Unicode-minus validation, double-rounding avoidance & uniform practice distractors', () => {
    // A1: Unclamped shift/rotate counts k > bits and 64-bit BSWAP mnemonics
    const rol9 = evalBitwiseOp({ a: '0x81', op: 'ROL', bits: 8, shiftAmount: 9 });
    assert.equal(rol9.result.hex, '0x03');
    assert.equal(rol9.flags.CF, 1);

    const ror9 = evalBitwiseOp({ a: '0x81', op: 'ROR', bits: 8, shiftAmount: 9 });
    assert.equal(ror9.result.hex, '0xC0');
    assert.equal(ror9.flags.CF, 1);

    const shl9 = evalBitwiseOp({ a: '0x01', op: 'SHL', bits: 8, shiftAmount: 9 });
    assert.equal(shl9.result.rawUnsigned, 0);
    assert.equal(shl9.flags.CF, 0);

    const shr9 = evalBitwiseOp({ a: '0x80', op: 'SHR', bits: 8, shiftAmount: 9 });
    assert.equal(shr9.result.rawUnsigned, 0);
    assert.equal(shr9.flags.CF, 0);

    const bswap64 = evalBitwiseOp({ a: '0x0123456789ABCDEF', op: 'BSWAP', bits: 64 });
    assert.equal(bswap64.result.hex, '0xEFCDAB8967452301');
    assert.equal(bswap64.x86Mnemonic, 'BSWAP RAX');
    assert.equal(bswap64.armMnemonic, 'REV X0, X0');

    // A2: Exact repeating-cycle detection on boundary maxFracDigits (no off-by-one miss) & overflow-safe huge fractions
    const cyc5 = convertBase('0.1', 10, 2, { maxFracDigits: 5 });
    assert.equal(cyc5.target.repeatingStart, 1);
    assert.equal(cyc5.target.repeatingPeriod, '0011');
    assert.equal(cyc5.target.periodicNotation, '0.0(0011)');

    const cyc17 = convertBase('0.1', 17, 10); // exact decimal period 16 with default maxFracDigits = 16
    assert.equal(cyc17.target.repeatingStart, 0);
    assert.equal(cyc17.target.repeatingPeriod, '0588235294117647');
    assert.equal(cyc17.target.periodicNotation, '0.(0588235294117647)');

    const hugeFrac = convertBase('0.' + '9'.repeat(320), 10, 2, { maxFracDigits: 8 });
    assert.ok(Number.isFinite(hugeFrac.parsed.valueFloat));
    assert.ok(hugeFrac.target.mulSteps.every((st) => Number.isFinite(st.fracBefore) && Number.isFinite(st.product)));

    // A3: Strict integer validation in encodeTwosComplement & Unicode minus (\u2212) support across encoders
    assert.throws(() => encodeTwosComplement('1.5', 8), RangeError);
    assert.throws(() => encodeTwosComplement('abc', 8), RangeError);
    assert.throws(() => encodeTwosComplement(1.5, 8), RangeError);
    assert.equal(encodeTwosComplement('\u221242', 8).hex, '0xD6');
    assert.equal(encodeIEEE754('\u221213.625', 'float32').hex, '0xC15A0000');
    assert.equal(encodeIEEE754('\u221213.625', 'float64').hex, '0xC02B400000000000');
    assert.equal(parseBaseNumber('-0.0', 10).normalizedInput, '0.0');

    // IEEE-754 double-rounding avoidance test for float32:
    // Exact float32 midpoint between 1 + 2^-23 (odd LSB) and 1 + 2^-22 is 1 + 3*2^-24 = 1.000000178813934326171875;
    // Subtracting 1e-26 stays strictly below the midpoint so direct BigInt rounding MUST round DOWN to 0x3F800001,
    // whereas rounding to float64 first would round up to the exact midpoint and double-round UP to 0x3F800002!
    const noDoubleRound = encodeIEEE754('1.00000017881393432617187499', 'float32');
    assert.equal(noDoubleRound.hex, '0x3F800001');

    // Subnormal-to-normal rounding boundary in float32: 2^-126 - 2^-150 rounds ties-to-even UP to smallest normal 0x00800000
    // 2^-126 * (1 - 2^-24) = exact midpoint between max subnormal (0x007FFFFF, odd) and min normal (0x00800000, even)
    const maxSubVal = (2 ** -126) * (1 - 2 ** -23);
    const minNormVal = 2 ** -126;
    const subToNormMid = encodeIEEE754(String(0.5 * (maxSubVal + minNormVal)), 'float32');
    assert.equal(subToNormMid.hex, '0x00800000');
    assert.equal(subToNormMid.category, 'normal');

    // A4: Practice Problem 5 choice labels must all have uniform hex-only formatting (no binary giveaway on correct answer)
    for (const seed of [7, 42, 123, 2026]) {
      const p5 = generateBitsProblems(seed)[4];
      for (const ch of p5.choices) {
        assert.match(ch.label, /^0x[0-9A-F]+$/, `Seed ${seed}: Problem 5 choice "${ch.label}" leaked extra formatting`);
      }
    }
  });
});
