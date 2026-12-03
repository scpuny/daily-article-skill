// 类型化 fetch：行为与旧版内联 api() 完全一致（失败时抛 Error，取 d.error）。
export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const o: RequestInit = { method, headers: {} as Record<string, string> }
  if (body !== undefined) {
    (o.headers as Record<string, string>)['Content-Type'] = 'application/json'
    o.body = JSON.stringify(body)
  }
  const r = await fetch(url, o)
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = (d as any).error || ('HTTP ' + r.status)
    throw new Error(typeof e === 'string' ? e : JSON.stringify(e))
  }
  return d as T
}

export const get = <T = any>(u: string) => api<T>('GET', u)
export const post = <T = any>(u: string, b?: unknown) => api<T>('POST', u, b)
export const put = <T = any>(u: string, b?: unknown) => api<T>('PUT', u, b)
export const del = <T = any>(u: string) => api<T>('DELETE', u)
