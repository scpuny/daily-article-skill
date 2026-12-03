#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""S3：把 json/jsonl 全量导出为 SQLite 只读投影（state/yizhima.db）。

硬约束：
  - 文件仍是唯一真源，本库是导出物，绝不反向写回源文件；
  - 每次导出从空表重建，重复导出幂等（同一个库文件覆盖，行数一致）；
  - 嵌套拆表保留 raw_json 备份列，拆错可回滚；
  - 只依赖标准库 sqlite3；不联网、不调模型。

CLI：
  PY export_sqlite.py                 # 导出并打印行数
  PY export_sqlite.py --dry-run       # 只统计不写库
"""
import argparse
import glob
import json
import os
import sqlite3
import sys
import threading

# 可移植引导
_here = os.path.dirname(os.path.abspath(__file__))
for _p in (_here, os.path.dirname(_here)):
    if _p not in sys.path:
        sys.path.insert(0, _p)
import paths  # noqa: E402

TABLES = ("articles", "article_publications", "article_features", "article_feedback",
          "article_channels", "article_funnel", "article_profile", "article_trend",
          "article_snapshots", "runs", "strategy_versions", "external_signals",
          "verified_rules")

# HTTP 是 ThreadingHTTPServer：多个写入请求可能同时触发导出，必须串行化，
# 否则两个线程写同一个 .tmp 再 os.replace 会竞态（库可能落到旧快照）。
_EXPORT_LOCK = threading.Lock()


def _read_json(p, default):
    if not os.path.exists(p):
        return default
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _read_jsonl(p):
    if not os.path.exists(p):
        return []
    out = []
    with open(p, encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                out.append(json.loads(line))
            except ValueError:
                continue
    return out


def _j(obj):
    return json.dumps(obj, ensure_ascii=False) if obj is not None else None


def _num(v):
    """空串/None/非法值 → None，避免 SQLite 类型漂移。"""
    if v is None or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _int(v):
    n = _num(v)
    return int(n) if n is not None else None


def _tags(obj):
    """历史 tags 有 dict 对象，统一拆成字符串数组。"""
    out = []
    for t in obj or []:
        if isinstance(t, dict):
            v = t.get("name") or t.get("label") or t.get("value")
            if isinstance(v, str) and v.strip():
                out.append(v.strip())
        elif isinstance(t, str) and t.strip():
            out.append(t.strip())
    return out


def _slug_from(html):
    stem = os.path.basename(str(html or "")).rsplit(".", 1)[0]
    if "-" in stem:
        return stem.split("-", 2)[-1]
    return ""


def _uid_of(r):
    return str(r.get("article_uid") or r.get("uid") or "")


def collect():
    """从源文件读出所有行，返回 {表名: [行dict]}（未写库，纯函数便于 dry-run）。"""
    data_dir, state_dir = paths.data_dir(), paths.state_dir()
    idx = _read_json(paths.index(), []) or []
    fb = _read_jsonl(os.path.join(data_dir, "feedback.jsonl"))
    logs = _read_jsonl(os.path.join(data_dir, "strategy_log.jsonl"))
    signals = _read_jsonl(os.path.join(data_dir, "external_signals.jsonl"))
    rules = _read_jsonl(os.path.join(data_dir, "verified_rules.jsonl"))
    hist = _read_jsonl(os.path.join(data_dir, "strategy_history.jsonl"))
    di = _read_json(paths.detail_index(), {"items": {}}) or {"items": {}}
    run_rows = []
    for p in sorted(glob.glob(os.path.join(paths.runs_dir(), "*.json"))):
        v = _read_json(p, [])
        if isinstance(v, list):
            run_rows.extend(v)

    out = {t: [] for t in TABLES}
    stat = {"source": {"index": len(idx), "feedback": len(fb),
                       "strategy_log": len(logs), "detail_index": len(di.get("items") or {}),
                       "runs": len(run_rows), "strategy_history": len(hist),
                       "external_signals": len(signals), "verified_rules": len(rules)}}

    # 1/2/3：主表 + 发布 + 特征
    for a in idx:
        uid = _uid_of(a)
        if not uid:
            continue
        out["articles"].append({
            "article_uid": uid,
            "write_date": str(a.get("write_date") or a.get("date") or "")[:10],
            "slug": _slug_from(a.get("html")),
            "title": str(a.get("title") or ""),
            "subtitle": a.get("subtitle"), "summary": a.get("summary"),
            "html_path": a.get("html"), "md_path": a.get("md"),
            "cover_path": a.get("cover"), "series": a.get("series"),
            "tags": _j(_tags(a.get("tags"))),
            "created_at": a.get("ts") or a.get("createdAt"),
            "raw_json": _j(a)})
        pub = a.get("publish") if isinstance(a.get("publish"), dict) else {}
        if pub or a.get("publish_date"):
            out["article_publications"].append({
                "article_uid": uid,
                "msgid": None,  # index 里没有 msgid，导出后由 feedback 桥接补齐
                "publish_date": str(a.get("publish_date") or
                                    str(pub.get("publishedAt") or "")[:10] or "")[:10],
                "media_id": pub.get("media_id"),
                "url": pub.get("url"),
                "original_checked": int(bool(pub.get("originalChecked"))),
                "published_at": pub.get("publishedAt"),
                "raw_json": _j(pub)})
    # msgid 经 feedback 桥接灌入 article_publications（唯一非空）
    for r in fb:
        uid, mid = _uid_of(r), str(r.get("msgid") or "")
        if not uid or not mid:
            continue
        row = next((p for p in out["article_publications"] if p["article_uid"] == uid), None)
        if row is None:
            row = {"article_uid": uid, "publish_date": str(r.get("publish_date") or "")[:10],
                   "raw_json": _j({"bridgedFrom": "feedback", "msgid": mid})}
            out["article_publications"].append(row)
        if not row.get("msgid"):
            row["msgid"] = mid
        if not row.get("publish_date"):
            row["publish_date"] = str(r.get("publish_date") or "")[:10]

    feature_by_uid = {}
    for l in logs:
        uid = _uid_of(l)
        if not uid:
            continue
        row = {"article_uid": uid,
               "pillar": l.get("pillar"), "title_pattern": l.get("titlePattern"),
               "hook_type": l.get("hookType"), "word_count": _int(l.get("wordCount")),
               "code_blocks": _int(l.get("codeBlocks")),
               "strategy_version": l.get("strategyVersion"),
               "hypothesis": l.get("hypothesis"), "origin": l.get("origin"),
               "recorded_at": l.get("ts") or l.get("date"),
               "raw_json": _j(l)}
        # 同一篇多次登记取最后一条，符合 _log_for_article 的语义
        feature_by_uid[uid] = row
    out["article_features"] = list(feature_by_uid.values())

    # 4~8：feedback 标量 + 嵌套拆表
    for r in fb:
        uid = _uid_of(r)
        if not uid:
            continue                      # orphan 不臆造主键，不进库
        out["article_feedback"].append({
            "article_uid": uid,
            "read": _int(r.get("read")), "share": _int(r.get("share")),
            "fav": _int(r.get("fav")), "like_count": _int(r.get("like")),
            "watch": _int(r.get("watch")), "thumb": _int(r.get("thumb")),
            "comment": _int(r.get("comment")), "follow": _int(r.get("follow")),
            "reward": _int(r.get("reward")),
            "complete_rate": _num(r.get("completeRate")), "dwell_sec": _num(r.get("dwellSec")),
            "detail_read": _int(r.get("detailRead")), "detail_share": _int(r.get("detailShare")),
            "detail_from": r.get("detailFrom"), "detail_fetched_at": r.get("detailFetchedAt"),
            "source": r.get("source") or ("detail" if r.get("detailFrom") else "total"),
            "updated_at": r.get("ts"), "raw_json": _j(r)})
        ch = r.get("channels")
        if isinstance(ch, dict):
            for k, v in ch.items():
                out["article_channels"].append({
                    "article_uid": uid, "channel": str(k), "read": _num(v),
                    "share": None, "captured_at": r.get("detailFetchedAt") or r.get("ts"),
                    "raw_json": _j({str(k): v})})
        fn = r.get("funnel")
        if isinstance(fn, dict):
            out["article_funnel"].append({
                "article_uid": uid,
                "delivered": _num(fn.get("delivered")), "msg_read": _num(fn.get("msgRead")),
                "first_share": _num(fn.get("firstShare")),
                "total_share": _num(fn.get("totalShare")), "share_read": _num(fn.get("shareRead")),
                "captured_at": r.get("detailFetchedAt") or r.get("ts"), "raw_json": _j(fn)})
        pf = r.get("profile")
        if isinstance(pf, dict):
            for dim in ("gender", "age", "region"):
                buckets = pf.get(dim)
                if not isinstance(buckets, dict):
                    continue
                for bucket, pct in buckets.items():
                    out["article_profile"].append({
                        "article_uid": uid, "dim": dim, "bucket": str(bucket),
                        "pct": _num(pct), "captured_at": r.get("detailFetchedAt") or r.get("ts"),
                        "raw_json": _j({dim: {str(bucket): pct}})})
        tr = r.get("trend")
        if isinstance(tr, list):
            for t in tr:
                if not isinstance(t, dict) or not t.get("date"):
                    continue
                out["article_trend"].append({
                    "article_uid": uid, "date": str(t.get("date"))[:10],
                    "channel": str(t.get("channel") or ""),
                    "read": _num(t.get("read")), "share": _num(t.get("share")),
                    "raw_json": _j(t)})

    # 9：发后快照（方向 D：state/growth_snapshots.jsonl，由明细拉取顺带写入）
    snaps = _read_jsonl(os.path.join(state_dir, "growth_snapshots.jsonl"))
    seen_snap = set()
    for s in snaps:
        uid = _uid_of(s)
        if not uid:
            continue                      # orphan 不臆造主键
        bucket = str(s.get("bucket") or "")
        key = (uid, bucket)
        if key in seen_snap:              # 同篇同桶 UPSERT，只留最新一条
            continue
        seen_snap.add(key)
        out["article_snapshots"].append({
            "article_uid": uid, "bucket": bucket,
            "read": _int(s.get("read")), "share": _int(s.get("share")),
            "fav": _int(s.get("fav")), "like_count": _int(s.get("like")),
            "recommend_pct": _num(s.get("recommendPct")),
            "captured_at": s.get("capturedAt") or s.get("ts"), "raw_json": _j(s)})
    stat["source"]["growth_snapshots"] = len(snaps)

    # 10：运行台账（dataset 是 sorted glob，run_id 唯一）
    for r in run_rows:
        if not r.get("runId"):
            continue
        out["runs"].append({
            "run_id": r["runId"], "date": r.get("date"), "ts": r.get("ts"),
            "article_uid": _uid_of(r), "write_date": r.get("write_date"),
            "publish_date": r.get("publish_date"), "pillar": r.get("pillar"),
            "theme": r.get("theme"), "title": r.get("title"),
            "media_id": r.get("media_id"), "duration_sec": _num(r.get("durationSec")),
            "error": r.get("error"), "raw_json": _j(r)})

    # 11：策略版本
    for h in hist:
        if not h.get("version"):
            continue
        out["strategy_versions"].append({
            "version": h["version"], "built_at": h.get("builtAt") or h.get("ts"),
            "sample_size": _int(h.get("sampleSize")), "confidence": h.get("confidence"),
            "constraints": _j(h.get("constraints")), "score_def": _j(h.get("scoreDef")),
            "insights": _j(h.get("insights")), "raw_json": _j(h)})

    # 12：外部信号
    for s in signals:
        out["external_signals"].append({
            "date": s.get("date"), "title": s.get("title"),
            "title_pattern": s.get("titlePattern"), "hook_type": s.get("hookType"),
            "engagement_level": _num(s.get("engagementLevel")), "source": s.get("source"),
            "url": s.get("url"), "ts": s.get("ts"), "raw_json": _j(s)})

    # 13：已验证规则
    for r in rules:
        if not r.get("directiveId"):
            continue
        out["verified_rules"].append({
            "directive_id": r["directiveId"], "rule": r.get("rule"), "type": r.get("type"),
            "dim": r.get("dim"), "val": r.get("val"), "direction": r.get("direction"),
            "evidence": _j(r.get("evidence")) if isinstance(r.get("evidence"), (list, dict)) else r.get("evidence"),
            "basis": r.get("basis"), "from_version": r.get("fromVersion"),
            "status": r.get("status"), "rejected_at": r.get("rejectedAt"),
            "ts": r.get("ts"), "raw_json": _j(r)})

    stat["rows"] = {t: len(out[t]) for t in TABLES}
    return out, stat


def export(dry_run=False):
    """导出并返回 {ok, path, rows, source, dryRun}。"""
    if dry_run:
        out, stat = collect()
        return {"ok": True, "dryRun": True, "path": paths.db(),
                "rows": stat["rows"], "source": stat["source"]}
    with _EXPORT_LOCK:
        out, stat = collect()
        dbp = paths.db()
        os.makedirs(os.path.dirname(dbp), exist_ok=True)
        tmp = f"{dbp}.tmp.{os.getpid()}.{threading.get_ident()}"
        if os.path.exists(tmp):
            os.remove(tmp)
        con = sqlite3.connect(tmp)
        try:
            with open(paths.schema_sql(), encoding="utf-8") as f:
                con.executescript(f.read())
            # 全量重建：先清空（IF NOT EXISTS 建表后），保证重复导出幂等
            for t in TABLES:
                con.execute(f"DELETE FROM {t}")
            cols = {}
            for t in TABLES:
                cols[t] = [r[1] for r in con.execute(f"PRAGMA table_info({t})").fetchall()]
            for t in TABLES:
                rows = out[t]
                if not rows:
                    continue
                names = [c for c in cols[t] if c != "id"]   # AUTOINCREMENT 列交给 SQLite
                ph = ",".join("?" for _ in names)
                sql = f"INSERT OR REPLACE INTO {t} ({','.join(names)}) VALUES ({ph})"
                con.executemany(sql, [[r.get(c) for c in names] for r in rows])
            con.commit()
            # 行数校验：库内行数必须与 collect 完全对齐
            actual = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in TABLES}
        finally:
            con.close()
        mismatch = {t: {"expected": stat["rows"][t], "actual": actual[t]}
                    for t in TABLES if stat["rows"][t] != actual[t]}
        if mismatch:
            os.remove(tmp)
            return {"ok": False, "error": "行数校验失败，未替换正式库", "mismatch": mismatch,
                    "rows": actual, "source": stat["source"]}
        os.replace(tmp, dbp)
        return {"ok": True, "dryRun": False, "path": dbp,
                "rows": actual, "source": stat["source"],
                "size": os.path.getsize(dbp)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    print(json.dumps(export(args.dry_run), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
