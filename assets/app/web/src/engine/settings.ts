// @ts-nocheck — 由已上线单文件脚本机械平移；类型约束在 api.ts/types.ts 层
import { api as sharedApi } from '../api'
import { tagState, themeState, stTokenState, articleOptions, sysState, contractState } from './storeSt'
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
function injectIcons(){
  document.querySelectorAll("[data-ic]").forEach(e=>{
    e.insertAdjacentHTML("afterbegin",icon(e.dataset.ic)+" ");
    e.removeAttribute("data-ic");
  });
}
injectIcons();
let cfg={}, themes={active:"",themes:[]}, schema={groups:[],defaults:{}},
    selected="", articles=[], dirty=false, pvTimer=null, sys={};

function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function toast(msg,err){const t=$("toast");t.textContent=msg;t.className="toast show"+(err?" err":"");
  clearTimeout(t._t);t._t=setTimeout(()=>t.className="toast",2600);}
function markDirty(){dirty=true;$("hdDirty").textContent="有未保存改动";$("hdDirty").style.color="var(--warn)";}
function markClean(){dirty=false;$("hdDirty").textContent="已保存";$("hdDirty").style.color="";}
async function api(m,u,b){const o={method:m,headers:{}};
  if(b!==undefined){o.headers["Content-Type"]="application/json";o.body=JSON.stringify(b);}
  const r=await fetch(u,o);let d;try{d=await r.json();}catch(e){d={};}
  if(!r.ok)throw new Error(d.error||("HTTP "+r.status));return d;}
function stepNum(id,d){const e=$(id);const v=Math.max(Number(e.min)||0,(Number(e.value)||0)+d);
  e.value=v;markDirty();}
function toggleSecret(){const e=$("cfg_appSecret");const show=e.type==="password";
  e.type=show?"text":"password";$("eyeSlash").style.display=show?"none":"";}

/* ---------- 配置表单 ---------- */
let topicTags=[];
function renderTags(){
  tagState.tags=topicTags.slice();
}
// 删除标签（供 Vue @click 调用）
function onTagRemove(i:number){topicTags.splice(i,1);renderTags();markDirty();}
$("tagInput").addEventListener("keydown",e=>{
  if(e.key!=="Enter")return;e.preventDefault();
  const v=e.target.value.trim();if(!v)return;
  v.split(/[，,]/).map(x=>x.trim()).filter(Boolean).forEach(x=>{if(!topicTags.includes(x))topicTags.push(x);});
  e.target.value="";renderTags();markDirty();});

function fillConfig(){
  topicTags=Array.isArray(cfg.topics)?cfg.topics.slice():[];renderTags();
  $("cfg_audience").value=cfg.audience||"";
  $("cfg_author").value=cfg.author||"";
  const wr=cfg.wordRange||[1200,2500];$("cfg_wmin").value=wr[0];$("cfg_wmax").value=wr[1];
  $("cfg_imageStyle").value=cfg.imageStyle||"";
  $("cfg_skipImages").checked=!!cfg.skipImages;
  $("cfg_autoPublish").checked=!!cfg.autoPublish;
  $("cfg_publishTarget").value=cfg.publishTarget||"wechat";
  if(!$("cfg_publishTarget").value)$("cfg_publishTarget").value="wechat";
  $("cfg_appId").value=cfg.appId||"";$("cfg_appSecret").value=cfg.appSecret||"";
  $("cfg_appSecret").type="password";$("eyeSlash").style.display="";
  // 凭据脱敏：掩码值表示已配置；保存时后端检测到掩码会保留原值，清空才是删除。
  const secHint=$("cfg_appSecret").closest(".fld")?.querySelector(".hint");
  if(secHint && cfg._secretsConfigured) secHint.textContent="已配置（脱敏）。不改则保留原值；清空则删除。";
  $("cfg_wechatAccountId").value=cfg.wechatAccountId||"";
  // G3 文末增长组件：缺省文案由服务端 config 提供，这里只回填用户输入
  const g=cfg.growth||{};
  $("cfg_growthEnabled").checked=g.enabled!==false;
  $("cfg_growthFollow").value=g.followText||"";
  $("cfg_growthSeries").value=g.seriesText||"";
  $("cfg_growthEngage").value=g.engageText||"";
  $("cfg_themeName").value=cfg.themeName||"";
  $("cfg_themeName").placeholder="保存后自动写入："+((activeTheme()||{}).name||"—");
}
function collectConfig(){
  cfg.topics=topicTags.slice();
  cfg.audience=$("cfg_audience").value.trim();
  cfg.author=$("cfg_author").value.trim();
  cfg.wordRange=[Number($("cfg_wmin").value)||1200,Number($("cfg_wmax").value)||2500];
  cfg.imageStyle=$("cfg_imageStyle").value.trim();
  cfg.skipImages=$("cfg_skipImages").checked;
  cfg.autoPublish=$("cfg_autoPublish").checked;
  cfg.publishTarget=$("cfg_publishTarget").value;
  cfg.appId=$("cfg_appId").value.trim();cfg.appSecret=$("cfg_appSecret").value.trim();
  cfg.wechatAccountId=$("cfg_wechatAccountId").value.trim();
  cfg.growth=cfg.growth||{};
  cfg.growth.enabled=$("cfg_growthEnabled").checked;
  cfg.growth.followText=$("cfg_growthFollow").value.trim();
  cfg.growth.seriesText=$("cfg_growthSeries").value.trim();
  cfg.growth.engageText=$("cfg_growthEngage").value.trim();
  const t=activeTheme();cfg.themeName=t?t.name:"";
  $("cfg_themeName").value=cfg.themeName;
}
document.querySelectorAll("main input,main select").forEach(el=>{
  el.addEventListener("input",markDirty);el.addEventListener("change",markDirty);});

