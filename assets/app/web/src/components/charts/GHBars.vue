<script setup lang="ts">
// 横向条：长标签截断 + title 悬停（复刻原 gHBars）
import { computed } from 'vue'
import { esc, fmt, gClip, gMax, gId } from './chartUtils'
const props = defineProps<{ items: any[]; opts?: any }>()
const model = computed(() => {
  const list = (props.items || []).slice(0, 8)
  if (!list.length) return null
  const o = props.opts || {}
  const max = gMax(list.map(x => x.value)), left = o.left || 92, barW = 320 - left - 42, top = 5
  const id = gId(), rh = (140 - top * 2) / list.length
  const rows = list.map((it, i) => {
    const v = Number(it.value) || 0, w = Math.max(2, barW * v / max), y = top + rh * i
    return { it, v, w, y, rh, left, barW,
      fill: it.color || `url(#${id}B)`,
      label: esc(gClip(it.label, o.clip || 11)),
      valText: esc(o.fmt ? String(o.fmt(v)) : fmt(+v.toFixed(2))) }
  })
  return { rows, id, left, o }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient :id="model.id + 'B'" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2f80ed"/><stop offset="1" stop-color="#46e6ff"/>
      </linearGradient>
    </defs>
    <g v-for="(r, i) in model.rows" :key="i">
      <text :x="r.left - 5" :y="(r.y + r.rh / 2 + 3).toFixed(1)" text-anchor="end" fill="#a8c2e8"
        font-size="9.5" :title="esc(String(r.it.label || ''))">{{ r.label }}</text>
      <rect :x="r.left" :y="(r.y + r.rh * .18).toFixed(1)" :width="r.barW" :height="(r.rh * .62).toFixed(1)"
        rx="3" fill="rgba(255,255,255,.06)"/>
      <rect class="a-w" :x="r.left" :y="(r.y + r.rh * .18).toFixed(1)" :width="r.w.toFixed(1)"
        :height="(r.rh * .62).toFixed(1)" rx="3" :fill="r.fill"/>
      <text class="a-fade" x="316" :y="(r.y + r.rh / 2 + 3).toFixed(1)" text-anchor="end" fill="#46e6ff"
        font-size="10" font-weight="700">{{ r.valText }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无数据</text></svg>
</template>
