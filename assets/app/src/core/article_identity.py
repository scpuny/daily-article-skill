#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""文章身份解析（S2）：article_uid 传播 + write_date / publish_date 分列。

设计约束：
  - index.json 的 uid 是唯一真源；本模块只读它，不写它。
  - 配对顺序优先级：显式 uid > msgid（经 feedback 桥接）> 归一化标题精确 > 日期+标题 > 模糊标题唯一命中。
  - 模糊命中必须唯一，0 命中或多命中一律返回空串（宁缺勿错，不臆造）。
  - 日期语义不可复用：写入侧只能传 writing/publishing 其中一种语义，由 dates_for() 规范落列。
  - 纯标准库；只依赖 paths，不 import strategy_engine / server，避免循环依赖。
"""
import os
import re
import sys

# 可移植引导：无论从 MCP / app.py / 本文件直接运行，都能找到 paths
_here = os.path.dirname(os.path.abspath(__file__))
for _p in (_here, os.path.dirname(_here)):
    if _p not in sys.path:
        sys.path.insert(0, _p)
import paths  # noqa: E402

_norm = lambda s: re.sub(r"[\s\W_]+", "", str(s or "")).lower()
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# 与 strategy_engine._title_match 同源（复制而非 import，避免循环依赖）
def title_match(a, b):
    a, b = _norm(a), _norm(b)
    if not a or not b:
        return False
    if a == b:
        return True
    if min(len(a), len(b)) > 8 and (a in b or b in a):
        return True
    if min(len(a), len(b)) >= 4:
        sa, sb = set(a), set(b)
        union = sa | sb
        if union and len(sa & sb) / len(union) >= 0.6:
            return True
    return False


def build_identity():
    """从 index.json + feedback.jsonl 构建一次性身份索引（只读）。

    返回 dict：
      uids      set  所有非空 uid
      by_uid    {uid: index记录}
      by_title  {归一化标题: [uid,...]}
      by_msgid  {msgid: uid}  经 feedback 桥接（feedback 行带 uid+msgid）
    """
    idx = paths.read_json(paths.index(), []) or []
    by_uid, by_title = {}, {}
    for a in idx:
        uid = str(a.get("uid") or "")
        if not uid:
            continue
        by_uid[uid] = a
        k = _norm(a.get("title"))
        if k:
            by_title.setdefault(k, []).append(uid)
    by_msgid = {}
    fb_path = os.path.join(paths.data_dir(), "feedback.jsonl")
    if os.path.exists(fb_path):
        try:
            with open(fb_path, encoding="utf-8") as f:
                for line in f:
                    if not line.strip():
                        continue
                    try:
                        r = __import__("json").loads(line)
                    except ValueError:
                        continue
                    uid, mid = str(r.get("article_uid") or ""), str(r.get("msgid") or "")
                    if uid and uid in by_uid and mid and mid not in by_msgid:
                        by_msgid[mid] = uid
        except OSError:
            pass
    return {"uids": set(by_uid), "by_uid": by_uid, "by_title": by_title,
            "by_msgid": by_msgid, "index": idx}


def resolve_uid(record, ident=None, idx=None):
    """按优先级给任意来源的记录解析 article_uid。返回 (uid, 命中方式)。

    绝不按标题模糊猜多篇：0 或多命中都返回空串，让调用方标 orphan。
    """
    ident = ident or build_identity()
    record = record or {}
    explicit = str(record.get("article_uid") or record.get("uid") or "")
    if explicit and explicit in ident["uids"]:
        return explicit, "explicit"
    mid = str(record.get("msgid") or "")
    if mid and mid in ident["by_msgid"]:
        return ident["by_msgid"][mid], "msgid"
    title = str(record.get("title") or "")
    if not title:
        return "", "orphan"
    key = _norm(title)
    cand = ident["by_title"].get(key) or []
    if len(cand) == 1:
        return cand[0], "title_exact"
    if len(cand) > 1:
        return "", "ambiguous"
    # 日期+标题：先按写作日 / 发表日过滤 index 候选
    hint = str(record.get("date") or record.get("write_date") or
               record.get("publish_date") or "")[:10]
    hits = []
    for uid in ident["uids"]:
        a = ident["by_uid"][uid]
        if hint and hint != str(a.get("date") or "")[:10]:
            continue
        if title_match(title, a.get("title")):
            hits.append(uid)
    if len(hits) == 1:
        return hits[0], "title_date"
    if len(hits) > 1:
        return "", "ambiguous"
    # 无日期约束的最后兜底：全库模糊，唯一才认
    hits = [uid for uid in ident["uids"]
            if title_match(title, ident["by_uid"][uid].get("title"))]
    if len(hits) == 1:
        return hits[0], "title_fuzzy"
    return "", "orphan"


def dates_for(rec, kind):
    """按来源语义拆列。返回 (write_date, publish_date)。

    kind:
      index    —— 记录来自 index.json，date 是写作日；publish_date 取 publish.publishedAt
      feedback —— 记录来自 feedback.jsonl，date 是发表日；write_date 需查 index
      log      —— 记录来自 strategy_log.jsonl，date 是写作日；publish_date 需查 feedback
      detail   —— 记录来自 detail_index.json，date 是发表日
      run      —— 记录来自 runs，date 是运行日（既非写作日也非发表日，留空）
    不传的那一列一律返回空串，禁止把同一 date 复制到两列。
    """
    rec = rec or {}
    raw = str(rec.get("date") or "")
    if kind == "index":
        pub_data = rec.get("publish")
        pub = (pub_data.get("publishedAt") or "")[:10] if isinstance(pub_data, dict) else ""
        return raw[:10], pub
    if kind == "feedback":
        return "", raw[:10]
    if kind == "log":
        return raw[:10], ""
    if kind == "detail":
        return "", raw[:10]
    if kind == "run":
        return "", ""
    raise ValueError("未知日期语义: " + str(kind))


def index_write_date(uid, ident=None):
    ident = ident or build_identity()
    a = ident["by_uid"].get(uid) or {}
    return str(a.get("write_date") or a.get("date") or "")[:10]


def index_publish_date(uid, ident=None):
    ident = ident or build_identity()
    a = ident["by_uid"].get(uid) or {}
    pub = a.get("publish")
    return str(pub.get("publishedAt") or "")[:10] if isinstance(pub, dict) else ""


def feedback_publish_date(uid, ident=None):
    """从 feedback 中该 uid 的发表日（该文件 date 即发表日）。"""
    fb_path = os.path.join(paths.data_dir(), "feedback.jsonl")
    if not os.path.exists(fb_path):
        return ""
    try:
        with open(fb_path, encoding="utf-8") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    r = __import__("json").loads(line)
                except ValueError:
                    continue
                if str(r.get("article_uid") or "") == uid:
                    return str(r.get("publish_date") or r.get("date") or "")[:10]
    except OSError:
        pass
    return ""
