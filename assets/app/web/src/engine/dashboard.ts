// @ts-nocheck — 由已上线单文件脚本机械平移，行为零回归；类型约束在 api.ts/types.ts 层
import { out, wallState, kpiState, railState, srcState } from './store'
import { api as sharedApi } from '../api'
const $=id=>document.getElementById(id);
/* 矢量图标：内联 SVG path，无外部依赖、无网络请求，颜色继承 currentColor */
const ICONS={
  check:'<path d="M20 6 9 17l-5-5"/>', x:'<path d="M18 6 6 18M6 6l12 12"/>',
  alert:'<path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5M12 17.5v.5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  download:'<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9 2 2-2 2 1 1-3 3-1-1-2 2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14-5L4 8m0-5v5h5M4 13a8 8 0 0 0 14 5l2-2m0 5v-5h-5"/>',
  left:'<path d="M19 12H5m0 0 6-6m-6 6 6 6"/>', right:'<path d="M5 12h14m0 0-6-6m6 6-6 6"/>',
  up:'<path d="M12 19V5m0 0-6 6m6-6 6 6"/>', down:'<path d="M12 5v14m0 0 6-6m-6 6-6-6"/>',
  edit:'<path d="M4 20h4l11-11-4-4L4 16v4Zm10-14 4 4"/>',
  external:'<path d="M7 17 17 7m0 0H8m9 0v9"/>',
  dot:'<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  chart:'<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/>',
  spark:'<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/>',
  layers:'<path d="M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>'
};
function icon(n,cls=""){
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||""}</svg>`;
}
let articles=[], series={}, stats=null, view="local", strategy=null, strategyCounts={}, strategyRecent=[];
let strategySamples=[], dataHealth=null;
let attrSelected=-1;

function toast(m,k){const t=$("toast");t.textContent=m;t.className="toast show"+(k?" "+k:"");setTimeout(()=>t.className="toast",2800);}
const api=(m: string,u: string,b?: unknown)=>sharedApi(m,u,b)
function esc(s){return (s||"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));}
function fmt(n){return (n===null||n===undefined)?"—":Number(n).toLocaleString("zh-CN");}
/* ===== 口径浮层 =====
   原生 title 在 13px 的 ? 徽标上几乎不弹（需静止悬停约 1s，鼠标微动即重置计时），
   且会被面板 overflow 裁剪。这里统一接管 title / data-tip，用 fixed 浮层即时显示。 */
let tipEl=null,tipAnchor=null,tipPinned=false;
function tipTextOf(el){
  let t=el.getAttribute("data-tip");
  if(!t&&el.hasAttribute("title")){
    t=el.getAttribute("title")||"";
    if(t)el.setAttribute("data-tip",t);
    el.removeAttribute("title");   // 移除后浏览器不会再弹原生提示
  }
  return t;
}
function placeTip(anchor){
  if(!tipEl||!anchor)return;
  const r=anchor.getBoundingClientRect(),t=tipEl.getBoundingClientRect(),m=10,g=10;
  let left=r.left+r.width/2-t.width/2;
  if(r.left<t.width/2+m)left=r.right+g;   // 锚点贴左边：改为向右展开，避免贴屏幕边缘
  left=Math.max(m,Math.min(left,window.innerWidth-t.width-m));
  let top=r.bottom+8;
  if(top+t.height>window.innerHeight-m)top=Math.max(m,r.top-t.height-8);
  tipEl.style.left=left+"px";tipEl.style.top=top+"px";
}
function showTip(anchor,text){
  if(!anchor||!text)return;
  if(!tipEl){tipEl=document.createElement("div");tipEl.className="tip-pop";document.body.appendChild(tipEl);}
  tipEl.textContent=String(text);
  tipEl.classList.add("show");
  tipAnchor=anchor;
  placeTip(anchor);
}
function hideTip(){if(tipEl)tipEl.classList.remove("show");tipAnchor=null;tipPinned=false;}
function tipTarget(e){
  const n=e.target;
  return (n&&n.nodeType===1&&n.closest)?n.closest("[data-tip],[title]"):null;
}
document.addEventListener("mouseover",e=>{
  const el=tipTarget(e);if(!el)return;
  const t=tipTextOf(el);
  if(t){tipPinned=false;showTip(el,t);}
});
document.addEventListener("mouseout",e=>{
  const el=tipTarget(e);if(!el||tipPinned)return;
  const to=e.relatedTarget;
  if(to&&el.contains&&el.contains(to))return;   // 在同元素内部移动不闪
  if(tipAnchor===el)hideTip();
});
document.addEventListener("click",e=>{
  // 只有口径徽标支持「点一下钉住慢读」，避免普通按钮被误接管
  const el=e.target&&e.target.closest?e.target.closest(".qmark,.mini-grid .m.has-hint,.stepbar .sp,.src-tag"):null;
  if(!el){hideTip();return;}
  const t=tipTextOf(el);
  if(t){showTip(el,t);tipPinned=true;}
});
window.addEventListener("scroll",hideTip,true);
window.addEventListener("resize",()=>{if(tipAnchor)placeTip(tipAnchor);});
// 补内容用的小组件：全部由已有数据现算，不新增采集
function sumBy(arr,f){return (arr||[]).reduce((a,x)=>a+(Number(f(x))||0),0);}
function badge(t){return t?`<span class="h2-badge">${esc(String(t))}</span>`:"";}
function miniCells(items){return `<div class="mini-grid">${items.map(([k,v])=>
  `<div class="m" title="${esc(String(k))}：${esc(String(v))}"><b>${esc(String(v))}</b><span>${esc(String(k))}</span></div>`).join("")}</div>`;}
function chartSum(items){return items.length?`<div class="chart-sum">${items.map(([k,v])=>
  `<i>${esc(String(k))} <b>${esc(String(v))}</b></i>`).join("")}</div>`:"";}
function peakOf(arr,f){return (arr||[]).reduce((m,d)=>((Number(f(d))||0)>(Number(f(m))||0)?d:m),{});}
/* 补内容组件：数值全部从已有台账派生，回填观测一律标注「非结论」 */
function barRows(items,mean){
  const max=Math.max(1,...items.map(x=>Number(x.v)||0));
  return items.map((x,i)=>{
    const v=Number(x.v)||0, w=Math.max(2,v/max*100);
    const below=(mean!=null)&&v<mean;
    return `<div class="bar-row ${i===0?'top':''} ${below?'dim':''}" title="${esc(String(x.k))}">
      <span class="bl">${esc(String(x.k))}</span>
      <span class="bt"><i style="width:${w.toFixed(1)}%"></i></span>
      <span class="bv">${v.toFixed(2)}</span>
      <span class="bn">${x.n!=null?esc(String(x.n)):""}</span></div>`;
  }).join("");
}
function progressCard(title,cur,goal,hint,name){
  const g=Math.max(1,Number(goal)||1), c=Math.max(0,Number(cur)||0);
  const short=Array.isArray(hint)?hint[0]:String(hint||"");
  const tip=Array.isArray(hint)?hint[1]:short;
  return `<div class="st-prog"><div class="hd">${icon(name||"chart")}${esc(title)}<b>${c} / ${g}</b></div>
    <div class="track"><i style="width:${Math.min(100,c/g*100).toFixed(1)}%"></i></div>
    <div class="st-note" title="${esc(tip)}">${esc(short)}${Array.isArray(hint)?qmark(tip):""}</div></div>`;
}
function weightBars(own){
  const dims=[["titlePattern","标题句式"],["hookType","开头钩子"],["pillar","内容支柱"]];
  let out="";
  for(const [k,label] of dims){
    const items=Object.entries((own||{})[k]||{}).map(([name,v])=>({k:name,v:Number(v)||0}))
      .sort((a,b)=>b.v-a.v);
    if(!items.length)continue;
    out+=`<div class="st-mini">${label} · ${items.length} 项实测</div>`+barRows(items.slice(0,6));
  }
  return out||'<div class="st-note">暂无维度权重；策略 build 后自动出现。</div>';
}
function obsFor(dim,val,direction){
  const key=({titlePattern:"titlePattern",pillar:"pillar",hookType:"hookType"})[dim]||dim;
  const hit=[],ctrl=[];
  (strategySamples||[]).forEach(s=>{
    const rec={title:s.title,date:s.date,score:Number(s.score)||0};
    const isHit=String(s[key]||"")===String(val||"");
    if((direction==="避免"&&!isHit)||(direction!=="避免"&&isHit))hit.push(rec);
    else ctrl.push(rec);
  });
  const mean=a=>a.length?(a.reduce((x,y)=>x+y.score,0)/a.length):null;
  const hm=mean(hit),cm=mean(ctrl);
  return {hit,ctrl,hitMean:hm,ctrlMean:cm,
          delta:(hm!=null&&cm!=null)?hm-cm:null};
}
function sampleRows(){
  return (strategySamples||[]).map(s=>({k:s.title||"—",v:Number(s.score)||0,
                                       n:String(s.date||"").slice(5)}))
    .sort((a,b)=>b.v-a.v);
}

/* ===== 指标派生：全部由现有接口数据现算，不新增后端字段 ===== */
function pct(a,b){const x=Number(a)||0,y=Number(b)||0;return y?+(x/y*100).toFixed(1):null;}
function gapTo(cur,need){return Math.max(0,(Number(need)||0)-(Number(cur)||0));}
function hoursSince(s){if(!s)return null;const t=new Date(String(s).replace(' ','T')).getTime();
  return Number.isFinite(t)?Math.max(0,Math.round((Date.now()-t)/3.6e6)):null;}
function corr(xs,ys){const n=Math.min(xs.length,ys.length);if(n<2)return null;
  const mx=xs.reduce((a,b)=>a+b,0)/n,my=ys.reduce((a,b)=>a+b,0)/n;
  let num=0,dx=0,dy=0;for(let i=0;i<n;i++){const a=xs[i]-mx,b=ys[i]-my;num+=a*b;dx+=a*a;dy+=b*b;}
  return (dx&&dy)?+(num/Math.sqrt(dx*dy)).toFixed(2):null;}
function spread(m){const v=Object.values(m||{}).map(Number).filter(Number.isFinite);
  return v.length>1?+(Math.max(...v)-Math.min(...v)).toFixed(2):null;}
function median(a){return a.length?(a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2):null;}
/* 指标格：数值 + 短标签；口径只进 title（格子右上角 ?） */
function cells(items){return `<div class="mini-grid">${items.map(([k,v,hint])=>
  `<div class="m${hint?' has-hint':''}" title="${esc(String(k))}：${esc(String(v))}${hint?' · '+esc(String(hint)):''}"><b>${esc(String(v))}</b><span>${esc(String(k))}</span></div>`).join("")}</div>`;}
function qmark(t){return `<span class="qmark" title="${esc(t)}">?</span>`;}
/* STEP 步骤条：图形化路径，label ≤8 字，说明进 title */
function stepBar(steps){return `<div class="stepbar">${steps.map((s,i)=>
  `<div class="sp ${s.state||''}" title="${esc(s.tip||s.label)}"><span class="dot">${s.state==='done'?'✓':(i+1)}</span><span class="lb">${esc(s.label)}</span></div>`).join("")}</div>`;}
function derive(){
  const S=stats||{},L=S.local||{},R=S.remoteSummary||{},st=strategy||{};
  const daily=S.daily||[],arts=S.articles||[],tl=L.timeline||[];
  const n=Number(st.sampleSize)||0,pr=st.pairing||{},dc=pr.detailCoverage||{};
  const reads=Object.fromEntries(daily.map(d=>[d.date,Number(d.read)||0]));
  const pairs=tl.filter(d=>reads[d.date]!=null);
  const scores=(strategySamples||[]).map(x=>Number(x.score)||0).sort((a,b)=>a-b);
  const g=Number((st.effectiveness||{}).globalMean)||0;
  const words=((L.articles)||[]).map(a=>Number(a.words)||0).sort((a,b)=>a-b);
  const real=(strategySamples||[]).filter(x=>!/^backfill/i.test(String(x.strategyVersion||""))).length;
  const attr=(st.attribution||{}).matrix||[];
  const lifts=attr.map(x=>Number(x.lift)).filter(Number.isFinite);
  const dh=dataHealth||{},iw=dh.info||{};
  return {
    dailyN:daily.length,artN:arts.length,freshH:hoursSince(S.updatedAt),
    zeroRead:arts.filter(a=>!Number(a.read)).length,cover:pct(arts.length,L.total),
    avgDailyRead:daily.length?Math.round(Number(R.read||0)/daily.length):null,
    r:corr(pairs.map(d=>d.count),pairs.map(d=>reads[d.date])),pairDays:pairs.length,
    zeroPost:tl.filter(d=>!d.count).length,peakPost:Math.max(0,...tl.map(d=>d.count)),
    n,gapWarm:gapTo(n,8),gapStrong:gapTo(n,20),pairRate:pct(pr.paired,pr.total),
    detailRate:pct(dc.filled,dc.total),versionH:hoursSince(st.builtAt),
    funnel:[arts.length,(strategyCounts||{}).feedback,pr.paired,n],
    wSpread:spread((st.own||{}).titlePattern),
    above:scores.filter(v=>v>g).length,aboveRate:pct(scores.filter(v=>v>g).length,scores.length),
    scoreMax:scores.length?scores[scores.length-1]:null,scoreMin:scores.length?scores[0]:null,
    wMedian:median(words),wP90:words.length?words[Math.floor(words.length*.9)]:null,
    wMax:words.length?words[words.length-1]:null,
    top1Share:pct(((R.top||[])[0]||{}).read,R.read),
    real,gapReal:gapTo(real,3),attrN:attr.length,
    avgLift:lifts.length?+(lifts.reduce((a,b)=>a+b,0)/lifts.length).toFixed(1):null,
    orphanLocal:(iw.localWithoutStats||[]).length,orphanRemote:(iw.statsWithoutLocal||[]).length,
    dhIssues:(dh.issues||[]).length
  };
}

// ---------- clock ----------
function tick(){const n=new Date();const p=x=>String(x).padStart(2,"0");
  out.clk=`${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}`;
  const w="日一二三四五六"[n.getDay()];out.dt=`${n.getFullYear()}-${p(n.getMonth()+1)}-${p(n.getDate())} 周${w}`;}
// clock started in initDashboard()

// ---------- 数据源状态条 ----------
function renderSource(){
  const s=stats||{}, sum=s.remoteSummary;
  if(s.source==="csv"){
    const ft=(s.format||"csv").toUpperCase();
    const last=(s.daily||[]).reduce((m,d)=>d.date>m?d.date:m,"");
    srcState.ok=true;
    srcState.badge=ft+" 快照";
    srcState.label=`后台导出数据 · 数据截至 ${last||"—"} · ${sum?sum.articleCount:0} 条文章（不自动更新）`;
  } else {
    srcState.ok=false;
    srcState.badge="仅本地数据";
    srcState.label="尚未导入传播数据";
  }
}

// ---------- 加载 ----------
async function loadStrategy(){
  try{const d=await api("GET","/api/strategy");
    strategy=d.strategy||{};
    strategy.history=d.history||[];
    strategy.effectiveness=d.effectiveness||{versions:[]};
    strategy.hypotheses=d.hypotheses||[];
    strategy.verifiedRules=d.verifiedRules||[];
    strategyCounts=d.counts||{};strategyRecent=d.recent||[];
    strategy.attribution={matrix:[],summary:{}};strategy.pairing={paired:0,total:0,unpaired:[],reasons:{}};
    strategy.rulePool={rules:[],groups:{},counts:{},total:0};
    strategySamples=[];
  }
  catch(e){strategy={};strategyCounts={};strategyRecent=[];strategy.attribution={matrix:[],summary:{}};
    strategy.pairing={paired:0,total:0,unpaired:[],reasons:{}};strategy.rulePool={rules:[],groups:{},counts:{},total:0};strategySamples=[];}
  // 轻量子面板：R1 归因 + R7 配对 + R4 规则池 + 真实样本（只读，不触发 build、不扫下载目录）
  try{
    const [a,p,rp,sp,hp]=await Promise.all([
      api("GET","/api/strategy/attribution"),api("GET","/api/strategy/pairing"),
      api("GET","/api/strategy/rules"),api("GET","/api/strategy/samples"),
      api("GET","/api/data/health")]);
    if(a.ok)strategy.attribution=a;
    if(p.ok)strategy.pairing=p;
    if(rp.ok)strategy.rulePool=rp;
    strategySamples=(sp&&sp.ok)?(sp.samples||[]):[];
    dataHealth=(hp&&hp.ok!==undefined)?hp:null;
  }catch(e){strategySamples=[];}
}
async function doRepair(){
  toast("正在对齐各台账…");
  try{
    const r=await api("POST","/api/data/repair",{});
    if(r&&r.health)dataHealth=r.health;
    await loadAll();
    toast(r&&r.ok?"数据链路已对齐":"仍有项目待处理",r&&r.ok?"ok":"err");
  }catch(e){toast("修复失败: "+e.message,"err");}
}
async function loadAll(){try{
  const [arts,ser,st]=await Promise.all([
    api("GET","/api/articles"),api("GET","/api/series"),api("GET","/api/stats")]);
  articles=arts; series=ser||{}; stats=st||{};
  await loadStrategy();
  const v=new URLSearchParams(location.search).get("view");
  const tabs={local:"tabLocal",reach:"tabReach",strategy:"tabStrategy",evolve:"tabEvolve",attr:"tabAttr",content:"tabContent"};
  if(tabs[v]){view=v;Object.values(tabs).forEach(id=>$(id).classList.remove("on"));$(tabs[v]).classList.add("on");}
  renderAll();
  out.matrixMeta=`共 ${articles.length} 篇 · 已建草稿 ${articles.filter(a=>a.published).length} · 待建草稿 ${articles.filter(a=>!a.published).length}`;
}catch(e){toast("加载失败: "+e.message,"err");}}

function renderAll(){renderSource();renderKPIs();renderMid();renderRail();}

function setView(v){
  view=v;
  const tabs={local:"tabLocal",reach:"tabReach",strategy:"tabStrategy",evolve:"tabEvolve",attr:"tabAttr",content:"tabContent"};
  Object.entries(tabs).forEach(([k,id])=>$(id).classList.toggle("on",k===v));
  renderKPIs();renderMid();
}

// ---------- KPI ----------
/* KPI 卡右上角 mini 区域折线图：与卡片指标同源的真实序列，不是装饰随机数。
   面积用纵向渐变，描边用横向渐亮渐变；常量序列居中绘制，避免贴底看不见面积。 */
let _ksUid=0;
const KS_COLOR={"var(--ok)":"#27e0a0","var(--warn)":"#ffb547","var(--danger)":"#ff6b6b",
  "var(--cyan)":"#46e6ff"};
function sparkline(vals,color,label){
  if(!vals||vals.length<2)return "";
  const W=88,H=36,p=3,c=KS_COLOR[color]||"#46e6ff";
  const nums=vals.map(v=>Number(v)||0),mn=Math.min(...nums),mx=Math.max(...nums);
  const flat=mx===mn,sp=(mx-mn)||1;
  const X=i=>p+(W-2*p)*i/(nums.length-1);
  const Y=v=>flat?H*.46:H-p-(H-2*p)*(v-mn)/sp;
  const pts=nums.map((v,i)=>[X(i),Y(v)]);
  const line=pts.map((q,i)=>`${i?"L":"M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
  const bottom=H-.6,last=pts[pts.length-1],first=pts[0];
  const area=`${line} L${last[0].toFixed(1)} ${bottom} L${first[0].toFixed(1)} ${bottom} Z`;
  const id="ks"+(++_ksUid),delta=nums[nums.length-1]-nums[0];
  const tip=esc(`${label||"走势"} · 窗口走势 近 ${nums.length} 期：`+
    `${fmt(nums[0])} → ${fmt(nums[nums.length-1])}`+
    `（${delta>=0?"+":""}${fmt(+delta.toFixed(2))}）· 峰 ${fmt(+mx.toFixed(2))}`);
  return `<svg class="kspark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-tip="${tip}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${c}" stop-opacity=".48"/>
        <stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="${c}" stop-opacity=".28"/>
        <stop offset="1" stop-color="${c}" stop-opacity="1"/></linearGradient>
    </defs>
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent" pointer-events="all"/>
    <path class="ks-base" d="M${p} ${bottom} H${W-p}"/>
    <path class="ks-area" d="${area}" fill="url(#${id}a)"/>
    <path class="ks-line" d="${line}" pathLength="1" stroke="url(#${id}l)"
      style="filter:drop-shadow(0 0 3px ${c})"/>
    <circle class="ks-halo" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="${c}"/>
    <circle class="ks-dot" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="1.9" fill="${c}"/>
  </svg>`;
}
function renderKPIs(){
  const L=(stats&&stats.local)||{}, R=(stats&&stats.remoteSummary)||null;
  let data;
  if(view==="local"){
    data=[
      {lab:"累计文章",val:fmt(L.total||articles.length),unit:"篇",spark:`本月新增 ${fmt(L.month)} 篇`},
      {lab:"已建草稿",val:fmt(L.drafted),unit:"篇",spark:`待建 ${fmt(L.pending)} 篇 · 草稿 ≠ 群发`,dim:true,c:"var(--ok)"},
      {lab:"连续创作",val:fmt(L.streak),unit:"天",spark:"按日更新节奏"},
      {lab:"累计字数",val:fmt(L.totalWords),unit:"字",spark:`篇均 ${fmt(L.avgWords)} 字`},
      {lab:"代码示例",val:fmt(L.codeBlocks),unit:"块",spark:`篇均 ${fmt(L.avgCodeBlocks)} 块`},
      {lab:"封面覆盖",val:fmt(L.coverRate),unit:"%",spark:"封面为必生成项",c:"var(--cyan)"},
    ];
  }else if(view==="strategy"){
    const s=strategy||{},c=strategyCounts||{},conf=s.confidence||"cold";
    const confText={cold:"冷启动",warm:"积累中",strong:"可信"}[conf]||conf;
    const confColor=conf==="strong"?"var(--ok)":(conf==="warm"?"var(--warn)":"#fff");
    data=[
      {lab:"策略置信度",val:confText,unit:"",spark:"样本 &lt;8 篇不做统计推断",c:confColor},
      {lab:"配对样本",val:fmt(s.sampleSize||0),unit:"篇",spark:"带表现的文章级数据"},
      {lab:"本轮约束",val:fmt((s.constraints||[]).length),unit:"条",spark:"写作首步逐条落实",c:"var(--cyan)"},
      {lab:"特征台账",val:fmt(c.features||0),unit:"条",spark:"每篇登记句式与假设"},
      {lab:"反馈数据",val:fmt(c.feedback||0),unit:"条",spark:"导出明细 · 全部入库",c:"var(--ok)"},
      {lab:"外部信号",val:fmt(c.signals||0),unit:"条",spark:"爆款句式 30 天半衰"},
    ];
  }else if(view==="evolve"){
    const h=(strategy||{}).history||[], eff=(strategy||{}).effectiveness||{versions:[]},
          hyps=(strategy||{}).hypotheses||[], vr=(strategy||{}).verifiedRules||[];
    const downs=(eff.versions||[]).filter(v=>v.status==="down").length;
    data=[
      {lab:"策略版本",val:fmt(h.length),unit:"版",spark:"每次 build 一版快照"},
      {lab:"降级版本",val:fmt(downs),unit:"版",spark:"连续两轮低于均值",c:downs?"var(--danger)":"var(--ok)"},
      {lab:"待验证假设",val:fmt(hyps.length),unit:"条",spark:"命中组 vs 控制组",c:"var(--cyan)"},
      {lab:"待写规则",val:fmt(vr.length),unit:"条",spark:"经验证候选 · 可写入 SKILL",c:"var(--warn)"},
      {lab:"全局均值",val:fmt((eff.globalMean||0).toFixed(2)),unit:"",spark:"黏性得分基线"},
      {lab:"配对样本",val:fmt((strategy||{}).sampleSize||0),unit:"篇",spark:"带表现文章"},
    ];
  }else if(view==="attr"){
    const a=(strategy||{}).attribution||{matrix:[],summary:{}};
    const m=a.matrix||[], s=a.summary||{};
    const nh=sumBy(m,x=>(Number(x.nConform)||0)), nc=sumBy(m,x=>(Number(x.nCtrl)||0));
    data=[
      {lab:"约束指令数",val:fmt(m.length),unit:"条",spark:"可解析的优先/避免指令"},
      {lab:"显著正向",val:fmt(s.significantPos||0),unit:"条",spark:" 命中组 > 控制组",sparkIcon:"check",c:"var(--ok)"},
      {lab:"显著负向",val:fmt(s.significantNeg||0),unit:"条",spark:" 命中组 ≤ 控制组",sparkIcon:"x",c:"var(--danger)"},
      {lab:"仅回填",val:fmt(s.backfillOnly||0),unit:"条",spark:" 无真实实验样本",sparkIcon:"alert",c:"var(--warn)"},
      {lab:"实测命中",val:fmt(nh),unit:"篇",spark:"非回填样本 · 命中组合计"},
      {lab:"实测控制",val:fmt(nc),unit:"篇",spark:"非回填样本 · 控制组合计",c:"var(--cyan)"},
    ];
  }else{
    const na=!R;
    data=[
      {lab:"累计阅读",val:na?"—":fmt(R.read),unit:na?"":"人",spark:na?"接口/数据未接入":"近 7 日汇总"},
      {lab:"累计分享",val:na?"—":fmt(R.share),unit:na?"":"人",spark:na?"接口/数据未接入":"近 7 日汇总"},
      {lab:"累计收藏",val:na?"—":fmt(R.fav),unit:na?"":"人",spark:na?"接口/数据未接入":"近 7 日汇总",c:"var(--ok)"},
      {lab:"在看 / 点赞",val:na?"—":fmt(R.like),unit:na?"":"人",spark:na?"接口/数据未接入":"近 7 日汇总"},
      {lab:"篇均阅读",val:na?"—":fmt(R.avgRead),unit:na?"":"人",spark:na?"接口/数据未接入":`样本 ${fmt(R.articleCount)} 篇`},
      {lab:"数据天数",val:na?"—":fmt((stats.daily||[]).length),unit:na?"":"天",spark:na?"接口/数据未接入":"日粒度",c:"var(--cyan)"},
    ];
  }
  // 内容生产 / 传播表现两张视图给每格配一条同源走势，其余视图按原样展示
  const tl=L.timeline||[],arts=L.articles||[],dd=(stats&&stats.daily)||[];
  let seqs=[];
  if(view==="local"){
    let aw=0,an=0;
    const cumW=tl.map(d=>(aw+=Number(d.words)||0)),cumN=tl.map(d=>(an+=Number(d.count)||0));
    const byD={};arts.forEach(a=>{const k=String(a.date||"");(byD[k]||(byD[k]=[])).push(a);});
    seqs=[cumN,tl.map(d=>arts.filter(a=>String(a.date||"")<=d.date&&a.hasDraft).length),
      tl.map(d=>Number(d.count)||0),cumW,
      tl.map(d=>(byD[d.date]||[]).reduce((s,a)=>s+(Number(a.codeBlocks)||0),0)),
      tl.map(d=>{const g=arts.filter(a=>String(a.date||"")<=d.date);
        return g.length?g.filter(a=>a.hasCover).length/g.length*100:0;})];
  }else if(view==="reach"&&dd.length){
    const read=dd.map(d=>Number(d.read)||0);
    seqs=[read,dd.map(d=>Number(d.share)||0),dd.map(d=>Number(d.fav)||0),
      dd.map(d=>Number(d.like)||0),read,read];
  }
  data.forEach((d,i)=>{if(seqs[i]&&seqs[i].length>1)d.seq=seqs[i];});
  // 结构化输出：SparkLine 组件用 d.seq 自绘，earlier 的 sparkline() 仅保留给旧全局兼容
  kpiState.cards = data.map(d=>({
    lab:d.lab, val:d.val, unit:d.unit, spark:d.spark||'', sparkIcon:d.sparkIcon||'',
    color:d.c||'#fff', dim:!!d.dim, seq:d.seq||null
  }));
}

