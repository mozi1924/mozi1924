# GEMINI.md — mozi1924 Monorepo AI 协作手册

本文件是面向 AI 编程助手（及开发者）的项目指南，说明仓库架构、编译部署流程、常见改动入口与关键注意事项。

> [!IMPORTANT]
> 根目录的 `README.md` 是 GitHub 个人主页 Profile README（`mozi1924/mozi1924` 为特殊仓库），**切勿当作项目技术文档覆盖或改写**。

---

## 1. 仓库架构（Monorepo）

本项目是基于 **pnpm workspace** 的 Astro 7 + Tailwind CSS v4 Monorepo，包含两个独立部署的网站和一个共享 UI 包：

```text
mozi1924/
├── apps/
│   ├── web/          # @mozi/web — 主站 https://mozi1924.com（博客、文章、专题页、工具、评论 API）
│   └── hub/          # @mozi/hub — 开源项目聚合站 https://hub.mozi1924.com（自动同步 GitHub 仓库）
├── packages/
│   └── ui/           # @mozi/ui  — 共享组件、暗色设计 Token、身份配置 (SSOT) 与置顶项目数据
├── .github/workflows/
│   ├── deploy-main.yml      # 主站构建、部署 Cloudflare Pages & Wayback 归档
│   ├── deploy-hub.yml       # 每日定时 / Push 同步 GitHub 仓库并部署 Hub
│   └── archive-wayback.yml  # 手动触发 Wayback Machine 归档
├── pnpm-workspace.yaml      # Workspace 定义与 catalog 统一依赖版本
└── .nvmrc                   # Node 22.12.0
```

### 技术栈要点
- **包管理与运行时**：Node.js `22.x` + `pnpm@12.16.1`。核心依赖（`astro`, `tailwindcss`, `typescript`, `@astrojs/check`, `@astrojs/sitemap` 等）在根目录 `pnpm-workspace.yaml` 的 `catalog:` 中统一管理，子包通过 `"catalog:"` 引用。
- **Tailwind CSS v4**：无 `tailwind.config.*`，通过 `@tailwindcss/vite` 加载。主站 `apps/web/src/styles/global.css` 使用 `@source "../../../../packages/ui/src";` 扫描共享包样式。
- **主站渲染模式 (`@mozi/web`)**：`output: "static"` 静态优先 + `@astrojs/cloudflare` 适配器处理按需 SSR API 路由（`/api/comments`、`/api/avatar`），结合 Cloudflare D1 (`DB`)、KV (`SESSION`)、Turnstile 与 Pagefind 客户端全文搜索。
- **Hub 渲染模式 (`@mozi/hub`)**：纯静态 Astro 站点，构建前运行 `apps/hub/scripts/sync-repos.mjs` 从 GitHub API 拉取 `@mozi1924` 和 `MoziToolKit` 组织的公开仓库及 README。

---

## 2. 常用命令

所有命令默认在仓库根目录执行：

```bash
# 安装依赖（严格遵循锁文件）
pnpm install --frozen-lockfile

# 本地开发
pnpm dev          # 启动主站 @mozi/web (astro dev --host)
pnpm dev:web      # 同上
pnpm dev:hub      # 启动 Hub @mozi/hub
pnpm dev:all      # 并行启动所有 apps/*

# 类型与 Astro 检查（修改代码后必须运行）
pnpm check        # 检查全部（等同 pnpm check:all）
pnpm check:web    # 仅检查 @mozi/web
pnpm check:hub    # 仅检查 @mozi/hub

# 生产构建
pnpm build        # 依次构建 @mozi/web 和 @mozi/hub
pnpm build:web    # 仅构建主站（astro build → pagefind → prepare-pages-build.mjs）
pnpm build:hub    # 仅构建 Hub

# 其他工具脚本
pnpm --filter @mozi/web preview   # 使用 wrangler pages dev dist 本地预览 Cloudflare Pages 环境
pnpm --filter @mozi/web new       # 交互式创建新博客或文章脚手架
pnpm sync:hub                     # 同步 GitHub 仓库与 README 到 apps/hub
pnpm archive:web                  # 将变更页面提交到 Wayback Machine
```

