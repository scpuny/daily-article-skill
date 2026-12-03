#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""配置消费契约：每个配置项的消费方与生效状态的唯一事实来源。

存在的意义（治理「假开关」）：
  设置页展示的字段，必须能在写作/发布链路里找到真实消费方。
  status 三态：
    live    真生效——被 SKILL 或某个 MCP/发布工具读取并影响产物
    partial 部分生效——仅展示/记录，不影响文章或发布
    derived 派生只读——由其他配置自动推导，不接受手工写入

  新增或修改配置项时，必须同步本文件与 skills/daily-article/SKILL.md 的
  「配置消费契约」章节，否则前端会显示错误状态。
"""

CONTRACT = {
    "topics":          {"status": "live", "consumer": "wb_next_topic + SKILL 选题",
                        "effect": "进入选题池，与 series_state 轮转共同决定下一篇支柱与角度"},
    "audience":        {"status": "live", "consumer": "SKILL 写作规范",
                        "effect": "决定行文深度、术语密度与示例选型"},
    "wordRange":       {"status": "live", "consumer": "SKILL 写作 + wb_lint_article 字数闸门",
                        "effect": "决定正文目标字数，并作为发布前校验区间"},
    "imageStyle":      {"status": "live", "consumer": "SKILL 封面提示词",
                        "effect": "决定 ImageGen 封面的视觉风格描述"},
    "skipImages":      {"status": "live", "consumer": "SKILL 文中配图",
                        "effect": "开启后只出封面，不生成文中插图"},
    "autoPublish":     {"status": "live", "consumer": "SKILL → wb_publish_article 门禁",
                        "effect": "关闭后只归档，需在文章管理页手动发布"},
    "publishTarget":   {"status": "live", "consumer": "SKILL → wb_publish_article 门禁",
                        "effect": "none 时只归档不发布"},
    "author":          {"status": "live", "consumer": "publish_wechat.py 草稿署名",
                        "effect": "公众号草稿 author 字段"},
    "appId":           {"status": "live", "consumer": "publish_wechat / mp_session / account",
                        "effect": "公众号接口身份（存 secrets.json）"},
    "appSecret":       {"status": "live", "consumer": "publish_wechat / draft_reconcile",
                        "effect": "公众号接口凭据（存 secrets.json，界面脱敏）"},
    "themeName":       {"status": "derived", "consumer": "wb_save_theme 自动同步",
                        "effect": "由启用的主题派生，不接受手工修改"},
    "wechatAccountId": {"status": "partial", "consumer": "仅展示",
                        "effect": "仅作记录，不参与任何接口调用"},
    "growth":          {"status": "live", "consumer": "publish_wechat.render 文末组件",
                        "effect": "发布时注入关注引导/系列提示/互动钩子，不写归档源文件"},
}


def public():
    """返回可供接口输出的副本。"""
    return {k: dict(v) for k, v in CONTRACT.items()}


def writable_keys():
    """允许程序化写入的键：排除派生字段。"""
    return [k for k, v in CONTRACT.items() if v["status"] != "derived"]


def mask_secrets(cfg):
    """返回脱敏后的配置副本，附带 _secretsConfigured 供界面展示。"""
    out = dict(cfg or {})
    for k in ("appId", "appSecret"):
        if out.get(k):
            v = str(out[k])
            out[k] = v[:4] + "*" * max(0, len(v) - 4)
    out["_secretsConfigured"] = bool((cfg or {}).get("appSecret"))
    return out
