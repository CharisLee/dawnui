import {collect} from './collector.mjs';
export default {
  async scheduled(event,env){
    const archive=await env.TRAFFIC.get('closed-weeks','json');
    const send=async payload=>{
      const res=await fetch('https://api.cloudflare.com/client/v4/graphql',{
        method:'POST',headers:{authorization:'Bearer '+env.ANALYTICS_TOKEN,'content-type':'application/json'},
        body:JSON.stringify(payload)
      });
      if(!res.ok)throw Error('Cloudflare Analytics HTTP '+res.status);
      return res.json();
    };
    const next=await collect(send,env.ACCOUNT_TAG,env.SITE_TAG,archive,event.scheduledTime);
    if(next.archive?.until!==archive?.until)await env.TRAFFIC.put('closed-weeks',JSON.stringify(next.archive));
    await env.TRAFFIC.put('report',JSON.stringify(next.report));
  },
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname!=='/insights/traffic.json'||!['GET','HEAD'].includes(request.method))return new Response(null,{status:404});
    const report=await env.TRAFFIC.get('report');
    if(!report)return new Response(null,{status:503});
    return new Response(request.method==='HEAD'?null:report,{headers:{
      'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=30','x-content-type-options':'nosniff'
    }});
  }
};
