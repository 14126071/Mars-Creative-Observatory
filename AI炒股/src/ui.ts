type EventRow={id:string;symbol:string;market:string;title:string;fact:string;reason:string;direction:string;confidence:string;publisher:string;url:string;publishedAt:string;assessedAt:string;thresholdBps:number;retroactive?:boolean;nextQuoteAt?:string};
type Review={eventId:string;window:string;checkedAt:string;state:string;relativeState?:string;reason?:string;stockBps?:number;benchmarkBps?:number;excessBps?:number;start?:{asOf:string;provider:string};end?:{asOf:string}};
type Score={publisher:string;eventType:string;market:string;window:string;n:number;hits:number;misses:number;weak:number;pending:number;weight:number|null};
type Fact={eventId:string;state:string;checkedAt:string;note:string;evidenceUrl?:string};
type Briefing={id:string;sentAt:string;slot:string;content:string};
type Snapshot={events:EventRow[];reviews:Review[];facts?:Fact[];briefings?:Briefing[];sources:Score[]};
const WINDOW:Record<string,string>={'next-run':'下一档','same-session':'本交易日','1-session':'后 1 个交易日','3-sessions':'后 3 个交易日'};
const STATE:Record<string,string>={hit:'吻合',miss:'不符',neutral:'幅度不足',pending:'待核验',unscored:'不评分'};
const DIR:Record<string,string>={up:'偏正面',down:'偏负面',neutral:'中性',unclear:'方向不明'};
const confidence:Record<string,string>={high:'高',medium:'中',low:'低'};
const dateFmt=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const dayFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const fmt=(t:string)=>Number.isFinite(Date.parse(t))?dateFmt.format(new Date(t))+' 北京时间':'未知时间';
const timeFmt=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false});
const briefTime=(t:string)=>timeFmt.format(new Date(t))+' 北京时间';
const day=(t:string)=>dayFmt.format(new Date(t));
const pct=(n:number|undefined)=>n===undefined?'—':(n>0?'+':'')+(n/100).toFixed(2)+'%';
function el<K extends keyof HTMLElementTagNameMap>(tag:K,value?:unknown,cls?:string){
 const e=document.createElement(tag); if(value!==undefined)e.textContent=String(value); if(cls)e.className=cls; return e;
}
const eventsPane=document.querySelector<HTMLDivElement>('#cards')!;
const s=document.querySelector<HTMLSelectElement>('#symbol')!;
const d=document.querySelector<HTMLSelectElement>('#date')!;
const dataset=document.querySelector('#dataset')!;
const status=document.querySelector('#status')!;
const body=document.querySelector('#source-rows')!;
function ensure(value:unknown):Snapshot{
 if(!value||typeof value!=='object')throw new Error('文件不是有效快照');
 const a=value as Snapshot;
 if(!Array.isArray(a.events)||!Array.isArray(a.reviews)||!Array.isArray(a.sources)
 ||a.events.some(e=>!e||typeof e.id!=='string'||typeof e.title!=='string'||typeof e.symbol!=='string'||!Number.isFinite(Date.parse(e.assessedAt)))
 ||a.reviews.some(r=>!r||typeof r.eventId!=='string'||typeof r.window!=='string'||!Number.isFinite(Date.parse(r.checkedAt)))
 ||a.sources.some(r=>!r||typeof r.publisher!=='string'||typeof r.n!=='number'||(r.weight!==null&&typeof r.weight!=='number'))
 ||(a.facts!==undefined&&(!Array.isArray(a.facts)||a.facts.some(r=>!r||typeof r.eventId!=='string'||typeof r.note!=='string'||!Number.isFinite(Date.parse(r.checkedAt))))))
 throw new Error('需要由 report export 生成的文件');
 return a;
}
let data:Snapshot={events:[],reviews:[],sources:[]};
const latestBrief=document.querySelector('#latest-brief')!;
const archive=document.querySelector('#briefing-rows')!;
const history=document.querySelector<HTMLElement>('#brief-history')!;
const historyHeading=document.querySelector<HTMLElement>('#history-title')!;
const historyLink=document.querySelector<HTMLButtonElement>('#history-link')!;
historyLink.addEventListener('click',()=>historyHeading.focus());

