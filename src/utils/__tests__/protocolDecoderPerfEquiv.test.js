// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decodeBitcoinScript, decodeEvmCalldata, inspectWeb3Address } from '../protocolDecoder.js';
import { getLearningPath, lookupGlossary, searchContent } from '../../../scripts/ai-content-core.mjs';

describe('protocolDecoder & ai-content-core optimization equivalence', () => {
  it('matches exact ABI padding & uint256 boundary behavior across canonical and dirty inputs', () => {
    const permitClean =
      '  0xD505ACCF ' +
      '0000000000000000000000001111111111111111111111111111111111111111' +
      '0000000000000000000000002222222222222222222222222222222222222222' +
      '8000000000000000000000000000000000000000000000000000000000000000' +
      '0000000000000000000000000000000000000000000000000000000069000000' +
      '00000000000000000000000000000000000000000000000000000000000000ff' +
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' +
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

    const res = decodeEvmCalldata(permitClean);
    expect(res.ok).toBe(true);
    expect(res.riskLevel).toBe('high');
    expect(res.params[2].label).toContain('Near-Unlimited');
    expect(res.params[4]).toEqual({ name: 'v', type: 'uint8', value: '255' });
    expect(res.warnings.some((w) => w.code === 'UNLIMITED_APPROVAL')).toBe(true);
    expect(res.warnings.some((w) => w.code === 'NON_CANONICAL_ABI_WORD')).toBe(false);

    const revoke =
      '0x095ea7b3' +
      '0000000000000000000000001111111254fb6c44bac0bed2854e76f90643097d' +
      '0000000000000000000000000000000000000000000000000000000000000000';
    const revokeRes = decodeEvmCalldata(revoke);
    expect(revokeRes.riskLevel).toBe('low');
    expect(revokeRes.warnings.some((w) => w.code === 'APPROVAL_REVOKE')).toBe(true);
  });

  it('decodes long ASCII fast-path and mixed UTF-8/invalid byte spans in Bitcoin scripts identically', () => {
    const asciiMsg = 'The Times 03/Jan/2009 Chancellor on brink of second bailout for banks!';
    const asciiHex = Buffer.from(asciiMsg, 'utf8').toString('hex');
    const opReturn = `6a4c${asciiMsg.length.toString(16).padStart(2, '0')}${asciiHex}`;
    const res = decodeBitcoinScript(opReturn);
    expect(res.ok).toBe(true);
    expect(res.scriptType).toBe('OP_RETURN');
    expect(res.tokens[1].hex).toBe(asciiHex);
    expect(res.extractedAscii).toEqual([asciiMsg]);

    // Mixed printable ASCII (>24 bytes) + valid UTF-8 + invalid byte 0xff + control byte 0x01
    const mixedBuf = Buffer.concat([
      Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ012345', 'ascii'),
      Buffer.from('比特币', 'utf8'),
      Buffer.from([0xff, 0x01]),
    ]);
    const mixedScript = `6a${mixedBuf.length.toString(16).padStart(2, '0')}${mixedBuf.toString('hex')}`;
    const mixedRes = decodeBitcoinScript(mixedScript);
    expect(mixedRes.ok).toBe(true);
    expect(mixedRes.tokens[1].ascii).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ012345比特币··');
  });

  it('verifies Base58Check zero-BigInt decoding and Bech32/Bech32m edge vectors', () => {
    // Valid burn address with 21 leading '1' chars
    expect(inspectWeb3Address('1111111111111111111114oLvT2').valid).toBe(true);
    // All-1s 26-char address decodes to 26 zero bytes -> exact length error
    const tooLongZeros = inspectWeb3Address('1'.repeat(26));
    expect(tooLongZeros.valid).toBe(false);
    expect(tooLongZeros.warnings[0]).toContain('got 26');

    // Uppercase Taproot Bech32m
    const upperTr = inspectWeb3Address(
      'BC1P0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQZK5JJ0'
    );
    expect(upperTr.valid).toBe(true);
    expect(upperTr.encoding).toBe('bech32m');
    expect(upperTr.witnessProgramHex).toHaveLength(64);
  });

  it('invalidates search WeakMap cache cleanly when index arrays change and scores single/multi-term queries identically', () => {
    const index = {
      lessons: [
        {
          lang: 'en',
          moduleId: 'module-1',
          lessonId: '1-1',
          moduleTitle: 'Start',
          moduleTitleEn: 'Start',
          title: 'Bitcoin Taproot',
          titleEn: 'Bitcoin Taproot',
          path: 'start/taproot',
          excerpt: 'Schnorr signatures and MAST scripts.',
          headings: [{ level: 2, text: 'Schnorr Overview' }],
          citation: { file: 'en/start/taproot/README.md' },
        },
      ],
      glossary: [
        {
          type: 'glossary',
          term: 'Taproot',
          definition: 'Bitcoin upgrade combining Schnorr and MAST.',
          definitionEn: 'Bitcoin upgrade combining Schnorr and MAST.',
          category: 'Bitcoin',
          categoryEn: 'Bitcoin',
          citation: { file: 'src/config/glossaryData.js' },
        },
      ],
    };

    const singleHit = searchContent(index, { query: 'Taproot', lang: 'en', limit: 5 });
    expect(singleHit.results).toHaveLength(2);
    expect(searchContent(index, { query: 'NonexistentTerm', lang: 'en', limit: 5 }).results).toEqual([]);

    const multiHit = searchContent(index, { query: 'Bitcoin Schnorr', lang: 'en', limit: 5 });
    expect(multiHit.results[0].score).toBe(2 * 20 + 'bitcoinschnorr'.length);

    // Append a new lesson -> WeakMap cache length guard must automatically refresh
    index.lessons.push({
      lang: 'en',
      moduleId: 'module-1',
      lessonId: '1-2',
      moduleTitle: 'Start',
      moduleTitleEn: 'Start',
      title: 'Unique Added Lesson',
      titleEn: 'Unique Added Lesson',
      path: 'start/added',
      excerpt: 'Freshly appended content.',
      headings: [],
      citation: { file: 'en/start/added/README.md' },
    });

    const afterPush = searchContent(index, { query: 'Unique Added', lang: 'en', limit: 5 });
    expect(afterPush.results).toHaveLength(1);
    expect(afterPush.results[0].lessonId).toBe('1-2');

    const glos = lookupGlossary(index, { query: 'Taproot', limit: 5 });
    expect(glos.results[0].term).toBe('Taproot');
    expect(glos.results[0].score).toBe((100 + 'taproot'.length) * 10);

    const lp = getLearningPath(index, { role: 'beginner', lang: 'en' });
    expect(lp.lessons.map((l) => l.lessonId)).toEqual(['1-1', '1-2']);
  });
});
