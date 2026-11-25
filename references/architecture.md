# 架构与数据流（WeChat Article Studio）

远程 HTTP 优先的微信公众号内容运营台。一个 Docker 容器同时跑两个进程：
Web 管理台（`:8731`）与 MCP Streamable HTTP（`:8732/mcp`），共用宿主机挂载的
`articles/`（src + data + state + scripts）。Agent 本机**不需要 Python、不需要应用包**，
所有确定性能力都通过 HTTP MCP 工具完成；没有本地 CLI 回退。

## 部署与路由

- `deploy/entrypoint.sh`：先起 `src/web/admin_server.py --host 0.0.0.0 --port 8731`，
  再起 `src/app.py --mode mcp-http --host 0.0.0.0 --port 8732`（容器主进程）；
  MCP 退出则容器退出，`restart: unless-stopped` 接管。
- `deploy/docker-compose.yml`：映射 8731（管理台）/ 8732（MCP），
  `volumes: ./articles:/data/articles`，`YIZHIMA_HOME=/data/articles`，
  `YIZHIMA_MCP_TOKEN` 注入 Bearer token；healthcheck 同时探两个端口。
- `src/app.py`：`--mode web | mcp-http | mcp | cli`。本部署只用 web + mcp-http；
  stdio 与 cli 仅为旧客户端/服务端运维保留，**Agent 不得调用**。
- `src/paths.py`：可移植路径层，定位 `data/`（配置/文章/主题）与 `state/`（运行态/登录态/缓存）。
- `src/mcp/server.py`：22 个工具，全局串行锁保护共享 data/state；`GET /health` 探活。

## 三大页面（Vue 3 + Vite + TS）

前端是 `web/` 下的 Vue 3 工程，3 个独立构建入口；后端 `src/web/admin_server.py` 优先 serve
`web/dist/`，产物缺失时回退旧单文件 `src/web/admin_*.html`。改前端后跑
`cd web && npm run build` + `bash scripts/deploy_web.sh`。

| 路由 | Vue 入口 | 旧版回退文件 | 作用 |
|------|----------|--------------|------|
| `/` | `web/index.html` → `src/App.vue` | `admin_ui.html` | 内容运营大屏：六个视图图表墙（含内容诊断）、文章矩阵 |
| `/manage` | `web/manage.html` → `src/ManageApp.vue` | `admin_manage.html` | 文章管理：左列表 + 右预览 + 主题切换 + 一键发布草稿 + 登录态弹窗 + 数据导入 |
| `/settings` | `web/settings.html` → `src/SettingsApp.vue` | `admin_settings.html` | 系统设置：选题/读者/篇幅/配图/发布开关/主题/凭据 |

- `web/src/api.ts` / `types.ts`：类型化 fetch 与共享数据契约；`web/src/engine/*.ts`：由旧内联
  脚本机械平移的引擎（tracked via `@ts-nocheck`），写响应式 `store*.ts`，Vue 模板以 `v-html`
  承接，保证 UI 零回归；管理/设置引擎用动态 import 按需加载。
- `/assets/*`（Vite hash 产物）返回 `public, max-age=31536000, immutable`；HTML 仍 `no-store`。

## HTTP MCP 工具（22 个，Agent 唯一通道）

| 类别 | 工具 |
|------|------|
| 配置/主题 | `wb_get_config` `wb_list_themes` `wb_get_theme` `wb_save_theme` |
| 文章 | `wb_list_articles` `wb_get_article(includeHtml:true)` `wb_archive_article` `wb_build_gallery` |
| 配图 | `wb_make_cover`（SVG+1536×1024 PNG） `wb_put_asset`（SVG→PNG，自动防覆盖） |
| 质检/发布 | `wb_lint_article` `wb_render_preview` `wb_publish_article` `wb_reconcile_drafts` |
| 策略闭环 | `wb_get_strategy` `wb_ingest_feedback` `wb_record_signals` `wb_record_features` |
| 选题/统计/台账 | `wb_next_topic` `wb_get_stats` `wb_write_run` `wb_list_runs` |

