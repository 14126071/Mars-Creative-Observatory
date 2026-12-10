import { createHash } from 'node:crypto';
export const WINDOWS = ['next-run', 'same-session', '1-session', '3-sessions'];
export const STATES = {hit:'吻合',miss:'不符',neutral:'幅度不足',pending:'待核验',unscored:'不评分'};
export const DIRECTIONS = {up:'偏正面',down:'偏负面',neutral:'中性',unclear:'方向不明'};
const ts = value => typeof value === 'string' && /(Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;
const text = value => typeof value === 'string' && value.trim().length > 0;
export function validate(row) {
  for (const k of ['symbol','market','eventKey','eventType','publisher','title','fact','reason','confidence','basis','benchmark','url']) {
    if (!text(row[k])) throw new Error('缺少字段：'+k);
  }
  if (!['CN','HK','US','DEMO'].includes(row.market)) throw new Error('市场无效');
  if (!Object.hasOwn(DIRECTIONS,row.direction) || !['high','medium','low'].includes(row.confidence)) throw new Error('方向或判断置信度无效');
  if (!/^https?:$/.test(new URL(row.url).protocol)) throw new Error('来源地址只支持 HTTP(S)');
  if (!Number.isFinite(ts(row.publishedAt)) || !Number.isFinite(ts(row.assessedAt)) || ts(row.publishedAt)>ts(row.assessedAt)) throw new Error('时间缺失或公告晚于判断');
  if (!row.retroactive && (!Object.hasOwn(row,'thresholdBps') || !Number.isFinite(row.thresholdBps) || row.thresholdBps<=0 || row.thresholdBps>1000)) throw new Error('阈值需预先明确，范围 (0,1000] 基点');
  if (row.scoreWindow != null && !WINDOWS.includes(row.scoreWindow)) throw new Error('统计窗口无效');
  if (row.scoreWindow==='next-run' && (!Number.isFinite(ts(row.nextQuoteAt)) || ts(row.nextQuoteAt)<=ts(row.assessedAt)
    || (Number.isFinite(ts(row.firstTradableAt)) && ts(row.nextQuoteAt)<=ts(row.firstTradableAt)) || !text(row.nextQuoteSession))) {
    throw new Error('下一档复盘需要预先锁定有效的报价时点及交易日');
  }
  const id = createHash('sha256').update(JSON.stringify([row.market,row.symbol,row.eventKey, new Date(row.assessedAt).toISOString()])).digest('hex').slice(0,24);
  return {...row,id};
}
const quoteFields = ['symbol','benchmark','basis','provider','currency','asOf','value'];
const hasBenchmark = q => Number.isFinite(q?.benchmarkValue) && q.benchmarkValue>0;
function quoteOK(q,row){
  return q && quoteFields.every(k=>Object.hasOwn(q,k)) && q.symbol===row.symbol && q.benchmark===row.benchmark && q.basis===row.basis
    && text(q.provider) && text(q.currency) && Number.isFinite(ts(q.asOf)) && Number.isFinite(q.value) && q.value>0;
}
export function verifyOutcome(row, input) {
  const {window, start, end, endpointAt, checkedAt, reason, endpointSession, ordinal} = input;
  if (!WINDOWS.includes(window) || !Number.isFinite(ts(checkedAt))) throw new Error('无效复盘窗口或核验时间');
  const out = {eventId: row.id,window,checkedAt,endpointAt,endpointSession,ordinal,reason};
  if(row.retroactive) return {...out,state:'unscored',reason:'补录：原简报未预先锁定行情窗口与阈值'};
  if (row.direction==='unclear') return {...out,state:'unscored',reason:'原判断没有明确方向'};
  const nextRun=window==='next-run';
  if (!Number.isFinite(ts(endpointAt)) || ts(endpointAt)<=ts(row.assessedAt) || !text(endpointSession))
    return {...out,state:'pending',reason:'缺少已确认的本市场交易日目标时点'};
  if (nextRun && (ts(endpointAt)!==ts(row.nextQuoteAt) || endpointSession!==row.nextQuoteSession))
    return {...out,state:'pending',reason:'报价缺失或与事前锁定的下一档时点不符'};
  if (!nextRun && ordinal!==({'same-session':0,'1-session':1,'3-sessions':3})[window])
    return {...out,state:'pending',reason:'交易日序号与核验窗口不符'};
  if (ts(endpointAt)>ts(checkedAt)) return {...out,state:'pending',reason:'目标时点尚未到达'};
  if (!quoteOK(start,row)||!quoteOK(end,row)||start.provider!==end.provider||start.currency!==end.currency)
    return {...out,state:'pending',reason:'缺少同口径的标的报价'};
  const benchmarkAvailable=hasBenchmark(start)&&hasBenchmark(end);
  if (!nextRun && !benchmarkAvailable)
    return {...out,state:'pending',reason:'缺少同口径的基准报价'};
  const entry=Number.isFinite(ts(row.firstTradableAt)) && text(row.entryCalendar)
    ? Math.max(ts(row.assessedAt),ts(row.firstTradableAt)) : ts(row.assessedAt);
  if (ts(start.asOf)<entry||ts(start.asOf)>entry+15*60000||ts(start.asOf)>=ts(endpointAt)
    ||ts(end.asOf)!==ts(endpointAt))
    return {...out,state:'pending',reason:'起点须为首个可交易时段起 15 分钟内的有效报价，终点须对应预定目标时点'};
  if (window==='same-session' && (!text(start.session) || start.session!==endpointSession)) return {...out,state:'pending',reason:'同日核验需要同一市场的同一交易日'};
  const stock = Math.round(1e4*(end.value/start.value-1));
  const score = value => Math.abs(value)<row.thresholdBps ? 'neutral' : value>0 ? 'up' : 'down';
  const classify = value => score(value)===row.direction ? 'hit' : score(value)==='neutral' ? 'neutral' : 'miss';
  if (!benchmarkAvailable) return {...out,start,end,stockBps:stock,state:classify(stock),relativeState:'pending'};
  const benchmark = Math.round(1e4*(end.benchmarkValue/start.benchmarkValue-1));
  const excess = Math.round(1e4*(end.value/start.value-end.benchmarkValue/start.benchmarkValue));
  return {...out,start,end,stockBps:stock,benchmarkBps:benchmark,excessBps:excess,state:classify(stock),relativeState:classify(excess)};
}
export function summarize(events, reviews, min=20) {
  const ordered=[...events].sort((a,b)=>ts(a.assessedAt)-ts(b.assessedAt)||a.id.localeCompare(b.id));
  const latest=new Map();
  for (const r of [...reviews].sort((a,b)=>ts(a.checkedAt)-ts(b.checkedAt))) latest.set(r.eventId+'|'+r.window,r);
  const seen=new Set(), buckets=new Map();
  for (const row of ordered) {
    if (!['up','down'].includes(row.direction) || !row.scoreWindow) continue;
    const key=JSON.stringify([row.market,row.symbol,row.eventKey,row.scoreWindow]);
    if (seen.has(key)) continue;
    seen.add(key); // first directional call on this event; follow-ups must not inflate sample count
    const r=latest.get(row.id+'|'+row.scoreWindow);
    const group=JSON.stringify([row.publisher,row.eventType,row.market,row.scoreWindow]);
    if (!buckets.has(group)) buckets.set(group,{publisher:row.publisher,eventType:row.eventType,market:row.market,window:row.scoreWindow,n:0,hits:0,misses:0,weak:0,pending:0});
    const b=buckets.get(group);
    if (!['hit','miss','neutral'].includes(r?.relativeState)){b.pending++;continue;}
    b.n++;
    if(r.relativeState==='hit') b.hits++; else if(r.relativeState==='miss') b.misses++; else b.weak++;
  }
  return [...buckets.values()].map(b=>({...b,rate:b.n?b.hits/b.n:null,
    weight:b.n>=min?Math.round(100*(b.hits+5)/(b.n+10)):null})).sort((a,b)=>(b.weight??-1)-(a.weight??-1)||b.n-a.n);
}
