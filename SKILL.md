---
name: wechat-article-studio
description: "Operate a WeChat Official Account content pipeline through a remote HTTP MCP service (Web console on :8731, MCP on :8732/mcp, Docker Compose). Use it for writing-strategy feedback, article preview, archive/cover generation, quality gates, draft publishing, stats and run logs. The agent needs no local Python scripts or app checkout: every deterministic operation goes through HTTP MCP; failures must be logged and reported, never silently replaced by local CLI fallbacks."
agent_created: true
---

# WeChat Article Studio（微信公众号内容运营台）

## Overview

A **remote-HTTP-first** console for operating a WeChat Official Account content pipeline.
The application runs as a Docker Compose service on a host (default: management UI on
`:8731`, MCP Streamable HTTP on `:8732/mcp`, sharing one mounted `articles/` volume).
The agent's machine needs **no Python, no app checkout, no local scripts**: every
deterministic operation is an HTTP MCP tool call (`wb_*`).

The skill still packages the full sanitized application under `assets/app/` for
self-hosting/redeployment. **No credentials or real account data are bundled** —
`secrets.json`, `state/`, and runtime caches are excluded and gitignored.

## When to use

- Operate the already-deployed remote service (write strategy → archive → lint → draft → ledger).
- Set up / redeploy the self-hosted service with Docker Compose (Web :8731 + MCP :8732).
- Explain QR login, egress-IP whitelist, data import, chart wall, or the strategy loop.
- Diagnose remote failures using the health endpoints and the run ledger.

## Quick start (for the agent)

1. Confirm the `yizhima` HTTP MCP connector is registered in `~/.workbuddy/mcp.json`
   (`type: http`, URL `http://<host>:8732/mcp`, Bearer token in `headers`).
2. Probe both services before any write: `GET /health` on the MCP port and
   `GET /manage` on the Web port. If either fails, follow the **Failure policy** below.
3. Daily flow (`wb_*` tools only): `wb_get_strategy` → `wb_get_config` / `wb_get_theme`
   → write + `wb_make_cover` / `wb_put_asset` → `wb_archive_article` + `wb_build_gallery`
   → `wb_lint_article` → `wb_publish_article` → `wb_record_features` + `wb_write_run`.
4. Open `http://<host>:8731/manage` for QR login, data import, or manual draft publishing.

**Never** fall back to a local `python3 src/app.py ...` command when a tool fails —
there is no local data copy and no CLI parity guarantee.

## Operator guide (when the user asks "how do I use this")

**Two modes — the scheduled one is OPTIONAL.** Walk the user through `README.md`
chapters 1 → 2 → 3 (manual) or 4 (scheduled); do not start with architecture.

- **Manual (default)**: the console is a **remote service**, not a local process.
  Installing this skill creates no buttons and runs nothing locally. Open `/manage`:
  select an article → preview → 「一键发布到公众号」 (creates a **draft only**, never a
  mass-send; originality flag must be ticked manually in the MP backend). The user writes
  the article, or asks the agent to write one via HTTP MCP tools on demand.
- **Data backfill** (optional, `/manage`): **no publish-age gate** — any article with a
  known msgid can be fetched the day it is published. A `settled` flag (< 7 days) is only
  a tooltip hint that numbers may still grow; use「↻ 重拉」to refresh. The first successful
  fetch marks the article as collected, so the default batch only picks up never-fetched
  ones. Already-collected articles stay re-fetchable via card「↻ 重拉」or sidebar
  「重拉定格」; both overwrite the detail/profile fields and require confirmation.
  **Large archives are capped server-side**: max 10 articles per HTTP request, max 60
  per task plan (newest first, overflow resumed on the next click), one batch at a time
  (mutex), and ≥1s between articles. The UI splits into chunks of 5 with a live progress
  bar, a stop control and a resumable queue in sessionStorage.
  The ledger is **one row per article**, with two coexisting sources: `read`/`share`
  from the total-table export, interaction / channel / profile fields from the
  per-article detail. The detail's own read count is kept as `detailRead` and never
  overwrites `read`; each row also records `detailFrom` + `detailFetchedAt`. The
  dashboard shows both source timestamps and the read-count drift count. A mismatch
  between the two counts is normal (different export times), not a bug.
  See README chapter A-2 and §七.
- **Scheduled**: a WorkBuddy recurring automation (e.g.
  `FREQ=DAILY;BYHOUR=9;BYMINUTE=0`) with `cwds` = the app working directory and a prompt
  that loads a daily authoring skill. A generic, credential-free template ships at
  `references/daily-workflow.md`; copy it to
  `<APP_HOME>/.workbuddy/skills/daily-article/SKILL.md` or
  `~/.workbuddy/skills/daily-article/SKILL.md` **before** creating the automation.
  It needs the machine awake and WorkBuddy running at that time. The template uses
  **HTTP MCP tools only** — no local scripts, no CLI fallback. `autoPublish=false` →
  only generate the article, operator publishes manually. Pausing the automation returns
  to manual mode with no data loss; both share the remote `data/`.

