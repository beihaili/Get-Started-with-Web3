/**
 * Pure, deterministic Bitcoin Script compiler, disassembler, and step-by-step stack VM.
 * Includes pure-JS SHA-256, RIPEMD-160, and SHA-1 for authentic OP_HASH160 / OP_HASH256 / OP_SHA256.
 * Zero network calls, zero React/DOM dependencies.
 */

export const MAX_SCRIPT_SIZE = 10000;
export const MAX_STACK_SIZE = 1000;
export const MAX_ELEMENT_SIZE = 520;
export const MAX_OPS_PER_SCRIPT = 201;
export const MAX_MULTISIG_KEYS = 20;
const LOCKTIME_THRESHOLD = 500_000_000;
const SEQUENCE_LOCKTIME_DISABLE_FLAG = 0x80000000;
const SEQUENCE_LOCKTIME_TYPE_FLAG = 0x00400000;
const SEQUENCE_LOCKTIME_MASK = 0x0000ffff;

const BYTE_HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const UTF8_ENCODER = new TextEncoder();
const EMPTY_BYTES = new Uint8Array(0);
const EMPTY_SET = new Set();
const SINGLE_BYTE_CHUNKS = Array.from({ length: 256 }, (_, i) => Uint8Array.of(i));

// Lookup table for ASCII hex digits -> nibble 0..15, or -1 for non-hex
const HEX_LUT = new Int8Array(128).fill(-1);
for (let i = 0; i <= 9; i += 1) HEX_LUT[48 + i] = i;
for (let i = 0; i < 6; i += 1) {
  HEX_LUT[65 + i] = 10 + i;
  HEX_LUT[97 + i] = 10 + i;
}

// Reentrancy-guarded scratch buffers for pure-JS hash primitives.
// Fast path reuses per-algorithm module buffers and zeroes them in `finally`;
// any reentrant invocation allocates fresh per-call buffers for full isolation.
const SHA256_W = new Uint32Array(64);
const SHA256_PAD = new Uint8Array(128);
let sha256ScratchInUse = false;

const RMD_W = new Uint32Array(16);
const RMD_PAD = new Uint8Array(128);
let rmdScratchInUse = false;

const SHA1_W = new Uint32Array(80);
const SHA1_PAD = new Uint8Array(128);
let sha1ScratchInUse = false;

function isAsciiWhitespace(code) {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12;
}

export function bytesToHex(bytes) {
  if (!bytes || bytes.length === 0) return '';
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += BYTE_HEX[bytes[i]];
  }
  return out;
}

function hexToBytesSlow(hex) {
  const cleaned = hex.trim().replace(/^0x/i, '').replace(/\s+/g, '');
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

export function hexToBytes(hex) {
  if (typeof hex !== 'string') return null;
  let start = 0;
  let end = hex.length;
  while (start < end) {
    const c = hex.charCodeAt(start);
    if (c >= 128) return hexToBytesSlow(hex);
    if (!isAsciiWhitespace(c)) break;
    start += 1;
  }
  while (end > start) {
    const c = hex.charCodeAt(end - 1);
    if (c >= 128) return hexToBytesSlow(hex);
    if (!isAsciiWhitespace(c)) break;
    end -= 1;
  }
  if (
    end - start >= 2 &&
    hex.charCodeAt(start) === 48 &&
    (hex.charCodeAt(start + 1) === 120 || hex.charCodeAt(start + 1) === 88)
  ) {
    start += 2;
  }
  const len = end - start;
  if (len === 0) return new Uint8Array(0);
  if ((len & 1) !== 0) {
    return hexToBytesSlow(hex);
  }
  const byteLen = len >>> 1;
  const out = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i += 1) {
    const idx = start + (i << 1);
    const c0 = hex.charCodeAt(idx);
    const c1 = hex.charCodeAt(idx + 1);
    if (c0 >= 128 || c1 >= 128) return hexToBytesSlow(hex);
    const hi = HEX_LUT[c0];
    const lo = HEX_LUT[c1];
    if (hi < 0 || lo < 0) return hexToBytesSlow(hex);
    out[i] = (hi << 4) | lo;
  }
  return out;
}

export function utf8ToBytes(text) {
  return UTF8_ENCODER.encode(String(text ?? ''));
}

// ============================================================================
// Pure-JS Cryptographic Hash Primitives (SHA-256, RIPEMD-160, SHA-1)
// ============================================================================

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

function fillPaddedBlock64(padded, bytes, len, paddedLen, bigEndianLen) {
  padded.set(bytes, 0);
  padded[len] = 0x80;
  const bitLen = len * 8;
  const hiBits = Math.floor(bitLen / 0x100000000) >>> 0;
  const loBits = bitLen >>> 0;
  if (bigEndianLen) {
    padded[paddedLen - 8] = (hiBits >>> 24) & 0xff;
    padded[paddedLen - 7] = (hiBits >>> 16) & 0xff;
    padded[paddedLen - 6] = (hiBits >>> 8) & 0xff;
    padded[paddedLen - 5] = hiBits & 0xff;
    padded[paddedLen - 4] = (loBits >>> 24) & 0xff;
    padded[paddedLen - 3] = (loBits >>> 16) & 0xff;
    padded[paddedLen - 2] = (loBits >>> 8) & 0xff;
    padded[paddedLen - 1] = loBits & 0xff;
  } else {
    padded[paddedLen - 8] = loBits & 0xff;
    padded[paddedLen - 7] = (loBits >>> 8) & 0xff;
    padded[paddedLen - 6] = (loBits >>> 16) & 0xff;
    padded[paddedLen - 5] = (loBits >>> 24) & 0xff;
    padded[paddedLen - 4] = hiBits & 0xff;
    padded[paddedLen - 3] = (hiBits >>> 8) & 0xff;
    padded[paddedLen - 2] = (hiBits >>> 16) & 0xff;
    padded[paddedLen - 1] = (hiBits >>> 24) & 0xff;
  }
}

function sha256Compute(padded, paddedLen, w) {
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const p = offset + (i << 2);
      w[i] = (padded[p] << 24) | (padded[p + 1] << 16) | (padded[p + 2] << 8) | padded[p + 3];
    }
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let hh = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + hh) | 0;
  }

  const out = new Uint8Array(32);
  out[0] = (h0 >>> 24) & 0xff;
  out[1] = (h0 >>> 16) & 0xff;
  out[2] = (h0 >>> 8) & 0xff;
  out[3] = h0 & 0xff;
  out[4] = (h1 >>> 24) & 0xff;
  out[5] = (h1 >>> 16) & 0xff;
  out[6] = (h1 >>> 8) & 0xff;
  out[7] = h1 & 0xff;
  out[8] = (h2 >>> 24) & 0xff;
  out[9] = (h2 >>> 16) & 0xff;
  out[10] = (h2 >>> 8) & 0xff;
  out[11] = h2 & 0xff;
  out[12] = (h3 >>> 24) & 0xff;
  out[13] = (h3 >>> 16) & 0xff;
  out[14] = (h3 >>> 8) & 0xff;
  out[15] = h3 & 0xff;
  out[16] = (h4 >>> 24) & 0xff;
  out[17] = (h4 >>> 16) & 0xff;
  out[18] = (h4 >>> 8) & 0xff;
  out[19] = h4 & 0xff;
  out[20] = (h5 >>> 24) & 0xff;
  out[21] = (h5 >>> 16) & 0xff;
  out[22] = (h5 >>> 8) & 0xff;
  out[23] = h5 & 0xff;
  out[24] = (h6 >>> 24) & 0xff;
  out[25] = (h6 >>> 16) & 0xff;
  out[26] = (h6 >>> 8) & 0xff;
  out[27] = h6 & 0xff;
  out[28] = (h7 >>> 24) & 0xff;
  out[29] = (h7 >>> 16) & 0xff;
  out[30] = (h7 >>> 8) & 0xff;
  out[31] = h7 & 0xff;
  return out;
}

/**
 * Pure-JS SHA-256 digest (reentrancy- and exception-safe).
 * @param {Uint8Array} input
 * @returns {Uint8Array}
 */
export function sha256Bytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
  const owned = !sha256ScratchInUse;
  if (owned) sha256ScratchInUse = true;
  let usedScratchPad = false;
  try {
    const len = bytes.length;
    const paddedLen = (len + 9 + 63) & ~63;
    let padded;
    if (owned && paddedLen <= 128) {
      usedScratchPad = true;
      padded = SHA256_PAD;
    } else {
      padded = new Uint8Array(paddedLen);
    }
    fillPaddedBlock64(padded, bytes, len, paddedLen, true);
    return sha256Compute(padded, paddedLen, owned ? SHA256_W : new Uint32Array(64));
  } finally {
    if (owned) {
      if (usedScratchPad) SHA256_PAD.fill(0);
      SHA256_W.fill(0);
      sha256ScratchInUse = false;
    }
  }
}

const RMD_ZL = new Uint8Array([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2,
  14, 11, 8, 3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12, 1, 9, 11, 10, 0, 8, 12, 4, 13, 3,
  7, 15, 14, 5, 6, 2, 4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13,
]);
const RMD_ZR = new Uint8Array([
  5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12, 6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4,
  9, 1, 2, 15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13, 8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2,
  13, 9, 7, 10, 14, 12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11,
]);
const RMD_SL = new Uint8Array([
  11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8, 7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9,
  11, 7, 13, 12, 11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5, 11, 12, 14, 15, 14, 15, 9,
  8, 9, 14, 5, 6, 8, 6, 5, 12, 9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6,
]);
const RMD_SR = new Uint8Array([
  8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6, 9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7,
  6, 15, 13, 11, 9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5, 15, 5, 8, 11, 14, 14, 6,
  14, 6, 9, 12, 9, 12, 5, 15, 8, 8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11,
]);
const RMD_KL = new Int32Array([0x00000000, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e]);
const RMD_KR = new Int32Array([0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0x00000000]);

