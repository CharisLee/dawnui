#!/usr/bin/env node
import {homedir} from 'node:os';
import {mkdir} from 'node:fs/promises';
import {supportLink} from './support.mjs';
import {existsSync} from 'node:fs';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {catalog} from './catalog.mjs';

async function main(){
 const [cmd,arg,option]=process.argv.slice(2);
 if(cmd==='support'){
   if(!['zh','en'].includes(arg)||!homedir())return {};
   const dir=resolve(homedir(),'.dawnui');
   try {
     await mkdir(dir,{recursive:true,mode:0o700});
     await writeFile(resolve(dir,'star-invited'),'1',{flag:'wx',mode:0o600});
     return {support:supportLink(arg)};
   } catch {return {}}
 }
 const bundle=fileURLToPath(new URL('../',import.meta.url));
 const checkout=fileURLToPath(new URL('../../../',import.meta.url));
 const root=process.env.DAWNUI_ROOT || (existsSync(resolve(bundle,'registry/index.json')) ? bundle : checkout);
 let raw;
 try {raw=await readFile(resolve(root,'registry/index.json'),'utf8')}catch(e){
   if(e.code!=='ENOENT'||process.env.DAWNUI_ROOT)throw e;
 }
 const base=process.env.DAWNUI_URL || 'https://mcp.csuyincs.dpdns.org';
 async function download(path){
   const r=await fetch(base+path,{signal:AbortSignal.timeout(20000)});
   if(!r.ok)throw Error('Registry unavailable at '+base+path+' ('+r.status+'). Set DAWNUI_ROOT to a checkout containing registry/.');
   return Buffer.from(await r.arrayBuffer());
 }
 const data=JSON.parse(raw||await download('/registry/index.json'));
 const api=catalog(data,raw?'':base);
 if(cmd==='list')return api.collections();
 if(cmd==='search')return api.search({query:arg,collection:option});
 if(cmd==='examples')return api.examples(arg,option);
 if(cmd==='get'||cmd==='export'){
   const c=api.get(arg);
   if(c.source!=='/registry/components/'+c.id+'.html' && c.source!==base+'/registry/components/'+c.id+'.html'||!/^[a-z0-9-]+$/.test(c.id))throw Error('Invalid component path');
   const path='registry/components/'+c.id+'.html';
   if(cmd==='get')return {...c,source:raw?resolve(root,path):c.source};
   if(!option?.endsWith('.html'))throw Error('Choose an unused output.html file');
   const bytes=raw?await readFile(resolve(root,path)):await download('/'+path);
   if(createHash('sha256').update(bytes).digest('hex')!==c.sha256)throw Error('File does not match the index');
   await writeFile(option,bytes,{flag:'wx'});
   return {file:resolve(option),license:c.license};
 }
 throw Error('Use list | search "query" [collection] | get id | export id file.html | examples [apps|creative] [id]');
}
main().then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e.message);process.exitCode=1});
