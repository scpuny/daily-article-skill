import { reactive } from 'vue'

// 文章列表：事件委托依赖 .item[data-id] / .fetch[data-id]，组件保留这些属性
export const listState = reactive<{ items: any[]; empty: boolean }>({ items: [], empty: false })

// 采集状态条：富文本片段（text + 是否强/警告）
export const detailState = reactive<{ bits: { text: string; warn?: boolean; strong?: boolean }[] }>({ bits: [] })

// 文章详情元信息
export const metaState = reactive<{ empty: boolean; title: string; subtitle: string; summary: string;
  date: string; published: boolean; id: any; tags: string[] }>(
  { empty: true, title: '', subtitle: '', summary: '', date: '', published: false, id: null, tags: [] })

// 主题卡片列表
export const themeListState = reactive<{ cards: any[]; current: string; empty: boolean }>(
  { cards: [], current: '', empty: false })

// 主题 token 表单：分组 + 每行 token
export const tokenState = reactive<{ groups: { label: string; tokens: any[] }[] }>({ groups: [] })

// 兼容旧引用
export const out = reactive<Record<string, string>>({})
