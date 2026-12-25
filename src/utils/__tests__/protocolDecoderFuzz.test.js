// @vitest-environment node
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EVM_SELECTOR_REGISTRY,
  decodeBitcoinScript,
  decodeEvmCalldata,
  inspectWeb3Address,
} from '../protocolDecoder.js';
import { mergeProgress, normalizeProgressData } from '../mergeProgress.js';
import {
  composeContext,
  getLearningPath,
  lookupGlossary,
  readLesson,
  searchContent,
} from '../../../scripts/ai-content-core.mjs';

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, arr) {
  return arr[randInt(rng, 0, arr.length - 1)];
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hasForbiddenDisplayChar(str) {
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (
      cp < 0x20 ||
      cp === 0x7f ||
      (cp >= 0x80 && cp <= 0x9f) ||
      (cp >= 0xfdd0 && cp <= 0xfdef) ||
      (cp & 0xffff) === 0xfffe ||
      (cp & 0xffff) === 0xffff
    ) {
      return true;
    }
    if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(ch)) return true;
  }
  return false;
}

describe('10,500-case deterministic adversarial fuzz suite (protocolDecoder + ai-content-core + mergeProgress)', () => {
  it('fuzzes decodeBitcoinScript over 3,000 malformed, OP_RETURN, noncharacter, and DoS cases', () => {
    const rng = createRng(0x6b010001);

    // Targeted regression 1: Unicode noncharacters (U+FDD0, U+FDEF, U+FFFE, U+FFFF) must be masked with '·'
    const nonchar = decodeBitcoinScript('6a0eefb790efb7afefbfbeefbfbf4142');
    expect(nonchar.ok).toBe(true);
    expect(nonchar.tokens[1].ascii).toBeNull();
    expect(nonchar.extractedAscii).toEqual([]);

    // Mix of printable ASCII + noncharacter with >75% printable ratio must still mask noncharacter
    const mostlyPrintable = decodeBitcoinScript(
      `6a104142434445464748494a4b4c4defb790`
    );
    expect(mostlyPrintable.ok).toBe(true);
    expect(mostlyPrintable.tokens[1].ascii).toBe('ABCDEFGHIJKLM·');
    expect(hasForbiddenDisplayChar(mostlyPrintable.tokens[1].ascii)).toBe(false);

    // Targeted regression 2: multi-MB whitespace padding rejected up front without DoS
    const hugeWs = `${' '.repeat(1_200_000)}6a0474657374`;
    expect(decodeBitcoinScript(hugeWs).ok).toBe(false);

    const xssPayloads = [
      '<script>alert(1)</script>',
      '<svg onload=alert(1)>',
      '"><img src=x onerror=alert(1)>',
      'javascript:alert(1)',
    ];

    for (let i = 0; i < 3000; i += 1) {
      const mode = i % 4;
      if (mode === 0) {
        const len = randInt(rng, 1, 96);
        const buf = new Uint8Array(len);
        for (let k = 0; k < len; k += 1) buf[k] = randInt(rng, 0, 255);
        const res = decodeBitcoinScript(bytesToHex(buf));
        expect(res.ok).toBe(true);
        expect(res.byteLength).toBe(len);
        for (const tok of res.tokens) {
          if (tok.kind === 'data' && tok.ascii !== null) {
            expect(hasForbiddenDisplayChar(tok.ascii)).toBe(false);
          }
        }
        for (const s of res.extractedAscii) {
          expect(hasForbiddenDisplayChar(s)).toBe(false);
        }
      } else if (mode === 1) {
        // Giant declared OP_PUSHDATA4 / truncated push headers
        const op = pick(rng, [0x4c, 0x4d, 0x4e]);
        const hdr = op === 0x4c ? 1 : op === 0x4d ? 2 : 4;
        const tail = randInt(rng, 0, 10);
        const buf = new Uint8Array(1 + hdr + tail);
        buf[0] = op;
        for (let k = 0; k < hdr; k += 1) buf[1 + k] = 0xff;
        for (let k = 0; k < tail; k += 1) buf[1 + hdr + k] = 0x41 + (k % 26);
        const res = decodeBitcoinScript(bytesToHex(buf));
        expect(res.ok).toBe(true);
        expect(res.truncated).toBe(true);
        expect(res.tokens[0].byteLength).toBe(tail);
      } else if (mode === 2) {
        // OP_RETURN carrying XSS + control/bidi/noncharacter bytes
        const textBytes = Buffer.from(pick(rng, xssPayloads), 'utf8');
        const noise = Uint8Array.of(0x00, 0x1f, 0xe2, 0x80, 0xae, 0xef, 0xb7, 0x90, 0xef, 0xbf, 0xbe);
        const merged = new Uint8Array(noise.length + textBytes.length);
        merged.set(textBytes, 0);
        merged.set(noise, textBytes.length);
        const hex = `6a4c${merged.length.toString(16).padStart(2, '0')}${bytesToHex(merged)}`;
        const res = decodeBitcoinScript(hex);
        expect(res.ok).toBe(true);
        expect(res.scriptType).toBe('OP_RETURN');
        if (res.tokens[1].ascii !== null) {
          expect(hasForbiddenDisplayChar(res.tokens[1].ascii)).toBe(false);
        }
      } else {
        const bad = pick(rng, [null, undefined, 0, {}, [], '', '0x', 'abc', 'zzzz', '6a\x0000', '6a\u200b00']);
        expect(decodeBitcoinScript(bad).ok).toBe(false);
      }
    }
  });

  it('fuzzes inspectWeb3Address (Bech32/Bech32m/Base58Check/EVM) over 3,000 cases incl. Unicode spoofing', () => {
    const rng = createRng(0x6b010002);

    // P0/P1 regression: Unicode Kelvin sign U+212A (lowercases to 'k') MUST NOT pass Bech32 verification!
    const validUpper = 'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4';
    expect(inspectWeb3Address(validUpper).valid).toBe(true);
    const kelvinSpoof = validUpper.replace('K', '\u212a');
    expect(inspectWeb3Address(kelvinSpoof).valid).toBe(false);

    const validUpperTr = 'BC1P0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQZK5JJ0';
    expect(inspectWeb3Address(validUpperTr).valid).toBe(true);
    expect(inspectWeb3Address(validUpperTr.replace('K', '\u212a')).valid).toBe(false);

    const validAddrs = [
      'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
      'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4',
      'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0',
      '1111111111111111111114oLvT2',
      '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
      '0x0000000000000000000000000000000000000000',
      '0x000000000000000000000000000000000000dEaD',
      '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
    ];
    const bechCharset = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
    const b58Charset = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

    for (let i = 0; i < 3000; i += 1) {
      const mode = i % 5;
      if (mode === 0) {
        // Single-char bitflip mutation of a valid Bech32/Base58 address must ALWAYS fail checksum
        const base = pick(rng, validAddrs.slice(0, 5));
        const pos = randInt(rng, base.startsWith('bc') || base.startsWith('BC') ? 4 : 1, base.length - 1);
        const origCh = base[pos];
        const pool = base.startsWith('bc')
          ? bechCharset
          : base.startsWith('BC')
            ? bechCharset.toUpperCase()
            : b58Charset;
        let repl = pick(rng, pool);
        if (repl === origCh) repl = pool[(pool.indexOf(origCh) + 1) % pool.length];
        const mutated = base.slice(0, pos) + repl + base.slice(pos + 1);
        const res = inspectWeb3Address(mutated);
        expect(res.ok).toBe(true);
        expect(res.valid).toBe(false);
      } else if (mode === 1) {
        // Unicode / control / homoglyph / mixed-case spoofing in Bech32
        const spoofChar = pick(rng, ['\u212a', '\u0130', '\u017f', '\u200b', '\u202e', '\x00', '\x80', '\ufeff']);
        const base = pick(rng, [validUpper, validUpperTr]);
        const pos = randInt(rng, 4, base.length - 2);
        const mutated = base.slice(0, pos) + spoofChar + base.slice(pos + 1);
        const res = inspectWeb3Address(mutated);
        expect(res.valid).toBe(false);
      } else if (mode === 2) {
        // Random Base58-like strings (lengths 25..37) must never crash BASE58_SCRATCH
        const len = randInt(rng, 25, 37);
        let s = pick(rng, ['1', '3', 'm', 'n', '2']);
        for (let k = 1; k < len; k += 1) s += b58Charset[randInt(rng, 0, b58Charset.length - 1)];
        const res = inspectWeb3Address(s);
        expect(res.ok).toBe(true);
        expect(typeof res.valid).toBe('boolean');
      } else if (mode === 3) {
        // Random EVM addresses & length/char mutations
        const hexLen = pick(rng, [0, 38, 39, 40, 41, 42]);
        let body = '';
        const hchars = '0123456789abcdefABCDEFgZ';
        for (let k = 0; k < hexLen; k += 1) body += hchars[randInt(rng, 0, hexLen === 40 && i % 2 === 0 ? 21 : 23)];
        const res = inspectWeb3Address(`0x${body}`);
        expect(res.ok).toBe(true);
        const isStrict = /^[0-9a-fA-F]{40}$/.test(body);
        expect(res.valid).toBe(isStrict);
      } else {
        const bad = pick(rng, [null, undefined, 123, {}, [], '', '   ', '__proto__', 'constructor', 'javascript:alert(1)', 'bc1' + 'q'.repeat(120)]);
        const res = inspectWeb3Address(bad);
        expect(typeof res.ok).toBe('boolean');
        if (res.ok) expect(res.valid).toBe(false);
      }
    }
  });

  it('fuzzes decodeEvmCalldata over 2,500 ABI/selector/padding/risk cases', () => {
    const rng = createRng(0x6b010003);
    const selectors = Object.keys(EVM_SELECTOR_REGISTRY);
    const hexChars = '0123456789abcdef';

    // Targeted huge whitespace DoS cap
    expect(decodeEvmCalldata(`${' '.repeat(1_200_000)}0xa9059cbb`).ok).toBe(false);

    for (let i = 0; i < 2500; i += 1) {
      const mode = i % 5;
      if (mode === 0) {
        // Known selector with valid or dirty-padded words
        const sel = pick(rng, selectors);
        const meta = EVM_SELECTOR_REGISTRY[sel];
        let payload = sel;
        let expectDirty = false;
        let expectHigh = false;
        for (const p of meta.params) {
          if (p.type === 'address') {
            const dirty = rng() < 0.3;
            const burn = rng() < 0.25;
            const pad = dirty ? '000000000000000000000001' : '000000000000000000000000';
            const addr = burn ? '000000000000000000000000000000000000dead' : '1111111111111111111111111111111111111111';
            if (dirty) expectDirty = true;
            if (burn) expectHigh = true;
            payload += pad + addr;
          } else if (p.type === 'bool') {
            const v = pick(rng, ['0', '1', '2']);
            if (v === '2') expectDirty = true;
            if (meta.name === 'setApprovalForAll' && v !== '0') expectHigh = true;
            payload += '0'.repeat(63) + v;
          } else if (p.type === 'uint8') {
            const dirty = rng() < 0.3;
            if (dirty) expectDirty = true;
            payload += dirty ? `${'0'.repeat(61)}1ff` : `${'0'.repeat(62)}1b`;
          } else if (p.type === 'uint256') {
            const unlim = rng() < 0.4;
            if (unlim && (meta.name === 'approve' || meta.name === 'permit') && (p.name === 'amount' || p.name === 'value')) {
              expectHigh = true;
            }
            payload += unlim ? 'f'.repeat(64) : `${'0'.repeat(60)}03e8`;
          } else {
            payload += 'a'.repeat(64);
          }
        }
        const res = decodeEvmCalldata(payload);
        expect(res.ok).toBe(true);
        expect(res.recognized).toBe(true);
        if (expectDirty) expect(res.warnings.some((w) => w.code === 'NON_CANONICAL_ABI_WORD')).toBe(true);
        if (expectHigh) expect(res.riskLevel).toBe('high');
      } else if (mode === 1) {
        // Truncated args / unaligned trailing bytes
        const sel = pick(rng, selectors);
        const extraBytes = randInt(rng, 1, 95);
        let tail = '';
        for (let k = 0; k < extraBytes * 2; k += 1) tail += hexChars[randInt(rng, 0, 15)];
        const res = decodeEvmCalldata(sel + tail);
        expect(res.ok).toBe(true);
        if (extraBytes % 32 !== 0) {
          expect(res.warnings.some((w) => w.code === 'UNALIGNED_WORDS')).toBe(true);
        }
      } else if (mode === 2) {
        // Unknown random selector
        let hex = '0x';
        const byteLen = randInt(rng, 4, 100);
        for (let k = 0; k < byteLen * 2; k += 1) hex += hexChars[randInt(rng, 0, 15)];
        const res = decodeEvmCalldata(hex);
        expect(res.ok).toBe(true);
        expect(res.byteLength).toBe(byteLen);
      } else if (mode === 3) {
        // Short (<4 bytes) or odd-length / invalid hex
        const bad = pick(rng, ['0x', '0xab', '0x123456', '0x12345', '0xzzzzzzzz', null, undefined, 42, {}]);
        expect(decodeEvmCalldata(bad).ok).toBe(false);
      } else {
        // Prototype-like strings never crash selector lookup
        const proto = pick(rng, ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty']);
        expect(decodeEvmCalldata(proto).ok).toBe(false);
      }
    }
  });

  it('fuzzes ai-content-core search/glossary/context/readLesson & mergeProgress over 2,000 cases', async () => {
    const rng = createRng(0x6b010004);

    // Targeted regressions for null options, null-proto query, clampNumber(null/""/false), corrupted index records
    const manyLessons = Array.from({ length: 8 }, (_, i) => ({
      lang: 'zh',
      moduleId: 'module-1',
      lessonId: `1-${i + 1}`,
      moduleTitle: 'Start',
      title: `Bitcoin Lesson ${i}`,
      excerpt: 'Bitcoin fundamentals',
      headings: i === 0 ? [null, { level: 2, text: 'Hash' }] : [{ level: 2, text: 'Hash' }],
      citation: i === 1 ? null : { file: `zh/l${i}.md` },
    }));
    const synthIndex = {
      lessons: [...manyLessons, null, 'bad'],
      glossary: [
        null,
        { term: undefined, definition: 'missing term' },
        { term: 'Bitcoin', definition: 'Peer-to-peer electronic cash', category: 'Core', citation: { file: 'g.js' } },
      ],
    };

    expect(searchContent(synthIndex, null).results).toEqual([]);
    expect(searchContent(synthIndex, { query: Object.create(null) }).results).toEqual([]);
    expect(searchContent(synthIndex, { query: Symbol('s') }).results).toEqual([]);
    expect(searchContent(synthIndex, { query: 'Bitcoin', limit: null }).results.length).toBe(5);
    expect(searchContent(synthIndex, { query: 'Bitcoin', limit: '' }).results.length).toBe(5);
    expect(searchContent(synthIndex, { query: 'Bitcoin', limit: false }).results.length).toBe(5);
    expect(searchContent(synthIndex, { query: 'Bitcoin', limit: Symbol('n') }).results.length).toBe(5);
    expect(lookupGlossary(synthIndex, null).results.length).toBeGreaterThan(0);
    expect(lookupGlossary(synthIndex, { query: 'Bitcoin', limit: null }).results.length).toBe(1);
    expect(getLearningPath(synthIndex, null).role).toBe('beginner');
    expect(getLearningPath(synthIndex, { role: '__proto__', lang: '__proto__' }).role).toBe('beginner');

    const ctx = await composeContext(synthIndex, { topic: 'Bitcoin', lang: 'zh', limit: 6, maxChars: 2000 });
    expect(ctx.context.length).toBeLessThanOrEqual(2000);
    expect(Array.isArray(ctx.citations)).toBe(true);

    // Symlink escape check in readLesson
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'web3-fuzz-symlink-'));
    try {
      const outside = path.join(tmpDir, 'outside-secret.txt');
      const repoDir = path.join(tmpDir, 'repo');
      const lessonLink = path.join(repoDir, 'zh', 'escape.md');
      writeFileSync(outside, 'SECRET_OUTSIDE_DATA', 'utf8');
      await import('node:fs').then((fs) => fs.mkdirSync(path.dirname(lessonLink), { recursive: true }));
      symlinkSync(outside, lessonLink);
      const escapeIndex = {
        projectRoot: repoDir,
        lessons: [
          {
            lang: 'zh',
            moduleId: 'm1',
            lessonId: '1',
            title: 'Escape',
            sourcePath: 'zh/escape.md',
          },
        ],
        glossary: [],
      };
      await expect(
        readLesson(escapeIndex, { lang: 'zh', moduleId: 'm1', lessonId: '1' })
      ).rejects.toThrow(/escapes project root|symlink/i);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }

    // mergeProgress / normalizeProgressData null & prototype pollution resilience
    expect(normalizeProgressData(null).totalExperience).toBe(0);
    const polluted = mergeProgress(
      JSON.parse('{"progress":{"__proto__":{"polluted":true},"1-1":true},"totalExperience":100}'),
      null
    );
    expect(({}).polluted).toBeUndefined();
    expect(Object.hasOwn(polluted.progress, '__proto__')).toBe(false);

    const queries = [
      'Bitcoin',
      'Taproot',
      '<script>alert(1)</script>',
      '<svg/onload=alert(1)>',
      '__proto__',
      'constructor',
      'toString',
      '\u200b\u202e\x00\x1f',
      'a'.repeat(300),
      '',
      null,
      undefined,
      123,
      Object.create(null),
      Symbol('q'),
    ];
    const limits = [undefined, null, '', false, true, -5, 0, 1, 5, 999, NaN, Infinity, -Infinity, '3', [], {}];
    const langs = ['zh', 'en', '__proto__', 'constructor', null, ''];

    for (let i = 0; i < 2000; i += 1) {
      const q = pick(rng, queries);
      const lim = pick(rng, limits);
      const lang = pick(rng, langs);
      const sr = searchContent(synthIndex, { query: q, lang, limit: lim });
      expect(Array.isArray(sr.results)).toBe(true);
      expect(sr.results.length).toBeLessThanOrEqual(20);

      const gl = lookupGlossary(synthIndex, { query: q, limit: lim });
      expect(Array.isArray(gl.results)).toBe(true);
      expect(gl.results.length).toBeLessThanOrEqual(20);

      if (i % 10 === 0) {
        const lp = getLearningPath(synthIndex, { role: pick(rng, ['beginner', 'builder', '__proto__', 'constructor', null]), lang });
        expect(Array.isArray(lp.lessons)).toBe(true);
        const mp = mergeProgress(
          rng() < 0.3 ? null : { totalExperience: pick(rng, [0, -5, NaN, Infinity, 500]), lastStudyDate: pick(rng, [null, '2026-01-01', 12345, 'bad']) },
          rng() < 0.3 ? null : { totalExperience: pick(rng, [0, 1000, NaN]), lastStudyDate: pick(rng, [null, '2026-06-01', 'invalid']) }
        );
        expect(Number.isFinite(mp.totalExperience)).toBe(true);
        expect(mp.totalExperience).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
