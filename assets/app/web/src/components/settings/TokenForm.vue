<script setup lang="ts">
// 设置页 token 表单：分组标题 h4 + toks；input[data-k] 保存时从 DOM 读
defineProps<{ groups: any[] }>()
const emit = defineEmits<{ (e: 'input', key: string, value: string, el: HTMLInputElement): void }>()
const onInput = (ev: Event) => {
  const el = ev.target as HTMLInputElement
  emit('input', el.dataset.k || '', el.value, el)
}
</script>

<template>
  <div class="tokgrp" v-for="(g, gi) in groups" :key="gi">
    <h4>{{ g.label }}</h4>
    <div class="toks">
      <div class="tok" v-for="t in g.tokens" :key="t.key">
        <label>{{ t.label }}</label>
        <input v-if="t.type === 'color'" type="color" :data-k="t.key" :value="t.value" @input="onInput"/>
        <input type="text" :data-k="t.key" :value="t.value" spellcheck="false" @input="onInput"/>
      </div>
    </div>
  </div>
</template>
