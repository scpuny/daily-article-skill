<script setup lang="ts">
// 选题标签：删除按钮 data-i
defineProps<{ tags: string[] }>()
const emit = defineEmits<{ (e: 'remove', i: number): void }>()
</script>

<template>
  <span v-if="!tags.length" style="font-size:11px;color:var(--muted);padding:4px">暂无选题</span>
  <template v-else>
    <span class="tag" v-for="(t, i) in tags" :key="i">{{ t }}<b :data-i="i" title="删除" @click="emit('remove', i)">×</b></span>
  </template>
</template>
