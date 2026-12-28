#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COURSE_DATA,
  GITHUB_REPO,
  GITHUB_USERNAME,
} from '../src/config/courseData.js';
import {
  buildGithubBlobUrl,
  buildSiteUrl,
  normalizeSiteBaseUrl,
} from '../src/config/siteConfig.js';
import {
  CALLDATA_BUILDER_PRESETS,
  EIP712_PRESETS,
  MAX_UINT256,
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
  evaluateEip712,
} from '../src/utils/evmCalldataEip712.js';

const SCRIPT_DIR = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');

export const CHECKED_DATE_UTC = '2026-12-26';
export const DATAPACKAGE_CREATED_UTC = '2026-12-26T00:00:00Z';
export const LICENSE_SPDX = 'CC BY 4.0';
export const LICENSE_SPDX_ID = 'CC-BY-4.0';
export const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
export const DATAPACKAGE_SCHEMA_URL = 'https://datapackage.org/profiles/2.0/datapackage.json';
export const DEFAULT_REFERENCE_TIMESTAMP = 1766700000; // 2025-12-25T22:00:00Z
export const MAX_UINT160 = (1n << 160n) - 1n;

const CONTENT_FILENAMES = ['README.md', 'README.MD'];
const SITE_BASE_URL = normalizeSiteBaseUrl(
  process.env.SITE_BASE_URL || process.env.VITE_SITE_BASE_URL
);
const REPO_URL = `https://github.com/${GITHUB_USERNAME}/${GITHUB_REPO}`;
const ATTRIBUTION = `${GITHUB_USERNAME} / ${GITHUB_REPO} (${SITE_BASE_URL}/)`;

export const DATASET_FILES = {
  curriculumJson: 'public/data/web3-curriculum-index.json',
  curriculumCsv: 'public/data/web3-curriculum-index.csv',
  curriculumHtml: 'public/data/web3-curriculum-index.html',
  vectorsJson: 'public/data/eip712-phishing-vectors.json',
  vectorsCsv: 'public/data/eip712-phishing-vectors.csv',
  vectorsHtml: 'public/data/eip712-phishing-vectors.html',
  datapackageJson: 'public/data/datapackage.json',
};

export const CURRICULUM_SCHEMA_FIELDS = [
  { name: 'row_id', type: 'string' },
  { name: 'module_id', type: 'string' },
  { name: 'module_title_zh', type: 'string' },
  { name: 'module_title_en', type: 'string' },
  { name: 'lesson_id', type: 'string' },
  { name: 'title_zh', type: 'string' },
  { name: 'title_en', type: 'string' },
  { name: 'lesson_path', type: 'string' },
  { name: 'route_zh', type: 'string' },
  { name: 'route_en', type: 'string' },
  { name: 'canonical_url_zh', type: 'string' },
  { name: 'canonical_url_en', type: 'string' },
  { name: 'source_file_zh', type: 'string' },
  { name: 'source_file_en', type: 'string' },
  { name: 'sha256_zh', type: 'string' },
  { name: 'sha256_en', type: 'string' },
  { name: 'bytes_zh', type: 'integer' },
  { name: 'bytes_en', type: 'integer' },
  { name: 'has_zh', type: 'boolean' },
  { name: 'has_en', type: 'boolean' },
  { name: 'lab_kind', type: 'string' },
  { name: 'lab_path', type: 'string' },
  { name: 'lab_url_zh', type: 'string' },
  { name: 'lab_url_en', type: 'string' },
  { name: 'license', type: 'string' },
  { name: 'checked_date_utc', type: 'date' },
];

export const CURRICULUM_CSV_COLUMNS = CURRICULUM_SCHEMA_FIELDS.map((field) => field.name);

export const SECURITY_VECTORS_SCHEMA_FIELDS = [
  { name: 'vector_id', type: 'string' },
  { name: 'category', type: 'string' },
  { name: 'vector_kind', type: 'string' },
  { name: 'standard', type: 'string' },
  { name: 'title_zh', type: 'string' },
  { name: 'title_en', type: 'string' },
  { name: 'is_malicious', type: 'boolean' },
  { name: 'risk_level', type: 'string' },
  { name: 'expected_chain_id', type: 'string' },
  { name: 'reference_timestamp_utc', type: 'string' },
  { name: 'canonical_signature', type: 'string' },
  { name: 'function_selector', type: 'string' },
  { name: 'primary_type', type: 'string' },
  { name: 'domain_separator', type: 'string' },
  { name: 'struct_hash', type: 'string' },
  { name: 'signing_digest', type: 'string' },
  { name: 'warning_codes', type: 'string' },
  { name: 'warning_zh', type: 'string' },
  { name: 'warning_en', type: 'string' },
  { name: 'payload_sha256', type: 'string' },
  { name: 'interactive_lab_url_zh', type: 'string' },
  { name: 'interactive_lab_url_en', type: 'string' },
  { name: 'license', type: 'string' },
  { name: 'checked_date_utc', type: 'date' },
];

export const SECURITY_VECTORS_CSV_COLUMNS = SECURITY_VECTORS_SCHEMA_FIELDS.map((field) => field.name);

const WARNING_LABELS = {
  UNLIMITED_APPROVAL: {
    zh: '无限代币授权（>= 2^255），恶意或被攻破的 spender 可划走全部余额',
    en: 'Unlimited token allowance (>= 2^255); a malicious or compromised spender can drain the full balance',
  },
  APPROVAL_REVOKE: {
    zh: '授权额度为 0，用于撤销已有 spender 授权',
    en: 'Allowance is 0, revoking an existing spender approval',
  },
  OPERATOR_APPROVAL_ALL: {
    zh: 'setApprovalForAll(operator, true) 将整个 NFT 合集的全部转移权交给授权方',
    en: 'setApprovalForAll(operator, true) grants full transfer permission over the entire NFT collection',
  },
  NESTED_HIGH_RISK_CALL: {
    zh: 'execute() 内部嵌套高风险授权/permit 选择器（如 approve/setApprovalForAll/permit）',
    en: 'execute() embeds a high-risk inner approval or permit selector',
  },
  UNLIMITED_PERMIT_VALUE: {
    zh: '链下签名授予无限代币额度（含 EIP-2612 uint256、Permit2 uint160 或 DAI allowed:true）',
    en: 'Off-chain signature grants unlimited allowance (EIP-2612 uint256, Permit2 uint160, or DAI allowed:true)',
  },
  INFINITE_OR_LONG_DEADLINE: {
    zh: '签名有效期/过期时间过长（>= 2033 年或 MAX_UINT256），授权可能长期有效',
    en: 'Signature deadline or expiration is far in the future (>= year 2033 or MAX_UINT256)',
  },
  EXPIRED_DEADLINE: {
    zh: '签名截止时间早于参考时间戳，已过期',
    en: 'Signature deadline is earlier than the reference timestamp (already expired)',
  },
  CHAIN_ID_MISMATCH: {
    zh: 'Domain chainId 与当前网络不一致，存在跨链钓鱼风险',
    en: 'Domain chainId does not match the expected active chainId',
  },
  MISSING_CHAIN_ID: {
    zh: 'EIP712Domain 未签名 chainId，存在跨链重放风险',
    en: 'EIP712Domain omits chainId from the signed domain separator (cross-chain replay risk)',
  },
  MISSING_VERIFYING_CONTRACT: {
    zh: 'EIP712Domain 未签名 verifyingContract，未绑定目标合约地址',
    en: 'EIP712Domain omits verifyingContract from the signed domain separator',
  },
  ZERO_VERIFYING_CONTRACT: {
    zh: 'verifyingContract 为零地址，属于可疑伪造域',
    en: 'verifyingContract is the zero address (suspicious spoofed domain)',
  },
  UNSIGNED_EXTRA_FIELD: {
    zh: '存在未纳入类型定义/域签名的展示字段，该字段不受签名密码学保护',
    en: 'Extra displayed field is omitted from signed types and is not bound by the signature',
  },
  BURN_OR_ZERO_ADDRESS: {
    zh: '参数指向零地址或黑洞销毁地址（0x000... / 0x...dead）',
    en: 'Field references a zero or burn address (0x000... / 0x...dead)',
  },
  EIP55_CHECKSUM_MISMATCH: {
    zh: '混合大小写地址未通过 EIP-55 校验和，警惕投毒仿冒地址',
    en: 'Mixed-case address fails EIP-55 checksum validation (possible lookalike poisoning)',
  },
  ZERO_CONSIDERATION_ORDER: {
    zh: '零对价订单钓鱼模式：挂出资产但未保证卖方收到正向对价',
    en: 'Zero-consideration order phishing pattern: assets offered without guaranteed positive consideration to offerer',
  },
  UNALIGNED_WORDS: {
    zh: 'calldata 载荷字节未按 32 字节 ABI 字对齐',
    en: 'Calldata payload is not aligned to 32-byte ABI words',
  },
  SELECTOR_MISMATCH: {
    zh: 'calldata 前 4 字节选择器与所声明函数签名不匹配',
    en: '4-byte selector does not match the supplied function signature',
  },
  UNKNOWN_SELECTOR: {
    zh: '未知 4 字节函数选择器，签名前应核对合约 ABI',
    en: 'Unknown 4-byte function selector; verify the contract ABI before signing',
  },
  TRUNCATED_ARGS: {
    zh: 'calldata 参数长度被截断，缺少 ABI 槽位',
    en: 'Calldata arguments are truncated and missing ABI words',
  },
  NON_CANONICAL_ABI_WORD: {
    zh: 'ABI 编码字包含非零脏填充位',
    en: 'ABI word contains non-canonical dirty padding bits',
  },
  INVALID_DYNAMIC_OFFSET: {
    zh: '动态参数偏移量越界或指向 head 区域',
    en: 'Dynamic ABI offset is out of bounds, unaligned, or points into the head region',
  },
  OVERLAPPING_DYNAMIC_OFFSET: {
    zh: '动态参数尾部区域存在重叠（ABI 别名风险）',
    en: 'Dynamic ABI tail regions overlap (aliasing risk)',
  },
  TRUNCATED_DYNAMIC_DATA: {
    zh: '动态参数声明长度超出 calldata 末尾',
    en: 'Declared dynamic parameter length extends beyond calldata end',
  },
  INVALID_DYNAMIC_LENGTH: {
    zh: '动态数组长度异常超出安全解码上限',
    en: 'Dynamic array length exceeds safe decoder cap',
  },
};

