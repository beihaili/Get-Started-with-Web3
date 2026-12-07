/**
 * Pure, zero-dependency, offline Web3 protocol decoding & inspection utilities.
 * Shared by both the Browser Protocol Decoder Lab and the local read-only Web3 MCP 2.0 server.
 * Never performs network requests, wallet mutations, or private key operations.
 */

const MAX_UINT256 = (1n << 256n) - 1n;
const UNLIMITED_APPROVAL_THRESHOLD = 1n << 255n;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const DEAD_ADDRESS = '0x000000000000000000000000000000000000dead';

/** Curated registry of common EVM 4-byte function selectors */
export const EVM_SELECTOR_REGISTRY = {
  '0xa9059cbb': {
    name: 'transfer',
    signature: 'transfer(address,uint256)',
    standard: 'ERC-20',
    params: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
  },
  '0x095ea7b3': {
    name: 'approve',
    signature: 'approve(address,uint256)',
    standard: 'ERC-20',
    params: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
  },
  '0x23b872dd': {
    name: 'transferFrom',
    signature: 'transferFrom(address,address,uint256)',
    standard: 'ERC-20 / ERC-721',
    params: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'amountOrTokenId', type: 'uint256' },
    ],
  },
  '0x42842e0e': {
    name: 'safeTransferFrom',
    signature: 'safeTransferFrom(address,address,uint256)',
    standard: 'ERC-721',
    params: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
    ],
  },
  '0xa22cb465': {
    name: 'setApprovalForAll',
    signature: 'setApprovalForAll(address,bool)',
    standard: 'ERC-721 / ERC-1155',
    params: [
      { name: 'operator', type: 'address' },
      { name: 'approved', type: 'bool' },
    ],
  },
  '0xd505accf': {
    name: 'permit',
    signature: 'permit(address,address,uint256,uint256,uint8,bytes32,bytes32)',
    standard: 'EIP-2612',
    params: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'deadline', type: 'uint256' },
      { name: 'v', type: 'uint8' },
      { name: 'r', type: 'bytes32' },
      { name: 's', type: 'bytes32' },
    ],
  },
  '0xd0e30db0': {
    name: 'deposit',
    signature: 'deposit()',
    standard: 'WETH',
    params: [],
  },
  '0x2e1a7d4d': {
    name: 'withdraw',
    signature: 'withdraw(uint256)',
    standard: 'WETH',
    params: [{ name: 'wad', type: 'uint256' }],
  },
  '0x38ed1739': {
    name: 'swapExactTokensForTokens',
    signature: 'swapExactTokensForTokens(uint256,uint256,address[],address,uint256)',
    standard: 'Uniswap V2 Router',
    params: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'pathOffset', type: 'uint256' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' },
    ],
  },
  '0xac9650d8': {
    name: 'multicall',
    signature: 'multicall(bytes[])',
    standard: 'Multicall',
    params: [{ name: 'dataOffset', type: 'uint256' }],
  },
};

function cleanHex(input) {
  if (typeof input !== 'string') return null;
  const stripped = input.trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (!stripped || stripped.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(stripped)) {
    return null;
  }
  return stripped.toLowerCase();
}

function decodeAbiWord(wordHex, type) {
  if (type === 'address') {
    return `0x${wordHex.slice(24)}`;
  }
  if (type === 'bool') {
    return BigInt(`0x${wordHex}`) !== 0n;
  }
  if (type === 'uint256' || type === 'uint8') {
    return BigInt(`0x${wordHex}`).toString(10);
  }
  return `0x${wordHex}`;
}

/**
 * Decode raw EVM transaction calldata (4-byte selector + 32-byte ABI words)
 * and flag high-impact approval/transfer security risks.
 * @param {string} rawCalldata
 */
