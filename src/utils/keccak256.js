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

const BYTE_HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const UTF8_ENCODER = new TextEncoder();

// Lookup table for ASCII hex digits -> nibble 0..15, or -1 for non-hex
const HEX_LUT = new Int8Array(128).fill(-1);
for (let i = 0; i <= 9; i += 1) HEX_LUT[48 + i] = i;
for (let i = 0; i < 6; i += 1) {
  HEX_LUT[65 + i] = 10 + i;
  HEX_LUT[97 + i] = 10 + i;
}

const LOWER_HEX_CODES = new Uint8Array([
  48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 97, 98, 99, 100, 101, 102,
]);
const LOWER_HEX_CHARS = '0123456789abcdef';
const UPPER_HEX_CHARS = '0123456789ABCDEF';

// Reentrancy-guarded scratch state for synchronous Keccak-256 hashing.
// Fast path reuses STATE_LO/STATE_HI and zeroes them in `finally`; any reentrant
// invocation allocates fresh per-call buffers so calls can never contaminate each other.
// Returned digests are always freshly allocated Uint8Arrays or immutable strings.
const STATE_LO = new Uint32Array(25);
const STATE_HI = new Uint32Array(25);
let keccakStateInUse = false;

function isAsciiWhitespace(code) {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12;
}

