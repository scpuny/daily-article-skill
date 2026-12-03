<script setup lang="ts">
// 结构堆叠条 + 图例（复刻原 gStack）
import { computed } from 'vue'
import { esc, fmt, gClip, GPAL, gEmpty } from './chartUtils'
const props = defineProps<{ items: any[]; opts?: any }>()
const model = computed(() => {
  const items = props.items || []
  const vals = items.map(x => Number(x.value) || 0), total = vals.reduce((a, b) => a + b, 0)
  if (!total) return null
  let x = 12
  const segs = items.map((it, i) => {
    const w = 296 * vals[i] / total
    const seg = {
      x: x.toFixed(1), w: Math.max(w, 0).toFixed(1),
      fill: it.color || GPAL[i % GPAL.length],
      pct: (vals[i] / total * 100).toFixed(0), showPct: w > 34,
      labelX: (x + w / 2).toFixed(1)
    }
    x += w
    return seg
  })
  const legend = items.slice(0, 6).map((it, i) => ({
    cx: 16 + (i % 3) * 100, cy: 88 + Math.floor(i / 3) * 22, tx: 24 + (i % 3) * 100,
    ty: 92 + Math.floor(i / 3) * 22, vx: 104 + (i % 3) * 100,
    fill: it.color || GPAL[i % GPAL.length], label: esc(gClip(it.label, 7)),
    title: esc(String(it.label || '')), val: fmt(vals[i])
  }))
  return { segs, legend }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <g v-for="(s, i) in model.segs" :key="'s' + i">
      <rect class="a-fade" :x="s.x" y="34" :width="s.w" height="30" rx="3" :fill="s.fill" opacity=".88"/>
      <text v-if="s.showPct" class="a-fade" :x="s.labelX" y="53" text-anchor="middle" fill="#04122b" font-size="10" font-weight="800">{{ s.pct }}%</text>
    </g>
    <g v-for="(l, i) in model.legend" :key="'l' + i">
      <circle :cx="l.cx" :cy="l.cy" r="4" :fill="l.fill"/>
      <text :x="l.tx" :y="l.ty" fill="#cfe4ff" font-size="9.5" :title="l.title">{{ l.label }}</text>
      <text :x="l.vx" :y="l.ty" text-anchor="end" fill="#46e6ff" font-size="9.5">{{ l.val }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无结构数据</text></svg>
</template>