export function decodeEvmCalldata(rawCalldata) {
  const hex = cleanHex(rawCalldata);
  if (!hex) {
    return {
      ok: false,
      error: 'Invalid hex input. Provide an even-length hexadecimal calldata string.',
    };
  }
  if (hex.length < 8) {
    return {
      ok: false,
      error: 'Calldata must contain at least 4 bytes (8 hex characters) for a function selector.',
    };
  }

  const selector = `0x${hex.slice(0, 8)}`;
  const payloadHex = hex.slice(8);
  const byteLength = hex.length / 2;
  const wordCount = Math.floor(payloadHex.length / 64);
  const remainderBytes = (payloadHex.length % 64) / 2;

  const rawWords = [];
  for (let i = 0; i < wordCount; i += 1) {
    rawWords.push(`0x${payloadHex.slice(i * 64, (i + 1) * 64)}`);
  }

  const entry = EVM_SELECTOR_REGISTRY[selector] || null;
  const warnings = [];
  let riskLevel = 'low';

  if (remainderBytes > 0) {
    warnings.push({
      code: 'UNALIGNED_WORDS',
      severity: 'medium',
      message: `Payload has ${remainderBytes} trailing byte(s) not aligned to 32-byte ABI words.`,
    });
    riskLevel = 'medium';
  }

  if (!entry) {
    warnings.push({
      code: 'UNKNOWN_SELECTOR',
      severity: 'medium',
      message: `Selector ${selector} is not in the standard ERC-20/ERC-721/DeFi registry. Verify the contract ABI before signing.`,
    });
    return {
      ok: true,
      selector,
      recognized: false,
      functionName: null,
      signature: null,
      standard: null,
      byteLength,
      wordCount,
      params: [],
      rawWords,
      riskLevel: 'medium',
      warnings,
    };
  }

  const params = entry.params.map((paramDef, idx) => {
    const wordHex = payloadHex.slice(idx * 64, (idx + 1) * 64);
    if (wordHex.length < 64) {
      return {
        name: paramDef.name,
        type: paramDef.type,
        value: null,
        missing: true,
      };
    }
    const decodedValue = decodeAbiWord(wordHex, paramDef.type);
    const paramOut = {
      name: paramDef.name,
      type: paramDef.type,
      value: decodedValue,
    };
    if (paramDef.type === 'uint256') {
      const bi = BigInt(decodedValue);
      if (bi === MAX_UINT256) {
        paramOut.label = 'MAX_UINT256 (Unlimited)';
      } else if (bi >= UNLIMITED_APPROVAL_THRESHOLD) {
        paramOut.label = 'Near-Unlimited (>= 2^255)';
      }
    }
    return paramOut;
  });

  if (params.some((p) => p.missing)) {
    warnings.push({
      code: 'TRUNCATED_ARGS',
      severity: 'medium',
      message: `Expected ${entry.params.length} ABI word(s) for ${entry.signature}, got ${wordCount}.`,
    });
    riskLevel = 'medium';
  }

  // Risk checks
  if (entry.name === 'approve' || entry.name === 'permit') {
    const amountParam = params.find((p) => p.name === 'amount' || p.name === 'value');
    if (amountParam && amountParam.value !== null) {
      const val = BigInt(amountParam.value);
      if (val >= UNLIMITED_APPROVAL_THRESHOLD) {
        warnings.push({
          code: 'UNLIMITED_APPROVAL',
          severity: 'high',
          message:
            'Unlimited token allowance detected (MAX_UINT256 or >= 2^255). A compromised spender contract could drain the entire balance.',
        });
        riskLevel = 'high';
      } else if (val === 0n) {
        warnings.push({
          code: 'APPROVAL_REVOKE',
          severity: 'low',
          message: 'Allowance is set to 0, which revokes spender permission.',
        });
      }
    }
  }

  if (entry.name === 'setApprovalForAll') {
    const approvedParam = params.find((p) => p.name === 'approved');
    if (approvedParam && approvedParam.value === true) {
      warnings.push({
        code: 'OPERATOR_APPROVAL_ALL',
        severity: 'high',
        message:
          'setApprovalForAll(operator, true) grants the operator permission to transfer EVERY token in this NFT collection.',
      });
      riskLevel = 'high';
    }
  }

  for (const param of params) {
    if (param.type === 'address' && typeof param.value === 'string') {
      const lower = param.value.toLowerCase();
      if (lower === ZERO_ADDRESS || lower === DEAD_ADDRESS) {
        warnings.push({
          code: 'BURN_OR_ZERO_ADDRESS',
          severity: 'high',
          message: `Parameter "${param.name}" targets ${lower} (zero/burn address). Sent assets cannot be recovered.`,
        });
        riskLevel = 'high';
      }
    }
  }

  return {
    ok: true,
    selector,
    recognized: true,
    functionName: entry.name,
    signature: entry.signature,
    standard: entry.standard,
    byteLength,
    wordCount,
    params,
    rawWords,
    riskLevel,
    warnings,
  };
}

