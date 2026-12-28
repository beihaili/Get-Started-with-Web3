// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  inspectEip55Checksum,
  keccak256Bytes,
  keccak256Hex,
  keccak256Utf8,
  toChecksumAddress,
} from '../keccak256.js';

describe('keccak256 & EIP-55 pure-JS implementation', () => {
  it('matches canonical Ethereum Keccak-256 test vectors (0x01 padding, not NIST SHA3 0x06)', () => {
    expect(keccak256Utf8('')).toBe(
      '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
    );
    expect(keccak256Utf8('abc')).toBe(
      '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45'
    );
    expect(keccak256Utf8('transfer(address,uint256)').slice(0, 10)).toBe('0xa9059cbb');
    expect(keccak256Utf8('approve(address,uint256)').slice(0, 10)).toBe('0x095ea7b3');
    expect(
      keccak256Utf8('permit(address,address,uint256,uint256,uint8,bytes32,bytes32)').slice(0, 10)
    ).toBe('0xd505accf');
    expect(
      keccak256Utf8(
        'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
      )
    ).toBe('0x8b73c3c69bb8fe3d512ecc4cf759cc79239f7b179b0ffacaa9a75d522b39400f');
  });

  it('handles multi-block boundaries (135, 136, 137 bytes) and raw byte hashing cleanly', () => {
    const b135 = new Uint8Array(135).fill(0x61);
    const b136 = new Uint8Array(136).fill(0x61);
    const b137 = new Uint8Array(137).fill(0x61);

    const h135 = keccak256Bytes(b135);
    const h136 = keccak256Bytes(b136);
    const h137 = keccak256Bytes(b137);

    expect(h135).toHaveLength(32);
    expect(h136).toHaveLength(32);
    expect(h137).toHaveLength(32);
    expect(keccak256Hex('a'.repeat(136))).toBe(
      '0xa6c4d403279fe3e0af03729caada8374b5ca54d8065329a3ebcaeb4b60aa386e'
    );
    expect(keccak256Utf8('The quick brown fox jumps over the lazy dog')).toBe(
      '0x4d741b6f1eb29cb2a9b9911c82f56fa8d73b04959d3d9d222895df6c0b28aa15'
    );
    expect(keccak256Utf8('你好Web3🚀')).toBe(
      '0xa24a119e72559de005e528d744470ec9b054dbeacf391370dbbad428ad27359a'
    );
    expect(keccak256Utf8('a'.repeat(135))).toBe(
      '0x34367dc248bbd832f4e3e69dfaac2f92638bd0bbd18f2912ba4ef454919cf446'
    );
    expect(keccak256Utf8('a'.repeat(137))).toBe(
      '0xd869f639c7046b4929fc92a4d988a8b22c55fbadb802c0c66ebcd484f1915f39'
    );
    expect(keccak256Utf8('a'.repeat(272))).toBe(
      '0xcf7fcd4f705ee749930d19ca84561a9bf62516bd90a471545fa2f49fdc7e63c8'
    );
    expect(keccak256Hex('0x')).toBe(keccak256Utf8(''));
    expect(keccak256Hex('0X616263')).toBe(keccak256Utf8('abc'));
    expect(() => keccak256Hex('0x1')).toThrow(/hex/i);
    expect(() => keccak256Hex('0xzz')).toThrow(/hex/i);
    expect(Buffer.from(h135).equals(Buffer.from(h136))).toBe(false);
    expect(Buffer.from(h136).equals(Buffer.from(h137))).toBe(false);
  });

  it('computes and validates canonical EIP-55 checksum addresses', () => {
    const lower = '0xd8da6bf26964af9d7eed9e03e53415d37aa96045';
    const expected = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
    expect(toChecksumAddress(lower)).toBe(expected);
    expect(toChecksumAddress('invalid')).toBeNull();

    expect(inspectEip55Checksum(expected)).toEqual({
      validSyntax: true,
      isMixedCase: true,
      checksumValid: true,
      expectedChecksum: expected,
    });

    // Flipping case of one letter breaks EIP-55 mixed-case checksum
    const poisoned = '0xd8da6bf26964aF9D7eEd9e03E53415D37aA96045';
    expect(inspectEip55Checksum(poisoned).checksumValid).toBe(false);
    expect(inspectEip55Checksum(lower).checksumValid).toBe(true);
  });
});
