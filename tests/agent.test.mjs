import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createServer} from 'node:http';
import {catalog} from '../skills/dawnui/scripts/catalog.mjs';
import data from '../registry/index.json' with {type:'json'};
import httpMcp from '../api/mcp.mjs';
import action from '../api/dawnui.mjs';
test('registry matches the files and all collections',async()=>{
 assert.equal(new Set(data.components.map(c=>c.id)).size,data.components.length);
 for(const c of data.collections)assert.equal(data.components.filter(x=>x.collection===c.number).length,c.count);
 for(const c of data.components){
   const html=await readFile('.'+c.source);
   assert(html.includes(data.notice));
   assert.equal(createHash('sha256').update(html).digest('hex'),c.sha256);
 }
});
test('Chinese and English search, ID and collection handling',()=>{
 const a=catalog(data);
 for(const [query,id] of [['像碎纸机一样删除文件','cut-room'],['AI 对话','prompt-composer'],['流体玻璃卡片','glass-metrics'],['approval gate','approval-gate']])assert.equal(a.search({query}).results[0].id,id);
 assert.equal(a.search({collection:'09'}).total,36);
 assert.equal(a.get('approval-gate').collection,'09');
 assert.throws(()=>a.get('../LICENSE.md'));
 assert(a.examples('apps','analytics').results.length===1);
});
test('STDIO, HTTP MCP and GPT Action',async t=>{
 const s=createServer((req,res)=>req.url.startsWith('/api/mcp')?httpMcp(req,res):action(req,res));
 await new Promise(ok=>s.listen(0,'127.0.0.1',ok));
 t.after(()=>s.close());
 const base='http://127.0.0.1:'+s.address().port;
 for(const transport of [new StdioClientTransport({command:process.execPath,args:['mcp/stdio.mjs']}),new StreamableHTTPClientTransport(new URL(base+'/api/mcp'))]){
   const client=new Client({name:'smoke',version:'1.0'});
   try{
    await client.connect(transport);
    const {tools}=await client.listTools();
    assert(tools.every(x=>x.annotations.readOnlyHint));
    async function call(name,args){const r=await client.callTool({name,arguments:args});assert(!r.isError,r.content[0].text);return JSON.parse(r.content[0].text)}
    assert.equal((await call('list_collections',{})).total,data.components.length);
    const hit=(await call('search_components',{query:'吸入收藏',limit:1})).results[0];
    assert.equal(hit.id,'pocket-print');
    assert((await call('get_component',{id:hit.id})).source.endsWith('pocket-print.html'));
    for(const locale of ['zh','en']){
      const {support}=await call('get_component',{id:hit.id,firstSupportLocale:locale});
      assert.equal(support.url,'https://github.com/csuyincs-creator/dawnui');
      assert.match(support.label,locale==='zh'?/喜欢/:/Enjoyed/);
    }
    assert(!('support' in await call('get_component',{id:hit.id})));
    if(tools.some(x=>x.name==='read_component_source'))assert((await call('read_component_source',{id:hit.id})).text.includes('Required Notice'));
   }finally{await client.close()}
 }
 const get=q=>fetch(base+'/api/dawnui?'+q);
 assert.equal((await (await get('op=search_components&query=approval%20gate')).json()).results[0].id,'approval-gate');
 assert.equal((await get('op=get_component&id=missing')).status,404);
 assert.equal((await get('op=search_components&limit=999')).status,400);
 assert.equal((await fetch(base+'/api/mcp',{method:'POST',headers:{Origin:'https://example.org'}})).status,403);
});

test('Skill support link appears at most once per home across locales',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 for(const first of ['zh','en']){
   const home=await mkdtemp(join(tmpdir(),'dawnui-test-'));
   t.after(()=>rm(home,{recursive:true,force:true}));
   const run=lang=>JSON.parse(execFileSync(process.execPath,['skills/dawnui/scripts/dawnui.mjs','support',lang],{env:{...process.env,HOME:home,USERPROFILE:home}}));
   assert.match(run(first).support.label,first==='zh'?/喜欢/:/Enjoyed/);
   assert.deepEqual(run('en'),{});
   assert.deepEqual(run('zh'),{});
 }
});

test('legacy Tactile calls resolve to current exports',async()=>{
 const {retiredIds}=await import('../skills/dawnui/scripts/catalog.mjs');
 const api=catalog(data);
 for(const [old,id] of retiredIds){
   assert(!data.components.some(c=>c.id===old));
   assert.equal(api.get(old).id,id);
   assert.equal(api.get(id).collection,'08');
 }
 assert.equal(api.get('file-drop-15').collection,'09');
});
