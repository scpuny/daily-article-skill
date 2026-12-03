<script setup lang="ts">
// 14 日产出热力日历（复刻原 wHeat）
import { computed } from 'vue'
import { esc, fmt } from './chartUtils'
const props = defineProps<{ tl: any[]; L: any }>()
const model = computed(() => {
  const tl = props.tl || [], L = props.L || {}
  if (!tl.length) return null
  const byDate: Record<string, any[]> = {}
  ;(L.articles || []).forEach((a: any) => { const d = String(a.date || ''); (byDate[d] || (byDate[d] = [])).push(a) })
  const max = Math.max(1, ...tl.map(d => Number(d.words) || 0))
  const cols = ["#1b3358", "#1c5a86", "#0e8fae", "#00d4ff", "#46e6ff"]
  const x0 = 27, y0 = 16, gw = 36, gh = 42, gap = 4
  const cells = tl.map((d, i) => {
    const col = i % 7, row = Math.floor(i / 7), x = x0 + col * (gw + gap), y = y0 + row * (gh + gap)
    const v = Number(d.words) || 0, k = v ? Math.min(4, 1 + Math.floor(v / max * 3.99)) : 0
    const names = (byDate[d.date] || []).map(a => a.title || "").join(" / ")
    return { x, y, gw, gh,
      fill: v ? cols[k] : "rgba(127,147,184,.10)",
      stroke: v ? "rgba(0,212,255,.45)" : "rgba(127,147,184,.24)",
      glow: k >= 3 ? 'filter:drop-shadow(0 0 7px rgba(0,212,255,.55))' : '',
      title: esc(d.date) + ' · ' + (v ? fmt(v) + " 字 / " + d.count + " 篇" : "断更 / 未产出") + '&#10;' + esc(names),
      date: esc(String(d.date).slice(5)), sub: v ? d.count + " 篇" : "—",
      fillText: v ? "#eaf8ff" : "#5f7396", subText: v ? "#9ceaff" : "#5f7396" }
  })
  return { cells, cols, x0 }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <g v-for="(c, i) in model.cells" :key="i" :title="c.title">
      <rect class="a-grow" :x="c.x" :y="c.y" :width="c.gw" :height="c.gh" rx="6" :fill="c.fill" :stroke="c.stroke" :style="c.glow"/>
      <text :x="c.x + c.gw / 2" :y="c.y + 17" text-anchor="middle" :fill="c.fillText" font-size="10.5" font-weight="700">{{ c.date }}</text>
      <text :x="c.x + c.gw / 2" :y="c.y + 32" text-anchor="middle" :fill="c.subText" font-size="10.5">{{ c.sub }}</text>
    </g>
    <rect v-for="(c, i) in model.cols" :key="'g' + i" :x="model.x0 + i * 20" y="120" width="16" height="7" rx="2" :fill="c"/>
    <text :x="model.x0 + 104" y="127" fill="#7f93b8" font-size="10">字数越高越亮 · 灰格为断更</text>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无数据</text></svg>
</template>
