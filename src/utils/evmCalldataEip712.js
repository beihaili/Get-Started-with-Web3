/**
 * Pure, deterministic EVM ABI Calldata Builder/Decoder & EIP-712 Typed Data Hasher / Risk Analyzer.
 * Uses pure-JS Keccak-256 (src/utils/keccak256.js). Zero CDN, zero external crypto libs, zero network calls.
 */

import {
  bytesToHex,
  hexToBytes,
  inspectEip55Checksum,
  keccak256Bytes,
  keccak256Utf8,
} from './keccak256.js';

export const MAX_UINT256 = (1n << 256n) - 1n;
export const UNLIMITED_THRESHOLD = 1n << 255n;
const UNLIMITED_UINT160_THRESHOLD = 1n << 159n;
const MAX_HEX_INPUT_CHARS = 524288;
const MAX_DYNAMIC_ELEMENTS = 4096;
const MAX_ABI_DEPTH = 8;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const DEAD_ADDRESS = '0x000000000000000000000000000000000000dead';
const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });

export const KNOWN_SIGNATURES = {
  '0xa9059cbb': {
    signature: 'transfer(address,uint256)',
    namedSignature: 'transfer(address to, uint256 amount)',
    standard: 'ERC-20',
  },
  '0x095ea7b3': {
    signature: 'approve(address,uint256)',
    namedSignature: 'approve(address spender, uint256 amount)',
    standard: 'ERC-20',
  },
  '0x23b872dd': {
    signature: 'transferFrom(address,address,uint256)',
    namedSignature: 'transferFrom(address from, address to, uint256 amount)',
    standard: 'ERC-20 / ERC-721',
  },
  '0xd505accf': {
    signature: 'permit(address,address,uint256,uint256,uint8,bytes32,bytes32)',
    namedSignature:
      'permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
    standard: 'EIP-2612',
  },
  '0xa22cb465': {
    signature: 'setApprovalForAll(address,bool)',
    namedSignature: 'setApprovalForAll(address operator, bool approved)',
    standard: 'ERC-721 / ERC-1155',
  },
  '0x38ed1739': {
    signature: 'swapExactTokensForTokens(uint256,uint256,address[],address,uint256)',
    namedSignature:
      'swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
    standard: 'Uniswap V2 Router',
  },
  '0x88d695b2': {
    signature: 'batchTransfer(address[],uint256[])',
    namedSignature: 'batchTransfer(address[] recipients, uint256[] amounts)',
    standard: 'Batch ERC-20 Demo',
  },
  '0xb61d27f6': {
    signature: 'execute(address,uint256,bytes)',
    namedSignature: 'execute(address dest, uint256 value, bytes func)',
    standard: 'Smart Account',
  },
};

// ============================================================================
// ABI Type Parsing & Low-Level Encoding/Decoding
// ============================================================================

function normalizeSolidityType(rawType) {
  const t = rawType.trim().replace(/\s+/g, '');
  if (t === 'uint') return 'uint256';
  if (t === 'int') return 'int256';
  if (t.startsWith('uint[')) return `uint256${t.slice(4)}`;
  if (t.startsWith('int[')) return `int256${t.slice(3)}`;
  return t;
}

function splitTopLevelParams(paramListStr) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < paramListStr.length; i += 1) {
    const ch = paramListStr[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    if (depth < 0) return null;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (depth !== 0) return null;
  if (current.trim().length > 0) parts.push(current.trim());
  return parts;
}

function parseFixedArrayType(typeStr) {
  const len = typeStr.length;
  if (len < 4 || typeStr.charCodeAt(len - 1) !== 93 || typeStr.charCodeAt(len - 2) === 91) {
    return null;
  }
  const fixedArrMatch = typeStr.match(/^(.+)\[(\d+)\]$/);
  if (!fixedArrMatch) return null;
  return { elemType: fixedArrMatch[1], size: Number(fixedArrMatch[2]) };
}

function validateSolidityType(typeStr, depth = 0) {
  if (!typeStr || depth > MAX_ABI_DEPTH) return false;
  switch (typeStr) {
    case 'address':
    case 'bool':
    case 'string':
    case 'bytes':
    case 'uint256':
    case 'uint160':
    case 'uint128':
    case 'uint64':
    case 'uint48':
    case 'uint32':
    case 'uint16':
    case 'uint8':
    case 'int256':
    case 'bytes32':
    case 'bytes4':
      return true;
    default:
      break;
  }
  if (typeStr.endsWith('[]')) {
    return validateSolidityType(typeStr.slice(0, -2), depth + 1);
  }
  const fixedArr = parseFixedArrayType(typeStr);
  if (fixedArr) {
    return (
      fixedArr.size > 0 &&
      fixedArr.size <= 1024 &&
      validateSolidityType(fixedArr.elemType, depth + 1)
    );
  }
  const uintMatch = typeStr.match(/^uint(\d+)$/);
  if (uintMatch) {
    const bits = Number(uintMatch[1]);
    return bits >= 8 && bits <= 256 && bits % 8 === 0;
  }
  const intMatch = typeStr.match(/^int(\d+)$/);
  if (intMatch) {
    const bits = Number(intMatch[1]);
    return bits >= 8 && bits <= 256 && bits % 8 === 0;
  }
  const bytesMatch = typeStr.match(/^bytes(\d+)$/);
  if (bytesMatch) {
    const len = Number(bytesMatch[1]);
    return len >= 1 && len <= 32;
  }
  return false;
}

function isDynamicAbiType(typeStr) {
  if (typeStr === 'bytes' || typeStr === 'string' || typeStr.endsWith('[]')) {
    return true;
  }
  const fixedArr = parseFixedArrayType(typeStr);
  if (fixedArr) {
    return isDynamicAbiType(fixedArr.elemType);
  }
  return false;
}

function getStaticWordCount(typeStr) {
  const fixedArr = parseFixedArrayType(typeStr);
  if (fixedArr) {
    return fixedArr.size * getStaticWordCount(fixedArr.elemType);
  }
  return 1;
}

const PARSED_KNOWN_SIGNATURES = new Map();

function getParsedKnownSignature(selector) {
  let cached = PARSED_KNOWN_SIGNATURES.get(selector);
  if (!cached) {
    cached = parseFunctionSignature(KNOWN_SIGNATURES[selector].namedSignature);
    PARSED_KNOWN_SIGNATURES.set(selector, cached);
  }
  return cached;
}

/**
 * Parse a Solidity function signature like "transfer(address to, uint256 amount)"
 * into canonical form and compute its Keccak-256 4-byte selector.
 * @param {string} rawSignature
 */
export function parseFunctionSignature(rawSignature) {
  if (typeof rawSignature !== 'string' || !rawSignature.trim()) {
    return { ok: false, error: 'Function signature cannot be empty.' };
  }
  const trimmed = rawSignature.trim();
  const openIdx = trimmed.indexOf('(');
  const closeIdx = trimmed.lastIndexOf(')');
  if (openIdx <= 0 || closeIdx !== trimmed.length - 1 || closeIdx < openIdx + 1) {
    return {
      ok: false,
      error: 'Signature must look like functionName(type1,type2,...).',
    };
  }
  const name = trimmed.slice(0, openIdx).trim();
  if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name)) {
    return { ok: false, error: `Invalid Solidity function name "${name}".` };
  }
  const inner = trimmed.slice(openIdx + 1, closeIdx).trim();
  const rawParts = inner === '' ? [] : splitTopLevelParams(inner);
  if (rawParts === null) {
    return { ok: false, error: 'Unbalanced parentheses or brackets in function signature.' };
  }

  const params = [];
  for (let i = 0; i < rawParts.length; i += 1) {
    const part = rawParts[i];
    if (!part) {
      return { ok: false, error: `Empty parameter at index ${i}.` };
    }
    // Strip valid Solidity data-location / indexed modifiers and reject stray tokens
    const rawTokens = part.trim().split(/\s+/);
    const filteredTokens = [];
    for (let tIdx = 0; tIdx < rawTokens.length; tIdx += 1) {
      const tok = rawTokens[tIdx];
      if (tIdx > 0 && ['memory', 'calldata', 'storage', 'indexed'].includes(tok)) {
        continue;
      }
      filteredTokens.push(tok);
    }
    if (filteredTokens.length === 0 || filteredTokens.length > 2) {
      return {
        ok: false,
        error: `Malformed parameter "${part}" at index ${i} (unexpected extra tokens).`,
      };
    }
    const type = normalizeSolidityType(filteredTokens[0]);
    if (!validateSolidityType(type)) {
      return {
        ok: false,
        error: `Unsupported or invalid Solidity ABI type "${filteredTokens[0]}".`,
      };
    }
    let paramName = `arg${i}`;
    if (filteredTokens.length === 2) {
      const candidateName = filteredTokens[1];
      if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(candidateName)) {
        return {
          ok: false,
          error: `Invalid parameter name "${candidateName}" at index ${i}.`,
        };
      }
      paramName = candidateName;
    }
    params.push({ name: paramName, type });
  }

  const canonicalSignature = `${name}(${params.map((p) => p.type).join(',')})`;
  const signatureHash = keccak256Utf8(canonicalSignature);
  const selector = signatureHash.slice(0, 10);

  return {
    ok: true,
    name,
    params,
    canonicalSignature,
    signatureHash,
    selector,
  };
}

function parseBigIntInput(raw) {
  if (typeof raw === 'bigint') return raw;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) {
      throw new Error(`Invalid integer number: ${raw}`);
    }
    return BigInt(raw);
  }
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) throw new Error('Empty integer value');
    if (/^-?0x[0-9a-fA-F]+$/.test(s)) {
      return s.startsWith('-') ? -BigInt(s.slice(1)) : BigInt(s);
    }
    if (/^-?\d+$/.test(s)) {
      return BigInt(s);
    }
  }
  throw new Error(`Invalid integer value "${String(raw)}"`);
}

