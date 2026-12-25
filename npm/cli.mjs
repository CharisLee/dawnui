#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {mkdir, open, link, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {join, resolve, dirname, basename} from 'node:path'
import {createHash} from 'node:crypto'
import {collections, components, get, search, html} from './index.mjs'
import manifest from './package.json' with {type:'json'}

const help = `DawnUI Free
  dawnui list [--collection 08]
  dawnui search "玻璃" [--type inputs] [--limit 10]
  dawnui get <id>
  dawnui add <id> ... [--dir ./dawnui]
  dawnui export <id> <file.html>
  --json   machine-readable output
  --version`

async function save(ids, directory, filename) {
  if (!ids.length) throw Error('Specify a component ID. Try dawnui search glass')
  const items = [...new Set(ids.map(id => get(id).id))]
  const files = await Promise.all(items.map(async id => {
    const source = await html(id)
    if (createHash('sha256').update(source).digest('hex') !== get(id).sha256)
      throw Error('Invalid source for ' + id)
    return {id, source, path: resolve(directory, filename || id + '.html')}
  }))
  await mkdir(directory, {recursive:true})
  const staging = await mkdtemp(join(directory, '.dawnui-'))
  const installed = []
  try {
    for (const file of files) {
      const temp = join(staging, file.id)
      await writeFile(temp, file.source)
      // Publish a complete file exclusively, including when two installs race.
      try {
        await link(temp, file.path)
      } catch (error) {
        if (!['EPERM','ENOTSUP','EOPNOTSUPP','ENOSYS'].includes(error.code)) throw error
        // Removable drives may not support hard links.
        const handle = await open(file.path,'wx')
        installed.push(file.path)
        try { await handle.writeFile(file.source) }
        finally { await handle.close() }
        continue
      }
      installed.push(file.path)
    }
    return installed
  } catch (error) {
    for (const path of installed) await rm(path, {force:true})
    if (error.code === 'EEXIST') throw Error('File already exists: ' + error.dest)
    throw error
  } finally {
    await rm(staging, {recursive:true, force:true})
  }
}

async function main() {
  const {positionals:[command,...args], values} = parseArgs({
    allowPositionals:true,
    options:{
      dir:{type:'string',short:'d'}, collection:{type:'string',short:'c'},
      type:{type:'string'}, limit:{type:'string'}, json:{type:'boolean'},
      help:{type:'boolean',short:'h'}, version:{type:'boolean',short:'v'}
    }
  })
  if (values.version) return console.log(manifest.version)
  if (values.help || !command) return console.log(help)
  const collection = values.collection?.padStart(2,'0')
  if (collection && !collections.some(c => c.number === collection)) throw Error('Unknown collection')
  const limit = Number(values.limit ?? (command === 'list' ? components.length : 10))
  if (!Number.isSafeInteger(limit) || limit < 1) throw Error('Expected a positive limit')
  let result
  if (command === 'list' && !collection && !values.type) result = collections.slice(0,limit)
  else if (command === 'list' || command === 'search')
    result = search(args.join(' '), {collection, type:values.type, limit})
  else if (command === 'get' && args.length === 1) result = get(args[0])
  else if (command === 'add') result = await save(args, resolve(values.dir || 'dawnui'))
  else if (command === 'export' && args.length === 2 && args[1].endsWith('.html')) {
    result = await save([args[0]],resolve(dirname(args[1])),basename(args[1]))
  } else throw Error(help)
  if (values.json || !Array.isArray(result)) return console.log(JSON.stringify(result,null,2))
  for (const row of result) {
    if (typeof row === 'string') console.log(row)
    else console.log([row.collection || row.number, row.id || row.count, row.zh, row.en].join('\t'))
  }
}
main().catch(error => {console.error(error.message); process.exitCode = 1})
