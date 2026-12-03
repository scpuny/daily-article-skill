<script setup lang="ts">
import { onMounted } from 'vue'
import { listState, detailState, metaState, themeListState, tokenState } from './engine/storeMg'
import ArticleItem from './components/manage/ArticleItem.vue'
import DetailHint from './components/manage/DetailHint.vue'
import MetaInfo from './components/manage/MetaInfo.vue'
import ThemeCard from './components/manage/ThemeCard.vue'
import TokenForm from './components/manage/TokenForm.vue'
import AdminShell from './components/AdminShell.vue'
import './styles/manage.css'

const H: Record<string, (...a: any[]) => any> = {}
const onToken = (key: string, value: string, el: HTMLInputElement) => H.vueOnTokenInput?.(key, value, el)
onMounted(async () => {
  const eng = await import('./engine/manage')
  eng.installGlobals()
  Object.assign(H, {
    vueOnTokenInput: eng.vueOnTokenInput, vueLoad: eng.vueLoad,
    vueOpenDelete: eng.vueOpenDelete, vueCloseDelete: eng.vueCloseDelete,
    vueDoDelete: eng.vueDoDelete, vuePublish: eng.vuePublish, vueCloseSession: eng.vueCloseSession
  })
})
</script>

<template>
<div class="vue-root">
<AdminShell active="manage">
<div class="app">
  <header>
    <div class="left">
      <div><h1>文章管理</h1><div class="sub">ARTICLE MANAGEMENT</div></div>
    </div>
    <div class="headStat">
      <span>共<b id="hTotal">0</b>篇</span>
      <span>已发布<b id="hPub">0</b></span>
      <span>待发布<b id="hUnpub">0</b></span>
    </div>
  </header>

  <div class="main">
    <aside class="side">
      <div class="filter">
        <input class="search" id="q" type="search" placeholder="搜索标题 / 副标题 / 日期" autocomplete="off"/>
        <div class="row">
          <div class="seg" id="seg">
            <button data-s="all" class="on">全部</button>
            <button data-s="pub">已发布</button>
            <button data-s="unpub">待发布</button>
          </div>
          <button class="iconbtn" title="刷新" @click="H.vueLoad?.()">⟳</button>
        </div>
      </div>
      <div class="detailbar">
        <div class="r">
          <button class="dbtn" id="fetchAll" disabled data-ic="download" title="分批拉取所有未采集过、链接齐全的单篇明细；不再限制发表天数，单次最多 60 篇、每批 5 篇，可随时停止">拉取明细</button>
          <button class="dbtn g" id="refetchAll" disabled data-ic="refresh" title="分批重新拉取已采集过的单篇明细，用最新数据覆盖并刷新采集时间；单次最多 60 篇、每批 5 篇，可随时停止">重拉定格</button>
        </div>
        <div class="r">
          <button class="dbtn g" id="fetchTotal" data-ic="download" title="按当前登录态拉取近 30 天图文总表并导入：刷新 KPI 快照、补 msgid 台账、落盘 ~/Downloads">总表 30 天</button>
          <button class="dbtn g" id="sessionBtn" data-ic="key" title="扫码登录公众号后台，或用 Copy as cURL 兜底">登录态</button>
        </div>
        <div class="dhint" id="detailHint"><DetailHint :bits="detailState.bits"/></div>
        <div class="dprog" id="batchProg" hidden>
          <div class="pb"><i id="batchBar"></i></div>
          <span id="batchTxt">准备中…</span>
          <button class="pstop" id="batchStop" title="停止后续批次；已完成的不会重复拉取">停止</button>
        </div>
      </div>
      <div class="list" id="list"><ArticleItem v-for="a in listState.items" :key="a.id" :a="a"/><div class="empty" v-if="listState.empty">没有匹配的文章<br>换个关键词或筛选条件试试</div></div>
      <div class="sidefoot" id="sidefoot">—</div>
    </aside>

    <section class="work">
      <div class="meta" id="meta"><MetaInfo :m="metaState"/></div>
      <div class="viewer theme-open" id="viewer">
        <div class="paper"><iframe id="frame" src="about:blank"></iframe></div>
        <div class="ph" id="viewerPh">从左侧选择一篇文章开始预览</div>
        <button class="thandle" id="tdHandle" title="展开主题面板" data-ic="layers">主题</button>

        <aside class="tdraw" id="tdraw">
          <div class="td-head">
            <div><b data-ic="layers">文章主题</b><span class="cur" id="tdCur">当前启用：—</span></div>
            <div class="ops">
              <a class="td-ico" href="/settings?sec=theme" data-ic="settings" title="完整主题管理（复制 / 删除 / 重命名）"></a>
              <button class="td-ico" id="tdCollapse" title="向右收起">»</button>
            </div>
          </div>
          <div class="td-tools">
            <div class="td-btns">
              <button class="td-btn" id="tdPv" data-ic="layers">预览此主题</button>
              <button class="td-btn" id="tdBack" disabled data-ic="left">返回网页版</button>
            </div>
            <div class="td-note" id="tdPvNote">网页版原文 · 点卡片按公众号版预览（不改文件）</div>
          </div>
          <div class="td-body">
            <div class="td-sec">
              <div class="td-lbl">主题库 <span class="dirty" id="tdDirty" style="display:none">未保存</span></div>
              <div class="td-list" id="tdList"><ThemeCard v-for="t in themeListState.cards" :key="t.id" :t="t"/><div class="empty" v-if="themeListState.empty" style="padding:16px">暂无主题</div></div>
            </div>
          </div>
          <div class="td-tokbar">
            <details class="tdet" id="tdet">
              <summary>配色微调 <span style="font-size:10px;color:var(--muted)">22 个 token</span></summary>
              <div class="tg" id="tdToks"><TokenForm :groups="tokenState.groups" @input="(k,v,el)=>onToken(k,v,el)"/></div>
            </details>
          </div>
          <div class="td-foot">
            <span class="hint">历史文章与已建草稿不会被改写</span>
            <button class="td-btn pri" id="tdSave" style="flex:0 0 96px;min-width:0">保存主题</button>
          </div>
        </aside>
      </div>
      <div class="footbar">
        <div class="st" id="st">—</div>
        <div class="ops">
          <button class="btn d" id="delBtn" @click="H.vueOpenDelete?.()" disabled>删除文章</button>
          <a class="btn g" id="mdLink" href="#" target="_blank" rel="noopener" style="display:none">查看 Markdown</a>
          <button class="btn p" id="pubBtn" @click="H.vuePublish?.()" disabled>一键发布到公众号</button>
        </div>
      </div>
    </section>
  </div>
