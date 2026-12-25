import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { GLOSSARY_DATA, getGlossaryCategoryLabel } from '../src/config/glossaryData.js';
import {
  COURSE_DATA,
  GITHUB_BRANCH,
  GITHUB_REPO,
  GITHUB_USERNAME,
} from '../src/config/courseData.js';
import {
  PUBLIC_REST_API_BASE_URL,
  PUBLIC_REST_API_ORIGIN,
  SUPPORTED_LANGUAGES,
  buildGithubBlobUrl,
  buildSiteUrl,
  normalizeSiteBaseUrl,
} from '../src/config/siteConfig.js';

export const AI_SCHEMA_VERSION = '2026-05-09';
export const AI_ARTIFACT_CONTRACT = {
  version: '1.0.0',
  status: 'stable',
  effectiveDate: '2026-06-26',
  publicSurfaces: [
    'ai/manifest.json',
    'ai/content-index.json',
    'ai/llms.txt',
    'public/llms.txt',
    'public/ai/manifest.json',
    'public/ai/content-index.json',
    'web3://manifest',
    'web3://content-index',
  ],
  compatibilityPolicy: [
    'Additive fields may be introduced without changing artifactContract.version.',
    'Removing or renaming top-level fields requires a major artifactContract.version change.',
    'schemaVersion records the generated content schema date and may change independently.',
  ],
  localMcpPolicy: {
    free: true,
    readOnly: true,
    paymentEnforcement: false,
    chainOperations: false,
    repositoryWrites: false,
  },
  monetizationPolicy: {
    futurePaidMetadataOnly: true,
    x402EnforcementLive: false,
    preferredFirstPath: 'manual sponsorship or GitHub Sponsors-supported access before x402 or Stripe',
  },
};
export const LANGUAGES = SUPPORTED_LANGUAGES;
export const LEARNER_ROLES = ['beginner', 'builder', 'researcher', 'investor'];
export const AI_QUERY_LIMITS = {
  maxQueryLength: 120,
  search: { default: 5, min: 1, max: 20 },
  glossary: { default: 5, min: 1, max: 20 },
  lessons: { default: 20, min: 1, max: 100 },
  compose: { defaultLimit: 4, minLimit: 1, maxLimit: 8, defaultMaxChars: 4000, minChars: 500, maxChars: 12000 },
};
export const SITE_BASE_URL = normalizeSiteBaseUrl(
  process.env.SITE_BASE_URL || process.env.VITE_SITE_BASE_URL
);
export const GITHUB_BASE_URL = `https://github.com/${GITHUB_USERNAME}/${GITHUB_REPO}/blob/${GITHUB_BRANCH}`;
export const REST_API_ORIGIN = PUBLIC_REST_API_ORIGIN;
export const REST_API_METADATA = {
  version: 'v1',
  authentication: 'none',
  readOnly: true,
  baseUrl: PUBLIC_REST_API_BASE_URL,
  openapiUrl: `${PUBLIC_REST_API_BASE_URL}/openapi.json`,
  documentationUrl: buildGithubBlobUrl('docs/api.md'),
};
export const PUBLIC_AI_ENTRYPOINTS = {
  llmsTxt: buildSiteUrl('/llms.txt', SITE_BASE_URL),
  manifest: buildSiteUrl('/ai/manifest.json', SITE_BASE_URL),
  contentIndex: buildSiteUrl('/ai/content-index.json', SITE_BASE_URL),
};

export const LOCAL_MCP_CLIENT_CONFIG = {
  mcpServers: {
    'get-started-with-web3': {
      command: 'npm',
      args: ['run', 'mcp:web3'],
      cwd: '/absolute/path/to/Get-Started-with-Web3',
    },
  },
};

const DEFAULT_PROJECT_ROOT = path.resolve(process.cwd());
const CONTENT_EXTENSIONS = ['README.md', 'README.MD'];

