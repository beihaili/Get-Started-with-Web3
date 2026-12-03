# 架构决策记录（Architecture Decision Records）

本文档记录系统性架构降熵与规范化治理过程中的关键设计决策、备选方案权衡与 Deletion Test 结论。

---

## ADR-001：为服务端 API 引入无端口内存请求分发器并隔离 Node 测试环境

- **状态**：已采纳（2026-12-03）
- **背景**：
  1. `vitest.config.js` 全局配置了 `environment: 'happy-dom'`，导致 `server/__tests__` 与 `scripts/__tests__` 中的纯 Node 后端/CLI 测试在模拟浏览器环境中执行（`fetch` 被 `happy-dom` 拦截）。
  2. `server/__tests__/web3-api.test.js` 通过 `http.createServer().listen(0, '127.0.0.1')` 绑定真实本地端口测试路由逻辑，在无网络/禁端口绑定的安全沙箱或受限 CI 容器中因 `EPERM` 失败。
- **备选方案**：
  - *方案 A*：每次测试申请绕过沙箱权限绑定端口。缺点：破坏多 Agent 沙箱并行自治能力，且未修复 `happy-dom` 污染 Node 测试的问题。
  - *方案 B*：引入第三方 HTTP mock 库（如 `supertest` / `node-mocks-http`）。缺点：增加外部依赖，违反离线零新增依赖约束。
  - *方案 C（选定）*：在 `server/web3-api.mjs` 导出零依赖标准 Fetch 适配器 `fetchWeb3Api(input, init)`（内部直接驱动 `handleWeb3ApiRequest(req, res)`），并为 `server/__tests__` 与 `scripts/__tests__` 声明 `@vitest-environment node`。
- **Deletion Test 评估**：`fetchWeb3Api` 仅 ~30 行，同时满足未来 Edge/Fetch Runtime 适配与零端口内存集成测试双重职责，消除了测试中的 `http.createServer` 生命周期样板代码。

---

## ADR-002：建立纯 JS 权威路由注册表（`src/config/routeManifest.js`）与统一站点配置（`src/config/siteConfig.js`）

- **状态**：已采纳（2026-12-03）
- **背景**：
  1. 静态路由列表散落在 `src/routes/index.jsx`（两处：旧路由重定向 + 子路由）、`src/i18n/namespaceLoaders.js`、`scripts/generate-sitemap.mjs`、`scripts/prerender.mjs` 共 5 处手动维护；导致 `/articles`、`/support`、`/contributors`、`/glossary` 缺失无语言前缀重定向，访问 `/articles` 时误命中 `/:lang` 渲染英文首页。
  2. `ErrorBoundary.jsx` 依赖 `error.*` i18n 命名空间，但 `EAGER_I18N_SECTIONS` 与 `getRouteI18nSections` 均未加载 `'error'`，导致运行时崩溃页显示裸 key。
  3. `generate-sitemap.mjs`、`prerender.mjs`、`generate-og-images.mjs` 各自用脆弱的逐行正则表达式解析 `src/config/courseData.js` 源码字符串。
  4. GitHub 仓库 URL、官网域名、双语切换计算在十余个页面与脚本中各自硬编码，`ShareCard.jsx` 甚至残留旧域名 `beihaili.github.io/Get-Started-with-Web3`。
- **备选方案**：
  - *方案 A*：从 `src/routes/index.jsx` 导出路由树供 Node 脚本读取。缺点：`routes/index.jsx` 依赖 React 组件、懒加载与浏览器 Router，Node 脚本导入会拉入整个 UI 依赖树。
  - *方案 B（选定）*：在 `src/config/routeManifest.js` 定义零 UI 依赖的声明式路由元数据（路径、i18n 命名空间、是否包含在 Sitemap/Prerender、是否生成旧路径重定向），并在 `src/config/siteConfig.js` 统一收敛语言归一化、Canonical/Alternate URL 构造与 GitHub URL 派生；构建脚本直接导入 `COURSE_DATA` 与 `routeManifest.js`，彻底删除 3 处正则解析器。
