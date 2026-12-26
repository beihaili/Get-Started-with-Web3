import { readdirSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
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
    'public/data/datapackage.json',
    'public/data/web3-curriculum-index.json',
    'public/data/web3-curriculum-index.csv',
    'public/data/eip712-phishing-vectors.json',
    'public/data/eip712-phishing-vectors.csv',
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

export const GEO_DATASETS_METADATA = {
  license: 'CC BY 4.0',
  licenseSpdx: 'CC-BY-4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  checkedDateUtc: '2026-12-26',
  datapackagePath: 'public/data/datapackage.json',
  datapackageUrl: buildSiteUrl('/data/datapackage.json', SITE_BASE_URL),
  entries: [
    {
      id: 'web3-curriculum-index',
      title: 'Bilingual Web3 Curriculum Index (ZH/EN)',
      description:
        'All modules, bilingual lesson titles, canonical routes, interactive lab URLs, and raw-file SHA-256 content fingerprints.',
      license: 'CC BY 4.0',
      checkedDateUtc: '2026-12-26',
      jsonPath: 'public/data/web3-curriculum-index.json',
      csvPath: 'public/data/web3-curriculum-index.csv',
      htmlPath: 'public/data/web3-curriculum-index.html',
      jsonUrl: buildSiteUrl('/data/web3-curriculum-index.json', SITE_BASE_URL),
      csvUrl: buildSiteUrl('/data/web3-curriculum-index.csv', SITE_BASE_URL),
      htmlUrl: buildSiteUrl('/data/web3-curriculum-index.html', SITE_BASE_URL),
    },
    {
      id: 'eip712-phishing-vectors',
      title: 'Bilingual EIP-712, Permit2 & ERC-20 Calldata Security Vectors (ZH/EN)',
      description:
        'Deterministic zero-private-key EIP-712, Permit2 (uint160), DAI Permit, Seaport 1.5, and ERC-20/ERC-721 calldata vectors with canonical selectors, domain separators, struct hashes, signing digests, and bilingual warnings.',
      license: 'CC BY 4.0',
      checkedDateUtc: '2026-12-26',
      jsonPath: 'public/data/eip712-phishing-vectors.json',
      csvPath: 'public/data/eip712-phishing-vectors.csv',
      htmlPath: 'public/data/eip712-phishing-vectors.html',
      jsonUrl: buildSiteUrl('/data/eip712-phishing-vectors.json', SITE_BASE_URL),
      csvUrl: buildSiteUrl('/data/eip712-phishing-vectors.csv', SITE_BASE_URL),
      htmlUrl: buildSiteUrl('/data/eip712-phishing-vectors.html', SITE_BASE_URL),
    },
  ],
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
  const readTasks = [];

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
          readTasks.push({
            lang,
            module,
            lesson,
            readme,
            contentPromise: readFile(readme.absolutePath, 'utf8'),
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

  const contents = await Promise.all(readTasks.map((task) => task.contentPromise));
  const lessons = readTasks.map((task, idx) => {
    const content = contents[idx];
    const extracted = extractMarkdownSignals(content);
    const citation = buildCitation(
      task.lang,
      task.module.id,
      task.lesson.id,
      task.readme.relativePath
    );

    return {
      id: `${task.lang}/${task.module.id}/${task.lesson.id}`,
      lang: task.lang,
      moduleId: task.module.id,
      moduleTitle: task.module.title,
      moduleTitleEn: task.module.titleEn || null,
      lessonId: task.lesson.id,
      title: task.lesson.title,
      titleEn: task.lesson.titleEn || null,
      path: task.lesson.path,
      labUrl: task.lesson.labUrl || null,
      sourcePath: task.readme.relativePath,
      citation,
      excerpt: extracted.excerpt,
      headings: extracted.headings,
      codeBlockCount: extracted.codeBlockCount,
      characterCount: content.length,
    };
  });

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

const SEARCH_INDEX_CACHE = new WeakMap();

function getSearchIndexCache(index) {
  if (!index || typeof index !== 'object') {
    return null;
  }
  const lessonsArr = Array.isArray(index.lessons) ? index.lessons : [];
  const glossaryArr = Array.isArray(index.glossary) ? index.glossary : [];
  const cached = SEARCH_INDEX_CACHE.get(index);
  if (
    cached &&
    cached.lessonsRef === lessonsArr &&
    cached.lessonsLen === lessonsArr.length &&
    cached.glossaryRef === glossaryArr &&
    cached.glossaryLen === glossaryArr.length
  ) {
    return cached;
  }

  const lessonsByLang = new Map();
  const lessonByModuleKey = new Map();
  const lessonByPathKey = new Map();

  for (let i = 0; i < lessonsArr.length; i += 1) {
    const lesson = lessonsArr[i];
    if (!lesson || typeof lesson !== 'object') continue;
    const lang = lesson.lang;
    let langBucket = lessonsByLang.get(lang);
    if (!langBucket) {
      langBucket = [];
      lessonsByLang.set(lang, langBucket);
    }

    const rawHeadings = Array.isArray(lesson.headings) ? lesson.headings : [];
    const headings = rawHeadings.filter((h) => h && typeof h === 'object' && typeof h.text === 'string');
    const haystackParts = [
      safeText(lesson.title),
      safeText(lesson.titleEn),
      safeText(lesson.moduleTitle),
      safeText(lesson.moduleTitleEn),
      safeText(lesson.path),
      safeText(lesson.excerpt),
    ];
    for (let h = 0; h < headings.length; h += 1) {
      haystackParts.push(headings[h].text);
    }

    langBucket.push({
      lesson,
      haystackNorm: normalizeSearchText(haystackParts.join('\n')),
      headingsSlice: headings.slice(0, 8),
    });

    const modKey = `${lang}\0${lesson.moduleId}\0${lesson.lessonId}`;
    if (!lessonByModuleKey.has(modKey)) {
      lessonByModuleKey.set(modKey, lesson);
    }
    if (lesson.path) {
      const pathKey = `${lang}\0${lesson.path}`;
      if (!lessonByPathKey.has(pathKey)) {
        lessonByPathKey.set(pathKey, lesson);
      }
    }
  }

  const glossaryIndexed = [];
  for (let i = 0; i < glossaryArr.length; i += 1) {
    const entry = glossaryArr[i];
    if (!entry || typeof entry !== 'object') continue;
    const termNorm = normalizeSearchText(entry.term);
    const bodyNorm = normalizeSearchText(
      [
        safeText(entry.definition),
        safeText(entry.definitionEn),
        safeText(entry.category),
        safeText(entry.categoryEn),
      ].join('\n')
    );
    const combinedNorm = termNorm && bodyNorm ? `${termNorm} ${bodyNorm}` : termNorm || bodyNorm;
    glossaryIndexed.push({ entry, termNorm, bodyNorm, combinedNorm });
  }

  const built = {
    lessonsRef: lessonsArr,
    lessonsLen: lessonsArr.length,
    glossaryRef: glossaryArr,
    glossaryLen: glossaryArr.length,
    lessonsByLang,
    lessonByModuleKey,
    lessonByPathKey,
    glossaryIndexed,
  };
  SEARCH_INDEX_CACHE.set(index, built);
  return built;
}

export function searchContent(index, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const query = safeText(opts.query).trim();
  const lang = typeof opts.lang === 'string' && opts.lang ? opts.lang : 'zh';
  const limit = clampNumber(opts.limit, 5, 1, 20);
  const includeGlossary = opts.includeGlossary !== false;

  if (!query) {
    return { query, lang, results: [] };
  }

  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return { query, lang, results: [] };
  }
  const queryTerms = normalizedQuery.split(' ');

  const cache = getSearchIndexCache(index);
  const langLessons = cache ? cache.lessonsByLang.get(lang) || [] : [];
  const scored = [];

  for (let i = 0; i < langLessons.length; i += 1) {
    const item = langLessons[i];
    const score = scoreNormalizedText(normalizedQuery, queryTerms, item.haystackNorm);
    if (score > 0) {
      scored.push({ kind: 'lesson', score, title: item.lesson.title, item });
    }
  }

  if (includeGlossary && cache) {
    const glossaryIndexed = cache.glossaryIndexed;
    for (let i = 0; i < glossaryIndexed.length; i += 1) {
      const item = glossaryIndexed[i];
      const score = scoreNormalizedText(normalizedQuery, queryTerms, item.combinedNorm);
      if (score > 0) {
        scored.push({ kind: 'glossary', score, title: item.entry.title, item });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.title?.localeCompare(b.title || '') || 0);
  const topCount = scored.length < limit ? scored.length : limit;
  const results = new Array(topCount);
  for (let i = 0; i < topCount; i += 1) {
    const hit = scored[i];
    if (hit.kind === 'lesson') {
      const lesson = hit.item.lesson;
      results[i] = {
        type: 'lesson',
        score: hit.score,
        lang: lesson.lang,
        moduleId: lesson.moduleId,
        lessonId: lesson.lessonId,
        moduleTitle: lesson.moduleTitle,
        moduleTitleEn: lesson.moduleTitleEn || null,
        title: lesson.title,
        titleEn: lesson.titleEn || null,
        path: lesson.path,
        excerpt: lesson.excerpt,
        headings: hit.item.headingsSlice,
        citation: lesson.citation,
      };
    } else {
      results[i] = {
        ...hit.item.entry,
        score: hit.score,
      };
    }
  }

  return {
    query,
    lang,
    results,
  };
}

export async function readLesson(index, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const lang = typeof opts.lang === 'string' && opts.lang ? opts.lang : 'zh';
  const lesson = findIndexedLesson(index, { ...opts, lang });

  if (!lesson) {
    throw new Error(
      `Lesson not found for lang=${lang}, moduleId=${safeText(opts.moduleId)}, lessonId=${safeText(opts.lessonId)}, path=${safeText(opts.path)}`
    );
  }

  const rootDir = path.resolve(index?.projectRoot || DEFAULT_PROJECT_ROOT);
  const rawSourcePath = safeText(lesson.sourcePath);
  if (!rawSourcePath || rawSourcePath.includes('\0')) {
    throw new Error('Invalid lesson source path');
  }
  const absolutePath = path.resolve(rootDir, rawSourcePath);
  if (absolutePath !== rootDir && !absolutePath.startsWith(`${rootDir}${path.sep}`)) {
    throw new Error('Lesson source path escapes project root');
  }
  const realRoot = await realpath(rootDir);
  const realTarget = await realpath(absolutePath);
  if (realTarget !== realRoot && !realTarget.startsWith(`${realRoot}${path.sep}`)) {
    throw new Error('Lesson source path symlink escapes project root');
  }
  const content = await readFile(realTarget, 'utf8');

  return {
    ...lesson,
    content,
  };
}

export function lookupGlossary(index, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const query = safeText(opts.query).trim();
  const limit = clampNumber(opts.limit, 5, 1, 20);
  const cache = getSearchIndexCache(index);
  const glossaryIndexed = cache ? cache.glossaryIndexed : [];
  const normalizedQuery = query ? normalizeSearchText(query) : '';
  const queryTerms = normalizedQuery ? normalizedQuery.split(' ') : null;

  const matched = [];
  for (let i = 0; i < glossaryIndexed.length; i += 1) {
    const item = glossaryIndexed[i];
    let score = 1;
    if (query) {
      if (!normalizedQuery) {
        score = 0;
      } else {
        const termScore = scoreNormalizedText(normalizedQuery, queryTerms, item.termNorm);
        const bodyScore = scoreNormalizedText(normalizedQuery, queryTerms, item.bodyNorm);
        // 术语名命中应显著高于正文命中，避免“定义里提了一嘴”的条目挤掉术语本身。
        score = termScore ? termScore * 10 + bodyScore : bodyScore;
      }
    }
    if (score > 0) {
      matched.push({ entry: item.entry, score });
    }
  }

  matched.sort(
    (a, b) => b.score - a.score || safeText(a.entry.term).localeCompare(safeText(b.entry.term))
  );
  const topCount = matched.length < limit ? matched.length : limit;
  const results = new Array(topCount);
  for (let i = 0; i < topCount; i += 1) {
    results[i] = { ...matched[i].entry, score: matched[i].score };
  }

  return { query, results };
}

export function getLearningPath(index, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const role = Object.hasOwn(ROLE_PATHS, opts.role) ? opts.role : 'beginner';
  const lang = typeof opts.lang === 'string' && opts.lang ? opts.lang : 'zh';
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
  const opts = options && typeof options === 'object' ? options : {};
  const topic = safeText(opts.topic).trim();
  const lang = typeof opts.lang === 'string' && opts.lang ? opts.lang : 'zh';
  const limit = clampNumber(opts.limit, 4, 1, 8);
  const maxChars = clampNumber(opts.maxChars, 4000, 500, 12000);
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
    const citation = result.citation && typeof result.citation === 'object' ? result.citation : { file: '' };
    const block = `## ${safeText(title)}\n${safeText(body)}\nCitation: ${safeText(citation.file)}`;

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
  return Array.isArray(index?.tools) ? index.tools.filter((tool) => tool?.x402?.enabled) : [];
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
    datasets: GEO_DATASETS_METADATA,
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
    '## Open Datasets (CC BY 4.0)',
    `License: ${GEO_DATASETS_METADATA.license} (${GEO_DATASETS_METADATA.licenseUrl}) | Checked: ${GEO_DATASETS_METADATA.checkedDateUtc}`,
    `- Data Package (Frictionless JSON, CC-BY-4.0, SHA-256 + byte lengths + row counts): ${GEO_DATASETS_METADATA.datapackageUrl}`,
    ...GEO_DATASETS_METADATA.entries.flatMap((entry) => [
      `- ${entry.id}: ${entry.description}`,
      `  - JSON: ${entry.jsonUrl}`,
      `  - CSV: ${entry.csvUrl}`,
      `  - HTML table: ${entry.htmlUrl}`,
    ]),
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

const MD_CODE_BLOCK_RE = /```[\s\S]*?```/g;
const MD_IMAGE_RE = /!\[[^\]]*]\([^)]*\)/g;
const MD_LINK_RE = /\[([^\]]+)]\([^)]*\)/g;
const MD_PUNCT_RE = /[#>*_`|~-]/g;
const MD_WS_RE = /\s+/g;
const MD_HEADING_RE = /^(#{1,4})\s+(.+)$/gm;
const MD_HEADING_STRIP_RE = /[#`*_]/g;
const SEARCH_NON_ALNUM_RE = /[^\p{L}\p{N}\s]+/gu;

function extractMarkdownSignals(markdown) {
  const withoutCode = markdown.includes('```')
    ? markdown.replace(MD_CODE_BLOCK_RE, ' ')
    : markdown;
  const plain = withoutCode
    .replace(MD_IMAGE_RE, ' ')
    .replace(MD_LINK_RE, '$1')
    .replace(MD_PUNCT_RE, ' ')
    .replace(MD_WS_RE, ' ')
    .trim();

  const headings = [];
  MD_HEADING_RE.lastIndex = 0;
  let match;
  while (headings.length < 40 && (match = MD_HEADING_RE.exec(markdown)) !== null) {
    headings.push({
      level: match[1].length,
      text: match[2].replace(MD_HEADING_STRIP_RE, '').trim(),
    });
  }

  let fenceCount = 0;
  let searchPos = 0;
  while ((searchPos = markdown.indexOf('```', searchPos)) !== -1) {
    fenceCount += 1;
    searchPos += 3;
  }

  return {
    excerpt: plain.slice(0, 420),
    headings,
    codeBlockCount: Math.floor(fenceCount / 2),
  };
}

function findIndexedLesson(index, options) {
  const cache = getSearchIndexCache(index);
  if (cache) {
    if (options.path) {
      const byPath = cache.lessonByPathKey.get(`${options.lang}\0${options.path}`);
      if (byPath) return byPath;
    }
    return cache.lessonByModuleKey.get(`${options.lang}\0${options.moduleId}\0${options.lessonId}`);
  }
  return index.lessons.find((lesson) => {
    if (lesson.lang !== options.lang) return false;
    if (options.path && lesson.path === options.path) return true;
    return lesson.moduleId === options.moduleId && lesson.lessonId === options.lessonId;
  });
}

function scoreNormalizedText(normalizedQuery, queryTerms, normalizedText) {
  if (!normalizedQuery || !normalizedText) return 0;

  if (normalizedText.includes(normalizedQuery)) {
    return 100 + normalizedQuery.length;
  }

  if (queryTerms.length <= 1) return 0;

  let matchedCount = 0;
  let matchedChars = 0;
  for (let i = 0; i < queryTerms.length; i += 1) {
    const term = queryTerms[i];
    if (normalizedText.includes(term)) {
      matchedCount += 1;
      matchedChars += term.length;
    }
  }
  if (matchedCount === 0) return 0;

  return matchedCount * 20 + matchedChars;
}

function safeText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return '';
}

function normalizeSearchText(value) {
  return safeText(value)
    .toLowerCase()
    .replace(SEARCH_NON_ALNUM_RE, ' ')
    .replace(MD_WS_RE, ' ')
    .trim();
}

function normalizePath(value) {
  return value.split(path.sep).join('/');
}

function clampNumber(value, fallback, min, max) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    return fallback;
  }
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
