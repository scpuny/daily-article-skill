<script setup lang="ts">
// 主题卡片：事件委托依赖 .tcard2[data-id] 与 button[data-op="activate"]
defineProps<{ t: any }>()
</script>

<template>
  <div class="tcard2" :class="{ sel: t.sel }" :data-id="t.id">
    <div class="r1">
      <span class="sw"><i v-for="(c, i) in t.swatches" :key="i" :style="`background:${c}`"></i></span>
      <span class="nm">{{ t.name }}</span>
      <button class="act" :class="{ on: t.active }" data-op="activate">{{ t.active ? '已启用' : '启用' }}</button>
    </div>
    <div class="ds">
      <span class="tip" :class="{ on: t.active }">
        <svg v-if="t.active" class="ic" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="12" r="4"/></svg>
        {{ t.tip }}</span> · {{ t.desc }}
    </div>
  </div>
</template>