/* ---------- 主题 ---------- */
function editing(){return themes.themes.find(t=>t.id===selected)||themes.themes[0]||{tokens:{}};}
function activeTheme(){return themes.themes.find(t=>t.id===themes.active);}
function swatch(t){return ["accent","accent2","heroBg","codeBg","summaryBg"]
  .map(k=>`<i style="background:${esc((t.tokens||{})[k]||"#223")}"></i>`).join("");}
function renderThemes(){
  themeState.cards=themes.themes.map(t=>{
    const isSel=t.id===selected,isAct=t.id===themes.active;
    return { id:t.id, name:t.name||'', desc:t.desc||'自定义主题', sel:isSel, active:isAct,
      swatches:["accent","accent2","heroBg","codeBg","summaryBg"].map(k=>(t.tokens||{})[k]||"#223") };
  });
  themeState.current="当前启用："+((activeTheme()||{}).name||"—");
  $("activeChip").textContent=themeState.current;
  const cur=editing();themeState.delDisabled=!!cur.builtin||themes.themes.length<=1;
  $("delThemeBtn").disabled=themeState.delDisabled;
}
// 主题卡操作（供 Vue @click 调用）
function onThemeOp(id:string, op:string){
  if(op==="activate"){themes.active=id;markDirty();}
  selected=id;fillThemeMeta();renderThemes();renderTokens();refreshPreview();updateHeader();
}
function fillThemeMeta(){
  const t=editing();$("thName").value=t.name||"";$("thDesc").value=t.desc||"";
  $("thName").disabled=!!t.builtin;$("thDesc").disabled=!!t.builtin;
}
$("thName").addEventListener("input",e=>{const t=editing();if(!t.builtin){t.name=e.target.value;markDirty();renderThemes();}});
$("thDesc").addEventListener("input",e=>{const t=editing();if(!t.builtin){t.desc=e.target.value;markDirty();}});

