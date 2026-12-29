# Get Started with Web3 — 系统架构地图与模块契约指南

本文档定义仓库的目标工程架构、分层依赖方向、状态所有权、权威数据源（Single Source of Truth）以及面向多 Agent 并行开发的边界规范。

---

## 1. 产品形态与子系统全景

Get Started with Web3 是一个开源双语（`zh` / `en`）Web3 互动学习平台，由四大协同平面构成：

```mermaid
flowchart TD
  Content["Markdown 教程源 (zh/ & en/)"] --> Sync["构建期同步与索引 (scripts/sync-content.mjs & generate-ai-index.mjs)"]
  Config["权威配置与领域元数据 (src/config/*)"] --> Sync
  Config --> SPA["React 19 SPA 学习前端 (src/*)"]
  Config --> BuildSEO["SEO / Sitemap / OG / Prerender (scripts/*)"]
  Sync --> PublicContent["静态内容与图像尺寸索引 (public/content/*)"]
  Sync --> AIArtifacts["AI-Native 公开制品 (ai/* & public/ai/* & public/llms.txt)"]
  PublicContent --> SPA
  AIArtifacts --> MCP["本地只读 MCP Server (scripts/web3-mcp-server.mjs)"]
  AIArtifacts --> RestAPI["公开只读 REST API v1 (server/web3-api.mjs & api/v1/*)"]
```

| 子系统 | 入口位置 | 核心职责 | 运行环境 |
| --- | --- | --- | --- |
| **领域与站点配置层** | `src/config/*` | 站点 URL、路由清单、双语语言约定、课程目录、术语表、赞助与捐赠数据 | 浏览器 + Node 构建/服务端共享 |
| **前端应用层 (SPA)** | `src/main.jsx` → `src/routes/index.jsx` | 双语课程阅读器、测验、徽章、4 个交互式 Web3 实验室、全局搜索、进度导入导出 | 浏览器（支持 Playwright SSG 预渲染） |
| **AI-Native 内容核心** | `scripts/ai-content-core.mjs` | 双语课程/术语索引构建、检索打分、上下文组装、引用生成、工具目录与 x402 预留元数据 | Node.js（纯只读函数 + 索引生成） |
| **本地 MCP Server** | `scripts/web3-mcp-server.mjs` | 通过 stdio 暴露 6 个只读工具、2 个资源、2 个教学 Prompt | Node.js（本地 Agent 接入） |
| **公开 REST API v1** | `server/web3-api.mjs` + `api/v1/*` | 零鉴权只读 HTTP 接口与 OpenAPI 3.1 契约 | Vercel Serverless / 本地 Node Server |
| **构建与 SEO 流水线** | `scripts/sync-content.mjs`, `generate-*.mjs`, `prerender.mjs` | 同步 Markdown 与图片尺寸、生成 AI 制品、生成 OG 图、Sitemap/Robots 与静态 HTML 预渲染 | Node.js CI / 本地构建 |

---

## 2. 分层架构与单向依赖规则

前端与共享代码遵循严格自底向上的单向依赖图，禁止反向跨层引用与循环依赖（由 `eslint.config.js` 与 `src/__tests__/architecture.contract.test.js` 机器强制执行）：

```mermaid
flowchart BT
  L0["Layer 0: src/config/* (纯配置、路由清单、课程/术语/赞助权威数据)"]
  L1["Layer 1: src/utils/* & src/hooks/* & src/i18n/* (无业务耦合的纯函数、通用 Hooks、国际化加载器)"]
  L2["Layer 2: src/store/* (Zustand 状态存储与持久化契约)"]
  L3["Layer 3: src/components/* & src/features/* (可复用 UI 组件、垂直领域模块与模拟器)"]
  L4["Layer 4: src/pages/* (路由级页面组装容器)"]
  L5["Layer 5: src/routes/* -> src/App.jsx -> src/main.jsx (应用装配与路由分发)"]

  L0 --> L1 --> L2 --> L3 --> L4 --> L5
```

### 各层边界铁律

1. **`src/config/*`（零 UI/状态依赖）**：
   - 允许被浏览器代码、`scripts/*.mjs` 和 `server/*.mjs` 直接导入。
   - **严禁**依赖 `src/store/*`、`src/components/*`、`src/features/*`、`src/pages/*` 或浏览器专属全局对象（`window` / `document` / `localStorage`）。
