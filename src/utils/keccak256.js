/**
 * Pure JavaScript synchronous Keccak-256 (original Ethereum Keccak padding 0x01)
 * and EIP-55 mixed-case address checksum utilities.
 * Zero external dependencies and zero network calls.
 */

const KECCAK_RATE_BYTES = 136; // (1600 - 2 * 256) / 8

// 24 Keccak-f[1600] round constants split into [high32, low32]
const RC_HI = new Uint32Array([
  0x00000000, 0x00000000, 0x80000000, 0x80000000, 0x00000000, 0x00000000, 0x80000000, 0x80000000,
  0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x80000000, 0x80000000, 0x80000000,
  0x80000000, 0x80000000, 0x00000000, 0x80000000, 0x80000000, 0x80000000, 0x00000000, 0x80000000,
]);
const RC_LO = new Uint32Array([
  0x00000001, 0x00008082, 0x0000808a, 0x80008000, 0x0000808b, 0x80000001, 0x80008081, 0x00008009,
  0x0000008a, 0x00000088, 0x80008009, 0x8000000a, 0x8000808b, 0x0000008b, 0x00008089, 0x00008003,
  0x00008002, 0x00000080, 0x0000800a, 0x8000000a, 0x80008081, 0x00008080, 0x80000001, 0x80008008,
]);

// Rho rotation offsets for lanes 0..24 (in x + 5*y order)
const RHO_OFFSETS = new Uint8Array([
  0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14,
]);

// Pi permutation destination index for lane index i -> PI_TARGET[i]
const PI_TARGET = new Uint8Array([
  0, 10, 20, 5, 15, 16, 1, 11, 21, 6, 7, 17, 2, 12, 22, 23, 8, 18, 3, 13, 14, 24, 9, 19, 4,
]);

const BYTE_HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const UTF8_ENCODER = new TextEncoder();

function rotl64(hi, lo, shift) {
  if (shift === 0) return [hi, lo];
  if (shift < 32) {
    return [
      ((hi << shift) | (lo >>> (32 - shift))) >>> 0,
      ((lo << shift) | (hi >>> (32 - shift))) >>> 0,
    ];
  }
  if (shift === 32) {
    return [lo, hi];
  }
  const s = shift - 32;
  return [((lo << s) | (hi >>> (32 - s))) >>> 0, ((hi << s) | (lo >>> (32 - s))) >>> 0];
}

function keccakF1600(stateHi, stateLo) {
  const cHi = new Uint32Array(5);
  const cLo = new Uint32Array(5);
  const dHi = new Uint32Array(5);
  const dLo = new Uint32Array(5);
  const bHi = new Uint32Array(25);
  const bLo = new Uint32Array(25);

  for (let round = 0; round < 24; round += 1) {
    // Theta
    for (let x = 0; x < 5; x += 1) {
      cHi[x] =
        (stateHi[x] ^ stateHi[x + 5] ^ stateHi[x + 10] ^ stateHi[x + 15] ^ stateHi[x + 20]) >>> 0;
      cLo[x] =
        (stateLo[x] ^ stateLo[x + 5] ^ stateLo[x + 10] ^ stateLo[x + 15] ^ stateLo[x + 20]) >>> 0;
    }

    for (let x = 0; x < 5; x += 1) {
      const prev = (x + 4) % 5;
      const next = (x + 1) % 5;
      const [rotHi, rotLo] = rotl64(cHi[next], cLo[next], 1);
      dHi[x] = (cHi[prev] ^ rotHi) >>> 0;
      dLo[x] = (cLo[prev] ^ rotLo) >>> 0;
    }

    for (let y = 0; y < 25; y += 5) {
      for (let x = 0; x < 5; x += 1) {
        const idx = y + x;
        const xoredHi = (stateHi[idx] ^ dHi[x]) >>> 0;
        const xoredLo = (stateLo[idx] ^ dLo[x]) >>> 0;
        const [rHi, rLo] = rotl64(xoredHi, xoredLo, RHO_OFFSETS[idx]);
        const target = PI_TARGET[idx];
        bHi[target] = rHi;
        bLo[target] = rLo;
      }
    }

    // Chi
    for (let y = 0; y < 25; y += 5) {
      for (let x = 0; x < 5; x += 1) {
        const i0 = y + x;
        const i1 = y + ((x + 1) % 5);
        const i2 = y + ((x + 2) % 5);
        stateHi[i0] = (bHi[i0] ^ (~bHi[i1] & bHi[i2])) >>> 0;
        stateLo[i0] = (bLo[i0] ^ (~bLo[i1] & bLo[i2])) >>> 0;
      }
    }

    // Iota
    stateHi[0] = (stateHi[0] ^ RC_HI[round]) >>> 0;
    stateLo[0] = (stateLo[0] ^ RC_LO[round]) >>> 0;
  }
}

/**
 * Compute raw 32-byte Keccak-256 digest of a Uint8Array.
 * @param {Uint8Array} inputBytes
 * @returns {Uint8Array}
 */
