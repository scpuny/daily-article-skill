<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { get } from '../api'
import { checkSession } from '../engine/session'

const props = defineProps<{ active: 'manage' | 'settings' }>()
const session = ref<{ valid: boolean; tokenTail?: string }>({ valid: false })
const checked = ref(false)

onMounted(async () => {
  const st = await checkSession()
  session.value = { valid: !!st.valid, tokenTail: st.tokenTail }
  checked.value = true
})

const nav = [
  { key: 'dash', href: '/', label: '内容大屏', ico: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { key: 'manage', href: '/manage', label: '文章管理', ico: 'M4 6h16M4 12h16M4 18h10' },
  { key: 'settings', href: '/settings', label: '系统设置', ico: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-3a8 8 0 0 0-.14-1.5l2-1.5-2-3.46-2.36 1A8 8 0 0 0 15 4.3L14.6 2h-4.2L10 4.3A8 8 0 0 0 7.5 5.54l-2.36-1-2 3.46 2 1.5A8 8 0 0 0 5 12c0 .5.05 1 .14 1.5l-2 1.5 2 3.46 2.36-1A8 8 0 0 0 10 19.7l.4 2.3h4.2l.4-2.3a8 8 0 0 0 2.5-1.24l2.36 1 2-3.46-2-1.5c.09-.5.14-1 .14-1.5Z' },
]
</script>

<template>
<div class="ashell">
  <div class="ashell-hd">
    <div class="brand">
      <span class="logo">码</span>
      <span class="btxt"><b>内容运营台</b><small>内容运营后台</small></span>
    </div>
    <div class="hd-right">
      <span class="sess" :class="checked ? (session.valid ? 'on' : 'off') : ''">
        <i class="dot"></i>
        <template v-if="!checked">检测登录态…</template>
        <template v-else-if="session.valid">公众号已登录 · 尾号 {{ session.tokenTail }}</template>
        <template v-else>公众号未登录</template>
      </span>
      <a class="relogin" href="/login">重新登录</a>
      <a class="gohome" href="/" title="返回内容大屏">大屏</a>
    </div>
  </div>

  <div class="ashell-body">
    <div class="ashell-side">
      <a v-for="n in nav" :key="n.key" :href="n.href" class="sitem" :class="{ on: props.active === n.key }">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="n.ico"/></svg>
        <span>{{ n.label }}</span>
      </a>
      <div class="side-foot">内容运营台 · 内容运营台 v2.0</div>
    </div>
    <div class="ashell-content">
      <slot />
    </div>
  </div>
</div>
</template>

<style scoped>
.ashell {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #060d1c, #04091a);
  color: var(--ink, #e6eeff);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
.ashell-hd {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 18px;
  border-bottom: 1px solid rgba(64, 158, 255, .28);
  background: linear-gradient(90deg, rgba(13, 30, 58, .9), rgba(8, 21, 46, .7));
}
.brand { display: flex; align-items: center; gap: 11px; }
.logo {
  width: 34px; height: 34px; border-radius: 9px;
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; color: #04122b; font-size: 18px;
  background: linear-gradient(135deg, #2f80ed, #00d4ff);
  box-shadow: 0 0 18px rgba(0, 212, 255, .5);
}
.btxt { display: flex; flex-direction: column; line-height: 1.25; }
.btxt b { font-size: 15px; letter-spacing: .5px; color: #bfe0ff; }
.btxt small { font-size: 10px; color: #7f93b8; letter-spacing: 2px; }
.hd-right { display: flex; align-items: center; gap: 10px; }
.sess {
  display: inline-flex; align-items: center; gap: 7px;
  padding: 6px 11px; border-radius: 8px; font-size: 11.5px;
  border: 1px solid rgba(64, 158, 255, .28); color: #7f93b8;
}
.sess .dot { width: 7px; height: 7px; border-radius: 50%; background: #7f93b8; }
.sess.on { color: #35d6a4; border-color: rgba(53, 214, 164, .4); }
.sess.on .dot { background: #35d6a4; box-shadow: 0 0 8px #35d6a4; }
.sess.off { color: #ff9a9a; border-color: rgba(255, 107, 107, .4); }
.sess.off .dot { background: #ff6b6b; }
.relogin, .gohome {
  text-decoration: none; font-size: 11.5px; padding: 6px 11px; border-radius: 8px;
  border: 1px solid rgba(64, 158, 255, .28); color: #bfe0ff; transition: .18s;
}
.relogin:hover, .gohome:hover { background: rgba(0, 212, 255, .14); border-color: #00d4ff; }
.ashell-body { flex: 1; min-height: 0; display: flex; }
.ashell-side {
  flex: 0 0 176px; width: 176px;
  display: flex; flex-direction: column; gap: 4px;
  padding: 14px 10px; border-right: 1px solid rgba(64, 158, 255, .22);
  background: rgba(8, 21, 46, .55);
}
.sitem {
  display: flex; align-items: center; gap: 11px;
  padding: 10px 12px; border-radius: 9px; text-decoration: none;
  color: #9fb4d8; font-size: 13px; transition: .16s;
}
.sitem svg { width: 17px; height: 17px; flex: 0 0 17px; }
.sitem:hover { background: rgba(0, 212, 255, .1); color: #dcecff; }
.sitem.on {
  color: #eaf5ff; font-weight: 700;
  background: linear-gradient(90deg, rgba(47, 128, 237, .4), rgba(0, 212, 255, .2));
  box-shadow: inset 2px 0 0 #00d4ff;
}
.side-foot {
  margin-top: auto; padding: 10px 8px 2px; font-size: 9.5px;
  color: rgba(127, 147, 184, .55); letter-spacing: .5px;
}
.ashell-content { flex: 1; min-width: 0; min-height: 0; overflow: hidden; }
/* 内层页面原有 .app 是 100vh，套壳后改为撑满 content，避免高度溢出 */
.ashell-content :deep(.app) { height: 100%; }
@media (max-width: 860px) {
  .ashell-side { flex-basis: 60px; width: 60px; }
  .sitem span, .side-foot { display: none; }
  .sitem { justify-content: center; }
}
</style>
