// 图表共享纯函数：从 dashboard.ts 的 w*/g* 图元平移，无 DOM 依赖。
export const esc = (s: any) => (s == null ? '' : String(s)).replace(/[&<>"]/g, (m: string) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[m])
export const fmt = (n: any) => (n === null || n === undefined) ? '—' : Number(n).toLocaleString('zh-CN')
export const gClip = (s: any, n: number) => { const t = String(s == null ? '—' : s); return t.length > n ? t.slice(0, n - 1) + '…' : t }
export const gMax = (vals: any[]) => Math.max(1, ...vals.map(v => Number(v) || 0))
export const GPAL = ['#46e6ff', '#2f80ed', '#a97bff', '#27e0a0', '#ffb547', '#ff6b6b', '#00d4ff', '#8fa8c8']

let _uid = 0
export const gId = () => 'gx' + (++_uid)

// SVG 外包：与旧版 wSVG 完全一致（viewBox 320×140）
export const svgOpen = `<svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">`
export const wSVG = (inner: string) => `${svgOpen}${inner}</svg>`
export const gEmpty = (t: string) => wSVG(`<text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">${esc(t)}</text>`)

// 网格线：返回字符串，供需要精确复刻的图元内嵌
export const wGrid = (pl: number, pr: number, pt: number, pb: number, rows: number, fmtY: (k: number) => string) => {
  let s = ''
  for (let i = 0; i <= rows; i++) {
    const y = pt + (140 - pt - pb) * i / rows
    s += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${320 - pr}" y2="${y.toFixed(1)}" stroke="rgba(64,158,255,.13)" stroke-dasharray="3 4"/>` +
      `<text x="${pl - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#6f86ab" font-size="9.5">${fmtY(rows - i)}</text>`
  }
  return s
}

export function corr(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length); if (n < 2) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0, dx = 0, dy = 0
  for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; num += a * b; dx += a * a; dy += b * b }
  return (dx && dy) ? +(num / Math.sqrt(dx * dy)).toFixed(2) : null
}

// 入场动画：等价于原 paintWall 尾部的 rAF 逻辑，但在组件根节点范围内执行。
// 双 rAF 确保 Vue 已把 v-for 的 DOM 落地后再加 .go。
export function reveal(root: HTMLElement | null) {
  if (!root) return
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll('.a-bar,.a-draw,.a-fade,.a-grow,.a-ring,.a-w,.a-gauge')
      .forEach(e => e.classList.add('go'))
    root.querySelectorAll<HTMLElement>('.hbar i[data-w],.mb i[data-w]')
      .forEach(e => { e.style.width = (e.dataset.w || '0') + '%' })
  }))
}
