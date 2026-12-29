// @vitest-environment node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { COURSE_DATA } from '../../src/config/courseData.js';
import {
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
  evaluateEip712,
} from '../../src/utils/evmCalldataEip712.js';
import {
  CHECKED_DATE_UTC,
  CSV_FORMULA_TRIGGER_RE,
  CURRICULUM_CSV_COLUMNS,
  CURRICULUM_SCHEMA_FIELDS,
  DATAPACKAGE_SCHEMA_URL,
  DATASET_FILES,
  LICENSE_SPDX,
  LICENSE_SPDX_ID,
  SECURITY_VECTORS_CSV_COLUMNS,
  SECURITY_VECTORS_SCHEMA_FIELDS,
  buildDatasetExtraLinksHtml,
  buildGeoDatasets,
  canonicalJsonStringify,
  checkGeoDatasets,
  renderCurriculumHtml,
  renderDatasetHtmlShell,
  renderVectorsHtml,
  sanitizeCsvCell,
  sanitizeHtmlHref,
  toRfc4180Csv,
  writeGeoDatasets,
} from '../build-geo-datasets.mjs';

const SCRIPT_DIR = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '../..');

let tempRoot;

afterEach(async () => {
  if (tempRoot) {
    await rm(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
  }
});

/**
 * Strict RFC 4180 parser for verifying generated CSV files byte-for-byte.
 * Rejects missing CRLF termination, bare CR/LF, unclosed quotes, stray mid-field
 * quotes, trailing characters after closing quotes, and ragged row widths.
 */
function parseRfc4180Csv(text) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error('CSV input must be a non-empty string');
  }
  if (!text.endsWith('\r\n')) {
    throw new Error('RFC 4180 CSV must terminate with CRLF');
  }

  let inQuotes = false;
  let fieldStarted = false;
  let justClosedQuote = false;
  const rows = [];
  let row = [];
  let field = '';

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
        justClosedQuote = true;
      } else {
        field += ch;
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === ',') {
        row.push(field);
        field = '';
        fieldStarted = false;
        justClosedQuote = false;
        continue;
      }
      if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        fieldStarted = false;
        justClosedQuote = false;
        i += 1;
        continue;
      }
      throw new Error(`Invalid character after closing quote at offset ${i}`);
    }

    if (ch === '"') {
      if (fieldStarted) {
        throw new Error(`Unescaped quote inside unquoted field at offset ${i}`);
      }
      inQuotes = true;
      fieldStarted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
      fieldStarted = false;
    } else if (ch === '\r') {
      if (next !== '\n') {
        throw new Error(`Bare CR outside quoted field at offset ${i}`);
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStarted = false;
      i += 1;
    } else if (ch === '\n') {
      throw new Error(`Bare LF outside quoted field at offset ${i}`);
    } else {
      field += ch;
      fieldStarted = true;
    }
  }

  if (inQuotes) {
    throw new Error('Unterminated quoted field in CSV');
  }
  if (row.length > 0 || fieldStarted) {
    throw new Error('Trailing unterminated record in CSV');
  }
  if (rows.length === 0) {
    throw new Error('CSV is missing header row');
  }

  const [header, ...body] = rows;
  const objects = body.map((cells, rowIdx) => {
    if (cells.length !== header.length) {
      throw new Error(
        `CSV row ${rowIdx + 1} has ${cells.length} fields, expected ${header.length}`
      );
    }
    return Object.fromEntries(header.map((col, idx) => [col, cells[idx]]));
  });
  return { header, rows: objects };
}

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function formatJsonRowForCsvComparison(row, col) {
  const val = row[col];
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) return sanitizeCsvCell(val.join('|'));
  return sanitizeCsvCell(val);
}

