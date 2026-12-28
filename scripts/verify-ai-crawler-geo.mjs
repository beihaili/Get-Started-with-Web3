#!/usr/bin/env node
/**
 * Offline Dec-2026 AI-Crawler GEO Pre-Deploy Audit (Grok W3-33 Checks 1, 3-8).
 *
 * Audits the built `dist/` directory against all 7 offline checks:
 *   - Check 1: robots.txt RFC 9309 allow for OAI-SearchBot, PerplexityBot,
 *              Claude-SearchBot, Googlebot, GPTBot, ClaudeBot, and *
 *   - Check 3: Facts in first-byte HTML (>=80 visible words, no empty SPA shell)
 *              + sibling static HTML tables (<table><thead><th>) for both datasets
 *   - Check 4: Single canonical inside first 64 KB matching each route, public host
 *              only (zero *.github.io / *.pages.dev), zero duplicate canonicals
 *   - Check 5: Zero accidental noindex meta tags on production HTML
 *   - Check 6: /llms.txt valid Markdown (<100 KB, starts with "# ", non-HTML,
 *              every local linked URL exists in dist/)
 *   - Check 7: data/datapackage.json, *.json, and *.csv parse cleanly (never HTML)
 *              and datapackage resource byte lengths / SHA-256 / row counts match
 *   - Check 8: sitemap.xml valid XML listing only canonical existing routes,
 *              each linked via <a href="..."> in initial HTML
 *
 * Note: Check 2 (edge HTTP 200 / cf-mitigated WAF check) requires live DNS/edge
 * curl probes post-deploy and cannot be signed off offline from dist/.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_DATA } from '../src/config/courseData.js';
import { getPrerenderRoutes } from '../src/config/routeManifest.js';
import { buildSiteUrl, normalizeSiteBaseUrl } from '../src/config/siteConfig.js';

const SCRIPT_DIR = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_DIST_DIR = path.join(DEFAULT_PROJECT_ROOT, 'dist');
const FIRST_64KB = 65536;
const LLMS_TXT_MAX_BYTES = 100 * 1024;
const MIN_VISIBLE_WORDS = 80;

export const REQUIRED_SEARCH_CRAWLERS = [
  'OAI-SearchBot',
  'PerplexityBot',
  'Claude-SearchBot',
  'Googlebot',
];
export const EXPLICIT_AI_CRAWLERS = [...REQUIRED_SEARCH_CRAWLERS, 'GPTBot', 'ClaudeBot'];
export const REQUIRED_ROBOTS_PROBE_PATHS = ['/', '/data/', '/en', '/zh'];
export const DATASET_IDS = ['web3-curriculum-index', 'eip712-phishing-vectors'];
const PREVIEW_HOST_RE = /\.(github\.io|pages\.dev)$/i;
const HTML_SNIFF_RE =
  /^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype\s+html\b|<\/?(?:html|head|body|div|span|main|section|article|header|footer|nav|script|style|title|meta|link|h[1-6]|p|table|noscript|iframe|template)\b)/i;
const CSV_HTML_FRAGMENT_RE =
  /<\/?(?:!doctype|html|head|body|div|span|p|a|script|style|title|meta|link|h[1-6]|table|thead|tbody|tr|th|td|ul|ol|li|main|section|article|header|footer|nav|form|input|button|iframe|noscript|template|svg|br|hr|img)\b(?:\s[^>]*)?\/?>|<!--[\s\S]*?-->|<([a-z][a-z0-9-]*)\b[^>]*>[\s\S]*?<\/\1>/i;

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function stripUtf8Bom(text) {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, predicate, out);
    } else if (entry.isFile() && predicate(fullPath)) {
      out.push(fullPath);
    }
  }
  return out;
}

function extractTagAttributes(tag) {
  const attrs = new Map();
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of tag.matchAll(attrRe)) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs.set(key, val);
  }
  return attrs;
}

function decodeBasicHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    });
}

export function extractVisibleText(html) {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const body = bodyMatch ? bodyMatch[1] : html;
  const cleaned = body
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeBasicHtmlEntities(cleaned).replace(/\s+/g, ' ').trim();
}

export function countVisibleWords(html) {
  const text = extractVisibleText(html);
  // Count each Han character as 1 word token and each Latin/numeric word as 1 token
  const tokens = text.match(/[\p{Script=Han}]|[A-Za-z0-9]+(?:['’.-][A-Za-z0-9]+)*/gu);
  return tokens ? tokens.length : 0;
}

