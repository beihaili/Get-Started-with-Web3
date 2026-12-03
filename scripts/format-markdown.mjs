#!/usr/bin/env node

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pangu } from 'pangu';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const PROTECTED_PATTERNS = [
  /```[\s\S]*?```/g,
  /~~~[\s\S]*?~~~/g,
  /`[^`\n]+`/g,
  /\]\([^)\n]+\)/g,
  /<[^>]+>/g,
];

/**
 * 在保护围栏代码块、行内代码、HTML 标签与 Markdown 链接目标的前提下执行盘古中英文间距格式化
 */
export function formatMarkdownContent(content) {
  const placeholders = [];
  let masked = String(content || '');

  for (const pattern of PROTECTED_PATTERNS) {
    masked = masked.replace(pattern, (match) => {
      const token = `\uE000PANGU_PROTECTED_${placeholders.length}\uE001`;
      placeholders.push(match);
      return token;
    });
  }

  let formatted = pangu.spacingText(masked);
  placeholders.forEach((original, index) => {
    formatted = formatted.replaceAll(`\uE000PANGU_PROTECTED_${index}\uE001`, original);
  });

  return formatted;
}

export async function formatFile(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    const formatted = formatMarkdownContent(content);

    if (content !== formatted) {
      await fs.writeFile(filePath, formatted, 'utf-8');
      return { changed: true, path: filePath };
    }

    return { changed: false, path: filePath };
  } catch (error) {
    return { error: error.message, path: filePath };
  }
}

export async function findMarkdownFiles(dir, files = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (!['node_modules', '.git', 'dist', '_book', '.cache', 'public', '.worktrees'].includes(entry.name)) {
        await findMarkdownFiles(fullPath, files);
      }
    } else if (/\.(md|MD)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

export async function main(cliFiles = process.argv.slice(2)) {
  const explicitFiles = cliFiles
    .filter((arg) => !arg.startsWith('-'))
    .map((file) => path.resolve(process.cwd(), file));

  try {
    const files =
      explicitFiles.length > 0
        ? explicitFiles
        : await findMarkdownFiles(path.join(rootDir, 'zh'));

    let changedCount = 0;
    let errorCount = 0;

    for (const file of files) {
      const result = await formatFile(file);
      const relativePath = path.relative(rootDir, result.path);

      if (result.error) {
        console.error(`  ✗ ${relativePath}: ${result.error}`);
        errorCount++;
      } else if (result.changed) {
        console.log(`  ✓ ${relativePath}`);
        changedCount++;
      }
    }

    if (explicitFiles.length === 0) {
      console.log(
        `[format-markdown] Processed ${files.length} file(s), modified ${changedCount}, errors ${errorCount}`
      );
    }

    if (errorCount > 0) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('[format-markdown] Failed:', error.message);
    process.exitCode = 1;
  }
}

if (process.argv[1] === __filename) {
  main();
}
