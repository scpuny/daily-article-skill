#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""SVG 技术示意图封面生成器（纯标准库 + rsvg-convert，不调模型、无水印）。

三要素：① 文章核心机制示意图（kind 选模板）；② 标题锚点（技术对象 + 关键数字）；
③ active 主题配色。输出 1536×1024 PNG，供草稿 thumb 与网页版 hero 使用。

用法：
  PY scripts/make_cover.py --title "Spring Boot 异常收口：4 层兜底" \
      --slug spring-exception --kind 分层 --out data/content/2026-11/assets/
  PY scripts/make_cover.py --title "..." --slug ... --kind 状态机 --dry-run   # 只出 SVG 预览路径
"""
import argparse
import html
import json
import os
import re
import subprocess
import sys

# 可移植引导：向上定位 src/paths.py
_d = os.path.dirname(os.path.abspath(__file__))
while _d != os.path.dirname(_d):
    if os.path.isfile(os.path.join(_d, "src", "paths.py")):
        break
    if os.path.isfile(os.path.join(_d, "paths.py")):
        break
    _d = os.path.dirname(_d)
for _p in (_d, os.path.join(_d, "src")):
    if _p not in sys.path:
        sys.path.insert(0, _p)
import paths

W, H = 1536, 1024
KINDS = ("分层", "漏斗", "状态机", "环形", "路径", "网格")


def theme(theme_name=None):
    """读 active 主题 token；theme_name 可覆盖为指定主题 id。"""
    data = json.load(open(os.path.join(paths.data_dir(), "themes.json"), encoding="utf-8"))
    tid = theme_name or data.get("active") or "aurora"
    for t in data.get("themes", []):
        if t.get("id") == tid or t.get("name") == tid:
            return t.get("tokens", {})
    return next((t.get("tokens", {}) for t in data.get("themes", []) if t.get("id") == data.get("active")), {})


def esc(s):
    return html.escape(str(s), quote=True)


def anchor(title):
    """从标题抽标题锚点：去冒号后的长尾，保留技术对象 + 关键数字。"""
    t = re.sub(r"[：:].*$", "", title).strip() or title
    m = re.search(r"(\d+)\s*(层|步|招|道|种|个|把|件|类)", title)
    if m:
        t = f"{m.group(1)} {m.group(2)}" + (f" · {t}" if len(t) <= 16 else "")
    return t[:26]


def split_lines(text, per=13):
    """中文按字数断行，英文/数字按词不断开。"""
    s = str(text)
    if len(s) <= per:
        return [s]
    lines, buf = [], ""
    for ch in s:
        buf += ch
        if len(buf) >= per:
            lines.append(buf)
            buf = ""
    if buf:
        lines.append(buf)
    return lines[:3]


def sketch(kind, tok, cx=1050, cy=470):
    """返回机制示意图 SVG 片段（右侧视觉区）。"""
    a, a2, ink = tok.get("accent", "#5b6cff"), tok.get("accent2", "#9a5bff"), tok.get("ink", "#1c2230")
    hero, sub = tok.get("heroBg", "#0f1220"), tok.get("heroSub", "#dfe3ff")
    parts = [f'<g opacity="0.97">']
    if kind == "分层":
        widths = [420, 350, 280, 210, 140]
        for i, w in enumerate(widths):
            y = cy - 230 + i * 92
            fill = a if i % 2 == 0 else a2
            parts.append(f'<rect x="{cx-w//2}" y="{y}" width="{w}" height="66" rx="12" '
                         f'fill="{fill}" opacity="{0.92-i*0.09:.2f}"/>')
            parts.append(f'<circle cx="{cx-w//2+30}" cy="{y+33}" r="9" fill="#fff" opacity="0.85"/>')
    elif kind == "漏斗":
        for i in range(5):
            w = 460 - i * 84
            y = cy - 220 + i * 96
            fill = a if i % 2 == 0 else a2
            parts.append(f'<path d="M{cx-w//2} {y} H{cx+w//2} L{cx+w//2-34} {y+72} '
                         f'H{cx-w//2+34} Z" fill="{fill}" opacity="{0.92-i*0.1:.2f}"/>')
    elif kind == "状态机":
        nodes = [(cx - 200, cy - 120), (cx + 180, cy - 120), (cx + 180, cy + 130), (cx - 200, cy + 130)]
        for i, (x, y) in enumerate(nodes):
            fill = a if i % 2 == 0 else a2
            parts.append(f'<rect x="{x-72}" y="{y-36}" width="144" height="72" rx="36" fill="{fill}"/>')
            parts.append(f'<circle cx="{x+44}" cy="{y}" r="11" fill="#fff" opacity="0.8"/>')
        for i in range(4):
            x1, y1 = nodes[i]
            x2, y2 = nodes[(i + 1) % 4]
            parts.append(f'<line x1="{x1+80}" y1="{y1}" x2="{x2-80}" y2="{y2}" '
                         f'stroke="{sub}" stroke-width="3" opacity="0.5"/>')
    elif kind == "环形":
        parts.append(f'<circle cx="{cx}" cy="{cy}" r="200" fill="none" stroke="{a}" stroke-width="46" opacity="0.35"/>')
        parts.append(f'<circle cx="{cx}" cy="{cy}" r="200" fill="none" stroke="{a2}" stroke-width="46" '
                     f'stroke-dasharray="620 640" stroke-linecap="round" transform="rotate(-90 {cx} {cy})"/>')
        parts.append(f'<circle cx="{cx}" cy="{cy}" r="118" fill="{hero}" opacity="0.7"/>')
        for i in range(8):
            import math
            ang = math.pi * 2 * i / 8
            x, y = cx + int(250 * math.cos(ang)), cy + int(250 * math.sin(ang))
            parts.append(f'<circle cx="{x}" cy="{y}" r="10" fill="{sub}" opacity="0.7"/>')
    elif kind == "路径":
        pts = [(cx - 240, cy + 150), (cx - 100, cy - 40), (cx + 40, cy + 60), (cx + 190, cy - 160), (cx + 270, cy - 40)]
        d = "M" + " L".join(f"{x} {y}" for x, y in pts)
        parts.append(f'<path d="{d}" fill="none" stroke="{a2}" stroke-width="16" opacity="0.35"/>')
        parts.append(f'<path d="{d}" fill="none" stroke="{a}" stroke-width="6" stroke-linecap="round"/>')
        for i, (x, y) in enumerate(pts):
            parts.append(f'<circle cx="{x}" cy="{y}" r="{18 if i in (0,len(pts)-1) else 12}" fill="{a if i%2==0 else a2}"/>')
    else:  # 网格
        for r in range(5):
            for c in range(5):
                x, y = cx - 240 + c * 120, cy - 200 + r * 100
                on = (r + c) % 3 == 0
                fill = a if on else a2
                parts.append(f'<rect x="{x}" y="{y}" width="88" height="66" rx="10" fill="{fill}" '
                             f'opacity="{0.95 if on else 0.35:.2f}"/>')
    parts.append('</g>')
    return "".join(parts)


def build_svg(title, kind, tok, subtitle=""):
    a, a2 = tok.get("accent", "#5b6cff"), tok.get("accent2", "#9a5bff")
    hero, htitle, hsub = (tok.get("heroBg", "#0f1220"), tok.get("heroTitle", "#ffffff"),
                          tok.get("heroSub", "#dfe3ff"))
    anchor_text = anchor(title)
    lines = split_lines(anchor_text, 12)
    title_svg = "".join(
        f'<text x="96" y="{300 + i * 92}" font-size="76" font-weight="700" fill="{htitle}">{esc(line)}</text>'
        for i, line in enumerate(lines))
    sub_svg = ""
    if subtitle:
        sub_lines = split_lines(subtitle, 22)[:2]
        sub_svg = "".join(
            f'<text x="100" y="{300 + len(lines) * 92 + 26 + i * 44}" font-size="32" '
            f'fill="{hsub}" opacity="0.85">{esc(line)}</text>' for i, line in enumerate(sub_lines))
    badge = f'<rect x="96" y="120" width="188" height="52" rx="26" fill="{a2}" opacity="0.9"/>' \
            f'<text x="190" y="155" font-size="28" font-weight="600" fill="#fff" text-anchor="middle">可复用方案</text>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="{hero}"/><stop offset="1" stop-color="{tok.get('codeBg','#1b2030')}"/>
</linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg)"/>
<circle cx="1420" cy="120" r="300" fill="{a}" opacity="0.07"/>
<circle cx="120" cy="960" r="240" fill="{a2}" opacity="0.06"/>
{badge}
{title_svg}
{sub_svg}
{sketch(kind, tok)}
<rect x="96" y="{H-96}" width="520" height="5" rx="2" fill="{a}" opacity="0.7"/>
<text x="96" y="{H-52}" font-size="26" fill="{hsub}" opacity="0.6">后端工程化 · 可复用的架构方案</text>
</svg>'''


def main():
    ap = argparse.ArgumentParser(description="生成 SVG 技术示意图封面（无水印）")
    ap.add_argument("--title", required=True, help="文章标题")
    ap.add_argument("--slug", required=True, help="文件名 slug")
    ap.add_argument("--kind", default="分层", choices=KINDS, help="机制图模板")
    ap.add_argument("--theme", default=None, help="主题 id 或名称（默认 active）")
    ap.add_argument("--subtitle", default="", help="封面副文案（可选）")
    ap.add_argument("--out", default=None, help="输出目录（默认当月 assets）")
    ap.add_argument("--dry-run", action="store_true", help="只写 SVG，不转 PNG")
    args = ap.parse_args()

    tok = theme(args.theme)
    if not tok:
        print(json.dumps({"error": "主题 token 读取失败"}, ensure_ascii=False))
        return 1

    if args.out:
        out_dir = args.out
    else:
        from datetime import datetime
        out_dir = os.path.join(paths.content_dir(), datetime.now().strftime("%Y-%m"), "assets")
    os.makedirs(out_dir, exist_ok=True)
    if os.path.isabs(out_dir):
        assets = out_dir
    else:
        assets = os.path.join(paths.home(), out_dir)

    svg_path = os.path.join(assets, args.slug + "-cover.svg")
    png_path = os.path.join(assets, args.slug + "-cover.png")
    if os.path.exists(png_path):
        print(json.dumps({"ok": True, "skipped": True, "png": png_path,
                          "reason": "封面已存在，防覆盖"}, ensure_ascii=False))
        return 0

    svg = build_svg(args.title, args.kind, tok, args.subtitle)
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg)
    result = {"ok": True, "svg": svg_path, "kind": args.kind,
              "anchor": anchor(args.title)}
    if not args.dry_run:
        try:
            subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), svg_path,
                            "-o", png_path], check=True, capture_output=True, text=True)
            result["png"] = png_path
        except (OSError, subprocess.CalledProcessError) as e:
            result["error"] = f"rsvg-convert 失败：{e}"
            result["ok"] = False
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
