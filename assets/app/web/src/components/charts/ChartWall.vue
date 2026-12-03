<script setup lang="ts">
// 图表墙容器：标题栏 + KV + 运维入口 + 4×2 卡片网格。
// 数据全部来自结构化 spec（wallSpec 输出），无任何 v-html。
import { ref, watch, nextTick, computed } from 'vue'
import ChartWidget from './ChartWidget.vue'
import { reveal, esc } from './chartUtils'

const props = defineProps<{ spec: any }>()
const emit = defineEmits<{
  (e: 'action', name: string, arg?: string): void
}>()
const root = ref<HTMLElement | null>(null)
const kv = computed(() => (props.spec?.acts ? (props.spec.kv || []).slice(0, 3) : (props.spec.kv || [])))

// spec 变化（切视图 / 数据刷新）后重新触发入场动画
watch(() => props.spec, () => {
  nextTick(() => reveal(root.value))
}, { deep: true })

const onAct = (name: string, arg?: string) => emit('action', name, arg)
</script>

<template>
  <div class="wall" id="wall" ref="root" v-if="spec">
    <div class="wall-head">
      <div class="wt">{{ esc(spec.title) }}</div>
      <div class="wsub">{{ esc(spec.sub || '') }}</div>
      <div class="wall-kv"><i v-for="(x, i) in kv" :key="i">{{ esc(x[0]) }} <b>{{ esc(x[1]) }}</b></i></div>
      <div class="wall-acts" v-if="spec.acts">
        <template v-for="(a, i) in spec.acts" :key="i">
          <button v-if="a.kind === 'button'" class="tbtn ghost" @click="onAct(a.action, a.arg)">{{ a.label }}</button>
          <select v-else-if="a.kind === 'select'" :value="a.value" :title="a.title" @change="onAct(a.action, $event.target.value)">
            <option v-for="(o, j) in a.options" :key="j" :value="o.value">{{ o.label }}</option>
          </select>
        </template>
      </div>
    </div>
    <div class="wall-grid">
      <div class="wcard" v-for="(c, i) in spec.cards" :key="i">
        <div class="ch"><span class="no">{{ c[0] }}</span><span class="ct">{{ c[1] }}</span><span class="cv">{{ c[2] }}</span></div>
        <div class="cs"><ChartWidget :spec="c[3]"/></div>
        <div class="cf">{{ c[4] }}</div>
      </div>
    </div>
  </div>
</template>