function keccakF1600(stateHi, stateLo) {
  let s0l = stateLo[0];
  let s0h = stateHi[0];
  let s1l = stateLo[1];
  let s1h = stateHi[1];
  let s2l = stateLo[2];
  let s2h = stateHi[2];
  let s3l = stateLo[3];
  let s3h = stateHi[3];
  let s4l = stateLo[4];
  let s4h = stateHi[4];
  let s5l = stateLo[5];
  let s5h = stateHi[5];
  let s6l = stateLo[6];
  let s6h = stateHi[6];
  let s7l = stateLo[7];
  let s7h = stateHi[7];
  let s8l = stateLo[8];
  let s8h = stateHi[8];
  let s9l = stateLo[9];
  let s9h = stateHi[9];
  let s10l = stateLo[10];
  let s10h = stateHi[10];
  let s11l = stateLo[11];
  let s11h = stateHi[11];
  let s12l = stateLo[12];
  let s12h = stateHi[12];
  let s13l = stateLo[13];
  let s13h = stateHi[13];
  let s14l = stateLo[14];
  let s14h = stateHi[14];
  let s15l = stateLo[15];
  let s15h = stateHi[15];
  let s16l = stateLo[16];
  let s16h = stateHi[16];
  let s17l = stateLo[17];
  let s17h = stateHi[17];
  let s18l = stateLo[18];
  let s18h = stateHi[18];
  let s19l = stateLo[19];
  let s19h = stateHi[19];
  let s20l = stateLo[20];
  let s20h = stateHi[20];
  let s21l = stateLo[21];
  let s21h = stateHi[21];
  let s22l = stateLo[22];
  let s22h = stateHi[22];
  let s23l = stateLo[23];
  let s23h = stateHi[23];
  let s24l = stateLo[24];
  let s24h = stateHi[24];

  let b0l;
  let b0h;
  let b1l;
  let b1h;
  let b2l;
  let b2h;
  let b3l;
  let b3h;
  let b4l;
  let b4h;
  let b5l;
  let b5h;
  let b6l;
  let b6h;
  let b7l;
  let b7h;
  let b8l;
  let b8h;
  let b9l;
  let b9h;
  let b10l;
  let b10h;
  let b11l;
  let b11h;
  let b12l;
  let b12h;
  let b13l;
  let b13h;
  let b14l;
  let b14h;
  let b15l;
  let b15h;
  let b16l;
  let b16h;
  let b17l;
  let b17h;
  let b18l;
  let b18h;
  let b19l;
  let b19h;
  let b20l;
  let b20h;
  let b21l;
  let b21h;
  let b22l;
  let b22h;
  let b23l;
  let b23h;
  let b24l;
  let b24h;

  for (let round = 0; round < 24; round += 1) {
    // Theta
    const c0l = s0l ^ s5l ^ s10l ^ s15l ^ s20l;
    const c0h = s0h ^ s5h ^ s10h ^ s15h ^ s20h;
    const c1l = s1l ^ s6l ^ s11l ^ s16l ^ s21l;
    const c1h = s1h ^ s6h ^ s11h ^ s16h ^ s21h;
    const c2l = s2l ^ s7l ^ s12l ^ s17l ^ s22l;
    const c2h = s2h ^ s7h ^ s12h ^ s17h ^ s22h;
    const c3l = s3l ^ s8l ^ s13l ^ s18l ^ s23l;
    const c3h = s3h ^ s8h ^ s13h ^ s18h ^ s23h;
    const c4l = s4l ^ s9l ^ s14l ^ s19l ^ s24l;
    const c4h = s4h ^ s9h ^ s14h ^ s19h ^ s24h;

    const d0l = c4l ^ ((c1l << 1) | (c1h >>> 31));
    const d0h = c4h ^ ((c1h << 1) | (c1l >>> 31));
    const d1l = c0l ^ ((c2l << 1) | (c2h >>> 31));
    const d1h = c0h ^ ((c2h << 1) | (c2l >>> 31));
    const d2l = c1l ^ ((c3l << 1) | (c3h >>> 31));
    const d2h = c1h ^ ((c3h << 1) | (c3l >>> 31));
    const d3l = c2l ^ ((c4l << 1) | (c4h >>> 31));
    const d3h = c2h ^ ((c4h << 1) | (c4l >>> 31));
    const d4l = c3l ^ ((c0l << 1) | (c0h >>> 31));
    const d4h = c3h ^ ((c0h << 1) | (c0l >>> 31));

    // Rho + Pi (unrolled from RHO_OFFSETS and PI_TARGET)
    let tl;
    let th;
    b0l = s0l ^ d0l;
    b0h = s0h ^ d0h;
    tl = s1l ^ d1l;
    th = s1h ^ d1h;
    b10l = (tl << 1) | (th >>> 31);
    b10h = (th << 1) | (tl >>> 31);
    tl = s2l ^ d2l;
    th = s2h ^ d2h;
    b20l = (th << 30) | (tl >>> 2);
    b20h = (tl << 30) | (th >>> 2);
    tl = s3l ^ d3l;
    th = s3h ^ d3h;
    b5l = (tl << 28) | (th >>> 4);
    b5h = (th << 28) | (tl >>> 4);
    tl = s4l ^ d4l;
    th = s4h ^ d4h;
    b15l = (tl << 27) | (th >>> 5);
    b15h = (th << 27) | (tl >>> 5);
    tl = s5l ^ d0l;
    th = s5h ^ d0h;
    b16l = (th << 4) | (tl >>> 28);
    b16h = (tl << 4) | (th >>> 28);
    tl = s6l ^ d1l;
    th = s6h ^ d1h;
    b1l = (th << 12) | (tl >>> 20);
    b1h = (tl << 12) | (th >>> 20);
    tl = s7l ^ d2l;
    th = s7h ^ d2h;
    b11l = (tl << 6) | (th >>> 26);
    b11h = (th << 6) | (tl >>> 26);
    tl = s8l ^ d3l;
    th = s8h ^ d3h;
    b21l = (th << 23) | (tl >>> 9);
    b21h = (tl << 23) | (th >>> 9);
    tl = s9l ^ d4l;
    th = s9h ^ d4h;
    b6l = (tl << 20) | (th >>> 12);
    b6h = (th << 20) | (tl >>> 12);
    tl = s10l ^ d0l;
    th = s10h ^ d0h;
    b7l = (tl << 3) | (th >>> 29);
    b7h = (th << 3) | (tl >>> 29);
    tl = s11l ^ d1l;
    th = s11h ^ d1h;
    b17l = (tl << 10) | (th >>> 22);
    b17h = (th << 10) | (tl >>> 22);
    tl = s12l ^ d2l;
    th = s12h ^ d2h;
    b2l = (th << 11) | (tl >>> 21);
    b2h = (tl << 11) | (th >>> 21);
    tl = s13l ^ d3l;
    th = s13h ^ d3h;
    b12l = (tl << 25) | (th >>> 7);
    b12h = (th << 25) | (tl >>> 7);
    tl = s14l ^ d4l;
    th = s14h ^ d4h;
    b22l = (th << 7) | (tl >>> 25);
    b22h = (tl << 7) | (th >>> 25);
    tl = s15l ^ d0l;
    th = s15h ^ d0h;
    b23l = (th << 9) | (tl >>> 23);
    b23h = (tl << 9) | (th >>> 23);
    tl = s16l ^ d1l;
    th = s16h ^ d1h;
    b8l = (th << 13) | (tl >>> 19);
    b8h = (tl << 13) | (th >>> 19);
    tl = s17l ^ d2l;
    th = s17h ^ d2h;
    b18l = (tl << 15) | (th >>> 17);
    b18h = (th << 15) | (tl >>> 17);
    tl = s18l ^ d3l;
    th = s18h ^ d3h;
    b3l = (tl << 21) | (th >>> 11);
    b3h = (th << 21) | (tl >>> 11);
    tl = s19l ^ d4l;
    th = s19h ^ d4h;
    b13l = (tl << 8) | (th >>> 24);
    b13h = (th << 8) | (tl >>> 24);
    tl = s20l ^ d0l;
    th = s20h ^ d0h;
    b14l = (tl << 18) | (th >>> 14);
    b14h = (th << 18) | (tl >>> 14);
    tl = s21l ^ d1l;
    th = s21h ^ d1h;
    b24l = (tl << 2) | (th >>> 30);
    b24h = (th << 2) | (tl >>> 30);
    tl = s22l ^ d2l;
    th = s22h ^ d2h;
    b9l = (th << 29) | (tl >>> 3);
    b9h = (tl << 29) | (th >>> 3);
    tl = s23l ^ d3l;
    th = s23h ^ d3h;
    b19l = (th << 24) | (tl >>> 8);
    b19h = (tl << 24) | (th >>> 8);
    tl = s24l ^ d4l;
    th = s24h ^ d4h;
    b4l = (tl << 14) | (th >>> 18);
    b4h = (th << 14) | (tl >>> 18);

    // Chi
    s0l = b0l ^ (~b1l & b2l);
    s0h = b0h ^ (~b1h & b2h);
    s1l = b1l ^ (~b2l & b3l);
    s1h = b1h ^ (~b2h & b3h);
    s2l = b2l ^ (~b3l & b4l);
    s2h = b2h ^ (~b3h & b4h);
    s3l = b3l ^ (~b4l & b0l);
    s3h = b3h ^ (~b4h & b0h);
    s4l = b4l ^ (~b0l & b1l);
    s4h = b4h ^ (~b0h & b1h);

    s5l = b5l ^ (~b6l & b7l);
    s5h = b5h ^ (~b6h & b7h);
    s6l = b6l ^ (~b7l & b8l);
    s6h = b6h ^ (~b7h & b8h);
    s7l = b7l ^ (~b8l & b9l);
    s7h = b7h ^ (~b8h & b9h);
    s8l = b8l ^ (~b9l & b5l);
    s8h = b8h ^ (~b9h & b5h);
    s9l = b9l ^ (~b5l & b6l);
    s9h = b9h ^ (~b5h & b6h);

    s10l = b10l ^ (~b11l & b12l);
    s10h = b10h ^ (~b11h & b12h);
    s11l = b11l ^ (~b12l & b13l);
    s11h = b11h ^ (~b12h & b13h);
    s12l = b12l ^ (~b13l & b14l);
    s12h = b12h ^ (~b13h & b14h);
    s13l = b13l ^ (~b14l & b10l);
    s13h = b13h ^ (~b14h & b10h);
    s14l = b14l ^ (~b10l & b11l);
    s14h = b14h ^ (~b10h & b11h);

    s15l = b15l ^ (~b16l & b17l);
    s15h = b15h ^ (~b16h & b17h);
    s16l = b16l ^ (~b17l & b18l);
    s16h = b16h ^ (~b17h & b18h);
    s17l = b17l ^ (~b18l & b19l);
    s17h = b17h ^ (~b18h & b19h);
    s18l = b18l ^ (~b19l & b15l);
    s18h = b18h ^ (~b19h & b15h);
    s19l = b19l ^ (~b15l & b16l);
    s19h = b19h ^ (~b15h & b16h);

    s20l = b20l ^ (~b21l & b22l);
    s20h = b20h ^ (~b21h & b22h);
    s21l = b21l ^ (~b22l & b23l);
    s21h = b21h ^ (~b22h & b23h);
    s22l = b22l ^ (~b23l & b24l);
    s22h = b22h ^ (~b23h & b24h);
    s23l = b23l ^ (~b24l & b20l);
    s23h = b23h ^ (~b24h & b20h);
    s24l = b24l ^ (~b20l & b21l);
    s24h = b24h ^ (~b20h & b21h);

    // Iota
    s0l ^= RC_LO[round];
    s0h ^= RC_HI[round];
  }

  stateLo[0] = s0l;
  stateHi[0] = s0h;
  stateLo[1] = s1l;
  stateHi[1] = s1h;
  stateLo[2] = s2l;
  stateHi[2] = s2h;
  stateLo[3] = s3l;
  stateHi[3] = s3h;
  stateLo[4] = s4l;
  stateHi[4] = s4h;
  stateLo[5] = s5l;
  stateHi[5] = s5h;
  stateLo[6] = s6l;
  stateHi[6] = s6h;
  stateLo[7] = s7l;
  stateHi[7] = s7h;
  stateLo[8] = s8l;
  stateHi[8] = s8h;
  stateLo[9] = s9l;
  stateHi[9] = s9h;
  stateLo[10] = s10l;
  stateHi[10] = s10h;
  stateLo[11] = s11l;
  stateHi[11] = s11h;
  stateLo[12] = s12l;
  stateHi[12] = s12h;
  stateLo[13] = s13l;
  stateHi[13] = s13h;
  stateLo[14] = s14l;
  stateHi[14] = s14h;
  stateLo[15] = s15l;
  stateHi[15] = s15h;
  stateLo[16] = s16l;
  stateHi[16] = s16h;
  stateLo[17] = s17l;
  stateHi[17] = s17h;
  stateLo[18] = s18l;
  stateHi[18] = s18h;
  stateLo[19] = s19l;
  stateHi[19] = s19h;
  stateLo[20] = s20l;
  stateHi[20] = s20h;
  stateLo[21] = s21l;
  stateHi[21] = s21h;
  stateLo[22] = s22l;
  stateHi[22] = s22h;
  stateLo[23] = s23l;
  stateHi[23] = s23h;
  stateLo[24] = s24l;
  stateHi[24] = s24h;
}

