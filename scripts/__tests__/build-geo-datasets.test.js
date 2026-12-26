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
  CURRICULUM_CSV_COLUMNS,
  DATASET_FILES,
  LICENSE_SPDX,
  SECURITY_VECTORS_CSV_COLUMNS,
  buildGeoDatasets,
  canonicalJsonStringify,
  checkGeoDatasets,
  sanitizeCsvCell,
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
 */
function parseRfc4180Csv(text) {
  expect(text.endsWith('\r\n')).toBe(true);
  // Ensure there are no bare LF characters outside CRLF line endings or quoted fields
  let inQuotes = false;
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
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      expect(field).toBe('');
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else {
      expect(ch).not.toBe('\n');
      expect(ch).not.toBe('\r');
      field += ch;
    }
  }

  expect(inQuotes).toBe(false);
  expect(row.length).toBe(0);
  expect(field).toBe('');

  const [header, ...body] = rows;
  const objects = body.map((cells) => {
    expect(cells.length).toBe(header.length);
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
        expect(jsonRow.domain_separator).toBe(live.domainSeparator);
        expect(jsonRow.struct_hash).toBe(live.structHash);
        expect(jsonRow.signing_digest).toBe(live.signingDigest);
        expect(jsonRow.risk_level).toBe(live.riskLevel);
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
        expect(decoded.ok).toBe(true);
        expect(jsonRow.calldata).toBe(built.calldata);
        expect(jsonRow.function_selector).toBe(built.selector);
        expect(jsonRow.risk_level).toBe(decoded.riskLevel);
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
        (r) => r.vector_id === 'eip712-permit2-single-unlimited-phishing' && r.risk_level === 'critical'
      )
    ).toBe(true);
    expect(
      dataset.rows.some(
        (r) => r.vector_id === 'eip712-permit2-batch-unlimited-phishing' && r.risk_level === 'critical'
      )
    ).toBe(true);
  });

  it('enforces RFC 4180 quoting and CWE-1236 formula injection protection across helper and generated CSVs', async () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe("'=CMD|\"/C calc\"!A0");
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
          expect(/^(?:[=+\-@\t\r]| +[=+\-@])/.test(val)).toBe(false);
        }
      }
    }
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
      'https://bhbtc.xyz/data/web3-curriculum-index.json',
      'https://bhbtc.xyz/data/web3-curriculum-index.csv',
      'https://bhbtc.xyz/data/eip712-phishing-vectors.json',
      'https://bhbtc.xyz/data/eip712-phishing-vectors.csv',
    ];

    for (const url of expectedUrls) {
      expect(publicLlms).toContain(url);
    }
    expect(publicLlms).toContain('CC BY 4.0');

    expect(publicManifest.datasets.license).toBe('CC BY 4.0');
    expect(publicManifest.datasets.checkedDateUtc).toBe('2026-12-26');
    const manifestUrls = publicManifest.datasets.entries.flatMap((e) => [e.jsonUrl, e.csvUrl]);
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

    // Tamper one CSV file and delete one JSON file
    await writeFile(
      path.join(tempRoot, DATASET_FILES.vectorsCsv),
      'tampered,csv\r\n1,2\r\n',
      'utf8'
    );
    await unlink(path.join(tempRoot, DATASET_FILES.curriculumJson));

    const drifted = await checkGeoDatasets({ projectRoot: tempRoot });
    expect(drifted.ok).toBe(false);
    expect(drifted.mismatches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ file: DATASET_FILES.vectorsCsv, reason: 'content-mismatch' }),
        expect.objectContaining({ file: DATASET_FILES.curriculumJson, reason: 'missing' }),
      ])
    );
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
});
