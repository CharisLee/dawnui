import {writeReleaseInfo} from './release-info.mjs';
import {cp,rm,stat,writeFile} from 'node:fs/promises';
import {basename,join} from 'node:path';
const dest='.site-assets';
await rm(dest,{recursive:true,force:true});
const entries=['index.html','LICENSE.md','insights','apps','author','components','creative','lib','process','site','web','works'];
let total=0,count=0;
for(const entry of entries)await cp(entry,join(dest,entry),{recursive:true,filter:async path=>{
 if(path.endsWith('traffic.json') || basename(path).startsWith('.'))return false;
 const info=await stat(path);
 if(info.isFile()){
  if(info.size>25*1024**2)throw Error('File too large '+path);
  total+=info.size;
  count++;
 }
 return true;
}});
if(count>19995)throw Error('Too many assets');
await writeFile(dest+'/.assetsignore','**/._*\n._*\n.DS_Store\n');
await writeFile(dest+'/_headers','/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n');
await writeFile(dest+'/404.html','<!doctype html><meta charset="utf-8"><title>404 · DawnUI</title><style>body{font:18px system-ui;margin:14vw}a{color:inherit}b{color:#f50}</style><b>404</b><h1>DawnUI</h1><p>页面不存在 · Page not found</p><a href="/">返回首页 · Home →</a>');
const pages=['insights','apps','author','components','creative','process','works','web','web/vanta','web/thirty-three'];
await writeFile(dest+'/_redirects',['/ /index.html 200',...pages.flatMap(p=>['/'+p+' /'+p+'/ 301','/'+p+'/ /'+p+'/index.html 200'])].join('\n')+'\n');
console.log({count,total});
await writeReleaseInfo(dest, 'dawnui-site');
