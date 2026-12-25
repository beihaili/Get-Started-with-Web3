---
name: verify-web3-course
description: Run end-to-end verification checks for Get-Started-with-Web3 covering protocol decoders, Markdown XSS boundaries, Service Worker cache safety, AI/MCP entrypoints, lint, and production Vite build.
---

# Verify Get-Started-with-Web3

Use this skill after modifying decoders, Markdown rendering, Service Worker caching, AI artifacts, MCP tools, routes, i18n, or course content.

## Core Gate Sequence

```bash
export PATH="/Users/beihai/.nvm/versions/node/v22.21.1/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
npm test && npm run lint && npm run ai:verify && npm run mcp:dogfood && npx vite build
```

Note: `npm run build` additionally runs `prebuild` (`sync-content`, `ai:index`, `ai:publish`) and `postbuild` (`generate-og-images`, `generate-sitemap`, `prerender`). Run `npm run ai:index && npm run ai:publish && npm run ai:verify` whenever `courseData.js` or `glossaryData.js` changes.

## High-Risk Invariants to Double-Check

1. **Offline protocol decoders (`src/utils/protocolDecoder.js`)**:
   - Pure JS SHA-256 matches Node `crypto.createHash('sha256')` across 0B, 54/55/56B, 63/64/65B, 119/128B, and UTF-8 payloads.
   - Base58Check rejects invalid lengths/checksums and handles leading `1` zero bytes (`1111111111111111111114oLvT2`, `1111BZGNBbNxdLrWBpionkFqYpL5ydEne`).
   - Bech32 / Bech32m enforces BIP-173/350 HRPs (`bc`/`tb`/`bcrt`), no mixed case, witness v0 = 20/32B Bech32, v1 = 32B Bech32m, v <= 16, and strict zero padding (`< 5` bits).
   - `P2MS` verifies `1 <= M <= N <= 16`, exact pubkey count, and 33/65-byte pubkey pushes.
   - `bytesToPrintableAscii` masks all `/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u` spoofing codepoints while preserving legitimate emoji/CJK.
   - `NON_CANONICAL_ABI_WORD` flags dirty padding only on `address`/`bool`/`uint8`, never valid full-width `uint256`.
2. **Markdown XSS boundary (`src/features/content/components/MarkdownRenderer.jsx`)**:
   - Blocks `./` + control/format/bidi/tag-char scheme bypasses (`javascript:`, `vbscript:`, `data:`), entity-encoded schemes (with or without semicolons), and ambiguous `./mailto:` links while preserving genuine `mailto:`, `https://`, `#anchor`, and relative lesson paths.
   - Uses `Object.hasOwn(imageMetadata, metadataKey)` to avoid prototype lookups.
3. **Service Worker (`public/sw.js`)**:
   - Rejects URLs with userinfo (`url.username || url.password`), 200 HTML/XHTML fallbacks under `/content/`, and RFC 9111 `no-store` directives (case-insensitive, stripped of quoted strings so `ext="no-store"` and `x-no-store` do not false-positive).
4. **Read-only MCP Server (`scripts/web3-mcp-server.mjs`)**:
   - Strict read-only annotations, `x402.enabled: false`, bounded input schemas (`max(524288)` hex, `max(256)` address), and safe path resolution rejecting `..` / null bytes / `__proto__`.
5. **Tailwind v4 & static secret boundary**:
   - Keep `@import 'tailwindcss';`, `@config '../tailwind.config.js';`, and `@custom-variant dark` in `src/index.css`.
   - Never inject `VITE_GEMINI_API_KEY` into static builds.
