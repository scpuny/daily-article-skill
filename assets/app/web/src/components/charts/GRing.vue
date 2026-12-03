<script setup lang="ts">
// 环形分段：中心总数 + 右侧图例（复刻原 gRing）
import { computed } from 'vue'
import { esc, fmt, gClip, GPAL, gId, gEmpty } from './chartUtils'
const props = defineProps<{ items: any[]; opts?: any }>()
const model = computed(() => {
  const items = props.items || []
  const o = props.opts || {}
  const vals = items.map(x => Number(x.value) || 0), total = vals.reduce((a, b) => a + b, 0)
  if (!total) return null
  const cx = 82, cy = 70, r = 48, C = 2 * Math.PI * r
  let off = 0
  const segs = items.map((it, i) => {
    const len = C * vals[i] / total
    const seg = len <= 0 ? null : {
      len: len.toFixed(1), rest: (C - len).toFixed(1), off: (-off).toFixed(1),
      color: it.color || GPAL[i % GPAL.length]
    }
    if (len > 0) off += len
    return seg
  }).filter(Boolean)
  const legend = items.slice(0, 5).map((it, i) => ({
    y: (28 + i * 22).toFixed(1), ty: (32 + i * 22).toFixed(1),
    color: it.color || GPAL[i % GPAL.length],
    label: esc(gClip(it.label, 9)), title: esc(String(it.label || '')), val: fmt(vals[i])
  }))
  return { cx, cy, r, segs, legend, o, total }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <circle :cx="model.cx" :cy="model.cy" :r="model.r" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="15"/>
    <g class="a-grow">
      <circle v-for="(s, i) in model.segs" :key="i" :cx="model.cx" :cy="model.cy" :r="model.r" fill="none"
        :stroke="s!.color" stroke-width="15" :stroke-dasharray="s!.len + ' ' + s!.rest"
        :stroke-dashoffset="s!.off" :transform="`rotate(-90 ${model.cx} ${model.cy})`"/>
    </g>
    <text :x="model.cx" :y="model.cy - 2" text-anchor="middle" fill="#fff" font-size="22" font-weight="800">{{ esc(model.o.center || fmt(model.total)) }}</text>
    <text :x="model.cx" :y="model.cy + 15" text-anchor="middle" fill="#7f93b8" font-size="10">{{ esc(model.o.sub || '合计') }}</text>
    <g v-for="(l, i) in model.legend" :key="'l' + i">
      <circle cx="158" :cy="l.y" r="4" :fill="l.color"/>
      <text x="168" :y="l.ty" fill="#cfe4ff" font-size="10" :title="l.title">{{ l.label }}</text>
      <text x="312" :y="l.ty" text-anchor="end" fill="#46e6ff" font-size="10.5" font-weight="700">{{ l.val }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无样本</text></svg>
</template>
