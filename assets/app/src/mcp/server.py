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
paths.bootstrap()
import config_contract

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
    view = config_contract.mask_secrets(cfg)
    view["_paths"] = {"home": paths.home(), "data": paths.data_dir(),
                      "state": paths.state_dir(), "content": paths.content_dir()}
    view["_contract"] = config_contract.public()
    return {"ok": True, "config": view}


def t_save_config(a):
    """远程写配置：白名单 + 派生字段保护 + 脱敏占位保留。

    仅开放契约中 status != derived 的键；凭据经 paths.save_config 分离到
    secrets.json。前端传来的掩码值（****）不会覆盖真实凭据。
    """
    incoming = a.get("config") if isinstance(a.get("config"), dict) else a
    cur = paths.load_config()
    writable = set(config_contract.writable_keys())
    changed = []
    for k in writable:
        if k not in incoming:
            continue
        v = incoming[k]
        if k in ("appId", "appSecret") and isinstance(v, str) and v and set(v[4:]) <= {"*"}:
            continue  # 脱敏占位，保留原值
        if cur.get(k) != v:
            cur[k] = v
            changed.append(k)
    if "themeName" in incoming:
        pass  # 派生字段，忽略
    paths.save_config(cur)   # 凭据分离到 secrets.json
    return {"ok": True, "changed": changed,
            "config": config_contract.mask_secrets(paths.load_config())}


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
                           "article_uid": art.get("uid") or "",
                           "lint": {"ok": lint["ok"], "score": lint["score"]},
                           "error": str(e)})
        return {"ok": False, "error": str(e), "lint": lint}
    if dry:
        return {"ok": True, "dryRun": True, **res, "lint": lint}
    published_at = datetime.now().strftime("%Y-%m-%dT%H:%M:%S")
    art["publish"] = {"target": "wechat",
                      "account": paths.load_config().get("author", "内容运营台"),
                      "media_id": res.get("media_id"),
                      "publishedAt": published_at}
    # S2：发表日与写作日分列，publishedAt 日切片
    art["write_date"] = str(art.get("write_date") or art.get("date") or "")[:10]
    art["publish_date"] = published_at[:10]
    art["quality"] = {k: lint[k] for k in ("ok", "score", "errors", "warnings", "checkedAt")}
    idx[aid] = art
    paths.write_json(paths.index(), idx)
    item, p = run_log.write_run({
        "pillar": a.get("pillar"), "theme": theme_manager.load()["active"],
        "title": art.get("title"), "articleId": aid,
        "article_uid": art.get("uid") or "",
        "write_date": art.get("write_date") or "",
        "publish_date": art.get("publish_date") or "",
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
_UID_SUFFIX_RE = re.compile(r"-(v\d+|final|draft|backup)$")


def article_uid_from(date, html_rel):
    """文章稳定主键 article_uid = YYYY-MM-DD-slug。

    取自 html 路径去目录/扩展名，slug 剥掉 -vN/-final/-draft/-backup 版本后缀，
    因此同一篇反复归档（版本迭代）主键不变；不随标题、index 位置、发布状态变化。
    返回空串表示无法生成（调用方需标记 orphan，不得臆造）。
    """
    stem = os.path.basename(str(html_rel or "")).rsplit(".", 1)[0]
    if not stem:
        return ""
    m = re.match(r"^(\d{4}-\d{2}-\d{2})-(.*)$", stem)
    d, slug = (m.group(1), m.group(2)) if m else ("", stem)
    if date and _DATE_RE.match(str(date)):
        d = str(date)
        if stem.startswith(d + "-"):
            slug = stem[len(d) + 1:]
    slug = _UID_SUFFIX_RE.sub("", slug)
    if not _DATE_RE.match(d) or not slug or not _SLUG_RE.match(slug):
        return ""
    return f"{d}-{slug}"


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
    uid = article_uid_from(date, html_rel)
    if not uid:
        return {"ok": False, "error": "无法生成 article_uid（date/slug 非法）"}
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
    # G2 系列化：显式 series 优先；未传时按标题从 series_state/strategy_log 推断，
    # 推断不到留空（None），不臆造系列。
    series_name = str(a.get("series") or "").strip() or None
    if not series_name:
        try:
            import series_util
            series_name = series_util.series_of(str(a.get("title") or ""))
        except Exception:
            series_name = None
    rec = {"date": date, "title": str(a.get("title") or ""),
           "subtitle": str(a.get("subtitle") or ""),
           "summary": str(a.get("summary") or ""), "tags": a.get("tags") or [],
           "html": html_rel, "md": md_rel if md_rel in texts else None,
           "cover": str(cover) if cover else None,
           "publish": None, "quality": None, "uid": uid,
           "series": series_name,
           # S2：写作日即 date；发表日发表后填，写作期不臆造
           "write_date": date, "publish_date": None}
    idx = paths.read_json(paths.index(), [])
    # 唯一键 = 同 date + 归一 slug 核心（去掉 -vN/-final/-draft/-backup 版本后缀）。
    # 同一篇（含带版本后缀的重复归档）再次归档时原地更新既有记录，不再新增，
    # 避免 index 出现多条同主题重复卡片（agent 生成时常带 v3/v4/final 后缀绕过精确 html 匹配）。
    # 保留既有 publish.media_id / quality（历史发布与质检结果不丢），
    # 仅刷新正文相关字段（title/subtitle/summary/tags/cover + html/md 指向本次写入的新文件）。
    import re as _re
    def _core(slug: str) -> str:
        return _re.sub(r"-(v\d+|final|draft|backup)$", "", slug)
    cslug = _core(slug)
    # 全局唯一校验：uid 被「另一篇」（date 或 slug 核心不同）占用时阻断。
    # 版本后缀归档归一后 uid 相同、且属同一篇 → 放行走 updated 分支，不误判为冲突。
    clash = next((e for e in idx if e.get("uid") == uid), None)
    if clash is not None:
        cdate = str(clash.get("date") or "")
        ch = str(clash.get("html") or "")
        cstem = os.path.basename(ch).rsplit(".", 1)[0]
        cslug_part = cstem.split("-", 3)[-1] if cstem.count("-") >= 3 else cstem
        same_article = (cdate == date and _core(cslug_part) == cslug)
        if not same_article:
            return {"ok": False, "error": f"article_uid 已属于另一篇: {uid}",
                    "clashTitle": clash.get("title")}
    def _match(rel: str) -> bool:
        if not rel:
            return False
        # rel = <YYYY-MM>/<YYYY-MM-DD>-<slug>.html → 取日期后的 slug 本体再剥版本后缀
        base = (rel.split("/") or [""])[-1].split(".")[0]   # 2026-11-27-deadline-budget-propagation-v4
        slug_part = base.split("-", 3)[-1] if base.count("-") >= 3 else base  # 去掉 YYYY-MM-DD 前缀
        slug_part = _re.sub(r"-(v\d+|final|draft|backup)$", "", slug_part)
        return slug_part == cslug
    existing = next((i for i, e in enumerate(idx)
                     if str(e.get("date") or "") == date and _match(str(e.get("html") or ""))), None)
    if existing is not None:
        e = idx[existing]
        e["uid"] = uid
        e["write_date"] = e.get("write_date") or date
        e["title"] = str(a.get("title") or e.get("title") or "")
        e["subtitle"] = str(a.get("subtitle") or e.get("subtitle") or "")
        e["summary"] = str(a.get("summary") or e.get("summary") or "")
        e["tags"] = a.get("tags") or e.get("tags") or []
        e["cover"] = str(cover) if cover else e.get("cover")
        if series_name:
            e["series"] = series_name      # G2：显式指定时刷新，未指定时保留原值
        e["html"] = html_rel
        if md_rel in texts:
            e["md"] = md_rel
        idx.pop(existing)      # 移除旧位，避免同主题留两条
        idx.insert(0, e)       # 刷新到最前（最新）
        action = "updated"
    else:
        idx.insert(0, rec)
        action = "inserted"
    paths.write_json(paths.index(), idx)
    return {"ok": True, "articleId": 0, "action": action, "article": idx[0],
            "uid": uid,
            "paths": {"html": os.path.join(target, html_rel),
                      "md": os.path.join(target, md_rel) if md_rel in texts else None},
            "note": "已写入远程服务端；本机无需任何 articles/ 文件"}


def t_backfill_uid(a):
    """存量回填 article_uid（幂等）：仅补缺失项，不覆盖已有 uid。

    - 按每条记录的 html 路径生成 uid（版本后缀已归一）。
    - 已有合法 uid 且不与他人冲突 → 保留。
    - 无法生成（html 缺失/非法）→ 收集到 orphan 列表、不写 uid 字段，不臆造。
    - 生成后发现重复 → 全部回滚不写盘，返回冲突明细。
    - dryRun=true 只预演不写盘。
    """
    idx = paths.read_json(paths.index(), [])
    dry = bool(a.get("dryRun"))
    filled, kept, orphan = 0, 0, []
    for e in idx:
        cur = str(e.get("uid") or "")
        if cur:
            kept += 1
            continue
        uid = article_uid_from(e.get("date"), e.get("html"))
        if not uid:
            orphan.append({"title": e.get("title"), "html": e.get("html")})
            continue
        e["uid"] = uid
        filled += 1
    seen, dup = {}, []
    for e in idx:
        u = str(e.get("uid") or "")
        if not u:
            continue
        if u in seen:
            dup.append({"uid": u, "titles": [seen[u], e.get("title")]})
        else:
            seen[u] = e.get("title")
    result = {"ok": not dup, "dryRun": dry, "total": len(idx), "filled": filled,
              "kept": kept, "orphan": orphan, "duplicate": dup,
              "unique": len(seen)}
    if dry or dup:
        if dup:
            result["error"] = "检测到重复 uid，已回滚未写盘"
        return result
    paths.write_json(paths.index(), idx)
    result["path"] = paths.index()
    return result


def t_backfill_identity(a):
    """S2 存量回填：四类写入侧（feedback / strategy_log / detail_index / runs）
    一次性补 article_uid 与 write_date / publish_date 分列，幂等、不覆盖已有值。

    - 只补空字段；uid 按 index.json 唯一真源解析，0/多命中记 orphan 不臆造。
    - feedback 的 date=发表日、strategy_log 的 date=写作日，各自分列不复用。
    - runs 的 date=运行日，write/publish 两列均查 index 补齐。
    - dryRun=true 只预演；任何文件写失败立即整批报 error（各文件已写的不回滚文件，
      但每张表独立原子替换，不会写坏半条记录）。
    """
    import article_identity as ai
    dry = bool(a.get("dryRun"))
    ident = ai.build_identity()
    stat = {"feedback": {"filled": 0, "orphan": 0},
            "strategy_log": {"filled": 0, "orphan": 0},
            "detail_index": {"filled": 0, "orphan": 0},
            "runs": {"filled": 0, "orphan": 0}}
    written = []
    orphans = []

    def _fill(rows, kind, label):
        for r in rows:
            uid = str(r.get("article_uid") or "")
            if not uid:
                uid, how = ai.resolve_uid(r, ident)
                if uid:
                    r["article_uid"] = uid
                    r["uidSource"] = "backfill:" + how
                    stat[label]["filled"] += 1
                else:
                    r["orphan_uid"] = True
                    stat[label]["orphan"] += 1
                    orphans.append({"source": label, "title": r.get("title") or r.get("topic")})
                    continue
            wd, pd = ai.dates_for(r, kind)
            if not r.get("write_date"):
                # feedback / detail 的写作日、log 的发表日、run 的两列都查 index
                if kind == "feedback" or kind == "detail":
                    wd = ai.index_write_date(uid, ident)
                elif kind == "log":
                    pd = ai.feedback_publish_date(uid, ident)
                elif kind == "run":
                    wd = ai.index_write_date(uid, ident)
                    pd = ai.feedback_publish_date(uid, ident) or ai.index_publish_date(uid, ident)
                r["write_date"] = str(wd or "")
                r["publish_date"] = str(pd or "")

    # 1) feedback.jsonl
    fb_path = os.path.join(paths.data_dir(), "feedback.jsonl")
    if os.path.exists(fb_path):
        rows = []
        with open(fb_path, encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    try:
                        rows.append(json.loads(line))
                    except ValueError:
                        rows.append({})
        _fill(rows, "feedback", "feedback")
        if not dry:
            with open(fb_path, "w", encoding="utf-8") as f:
                for r in rows:
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")
            written.append("feedback.jsonl")

    # 2) strategy_log.jsonl
    sl_path = os.path.join(paths.data_dir(), "strategy_log.jsonl")
    if os.path.exists(sl_path):
        rows = []
        with open(sl_path, encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    try:
                        rows.append(json.loads(line))
                    except ValueError:
                        rows.append({})
        _fill(rows, "log", "strategy_log")
        if not dry:
            with open(sl_path, "w", encoding="utf-8") as f:
                for r in rows:
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")
            written.append("strategy_log.jsonl")

    # 3) detail_index.json（按 msgid 索引的 dict）
    di_path = os.path.join(paths.state_dir(), "detail_index.json")
    doc = paths.read_json(di_path, {"items": {}}) or {"items": {}}
    items = doc.get("items") or {}
    if items:
        _fill(list(items.values()), "detail", "detail_index")
        if not dry:
            doc["items"] = items
            paths.write_json(di_path, doc)
            written.append("detail_index.json")

    # 4) state/runs/*.json（list per file）
    run_files = sorted(__import__("glob").glob(os.path.join(paths.runs_dir(), "*.json")))
    for p in run_files:
        rows = paths.read_json(p, []) or []
        if not isinstance(rows, list):
            continue
        _fill(rows, "run", "runs")
        if not dry:
            paths.write_json(p, rows)
            written.append(os.path.basename(p))

    result = {"ok": True, "dryRun": dry, "stat": stat,
              "orphanCount": len(orphans), "orphans": orphans[:20],
              "written": written, "indexUidCount": len(ident["uids"])}
    return result


def t_backfill_series(a):
    """G2：按 strategy_log.pillar + series_state.written 回填 index.json 的 series 字段。

    dryRun=true 只预演不写盘；overwrite=false 保留已手工指定的 series。
    无法归类的条目标 series=null，不臆造；统计里列出未命中标题。
    """
    import series_util
    return series_util.backfill(dry_run=bool(a.get("dryRun")),
                                overwrite=bool(a.get("overwrite")))


def t_export_sqlite(a):
    """S3：把全部 json/jsonl 导出为 SQLite 只读投影，返回各表行数与源文件对齐校验。"""
    import export_sqlite
    return export_sqlite.export(dry_run=bool(a.get("dryRun")))


def t_join_coverage(a):
    """只读校验：四类写入侧的 article_uid 覆盖率与日期分列完整度。"""
    import article_identity as ai
    ident = ai.build_identity()
    out = {"index": {"total": len(ident["index"]),
                     "withUid": len(ident["uids"]),
                     "withWriteDate": sum(1 for e in ident["index"]
                                          if e.get("write_date") or e.get("date"))}}

    def _scan(name, rows):
        out[name] = {"total": len(rows),
                     "withUid": sum(1 for r in rows if r.get("article_uid")),
                     "uidInIndex": sum(1 for r in rows
                                       if r.get("article_uid") in ident["uids"]),
                     "withWriteDate": sum(1 for r in rows if r.get("write_date")),
                     "withPublishDate": sum(1 for r in rows if r.get("publish_date")),
                     "orphan": sum(1 for r in rows if r.get("orphan_uid"))}

    for name, fn in (("feedback", lambda: [json.loads(l) for l in
                      open(os.path.join(paths.data_dir(), "feedback.jsonl"), encoding="utf-8")
                      if l.strip()] if os.path.exists(os.path.join(paths.data_dir(), "feedback.jsonl")) else []),
                     ("strategy_log", lambda: [json.loads(l) for l in
                      open(os.path.join(paths.data_dir(), "strategy_log.jsonl"), encoding="utf-8")
                      if l.strip()] if os.path.exists(os.path.join(paths.data_dir(), "strategy_log.jsonl")) else [])):
        try:
            _scan(name, fn())
        except (OSError, ValueError) as e:
            out[name] = {"error": str(e)}
    di = paths.read_json(os.path.join(paths.state_dir(), "detail_index.json"),
                         {"items": {}}) or {"items": {}}
    _scan("detail_index", list((di.get("items") or {}).values()))
    runs = []
    for p in __import__("glob").glob(os.path.join(paths.runs_dir(), "*.json")):
        v = paths.read_json(p, []) or []
        if isinstance(v, list):
            runs.extend(v)
    _scan("runs", runs)
    return {"ok": True, "coverage": out}


HANDLERS = {
    "wb_get_config": t_get_config,
    "wb_save_config": t_save_config,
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
    "wb_backfill_uid": t_backfill_uid,
    "wb_backfill_identity": t_backfill_identity,
    "wb_backfill_series": t_backfill_series,
    "wb_join_coverage": t_join_coverage,
    "wb_export_sqlite": t_export_sqlite,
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
    {"name": "wb_get_config", "description": "读取全部配置（凭据脱敏）、消费契约与数据目录", "inputSchema": _schema({})},
    {"name": "wb_save_config", "description": "写配置：白名单+派生字段保护+脱敏占位保留；凭据落 secrets.json。config 为待改字段对象", "inputSchema": _schema({"config": O}, ["config"])},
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
    {"name": "wb_archive_article", "description": "把 html/md 正文写入服务端并登记 index.json，生成稳定主键 article_uid=YYYY-MM-DD-slug。唯一键=同 date+归一 slug：同一篇再次归档原地更新（保留 publish.media_id/quality），不新增；新篇插最前（id=0）。本机无需 articles 目录", "inputSchema": _schema({"date": S, "slug": S, "title": S, "subtitle": S, "summary": S, "tags": L, "htmlText": S, "mdText": S, "cover": S, "overwrite": B}, ["date", "slug", "title", "htmlText"])},
    {"name": "wb_backfill_uid", "description": "存量回填 article_uid（幂等，只补缺失不覆盖）；dryRun=true 只预演；发现重复 uid 自动回滚不写盘", "inputSchema": _schema({"dryRun": B})},
    {"name": "wb_backfill_identity", "description": "S2 存量回填：feedback/strategy_log/detail_index/runs 四类一次性补 article_uid 与 write_date/publish_date 分列（幂等、只补空、dryRun 预演）", "inputSchema": _schema({"dryRun": B})},
    {"name": "wb_join_coverage", "description": "校验跨文件物理 JOIN 覆盖率：四类写入侧各自带 article_uid 的篇数/孤儿数与日期分列完整度（只读）", "inputSchema": _schema({})},
    {"name": "wb_backfill_series", "description": "G2 系列化：按 strategy_log.pillar + series_state 回填 index.json 的 series 字段（幂等，不覆盖手工指定）；dryRun=true 只预演", "inputSchema": _schema({"dryRun": B, "overwrite": B})},
    {"name": "wb_export_sqlite", "description": "S3 一键导出：从 json/jsonl 全量重建 state/yizhima.db（只读投影，幂等覆盖），返回 13 张表行数与源文件对齐校验；dryRun=true 只统计不写库", "inputSchema": _schema({"dryRun": B})},
]


# ---------------------------------------------------------------- JSON-RPC
# 自动导出：写工具成功后同步刷新 SQLite 只读投影，让库始终反映最新源文件。
# 只列真正改源数据的工具；读工具 / 导出自身不触发，避免无谓重建与递归。
AUTO_EXPORT_TOOLS = frozenset({
    "wb_archive_article",     # index.json + content
    "wb_publish_article",     # index.publish + runs
    "wb_ingest_feedback",     # feedback.jsonl + detail_index
    "wb_get_strategy",        # build() 会顺带 ingest 新导出
    "wb_record_features",     # strategy_log.jsonl
    "wb_record_signals",      # external_signals.jsonl
    "wb_write_run",           # state/runs
    "wb_backfill_uid",        # index.json
    "wb_backfill_identity",   # feedback/log/detail_index/runs
    "wb_backfill_series",     # index.json（G2 系列化）
})


def _auto_export(name):
    """写后同步 DB；失败只记录日志、不阻断业务结果（DB 是投影，源文件仍是真源）。"""
    if name not in AUTO_EXPORT_TOOLS:
        return None
    try:
        import export_sqlite
        t0 = time.time()
        r = export_sqlite.export()
        return {"dbSynced": bool(r.get("ok")),
                "dbSyncMs": int((time.time() - t0) * 1000),
                "dbSyncRows": r.get("rows") if r.get("ok") else None,
                "dbSyncError": None if r.get("ok") else str(r.get("error") or "导出失败")}
    except Exception as e:
        log(f"[auto-export] {name} 同步失败: {e}")
        return {"dbSynced": False, "dbSyncError": f"{type(e).__name__}: {e}"}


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
            # 写工具成功后自动同步 SQLite 投影；只在结果本身 ok 且非 dryRun 时触发，
            # dryRun 不写源文件、无需重建 DB；读工具/导出自身不触发避免递归。
            if (isinstance(result, dict) and result.get("ok") is not False
                    and not result.get("dryRun")):
                sync = _auto_export(name)
                if sync:
                    result = {**result, **sync}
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