function encodeUint256Word(val) {
  if (val < 0n || val > MAX_UINT256) {
    throw new Error(`uint256 out of bounds [0, 2^256 - 1]: ${val.toString()}`);
  }
  return val.toString(16).padStart(64, '0');
}

function encodeStaticValue(type, rawValue) {
  if (type === 'address') {
    const s = String(rawValue ?? '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(s)) {
      throw new Error(`Invalid EVM address "${s}" (expected 0x + 40 hex chars).`);
    }
    return {
      wordHex: s.slice(2).toLowerCase().padStart(64, '0'),
      normalizedValue: s,
    };
  }

  if (type === 'bool') {
    let b;
    if (typeof rawValue === 'boolean') b = rawValue;
    else if (rawValue === 'true' || rawValue === '1' || rawValue === 1) b = true;
    else if (rawValue === 'false' || rawValue === '0' || rawValue === 0) b = false;
    else throw new Error(`Invalid bool value "${String(rawValue)}"`);
    return {
      wordHex: (b ? '1' : '0').padStart(64, '0'),
      normalizedValue: b,
    };
  }

  const uintMatch = type.match(/^uint(\d+)$/);
  if (uintMatch) {
    const bits = BigInt(Number(uintMatch[1]));
    const maxVal = (1n << bits) - 1n;
    const val = parseBigIntInput(rawValue);
    if (val < 0n || val > maxVal) {
      throw new Error(`${type} out of bounds [0, ${maxVal.toString()}]: ${val.toString()}`);
    }
    return {
      wordHex: val.toString(16).padStart(64, '0'),
      normalizedValue: val.toString(10),
      bigIntVal: val,
    };
  }

  const intMatch = type.match(/^int(\d+)$/);
  if (intMatch) {
    const bits = BigInt(Number(intMatch[1]));
    const minVal = -(1n << (bits - 1n));
    const maxVal = (1n << (bits - 1n)) - 1n;
    const val = parseBigIntInput(rawValue);
    if (val < minVal || val > maxVal) {
      throw new Error(
        `${type} out of bounds [${minVal.toString()}, ${maxVal.toString()}]: ${val.toString()}`
      );
    }
    const twoComp = val >= 0n ? val : (1n << 256n) + val;
    return {
      wordHex: twoComp.toString(16).padStart(64, '0'),
      normalizedValue: val.toString(10),
      bigIntVal: val,
    };
  }

  const bytesMatch = type.match(/^bytes(\d+)$/);
  if (bytesMatch) {
    const size = Number(bytesMatch[1]);
    const rawStr = String(rawValue ?? '').trim();
    if (!/^0x[0-9a-fA-F]*$/i.test(rawStr)) {
      throw new Error(`${type} expects a 0x-prefixed hex string of exactly ${size} byte(s).`);
    }
    const hexBytes = hexToBytes(rawStr);
    if (!hexBytes || hexBytes.length !== size) {
      throw new Error(
        `${type} expects exactly ${size} byte(s), got ${hexBytes ? hexBytes.length : 'invalid hex'}.`
      );
    }
    return {
      wordHex: bytesToHex(hexBytes).padEnd(64, '0'),
      normalizedValue: `0x${bytesToHex(hexBytes)}`,
    };
  }

  throw new Error(`Unsupported static type ${type}`);
}

function parseArrayInput(rawValue, typeLabel) {
  let items = rawValue;
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (trimmed.startsWith('[')) {
      items = JSON.parse(trimmed);
    } else {
      items = trimmed ? trimmed.split(',').map((s) => s.trim()) : [];
    }
  }
  if (!Array.isArray(items)) {
    throw new Error(`${typeLabel} expects an array or comma-separated list.`);
  }
  return items;
}

function encodeStaticAbiValue(type, rawValue, namePrefix = '', depth = 0) {
  if (depth > MAX_ABI_DEPTH) {
    throw new Error(`ABI nesting depth exceeds maximum (${MAX_ABI_DEPTH}).`);
  }
  const fixedArr = parseFixedArrayType(type);
  if (fixedArr) {
    const items = parseArrayInput(rawValue, type);
    if (items.length !== fixedArr.size) {
      throw new Error(`${type} requires exactly ${fixedArr.size} element(s).`);
    }
    const words = [];
    const normArr = [];
    for (let k = 0; k < fixedArr.size; k += 1) {
      const subName = `${namePrefix}[${k}]`;
      const enc = encodeStaticAbiValue(fixedArr.elemType, items[k], subName, depth + 1);
      normArr.push(enc.normalizedValue);
      words.push(...enc.words);
    }
    return { words, normalizedValue: normArr };
  }
  const enc = encodeStaticValue(type, rawValue);
  return {
    words: [
      {
        role: 'static',
        paramName: namePrefix,
        paramType: type,
        wordHex: enc.wordHex,
        display: namePrefix.includes('[')
          ? `${namePrefix.slice(namePrefix.indexOf('['))} ${String(enc.normalizedValue)}`
          : String(enc.normalizedValue),
      },
    ],
    normalizedValue: enc.normalizedValue,
    bigIntVal: enc.bigIntVal,
  };
}

function encodeDynamicValue(type, rawValue, depth = 0) {
  if (depth > MAX_ABI_DEPTH) {
    throw new Error(`ABI nesting depth exceeds maximum (${MAX_ABI_DEPTH}).`);
  }
  if (type === 'string') {
    const text = String(rawValue ?? '');
    const bytes = UTF8_ENCODER.encode(text);
    const lenWord = encodeUint256Word(BigInt(bytes.length));
    const paddedBytesLen = Math.ceil(bytes.length / 32) * 32;
    const dataHex = bytesToHex(bytes).padEnd(paddedBytesLen * 2, '0');
    const words = [{ role: 'tail-length', wordHex: lenWord, display: `length = ${bytes.length}` }];
    for (let i = 0; i < paddedBytesLen; i += 32) {
      const sliceHex = dataHex.slice(i * 2, (i + 32) * 2);
      words.push({
        role: 'tail-data',
        wordHex: sliceHex,
        display:
          i === 0 ? `"${text.slice(0, 32)}${text.length > 32 ? '...' : ''}"` : 'utf8 continuation',
      });
    }
    return { words, normalizedValue: text };
  }

  if (type === 'bytes') {
    const bytes = hexToBytes(String(rawValue ?? '0x'));
    if (!bytes) {
      throw new Error('Dynamic bytes argument must be valid even-length hex.');
    }
    const lenWord = encodeUint256Word(BigInt(bytes.length));
    const paddedBytesLen = Math.ceil(bytes.length / 32) * 32;
    const dataHex = bytesToHex(bytes).padEnd(paddedBytesLen * 2, '0');
    const words = [{ role: 'tail-length', wordHex: lenWord, display: `length = ${bytes.length}B` }];
    for (let i = 0; i < paddedBytesLen; i += 32) {
      const sliceHex = dataHex.slice(i * 2, (i + 32) * 2);
      words.push({
        role: 'tail-data',
        wordHex: sliceHex,
        display: `0x${sliceHex.slice(0, 16)}...`,
      });
    }
    return { words, normalizedValue: `0x${bytesToHex(bytes)}` };
  }

  // Fixed-size array of dynamic elements (e.g. bytes[2], string[2], uint256[][2])
  const fixedArr = parseFixedArrayType(type);
  if (fixedArr && isDynamicAbiType(fixedArr.elemType)) {
    const items = parseArrayInput(rawValue, type);
    if (items.length !== fixedArr.size) {
      throw new Error(`${type} requires exactly ${fixedArr.size} element(s).`);
    }
    const tailEntries = [];
    const norm = [];
    let runningOffset = items.length * 32;
    const headOffsetWords = [];
    for (let i = 0; i < items.length; i += 1) {
      const enc = encodeDynamicValue(fixedArr.elemType, items[i], depth + 1);
      norm.push(enc.normalizedValue);
      headOffsetWords.push({
        role: 'head-offset',
        wordHex: encodeUint256Word(BigInt(runningOffset)),
        display: `[${i}] offset -> 0x${runningOffset.toString(16)}`,
      });
      runningOffset += enc.words.length * 32;
      tailEntries.push(...enc.words);
    }
    return { words: [...headOffsetWords, ...tailEntries], normalizedValue: norm };
  }

  if (type.endsWith('[]')) {
    const elemType = type.slice(0, -2);
    const items = parseArrayInput(rawValue, type);
    if (items.length > MAX_DYNAMIC_ELEMENTS) {
      throw new Error(`Array exceeds max ${MAX_DYNAMIC_ELEMENTS} elements.`);
    }
    const words = [
      {
        role: 'tail-length',
        wordHex: encodeUint256Word(BigInt(items.length)),
        display: `array length = ${items.length}`,
      },
    ];
    if (!isDynamicAbiType(elemType)) {
      const norm = [];
      for (let i = 0; i < items.length; i += 1) {
        const enc = encodeStaticAbiValue(elemType, items[i], `[${i}]`, depth + 1);
        norm.push(enc.normalizedValue);
        for (const w of enc.words) {
          words.push({
            role: 'tail-element',
            wordHex: w.wordHex,
            display: w.display,
          });
        }
      }
      return { words, normalizedValue: norm };
    }
    // Dynamic element arrays (e.g. bytes[], string[], uint256[][])
    const tailEntries = [];
    const norm = [];
    let runningOffset = items.length * 32;
    const headOffsetWords = [];
    for (let i = 0; i < items.length; i += 1) {
      const enc = encodeDynamicValue(elemType, items[i], depth + 1);
      norm.push(enc.normalizedValue);
      headOffsetWords.push({
        role: 'tail-element',
        wordHex: encodeUint256Word(BigInt(runningOffset)),
        display: `[${i}] offset -> 0x${runningOffset.toString(16)}`,
      });
      runningOffset += enc.words.length * 32;
      tailEntries.push(...enc.words);
    }
    words.push(...headOffsetWords, ...tailEntries);
    return { words, normalizedValue: norm };
  }

  throw new Error(`Unsupported dynamic ABI type "${type}".`);
}

