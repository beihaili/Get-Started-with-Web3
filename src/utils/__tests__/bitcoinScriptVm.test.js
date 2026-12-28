// @vitest-environment node
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  BITCOIN_SCRIPT_PRESETS,
  MAX_OPS_PER_SCRIPT,
  MAX_STACK_SIZE,
  bytesToHex,
  compileBitcoinAsm,
  decodeScriptNum,
  disassembleBitcoinBytes,
  encodeScriptNum,
  hash160Bytes,
  hash256Bytes,
  hexToBytes,
  ripemd160Bytes,
  sha1Bytes,
  sha256Bytes,
  traceBitcoinScript,
} from '../bitcoinScriptVm.js';

describe('bitcoinScriptVm', () => {
  it('computes genuine SHA-256, SHA-1, RIPEMD-160, HASH160, and HASH256 digests', () => {
    for (const msg of [
      '',
      'abc',
      'a'.repeat(55),
      'a'.repeat(56),
      'a'.repeat(64),
      'hello bitcoin',
    ]) {
      const buf = Buffer.from(msg, 'utf8');
      expect(bytesToHex(sha256Bytes(buf))).toBe(
        crypto.createHash('sha256').update(buf).digest('hex')
      );
      expect(bytesToHex(sha1Bytes(buf))).toBe(crypto.createHash('sha1').update(buf).digest('hex'));
    }

    // Canonical RIPEMD-160 test vectors
    expect(bytesToHex(ripemd160Bytes(Buffer.from('', 'utf8')))).toBe(
      '9c1185a5c5e9fc54612808977ee8f548b2258d31'
    );
    expect(bytesToHex(ripemd160Bytes(Buffer.from('abc', 'utf8')))).toBe(
      '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc'
    );

    // Canonical secp256k1 generator G compressed pubkey -> HASH160 matching BIP-173 vector bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4
    const gCompressed = hexToBytes(
      '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'
    );
    expect(bytesToHex(hash160Bytes(gCompressed))).toBe('751e76e8199196d454941c45d1b3a323f1433bd6');
    expect(bytesToHex(hash256Bytes(Buffer.from('hello', 'utf8')))).toBe(
      crypto
        .createHash('sha256')
        .update(crypto.createHash('sha256').update('hello').digest())
        .digest('hex')
    );
  });

  it('encodes and decodes Bitcoin CScriptNum values including negative zero and 5-byte timelocks', () => {
    for (const val of [
      0, 1, -1, 16, -16, 127, 128, -128, 32768, -32768, 850000, 2147483647, -2147483647,
    ]) {
      const enc = encodeScriptNum(val);
      const dec = decodeScriptNum(enc, 4);
      expect(dec.ok).toBe(true);
      expect(dec.value).toBe(val);
    }

    // Negative zero 0x80 and 0x0080 evaluate to 0
    expect(decodeScriptNum(Uint8Array.of(0x80)).value).toBe(0);
    expect(decodeScriptNum(Uint8Array.of(0x00, 0x80)).value).toBe(0);

    // 5-byte unsigned locktime fails 4-byte arithmetic decode but passes 5-byte CLTV decode
    const fiveByte = encodeScriptNum(0xffffffffn);
    expect(fiveByte).toHaveLength(5);
    expect(decodeScriptNum(fiveByte, 4).ok).toBe(false);
    expect(decodeScriptNum(fiveByte, 5).value).toBe(4294967295);
  });

  it('executes P2PKH preset step-by-step and rejects invalid signatures or mismatched pubkeys', () => {
    const validRes = traceBitcoinScript(BITCOIN_SCRIPT_PRESETS.p2pkh);
    expect(validRes.ok).toBe(true);
    expect(validRes.valid).toBe(true);
    expect(validRes.steps[0].phase).toBe('init');
    expect(validRes.steps[1].mainStack).toHaveLength(1);
    expect(validRes.steps.at(-1).status).toBe('valid');

    const badSigHex = Object.values(BITCOIN_SCRIPT_PRESETS.p2pkh.txContext.keySigPairs)[0];
    const invalidRes = traceBitcoinScript({
      ...BITCOIN_SCRIPT_PRESETS.p2pkh,
      txContext: {
        ...BITCOIN_SCRIPT_PRESETS.p2pkh.txContext,
        invalidSignatureHexes: new Set([badSigHex]),
      },
    });
    expect(invalidRes.ok).toBe(true);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.error.code).toBe('FALSE_RESULT_AT_END');
  });

  it('executes real two-phase BIP-16 P2SH 2-of-3 multisig and catches the Satoshi dummy bug', () => {
    const p2sh = BITCOIN_SCRIPT_PRESETS.p2shMultisig;
    const okRes = traceBitcoinScript(p2sh);
    expect(okRes.ok).toBe(true);
    expect(okRes.isP2sh).toBe(true);
    expect(okRes.valid).toBe(true);
    expect(okRes.steps.some((s) => s.phase === 'p2shTransition')).toBe(true);
    expect(okRes.steps.some((s) => s.phase === 'redeemScript')).toBe(true);

    // Missing OP_0 triggers Satoshi off-by-one underflow
    const missingDummyRes = traceBitcoinScript({
      ...p2sh,
      scriptSig: p2sh.scriptSigMissingDummy,
    });
    expect(missingDummyRes.valid).toBe(false);
    expect(missingDummyRes.error.code).toBe('DUMMY_ELEMENT_MISSING');

    // Non-empty dummy OP_1 triggers BIP-147 NULLDUMMY violation
    const nonZeroDummyRes = traceBitcoinScript({
      ...p2sh,
      scriptSig: p2sh.scriptSigNonZeroDummy,
    });
    expect(nonZeroDummyRes.valid).toBe(false);
    expect(nonZeroDummyRes.error.code).toBe('NULLDUMMY_VIOLATION');
  });

  it('validates CLTV & CSV timelock consensus rules cleanly', () => {
    const cltv = BITCOIN_SCRIPT_PRESETS.timelock.cltv;
    expect(traceBitcoinScript(cltv).valid).toBe(true);

    const cltvTooEarly = traceBitcoinScript({
      ...cltv,
      txContext: { ...cltv.txContext, lockTime: 849999 },
    });
    expect(cltvTooEarly.valid).toBe(false);
    expect(cltvTooEarly.error.code).toBe('CLTV_FAILED');

    const cltvTypeMismatch = traceBitcoinScript({
      ...cltv,
      txContext: { ...cltv.txContext, lockTime: 1700000000 },
    });
    expect(cltvTypeMismatch.valid).toBe(false);
    expect(cltvTypeMismatch.error.code).toBe('CLTV_FAILED');

    const cltvFinalSeq = traceBitcoinScript({
      ...cltv,
      txContext: { ...cltv.txContext, sequence: 0xffffffff },
    });
    expect(cltvFinalSeq.valid).toBe(false);
    expect(cltvFinalSeq.error.code).toBe('CLTV_FAILED');

    const csv = BITCOIN_SCRIPT_PRESETS.timelock.csv;
    expect(traceBitcoinScript(csv).valid).toBe(true);
    expect(
      traceBitcoinScript({
        ...csv,
        txContext: { ...csv.txContext, sequence: 100 },
      }).error.code
    ).toBe('CSV_FAILED');
    expect(
      traceBitcoinScript({
        ...csv,
        txContext: { ...csv.txContext, version: 1 },
      }).error.code
    ).toBe('CSV_FAILED');
  });

  it('executes both HTLC branches (preimage claim vs timeout refund) and Alt Stack opcodes', () => {
    const htlc = BITCOIN_SCRIPT_PRESETS.htlc;
    const claimOk = traceBitcoinScript({
      scriptSig: htlc.claimScriptSig,
      scriptPubKey: htlc.scriptPubKey,
      txContext: htlc.txContext,
    });
    expect(claimOk.valid).toBe(true);

    const claimBadPreimage = traceBitcoinScript({
      scriptSig: htlc.claimScriptSig.replace(htlc.secretPreimage, 'wrong-secret'),
      scriptPubKey: htlc.scriptPubKey,
      txContext: htlc.txContext,
    });
    expect(claimBadPreimage.valid).toBe(false);
    expect(claimBadPreimage.error.code).toBe('VERIFY_FAILED');

    const refundOk = traceBitcoinScript({
      scriptSig: htlc.refundScriptSig,
      scriptPubKey: htlc.scriptPubKey,
      txContext: htlc.txContext,
    });
    expect(refundOk.valid).toBe(true);

    const altRes = traceBitcoinScript(BITCOIN_SCRIPT_PRESETS.customAltStack);
    expect(altRes.valid).toBe(true);
    expect(altRes.steps.some((s) => s.altStack.length > 0)).toBe(true);
  });

  it('enforces unclosed OP_IF, stack underflow/overflow, disabled opcodes, and opcount limits', () => {
    expect(traceBitcoinScript({ scriptSig: 'OP_1', scriptPubKey: 'OP_IF OP_1' }).error.code).toBe(
      'UNBALANCED_CONDITIONAL'
    );

    expect(traceBitcoinScript({ scriptSig: '', scriptPubKey: 'OP_ELSE OP_ENDIF' }).error.code).toBe(
      'UNBALANCED_CONDITIONAL'
    );

    expect(traceBitcoinScript({ scriptSig: '', scriptPubKey: 'OP_ENDIF' }).error.code).toBe(
      'UNBALANCED_CONDITIONAL'
    );

    expect(traceBitcoinScript({ scriptSig: '', scriptPubKey: 'OP_DUP' }).error.code).toBe(
      'STACK_UNDERFLOW'
    );

    expect(traceBitcoinScript({ scriptSig: '', scriptPubKey: 'OP_FROMALTSTACK' }).error.code).toBe(
      'ALT_STACK_UNDERFLOW'
    );

    // Disabled opcode inside unexecuted branch MUST still fail
    expect(
      traceBitcoinScript({ scriptSig: 'OP_0', scriptPubKey: 'OP_IF OP_CAT OP_ENDIF OP_1' }).error
        .code
    ).toBe('DISABLED_OPCODE');

    // Stack overflow (> 1000 combined items)
    const pushes1001 = Array(MAX_STACK_SIZE + 1)
      .fill('OP_1')
      .join(' ');
    expect(traceBitcoinScript({ scriptSig: '', scriptPubKey: pushes1001 }).error.code).toBe(
      'STACK_OVERFLOW'
    );

    // OpCount limit (> 201 non-push opcodes)
    const ops202 = Array(MAX_OPS_PER_SCRIPT + 1)
      .fill('OP_NOP')
      .join(' ');
    expect(traceBitcoinScript({ scriptSig: 'OP_1', scriptPubKey: ops202 }).error.code).toBe(
      'OP_COUNT_EXCEEDED'
    );

    // Raw hex compile / disassemble error handling
    expect(disassembleBitcoinBytes('4c').code).toBe('TRUNCATED_PUSHDATA');
    expect(compileBitcoinAsm('OP_BOGUS').code).toBe('UNKNOWN_OPCODE');
  });

  it('satisfies GPT-6.3-Astra canonical Script VM adversarial vectors V05..V09', () => {
    // V05: NULLDUMMY rejection on OP_1 dummy
    const v05 = traceBitcoinScript({
      scriptSig: '5100',
      scriptPubKey: '51210279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f8179851ae',
      format: 'hex',
      txContext: { enforceNullDummy: true },
    });
    expect(v05.valid).toBe(false);
    expect(v05.error.code).toBe('NULLDUMMY_VIOLATION');

    // V06: Unexecuted IF branch skipped cleanly -> [01]
    const v06 = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '00634c0101675168',
      format: 'hex',
    });
    expect(v06.valid).toBe(true);
    expect(v06.steps.at(-1).mainStack).toHaveLength(1);
    expect(v06.steps.at(-1).mainStack[0].hex).toBe('01');

    // V07: 5-byte +2^31 integer rejected by 4-byte arithmetic OP_ADD
    const v07 = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '0500000080000093',
      format: 'hex',
    });
    expect(v07.valid).toBe(false);
    expect(v07.error.code).toBe('SCRIPTNUM_OVERFLOW');

    // V08: OP_RETURN halts before OP_1
    const v08 = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '6a51',
      format: 'hex',
    });
    expect(v08.valid).toBe(false);
    expect(v08.error.code).toBe('OP_RETURN_ENCOUNTERED');

    // V09: >1000 stack pushes triggers STACK_OVERFLOW
    const v09 = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '51'.repeat(1001),
      format: 'hex',
    });
    expect(v09.valid).toBe(false);
    expect(v09.error.code).toBe('STACK_OVERFLOW');
  });

  it('enforces fail-closed signatures, non-minimal CScriptNum, unexecuted unknown opcodes, altstack isolation, and BIP-16 P2SH exactness', () => {
    // P0-1: Fail-closed signature verification (rejects forged non-zero bytes without explicit verifier/key binding)
    const forgedSig = traceBitcoinScript({
      scriptSig: '<01> <02>',
      scriptPubKey: 'OP_CHECKSIG',
    });
    expect(forgedSig.ok).toBe(true);
    expect(forgedSig.valid).toBe(false);
    expect(forgedSig.error.code).toBe('FALSE_RESULT_AT_END');

    // Unknown pubkey MUST NOT fall through when keySigPairs is provided
    const unknownKey = traceBitcoinScript({
      scriptSig: '<01> <02>',
      scriptPubKey: 'OP_CHECKSIG',
      txContext: BITCOIN_SCRIPT_PRESETS.p2pkh.txContext,
    });
    expect(unknownKey.valid).toBe(false);

    // P0-2: Unknown/unassigned opcode (0xba) inside unexecuted OP_IF branch MUST be skipped cleanly,
    // while executed 0xba MUST fail with UNKNOWN_OPCODE
    const unexecUnknown = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '0063ba6851',
      format: 'hex',
    });
    expect(unexecUnknown.valid).toBe(true);
    expect(unexecUnknown.steps.at(-1).mainStack[0].hex).toBe('01');

    const execUnknown = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '5163ba6851',
      format: 'hex',
    });
    expect(execUnknown.valid).toBe(false);
    expect(execUnknown.error.code).toBe('UNKNOWN_OPCODE');

    // Nested unexecuted OP_IF with OP_RETURN + 0xff + OP_ELSE must skip safely
    const nestedSkipped = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '0063636a67ff686851',
      format: 'hex',
    });
    expect(nestedSkipped.valid).toBe(true);

    // P1-1: Non-minimal CScriptNum rejection under MINIMALDATA (default true in VM)
    expect(decodeScriptNum(Uint8Array.of(0x00), 4, true).code).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(decodeScriptNum(Uint8Array.of(0x80), 4, true).code).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(decodeScriptNum(Uint8Array.of(0x01, 0x00), 4, true).code).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(decodeScriptNum(Uint8Array.of(0x01, 0x80), 4, true).code).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(decodeScriptNum(Uint8Array.of(0x80, 0x00), 4, true)).toMatchObject({
      ok: true,
      value: 128,
    });

    expect(
      traceBitcoinScript({ scriptSig: '', scriptPubKey: '01005193', format: 'hex' }).error.code
    ).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(
      traceBitcoinScript({ scriptSig: '', scriptPubKey: '01805193', format: 'hex' }).error.code
    ).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(
      traceBitcoinScript({ scriptSig: '', scriptPubKey: '0201005193', format: 'hex' }).error.code
    ).toBe('NON_MINIMAL_SCRIPTNUM');
    expect(
      traceBitcoinScript({ scriptSig: '', scriptPubKey: '0100b1', format: 'hex' }).error.code
    ).toBe('NON_MINIMAL_SCRIPTNUM');

    // Verify 4-byte CScriptNum minimum is -2147483647 (0x00000080 is non-minimal -0, NOT -2147483648)
    expect(decodeScriptNum(Uint8Array.of(0x00, 0x00, 0x00, 0x80)).value).toBe(0);
    expect(encodeScriptNum(-2147483648n)).toHaveLength(5);
    expect(compileBitcoinAsm('-2147483648').code).toBe('SCRIPTNUM_OVERFLOW');

    // P1-2: AltStack is cleared between scriptSig and scriptPubKey phases (Bitcoin Core VerifyScript)
    const altLeak = traceBitcoinScript({
      scriptSig: 'OP_1 OP_TOALTSTACK',
      scriptPubKey: 'OP_FROMALTSTACK',
    });
    expect(altLeak.valid).toBe(false);
    expect(altLeak.error.code).toBe('ALT_STACK_UNDERFLOW');

    // P1-3: BIP-16 P2SH requires exact 23-byte pattern (0xa9 0x14 <20B> 0x87), NOT OP_PUSHDATA1 (0x4c 0x14)
    const redeemHex = compileBitcoinAsm('OP_1').hex;
    const redeemHash = bytesToHex(hash160Bytes(hexToBytes(redeemHex)));
    const nonP2shPushdata1 = traceBitcoinScript({
      scriptSig: `01${redeemHex}`,
      scriptPubKey: `a94c14${redeemHash}87`,
      format: 'hex',
    });
    expect(nonP2shPushdata1.valid).toBe(true);
    expect(nonP2shPushdata1.isP2sh).toBe(false);

    // OP_CHECKMULTISIG negative / oversized key & sig counts
    expect(
      traceBitcoinScript({ scriptSig: '', scriptPubKey: '-1 OP_CHECKMULTISIG' }).error.code
    ).toBe('INVALID_MULTISIG_KEY_COUNT');
    expect(
      traceBitcoinScript({ scriptSig: '', scriptPubKey: '21 OP_CHECKMULTISIG' }).error.code
    ).toBe('INVALID_MULTISIG_KEY_COUNT');
    expect(
      traceBitcoinScript({
        scriptSig: '',
        scriptPubKey: 'OP_2 <02> OP_1 OP_CHECKMULTISIG',
      }).error.code
    ).toBe('INVALID_MULTISIG_SIG_COUNT');
    expect(
      traceBitcoinScript({
        scriptSig: '',
        scriptPubKey: '-1 <02> OP_1 OP_CHECKMULTISIG',
      }).error.code
    ).toBe('INVALID_MULTISIG_SIG_COUNT');

    // BIP-112 CSV with 5-byte sequence having disable flag clear vs set
    const csvDisableFlag = traceBitcoinScript({
      scriptSig: '',
      scriptPubKey: '050000008000b27551', // 0x80000000 (disable bit 31 set) -> treated as NOP
      format: 'hex',
      txContext: { version: 1, sequence: 0 },
    });
    expect(csvDisableFlag.valid).toBe(true);
  });
});