/**
 * RFC 9309 robots.txt parser.
 * Groups consecutive User-agent lines together and records Allow/Disallow/Sitemap directives.
 */
export function parseRobotsTxt(rawText) {
  const text = stripUtf8Bom(String(rawText || ''));
  const groups = [];
  const sitemaps = [];

  let currentAgents = [];
  let currentRules = [];
  let sawRuleInGroup = false;

  const flushGroup = () => {
    if (currentAgents.length > 0) {
      groups.push({ agents: currentAgents, rules: currentRules });
    }
    currentAgents = [];
    currentRules = [];
    sawRuleInGroup = false;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const commentIdx = rawLine.indexOf('#');
    const line = (commentIdx === -1 ? rawLine : rawLine.slice(0, commentIdx)).trim();
    if (!line) {
      if (commentIdx === -1) {
        flushGroup();
      }
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === 'user-agent') {
      if (sawRuleInGroup) {
        flushGroup();
      }
      if (value) {
        currentAgents.push(value.toLowerCase());
      }
    } else if (field === 'allow' || field === 'disallow') {
      sawRuleInGroup = true;
      if (value !== '') {
        currentRules.push({ type: field, pattern: value });
      }
    } else if (field === 'sitemap') {
      if (value) sitemaps.push(value);
    }
  }
  flushGroup();

  return { groups, sitemaps };
}