/** Bitcoin Script opcode table (common consensus & standard template opcodes) */
const BITCOIN_OPCODES = {
  0x00: 'OP_0',
  0x4f: 'OP_1NEGATE',
  0x51: 'OP_1',
  0x52: 'OP_2',
  0x53: 'OP_3',
  0x54: 'OP_4',
  0x55: 'OP_5',
  0x56: 'OP_6',
  0x57: 'OP_7',
  0x58: 'OP_8',
  0x59: 'OP_9',
  0x5a: 'OP_10',
  0x5b: 'OP_11',
  0x5c: 'OP_12',
  0x5d: 'OP_13',
  0x5e: 'OP_14',
  0x5f: 'OP_15',
  0x60: 'OP_16',
  0x61: 'OP_NOP',
  0x63: 'OP_IF',
  0x64: 'OP_NOTIF',
  0x67: 'OP_ELSE',
  0x68: 'OP_ENDIF',
  0x69: 'OP_VERIFY',
  0x6a: 'OP_RETURN',
  0x75: 'OP_DROP',
  0x76: 'OP_DUP',
  0x87: 'OP_EQUAL',
  0x88: 'OP_EQUALVERIFY',
  0xa6: 'OP_RIPEMD160',
  0xa7: 'OP_SHA1',
  0xa8: 'OP_SHA256',
  0xa9: 'OP_HASH160',
  0xaa: 'OP_HASH256',
  0xac: 'OP_CHECKSIG',
  0xad: 'OP_CHECKSIGVERIFY',
  0xae: 'OP_CHECKMULTISIG',
  0xaf: 'OP_CHECKMULTISIGVERIFY',
  0xb1: 'OP_CHECKLOCKTIMEVERIFY',
  0xb2: 'OP_CHECKSEQUENCEVERIFY',
  0xba: 'OP_CHECKSIGADD',
};