export function keccak256Bytes(inputBytes) {
  const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes || 0);
  const stateHi = new Uint32Array(25);
  const stateLo = new Uint32Array(25);

  const blockCount = Math.floor(bytes.length / KECCAK_RATE_BYTES);
  const rem = bytes.length % KECCAK_RATE_BYTES;

  // Absorb full 136-byte blocks
  for (let b = 0; b < blockCount; b += 1) {
    const base = b * KECCAK_RATE_BYTES;
    for (let lane = 0; lane < 17; lane += 1) {
      const p = base + lane * 8;
      const lo =
        (bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16) | (bytes[p + 3] << 24)) >>> 0;
      const hi =
        (bytes[p + 4] | (bytes[p + 5] << 8) | (bytes[p + 6] << 16) | (bytes[p + 7] << 24)) >>> 0;
      stateLo[lane] = (stateLo[lane] ^ lo) >>> 0;
      stateHi[lane] = (stateHi[lane] ^ hi) >>> 0;
    }
    keccakF1600(stateHi, stateLo);
  }

  // Final padded block (pad10*1 with Keccak domain byte 0x01)
  const lastBlock = new Uint8Array(KECCAK_RATE_BYTES);
  if (rem > 0) {
    lastBlock.set(bytes.subarray(blockCount * KECCAK_RATE_BYTES));
  }
  lastBlock[rem] ^= 0x01;
  lastBlock[KECCAK_RATE_BYTES - 1] ^= 0x80;

  for (let lane = 0; lane < 17; lane += 1) {
    const p = lane * 8;
    const lo =
      (lastBlock[p] |
        (lastBlock[p + 1] << 8) |
        (lastBlock[p + 2] << 16) |
        (lastBlock[p + 3] << 24)) >>>
      0;
    const hi =
      (lastBlock[p + 4] |
        (lastBlock[p + 5] << 8) |
        (lastBlock[p + 6] << 16) |
        (lastBlock[p + 7] << 24)) >>>
      0;
    stateLo[lane] = (stateLo[lane] ^ lo) >>> 0;
    stateHi[lane] = (stateHi[lane] ^ hi) >>> 0;
  }
  keccakF1600(stateHi, stateLo);

  // Squeeze 32 bytes (4 lanes)
  const out = new Uint8Array(32);
  for (let lane = 0; lane < 4; lane += 1) {
    const lo = stateLo[lane];
    const hi = stateHi[lane];
    const p = lane * 8;
    out[p] = lo & 0xff;
    out[p + 1] = (lo >>> 8) & 0xff;
    out[p + 2] = (lo >>> 16) & 0xff;
    out[p + 3] = (lo >>> 24) & 0xff;
    out[p + 4] = hi & 0xff;
    out[p + 5] = (hi >>> 8) & 0xff;
    out[p + 6] = (hi >>> 16) & 0xff;
    out[p + 7] = (hi >>> 24) & 0xff;
  }
  return out;
}

export function bytesToHex(bytes, withPrefix = false) {
  let out = withPrefix ? '0x' : '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += BYTE_HEX[bytes[i]];
  }
  return out;
}

export function hexToBytes(hexInput) {
  if (typeof hexInput !== 'string') return null;
  const cleaned = hexInput.trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(cleaned)) {
    return null;
  }
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Compute 0x-prefixed Keccak-256 hex digest from bytes, UTF-8 text, or hex input.
 * Rejects malformed 0x-prefixed hex strings (odd length or non-hex chars) instead
 * of silently hashing them as UTF-8 text.
 * @param {Uint8Array|string} data
 */
export function keccak256Hex(data) {
  let bytes;
  if (data instanceof Uint8Array) {
    bytes = data;
  } else if (typeof data === 'string' && /^0x/i.test(data.trim())) {
    const parsed = hexToBytes(data);
    if (parsed === null) {
      throw new Error('Invalid 0x-prefixed hexadecimal input for keccak256Hex.');
    }
    bytes = parsed;
  } else {
    bytes = UTF8_ENCODER.encode(String(data ?? ''));
  }
  return bytesToHex(keccak256Bytes(bytes), true);
}

/**
 * Compute 0x-prefixed Keccak-256 hex digest specifically over UTF-8 text.
 * @param {string} text
 */
export function keccak256Utf8(text) {
  return bytesToHex(keccak256Bytes(UTF8_ENCODER.encode(String(text ?? ''))), true);
}

/**
 * Compute EIP-55 mixed-case checksum address from a 20-byte 0x hex address.
 * Returns null if the address is not a valid 40-hex-char EVM address.
 * @param {string} address
 */
export function toChecksumAddress(address) {
  if (typeof address !== 'string') return null;
  const trimmed = address.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return null;
  const lower = trimmed.slice(2).toLowerCase();
  const hashHex = keccak256Utf8(lower).slice(2);
  let checksummed = '0x';
  for (let i = 0; i < 40; i += 1) {
    const ch = lower[i];
    if (ch >= '0' && ch <= '9') {
      checksummed += ch;
    } else {
      checksummed += parseInt(hashHex[i], 16) >= 8 ? ch.toUpperCase() : ch;
    }
  }
  return checksummed;
}

/**
 * Verify whether a mixed-case EVM address matches its canonical EIP-55 checksum.
 * Returns { validSyntax, isMixedCase, checksumValid, expectedChecksum }.
 * @param {string} address
 */
export function inspectEip55Checksum(address) {
  const expectedChecksum = toChecksumAddress(address);
  if (!expectedChecksum) {
    return {
      validSyntax: false,
      isMixedCase: false,
      checksumValid: false,
      expectedChecksum: null,
    };
  }
  const body = address.trim().slice(2);
  const hasLower = /[a-f]/.test(body);
  const hasUpper = /[A-F]/.test(body);
  const isMixedCase = hasLower && hasUpper;
  const checksumValid = !isMixedCase || address.trim() === expectedChecksum;
  return {
    validSyntax: true,
    isMixedCase,
    checksumValid,
    expectedChecksum,
  };
}