// ---------- 中间区域：五个视图统一图表墙 ----------
/* 五个视图统一图表墙（宽屏 4×2 / 窄屏 3×3）；底部文章矩阵在所有视图都显示；
   顶部不额外放 STEP 条，图表墙高度由 .dash 的 1fr 行按视口自适应，全屏不滚动。*/
function renderMid(){
  $("stage").classList.add("wall-on");
  renderWall();          // 按 view 分派图表配置
}

// ---------- 写作策略视图（只读） ----------
function stHits(rec){
  if(!rec||!rec.length)return '<div class="st-note">暂无命中记录；每篇定时任务写完后自动追加。</div>';
  return `<table class="st-hits"><thead><tr><th style="width:76px">日期</th><th>标题</th>
    <th style="width:210px">句式 · 钩子</th><th style="width:46px">支柱</th></tr></thead><tbody>`+
    rec.map(r=>`<tr><td>${esc(r.date||"—")}</td><td title="${esc(r.title||"")}">${esc(r.title||"—")}</td>
      <td title="${esc(r.titlePattern||"")} / ${esc(r.hookType||"")}">${esc(r.titlePattern||"—")} · ${esc(r.hookType||"—")}</td>
      <td>${esc(r.pillar||"—")}</td></tr>`).join("")+`</tbody></table>`;
}
// 导出的单篇明细（stats.articles）逐条列出，并标注能否与本地文章台账配对。
// 归一化规则与后端 strategy_engine._title_match 一致：只留 Unicode 字母/数字，去符号空白。
function stFeedback(){
  const rows=((stats||{}).articles)||[];
  if(!rows.length)return {html:'<div class="st-note">尚未导入带标题的「图文分析 → 单篇」明细。</div>',
                          total:0,matched:0,unmatched:0};
  const norm=s=>String(s||"").replace(/[^\p{L}\p{N}]+/gu,"").toLowerCase();
  const titles=(articles||[]).map(a=>norm(a.title)).filter(Boolean);
  const hit=t=>{const a=norm(t);if(!a)return false;
    return titles.some(x=>a===x||(Math.min(a.length,x.length)>8&&(a.includes(x)||x.includes(a))));};
  let matched=0;
  const body=rows.map(r=>{
    const ok=hit(r.title);if(ok)matched++;
    return `<div class="r"><span class="t" title="${esc(r.title||"")}">${esc(r.title||"—")}</span>
      <span>${fmt(r.read||0)}</span><span>${fmt(r.share||0)}</span>
      <span class="${ok?'ok':'no'}">${ok?icon("check")+' 已配对':'台账外'}</span></div>`;}).join("");
  return {html:`<div class="st-fb"><div class="r hd"><span>内容标题</span><span>阅读</span><span>分享</span><span>配对</span></div>${body}</div>`,
          total:rows.length,matched,unmatched:rows.length-matched};
}
function stWeights(map,markLast){
  const e=Object.entries(map||{});
  if(!e.length)return '<div class="st-note">暂无该维度样本</div>';
  const max=Math.max(1e-6,...e.map(x=>Number(x[1])||0));
  return '<div class="st-w">'+e.map(([k,v],i)=>{
    const avoid=markLast&&i===e.length-1&&e.length>1;
    const w=Math.max(3,(Number(v)||0)/max*100).toFixed(1);
    return `<div class="row ${avoid?'avoid':''}"><span class="nm" title="${esc(k)}">${esc(k)}</span>
      <span class="bar"><i style="width:${w}%"></i></span><span class="sc">${(Number(v)||0).toFixed(2)}</span></div>`;
  }).join('')+'</div>';
}

