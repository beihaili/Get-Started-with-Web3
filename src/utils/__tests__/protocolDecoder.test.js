// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decodeBitcoinScript, decodeEvmCalldata, inspectWeb3Address } from '../protocolDecoder.js';

describe('protocolDecoder', () => {
  describe('decodeEvmCalldata', () => {
    it('decodes standard ERC-20 transfer calldata cleanly with low risk', () => {
      const calldata =
        '0xa9059cbb' +
        '000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa96045' +
        '0000000000000000000000000000000000000000000000000000000005f5e100';

      const result = decodeEvmCalldata(calldata);
      expect(result.ok).toBe(true);
      expect(result.recognized).toBe(true);
      expect(result.functionName).toBe('transfer');
      expect(result.standard).toBe('ERC-20');
      expect(result.riskLevel).toBe('low');
      expect(result.params).toEqual([
        { name: 'to', type: 'address', value: '0xd8da6bf26964af9d7eed9e03e53415d37aa96045' },
        { name: 'amount', type: 'uint256', value: '100000000' },
      ]);
      expect(result.warnings).toEqual([]);
    });

    it('flags MAX_UINT256 ERC-20 approve as high risk', () => {
      const calldata =
        '0x095ea7b3' +
        '0000000000000000000000001111111254fb6c44bac0bed2854e76f90643097d' +
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';

      const result = decodeEvmCalldata(calldata);
      expect(result.ok).toBe(true);
      expect(result.functionName).toBe('approve');
      expect(result.riskLevel).toBe('high');
      expect(result.warnings.some((w) => w.code === 'UNLIMITED_APPROVAL')).toBe(true);
      expect(result.params[1].label).toContain('MAX_UINT256');
    });

    it('flags setApprovalForAll(operator, true) as high risk', () => {
      const calldata =
        '0xa22cb465' +
        '0000000000000000000000001e0049783f008a0085193e00003d00cd54003c71' +
        '0000000000000000000000000000000000000000000000000000000000000001';

      const result = decodeEvmCalldata(calldata);
      expect(result.ok).toBe(true);
      expect(result.riskLevel).toBe('high');
      expect(result.warnings.some((w) => w.code === 'OPERATOR_APPROVAL_ALL')).toBe(true);
    });

    it('flags transfer to zero address as burn risk', () => {
      const calldata =
        '0xa9059cbb' +
        '0000000000000000000000000000000000000000000000000000000000000000' +
        '0000000000000000000000000000000000000000000000000000000000000001';

      const result = decodeEvmCalldata(calldata);
      expect(result.riskLevel).toBe('high');
      expect(result.warnings.some((w) => w.code === 'BURN_OR_ZERO_ADDRESS')).toBe(true);
    });

    it('handles unknown selectors gracefully with blind-sign warning', () => {
      const result = decodeEvmCalldata(
        '0xdeadbeef000000000000000000000000000000000000000000000000000000000000002a'
      );
      expect(result.ok).toBe(true);
      expect(result.recognized).toBe(false);
      expect(result.riskLevel).toBe('medium');
      expect(result.rawWords).toHaveLength(1);
    });

    it('rejects malformed or oversized hex strings', () => {
      expect(decodeEvmCalldata('0x123').ok).toBe(false);
      expect(decodeEvmCalldata('not-hex').ok).toBe(false);
      expect(decodeEvmCalldata(`0x${'aa'.repeat(300000)}`).ok).toBe(false);
    });

    it('flags dirty upper padding bits on address, uint8, and bool ABI words', () => {
      const dirtyAddr =
        '0xa9059cbb' +
        'ffffffffffffffffffffffffd8da6bf26964af9d7eed9e03e53415d37aa96045' +
        '0000000000000000000000000000000000000000000000000000000000000001';
      const addrRes = decodeEvmCalldata(dirtyAddr);
      expect(addrRes.riskLevel).toBe('medium');
      expect(addrRes.warnings.some((w) => w.code === 'NON_CANONICAL_ABI_WORD')).toBe(true);

      const dirtyBool =
        '0xa22cb465' +
        '0000000000000000000000001e0049783f008a0085193e00003d00cd54003c71' +
        '0000000000000000000000000000000000000000000000000000000000000002';
      const boolRes = decodeEvmCalldata(dirtyBool);
      expect(boolRes.warnings.some((w) => w.code === 'NON_CANONICAL_ABI_WORD')).toBe(true);

      const dirtyUint8Permit =
        '0xd505accf' +
        '0000000000000000000000001111111111111111111111111111111111111111' +
        '0000000000000000000000002222222222222222222222222222222222222222' +
        '0000000000000000000000000000000000000000000000000000000000000064' +
        '0000000000000000000000000000000000000000000000000000000069000000' +
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff1b' +
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' +
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
      const permitRes = decodeEvmCalldata(dirtyUint8Permit);
      expect(permitRes.riskLevel).toBe('medium');
      expect(permitRes.warnings.some((w) => w.code === 'NON_CANONICAL_ABI_WORD')).toBe(true);

      // Single non-zero bit in the lowest address padding nibble (index 23) must be flagged
      const nibbleDirtyAddr =
        '0xa9059cbb' +
        '000000000000000000000001d8da6bf26964af9d7eed9e03e53415d37aa96045' +
        '0000000000000000000000000000000000000000000000000000000000000001';
      const nibbleRes = decodeEvmCalldata(nibbleDirtyAddr);
      expect(nibbleRes.riskLevel).toBe('medium');
      expect(nibbleRes.params[0].dirtyPadding).toBe(true);
      expect(nibbleRes.warnings.some((w) => w.code === 'NON_CANONICAL_ABI_WORD')).toBe(true);

      // Exact bool (2) and uint8 (256) boundaries must be flagged as dirty padding
      expect(boolRes.riskLevel).toBe('high');
      expect(boolRes.params[1].dirtyPadding).toBe(true);
      const uint8Boundary256 =
        '0xd505accf' +
        '0000000000000000000000001111111111111111111111111111111111111111' +
        '0000000000000000000000002222222222222222222222222222222222222222' +
        '0000000000000000000000000000000000000000000000000000000000000064' +
        '0000000000000000000000000000000000000000000000000000000069000000' +
        '0000000000000000000000000000000000000000000000000000000000000100' +
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' +
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
      const boundaryRes = decodeEvmCalldata(uint8Boundary256);
      expect(boundaryRes.riskLevel).toBe('medium');
      expect(boundaryRes.params[4].dirtyPadding).toBe(true);
    });
  });

  describe('decodeBitcoinScript', () => {
    it('classifies standard P2PKH scriptPubKey', () => {
      const p2pkh = '76a91489abcdefabbaabbaabbaabbaabbaabbaabbaabba88ac';
      const result = decodeBitcoinScript(p2pkh);
      expect(result.ok).toBe(true);
      expect(result.scriptType).toBe('P2PKH');
      expect(result.asm).toContain('OP_DUP OP_HASH160');
      expect(result.asm).toContain('OP_EQUALVERIFY OP_CHECKSIG');
    });

    it('classifies Native SegWit P2WPKH and Taproot P2TR scripts', () => {
      const p2wpkh = '0014751e76e8199196d454941c45d1b3a323f1433bd6';
      expect(decodeBitcoinScript(p2wpkh).scriptType).toBe('P2WPKH');

      const p2tr = '5120a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c';
      expect(decodeBitcoinScript(p2tr).scriptType).toBe('P2TR');
    });

    it('decodes OP_RETURN ASCII and UTF-8 payloads cleanly', () => {
      // OP_RETURN + push 13 bytes "Hello Bitcoin"
      const opReturn = '6a0d48656c6c6f20426974636f696e';
      const result = decodeBitcoinScript(opReturn);
      expect(result.ok).toBe(true);
      expect(result.scriptType).toBe('OP_RETURN');
      expect(result.extractedAscii).toContain('Hello Bitcoin');

      const utf8Bytes = Buffer.from('比特币永不眠', 'utf8');
      const utf8Script = `6a${utf8Bytes.length.toString(16).padStart(2, '0')}${utf8Bytes.toString('hex')}`;
      const utf8Res = decodeBitcoinScript(utf8Script);
      expect(utf8Res.scriptType).toBe('OP_RETURN');
      expect(utf8Res.extractedAscii).toContain('比特币永不眠');
    });

    it('does not misclassify OP_1NEGATE or malformed P2MS scripts and handles truncated pushes', () => {
      const fakeMultisig = `4f21${'02'.repeat(33)}21${'03'.repeat(33)}52ae`;
      expect(decodeBitcoinScript(fakeMultisig).scriptType).toBe('NON_STANDARD_OR_CUSTOM');

      // Zero pubkeys, M > N, pubkey count mismatch, and non-pubkey 20-byte hashes must not be P2MS
      expect(decodeBitcoinScript('515151ae').scriptType).toBe('NON_STANDARD_OR_CUSTOM');
      expect(decodeBitcoinScript(`5321${'02'.repeat(33)}21${'03'.repeat(33)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );
      expect(decodeBitcoinScript(`5121${'02'.repeat(33)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );
      expect(decodeBitcoinScript(`5114${'aa'.repeat(20)}14${'bb'.repeat(20)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );
      // Mixed valid 33-byte pubkey + invalid 20-byte hash must not satisfy P2MS
      expect(decodeBitcoinScript(`5121${'02'.repeat(33)}14${'bb'.repeat(20)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );
      // Invalid SEC1 prefixes on 33-byte / 65-byte pushes must not be classified as P2MS
      expect(decodeBitcoinScript(`5121${'00'.repeat(33)}21${'03'.repeat(33)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );
      expect(decodeBitcoinScript(`5121${'04'.repeat(33)}21${'03'.repeat(33)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );
      expect(decodeBitcoinScript(`5141${'02'.repeat(65)}21${'03'.repeat(33)}52ae`).scriptType).toBe(
        'NON_STANDARD_OR_CUSTOM'
      );

      const validMultisig = `5121${'02'.repeat(33)}21${'03'.repeat(33)}52ae`;
      expect(decodeBitcoinScript(validMultisig).scriptType).toBe('P2MS');

      const validUncompressed = `5241${'04'.repeat(65)}21${'02'.repeat(33)}21${'03'.repeat(33)}53ae`;
      expect(decodeBitcoinScript(validUncompressed).scriptType).toBe('P2MS');

      const validHybrid = `5141${'06'.repeat(65)}21${'02'.repeat(33)}52ae`;
      expect(decodeBitcoinScript(validHybrid).scriptType).toBe('P2MS');

      const truncated = decodeBitcoinScript('4effffffff616263');
      expect(truncated.ok).toBe(true);
      expect(truncated.truncated).toBe(true);

      // Truncated pushdata or non-minimal pushdata must never be misclassified as valid standard templates
      const truncWpkh = decodeBitcoinScript(`0015${'aa'.repeat(20)}`);
      expect(truncWpkh.truncated).toBe(true);
      expect(truncWpkh.scriptType).toBe('NON_STANDARD_OR_CUSTOM');

      const truncTr = decodeBitcoinScript(`5121${'aa'.repeat(32)}`);
      expect(truncTr.truncated).toBe(true);
      expect(truncTr.scriptType).toBe('NON_STANDARD_OR_CUSTOM');

      const nonMinimalWpkh = decodeBitcoinScript(`004c14${'aa'.repeat(20)}`);
      expect(nonMinimalWpkh.truncated).toBe(false);
      expect(nonMinimalWpkh.scriptType).toBe('NON_STANDARD_OR_CUSTOM');

      // Truncated OP_PUSHDATA header emits explicit token instead of empty silent drop
      const truncHeader = decodeBitcoinScript('4c');
      expect(truncHeader.truncated).toBe(true);
      expect(truncHeader.tokens).toHaveLength(1);
      expect(truncHeader.tokens[0].op).toBe('OP_PUSHDATA1');
      expect(truncHeader.tokens[0].truncatedHeader).toBe(true);
      expect(truncHeader.asm).toBe('OP_PUSHDATA1[TRUNCATED]');
    });

    it('masks Unicode format, bidi, separator, and tag smuggling chars while preserving emoji', () => {
      // U+00AD, U+061C, U+180E, U+2060, U+2028, U+2029, U+E0041, then 'OK' + fish emoji U+1F41F
      const payload = 'c2add89ce1a08ee281a0e280a8e280a9f3a081814f4bf09f909f';
      const script = `6a${(payload.length / 2).toString(16).padStart(2, '0')}${payload}`;
      const res = decodeBitcoinScript(script);
      expect(res.ok).toBe(true);
      expect(res.tokens[1].ascii).toBeNull();
      expect(res.extractedAscii).toEqual([]);

      // Pure emoji + ASCII remains cleanly decodable
      const cleanPayload = 'f09f909f4e5954696d6573';
      const cleanScript = `6a${(cleanPayload.length / 2).toString(16).padStart(2, '0')}${cleanPayload}`;
      expect(decodeBitcoinScript(cleanScript).extractedAscii).toContain('🐟NYTimes');
    });

    it('extracts Genesis Block coinbase message from real mainnet hex', () => {
      const genesisHex =
        '04ffff001d0104455468652054696d65732030332f4a616e2f32303039204368616e63656c6c6f72206f6e206272696e6b206f66207365636f6e64206261696c6f757420666f722062616e6b73';
      const result = decodeBitcoinScript(genesisHex);
      expect(result.ok).toBe(true);
      expect(result.extractedAscii.join(' ')).toContain('The Times 03/Jan/2009');
    });
  });

  describe('inspectWeb3Address', () => {
    it('verifies real Bitcoin Bech32 (P2WPKH) and Bech32m (Taproot P2TR) checksums', () => {
      // BIP-173 official test vector (P2WPKH)
      const segwit = inspectWeb3Address('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4');
      expect(segwit.valid).toBe(true);
      expect(segwit.ecosystem).toBe('bitcoin');
      expect(segwit.addressType).toContain('P2WPKH');
      expect(segwit.checksumVerified).toBe(true);

      // BIP-350 official test vector (Taproot P2TR)
      const taproot = inspectWeb3Address(
        'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'
      );
      expect(taproot.valid).toBe(true);
      expect(taproot.addressType).toContain('P2TR');
      expect(taproot.encoding).toBe('bech32m');
      expect(taproot.checksumVerified).toBe(true);
    });

    it('rejects corrupted Bech32 checksum, witness version > 16, and spoofed HRPs', () => {
      const bad = inspectWeb3Address('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5');
      expect(bad.valid).toBe(false);
      expect(bad.warnings[0]).toMatch(/checksum/i);

      // Witness v17 (BIP-173/350 only allows 0..16)
      const v17 = inspectWeb3Address('bc13qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq0hg8yd');
      expect(v17.valid).toBe(false);
      expect(v17.warnings[0]).toMatch(/witness version/i);

      // Spoofed HRP 'bc1foo' with valid internal bech32m checksum
      const spoofHrp = inspectWeb3Address(
        'bc1foo1pqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgxqecr'
      );
      expect(spoofHrp.valid).toBe(false);
      expect(spoofHrp.warnings[0]).toMatch(/HRP/i);

      // BIP-350 invalid: witness v2 with 7 zero padding bits (>= 5 bits)
      expect(inspectWeb3Address('bc1zw508d6qejxtdg4y5r3zarvaryvqyzf3du').valid).toBe(false);
      // BIP-350 invalid: witness v1 using Bech32 instead of Bech32m
      expect(
        inspectWeb3Address('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq5zuyut').valid
      ).toBe(false);
      // BIP-350 invalid: witness v1 with 20-byte program (Taproot requires 32 bytes)
      expect(
        inspectWeb3Address(
          'bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kt5nd6y'
        ).valid
      ).toBe(false);
      // BIP-350 valid: witness v16 2-byte Bech32m and uppercase P2TR
      expect(inspectWeb3Address('bc1sw50qgdz25j').valid).toBe(true);
      expect(
        inspectWeb3Address('BC1P0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQZK5JJ0').valid
      ).toBe(true);
      // Mixed case must always fail
      expect(inspectWeb3Address('bc1Qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').valid).toBe(false);
      // Witness v0 encoded with Bech32m must fail
      expect(inspectWeb3Address('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh').valid).toBe(false);
      // Witness v0 with 16-byte program (must be 20 or 32) must fail
      expect(inspectWeb3Address('bc1qgfpyysjzgfpyysjzgfpyysjzggk7cm7c').valid).toBe(false);
      // Testnet & regtest valid SegWit vectors
      const tbRes = inspectWeb3Address('tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx');
      expect(tbRes.valid).toBe(true);
      expect(tbRes.network).toBe('bitcoin-testnet');
      const bcrtRes = inspectWeb3Address(
        'bcrt1q242424242424242424242424242424242424242424242424242svrqztw'
      );
      expect(bcrtRes.valid).toBe(true);
      expect(bcrtRes.network).toBe('bitcoin-regtest');
    });

    it('verifies Bitcoin Base58Check double-SHA256 checksums and rejects typos', () => {
      const genesisAddr = inspectWeb3Address('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
      expect(genesisAddr.valid).toBe(true);
      expect(genesisAddr.addressType).toContain('P2PKH');
      expect(genesisAddr.checksumVerified).toBe(true);

      const p2shAddr = inspectWeb3Address('3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy');
      expect(p2shAddr.valid).toBe(true);
      expect(p2shAddr.addressType).toContain('P2SH');
      expect(p2shAddr.checksumVerified).toBe(true);

      const typoAddr = inspectWeb3Address('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb');
      expect(typoAddr.valid).toBe(false);
      expect(typoAddr.checksumVerified).toBe(false);
      expect(typoAddr.warnings[0]).toMatch(/Base58Check/i);

      // Corrupt only checksum[0] (payload byte 21 flipped by 0x01)
      const badChk0 = inspectWeb3Address('1A1zP1eP5QGefi2DMPTfTL5SLmv7DkQeev');
      expect(badChk0.valid).toBe(false);
      expect(badChk0.checksumVerified).toBe(false);
      expect(badChk0.warnings[0]).toMatch(/checksum/i);

      // Valid checksum but unsupported version byte 0x6e
      const badVer = inspectWeb3Address('mHjbF25K1rfqYmt16SjDJoRf9BxZR5a8Jr');
      expect(badVer.valid).toBe(false);
      expect(badVer.warnings[0]).toMatch(/version byte/i);

      // Valid testnet P2PKH (0x6f) and P2SH (0xc4)
      const testnetP2pkh = inspectWeb3Address('midSACfDe3qAxJZZXA9gkwBZgPqJJUpy1w');
      expect(testnetP2pkh.valid).toBe(true);
      expect(testnetP2pkh.network).toBe('bitcoin-testnet');
      const testnetP2sh = inspectWeb3Address('2MwuwnWHKuPv74ExQ17YvwboZ5yMGwqUamA');
      expect(testnetP2sh.valid).toBe(true);
      expect(testnetP2sh.network).toBe('bitcoin-testnet');

      // Leading-zero burn address (21 zero bytes) and multi-leading-1 P2PKH
      const burnAddr = inspectWeb3Address('1111111111111111111114oLvT2');
      expect(burnAddr.valid).toBe(true);
      expect(burnAddr.checksumVerified).toBe(true);

      const multiZeroAddr = inspectWeb3Address('1111BZGNBbNxdLrWBpionkFqYpL5ydEne');
      expect(multiZeroAddr.valid).toBe(true);
      expect(multiZeroAddr.checksumVerified).toBe(true);
    });

    it('inspects EVM mixed-case, zero, and invalid addresses', () => {
      const vitalik = inspectWeb3Address('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045');
      expect(vitalik.valid).toBe(true);
      expect(vitalik.checksumFormat).toContain('EIP-55');
      expect(vitalik.warnings).toEqual([]);

      const zero = inspectWeb3Address('0x0000000000000000000000000000000000000000');
      expect(zero.valid).toBe(true);
      expect(zero.specialRole).toBe('zero-address');
      expect(zero.warnings.length).toBeGreaterThan(0);

      const bad = inspectWeb3Address('0x1234');
      expect(bad.valid).toBe(false);
    });
  });
});
