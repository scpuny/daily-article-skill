#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""G2 系列化：index.json 的 series 字段回填与查询（单一实现）。

回填源优先级（只认已有数据，不臆造系列）：
  1. strategy_log.jsonl 的 pillar —— 写作期登记，最准
  2. series_state.pillars.*.written[].title 精确匹配
  3. 上述标题的模糊匹配（cutoff 0.5，仅补明显同篇）
仍无法归类的留空（None），前端按「未分类」显示，不报错。

所有读写走 paths，服务端本地执行；本地仅镜像，运行时以服务端为准。
"""
import os
import json
import difflib

# --- 可移植引导：向上定位 src/，兼容 src/core 布局与旧平铺布局 ---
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


def _norm(t):
    return (t or "").strip()


def _read_jsonl(path):
    if not path or not os.path.isfile(path):
        return []
    out = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                out.append(json.loads(line))
            except Exception:
                pass
    return out


def pillar_names(ss=None):
    """{A/B/C/D: 系列展示名}，来自 series_state.pillars.*.name。"""
    ss = ss if ss is not None else paths.read_json(paths.series(), {})
    return {str(k): (v.get("name") or str(k))
            for k, v in (ss.get("pillars") or {}).items() if isinstance(v, dict)}


def build_title_map(index=None, series_state=None, strategy_log=None, fuzzy_cutoff=0.5):
    """构建 {标题: pillar_key} 与 {标题: 来源}。

    参数可注入以便隔离副本测试；不传则从 paths 读取真实文件。
    """
    idx = index if index is not None else paths.read_json(paths.index(), [])
    ss = series_state if series_state is not None else paths.read_json(paths.series(), {})
    if strategy_log is None:
        strategy_log = _read_jsonl(os.path.join(paths.data_dir(), "strategy_log.jsonl"))
    names = pillar_names(ss)
    result, sources = {}, {}

    # 1) strategy_log.pillar 精确命中（写作期登记，最高优先级）
    for r in strategy_log or []:
        if not isinstance(r, dict):
            continue
        t, p = _norm(r.get("title")), str(r.get("pillar") or "")
        if t and p in names:
            result[t] = p
            sources[t] = "strategy_log"

    # 2) series_state.written[].title 精确匹配
    wt = []
    for pk, pv in (ss.get("pillars") or {}).items():
        if not isinstance(pv, dict):
            continue
        for e in (pv.get("written") or []):
            if isinstance(e, dict) and e.get("title"):
                wt.append((_norm(e["title"]), str(pk)))
    wm = dict(wt)
    for a in idx:
        t = _norm(a.get("title"))
        if not t or t in result:
            continue
        if t in wm:
            result[t] = wm[t]
            sources[t] = "written-exact"

    # 3) 模糊兜底：只补明显同篇（标题前缀相同/仅后缀差异）
    cand = [x[0] for x in wt]
    if cand:
        for a in idx:
            t = _norm(a.get("title"))
            if not t or t in result:
                continue
            m = difflib.get_close_matches(t, cand, n=1, cutoff=fuzzy_cutoff)
            if m:
                result[t] = wm[m[0]]
                sources[t] = "written-fuzzy"

    return result, sources


def backfill(dry_run=False, overwrite=False):
    """把 series 回填进 index.json。

    overwrite=False 时保留已手工指定的 series（不会被覆盖）。
    返回统计 dict：total / filled / kept / missing / bySeries / sourceStats。
    """
    idx = paths.read_json(paths.index(), [])
    ss = paths.read_json(paths.series(), {})
    names = pillar_names(ss)
    tmap, sources = build_title_map(idx, series_state=ss)
    idx_titles = {_norm(a.get("title")) for a in idx if isinstance(a, dict)}

    changed = kept = 0
    missing = []
    for a in idx:
        if not isinstance(a, dict):
            continue
        t = _norm(a.get("title"))
        if a.get("series") and not overwrite:
            kept += 1
            continue
        p = tmap.get(t)
        name = names.get(p) if p else None
        if name:
            a["series"] = name
            changed += 1
        else:
            a["series"] = None
            missing.append(t)

    if not dry_run and changed:
        paths.write_json(paths.index(), idx)

    dist = {}
    for a in idx:
        if not isinstance(a, dict):
            continue
        s = a.get("series") or "(未分类)"
        dist[s] = dist.get(s, 0) + 1
    src_stats = {}
    for t in idx_titles:
        s = sources.get(t)
        if s:
            src_stats[s] = src_stats.get(s, 0) + 1

    return {"ok": True, "dryRun": bool(dry_run), "total": len(idx),
            "filled": changed, "kept": kept, "missing": missing,
            "bySeries": dist, "sourceStats": src_stats}


def series_of(title, index=None, series_state=None):
    """按标题查系列名；查不到返回 None。供渲染层/归档层复用。"""
    idx = index if index is not None else paths.read_json(paths.index(), [])
    ss = series_state if series_state is not None else paths.read_json(paths.series(), {})
    tmap, _ = build_title_map(idx, series_state=ss)
    names = pillar_names(ss)
    p = tmap.get(_norm(title))
    return names.get(p) if p else None


if __name__ == "__main__":
    print(json.dumps(backfill(dry_run=True), ensure_ascii=False, indent=2))
