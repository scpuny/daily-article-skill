<script setup lang="ts">
// 文章详情元信息：复刻原 select()/showEmpty() 里的 #meta 内容
defineProps<{ m: any }>()
</script>

<template>
  <div>
    <h2 v-if="m.empty">请选择左侧文章</h2>
    <template v-else>
      <h2>{{ m.title }}</h2>
      <div v-if="m.subtitle" class="sub">{{ m.subtitle }}</div>
      <div v-if="m.summary" class="sum">{{ m.summary }}</div>
      <div class="rowline">
        <span><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"
          stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg> {{ m.date }}</span>
        <span class="chip" :class="m.published ? 'pub' : 'unpub'">{{ m.published ? '已发布' : '待发布' }}</span>
        <span>ID {{ m.id }}</span>
        <span v-if="m.tags && m.tags.length">{{ m.tags.join(' / ') }}</span>
      </div>
    </template>
  </div>
</template>