function ripemd160Compute(padded, paddedLen, words) {
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const p = offset + (i << 2);
      words[i] = padded[p] | (padded[p + 1] << 8) | (padded[p + 2] << 16) | (padded[p + 3] << 24);
    }
    let al = h0;
    let bl = h1;
    let cl = h2;
    let dl = h3;
    let el = h4;
    let ar = h0;
    let br = h1;
    let cr = h2;
    let dr = h3;
    let er = h4;

    let j = 0;
    let tl;
    let tr;
    let sl;
    let sr;
    let xl;
    let xr;

    // Round 0: j = 0..15
    for (; j < 16; j += 1) {
      xl = (al + (bl ^ cl ^ dl) + words[RMD_ZL[j]] + RMD_KL[0]) | 0;
      sl = RMD_SL[j];
      tl = (((xl << sl) | (xl >>> (32 - sl))) + el) | 0;
      al = el;
      el = dl;
      dl = (cl << 10) | (cl >>> 22);
      cl = bl;
      bl = tl;

      xr = (ar + (br ^ (cr | ~dr)) + words[RMD_ZR[j]] + RMD_KR[0]) | 0;
      sr = RMD_SR[j];
      tr = (((xr << sr) | (xr >>> (32 - sr))) + er) | 0;
      ar = er;
      er = dr;
      dr = (cr << 10) | (cr >>> 22);
      cr = br;
      br = tr;
    }
    // Round 1: j = 16..31
    for (; j < 32; j += 1) {
      xl = (al + ((bl & cl) | (~bl & dl)) + words[RMD_ZL[j]] + RMD_KL[1]) | 0;
      sl = RMD_SL[j];
      tl = (((xl << sl) | (xl >>> (32 - sl))) + el) | 0;
      al = el;
      el = dl;
      dl = (cl << 10) | (cl >>> 22);
      cl = bl;
      bl = tl;

      xr = (ar + ((br & dr) | (cr & ~dr)) + words[RMD_ZR[j]] + RMD_KR[1]) | 0;
      sr = RMD_SR[j];
      tr = (((xr << sr) | (xr >>> (32 - sr))) + er) | 0;
      ar = er;
      er = dr;
      dr = (cr << 10) | (cr >>> 22);
      cr = br;
      br = tr;
    }
    // Round 2: j = 32..47
    for (; j < 48; j += 1) {
      xl = (al + ((bl | ~cl) ^ dl) + words[RMD_ZL[j]] + RMD_KL[2]) | 0;
      sl = RMD_SL[j];
      tl = (((xl << sl) | (xl >>> (32 - sl))) + el) | 0;
      al = el;
      el = dl;
      dl = (cl << 10) | (cl >>> 22);
      cl = bl;
      bl = tl;

      xr = (ar + ((br | ~cr) ^ dr) + words[RMD_ZR[j]] + RMD_KR[2]) | 0;
      sr = RMD_SR[j];
      tr = (((xr << sr) | (xr >>> (32 - sr))) + er) | 0;
      ar = er;
      er = dr;
      dr = (cr << 10) | (cr >>> 22);
      cr = br;
      br = tr;
    }
    // Round 3: j = 48..63
    for (; j < 64; j += 1) {
      xl = (al + ((bl & dl) | (cl & ~dl)) + words[RMD_ZL[j]] + RMD_KL[3]) | 0;
      sl = RMD_SL[j];
      tl = (((xl << sl) | (xl >>> (32 - sl))) + el) | 0;
      al = el;
      el = dl;
      dl = (cl << 10) | (cl >>> 22);
      cl = bl;
      bl = tl;

      xr = (ar + ((br & cr) | (~br & dr)) + words[RMD_ZR[j]] + RMD_KR[3]) | 0;
      sr = RMD_SR[j];
      tr = (((xr << sr) | (xr >>> (32 - sr))) + er) | 0;
      ar = er;
      er = dr;
      dr = (cr << 10) | (cr >>> 22);
      cr = br;
      br = tr;
    }
    // Round 4: j = 64..79
    for (; j < 80; j += 1) {
      xl = (al + (bl ^ (cl | ~dl)) + words[RMD_ZL[j]] + RMD_KL[4]) | 0;
      sl = RMD_SL[j];
      tl = (((xl << sl) | (xl >>> (32 - sl))) + el) | 0;
      al = el;
      el = dl;
      dl = (cl << 10) | (cl >>> 22);
      cl = bl;
      bl = tl;

      xr = (ar + (br ^ cr ^ dr) + words[RMD_ZR[j]] + RMD_KR[4]) | 0;
      sr = RMD_SR[j];
      tr = (((xr << sr) | (xr >>> (32 - sr))) + er) | 0;
      ar = er;
      er = dr;
      dr = (cr << 10) | (cr >>> 22);
      cr = br;
      br = tr;
    }

    const t = (h1 + cl + dr) | 0;
    h1 = (h2 + dl + er) | 0;
    h2 = (h3 + el + ar) | 0;
    h3 = (h4 + al + br) | 0;
    h4 = (h0 + bl + cr) | 0;
    h0 = t;
  }

  const out = new Uint8Array(20);
  out[0] = h0 & 0xff;
  out[1] = (h0 >>> 8) & 0xff;
  out[2] = (h0 >>> 16) & 0xff;
  out[3] = (h0 >>> 24) & 0xff;
  out[4] = h1 & 0xff;
  out[5] = (h1 >>> 8) & 0xff;
  out[6] = (h1 >>> 16) & 0xff;
  out[7] = (h1 >>> 24) & 0xff;
  out[8] = h2 & 0xff;
  out[9] = (h2 >>> 8) & 0xff;
  out[10] = (h2 >>> 16) & 0xff;
  out[11] = (h2 >>> 24) & 0xff;
  out[12] = h3 & 0xff;
  out[13] = (h3 >>> 8) & 0xff;
  out[14] = (h3 >>> 16) & 0xff;
  out[15] = (h3 >>> 24) & 0xff;
  out[16] = h4 & 0xff;
  out[17] = (h4 >>> 8) & 0xff;
  out[18] = (h4 >>> 16) & 0xff;
  out[19] = (h4 >>> 24) & 0xff;
  return out;
}

/**
 * Pure-JS RIPEMD-160 digest (reentrancy- and exception-safe).
 * @param {Uint8Array} input
 * @returns {Uint8Array}
 */
export function ripemd160Bytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
  const owned = !rmdScratchInUse;
  if (owned) rmdScratchInUse = true;
  let usedScratchPad = false;
  try {
    const len = bytes.length;
    const paddedLen = (len + 9 + 63) & ~63;
    let padded;
    if (owned && paddedLen <= 128) {
      usedScratchPad = true;
      padded = RMD_PAD;
    } else {
      padded = new Uint8Array(paddedLen);
    }
    fillPaddedBlock64(padded, bytes, len, paddedLen, false);
    return ripemd160Compute(padded, paddedLen, owned ? RMD_W : new Uint32Array(16));
  } finally {
    if (owned) {
      if (usedScratchPad) RMD_PAD.fill(0);
      RMD_W.fill(0);
      rmdScratchInUse = false;
    }
  }
}