const TOOL_CATALOG = [
  {
    name: 'search_web3_content',
    title: 'Search Web3 Course Content',
    description: 'Search lesson titles, headings, excerpts, and glossary definitions.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'read_web3_lesson',
    title: 'Read Web3 Lesson',
    description: 'Read a full lesson by language and lesson identifier.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'get_learning_path',
    title: 'Get Learning Path',
    description:
      'Return role-based learning paths for beginners, builders, researchers, and investors.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'lookup_web3_glossary',
    title: 'Lookup Web3 Glossary',
    description: 'Search concise glossary entries for Web3 concepts.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'compose_web3_context',
    title: 'Compose Web3 Context',
    description: 'Build a bounded context pack with citations for a topic.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'list_monetizable_tools',
    title: 'List Monetizable Tools',
    description: 'List future x402-ready paid tool metadata. Local MCP does not enforce payment.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'decode_evm_calldata',
    title: 'Decode EVM Calldata',
    description:
      'Offline read-only EVM 4-byte selector and ABI word decoder with security risk flags (unlimited approvals, setApprovalForAll, burn addresses).',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'decode_bitcoin_script',
    title: 'Decode Bitcoin Script',
    description:
      'Offline read-only Bitcoin Script disassembler that classifies P2PKH/P2SH/P2WPKH/P2WSH/P2TR/OP_RETURN and extracts ASCII payloads.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'inspect_web3_address',
    title: 'Inspect Web3 Address',
    description:
      'Offline read-only Bitcoin (Bech32/Bech32m checksum verified, Base58) and EVM address classifier with burn/checksum warnings.',
    availability: 'local-read-only',
    localMcp: { exposed: true, readOnly: true, free: true },
    x402: { enabled: false },
  },
  {
    name: 'generate_personalized_web3_plan',
    title: 'Generate Personalized Web3 Plan',
    description:
      'Future paid remote tool that turns learner goals and background into a tailored Web3 study plan.',
    availability: 'future-hosted-metadata',
    localMcp: { exposed: false, readOnly: false, free: false },
    x402: {
      enabled: true,
      priceUsd: 0.25,
      network: 'base',
      route: '/mcp/tools/generate_personalized_web3_plan',
    },
  },
  {
    name: 'audit_learning_answer',
    title: 'Audit Learning Answer',
    description:
      'Future paid remote tool that reviews a learner answer against repository lessons with cited corrections.',
    availability: 'future-hosted-metadata',
    localMcp: { exposed: false, readOnly: false, free: false },
    x402: {
      enabled: true,
      priceUsd: 0.1,
      network: 'base',
      route: '/mcp/tools/audit_learning_answer',
    },
  },
];

export const LOCAL_MCP_TOOL_NAMES = TOOL_CATALOG.filter((tool) => tool.localMcp?.exposed).map(
  (tool) => tool.name
);

const ROLE_PATHS = {
  beginner: ['module-1:1-1', 'module-1:1-2', 'module-1:1-3', 'module-1:1-6', 'module-2:2-1'],
  builder: [
    'module-1:1-1',
    'module-1:1-3',
    'module-7:7-1',
    'module-7:7-2',
    'module-7:7-3',
    'module-7:7-4',
    'module-7:7-5',
    'module-7:7-6',
    'module-11:11-3',
    'module-4:4-2',
  ],
  researcher: [
    'module-2:2-1',
    'module-2:2-3',
    'module-3:3-2',
    'module-4:4-4',
    'module-8:8-5',
    'module-9:9-4',
    'module-9:9-6',
    'module-10:10-5',
  ],
  investor: ['module-1:1-4', 'module-1:1-7', 'module-6:6-1', 'module-8:8-1', 'module-8:8-5'],
};

