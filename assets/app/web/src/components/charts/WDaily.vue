<script setup lang="ts">
// 每日字数：波动柱 + 峰值高亮 + 均值线（复刻原 wDaily）
import { computed } from 'vue'
import GridLines from './GridLines.vue'
import { esc, fmt } from './chartUtils'
const props = defineProps<{ tl: any[] }>()
const model = computed(() => {
  const tl = props.tl || []
  if (!tl.length) return null
  const pl = 30, pr = 8, pt = 12, pb = 24
  const vals = tl.map(d => Number(d.words) || 0), max = Math.max(1, ...vals) * 1.14
  const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length), pk = Math.max(0, ...vals)
  const cw = (320 - pl - pr) / Math.max(1, tl.length)
  const bars = tl.map((d, i) => {
    const v = vals[i], bh = (140 - pt - pb) * v / max, x = pl + cw * i + cw * .18, bw = cw * .64, y = 140 - pb - bh
    const hot = v > 0 && v === pk
    return { d, v, bh, x, bw, y, hot,
      fill: hot ? 'url(#gHot)' : (v ? 'url(#gBarW)' : 'rgba(127,147,184,.26)'),
      title: esc(d.date) + ' · ' + fmt(v) + ' 字 · ' + d.count + ' 篇',
      showLabel: i % 3 === 0 || i === tl.length - 1,
      lx: (x + bw / 2).toFixed(1), ld: esc(String(d.date).slice(5)) }
  })
  const my = 140 - pb - (140 - pt - pb) * mean / max
  const fmtY = (k: number) => Math.round(max * k / 3)
  return { pl, pr, pt, pb, bars, my, mean, fmtY }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient id="gBarW" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#46e6ff"/><stop offset="1" stop-color="#2f80ed"/>
      </linearGradient>
      <linearGradient id="gHot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffd479"/><stop offset="1" stop-color="#ff8a3d"/>
      </linearGradient>
    </defs>
    <GridLines :pl="model.pl" :pr="model.pr" :pt="model.pt" :pb="model.pb" :rows="3" :fmtY="model.fmtY"/>
    <g v-for="(b, i) in model.bars" :key="i" :title="b.title">
      <rect class="a-bar" :x="b.x.toFixed(1)" :y="b.y.toFixed(1)" :width="b.bw.toFixed(1)"
        :height="Math.max(b.bh, 1).toFixed(1)" rx="2" :fill="b.fill"
        :style="b.hot ? 'filter:drop-shadow(0 0 7px rgba(255,181,71,.8))' : ''"/>
      <text v-if="b.hot" class="a-fade" :x="b.lx" :y="(b.y - 3).toFixed(1)" text-anchor="middle" fill="#ffb547" font-size="10.5">{{ b.v }}</text>
      <text v-if="b.showLabel" :x="b.lx" y="135" text-anchor="middle" fill="#6f86ab" font-size="9">{{ b.ld }}</text>
    </g>
    <line :x1="model.pl" :y1="model.my.toFixed(1)" :x2="320 - model.pr" :y2="model.my.toFixed(1)"
      stroke="#27e0a0" stroke-width="1" stroke-dasharray="4 4" opacity=".8"/>
    <text :x="320 - model.pr" :y="(model.my - 3).toFixed(1)" text-anchor="end" fill="#27e0a0" font-size="9.5">均 {{ Math.round(model.mean) }}</text>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无数据</text></svg>
</template>