**Facts to state up front**: the service runs in Docker (Python 3.11, `requests` + `xlrd`
+ `librsvg2-bin` installed); the agent machine needs no Python at all. Server-side
`data/secrets.json` must be created from `secrets.json.example`. The draft API checks
the **server's egress IP** (shown in the login modal), not the browser IP. Never put
real credentials into articles, logs, reports, or tool output.

## Core capabilities

1. **Article management & preview** (`/manage`): left list + right live preview +
   theme switcher; one-click "发布到公众号" creates an MP draft (not a direct publish).
2. **QR-code login** (login modal): uses the MP backend's own scan-login flow — no
   enterprise certification, no `access_token` exchange; token + Cookie persist to
   `state/mp_session.json` (chmod 600). A `cURL` fallback covers multi-account / SMS
   second-factor cases.
3. **Egress IP display**: the modal shows the server's **outbound public IPv4** so the
   operator can whitelist it in the MP admin (草稿推送受 IP 白名单限制).
4. **Data import** (`total_*.xls`): parses MP reach/engagement metrics; merges into
   `state/stats_cache.json` without overwriting existing rows (UPSERT by date+title).
5. **Writing-strategy feedback loop** (`src/core/strategy_engine.py`): derives title /
   hook / pillar rules from imported feedback; pure stdlib, deterministic, **no model API
   calls**. Surfaced on `/` and `/manage`.
6. **Theme customization** (`src/core/theme_manager.py`): built-in + custom themes with
   22 design tokens, editable in `/settings`.
7. **HTTP MCP service** (`src/mcp/server.py`, 22 tools): the single channel for agent
   operations — strategy/config/theme, list/get article, **archive article + make cover +
   put asset**, lint, preview, publish, gallery, stats, run ledger, reconciliation.
   Streamable HTTP at `:8732/mcp` with optional Bearer auth (`YIZHIMA_MCP_TOKEN`),
   global lock for concurrent sessions, `GET /health` for probes. stdio remains only
   as a compatibility transport for old clients; **do not use it in this deployment**.
8. **Web console** (`:8731`): `/`, `/manage`, `/settings`. The three pages are a
   **Vue 3 + Vite + TypeScript** app under `web/` (3 independent build entries, shared
   typed API layer in `web/src/api.ts` + types in `web/src/types.ts`, dynamic-import chunks
   for manage/settings engines). Build with `cd web && npm install && npm run build`;
   output lands in `web/dist/`. The Python backend (`src/web/admin_server.py`) serves
   `web/dist/` when present (with `immutable` long-cache for hashed `/assets/`) and
   transparently falls back to the legacy single-file HTML (`src/web/admin_*.html`) when
   `dist/` is absent — so an unbuilt checkout still works. Deploy with
   `bash scripts/deploy_web.sh`; everything is served by the same container against the
   same mounted volume.

## Content strategy (vertical mainline + complete solutions)

The optional daily-writing agent (project-level `daily-article` skill) follows a
**vertical mainline** — backend engineering / reusable architecture — with three
sub-series at roughly 60% architecture wrappers, 20% AI engineering (must be framed
as a real-project solution, never a tool intro), 20% debugging or language notes.
Pillar A/B/C/D rotation still applies but only inside this mainline. Material for a
post comes from one of three tiers: (A) an existing own project, (B) a small runnable
demo written for the article, or (C) a minimal re-implementation of framework source
code — **no need to build a new project per article**. Acceptance bar: the reader can
copy away a complete structure, not a single tip.

Title formula: `concrete technical object + deliverable/action`. Blocked by lint:
obscure product name leading, pure-question suspense, hype ("99% don't know"), and
stacked "5 tricks / 6 steps" phrasing (external-signal weight is high but own-sample
data does not support it).

Covers are generated server-side by `wb_make_cover` as **hand-drawn SVG technical
diagrams** (mechanism sketch + anchor text + active-theme colors → 1536×1024 PNG), not
generic AI illustrations — no neon robots, no watermarks. Architecture diagrams are
written with `wb_put_asset` (SVG → PNG on the server). The agent sends only text/parameters.

## Architecture (see references/architecture.md for detail)

```
deploy/
├── Dockerfile            # python:3.11-slim + requests/xlrd/librsvg2
├── docker-compose.yml    # ports 8731 (web) + 8732 (MCP), volume ./articles
└── entrypoint.sh         # starts both processes against the same mount

assets/app/               # sanitized bundle (for self-hosting, not needed by agent)
├── src/app.py            # --mode web | mcp-http | mcp | cli
├── src/paths.py          # portable path resolution (data/ + state/)
├── src/web/admin_server.py   # ThreadingHTTPServer, all /api/* endpoints
├── src/web/admin_*.html       # dashboard / manage / settings UIs
├── src/mcp/server.py     # 22 HTTP MCP tools + health/session handling
├── scripts/              # make_cover / check_code_spacing (server-side only)
├── src/core/
│   ├── mp_session.py    # scan-login, token persistence, xls download
│   ├── publish_wechat.py# draft creation from article HTML
│   ├── stats_provider.py# import_csv / snapshot / local_metrics
│   ├── strategy_engine.py# feedback → rules, data_health / repair
│   ├── account.py       # appId / __biz identity (decoupled, config-driven)
│   ├── theme_manager.py # theme tokens
│   └── build_gallery.py # static gallery export
└── data/                # config.json, themes.json, index.json([]), secrets.json.example
```

