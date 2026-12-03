import { reactive } from 'vue'

// 引擎写入、Vue 模板承接的输出区域（迁移期：剩余 midB*/srcLine/kpis/rail 仍为 HTML 字符串）。
export const out = reactive<Record<string, string>>({
  srcLine: '',
  kpis: '',
  midB1: '',
  midB2: '',
  midB3: '',
  rail: '',
  matrixMeta: '',
  clk: '--:--:--',
  dt: '----'
})

// 图表墙结构化描述（阶段1A：真 Vue 组件，不再走 v-html）
export const wallState = reactive<{ spec: any }>({ spec: null })

// KPI 卡与文章矩阵结构化数据（阶段1B）
export const kpiState = reactive<{ cards: any[] }>({ cards: [] })
export const railState = reactive<{ cards: any[]; duration: number }>({ cards: [], duration: 40 })

// 数据源状态条（阶段1C）
export const srcState = reactive<{ ok: boolean; badge: string; label: string }>({ ok: false, badge: '', label: '' })
