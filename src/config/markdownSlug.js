/**
 * GitHub-compatible heading slugifier (matching github-slugger / GitHub.com anchors)
 * shared by MarkdownRenderer and Node validation scripts.
 * Kept pure (Layer 0, zero DOM/React dependencies).
 */
export function slugifyHeading(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s\-_]/gu, '')
    .replace(/\s/g, '-');
}

/**
 * Creates a per-document slugger matching GitHub's duplicate-heading suffix rules
 * (`foo`, `foo-1`, `foo-2`, ...).
 */
export function createHeadingSlugger() {
  const counts = new Map();

  return (text) => {
    const base = slugifyHeading(text);
    if (!base) {
      return '';
    }

    const seen = counts.get(base) || 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen}`;
  };
}
