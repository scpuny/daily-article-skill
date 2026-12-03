<script setup lang="ts">
// 面积折线：第一条主序列 + 其余对比虚线（复刻原 gLine）
import { computed } from 'vue'
import GridLines from './GridLines.vue'
import { esc, fmt, gMax, gId, gEmpty } from './chartUtils'
const props = defineProps<{ series: any[]; opts?: any }>()
const model = computed(() => {
  const o = props.opts || {}
  const ss = (props.series || []).filter(s => s && (s.vals || []).length)
  if (!ss.length) return null
  const n = Math.max(...ss.map(s => s.vals.length))
  const max = o.max != null ? Number(o.max) : Math.max(1, ...ss.flatMap(s => s.vals.map((v: any) => Number(v) || 0))) * 1.1
  const pl = 34, pr = 12, pt = 12, pb = 22, id = gId()
  const X = (i: number) => pl + (320 - pl - pr) * i / Math.max(1, n - 1)
  const Y = (v: any) => 140 - pb - (140 - pt - pb) * (Number(v) || 0) / max
  const path = (vals: any[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ')
  const first = ss[0].vals
  const area = `${path(first)} L${X(first.length - 1).toFixed(1)} ${140 - pb} L${pl} ${140 - pb} Z`
  const lines = ss.map((s, k) => ({
    d: path(s.vals),
    main: k === 0,
    color: s.color || '#a97bff'
  }))
  const dots = first.map((v: any, i: number) => ({ x: X(i).toFixed(1), y: Y(v).toFixed(1) }))
  const meanY = o.mean != null ? Y(o.mean) : null
  const labs = o.labels || []
  const dates = labs.length ? { a: esc(String(labs[0]).slice(5)), b: esc(String(labs[labs.length - 1]).slice(5)) } : null
  const fmtY = (k: number) => o.fmtY ? o.fmtY(max * k / 3) : Math.round(max * k / 3)
  return { ss, max, pl, pr, pt, pb, id, area, lines, dots, meanY, o, dates, fmtY }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient :id="model.id + 'A'" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="rgba(0,212,255,.42)"/><stop offset="1" stop-color="rgba(0,212,255,0)"/>
      </linearGradient>
      <linearGradient :id="model.id + 'L'" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2f80ed"/><stop offset="1" stop-color="#46e6ff"/>
      </linearGradient>
    </defs>
    <GridLines :pl="model.pl" :pr="model.pr" :pt="model.pt" :pb="model.pb" :rows="3" :fmtY="model.fmtY"/>
    <path class="a-fade" :d="model.area" :fill="`url(#${model.id}A)`"/>
    <template v-for="(l, i) in model.lines" :key="i">
      <path v-if="l.main" class="a-draw" style="--len:900" :d="l.d" fill="none"
        :stroke="`url(#${model.id}L)`" stroke-width="2.4" stroke-linecap="round"/>
      <path v-else class="a-fade" :d="l.d" fill="none" :stroke="l.color" stroke-width="1.7"
        stroke-dasharray="5 4" opacity=".85"/>
    </template>
    <circle v-for="(d, i) in model.dots" :key="'d' + i" class="a-fade" :cx="d.x" :cy="d.y" r="1.6" fill="#9ceaff"/>
    <template v-if="model.meanY != null">
      <line :x1="model.pl" :y1="model.meanY.toFixed(1)" :x2="320 - model.pr" :y2="model.meanY.toFixed(1)"
        stroke="#27e0a0" stroke-width="1" stroke-dasharray="4 4" opacity=".8"/>
      <text :x="320 - model.pr" :y="(model.meanY - 3).toFixed(1)" text-anchor="end" fill="#27e0a0" font-size="9.5">均 {{ fmt(Math.round(model.o.mean)) }}</text>
    </template>
    <template v-if="model.dates">
      <text :x="model.pl" y="135" fill="#6f86ab" font-size="9.5">{{ model.dates.a }}</text>
      <text :x="320 - model.pr" y="135" text-anchor="end" fill="#6f86ab" font-size="9.5">{{ model.dates.b }}</text>
    </template>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无趋势数据</text></svg>
</template>
