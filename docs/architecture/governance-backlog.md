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
| E-11 | 可执行架构门禁 | ESLint 未覆盖全部 `scripts/` 且缺少分层 `no-restricted-imports` 约束；缺少防回归架构契约测试；CI `deploy.yml` 缺少 `npm run lint` 与 `npm run ai:verify` | 全库启用 ESLint 分层边界规则与 `no-unused-vars: error`；新增 `src/__tests__/architecture.contract.test.js`（7 项架构不变量检查）；`deploy.yml` 补齐 `lint` 与 `ai:verify` | 高 | 已完成（Batch 6） |
| E-12 | 依赖与仓库资产清洁 | `package.json` 声明未使用的 `i18next-browser-languagedetector`；根目录残留 4 份历史指南文档与重复的 5.8 MB `logo.png` | `npm uninstall --package-lock-only` 移除冗余依赖并保持 `package-lock.json` 同步；4 份旧指南归档至 `archive/legacy-guides/`；更新双语 README 指向 `public/logo.png` 并删除根目录重复图片 | 中 | 已完成（Batch 7） |
| E-13 | 领域双语元数据归一 | `COURSE_DATA` 与 `GLOSSARY_DATA` 仅含中文标题/定义，英文路由（`/en/*`）页面、搜索弹窗与术语表退回渲染中文；`GlossaryPage` 缺失 3 个新分类配色 | 为 11 个模块、62 讲课程与 63 条术语增量补齐 `titleEn` / `definitionEn` / `GLOSSARY_CATEGORY_LABELS` 与标准化选择器，接入全部 UI 页面、Fuse 搜索与 AI 索引产物（保持 v1 契约 100% 向后兼容） | 高 | 已完成（Batch 8） |

---

## 2. 迭代闭环执行记录

- **[已完成] Batch 1**：建立架构地图/ADR/任务池文档，为 `server/web3-api.mjs` 提供无端口 Fetch 内存分发器，修正 Node 测试运行环境，打通沙箱全量测试 100% 绿灯。
- **[已完成] Batch 2**：归一 `siteConfig.js` 与 `routeManifest.js`，迁移 Router、i18n、SeoHead、ShareCard、Sitemap、Prerender、OG 脚本，删除 3 处正则解析器并修复路由与 `ErrorBoundary` i18n 缺陷。
- **[已完成] Batch 3**：收敛 Zustand Stores、移除僵尸状态与 `Confetti` 死挂载、收口 `image-metadata.json` 缓存、统一进度/头衔/徽章/课程查询模型、归位并统一 `useClipboard`。
- **[已完成] Batch 4**：提取 `useInjectedWallet` 与 `WalletSessionPanel` 消除 Wallet/SIWE Lab 重复逻辑、提取 `PageHeader` 补齐全局 `<ThemeToggle />`、修复浅色模式可读性并删除 `src/config/styles.js`。
- **[已完成] Batch 5**：归一 AI/MCP/REST/OpenAPI 共享常量、修复 `format-markdown.mjs`（`pangu` v7 `spacingText` + 代码块保护 + `lint-staged` 文件参数）、`ShareCard` 按需加载 `html2canvas` 并清理 `vite.config.js`。
- **[已完成] Batch 6**：落地全库 ESLint 分层边界规则、`architecture.contract.test.js` 自动化防回归契约测试、CI 流水线门禁加固与 `AGENTS.md` 同步。
- **[已完成] Batch 7（人工审查通过后推进）**：移除未使用的 `i18next-browser-languagedetector` 并同步 `package-lock.json`；将 `DEPLOY_GUIDE.md` 等 4 份历史指南归档至 `archive/legacy-guides/`；统一使用 `public/logo.png` 并删除根目录 5.8 MB 重复 `logo.png`。
- **[已完成] Batch 8（人工审查通过后推进）**：为 `COURSE_DATA` 与 `GLOSSARY_DATA` 增量补齐完整双语元数据与选择器，更新页面渲染、双语模糊检索、AI 索引产物与防回归契约测试。

---

## 3. 待确认事项

当前待确认队列已全部经人工审查确认并闭环落地（0 项遗留）。
