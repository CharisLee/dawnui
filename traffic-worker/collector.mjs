// Shared between the local session adapter and the scheduled Worker. No client credentials.
const HOST='dawnui.csuyincs.dpdns.org';
const START=Date.parse('2026-12-19T16:00:00Z');
const DAY=86400000, WEEK=7*DAY;
const dimensions=['datetimeHour','requestPath','refererHost','countryName','deviceType'];
const query='query Traffic($accountTag: string,$filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$accountTag}){'+dimensions.map(k=>k+':rumPageloadEventsAdaptiveGroups(limit:5000,filter:$filter){count sum{visits} dimensions{'+k+'}}').join(' ')+'}}}';
function safeKey(k,value){
  if(k==='requestPath'&&!/^\/(?:|components\/|apps\/|works\/|author\/|creative\/|process\/|web\/(?:apps\/[a-z-]+\.html|vanta\/|thirty-three\/))$/.test(value))return 'other';
  if(k==='refererHost'&&!['','github.com','hotrepo.ai','link.gitcode.com','127.0.0.1'].includes(value))return 'other';
  if(k==='countryName'&&!/^[A-Z]{2}$/.test(value))return 'ZZ';
  if(k==='deviceType'&&!['desktop','tablet','mobile'].includes(value))return 'other';
  if(k==='datetimeHour'&&!Number.isFinite(Date.parse(value)))throw Error('Invalid timestamp');
  return value;
}
const iso=n=>new Date(n).toISOString().replace('.000Z','Z');
function merge(parts){
  return Object.fromEntries(dimensions.map(k=>{
    const rows=new Map();
    for(const part of parts)for(const [key,v,p] of part[k]){
      const old=rows.get(key)||[0,0];
      rows.set(key,[old[0]+v,old[1]+p]);
    }
    const result=Array.from(rows,([key,counts])=>[key,...counts]);
    if(k==='datetimeHour')result.sort((a,b)=>a[0].localeCompare(b[0]));
    return [k,result];
  }));
}
export async function collect(send,accountTag,siteTag,archive=null,now=Date.now()){
  const end=Math.floor(now/60000)*60000;
  if(!accountTag||!siteTag||end<=START)throw Error('Missing configuration');
  async function read(from,to){
    const filter={AND:[{datetime_geq:iso(from),datetime_lt:iso(to)},{siteTag_in:[siteTag]},{bot:0},{requestHost:HOST}]};
    const raw=await send({query,variables:{accountTag,filter}});
    const result=raw.data?.viewer?.accounts?.[0];
    if(raw.errors?.length||!result)throw Error('Analytics unavailable');
    const part={};
    for(const k of dimensions){
      if(!Array.isArray(result[k])||result[k].length>=5000)throw Error('Incomplete data');
      part[k]=result[k].map(r=>{
        if(![r.count,r.sum.visits].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('Invalid counts');
        return [safeKey(k,r.dimensions[k]),r.sum.visits,r.count];
      });
    }
    return merge([part]);
  }
  // Seal fixed weeks after a full day for late arrivals. Always replace the open period.
  let cursor=archive?.until??START, history=archive?.totals;
  if(cursor<START||cursor>end||(cursor-START)%WEEK)throw Error('Invalid archive');
  while(end-cursor>=WEEK+DAY){
    const week=await read(cursor,cursor+WEEK);
    history=history?merge([history,week]):week;
    cursor+=WEEK;
  }
  const recent=await read(cursor,Math.min(end,cursor+WEEK));
  const parts=history?[history,recent]:[recent];
  if(end>cursor+WEEK)parts.push(await read(cursor+WEEK,end));
  const lastDay=await read(Math.max(START,end-DAY),end);
  const report={host:HOST,from:iso(START),end:iso(end),...merge(parts),lastDay,syncedAt:new Date().toISOString()};
  if(!report.datetimeHour.length)throw Error('Missing history');
  return {report,archive:history?{until:cursor,totals:history}:null};
}