2. **`src/utils/*` 与 `src/hooks/*`**：
   - `src/utils/*` 放置无 React 状态生命周期的纯计算与浏览器能力封装（加解密哈希、Gas 估算、阅读时长、进度合并、埋点清洗）。
   - `src/hooks/*` 放置跨组件复用的通用 React Hooks（`useSwipe`、`useClipboard`）。
   - **严禁**依赖 `src/pages/*`、`src/components/*`、`src/features/*`。
3. **`src/store/*`**：
   - 仅管理真正需要跨路由/跨组件共享的客户端状态。
   - **严禁**依赖 `src/components/*` 或 `src/pages/*`。
4. **`src/components/*` 与 `src/features/*`**：
   - `src/components/*` 放置跨页面通用外壳与基础业务无关组件（如 `PageHeader`、`SeoHead`、`ErrorBoundary`、`SearchDialog`、`MobileNav`）。
   - `src/features/*` 按垂直业务能力内聚封装领域模型、状态 Hook 与专属组件（`content`、`quiz`、`badges`、`ai-tutor`、`wallet-lab`、`siwe-lab`、`account-abstraction-lab`、`l2-risk-lab`）。
   - **严禁**反向导入 `src/pages/*`。
5. **`scripts/*` 与 `server/*`**：
   - 仅可共享导入 `src/config/*` 中的权威数据与路径工具，**严禁**用正则表达式逐行解析源码文件来提取路由或课程列表，也**严禁**导入 React 页面/组件。

---

## 3. Single Source of Truth（权威数据源清单）

| 领域概念 | 唯一权威来源 | 禁止的平行写法 |
| --- | --- | --- |
| 官网域名、Base Path、GitHub 仓库坐标、支持语言 | `src/config/siteConfig.js` | 禁止在组件/脚本中硬编码 `https://web3.bhbtc.xyz`、`beihaili.github.io`、`raw.githubusercontent.com/beihaili/...` 或手写 `lang === 'en' ? 'zh' : 'en'` |
| 应用路由表、Legacy 重定向、路由级 i18n 命名空间、SEO 静态路由 | `src/config/routeManifest.js` | 禁止在 `routes/index.jsx`、`namespaceLoaders.js`、`generate-sitemap.mjs`、`prerender.mjs` 中各自维护独立路径数组 |
| 课程模块、课时元数据、模块查询辅助函数 | `src/config/courseData.js` | 禁止用正则扫描 `courseData.js` 文本提取模块/课时；禁止散落拼接 `${moduleId}-${lessonId}` |
| Web3 术语表与允许分类 | `src/config/glossaryData.js` | 禁止在其他模块硬编码独立术语分类集合 |
| 徽章定义、总数统计、ID 反查 | `src/features/badges/badgeData.js` | 禁止在 `ShareCard` 或页面中仅统计 `ACHIEVEMENT_BADGES` 而遗漏 `SPECIAL_BADGES` |
| 学习进度导出/导入字段集与默认头衔阶梯 | `src/utils/progressSchema.js`（或 `mergeProgress.js` 权威导出） | 禁止在 `useUserStore`、`mergeProgress`、`progressExport` 三处重复硬编码 8 个字段列表与 XP 头衔阈值 |
| EIP-6963 钱包发现、连接会话与链/签名格式化 | `src/features/wallet-lab/`（共享钱包会话层） | 禁止在 `useWalletLab` 与 `useSiweLab` 中复制粘贴钱包发现、事件监听与连接状态机 |
| AI 工具目录、支持角色、语言枚举、公开入口与 REST 元数据 | `scripts/ai-content-core.mjs` | 禁止在 `web3-mcp-server.mjs`、`server/web3-api.mjs`、`openapi.mjs`、`verify-ai-entrypoints.mjs` 中各自硬编码角色/语言/工具清单 |

---

## 4. 状态所有权地图（State Ownership Map）