function robotsPatternToRegex(pattern) {
  const anchoredEnd = pattern.endsWith('$');
  const body = anchoredEnd ? pattern.slice(0, -1) : pattern;
  const escaped = body.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}${anchoredEnd ? '$' : ''}`);
}

function robotsMatchLength(pattern) {
  // RFC 9309: match length is the byte length of the pattern string (with * and $ included per standard spec)
  return Buffer.byteLength(pattern, 'utf8');
}

export function isPathAllowedByRobots(parsed, userAgent, urlPath) {
  const targetAgent = userAgent.toLowerCase();
  const normalizedPath = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;

  // RFC 9309 Section 2.2.1: pick most specific matching product token; combine multiple groups for same match length.
  let bestAgentMatchLen = -1;
  let matchingRules = [];

  if (targetAgent === '*') {
    for (const group of parsed.groups) {
      if (group.agents.includes('*')) {
        matchingRules.push(...group.rules);
      }
    }
  } else {
    for (const group of parsed.groups) {
      for (const agent of group.agents) {
        if (agent === '*') {
          if (bestAgentMatchLen < 0) {
            bestAgentMatchLen = 0;
            matchingRules = [...group.rules];
          } else if (bestAgentMatchLen === 0) {
            matchingRules.push(...group.rules);
          }
        } else if (targetAgent.startsWith(agent)) {
          if (agent.length > bestAgentMatchLen) {
            bestAgentMatchLen = agent.length;
            matchingRules = [...group.rules];
          } else if (agent.length === bestAgentMatchLen) {
            matchingRules.push(...group.rules);
          }
        }
      }
    }
  }

  let bestLen = -1;
  let bestType = 'allow';

  for (const rule of matchingRules) {
    const regex = robotsPatternToRegex(rule.pattern);
    if (!regex.test(normalizedPath)) continue;
    const len = robotsMatchLength(rule.pattern);
    if (len > bestLen || (len === bestLen && rule.type === 'allow')) {
      bestLen = len;
      bestType = rule.type;
    }
  }

  return bestType === 'allow';
}

export function hasExplicitRobotsGroup(parsed, userAgent) {
  const needle = userAgent.toLowerCase();
  return parsed.groups.some((group) => group.agents.includes(needle));
}

export function parseStrictCsv(text, { requireCrlf = false } = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error('CSV input must be a non-empty string');
  }
  if (requireCrlf && !text.endsWith('\r\n')) {
    throw new Error('CSV must terminate with CRLF');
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
      if (!requireCrlf && ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        fieldStarted = false;
        justClosedQuote = false;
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
      if (requireCrlf) {
        throw new Error(`Bare LF outside quoted field at offset ${i}`);
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStarted = false;
    } else {
      field += ch;
      fieldStarted = true;
    }
  }

  if (inQuotes) {
    throw new Error('Unclosed quoted field at EOF');
  }
  if (fieldStarted || justClosedQuote || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length === 0) {
    throw new Error('CSV contains no rows');
  }

  const header = rows[0];
  if (header.length === 0 || header.every((col) => col.trim() === '')) {
    throw new Error('CSV header row is empty');
  }

  const dataRows = rows.slice(1);
  for (let i = 0; i < dataRows.length; i += 1) {
    if (dataRows[i].length !== header.length) {
      throw new Error(`CSV row ${i + 2} has ${dataRows[i].length} columns, expected ${header.length}`);
    }
  }

  return { header, rows: dataRows };
}

function resolveDistFileForUrl(distDir, siteBaseUrl, rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl, `${siteBaseUrl}/`);
  } catch {
    return null;
  }
  const baseHost = new URL(`${siteBaseUrl}/`).host;
  if (parsed.host !== baseHost) return null;

  const decodedPath = decodeURIComponent(parsed.pathname);
  const rel = decodedPath.replace(/^\/+/, '');
  const resolvedRoot = path.resolve(distDir);
  const candidates =
    rel === ''
      ? [path.join(resolvedRoot, 'index.html')]
      : [path.join(resolvedRoot, rel), path.join(resolvedRoot, rel, 'index.html')];

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (resolved !== resolvedRoot && !resolved.startsWith(`${resolvedRoot}${path.sep}`)) {
      return null;
    }
    if (existsSync(resolved) && statSync(resolved).isFile()) {
      return resolved;
    }
  }
  return null;
}

function routeToDistHtml(distDir, route) {
  return route === '/' ? path.join(distDir, 'index.html') : path.join(distDir, route.slice(1), 'index.html');
}

function extractCanonicalTags(html) {
  const tags = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = extractTagAttributes(match[0]);
    const rel = (attrs.get('rel') || '').toLowerCase().split(/\s+/);
    if (rel.includes('canonical')) {
      tags.push({ raw: match[0], href: attrs.get('href') || '' });
    }
  }
  return tags;
}

function hasNoindexDirective(html) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = extractTagAttributes(match[0]);
    const name = (attrs.get('name') || '').toLowerCase();
    if (name === 'robots' || name === 'googlebot' || name === 'bingbot') {
      const content = (attrs.get('content') || '').toLowerCase();
      if (/\bnoindex\b/.test(content)) {
        return `${name}: ${attrs.get('content')}`;
      }
    }
  }
  return null;
}

function checkRobotsTxt({ distDir, siteBaseUrl }) {
  const robotsPath = path.join(distDir, 'robots.txt');
  const errors = [];

  if (!existsSync(robotsPath)) {
    return { id: 'check-1-robots', name: 'Check 1: robots.txt RFC 9309 allow rules', ok: false, errors: ['Missing dist/robots.txt'] };
  }

  const raw = readFileSync(robotsPath, 'utf8');
  if (HTML_SNIFF_RE.test(stripUtf8Bom(raw))) {
    return { id: 'check-1-robots', name: 'Check 1: robots.txt RFC 9309 allow rules', ok: false, errors: ['dist/robots.txt is HTML (soft-200 SPA shell)'] };
  }

  const parsed = parseRobotsTxt(raw);
  const agentsToVerify = ['*', ...EXPLICIT_AI_CRAWLERS];

  for (const agent of agentsToVerify) {
    if (agent !== '*' && !hasExplicitRobotsGroup(parsed, agent)) {
      errors.push(`Missing explicit User-agent group for ${agent} (must be explicit, not implicit)`);
    }
    for (const probePath of REQUIRED_ROBOTS_PROBE_PATHS) {
      if (!isPathAllowedByRobots(parsed, agent, probePath)) {
        errors.push(`robots.txt blocks ${agent} on ${probePath}`);
      }
    }
  }

  const expectedSitemap = buildSiteUrl('/sitemap.xml', siteBaseUrl);
  if (!parsed.sitemaps.includes(expectedSitemap)) {
    errors.push(`robots.txt missing Sitemap: ${expectedSitemap}`);
  }

  return {
    id: 'check-1-robots',
    name: 'Check 1: robots.txt RFC 9309 allow rules',
    ok: errors.length === 0,
    details: { agentsVerified: agentsToVerify, sitemaps: parsed.sitemaps },
    errors,
  };
}

function checkFirstByteHtmlAndDatasetTables({ distDir, routes }) {
  const errors = [];
  let minWordCount = Number.POSITIVE_INFINITY;
  let minWordRoute = '';

  for (const route of routes) {
    const filePath = routeToDistHtml(distDir, route);
    if (!existsSync(filePath)) {
      errors.push(`Missing prerendered HTML for route ${route}: ${path.relative(distDir, filePath)}`);
      continue;
    }
    const html = readFileSync(filePath, 'utf8');
    if (/<div\b[^>]*id=["'](?:root|app)["'][^>]*>\s*<\/div>/i.test(html)) {
      errors.push(`Empty SPA shell (#root/#app) detected at ${route}`);
      continue;
    }
    if (/\banimate-spin\b/.test(html)) {
      errors.push(`Loading spinner fallback captured in prerendered HTML at ${route}`);
    }
    const words = countVisibleWords(html);
    if (words < minWordCount) {
      minWordCount = words;
      minWordRoute = route;
    }
    if (words < MIN_VISIBLE_WORDS) {
      errors.push(`Route ${route} has only ${words} visible words (< ${MIN_VISIBLE_WORDS})`);
    }
  }

  const datasetTableSummary = {};
  for (const id of DATASET_IDS) {
    const htmlPath = path.join(distDir, 'data', `${id}.html`);
    const jsonPath = path.join(distDir, 'data', `${id}.json`);
    if (!existsSync(htmlPath)) {
      errors.push(`Missing sibling static HTML table page for dataset ${id}: data/${id}.html`);
      continue;
    }
    const rawHtml = readFileSync(htmlPath, 'utf8');
    const hasTable = /<table\b[^>]*>/i.test(rawHtml);
    const hasThead = /<thead\b[^>]*>/i.test(rawHtml);
    const hasTh = /<th\b[^>]*>/i.test(rawHtml);
    const tbodyMatch = rawHtml.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
    const tbodyRows = tbodyMatch ? [...tbodyMatch[1].matchAll(/<tr\b[^>]*>/gi)].length : 0;

    if (!hasTable || !hasThead || !hasTh) {
      errors.push(`data/${id}.html missing raw static <table><thead><th> structure`);
    }

    let expectedRows = 0;
    if (existsSync(jsonPath)) {
      try {
        const json = JSON.parse(readFileSync(jsonPath, 'utf8'));
        expectedRows = Array.isArray(json.rows) ? json.rows.length : 0;
      } catch {
        expectedRows = 0;
      }
    }
    if (expectedRows > 0 && tbodyRows !== expectedRows) {
      errors.push(`data/${id}.html has ${tbodyRows} <tbody> rows, expected ${expectedRows} matching ${id}.json`);
    } else if (tbodyRows === 0) {
      errors.push(`data/${id}.html has 0 <tbody> data rows`);
    }
    datasetTableSummary[id] = { hasTable, hasThead, hasTh, tbodyRows, expectedRows };
  }

  return {
    id: 'check-3-first-byte-html',
    name: 'Check 3: Facts in first-byte HTML & dataset sibling HTML tables',
    ok: errors.length === 0,
    details: {
      prerenderedRoutesChecked: routes.length,
      minWordCount: Number.isFinite(minWordCount) ? minWordCount : 0,
      minWordRoute,
      datasetTables: datasetTableSummary,
    },
    errors,
  };
}

