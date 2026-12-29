# Get Started with Web3 Agent Notes

默认用中文交流（错误信息可保留英文）。

## 定位与工作边界

开源 Web3 学习平台（React SPA + Markdown 双语教程 + BYOK AI Tutor + MCP stdio server），主课程源为 `src/config/courseData.js`。

**授权与硬边界：**
- **可自主执行**：修改战略/社区/运营文档与代码、运行测试/构建、维护 issue 模板、推送工作分支与提 PR（外联后需按 `docs/operations/README.md` 留痕）。
- **需人工确认（严禁越权）**：修改收款/捐赠地址、接受高风险金融/交易类赞助、删库/私有化/转移所有权、泄露 secrets、绕过检查、直接推送 `main`。
- **内容与合规红线**：严禁承诺代币奖励、付费曝光或金融背书；严禁将 `manifest.tools[].x402`（`generate_personalized_web3_plan`、`audit_learning_answer`）描述为已上线付费功能；捐赠/赞助/affiliate 变更须符合 `docs/strategy/2026-05-18-donation-affiliate-disclosure-review.md`。

## 常用命令

```bash
npm run dev              # 本地开发 (自动 sync-content)
npm run build            # 生产构建 (sync-content + ai:index/publish + vite + og/sitemap/prerender)
npm test                 # Vitest 全量测试 (含架构/安全/i18n/Markdown/SW 契约)
npm run lint             # ESLint (零 warning 门禁)
npm run ai:index && npm run ai:publish && npm run ai:verify  # 重建并校验 AI 入口与 MCP 清单
npm run translation:check # 非阻塞检查 zh/ 缺失的英文翻译
npm run mcp:web3         # 启动只读 stdio MCP server
```

## 关键陷阱与不可破不变量

- **CI 与依赖门禁**：`.github/workflows/deploy.yml` 仅在合并 `main` 后部署 GitHub Pages；fork PR 跳过评论不应导致构建失败。`.github/dependabot.yml` 暂忽略 `@commitlint/*` v21 与 `lint-staged` v17（需 Node 22，CI 仍为 Node 20），勿单独升级只支持 Node 22 的工具链。
- **静态构建零密钥**：严禁向 Vite 静态构建注入 `VITE_GEMINI_API_KEY` 等密钥环境变量；AI Tutor 必须保持纯客户端 BYOK 模式。
- **官网域名、路由与统计**：生产官网 `https://web3.bhbtc.xyz`（`public/CNAME`、`VITE_BASE_PATH=/`；仓库子路径预览设 `VITE_BASE_PATH=/Get-Started-with-Web3/`）。`src/config/routeManifest.js`（零 React/DOM 依赖）为路由、按需 i18n、Sitemap 和预渲染唯一事实源，禁止在脚本中用正则解析 `courseData.js`。GA4 自动 pageview 已关闭，`trackAnalyticsEvent()` 严禁上报搜索原词、钱包地址、金额、邮箱等敏感信息。
- **Tailwind v4 样式入口**：`src/index.css` 必须保留 `@import 'tailwindcss';`、`@config '../tailwind.config.js';` 与 `@custom-variant dark (&:where(.dark, .dark *));`，切勿改回 v3 `@tailwind` 指令；改动后需用浏览器验证浅/暗色模式渲染。
- **架构与复用**：单向分层（`config -> utils/hooks/i18n -> store -> components/features -> pages -> routes`）与零孤立模块由 `eslint.config.js` 和 `src/__tests__/architecture.contract.test.js` 守护（详见 `docs/architecture/`）。新页面优先复用 `<PageHeader />`、`<SeoHead />` 与 `useInjectedWallet` / `WalletSessionPanel.jsx`。
- **i18n 与课程/术语同步**：保持 `t('section.key')` 单 namespace 写法与 `console.warn` 加载告警；新增路由须同步 `src/i18n/locales/{en,zh}/` 与 `routeManifest.js`。增改 `courseData.js` / `glossaryData.js` 后必须执行 `npm run ai:index && npm run ai:publish && npm run ai:verify` 并提交 `ai/` 与 `public/` 产物。英文课程未单独配图时由 `sync-content.mjs` 从 `zh/` 补齐，已存在英文图不覆盖。
- **交互、测验与纯逻辑隔离**：进度导入/合并逻辑保留在 `src/utils/mergeProgress.js`；Reader 滑动手势 (`useSwipe.js`) 须忽略 `pre`/`code`/`[data-swipe-ignore]` 且保留移动端 drawer 形态；Markdown 自定义组件（`<merkle-tree-builder>`、`<gas-fee-calculator>`）在 `MarkdownRenderer.jsx` 映射，并保留离线默认值与可见 RPC 错误；`MultiQuiz` 保持 `lessonId`/`onPass` 接口及顶层中文回退。
- **只读 MCP 与解码边界**：`scripts/web3-mcp-server.mjs` 必须严格只读（零写文件、零链上交易、零实时 x402 结算，回答须附 `citation.file`/`githubUrl`/`siteUrl`）。
- **交付前验证**：改动代码至少跑相关 Vitest，收尾跑通 `npm test` 与 `npm run lint`；涉及课程/术语/URL/SEO/AI 入口还需跑 `npm run ai:index && npm run ai:publish && npm run ai:verify`、`npm run build` 与浏览器 smoke。