写入全部发生在服务端挂载目录：文章到 `data/content/<YYYY-MM>/`，记录插入 `data/index.json`
最前（id=0 最新）；封面/插图到同目录 `assets/`；工具默认拒绝覆盖已有文件。
`wb_get_config` 返回的 `_paths` 是服务端路径，只用于核对，不要拼成本机路径。

## 核心模块（`src/core/`）

- `mp_session.py`：扫码登录（scan-login 三通道轮询 → `state/mp_session.json`，chmod 600）、
  明细/总表 xls 下载。登录态与账号解耦：`login_appid` 读 `secrets.json`。
- `publish_wechat.py`：把文章 HTML 整理成草稿并提交公众号草稿箱（非群发）。
- `stats_provider.py`：解析 `total_*.xls` 指标并 UPSERT `state/stats_cache.json`；
  `snapshot()` 供大屏首屏。
- `strategy_engine.py`：从 `strategy_log.jsonl` / `feedback.jsonl` / `external_signals.jsonl`
  派生标题句式/钩子/支柱约束；`data_health()` + `repair_data()` 做一致性体检与自愈。
  纯标准库、确定性、**不调用任何模型 API**。
- `account.py`：从文章链接提取 `__biz`、合并 `appId`，跨账号导入只告警不覆盖。
- `theme_manager.py`：主题 token 体系（22 个），`build_gallery.py`：静态画廊导出。

## 公众号代码块空白策略（易踩坑）

微信编辑器会 trim「独立的空白 `<span>`」，`SELECT id` 会变成 `SELECTid`。
`publish_wechat.py` 现按三条规则渲染：

1. `highlight_code()` 把空白攒进 `pending`，并入相邻彩色 token，**绝不产生纯空白 span**；
2. `_esc_code()` 先 HTML 转义再插入实体，空格/tab 输出 `&nbsp;`（不会二次转义成 `&amp;nbsp;`）；
3. 代码行 `<div>` 带 `white-space:pre-wrap;word-break:break-all` 双保险。

Agent 侧用 `wb_render_preview` 看排版文本；服务端回归脚本 `scripts/check_code_spacing.py`
逐行比对源 `<pre>` 与渲染产物，缺空格即 exit 1。

## 关键数据流

1. **登录**：管理台扫码 → `state/mp_session.json` → 下载/发布复用同一 token+Cookie。
2. **导入**：在管理台上传 `total_*.xls` → `import_csv` → UPSERT `state/stats_cache.json`
   （服务端扫不到 Agent 本机 `~/Downloads`）。
3. **写作闭环**：`wb_get_strategy` → Agent 写作 → `wb_make_cover`/`wb_put_asset` →
   `wb_archive_article` → `wb_lint_article` → `wb_publish_article` →
   `wb_record_features` + `wb_write_run`。
4. **策略**：导入反馈 → `strategy_engine` 落盘 `writing_strategy.json` → 大屏/管理页展示。

## 容错边界

工具失败 → 探活 `/health` 与 `/manage` → 原样重试 1 次 → 仍失败写失败台账（`wb_write_run`
含 `error`）并如实汇报；**禁止改用本机命令或直接读本地文件代替**。
`wb_get_strategy` 首步失败不得臆造 constraints/version；lint error 绝不绕过建草稿。

## 隐私边界

- 凭据 `data/secrets.json`、登录态 `state/mp_session.json`、`__biz`、真实文章
  `data/content/`、真实反馈/策略台账 —— **均不进包**，且被 `.gitignore` 排除。
- 包内品牌名统一泛化为「内容运营台」；`secrets.json` 仅以 `.example` 模板形式提供。
- 分发包本身不含真实数据；部署方自行把自己公众号的凭据与数据放到服务端挂载目录。
