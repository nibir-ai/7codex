import { words } from "./shelf";
import type { Book, Entry, Library, TasteProfile } from "./types";

export const minimumTasteBooks=3;
export const TASTE_GENRES=["Fiction","Science fiction","Fantasy","Mystery","Romance","History","Biography","Science","Philosophy","Poetry","Comics","Self-help"] as const;
export const TASTE_PACES=[["slow","Slow &amp; savoury"],["mixed","A bit of both"],["fast","Fast &amp; propulsive"]] as const;
export const TASTE_MOODS=[["comfort","Comfort &amp; familiarity"],["challenge","I like a challenge"],["adventure","Adventure &amp; momentum"],["knowledge","Learn something new"]] as const;

/** Does a candidate's summary/title signal the reader's preferred pace/mood?
 *  Keyword heuristics run entirely on-device. */
const PACE_HINTS: Record<string,string[]> = {
  slow:["contemplative","lyrical","slow","quiet","meditative","gentle","reflective","intimate"],
  fast:["race","chase","thriller","fast-paced","propulsive","non-stop","page-turner","deadline"],
};
const MOOD_HINTS: Record<string,string[]> = {
  comfort:["comfort","cozy","warm","healing","gentle","friendship","home"],
  challenge:["challenging","complex","dense","demanding","difficult","philosophical"],
  adventure:["adventure","journey","quest","expedition","survival","escape","odyssey"],
  knowledge:["history","science","discover","explore","understand","learn","how the"],
};
function seedSignals(book:Book,taste:TasteProfile|undefined){
  if(!taste) return {seedGenres:[],seedAuthors:[],paceHit:false,moodHit:false,avoidHit:false};
  const c=features(book);
  const seedGenres=c.genres.filter(g=>taste.genres.some(t=>words(t).includes(g)||g.includes(words(t))));
  const seedAuthors=c.authors.filter(a=>taste.authors.some(t=>words(t)===a||a.includes(words(t))));
  const text=words(book.title+" "+book.summary);
  const paceHit=(PACE_HINTS[taste.pace]??[]).some(w=>text.includes(w));
  const moodHit=(MOOD_HINTS[taste.mood]??[]).some(w=>text.includes(w));
  const avoidHit=taste.avoid.some(a=>{const w=words(a);return w&&(c.genres.some(g=>g.includes(w))||text.includes(w))});
  return {seedGenres,seedAuthors,paceHit,moodHit,avoidHit};
}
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
export function tasteMatch(book:Book,taste:Example[],seed?:TasteProfile){
  const samples=taste.filter(e=>workKey(e.book)!==workKey(book));
  const seedSig=seedSignals(book,seed);
  const hasSeed=!!seed&&(seed.genres.length>0||seed.authors.length>0);
  if(samples.length<minimumTasteBooks&&!(hasSeed||seedSig.paceHit||seedSig.moodHit))return null;
  if(seedSig.avoidHit) return {percent:12,count:samples.length,reason:"Matches something you said to avoid."};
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
  // Blend onboarding seed (local answers) with learned history. The seed
  // dominates early; as real reading accumulates it fades into calibration.
  const seedScore=Math.min(1,(seedSig.seedAuthors.length?.85:0)+(seedSig.seedGenres.length?.6:0)+(seedSig.paceHit?.25:0)+(seedSig.moodHit?.25:0));
  const seedWeighted=hasSeed?Math.max(0,Math.min(1,seedScore)):0;
  const historyScore=samples.length?Math.min(1,strongest*.7+(total?sum/total:0)*.3):0;
  const seedWeight=samples.length<minimumTasteBooks?0.75:samples.length<6?0.4:0.2;
  const blended=hasSeed?seedWeighted*seedWeight+historyScore*(1-seedWeight):historyScore;
  if(!comparable&&!hasSeed&&(seedSig.paceHit||seedSig.moodHit)) comparable=true;
  if(!comparable&&!hasSeed)return null;
  const percent=Math.round(8+88*blended);
  const seedReason=seedSig.seedAuthors.length?"By an author you listed as a favourite."
    :seedSig.seedGenres.length?"In "+seedSig.seedGenres[0]+" — a genre you chose."
    :seedSig.paceHit?"Matches the pace you prefer."
    :seedSig.moodHit?"Fits the mood you picked."
    :"";
  return {percent,count:samples.length,
    reason:seedSig.avoidHit?"Matches something you said to avoid.":(strongest>.12&&samples.length?reason:seedReason)||"Based on what you've told us and your reading so far."};
}
export function rankDiscoveries(candidates:Book[],library:Library,taste:Example[]){
  const seen=new Set(library.books.map(workKey)),ids=new Set(library.books.map(b=>b.isbn));
  return candidates.filter(book=>{
    const key=workKey(book);if(ids.has(book.isbn)||seen.has(key))return false;ids.add(book.isbn);seen.add(key);return true;
  }).map(book=>({book,match:tasteMatch(book,taste,library.taste)}))
    .sort((a,b)=>(b.match?.percent??0)-(a.match?.percent??0)).slice(0,8);
}
