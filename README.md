# Get Started with Web3

[![GitHub stars](https://img.shields.io/github/stars/beihaili/Get-Started-with-Web3)](https://github.com/beihaili/Get-Started-with-Web3/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/beihaili/Get-Started-with-Web3)](https://github.com/beihaili/Get-Started-with-Web3/network/members)
[![License: MIT](https://img.shields.io/github/license/beihaili/Get-Started-with-Web3)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Deploy](https://github.com/beihaili/Get-Started-with-Web3/actions/workflows/deploy.yml/badge.svg)](https://github.com/beihaili/Get-Started-with-Web3/actions/workflows/deploy.yml)

<div align="center">
  <img src="./public/logo.png" alt="Get Started with Web3 Logo" width="900" />
</div>

<div align="center">
  <strong>An open-source, bilingual, AI-native Web3 curriculum for beginners, builders, and agents.</strong><br/>
  <em>11 modules, 62 lessons, AI Tutor, badges, SEO prerendering, a versioned REST API, llms.txt, and a read-only MCP server.</em>
</div>

<br/>

<div align="center">
  <a href="https://beihaili.github.io/Get-Started-with-Web3/">Live Site</a> &nbsp;|&nbsp;
  <a href="https://beihaili.github.io/Get-Started-with-Web3/en/articles">All Articles</a> &nbsp;|&nbsp;
  <a href="docs/api.md">API</a> &nbsp;|&nbsp;
  <a href="https://beihaili.github.io/Get-Started-with-Web3/llms.txt">llms.txt</a> &nbsp;|&nbsp;
  <a href="README.zh.md">中文说明</a> &nbsp;|&nbsp;
  <a href="https://twitter.com/bhbtc1337">Twitter</a>
</div>

---

## Why This Exists

Web3 is hard to learn because beginner tutorials, protocol docs, security warnings, and builder examples are scattered everywhere. This project turns that mess into a structured learning path that can be read by humans and queried by AI agents.

If this repo helps you learn or teach Web3, please [star the project](https://github.com/beihaili/Get-Started-with-Web3) so more learners can find it.

## Who This Is For

| Audience        | Use this project to                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| **Beginners**   | Create a wallet, make a first transaction, avoid common scams, and understand the core Web3 workflow.     |
| **Builders**    | Move from concepts to DApps, smart contracts, block explorers, Bitcoin RPC, DeFi, L2, and DAO tooling.    |
| **Researchers** | Review Bitcoin, Ethereum, DeFi, L2, DAO, bridge, and stablecoin concepts in one curriculum.               |
| **AI agents**   | Search, read, cite, and compose course context through the REST API, `llms.txt`, JSON artifacts, and MCP. |
| **Sponsors**    | Support open-source Web3 education and reach learners before they choose their default tools.             |

## Project Boundaries

This repository is a curriculum and AI-readable knowledge layer first. It will add focused labs for modern Web3 concepts, but those labs are educational examples, not a production dApp starter kit.

This project is not investment advice, token promotion, exchange onboarding, or a virtual-currency business service. Wallet, SIWE, x402, certificate, sponsor, and paid-tool materials must be clearly labeled as demos, metadata, drafts, or future plans until the relevant production systems are actually live and verified.

## What Is Inside

| Area            | Current status                                                                |
| --------------- | ----------------------------------------------------------------------------- |
| Course modules  | 11 modules                                                                    |
| Lessons         | 62 lessons in the React course map                                            |
| AI-native index | 124 indexed bilingual lesson entries                                          |
| Glossary        | 63 Web3 terms                                                                 |
| Languages       | Chinese first, English in progress                                            |
| App features    | AI Tutor, search, quizzes, badges, XP, dark/light mode, PWA/offline support   |
| Agent surfaces  | Public REST API, `llms.txt`, AI manifest, content index, read-only MCP server |
| Monetization    | Donations, affiliate disclosure, sponsor kit, future x402-ready tool metadata |

## Live Site

Use the hosted learning platform:

**https://beihaili.github.io/Get-Started-with-Web3/**

Public AI entrypoints:

- [REST API documentation](docs/api.md)
- [Production REST API](https://get-started-with-web3.vercel.app/api/v1)
- [Production OpenAPI 3.1 document](https://get-started-with-web3.vercel.app/api/v1/openapi.json)
- [llms.txt](https://beihaili.github.io/Get-Started-with-Web3/llms.txt)
- [AI manifest](https://beihaili.github.io/Get-Started-with-Web3/ai/manifest.json)
- [AI content index](https://beihaili.github.io/Get-Started-with-Web3/ai/content-index.json)
- [Chain.Love](https://chain.love/) — Discover and compare Web3 infrastructure services, including RPC providers, indexers, explorers, bridges, and wallets.

## Course Map

| Module                               | Lessons | Focus                                                                                               |
| ------------------------------------ | ------: | --------------------------------------------------------------------------------------------------- |
| Web3 Quick Start                     |       7 | Wallets, first transaction, DApp interaction, useful tools, token launch, security, CEX basics      |
| Bitcoin: Cryptography and Data Layer |       8 | Hashing, signatures, transactions, multisig, SegWit, Taproot, data structures                       |
| Bitcoin: Network and Consensus Layer |       6 | Bitcoin Core, P2P, network security, proof-of-work, difficulty, forks and BIPs                      |
| Bitcoin: Application Layer           |       7 | Wallets, RPC development, low-fee broadcast, Bitcoin Script, governance, Ordinals, cross-chain DeFi |
| Web3 Deep Thinking                   |       3 | Principles, sovereignty, blockchain necessity, Bitcoin cultural references                          |
| Web3 Ecosystem and Tools             |       6 | DeFi, Ethereum, Layer 2, emerging chains, AI x Web3, practical tools                                |
| Web3 Builder Lab                     |       6 | ERC-20 deployment, first DApp, block explorer reading, contract security, wallet and SIWE labs      |
| DeFi Deep Dive                       |       5 | DeFi architecture, AMMs, lending, stablecoins, risks                                                |
| Cross-Chain and Layer 2              |       6 | Scaling, rollups, L2 ecosystems, bridges, risk simulation, practical L2 usage                       |
| DAO and Decentralized Governance     |       5 | DAO basics, governance design, DAO tooling, case studies, challenges                                |
| Ethereum and Smart Accounts          |       3 | Post-Pectra/Fusaka Ethereum, account abstraction, UserOperation simulator, smart wallets            |

## Quick Start

```bash
git clone https://github.com/beihaili/Get-Started-with-Web3.git
cd Get-Started-with-Web3
npm install
npm run dev
```

The dev server starts at `http://localhost:5173/Get-Started-with-Web3/`.

Useful commands:

```bash
npm run build      # production build, OG images, sitemap, prerender
npm test           # Vitest suite
npm run lint       # ESLint
npm run ai:verify  # verify public AI entrypoints and x402 metadata
```

## AI Agents and MCP

This repository exposes a machine-readable content layer for AI agents:

```bash
npm run ai:index   # regenerate ai/manifest.json, ai/content-index.json, ai/llms.txt
npm run ai:publish # copy AI artifacts into public/
npm run ai:verify  # verify public AI entrypoints and x402 metadata
npm run api:dev    # start the local read-only REST API on port 3001
npm run mcp:web3   # start the local read-only stdio MCP server
```

Example agent workflow:

```bash
npm run mcp:web3
```

For MCP clients that accept an `mcpServers` JSON block, copy this config and replace `cwd` with your local repository path:

```json
{
  "mcpServers": {
    "get-started-with-web3": {
      "command": "npm",
      "args": ["run", "mcp:web3"],
      "cwd": "/absolute/path/to/Get-Started-with-Web3"
    }
  }
}
```

Then connect an MCP client and use:

- `search_web3_content` to find relevant lessons and glossary entries.
- `read_web3_lesson` to read a lesson with citations.
- `get_learning_path` to get role-based beginner, builder, researcher, or investor paths.
- `lookup_web3_glossary` to explain Web3 terms.
- `compose_web3_context` to build a bounded context pack with citations.
- `list_monetizable_tools` to inspect future x402-ready paid-tool metadata.

Local MCP tools are read-only. They do not enforce payment, sign transactions, or perform chain operations. x402 fields are reserved metadata for future hosted paid tools.

The REST API exposes the same generated content index over versioned, cacheable JSON endpoints with no authentication. It is live on a dedicated Vercel Functions host; `bhbtc.xyz` remains the website host and is not the API base URL. See the [API documentation](docs/api.md) or the [production OpenAPI document](https://get-started-with-web3.vercel.app/api/v1/openapi.json).

AI artifacts are maintained as a stable v1 public surface through `artifactContract.version`; see [AI-native v1 stability and monetization decision](docs/strategy/2026-06-26-ai-native-v1-stability-and-monetization.md).

## Tech Stack

- **Frontend:** React 19 + Vite + Tailwind CSS
- **State:** Zustand
- **Routing:** React Router
- **Content:** Markdown in `zh/` and `en/`
- **Rendering:** react-markdown + remark-gfm + rehype-raw
- **AI Tutor:** Gemini with user-provided API key
- **Agent layer:** versioned REST API, `@modelcontextprotocol/sdk`, generated JSON artifacts, `llms.txt`
- **SEO:** sitemap generation, OG image generation, prerendering
- **Testing:** Vitest + happy-dom + Testing Library
- **CI/CD:** GitHub Actions to GitHub Pages

## Contributing

Good first contributions:

- Fix outdated or unclear lesson content.
- Proofread English translations.
- Add quiz questions or glossary entries.
- Improve accessibility, mobile UX, or tests.
- Add examples, diagrams, and case studies.

Start here:

- [Contributing guide](CONTRIBUTING.en.md)
- [Contributor ladder](docs/community/contributor-ladder.md)
- [Contributor spotlight template](docs/community/contributor-spotlight-template.md)
- [Contributor spotlights](docs/community/spotlights/README.md)
- [Good first issues catalog](docs/community/good-first-issues.md)
- [Open good first issues](https://github.com/beihaili/Get-Started-with-Web3/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
- [All issues](https://github.com/beihaili/Get-Started-with-Web3/issues)

## Support and Sponsorship

This project keeps learning content free. Support helps fund maintenance, translation, new lessons, and AI-native tooling.

- **GitHub Sponsors:** [github.com/sponsors/beihaili](https://github.com/sponsors/beihaili)
- **Buy Me a Coffee:** [buymeacoffee.com/beihaili](https://buymeacoffee.com/beihaili)
- **Sponsor kit:** [docs/strategy/2026-05-14-sponsor-kit.md](docs/strategy/2026-05-14-sponsor-kit.md)
- **Disclosure review:** [docs/strategy/2026-05-18-donation-affiliate-disclosure-review.md](docs/strategy/2026-05-18-donation-affiliate-disclosure-review.md)
- **ETH / EVM:** `0xb7Cd29C78B97cdf0A6e6FFC9268d43eDc3eCa649`
- **BTC:** `1GihPqLkjJNK2fzCMSicc9mLapKeGy3Vv1`
- **Binance:** [Register with referral link](https://www.bsmkweb.cc/register?ref=39797374) (20% fee rebate)

Some outbound links may be affiliate or sponsor links and are disclosed where used.

## Community

- **Twitter/X:** [@bhbtc1337](https://twitter.com/bhbtc1337)
- **WeChat group:** [Apply via Google Form](https://forms.gle/QMBwL6LwZyQew1tX8)
- **GitHub Issues:** [Ask questions and give feedback](https://github.com/beihaili/Get-Started-with-Web3/issues)

## Contributors

<a href="https://github.com/beihaili/Get-Started-with-Web3/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=beihaili/Get-Started-with-Web3" />
</a>

## License

[MIT License](LICENSE) — free to use, modify, and distribute.

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=beihaili/Get-Started-with-Web3&type=Date)](https://star-history.com/#beihaili/Get-Started-with-Web3&Date)
