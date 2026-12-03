<script setup lang="ts">
// 复用网格线：替代原 wGrid() 字符串拼接，纯模板渲染
const props = defineProps<{
  pl: number; pr: number; pt: number; pb: number; rows: number
  fmtY?: (k: number) => string | number
}>()
const lines = () => {
  const out: { y: string; label: string | number }[] = []
  for (let i = 0; i <= props.rows; i++) {
    const y = props.pt + (140 - props.pt - props.pb) * i / props.rows
    out.push({ y: y.toFixed(1), label: props.fmtY ? props.fmtY(props.rows - i) : String(Math.round(props.rows - i)) })
  }
  return out
}
</script>

<template>
  <g class="grid-lines">
    <template v-for="(ln, i) in lines()" :key="i">
      <line :x1="pl" :y1="ln.y" :x2="320 - pr" :y2="ln.y" stroke="rgba(64,158,255,.13)" stroke-dasharray="3 4"/>
      <text :x="pl - 4" :y="(Number(ln.y) + 3).toFixed(1)" text-anchor="end" fill="#6f86ab" font-size="9.5">{{ ln.label }}</text>
    </template>
  </g>
</template>
