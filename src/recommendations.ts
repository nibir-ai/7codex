import { words } from "./shelf";
import type { Book, Entry, Library } from "./types";

export const minimumTasteBooks=3;
const tasteColors = [[255, 137, 141], [245, 197, 99], [113, 213, 156]] as const;
export function tasteColor(percent: number) {
  const value = Math.max(0, Math.min(100, percent));
  const segment = value < 50 ? 0 : 1;
  const t = (value - segment * 50) / 50;
  const channels = tasteColors[segment].map((from, i) => Math.round(from + (tasteColors[segment + 1][i] - from) * t));
  return `rgb(${channels.join(", ")})`;
}
export const workKey=(book:Book)=>words(book.title).replace(/[:(].*$/,"").trim()+"|"+words(book.author.split(",")[0]);
const ignore=new Set("about across after again also along before between book books both comes could edition every first from have into lives many more most novel only other over reader readers story than that their them then there these they this those through under what when where which while will with world would young".split(" "));
function features(book:Book){
  const authors=words(book.author).split(/,|;| & | and /).map(v=>v.trim()).filter(Boolean);
  const genres=words(book.genre??"").replace(/sci[- ]fi/g,"science fiction").split(/[,/;>]/).map(v=>v.trim()).filter(v=>v&&v!=="general");
  const terms=new Set((words(book.title+" "+book.summary).match(/[\p{L}]{4,}/gu)??[]).filter(term=>!ignore.has(term)).slice(0,100));
  return {authors,genres,terms};
}
type Example={book:Entry; weight:number; signals:ReturnType<typeof features>};
export function readingTaste(library:Library):Example[]{
  const days=new Map<string,number>();
  for(const ids of Object.values(library.activity))for(const id of new Set(ids))days.set(id,(days.get(id)??0)+1);
  const byWork=new Map<string,Example>();
  for(const book of library.books){
    const count=days.get(book.isbn)??0;
    if(book.status==="Unread"&&!count&&!book.currentPage)continue;
    const weight=(book.status==="Finished"?1.4:1)+Math.min(count,5)*.12;
    const key=workKey(book),old=byWork.get(key);
    if(!old||weight>old.weight)byWork.set(key,{book,weight,signals:features(book)});
  }
  return [...byWork.values()];
}
export function tasteMatch(book:Book,taste:Example[]){
  const samples=taste.filter(e=>workKey(e.book)!==workKey(book));
  if(samples.length<minimumTasteBooks)return null;
  const candidate=features(book);
  let strongest=0,sum=0,total=0,reason="",comparable=false;
  for(const example of samples){
    const {signals}=example;
    const author=candidate.authors.some(name=>signals.authors.includes(name));
    const genres=candidate.genres.filter(g=>signals.genres.includes(g));
    const focused=genres.some(g=>!["fiction","nonfiction","non-fiction"].includes(g));
    let shared=0;for(const term of candidate.terms)if(signals.terms.has(term))shared++;
    const language=Math.min(1,shared/Math.max(3,Math.sqrt(candidate.terms.size*signals.terms.size)*.32));
    const similarity=Math.min(1,(author ? .85 : 0)+(focused ? .65 : genres.length ? .34 : 0)+language*.45);
    comparable ||= author || (!!candidate.genres.length&&!!signals.genres.length) || (candidate.terms.size>=5&&signals.terms.size>=5);
    sum+=similarity*example.weight;total+=example.weight;
    if(similarity>strongest){
      strongest=similarity;
      reason=author?"You’ve read work by "+book.author+".":genres.length?"Shares a subject with "+example.book.title+".":"Shares themes with "+example.book.title+".";
    }
  }
  if(!comparable)return null;
  return {percent:Math.round(38+44*strongest+16*(sum/total)),count:samples.length,
    reason:strongest>.12?reason:"This edition has little in common with your recent reading."};
}
export function rankDiscoveries(candidates:Book[],library:Library,taste:Example[]){
  const seen=new Set(library.books.map(workKey)),ids=new Set(library.books.map(b=>b.isbn));
  return candidates.filter(book=>{
    const key=workKey(book);if(ids.has(book.isbn)||seen.has(key))return false;ids.add(book.isbn);seen.add(key);return true;
  }).map(book=>({book,match:tasteMatch(book,taste)}))
    .sort((a,b)=>(b.match?.percent??0)-(a.match?.percent??0)).slice(0,8);
}