</div>
</AdminShell>

<!-- 删除确认 -->
<div class="mask" id="delMask">
  <div class="del">
    <h3>确认删除文章</h3>
    <p>将从文章列表移除，并把 HTML / Markdown / 封面文件移入 <b>.trash</b> 目录，需要时可按 <b>_meta.json</b> 手动恢复。</p>
    <span class="nm" id="delTitle"></span>
    <p class="warn">注意：不会删除公众号里已发布的草稿，如需清理请到公众号后台操作。</p>
    <div class="actions">
      <button class="btn g" @click="H.vueCloseDelete?.()">取消</button>
      <button class="btn d" @click="H.vueDoDelete?.()">确认删除</button>
    </div>
  </div>
</div>

<!-- 第五批：公众号后台登录态（扫码登录为主，Copy as cURL 兜底） -->
<div class="mask" id="sessMask">
  <div class="del" style="width:620px">
    <h3 style="color:#bfe0ff">配置公众号后台登录态</h3>
    <p>点「扫码登录」→ 用公众号管理员/运营者微信扫码并确认，token + Cookie 自动写入本机
      <b>state/mp_session.json</b>（权限 600，已 gitignore）。走公众号后台自有扫码链路，
      不需要企业认证、AppSecret 或 access_token；接口不回传 Cookie 明文。</p>

    <div class="acct-card" id="acctCard" style="margin:8px 0 4px;padding:8px 12px;border:1px solid rgba(120,180,255,.25);border-radius:8px;font-size:12px;color:var(--muted);background:rgba(10,20,40,.35)">
      绑定账号 · <b style="color:#bfe0ff">appId</b> <span id="acctAppId">—</span>
      &nbsp;|&nbsp; <b style="color:#bfe0ff">数据归属 __biz</b> <span id="acctBiz">—</span>
      <div style="margin-top:6px;line-height:1.7">当前出网 IP（草稿白名单用）：<b id="myIp" style="color:#bfe0ff">检测中…</b>
        <a href="javascript:void(0)" id="myIpRefresh" title="重新探测出口 IP" style="color:var(--cyan);font-size:11px;margin-left:6px">刷新</a>
        <span id="myIpErr" style="color:var(--danger);font-size:11px;margin-left:6px"></span>
      </div>
    </div>

    <div class="scanbox">
      <div class="scan-left">
        <div class="scan-qr">
          <span id="scanPlaceholder">点击「扫码登录」<br/>显示二维码</span>
          <img id="scanQr" alt="公众号登录二维码" style="display:none"/>
        </div>
        <div class="scan-tip" id="scanTip">二维码有效期约 3 分钟</div>
      </div>
      <div class="scan-right">
        <div class="scan-steps">
          <p><b>1</b> 点「扫码登录」生成二维码</p>
          <p><b>2</b> 微信扫码 → 手机上点「确认登录」</p>
          <p><b>3</b> 自动写入，下方状态变为「已配置」</p>
        </div>
        <p class="scan-note">若提示短信/管理员二次验证，或该微信绑定多个公众号需在浏览器选账号，
          展开下方「粘贴 cURL」兜底。后续拉取明细 / 总表 30 天共用这份登录态。</p>
        <div class="scan-btns">
          <button class="btn p" id="scanStart" data-ic="key">扫码登录</button>
          <button class="btn g" id="scanCancel" style="display:none">取消</button>
        </div>
      </div>
    </div>

    <details id="scanDiag" style="margin-top:10px">
      <summary style="cursor:pointer;color:var(--cyan);font-size:11px">诊断信息（轮询原始响应，token 已打码）</summary>
      <pre id="scanTrace" style="max-height:130px;overflow:auto;background:rgba(6,13,28,.8);padding:8px;border-radius:8px;font-size:10px;color:var(--muted);white-space:pre-wrap;word-break:break-all">（暂无）</pre>
    </details>

    <details id="curlFallback">
      <summary>兜底：粘贴 Chrome Copy as cURL</summary>
      <p>登录 mp.weixin.qq.com 后台 → F12 → Network → 任选一条 mp.weixin.qq.com 请求 → 右键 Copy →
        <b>Copy as cURL (bash)</b>。只提取 token / Cookie / UA，写入同一份登录态文件。</p>
      <textarea id="curlText" spellcheck="false" placeholder="curl 'https://mp.weixin.qq.com/cgi-bin/home?t=home/index&amp;lang=zh_CN&amp;token=...' \
  -H 'cookie: ...' \
  -H 'user-agent: Mozilla/5.0 ...'"></textarea>
      <div class="actions" style="margin-top:8px">
        <button class="btn p" id="sessSave">保存登录态</button>
      </div>
    </details>

    <p class="warn" id="sessState">当前：未配置</p>
    <div class="actions">
      <button class="btn g" id="sessCheck" title="用台账里第一篇探测登录态能否拉到数据，不下载文件">登录态自检</button>
      <button class="btn g" @click="H.vueCloseSession?.()">关闭</button>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>
</div>
</template>