export async function buildAiIndex(options = {}) {
  const projectRoot = options.projectRoot || DEFAULT_PROJECT_ROOT;
  const generatedAt = options.generatedAt || new Date().toISOString();
  const modules = [];
  const lessons = [];

  for (const module of COURSE_DATA) {
    const indexedModule = {
      id: module.id,
      title: module.title,
      titleEn: module.titleEn || null,
      lessonCount: module.lessons.length,
      lessons: [],
    };

    for (const lesson of module.lessons) {
      const availability = {};

      for (const lang of LANGUAGES) {
        const readme = findLessonReadme(projectRoot, lang, lesson.path);
        availability[lang] = Boolean(readme);

        if (readme) {
          const content = await readFile(readme.absolutePath, 'utf8');
          const extracted = extractMarkdownSignals(content);
          const citation = buildCitation(lang, module.id, lesson.id, readme.relativePath);

          lessons.push({
            id: `${lang}/${module.id}/${lesson.id}`,
            lang,
            moduleId: module.id,
            moduleTitle: module.title,
            moduleTitleEn: module.titleEn || null,
            lessonId: lesson.id,
            title: lesson.title,
            titleEn: lesson.titleEn || null,
            path: lesson.path,
            labUrl: lesson.labUrl || null,
            sourcePath: readme.relativePath,
            citation,
            excerpt: extracted.excerpt,
            headings: extracted.headings,
            codeBlockCount: extracted.codeBlockCount,
            characterCount: content.length,
          });
        }
      }

      indexedModule.lessons.push({
        id: lesson.id,
        title: lesson.title,
        titleEn: lesson.titleEn || null,
        path: lesson.path,
        labUrl: lesson.labUrl || null,
        availability,
        siteUrls: Object.fromEntries(
          LANGUAGES.map((lang) => [
            lang,
            buildSiteUrl(`/${lang}/learn/${module.id}/${lesson.id}`, SITE_BASE_URL),
          ])
        ),
      });
    }

    modules.push(indexedModule);
  }

  return {
    schemaVersion: AI_SCHEMA_VERSION,
    artifactContract: AI_ARTIFACT_CONTRACT,
    generatedAt,
    repository: {
      name: GITHUB_REPO,
      owner: GITHUB_USERNAME,
      branch: GITHUB_BRANCH,
      homepage: buildSiteUrl('/', SITE_BASE_URL),
      sourceUrl: `https://github.com/${GITHUB_USERNAME}/${GITHUB_REPO}`,
    },
    languages: LANGUAGES,
    modules,
    lessons,
    glossary: GLOSSARY_DATA.map((entry) => ({
      type: 'glossary',
      term: entry.term,
      definition: entry.definition,
      definitionEn: entry.definitionEn || null,
      category: entry.category,
      categoryEn: getGlossaryCategoryLabel(entry.category, 'en'),
      citation: {
        file: 'src/config/glossaryData.js',
        githubUrl: `${GITHUB_BASE_URL}/src/config/glossaryData.js`,
        siteUrl: buildSiteUrl('/zh/glossary', SITE_BASE_URL),
      },
    })),
    tools: TOOL_CATALOG,
    artifacts: {
      manifest: 'ai/manifest.json',
      contentIndex: 'ai/content-index.json',
      llmsTxt: 'ai/llms.txt',
      public: PUBLIC_AI_ENTRYPOINTS,
    },
  };
}

