// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DATASET_HTML_SITEMAP_PATHS,
  EXPLICIT_ROBOTS_ALLOW_AGENTS,
  buildRobotsTxt,
} from '../generate-sitemap.mjs';
import { normalizeRootPrerenderHtml, parseHtmlTagAttributes } from '../prerender.mjs';
import {
  auditAiCrawlerGeo,
  countVisibleWords,
  hasExplicitRobotsGroup,
  isPathAllowedByRobots,
  parseRobotsTxt,
  parseStrictCsv,
} from '../verify-ai-crawler-geo.mjs';

const SITE_BASE = 'https://bhbtc.xyz';
const SAMPLE_ROUTES = ['/', '/en', '/zh'];
const WORDS_90 = Array.from({ length: 90 }, (_, i) => `word${i}`).join(' ');

let tempRoot;

afterEach(async () => {
  if (tempRoot) {
    await rm(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
  }
});

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

function makePageHtml({ canonical, bodyText = WORDS_90, metaRobots = '', headPadding = '' }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Test Page</title>
    ${metaRobots}
    <link rel="canonical" href="${canonical}" />
    ${headPadding}
  </head>
  <body>
    <div id="root">
      <nav>
        <a href="/en">EN</a>
        <a href="/zh">ZH</a>
        <a href="/data/web3-curriculum-index.html">Curriculum</a>
        <a href="/data/eip712-phishing-vectors.html">Vectors</a>
      </nav>
      <main><p>${bodyText}</p></main>
    </div>
  </body>
</html>
`;
}

function makeDatasetHtml(id, canonical, rows) {
  const trs = rows.map((r) => `<tr><td>${r}</td></tr>`).join('\n');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${id}</title>
    <link rel="canonical" href="${canonical}" />
  </head>
  <body>
    <a href="/">Home</a>
    <a href="/en">EN</a>
    <a href="/zh">ZH</a>
    <table>
      <thead><tr><th>Item</th></tr></thead>
      <tbody>
        ${trs}
      </tbody>
    </table>
  </body>
</html>
`;
}

async function seedValidDist(root) {
  await mkdir(path.join(root, 'en'), { recursive: true });
  await mkdir(path.join(root, 'zh'), { recursive: true });
  await mkdir(path.join(root, 'data'), { recursive: true });

  await writeFile(path.join(root, 'robots.txt'), buildRobotsTxt(SITE_BASE), 'utf8');
  await writeFile(
    path.join(root, 'index.html'),
    makePageHtml({ canonical: `${SITE_BASE}/` }),
    'utf8'
  );
  await writeFile(
    path.join(root, 'en', 'index.html'),
    makePageHtml({ canonical: `${SITE_BASE}/en` }),
    'utf8'
  );
  await writeFile(
    path.join(root, 'zh', 'index.html'),
    makePageHtml({ canonical: `${SITE_BASE}/zh` }),
    'utf8'
  );

  const currJson = JSON.stringify({ rows: [{ id: '1' }, { id: '2' }] });
  const currCsv = 'id\r\n1\r\n2\r\n';
  const vecJson = JSON.stringify({ rows: [{ id: 'v1' }] });
  const vecCsv = 'id\r\nv1\r\n';

  await writeFile(path.join(root, 'data', 'web3-curriculum-index.json'), currJson, 'utf8');
  await writeFile(path.join(root, 'data', 'web3-curriculum-index.csv'), currCsv, 'utf8');
  await writeFile(
    path.join(root, 'data', 'web3-curriculum-index.html'),
    makeDatasetHtml('web3-curriculum-index', `${SITE_BASE}/data/web3-curriculum-index.html`, [
      '1',
      '2',
    ]),
    'utf8'
  );
  await writeFile(path.join(root, 'data', 'eip712-phishing-vectors.json'), vecJson, 'utf8');
  await writeFile(path.join(root, 'data', 'eip712-phishing-vectors.csv'), vecCsv, 'utf8');
  await writeFile(
    path.join(root, 'data', 'eip712-phishing-vectors.html'),
    makeDatasetHtml('eip712-phishing-vectors', `${SITE_BASE}/data/eip712-phishing-vectors.html`, [
      'v1',
    ]),
    'utf8'
  );

  const dp = {
    resources: [
      {
        path: 'web3-curriculum-index.json',
        format: 'json',
        bytes: Buffer.byteLength(currJson),
        hash: `sha256:${sha256(currJson)}`,
        row_count: 2,
      },
      {
        path: 'web3-curriculum-index.csv',
        format: 'csv',
        bytes: Buffer.byteLength(currCsv),
        hash: `sha256:${sha256(currCsv)}`,
        row_count: 2,
      },
      {
        path: 'eip712-phishing-vectors.json',
        format: 'json',
        bytes: Buffer.byteLength(vecJson),
        hash: `sha256:${sha256(vecJson)}`,
        row_count: 1,
      },
      {
        path: 'eip712-phishing-vectors.csv',
        format: 'csv',
        bytes: Buffer.byteLength(vecCsv),
        hash: `sha256:${sha256(vecCsv)}`,
        row_count: 1,
      },
    ],
  };
  await writeFile(path.join(root, 'data', 'datapackage.json'), JSON.stringify(dp), 'utf8');

  const llmsTxt = [
    '# Test Web3 AI Index',
    '',
    `- Data package: ${SITE_BASE}/data/datapackage.json`,
    `- Curriculum: ${SITE_BASE}/data/web3-curriculum-index.html`,
    `- Vectors: ${SITE_BASE}/data/eip712-phishing-vectors.html`,
    `- EN: ${SITE_BASE}/en`,
    '',
  ].join('\n');
  await writeFile(path.join(root, 'llms.txt'), llmsTxt, 'utf8');

  const sitemapUrls = [
    `${SITE_BASE}/en`,
    `${SITE_BASE}/zh`,
    ...DATASET_HTML_SITEMAP_PATHS.map((p) => `${SITE_BASE}${p}`),
  ];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map((u) => `  <url>\n    <loc>${u}</loc>\n  </url>`).join('\n')}
</urlset>
`;
  await writeFile(path.join(root, 'sitemap.xml'), sitemapXml, 'utf8');
}

describe('verify-ai-crawler-geo', () => {
  it('parses RFC 9309 robots.txt with longest-match, ties, wildcards, and explicit groups', () => {
    const raw = `\uFEFF# comment
User-agent: *
Disallow: /

User-agent: OAI-SearchBot
Allow: /
Disallow: /private/
Allow: /private/public$
`;
    const parsed = parseRobotsTxt(raw);
    expect(hasExplicitRobotsGroup(parsed, 'OAI-SearchBot')).toBe(true);
    expect(hasExplicitRobotsGroup(parsed, 'GPTBot')).toBe(false);
    expect(isPathAllowedByRobots(parsed, 'GPTBot', '/')).toBe(false);
    expect(isPathAllowedByRobots(parsed, 'OAI-SearchBot', '/en')).toBe(true);
    expect(isPathAllowedByRobots(parsed, 'OAI-SearchBot', '/private/secret')).toBe(false);
    expect(isPathAllowedByRobots(parsed, 'OAI-SearchBot', '/private/public')).toBe(true);
    expect(isPathAllowedByRobots(parsed, 'OAI-SearchBot', '/private/public/sub')).toBe(false);

    // Astra W3-56: blank line ends preceding User-agent group (no bleed from Bar -> Foo)
    const separated = parseRobotsTxt('User-agent: Foo\n\nUser-agent: Bar\nDisallow: /\n');
    expect(hasExplicitRobotsGroup(separated, 'Foo')).toBe(true);
    expect(isPathAllowedByRobots(separated, 'Foo', '/')).toBe(true);
    expect(isPathAllowedByRobots(separated, 'Bar', '/')).toBe(false);

    // Comment-only line inside a group does not split it prematurely
    const commented = parseRobotsTxt('User-agent: Baz\n# allow-all comment\nDisallow: /secret/\n');
    expect(isPathAllowedByRobots(commented, 'Baz', '/secret/file')).toBe(false);
    expect(isPathAllowedByRobots(commented, 'Baz', '/')).toBe(true);
  });

  it('builds robots.txt with explicit allow groups for all required AI crawlers', () => {
    const txt = buildRobotsTxt('https://bhbtc.xyz');
    const parsed = parseRobotsTxt(txt);
    for (const agent of EXPLICIT_ROBOTS_ALLOW_AGENTS) {
      expect(hasExplicitRobotsGroup(parsed, agent)).toBe(true);
      expect(isPathAllowedByRobots(parsed, agent, '/')).toBe(true);
      expect(isPathAllowedByRobots(parsed, agent, '/data/')).toBe(true);
    }
    expect(parsed.sitemaps).toEqual(['https://bhbtc.xyz/sitemap.xml']);
  });

  it('counts visible Latin and Han word tokens while stripping scripts, styles, and SVG', () => {
    const html = `<body>
      <script>const secret = "one two three four five";</script>
      <style>.a { color: red; }</style>
      <svg><text>ignored svg text</text></svg>
      <!-- hidden comment -->
      <p>Hello world 比特币技术入门</p>
    </body>`;
    expect(countVisibleWords(html)).toBe(9);
  });

  it('validates strict RFC 4180 CSV syntax and rejects malformed inputs', () => {
    expect(parseStrictCsv('a,b\r\n"x,y","z""w"\r\n', { requireCrlf: true }).rows).toEqual([
      ['x,y', 'z"w'],
    ]);
    expect(() => parseStrictCsv('a,b\n1,2\n', { requireCrlf: true })).toThrow(/CRLF|Bare LF/i);
    expect(() => parseStrictCsv('a,b\r\n"unclosed,2\r\n')).toThrow(/Unclosed/i);
    expect(() => parseStrictCsv('a,b\r\n1\r\n')).toThrow(/expected 2/i);
  });

  it('normalizes root prerender HTML canonical, og:url, and JSON-LD url to site root', () => {
    const raw = `<!doctype html><html><head>
      <link href="https://bhbtc.xyz/en" rel="canonical">
      <meta content="https://bhbtc.xyz/en" property="og:url">
      <script type="application/ld+json" data-seo-head="true">{"@context":"https://schema.org","url":"https://bhbtc.xyz/en"}</script>
    </head><body></body></html>`;
    const normalized = normalizeRootPrerenderHtml(raw, 'https://bhbtc.xyz');
    expect(normalized).toContain('href="https://bhbtc.xyz/" rel="canonical"');
    expect(normalized).toContain('content="https://bhbtc.xyz/" property="og:url"');
    expect(normalized).toContain('"url":"https://bhbtc.xyz/"');
    expect(normalized).not.toContain('https://bhbtc.xyz/en');
  });

  it('handles unquoted, reordered, whitespace-padded, and missing attributes without corrupting sibling links or JSON-LD', () => {
    const raw = `<!doctype html><html><head>
      <link rel = canonical data-href="https://keep.example/data" href = https://bhbtc.xyz/en>
      <link rel="alternate" hreflang="zh" href="https://bhbtc.xyz/zh">
      <link rel="canonical">
      <meta data-property="og:url" property = " og:url " content = 'https://bhbtc.xyz/en'>
      <meta property="og:image" content="https://bhbtc.xyz/logo.png">
      <script type="application/ld+json" data-platform-ld="true">{"@context":"https://schema.org","url":"https://bhbtc.xyz/platform","publisher":{"url":"https://github.com/beihaili/Get-Started-with-Web3"}}</script>
      <script data-seo-head = "true" type = "application/ld+json">{"@context":"https://schema.org","url":"https://bhbtc.xyz/en","publisher":{"url":"https://github.com/beihaili/Get-Started-with-Web3"}}</script>
    </head><body></body></html>`;

    const normalized = normalizeRootPrerenderHtml(raw, 'https://bhbtc.xyz');
    expect(normalized).toContain(
      'rel = canonical data-href="https://keep.example/data" href="https://bhbtc.xyz/"'
    );
    expect(normalized).toContain(
      '<link rel="alternate" hreflang="zh" href="https://bhbtc.xyz/zh">'
    );
    expect(normalized).toContain('<link rel="canonical">');
    expect(normalized).toContain(
      'data-property="og:url" property = " og:url " content="https://bhbtc.xyz/"'
    );
    expect(normalized).toContain('<meta property="og:image" content="https://bhbtc.xyz/logo.png">');
    expect(normalized).toContain('"url":"https://bhbtc.xyz/platform"');
    expect(normalized).toContain('"url":"https://bhbtc.xyz/"');
    expect(normalized).toContain(
      '"publisher":{"url":"https://github.com/beihaili/Get-Started-with-Web3"}'
    );
    expect(normalized).not.toContain('https://bhbtc.xyz/en');
  });

  it('enforces HTML5 first-attribute-wins semantics and fails closed on duplicate critical tag attributes (Astra W3-77 Part B)', () => {
    const parsedDupRel = parseHtmlTagAttributes(
      'rel="canonical" href="//evil.example/" rel="alternate" data-x="first" data-x="second"'
    );
    expect(parsedDupRel.get('rel')?.value).toBe('canonical');
    expect(parsedDupRel.get('data-x')?.value).toBe('first');
    expect(parsedDupRel.duplicates.has('rel')).toBe(true);
    expect(parsedDupRel.duplicates.has('data-x')).toBe(true);

    // Non-critical duplicates preserve first-wins without breaking valid canonical rewriting,
    // and quoted attribute values containing `href=...` are never corrupted.
    const benignDupHtml = `<!doctype html><html><head>
      <link title="note href=decoy" data-x="first" data-x="second" rel="canonical" href="https://bhbtc.xyz/en">
    </head><body></body></html>`;
    const normalizedBenign = normalizeRootPrerenderHtml(benignDupHtml, 'https://bhbtc.xyz');
    expect(normalizedBenign).toContain(
      '<link title="note href=decoy" data-x="first" data-x="second" rel="canonical" href="https://bhbtc.xyz/">'
    );

    // Duplicate `rel` canonical bypass PoCs
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><link rel="canonical" href="//evil.example/" rel="alternate"></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "rel"/i);
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><link rel="alternate" href="//evil.example/" REL="canonical"></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "rel"/i);

    // Duplicate `href` canonical bypass PoC
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><link rel="canonical" href="//evil.example/" href="https://bhbtc.xyz/en"></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "href"/i);

    // Duplicate `type` and `data-seo-head` JSON-LD bypass PoCs
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><script type="application/ld+json" data-seo-head="true" type="text/plain">{"@context":"https://schema.org","url":"https://evil.example/"}</script></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "type"/i);
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><script type="text/plain" data-seo-head="true" type="application/ld+json">{"@context":"https://schema.org","url":"https://evil.example/"}</script></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "type"/i);
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><script type="application/ld+json" data-seo-head="true" data-seo-head="false">{"@context":"https://schema.org","url":"https://evil.example/"}</script></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "data-seo-head"/i);

    // Duplicate `property` / `content` og:url bypass PoCs
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><meta property="og:url" content="//evil.example/" property="og:title"></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "property"/i);
    expect(() =>
      normalizeRootPrerenderHtml(
        '<!doctype html><html><head><meta property="og:url" content="//evil.example/" content="https://bhbtc.xyz/en"></head></html>',
        'https://bhbtc.xyz'
      )
    ).toThrow(/Duplicate critical attribute "content"/i);
  });

  it('matches HTML5 unquoted attribute scanning and never misidentifies rel=canonical=poison (Astra W3-98 P1-2)', () => {
    const parsedPoison = parseHtmlTagAttributes(' rel=canonical=poison href="/x"');
    expect(parsedPoison.get('rel')?.value).toBe('canonical=poison');
    expect(parsedPoison.get('href')?.value).toBe('/x');
    expect(parsedPoison.has('poison')).toBe(false);

    // Other HTML5 unquoted chars (=, `, <, ', ") stay inside the unquoted value until whitespace or '>'
    const parsedSpecials = parseHtmlTagAttributes(
      ' data-eq=1=rel=canonical data-bt=a`b data-lt=a<b data-dq=a"b data-sq=a\'b href="/x"'
    );
    expect(parsedSpecials.get('data-eq')?.value).toBe('1=rel=canonical');
    expect(parsedSpecials.get('data-bt')?.value).toBe('a`b');
    expect(parsedSpecials.get('data-lt')?.value).toBe('a<b');
    expect(parsedSpecials.get('data-dq')?.value).toBe('a"b');
    expect(parsedSpecials.get('data-sq')?.value).toBe("a'b");
    expect(parsedSpecials.has('rel')).toBe(false);
    expect(parsedSpecials.get('href')?.value).toBe('/x');

    // normalizeRootPrerenderHtml must NOT misidentify rel=canonical=poison (or `, <, ", ') as rel="canonical"
    for (const badRel of [
      'rel=canonical=poison',
      'rel=canonical`poison',
      'rel=canonical<poison',
      'rel=canonical"poison',
      "rel=canonical'poison",
      'data-x=1=rel=canonical',
    ]) {
      const html = `<!doctype html><html><head><link ${badRel} href="https://evil.example/"></head></html>`;
      expect(normalizeRootPrerenderHtml(html, 'https://bhbtc.xyz')).toBe(html);
    }

    // Same for meta property=og:url=poison and script type=application/ld+json=poison / data-seo-head=true=poison
    const metaPoison =
      '<!doctype html><html><head><meta property=og:url=poison content="https://evil.example/"></head></html>';
    expect(normalizeRootPrerenderHtml(metaPoison, 'https://bhbtc.xyz')).toBe(metaPoison);

    const scriptTypePoison =
      '<!doctype html><html><head><script type=application/ld+json=poison data-seo-head=true>{"url":"https://evil.example/"}</script></head></html>';
    expect(normalizeRootPrerenderHtml(scriptTypePoison, 'https://bhbtc.xyz')).toBe(
      scriptTypePoison
    );

    const scriptSeoPoison =
      '<!doctype html><html><head><script type=application/ld+json data-seo-head=true=poison>{"url":"https://evil.example/"}</script></head></html>';
    expect(normalizeRootPrerenderHtml(scriptSeoPoison, 'https://bhbtc.xyz')).toBe(scriptSeoPoison);

    // Unquoted attribute containing '"' earlier on a valid canonical tag must NOT desync outer tag matching
    const unquotedQuoteHtml =
      '<!doctype html><html><head><link data-x=a" rel="canonical" href="https://evil.example/"></head></html>';
    expect(normalizeRootPrerenderHtml(unquotedQuoteHtml, 'https://bhbtc.xyz')).toBe(
      '<!doctype html><html><head><link data-x=a" rel="canonical" href="https://bhbtc.xyz/"></head></html>'
    );

    // Unquoted attribute containing '=' inside an unrelated data-* attribute alongside real canonical works cleanly
    const validWithUnquotedEq =
      '<!doctype html><html><head><link data-x=1=href=decoy rel="canonical" href="https://evil.example/"></head></html>';
    expect(normalizeRootPrerenderHtml(validWithUnquotedEq, 'https://bhbtc.xyz')).toBe(
      '<!doctype html><html><head><link data-x=1=href=decoy rel="canonical" href="https://bhbtc.xyz/"></head></html>'
    );
  });

  it('uses strict HTML5 ASCII whitespace so U+00A0/U+000B never split unquoted attributes or tag names (Astra W3-112 P1)', () => {
    // Astra W3-112 P1 minimal parse divergence PoC
    const parsedNbsp = parseHtmlTagAttributes('rel=canonical\u00a0href=https://evil.example');
    expect(parsedNbsp.size).toBe(1);
    expect(parsedNbsp.get('rel')?.value).toBe('canonical\u00a0href=https://evil.example');
    expect(parsedNbsp.has('href')).toBe(false);
    expect(parsedNbsp.duplicates.size).toBe(0);

    // Vertical tab (U+000B) and BOM (U+FEFF) are matched by JS \s but are NOT HTML5 ASCII whitespace
    const parsedVt = parseHtmlTagAttributes('rel=canonical\u000bhref=https://evil.example');
    expect(parsedVt.size).toBe(1);
    expect(parsedVt.get('rel')?.value).toBe('canonical\u000bhref=https://evil.example');
    expect(parsedVt.has('href')).toBe(false);

    // Genuine HTML5 ASCII whitespace (\t, \n, \f, \r, space) splits attributes normally
    const parsedAscii = parseHtmlTagAttributes(
      'rel=canonical\thref=https://good.example\fdata-k=1'
    );
    expect(parsedAscii.get('rel')?.value).toBe('canonical');
    expect(parsedAscii.get('href')?.value).toBe('https://good.example');
    expect(parsedAscii.get('data-k')?.value).toBe('1');

    // Astra W3-112 P1 minimal failure PoC: single href containing U+00A0 must NOT trigger duplicate href
    expect(
      normalizeRootPrerenderHtml(
        '<link rel=canonical href=https://good.example\u00a0href=https://evil.example>',
        'https://site.example'
      )
    ).toBe('<link rel=canonical href="https://site.example/">');

    // Non-ASCII whitespace inside unquoted rel, tag name, or rel token list must NOT falsely match
    for (const nonCanonicalHtml of [
      '<link rel=canonical\u00a0href=https://evil.example>',
      '<link\u00a0rel="canonical" href="https://evil.example">',
      '<link rel="canonical\u00a0alternate" href="https://evil.example">',
      '<meta\u00a0property="og:url" content="https://evil.example">',
      '<meta property="\u00a0og:url" content="https://evil.example">',
    ]) {
      expect(normalizeRootPrerenderHtml(nonCanonicalHtml, 'https://site.example')).toBe(
        nonCanonicalHtml
      );
    }
  });

  it('skips HTML comments, rawtext/script bodies, and attribute strings when locating start tags (Astra W3-112 P2)', () => {
    // Astra W3-112 P2 minimal comment PoC
    const commentedCanonical = '<!-- <link rel="canonical" href="https://evil.example"> -->';
    expect(normalizeRootPrerenderHtml(commentedCanonical, 'https://site.example')).toBe(
      commentedCanonical
    );

    // Commented meta, JSON-LD script, and duplicate critical attributes are ignored while live tags normalize
    const commentedWithLive =
      '<!-- <link rel="canonical" href="a" href="b"><meta property="og:url" content="https://evil.example"><script type="application/ld+json" data-seo-head="true">{"url":"https://evil.example"}</script> -->' +
      '<link rel="canonical" href="https://evil.example">';
    expect(normalizeRootPrerenderHtml(commentedWithLive, 'https://site.example')).toBe(
      '<!-- <link rel="canonical" href="a" href="b"><meta property="og:url" content="https://evil.example"><script type="application/ld+json" data-seo-head="true">{"url":"https://evil.example"}</script> -->' +
        '<link rel="canonical" href="https://site.example/">'
    );

    // HTML5 abrupt-closing empty comments (<!-->, <!--->) and --!> close properly before live tags
    expect(
      normalizeRootPrerenderHtml(
        '<!--><link rel="canonical" href="https://evil.example">',
        'https://site.example'
      )
    ).toBe('<!--><link rel="canonical" href="https://site.example/">');
    expect(
      normalizeRootPrerenderHtml(
        '<!---><link rel="canonical" href="https://evil.example">',
        'https://site.example'
      )
    ).toBe('<!---><link rel="canonical" href="https://site.example/">');
    expect(
      normalizeRootPrerenderHtml(
        '<!-- note --!><link rel="canonical" href="https://evil.example">',
        'https://site.example'
      )
    ).toBe('<!-- note --!><link rel="canonical" href="https://site.example/">');

    // Unclosed comment runs to EOF
    const unclosedComment = '<!-- <link rel="canonical" href="https://evil.example">';
    expect(normalizeRootPrerenderHtml(unclosedComment, 'https://site.example')).toBe(
      unclosedComment
    );

    // Tags inside <script>, <style>, <textarea>, and other tag attributes are never rewritten
    const embeddedNonLive = [
      '<script>const a = \'<link rel="canonical" href="https://evil.example">\'; /* </script\u00a0> */</script>',
      '<script><!-- <script></script> --> const b = \'<link rel="canonical" href="https://evil.example">\';</script>',
      '<style>/* <link rel="canonical" href="https://evil.example"> */</style>',
      '<textarea><meta property="og:url" content="https://evil.example"></textarea>',
      '<div data-tpl=\'<link rel="canonical" href="https://evil.example">\'></div>',
    ].join('');
    expect(
      normalizeRootPrerenderHtml(
        `${embeddedNonLive}<link rel="canonical" href="https://evil.example">`,
        'https://site.example'
      )
    ).toBe(`${embeddedNonLive}<link rel="canonical" href="https://site.example/">`);
  });

  it('matches Chromium HTML5 tokenizer on Astra W3-126 PoCs (script <!-->/<!--->, DOCTYPE quotes, and unclosed end-tag attrs)', () => {
    // Astra W3-126 P1-1 PoCs: HTML5 13.2.5.19-23 transitions <!-- directly to escaped-dash-dash;
    // immediate '>' or '->' returns to script data state (mode 0), so inner </script> closes the script
    // and Chromium parses the trailing <link> as a live tag (verified via Playwright Chromium).
    for (const opener of ['<!-->', '<!--->']) {
      const html =
        `<script>${opener}<script></script>` +
        `<link rel="canonical" href="https://old.test/"></script>`;
      expect(normalizeRootPrerenderHtml(html, 'https://new.test/')).toBe(
        `<script>${opener}<script></script><link rel="canonical" href="https://new.test/"></script>`
      );
    }

    // By contrast, non-abrupt <!-- and <!--- followed by <script> stay in escaped -> double-escaped
    // state (matching Chromium), so the trailing <link> remains inert script text.
    for (const opener of ['<!-- ', '<!--x', '<!---x']) {
      const html =
        `<script>${opener}<script></script>` +
        `<link rel="canonical" href="https://old.test/"></script>`;
      expect(normalizeRootPrerenderHtml(html, 'https://new.test/')).toBe(html);
    }

    // Astra W3-126 P1-2 PoC: HTML5 13.2.5.58-65 exits DOCTYPE immediately on '>' even inside
    // quoted PUBLIC/SYSTEM identifiers (unlike XML), so the following <link> is live in Chromium.
    const doctypeSystemGt =
      `<!DOCTYPE html SYSTEM "x> <link rel='canonical' href='https://old.test/'> y">`;
    expect(normalizeRootPrerenderHtml(doctypeSystemGt, 'https://new.test/')).toBe(
      `<!DOCTYPE html SYSTEM "x> <link rel='canonical' href="https://new.test/"> y">`
    );

    const doctypePublicGt =
      `<!DOCTYPE html PUBLIC "x> <link rel='canonical' href='https://old.test/'>" "y">`;
    expect(normalizeRootPrerenderHtml(doctypePublicGt, 'https://new.test/')).toBe(
      `<!DOCTYPE html PUBLIC "x> <link rel='canonical' href="https://new.test/">" "y">`
    );

    // Unclosed DOCTYPE (no '>') still consumes to EOF without rewriting trailing tags.
    const unclosedDoctype = `<!DOCTYPE html SYSTEM "x <link rel='canonical' href='https://old.test/'>`;
    expect(normalizeRootPrerenderHtml(unclosedDoctype, 'https://new.test/')).toBe(unclosedDoctype);

    // Genuine Chromium parity fix: </script or </style with an unclosed attribute quote consumes
    // to EOF in tag/attribute state rather than backtracking to match a later closing tag.
    for (const unclosedEndAttr of [
      `<script>var x = "</script title='x>";</script><link rel="canonical" href="https://old.test/">`,
      `<script><!-- var x = "</script title='x>";</script><link rel="canonical" href="https://old.test/">`,
      `<style>/* </style title='x> */</style><link rel="canonical" href="https://old.test/">`,
    ]) {
      expect(normalizeRootPrerenderHtml(unclosedEndAttr, 'https://new.test/')).toBe(
        unclosedEndAttr
      );
    }
  });

  it('rejects HTML-in-CSV soft-200 fragments, schema header mismatches, non-HTML sitemap targets, and body canonicals', async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'web3-geo-audit-edge-'));
    await seedValidDist(tempRoot);

    // 1. HTML fragment without <!doctype html> in CSV
    const fragmentCsv = '<div>404 Not Found</div>\r\n<p>Soft 200 HTML fragment</p>\r\n';
    await writeFile(path.join(tempRoot, 'data', 'web3-curriculum-index.csv'), fragmentCsv, 'utf8');

    // 2. Valid RFC-4180 CSV with mismatched schema.fields header (bytes/hash/row_count all match)
    const wrongHeaderCsv = 'wrong_col\r\n1\r\n';
    await writeFile(
      path.join(tempRoot, 'data', 'eip712-phishing-vectors.csv'),
      wrongHeaderCsv,
      'utf8'
    );
    const dp = JSON.parse(await readFile(path.join(tempRoot, 'data', 'datapackage.json'), 'utf8'));
    dp.resources[3] = {
      path: 'eip712-phishing-vectors.csv',
      format: 'csv',
      bytes: Buffer.byteLength(wrongHeaderCsv),
      hash: `sha256:${sha256(wrongHeaderCsv)}`,
      row_count: 1,
      schema: { fields: [{ name: 'vector_id', type: 'string' }] },
    };
    await writeFile(path.join(tempRoot, 'data', 'datapackage.json'), JSON.stringify(dp), 'utf8');

    // 3. HTML comment + tag in secondary CSV, and RFC-4180-valid mid-CSV HTML fragment in data row
    const commentHtmlCsv = '<!-- edge fallback -->\r\n<section>err</section>\r\n';
    await writeFile(path.join(tempRoot, 'data', 'extra.csv'), commentHtmlCsv, 'utf8');
    await writeFile(
      path.join(tempRoot, 'data', 'cell-html.csv'),
      'id,title\r\n1,<div>SPA</div>\r\n',
      'utf8'
    );

    // 4. Canonical placed inside <body> instead of <head>, and /zh canonical pushed past 64 KB
    await writeFile(
      path.join(tempRoot, 'en', 'index.html'),
      `<!doctype html><html><head><title>Test</title></head><body><link rel="canonical" href="${SITE_BASE}/en"><p>${WORDS_90}</p></body></html>`,
      'utf8'
    );
    await writeFile(
      path.join(tempRoot, 'zh', 'index.html'),
      makePageHtml({
        canonical: `${SITE_BASE}/zh`,
        headPadding: '<!-- ' + 'x'.repeat(70000) + ' -->',
      }),
      'utf8'
    );

    // 5. Explicit AI crawler groups missing despite wildcard Allow + Sitemap
    await writeFile(
      path.join(tempRoot, 'robots.txt'),
      `User-agent: *\nAllow: /\n\nSitemap: ${SITE_BASE}/sitemap.xml\n`,
      'utf8'
    );

    // 6. Empty #root SPA shell even when sibling footer has >= 80 words, plus dataset row count mismatch
    await writeFile(
      path.join(tempRoot, 'index.html'),
      `<!doctype html><html><head><link rel="canonical" href="${SITE_BASE}/"></head><body><div id="root"></div><footer>${WORDS_90}</footer></body></html>`,
      'utf8'
    );
    await writeFile(
      path.join(tempRoot, 'data', 'eip712-phishing-vectors.html'),
      makeDatasetHtml('eip712-phishing-vectors', `${SITE_BASE}/data/eip712-phishing-vectors.html`, [
        'v1',
        'v2',
      ]),
      'utf8'
    );

    // 7. Valid Markdown llms.txt pointing to missing local target
    await writeFile(
      path.join(tempRoot, 'llms.txt'),
      `# Web3 AI Index\n\n- Broken: ${SITE_BASE}/missing-llms-target\n`,
      'utf8'
    );

    // 8. Non-HTML CSV target in sitemap.xml
    await writeFile(
      path.join(tempRoot, 'sitemap.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE_BASE}/data/eip712-phishing-vectors.csv</loc></url>\n</urlset>\n`,
      'utf8'
    );

    const report = auditAiCrawlerGeo({
      distDir: tempRoot,
      siteBaseUrl: SITE_BASE,
      routes: SAMPLE_ROUTES,
    });
    expect(report.ok).toBe(false);
    const byId = new Map(report.checks.map((c) => [c.id, c]));
    expect(byId.get('check-1-robots').ok).toBe(false);
    expect(byId.get('check-1-robots').errors.join('\n')).toMatch(
      /Missing explicit User-agent group/i
    );
    expect(byId.get('check-3-first-byte-html').ok).toBe(false);
    expect(byId.get('check-3-first-byte-html').errors.join('\n')).toMatch(/Empty SPA shell/i);
    expect(byId.get('check-3-first-byte-html').errors.join('\n')).toMatch(
      /<tbody> rows, expected 1/i
    );
    expect(byId.get('check-4-canonical').ok).toBe(false);
    expect(byId.get('check-4-canonical').errors.join('\n')).toMatch(/<head>/i);
    expect(byId.get('check-4-canonical').errors.join('\n')).toMatch(
      /past first 64 KB|outside first 65,536/i
    );
    expect(byId.get('check-6-llms-txt').ok).toBe(false);
    expect(byId.get('check-6-llms-txt').errors.join('\n')).toMatch(/missing or empty local path/i);
    expect(byId.get('check-7-datasets').ok).toBe(false);
    expect(byId.get('check-7-datasets').errors.join('\n')).toMatch(/CSV header mismatch/i);
    expect(byId.get('check-7-datasets').errors.join('\n')).toContain(
      'cell-html.csv contains HTML markup fragment'
    );
    expect(byId.get('check-8-sitemap').ok).toBe(false);
    expect(byId.get('check-8-sitemap').errors.join('\n')).toMatch(/HTML file/i);
  });

  it('passes all 7 offline Dec-2026 GEO checks on a valid dist fixture', async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'web3-geo-audit-ok-'));
    await seedValidDist(tempRoot);

    const report = auditAiCrawlerGeo({
      distDir: tempRoot,
      siteBaseUrl: SITE_BASE,
      routes: SAMPLE_ROUTES,
    });
    expect(report.ok).toBe(true);
    expect(report.checks).toHaveLength(7);
    expect(report.checks.every((c) => c.ok)).toBe(true);
  });

  it('fails each offline Dec-2026 GEO check when its corresponding defect is injected', async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'web3-geo-audit-bad-'));
    await seedValidDist(tempRoot);

    // Inject defect into Check 1 (implicit robots + Disallow: /)
    await writeFile(path.join(tempRoot, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
    // Inject defect into Check 3 (empty SPA shell + dataset HTML table missing row)
    await writeFile(
      path.join(tempRoot, 'en', 'index.html'),
      '<html><head><link rel="canonical" href="https://bhbtc.xyz/en"></head><body><div id="root"></div></body></html>',
      'utf8'
    );
    await writeFile(
      path.join(tempRoot, 'data', 'eip712-phishing-vectors.html'),
      makeDatasetHtml(
        'eip712-phishing-vectors',
        `${SITE_BASE}/data/eip712-phishing-vectors.html`,
        []
      ),
      'utf8'
    );
    // Inject defect into Check 4 (duplicate canonical + preview host) & Check 5 (noindex)
    await writeFile(
      path.join(tempRoot, 'index.html'),
      makePageHtml({
        canonical: 'https://demo.pages.dev/',
        metaRobots: '<meta name="robots" content="noindex, nofollow" />',
      }),
      'utf8'
    );
    await writeFile(
      path.join(tempRoot, 'zh', 'index.html'),
      makePageHtml({
        canonical: `${SITE_BASE}/en`,
        headPadding: '<!-- ' + 'x'.repeat(70000) + ' -->',
      }),
      'utf8'
    );
    // Inject defect into Check 6 (llms.txt soft-200 HTML)
    await writeFile(path.join(tempRoot, 'llms.txt'), '<!doctype html><html></html>', 'utf8');
    // Inject defect into Check 7 (soft-200 HTML JSON + mismatched CSV hash)
    await writeFile(
      path.join(tempRoot, 'data', 'web3-curriculum-index.json'),
      '<!doctype html><html></html>',
      'utf8'
    );
    // Inject defect into Check 8 (unlinked URL and non-HTML JSON target in sitemap)
    await writeFile(
      path.join(tempRoot, 'sitemap.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE_BASE}/missing-route</loc></url>\n  <url><loc>${SITE_BASE}/data/web3-curriculum-index.json</loc></url>\n</urlset>\n`,
      'utf8'
    );

    const report = auditAiCrawlerGeo({
      distDir: tempRoot,
      siteBaseUrl: SITE_BASE,
      routes: SAMPLE_ROUTES,
    });
    expect(report.ok).toBe(false);
    for (const check of report.checks) {
      expect(check.ok, `Expected ${check.id} to fail`).toBe(false);
    }
  });
});