| 状态域 | 权威持有者 | 持久化 Key | 持久化字段 | 边界约束 |
| --- | --- | --- | --- | --- |
| **当前语言 (`lang`)** | React Router URL (`/:lang/...`) + `LanguageProvider` | 无（URL 驱动） | 无 | URL 是语言的唯一事实源，`i18next` 单向同步自 URL |
| **当前模块/课时** | React Router URL (`/:lang/learn/:moduleId/:lessonId`) | 无（URL 驱动） | 无 | 禁止在 Zustand store 中镜像冗余的 `activeModule` / `activeLesson` |
| **暗色/亮色主题** | `useThemeStore` (`src/store/useThemeStore.js`) | `web3-theme-store` | `{ theme }` | `index.html` 首屏防闪烁脚本与 `ThemeApplier` 同步 `html.dark` |
| **学习进度与成就** | `useUserStore` (`src/store/useUserStore.js`) | `web3-user-store` | `progress`, `earnedBadges`, `totalExperience`, `userTitle`, `studyStreak`, `lastStudyDate`, `quizScores`, `firstActivityTimestamp` | 导入/导出必须经 `mergeProgress.js` 归一化校验，保持向后兼容 |
| **课程内容与图片元数据缓存** | `useContentStore` (`src/store/useContentStore.js`) | 仅内存会话缓存 | 无 | 封装多源回退读取、并发请求去重、LRU/容量淘汰及 `image-metadata.json` 单例缓存 |
| **全局搜索弹窗与历史** | `useSearchStore` (`src/store/useSearchStore.js`) | `web3-search-store` | `{ searchHistory }` | 仅持有开关状态、查询词与历史记录；派生匹配列表与高亮索引归属 `SearchDialog` 本地计算 |
| **AI 助教配置** | `useAppStore` (`src/store/useAppStore.js`) | `web3-app-store` | `{ geminiApiKey, apiKeySet }` | `geminiApi.js` 通过 Store 单一入口读取 Key，禁止绕过 Store 手写 `localStorage` JSON 解析 |

---

## 5. 对外兼容契约（不可破坏边界）

任何重构或并行开发必须保留以下公开契约：

1. **公开 URL 与 SEO 路径**：`/:lang`（`zh` / `en`）前缀下的全部页面路径、旧版无前缀路径重定向（如 `/dashboard` → `/zh/dashboard`）、`sitemap.xml`、`robots.txt`、`og/*.png`。
2. **本地存储数据兼容性**：`web3-user-store`、`web3-theme-store`、`web3-search-store`、`web3-app-store` 的 `localStorage` key 与 JSON 结构，以及进度导出 JSON `{ version: 1, exportedAt, data }` schema。
3. **AI-Native 公开契约 v1.0.0**：
   - 公开路径：`ai/manifest.json`、`ai/content-index.json`、`ai/llms.txt`、`public/llms.txt`、`public/ai/manifest.json`、`public/ai/content-index.json`。
   - MCP Server：6 个本地免费只读工具名、2 个 `web3://` 资源 URI、2 个 Prompt 名。
   - Public REST API v1：`/api/v1`、`/api/v1/manifest`、`/api/v1/lessons`、`/api/v1/lessons/:lang/:moduleId/:lessonId`、`/api/v1/search`、`/api/v1/glossary`、`/api/v1/learning-path`、`/api/v1/openapi.json`。
4. **i18n 调用约定**：组件内统一保持 `t('section.key')` 点分键调用风格，`src/i18n/locales/en/*.json` 与 `zh/*.json` 保持 100% 键集合对齐。

---

## 6. 多 Agent 并行开发协作指南

为了支持多个 Agent 在独立 Git worktree 中无冲突并行演进：

1. **新增课程章节**：只需修改 `zh/` & `en/` Markdown、`src/config/courseData.js`（及可选 `quizData.js` / `badgeData.js`），运行 `npm run ai:index && npm run ai:publish && npm run ai:verify`；路由、Sitemap、OG 图、预渲染与全局搜索自动生效。
2. **新增独立页面或新实验室**：
   - 在 `src/features/<feature-name>/` 内聚实现纯领域逻辑与测试；
   - 在 `src/pages/<PageName>.jsx` 使用统一的 `<PageHeader />` 与 `<SeoHead />` 组装视图；
   - 在 `src/i18n/locales/{en,zh}/<section>.json` 添加双语文案；
   - 在 `src/config/routeManifest.js` 注册路由元数据并在 `src/routes/index.jsx` 绑定懒加载组件。
3. **提交前门禁**：统一执行 `npm run lint && npm test && npm run ai:verify && npm run build`。架构契约测试会自动拦截循环依赖、跨层违规引用、路由遗漏、i18n 键值失配与过期域名硬编码。