const PERMIT2_CONTRACT_MAINNET = '0x000000000022D473030F116dDEE9F6B43aC78BA3';
const USDC_MAINNET = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const WETH_MAINNET = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
const DAI_MAINNET = '0x6B175474E89094C44Da98b954EedeAC495271d0F';
const DEMO_USER_ADDR = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const DEMO_SPENDER_ADDR = '0x1111111254fb6c44bac0bed2854e76f90643097d';
const DEMO_ATTACKER_ADDR = '0x2222222222222222222222222222222222222222';
const DUMMY_SIG_R = `0x${'11'.repeat(32)}`;
const DUMMY_SIG_S = `0x${'22'.repeat(32)}`;

const PERMIT2_DOMAIN_TYPES = [
  { name: 'name', type: 'string' },
  { name: 'chainId', type: 'uint256' },
  { name: 'verifyingContract', type: 'address' },
];

const PERMIT2_DETAILS_TYPES = [
  { name: 'token', type: 'address' },
  { name: 'amount', type: 'uint160' },
  { name: 'expiration', type: 'uint48' },
  { name: 'nonce', type: 'uint48' },
];

function sha256Hex(input) {
  return createHash('sha256').update(input).digest('hex');
}

function normalizePath(value) {
  return value.split(path.sep).join('/');
}

function findLessonReadme(projectRoot, lang, lessonPath) {
  const lessonDir = path.join(projectRoot, lang, lessonPath);
  let entries;
  try {
    entries = readdirSync(lessonDir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const fileName of CONTENT_FILENAMES) {
    const match = entries.find((entry) => entry.isFile() && entry.name === fileName);
    if (match) {
      const relativePath = normalizePath(path.join(lang, lessonPath, match.name));
      return {
        absolutePath: path.join(projectRoot, relativePath),
        relativePath,
      };
    }
  }
  return null;
}

/**
 * CWE-1236 spreadsheet formula triggers (=, +, -, @, |, TAB, CR, Unicode minus −,
 * fullwidth ＝＋－＠｜, and small-form ﹦﹢﹣﹫), including after any leading
 * Unicode Cf/Zs/Zl/Zp/Cc characters, BOM (U+FEFF), or U+180E.
 */
export const CSV_FORMULA_TRIGGER_RE =
  /^(?:[\t\r|]|[\p{Cf}\p{Zs}\p{Zl}\p{Zp}\p{Cc}\u180e\ufeff]*[=+\-@\t\r|\u2212\uff1d\uff0b\uff0d\uff20\uff5c\ufe66\ufe62\ufe63\ufe6b])/u;

/**
 * Neutralize CSV spreadsheet formula injection (CWE-1236).
 * Prefixes leading formula triggers (ASCII or fullwidth, directly or preceded by
 * Unicode Cf/Zs/Zl/Zp/Cc/BOM) with a single quote.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`Cannot export non-finite number to CSV: ${String(value)}`);
  }
  let text;
  if (Array.isArray(value)) {
    text = value.join('|');
  } else {
    text = String(value);
  }
  if (text.length > 0 && CSV_FORMULA_TRIGGER_RE.test(text)) {
    return `'${text}`;
  }
  return text;
}

function encodeRfc4180Field(rawValue) {
  const safe = sanitizeCsvCell(rawValue);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Serialize rows to strict RFC 4180 CSV (CRLF line endings, formula-safe cells).
 */
export function toRfc4180Csv(columns, rows) {
  const headerLine = columns.map(encodeRfc4180Field).join(',');
  const dataLines = rows.map((row) => columns.map((col) => encodeRfc4180Field(row[col])).join(','));
  return `${[headerLine, ...dataLines].join('\r\n')}\r\n`;
}

/**
 * Canonical JSON stringification with recursively sorted object keys for stable hashing.
 */
export function canonicalJsonStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJsonStringify(value[key])}`).join(',')}}`;
}

/**
 * Authoritative security vector definitions computed live through evmCalldataEip712.js.
 */
