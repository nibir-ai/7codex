import { useEffect, useRef, useState } from "react";
import { androidReader, ReaderDevice } from "./native";
import { colors } from "./Identity";
import { byPriority, readingQueue } from "./shelf";
import { defaults, type Library } from "./types";

type WidgetLink = { action: string; isbn: string };
export function useReadingWidgets(ready: boolean, library: Library | undefined, selected: string, open: (link: WidgetLink) => void) {
  const [pending,setPending]=useState<WidgetLink|null>(null);
  const route=useRef(open);route.current=open;
  useEffect(()=>{
    if(!androidReader || !ready) return;
    if (!library) {void ReaderDevice.widgets({snapshot:null}).catch(()=>{});return;}
    const queue=readingQueue(library);
    const current=queue.find(book=>book.isbn===selected)??queue[0];
    const wish=library.books.filter(book=>!book.owned&&book.want).sort(byPriority)[0];
    const book=current??wish??library.books.find(book=>book.status==="Finished")??library.books[0];
    const prefs=library.preferences??defaults;
    void ReaderDevice.widgets({snapshot:{
      goal:prefs.goal,accent:colors[prefs.accent],days:Object.keys(library.activity).filter(day=>library.activity[day].length).sort(),
      isbn:book?.isbn??"",title:book?.title??"",author:book?.author??"",cover:book?.cover?.startsWith("/art/")?book.cover:"",
      active:!!current,status:current?.status??(wish?"On your wishlist":book?.status??"Open your library"),
      page:book?.currentPage??0,total:book?.totalPages??0
    }}).catch(()=>{});
  },[ready,library,selected]);
  useEffect(()=>{
    if (!androidReader) return;
    let active=true;
    async function receive(){
      if (!active || document.visibilityState==="hidden") return;
      const {action,isbn}=await ReaderDevice.takeWidgetAction();
      if(active && action && ["desk","book","bookmark","activity","log","scan"].includes(action))
        setPending({action,isbn:isbn??""});
    }
    const check=()=>{void receive().catch(()=>{});};
    const listener=ReaderDevice.addListener("widgetAction",check);
    void listener.then(check);
    document.addEventListener("visibilitychange",check);
    return ()=>{active=false;document.removeEventListener("visibilitychange",check);void listener.then(handle=>handle.remove());};
  },[]);
  useEffect(()=>{
    if(!ready||!library||!pending)return;
    route.current(pending);setPending(null);
  },[pending,ready,library]);
}
