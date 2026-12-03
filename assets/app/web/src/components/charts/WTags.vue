<script setup lang="ts">
// 标签热度 TOP6：HTML 条形（复刻原 wTags）
import { computed } from 'vue'
import { esc } from './chartUtils'
const props = defineProps<{ L: any }>()
const model = computed(() => {
  const tags = ((props.L || {}).tags || []).slice(0, 6), max = Math.max(1, ...tags.map((t: any) => Number(t.count) || 0))
  return tags.map((t: any) => ({ name: esc(t.name), count: t.count,
    title: esc(t.name) + ' · ' + t.count + ' 篇', w: ((Number(t.count) || 0) / max * 100).toFixed(1) }))
})
</script>

<template>
  <div class="hbars">
    <div class="hbar" v-for="(t, i) in model" :key="i" :title="t.title">
      <span class="hn">{{ t.name }}</span>
      <div class="ht"><i :data-w="t.w"></i></div>
      <span class="hv">{{ t.count }}</span>
    </div>
  </div>
</template>

<style scoped>
.hbars{display:flex;flex-direction:column;gap:7px;padding:8px 2px}
.hbar{display:flex;align-items:center;gap:10px;font-size:11px}
.hn{width:88px;color:#a8c2e8;flex-shrink:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ht{flex:1;height:8px;background:rgba(255,255,255,.06);border-radius:4px;overflow:hidden}
.ht i{display:block;height:100%;background:linear-gradient(90deg,#2f80ed,#46e6ff);border-radius:4px;width:0;transition:width 1s ease}
.hv{width:40px;text-align:right;color:#46e6ff;font-weight:700;flex-shrink:0}
</style>
