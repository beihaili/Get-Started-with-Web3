import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const DEFAULT_SW_CACHE_VERSION = 'web3-starter-dev';

const CACHE_VERSION_DECLARATION = `const CACHE_VERSION = '${DEFAULT_SW_CACHE_VERSION}';`;
const SAFE_VERSION_PATTERN = /^[a-zA-Z0-9._-]+$/;
const SHELL_ASSET_PATHS = ['index.html', 'sw.js', 'favicon.svg', 'logo-192.png'];

function hashContent(content) {
  return createHash('sha256').update(content).digest('hex');
}

function walkFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

export function collectSwAssetDigests(outDirPath, { swSource } = {}) {
  const digests = [];

  for (const relativePath of SHELL_ASSET_PATHS) {
    if (relativePath === 'sw.js' && typeof swSource === 'string') {
      digests.push(`${relativePath}:${hashContent(swSource)}`);
      continue;
    }
    const filePath = path.join(outDirPath, relativePath);
    if (existsSync(filePath)) {
      digests.push(`${relativePath}:${hashContent(readFileSync(filePath))}`);
    }
  }

  const contentDir = path.join(outDirPath, 'content');
  const contentFiles = walkFiles(contentDir).sort();
  for (const filePath of contentFiles) {
    const relativePath = path.relative(outDirPath, filePath).split(path.sep).join('/');
    digests.push(`${relativePath}:${hashContent(readFileSync(filePath))}`);
  }

  return digests.sort();
}

export function createSwCacheVersion({
  explicitVersion = process.env.SW_CACHE_VERSION,
  bundleKeys = [],
  assetDigests = [],
  packageVersion = process.env.npm_package_version || '1.0.0',
} = {}) {
  const normalizedExplicit = typeof explicitVersion === 'string' ? explicitVersion.trim() : '';
  if (normalizedExplicit) {
    if (!SAFE_VERSION_PATTERN.test(normalizedExplicit)) {
      throw new Error(`Invalid SW cache version: ${normalizedExplicit}`);
    }
    return normalizedExplicit;
  }

  const hash = createHash('sha256')
    .update(String(packageVersion))
    .update('\n')
    .update([...bundleKeys].sort().join('\n'))
    .update('\n')
    .update([...assetDigests].sort().join('\n'))
    .digest('hex')
    .slice(0, 10);

  return `web3-starter-${hash}`;
}

export function injectSwCacheVersion(swSource, version) {
  if (typeof swSource !== 'string' || !swSource.includes(CACHE_VERSION_DECLARATION)) {
    throw new Error(`Service Worker source is missing "${CACHE_VERSION_DECLARATION}"`);
  }
  if (typeof version !== 'string' || !SAFE_VERSION_PATTERN.test(version)) {
    throw new Error(`Invalid SW cache version: ${version}`);
  }
  return swSource.replace(CACHE_VERSION_DECLARATION, `const CACHE_VERSION = '${version}';`);
}

export function createSwVersionPlugin() {
  let outDir = 'dist';
  let rootDir = process.cwd();
  let bundleKeys = [];

  return {
    name: 'inject-sw-cache-version',
    apply: 'build',
    configResolved(config) {
      rootDir = config.root || process.cwd();
      outDir = config.build?.outDir || 'dist';
    },
    generateBundle(_options, bundle) {
      bundleKeys = Object.keys(bundle);
    },
    closeBundle() {
      const outDirPath = path.resolve(rootDir, outDir);
      const swPath = path.join(outDirPath, 'sw.js');
      if (!existsSync(swPath)) {
        return;
      }
      const source = readFileSync(swPath, 'utf8');
      const assetDigests = collectSwAssetDigests(outDirPath, { swSource: source });
      const version = createSwCacheVersion({ bundleKeys, assetDigests });
      writeFileSync(swPath, injectSwCacheVersion(source, version), 'utf8');
    },
  };
}
