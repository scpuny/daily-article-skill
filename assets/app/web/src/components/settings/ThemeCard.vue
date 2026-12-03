<script setup lang="ts">
// 设置页主题卡：data-id / data-op 事件
defineProps<{ t: any }>()
const emit = defineEmits<{ (e: 'op', id: string, op: string): void }>()
</script>

<template>
  <div class="tcard" :class="{ sel: t.sel }" :data-id="t.id" @click="emit('op', t.id, 'edit')">
    <div class="swatches"><i v-for="(c, i) in t.swatches" :key="i" :style="`background:${c}`"></i></div>
    <div class="nm">
      {{ t.name }}
      <span class="on" v-if="t.active">
        <svg class="ic" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="12" r="4"/></svg> 启用中
      </span>
    </div>
    <div class="ds">{{ t.desc }}</div>
    <div class="ops">
      <button :class="t.active ? 'act' : ''" data-op="activate" @click.stop="emit('op', t.id, 'activate')">{{ t.active ? '已启用' : '启用' }}</button>
      <button data-op="edit" @click.stop="emit('op', t.id, 'edit')">编辑</button>
    </div>
  </div>
</template>
