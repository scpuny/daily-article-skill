<script setup lang="ts">
// 日粒度热力：5 列，色深=当日值（复刻原 gHeatDays）
import { computed } from 'vue'
import { esc, fmt, gMax, gEmpty } from './chartUtils'
const props = defineProps<{ days: any[]; dataKey: string; opts?: any }>()
const model = computed(() => {
  const days = props.days || [], key = props.dataKey
  const vals = days.map(d => Number(d[key]) || 0)
  if (!vals.length) return null
  const max = gMax(vals), cols = 5, cw = 57, ch = 38, gx = 4, gy = 4
  const cells = days.map((d, i) => {
    const v = vals[i], x = 8 + (i % cols) * (cw + gx), y = 8 + Math.floor(i / cols) * (ch + gy), a = .1 + .75 * v / max
    return { x, y, cw, ch, fill: `rgba(0,212,255,${a.toFixed(2)})`,
      title: esc(d.date || '') + ' · ' + fmt(v),
      date: esc(String(d.date || '').slice(5)), val: fmt(v) }
  })
  return { cells }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <g v-for="(c, i) in model.cells" :key="i" :title="c.title">
      <rect class="a-fade" :x="c.x" :y="c.y" :width="c.cw" :height="c.ch" rx="5" :fill="c.fill" stroke="rgba(64,158,255,.25)"/>
      <text :x="c.x + 5" :y="c.y + 14" fill="#8fa8c8" font-size="9">{{ c.date }}</text>
      <text :x="c.x + 5" :y="c.y + 29" fill="#eaf4ff" font-size="12" font-weight="700">{{ c.val }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无日粒度</text></svg>
</template>