function absorbAndPermuteBytes(bytes, stateHi, stateLo) {
  const len = bytes.length;
  let offset = 0;

  // Absorb full 136-byte blocks
  while (offset + KECCAK_RATE_BYTES <= len) {
    for (let lane = 0; lane < 17; lane += 1) {
      const p = offset + (lane << 3);
      stateLo[lane] ^= bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16) | (bytes[p + 3] << 24);
      stateHi[lane] ^=
        bytes[p + 4] | (bytes[p + 5] << 8) | (bytes[p + 6] << 16) | (bytes[p + 7] << 24);
    }
    keccakF1600(stateHi, stateLo);
    offset += KECCAK_RATE_BYTES;
  }

  // Final padded block (pad10*1 with Ethereum Keccak domain byte 0x01)
  const rem = len - offset;
  const fullLanes = rem >>> 3;
  for (let lane = 0; lane < fullLanes; lane += 1) {
    const p = offset + (lane << 3);
    stateLo[lane] ^= bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16) | (bytes[p + 3] << 24);
    stateHi[lane] ^=
      bytes[p + 4] | (bytes[p + 5] << 8) | (bytes[p + 6] << 16) | (bytes[p + 7] << 24);
  }
  for (let i = fullLanes << 3; i < rem; i += 1) {
    const b = bytes[offset + i];
    const lane = i >>> 3;
    const shift = (i & 3) << 3;
    if ((i & 4) === 0) stateLo[lane] ^= b << shift;
    else stateHi[lane] ^= b << shift;
  }
  const padLane = rem >>> 3;
  const padShift = (rem & 3) << 3;
  if ((rem & 4) === 0) stateLo[padLane] ^= 0x01 << padShift;
  else stateHi[padLane] ^= 0x01 << padShift;
  stateHi[16] ^= 0x80000000;

  keccakF1600(stateHi, stateLo);
}

