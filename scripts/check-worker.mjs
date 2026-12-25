import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createHash} from 'node:crypto';
const base=process.argv[2]||'https://mcp.csuyincs.dpdns.org';
const client=new Client({name:'dawn-check',version:'1'});
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp')));
 const {tools}=await client.listTools();
 console.log(tools.map(t=>t.name));
 async function call(name,args={}){
  const result=await client.callTool({name,arguments:args});
  assert(!result.isError,result.content[0].text);
  return JSON.parse(result.content[0].text);
 }
 const {total}=await call('list_collections');
 console.log(total);
 const [hit]=(await call('search_components',{query:'吸入收藏'})).results;
 assert.equal(hit.id,'pocket-print');
 const c=await call('get_component',{id:hit.id});
 assert.equal(c.support,undefined);
 for(const firstSupportLocale of ['zh','en']){
  const {support}=await call('get_component',{id:hit.id,firstSupportLocale});
  assert.equal(support.url,'https://github.com/csuyincs-creator/dawnui');
  assert.match(support.label,firstSupportLocale==='zh'?/喜欢/:/Enjoyed/);
 }
 assert.equal((await call('get_component',{id:hit.id})).support,undefined);
 assert.equal(c.preview,c.source);
 assert.equal(new URL(c.source).origin,'https://mcp.csuyincs.dpdns.org');
 const bytes=Buffer.from(await (await fetch(base+new URL(c.source).pathname)).arrayBuffer());
 assert.equal(createHash('sha256').update(bytes).digest('hex'),c.sha256);
 const slice=await call('read_component_source',{id:hit.id});
 assert.equal(slice.text,bytes.toString().slice(0,12000));
 assert.equal((await fetch(base+'/mcp',{method:'POST',headers:{Origin:'https://example.org'}})).status,403);
 console.log('OK',hit.id,bytes.length);
}finally{await client.close()}