/**
 * Encode EVM calldata from a Solidity signature and argument array, returning
 * full 4-byte Keccak-256 selector, 32-byte word breakdown, and risk warnings.
 * @param {{ signature: string, args: any[] }} input
 */
export function buildEvmCalldata({ signature, args = [] } = {}) {
  const parsed = parseFunctionSignature(signature);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  if (!Array.isArray(args) || args.length !== parsed.params.length) {
    return {
      ok: false,
      error: `Expected ${parsed.params.length} argument(s) for ${parsed.canonicalSignature}, got ${Array.isArray(args) ? args.length : 0}.`,
    };
  }

  try {
    const headEntries = [];
    const tailBlocks = [];
    const normalizedParams = [];
    const headWordCount = parsed.params.reduce(
      (sum, p) => sum + (isDynamicAbiType(p.type) ? 1 : getStaticWordCount(p.type)),
      0
    );
    let tailByteOffset = headWordCount * 32;

    for (let i = 0; i < parsed.params.length; i += 1) {
      const paramDef = parsed.params[i];
      const rawVal = args[i];

      if (isDynamicAbiType(paramDef.type)) {
        const enc = encodeDynamicValue(paramDef.type, rawVal);
        const offsetByte = tailByteOffset;
        headEntries.push({
          role: 'head-offset',
          paramName: paramDef.name,
          paramType: paramDef.type,
          wordHex: encodeUint256Word(BigInt(offsetByte)),
          display: `offset -> 0x${offsetByte.toString(16)} (${offsetByte}B)`,
        });
        tailBlocks.push({
          paramName: paramDef.name,
          paramType: paramDef.type,
          words: enc.words,
        });
        tailByteOffset += enc.words.length * 32;
        normalizedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: enc.normalizedValue,
        });
      } else {
        const enc = encodeStaticAbiValue(paramDef.type, rawVal, paramDef.name, 0);
        headEntries.push(...enc.words);
        normalizedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: enc.normalizedValue,
          ...(enc.bigIntVal !== undefined ? { bigIntVal: enc.bigIntVal } : {}),
        });
      }
    }

    const words = [];
    let wordIdx = 0;
    let calldata = parsed.selector;
    for (const h of headEntries) {
      calldata += h.wordHex;
      words.push({
        index: wordIdx,
        byteOffset: 4 + wordIdx * 32,
        argOffset: wordIdx * 32,
        role: h.role,
        paramName: h.paramName,
        paramType: h.paramType,
        wordHex: `0x${h.wordHex}`,
        display: h.display,
      });
      wordIdx += 1;
    }
    for (const tb of tailBlocks) {
      for (const tw of tb.words) {
        calldata += tw.wordHex;
        words.push({
          index: wordIdx,
          byteOffset: 4 + wordIdx * 32,
          argOffset: wordIdx * 32,
          role: tw.role,
          paramName: tb.paramName,
          paramType: tb.paramType,
          wordHex: `0x${tw.wordHex}`,
          display: tw.display,
        });
        wordIdx += 1;
      }
    }

    const risk = analyzeCalldataRisks(parsed.name, normalizedParams, []);

    return {
      ok: true,
      selector: parsed.selector,
      signatureHash: parsed.signatureHash,
      canonicalSignature: parsed.canonicalSignature,
      functionName: parsed.name,
      calldata,
      byteLength: (calldata.length - 2) / 2,
      words,
      params: normalizedParams.map(({ bigIntVal: _b, ...rest }) => rest),
      ...risk,
    };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function decodeStaticWord(wordHex, type) {
  if (type === 'address') {
    const dirtyPadding = !wordHex.startsWith('000000000000000000000000');
    return { value: `0x${wordHex.slice(24)}`, dirtyPadding };
  }
  if (type === 'bool') {
    const raw = BigInt(`0x${wordHex}`);
    return { value: raw !== 0n, dirtyPadding: raw !== 0n && raw !== 1n };
  }
  const uintMatch = type.match(/^uint(\d+)$/);
  if (uintMatch) {
    const bits = BigInt(Number(uintMatch[1]));
    const maxVal = (1n << bits) - 1n;
    const raw = BigInt(`0x${wordHex}`);
    return {
      value: raw.toString(10),
      bigIntVal: raw,
      dirtyPadding: raw > maxVal,
    };
  }
  const intMatch = type.match(/^int(\d+)$/);
  if (intMatch) {
    const bits = Number(intMatch[1]);
    const raw = BigInt(`0x${wordHex}`);
    const signBit = 1n << 255n;
    const signed = raw & signBit ? raw - (1n << 256n) : raw;
    const minVal = -(1n << BigInt(bits - 1));
    const maxVal = (1n << BigInt(bits - 1)) - 1n;
    return {
      value: signed.toString(10),
      bigIntVal: signed,
      dirtyPadding: signed < minVal || signed > maxVal,
    };
  }
  const bytesMatch = type.match(/^bytes(\d+)$/);
  if (bytesMatch) {
    const size = Number(bytesMatch[1]);
    const suffix = wordHex.slice(size * 2);
    const dirtyPadding = size < 32 && !/^0*$/.test(suffix);
    return {
      value: `0x${wordHex.slice(0, size * 2)}`,
      dirtyPadding,
    };
  }
  return { value: `0x${wordHex}`, dirtyPadding: false };
}

function decodeStaticRegion(
  payloadHex,
  words,
  startWordIdx,
  type,
  paramName,
  roleOverride = null,
  depth = 0
) {
  if (depth > MAX_ABI_DEPTH) {
    return { value: null, dirtyPadding: false };
  }
  const fixedArr = parseFixedArrayType(type);
  if (fixedArr) {
    const elemWords = getStaticWordCount(fixedArr.elemType);
    const arrVals = [];
    let anyDirty = false;
    for (let k = 0; k < fixedArr.size; k += 1) {
      const sub = decodeStaticRegion(
        payloadHex,
        words,
        startWordIdx + k * elemWords,
        fixedArr.elemType,
        `${paramName}[${k}]`,
        roleOverride,
        depth + 1
      );
      arrVals.push(sub.value);
      if (sub.dirtyPadding) anyDirty = true;
    }
    return { value: arrVals, dirtyPadding: anyDirty };
  }
  const slotHex = payloadHex.slice(startWordIdx * 64, (startWordIdx + 1) * 64);
  const dec = decodeStaticWord(slotHex, type);
  if (startWordIdx < words.length) {
    words[startWordIdx].role = roleOverride || 'static';
    words[startWordIdx].paramName = paramName;
    words[startWordIdx].paramType = type;
    words[startWordIdx].display = paramName.includes('[')
      ? `${paramName.slice(paramName.indexOf('['))} ${String(dec.value)}`
      : String(dec.value);
  }
  return dec;
}