function squeezeHex(stateHi, stateLo) {
  let out = '0x';
  for (let lane = 0; lane < 4; lane += 1) {
    const lo = stateLo[lane];
    const hi = stateHi[lane];
    out +=
      BYTE_HEX[lo & 0xff] +
      BYTE_HEX[(lo >>> 8) & 0xff] +
      BYTE_HEX[(lo >>> 16) & 0xff] +
      BYTE_HEX[(lo >>> 24) & 0xff] +
      BYTE_HEX[hi & 0xff] +
      BYTE_HEX[(hi >>> 8) & 0xff] +
      BYTE_HEX[(hi >>> 16) & 0xff] +
      BYTE_HEX[(hi >>> 24) & 0xff];
  }
  return out;
}

function keccak256BytesToHex(bytes) {
  const owned = !keccakStateInUse;
  if (owned) keccakStateInUse = true;
  try {
    const stateLo = owned ? STATE_LO : new Uint32Array(25);
    const stateHi = owned ? STATE_HI : new Uint32Array(25);
    absorbAndPermuteBytes(bytes, stateHi, stateLo);
    return squeezeHex(stateHi, stateLo);
  } finally {
    if (owned) {
      STATE_LO.fill(0);
      STATE_HI.fill(0);
      keccakStateInUse = false;
    }
  }
}

