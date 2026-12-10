import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname,resolve } from 'node:path';
import {randomUUID} from 'node:crypto';
import {validate,verifyOutcome,summarize} from './engine.mjs';
const dir=resolve(process.env.LEDGER_DIR || 'ledger-private');
const load=async p=>{try{return (await readFile(p,'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));}catch(e){if(e.code==='ENOENT')return [];throw e;}};
const source = async p=>JSON.parse(await readFile(p,'utf8'));
const append=async (path, rows, key, compare=true)=>{
  await mkdir(dirname(path),{recursive:true,mode:0o700});
  const lock=await open(path+'.lock','wx',0o600);
  try{
    const old=await load(path), keys=new Map(old.map(x=>[key(x),x]));
    for(const x of rows){
      if(keys.has(key(x))){
        if(compare && JSON.stringify(keys.get(key(x)))!==JSON.stringify(x)) throw new Error('已有归档版本，不能覆盖：'+key(x));
      }else{old.push(x); keys.set(key(x),x);}
    }
    const temp=path+'.'+randomUUID()+'.tmp';
    await writeFile(temp,old.map(x=>JSON.stringify(x)).join('\n')+(old.length?'\n':''),{mode:0o600});
    await rename(temp,path);
  }finally{await lock.close();await (await import('node:fs/promises')).unlink(path+'.lock');}
};
const eventFile=resolve(dir,'events.jsonl'), reviewFile=resolve(dir,'reviews.jsonl'), factFile=resolve(dir,'facts.jsonl'), briefFile=resolve(dir,'briefings.jsonl');
const [cmd,arg]=process.argv.slice(2);
if(cmd==='ingest'&&arg){
  await append(eventFile,(await source(arg)).map(validate),x=>x.id);
  console.log('已追加简报归档，原判断未覆盖');
}else if(cmd==='brief'&&arg){
  const rows=(await source(arg)).map(x=>{
    if(!x.id?.trim()||!x.content?.trim()||!Number.isFinite(Date.parse(x.sentAt))) throw new Error('简报存档缺少 ID、正文或发送时间');
    return {id:x.id,sentAt:x.sentAt,slot:x.slot,content:x.content};
  });
  await append(briefFile,rows,x=>x.id);
  console.log('已保存整份简报原文');
}else if(cmd==='review'&&arg){
  const events=new Map((await load(eventFile)).map(x=>[x.id,x]));
  const rows=(await source(arg)).map(x=>{
    if(!events.has(x.eventId))throw new Error('事件不存在：'+x.eventId);
    return verifyOutcome(events.get(x.eventId),x);
  });
  await append(reviewFile,rows,x=>x.eventId+'|'+x.window+'|'+x.checkedAt);
  console.log(JSON.stringify(rows,null,2));
}else if(cmd==='fact'&&arg){
  const events=new Map((await load(eventFile)).map(x=>[x.id,x]));
  const rows=(await source(arg)).map(x=>{
    const original=events.get(x.eventId);
    if(!original || !['confirmed','contradicted','pending'].includes(x.state)||!Number.isFinite(Date.parse(x.checkedAt))||Date.parse(x.checkedAt)<Date.parse(original.assessedAt)||!x.note?.trim()
      ||(x.state!=='pending' && (!x.evidenceUrl || !/^https?:$/.test(new URL(x.evidenceUrl).protocol)))) throw new Error('事实核验需要有效记录、时间、结论和独立证据');
    if (x.state!=='pending' && new URL(x.evidenceUrl).href===new URL(original.url).href) throw new Error('不能使用原消息本身作为独立核验证据');
    return {eventId:x.eventId,checkedAt:x.checkedAt,state:x.state,evidenceUrl:x.evidenceUrl,note:x.note};
  });
  await append(factFile,rows,x=>x.eventId+'|'+x.checkedAt);
  console.log('已追加事实核验，不影响方向分数');
}else if(cmd==='summary' || cmd==='export' || cmd==='show' || cmd==='snapshot' || cmd==='publish-snapshot'){
  const events=await load(eventFile), reviews=await load(reviewFile);
  const facts=await load(factFile), briefings=await load(briefFile);
  const result={events,reviews,facts,briefings,sources:summarize(events,reviews)};
  if(cmd==='publish-snapshot'){
    const watchlist=await source(resolve(dir,'watchlist.json'));
    const published=resolve(import.meta.dirname,'../data/snapshot.json');
    await mkdir(dirname(published),{recursive:true});
    const temp=published+'.'+randomUUID()+'.tmp';
    await writeFile(temp,JSON.stringify({...result,watchlist},null,2)+'\n',{flag:'wx'});
    await rename(temp,published);
    console.log('已生成公开快照 data/snapshot.json');
  }else if(cmd==='export'&&arg){
    const out=resolve(arg);
    if(!out.startsWith(dir+'/')) throw new Error('导出位置必须在私有目录内，不能写入 public/dist');
    await mkdir(dirname(out),{recursive:true,mode:0o700});
    await writeFile(out,JSON.stringify(result,null,2),{mode:0o600,flag:'wx'});
  }else console.log(JSON.stringify(cmd==='snapshot'?result:cmd==='summary'?result.sources:events,null,2));
}else{
  console.error('用法：npm run report -- ingest 文件.json | brief 文件.json | review 文件.json | fact 文件.json | summary | snapshot | publish-snapshot | export ledger-private/snapshot.json');
  process.exitCode=1;
}
