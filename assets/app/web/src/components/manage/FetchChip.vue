<script setup lang="ts">
// 单篇采集状态按钮：复刻原 fetchChip（事件委托依赖 .fetch[data-id]）
defineProps<{ item: any; id: any }>()
const ICON: Record<string, string> = {
  refresh: 'M20 11a8 8 0 0 0-14-5L4 8m0-5v5h5M4 13a8 8 0 0 0 14 5l2-2m0 5v-5h-5',
  alert: 'M12 3 2 20h20L12 3ZM12 9v5M12 17.5v.5',
  download: 'M12 3v12m0 0 4-4m-4 4-4-4M4 19h16'
}
</script>

<template>
  <button class="fetch" :class="[item.kind, item.disabled ? 'off' : '']" :data-id="id"
    :disabled="item.disabled || undefined" :title="item.title">
    <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICON[item.icon]"/></svg>
    {{ item.label }}
  </button>
</template>
