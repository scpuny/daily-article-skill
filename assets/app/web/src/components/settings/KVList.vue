<script setup lang="ts">
// 通用 KV 列表：sysKv / seriesKv（交替 .k / .v）
defineProps<{ rows: [string, string][] }>()
</script>

<template>
  <template v-for="(r, i) in rows" :key="i">
    <div class="k">{{ r[0] }}</div><div class="v">{{ r[1] }}</div>
  </template>
</template>