function checkCanonicalsAndNoindex({ distDir, routes, siteBaseUrl }) {
  const canonicalErrors = [];
  const noindexErrors = [];
  const expectedHost = new URL(`${siteBaseUrl}/`).host;
  const seenCanonicals = new Map();

  const targets = [
    ...routes.map((route) => ({
      label: route,
      filePath: routeToDistHtml(distDir, route),
      expectedCanonical: buildSiteUrl(route, siteBaseUrl),
    })),
    ...DATASET_IDS.map((id) => ({
      label: `/data/${id}.html`,
      filePath: path.join(distDir, 'data', `${id}.html`),
      expectedCanonical: buildSiteUrl(`/data/${id}.html`, siteBaseUrl),
    })),
  ];

  for (const target of targets) {
    if (!existsSync(target.filePath)) {
      canonicalErrors.push(`Missing HTML file for ${target.label}`);
      continue;
    }
    const buf = readFileSync(target.filePath);
    const fullHtml = buf.toString('utf8');
    const first64k = buf.subarray(0, FIRST_64KB).toString('utf8');

    const headCloseIdx = buf.indexOf('</head>');
    if (headCloseIdx === -1 || headCloseIdx > FIRST_64KB) {
      canonicalErrors.push(`${target.label}: </head> missing or past first 64 KB (offset ${headCloseIdx})`);
    }

    const fullCanonicals = extractCanonicalTags(fullHtml);
    const first64kCanonicals = extractCanonicalTags(first64k);
    const headCanonicals =
      headCloseIdx > 0 && headCloseIdx <= FIRST_64KB
        ? extractCanonicalTags(buf.subarray(0, headCloseIdx).toString('utf8'))
        : [];

    if (fullCanonicals.length !== 1) {
      canonicalErrors.push(`${target.label}: expected 1 canonical tag, found ${fullCanonicals.length}`);
    } else if (first64kCanonicals.length !== 1) {
      canonicalErrors.push(`${target.label}: canonical tag is outside first 65,536 bytes`);
    } else if (headCloseIdx > 0 && headCloseIdx <= FIRST_64KB && headCanonicals.length !== 1) {
      canonicalErrors.push(`${target.label}: canonical tag must appear inside <head>...</head>`);
    } else {
      const href = first64kCanonicals[0].href;
      let parsedUrl;
      try {
        parsedUrl = new URL(href);
      } catch {
        canonicalErrors.push(`${target.label}: invalid canonical URL "${href}"`);
        parsedUrl = null;
      }

      if (parsedUrl) {
        if (parsedUrl.protocol !== 'https:') {
          canonicalErrors.push(`${target.label}: canonical must use https:// (got ${href})`);
        }
        if (PREVIEW_HOST_RE.test(parsedUrl.host)) {
          canonicalErrors.push(`${target.label}: canonical uses preview host "${parsedUrl.host}"`);
        } else if (parsedUrl.host !== expectedHost) {
          canonicalErrors.push(
            `${target.label}: canonical host "${parsedUrl.host}" !== expected "${expectedHost}"`
          );
        }
        if (href !== target.expectedCanonical) {
          canonicalErrors.push(
            `${target.label}: canonical "${href}" !== expected "${target.expectedCanonical}"`
          );
        }

        const owners = seenCanonicals.get(href) || [];
        owners.push(target.label);
        seenCanonicals.set(href, owners);
      }
    }

    const noindexHit = hasNoindexDirective(fullHtml);
    if (noindexHit) {
      noindexErrors.push(`${target.label}: unexpected noindex directive (${noindexHit})`);
    }
  }

  for (const [href, owners] of seenCanonicals.entries()) {
    if (owners.length > 1) {
      canonicalErrors.push(`Duplicate canonical "${href}" shared by: ${owners.join(', ')}`);
    }
  }

  return {
    canonicalCheck: {
      id: 'check-4-canonical',
      name: 'Check 4: Single canonical inside first 64 KB matching route',
      ok: canonicalErrors.length === 0,
      details: { pagesChecked: targets.length, uniqueCanonicals: seenCanonicals.size },
      errors: canonicalErrors,
    },
    noindexCheck: {
      id: 'check-5-noindex',
      name: 'Check 5: Zero accidental noindex on production HTML',
      ok: noindexErrors.length === 0,
      details: { pagesChecked: targets.length },
      errors: noindexErrors,
    },
  };
}