export function getSecurityVectorDefinitions() {
  const nestedApproveCalldata = buildEvmCalldata({
    signature: 'approve(address spender, uint256 amount)',
    args: [DEMO_SPENDER_ADDR, MAX_UINT256.toString(10)],
  }).calldata;

  return [
    // EIP-712 official & permit baselines / phishing vectors
    {
      vector_id: 'eip712-canonical-mail',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'EIP-712',
      title_zh: 'EIP-712 官方规范示例（Mail 嵌套结构）',
      title_en: 'Official EIP-712 Specification Vector (Nested Mail)',
      is_malicious: false,
      expected_chain_id: EIP712_PRESETS.canonicalMail.expectedChainId,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: 'canonicalMail',
      typed_data: EIP712_PRESETS.canonicalMail.typedData,
      safe_summary_zh: '官方规范测试向量，无高危权限或域缺失告警。',
      safe_summary_en: 'Canonical EIP-712 Mail specification vector with no security warnings.',
    },
    {
      vector_id: 'eip712-permit-safe',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'EIP-2612',
      title_zh: '有上限的 USDC EIP-2612 Permit 签名',
      title_en: 'Bounded USDC EIP-2612 Permit Signature',
      is_malicious: false,
      expected_chain_id: EIP712_PRESETS.permitSafe.expectedChainId,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: 'permitSafe',
      typed_data: EIP712_PRESETS.permitSafe.typedData,
      safe_summary_zh: '链 ID 匹配、授权额度有限且截止时间合理，属于安全基线。',
      safe_summary_en: 'Chain ID matches, allowance is bounded, and deadline is reasonable.',
    },
    {
      vector_id: 'eip712-permit-unlimited-phishing',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'EIP-2612',
      title_zh: '跨链无限额度 EIP-2612 Permit 钓鱼签名',
      title_en: 'Cross-Chain Unlimited EIP-2612 Permit Phishing',
      is_malicious: true,
      expected_chain_id: EIP712_PRESETS.permitPhishing.expectedChainId,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: 'permitPhishing',
      typed_data: EIP712_PRESETS.permitPhishing.typedData,
    },
    {
      vector_id: 'eip712-permit2-single-safe',
      category: 'permit2',
      vector_kind: 'eip712-typed-data',
      standard: 'Permit2',
      title_zh: 'Permit2 PermitSingle 有上限授权基线（uint160）',
      title_en: 'Permit2 PermitSingle Bounded Allowance Baseline (uint160)',
      is_malicious: false,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        types: {
          EIP712Domain: PERMIT2_DOMAIN_TYPES,
          PermitDetails: PERMIT2_DETAILS_TYPES,
          PermitSingle: [
            { name: 'details', type: 'PermitDetails' },
            { name: 'spender', type: 'address' },
            { name: 'sigDeadline', type: 'uint256' },
          ],
        },
        primaryType: 'PermitSingle',
        domain: {
          name: 'Permit2',
          chainId: 1,
          verifyingContract: PERMIT2_CONTRACT_MAINNET,
        },
        message: {
          details: {
            token: USDC_MAINNET,
            amount: '250000000',
            expiration: '1893456000',
            nonce: '0',
          },
          spender: DEMO_SPENDER_ADDR,
          sigDeadline: '1893456000',
        },
      },
      safe_summary_zh: '绑定主网 Permit2 合约、uint160 额度有限且过期时间合理，属于安全基线。',
      safe_summary_en: 'Bound to mainnet Permit2 with finite uint160 amount and bounded expirations.',
    },
    {
      vector_id: 'eip712-permit2-single-unlimited-phishing',
      category: 'permit2',
      vector_kind: 'eip712-typed-data',
      standard: 'Permit2',
      title_zh: 'Permit2 PermitSingle 无限授权钓鱼（uint160 最大值）',
      title_en: 'Permit2 PermitSingle Unlimited Phishing (MAX_UINT160)',
      is_malicious: true,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        types: {
          EIP712Domain: PERMIT2_DOMAIN_TYPES,
          PermitDetails: PERMIT2_DETAILS_TYPES,
          PermitSingle: [
            { name: 'details', type: 'PermitDetails' },
            { name: 'spender', type: 'address' },
            { name: 'sigDeadline', type: 'uint256' },
          ],
        },
        primaryType: 'PermitSingle',
        domain: {
          name: 'Permit2',
          chainId: 1,
          verifyingContract: PERMIT2_CONTRACT_MAINNET,
        },
        message: {
          details: {
            token: USDC_MAINNET,
            amount: MAX_UINT160.toString(10),
            expiration: '2500000000',
            nonce: '7',
          },
          spender: DEMO_ATTACKER_ADDR,
          sigDeadline: '2500000000',
        },
      },
    },
    {
      vector_id: 'eip712-permit2-batch-unlimited-phishing',
      category: 'permit2',
      vector_kind: 'eip712-typed-data',
      standard: 'Permit2',
      title_zh: 'Permit2 PermitBatch 批量无限授权钓鱼（多代币）',
      title_en: 'Permit2 PermitBatch Multi-Token Unlimited Phishing',
      is_malicious: true,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        types: {
          EIP712Domain: PERMIT2_DOMAIN_TYPES,
          PermitDetails: PERMIT2_DETAILS_TYPES,
          PermitBatch: [
            { name: 'details', type: 'PermitDetails[]' },
            { name: 'spender', type: 'address' },
            { name: 'sigDeadline', type: 'uint256' },
          ],
        },
        primaryType: 'PermitBatch',
        domain: {
          name: 'Permit2',
          chainId: 1,
          verifyingContract: PERMIT2_CONTRACT_MAINNET,
        },
        message: {
          details: [
            {
              token: USDC_MAINNET,
              amount: MAX_UINT160.toString(10),
              expiration: '2500000000',
              nonce: '0',
            },
            {
              token: WETH_MAINNET,
              amount: MAX_UINT160.toString(10),
              expiration: '2500000000',
              nonce: '0',
            },
          ],
          spender: DEMO_ATTACKER_ADDR,
          sigDeadline: '2500000000',
        },
      },
    },
    {
      vector_id: 'eip712-dai-permit-allowed-phishing',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'DAI Permit',
      title_zh: 'DAI Permit 布尔无限授权钓鱼（allowed: true）',
      title_en: 'DAI-Style Permit Boolean Unlimited Phishing (allowed: true)',
      is_malicious: true,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        types: {
          EIP712Domain: [
            { name: 'name', type: 'string' },
            { name: 'chainId', type: 'uint256' },
            { name: 'verifyingContract', type: 'address' },
          ],
          Permit: [
            { name: 'holder', type: 'address' },
            { name: 'spender', type: 'address' },
            { name: 'nonce', type: 'uint256' },
            { name: 'expiry', type: 'uint256' },
            { name: 'allowed', type: 'bool' },
          ],
        },
        primaryType: 'Permit',
        domain: {
          name: 'Dai Stablecoin',
          chainId: 1,
          verifyingContract: DAI_MAINNET,
        },
        message: {
          holder: DEMO_USER_ADDR,
          spender: DEMO_ATTACKER_ADDR,
          nonce: '0',
          expiry: MAX_UINT256.toString(10),
          allowed: true,
        },
      },
    },
    {
      vector_id: 'eip712-seaport-zero-consideration',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'Seaport 1.5',
      title_zh: 'Seaport 零对价 NFT 挂单钓鱼',
      title_en: 'Seaport Zero-Consideration NFT Order Phishing',
      is_malicious: true,
      expected_chain_id: EIP712_PRESETS.zeroPriceOrderPhishing.expectedChainId,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: 'zeroPriceOrderPhishing',
      typed_data: EIP712_PRESETS.zeroPriceOrderPhishing.typedData,
    },
    {
      vector_id: 'eip712-seaport-attacker-recipient',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'Seaport 1.5',
      title_zh: 'Seaport 对价收款人劫持钓鱼（转给攻击者）',
      title_en: 'Seaport Consideration Recipient Hijack Phishing',
      is_malicious: true,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        ...EIP712_PRESETS.zeroPriceOrderPhishing.typedData,
        message: {
          ...EIP712_PRESETS.zeroPriceOrderPhishing.typedData.message,
          consideration: [
            {
              itemType: 0,
              token: '0x0000000000000000000000000000000000000000',
              identifierOrCriteria: '0',
              startAmount: '1000000000000000000',
              endAmount: '1000000000000000000',
              recipient: DEMO_ATTACKER_ADDR,
            },
          ],
        },
      },
    },
    {
      vector_id: 'eip712-domain-omission-replay',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'EIP-712',
      title_zh: 'EIP712Domain 隐藏剔除 chainId 与 verifyingContract（重放风险）',
      title_en: 'EIP712Domain Omission Replay Bypass (Unsigned Domain Fields)',
      is_malicious: true,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        types: {
          EIP712Domain: [{ name: 'name', type: 'string' }],
          ApprovalIntent: [{ name: 'spender', type: 'address' }],
        },
        primaryType: 'ApprovalIntent',
        domain: {
          name: 'SpoofedProtocol',
          chainId: 1,
          verifyingContract: DEMO_SPENDER_ADDR,
        },
        message: {
          spender: DEMO_ATTACKER_ADDR,
        },
      },
    },
    {
      vector_id: 'eip712-address-poisoning-checksum',
      category: 'eip712',
      vector_kind: 'eip712-typed-data',
      standard: 'EIP-2612',
      title_zh: 'EIP-55 校验和异常地址投毒签名',
      title_en: 'EIP-55 Checksum Mismatch Address Poisoning Permit',
      is_malicious: true,
      expected_chain_id: 1,
      reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
      source_preset_id: null,
      typed_data: {
        ...EIP712_PRESETS.permitSafe.typedData,
        message: {
          ...EIP712_PRESETS.permitSafe.typedData.message,
          spender: '0xd8da6bf26964aF9D7eEd9e03E53415D37aA96045',
        },
      },
    },

    // ERC-20 / ERC-721 / EIP-2612 / Smart Account calldata vectors
    {
      vector_id: 'calldata-erc20-transfer-safe',
      category: 'erc20-calldata',
      vector_kind: 'evm-calldata',
      standard: 'ERC-20',
      title_zh: 'ERC-20 transfer 普通转账 calldata',
      title_en: 'ERC-20 transfer Standard Calldata',
      is_malicious: false,
      source_preset_id: 'erc20Transfer',
      signature: CALLDATA_BUILDER_PRESETS.erc20Transfer.signature,
      args: CALLDATA_BUILDER_PRESETS.erc20Transfer.args,
      safe_summary_zh: '标准 ERC-20 转账调用，目标地址校验通过且无高危授权风险。',
      safe_summary_en: 'Standard ERC-20 transfer with valid recipient checksum and no approval risk.',
    },
    {
      vector_id: 'calldata-erc20-approve-safe',
      category: 'erc20-calldata',
      vector_kind: 'evm-calldata',
      standard: 'ERC-20',
      title_zh: 'ERC-20 approve 有上限授权 calldata',
      title_en: 'ERC-20 approve Bounded Allowance Calldata',
      is_malicious: false,
      source_preset_id: 'erc20ApproveSafe',
      signature: CALLDATA_BUILDER_PRESETS.erc20ApproveSafe.signature,
      args: CALLDATA_BUILDER_PRESETS.erc20ApproveSafe.args,
      safe_summary_zh: '限定授权额度为 2,500,000,000 最小单位，未触发无限授权告警。',
      safe_summary_en: 'Bounded ERC-20 allowance without unlimited-approval risk.',
    },
    {
      vector_id: 'calldata-erc20-approve-unlimited',
      category: 'erc20-calldata',
      vector_kind: 'evm-calldata',
      standard: 'ERC-20',
      title_zh: 'ERC-20 approve 无限额度授权风险（MAX_UINT256）',
      title_en: 'ERC-20 approve Unlimited Allowance Risk (MAX_UINT256)',
      is_malicious: true,
      source_preset_id: 'erc20ApproveUnlimited',
      signature: CALLDATA_BUILDER_PRESETS.erc20ApproveUnlimited.signature,
      args: CALLDATA_BUILDER_PRESETS.erc20ApproveUnlimited.args,
    },
    {
      vector_id: 'calldata-erc20-approve-revoke',
      category: 'erc20-calldata',
      vector_kind: 'evm-calldata',
      standard: 'ERC-20',
      title_zh: 'ERC-20 approve 清零撤销授权（amount = 0）',
      title_en: 'ERC-20 approve Revoke Allowance (amount = 0)',
      is_malicious: false,
      source_preset_id: null,
      signature: 'approve(address spender, uint256 amount)',
      args: [DEMO_SPENDER_ADDR, '0'],
      safe_summary_zh: '将授权额度清零，用于安全撤销历史授权。',
      safe_summary_en: 'Resets allowance to 0 to revoke prior spender approval.',
    },
    {
      vector_id: 'calldata-erc20-permit-unlimited',
      category: 'erc20-calldata',
      vector_kind: 'evm-calldata',
      standard: 'EIP-2612',
      title_zh: 'EIP-2612 permit 链上调用无限额度与无限期',
      title_en: 'EIP-2612 permit Calldata Unlimited Value & Deadline',
      is_malicious: true,
      source_preset_id: null,
      signature: CALLDATA_BUILDER_PRESETS.erc20Permit.signature,
      args: [
        DEMO_USER_ADDR,
        DEMO_ATTACKER_ADDR,
        MAX_UINT256.toString(10),
        MAX_UINT256.toString(10),
        '27',
        DUMMY_SIG_R,
        DUMMY_SIG_S,
      ],
    },
    {
      vector_id: 'calldata-nft-set-approval-for-all',
      category: 'erc721-calldata',
      vector_kind: 'evm-calldata',
      standard: 'ERC-721 / ERC-1155',
      title_zh: 'NFT setApprovalForAll(operator, true) 全合集授权风险',
      title_en: 'NFT setApprovalForAll(operator, true) Collection-Wide Risk',
      is_malicious: true,
      source_preset_id: 'nftSetApprovalForAll',
      signature: CALLDATA_BUILDER_PRESETS.nftSetApprovalForAll.signature,
      args: CALLDATA_BUILDER_PRESETS.nftSetApprovalForAll.args,
    },
    {
      vector_id: 'calldata-execute-nested-approve',
      category: 'smart-account-calldata',
      vector_kind: 'evm-calldata',
      standard: 'Smart Account',
      title_zh: 'Smart Account execute() 嵌套高危 approve 调用',
      title_en: 'Smart Account execute() Nested High-Risk approve Call',
      is_malicious: true,
      source_preset_id: null,
      signature: 'execute(address dest, uint256 value, bytes func)',
      args: [USDC_MAINNET, '0', nestedApproveCalldata],
    },
  ];
}