- **Deletion Test 评估**：`routeManifest.js` 将原本分散在 5 个文件的 O(N) 同步修改收敛为 1 处声明，消除整类路由漏配与 SEO 漏抓问题。

---

## ADR-003：状态管理瘦身与学习进度/课程领域模型收口

- **状态**：已采纳（2026-12-03）
- **背景**：
  1. `useAppStore.js` 中的 `pendingBadgeUnlock`、`setPendingBadgeUnlock`、`showConfetti`、`triggerConfetti` 在全库无任何触发端，`App.jsx` 挂载的 `<Confetti />` 永远处于死状态；同时 `geminiApi.js` 绕过 `useAppStore` 手写 `localStorage.getItem('web3-app-store')` 解析。
  2. `App.jsx` 无选择器调用 `useContentStore()`，导致每次加载课程都触发根组件重渲染；`ReaderPage.jsx` 每次切课都重复请求 `content/image-metadata.json` 未做缓存；`useContentStore` 中 `activeModule` / `activeLesson` 与路由参数重复且无调用方。
  3. `useSearchStore.js` 中超过一半的字段（`searchResults`、`selectedResultIndex` 及其导航方法）从未被 `SearchDialog.jsx` 使用。
  4. 学习进度 8 个核心字段与默认头衔逻辑在 `useUserStore.js`、`mergeProgress.js`、`progressExport.js` 三处重复定义；`ShareCard.jsx` 手写徽章匹配逻辑遗漏了 `SPECIAL_BADGES` 且分母计算不一致。
- **决策**：
  - 删除 Store 中无调用方且无持久化契约要求的僵尸字段与动作，保留所有既有 `localStorage` key 与持久化数据结构兼容。
  - 将 `image-metadata.json` 单例缓存收口进 `useContentStore`。
  - 在 `mergeProgress.js` 统一导出进度 schema 常量与 XP 头衔计算纯函数 `getUserTitleForExperience`，供 `useUserStore` 与 `progressExport` 共享。
  - 将 `useClipboard` 归位至 `src/hooks/useClipboard.js`，统一驱动 `SupportPage`、`DonationSection` 与 `MarkdownRenderer` 的复制交互。

---

## ADR-004：抽取共享注入式钱包会话 Hook（`useInjectedWallet`）与统一页面头部/暗亮色规范

- **状态**：已采纳（2026-12-03）
- **背景**：
  1. `useWalletLab.js` 与 `useSiweLab.js` 存在约 130 行完全重复的 EIP-6963 钱包发现、账户/链变更事件绑定、连接/断开与错误码映射逻辑；`siweUtils.js` 存在 4 个单行透传包装函数。
  2. 12 个页面中有 9 个各自手写顶部返回导航栏，高度、层级与暗亮色类名不一致，且 8 个子页面缺失 `<ThemeToggle />`。
  3. `src/config/styles.js` 仅剩 1 个被使用的暗色硬编码类名，导致 `HashVisualizer`、`WalletSimulator`、`Web3Oracle`、`DonationSection`、`SponsorSection` 在浅色模式下出现白底白字或黑块割裂。
- **决策**：
  - 在 `src/features/wallet-lab/useInjectedWallet.js` 封装深模块 Hook，统一管理 EIP-6963 钱包发现、连接生命周期与事件订阅；`useWalletLab` 与 `useSiweLab` 仅保留各自专属业务（切链签名 vs SIWE 报文构造与本地核验），删除 `siweUtils.js` 无意义透传层（保留测试所需符号或同步迁移调用方）。
  - 提取 `src/components/PageHeader.jsx` 与共享钱包连接面板组件，补齐各子页面 `<ThemeToggle />`，修正浅色模式对比度缺陷，迁移并删除 `src/config/styles.js`。

---

## ADR-005：AI-Native 层契约常量归一与 Markdown 格式化脚本安全化

