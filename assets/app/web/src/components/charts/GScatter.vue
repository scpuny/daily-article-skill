<script setup lang="ts">
// 散点 + 线性拟合 + 相关系数（复刻原 gScatter）
import { computed } from 'vue'
import GridLines from './GridLines.vue'
import { esc, fmt, gMax, corr, gEmpty } from './chartUtils'
const props = defineProps<{ points: any[]; opts?: any }>()
const model = computed(() => {
  const o = props.opts || {}
  const ps = (props.points || []).filter(p => Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
    .map(p => ({ x: Number(p.x), y: Number(p.y), label: p.label || '' }))
  if (!ps.length) return null
  const xs = ps.map(p => p.x), ys = ps.map(p => p.y), xmax = gMax(xs), ymax = gMax(ys)
  const pl = 34, pr = 12, pt = 12, pb = 22
  const X = (v: number) => pl + (320 - pl - pr) * v / xmax
  const Y = (v: number) => 140 - pb - (140 - pt - pb) * v / ymax
  const dots = ps.map(p => ({ x: X(p.x).toFixed(1), y: Y(p.y).toFixed(1),
    title: esc(p.label) + ' · ' + fmt(p.x) + ' / ' + fmt(p.y) }))
  const r = corr(xs, ys), mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length
  let vx = 0; ps.forEach(p => { vx += (p.x - mx) * (p.x - mx) })
  let reg: { x1: string; y1: string; x2: string; y2: string } | null = null
  if (vx > 0) {
    const b = ps.reduce((a, q) => a + (q.x - mx) * (q.y - my), 0) / vx, aa = my - b * mx
    reg = { x1: X(0).toFixed(1), y1: Y(aa).toFixed(1), x2: X(xmax).toFixed(1), y2: Y(aa + b * xmax).toFixed(1) }
  }
  const fmtY = (k: number) => Math.round(ymax * k / 3)
  return { ps, pl, pr, pt, pb, dots, r, reg, o, fmtY }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <GridLines :pl="model.pl" :pr="model.pr" :pt="model.pt" :pb="model.pb" :rows="3" :fmtY="model.fmtY"/>
    <line v-if="model.reg" class="a-fade" :x1="model.reg.x1" :y1="model.reg.y1" :x2="model.reg.x2" :y2="model.reg.y2"
      stroke="#ffb547" stroke-width="1.6" stroke-dasharray="5 4"/>
    <circle v-for="(d, i) in model.dots" :key="i" class="a-fade" :cx="d.x" :cy="d.y" r="3.2"
      fill="#46e6ff" opacity=".82" :title="d.title"/>
    <text :x="320 - model.pr" :y="model.pt + 10" text-anchor="end"
      :fill="model.r == null ? '#7f93b8' : '#27e0a0'" font-size="11" font-weight="700">r = {{ model.r == null ? '—' : model.r }}</text>
    <text :x="model.pl" y="135" fill="#6f86ab" font-size="9">{{ esc(model.o.xLabel || 'X') }}</text>
    <text :x="320 - model.pr" y="135" text-anchor="end" fill="#6f86ab" font-size="9">{{ esc(model.o.yLabel || 'Y') }}</text>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无散点样本</text></svg>
</template>
