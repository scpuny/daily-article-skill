<script setup lang="ts">
// 纯文本/说明型面板：内容诊断的「选题与标题规则」卡用它，复刻原 rulesCard
import { computed } from 'vue'
const props = defineProps<{ lines?: any[] }>()
const rows = computed(() => props.lines || [])
</script>

<template>
  <svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <g v-for="(l, i) in rows" :key="i">
      <text :x="l.x ?? 10" :y="l.y" :fill="l.color || '#cfe9ff'" :font-size="l.size || 9.5"
        :font-weight="l.bold ? 700 : 400">{{ l.text }}</text>
    </g>
  </svg>
</template>
