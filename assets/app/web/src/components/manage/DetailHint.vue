<script setup lang="ts">
// 采集状态条：富文本片段（原 bits.join(" · ")）
defineProps<{ bits: any[] }>()
</script>

<template>
  <span class="dhint">
    <template v-for="(b, i) in bits" :key="i">
      <i v-if="i"> · </i><template v-for="(p, j) in b.parts" :key="j">
        <b v-if="j === b.strongIdx || (b.warnFirst && j === 0)" :class="{ warn: b.warnFirst && j === 0 }">{{ p }}</b>
        <template v-else>{{ p }}</template>
      </template>
    </template>
  </span>
</template>
