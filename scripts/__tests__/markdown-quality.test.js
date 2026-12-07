// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { createHeadingSlugger } from '../../src/config/markdownSlug.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

function collectMarkdownFiles(relDir, out = []) {
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return out;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      collectMarkdownFiles(rel, out);
    } else if (/\.(md|MD)$/.test(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

function getProseLines(raw) {
  const lines = raw.split(/\r?\n/);
  const prose = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  lines.forEach((line, idx) => {
    const fm = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fm) {
      if (!inFence) {
        inFence = true;
        fenceChar = fm[1][0];
        fenceLen = fm[1].length;
      } else if (fm[1][0] === fenceChar && fm[1].length >= fenceLen && fm[2].trim() === '') {
        inFence = false;
      }
      return;
    }
    if (!inFence) {
      prose.push({ line, lineNumber: idx + 1 });
    }
  });

  return prose;
}

function localAssetExists(fileRel, rawUrl) {
  const cleanUrl = rawUrl.trim().split(/[?#]/)[0];
  if (
    !cleanUrl ||
    /^https?:\/\//i.test(cleanUrl) ||
    cleanUrl.startsWith('data:') ||
    cleanUrl.startsWith('mailto:') ||
    cleanUrl.startsWith('#')
  ) {
    return true;
  }

  let decoded = cleanUrl;
  try {
    decoded = decodeURIComponent(cleanUrl);
  } catch {
    // keep original
  }

  const abs = path.resolve(path.dirname(path.join(ROOT, fileRel)), decoded);
  if (fs.existsSync(abs)) return true;

  if (fileRel.startsWith('en/')) {
    const zhAbs = path.resolve(path.dirname(path.join(ROOT, 'zh', fileRel.slice(3))), decoded);
    if (fs.existsSync(zhAbs)) return true;
  }

  return false;
}

const ALL_COURSE_FILES = [...collectMarkdownFiles('zh'), ...collectMarkdownFiles('en')];
const processor = unified().use(remarkParse).use(remarkGfm);

describe('course Markdown formatting & link integrity', () => {
  it('renders zero stray bold markers, unparsed badges, or broken TOC links in remark-gfm AST', () => {
    const violations = [];

    for (const fileRel of ALL_COURSE_FILES) {
      const content = fs.readFileSync(path.join(ROOT, fileRel), 'utf8');
      const tree = processor.parse(content);

      const visit = (node) => {
        if (node.type === 'text') {
          if (/\*\*/.test(node.value)) {
            violations.push(
              `[stray-bold] ${fileRel}:${node.position?.start?.line}: ${node.value.trim().slice(0, 80)}`
            );
          }
          if (/!\[[^\]]*\]\($/.test(node.value) || /!\[[^\]]*\]\([^)]+$/.test(node.value)) {
            violations.push(
              `[unparsed-image] ${fileRel}:${node.position?.start?.line}: ${node.value.trim().slice(0, 80)}`
            );
          }
          if (/\[[^\]]+\]\(#/.test(node.value)) {
            violations.push(
              `[unparsed-anchor] ${fileRel}:${node.position?.start?.line}: ${node.value.trim().slice(0, 80)}`
            );
          }
        }
        if (Array.isArray(node.children)) {
          node.children.forEach(visit);
        }
      };

      visit(tree);
    }

    expect(violations).toEqual([]);
  }, 30000);

  it('has clean shields.io badge URLs, valid headings, valid HTML attributes, and existing local images', () => {
    const violations = [];

    for (const fileRel of ALL_COURSE_FILES) {
      const content = fs.readFileSync(path.join(ROOT, fileRel), 'utf8');
      const proseLines = getProseLines(content);

      for (const { line, lineNumber } of proseLines) {
        const noCode = line.replace(/`[^`\n]+`/g, '');

        if (/^#{1,6}[^#\s]/.test(noCode)) {
          violations.push(`[heading-space] ${fileRel}:${lineNumber}: ${line.trim()}`);
        }

        if (/<[a-zA-Z][^>]*\s=\s/.test(noCode)) {
          violations.push(`[html-attr-space] ${fileRel}:${lineNumber}: ${line.trim()}`);
        }

        for (const match of noCode.matchAll(/https:\/\/img\.shields\.io\/badge\/[^)"'>]+/g)) {
          if (/\s/.test(match[0]) || /%\s+[0-9A-Fa-f]{2}/.test(match[0])) {
            violations.push(`[shields-url] ${fileRel}:${lineNumber}: ${match[0]}`);
          }
        }

        // Skip template placeholder image path check
        if (fileRel === 'zh/templates/article_template.md') continue;

        for (const match of noCode.matchAll(/!\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
          const url = match[1].replace(/\s+"[^"]*"\s*$/, '').replace(/\s+'[^']*'\s*$/, '');
          if (!localAssetExists(fileRel, url)) {
            violations.push(`[broken-md-img] ${fileRel}:${lineNumber}: ${url}`);
          }
        }

        for (const match of noCode.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
          if (!localAssetExists(fileRel, match[1])) {
            violations.push(`[broken-html-img] ${fileRel}:${lineNumber}: ${match[1]}`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  }, 30000);

  it('resolves every in-document #anchor TOC link to a real heading slug in the same file', () => {
    const violations = [];

    for (const fileRel of ALL_COURSE_FILES) {
      const content = fs.readFileSync(path.join(ROOT, fileRel), 'utf8');
      const proseLines = getProseLines(content);
      const slugger = createHeadingSlugger();
      const headingSlugs = new Set();

      for (const { line } of proseLines) {
        const hm = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
        if (hm) {
          const plain = hm[1]
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/\*([^*]+)\*/g, '$1');
          const slug = slugger(plain);
          if (slug) headingSlugs.add(slug);
        }
      }

      for (const { line, lineNumber } of proseLines) {
        const noCode = line.replace(/`[^`\n]+`/g, '');
        for (const match of noCode.matchAll(/\[([^\]\n]+)\]\(#([^)\n]+)\)/g)) {
          const rawAnchor = match[2];
          let decoded = rawAnchor;
          try {
            decoded = decodeURIComponent(rawAnchor);
          } catch {
            // keep raw
          }
          if (!headingSlugs.has(rawAnchor) && !headingSlugs.has(decoded)) {
            violations.push(`[dead-anchor] ${fileRel}:${lineNumber}: [${match[1]}](#${rawAnchor})`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  }, 30000);
});
