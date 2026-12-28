// @vitest-environment node
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  bytesToHex as keccakBytesToHex,
  hexToBytes as keccakHexToBytes,
  inspectEip55Checksum,
  keccak256Bytes,
  keccak256Hex,
  keccak256Utf8,
  toChecksumAddress,
} from '../keccak256.js';
import {
  BITCOIN_SCRIPT_PRESETS,
  bytesToHex as btcBytesToHex,
  compileBitcoinAsm,
  hash160Bytes,
  hexToBytes as btcHexToBytes,
  ripemd160Bytes,
  sha1Bytes,
  sha256Bytes,
  traceBitcoinScript,
} from '../bitcoinScriptVm.js';
import {
  CALLDATA_BUILDER_PRESETS,
  EIP712_PRESETS,
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
  evaluateEip712,
} from '../evmCalldataEip712.js';

function sha256Json(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

describe('labs performance optimization bit-exact SHA-256 parity', () => {
  it('matches golden baseline SHA-256 digests captured at aaa3c0d7 across Keccak, BTC Script VM, and EIP-712/ABI presets', () => {
    const keccakByteInputs = [
      new Uint8Array(0),
      new Uint8Array([0x61, 0x62, 0x63]),
      new Uint8Array(32).fill(0xab),
      new Uint8Array(135).fill(0x61),
      new Uint8Array(136).fill(0x61),
      new Uint8Array(137).fill(0x61),
      new Uint8Array(272).fill(0x42),
      new Uint8Array(1024).map((_, i) => (i * 31 + 7) & 0xff),
      new Uint8Array(4096).map((_, i) => (i * 17 + 3) & 0xff),
    ];
    const keccakStrInputs = [
      '',
      'abc',
      'transfer(address,uint256)',
      'approve(address,uint256)',
      'permit(address,address,uint256,uint256,uint8,bytes32,bytes32)',
      'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
      'The quick brown fox jumps over the lazy dog',
      '你好Web3🚀',
      'a'.repeat(136),
      'a'.repeat(272),
    ];
    const keccakHexInputs = [
      '0x',
      '0x616263',
      '0x' + 'ab'.repeat(32),
      '0x' + 'cd'.repeat(136),
      '0x' + 'ef'.repeat(512),
    ];
    const addresses = [
      '0xd8da6bf26964af9d7eed9e03e53415d37aa96045',
      '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
      '0xd8da6bf26964aF9D7eEd9e03E53415D37aA96045',
      '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      '0x1111111254fb6c44bac0bed2854e76f90643097d',
      '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC',
    ];

    const keccakOut = [
      ...keccakByteInputs.map((b) => keccakBytesToHex(keccak256Bytes(b), true)),
      ...keccakStrInputs.map((s) => keccak256Utf8(s)),
      ...keccakHexInputs.map((h) => keccak256Hex(h)),
      ...addresses.map((a) => inspectEip55Checksum(a)),
    ];
    expect(sha256Json(keccakOut)).toBe(
      '7e77039e311dc3fc4889bef59e7c90429d04a046e34b3138da44a5a66f146589'
    );

    const btcCases = [
      BITCOIN_SCRIPT_PRESETS.p2pkh,
      BITCOIN_SCRIPT_PRESETS.p2shMultisig,
      {
        ...BITCOIN_SCRIPT_PRESETS.p2shMultisig,
        scriptSig: BITCOIN_SCRIPT_PRESETS.p2shMultisig.scriptSigMissingDummy,
      },
      {
        ...BITCOIN_SCRIPT_PRESETS.p2shMultisig,
        scriptSig: BITCOIN_SCRIPT_PRESETS.p2shMultisig.scriptSigNonZeroDummy,
      },
      BITCOIN_SCRIPT_PRESETS.timelock.cltv,
      BITCOIN_SCRIPT_PRESETS.timelock.csv,
      {
        scriptSig: BITCOIN_SCRIPT_PRESETS.htlc.claimScriptSig,
        scriptPubKey: BITCOIN_SCRIPT_PRESETS.htlc.scriptPubKey,
        txContext: BITCOIN_SCRIPT_PRESETS.htlc.txContext,
      },
      {
        scriptSig: BITCOIN_SCRIPT_PRESETS.htlc.refundScriptSig,
        scriptPubKey: BITCOIN_SCRIPT_PRESETS.htlc.scriptPubKey,
        txContext: BITCOIN_SCRIPT_PRESETS.htlc.txContext,
      },
      BITCOIN_SCRIPT_PRESETS.customAltStack,
    ];
    const btcOut = btcCases.map((c) => traceBitcoinScript(c));
    expect(sha256Json(btcOut)).toBe(
      'ec612d31b0b4cb4e23179eb970952c5b8ccdf1ec376d87d02af49bd78cd64044'
    );

    const evmCalldataCases = [
      ...Object.values(CALLDATA_BUILDER_PRESETS),
      {
        signature: 'complexCall(int256 delta, string note, uint256[2] pair, bytes payload)',
        args: ['-42', 'hello web3 🌍', ['10', '20'], '0x' + 'deadbeef'.repeat(16)],
      },
      {
        signature: 'f(bytes[] items, string[2] labels, uint256[2][2] matrix)',
        args: [
          ['0x' + 'ab'.repeat(64), '0x' + 'cd'.repeat(96)],
          ['alpha-long-label-for-benchmarking', 'beta-long-label-for-benchmarking'],
          [
            ['100', '200'],
            ['300', '400'],
          ],
        ],
      },
    ];
    const evmOut = [
      ...evmCalldataCases.map((c) => {
        const built = buildEvmCalldata(c);
        const decoded = decodeEvmCalldataAdvanced(built.calldata, c.signature);
        return { built, decoded };
      }),
      ...Object.values(EIP712_PRESETS).map((p) =>
        evaluateEip712(p.typedData, {
          expectedChainId: p.expectedChainId,
          currentTimestamp: 1766700000,
        })
      ),
    ];
    expect(sha256Json(evmOut)).toBe(
      '9e39ab4e38cef71341f0bda17500d8a87f6a976333433e5b1b18e71ef4fe9566'
    );
  });

  it('preserves fast-path edge cases for scratch buffers, subarrays, hex parsers, EIP-55, and Node crypto hash parity', () => {
    // Returned keccak256Bytes digests must not alias shared scratch buffers
    const hEmpty = keccak256Bytes(new Uint8Array(0));
    const hAbc = keccak256Bytes(new Uint8Array([0x61, 0x62, 0x63]));
    expect(keccakBytesToHex(hEmpty, true)).toBe(
      '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
    );
    expect(keccakBytesToHex(hAbc, true)).toBe(
      '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45'
    );

    // Subarray with non-zero byteOffset hashes exact slice
    const backing = new Uint8Array([0xff, 0xfe, 0x61, 0x62, 0x63, 0xfd]);
    expect(keccakBytesToHex(keccak256Bytes(backing.subarray(2, 5)), true)).toBe(
      keccakBytesToHex(hAbc, true)
    );

    // Hex LUT parser edge cases in both modules (including whitespace and non-ASCII fallback)
    for (const fn of [keccakHexToBytes, btcHexToBytes]) {
      expect(Array.from(fn(''))).toEqual([]);
      expect(Array.from(fn('0x'))).toEqual([]);
      expect(Array.from(fn('  0XDeAd BeEf \n'))).toEqual([0xde, 0xad, 0xbe, 0xef]);
      expect(Array.from(fn('\u00a00x6162\u00a0'))).toEqual([0x61, 0x62]);
      expect(fn('abc')).toBeNull();
      expect(fn('0xzz')).toBeNull();
      expect(fn('0x12\u00e9')).toBeNull();
      expect(fn(null)).toBeNull();
    }

    // keccak256Hex whitespace / prefix edge cases
    expect(keccak256Hex('\u00a00X616263')).toBe(keccak256Utf8('abc'));
    expect(keccak256Hex('0x   ')).toBe(keccak256Utf8(''));
    expect(keccak256Hex('0x61 62 63')).toBe(keccak256Utf8('abc'));

    // EIP-55 boundary cases (strict lowercase 0x, non-ASCII whitespace trim)
    const canonical = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
    expect(toChecksumAddress('\u00a0' + canonical.toLowerCase() + '\u00a0')).toBe(canonical);
    expect(toChecksumAddress('0X' + canonical.slice(2))).toBeNull();
    expect(inspectEip55Checksum('0X' + canonical.slice(2)).validSyntax).toBe(false);

    // Bitcoin pure-JS hashes match node:crypto across scratch (<=128B) and heap (>128B) padding boundaries
    for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 120, 128, 129, 256, 1024]) {
      const buf = Buffer.from(Array.from({ length: len }, (_, i) => (i * 29 + 13) & 0xff));
      const shaExpected = crypto.createHash('sha256').update(buf).digest('hex');
      const sha1Expected = crypto.createHash('sha1').update(buf).digest('hex');
      const rmdExpected = crypto.createHash('ripemd160').update(buf).digest('hex');
      const h160Expected = crypto
        .createHash('ripemd160')
        .update(crypto.createHash('sha256').update(buf).digest())
        .digest('hex');
      expect(btcBytesToHex(sha256Bytes(buf))).toBe(shaExpected);
      expect(btcBytesToHex(sha1Bytes(buf))).toBe(sha1Expected);
      expect(btcBytesToHex(ripemd160Bytes(buf))).toBe(rmdExpected);
      expect(btcBytesToHex(hash160Bytes(buf))).toBe(h160Expected);
    }

    // ASM tokenizer / compileBitcoinAsm edge cases
    expect(compileBitcoinAsm('0xZZ').code).toBe('UNKNOWN_OPCODE');
    expect(compileBitcoinAsm('<> 0x').hex).toBe('0000');
    expect(compileBitcoinAsm('< >').code).toBe('UNKNOWN_OPCODE');
    expect(compileBitcoinAsm('# comment\n"hi there" // trailing').ok).toBe(true);
  });
});
