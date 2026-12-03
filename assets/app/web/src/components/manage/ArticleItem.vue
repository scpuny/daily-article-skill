<script setup lang="ts">
// 文章列表项：复刻原 renderList 的 .item，事件委托依赖 .item[data-id]
import FetchChip from './FetchChip.vue'
defineProps<{ a: any }>()
</script>

<template>
  <div class="item" :class="{ 'has-fetch': !!a.fetch }" :data-id="a.id">
    <img v-if="a.coverUrl" class="th" :src="a.coverUrl" :alt="a.title"/>
    <div v-else class="th">无封面</div>
    <div class="tx">
      <div class="t">{{ a.title }}</div>
      <div class="b">
        <span class="seq">NO.{{ a.seq }}</span><span>{{ a.date }}</span>
        <span class="chip" :class="a.published ? 'pub' : 'unpub'">{{ a.published ? '已发布' : '待发布' }}</span>
      </div>
    </div>
    <FetchChip v-if="a.fetch" :item="a.fetch" :id="a.id"/>
  </div>
</template>
