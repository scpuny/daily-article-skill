<script setup lang="ts">
// 漏斗：层宽按真实数值收窄（复刻原 gFunnel）
import { computed } from 'vue'
import { esc, fmt, gClip, gMax, GPAL, gEmpty } from './chartUtils'
const props = defineProps<{ steps: any[]; opts?: any }>()
const model = computed(() => {
  const list = (props.steps || []).slice(0, 5)
  if (!list.length) return null
  const max = gMax(list.map(x => x.value)), h = (140 - 16) / list.length
  const rows = list.map((s, i) => {
    const v = Number(s.value) || 0, next = Number((list[i + 1] || {}).value)
    const w = Math.max(56, 236 * v / max), w2 = Math.max(48, 236 * (Number.isFinite(next) ? next : v * .82) / max), y = 8 + i * h
    return {
      points: `${(160 - w / 2).toFixed(1)},${y.toFixed(1)} ${(160 + w / 2).toFixed(1)},${y.toFixed(1)} ${(160 + w2 / 2).toFixed(1)},${(y + h - 5).toFixed(1)} ${(160 - w2 / 2).toFixed(1)},${(y + h - 5).toFixed(1)}`,
      fill: GPAL[i % GPAL.length], opacity: (0.85 - i * .09).toFixed(2),
      ty: (y + h / 2 - 1).toFixed(1), label: esc(gClip(s.label, 10)), val: fmt(v)
    }
  })
  return { rows }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <g v-for="(r, i) in model.rows" :key="i">
      <polygon class="a-fade" :points="r.points" :fill="r.fill" :opacity="r.opacity" stroke="rgba(255,255,255,.12)"/>
      <text x="160" :y="r.ty" text-anchor="middle" fill="#04122b" font-size="11" font-weight="800">{{ r.label }} {{ r.val }}</text>
    </g>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无链路数据</text></svg>
</template>
