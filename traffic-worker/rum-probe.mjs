// Private RUM diagnostics v3. No production data is published.
// Same existing Worker, hourly cron, route and token. Only anonymous aggregate queries.
export const HOST='dawnui.csuyincs.dpdns.org', H=3600000, DAY=24*H, SIX=6*H, START=Date.parse('2026-12-19T16:00:00Z');
const FIXED_END=Date.parse('2026-12-29T13:00:00Z'), LIMIT=1000, BUDGET=36;
export const KEYS=['datetimeHour','requestPath','refererHost','countryName','deviceType'];
const CANDIDATE='candidate-v3', STATE='candidate-v3-status';
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
const validPair=a=>a.length===2&&a.every(n=>Number.isSafeInteger(n)&&n>=0)&&a[0]<=a[1];
const sum=rows=>rows.reduce((a,r)=>[a[0]+r[1],a[1]+r[2]],[0,0]);
function safeKey(k,key){
 if(typeof key!=='string')throw Error('Invalid group key');
 if(k==='requestPath'&&!/^\/(?:|components\/|apps\/|works\/|author\/|creative\/|process\/|web\/(?:apps\/[a-z-]+\.html|vanta\/|thirty-three\/))$/.test(key))return 'other';
 if(k==='refererHost'&&!['','github.com','hotrepo.ai','link.gitcode.com','127.0.0.1'].includes(key))return 'other';
 if(k==='countryName'&&!/^[A-Z]{2}$/.test(key))return 'ZZ';
 if(k==='deviceType'&&!['desktop','tablet','mobile'].includes(key))return 'other';
 if(k==='requestHost'&&key!==HOST)throw Error('Host dimension mismatch');
 if(k==='datetimeHour'){const t=Date.parse(key);if(!Number.isFinite(t)||t%H)throw Error('Bad time');return iso(t)}
 return key;
}
function observation(list,k,from,to,limit){
 if(!Array.isArray(list))return {status:'unavailable',reason:'missing response'};
 if(!list.length)return {status:'unavailable',reason:'no source rows'};
 if(list.length>=limit&&k || !k&&list.length!==1)return {status:'unavailable',reason:'unexpected row count or truncated'};
 const seen=new Set(),parts=[],samples=[];
 try{
  for(const row of list){
   const pair=[row?.sum?.visits,row?.count],s=row?.avg?.sampleInterval;
   if(!validPair(pair)||!Number.isFinite(s)||s<1)throw Error('Invalid aggregate');
   const original=k?row?.dimensions?.[k]:'total';
   if(seen.has(original))throw Error('Duplicate group');seen.add(original);
   const key=k?safeKey(k,original):'total';
   if(k==='datetimeHour'&&(Date.parse(key)<from||Date.parse(key)>=to))throw Error('Out of window');
   parts.push([key,...pair]);samples.push(s);
  }
 }catch{return {status:'unavailable',reason:'invalid metadata or group'}}
 const total=sum(parts);if(!validPair(total))return {status:'unavailable',reason:'invalid aggregate'};
 const collapsed=new Map();for(const [k,v,n] of parts){const [a,b]=collapsed.get(k)||[0,0];collapsed.set(k,[v+a,n+b])}
 const rows=[...collapsed.entries()].map(([k,[v,n]])=>[k,v,n]);
 const sampleMin=Math.min(...samples),sampleMax=Math.max(...samples);
 const result={status:sampleMax===1?'observed':'estimated',total,sampleMin,sampleMax,returned:list.length,...(k?{rows}:{}),...(k==='datetimeHour'?{coverage:{expected:(to-from)/H,reported:rows.length,missing:(to-from)/H-rows.length}}:{})};
 if(!k&&list[0]?.confidence?.count){const c=list[0].confidence.count;const keys=['estimate','lower','upper','sampleSize'];if(keys.every(v=>Number.isFinite(c[v])))result.confidence=Object.fromEntries(keys.map(v=>[v,c[v]]))}
 return result;
}
export const direct=(alias,limit,confidence=false)=>({alias,limit,key:null,confidence});
export const group=(k,alias=k)=>({alias,limit:LIMIT,key:k});
export const specs=()=>[direct('direct1000',1000),...KEYS.map(k=>group(k))];
const shell=inside=>'query Traffic($accountTag: string,$filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$accountTag}){'+inside+'}}}';
export const query=queries=>shell(queries.map(({alias,limit,key,confidence})=>alias+':rumPageloadEventsAdaptiveGroups(limit:'+limit+',filter:$filter'+(key?',orderBy:['+key+'_ASC]':'')+'){count sum{visits} avg{sampleInterval}'+(key?' dimensions{'+key+'}':'')+(confidence?' confidence(level:0.95){count{estimate lower upper sampleSize}}':'')+'}').join(' '));
function reason(raw){
 if(raw?.errors?.length)return 'GraphQL endpoint rejected query shape';
 return 'missing GraphQL account aggregate';
}
export async function probe(send,specs,from,to){
 const out={from:iso(from),end:iso(to),observations:{}};
 try{
  const data=await send(specs,from,to);const r=data?.data?.viewer?.accounts?.[0];
  if(!r||data?.errors?.length){out.error=reason(data);return out}
  for(const s of specs)out.observations[s.alias]=observation(r[s.alias],s.key,from,to,s.limit);
 }catch(e){out.error=/^Analytics HTTP [0-9]+$/.test(e?.message)?e.message:'aggregate query failed'}
 return out;
}
export function mergeProbes(...parts){return {from:parts[0].from,end:parts[0].end,observations:Object.assign({},...parts.map(v=>v.observations)),errors:parts.map(v=>v.error).filter(Boolean)}}
export function hoursFor(recent,end){
 const from=end-DAY, xs=recent?.observations?.datetimeHour?.rows||[], by=new Map(xs.map(r=>[Date.parse(r[0]),r[2]]));
 const missing=[];for(let t=from;t<end;t+=H)if(!by.has(t))missing.push(t);
 const ranked=[...by.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
 const sample=[missing[0],ranked[0]?.[0],ranked.at(-1)?.[0],from+12*H,from,end-H];
 return [...new Set(sample.filter(t=>Number.isFinite(t)))].slice(0,4);
}