function createPager(id:string,renderPage:()=>void){
 const nav=document.querySelector<HTMLElement>(id)!;
 const prev=el('button','上一页');
 const next=el('button','下一页');
 const status=el('span');
 status.setAttribute('aria-live','polite');
 nav.append(prev,status,next);
 let page=1, pages=1;
 function move(step:number){
   if(page+step<1||page+step>pages)return;
   page+=step;
   renderPage();
 }
 prev.type=next.type='button';
 prev.addEventListener('click',()=>move(-1));
 next.addEventListener('click',()=>move(1));
 return {
   reset(){page=1;},
   slice<T>(items:T[],size:number){
     pages=Math.max(1,Math.ceil(items.length/size));
     page=Math.min(page,pages);
     nav.hidden=pages===1;
     status.textContent=page+' / '+pages+' 页';
     prev.setAttribute('aria-disabled',String(page===1));
     next.setAttribute('aria-disabled',String(page===pages));
     return items.slice((page-1)*size,page*size);
   }
 };
}
const briefPager=createPager('#brief-pages',renderBriefs);
const eventPager=createPager('#event-pages',renderEvents);
function loadSnapshot(next:Snapshot,label:string){
 data=next;dataset.textContent=label;
 briefPager.reset();eventPager.reset();
 s.replaceChildren(new Option('全部标的',''),...[...new Set(data.events.map(r=>r.symbol))].sort().map(x=>new Option(x,x)));
 d.replaceChildren(new Option('全部日期',''),...[...new Set(data.events.map(r=>day(r.assessedAt)))].sort().reverse().map(x=>new Option(x,x)));
 render();
}
function briefContent(raw:string){
 const content=el('div',undefined,'brief-copy');
 for(const paragraph of raw.trim().split(/\r?\n\s*\r?\n/)){
   const block=el('p',undefined,'plaintext');
   for(const [index,part] of paragraph.split(/(https?:[^\s]+)/g).entries()){
     if(index%2===0){block.append(part);continue;}
     const link=el('a',part);
     link.href=part;link.rel='noopener noreferrer';link.target='_blank';
     block.append(link);
   }
   content.append(block);
 }
 return content;
}
function renderBriefs(){
 const saved=Array.isArray(data.briefings)?data.briefings.filter(b=>b && typeof b.content==='string' && Number.isFinite(Date.parse(b.sentAt))):[];
 saved.sort((a,b)=>Date.parse(b.sentAt)-Date.parse(a.sentAt));
 const [latest,...older]=saved;
 latestBrief.replaceChildren();
 if(latest){
   const article=el('article',undefined,'entry featured-brief');
   article.append(el('h3',latest.slot||'简报'),el('p',day(latest.sentAt)+' · '+briefTime(latest.sentAt),'help'),briefContent(latest.content));
   latestBrief.append(article);
 }else{
   latestBrief.append(el('p','暂无简报。','help'));
 }
 history.hidden=historyLink.hidden=older.length===0;
 const byDay=new Map<string,Briefing[]>();
 for(const brief of older){
   const date=day(brief.sentAt);
   if(!byDay.has(date))byDay.set(date,[]);
   byDay.get(date)!.push(brief);
 }
 archive.replaceChildren();
 for(const [date,briefs] of briefPager.slice([...byDay],5)){
   const group=el('section',undefined,'brief-day');
   group.append(el('h3',date));
   for(const brief of briefs){
     const item=el('details',undefined,'brief-item');
     const summary=el('summary');
     summary.append(el('span',brief.slot||'简报'),el('small',briefTime(brief.sentAt)));
     item.append(summary,briefContent(brief.content));
     group.append(item);
   }
   archive.append(group);
 }
}
function renderEvents(){
 const rows=data.events.filter(r=>(!s.value||s.value===r.symbol)&&(!d.value||d.value===day(r.assessedAt))).sort((a,b)=>Date.parse(b.assessedAt)-Date.parse(a.assessedAt));
 eventsPane.replaceChildren();
 if(!rows.length)eventsPane.append(el('p',data.events.length?'没有符合条件的记录。':'暂无已归档的标的判断。','help'));
 for(const e of eventPager.slice(rows,10)){
   const article=el('article',undefined,'entry');
   const meta=el('div',undefined,'meta');
   meta.append(el('span',e.symbol,'badge'),el('span',fmt(e.assessedAt)),el('span',(DIR[e.direction]||'方向不明')+' · 判断置信度：'+(confidence[e.confidence]||'未知')));
   article.append(meta,el('h3',e.title),el('p',e.fact),el('div','原判断：'+e.reason,'reason'));
   try{const u=new URL(e.url);if(['https:','http:'].includes(u.protocol)){
      const link=el('a',e.publisher+' · '+fmt(e.publishedAt),'evidence');link.href=u.href;link.rel='noopener noreferrer';link.target='_blank';article.append(link);
   }}catch{}
   const fact=(data.facts||[]).filter(f=>f.eventId===e.id).sort((a,b)=>Date.parse(b.checkedAt)-Date.parse(a.checkedAt))[0];
   if(fact){
     const line=el('p','事实核验：'+(({confirmed:'已证实',contradicted:'与后续证据不符',pending:'待确认'} as Record<string,string>)[fact.state]||'待确认')+' · '+fact.note);
     try{const url=new URL(fact.evidenceUrl||'');if(['https:','http:'].includes(url.protocol)){const a=el('a',' 核验证据');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';line.append(a);}}catch{}
     article.append(line);
   }
   const latest=new Map<string,Review>();
   for(const r of data.reviews.filter(r=>r.eventId===e.id).sort((a,b)=>Date.parse(a.checkedAt)-Date.parse(b.checkedAt)))latest.set(r.window,r);
   const list=el('ul',undefined,'outcomes');
   const has=Object.keys(WINDOW).filter(k=>k!=='next-run'||e.nextQuoteAt||latest.has(k)).map(k=>{
     const r=latest.get(k), item=el('li');
     item.append(el('strong',WINDOW[k]),el('span',r?STATE[r.state]||'待核验':e.retroactive?'补录 · 不计分':'待核验','badge '+(r?.state||'')));
     if(r?.stockBps!==undefined){
       item.append(el('div','实际 '+pct(r.stockBps)+' · 基准 '+pct(r.benchmarkBps)+' · 超额 '+pct(r.excessBps)+'（'+(STATE[r.relativeState||'']||'—')+'）'));
       if(r.start && r.end)item.append(el('small',fmt(r.start.asOf)+' 至 '+fmt(r.end.asOf)+' · '+r.start.provider));
     }else if(r?.reason)item.append(el('small',r.reason));
     else if(k==='next-run'&&e.nextQuoteAt)item.append(el('small','锁定报价时点 '+fmt(e.nextQuoteAt)));
     return item;
   });
   list.append(...has);article.append(list);eventsPane.append(article);
 }
}
function renderSources(){
 body.replaceChildren();
 for(const b of data.sources){
   const tr=el('tr');
   for(const x of [b.publisher,b.eventType+'／'+b.market,WINDOW[b.window]||b.window,b.n,b.hits+'／'+b.misses+'／'+b.weak,b.pending,b.weight===null?'样本不足':b.weight+' / 100'])tr.append(el('td',x));
   body.append(tr);
 }
 if(!data.sources.length){const tr=el('tr'),td=el('td','暂无可评分来源。');td.colSpan=7;tr.append(td);body.append(tr);}
}
function render(){
 renderBriefs();
 renderEvents();
 renderSources();
}
function filterEvents(){
 eventPager.reset();
 renderEvents();
}
s.addEventListener('change',filterEvents);
d.addEventListener('change',filterEvents);
const fileInput=document.querySelector<HTMLInputElement>('#file')!;
let importStarted=false;
fileInput.addEventListener('change',async ()=>{
 const file=fileInput.files?.[0];
 if(!file)return;
 importStarted=true;
 try{
   if(file.size>20*1024*1024)throw new Error('快照超过 20 MB，请缩小日期范围');
   loadSnapshot(ensure(JSON.parse(await file.text())),'导入的本地快照');
   status.textContent='已加载，文件仅在浏览器中读取。';
 }catch(e){status.textContent='无法加载：'+(e instanceof Error?e.message:'格式错误');}
});
render();
async function fetchSnapshot(url:string){
 const response=await fetch(url,{cache:'no-cache'});
 if(!response.ok)throw new Error('账本加载失败');
 return ensure(await response.json());
}
async function loadDefaultSnapshot(){
 if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
   const local=await fetchSnapshot('/api/market-snapshot').catch(()=>null);
   if(local && (local.events.length||local.briefings?.length)){
     if(!importStarted)loadSnapshot(local,'本地正式账本');
     return;
   }
 }
 const published=await fetchSnapshot('./snapshot.json');
 if(!importStarted)loadSnapshot(published,'公开账本');
}
if(location.protocol==='http:'||location.protocol==='https:'){
 loadDefaultSnapshot().catch(()=>{
   if(!importStarted)status.textContent='账本暂不可用，也可以手动打开历史快照。';
 });
}

const tabs=document.querySelectorAll<HTMLAnchorElement>('#market-channels a, #market-views a');
const briefs=document.querySelector<HTMLElement>('#brief-panel')!;
const sources=document.querySelector<HTMLElement>('#source-panel')!;

function showPage(focusHeading=false){
 const hash=location.hash;
 briefs.hidden=hash==='#sources';
 sources.hidden=!briefs.hidden;
 for(const tab of tabs){
   if(tab.hash===(briefs.hidden?'#sources':'#briefs'))tab.setAttribute('aria-current','page');
   else tab.removeAttribute('aria-current');
 }
 const active=sources.hidden?briefs:sources;
 const heading=active.querySelector('h2')!;
 document.title=heading.textContent+' · 知间';
 if(focusHeading){
   window.scrollTo(0,0);
   heading.focus({preventScroll:true});
 }
}
window.addEventListener('hashchange',()=>showPage(true));
showPage();

const navigation=document.querySelector<HTMLElement>('.channels')!;
const groups=[...navigation.querySelectorAll<HTMLElement>('.channel-group')].map(group=>({
 group,
 button:group.querySelector<HTMLButtonElement>('button')!,
 menu:group.querySelector<HTMLElement>('.channel-menu')!
}));
function openChannel(openMenu?:HTMLElement){
 for(const {button,menu} of groups){
   menu.hidden=menu!==openMenu;
   button.setAttribute('aria-expanded',String(!menu.hidden));
 }
}
for(const {group,button,menu} of groups){
 group.addEventListener('pointerenter',e=>{
   if(e.pointerType==='mouse')openChannel(menu);
 });
 group.addEventListener('pointerleave',e=>{
   if(e.pointerType==='mouse'&&!menu.hidden&&!menu.contains(document.activeElement))openChannel();
 });
 button.addEventListener('click',e=>{
   const mouse=e instanceof PointerEvent&&e.pointerType==='mouse';
   openChannel(mouse||menu.hidden?menu:undefined);
 });
 group.addEventListener('focusout',e=>{
   if(!menu.hidden&&!group.contains(e.relatedTarget as Node|null))openChannel();
 });
 menu.addEventListener('click',e=>{
   if(e.target instanceof Element&&e.target.closest('a')){
     button.focus({preventScroll:true});
     openChannel();
   }
 });
}
document.addEventListener('click',e=>{
 if(e.target instanceof Node&&!navigation.contains(e.target))openChannel();
});
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 const open=groups.find(({menu})=>!menu.hidden);
 if(!open)return;
 if(open.menu.contains(document.activeElement))open.button.focus();
 openChannel();
});
window.addEventListener('hashchange',()=>openChannel());
