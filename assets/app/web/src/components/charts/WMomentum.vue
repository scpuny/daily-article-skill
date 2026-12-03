<script setup lang="ts">
// 7 日动能对比：前 7 日 vs 近 7 日（复刻原 wMomentum）
import { computed } from 'vue'
const props = defineProps<{ tl: any[] }>()
const model = computed(() => {
  const tl = props.tl || [], a = tl.slice(0, 7), b = tl.slice(7)
  const S = (arr: any[], f: any) => arr.reduce((s, d) => s + (Number(f(d)) || 0), 0)
  const rows: any[] = [["产出字数", S(a, d => d.words), S(b, d => d.words)],
    ["发文篇数", S(a, d => d.count), S(b, d => d.count)],
    ["单篇篇幅", Math.round(S(a, d => d.words) / Math.max(1, S(a, d => d.count))),
      Math.round(S(b, d => d.words) / Math.max(1, S(b, d => d.count)))]]
  const max = Math.max(1, ...rows.flatMap(r => [r[1], r[2]]))
  return rows.map(r => {
    const p = (r[2] - r[1]) / Math.max(1, r[1]) * 100
    return { label: r[0], oldW: (r[1] / max * 100).toFixed(1), newW: (r[2] / max * 100).toFixed(1),
      pct: (p >= 0 ? "+" : "") + p.toFixed(0) + "%", color: p >= 0 ? 'var(--ok)' : 'var(--danger)' }
  })
})
</script>

<template>
  <div class="mom">
    <div class="mrow" v-for="(r, i) in model" :key="i">
      <span class="ml">{{ r.label }}</span>
      <div class="mb"><i class="old" :data-w="r.oldW"></i><i class="new" :data-w="r.newW"></i></div>
      <b :style="`color:${r.color}`">{{ r.pct }}</b>
    </div>
    <div class="mfoot"><span><i style="background:rgba(127,147,184,.5)"></i>前 7 日</span>
      <span><i style="background:linear-gradient(90deg,#2f80ed,#46e6ff)"></i>近 7 日</span>
      <span>右侧为环比</span></div>
  </div>
</template>

<style scoped>
.mom{display:flex;flex-direction:column;gap:10px;padding:10px 6px}
.mrow{display:flex;align-items:center;gap:10px;font-size:11px}
.ml{width:60px;color:#a8c2e8;flex-shrink:0}
.mb{flex:1;display:flex;flex-direction:column;gap:3px}
.mb i{display:block;height:7px;border-radius:3px;width:0;transition:width 1s ease}
.mb i.old{background:rgba(127,147,184,.5)}
.mb i.new{background:linear-gradient(90deg,#2f80ed,#46e6ff)}
.mrow b{width:52px;text-align:right;flex-shrink:0}
.mfoot{display:flex;gap:16px;font-size:9.5px;color:#7f93b8;justify-content:center;flex-wrap:wrap}
.mfoot span{display:flex;align-items:center;gap:4px}
.mfoot i{width:10px;height:7px;border-radius:2px;display:inline-block}
</style>