function formatBilingualWarnings(warnings, safeSummaryZh, safeSummaryEn) {
  if (!warnings || warnings.length === 0) {
    return {
      warning_zh: safeSummaryZh || '未检测到安全风险告警。',
      warning_en: safeSummaryEn || 'No security warnings detected.',
      warnings_detail: [],
    };
  }
  const uniqueCodes = [];
  const seen = new Set();
  const detail = warnings.map((w) => {
    const label = WARNING_LABELS[w.code];
    if (!label) {
      throw new Error(`Unmapped warning code from evmCalldataEip712.js: "${w.code}"`);
    }
    if (!seen.has(w.code)) {
      seen.add(w.code);
      uniqueCodes.push(w.code);
    }
    return {
      code: w.code,
      severity: w.severity,
      message: w.message,
      message_zh: label.zh,
      message_en: label.en,
    };
  });
  return {
    warning_zh: uniqueCodes.map((code) => WARNING_LABELS[code].zh).join('；'),
    warning_en: uniqueCodes.map((code) => WARNING_LABELS[code].en).join('; '),
    warnings_detail: detail,
  };
}

export async function buildCurriculumDataset(projectRoot = DEFAULT_PROJECT_ROOT) {
  const labUrlZh = (labUrl) => {
    if (!labUrl) return '';
    return labUrl.startsWith('http') ? labUrl : buildSiteUrl(`/zh${labUrl}`, SITE_BASE_URL);
  };
  const labUrlEn = (labUrl) => {
    if (!labUrl) return '';
    return labUrl.startsWith('http') ? labUrl : buildSiteUrl(`/en${labUrl}`, SITE_BASE_URL);
  };

  const rows = [];
  let localizedEntries = 0;
  let interactiveLabs = 0;
  let externalLabRepos = 0;

  for (const mod of COURSE_DATA) {
    for (const lesson of mod.lessons || []) {
      const zhFile = findLessonReadme(projectRoot, 'zh', lesson.path);
      const enFile = findLessonReadme(projectRoot, 'en', lesson.path);

      const zhBuf = zhFile ? await readFile(zhFile.absolutePath) : null;
      const enBuf = enFile ? await readFile(enFile.absolutePath) : null;

      if (zhBuf) localizedEntries += 1;
      if (enBuf) localizedEntries += 1;

      let labKind = 'none';
      if (lesson.labUrl) {
        if (lesson.labUrl.startsWith('http')) {
          labKind = 'external-repo';
          externalLabRepos += 1;
        } else {
          labKind = 'internal-interactive';
          interactiveLabs += 1;
        }
      }

      const routeZh = `/zh/learn/${mod.id}/${lesson.id}`;
      const routeEn = `/en/learn/${mod.id}/${lesson.id}`;

      rows.push({
        row_id: `${mod.id}:${lesson.id}`,
        module_id: mod.id,
        module_title_zh: mod.title,
        module_title_en: mod.titleEn || '',
        lesson_id: lesson.id,
        title_zh: lesson.title,
        title_en: lesson.titleEn || '',
        lesson_path: lesson.path,
        route_zh: routeZh,
        route_en: routeEn,
        canonical_url_zh: buildSiteUrl(routeZh, SITE_BASE_URL),
        canonical_url_en: buildSiteUrl(routeEn, SITE_BASE_URL),
        source_file_zh: zhFile ? zhFile.relativePath : '',
        source_file_en: enFile ? enFile.relativePath : '',
        sha256_zh: zhBuf ? sha256Hex(zhBuf) : '',
        sha256_en: enBuf ? sha256Hex(enBuf) : '',
        bytes_zh: zhBuf ? zhBuf.byteLength : 0,
        bytes_en: enBuf ? enBuf.byteLength : 0,
        has_zh: Boolean(zhBuf),
        has_en: Boolean(enBuf),
        lab_kind: labKind,
        lab_path: lesson.labUrl || '',
        lab_url_zh: labUrlZh(lesson.labUrl),
        lab_url_en: labUrlEn(lesson.labUrl),
        license: LICENSE_SPDX,
        checked_date_utc: CHECKED_DATE_UTC,
      });
    }
  }

  return {
    schemaVersion: '1.0.0',
    datasetId: 'web3-curriculum-index',
    title: 'Get Started with Web3 — Bilingual Curriculum Index (ZH/EN)',
    description:
      'Machine-readable index of all modules, bilingual lesson titles, canonical routes, interactive lab URLs, and raw-file SHA-256 content fingerprints.',
    license: LICENSE_SPDX,
    licenseUrl: LICENSE_URL,
    attribution: ATTRIBUTION,
    homepage: `${SITE_BASE_URL}/`,
    sourceUrl: REPO_URL,
    checked_date_utc: CHECKED_DATE_UTC,
    counts: {
      modules: COURSE_DATA.length,
      lessons: rows.length,
      localizedEntries,
      interactiveLabs,
      externalLabRepos,
      totalRows: rows.length,
    },
    files: {
      json: '/data/web3-curriculum-index.json',
      csv: '/data/web3-curriculum-index.csv',
    },
    fields: CURRICULUM_CSV_COLUMNS,
    rows,
  };
}

