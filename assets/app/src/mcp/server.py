#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""内容运营台 · MCP 服务（stdio / Streamable HTTP 双传输，仅 Python 标准库，零第三方依赖）。

承载确定性本地能力：数据读写、写作策略计算、主题、质量闸门、渲染、发布、统计、台账、对账。
**不放写作 / 联网搜索 / 画图** —— 那些由 Agent 自带能力完成，避免依赖按量付费模型 API。

协议：JSON-RPC 2.0。
  - stdio    ：MCP 2024-11-05，newline-delimited（兼容 Content-Length 头）
  - http     ：MCP Streamable HTTP（2025-03-26），POST /mcp 返回 application/json；
               GET /mcp 为可选 SSE 通知流；DELETE /mcp 关闭会话。
两种传输共用同一个 dispatch 与工具实现。HTTP 模式用全局串行锁保护文件读写，
多个 WorkBuddy 会话共用同一份 data/state，避免并发写 JSON 丢数据。
stdout 只输出协议消息；所有日志 / core 模块的 print 一律重定向到 stderr。

启动：
  PY articles/src/mcp/server.py --home articles                        # stdio
  PY articles/src/mcp/server.py --home articles --transport http --port 8732
注册到 WorkBuddy（~/.workbuddy/mcp.json，改完需在连接器面板重新点「信任」）：
  stdio: {"command":"<PY>","args":["<绝对路径>/articles/src/app.py","--mode","mcp","--home","<绝对路径>/articles"]}
  http : {"type":"http","url":"http://127.0.0.1:8732/mcp"}
