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

    it('rejects malformed hex strings', () => {
      expect(decodeEvmCalldata('0x123').ok).toBe(false);
      expect(decodeEvmCalldata('not-hex').ok).toBe(false);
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

    it('decodes OP_RETURN ASCII payload', () => {
      // OP_RETURN + push 13 bytes "Hello Bitcoin"
      const opReturn = '6a0d48656c6c6f20426974636f696e';
      const result = decodeBitcoinScript(opReturn);
      expect(result.ok).toBe(true);
      expect(result.scriptType).toBe('OP_RETURN');
      expect(result.extractedAscii).toContain('Hello Bitcoin');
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

    it('rejects corrupted Bech32 checksum', () => {
      const bad = inspectWeb3Address('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5');
      expect(bad.valid).toBe(false);
      expect(bad.warnings[0]).toMatch(/checksum/i);
    });

    it('inspects Bitcoin Legacy Base58 address', () => {
      const genesisAddr = inspectWeb3Address('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
      expect(genesisAddr.valid).toBe(true);
      expect(genesisAddr.addressType).toContain('P2PKH');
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
