export interface Collection {
  number: string
  set: string
  en: string
  zh: string
  count: number
}
export interface ComponentInfo {
  id: string
  en: string
  zh: string
  collection: string
  set: string
  number: number
  type: string
  typeName: string
  description: {en:string, zh:string}
  group?: string[]
  how?: string[]
  interaction: 'hands' | 'auto'
  preview: string
  sha256: string
  bytes: number
  reactName: string
}
export const collections: Collection[]
export const components: ComponentInfo[]
export function get(id:string): ComponentInfo
export function search(query?:string, options?:{collection?:string,type?:string,limit?:number}): ComponentInfo[]
export function html(id:string): Promise<string>
