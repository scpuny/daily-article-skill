// @ts-nocheck — 由已上线单文件脚本机械平移；类型约束在 api.ts/types.ts 层
import { api as sharedApi } from '../api'
import { listState, detailState as detailUI, metaState, themeListState, tokenState } from './storeMg'
const $=id=>document.getElementById(id);
/* 矢量图标：内联 SVG path，无外部依赖，颜色继承 currentColor */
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
/* 静态节点用 data-ic 声明图标名，页面启动时统一注入；动态模板直接调 icon() */
function injectIcons(){
  document.querySelectorAll("[data-ic]").forEach(e=>{
    e.insertAdjacentHTML("afterbegin",icon(e.dataset.ic)+" ");
    e.removeAttribute("data-ic");
  });
}
let articles=[], filtered=[], current=null, statusFilter="all";
/* 第五批 v4：单篇明细采集状态（后端算好 msgid/采集状态，前端只显示，不自行算日期）。
   settleDays 仅用于提示「数据是否还在增长」，不作为任何拦截条件。 */
let detailState={items:{},session:{valid:false},summary:{},settleDays:7};
/* 批量分片：文章再多也不会把一次 HTTP 请求拖到超时；每批固定篇数、串行、可停止。
   后端另有单次请求 10 篇 / 单次计划 60 篇硬上限与全局互斥锁；
   未完成队列存在 sessionStorage，停止/登录态失效后再次点击可接着拉，不重复请求。 */
const BATCH_SIZE=5, BATCH_PAUSE=1.5;
let batchRunning=false, batchStop=false;
const queueKey=scope=>"wb_fetch_queue_"+scope;
function loadQueue(scope){
  try{const v=JSON.parse(sessionStorage.getItem(queueKey(scope))||"[]");
    return Array.isArray(v)?v.filter(x=>Number.isInteger(x)):[];}catch(e){return [];}
}
function saveQueue(scope,q){
  try{q.length?sessionStorage.setItem(queueKey(scope),JSON.stringify(q))
             :sessionStorage.removeItem(queueKey(scope));}catch(e){}
}
/* 右侧主题抽屉状态（与设置页共用同一份 themes.json） */
let tDoc={active:"",themes:[]}, tSchema={groups:[],defaults:{}}, tSel="",
    tDirty=false, previewMode=false, tPvTimer=null;