/**
 * Compute raw 32-byte Keccak-256 digest of a Uint8Array (reentrancy- & exception-safe).
 * @param {Uint8Array} inputBytes
 * @returns {Uint8Array}
 */
export function keccak256Bytes(inputBytes) {
  const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes || 0);
  const owned = !keccakStateInUse;
  if (owned) keccakStateInUse = true;
  try {
    const stateLo = owned ? STATE_LO : new Uint32Array(25);
    const stateHi = owned ? STATE_HI : new Uint32Array(25);
    absorbAndPermuteBytes(bytes, stateHi, stateLo);

    const out = new Uint8Array(32);
    for (let lane = 0; lane < 4; lane += 1) {
      const lo = stateLo[lane];
      const hi = stateHi[lane];
      const p = lane << 3;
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
  } finally {
    if (owned) {
      STATE_LO.fill(0);
      STATE_HI.fill(0);
      keccakStateInUse = false;
    }
  }
}

export function bytesToHex(bytes, withPrefix = false) {
  let out = withPrefix ? '0x' : '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += BYTE_HEX[bytes[i]];
  }
  return out;
}

function hexToBytesSlow(hexInput) {
  const cleaned = hexInput.trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(cleaned)) {
    return null;
  }
  const out = new Uint8Array(cleaned.length >>> 1);
  for (let i = 0; i < out.length; i += 1) {
    const c0 = cleaned.charCodeAt(i << 1);
    const c1 = cleaned.charCodeAt((i << 1) + 1);
    out[i] = (HEX_LUT[c0] << 4) | HEX_LUT[c1];
  }
  return out;
}