### `@mozi/web` 特殊构建流水线
`pnpm build:web` 依次执行三步：
1. `astro build`：生成 `dist/client`（静态资源）和 `dist/server/entry.mjs`（Worker 入口）。
2. `pagefind --site dist/client`：为静态页面生成搜索索引 `dist/client/pagefind/`。
3. `node scripts/prepare-pages-build.mjs`：
   - 将 `dist/client` 拷贝至 `dist/` 根目录；
   - 使用 `esbuild` 将 `dist/server/entry.mjs` 打包为 `dist/_worker.js`；
   - 生成 `dist/_routes.json`（控制哪些路径走 Worker，哪些直接走静态 CDN）；
   - 删除临时目录 `dist/client` 与 `dist/server`。

CI 构建验证产物要求：`apps/web/dist/_worker.js`、`apps/web/dist/pagefind/pagefind.js`、`apps/web/dist/_astro/`、`apps/web/dist/blogs/` 均存在。

---

## 3. 什么时候改哪里（改动速查表）

| 任务场景 | 修改位置 | 说明 |
| :--- | :--- | :--- |
| **发布/修改博客**（随笔、教程、生活） | `apps/web/src/content/blog/*.{md,mdx}` | 支持 `categories`、`disable_comments`、`translations` 等字段，Schema 见 `apps/web/src/content.config.ts`。 |
| **发布/修改深度文章/系列** | `apps/web/src/content/article/*.{md,mdx}` | 支持 `seriesIndex`、`hideComment`、`keywords`、`translations`。 |
| **修改导航栏 / 页脚链接** | `apps/web/src/menu.ts` | 导出 `NAV_LINKS` 和 `FOOTER_LINKS`。 |
| **修改全站身份、社交链接、统计 ID** | `packages/ui/src/siteConfig.ts`（SSOT）<br>`apps/web/src/config.ts` | `MOZI_IDENTITY` 是主站与 Hub 共享的单一数据源（含 GA / Clarity ID）；`config.ts` 负责主站站点元数据、作者与 Turnstile Site Key。 |
| **修改首页/Hub 置顶精选项目** | `packages/ui/src/data/pinnedProjects.ts`<br>`apps/hub/scripts/sync-repos.mjs` | `pinnedProjects.ts` 为置顶项目 SSOT；`sync-repos.mjs` 内的 `PROJECT_IMAGES` 和 `BLACKLIST` 控制 Hub 封面图与排除仓库。 |
| **修改共享 UI 组件 / 暗色主题 Token** | `packages/ui/src/`<br>`packages/ui/src/styles/base.css` | 包含品牌色 `--color-brand: #3F89FC`、背景 `--color-bg-base: #111111`、`Audiowide` 字体、Footer/BaseHead/ProjectCard 等。 |
| **修改 MoziToolKit 专题页** | `apps/web/src/pages/MoziToolKit/`<br>`apps/web/public/mtk-assets/` | 包含 Sticky Scrollytelling 管线 (`_pipeline/`)、入场动画 (`_intro/`)、Three.js + WASM 预览器 (`_viewer/`) 及组件 (`_components/`)。 |
| **修改 Mozi Rig 专题页** | `apps/web/src/pages/mozi-rig/` | 角色绑定插件介绍页、流程图 (`system-flowcharts.md`)、历史版本 (`legacy.astro`)。 |
| **修改独立工具页 / 关于页** | `apps/web/src/pages/about.mdx`<br>`apps/web/src/pages/my-mc-server/`<br>`apps/web/src/pages/text-to-archbase4-encryption-decryption/` | 各自独立的页面与本地 `_components/`。 |
| **修改评论系统 / 头像代理** | `apps/web/src/pages/api/comments.ts`<br>`apps/web/src/pages/api/avatar.ts`<br>`apps/web/src/components/blog/CommentSection.tsx`<br>`apps/web/schema.sql` | 依赖 Cloudflare D1 (`DB`) 与 Turnstile，详细接口文档见 `apps/web/docs/COMMENT_SYSTEM_API.md`。 |
| **添加旧 URL 301 重定向** | `apps/web/public/_redirects` | Cloudflare Pages 原生重定向规则（主要用于兼容旧 WordPress 路径）。 |
| **修改 Sitemap 优先级或排除页面** | `apps/web/astro.config.mjs`<br>`apps/hub/astro.config.mjs` | 内置 `filter` 和 `serialize` 逻辑，主站会自动解析 frontmatter 生成 `lastmod` 和多语言 `hreflang`。 |