function esc(s){return (s||"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));}
function toast(m,k){const t=$("toast");t.textContent=m;t.className="toast show"+(k?" "+k:"");setTimeout(()=>t.className="toast",2600);}
const api=(m:any,u:any,b?:any)=>sharedApi(m,u,b)

// ---------- 预览统一主题：隐藏原生白色滚动条 + 头部统一为「封面图上叠字」 ----------
// 仅作用于管理台 iframe 预览，不改动任何已生成文章文件。
const UNIFY_CSS = `
html,body{scrollbar-width:none!important;-ms-overflow-style:none!important}
::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
header.hero,.hero{position:relative!important;height:300px!important;min-height:0!important;
  margin:0!important;overflow:hidden!important;background:#0f1220!important;border-radius:0!important}
header.hero>img,.hero>img,header.hero img.cover,.hero .hero-img{
  display:block!important;width:100%!important;height:300px!important;
  object-fit:cover!important;filter:none!important}
header.hero::after,.hero::after{content:""!important;position:absolute!important;inset:0!important;
  z-index:1!important;pointer-events:none!important;
  background:linear-gradient(180deg,rgba(15,18,32,0) 26%,rgba(15,18,32,.32) 58%,rgba(15,18,32,.9) 100%)!important}
.hero-text{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;
  z-index:2!important;max-width:none!important;margin:0!important;padding:46px 30px 26px!important;
  border:0!important;color:#fff!important;
  background:linear-gradient(to top,rgba(15,18,32,.55),rgba(15,18,32,0))!important}
.hero-text h1{color:#fff!important;font-size:clamp(22px,3.4vw,29px)!important;line-height:1.35!important;
  margin:12px 0 0!important;text-shadow:0 2px 18px rgba(0,0,0,.35)!important}
.hero-text .subtitle{color:#dfe3ff!important;font-size:15px!important;line-height:1.6!important;margin:10px 0 0!important}
.hero-text .kicker{color:#fff!important;border-color:transparent!important;
  background:linear-gradient(135deg,#5b6cff,#9a5bff)!important}
`;
function applyPreviewTheme(){
  if(previewMode)return;   // 公众号主题预览不套用网页版统一头部样式
  let d;
  try{d=$("frame").contentDocument;}catch(e){return;}
  if(!d||!d.head||d.getElementById("__wb_preview_theme"))return;
  const st=d.createElement("style");
  st.id="__wb_preview_theme";
  st.textContent=UNIFY_CSS;
  d.head.appendChild(st);
}
$("frame").addEventListener("load",applyPreviewTheme);

async function load(){
  try{
    articles=await api("GET","/api/articles");
    $("hTotal").textContent=articles.length;
    $("hPub").textContent=articles.filter(a=>a.published).length;
    $("hUnpub").textContent=articles.filter(a=>!a.published).length;
    applyFilter();
    const id=parseInt(new URLSearchParams(location.search).get("id"),10);
    const target=Number.isNaN(id)?(filtered[0]&&filtered[0].id):id;
    if(target!==undefined&&target!==null)select(target);else showEmpty();
  }catch(e){toast("加载失败: "+e.message,"err");}
}

function applyFilter(){
  const q=($("q").value||"").trim().toLowerCase();
  filtered=articles.filter(a=>{
    const okQ=!q||`${a.title} ${a.subtitle||""} ${a.date||""}`.toLowerCase().includes(q);
    const okS=statusFilter==="all"||(statusFilter==="pub"?a.published:!a.published);
    return okQ&&okS;
  });
  renderList();
  $("sidefoot").textContent=`显示 ${filtered.length} / ${articles.length} 篇 · 上下键切换文章`;
}

function renderList(){
  if(!filtered.length){listState.items=[];listState.empty=true;return;}
  listState.empty=false;
  listState.items=filtered.map(a=>{
    const seq=String(articles.length-a.id).padStart(2,"0");
    return { id:a.id, seq, title:a.title||'', date:a.date||'', coverUrl:a.coverUrl||null,
      published:!!a.published, fetch:fetchChip(a) };
  });
  markOn();
}

/* ---------- 第五批 v4：卡片按钮 + 分批拉取 + 登录态 ---------- */
function fetchChip(a){
  const d=(detailState.items||{})[String(a.id)]||{};
  const se=detailState.session||{}, days=detailState.settleDays||7;
  const why=!d.msgid?"缺「内容url」":!se.valid?"登录态未配置":"状态未就绪";
  const off=d.canFetch?"":`（暂不可拉取：${why}，点击查看原因）`;
  const fresh=d.settled===false?` · 未满 ${days} 天，数据仍会增长，可随时重拉`:"";
  if(d.frozen)return {kind:'redo',disabled:!d.canFetch,
    title:`发表 ${d.publishDate||""} · 已 ${d.days} 天${fresh} · 于 ${d.frozenAt||""} 采集${d.refetchCount?`（已重拉 ${d.refetchCount} 次）`:""} · ${d.canFetch?"点击重新拉取并覆盖明细/画像":off}`,
    icon:'refresh',label:'重拉'};
  if(!d.msgid)return {kind:'miss',disabled:false,
    title:"导出总表缺该篇「内容url」，无法拼下载链接；点击看处理办法",icon:'alert',label:'缺链接'};
  return {kind:'fetch',disabled:!d.canFetch,
    title:`拉取单篇数据明细 · 发表 ${d.publishDate||""} · 已 ${d.days} 天${fresh}${off}`,
    icon:'download',label:'拉取'};
}

async function loadDetailStatus(){
  try{
    detailState=await api("GET","/api/strategy/detail-status");
  }catch(e){
    detailState={items:{},session:{valid:false},summary:{},settleDays:7};
  }
  renderDetailBar();
  renderList();                                  // 按钮状态随采集结果刷新
}

function renderDetailBar(){
  const s=detailState.summary||{}, se=detailState.session||{};
  const n=s.fetchable||0, rn=s.refetchable||0;
  const days=detailState.settleDays||7;
  const b=$("fetchAll");
  b.disabled=!n||!se.valid;
  b.innerHTML=icon("download")+(n?` 拉取（${n} 篇）`:" 拉取明细");
  b.title=!se.valid?"登录态未配置：请先点「登录态」扫码登录"
    :n?`分批拉取 ${n} 篇未采集过的文章（每批 ${BATCH_SIZE} 篇），随时可停止`:`没有未采集过、链接齐全的文章`;
  const rb=$("refetchAll");
  rb.disabled=!rn||!se.valid;
  rb.innerHTML=icon("refresh")+(rn?` 重拉（${rn} 篇）`:" 重拉定格");
  rb.title=!se.valid?"登录态未配置：请先点「登录态」扫码登录"
    :rn?`分批重拉 ${rn} 篇已采集过的文章（每批 ${BATCH_SIZE} 篇），随时可停止`:`没有可重拉的文章`;
  const bits:any[]=[{parts:['未采集 ',String(n),' 篇']},{parts:['已采集 ',String(s.frozen||0),' 篇']}];
  if(s.unsettled)bits.push({parts:[`未满 ${days} 天 `,String(s.unsettled),' 篇']});
  if(s.noMsgid)bits.push({parts:[`缺链接 ${s.noMsgid}`,' 篇'],warnFirst:true});
  bits.push(se.valid?{parts:['登录态 ','已配置',`（尾号 ${se.tokenTail||""}）`],strongIdx:1}
    :{parts:['登录态未配置'],warnFirst:true});
  detailUI.bits=bits;
  $("sessState").textContent=se.valid
    ? `当前：已配置 · token 尾号 ${se.tokenTail||""} · 保存于 ${esc(se.savedAt||"")}`
    : "当前：未配置（一键拉取不可用）";
}

async function doFetchOne(id,btn){
  if(batchRunning){toast("批量任务运行中，请等它结束或点「停止」","err");return;}
  const d=(detailState.items||{})[String(id)]||{};
  if(!d.canFetch){
    if(!d.msgid)toast("该篇缺「内容url」：请导入覆盖该篇的 total_*.xls","err");
    else if(!(detailState.session||{}).valid)toast("请先点「登录态」扫码登录（或兜底粘贴 cURL）","err");
    else toast("当前不可拉取：状态未就绪","err");
    return;
  }
  if(d.frozen && !confirm(`该篇已于 ${d.frozenAt||"此前"} 采集（已发表 ${d.days} 天）。重新拉取会用最新单篇明细覆盖现有互动与画像数据，并刷新采集时间。是否继续？`))return;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const old=btn?{cls:btn.className,html:btn.innerHTML}:null;
  const setBtn=(cls,txt,ic)=>{if(!btn)return;btn.className=cls;btn.disabled=true;
    btn.innerHTML=icon(ic)+" "+txt;};
  const restore=()=>{if(!btn||!old)return;btn.className=old.cls;btn.innerHTML=old.html;btn.disabled=false;};
  setBtn("fetch busy",d.frozen?"重拉中":"拉取中","refresh");   // 图标旋转 + 禁用
  let ok=false;
  try{
    const r=await api("POST","/api/strategy/fetch-detail",{articleId:id});
    if(r.ok){
      ok=true;
      const f=r.fields||{};
      toast(`${r.refetched?"已重新采集并更新":"已采集"} · 收藏 ${f.fav||0} / 在看·点赞 ${f.like||0}`,"ok");
      setBtn("fetch ok","完成","check");
      await wait(1100);
    }else{
      toast("拉取失败："+(r.error||r.reason||"未知原因"),"err");
      setBtn("fetch err","失败","alert");
      await wait(1600);restore();
    }
  }catch(e){
    toast("拉取失败："+e.message,"err");
    setBtn("fetch err","失败","alert");
    await wait(1600);restore();
  }
  if(ok)await loadDetailStatus();   // 成功后重绘按钮为「↻ 重拉」，失败则原地可重试
}

/* 批量统一走 /api/strategy/fetch-details，scope 区分「补没采过的」与「显式重拉」。
   先 dryRun 拿固定队列（后端按新文章优先、单次最多 60 篇），再按 BATCH_SIZE 分片串行请求：
   单次 HTTP 只跑几篇不会超时，进度实时可见，可随时停止，中断后再点只拉剩下的。 */
function batchProgress(done,total,ok,fail,note){
  $("batchProg").hidden=false;
  $("batchBar").style.width=(total?Math.min(100,Math.round(done/total*100)):100)+"%";
  const left=Math.max(0,total-done);
  $("batchTxt").textContent=`${done}/${total} · 成功 ${ok} · 失败 ${fail}`
    +(left?` · 约 ${Math.ceil(left*BATCH_PAUSE)}s`:"")+(note||"");
}
async function runBatch(scope,btnId){
  if(batchRunning)return;
  const verb=scope==="frozen"?"重拉":"拉取";
  let plan;
  try{
    plan=await api("POST","/api/strategy/fetch-details",{dryRun:true,scope});
  }catch(e){toast("读取待拉清单失败："+e.message,"err");return;}
  const fresh=(plan.targets||[]).map(t=>t.articleId);
  if(!fresh.length){saveQueue(scope,[]);toast(scope==="frozen"?"没有可重拉的已采集文章":"没有未采集过、链接齐全的文章","err");return;}
  let queue=loadQueue(scope);
  if(queue.length){                       // 上次中断留下的未完成队列
    const allow=new Set(fresh);
    queue=queue.filter(id=>allow.has(id));
  }
  if(queue.length && !confirm(`上次还有 ${queue.length} 篇未拉完。\n点「确定」继续这 ${queue.length} 篇；点「取消」重新拉全部 ${fresh.length} 篇。`))queue=[];
  if(!queue.length)queue=fresh.slice();
  const total=queue.length;
  const cap=plan.truncated
    ?`\n共 ${plan.available} 篇可${verb}，单次上限 ${plan.maxTotal||60} 篇：本次先处理最新的 ${plan.total} 篇，剩 ${plan.remaining} 篇下次点击继续。\n`
    :"";
  const msg=`将分批${verb} ${total} 篇单篇明细（不限制发表天数）：\n`
    +`每批 ${BATCH_SIZE} 篇、每篇间隔 ${BATCH_PAUSE} 秒，预计约 ${Math.ceil(total*BATCH_PAUSE)} 秒。\n`
    +cap
    +`可随时点「停止」；未完成的会自动保存，下次点击可继续，已完成的不会重复请求。\n是否继续？`;
  if(!confirm(msg))return;
  saveQueue(scope,queue);
  batchRunning=true;batchStop=false;
  const b=$(btnId), other=$(scope==="frozen"?"fetchAll":"refetchAll");
  b.classList.add("busy");b.disabled=true;other.disabled=true;
  let done=0,ok=0,fail=0,sessionDead=false,paused=false;
  batchProgress(0,total,0,0);
  try{
    while(queue.length&&!batchStop){
      const slice=queue.splice(0,BATCH_SIZE);
      saveQueue(scope,queue);                    // 每批出队即持久化，刷新页面也不丢
      b.innerHTML=icon(scope==="frozen"?"refresh":"download")+` ${verb}中 ${done}/${total}`;
      batchProgress(done,total,ok,fail);
      let r;
      try{
        r=await api("POST","/api/strategy/fetch-details",
          {scope,articleIds:slice,limit:BATCH_SIZE,pause:BATCH_PAUSE});
      }catch(e){
        queue=slice.concat(queue);               // 网络异常：整批放回队列，下次继续
        saveQueue(scope,queue);
        paused=true;fail+=slice.length;done+=slice.length;
        toast(`一批请求失败，任务已暂停：${e.message}`,"err");
        batchProgress(done,total,ok,fail," · 已暂停");
        break;
      }
      if(r.busy){                               // 另一个标签页/任务正在跑，服务端互斥锁拒绝
        queue=slice.concat(queue);saveQueue(scope,queue);
        paused=true;
        toast(`已有拉取任务在运行，本次已暂停，剩 ${queue.length} 篇`,"err");
        batchProgress(done,total,ok,fail," · 已暂停");
        break;
      }
      ok+=r.okCount||0;fail+=r.failed||0;done+=slice.length;
      const rs=r.results||[];
      if(rs.some(x=>/登录态/.test(String(x.error||""))))sessionDead=true;
      if(fail)console.warn("[fetch-details]",scope,rs.filter(x=>!x.ok));
      batchProgress(done,total,ok,fail);
      if(sessionDead)break;
    }
  }finally{
    const left=queue.length, stopped=batchStop||sessionDead||paused;
    if(!left && !stopped)saveQueue(scope,[]);  // 全部完成才清队列；中断保留待续拉
    batchProgress(done,total,ok,fail,stopped?` · 已停止（剩 ${left} 篇）`:"");
    toast(sessionDead?"登录态失效，已停止：请重新扫码登录"
      :stopped?`已停止：成功 ${ok} 篇、失败 ${fail} 篇，剩 ${left} 篇未处理；再次点击可继续`
      :`完成：成功 ${ok} 篇${fail?`，失败 ${fail} 篇`:""}`,
      (sessionDead||stopped||fail)?"err":"ok");
    try{await loadDetailStatus();}catch(e){}
    b.classList.remove("busy");b.disabled=false;
    await new Promise(r=>setTimeout(r,1200));   // 留一点时间看到最终进度
    $("batchProg").hidden=true;
    batchRunning=false;batchStop=false;
  }
}
$("batchStop").onclick=()=>{if(!batchRunning)return;batchStop=true;
  $("batchTxt").textContent+=" · 停止中…";};
$("fetchAll").onclick=()=>runBatch("missing","fetchAll");
$("refetchAll").onclick=()=>runBatch("frozen","refetchAll");

/* 图文总表：与单篇明细复用同一份登录态，手动触发、不做定时任务 */
$("fetchTotal").onclick=async()=>{
  if(!(detailState.session||{}).valid){
    toast("请先点「登录态」扫码登录（或兜底粘贴 cURL）","err");return;
  }
  const b=$("fetchTotal");b.disabled=true;b.textContent="拉取中…";
  try{
    const r=await api("POST","/api/strategy/fetch-total",{days:30});
    if(!r.ok)throw new Error(r.error||"下载失败");
    const cols=r.columns||[];
    const noUrl=cols.length>0&&!cols.some(c=>/url|内容/i.test(String(c)));
    toast(`总表已导入：${r.rows||0} 行 / ${r.daily||0} 天 · msgid 台账 ${r.msgids||0} 条${noUrl?"（注意：未识别到「内容url」列）":""}`,"ok");
    console.log("[fetch-total]",r);
    await loadDetailStatus();               // 新补的 msgid 会刷新卡片按钮
  }catch(e){toast("拉取总表失败："+e.message,"err");}
  b.disabled=false;b.innerHTML=icon("download")+" 总表 30 天";
};

/* ---------- 扫码登录（主路径）：后端会话 + 前端轮询，cURL 仅作兜底 ---------- */
let scanSid="", scanTimer=null;

function scanReset(){
  if(scanTimer){clearInterval(scanTimer);scanTimer=null;}
  scanSid="";
  const img=$("scanQr");img.removeAttribute("src");img.style.display="none";
  $("scanPlaceholder").style.display="block";
  $("scanTip").className="scan-tip";
  $("scanTip").textContent="二维码有效期约 3 分钟";
  $("scanStart").disabled=false;
  $("scanStart").innerHTML=icon("key")+" 扫码登录";
  $("scanCancel").style.display="none";
  $("scanTrace").textContent="（暂无）";
}
function renderScanTrace(tr){
  const el=$("scanTrace");if(!el)return;
  el.textContent=(tr&&tr.length)?tr.map(x=>`[${x.t}] ${x.tag}: ${x.raw}`).join("\n"):"（暂无）";
}
async function startScan(){
  const b=$("scanStart");
  if(scanSid){try{await api("POST","/api/strategy/session/scan-cancel",{sid:scanSid});}catch(e){}}
  scanReset();
  b.disabled=true;b.innerHTML=icon("refresh")+" 正在生成…";
  try{
    const r=await api("POST","/api/strategy/session/scan-start",{timeout:180});
    if(!r.ok)throw new Error(r.error||"生成二维码失败");
    scanSid=r.sid;
    $("scanQr").src=r.qr;$("scanQr").style.display="block";
    $("scanPlaceholder").style.display="none";
    $("scanTip").textContent="请用微信扫码，并在手机上确认登录…";
    $("scanCancel").style.display="inline-flex";
    b.disabled=false;b.innerHTML=icon("refresh")+" 重新生成";
    scanTimer=setInterval(pollScan,1500);
    pollScan();
  }catch(e){scanReset();toast("扫码登录发起失败："+e.message,"err");}
}
async function pollScan(){
  if(!scanSid)return;
  let r;
  try{r=await api("GET","/api/strategy/session/scan-status?sid="+encodeURIComponent(scanSid));}
  catch(e){return;}                       // 单次网络抖动不打断，下一轮继续
  const t=$("scanTip");
  renderScanTrace(r.trace);                 // 每次轮询都刷新，证明电脑端确实在动
  const clock=new Date().toLocaleTimeString("zh-CN",{hour12:false});
  if(r.state==="waiting"){
    t.className="scan-tip";
    t.textContent=`等待扫码… 剩余 ${r.remaining||0}s\n轮询中 ${clock}`;
    return;
  }
  if(r.state==="scanned"||r.state==="confirming"){
    t.className="scan-tip";
    t.textContent=(r.error||"已扫码，正在完成登录…")+`\n${clock}`;
    return;
  }
  if(r.state==="ok"){
    if(scanTimer){clearInterval(scanTimer);scanTimer=null;}
    t.className="scan-tip ok";
    t.textContent=`登录成功 · token 尾号 ${r.tokenTail||""}`;
    $("scanCancel").style.display="none";
    $("scanStart").innerHTML=icon("key")+" 重新扫码";
    await loadDetailStatus();
    toast(`扫码登录成功 · token 尾号 ${r.tokenTail||""}`,"ok");
    return;
  }
  if(r.state==="cancelled"){scanReset();return;}
  if(scanTimer){clearInterval(scanTimer);scanTimer=null;}
  t.className="scan-tip err";
  t.textContent="未完成："+(r.error||"扫码已结束，请重新发起")+"\n可展开下方诊断信息查看原始响应";
  renderScanTrace(r.trace);
  $("scanCancel").style.display="none";
  $("scanStart").innerHTML=icon("refresh")+" 重新生成";
}
async function cancelScan(){
  if(scanSid){try{await api("POST","/api/strategy/session/scan-cancel",{sid:scanSid});}catch(e){}}
  scanReset();
}
function openSession(){
  $("sessMask").classList.add("show");renderDetailBar();loadAccountInfo();
  if(scanSid&&!scanTimer)scanTimer=setInterval(pollScan,1500);
}
async function loadAccountInfo(){
  try{
    const a=await api("GET","/api/account");
    $("acctAppId").textContent=a.configured?("尾号 "+a.appIdTail):"未配置（secrets.json 缺 appId）";
    $("acctBiz").textContent=a.hasBiz?("尾号 "+a.bizTail+" · 识别于 "+a.detectedAt):"尚未识别（导入 total_*.xls 后自动识别）";
  }catch(e){$("acctAppId").textContent="读取失败";$("acctBiz").textContent="读取失败";}
  loadMyIp(false);
}
async function loadMyIp(force){
  const ipEl=$("myIp"), errEl=$("myIpErr");
  ipEl.textContent="检测中…";errEl.textContent="";
  try{
    const r=await api("GET","/api/myip"+(force?"?force=1":""));
    if(r.ok&&r.ip){ipEl.textContent=r.ip+(r.cached?"（缓存）":"");}
    else{ipEl.textContent="获取失败";errEl.textContent=r.error||"未知原因";}
  }catch(e){ipEl.textContent="获取失败";errEl.textContent=e.message;}
}
$("myIpRefresh").onclick=()=>loadMyIp(true);
function closeSession(){
  $("sessMask").classList.remove("show");
  if(scanTimer){clearInterval(scanTimer);scanTimer=null;}  // 只停前端轮询，后端会话继续到成功/超时
}
$("sessionBtn").onclick=openSession;
$("sessMask").addEventListener("click",e=>{if(e.target.id==="sessMask")closeSession();});
$("scanStart").onclick=startScan;
$("scanCancel").onclick=cancelScan;
$("sessSave").onclick=async()=>{
  const curl=$("curlText").value.trim();
  if(!curl){toast("请先粘贴 Copy as cURL 内容","err");return;}
  try{
    const r=await api("POST","/api/strategy/session",{curl});
    if(!r.ok)throw new Error(r.error||"保存失败");
    toast(`登录态已保存 · token 尾号 ${r.tokenTail||""}`,"ok");
    $("curlText").value="";
    await loadDetailStatus();
  }catch(e){toast("保存失败："+e.message,"err");}
};
$("sessCheck").onclick=async()=>{
  try{
    const r=await api("POST","/api/strategy/session/check",{});
    toast(r.ok?`自检通过 · 返回 ${r.format||"xls"}（${r.bytes||0} 字节）`:"自检失败："+(r.error||"未知原因"),r.ok?"ok":"err");
  }catch(e){toast("自检失败："+e.message,"err");}
};

function markOn(){
  document.querySelectorAll("#list .item").forEach(el=>{
    el.classList.toggle("on",!!current&&Number(el.dataset.id)===current.id);
  });
}

function showEmpty(){
  current=null;
  previewMode=false;clearTimeout(tPvTimer);
  const f=$("frame");f.removeAttribute("srcdoc");f.src="about:blank";
  resetPvNote();$("tdBack").disabled=true;
  $("viewerPh").style.display="flex";
  $("viewerPh").textContent="从左侧选择一篇文章开始预览";
  metaState.empty=true;
  $("st").textContent="—";
  $("mdLink").style.display="none";
  $("delBtn").disabled=true;
  $("pubBtn").disabled=true;$("pubBtn").textContent="一键发布到公众号";
  markOn();
}

function select(id,scroll=true){
  const a=articles.find(x=>x.id===id);
  if(!a){showEmpty();return;}
  current=a;markOn();
  $("viewerPh").style.display="none";
  const f=$("frame");
  if(previewMode)showThemePreview();               // 处于主题预览时，换文章保持同一主题
  else{f.removeAttribute("srcdoc");f.src=a.htmlUrl||"about:blank";resetPvNote();}
  metaState.empty=false;
  metaState.title=a.title||''; metaState.subtitle=a.subtitle||''; metaState.summary=a.summary||'';
  metaState.date=a.date||''; metaState.published=!!a.published; metaState.id=a.id;
  metaState.tags=a.tags||[];
  $("mdLink").href=a.mdUrl||"#";
  $("mdLink").style.display=a.mdUrl?"inline-flex":"none";
  $("delBtn").disabled=false;
  $("pubBtn").disabled=!!a.published;
  $("pubBtn").textContent=a.published?"已发布":"一键发布到公众号";
  $("st").textContent=a.published
    ? `已发布到草稿箱 · ${esc(a.publishedAt||"")} · media_id ${esc(a.mediaId||"")}`
    : "待发布 · 尚未生成公众号草稿";
  history.replaceState(null,"","/manage?id="+id);
  if(scroll){const el=document.querySelector(`#list .item[data-id="${id}"]`);if(el)el.scrollIntoView({block:"nearest"});}
}

async function publish(){
  if(!current||current.published)return;
  const btn=$("pubBtn");btn.disabled=true;btn.textContent="发布中…";
  try{
    const res=await api("POST","/api/publish",{id:current.id});
    current.published=true;
    current.mediaId=res.media_id||"";
    current.publishedAt=new Date().toLocaleString("zh-CN",{hour12:false}).replace(/\//g,"-");
    toast("发布成功 · media_id: "+(res.media_id||""),"ok");
    $("hPub").textContent=articles.filter(a=>a.published).length;
    $("hUnpub").textContent=articles.filter(a=>!a.published).length;
    applyFilter();
    $("pubBtn").textContent="已发布";
    $("st").textContent=`已发布到草稿箱 · ${current.publishedAt} · media_id ${current.mediaId}`;
    $("meta").querySelector(".chip").className="chip pub";
    $("meta").querySelector(".chip").textContent="已发布";
  }catch(e){
    toast("发布失败: "+e.message,"err");
    btn.disabled=false;btn.textContent="一键发布到公众号";
  }
}

$("q").addEventListener("input",applyFilter);
$("seg").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  statusFilter=b.dataset.s;
  document.querySelectorAll("#seg button").forEach(x=>x.classList.toggle("on",x===b));
  applyFilter();
});
$("list").addEventListener("click",e=>{
  const btn=e.target.closest(".fetch");
  if(btn){                                   // 卡片按钮不触发选中文章
    if(btn.classList.contains("miss")){
      toast("该篇在 total_*.xls 里没有「内容url」：请重新导出覆盖该篇的总表并导入，msgid 会自动补齐","err");
      return;
    }
    if(!btn.disabled)doFetchOne(Number(btn.dataset.id),btn);
    return;
  }
  const it=e.target.closest(".item");if(it)select(Number(it.dataset.id),false);
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&$("delMask").classList.contains("show")){closeDelete();return;}
  if(e.key==="Escape"&&$("sessMask").classList.contains("show")){closeSession();return;}
  if(["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName))return;
  if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
  e.preventDefault();
  const i=filtered.findIndex(a=>current&&a.id===current.id);
  const n=e.key==="ArrowDown"?Math.min(filtered.length-1,i+1):Math.max(0,i-1);
  if(filtered[n])select(filtered[n].id);
});

// ---------- 删除文章 ----------
function openDelete(){
  if(!current){toast("请先从左侧选择一篇文章","err");return;}
  $("delTitle").textContent=current.title;
  $("delMask").classList.add("show");
}
function closeDelete(){$("delMask").classList.remove("show");}
async function doDelete(){
  if(!current)return;
  const id=current.id;
  const btn=$("delMask").querySelector("button.btn.d");
  btn.disabled=true;btn.textContent="删除中…";
  try{
    await api("DELETE","/api/article?id="+id);
    toast("已删除，文件已移入 .trash 可恢复","ok");
    closeDelete();
    history.replaceState(null,"","/manage");
    await load();
  }catch(e){toast("删除失败: "+e.message,"err");}
  finally{btn.disabled=false;btn.textContent="确认删除";}
}
$("delMask").addEventListener("click",e=>{if(e.target.id==="delMask")closeDelete();});

/* ================= 右侧主题抽屉 ================= */
function activeT(){return tDoc.themes.find(t=>t.id===tDoc.active);}
function editT(){return tDoc.themes.find(t=>t.id===tSel)||tDoc.themes[0]||{tokens:{}};}
function swatchBar(t){return ["accent","accent2","heroBg","codeBg","summaryBg"]
  .map(k=>`<i style="background:${esc((t.tokens||{})[k]||"#223")}"></i>`).join("");}
function markTDirty(){tDirty=true;$("tdDirty").style.display="inline-block";}
function markTClean(){tDirty=false;$("tdDirty").style.display="none";}
function resetPvNote(){
  const n=$("tdPvNote");n.className="td-note";
  n.textContent="网页版原文 · 点卡片按公众号版预览（不改文件）";
}

function renderThemeList(){
  themeListState.cards=tDoc.themes.map(t=>{
    const isSel=t.id===tSel,isAct=t.id===tDoc.active;
    return { id:t.id, name:t.name||'', desc:t.desc||'自定义主题', sel:isSel, active:isAct,
      swatches:["accent","accent2","heroBg","codeBg","summaryBg"].map(k=>(t.tokens||{})[k]||"#223"),
      tip:isAct?'启用中':isSel?'编辑中':'点击预览' };
  });
  themeListState.empty=!tDoc.themes.length;
  themeListState.current="当前启用："+((activeT()||{}).name||"—");
  $("tdCur").textContent=themeListState.current;
}
function renderThemeTokens(){
  const t=editT();
  tokenState.groups=(tSchema.groups||[]).map(g=>({
    label:g.label,
    tokens:g.tokens.map(k=>{
      const v=(t.tokens||{})[k.key]||tSchema.defaults[k.key]||"#000000";
      return { key:k.key, label:k.label, type:k.type||'text', value:v };
    })
  }));
}

// 主题 token 输入（供 Vue @input 调用）：同步同 key 的两个 input，写回引擎态
function onTokenInput(key:string, value:string, srcInput:HTMLInputElement){
  const v=value.trim();
  document.querySelectorAll<HTMLInputElement>(`#tdToks input[data-k="${key}"]`)
    .forEach(x=>{if(x!==srcInput)x.value=v;});
  tokenState.groups.forEach(g=>g.tokens.forEach(tk=>{if(tk.key===key)tk.value=v;}));
  const t=editT();t.tokens=t.tokens||{};t.tokens[key]=v;
  markTDirty();renderThemeList();
  if(previewMode)showThemePreview();
}
async function loadThemes(){
  try{
    const d=await api("GET","/api/themes");
    tDoc={active:d.active,themes:d.themes};
    tSchema=d.schema||{groups:[],defaults:{}};
    tSel=d.active;
    renderThemeList();renderThemeTokens();markTClean();
  }catch(e){toast("主题载入失败: "+e.message,"err");}
}

/* 主预览区临时切成公众号版（srcdoc，不写任何文件） */
function showThemePreview(){
  if(!current){toast("请先从左侧选择一篇文章","err");return;}
  clearTimeout(tPvTimer);
  tPvTimer=setTimeout(async()=>{
    try{
      const d=await api("POST","/api/themes/preview",
        {tokens:editT().tokens||{},articleId:current.id});
      previewMode=true;
      const f=$("frame");f.removeAttribute("src");f.srcdoc=d.html;
      const n=$("tdPvNote");n.className="td-note pvon";
      n.innerHTML=icon("layers")+` 公众号版预览 · ${editT().name||""} · 仅预览不改文件`;
      $("tdBack").disabled=false;
    }catch(e){toast("主题预览失败: "+e.message,"err");}
  },260);
}
function showWeb(){
  previewMode=false;clearTimeout(tPvTimer);
  const f=$("frame");f.removeAttribute("srcdoc");
  f.src=current?(current.htmlUrl||"about:blank"):"about:blank";
  resetPvNote();
  $("tdBack").disabled=true;
}
$("tdPv").onclick=showThemePreview;
$("tdBack").onclick=showWeb;
$("tdList").addEventListener("click",e=>{
  const card=e.target.closest(".tcard2");if(!card)return;
  if(e.target.dataset.op==="activate"){tDoc.active=card.dataset.id;markTDirty();}
  tSel=card.dataset.id;
  renderThemeList();renderThemeTokens();showThemePreview();
});
async function saveThemes(){
  const b=$("tdSave");b.disabled=true;b.textContent="保存中…";
  try{
    const saved=await api("PUT","/api/themes",{active:tDoc.active,themes:tDoc.themes});
    tDoc={active:saved.active,themes:saved.themes};
    if(!tDoc.themes.some(t=>t.id===tSel))tSel=saved.active;  // 保存后仍停留在正在编辑的主题
    const a=activeT();if(a)await api("PUT","/api/config",{themeName:a.name});
    renderThemeList();renderThemeTokens();markTClean();
    toast("主题已保存 · 下次生成 / 发布自动生效","ok");
  }catch(e){toast("保存失败: "+e.message,"err");}
  finally{b.disabled=false;b.textContent="保存主题";}
}
$("tdSave").onclick=saveThemes;

/* 收起 / 展开：默认展开，向右滑出；记住上次状态 */
const TH_KEY="wb.manage.theme.open";
function setThemeOpen(open,remember){
  $("viewer").classList.toggle("theme-open",open);
  if(remember)try{localStorage.setItem(TH_KEY,open?"1":"0");}catch(e){}
}
let thOpen=true;
try{thOpen=localStorage.getItem(TH_KEY)!=="0";}catch(e){}
setThemeOpen(thOpen,false);
$("tdCollapse").onclick=()=>setThemeOpen(false,true);
$("tdHandle").onclick=()=>setThemeOpen(true,true);
window.addEventListener("beforeunload",e=>{if(tDirty){e.preventDefault();e.returnValue="";}});

injectIcons();
load();
loadThemes();
loadDetailStatus();


// Vue 组件事件入口：替代模板内联 onclick
export function vueOnTokenInput(key: string, value: string, el: HTMLInputElement) {
  onTokenInput(key, value, el)
}
export function vueLoad() { return load(); }
export function vueOpenDelete() { openDelete(); }
export function vueCloseDelete() { closeDelete(); }
export function vueDoDelete() { return doDelete(); }
export function vuePublish() { return publish(); }
export function vueCloseSession() { closeSession(); }

export function installGlobals() {
  (window as any).icon = icon;
  (window as any).injectIcons = injectIcons;
  (window as any).loadQueue = loadQueue;
  (window as any).saveQueue = saveQueue;
  (window as any).esc = esc;
  (window as any).toast = toast;
  (window as any).applyPreviewTheme = applyPreviewTheme;
  (window as any).load = load;
  (window as any).applyFilter = applyFilter;
  (window as any).renderList = renderList;
  (window as any).fetchChip = fetchChip;
  (window as any).loadDetailStatus = loadDetailStatus;
  (window as any).renderDetailBar = renderDetailBar;
  (window as any).doFetchOne = doFetchOne;
  (window as any).batchProgress = batchProgress;
  (window as any).runBatch = runBatch;
  (window as any).scanReset = scanReset;
  (window as any).renderScanTrace = renderScanTrace;
  (window as any).startScan = startScan;
  (window as any).pollScan = pollScan;
  (window as any).cancelScan = cancelScan;
  (window as any).openSession = openSession;
  (window as any).loadAccountInfo = loadAccountInfo;
  (window as any).loadMyIp = loadMyIp;
  (window as any).closeSession = closeSession;
  (window as any).markOn = markOn;
  (window as any).showEmpty = showEmpty;
  (window as any).select = select;
  (window as any).publish = publish;
  (window as any).openDelete = openDelete;
  (window as any).closeDelete = closeDelete;
  (window as any).doDelete = doDelete;
  (window as any).activeT = activeT;
  (window as any).editT = editT;
  (window as any).swatchBar = swatchBar;
  (window as any).markTDirty = markTDirty;
  (window as any).markTClean = markTClean;
  (window as any).resetPvNote = resetPvNote;
  (window as any).renderThemeList = renderThemeList;
  (window as any).renderThemeTokens = renderThemeTokens;
  (window as any).loadThemes = loadThemes;
  (window as any).showThemePreview = showThemePreview;
  (window as any).showWeb = showWeb;
  (window as any).saveThemes = saveThemes;
  (window as any).setThemeOpen = setThemeOpen;
}