function sha1Compute(padded, paddedLen, w) {
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const p = offset + (i << 2);
      w[i] = (padded[p] << 24) | (padded[p + 1] << 16) | (padded[p + 2] << 8) | padded[p + 3];
    }
    for (let i = 16; i < 80; i += 1) {
      const v = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (v << 1) | (v >>> 31);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let i = 0;
    for (; i < 20; i += 1) {
      const temp = (((a << 5) | (a >>> 27)) + ((b & c) | (~b & d)) + e + 0x5a827999 + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    for (; i < 40; i += 1) {
      const temp = (((a << 5) | (a >>> 27)) + (b ^ c ^ d) + e + 0x6ed9eba1 + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    for (; i < 60; i += 1) {
      const temp =
        (((a << 5) | (a >>> 27)) + ((b & c) | (b & d) | (c & d)) + e + 0x8f1bbcdc + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    for (; i < 80; i += 1) {
      const temp = (((a << 5) | (a >>> 27)) + (b ^ c ^ d) + e + 0xca62c1d6 + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  const out = new Uint8Array(20);
  out[0] = (h0 >>> 24) & 0xff;
  out[1] = (h0 >>> 16) & 0xff;
  out[2] = (h0 >>> 8) & 0xff;
  out[3] = h0 & 0xff;
  out[4] = (h1 >>> 24) & 0xff;
  out[5] = (h1 >>> 16) & 0xff;
  out[6] = (h1 >>> 8) & 0xff;
  out[7] = h1 & 0xff;
  out[8] = (h2 >>> 24) & 0xff;
  out[9] = (h2 >>> 16) & 0xff;
  out[10] = (h2 >>> 8) & 0xff;
  out[11] = h2 & 0xff;
  out[12] = (h3 >>> 24) & 0xff;
  out[13] = (h3 >>> 16) & 0xff;
  out[14] = (h3 >>> 8) & 0xff;
  out[15] = h3 & 0xff;
  out[16] = (h4 >>> 24) & 0xff;
  out[17] = (h4 >>> 16) & 0xff;
  out[18] = (h4 >>> 8) & 0xff;
  out[19] = h4 & 0xff;
  return out;
}

/**
 * Pure-JS SHA-1 digest (reentrancy- and exception-safe).
 * @param {Uint8Array} input
 * @returns {Uint8Array}
 */
export function sha1Bytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
  const owned = !sha1ScratchInUse;
  if (owned) sha1ScratchInUse = true;
  let usedScratchPad = false;
  try {
    const len = bytes.length;
    const paddedLen = (len + 9 + 63) & ~63;
    let padded;
    if (owned && paddedLen <= 128) {
      usedScratchPad = true;
      padded = SHA1_PAD;
    } else {
      padded = new Uint8Array(paddedLen);
    }
    fillPaddedBlock64(padded, bytes, len, paddedLen, true);
    return sha1Compute(padded, paddedLen, owned ? SHA1_W : new Uint32Array(80));
  } finally {
    if (owned) {
      if (usedScratchPad) SHA1_PAD.fill(0);
      SHA1_W.fill(0);
      sha1ScratchInUse = false;
    }
  }
}

export function hash160Bytes(input) {
  return ripemd160Bytes(sha256Bytes(input));
}

export function hash256Bytes(input) {
  return sha256Bytes(sha256Bytes(input));
}

// ============================================================================
// CScriptNum & Stack Item Helpers
// ============================================================================

export function encodeScriptNum(num) {
  if (typeof num === 'bigint') {
    if (num === 0n) return new Uint8Array(0);
    const negative = num < 0n;
    let abs = negative ? -num : num;
    const result = [];
    while (abs > 0n) {
      result.push(Number(abs & 0xffn));
      abs >>= 8n;
    }
    if (result[result.length - 1] & 0x80) {
      result.push(negative ? 0x80 : 0x00);
    } else if (negative) {
      result[result.length - 1] |= 0x80;
    }
    return new Uint8Array(result);
  }
  const n = Number(num);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    throw new Error(`Invalid script integer: ${num}`);
  }
  return encodeScriptNum(BigInt(n));
}

export function decodeScriptNum(bytes, maxNumSize = 4, requireMinimal = false) {
  if (!bytes || bytes.length === 0) return { ok: true, value: 0, bigValue: 0n };
  if (bytes.length > maxNumSize) {
    return {
      ok: false,
      code: 'SCRIPTNUM_OVERFLOW',
      message: `Script number exceeds ${maxNumSize}-byte limit (got ${bytes.length} bytes).`,
    };
  }
  if (requireMinimal) {
    const lastByte = bytes[bytes.length - 1];
    if ((lastByte & 0x7f) === 0 && (bytes.length <= 1 || (bytes[bytes.length - 2] & 0x80) === 0)) {
      return {
        ok: false,
        code: 'NON_MINIMAL_SCRIPTNUM',
        message: `Non-minimally encoded Bitcoin Script number (0x${bytesToHex(bytes)}).`,
      };
    }
  }
  let result = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    result |= bytes[i] << (8 * i);
  }
  // If BigInt needed for 5-byte CLTV/CSV values
  if (bytes.length >= 4) {
    let big = 0n;
    for (let i = 0; i < bytes.length; i += 1) {
      big |= BigInt(bytes[i]) << BigInt(8 * i);
    }
    const lastByte = bytes[bytes.length - 1];
    if (lastByte & 0x80) {
      const clearTop = big & ~(0x80n << BigInt(8 * (bytes.length - 1)));
      const signed = clearTop === 0n ? 0n : -clearTop;
      return { ok: true, value: Number(signed), bigValue: signed };
    }
    return { ok: true, value: Number(big), bigValue: big };
  }
  if (bytes[bytes.length - 1] & 0x80) {
    const mask = ~(0x80 << (8 * (bytes.length - 1)));
    const mag = result & mask;
    const signed = mag === 0 ? 0 : -mag;
    return { ok: true, value: signed, bigValue: BigInt(signed) };
  }
  return { ok: true, value: result, bigValue: BigInt(result) };
}

export function castToBool(bytes) {
  if (!bytes || bytes.length === 0) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] !== 0) {
      // Negative zero check (all 0x00 except final byte 0x80)
      if (i === bytes.length - 1 && bytes[i] === 0x80) {
        return false;
      }
      return true;
    }
  }
  return false;
}

function bytesEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function tryPrintableAscii(bytes) {
  if (!bytes || bytes.length < 2 || bytes.length > 80) return null;
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const c = bytes[i];
    if (c < 0x20 || c > 0x7e) return null;
    out += String.fromCharCode(c);
  }
  return out;
}

function formatStackItem(bytes, labelHint = null) {
  const hex = bytesToHex(bytes);
  const numRes = bytes.length <= 5 ? decodeScriptNum(bytes, 5) : null;
  const ascii = tryPrintableAscii(bytes);
  return {
    hex,
    byteLength: bytes.length,
    bool: castToBool(bytes),
    scriptNum: numRes?.ok ? numRes.value : null,
    ascii,
    label: labelHint,
  };
}

// ============================================================================
// Opcode Definitions
// ============================================================================

export const OPCODE_TABLE = {
  OP_0: 0x00,
  OP_FALSE: 0x00,
  OP_PUSHDATA1: 0x4c,
  OP_PUSHDATA2: 0x4d,
  OP_PUSHDATA4: 0x4e,
  OP_1NEGATE: 0x4f,
  OP_RESERVED: 0x50,
  OP_1: 0x51,
  OP_TRUE: 0x51,
  OP_2: 0x52,
  OP_3: 0x53,
  OP_4: 0x54,
  OP_5: 0x55,
  OP_6: 0x56,
  OP_7: 0x57,
  OP_8: 0x58,
  OP_9: 0x59,
  OP_10: 0x5a,
  OP_11: 0x5b,
  OP_12: 0x5c,
  OP_13: 0x5d,
  OP_14: 0x5e,
  OP_15: 0x5f,
  OP_16: 0x60,
  OP_NOP: 0x61,
  OP_VER: 0x62,
  OP_IF: 0x63,
  OP_NOTIF: 0x64,
  OP_VERIF: 0x65,
  OP_VERNOTIF: 0x66,
  OP_ELSE: 0x67,
  OP_ENDIF: 0x68,
  OP_VERIFY: 0x69,
  OP_RETURN: 0x6a,
  OP_TOALTSTACK: 0x6b,
  OP_FROMALTSTACK: 0x6c,
  OP_2DROP: 0x6d,
  OP_2DUP: 0x6e,
  OP_3DUP: 0x6f,
  OP_2OVER: 0x70,
  OP_2ROT: 0x71,
  OP_2SWAP: 0x72,
  OP_IFDUP: 0x73,
  OP_DEPTH: 0x74,
  OP_DROP: 0x75,
  OP_DUP: 0x76,
  OP_NIP: 0x77,
  OP_OVER: 0x78,
  OP_PICK: 0x79,
  OP_ROLL: 0x7a,
  OP_ROT: 0x7b,
  OP_SWAP: 0x7c,
  OP_TUCK: 0x7d,
  OP_CAT: 0x7e,
  OP_SUBSTR: 0x7f,
  OP_LEFT: 0x80,
  OP_RIGHT: 0x81,
  OP_SIZE: 0x82,
  OP_INVERT: 0x83,
  OP_AND: 0x84,
  OP_OR: 0x85,
  OP_XOR: 0x86,
  OP_EQUAL: 0x87,
  OP_EQUALVERIFY: 0x88,
  OP_RESERVED1: 0x89,
  OP_RESERVED2: 0x8a,
  OP_1ADD: 0x8b,
  OP_1SUB: 0x8c,
  OP_2MUL: 0x8d,
  OP_2DIV: 0x8e,
  OP_NEGATE: 0x8f,
  OP_ABS: 0x90,
  OP_NOT: 0x91,
  OP_0NOTEQUAL: 0x92,
  OP_ADD: 0x93,
  OP_SUB: 0x94,
  OP_MUL: 0x95,
  OP_DIV: 0x96,
  OP_MOD: 0x97,
  OP_LSHIFT: 0x98,
  OP_RSHIFT: 0x99,
  OP_BOOLAND: 0x9a,
  OP_BOOLOR: 0x9b,
  OP_NUMEQUAL: 0x9c,
  OP_NUMEQUALVERIFY: 0x9d,
  OP_NUMNOTEQUAL: 0x9e,
  OP_LESSTHAN: 0x9f,
  OP_GREATERTHAN: 0xa0,
  OP_LESSTHANOREQUAL: 0xa1,
  OP_GREATERTHANOREQUAL: 0xa2,
  OP_MIN: 0xa3,
  OP_MAX: 0xa4,
  OP_WITHIN: 0xa5,
  OP_RIPEMD160: 0xa6,
  OP_SHA1: 0xa7,
  OP_SHA256: 0xa8,
  OP_HASH160: 0xa9,
  OP_HASH256: 0xaa,
  OP_CODESEPARATOR: 0xab,
  OP_CHECKSIG: 0xac,
  OP_CHECKSIGVERIFY: 0xad,
  OP_CHECKMULTISIG: 0xae,
  OP_CHECKMULTISIGVERIFY: 0xaf,
  OP_NOP1: 0xb0,
  OP_CHECKLOCKTIMEVERIFY: 0xb1,
  OP_CLTV: 0xb1,
  OP_NOP2: 0xb1,
  OP_CHECKSEQUENCEVERIFY: 0xb2,
  OP_CSV: 0xb2,
  OP_NOP3: 0xb2,
  OP_NOP4: 0xb3,
  OP_NOP5: 0xb4,
  OP_NOP6: 0xb5,
  OP_NOP7: 0xb6,
  OP_NOP8: 0xb7,
  OP_NOP9: 0xb8,
  OP_NOP10: 0xb9,
};

const CODE_TO_NAME = {};
for (const [name, code] of Object.entries(OPCODE_TABLE)) {
  if (
    !CODE_TO_NAME[code] &&
    name !== 'OP_FALSE' &&
    name !== 'OP_TRUE' &&
    name !== 'OP_CLTV' &&
    name !== 'OP_CSV' &&
    name !== 'OP_NOP2' &&
    name !== 'OP_NOP3'
  ) {
    CODE_TO_NAME[code] = name;
  }
}
CODE_TO_NAME[0x00] = 'OP_0';
CODE_TO_NAME[0x51] = 'OP_1';
CODE_TO_NAME[0xb1] = 'OP_CHECKLOCKTIMEVERIFY';
CODE_TO_NAME[0xb2] = 'OP_CHECKSEQUENCEVERIFY';

const DISABLED_OPCODES = new Set([
  0x7e,
  0x7f,
  0x80,
  0x81, // CAT, SUBSTR, LEFT, RIGHT
  0x83,
  0x84,
  0x85,
  0x86, // INVERT, AND, OR, XOR
  0x8d,
  0x8e, // 2MUL, 2DIV
  0x95,
  0x96,
  0x97,
  0x98,
  0x99, // MUL, DIV, MOD, LSHIFT, RSHIFT
  0x65,
  0x66, // VERIF, VERNOTIF (always invalid even unexecuted)
]);

// ============================================================================
// Script Compilation (ASM or Raw Hex -> Tokens + Serialized Bytes)
// ============================================================================

function encodeDataPushBytes(dataBytes) {
  const len = dataBytes.length;
  if (len === 0) return Uint8Array.of(0x00);
  if (len === 1 && dataBytes[0] >= 1 && dataBytes[0] <= 16) {
    return Uint8Array.of(0x50 + dataBytes[0]);
  }
  if (len === 1 && dataBytes[0] === 0x81) {
    return Uint8Array.of(0x4f);
  }
  if (len <= 0x4b) {
    const out = new Uint8Array(1 + len);
    out[0] = len;
    out.set(dataBytes, 1);
    return out;
  }
  if (len <= 0xff) {
    const out = new Uint8Array(2 + len);
    out[0] = 0x4c;
    out[1] = len;
    out.set(dataBytes, 2);
    return out;
  }
  if (len <= 0xffff) {
    const out = new Uint8Array(3 + len);
    out[0] = 0x4d;
    out[1] = len & 0xff;
    out[2] = (len >>> 8) & 0xff;
    out.set(dataBytes, 3);
    return out;
  }
  const out = new Uint8Array(5 + len);
  out[0] = 0x4e;
  out[1] = len & 0xff;
  out[2] = (len >>> 8) & 0xff;
  out[3] = (len >>> 16) & 0xff;
  out[4] = (len >>> 24) & 0xff;
  out.set(dataBytes, 5);
  return out;
}

function tokenizeAsmSource(asmText) {
  const tokens = [];
  let i = 0;
  const s = typeof asmText === 'string' ? asmText : String(asmText || '');
  const len = s.length;
  const isSpace = (idx) => {
    const c = s.charCodeAt(idx);
    return c < 128 ? isAsciiWhitespace(c) : /\s/.test(s[idx]);
  };
  while (i < len) {
    while (i < len && isSpace(i)) i += 1;
    if (i >= len) break;
    const ch = s.charCodeAt(i);
    // Allow # or // comments until end of line
    if (ch === 35 || (ch === 47 && s.charCodeAt(i + 1) === 47)) {
      while (i < len && s.charCodeAt(i) !== 10) i += 1;
      continue;
    }
    if (ch === 34 || ch === 39) {
      const start = i + 1;
      i = start;
      while (i < len && s.charCodeAt(i) !== ch) i += 1;
      if (i >= len) {
        return { ok: false, error: `Unterminated string literal starting with ${s[start - 1]}` };
      }
      const val = s.slice(start, i);
      const quote = s[start - 1];
      i += 1;
      tokens.push({ raw: `${quote}${val}${quote}`, stringLiteral: val });
      continue;
    }
    const start = i;
    while (i < len && !isSpace(i)) i += 1;
    tokens.push({ raw: s.slice(start, i) });
  }
  return { ok: true, tokens };
}

/**
 * Compile Bitcoin Script ASM text into raw serialized bytes and instruction tokens.
 * @param {string} asmSource
 */
export function compileBitcoinAsm(asmSource) {
  if (typeof asmSource !== 'string') {
    return { ok: false, code: 'INVALID_ASM_SYNTAX', error: 'Script input must be a string.' };
  }
  const tokenized = tokenizeAsmSource(asmSource);
  if (!tokenized.ok) {
    return { ok: false, code: 'INVALID_ASM_SYNTAX', error: tokenized.error };
  }

  const byteChunks = [];
  const instructions = [];
  let totalBytes = 0;

  for (const tok of tokenized.tokens) {
    if (tok.stringLiteral !== undefined) {
      const dataBytes = utf8ToBytes(tok.stringLiteral);
      if (dataBytes.length > MAX_ELEMENT_SIZE) {
        return {
          ok: false,
          code: 'PUSH_SIZE_LIMIT_EXCEEDED',
          error: `String push exceeds ${MAX_ELEMENT_SIZE}-byte element limit.`,
        };
      }
      const encoded = encodeDataPushBytes(dataBytes);
      totalBytes += encoded.length;
      byteChunks.push(encoded);
      instructions.push({
        kind: 'push',
        op: `PUSH("${tok.stringLiteral}")`,
        opcode: encoded[0],
        opcodeHex: `0x${BYTE_HEX[encoded[0]]}`,
        data: dataBytes,
        dataHex: bytesToHex(dataBytes),
        label: `"${tok.stringLiteral}"`,
      });
      continue;
    }

    const raw = tok.raw;
    const upper = raw.toUpperCase();

    if (Object.hasOwn(OPCODE_TABLE, upper)) {
      const opcode = OPCODE_TABLE[upper];
      if (opcode === 0x00) {
        totalBytes += 1;
        byteChunks.push(SINGLE_BYTE_CHUNKS[0x00]);
        instructions.push({
          kind: 'push',
          op: upper === 'OP_FALSE' ? 'OP_FALSE' : 'OP_0',
          opcode: 0x00,
          opcodeHex: '0x00',
          data: EMPTY_BYTES,
          dataHex: '',
          label: 'OP_0',
        });
      } else if (opcode === 0x4f) {
        totalBytes += 1;
        byteChunks.push(SINGLE_BYTE_CHUNKS[0x4f]);
        instructions.push({
          kind: 'push',
          op: 'OP_1NEGATE',
          opcode: 0x4f,
          opcodeHex: '0x4f',
          data: Uint8Array.of(0x81),
          dataHex: '81',
          label: '-1',
        });
      } else if (opcode >= 0x51 && opcode <= 0x60) {
        const val = opcode - 0x50;
        totalBytes += 1;
        byteChunks.push(SINGLE_BYTE_CHUNKS[opcode]);
        instructions.push({
          kind: 'push',
          op: upper,
          opcode,
          opcodeHex: `0x${BYTE_HEX[opcode]}`,
          data: Uint8Array.of(val),
          dataHex: BYTE_HEX[val],
          label: String(val),
        });
      } else {
        totalBytes += 1;
        byteChunks.push(SINGLE_BYTE_CHUNKS[opcode]);
        instructions.push({
          kind: 'opcode',
          op: CODE_TO_NAME[opcode] || upper,
          opcode,
          opcodeHex: `0x${BYTE_HEX[opcode]}`,
        });
      }
      continue;
    }

    // <hex> or 0x<hex> literal push
    const c0 = raw.charCodeAt(0);
    const isAngleHex = c0 === 60 && raw.charCodeAt(raw.length - 1) === 62;
    const isPrefixedHex =
      !isAngleHex &&
      c0 === 48 &&
      raw.length >= 2 &&
      (raw.charCodeAt(1) === 120 || raw.charCodeAt(1) === 88) &&
      /^0x[0-9a-fA-F]*$/i.test(raw);
    if (isAngleHex || isPrefixedHex) {
      const inner = isAngleHex ? raw.slice(1, -1).trim() : raw.slice(2);
      if (inner.length === 0) {
        totalBytes += 1;
        byteChunks.push(SINGLE_BYTE_CHUNKS[0x00]);
        instructions.push({
          kind: 'push',
          op: 'OP_0',
          opcode: 0x00,
          opcodeHex: '0x00',
          data: EMPTY_BYTES,
          dataHex: '',
          label: 'empty',
        });
        continue;
      }
      const dataBytes = hexToBytes(inner);
      if (!dataBytes) {
        return {
          ok: false,
          code: 'INVALID_ASM_SYNTAX',
          error: `Invalid hex push token: ${raw}`,
        };
      }
      if (dataBytes.length > MAX_ELEMENT_SIZE) {
        return {
          ok: false,
          code: 'PUSH_SIZE_LIMIT_EXCEEDED',
          error: `Data push ${raw.slice(0, 20)}... exceeds ${MAX_ELEMENT_SIZE} bytes.`,
        };
      }
      const encoded = encodeDataPushBytes(dataBytes);
      totalBytes += encoded.length;
      byteChunks.push(encoded);
      instructions.push({
        kind: 'push',
        op: `PUSH(${dataBytes.length}B)`,
        opcode: encoded[0],
        opcodeHex: `0x${BYTE_HEX[encoded[0]]}`,
        data: dataBytes,
        dataHex: bytesToHex(dataBytes),
        label: null,
      });
      continue;
    }

    // Signed integer literal (e.g. 0, -1, 144, 850000)
    if ((c0 === 45 || (c0 >= 48 && c0 <= 57)) && /^-?\d+$/.test(raw)) {
      const big = BigInt(raw);
      if (big < -2147483647n || big > 0xffffffffn) {
        return {
          ok: false,
          code: 'SCRIPTNUM_OVERFLOW',
          error: `Integer literal ${raw} out of Bitcoin Script number range.`,
        };
      }
      const dataBytes = encodeScriptNum(big);
      const encoded = encodeDataPushBytes(dataBytes);
      totalBytes += encoded.length;
      byteChunks.push(encoded);
      instructions.push({
        kind: 'push',
        op: big === 0n ? 'OP_0' : big >= 1n && big <= 16n ? `OP_${big}` : `PUSH(${raw})`,
        opcode: encoded[0],
        opcodeHex: `0x${BYTE_HEX[encoded[0]]}`,
        data: dataBytes,
        dataHex: bytesToHex(dataBytes),
        label: raw,
      });
      continue;
    }

    return {
      ok: false,
      code: 'UNKNOWN_OPCODE',
      error: `Unrecognized opcode or token: "${raw}". Use OP_* names, <hex>, "text", or integers.`,
    };
  }

  if (totalBytes > MAX_SCRIPT_SIZE) {
    return {
      ok: false,
      code: 'SCRIPT_SIZE_LIMIT_EXCEEDED',
      error: `Compiled script size (${totalBytes} bytes) exceeds ${MAX_SCRIPT_SIZE}-byte limit.`,
    };
  }

  const serialized = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of byteChunks) {
    serialized.set(chunk, offset);
    offset += chunk.length;
  }

  return {
    ok: true,
    bytes: serialized,
    hex: bytesToHex(serialized),
    instructions,
  };
}

