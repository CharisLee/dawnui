import data from './data.mjs'
import {catalog, retiredIds} from './catalog.mjs'

const api = catalog(data)
export const collections = data.collections
export const components = data.components

export function get(id) {
  const current = retiredIds.get(id) || id
  const component = components.find(item => item.id === current)
  if (!component) throw new Error('Unknown Free component: ' + id)
  return component
}

export function search(query = '', options = {}) {
  const {collection, type, limit = 10} = options
  const result = api.search({query: retiredIds.get(query) || query, collection, type, limit})
  return result.results.map(item => get(item.id))
}

export async function html(id) {
  return (await import('./html/' + get(id).id + '.mjs')).default
}