export function buildEip712PhishingVectorsDataset() {
  const definitions = getSecurityVectorDefinitions();
  const labUrlZh = buildSiteUrl('/zh/labs/eip712-calldata', SITE_BASE_URL);
  const labUrlEn = buildSiteUrl('/en/labs/eip712-calldata', SITE_BASE_URL);

  const rows = definitions.map((def) => {
    if (def.vector_kind === 'eip712-typed-data') {
      const evalRes = evaluateEip712(def.typed_data, {
        expectedChainId: def.expected_chain_id,
        currentTimestamp: def.reference_timestamp_utc,
      });
      if (!evalRes.ok) {
        throw new Error(`Failed evaluating EIP-712 vector "${def.vector_id}": ${evalRes.error}`);
      }
      const { warning_zh, warning_en, warnings_detail } = formatBilingualWarnings(
        evalRes.warnings,
        def.safe_summary_zh,
        def.safe_summary_en
      );
      const warningCodes = [...new Set(evalRes.warnings.map((w) => w.code))];
      const payloadSha = sha256Hex(canonicalJsonStringify(def.typed_data));

      return {
        vector_id: def.vector_id,
        category: def.category,
        vector_kind: def.vector_kind,
        standard: def.standard,
        title_zh: def.title_zh,
        title_en: def.title_en,
        is_malicious: def.is_malicious,
        risk_level: evalRes.riskLevel,
        expected_chain_id: def.expected_chain_id,
        reference_timestamp_utc: def.reference_timestamp_utc,
        canonical_signature: evalRes.encodedMessageType,
        function_selector: '',
        primary_type: evalRes.primaryType,
        domain_separator: evalRes.domainSeparator,
        struct_hash: evalRes.structHash,
        signing_digest: evalRes.signingDigest,
        warning_codes: warningCodes,
        warning_zh,
        warning_en,
        payload_sha256: payloadSha,
        interactive_lab_url_zh: labUrlZh,
        interactive_lab_url_en: labUrlEn,
        license: LICENSE_SPDX,
        checked_date_utc: CHECKED_DATE_UTC,
        source_preset_id: def.source_preset_id,
        encoded_domain_type: evalRes.encodedDomainType,
        domain_type_hash: evalRes.domainTypeHash,
        message_type_hash: evalRes.messageTypeHash,
        typed_data: def.typed_data,
        warnings_detail,
      };
    }

    const built = buildEvmCalldata({ signature: def.signature, args: def.args });
    if (!built.ok) {
      throw new Error(`Failed building calldata vector "${def.vector_id}": ${built.error}`);
    }
    const decoded = decodeEvmCalldataAdvanced(built.calldata, def.signature);
    if (!decoded.ok) {
      throw new Error(`Failed decoding calldata vector "${def.vector_id}": ${decoded.error}`);
    }
    if (decoded.selector !== built.selector) {
      throw new Error(`Selector mismatch on vector "${def.vector_id}"`);
    }
    const { warning_zh, warning_en, warnings_detail } = formatBilingualWarnings(
      decoded.warnings,
      def.safe_summary_zh,
      def.safe_summary_en
    );
    const warningCodes = [...new Set(decoded.warnings.map((w) => w.code))];
    const payloadSha = sha256Hex(built.calldata.toLowerCase());

    return {
      vector_id: def.vector_id,
      category: def.category,
      vector_kind: def.vector_kind,
      standard: def.standard,
      title_zh: def.title_zh,
      title_en: def.title_en,
      is_malicious: def.is_malicious,
      risk_level: decoded.riskLevel,
      expected_chain_id: '',
      reference_timestamp_utc: '',
      canonical_signature: built.canonicalSignature,
      function_selector: built.selector,
      primary_type: '',
      domain_separator: '',
      struct_hash: '',
      signing_digest: '',
      warning_codes: warningCodes,
      warning_zh,
      warning_en,
      payload_sha256: payloadSha,
      interactive_lab_url_zh: labUrlZh,
      interactive_lab_url_en: labUrlEn,
      license: LICENSE_SPDX,
      checked_date_utc: CHECKED_DATE_UTC,
      source_preset_id: def.source_preset_id,
      calldata: built.calldata,
      calldata_args: def.args,
      decoded_params: decoded.params,
      warnings_detail,
    };
  });

  const byRisk = { low: 0, medium: 0, high: 0, critical: 0 };
  const byKind = { 'eip712-typed-data': 0, 'evm-calldata': 0 };
  for (const row of rows) {
    byRisk[row.risk_level] = (byRisk[row.risk_level] || 0) + 1;
    byKind[row.vector_kind] = (byKind[row.vector_kind] || 0) + 1;
  }

  return {
    schemaVersion: '1.0.0',
    datasetId: 'eip712-phishing-vectors',
    title: 'Bilingual EIP-712, Permit2 & ERC-20 Calldata Security Vectors (ZH/EN)',
    description:
      'Deterministic, zero-private-key security test vectors computed live via src/utils/evmCalldataEip712.js (pure-JS Keccak-256). Covers EIP-712 Mail baseline, EIP-2612 Permit, Uniswap Permit2 (uint160), DAI Permit, Seaport 1.5, domain omission replay, EIP-55 poisoning, ERC-20/ERC-721 approvals, and nested Smart Account execute().',
    license: LICENSE_SPDX,
    licenseUrl: LICENSE_URL,
    attribution: ATTRIBUTION,
    homepage: `${SITE_BASE_URL}/`,
    sourceUrl: REPO_URL,
    engineModule: 'src/utils/evmCalldataEip712.js',
    checked_date_utc: CHECKED_DATE_UTC,
    reference_timestamp_utc: DEFAULT_REFERENCE_TIMESTAMP,
    securityNotes: {
      containsPrivateKeys: false,
      containsMnemonics: false,
      syntheticDummySignatureNote:
        'Any r/s bytes32 arguments in calldata permit vectors use synthetic placeholder bytes (0x11...11 / 0x22...22), never real signatures or private keys.',
    },
    counts: {
      totalRows: rows.length,
      eip712Vectors: byKind['eip712-typed-data'],
      calldataVectors: byKind['evm-calldata'],
      maliciousVectors: rows.filter((r) => r.is_malicious).length,
      baselineVectors: rows.filter((r) => !r.is_malicious).length,
      byRiskLevel: byRisk,
    },
    files: {
      json: '/data/eip712-phishing-vectors.json',
      csv: '/data/eip712-phishing-vectors.csv',
    },
    fields: SECURITY_VECTORS_CSV_COLUMNS,
    jsonOnlyFields: [
      'source_preset_id',
      'encoded_domain_type',
      'domain_type_hash',
      'message_type_hash',
      'typed_data',
      'calldata',
      'calldata_args',
      'decoded_params',
      'warnings_detail',
    ],
    rows,
  };
}