function decodeDynamicRegion({
  payloadHex,
  payloadBytes,
  words,
  baseByteOffset,
  relOffsetBig,
  minRelOffsetBytes,
  type,
  paramName,
  extraWarnings,
  usedDynamicRanges,
  depth = 0,
}) {
  if (depth > MAX_ABI_DEPTH) {
    extraWarnings.push({
      code: 'INVALID_DYNAMIC_OFFSET',
      severity: 'high',
      message: `Dynamic parameter "${paramName}" exceeds maximum ABI recursion depth (${MAX_ABI_DEPTH}).`,
    });
    return { ok: false, value: null };
  }

  if (relOffsetBig < BigInt(minRelOffsetBytes)) {
    extraWarnings.push({
      code: 'INVALID_DYNAMIC_OFFSET',
      severity: 'high',
      message: `Dynamic parameter "${paramName}" offset (${relOffsetBig.toString()}) points inside the ABI head (< ${minRelOffsetBytes} bytes).`,
    });
    return { ok: false, value: null };
  }

  const absOffsetBig = BigInt(baseByteOffset) + relOffsetBig;
  if (relOffsetBig % 32n !== 0n || absOffsetBig + 32n > BigInt(payloadBytes)) {
    extraWarnings.push({
      code: 'INVALID_DYNAMIC_OFFSET',
      severity: 'high',
      message: `Dynamic parameter "${paramName}" offset (${relOffsetBig.toString()}) is unaligned or out of bounds (payload ${payloadBytes} bytes).`,
    });
    return { ok: false, value: null };
  }

  const absOffsetNum = Number(absOffsetBig);
  const startWordIdx = absOffsetNum / 32;

  const recordRange = (start, end) => {
    const overlaps = usedDynamicRanges.some(([s, e]) => start < e && end > s);
    if (overlaps) {
      extraWarnings.push({
        code: 'OVERLAPPING_DYNAMIC_OFFSET',
        severity: 'high',
        message: `Dynamic parameter "${paramName}" overlaps another dynamic tail region (ABI aliasing risk).`,
      });
    }
    usedDynamicRanges.push([start, end]);
  };

  if (type === 'string' || type === 'bytes') {
    const lenWordHex = payloadHex.slice(startWordIdx * 64, (startWordIdx + 1) * 64);
    const lenBig = BigInt(`0x${lenWordHex}`);
    const dataWordsNeededBig = (lenBig + 31n) / 32n;
    const totalTailBytesBig = 32n + dataWordsNeededBig * 32n;

    if (absOffsetBig + totalTailBytesBig > BigInt(payloadBytes)) {
      extraWarnings.push({
        code: 'TRUNCATED_DYNAMIC_DATA',
        severity: 'high',
        message: `Dynamic parameter "${paramName}" length (${lenBig.toString()}) extends past calldata end (${payloadBytes} bytes).`,
      });
      return { ok: false, value: null };
    }

    const dataWordsNeeded = Number(dataWordsNeededBig);
    const lenNum = Number(lenBig);
    recordRange(absOffsetNum, absOffsetNum + Number(totalTailBytesBig));

    if (startWordIdx < words.length) {
      words[startWordIdx].role = 'tail-length';
      words[startWordIdx].paramName = paramName;
      words[startWordIdx].paramType = type;
      words[startWordIdx].display = `length = ${lenNum}`;
    }

    const rawSliceStart = (startWordIdx + 1) * 64;
    const rawSliceHex = payloadHex.slice(rawSliceStart, rawSliceStart + lenNum * 2);
    const trailingPaddingHex = payloadHex.slice(
      rawSliceStart + lenNum * 2,
      rawSliceStart + dataWordsNeeded * 64
    );
    if (trailingPaddingHex && !/^0*$/.test(trailingPaddingHex)) {
      extraWarnings.push({
        code: 'NON_CANONICAL_ABI_WORD',
        severity: 'medium',
        message: `Dynamic ${type} "${paramName}" contains non-zero trailing padding bytes.`,
      });
    }

    const bytesVal = hexToBytes(rawSliceHex) || new Uint8Array(0);
    const decodedVal = type === 'string' ? UTF8_DECODER.decode(bytesVal) : `0x${rawSliceHex}`;
    for (let k = 0; k < dataWordsNeeded; k += 1) {
      const wIdx = startWordIdx + 1 + k;
      if (wIdx < words.length) {
        words[wIdx].role = 'tail-data';
        words[wIdx].paramName = paramName;
        words[wIdx].paramType = type;
        words[wIdx].display =
          type === 'string' && k === 0 ? `"${decodedVal.slice(0, 32)}"` : `data[${k}]`;
      }
    }
    return { ok: true, value: decodedVal };
  }

  // Fixed-size array of dynamic elements (e.g. bytes[2], string[2], uint256[][2])
  const fixedArr = parseFixedArrayType(type);
  if (fixedArr && isDynamicAbiType(fixedArr.elemType)) {
    const headBytesBig = BigInt(fixedArr.size) * 32n;
    if (absOffsetBig + headBytesBig > BigInt(payloadBytes)) {
      extraWarnings.push({
        code: 'TRUNCATED_DYNAMIC_DATA',
        severity: 'high',
        message: `Fixed dynamic array "${paramName}" (${type}) header extends past calldata end (${payloadBytes} bytes).`,
      });
      return { ok: false, value: null };
    }
    recordRange(absOffsetNum, absOffsetNum + Number(headBytesBig));
    const arrValues = [];
    let allOk = true;
    for (let k = 0; k < fixedArr.size; k += 1) {
      const elemSlotIdx = startWordIdx + k;
      const elemOffsetHex = payloadHex.slice(elemSlotIdx * 64, (elemSlotIdx + 1) * 64);
      const elemOffsetBig = BigInt(`0x${elemOffsetHex}`);
      if (elemSlotIdx < words.length) {
        words[elemSlotIdx].role = 'head-offset';
        words[elemSlotIdx].paramName = `${paramName}[${k}]`;
        words[elemSlotIdx].paramType = fixedArr.elemType;
        words[elemSlotIdx].display =
          BigInt(absOffsetNum) + elemOffsetBig <= BigInt(payloadBytes)
            ? `[${k}] offset -> 0x${elemOffsetBig.toString(16)}`
            : `INVALID OFFSET 0x${elemOffsetBig.toString(16)}`;
      }
      const sub = decodeDynamicRegion({
        payloadHex,
        payloadBytes,
        words,
        baseByteOffset: absOffsetNum,
        relOffsetBig: elemOffsetBig,
        minRelOffsetBytes: fixedArr.size * 32,
        type: fixedArr.elemType,
        paramName: `${paramName}[${k}]`,
        extraWarnings,
        usedDynamicRanges,
        depth: depth + 1,
      });
      if (!sub.ok) allOk = false;
      arrValues.push(sub.value);
    }
    return { ok: allOk, value: arrValues };
  }

  if (type.endsWith('[]')) {
    const elemType = type.slice(0, -2);
    const lenWordHex = payloadHex.slice(startWordIdx * 64, (startWordIdx + 1) * 64);
    const lenBig = BigInt(`0x${lenWordHex}`);

    if (lenBig > BigInt(MAX_DYNAMIC_ELEMENTS)) {
      extraWarnings.push({
        code: 'INVALID_DYNAMIC_LENGTH',
        severity: 'high',
        message: `Array "${paramName}" declares ${lenBig.toString()} elements (exceeds safe decoder cap ${MAX_DYNAMIC_ELEMENTS}).`,
      });
      return { ok: false, value: null };
    }

    const lenNum = Number(lenBig);
    if (!isDynamicAbiType(elemType)) {
      const elemWords = getStaticWordCount(elemType);
      const totalTailBytesBig = 32n + lenBig * BigInt(elemWords) * 32n;
      if (absOffsetBig + totalTailBytesBig > BigInt(payloadBytes)) {
        extraWarnings.push({
          code: 'TRUNCATED_DYNAMIC_DATA',
          severity: 'high',
          message: `Dynamic parameter "${paramName}" length (${lenBig.toString()}) extends past calldata end (${payloadBytes} bytes).`,
        });
        return { ok: false, value: null };
      }

      recordRange(absOffsetNum, absOffsetNum + Number(totalTailBytesBig));
      if (startWordIdx < words.length) {
        words[startWordIdx].role = 'tail-length';
        words[startWordIdx].paramName = paramName;
        words[startWordIdx].paramType = type;
        words[startWordIdx].display = `length = ${lenNum}`;
      }

      const arrValues = [];
      for (let k = 0; k < lenNum; k += 1) {
        const dec = decodeStaticRegion(
          payloadHex,
          words,
          startWordIdx + 1 + k * elemWords,
          elemType,
          `${paramName}[${k}]`,
          'tail-element',
          depth + 1
        );
        arrValues.push(dec.value);
        if (dec.dirtyPadding) {
          extraWarnings.push({
            code: 'NON_CANONICAL_ABI_WORD',
            severity: 'medium',
            message: `Array "${paramName}[${k}]" (${elemType}) has dirty non-zero padding bits.`,
          });
        }
      }
      return { ok: true, value: arrValues };
    }

    // Dynamic element array (e.g. bytes[], string[], uint256[][])
    const offsetTableBytesBig = 32n + lenBig * 32n;
    if (absOffsetBig + offsetTableBytesBig > BigInt(payloadBytes)) {
      extraWarnings.push({
        code: 'TRUNCATED_DYNAMIC_DATA',
        severity: 'high',
        message: `Dynamic array "${paramName}" (${type}) offset table extends past calldata end (${payloadBytes} bytes).`,
      });
      return { ok: false, value: null };
    }

    recordRange(absOffsetNum, absOffsetNum + Number(offsetTableBytesBig));
    if (startWordIdx < words.length) {
      words[startWordIdx].role = 'tail-length';
      words[startWordIdx].paramName = paramName;
      words[startWordIdx].paramType = type;
      words[startWordIdx].display = `length = ${lenNum}`;
    }

    const elemBaseByteOffset = absOffsetNum + 32;
    const arrItems = [];
    let allOk = true;
    for (let k = 0; k < lenNum; k += 1) {
      const elemSlotIdx = startWordIdx + 1 + k;
      const elemOffsetHex = payloadHex.slice(elemSlotIdx * 64, (elemSlotIdx + 1) * 64);
      const elemOffsetBig = BigInt(`0x${elemOffsetHex}`);
      if (elemSlotIdx < words.length) {
        words[elemSlotIdx].role = 'tail-element';
        words[elemSlotIdx].paramName = `${paramName}[${k}]`;
        words[elemSlotIdx].paramType = elemType;
        words[elemSlotIdx].display =
          BigInt(elemBaseByteOffset) + elemOffsetBig <= BigInt(payloadBytes)
            ? `[${k}] offset -> 0x${elemOffsetBig.toString(16)}`
            : `INVALID OFFSET 0x${elemOffsetBig.toString(16)}`;
      }
      const sub = decodeDynamicRegion({
        payloadHex,
        payloadBytes,
        words,
        baseByteOffset: elemBaseByteOffset,
        relOffsetBig: elemOffsetBig,
        minRelOffsetBytes: lenNum * 32,
        type: elemType,
        paramName: `${paramName}[${k}]`,
        extraWarnings,
        usedDynamicRanges,
        depth: depth + 1,
      });
      if (!sub.ok) allOk = false;
      arrItems.push(sub.value);
    }
    return { ok: allOk, value: arrItems };
  }

  return { ok: false, value: null };
}

/**
 * Decode raw EVM calldata with an optional custom Solidity signature (falls back to KNOWN_SIGNATURES).
 * Performs strict bounds checks on dynamic ABI offsets and flags dirty padding + phishing risks.
 * @param {string} rawCalldata
 * @param {string} [customSignature]
 */
