<script setup lang="ts">
import { onMounted } from 'vue'
import { tagState, themeState, stTokenState, articleOptions, sysState, contractState } from './engine/storeSt'
import TagBox from './components/settings/TagBox.vue'
import ThemeCard from './components/settings/ThemeCard.vue'
import TokenForm from './components/settings/TokenForm.vue'
import KVList from './components/settings/KVList.vue'
import AdminShell from './components/AdminShell.vue'
import './styles/settings.css'

const H: Record<string, (...a: any[]) => any> = {}
onMounted(async () => {
  const eng = await import('./engine/settings')
  eng.installGlobals()
  Object.assign(H, {
    vueOnTagRemove: eng.vueOnTagRemove, vueOnThemeOp: eng.vueOnThemeOp,
    vueOnTokenInput: eng.vueOnTokenInput, vueLoadAll: eng.vueLoadAll, vueSaveAll: eng.vueSaveAll,
    vueStepNum: eng.vueStepNum, vueToggleSecret: eng.vueToggleSecret, vueNewTheme: eng.vueNewTheme,
    vueResetTokens: eng.vueResetTokens, vueDeleteTheme: eng.vueDeleteTheme,
    vueRefreshPreview: eng.vueRefreshPreview, vueQuickClear: eng.vueQuickClear
  })
})
</script>

