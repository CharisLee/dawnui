import {retiredIds} from '../skills/dawnui/scripts/catalog.mjs';
import {writeReleaseInfo} from './release-info.mjs';
import {mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import data from '../registry/index.json' with {type:'json'};
const dir='.worker-assets';
await rm(dir,{recursive:true,force:true});
await mkdir(dir+'/registry/components',{recursive:true});
for(const c of data.components){
 if(!/^[a-z0-9-]+$/.test(c.id)||c.source!=='/registry/components/'+c.id+'.html')throw Error(c.id);
 const bytes=await readFile('.'+c.source);
 if(createHash('sha256').update(bytes).digest('hex')!==c.sha256)throw Error(c.id);
 await writeFile(dir+c.source,bytes);
 c.preview=c.source;
}
await writeFile(dir+'/registry/index.json',JSON.stringify({...data,examples:[]}));
await writeFile(dir+'/LICENSE.md',await readFile('LICENSE.md'));
console.log(data.components.length,'verified components');
await writeFile(dir+'/.assetsignore','**/._*\n._*\n.DS_Store\n');
await writeReleaseInfo(dir, 'dawnui-mcp');

await writeFile(dir+'/_redirects',Array.from(retiredIds,([old,current])=>
  '/registry/components/'+old+'.html /registry/components/'+current+'.html 301'
).join('\n')+'\n');
