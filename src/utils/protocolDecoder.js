/**
 * Pure, zero-dependency, offline Web3 protocol decoding & inspection utilities.
 * Shared by both the Browser Protocol Decoder Lab and the local read-only Web3 MCP 2.0 server.
 * Never performs network requests, wallet mutations, or private key operations.
 */

const MAX_UINT256 = (1n << 256n) - 1n;
const UNLIMITED_APPROVAL_THRESHOLD = 1n << 255n;
const MAX_HEX_INPUT_CHARS = 524288;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const DEAD_ADDRESS = '0x000000000000000000000000000000000000dead';
const INVISIBLE_CODEPOINT_REGEX = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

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
  if (
    !stripped ||
    stripped.length > MAX_HEX_INPUT_CHARS ||
    stripped.length % 2 !== 0 ||
    !/^[0-9a-fA-F]+$/.test(stripped)
  ) {
    return null;
  }
  return stripped.toLowerCase();
}

function decodeAbiWord(wordHex, type) {
  if (type === 'address') {
    return {
      value: `0x${wordHex.slice(24)}`,
      dirtyPadding: wordHex.slice(0, 24) !== '000000000000000000000000',
    };
  }
  if (type === 'bool') {
    const raw = BigInt(`0x${wordHex}`);
    return {
      value: raw !== 0n,
      dirtyPadding: raw !== 0n && raw !== 1n,
    };
  }
  if (type === 'uint8') {
    const raw = BigInt(`0x${wordHex}`);
    return {
      value: raw.toString(10),
      dirtyPadding: raw > 255n,
    };
  }
  if (type === 'uint256') {
    return {
      value: BigInt(`0x${wordHex}`).toString(10),
      dirtyPadding: false,
    };
  }
  return {
    value: `0x${wordHex}`,
    dirtyPadding: false,
  };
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
    const decoded = decodeAbiWord(wordHex, paramDef.type);
    const paramOut = {
      name: paramDef.name,
      type: paramDef.type,
      value: decoded.value,
      ...(decoded.dirtyPadding ? { dirtyPadding: true } : {}),
    };
    if (decoded.dirtyPadding) {
      paramOut.label = `Non-canonical ${paramDef.type} padding`;
    } else if (paramDef.type === 'uint256') {
      const bi = BigInt(decoded.value);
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

  for (const param of params) {
    if (param.dirtyPadding) {
      warnings.push({
        code: 'NON_CANONICAL_ABI_WORD',
        severity: 'medium',
        message: `Parameter "${param.name}" (${param.type}) has non-zero upper padding bits in its 32-byte ABI word.`,
      });
      if (riskLevel === 'low') {
        riskLevel = 'medium';
      }
    }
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

function isSafeCodePoint(cp) {
  if (cp < 0x20 || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f)) return false;
  return !INVISIBLE_CODEPOINT_REGEX.test(String.fromCodePoint(cp));
}

function bytesToPrintableAscii(bytes) {
  let out = '';
  let printableCount = 0;
  let unitCount = 0;
  let i = 0;

  while (i < bytes.length) {
    const b0 = bytes[i];
    unitCount += 1;

    if (b0 < 0x80) {
      if (b0 >= 0x20 && b0 <= 0x7e) {
        out += String.fromCharCode(b0);
        printableCount += 1;
      } else {
        out += '·';
      }
      i += 1;
      continue;
    }

    let seqLen = 0;
    let minCp = 0;
    let cp = 0;
    if (b0 >= 0xc2 && b0 <= 0xdf) {
      seqLen = 2;
      minCp = 0x80;
      cp = b0 & 0x1f;
    } else if (b0 >= 0xe0 && b0 <= 0xef) {
      seqLen = 3;
      minCp = 0x800;
      cp = b0 & 0x0f;
    } else if (b0 >= 0xf0 && b0 <= 0xf4) {
      seqLen = 4;
      minCp = 0x10000;
      cp = b0 & 0x07;
    }

    if (seqLen === 0 || i + seqLen > bytes.length) {
      out += '·';
      i += 1;
      continue;
    }

    let valid = true;
    for (let k = 1; k < seqLen; k += 1) {
      const bk = bytes[i + k];
      if ((bk & 0xc0) !== 0x80) {
        valid = false;
        break;
      }
      cp = (cp << 6) | (bk & 0x3f);
    }

    if (!valid || cp < minCp || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
      out += '·';
      i += 1;
      continue;
    }

    if (isSafeCodePoint(cp)) {
      out += String.fromCodePoint(cp);
      printableCount += 1;
    } else {
      out += '·';
    }
    i += seqLen;
  }

  return { text: out, printableCount, ratio: unitCount ? printableCount / unitCount : 0 };
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const MULTISIG_OP_REGEX = /^(?:OP_[1-9]|OP_1[0-6])$/;

function classifyBitcoinScript(tokens, truncated = false) {
  if (tokens.length >= 1 && tokens[0].op === 'OP_RETURN') {
    return {
      scriptType: 'OP_RETURN',
      summary:
        'Provably unspendable OP_RETURN data-carrier output (commonly used for on-chain timestamps or notes).',
    };
  }

  if (truncated) {
    return {
      scriptType: 'NON_STANDARD_OR_CUSTOM',
      summary: 'Truncated, custom, coinbase, or non-standard Bitcoin script sequence.',
    };
  }

  if (
    tokens.length === 5 &&
    tokens[0].op === 'OP_DUP' &&
    tokens[1].op === 'OP_HASH160' &&
    tokens[2].kind === 'data' &&
    tokens[2].op === 'OP_PUSHBYTES_20' &&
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
    tokens[1].op === 'OP_PUSHBYTES_20' &&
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
    tokens[1].op === 'OP_PUSHBYTES_20' &&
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
    tokens[1].op === 'OP_PUSHBYTES_32' &&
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
    tokens[1].op === 'OP_PUSHBYTES_32' &&
    tokens[1].byteLength === 32
  ) {
    return {
      scriptType: 'P2TR',
      summary: 'Taproot v1 Pay-to-Taproot (bc1p..., 32-byte x-only tweaked Schnorr public key).',
    };
  }

  if (
    tokens.length >= 4 &&
    MULTISIG_OP_REGEX.test(tokens[0].op || '') &&
    MULTISIG_OP_REGEX.test(tokens[tokens.length - 2].op || '') &&
    tokens[tokens.length - 1].op === 'OP_CHECKMULTISIG'
  ) {
    const requiredSigs = Number(tokens[0].op.slice(3));
    const totalKeys = Number(tokens[tokens.length - 2].op.slice(3));
    const pubkeyTokens = tokens.slice(1, tokens.length - 2);
    const hasValidPubkeys =
      requiredSigs >= 1 &&
      totalKeys >= requiredSigs &&
      pubkeyTokens.length === totalKeys &&
      pubkeyTokens.every(
        (token) =>
          token.kind === 'data' &&
          ((token.op === 'OP_PUSHBYTES_33' &&
            token.byteLength === 33 &&
            /^(?:02|03)/.test(token.hex)) ||
            (token.op === 'OP_PUSHBYTES_65' &&
              token.byteLength === 65 &&
              /^(?:04|06|07)/.test(token.hex)))
      );
    if (hasValidPubkeys) {
      return {
        scriptType: 'P2MS',
        summary: `Bare ${requiredSigs}-of-${totalKeys} Multisig script requiring ${requiredSigs} valid signature(s) from ${totalKeys} listed public keys.`,
      };
    }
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
      const opName =
        opcode === 0x4c ? 'OP_PUSHDATA1' : opcode === 0x4d ? 'OP_PUSHDATA2' : 'OP_PUSHDATA4';
      const sizeBytes = opcode === 0x4c ? 1 : opcode === 0x4d ? 2 : 4;
      if (offset + sizeBytes > bytes.length) {
        truncated = true;
        tokens.push({
          kind: 'data',
          op: opName,
          byteLength: 0,
          hex: '',
          ascii: null,
          truncatedHeader: true,
        });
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
        op: opName,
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

  const { scriptType, summary } = classifyBitcoinScript(tokens, truncated);
  const asm = tokens
    .map((token) =>
      token.kind === 'data'
        ? token.truncatedHeader
          ? `${token.op}[TRUNCATED]`
          : `<${token.hex}>`
        : token.op
    )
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

const VALID_BITCOIN_BECH32_HRPS = new Set(['bc', 'tb', 'bcrt']);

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
  if (!VALID_BITCOIN_BECH32_HRPS.has(hrp)) {
    return {
      valid: false,
      reason: `Unsupported Bitcoin Bech32 HRP "${hrp}". Expected bc, tb, or bcrt.`,
    };
  }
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
  if (witnessVersion > 16) {
    return {
      valid: false,
      reason: `Invalid SegWit witness version ${witnessVersion} (must be 0–16).`,
    };
  }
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

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/;

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(input) {
  const len = input.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

function decodeBitcoinBase58Check(address) {
  let acc = 0n;
  for (const ch of address) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) {
      return { valid: false, reason: 'Address contains invalid Base58 characters.' };
    }
    acc = acc * 58n + BigInt(idx);
  }

  const bytesRev = [];
  while (acc > 0n) {
    bytesRev.push(Number(acc & 0xffn));
    acc >>= 8n;
  }

  let leadingZeros = 0;
  for (const ch of address) {
    if (ch === '1') leadingZeros += 1;
    else break;
  }

  const raw = new Uint8Array(leadingZeros + bytesRev.length);
  for (let i = 0; i < bytesRev.length; i += 1) {
    raw[leadingZeros + i] = bytesRev[bytesRev.length - 1 - i];
  }

  if (raw.length !== 25) {
    return { valid: false, reason: `Base58Check payload must be 25 bytes (got ${raw.length}).` };
  }

  const payload = raw.slice(0, 21);
  const checksum = raw.slice(21);
  const digest = sha256Bytes(sha256Bytes(payload));
  for (let i = 0; i < 4; i += 1) {
    if (checksum[i] !== digest[i]) {
      return { valid: false, reason: 'Base58Check double-SHA256 checksum verification failed.' };
    }
  }

  const versionMap = {
    0x00: { network: 'bitcoin-mainnet', addressType: 'P2PKH (Legacy Base58)' },
    0x05: { network: 'bitcoin-mainnet', addressType: 'P2SH (Script / Nested SegWit)' },
    0x6f: { network: 'bitcoin-testnet', addressType: 'P2PKH (Testnet Legacy)' },
    0xc4: { network: 'bitcoin-testnet', addressType: 'P2SH (Testnet Script)' },
  };
  const info = versionMap[raw[0]];
  if (!info) {
    return {
      valid: false,
      reason: `Unsupported Bitcoin Base58Check version byte 0x${raw[0].toString(16)}.`,
    };
  }

  return { valid: true, ...info };
}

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

  // 3. Bitcoin Base58Check (Legacy P2PKH / P2SH)
  if (
    /^[13mn2]/.test(address) &&
    address.length >= 26 &&
    address.length <= 35 &&
    BASE58_REGEX.test(address)
  ) {
    const decoded = decodeBitcoinBase58Check(address);
    if (!decoded.valid) {
      return {
        ok: true,
        valid: false,
        ecosystem: 'bitcoin',
        network: 'bitcoin',
        addressType: 'Invalid Base58Check Address',
        encoding: 'base58check',
        checksumVerified: false,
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
      encoding: 'base58check',
      checksumVerified: true,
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