---

## 4. 部署流程与 CI/CD

两个站点均托管在 **Cloudflare Pages**，通过 GitHub Actions 自动部署：

1. **主站 (`mozi1924.com`)**：
   - Workflow：`.github/workflows/deploy-main.yml`
   - 触发条件：推送到 `main` 且改动命中 `apps/web/**`、根目录 `package.json` / `pnpm-lock.yaml` / `pnpm-workspace.yaml` 或该 workflow 文件；也支持手动 `workflow_dispatch`。
   - 部署目标：Cloudflare Pages 项目 `mozi1924`。
   - 后置动作：部署成功等待 10 秒后，自动运行 `archive` 脚本将本次变更的页面提交到 Wayback Machine。
2. **开源 Hub (`hub.mozi1924.com`)**：
   - Workflow：`.github/workflows/deploy-hub.yml`
   - 触发条件：每日 UTC `00:00`（北京时间 `08:00`）定时执行，或推送到 `main` 且命中 `apps/hub/**`、根依赖文件或该 workflow；支持手动触发。
   - 流程：先执行 `node apps/hub/scripts/sync-repos.mjs` 同步最新 GitHub 仓库数据，再执行 `check` → `build` → 部署到 Cloudflare Pages 项目 `hub-mozi1924-com`。

---

## 5. 关键注意事项（Gotchas）

1. **只改 `packages/ui/**` 不会自动触发 CI 部署**
   - `deploy-main.yml` 和 `deploy-hub.yml` 的 `on.push.paths` 目前只监听了各自的 `apps/*` 与根配置文件，**未包含 `packages/ui/**`**。
   - 若仅修改了 `packages/ui`，推送后需在 GitHub Actions 手动触发对应 workflow（或在提交前确认是否要将 `packages/ui/**` 加入触发路径）。
2. **新增动态 SSR 路由必须同时做两件事**
   - 在页面/端点文件顶部显式声明 `export const prerender = false;`。
   - 检查 `apps/web/scripts/prepare-pages-build.mjs` 中的 `_routes.json` `include` 列表（目前仅包含 `/api/*`、`/_image`、`/_server-islands/*`）；如果新路由不在 `/api/*` 下，必须同步添加到 `include`。
3. **不要把 Secrets 写入代码或 `wrangler.toml`**
   - `apps/web/wrangler.toml` 仅声明非敏感的 D1 (`DB`) 和 KV (`SESSION`) 绑定。
   - `TURNSTILE_SECRET_KEY`、`EMAIL_API_KEY`、`NOTIFY_FROM`、`NOTIFY_TO`、`CF_ZONE_ID`、`CF_API_TOKEN` 等密钥均在 Cloudflare Pages Dashboard 配置。
4. **本地预览与 Wrangler 残留目录**
   - 运行 `wrangler pages dev` 或部署前，需确保清理 `apps/web/.wrangler/deploy`（`preview` 脚本和 CI 已自动处理）。
5. **内容 Frontmatter 规范**
   - `date` 和 `modDate` 使用 `YYYY-MM-DD` 字符串格式（`astro.config.mjs` 的 Sitemap 生成器依赖正则解析该格式）。
   - 多语言互链通过 `translations: [{ lang, slug }]` 声明，同时会影响页面切换与 Sitemap `hreflang`。

---

## 6. AI 协作约定

- **改动后必验**：
  - 修改 `apps/web` 后运行 `pnpm check:web`；涉及构建/路由/脚本/资源变更时运行 `pnpm build:web`。
  - 修改 `apps/hub` 后运行 `pnpm check:hub`（必要时 `pnpm build:hub`）。
  - 修改 `packages/ui` 后运行 `pnpm check:all`。
- **Git 提交规范**：遵循 Conventional Commits，常见 scope 如 `feat(web): ...`、`fix(mtk): ...`、`refactor(ui): ...`、`chore(hub): ...`。
- **保持风格一致**：主站与 Hub 均采用暗色极简技术风（背景 `#111111`，强调色 `#3F89FC`，品牌标题字体 `Audiowide`），优先复用 `@mozi/ui` 中的组件与样式 Token。