export function decodeEvmCalldataAdvanced(rawCalldata, customSignature = '') {
  if (typeof rawCalldata !== 'string' || rawCalldata.length > MAX_HEX_INPUT_CHARS * 2) {
    return { ok: false, error: 'Invalid or oversized calldata input.' };
  }
  const stripped = rawCalldata.trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (
    !stripped ||
    stripped.length > MAX_HEX_INPUT_CHARS ||
    stripped.length % 2 !== 0 ||
    !/^[0-9a-fA-F]+$/.test(stripped)
  ) {
    return { ok: false, error: 'Calldata must be an even-length hexadecimal string.' };
  }
  if (stripped.length < 8) {
    return {
      ok: false,
      error: 'Calldata must be at least 4 bytes (8 hex chars) for a function selector.',
    };
  }

  const lowerHex = stripped.toLowerCase();
  const selector = `0x${lowerHex.slice(0, 8)}`;
  const payloadHex = lowerHex.slice(8);
  const payloadBytes = payloadHex.length / 2;
  const wordCount = Math.floor(payloadBytes / 32);
  const remainderBytes = payloadBytes % 32;

  const words = [];
  for (let i = 0; i < wordCount; i += 1) {
    const wordHex = `0x${payloadHex.slice(i * 64, (i + 1) * 64)}`;
    words.push({
      index: i,
      byteOffset: 4 + i * 32,
      argOffset: i * 32,
      role: 'raw',
      paramName: `word[${i}]`,
      paramType: 'bytes32',
      wordHex,
      display: wordHex,
    });
  }

  const extraWarnings = [];
  if (remainderBytes > 0) {
    extraWarnings.push({
      code: 'UNALIGNED_WORDS',
      severity: 'medium',
      message: `Payload has ${remainderBytes} trailing byte(s) not aligned to 32-byte ABI words.`,
    });
  }

  let parsedSig = null;
  let standard = null;
  if (customSignature && customSignature.trim()) {
    const sigRes = parseFunctionSignature(customSignature);
    if (!sigRes.ok) {
      return { ok: false, error: `Invalid ABI signature: ${sigRes.error}` };
    }
    parsedSig = sigRes;
    if (sigRes.selector !== selector) {
      extraWarnings.push({
        code: 'SELECTOR_MISMATCH',
        severity: 'high',
        message: `Calldata selector ${selector} does not match signature "${sigRes.canonicalSignature}" (expected ${sigRes.selector}).`,
      });
    }
  } else if (Object.hasOwn(KNOWN_SIGNATURES, selector)) {
    parsedSig = getParsedKnownSignature(selector);
    standard = KNOWN_SIGNATURES[selector].standard;
  }

  if (!parsedSig || !parsedSig.ok) {
    extraWarnings.push({
      code: 'UNKNOWN_SELECTOR',
      severity: 'medium',
      message: `Selector ${selector} is unrecognized. Provide a function signature or verify the contract ABI before signing.`,
    });
    return {
      ok: true,
      recognized: false,
      selector,
      canonicalSignature: null,
      signatureHash: null,
      standard: null,
      byteLength: lowerHex.length / 2,
      params: [],
      words,
      riskLevel: 'medium',
      warnings: extraWarnings,
    };
  }

  const headWordCount = parsedSig.params.reduce(
    (sum, p) => sum + (isDynamicAbiType(p.type) ? 1 : getStaticWordCount(p.type)),
    0
  );
  const headSizeBytes = headWordCount * 32;
  const decodedParams = [];
  const usedDynamicRanges = [];
  let headCursor = 0;

  for (let i = 0; i < parsedSig.params.length; i += 1) {
    const paramDef = parsedSig.params[i];
    const slotSpan = isDynamicAbiType(paramDef.type) ? 1 : getStaticWordCount(paramDef.type);
    if (headCursor + slotSpan > wordCount) {
      extraWarnings.push({
        code: 'TRUNCATED_ARGS',
        severity: 'medium',
        message: `Missing ABI word ${headCursor} for parameter "${paramDef.name}" (${paramDef.type}).`,
      });
      decodedParams.push({
        name: paramDef.name,
        type: paramDef.type,
        value: null,
        missing: true,
      });
      headCursor += slotSpan;
      continue;
    }

    const headWordHex = payloadHex.slice(headCursor * 64, (headCursor + 1) * 64);

    if (!isDynamicAbiType(paramDef.type)) {
      const dec = decodeStaticRegion(payloadHex, words, headCursor, paramDef.type, paramDef.name);
      if (dec.dirtyPadding) {
        extraWarnings.push({
          code: 'NON_CANONICAL_ABI_WORD',
          severity: 'medium',
          message: `Parameter "${paramDef.name}" (${paramDef.type}) has dirty non-zero padding bits.`,
        });
      }
      decodedParams.push({
        name: paramDef.name,
        type: paramDef.type,
        value: dec.value,
        ...(dec.bigIntVal !== undefined ? { bigIntVal: dec.bigIntVal } : {}),
        ...(dec.dirtyPadding ? { dirtyPadding: true } : {}),
      });
      headCursor += slotSpan;
    } else {
      const offsetWordIdx = headCursor;
      headCursor += 1;
      const offsetBig = BigInt(`0x${headWordHex}`);
      words[offsetWordIdx].role = 'head-offset';
      words[offsetWordIdx].paramName = paramDef.name;
      words[offsetWordIdx].paramType = paramDef.type;
      words[offsetWordIdx].display =
        offsetBig <= BigInt(payloadBytes)
          ? `offset -> 0x${offsetBig.toString(16)} (${offsetBig.toString(10)}B)`
          : `INVALID OFFSET 0x${offsetBig.toString(16)}`;

      const dynRes = decodeDynamicRegion({
        payloadHex,
        payloadBytes,
        words,
        baseByteOffset: 0,
        relOffsetBig: offsetBig,
        minRelOffsetBytes: headSizeBytes,
        type: paramDef.type,
        paramName: paramDef.name,
        extraWarnings,
        usedDynamicRanges,
        depth: 0,
      });

      decodedParams.push({
        name: paramDef.name,
        type: paramDef.type,
        value: dynRes.value,
        ...(!dynRes.ok ? { invalidOffset: true } : {}),
      });
    }
  }

  const risk = analyzeCalldataRisks(parsedSig.name, decodedParams, extraWarnings);

  return {
    ok: true,
    recognized: true,
    selector,
    canonicalSignature: parsedSig.canonicalSignature,
    signatureHash: parsedSig.signatureHash,
    standard,
    functionName: parsedSig.name,
    byteLength: lowerHex.length / 2,
    params: decodedParams.map(({ bigIntVal: _b, ...rest }) => rest),
    words,
    ...risk,
  };
}

function analyzeCalldataRisks(functionName, params, existingWarnings = []) {
  const warnings = [...existingWarnings];

  if (
    functionName === 'approve' ||
    functionName === 'increaseAllowance' ||
    functionName === 'permit'
  ) {
    const amountParam =
      params.find((p) => p.name === 'amount' || p.name === 'value' || p.name === 'addedValue') ||
      (functionName === 'permit' && params[2]?.type === 'uint256' ? params[2] : null) ||
      params.find((p) => p.type === 'uint256');
    if (amountParam?.bigIntVal !== undefined) {
      if (amountParam.bigIntVal >= UNLIMITED_THRESHOLD) {
        warnings.push({
          code: 'UNLIMITED_APPROVAL',
          severity: 'high',
          message:
            'Unlimited token allowance (>= 2^255 / MAX_UINT256). A malicious or compromised spender can drain your entire token balance.',
        });
      } else if (amountParam.bigIntVal === 0n && functionName !== 'increaseAllowance') {
        warnings.push({
          code: 'APPROVAL_REVOKE',
          severity: 'low',
          message: 'Allowance is 0 — this revokes existing spender approval.',
        });
      }
    }
    if (functionName === 'permit') {
      const deadlineParam =
        params.find((p) => p.name === 'deadline' || p.name === 'expiry') ||
        (params[3]?.type === 'uint256' ? params[3] : null);
      if (deadlineParam?.bigIntVal !== undefined && deadlineParam.bigIntVal >= 2_000_000_000n) {
        warnings.push({
          code: 'INFINITE_OR_LONG_DEADLINE',
          severity: 'high',
          message:
            'Permit deadline is far in the future (>= year 2033 / MAX_UINT256), leaving the signature valid indefinitely.',
        });
      }
    }
  }

  if (functionName === 'execute') {
    const innerBytes = params.find((p) => p.type === 'bytes' && typeof p.value === 'string');
    if (innerBytes && innerBytes.value.length >= 10) {
      const innerSel = innerBytes.value.slice(0, 10).toLowerCase();
      if (['0x095ea7b3', '0xa22cb465', '0xd505accf'].includes(innerSel)) {
        warnings.push({
          code: 'NESTED_HIGH_RISK_CALL',
          severity: 'high',
          message: `execute() embeds a high-risk inner approval/permit selector (${innerSel}). Inspect inner calldata carefully.`,
        });
      }
    }
  }

  if (functionName === 'setApprovalForAll') {
    const approved = params.find((p) => p.type === 'bool');
    if (approved?.value === true) {
      warnings.push({
        code: 'OPERATOR_APPROVAL_ALL',
        severity: 'high',
        message:
          'setApprovalForAll(operator, true) grants full transfer permission over every NFT in this collection.',
      });
    }
  }

  const checkAddressValue = (val, label) => {
    if (typeof val !== 'string') return;
    const lower = val.toLowerCase();
    if (lower === ZERO_ADDRESS || lower === DEAD_ADDRESS) {
      warnings.push({
        code: 'BURN_OR_ZERO_ADDRESS',
        severity: 'high',
        message: `Parameter "${label}" targets ${lower} (zero/burn address). Funds sent there are permanently lost.`,
      });
    } else {
      const chk = inspectEip55Checksum(val);
      if (chk.isMixedCase && !chk.checksumValid) {
        warnings.push({
          code: 'EIP55_CHECKSUM_MISMATCH',
          severity: 'high',
          message: `Parameter "${label}" fails EIP-55 mixed-case checksum (possible address poisoning!). Expected ${chk.expectedChecksum}.`,
        });
      }
    }
  };

  const inspectAddressArray = (val, label) => {
    if (Array.isArray(val)) {
      val.forEach((item, idx) => inspectAddressArray(item, `${label}[${idx}]`));
    } else {
      checkAddressValue(val, label);
    }
  };

  for (const p of params) {
    if (p.type === 'address') {
      checkAddressValue(p.value, p.name);
    } else if (getBaseTypeName(p.type) === 'address') {
      inspectAddressArray(p.value, p.name);
    }
  }

  let riskLevel = 'low';
  for (const w of warnings) {
    if (w.severity === 'critical') {
      riskLevel = 'critical';
      break;
    }
    if (w.severity === 'high') riskLevel = 'high';
    else if (w.severity === 'medium' && riskLevel === 'low') riskLevel = 'medium';
  }

  return { riskLevel, warnings };
}

