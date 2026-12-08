import {useEffect,useMemo,useState} from "react";
import { LoaderCircle } from "lucide-react";
import {catalog,searchEditions} from "./catalog";
import {generalCatalog,saveGeneralCatalog} from "./storage";
import {Cover} from "./UI";
import {minimumTasteBooks,rankDiscoveries,readingTaste,tasteColor,tasteMatch} from "./recommendations";
import {type Book,type Library} from "./types";

export function Discover({library,cache,open}:{library:Library;cache:Map<string,Book[]>;open:(book:Book)=>void}){
  const taste=useMemo(()=>readingTaste(library),[library.books,library.activity]);
  const [pool,setPool]=useState<Book[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      const stored=await generalCatalog().catch(()=>undefined);
      if(controller.signal.aborted)return;
      if(stored)setPool(stored.books);
      if(!navigator.onLine||(!refresh&&stored&&Date.now()-stored.updated<86400000))return;
      setBusy(true);setError("");
      try {
        // Every reader refreshes the same catalog. Personal signals stay on the device.
        const lists=await Promise.allSettled(["subject:fiction","subject:nonfiction"].map(q=>searchEditions(q,controller.signal)));
        if(controller.signal.aborted)return;
        const available=lists.flatMap(l=>l.status==="fulfilled"?l.value:[]);
        if(!available.length)throw Error();
        await saveGeneralCatalog(available).catch(()=>{});if(!controller.signal.aborted)setPool(available);
      }catch{if(!controller.signal.aborted)setError("Couldn’t refresh the catalog. Your local suggestions are still available.");}
      finally{if(!controller.signal.aborted)setBusy(false);}
    }
    void load();return()=>controller.abort();
  },[refresh]);
  const shelf=library.books.filter(b=>b.status==="Unread"&&(b.owned||b.want)).map(book=>({book,match:tasteMatch(book,taste,library.taste)}))
    .sort((a,b)=>(b.match?.percent??0)-(a.match?.percent??0)||b.book.priority-a.book.priority).slice(0,3);
  const picks=rankDiscoveries([...cache.values()].flat().concat(pool,catalog),library,taste);
  function group(title:string,rows:typeof picks){return rows.length>0&&<section className="discovery-group"><h3>{title}</h3><div className="discover-books">
    {rows.map(({book,match})=><button className="discover-book" key={book.isbn} onClick={()=>open(book)}><span className="thumb"><Cover book={book} lazy/></span>
      <span><strong>{book.title}</strong><small>{book.author}</small>{match&&<small className="match-caption"><b style={{color:tasteColor(match.percent)}}>{match.percent}%</b> taste match · {match.reason}</small>}</span></button>)}
  </div></section>}
  return <div className="private-discovery"><h2 id="dialog-title">For you</h2>
    <p className="lead">{library.taste?"Tuned to your answers in setup, refined by "+taste.length+" books you've read or logged. Everything stays on this device — your taste profile is never sent anywhere.":taste.length<minimumTasteBooks?"Read or log three different books to unlock personal taste matches.":"Based on "+taste.length+" books you’ve read or logged. Your taste profile stays on this device."}</p>
    {group("On your shelf",shelf)}{group(taste.length<minimumTasteBooks?"Explore books":"Books to discover",picks)}
    {error&&<p className="notice" role="status">{error}</p>}<button className="quiet full" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>{busy&&<LoaderCircle className="spin"/>}{busy?"Refreshing catalog…":"Refresh available books"}</button>
  </div>;
}
