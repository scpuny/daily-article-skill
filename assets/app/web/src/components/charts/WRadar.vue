<script setup lang="ts">
// 内容结构雷达：近 14 日 vs 全期均值（复刻原 wRadar）
import { computed } from 'vue'
const props = defineProps<{ L: any; arts: any[]; tl: any[] }>()
const model = computed(() => {
  const L = props.L || {}, arts = props.arts || [], tl = props.tl || []
  const start = tl.length ? tl[0].date : "", recent = arts.filter((a: any) => String(a.date || "") >= start)
  const D: any[] = [["篇幅", (a: any) => a.words, 1800], ["代码", (a: any) => a.codeBlocks, 8], ["标签", (a: any) => (a.tags || []).length, 8],
    ["封面", (a: any) => a.hasCover ? 1 : 0, 1], ["草稿", (a: any) => a.hasDraft ? 1 : 0, 1]]
  const val = (set: any[], f: any, cap: number) => set.length ? Math.min(1, (set.reduce((s, a) => s + (Number(f(a)) || 0), 0) / set.length) / cap) : 0
  const A = D.map(d => val(arts, d[1], d[2])), B = D.map(d => val(recent, d[1], d[2]))
  const cx = 112, cy = 72, R = 48, N = 5
  const pt = (i: number, r: number) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] }
  const poly = (v: number[]) => v.map((x, i) => pt(i, R * Math.max(.06, x)).map(q => q.toFixed(1)).join(",")).join(" ")
  const grids: string[] = []
  for (let k = 1; k <= 4; k++) grids.push(D.map((_, i) => pt(i, R * k / 4).map(q => q.toFixed(1)).join(",")).join(" "))
  const axes = D.map((d, i) => {
    const [x, y] = pt(i, R), [lx, ly] = pt(i, R + 15)
    return { x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1), lx: lx.toFixed(1), ly: (ly + 3).toFixed(1), name: d[0] }
  })
  const dots = B.map((v, i) => { const [x, y] = pt(i, R * Math.max(.06, v)); return { x: x.toFixed(1), y: y.toFixed(1) } })
  const legend = [["全期均值", "#a97bff"], ["近 14 日", "#46e6ff"]].map((x, i) => ({ y: 52 + i * 20, ty: 55 + i * 20, color: x[1], name: x[0] }))
  return { polyA: poly(A), polyB: poly(B), grids, axes, dots, legend, recentN: recent.length, artsN: arts.length }
})
</script>

<template>
  <svg v-if="model" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">
    <polygon v-for="(g, i) in model.grids" :key="'g' + i" :points="g" fill="none" stroke="rgba(64,158,255,.18)" stroke-width="1"/>
    <g v-for="(a, i) in model.axes" :key="'a' + i">
      <line :x1="a.x1" :y1="a.y1" :x2="a.x2" :y2="a.y2" stroke="rgba(64,158,255,.18)"/>
      <text :x="a.lx" :y="a.ly" text-anchor="middle" fill="#8fa8c8" font-size="10.5">{{ a.name }}</text>
    </g>
    <polygon class="a-fade" :points="model.polyA" fill="rgba(169,123,255,.18)" stroke="#a97bff" stroke-width="1.8"/>
    <polygon class="a-fade" :points="model.polyB" fill="rgba(0,212,255,.22)" stroke="#46e6ff" stroke-width="2"/>
    <circle v-for="(d, i) in model.dots" :key="'d' + i" class="a-fade" :cx="d.x" :cy="d.y" r="2.6" fill="#fff"/>
    <g v-for="(l, i) in model.legend" :key="'l' + i">
      <circle cx="228" :cy="l.y" r="4" :fill="l.color"/>
      <text x="238" :y="l.ty" fill="#bcd2f2" font-size="11">{{ l.name }}</text>
    </g>
    <text x="224" y="98" fill="#7f93b8" font-size="10">按上限归一</text>
    <text x="224" y="111" fill="#7f93b8" font-size="10">样本 {{ model.recentN }}/{{ model.artsN }} 篇</text>
  </svg>
  <svg v-else viewBox="0 0 320 140"><text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">暂无数据</text></svg>
</template>