function renderTokens(){
  const t=editing();
  stTokenState.groups=(schema.groups||[]).map(g=>({
    label:g.label,
    tokens:g.tokens.map(k=>{
      const v=(t.tokens||{})[k.key]||schema.defaults[k.key]||"#000000";
      return { key:k.key, label:k.label, type:k.type||'text', value:v };
    })
  }));
}
// token 输入（供 Vue @input 调用）
function onTokenInput(key:string, value:string, src:HTMLInputElement){
  const val=value.trim();
  document.querySelectorAll<HTMLInputElement>(`#tokenBox input[data-k="${key}"]`)
    .forEach(x=>{if(x!==src)x.value=val;});
  stTokenState.groups.forEach(g=>g.tokens.forEach(tk=>{if(tk.key===key)tk.value=val;}));
  const t=editing();t.tokens=t.tokens||{};t.tokens[key]=val;
  markDirty();refreshPreview();renderThemes();
}
function newTheme(){
  const src=editing();const n=themes.themes.filter(t=>!t.builtin).length+1;
  const id="custom-"+Date.now().toString(36);
  themes.themes.push({id,name:"自定义主题 "+n,desc:"由「"+(src.name||"主题")+"」复制",
    builtin:false,tokens:Object.assign({},schema.defaults,src.tokens||{})});
  selected=id;fillThemeMeta();renderThemes();renderTokens();refreshPreview();markDirty();
  toast("已复制新建主题，可自由改色与重命名");
}
function deleteTheme(){
  const t=editing();if(t.builtin)return;
  if(!confirm(`确定删除主题「${t.name}」？删除后需点「保存全部设置」才会写入文件。`))return;
  themes.themes=themes.themes.filter(x=>x.id!==t.id);
  if(themes.active===t.id)themes.active=themes.themes[0].id;
  selected=themes.active;fillThemeMeta();renderThemes();renderTokens();refreshPreview();markDirty();
  toast("已删除（保存后生效）");
}
function resetTokens(){
  const t=editing();t.tokens=Object.assign({},schema.defaults);
  renderTokens();renderThemes();refreshPreview();markDirty();toast("已恢复默认配色");
}

/* ---------- 预览 ---------- */
function refreshPreview(now){
  clearTimeout(pvTimer);
  const run=async()=>{
    try{
      const body={tokens:editing().tokens||{}};
      const v=$("pvArticle").value;if(v!=="")body.articleId=Number(v);
      const d=await api("POST","/api/themes/preview",body);
      $("pvFrame").srcdoc=d.html;$("pvLabel").textContent=d.label||"示例文章";
    }catch(e){toast("预览失败: "+e.message,true);}
  };
  if(now)run();else pvTimer=setTimeout(run,320);
}
$("pvArticle").addEventListener("change",()=>refreshPreview(true));

/* ---------- 系统面板 ---------- */
async function fillSystem(){
  try{
    const [s,st]=await Promise.all([api("GET","/api/system"),api("GET","/api/stats")]);
    sys=s;
    sysState.kv=[
      ["文章总数",s.articles+" 篇"],
      ["当前主题",(activeTheme()||{}).name||s.activeTheme||"—"],
      ["传播数据源",s.statsSource==="csv"?"后台导出文件":"仅本地指标"],
      ["传播明细",`${(st.articles||[]).length} 条`],
      ["快照更新于",st.updatedAt||"—"],
      ["服务目录",s.serverDir||"—"],
      ["定时任务","每日 09:00 · ACTIVE（生成 + 自动建草稿）"],
    ];
    const pl=(s.series&&(s.series.pillars||s.series))||{};
    sysState.series=Object.keys(pl).length?Object.entries(pl).map(([k,v])=>{
      const name=String(v&&(v.name||v.label)||k);
      const cnt=v&&(v.count!=null?v.count:(v.written!=null?v.written:"—"));
      return [`支柱 ${k}`,`${name} · 已写 ${cnt} 篇`] as [string,string];})
      :[["—","series_state.json 暂无支柱统计"] as [string,string]];
    sysState.keys=(s.configKeys||[]).slice();
  }catch(e){sysState.kv=[["读取失败",e.message]];}
}
async function quickClear(){
  if(!confirm("清除已导入的后台数据？本地指标不受影响。"))return;
  try{await api("POST","/api/stats/clear",{});toast("已清除导入数据");fillSystem();}
  catch(e){toast("清除失败: "+e.message,true);}
}

