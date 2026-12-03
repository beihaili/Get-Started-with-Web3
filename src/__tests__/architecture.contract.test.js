// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COURSE_DATA } from '../config/courseData.js';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_CATEGORY_LABELS,
  GLOSSARY_DATA,
} from '../config/glossaryData.js';
import {
  DYNAMIC_ROUTES,
  STATIC_ROUTES,
  buildSitemapUrls,
  getPrerenderRoutes,
  resolveRouteI18nSections,
} from '../config/routeManifest.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');

function walkFiles(dir, extensions = ['.js', '.jsx', '.mjs']) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (['node_modules', 'dist', '.git', '.worktrees', 'public', 'archive'].includes(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }

  return files;
}

function isTestFile(filePath) {
  return (
    filePath.includes(`${path.sep}__tests__${path.sep}`) ||
    filePath.endsWith('.test.js') ||
    filePath.endsWith('.test.jsx') ||
    filePath.includes(`${path.sep}src${path.sep}test${path.sep}`)
  );
}

function resolveRelativeImport(fromFile, specifier) {
  if (!specifier.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${base}.json`,
    path.join(base, 'index.js'),
    path.join(base, 'index.jsx'),
    path.join(base, 'index.mjs'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  return null;
}

function extractRelativeImports(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const importPattern =
    /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g;
  const targets = [];

  for (const match of source.matchAll(importPattern)) {
    const resolved = resolveRelativeImport(filePath, match[1]);
    if (resolved) {
      targets.push(path.relative(projectRoot, resolved).split(path.sep).join('/'));
    }
  }

  return targets;
}

function getSrcLayer(relPath) {
  if (relPath.startsWith('src/config/')) return 0;
  if (
    relPath.startsWith('src/utils/') ||
    relPath.startsWith('src/hooks/') ||
    relPath.startsWith('src/i18n/')
  ) {
    return 1;
  }
  if (relPath.startsWith('src/store/')) return 2;
  if (relPath.startsWith('src/components/') || relPath.startsWith('src/features/')) return 3;
  if (relPath.startsWith('src/pages/')) return 4;
  if (relPath.startsWith('src/routes/') || relPath === 'src/App.jsx' || relPath === 'src/main.jsx') {
    return 5;
  }
  return -1;
}

function flattenJsonKeys(obj, prefix = '') {
  const keys = [];
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...flattenJsonKeys(value, nextKey));
    } else {
      keys.push(nextKey);
    }
  }
  return keys.sort();
}

describe('Architecture Contract Suite', () => {
  const prodFiles = [
    ...walkFiles(path.join(projectRoot, 'src')),
    ...walkFiles(path.join(projectRoot, 'scripts')),
    ...walkFiles(path.join(projectRoot, 'server')),
    ...walkFiles(path.join(projectRoot, 'api')),
  ].filter((file) => !isTestFile(file));

  const importGraph = new Map(
    prodFiles.map((file) => [
      path.relative(projectRoot, file).split(path.sep).join('/'),
      extractRelativeImports(file),
    ])
  );

  it('maintains an acyclic dependency graph across src, scripts, server, and api', () => {
    const cycles = [];
    const visited = new Set();
    const activeStack = new Set();

    function dfs(node, trail) {
      visited.add(node);
      activeStack.add(node);

      for (const dep of importGraph.get(node) || []) {
        if (!importGraph.has(dep)) continue;
        if (!visited.has(dep)) {
          dfs(dep, [...trail, dep]);
        } else if (activeStack.has(dep)) {
          const cycleStart = trail.indexOf(dep);
          cycles.push([...trail.slice(cycleStart), dep].join(' -> '));
        }
      }

      activeStack.delete(node);
    }

    for (const node of importGraph.keys()) {
      if (!visited.has(node)) {
        dfs(node, [node]);
      }
    }

    expect(cycles).toEqual([]);
  });

  it('enforces unidirectional layering inside src/', () => {
    const allowedCrossLayerDataImports = new Set([
      'src/store/useUserStore.js -> src/features/badges/badgeData.js',
    ]);
    const violations = [];

    for (const [fromFile, targets] of importGraph.entries()) {
      if (!fromFile.startsWith('src/')) continue;
      const fromLayer = getSrcLayer(fromFile);

      for (const toFile of targets) {
        if (!toFile.startsWith('src/') || toFile.endsWith('.json')) continue;
        const toLayer = getSrcLayer(toFile);
        const edge = `${fromFile} -> ${toFile}`;

        if (fromLayer !== -1 && toLayer !== -1 && toLayer > fromLayer) {
          if (!allowedCrossLayerDataImports.has(edge)) {
            violations.push(`${edge} (Layer ${fromLayer} -> Layer ${toLayer})`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('prevents orphan dead modules from accumulating in src/', () => {
    const referencedFiles = new Set();
    for (const targets of importGraph.values()) {
      targets.forEach((target) => referencedFiles.add(target));
    }

    const srcNonEntryFiles = [...importGraph.keys()].filter(
      (file) => file.startsWith('src/') && file !== 'src/main.jsx'
    );
    const orphans = srcNonEntryFiles.filter((file) => !referencedFiles.has(file));

    expect(orphans).toEqual([]);
  });

  it('keeps router components, i18n sections, sitemap, and prerender synchronized with routeManifest', () => {
    const routerSource = fs.readFileSync(path.join(projectRoot, 'src/routes/index.jsx'), 'utf8');
    const namespaceSource = fs.readFileSync(
      path.join(projectRoot, 'src/i18n/namespaceLoaders.js'),
      'utf8'
    );
    const sitemapUrls = buildSitemapUrls(COURSE_DATA, 'https://bhbtc.xyz');
    const prerenderRoutes = getPrerenderRoutes(COURSE_DATA);

    expect(namespaceSource).toContain("'error'");

    for (const route of [...STATIC_ROUTES, ...DYNAMIC_ROUTES]) {
      expect(routerSource).toContain(`${route.id}: lazy(`);
      const samplePath =
        route.id === 'reader' ? '/zh/learn/module-1/1-1' : `/zh/${route.path}`.replace(/\/$/, '');
      expect(resolveRouteI18nSections(samplePath)).toEqual(route.i18nSections);
    }

    for (const route of STATIC_ROUTES) {
      const zhPath = route.path ? `/zh/${route.path}` : '/zh';
      expect(prerenderRoutes).toContain(zhPath);
      expect(sitemapUrls).toContain(`https://bhbtc.xyz${zhPath}`);
    }
  });

  it('guarantees 100% locale file and translation key parity between en and zh', () => {
    const enDir = path.join(projectRoot, 'src/i18n/locales/en');
    const zhDir = path.join(projectRoot, 'src/i18n/locales/zh');
    const enFiles = fs.readdirSync(enDir).filter((name) => name.endsWith('.json')).sort();
    const zhFiles = fs.readdirSync(zhDir).filter((name) => name.endsWith('.json')).sort();

    expect(enFiles).toEqual(zhFiles);

    const mismatches = [];
    for (const fileName of enFiles) {
      const enJson = JSON.parse(fs.readFileSync(path.join(enDir, fileName), 'utf8'));
      const zhJson = JSON.parse(fs.readFileSync(path.join(zhDir, fileName), 'utf8'));
      const enKeys = flattenJsonKeys(enJson);
      const zhKeys = flattenJsonKeys(zhJson);

      if (JSON.stringify(enKeys) !== JSON.stringify(zhKeys)) {
        mismatches.push({
          fileName,
          missingInZh: enKeys.filter((k) => !zhKeys.includes(k)),
          missingInEn: zhKeys.filter((k) => !enKeys.includes(k)),
        });
      }
    }

    expect(mismatches).toEqual([]);
  });

  it('forbids fragile regex parsing of courseData.js in build scripts and stale github.io domain leaks', () => {
    const scriptFiles = walkFiles(path.join(projectRoot, 'scripts'), ['.mjs']);
    const regexParsedCourseData = scriptFiles
      .filter((file) => {
        const text = fs.readFileSync(file, 'utf8');
        return (
          /join\([^)]*courseData\.js['"]\)/.test(text) ||
          text.includes("match(/id:\\s*'(module-\\d+)'/)")
        );
      })
      .map((file) => path.relative(projectRoot, file));

    expect(regexParsedCourseData).toEqual([]);

    const runtimeCheckTargets = [
      ...prodFiles,
      path.join(projectRoot, 'index.html'),
      path.join(projectRoot, 'public/404.html'),
      path.join(projectRoot, 'public/sw.js'),
    ];
    const staleDomainHits = runtimeCheckTargets
      .filter((file) => fs.readFileSync(file, 'utf8').includes('beihaili.github.io'))
      .map((file) => path.relative(projectRoot, file));

    expect(staleDomainHits).toEqual([]);
  });

  it('enforces bilingual domain metadata completeness and prevents duplicate root assets or dead detector deps', () => {
    for (const module of COURSE_DATA) {
      expect(module.title?.trim().length).toBeGreaterThan(0);
      expect(module.titleEn?.trim().length).toBeGreaterThan(0);
      for (const lesson of module.lessons) {
        expect(lesson.title?.trim().length).toBeGreaterThan(0);
        expect(lesson.titleEn?.trim().length).toBeGreaterThan(0);
      }
    }

    for (const category of GLOSSARY_CATEGORIES) {
      expect(GLOSSARY_CATEGORY_LABELS[category]?.zh).toBe(category);
      expect(GLOSSARY_CATEGORY_LABELS[category]?.en?.trim().length).toBeGreaterThan(0);
    }

    for (const entry of GLOSSARY_DATA) {
      expect(entry.definition?.trim().length).toBeGreaterThan(0);
      expect(entry.definitionEn?.trim().length).toBeGreaterThan(0);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    expect(pkg.dependencies).not.toHaveProperty('i18next-browser-languagedetector');
    expect(fs.existsSync(path.join(projectRoot, 'public/logo.png'))).toBe(true);
    expect(fs.existsSync(path.join(projectRoot, 'logo.png'))).toBe(false);
  });
});