function bytesToPrintableAscii(bytes) {
  let out = '';
  let printableCount = 0;
  for (const b of bytes) {
    if (b >= 32 && b <= 126) {
      out += String.fromCharCode(b);
      printableCount += 1;
    } else {
      out += '·';
    }
  }
  return { text: out, printableCount, ratio: bytes.length ? printableCount / bytes.length : 0 };
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function classifyBitcoinScript(tokens) {
  if (
    tokens.length === 5 &&
    tokens[0].op === 'OP_DUP' &&
    tokens[1].op === 'OP_HASH160' &&
    tokens[2].kind === 'data' &&
    tokens[2].byteLength === 20 &&
    tokens[3].op === 'OP_EQUALVERIFY' &&
    tokens[4].op === 'OP_CHECKSIG'
  ) {
    return {
      scriptType: 'P2PKH',
      summary:
        'Pay-to-Public-Key-Hash (Legacy Bitcoin output locking funds to a 20-byte pubkey hash).',
    };
  }

  if (
    tokens.length === 3 &&
    tokens[0].op === 'OP_HASH160' &&
    tokens[1].kind === 'data' &&
    tokens[1].byteLength === 20 &&
    tokens[2].op === 'OP_EQUAL'
  ) {
    return {
      scriptType: 'P2SH',
      summary: 'Pay-to-Script-Hash (Locks funds to the 20-byte hash of a redeemScript).',
    };
  }

  if (
    tokens.length === 2 &&
    tokens[0].op === 'OP_0' &&
    tokens[1].kind === 'data' &&
    tokens[1].byteLength === 20
  ) {
    return {
      scriptType: 'P2WPKH',
      summary:
        'Native SegWit v0 Pay-to-Witness-Public-Key-Hash (bc1q..., 20-byte witness program).',
    };
  }

  if (
    tokens.length === 2 &&
    tokens[0].op === 'OP_0' &&
    tokens[1].kind === 'data' &&
    tokens[1].byteLength === 32
  ) {
    return {
      scriptType: 'P2WSH',
      summary: 'Native SegWit v0 Pay-to-Witness-Script-Hash (bc1q..., 32-byte witness program).',
    };
  }

  if (
    tokens.length === 2 &&
    tokens[0].op === 'OP_1' &&
    tokens[1].kind === 'data' &&
    tokens[1].byteLength === 32
  ) {
    return {
      scriptType: 'P2TR',
      summary: 'Taproot v1 Pay-to-Taproot (bc1p..., 32-byte x-only tweaked Schnorr public key).',
    };
  }

  if (tokens.length >= 1 && tokens[0].op === 'OP_RETURN') {
    return {
      scriptType: 'OP_RETURN',
      summary:
        'Provably unspendable OP_RETURN data-carrier output (commonly used for on-chain timestamps or notes).',
    };
  }

  if (
    tokens.length >= 4 &&
    /^OP_[1-9]|OP_1[0-6]$/.test(tokens[0].op || '') &&
    tokens[tokens.length - 1].op === 'OP_CHECKMULTISIG'
  ) {
    return {
      scriptType: 'P2MS',
      summary:
        'Bare M-of-N Multisig script requiring M valid signatures from N listed public keys.',
    };
  }

  return {
    scriptType: 'NON_STANDARD_OR_CUSTOM',
    summary: 'Custom, coinbase, or non-standard Bitcoin script sequence.',
  };
}

/**
 * Disassemble a raw hex Bitcoin script (scriptPubKey, scriptSig, or OP_RETURN)
 * into opcodes, data pushes, script template classification, and decoded ASCII payloads.
 * @param {string} rawScriptHex
 */
export function decodeBitcoinScript(rawScriptHex) {
  const hex = cleanHex(rawScriptHex);
  if (!hex) {
    return {
      ok: false,
      error: 'Invalid hex input. Provide an even-length hexadecimal Bitcoin script.',
    };
  }

  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }

  const tokens = [];
  const extractedAscii = [];
  let offset = 0;
  let truncated = false;

  while (offset < bytes.length) {
    const opcode = bytes[offset];
    offset += 1;

    if (opcode >= 0x01 && opcode <= 0x4b) {
      const len = opcode;
      const slice = bytes.slice(offset, offset + len);
      if (slice.length < len) truncated = true;
      offset += slice.length;
      const dataHex = bytesToHex(slice);
      const asciiInfo = bytesToPrintableAscii(slice);
      if (slice.length >= 4 && asciiInfo.ratio >= 0.75) {
        extractedAscii.push(asciiInfo.text);
      }
      tokens.push({
        kind: 'data',
        op: `OP_PUSHBYTES_${len}`,
        byteLength: slice.length,
        hex: dataHex,
        ascii: asciiInfo.ratio >= 0.75 ? asciiInfo.text : null,
      });
    } else if (opcode === 0x4c || opcode === 0x4d || opcode === 0x4e) {
      const sizeBytes = opcode === 0x4c ? 1 : opcode === 0x4d ? 2 : 4;
      if (offset + sizeBytes > bytes.length) {
        truncated = true;
        break;
      }
      let len = 0;
      for (let i = 0; i < sizeBytes; i += 1) {
        len += bytes[offset + i] * 256 ** i;
      }
      offset += sizeBytes;
      const slice = bytes.slice(offset, offset + len);
      if (slice.length < len) truncated = true;
      offset += slice.length;
      const dataHex = bytesToHex(slice);
      const asciiInfo = bytesToPrintableAscii(slice);
      if (slice.length >= 4 && asciiInfo.ratio >= 0.75) {
        extractedAscii.push(asciiInfo.text);
      }
      tokens.push({
        kind: 'data',
        op: opcode === 0x4c ? 'OP_PUSHDATA1' : opcode === 0x4d ? 'OP_PUSHDATA2' : 'OP_PUSHDATA4',
        byteLength: slice.length,
        hex: dataHex,
        ascii: asciiInfo.ratio >= 0.75 ? asciiInfo.text : null,
      });
    } else {
      const name =
        BITCOIN_OPCODES[opcode] || `OP_UNKNOWN_0x${opcode.toString(16).padStart(2, '0')}`;
      tokens.push({
        kind: 'opcode',
        op: name,
        opcodeHex: `0x${opcode.toString(16).padStart(2, '0')}`,
      });
    }
  }

  const { scriptType, summary } = classifyBitcoinScript(tokens);
  const asm = tokens
    .map((token) => (token.kind === 'data' ? `<${token.hex}>` : token.op))
    .join(' ');

  return {
    ok: true,
    byteLength: bytes.length,
    scriptType,
    summary,
    asm,
    tokens,
    extractedAscii,
    truncated,
  };
}

// --- BIP-173 (Bech32) & BIP-350 (Bech32m) pure checksum verifier ---
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_GENERATORS = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
const BECH32_CONST = 1;
const BECH32M_CONST = 0x2bc830a3;

