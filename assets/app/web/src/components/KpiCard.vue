<script setup lang="ts">
// KPI 卡：数值 + 单位 + 说明（可带 svg 图标）+ 右上角 mini 折线
import SparkLine from './charts/SparkLine.vue'
defineProps<{ card: any }>()
// 图标 path 与引擎 ICONS 一致（仅 KPI 用到的 3 个）
const ICON_PATH: Record<string, string> = {
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  alert: 'M12 3 2 20h20L12 3ZM12 9v5M12 17.5v.5'
}
</script>

<template>
  <div class="kpi">
    <div class="lab">{{ card.lab }}</div>
    <div class="val" :style="`color:${card.color}`">{{ card.val }}<small>{{ card.unit }}</small></div>
    <div class="spark" :class="{ dim: card.dim }">
      <svg v-if="card.sparkIcon" class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path :d="ICON_PATH[card.sparkIcon]"/>
      </svg>{{ card.spark }}
    </div>
    <SparkLine v-if="card.seq" :vals="card.seq" :color="card.color" :label="card.lab"/>
  </div>
</template>
