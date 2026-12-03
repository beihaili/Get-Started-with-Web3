# 架构降熵治理清单与进度追踪（Governance Backlog）

最后更新：2026-12-03  
执行分支：`arch/system-governance`（隔离工作区 `.worktrees/arch-governance`）

---

## 1. 全量熵源、重复实现与规范偏离清单（已全部闭环收敛）

| 编号 | 治理维度 | 发现的问题 / 规范偏离 | 核心收敛改动 | 严重度 | 状态 |
| --- | --- | --- | --- | --- | --- |
| E-01 | 测试与工具链 | `vitest.config.js` 将 Node 服务端/脚本测试置于 `happy-dom` 运行，且 `web3-api.test.js` 强依赖绑定本地 TCP 端口 | 导出零端口 `fetchWeb3Api` 标准适配器并标注 `@vitest-environment node`，全量测试沙箱内免端口直跑 | 高 | 已完成（Batch 1） |
| E-02 | 配置与路由 | 静态路由表在 5 处各自硬编码；`/articles`、`/glossary`、`/support`、`/contributors` 缺少无前缀重定向，访问时误渲染首页；非法 `:lang` 未拦截 | 新建纯 JS 权威注册表 `src/config/routeManifest.js` + `ValidLanguageGate`，5 处消费者收敛为单一事实源 | 高 | 已完成（Batch 2） |
| E-03 | 错误处理与 i18n | `ErrorBoundary` 使用 `error.*` 翻译键，但 `'error'` 未纳入 eager 或任何路由的命名空间加载，崩溃页会渲染裸键名 | 将 `'error'` 纳入 `EAGER_I18N_SECTIONS`，确保全局异常边界随时具备双语文案 | 高 | 已完成（Batch 2） |
| E-04 | 构建与数据契约 | 3 个构建脚本用脆弱的逐行正则解析 `src/config/courseData.js` 源码文本提取模块与课程 | `generate-sitemap.mjs`、`prerender.mjs`、`generate-og-images.mjs` 直接导入 `COURSE_DATA` 与 `routeManifest.js`，删除全部正则解析器 | 高 | 已完成（Batch 2） |
| E-05 | 配置与环境变量 | 站点 URL、GitHub 仓库/Raw/API URL、双语 alternate URL 计算散落在 15+ 个文件；`ShareCard.jsx` 残留过期域名 `beihaili.github.io/Get-Started-with-Web3`；`namespaceLoaders.js` 硬编码 `/Get-Started-with-Web3` | 在 `src/config/siteConfig.js` 收敛全部站点/语言/GitHub/SEO 派生逻辑；`SeoHead` 支持声明式 `routePath`，清理 12 个页面重复代码与 `ShareCard` 旧域名 | 高 | 已完成（Batch 2） |
| E-06 | 状态管理与缓存 | `useAppStore` 含永不触发的 `showConfetti`/`pendingBadgeUnlock` 僵尸状态；`geminiApi.js` 绕过 Store 直读 `localStorage`；`App.jsx` 全量订阅 `useContentStore`；`ReaderPage` 每次切课重复请求 `image-metadata.json`；`useSearchStore` 含 10 个未使用字段/方法 | 清理僵尸状态并删除死组件 `Confetti.jsx`；`geminiApi.js` 改为纯参数化客户端；`image-metadata.json` 纳入 `useContentStore` 按 `basePath` 缓存去重；精简 `useSearchStore` | 高 | 已完成（Batch 3） |
| E-07 | 领域模型与工具 | 学习进度 schema 与头衔阶梯在 3 处重复；`ShareCard` 徽章匹配遗漏 `SPECIAL_BADGES` 且分母不一致；`useClipboard` 错放于 `src/utils/` 且 `MarkdownRenderer` 重复手写剪贴板 | 统一 `mergeProgress` 字段集与头衔阶梯、`courseData` 查询选择器、`badgeData` 徽章统计与解析；`useClipboard` 归位至 `src/hooks/` 并统一三处复制交互 | 中 | 已完成（Batch 3） |
| E-08 | 业务逻辑解耦 | `useWalletLab` 与 `useSiweLab` 复制粘贴 ~130 行 EIP-6963 钱包发现、事件监听与连接逻辑；`siweUtils.js` 含 4 个无价值单行转发函数 | 抽取深模块 `useInjectedWallet.js` 与 `WalletSessionPanel.jsx`，删除 `siweUtils.js` 全部单行透传包装 | 高 | 已完成（Batch 4） |
| E-09 | UI 与设计系统 | 9 个子页面重复手写顶部导航栏且 8 个子页面缺失 `<ThemeToggle />`；`src/config/styles.js` 残留过时暗色硬编码样式；浅色模式下多处白字不可见 | 提取 `<PageHeader />` 统一 9 个子页面顶栏并补齐全局 `<ThemeToggle />`；修复浅色模式对比度缺陷并删除 `src/config/styles.js` | 中 | 已完成（Batch 4） |
| E-10 | AI/API 与脚本 | AI 语言/角色/工具名与 REST 元数据在 5 处重复定义；`format-markdown.mjs` 因 `pangu` v7 API 变更静默失效、忽略 `lint-staged` 参数且未保护代码块；`ShareCard` 静态捆绑 200kB `html2canvas` | 由 `ai-content-core.mjs` 统一导出契约常量；修复 `format-markdown.mjs`（`pangu.spacingText` + 代码块/URL 掩码保护 + CLI 参数支持）；`html2canvas` 改为按需动态加载并清理 `vite.config.js` | 高 | 已完成（Batch 5） |
| E-11 | 可执行架构门禁 | ESLint 未覆盖全部 `scripts/` 且缺少分层 `no-restricted-imports` 约束；缺少防回归架构契约测试；CI `deploy.yml` 缺少 `npm run lint` 与 `npm run ai:verify` | 全库启用 ESLint 分层边界规则与 `no-unused-vars: error`；新增 `src/__tests__/architecture.contract.test.js`（6 项架构不变量检查）；`deploy.yml` 补齐 `lint` 与 `ai:verify` | 高 | 已完成（Batch 6） |