export function searchContent(index, options = {}) {
  const query = String(options.query || '').trim();
  const lang = options.lang || 'zh';
  const limit = clampNumber(options.limit, 5, 1, 20);
  const includeGlossary = options.includeGlossary !== false;

  if (!query) {
    return { query, lang, results: [] };
  }

  const lessonResults = index.lessons
    .filter((lesson) => lesson.lang === lang)
    .map((lesson) => {
      const haystack = [
        lesson.title,
        lesson.titleEn || '',
        lesson.moduleTitle,
        lesson.moduleTitleEn || '',
        lesson.path,
        lesson.excerpt,
        ...lesson.headings.map((heading) => heading.text),
      ].join('\n');
      return {
        type: 'lesson',
        score: scoreText(query, haystack),
        lang: lesson.lang,
        moduleId: lesson.moduleId,
        lessonId: lesson.lessonId,
        moduleTitle: lesson.moduleTitle,
        moduleTitleEn: lesson.moduleTitleEn || null,
        title: lesson.title,
        titleEn: lesson.titleEn || null,
        path: lesson.path,
        excerpt: lesson.excerpt,
        headings: lesson.headings.slice(0, 8),
        citation: lesson.citation,
      };
    })
    .filter((item) => item.score > 0);

  const glossaryResults = includeGlossary
    ? index.glossary
        .map((entry) => ({
          ...entry,
          score: scoreText(
            query,
            [
              entry.term,
              entry.definition,
              entry.definitionEn || '',
              entry.category,
              entry.categoryEn || '',
            ].join('\n')
          ),
        }))
        .filter((item) => item.score > 0)
    : [];

  return {
    query,
    lang,
    results: [...lessonResults, ...glossaryResults]
      .sort((a, b) => b.score - a.score || a.title?.localeCompare(b.title || '') || 0)
      .slice(0, limit),
  };
}

export async function readLesson(index, options = {}) {
  const lang = options.lang || 'zh';
  const lesson = findIndexedLesson(index, { ...options, lang });

  if (!lesson) {
    throw new Error(
      `Lesson not found for lang=${lang}, moduleId=${options.moduleId || ''}, lessonId=${options.lessonId || ''}, path=${options.path || ''}`
    );
  }

  const rootDir = path.resolve(index.projectRoot || DEFAULT_PROJECT_ROOT);
  const rawSourcePath = String(lesson.sourcePath || '');
  if (!rawSourcePath || rawSourcePath.includes('\0')) {
    throw new Error('Invalid lesson source path');
  }
  const absolutePath = path.resolve(rootDir, rawSourcePath);
  if (absolutePath !== rootDir && !absolutePath.startsWith(`${rootDir}${path.sep}`)) {
    throw new Error('Lesson source path escapes project root');
  }
  const content = await readFile(absolutePath, 'utf8');

  return {
    ...lesson,
    content,
  };
}

