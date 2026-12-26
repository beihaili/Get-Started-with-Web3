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
const MAX_HEX_INPUT_CHARS = 524288;
const MAX_DYNAMIC_ELEMENTS = 4096;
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

function validateSolidityType(typeStr) {
  if (!typeStr) return false;
  if (typeStr.endsWith('[]')) {
    return validateSolidityType(typeStr.slice(0, -2));
  }
  const fixedArrMatch = typeStr.match(/^(.+)\[(\d+)\]$/);
  if (fixedArrMatch) {
    const size = Number(fixedArrMatch[2]);
    return size > 0 && size <= 1024 && validateSolidityType(fixedArrMatch[1]);
  }
  if (['address', 'bool', 'string', 'bytes'].includes(typeStr)) return true;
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
  const fixedArrMatch = typeStr.match(/^(.+)\[(\d+)\]$/);
  if (fixedArrMatch) {
    return isDynamicAbiType(fixedArrMatch[1]);
  }
  return false;
}

function getStaticWordCount(typeStr) {
  const fixedArrMatch = typeStr.match(/^(.+)\[(\d+)\]$/);
  if (fixedArrMatch) {
    return Number(fixedArrMatch[2]) * getStaticWordCount(fixedArrMatch[1]);
  }
  return 1;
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
    // Split optional parameter name: e.g. "address indexed? spender" -> type + name
    const tokens = part
      .replace(/\s+(?:memory|calldata|storage|indexed)\s+/g, ' ')
      .trim()
      .split(/\s+/);
    const type = normalizeSolidityType(tokens[0]);
    if (!validateSolidityType(type)) {
      return { ok: false, error: `Unsupported or invalid Solidity ABI type "${tokens[0]}".` };
    }
    const paramName = tokens.length > 1 ? tokens[tokens.length - 1] : `arg${i}`;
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
    const hexBytes = hexToBytes(rawStr);
    if (!hexBytes || hexBytes.length > size) {
      throw new Error(`${type} expects hex of at most ${size} bytes.`);
    }
    return {
      wordHex: bytesToHex(hexBytes).padEnd(64, '0'),
      normalizedValue: `0x${bytesToHex(hexBytes).padEnd(size * 2, '0')}`,
    };
  }

  throw new Error(`Unsupported static type ${type}`);
}

