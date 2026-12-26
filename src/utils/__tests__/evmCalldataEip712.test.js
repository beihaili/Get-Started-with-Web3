// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  CALLDATA_BUILDER_PRESETS,
  EIP712_PRESETS,
  MAX_UINT256,
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
  encodeEip712Type,
  evaluateEip712,
  parseFunctionSignature,
} from '../evmCalldataEip712.js';

describe('evmCalldataEip712', () => {
  it('derives Keccak-256 4-byte selectors and rejects malformed signatures', () => {
    const transfer = parseFunctionSignature('transfer(address to, uint256 amount)');
    expect(transfer.ok).toBe(true);
    expect(transfer.canonicalSignature).toBe('transfer(address,uint256)');
    expect(transfer.selector).toBe('0xa9059cbb');

    const permit = parseFunctionSignature(CALLDATA_BUILDER_PRESETS.erc20Permit.signature);
    expect(permit.ok).toBe(true);
    expect(permit.selector).toBe('0xd505accf');

    expect(parseFunctionSignature('').ok).toBe(false);
    expect(parseFunctionSignature('bad(uint257 x)').ok).toBe(false);
    expect(parseFunctionSignature('123bad(address)').ok).toBe(false);
  });

  it('round-trips static, fixed-array, dynamic-array, string, and bytes ABI calldata with word breakdown', () => {
    for (const preset of Object.values(CALLDATA_BUILDER_PRESETS)) {
      const built = buildEvmCalldata(preset);
      expect(built.ok).toBe(true);
      const decoded = decodeEvmCalldataAdvanced(built.calldata, preset.signature);
      expect(decoded.ok).toBe(true);
      expect(decoded.recognized).toBe(true);
      expect(decoded.selector).toBe(built.selector);
      expect(decoded.words.length).toBe(built.words.length);
    }

    // Dynamic bytes + string + int256 negative + uint256[2] fixed array
    const customSig = 'complexCall(int256 delta, string note, uint256[2] pair, bytes payload)';
    const built = buildEvmCalldata({
      signature: customSig,
      args: ['-42', 'hello web3 🌍', ['10', '20'], '0xdeadbeef'],
    });
    expect(built.ok).toBe(true);
    expect(built.words.some((w) => w.role === 'head-offset')).toBe(true);
    expect(built.words.some((w) => w.role === 'tail-length')).toBe(true);
    expect(built.words.some((w) => w.role === 'tail-data')).toBe(true);

    const decoded = decodeEvmCalldataAdvanced(built.calldata, customSig);
    expect(decoded.ok).toBe(true);
    expect(decoded.params).toEqual([
      { name: 'delta', type: 'int256', value: '-42' },
      { name: 'note', type: 'string', value: 'hello web3 🌍' },
      { name: 'pair', type: 'uint256[2]', value: ['10', '20'] },
      { name: 'payload', type: 'bytes', value: '0xdeadbeef' },
    ]);
  });

  it('enforces strict uint256 / uint8 / int256 bounds and flags dangerous approvals', () => {
    // uint256 bounds: 0 and MAX_UINT256 succeed; -1 and 2^256 fail
    expect(
      buildEvmCalldata({
        signature: 'approve(address,uint256)',
        args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', '0'],
      }).ok
    ).toBe(true);

    const maxApprove = buildEvmCalldata({
      signature: 'approve(address,uint256)',
      args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', MAX_UINT256.toString(10)],
    });
    expect(maxApprove.ok).toBe(true);
    expect(maxApprove.riskLevel).toBe('high');
    expect(maxApprove.warnings.some((w) => w.code === 'UNLIMITED_APPROVAL')).toBe(true);

    expect(
      buildEvmCalldata({
        signature: 'approve(address,uint256)',
        args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', '-1'],
      }).ok
    ).toBe(false);

    expect(
      buildEvmCalldata({
        signature: 'approve(address,uint256)',
        args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', (MAX_UINT256 + 1n).toString(10)],
      }).ok
    ).toBe(false);

    expect(
      buildEvmCalldata({
        signature: 'setVal(uint8)',
        args: ['256'],
      }).ok
    ).toBe(false);
  });

  it('detects malicious dynamic ABI offsets, overlapping tails, and selector mismatch', () => {
    // execute(address,uint256,bytes) -> selector 0xb61d27f6, head = 3 words (96 bytes = 0x60)
    const badHeadPointer =
      '0xb61d27f6' +
      '0000000000000000000000001111111111111111111111111111111111111111' +
      '0000000000000000000000000000000000000000000000000000000000000000' +
      '0000000000000000000000000000000000000000000000000000000000000020'; // points into head (< 96)
    const headRes = decodeEvmCalldataAdvanced(badHeadPointer, 'execute(address,uint256,bytes)');
    expect(headRes.ok).toBe(true);
    expect(headRes.warnings.some((w) => w.code === 'INVALID_DYNAMIC_OFFSET')).toBe(true);

    // Overlapping tails in batchTransfer(address[],uint256[]) where both offsets point to 0x40
    const aliased =
      '0x88d695b2' +
      '0000000000000000000000000000000000000000000000000000000000000040' +
      '0000000000000000000000000000000000000000000000000000000000000040' +
      '0000000000000000000000000000000000000000000000000000000000000001' +
      '0000000000000000000000001111111111111111111111111111111111111111';
    const aliasRes = decodeEvmCalldataAdvanced(aliased);
    expect(aliasRes.warnings.some((w) => w.code === 'OVERLAPPING_DYNAMIC_OFFSET')).toBe(true);

    // Selector mismatch
    const mismatch = decodeEvmCalldataAdvanced(
      CALLDATA_BUILDER_PRESETS.erc20Transfer
        ? buildEvmCalldata(CALLDATA_BUILDER_PRESETS.erc20Transfer).calldata
        : '0xa9059cbb',
      'approve(address,uint256)'
    );
    expect(mismatch.warnings.some((w) => w.code === 'SELECTOR_MISMATCH')).toBe(true);
  });

  it('matches the official EIP-712 Mail specification vector byte-for-byte', () => {
    const { typedData } = EIP712_PRESETS.canonicalMail;
    expect(encodeEip712Type('Mail', typedData.types)).toBe(
      'Mail(Person from,Person to,string contents)Person(string name,address wallet)'
    );

    const res = evaluateEip712(typedData, { expectedChainId: 1 });
    expect(res.ok).toBe(true);
    expect(res.domainSeparator).toBe(
      '0xf2cee375fa42b42143804025fc449deafd50cc031ca257e0b194a650a912090f'
    );
    expect(res.structHash).toBe(
      '0xc52c0ee5d84264471806290a3f2c4cecfc5490626bf912d01f240d7a274b371e'
    );
    expect(res.signingDigest).toBe(
      '0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2'
    );
    expect(res.riskLevel).toBe('low');
    expect(res.warnings).toEqual([]);
  });

  it('flags phishing EIP-712 patterns (unlimited permit, chain mismatch, zero consideration, bad EIP-55, cyclic types)', () => {
    const phishPermit = evaluateEip712(EIP712_PRESETS.permitPhishing.typedData, {
      expectedChainId: 1,
      currentTimestamp: 1766700000,
    });
    expect(phishPermit.ok).toBe(true);
    expect(phishPermit.riskLevel).toBe('critical');
    const codes = phishPermit.warnings.map((w) => w.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'CHAIN_ID_MISMATCH',
        'BURN_OR_ZERO_ADDRESS',
        'UNLIMITED_PERMIT_VALUE',
        'INFINITE_OR_LONG_DEADLINE',
      ])
    );

    const zeroOrder = evaluateEip712(EIP712_PRESETS.zeroPriceOrderPhishing.typedData, {
      expectedChainId: 1,
    });
    expect(zeroOrder.riskLevel).toBe('critical');
    expect(zeroOrder.warnings.some((w) => w.code === 'ZERO_CONSIDERATION_ORDER')).toBe(true);

    // EIP-55 poisoned address + missing verifyingContract & chainId
    const replayPoison = evaluateEip712({
      types: {
        EIP712Domain: [{ name: 'name', type: 'string' }],
        Action: [{ name: 'target', type: 'address' }],
      },
      primaryType: 'Action',
      domain: { name: 'Spoof' },
      message: { target: '0xd8da6bf26964aF9D7eEd9e03E53415D37aA96045' },
    });
    expect(replayPoison.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining([
        'MISSING_CHAIN_ID',
        'MISSING_VERIFYING_CONTRACT',
        'EIP55_CHECKSUM_MISMATCH',
      ])
    );

    // Cyclic EIP-712 type fails cleanly without stack overflow
    const cyclic = evaluateEip712({
      types: {
        EIP712Domain: [{ name: 'name', type: 'string' }],
        A: [{ name: 'b', type: 'B' }],
        B: [{ name: 'a', type: 'A' }],
      },
      primaryType: 'A',
      domain: { name: 'Cycle' },
      message: { b: { a: null } },
    });
    expect(cyclic.ok).toBe(false);
    expect(cyclic.error).toMatch(/cyclic/i);
  });

  it('satisfies GPT-6.3-Astra canonical EVM ABI / Permit adversarial vectors V10..V12 + nested execute', () => {
    const word = (n) => n.toString(16).padStart(64, '0');
    const addr = (hex40) => '0'.repeat(24) + hex40;
    const padRight32 = (hex) => hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');

    // V10: canonical ERC-20 transfer
    const v10 = decodeEvmCalldataAdvanced(
      '0xa9059cbb00000000000000000000000011111111111111111111111111111111111111110000000000000000000000000000000000000000000000000000000000000001'
    );
    expect(v10.ok).toBe(true);
    expect(v10.riskLevel).toBe('low');
    expect(v10.functionName).toBe('transfer');
    expect(v10.params[0].value).toBe('0x1111111111111111111111111111111111111111');
    expect(v10.params[1].value).toBe('1');

    // V11: non-canonical (string,bytes) dynamic offset 0x20 pointing inside head
    const v11Hex =
      '0xdeadbeef' +
      word(0x20n) +
      word(0x80n) +
      word(3n) +
      padRight32('636174') +
      word(1n) +
      padRight32('ff');
    const v11 = decodeEvmCalldataAdvanced(v11Hex, 'f(string,bytes)');
    expect(v11.warnings.some((w) => w.code === 'INVALID_DYNAMIC_OFFSET')).toBe(true);

    // V12: EIP-2612 permit with value=MAX_UINT256 and deadline=MAX_UINT256
    const v12Hex =
      '0xd505accf' +
      addr('11'.repeat(20)) +
      addr('33'.repeat(20)) +
      word(MAX_UINT256) +
      word(MAX_UINT256) +
      word(1n) +
      '11'.repeat(32) +
      '22'.repeat(32);
    const v12 = decodeEvmCalldataAdvanced(v12Hex);
    expect(v12.ok).toBe(true);
    expect(v12.riskLevel).toBe('high');
    expect(v12.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['UNLIMITED_APPROVAL', 'INFINITE_OR_LONG_DEADLINE'])
    );

    // Nested high-risk selector inside execute(address,uint256,bytes)
    const nestedApprove = buildEvmCalldata({
      signature: 'approve(address,uint256)',
      args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', MAX_UINT256.toString(10)],
    }).calldata;
    const execBuilt = buildEvmCalldata({
      signature: 'execute(address,uint256,bytes)',
      args: ['0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', '0', nestedApprove],
    });
    expect(execBuilt.warnings.some((w) => w.code === 'NESTED_HIGH_RISK_CALL')).toBe(true);
  });
});
