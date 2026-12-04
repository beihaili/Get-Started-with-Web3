#!/usr/bin/env node

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pangu } from 'pangu';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Pure Unicode Private Use Area token encoding so pangu never treats
// placeholders as Latin/ASCII words and never inserts spaces around them.
const PUA_START = '\uE000';
const PUA_END = '\uE001';
const PUA_DIGITS = [
  '\uE010',
  '\uE011',
  '\uE012',
  '\uE013',
  '\uE014',
  '\uE015',
  '\uE016',
  '\uE017',
  '\uE018',
  '\uE019',
  '\uE01A',
  '\uE01B',
  '\uE01C',
  '\uE01D',
  '\uE01E',
  '\uE01F',
];

function makeToken(index) {
  const hex = index.toString(16);
  let encoded = '';
  for (let i = 0; i < hex.length; i += 1) {
    encoded += PUA_DIGITS[parseInt(hex[i], 16)];
  }
  return `${PUA_START}${encoded}${PUA_END}`;
}

function maskWith(text, pattern, placeholders) {
  return text.replace(pattern, (match) => {
    const token = makeToken(placeholders.length);
    placeholders.push(match);
    return token;
  });
}

function restoreTokens(text, placeholders) {
  let result = text;
  // Restore in reverse order so nested placeholders unpack cleanly.
  for (let i = placeholders.length - 1; i >= 0; i -= 1) {
    result = result.replaceAll(makeToken(i), placeholders[i]);
  }
  return result;
}

/**
 * Formats inline Markdown prose with pangu while keeping inline code, HTML,
 * link/image targets, bare URLs, and emphasis/strikethrough delimiters intact.
 */
function formatInlineProse(line) {
  if (!line || !line.trim()) {
    return line;
  }

  const placeholders = [];
  let masked = line;

  // 1. Protect inline code spans (multi-backtick and single-backtick)
  masked = maskWith(masked, /(`+)(?!`)(?:[^`\n]|(?!\1)`+)+?\1(?!`)/g, placeholders);

  // 2. Protect HTML comments and HTML tags
  masked = maskWith(masked, /<!--[^-\n]*(?:-(?!->)[^-\n]*)*-->/g, placeholders);
  masked = maskWith(masked, /<\/?[a-zA-Z][^>\n]*>/g, placeholders);

  // 3. Protect Markdown link/image destinations (supporting 1-level nested parens)
  masked = maskWith(masked, /\]\((?:[^()\n]|\([^()\n]*\))*\)/g, placeholders);

  // 4. Protect reference link labels `[text][ref]`
  masked = maskWith(masked, /\]\[[^\]\n]+\]/g, placeholders);

  // 5. Protect autolinks and bare URLs
  masked = maskWith(masked, /<https?:\/\/[^>\s]+>/g, placeholders);
  masked = maskWith(
    masked,
    /https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*/g,
    placeholders
  );

  // 6. Protect emphasis & strikethrough spans while formatting their inner prose
  //    Order matters: triple asterisk -> double asterisk -> strikethrough -> single asterisk.
  const emphasisPatterns = [
    { marker: '***', regex: /\*\*\*([^\s*](?:(?:(?!\*\*\*)[^\n])*?[^\s*])?)\*\*\*/g },
    { marker: '**', regex: /(?<!\*)\*\*([^\s*](?:(?:(?!\*\*)[^\n])*?[^\s*])?)\*\*(?!\*)/g },
    { marker: '~~', regex: /~~([^\s~](?:(?:(?!~~)[^\n])*?[^\s~])?)~~/g },
    { marker: '*', regex: /(?<!\*)\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g },
  ];

  for (const { marker, regex } of emphasisPatterns) {
    masked = masked.replace(regex, (_match, inner) => {
      const formattedInner = pangu.spacingText(inner).trim();
      const token = makeToken(placeholders.length);
      placeholders.push(`${marker}${formattedInner}${marker}`);
      return token;
    });
  }

  // 7. Apply pangu spacing to remaining prose outside protected spans
  const formatted = pangu.spacingText(masked);

  return restoreTokens(formatted, placeholders);
}

function formatLine(line) {
  // Keep reference link definitions untouched: `[id]: https://...`
  if (/^\s*\[[^\]\n]+\]:\s+\S+/.test(line)) {
    return line;
  }

  // Preserve leading Markdown block prefixes (blockquote, headings, list markers, task lists)
  const prefixMatch = line.match(
    /^(\s*(?:>+\s*)*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?)(.*)$/
  );
  if (!prefixMatch) {
    return formatInlineProse(line);
  }

  const [, prefix, rest] = prefixMatch;
  return `${prefix}${formatInlineProse(rest)}`;
}

/**
 * 在严格保护围栏代码块、YAML frontmatter、行内代码、HTML 标签、链接目标、裸 URL
 * 以及加粗/斜体/删除线边界的前提下，执行盘古中英文间距格式化。
 */
export function formatMarkdownContent(content) {
  const raw = String(content || '');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceQuoteDepth = 0;
  let inFrontmatter = false;
  let inHtmlComment = false;

  const countQuoteDepth = (prefix) => (prefix.match(/>/g) || []).length;

  const output = lines.map((line, idx) => {
    // Handle YAML frontmatter at top of file
    if (idx === 0 && line.trim() === '---') {
      inFrontmatter = true;
      return line;
    }
    if (inFrontmatter) {
      if (line.trim() === '---' || line.trim() === '...') {
        inFrontmatter = false;
      }
      return line;
    }

    // If we were inside a blockquoted code fence and the line exits the blockquote, close the fence
    if (inFence && fenceQuoteDepth > 0) {
      const leadingQuotes = line.match(/^(\s*(?:>\s*)*)/)?.[1] || '';
      if (countQuoteDepth(leadingQuotes) < fenceQuoteDepth) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        fenceQuoteDepth = 0;
      }
    }

    // Handle fenced code blocks (including indented fences inside lists and blockquotes)
    const fenceMatch = line.match(/^(\s*(?:>\s*)*)(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const containerPrefix = fenceMatch[1];
      const marker = fenceMatch[2];
      const trailing = fenceMatch[3];
      const quoteDepth = countQuoteDepth(containerPrefix);

      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        fenceQuoteDepth = quoteDepth;
        return line;
      }
      if (
        quoteDepth === fenceQuoteDepth &&
        marker[0] === fenceChar &&
        marker.length >= fenceLen &&
        trailing.trim() === ''
      ) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        fenceQuoteDepth = 0;
        return line;
      }
    }

    if (inFence) {
      return line;
    }

    // Handle multi-line HTML comments
    if (inHtmlComment) {
      if (line.includes('-->')) {
        inHtmlComment = false;
      }
      return line;
    }
    if (line.includes('<!--') && !line.includes('-->')) {
      inHtmlComment = true;
      return line;
    }

    return formatLine(line);
  });

  return output.join(eol);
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
      if (
        !['node_modules', '.git', 'dist', '_book', '.cache', 'public', '.worktrees'].includes(
          entry.name
        )
      ) {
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