"""
import argparse
import base64
import contextlib
import io
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
import urllib.parse
import uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# --- 可移植引导：向上定位 src/ ---
import os as _os, sys as _sys
_d = _os.path.dirname(_os.path.abspath(__file__))
while _d != _os.path.dirname(_d):
    if _os.path.isfile(_os.path.join(_d, "paths.py")):
        break
    _s = _os.path.join(_d, "src")
    if _os.path.isfile(_os.path.join(_s, "paths.py")):
        _d = _s
        break
    _d = _os.path.dirname(_d)
for _p in (_d, _os.path.dirname(_os.path.abspath(__file__))):
    if _p not in _sys.path:
        _sys.path.insert(0, _p)
import paths

# core/ 里的确定性模块（含写作策略引擎）在任何入口下都可 import
_CORE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "core"))
if _CORE not in sys.path:
    sys.path.insert(0, _CORE)

PROTOCOL_VERSION = "2024-11-05"
HTTP_PROTOCOL_VERSION = "2025-03-26"
SUPPORTED_VERSIONS = (PROTOCOL_VERSION, HTTP_PROTOCOL_VERSION, "2025-06-18")
SERVER_INFO = {"name": "yizhima-article", "version": "2.0.0"}

# HTTP 模式下所有工具调用串行执行：多会话共用一份 data/state，防止
# index.json / writing_strategy.json 等文件被并发读写覆盖。
_TOOL_LOCK = threading.RLock()
_SESSIONS = set()


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def _json(obj):
    return json.dumps(obj, ensure_ascii=False, default=str)


# ---------------------------------------------------------------- 工具实现
def t_get_config(a):
    cfg = paths.load_config()
    if cfg.get("appSecret"):
        cfg["appSecret"] = str(cfg["appSecret"])[:6] + "***"
    cfg["_paths"] = {"home": paths.home(), "data": paths.data_dir(),
                     "state": paths.state_dir(), "content": paths.content_dir()}
    return {"ok": True, "config": cfg}


def _article_brief(i, art):
    pub = art.get("publish") or {}
    return {"id": i, "date": art.get("date"), "title": art.get("title"),
            "subtitle": art.get("subtitle"), "tags": art.get("tags"),
            "html": art.get("html"), "md": art.get("md"), "cover": art.get("cover"),
            "published": bool(pub.get("media_id")), "mediaId": pub.get("media_id", ""),
            "quality": art.get("quality")}


def t_list_articles(a):
    idx = paths.read_json(paths.index(), [])
    limit = int(a.get("limit", 20))
    return {"ok": True, "count": len(idx),
            "articles": [_article_brief(i, x) for i, x in enumerate(idx)][-limit:]}


def t_get_article(a):
    idx = paths.read_json(paths.index(), [])
    aid = a.get("id")
    if aid is None and a.get("title"):
        aid = next((i for i, x in enumerate(idx) if x.get("title") == a["title"]), None)
    try:
        aid = int(aid)
    except (TypeError, ValueError):
        return {"ok": False, "error": "需要 id 或 title"}
    if aid < 0 or aid >= len(idx):
        return {"ok": False, "error": f"id {aid} 越界（共 {len(idx)} 篇）"}
    art = idx[aid]
    out = {"ok": True, "article": dict(art),
           "htmlPath": paths.resolve(art.get("html"), True),
           "mdPath": paths.resolve(art.get("md"), True),
           "coverPath": paths.resolve(art.get("cover"), True)}
    if a.get("includeHtml") and out["htmlPath"]:
        out["htmlText"] = open(out["htmlPath"], encoding="utf-8").read()
    return out


def t_list_themes(a):
    doc = theme_manager.load()
    return {"ok": True, "active": doc["active"],
            "themes": [{"id": t["id"], "name": t["name"], "desc": t.get("desc", "")}
                       for t in doc["themes"]],
            "schema": theme_manager.schema()}


def t_get_theme(a):
    doc = theme_manager.load()
    tid = a.get("themeId") or doc["active"]
    tokens = theme_manager.resolve(doc, tid)
    name = next((t["name"] for t in doc["themes"] if t["id"] == tid), tid)
    return {"ok": True, "active": doc["active"], "themeId": tid, "name": name,
            "tokens": tokens, "cssVars": theme_manager.css_vars(tokens)}


def t_save_theme(a):
    if not a.get("themes"):
        return {"ok": False, "error": "缺少 themes"}
    doc = theme_manager.save({"active": a.get("active") or theme_manager.load()["active"],
                              "themes": a["themes"]})
    name = next((t["name"] for t in doc["themes"] if t["id"] == doc["active"]), "")
    cfg = paths.load_config()
    cfg["themeName"] = name
    paths.save_config(cfg)
    return {"ok": True, **doc, "themeName": name}


def t_next_topic(a):
    s = paths.read_json(paths.series(), {})
    pillars = s.get("pillars") or {}
    counts = {k: (v.get("count") if isinstance(v, dict) else v) or 0
              for k, v in pillars.items()}
    weakest = min(counts, key=counts.get) if counts else "A"
    return {"ok": True, "weakest": weakest, "counts": counts,
            "rotationRule": s.get("rotationRule", ""),
            "suggestion": s.get("nextSuggestion") or {}}


def t_lint_article(a):
    idx = paths.read_json(paths.index(), [])
    if a.get("articleId") is not None:
        try:
            aid = int(a["articleId"])
        except (TypeError, ValueError):
            return {"ok": False, "error": "articleId 非法"}
        if aid < 0 or aid >= len(idx):
            return {"ok": False, "error": "articleId 越界"}
        r = article_lint.lint_article(idx[aid], index=idx, strict=True)
        r["articleId"] = aid
    elif a.get("htmlPath"):
        p = a["htmlPath"]
        art = {"title": os.path.basename(p), "subtitle": "", "summary": "",
               "html": p, "md": None, "cover": None}
        r = article_lint.lint_article(art, strict=False)
    else:
        r = article_lint.check_latest(write=bool(a.get("write", True)))
    return r


def _extract(fp):
    ex = publish_wechat.Extractor()
    ex.feed(open(fp, encoding="utf-8").read())
    return ex


def t_render_preview(a):
    idx = paths.read_json(paths.index(), [])
    aid = int(a.get("articleId", article_lint.latest_index(idx)))
    if not idx or aid < 0 or aid >= len(idx):
        return {"ok": False, "error": "articleId 越界"}
    art = idx[aid]
    fp = paths.resolve(art.get("html"), True)
    if not fp:
        return {"ok": False, "error": "文章 HTML 不存在"}
    ex = _extract(fp)
    base = os.path.dirname(fp)
    image_base = a.get("imageBase")
    img_map = {}
    for b in ex.blocks:
        if b.get("type") == "figure" and b.get("img"):
            src = b["img"]
            if src in img_map:
                continue
            if image_base:
                rel = os.path.join(os.path.dirname(art["html"]), src)
                img_map[src] = image_base.rstrip("/") + "/" + urllib.parse.quote(rel)
            else:
                abs_path = os.path.abspath(os.path.join(base, src))
                img_map[src] = "file://" + urllib.parse.quote(abs_path)
    tokens = a.get("tokens")
    if not tokens:
        tokens = theme_manager.active_tokens(a.get("themeId"))
    content, applied = publish_wechat.render_with_theme(
        ex.blocks, img_map, tokens=tokens,
        kicker=ex.kicker, title=ex.title, subtitle=ex.subtitle)
    return {"ok": True, "html": content, "tokens": applied,
            "label": art.get("title", ""), "articleId": aid}


def t_publish_article(a):
    idx = paths.read_json(paths.index(), [])
    try:
        aid = int(a.get("articleId", article_lint.latest_index(idx)))
    except (TypeError, ValueError):
        return {"ok": False, "error": "articleId 非法"}
    if aid < 0 or aid >= len(idx):
        return {"ok": False, "error": "articleId 越界"}
    art = idx[aid]
    lint = article_lint.lint_article(art, index=idx, strict=True)
    if not lint["ok"] and not a.get("force"):
        return {"ok": False, "blocked": True, "reason": "lint 未通过，按规则阻断建草稿",
                "lint": lint}
    fp = paths.resolve(art.get("html"), True)
    if not fp:
        return {"ok": False, "error": "文章 HTML 不存在"}
    dry = bool(a.get("dryRun"))
    # dry-run 产物落 state/（可丢弃），绝不往文章目录里写文件
    out = (os.path.join(paths.state_dir(),
                        os.path.splitext(os.path.basename(fp))[0] + ".wechat.html")
           if dry else None)
    try:
        res = publish_wechat.publish_html(
            fp, paths.config(),
            replace=(art.get("publish") or {}).get("media_id") or None,
            title_override=a.get("title"), dry_run=dry, out=out)
    except Exception as e:
        run_log.write_run({"pillar": a.get("pillar"), "title": art.get("title"),
                           "lint": {"ok": lint["ok"], "score": lint["score"]},
                           "error": str(e)})
        return {"ok": False, "error": str(e), "lint": lint}
    if dry:
        return {"ok": True, "dryRun": True, **res, "lint": lint}
    art["publish"] = {"target": "wechat",
                      "account": paths.load_config().get("author", "内容运营台"),
                      "media_id": res.get("media_id"),
                      "publishedAt": datetime.now().strftime("%Y-%m-%dT%H:%M:%S")}
    art["quality"] = {k: lint[k] for k in ("ok", "score", "errors", "warnings", "checkedAt")}
    idx[aid] = art
    paths.write_json(paths.index(), idx)
    item, p = run_log.write_run({
        "pillar": a.get("pillar"), "theme": theme_manager.load()["active"],
        "title": art.get("title"), "articleId": aid,
        "lint": {"ok": lint["ok"], "score": lint["score"]},
        "media_id": res.get("media_id")})
    return {"ok": True, **res, "articleId": aid, "lint": lint,
            "runId": item["runId"], "runPath": p,
            "note": "原创声明需在公众号后台群发时手动勾选（draft/add 不支持）"}


def t_build_gallery(a):
    import build_gallery
    build_gallery.main()
    idx = paths.read_json(paths.index(), [])
    return {"ok": True, "path": paths.gallery(), "count": len(idx)}


def t_write_run(a):
    rec = a.get("record") or {k: a[k] for k in a if k not in ("record",)}
    item, p = run_log.write_run(rec)
    return {"ok": True, "runId": item["runId"], "path": p, "record": item}


def t_list_runs(a):
    return {"ok": True, "count": len(run_log.list_runs(1000)),
            "runs": run_log.list_runs(int(a.get("limit", 10)))}


def t_reconcile_drafts(a):
    return draft_reconcile.reconcile(write=bool(a.get("write", True)))


def t_get_stats(a):
    return {"ok": True, "stats": stats_provider.snapshot()}


# ---------------------------------------------------------------- 写作策略反馈闭环
def t_get_strategy(a):
    """写作首步：先吸收下载目录里新增的图文分析导出，再产出 constraints[]。"""
    import strategy_engine
    st = strategy_engine.build(a.get("downloadDir"), do_ingest=bool(a.get("ingest", True)))
    return {"ok": True, "strategy": st}


def t_ingest_feedback(a):
    import strategy_engine
    return strategy_engine.ingest_feedback(a.get("downloadDir"))


def t_record_features(a):
    import strategy_engine
    payload = a.get("features") if isinstance(a.get("features"), dict) else \
        {k: v for k, v in a.items() if k != "features"}
    return strategy_engine.record_features(payload)


def t_record_signals(a):
    import strategy_engine
    return strategy_engine.record_signals(a.get("items") or [])


# ---------------------------------------------------------------- 远程写入能力
# 下面三个工具让「全 HTTP 远程」闭环：文章归档、封面生成、资源写入都发生在
# 服务端挂载的 articles/ 上，Agent 本机不再需要任何 py 脚本或 articles 目录。
_SLUG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")
_KINDS = ("分层", "漏斗", "状态机", "环形", "路径", "网格")


def _safe_content_path(rel, suffix=None):
    """只允许 data/content/<YYYY-MM>/ 下的文件，拒绝 ../ 穿越与绝对路径。"""
    if not isinstance(rel, str) or not re.match(r"^\d{4}-\d{2}/(?:assets/)?[\w.\-]+$", rel):
        return None
    if suffix and not rel.endswith(suffix):
        return None
    base = os.path.abspath(paths.content_dir())
    fp = os.path.abspath(os.path.join(base, rel))
    if os.path.commonpath([base, fp]) != base:
        return None
    return fp


def t_put_asset(a):
    """写文中插图/资源（SVG 自动转 PNG）；默认防覆盖已有文件。"""
    rel = str(a.get("path") or "")
    fp = _safe_content_path(rel)
    if not fp or "/assets/" not in rel.replace(os.sep, "/"):
        return {"ok": False, "error": "path 必须形如 2026-11/assets/xxx.svg"}
    if os.path.exists(fp) and not a.get("overwrite"):
        return {"ok": False, "error": "资源已存在，默认不覆盖", "path": rel}
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    if a.get("contentBase64"):
        try:
            with open(fp, "wb") as f:
                f.write(base64.b64decode(a["contentBase64"], validate=True))
        except Exception as e:
            return {"ok": False, "error": f"base64 解码失败: {e}"}
    elif a.get("content") is not None:
        with open(fp, "w", encoding="utf-8") as f:
            f.write(str(a["content"]))
    else:
        return {"ok": False, "error": "需要 content 或 contentBase64"}
    result = {"ok": True, "path": rel, "bytes": os.path.getsize(fp)}
    if rel.endswith(".svg"):
        png_fp = fp[:-4] + ".png"
        if not os.path.exists(png_fp) or a.get("overwrite"):
            try:
                subprocess.run(["rsvg-convert", "-w", str(a.get("width", 720)),
                                "-h", str(a.get("height", 410)), fp, "-o", png_fp],
                               check=True, capture_output=True, text=True)
            except (OSError, subprocess.CalledProcessError) as e:
                return {"ok": False, "error": f"rsvg-convert 失败: {e}", **result}
        result["png"] = rel[:-4] + ".png"
    return result


def t_make_cover(a):
    """服务端生成 SVG 技术示意图封面 + PNG（1536×1024），已有则不覆盖。"""
    title, slug = str(a.get("title") or ""), str(a.get("slug") or "")
    if not title or not _SLUG_RE.match(slug):
        return {"ok": False, "error": "需要 title 与合法 slug（字母数字/_-）"}
    kind = a.get("kind") or "分层"
    if kind not in _KINDS:
        return {"ok": False, "error": f"kind 必须是 {', '.join(_KINDS)}"}
    month = str(a.get("month") or datetime.now().strftime("%Y-%m"))
    if not _MONTH_RE.match(month):
        return {"ok": False, "error": "month 必须形如 2026-11"}
    script = os.path.join(paths.home(), "scripts", "make_cover.py")
    if not os.path.isfile(script):
        return {"ok": False, "error": f"服务端缺少 {script}（请同步 scripts/ 目录）"}
    out = os.path.join(paths.content_dir(), month, "assets")
    cmd = ["python3", script, "--title", title, "--slug", slug,
           "--kind", kind, "--out", out]
    if a.get("theme"):
        cmd += ["--theme", str(a["theme"])]
    if a.get("subtitle"):
        cmd += ["--subtitle", str(a["subtitle"])]
    if a.get("dryRun"):
        cmd += ["--dry-run"]
    p = None
    try:
        p = subprocess.run(cmd, check=False, capture_output=True, text=True, timeout=60)
        payload = json.loads(p.stdout.strip().splitlines()[-1])
    except Exception as e:
        return {"ok": False, "error": f"封面生成失败: {e}",
                "stderr": p.stderr[-500:] if p is not None else ""}
    if payload.get("png"):
        payload["pngRel"] = f"{month}/assets/{slug}-cover.png"
    if payload.get("svg"):
        payload["svgRel"] = f"{month}/assets/{slug}-cover.svg"
    return payload


def t_archive_article(a):
    """把 html/md 正文写入服务端并登记 index.json（新记录插到最前，id=0）。"""
    date = str(a.get("date") or "")
    slug = str(a.get("slug") or "")
    if not _DATE_RE.match(date) or not _SLUG_RE.match(slug):
        return {"ok": False, "error": "需要 date=YYYY-MM-DD 与合法 slug"}
    stem, group = f"{date}-{slug}", date[:7]
    html_rel, md_rel = f"{group}/{stem}.html", f"{group}/{stem}.md"
    texts = {}
    if a.get("htmlText"):
        texts[html_rel] = str(a["htmlText"])
    if a.get("mdText"):
        texts[md_rel] = str(a["mdText"])
    if not texts:
        return {"ok": False, "error": "需要 htmlText（可选 mdText）"}
    target = os.path.abspath(paths.content_dir())
    for rel in texts:
        fp = _safe_content_path(rel)
        if not fp or os.path.commonpath([target, fp]) != target:
            return {"ok": False, "error": f"非法路径: {rel}"}
        if os.path.exists(fp) and not a.get("overwrite"):
            return {"ok": False, "error": f"文件已存在，默认不覆盖: {rel}"}
    cover = a.get("cover")
    if cover and not _safe_content_path(str(cover)):
        return {"ok": False, "error": "cover 路径必须形如 2026-11/assets/xxx-cover.png"}
    for rel, text in texts.items():
        fp = os.path.join(target, rel)
        os.makedirs(os.path.dirname(fp), exist_ok=True)
        with open(fp, "w", encoding="utf-8") as f:
            f.write(text)
    rec = {"date": date, "title": str(a.get("title") or ""),
           "subtitle": str(a.get("subtitle") or ""),
           "summary": str(a.get("summary") or ""), "tags": a.get("tags") or [],
           "html": html_rel, "md": md_rel if md_rel in texts else None,
           "cover": str(cover) if cover else None,
           "publish": None, "quality": None}
    idx = paths.read_json(paths.index(), [])
    idx.insert(0, rec)
    paths.write_json(paths.index(), idx)
    return {"ok": True, "articleId": 0, "article": rec,
            "paths": {"html": os.path.join(target, html_rel),
                      "md": os.path.join(target, md_rel) if md_rel in texts else None},
            "note": "已写入远程服务端；本机无需任何 articles/ 文件"}


HANDLERS = {
    "wb_get_config": t_get_config,
    "wb_list_articles": t_list_articles,
    "wb_get_article": t_get_article,
    "wb_list_themes": t_list_themes,
    "wb_get_theme": t_get_theme,
    "wb_save_theme": t_save_theme,
    "wb_next_topic": t_next_topic,
    "wb_lint_article": t_lint_article,
    "wb_render_preview": t_render_preview,
    "wb_publish_article": t_publish_article,
    "wb_build_gallery": t_build_gallery,
    "wb_write_run": t_write_run,
    "wb_list_runs": t_list_runs,
    "wb_reconcile_drafts": t_reconcile_drafts,
    "wb_get_stats": t_get_stats,
    "wb_get_strategy": t_get_strategy,
    "wb_ingest_feedback": t_ingest_feedback,
    "wb_record_features": t_record_features,
    "wb_record_signals": t_record_signals,
    "wb_put_asset": t_put_asset,
    "wb_make_cover": t_make_cover,
    "wb_archive_article": t_archive_article,
}


def _schema(props, required=None):
    return {"type": "object", "properties": props,
            **({"required": required} if required else {})}


S = {"type": "string"}
N = {"type": "number"}
B = {"type": "boolean"}
O = {"type": "object"}
L = {"type": "array", "items": {"type": "object"}}

TOOLS = [
    {"name": "wb_get_config", "description": "读取全部配置（appSecret 脱敏）与数据目录", "inputSchema": _schema({})},
    {"name": "wb_list_articles", "description": "列出文章索引与发布状态", "inputSchema": _schema({"limit": N})},
    {"name": "wb_get_article", "description": "取单篇文章元数据与绝对路径", "inputSchema": _schema({"id": N, "title": S, "includeHtml": B})},
    {"name": "wb_list_themes", "description": "列出全部主题与 token schema", "inputSchema": _schema({})},
    {"name": "wb_get_theme", "description": "取指定/启用主题的 tokens 与可直接粘贴的 cssVars", "inputSchema": _schema({"themeId": S})},
    {"name": "wb_save_theme", "description": "保存主题库并同步 config.themeName", "inputSchema": _schema({"active": S, "themes": L}, ["themes"])},
    {"name": "wb_next_topic", "description": "按四大支柱轮转给出下一篇建议", "inputSchema": _schema({})},
    {"name": "wb_lint_article", "description": "发布前质量闸门；errors 非空必须阻断建草稿", "inputSchema": _schema({"articleId": N, "htmlPath": S, "write": B})},
    {"name": "wb_render_preview", "description": "按主题渲染公众号版 HTML（不联网、不写文件）", "inputSchema": _schema({"articleId": N, "themeId": S, "tokens": O, "imageBase": S})},
    {"name": "wb_publish_article", "description": "lint 通过后建公众号草稿并回写 index.json + 运行台账；dryRun 只验证排版", "inputSchema": _schema({"articleId": N, "dryRun": B, "force": B, "title": S, "pillar": S})},
    {"name": "wb_build_gallery", "description": "按 index.json 重建画廊 state/index.html", "inputSchema": _schema({})},
    {"name": "wb_write_run", "description": "写一条运行台账（成功与失败都要记）", "inputSchema": _schema({"record": O})},
    {"name": "wb_list_runs", "description": "读最近运行台账", "inputSchema": _schema({"limit": N})},
    {"name": "wb_reconcile_drafts", "description": "草稿箱与 index.json 只读对账（不删草稿）", "inputSchema": _schema({"write": B})},
    {"name": "wb_get_stats", "description": "本地指标 + 已导入的公众号传播数据快照", "inputSchema": _schema({})},
    {"name": "wb_get_strategy", "description": "写作首步必调：吸收下载目录新增的图文分析导出并产出 writing_strategy.json；返回 constraints[]、confidence、自有/外部句式权重", "inputSchema": _schema({"downloadDir": S, "ingest": B})},
    {"name": "wb_ingest_feedback", "description": "只扫描下载目录里新增的公众号导出文件（带标题才收）；不覆盖 stats_cache.json", "inputSchema": _schema({"downloadDir": S})},
    {"name": "wb_record_features", "description": "写作完成后登记本轮文章特征与假设：articleId/date/title/pillar/titlePattern/hookType/wordCount/codeBlocks/strategyVersion/hypothesis", "inputSchema": _schema({"features": O})},
    {"name": "wb_record_signals", "description": "登记 WebSearch 得到的外部高互动样本 titlePattern/hookType/engagementLevel（30 天半衰，冷启动主力）", "inputSchema": _schema({"items": L})},
    {"name": "wb_put_asset", "description": "把文中插图/资源写入服务端 data/content/<月>/assets/，SVG 自动转 PNG；默认不覆盖已有文件", "inputSchema": _schema({"path": S, "content": S, "contentBase64": S, "overwrite": B, "width": N, "height": N}, ["path"])},
    {"name": "wb_make_cover", "description": "服务端生成 1536×1024 SVG 技术示意图封面+PNG（主题配色、无水印）；已有封面不覆盖", "inputSchema": _schema({"title": S, "slug": S, "kind": S, "month": S, "theme": S, "subtitle": S, "dryRun": B}, ["title", "slug"])},
    {"name": "wb_archive_article", "description": "把 html/md 正文写入服务端并登记 index.json（新记录插最前）；本机无需 articles 目录", "inputSchema": _schema({"date": S, "slug": S, "title": S, "subtitle": S, "summary": S, "tags": L, "htmlText": S, "mdText": S, "cover": S, "overwrite": B}, ["date", "slug", "title", "htmlText"])},
]


# ---------------------------------------------------------------- JSON-RPC
def dispatch(req):
    rid = req.get("id")
    method = req.get("method")
    params = req.get("params") or {}

    def ok(result):
        return {"jsonrpc": "2.0", "id": rid, "result": result}

    def fail(code, message):
        return {"jsonrpc": "2.0", "id": rid,
                "error": {"code": code, "message": message}}

    if method == "initialize":
        # 回显客户端支持且我们也支持的版本；未知版本回落到 stdio 基线。
        # HTTP 客户端通常请求 2025-03-26 / 2025-06-18，回显可避免版本协商失败。
        requested = str(params.get("protocolVersion") or "")
        version = requested if requested in SUPPORTED_VERSIONS else PROTOCOL_VERSION
        return ok({"protocolVersion": version,
                   "capabilities": {"tools": {"listChanged": False}},
                   "serverInfo": SERVER_INFO})
    if method in ("notifications/initialized", "notifications/cancelled"):
        return None
    if method == "ping":
        return ok({})
    if method == "resources/list":
        return ok({"resources": []})
    if method == "prompts/list":
        return ok({"prompts": []})
    if method == "tools/list":
        return ok({"tools": TOOLS})
    if method == "tools/call":
        name = params.get("name")
        args = params.get("arguments") or {}
        handler = HANDLERS.get(name)
        if not handler:
            return fail(-32602, f"未知工具: {name}")
        try:
            with contextlib.redirect_stdout(sys.stderr):   # core 的 print 不污染协议
                result = handler(args)
            text = _json(result)
            is_error = False
        except Exception as e:
            log(traceback.format_exc())
            text = _json({"ok": False, "error": f"{type(e).__name__}: {e}"})
            is_error = True
        return ok({"content": [{"type": "text", "text": text}],
                   "isError": is_error})
    if method in ("shutdown", "exit"):
        return ok({})
    return fail(-32601, f"Method not found: {method}")


# ---------------------------------------------------------------- Streamable HTTP
def bootstrap_runtime():
    """两种传输共用的运行时初始化（路径 + core 模块导入）。"""
    paths.bootstrap()
    global publish_wechat, theme_manager, stats_provider, article_lint, run_log, draft_reconcile
    import publish_wechat, theme_manager, stats_provider
    import article_lint, run_log, draft_reconcile


class _MCPHTTPHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "yizhima-mcp/2.0"
    token = None                      # 可选 Bearer token；本机常驻默认不需要

    def log_message(self, fmt, *args):
        log("[http] " + (fmt % args))

    def _auth_ok(self):
        return not self.token or self.headers.get("Authorization") == "Bearer " + self.token

    def _send_json(self, obj, status=200, session=None):
        body = _json(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if session:
            self.send_header("Mcp-Session-Id", session)
        self.end_headers()
        self.wfile.write(body)

    def _send_empty(self, status=204, session=None):
        self.send_response(status)
        self.send_header("Content-Length", "0")
        if session:
            self.send_header("Mcp-Session-Id", session)
        self.end_headers()

    def do_POST(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if path not in ("/mcp", ""):
            self._send_json({"error": "not found"}, 404)
            return
        if not self._auth_ok():
            self._send_json({"error": "unauthorized"}, 401)
            return
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if n <= 0 or n > 4 * 1024 * 1024:
            self._send_json({"error": "invalid Content-Length"}, 400)
            return
        try:
            req = json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception as e:
            self._send_json({"jsonrpc": "2.0", "id": None,
                             "error": {"code": -32700, "message": f"parse error: {e}"}})
            return

        sid = self.headers.get("Mcp-Session-Id")
        new_session = False
        if isinstance(req, dict) and req.get("method") == "initialize":
            sid = uuid.uuid4().hex
            _SESSIONS.add(sid)
            new_session = True
        elif sid and sid not in _SESSIONS:
            log(f"[http] unknown session {sid[:8]} (accepted for compatibility)")

        batch = isinstance(req, list)
        items = req if batch else [req]
        out = []
        # 全局串行：所有会话的工具调用共用同一份 data/state，杜绝并发覆盖。
        with _TOOL_LOCK:
            for it in items:
                if not isinstance(it, dict):
                    continue
                try:
                    with contextlib.redirect_stdout(sys.stderr):
                        resp = dispatch(it)
                except Exception as e:
                    log(traceback.format_exc())
                    resp = {"jsonrpc": "2.0", "id": it.get("id"),
                            "error": {"code": -32603, "message": f"{type(e).__name__}: {e}"}}
                if resp is not None:
                    out.append(resp)
        header_session = sid if new_session else None
        if not out:                                  # 纯通知（initialized/cancelled）
            self._send_empty(202, session=header_session)
            return
        self._send_json(out[0] if not batch else out, session=header_session)

    def do_GET(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if path == "/health":
            self._send_json({"ok": True, "service": "yizhima-mcp",
                             "transport": "http", "sessions": len(_SESSIONS)})
            return
        if path not in ("/mcp", ""):
            self._send_json({"error": "not found"}, 404)
            return
        if not self._auth_ok():
            self._send_json({"error": "unauthorized"}, 401)
            return
        # 可选的 server→client SSE 通道；无推送内容时只发心跳保活。
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        try:
            while True:
                self.wfile.write(b": keepalive\n\n")
                self.wfile.flush()
                time.sleep(15)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def do_DELETE(self):
        sid = self.headers.get("Mcp-Session-Id")
        if sid:
            _SESSIONS.discard(sid)
        self._send_empty(204)


def serve_http(host, port, token=None):
    _MCPHTTPHandler.token = token or None
    srv = ThreadingHTTPServer((host, port), _MCPHTTPHandler)
    srv.daemon_threads = True
    log(f"[yizhima-mcp] Streamable HTTP listening on http://{host}:{port}/mcp "
        f"home={paths.home()} data={paths.data_dir()} state={paths.state_dir()}")
    try:
        srv.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--home", default=None, help="项目根（articles/）")
    ap.add_argument("--data-dir", default=None)
    ap.add_argument("--state-dir", default=None)
    ap.add_argument("--transport", choices=("stdio", "http"), default="stdio")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8732)
    ap.add_argument("--token", default=None, help="可选 Bearer token（内网暴露时用）")
    args = ap.parse_args()
    if args.home:
        os.environ["YIZHIMA_HOME"] = os.path.abspath(args.home)
    if args.data_dir:
        os.environ["YIZHIMA_DATA_DIR"] = os.path.abspath(args.data_dir)
    if args.state_dir:
        os.environ["YIZHIMA_STATE_DIR"] = os.path.abspath(args.state_dir)

    bootstrap_runtime()
    log(f"[yizhima-mcp] home={paths.home()} data={paths.data_dir()} state={paths.state_dir()}")

    if args.transport == "http":
        # token 可走环境变量，便于 docker-compose 注入而不写进命令行/版本库
        token = args.token or os.environ.get("YIZHIMA_MCP_TOKEN") or None
        serve_http(args.host, args.port, token)
        return 0

    try:
        sys.stdin.reconfigure(encoding="utf-8")
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    stream = sys.stdin
    while True:
        line = stream.readline()
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        if line.lower().startswith("content-length:"):
            try:
                n = int(line.split(":", 1)[1].strip())
            except ValueError:
                continue
            while True:
                h = stream.readline()
                if not h or h.strip() == "":
                    break
            line = stream.read(n)
        try:
            req = json.loads(line)
        except Exception as e:
            print(_json({"jsonrpc": "2.0", "id": None,
                         "error": {"code": -32700, "message": f"parse error: {e}"}}),
                  flush=True)
            continue
        if not isinstance(req, dict):
            continue
        resp = dispatch(req)
        if resp is not None:
            print(_json(resp), flush=True)


if __name__ == "__main__":
    main()
