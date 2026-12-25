import {mkdtemp, mkdir, readFile, writeFile, copyFile, rm, rename} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve, join} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import data from '../registry/index.json' with {type:'json'}
import manifest from '../npm/package.json' with {type:'json'}
import {retiredIds} from '../skills/dawnui/scripts/catalog.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
const output = resolve(process.argv[2] || '.npm-assets')
const temp = await mkdtemp(join(tmpdir(),'dawnui-free-'))
const pkg = join(temp,'package')
const write = (path,text) => writeFile(join(pkg,path),text)
const names = new Set()
const exportsList = []
const reactType = "import type {ComponentType, IframeHTMLAttributes} from 'react'\ndeclare const Embed: ComponentType<Omit<IframeHTMLAttributes<HTMLIFrameElement>,'src'|'srcDoc'|'children'>>\nexport default Embed\n"

try {
  if (data.components.length !== 387 || data.collections.length !== 11 ||
      data.collections.some(c=>data.components.filter(item=>item.collection===c.number).length!==c.count))
    throw Error('Review Free registry membership before packaging')
  await mkdir(join(pkg,'html'),{recursive:true})
  await mkdir(join(pkg,'react'))
  for (const file of ['cli.mjs','index.mjs','index.d.mts','README.md'])
    await copyFile(join(root,'npm',file),join(pkg,file))
  await copyFile(join(root,'LICENSE.md'),join(pkg,'LICENSE.md'))
  await copyFile(join(root,'skills/dawnui/scripts/catalog.mjs'),join(pkg,'catalog.mjs'))
  const {private: localOnly, ...metadata} = manifest
  await write('package.json',JSON.stringify(metadata,null,2))
  for (const item of data.components) {
    const {id} = item
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id==='index' || retiredIds.has(id)) throw Error(id)
    const source = await readFile(join(root,'registry/components',id+'.html'),'utf8')
    if (!source.includes(data.notice) || createHash('sha256').update(source).digest('hex')!==item.sha256)
      throw Error('Invalid Free export: '+id)
    const name = id.split('-').map(word=>word[0].toUpperCase()+word.slice(1)).join('').replace(/^([0-9])/,'Dawn$1')
    if (names.has(name)) throw Error('Duplicate export '+name)
    names.add(name)
    item.reactName = name
    await write('html/'+id+'.mjs','export default '+JSON.stringify(source)+'\n')
    await write('html/'+id+'.d.mts','declare const html: string\nexport default html\n')
    await write('react/'+id+'.mjs',`import {createElement} from 'react'
import source from '../html/${id}.mjs'

export default function ${name}({style, ...props} = {}) {
  return createElement('iframe', {
    title: ${JSON.stringify(item.en)}, width: '100%', height: 420,
    ...props, style: {border:0, ...style}, srcDoc: source
  })
}
`)
    await write('react/'+id+'.d.mts',reactType)
    exportsList.push("export {default as "+name+"} from './"+id+".mjs'")
  }
  for (const [old,id] of retiredIds) {
    if (!data.components.some(item=>item.id===id)) throw Error('Missing alias target '+id)
    for (const dir of ['html','react']) for(const ext of ['mjs','d.mts'])
      await write(dir+'/'+old+'.'+ext,"export {default} from './"+id+".mjs'\n")
  }
  for (const ext of ['mjs','d.mts']) await write('react/index.'+ext,exportsList.join('\n')+'\n')
  await write('data.mjs','export default '+JSON.stringify({collections:data.collections,components:data.components,license:data.license,notice:data.notice})+'\n')
  const filename = execFileSync('npm',['pack','--silent','--ignore-scripts','--pack-destination',temp],{cwd:pkg,encoding:'utf8'}).trim()
  await mkdir(output,{recursive:true})
  const target = join(output,filename)
  const pending = target+'.'+process.pid
  await copyFile(join(temp,filename),pending)
  await rename(pending,target)
  console.log(target)
} finally {
  await rm(temp,{recursive:true,force:true})
}
