// @vitest-environment node
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  bytesToHex as keccakBytesToHex,
  inspectEip55Checksum,
  keccak256Bytes,
  keccak256Hex,
  keccak256Utf8,
  toChecksumAddress,
} from '../keccak256.js';
import {
  bytesToHex as btcBytesToHex,
  hash160Bytes,
  hash256Bytes,
  ripemd160Bytes,
  sha1Bytes,
  sha256Bytes,
} from '../bitcoinScriptVm.js';
import {
  CALLDATA_BUILDER_PRESETS,
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
} from '../evmCalldataEip712.js';

// Independent textbook 64-bit BigInt Keccak-256 reference with LFSR-derived round constants
// (Ethereum Keccak 0x01 domain separator, zero shared code/tables with src/utils/keccak256.js).
const MASK64 = (1n << 64n) - 1n;
function rotl64Ref(x, n) {
  return n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;
}
function deriveKeccakRoundConstants() {
  let r = 1;
  const rc = [];
  for (let round = 0; round < 24; round += 1) {
    let c = 0n;
    for (let j = 0; j < 7; j += 1) {
      if (r & 1) c |= 1n << BigInt((1 << j) - 1);
      r = ((r << 1) ^ (r & 0x80 ? 0x71 : 0)) & 0xff;
    }
    rc.push(c);
  }
  return rc;
}
const REF_KECCAK_RC = deriveKeccakRoundConstants();

function referenceKeccak256Hex(bytes) {
  const A = Array.from({ length: 5 }, () => Array(5).fill(0n));
  const rate = 136;
  const padLen = rate - (bytes.length % rate);
  const padded = new Uint8Array(bytes.length + padLen);
  padded.set(bytes);
  padded[bytes.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;

  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < 17; i += 1) {
      let lane = 0n;
      for (let b = 0; b < 8; b += 1) {
        lane |= BigInt(padded[off + i * 8 + b]) << BigInt(b * 8);
      }
      A[i % 5][Math.floor(i / 5)] ^= lane;
    }
    for (let round = 0; round < 24; round += 1) {
      const C = Array.from(
        { length: 5 },
        (_, x) => A[x][0] ^ A[x][1] ^ A[x][2] ^ A[x][3] ^ A[x][4]
      );
      const D = Array.from({ length: 5 }, (_, x) => C[(x + 4) % 5] ^ rotl64Ref(C[(x + 1) % 5], 1));
      for (let x = 0; x < 5; x += 1) {
        for (let y = 0; y < 5; y += 1) A[x][y] ^= D[x];
      }
      const B = Array.from({ length: 5 }, () => Array(5).fill(0n));
      B[0][0] = A[0][0];
      let x = 1;
      let y = 0;
      for (let t = 0; t < 24; t += 1) {
        const shift = (((t + 1) * (t + 2)) / 2) % 64;
        const nx = y;
        const ny = (2 * x + 3 * y) % 5;
        B[nx][ny] = rotl64Ref(A[x][y], shift);
        x = nx;
        y = ny;
      }
      for (let xx = 0; xx < 5; xx += 1) {
        for (let yy = 0; yy < 5; yy += 1) {
          A[xx][yy] = B[xx][yy] ^ (~B[(xx + 1) % 5][yy] & MASK64 & B[(xx + 2) % 5][yy]);
        }
      }
      A[0][0] ^= REF_KECCAK_RC[round];
    }
  }
  let hex = '0x';
  for (let i = 0; i < 4; i += 1) {
    const lane = A[i % 5][Math.floor(i / 5)];
    for (let b = 0; b < 8; b += 1) {
      hex += Number((lane >> BigInt(b * 8)) & 0xffn)
        .toString(16)
        .padStart(2, '0');
    }
  }
  return hex;
}

function makePatternBytes(len, mult = 31, add = 17) {
  return new Uint8Array(len).map((_, i) => (i * mult + add) & 0xff);
}

