import {retiredIds} from '../skills/dawnui/scripts/catalog.mjs';
import { chromium } from 'playwright-core';
import { readFile, mkdir, writeFile, rename, mkdtemp, rm } from 'node:fs/promises';
import { resolve, relative, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] || fileURLToPath(new URL('../', import.meta.url)));
const staging = await mkdtemp(join(root,'.registry-build-'));
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({locale:'zh-CN'});
  const origin = 'http://localhost:9911';
  // Replay the site from disk, without calling external services or a running dev server.
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) return route.abort();
    const path = resolve(root,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
    if (relative(root,path).startsWith('..')) return route.abort();
    try { await route.fulfill({path}); } catch { await route.abort(); }
  });
  await page.goto(origin+'/components/',{waitUntil:'domcontentloaded'});
  const entries = await page.evaluate(()=>Gallery.entries.map(({it,set,sid,i,number,type,hands})=>({
    id:it.motionId || it.en.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),
    zh:it.zh,en:it.en,collection:Gallery.setNo(set),set:set.id,number,type,
    typeName:Gallery.typeOf[type].zh,group:it.axis,interaction:hands?'hands':'auto',
    description:{zh:it.dZh,en:it.dEn},how:it.how,keywords:it.searchAliases||'',
    preview:'/components/?set='+set.id+'&q='+encodeURIComponent(it.en)
  })));
  const collections=await page.evaluate(()=>Gallery.sets.map(s=>({number:Gallery.setNo(s),set:s.id,...s.name,count:s.items.length})));
  const examples=await page.evaluate(()=>window.DawnInterfaces);
  const demos=examples || JSON.parse((await readFile(join(root,'web/catalog.js'),'utf8')).replace(/^\s*window\.DawnInterfaces\s*=\s*/, '').trim().replace(/;$/,''));
  const license=await readFile(join(root,'LICENSE.md'),'utf8');
  const notice=license.split('\n').find(line=>line.startsWith('Copyright (c)'));
  if (!notice || !license.startsWith('MIT License') || !entries.length) throw Error('Missing license or components');
  const ids=new Set(retiredIds.keys());
  await mkdir(join(staging,'components'));
  for (const [i,e] of entries.entries()){
    if(!e.id || !e.type || !e.zh)throw Error(JSON.stringify(e));
    if(ids.has(e.id)) e.id+='-'+e.set;
    if(ids.has(e.id)) throw Error(e.id);
    ids.add(e.id);
    const html=await page.evaluate(i=>Gallery.fullSnippet(Gallery.entries[i]),i);
    if(!/^<!doctype html>/i.test(html))throw Error('Invalid HTML '+e.id);
    const source=html;
    if (!source.includes(notice)) throw Error('Missing license notice '+e.id);
    e.bytes=Buffer.byteLength(source);
    e.sha256=createHash('sha256').update(source).digest('hex');
    e.source='/registry/components/'+e.id+'.html';
    await writeFile(join(staging,'components',e.id+'.html'),source);
  }
  const index={version:1,license:'MIT',notice,collections,
    examples:demos.map(({key,kind,zh,en,src,cover})=>({id:key,kind,zh,en,preview:'/'+kind+'/#'+key,source:'/web/'+src,cover:'/web/'+cover})),components:entries};
  await writeFile(join(staging,'index.json'),JSON.stringify(index,null,2)+'\n');
  const dest=join(root,'registry');
  await mkdir(join(dest,'components'),{recursive:true});
  for(const e of entries) await rename(join(staging,'components',e.id+'.html'),join(root,e.source));
  await rename(join(staging,'index.json'),join(dest,'index.json'));
  for(const [old,current] of retiredIds){
    if(entries.some(e=>e.id===current)) await rm(join(dest,'components',old+'.html'),{force:true});
  }
  console.log(entries.length,collections.length,index.examples.length,entries.reduce((a,e)=>a+e.bytes,0));
} finally {
  await browser.close();
  await rm(staging,{recursive:true,force:true});
}