function checkLlmsTxt({ distDir, siteBaseUrl }) {
  const llmsPath = path.join(distDir, 'llms.txt');
  const errors = [];

  if (!existsSync(llmsPath)) {
    return {
      id: 'check-6-llms-txt',
      name: 'Check 6: /llms.txt valid Markdown (<100 KB, local links exist)',
      ok: true,
      details: { present: false },
      errors: [],
    };
  }

  const buf = readFileSync(llmsPath);
  const text = buf.toString('utf8');

  if (buf.byteLength === 0) errors.push('dist/llms.txt is empty');
  if (buf.byteLength >= LLMS_TXT_MAX_BYTES) {
    errors.push(`dist/llms.txt exceeds 100 KB (${buf.byteLength} bytes)`);
  }
  if (HTML_SNIFF_RE.test(stripUtf8Bom(text))) {
    errors.push('dist/llms.txt looks like HTML (soft-200 SPA shell)');
  }
  if (!text.startsWith('# ')) {
    errors.push('dist/llms.txt must start with "# " Markdown H1 heading');
  }

  const baseHost = new URL(`${siteBaseUrl}/`).host;
  const rawUrls = [...new Set(text.match(/https?:\/\/[^\s)>\]]+/g) || [])];
  const localUrls = [];
  for (const rawUrl of rawUrls) {
    const cleaned = rawUrl.replace(/[.,;:]+$/, '');
    let parsed;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }
    if (parsed.host !== baseHost) continue;
    localUrls.push(cleaned);
    const resolved = resolveDistFileForUrl(distDir, siteBaseUrl, cleaned);
    if (!resolved || statSync(resolved).size === 0) {
      errors.push(`dist/llms.txt links to missing or empty local path: ${cleaned}`);
    }
  }

  return {
    id: 'check-6-llms-txt',
    name: 'Check 6: /llms.txt valid Markdown (<100 KB, local links exist)',
    ok: errors.length === 0,
    details: { present: true, bytes: buf.byteLength, localLinksVerified: localUrls.length },
    errors,
  };
}

