import { isbn } from "./core";
import { androidReader, BackupFiles } from "./native";
import { dateKey, type Entry, type Library, type Note } from "./types";

const format = "7codex-library";
const invalid = () => new Error("This file is not a complete 7codex library backup.");
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const integer = (v: unknown, max: number): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;
const bookId = (v: unknown): v is string => typeof v === "string" && /^97[89]\d{10}$/.test(v) && isbn(v) === v;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function parseBook(v: unknown): Entry {
  if (!obj(v) || !bookId(v.isbn) || !str(v.title,4096) || !v.title.trim() || !str(v.author,8192) || !str(v.summary,256000)
    || typeof v.owned !== "boolean" || typeof v.want !== "boolean" || !integer(v.priority,5)
    || !integer(v.added,Number.MAX_SAFE_INTEGER) || !["Unread","Reading","Finished"].includes(String(v.status))) throw invalid();
  const b: Entry = {isbn:v.isbn,title:v.title,author:v.author,summary:v.summary,owned:v.owned,want:v.want,
    status:v.status as Entry["status"],priority:v.priority,added:v.added};
  if (v.reason !== undefined) {if (!str(v.reason,600)) throw invalid(); b.reason=v.reason;}
  if (v.reaction !== undefined) {if (v.reaction !== "liked" && v.reaction !== "disliked") throw invalid(); b.reaction=v.reaction;}
  if (v.reactionAt !== undefined) {if (!integer(v.reactionAt,Number.MAX_SAFE_INTEGER)) throw invalid(); b.reactionAt=v.reactionAt;}
  if (v.lastReadAt !== undefined) {if (!integer(v.lastReadAt,Number.MAX_SAFE_INTEGER)) throw invalid(); b.lastReadAt=v.lastReadAt;}
  for (const k of ["genre","source"] as const) if (str(v[k],4096)) b[k] = v[k];
  if (str(v.cover,8192) && (/^https:\/\//i.test(v.cover) || /^\/art\/\d{13}\.webp$/.test(v.cover))) b.cover=v.cover;
  for (const k of ["currentPage","totalPages"] as const) {
    if (v[k] !== undefined) {if (!integer(v[k],99999)) throw invalid(); b[k]=v[k];}
  }
  if (b.totalPages === 0 || (b.totalPages && (b.currentPage ?? 0) > b.totalPages)) throw invalid();
  return b;
}

function parseNote(v: unknown): Note {
  if (!obj(v) || !bookId(v.isbn) || !str(v.id,36) || !uuid.test(v.id) || !str(v.text,12000) ||
    !integer(v.created,Number.MAX_SAFE_INTEGER)) throw invalid();
  const n: Note={id:v.id,isbn:v.isbn,text:v.text,created:v.created};
  if (v.page !== undefined) {if (!integer(v.page,99999) || v.page < 1) throw invalid(); n.page=v.page;}
  if (v.edited !== undefined) {if(!integer(v.edited,Number.MAX_SAFE_INTEGER)) throw invalid(); n.edited=v.edited;}
  if (v.photo !== undefined) {
    if (typeof v.photo !== "string" || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z\d+/]+={0,2}$/.test(v.photo)) throw invalid();
    n.photo=v.photo;
  }
  if(!n.text.trim() && !n.photo) throw invalid();
  return n;
}

function* lines(library: Library) {
  yield JSON.stringify({format,version:1})+"\n";
  for(const value of library.books) yield JSON.stringify({type:"book",value})+"\n";
  for(const value of library.notes) yield JSON.stringify({type:"note",value})+"\n";
  const dates=Object.entries(library.activity);
  for(const [day,books] of dates) yield JSON.stringify({type:"day",day,books})+"\n";
  yield JSON.stringify({type:"end",books:library.books.length,notes:library.notes.length,days:dates.length})+"\n";
}

export async function readBackup(file: File): Promise<Library> {
  const books=new Map<string,Entry>(), notes=new Map<string,Note>(), activity:Library["activity"]={};
  let header=false, ended=false;
  function accept(line: string) {
    if(!line.trim()) return;
    const r:unknown=JSON.parse(line);
    if(!obj(r) || ended) throw invalid();
    if(!header) {if(r.format!==format || r.version!==1) throw invalid();header=true;return;}
    if(r.type==="book") {const b=parseBook(r.value);if(books.has(b.isbn))throw invalid();books.set(b.isbn,b);}
    else if(r.type==="note") {const n=parseNote(r.value);if(notes.has(n.id))throw invalid();notes.set(n.id,n);}
    else if(r.type==="day") {
      if(typeof r.day!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) ||
        new Date(r.day+"T12:00:00Z").toISOString().slice(0,10)!==r.day || Object.hasOwn(activity,r.day)
        || !Array.isArray(r.books) || !r.books.every(bookId)) throw invalid();
      activity[r.day]=Array.from(new Set(r.books));
    } else if(r.type==="end") {
      if(r.books!==books.size || r.notes!==notes.size || r.days!==Object.keys(activity).length) throw invalid();
      ended=true;
    } else throw invalid();
  }
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let pending="";
  try {
    for(let offset=0;offset<file.size;offset+=262144){
      pending+=decoder.decode(await file.slice(offset,offset+262144).arrayBuffer(),{stream:true});
      const split=pending.split("\n");pending=split.pop()!;
      for(const line of split)accept(line);
    }
    accept(pending+decoder.decode());
    if(!ended)throw invalid();
    for(const n of notes.values())if(!books.has(n.isbn))throw invalid();
    for(const ids of Object.values(activity))if(!ids.every(id=>books.has(id)))throw invalid();
  } catch {throw invalid();}
  return {books:[...books.values()],notes:[...notes.values()],activity};
}

export function mergeLibrary(current:Library,incoming:Library) {
  const owned=new Set(current.books.map(b=>b.isbn)), ids=new Set(current.notes.map(n=>n.id));
  const books=incoming.books.filter(b=>!owned.has(b.isbn)),notes=incoming.notes.filter(n=>!ids.has(n.id));
  const activity={...current.activity};let logs=0;
  for(const [day,incomingIds] of Object.entries(incoming.activity)){
    const existing=new Set(activity[day] ?? []),size=existing.size;
    for(const id of incomingIds)existing.add(id);
    logs+=existing.size-size;
    if (existing.size) activity[day]=[...existing];
  }
  return {library:{...current,books:[...current.books,...books],notes:[...current.notes,...notes],activity},
    books:books.length,notes:notes.length,logs};
}

export async function exportBackup(library:Library) {
  const name="7codex-library-"+dateKey()+".7codex";
  if(!androidReader){
    const url=URL.createObjectURL(new Blob([...lines(library)],{type:"application/octet-stream"}));
    const link=document.createElement("a");link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    return true;
  }
  const {token}=await BackupFiles.begin();
  try {
    let pending="";
    for(const line of lines(library)){
      pending+=line;
      while(pending.length>=131072){
        let end=131072;
        const unit=pending.charCodeAt(end-1);
        if(unit>=0xd800 && unit<=0xdbff)end--;
        await BackupFiles.append({token,text:pending.slice(0,end)});pending=pending.slice(end);
      }
    }
    if(pending)await BackupFiles.append({token,text:pending});
    return (await BackupFiles.save({token,name})).saved;
  } finally {await BackupFiles.discard({token}).catch(()=>{});}
}
