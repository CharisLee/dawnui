import {HOST,START,query,probe,specs,group,direct,mergeProbes} from './rum-probe.mjs';
import {POLICY,KEYS,HOUR,DAY,qualifyWindow,combineQualified,chooseRecent} from './quality-v3.mjs';
const SIX=6*HOUR,MAX_CALLS=36,SEAL_DELAY=2*DAY;
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
const pair=a=>Array.isArray(a)&&a.length===2&&a.every(n=>Number.isSafeInteger(n)&&n>=0)&&a[0]<=a[1];
const same=(a,b)=>pair(a)&&pair(b)&&a.every((n,i)=>n===b[i]);
const sum=rows=>rows.reduce((s,r)=>[s[0]+r[1],s[1]+r[2]],[0,0]);
const empty=(from,to,now)=>qualifyWindow({from:iso(from),end:iso(to),observations:{}},now);
function safeArchived(p){
 const f=Date.parse(p?.from),e=Date.parse(p?.end),q=p?.quality;
 if(!Number.isFinite(f)||f<START||(f-START)%DAY||e!==f+DAY||p.unavailable||!pair(p.total)||!q?.total||q.total.policy!==POLICY.version||!['estimated','observed'].includes(q.total.status)||!Number.isFinite(q.total.sampleInterval)||q.total.sampleInterval<1||q.total.sampleInterval>POLICY.maximumAverageInterval||!Number.isSafeInteger(q.total.corroboratingShapes)||q.total.corroboratingShapes<1||q.windowCoverage?.missing!==0)throw Error('Invalid qualified archive window');
 for(const k of KEYS){
  const rows=p[k],d=q.dimensions?.[k];
  if(!Array.isArray(rows)||!d||!Array.isArray(d.observed)||!same(sum(rows),d.observed)||d.sampleInterval!==null&&(!Number.isFinite(d.sampleInterval)||d.sampleInterval<1||d.sampleInterval>POLICY.maximumAverageInterval))throw Error('Invalid archived breakdown');
  for(const r of rows){if(!Array.isArray(r)||r.length!==3||typeof r[0]!=='string'||!pair(r.slice(1)))throw Error('Invalid archived aggregate')}
 }
 return f;
}
function addHour(r,p,t){
 if(r.unavailable||p.unavailable||!pair(p.total)||!Number.isFinite(p.quality.total.sampleInterval)||p.quality.total.sampleInterval>POLICY.maximumAverageInterval)return;
 if(r.datetimeHour.some(row=>Date.parse(row[0])===t))return;
 const hours=r.datetimeHour;hours.push([iso(t),...p.total]);hours.sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
 const q=r.quality.dimensions.datetimeHour,observed=sum(hours),sampleInterval=Math.max(q.sampleInterval||1,p.quality.total.sampleInterval),expected=(Date.parse(r.end)-Date.parse(r.from))/HOUR;
 r.quality.dimensions.datetimeHour={status:hours.length<expected?'partial':'estimated',sampleInterval,observed,agreesWithTotal:same(observed,r.total),complete:false,coverage:{expected,reported:hours.length,missing:expected-hours.length,confirmedEmpty:q.coverage?.confirmedEmpty||0}};
 r.quality.consistent=false;
}
export async function collectV3(sendGraph,accountTag,siteTag,archive,now=Date.now()){
 const end=Math.floor(now/HOUR)*HOUR;if(!accountTag||!siteTag||end<=START)throw Error('Missing collection configuration');
 const stored=new Map();
 if(archive){
   if(archive.version!==3||archive.scope!=='all-traffic'||archive.policy!==POLICY.version||!Array.isArray(archive.parts))throw Error('Archive scope/version mismatch');
   for(const p of archive.parts){const f=safeArchived(p);if(stored.has(f)||Date.parse(p.end)>end)throw Error('Archive overlap/future window');stored.set(f,p)}
 }
 let calls=0;
 const send=async(s,from,to)=>{
  if(calls>=MAX_CALLS)throw Error('Probe budget exhausted');calls++;
  if(from%HOUR||to%HOUR||from>=to||to-from>DAY)throw Error('Invalid probe window');
  return sendGraph({query:query(s),variables:{accountTag,filter:{AND:[{datetime_geq:iso(from),datetime_lt:iso(to)},{siteTag_in:[siteTag]},{requestHost:HOST}]}}});
 };
 const run=(s,from,to)=>probe(send,s,from,to);
 const since=Math.max(START,end-DAY);
 // Query variants have separate response boundaries: no failed optional shape invalidates others.
 const fullRaw=mergeProbes(await run(specs(),since,end),await run([direct('direct10000',10000)],since,end),await run([group('requestHost','host')],since,end));
 const full=qualifyWindow(fullRaw,now);
 let lastDay=full;
 const needsShort=full.unavailable||KEYS.some(k=>['unavailable','partial'].includes(full.quality.dimensions[k].status));
 if(needsShort&&end-since===DAY){
   const short=[];for(let t=since;t<end;t+=SIX)short.push(qualifyWindow(await run(specs(),t,t+SIX),now));
   lastDay=chooseRecent(full,combineQualified(short,since,end));
 }
 if(!lastDay.unavailable){
   const seen=new Set(lastDay.datetimeHour.map(r=>Date.parse(r[0]))),missing=[];
   for(let t=since;t<end;t+=HOUR)if(!seen.has(t))missing.push(t);
   // At most four actual hour queries, never synthesize a missing bucket from neighbouring hours.
   for(const t of missing.sort((a,b)=>b-a).slice(0,4)){
    let raw=await run([direct('direct1000',1000),group('datetimeHour'),group('deviceType')],t,t+HOUR),q=qualifyWindow(raw,now);
    // Give the newest missing hour two additional independent query shapes if the first attempt was coarse.
    if(q.unavailable&&t===end-HOUR&&calls<=MAX_CALLS-2){raw=mergeProbes(raw,await run([direct('direct10000',10000)],t,t+HOUR),await run([group('requestHost','host')],t,t+HOUR));q=qualifyWindow(raw,now)}
    addHour(lastDay,q,t);
   }
 }
 const days=[];for(let t=START;t<end;t+=DAY)days.push({from:t,to:Math.min(t+DAY,end)});
 const results=new Map();
 // Use archived, previously qualified windows; query recent or missing windows only.
 for(const d of days)if(d.to-d.from===DAY&&end-d.to>=SEAL_DELAY&&stored.has(d.from))results.set(d.from,stored.get(d.from));
 // Recent first, then historical missing days. This keeps the most recent view responsive within budget.
 for(const d of [...days].reverse()){
  if(results.has(d.from))continue;
  if(d.from===since&&d.to===end&&!lastDay.unavailable){results.set(d.from,lastDay);continue}
  if(calls>=MAX_CALLS){results.set(d.from,empty(d.from,d.to,now));continue}
  let raw=await run(specs(),d.from,d.to),qualified=qualifyWindow(raw,now);
  if(qualified.unavailable&&calls<=MAX_CALLS-2){
    raw=mergeProbes(raw,await run([direct('direct10000',10000)],d.from,d.to),await run([group('requestHost','host')],d.from,d.to));
    qualified=qualifyWindow(raw,now);
  }
  results.set(d.from,qualified);
 }
 const pieces=days.map(d=>results.get(d.from)||empty(d.from,d.to,now));
 const history=combineQualified(pieces,START,end);
 // Never seal an unavailable day; future runs may retry it. Never relabel a prior filtered archive.
 for(const p of pieces)if(!p.unavailable&&Date.parse(p.end)-Date.parse(p.from)===DAY&&end-Date.parse(p.end)>=SEAL_DELAY&&!stored.has(Date.parse(p.from)))stored.set(Date.parse(p.from),p);
 const nextArchive={version:3,scope:'all-traffic',policy:POLICY.version,parts:[...stored.values()].sort((a,b)=>Date.parse(a.from)-Date.parse(b.from))};
 const report={schemaVersion:3,scope:'all-traffic',host:HOST,...history,lastDay,syncedAt:new Date(now).toISOString(),syncState:lastDay.unavailable?'failed':history.unavailable?'partial':'ready',source:'Cloudflare Web Analytics RUM',metric:'visits-and-pageviews',qualityPolicy:POLICY.version};
 return {report,archive:nextArchive,calls};
}
export {HOST,START,POLICY};
