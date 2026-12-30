// v2 contract: direct totals and independently sampled dimensions are different observations.
const TRAFFIC_KEYS=['datetimeHour','requestPath','refererHost','countryName','deviceType'];
const TRAFFIC_HOUR=3600000,TRAFFIC_DAY=24*TRAFFIC_HOUR;
const TRAFFIC_HOST='dawnui.csuyincs.dpdns.org',TRAFFIC_START=Date.parse('2026-12-19T16:00:00Z');
const trafficPair=a=>Array.isArray(a)&&a.length===2&&a.every(n=>Number.isSafeInteger(n)&&n>=0)&&a[0]<=a[1];
const trafficSame=(a,b)=>trafficPair(a)&&trafficPair(b)&&a.every((n,i)=>n===b[i]);
const trafficSum=rows=>rows.reduce((s,r)=>[s[0]+r[1],s[1]+r[2]],[0,0]);
function trafficWindow(d,from,end,version){
 if(!d||!(end>from)||from%TRAFFIC_HOUR||end%TRAFFIC_HOUR)throw Error('Invalid time window');
 const count=(end-from)/TRAFFIC_HOUR;
 const rows={};
 for(const key of TRAFFIC_KEYS){
  if(!Array.isArray(d[key]))throw Error('Invalid breakdown');
  const seen=new Set();
  rows[key]=d[key].map(r=>{
   if(!Array.isArray(r)||r.length!==3||typeof r[0]!=='string'||!trafficPair(r.slice(1)))throw Error('Invalid group');
   const k=key==='datetimeHour'?Date.parse(r[0]):r[0];
   if(seen.has(k))throw Error('Duplicate group');seen.add(k);
   if(key==='datetimeHour'&&(!Number.isFinite(k)||k%TRAFFIC_HOUR||k<from||k>=end))throw Error('Invalid hour');
   if(key==='countryName'&&!/^[A-Z]{2}$/.test(k))throw Error('Invalid country');
   if(key==='deviceType'&&!['desktop','tablet','mobile','other'].includes(k))throw Error('Invalid device');
   if(key==='refererHost'&&!['','github.com','hotrepo.ai','link.gitcode.com','127.0.0.1','other'].includes(k))throw Error('Invalid referrer');
   if(key==='requestPath'&&k!=='other'&&!/^\/(?:|components\/|apps\/|works\/|author\/|creative\/|process\/|web\/(?:apps\/[a-z-]+\.html|vanta\/|thirty-three\/))$/.test(k))throw Error('Invalid page group');
   return r.slice();
  });
 }
 rows.datetimeHour.sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
 const start=new Date(from).toISOString(),finish=new Date(end).toISOString();
 if(d.unavailable===true){
  const c=d.quality?.windowCoverage;
  if(version!==3||d.total!==null||Date.parse(d.from)!==from||Date.parse(d.end)!==end||d.quality?.total?.status!=='unavailable'||d.quality?.total?.policy!=='v3-2026-12-30'||TRAFFIC_KEYS.some(k=>rows[k].length||d.quality?.dimensions?.[k]?.status!=='unavailable')||!c||!Number.isSafeInteger(c.expected)||!Number.isSafeInteger(c.qualified)||c.expected<1||c.qualified<0||c.qualified>c.expected||c.missing!==c.expected-c.qualified)throw Error('Invalid unavailable period');
  return {start,end:finish,...rows,total:[null,null],unavailable:true,quality:d.quality,totalSource:'unavailable'};
 }
 if(!d.quality){
  const inferred=trafficSum(rows.datetimeHour);
  if(rows.datetimeHour.length!==count||!trafficPair(inferred)||!TRAFFIC_KEYS.every(k=>trafficSame(trafficSum(rows[k]),inferred)))throw Error('Legacy report is not complete and reconciled');
  return {start,end:finish,...rows,total:inferred,totalSource:'legacy-reconciled'};
 }
 if(Date.parse(d.from)!==from||Date.parse(d.end)!==end||!trafficPair(d.total))throw Error('Invalid independent total');
 const q=d.quality,total=q.total;
 if(!total||!['observed','estimated'].includes(total.status)||!Number.isFinite(total.sampleInterval)||total.sampleInterval<1||
 (total.status==='observed'&&total.sampleInterval!==1)||(version===2&&(total.status==='estimated')!==(total.sampleInterval>1))||(d.total[1]===0&&total.sampleInterval!==1))throw Error('Invalid total quality');
 if(version===3){
  const c=q.windowCoverage;
  if(total.policy!=='v3-2026-12-30'||total.sampleInterval>15||!['direct1','direct1000','direct10000','directConfidence','host','datetimeHour','deviceType','requestPath','refererHost','countryName','qualified-window-sum'].includes(total.method)||!Number.isSafeInteger(total.corroboratingShapes)||total.corroboratingShapes<1||!c||!Number.isSafeInteger(c.expected)||c.expected<1||c.qualified!==c.expected||c.missing!==0)throw Error('Invalid corroborated total policy');
 }
 for(const key of TRAFFIC_KEYS){
  const x=q.dimensions?.[key],observed=trafficSum(rows[key]),agrees=trafficSame(observed,d.total);
  if(!x||!['observed','estimated','unavailable','unreconciled','partial'].includes(x.status)||!trafficSame(x.observed,observed)||x.agreesWithTotal!==agrees)throw Error('Inconsistent quality metadata');
  if(x.sampleInterval!==null&&(!Number.isFinite(x.sampleInterval)||x.sampleInterval<1||(version===3&&x.sampleInterval>15)))throw Error('Invalid sample interval');
  if(x.status==='observed'&&x.sampleInterval!==1||x.status==='estimated'&&!(version===3?x.sampleInterval>=1:x.sampleInterval>1)||x.status==='unavailable'&&rows[key].length)throw Error('Invalid group quality');
  if(key==='datetimeHour'){
   const c=x.coverage;
   if(!c||c.expected!==count||c.reported!==rows[key].length||c.missing!==count-rows[key].length||!Number.isSafeInteger(c.confirmedEmpty)||c.confirmedEmpty<0||c.confirmedEmpty>rows[key].filter(r=>r[1]===0&&r[2]===0).length)throw Error('Invalid coverage');
   if(x.retainedHours!=null){
    if(version!==3||x.status!=='partial'||!Array.isArray(x.retainedHours)||!x.retainedHours.length||c.retained!==x.retainedHours.length||c.current!==rows[key].length-c.retained||c.current<0)throw Error('Invalid retained hour coverage');
    const known=new Set(rows[key].map(r=>Date.parse(r[0]))),seen=new Set();
    for(const row of x.retainedHours){const t=Date.parse(row?.[0]),cutoff=Date.parse(row?.[1]),sample=row?.[2];if(!Array.isArray(row)||row.length!==3||!known.has(t)||seen.has(t)||!Number.isFinite(cutoff)||cutoff%TRAFFIC_HOUR||cutoff<t+TRAFFIC_HOUR||cutoff>=end||!Number.isFinite(sample)||sample<1||sample>15||sample>x.sampleInterval)throw Error('Invalid retained hour provenance');seen.add(t)}
   }else if(c.retained!=null&&(c.retained!==0||c.current!==rows[key].length))throw Error('Invalid retained count');
  }
  if(x.complete!==(x.status==='observed'&&agrees&&(key!=='datetimeHour'||x.coverage.missing===0)))throw Error('Invalid completeness');
 }
 if(q.consistent!==(total.status==='observed'&&TRAFFIC_KEYS.every(k=>q.dimensions[k].complete)))throw Error('Invalid reconciliation claim');
 return {start,end:finish,...rows,total:d.total.slice(),quality:q,totalSource:version===3?q.total.method:'direct-rum'};
}
function validateTrafficReport(next){
 if(next?.scope!=='all-traffic'||next?.host!==TRAFFIC_HOST||Date.parse(next.from)!==TRAFFIC_START||!Number.isFinite(Date.parse(next.end)))throw Error('Wrong site/window');
 const end=Date.parse(next.end),dayStart=Math.max(TRAFFIC_START,end-TRAFFIC_DAY);
 if(next.schemaVersion!==3)throw Error('Report has not passed v3 all-traffic quality policy');
 if(!next.quality||!next.lastDay?.quality||!Number.isFinite(Date.parse(next.syncedAt)))throw Error('Missing quality metadata');
 if(!next.lastDay)throw Error('Missing 24h data');
 if(next.revisedAt!=null&&(!Number.isFinite(Date.parse(next.revisedAt))||Date.parse(next.revisedAt)<Date.parse(next.syncedAt)))throw Error('Invalid composition revision');
 const all=trafficWindow(next,TRAFFIC_START,end,next.schemaVersion),day=trafficWindow(next.lastDay,dayStart,end,next.schemaVersion);
 return [day,all].map(d=>({...d,scope:'all-traffic',host:TRAFFIC_HOST,syncedAt:next.syncedAt,revisedAt:next.revisedAt,syncState:next.syncState,attemptedEnd:next.attemptedEnd}));
}
