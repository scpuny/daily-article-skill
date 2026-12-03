<script setup lang="ts">
// 数据链路健康：HTML 条形（复刻原 gHealth）
import { computed } from 'vue'
import { esc, fmt, gMax } from './chartUtils'
const props = defineProps<{ dh: any }>()
const model = computed(() => {
  const c = (props.dh && props.dh.counts) || {}
  const rows: [string, any][] = [["文章台账", c.articles], ["特征台账", c.features], ["反馈行", c.feedback],
    ["快照明细", c.cacheArticles], ["策略样本", c.samples], ["版本历史", c.history]]
  const max = gMax(rows.map(r => r[1]))
  return rows.map(([k, v]) => ({ k: esc(k), w: (100 * (Number(v) || 0) / max).toFixed(1), v: fmt(v || 0) }))
})
</script>

<template>
  <div class="hbars">
    <div class="hbar" v-for="(r, i) in model" :key="i">
      <span class="hn">{{ r.k }}</span>
      <span class="ht"><i :data-w="r.w"></i></span>
      <span class="hv">{{ r.v }}</span>
    </div>
  </div>
</template>

<style scoped>
.hbars{display:flex;flex-direction:column;gap:6px;padding:6px 2px}
.hbar{display:flex;align-items:center;gap:8px;font-size:10.5px}
.hn{width:64px;color:#a8c2e8;flex-shrink:0}
.ht{flex:1;height:7px;background:rgba(255,255,255,.06);border-radius:4px;overflow:hidden}
.ht i{display:block;height:100%;background:linear-gradient(90deg,#2f80ed,#46e6ff);border-radius:4px;width:0;transition:width 1s ease}
.hv{width:46px;text-align:right;color:#46e6ff;font-weight:700;flex-shrink:0}
</style>
