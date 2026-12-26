import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.argv[2]||'https://dawnui.csuyincs.dpdns.org';
const paths=['/','/insights/','/insights/traffic.js','/insights/traffic.css','/components/?set=15','/apps/','/creative/','/author/','/works/','/process/','/web/','/web/vanta/','/web/thirty-three/','/site/works-data.js','/site/catalog.js','/lib/set-17.js','/site/moss/viewer.html','/process/bento.html','/web/apps/analytics.html'];
await Promise.all(paths.map(async path=>{
 const url=new URL(path,base);
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
 assert.equal(response.status,200,path);
 let bytes=Buffer.from(await response.arrayBuffer());
 if(['/', '/components/','/apps/','/creative/','/author/','/works/'].includes(url.pathname)){
   bytes=Buffer.from(bytes.toString().replace('<script src="/author/_community/community.js" defer></script>',''));
 }
 const local=await readFile('.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
 assert(bytes.equals(local),path+' differs from local file');
}));
assert.equal((await fetch(base+'/__missing__')).status,404);
console.log('Verified',paths.length,'pages/assets and 404',base);
