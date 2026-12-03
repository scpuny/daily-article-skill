<script setup lang="ts">
// 四支柱南丁格尔玫瑰图（复刻原 wRose）
import { computed } from 'vue'
import { esc } from './chartUtils'
const props = defineProps<{ L: any }>()
const model = computed(() => {
  const L = props.L || {}, ps = L.pillars || [], cols = ["#00d4ff", "#2f80ed", "#a97bff", "#27e0a0"]
  if (!ps.length) return null
  const max = Math.max(1, ...ps.map((p: any) => Number(p.count) || 0)), cx = 106, cy = 70
  const petals = ps.map((p: any, i: number) => {
    const a0 = -Math.PI / 2 + i * 2 * Math.PI / ps.length + .035, a1 = -Math.PI / 2 + (i + 1) * 2 * Math.PI / ps.length - .035
    const r = 26 + 50 * Math.sqrt((Number(p.count) || 0) / max)
    const p0 = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r]
    const mid = (a0 + a1) / 2, lr = r * .6
    return {
      d: `M${cx} ${cy} L${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Z`,
      fill: cols[i % 4], title: esc(p.name) + ' · ' + p.count,
      tx: (cx + Math.cos(mid) * lr).toFixed(1), ty: (cy + Math.sin(mid) * lr + 4).toFixed(1), count: p.count
    }
  })
  const legend = ps.map((p: any, i: number) => {
    const y = 26 + i * 27
    return { y, fill: cols[i % 4], name: esc(String(p.name).split("（")[0].slice(0, 8)),
      title: esc(p.name), count: p.count }
  })
  return { petals, legend, cx, cy, total: L.total || 0 }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <g v-for="(p, i) in model.petals" :key="'p' + i" class="a-grow" :title="p.title">
      <path :d="p.d" :fill="p.fill" opacity=".74" :stroke="p.fill" stroke-width="1.2"/>
    </g>
    <text v-for="(p, i) in model.petals" :key="'t' + i" class="a-fade" :x="p.tx" :y="p.ty"
      text-anchor="middle" fill="#04122b" font-size="13.5" font-weight="800">{{ p.count }}</text>
    <circle :cx="model.cx" :cy="model.cy" r="17" fill="#0a1a35" stroke="rgba(0,212,255,.55)"/>
    <text :x="model.cx" :y="model.cy + 4" text-anchor="middle" fill="#fff" font-size="12.5" font-weight="800">{{ model.total }}</text>
    <g v-for="(l, i) in model.legend" :key="'l' + i" :title="l.title">
      <rect x="202" :y="l.y - 8" width="8" height="8" rx="2" :fill="l.fill"/>
      <text x="215" :y="l.y" fill="#bcd2f2" font-size="10.5">{{ l.name }}</text>
      <text x="310" :y="l.y" text-anchor="end" :fill="l.fill" font-size="12" font-weight="800">{{ l.count }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无数据</text></svg>
</template>
