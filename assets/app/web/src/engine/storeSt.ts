import { reactive } from 'vue'

// 选题标签（删除按钮 data-i 事件委托）
export const tagState = reactive<{ tags: string[] }>({ tags: [] })
// 主题卡片（data-id / data-op 事件委托）
export const themeState = reactive<{ cards: any[]; current: string; delDisabled: boolean }>(
  { cards: [], current: '', delDisabled: true })
// token 表单（input[data-k] 供保存读取）
export const stTokenState = reactive<{ groups: { label: string; tokens: any[] }[] }>({ groups: [] })
// 文章下拉（示例文章）
export const articleOptions = reactive<{ list: { id: any; label: string }[] }>({ list: [] })
// 系统信息 KV / 支柱 KV / 配置键 chips
export const sysState = reactive<{ kv: [string, string][]; series: [string, string][]; keys: string[] }>(
  { kv: [], series: [], keys: [] })

// 配置消费契约：每项配置的生效状态与消费方（远程单一事实来源）
export const contractState = reactive<{
  rows: { key: string; status: string; statusText: string; consumer: string; effect: string }[]
}>({ rows: [] })

export const out = reactive<Record<string, string>>({})