function renderStrategy(){
  const M=derive();
  const s=strategy||{},c=strategyCounts||{},conf=s.confidence||"cold";
  const confText={cold:"冷启动",warm:"积累中",strong:"可信"}[conf]||conf;
  const kv=(k,v)=>`<div class="k">${k}</div><div class="v">${v}</div>`;
  const cov=s.coverage||{};
  let left=`<div class="st-card"><div class="st-kv">`+
    kv("置信度",`<span class="st-tag ${conf}">${confText}</span>`)+
    kv("策略版本",esc(s.version||"—"))+
    kv("生成时间",esc(s.builtAt||"—"))+
    kv("配对样本",`${fmt(s.sampleSize||0)} 篇`)+
    kv("维度覆盖",`句式 ${fmt(cov.titlePattern||0)} · 钩子 ${fmt(cov.hookType||0)} · 支柱 ${fmt(cov.pillar||0)}`)+
    kv("台账规模",`特征 ${fmt(c.features||0)} · 反馈 ${fmt(c.feedback||0)} · 信号 ${fmt(c.signals||0)}`)+
    `</div></div>`;
  left+=`<div class="st-sec">闭环进度${qmark("首步落实 constraints，末步登记本轮特征；导出「图文分析 → 单篇」放进 ~/Downloads 或点「导入数据」自动吸收。样本 <8 篇只给冷启动基线")}</div>`+cells([
    ["硬约束",`${(s.constraints||[]).length} 条`],["待验假设",`${((strategy||{}).hypotheses||[]).length} 条`],
    ["距 warm",`${M.gapWarm} 篇`],["距 strong",`${M.gapStrong} 篇`],
    ["版本距今",`${M.versionH??"—"} h`],["权重极差",M.wSpread??"—"]
  ]);
  const n=Number(s.sampleSize)||0;
  left+=`<div class="st-sec">置信度刻度</div><div class="st-conf">
    <div class="track"><i style="width:${Math.min(100,n/20*100).toFixed(1)}%"></i><u style="left:40%"></u></div>
    cold &lt;8 · warm 8–20 · strong ≥20 · 当前 ${fmt(n)} 篇（竖线为 8 篇阈值）</div>`;
  out.midB1=left;

  const cs=s.constraints||[],fb=stFeedback();
  let mid=`<div class="st-sec">本轮硬约束 ${cs.length} 条${qmark("由策略引擎生成，写作时逐条落实；自有样本权重优先于外部信号")}</div>`+
    (cs.length?`<ul class="st-cons">${cs.map((x,i)=>`<li><span class="n">${i+1}</span><span>${esc(x)}</span></li>`).join("")}</ul>`
      :'<div class="st-note">策略文件尚未生成；下次 09:00 定时任务会自动生成。</div>');
  mid+=`<div class="st-sec">约束依据 · 维度覆盖<span style="float:right;font-weight:400;letter-spacing:0;color:var(--muted)">样本：导出 ${fmt(fb.total)} → 入库 ${fmt(c.feedback||0)} → 配对 ${fmt(fb.matched)} / 台账外 ${fmt(fb.unmatched)}</span></div>`+miniCells([
    ["配对样本",`${fmt(s.sampleSize||0)} 篇`],["特征台账",`${fmt(c.features||0)} 条`],
    ["反馈数据",`${fmt(c.feedback||0)} 条`],
    ["句式",`${fmt(cov.titlePattern||0)}/${fmt(n)}`],
    ["钩子",`${fmt(cov.hookType||0)}/${fmt(n)}`],
    ["支柱",`${fmt(cov.pillar||0)}/${fmt(n)}`]]);
  mid+=`<div class="st-sec">最近命中记录<span class="st-inline" style="float:right;margin:0">完整台账见右栏「更多」</span></div>`+stHits((strategyRecent||[]).slice(0,1));
  out.midB2=mid;

  const own=s.own||{},ext=s.external||{},ins=s.insights||[];
  const hasOwn=Object.values(own).some(m=>Object.keys(m||{}).length>0);
  const hasExt=Object.values(ext).some(m=>Object.keys(m||{}).length>0);
  let right='';
  // R7 配对诊断（数据质量，喂给所有策略）
  const pr=strategy.pairing||{paired:0,total:0,unpaired:[],reasons:{}};
  const prate=pr.total?Math.round(pr.paired/pr.total*100):0;
  const up=pr.unpaired||[],nMis=up.filter(r=>r.reason==="title_mismatch").length,nNoF=up.length-nMis;
  let diag=`<div class="st-sec">配对诊断${qmark("标题归一化 + 字符集合兜底（Jaccard≥0.6）；未配对文章不参与句式归因，但数据未丢弃")}</div>`+cells([
    ["导出",`${fmt(pr.total)} 篇`],["已配对",`${fmt(pr.paired)} 篇`],["配对率",`${prate}%`],
    ["标题不符",`${fmt(nMis)} 篇`],["无特征",`${fmt(nNoF)} 篇`],["样本",`${M.n} 篇`]
  ]);
  if(pr.unpaired&&pr.unpaired.length){
    diag+=`<details class="st-more"><summary>未配对 ${pr.unpaired.length} 篇<span class="cnt">${fmt(pr.unpaired.length)}</span></summary><div class="inner"><div class="st-fb"><div class="r hd"><span>标题</span><span>日期</span><span>原因</span></div>`;
    diag+=pr.unpaired.map(r=>`<div class="r"><span class="t" title="${esc(r.title||"")}">${esc((r.title||"—"))}</span><span>${esc(r.date||"—")}</span><span class="${r.reason==='title_mismatch'?'no':'ok'}">${r.reason==='title_mismatch'?'标题不匹配':'无特征'}</span></div>`).join('');
    diag+=`</div></div></details>`;
  }
  // 单篇明细补全率：收藏/在看/点赞只在文章详情的单篇导出里，批量 total 导出不含
  const dc=pr.detailCoverage||{filled:0,total:0,missing:[]};
  diag+=`<div class="st-sec">明细补全${qmark("收藏 / 在看 / 点赞只在单篇「下载数据明细」里，批量 total 导出不含；未补全按 0 计")}</div>`+cells([
    ["已补",`${fmt(dc.filled)} 篇`],["应补",`${fmt(dc.total)} 篇`],["补全率",M.detailRate!=null?M.detailRate+"%":"—"],
    ["待补",`${fmt((dc.missing||[]).length)} 篇`],["按0计",`${fmt(Math.max(0,(Number(dc.total)||0)-(Number(dc.filled)||0)))} 篇`],
    ["补齐差",`${gapTo(dc.filled,dc.total)} 篇`]
  ]);
  if(dc.missing&&dc.missing.length){
    diag+=`<details class="st-more"><summary>待补明细 ${dc.missing.length} 篇<span class="cnt">${fmt(dc.missing.length)}</span></summary><div class="inner"><div class="st-fb"><div class="r hd"><span>标题</span><span>日期</span><span>状态</span></div>`;
    diag+=dc.missing.map(r=>`<div class="r"><span class="t" title="${esc(r.title||"")}">${esc(r.title||"—")}</span><span>${esc(r.date||"—")}</span><span class="no">待补</span></div>`).join('');
    diag+=`</div></div></details>`;
  }
  diag+=`</div>`;
  right=diag;
  if(!hasOwn){
    right+=`<div class="st-sec">样本缺口${qmark("样本 <8 篇不做统计推断；带标题的「图文分析 → 单篇」数据回来后自动生成句式 / 钩子 / 支柱权重，本轮按冷启动基线执行")}</div>`+cells([
      ["当前配对",`${M.n} 篇`],["距 warm",`${M.gapWarm} 篇`],["距 strong",`${M.gapStrong} 篇`],
      ["置信度",confText],["特征台账",`${fmt(c.features||0)} 条`],["反馈",`${fmt(c.feedback||0)} 条`]
    ]);
  }else{
    right+=`<div class="st-sec">自有样本 · 标题句式<span style="float:right;font-weight:400;letter-spacing:0">橙色 = 最弱项，写作时避免</span></div>`+stWeights(own.titlePattern,true);
    right+=`<div class="st-sec">自有样本 · 开头钩子</div>`+stWeights(own.hookType,true);
    right+=`<div class="st-sec">自有样本 · 内容支柱</div>`+stWeights(own.pillar,true);
  }
  if(hasExt){
    right+=`<div class="st-sec">外部信号（30 天半衰，仅作备选）</div>`+
      stWeights(ext.titlePattern,false)+stWeights(ext.hookType,false);
  }
  // 长说明合并为一个折叠块并默认收起，避免右栏把三栏整体撑长
  const rec=strategyRecent||[];
  right+=`<details class="st-more"><summary>更多 · 样本明细与实验记录<span class="cnt">样本 ${fb.total} 条 / 实验 ${rec.length} 条</span></summary><div class="inner">
    <div class="st-mini">反馈样本明细（导出 ${fb.total} 条 · 已入库 ${fmt(c.feedback||0)} 条 · 配对 ${fb.matched} / 台账外 ${fb.unmatched}）</div>
    ${fb.html}
    ${ins.length?`<div class="st-mini">引擎说明</div><ul class="st-insights">${ins.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
    <div class="st-sec">样本漏斗${qmark("导出条数 → 反馈台账入库 → 与本地文章配对 → 进入策略样本；每级显示转化率")}</div>
    ${stepBar([
      {label:"导出",state:"done",tip:"公众号后台导一次「图文分析 → 单篇」（表头含标题），放进 ~/Downloads 或点「导入数据」"},
      {label:"入库",state:(c.feedback||0)?"done":"now",tip:"每篇写完自动登记 titlePattern / hookType / strategyVersion / hypothesis，形成可验证的实验台账"},
      {label:"配对",state:(M.n>0)?"done":"",tip:"配对样本 ≥8 篇后出现句式权重，≥20 篇置信度转「可信」；自有权重优先于外部信号"},
      {label:"可归因",state:(M.n>=8)?"done":"",tip:"进入句式 / 钩子 / 支柱权重计算，参与 R1 归因"}
    ])}
    ${cells([
      ["导出",`${fmt(fb.total)} 条`],["入库",`${fmt(c.feedback||0)} 条`],["配对",`${fmt(M.n)} 篇`],
      ["入库率",pct(c.feedback,fb.total)!=null?pct(c.feedback,fb.total)+"%":"—"],
      ["配对率",pct(M.n,c.feedback)!=null?pct(M.n,c.feedback)+"%":"—"],
      ["台账外",`${fmt(fb.unmatched)} 条`,"台账外 = 本地 index.json 无对应文章，按设计不参与句式归因，数据未丢弃"]
    ])}
    <div class="st-sec">评分口径${qmark(String(s.scoreDef||"—"))}</div>${cells([
      ["权重极差",M.wSpread??"—"],["高于均值",`${M.above} 篇`],["占比",M.aboveRate!=null?M.aboveRate+"%":"—"],
      ["最高分",fmt(M.scoreMax)],["最低分",fmt(M.scoreMin)],
      ["全局均值",fmt(Number((((strategy||{}).effectiveness)||{}).globalMean)||0)]
    ])}
    <div class="st-mini">最近实验记录（展示最近 ${rec.length} 条 / 台账共 ${fmt(c.features||0)} 条）</div>`;
  if(rec.length){
    right+=`<div class="st-recent">`+rec.map(r=>`<div class="it" title="版本 ${esc(r.strategyVersion||"—")} · 假设 ${esc(r.hypothesis||"—")}">
      <b>${esc(r.date||"—")}</b><span>${esc(r.title||"—")}</span>
      <em>${esc(r.titlePattern||"—")} / ${esc(r.hookType||"—")}</em></div>`).join("")+`</div>`;
  }else{
    right+=cells([["实验记录","0 条"],["距首条","1 条"],["台账",`${fmt(c.features||0)} 条`],
      ["待验假设",`${fmt(((strategy||{}).hypotheses||[]).length)} 条`],["回溯粒度","按篇"],["状态","待写入"]]);
  }
  right+=`</div></details>`;
  out.midB3=right;
}

// ---------- 策略演进视图（R2/R3/R4） ----------
function renderEvolve(){
  const M=derive();
  const s=strategy||{}, hist=s.history||[], eff=s.effectiveness||{versions:[]},
        hyps=s.hypotheses||[], vr=s.verifiedRules||[];
  // 左栏顶部：全链路数据体检（真源对齐状态 + 一键自愈）
  const dh=dataHealth||{}, issues=dh.issues||[], c=dh.counts||{};
  let left=`<div class="st-sec">数据链路体检 · ${issues.length?`${issues.length} 项待修复`:(dh.ok?'全部一致':'未检测')}</div>`;
  if(dh.ok!==undefined){
    left+=`<div class="st-note" style="margin:0 0 6px">文章 ${fmt(c.articles||0)} · 特征 ${fmt(c.features||0)} · 反馈 ${fmt(c.feedback||0)} · KPI ${fmt(c.cacheArticles||0)} · msgid ${fmt(c.msgids||0)} · 配对样本 ${fmt(c.samples||0)} · 策略 ${fmt(c.strategySampleSize||0)}</div>`;
    if(issues.length){
      left+='<div class="st-cons">'+issues.map(x=>`<li><span class="n">${icon('alert')}</span><span>${esc(x.message||x.code)}（${fmt(x.count||0)}）</span></li>`).join('')+'</div>';
      left+='<button class="tbtn" style="margin-top:8px;width:100%" onclick="doRepair()">一键对齐台账</button>';
    }else{
      left+=`<div class="st-sec">链路对齐${qmark("文章清单 / 特征台账 / 反馈台账 / KPI 快照 / 定格状态 / 策略版本 共 6 环，全部一致才计 100%")}</div>`+cells([
        ["对齐率","100%"],["环节","6 / 6"],["待修复",`${issues.length} 项`],
        ["检查于",esc(String(dh.checkedAt||'').slice(11,19))],["特征",`${fmt(c.features||0)} 条`],["反馈",`${fmt(c.feedback||0)} 条`]
      ]);
    }
    const iw=dh.info||{}, noStat=(iw.localWithoutStats||[]).length, noLocal=(iw.statsWithoutLocal||[]).length;
    if(noStat||noLocal)
      left+=`<div class="st-sec">正常孤儿${qmark("本地有文章但后台暂无数据（未群发/未出数），或后台有数据但本地文章已删；均不参与归因")}</div>`+cells([
        ["本地无数据",`${noStat} 篇`],["后台无本地",`${noLocal} 篇`],["孤儿合计",`${noStat+noLocal} 篇`],
        ["孤儿率",pct(noStat+noLocal,c.articles)!=null?pct(noStat+noLocal,c.articles)+"%":"—"],
        ["可归因",`${fmt(c.samples||0)} 篇`],["体检项",`${issues.length} 项`]
      ]);
  }else{
    left+='<div class="st-note">体检接口未返回，刷新页面可重试。</div>';
  }
  // 左栏：版本快照（可展开看该版硬约束）+ SKILL 自写入口
  left+='<div class="st-sec" style="margin-top:12px">版本时间线 · 点击展开该版约束</div>';
  if(!hist.length) left+='<div class="st-note">暂无版本快照；下次 build 后自动出现。</div>';
  else left+=hist.map((h,i)=>{
    const cs=h.constraints||[];
    const lis=cs.length?cs.map((c,j)=>`<li><span class="n">${j+1}</span><span>${esc(typeof c==="string"?c:(c.text||"—"))}</span></li>`).join("")
      :'<li><span class="n">—</span><span>该版无约束记录</span></li>';
    return `<details class="st-ver" ${i===0?"open":""}>
      <summary><b>${esc(String(h.builtAt||"").slice(0,10))}</b><span>${esc(h.version)}</span>
        <em>${esc(h.confidence||"—")} · ${fmt(h.sampleSize||0)} 篇</em></summary>
      <div class="inner"><div class="st-mini">该版硬约束 ${cs.length} 条</div><ul class="st-cons">${lis}</ul></div>
    </details>`;
  }).join("");
  left+='<div class="st-sec">SKILL 自写（R4 · 证据驱动）</div>';
  const pool=s.rulePool||{}, pgroups=pool.groups||{}, allRules=pool.rules||[];
  const ruleStates=[["pending","待写入","var(--ok)","check"],["written","已写入","var(--cyan)","dot"],
                    ["stale","建议复核","var(--warn)","alert"],["rejected","建议下线","var(--danger)","x"]];
  if(!allRules.length){
    left+=progressCard("可沉淀规则",0,1,
      ["还差 3+3 篇实测样本","当前 0 条实测显著指令；R1 归因出现命中组/控制组各 ≥3 篇的非回填样本后，build 自动提炼带 lift 与证据的规则。"],"clock")
      +cells([["待写","0 条"],["距显著","3 / 3 篇"],["实测样本",`${M.real} 篇`],
        ["距阈值",`${M.gapReal} 篇`],["平均 lift",M.avgLift!=null?M.avgLift+"%":"—"],["指令行",`${M.attrN} 条`]]);
  }else{
    for(const [key,label,col,icn] of ruleStates){
      const list=pgroups[key]||[];
      if(!list.length)continue;
      left+=`<div class="st-mini" style="color:${col};margin-top:8px">${label} · ${list.length} 条</div>`;
      left+='<div class="st-cons">'+list.map(r=>{
        const ev=r.evidence||{};
        const evLine=(ev.lift!=null?`lift ${ev.lift>0?'+':''}${fmt(ev.lift)}% · `:'')+
          `命中 ${fmt(ev.nConform)}/控制 ${fmt(ev.nCtrl)} · 均值 ${fmt(ev.conformMean)}/${fmt(ev.ctrlMean)}`;
        return `<li><span class="n" style="color:${col}">${icon(icn)}</span><span>${esc(r.rule||"—")}`+
          `<br><span class="st-inline">${esc(evLine)} · ${esc(r.fromVersion||"—")}</span></span></li>`;
      }).join('')+'</div>';
    }
    if((pgroups.pending||[]).length)
      left+='<button class="tbtn" style="margin-top:10px;width:100%" onclick="writeSkillRules()">写入 SKILL（预览后确认）</button>';
    const g0=s.rulePool||{},gp=g0.groups||{},tot=(g0.rules||[]).length;
    left+=`<div class="st-sec">规则状态${qmark("「建议复核 / 建议下线」仅提示，不会自动改动 SKILL.md；移除规则请人工编辑")}</div>`+cells([
      ["总数",`${tot} 条`],["待写",`${(gp.pending||[]).length} 条`],["已写",`${(gp.written||[]).length} 条`],
      ["待写占比",pct((gp.pending||[]).length,tot)!=null?pct((gp.pending||[]).length,tot)+"%":"—"],
      ["建议复核",`${(gp.stale||[]).length} 条`],["建议下线",`${(gp.rejected||[]).length} 条`]
    ]);
  }
  out.midB1=left;

  // 中栏：真实样本黏性榜（feedback + _score 现算）+ 版本有效性（R2，有数据才显示）
  const g=Number(eff.globalMean)||0, rows=sampleRows();
  let mid=`<div class="st-sec">真实样本黏性榜 · ${rows.length} 篇</div>`;
  mid+=`<div class="st-sec">黏性分布${qmark("按 log1p(阅读/√发表天数)×(1+0.6×互动/√阅读) 计算；实色高于全局均值 "+g.toFixed(2)+"，灰色低于")}</div>`+cells([
    ["样本",`${rows.length} 篇`],["高于均值",`${M.above} 篇`],["占比",M.aboveRate!=null?M.aboveRate+"%":"—"],
    ["最高",fmt(M.scoreMax)],["最低",fmt(M.scoreMin)],["全局均值",g.toFixed(2)]
  ]);
  mid+=rows.length?barRows(rows,g):cells([["样本","0 篇"],["距首篇","1 篇"],["距 warm",`${M.gapWarm} 篇`],
    ["距 strong",`${M.gapStrong} 篇`],["实测样本",`${M.real} 篇`],["状态","待导入"]]);
  mid+='<div class="st-sec" style="margin-top:12px">约束有效性追踪（R2）</div>';
  if(!eff.versions||!eff.versions.length){
    mid+=progressCard("真实实验版本",0,2,
      ["还差 2 版","当前样本均为历史回填；策略版本发布后再积累 2 版带表现的文章，即可按版本对比平均黏性、连续两轮低于均值自动降级。"],"clock")
      +cells([["版本数","0 版"],["距阈值","2 版"],["实测样本",`${M.real} 篇`],
        ["距显著",`${M.gapReal} 篇`],["降级版","0 版"],["全局均值",g.toFixed(2)]]);
  }else{
    mid+='<table class="st-hits"><thead><tr><th>版本</th><th style="width:46px">样本</th><th style="width:56px">均值</th><th style="width:50px">全局</th><th style="width:50px">差值</th><th style="width:50px">状态</th></tr></thead><tbody>';
    mid+=eff.versions.map(v=>{
      const down=v.status==="down";
      const stb=down?icon("down")+"降级":(v.status==="below"?icon("down")+"低于":icon("up")+"高于");
      const mc=down?"var(--danger)":"var(--cyan)";
      return `<tr class="${down?'st-down':''}"><td>${esc(v.version)}</td><td>${fmt(v.count)}</td><td>${fmt(v.meanScore)}</td><td>${fmt(g)}</td><td>${v.delta>0?'+':''}${fmt(v.delta)}</td><td style="color:${mc}">${stb}</td></tr>`;
    }).join('')+'</tbody></table>';
    const downs=eff.versions.filter(v=>v.status==="down");
    if(downs.length) mid+=`<button class="tbtn" style="margin-top:10px;width:100%" onclick="rollbackVersion('${esc(downs[0].version)}')">回滚至 ${esc(downs[0].version)}（撤掉降级版约束）</button>`;
  }
  out.midB2=mid;

  // 右栏：数据完备度进度 + 假设验证（R3）
  const pr=s.pairing||{}, dc=pr.detailCoverage||{};
  const real=(strategySamples||[]).filter(x=>!/^backfill/i.test(String(x.strategyVersion||""))).length;
  let right='<div class="st-sec">数据完备度（距首个显著结论）</div>';
  right+=progressCard("写作特征 ↔ 表现数据配对",pr.paired||0,pr.total||1,
    ["配对率 "+(M.pairRate!=null?M.pairRate+"%":"—"),"配对成功的文章才进入策略样本；标题不一致时按字符集合相似度兜底。"],"chart");
  right+=progressCard("单篇互动明细补全",dc.filled||0,dc.total||1,
    ["补全率 "+(M.detailRate!=null?M.detailRate+"%":"—"),"收藏 / 在看 / 点赞来自单篇明细；发文当天即可拉取，未满 7 天的数据会继续增长、可随时重拉；批量按 5 篇分片并设单次上限。"],"download");
  right+=progressCard("真实实验样本（非回填）",real,3,
    ["还差 "+M.gapReal+" 篇","策略版本发布后写的文章，命中组 / 控制组各 ≥3 篇才给显著性结论；当前回填样本只作观测。"],"clock");
  right+=cells([["配对率",M.pairRate!=null?M.pairRate+"%":"—"],["补全率",M.detailRate!=null?M.detailRate+"%":"—"],
    ["实测样本",`${M.real} 篇`],["距显著",`${M.gapReal} 篇`],
    ["配对缺口",`${gapTo(pr.paired,pr.total)} 篇`],["明细缺口",`${gapTo(dc.filled,dc.total)} 篇`]]);
  right+='<div class="st-sec" style="margin-top:10px">假设验证闭环（R3）</div>';
  if(!hyps.length) right+=cells([["假设","0 条"],["距首条","1 条"],["台账",`${fmt((strategyCounts||{}).features||0)} 条`],
    ["实测样本",`${M.real} 篇`],["距显著",`${M.gapReal} 篇`],["状态","待登记"]]);
  else{
    right+='<table class="st-hits"><thead><tr><th style="width:64px">日期</th><th>假设 / 目标特征</th><th style="width:46px">命中</th><th style="width:46px">控制</th><th style="width:42px">提升</th><th style="width:32px">状态</th></tr></thead><tbody>';
    right+=hyps.map(h=>{
      const stb=h.status==="ok"?icon("check"):(h.status==="no"?icon("x"):icon("clock"));
      const tgt=(h.target&&h.target.val)?h.target.val:(h.hypothesis||"");
      return `<tr><td>${esc(String(h.date||"").slice(0,10))}</td><td title="${esc(h.hypothesis||"")}">${esc(tgt)}</td><td>${fmt(h.hitMean)}</td><td>${fmt(h.ctrlMean)}</td><td>${h.lift!=null?(h.lift>0?'+':'')+fmt(h.lift)+'%':'—'}</td><td>${stb}</td></tr>`;
    }).join('')+'</tbody></table>';
  }
  out.midB3=right;
}

async function rollbackVersion(v){
  if(!confirm("确认回滚至版本 "+v+"？下一轮写作将沿用该版约束，当前面板立即刷新。"))return;
  try{const d=await api("POST","/api/strategy/rollback",{version:v});
    if(d.ok){toast("已回滚至 "+v,"ok");await loadStrategy();renderAll();}
    else toast(d.error||"回滚失败","err");
  }catch(e){toast("回滚失败: "+e.message,"err");}
}

async function writeSkillRules(){
  try{
    const d=await api("GET","/api/skill/rules");
    if(!d.rules||!d.rules.length){toast("无待写入规则","err");return;}
    const preview=d.rules.map(r=>{
      const ev=r.evidence||{};
      const evLine=(ev.lift!=null?`lift ${ev.lift>0?'+':''}${ev.lift}% · 命中${ev.nConform}/控制${ev.nCtrl} · 均值${ev.conformMean}/${ev.ctrlMean}`:"（legacy 无证据）");
      return "• "+r.rule+"\n    证据 "+evLine+" · 来源 "+(r.fromVersion||"—")+" · id "+(r.directiveId||"—");
    }).join("\n");
    if(!confirm("以下内容将追加进 SKILL.md「已验证规则」段（稳定规则文本 + 证据注释、按 id 自动去重）：\n\n"+preview+"\n\n确认写入？"))return;
    const r2=await api("POST","/api/skill/apply-rules",{});
    if(r2.ok){toast("已写入 "+r2.written+" 条规则","ok");await loadStrategy();renderAll();}
    else toast(r2.error||"写入失败","err");
  }catch(e){toast("写入失败: "+e.message,"err");}
}

// ---------- 归因矩阵视图（R1） ----------
function attrSelect(i){attrSelected=i;renderAttr();}
/* 图表墙版下钻：不再渲染隐藏的三栏，直接重绘当前视图的图表墙 */
function attrPick(i){attrSelected=i;renderWall();}
function renderAttr(){
  const M=derive();
  const a=(strategy||{}).attribution||{matrix:[],summary:{}};
  const m=a.matrix||[], s=a.summary||{};
  if(m.length&&(attrSelected<0||attrSelected>=m.length))attrSelected=0;   // 默认下钻首行
  // 左栏：归因口径 + 概览 + 三维实测权重（全部来自 strategy.own）
  let left=`<div class="st-sec">归因概览${qmark("每条「优先 / 避免」指令拆成命中组 vs 控制组，比对黏性得分 lift%；仅真实样本（非回填）参与结论，单组 <3 篇或仅回填支撑不臆造显著性")}</div>`;
  left+=cells([
    ["指令数",fmt(m.length)],["显著正",fmt(s.significantPos||0)],["显著负",fmt(s.significantNeg||0)],
    ["仅回填",fmt(s.backfillOnly||0)],["待观察",fmt(s.wait||0)],["真实样本",s.hasReal?"有":"无"],
    ["平均 lift",M.avgLift!=null?M.avgLift+"%":"—"],["实测样本",`${M.real} 篇`],["距阈值",`${M.gapReal} 篇`]]);
  left+=`<div class="st-sec" style="margin-top:8px">结论状态 <span class="st-flag">${s.hasReal?"实测":"观测"}</span></div>`;
  left+='<div class="st-sec" style="margin-top:10px">三维度实测权重</div>'+
    weightBars((strategy||{}).own)+`<div class="st-sec">权重极差 ${M.wSpread??"—"}${qmark("数值为收缩后黏性得分，来自已配对样本；第一名高亮")}</div>`;
  out.midB1=left;
  // 中栏：矩阵表。真实结论显示后端 lift，回填状态显示本地分组观测值（明确标注非结论）
  if(!m.length){
    out.midB2=`<div class="st-sec">矩阵缺口${qmark("可解析指令来自标题句式 / 开头钩子 / 内容支柱 + 优先 / 避免；当前策略可能只含冷启动基线")}</div>`+cells([
      ["指令行","0 条"],["距首行","1 条"],["配对样本",`${M.n} 篇`],
      ["距 warm",`${M.gapWarm} 篇`],["实测样本",`${M.real} 篇`],["状态","待 build"]
    ]);
  }else{
    const stMap={ok:"check",no:"x",backfill:"alert",wait:"clock"};
    const pgrp=((strategy||{}).rulePool||{}).groups||{};
    const settled=new Set([...(pgrp.pending||[]),...(pgrp.written||[]),...(pgrp.stale||[])]
      .map(r=>r.directiveId));
    const rows=m.map((x,i)=>{
      const real=(x.status==="ok"||x.status==="no");
      const obs=obsFor(x.dim,x.val,x.direction);
      const hm=real?x.conformMean:obs.hitMean, cm=real?x.ctrlMean:obs.ctrlMean;
      const diff=real?((x.lift!=null)?`${x.lift>0?'+':''}${fmt(x.lift)}%`:"—")
                     :((obs.delta!=null)?`${obs.delta>0?'+':''}${obs.delta.toFixed(2)}`:"—");
      const nh=real?(x.nConform||0):obs.hit.length, nc=real?(x.nCtrl||0):obs.ctrl.length;
      const stb=icon(stMap[x.status]||"dot");
      const cls=x.status==="no"?"st-down":"";
      const sel=attrSelected===i?' style="outline:1px solid var(--accent2);outline-offset:-1px"':"";
      const dir=x.direction==="优先"?"优先用":"避免";
      const col=x.status==="ok"?"var(--ok)":(x.status==="no"?"var(--danger)":"var(--muted)");
      let tag="";
      if(x.status==="ok"&&!settled.has(x.id)) tag='<span class="rule-tag ok">可沉淀</span>';
      if(x.status==="no") tag='<span class="rule-tag no">建议下线</span>';
      return `<tr class="${cls}"${sel} onclick="attrSelect(${i})" style="cursor:pointer"><td>${esc(x.type||"")}</td>
        <td title="${esc(x.val||"")}">${esc(x.val||"—")}</td>
        <td>${dir}</td>
        <td>${hm!=null?Number(hm).toFixed(2):"—"}</td><td>${cm!=null?Number(cm).toFixed(2):"—"}</td>
        <td>${diff}</td>
        <td>${nh}/${nc}</td>
        <td style="color:${col};font-weight:700">${stb}${tag}</td></tr>`;
    }).join('');
    out.midB2=`<table class="st-hits"><thead><tr><th>类型</th><th>目标</th><th style="width:44px">方向</th><th style="width:52px">命中</th><th style="width:52px">控制</th><th style="width:58px">差值/lift</th><th style="width:52px">样本</th><th style="width:34px">状态</th></tr></thead><tbody>${rows}</tbody></table>`+
      `<div class="st-sec">口径${qmark("命中 / 控制列：状态为「仅回填」时是 "+(strategySamples||[]).length+" 篇回填样本按维度分组的观测均值与得分差，不参与 R1 显著性判定；出现实测结论的行改显示后端 lift%。点击任意行在右栏下钻文章清单")}</div>`;
  }
  renderAttrDrill();
}
function renderAttrDrill(){
  const M=derive();
  const a=(strategy||{}).attribution||{matrix:[]};
  const m=a.matrix||[];
  if(attrSelected<0||attrSelected>=m.length){
    out.midB3=cells([["可下钻","0 行"],["距首行","1 行"],["导入明细",`${M.artN} 条`],
      ["配对",`${M.n} 篇`],["距 warm",`${M.gapWarm} 篇`],["状态","待 build"]]);
    return;
  }
  const x=m[attrSelected];
  const real=(x.status==="ok"||x.status==="no");
  const obs=obsFor(x.dim,x.val,x.direction);
  const ha=(real?(x.hitArticles||[]):obs.hit).slice(0,10);
  const ca=(real?(x.ctrlArticles||[]):obs.ctrl).slice(0,10);
  const hm=real?x.conformMean:obs.hitMean, cm=real?x.ctrlMean:obs.ctrlMean;
  const dir=x.direction==="优先"?"优先用":"避免用";
  const list=arr=>arr.length?'<div class="st-recent">'+arr.map(r=>
    `<div class="it"><b>${(Number(r.score)||0).toFixed(2)}</b><span title="${esc(r.title||"")}">${esc(String(r.title||"—").slice(0,28))}</span></div>`
  ).join("")+'</div>':'<div class="st-note">该组暂无样本</div>';
  let html=`<div class="st-sec">${esc(x.type||"")} · ${esc(x.val||"")} · ${dir}</div>`;
  html+=`<div class="st-inline">${real?icon("check")+" 真实实验样本结论":icon("alert")+" 回填观测（非显著性结论）"}<span class="st-flag">${real?"实测":"观测"}</span></div>`;
  html+=`<div class="st-mini">命中组（${real?(x.nConform||0):obs.hit.length} 篇 · 平均 ${hm!=null?Number(hm).toFixed(2):"—"}）</div>`+list(ha);
  html+=`<div class="st-mini">控制组（${real?(x.nCtrl||0):obs.ctrl.length} 篇 · 平均 ${cm!=null?Number(cm).toFixed(2):"—"}）</div>`+list(ca);
  if(x.status==="backfill"||x.status==="wait")
    html+=`<div class="st-sec">结论缺口${qmark(x.status==="backfill"?"该指令目前仅由回填样本支撑，无真实实验结论；持续积累真实群发数据后自动点亮。":"真实样本单组不足 3 篇，结论待观察；积累更多非回填样本后自动判定。")}</div>`+cells([
      ["命中组",`${real?(x.nConform||0):obs.hit.length} 篇`],["控制组",`${real?(x.nCtrl||0):obs.ctrl.length} 篇`],
      ["距阈值",`${gapTo(Math.min(real?(x.nConform||0):obs.hit.length,real?(x.nCtrl||0):obs.ctrl.length),3)} 篇`],
      ["实测样本",`${M.real} 篇`],["差值",obs.delta!=null?obs.delta.toFixed(2):"—"],["状态",x.status==="wait"?"待观察":"仅回填"]
    ]);
  out.midB3=html;
}

/* ===== 第一屏图表墙：8 张真实数据图，纯内联 SVG，无外部依赖 =====
   一天只发一篇时「篇数柱状图」恒为 1 没有信息量，因此改用有波动的维度：
   字数、累计曲线、完成度、结构对比、支柱分布、标签热度、产出热力、篇幅分布。 */
const wSVG=(inner)=>`<svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
const wGrid=(pl,pr,pt,pb,rows,fmtY)=>{
  let s="";
  for(let i=0;i<=rows;i++){
    const y=pt+(140-pt-pb)*i/rows;
    s+=`<line x1="${pl}" y1="${y.toFixed(1)}" x2="${320-pr}" y2="${y.toFixed(1)}" stroke="rgba(64,158,255,.13)" stroke-dasharray="3 4"/>`+
       `<text x="${pl-4}" y="${(y+3).toFixed(1)}" text-anchor="end" fill="#6f86ab" font-size="9.5">${fmtY(rows-i)}</text>`;
  }
  return s;
};

/* ===== 通用图元：其余四个视图共用。全部真实数据、纯内联 SVG，无外部库 =====
   与 w* 系列共用 320×140 viewBox、.a-* 入场动画、统一渐变 id 生成器（避免多卡串色）。*/
let _gUid=0;
const GPAL=["#46e6ff","#2f80ed","#a97bff","#27e0a0","#ffb547","#ff6b6b","#00d4ff","#8fa8c8"];
const gId=()=>"gx"+(++_gUid);
const gClip=(s,n)=>{const t=String(s==null?"—":s);return t.length>n?t.slice(0,n-1)+"…":t;};
const gMax=vals=>Math.max(1,...vals.map(v=>Number(v)||0));
const gEmpty=t=>wSVG(`<text x="160" y="72" text-anchor="middle" fill="#6f86ab" font-size="12">${esc(t)}</text>`);

/* 面积折线：第一条为主序列（渐变面积 + 描边），其余为对比虚线 */
function gLine(series,o={}){
  const ss=(series||[]).filter(s=>s&&(s.vals||[]).length);
  if(!ss.length)return gEmpty("暂无趋势数据");
  const n=Math.max(...ss.map(s=>s.vals.length)),
        max=o.max!=null?Number(o.max):Math.max(1,...ss.flatMap(s=>s.vals.map(v=>Number(v)||0)))*1.1,
        pl=34,pr=12,pt=12,pb=22,id=gId();
  const X=i=>pl+(320-pl-pr)*i/Math.max(1,n-1),Y=v=>140-pb-(140-pt-pb)*(Number(v)||0)/max;
  const path=vals=>vals.map((v,i)=>`${i?"L":"M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  const first=ss[0].vals,area=`${path(first)} L${X(first.length-1).toFixed(1)} ${140-pb} L${pl} ${140-pb} Z`;
  const lines=ss.map((s,k)=>k
    ?`<path class="a-fade" d="${path(s.vals)}" fill="none" stroke="${s.color||"#a97bff"}" stroke-width="1.7" stroke-dasharray="5 4" opacity=".85"/>`
    :`<path class="a-draw" style="--len:900" d="${path(s.vals)}" fill="none" stroke="url(#${id}L)" stroke-width="2.4" stroke-linecap="round"/>`).join("");
  const dots=first.map((v,i)=>`<circle class="a-fade" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="1.6" fill="#9ceaff"/>`).join("");
  const mean=o.mean!=null?`<line x1="${pl}" y1="${Y(o.mean).toFixed(1)}" x2="${320-pr}" y2="${Y(o.mean).toFixed(1)}" stroke="#27e0a0" stroke-width="1" stroke-dasharray="4 4" opacity=".8"/>
    <text x="${320-pr}" y="${(Y(o.mean)-3).toFixed(1)}" text-anchor="end" fill="#27e0a0" font-size="9.5">均 ${fmt(Math.round(o.mean))}</text>`:"";
  const labs=o.labels||[],dates=labs.length?`<text x="${pl}" y="135" fill="#6f86ab" font-size="9.5">${esc(String(labs[0]).slice(5))}</text>
    <text x="${320-pr}" y="135" text-anchor="end" fill="#6f86ab" font-size="9.5">${esc(String(labs[labs.length-1]).slice(5))}</text>`:"";
  return wSVG(`<defs><linearGradient id="${id}A" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="rgba(0,212,255,.42)"/><stop offset="1" stop-color="rgba(0,212,255,0)"/></linearGradient>
    <linearGradient id="${id}L" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2f80ed"/><stop offset="1" stop-color="#46e6ff"/></linearGradient></defs>
    ${wGrid(pl,pr,pt,pb,3,k=>o.fmtY?o.fmtY(max*k/3):Math.round(max*k/3))}
    <path class="a-fade" d="${area}" fill="url(#${id}A)"/>${lines}${dots}${mean}${dates}`);
}

/* 竖柱：峰值金柱 + 0 值灰柱，标签按密度抽样 */
function gBars(items,o={}){
  if(!items||!items.length)return gEmpty("暂无数据");
  const vals=items.map(x=>Number(x.value)||0),max=o.max||gMax(vals)*1.14,
        pl=32,pr=10,pt=12,pb=24,id=gId(),cw=(320-pl-pr)/items.length,pk=Math.max(0,...vals),
        firstPk=vals.indexOf(pk);
  let bars="",labels="";
  items.forEach((it,i)=>{
    const v=vals[i],bh=(140-pt-pb)*v/max,x=pl+cw*i+cw*.18,bw=cw*.64,y=140-pb-bh,
          hot=v>0&&v===pk&&i===firstPk&&o.hot!==false&&o.showPeak!==false;
    bars+=`<g title="${esc(it.tip||it.label||"")} · ${fmt(v)}"><rect class="a-bar" x="${x.toFixed(1)}" y="${y.toFixed(1)}"
      width="${bw.toFixed(1)}" height="${Math.max(bh,1).toFixed(1)}" rx="2"
      fill="${it.color||(hot?`url(#${id}H)`:`url(#${id}B)`)}"/>
      ${hot&&o.showPeak!==false?`<text class="a-fade" x="${(x+bw/2).toFixed(1)}" y="${(y-3).toFixed(1)}" text-anchor="middle" fill="#ffb547" font-size="10.5">${fmt(v)}</text>`:""}
      ${o.vals&&!(hot&&o.showPeak!==false)?`<text class="a-fade" x="${(x+bw/2).toFixed(1)}" y="${(y-3).toFixed(1)}" text-anchor="middle"
        fill="${it.vc||"#9cc3ee"}" font-size="9">${esc(o.fmtV?o.fmtV(v):fmt(v))}</text>`:""}</g>`;
    if(i%Math.max(1,Math.ceil(items.length/6))===0||i===items.length-1)
      labels+=`<text x="${(x+bw/2).toFixed(1)}" y="135" text-anchor="middle" fill="#6f86ab" font-size="9">${esc(gClip(it.label||"",6))}</text>`;
  });
  return wSVG(`<defs><linearGradient id="${id}B" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#46e6ff"/><stop offset="1" stop-color="#2f80ed"/></linearGradient>
    <linearGradient id="${id}H" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd479"/><stop offset="1" stop-color="#ff8a3d"/></linearGradient></defs>
    ${wGrid(pl,pr,pt,pb,3,k=>o.fmtY?o.fmtY(max*k/3):Math.round(max*k/3))}${bars}${labels}`);
}

/* 横向条：长标签截断 + title 可悬停看全文 */
function gHBars(items,o={}){
  const list=(items||[]).slice(0,8);
  if(!list.length)return gEmpty("暂无数据");
  const max=gMax(list.map(x=>x.value)),left=o.left||92,barW=320-left-42,top=5,id=gId(),
        rh=(140-top*2)/list.length;
  return wSVG(`<defs><linearGradient id="${id}B" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2f80ed"/><stop offset="1" stop-color="#46e6ff"/></linearGradient></defs>`+
    list.map((it,i)=>{
      const v=Number(it.value)||0,w=Math.max(2,barW*v/max),y=top+rh*i;
      return `<text x="${left-5}" y="${(y+rh/2+3).toFixed(1)}" text-anchor="end" fill="#a8c2e8" font-size="9.5"
        title="${esc(String(it.label||""))}">${esc(gClip(it.label,o.clip||11))}</text>
        <rect x="${left}" y="${(y+rh*.18).toFixed(1)}" width="${barW}" height="${(rh*.62).toFixed(1)}" rx="3" fill="rgba(255,255,255,.06)"/>
        <rect class="a-w" x="${left}" y="${(y+rh*.18).toFixed(1)}" width="${w.toFixed(1)}" height="${(rh*.62).toFixed(1)}" rx="3" fill="${it.color||`url(#${id}B)`}"/>
        <text class="a-fade" x="316" y="${(y+rh/2+3).toFixed(1)}" text-anchor="end" fill="#46e6ff" font-size="10" font-weight="700">${esc(o.fmt?String(o.fmt(v)):fmt(+v.toFixed(2)))}</text>`;
    }).join(""));
}

/* 环形分段：中心总数 + 右侧图例 */
function gRing(items,o={}){
  const vals=(items||[]).map(x=>Number(x.value)||0),total=vals.reduce((a,b)=>a+b,0);
  if(!total)return gEmpty("暂无样本");
  const cx=82,cy=70,r=48,C=2*Math.PI*r;let off=0,segs="";
  items.forEach((it,i)=>{
    const len=C*vals[i]/total;
    if(len<=0)return;
    segs+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${it.color||GPAL[i%GPAL.length]}"
      stroke-width="15" stroke-dasharray="${len.toFixed(1)} ${(C-len).toFixed(1)}"
      stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    off+=len;
  });
  const legend=items.slice(0,5).map((it,i)=>`<g><circle cx="158" cy="${(28+i*22).toFixed(1)}" r="4" fill="${it.color||GPAL[i%GPAL.length]}"/>
    <text x="168" y="${(32+i*22).toFixed(1)}" fill="#cfe4ff" font-size="10" title="${esc(String(it.label||""))}">${esc(gClip(it.label,9))}</text>
    <text x="312" y="${(32+i*22).toFixed(1)}" text-anchor="end" fill="#46e6ff" font-size="10.5" font-weight="700">${fmt(vals[i])}</text></g>`).join("");
  return wSVG(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="15"/>
    <g class="a-grow">${segs}</g>
    <text x="${cx}" y="${cy-2}" text-anchor="middle" fill="#fff" font-size="22" font-weight="800">${esc(o.center||fmt(total))}</text>
    <text x="${cx}" y="${cy+15}" text-anchor="middle" fill="#7f93b8" font-size="10">${esc(o.sub||"合计")}</text>${legend}`);
}

/* 漏斗：层宽按真实数值，逐层收窄 */
function gFunnel(steps,o={}){
  const list=(steps||[]).slice(0,5);
  if(!list.length)return gEmpty("暂无链路数据");
  const max=gMax(list.map(x=>x.value)),h=(140-16)/list.length;
  return wSVG(list.map((s,i)=>{
    const v=Number(s.value)||0,next=Number((list[i+1]||{}).value),
          w=Math.max(56,236*v/max),w2=Math.max(48,236*(Number.isFinite(next)?next:v*.82)/max),y=8+i*h;
    return `<polygon class="a-fade" points="${(160-w/2).toFixed(1)},${y.toFixed(1)} ${(160+w/2).toFixed(1)},${y.toFixed(1)}
      ${(160+w2/2).toFixed(1)},${(y+h-5).toFixed(1)} ${(160-w2/2).toFixed(1)},${(y+h-5).toFixed(1)}"
      fill="${GPAL[i%GPAL.length]}" opacity="${(0.85-i*.09).toFixed(2)}" stroke="rgba(255,255,255,.12)"/>
      <text x="160" y="${(y+h/2-1).toFixed(1)}" text-anchor="middle" fill="#04122b" font-size="11" font-weight="800">${esc(gClip(s.label,10))} ${fmt(v)}</text>`;
  }).join(""));
}

/* 散点 + 线性拟合 + 相关系数 */
function gScatter(points,o={}){
  const ps=(points||[]).filter(p=>Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y)))
    .map(p=>({x:Number(p.x),y:Number(p.y),label:p.label||""}));
  if(!ps.length)return gEmpty("暂无散点样本");
  const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),xmax=gMax(xs),ymax=gMax(ys),
        pl=34,pr=12,pt=12,pb=22,
        X=v=>pl+(320-pl-pr)*v/xmax,Y=v=>140-pb-(140-pt-pb)*v/ymax;
  const dots=ps.map(p=>`<circle class="a-fade" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.2" fill="#46e6ff" opacity=".82"
    title="${esc(p.label)} · ${fmt(p.x)} / ${fmt(p.y)}"/>`).join("");
  const r=corr(xs,ys),mx=xs.reduce((a,b)=>a+b,0)/xs.length,my=ys.reduce((a,b)=>a+b,0)/ys.length;
  let vx=0;ps.forEach(p=>{vx+=(p.x-mx)*(p.x-mx);});
  const reg=vx>0?(p=>{const b=ps.reduce((a,q)=>a+(q.x-mx)*(q.y-my),0)/vx,aa=my-b*mx;
    return `<line class="a-fade" x1="${X(0).toFixed(1)}" y1="${Y(aa).toFixed(1)}" x2="${X(xmax).toFixed(1)}" y2="${Y(aa+b*xmax).toFixed(1)}" stroke="#ffb547" stroke-width="1.6" stroke-dasharray="5 4"/>`;})():"";
  return wSVG(`${wGrid(pl,pr,pt,pb,3,k=>Math.round(ymax*k/3))}${reg}${dots}
    <text x="${320-pr}" y="${pt+10}" text-anchor="end" fill="${r==null?"#7f93b8":"#27e0a0"}" font-size="11" font-weight="700">r = ${r==null?"—":r}</text>
    <text x="${pl}" y="135" fill="#6f86ab" font-size="9">${esc(o.xLabel||"X")}</text>
    <text x="${320-pr}" y="135" text-anchor="end" fill="#6f86ab" font-size="9">${esc(o.yLabel||"Y")}</text>`);
}

/* 半环仪表：0~100 归一 */
function gGauge(v,o={}){
  const p=Math.max(0,Math.min(100,Number(v)||0)),cx=160,cy=112,r=80,C=Math.PI*r,id=gId(),to=C*(1-p/100);
  return wSVG(`<defs><linearGradient id="${id}G" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2f80ed"/><stop offset=".6" stop-color="#46e6ff"/><stop offset="1" stop-color="#27e0a0"/></linearGradient></defs>
    <path d="M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="17" stroke-linecap="round"/>
    <path class="a-gauge" style="--len:${C.toFixed(1)};--to:${to.toFixed(1)}"
      d="M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}" fill="none" stroke="url(#${id}G)"
      stroke-width="17" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)} ${C.toFixed(1)}"/>
    <text x="${cx}" y="${cy-16}" text-anchor="middle" fill="#fff" font-size="30" font-weight="800">${p.toFixed(0)}<tspan font-size="14" fill="#46e6ff">%</tspan></text>
    <text x="${cx}" y="${cy+3}" text-anchor="middle" fill="#7f93b8" font-size="10.5">${esc(o.label||"")}</text>
    <text x="${cx-r}" y="${cy+18}" fill="#6f86ab" font-size="9">0</text>
    <text x="${cx+r}" y="${cy+18}" text-anchor="end" fill="#6f86ab" font-size="9">100</text>`);
}

/* 日粒度热力：5 列，色深=当日值 */
function gHeatDays(days,key,o={}){
  const vals=(days||[]).map(d=>Number(d[key])||0);
  if(!vals.length)return gEmpty("暂无日粒度");
  const max=gMax(vals),cols=5,cw=57,ch=38,gx=4,gy=4;
  return wSVG(days.map((d,i)=>{
    const v=vals[i],x=8+(i%cols)*(cw+gx),y=8+Math.floor(i/cols)*(ch+gy),a=.1+.75*v/max;
    return `<g title="${esc(d.date||"")} · ${fmt(v)}"><rect class="a-fade" x="${x}" y="${y}" width="${cw}" height="${ch}" rx="5"
      fill="rgba(0,212,255,${a.toFixed(2)})" stroke="rgba(64,158,255,.25)"/>
      <text x="${x+5}" y="${y+14}" fill="#8fa8c8" font-size="9">${esc(String(d.date||"").slice(5))}</text>
      <text x="${x+5}" y="${y+29}" fill="#eaf4ff" font-size="12" font-weight="700">${fmt(v)}</text></g>`;
  }).join(""));
}

/* 结构堆叠条 + 图例 */
function gStack(items,o={}){
  const vals=(items||[]).map(x=>Number(x.value)||0),total=vals.reduce((a,b)=>a+b,0);
  if(!total)return gEmpty("暂无结构数据");
  let x=12,segs="";
  items.forEach((it,i)=>{
    const w=296*vals[i]/total;
    segs+=`<rect class="a-fade" x="${x.toFixed(1)}" y="34" width="${Math.max(w,0).toFixed(1)}" height="30" rx="3" fill="${it.color||GPAL[i%GPAL.length]}" opacity=".88"/>`;
    if(w>34)segs+=`<text class="a-fade" x="${(x+w/2).toFixed(1)}" y="53" text-anchor="middle" fill="#04122b" font-size="10" font-weight="800">${((vals[i]/total)*100).toFixed(0)}%</text>`;
    x+=w;
  });
  const legend=items.slice(0,6).map((it,i)=>`<g><circle cx="${16+(i%3)*100}" cy="${88+Math.floor(i/3)*22}" r="4" fill="${it.color||GPAL[i%GPAL.length]}"/>
    <text x="${24+(i%3)*100}" y="${92+Math.floor(i/3)*22}" fill="#cfe4ff" font-size="9.5" title="${esc(String(it.label||""))}">${esc(gClip(it.label,7))}</text>
    <text x="${104+(i%3)*100}" y="${92+Math.floor(i/3)*22}" text-anchor="end" fill="#46e6ff" font-size="9.5">${fmt(vals[i])}</text></g>`).join("");
  return wSVG(segs+legend);
}

/* 第 09 卡（窄屏补位）：数据链路健康，用 HTML 条形 */
function gHealth(dh){
  const c=(dh&&dh.counts)||{};
  const rows=[["文章台账",c.articles],["特征台账",c.features],["反馈行",c.feedback],
    ["快照明细",c.cacheArticles],["策略样本",c.samples],["版本历史",c.history]];
  const max=gMax(rows.map(r=>r[1]));
  return `<div class="hbars">${rows.map(([k,v])=>`<div class="hbar">
    <span class="hn">${esc(k)}</span><span class="ht"><i data-w="${(100*(Number(v)||0)/max).toFixed(1)}"></i></span>
    <span class="hv">${fmt(v||0)}</span></div>`).join("")}</div>`;
}

/* 01 累计字数：面积 + 描边 + 末点脉冲 */
function wCumulative(tl){
  const pl=36,pr=12,pt=12,pb=24;let acc=0;
  const pts=tl.map(d=>(acc+=Number(d.words)||0));
  const max=Math.max(1,acc)*1.06;
  const X=i=>pl+(320-pl-pr)*i/Math.max(1,tl.length-1);
  const Y=v=>140-pb-(140-pt-pb)*v/max;
  const line=pts.map((v,i)=>`${i?"L":"M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  const area=`${line} L${X(pts.length-1).toFixed(1)} ${140-pb} L${pl} ${140-pb} Z`;
  const grid=wGrid(pl,pr,pt,pb,4,k=>`${(max*k/4/1000).toFixed(0)}k`);
  const dots=pts.map((v,i)=>`<circle class="a-fade" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="1.7" fill="#9ceaff"/>`).join("");
  const last=pts.length-1;
  return wSVG(`<defs><linearGradient id="gCum" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="rgba(0,212,255,.45)"/><stop offset="1" stop-color="rgba(0,212,255,0)"/></linearGradient>
      <linearGradient id="gCumL" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2f80ed"/><stop offset="1" stop-color="#46e6ff"/></linearGradient></defs>
    ${grid}<path class="a-fade" d="${area}" fill="url(#gCum)"/>
    <path class="a-draw" style="--len:1200;stroke-linecap:round" d="${line}" fill="none" stroke="url(#gCumL)"
      stroke-width="2.4" filter="drop-shadow(0 0 6px rgba(0,212,255,.8))"/>${dots}
    <circle class="a-blink" cx="${X(last).toFixed(1)}" cy="${Y(pts[last]).toFixed(1)}" r="6" fill="#46e6ff" opacity=".32"/>
    <circle cx="${X(last).toFixed(1)}" cy="${Y(pts[last]).toFixed(1)}" r="2.8" fill="#fff"/>
    <text x="${pl}" y="135" fill="#6f86ab" font-size="9.5">${esc(String((tl[0]||{}).date||"").slice(5))}</text>
    <text x="${320-pr}" y="135" text-anchor="end" fill="#6f86ab" font-size="9.5">${esc(String((tl[last]||{}).date||"").slice(5))}</text>`);
}

/* 02 每日字数：波动柱 + 峰值高亮 + 均值线 */
function wDaily(tl){
  const pl=30,pr=8,pt=12,pb=24;
  const vals=tl.map(d=>Number(d.words)||0),max=Math.max(1,...vals)*1.14;
  const mean=vals.reduce((a,b)=>a+b,0)/Math.max(1,vals.length),pk=Math.max(0,...vals);
  const cw=(320-pl-pr)/Math.max(1,tl.length);
  let bars="",labels="";
  tl.forEach((d,i)=>{
    const v=vals[i],bh=(140-pt-pb)*v/max,x=pl+cw*i+cw*.18,bw=cw*.64,y=140-pb-bh,hot=v>0&&v===pk;
    bars+=`<g title="${esc(d.date)} · ${fmt(v)} 字 · ${d.count} 篇">
      <rect class="a-bar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(bh,1).toFixed(1)}" rx="2"
        fill="${hot?"url(#gHot)":(v?"url(#gBarW)":"rgba(127,147,184,.26)")}"
        ${hot?'filter="drop-shadow(0 0 7px rgba(255,181,71,.8))"':""}/>
      ${hot?`<text class="a-fade" x="${(x+bw/2).toFixed(1)}" y="${(y-3).toFixed(1)}" text-anchor="middle" fill="#ffb547" font-size="10.5">${v}</text>`:""}</g>`;
    if(i%3===0||i===tl.length-1)labels+=`<text x="${(x+bw/2).toFixed(1)}" y="135" text-anchor="middle" fill="#6f86ab" font-size="9">${esc(String(d.date).slice(5))}</text>`;
  });
  const my=140-pb-(140-pt-pb)*mean/max;
  return wSVG(`<defs><linearGradient id="gBarW" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#46e6ff"/><stop offset="1" stop-color="#2f80ed"/></linearGradient>
      <linearGradient id="gHot" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd479"/><stop offset="1" stop-color="#ff8a3d"/></linearGradient></defs>
    ${wGrid(pl,pr,pt,pb,3,k=>Math.round(max*k/3))}${bars}
    <line x1="${pl}" y1="${my.toFixed(1)}" x2="${320-pr}" y2="${my.toFixed(1)}" stroke="#27e0a0" stroke-width="1" stroke-dasharray="4 4" opacity=".8"/>
    <text x="${320-pr}" y="${(my-3).toFixed(1)}" text-anchor="end" fill="#27e0a0" font-size="9.5">均 ${Math.round(mean)}</text>${labels}`);
}

/* 03 资产完成度：四层同心环 + 图例条 */
function wRings(L,arts){
  const n=Math.max(1,arts.length);
  const M=[["字数达标",arts.filter(a=>(Number(a.words)||0)>=1200).length/n,"#00d4ff"],
    ["含代码",arts.filter(a=>(Number(a.codeBlocks)||0)>0).length/n,"#2f80ed"],
    ["有封面",arts.filter(a=>a.hasCover).length/n,"#27e0a0"],
    ["已建草稿",arts.filter(a=>a.hasDraft).length/n,"#a97bff"]];
  const cx=76,cy=70;let s="";
  M.forEach((m,i)=>{
    const r=56-i*13,C=2*Math.PI*r,len=C*Math.min(1,Math.max(0,m[1]));
    s+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="8"/>
      <circle class="a-ring" style="--len:${len.toFixed(1)}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${m[2]}"
        stroke-width="8" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${C.toFixed(1)}"
        transform="rotate(-90 ${cx} ${cy})" filter="drop-shadow(0 0 5px ${m[2]})"/>`;
  });
  s+=`<text x="${cx}" y="${cy+2}" text-anchor="middle" fill="#fff" font-size="23" font-weight="800">${L.total||0}</text>
    <text x="${cx}" y="${cy+15}" text-anchor="middle" fill="#7f93b8" font-size="10">篇资产</text>`;
  M.forEach((m,i)=>{
    const x=162,y=30+i*27;
    s+=`<g title="${m[0]} ${(m[1]*100).toFixed(0)}%"><circle cx="${x}" cy="${y-3}" r="4" fill="${m[2]}"/>
      <text x="${x+10}" y="${y}" fill="#bcd2f2" font-size="11.5">${m[0]}</text>
      <text x="310" y="${y}" text-anchor="end" fill="${m[2]}" font-size="12.5" font-weight="800">${(m[1]*100).toFixed(0)}%</text>
      <rect x="${x+10}" y="${y+5}" width="138" height="4" rx="2" fill="rgba(255,255,255,.08)"/>
      <rect class="a-w" x="${x+10}" y="${y+5}" width="${(138*Math.min(1,m[1])).toFixed(1)}" height="4" rx="2" fill="${m[2]}"/></g>`;
  });
  return wSVG(s);
}

/* 04 内容结构雷达：近 14 日 vs 全期均值 */
function wRadar(L,arts,tl){
  const start=tl.length?tl[0].date:"",recent=arts.filter(a=>String(a.date||"")>=start);
  const D=[["篇幅",a=>a.words,1800],["代码",a=>a.codeBlocks,8],["标签",a=>(a.tags||[]).length,8],
           ["封面",a=>a.hasCover?1:0,1],["草稿",a=>a.hasDraft?1:0,1]];
  const val=(set,f,cap)=>set.length?Math.min(1,(set.reduce((s,a)=>s+(Number(f(a))||0),0)/set.length)/cap):0;
  const A=D.map(d=>val(arts,d[1],d[2])),B=D.map(d=>val(recent,d[1],d[2]));
  const cx=112,cy=72,R=48,N=5;
  const pt=(i,r)=>{const a=-Math.PI/2+i*2*Math.PI/N;return [cx+Math.cos(a)*r,cy+Math.sin(a)*r];};
  const poly=v=>v.map((x,i)=>pt(i,R*Math.max(.06,x)).map(q=>q.toFixed(1)).join(",")).join(" ");
  let g="";
  for(let k=1;k<=4;k++)g+=`<polygon points="${D.map((_,i)=>pt(i,R*k/4).map(q=>q.toFixed(1)).join(",")).join(" ")}"
    fill="none" stroke="rgba(64,158,255,.18)" stroke-width="1"/>`;
  D.forEach((d,i)=>{
    const [x,y]=pt(i,R),[lx,ly]=pt(i,R+15);
    g+=`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(64,158,255,.18)"/>
      <text x="${lx.toFixed(1)}" y="${(ly+3).toFixed(1)}" text-anchor="middle" fill="#8fa8c8" font-size="10.5">${d[0]}</text>`;
  });
  g+=`<polygon class="a-fade" points="${poly(A)}" fill="rgba(169,123,255,.18)" stroke="#a97bff" stroke-width="1.8"/>
    <polygon class="a-fade" points="${poly(B)}" fill="rgba(0,212,255,.22)" stroke="#46e6ff" stroke-width="2"/>`+
    B.map((v,i)=>{const [x,y]=pt(i,R*Math.max(.06,v));
      return `<circle class="a-fade" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="#fff"/>`;}).join("");
  const legend=[["全期均值","#a97bff"],["近 14 日","#46e6ff"]].map((x,i)=>
    `<circle cx="228" cy="${52+i*20}" r="4" fill="${x[1]}"/><text x="238" y="${55+i*20}" fill="#bcd2f2" font-size="11">${x[0]}</text>`).join("");
  return wSVG(g+legend+`<text x="224" y="98" fill="#7f93b8" font-size="10">按上限归一</text>
    <text x="224" y="111" fill="#7f93b8" font-size="10">样本 ${recent.length}/${arts.length} 篇</text>`);
}

/* 05 四支柱南丁格尔玫瑰图 */
function wRose(L){
  const ps=L.pillars||[],cols=["#00d4ff","#2f80ed","#a97bff","#27e0a0"];
  const max=Math.max(1,...ps.map(p=>Number(p.count)||0)),cx=106,cy=70;
  let s="";
  ps.forEach((p,i)=>{
    const a0=-Math.PI/2+i*2*Math.PI/ps.length+.035,a1=-Math.PI/2+(i+1)*2*Math.PI/ps.length-.035;
    const r=26+50*Math.sqrt((Number(p.count)||0)/max);
    const p0=[cx+Math.cos(a0)*r,cy+Math.sin(a0)*r],p1=[cx+Math.cos(a1)*r,cy+Math.sin(a1)*r];
    s+=`<g class="a-grow" title="${esc(p.name)} · ${p.count} 篇"><path d="M${cx} ${cy} L${p0[0].toFixed(1)} ${p0[1].toFixed(1)}
      A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Z"
      fill="${cols[i%4]}" opacity=".74" stroke="${cols[i%4]}" stroke-width="1.2"/></g>`;
    const mid=(a0+a1)/2,lr=r*.6;
    s+=`<text class="a-fade" x="${(cx+Math.cos(mid)*lr).toFixed(1)}" y="${(cy+Math.sin(mid)*lr+4).toFixed(1)}"
      text-anchor="middle" fill="#04122b" font-size="13.5" font-weight="800">${p.count}</text>`;
  });
  s+=`<circle cx="${cx}" cy="${cy}" r="17" fill="#0a1a35" stroke="rgba(0,212,255,.55)"/>
    <text x="${cx}" y="${cy+4}" text-anchor="middle" fill="#fff" font-size="12.5" font-weight="800">${L.total||0}</text>`;
  ps.forEach((p,i)=>{
    const y=26+i*27;
    s+=`<g title="${esc(p.name)}"><rect x="202" y="${y-8}" width="8" height="8" rx="2" fill="${cols[i%4]}"/>
      <text x="215" y="${y}" fill="#bcd2f2" font-size="10.5">${esc(String(p.name).split("（")[0].slice(0,8))}</text>
      <text x="310" y="${y}" text-anchor="end" fill="${cols[i%4]}" font-size="12" font-weight="800">${p.count}</text></g>`;
  });
  return wSVG(s);
}

/* 06 标签热度 TOP6 */
function wTags(L){
  const tags=(L.tags||[]).slice(0,6),max=Math.max(1,...tags.map(t=>Number(t.count)||0));
  return `<div class="hbars">`+tags.map(t=>`<div class="hbar" title="${esc(t.name)} · ${t.count} 篇">
    <span class="hn">${esc(t.name)}</span><div class="ht"><i data-w="${((Number(t.count)||0)/max*100).toFixed(1)}"></i></div>
    <span class="hv">${t.count}</span></div>`).join("")+`</div>`;
}

/* 07 14 日产出热力日历 */
function wHeat(tl,L){
  const byDate={};(L.articles||[]).forEach(a=>{const d=String(a.date||"");(byDate[d]||(byDate[d]=[])).push(a);});
  const max=Math.max(1,...tl.map(d=>Number(d.words)||0));
  const cols=["#1b3358","#1c5a86","#0e8fae","#00d4ff","#46e6ff"];
  const x0=27,y0=16,gw=36,gh=42,gap=4;
  let s="";
  tl.forEach((d,i)=>{
    const col=i%7,row=Math.floor(i/7),x=x0+col*(gw+gap),y=y0+row*(gh+gap);
    const v=Number(d.words)||0,k=v?Math.min(4,1+Math.floor(v/max*3.99)):0;
    const names=(byDate[d.date]||[]).map(a=>a.title||"").join(" / ");
    s+=`<g title="${esc(d.date)} · ${v?fmt(v)+" 字 / "+d.count+" 篇":"断更 / 未产出"}&#10;${esc(names)}">
      <rect class="a-grow" x="${x}" y="${y}" width="${gw}" height="${gh}" rx="6"
        fill="${v?cols[k]:"rgba(127,147,184,.10)"}" stroke="${v?"rgba(0,212,255,.45)":"rgba(127,147,184,.24)"}"
        ${k>=3?'filter="drop-shadow(0 0 7px rgba(0,212,255,.55))"':""}/>
      <text x="${x+gw/2}" y="${y+17}" text-anchor="middle" fill="${v?"#eaf8ff":"#5f7396"}" font-size="10.5" font-weight="700">${esc(String(d.date).slice(5))}</text>
      <text x="${x+gw/2}" y="${y+32}" text-anchor="middle" fill="${v?"#9ceaff":"#5f7396"}" font-size="10.5">${v?d.count+" 篇":"—"}</text></g>`;
  });
  cols.forEach((c,i)=>{s+=`<rect x="${x0+i*20}" y="120" width="16" height="7" rx="2" fill="${c}"/>`;});
  s+=`<text x="${x0+104}" y="127" fill="#7f93b8" font-size="10">字数越高越亮 · 灰格为断更</text>`;
  return wSVG(s);
}

/* 08 文章篇幅分布直方图 + 均值线 */
function wHist(arts){
  const step=200,bins=9,b=new Array(bins).fill(0);
  arts.forEach(a=>{const w=Number(a.words)||0;b[Math.min(bins-1,Math.floor(w/step))]++;});
  const max=Math.max(1,...b),pl=26,pr=10,pt=12,pb=30,cw=(320-pl-pr)/bins;
  const vals=arts.map(a=>Number(a.words)||0).filter(v=>v>0).sort((x,y)=>x-y);
  const mean=vals.length?vals.reduce((s,v)=>s+v,0)/vals.length:0;
  const meanX=pl+(320-pl-pr)*Math.min(mean,step*bins)/(step*bins);
  let bars="",labels="";
  b.forEach((n,i)=>{
    const bh=(140-pt-pb)*n/max,x=pl+cw*i+cw*.16,bw=cw*.68,y=140-pb-bh;
    bars+=`<g title="${i*step}–${(i+1)*step} 字 · ${n} 篇">
      <rect class="a-bar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(bh,1).toFixed(1)}" rx="2"
        fill="${n?"url(#gHist)":"rgba(127,147,184,.22)"}"/>
      ${n?`<text class="a-fade" x="${(x+bw/2).toFixed(1)}" y="${(y-3).toFixed(1)}" text-anchor="middle" fill="#9ceaff" font-size="9.5">${n}</text>`:""}</g>`;
    if(i%2===0)labels+=`<text x="${(x+bw/2).toFixed(1)}" y="135" text-anchor="middle" fill="#6f86ab" font-size="9">${i*step}</text>`;
  });
  return wSVG(`<defs><linearGradient id="gHist" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#a97bff"/><stop offset="1" stop-color="#2f80ed"/></linearGradient></defs>
    ${wGrid(pl,pr,pt,pb,2,k=>Math.round(max*k/2))}${bars}${labels}
    <line class="a-fade" x1="${meanX.toFixed(1)}" y1="${pt}" x2="${meanX.toFixed(1)}" y2="${140-pb}" stroke="#27e0a0" stroke-width="1.4" stroke-dasharray="4 3"/>
    <text class="a-fade" x="${(meanX+3).toFixed(1)}" y="${pt+8}" fill="#27e0a0" font-size="9.5">均 ${(mean/1000).toFixed(2)}k</text>`);
}

/* 09 周动能对比：前 7 日 vs 近 7 日，窄屏 3 列时补最后一格 */
function wMomentum(tl){
  const a=tl.slice(0,7),b=tl.slice(7);
  const S=(arr,f)=>arr.reduce((s,d)=>s+(Number(f(d))||0),0);
  const rows=[["产出字数",S(a,d=>d.words),S(b,d=>d.words)],
    ["发文篇数",S(a,d=>d.count),S(b,d=>d.count)],
    ["单篇篇幅",Math.round(S(a,d=>d.words)/Math.max(1,S(a,d=>d.count))),
      Math.round(S(b,d=>d.words)/Math.max(1,S(b,d=>d.count)))]];
  const max=Math.max(1,...rows.flatMap(r=>[r[1],r[2]]));
  return `<div class="mom">`+rows.map(r=>{
    const p=(r[2]-r[1])/Math.max(1,r[1])*100;
    return `<div class="mrow"><span class="ml">${r[0]}</span>
      <div class="mb"><i class="old" data-w="${(r[1]/max*100).toFixed(1)}"></i>
        <i class="new" data-w="${(r[2]/max*100).toFixed(1)}"></i></div>
      <b style="color:${p>=0?'var(--ok)':'var(--danger)'}">${p>=0?"+":""}${p.toFixed(0)}%</b></div>`;
  }).join("")+`<div class="mfoot"><span><i style="background:rgba(127,147,184,.5)"></i>前 7 日</span>
    <span><i style="background:linear-gradient(90deg,#2f80ed,#46e6ff)"></i>近 7 日</span>
    <span>右侧为环比</span></div></div>`;
}


/* ===== 结构化图元构造器：替代原来返回 SVG 字符串的各图元调用。
   wallSpec 输出 {kind, props}，由 ChartWidget 分发到真实 Vue SFC。 ===== */
const CH:Record<string,(...a:any[])=>any> = {
  gLine:(series,o)=>({kind:'line',props:{series,opts:o}}),
  gBars:(items,o)=>({kind:'bars',props:{items,opts:o}}),
  gHBars:(items,o)=>({kind:'hbars',props:{items,opts:o}}),
  gRing:(items,o)=>({kind:'ring',props:{items,opts:o}}),
  gFunnel:(steps,o)=>({kind:'funnel',props:{steps,opts:o}}),
  gScatter:(points,o)=>({kind:'scatter',props:{points,opts:o}}),
  gGauge:(v,o)=>({kind:'gauge',props:{value:v,opts:o}}),
  gHeatDays:(days,key,o)=>({kind:'heatdays',props:{days,dataKey:key,opts:o}}),
  gStack:(items,o)=>({kind:'stack',props:{items,opts:o}}),
  gHealth:(dh)=>({kind:'health',props:{dh}}),
  wCumulative:(tl)=>({kind:'wcumulative',props:{tl}}),
  wDaily:(tl)=>({kind:'wdaily',props:{tl}}),
  wRings:(L,arts)=>({kind:'wrings',props:{L,arts}}),
  wRadar:(L,arts,tl)=>({kind:'wradar',props:{L,arts,tl}}),
  wRose:(L)=>({kind:'wrose',props:{L}}),
  wTags:(L)=>({kind:'wtags',props:{L}}),
  wHeat:(tl,L)=>({kind:'wheat',props:{tl,L}}),
  wHist:(arts)=>({kind:'whist',props:{arts}}),
  wMomentum:(tl)=>({kind:'wmomentum',props:{tl}})
};

/* 统一绘制：标题栏（含统计 KV 与运维入口）+ 图表墙（宽屏 4×2 / 窄屏 3×3）；不再显示 STEP 条 */
function paintWall(spec){
  wallState.spec = spec;   // 结构化描述直接进响应式状态，组件负责渲染与动画
}

/* 其余四个视图的图表墙配置：全部由 /api/* 真实数据现算，不编造序列 */
function wallSpec(v){
  const S=stats||{},R=S.remoteSummary||{},dd=S.daily||[],sarts=S.articles||[],P=S.profile||{},
        st=strategy||{},own=st.own||{},ext=st.external||{},pr=st.pairing||{},hyps=st.hypotheses||[],
        hist=(st.history||[]).slice().reverse(),samples=strategySamples||[],
        am=(st.attribution||{}).matrix||[],asum=(st.attribution||{}).summary||{},
        eff=st.effectiveness||{},dh=dataHealth||{},M=derive();
  const C=(no,t,val,chart,foot)=>[no,t,val,chart,foot];
  const wObj=m=>Object.entries(m||{}).map(([k,x],i)=>({label:k,value:Number(x)||0,color:GPAL[i%GPAL.length]}));
  const hCard=C("09","数据链路健康",`${fmt((dh.counts||{}).articles||0)} 篇`,CH.gHealth(dh),"各台账条数 · 条形长度为相对值");
  const vlab=h=>String(h.version||"").slice(4,6)+"-"+String(h.version||"").slice(6,8);
  const real=samples.filter(s=>!/^backfill/i.test(String(s.strategyVersion||""))).length;
  const srcRing=()=>CH.gRing([{label:"真实实验",value:real,color:"#27e0a0"},
    {label:"历史回填",value:samples.length-real,color:"#8fa8c8"}],{center:fmt(samples.length),sub:"样本"});

  if(v==="content"){
    const CD=S.contentDiagnosis||{},gs=CD.groups||[],
          byKind=k=>gs.find(g=>g.kind===k)||{kind:k,n:0,readAvg:0,readMedian:0,recommendPct:0,sharePct:0,favPct:0,top:[]};
      const arch=byKind("架构封装",gs),fix=byKind("排错复盘"),ai=byKind("AI 工程"),lang=byKind("语言框架",gs);
      const kinds=[arch,fix,ai,lang];
      const KC=["#3ec6ff","#ffb547","#9a7bff","#4fd6a0"];
      const readBars=()=>CH.gBars(kinds.map((g,i)=>({label:g.kind,value:g.readAvg,color:KC[i],
        tip:`${g.kind} · ${g.n} 篇 · 中位 ${g.readMedian}`})),{vals:true,showPeak:false,fmtV:k=>fmt(k)});
      const medBars=()=>CH.gBars(kinds.map((g,i)=>({label:g.kind,value:g.readMedian,color:KC[i],
        tip:`${g.kind} · 中位阅读 ${g.readMedian}`})),{vals:true,showPeak:false,fmtV:k=>fmt(k)});
      const recBars=()=>CH.gBars(kinds.map((g,i)=>({label:g.kind,value:g.recommendPct,color:KC[i],
        tip:`${g.kind} · 推荐流量占阅读 ${g.recommendPct}%`})),{vals:true,showPeak:false,max:100,fmtY:k=>Math.round(k)+"%",fmtV:k=>Math.round(k)+"%"});
      const stickyBars=()=>CH.gBars(kinds.flatMap((g,i)=>[
        {label:g.kind+"·分享",value:g.sharePct,color:KC[i],tip:`${g.kind} 分享率 ${g.sharePct}%`},
        {label:g.kind+"·收藏",value:g.favPct,color:KC[i],tip:`${g.kind} 收藏率 ${g.favPct}%`}]),
        {vals:true,showPeak:false,max:20,fmtY:k=>Math.round(k)+"%",fmtV:k=>Math.round(k)+"%"});
      const nBars=()=>CH.gBars(kinds.map((g,i)=>({label:g.kind,value:g.n,color:KC[i],tip:`${g.kind} · ${g.n} 篇已配对`})),
        {vals:true,showPeak:false,fmtV:k=>fmt(k)+" 篇"});
      const topRows=()=>CH.gHBars([arch,fix,ai,lang].flatMap(g=>(g.top||[]).slice(0,2).map(x=>({
        label:g.kind+" · "+gClip(x.title,8),value:x.read,color:KC[kinds.indexOf(g)]}))),{clip:15});
      const ratioRing=()=>CH.gRing([
        {label:"架构封装 60%",value:3,color:KC[0]},{label:"AI 工程 20%",value:1,color:KC[2]},
        {label:"排错/语言 20%",value:1,color:KC[3]}],{sub:"每 5 篇"});
      const rulesCard=()=>({kind:'text',props:{lines:[
        {x:10,y:22,text:'素材三档（任选其一）',color:'#46e6ff',size:10.5,bold:true},
        {x:10,y:42,text:'A 现成项目 · B 现写最小 demo · C 源码复刻'},
        {x:10,y:64,text:'标题公式：技术对象 + 可交付产物',color:'#46e6ff',size:10.5,bold:true},
        {x:10,y:84,text:'✓ Vue3 组合式函数：把请求层封装成状态机',color:'#8fa8c8'},
        {x:10,y:102,text:'✓ 零依赖 mDNS：架构设计与取舍',color:'#8fa8c8'},
        {x:10,y:124,text:'✗ 生僻产品名打头 / 纯问句悬念',color:'#ff9a8a'},
        {x:10,y:141,text:'✗ 夸张词 / 5 招 6 步堆砌',color:'#ff9a8a'}]}});
      return {title:"内容诊断 · 选题与标题决策",
        sub:`${CD.total||0} 篇已配对文章 · 四类内容表现由真实台账现算，非显著性结论`,
        kv:[["架构封装",`${arch.n} 篇`],["AI 工程",`${ai.n} 篇`],["排错",`${fix.n} 篇`],
          ["语言框架",`${lang.n} 篇`],["总阅读",fmt(R.read||0)]],
        cards:[
          C("01","阅读均值对比",`架构 ${fmt(arch.readAvg)}`,readBars(),"均阅读 · 样本小的类被极值拉偏，看中位数更稳"),
          C("02","阅读中位数",`架构 ${fmt(arch.readMedian)}`,medBars(),"中位数抗极值 · 更接近典型表现"),
          C("03","推荐流量占比",`架构 ${arch.recommendPct}%`,recBars(),"推荐阅读/总阅读 · 爆款主要靠推荐放量"),
          C("04","分享率 × 收藏率","黏性",stickyBars(),"分享看传播、收藏看复用 · AI 篇分享率不低"),
          C("05","已配对篇数",`${CD.total||0} 篇`,nBars(),"当前样本分布 · 排错与语言类偏少"),
          C("06","TOP 文章",`${fmt(Math.max(0,...gs.map(g=>g.readMax||0)))} 阅读`,topRows(),"每类前 2 篇 · 悬停看标题"),
          C("07","目标配比",`60/20/20`,ratioRing(),"主线内轮转 · 支柱 A/B/(C+D) 的目标分布"),
          C("08","选题与标题规则",`可抄走`,rulesCard(),"素材三档任选一 · 标题有吸引力但不标题党"),
        ]};
  }

  if(v==="reach"){
    const G=S.growthSnapshots||{},gs=G.growth||[],gc=G.coverage||{};
    const growthCard=()=>{
      if(!gs.length)return C("09","发后增速",'—',{kind:'text',props:{lines:[
        {x:10,y:30,text:'样本不足',color:'#46e6ff',size:11,bold:true},
        {x:10,y:52,text:'需对同一篇同时采集到 24h 与 72h 两桶快照',color:'#8fa8c8',size:10},
        {x:10,y:72,text:'在文章管理页拉单篇明细即可累积',color:'#8fa8c8',size:10},
        {x:10,y:100,text:`当前覆盖：24h ${fmt(gc['24h']||0)} / 72h ${fmt(gc['72h']||0)} / 7d ${fmt(gc['7d']||0)}`,
          color:'#7f93b8',size:9.5}]}},'同篇两桶具备后自动计算 · 不伪造 0');
      return C("09","发后增速",`${gs.length} 篇`,CH.gHBars(gs.map(g=>({
        label:String(g.title||'').slice(0,10),value:Number(g.pct)||0,
        tip:`${g.title} · 24h ${fmt(g.read24h)} → 72h ${fmt(g.read72h)}（+${fmt(g.delta)}）`})),
        {clip:16,fmtV:k=>(k>0?'+':'')+Number(k).toFixed(1)+'%'}),
        '72h 相对 24h 阅读增幅 TOP5 · 悬停看绝对值');
    };
    const read=dd.map(d=>Number(d.read)||0),
          inter=dd.map(d=>(Number(d.share)||0)+(Number(d.fav)||0)+(Number(d.like)||0)),
          ch=Object.entries(P.channels||{}).map(([k,x],i)=>({label:k,value:Number(x)||0,color:GPAL[i%GPAL.length]})),
          top=((R.top||[]).length?R.top:sarts).slice(0,8).map(a=>({label:a.title||"",value:Number(a.read)||0})),
          pm=P.metrics||{},
          sc=sarts.map(a=>({x:Number(a.read)||0,y:Number(a.share)||0,label:a.title||""})),
          r=corr(sarts.map(a=>Number(a.read)||0),sarts.map(a=>Number(a.share)||0));
    return {title:"传播表现 · 效果图谱",sub:`${dd.length} 天日粒度 / ${sarts.length} 条明细 / 总表与单篇明细两个口径互不覆盖`,
      kv:[["日粒度",`${dd.length} 天`],["总阅读",fmt(R.read)],["篇均",fmt(R.avgRead)],
        ["TOP1",fmt((top[0]||{}).value)],["画像覆盖",`${fmt(P.covered||0)}/${fmt(P.total||0)}`]],
      cards:[
        C("01","每日阅读趋势",`峰 ${fmt(Math.max(0,...read))}`,CH.gLine([{vals:read}],{labels:dd.map(d=>d.date),
          mean:read.reduce((a,b)=>a+b,0)/Math.max(1,read.length)}),"面积=当日阅读 · 绿线为日均"),
        C("02","互动构成",`${fmt(sumBy(inter,x=>x))} 次`,CH.gStack([
          {label:"分享",value:Number(R.share)||0,color:GPAL[0]},{label:"收藏",value:Number(R.fav)||0,color:GPAL[2]},
          {label:"在看",value:Number(R.like)||0,color:GPAL[3]}]),"分享 / 收藏 / 在看 的占比 · 不含阅读"),
        C("03","每日互动合计",`${dd.length} 天`,CH.gBars(dd.map((d,i)=>({label:String(d.date||"").slice(5),value:inter[i]}))),"柱高=当日分享+收藏+在看 · 金柱为峰值"),
        C("04","渠道来源结构",`${ch.length} 类`,CH.gRing(ch,{sub:"阅读人数"}),"单篇明细按阅读人数加权 · 悬停看渠道"),
        C("05","文章阅读 TOP8",`${fmt(top.length)} 篇`,CH.gHBars(top,{clip:12}),"标题截断显示 · 鼠标悬停看完整标题"),
        C("06","阅读 × 分享",`r ${r==null?"—":r}`,CH.gScatter(sc,{xLabel:"阅读",yLabel:"分享"}),"每点=一篇文章 · 金线为线性拟合"),
        C("07","受众 / 流量指标",`${fmt(P.n||0)} 人`,CH.gBars([
          {label:"男性占比",value:pm.malePct||0},{label:"核心年龄",value:pm.coreAgePct||0},
          {label:"推荐占比",value:pm.recommendPct||0},
          {label:"送达打开率",value:pm.deliverOpenRate||0,color:"#ffb547",vc:"#ffd479"}],
          {hot:false,max:100,vals:true,fmtV:v=>v.toFixed(1)+"%",fmtY:k=>Math.round(k)+"%"}),
          "前 3 项为受众/流量占比，末项(金)为送达打开率 · 口径不同"),
        C("08","15 日阅读热力",`${dd.length} 天`,CH.gHeatDays(dd,"read"),"色深=当日阅读 · 悬停看当天数值"),
        growthCard(),
        hCard]};
  }

  if(v==="strategy"){
    const meta=st.constraintMeta||[],byType={};
    meta.forEach(x=>{const k=x.type||"其他";byType[k]=(byType[k]||0)+1;});
    const tp=Number(pr.paired)||0,tt=Number(pr.total)||0,
          dc=(pr.detailCoverage||{}),sc=Number(st.sampleSize)||0;
    return {title:"写作策略 · 权重图谱",sub:`${fmt(sc)} 篇配对样本 / ${meta.length} 条硬约束 / 置信度 ${({cold:"冷启动",warm:"积累中",strong:"可信"})[st.confidence||"cold"]}`,
      kv:[["配对",`${fmt(tp)}/${fmt(tt)}`],["样本",fmt(sc)],["约束",`${meta.length} 条`],
        ["特征",fmt((strategyCounts||{}).features)],["信号",fmt((strategyCounts||{}).signals)]],
      cards:[
        C("01","样本漏斗",`${fmt(sc)} 入模`,CH.gFunnel([
          {label:"快照明细",value:sarts.length},{label:"反馈行",value:(strategyCounts||{}).feedback},
          {label:"已配对",value:tp},{label:"入模样本",value:sc}]),"从导出明细到策略样本的真实收敛"),
        C("02","样本充分度",`${sc} / 20 篇`,CH.gGauge(Math.min(100,sc/20*100),{label:"距 strong 可信阈值"}),"样本 <8 走冷启动，≥20 才判为可信"),
        C("03","标题句式权重",`${Object.keys(own.titlePattern||{}).length} 类`,CH.gHBars(wObj(own.titlePattern),{clip:12,fmt:x=>+x.toFixed(2)}),"自有样本收缩后得分 · 越高越优先复用"),
        C("04","开头钩子权重",`${Object.keys(own.hookType||{}).length} 类`,CH.gHBars(wObj(own.hookType),{clip:12,fmt:x=>+x.toFixed(2)}),"末位为 avoid 项，写作时避开"),
        C("05","内容支柱权重",`${Object.keys(own.pillar||{}).length} 类`,CH.gRing(wObj(own.pillar),{center:fmt(Object.keys(own.pillar||{}).length),sub:"支柱"}),"仍须遵守四支柱轮转，不连续重复"),
        C("06","约束类型分布",`${meta.length} 条`,CH.gRing(Object.entries(byType).map(([k,x],i)=>({label:k,value:x,color:GPAL[i%GPAL.length]})),{sub:"条约束"}),"本轮硬约束按类型拆分"),
        C("07","配对覆盖",`${Math.round(tp/Math.max(1,tt)*100)}%`,CH.gRing([
          {label:"标题已配对",value:tp,color:"#27e0a0"},{label:"未配对",value:Math.max(0,tt-tp),color:"#ff6b6b"}],
          {center:`${Math.round(tp/Math.max(1,tt)*100)}%`,sub:"配对率"}),`明细覆盖 ${fmt(dc.filled||0)}/${fmt(dc.total||0)} 篇`),
        C("08","外部信号 TOP",`${Object.keys(ext.titlePattern||{}).length} 类`,CH.gHBars(wObj(ext.titlePattern),{clip:12,fmt:x=>+x.toFixed(2)}),"近 30 天外部高互动句式 · 仅作备选"),
        hCard]};
  }

  if(v==="evolve"){
    const scores=samples.map(s=>Number(s.score)||0),smax=gMax(scores),bins=6,
          bh=new Array(bins).fill(0);
    scores.forEach(x=>{bh[Math.min(bins-1,Math.floor(x/(smax/bins)))]++;});
    const vers=(eff.versions||[]),low=vers[0]||{},g=Number(eff.globalMean)||0,
          stCount={};hyps.forEach(h=>{const k=h.status||"wait";stCount[k]=(stCount[k]||0)+1;});
    const below=vers.filter(x=>x.status==="below"||x.status==="down");
    return {title:"策略演进 · 版本图谱",sub:`${hist.length} 版快照 / 全局均值 ${g.toFixed(2)} / ${samples.length} 篇样本`,
      acts:[
        {kind:'button',label:'对齐台账',action:'doRepair'},
        {kind:'button',label:'写入规则',action:'writeSkillRules'},
        ...(below.length?[{kind:'button',label:'回滚 '+vlab(below[0]),action:'rollbackVersion',arg:String(below[0].version||'')}]:[])
      ],
      kv:[["版本",`${hist.length} 版`],["全局均值",g.toFixed(2)],["样本",fmt(samples.length)],
        ["假设",`${hyps.length} 条`],["真实实验",`${fmt(real)} 篇`]],
      cards:[
        C("01","版本样本增长",`${fmt((hist[hist.length-1]||{}).sampleSize||0)} 篇`,CH.gLine([{vals:hist.map(h=>Number(h.sampleSize)||0)}],
          {labels:hist.map(h=>String(h.builtAt||"").slice(0,10))}),"时间由早到晚 · 斜率即样本积累速度"),
        C("02","每版约束条数",`${fmt((hist[hist.length-1]||{}).constraints?.length||0)} 条`,CH.gBars(hist.map(h=>({label:vlab(h),value:(h.constraints||[]).length}))),"每版硬约束数量 · 金柱为峰值"),
        C("03","黏性得分 TOP8",`峰 ${scores.length?Math.max(...scores).toFixed(2):"—"}`,
          CH.gHBars(samples.slice().sort((a,b)=>(Number(b.score)||0)-(Number(a.score)||0)).slice(0,8)
            .map(s=>({label:s.title,value:Number(s.score)||0})),{clip:12,fmt:x=>+x.toFixed(2)}),"得分含分享/收藏加权 · 悬停看完整标题"),
        C("04","得分分布",`${samples.length} 篇`,CH.gBars(bh.map((n,i)=>({label:`${Math.round(i*smax/bins)}-${Math.round((i+1)*smax/bins)}`,value:n})),{showPeak:false}),"按得分等宽分桶 · 柱高为篇数"),
        C("05","均值对照",g.toFixed(2),CH.gHBars([
          {label:"全局均值",value:g,color:GPAL[0]},{label:"本版均值",value:Number(low.meanScore)||0,color:GPAL[2]},
          {label:"差值",value:(Number(low.meanScore)||0)-g,color:GPAL[4]}],{fmt:x=>+x.toFixed(2)}),"有效性回测：低于全局均值会触发降级判定"),
        C("06","置信度演进",`${({cold:"冷启动",warm:"积累中",strong:"可信"})[(hist[hist.length-1]||{}).confidence]||"—"}`,
          CH.gLine([{vals:hist.map(h=>({cold:0,warm:50,strong:100})[h.confidence]||0)}],
            {labels:hist.map(h=>String(h.builtAt||"").slice(0,10)),max:100,fmtY:k=>Math.round(k)}),"0=冷启动 / 50=积累中 / 100=可信"),
        C("07","假设状态",`${hyps.length} 条`,CH.gRing(Object.entries(stCount).map(([k,x],i)=>({label:{wait:"待观察",ok:"已验证",fail:"已否证"}[k]||k,value:x,color:GPAL[i%GPAL.length]})),{sub:"条假设"}),"未满足样本阈值前一律不判定"),
        C("08","样本来源",`${fmt(real)} 篇真实`,srcRing(),"历史回填只作参考，不计入实验结论"),
        hCard]};
  }

  // attr
  const byType={};am.forEach(x=>{const k=x.type||"其他";byType[k]=(byType[k]||0)+1;});
  const pick=Math.max(0,Math.min(am.length-1,attrSelected<0?0:attrSelected));
  const aTip=x=>`${x.val}（${x.direction}）· 命中 ${(x.hitArticles||[]).length} 篇 / 控制 ${(x.ctrlArticles||[]).length} 篇 · ${x.note||""}`;
  return {title:"归因矩阵 · 实验图谱",sub:`${am.length} 条约束指令 / ${fmt(asum.wait||0)} 条待观察 / 实测样本 ${fmt(M.real)} 篇`,
    acts:[
      {kind:'select',action:'attrPick',value:String(pick),title:'选择要下钻的约束指令',
       options:am.map((x:any,i:number)=>({value:String(i),label:gClip(x.val,12)}))},
      {kind:'button',label:'刷新图谱',action:'renderWall'}
    ],
    kv:[["指令",`${am.length} 条`],["待观察",`${fmt(asum.wait||0)} 条`],["显著正向",fmt(asum.significantPos||0)],
      ["实测样本",`${fmt(M.real)} 篇`],["配对",`${fmt(pr.paired||0)}/${fmt(pr.total||0)}`]],
    cards:[
      C("01","归因漏斗",`${fmt(am.length)} 条指令`,CH.gFunnel([
        {label:"约束指令",value:am.length},{label:"待观察",value:asum.wait||0},
        {label:"显著结论",value:asum.significantPos||0},{label:"实测样本",value:M.real}]),"从指令到可下结论样本的真实收敛"),
      C("02","命中 vs 控制均值",`选中 ${gClip((am[pick]||{}).val,5)}`,CH.gBars(am.flatMap((x,i)=>[
        {label:`#${i+1}命中`,value:Number(x.conformMean)||0,color:GPAL[0],tip:aTip(x)},
        {label:`#${i+1}控制`,value:Number(x.ctrlMean)||0,color:GPAL[2],tip:aTip(x)}]),
        {showPeak:false,fmtY:k=>+k.toFixed(1)}),"#n 为分组序号（下一张卡同序）· 悬停看命中/控制文章数"),
      C("03","分组样本量",`${fmt(am.length*2)} 格`,CH.gHBars(am.flatMap((x,i)=>[
        {label:`#${i+1} ${gClip(x.val,7)} 命中`,value:Number(x.nConform)||0,color:GPAL[0]},
        {label:`#${i+1} ${gClip(x.val,7)} 控制`,value:Number(x.nCtrl)||0,color:GPAL[2]}]),{clip:15}),"每组真实篇数 · 与是否回填分开统计"),
      C("04","指令类型分布",`${Object.keys(byType).length} 类`,CH.gRing(Object.entries(byType).map(([k,x],i)=>({label:k,value:x,color:GPAL[i%GPAL.length]})),{sub:"条指令"}),"标题句式 / 内容支柱 / 开头钩子"),
      C("05","距显著阈值","单组 ≥3 篇",CH.gHBars(am.map(x=>({label:gClip(x.val,10),
        value:Math.max(0,3-Math.min(Number(x.nConform)||0,Number(x.nCtrl)||0))})),{clip:14}),"还需补齐的较少组样本数 · 0 才能判定"),
      C("06","配对漏斗",`${fmt(pr.paired||0)} 篇`,CH.gFunnel([
        {label:"快照明细",value:sarts.length},{label:"已配对",value:pr.paired||0},
        {label:"入模样本",value:st.sampleSize||0},{label:"真实实验",value:M.real}]),"标题配对 → 入模 → 非回填真实样本"),
      C("07","阅读 × 黏性得分",`${samples.length} 篇`,CH.gScatter(samples.map(s=>({x:Number(s.read)||0,y:Number(s.score)||0,label:s.title||""})),
        {xLabel:"阅读",yLabel:"黏性得分"}),"每点=一篇文章 · 金线为线性拟合"),
      C("08","样本来源",`${fmt(real)} 篇真实`,srcRing(),"回填样本只支撑观测，不计入显著性结论"),
      hCard]};


}

function renderWall(){
  if(view!=="local"){paintWall(wallSpec(view));return;}
  const L=(stats&&stats.local)||{},tl=L.timeline||[],arts=L.articles||[];
  const tP=sumBy(tl,d=>d.count),tW=sumBy(tl,d=>d.words),act=tl.filter(d=>d.count>0).length;
  const pk=peakOf(tl,d=>d.count);
  paintWall({title:"内容生产 · 实时图谱",sub:"8 组指标 / 数据源：本地台账 + 文章矩阵",
    kv:[["合计",`${fmt(tP)} 篇`],["字数",fmt(tW)],["日均",`${(tP/Math.max(tl.length,1)).toFixed(1)} 篇`],
      ["有产出",`${act} 天`],["峰值",`${String(pk.date||"—").slice(5)} ${fmt(pk.count||0)} 篇`]],
    cards:[
      ["01","累计字数增长",fmt(tW)+" 字",CH.wCumulative(tl),"近 14 日累计 · 斜率即当日产能"],
      ["02","每日产出字数","峰 "+fmt(Math.max(0,...tl.map(d=>Number(d.words)||0)))+" 字",CH.wDaily(tl),"柱高为当日字数 · 金柱为峰值 · 绿线为日均"],
      ["03","资产完成度",`${L.total||0} 篇`,CH.wRings(L,arts),"四层同心环 · 由外到内：字数/代码/封面/草稿"],
      ["04","内容结构雷达","近 14 日",CH.wRadar(L,arts,tl),"五维归一 · 青=近 14 日，紫=全期均值"],
      ["05","四支柱分布",`${(L.pillars||[]).length} 类`,CH.wRose(L),"扇区半径按篇数 · 中心为总篇数"],
      ["06","标签热度 TOP6",`${(L.tags||[]).length} 个`,CH.wTags(L),"标签在文章中的出现篇数"],
      ["07","14 日产出热力",`${act}/14 天`,CH.wHeat(tl,L),"色深=当日字数 · 悬停看当天文章"],
      ["08","篇幅分布",`${L.avgWords||0} 字/篇`,CH.wHist(arts),"按 200 字分桶 · 绿线为均值"],
      ["09","7 日动能对比","环比",CH.wMomentum(tl),"灰=前 7 日，青=近 7 日 · 右侧为环比"]]});
}

// 传播视图：网络拉取 / 离线 .xls 双入口共用解析链路，展示快照、互动、渠道与受众指标
function renderGuide(){
  const s=stats||{},R=s.remoteSummary||{},M=derive();
  const good=s.source!=="none";
  const last=(s.daily||[]).reduce((m,d)=>d.date>m?d.date:m,"");
  const P=(stats&&stats.profile)||{}, pm=P.metrics||{}, ch=P.channels||{}, S=P.sources||{};
  const at=t=>t?String(t).slice(5,16).replace("T"," "):"—", drift=Number(S.readDrift||0);
  const summary=good?`${M.dailyN} 天日粒度 · ${M.artN} 条明细 · 截至 ${last||"—"}`:"尚未导入传播快照，本地指标仍实时计算";
  const srcTip="一行 = 一篇文章。read/share 来自图文总表（每篇一行的汇总）；收藏/在看/点赞/完读率/渠道/画像来自单篇数据明细。明细的阅读人数另存 detailRead，不覆盖总表值，两者因导出时点不同可能不一致；大屏标注各自来源与采集时间，历史数值不重算。";
  const srcBar=`<div class="src-row">
    <span class="src-tag" title="图文总表导出：行内 read / share / date / title。快照更新 ${esc(at(S.snapshotAt))}；KPI 的总阅读、篇均、TOP1 由这些逐篇值现算求和。">总表 · ${esc(at(S.snapshotAt))}</span>
    <span class="src-tag alt" title="单篇数据明细：fav / watch / thumb / 完读率 / 渠道 / 漏斗 / 性别·年龄·地域画像。最近采集 ${esc(at(S.detailAt))}，已覆盖 ${fmt(S.covered||0)}/${fmt(S.total||0)} 篇。">单篇明细 · ${esc(at(S.detailAt))} · ${fmt(S.covered||0)}/${fmt(S.total||0)}</span>
    ${drift?`<span class="src-tag warn" title="总表 read 与单篇明细 detailRead 不一致的篇数。两个导出时点不同属正常，行内两个值都保留，可逐篇核对 byArticle。">口径差 ${drift} 篇</span>`:""}
  </div>`;
  let html=`<div class="stack"><div class="status-card ${good?'good':''}">
    <div class="t">${good?"传播数据快照":"暂无传播快照"}${qmark(srcTip)}</div>
    <div class="m">${esc(summary)}</div>
    <div class="sub">取数：<b style="color:#46e6ff">扫码登录态网络拉取 / 离线 .xls</b> · 画像覆盖 ${fmt(P.covered||0)}/${fmt(P.total||0)} 篇${s.updatedAt?" · 更新 "+esc(String(s.updatedAt).slice(0,16)):""}</div></div>`;
  html+=srcBar;
  html+=stepBar([
    {label:"网络/离线取数",state:good?"done":"now",tip:"主路径：管理台「拉取明细」用扫码登录态直接下载单篇 .xls，拿到的是最新快照；保底：公众号后台手动导出到下载目录再导入。两者是同一份文件，共用解析链路"},
    {label:"解析入库",state:good?"done":"",tip:"两条入口拿到的是同一份单篇 .xls：网络拉取直接进内存解析；离线保底则用「导入数据」选文件。画像 / 渠道 / 转化漏斗共用一套解析器"},
    {label:"看指标",state:good?"now":"",tip:"传播表现视图展示阅读 / 互动 / 篇均 / 发文×阅读相关系数；本地指标始终实时计算。总表与单篇明细两个口径的来源、采集时点标在下方来源徽标，指标格 ? 可看单项口径"}
  ]);
  html+=`<div class="st-sec">流量结构${qmark("来源：单篇明细「阅读数据趋势明细」，采集时点见上方徽标。推荐占比 = 推荐阅读 / 各渠道阅读之和；送达打开率 = 公众号消息阅读人数 / 送达人数；分享裂变 = 分享产生的阅读人数 / 总分享人数。多篇文章按阅读人数加权")}</div>`+cells([
    ["推荐占比",pm.recommendPct!=null?pm.recommendPct+"%":"—"],
    ["送达打开率",pm.deliverOpenRate!=null?pm.deliverOpenRate+"%":"—"],
    ["分享裂变",pm.shareViral!=null?pm.shareViral:"—"],
    ["渠道数",Object.keys(ch).length||"—"],
    ["已覆盖",`${fmt(P.covered||0)} / ${fmt(P.total||0)} 篇`,"带单篇明细画像的篇数 / 台账总篇数；来源：单篇数据明细"],
    ["样本基数",`${fmt(P.n||0)} 人`,"各篇单篇明细「阅读(人)」之和（画像 n），不是总表 read 求和"]
  ]);
  html+=`<div class="st-sec">受众结构${qmark("来源：单篇明细性别 / 年龄 / 地域分布，采集时点见上方徽标。26-45 岁为 26-35 与 36-45 两档之和；地域 HHI = 各省占比平方和，越小越分散。按阅读人数加权，小样本篇会带 n 标记，不作为结论")}</div>`+cells([
    ["男性占比",pm.malePct!=null?pm.malePct+"%":"—"],
    ["26-45岁",pm.coreAgePct!=null?pm.coreAgePct+"%":"—"],
    ["TOP1省份",pm.topRegion||"—"],
    ["省份数",pm.regionCount!=null?pm.regionCount:"—"],
    ["地域HHI",pm.regionHHI!=null?pm.regionHHI:"—"],
    ["待补全",`${fmt(P.gap||0)} 篇`,"缺单篇明细画像的篇数；在 /manage 点卡片「拉取」或「重拉」补齐"]
  ])
  html+=`<div class="st-sec">快照健康度${qmark("日粒度天数、明细条数、快照距今小时数、零阅读篇数、明细覆盖率、日均阅读；覆盖率 = 明细条数 / 本地文章数")}</div>`+cells([
    ["日粒度",`${M.dailyN} 天`],["明细",`${M.artN} 条`],["距今",`${M.freshH??"—"} h`],
    ["零阅读",`${M.zeroRead} 篇`],["覆盖率",M.cover!=null?M.cover+"%":"—"],["日均阅读",M.avgDailyRead??"—"]
  ]);
  html+=`<div class="st-sec">互动质量${qmark("混合口径：总阅读 / 分享 / 篇均 / TOP1 来自图文总表逐篇值求和；收藏 / 在看 来自单篇数据明细汇总后同步进快照。全部由已导入数据现算，来源徽标标注各自采集时点")}</div>`+cells([
    ["总阅读",fmt(R.read||0),"图文总表逐篇 read 求和；不是单篇明细 detailRead 之和"],
    ["分享",fmt(R.share||0),"图文总表逐篇 share 求和"],
    ["收藏",fmt(R.fav||0),"单篇数据明细汇总后同步到快照"],
    ["在看",fmt(R.like||0),"单篇数据明细（在看 + 点赞）汇总后同步到快照"],
    ["篇均阅读",fmt(R.avgRead||0),"图文总表：总阅读 / 明细篇数"],
    ["TOP1 占比",M.top1Share!=null?M.top1Share+"%":"—"]
  ]);
  html+=`<div class="st-sec">快照时点</div>`+cells([
    ["数据截至",last||"—"],["更新于",String(s.updatedAt||"—").slice(11,19)],
    ["格式",String(s.format||"—").toUpperCase()],["对齐天数",`${M.pairDays} 天`],
    ["相关系数 r",M.r??"样本不足"],["零发文日",`${M.zeroPost} 天`]
  ])+`</div>`;
  out.midB1=html;
}

function renderReachTrend(){
  const daily=(stats&&stats.daily)||[];
  if(!daily.length){
    // 无远端数据时用本地发文节奏做基线，避免空面板，也为后续叠加阅读曲线留出对照
    const tl=(stats&&stats.local&&stats.local.timeline)||[];
    const lmax=Math.max(1,...tl.map(d=>d.count));
    const W=620,H=200,padL=32,padB=26,padT=14,padR=10;
    const cw=(W-padL-padR)/Math.max(tl.length,1);
    let bars="",labels="";
    tl.forEach((d,i)=>{
      const bh=(H-padT-padB)*d.count/lmax;
      const x=padL+cw*i+cw*0.2,bw=cw*0.6,y=H-padB-bh;
      bars+=`<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(bh,1)}" rx="3" fill="rgba(127,147,184,.22)" stroke="rgba(127,147,184,.5)" stroke-dasharray="3 3"/>`;
      if(i%2===0||i===tl.length-1)labels+=`<text x="${x+bw/2}" y="${H-padB+16}" text-anchor="middle" fill="#5f7396" font-size="9">${d.date.slice(5)}</text>`;
    });
    const svg=`<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${bars}${labels}</svg>`;
    $("midB2").style.flexDirection="column";
    const M=derive();
    out.midB2=chartSum([["基线","近 14 日发文"],["合计",`${fmt(sumBy(tl,d=>d.count))} 篇`]])+
      cells([["发文×阅读 r",M.r??"样本不足","按日期对齐发文篇数与阅读人数后的 Pearson 相关系数；|r| 越接近 1 越相关"],
        ["对齐天数",`${M.pairDays} 天`],["零发文日",`${M.zeroPost} 天`],
        ["发文峰值",`${M.peakPost} 篇`],["零阅读",`${M.zeroRead} 篇`],["距今",`${M.freshH??"—"} h`]])+svg;
    return;
  }
  $("midB2").style.flexDirection="row";
  const max=Math.max(1,...daily.map(d=>Number(d.read)||0));
  const W=620,H=230,padL=38,padB=28,padT=18,padR=10;
  const cw=(W-padL-padR)/daily.length;
  let bars="",grid="",labels="";
  for(let i=0;i<5;i++){const y=padT+(H-padT-padB)*i/4;
    grid+=`<line x1="${padL}" y1="${y}" x2="${W-padR}" y2="${y}" stroke="rgba(64,158,255,.12)"/>`;
    labels+=`<text x="${padL-6}" y="${y+4}" text-anchor="end" fill="#7f93b8" font-size="10">${Math.round(max*(4-i)/4)}</text>`;}
  daily.forEach((d,i)=>{const v=Number(d.read)||0;const bh=(H-padT-padB)*v/max;
    const x=padL+cw*i+cw*0.2,bw=cw*0.6,y=H-padB-bh;
    bars+=`<rect class="bar-rect" x="${x}" y="${y}" width="${bw}" height="${Math.max(bh,1)}" rx="3" fill="url(#gBar)"/>`;
    labels+=`<text x="${x+bw/2}" y="${H-padB+17}" text-anchor="middle" fill="#7f93b8" font-size="9">${esc((d.date||"").slice(5))}</text>`;});
  const tR=sumBy(daily,d=>d.read),pkD=peakOf(daily,d=>d.read);
  const inter=sumBy(daily,d=>d.share)+sumBy(daily,d=>d.fav)+sumBy(daily,d=>d.like);
  const M=derive();
  out.midB2=chartSum([["合计",fmt(tR)],["日均",fmt(Math.round(tR/Math.max(daily.length,1)))],
    ["峰值",`${String(pkD.date||"—").slice(5)} ${fmt(pkD.read||0)}`],["互动",fmt(inter)],
    ["发文×阅读 r",M.r??"—"],["对齐天数",`${M.pairDays}`]])+
    `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="gBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00d4ff"/><stop offset="1" stop-color="#2f80ed"/></linearGradient></defs>
    ${grid}${bars}${labels}</svg>`;
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll("#midB2 .bar-rect").forEach(r=>r.style.transform="scaleY(1)")));
}

function renderTop(){
  const list=(stats&&stats.remoteSummary&&stats.remoteSummary.top)||[];
  if(!list.length){
    // 未接入阅读数据时，先用本地「内容厚度」排行占位，接入后自动切换为阅读 TOP
    const items=((stats&&stats.local&&stats.local.articles)||[]).slice()
      .sort((a,b)=>(b.words||0)-(a.words||0)).slice(0,8);
    $("midB3").style.flexDirection="column";
    const L=(stats&&stats.local)||{},arts=L.articles||[],lg=peakOf(arts,a=>a.words);
    const M=derive();
    out.midB3=`<div class="top-stack">`+
      `<div class="kvlist">`+items.map((a,i)=>`<div class="kvrow"><span class="rk">${String(i+1).padStart(2,"0")}</span><span class="nm" title="${esc(a.title)}">${esc(a.title)}</span><span class="v">${fmt(a.words)} 字</span></div>`).join("")+`</div>`+
      `<div class="st-sec">字数分布${qmark("按正文字数排序；P90 = 第 90 百分位，中位数不受极端长文影响；接入阅读数据后本榜自动切换为阅读人数 TOP")}</div>`+cells([
        ["文章数",`${arts.length} 篇`],["篇均",fmt(L.avgWords)],["中位数",fmt(M.wMedian)],
        ["P90",fmt(M.wP90)],["最长",fmt(M.wMax)],["极差",fmt((Number(M.wMax)||0)-(Number(M.wMedian)||0))]])+`</div>`;
    return;
  }
  const R=(stats&&stats.remoteSummary)||{},inter=(Number(R.share)||0)+(Number(R.fav)||0)+(Number(R.like)||0);
  const rate=R.read?((inter/Number(R.read))*100).toFixed(1)+"%":"—";
  const M=derive();
  $("midB3").style.flexDirection="row";
  out.midB3=`<div class="top-stack"><div class="kvlist">${list.map((a,i)=>`<div class="kvrow">
    <span class="rk">${String(i+1).padStart(2,"0")}</span>
    <span class="nm" title="${esc(a.title)}">${esc(a.title||"（无标题）")}</span>
    <span class="v">${fmt(a.read)}</span></div>`).join("")}</div>`+
    `<div class="st-sec">互动构成${qmark("互动率 = (分享+收藏+在看) / 阅读；TOP1 占比 = 阅读最高一篇 / 总阅读，衡量流量集中度")}</div>`+cells([
      ["分享",fmt(R.share)],["收藏",fmt(R.fav)],["在看",fmt(R.like)],
      ["互动合计",fmt(inter)],["互动率",rate],["TOP1占比",M.top1Share!=null?M.top1Share+"%":"—"]])+`</div>`;
}

// ---------- 文章矩阵：无缝跑马灯 ----------
function cardHtml(a,i){
  const seq=String(articles.length-i).padStart(2,"0");
  const cv=a.coverUrl
    ? `<img class="cv" src="${a.coverUrl}" onerror="this.outerHTML='<div class=&quot;cv ph&quot;>无封面</div>'">`
    : `<div class="cv ph">无封面</div>`;
  return `<div class="rcard" data-id="${a.id}" title="${esc(a.title)}">
    ${cv}
    <div class="info"><div class="ti">${esc(a.title)}</div>
      <div class="mt"><span class="seq">NO.${seq}</span><span>${esc(a.date)}</span>
        <span class="chip ${a.published?'pub':'unpub'}">${a.published?'已建草稿':'待建草稿'}</span></div></div>
  </div>`;
}
function renderRail(){
  const list=articles.slice().reverse();
  railState.cards = list.map((a,i)=>({
    id:a.id, seq:String(articles.length-i).padStart(2,"0"),
    title:a.title||'', date:a.date||'', coverUrl:a.coverUrl||null,
    published:!!a.published
  }));
  railState.duration = Math.max(24,articles.length*2.8);
}

// ---------- 数据操作 ----------
function openImport(){$("csvFile").value="";$("impMask").classList.add("show");}
function closeImport(){$("impMask").classList.remove("show");}
function readB64(file){return new Promise((res,rej)=>{const r=new FileReader();
  r.onload=()=>{const b=new Uint8Array(r.result);let s="";
    for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));
    res(btoa(s));};
  r.onerror=()=>rej(r.error||new Error("读取失败"));r.readAsArrayBuffer(file);});}