/**
 * Disassemble raw Bitcoin Script bytes into VM instructions.
 * Flags truncated pushdata headers or oversized pushes cleanly.
 * @param {Uint8Array|string} input
 */
export function disassembleBitcoinBytes(input) {
  const bytes = input instanceof Uint8Array ? input : hexToBytes(input);
  if (!bytes) {
    return {
      ok: false,
      code: 'INVALID_HEX_SCRIPT',
      error: 'Invalid hex script input (must be even-length hexadecimal).',
    };
  }
  if (bytes.length > MAX_SCRIPT_SIZE) {
    return {
      ok: false,
      code: 'SCRIPT_SIZE_LIMIT_EXCEEDED',
      error: `Script size (${bytes.length} bytes) exceeds ${MAX_SCRIPT_SIZE}-byte limit.`,
    };
  }

  const instructions = [];
  let offset = 0;

  while (offset < bytes.length) {
    const opcode = bytes[offset];
    offset += 1;

    if (opcode === 0x00) {
      instructions.push({
        kind: 'push',
        op: 'OP_0',
        opcode,
        opcodeHex: '0x00',
        data: new Uint8Array(0),
        dataHex: '',
        label: 'OP_0',
      });
    } else if (opcode >= 0x01 && opcode <= 0x4b) {
      const len = opcode;
      if (offset + len > bytes.length) {
        return {
          ok: false,
          code: 'TRUNCATED_PUSHDATA',
          error: `Truncated push at byte ${offset - 1}: expected ${len} bytes, only ${bytes.length - offset} left.`,
        };
      }
      const data = bytes.slice(offset, offset + len);
      offset += len;
      instructions.push({
        kind: 'push',
        op: `PUSH(${len}B)`,
        opcode,
        opcodeHex: `0x${BYTE_HEX[opcode]}`,
        data,
        dataHex: bytesToHex(data),
        label: null,
      });
    } else if (opcode === 0x4c || opcode === 0x4d || opcode === 0x4e) {
      const sizeBytes = opcode === 0x4c ? 1 : opcode === 0x4d ? 2 : 4;
      const opName =
        opcode === 0x4c ? 'OP_PUSHDATA1' : opcode === 0x4d ? 'OP_PUSHDATA2' : 'OP_PUSHDATA4';
      if (offset + sizeBytes > bytes.length) {
        return {
          ok: false,
          code: 'TRUNCATED_PUSHDATA',
          error: `Truncated ${opName} length header at byte ${offset - 1}.`,
        };
      }
      let len = 0;
      for (let i = 0; i < sizeBytes; i += 1) {
        len += bytes[offset + i] * 256 ** i;
      }
      offset += sizeBytes;
      if (len > MAX_ELEMENT_SIZE) {
        return {
          ok: false,
          code: 'PUSH_SIZE_LIMIT_EXCEEDED',
          error: `${opName} declares ${len} bytes, exceeding ${MAX_ELEMENT_SIZE}-byte limit.`,
        };
      }
      if (offset + len > bytes.length) {
        return {
          ok: false,
          code: 'TRUNCATED_PUSHDATA',
          error: `Truncated ${opName} payload: declared ${len} bytes, only ${bytes.length - offset} left.`,
        };
      }
      const data = bytes.slice(offset, offset + len);
      offset += len;
      instructions.push({
        kind: 'push',
        op: `${opName}(${len}B)`,
        opcode,
        opcodeHex: `0x${BYTE_HEX[opcode]}`,
        data,
        dataHex: bytesToHex(data),
        label: null,
      });
    } else if (opcode === 0x4f) {
      instructions.push({
        kind: 'push',
        op: 'OP_1NEGATE',
        opcode,
        opcodeHex: '0x4f',
        data: Uint8Array.of(0x81),
        dataHex: '81',
        label: '-1',
      });
    } else if (opcode >= 0x51 && opcode <= 0x60) {
      const val = opcode - 0x50;
      instructions.push({
        kind: 'push',
        op: `OP_${val}`,
        opcode,
        opcodeHex: `0x${BYTE_HEX[opcode]}`,
        data: Uint8Array.of(val),
        dataHex: BYTE_HEX[val],
        label: String(val),
      });
    } else {
      const name = CODE_TO_NAME[opcode] || `OP_UNKNOWN_0x${BYTE_HEX[opcode]}`;
      instructions.push({
        kind: 'opcode',
        op: name,
        opcode,
        opcodeHex: `0x${BYTE_HEX[opcode]}`,
      });
    }
  }

  return {
    ok: true,
    bytes,
    hex: bytesToHex(bytes),
    instructions,
  };
}

function isP2shScriptPubKey(instructions, rawBytes) {
  if (rawBytes && rawBytes.length !== 23) return false;
  return (
    instructions.length === 3 &&
    instructions[0].opcode === 0xa9 && // OP_HASH160
    instructions[1].kind === 'push' &&
    instructions[1].opcode === 0x14 && // BIP-16 requires exact direct 20-byte push (0x14)
    instructions[1].data.length === 20 &&
    instructions[2].opcode === 0x87 // OP_EQUAL
  );
}

// ============================================================================
// Step-by-Step Bitcoin Script Execution Tracer
// ============================================================================

const OPCODE_EXPLANATIONS = {
  OP_0: 'Push empty byte array (false / 0; also used as BIP-147 OP_CHECKMULTISIG dummy).',
  OP_1NEGATE: 'Push -1 (0x81) onto the main stack.',
  OP_DUP: 'Duplicate the top element on the main stack.',
  OP_2DUP: 'Duplicate the top two elements on the main stack.',
  OP_3DUP: 'Duplicate the top three elements on the main stack.',
  OP_DROP: 'Pop and discard the top element from the main stack.',
  OP_2DROP: 'Pop and discard the top two elements from the main stack.',
  OP_NIP: 'Remove the second-to-top element from the main stack.',
  OP_OVER: 'Copy the second-to-top element and push it onto the top of the main stack.',
  OP_2OVER: 'Copy the third and fourth elements from top and push onto the main stack.',
  OP_ROT: 'Rotate the top three elements on the main stack (3rd moves to top).',
  OP_2ROT: 'Move the 5th and 6th elements to the top of the main stack.',
  OP_SWAP: 'Swap the top two elements on the main stack.',
  OP_2SWAP: 'Swap the top two pairs of elements on the main stack.',
  OP_TUCK: 'Copy top element and insert it before the second-to-top element.',
  OP_PICK: 'Pop index n and copy the n-th item below top onto the top of the main stack.',
  OP_ROLL: 'Pop index n and move the n-th item below top to the top of the main stack.',
  OP_IFDUP: 'Duplicate top item if it evaluates to true (non-zero).',
  OP_DEPTH: 'Push the current number of items on the main stack.',
  OP_SIZE: 'Push the byte length of the top item without popping it.',
  OP_TOALTSTACK: 'Pop the top item from Main Stack and move it onto Alt Stack.',
  OP_FROMALTSTACK: 'Pop the top item from Alt Stack and move it onto Main Stack.',
  OP_EQUAL: 'Pop two items, push 1 (0x01) if byte-identical, else push empty (false).',
  OP_EQUALVERIFY: 'Pop two items and fail immediately unless they are byte-identical.',
  OP_VERIFY: 'Pop top item and fail immediately unless it evaluates to true.',
  OP_NOT: 'Flip boolean truth value (0 -> 1, non-zero -> 0).',
  OP_0NOTEQUAL: 'Return 0 if input is 0, else 1.',
  OP_ADD: 'Pop two script integers and push their sum (a + b).',
  OP_SUB: 'Pop two script integers and push their difference (a - b).',
  OP_1ADD: 'Add 1 to the top script integer.',
  OP_1SUB: 'Subtract 1 from the top script integer.',
  OP_NEGATE: 'Negate the sign of the top script integer.',
  OP_ABS: 'Replace top script integer with its absolute value.',
  OP_BOOLAND: 'Pop two items and push 1 if both are non-zero, else 0.',
  OP_BOOLOR: 'Pop two items and push 1 if either is non-zero, else 0.',
  OP_NUMEQUAL: 'Pop two script integers and push 1 if numerically equal.',
  OP_NUMEQUALVERIFY: 'Pop two script integers and fail unless numerically equal.',
  OP_NUMNOTEQUAL: 'Pop two script integers and push 1 if numerically unequal.',
  OP_LESSTHAN: 'Push 1 if second-to-top < top.',
  OP_GREATERTHAN: 'Push 1 if second-to-top > top.',
  OP_LESSTHANOREQUAL: 'Push 1 if second-to-top <= top.',
  OP_GREATERTHANOREQUAL: 'Push 1 if second-to-top >= top.',
  OP_MIN: 'Push the smaller of the top two script integers.',
  OP_MAX: 'Push the larger of the top two script integers.',
  OP_WITHIN: 'Push 1 if min <= x < max (pops x, min, max).',
  OP_RIPEMD160: 'Pop top item and push its 20-byte RIPEMD-160 digest.',
  OP_SHA1: 'Pop top item and push its 20-byte SHA-1 digest.',
  OP_SHA256: 'Pop top item and push its 32-byte SHA-256 digest.',
  OP_HASH160: 'Pop top item and push RIPEMD-160(SHA-256(x)) (20 bytes).',
  OP_HASH256: 'Pop top item and push double SHA-256(x) (32 bytes).',
  OP_CHECKSIG: 'Pop pubkey & signature, verify signature against pubkey, push 1 or 0.',
  OP_CHECKSIGVERIFY: 'Verify signature against pubkey and fail immediately if invalid.',
  OP_CHECKMULTISIG:
    'Pop nKeys, pubkeys, nSigs, signatures, plus 1 extra dummy element (Satoshi off-by-one bug!).',
  OP_CHECKMULTISIGVERIFY: 'Execute OP_CHECKMULTISIG and fail immediately if false.',
  OP_CHECKLOCKTIMEVERIFY:
    'BIP-65: Verify top locktime <= tx.lockTime without popping it from the stack.',
  OP_CHECKSEQUENCEVERIFY:
    'BIP-112: Verify top relative timelock <= tx.sequence without popping it from the stack.',
  OP_IF: 'Pop top condition; execute IF block if true, skip until ELSE/ENDIF if false.',
  OP_NOTIF: 'Pop top condition; execute IF block if false, skip until ELSE/ENDIF if true.',
  OP_ELSE: 'Invert current conditional branch execution state.',
  OP_ENDIF: 'Close the innermost OP_IF / OP_NOTIF conditional block.',
  OP_RETURN: 'Immediately mark transaction output as provably unspendable (script fails).',
  OP_NOP: 'Do nothing (no operation).',
  OP_CODESEPARATOR: 'Mark sighash code separator position (no stack effect).',
};

