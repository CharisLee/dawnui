// Retain earlier, independently qualified observations for the same absolute UTC hour.
// This never alters direct totals or creates a zero, and every retained row carries its original source cutoff.
import {POLICY,HOUR,DAY} from './quality-v3.mjs';
import {HOST,START} from './rum-probe.mjs';
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
const pair=a=>Array.isArray(a)&&a.length===2&&a.every(n=>Number.isSafeInteger(n)&&n>=0)&&a[0]<=a[1];
const sum=rows=>rows.reduce((s,r)=>[s[0]+r[1],s[1]+r[2]],[0,0]);
const same=(a,b)=>pair(a)&&pair(b)&&a.every((n,i)=>n===b[i]);
const interval=s=>Number.isFinite(s)&&s>=1&&s<=POLICY.maximumAverageInterval;
function validReport(r){
 return r?.schemaVersion===3&&r.scope==='all-traffic'&&r.host===HOST&&r.qualityPolicy===POLICY.version&&Date.parse(r.from)===START&&Number.isFinite(Date.parse(r.end));
}
function evidence(d){
 const from=Date.parse(d?.from),end=Date.parse(d?.end),q=d?.quality?.dimensions?.datetimeHour,c=q?.coverage;
 if(d?.unavailable===true||!pair(d?.total)||d.quality?.total?.policy!==POLICY.version||!Number.isSafeInteger(d.quality.total.corroboratingShapes)||d.quality.total.corroboratingShapes<1||!Number.isFinite(from)||!Number.isFinite(end)||from%HOUR||end%HOUR||end<=from||!Array.isArray(d.datetimeHour)||!q||!c||!['observed','estimated','partial','unavailable','unreconciled'].includes(q.status)||!same(sum(d.datetimeHour),q.observed)||c.expected!==(end-from)/HOUR||c.reported!==d.datetimeHour.length||c.missing!==c.expected-c.reported)return null;
 if(d.datetimeHour.length&&(!interval(q.sampleInterval)||q.status==='unavailable'))return null;
 const rows=new Map(),priorRetained=new Map();
 for(const row of d.datetimeHour){
  const t=Date.parse(row?.[0]);
  if(!Array.isArray(row)||row.length!==3||!pair(row.slice(1))||!Number.isFinite(t)||t%HOUR||t<from||t>=end||rows.has(t))return null;
  rows.set(t,row);
 }
 for(const x of q.retainedHours||[]){
   if(!Array.isArray(x)||x.length!==3)return null;
   const t=Date.parse(x[0]),cutoff=Date.parse(x[1]),s=x[2];
   if(!rows.has(t)||priorRetained.has(t)||!Number.isFinite(cutoff)||cutoff%HOUR||cutoff<t+HOUR||cutoff>=end||!interval(s)||s>q.sampleInterval)return null;
   priorRetained.set(t,[iso(t),iso(cutoff),s]);
 }
 if(priorRetained.size){
   if(q.status!=='partial'||c.retained!==priorRetained.size||c.current!==rows.size-priorRetained.size)return null;
 }else if(c.retained!=null&&(c.retained!==0||c.current!==rows.size))return null;
 return {from,end,q,rows,priorRetained};
}
function retainPeriod(current,previous){
 const a=evidence(current),b=evidence(previous);
 if(!a||!b||b.end>=a.end||a.from>=b.end||!b.rows.size)return current;
 const r=structuredClone(current),retained=new Map(a.priorRetained),rows=new Map(a.rows);
 for(const [t,row] of b.rows){
  if(t<a.from||t>=a.end||rows.has(t))continue;
  const source=b.priorRetained.get(t)||[iso(t),iso(b.end),b.q.sampleInterval];
  if(!interval(source[2]))continue;
  rows.set(t,row.slice());retained.set(t,source);
 }
 if(retained.size===a.priorRetained.size)return current;
 const q=a.q,observed=sum([...rows.values()]),latest=[...rows.entries()].sort((x,y)=>x[0]-y[0]),old=[...retained.entries()].sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
 const sampleInterval=Math.max(q.sampleInterval||1,...old.map(x=>x[2]));
 r.datetimeHour=latest.map(x=>x[1]);r.quality.dimensions.datetimeHour={status:'partial',sampleInterval,observed,agreesWithTotal:same(observed,r.total),complete:false,coverage:{...q.coverage,expected:(a.end-a.from)/HOUR,reported:rows.size,missing:(a.end-a.from)/HOUR-rows.size,current:rows.size-retained.size,retained:retained.size,confirmedEmpty:q.coverage.confirmedEmpty||0},retainedHours:old};
 r.quality.consistent=false;return r;
}
export function retainHourlyObservations(current,previous){
 if(!validReport(current)||!validReport(previous)||Date.parse(previous.end)>=Date.parse(current.end))return current;
 const a=current.lastDay,b=previous.lastDay;
 if(Date.parse(a?.end)!==Date.parse(current.end)||Date.parse(b?.end)!==Date.parse(previous.end)||Date.parse(a.from)!==Math.max(START,Date.parse(a.end)-DAY)||Date.parse(b.from)!==Math.max(START,Date.parse(b.end)-DAY))return current;
 const all=retainPeriod(current,previous),lastDay=retainPeriod(a,b);
 if(all===current&&lastDay===a)return current;
 return {...all,lastDay,revisedAt:new Date(Math.max(Date.now(),Date.parse(current.syncedAt)||0)).toISOString()};
}