/* ---------- 保存 / 载入 ---------- */
function updateHeader(){const t=activeTheme();$("hdTheme").textContent=t?t.name:"—";}
async function saveAll(){
  try{
    collectConfig();
    if(Number(cfg.wordRange[0])>Number(cfg.wordRange[1]))throw new Error("字数下限不能大于上限");
    await api("PUT","/api/config",cfg);
    const saved=await api("PUT","/api/themes",{active:themes.active,themes:themes.themes});
    themes={active:saved.active,themes:saved.themes};
    selected=saved.active;fillThemeMeta();renderThemes();renderTokens();
    updateHeader();fillSystem();refreshPreview(true);markClean();
    toast("设置已保存，下一次生成/发布自动生效");
  }catch(e){toast("保存失败: "+e.message,true);}
}
const STATUS_TEXT={live:"真生效",partial:"仅展示",derived:"派生只读"};
function fillContract(contract){
  contractState.rows=Object.entries(contract||{}).map(([key,v])=>({
    key, status:v.status||"partial", statusText:STATUS_TEXT[v.status]||v.status||"未知",
    consumer:v.consumer||"—", effect:v.effect||"—"
  }));
}
async function loadAll(){
  try{
    const [c,t,a,ct]=await Promise.all([
      api("GET","/api/config"),api("GET","/api/themes"),api("GET","/api/articles"),
      api("GET","/api/config/contract").catch(()=>({contract:{}}))
    ]);
    cfg=c;themes={active:t.active,themes:t.themes};schema=t.schema||{groups:[],defaults:{}};
    articles=a;selected=t.active;
    articleOptions.list=a.map(x=>({id:x.id,label:`${x.date} · ${String(x.title||'').slice(0,26)}`}));
    fillContract(ct.contract);
    fillConfig();fillThemeMeta();renderThemes();renderTokens();updateHeader();
    refreshPreview(true);fillSystem();markClean();
  }catch(e){toast("载入失败: "+e.message,true);}
}

/* ---------- 导航（支持 ?sec=theme 深链） ---------- */
function goSec(key){
  const btn=document.querySelector(`.navitem[data-sec="${key}"]`);
  if(!btn||!$("sec-"+key))return;
  document.querySelectorAll(".navitem").forEach(x=>x.classList.remove("on"));btn.classList.add("on");
  document.querySelectorAll(".sec").forEach(s=>s.classList.remove("on"));
  $("sec-"+key).classList.add("on");
  if(key==="theme")refreshPreview(true);
  if(key==="system")fillSystem();
}
document.querySelectorAll(".navitem").forEach(b=>b.onclick=()=>goSec(b.dataset.sec));
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
loadAll().then(()=>{
  const s=new URLSearchParams(location.search).get("sec");
  if(s)goSec(s);
});


// Vue 组件事件入口：替代模板内联 onclick 与列表事件
export function vueOnTagRemove(i: number) { onTagRemove(i); }
export function vueOnThemeOp(id: string, op: string) { onThemeOp(id, op); }
export function vueOnTokenInput(key: string, value: string, el: HTMLInputElement) { onTokenInput(key, value, el); }
export function vueLoadAll() { return loadAll(); }
export function vueSaveAll() { return saveAll(); }
export function vueStepNum(id: string, d: number) { stepNum(id, d); }
export function vueToggleSecret() { toggleSecret(); }
export function vueNewTheme() { newTheme(); }
export function vueResetTokens() { resetTokens(); }
export function vueDeleteTheme() { deleteTheme(); }
export function vueRefreshPreview() { refreshPreview(true); }
export function vueQuickClear() { return quickClear(); }

export function installGlobals() {
  (window as any).icon = icon;
  (window as any).injectIcons = injectIcons;
  (window as any).esc = esc;
  (window as any).toast = toast;
  (window as any).markDirty = markDirty;
  (window as any).markClean = markClean;
  (window as any).api = api;
  (window as any).stepNum = stepNum;
  (window as any).toggleSecret = toggleSecret;
  (window as any).renderTags = renderTags;
  (window as any).fillConfig = fillConfig;
  (window as any).collectConfig = collectConfig;
  (window as any).editing = editing;
  (window as any).activeTheme = activeTheme;
  (window as any).swatch = swatch;
  (window as any).renderThemes = renderThemes;
  (window as any).fillThemeMeta = fillThemeMeta;
  (window as any).renderTokens = renderTokens;
  (window as any).newTheme = newTheme;
  (window as any).deleteTheme = deleteTheme;
  (window as any).resetTokens = resetTokens;
  (window as any).refreshPreview = refreshPreview;
  (window as any).fillSystem = fillSystem;
  (window as any).quickClear = quickClear;
  (window as any).updateHeader = updateHeader;
  (window as any).saveAll = saveAll;
  (window as any).loadAll = loadAll;
  (window as any).goSec = goSec;
}