function makeReentrantProxy(raw, triggerIndex, onTrigger) {
  let fired = false;
  return new Proxy(raw, {
    get(target, prop) {
      if (!fired && prop === String(triggerIndex)) {
        fired = true;
        onTrigger();
      }
      const v = Reflect.get(target, prop, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}

function makeThrowingProxy(raw, throwProp, message = 'INJECTED_HASH_FAULT') {
  return new Proxy(raw, {
    get(target, prop) {
      if (prop === String(throwProp)) {
        throw new Error(message);
      }
      const v = Reflect.get(target, prop, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}

const EXACT_BOUNDARY_LENGTHS = [0, 1, 55, 56, 63, 64, 65, 135, 136, 137, 271, 272, 273];

describe('Cryptographic Block-Boundary KATs (Keccak-256, SHA-256, SHA-1, RIPEMD-160, EIP-55)', () => {
  it('matches canonical Ethereum Keccak-256 KATs across all exact rate/block boundary lengths and multi-block payloads', () => {
    // Hardcoded canonical boundary KATs for makePatternBytes(len, 31, 17)
    const canonicalBoundaryKats = [
      [0, '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'],
      [1, '0x0552ab8dc52e1cf9328ddb97e0966b9c88de9cca97f48b0110d7800982596158'],
      [55, '0x3853be05c4d24d6663b3dabe703079c3da7f8bf8bfe97b9883aaa77d18b3dbb4'],
      [56, '0x58f5a0b6a7e0e09fbba294427a2d77ad59e3b63ec836f5ac32d7b0f4b63033b6'],
      [63, '0xe9d6d3100d943caff7e82800ea89e57175ad5e88d3fb2544c7fc1420a1dab570'],
      [64, '0xcc8e92135097b70f5bcb7b9b3112f8de205773bb9b706644920634b52b764d8c'],
      [65, '0x84d28ed762746d89919b4ad7ea0e80c7f5f7491fd1e249a21005bbee011fadef'],
      [135, '0x3a848e1503ac309144cabe51bf9730ad3a6f9046dda8f1a34e38b17b7c26dbc2'],
      [136, '0xc6d6d0c8a35c97a20143fe33bfecb376109bd4ef4b3bf72dc67584e67a17be79'],
      [137, '0x0a65ec386008feb3af842f7c806a633c877ab272da8203c5c74ea863506ac0e9'],
      [271, '0xce70e47c97dfbd49a9c706a41a2de2bd40e5cb0d7b19e0f2cf2e11753f3f9c55'],
      [272, '0x46e7950dc4739dc15611cbc95a841728fe6bccd47c56729de1b30e19975d2ab0'],
      [273, '0x2a66aff0a6f591e990087b7e6567e0195f9ff6373fd2b95e04fce572c8cab535'],
    ];

    expect(canonicalBoundaryKats.map(([len]) => len)).toEqual(EXACT_BOUNDARY_LENGTHS);

    for (const [len, expectedHex] of canonicalBoundaryKats) {
      const buf = makePatternBytes(len);
      expect(referenceKeccak256Hex(buf)).toBe(expectedHex);
      expect(keccakBytesToHex(keccak256Bytes(buf), true)).toBe(expectedHex);
      expect(keccak256Hex(buf)).toBe(expectedHex);
      expect(keccak256Hex(keccakBytesToHex(buf, true))).toBe(expectedHex);
    }

    // Multi-block payloads (3, 4, 8, and 30+ Keccak rate blocks) + all-zero / all-0xff blocks
    for (const extraBuf of [
      new Uint8Array(136).fill(0x00),
      new Uint8Array(136).fill(0xff),
      new Uint8Array(272).fill(0xff),
      makePatternBytes(408, 13, 5),
      makePatternBytes(544, 19, 3),
      makePatternBytes(1024, 37, 11),
      makePatternBytes(4096, 17, 29),
    ]) {
      const ref = referenceKeccak256Hex(extraBuf);
      expect(keccakBytesToHex(keccak256Bytes(extraBuf), true)).toBe(ref);
      expect(keccak256Hex(extraBuf)).toBe(ref);
    }

    // Confirm Ethereum Keccak-256 (0x01 pad) strictly differs from NIST SHA3-256 (0x06 pad)
    const nistSha3Empty = `0x${crypto.createHash('sha3-256').update('').digest('hex')}`;
    expect(keccak256Utf8('')).not.toBe(nistSha3Empty);
    expect(nistSha3Empty).toBe(
      '0xa7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a'
    );
  });

  it('matches Keccak-256 KATs across ASCII boundaries and multi-byte UTF-8 (Chinese, emoji, rate-crossing strings)', () => {
    const utf8Kats = [
      ['', '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'],
      ['a', '0x3ac225168df54212a25c1c01fd35bebfea408fdac2e31ddd6f80a4bbf9a5f1cb'],
      ['abc', '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45'],
      ['a'.repeat(55), '0xbb17c0a497f956eb60406de77632af5a598833dac1d41a5f171943dc6aaa519a'],
      ['a'.repeat(56), '0x86e098d28db0370fc43ce9ced16fa20fd031f0f85f2c200dfc615a46661c4647'],
      ['a'.repeat(63), '0x665d33bbec07cf132a7ac9b1724f4027d12fcba1e506332fa68b247329ed6de4'],
      ['a'.repeat(64), '0x1036d73cc8350b0635393d79759b10488165e792073f84d4462e22edec243b92'],
      ['a'.repeat(65), '0xc970b103fd7a66de650b6fc134af4bbf8cb7445d7ff7b32150975686ba7a47a6'],
      ['a'.repeat(135), '0x34367dc248bbd832f4e3e69dfaac2f92638bd0bbd18f2912ba4ef454919cf446'],
      ['a'.repeat(136), '0xa6c4d403279fe3e0af03729caada8374b5ca54d8065329a3ebcaeb4b60aa386e'],
      ['a'.repeat(137), '0xd869f639c7046b4929fc92a4d988a8b22c55fbadb802c0c66ebcd484f1915f39'],
      ['a'.repeat(271), '0x132f47effd6c8b1b299efa53fe68aece77ec8ae4eb2e294f668eec94f76001e1'],
      ['a'.repeat(272), '0xcf7fcd4f705ee749930d19ca84561a9bf62516bd90a471545fa2f49fdc7e63c8'],
      ['a'.repeat(273), '0x5a7b8187d2778e614097fac3097573de1fee4d972304d3360796a857029bb176'],
      ['中文', '0x70a2b6579047f0a977fcb5e9120a4e07067bea9abb6916fbc2d13ffb9a4e4eee'],
      ['以太坊智能合约', '0x1c04dc0feed9d439c2799ebc41773f9ebd91c84b833cd6e1f698359ab5657e68'],
      ['🚀', '0x851577984373f401afae5507b06dac74c2dd05ef8f0dcb46d4ee8738507078d4'],
      ['🔐🦊🚀', '0x4a980accfc17a7cd1656e715af5d6f1967365d2b172f7a9c44662eebdd84ad8f'],
      ['abc中文🚀', '0xcd0bf38c1b1260204d54652c9ebe3b04ac08c9e546024ef49e64e7f5b8cdff66'],
      // ASCII fast-path bailout edge cases: str.length < 136, UTF-8 byte length === 136!
      [
        'a'.repeat(133) + '中',
        '0x45489e1a2bfa5d42824d2638002a8901ff0dae4bd5ebda81112bc4a2a6ac899d',
      ],
      [
        'a'.repeat(132) + '🚀',
        '0x9c1f0564849e5e0c7c7465f280fded7ffb73bae0b2ea37b131d29e6534e35f99',
      ],
    ];

    const enc = new TextEncoder();
    for (const [str, expected] of utf8Kats) {
      const utf8Bytes = enc.encode(str);
      expect(referenceKeccak256Hex(utf8Bytes)).toBe(expected);
      expect(keccak256Utf8(str)).toBe(expected);
      expect(keccak256Hex(str)).toBe(expected);
      expect(keccakBytesToHex(keccak256Bytes(utf8Bytes), true)).toBe(expected);
    }
  });

  it('cross-checks SHA-256, SHA-1, RIPEMD-160, HASH160, and HASH256 against node:crypto across all exact block boundaries and UTF-8', () => {
    const allLengths = [...EXACT_BOUNDARY_LENGTHS, 119, 120, 127, 128, 129, 512, 1024, 4096];
    for (const len of allLengths) {
      for (const buf of [
        makePatternBytes(len),
        new Uint8Array(len).fill(0x00),
        new Uint8Array(len).fill(0xff),
      ]) {
        const expectedSha256 = crypto.createHash('sha256').update(buf).digest('hex');
        const expectedSha1 = crypto.createHash('sha1').update(buf).digest('hex');
        const expectedRmd160 = crypto.createHash('ripemd160').update(buf).digest('hex');
        const expectedHash160 = crypto
          .createHash('ripemd160')
          .update(crypto.createHash('sha256').update(buf).digest())
          .digest('hex');
        const expectedHash256 = crypto
          .createHash('sha256')
          .update(crypto.createHash('sha256').update(buf).digest())
          .digest('hex');

        expect(btcBytesToHex(sha256Bytes(buf))).toBe(expectedSha256);
        expect(btcBytesToHex(sha1Bytes(buf))).toBe(expectedSha1);
        expect(btcBytesToHex(ripemd160Bytes(buf))).toBe(expectedRmd160);
        expect(btcBytesToHex(hash160Bytes(buf))).toBe(expectedHash160);
        expect(btcBytesToHex(hash256Bytes(buf))).toBe(expectedHash256);
      }
    }

    // ASCII + multi-byte UTF-8 (Chinese & emoji)
    for (const text of [
      '',
      'abc',
      '中文',
      '比特币脚本虚拟机🚀',
      'a'.repeat(55) + '中',
      'a'.repeat(60) + '🔐🦊🚀',
      'The quick brown fox jumps over the lazy dog 🦊 中文'.repeat(8),
    ]) {
      const buf = Buffer.from(text, 'utf8');
      expect(btcBytesToHex(sha256Bytes(buf))).toBe(
        crypto.createHash('sha256').update(buf).digest('hex')
      );
      expect(btcBytesToHex(sha1Bytes(buf))).toBe(
        crypto.createHash('sha1').update(buf).digest('hex')
      );
      expect(btcBytesToHex(ripemd160Bytes(buf))).toBe(
        crypto.createHash('ripemd160').update(buf).digest('hex')
      );
      expect(btcBytesToHex(hash160Bytes(buf))).toBe(
        crypto
          .createHash('ripemd160')
          .update(crypto.createHash('sha256').update(buf).digest())
          .digest('hex')
      );
      expect(btcBytesToHex(hash256Bytes(buf))).toBe(
        crypto
          .createHash('sha256')
          .update(crypto.createHash('sha256').update(buf).digest())
          .digest('hex')
      );
    }
  });

  it('validates official EIP-55 mixed-case, all-caps, all-lower, and single-character-flip checksum vectors', () => {
    const eip55Vectors = [
      // Official EIP-55 specification vectors
      { canonical: '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', mixed: true },
      { canonical: '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', mixed: true },
      { canonical: '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB', mixed: true },
      { canonical: '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb', mixed: true },
      { canonical: '0x52908400098527886E0F7030069857D2E4169EE7', mixed: false }, // all-caps canonical
      { canonical: '0x8617E340B3D01FA5F11F306F4090FD50E238070D', mixed: false }, // all-caps canonical
      { canonical: '0xde709f2102306220921060314715629080e2fb77', mixed: false }, // all-lower canonical
      { canonical: '0x27b1fdb04752bbc536007a920d24acb045561c26', mixed: false }, // all-lower canonical
      // Canonical Ethereum ecosystem addresses
      { canonical: '0x0000000000000000000000000000000000000000', mixed: false },
      { canonical: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', mixed: true },
      { canonical: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', mixed: true },
      { canonical: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC', mixed: true },
    ];

    for (const { canonical, mixed } of eip55Vectors) {
      const lower = canonical.toLowerCase();
      const upper = `0x${canonical.slice(2).toUpperCase()}`;

      expect(toChecksumAddress(lower)).toBe(canonical);
      expect(toChecksumAddress(upper)).toBe(canonical);
      expect(toChecksumAddress(canonical)).toBe(canonical);
      expect(toChecksumAddress(`  ${lower}\t\n`)).toBe(canonical);

      expect(inspectEip55Checksum(canonical)).toEqual({
        validSyntax: true,
        isMixedCase: mixed,
        checksumValid: true,
        expectedChecksum: canonical,
      });
      expect(inspectEip55Checksum(lower)).toEqual({
        validSyntax: true,
        isMixedCase: false,
        checksumValid: true,
        expectedChecksum: canonical,
      });
      expect(inspectEip55Checksum(upper)).toEqual({
        validSyntax: true,
        isMixedCase: false,
        checksumValid: true,
        expectedChecksum: canonical,
      });

      // Flipping the case of any single hex letter in a mixed-case address must fail checksum
      if (mixed) {
        const chars = canonical.split('');
        for (let i = 2; i < chars.length; i += 1) {
          const ch = chars[i];
          if (/[a-fA-F]/.test(ch)) {
            const mutated = [...chars];
            mutated[i] = ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
            const candidate = mutated.join('');
            const res = inspectEip55Checksum(candidate);
            expect(res.validSyntax).toBe(true);
            expect(res.expectedChecksum).toBe(canonical);
            if (res.isMixedCase) {
              expect(res.checksumValid).toBe(false);
            }
          }
        }
      }
    }

    // Invalid address syntax must be rejected cleanly
    for (const bad of [
      null,
      undefined,
      123,
      '',
      '0x',
      '0x1234',
      '0X5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
      '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAe',
      '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAedd',
      '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeG',
      '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeA\u00e9',
    ]) {
      expect(toChecksumAddress(bad)).toBeNull();
      expect(inspectEip55Checksum(bad)).toEqual({
        validSyntax: false,
        isMixedCase: false,
        checksumValid: false,
        expectedChecksum: null,
      });
    }
  });
});

describe('Cryptographic Reentrancy & Exception-Safety (Zero Cross-Call State Contamination)', () => {
  it('isolates deeply nested synchronous reentrancy across all Keccak-256 and EIP-55 entry points', () => {
    const outerBuf = makePatternBytes(300, 13, 7);
    const midBuf = makePatternBytes(200, 29, 3);
    const leafBuf = makePatternBytes(136, 41, 11);
    const addrLower = '0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed';
    const addrExpected = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';

    const expectedOuter = keccakBytesToHex(keccak256Bytes(outerBuf), true);
    const expectedMid = keccakBytesToHex(keccak256Bytes(midBuf), true);
    const expectedLeaf = keccakBytesToHex(keccak256Bytes(leafBuf), true);
    const expectedUtf8 = keccak256Utf8('abc中文🚀');

    let midResult = null;
    let leafResult = null;
    let utf8Result = null;
    let checksumResult = null;
    let inspectResult = null;

    // Depth-3 reentrancy: keccak256Bytes -> keccak256Hex -> keccak256Bytes + keccak256Utf8 + EIP-55
    const midProxy = makeReentrantProxy(midBuf, 140, () => {
      leafResult = keccakBytesToHex(keccak256Bytes(leafBuf), true);
      utf8Result = keccak256Utf8('abc中文🚀');
      checksumResult = toChecksumAddress(addrLower);
      inspectResult = inspectEip55Checksum(addrExpected);
    });
    const outerProxy = makeReentrantProxy(outerBuf, 140, () => {
      midResult = keccak256Hex(midProxy);
    });

    const gotOuterBytes = keccakBytesToHex(keccak256Bytes(outerProxy), true);
    expect(gotOuterBytes).toBe(expectedOuter);
    expect(midResult).toBe(expectedMid);
    expect(leafResult).toBe(expectedLeaf);
    expect(utf8Result).toBe(expectedUtf8);
    expect(checksumResult).toBe(addrExpected);
    expect(inspectResult?.checksumValid).toBe(true);

    // Also test reentrancy initiated via keccak256Hex(proxy) and custom toString()
    let nestedFromHex = null;
    const hexProxy = makeReentrantProxy(outerBuf, 275, () => {
      nestedFromHex = keccak256Hex('0x616263');
    });
    expect(keccak256Hex(hexProxy)).toBe(expectedOuter);
    expect(nestedFromHex).toBe(keccak256Utf8('abc'));

    let nestedFromToString = null;
    const objWithReentrantToString = {
      toString() {
        nestedFromToString = keccak256Utf8('transfer(address,uint256)');
        return 'abc中文🚀';
      },
    };
    expect(keccak256Utf8(objWithReentrantToString)).toBe(expectedUtf8);
    expect(nestedFromToString).toBe(keccak256Utf8('transfer(address,uint256)'));
  });

  it('recovers cleanly with zero state contamination when Keccak-256 input throws mid-absorption', () => {
    const raw = makePatternBytes(300, 19, 5);
    for (const faultProp of ['length', 0, 17, 135, 140, 272]) {
      const throwingProxy = makeThrowingProxy(raw, faultProp, `KECCAK_FAULT_${faultProp}`);
      expect(() => keccak256Bytes(throwingProxy)).toThrow(`KECCAK_FAULT_${faultProp}`);
      expect(() => keccak256Hex(throwingProxy)).toThrow(`KECCAK_FAULT_${faultProp}`);

      // Verify zero cross-call contamination and unlocked fast path immediately after throw
      expect(keccak256Utf8('')).toBe(
        '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
      );
      expect(keccak256Utf8('a'.repeat(135))).toBe(
        '0x34367dc248bbd832f4e3e69dfaac2f92638bd0bbd18f2912ba4ef454919cf446'
      );
      expect(keccak256Utf8('a'.repeat(136))).toBe(
        '0xa6c4d403279fe3e0af03729caada8374b5ca54d8065329a3ebcaeb4b60aa386e'
      );
      expect(toChecksumAddress('0xd8da6bf26964af9d7eed9e03e53415d37aa96045')).toBe(
        '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'
      );
    }

    // Reentrant inner throw must not corrupt outer hash when caught by caller's proxy trap
    const outerBuf = makePatternBytes(300, 7, 13);
    const expectedOuter = keccakBytesToHex(keccak256Bytes(outerBuf), true);
    let innerThrew = false;
    const outerWithCaughtInnerThrow = makeReentrantProxy(outerBuf, 140, () => {
      try {
        keccak256Bytes(makeThrowingProxy(makePatternBytes(200), 140, 'INNER_BOOM'));
      } catch (err) {
        if (err.message === 'INNER_BOOM') innerThrew = true;
      }
    });
    expect(keccakBytesToHex(keccak256Bytes(outerWithCaughtInnerThrow), true)).toBe(expectedOuter);
    expect(innerThrew).toBe(true);
  });

  it('isolates same-algorithm and cross-algorithm reentrancy for SHA-256, SHA-1, RIPEMD-160, HASH160, and HASH256', () => {
    // Test both scratch-pad path (<= 119B) and heap-pad path (> 128B)
    for (const outerLen of [40, 119, 200]) {
      const outerBuf = makePatternBytes(outerLen, 17, 3);
      const midBuf = makePatternBytes(56, 23, 9);
      const leafBuf = makePatternBytes(120, 31, 5);

      const expSha256Outer = crypto.createHash('sha256').update(outerBuf).digest('hex');
      const expSha1Outer = crypto.createHash('sha1').update(outerBuf).digest('hex');
      const expRmdOuter = crypto.createHash('ripemd160').update(outerBuf).digest('hex');
      const expSha256Mid = crypto.createHash('sha256').update(midBuf).digest('hex');
      const expSha1Leaf = crypto.createHash('sha1').update(leafBuf).digest('hex');
      const expRmdLeaf = crypto.createHash('ripemd160').update(leafBuf).digest('hex');
      const expHash160Leaf = crypto
        .createHash('ripemd160')
        .update(crypto.createHash('sha256').update(leafBuf).digest())
        .digest('hex');
      const expHash256Leaf = crypto
        .createHash('sha256')
        .update(crypto.createHash('sha256').update(leafBuf).digest())
        .digest('hex');

      const triggerIdx = Math.min(20, outerLen - 1);
      let midSha256Got = null;
      let leafSha1Got = null;
      let leafRmdGot = null;
      let leafHash160Got = null;
      let leafHash256Got = null;

      // Depth-3 reentrancy inside sha256Bytes (same-algo + cross-algo)
      const midProxy = makeReentrantProxy(midBuf, 15, () => {
        leafSha1Got = btcBytesToHex(sha1Bytes(leafBuf));
        leafRmdGot = btcBytesToHex(ripemd160Bytes(leafBuf));
        leafHash160Got = btcBytesToHex(hash160Bytes(leafBuf));
        leafHash256Got = btcBytesToHex(hash256Bytes(leafBuf));
      });
      const sha256OuterProxy = makeReentrantProxy(outerBuf, triggerIdx, () => {
        midSha256Got = btcBytesToHex(sha256Bytes(midProxy));
      });
      expect(btcBytesToHex(sha256Bytes(sha256OuterProxy))).toBe(expSha256Outer);
      expect(midSha256Got).toBe(expSha256Mid);
      expect(leafSha1Got).toBe(expSha1Leaf);
      expect(leafRmdGot).toBe(expRmdLeaf);
      expect(leafHash160Got).toBe(expHash160Leaf);
      expect(leafHash256Got).toBe(expHash256Leaf);

      // Reentrancy inside sha1Bytes
      let nestedSha1 = null;
      const sha1OuterProxy = makeReentrantProxy(outerBuf, triggerIdx, () => {
        nestedSha1 = btcBytesToHex(sha1Bytes(leafBuf));
        expect(btcBytesToHex(sha256Bytes(midBuf))).toBe(expSha256Mid);
        expect(btcBytesToHex(ripemd160Bytes(leafBuf))).toBe(expRmdLeaf);
      });
      expect(btcBytesToHex(sha1Bytes(sha1OuterProxy))).toBe(expSha1Outer);
      expect(nestedSha1).toBe(expSha1Leaf);

      // Reentrancy inside ripemd160Bytes
      let nestedRmd = null;
      const rmdOuterProxy = makeReentrantProxy(outerBuf, triggerIdx, () => {
        nestedRmd = btcBytesToHex(ripemd160Bytes(leafBuf));
        expect(btcBytesToHex(sha256Bytes(midBuf))).toBe(expSha256Mid);
        expect(btcBytesToHex(sha1Bytes(leafBuf))).toBe(expSha1Leaf);
      });
      expect(btcBytesToHex(ripemd160Bytes(rmdOuterProxy))).toBe(expRmdOuter);
      expect(nestedRmd).toBe(expRmdLeaf);
    }
  });

  it('recovers cleanly with zero state contamination when SHA-256, SHA-1, or RIPEMD-160 throws mid-hash', () => {
    const algos = [
      { name: 'sha256', fn: sha256Bytes },
      { name: 'sha1', fn: sha1Bytes },
      { name: 'ripemd160', fn: ripemd160Bytes },
    ];

    for (const { name, fn } of algos) {
      for (const len of [32, 119, 200]) {
        const raw = makePatternBytes(len, 11, 29);
        for (const faultProp of ['length', 0, 17, len - 1]) {
          const throwingProxy = makeThrowingProxy(raw, faultProp, `${name}_FAULT_${faultProp}`);
          expect(() => fn(throwingProxy)).toThrow(`${name}_FAULT_${faultProp}`);

          // Immediately verify clean scratch & exact parity across padding boundaries
          for (const checkLen of [0, 1, 55, 56, 63, 64, 119, 128, 136]) {
            const checkBuf = makePatternBytes(checkLen, 7, 3);
            const expected = crypto.createHash(name).update(checkBuf).digest('hex');
            expect(btcBytesToHex(fn(checkBuf))).toBe(expected);
          }
        }
      }
    }
  });
});

describe('EVM buildEvmCalldata Hex Output Regression Lock', () => {
  it('always emits canonical single-0x lowercase hexadecimal calldata (^0x[0-9a-f]+$) across ERC-20 transfer, presets, and dynamic nested ABI types', () => {
    // Explicit lock for ERC-20 transfer(address to, uint256 amount) exact 138-char output
    const transfer = buildEvmCalldata({
      signature: 'transfer(address to, uint256 amount)',
      args: ['0x0000000000000000000000000000000000000001', '1'],
    });
    expect(transfer.ok).toBe(true);
    expect(transfer.calldata).toMatch(/^0x[0-9a-f]+$/);
    expect(transfer.calldata).toBe(
      '0xa9059cbb' +
        '0000000000000000000000000000000000000000000000000000000000000001' +
        '0000000000000000000000000000000000000000000000000000000000000001'
    );
    expect(transfer.calldata).toHaveLength(138);
    expect(transfer.byteLength).toBe(68);
    expect(transfer.calldata.match(/0x/gi)).toHaveLength(1);

    // Lock all built-in presets + complex static/dynamic/nested ABI combinations
    const cases = [
      ...Object.values(CALLDATA_BUILDER_PRESETS),
      {
        signature:
          'mixed(address to, bool flag, int256 delta, bytes4 tag, bytes32 digest, string note, bytes payload)',
        args: [
          '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
          true,
          '-42',
          '0xdeadbeef',
          '0x' + 'ab'.repeat(32),
          '中文Web3🚀',
          '0x' + 'cafe0123'.repeat(9),
        ],
      },
      {
        signature: 'nested(bytes[] blobs, string[2] labels, uint256[2][2] matrix)',
        args: [
          ['0x', '0x1234', '0x' + 'ff'.repeat(65)],
          ['alpha', 'beta-中文-🚀'],
          [
            ['1', '2'],
            ['3', '4'],
          ],
        ],
      },
    ];

    for (const testCase of cases) {
      const built = buildEvmCalldata(testCase);
      expect(built.ok).toBe(true);
      expect(built.calldata).toMatch(/^0x[0-9a-f]+$/);
      expect(built.calldata.match(/0x/gi)).toHaveLength(1);
      expect(built.calldata).toHaveLength(2 + 8 + built.words.length * 64);
      expect(built.byteLength).toBe(4 + built.words.length * 32);

      // Calldata must equal selector + concatenation of all unprefixed 64-char words
      const reconstructed = built.selector + built.words.map((w) => w.wordHex.slice(2)).join('');
      expect(built.calldata).toBe(reconstructed);

      // Lossless decode round-trip confirms valid ABI structure
      const decoded = decodeEvmCalldataAdvanced(built.calldata, testCase.signature);
      expect(decoded.ok).toBe(true);
      expect(decoded.selector).toBe(built.selector);
    }
  });
});