function checkDatasetsAndStructuredFiles({ distDir }) {
  const errors = [];
  const files = walkFiles(distDir, (file) => /\.(json|csv)$/i.test(file)).sort();

  const datapackagePath = path.join(distDir, 'data', 'datapackage.json');
  if (!existsSync(datapackagePath)) {
    errors.push('Missing dist/data/datapackage.json');
  }

  for (const filePath of files) {
    const rel = path.relative(distDir, filePath).split(path.sep).join('/');
    const raw = readFileSync(filePath, 'utf8');
    const cleanRaw = stripUtf8Bom(raw);
    if (HTML_SNIFF_RE.test(cleanRaw)) {
      errors.push(`${rel} contains HTML instead of JSON/CSV (soft-200 shell)`);
      continue;
    }
    if (filePath.toLowerCase().endsWith('.json')) {
      try {
        JSON.parse(raw);
      } catch (err) {
        errors.push(`${rel} failed JSON.parse: ${err.message}`);
      }
    } else if (filePath.toLowerCase().endsWith('.csv')) {
      try {
        const parsed = parseStrictCsv(raw, { requireCrlf: rel.startsWith('data/') });
        if (parsed.rows.length === 0) {
          errors.push(`${rel} has zero data rows`);
        }
        const firstHeaderCell = String(parsed.header[0] || '').trim();
        const hasHtmlInCells =
          /^<[a-z!/]/i.test(firstHeaderCell) ||
          parsed.header.some((cell) => CSV_HTML_FRAGMENT_RE.test(cell)) ||
          parsed.rows.some((rowCells) => rowCells.some((cell) => CSV_HTML_FRAGMENT_RE.test(cell)));
        if (hasHtmlInCells) {
          errors.push(`${rel} contains HTML markup fragment (soft-200 shell)`);
        }
      } catch (err) {
        errors.push(`${rel} failed CSV parse: ${err.message}`);
      }
    }
  }

  let resourceCount = 0;
  if (existsSync(datapackagePath)) {
    try {
      const dp = JSON.parse(readFileSync(datapackagePath, 'utf8'));
      const resources = Array.isArray(dp.resources) ? dp.resources : [];
      resourceCount = resources.length;
      if (resources.length === 0) {
        errors.push('data/datapackage.json lists zero resources');
      }
      for (const res of resources) {
        const resPath = path.join(distDir, 'data', String(res.path || ''));
        if (!existsSync(resPath)) {
          errors.push(`datapackage resource missing in dist/data/: ${res.path}`);
          continue;
        }
        const buf = readFileSync(resPath);
        if (typeof res.bytes === 'number' && buf.byteLength !== res.bytes) {
          errors.push(
            `datapackage ${res.path} bytes mismatch: expected ${res.bytes}, got ${buf.byteLength}`
          );
        }
        if (typeof res.hash === 'string' && res.hash.startsWith('sha256:')) {
          const actualHash = `sha256:${sha256Hex(buf)}`;
          if (actualHash !== res.hash) {
            errors.push(`datapackage ${res.path} hash mismatch: expected ${res.hash}, got ${actualHash}`);
          }
        }
        const rawRes = buf.toString('utf8');
        if (res.format === 'json') {
          if (typeof res.row_count === 'number') {
            const parsedJson = JSON.parse(rawRes);
            const actualRows = Array.isArray(parsedJson.rows) ? parsedJson.rows.length : -1;
            if (actualRows !== res.row_count) {
              errors.push(
                `datapackage ${res.path} row_count mismatch: expected ${res.row_count}, got ${actualRows}`
              );
            }
          }
        } else if (res.format === 'csv') {
          const parsedCsv = parseStrictCsv(rawRes, { requireCrlf: true });
          if (typeof res.row_count === 'number' && parsedCsv.rows.length !== res.row_count) {
            errors.push(
              `datapackage ${res.path} row_count mismatch: expected ${res.row_count}, got ${parsedCsv.rows.length}`
            );
          }
          if (Array.isArray(res.schema?.fields)) {
            const expectedCols = res.schema.fields.map((field) => String(field?.name || ''));
            const headerMatches =
              parsedCsv.header.length === expectedCols.length &&
              parsedCsv.header.every((col, idx) => col === expectedCols[idx]);
            if (!headerMatches) {
              errors.push(
                `datapackage ${res.path} CSV header mismatch: expected [${expectedCols.join(', ')}], got [${parsedCsv.header.join(', ')}]`
              );
            }
          }
        }
      }
    } catch (err) {
      errors.push(`data/datapackage.json validation failed: ${err.message}`);
    }
  }

  return {
    id: 'check-7-datasets',
    name: 'Check 7: datapackage.json, *.json, and *.csv parse cleanly (non-HTML)',
    ok: errors.length === 0,
    details: { filesChecked: files.length, datapackageResources: resourceCount },
    errors,
  };
}