async function doImport(){
  const files=Array.from($("csvFile").files||[]);
  if(!files.length){toast("请先选择导出的 .xls 文件","err");return;}
  const btn=document.querySelector("#impMask .btn.p");
  if(btn){btn.disabled=true;btn.textContent=`导入中… 0/${files.length}`;}
  let done=0,fresh=0,latest=0,failed=0,rows=0,daily=0,fb=0,detailCount=0,crossAcc=false;
  const errs=[],detailTitles=[];let lastErr="";
  for(const f of files){                    // 每个文件独立 POST，互不共享去重状态
    try{
      const b64=await readB64(f);
      const d=await api("POST","/api/stats/import",{filename:f.name,data:b64});
      stats=d.stats||stats;
      if(d.detailImport){
        detailCount++;
        if(d.detailOk){
          if(d.detailUpdated)fresh++;else latest++;
          detailTitles.push(d.detailTitle||f.name);
        }else{failed++;lastErr=d.detailError||"未补全";errs.push(`${f.name}：${lastErr}`);}
      }else{
        rows+=Number(d.rows)||0;daily+=Number(d.daily)||0;fb+=Number(d.strategyFeedbackRows)||0;
        if(d.crossAccount)crossAcc=true;   // 解耦：跨账号导入仅告警、不阻断
      }
    }catch(e){failed++;lastErr=e.message;errs.push(`${f.name}：${lastErr}`);}
    done++;if(btn)btn.textContent=`导入中… ${done}/${files.length}`;
  }
  if(btn){btn.disabled=false;btn.textContent="导入并刷新";}
  try{await loadStrategy();}catch(e){}
  renderAll();
  $("csvFile").value="";                    // 清空选择，避免下次打开仍留着上一个文件
  closeImport();
  if(detailCount){
    const bits=[];
    if(fresh)bits.push(`补全 ${fresh} 篇`);
    if(latest)bits.push(`已是最新 ${latest} 篇`);
    if(failed)bits.push(`失败 ${failed} 篇`);
    if(rows)bits.push(`总表 ${rows} 行`);
    const msg=files.length===1
      ? (fresh?`单篇互动已补全：${detailTitles[0]||""} · 收藏/在看/点赞已计入`
        : latest?`单篇明细已是最新：${detailTitles[0]||""}（数据一致，无需重复写入）`
        : `单篇明细未补全：${lastErr||errs[0]||"标题未唯一命中"}`)
      : `已处理 ${files.length} 个文件 · ${bits.join(" / ")||"完成"}`;
    toast(msg,failed?"err":"ok");
    if(errs.length)console.warn("[import]",errs);
    setView("strategy");return;
  }
  toast(`导入成功：${rows} 行 / ${daily} 天${fb?` · 反哺写作策略 ${fb} 条`:""}${crossAcc?" · ⚠ 检测到跨账号数据（__biz 与历史不同）":""}`,failed?"err":"ok");
  setView("reach");
}
async function clearRemote(){
  if(!confirm("清除后传播数据快照会被清空，且个人订阅号无法自动同步、只能重新导出导入。确定清除吗？"))return;
  try{const d=await api("POST","/api/stats/clear",{});stats=d.stats;renderAll();
    toast("已清除导入的远端数据","ok");}catch(e){toast("清除失败: "+e.message,"err");}
}

