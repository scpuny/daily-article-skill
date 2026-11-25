---
name: daily-article
description: 每日技术文章创作编排。所有确定性能力通过远程 HTTP MCP 工具完成，本机不依赖 Python 脚本或应用目录；含完整写作、封面、归档、质检、发布流程与失败容错。
---

# 每日创作编排 · HTTP MCP 通用模板

> 这份是**通用执行清单**，不含任何账号、品牌与真实路径。复制成一份 Skill 后，定时任务即可照着跑：
>
> ```bash
> mkdir -p ~/.workbuddy/skills/daily-article
> cp references/daily-workflow.md ~/.workbuddy/skills/daily-article/SKILL.md
> ```
>
> 占位符（复制后替换）：
> - `MCP_URL` = 远程 MCP 端点，如 `http://192.168.1.11:8732/mcp`
> - `ADMIN_URL` = 管理台，如 `http://192.168.1.11:8731/manage`
>
> **本机零 Python 依赖**：所有 `wb_*` 工具走 HTTP，服务端的 `src/`、`scripts/`、`data/` 不要求存在于本机；
> 没有 CLI 回退。MCP 连接需要在 WorkBuddy 的 `~/.workbuddy/mcp.json` 中注册为 `type: http`。

---

## 0. 职责边界

本工具**不写文章、不联网检索、不画图**——这些由 Agent 自身能力完成。
服务端只提供确定性能力：策略计算、配置/主题、归档、封面生成、资源写入、质量闸门、排版渲染、建草稿、画廊、统计、运行台账、对账。

## 1. 每次运行前检查

| 检查项 | 不通过时 |
|---|---|
| `wb_*` 工具已注册且可调用 | 按第 8 节容错：探活 → 写失败台账 → 停止，不建草稿 |
| `wb_get_config` 返回的配置可读，`autoPublish` 符合预期 | `true` = 写完自动建草稿；`false` = 只生成文章，由人在管理台点发布 |
| 公众号登录态有效、出网 IP 在白名单 | 草稿接口会失败，按第 8 节写失败台账 |
| 凭据只保存在服务端 `data/secrets.json` | **绝不**写进文章、日志、汇报或工具参数回显 |

## 2. 执行顺序（不可跳步）

1. **取写作策略（首步，必调）**：`wb_get_strategy`
   - 内部扫描服务端下载目录新增导出并产出 `version` / `confidence` / `constraints[]` / 句式权重。
   - `constraints[]` 必须**逐条落实**到选题、标题句式、开头钩子、收尾。
   - `confidence=cold`（样本 < 8 篇）按冷启动基线执行，**不臆造数据、不假装已有样本**。记下 `version` 供末步登记。
   - 本机 `~/Downloads` 的文件服务端扫不到：请在 `ADMIN_URL`「导入数据」上传。
2. **读配置与主题**：`wb_get_config` / `wb_get_theme`（取 `tokens` 与 `cssVars`）/ `wb_next_topic`。
   - 写作主线：后端工程化 · 可复用架构方案；三个子系列约 60% 架构封装 / 20% AI 工程化（写成方案）/ 20% 排错或语言特性。
   - 素材不必每篇搭项目：现成项目、为文章写的最小 demo、框架源码复刻，三种都合格。
3. **外部信号（推荐）**：用 Agent 的检索能力看近 30 天同领域高互动文章 3–5 篇，只提炼标题句式 / 开头钩子 / 选题角度，调 `wb_record_signals` 登记；**不照搬内容、不编造互动数**。
4. **写作 + 封面 + 插图**：由 Agent 完成正文（1200–2500 字，标题 ≤32 字，≥1 个可运行代码示例，`<pre><code class="language-xxx">`，`:root` 用 `cssVars`）。
   - 封面：`wb_make_cover`（`title` / `slug` / `kind` / `month`），拿返回的 `pngRel` 作归档 `cover`。禁止 AI 通用插画与水印；封面不放正文最前面。
   - 文中插图：手绘 SVG → `wb_put_asset`（`path="YYYY-MM/assets/xxx-arch.svg"`），服务端自动转 PNG；0–2 张，不凑数。