function collectAnchorHrefs(distDir, routes) {
  const hrefs = new Set();
  const files = [
    ...routes.map((route) => routeToDistHtml(distDir, route)),
    ...DATASET_IDS.map((id) => path.join(distDir, 'data', `${id}.html`)),
  ];

  for (const filePath of files) {
    if (!existsSync(filePath)) continue;
    const html = readFileSync(filePath, 'utf8');
    for (const match of html.matchAll(/<a\b[^>]*>/gi)) {
      const attrs = extractTagAttributes(match[0]);
      const rawHref = attrs.get('href');
      if (!rawHref) continue;
      const withoutHash = rawHref.split('#')[0];
      if (withoutHash) hrefs.add(withoutHash);
    }
  }
  return hrefs;
}

function checkSitemap({ distDir, routes, siteBaseUrl }) {
  const sitemapPath = path.join(distDir, 'sitemap.xml');
  const errors = [];

  if (!existsSync(sitemapPath)) {
    return {
      id: 'check-8-sitemap',
      name: 'Check 8: sitemap.xml valid XML, canonical routes, linked via <a href>',
      ok: false,
      errors: ['Missing dist/sitemap.xml'],
    };
  }

  const xml = readFileSync(sitemapPath, 'utf8');
  if (HTML_SNIFF_RE.test(stripUtf8Bom(xml))) {
    return {
      id: 'check-8-sitemap',
      name: 'Check 8: sitemap.xml valid XML, canonical routes, linked via <a href>',
      ok: false,
      errors: ['dist/sitemap.xml is HTML (soft-200 SPA shell)'],
    };
  }

  if (!/^\s*<\?xml\s+version="1\.0"/.test(xml) || !/<urlset\b[^>]*xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"[^>]*>/.test(xml) || !/<\/urlset>\s*$/.test(xml)) {
    errors.push('dist/sitemap.xml is not a valid sitemaps.org 0.9 XML document');
  }

  const urlBlocks = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)];
  if (urlBlocks.length === 0) {
    errors.push('dist/sitemap.xml contains zero <url> entries');
  }

  const baseHost = new URL(`${siteBaseUrl}/`).host;
  const seenLocs = new Set();
  const anchorHrefs = collectAnchorHrefs(distDir, routes);

  for (const block of urlBlocks) {
    const locMatch = block[1].match(/<loc>([^<]+)<\/loc>/);
    if (!locMatch) {
      errors.push('Found <url> block in sitemap.xml without <loc>');
      continue;
    }
    const loc = locMatch[1].trim();
    if (seenLocs.has(loc)) {
      errors.push(`Duplicate <loc> in sitemap.xml: ${loc}`);
      continue;
    }
    seenLocs.add(loc);

    let parsed;
    try {
      parsed = new URL(loc);
    } catch {
      errors.push(`Invalid <loc> URL in sitemap.xml: ${loc}`);
      continue;
    }
    if (parsed.protocol !== 'https:' || PREVIEW_HOST_RE.test(parsed.host) || parsed.host !== baseHost) {
      errors.push(`Non-canonical host in sitemap.xml <loc>: ${loc}`);
      continue;
    }

    const filePath = resolveDistFileForUrl(distDir, siteBaseUrl, loc);
    if (!filePath || !filePath.toLowerCase().endsWith('.html')) {
      errors.push(`sitemap.xml <loc> does not resolve to an existing HTML file in dist/: ${loc}`);
      continue;
    }

    const html = readFileSync(filePath, 'utf8');
    const canonicals = extractCanonicalTags(html);
    if (canonicals.length !== 1 || canonicals[0].href !== loc) {
      errors.push(
        `sitemap.xml <loc> "${loc}" disagrees with target file canonical "${canonicals[0]?.href || 'none'}"`
      );
    }

    const pathname = parsed.pathname;
    const isLinked =
      anchorHrefs.has(loc) ||
      anchorHrefs.has(pathname) ||
      (pathname !== '/' && anchorHrefs.has(`${pathname}/`));
    if (!isLinked) {
      errors.push(`sitemap.xml <loc> is not linked via <a href> from any initial HTML page: ${loc}`);
    }
  }

  return {
    id: 'check-8-sitemap',
    name: 'Check 8: sitemap.xml valid XML, canonical routes, linked via <a href>',
    ok: errors.length === 0,
    details: { sitemapUrls: seenLocs.size },
    errors,
  };
}

