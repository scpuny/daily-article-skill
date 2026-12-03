<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { checkSession, scanStart, scanStatus, scanCancel, saveCurl, accountInfo, myIp } from './engine/session'

const reason = new URLSearchParams(location.search).get('reason') || ''
const redirect = new URLSearchParams(location.search).get('redirect') || '/manage'
// 只允许站内跳转，防开放重定向
const safeRedirect = computed(() => redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/manage')

const valid = ref(false)
const checking = ref(true)
const loading = ref(false)
const msg = ref('')
const err = ref('')
const qr = ref('')
const sid = ref('')
const scanTip = ref('')
const trace = ref('')
const curl = ref('')
const showCurl = ref(false)
const tail = ref('')
const appIdTail = ref('—')
const bizTail = ref('—')
const ip = ref('检测中…')
let timer: any = null

async function refresh() {
  const st = await checkSession()
  valid.value = !!st.valid
  tail.value = st.tokenTail || ''
  checking.value = false
  if (st.valid) location.replace(safeRedirect.value)
}

function stopPoll() {
  if (timer) { clearInterval(timer); timer = null }
}

function resetScan() {
  stopPoll()
  sid.value = ''; qr.value = ''
  scanTip.value = '二维码有效期约 3 分钟'
  trace.value = '（暂无）'
}

async function poll() {
  if (!sid.value) return
  let r: any
  try { r = await scanStatus(sid.value) } catch { return }
  if (r.trace?.length) trace.value = r.trace.map((x: any) => `[${x.t}] ${x.tag}: ${x.raw}`).join('\n')
  if (r.state === 'waiting') {
    scanTip.value = `等待扫码… 剩余 ${r.remaining || 0}s`
    return
  }
  if (r.state === 'scanned' || r.state === 'confirming') {
    scanTip.value = r.error || '已扫码，正在完成登录…'
    return
  }
  if (r.state === 'ok') {
    stopPoll()
    scanTip.value = `登录成功 · token 尾号 ${r.tokenTail || ''}`
    await refresh()
    return
  }
  if (r.state === 'cancelled') { resetScan(); return }
  stopPoll()
  scanTip.value = '未完成：' + (r.error || '扫码已结束，请重新发起')
}

async function startScan() {
  err.value = ''; msg.value = ''
  if (sid.value) { try { await scanCancel(sid.value) } catch {} }
  resetScan()
  loading.value = true
  scanTip.value = '正在生成二维码…'
  try {
    const r = await scanStart()
    if (!r.ok) throw new Error(r.error || '生成二维码失败')
    sid.value = r.sid || ''
    qr.value = r.qr || ''
    scanTip.value = '请用微信扫码，并在手机上确认登录'
    loading.value = false
    timer = setInterval(poll, 1500)
    poll()
  } catch (e: any) {
    loading.value = false
    resetScan()
    err.value = '扫码登录发起失败：' + (e?.message || '未知原因')
  }
}

async function cancelScan() {
  if (sid.value) { try { await scanCancel(sid.value) } catch {} }
  resetScan()
}

async function doSaveCurl() {
  err.value = ''; msg.value = ''
  const text = curl.value.trim()
  if (!text) { err.value = '请先粘贴 Copy as cURL 内容'; return }
  loading.value = true
  try {
    const r = await saveCurl(text)
    if (!r.ok) throw new Error(r.error || '保存失败')
    curl.value = ''
    await refresh()
  } catch (e: any) {
    err.value = '保存失败：' + (e?.message || '未知原因')
  } finally {
    loading.value = false
  }
}

async function loadMeta() {
  try {
    const a = await accountInfo()
    appIdTail.value = a.configured ? ('尾号 ' + a.appIdTail) : '未配置'
    bizTail.value = a.hasBiz ? ('尾号 ' + a.bizTail) : '尚未识别'
  } catch { appIdTail.value = '读取失败'; bizTail.value = '读取失败' }
  try {
    const r = await myIp()
    ip.value = r.ok && r.ip ? r.ip + (r.cached ? '（缓存）' : '') : (r.error || '获取失败')
  } catch { ip.value = '获取失败' }
}

onMounted(() => { refresh(); loadMeta() })
onUnmounted(stopPoll)
</script>

<template>
<div class="login-root">
  <div class="login-card">
    <div class="brand">
      <span class="logo">码</span>
      <div><h1>公众号登录</h1><p>内容运营台 · 内容运营后台</p></div>
    </div>

    <div v-if="reason" class="notice">{{ reason }}</div>
    <div class="statebar">
      <span :class="valid ? 'ok' : 'no'">{{ checking ? '检测中…' : (valid ? '已登录' : '未登录') }}</span>
      <span v-if="tail">token 尾号 {{ tail }}</span>
      <span v-else>扫码或粘贴 cURL 后自动进入后台</span>
    </div>

    <div class="acct">
      绑定账号 · appId <b>{{ appIdTail }}</b> ｜ 数据归属 __biz <b>{{ bizTail }}</b>
      <div class="ip">当前出网 IP（草稿白名单用）：<b>{{ ip }}</b></div>
    </div>

    <div class="qrbox">
      <div class="qr">
        <img v-if="qr" :src="qr" alt="公众号登录二维码"/>
        <div v-else class="ph">点击「扫码登录」<br/>显示二维码</div>
      </div>
      <div class="qrt">
        <p class="tip">{{ scanTip }}</p>
        <div class="btns">
          <button class="btn pri" :disabled="loading" @click="startScan">扫码登录</button>
          <button v-if="sid" class="btn" @click="cancelScan">取消</button>
        </div>
        <p class="hint">用公众号管理员 / 运营者微信扫码并确认，token + Cookie 自动写入服务端 state/mp_session.json（权限 600）。</p>
      </div>
    </div>

    <details class="curl">
      <summary>兜底：粘贴 Chrome Copy as cURL</summary>
      <p>登录 mp.weixin.qq.com 后台 → F12 → Network → 任选一条 mp.weixin.qq.com 请求 → 右键 Copy as cURL (bash)。</p>
      <textarea v-model="curl" spellcheck="false" placeholder="curl 'https://mp.weixin.qq.com/cgi-bin/home?...' -H 'cookie: ...'"></textarea>
      <button class="btn pri sm" :disabled="loading" @click="doSaveCurl">保存登录态</button>
    </details>

    <p v-if="err" class="msg err">{{ err }}</p>
    <p v-if="msg" class="msg ok">{{ msg }}</p>

    <details class="diag">
      <summary>诊断信息（token 已打码）</summary>
      <pre>{{ trace }}</pre>
    </details>

    <div class="foot">
      <a href="/">返回大屏</a><span> · </span><span>大屏无需登录</span>
    </div>
  </div>
</div>
</template>

<style scoped>
.login-root {
  min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px;
  background: radial-gradient(900px 500px at 80% -10%, rgba(0, 212, 255, .10), transparent 60%),
    radial-gradient(700px 500px at 0% 110%, rgba(47, 128, 237, .12), transparent 60%), #060d1c;
  color: #e6eeff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
.login-card {
  width: 100%; max-width: 720px; padding: 24px 26px; border-radius: 16px;
  border: 1px solid rgba(64, 158, 255, .28);
  background: linear-gradient(180deg, rgba(13, 30, 58, .9), rgba(8, 21, 46, .75));
  box-shadow: 0 20px 60px rgba(0, 0, 0, .5);
}
.brand { display: flex; align-items: center; gap: 13px; margin-bottom: 16px; }
.logo {
  width: 42px; height: 42px; border-radius: 11px; display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 21px; color: #04122b; background: linear-gradient(135deg, #2f80ed, #00d4ff);
  box-shadow: 0 0 20px rgba(0, 212, 255, .5);
}
.brand h1 { margin: 0; font-size: 19px; letter-spacing: .5px; }
.brand p { margin: 3px 0 0; font-size: 11px; color: #7f93b8; letter-spacing: 1.5px; }
.notice {
  padding: 9px 12px; margin-bottom: 12px; border-radius: 8px; font-size: 12px;
  color: #ffd479; background: rgba(255, 181, 71, .1); border: 1px solid rgba(255, 181, 71, .3);
}
.statebar {
  display: flex; gap: 12px; align-items: center; padding: 10px 12px; margin-bottom: 12px;
  border-radius: 9px; background: rgba(6, 13, 28, .6); font-size: 12px; color: #9fb4d8;
}
.statebar .ok { color: #35d6a4; font-weight: 700; }
.statebar .no { color: #ff9a9a; font-weight: 700; }
.acct {
  padding: 10px 12px; margin-bottom: 14px; border-radius: 9px; font-size: 11.5px; color: #9fb4d8;
  border: 1px solid rgba(64, 158, 255, .2); background: rgba(10, 20, 40, .4);
}
.acct b { color: #bfe0ff; }
.acct .ip { margin-top: 6px; }
.qrbox { display: flex; gap: 20px; align-items: flex-start; }
.qr {
  flex: 0 0 190px; width: 190px; height: 190px; border-radius: 12px; overflow: hidden;
  border: 1px solid rgba(64, 158, 255, .3); background: #fff; display: flex; align-items: center; justify-content: center;
}
.qr img { width: 100%; height: 100%; object-fit: contain; }
.qr .ph { color: #4a5a78; font-size: 12px; text-align: center; line-height: 1.8; }
.qrt { flex: 1; min-width: 0; }
.qrt .tip { margin: 0 0 12px; font-size: 12.5px; color: #bfe0ff; }
.qrt .btns { display: flex; gap: 8px; margin-bottom: 12px; }
.hint { margin: 0; font-size: 11px; color: #7f93b8; line-height: 1.7; }
.btn {
  border: 1px solid rgba(64, 158, 255, .3); background: rgba(20, 44, 80, .55); color: #e6eeff;
  border-radius: 9px; padding: 9px 16px; font-size: 12.5px; cursor: pointer; transition: .18s;
}
.btn:hover { border-color: #00d4ff; }
.btn.pri { background: linear-gradient(135deg, #0089d6, #0060e0); border-color: transparent; color: #fff; font-weight: 700; }
.btn.sm { padding: 7px 14px; }
.btn:disabled { opacity: .45; cursor: not-allowed; }
.curl, .diag { margin-top: 16px; font-size: 11.5px; color: #9fb4d8; }
.curl summary, .diag summary { cursor: pointer; color: #46e6ff; }
.curl p { line-height: 1.7; }
.curl textarea {
  width: 100%; min-height: 70px; resize: vertical; margin: 6px 0 8px; padding: 9px;
  border-radius: 8px; border: 1px solid rgba(64, 158, 255, .25); background: rgba(6, 13, 28, .7);
  color: #e6eeff; font-family: ui-monospace, monospace; font-size: 11px;
}
.diag pre {
  max-height: 120px; overflow: auto; padding: 8px; border-radius: 8px;
  background: rgba(6, 13, 28, .8); font-size: 10px; white-space: pre-wrap; word-break: break-all;
}
.msg { margin: 12px 0 0; padding: 8px 12px; border-radius: 8px; font-size: 12px; }
.msg.err { color: #ff9a9a; background: rgba(255, 107, 107, .1); }
.msg.ok { color: #35d6a4; background: rgba(53, 214, 164, .1); }
.foot { margin-top: 18px; padding-top: 14px; border-top: 1px solid rgba(64, 158, 255, .18); font-size: 11.5px; color: #7f93b8; }
.foot a { color: #46e6ff; text-decoration: none; margin-right: 8px; }
@media (max-width: 640px) {
  .qrbox { flex-direction: column; align-items: center; }
  .qrt { width: 100%; }
}
</style>