5. **归档 + 画廊**：调 `wb_archive_article`（`date` / `slug` / `title` / `subtitle` / `summary` / `tags` / `htmlText` / `mdText` / `cover`），服务端写 html/md 并把记录插到 `index.json` 最前；再调 `wb_build_gallery`。已有文件默认不覆盖。
6. **质量闸门（必跑）**：`wb_lint_article`（传 `articleId: 0`）。`errors` 非空 → 修订后重检（≤2 轮）；仍不通过 → **不建草稿**，写失败台账。
7. **建公众号草稿**（仅 `autoPublish=true`）：`wb_publish_article`（可先 `dryRun: true` 看排版）。只建草稿不群发；原创需后台手动勾选。
8. **台账与特征（必做）**：`wb_write_run` 写运行台账（失败也要写）；`wb_record_features` 登记本轮特征（`strategyVersion` 取第 1 步返回值，`hypothesis` 写一句可验证假设，lint 失败加 `lintFailed:true`）。
9. **汇报**：选题与支柱、`version` 与 constraints 落实情况、路径、lint 结果、`media_id` / 失败原因、台账路径、下一篇建议。

## 3. 工具速查（全部 HTTP MCP，无 CLI 等价物）

| 动作 | 工具 |
|---|---|
| 取策略 / 吸收导出 / 登记信号 / 登记特征 | `wb_get_strategy` / `wb_ingest_feedback` / `wb_record_signals` / `wb_record_features` |
| 配置 / 主题 / 下一篇 | `wb_get_config` / `wb_list_themes` / `wb_get_theme` / `wb_save_theme` / `wb_next_topic` |
| 文章读取 / 归档 / 画廊 | `wb_list_articles` / `wb_get_article(includeHtml:true)` / `wb_archive_article` / `wb_build_gallery` |
| 封面 / 插图 | `wb_make_cover` / `wb_put_asset` |
| 质检 / 预览 / 发布 / 对账 | `wb_lint_article` / `wb_render_preview` / `wb_publish_article` / `wb_reconcile_drafts` |
| 统计 / 台账 | `wb_get_stats` / `wb_write_run` / `wb_list_runs` |

## 4. MCP 注册（HTTP）

把下面条目**合并**进 `~/.workbuddy/mcp.json` 的 `mcpServers`（不要覆盖已有条目），然后在连接器管理里信任并启用：

```json
{
  "mcpServers": {
    "yizhima": {
      "type": "http",
      "url": "<MCP_URL>",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

## 5. 硬约束

1. 不改动历史文章与已有配图；不覆盖任何已存在图片（除非用户明确要求重做）。
2. 封面必须有，但绝不放正文最前面；文中插图不凑数。
3. **不群发、不自动勾原创**；不伪造统计指标、不臆造句式效果。
4. lint 有 error 不建草稿。
5. 数据读写只走 MCP；**禁止本机 Python 脚本 / CLI 回退**，不在文章里写死绝对路径。
6. `constraints[]` 逐条落实；无真实样本按冷启动基线，不编造阅读数据。

## 6. 容错（没有本地回退）

| 故障 | 处理 |
|---|---|
| 工具未注册 / 连接失败 | `curl <MCP_URL 改为 /health>` 与 `ADMIN_URL` 探活；仍不通 → 停止本轮，写失败台账并汇报 |
| 单次调用报错 | 原样重试 1 次；仍失败 → 停止相关步骤，记录原始错误；**不要用本机命令替代** |
| `wb_get_strategy` 首步失败 | 不得臆造 constraints/version；按冷启动基线须在汇报中注明「策略服务不可用」 |
| lint 不过 / 发布失败 | 不建草稿或记录 `media_id=null`；台账写 `error` |
| 归档报「文件已存在」 | 换 slug 或经用户同意传 `overwrite:true`，不自动覆盖历史 |

> 所有失败都必须经 `wb_write_run` 落台账，并在汇报里说明失败步骤与原因。