---

## 2. 迭代闭环执行记录

- **[已完成] Batch 1**：建立架构地图/ADR/任务池文档，为 `server/web3-api.mjs` 提供无端口 Fetch 内存分发器，修正 Node 测试运行环境，打通沙箱全量测试 100% 绿灯。
- **[已完成] Batch 2**：归一 `siteConfig.js` 与 `routeManifest.js`，迁移 Router、i18n、SeoHead、ShareCard、Sitemap、Prerender、OG 脚本，删除 3 处正则解析器并修复路由与 `ErrorBoundary` i18n 缺陷。
- **[已完成] Batch 3**：收敛 Zustand Stores、移除僵尸状态与 `Confetti` 死挂载、收口 `image-metadata.json` 缓存、统一进度/头衔/徽章/课程查询模型、归位并统一 `useClipboard`。
- **[已完成] Batch 4**：提取 `useInjectedWallet` 与 `WalletSessionPanel` 消除 Wallet/SIWE Lab 重复逻辑、提取 `PageHeader` 补齐全局 `<ThemeToggle />`、修复浅色模式可读性并删除 `src/config/styles.js`。
- **[已完成] Batch 5**：归一 AI/MCP/REST/OpenAPI 共享常量、修复 `format-markdown.mjs`（`pangu` v7 `spacingText` + 代码块保护 + `lint-staged` 文件参数）、`ShareCard` 按需加载 `html2canvas` 并清理 `vite.config.js`。
- **[已完成] Batch 6**：落地全库 ESLint 分层边界规则、`architecture.contract.test.js` 自动化防回归契约测试、CI 流水线门禁加固与 `AGENTS.md` 同步。

---

## 3. 待确认事项（需产品/人工确认，暂不擅自执行破坏性变更）

1. **未使用的生产依赖 `i18next-browser-languagedetector`**：
   - 现状：`package.json` 的 `dependencies` 声明了 `i18next-browser-languagedetector`，但全库未导入（当前语言检测由 `siteConfig.detectBrowserLanguage` 与路由入口同步完成）。
   - 暂缓原因：生产 CI 使用 `npm ci` 强校验 `package.json` 与 `package-lock.json` 一致性，在离线环境直接手改锁文件存在校验风险，建议在联网维护窗口执行 `npm uninstall i18next-browser-languagedetector`。
2. **课程与术语表的多语言标题模型（`COURSE_DATA` / `GLOSSARY_DATA` / `ACHIEVEMENT_BADGES`）**：
   - 现状：`COURSE_DATA` 的模块/课时 `title`、`GLOSSARY_DATA` 的词条定义、`useUserStore` 的 `userTitle` 当前以中文为主权威字段（英文课程正文已独立存放在 `en/`，但目录元数据标题仍为中文，且多处测试与 AI 索引契约直接断言当前标题与导出字段）。
   - 建议：涉及对外 `ai/content-index.json` schema 字段扩展与产品文案翻译策略，保留现有字段契约，后续可作为独立产品特性通过可选 `titleEn` 增量扩展。
3. **根目录历史指南文档（`DEPLOY_GUIDE.md`、`DEPLOYMENT_README.md`、`MULTILINGUAL_GUIDE.md`、`GITHUB_SECRETS_SETUP.md`）与根目录 6MB `logo.png`**：
   - 现状：`.gitignore` 中列出了 `DEPLOY_GUIDE.md` 与 `MULTILINGUAL_GUIDE.md`，但它们在早期已被 Git 跟踪，且部分内容仍描述 GitHub Pages 子路径时代配置；根目录 `logo.png`（6.1MB）与 `public/logo.png` 并存（README 引用）。
   - 建议：删除或归档已被 Git 跟踪的根目录文档/大体积资产属于仓库级清理决策，供维护者确认后统一归档至 `archive/`。
