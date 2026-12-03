<script setup lang="ts">
// 半环仪表：0~100 归一（复刻原 gGauge）
import { computed } from 'vue'
import { esc, gId } from './chartUtils'
const props = defineProps<{ value: any; opts?: any }>()
const model = computed(() => {
  const o = props.opts || {}
  const p = Math.max(0, Math.min(100, Number(props.value) || 0)), cx = 160, cy = 112, r = 80, C = Math.PI * r, id = gId()
  const to = C * (1 - p / 100)
  return { p, cx, cy, r, C, id, to, label: esc(o.label || ''), path: `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}` }
})
</script>

<template>
  <svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient :id="model.id + 'G'" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2f80ed"/><stop offset=".6" stop-color="#46e6ff"/><stop offset="1" stop-color="#27e0a0"/>
      </linearGradient>
    </defs>
    <path :d="model.path" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="17" stroke-linecap="round"/>
    <path class="a-gauge" :style="`--len:${model.C.toFixed(1)};--to:${model.to.toFixed(1)}`" :d="model.path" fill="none"
      :stroke="`url(#${model.id}G)`" stroke-width="17" stroke-linecap="round"
      :stroke-dasharray="`${model.C.toFixed(1)} ${model.C.toFixed(1)}`"/>
    <text :x="model.cx" :y="model.cy - 16" text-anchor="middle" fill="#fff" font-size="30" font-weight="800">{{ model.p.toFixed(0) }}<tspan font-size="14" fill="#46e6ff">%</tspan></text>
    <text :x="model.cx" :y="model.cy + 3" text-anchor="middle" fill="#7f93b8" font-size="10.5">{{ model.label }}</text>
    <text :x="model.cx - model.r" :y="model.cy + 18" fill="#6f86ab" font-size="9">0</text>
    <text :x="model.cx + model.r" :y="model.cy + 18" text-anchor="end" fill="#6f86ab" font-size="9">100</text>
  </svg>
</template>
