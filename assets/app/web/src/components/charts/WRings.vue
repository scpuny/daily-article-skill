<script setup lang="ts">
// 资产完成度：四层同心环 + 图例条（复刻原 wRings）
import { computed } from 'vue'
const props = defineProps<{ L: any; arts: any[] }>()
const model = computed(() => {
  const L = props.L || {}, arts = props.arts || [], n = Math.max(1, arts.length)
  const M: any[] = [
    ["字数达标", arts.filter((a: any) => (Number(a.words) || 0) >= 1200).length / n, "#00d4ff"],
    ["含代码", arts.filter((a: any) => (Number(a.codeBlocks) || 0) > 0).length / n, "#2f80ed"],
    ["有封面", arts.filter((a: any) => a.hasCover).length / n, "#27e0a0"],
    ["已建草稿", arts.filter((a: any) => a.hasDraft).length / n, "#a97bff"]]
  const cx = 76, cy = 70
  const rings = M.map((m, i) => {
    const r = 56 - i * 13, C = 2 * Math.PI * r, len = C * Math.min(1, Math.max(0, m[1]))
    return { r, fill: 'none', bg: "rgba(255,255,255,.07)", sw: 8, len: len.toFixed(1), C: C.toFixed(1), color: m[2] }
  })
  const rows = M.map((m, i) => {
    const x = 162, y = 30 + i * 27
    return { x, y, pct: (m[1] * 100).toFixed(0), color: m[2], name: m[0], title: m[0] + " " + (m[1] * 100).toFixed(0) + "%",
      w: (138 * Math.min(1, m[1])).toFixed(1) }
  })
  return { cx, cy, rings, rows, total: L.total || 0 }
})
</script>

<template>
  <svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <template v-for="(r, i) in model.rings" :key="'r' + i">
      <circle :cx="model.cx" :cy="model.cy" :r="r.r" fill="none" :stroke="r.bg" stroke-width="8"/>
      <circle class="a-ring" :cx="model.cx" :cy="model.cy" :r="r.r" fill="none"
        :stroke="r.color" stroke-width="8" stroke-linecap="round" :stroke-dasharray="`${r.len} ${r.C}`"
        :transform="`rotate(-90 ${model.cx} ${model.cy})`"
        :style="`--len:${r.len};filter:drop-shadow(0 0 5px ${r.color})`"/>
    </template>
    <text :x="model.cx" :y="model.cy + 2" text-anchor="middle" fill="#fff" font-size="23" font-weight="800">{{ model.total }}</text>
    <text :x="model.cx" :y="model.cy + 15" text-anchor="middle" fill="#7f93b8" font-size="10">篇资产</text>
    <g v-for="(row, i) in model.rows" :key="'l' + i" :title="row.title">
      <circle :cx="row.x" :cy="row.y - 3" r="4" :fill="row.color"/>
      <text :x="row.x + 10" :y="row.y" fill="#bcd2f2" font-size="11.5">{{ row.name }}</text>
      <text x="310" :y="row.y" text-anchor="end" :fill="row.color" font-size="12.5" font-weight="800">{{ row.pct }}%</text>
      <rect :x="row.x + 10" :y="row.y + 5" width="138" height="4" rx="2" fill="rgba(255,255,255,.08)"/>
      <rect class="a-w" :x="row.x + 10" :y="row.y + 5" :width="row.w" height="4" rx="2" :fill="row.color"/>
    </g>
  </svg>
</template>
