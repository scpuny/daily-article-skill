<script setup lang="ts">
// 文章矩阵：无缝跑马灯（复制两遍卡片），点击进入管理页
import { ref } from 'vue'
const props = defineProps<{ cards: any[]; duration: number }>()
const emit = defineEmits<{ (e: 'open', id: any): void }>()
const broken = ref<Record<number, boolean>>({})
const doubled = () => [...props.cards, ...props.cards]
</script>

<template>
  <div class="rail">
    <div class="track" :style="`animation-duration:${duration}s`" v-if="cards.length">
      <div class="rcard" v-for="(a, i) in doubled()" :key="i" :data-id="a.id" :title="a.title"
        @click="emit('open', a.id)">
        <img v-if="a.coverUrl && !broken[i]" class="cv" :src="a.coverUrl" :alt="a.title"
          @error="broken[i] = true"/>
        <div v-else class="cv ph">无封面</div>
        <div class="info">
          <div class="ti">{{ a.title }}</div>
          <div class="mt">
            <span class="seq">NO.{{ a.seq }}</span>
            <span>{{ a.date }}</span>
            <span class="chip" :class="a.published ? 'pub' : 'unpub'">{{ a.published ? '已建草稿' : '待建草稿' }}</span>
          </div>
        </div>
      </div>
    </div>
    <div class="hint" style="padding:20px" v-else>暂无文章</div>
  </div>
</template>