export function auditAiCrawlerGeo(options = {}) {
  const distDir = path.resolve(options.distDir || DEFAULT_DIST_DIR);
  const siteBaseUrl = normalizeSiteBaseUrl(
    options.siteBaseUrl || process.env.SITE_BASE_URL || process.env.VITE_SITE_BASE_URL
  );
  const routes = options.routes || getPrerenderRoutes(options.courseData || COURSE_DATA);

  const check1 = checkRobotsTxt({ distDir, siteBaseUrl });
  const check3 = checkFirstByteHtmlAndDatasetTables({ distDir, routes });
  const { canonicalCheck, noindexCheck } = checkCanonicalsAndNoindex({
    distDir,
    routes,
    siteBaseUrl,
  });
  const check6 = checkLlmsTxt({ distDir, siteBaseUrl });
  const check7 = checkDatasetsAndStructuredFiles({ distDir });
  const check8 = checkSitemap({ distDir, routes, siteBaseUrl });

  const checks = [check1, check3, canonicalCheck, noindexCheck, check6, check7, check8];
  const ok = checks.every((check) => check.ok);

  return {
    ok,
    distDir,
    siteBaseUrl,
    totalRoutes: routes.length,
    checks,
  };
}

function main() {
  const report = auditAiCrawlerGeo();
  for (const check of report.checks) {
    console.log(`${check.ok ? 'PASS' : 'FAIL'} ${check.name}`);
    for (const err of check.errors.slice(0, 20)) {
      console.log(`  - ${err}`);
    }
    if (check.errors.length > 20) {
      console.log(`  - ...and ${check.errors.length - 20} more`);
    }
  }
  console.log(
    `[geo:crawler] ${report.ok ? 'OK' : 'FAILED'} — ${report.checks.filter((c) => c.ok).length}/${report.checks.length} offline Dec-2026 GEO checks passed across ${report.totalRoutes} prerendered routes`
  );
  if (!report.ok) {
    process.exitCode = 1;
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main();
}