export function buildDataPackage({
  curriculum,
  curriculumJson,
  curriculumCsv,
  vectors,
  vectorsJson,
  vectorsCsv,
}) {
  const ccBy40License = {
    name: LICENSE_SPDX_ID,
    title: 'Creative Commons Attribution 4.0 International',
    path: LICENSE_URL,
  };
  const curriculumSource = {
    title: 'Get Started with Web3 — Course Curriculum Config (src/config/courseData.js)',
    path: buildGithubBlobUrl('src/config/courseData.js'),
  };
  const eip712Source = {
    title: 'EVM Calldata & EIP-712 Pure-JS Engine (src/utils/evmCalldataEip712.js)',
    path: buildGithubBlobUrl('src/utils/evmCalldataEip712.js'),
  };
  const allSources = [curriculumSource, eip712Source];

  const makeResource = ({
    name,
    fileName,
    title,
    description,
    format,
    mediatype,
    content,
    rowCount,
    sources,
    schemaFields,
  }) => {
    const buf = Buffer.from(content, 'utf8');
    const resource = {
      profile: format === 'csv' ? 'tabular-data-resource' : 'data-resource',
      name,
      path: fileName,
      url: buildSiteUrl(`/data/${fileName}`, SITE_BASE_URL),
      title,
      description,
      format,
      mediatype,
      encoding: 'utf-8',
      bytes: buf.byteLength,
      hash: `sha256:${sha256Hex(buf)}`,
      row_count: rowCount,
      license: LICENSE_SPDX_ID,
      licenses: [ccBy40License],
      checked_date_utc: CHECKED_DATE_UTC,
      sources,
    };
    if (format === 'csv' && schemaFields) {
      resource.dialect = {
        delimiter: ',',
        lineTerminator: '\r\n',
        quoteChar: '"',
        doubleQuote: true,
        header: true,
      };
      resource.schema = {
        fields: schemaFields.map((field) => ({ name: field.name, type: field.type })),
      };
    }
    return resource;
  };

  const resources = [
    makeResource({
      name: 'web3-curriculum-index-json',
      fileName: 'web3-curriculum-index.json',
      title: 'Bilingual Web3 Curriculum Index (ZH/EN, JSON)',
      description:
        'Machine-readable index of all 11 modules and 62 bilingual lessons with canonical routes, interactive lab URLs, and raw-file SHA-256 fingerprints.',
      format: 'json',
      mediatype: 'application/json',
      content: curriculumJson,
      rowCount: curriculum.rows.length,
      sources: [curriculumSource],
    }),
    makeResource({
      name: 'web3-curriculum-index-csv',
      fileName: 'web3-curriculum-index.csv',
      title: 'Bilingual Web3 Curriculum Index (ZH/EN, CSV)',
      description:
        'Strict RFC 4180 CRLF, CWE-1236 formula-safe CSV export maintaining 1:1 row and column parity with web3-curriculum-index.json.',
      format: 'csv',
      mediatype: 'text/csv',
      content: curriculumCsv,
      rowCount: curriculum.rows.length,
      sources: [curriculumSource],
      schemaFields: CURRICULUM_SCHEMA_FIELDS,
    }),
    makeResource({
      name: 'eip712-phishing-vectors-json',
      fileName: 'eip712-phishing-vectors.json',
      title: 'Bilingual EIP-712, Permit2 & ERC-20 Calldata Security Vectors (ZH/EN, JSON)',
      description:
        'Deterministic, zero-private-key EIP-712, Permit2 (uint160), DAI Permit, Seaport 1.5, and ERC-20/ERC-721 calldata vectors computed live via src/utils/evmCalldataEip712.js.',
      format: 'json',
      mediatype: 'application/json',
      content: vectorsJson,
      rowCount: vectors.rows.length,
      sources: [eip712Source],
    }),
    makeResource({
      name: 'eip712-phishing-vectors-csv',
      fileName: 'eip712-phishing-vectors.csv',
      title: 'Bilingual EIP-712, Permit2 & ERC-20 Calldata Security Vectors (ZH/EN, CSV)',
      description:
        'Strict RFC 4180 CRLF, CWE-1236 formula-safe CSV export maintaining 1:1 row parity with eip712-phishing-vectors.json.',
      format: 'csv',
      mediatype: 'text/csv',
      content: vectorsCsv,
      rowCount: vectors.rows.length,
      sources: [eip712Source],
      schemaFields: SECURITY_VECTORS_SCHEMA_FIELDS,
    }),
  ];

  return {
    $schema: DATAPACKAGE_SCHEMA_URL,
    profile: 'data-package',
    name: 'get-started-with-web3-geo-datasets',
    id: buildSiteUrl('/data/datapackage.json', SITE_BASE_URL),
    title: 'Get Started with Web3 — Bilingual Curriculum & EIP-712 Security Datasets',
    description:
      'Deterministic Frictionless Data Package indexing the Get Started with Web3 bilingual curriculum (11 modules, 62 lessons) and zero-private-key EIP-712 / Permit2 / ERC-20 calldata security vectors with exact SHA-256 checksums, byte lengths, and row counts. Licensed CC-BY-4.0.',
    version: '1.0.0',
    created: DATAPACKAGE_CREATED_UTC,
    checked_date_utc: CHECKED_DATE_UTC,
    homepage: `${SITE_BASE_URL}/`,
    sourceUrl: REPO_URL,
    generated_by: 'scripts/build-geo-datasets.mjs',
    license: LICENSE_SPDX_ID,
    licenses: [ccBy40License],
    keywords: [
      'web3',
      'bitcoin',
      'ethereum',
      'eip-712',
      'permit2',
      'calldata',
      'smart-contract-security',
      'curriculum',
      'bilingual',
      'open-data',
      'frictionless',
    ],
    contributors: [
      {
        title: `${GITHUB_USERNAME} (@bhbtc1337)`,
        path: `${SITE_BASE_URL}/`,
        roles: ['maintainer', 'curator'],
      },
    ],
    sources: allSources,
    resources,
  };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHtmlHref(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return null;
  }
  // Reject backslashes (WHATWG treats `/\evil.example/` as `//evil.example/`),
  // C0/DEL/C1 controls, whitespace smuggling, and Unicode format characters.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0020\u007f-\u009f\s\\]/u.test(rawUrl) || /\p{Cf}/u.test(rawUrl)) {
    return null;
  }
  if (/^https?:\/\//i.test(rawUrl)) {
    // Reject empty/non-empty userinfo (e.g. `https://@evil.example/`, `https://:@evil.example/`)
    // and triple-slash authority tricks (`https:///@evil.example/`) before `new URL()` normalizes them away.
    const schemeSepIndex = rawUrl.indexOf('://');
    const afterScheme = rawUrl.slice(schemeSepIndex + 3);
    if (afterScheme.startsWith('/')) {
      return null;
    }
    const authority = afterScheme.split(/[/?#]/, 1)[0];
    if (!authority || authority.includes('@')) {
      return null;
    }
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      if (parsed.username || parsed.password) {
        return null;
      }
      return rawUrl;
    } catch {
      return null;
    }
  }
  if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    try {
      const resolved = new URL(rawUrl, 'https://bhbtc.invalid');
      return resolved.origin === 'https://bhbtc.invalid' ? rawUrl : null;
    } catch {
      return null;
    }
  }
  return null;
}

