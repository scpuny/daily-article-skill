<script setup lang="ts">
// 主题 token 表单：input[data-k] 供 saveThemes 从 DOM 读取，@input 走引擎同步
defineProps<{ groups: any[] }>()
const emit = defineEmits<{ (e: 'input', key: string, value: string, el: HTMLInputElement): void }>()
const onInput = (ev: Event) => {
  const el = ev.target as HTMLInputElement
  emit('input', el.dataset.k || '', el.value, el)
}
</script>

<template>
  <template v-for="(g, gi) in groups" :key="gi">
    <h5>{{ g.label }}</h5>
    <div class="tok2" v-for="t in g.tokens" :key="t.key">
      <label>{{ t.label }}</label>
      <input v-if="t.type === 'color'" type="color" :data-k="t.key" :value="t.value" @input="onInput"/>
      <input type="text" :data-k="t.key" :value="t.value" spellcheck="false" @input="onInput"/>
    </div>
  </template>
</template>