// ---------- config ----------
function stepNum(id,d){const el=$(id),v=Number(el.value)||0;
  el.value=Math.max(0,Math.min(999999,v+d));}
function toggleSecret(){const el=$("cfg_appSecret"),b=$("eyeBtn"),show=el.type==="password";
  el.type=show?"text":"password";b.classList.toggle("on",show);
  b.title=show?"隐藏 AppSecret":"显示 AppSecret";}
async function openConfig(){try{const c=await api("GET","/api/config");
  $("cfg_topics").value=(c.topics||[]).join("，");$("cfg_wmin").value=(c.wordRange||[])[0]??1200;$("cfg_wmax").value=(c.wordRange||[])[1]??2500;
  $("cfg_imageStyle").value=c.imageStyle||"";$("cfg_author").value=c.author||"";$("cfg_appId").value=c.appId||"";$("cfg_appSecret").value=c.appSecret||"";
  $("cfg_appSecret").type="password";$("eyeBtn").classList.remove("on");$("eyeBtn").title="显示 AppSecret";
  $("cfg_skipImages").checked=!!c.skipImages;$("cfg_autoPublish").checked=!!c.autoPublish;$("cfgMask").classList.add("show");
}catch(e){toast("读取配置失败: "+e.message,"err");}}
function closeConfig(){$("cfgMask").classList.remove("show");}
async function saveConfig(){const p={topics:$("cfg_topics").value.split(/[，,]/).map(s=>s.trim()).filter(Boolean),
  wordRange:[Number($("cfg_wmin").value)||1200,Number($("cfg_wmax").value)||2500],imageStyle:$("cfg_imageStyle").value,
  author:$("cfg_author").value,appId:$("cfg_appId").value,appSecret:$("cfg_appSecret").value,
  skipImages:$("cfg_skipImages").checked,autoPublish:$("cfg_autoPublish").checked};
  try{await api("PUT","/api/config",p);toast("配置已保存","ok");closeConfig();}catch(e){toast("保存失败: "+e.message,"err");}}