// ============================================================================
// EIP-712 Typed Data Spec Implementation & Phishing-Signature Risk Analyzer
// ============================================================================

const DEFAULT_EIP712_DOMAIN_FIELDS = [
  { name: 'name', type: 'string' },
  { name: 'version', type: 'string' },
  { name: 'chainId', type: 'uint256' },
  { name: 'verifyingContract', type: 'address' },
  { name: 'salt', type: 'bytes32' },
];

const RESERVED_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeOwnGet(obj, key) {
  if (!obj || typeof obj !== 'object' || RESERVED_PROTO_KEYS.has(key)) return undefined;
  return Object.hasOwn(obj, key) ? obj[key] : undefined;
}

function getBaseTypeName(typeStr) {
  const idx = typeStr.indexOf('[');
  return idx === -1 ? typeStr : typeStr.slice(0, idx);
}

function isEip712AtomicType(typeStr) {
  switch (typeStr) {
    case 'address':
    case 'bool':
    case 'string':
    case 'bytes':
    case 'uint256':
    case 'uint160':
    case 'uint128':
    case 'uint64':
    case 'uint48':
    case 'uint32':
    case 'uint16':
    case 'uint8':
    case 'int256':
    case 'bytes32':
    case 'bytes4':
      return true;
    default:
      break;
  }
  if (
    /^uint(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)$/.test(
      typeStr
    )
  ) {
    return true;
  }
  if (
    /^int(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)$/.test(
      typeStr
    )
  ) {
    return true;
  }
  const bm = typeStr.match(/^bytes(\d+)$/);
  if (bm) {
    const n = Number(bm[1]);
    return n >= 1 && n <= 32;
  }
  return false;
}

function collectEip712Dependencies(primaryType, types, visited = new Set(), stack = new Set()) {
  if (stack.has(primaryType)) {
    throw new Error(`Cyclic EIP-712 type reference detected involving "${primaryType}".`);
  }
  if (visited.has(primaryType)) return visited;
  const fields = safeOwnGet(types, primaryType);
  if (!Array.isArray(fields)) {
    throw new Error(`EIP-712 type "${primaryType}" is missing from types definition.`);
  }
  stack.add(primaryType);
  visited.add(primaryType);
  for (const field of fields) {
    if (
      !field ||
      typeof field !== 'object' ||
      typeof field.name !== 'string' ||
      !field.name.trim() ||
      typeof field.type !== 'string' ||
      !field.type.trim()
    ) {
      throw new Error(`Malformed EIP-712 field definition inside "${primaryType}".`);
    }
    const base = getBaseTypeName(field.type);
    if (!isEip712AtomicType(base)) {
      if (!safeOwnGet(types, base)) {
        throw new Error(`Referenced EIP-712 struct type "${base}" is missing from types.`);
      }
      collectEip712Dependencies(base, types, visited, stack);
    }
  }
  stack.delete(primaryType);
  return visited;
}

export function encodeEip712Type(primaryType, types) {
  const deps = collectEip712Dependencies(primaryType, types);
  const ordered = [primaryType, ...[...deps].filter((t) => t !== primaryType).sort()];
  return ordered
    .map((typeName) => {
      const fields = safeOwnGet(types, typeName);
      return `${typeName}(${fields.map((f) => `${f.type} ${f.name}`).join(',')})`;
    })
    .join('');
}

function encodeEip712ValueBytes(typeStr, value, types, depth = 0, typeHashCache = null) {
  if (depth > MAX_ABI_DEPTH) {
    throw new Error(`EIP-712 value nesting exceeds max depth (${MAX_ABI_DEPTH}).`);
  }
  // Arrays (T[] or T[N]) -> keccak256(concat(encodedItems))
  if (typeStr.endsWith(']')) {
    const bracketIdx = typeStr.lastIndexOf('[');
    if (bracketIdx <= 0) {
      throw new Error(`Malformed EIP-712 array type "${typeStr}".`);
    }
    const elemType = typeStr.slice(0, bracketIdx);
    const lenSpec = typeStr.slice(bracketIdx + 1, -1);
    if (!Array.isArray(value)) {
      throw new Error(`EIP-712 field of type "${typeStr}" must be an array.`);
    }
    if (value.length > MAX_DYNAMIC_ELEMENTS) {
      throw new Error(`EIP-712 array exceeds max ${MAX_DYNAMIC_ELEMENTS} elements.`);
    }
    if (lenSpec !== '') {
      if (!/^\d+$/.test(lenSpec) || Number(lenSpec) === 0) {
        throw new Error(`Invalid fixed array length in EIP-712 type "${typeStr}".`);
      }
      if (value.length !== Number(lenSpec)) {
        throw new Error(
          `EIP-712 fixed array "${typeStr}" expects ${lenSpec} item(s), got ${value.length}.`
        );
      }
    }
    const total = new Uint8Array(value.length * 32);
    for (let idx = 0; idx < value.length; idx += 1) {
      const encoded = encodeEip712ValueBytes(elemType, value[idx], types, depth + 1, typeHashCache);
      total.set(encoded, idx * 32);
    }
    return keccak256Bytes(total);
  }

  if (typeStr === 'string') {
    return keccak256Bytes(UTF8_ENCODER.encode(String(value ?? '')));
  }
  if (typeStr === 'bytes') {
    const b = hexToBytes(String(value ?? '0x'));
    if (!b) throw new Error(`Invalid hex value for EIP-712 bytes field: ${String(value)}`);
    return keccak256Bytes(b);
  }
  if (safeOwnGet(types, typeStr)) {
    if (value === null || value === undefined) {
      return new Uint8Array(32);
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`EIP-712 struct "${typeStr}" value must be an object.`);
    }
    return hashEip712StructBytes(typeStr, value, types, depth + 1, typeHashCache).digest;
  }

  const enc = encodeStaticValue(typeStr, value);
  return hexToBytes(enc.wordHex);
}

function hashEip712StructBytes(primaryType, data, types, depth = 0, typeHashCache = null) {
  let typeMeta = typeHashCache ? typeHashCache.get(primaryType) : null;
  if (!typeMeta) {
    const encodedTypeStr = encodeEip712Type(primaryType, types);
    const typeHashBytes = keccak256Bytes(UTF8_ENCODER.encode(encodedTypeStr));
    typeMeta = {
      encodedTypeStr,
      typeHashBytes,
      typeHashWordHex: `0x${bytesToHex(typeHashBytes)}`,
    };
    if (typeHashCache) typeHashCache.set(primaryType, typeMeta);
  }
  const { encodedTypeStr, typeHashBytes, typeHashWordHex } = typeMeta;
  const fields = safeOwnGet(types, primaryType);

  const concat = new Uint8Array((fields.length + 1) * 32);
  concat.set(typeHashBytes, 0);
  const encodedFields = [
    {
      name: 'typeHash',
      type: 'bytes32',
      wordHex: typeHashWordHex,
      note: `keccak256("${encodedTypeStr}")`,
    },
  ];

  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    const val = safeOwnGet(data, field.name);
    const encodedWord = encodeEip712ValueBytes(field.type, val, types, depth, typeHashCache);
    concat.set(encodedWord, (i + 1) * 32);
    encodedFields.push({
      name: field.name,
      type: field.type,
      wordHex: `0x${bytesToHex(encodedWord)}`,
      note:
        field.type === 'string'
          ? `keccak256("${String(val ?? '')}")`
          : field.type === 'bytes'
            ? 'keccak256(bytes)'
            : safeOwnGet(types, getBaseTypeName(field.type))
              ? `hashStruct(${field.type})`
              : String(val ?? ''),
    });
  }

  return {
    encodedType: encodedTypeStr,
    typeHash: typeHashWordHex,
    encodedFields,
    digest: keccak256Bytes(concat),
  };
}

/**
 * Compute full EIP-712 domainSeparator, message structHash, final signing digest,
 * field-level encoding breakdown, and phishing-signature risk warnings.
 * @param {object} typedData
 * @param {{ expectedChainId?: number, currentTimestamp?: number }} [options]
 */