function renderSafeHtmlAnchor(rawHref, labelText) {
  const safeHref = sanitizeHtmlHref(rawHref);
  if (!safeHref) {
    return escapeHtml(labelText);
  }
  return `<a href="${escapeHtml(safeHref)}">${escapeHtml(labelText)}</a>`;
}

export function buildDatasetExtraLinksHtml(extraLinks = []) {
  if (extraLinks === undefined || extraLinks === null) {
    return '';
  }
  if (!Array.isArray(extraLinks)) {
    throw new TypeError('extraLinks must be an array of { label, href } objects');
  }
  return extraLinks
    .map((entry, idx) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new TypeError(`extraLinks[${idx}] must be a { label, href } object`);
      }
      const { label, href } = entry;
      if (typeof label !== 'string' || label.trim().length === 0) {
        throw new Error(`extraLinks[${idx}].label must be a non-empty string`);
      }
      const safeHref = sanitizeHtmlHref(href);
      if (!safeHref) {
        throw new Error(`Invalid extraLinks[${idx}].href: ${String(href ?? '')}`);
      }
      return `\n          <li><a href="${escapeHtml(safeHref)}">${escapeHtml(label)}</a></li>`;
    })
    .join('');
}

export function renderDatasetHtmlShell({
  title,
  description,
  canonicalUrl,
  heading,
  lead,
  datasetId,
  siblingHtmlUrl,
  siblingLabel,
  rowCount,
  tableHeaders,
  tableRowsHtml,
  extraLinks = [],
}) {
  const safeCanonicalUrl = sanitizeHtmlHref(canonicalUrl);
  if (!safeCanonicalUrl) {
    throw new Error(
      `Invalid canonicalUrl for dataset "${String(datasetId ?? '')}": ${String(canonicalUrl ?? '')}`
    );
  }
  const safeLicenseUrl = sanitizeHtmlHref(LICENSE_URL);
  if (!safeLicenseUrl) {
    throw new Error(`Invalid LICENSE_URL: ${String(LICENSE_URL)}`);
  }
  const safeSiblingUrl = sanitizeHtmlHref(siblingHtmlUrl);
  if (!safeSiblingUrl) {
    throw new Error(
      `Invalid siblingHtmlUrl for dataset "${String(datasetId ?? '')}": ${String(siblingHtmlUrl ?? '')}`
    );
  }
  const safeExtraLinksHtml = buildDatasetExtraLinksHtml(extraLinks);
  const thHtml = tableHeaders.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(safeCanonicalUrl)}" />
    <style>
      :root { color-scheme: light dark; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; line-height: 1.5; }
      body { margin: 0; padding: 24px 20px 48px; max-width: 1400px; margin-inline: auto; background: #ffffff; color: #0f172a; }
      @media (prefers-color-scheme: dark) {
        body { background: #0f172a; color: #e2e8f0; }
        a { color: #38bdf8; }
        .meta, th { background: #1e293b; border-color: #334155; }
        td { border-color: #334155; }
        tr:nth-child(even) td { background: #131c31; }
      }
      a { color: #0369a1; text-decoration: none; }
      a:hover { text-decoration: underline; }
      h1 { font-size: 1.75rem; margin: 0 0 8px; }
      p.lead { margin: 0 0 16px; max-width: 90ch; }
      .meta { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; background: #f8fafc; font-size: 0.92rem; }
      .meta ul { margin: 8px 0 0; padding-left: 18px; display: flex; flex-wrap: wrap; gap: 8px 20px; list-style: disc; }
      .table-wrap { overflow-x: auto; border: 1px solid #cbd5e1; border-radius: 8px; }
      table { width: 100%; border-collapse: collapse; font-size: 0.85rem; text-align: left; }
      th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
      th { background: #f1f5f9; font-weight: 600; white-space: nowrap; }
      tr:nth-child(even) td { background: #f8fafc; }
      code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.8rem; word-break: break-all; }
    </style>
  </head>
  <body>
    <header>
      <p><a href="/">Get Started with Web3</a> · <a href="/en">EN</a> · <a href="/zh">中文</a></p>
      <h1>${escapeHtml(heading)}</h1>
      <p class="lead">${escapeHtml(lead)}</p>
      <div class="meta">
        <strong>Dataset ID:</strong> <code>${escapeHtml(datasetId)}</code> ·
        <strong>Rows:</strong> ${escapeHtml(rowCount)} ·
        <strong>License:</strong> <a href="${escapeHtml(safeLicenseUrl)}">${escapeHtml(LICENSE_SPDX)}</a> ·
        <strong>Checked (UTC):</strong> ${escapeHtml(CHECKED_DATE_UTC)}
        <ul>
          <li><a href="/data/${escapeHtml(datasetId)}.json">Download JSON</a></li>
          <li><a href="/data/${escapeHtml(datasetId)}.csv">Download CSV (RFC 4180)</a></li>
          <li><a href="/data/datapackage.json">Frictionless datapackage.json</a></li>
          <li><a href="${escapeHtml(safeSiblingUrl)}">${escapeHtml(siblingLabel)}</a></li>${safeExtraLinksHtml}
        </ul>
      </div>
    </header>
    <main>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>${thHtml}</tr>
          </thead>
          <tbody>
${tableRowsHtml}
          </tbody>
        </table>
      </div>
    </main>
  </body>
</html>
`;
}

export function renderCurriculumHtml(curriculum, siteBaseUrl = SITE_BASE_URL) {
  const canonicalUrl = buildSiteUrl('/data/web3-curriculum-index.html', siteBaseUrl);
  const headers = [
    'Module',
    'Lesson',
    'Title (ZH)',
    'Title (EN)',
    'Canonical ZH',
    'Canonical EN',
    'Lab',
    'SHA-256 (ZH / EN)',
  ];
  const rowsHtml = curriculum.rows
    .map((row) => {
      let labCell = '—';
      if (row.lab_path) {
        const rawLabPath = String(row.lab_path);
        const candidateHref = /^https?:\/\//i.test(rawLabPath)
          ? rawLabPath
          : rawLabPath.startsWith('/') && !rawLabPath.startsWith('//')
            ? `/en${rawLabPath}`
            : row.lab_url_en || '';
        labCell = renderSafeHtmlAnchor(candidateHref, rawLabPath);
      }
      const zhCell = renderSafeHtmlAnchor(row.canonical_url_zh, row.route_zh);
      const enCell = renderSafeHtmlAnchor(row.canonical_url_en, row.route_en);
      const zhHash = String(row.sha256_zh ?? '').slice(0, 12);
      const enHash = String(row.sha256_en ?? '').slice(0, 12);
      return `            <tr><td>${escapeHtml(row.module_id)}</td><td>${escapeHtml(row.lesson_id)}</td><td>${escapeHtml(row.title_zh)}</td><td>${escapeHtml(row.title_en)}</td><td>${zhCell}</td><td>${enCell}</td><td>${labCell}</td><td><code>${escapeHtml(zhHash)}… / ${escapeHtml(enHash)}…</code></td></tr>`;
    })
    .join('\n');

  return renderDatasetHtmlShell({
    title: 'Web3 Curriculum Index (ZH/EN) — Get Started with Web3 Open Dataset',
    description: curriculum.description,
    canonicalUrl,
    heading: curriculum.title,
    lead: curriculum.description,
    datasetId: curriculum.datasetId,
    siblingHtmlUrl: '/data/eip712-phishing-vectors.html',
    siblingLabel: 'EIP-712 & Calldata Security Vectors Table',
    rowCount: curriculum.rows.length,
    tableHeaders: headers,
    tableRowsHtml: rowsHtml,
  });
}

export function renderVectorsHtml(vectors, siteBaseUrl = SITE_BASE_URL) {
  const canonicalUrl = buildSiteUrl('/data/eip712-phishing-vectors.html', siteBaseUrl);
  const headers = [
    'Vector ID',
    'Kind',
    'Standard',
    'Title (EN / ZH)',
    'Risk',
    'Malicious',
    'Signature / Primary Type',
    'Selector / Digest',
    'Warnings (EN)',
    'Warnings (ZH)',
  ];
  const rowsHtml = vectors.rows
    .map((row) => {
      const sigOrType = row.primary_type
        ? `${row.primary_type}: ${row.canonical_signature}`
        : row.canonical_signature;
      const selectorOrDigest = row.function_selector
        ? row.function_selector
        : row.signing_digest;
      return `            <tr><td><code>${escapeHtml(row.vector_id)}</code></td><td>${escapeHtml(row.vector_kind)}</td><td>${escapeHtml(row.standard)}</td><td>${escapeHtml(row.title_en)}<br />${escapeHtml(row.title_zh)}</td><td>${escapeHtml(row.risk_level)}</td><td>${row.is_malicious ? 'true' : 'false'}</td><td><code>${escapeHtml(sigOrType)}</code></td><td><code>${escapeHtml(selectorOrDigest)}</code></td><td>${escapeHtml(row.warning_en)}</td><td>${escapeHtml(row.warning_zh)}</td></tr>`;
    })
    .join('\n');

  return renderDatasetHtmlShell({
    title: 'EIP-712 & Calldata Security Vectors (ZH/EN) — Get Started with Web3 Open Dataset',
    description: vectors.description,
    canonicalUrl,
    heading: vectors.title,
    lead: vectors.description,
    datasetId: vectors.datasetId,
    siblingHtmlUrl: '/data/web3-curriculum-index.html',
    siblingLabel: 'Bilingual Web3 Curriculum Index Table',
    rowCount: vectors.rows.length,
    tableHeaders: headers,
    tableRowsHtml: rowsHtml,
    extraLinks: [
      {
        label: 'Interactive EIP-712 Lab',
        href: '/en/labs/eip712-calldata',
      },
    ],
  });
}

export async function buildGeoDatasets(options = {}) {
  const projectRoot = options.projectRoot || DEFAULT_PROJECT_ROOT;
  const curriculum = await buildCurriculumDataset(projectRoot);
  const vectors = buildEip712PhishingVectorsDataset();

  const curriculumJson = `${JSON.stringify(curriculum, null, 2)}\n`;
  const curriculumCsv = toRfc4180Csv(CURRICULUM_CSV_COLUMNS, curriculum.rows);
  const curriculumHtml = renderCurriculumHtml(curriculum, SITE_BASE_URL);
  const vectorsJson = `${JSON.stringify(vectors, null, 2)}\n`;
  const vectorsCsv = toRfc4180Csv(SECURITY_VECTORS_CSV_COLUMNS, vectors.rows);
  const vectorsHtml = renderVectorsHtml(vectors, SITE_BASE_URL);
  const datapackage = buildDataPackage({
    curriculum,
    curriculumJson,
    curriculumCsv,
    vectors,
    vectorsJson,
    vectorsCsv,
  });
  const datapackageJson = `${JSON.stringify(datapackage, null, 2)}\n`;

  return {
    curriculum,
    vectors,
    datapackage,
    outputs: {
      [DATASET_FILES.curriculumJson]: curriculumJson,
      [DATASET_FILES.curriculumCsv]: curriculumCsv,
      [DATASET_FILES.curriculumHtml]: curriculumHtml,
      [DATASET_FILES.vectorsJson]: vectorsJson,
      [DATASET_FILES.vectorsCsv]: vectorsCsv,
      [DATASET_FILES.vectorsHtml]: vectorsHtml,
      [DATASET_FILES.datapackageJson]: datapackageJson,
    },
  };
}

export async function writeGeoDatasets(options = {}) {
  const projectRoot = options.projectRoot || DEFAULT_PROJECT_ROOT;
  const built = await buildGeoDatasets({ projectRoot });
  const writtenFiles = [];

  for (const [relPath, content] of Object.entries(built.outputs)) {
    const absPath = path.join(projectRoot, relPath);
    await mkdir(path.dirname(absPath), { recursive: true });
    await writeFile(absPath, content, 'utf8');
    writtenFiles.push(relPath);
  }

  return {
    files: writtenFiles,
    curriculumCounts: built.curriculum.counts,
    vectorCounts: built.vectors.counts,
    resourceCount: built.datapackage.resources.length,
  };
}

export async function checkGeoDatasets(options = {}) {
  const projectRoot = options.projectRoot || DEFAULT_PROJECT_ROOT;
  const built = await buildGeoDatasets({ projectRoot });
  const mismatches = [];

  for (const [relPath, expectedContent] of Object.entries(built.outputs)) {
    const absPath = path.join(projectRoot, relPath);
    if (!existsSync(absPath)) {
      mismatches.push({ file: relPath, reason: 'missing' });
      continue;
    }
    const actualContent = await readFile(absPath, 'utf8');
    if (actualContent !== expectedContent) {
      mismatches.push({
        file: relPath,
        reason: 'content-mismatch',
        expectedSha256: sha256Hex(expectedContent),
        actualSha256: sha256Hex(actualContent),
      });
    }
  }

  return {
    ok: mismatches.length === 0,
    checkedFiles: Object.keys(built.outputs),
    mismatches,
    curriculumCounts: built.curriculum.counts,
    vectorCounts: built.vectors.counts,
    resourceCount: built.datapackage.resources.length,
  };
}

async function main() {
  const isCheck = process.argv.includes('--check');
  if (isCheck) {
    const result = await checkGeoDatasets();
    if (!result.ok) {
      console.error('[geo:check] Drift detected in generated datasets:');
      for (const mismatch of result.mismatches) {
        console.error(
          `  - ${mismatch.file}: ${mismatch.reason}` +
            (mismatch.expectedSha256
              ? ` (expected ${mismatch.expectedSha256.slice(0, 12)}, got ${mismatch.actualSha256.slice(0, 12)})`
              : '')
        );
      }
      process.exitCode = 1;
      return;
    }
    console.log(
      `[geo:check] OK — ${result.checkedFiles.length} files match byte-for-byte ` +
        `(${result.curriculumCounts.lessons} curriculum rows, ${result.vectorCounts.totalRows} security vectors, ${result.resourceCount} datapackage resources)`
    );
    return;
  }

  const result = await writeGeoDatasets();
  console.log(`[geo:build] Wrote ${result.files.length} CC BY 4.0 dataset file(s):`);
  for (const file of result.files) {
    console.log(`  - ${file}`);
  }
  console.log(
    `[geo:build] Curriculum: ${result.curriculumCounts.modules} modules, ${result.curriculumCounts.lessons} bilingual lessons (${result.curriculumCounts.localizedEntries} localized entries, ${result.curriculumCounts.interactiveLabs} interactive labs)`
  );
  console.log(
    `[geo:build] Security vectors: ${result.vectorCounts.totalRows} total (${result.vectorCounts.eip712Vectors} EIP-712, ${result.vectorCounts.calldataVectors} calldata, ${result.vectorCounts.maliciousVectors} malicious)`
  );
  console.log(`[geo:build] Frictionless datapackage: ${result.resourceCount} resources`);
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((error) => {
    console.error('[geo] Failed:', error);
    process.exitCode = 1;
  });
}