<template>
<div class="vue-root">
<AdminShell active="settings">
<div class="app">
  <header>
    <div class="left">
      <div><h1>系统设置</h1><div class="sub">SYSTEM SETTINGS · 内容运营台 内容运营台</div></div>
    </div>
    <div class="right">
      <div class="state">当前主题 <b id="hdTheme">—</b> · <span id="hdDirty">已保存</span></div>
      <button class="btn gh" @click="H.vueLoadAll?.()" data-ic="refresh">重新载入</button>
      <button class="btn pri" @click="H.vueSaveAll?.()">保存全部设置</button>
    </div>
  </header>

  <div class="body">
    <aside>
      <div class="grp">配置分组</div>
      <button class="navitem on" data-sec="content"><span class="nav-ic" data-ic="edit"></span>内容配置</button>
      <button class="navitem" data-sec="gen"><span class="nav-ic" data-ic="spark"></span>生成与配图</button>
      <button class="navitem" data-sec="pub"><span class="nav-ic" data-ic="external"></span>发布与凭据</button>
      <button class="navitem" data-sec="theme"><span class="nav-ic" data-ic="layers"></span>文章主题</button>
      <button class="navitem" data-sec="system"><span class="nav-ic" data-ic="chart"></span>系统与数据</button>
      <div class="foot">
        设置保存在<b>远程服务</b>（唯一真源），本地不保留可编辑副本；凭据脱敏存储于服务端 secrets.json。<br/>
        定时任务（每日 09:00）每次运行前经 MCP 读取，保存后对下一次生成生效。<br/>
        「配置生效契约」显示每项是否被写作/发布链路真正消费。<b>不会改动已生成的文章与草稿。</b>
      </div>
    </aside>

    <main>
      <!-- 1 内容配置 -->
      <section class="sec on" id="sec-content">
        <div class="sec-h"><h2>内容配置</h2><p>决定定时任务写什么、写多长</p></div>
        <div class="card">
          <h3>选题与读者</h3>
          <p class="desc">选题方向进入选题池，与四大支柱轮转共同决定下一篇；支柱进度由服务端读取，不在本地维护。</p>
          <div class="fld" style="margin-bottom:14px">
            <label>选题方向（回车添加，点 × 删除）</label>
            <div class="tags" id="tagBox"><TagBox :tags="tagState.tags" @remove="(i)=>H.vueOnTagRemove?.(i)"/></div>
            <input id="tagInput" type="text" placeholder="例如：Spring Boot 实战，输入后按回车"/>
          </div>
          <div class="grid2">
            <div class="fld"><label>目标读者</label><input id="cfg_audience" type="text"/>
              <span class="hint">写入生成规范，影响行文深度与术语密度</span></div>
            <div class="fld"><label>作者署名</label><input id="cfg_author" type="text"/>
              <span class="hint">用于公众号草稿 author 字段</span></div>
          </div>
        </div>
        <div class="card">
          <h3>篇幅</h3>
          <p class="desc">写作目标字数与发布前校验闸门都读这里，两处天然一致；改完下一次生成生效。</p>
          <div class="grid2">
            <div class="fld"><label>字数下限</label>
              <div class="num"><input id="cfg_wmin" type="number" min="200" max="20000" step="100"/>
                <div class="stepper"><button @click="H.vueStepNum?.('cfg_wmin',100)">▲</button><button @click="H.vueStepNum?.('cfg_wmin',-100)">▼</button></div></div></div>
            <div class="fld"><label>字数上限</label>
              <div class="num"><input id="cfg_wmax" type="number" min="200" max="40000" step="100"/>
                <div class="stepper"><button @click="H.vueStepNum?.('cfg_wmax',100)">▲</button><button @click="H.vueStepNum?.('cfg_wmax',-100)">▼</button></div></div></div>
          </div>
        </div>
      </section>

      <!-- 2 生成与配图 -->
      <section class="sec" id="sec-gen">
        <div class="sec-h"><h2>生成与配图</h2><p>配图策略与图片风格</p></div>
        <div class="card">
          <h3>配图策略</h3>
          <p class="desc">封面图必须生成；文中插图按需绘制（架构图 / 流程图用 SVG 转 PNG，不用 ASCII 框线）。</p>
          <div class="grid2">
            <div class="fld"><label>配图风格</label>
              <input id="cfg_imageStyle" type="text" list="styleList"/>
              <datalist id="styleList">
                <option value="flat illustration"/><option value="tech blueprint"/>
                <option value="minimal geometric"/><option value="isometric 3D"/>
              </datalist>
              <span class="hint">传给封面生成提示词，保证系列视觉统一</span></div>
            <div class="fld"><label>主题标识（自动同步）</label>
              <input id="cfg_themeName" class="readonly" type="text" readonly/>
              <span class="hint">由「文章主题」页启用的主题自动写入，供定时任务识别</span></div>
          </div>
          <div style="margin-top:16px" class="swrow">
            <div class="tx"><b>跳过所有文中插图</b><span>开启后仅生成封面；适合纯代码解析类文章</span></div>
            <div class="sw"><input type="checkbox" id="cfg_skipImages"/><i></i></div>
          </div>
        </div>
        <div class="card">
          <h3>生成规范摘要（只读）</h3>
          <p class="desc">以下为固定的写作底线规范（不可配置）；可调项见上方各卡片与「配置生效契约」。</p>
          <div class="kv">
            <div class="k">内容支柱</div><div class="v">A 实战工程 / B AI 工程化 / C 语言框架深挖 / D 排错避坑，按 series_state.json 轮转</div>
            <div class="k">文章结构</div><div class="v">标题 ≤32 字 + 副标题 + 简介 ≤120 字 + 封面 + 可运行代码 + 架构说明 + 封装取舍</div>
            <div class="k">代码规范</div><div class="v">pre&gt;code 带 language-xxx 标注，单行 ≤46 字符，发布器自动语法高亮</div>
            <div class="k">归档路径</div><div class="v">articles/data/content/&lt;YYYY-MM&gt;/ 下，配图在同目录 assets/，index.json 路径带月份前缀</div>
          </div>
        </div>
      </section>

      <!-- 3 发布与凭据 -->
      <section class="sec" id="sec-pub">
        <div class="sec-h"><h2>发布与凭据</h2><p>草稿箱发布链路，不群发</p></div>
        <div class="card">
          <h3>发布开关</h3>
          <p class="desc">关闭自动发布后，定时任务只生成文章，需到「文章管理」页手动点「一键发布」。</p>
          <div class="swrow" style="margin-bottom:10px">
            <div class="tx"><b>生成后自动建草稿</b><span>autoPublish · 走公众号原始接口 draft/add</span></div>
            <div class="sw"><input type="checkbox" id="cfg_autoPublish"/><i></i></div>
          </div>
          <div class="grid2" style="margin-top:14px">
            <div class="fld"><label>发布目标</label>
              <select id="cfg_publishTarget">
                <option value="wechat">wechat · 公众号草稿箱</option>
                <option value="none">none · 只归档，不发布</option>
              </select></div>
            <div class="fld"><label>公众号原始 ID（可选）</label><input id="cfg_wechatAccountId" type="text"/>
              <span class="hint">仅作记录，接口调用使用下方 AppId</span></div>
          </div>
        </div>
        <div class="card">
          <h3>文末增长组件</h3>
          <p class="desc">发布时自动追加到正文末尾，不改动已归档文章。公众号正文禁外链，三段均为纯文本；关闭开关即完全不注入。</p>
          <div class="swrow" style="margin-bottom:12px">
            <div class="tx"><b>启用文末三件套</b><span>growth.enabled · 影响下一次建草稿</span></div>
            <div class="sw"><input type="checkbox" id="cfg_growthEnabled"/><i></i></div>
          </div>
          <div class="fld" style="margin-bottom:10px"><label>① 关注引导</label>
            <input id="cfg_growthFollow" type="text"/></div>
          <div class="fld" style="margin-bottom:10px"><label>② 系列提示</label>
            <input id="cfg_growthSeries" type="text"/>
            <span class="hint">占位符 {"{series}"} = 系列名，{"{n}"} = 同系列篇数；文章无系列时自动省略</span></div>
          <div class="fld"><label>③ 互动钩子</label>
            <input id="cfg_growthEngage" type="text"/></div>
        </div>
        <div class="card">
          <h3>接口凭据</h3>
          <p class="desc">凭据保存在服务端 secrets.json（脱敏显示），不写入文章或日志，不上传任何第三方。不改则保留原值，清空则删除。</p>
          <div class="grid2">
            <div class="fld"><label>AppId</label><input id="cfg_appId" type="text"/></div>
            <div class="fld"><label>AppSecret</label>
              <div class="secret"><input id="cfg_appSecret" type="password"/>
                <button class="eye" id="eyeBtn" title="显示 / 隐藏" @click="H.vueToggleSecret?.()">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>
                    <line id="eyeSlash" x1="3" y1="3" x2="21" y2="21" stroke="currentColor"/>
                  </svg></button></div>
              <span class="hint">微信公众平台 → 开发 → 基本配置</span></div>
          </div>
          <div style="margin-top:14px;font-size:11px;color:var(--warn);line-height:1.8">
            <span data-ic="alert"></span> 原创声明：draft/add 接口不支持指定原创，需在公众号后台群发时手动勾选。<br/>
            <span data-ic="alert"></span> 传播数据来自公众号后台网页端导出的 .xls（可扫码登录态一键拉取）；官方统计 API 已不使用，无需微信认证。
          </div>
        </div>
      </section>

      <!-- 4 文章主题 -->
      <section class="sec" id="sec-theme">
        <div class="sec-h"><h2>文章主题</h2><p>多主题管理 · 22 个配色 token · 公众号版实时预览</p></div>
        <div class="theme-wrap">
          <div>
            <div class="card">
              <h3>主题库</h3>
              <p class="desc">点卡片进入编辑，点「启用」设为当前主题。内置主题不可删除，可先「复制」再改色。</p>
              <div class="tbar">
                <span class="chip" id="activeChip">当前启用：—</span>
                <span class="grow"></span>
                <button class="btn" @click="H.vueNewTheme?.()">＋ 复制新建</button>
                <button class="btn gh" @click="H.vueResetTokens?.()" data-ic="refresh">恢复默认配色</button>
              </div>
              <div class="themes" id="themeGrid"><ThemeCard v-for="t in themeState.cards" :key="t.id" :t="t" @op="(id,op)=>H.vueOnThemeOp?.(id,op)"/></div>
              <div class="tmeta">
                <div class="fld"><label>主题名称</label><input id="thName" type="text" maxlength="24"/></div>
                <div class="fld"><label>备注</label><input id="thDesc" type="text" maxlength="80"/></div>
                <button class="btn d" id="delThemeBtn" @click="H.vueDeleteTheme?.()">删除主题</button>
              </div>
            </div>
            <div class="card">
              <h3>配色编辑</h3>
              <p class="desc">改动即时反映到右侧预览；点「保存全部设置」后才写入 themes.json 并对新文章生效。</p>
              <div id="tokenBox"><TokenForm :groups="stTokenState.groups" @input="(k,v,el)=>H.vueOnTokenInput?.(k,v,el)"/></div>
            </div>
          </div>
          <div>
            <div class="card">
              <h3>实时预览</h3>
              <p class="desc">这里渲染的是公众号正文的最终内联样式，非网页版文章。</p>
              <div class="pvhead">
                <select id="pvArticle"><option value="">示例文章（含代码 / 列表 / 引用）</option><option v-for="o in articleOptions.list" :key="o.id" :value="o.id">{{ o.label }}</option></select>
                <button class="btn" @click="H.vueRefreshPreview?.()" data-ic="refresh">刷新</button>
              </div>
              <div class="pvbox"><iframe id="pvFrame" title="主题预览"></iframe></div>
              <div class="pvfoot">
                预览源：<b id="pvLabel">示例文章</b><br/>
                主题作用于 <b>publish_wechat.py</b> 的公众号渲染；定时任务生成网页版 HTML 时也会读取当前主题色。<br/>
                历史文章与已建草稿<b>不会被改写</b>，如需重发请在文章管理页手动操作。
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 5 系统与数据 -->
      <section class="sec" id="sec-system">
        <div class="sec-h"><h2>系统与数据</h2><p>只读运行状态 + 数据入口</p></div>
        <div class="card">
          <h3>运行状态</h3>
          <p class="desc">运行状态来自本地台账与已导入的传播快照，不做任何臆造。</p>
          <div class="kv" id="sysKv"><KVList :rows="sysState.kv"/></div>
        </div>
        <div class="card">
          <h3>内容支柱进度</h3>
          <p class="desc">series_state.json 记录轮转，避免「东一下西一下」的散乱选题。</p>
          <div class="kv" id="seriesKv"><KVList :rows="sysState.series"/></div>
        </div>
        <div class="card">
          <h3>配置生效契约</h3>
          <p class="desc">每项配置由谁消费、改了影响什么。<b>真生效</b>=写作或发布链路实际读取；仅展示/派生只读不属于可调开关。</p>
          <table class="contract-tbl">
            <thead><tr><th>配置项</th><th>状态</th><th>消费方</th><th>作用</th></tr></thead>
            <tbody>
              <tr v-for="r in contractState.rows" :key="r.key">
                <td><code>{{ r.key }}</code></td>
                <td><span class="badge" :class="'st-'+r.status">{{ r.statusText }}</span></td>
                <td>{{ r.consumer }}</td>
                <td>{{ r.effect }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="card">
          <h3>配置项清单</h3>
          <p class="desc">远程配置中的所有键均已在上方分组可视化，无隐藏配置。</p>
          <div id="keyChips" style="display:flex;flex-wrap:wrap;gap:7px"><span class="chip ok" v-for="(k,i) in sysState.keys" :key="i">{{ k }}</span></div>
        </div>
        <div class="card">
          <h3>数据快捷操作</h3>
          <p class="desc">传播表现数据来自公众号后台导出的 .xls / .xlsx 快照，可在文章管理页用扫码登录态一键拉取。</p>
          <div class="tbar">
      <a class="btn" href="/?view=reach">前往传播表现 <span data-ic="right"></span></a>
            <button class="btn gh" @click="H.vueQuickClear?.()">清除导入数据</button>
          </div>
        </div>
      </section>
    </main>
  </div>
</div>
</AdminShell>
<div class="toast" id="toast"></div>
</div>
</template>