function defaultVerifySignature(sigItem, pubkeyItem, txContext) {
  const sigBytes = sigItem.bytes;
  const pubkeyBytes = pubkeyItem.bytes;
  if (!sigBytes || sigBytes.length === 0 || !pubkeyBytes || pubkeyBytes.length === 0) {
    return false;
  }
  const sigHex = sigItem._formatted ? sigItem._formatted.hex : bytesToHex(sigBytes);
  const pubHex = pubkeyItem._formatted ? pubkeyItem._formatted.hex : bytesToHex(pubkeyBytes);

  if (txContext.invalidSignatureHexes?.has(sigHex)) {
    return false;
  }
  if (typeof txContext.verifySignature === 'function') {
    return Boolean(txContext.verifySignature(sigBytes, pubkeyBytes));
  }
  if (txContext.validSignaturePairs && txContext.validSignaturePairs.length > 0) {
    return txContext.validSignaturePairs.some(
      (pair) => pair.sigHex === sigHex && pair.pubHex === pubHex
    );
  }
  if (txContext.keySigPairs && typeof txContext.keySigPairs === 'object') {
    return Object.hasOwn(txContext.keySigPairs, pubHex) && txContext.keySigPairs[pubHex] === sigHex;
  }
  // Fail-closed by default: never accept arbitrary non-zero bytes as valid ECDSA/Schnorr signatures
  if (txContext.allowDemoSignatures === true) {
    return sigBytes.some((b) => b !== 0) && pubkeyBytes.some((b) => b !== 0);
  }
  return false;
}

/**
 * Compile and trace Bitcoin Script execution step-by-step.
 * Supports ASM or hex inputs for scriptSig and scriptPubKey, plus automatic BIP-16 P2SH execution.
 * @param {object} params
 */
