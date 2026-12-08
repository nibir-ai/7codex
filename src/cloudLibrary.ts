import type {User} from '@supabase/supabase-js'
import {cloud,userName} from './supabase'
import {changeCloudCache,getCloudCache} from './storage'
import {defaults,emptyLibrary,type Library,type Entry,type Note,type Preferences} from './types'
import {sanitizeMarket} from './market'

type Value=string|number|boolean|string[]|Entry|Note|null
interface Item {value:Value;revision:number;dirty?:boolean;other?:{value:Value;revision:number}}
export interface Cache {id:string;cursor:number;items:Record<string,Item>}
export type CloudAccount={cloudId:string;email:string;name:string;library:Library;pending:number;conflicts:string[];conflictDetails:ConflictInfo[]}
const blank=(id:string):Cache=>({id,cursor:0,items:{}})
const equal=(a:unknown,b:unknown):boolean=>{
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
  const x=a as Record<string,unknown>,y=b as Record<string,unknown>
  const keys=Object.keys(x).filter(k=>x[k]!==undefined)
  return keys.length===Object.keys(y).filter(k=>y[k]!==undefined).length && keys.every(k=>equal(x[k],y[k]))
}
function entries(library:Library){
  const rows=new Map<string,Value>()
  for(const b of library.books)rows.set('book:'+b.isbn,b)
  for(const n of library.notes)rows.set('note:'+n.id,n)
  for(const [day,books] of Object.entries(library.activity))for(const id of books)rows.set('day:'+day+':'+id,true)
  for(const [k,v] of Object.entries(library.preferences||defaults))rows.set('prefs:'+k,v)
  if(library.readerName)rows.set('profile:name',library.readerName)
  rows.set('prefs:market',sanitizeMarket(library.preferences?.market ?? defaults.market))
  // Taste seed travels as ordinary preference rows (same as goal/accent).
  // It is input data only — matching is always computed on-device.
  if(library.taste){
    rows.set('prefs:tasteGenres',library.taste.genres)
    rows.set('prefs:tastePace',library.taste.pace)
    rows.set('prefs:tasteMood',library.taste.mood)
    rows.set('prefs:tasteAuthors',library.taste.authors)
    rows.set('prefs:tasteAvoid',library.taste.avoid)
    rows.set('prefs:tasteAt',library.taste.completedAt)
  }
  return rows
}
function materialize(doc:Cache):Library{
  const library=emptyLibrary(), prefs={...defaults}
  const tasteParts:Partial<import('./types').TasteProfile>={}
  for(const [key,item] of Object.entries(doc.items)){
    const v=item.value
    if(v===null)continue
    const [type,id,isbn]=key.split(':')
    if(type==='book'&&typeof v==='object')library.books.push(v as Entry)
    else if(type==='note'&&typeof v==='object')library.notes.push(v as Note)
    else if(type==='day'&&v===true)(library.activity[id]??=[]).push(isbn)
    else if(type==='prefs'&&id==='tasteGenres'&&Array.isArray(v))tasteParts.genres=v.filter((x):x is string=>typeof x==='string')
    else if(type==='prefs'&&id==='tastePace'&&typeof v==='string')tasteParts.pace=v as never
    else if(type==='prefs'&&id==='tasteMood'&&typeof v==='string')tasteParts.mood=v as never
    else if(type==='prefs'&&id==='tasteAuthors'&&Array.isArray(v))tasteParts.authors=v.filter((x):x is string=>typeof x==='string')
    else if(type==='prefs'&&id==='tasteAvoid'&&Array.isArray(v))tasteParts.avoid=v.filter((x):x is string=>typeof x==='string')
    else if(type==='prefs'&&id==='tasteAt'&&typeof v==='number')tasteParts.completedAt=v
    else if(type==='prefs'&&Object.hasOwn(defaults,id))Object.assign(prefs,{[id]:id==='market'?sanitizeMarket(v):v})
    else if(key==='profile:name'&&typeof v==='string')library.readerName=v
  }
  if(tasteParts.genres||tasteParts.pace||tasteParts.mood||tasteParts.authors||tasteParts.avoid||tasteParts.completedAt){
    library.taste={genres:tasteParts.genres??[],pace:tasteParts.pace??'mixed',mood:tasteParts.mood??'knowledge',authors:tasteParts.authors??[],avoid:tasteParts.avoid??[],completedAt:tasteParts.completedAt??0}
  }
  const present=new Set(library.books.map(b=>b.isbn))
  library.notes=library.notes.filter(n=>present.has(n.isbn))
  for(const [day,ids] of Object.entries(library.activity)){
    const saved=ids.filter(id=>present.has(id))
    if(saved.length)library.activity[day]=saved;else delete library.activity[day]
  }
  library.books.sort((a,b)=>b.added-a.added);library.notes.sort((a,b)=>b.created-a.created)
  library.preferences=prefs as Preferences
  return library
}
export interface ConflictInfo { key: string; label: string; local: Value; remote: Value }
export function conflictLabel(key: string, local: Value, remote: Value): string {
  const pick = (v: Value): string => {
    if (v && typeof v === "object" && "isbn" in v) return String((v as Entry).title || (v as Entry).isbn);
    if (typeof v === "string" && key.startsWith("note:")) return v.slice(0, 60) + (v.length > 60 ? "…" : "");
    if (key.startsWith("day:")) return "Reading day " + key.split(":")[1];
    if (key.startsWith("prefs:")) return "Setting " + key.slice(6);
    if (key === "profile:name") return "Reader name";
    return key;
  };
  return pick(local) || pick(remote) || key;
}
export async function cloudAccount(user:User):Promise<CloudAccount>{
  const doc=await getCloudCache<Cache>(user.id)||blank(user.id)
  const library=materialize(doc)
  const conflictDetails: ConflictInfo[] = Object.entries(doc.items)
    .filter(([,i])=>i.other)
    .map(([key,i])=>({key,label:conflictLabel(key,i.value,i.other!.value),local:i.value,remote:i.other!.value}))
  return {cloudId:user.id,email:user.email||'',name:library.readerName||userName(user),library,pending:Object.values(doc.items).filter(i=>i.dirty).length,conflicts:conflictDetails.map(c=>c.key),conflictDetails}
}
export async function stageLibrary(account:CloudAccount,next:Library){
  const before=entries(account.library), after=entries(next)
  await changeCloudCache<Cache>(account.cloudId,old=>{
    const doc=old||blank(account.cloudId)
    for(const k of new Set([...before.keys(),...after.keys()])){
      const was=before.get(k)??null, value=after.get(k)??null
      if(equal(was,value))continue
      const item=doc.items[k]
      if(item?.other)throw Error('Resolve the two versions in Account before changing this item.')
      if(item && !equal(item.value,was)&&!equal(item.value,value))throw Error('This item changed in another window. Open it again to see the latest version.')
      doc.items[k]={value,dirty:true,revision:item?.revision||0}
    }
    return doc
  })
}
export async function resolveConflict(id:string,key:string,keepLocal:boolean){
  await changeCloudCache<Cache>(id,doc=>{
    if(!doc)throw Error('Library unavailable.')
    const row=doc.items[key],other=row?.other
    if(other)doc.items[key]=keepLocal?{value:row.value,revision:other.revision,dirty:true}:{...other}
    return doc
  })
}
interface RemoteRow {entity:string;revision:number;value:Value}
function receive(doc:Cache,row:RemoteRow){
  const item=doc.items[row.entity]
  if(item && row.revision <= item.revision)return
  if(item?.dirty && !equal(item.value,row.value))item.other={value:row.value,revision:row.revision}
  else doc.items[row.entity]={value:row.value,revision:row.revision}
}
const inFlight=new Map<string,Promise<void>>()
const resync=new Set<string>()
export function syncLibrary(id:string):Promise<void>{
  const current=inFlight.get(id)
  if(current){resync.add(id);return current}
  const job=(async()=>{
    try {
      do {resync.delete(id);await sync(id)} while(resync.has(id))
    } finally {inFlight.delete(id);resync.delete(id)}
  })()
  inFlight.set(id,job);return job
}
const PUSH_BATCH = 8;
async function sync(id:string){
  const {data:auth,error:authError}=await cloud.auth.getSession()
  if(authError||auth.session?.user.id!==id)throw Error('Sign in again to sync your shelf.')
  let token=auth.session.access_token
  const sameReader=async()=>{const {data}=await cloud.auth.getSession();if(data.session?.user.id!==id)throw Error('The reader account changed.');token=data.session.access_token}
  let cursor=(await getCloudCache<Cache>(id))?.cursor||0
  while(true){
    await sameReader()
    const {data,error}=await cloud.from('codex_items').select('entity,value,revision').eq('owner',id).gt('revision',cursor).order('revision').limit(25)
    if(error)throw error
    const rows=data as RemoteRow[]
    if(rows.length)await changeCloudCache<Cache>(id,old=>{
      const doc=old||blank(id);for(const row of rows)receive(doc,row)
      doc.cursor=Math.max(doc.cursor,rows[rows.length-1].revision);return doc
    })
    if(rows.length<25)break
    cursor=rows[rows.length-1].revision
  }
  // Push dirty rows in small concurrent batches. A failure in one batch does
  // not abort the rest: successes are committed, failures stay dirty and are
  // retried on the next sync, and the first error is surfaced at the end.
  const snapshot=await getCloudCache<Cache>(id)
  const pending=Object.entries(snapshot?.items||{}).filter(([,sent])=>sent.dirty&&!sent.other)
  let firstError:unknown
  for(let i=0;i<pending.length;i+=PUSH_BATCH){
    await sameReader()
    const batch=pending.slice(i,i+PUSH_BATCH)
    const results=await Promise.allSettled(batch.map(async([entity,sent])=>{
      const {data,error}=await cloud.rpc('codex_write_item',{item:entity,previous:sent.revision,content:sent.value}).setHeader('Authorization','Bearer '+token)
      if(error)throw error
      return {entity,sent,data}
    }))
    for(const r of results){
      if(r.status==='rejected'){firstError??=r.reason;continue}
      const {entity,sent,data}=r.value
      await changeCloudCache<Cache>(id,old=>{
        if(!old)throw Error('Library unavailable.')
        const item=old.items[entity]
        if(data.conflict)receive(old,{entity,revision:data.revision,value:data.value})
        else if(item && item.revision<=data.revision){item.revision=data.revision;item.dirty=!equal(item.value,sent.value);delete item.other}
        return old
      })
    }
  }
  if(firstError)throw firstError
}

