import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from './worker.mjs';
import {collectV3,START,POLICY} from './collector.mjs';
const H=3600000,DAY=24*H,END=Date.parse('2026-12-30T11:00:00Z'),FEED='https://dawnui.csuyincs.dpdns.org/insights/traffic.json';
const aliasRx=/(\w+):rumPageloadEventsAdaptiveGroups\(limit:(\d+),filter:\$filter(?:,orderBy:\[(\w+)_ASC\])?\)/g;
function source(mode='good',calls=[]){
 return async ({query,variables})=>{
   const parts=variables.filter.AND;
   assert.equal(parts.length,3);assert.ok(!parts.some(x=>'bot' in x));assert.equal(parts[2].requestHost,'dawnui.csuyincs.dpdns.org');
   const lo=Date.parse(parts[0].datetime_geq),hi=Date.parse(parts[0].datetime_lt),h=(hi-lo)/H;
   assert.ok(h>0&&h<=24);
   const aliases=[...query.matchAll(aliasRx)];assert.ok(aliases.length);
   calls.push({lo,h,aliases:aliases.map(a=>a[1])});
   const bad=mode==='bad'||mode==='gap'&&lo===START;
   const a={};for(const [_,alias,limit,key] of aliases){
    const mk=(v,n,label,k)=>({count:n,sum:{visits:v},avg:{sampleInterval:bad?10000:1},...(k?{dimensions:{[k]:label}}:{})});
    if(bad){a[alias]=[mk(0,10000,key==='datetimeHour'?new Date(lo).toISOString():({requestHost:'dawnui.csuyincs.dpdns.org',requestPath:'/private-path',refererHost:'private.example',countryName:'CN',deviceType:'mobile'})[key],key)];continue}
    if(key==='datetimeHour')a[alias]=Array.from({length:h},(_,i)=>mk(2,20,new Date(lo+i*H).toISOString(),key));
    else a[alias]=[mk(h*2,h*20,({requestHost:'dawnui.csuyincs.dpdns.org',requestPath:'/private-path',refererHost:'private.example',countryName:'CN',deviceType:'mobile'})[key],key)];
   }
   return {data:{viewer:{accounts:[a]}}};
 }
}
const check=async report=>{
 const c=vm.createContext({});
 vm.runInContext(await readFile(new URL('../insights/quality.js',import.meta.url),'utf8')+'\nthis.validate=validateTrafficReport',c);
 return c.validate(report);
};
test('full independently qualified source, exact recent, retained historical estimate, immutable archive and bounded request budget',async()=>{
 const log=[];const a=await collectV3(source('good',log),'test-account','test-site',null,END);
 const hours=(END-START)/H;assert.equal(a.report.schemaVersion,3);assert.equal(a.report.scope,'all-traffic');assert.equal(a.report.qualityPolicy,POLICY.version);
 assert.deepEqual(a.report.total,[hours*2,hours*20]);assert.deepEqual(a.report.lastDay.total,[48,480]);assert.equal(a.report.lastDay.quality.consistent,true);assert.equal(a.report.quality.total.status,'estimated');
 assert.equal(a.report.quality.total.sourceRetention,'historical-aggregate');assert.equal(a.report.datetimeHour.length,hours);assert.equal(a.report.quality.windowCoverage.missing,0);
 assert.ok(a.calls<=36);assert.equal(a.archive.parts.length,8);assert.doesNotMatch(JSON.stringify(a),/private-path|private.example|test-account|test-site/);
 assert.deepEqual(a.report.lastDay.requestPath,[['other',48,480]]);
 await check(a.report);
 const nextLog=[],b=await collectV3(source('good',nextLog),'test-account','test-site',a.archive,END+H);
 assert.deepEqual(b.report.total,[(hours+1)*2,(hours+1)*20]);assert.ok(!nextLog.some(r=>r.lo===START));assert.ok(b.calls<a.calls);assert.deepEqual(a.archive.parts,b.archive.parts.slice(0,a.archive.parts.length));
 await assert.rejects(collectV3(source(),'A','S',{...a.archive,scope:'without-bots'},END+H));
});
test('unqualified historical day is not mixed in or silently treated as zero; latest period still verified',async()=>{
 const a=await collectV3(source('gap'),'A','S',null,END);
 assert.equal(a.report.unavailable,true);assert.equal(a.report.total,null);assert.equal(a.report.quality.windowCoverage.missing,1);
 assert.deepEqual(a.report.lastDay.total,[48,480]);assert.equal(a.report.lastDay.unavailable,undefined);assert.equal(a.report.syncState,'partial');assert.ok(a.calls<=36);assert.ok(!a.archive.parts.some(p=>Date.parse(p.from)===START));
 const p=await check(a.report);assert.equal(p[1].unavailable,true);assert.deepEqual(Array.from(p[0].total),[48,480]);
});
test('severe estimate cannot be published and previously qualified report survives source failure',async t=>{
 const kv=new Map([['report','legacy'],['closed-weeks','legacyarchive'],['candidate-v3','privateprobe']]);
 const env={ACCOUNT_TAG:'A',SITE_TAG:'S',ANALYTICS_TOKEN:'not-for-output',TRAFFIC:{get:async(k,type)=>type?JSON.parse(kv.get(k)||'null'):kv.get(k),put:async(k,v)=>kv.set(k,v)}};
 let mode='gap';
 t.mock.method(globalThis,'fetch',async (_,o)=>Response.json(await source(mode)(JSON.parse(o.body))));
 assert.equal((await worker.fetch(new Request(FEED),env)).status,503);
 await worker.scheduled({scheduledTime:END},env);
 let actual=await(await worker.fetch(new Request(FEED),env)).json();assert.equal(actual.syncState,'partial');assert.equal(actual.total,null);assert.deepEqual(actual.lastDay.total,[48,480]);await check(actual);
 mode='good';await worker.scheduled({scheduledTime:END+H},env);
 actual=await(await worker.fetch(new Request(FEED),env)).json();assert.equal(actual.syncState,'ready');assert.ok(pair(actual.total));const snapshot=kv.get('report-all-v3'),savedHistory=kv.get('history-last-good-v3-all');
 mode='bad';await worker.scheduled({scheduledTime:END+2*H},env);
 assert.equal(kv.get('report-all-v3'),snapshot);assert.equal(kv.get('history-last-good-v3-all'),savedHistory);
 const fallback=await(await worker.fetch(new Request(FEED),env)).json();assert.equal(fallback.syncState,'failed');assert.equal(fallback.end,actual.end);assert.deepEqual(fallback.total,actual.total);
 assert.equal(kv.get('report'),'legacy');assert.equal(kv.get('closed-weeks'),'legacyarchive');assert.equal(kv.get('candidate-v3'),'privateprobe');
 assert.doesNotMatch(JSON.stringify(fallback),/not-for-output|private.example|private-path/);
});
function pair(x){return Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)}
