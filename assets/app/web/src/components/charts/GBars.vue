<script setup lang="ts">
// 竖柱：峰值金柱 + 0 值灰柱，标签按密度抽样（复刻原 gBars）
import { computed } from 'vue'
import GridLines from './GridLines.vue'
import { fmt, gClip, gMax, gId } from './chartUtils'
const props = defineProps<{ items: any[]; opts?: any }>()
const model = computed(() => {
  const items = props.items || []
  if (!items.length) return null
  const o = props.opts || {}
  const vals = items.map(x => Number(x.value) || 0)
  const max = o.max || gMax(vals) * 1.14
  const pl = 32, pr = 10, pt = 12, pb = 24, id = gId(), cw = (320 - pl - pr) / items.length
  const pk = Math.max(0, ...vals), firstPk = vals.indexOf(pk)
  const bars = items.map((it, i) => {
    const v = vals[i], bh = (140 - pt - pb) * v / max
    const x = pl + cw * i + cw * .18, bw = cw * .64, y = 140 - pb - bh
    const hot = v > 0 && v === pk && i === firstPk && o.hot !== false && o.showPeak !== false
    return { v, bh, x, bw, y, hot, it,
      fill: it.color || (hot ? `url(#${id}H)` : `url(#${id}B)`),
      showLabel: i % Math.max(1, Math.ceil(items.length / 6)) === 0 || i === items.length - 1 }
  })
  const fmtY = (k: number) => o.fmtY ? o.fmtY(max * k / 3) : Math.round(max * k / 3)
  return { items, max, pl, pr, pt, pb, id, bars, o, fmtY }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient :id="model.id + 'B'" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#46e6ff"/><stop offset="1" stop-color="#2f80ed"/>
      </linearGradient>
      <linearGradient :id="model.id + 'H'" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffd479"/><stop offset="1" stop-color="#ff8a3d"/>
      </linearGradient>
    </defs>
    <GridLines :pl="model.pl" :pr="model.pr" :pt="model.pt" :pb="model.pb" :rows="3" :fmtY="model.fmtY"/>
    <g v-for="(b, i) in model.bars" :key="i" :title="(b.it.tip || b.it.label || '') + ' · ' + fmt(b.v)">
      <rect class="a-bar" :x="b.x.toFixed(1)" :y="b.y.toFixed(1)" :width="b.bw.toFixed(1)"
        :height="Math.max(b.bh, 1).toFixed(1)" rx="2" :fill="b.fill"/>
      <text v-if="b.hot && model.o.showPeak !== false" class="a-fade" :x="(b.x + b.bw / 2).toFixed(1)"
        :y="(b.y - 3).toFixed(1)" text-anchor="middle" fill="#ffb547" font-size="10.5">{{ fmt(b.v) }}</text>
      <text v-else-if="model.o.vals && !(b.hot && model.o.showPeak !== false)" class="a-fade"
        :x="(b.x + b.bw / 2).toFixed(1)" :y="(b.y - 3).toFixed(1)" text-anchor="middle"
        :fill="b.it.vc || '#9cc3ee'" font-size="9">{{ model.o.fmtV ? model.o.fmtV(b.v) : fmt(b.v) }}</text>
      <text v-if="b.showLabel" :x="(b.x + b.bw / 2).toFixed(1)" y="135" text-anchor="middle"
        fill="#6f86ab" font-size="9">{{ gClip(b.it.label || '', 6) }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无数据</text></svg>
</template>