export function hexToBytes(hexInput) {
  if (typeof hexInput !== 'string') return null;
  let start = 0;
  let end = hexInput.length;
  while (start < end) {
    const c = hexInput.charCodeAt(start);
    if (c >= 128) return hexToBytesSlow(hexInput);
    if (!isAsciiWhitespace(c)) break;
    start += 1;
  }
  while (end > start) {
    const c = hexInput.charCodeAt(end - 1);
    if (c >= 128) return hexToBytesSlow(hexInput);
    if (!isAsciiWhitespace(c)) break;
    end -= 1;
  }
  if (
    end - start >= 2 &&
    hexInput.charCodeAt(start) === 48 &&
    (hexInput.charCodeAt(start + 1) === 120 || hexInput.charCodeAt(start + 1) === 88)
  ) {
    start += 2;
  }
  const len = end - start;
  if (len === 0) return new Uint8Array(0);
  if ((len & 1) !== 0) {
    return hexToBytesSlow(hexInput);
  }
  const byteLen = len >>> 1;
  const out = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i += 1) {
    const idx = start + (i << 1);
    const c0 = hexInput.charCodeAt(idx);
    const c1 = hexInput.charCodeAt(idx + 1);
    if (c0 >= 128 || c1 >= 128) return hexToBytesSlow(hexInput);
    const hi = HEX_LUT[c0];
    const lo = HEX_LUT[c1];
    if (hi < 0 || lo < 0) return hexToBytesSlow(hexInput);
    out[i] = (hi << 4) | lo;
  }
  return out;
}

/**
 * Compute 0x-prefixed Keccak-256 hex digest from bytes, UTF-8 text, or hex input.
 * Rejects malformed 0x-prefixed hex strings (odd length or non-hex chars) instead
 * of silently hashing them as UTF-8 text. Reentrancy- and exception-safe.
 * @param {Uint8Array|string} data
 */
export function keccak256Hex(data) {
  if (data instanceof Uint8Array) {
    return keccak256BytesToHex(data);
  }
  if (typeof data === 'string') {
    let start = 0;
    while (start < data.length && isAsciiWhitespace(data.charCodeAt(start))) start += 1;
    if (
      (start + 1 < data.length &&
        data.charCodeAt(start) === 48 &&
        (data.charCodeAt(start + 1) === 120 || data.charCodeAt(start + 1) === 88)) ||
      (start < data.length && data.charCodeAt(start) >= 128 && /^0x/i.test(data.trim()))
    ) {
      const parsed = hexToBytes(data);
      if (parsed === null) {
        throw new Error('Invalid 0x-prefixed hexadecimal input for keccak256Hex.');
      }
      return keccak256BytesToHex(parsed);
    }
    return keccak256Utf8(data);
  }
  return keccak256Utf8(String(data ?? ''));
}

/**
 * Compute 0x-prefixed Keccak-256 hex digest specifically over UTF-8 text.
 * Reentrancy- and exception-safe.
 * @param {string} text
 */
export function keccak256Utf8(text) {
  const str = typeof text === 'string' ? text : String(text ?? '');
  const owned = !keccakStateInUse;
  if (owned) keccakStateInUse = true;
  try {
    const stateLo = owned ? STATE_LO : new Uint32Array(25);
    const stateHi = owned ? STATE_HI : new Uint32Array(25);
    const len = str.length;
    if (len < KECCAK_RATE_BYTES) {
      let ascii = true;
      for (let i = 0; i < len; i += 1) {
        const c = str.charCodeAt(i);
        if (c >= 0x80) {
          ascii = false;
          break;
        }
        const lane = i >>> 3;
        const shift = (i & 3) << 3;
        if ((i & 4) === 0) stateLo[lane] |= c << shift;
        else stateHi[lane] |= c << shift;
      }
      if (ascii) {
        const padLane = len >>> 3;
        const padShift = (len & 3) << 3;
        if ((len & 4) === 0) stateLo[padLane] ^= 0x01 << padShift;
        else stateHi[padLane] ^= 0x01 << padShift;
        stateHi[16] ^= 0x80000000;
        keccakF1600(stateHi, stateLo);
        return squeezeHex(stateHi, stateLo);
      }
      stateLo.fill(0);
      stateHi.fill(0);
    }
    absorbAndPermuteBytes(UTF8_ENCODER.encode(str), stateHi, stateLo);
    return squeezeHex(stateHi, stateLo);
  } finally {
    if (owned) {
      STATE_LO.fill(0);
      STATE_HI.fill(0);
      keccakStateInUse = false;
    }
  }
}