export function lookupGlossary(index, options = {}) {
  const query = String(options.query || '').trim();
  const limit = clampNumber(options.limit, 5, 1, 20);
  const results = index.glossary
    .map((entry) => {
      let score = 1;
      if (query) {
        const termScore = scoreText(query, entry.term);
        const bodyScore = scoreText(
          query,
          [
            entry.definition,
            entry.definitionEn || '',
            entry.category,
            entry.categoryEn || '',
          ].join('\n')
        );
        // 术语名命中应显著高于正文命中，避免“定义里提了一嘴”的条目挤掉术语本身。
        score = termScore ? termScore * 10 + bodyScore : bodyScore;
      }
      return { ...entry, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.term.localeCompare(b.term))
    .slice(0, limit);

  return { query, results };
}

export function getLearningPath(index, options = {}) {
  const role = Object.hasOwn(ROLE_PATHS, options.role) ? options.role : 'beginner';
  const lang = options.lang || 'zh';
  const lessons = ROLE_PATHS[role]
    .map((selector) => {
      const [moduleId, lessonId] = selector.split(':');
      return findIndexedLesson(index, { lang, moduleId, lessonId });
    })
    .filter(Boolean)
    .map((lesson, order) => ({
      order: order + 1,
      moduleId: lesson.moduleId,
      lessonId: lesson.lessonId,
      title: lesson.title,
      titleEn: lesson.titleEn || null,
      moduleTitle: lesson.moduleTitle,
      moduleTitleEn: lesson.moduleTitleEn || null,
      path: lesson.path,
      citation: lesson.citation,
    }));

  return {
    role,
    lang,
    description: roleDescription(role, lang),
    lessons,
  };
}

export async function composeContext(index, options = {}) {
  const topic = String(options.topic || '').trim();
  const lang = options.lang || 'zh';
  const limit = clampNumber(options.limit, 4, 1, 8);
  const maxChars = clampNumber(options.maxChars, 4000, 500, 12000);
  const search = searchContent(index, { query: topic, lang, limit, includeGlossary: true });

  const citations = [];
  const sections = [];
  let usedChars = 0;

  for (const result of search.results) {
    const lessonDisplayTitle =
      lang === 'en' && result.titleEn ? result.titleEn : result.title;
    const moduleDisplayTitle =
      lang === 'en' && result.moduleTitleEn ? result.moduleTitleEn : result.moduleTitle;
    const glossaryDisplayBody =
      lang === 'en' && result.definitionEn ? result.definitionEn : result.definition;
    const title =
      result.type === 'lesson' ? `${moduleDisplayTitle} / ${lessonDisplayTitle}` : result.term;
    const body = result.type === 'lesson' ? result.excerpt : glossaryDisplayBody;
    const citation = result.citation;
    const block = `## ${title}\n${body}\nCitation: ${citation.file}`;

    if (usedChars + block.length > maxChars && sections.length > 0) {
      break;
    }

    sections.push(block);
    citations.push(citation);
    usedChars += block.length;
  }

  return {
    topic,
    lang,
    context: sections.join('\n\n').slice(0, maxChars),
    citations,
    results: search.results,
  };
}

export function listMonetizableTools(index) {
  return index.tools.filter((tool) => tool.x402?.enabled);
}

export function createManifest(index) {
  return {
    schemaVersion: index.schemaVersion,
    artifactContract: index.artifactContract,
    generatedAt: index.generatedAt,
    repository: index.repository,
    languages: index.languages,
    counts: {
      modules: index.modules.length,
      lessons: index.lessons.length,
      glossaryEntries: index.glossary.length,
      tools: index.tools.length,
      futurePaidTools: listMonetizableTools(index).length,
    },
    artifacts: index.artifacts,
    mcp: {
      command: 'npm run mcp:web3',
      transport: 'stdio',
      readOnly: true,
      clientConfig: LOCAL_MCP_CLIENT_CONFIG,
      clientConfigNote:
        'Replace cwd with your local repository path before pasting this into an MCP client that supports mcpServers JSON.',
    },
    tools: index.tools,
  };
}

export function createLlmsTxt(index) {
  const manifest = createManifest(index);
  return [
    '# Get Started With Web3 AI Index',
    '',
    'This repository exposes bilingual Web3 learning content for AI agents.',
    '',
    `Source: ${index.repository.sourceUrl}`,
    `Homepage: ${index.repository.homepage}`,
    `Generated: ${index.generatedAt}`,
    '',
    '## Artifacts',
    `- Artifact contract: v${manifest.artifactContract.version} (${manifest.artifactContract.status})`,
    `- Manifest: ${manifest.artifacts.manifest}`,
    `- Content index: ${manifest.artifacts.contentIndex}`,
    '',
    '## Local MCP',
    '- Command: npm run mcp:web3',
    '- Transport: stdio',
    '- Mode: read-only',
    '- Policy: free local use, no payment enforcement, no chain operations, no repository writes.',
    '- Client config: replace cwd before use.',
    '```json',
    JSON.stringify(LOCAL_MCP_CLIENT_CONFIG, null, 2),
    '```',
    '',
    '## Tools',
    ...index.tools.map((tool) => {
      const price = tool.x402.enabled
        ? `future x402 $${tool.x402.priceUsd} on ${tool.x402.network}`
        : 'free';
      return `- ${tool.name}: ${tool.description} (${tool.availability}; ${price})`;
    }),
    '',
    '## Public URLs',
    `- llms.txt: ${PUBLIC_AI_ENTRYPOINTS.llmsTxt}`,
    `- Manifest: ${PUBLIC_AI_ENTRYPOINTS.manifest}`,
    `- Content index: ${PUBLIC_AI_ENTRYPOINTS.contentIndex}`,
    '',
  ].join('\n');
}

function findLessonReadme(projectRoot, lang, lessonPath) {
  const lessonDir = path.join(projectRoot, lang, lessonPath);
  let entries;

  try {
    entries = readdirSync(lessonDir, { withFileTypes: true });
  } catch {
    return null;
  }

  for (const fileName of CONTENT_EXTENSIONS) {
    const entry = entries.find((candidate) => candidate.isFile() && candidate.name === fileName);
    if (entry) {
      const relativePath = path.join(lang, lessonPath, entry.name);
      return {
        absolutePath: path.join(projectRoot, relativePath),
        relativePath: normalizePath(relativePath),
      };
    }
  }

  return null;
}

function buildCitation(lang, moduleId, lessonId, relativePath) {
  const normalized = normalizePath(relativePath);
  return {
    file: normalized,
    githubUrl: `${GITHUB_BASE_URL}/${encodeURI(normalized).replace(/#/g, '%23')}`,
    siteUrl: buildSiteUrl(`/${lang}/learn/${moduleId}/${lessonId}`, SITE_BASE_URL),
  };
}

function extractMarkdownSignals(markdown) {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, ' ');
  const plain = withoutCode
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/[#>*_`|~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const headings = [];
  const headingPattern = /^(#{1,4})\s+(.+)$/gm;
  let match;
  while ((match = headingPattern.exec(markdown)) !== null) {
    headings.push({
      level: match[1].length,
      text: match[2].replace(/[#`*_]/g, '').trim(),
    });
  }

  return {
    excerpt: plain.slice(0, 420),
    headings: headings.slice(0, 40),
    codeBlockCount: (markdown.match(/```/g) || []).length / 2,
  };
}

function findIndexedLesson(index, options) {
  return index.lessons.find((lesson) => {
    if (lesson.lang !== options.lang) return false;
    if (options.path && lesson.path === options.path) return true;
    return lesson.moduleId === options.moduleId && lesson.lessonId === options.lessonId;
  });
}

function scoreText(query, text) {
  const normalizedText = normalizeSearchText(text);
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery || !normalizedText) return 0;

  if (normalizedText.includes(normalizedQuery)) {
    return 100 + normalizedQuery.length;
  }

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const matchedTerms = terms.filter((term) => normalizedText.includes(term));
  if (matchedTerms.length === 0) return 0;

  return matchedTerms.length * 20 + matchedTerms.join('').length;
}

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePath(value) {
  return value.split(path.sep).join('/');
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function roleDescription(role, lang = 'zh') {
  const descriptions = {
    zh: {
      beginner: '从钱包、交易和基础安全开始建立 Web3 操作直觉。',
      builder:
        '面向开发者，从身份、DApp、代币、区块浏览器、账户抽象和安全实践建立实战路径。',
      researcher: '面向技术研究者，覆盖比特币底层、脚本、DeFi 风险、跨链和 DAO 治理。',
      investor: '面向生态观察和投资研究，强调工具、DeFi、交易所和风险识别。',
    },
    en: {
      beginner:
        'Build practical Web3 intuition starting from wallets, first transactions, and security basics.',
      builder:
        'Hands-on builder path covering Web3 identity, DApps, token deployment, block explorers, account abstraction, and smart contract security.',
      researcher:
        'Deep technical track across Bitcoin internals, Bitcoin Script, DeFi risk models, cross-chain bridges, and DAO governance.',
      investor:
        'Ecosystem and market research track focused on core tools, DeFi primitives, exchanges, and risk assessment.',
    },
  };
  const localeMap = lang === 'en' ? descriptions.en : descriptions.zh;
  return localeMap[role] || localeMap.beginner;
}