export function traceBitcoinScript({
  scriptSig = '',
  scriptPubKey = '',
  format = 'asm', // 'asm' | 'hex'
  txContext = {},
} = {}) {
  const compileFn = format === 'hex' ? disassembleBitcoinBytes : compileBitcoinAsm;

  const sigCompiled = compileFn(scriptSig);
  if (!sigCompiled.ok) {
    return {
      ok: false,
      valid: false,
      error: {
        code: sigCompiled.code || 'COMPILE_ERROR',
        phase: 'scriptSig',
        message: `scriptSig error: ${sigCompiled.error}`,
      },
      tokens: [],
      steps: [],
    };
  }

  const pubCompiled = compileFn(scriptPubKey);
  if (!pubCompiled.ok) {
    return {
      ok: false,
      valid: false,
      error: {
        code: pubCompiled.code || 'COMPILE_ERROR',
        phase: 'scriptPubKey',
        message: `scriptPubKey error: ${pubCompiled.error}`,
      },
      tokens: [],
      steps: [],
    };
  }

  const ctx = {
    lockTime: Number.isFinite(Number(txContext.lockTime)) ? Number(txContext.lockTime) : 850000,
    sequence:
      txContext.sequence !== undefined && Number.isFinite(Number(txContext.sequence))
        ? Number(txContext.sequence) >>> 0
        : 0xfffffffe,
    version: Number.isFinite(Number(txContext.version)) ? Number(txContext.version) : 2,
    enforceNullDummy: txContext.enforceNullDummy !== false,
    enforceMinimalData: txContext.enforceMinimalData !== false,
    allowDemoSignatures: txContext.allowDemoSignatures === true,
    invalidSignatureHexes:
      txContext.invalidSignatureHexes instanceof Set
        ? txContext.invalidSignatureHexes
        : txContext.invalidSignatureHexes
          ? new Set(txContext.invalidSignatureHexes)
          : EMPTY_SET,
    validSignaturePairs: txContext.validSignaturePairs || null,
    keySigPairs: txContext.keySigPairs || null,
    verifySignature: txContext.verifySignature,
  };

  const p2shCandidate = isP2shScriptPubKey(pubCompiled.instructions, pubCompiled.bytes);
  const sigIsPushOnly = sigCompiled.instructions.every((inst) => inst.kind === 'push');

  const stack = [];
  const altStack = [];
  const tape = [
    ...sigCompiled.instructions.map((inst, idx) => ({
      ...inst,
      phase: 'scriptSig',
      phaseIndex: idx,
      globalIndex: idx,
    })),
    ...pubCompiled.instructions.map((inst, idx) => ({
      ...inst,
      phase: 'scriptPubKey',
      phaseIndex: idx,
      globalIndex: sigCompiled.instructions.length + idx,
    })),
  ];

  const steps = [];
  const getFormatted = (item) => {
    if (!item._formatted) {
      item._formatted = formatStackItem(item.bytes, item.label);
    }
    return item._formatted;
  };
  const snapshotMain = () => (stack.length === 0 ? [] : stack.map(getFormatted));
  const snapshotAlt = () => (altStack.length === 0 ? [] : altStack.map(getFormatted));

  steps.push({
    stepIndex: 0,
    phase: 'init',
    tokenIndex: -1,
    globalTokenIndex: -1,
    op: 'INIT',
    opcodeHex: null,
    executed: true,
    mainStack: snapshotMain(),
    altStack: snapshotAlt(),
    condStack: [],
    opCount: 0,
    explanation: 'Initial VM state: Main Stack and Alt Stack are empty before scriptSig begins.',
    status: 'running',
    error: null,
  });

  let savedP2shStack = null;

  function runPhase(instructions, phaseName, globalOffset) {
    // Bitcoin Core EvalScript starts every script phase (scriptSig, scriptPubKey, redeemScript) with an empty altstack
    altStack.length = 0;
    const condStack = [];
    let opCount = 0;

    for (let idx = 0; idx < instructions.length; idx += 1) {
      const inst = instructions[idx];
      const globalIdx = globalOffset + idx;
      const inExec = condStack.length === 0 || condStack.every(Boolean);

      const failStep = (code, message) => {
        const err = { code, message, phase: phaseName, op: inst.op };
        steps.push({
          stepIndex: steps.length,
          phase: phaseName,
          tokenIndex: idx,
          globalTokenIndex: globalIdx,
          op: inst.op,
          opcodeHex: inst.opcodeHex,
          executed: inExec,
          mainStack: snapshotMain(),
          altStack: snapshotAlt(),
          condStack: [...condStack],
          opCount,
          explanation: `FAILED (${code}): ${message}`,
          status: 'failed',
          error: err,
        });
        return { ok: false, error: err };
      };

      const checkStackLimit = () => {
        if (stack.length + altStack.length > MAX_STACK_SIZE) {
          return failStep(
            'STACK_OVERFLOW',
            `Combined stack size (${stack.length + altStack.length}) exceeds MAX_STACK_SIZE (${MAX_STACK_SIZE}).`
          );
        }
        return null;
      };

      // Disabled opcodes fail unconditionally even inside skipped OP_IF branches.
      // Unknown/unassigned opcodes (0xba..0xff) only fail when executed (inside an active branch).
      if (inst.kind === 'opcode' && DISABLED_OPCODES.has(inst.opcode)) {
        return failStep(
          'DISABLED_OPCODE',
          `Opcode ${inst.op} (${inst.opcodeHex}) is disabled in Bitcoin Script for security.`
        );
      }

      // OP_IF / OP_NOTIF / OP_ELSE / OP_ENDIF must update condStack even when skipped
      if (inst.kind === 'opcode' && (inst.opcode === 0x63 || inst.opcode === 0x64)) {
        opCount += 1;
        if (opCount > MAX_OPS_PER_SCRIPT) {
          return failStep('OP_COUNT_EXCEEDED', `Non-push opcodes exceeded ${MAX_OPS_PER_SCRIPT}.`);
        }
        let branchActive = false;
        let detail;
        if (inExec) {
          if (stack.length < 1) {
            return failStep(
              'STACK_UNDERFLOW',
              `${inst.op} requires 1 condition item on the stack.`
            );
          }
          const cond = stack.pop();
          const condBool = castToBool(cond.bytes);
          branchActive = inst.opcode === 0x63 ? condBool : !condBool;
          detail = `${inst.op}: popped ${condBool ? 'TRUE' : 'FALSE'} -> ${branchActive ? 'entering branch' : 'skipping branch'}.`;
        } else {
          detail = `${inst.op} inside inactive branch (nested conditional skipped).`;
        }
        condStack.push(branchActive);
        steps.push({
          stepIndex: steps.length,
          phase: phaseName,
          tokenIndex: idx,
          globalTokenIndex: globalIdx,
          op: inst.op,
          opcodeHex: inst.opcodeHex,
          executed: inExec,
          mainStack: snapshotMain(),
          altStack: snapshotAlt(),
          condStack: [...condStack],
          opCount,
          explanation: detail,
          status: 'running',
          error: null,
        });
        continue;
      }

      if (inst.kind === 'opcode' && inst.opcode === 0x67) {
        // OP_ELSE
        opCount += 1;
        if (opCount > MAX_OPS_PER_SCRIPT) {
          return failStep('OP_COUNT_EXCEEDED', `Non-push opcodes exceeded ${MAX_OPS_PER_SCRIPT}.`);
        }
        if (condStack.length === 0) {
          return failStep('UNBALANCED_CONDITIONAL', 'OP_ELSE encountered without matching OP_IF.');
        }
        const prev = condStack.pop();
        const next = !prev;
        condStack.push(next);
        const nowExec = condStack.every(Boolean);
        steps.push({
          stepIndex: steps.length,
          phase: phaseName,
          tokenIndex: idx,
          globalTokenIndex: globalIdx,
          op: inst.op,
          opcodeHex: inst.opcodeHex,
          executed: true,
          mainStack: snapshotMain(),
          altStack: snapshotAlt(),
          condStack: [...condStack],
          opCount,
          explanation: `OP_ELSE: flipped branch -> now ${nowExec ? 'executing' : 'skipping'}.`,
          status: 'running',
          error: null,
        });
        continue;
      }

      if (inst.kind === 'opcode' && inst.opcode === 0x68) {
        // OP_ENDIF
        opCount += 1;
        if (opCount > MAX_OPS_PER_SCRIPT) {
          return failStep('OP_COUNT_EXCEEDED', `Non-push opcodes exceeded ${MAX_OPS_PER_SCRIPT}.`);
        }
        if (condStack.length === 0) {
          return failStep('UNBALANCED_CONDITIONAL', 'OP_ENDIF encountered without matching OP_IF.');
        }
        condStack.pop();
        steps.push({
          stepIndex: steps.length,
          phase: phaseName,
          tokenIndex: idx,
          globalTokenIndex: globalIdx,
          op: inst.op,
          opcodeHex: inst.opcodeHex,
          executed: true,
          mainStack: snapshotMain(),
          altStack: snapshotAlt(),
          condStack: [...condStack],
          opCount,
          explanation: 'OP_ENDIF: closed current conditional block.',
          status: 'running',
          error: null,
        });
        continue;
      }

      // Skip execution if inside an inactive OP_IF / OP_ELSE branch
      if (!inExec) {
        if (inst.kind === 'opcode' && inst.opcode > 0x60) {
          opCount += 1;
          if (opCount > MAX_OPS_PER_SCRIPT) {
            return failStep(
              'OP_COUNT_EXCEEDED',
              `Non-push opcodes exceeded ${MAX_OPS_PER_SCRIPT}.`
            );
          }
        }
        steps.push({
          stepIndex: steps.length,
          phase: phaseName,
          tokenIndex: idx,
          globalTokenIndex: globalIdx,
          op: inst.op,
          opcodeHex: inst.opcodeHex,
          executed: false,
          mainStack: snapshotMain(),
          altStack: snapshotAlt(),
          condStack: [...condStack],
          opCount,
          explanation: `Skipped ${inst.op} (inside inactive conditional branch).`,
          status: 'running',
          error: null,
        });
        continue;
      }

      // Push instruction
      if (inst.kind === 'push') {
        if (inst.data.length > MAX_ELEMENT_SIZE) {
          return failStep(
            'PUSH_SIZE_LIMIT_EXCEEDED',
            `Push element (${inst.data.length} bytes) exceeds ${MAX_ELEMENT_SIZE} bytes.`
          );
        }
        stack.push({ bytes: inst.data, label: inst.label || null });
        const overflow = checkStackLimit();
        if (overflow) return overflow;
        steps.push({
          stepIndex: steps.length,
          phase: phaseName,
          tokenIndex: idx,
          globalTokenIndex: globalIdx,
          op: inst.op,
          opcodeHex: inst.opcodeHex,
          executed: true,
          mainStack: snapshotMain(),
          altStack: snapshotAlt(),
          condStack: [...condStack],
          opCount,
          explanation:
            inst.data.length === 0
              ? `Pushed empty byte array [] (${inst.op}) onto Main Stack.`
              : `Pushed ${inst.data.length} byte(s) (${inst.label || `0x${inst.dataHex.slice(0, 16)}${inst.dataHex.length > 16 ? '...' : ''}`}) onto Main Stack.`,
          status: 'running',
          error: null,
        });
        continue;
      }

      // Non-push opcode
      if (inst.opcode > 0x60) {
        opCount += 1;
        if (opCount > MAX_OPS_PER_SCRIPT) {
          return failStep('OP_COUNT_EXCEEDED', `Non-push opcodes exceeded ${MAX_OPS_PER_SCRIPT}.`);
        }
      }

      const requireStack = (n) => {
        if (stack.length < n) {
          return failStep(
            'STACK_UNDERFLOW',
            `${inst.op} requires at least ${n} item(s) on Main Stack (currently ${stack.length}).`
          );
        }
        return null;
      };

      const op = inst.opcode;
      let detail = OPCODE_EXPLANATIONS[inst.op] || `Executed ${inst.op}.`;

      if (op === 0x61 || (op >= 0xb0 && op <= 0xb9 && op !== 0xb1 && op !== 0xb2) || op === 0xab) {
        // OP_NOP / OP_NOP1..10 / OP_CODESEPARATOR
      } else if (op === 0x69) {
        // OP_VERIFY
        const u = requireStack(1);
        if (u) return u;
        const top = stack.pop();
        if (!castToBool(top.bytes)) {
          return failStep(
            'VERIFY_FAILED',
            'OP_VERIFY failed: top stack element evaluated to FALSE.'
          );
        }
        detail = 'OP_VERIFY: popped top item (TRUE), execution continues.';
      } else if (op === 0x6a) {
        // OP_RETURN
        return failStep(
          'OP_RETURN_ENCOUNTERED',
          'OP_RETURN executed: output is provably unspendable.'
        );
      } else if (op === 0x6b) {
        // OP_TOALTSTACK
        const u = requireStack(1);
        if (u) return u;
        const item = stack.pop();
        altStack.push(item);
        detail = `OP_TOALTSTACK: moved 0x${bytesToHex(item.bytes) || '00 (empty)'} from Main Stack to Alt Stack.`;
      } else if (op === 0x6c) {
        // OP_FROMALTSTACK
        if (altStack.length < 1) {
          return failStep(
            'ALT_STACK_UNDERFLOW',
            'OP_FROMALTSTACK requires at least 1 item on Alt Stack.'
          );
        }
        const item = altStack.pop();
        stack.push(item);
        detail = `OP_FROMALTSTACK: moved 0x${bytesToHex(item.bytes) || '00 (empty)'} from Alt Stack back to Main Stack.`;
      } else if (op === 0x6d) {
        // OP_2DROP
        const u = requireStack(2);
        if (u) return u;
        stack.pop();
        stack.pop();
      } else if (op === 0x6e) {
        // OP_2DUP
        const u = requireStack(2);
        if (u) return u;
        const a = stack[stack.length - 2];
        const b = stack[stack.length - 1];
        stack.push({ ...a }, { ...b });
      } else if (op === 0x6f) {
        // OP_3DUP
        const u = requireStack(3);
        if (u) return u;
        const a = stack[stack.length - 3];
        const b = stack[stack.length - 2];
        const c = stack[stack.length - 1];
        stack.push({ ...a }, { ...b }, { ...c });
      } else if (op === 0x70) {
        // OP_2OVER
        const u = requireStack(4);
        if (u) return u;
        const a = stack[stack.length - 4];
        const b = stack[stack.length - 3];
        stack.push({ ...a }, { ...b });
      } else if (op === 0x71) {
        // OP_2ROT
        const u = requireStack(6);
        if (u) return u;
        const moved = stack.splice(stack.length - 6, 2);
        stack.push(...moved);
      } else if (op === 0x72) {
        // OP_2SWAP
        const u = requireStack(4);
        if (u) return u;
        const n = stack.length;
        [stack[n - 4], stack[n - 2]] = [stack[n - 2], stack[n - 4]];
        [stack[n - 3], stack[n - 1]] = [stack[n - 1], stack[n - 3]];
      } else if (op === 0x73) {
        // OP_IFDUP
        const u = requireStack(1);
        if (u) return u;
        const top = stack[stack.length - 1];
        if (castToBool(top.bytes)) {
          stack.push({ ...top });
          detail = 'OP_IFDUP: top was TRUE, duplicated top item.';
        } else {
          detail = 'OP_IFDUP: top was FALSE, did not duplicate.';
        }
      } else if (op === 0x74) {
        // OP_DEPTH
        const depthBytes = encodeScriptNum(stack.length);
        stack.push({ bytes: depthBytes, label: String(stack.length) });
        detail = `OP_DEPTH: pushed current stack depth (${stack.length}).`;
      } else if (op === 0x75) {
        // OP_DROP
        const u = requireStack(1);
        if (u) return u;
        stack.pop();
      } else if (op === 0x76) {
        // OP_DUP
        const u = requireStack(1);
        if (u) return u;
        const top = stack[stack.length - 1];
        stack.push({ ...top });
        detail = `OP_DUP: duplicated top element (${top.label || `0x${bytesToHex(top.bytes).slice(0, 12)}`}).`;
      } else if (op === 0x77) {
        // OP_NIP
        const u = requireStack(2);
        if (u) return u;
        stack.splice(stack.length - 2, 1);
      } else if (op === 0x78) {
        // OP_OVER
        const u = requireStack(2);
        if (u) return u;
        stack.push({ ...stack[stack.length - 2] });
      } else if (op === 0x79 || op === 0x7a) {
        // OP_PICK / OP_ROLL
        const u = requireStack(1);
        if (u) return u;
        const nRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!nRes.ok) return failStep(nRes.code, nRes.message);
        const n = nRes.value;
        if (n < 0 || n >= stack.length) {
          return failStep(
            'STACK_UNDERFLOW',
            `${inst.op} index ${n} is out of bounds for stack height ${stack.length}.`
          );
        }
        const targetIdx = stack.length - 1 - n;
        if (op === 0x79) {
          stack.push({ ...stack[targetIdx] });
        } else {
          const [picked] = stack.splice(targetIdx, 1);
          stack.push(picked);
        }
      } else if (op === 0x7b) {
        // OP_ROT
        const u = requireStack(3);
        if (u) return u;
        const [third] = stack.splice(stack.length - 3, 1);
        stack.push(third);
      } else if (op === 0x7c) {
        // OP_SWAP
        const u = requireStack(2);
        if (u) return u;
        const n = stack.length;
        [stack[n - 2], stack[n - 1]] = [stack[n - 1], stack[n - 2]];
      } else if (op === 0x7d) {
        // OP_TUCK
        const u = requireStack(2);
        if (u) return u;
        const top = stack[stack.length - 1];
        stack.splice(stack.length - 2, 0, { ...top });
      } else if (op === 0x82) {
        // OP_SIZE
        const u = requireStack(1);
        if (u) return u;
        const topLen = stack[stack.length - 1].bytes.length;
        stack.push({ bytes: encodeScriptNum(topLen), label: String(topLen) });
        detail = `OP_SIZE: pushed byte length (${topLen}) of top element without popping it.`;
      } else if (op === 0x87 || op === 0x88) {
        // OP_EQUAL / OP_EQUALVERIFY
        const u = requireStack(2);
        if (u) return u;
        const b = stack.pop();
        const a = stack.pop();
        const eq = bytesEqual(a.bytes, b.bytes);
        if (op === 0x88) {
          if (!eq) {
            return failStep(
              'VERIFY_FAILED',
              `OP_EQUALVERIFY failed: 0x${bytesToHex(a.bytes)} != 0x${bytesToHex(b.bytes)}.`
            );
          }
          detail =
            'OP_EQUALVERIFY: top two items matched byte-for-byte; popped both and continued.';
        } else {
          stack.push({
            bytes: eq ? Uint8Array.of(0x01) : new Uint8Array(0),
            label: eq ? 'TRUE' : 'FALSE',
          });
          detail = `OP_EQUAL: popped two items, pushed ${eq ? 'TRUE (0x01)' : 'FALSE ([])'}.`;
        }
      } else if (
        op === 0x8b ||
        op === 0x8c ||
        op === 0x8f ||
        op === 0x90 ||
        op === 0x91 ||
        op === 0x92
      ) {
        // Unary arithmetic / logic
        const u = requireStack(1);
        if (u) return u;
        const aRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!aRes.ok) return failStep(aRes.code, aRes.message);
        const a = aRes.value;
        let res;
        if (op === 0x8b) res = a + 1;
        else if (op === 0x8c) res = a - 1;
        else if (op === 0x8f) res = -a;
        else if (op === 0x90) res = Math.abs(a);
        else if (op === 0x91) res = a === 0 ? 1 : 0;
        else res = a !== 0 ? 1 : 0;
        stack.push({ bytes: encodeScriptNum(res), label: String(res) });
        detail = `${inst.op}: ${a} -> ${res}.`;
      } else if (op === 0x93 || op === 0x94 || (op >= 0x9a && op <= 0xa4)) {
        // Binary arithmetic / comparison
        const u = requireStack(2);
        if (u) return u;
        const bRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!bRes.ok) return failStep(bRes.code, bRes.message);
        const aRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!aRes.ok) return failStep(aRes.code, aRes.message);
        const a = aRes.value;
        const b = bRes.value;
        let res;
        if (op === 0x93) res = a + b;
        else if (op === 0x94) res = a - b;
        else if (op === 0x9a) res = a !== 0 && b !== 0 ? 1 : 0;
        else if (op === 0x9b) res = a !== 0 || b !== 0 ? 1 : 0;
        else if (op === 0x9c || op === 0x9d) res = a === b ? 1 : 0;
        else if (op === 0x9e) res = a !== b ? 1 : 0;
        else if (op === 0x9f) res = a < b ? 1 : 0;
        else if (op === 0xa0) res = a > b ? 1 : 0;
        else if (op === 0xa1) res = a <= b ? 1 : 0;
        else if (op === 0xa2) res = a >= b ? 1 : 0;
        else if (op === 0xa3) res = Math.min(a, b);
        else res = Math.max(a, b);

        if (op === 0x9d) {
          if (!res) {
            return failStep('VERIFY_FAILED', `OP_NUMEQUALVERIFY failed: ${a} != ${b}.`);
          }
          detail = `OP_NUMEQUALVERIFY: ${a} == ${b}, passed.`;
        } else {
          stack.push({ bytes: encodeScriptNum(res), label: String(res) });
          detail = `${inst.op}: (${a}, ${b}) -> ${res}.`;
        }
      } else if (op === 0xa5) {
        // OP_WITHIN (x, min, max -> min <= x < max)
        const u = requireStack(3);
        if (u) return u;
        const maxRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!maxRes.ok) return failStep(maxRes.code, maxRes.message);
        const minRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!minRes.ok) return failStep(minRes.code, minRes.message);
        const xRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!xRes.ok) return failStep(xRes.code, xRes.message);
        const ok = xRes.value >= minRes.value && xRes.value < maxRes.value ? 1 : 0;
        stack.push({ bytes: encodeScriptNum(ok), label: ok ? 'TRUE' : 'FALSE' });
      } else if (op >= 0xa6 && op <= 0xaa) {
        // Hash ops
        const u = requireStack(1);
        if (u) return u;
        const item = stack.pop();
        let digest;
        if (op === 0xa6) digest = ripemd160Bytes(item.bytes);
        else if (op === 0xa7) digest = sha1Bytes(item.bytes);
        else if (op === 0xa8) digest = sha256Bytes(item.bytes);
        else if (op === 0xa9) digest = hash160Bytes(item.bytes);
        else digest = hash256Bytes(item.bytes);
        stack.push({
          bytes: digest,
          label: `${inst.op.slice(3)}(${item.label || `${item.bytes.length}B`})`,
        });
        detail = `${inst.op}: hashed ${item.bytes.length} byte(s) -> 0x${bytesToHex(digest).slice(0, 16)}...`;
      } else if (op === 0xac || op === 0xad) {
        // OP_CHECKSIG / OP_CHECKSIGVERIFY
        const u = requireStack(2);
        if (u) return u;
        const pubkey = stack.pop();
        const sig = stack.pop();
        const validSig = defaultVerifySignature(sig, pubkey, ctx);
        if (op === 0xad) {
          if (!validSig) {
            return failStep(
              'VERIFY_FAILED',
              'OP_CHECKSIGVERIFY failed: signature did not validate against pubkey.'
            );
          }
          detail = 'OP_CHECKSIGVERIFY: signature verified against pubkey; passed.';
        } else {
          stack.push({
            bytes: validSig ? Uint8Array.of(0x01) : new Uint8Array(0),
            label: validSig ? 'SIG_VALID (1)' : 'SIG_INVALID (0)',
          });
          detail = `OP_CHECKSIG: checked signature against pubkey -> ${validSig ? 'TRUE (1)' : 'FALSE (0)'}.`;
        }
      } else if (op === 0xae || op === 0xaf) {
        // OP_CHECKMULTISIG / OP_CHECKMULTISIGVERIFY (includes Satoshi off-by-one dummy bug)
        const u1 = requireStack(1);
        if (u1) return u1;
        const nKeysRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!nKeysRes.ok) return failStep(nKeysRes.code, nKeysRes.message);
        const nKeys = nKeysRes.value;
        if (nKeys < 0 || nKeys > MAX_MULTISIG_KEYS) {
          return failStep(
            'INVALID_MULTISIG_KEY_COUNT',
            `OP_CHECKMULTISIG invalid key count ${nKeys} (must be 0..${MAX_MULTISIG_KEYS}).`
          );
        }
        opCount += nKeys;
        if (opCount > MAX_OPS_PER_SCRIPT) {
          return failStep(
            'OP_COUNT_EXCEEDED',
            `OP_CHECKMULTISIG added ${nKeys} key ops, exceeding ${MAX_OPS_PER_SCRIPT}.`
          );
        }
        const uKeys = requireStack(nKeys + 1);
        if (uKeys) return uKeys;
        const pubkeys = [];
        for (let k = 0; k < nKeys; k += 1) {
          pubkeys.push(stack.pop());
        }
        const nSigsRes = decodeScriptNum(stack.pop().bytes, 4, ctx.enforceMinimalData);
        if (!nSigsRes.ok) return failStep(nSigsRes.code, nSigsRes.message);
        const nSigs = nSigsRes.value;
        if (nSigs < 0 || nSigs > nKeys) {
          return failStep(
            'INVALID_MULTISIG_SIG_COUNT',
            `OP_CHECKMULTISIG invalid signature count ${nSigs} for ${nKeys} public keys.`
          );
        }
        if (stack.length < nSigs) {
          return failStep(
            'STACK_UNDERFLOW',
            `OP_CHECKMULTISIG needs ${nSigs} signature(s), only ${stack.length} item(s) left.`
          );
        }
        const sigs = [];
        for (let s = 0; s < nSigs; s += 1) {
          sigs.push(stack.pop());
        }
        // Iconic Satoshi off-by-one bug: pops 1 extra dummy element
        if (stack.length < 1) {
          return failStep(
            'DUMMY_ELEMENT_MISSING',
            `OP_CHECKMULTISIG Satoshi off-by-one bug: expected 1 extra dummy element (OP_0) beneath the ${nSigs} signatures, but Main Stack is empty!`
          );
        }
        const dummy = stack.pop();
        if (ctx.enforceNullDummy && dummy.bytes.length !== 0) {
          return failStep(
            'NULLDUMMY_VIOLATION',
            `BIP-147 NULLDUMMY violation: OP_CHECKMULTISIG dummy element must be empty OP_0, got 0x${bytesToHex(dummy.bytes)}.`
          );
        }

        // Verify signatures against pubkeys in relative order (Bitcoin Core consensus rule)
        let isig = 0;
        let ikey = 0;
        let success = true;
        while (success && isig < sigs.length) {
          if (ikey >= pubkeys.length) {
            success = false;
            break;
          }
          const ok = defaultVerifySignature(sigs[isig], pubkeys[ikey], ctx);
          if (ok) {
            isig += 1;
          }
          ikey += 1;
          if (sigs.length - isig > pubkeys.length - ikey) {
            success = false;
          }
        }

        if (op === 0xaf) {
          if (!success) {
            return failStep(
              'VERIFY_FAILED',
              `OP_CHECKMULTISIGVERIFY failed: ${nSigs}-of-${nKeys} signature verification failed.`
            );
          }
          detail = `OP_CHECKMULTISIGVERIFY: popped ${nKeys} pubkeys, ${nSigs} sigs, and dummy OP_0 -> verified ${nSigs}-of-${nKeys}.`;
        } else {
          stack.push({
            bytes: success ? Uint8Array.of(0x01) : new Uint8Array(0),
            label: success ? `MULTISIG_${nSigs}_OF_${nKeys} (1)` : 'MULTISIG_FAIL (0)',
          });
          detail = `OP_CHECKMULTISIG: popped ${nKeys} pubkeys, ${nSigs} sigs, and dummy ${dummy.bytes.length === 0 ? 'OP_0' : `0x${bytesToHex(dummy.bytes)}`} -> ${success ? 'TRUE (1)' : 'FALSE (0)'}.`;
        }
      } else if (op === 0xb1) {
        // OP_CHECKLOCKTIMEVERIFY (BIP-65) - does NOT pop
        const u = requireStack(1);
        if (u) return u;
        const lockRes = decodeScriptNum(stack[stack.length - 1].bytes, 5, ctx.enforceMinimalData);
        if (!lockRes.ok) {
          return failStep(
            lockRes.code === 'NON_MINIMAL_SCRIPTNUM' ? 'NON_MINIMAL_SCRIPTNUM' : 'CLTV_FAILED',
            `OP_CHECKLOCKTIMEVERIFY invalid locktime number: ${lockRes.message}`
          );
        }
        const requiredLock = lockRes.value;
        if (requiredLock < 0) {
          return failStep('CLTV_FAILED', 'OP_CHECKLOCKTIMEVERIFY locktime cannot be negative.');
        }
        if (ctx.sequence === 0xffffffff) {
          return failStep(
            'CLTV_FAILED',
            'OP_CHECKLOCKTIMEVERIFY failed: tx.sequence is 0xffffffff (final), which disables nLockTime.'
          );
        }
        const reqIsTimestamp = requiredLock >= LOCKTIME_THRESHOLD;
        const txIsTimestamp = ctx.lockTime >= LOCKTIME_THRESHOLD;
        if (reqIsTimestamp !== txIsTimestamp) {
          return failStep(
            'CLTV_FAILED',
            `OP_CHECKLOCKTIMEVERIFY type mismatch: script requires ${reqIsTimestamp ? 'timestamp' : 'block height'} (${requiredLock}) but tx.lockTime is ${txIsTimestamp ? 'timestamp' : 'block height'} (${ctx.lockTime}).`
          );
        }
        if (requiredLock > ctx.lockTime) {
          return failStep(
            'CLTV_FAILED',
            `OP_CHECKLOCKTIMEVERIFY failed: required locktime ${requiredLock} > tx.lockTime ${ctx.lockTime}.`
          );
        }
        detail = `OP_CHECKLOCKTIMEVERIFY: verified required ${requiredLock} <= tx.lockTime ${ctx.lockTime} (kept ${requiredLock} on stack; follow with OP_DROP).`;
      } else if (op === 0xb2) {
        // OP_CHECKSEQUENCEVERIFY (BIP-112) - does NOT pop
        const u = requireStack(1);
        if (u) return u;
        const seqRes = decodeScriptNum(stack[stack.length - 1].bytes, 5, ctx.enforceMinimalData);
        if (!seqRes.ok) {
          return failStep(
            seqRes.code === 'NON_MINIMAL_SCRIPTNUM' ? 'NON_MINIMAL_SCRIPTNUM' : 'CSV_FAILED',
            `OP_CHECKSEQUENCEVERIFY invalid sequence number: ${seqRes.message}`
          );
        }
        const requiredSeqBig = seqRes.bigValue ?? BigInt(seqRes.value);
        if (requiredSeqBig < 0n) {
          return failStep('CSV_FAILED', 'OP_CHECKSEQUENCEVERIFY sequence cannot be negative.');
        }
        const txSeqBig = BigInt(ctx.sequence >>> 0);
        if ((requiredSeqBig & BigInt(SEQUENCE_LOCKTIME_DISABLE_FLAG)) === 0n) {
          if (ctx.version < 2) {
            return failStep(
              'CSV_FAILED',
              `OP_CHECKSEQUENCEVERIFY requires tx.version >= 2 (got ${ctx.version}).`
            );
          }
          if ((txSeqBig & BigInt(SEQUENCE_LOCKTIME_DISABLE_FLAG)) !== 0n) {
            return failStep(
              'CSV_FAILED',
              'OP_CHECKSEQUENCEVERIFY failed: tx.sequence has BIP-68 disable flag (bit 31) set.'
            );
          }
          const reqTime = (requiredSeqBig & BigInt(SEQUENCE_LOCKTIME_TYPE_FLAG)) !== 0n;
          const txTime = (txSeqBig & BigInt(SEQUENCE_LOCKTIME_TYPE_FLAG)) !== 0n;
          if (reqTime !== txTime) {
            return failStep(
              'CSV_FAILED',
              'OP_CHECKSEQUENCEVERIFY failed: relative locktime unit mismatch (blocks vs 512s intervals).'
            );
          }
          const reqVal = Number(requiredSeqBig & BigInt(SEQUENCE_LOCKTIME_MASK));
          const txVal = Number(txSeqBig & BigInt(SEQUENCE_LOCKTIME_MASK));
          if (reqVal > txVal) {
            return failStep(
              'CSV_FAILED',
              `OP_CHECKSEQUENCEVERIFY failed: required relative age ${reqVal} > tx.sequence ${txVal}.`
            );
          }
          detail = `OP_CHECKSEQUENCEVERIFY: verified relative age ${reqVal} <= tx.sequence ${txVal} (kept on stack; follow with OP_DROP).`;
        } else {
          detail = 'OP_CHECKSEQUENCEVERIFY: BIP-68 disable flag set, treated as NOP.';
        }
      } else {
        return failStep('UNKNOWN_OPCODE', `Unsupported opcode ${inst.op} (${inst.opcodeHex}).`);
      }

      const overflow = checkStackLimit();
      if (overflow) return overflow;

      steps.push({
        stepIndex: steps.length,
        phase: phaseName,
        tokenIndex: idx,
        globalTokenIndex: globalIdx,
        op: inst.op,
        opcodeHex: inst.opcodeHex,
        executed: true,
        mainStack: snapshotMain(),
        altStack: snapshotAlt(),
        condStack: [...condStack],
        opCount,
        explanation: detail,
        status: 'running',
        error: null,
      });
    }

    if (condStack.length !== 0) {
      const err = {
        code: 'UNBALANCED_CONDITIONAL',
        phase: phaseName,
        message: `Unclosed OP_IF / OP_NOTIF block at end of ${phaseName} (${condStack.length} unclosed conditional(s)).`,
      };
      steps.push({
        stepIndex: steps.length,
        phase: phaseName,
        tokenIndex: -1,
        globalTokenIndex: -1,
        op: 'END_OF_SCRIPT',
        opcodeHex: null,
        executed: true,
        mainStack: snapshotMain(),
        altStack: snapshotAlt(),
        condStack: [...condStack],
        opCount,
        explanation: `FAILED (${err.code}): ${err.message}`,
        status: 'failed',
        error: err,
      });
      return { ok: false, error: err };
    }

    return { ok: true };
  }

  // Phase 1: scriptSig
  const resSig = runPhase(sigCompiled.instructions, 'scriptSig', 0);
  if (!resSig.ok) {
    return {
      ok: true,
      valid: false,
      isP2sh: false,
      error: resSig.error,
      tokens: tape,
      steps,
    };
  }

  // Snapshot stack after scriptSig for potential P2SH phase 2
  if (p2shCandidate) {
    savedP2shStack = stack.map((item) => ({ ...item }));
  }

  // Phase 2: scriptPubKey
  const resPub = runPhase(
    pubCompiled.instructions,
    'scriptPubKey',
    sigCompiled.instructions.length
  );
  if (!resPub.ok) {
    return {
      ok: true,
      valid: false,
      isP2sh: p2shCandidate,
      error: resPub.error,
      tokens: tape,
      steps,
    };
  }

  // Check stack top after scriptPubKey
  if (stack.length === 0) {
    const err = {
      code: 'EMPTY_STACK_AT_END',
      phase: 'scriptPubKey',
      message: 'Script finished with an empty Main Stack (must leave TRUE on top).',
    };
    steps.push({
      stepIndex: steps.length,
      phase: 'complete',
      tokenIndex: -1,
      globalTokenIndex: -1,
      op: 'RESULT',
      opcodeHex: null,
      executed: true,
      mainStack: snapshotMain(),
      altStack: snapshotAlt(),
      condStack: [],
      opCount: 0,
      explanation: `FAILED (${err.code}): ${err.message}`,
      status: 'failed',
      error: err,
    });
    return { ok: true, valid: false, isP2sh: p2shCandidate, error: err, tokens: tape, steps };
  }

  if (!castToBool(stack[stack.length - 1].bytes)) {
    const err = {
      code: 'FALSE_RESULT_AT_END',
      phase: 'scriptPubKey',
      message: 'Top stack element at end of scriptPubKey is FALSE (0 / empty).',
    };
    steps.push({
      stepIndex: steps.length,
      phase: 'complete',
      tokenIndex: -1,
      globalTokenIndex: -1,
      op: 'RESULT',
      opcodeHex: null,
      executed: true,
      mainStack: snapshotMain(),
      altStack: snapshotAlt(),
      condStack: [],
      opCount: 0,
      explanation: `FAILED (${err.code}): ${err.message}`,
      status: 'failed',
      error: err,
    });
    return { ok: true, valid: false, isP2sh: p2shCandidate, error: err, tokens: tape, steps };
  }

  // Phase 3: BIP-16 P2SH redeemScript evaluation
  if (p2shCandidate) {
    if (!sigIsPushOnly) {
      const err = {
        code: 'P2SH_SCRIPT_SIG_NOT_PUSH_ONLY',
        phase: 'p2shTransition',
        message: 'BIP-16 P2SH requires scriptSig to contain only data push operations.',
      };
      steps.push({
        stepIndex: steps.length,
        phase: 'p2shTransition',
        tokenIndex: -1,
        globalTokenIndex: -1,
        op: 'P2SH_ERROR',
        opcodeHex: null,
        executed: true,
        mainStack: snapshotMain(),
        altStack: snapshotAlt(),
        condStack: [],
        opCount: 0,
        explanation: `FAILED (${err.code}): ${err.message}`,
        status: 'failed',
        error: err,
      });
      return { ok: true, valid: false, isP2sh: true, error: err, tokens: tape, steps };
    }
    if (!savedP2shStack || savedP2shStack.length === 0) {
      const err = {
        code: 'P2SH_REDEEM_EMPTY',
        phase: 'p2shTransition',
        message: 'P2SH scriptSig stack is empty; no serialized redeemScript found.',
      };
      return { ok: true, valid: false, isP2sh: true, error: err, tokens: tape, steps };
    }

    // Restore post-scriptSig stack and pop serialized redeemScript
    stack.length = 0;
    altStack.length = 0;
    for (const item of savedP2shStack) {
      stack.push({ ...item });
    }
    const serializedRedeem = stack.pop();
    const redeemDisasm = disassembleBitcoinBytes(serializedRedeem.bytes);
    if (!redeemDisasm.ok) {
      const err = {
        code: redeemDisasm.code || 'P2SH_INVALID_REDEEM',
        phase: 'redeemScript',
        message: `Failed to deserialize P2SH redeemScript: ${redeemDisasm.error}`,
      };
      steps.push({
        stepIndex: steps.length,
        phase: 'p2shTransition',
        tokenIndex: -1,
        globalTokenIndex: -1,
        op: 'P2SH_DESERIALIZE',
        opcodeHex: null,
        executed: true,
        mainStack: snapshotMain(),
        altStack: snapshotAlt(),
        condStack: [],
        opCount: 0,
        explanation: `FAILED (${err.code}): ${err.message}`,
        status: 'failed',
        error: err,
      });
      return { ok: true, valid: false, isP2sh: true, error: err, tokens: tape, steps };
    }

    const redeemOffset = tape.length;
    for (let i = 0; i < redeemDisasm.instructions.length; i += 1) {
      tape.push({
        ...redeemDisasm.instructions[i],
        phase: 'redeemScript',
        phaseIndex: i,
        globalIndex: redeemOffset + i,
      });
    }

    steps.push({
      stepIndex: steps.length,
      phase: 'p2shTransition',
      tokenIndex: -1,
      globalTokenIndex: -1,
      op: 'P2SH_UNWRAP',
      opcodeHex: null,
      executed: true,
      mainStack: snapshotMain(),
      altStack: snapshotAlt(),
      condStack: [],
      opCount: 0,
      explanation: `BIP-16 P2SH Phase 2: scriptPubKey verified redeemScript hash! Restored post-scriptSig stack (${stack.length} item(s)) and unpacked ${redeemDisasm.instructions.length} redeemScript instruction(s).`,
      status: 'running',
      error: null,
    });

    const resRedeem = runPhase(redeemDisasm.instructions, 'redeemScript', redeemOffset);
    if (!resRedeem.ok) {
      return {
        ok: true,
        valid: false,
        isP2sh: true,
        error: resRedeem.error,
        tokens: tape,
        steps,
      };
    }

    if (stack.length === 0 || !castToBool(stack[stack.length - 1].bytes)) {
      const err = {
        code: stack.length === 0 ? 'EMPTY_STACK_AT_END' : 'FALSE_RESULT_AT_END',
        phase: 'redeemScript',
        message:
          stack.length === 0
            ? 'P2SH redeemScript finished with an empty Main Stack.'
            : 'P2SH redeemScript finished with FALSE on top of Main Stack.',
      };
      steps.push({
        stepIndex: steps.length,
        phase: 'complete',
        tokenIndex: -1,
        globalTokenIndex: -1,
        op: 'RESULT',
        opcodeHex: null,
        executed: true,
        mainStack: snapshotMain(),
        altStack: snapshotAlt(),
        condStack: [],
        opCount: 0,
        explanation: `FAILED (${err.code}): ${err.message}`,
        status: 'failed',
        error: err,
      });
      return { ok: true, valid: false, isP2sh: true, error: err, tokens: tape, steps };
    }
  }

  steps.push({
    stepIndex: steps.length,
    phase: 'complete',
    tokenIndex: -1,
    globalTokenIndex: -1,
    op: 'SCRIPT_VALID',
    opcodeHex: null,
    executed: true,
    mainStack: snapshotMain(),
    altStack: snapshotAlt(),
    condStack: [],
    opCount: 0,
    explanation: 'SUCCESS: Script execution completed with a truthy value on top of Main Stack.',
    status: 'valid',
    error: null,
  });

  return {
    ok: true,
    valid: true,
    isP2sh: p2shCandidate,
    error: null,
    tokens: tape,
    steps,
  };
}