describe('build-geo-datasets', () => {
  it('passes node scripts/build-geo-datasets.mjs --check byte-for-byte', async () => {
    const result = await checkGeoDatasets({ projectRoot: PROJECT_ROOT });
    expect(result.ok).toBe(true);
    expect(result.mismatches).toEqual([]);

    const stdout = execFileSync(
      process.execPath,
      [path.join(PROJECT_ROOT, 'scripts', 'build-geo-datasets.mjs'), '--check'],
      { cwd: PROJECT_ROOT, encoding: 'utf8' }
    );
    expect(stdout).toContain('[geo:check] OK');
  });

  it('maintains exact JSON <-> CSV row and column parity for web3-curriculum-index with live SHA-256 hashes', async () => {
    const jsonRaw = await readFile(path.join(PROJECT_ROOT, DATASET_FILES.curriculumJson), 'utf8');
    const csvRaw = await readFile(path.join(PROJECT_ROOT, DATASET_FILES.curriculumCsv), 'utf8');
    const dataset = JSON.parse(jsonRaw);
    const parsedCsv = parseRfc4180Csv(csvRaw);

    const expectedLessonCount = COURSE_DATA.reduce((sum, m) => sum + m.lessons.length, 0);
    expect(dataset.license).toBe(LICENSE_SPDX);
    expect(dataset.checked_date_utc).toBe(CHECKED_DATE_UTC);
    expect(dataset.counts.modules).toBe(COURSE_DATA.length);
    expect(dataset.counts.lessons).toBe(expectedLessonCount);
    expect(dataset.counts.totalRows).toBe(expectedLessonCount);
    expect(dataset.rows).toHaveLength(expectedLessonCount);
    expect(parsedCsv.header).toEqual(CURRICULUM_CSV_COLUMNS);
    expect(parsedCsv.rows).toHaveLength(dataset.rows.length);

    for (let i = 0; i < dataset.rows.length; i += 1) {
      const jsonRow = dataset.rows[i];
      const csvRow = parsedCsv.rows[i];
      expect(jsonRow.license).toBe('CC BY 4.0');
      expect(jsonRow.checked_date_utc).toBe('2026-12-26');
      expect(jsonRow.has_zh).toBe(true);
      expect(jsonRow.has_en).toBe(true);
      expect(jsonRow.title_zh.length).toBeGreaterThan(0);
      expect(jsonRow.title_en.length).toBeGreaterThan(0);

      for (const col of CURRICULUM_CSV_COLUMNS) {
        expect(csvRow[col]).toBe(formatJsonRowForCsvComparison(jsonRow, col));
      }

      // Live verify raw file SHA-256 fingerprints
      const zhBytes = await readFile(path.join(PROJECT_ROOT, jsonRow.source_file_zh));
      const enBytes = await readFile(path.join(PROJECT_ROOT, jsonRow.source_file_en));
      expect(jsonRow.sha256_zh).toBe(sha256(zhBytes));
      expect(jsonRow.sha256_en).toBe(sha256(enBytes));
      expect(jsonRow.bytes_zh).toBe(zhBytes.byteLength);
      expect(jsonRow.bytes_en).toBe(enBytes.byteLength);
    }

    // Verify interactive labs present
    const interactive = dataset.rows.filter((r) => r.lab_kind === 'internal-interactive');
    expect(interactive.length).toBe(6);
    expect(interactive.map((r) => r.lab_path)).toEqual(
      expect.arrayContaining(['/labs/bitcoin-script', '/labs/eip712-calldata'])
    );
  });

  it('matches live evmCalldataEip712.js recomputation 1:1 for every EIP-712 & calldata vector in JSON and CSV', async () => {
    const jsonRaw = await readFile(path.join(PROJECT_ROOT, DATASET_FILES.vectorsJson), 'utf8');
    const csvRaw = await readFile(path.join(PROJECT_ROOT, DATASET_FILES.vectorsCsv), 'utf8');
    const dataset = JSON.parse(jsonRaw);
    const parsedCsv = parseRfc4180Csv(csvRaw);

    expect(dataset.license).toBe('CC BY 4.0');
    expect(dataset.checked_date_utc).toBe('2026-12-26');
    expect(dataset.securityNotes.containsPrivateKeys).toBe(false);
    expect(parsedCsv.header).toEqual(SECURITY_VECTORS_CSV_COLUMNS);
    expect(parsedCsv.rows).toHaveLength(dataset.rows.length);
    expect(dataset.counts.totalRows).toBe(dataset.rows.length);

    let eip712Count = 0;
    let calldataCount = 0;

    for (let i = 0; i < dataset.rows.length; i += 1) {
      const jsonRow = dataset.rows[i];
      const csvRow = parsedCsv.rows[i];

      for (const col of SECURITY_VECTORS_CSV_COLUMNS) {
        expect(csvRow[col]).toBe(formatJsonRowForCsvComparison(jsonRow, col));
      }
      expect(jsonRow.warning_zh.length).toBeGreaterThan(0);
      expect(jsonRow.warning_en.length).toBeGreaterThan(0);

      if (jsonRow.vector_kind === 'eip712-typed-data') {
        eip712Count += 1;
        const live = evaluateEip712(jsonRow.typed_data, {
          expectedChainId: jsonRow.expected_chain_id,
          currentTimestamp: jsonRow.reference_timestamp_utc,
        });
        expect(live.ok).toBe(true);
        expect(jsonRow.primary_type).toBe(live.primaryType);
        expect(jsonRow.canonical_signature).toBe(live.encodedMessageType);
        expect(jsonRow.encoded_domain_type).toBe(live.encodedDomainType);
        expect(jsonRow.domain_type_hash).toBe(live.domainTypeHash);
        expect(jsonRow.message_type_hash).toBe(live.messageTypeHash);
        expect(jsonRow.domain_separator).toBe(live.domainSeparator);
        expect(jsonRow.struct_hash).toBe(live.structHash);
        expect(jsonRow.signing_digest).toBe(live.signingDigest);
        expect(jsonRow.risk_level).toBe(live.riskLevel);
        expect(jsonRow.warning_codes).toEqual([...new Set(live.warnings.map((w) => w.code))]);
        expect(jsonRow.payload_sha256).toBe(sha256(canonicalJsonStringify(jsonRow.typed_data)));

        // Exact CSV hash parity
        expect(csvRow.domain_separator).toBe(live.domainSeparator);
        expect(csvRow.struct_hash).toBe(live.structHash);
        expect(csvRow.signing_digest).toBe(live.signingDigest);
        expect(csvRow.risk_level).toBe(live.riskLevel);
        expect(csvRow.warning_codes).toBe([...new Set(live.warnings.map((w) => w.code))].join('|'));
      } else {
        calldataCount += 1;
        const built = buildEvmCalldata({
          signature: jsonRow.canonical_signature,
          args: jsonRow.calldata_args,
        });
        expect(built.ok).toBe(true);
        const decoded = decodeEvmCalldataAdvanced(jsonRow.calldata, jsonRow.canonical_signature);
        const decodedDefault = decodeEvmCalldataAdvanced(jsonRow.calldata);
        expect(decoded.ok).toBe(true);
        expect(decodedDefault.ok).toBe(true);
        expect(jsonRow.calldata).toBe(built.calldata);
        expect(jsonRow.function_selector).toBe(built.selector);
        expect(jsonRow.risk_level).toBe(decoded.riskLevel);
        expect(jsonRow.decoded_params).toEqual(decodedDefault.params);
        expect(jsonRow.decoded_params.map(({ type, value }) => ({ type, value }))).toEqual(
          decoded.params.map(({ type, value }) => ({ type, value }))
        );
        expect(jsonRow.warning_codes).toEqual([...new Set(decoded.warnings.map((w) => w.code))]);
        expect(jsonRow.payload_sha256).toBe(sha256(jsonRow.calldata.toLowerCase()));

        expect(csvRow.function_selector).toBe(built.selector);
        expect(csvRow.canonical_signature).toBe(built.canonicalSignature);
        expect(csvRow.risk_level).toBe(decoded.riskLevel);
        expect(csvRow.warning_codes).toBe(
          [...new Set(decoded.warnings.map((w) => w.code))].join('|')
        );
      }
    }

    expect(eip712Count).toBe(dataset.counts.eip712Vectors);
    expect(calldataCount).toBe(dataset.counts.calldataVectors);

    // Must cover canonical EIP-712 Mail spec + Permit2 uint160 phishing vector
    const mail = dataset.rows.find((r) => r.vector_id === 'eip712-canonical-mail');
    expect(mail.signing_digest).toBe(
      '0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2'
    );
    expect(
      dataset.rows.some(
        (r) =>
          r.vector_id === 'eip712-permit2-single-unlimited-phishing' && r.risk_level === 'critical'
      )
    ).toBe(true);
    expect(
      dataset.rows.some(
        (r) =>
          r.vector_id === 'eip712-permit2-batch-unlimited-phishing' && r.risk_level === 'critical'
      )
    ).toBe(true);
  });

  it('enforces RFC 4180 quoting and CWE-1236 formula injection protection across helper and generated CSVs', async () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('\'=CMD|"/C calc"!A0');
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeCsvCell('\r=1+1')).toBe("'\r=1+1");
    expect(sanitizeCsvCell('  =1+1')).toBe("'  =1+1");
    expect(sanitizeCsvCell('0x095ea7b3')).toBe('0x095ea7b3');

    const maliciousCsv = toRfc4180Csv(
      ['a', 'b'],
      [{ a: '=HYPERLINK("https://evil.example","click")', b: 'line1,\n"line2"' }]
    );
    const parsedMalicious = parseRfc4180Csv(maliciousCsv);
    expect(parsedMalicious.rows[0].a).toBe('\'=HYPERLINK("https://evil.example","click")');
    expect(parsedMalicious.rows[0].b).toBe('line1,\n"line2"');

    // Every cell in both generated CSV datasets must be free of unescaped CWE-1236 triggers
    for (const relPath of [DATASET_FILES.curriculumCsv, DATASET_FILES.vectorsCsv]) {
      const csvText = await readFile(path.join(PROJECT_ROOT, relPath), 'utf8');
      const parsed = parseRfc4180Csv(csvText);
      for (const row of parsed.rows) {
        for (const val of Object.values(row)) {
          expect(CSV_FORMULA_TRIGGER_RE.test(val)).toBe(false);
        }
      }
    }
  });

  it('neutralizes Unicode Cf/Zs/Zl/Zp/Cc, BOM, pipe, and fullwidth CWE-1236 formula bypasses', () => {
    const unicodeHostileCells = [
      '\u2060=1+1', // Cf WORD JOINER
      '\u200b+cmd|"/C calc"!A0', // Cf ZERO WIDTH SPACE
      '\u202e@SUM(1)', // Cf RIGHT-TO-LEFT OVERRIDE
      '\u00ad-1+1', // Cf SOFT HYPHEN
      '\ufeff=1+1', // BOM
      '\u180e\u2060\uff1d1+1', // MONGOLIAN VOWEL SEPARATOR + WJ + fullwidth =
      '\u00a0=1+1', // Zs NBSP
      '\u2003+1+1', // Zs EM SPACE
      '\u3000-1+1', // Zs IDEOGRAPHIC SPACE
      '\u2028=1+1', // Zl LINE SEPARATOR
      '\u2029@SUM(1)', // Zp PARAGRAPH SEPARATOR
      '\u0000=1+1', // Cc NUL
      '\u000b=1+1', // Cc VT
      '\n=1+1', // Cc LF
      '\u0085=1+1', // Cc NEL
      '|cmd|"/C calc"!A0', // ASCII pipe
      '\uff1d1+1', // fullwidth =
      '\uff0b1+1', // fullwidth +
      '\uff0d1+1', // fullwidth -
      '\uff20SUM(1)', // fullwidth @
      '\uff5ccmd', // fullwidth |
      '\u22121+1', // Unicode minus
      '\u2060\u22121+1', // Cf + Unicode minus
      '\ufe661+1', // small-form =
      '\ufe621+1', // small-form +
      '\ufe631+1', // small-form -
      '\ufe6bSUM(1)', // small-form @
    ];

    for (const payload of unicodeHostileCells) {
      const safe = sanitizeCsvCell(payload);
      expect(safe, `Expected leading quote for ${JSON.stringify(payload)}`).toBe(`'${payload}`);
      expect(CSV_FORMULA_TRIGGER_RE.test(safe)).toBe(false);
    }

    expect(() => sanitizeCsvCell(Number.NaN)).toThrow(/non-finite/i);
    expect(() => sanitizeCsvCell(Number.POSITIVE_INFINITY)).toThrow(/non-finite/i);

    const encoded = toRfc4180Csv(
      ['payload'],
      unicodeHostileCells.map((payload) => ({ payload }))
    );
    const reparsed = parseRfc4180Csv(encoded);
    expect(reparsed.rows).toHaveLength(unicodeHostileCells.length);
    for (let i = 0; i < unicodeHostileCells.length; i += 1) {
      expect(reparsed.rows[i].payload).toBe(`'${unicodeHostileCells[i]}`);
    }
  });

  it('rejects unclosed quotes, stray quotes, trailing chars, and bad line endings in strict parseRfc4180Csv', () => {
    expect(() => parseRfc4180Csv('')).toThrow(/non-empty/i);
    expect(() => parseRfc4180Csv('a,b\n1,2\r\n')).toThrow(/Bare LF/i);
    expect(() => parseRfc4180Csv('a,b\r1,2\r\n')).toThrow(/Bare CR/i);
    expect(() => parseRfc4180Csv('a,b\r\n1,2')).toThrow(/CRLF/i);
    expect(() => parseRfc4180Csv('a,b\r\n"unclosed,2\r\n')).toThrow(/Unterminated quoted field/i);
    expect(() => parseRfc4180Csv('a,b\r\n"escaped""still-open\r\n')).toThrow(
      /Unterminated quoted field/i
    );
    expect(() => parseRfc4180Csv('a,b\r\nstray"quote,2\r\n')).toThrow(
      /Unescaped quote inside unquoted field/i
    );
    expect(() => parseRfc4180Csv('a,b\r\n "leading-space",2\r\n')).toThrow(
      /Unescaped quote inside unquoted field/i
    );
    expect(() => parseRfc4180Csv('a,b\r\n"closed"trailing,2\r\n')).toThrow(
      /Invalid character after closing quote/i
    );
    expect(() => parseRfc4180Csv('a,b\r\n""x,2\r\n')).toThrow(
      /Invalid character after closing quote/i
    );
    expect(() => parseRfc4180Csv('a,b\r\n"closed" ,2\r\n')).toThrow(
      /Invalid character after closing quote/i
    );
    expect(() => parseRfc4180Csv('a,b\r\nonly-one\r\n')).toThrow(/expected 2/i);
  });

  it('contains zero private-key, mnemonic, or secret token leaks across generated GEO files', async () => {
    const secretPatterns = [
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /\bprivate[_ -]?key\b\s*[:=]\s*["']?0x?[0-9a-fA-F]{64}/i,
      /\b(mnemonic|seed\s*phrase)\b\s*[:=]/i,
      /\b(xprv|tprv)[1-9A-HJ-NP-Za-km-z]{50,}/,
      /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/,
      /\bsk-[A-Za-z0-9_-]{20,}/,
      /\bAKIA[0-9A-Z]{16}\b/,
      /\bAIza[0-9A-Za-z_-]{35}\b/,
    ];

    for (const relPath of Object.values(DATASET_FILES)) {
      const text = await readFile(path.join(PROJECT_ROOT, relPath), 'utf8');
      for (const pattern of secretPatterns) {
        expect(text, `${relPath} matched ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it('exposes both JSON and CSV CC BY 4.0 datasets via llms.txt and ai/manifest.json', async () => {
    const publicLlms = await readFile(path.join(PROJECT_ROOT, 'public', 'llms.txt'), 'utf8');
    const publicManifest = JSON.parse(
      await readFile(path.join(PROJECT_ROOT, 'public', 'ai', 'manifest.json'), 'utf8')
    );

    const expectedUrls = [
      'https://web3.bhbtc.xyz/data/datapackage.json',
      'https://web3.bhbtc.xyz/data/web3-curriculum-index.json',
      'https://web3.bhbtc.xyz/data/web3-curriculum-index.csv',
      'https://web3.bhbtc.xyz/data/eip712-phishing-vectors.json',
      'https://web3.bhbtc.xyz/data/eip712-phishing-vectors.csv',
    ];

    for (const url of expectedUrls) {
      expect(publicLlms).toContain(url);
    }
    expect(publicLlms).toContain('CC BY 4.0');

    expect(publicManifest.artifactContract.publicSurfaces).toContain(
      'public/data/datapackage.json'
    );
    expect(publicManifest.datasets.license).toBe('CC BY 4.0');
    expect(publicManifest.datasets.licenseSpdx).toBe('CC-BY-4.0');
    expect(publicManifest.datasets.checkedDateUtc).toBe('2026-12-26');
    expect(publicManifest.datasets.datapackagePath).toBe('public/data/datapackage.json');
    expect(publicManifest.datasets.datapackageUrl).toBe(
      'https://web3.bhbtc.xyz/data/datapackage.json'
    );
    const manifestUrls = [
      publicManifest.datasets.datapackageUrl,
      ...publicManifest.datasets.entries.flatMap((e) => [e.jsonUrl, e.csvUrl]),
    ];
    expect(manifestUrls).toEqual(expect.arrayContaining(expectedUrls));

    const sourceLlms = await readFile(path.join(PROJECT_ROOT, 'ai', 'llms.txt'), 'utf8');
    const sourceManifest = await readFile(path.join(PROJECT_ROOT, 'ai', 'manifest.json'), 'utf8');
    const publicManifestRaw = await readFile(
      path.join(PROJECT_ROOT, 'public', 'ai', 'manifest.json'),
      'utf8'
    );
    expect(publicLlms).toBe(sourceLlms);
    expect(publicManifestRaw).toBe(sourceManifest);
  });

  it('produces deterministic byte-for-byte identical outputs across repeated builds', async () => {
    const first = await buildGeoDatasets({ projectRoot: PROJECT_ROOT });
    const second = await buildGeoDatasets({ projectRoot: PROJECT_ROOT });
    for (const relPath of Object.values(DATASET_FILES)) {
      expect(second.outputs[relPath]).toBe(first.outputs[relPath]);
    }
  });

  it('detects missing and tampered dataset files via checkGeoDatasets', async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'web3-geo-drift-'));
    await cp(path.join(PROJECT_ROOT, 'zh'), path.join(tempRoot, 'zh'), { recursive: true });
    await cp(path.join(PROJECT_ROOT, 'en'), path.join(tempRoot, 'en'), { recursive: true });

    await writeGeoDatasets({ projectRoot: tempRoot });
    const clean = await checkGeoDatasets({ projectRoot: tempRoot });
    expect(clean.ok).toBe(true);

    // Tamper one CSV file, tamper datapackage.json, and delete one JSON file
    await writeFile(
      path.join(tempRoot, DATASET_FILES.vectorsCsv),
      'tampered,csv\r\n1,2\r\n',
      'utf8'
    );
    await writeFile(path.join(tempRoot, DATASET_FILES.datapackageJson), '{}\n', 'utf8');
    await unlink(path.join(tempRoot, DATASET_FILES.curriculumJson));

    const drifted = await checkGeoDatasets({ projectRoot: tempRoot });
    expect(drifted.ok).toBe(false);
    expect(drifted.mismatches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ file: DATASET_FILES.vectorsCsv, reason: 'content-mismatch' }),
        expect.objectContaining({
          file: DATASET_FILES.datapackageJson,
          reason: 'content-mismatch',
        }),
        expect.objectContaining({ file: DATASET_FILES.curriculumJson, reason: 'missing' }),
      ])
    );
  });

  it('publishes a Frictionless datapackage.json with exact byte lengths, SHA-256 checksums, and row counts', async () => {
    const dpRaw = await readFile(path.join(PROJECT_ROOT, DATASET_FILES.datapackageJson), 'utf8');
    const dp = JSON.parse(dpRaw);

    expect(dp.$schema).toBe(DATAPACKAGE_SCHEMA_URL);
    expect(dp.profile).toBe('data-package');
    expect(dp.license).toBe(LICENSE_SPDX_ID);
    expect(dp.checked_date_utc).toBe(CHECKED_DATE_UTC);
    expect(dp.resources).toHaveLength(4);

    const curriculumDataset = JSON.parse(
      await readFile(path.join(PROJECT_ROOT, DATASET_FILES.curriculumJson), 'utf8')
    );
    const vectorsDataset = JSON.parse(
      await readFile(path.join(PROJECT_ROOT, DATASET_FILES.vectorsJson), 'utf8')
    );

    const expectedResources = [
      {
        file: DATASET_FILES.curriculumJson,
        path: 'web3-curriculum-index.json',
        mediatype: 'application/json',
        rowCount: curriculumDataset.rows.length,
        schemaFields: null,
      },
      {
        file: DATASET_FILES.curriculumCsv,
        path: 'web3-curriculum-index.csv',
        mediatype: 'text/csv',
        rowCount: curriculumDataset.rows.length,
        schemaFields: CURRICULUM_SCHEMA_FIELDS,
      },
      {
        file: DATASET_FILES.vectorsJson,
        path: 'eip712-phishing-vectors.json',
        mediatype: 'application/json',
        rowCount: vectorsDataset.rows.length,
        schemaFields: null,
      },
      {
        file: DATASET_FILES.vectorsCsv,
        path: 'eip712-phishing-vectors.csv',
        mediatype: 'text/csv',
        rowCount: vectorsDataset.rows.length,
        schemaFields: SECURITY_VECTORS_SCHEMA_FIELDS,
      },
    ];

    expect(dp.resources.map((r) => r.path)).toEqual(expectedResources.map((e) => e.path));

    for (const expected of expectedResources) {
      const res = dp.resources.find((r) => r.path === expected.path);
      const rawBytes = await readFile(path.join(PROJECT_ROOT, expected.file));
      expect(res.bytes).toBe(rawBytes.byteLength);
      expect(res.hash).toBe(`sha256:${sha256(rawBytes)}`);
      expect(res.row_count).toBe(expected.rowCount);
      expect(res.mediatype).toBe(expected.mediatype);
      expect(res.license).toBe('CC-BY-4.0');
      expect(res.checked_date_utc).toBe('2026-12-26');
      expect(res.url).toBe(`https://web3.bhbtc.xyz/data/${expected.path}`);
      if (expected.schemaFields) {
        expect(res.profile).toBe('tabular-data-resource');
        expect(res.dialect.lineTerminator).toBe('\r\n');
        expect(res.schema.fields).toEqual(expected.schemaFields);
      }
    }
  });

  it('retains Node <20.11 import.meta.dirname fallback in both generator script and test file', async () => {
    const scriptSrc = await readFile(
      path.join(PROJECT_ROOT, 'scripts', 'build-geo-datasets.mjs'),
      'utf8'
    );
    const testSrc = await readFile(
      path.join(PROJECT_ROOT, 'scripts', '__tests__', 'build-geo-datasets.test.js'),
      'utf8'
    );
    const fallbackPattern =
      /import\.meta\.dirname\s*\?\?\s*path\.dirname\(fileURLToPath\(import\.meta\.url\)\)/;
    expect(scriptSrc).toMatch(fallbackPattern);
    expect(testSrc).toMatch(fallbackPattern);
  });

  it('validates Frictionless datapackage.json metadata, HTTPS URLs, and zero-leak invariants', async () => {
    const dp = JSON.parse(
      await readFile(path.join(PROJECT_ROOT, DATASET_FILES.datapackageJson), 'utf8')
    );

    expect(dp.id).toBe('https://web3.bhbtc.xyz/data/datapackage.json');
    expect(dp.homepage).toBe('https://web3.bhbtc.xyz/');
    expect(dp.licenses).toEqual([
      {
        name: 'CC-BY-4.0',
        title: 'Creative Commons Attribution 4.0 International',
        path: 'https://creativecommons.org/licenses/by/4.0/',
      },
    ]);
    expect(dp.sources.length).toBeGreaterThanOrEqual(2);
    for (const src of dp.sources) {
      expect(src.path).toMatch(/^https:\/\/github\.com\//);
    }
    for (const resource of dp.resources) {
      expect(resource.url).toMatch(/^https:\/\/web3\.bhbtc\.xyz\/data\//);
      expect(resource.encoding).toBe('utf-8');
      expect(resource.licenses).toEqual(dp.licenses);
    }
  });

  it('executes writeGeoDatasets + checkGeoDatasets end-to-end in a clean temp workspace', async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'web3-geo-write-'));
    await cp(path.join(PROJECT_ROOT, 'zh'), path.join(tempRoot, 'zh'), { recursive: true });
    await cp(path.join(PROJECT_ROOT, 'en'), path.join(tempRoot, 'en'), { recursive: true });

    const written = await writeGeoDatasets({ projectRoot: tempRoot });
    expect(written.files).toEqual(Object.values(DATASET_FILES));
    expect(written.resourceCount).toBe(4);

    const verified = await checkGeoDatasets({ projectRoot: tempRoot });
    expect(verified.ok).toBe(true);
    expect(verified.checkedFiles).toEqual(Object.values(DATASET_FILES));
    expect(verified.mismatches).toEqual([]);
  });

  it('covers Permit2 uint160, DAI allowed:true, Seaport hijack, domain omission, and EIP-55 poisoning', async () => {
    const dataset = JSON.parse(
      await readFile(path.join(PROJECT_ROOT, DATASET_FILES.vectorsJson), 'utf8')
    );
    const byId = new Map(dataset.rows.map((r) => [r.vector_id, r]));

    expect(byId.get('eip712-permit2-single-safe').risk_level).toBe('low');
    expect(byId.get('eip712-permit2-single-safe').warning_codes).toEqual([]);
    expect(byId.get('eip712-permit2-single-unlimited-phishing').warning_codes).toEqual(
      expect.arrayContaining(['UNLIMITED_PERMIT_VALUE', 'INFINITE_OR_LONG_DEADLINE'])
    );
    expect(byId.get('eip712-dai-permit-allowed-phishing').warning_codes).toEqual(
      expect.arrayContaining(['UNLIMITED_PERMIT_VALUE', 'INFINITE_OR_LONG_DEADLINE'])
    );
    expect(byId.get('eip712-seaport-attacker-recipient').warning_codes).toContain(
      'ZERO_CONSIDERATION_ORDER'
    );
    expect(byId.get('eip712-domain-omission-replay').warning_codes).toEqual(
      expect.arrayContaining([
        'MISSING_CHAIN_ID',
        'MISSING_VERIFYING_CONTRACT',
        'UNSIGNED_EXTRA_FIELD',
      ])
    );
    expect(byId.get('eip712-address-poisoning-checksum').warning_codes).toContain(
      'EIP55_CHECKSUM_MISMATCH'
    );
    expect(byId.get('calldata-erc20-approve-revoke').warning_codes).toEqual(['APPROVAL_REVOKE']);
    expect(byId.get('calldata-execute-nested-approve').warning_codes).toContain(
      'NESTED_HIGH_RISK_CALL'
    );
  });

  it('escapes HTML/XSS payloads, blocks unsafe href schemes, and preserves external lab URLs in dataset HTML tables', async () => {
    expect(sanitizeHtmlHref('https://github.com/beihaili/web3-lab-deploy-token')).toBe(
      'https://github.com/beihaili/web3-lab-deploy-token'
    );
    expect(sanitizeHtmlHref('/en/labs/wallet')).toBe('/en/labs/wallet');
    expect(sanitizeHtmlHref('//evil.example/phish')).toBeNull();
    expect(sanitizeHtmlHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeHtmlHref('data:text/html,<script>alert(1)</script>')).toBeNull();

    const currHtml = renderCurriculumHtml({
      title: 'Test <script>alert(1)</script>',
      description: 'Desc " onmouseover="alert(1)',
      datasetId: 'web3-curriculum-index',
      rows: [
        {
          module_id: 'mod<1>',
          lesson_id: '1"2',
          title_zh: '<img src=x onerror=alert(1)>',
          title_en: "Tom & Jerry's <Lab>",
          route_zh: '/zh/learn/m/1',
          route_en: '/en/learn/m/1',
          canonical_url_zh: 'javascript:alert(1)',
          canonical_url_en: 'https://bhbtc.xyz/en/learn/m/1',
          lab_path: 'https://github.com/beihaili/web3-lab-deploy-token',
          sha256_zh: 'abcdef1234567890',
          sha256_en: '1234567890abcdef',
        },
      ],
    });

    expect(currHtml).not.toContain('<script>alert(1)</script>');
    expect(currHtml).not.toContain('<img src=x onerror=alert(1)>');
    expect(currHtml).not.toContain('href="javascript:alert(1)"');
    expect(currHtml).not.toContain('/enhttps://github.com/');
    expect(currHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(currHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(currHtml).toContain(
      '<a href="https://github.com/beihaili/web3-lab-deploy-token">https://github.com/beihaili/web3-lab-deploy-token</a>'
    );

    const vecHtml = renderVectorsHtml({
      title: 'Vectors <b>Test</b>',
      description: 'Desc & <tag>',
      datasetId: 'eip712-phishing-vectors',
      rows: [
        {
          vector_id: 'v<1>',
          vector_kind: 'eip712-typed-data',
          standard: 'EIP-712',
          title_en: '<svg onload=alert(1)>',
          title_zh: '钓鱼测试',
          risk_level: 'high',
          is_malicious: true,
          primary_type: 'Permit',
          canonical_signature: 'Permit(address spender)',
          function_selector: '',
          signing_digest: '0x1234',
          warning_en: '<script>evil()</script>',
          warning_zh: '<b>警告</b>',
        },
      ],
    });
    expect(vecHtml).not.toContain('<svg onload=alert(1)>');
    expect(vecHtml).not.toContain('<script>evil()</script>');
    expect(vecHtml).not.toContain('<b>警告</b>');
    expect(vecHtml).toContain('&lt;svg onload=alert(1)&gt;');
    expect(vecHtml).toContain('&lt;script&gt;evil()&lt;/script&gt;');

    const generatedCurrHtml = await readFile(
      path.join(PROJECT_ROOT, DATASET_FILES.curriculumHtml),
      'utf8'
    );
    expect(generatedCurrHtml).not.toContain('/enhttps://');
    expect(generatedCurrHtml).toContain('href="https://github.com/beihaili/web3-lab-deploy-token"');
    expect(generatedCurrHtml).toContain('href="https://github.com/beihaili/web3-lab-first-dapp"');
  });

  it('rejects backslash relative paths, control chars, whitespace smuggling, invalid canonicalUrl, and raw extraLinks HTML (Astra W3-77 Part B)', () => {
    // 1. WHATWG `/\` cross-origin redirect and backslash smuggling
    const unsafeHrefs = [
      '/\\evil.example/',
      '/foo\\bar',
      '\\evil.example',
      'https://good.example/\\evil',
      '///evil.example/phish',
      '//evil.example/phish',
      '\t/en/labs/wallet',
      '/en/labs/wallet\n',
      ' /en/labs/wallet',
      '/en/labs/wallet ',
      '/en/\tlabs',
      '/en/labs wallet',
      'java\tscript:alert(1)',
      'http\ns://evil.example/',
      '\u0000/en',
      '/en\u007f',
      '/en\u0085',
      '/en\u00a0test',
      '\u200b/en',
      '\ufeffhttps://bhbtc.xyz/',
      'https://bhbtc.xyz@evil.example/',
      'https://@evil.example/',
      'https://:@evil.example/',
      'http://user@evil.example/',
      'https:///@evil.example/',
      '',
      null,
      undefined,
    ];
    for (const badHref of unsafeHrefs) {
      expect(sanitizeHtmlHref(badHref), `Expected null for ${JSON.stringify(badHref)}`).toBeNull();
    }

    expect(sanitizeHtmlHref('/data/web3-curriculum-index.html?lang=en#top')).toBe(
      '/data/web3-curriculum-index.html?lang=en#top'
    );
    expect(sanitizeHtmlHref('https://bhbtc.xyz/en/learn/module-1/1-1')).toBe(
      'https://bhbtc.xyz/en/learn/module-1/1-1'
    );
    expect(sanitizeHtmlHref('https://bhbtc.xyz/@handle')).toBe('https://bhbtc.xyz/@handle');

    // 2. Fail closed on invalid canonicalUrl (never silently degrade to `#`)
    const shellBaseArgs = {
      title: 'Dataset Title',
      description: 'Dataset Description',
      canonicalUrl: 'https://bhbtc.xyz/data/test.html',
      heading: 'Dataset Heading',
      lead: 'Dataset Lead',
      datasetId: 'test-dataset',
      siblingHtmlUrl: '/data/web3-curriculum-index.html',
      siblingLabel: 'Sibling',
      rowCount: 1,
      tableHeaders: ['Col'],
      tableRowsHtml: '<tr><td>Val</td></tr>',
    };
    for (const badCanonical of [
      'javascript:alert(1)',
      '//evil.example/phish',
      '/\\evil.example/',
      '',
      ' /data/test.html',
    ]) {
      expect(() =>
        renderDatasetHtmlShell({ ...shellBaseArgs, canonicalUrl: badCanonical })
      ).toThrow(/Invalid canonicalUrl/i);
    }
    expect(() =>
      renderCurriculumHtml(
        {
          title: 'Curr',
          description: 'Desc',
          datasetId: 'web3-curriculum-index',
          rows: [],
        },
        'javascript:alert(1)'
      )
    ).toThrow(/Invalid canonicalUrl/i);
    expect(() =>
      renderVectorsHtml(
        {
          title: 'Vec',
          description: 'Desc',
          datasetId: 'eip712-phishing-vectors',
          rows: [],
        },
        '//evil.example'
      )
    ).toThrow(/Invalid canonicalUrl/i);

    // 3. Structured safe extraLinks (escape label, sanitize href, forbid raw HTML string)
    const safeExtraHtml = buildDatasetExtraLinksHtml([
      {
        label: 'Lab <script>alert(1)</script> & "Docs"',
        href: '/en/labs/eip712-calldata',
      },
    ]);
    expect(safeExtraHtml).toContain(
      '<li><a href="/en/labs/eip712-calldata">Lab &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Docs&quot;</a></li>'
    );
    expect(safeExtraHtml).not.toContain('<script>');

    const shellWithExtra = renderDatasetHtmlShell({
      ...shellBaseArgs,
      extraLinks: [
        {
          label: '<img src=x onerror=alert(1)>',
          href: 'https://bhbtc.xyz/en/labs/eip712-calldata',
        },
      ],
    });
    expect(shellWithExtra).toContain(
      '<li><a href="https://bhbtc.xyz/en/labs/eip712-calldata">&lt;img src=x onerror=alert(1)&gt;</a></li>'
    );
    expect(shellWithExtra).not.toContain('<img src=x');

    expect(() => buildDatasetExtraLinksHtml('<li><script>alert(1)</script></li>')).toThrow(
      /array/i
    );
    expect(() => buildDatasetExtraLinksHtml([{ label: 'Evil', href: '/\\evil.example/' }])).toThrow(
      /Invalid extraLinks/i
    );
    expect(() =>
      buildDatasetExtraLinksHtml([{ label: 'XSS', href: 'javascript:alert(1)' }])
    ).toThrow(/Invalid extraLinks/i);
    expect(() => buildDatasetExtraLinksHtml([{ label: '   ', href: '/en/labs/wallet' }])).toThrow(
      /label/i
    );
  });
});