function encodeDynamicValue(type, rawValue) {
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

  if (type.endsWith('[]')) {
    const elemType = type.slice(0, -2);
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
      throw new Error(`${type} expects an array or comma-separated list.`);
    }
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
        const enc = encodeStaticValue(elemType, items[i]);
        norm.push(enc.normalizedValue);
        words.push({
          role: 'tail-element',
          wordHex: enc.wordHex,
          display: `[${i}] ${String(enc.normalizedValue)}`,
        });
      }
      return { words, normalizedValue: norm };
    }
    // Dynamic element arrays (e.g. bytes[] or string[])
    const tailEntries = [];
    const norm = [];
    let runningOffset = items.length * 32;
    const headOffsetWords = [];
    for (let i = 0; i < items.length; i += 1) {
      const enc = encodeDynamicValue(elemType, items[i]);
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
        const fixedArrMatch = paramDef.type.match(/^(.+)\[(\d+)\]$/);
        if (fixedArrMatch) {
          const elemType = fixedArrMatch[1];
          const fixedLen = Number(fixedArrMatch[2]);
          const items = Array.isArray(rawVal)
            ? rawVal
            : typeof rawVal === 'string' && rawVal.trim().startsWith('[')
              ? JSON.parse(rawVal)
              : String(rawVal ?? '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
          if (!Array.isArray(items) || items.length !== fixedLen) {
            throw new Error(`${paramDef.type} requires exactly ${fixedLen} element(s).`);
          }
          const normArr = [];
          for (let k = 0; k < fixedLen; k += 1) {
            const enc = encodeStaticValue(elemType, items[k]);
            normArr.push(enc.normalizedValue);
            headEntries.push({
              role: 'static',
              paramName: `${paramDef.name}[${k}]`,
              paramType: elemType,
              wordHex: enc.wordHex,
              display: `[${k}] ${String(enc.normalizedValue)}`,
            });
          }
          normalizedParams.push({
            name: paramDef.name,
            type: paramDef.type,
            value: normArr,
          });
        } else {
          const enc = encodeStaticValue(paramDef.type, rawVal);
          headEntries.push({
            role: 'static',
            paramName: paramDef.name,
            paramType: paramDef.type,
            wordHex: enc.wordHex,
            display: String(enc.normalizedValue),
          });
          normalizedParams.push({
            name: paramDef.name,
            type: paramDef.type,
            value: enc.normalizedValue,
            bigIntVal: enc.bigIntVal,
          });
        }
      }
    }

    const words = [];
    let wordIdx = 0;
    for (const h of headEntries) {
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

    const calldata = `${parsed.selector}${words.map((w) => w.wordHex.slice(2)).join('')}`;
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

  const rawWords = [];
  for (let i = 0; i < wordCount; i += 1) {
    rawWords.push({
      index: i,
      byteOffset: 4 + i * 32,
      argOffset: i * 32,
      role: 'raw',
      paramName: `word[${i}]`,
      paramType: 'bytes32',
      wordHex: `0x${payloadHex.slice(i * 64, (i + 1) * 64)}`,
      display: `0x${payloadHex.slice(i * 64, (i + 1) * 64)}`,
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
    const entry = KNOWN_SIGNATURES[selector];
    parsedSig = parseFunctionSignature(entry.namedSignature);
    standard = entry.standard;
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
      words: rawWords,
      riskLevel: 'medium',
      warnings: extraWarnings,
    };
  }

  const headWordCount = parsedSig.params.reduce(
    (sum, p) => sum + (isDynamicAbiType(p.type) ? 1 : getStaticWordCount(p.type)),
    0
  );
  const headSizeBytes = headWordCount * 32;
  const words = rawWords.map((w) => ({ ...w }));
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
      const fixedArrMatch = paramDef.type.match(/^(.+)\[(\d+)\]$/);
      if (fixedArrMatch) {
        const elemType = fixedArrMatch[1];
        const fixedLen = Number(fixedArrMatch[2]);
        const arrVals = [];
        let anyDirty = false;
        for (let k = 0; k < fixedLen; k += 1) {
          const slotIdx = headCursor + k;
          const slotHex = payloadHex.slice(slotIdx * 64, (slotIdx + 1) * 64);
          const dec = decodeStaticWord(slotHex, elemType);
          arrVals.push(dec.value);
          words[slotIdx].role = 'static';
          words[slotIdx].paramName = `${paramDef.name}[${k}]`;
          words[slotIdx].paramType = elemType;
          words[slotIdx].display = `[${k}] ${String(dec.value)}`;
          if (dec.dirtyPadding) anyDirty = true;
        }
        if (anyDirty) {
          extraWarnings.push({
            code: 'NON_CANONICAL_ABI_WORD',
            severity: 'medium',
            message: `Fixed array "${paramDef.name}" (${paramDef.type}) has dirty non-zero padding bits.`,
          });
        }
        decodedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: arrVals,
          ...(anyDirty ? { dirtyPadding: true } : {}),
        });
        headCursor += slotSpan;
        continue;
      }

      const dec = decodeStaticWord(headWordHex, paramDef.type);
      words[headCursor].role = 'static';
      words[headCursor].paramName = paramDef.name;
      words[headCursor].paramType = paramDef.type;
      words[headCursor].display = String(dec.value);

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
        bigIntVal: dec.bigIntVal,
        ...(dec.dirtyPadding ? { dirtyPadding: true } : {}),
      });
      headCursor += 1;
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

      if (offsetBig < BigInt(headSizeBytes)) {
        extraWarnings.push({
          code: 'INVALID_DYNAMIC_OFFSET',
          severity: 'high',
          message: `Dynamic parameter "${paramDef.name}" offset (${offsetBig.toString()}) points inside the ABI head (< ${headSizeBytes} bytes).`,
        });
        decodedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: null,
          invalidOffset: true,
        });
        continue;
      }
      if (offsetBig % 32n !== 0n || offsetBig + 32n > BigInt(payloadBytes)) {
        extraWarnings.push({
          code: 'INVALID_DYNAMIC_OFFSET',
          severity: 'high',
          message: `Dynamic parameter "${paramDef.name}" offset (${offsetBig.toString()}) is unaligned or out of bounds (payload ${payloadBytes} bytes).`,
        });
        decodedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: null,
          invalidOffset: true,
        });
        continue;
      }

      const offsetNum = Number(offsetBig);
      const lenWordIdx = offsetNum / 32;
      const lenWordHex = payloadHex.slice(lenWordIdx * 64, (lenWordIdx + 1) * 64);
      const lenBig = BigInt(`0x${lenWordHex}`);

      if (lenBig > BigInt(MAX_DYNAMIC_ELEMENTS) && paramDef.type.endsWith('[]')) {
        extraWarnings.push({
          code: 'INVALID_DYNAMIC_LENGTH',
          severity: 'high',
          message: `Array "${paramDef.name}" declares ${lenBig.toString()} elements (exceeds safe decoder cap ${MAX_DYNAMIC_ELEMENTS}).`,
        });
        decodedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: null,
          invalidOffset: true,
        });
        continue;
      }

      const isByteLike = paramDef.type === 'bytes' || paramDef.type === 'string';
      const dataWordsNeededBig = isByteLike ? (lenBig + 31n) / 32n : lenBig;
      const totalTailBytesBig = 32n + dataWordsNeededBig * 32n;

      if (offsetBig + totalTailBytesBig > BigInt(payloadBytes)) {
        extraWarnings.push({
          code: 'TRUNCATED_DYNAMIC_DATA',
          severity: 'high',
          message: `Dynamic parameter "${paramDef.name}" length (${lenBig.toString()}) extends past calldata end (${payloadBytes} bytes).`,
        });
        decodedParams.push({
          name: paramDef.name,
          type: paramDef.type,
          value: null,
          invalidOffset: true,
        });
        continue;
      }

      const dataWordsNeeded = Number(dataWordsNeededBig);

      const rangeStart = offsetNum;
      const rangeEnd = offsetNum + Number(totalTailBytesBig);
      const overlaps = usedDynamicRanges.some(([s, e]) => rangeStart < e && rangeEnd > s);
      if (overlaps) {
        extraWarnings.push({
          code: 'OVERLAPPING_DYNAMIC_OFFSET',
          severity: 'high',
          message: `Dynamic parameter "${paramDef.name}" overlaps another dynamic tail region (ABI aliasing risk).`,
        });
      }
      usedDynamicRanges.push([rangeStart, rangeEnd]);

      const lenNum = Number(lenBig);
      words[lenWordIdx].role = 'tail-length';
      words[lenWordIdx].paramName = paramDef.name;
      words[lenWordIdx].paramType = paramDef.type;
      words[lenWordIdx].display = `length = ${lenNum}`;

      if (paramDef.type === 'string' || paramDef.type === 'bytes') {
        const rawSliceHex = payloadHex.slice(
          (lenWordIdx + 1) * 64,
          (lenWordIdx + 1) * 64 + lenNum * 2
        );
        const bytesVal = hexToBytes(rawSliceHex) || new Uint8Array(0);
        const decodedVal =
          paramDef.type === 'string' ? UTF8_DECODER.decode(bytesVal) : `0x${rawSliceHex}`;
        for (let k = 0; k < dataWordsNeeded; k += 1) {
          const wIdx = lenWordIdx + 1 + k;
          if (wIdx < words.length) {
            words[wIdx].role = 'tail-data';
            words[wIdx].paramName = paramDef.name;
            words[wIdx].paramType = paramDef.type;
            words[wIdx].display =
              paramDef.type === 'string' && k === 0 ? `"${decodedVal.slice(0, 32)}"` : `data[${k}]`;
          }
        }
        decodedParams.push({ name: paramDef.name, type: paramDef.type, value: decodedVal });
      } else if (paramDef.type.endsWith('[]')) {
        const elemType = paramDef.type.slice(0, -2);
        if (isDynamicAbiType(elemType)) {
          // Nested dynamic element array (e.g. bytes[]): mark offset slots and keep raw representation
          const arrItems = [];
          for (let k = 0; k < lenNum; k += 1) {
            const elemSlotIdx = lenWordIdx + 1 + k;
            if (elemSlotIdx < words.length) {
              words[elemSlotIdx].role = 'tail-element';
              words[elemSlotIdx].paramName = paramDef.name;
              words[elemSlotIdx].paramType = elemType;
              arrItems.push(words[elemSlotIdx].wordHex);
            }
          }
          decodedParams.push({ name: paramDef.name, type: paramDef.type, value: arrItems });
        } else {
          const arrValues = [];
          for (let k = 0; k < lenNum; k += 1) {
            const elemWordIdx = lenWordIdx + 1 + k;
            const elemWordHex = payloadHex.slice(elemWordIdx * 64, (elemWordIdx + 1) * 64);
            const dec = decodeStaticWord(elemWordHex, elemType);
            arrValues.push(dec.value);
            if (elemWordIdx < words.length) {
              words[elemWordIdx].role = 'tail-element';
              words[elemWordIdx].paramName = paramDef.name;
              words[elemWordIdx].paramType = elemType;
              words[elemWordIdx].display = `[${k}] ${String(dec.value)}`;
            }
            if (dec.dirtyPadding) {
              extraWarnings.push({
                code: 'NON_CANONICAL_ABI_WORD',
                severity: 'medium',
                message: `Array "${paramDef.name}[${k}]" (${elemType}) has dirty non-zero padding bits.`,
              });
            }
          }
          decodedParams.push({ name: paramDef.name, type: paramDef.type, value: arrValues });
        }
      }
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

  if (functionName === 'approve' || functionName === 'permit') {
    const amountParam = params.find(
      (p) => p.name === 'amount' || p.name === 'value' || p.type === 'uint256'
    );
    if (amountParam?.bigIntVal !== undefined) {
      if (amountParam.bigIntVal >= UNLIMITED_THRESHOLD) {
        warnings.push({
          code: 'UNLIMITED_APPROVAL',
          severity: 'high',
          message:
            'Unlimited token allowance (>= 2^255 / MAX_UINT256). A malicious or compromised spender can drain your entire token balance.',
        });
      } else if (amountParam.bigIntVal === 0n) {
        warnings.push({
          code: 'APPROVAL_REVOKE',
          severity: 'low',
          message: 'Allowance is 0 — this revokes existing spender approval.',
        });
      }
    }
    if (functionName === 'permit') {
      const deadlineParam = params.find((p) => p.name === 'deadline');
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

  for (const p of params) {
    if (p.type === 'address' && typeof p.value === 'string') {
      const lower = p.value.toLowerCase();
      if (lower === ZERO_ADDRESS || lower === DEAD_ADDRESS) {
        warnings.push({
          code: 'BURN_OR_ZERO_ADDRESS',
          severity: 'high',
          message: `Parameter "${p.name}" targets ${lower} (zero/burn address). Funds sent there are permanently lost.`,
        });
      } else {
        const chk = inspectEip55Checksum(p.value);
        if (chk.isMixedCase && !chk.checksumValid) {
          warnings.push({
            code: 'EIP55_CHECKSUM_MISMATCH',
            severity: 'high',
            message: `Parameter "${p.name}" fails EIP-55 mixed-case checksum (possible address poisoning!). Expected ${chk.expectedChecksum}.`,
          });
        }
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
  if (['address', 'bool', 'string', 'bytes'].includes(typeStr)) return true;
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
    const base = getBaseTypeName(String(field?.type || ''));
    if (!isEip712AtomicType(base) && safeOwnGet(types, base)) {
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

function encodeEip712ValueBytes(typeStr, value, types) {
  // Arrays (T[] or T[N]) -> keccak256(concat(encodedItems))
  if (typeStr.endsWith(']')) {
    const bracketIdx = typeStr.lastIndexOf('[');
    const elemType = typeStr.slice(0, bracketIdx);
    const arr = Array.isArray(value) ? value : [];
    const chunks = arr.map((item) => encodeEip712ValueBytes(elemType, item, types));
    const total = new Uint8Array(chunks.length * 32);
    chunks.forEach((c, idx) => total.set(c, idx * 32));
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
    return hashEip712StructBytes(typeStr, value, types).digest;
  }

  const enc = encodeStaticValue(typeStr, value);
  return hexToBytes(enc.wordHex);
}

function hashEip712StructBytes(primaryType, data, types) {
  const encodedTypeStr = encodeEip712Type(primaryType, types);
  const typeHashBytes = keccak256Bytes(UTF8_ENCODER.encode(encodedTypeStr));
  const fields = safeOwnGet(types, primaryType);

  const chunks = [typeHashBytes];
  const encodedFields = [
    {
      name: 'typeHash',
      type: 'bytes32',
      wordHex: `0x${bytesToHex(typeHashBytes)}`,
      note: `keccak256("${encodedTypeStr}")`,
    },
  ];

  for (const field of fields) {
    const val = safeOwnGet(data, field.name);
    const encodedWord = encodeEip712ValueBytes(field.type, val, types);
    chunks.push(encodedWord);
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

  const concat = new Uint8Array(chunks.length * 32);
  chunks.forEach((c, idx) => concat.set(c, idx * 32));
  return {
    encodedType: encodedTypeStr,
    typeHash: `0x${bytesToHex(typeHashBytes)}`,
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

    const domainRes = hashEip712StructBytes('EIP712Domain', domain, normalizedTypes);
    const messageRes = hashEip712StructBytes(primaryType, message, normalizedTypes);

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
  const expectedChainId =
    options.expectedChainId !== undefined ? Number(options.expectedChainId) : null;
  const nowTs =
    options.currentTimestamp !== undefined
      ? Number(options.currentTimestamp)
      : Math.floor(Date.now() / 1000);

  // 1. Domain replay protections
  const chainIdRaw = safeOwnGet(domain, 'chainId');
  if (chainIdRaw === undefined || chainIdRaw === null || chainIdRaw === '') {
    warnings.push({
      code: 'MISSING_CHAIN_ID',
      severity: 'high',
      message:
        'EIP712Domain omits chainId: this off-chain signature can potentially be replayed across different EVM networks.',
    });
  } else if (expectedChainId !== null && Number(chainIdRaw) !== expectedChainId) {
    warnings.push({
      code: 'CHAIN_ID_MISMATCH',
      severity: 'high',
      message: `Domain chainId (${chainIdRaw}) does not match active chainId (${expectedChainId}). Never sign a cross-chain mismatched domain.`,
    });
  }

  const verifyingContract = safeOwnGet(domain, 'verifyingContract');
  if (!verifyingContract) {
    warnings.push({
      code: 'MISSING_VERIFYING_CONTRACT',
      severity: 'high',
      message:
        'EIP712Domain omits verifyingContract: signature is not bound to a specific smart contract address.',
    });
  } else if (String(verifyingContract).toLowerCase() === ZERO_ADDRESS) {
    warnings.push({
      code: 'ZERO_VERIFYING_CONTRACT',
      severity: 'high',
      message:
        'verifyingContract is the zero address (0x000...000) — suspicious replay or spoofed domain.',
    });
  }

  // 2. Recursive scan of addresses, permit allowances, deadlines, and zero-consideration marketplace orders
  const inspectAddressesInObject = (obj, pathPrefix = '') => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => inspectAddressesInObject(item, `${pathPrefix}[${idx}]`));
      return;
    }
    for (const key of Object.keys(obj)) {
      if (RESERVED_PROTO_KEYS.has(key)) continue;
      const val = obj[key];
      const fieldPath = pathPrefix ? `${pathPrefix}.${key}` : key;
      if (typeof val === 'string' && /^0x[0-9a-fA-F]{40}$/.test(val)) {
        const lower = val.toLowerCase();
        if (
          (lower === ZERO_ADDRESS || lower === DEAD_ADDRESS) &&
          !['verifyingContract'].includes(key)
        ) {
          warnings.push({
            code: 'BURN_OR_ZERO_ADDRESS',
            severity: 'high',
            message: `Field "${fieldPath}" references ${lower} (zero/burn address).`,
          });
        }
        const chk = inspectEip55Checksum(val);
        if (chk.isMixedCase && !chk.checksumValid) {
          warnings.push({
            code: 'EIP55_CHECKSUM_MISMATCH',
            severity: 'high',
            message: `Address "${fieldPath}" fails EIP-55 checksum validation (possible lookalike poisoning).`,
          });
        }
      } else if (val && typeof val === 'object') {
        inspectAddressesInObject(val, fieldPath);
      }
    }
  };

  inspectAddressesInObject(domain, 'domain');
  inspectAddressesInObject(message, 'message');

  // Check allowance / value fields on Permit-style signatures
  const isPermitLike = /permit/i.test(primaryType) || safeOwnGet(message, 'spender') !== undefined;
  const checkAmountField = (val, label) => {
    if (val === undefined || val === null) return;
    try {
      const bi = parseBigIntInput(val);
      if (bi >= UNLIMITED_THRESHOLD) {
        warnings.push({
          code: 'UNLIMITED_PERMIT_VALUE',
          severity: 'critical',
          message: `Unlimited gasless approval in "${label}" (>= 2^255 / MAX_UINT256). Signing this lets the spender transfer your entire balance without an on-chain approval tx.`,
        });
      }
    } catch {
      // ignore non-numeric
    }
  };

  if (isPermitLike) {
    checkAmountField(safeOwnGet(message, 'value'), 'message.value');
    checkAmountField(safeOwnGet(message, 'amount'), 'message.amount');
    const details = safeOwnGet(message, 'details');
    if (Array.isArray(details)) {
      details.forEach((d, idx) =>
        checkAmountField(safeOwnGet(d, 'amount'), `details[${idx}].amount`)
      );
    } else if (details && typeof details === 'object') {
      checkAmountField(safeOwnGet(details, 'amount'), 'details.amount');
    }
  }

  // Check deadline / expiration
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
  checkDeadline(safeOwnGet(safeOwnGet(message, 'details'), 'expiration'), 'details.expiration');

  // Check Seaport / marketplace zero-consideration phishing orders
  const offer = safeOwnGet(message, 'offer');
  const consideration = safeOwnGet(message, 'consideration');
  if (Array.isArray(offer) && offer.length > 0 && Array.isArray(consideration)) {
    const hasPositiveConsideration = consideration.some((c) => {
      try {
        const amt = parseBigIntInput(safeOwnGet(c, 'startAmount') ?? '0');
        return amt > 0n;
      } catch {
        return false;
      }
    });
    if (consideration.length === 0 || !hasPositiveConsideration) {
      warnings.push({
        code: 'ZERO_CONSIDERATION_ORDER',
        severity: 'critical',
        message:
          'Zero-Ether Marketplace Phishing Pattern: you are offering assets in "offer" while receiving 0 value in "consideration".',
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
