// DawnUI RUM quality policy, evidence-first. No synthesis, no weighting estimates twice.
// This module accepts aggregate-only diagnostics and independently qualifies each requested time window.
export const POLICY=Object.freeze({dense:2,maximumAverageInterval:15,minEstimatedViewsProxy:60,minEstimatedVisitsProxy:3,denseViewsDelta:.035,denseVisitsDelta:.075,coarseViewsDelta:.12,coarseVisitsDelta:.20,version:'v3-2026-12-30'});
export const HOUR=3600000, DAY=24*HOUR;
export const KEYS=['datetimeHour','requestPath','refererHost','countryName','deviceType'];
const validPair=a=>Array.isArray(a)&&a.length===2&&a.every(n=>Number.isSafeInteger(n)&&n>=0)&&a[0]<=a[1];
const sumRows=rows=>rows.reduce((s,r)=>[s[0]+r[1],s[1]+r[2]],[0,0]);
const add=(a,b)=>a.map((n,i)=>n+b[i]);
const same=(a,b)=>validPair(a)&&validPair(b)&&a.every((n,i)=>b[i]===n);
const family=k=>k.startsWith('direct')?'direct':k;
const rank=k=>({direct1000:0,direct10000:1,directConfidence:2,direct1:3,host:4,datetimeHour:5,deviceType:6,requestPath:7,countryName:8,refererHost:9})[k]??99;
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
const compare=(a,b)=>[0,1].map(i=>Math.abs(a[i]-b[i])/Math.max(1,a[i],b[i]));
const sourceAge=(from,now)=>now-Date.parse(from);
function eligible(o,key,{requireCompleteHour=true}={}){
 if(!o||!validPair(o.total)||!['observed','estimated'].includes(o.status)||!Number.isFinite(o.sampleMax)||o.sampleMax<1||o.sampleMax>POLICY.maximumAverageInterval)return false;
 if(key==='datetimeHour'&&requireCompleteHour&&o.coverage?.missing!==0)return false;
 // The proxy is deliberately just a conservative screening heuristic, not a statistical CI.
 // Near-unsampled source rows with small legitimate totals can be corroborated without this gate.
 if(o.sampleMax>POLICY.dense&&(o.total[1]/o.sampleMax<POLICY.minEstimatedViewsProxy||o.total[0]/o.sampleMax<POLICY.minEstimatedVisitsProxy))return false;
 if(o.total[1]===0&&o.sampleMax!==1)return false;
 if(o.confidence&&(o.confidence.lower<0||o.confidence.upper<o.confidence.lower||o.confidence.sampleSize<1||o.total[1]<o.confidence.lower||o.total[1]>o.confidence.upper))return false;
 return true;
}
function close(a,b){
 const [dv,dp]=compare(a.total,b.total), dense=Math.max(a.sampleMax,b.sampleMax)<=POLICY.dense;
 const vbound=dense?POLICY.denseVisitsDelta:POLICY.coarseVisitsDelta,pbound=dense?POLICY.denseViewsDelta:POLICY.coarseViewsDelta;
 return (Math.abs(a.total[0]-b.total[0])<=2||dv<=vbound)&&(Math.abs(a.total[1]-b.total[1])<=3||dp<=pbound);
}
function sourceOf(window){
 const rows=Object.entries(window.observations||{}).filter(([k,o])=>eligible(o,k)).map(([key,o])=>({key,...o}));
 const candidates=rows.map(a=>({a,support:rows.filter(b=>family(a.key)!==family(b.key)&&close(a,b))})).filter(x=>x.support.length);
 // Higher density first; ties stable by source shape, never sort on a larger displayed number.
 candidates.sort((x,y)=>x.a.sampleMax-y.a.sampleMax||y.support.length-x.support.length||rank(x.a.key)-rank(y.a.key));
 return candidates[0]||null;
}
function qEmpty(from,to,key,total){
 const coverage=key==='datetimeHour'?{expected:(to-from)/HOUR,reported:0,missing:(to-from)/HOUR,confirmedEmpty:0}:null;
 return {status:'unavailable',sampleInterval:null,observed:[0,0],agreesWithTotal:total?total[0]===0&&total[1]===0:false,complete:false,...(coverage?{coverage}:{})};
}
function qGroup(rows,total,from,to,key,status,sample,confirmedEmpty=0){
 const observed=sumRows(rows),agreesWithTotal=same(observed,total);
 const coverage=key==='datetimeHour'?{expected:(to-from)/HOUR,reported:rows.length,missing:(to-from)/HOUR-rows.length,confirmedEmpty}:null;
 return {status,sampleInterval:sample,observed,agreesWithTotal,complete:status==='observed'&&agreesWithTotal&&(!coverage||!coverage.missing),...(coverage?{coverage}:{})};
}
function unavail(from,to,reason){
 return {from:iso(from),end:iso(to),unavailable:true,total:null,reason,...Object.fromEntries(KEYS.map(k=>[k,[]])),quality:{total:{status:'unavailable',sampleInterval:null,method:'unavailable',policy:POLICY.version,corroboratingShapes:0},dimensions:Object.fromEntries(KEYS.map(k=>[k,qEmpty(from,to,k,null)])),consistent:false,windowCoverage:{expected:1,qualified:0,missing:1}}};
}
export function qualifyWindow(raw,now=Date.now()){
 const from=Date.parse(raw?.from),to=Date.parse(raw?.end);
 if(!Number.isFinite(from)||!Number.isFinite(to)||from%HOUR||to%HOUR||!(to>from))throw Error('Invalid reporting window');
 const best=sourceOf(raw);
 if(!best)return unavail(from,to,'No sufficiently dense, cross-shape-corroborated total');
 const a=best.a,total=a.total.slice(),older=sourceAge(raw.from,now)>7*DAY;
 const corroborators=best.support.map(b=>({shape:b.key,interval:b.sampleMax,difference:compare(a.total,b.total)}));
 const exact=a.sampleMax===1&&!older&&best.support.some(b=>b.sampleMax===1&&same(b.total,total));
 const quality={total:{status:exact?'observed':'estimated',sampleInterval:a.sampleMax,method:a.key,policy:POLICY.version,corroboratingShapes:new Set(best.support.map(b=>family(b.key))).size,sourceRetention:older?'historical-aggregate':'recent',maxRelativeDelta:corroborators.reduce((x,v)=>x.map((n,i)=>Math.max(n,v.difference[i])),[0,0]),...(a.confidence?{confidence:a.confidence}:{})},dimensions:{},windowCoverage:{expected:1,qualified:1,missing:0}};
 const r={from:iso(from),end:iso(to),total,quality};
 for(const k of KEYS){
  const o=raw.observations[k];
  if(!eligible(o,k,{requireCompleteHour:false})||!Array.isArray(o.rows)||!same(sumRows(o.rows),o.total)||!close(a,o)){r[k]=[];quality.dimensions[k]=qEmpty(from,to,k,total);continue}
  const rows=o.rows.map(x=>x.slice());let empty=0;
  if(k==='datetimeHour'&&exact&&o.sampleMax===1&&same(o.total,total)){
   const seen=new Set(rows.map(x=>Date.parse(x[0])));
   for(let t=from;t<to;t+=HOUR)if(!seen.has(t)){rows.push([iso(t),0,0]);empty++}
   rows.sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
  }
  const status=k==='datetimeHour'&&rows.length!==(to-from)/HOUR?'partial':o.sampleMax===1&&exact&&same(o.total,total)?'observed':o.sampleMax>1||older?'estimated':'unreconciled';
  r[k]=rows;quality.dimensions[k]=qGroup(rows,total,from,to,k,status,o.sampleMax,empty);
 }
 quality.consistent=exact&&KEYS.every(k=>quality.dimensions[k].complete);
 return r;
}
function combineRows(parts,k){
 const map=new Map();for(const p of parts)for(const [key,v,n] of p[k]){const [a,b]=map.get(key)||[0,0];map.set(key,[a+v,b+n])}
 return [...map].map(([k,[v,n]])=>[k,v,n]).sort((a,b)=>a[0].localeCompare(b[0]));
}
export function combineQualified(parts,from,to){
 if(!parts.length)return unavail(from,to,'No supported reporting parts');
 let cursor=from;
 for(const p of parts){if(Date.parse(p.from)!==cursor||Date.parse(p.end)<=cursor)throw Error('Window parts overlap or missing');cursor=Date.parse(p.end)}
 if(cursor!==to)throw Error('Window parts incomplete');
 const available=parts.filter(p=>!p.unavailable&&validPair(p.total));
 const coverage={expected:parts.length,qualified:available.length,missing:parts.length-available.length};
 if(coverage.missing){const x=unavail(from,to,'One or more constituent windows unavailable');x.quality.windowCoverage=coverage;return x}
 const total=parts.reduce((s,p)=>add(s,p.total),[0,0]);
 if(!validPair(total))throw Error('Total overflow');
 const exact=parts.every(p=>p.quality.total.status==='observed');
 const quality={total:{status:exact?'observed':'estimated',sampleInterval:Math.max(...parts.map(p=>p.quality.total.sampleInterval)),method:'qualified-window-sum',policy:POLICY.version,corroboratingShapes:Math.min(...parts.map(p=>p.quality.total.corroboratingShapes)),sourceRetention:parts.some(p=>p.quality.total.sourceRetention==='historical-aggregate')?'historical-aggregate':'recent',maxRelativeDelta:parts.reduce((x,p)=>x.map((n,i)=>Math.max(n,p.quality.total.maxRelativeDelta?.[i]||0)),[0,0])},dimensions:{},windowCoverage:coverage};
 const r={from:iso(from),end:iso(to),total,quality};
 for(const k of KEYS){
  const qualities=parts.map(p=>p.quality.dimensions[k]),rows=combineRows(parts,k);
  const missing=qualities.some(x=>x.status==='unavailable'||x.status==='partial');
  if(!rows.length&&qualities.some(x=>x.status==='unavailable')){r[k]=[];quality.dimensions[k]=qEmpty(from,to,k,total);continue}
  const status=missing?'partial':qualities.every(x=>x.status==='observed')?'observed':qualities.some(x=>x.status==='estimated')?'estimated':'unreconciled';
  const samples=qualities.map(x=>x.sampleInterval).filter(Number.isFinite);
  r[k]=rows;quality.dimensions[k]=qGroup(rows,total,from,to,k,status,samples.length?Math.max(...samples):null,qualities.reduce((s,x)=>s+(x.coverage?.confirmedEmpty||0),0));
 }
 quality.consistent=exact&&KEYS.every(k=>quality.dimensions[k].complete);
 return r;
}
function asObservation(q){return {total:q.total,sampleMax:q.quality.total.sampleInterval}}
export function chooseRecent(full,short){
 if(full.unavailable&&short.unavailable)return full;
 if(full.unavailable)return short;if(short.unavailable)return full;
 // A more densely sampled result can win; disagreement between comparable observations is a blocker.
 const a=asObservation(full),b=asObservation(short),compatible=close(a,b);
 if(!compatible&&Math.max(a.sampleMax,b.sampleMax)/Math.min(a.sampleMax,b.sampleMax)<2)return unavail(Date.parse(full.from),Date.parse(full.end),'Comparable qualified estimates still disagree');
 const winner=a.sampleMax<=b.sampleMax?full:short,other=winner===full?short:full;
 const r=structuredClone(winner);
 r.quality.total.intervalComparison=compatible?'corroborated-window-shapes':'denser-source-preferred';
 for(const k of KEYS){
   const a=winner.quality.dimensions[k],b=other.quality.dimensions[k];
   // A sufficiently dense counterpart may fill a wholly unavailable dimension, never alter its reported counts.
   const better=b.status!=='unavailable'&&(a.status==='unavailable'||k==='datetimeHour'&&b.coverage?.reported>a.coverage?.reported&&b.sampleInterval<=a.sampleInterval||b.sampleInterval!=null&&a.sampleInterval!=null&&b.sampleInterval<a.sampleInterval&&(k!=='datetimeHour'||b.coverage?.reported>=a.coverage?.reported));
   if(better&&close(asObservation(winner),{total:b.observed,sampleMax:b.sampleInterval||Infinity})){r[k]=other[k].map(x=>x.slice());r.quality.dimensions[k]=qGroup(r[k],r.total,Date.parse(r.from),Date.parse(r.end),k,b.status,b.sampleInterval,b.coverage?.confirmedEmpty||0)}
 }
 r.quality.consistent=r.quality.total.status==='observed'&&KEYS.every(k=>r.quality.dimensions[k].complete);
 return r;
}
export function evaluateCandidate(v,now=Date.now()){
 if(v?.scope!=='all-traffic')throw Error('Wrong observation scope');
 const end=Date.parse(v.scheduledEnd);
 const fixed=v.fixed?qualifyWindow(v.fixed,now):null;
 const full=v.recent?qualifyWindow(v.recent,now):unavail(end-DAY,end,'Missing 24h probe');
 let short=unavail(end-DAY,end,'Missing short windows');
 if(v.short?.length===4)short=combineQualified(v.short.map(x=>qualifyWindow(x,now)),end-DAY,end);
 const lastDay=chooseRecent(full,short);
 const daily=(v.daily||[]).map(x=>qualifyWindow(x,now));
 const start=Date.parse('2026-12-19T16:00:00Z');
 let history=unavail(start,end,'Historical probes incomplete');
 if(daily.length&&Date.parse(daily[0].from)===start&&Date.parse(daily.at(-1).end)===end)history=combineQualified(daily,start,end);
 const hourly=(v.hourlyProbes||[]).map(x=>qualifyWindow(x,now));
 return {fixed,full,short,lastDay,daily,history,hourly,policy:POLICY};
}
