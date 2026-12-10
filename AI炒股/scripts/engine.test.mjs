import { test } from 'node:test';
import assert from 'node:assert/strict';
import {validate,verifyOutcome,summarize} from './engine.mjs';
const row=validate({symbol:'DEMO1',market:'DEMO',eventKey:'a',eventType:'公告',publisher:'演示来源',title:'情况说明',fact:'事实',reason:'影响',confidence:'medium',basis:'未复权',benchmark:'BENCH',url:'https://example.com/',direction:'up',thresholdBps:25,publishedAt:'2026-12-09T12:00:00+08:00',assessedAt:'2026-12-09T12:15:00+08:00',scoreWindow:'same-session'});
const q=(asOf,value,benchmarkValue)=>({symbol:row.symbol,benchmark:row.benchmark,basis:row.basis,provider:'DEMO',currency:'CNY',session:'2026-12-09',asOf,value,benchmarkValue});
const input={window:'same-session',ordinal:0,endpointSession:'2026-12-09',endpointAt:'2026-12-09T15:00:00+08:00',checkedAt:'2026-12-09T16:00:00+08:00',start:q('2026-12-09T12:16:00+08:00',100,100),end:q('2026-12-09T15:00:00+08:00',99,98)};
test('跌了但跑赢基准：实际不符，超额吻合',()=>{
 const v=verifyOutcome(row,input);
 assert.equal(v.state,'miss');assert.equal(v.relativeState,'hit');assert.equal(v.stockBps,-100);assert.equal(v.excessBps,100);
});
test('停盘未到或缺同口径报价：待核验',()=>{
 assert.equal(verifyOutcome(row,{...input,checkedAt:'2026-12-09T14:00:00+08:00'}).state,'pending');
 assert.equal(verifyOutcome(row,{...input,end:{...input.end,basis:'复权'}}).state,'pending');
 assert.equal(verifyOutcome(row,{...input,start:{...input.start,asOf:'2026-12-09T11:30:00+08:00'}}).state,'pending');
});
test('同一新闻不计两次；样本不足不给权重',()=>{
 const repeat=validate({...row,assessedAt:'2026-12-09T14:00:00+08:00'});
 const v=verifyOutcome(row,input);
 const [b]=summarize([repeat,row],[v,{...v,eventId:repeat.id}]);
 assert.equal(b.n,1); assert.equal(b.hits,1); assert.equal(b.weight,null);
});
test('拒绝把后来披露的消息写成更早判断',()=>assert.throws(()=>validate({...row,assessedAt:'2026-12-09T11:59:00+08:00'})));
test('原判断方向不明不评分',()=>assert.equal(verifyOutcome({...row,direction:'unclear'},input).state,'unscored'));

test('下一档使用预先锁定的时点，缺基准时仍核验实际走势',()=>{
 const call=validate({...row,scoreWindow:'next-run',nextQuoteAt:input.endpointAt,nextQuoteSession:input.endpointSession});
 const next={...input,window:'next-run',ordinal:undefined};
 assert.equal(verifyOutcome(call,next).state,'miss');
 const withoutBenchmark=verifyOutcome(call,{...next,end:{...next.end,benchmarkValue:undefined}});
 assert.equal(withoutBenchmark.state,'miss');
 assert.equal(withoutBenchmark.relativeState,'pending');
 assert.equal(withoutBenchmark.stockBps,-100);
 assert.equal(verifyOutcome(call,{...next,endpointAt:'2026-12-09T15:01:00+08:00'}).state,'pending');
 assert.equal(verifyOutcome(call,{...next,checkedAt:'2026-12-09T14:59:00+08:00'}).state,'pending');
 assert.throws(()=>validate({...call,nextQuoteAt:undefined}));
});