document.addEventListener("click",e=>{if((e.target as HTMLElement).id==="cfgMask")closeConfig();if((e.target as HTMLElement).id==="impMask")closeImport();});
loadAll();


export function installGlobals() {
  (window as any).icon = icon;
  (window as any).toast = toast;
  (window as any).esc = esc;
  (window as any).fmt = fmt;
  (window as any).tipTextOf = tipTextOf;
  (window as any).placeTip = placeTip;
  (window as any).showTip = showTip;
  (window as any).hideTip = hideTip;
  (window as any).tipTarget = tipTarget;
  (window as any).sumBy = sumBy;
  (window as any).badge = badge;
  (window as any).miniCells = miniCells;
  (window as any).chartSum = chartSum;
  (window as any).peakOf = peakOf;
  (window as any).barRows = barRows;
  (window as any).progressCard = progressCard;
  (window as any).weightBars = weightBars;
  (window as any).obsFor = obsFor;
  (window as any).sampleRows = sampleRows;
  (window as any).pct = pct;
  (window as any).gapTo = gapTo;
  (window as any).hoursSince = hoursSince;
  (window as any).corr = corr;
  (window as any).spread = spread;
  (window as any).median = median;
  (window as any).cells = cells;
  (window as any).qmark = qmark;
  (window as any).stepBar = stepBar;
  (window as any).derive = derive;
  (window as any).tick = tick;
  (window as any).renderSource = renderSource;
  (window as any).loadStrategy = loadStrategy;
  (window as any).doRepair = doRepair;
  (window as any).loadAll = loadAll;
  (window as any).renderAll = renderAll;
  (window as any).setView = setView;
  (window as any).sparkline = sparkline;
  (window as any).renderKPIs = renderKPIs;
  (window as any).renderMid = renderMid;
  (window as any).stHits = stHits;
  (window as any).stFeedback = stFeedback;
  (window as any).stWeights = stWeights;
  (window as any).renderStrategy = renderStrategy;
  (window as any).renderEvolve = renderEvolve;
  (window as any).rollbackVersion = rollbackVersion;
  (window as any).writeSkillRules = writeSkillRules;
  (window as any).attrSelect = attrSelect;
  (window as any).attrPick = attrPick;
  (window as any).renderAttr = renderAttr;
  (window as any).renderAttrDrill = renderAttrDrill;
  (window as any).gLine = gLine;
  (window as any).gBars = gBars;
  (window as any).gHBars = gHBars;
  (window as any).gRing = gRing;
  (window as any).gFunnel = gFunnel;
  (window as any).gScatter = gScatter;
  (window as any).gGauge = gGauge;
  (window as any).gHeatDays = gHeatDays;
  (window as any).gStack = gStack;
  (window as any).gHealth = gHealth;
  (window as any).wCumulative = wCumulative;
  (window as any).wDaily = wDaily;
  (window as any).wRings = wRings;
  (window as any).wRadar = wRadar;
  (window as any).wRose = wRose;
  (window as any).wTags = wTags;
  (window as any).wHeat = wHeat;
  (window as any).wHist = wHist;
  (window as any).wMomentum = wMomentum;
  (window as any).paintWall = paintWall;
  (window as any).wallSpec = wallSpec;
  (window as any).renderWall = renderWall;
  (window as any).renderGuide = renderGuide;
  (window as any).renderReachTrend = renderReachTrend;
  (window as any).renderTop = renderTop;
  (window as any).cardHtml = cardHtml;
  (window as any).renderRail = renderRail;
  (window as any).openImport = openImport;
  (window as any).closeImport = closeImport;
  (window as any).readB64 = readB64;
  (window as any).doImport = doImport;
  (window as any).clearRemote = clearRemote;
  (window as any).stepNum = stepNum;
  (window as any).toggleSecret = toggleSecret;
  (window as any).openConfig = openConfig;
  (window as any).closeConfig = closeConfig;
  (window as any).saveConfig = saveConfig;
}

export function initDashboard() {
  installGlobals();
  tick();
  setInterval(tick, 1000);
  loadAll();
}

// Vue 组件事件入口：替代模板里的内联 onclick
export function vueSetView(v: string) { setView(v); }
export function vueOpenImport() { openImport(); }
export function vueClearRemote() { clearRemote(); }
export function vueCloseImport() { closeImport(); }
export function vueDoImport() { return doImport(); }
export function vueStepNum(id: string, d: number) { stepNum(id, d); }
export function vueToggleSecret() { toggleSecret(); }
export function vueCloseConfig() { closeConfig(); }
export function vueSaveConfig() { return saveConfig(); }

// 图表墙运维入口：供 ChartWall @action 调用，避免依赖 window 全局
export function wallAction(name: string, arg?: string) {
  switch (name) {
    case 'doRepair': return doRepair();
    case 'writeSkillRules': return writeSkillRules();
    case 'rollbackVersion': return rollbackVersion(arg || '');
    case 'attrPick': return attrPick(+arg);
    case 'renderWall': return renderWall();
  }
}
