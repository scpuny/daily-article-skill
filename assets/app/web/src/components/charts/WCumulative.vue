<script setup lang="ts">
// 累计字数：面积 + 描边 + 末点脉冲（复刻原 wCumulative）
import { computed } from 'vue'
import GridLines from './GridLines.vue'
import { esc, fmt } from './chartUtils'
const props = defineProps<{ tl: any[] }>()
const model = computed(() => {
  const tl = props.tl || []
  if (!tl.length) return null
  const pl = 36, pr = 12, pt = 12, pb = 24
  let acc = 0
  const pts = tl.map(d => (acc += Number(d.words) || 0))
  const max = Math.max(1, acc) * 1.06
  const X = (i: number) => pl + (320 - pl - pr) * i / Math.max(1, tl.length - 1)
  const Y = (v: number) => 140 - pb - (140 - pt - pb) * v / max
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${X(pts.length - 1).toFixed(1)} ${140 - pb} L${pl} ${140 - pb} Z`
  const dots = pts.map((v, i) => ({ x: X(i).toFixed(1), y: Y(v).toFixed(1) }))
  const last = pts.length - 1
  const fmtY = (k: number) => `${(max * k / 4 / 1000).toFixed(0)}k`
  return { pl, pr, pt, pb, line, area, dots, last, lx: X(last).toFixed(1), ly: Y(pts[last]).toFixed(1),
    d0: esc(String((tl[0] || {}).date || '').slice(5)), dn: esc(String((tl[last] || {}).date || '').slice(5)), fmtY }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient id="gCum" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="rgba(0,212,255,.45)"/><stop offset="1" stop-color="rgba(0,212,255,0)"/>
      </linearGradient>
      <linearGradient id="gCumL" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2f80ed"/><stop offset="1" stop-color="#46e6ff"/>
      </linearGradient>
    </defs>
    <GridLines :pl="model.pl" :pr="model.pr" :pt="model.pt" :pb="model.pb" :rows="4" :fmtY="model.fmtY"/>
    <path class="a-fade" :d="model.area" fill="url(#gCum)"/>
    <path class="a-draw" :style="'--len:1200;stroke-linecap:round;filter:drop-shadow(0 0 6px rgba(0,212,255,.8))'"
      :d="model.line" fill="none" stroke="url(#gCumL)" stroke-width="2.4"/>
    <circle v-for="(d, i) in model.dots" :key="i" class="a-fade" :cx="d.x" :cy="d.y" r="1.7" fill="#9ceaff"/>
    <circle class="a-blink" :cx="model.lx" :cy="model.ly" r="6" fill="#46e6ff" opacity=".32"/>
    <circle :cx="model.lx" :cy="model.ly" r="2.8" fill="#fff"/>
    <text :x="model.pl" y="135" fill="#6f86ab" font-size="9.5">{{ model.d0 }}</text>
    <text :x="320 - model.pr" y="135" text-anchor="end" fill="#6f86ab" font-size="9.5">{{ model.dn }}</text>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无趋势数据</text></svg>
</template>
