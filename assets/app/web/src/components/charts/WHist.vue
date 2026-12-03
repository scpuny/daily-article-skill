<script setup lang="ts">
// 篇幅分布直方图 + 均值线（复刻原 wHist）
import { computed } from 'vue'
import GridLines from './GridLines.vue'
import { fmt } from './chartUtils'
const props = defineProps<{ arts: any[] }>()
const model = computed(() => {
  const arts = props.arts || []
  const step = 200, bins = 9, b = new Array(bins).fill(0)
  arts.forEach(a => { const w = Number(a.words) || 0; b[Math.min(bins - 1, Math.floor(w / step))]++ })
  const max = Math.max(1, ...b), pl = 26, pr = 10, pt = 12, pb = 30, cw = (320 - pl - pr) / bins
  const vals = arts.map(a => Number(a.words) || 0).filter(v => v > 0).sort((x, y) => x - y)
  const mean = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0
  const meanX = pl + (320 - pl - pr) * Math.min(mean, step * bins) / (step * bins)
  const bars = b.map((n, i) => {
    const bh = (140 - pt - pb) * n / max, x = pl + cw * i + cw * .16, bw = cw * .68, y = 140 - pb - bh
    return { n, x, y, bw, bh,
      fill: n ? 'url(#gHist)' : 'rgba(127,147,184,.22)',
      title: `${i * step}–${(i + 1) * step} 字 · ${n} 篇`,
      lx: (x + bw / 2).toFixed(1), showLabel: i % 2 === 0, label: String(i * step) }
  })
  const fmtY = (k: number) => Math.round(max * k / 2)
  return { pl, pr, pt, pb, bars, meanX, mean, fmtY }
})
</script>

<template>
  <svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient id="gHist" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#a97bff"/><stop offset="1" stop-color="#2f80ed"/>
      </linearGradient>
    </defs>
    <GridLines :pl="model.pl" :pr="model.pr" :pt="model.pt" :pb="model.pb" :rows="2" :fmtY="model.fmtY"/>
    <g v-for="(b, i) in model.bars" :key="i" :title="b.title">
      <rect class="a-bar" :x="b.x.toFixed(1)" :y="b.y.toFixed(1)" :width="b.bw.toFixed(1)"
        :height="Math.max(b.bh, 1).toFixed(1)" rx="2" :fill="b.fill"/>
      <text v-if="b.n" class="a-fade" :x="b.lx" :y="(b.y - 3).toFixed(1)" text-anchor="middle" fill="#9ceaff" font-size="9.5">{{ b.n }}</text>
      <text v-if="b.showLabel" :x="b.lx" y="135" text-anchor="middle" fill="#6f86ab" font-size="9">{{ b.label }}</text>
    </g>
    <line class="a-fade" :x1="model.meanX.toFixed(1)" :y1="model.pt" :x2="model.meanX.toFixed(1)" :y2="140 - model.pb"
      stroke="#27e0a0" stroke-width="1.4" stroke-dasharray="4 3"/>
    <text class="a-fade" :x="(model.meanX + 3).toFixed(1)" :y="model.pt + 8" fill="#27e0a0" font-size="9.5">均 {{ (model.mean / 1000).toFixed(2) }}k</text>
  </svg>
</template>