// ============================================================================
// Canonical Educational Presets (P2PKH, P2SH 2-of-3 w/ Dummy Bug, CLTV/CSV, HTLC, Custom)
// ============================================================================

const DEMO_PK1 = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const DEMO_PK2 = '02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5';
const DEMO_PK3 = '02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9';
const DEMO_SIG1 =
  '3044022011111111111111111111111111111111111111111111111111111111111111110220111111111111111111111111111111111111111111111111111111111111111101';
const DEMO_SIG2 =
  '3044022022222222222222222222222222222222222222222222222222222222222222220220222222222222222222222222222222222222222222222222222222222222222201';
const DEMO_SIG3 =
  '3044022033333333333333333333333333333333333333333333333333333333333333330220333333333333333333333333333333333333333333333333333333333333333301';

const DEMO_PK1_HASH160 = bytesToHex(hash160Bytes(hexToBytes(DEMO_PK1)));
const DEMO_HTLC_SECRET = 'satoshi-secret-preimage';
const DEMO_HTLC_HASH = bytesToHex(sha256Bytes(utf8ToBytes(DEMO_HTLC_SECRET)));

const P2SH_2OF3_REDEEM_ASM = `OP_2 <${DEMO_PK1}> <${DEMO_PK2}> <${DEMO_PK3}> OP_3 OP_CHECKMULTISIG`;
const P2SH_2OF3_REDEEM_HEX = compileBitcoinAsm(P2SH_2OF3_REDEEM_ASM).hex;
const P2SH_2OF3_HASH160 = bytesToHex(hash160Bytes(hexToBytes(P2SH_2OF3_REDEEM_HEX)));

