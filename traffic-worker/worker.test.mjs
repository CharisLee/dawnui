import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
const start=Date.parse('2026-12-19T16:00:00Z');
const day=86400000;
const url='https://dawnui.csuyincs.dpdns.org/insights/traffic.json';
test('scheduled aggregate, repeated runs, archive boundary and last-good fallback',async t=>{
  const kv=new Map();
  const env={ACCOUNT_TAG:'test-account',SITE_TAG:'test-site',ANALYTICS_TOKEN:'test-only',
    TRAFFIC:{get:async(k,type)=>type?JSON.parse(kv.get(k)||'null'):kv.get(k),put:async(k,v)=>kv.set(k,v)}};
  const fetchReport=()=>worker.fetch(new Request(url),env);
  assert.equal((await fetchReport()).status,503);
  const api=t.mock.method(globalThis,'fetch',async (endpoint,options)=>{
    const parts=JSON.parse(options.body).variables.filter.AND;
    assert.equal(parts[2].bot,0);
    assert.equal(parts[3].requestHost,'dawnui.csuyincs.dpdns.org');
    const {datetime_geq:lo,datetime_lt:hi}=parts[0];
    const n=(Date.parse(hi)-Date.parse(lo))/day;
    assert.ok(n>0&&n<=7);
    const fields={datetimeHour:lo,deviceType:'mobile',countryName:'CN',requestPath:'/private',refererHost:'private.example'};
    const account=Object.fromEntries(Object.entries(fields).map(([key,v])=>[key,[{dimensions:{[key]:v},sum:{visits:n},count:n*2}]]));
    return Response.json({data:{viewer:{accounts:[account]}}});
  });
  for(const n of [6,7,8,8,9,15]){
    await worker.scheduled({scheduledTime:start+n*day},env);
    const data=await (await fetchReport()).json();
    assert.deepEqual(data.requestPath,[['other',n,n*2]]);
    assert.deepEqual(data.lastDay.refererHost,[['other',1,2]]);
    assert.doesNotMatch(JSON.stringify(data),/private|test-only|test-account|test-site/);
  }
  const saved=kv.get('report');
  api.mock.mockImplementation(async()=>new Response('',{status:403}));
  await assert.rejects(worker.scheduled({scheduledTime:start+16*day},env));
  assert.equal(await (await fetchReport()).text(),saved);
});