function inspectAddressCore(address) {
  if (typeof address !== 'string') return null;
  let start = 0;
  let end = address.length;
  while (start < end) {
    const c = address.charCodeAt(start);
    if (c >= 128) {
      const trimmed = address.trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return null;
      return inspectAddressCore(trimmed);
    }
    if (!isAsciiWhitespace(c)) break;
    start += 1;
  }
  while (end > start) {
    const c = address.charCodeAt(end - 1);
    if (c >= 128) {
      const trimmed = address.trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return null;
      return inspectAddressCore(trimmed);
    }
    if (!isAsciiWhitespace(c)) break;
    end -= 1;
  }
  if (
    end - start !== 42 ||
    address.charCodeAt(start) !== 48 ||
    address.charCodeAt(start + 1) !== 120
  ) {
    return null;
  }
  const bodyStart = start + 2;
  let hasLower = false;
  let hasUpper = false;
  const owned = !keccakStateInUse;
  if (owned) keccakStateInUse = true;
  try {
    const stateLo = owned ? STATE_LO : new Uint32Array(25);
    const stateHi = owned ? STATE_HI : new Uint32Array(25);
    for (let lane = 0; lane < 5; lane += 1) {
      const p = bodyStart + (lane << 3);
      let loWord = 0;
      let hiWord = 0;
      for (let j = 0; j < 4; j += 1) {
        const c = address.charCodeAt(p + j);
        if (c >= 128) return null;
        const nib = HEX_LUT[c];
        if (nib < 0) return null;
        if (c >= 97) hasLower = true;
        else if (c >= 65) hasUpper = true;
        loWord |= LOWER_HEX_CODES[nib] << (j << 3);
      }
      for (let j = 0; j < 4; j += 1) {
        const c = address.charCodeAt(p + 4 + j);
        if (c >= 128) return null;
        const nib = HEX_LUT[c];
        if (nib < 0) return null;
        if (c >= 97) hasLower = true;
        else if (c >= 65) hasUpper = true;
        hiWord |= LOWER_HEX_CODES[nib] << (j << 3);
      }
      stateLo[lane] = loWord;
      stateHi[lane] = hiWord;
    }
    stateLo[5] = 0x01;
    stateHi[16] = 0x80000000;
    keccakF1600(stateHi, stateLo);

    let checksummed = '0x';
    let matchesInput = true;
    for (let i = 0; i < 40; i += 1) {
      const c = address.charCodeAt(bodyStart + i);
      const nib = HEX_LUT[c];
      if (nib < 10) {
        checksummed += LOWER_HEX_CHARS[nib];
      } else {
        const byteIdx = i >>> 1;
        const word = (byteIdx & 4) === 0 ? stateLo[byteIdx >>> 3] : stateHi[byteIdx >>> 3];
        const hashByte = (word >>> ((byteIdx & 3) << 3)) & 0xff;
        const hashNibble = (i & 1) === 0 ? hashByte >>> 4 : hashByte & 0x0f;
        const upper = hashNibble >= 8;
        checksummed += upper ? UPPER_HEX_CHARS[nib] : LOWER_HEX_CHARS[nib];
        const expectedCode = upper ? 55 + nib : 87 + nib;
        if (c !== expectedCode) matchesInput = false;
      }
    }
    const isMixedCase = hasLower && hasUpper;
    return {
      validSyntax: true,
      isMixedCase,
      checksumValid: !isMixedCase || matchesInput,
      expectedChecksum: checksummed,
    };
  } finally {
    if (owned) {
      STATE_LO.fill(0);
      STATE_HI.fill(0);
      keccakStateInUse = false;
    }
  }
}

/**
 * Compute EIP-55 mixed-case checksum address from a 20-byte 0x hex address.
 * Returns null if the address is not a valid 40-hex-char EVM address.
 * @param {string} address
 */
export function toChecksumAddress(address) {
  const res = inspectAddressCore(address);
  return res ? res.expectedChecksum : null;
}

/**
 * Verify whether a mixed-case EVM address matches its canonical EIP-55 checksum.
 * Returns { validSyntax, isMixedCase, checksumValid, expectedChecksum }.
 * @param {string} address
 */
export function inspectEip55Checksum(address) {
  return (
    inspectAddressCore(address) || {
      validSyntax: false,
      isMixedCase: false,
      checksumValid: false,
      expectedChecksum: null,
    }
  );
}
