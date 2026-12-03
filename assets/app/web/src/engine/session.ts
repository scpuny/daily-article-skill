// 公众号登录态共享逻辑（无 DOM 依赖）：登录页与管理页弹窗共用同一套 API 调用。
// 后端接口不回传 Cookie 明文，只回 token 尾号。

import { api } from '../api'

export interface SessionStatus {
  ok: boolean
  valid: boolean
  savedAt?: string
  tokenTail?: string
  hasCookie?: boolean
  sourceUrl?: string
  error?: string
}

export interface ScanStatus {
  state: 'waiting' | 'scanned' | 'confirming' | 'ok' | 'cancelled' | 'error' | string
  remaining?: number
  tokenTail?: string
  error?: string
  trace?: Array<{ t: string; tag: string; raw: string }>
}

/** 登录态状态（只读，脱敏）。所有页面守卫与徽标统一走这里。 */
export async function checkSession(): Promise<SessionStatus> {
  try {
    return await api<SessionStatus>('GET', '/api/strategy/session')
  } catch (e: any) {
    return { ok: false, valid: false, error: e?.message || '检测失败' }
  }
}

/** 当前请求是否需要通过登录守卫跳转到登录页。valid=false 时跳转，返回 false。 */
export async function guard(message?: string): Promise<boolean> {
  const st = await checkSession()
  if (st.valid) return true
  const redirect = encodeURIComponent(location.pathname + location.search)
  location.replace('/login?redirect=' + redirect + (message ? '&reason=' + encodeURIComponent(message) : ''))
  return false
}

/** 生成扫码登录会话：返回二维码 data URI 与会话 id。 */
export function scanStart(): Promise<{ ok: boolean; sid?: string; qr?: string; error?: string }> {
  return api('POST', '/api/strategy/session/scan-start', { timeout: 180 })
}

export function scanStatus(sid: string): Promise<ScanStatus> {
  return api('GET', '/api/strategy/session/scan-status?sid=' + encodeURIComponent(sid))
}

export function scanCancel(sid: string): Promise<any> {
  return api('POST', '/api/strategy/session/scan-cancel', { sid })
}

/** 兜底：粘贴 Chrome Copy as cURL 保存登录态。 */
export function saveCurl(curl: string): Promise<SessionStatus> {
  return api('POST', '/api/strategy/session', { curl })
}

/** 登录态自检：用第一篇台账探测能否拉到数据，不下载文件。 */
export function sessionCheck(): Promise<{ ok: boolean; format?: string; bytes?: number; error?: string }> {
  return api('POST', '/api/strategy/session/check', {})
}

export interface AccountInfo {
  configured: boolean
  appIdTail?: string
  hasBiz?: boolean
  bizTail?: string
  detectedAt?: string
}

export function accountInfo(): Promise<AccountInfo> {
  return api('GET', '/api/account')
}

export function myIp(force = false): Promise<{ ok: boolean; ip?: string; cached?: boolean; error?: string }> {
  return api('GET', '/api/myip' + (force ? '?force=1' : ''))
}