export function evaluateEip712(typedData, options = {}) {
  if (!typedData || typeof typedData !== 'object') {
    return { ok: false, error: 'Typed data must be a JSON object.' };
  }
  const { domain, types, primaryType, message } = typedData;
  if (!types || typeof types !== 'object') {
    return { ok: false, error: 'Missing EIP-712 "types" object.' };
  }
  if (!primaryType || typeof primaryType !== 'string') {
    return { ok: false, error: 'Missing EIP-712 "primaryType" string.' };
  }
  if (!domain || typeof domain !== 'object') {
    return { ok: false, error: 'Missing EIP-712 "domain" object.' };
  }
  if (!message || typeof message !== 'object') {
    return { ok: false, error: 'Missing EIP-712 "message" object.' };
  }

  try {
    const normalizedTypes = {};
    for (const key of Object.keys(types)) {
      if (!RESERVED_PROTO_KEYS.has(key)) {
        normalizedTypes[key] = types[key];
      }
    }
    if (!Object.hasOwn(normalizedTypes, 'EIP712Domain')) {
      normalizedTypes.EIP712Domain = DEFAULT_EIP712_DOMAIN_FIELDS.filter(
        (f) => safeOwnGet(domain, f.name) !== undefined
      );
    }

    const typeHashCache = new Map();
    const domainRes = hashEip712StructBytes(
      'EIP712Domain',
      domain,
      normalizedTypes,
      0,
      typeHashCache
    );
    const messageRes = hashEip712StructBytes(
      primaryType,
      message,
      normalizedTypes,
      0,
      typeHashCache
    );

    const preimage = new Uint8Array(2 + 32 + 32);
    preimage[0] = 0x19;
    preimage[1] = 0x01;
    preimage.set(domainRes.digest, 2);
    preimage.set(messageRes.digest, 34);
    const signingDigest = `0x${bytesToHex(keccak256Bytes(preimage))}`;

    const risk = analyzeEip712Risks(typedData, options);

    return {
      ok: true,
      primaryType,
      encodedDomainType: domainRes.encodedType,
      domainTypeHash: domainRes.typeHash,
      domainSeparator: `0x${bytesToHex(domainRes.digest)}`,
      domainFields: domainRes.encodedFields,
      encodedMessageType: messageRes.encodedType,
      messageTypeHash: messageRes.typeHash,
      structHash: `0x${bytesToHex(messageRes.digest)}`,
      messageFields: messageRes.encodedFields,
      signingDigest,
      ...risk,
    };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export function analyzeEip712Risks(typedData, options = {}) {
  const warnings = [];
  const { domain = {}, primaryType = '', message = {}, types = {} } = typedData || {};

  let expectedChainIdBig = null;
  if (
    options.expectedChainId !== undefined &&
    options.expectedChainId !== null &&
    options.expectedChainId !== ''
  ) {
    try {
      expectedChainIdBig = parseBigIntInput(options.expectedChainId);
    } catch {
      expectedChainIdBig = null;
    }
  }
  const nowTs =
    options.currentTimestamp !== undefined
      ? Number(options.currentTimestamp)
      : Math.floor(Date.now() / 1000);

  // Determine the actual signed EIP712Domain field set (prevents silent domain field omission)
  const declaredDomainFields = safeOwnGet(types, 'EIP712Domain');
  const hasExplicitDomainType = Array.isArray(declaredDomainFields);
  const signedDomainFieldNames = hasExplicitDomainType
    ? new Set(declaredDomainFields.map((f) => f?.name).filter(Boolean))
    : new Set(
        DEFAULT_EIP712_DOMAIN_FIELDS.filter((f) => safeOwnGet(domain, f.name) !== undefined).map(
          (f) => f.name
        )
      );

  if (hasExplicitDomainType && domain && typeof domain === 'object') {
    for (const k of Object.keys(domain)) {
      if (!RESERVED_PROTO_KEYS.has(k) && !signedDomainFieldNames.has(k)) {
        warnings.push({
          code: 'UNSIGNED_EXTRA_FIELD',
          severity: 'high',
          message: `Domain field "${k}" is displayed in domain JSON but omitted from types.EIP712Domain, so it is NOT bound by the signature!`,
        });
      }
    }
  }

  // 1. Domain replay protections (must be BOTH present in domain AND signed in types.EIP712Domain)
  const chainIdRaw = safeOwnGet(domain, 'chainId');
  const chainIdSigned = signedDomainFieldNames.has('chainId');
  if (!chainIdSigned || chainIdRaw === undefined || chainIdRaw === null || chainIdRaw === '') {
    warnings.push({
      code: 'MISSING_CHAIN_ID',
      severity: 'high',
      message:
        'EIP712Domain omits chainId from the signed domain separator: this off-chain signature can potentially be replayed across different EVM networks.',
    });
  } else {
    let domainChainIdBig = null;
    try {
      domainChainIdBig = parseBigIntInput(chainIdRaw);
    } catch {
      domainChainIdBig = null;
    }
    if (domainChainIdBig === null || domainChainIdBig <= 0n) {
      warnings.push({
        code: 'CHAIN_ID_MISMATCH',
        severity: 'high',
        message: `Domain chainId (${String(chainIdRaw)}) is invalid or zero.`,
      });
    } else if (expectedChainIdBig !== null && domainChainIdBig !== expectedChainIdBig) {
      warnings.push({
        code: 'CHAIN_ID_MISMATCH',
        severity: 'high',
        message: `Domain chainId (${domainChainIdBig.toString()}) does not match active chainId (${expectedChainIdBig.toString()}). Never sign a cross-chain mismatched domain.`,
      });
    }
  }

  const verifyingContract = safeOwnGet(domain, 'verifyingContract');
  const verifyingContractSigned = signedDomainFieldNames.has('verifyingContract');
  if (!verifyingContractSigned || !verifyingContract) {
    warnings.push({
      code: 'MISSING_VERIFYING_CONTRACT',
      severity: 'high',
      message:
        'EIP712Domain omits verifyingContract from the signed domain separator: signature is not bound to a specific smart contract address.',
    });
  } else {
    const vcLower = String(verifyingContract).toLowerCase();
    if (vcLower === ZERO_ADDRESS) {
      warnings.push({
        code: 'ZERO_VERIFYING_CONTRACT',
        severity: 'high',
        message:
          'verifyingContract is the zero address (0x000...000) — suspicious replay or spoofed domain.',
      });
    } else if (vcLower === DEAD_ADDRESS) {
      warnings.push({
        code: 'BURN_OR_ZERO_ADDRESS',
        severity: 'high',
        message: `Domain verifyingContract targets ${vcLower} (burn address).`,
      });
    }
  }

  // 2. Cycle-safe recursive scan of addresses, permit allowances, deadlines, and zero-consideration orders
  const visitedObjects = new WeakSet();
  const inspectAddressesInObject = (obj, pathPrefix = '', depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > MAX_ABI_DEPTH * 2) return;
    if (visitedObjects.has(obj)) return;
    visitedObjects.add(obj);
    if (Array.isArray(obj)) {
      obj.forEach((item, idx) =>
        inspectAddressesInObject(item, `${pathPrefix}[${idx}]`, depth + 1)
      );
      return;
    }
    for (const key of Object.keys(obj)) {
      if (RESERVED_PROTO_KEYS.has(key)) continue;
      const val = obj[key];
      const fieldPath = pathPrefix ? `${pathPrefix}.${key}` : key;
      if (
        typeof val === 'string' &&
        val.length === 42 &&
        val.charCodeAt(0) === 48 &&
        val.charCodeAt(1) === 120
      ) {
        const chk = inspectEip55Checksum(val);
        if (chk.validSyntax) {
          const lower = val.toLowerCase();
          if ((lower === ZERO_ADDRESS || lower === DEAD_ADDRESS) && key !== 'verifyingContract') {
            warnings.push({
              code: 'BURN_OR_ZERO_ADDRESS',
              severity: 'high',
              message: `Field "${fieldPath}" references ${lower} (zero/burn address).`,
            });
          }
          if (chk.isMixedCase && !chk.checksumValid) {
            warnings.push({
              code: 'EIP55_CHECKSUM_MISMATCH',
              severity: 'high',
              message: `Address "${fieldPath}" fails EIP-55 checksum validation (possible lookalike poisoning).`,
            });
          }
        }
      } else if (val && typeof val === 'object') {
        inspectAddressesInObject(val, fieldPath, depth + 1);
      }
    }
  };

  inspectAddressesInObject(domain, 'domain');
  inspectAddressesInObject(message, 'message');

  // Check allowance / value fields on Permit, Permit2 (uint160), and DAI Permit (allowed: true)
  const isPermitLike =
    /permit|approv|allow/i.test(primaryType) ||
    safeOwnGet(message, 'spender') !== undefined ||
    safeOwnGet(message, 'permitted') !== undefined;
  const checkAmountField = (val, label, threshold = UNLIMITED_THRESHOLD) => {
    if (val === undefined || val === null) return;
    try {
      const bi = parseBigIntInput(val);
      if (bi >= threshold) {
        warnings.push({
          code: 'UNLIMITED_PERMIT_VALUE',
          severity: 'critical',
          message: `Unlimited gasless approval in "${label}" (${bi.toString()}). Signing this lets the spender transfer your entire balance without an on-chain approval tx.`,
        });
      }
    } catch {
      // ignore non-numeric
    }
  };

  if (isPermitLike) {
    checkAmountField(safeOwnGet(message, 'value'), 'message.value');
    checkAmountField(safeOwnGet(message, 'amount'), 'message.amount');
    if (safeOwnGet(message, 'allowed') === true) {
      warnings.push({
        code: 'UNLIMITED_PERMIT_VALUE',
        severity: 'critical',
        message:
          'DAI-style Permit sets "allowed: true", granting unlimited token allowance to spender.',
      });
    }
    const details = safeOwnGet(message, 'details');
    if (Array.isArray(details)) {
      details.forEach((d, idx) =>
        checkAmountField(
          safeOwnGet(d, 'amount'),
          `details[${idx}].amount`,
          UNLIMITED_UINT160_THRESHOLD
        )
      );
    } else if (details && typeof details === 'object') {
      checkAmountField(
        safeOwnGet(details, 'amount'),
        'details.amount',
        UNLIMITED_UINT160_THRESHOLD
      );
    }
    const permitted = safeOwnGet(message, 'permitted');
    if (Array.isArray(permitted)) {
      permitted.forEach((p, idx) =>
        checkAmountField(safeOwnGet(p, 'amount'), `permitted[${idx}].amount`)
      );
    } else if (permitted && typeof permitted === 'object') {
      checkAmountField(safeOwnGet(permitted, 'amount'), 'permitted.amount');
    }
  }

  // Check deadline / expiration / expiry / endTime / validBefore
  const checkDeadline = (val, label) => {
    if (val === undefined || val === null) return;
    try {
      const bi = parseBigIntInput(val);
      if (bi >= 2_000_000_000n) {
        warnings.push({
          code: 'INFINITE_OR_LONG_DEADLINE',
          severity: 'high',
          message: `"${label}" is far in the future (${bi === MAX_UINT256 ? 'MAX_UINT256' : bi.toString()}), leaving the signed authorization valid indefinitely.`,
        });
      } else if (bi > 0n && bi < BigInt(nowTs)) {
        warnings.push({
          code: 'EXPIRED_DEADLINE',
          severity: 'medium',
          message: `"${label}" (${bi.toString()}) is already in the past relative to reference timestamp ${nowTs}.`,
        });
      }
    } catch {
      // ignore
    }
  };
  checkDeadline(safeOwnGet(message, 'deadline'), 'message.deadline');
  checkDeadline(safeOwnGet(message, 'sigDeadline'), 'message.sigDeadline');
  checkDeadline(safeOwnGet(message, 'expiry'), 'message.expiry');
  checkDeadline(safeOwnGet(message, 'endTime'), 'message.endTime');
  checkDeadline(safeOwnGet(message, 'validBefore'), 'message.validBefore');
  const detailsForExp = safeOwnGet(message, 'details');
  if (Array.isArray(detailsForExp)) {
    detailsForExp.forEach((d, idx) =>
      checkDeadline(safeOwnGet(d, 'expiration'), `details[${idx}].expiration`)
    );
  } else {
    checkDeadline(safeOwnGet(detailsForExp, 'expiration'), 'details.expiration');
  }

  // Check Seaport / marketplace zero-consideration phishing orders (incl. omitted consideration, endAmount=0, or recipient != offerer)
  const offer = safeOwnGet(message, 'offer');
  const consideration = safeOwnGet(message, 'consideration');
  const offerer = safeOwnGet(message, 'offerer');
  const offererLower = typeof offerer === 'string' ? offerer.toLowerCase() : null;
  if (Array.isArray(offer) && offer.length > 0) {
    const hasValidConsiderationToOfferer =
      Array.isArray(consideration) &&
      consideration.some((c) => {
        try {
          const startAmt = parseBigIntInput(safeOwnGet(c, 'startAmount') ?? '0');
          const endRaw = safeOwnGet(c, 'endAmount');
          const endAmt = endRaw !== undefined ? parseBigIntInput(endRaw) : startAmt;
          if (startAmt <= 0n || endAmt <= 0n) return false;
          const recipient = safeOwnGet(c, 'recipient');
          if (offererLower && typeof recipient === 'string') {
            return recipient.toLowerCase() === offererLower;
          }
          return true;
        } catch {
          return false;
        }
      });
    if (
      !Array.isArray(consideration) ||
      consideration.length === 0 ||
      !hasValidConsiderationToOfferer
    ) {
      warnings.push({
        code: 'ZERO_CONSIDERATION_ORDER',
        severity: 'critical',
        message:
          'Zero-Ether Marketplace Phishing Pattern: you are offering assets in "offer" without guaranteed positive "consideration" paid to the offerer.',
      });
    }
  }

  // Warn if message declares fields not covered by types
  const primaryFields = safeOwnGet(types, primaryType);
  if (Array.isArray(primaryFields)) {
    const declaredNames = new Set(primaryFields.map((f) => f.name));
    for (const k of Object.keys(message)) {
      if (!RESERVED_PROTO_KEYS.has(k) && !declaredNames.has(k)) {
        warnings.push({
          code: 'UNSIGNED_EXTRA_FIELD',
          severity: 'medium',
          message: `Message field "${k}" is not declared in types.${primaryType} and is excluded from the signed EIP-712 digest.`,
        });
      }
    }
  }

  let riskLevel = 'low';
  for (const w of warnings) {
    if (w.severity === 'critical') {
      riskLevel = 'critical';
      break;
    }
    if (w.severity === 'high') riskLevel = 'high';
    else if (w.severity === 'medium' && riskLevel === 'low') riskLevel = 'medium';
  }

  return { riskLevel, warnings };
}

// ============================================================================
// Curated Presets for Calldata & EIP-712
// ============================================================================

export const CALLDATA_BUILDER_PRESETS = {
  erc20Transfer: {
    id: 'erc20Transfer',
    signature: 'transfer(address to, uint256 amount)',
    args: ['0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', '100000000'],
  },
  erc20ApproveSafe: {
    id: 'erc20ApproveSafe',
    signature: 'approve(address spender, uint256 amount)',
    args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', '2500000000'],
  },
  erc20ApproveUnlimited: {
    id: 'erc20ApproveUnlimited',
    signature: 'approve(address spender, uint256 amount)',
    args: ['0x1111111254fb6c44bac0bed2854e76f90643097d', MAX_UINT256.toString(10)],
  },
  erc20Permit: {
    id: 'erc20Permit',
    signature:
      'permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
    args: [
      '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
      '0x1111111254fb6c44bac0bed2854e76f90643097d',
      '500000000',
      '1800000000',
      '27',
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    ],
  },
  dynamicBatchTransfer: {
    id: 'dynamicBatchTransfer',
    signature: 'batchTransfer(address[] recipients, uint256[] amounts)',
    args: [
      '["0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045","0x1111111254fb6c44bac0bed2854e76f90643097d"]',
      '["1000000","2500000"]',
    ],
  },
  nftSetApprovalForAll: {
    id: 'nftSetApprovalForAll',
    signature: 'setApprovalForAll(address operator, bool approved)',
    args: ['0x1E0049783F008A0085193E00003D00cd54003c71', true],
  },
};

export const EIP712_PRESETS = {
  permitSafe: {
    id: 'permitSafe',
    expectedChainId: 1,
    typedData: {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
          { name: 'verifyingContract', type: 'address' },
        ],
        Permit: [
          { name: 'owner', type: 'address' },
          { name: 'spender', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint256' },
        ],
      },
      primaryType: 'Permit',
      domain: {
        name: 'USD Coin',
        version: '2',
        chainId: 1,
        verifyingContract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      },
      message: {
        owner: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
        spender: '0x1111111254fb6c44bac0bed2854e76f90643097d',
        value: '250000000',
        nonce: '0',
        deadline: '1893456000',
      },
    },
  },
  permitPhishing: {
    id: 'permitPhishing',
    expectedChainId: 1,
    typedData: {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
          { name: 'verifyingContract', type: 'address' },
        ],
        Permit: [
          { name: 'owner', type: 'address' },
          { name: 'spender', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint256' },
        ],
      },
      primaryType: 'Permit',
      domain: {
        name: 'USD Coin',
        version: '2',
        chainId: 137,
        verifyingContract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      },
      message: {
        owner: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
        spender: '0x000000000000000000000000000000000000dEaD',
        value: MAX_UINT256.toString(10),
        nonce: '4',
        deadline: MAX_UINT256.toString(10),
      },
    },
  },
  zeroPriceOrderPhishing: {
    id: 'zeroPriceOrderPhishing',
    expectedChainId: 1,
    typedData: {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
          { name: 'verifyingContract', type: 'address' },
        ],
        OfferItem: [
          { name: 'itemType', type: 'uint8' },
          { name: 'token', type: 'address' },
          { name: 'identifierOrCriteria', type: 'uint256' },
          { name: 'startAmount', type: 'uint256' },
          { name: 'endAmount', type: 'uint256' },
        ],
        ConsiderationItem: [
          { name: 'itemType', type: 'uint8' },
          { name: 'token', type: 'address' },
          { name: 'identifierOrCriteria', type: 'uint256' },
          { name: 'startAmount', type: 'uint256' },
          { name: 'endAmount', type: 'uint256' },
          { name: 'recipient', type: 'address' },
        ],
        OrderComponents: [
          { name: 'offerer', type: 'address' },
          { name: 'offer', type: 'OfferItem[]' },
          { name: 'consideration', type: 'ConsiderationItem[]' },
          { name: 'endTime', type: 'uint256' },
          { name: 'salt', type: 'uint256' },
        ],
      },
      primaryType: 'OrderComponents',
      domain: {
        name: 'Seaport',
        version: '1.5',
        chainId: 1,
        verifyingContract: '0x00000000000000ADc04C56Bf30aC9d3c0aAF14dC',
      },
      message: {
        offerer: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
        offer: [
          {
            itemType: 2,
            token: '0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D',
            identifierOrCriteria: '4242',
            startAmount: '1',
            endAmount: '1',
          },
        ],
        consideration: [],
        endTime: '2500000000',
        salt: '1337',
      },
    },
  },
  canonicalMail: {
    id: 'canonicalMail',
    expectedChainId: 1,
    typedData: {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
          { name: 'verifyingContract', type: 'address' },
        ],
        Person: [
          { name: 'name', type: 'string' },
          { name: 'wallet', type: 'address' },
        ],
        Mail: [
          { name: 'from', type: 'Person' },
          { name: 'to', type: 'Person' },
          { name: 'contents', type: 'string' },
        ],
      },
      primaryType: 'Mail',
      domain: {
        name: 'Ether Mail',
        version: '1',
        chainId: 1,
        verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC',
      },
      message: {
        from: {
          name: 'Cow',
          wallet: '0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826',
        },
        to: {
          name: 'Bob',
          wallet: '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB',
        },
        contents: 'Hello, Bob!',
      },
    },
  },
};