function bech32Polymod(values) {
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i += 1) {
      if ((top >> i) & 1) {
        chk ^= BECH32_GENERATORS[i];
      }
    }
  }
  return chk;
}

function bech32HrpExpand(hrp) {
  const ret = [];
  for (let i = 0; i < hrp.length; i += 1) {
    ret.push(hrp.charCodeAt(i) >> 5);
  }
  ret.push(0);
  for (let i = 0; i < hrp.length; i += 1) {
    ret.push(hrp.charCodeAt(i) & 31);
  }
  return ret;
}

function convertBits(data, fromBits, toBits) {
  let acc = 0;
  let bits = 0;
  const ret = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    if (value < 0 || value >> fromBits !== 0) return null;
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >> bits) & maxv);
    }
  }
  if (bits >= fromBits || (acc << (toBits - bits)) & maxv) {
    return null;
  }
  return ret;
}

function decodeBitcoinBech32(address) {
  const hasLower = /[a-z]/.test(address);
  const hasUpper = /[A-Z]/.test(address);
  if (hasLower && hasUpper) {
    return {
      valid: false,
      reason: 'Bech32 addresses must not mix uppercase and lowercase characters.',
    };
  }
  const lower = address.toLowerCase();
  const sepIndex = lower.lastIndexOf('1');
  if (sepIndex < 1 || sepIndex + 7 > lower.length || lower.length > 90) {
    return { valid: false, reason: 'Invalid Bech32 separator position or address length.' };
  }

  const hrp = lower.slice(0, sepIndex);
  const dataPart = lower.slice(sepIndex + 1);
  const values = [];
  for (const ch of dataPart) {
    const idx = BECH32_CHARSET.indexOf(ch);
    if (idx === -1) {
      return { valid: false, reason: `Character "${ch}" is not in the Bech32 alphabet.` };
    }
    values.push(idx);
  }

  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...values]);
  const encoding =
    polymod === BECH32_CONST ? 'bech32' : polymod === BECH32M_CONST ? 'bech32m' : null;
  if (!encoding) {
    return { valid: false, reason: 'Bech32/Bech32m checksum verification failed.' };
  }

  const witnessVersion = values[0];
  const program = convertBits(values.slice(1, -6), 5, 8);
  if (!program || program.length < 2 || program.length > 40) {
    return { valid: false, reason: 'Invalid SegWit witness program length or padding.' };
  }

  if (witnessVersion === 0 && encoding !== 'bech32') {
    return { valid: false, reason: 'Witness v0 addresses must use Bech32 (BIP-173), not Bech32m.' };
  }
  if (witnessVersion >= 1 && encoding !== 'bech32m') {
    return { valid: false, reason: 'Witness v1+ (Taproot) addresses must use Bech32m (BIP-350).' };
  }
  if (witnessVersion === 0 && program.length !== 20 && program.length !== 32) {
    return {
      valid: false,
      reason: 'Witness v0 program must be 20 bytes (P2WPKH) or 32 bytes (P2WSH).',
    };
  }
  if (witnessVersion === 1 && program.length !== 32) {
    return { valid: false, reason: 'Taproot (v1) witness program must be 32 bytes.' };
  }

  const network =
    hrp === 'bc'
      ? 'bitcoin-mainnet'
      : hrp === 'tb'
        ? 'bitcoin-testnet'
        : hrp === 'bcrt'
          ? 'bitcoin-regtest'
          : 'unknown';
  let addressType = `Witness v${witnessVersion}`;
  if (witnessVersion === 0 && program.length === 20) addressType = 'P2WPKH (Native SegWit)';
  if (witnessVersion === 0 && program.length === 32) addressType = 'P2WSH (Native SegWit Script)';
  if (witnessVersion === 1 && program.length === 32) addressType = 'P2TR (Taproot)';

  return {
    valid: true,
    network,
    addressType,
    encoding,
    witnessVersion,
    witnessProgramHex: bytesToHex(program),
    witnessProgramBytes: program.length,
  };
}

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/;

/**
 * Inspect and classify a Bitcoin or Ethereum/EVM address offline.
 * Validates Bech32/Bech32m checksums for SegWit/Taproot and checks EVM format/burn risks.
 * @param {string} rawAddress
 */