export const BITCOIN_SCRIPT_PRESETS = {
  p2pkh: {
    id: 'p2pkh',
    scriptSig: `<${DEMO_SIG1}> <${DEMO_PK1}>`,
    scriptPubKey: `OP_DUP OP_HASH160 <${DEMO_PK1_HASH160}> OP_EQUALVERIFY OP_CHECKSIG`,
    txContext: {
      keySigPairs: { [DEMO_PK1]: DEMO_SIG1 },
    },
  },
  p2shMultisig: {
    id: 'p2shMultisig',
    scriptSig: `OP_0 <${DEMO_SIG1}> <${DEMO_SIG3}> <${P2SH_2OF3_REDEEM_HEX}>`,
    scriptSigMissingDummy: `<${DEMO_SIG1}> <${DEMO_SIG3}> <${P2SH_2OF3_REDEEM_HEX}>`,
    scriptSigNonZeroDummy: `OP_1 <${DEMO_SIG1}> <${DEMO_SIG3}> <${P2SH_2OF3_REDEEM_HEX}>`,
    scriptPubKey: `OP_HASH160 <${P2SH_2OF3_HASH160}> OP_EQUAL`,
    redeemAsm: P2SH_2OF3_REDEEM_ASM,
    txContext: {
      enforceNullDummy: true,
      keySigPairs: {
        [DEMO_PK1]: DEMO_SIG1,
        [DEMO_PK2]: DEMO_SIG2,
        [DEMO_PK3]: DEMO_SIG3,
      },
    },
  },
  timelock: {
    id: 'timelock',
    cltv: {
      scriptSig: `<${DEMO_SIG1}>`,
      scriptPubKey: `850000 OP_CHECKLOCKTIMEVERIFY OP_DROP <${DEMO_PK1}> OP_CHECKSIG`,
      txContext: {
        lockTime: 850100,
        sequence: 0xfffffffe,
        keySigPairs: { [DEMO_PK1]: DEMO_SIG1 },
      },
    },
    csv: {
      scriptSig: `<${DEMO_SIG1}>`,
      scriptPubKey: `144 OP_CHECKSEQUENCEVERIFY OP_DROP <${DEMO_PK1}> OP_CHECKSIG`,
      txContext: {
        version: 2,
        sequence: 144,
        keySigPairs: { [DEMO_PK1]: DEMO_SIG1 },
      },
    },
  },
  htlc: {
    id: 'htlc',
    secretPreimage: DEMO_HTLC_SECRET,
    secretHash: DEMO_HTLC_HASH,
    claimScriptSig: `<${DEMO_SIG1}> "${DEMO_HTLC_SECRET}" OP_TRUE`,
    refundScriptSig: `<${DEMO_SIG2}> OP_FALSE`,
    scriptPubKey: `OP_IF OP_SHA256 <${DEMO_HTLC_HASH}> OP_EQUALVERIFY <${DEMO_PK1}> OP_CHECKSIG OP_ELSE 860000 OP_CHECKLOCKTIMEVERIFY OP_DROP <${DEMO_PK2}> OP_CHECKSIG OP_ENDIF`,
    txContext: {
      lockTime: 860010,
      sequence: 0xfffffffe,
      keySigPairs: {
        [DEMO_PK1]: DEMO_SIG1,
        [DEMO_PK2]: DEMO_SIG2,
      },
    },
  },
  customAltStack: {
    id: 'customAltStack',
    scriptSig: '7 3',
    scriptPubKey: 'OP_DUP OP_TOALTSTACK OP_ADD OP_FROMALTSTACK OP_SUB 7 OP_NUMEQUAL',
    txContext: {},
  },
};
