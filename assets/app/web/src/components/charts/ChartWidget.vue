<script setup lang="ts">
// 图元分发器：根据 spec.kind 把结构化描述路由到对应 SFC。
// 这样 wallSpec 只输出 {kind, props}，不再拼任何 HTML/SVG 字符串。
import { computed } from 'vue'
import GBars from './GBars.vue'
import GHBars from './GHBars.vue'
import GRing from './GRing.vue'
import GLine from './GLine.vue'
import GFunnel from './GFunnel.vue'
import GScatter from './GScatter.vue'
import GGauge from './GGauge.vue'
import GHeatDays from './GHeatDays.vue'
import GStack from './GStack.vue'
import GHealth from './GHealth.vue'
import WCumulative from './WCumulative.vue'
import WDaily from './WDaily.vue'
import WHist from './WHist.vue'
import WHeat from './WHeat.vue'
import WRose from './WRose.vue'
import WRings from './WRings.vue'
import WRadar from './WRadar.vue'
import WTags from './WTags.vue'
import WMomentum from './WMomentum.vue'
import TextPanel from './TextPanel.vue'

const props = defineProps<{ spec: any }>()
const REG: Record<string, any> = {
  bars: GBars, hbars: GHBars, ring: GRing, line: GLine, funnel: GFunnel,
  scatter: GScatter, gauge: GGauge, heatdays: GHeatDays, stack: GStack, health: GHealth,
  wcumulative: WCumulative, wdaily: WDaily, whist: WHist, wheat: WHeat, wrose: WRose,
  wrings: WRings, wradar: WRadar, wtags: WTags, wmomentum: WMomentum,
  text: TextPanel
}
const comp = computed(() => REG[props.spec?.kind] || TextPanel)
const bindProps = computed(() => props.spec?.props || {})
</script>

<template>
  <component :is="comp" v-bind="bindProps"/>
</template>
