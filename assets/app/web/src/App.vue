<script setup lang="ts">
import { onMounted } from 'vue'
import { out, wallState, kpiState, railState, srcState } from './engine/store'
import { initDashboard, wallAction, vueSetView, vueOpenImport, vueClearRemote,
  vueCloseImport, vueDoImport, vueStepNum, vueToggleSecret, vueCloseConfig, vueSaveConfig } from './engine/dashboard'
import ChartWall from './components/charts/ChartWall.vue'
import KpiCard from './components/KpiCard.vue'
import ArticleRail from './components/ArticleRail.vue'
import './styles/dashboard.css'

onMounted(() => { initDashboard() })
const openArticle = (id: any) => { location.href = '/manage?id=' + id }
</script>

<template>
<div class="vue-root">
<div class="dash">
  <header>
    <div class="left">
      <div class="logo">码</div>
      <div>
        <h1>内容运营台 · 技术内容运营大屏</h1>
        <div class="sub">CONTENT OPERATION DASHBOARD</div>
      </div>
    </div>
    <div class="vtabs">
      <button class="vtab on" id="tabLocal" @click="vueSetView('local')">内容生产</button>
      <button class="vtab" id="tabReach" @click="vueSetView('reach')">传播表现</button>
      <button class="vtab" id="tabStrategy" @click="vueSetView('strategy')">写作策略</button>
      <button class="vtab" id="tabEvolve" @click="vueSetView('evolve')">策略演进</button>
      <button class="vtab" id="tabAttr" @click="vueSetView('attr')">归因矩阵</button>
      <button class="vtab" id="tabContent" @click="vueSetView('content')">内容诊断</button>
    </div>
    <div class="src" id="srcLine"><span class="badge" :class="srcState.ok ? 'ok' : 'off'">{{ srcState.badge }}</span><span>{{ srcState.label }}</span></div>
    <div class="tacts">
      <button class="tbtn" @click="vueOpenImport()">导入数据</button>
      <button class="tbtn ghost" @click="vueClearRemote()">清除</button>
      <a class="mbtn" href="/manage" style="text-decoration:none">文章管理 <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6"/></svg></a>
      <a class="iconbtn" href="/settings" title="系统设置（配置 / 多主题）" style="text-decoration:none"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg></a>
    </div>
    <div class="clock"><div class="t" id="clk">{{ out.clk }}</div><div class="d" id="dt">{{ out.dt }}</div></div>
  </header>
  <div class="kpis" id="kpis"><KpiCard v-for="(c, i) in kpiState.cards" :key="i" :card="c"/></div>

  <div class="stage" id="stage">
    <ChartWall :spec="wallState.spec" @action="(name: string, arg?: string) => wallAction(name, arg)"/>
  </div>

  <div class="matrix">
    <div class="head">
      <h2>文章矩阵</h2>
      <div class="tools">
        <span class="hint" id="matrixMeta">{{ out.matrixMeta }}</span>
        <span class="hint">向左无缝滚动 · 悬停暂停 · 点击进入管理</span>
        <a class="mbtn" href="/manage">进入文章管理 <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6"/></svg></a>
      </div>
    </div>
    <ArticleRail :cards="railState.cards" :duration="railState.duration" @open="openArticle"/>
  </div>
</div>

<!-- config modal -->
<div class="mask" id="cfgMask">
  <div class="cfg">
    <h3>全局配置</h3>
    <div class="field"><label>选题方向（逗号分隔）</label><textarea id="cfg_topics"></textarea></div>
    <div class="row">
      <div class="field"><label>字数下限</label><div class="num">
        <input id="cfg_wmin" type="number" min="100" max="99999" step="100"/>
        <span class="stepper"><i @click="vueStepNum('cfg_wmin',100)">▲</i><i @click="vueStepNum('cfg_wmin',-100)">▼</i></span>
      </div></div>
      <div class="field"><label>字数上限</label><div class="num">
        <input id="cfg_wmax" type="number" min="100" max="99999" step="100"/>
        <span class="stepper"><i @click="vueStepNum('cfg_wmax',100)">▲</i><i @click="vueStepNum('cfg_wmax',-100)">▼</i></span>
      </div></div>
    </div>
    <div class="field"><label>配图风格</label><input id="cfg_imageStyle" type="text"/></div>
    <div class="field"><label>作者署名</label><input id="cfg_author" type="text"/></div>
    <div class="row">
      <div class="field"><label>AppId</label><input id="cfg_appId" type="text"/></div>
      <div class="field"><label>AppSecret</label><div class="secret">
        <input id="cfg_appSecret" type="password" autocomplete="new-password" spellcheck="false"/>
        <button type="button" class="eye" id="eyeBtn" @click="vueToggleSecret()"
                title="显示 AppSecret" aria-label="显示或隐藏 AppSecret">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M1.5 12S5 5.5 12 5.5 22.5 12 22.5 12 19 18.5 12 18.5 1.5 12 1.5 12Z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
        </button>
      </div></div>
    </div>
    <div class="field"><label class="switch"><input id="cfg_skipImages" type="checkbox"/> 跳过配图（仅文字）</label></div>
    <div class="field"><label class="switch"><input id="cfg_autoPublish" type="checkbox"/> 定时任务自动发布</label>
      <div style="font-size:11.5px;color:var(--muted);margin-top:4px">关闭时：仅建草稿<span class="qmark" title="关闭后，定时任务只生成草稿，由你在文章管理页手动点「一键发布」">?</span></div></div>
    <div class="actions">
      <button class="btn g" @click="vueCloseConfig()">取消</button>
      <button class="btn p" @click="vueSaveConfig()">保存配置</button>
    </div>
  </div>
</div>

<!-- import modal -->
<div class="mask" id="impMask">
  <div class="cfg">
    <h3>导入公众号数据</h3>
    <div class="stepbar">
      <div class="sp done" title="公众号后台 → 内容分析 / 图文分析 → 导出数据；推荐「图文分析 → 单篇」（表头含「标题」）"><span class="dot">✓</span><span class="lb">导出单篇</span></div>
      <div class="sp now" title="选择导出文件，可一次多选；.xls/.xlsx/.csv/.tsv、UTF-16/GBK、伪 Excel 均兼容"><span class="dot">2</span><span class="lb">选择文件</span></div>
      <div class="sp" title="导入后传播表现视图立即显示真实图表，并同步写入写作策略反馈台账"><span class="dot">3</span><span class="lb">导入刷新</span></div>
    </div>
    <details class="st-more"><summary>格式与口径<span class="cnt">?</span></summary><div class="inner"><div class="st-note">
      兼容 .xls/.xlsx/.csv/.tsv / UTF-16 / GBK / 伪 Excel，自动识别表头。「渠道日报」无标题列只能画趋势。快照不自动更新，重导再导入即可刷新；「数据明细」按标题逐篇补互动字段，重复导入不覆盖。
    </div></div></details>
    <div class="field"><label>选择导出文件（可多选）</label>
      <input id="csvFile" type="file" accept=".xls,.xlsx,.csv,.tsv,.txt" multiple/></div>
    <div class="actions">
      <button class="btn g" @click="vueCloseImport()">取消</button>
      <button class="btn p" @click="vueDoImport()">导入并刷新</button>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>
</div>
</template>