Key decoupling point: account identity (`login_appid`, `__biz`) is **config/data driven**,
never hardcoded — swap accounts by editing `data/secrets.json` + `data/config.json`.

## Configuration

- `data/config.json` — topics, audience, wordRange, author, themeName, publishTarget,
  autoPublish. `author` is the byline shown on published drafts.
- `data/secrets.json` — **not bundled**; `appId` + `appSecret` only. Required for
  server-side draft APIs; QR login does not need `appSecret`. The legacy MP
  statistics API is no longer used; reach data comes from web-console exports.
- `data/themes.json` — theme definitions (safe to ship).

## Dashboard chart wall

All five tabs now render a chart wall: 8 charts in a 4x2 grid on wide screens, 9 in
3x3 only below 1280px (where the page is allowed to scroll). The old fixed-height three-panel layout crammed long text and
tables into 520px and left the article cover marquee crowding the bottom, so it was
retired for every view (not just "内容生产"). Examples: cumulative word curve / radar /
rose / heatmap for 内容生产; daily read trend / channel donut / read-vs-share scatter /
15-day heatmap for 传播表现; sample funnel / confidence gauge / weight bars for
写作策略; version growth / sticky-score TOP8 / hypothesis status for 策略演进;
attribution funnel / hit-vs-control bars / distance-to-threshold for 归因矩阵.
All inline SVG/CSS computed from the local ledger and strategy snapshots — no chart
library, no network calls, no fabricated numbers (there is deliberately no
"articles per day" bar chart, since one article is published per day).

Short viewports (<=820px tall, e.g. 1366x768 projectors) compress the KPI row and the
article marquee so the wall still fits one screen without scrolling. The chart cell is
`container-type:size` + `overflow:hidden`: HTML-based bar charts (tag heat, weekly
momentum) shrink their font/gap via `@container (max-height:...)` rules instead of
overflowing upward and covering the card title — this was a real bug at 1366x768.
Bars with `vals:true` print every value on top of the bar (a 2% open-rate bar is
otherwise invisible next to a 97% share bar), and attribution hit/control bars use
`#1命中 / #1控制` group indices because long instruction names truncate identically.
The header is a single row: brand, five view tabs, data-source status, every action
(import / clear / article manager / settings) and the clock. Each wall has a title
row with KV badges (five, or three when it also holds operations) — there is no STEP
bar. KPI cards carry mini area line charts only in the two views with a genuine daily
time series. The bottom article-cover marquee is shown on every tab; it was shortened
to 180px so the chart wall can take the remaining viewport height (`.dash` is
`height:100vh` with a `minmax(0,1fr)` middle row), which removes full-screen
scrolling. Operations (align ledgers / write rules / rollback on 策略演进,
drill-down selector on 归因矩阵) live at the right of the title row, and chart marks
expose hit/control article counts on hover.

## Known pitfall: code-block spacing in drafts

WeChat's editor trims whitespace-only `<span>`s, which used to turn `SELECT id` into
`SELECTid` and `FROM orders` into `FROMorders`. `src/core/publish_wechat.py` now merges
whitespace into adjacent colored tokens and emits `&nbsp;` — never output a bare-space
span, and never pre-insert entities before `html.escape` (that produces `&amp;nbsp;`).

If a user reports lost spaces: re-publish from `/manage` (the endpoint deletes the old
draft and creates a new one); an already-broadcast article must be re-sent from the new
draft. `wb_render_preview` returns the rendered HTML for a text-level check; the
server-side regression script is `scripts/check_code_spacing.py` (run on the host, not
by the agent).

## Failure policy (no local fallback)

- Probe `GET /health` (MCP) and `GET /manage` (Web) before writes. If down, stop the run,
  log a failed ledger via `wb_write_run` (with `error`), and report the endpoint + cause.
- Retry a failed tool call **once**; on repeated failure, stop that step and report the
  raw error. **Never** substitute a local `python3 src/app.py ...`, a direct file read,
  or an invented result.
- `wb_get_strategy` is mandatory first: if it fails, do not fabricate `constraints[]` or
  `strategyVersion`. Mark the run as cold-start/unavailable in the ledger and report it.
- Lint errors never get bypassed: revise and recheck (≤2 rounds), otherwise no draft.
- Archive/cover/asset tools refuse to overwrite existing files by default: use a new
  slug or get explicit user approval for `overwrite:true`.

## Privacy & distribution notes

- The package contains **zero** real credentials, tokens, Cookies, `__biz`, article
  content, or author identity. Brand strings were generalized to "内容运营台".
- `data/secrets.json`, `state/`, and all runtime JSON/JSONL caches are excluded and
  gitignored. A fresh install starts empty; the operator supplies their own account.
- To re-package after code changes: `python3 scripts/build_skill.py --src /path/to/articles`
  — regenerates the sanitized `assets/app/` and `dist/wechat-article-studio.zip`, and
  aborts if a privacy scan finds real credentials or article data.
