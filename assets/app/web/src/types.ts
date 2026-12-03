// 前后端共享数据契约。后端字段历史上较宽松，这里用「已知字段 + 索引签名」保证
// 迁移期不因缺字段编译失败，同时给主要结构提供类型提示。

export interface Article {
  id: number
  date: string
  title: string
  subtitle?: string
  summary?: string
  tags?: string[] | string
  html?: string
  md?: string
  cover?: string | null
  publish?: unknown
  quality?: unknown
  published?: boolean
  hasDraft?: boolean
  hasCover?: boolean
  words?: number
  codeBlocks?: number
  mediaId?: string
  [k: string]: unknown
}

export interface StatsLocal {
  total?: number
  month?: number
  drafted?: number
  pending?: number
  streak?: number
  totalWords?: number
  avgWords?: number
  codeBlocks?: number
  avgCodeBlocks?: number
  coverRate?: number
  timeline?: Array<Record<string, unknown>>
  articles?: Article[]
  pillars?: Array<Record<string, unknown>>
  tags?: Array<Record<string, unknown>>
  [k: string]: unknown
}

export interface RemoteSummary {
  read?: number
  share?: number
  fav?: number
  like?: number
  avgRead?: number
  articleCount?: number
  top?: Array<Record<string, unknown>>
  [k: string]: unknown
}

export interface Stats {
  source?: string
  format?: string
  updatedAt?: string
  local?: StatsLocal
  remoteSummary?: RemoteSummary | null
  daily?: Array<Record<string, unknown>>
  articles?: Article[]
  profile?: Record<string, unknown>
  contentDiagnosis?: Record<string, unknown>
  [k: string]: unknown
}

export interface Strategy {
  confidence?: string
  sampleSize?: number
  builtAt?: string
  constraints?: unknown[]
  own?: Record<string, unknown>
  external?: Record<string, unknown>
  pairing?: Record<string, unknown>
  hypotheses?: unknown[]
  verifiedRules?: unknown[]
  history?: unknown[]
  effectiveness?: Record<string, unknown>
  attribution?: Record<string, unknown>
  [k: string]: unknown
}

export interface SeriesState {
  [k: string]: unknown
}

export interface AppConfig {
  topics?: string[] | string
  audience?: string
  author?: string
  wordMin?: number
  wordMax?: number
  imageStyle?: string
  skipImages?: boolean
  autoPublish?: boolean
  themeName?: string
  appId?: string
  appSecret?: string
  [k: string]: unknown
}

export interface ApiResult<T = Record<string, unknown>> {
  ok?: boolean
  error?: string | Error
  [k: string]: unknown
}