export function inspectWeb3Address(rawAddress) {
  if (typeof rawAddress !== 'string' || !rawAddress.trim()) {
    return {
      ok: false,
      error: 'Address input is empty.',
    };
  }

  const address = rawAddress.trim();

  // 1. EVM address
  if (/^0x/i.test(address)) {
    const validHex = /^0x[0-9a-fA-F]{40}$/.test(address);
    if (!validHex) {
      return {
        ok: true,
        valid: false,
        ecosystem: 'evm',
        network: 'evm-compatible',
        addressType: 'Invalid EVM Address',
        warnings: [
          'An EVM address must start with 0x followed by exactly 40 hexadecimal characters (20 bytes).',
        ],
      };
    }

    const body = address.slice(2);
    const lower = address.toLowerCase();
    const hasLower = /[a-f]/.test(body);
    const hasUpper = /[A-F]/.test(body);
    const checksumFormat =
      hasLower && hasUpper
        ? 'mixed-case (EIP-55 style)'
        : hasUpper
          ? 'all-uppercase (unchecksummed)'
          : 'all-lowercase (unchecksummed)';

    const warnings = [];
    let specialRole = null;
    if (lower === ZERO_ADDRESS) {
      specialRole = 'zero-address';
      warnings.push('Zero address (0x000...000): assets sent here are permanently unrecoverable.');
    } else if (lower === DEAD_ADDRESS) {
      specialRole = 'burn-address';
      warnings.push(
        'Burn address (0x000...dEaD): conventionally used to destroy tokens irreversibly.'
      );
    } else if (!hasLower || !hasUpper) {
      warnings.push(
        'Address is single-case (no EIP-55 mixed-case checksum). Double-check every character before transferring funds.'
      );
    }

    return {
      ok: true,
      valid: true,
      ecosystem: 'evm',
      network: 'evm-compatible (Ethereum / L2s)',
      addressType: '20-byte Account / Contract Address',
      checksumFormat,
      specialRole,
      warnings,
    };
  }

  // 2. Bitcoin Bech32 / Bech32m
  if (/^(bc1|tb1|bcrt1)/i.test(address)) {
    const decoded = decodeBitcoinBech32(address);
    if (!decoded.valid) {
      return {
        ok: true,
        valid: false,
        ecosystem: 'bitcoin',
        network: 'bitcoin',
        addressType: 'Invalid Bech32/Bech32m Address',
        warnings: [decoded.reason],
      };
    }

    const warnings = [];
    if (decoded.network !== 'bitcoin-mainnet') {
      warnings.push(`Non-mainnet network (${decoded.network}): do not confuse with mainnet BTC.`);
    }

    return {
      ok: true,
      valid: true,
      ecosystem: 'bitcoin',
      network: decoded.network,
      addressType: decoded.addressType,
      encoding: decoded.encoding,
      witnessVersion: decoded.witnessVersion,
      witnessProgramHex: decoded.witnessProgramHex,
      checksumVerified: true,
      warnings,
    };
  }

  // 3. Bitcoin Base58 (Legacy P2PKH / P2SH)
  if (
    /^[13mn2]/.test(address) &&
    address.length >= 26 &&
    address.length <= 35 &&
    BASE58_REGEX.test(address)
  ) {
    const first = address[0];
    const map = {
      1: { network: 'bitcoin-mainnet', addressType: 'P2PKH (Legacy Base58)' },
      3: { network: 'bitcoin-mainnet', addressType: 'P2SH (Script / Nested SegWit)' },
      m: { network: 'bitcoin-testnet', addressType: 'P2PKH (Testnet Legacy)' },
      n: { network: 'bitcoin-testnet', addressType: 'P2PKH (Testnet Legacy)' },
      2: { network: 'bitcoin-testnet', addressType: 'P2SH (Testnet Script)' },
    };
    const info = map[first];
    const warnings = [
      'Base58 format & alphabet match; full Base58Check double-SHA256 verification should still be confirmed by your wallet before sending.',
    ];
    if (info.network !== 'bitcoin-mainnet') {
      warnings.push(`Non-mainnet network (${info.network}).`);
    }

    return {
      ok: true,
      valid: true,
      ecosystem: 'bitcoin',
      network: info.network,
      addressType: info.addressType,
      encoding: 'base58',
      checksumVerified: false,
      warnings,
    };
  }

  return {
    ok: true,
    valid: false,
    ecosystem: 'unknown',
    network: 'unknown',
    addressType: 'Unrecognized Address Format',
    warnings: [
      'Input does not match standard EVM (0x...) or Bitcoin (1..., 3..., bc1q..., bc1p..., tb1...) address formats.',
    ],
  };
}
