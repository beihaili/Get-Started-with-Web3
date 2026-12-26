// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  MAX_OPS_PER_SCRIPT,
  MAX_STACK_SIZE,
  bytesToHex,
  compileBitcoinAsm,
  disassembleBitcoinBytes,
  traceBitcoinScript,
} from '../bitcoinScriptVm.js';
import {
  MAX_UINT256,
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
  evaluateEip712,
} from '../evmCalldataEip712.js';

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, arr) {
  return arr[randInt(rng, 0, arr.length - 1)];
}

function randHex(rng, byteLen) {
  const chars = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < byteLen * 2; i += 1) {
    out += chars[randInt(rng, 0, 15)];
  }
  return out;
}

describe('Tier A Flagship Labs 3,000-case deterministic adversarial fuzz suite', () => {
  it('fuzzes Bitcoin Script VM over 1,500 cases (underflow, overflow, unclosed OP_IF, malformed opcodes, raw bytes)', () => {
    const rng = createRng(0x71ea0001);
    const opsPool = [
      'OP_0',
      'OP_1',
      'OP_2',
      'OP_1NEGATE',
      'OP_DUP',
      'OP_DROP',
      'OP_SWAP',
      'OP_TOALTSTACK',
      'OP_FROMALTSTACK',
      'OP_ADD',
      'OP_SUB',
      'OP_EQUAL',
      'OP_VERIFY',
      'OP_HASH160',
      'OP_SHA256',
      'OP_IF',
      'OP_NOTIF',
      'OP_ELSE',
      'OP_ENDIF',
      'OP_PICK',
      'OP_ROLL',
      'OP_CHECKLOCKTIMEVERIFY',
      'OP_CHECKSEQUENCEVERIFY',
      'OP_CHECKMULTISIG',
      'OP_CAT',
      'OP_MUL',
      'OP_UNKNOWN_BOGUS',
    ];

    for (let i = 0; i < 1500; i += 1) {
      const mode = i % 5;
      if (mode === 0) {
        // Random raw bytecode sequence executed in hex mode -> must never throw uncaught error
        const byteLen = randInt(rng, 0, 80);
        const hex = randHex(rng, byteLen);
        const res = traceBitcoinScript({
          scriptSig: '',
          scriptPubKey: hex,
          format: 'hex',
        });
        expect(typeof res.ok).toBe('boolean');
        expect(typeof res.valid).toBe('boolean');
        if (res.ok && res.steps.length > 0) {
          for (const step of res.steps) {
            expect(step.mainStack.length + step.altStack.length).toBeLessThanOrEqual(
              MAX_STACK_SIZE
            );
          }
        }
      } else if (mode === 1) {
        // Unbalanced OP_IF / OP_NOTIF / OP_ELSE / OP_ENDIF chains
        const opens = randInt(rng, 1, 6);
        const closes = randInt(rng, 0, opens - 1);
        const tokens = [];
        for (let k = 0; k < opens; k += 1) {
          tokens.push('OP_1', pick(rng, ['OP_IF', 'OP_NOTIF']));
        }
        if (rng() < 0.5) tokens.push('OP_ELSE');
        for (let k = 0; k < closes; k += 1) tokens.push('OP_ENDIF');
        const res = traceBitcoinScript({ scriptSig: '', scriptPubKey: tokens.join(' ') });
        expect(res.ok).toBe(true);
        expect(res.valid).toBe(false);
        expect(res.error.code).toBe('UNBALANCED_CONDITIONAL');
      } else if (mode === 2) {
        // Stack underflow / altstack underflow / invalid PICK & ROLL indices
        const trap = pick(rng, [
          'OP_DUP',
          'OP_SWAP',
          'OP_TOALTSTACK',
          'OP_FROMALTSTACK',
          'OP_ADD',
          'OP_EQUALVERIFY',
          '99 OP_PICK',
          '-1 OP_ROLL',
          'OP_CHECKMULTISIG',
          'OP_1 OP_1 OP_CHECKMULTISIG',
          '21 OP_CHECKMULTISIG',
        ]);
        const res = traceBitcoinScript({ scriptSig: '', scriptPubKey: trap });
        expect(res.ok).toBe(true);
        expect(res.valid).toBe(false);
        expect(res.error).not.toBeNull();
      } else if (mode === 3) {
        // Random ASM programs with valid + malformed + disabled opcodes
        const count = randInt(rng, 1, 18);
        const seq = [];
        for (let k = 0; k < count; k += 1) {
          if (rng() < 0.2) seq.push(`<${randHex(rng, randInt(rng, 1, 12))}>`);
          else seq.push(pick(rng, opsPool));
        }
        const res = traceBitcoinScript({
          scriptSig: 'OP_1',
          scriptPubKey: seq.join(' '),
        });
        expect(typeof res.ok).toBe('boolean');
        expect(typeof res.valid).toBe('boolean');
        if (res.ok && res.steps.length > 0) {
          const last = res.steps[res.steps.length - 1];
          expect(last.opCount).toBeLessThanOrEqual(MAX_OPS_PER_SCRIPT + 1);
        }
      } else {
        // Truncated pushdata headers & oversized ASM/hex
        const truncLen = randInt(rng, 2, 75);
        const truncHex =
          truncLen.toString(16).padStart(2, '0') + randHex(rng, randInt(rng, 0, truncLen - 1));
        const truncOp = pick(rng, ['4c', '4d01', '4e050000', '4c10deadbeef', truncHex]);
        const dis = disassembleBitcoinBytes(truncOp);
        expect(dis.ok).toBe(false);
        expect(dis.code).toBe('TRUNCATED_PUSHDATA');

        if (i < 25) {
          const overflowCount = 1001 + randInt(rng, 0, 25);
          const hugeAsm = Array(overflowCount).fill('OP_1').join(' ');
          const overflowRes = traceBitcoinScript({ scriptSig: '', scriptPubKey: hugeAsm });
          expect(overflowRes.valid).toBe(false);
          expect(overflowRes.error.code).toBe('STACK_OVERFLOW');
        }
      }
    }

    // Verify valid round-trip compile -> disassemble -> trace determinism
    const compiled = compileBitcoinAsm('OP_1 OP_2 OP_ADD 3 OP_NUMEQUAL');
    expect(compiled.ok).toBe(true);
    const dis = disassembleBitcoinBytes(compiled.bytes);
    expect(dis.ok).toBe(true);
    expect(bytesToHex(dis.bytes)).toBe(compiled.hex);
  }, 15000);

  it('fuzzes EVM Calldata Builder/Decoder, uint256 bounds, dynamic ABI offsets, and EIP-712 over 1,500 cases', () => {
    const rng = createRng(0x71ea0002);
    const addr1 = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
    const addr2 = '0x1111111254fb6c44bac0bed2854e76f90643097d';

    for (let i = 0; i < 1500; i += 1) {
      const mode = i % 5;
      if (mode === 0) {
        // Random valid static + dynamic ABI round-trips
        const sig = 'fuzzFn(address to, uint256 amount, string memo, address[] path, bytes data)';
        const amount =
          rng() < 0.2
            ? MAX_UINT256.toString(10)
            : rng() < 0.2
              ? '0'
              : BigInt(`0x${randHex(rng, randInt(rng, 1, 32))}`).toString(10);
        const memo = `msg-${randInt(rng, 0, 9999)}-${'x'.repeat(randInt(rng, 0, 45))}`;
        const pathLen = randInt(rng, 0, 4);
        const path = Array.from({ length: pathLen }, (_, idx) => (idx % 2 === 0 ? addr1 : addr2));
        const data = `0x${randHex(rng, randInt(rng, 0, 40))}`;

        const built = buildEvmCalldata({
          signature: sig,
          args: [addr1, amount, memo, path, data],
        });
        expect(built.ok).toBe(true);
        const decoded = decodeEvmCalldataAdvanced(built.calldata, sig);
        expect(decoded.ok).toBe(true);
        expect(decoded.recognized).toBe(true);
        expect(decoded.params[1].value).toBe(amount);
        expect(decoded.params[2].value).toBe(memo);
        expect(decoded.params[4].value).toBe(data);
      } else if (mode === 1) {
        // uint256 & uint8 & int256 out-of-bounds must ALWAYS fail cleanly
        const badUint256 = pick(rng, [
          '-1',
          '-999999',
          (MAX_UINT256 + 1n).toString(10),
          (1n << 300n).toString(10),
          'not-a-number',
          '',
          '12.34',
        ]);
        expect(buildEvmCalldata({ signature: 'f(uint256 x)', args: [badUint256] }).ok).toBe(false);

        const badUint8 = pick(rng, ['-1', '256', '9999', (1n << 64n).toString(10)]);
        expect(buildEvmCalldata({ signature: 'g(uint8 x)', args: [badUint8] }).ok).toBe(false);
      } else if (mode === 2) {
        // Adversarial dynamic ABI offset & length corruption (head bleed, unaligned, MAX_UINT256 length, OOB)
        const sig = 'dyn(address a, bytes b, uint256[] c)';
        const built = buildEvmCalldata({
          signature: sig,
          args: [addr1, '0x1234', ['1', '2']],
        });
        const sel = built.calldata.slice(0, 10);
        const words = built.words.map((w) => w.wordHex.slice(2));
        const corruptIdx = pick(rng, [1, 2]); // head-offset slot
        words[corruptIdx] = pick(rng, [
          '0'.repeat(64), // offset 0 -> inside head
          `${'0'.repeat(62)}20`, // offset 32 -> inside head
          `${'0'.repeat(62)}61`, // unaligned offset 97
          'f'.repeat(64), // MAX_UINT256 offset
          '0'.repeat(56) + 'ffffffff', // 4GB offset
        ]);
        const mutated = `${sel}${words.join('')}`;
        const dec = decodeEvmCalldataAdvanced(mutated, sig);
        expect(dec.ok).toBe(true);
        expect(dec.warnings.some((w) => w.code === 'INVALID_DYNAMIC_OFFSET')).toBe(true);
      } else if (mode === 3) {
        // Corrupt dynamic length word to 2^256 - 1 -> never OOMs or throws
        const sig = 'arrTest(uint256[] xs)';
        const built = buildEvmCalldata({ signature: sig, args: [['1', '2']] });
        const sel = built.calldata.slice(0, 10);
        const words = built.words.map((w) => w.wordHex.slice(2));
        words[1] = pick(rng, ['f'.repeat(64), `${'0'.repeat(58)}00ffff`]);
        const dec = decodeEvmCalldataAdvanced(`${sel}${words.join('')}`, sig);
        expect(dec.ok).toBe(true);
        expect(
          dec.warnings.some(
            (w) => w.code === 'INVALID_DYNAMIC_LENGTH' || w.code === 'TRUNCATED_DYNAMIC_DATA'
          )
        ).toBe(true);
      } else {
        // Adversarial EIP-712 payloads incl. prototype-pollution keys, random phishing values, malformed inputs
        const badOrPhish = pick(rng, [
          null,
          {},
          { domain: {}, types: {}, primaryType: '__proto__', message: {} },
          {
            types: {
              EIP712Domain: [{ name: 'name', type: 'string' }],
              Permit: [
                { name: 'spender', type: 'address' },
                { name: 'value', type: 'uint256' },
                { name: 'deadline', type: 'uint256' },
              ],
            },
            primaryType: 'Permit',
            domain: { name: 'Token' },
            message: {
              spender: addr2,
              value: MAX_UINT256.toString(10),
              deadline: MAX_UINT256.toString(10),
              __proto__: { polluted: true },
            },
          },
        ]);
        const res = evaluateEip712(badOrPhish, { expectedChainId: 1 });
        expect(typeof res.ok).toBe('boolean');
        expect({}.polluted).toBeUndefined();
        if (res.ok) {
          expect(res.signingDigest).toMatch(/^0x[0-9a-f]{64}$/);
          expect(['high', 'critical']).toContain(res.riskLevel);
        }
      }
    }
  });
});
