<script setup lang="ts">
// KPI 卡右上角 mini 折线：复刻原 sparkline()，入参为同源真实序列
import { computed } from 'vue'
import { fmt, esc } from './chartUtils'
const props = defineProps<{ vals: number[]; color: string; label: string }>()
const KS_COLOR: Record<string, string> = {
  'var(--ok)': '#27e0a0', 'var(--warn)': '#ffb547', 'var(--danger)': '#ff6b6b', 'var(--cyan)': '#46e6ff'
}
let _uid = 0
const model = computed(() => {
  const vals = props.vals
  if (!vals || vals.length < 2) return null
  const W = 88, H = 36, p = 3
  const c = KS_COLOR[props.color] || (typeof props.color === 'string' && props.color.startsWith('#') ? props.color : '#46e6ff')
  const nums = vals.map(v => Number(v) || 0), mn = Math.min(...nums), mx = Math.max(...nums)
  const flat = mx === mn, sp = (mx - mn) || 1
  const X = (i: number) => p + (W - 2 * p) * i / (nums.length - 1)
  const Y = (v: number) => flat ? H * .46 : H - p - (H - 2 * p) * (v - mn) / sp
  const pts = nums.map((v, i) => [X(i), Y(v)])
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ')
  const bottom = H - .6, last = pts[pts.length - 1], first = pts[0]
  const area = `${line} L${last[0].toFixed(1)} ${bottom} L${first[0].toFixed(1)} ${bottom} Z`
  const id = 'ks' + (++_uid), delta = nums[nums.length - 1] - nums[0]
  const tip = esc(`${props.label || "走势"} · 窗口走势 近 ${nums.length} 期：` +
    `${fmt(nums[0])} → ${fmt(nums[nums.length - 1])}` +
    `（${delta >= 0 ? "+" : ""}${fmt(+delta.toFixed(2))}）· 峰 ${fmt(+mx.toFixed(2))}`)
  return { W, H, p, c, id, line, area, bottom, last, first, tip }
})
</script>

<template>
  <svg v-if="model" class="kspark" :viewBox="`0 0 ${model.W} ${model.H}`" preserveAspectRatio="none"
    :data-tip="model.tip" aria-hidden="true">
    <defs>
      <linearGradient :id="model.id + 'a'" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" :stop-color="model.c" stop-opacity=".48"/>
        <stop offset="1" :stop-color="model.c" stop-opacity="0"/>
      </linearGradient>
      <linearGradient :id="model.id + 'l'" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" :stop-color="model.c" stop-opacity=".28"/>
        <stop offset="1" :stop-color="model.c" stop-opacity="1"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" :width="model.W" :height="model.H" fill="transparent" pointer-events="all"/>
    <path class="ks-base" :d="`M${model.p} ${model.bottom} H${model.W - model.p}`"/>
    <path class="ks-area" :d="model.area" :fill="`url(#${model.id}a)`"/>
    <path class="ks-line" :d="model.line" pathLength="1" :stroke="`url(#${model.id}l)`"
      :style="`filter:drop-shadow(0 0 3px ${model.c})`"/>
    <circle class="ks-halo" :cx="model.last[0].toFixed(1)" :cy="model.last[1].toFixed(1)" r="3.4" :fill="model.c"/>
    <circle class="ks-dot" :cx="model.last[0].toFixed(1)" :cy="model.last[1].toFixed(1)" r="1.9" :fill="model.c"/>
  </svg>
</template>