- **状态**：已采纳（2026-12-03）
- **背景**：
  1. 支持语言 `['zh', 'en']`、学习角色 `['beginner', 'builder', 'researcher', 'investor']`、本地 MCP 工具名清单与托管 REST API 元数据在 `ai-content-core.mjs`、`web3-mcp-server.mjs`、`server/web3-api.mjs`、`server/openapi.mjs`、`verify-ai-entrypoints.mjs` 多处硬编码。
  2. `scripts/format-markdown.mjs` 被 `lint-staged` 调用时忽略命令行传入的暂存文件参数，每次提交扫描重写整个 `zh/` 目录，且对代码块（` ``` `）和链接 URL 直接执行 `pangu.spacing()` 存在破坏代码与链接的风险。
- **决策**：
  - 由 `scripts/ai-content-core.mjs` 统一导出 AI 契约常量，MCP Server、REST API、OpenAPI 文档与校验脚本全部从单一来源引用。
  - 修复 `scripts/format-markdown.mjs`：优先处理 CLI 传入的文件列表，并在盘古分词前保护围栏代码块、行内代码与 Markdown 链接目标。

---

## ADR-006：可执行架构约束（ESLint 分层门禁 + 架构契约测试 + CI 全链路校验）

- **状态**：已采纳（2026-12-03）
- **背景**：
  - 原 `npm run lint` 未覆盖 `scripts/*.mjs`（除 1 个文件外）与测试文件，未忽略 `.worktrees/**`；`deploy.yml` 未执行 `npm run lint` 与 `npm run ai:verify`；缺乏防止循环依赖、跨层反向引用、路由漏配与旧域名回流的自动化测试。
- **决策**：
  1. 升级 `eslint.config.js`：覆盖 `src`、`api`、`server`、`scripts` 全量代码，启用 `no-restricted-imports` 强制单向分层边界，将 `no-unused-vars` 提升为 `error`。
  2. 新增 `src/__tests__/architecture.contract.test.js`：自动校验零循环依赖、分层方向、路由清单全链路一致性、中英文 i18n 100% 键对齐、无孤立死模块、无旧域名硬编码回流。
  3. 在 `.github/workflows/deploy.yml` 增加 `npm run lint` 与 `npm run ai:verify` 必过步骤。

---

## ADR-007：以增量字段扩展领域双语元数据并收敛仓库根目录资产

- **状态**：已采纳（2026-12-03）
- **背景**：
  1. `COURSE_DATA` 与 `GLOSSARY_DATA` 原先仅存中文 `title` / `definition` / `category`，导致 `/en/*` 页面、移动端抽屉、搜索结果和术语表在英文模式下仍显示中文标题与释义；但对外 `ai/content-index.json`（v1.0.0 stable）与既有 MCP/REST 契约要求不得破坏顶层既有字段（`title`、`moduleTitle`、`definition`、`category`）。
  2. `package.json` 残留未使用的生产依赖 `i18next-browser-languagedetector`；仓库根目录同时存在 5.8 MB 的 `logo.png` 与已优化的 `public/logo.png`（244 KB），以及 4 份 GitHub Pages 子路径时代的历史部署文档。
- **决策**：
  1. 遵循 `AI_ARTIFACT_CONTRACT.compatibilityPolicy`（允许在不升级主版本的前提下引入增量字段），保留 `title`、`definition`、`category` 作为稳定基准字段，同时在 `COURSE_DATA` 与 `GLOSSARY_DATA` 中补齐 `titleEn`、`definitionEn` 与 `GLOSSARY_CATEGORY_LABELS`，并通过 `getCourseTitle()`、`getGlossaryDefinition()`、`getGlossaryCategoryLabel()`、`matchesGlossaryQuery()` 统一封装双语读取与跨语言检索逻辑。
  2. 在 `ai-content-core.mjs` 中同步输出 `titleEn`、`moduleTitleEn`、`definitionEn`、`categoryEn` 并纳入搜索权重，使中英文 Agent 查询均可精确召回。
  3. 使用 `npm uninstall --package-lock-only` 安全清理 `i18next-browser-languagedetector`，将历史指南迁入 `archive/legacy-guides/`，统一指向 `public/logo.png` 并纳入 `architecture.contract.test.js` 防回归校验。
