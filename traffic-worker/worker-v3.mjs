import {collectV3} from './collector-v3.mjs';
import {retainHourlyObservations} from './hourly-retention.mjs';
const REPORT='report-all-v3', ARCHIVE='closed-days-v3-all', STATUS='traffic-status-v3-all', HISTORY='history-last-good-v3-all';
export default {
 async scheduled(event,env){
  const now=Number(event.scheduledTime)||Date.now(),attemptedAt=new Date(now).toISOString();
  try{
   const archive=await env.TRAFFIC.get(ARCHIVE,'json');
   const send=async payload=>{
    const response=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{authorization:'Bearer '+env.ANALYTICS_TOKEN,'content-type':'application/json'},body:JSON.stringify(payload)});
    if(!response.ok)throw Error('Analytics HTTP '+response.status);
    return response.json();
   };
   const {report:collected,archive:next,calls}=await collectV3(send,env.ACCOUNT_TAG,env.SITE_TAG,archive,now);
   const previous=await env.TRAFFIC.get(REPORT,'json');
   const report=retainHourlyObservations(collected,previous);
   if(next.parts.length!==(archive?.parts?.length||0))await env.TRAFFIC.put(ARCHIVE,JSON.stringify(next));
   if(report.lastDay.unavailable){
     await env.TRAFFIC.put(STATUS,JSON.stringify({state:'failed',attemptedAt,reason:'latest-period-unverified',calls}));
     return; // Keep the last real qualified public observation and older archive unchanged.
   }
   let previousHistoryEnd;
   if(!report.unavailable){
    const {lastDay,...h}=report;
    await env.TRAFFIC.put(HISTORY,JSON.stringify(h));
   }else{
    const old=await env.TRAFFIC.get(HISTORY,'json');if(old?.scope==='all-traffic'&&!old.unavailable&&Number.isFinite(Date.parse(old.end)))previousHistoryEnd=old.end;
   }
   await env.TRAFFIC.put(REPORT,JSON.stringify({...report,...(previousHistoryEnd?{previousHistoryEnd}:{})}));
   await env.TRAFFIC.put(STATUS,JSON.stringify({state:report.unavailable?'partial':'ready',attemptedAt,calls}));
  }catch{
   await env.TRAFFIC.put(STATUS,JSON.stringify({state:'failed',attemptedAt,reason:'collection-failure'}));
   throw Error('Traffic collection failed; previous verified report retained');
  }
 },
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname!=='/insights/traffic.json'||!['GET','HEAD'].includes(request.method))return new Response(null,{status:404});
  const report=await env.TRAFFIC.get(REPORT,'json');
  if(!report||report.schemaVersion!==3||report.scope!=='all-traffic'||report.lastDay?.unavailable||report.qualityPolicy!=='v3-2026-12-30')return new Response(null,{status:503});
  const status=await env.TRAFFIC.get(STATUS,'json');
  const body={...report,syncState:status?.state==='failed'?'failed':report.unavailable?'partial':'ready',...(status?.attemptedAt?{lastAttemptAt:status.attemptedAt}:{})};
  return new Response(request.method==='HEAD'?null:JSON.stringify(body),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=30','x-content-type-options':'nosniff'}});
 }
};
